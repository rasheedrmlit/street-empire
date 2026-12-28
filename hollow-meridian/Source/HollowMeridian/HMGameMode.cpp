#include "HMGameMode.h"
#include "HollowMeridian.h"
#include "HMBlock.h"
#include "HMEnemy.h"
#include "HMHUD.h"
#include "HMPlayer.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyLight.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"

AHMGameMode::AHMGameMode()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = AHMPlayer::StaticClass();
	HUDClass = AHMHUD::StaticClass();
}

APawn* AHMGameMode::SpawnDefaultPawnFor_Implementation(AController* NewPlayer, AActor* StartSpot)
{
	if (!Nav) BuildWorld();
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	return GetWorld()->SpawnActor<APawn>(GetDefaultPawnClassForController(NewPlayer),
		FVector(HMCore::kStartX * 100.0, HMCore::kStartY * 100.0, 100.0), FRotator::ZeroRotator, Params);
}

void AHMGameMode::BuildWorld()
{
	const std::vector<HMCore::Box> Layout = HMCore::BuildLayout();
	Nav = MakeUnique<HMCore::NavGrid>(Layout);
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	for (const HMCore::Box& Box : Layout)
	{
		const FVector Center = HM::ToUnreal({Box.x, Box.y, Box.z + Box.sz / 2});
		if (AHMBlock* Block = GetWorld()->SpawnActor<AHMBlock>(Center, FRotator::ZeroRotator, Params)) Block->Setup(Box);
	}

	// Late afternoon sun with a physically based sky.
	if (ADirectionalLight* Sun = GetWorld()->SpawnActor<ADirectionalLight>(FVector(0, 0, 3000), FRotator(-28, 55, 0), Params))
	{
		Sun->SetMobility(EComponentMobility::Movable);
		if (UDirectionalLightComponent* Light = Cast<UDirectionalLightComponent>(Sun->GetLightComponent()))
		{
			Light->SetIntensity(8.f);
			Light->SetAtmosphereSunLight(true);
		}
	}
	GetWorld()->SpawnActor<ASkyAtmosphere>(FVector::ZeroVector, FRotator::ZeroRotator, Params);
	GetWorld()->SpawnActor<AExponentialHeightFog>(FVector::ZeroVector, FRotator::ZeroRotator, Params);
	if (ASkyLight* Sky = GetWorld()->SpawnActor<ASkyLight>(FVector(0, 0, 3000), FRotator::ZeroRotator, Params))
	{
		USkyLightComponent* Light = Sky->GetLightComponent();
		Light->SetMobility(EComponentMobility::Movable);
		Light->bRealTimeCapture = true;
		Light->MarkRenderStateDirty();
	}

	for (const HMCore::Spawn& Spawn : HMCore::CheckpointGarrison()) SpawnEnemy(Spawn, true);
	for (const HMCore::Spawn& Spawn : HMCore::CompoundGarrison()) SpawnEnemy(Spawn, false);
}

AHMEnemy* AHMGameMode::SpawnEnemy(const HMCore::Spawn& Spawn, bool bCheckpoint)
{
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	AHMEnemy* Enemy = GetWorld()->SpawnActor<AHMEnemy>(FVector(Spawn.x * 100.0, Spawn.y * 100.0, 95.0), FRotator(0, 180, 0), Params);
	if (Enemy)
	{
		Enemy->Setup(Spawn.weapon, bCheckpoint);
		Enemies.Add(Enemy);
	}
	return Enemy;
}

int32 AHMGameMode::CheckpointAlive() const
{
	int32 Alive = 0;
	for (const AHMEnemy* Enemy : Enemies)
	{
		if (IsValid(Enemy) && Enemy->bCheckpoint && !Enemy->IsDead()) ++Alive;
	}
	return Alive;
}

void AHMGameMode::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	const AHMPlayer* Player = Cast<AHMPlayer>(UGameplayStatics::GetPlayerPawn(this, 0));
	if (!Player) return;

	Enemies.RemoveAll([](const TObjectPtr<AHMEnemy>& Enemy) { return !IsValid(Enemy.Get()); });

	const HMCore::Vec3 At = HM::ToMetres(Player->GetActorLocation());
	HMCore::MissionInput Input;
	Input.checkpointAlive = CheckpointAlive();
	Input.nearRadar = std::hypot(At.x - HMCore::kRadarX, At.y - HMCore::kRadarY) < HMCore::kPlantRadius;
	Input.useHeld = Player->bUseHeld;
	Input.atExit = std::hypot(At.x - HMCore::kExitX, At.y - HMCore::kExitY) < HMCore::kExitRadius;
	Input.playerDead = Player->IsDead();

	const HMCore::Phase Before = Mission.phase;
	const int32 Wave = Mission.Update(DeltaTime, Input);
	if (Wave >= 0)
	{
		for (const HMCore::Spawn& Spawn : HMCore::CounterattackWave(Wave))
		{
			if (AHMEnemy* Enemy = SpawnEnemy(Spawn, false)) Enemy->Alert(Player->GetActorLocation());
		}
	}
	if (Before == HMCore::Phase::Defend && Mission.phase == HMCore::Phase::Extract) DestroyRadar();
}

void AHMGameMode::DestroyRadar()
{
	for (TActorIterator<AHMBlock> It(GetWorld()); It; ++It)
	{
		if (It->bRadar) It->Launch();
	}
}

void AHMGameMode::Noise(const FVector& ThreatLocation, double Radius) { Noise(ThreatLocation, Radius, ThreatLocation); }

void AHMGameMode::Noise(const FVector& ThreatLocation, double Radius, const FVector& HeardFrom)
{
	for (AHMEnemy* Enemy : Enemies)
	{
		if (IsValid(Enemy) && !Enemy->IsDead() && FVector::Dist(Enemy->GetActorLocation(), HeardFrom) < Radius) Enemy->Alert(ThreatLocation);
	}
}

FString AHMGameMode::ObjectiveText() const
{
	switch (Mission.phase)
	{
	case HMCore::Phase::ClearCheckpoint: return FString::Printf(TEXT("Clear the checkpoint (%d left)"), CheckpointAlive());
	case HMCore::Phase::PlantCharge:
		return Mission.plant > 0
			? FString::Printf(TEXT("Planting charge: %d%%"), FMath::RoundToInt(100.0 * Mission.plant / HMCore::Mission::PlantSeconds))
			: FString(TEXT("Hold E at the radar to plant the charge"));
	case HMCore::Phase::Defend: return FString::Printf(TEXT("Hold until detonation: %d s"), FMath::CeilToInt(Mission.defendLeft));
	case HMCore::Phase::Extract: return TEXT("Get to the landing zone");
	case HMCore::Phase::Won: return TEXT("Mission complete");
	default: return TEXT("You were killed in action");
	}
}

bool AHMGameMode::ObjectiveLocation(FVector& Out) const
{
	switch (Mission.phase)
	{
	case HMCore::Phase::ClearCheckpoint: Out = HM::ToUnreal({50, 0, 2}); return true;
	case HMCore::Phase::PlantCharge:
	case HMCore::Phase::Defend: Out = HM::ToUnreal({HMCore::kRadarX, HMCore::kRadarY, 3}); return true;
	case HMCore::Phase::Extract: Out = HM::ToUnreal({HMCore::kExitX, HMCore::kExitY, 2}); return true;
	default: return false;
	}
}
