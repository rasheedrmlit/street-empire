# Hollow Meridian

A single-player first-person shooter that runs in the browser. A U.S. Army Ranger fireteam assaults the port of Dravnik, held by the fictional Karsian army. Start the server and open `/meridian`.

## The mission

1. Clear the four defenders at the checkpoint.
2. Hold the use key for four seconds beside the radar to plant a charge.
3. Hold off counterattacks for 90 seconds, and get clear before it blows.
4. Reach the helicopter on the quay.

Dying offers a retry from the current objective. Cole (M4A1) and Reyes (M249) fight alongside you; when hit hard they go down for nine seconds, then recover.

## What is real and what is arcade

| Real | Arcade |
| --- | --- |
| Bullets have muzzle velocity, G7 drag, drop and travel time | Health recovers after a few seconds in cover |
| Rounds pass through wood and sheet metal, and glance off steel and concrete | You can sprint, slide and climb with full kit |
| Recoil follows from round momentum and weapon weight | Reloads are quick and grenades are generous |
| Sound arrives after the bullet at long range | Teammates cannot be killed for good |
| Crates and radar wreckage are rigid bodies | Only a few enemies shoot accurately at once |

Player weapons: M4A1, M249, M110A1, M17. The enemy carries the AK-12, PKP and SVD.

## Controls

| Action | Keys |
| --- | --- |
| Move, look | W A S D, mouse |
| Fire, aim | Left and right mouse buttons |
| Sprint, crouch or slide, jump or climb | Shift, C, Space |
| Reload, grenade, plant charge | R, G, E |
| Weapons | 1 to 4, or the wheel |
| Pause | Esc or P |

Touch controls appear on phones and tablets.

## Code

- `public/meridian/js/` holds the game rules with no graphics code: ballistics, layout, mission, soldiers, `sim.js`. They also run in Node.
- `public/meridian/js/view/` draws them with Three.js. `audio.js` synthesises every sound, and `textures.js` paints every surface at load time.
- `node tools/characters/soldier.cjs swat public/meridian/soldier.json` rebuilds `soldier.json` from the Street Empire character pack.
- `tools/meridian-site.sh <folder>` collects a copy for any static host.
- `npm test` includes trajectories checked against py-ballisticcalc, and a bot that finishes the mission.
- Add `#debug` to the address to expose the running game as `__game` in the console.

Balance lives in `DIFFICULTY` and `WEAPONS` in `weapons.js`; the map lives in `layout.js`.
