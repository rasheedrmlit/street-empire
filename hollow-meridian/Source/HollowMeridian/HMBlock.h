#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Core/Layout.h"
#include "HMBlock.generated.h"

class UStaticMeshComponent;

// One greybox piece of the level. Knows what it is made of so bullets can react to it.
UCLASS()
class AHMBlock : public AActor
{
	GENERATED_BODY()

public:
	AHMBlock();
	void Setup(const HMCore::Box& InBox);
	void Launch();

	UPROPERTY(VisibleAnywhere, Category = "Block")
	TObjectPtr<UStaticMeshComponent> Mesh;

	HMCore::Surface Surface = HMCore::Surface::Concrete;
	bool bRadar = false;
};
