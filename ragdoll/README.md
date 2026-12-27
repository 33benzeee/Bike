# Just Physics

A 3D game about a man made of boxes who has **no animations**. No clips, keyframes, motion
capture, walk cycles or scripted poses. He stands, walks, runs, stumbles, falls and gets back
up because 41 joint muscles pull on 36 rigid bodies, and a controller that only sees his
physical state decides how hard.

```bash
npm start                     # from the repo root, then open http://localhost:8080/ragdoll/
```

## Controls

| | Keyboard / mouse | Touch |
| --- | --- | --- |
| Walk / run | `W A S D` / hold `Shift` | Left stick / push it all the way |
| Crouch, bend | hold `C`, hold `B` | CROUCH |
| Grab, carry, push | hold `E` | GRAB (tap on, tap off) |
| Toss what he holds | `Q` | TOSS |
| Throw a box at a spot / at him | click / `F` | tap / THROW BOX |
| Go limp | hold `X` | GO LIMP |
| Look, zoom | drag, scroll | drag, pinch |
| See what he senses | `V` | Senses |
| Who he is, motors, boxes, time | `I` | Inspector |
| Next lab scene, slow motion | `N`, `T` | Next, Slow |
| Back to the start, pause, mute | `R`, `P`, `M` | |

**Senses** shows his centre of mass, where he would fall to, the push of the ground, what he expects
to be hit by (a ring, grey until he has noticed) and how hard each part is working (blue is easy,
red is all it has).

## Test lab

Press **Test lab** on the menu. Nineteen scenes, each a situation and not a clip: the machine or the
box is real, what he does about it is up to him. *Showreel* plays them all.

| Scene | What it shows |
| --- | --- |
| Standing, Balance, Stumble, Hit while off balance | staying up, recovery steps, a second hit at a bad moment |
| Incoming box, Hit reactions, From behind, Too heavy, Car | seeing it, covering, ducking, slipping aside, holding what hurts, being overpowered |
| Ice, Moving ground, Drunk | hardly any grip, a floor that rocks and slides, a bad sense of balance |
| Falling, High fall, Down the stairs, Over the wall | hands out, chin in, tumbling |
| Something to hold, Getting up | a rail or a wall for support; from back, belly, side and sitting |
| No two alike | the same ball thrown at six different characters |

## How it works

**Engine.** [MuJoCo](https://mujoco.org) 4.2 compiled to WebAssembly, stepping at a fixed 200 Hz.
three.js only draws: every mesh copies the position and rotation MuJoCo computed for its body.

**Body** (`model/humanoid.xml`, written by `train/make_model.py`). Head, chest, belly, pelvis,
upper arms, forearms, palms, finger bones, thighs, shins and feet are separate rigid bodies with their own mass
(68.8 kg in total) and collider, joined by hinges with limits.

Fifty times a second this happens, for every person in the world:

```
 senses ──► balance ──► foresee ──► reflex ──┐
   │        (how far     (what will  (guard,  │ wishes: step back, crouch, bend, hurry
   │         off he is)   hit me,     duck,   ▼
   │                      when,       slip) brain (stand and walk | get up)    
   │                      where)        │     │  an angle for every joint
 contacts ──► dazed, hurt ──────────────┤     ▼
 surroundings ──► a hand on the rail ───┴──► motors ──► torque ──► physics
```

**Motors** (`src/motors.js`). Each of the 25 joint axes has a PD motor. 200 times a second:
`torque = stiffness * (wanted - actual) - damping * speed`, never more than its limit. A load or a
blow bigger than the limit wins. Nothing can set an angle. What is *wanted* comes in layers: the
brain says something for every joint, and reflexes, hands, holding on and falling can talk over it
for the joints they need. A layer fades in and out and its target has a top speed, so nothing snaps.
*Activation* per body part (0 slack, 1 normal, above 1 braced) scales stiffness, damping and torque
limit together and takes time to build, like a real muscle's.

**Brains** (`src/brain.js`, `model/*.bin`). Two small neural networks: one for being on his feet and
one for getting up. Senses go in, joint targets come out. They have no clock, no memory and
no stored motion, so every step he takes is a reaction to the state his body is in at that moment.

**Balance** (`src/balance.js`). From his centre of mass and its speed comes the *capture point*, the
spot where a foot would have to be to stop him. How far that is outside his feet is his `wobble`,
0 to 1. The reflexes, the reach for support and the fall all use it, so someone who is already
stumbling reacts differently from someone who is standing.

**Foresight and reflexes** (`src/foresee.js`, `src/reflex.js`). He only sees what is in front of him
and sometimes hears the rest. After his reaction time he knows, with an error, when something will
reach him, how high, from which side and how hard. Then he picks something to do: watch it, shrug it
off, guard, turn a shoulder, slip his head off its line, duck, hunch, step aside or dodge. The choice
is random, weighted by the threat and by who he is. Arm angles are worked out on the spot
from where the thing will really land. An unexpected knock makes him flinch, and a hard one makes him
hold the spot.

**Falling and getting up** (`src/falls.js`, `src/recovery.js`). Past the point of saving he
stops trying to stand: hands go to where he will land, hips and knees fold, and his head and
shoulders pull away from whichever side is down, going by how his chest feels gravity. When he has stopped tumbling the
getting-up brain starts from wherever he lies. If he strains without moving, he squirms and tries
again.

**Surroundings** (`src/surroundings.js`). When he wobbles he looks for a wall, a rail or something
heavy within reach and puts a hand on it. Round a rail his fingers hook, then close.

**Shoving** (`src/shove.js`). When something loose and heavy is right in his way, or he has just
walked into it, his hands come up with the palms flat: against the front of a tall thing, on top of a
low one, which he stoops for. He leans in, puts his legs into it when it will not budge and keeps
stepping to stay behind it. His hands drop when it is gone. What only brushes his shoulder he walks past.

**Hands** (`src/fingers.js`). Four fingers and a thumb, two bones each, all solid, one muscle per
finger pulling a tendon over both its joints. The game only says how far to close and how hard to
pull; the fingers stop where something stops them. What he holds, a crate between his palms or a rail
in his fist, stays there by squeeze and friction alone, and can be knocked or pulled out. When it
slips he squeezes harder, and he keeps his elbows out so that his forearms do not push it down. The rest
follows from what his arms are up to: spread when he guards or gets a fright, a slow fist when it hurt, jazz hands
when he loses his balance, and now and then a wave or a thumbs up when nothing happens.

**Learning** (`train/`). He learned by trial and error in the same physics engine: many copies of
him try things in parallel and get scored on going the asked way, staying upright and
not wasting effort. No motion data is involved.

**No invisible hand.** The game only ever writes motor targets and motor strength. Nothing
sticks to his hands. It never applies an outside force to him and never moves his body, except to place him at
the start of a scene. The tests check that.

**Knocks.** How dazed he gets goes by the shove his head or chest took (force times time), not by the
peak. It loosens his motors for a moment. Bad ones let go completely.

## Everything you can set

**Who he is** (`src/traits.js`, sliders in the Inspector). All 0 to 1. `sim.dummies[0].setTraits('nervous')`
or `setTraits({ reflexes: 1, fear: 0 })`.

| Trait | Normal | What it changes |
| --- | --- | --- |
| `reflexes` | 0.5 | reaction time, 0.42 s at 0, 0.12 s at 1 |
| `balance` | 0.8 | below 0.8 his sense of balance gets noisy |
| `strength` | 0.5 | motor torque, 65% to 135% |
| `stiffness` | 0.5 | how firmly joints hold their angle, 70% to 130% |
| `recovery` | 0.5 | below 0.5 he stays down longer |
| `fear` | 0.5 | how easily he flinches, covers up and backs off |
| `intensity` | 0.5 | how big his reactions are |
| `coordination` | 0.6 | how well his hands and timing match what is coming |
| `sturdiness` | 0.5 | how well he braces, how much of a knock dazes him |

Ready-made: `normal`, `alert`, `nervous`, `sleepy`, `tough`, `frail`, `drunk`.

**Motors** (`MOTOR` in `src/motors.js`, or live on `sim.dummies[0].motors.tune`)

| | Default | |
| --- | --- | --- |
| `strength` | 1 | torque limits and stiffness together |
| `stiffness` | 1 | extra on the proportional gain |
| `damping` | 1 | on the derivative gain |
| `wake`, `slack` | 4.5, 17 | how fast activation builds and drops, per second |
| `limit` | 1.6 | torque limits never grow past this many times normal |
| `fast`, `brake` | 20, 0.12 | joints faster than this (rad/s) get extra damping |
| `snap` | 24 | reflex targets never move faster than this (rad/s) |
| `over` | 0.3 | how far past a joint's end a target may go (rad) |

The gains and torque limit of each joint are in `model/humanoid.xml` (`kp`, `kv`, `forcerange`).

**Seeing** (`SIGHT` in `src/foresee.js`)

| | Default | |
| --- | --- | --- |
| `ahead` | 1.7 | how many seconds ahead he looks |
| `view`, `sharp` | 1.75, 0.9 | half his field of view, and its sharp part (rad) |
| `hear` | 0.35 | chance that he hears something from behind |
| `min` | 0.7 | slowest thing worth a look (m/s) |

**Reflexes** (`REFLEX` in `src/reflex.js`)

| | Default | |
| --- | --- | --- |
| `guardReach` | 0.3 | how far in front his palms go (m) |
| `duck`, `bend` | 0.42, 0.8 | how deep he ducks: knees (m), waist (rad) |
| `lean`, `slip` | 0.6, 1.0 | slipping aside: tilt (rad), step speed (m/s) |
| `backOff` | 0.65 | speed he backs away with (m/s) |
| `flail`, `flailFrom` | 1, 0.45 | how far his arms swing out when he loses his balance, and the wobble that starts it |
| `tense` | 1.25 | activation when bracing |
| `after` | 0.3 | how long he stays covered (s) |
| `hurts` | 16 | a shove harder than this (Ns) makes him hold the spot |
| `dazeHead`, `dazeChest` | 16, 75 | a shove harder than this (Ns) loosens his motors |

**Falling** (`FALL` in `src/falls.js`)

| | Default | |
| --- | --- | --- |
| `gone` | | below these he counts as down: chest upright 0.35, pelvis upright 0.2, height 0.38 m |
| `tip`, `drop` | 0.62, 0.75 | leaning this far and dropping: stop trying to stand |
| `reach` | 0.75 | how far out his hands go (m) |
| `soft`, `brace` | 0.9, 1.35 | activation while tumbling, and in his arms |
| `right` | 1 | how strongly his head and shoulders pull away from the ground |
| `side`, `back`, `front` | 0.7, 1.2, 0.6 | how far his waist bends for that when his side, back or front is down (rad) |
| `sit`, `knee` | 0.8, 1.4 | hips and knees on the way down (rad) |
| `early` | 0.92 | hips lower than this (m) and dropping counts as falling |

**Holding on** (`GRAB` in `src/surroundings.js`): `reach` 0.95 m, `from` 0.45 (the wobble that sets it
off), `slip` 0.11 m, `thin` 0.05 m (half as thick as this can be gripped, others only leaned on).
**Shoving** (`SHOVE` in `src/shove.js`): `heavy` 15 kg and up, `see` 0.95 m ahead, `push` 100 N per palm.
**Carrying** (`CARRY` and `HOLD` in `src/hands.js`): 14 kg; `squeeze` 10 N per kg.
**Hands** (`GRIPS` and `FINGERS` in `src/fingers.js`): one line per hand shape; `strength` of his grip,
`bored` 22 s before he gets silly.

**A scene of your own** (`src/scenes.js`) is an object with `id`, `title`, `say`, `cam` and a `make`
that returns a room. `room({ people: [{ start: [x, y, yaw], traits: 'nervous', lie: 'back' }], slick: 0.05 })`
sets who is there and how slippery it is. In `drive`, `sim.throwAt(0, { a, dist, speed, mass, at, ball })`
throws things and `addRod`, `addDeck` and `addCar` add machines.

## Code map

| File | What it does |
| --- | --- |
| `src/sim.js` | The world: fixed steps, people, thrown things. No drawing, so tests run it too |
| `src/level.js`, `src/scenes.js` | The playground and the lab, as data; colliders and pictures both come from it |
| `src/dummy.js` | One person: joins up everything below |
| `src/senses.js`, `src/brain.js` | What he feels, and the networks |
| `src/motors.js` | PD motors, layers, activation, limits |
| `src/balance.js` | Capture point, wobble, orders for the walking brain |
| `src/contacts.js` | What touched him, where and how hard |
| `src/foresee.js`, `src/things.js` | What is coming, and where things are |
| `src/reflex.js`, `src/poses.js` | What he does about it, and the arm and neck maths |
| `src/falls.js`, `src/recovery.js` | Going down, getting up |
| `src/fingers.js` | Hand shapes, wrists, grip, and the jokes |
| `src/surroundings.js`, `src/hands.js` | Support from walls and rails; grabbing, carrying, tossing |
| `src/shove.js` | Leaning on heavy things with flat palms |
| `src/belief.js` | What he may reach for, and where he believes it is. His eyes plug in here |
| `src/traits.js` | Who he is |
| `src/view.js`, `src/main.js`, `src/input.js`, `src/sound.js` | Drawing, loop and camera, controls, thuds |
| `train/env.cpp`, `train/gym.py`, `train/ppo.py`, `train/school.py` | The gym, its lessons, and the learning |
| `test/stages.mjs`, `test/lab.mjs`, `test/parity.mjs` | Measured checks per build stage and per situation; game senses equal training senses |

## Tests and training

```bash
node ragdoll/test/parity.mjs
node ragdoll/test/stages.mjs            # or: stages.mjs 5 7  for just those stages
node ragdoll/test/lab.mjs               # or: lab.mjs 2 3 motors

pip install mujoco==4.2.0 jax numpy     # training needs these and g++
python ragdoll/train/ppo.py walk runs/walk
python ragdoll/train/export.py runs/walk/last.npz ragdoll/model/walk.bin

python ragdoll/train/school.py runs/walk/last.npz runs/getup_start.npz     # standing skill for a new getup brain
python ragdoll/train/ppo.py getup runs/getup --init runs/getup_start.npz --set LADDER=0.8
```

`src/senses.js` and `observe()` in `train/env.cpp` must stay identical, and so must the muscle
scales in `src/senses.js` and `train/gym.py`. Changing the body means training again.
The gym also has `fall` lessons. The brain they made landed harder than the reflex in
`src/falls.js`, so the game does not use one.

## Limits

- He is made of boxes, fingers included: no soft skin. His palms are rubbery to make up for it.
- He lifts things with a hand on each side. Wide or heavy ones he only pushes, and he does not pick
  things up with his fingers.
- His arms cannot stop much. About 5 kg at 7 m/s is what a good guard handles; past that he has to
  get out of the way or go down.
- He sees positions and speeds of things from the simulation, with a delay, errors and a field of
  view. There is no camera image behind it.
- Which reaction he picks is a rule with chance in it. How his legs and body carry it out is learned.
- Every person costs about as much as the first one. Six at once is fine on a laptop and heavy on an
  old phone.

MuJoCo is Apache-2.0 (`vendor/MUJOCO-LICENSE`).
