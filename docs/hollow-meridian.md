# Hollow Meridian

A first-person shooter that runs in the browser. You lead a three-person U.S. Army Ranger team against the fictional Karsovan army. Start the server and open `/meridian`.

## What is in it

| Operation | Setting | Objectives |
| --- | --- | --- |
| Harbor Light | Port, late afternoon | Clear a checkpoint, plant a charge on a radar, hold for 90 seconds, reach the helicopter |
| Cold Iron | Rail yard, night rain | Clear the signal box quietly, cut the power, rig a missile launcher, reach the truck in 75 seconds |
| Broken Wing | Mountain village, snow at sunrise | Clear a roadblock, search a crash site, take the village, free the pilot, destroy a BTR with the AT4, walk the pilot out, hold the landing zone for 60 seconds |
| Zero Hour | Desert launch site, midday | Clear the outer post, laser-mark two flak guns for airstrikes, breach the bunker, stop the launch within 150 seconds, hold the control room for 50 seconds, reach the airstrip |

All four maps also have an endless mode with growing waves and a score. On the mountain map a BTR joins every fourth wave, and on the desert map drones join every third. There are three difficulty levels, and a failed mission can be retried from the current objective. Best scores and times are kept in the browser.

## What is real and what is arcade

| Real | Arcade |
| --- | --- |
| Bullets have muzzle velocity, G7 drag, drop, drift and travel time | Health recovers after a few seconds in cover |
| Rounds pass through wood and sheet metal, and glance off steel and concrete | You can sprint, slide and climb with full kit |
| Recoil follows from round momentum and weapon weight | Reloads are quick and ammo boxes refill everything |
| Sound arrives after the bullet at long range | Teammates cannot be killed for good |
| Darkness, rain and a suppressor make you harder to notice | Only a few enemies shoot accurately at once |

The BTR ignores bullets. It takes two AT4 rockets (three on Veteran), or grenades thrown close for less damage. Its cannon fires at where you stood when it locked on about a second earlier, so moving beats hiding behind thin cover.

Attack drones circle, then dive and explode. One short burst brings one down, and breaking line of sight makes it pull out of the dive.

Enemies take cover, flank, and throw a grenade at anyone who stays in one place too long.

## Controls

Every key can be changed under Options.

| Action | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move, look | W A S D, mouse | Sticks |
| Fire, aim | Left and right buttons | Right and left triggers |
| Sprint, crouch or slide, jump or climb | Shift, C, Space | Left stick click, B, A |
| Reload, use | R, E | X, hold X |
| Grenade, knife | G, V | RB, right stick click |
| Send or recall squad | Q | LB |
| Night vision | N | D-pad up |
| Change weapon | 1 to 4, wheel | Y, D-pad left and right |
| Pause | Esc or P | Menu |

Touch controls appear on phones and tablets. Aim assist applies to touch and controllers only, and can be turned off.

## Code

- `public/meridian/js/ops.js` holds the maps, enemies, objectives and radio lines. A new operation is a new entry there, plus `ground_` and `scenery_` methods in `view/world.js` (or `view/site.js` for the desert map).
- `public/meridian/js/` holds the rest of the rules with no graphics code, so they also run in Node: ballistics, routes, mission, soldiers, the BTR in `vehicle.js`, drones in `drone.js`, and `sim.js`.
- `public/meridian/js/view/` draws them with Three.js. `post.js` does shadows in corners, bloom, grading and night vision. `textures.js` paints every surface at load time, and `audio.js` synthesises every sound and the music.
- Balance lives in `DIFFICULTY` and `WEAPONS` in `weapons.js`. `node tools/meridian-balance.mjs port,rail,pass,site regular average 6` plays the missions with a human-like model and reports where it dies.
- `npm test` includes trajectories checked against py-ballisticcalc, and a bot that finishes every operation.
- `node tools/characters/soldier.cjs swat public/meridian/soldier.json` rebuilds the soldier model.
- `tools/meridian-site.sh <folder>` collects a copy for any static host. Zip that folder to upload it to itch.io as an HTML game.
- Add `#debug` to the address to expose the running game as `__game` in the console.

## Third-party material

Listed in `public/meridian/licenses.txt`, which ships with the game: MakeHuman base mesh (CC0), three.js and cannon-es (MIT), Barlow (SIL Open Font License). Everything else is original to this repository.
