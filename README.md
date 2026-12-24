# Wheelie Works

A 3D bike-life game that runs in the browser. Ride wheelie bikes, e-bikes and e-motos
through a city, hold wheelies on the balance point, chain tricks into combos, slice
through traffic and outrun the cops. Built with [three.js](https://threejs.org/) — no
build step, no downloaded assets (models, textures and sound are all generated in code).

![A no-hander wheelie on the Surron at golden hour](docs/screenshot.jpg)

## Play

Any static file server works:

```bash
npm start            # python3 -m http.server 8080
# then open http://localhost:8080
```

To put it online, push the repo to GitHub and enable **Settings → Pages → Deploy from a
branch** (root folder). It is a plain static site.

The game detects what you are playing on and sets itself up:

| Device | Controls | UI |
| --- | --- | --- |
| PC | Keyboard (or gamepad) | Full HUD, high graphics |
| Tablet | Touch, larger buttons (1.3×) | Medium graphics |
| Phone | Touch, landscape | Compact HUD, lighter graphics |

It also switches live — touch the screen and the touch controls appear, press a key and
they go away. Everything can be overridden in **Settings**.

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Throttle (kick-start a petrol bike) | `W` / `↑` | GAS (slide up for more) / KICK | RT |
| Brake (rear brake in a wheelie) | `S` / `↓` | BRAKE | LT |
| Steer | `A` `D` / `←` `→` | Left stick | Left stick |
| Lean back (pull up) | `Shift` / `Q` | Stick down | Stick back |
| Lean forward | `E` | Stick up | Stick forward |
| Stoppie (hold) — normal braking never tips you over | `X` | STOPPIE | Right stick click |
| Bunny hop (hold, release) | `Space` | HOP | A |
| One-hander / no-hander / seat stander / foot drag (tap on, tap off) | `1` `2` `3` `4` (or `J` `K` `L` `;`) | Trick buttons | X / Y / B / LB |
| Burnout mode on/off (motor bikes): then hold throttle, steer to spin | `B` | BURNOUT | — |
| Camera (move cam, far, first person, handlebar) | `C` | CAM | RB |
| Zoom the camera in / out | Scroll, `+` `−` (or `]` `[`) | Pinch | D-pad up / down |
| Reset to the road (riding) / bring the bike to you (on foot) | `R` | RESET / CALL BIKE | Back |
| Get on the bike when standing next to it · get off inside a home | `F` | GET ON / GET OFF | — |
| Garage: spawn any bike you own where you are | `G` | II → GARAGE | Start → GARAGE |
| Full map and waypoints | `N` | tap the minimap | — |
| Pause, mute, time of day | `P`, `M`, `T` | II | Start |

**Your first wheelie:** get rolling, hold throttle and lean back. Feather the throttle to
float in the green balance-point zone; tap the brake if it goes too far. Stopped against a
wall? Hold brake to paddle backwards.

## What's in it

- **Physics** — the bike and rider are a rigid body on two sprung wheels with tyre forces
  at the contact patches. Wheelies, stoppies, loop-outs, squat, dive, kerb hits and jumps
  all come out of the simulation rather than being scripted. Four assist levels: *Easy*
  (auto-balance), *Normal* (shaped throttle, catches you at the balance point), *Semi-sim*
  (no catch, but it goes over slowly enough to save) and *Sim* (raw).
- **Turning by leaning** — the bike balances like a real one: an upside-down pendulum on its
  tyres that holds a lean only when the turn's pull matches gravity. The rider countersteers
  (a flick of the bars the other way, visible on the front wheel) and shifts their body to
  tip it in, more body on light bikes and more bars on heavy ones; at walking pace they just
  point the bars. Grip caps the lean at about 45°, and the bars never pull the bike round
  harder than the tyres can grip: a quick change of direction is thrown with the hips. On the
  back wheel the rider twists the bike round its rear tyre and tips it into the turn, so a
  wheelie swerve swings the bike round to point where it's going (harder at speed, so fast
  swerves still show). The back tyre scrubs (marks, smoke or dust) at the limit of a turn or a
  hard-swung wheelie.
- **Riding with the body** — the rider doesn't tip over in one piece with the bike: they keep
  their shoulders up and push the bike down under them, so the bike leans further than they
  do (as far as its weight against theirs allows: a dirt bike goes well past its rider, a BMX
  barely). Their hips slide across the seat and shove the bike from side to side, the shoulders
  turn into the corner, the head stays level and looks through it, the outside elbow rides up
  over the grip and the inside knee opens. Bike and rider are drawn a quarter less leaned over
  than the physics' lean (`LEAN_LOOK` in `src/rider.js`); the turns themselves stay as tight.
- **Twelve bikes** — Wheelie Bike, Trail MTB, Enduro FS (full suspension), Santa Cruz V10 (downhill), Macfox X1, Super73-RX, Surron Light Bee X,
  Talaria Sting R, E Ride Pro-SS, the Stark Varg, and two petrol motocross bikes, the KTM 450 SX-F and Yamaha YZ450F,
  each with its own weight, geometry, power curve, balance point and temperament.
- **Kick-starting** — the petrol bikes (a touch quicker than the Varg) start with the engine
  off. Each tap of the throttle is a kick on the kickstarter (the lever swings and the
  rider's foot rides it down); it may take a few, each more likely than the last. The engine
  dies when you crash, get off or respawn. A synthesised four-stroke thump revs through five gears.
- **Tricks and combos** — wheelies, manuals, stoppies, hops, air, flips, swerves, skids,
  12 o'clock scrapes, traffic near-misses, plus four hold-to-pose variations that also work
  in the air (Superman, Can-Can…). Chain them before the timer runs out to bank cash.
- **City** — an 8×8-block island: downtown towers with alleys, a park with hills, a dirt
  jump park, a skate plaza, a construction site with container gaps, a civic plaza with
  stair sets, a concrete skate park (half-pipe, roll-in, funbox, quarter wall, spine) and
  the Wheelie Works shop. Traffic obeys lights; cars brake for you.
- **Desert** — a second map (switch with *MAP* on the title or pause menu; the game reloads).
  Dunes and hills ringed by mountains, a highway over them, a motocross park with four lanes
  (tabletops, doubles up to a 26 m triple, whoops and a step-up), the *Big Send* (a 26 m gap
  for motor bikes), and the *Ridge Trail*: a fire road up a long hill and a singletrack back
  down with rollers, tables, a wooden drop and doubles, ending in a dirt jump line. No
  traffic, cops, jobs or shops out there. Landings are judged against the slope you land on.
- **City (New) and Desert (New)** — the two maps remade in Blender (*MAP* steps through all
  four). Traffic follows the roads' lanes and lights, cops chase along the same network.
- **Rider styles** — *RIDER* on the title or pause menu swaps the classic figure for the
  motocross rider modelled in Blender.
- **Homes** — on the city map, the estate on the corner by the sea has three homes for sale:
  the Seaview Apartment ($150,000), the Corner House ($300,000) and the Ocean Mansion
  ($500,000). They're real buildings you go inside: the garage door rolls up as you arrive,
  you ride in, and the purple marker inside opens the home screen to view or buy. A home you
  own is a safe spot: ride in while the cops are after you and they lose you (no escape reward
  for hiding). From the home screen you can sleep till morning or night, swap to any bike you
  own, and choose it as the place you respawn. Your other bikes are parked in the garage. Stop
  anywhere inside and press `F` to get off and walk through the rooms (living room, kitchen,
  bedroom; the mansion adds a great room and a home cinema), then `F` by the bike to ride on.
  Rooms are on the ground floor; the storeys above are only walls and windows.
- **Cops** — patrols notice wheelies, speeding and e-motos. Five heat levels escalate from
  one cruiser to backup, roadblocks, bike cops that follow you through alleys, and a
  helicopter. Break line of sight and stay hidden to escape for a payout. Dawdle or walk
  near a cruiser and it pulls up short, an officer jumps out and runs you down.
- **Progression** — cash from combos, escapes, jobs, races and 25 challenges buys bikes
  and customisation. Progress saves in the browser.
- **Delivery jobs** — stop in an orange ring outside one of six restaurants and accept the
  prompt to pick up an order, then race the clock to the drop-off. Faster drops tip more, wheelies on the way
  add a bonus, crashes damage the order, and deliveries in a row build a streak.
- **Races and wheelie runs** — four checkpoint races (blue rings) and two 60-second
  longest-wheelie runs (pink rings), each with bronze, silver and gold targets.
- **Seasons** — each season hides a new set of collectibles around the city, off the map,
  with its own reward. Season 1 hides 20 Neon Sprockets; find them all for the Aurora
  helmet. Add a season in `src/seasons.js`.
- **Garage** — the title and pause menus (or `G` while riding) list every bike you own;
  pick one and it appears under you, right where you are.
- **Shops you ride to** — next to the spawn are the *Dealership* (buy and switch bikes)
  and the *Customs* garage, whose door rolls up as you arrive. Ride into the glowing ring.
- **Map** — tap the minimap (or press `N`) for the full map; tap it to drop waypoints,
  which get a route on the minimap and a light beacon in the world.
- **Customs** — a *Performance* tab with installable mods that build on each other
  (battery stages, controller, high-current tune, sprocket, weight reduction, brakes,
  tyres) plus a free suspension tune, and an *Appearance* tab with per-part paint from a
  colour picker, wraps, wheel LEDs, a flag pole and a name plate.
- **Helmet cases** — the Customs *Helmets* tab sells cases that drop one of 19 helmets:
  Common, Rare, Epic, Legendary and the super-rare Mythic Graffiti Original (0.5%), plus the
  Ghost Helmet, which has no rarity at all.
- **Day/night cycle and weather** — a 24-minute day (12 minutes of daylight, 12 of night)
  with sunrise and sunset, and weather that drifts between clear, cloudy, fog, rain,
  thunderstorms and storms: falling rain, darker skies, lightning and thunder, and wet
  roads with less grip. Settings can fix the time of day or keep the weather clear.
- **Camera and sound** — four camera modes (a free-look *Move cam* that settles
  behind you: drag the view, or use a gamepad's right stick), zoom in and out
  (scroll, pinch, `+` / `−`, remembered between rides), synthesised audio.

## Code map

| File | What it does |
| --- | --- |
| `src/main.js` | Game states and the main loop |
| `src/physics.js` | Bike dynamics, collisions, crashes |
| `src/bikes.js` | Bike specs, prices, mods and the customisation catalogue — tune the game here |
| `src/bikeModel.js`, `src/rider.js` | Procedural bike meshes; IK-posed rider and ragdoll |
| `src/bikeGlb.js`, `assets/models/` | Detailed glTF bike models, cut into the same moving parts |
| `src/world/` | City and desert generators, terrain/colliders, sky and lighting, day/night cycle and weather |
| `src/world/blendermap.js`, `src/world/roadnet.js`, `assets/maps/` | The maps built in Blender and their road network |
| `src/traffic.js`, `src/traffic_net.js` | Traffic on the grid city, and on any road network (the Blender maps) |
| `src/cops.js` | Police AI |
| `src/tricks.js`, `src/progress.js` | Scoring, save data, challenges |
| `src/helmets.js` | Helmet catalogue, case odds and the helmet model |
| `src/jobs.js`, `src/seasons.js` | Deliveries, races, wheelie runs; season collectibles and rewards |
| `src/input.js`, `src/ui/` | Keyboard/gamepad/touch input, HUD, menus, touch controls |
| `src/audio.js`, `src/effects.js`, `src/camera.js` | Sound, particles, cameras |
| `assets/city/`, `city.html` | New Meridian, a complete American city as glTF models, and a page to walk through it (not used by the game yet); see `assets/city/README.md` |
| `tools/city/` | Scripts that build the city's models and lay it out |

## Credits

The Stark Varg is drawn with "Stark Varg SM"
(https://sketchfab.com/3d-models/stark-varg-sm-bab4fe6d066342eeb96611f37c616311) by
Hari Yojuta (https://sketchfab.com/hariroosi30), licensed under CC-BY-4.0
(http://creativecommons.org/licenses/by/4.0/). It was simplified and re-textured at smaller
sizes for the browser; see `assets/models/stark-varg-LICENSE.txt`.

The Santa Cruz V10 is drawn with "Santa Cruz V10 Downhill Mountain Bicycle"
(https://sketchfab.com/3d-models/santa-cruz-v10-downhill-mountain-bicycle-65e16e9785de4a019e35f599e47c9ee6)
by Arsen Ismailov (https://sketchfab.com/fdgasd7), licensed under CC-BY-4.0, simplified for the
browser; see `assets/models/santa-cruz-v10-LICENSE.txt`.

The KTM is drawn with "KTM 450 EXC"
(https://sketchfab.com/3d-models/ktm-450-exc-d4a99a39c0ff48378ba47af8f8b74dea) by Motocross 3D
(https://sketchfab.com/mx-3d), licensed under CC-BY-4.0. It was levelled, its front end turned
straight, its side stand removed, cut into moving parts and simplified for the browser; see
`assets/models/ktm-450-exc-LICENSE.txt`.

The Yamaha YZ450F is drawn with "2022 Yamaha YZ450F"
(https://sketchfab.com/3d-models/2022-yamaha-yz450f-dfff1637219f44d6bfa3ed3c9708d523) by Res1n
(https://sketchfab.com/Res1n), licensed under CC-BY-4.0. Its rigged fenders were baked into the
rest pose and it was simplified for the browser; see `assets/models/yamaha-yz450f-LICENSE.txt`.
Neither real bike has a kickstarter: the lever on both is the game's own.

The Surron Light Bee X is drawn with a model the owner supplied (a Roblox Studio OBJ export,
`lbxformygame.obj`), converted to glTF, simplified and coloured by part, since it came without
materials or textures.

The helmets use "Full Face MTB Helmet"
(https://sketchfab.com/3d-models/full-face-mtb-helmet-2b0bb690bbca4453b6d385e4ee0f3294) by
chett33 (https://sketchfab.com/chett33), licensed under CC-BY-4.0, simplified and re-painted per
helmet; its original paint job is the Mythic "Graffiti Original". See
`assets/models/helmet-LICENSE.txt`.

The city in `assets/city/` uses open-source packs by Quaternius, Kenney, KayKit, Poly Haven and
EZ-Tree next to models built for this project. The full list with licences is in
`assets/city/ASSET_SOURCES.md`.

Bike and brand names belong to their respective owners; this is an unaffiliated fan
project. three.js is MIT licensed (see `vendor/THREE-LICENSE`).

## Roadmap

Planned, not built yet:

- **Online multiplayer** — needs a server; the game is currently static files.
- **Season pass** — a reward track on top of the seasons in `src/seasons.js`.

