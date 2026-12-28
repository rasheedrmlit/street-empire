# Hollow Meridian: game design

*Working title. Version 0.1, December 2026.*

A single-player first-person shooter. You are a U.S. Army Ranger in a short, sharp war against a well-equipped fictional state. It moves like an arcade shooter, but every bullet obeys real physics: walls stop some rounds and not others, distant shots drop, and heavy weapons handle like heavy weapons.

| | |
|---|---|
| Engine | Unreal Engine 5, C++ |
| Platform | Windows PC, mouse and keyboard first |
| Mode | Single-player missions |
| First milestone | One complete mission, 10 to 15 minutes |

## Design pillars

1. **Physics you can use.** Shoot through a shed wall, not a concrete one. Players win by learning what their weapon really does.
2. **Fast hands, fragile body.** Quick movement and regenerating health, but three rifle rounds at close range will drop anyone.
3. **The enemy plays by your rules.** Enemy soldiers use the same ballistics, have to see or hear you, and need time to settle their aim.

## Setting

**The Karsovan Federation** is an invented coastal state with a modern conscript army and mostly Russian-pattern equipment. After a coup, its new government closes the Meridian Strait and rings the port of Dravnik with air defences. The U.S. has 48 hours to reopen the strait before an allied relief convoy arrives.

You play **Sergeant Eli Ward**, a team leader in the 75th Ranger Regiment.

The enemy is a government and its army, not a people. Karsovan civilians, defectors and dissenting officers appear in the story.

## Mission 1: Broken Span

*Dravnik port, late afternoon.* A Karsovan radar is blocking the air assault. Fight into the port, destroy it, and get out.

| Phase | Objective | What it teaches |
|---|---|---|
| 1 | Clear the checkpoint (4 enemies) | Cover, aiming, reacting to a machine gun |
| 2 | Cross the container yard and plant a charge on the radar (4-second hold) | Shooting through thin metal and wood |
| 3 | Hold 90 seconds against three waves | Weapon choice, grenades, moving between positions |
| 4 | Reach the landing zone | Breaking contact |

The map is 180 m by 80 m. Each area offers a direct route and a flank, so no fight has only one answer.

## Weapons

Designations, calibres, magazine sizes and velocities follow published figures. Damage is tuned for play, against 100 health.

| Weapon | Side | Round | Muzzle velocity | Magazine | Body damage | Role |
|---|---|---|---|---|---|---|
| M4A1 | U.S. | 5.56x45 M855A1 | 905 m/s | 30 | 36 | All-round rifle |
| M249 | U.S. | 5.56x45 M855A1 | 905 m/s | 200 | 36 | Suppression; slow to aim |
| M110A1 | U.S. | 7.62x51 M118LR | 780 m/s | 20 | 75 | Long range, semi-automatic |
| M17 | U.S. | 9x19 M1152 | 402 m/s | 17 | 32 | Fast sidearm |
| M67 | U.S. | Fragmentation | | 3 carried | up to 150 | Clears cover; 4.5-second fuse |
| AK-12 | Karsova | 5.45x39 7N10 | 880 m/s | 30 | 20 | Rifleman |
| PKP | Karsova | 7.62x54R LPS | 825 m/s | 100 | 26 | Machine gunner |
| SVD | Karsova | 7.62x54R 7N1 | 830 m/s | 10 | 55 | Marksman |

Enemy weapons deal less damage per hit than the player's. This is the main difficulty setting. Head shots deal triple damage.

## What is real, and what is adjusted

| System | Model |
|---|---|
| Drag and drop | G7 drag curve with each round's ballistic coefficient, stepped 240 times a second |
| Travel time and wind | Fully simulated; a light 2 m/s crosswind in Mission 1 |
| Sights | Zeroed at 25, 100 or 200 m, so holdover matters beyond that |
| Recoil | From the real momentum of bullet and powder gas, divided by weapon weight |
| Penetration | Bullet energy against material and thickness; **resistance values are tuned estimates** |
| Ricochet | Steel and concrete, below 10 degrees |
| Damage | Falls as the bullet slows |
| Health | **Arcade:** returns after 4 seconds without a hit |
| Loose objects and bodies | Unreal's Chaos physics |

M4A1 trajectory when fired level:

| Range | Drop | Speed | Flight time |
|---|---|---|---|
| 100 m | 6.5 cm | 800 m/s | 0.12 s |
| 200 m | 28 cm | 703 m/s | 0.25 s |
| 300 m | 70 cm | 614 m/s | 0.40 s |
| 400 m | 138 cm | 531 m/s | 0.58 s |
| 600 m | 394 cm | 379 m/s | 1.02 s |

These drop figures agree with the open-source py-ballisticcalc solver to within about 1 mm.

What stops a round:

| Cover | 5.56 mm | 7.62 mm |
|---|---|---|
| Wooden wall (10 cm) | Goes through | Goes through |
| Shipping container panel | Goes through | Goes through |
| Sandbags (60 cm) | Stops | Stops |
| Concrete wall (25 cm) | Stops | Stops |

## Enemy soldiers

- **Notice** you by sight, taking longer at distance, or by gunfire within 70 m. They warn others within 25 m.
- **Take cover** that hides them when crouched but lets them stand and shoot. Positions are worked out from the map, not placed by hand.
- **Fight** in a cycle of ducking, standing and firing bursts. Near misses force them back down.
- **Push**: riflemen advance from cover to cover. Machine gunners and marksmen hold.
- **Miss**: aim starts loose and tightens over three seconds of clear view. Breaking line of sight resets it.

## Look and sound

Late-afternoon sun, sea haze, rust and wet concrete. Lumen lighting, Nanite geometry and scanned surfaces from Fab. The interface stays small: ammunition, objective and a crosshair that shows the true spread.

Gunfire should have a separate supersonic crack and muzzle report, so sound tells you range and direction.

## Names and likenesses

- Use military designations (M4A1, M17), not manufacturer names or logos.
- Do not use official U.S. military seals or unit insignia, or imply endorsement, without permission. Design original patches.
- Have a lawyer review weapon likenesses and branding before any commercial release.

## Roadmap

| Milestone | Contents | Done when |
|---|---|---|
| 1. Greybox *(current)* | Mission 1 in plain shapes: weapons, AI, objectives | It is fun with no art |
| 2. Feel | Slide, vault, weapon animation, muzzle effects, sound | Shooting feels good for five minutes on an empty range |
| 3. Squad | Two Ranger teammates, simple orders, radio dialogue | They help without getting in the way |
| 4. Art | Final environment, characters and lighting for Mission 1 | A trailer could be cut from it |
| 5. Campaign | Five more missions, including night, vehicle and stealth | Playable start to finish |

Milestone 1 is written but has not yet been played. Expect to tune enemy accuracy, wave size and recoil first.
