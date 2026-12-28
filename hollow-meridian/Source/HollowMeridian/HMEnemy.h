#pragma once

#include "CoreMinimal.h"
#include "HMCharacter.h"
#include "Core/Layout.h"
#include "HMEnemy.generated.h"

class AHMGameMode;
class AHMPlayer;

// A Karsovan soldier: spots the player, moves between cover, peeks, fires bursts, ducks when shot at.
UCLASS()
class AHMEnemy : public AHMCharacter
{
	GENERATED_BODY()

public:
	AHMEnemy();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaTime) override;
	virtual void GetAim(FVector& Origin, FVector& Direction) override;
	virtual void TakeHit(double Damage, const FVector& Direction, AHMCharacter* Attacker) override;

	void Setup(HMCore::WeaponId Id, bool bInCheckpoint);
	void Alert(const FVector& ThreatLocation);
	void Suppress();

	bool bCheckpoint = false;

protected:
	virtual void Die(const FVector& Direction) override;

private:
	bool CanSee(const AHMPlayer& Target) const;
	void ChooseMove(const AHMPlayer& Target);
	bool FollowPath();
	void FightFromCover(const AHMPlayer& Target, float DeltaTime);
	void UpdateTrigger(bool bWantFire, float DeltaTime);

	std::vector<HMCore::Vec3> Path;
	size_t PathIndex = 0;
	FVector LastKnown = FVector::ZeroVector;
	bool bAlert = false;
	bool bSeesTarget = false;
	bool bPeeking = false;
	double SpottingTime = 0;    // how long the player has been in view before the alarm
	double TimeOnTarget = 0;    // aim improves the longer the player stays visible
	double CycleLeft = 0;
	double BurstLeft = 0;
	double PauseLeft = 0;
	double StuckTime = 0;
	int32 PeeksHere = 0;
};
