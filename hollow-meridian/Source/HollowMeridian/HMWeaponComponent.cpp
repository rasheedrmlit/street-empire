#include "HMWeaponComponent.h"
#include "HMBallistics.h"
#include "HMCharacter.h"
#include "Engine/World.h"

UHMWeaponComponent::UHMWeaponComponent()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UHMWeaponComponent::AddGun(HMCore::WeaponId Id)
{
	const HMCore::Weapon& W = HMCore::kWeapons[Id];
	Guns.Add(FHMGun{Id, W.magazine, W.reserve});
}

void UHMWeaponComponent::Equip(int32 Index)
{
	if (!Guns.IsValidIndex(Index) || Index == Current) return;
	Current = Index;
	ReloadLeft = 0;
	bTrigger = false;
	Cooldown = 0.5;   // time to bring the weapon up
}

void UHMWeaponComponent::Reload()
{
	if (!HasGun() || IsReloading() || Gun().Reserve <= 0 || Gun().Loaded >= Stats().magazine) return;
	ReloadLeft = Stats().reloadSec;
}

void UHMWeaponComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	const AHMCharacter* Holder = Cast<AHMCharacter>(GetOwner());
	if (!HasGun() || !Holder || Holder->IsDead()) return;

	Cooldown -= DeltaTime;
	if (IsReloading())
	{
		ReloadLeft -= DeltaTime;
		if (ReloadLeft <= 0)
		{
			FHMGun& G = Guns[Current];
			const int32 Moved = FMath::Min(Stats().magazine - G.Loaded, G.Reserve);
			G.Loaded += Moved;
			G.Reserve -= Moved;
		}
	}

	// A loop, because at low frame rates an 800 rpm weapon can owe more than one shot per frame.
	while (bTrigger && Cooldown <= 0 && !IsReloading() && Gun().Loaded > 0)
	{
		Shoot();
		Cooldown += 60.0 / Stats().rpm;
		if (!Stats().automatic) bTrigger = false;
	}
	if (Gun().Loaded == 0) Reload();
	Cooldown = FMath::Max(Cooldown, 0.0);
}

void UHMWeaponComponent::Shoot()
{
	AHMCharacter* Holder = CastChecked<AHMCharacter>(GetOwner());
	--Guns[Current].Loaded;
	FVector Origin, Direction;
	Holder->GetAim(Origin, Direction);
	if (UHMBallistics* Ballistics = GetWorld()->GetSubsystem<UHMBallistics>())
	{
		Ballistics->Fire(*Stats().round, Stats().damage, Origin, Direction, Holder);
	}
	Holder->OnShotFired();
}
