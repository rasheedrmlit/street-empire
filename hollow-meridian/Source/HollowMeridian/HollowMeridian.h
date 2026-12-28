#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineTypes.h"
#include "Core/Ballistics.h"

// The rules in Core/ work in metres; Unreal works in centimetres.
namespace HM
{
inline FVector ToUnreal(const HMCore::Vec3& V) { return FVector(V.x, V.y, V.z) * 100.0; }
inline HMCore::Vec3 ToMetres(const FVector& V) { return {V.X / 100.0, V.Y / 100.0, V.Z / 100.0}; }

// Declared as "Bullet" in Config/DefaultEngine.ini.
constexpr ECollisionChannel BulletChannel = ECC_GameTraceChannel1;
}
