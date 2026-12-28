#include "HMGrenade.h"
#include "HMBlock.h"
#include "HMCharacter.h"
#include "CollisionQueryParams.h"
#include "Components/StaticMeshComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/HitResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "TimerManager.h"
#include "UObject/ConstructorHelpers.h"

AHMGrenade::AHMGrenade()
{
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	Mesh->SetStaticMesh(Sphere.Object);
	Mesh->SetRelativeScale3D(FVector(0.065));
	Mesh->SetCollisionProfileName(TEXT("PhysicsActor"));
	Mesh->SetCollisionResponseToChannel(ECC_Pawn, ECR_Ignore);
}

void AHMGrenade::Throw(const FVector& Velocity)
{
	Mesh->SetSimulatePhysics(true);
	Mesh->SetUseCCD(true);
	Mesh->SetMassOverrideInKg(NAME_None, 0.4f, true);
	Mesh->SetAngularDamping(4.f);
	Mesh->SetPhysicsLinearVelocity(Velocity);
	GetWorldTimerManager().SetTimer(Fuse, this, &AHMGrenade::Explode, 4.5f, false);
}

void AHMGrenade::Explode()
{
	const FVector Center = GetActorLocation() + FVector(0, 0, 10);
	DrawDebugSphere(GetWorld(), Center, 250.f, 16, FColor(255, 150, 60), false, 0.25f);
	AHMCharacter* Thrower = Cast<AHMCharacter>(GetOwner());

	for (TActorIterator<AHMCharacter> It(GetWorld()); It; ++It)
	{
		const FVector To = It->GetActorLocation() - Center;
		const double Metres = To.Size() / 100.0;
		if (Metres > 15.0) continue;
		FHitResult Wall;
		FCollisionQueryParams Params(SCENE_QUERY_STAT(HMBlast), false, this);
		if (GetWorld()->LineTraceSingleByChannel(Wall, Center, It->GetActorLocation(), ECC_Visibility, Params)) continue;
		const double Falloff = Metres < 5.0 ? 1.0 : FMath::Square((15.0 - Metres) / 10.0);
		It->TakeHit(150.0 * Falloff, To.GetSafeNormal(), Thrower);
	}
	for (TActorIterator<AHMBlock> It(GetWorld()); It; ++It)
	{
		if (It->Mesh->IsSimulatingPhysics()) It->Mesh->AddRadialImpulse(Center, 800.f, 600.f, RIF_Linear, true);
	}
	Destroy();
}
