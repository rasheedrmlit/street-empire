#pragma once

#include "CoreMinimal.h"
#include "HMCharacter.h"
#include "HMPlayer.generated.h"

class UCameraComponent;
class UInputComponent;
class UStaticMeshComponent;

UCLASS()
class AHMPlayer : public AHMCharacter
{
	GENERATED_BODY()

public:
	AHMPlayer();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaTime) override;
	virtual void SetupPlayerInputComponent(UInputComponent* Input) override;
	virtual void GetAim(FVector& Origin, FVector& Direction) override;
	virtual void OnShotFired() override;

	void ShowHitMarker(bool bKill);

	bool bUseHeld = false;
	int32 Grenades = 3;
	double AimAmount = 0;          // 0 hip, 1 fully aimed
	double HitMarkerTime = -10;
	bool bHitWasKill = false;
	double SpreadDegrees() const;

protected:
	virtual void Die(const FVector& Direction) override;

private:
	void MoveForward(float Value);
	void MoveRight(float Value);
	void FirePressed();
	void FireReleased();
	void AimPressed() { bAiming = true; }
	void AimReleased() { bAiming = false; }
	void SprintPressed() { bSprinting = true; }
	void SprintReleased() { bSprinting = false; }
	void ToggleCrouch();
	void ReloadPressed();
	void ThrowGrenade();
	void UsePressed() { bUseHeld = true; }
	void UseReleased() { bUseHeld = false; }
	void SelectWeapon(int32 Index);
	void RestartMission();

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UCameraComponent> Camera;

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UStaticMeshComponent> GunBody;

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UStaticMeshComponent> GunBarrel;

	bool bAiming = false;
	bool bSprinting = false;
	double EyeAboveFeet = 160;
	double RecoilToRecover = 0;
	double GunKick = 0;
};
