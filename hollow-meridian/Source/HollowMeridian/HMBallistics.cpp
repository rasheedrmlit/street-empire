#include "HMBallistics.h"
#include "HollowMeridian.h"
#include "HMBlock.h"
#include "HMCharacter.h"
#include "HMEnemy.h"
#include "HMGameMode.h"
#include "Components/PrimitiveComponent.h"
#include "Components/StaticMeshComponent.h"
#include "CollisionQueryParams.h"
#include "DrawDebugHelpers.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"

// Light crosswind, m/s.
static const HMCore::Vec3 GHMWind{0.0, 2.0, 0.0};

TStatId UHMBallistics::GetStatId() const
{
	RETURN_QUICK_DECLARE_CYCLE_STAT(UHMBallistics, STATGROUP_Tickables);
}

void UHMBallistics::Fire(const HMCore::Round& InRound, double BaseDamage, const FVector& Origin, const FVector& Direction, AHMCharacter* Shooter)
{
	FHMBullet Bullet;
	Bullet.Round = &InRound;
	Bullet.BaseDamage = BaseDamage;
	Bullet.Pos = HM::ToMetres(Origin);
	const FVector Dir = Direction.GetSafeNormal();
	Bullet.Vel = HMCore::Vec3{Dir.X, Dir.Y, Dir.Z} * InRound.muzzleMps;
	Bullet.Shooter = Shooter;
	Bullet.bFromPlayer = Shooter && Shooter->IsPlayerControlled();
	Bullets.Add(MoveTemp(Bullet));
}

void UHMBallistics::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	for (int32 i = Bullets.Num() - 1; i >= 0; --i)
	{
		const FVector Start = HM::ToUnreal(Bullets[i].Pos);
		double Left = FMath::Min(static_cast<double>(DeltaTime), 0.1);
		bool bFlying = true;
		while (bFlying && Left > 1e-6)
		{
			const double Dt = FMath::Min(Left, HMCore::kMaxStep);
			bFlying = Advance(Bullets[i], Dt);
			Left -= Dt;
		}
		const FVector End = HM::ToUnreal(Bullets[i].Pos);
		// Greybox tracer. Debug lines are compiled out of Shipping builds; replace with Niagara.
		DrawDebugLine(GetWorld(), Start, End, Bullets[i].bFromPlayer ? FColor(255, 170, 80) : FColor(120, 255, 120), false, 0.04f, 0, 1.2f);
		if (!bFlying) Bullets.RemoveAtSwap(i);
	}
}

bool UHMBallistics::Advance(FHMBullet& Bullet, double Dt)
{
	const FVector From = HM::ToUnreal(Bullet.Pos);
	HMCore::StepBullet(*Bullet.Round, Bullet.Pos, Bullet.Vel, GHMWind, Dt);
	Bullet.Age += Dt;
	const FVector To = HM::ToUnreal(Bullet.Pos);

	FCollisionQueryParams Params(SCENE_QUERY_STAT(HMBullet), false);
	if (AHMCharacter* Shooter = Bullet.Shooter.Get()) Params.AddIgnoredActor(Shooter);
	for (const TWeakObjectPtr<AActor>& Passed : Bullet.PassedThrough)
	{
		if (AActor* Actor = Passed.Get()) Params.AddIgnoredActor(Actor);
	}

	FHitResult Hit;
	const bool bHit = GetWorld()->LineTraceSingleByChannel(Hit, From, To, HM::BulletChannel, Params);
	if (Bullet.bFromPlayer) WarnEnemies(From, bHit ? FVector(Hit.ImpactPoint) : To);
	if (bHit) return Impact(Bullet, Hit);
	return Bullet.Age < 4.0;
}

bool UHMBallistics::Impact(FHMBullet& Bullet, const FHitResult& Hit)
{
	const FVector Point = Hit.ImpactPoint;
	const FVector Normal = Hit.ImpactNormal;
	const FVector Velocity = HM::ToUnreal(Bullet.Vel);
	const FVector Dir = Velocity.GetSafeNormal();
	const double Speed = Bullet.Vel.Length();
	Bullet.Pos = HM::ToMetres(Point);
	DrawDebugPoint(GetWorld(), Point, 6.f, FColor(200, 190, 170), false, 0.4f);

	if (AHMCharacter* Victim = Cast<AHMCharacter>(Hit.GetActor()))
	{
		const bool bHead = Victim->IsHead(Hit.GetComponent());
		if (Victim->IsPlayerControlled() != Bullet.bFromPlayer)
		{
			Victim->TakeHit(HMCore::Damage(*Bullet.Round, Bullet.BaseDamage, Speed, bHead), Dir, Bullet.Shooter.Get());
		}
		Bullet.PassedThrough.Add(Victim);
		const double After = HMCore::SpeedAfterPenetration(*Bullet.Round, Speed, HMCore::Surface::Flesh, 0.25);
		Bullet.Vel = Bullet.Vel * (After / Speed);
		return After > 60.0;
	}

	UPrimitiveComponent* Component = Hit.GetComponent();
	const AHMBlock* Block = Cast<AHMBlock>(Hit.GetActor());
	if (!Component || !Block) return false;

	const double Grazing = FMath::RadiansToDegrees(FMath::Asin(FMath::Clamp(FMath::Abs(FVector::DotProduct(Dir, Normal)), 0.0, 1.0)));
	if (HMCore::Ricochets(Block->Surface, Grazing))
	{
		const FVector Bounced = (Velocity - Normal * (2.0 * FVector::DotProduct(Velocity, Normal))) * 0.6;
		Bullet.Vel = HM::ToMetres(Bounced);
		Bullet.Pos = HM::ToMetres(Point + Normal);
		return true;
	}

	// Find the far side by tracing backwards through this object. Anything thicker than a metre stops the bullet.
	double After = 0;
	FVector Exit = Point;
	FHitResult Back;
	const FCollisionQueryParams BackParams(SCENE_QUERY_STAT(HMBulletExit), false);
	if (Component->LineTraceComponent(Back, Point + Dir * 100.0, Point, BackParams) && !Back.bStartPenetrating)
	{
		Exit = Back.ImpactPoint;
		After = HMCore::SpeedAfterPenetration(*Bullet.Round, Speed, Block->Surface, FVector::Dist(Point, Exit) / 100.0);
	}
	if (Component->IsSimulatingPhysics())
	{
		// Momentum handed to the object, in kg*cm/s.
		Component->AddImpulseAtLocation(Dir * (Bullet.Round->massKg * (Speed - After) * 100.0), Point);
	}
	Bullet.Vel = Bullet.Vel * (After / Speed);
	Bullet.Pos = HM::ToMetres(Exit + Dir * 0.5);
	return After > 60.0;
}

void UHMBallistics::WarnEnemies(const FVector& From, const FVector& To) const
{
	const AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>();
	if (!Mode) return;
	for (AHMEnemy* Enemy : Mode->Enemies)
	{
		if (IsValid(Enemy) && !Enemy->IsDead() && FMath::PointDistToSegment(Enemy->GetActorLocation(), From, To) < 200.0)
		{
			Enemy->Suppress();
		}
	}
}
