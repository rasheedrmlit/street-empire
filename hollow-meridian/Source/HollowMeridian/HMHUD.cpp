#include "HMHUD.h"
#include "HMGameMode.h"
#include "HMPlayer.h"
#include "HMWeaponComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"

void AHMHUD::DrawCentered(const FString& Text, const FLinearColor& Color, float X, float Y, float TextScale)
{
	float Width = 0, Height = 0;
	GetTextSize(Text, Width, Height, GEngine->GetMediumFont(), TextScale);
	DrawText(Text, Color, X - Width / 2, Y - Height / 2, GEngine->GetMediumFont(), TextScale);
}

void AHMHUD::DrawHUD()
{
	Super::DrawHUD();
	const AHMPlayer* Player = Cast<AHMPlayer>(GetOwningPawn());
	const AHMGameMode* Mode = GetWorld()->GetAuthGameMode<AHMGameMode>();
	if (!Canvas || !Player || !Mode || !Player->Weapon->HasGun()) return;

	const float W = Canvas->ClipX, H = Canvas->ClipY, S = H / 1080.f;
	const float CX = W / 2, CY = H / 2;
	const FLinearColor White(1, 1, 1, 0.9f);

	// Red tint grows as health falls.
	const float Hurt = 1.f - static_cast<float>(Player->HealthPercent() / HMCore::Health::Max);
	if (Hurt > 0) DrawRect(FLinearColor(0.5f, 0, 0, Hurt * 0.45f), 0, 0, W, H);

	// The crosshair gap matches the real spread cone and closes when aiming.
	const float HalfFov = static_cast<float>(FMath::DegreesToRadians(FMath::Lerp(90.0, Player->Weapon->Stats().adsFov, Player->AimAmount) / 2.0));
	const float Gap = 4 * S + CX * FMath::Tan(static_cast<float>(FMath::DegreesToRadians(Player->SpreadDegrees()))) / FMath::Tan(HalfFov);
	const float Arm = 10 * S;
	if (Player->AimAmount < 0.8)
	{
		DrawLine(CX - Gap - Arm, CY, CX - Gap, CY, White, 2 * S);
		DrawLine(CX + Gap, CY, CX + Gap + Arm, CY, White, 2 * S);
		DrawLine(CX, CY - Gap - Arm, CX, CY - Gap, White, 2 * S);
		DrawLine(CX, CY + Gap, CX, CY + Gap + Arm, White, 2 * S);
	}
	else
	{
		DrawRect(FLinearColor(1, 0.1f, 0.05f), CX - 2 * S, CY - 2 * S, 4 * S, 4 * S);
	}

	if (GetWorld()->GetTimeSeconds() - Player->HitMarkerTime < 0.15)
	{
		const FLinearColor Color = Player->bHitWasKill ? FLinearColor::Red : FLinearColor::White;
		for (const float X : {-1.f, 1.f})
		{
			for (const float Y : {-1.f, 1.f}) DrawLine(CX + X * 7 * S, CY + Y * 7 * S, CX + X * 16 * S, CY + Y * 16 * S, Color, 2 * S);
		}
	}

	const FHMGun& Gun = Player->Weapon->Gun();
	DrawText(FString(ANSI_TO_TCHAR(Player->Weapon->Stats().name)), White, W - 330 * S, H - 130 * S, GEngine->GetMediumFont(), 1.6f * S);
	const FString Ammo = Player->Weapon->IsReloading() ? FString(TEXT("Reloading")) : FString::Printf(TEXT("%d / %d"), Gun.Loaded, Gun.Reserve);
	DrawText(Ammo, White, W - 330 * S, H - 95 * S, GEngine->GetMediumFont(), 2.4f * S);
	DrawText(FString::Printf(TEXT("Grenades: %d"), Player->Grenades), White, W - 330 * S, H - 50 * S, GEngine->GetMediumFont(), 1.4f * S);

	if (Mode->Mission.Over())
	{
		DrawRect(FLinearColor(0, 0, 0, 0.6f), 0, CY - 90 * S, W, 180 * S);
		DrawCentered(Mode->ObjectiveText(), White, CX, CY - 25 * S, 3.f * S);
		DrawCentered(TEXT("Press Enter to play again"), White, CX, CY + 40 * S, 1.6f * S);
		return;
	}
	DrawText(Mode->ObjectiveText(), White, 50 * S, 50 * S, GEngine->GetMediumFont(), 2.f * S);

	FVector Goal;
	if (Mode->ObjectiveLocation(Goal))
	{
		const FVector Screen = Project(Goal);
		if (Screen.Z > 0)
		{
			const int32 Metres = FMath::RoundToInt(FVector::Dist(Goal, Player->GetActorLocation()) / 100.0);
			DrawCentered(FString::Printf(TEXT("%d m"), Metres), FLinearColor(1, 0.8f, 0.2f), static_cast<float>(Screen.X), static_cast<float>(Screen.Y), 1.6f * S);
		}
	}
}
