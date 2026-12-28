// Weapon table. Designations, calibres, magazine sizes, weights and velocities follow published
// figures; `damage`, `reloadSec` and `hipSpreadDeg` are game tuning. Ballistic coefficients for
// 5.45x39 and 7.62x54R and the pistol round are approximate.
#pragma once
#include "Ballistics.h"

namespace HMCore
{
//                                    name                   mass     diam     G7 BC  m/s  powder
inline constexpr Round k556M855A1  {"5.56x45 M855A1",      0.00402, 0.00570, 0.151, 905, 0.00170};
inline constexpr Round k762M118LR  {"7.62x51 M118LR",      0.01134, 0.00782, 0.243, 780, 0.00285};
inline constexpr Round k9M1152     {"9x19 M1152",          0.00745, 0.00902, 0.070, 402, 0.00040};
inline constexpr Round k545_7N10   {"5.45x39 7N10",        0.00362, 0.00560, 0.168, 880, 0.00145};
inline constexpr Round k762LPS     {"7.62x54R LPS",        0.00960, 0.00792, 0.190, 825, 0.00310};
inline constexpr Round k762_7N1    {"7.62x54R 7N1",        0.00980, 0.00792, 0.200, 830, 0.00310};

struct Weapon
{
	const char* name;
	const Round* round;
	double weightKg;     // loaded
	double rpm;
	bool automatic;
	int magazine;
	int reserve;
	double accuracyMoa;  // mechanical accuracy
	double damage;       // body damage at muzzle velocity, against 100 health
	double reloadSec;
	double hipSpreadDeg;
	double adsFov;
	double zeroM;
};

enum WeaponId { M4A1, M249, M110A1, M17, AK12, PKP, SVD, WeaponCount };

inline constexpr Weapon kWeapons[WeaponCount] = {
	// name      round         kg    rpm  auto   mag  res  moa  dmg reload hip  fov zero
	{"M4A1",    &k556M855A1,  3.4,  800, true,   30, 210, 3.0, 36, 2.3, 2.5, 55, 100},
	{"M249",    &k556M855A1,  10.0, 800, true,  200, 400, 5.0, 36, 6.0, 4.5, 60, 100},
	{"M110A1",  &k762M118LR,  5.0,  300, false,  20,  80, 1.0, 75, 2.8, 5.0, 22, 200},
	{"M17",     &k9M1152,     1.0,  400, false,  17,  51, 5.0, 32, 1.6, 2.0, 70,  25},
	{"AK-12",   &k545_7N10,   3.9,  700, true,   30, 990, 3.0, 20, 2.6, 2.5, 55, 100},
	{"PKP",     &k762LPS,     10.5, 700, true,  100, 990, 4.0, 26, 7.0, 4.0, 60, 100},
	{"SVD",     &k762_7N1,    4.6,  120, false,  10, 990, 1.5, 55, 3.0, 5.0, 25, 200},
};
}
