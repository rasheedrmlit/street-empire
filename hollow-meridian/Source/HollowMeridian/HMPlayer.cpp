#include "HMPlayer.h"
#include "HMGameMode.h"
#include "HMGrenade.h"
#include "HMWeaponComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/Controller.h"
#include "Kismet/GameplayStatics.h"
#include "UObject/ConstructorHelpers.h"

DECLARE_DELEGATE_OneParam(FHMWeaponSlot, int32);

AHMPlayer::AHMPlayer()
{
	Vitals.regenerates = true;
	Torso->SetOwnerNoSee(true);
	Head->SetOwnerNoSee(true);

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(GetCapsuleComponent());
	Camera->bUsePawnControlRotation = true;

	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
	GunBody = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("GunBody"));
	GunBody->SetupAttachment(Camera);
	GunBarrel = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("GunBarrel"));
	GunBarrel->SetupAttachment(Camera);
	for (UStaticMeshComponent* Part : {GunBody.Get(), GunBarrel.Get()})
	{
		Part->SetStaticMesh(Cube.Object);
		Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Part->SetCastShadow(false);
	}
}

void AHMPlayer::BeginPlay()
{
	Super::BeginPlay();
	for (HMCore::WeaponId Id : {HMCore::M4A1, HMCore::M249, HMCore::M110A1, HMCore::M17}) Weapon->AddGun(Id);
}

void AHMPlayer::SetupPlayerInputComponent(UInputComponent* Input)
{
	Super::SetupPlayerInputComponent(Input);
	Input->BindAxis(TEXT("MoveForward"), this, &AHMPlayer::MoveForward);
	Input->BindAxis(TEXT("MoveRight"), this, &AHMPlayer::MoveRight);
	Input->BindAxis(TEXT("Turn"), this, &APawn::AddControllerYawInput);
	Input->BindAxis(TEXT("LookUp"), this, &APawn::AddControllerPitchInput);
	Input->BindAction(TEXT("Fire"), IE_Pressed, this, &AHMPlayer::FirePressed);
	Input->BindAction(TEXT("Fire"), IE_Released, this, &AHMPlayer::FireReleased);
	Input->BindAction(TEXT("Aim"), IE_Pressed, this, &AHMPlayer::AimPressed);
	Input->BindAction(TEXT("Aim"), IE_Released, this, &AHMPlayer::AimReleased);
	Input->BindAction(TEXT("Sprint"), IE_Pressed, this, &AHMPlayer::SprintPressed);
	Input->BindAction(TEXT("Sprint"), IE_Released, this, &AHMPlayer::SprintReleased);
	Input->BindAction(TEXT("Jump"), IE_Pressed, this, &ACharacter::Jump);
	Input->BindAction(TEXT("Jump"), IE_Released, this, &ACharacter::StopJumping);
	Input->BindAction(TEXT("Crouch"), IE_Pressed, this, &AHMPlayer::ToggleCrouch);
	Input->BindAction(TEXT("Reload"), IE_Pressed, this, &AHMPlayer::ReloadPressed);
	Input->BindAction(TEXT("Grenade"), IE_Pressed, this, &AHMPlayer::ThrowGrenade);
	Input->BindAction(TEXT("Use"), IE_Pressed, this, &AHMPlayer::UsePressed);
	Input->BindAction(TEXT("Use"), IE_Released, this, &AHMPlayer::UseReleased);
	Input->BindAction(TEXT("Restart"), IE_Pressed, this, &AHMPlayer::RestartMission);
	Input->BindAction<FHMWeaponSlot>(TEXT("Weapon1"), IE_Pressed, this, &AHMPlayer::SelectWeapon, 0);
	Input->BindAction<FHMWeaponSlot>(TEXT("Weapon2"), IE_Pressed, this, &AHMPlayer::SelectWeapon, 1);
	Input->BindAction<FHMWeaponSlot>(TEXT("Weapon3"), IE_Pressed, this, &AHMPlayer::SelectWeapon, 2);
	Input->BindAction<FHMWeaponSlot>(TEXT("Weapon4"), IE_Pressed, this, &AHMPlayer::SelectWeapon, 3);
}

void AHMPlayer::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	if (IsDead() || !Weapon->HasGun()) return;

	const HMCore::Weapon& W = Weapon->Stats();
	const bool bMovingFast = bSprinting && !bAiming && GetVelocity().SizeSquared2D() > 100.0 * 100.0;
	// Heavier weapons slow you down and take longer to aim.
	const double Handling = FMath::Clamp(1.1 - W.weightKg * 0.03, 0.75, 1.1);
	GetCharacterMovement()->MaxWalkSpeed = static_cast<float>((bAiming ? 280.0 : bSprinting ? 720.0 : 480.0) * Handling);

	const bool bAimNow = bAiming && !Weapon->IsReloading();
	AimAmount = FMath::FInterpConstantTo(AimAmount, bAimNow ? 1.0 : 0.0, static_cast<double>(DeltaTime), 5.0 * Handling);
	Camera->SetFieldOfView(static_cast<float>(FMath::Lerp(90.0, W.adsFov, AimAmount)));

	const double Half = HalfHeight();
	EyeAboveFeet = FMath::FInterpTo(EyeAboveFeet, Half * 2.0 - 16.0, static_cast<double>(DeltaTime), 12.0);
	Camera->SetRelativeLocation(FVector(0, 0, EyeAboveFeet - Half));

	GunKick = FMath::FInterpTo(GunKick, 0.0, static_cast<double>(DeltaTime), 14.0);
	const double Length = W.weightKg < 2.0 ? 18.0 : W.weightKg > 8.0 ? 65.0 : 50.0;
	const double Lowered = bMovingFast || Weapon->IsReloading() ? 12.0 : 0.0;
	const FVector Gun = FMath::Lerp(FVector(42, 14, -15 - Lowered), FVector(38, 0, -10), AimAmount) - FVector(GunKick, 0, 0);
	GunBody->SetRelativeLocation(Gun);
	GunBody->SetRelativeScale3D(FVector(Length * 0.6, 4.5, 8.0) / 100.0);
	GunBarrel->SetRelativeLocation(Gun + FVector(Length * 0.55, 0, 2));
	GunBarrel->SetRelativeScale3D(FVector(Length * 0.6, 2.0, 2.0) / 100.0);

	// Settle back down after recoil.
	if (Controller && RecoilToRecover > 0.001)
	{
		const double Step = RecoilToRecover * FMath::Min(1.0, 6.0 * DeltaTime);
		RecoilToRecover -= Step;
		Controller->SetControlRotation(Controller->GetControlRotation() - FRotator(Step, 0, 0));
	}
}

double AHMPlayer::SpreadDegrees() const
{
	if (!Weapon->HasGun()) return 0;
	const HMCore::Weapon& W = Weapon->Stats();
	double Hip = W.hipSpreadDeg * (HalfHeight() < 80.0 ? 0.7 : 1.0);
	Hip *= 1.0 + GetVelocity().Size2D() / 600.0;
	return FMath::Lerp(Hip, W.accuracyMoa / 60.0 / 2.0, AimAmount);
}

void AHMPlayer::GetAim(FVector& Origin, FVector& Direction)
{
	Origin = Camera->GetComponentLocation();
	const HMCore::Weapon& W = Weapon->Stats();
	// Sights are zeroed, so the barrel points slightly above the line of sight.
	FRotator Aim = GetControlRotation();
	Aim.Pitch += FMath::RadiansToDegrees(HMCore::SolveAim(*W.round, W.zeroM, 0.0).elevationRad);
	Direction = FMath::VRandCone(Aim.Vector(), static_cast<float>(FMath::DegreesToRadians(SpreadDegrees())));
}

void AHMPlayer::OnShotFired()
{
	// Kick comes from the real momentum of the round divided by the weight of the weapon.
	const HMCore::Weapon& W = Weapon->Stats();
	const double Kick = HMCore::RecoilVelocity(*W.round, W.weightKg) * 0.28 * (HalfHeight() < 80.0 ? 0.75 : 1.0);
	if (Controller)
	{
		Controller->SetControlRotation(Controller->GetControlRotation() + FRotator(Kick, FMath::FRandRange(-0.35, 0.35) * Kick, 0));
	}
	RecoilToRecover += Kick * 0.6;
	GunKick = FMath::Min(GunKick + Kick * 4.0, 8.0);
	if (AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>()) Mode->Noise(GetActorLocation(), 7000.0);
}

void AHMPlayer::ShowHitMarker(bool bKill)
{
	HitMarkerTime = GetWorld()->GetTimeSeconds();
	bHitWasKill = bKill;
}

void AHMPlayer::MoveForward(float Value)
{
	if (!IsDead()) AddMovementInput(FRotator(0, GetControlRotation().Yaw, 0).Vector(), Value);
}

void AHMPlayer::MoveRight(float Value)
{
	if (!IsDead()) AddMovementInput(FRotator(0, GetControlRotation().Yaw + 90.0, 0).Vector(), Value);
}

void AHMPlayer::FirePressed()
{
	bSprinting = false;
	Weapon->SetTrigger(!IsDead());
}

void AHMPlayer::FireReleased() { Weapon->SetTrigger(false); }

void AHMPlayer::ToggleCrouch()
{
	if (HalfHeight() < 80.0) UnCrouch();
	else Crouch();
}

void AHMPlayer::ReloadPressed() { Weapon->Reload(); }
void AHMPlayer::SelectWeapon(int32 Index) { if (!IsDead()) Weapon->Equip(Index); }

void AHMPlayer::ThrowGrenade()
{
	if (IsDead() || Grenades <= 0) return;
	--Grenades;
	const FVector Forward = GetControlRotation().Vector();
	FActorSpawnParameters Params;
	Params.Owner = this;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	if (AHMGrenade* Grenade = GetWorld()->SpawnActor<AHMGrenade>(Camera->GetComponentLocation() + Forward * 60.0, FRotator::ZeroRotator, Params))
	{
		Grenade->Throw(GetVelocity() + Forward * 1700.0 + FVector(0, 0, 350));
	}
}

void AHMPlayer::Die(const FVector& Direction)
{
	// Keep the camera where it is; the HUD offers a restart.
	Weapon->SetTrigger(false);
	bUseHeld = false;
	GetCharacterMovement()->DisableMovement();
	GunBody->SetVisibility(false);
	GunBarrel->SetVisibility(false);
}

void AHMPlayer::RestartMission()
{
	const AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>();
	if (Mode && Mode->Mission.Over())
	{
		UGameplayStatics::OpenLevel(this, FName(*UGameplayStatics::GetCurrentLevelName(this)));
	}
}
