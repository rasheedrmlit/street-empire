#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "Core/Ballistics.h"
#include "HMBallistics.generated.h"

class AHMCharacter;

struct FHMBullet
{
	const HMCore::Round* Round = nullptr;
	double BaseDamage = 0;
	HMCore::Vec3 Pos, Vel;
	double Age = 0;
	TWeakObjectPtr<AHMCharacter> Shooter;
	bool bFromPlayer = false;
	TArray<TWeakObjectPtr<AActor>> PassedThrough;
};

// Flies every bullet in the world: drag, gravity, wind, ricochets, penetration and damage.
UCLASS()
class UHMBallistics : public UTickableWorldSubsystem
{
	GENERATED_BODY()

public:
	void Fire(const HMCore::Round& InRound, double BaseDamage, const FVector& Origin, const FVector& Direction, AHMCharacter* Shooter);

	virtual void Tick(float DeltaTime) override;
	virtual TStatId GetStatId() const override;

private:
	bool Advance(FHMBullet& Bullet, double Dt);                    // false when the bullet is finished
	bool Impact(FHMBullet& Bullet, const FHitResult& Hit);         // false when the bullet stops
	void WarnEnemies(const FVector& From, const FVector& To) const;

	TArray<FHMBullet> Bullets;
};
