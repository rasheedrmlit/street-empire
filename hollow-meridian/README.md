# Hollow Meridian

A single-player military shooter for Unreal Engine 5 with real-world ballistics. See [the design document](Docs/DESIGN.md).

**Status:** first-mission greybox. The rules in `Source/HollowMeridian/Core` are tested. The Unreal code has not yet been compiled in Unreal, so the first build may need small fixes.

## Run it

You need Windows, Unreal Engine 5 (the project file says 5.7) and Visual Studio 2022 with the "Game development with C++" workload.

1. Right-click `HollowMeridian.uproject` and choose **Generate Visual Studio project files**. If you have another 5.x version, choose **Switch Unreal Engine version** first.
2. Double-click `HollowMeridian.uproject` and choose **Yes** when asked to build.
3. Press **Play**. The whole mission is built by code, so there is no map to open.

If the build fails, open the generated solution in Visual Studio, build it there, and copy the first few errors.

## Controls

| Key | Action |
|---|---|
| W A S D, mouse | Move, look |
| Left / right mouse | Fire / aim |
| Shift, C, Space | Sprint, crouch, jump |
| R, G, E | Reload, grenade, hold to plant the charge |
| 1 2 3 4 | M4A1, M249, M110A1, M17 |
| Enter | Restart after the mission ends |

## Where things are

| Path | Contents |
|---|---|
| `Source/HollowMeridian/Core/Weapons.h` | Every weapon and round. Start here for balance |
| `Source/HollowMeridian/Core/Ballistics.h` | Drag, drop, recoil, penetration, damage |
| `Source/HollowMeridian/Core/Layout.h` | The map, enemy positions, pathfinding, cover search |
| `Source/HollowMeridian/Core/Mission.h` | Objectives and health |
| `Source/HollowMeridian/HM*.cpp` | The Unreal side: player, enemies, bullets, HUD |

## Test the rules without Unreal

Needs any C++20 compiler:

```bash
g++ -std=c++20 -Wall -Wextra -Wshadow -Werror Tests/core_test.cpp -o core_test && ./core_test
```
