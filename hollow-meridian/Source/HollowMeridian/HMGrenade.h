#pragma once

#include "CoreMinimal.h"
#include "Engine/TimerHandle.h"
#include "GameFramework/Actor.h"
#include "HMGrenade.generated.h"

class UStaticMeshComponent;

// M67 fragmentation grenade: about 400 g, 4.5 s fuse, 5 m lethal and 15 m casualty radius.
UCLASS()
class AHMGrenade : public AActor
{
	GENERATED_BODY()

public:
	AHMGrenade();
	void Throw(const FVector& Velocity);

private:
	void Explode();

	UPROPERTY(VisibleAnywhere, Category = "Grenade")
	TObjectPtr<UStaticMeshComponent> Mesh;

	FTimerHandle Fuse;
};
