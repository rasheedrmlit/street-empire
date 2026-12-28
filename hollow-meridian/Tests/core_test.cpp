// Run from the hollow-meridian folder:
//   g++ -std=c++20 -Wall -Wextra -Wshadow -Werror Tests/core_test.cpp -o core_test && ./core_test
#include <cstdio>
#include <string>
#include "../Source/HollowMeridian/Core/Layout.h"
#include "../Source/HollowMeridian/Core/Mission.h"
using namespace HMCore;

static int failures = 0;
static void Expect(bool ok, const std::string& what)
{
	std::printf("%s  %s\n", ok ? "ok  " : "FAIL", what.c_str());
	failures += !ok;
}

int main()
{
	const Round& m855 = k556M855A1;
	const FlightResult r300 = Fly(m855, 300, 0), r600 = Fly(m855, 600, 0);
	Expect(r300.reached && r300.speed < m855.muzzleMps && r600.speed < r300.speed, "bullets slow down with range");
	Expect(r300.height < -0.4 && r600.height < 3 * r300.height, "bullet drop grows faster than range");
	Expect(Fly(m855, 300, 0, {0, 5, 0}).drift > 0.1, "crosswind pushes bullets sideways");
	for (const Weapon& w : kWeapons)
		for (double d : {5.0, 50.0, 200.0})
			for (double rise : {-3.0, 0.0, 6.0})
			{
				const AimSolution s = SolveAim(*w.round, d, rise);
				const FlightResult f = Fly(*w.round, d, s.elevationRad);
				if (!s.valid || std::abs(f.height - rise) > 0.02) Expect(false, std::string(w.name) + " aim solution");
			}
	Expect(true, "aim solver checked for all weapons");

	Expect(SpeedAfterPenetration(m855, 900, Surface::Wood, 0.10) > 500, "5.56 goes through a 10 cm wooden wall");
	Expect(SpeedAfterPenetration(m855, 900, Surface::SheetMetal, 0.05) > 500, "5.56 goes through a container panel");
	Expect(SpeedAfterPenetration(m855, 900, Surface::Concrete, 0.25) == 0, "5.56 stops in a 25 cm concrete wall");
	Expect(SpeedAfterPenetration(k762M118LR, 780, Surface::Sandbag, 0.6) == 0, "7.62 stops in sandbags");
	Expect(Ricochets(Surface::Steel, 5) && !Ricochets(Surface::Steel, 45) && !Ricochets(Surface::Wood, 5), "ricochet rules");
	Expect(RecoilVelocity(k762M118LR, 5.0) > RecoilVelocity(m855, 3.4), "7.62 kicks harder than 5.56");
	Expect(Damage(m855, 36, 905, false) * 3 >= 100 && Damage(m855, 36, 905, false) * 2 < 100, "M4A1 kills in 3 body shots");
	Expect(Damage(m855, 36, 905, true) >= 100, "M4A1 kills in 1 head shot");

	const std::vector<Box> layout = BuildLayout();
	const NavGrid grid(layout);
	const auto reach = [&](double x, double y) { return !grid.FindPath(kStartX, kStartY, x, y).empty(); };
	Expect(reach(kRadarX - 4, kRadarY) && reach(kExitX, kExitY), "radar and landing zone are reachable");
	Expect(std::hypot(3.0, 0.0) < kPlantRadius, "charge can be planted from beside the radar");
	std::vector<Spawn> all = CheckpointGarrison();
	for (const Spawn& s : CompoundGarrison()) all.push_back(s);
	for (int w = 0; w < Mission::WaveTotal; ++w) for (const Spawn& s : CounterattackWave(w)) all.push_back(s);
	for (const Spawn& s : all)
		if (grid.IsBlocked(NavGrid::CellAt(s.x, s.y)) || !reach(s.x, s.y))
			Expect(false, "enemy at " + std::to_string(s.x) + "," + std::to_string(s.y) + " is stuck");
	Expect(true, "enemy spawn points checked");
	Expect(reach(28, 24) && reach(70, -14) && reach(112, -13), "buildings can be entered");
	const Vec3 startEye{kStartX, kStartY, 1.6};
	std::vector<Spawn> garrison = CheckpointGarrison();
	for (const Spawn& s : CompoundGarrison()) garrison.push_back(s);
	bool spotted = false;
	for (const Spawn& s : garrison) spotted |= !LineBlocked(layout, {s.x, s.y, 1.6}, startEye);
	Expect(!spotted, "player starts out of sight of every enemy");
	Vec3 cover;
	const Vec3 threat{30, 0, 1.6};
	Expect(grid.FindCover(50, -6, threat, 18, cover) && cover.x > 46 && cover.x < 60, "checkpoint defenders find cover behind sandbags");

	Mission m;
	MissionInput in;
	in.checkpointAlive = 4;
	in.nearRadar = in.useHeld = true;
	m.Update(10, in);
	Expect(m.phase == Phase::ClearCheckpoint, "charge cannot be planted before the checkpoint is clear");
	in.checkpointAlive = 0;
	m.Update(0.1, in);
	m.Update(3, in);
	in.useHeld = false;
	m.Update(0.1, in);
	Expect(m.phase == Phase::PlantCharge && m.plant == 0, "letting go resets the charge");
	in.useHeld = true;
	m.Update(4, in);
	Expect(m.phase == Phase::Defend, "charge planted");
	in.atExit = true;
	int waves = 0;
	for (int i = 0; i < 89 * 10; ++i) waves += m.Update(0.1, in) >= 0;
	Expect(waves == 3 && m.phase == Phase::Defend, "three waves arrive and extraction stays closed until time is up");
	for (int i = 0; i < 20; ++i) m.Update(0.1, in);
	Expect(m.phase == Phase::Won, "reaching the landing zone wins");
	Mission lost;
	in.playerDead = true;
	lost.Update(0.1, in);
	Expect(lost.phase == Phase::Lost, "dying loses");

	Health h;
	h.regenerates = true;
	h.Hit(60);
	h.Update(3);
	Expect(h.value == 40, "no regeneration right after a hit");
	for (int i = 0; i < 40; ++i) h.Update(0.1);
	Expect(h.value == 100, "health comes back after a pause");
	h.Hit(500);
	h.Update(10);
	Expect(h.Dead(), "the dead stay dead");

	std::printf("\n%s\n", failures ? "FAILED" : "All tests passed");
	if (!failures)
	{
		std::printf("\nM4A1 trajectory (fired level):\n  range  drop cm   m/s   time s\n");
		for (int d = 100; d <= 600; d += 100)
		{
			const FlightResult f = Fly(m855, d, 0);
			std::printf("  %4d m  %6.1f  %4.0f   %.3f\n", d, -f.height * 100, f.speed, f.time);
		}
	}
	return failures != 0;
}
