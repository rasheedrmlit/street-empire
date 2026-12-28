// Real-world exterior ballistics. Plain C++ (no Unreal types) so it can be unit tested anywhere.
// SI units throughout: metres, seconds, kilograms. X forward, Y right, Z up.
#pragma once
#include <algorithm>
#include <cmath>

namespace HMCore
{
struct Vec3
{
	double x = 0, y = 0, z = 0;
	Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
	Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
	Vec3 operator*(double s) const { return {x * s, y * s, z * s}; }
	double Length() const { return std::sqrt(x * x + y * y + z * z); }
};

struct Round
{
	const char* name;
	double massKg;
	double diameterM;
	double bcG7;       // lb/in^2, as published
	double muzzleMps;
	double powderKg;   // used for recoil
};

constexpr double kPi = 3.14159265358979323846;
constexpr double kGravity = 9.80665;
constexpr double kAirDensity = 1.225;     // kg/m^3, ICAO sea level
constexpr double kSpeedOfSound = 340.29;  // m/s, 15 C
constexpr double kBcToSi = 703.069579;    // lb/in^2 -> kg/m^2
constexpr double kMaxStep = 1.0 / 240.0;

// Drag coefficient of the G7 standard projectile (modern boat-tail bullets).
inline double G7Drag(double mach)
{
	struct Point { double m, cd; };
	static constexpr Point table[] = {
		{0.00, .1198}, {0.50, .1194}, {0.60, .1194}, {0.70, .1202}, {0.75, .1215}, {0.80, .1242},
		{0.85, .1306}, {0.875, .1368}, {0.90, .1464}, {0.925, .1660}, {0.95, .2054}, {0.975, .2993},
		{1.00, .3803}, {1.025, .4015}, {1.05, .4043}, {1.10, .4014}, {1.15, .3955}, {1.20, .3884},
		{1.30, .3732}, {1.40, .3580}, {1.50, .3440}, {1.60, .3315}, {1.70, .3209}, {1.80, .3117},
		{1.90, .3042}, {2.00, .2980}, {2.10, .2922}, {2.20, .2864}, {2.30, .2807}, {2.40, .2752},
		{2.50, .2697}, {2.60, .2643}, {2.70, .2588}, {2.80, .2533}, {2.90, .2479}, {3.00, .2424}};
	constexpr int count = sizeof(table) / sizeof(table[0]);
	if (mach <= table[0].m) return table[0].cd;
	for (int i = 1; i < count; ++i)
	{
		if (mach <= table[i].m)
		{
			const double f = (mach - table[i - 1].m) / (table[i].m - table[i - 1].m);
			return table[i - 1].cd + f * (table[i].cd - table[i - 1].cd);
		}
	}
	return table[count - 1].cd;
}

inline Vec3 Acceleration(const Round& r, const Vec3& vel, const Vec3& wind)
{
	const Vec3 rel = vel - wind;
	const double speed = rel.Length();
	const double k = kAirDensity * speed * G7Drag(speed / kSpeedOfSound) * kPi / (8.0 * r.bcG7 * kBcToSi);
	Vec3 a = rel * -k;
	a.z -= kGravity;
	return a;
}

// Midpoint integration. Keep dt <= kMaxStep.
inline void StepBullet(const Round& r, Vec3& pos, Vec3& vel, const Vec3& wind, double dt)
{
	const Vec3 midVel = vel + Acceleration(r, vel, wind) * (dt * 0.5);
	pos = pos + midVel * dt;
	vel = vel + Acceleration(r, midVel, wind) * dt;
}

struct FlightResult { double height = 0, drift = 0, speed = 0, time = 0; bool reached = false; };

// Fly a bullet to a horizontal distance and report where it crosses that plane.
inline FlightResult Fly(const Round& r, double distance, double elevationRad, const Vec3& wind = {})
{
	Vec3 pos, vel{r.muzzleMps * std::cos(elevationRad), 0, r.muzzleMps * std::sin(elevationRad)};
	FlightResult out;
	while (out.time < 6.0)
	{
		const Vec3 before = pos;
		const double speedBefore = vel.Length();
		StepBullet(r, pos, vel, wind, kMaxStep);
		if (pos.x >= distance)
		{
			const double f = (distance - before.x) / (pos.x - before.x);
			out.height = before.z + f * (pos.z - before.z);
			out.drift = before.y + f * (pos.y - before.y);
			out.time += f * kMaxStep;
			out.speed = speedBefore + f * (vel.Length() - speedBefore);
			out.reached = true;
			return out;
		}
		out.time += kMaxStep;
	}
	return out;
}

struct AimSolution { double elevationRad = 0, time = 0; bool valid = false; };

// Barrel elevation needed to hit a point `distance` away and `rise` above the muzzle.
inline AimSolution SolveAim(const Round& r, double distance, double rise)
{
	AimSolution s;
	if (distance < 1.0) { s.elevationRad = std::atan2(rise, std::max(distance, 0.01)); s.valid = true; return s; }
	s.elevationRad = std::atan2(rise, distance);
	for (int i = 0; i < 6; ++i)
	{
		const FlightResult f = Fly(r, distance, s.elevationRad);
		if (!f.reached) return s;
		s.time = f.time;
		const double miss = rise - f.height;
		if (std::abs(miss) < 0.005) { s.valid = true; return s; }
		s.elevationRad += std::atan2(miss, distance);
	}
	s.valid = true;
	return s;
}

inline double Energy(const Round& r, double speed) { return 0.5 * r.massKg * speed * speed; }

// Free recoil velocity of the weapon (m/s) from conservation of momentum.
// 1220 m/s is the usual estimate for rifle propellant gas exit speed.
inline double RecoilVelocity(const Round& r, double weaponKg)
{
	return (r.massKg * r.muzzleMps + r.powderKg * 1220.0) / weaponKg;
}

enum class Surface { Earth, Concrete, Steel, SheetMetal, Wood, Sandbag, Flesh };

// Energy absorbed per mm^2 of bullet cross-section per cm of material (joules).
// Tuned approximations that give believable stopping depths, not laboratory values.
inline double SurfaceResistance(Surface s)
{
	switch (s)
	{
	case Surface::Earth: return 4.0;
	case Surface::Concrete: return 13.0;
	case Surface::Steel: return 75.0;
	case Surface::SheetMetal: return 3.0;   // modelled as 5 cm panels equal to about 2 mm of steel
	case Surface::Wood: return 1.5;
	case Surface::Sandbag: return 4.0;
	case Surface::Flesh: return 1.2;
	}
	return 13.0;
}

// Speed after passing through a material, or 0 if the bullet stops inside it.
inline double SpeedAfterPenetration(const Round& r, double speed, Surface s, double thicknessM)
{
	const double areaMm2 = kPi * 0.25 * r.diameterM * r.diameterM * 1e6;
	const double left = Energy(r, speed) - SurfaceResistance(s) * areaMm2 * thicknessM * 100.0;
	return left <= 0 ? 0.0 : std::sqrt(2.0 * left / r.massKg);
}

inline bool Ricochets(Surface s, double grazingAngleDeg)
{
	return (s == Surface::Steel || s == Surface::Concrete) && grazingAngleDeg < 10.0;
}

// Arcade damage on top of real energy: a round that has slowed down hurts less.
inline double Damage(const Round& r, double baseDamage, double speed, bool head)
{
	const double keep = std::min(1.0, speed / r.muzzleMps);
	return baseDamage * std::max(0.35, keep) * (head ? 3.0 : 1.0);
}
}
