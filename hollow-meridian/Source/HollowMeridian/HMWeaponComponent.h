#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Core/Weapons.h"
#include "HMWeaponComponent.generated.h"

struct FHMGun
{
	HMCore::WeaponId Id = HMCore::M4A1;
	int32 Loaded = 0;
	int32 Reserve = 0;
};

// Rate of fire, magazines, reloading and weapon switching for players and enemies.
UCLASS()
class UHMWeaponComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UHMWeaponComponent();
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

	void AddGun(HMCore::WeaponId Id);
	void Equip(int32 Index);
	void SetTrigger(bool bHeld) { bTrigger = bHeld; }
	void Reload();

	bool HasGun() const { return Guns.IsValidIndex(Current); }
	const FHMGun& Gun() const { return Guns[Current]; }
	const HMCore::Weapon& Stats() const { return HMCore::kWeapons[Guns[Current].Id]; }
	bool IsReloading() const { return ReloadLeft > 0; }

private:
	void Shoot();

	TArray<FHMGun> Guns;
	int32 Current = 0;
	bool bTrigger = false;
	double Cooldown = 0;
	double ReloadLeft = 0;
};
