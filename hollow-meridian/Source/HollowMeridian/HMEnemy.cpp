#include "HMEnemy.h"
#include "HollowMeridian.h"
#include "HMGameMode.h"
#include "HMPlayer.h"
#include "HMWeaponComponent.h"
#include "CollisionQueryParams.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"

AHMEnemy::AHMEnemy()
{
	AutoPossessAI = EAutoPossessAI::PlacedInWorldOrSpawned;
	bUseControllerRotationYaw = false;
	GetCharacterMovement()->MaxWalkSpeed = 430.f;
}

void AHMEnemy::BeginPlay()
{
	Super::BeginPlay();
	for (UStaticMeshComponent* Part : {Torso.Get(), Head.Get()})
	{
		if (UMaterialInstanceDynamic* Paint = Part->CreateAndSetMaterialInstanceDynamic(0))
		{
			Paint->SetVectorParameterValue(TEXT("Color"), Part == Head.Get() ? FLinearColor(0.45f, 0.30f, 0.22f) : FLinearColor(0.20f, 0.10f, 0.08f));
		}
	}
}

void AHMEnemy::Setup(HMCore::WeaponId Id, bool bInCheckpoint)
{
	Weapon->AddGun(Id);
	bCheckpoint = bInCheckpoint;
}

void AHMEnemy::Alert(const FVector& ThreatLocation)
{
	LastKnown = ThreatLocation;
	if (bAlert) return;
	bAlert = true;
	CycleLeft = FMath::FRandRange(0.2, 0.8);   // reaction time
	PeeksHere = 99;                            // find better cover straight away
}

void AHMEnemy::Suppress()
{
	if (!bAlert)
	{
		if (const APawn* Target = UGameplayStatics::GetPlayerPawn(this, 0)) Alert(Target->GetActorLocation());
	}
	else if (Path.empty() && bPeeking)
	{
		bPeeking = false;
		CycleLeft = FMath::FRandRange(0.8, 1.8);
	}
}

bool AHMEnemy::CanSee(const AHMPlayer& Target) const
{
	if (FVector::Dist(GetEye(), Target.GetEye()) > 12000.0) return false;
	FHitResult Hit;
	FCollisionQueryParams Params(SCENE_QUERY_STAT(HMSight), false, this);
	Params.AddIgnoredActor(&Target);
	return !GetWorld()->LineTraceSingleByChannel(Hit, GetEye(), Target.GetEye(), ECC_Visibility, Params);
}

void AHMEnemy::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	if (IsDead()) return;
	const AHMPlayer* Target = Cast<AHMPlayer>(UGameplayStatics::GetPlayerPawn(this, 0));
	if (!Target || Target->IsDead())
	{
		Weapon->SetTrigger(false);
		return;
	}

	bSeesTarget = CanSee(*Target);
	if (!bAlert)
	{
		const FVector ToTarget = (Target->GetActorLocation() - GetActorLocation()).GetSafeNormal2D();
		const bool bInView = bSeesTarget && FVector::DotProduct(GetActorForwardVector(), ToTarget) > 0.4;
		const double Range = FVector::Dist(GetActorLocation(), Target->GetActorLocation()) / 100.0;
		SpottingTime = bInView ? SpottingTime + DeltaTime : 0.0;
		if (SpottingTime > 0.4 + Range * 0.025)   // distant players take longer to notice
		{
			if (AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>()) Mode->Noise(Target->GetActorLocation(), 2500.0, GetActorLocation());
			Alert(Target->GetActorLocation());
		}
		return;
	}

	if (bSeesTarget)
	{
		LastKnown = Target->GetActorLocation();
		TimeOnTarget += DeltaTime;
	}
	else
	{
		TimeOnTarget = FMath::Max(0.0, TimeOnTarget - DeltaTime * 2.0);
	}

	const bool bMoving = FollowPath();
	if (!bMoving) FightFromCover(*Target, DeltaTime);

	const FVector Look = bMoving && !bSeesTarget ? GetVelocity() : LastKnown - GetActorLocation();
	if (Look.SizeSquared2D() > 1.0)
	{
		SetActorRotation(FMath::RInterpTo(GetActorRotation(), FRotator(0, Look.Rotation().Yaw, 0), DeltaTime, 8.f));
	}

	StuckTime = bMoving && GetVelocity().SizeSquared2D() < 30.0 * 30.0 ? StuckTime + DeltaTime : 0.0;
	if (StuckTime > 1.5)
	{
		Path.clear();
		StuckTime = 0;
	}

	const bool bClose = FVector::Dist(GetActorLocation(), LastKnown) < 4000.0;
	UpdateTrigger(bSeesTarget && (bMoving ? bClose : bPeeking), DeltaTime);
}

bool AHMEnemy::FollowPath()
{
	while (PathIndex < Path.size())
	{
		const FVector To = HM::ToUnreal(Path[PathIndex]) - GetActorLocation();
		if (To.SizeSquared2D() > 50.0 * 50.0)
		{
			UnCrouch();
			AddMovementInput(To.GetSafeNormal2D());
			return true;
		}
		++PathIndex;
	}
	Path.clear();
	PathIndex = 0;
	return false;
}

void AHMEnemy::FightFromCover(const AHMPlayer& Target, float DeltaTime)
{
	CycleLeft -= DeltaTime;
	if (CycleLeft > 0) return;
	if (bPeeking || PeeksHere == 0)
	{
		bPeeking = false;
		Crouch();
		CycleLeft = FMath::FRandRange(0.7, 1.8);
		++PeeksHere;
	}
	else if (PeeksHere > 3)
	{
		ChooseMove(Target);
	}
	else
	{
		bPeeking = true;
		UnCrouch();
		CycleLeft = FMath::FRandRange(1.5, 3.0);
	}
}

void AHMEnemy::ChooseMove(const AHMPlayer& Target)
{
	PeeksHere = 0;
	bPeeking = false;
	const AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>();
	if (!Mode || !Mode->Nav) return;

	const HMCore::Vec3 Me = HM::ToMetres(GetActorLocation());
	const HMCore::Vec3 Threat = HM::ToMetres(LastKnown + (Target.GetEye() - Target.GetActorLocation()));
	const double Range = FVector::Dist2D(GetActorLocation(), LastKnown) / 100.0;
	// Riflemen push forward; machine gunners and marksmen hold their ground.
	HMCore::Vec3 Anchor = Me;
	if (Weapon->Gun().Id == HMCore::AK12 && Range > 25.0)
	{
		const double F = FMath::Min(12.0, Range - 20.0) / Range;
		Anchor = Me + (Threat - Me) * F;
	}

	HMCore::Vec3 Goal;
	if (!Mode->Nav->FindCover(Anchor.x, Anchor.y, Threat, 15.0, Goal))
	{
		if (Range < 20.0) return;   // no cover: fight from here
		Goal = Me + (Threat - Me) * (10.0 / Range);
	}
	Path = Mode->Nav->FindPath(Me.x, Me.y, Goal.x, Goal.y);
	PathIndex = 0;
}

void AHMEnemy::UpdateTrigger(bool bWantFire, float DeltaTime)
{
	PauseLeft -= DeltaTime;
	BurstLeft -= DeltaTime;
	if (!bWantFire)
	{
		Weapon->SetTrigger(false);
		BurstLeft = 0;
		return;
	}
	if (BurstLeft > 0) return;
	if (PauseLeft > 0)
	{
		Weapon->SetTrigger(false);
		return;
	}
	const HMCore::WeaponId Id = Weapon->Gun().Id;
	BurstLeft = Id == HMCore::PKP ? FMath::FRandRange(0.6, 1.2) : Id == HMCore::SVD ? 0.1 : FMath::FRandRange(0.2, 0.45);
	PauseLeft = BurstLeft + (Id == HMCore::SVD ? FMath::FRandRange(1.5, 2.5) : FMath::FRandRange(0.4, 1.0));
	Weapon->SetTrigger(true);
}

void AHMEnemy::GetAim(FVector& Origin, FVector& Direction)
{
	Origin = GetEye();
	FVector Point = LastKnown;
	const HMCore::Round& Round = *Weapon->Stats().round;
	const AHMPlayer* Target = Cast<AHMPlayer>(UGameplayStatics::GetPlayerPawn(this, 0));

	// Same ballistics as the player: lead the target and hold over for drop.
	HMCore::AimSolution Solution;
	for (int32 Pass = 0; Pass < 2; ++Pass)
	{
		Point = LastKnown + (bSeesTarget && Target ? Target->GetVelocity() * Solution.time : FVector::ZeroVector);
		const FVector To = (Point - Origin) / 100.0;
		Solution = HMCore::SolveAim(Round, To.Size2D(), To.Z);
	}
	const FVector Flat = (Point - Origin).GetSafeNormal2D();
	const FVector Perfect = Flat * FMath::Cos(Solution.elevationRad) + FVector::UpVector * FMath::Sin(Solution.elevationRad);

	const double Settled = FMath::Clamp(TimeOnTarget / 3.0, 0.0, 1.0);
	double Error = FMath::Lerp(3.5, 0.9, Settled);
	if (Weapon->Gun().Id == HMCore::SVD) Error *= 0.5;
	if (GetVelocity().SizeSquared2D() > 100.0 * 100.0) Error *= 2.0;
	Direction = FMath::VRandCone(Perfect, static_cast<float>(FMath::DegreesToRadians(Error)));
}

void AHMEnemy::TakeHit(double Damage, const FVector& Direction, AHMCharacter* Attacker)
{
	if (IsDead()) return;
	Super::TakeHit(Damage, Direction, Attacker);
	if (AHMPlayer* Shooter = Cast<AHMPlayer>(Attacker))
	{
		Shooter->ShowHitMarker(IsDead());
		Alert(Shooter->GetActorLocation());
	}
}

void AHMEnemy::Die(const FVector& Direction)
{
	Super::Die(Direction);
	SetLifeSpan(20.f);
}
