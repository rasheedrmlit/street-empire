#include "HMBlock.h"
#include "HollowMeridian.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

AHMBlock::AHMBlock()
{
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
	static ConstructorHelpers::FObjectFinder<UMaterialInterface> Mat(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	Mesh->SetStaticMesh(Cube.Object);
	Mesh->SetMaterial(0, Mat.Object);
	Mesh->SetMobility(EComponentMobility::Movable);
	Mesh->SetCollisionProfileName(TEXT("BlockAll"));
}

void AHMBlock::Setup(const HMCore::Box& InBox)
{
	Surface = InBox.surface;
	bRadar = InBox.radar;
	SetActorScale3D(FVector(InBox.sx, InBox.sy, InBox.sz));   // the engine cube is 1 m wide

	FLinearColor Color(0.35f, 0.35f, 0.33f);
	switch (Surface)
	{
	case HMCore::Surface::Earth: Color = FLinearColor(0.16f, 0.14f, 0.09f); break;
	case HMCore::Surface::Steel: Color = FLinearColor(0.12f, 0.15f, 0.13f); break;
	case HMCore::Surface::SheetMetal: Color = FLinearColor(0.28f, 0.08f, 0.05f); break;
	case HMCore::Surface::Wood: Color = FLinearColor(0.30f, 0.18f, 0.08f); break;
	case HMCore::Surface::Sandbag: Color = FLinearColor(0.38f, 0.31f, 0.18f); break;
	default: break;
	}
	if (UMaterialInstanceDynamic* Paint = Mesh->CreateAndSetMaterialInstanceDynamic(0))
	{
		Paint->SetVectorParameterValue(TEXT("Color"), Color);
	}

	if (InBox.loose)
	{
		Mesh->SetCollisionProfileName(TEXT("PhysicsActor"));
		Mesh->SetSimulatePhysics(true);
		Mesh->SetMassOverrideInKg(NAME_None, 60.f, true);
	}
}

void AHMBlock::Launch()
{
	Mesh->SetCollisionProfileName(TEXT("PhysicsActor"));
	Mesh->SetSimulatePhysics(true);
	const FVector Kick(FMath::FRandRange(-300.f, 300.f), FMath::FRandRange(-300.f, 300.f), FMath::FRandRange(400.f, 800.f));
	Mesh->AddImpulse(Kick, NAME_None, true);
	Mesh->AddAngularImpulseInDegrees(FMath::VRand() * 90.f, NAME_None, true);
}
