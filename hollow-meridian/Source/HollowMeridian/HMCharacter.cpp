#include "HMCharacter.h"
#include "HollowMeridian.h"
#include "HMWeaponComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

AHMCharacter::AHMCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	Weapon = CreateDefaultSubobject<UHMWeaponComponent>(TEXT("Weapon"));

	GetCapsuleComponent()->InitCapsuleSize(35.f, 88.f);
	// Bullets test the visible body, not the movement capsule.
	GetCapsuleComponent()->SetCollisionResponseToChannel(HM::BulletChannel, ECR_Ignore);

	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cylinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	static ConstructorHelpers::FObjectFinder<UMaterialInterface> Mat(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	Torso = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Torso"));
	Head = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Head"));
	Torso->SetStaticMesh(Cylinder.Object);
	Head->SetStaticMesh(Sphere.Object);
	for (UStaticMeshComponent* Part : {Torso.Get(), Head.Get()})
	{
		Part->SetupAttachment(GetCapsuleComponent());
		Part->SetMaterial(0, Mat.Object);
		Part->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
		Part->SetCollisionResponseToAllChannels(ECR_Ignore);
		Part->SetCollisionResponseToChannel(HM::BulletChannel, ECR_Block);
	}

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->GetNavAgentPropertiesRef().bCanCrouch = true;
	Move->SetCrouchedHalfHeight(60.f);
	Move->MaxWalkSpeedCrouched = 240.f;
	Move->MaxWalkSpeed = 480.f;
	Move->JumpZVelocity = 420.f;
}

double AHMCharacter::HalfHeight() const { return GetCapsuleComponent()->GetScaledCapsuleHalfHeight(); }
FVector AHMCharacter::GetEye() const { return GetActorLocation() + FVector(0, 0, HalfHeight() - 16.0); }
bool AHMCharacter::IsHead(const UPrimitiveComponent* Component) const { return Component == Head.Get(); }

void AHMCharacter::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	Vitals.Update(DeltaTime);
	if (IsDead()) return;

	// Fit the body to the capsule so crouching really does make a smaller target.
	const double Half = HalfHeight();
	const double TorsoHeight = Half * 2.0 - 30.0;
	Torso->SetRelativeScale3D(FVector(0.42, 0.42, TorsoHeight / 100.0));
	Torso->SetRelativeLocation(FVector(0, 0, TorsoHeight / 2.0 - Half));
	Head->SetRelativeScale3D(FVector(0.26));
	Head->SetRelativeLocation(FVector(0, 0, Half - 14.0));
}

void AHMCharacter::TakeHit(double Damage, const FVector& Direction, AHMCharacter* Attacker)
{
	if (IsDead()) return;
	Vitals.Hit(Damage);
	if (IsDead()) Die(Direction);
}

void AHMCharacter::Die(const FVector& Direction)
{
	Weapon->SetTrigger(false);
	GetCharacterMovement()->DisableMovement();
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	for (UStaticMeshComponent* Part : {Torso.Get(), Head.Get()})
	{
		Part->SetCollisionObjectType(ECC_PhysicsBody);
		Part->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
		Part->SetCollisionResponseToChannel(ECC_WorldStatic, ECR_Block);
		Part->SetCollisionResponseToChannel(ECC_WorldDynamic, ECR_Block);
		Part->SetCollisionResponseToChannel(HM::BulletChannel, ECR_Ignore);
		Part->SetSimulatePhysics(true);
		Part->AddImpulse(Direction * 150.0, NAME_None, true);
	}
}
