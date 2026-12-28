#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Core/Mission.h"
#include "HMCharacter.generated.h"

class UHMWeaponComponent;
class UPrimitiveComponent;
class UStaticMeshComponent;

// Shared by the player and enemy soldiers: health, hit zones and a weapon.
UCLASS(Abstract)
class AHMCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	AHMCharacter();
	virtual void Tick(float DeltaTime) override;

	virtual void GetAim(FVector& Origin, FVector& Direction) { Origin = GetEye(); Direction = GetActorForwardVector(); }
	virtual void OnShotFired() {}
	virtual void TakeHit(double Damage, const FVector& Direction, AHMCharacter* Attacker);

	bool IsDead() const { return Vitals.Dead(); }
	bool IsHead(const UPrimitiveComponent* Component) const;
	double HealthPercent() const { return Vitals.value; }
	FVector GetEye() const;
	double HalfHeight() const;

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UHMWeaponComponent> Weapon;

protected:
	virtual void Die(const FVector& Direction);

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UStaticMeshComponent> Torso;

	UPROPERTY(VisibleAnywhere, Category = "Soldier")
	TObjectPtr<UStaticMeshComponent> Head;

	HMCore::Health Vitals;
};
