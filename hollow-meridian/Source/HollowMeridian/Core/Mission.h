// Mission 1 rules and player health rules. Plain C++ so the whole flow can be tested.
#pragma once
#include <algorithm>

namespace HMCore
{
enum class Phase { ClearCheckpoint, PlantCharge, Defend, Extract, Won, Lost };

struct MissionInput
{
	int checkpointAlive = 0;
	bool nearRadar = false;
	bool useHeld = false;
	bool atExit = false;
	bool playerDead = false;
};

struct Mission
{
	static constexpr double PlantSeconds = 4, DefendSeconds = 90, WaveGap = 30;
	static constexpr int WaveTotal = 3;

	Phase phase = Phase::ClearCheckpoint;
	double plant = 0;      // seconds of planting done
	double defendLeft = DefendSeconds;
	int wavesSent = 0;

	bool Over() const { return phase == Phase::Won || phase == Phase::Lost; }

	// Returns the index of a counterattack wave to spawn now, or -1.
	int Update(double dt, const MissionInput& in)
	{
		if (Over()) return -1;
		if (in.playerDead) { phase = Phase::Lost; return -1; }
		switch (phase)
		{
		case Phase::ClearCheckpoint:
			if (in.checkpointAlive == 0) phase = Phase::PlantCharge;
			break;
		case Phase::PlantCharge:
			plant = in.nearRadar && in.useHeld ? plant + dt : 0;
			if (plant >= PlantSeconds) phase = Phase::Defend;
			break;
		case Phase::Defend:
			defendLeft = std::max(0.0, defendLeft - dt);
			if (wavesSent < WaveTotal && DefendSeconds - defendLeft >= wavesSent * WaveGap) return wavesSent++;
			if (defendLeft <= 0) phase = Phase::Extract;
			break;
		case Phase::Extract:
			if (in.atExit) phase = Phase::Won;
			break;
		default: break;
		}
		return -1;
	}
};

struct Health
{
	static constexpr double Max = 100, RegenDelay = 4, RegenPerSecond = 35;
	double value = Max;
	double sinceHit = 1e3;
	bool regenerates = false;

	bool Dead() const { return value <= 0; }
	void Hit(double damage) { value = std::max(0.0, value - damage); sinceHit = 0; }
	void Update(double dt)
	{
		sinceHit += dt;
		if (regenerates && !Dead() && sinceHit > RegenDelay) value = std::min(Max, value + RegenPerSecond * dt);
	}
};
}
