# Just Physics

A 3D game about a man made of boxes who has **no animations**. No clips, keyframes, motion
capture, walk cycles or scripted poses. He stands, walks, runs, stumbles, falls and gets back
up because 25 joint muscles pull on 16 rigid bodies, and a controller that only sees his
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
| Muscle, box and time sliders | `I` | Inspector |
| Back to the start, pause, mute | `R`, `P`, `M` | |

## How it works

**Engine.** [MuJoCo](https://mujoco.org) 4.2 compiled to WebAssembly, stepping at a fixed 200 Hz.
three.js only draws: every mesh copies the position and rotation MuJoCo computed for its body.

**Body** (`model/humanoid.xml`, written by `train/make_model.py`). Head, chest, belly, pelvis,
upper arms, forearms, hands, thighs, shins and feet are separate rigid bodies with their own mass
(68.8 kg in total) and collider. Hinges with limits join them. Each joint axis has a muscle: a
spring-damper motor with a maximum torque.

**Senses** (`src/senses.js`). Fifty times a second he measures his tilt, joint angles and speeds,
centre of mass, *capture point* (where he would fall to) against each foot, foot pressure, the
ground height around his feet, and how far each joint is from neutral. Press `V` to see it.

**Brain** (`src/brain.js`, `model/*.bin`). Two small neural networks, one for being on his feet and
one for getting there. Senses go in, muscle targets come out. They have no clock, no memory and
no stored motion, so every step he takes is a reaction to the state his body is in at that moment.

**Learning** (`train/`). He learned by trial and error in the same physics engine: many copies of
him try things in parallel and get scored on going the asked way, staying upright and not wasting
effort. No motion data is involved. While he learned he was shoved, loaded with weights and put on
stairs, ramps and rubble. Getting up was learned backwards, on a ladder of starting positions from a
squat down to flat on the floor, by two roads: over his back and over his belly.

**No invisible hand.** The game only ever writes muscle targets, muscle strength and "this hand is
gripping". It never applies an outside force to him and never moves his body, except to place him
at the start. The tests check that.

**Hands.** To pick something up, the palms are driven to its sides from wherever they really are.
On touch, a joint is made between hand and object. It lets go if the load drags it too far.
Anything over 14 kg he only pushes.

**Knocks.** A hard hit to the head or chest loosens his muscles for a moment, so he goes down like
a ragdoll and has to get up again. If he strains on the floor without moving, he squirms (random
muscle twitches, different every time), goes slack and tries again from wherever that leaves him.

## Code map

| File | What it does |
| --- | --- |
| `src/sim.js` | The world: fixed steps, gate, sweeper, box thrower. No drawing, so tests run it too |
| `src/level.js` | The playground as data; colliders and pictures both come from it |
| `src/dummy.js` | Senses to brain to muscles, falling and recovery, arms and grip |
| `src/senses.js`, `src/brain.js` | What he feels, and the network |
| `src/view.js`, `src/main.js`, `src/input.js`, `src/sound.js` | Drawing, loop and camera, controls, thuds |
| `train/env.cpp`, `train/gym.py`, `train/ppo.py`, `train/school.py` | The gym, its levels, and the learning |
| `test/stages.mjs`, `test/parity.mjs` | One measured check per build stage; game senses equal training senses |

## Tests and training

```bash
node ragdoll/test/parity.mjs
node ragdoll/test/stages.mjs            # or: stages.mjs 5 7  for just those stages

pip install mujoco==4.2.0 jax numpy     # training needs these and g++
python ragdoll/train/ppo.py walk runs/walk
python ragdoll/train/export.py runs/walk/last.npz ragdoll/model/walk.bin

python ragdoll/train/school.py runs/walk/last.npz runs/getup_start.npz     # standing skill for a new getup brain
python ragdoll/train/ppo.py getup runs/getup --init runs/getup_start.npz --set LADDER=0.8
```

`src/senses.js` and `observe()` in `train/env.cpp` must stay identical, and so must the muscle
scales in `src/senses.js` and `train/gym.py`. Changing the body means training again.

MuJoCo is Apache-2.0 (`vendor/MUJOCO-LICENSE`).
