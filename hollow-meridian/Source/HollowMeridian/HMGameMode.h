#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "Core/Layout.h"
#include "Core/Mission.h"
#include "HMGameMode.generated.h"

class AHMEnemy;

// Builds the greybox mission from code, spawns the enemy and runs the objectives.
UCLASS()
class AHMGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AHMGameMode();
	virtual void Tick(float DeltaTime) override;
	virtual APawn* SpawnDefaultPawnFor_Implementation(AController* NewPlayer, AActor* StartSpot) override;

	// Alerts enemies within Radius of HeardFrom (or of the threat itself).
	void Noise(const FVector& ThreatLocation, double Radius);
	void Noise(const FVector& ThreatLocation, double Radius, const FVector& HeardFrom);

	FString ObjectiveText() const;
	bool ObjectiveLocation(FVector& Out) const;

	UPROPERTY()
	TArray<TObjectPtr<AHMEnemy>> Enemies;

	HMCore::Mission Mission;
	TUniquePtr<HMCore::NavGrid> Nav;

private:
	void BuildWorld();
	AHMEnemy* SpawnEnemy(const HMCore::Spawn& Spawn, bool bCheckpoint);
	int32 CheckpointAlive() const;
	void DestroyRadar();
};
