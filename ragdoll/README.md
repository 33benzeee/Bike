# Just Physics

A 3D game about a man who has **no animations**. No clips, keyframes, motion capture, walk cycles
or scripted poses. He stands, walks, runs, stumbles, falls and gets back up because 41 joint muscles
pull on 36 rigid bodies, and a controller that only sees his physical state decides how hard.

He comes in three characters: the **box man**, made of boxes, the **round man**, all rolls, with a belly
that swings behind the rest of him, and the **wobbly man**, long, red, loose in the waist and never quite
sure where his eyes are. Pick one on the menu.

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
| Back to the start | `R` | Inspector |
| Pause, mute | `P` or `Esc`, `M` | Pause, the speaker |

**Pause** stops the world, and *Carry on* goes on from that very moment, in the playground or in a scene.
Going to another scene starts clean: nothing left on (Crouch, Grab), no hits, all his dignity. The game
remembers whether the sound was on.

**The Inspector** changes how he looks, his muscles, who he is and the world, while he is doing things. On
a phone it is a low sheet and he stays in the picture above it. *Back to normal* undoes all of it, except which
character he is. People who come to a scene with traits of their own keep them.

**Senses** shows his centre of mass, where he would fall to, the push of the ground, what he expects
to be hit by (a ring, grey until he has noticed) and how hard each part is working (blue is easy,
red is all it has). *What he sees* is a small picture of exactly what his two eyes pick up. The line
next to it says what he is up to, and what the day has cost him in dignity.

## Test lab

Press **Test lab** on the menu. Each scene is a situation and not a clip: the machine or the box is
real, what he does about it is up to him. *Showreel* plays them all.

| Scene | What it shows |
| --- | --- |
| Just standing, Rush hour, A nice walk, Bad timing | staying up, recovery steps, a second hit at a bad moment |
| Incoming box, Where does it hurt?, Behind you!, Forty kilos, Road safety | seeing it, covering, ducking, slipping aside, holding what hurts, being overpowered |
| Look out, Eyes shut, Catch his eye, It is only foam | what he can and cannot see, and how jumpy it leaves him |
| Ice, Moving ground, One too many | hardly any grip, a floor that rocks and slides, a bad sense of balance |
| Falling over, The quick way down, Down the stairs, Low wall | hands out, chin in, tumbling |
| Something to hold, Ten fingers, Monday morning | a rail or a wall for support; things to grab; from back, belly, side and sitting |
| Six opinions | the same ball thrown at six different characters |
| *Bad ideas:* Rakes, Wet floor, Lift off, The gauntlet, Cheap shots, Stay down, Queue, Special delivery, Roundabout, Trampoline, Big ball, small ball | eleven silly machines, each with real weights, hinges, springs and motors |

## How it works

**Engine.** [MuJoCo](https://mujoco.org) 4.2 compiled to WebAssembly, stepping at a fixed 200 Hz.
three.js only draws: every mesh copies the position and rotation MuJoCo computed for its body.

**Body** (`model/humanoid.xml`, written by `train/make_model.py`). Head, chest, belly, pelvis,
upper arms, forearms, palms, finger bones, thighs, shins and feet are separate rigid bodies with their own mass
(68.8 kg in total) and collider, joined by hinges with limits.

Fifty times a second this happens, for every person in the world:

```
 senses ──► balance ──► eyes ──► foresee ──► reflex ──┐
   │        (how far     (what he  (what will  (guard,  │ wishes: step back, crouch, bend, hurry
   │         off he is)   can see)  hit me,     duck,   ▼
   │                      ▲         when,       slip) brain (stand and walk | get up)
   │                      │         where)        │     │  an angle for every joint
 contacts ──► dazed, hurt └── look there ◄────────┤     ▼
 surroundings ──► a hand on the rail ─────────────┴──► motors ──► torque ──► physics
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

**Eyes** (`src/eyes.js`). Two eyes take turns sending some 400 lines of sight into the world, packed
close where he looks and thin towards the edge. Whatever a line hits first is what he sees there, so a
wall, somebody in the way or his own hands hide what is behind them. From those hits he works out where
a thing is, how big it is and, over several looks, how fast it goes. How heavy it is he guesses from
its size. Ground he never looked at he takes to be level, and he trips over the step he missed. The eyes
go to whatever is most interesting, the head follows them, he blinks, and he shuts them just before
something lands. His neck follows his eyes, unless a reflex or his balance needs it. They can be fooled: a rolling ball holds them while a box comes in from the other
side, he does double takes, and a hard knock on the head sends them round in circles.

**Foresight and reflexes** (`src/foresee.js`, `src/reflex.js`). He knows what his eyes tell him, and
sometimes hears the rest, late and roughly. After his reaction time he knows, with an error, when something will
reach him, how high, from which side and how hard. Then he picks something to do: watch it, shrug it
off, guard, turn a shoulder, slip his head off its line, duck, hunch, step aside or dodge. The choice
is random, weighted by the threat and by who he is. Arm angles are worked out on the spot
from where the thing will really land. An unexpected knock makes him flinch, and a hard one makes him
hold the spot. First comes a start: chin in, shoulders up, knees soft. Something big can freeze him with his arms
out before he runs for it. A car does so every time: hands up, stiff as a board, and then he can't decide
whether to run forwards or back. A fright can also make him drop what he is carrying, and then he has to
look at it. When he really is losing his balance his arms go round in circles, until something is about to
hit him and he needs them. Each hand chases a point a bit ahead of itself on a circle that lies the way he tips and
grows as it gets worse, so how fast they go round is up to his arms.

**What he makes of it** (`src/feelings.js`, `src/antics.js`). Knocks leave him jumpy for a while, which adds to
his fear, speeds him up and keeps his hands half raised. He looks where it came from, at the thing, and
back up. He hears loud thuds, and notices other people being hit or falling if he can see them or they land next to him. Then he makes something of it: hops
on one leg, holds his backside, peeks out from behind his arms, does a double take, looks round for who did that,
wipes his brow, or shakes a fist. None of these runs on a clock. Each is a goal and a feeling: the hand goes to the
spot that really got it, or to where he believes the thing is, and it is over when the feeling is used up. Pain eases
under a hand, anger burns off by swinging, sweat has to be wiped away. The beat is the arm's own: it turns round when
the hand gets there or gets no further. A double take is a guess that turns out wrong: he thinks he knows what it
is, something keeps nagging, and when that adds up his head whips back. If it doesn't, nothing happens. The muscles
still have to do it all, and a shove in the middle wins.
How much of a scene he makes is his fear and reaction size together. Lying down, he covers his head.

**Falling and getting up** (`src/falls.js`, `src/recovery.js`). Past the point of saving he
stops trying to stand: hands go to where he will land, hips and knees fold (more when he goes fast or has far to
fall, and most on the side that comes down first), and his head and
shoulders pull away from whichever side is down, going by how his chest feels gravity. When he has stopped tumbling the
getting-up brain starts from wherever he lies. If he strains without moving, he squirms and tries
again.

**Surroundings** (`src/surroundings.js`). When he wobbles he looks for a wall, a rail or something
heavy within reach and puts a hand on it. Round a rail his fingers hook, then close.
Only what he has seen, or is touching, counts (`src/belief.js`).

**Shoving** (`src/shove.js`). When something loose and heavy is right in his way, or he has just
walked into it, his hands come up with the palms flat: against the front of a tall thing, on top of a
low one, which he stoops for. He leans in, puts his legs into it when it will not budge and keeps
stepping to stay behind it. His hands drop when it is gone. What only brushes his shoulder he walks past.

**Hands** (`src/fingers.js`). Four fingers and a thumb, two bones each, all solid, one muscle per
finger pulling a tendon over both its joints. The game only says how far to close and how hard to
pull; the fingers stop where something stops them. What he holds, a crate between his palms or a rail
in his fist, stays there by squeeze and friction alone, and can be knocked or pulled out. When it
slips he squeezes harder, and he keeps his elbows out so that his forearms do not push it down. The rest
follows from what his arms are up to: spread when he guards or gets a fright, laid on the spot that hurts, palms
up when he asks who did that, closed when he shakes a fist, jazz hands when he loses his balance, and now
and then a wave or a thumbs up when nothing happens. With a hat on he takes care to keep his hands under it.

**Learning** (`train/`). He learned by trial and error in the same physics engine: many copies of
him try things in parallel and get scored on going the asked way, staying upright and
not wasting effort. No motion data is involved.

**No invisible hand.** The game only ever writes motor targets and motor strength. Nothing
sticks to his hands. It never applies an outside force to him and never moves his body, except to place him at
the start of a scene. The tests check that.

**Knocks.** How dazed he gets goes by the shove his head or chest took (force times time), not by the
peak. It loosens his motors for a moment. Bad ones let go completely.

## Everything you can set

**Character** (`src/bodies.js`, the three buttons on the menu, `Character` in the Inspector). The round man
has the same bones, joints, muscles and weight as the box man, so the same brains move him. Everything
else about him is his shape: he rolls where the box man lies still, his knees and belly keep what he holds
further off, his fingers are as thick as sausages. The belly is 3 kg on springs. Changing him in the
playground keeps his place, his speed and his hat; a lab scene starts again. The game remembers the choice.
`new Sim(mj, files, { body: 'round' })` makes everybody in a world round. `train/make_model.py` writes both
model files, the round one out of the finished box man (`train/make_round.py`), so change the box man first
and never `model/round.xml` by hand.

The **wobbly man**'s body is based on a 3D model by pyke, brought in by the owner of this project and changed by
us: put on our bones, with a new head, chest, hands and feet. `train/wobbly_skin.py` says what was done to it.
He too has the box man's bones, joints, muscles and weight, and the same brains. He is clumsy because of what he is made of:
- He can mind his legs or his back, not both. While he walks, his waist has 14% of its pull sideways and his arms 8%, so
  he bends and swings by himself. Standing still or running he holds himself better.
- He is late to pull himself together (`wake`), brakes half as hard (`halt`), a knock dazes him sooner (`sturdiness`), and whirling
  arms confuse his legs (`heed`). His first go at getting up is half-hearted and grows with every second (`grit`).
- His pupils are weights of 16 g on two hinges in each eye, with some oil and a springy rim. Nobody tells them where to
  look; he sees straight ahead whatever they do.

Hit by a box of 4 to 12 kg while walking he goes down about 9 times in 30, the box man 2 times. Walking and standing on flat
ground he does not fall. All those numbers are in `src/bodies.js`. How big his eyes are is one number, `EYE` in `train/make_wobbly.py`;
then run `python train/make_model.py`. `model/wobbly.xml` and `model/wobbly-skin.json` are made by scripts, so never change them by hand.

**Hats** (`src/wardrobe.js`, `Hat` in the Inspector). Traffic cone, top hat, bucket, chef's hat,
saucepan, party hat, rubber duck and three hats at once. Each is a loose body of blocks, 0.07 to
0.55 kg, that stays on because it fits over his head and falls off when physics says so. It is put
on when a run starts and never put back. Another hat is another world with him in the same place
(`carryOver`), but a lab scene starts again. In a scene: `{ start: [0, 0, 0], wear: 'cone' }`, or
`'random'`, or `'none'`; `new Sim(mj, files, { wear })` sets it for everyone without one. The bucket
comes down over his eyes, and since his eyes are lines of sight, he really cannot see in it, so
`'random'` never picks it. Every hat is made to measure for the head it goes on (`crown` in `src/bodies.js`): on
the round one it sits deeper and pinches a little, or it would slide off. Googly eyes (off by default) are in the drawing only; he sees with the real ones.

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

**Eyes** (`EYES` in `src/eyes.js`)

| | Default | |
| --- | --- | --- |
| `fine` | 1.5 | gap between lines of sight where he looks (degrees) |
| `coarse`, `edge` | 0.24, 7 | how fast that gap grows away from there, and its largest (degrees) |
| `crowd` | 1.2 | gaps this much wider with more than two people |
| `side`, `up`, `down`, `nose` | 95, 45, 68, 58 | how far he sees each way (degrees) |
| `turn`, `speed` | 0.7 and 0.5, 11 | how far (rad) and how fast (rad/s) his eyes turn |
| `budge` | 0.09 and 0.3 | a thing has moved once it is this far from its place (m, and per m of its size) |
| `keep` | 4 | how long he remembers a loose thing he no longer sees (s) |
| `flinch` | 0.03 to 0.16 | shuts his eyes this long before a hit, brave to scared (s) |
| `twice` | 0.35 | chance of a double take at something odd |
| `dizzy`, `spin` | 9, 7 | a knock on the head that sets his eyes wandering (Ns), and how fast (rad/s) |

A person made with `blind: true` sees nothing, one with `deaf: true` hears nothing coming, and one
with `alert: false` has no reflexes and doesn't look.

**Ears** (`EARS` in `src/ears.js`). Rolling, sliding, bangs, motors, people landing, and anything so fast
that it whooshes. A box that flies quietly is quiet.

| | Default | |
| --- | --- | --- |
| `aim`, `far` | 0.24, 0.35 | how far off he is about which way (rad) and how far away (0.35: about a third) |
| `wall`, `vague` | 0.3, 1.6 | what a wall leaves of the loudness, and how much worse his guesses get |
| `quiet`, `whoosh` | 0.5, 13 | the faintest he hears; how fast a thing must fly to be heard (m/s) |
| `keep` | 3 | how long he remembers where a noise came from (s) |
| `whirr` | 0.35 | the least a motor makes per m/s, however light the thing it moves |

**What he expects** (`SIGHT` in `src/foresee.js`)

| | Default | |
| --- | --- | --- |
| `ahead` | 1.7 | how many seconds ahead he looks |
| `hear`, `near` | 0.35, 0.8 | chance that he makes something of a noise coming nearer (more if it is loud or he is scared), and how long before it lands (s) |
| `min` | 0.7 | slowest thing worth a look (m/s) |
| `nerves` | 0.1 | the part of his reaction time that is not seeing (s) |
| `edge`, `other` | 0.8, 0.35 | how fast it sinks in from the corner of his eye, and while he watches something else |
| `swing` | 0.06 | how much longer it takes him to make out that something swings round (s) |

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
| `drama` | 1 | how much of a scene he makes of everything; fear and reaction size do the rest |
| `beat` | 0.45 | how often a surprise takes a moment to sink in |
| `windmill` | 1 | when he really is losing it his arms go round in circles: how big (0 never) |
| `whirlFrom`, `whirlFor` | 0.9, 0.8 | the wobble that sets that off, for about how long (s) |
| `circle`, `lead` | 0.22 + 0.14, 0.8 + 0.7 | how wide the circles are (m), how far ahead of itself each hand reaches (rad), and how much more of both when he is really going over |
| `tight`, `heed` | 1.35, 0.3 | meanwhile: how hard his trunk holds still, how much of the whirling his balance is told about. Without these two he falls more than twice as often in Stumble |
| `drop` | 1.2 | how easily a fright makes him drop what he carries. A tough one never does |
| `start`, `startFor` | 1, 0.15 | the start he gives first: size, length (s) |
| `startle` | 0.3, 0.08, 0.02 | the worse the fright, the more his hands fly up to here: ahead of, beside and above his shoulders (m) |
| `least` | 0.4 | how much of a guard he puts up for something harmless or missing him |
| `turnAway`, `whirl` | 0.35, 1.8 | how often he turns his back on it, how fast he turns (rad/s) |
| `lookAway` | 0.8 | how often a frightened man looks away at the last moment |
| `stagger`, `reel` | 0.55, 0.5 | going with a knock: steps (m/s), trunk (rad) |
| `curious` | 1 | how long he looks at things afterwards |
| `jumpy`, `calm` | 0.6, 12 | fear added when fully rattled, and how long an ordinary man takes to calm down (s) |
| `wary` | 0.8 | how firmly he keeps his hands up while more may be coming |
| `loud`, `near` | 9, 4.5 | thud that startles him (Ns at a metre), how near other people have to be to get a look (m) |
| `hide`, `hideFor` | 0.95, 1.0 | covering his head on the ground: how firmly, for at most how long (s) |
| `hurts` | 11 | a shove harder than this (Ns) makes him hold the spot |
| `dazeHead`, `dazeChest` | 16, 75 | a shove harder than this (Ns) loosens his motors |

**The fuss he makes** (`GAG` in `src/antics.js`)

| | Default | |
| --- | --- | --- |
| `slow` | 0.03 | a hand that gets nearer slower than this (m/s) is not going to get there and turns round |
| `touch` | 0.12 | a palm this near the sore spot is on it (m) |
| `ease` | 0.22, 0.6 | how fast pain goes by itself, and how much faster with a hand on it (per second) |
| `burn` | 0.1, 0.27 | how fast anger goes by itself (per second), and with every metre the fist travels |
| `bear` | 0.75 | the share of his weight a leg that does not hurt will take |
| `leap`, `spring` | 0.45 + 0.3, 0.5 + 0.3 | hopping: how deep the good knee gives (rad), and the speed up at which it stops pushing (m/s), each with how much of that is pain |

**Falling** (`FALL` in `src/falls.js`)

| | Default | |
| --- | --- | --- |
| `gone` | | below these he counts as down: chest upright 0.35, pelvis upright 0.2, height 0.38 m |
| `tip`, `drop` | 0.62, 0.75 | leaning this far and dropping: stop trying to stand |
| `reach` | 0.75 | how far out his hands go (m) |
| `soft`, `brace` | 0.9, 1.35 | activation while tumbling, and in his arms |
| `right` | 1 | how strongly his head and shoulders pull away from the ground |
| `side`, `back`, `front` | 0.7, 1.2, 0.6 | how far his waist bends for that when his side, back or front is down (rad) |
| `sit`, `knee` | 0.8, 1.4 | hips and knees on the way down, on an ordinary fall (rad) |
| `tuck`, `under` | 0.35, 0.35 | how much more they fold when he goes fast with room to fall, and on the side that comes down first |
| `early` | 0.92 | hips lower than this (m) and dropping counts as falling |

**Holding on** (`GRAB` in `src/surroundings.js`): `reach` 0.95 m, `from` 0.45 (the wobble that sets it
off), `slip` 0.11 m, `thin` 0.05 m (half as thick as this can be gripped, others only leaned on).
**Shoving** (`SHOVE` in `src/shove.js`): `heavy` 15 kg and up, `see` 0.95 m ahead, `push` 100 N per palm.
**Carrying** (`CARRY` and `HOLD` in `src/hands.js`): 14 kg; `squeeze` 10 N per kg.
**Hands** (`GRIPS` and `FINGERS` in `src/fingers.js`): one line per hand shape; `strength` of his grip,
`bored` 22 s before he gets silly.

**Sound** (`SOUND` in `src/sound.js`): made in code, from what the physics just did. `loud` 0.8, `most` 10
sounds at once, `voices` 2 people heard at once, `voice`, `body`, `things`, `feet` for how loud each kind
is, `tire` 0.3 (the same sound over and over gets quieter), `whistle` 4 s between slide whistles. His
voice is about as loud as the knocks: everything else drops to `duck` 0.62 while he speaks, and what he
has to say about a knock comes `wince` 0.11 to 0.19 s after it. Of the noises that fit, he picks the one
he has not made for the longest time. They are the `NOISES` in `src/voice.js` (`LEVEL` makes them equally
loud), his kind of voice comes from his traits. M mutes.

**A scene of your own** (`src/scenes.js`) is an object with `id`, `title`, `say`, `cam` and a `make`
that returns a room. `room({ people: [{ start: [x, y, yaw], traits: 'nervous', lie: 'back' }], slick: 0.05 })`
sets who is there and how slippery it is. `cam` is `{ yaw, dist, pitch }`, and `phone: { yaw, pitch, wide }` in it is for an
upright screen: another side to look from, and how many times further away it may go. With several people the
camera goes back only as far as it takes to fit them all. In `drive`, `sim.throwAt(0, { a, dist, speed, mass, at, ball })`
throws things and `addRod`, `addDeck` and `addCar` add machines.

## Code map

| File | What it does |
| --- | --- |
| `src/sim.js` | The world: fixed steps, people, thrown things. No drawing, so tests run it too |
| `src/level.js`, `src/scenes.js`, `src/silly.js`, `src/lab.js` | The playground and the lab, as data; colliders and pictures both come from it. `lab.js` puts them in order |
| `src/dummy.js` | One person: joins up everything below |
| `src/senses.js`, `src/brain.js` | What he feels, and the networks |
| `src/motors.js` | PD motors, layers, activation, limits |
| `src/balance.js` | Capture point, wobble, orders for the walking brain |
| `src/contacts.js` | What touched him, where and how hard |
| `src/eyes.js`, `src/ears.js`, `src/foresee.js`, `src/things.js` | What he sees and where he looks, what he hears, what is coming, and where things really are |
| `src/reflex.js`, `src/poses.js` | What he does about it, and the arm and neck maths |
| `src/feelings.js`, `src/antics.js` | How rattled and curious it leaves him, and the fuss he makes afterwards |
| `src/falls.js`, `src/recovery.js` | Going down, getting up |
| `src/fingers.js` | Hand shapes, wrists, grip, and the jokes |
| `src/surroundings.js`, `src/hands.js` | Support from walls and rails; grabbing, carrying, tossing |
| `src/shove.js` | Leaning on heavy things with flat palms |
| `src/belief.js` | What he may reach for and shove, and where he believes it is |
| `src/traits.js` | Who he is |
| `src/bodies.js`, `src/shapes.js`, `src/skin.js` | The three characters; drawing the round one straight from his colliders; the wobbly one's skin over all his bones, and his eyes |
| `src/wardrobe.js` | Hats, and the googly eyes |
| `src/view.js`, `src/main.js`, `src/input.js` | Drawing, loop and camera, controls |
| `src/sightview.js`, `src/words.js` | The picture of what he sees; everything the page says about him |
| `src/sound.js`, `src/voice.js` | Knocks, steps and squeaks out of the physics; his made-up voice |
| `train/make_model.py`, `train/make_round.py`, `train/make_wobbly.py` | Write `model/humanoid.xml` (the box man), `model/round.xml` and `model/wobbly.xml` |
| `train/wobbly_skin.py` | Makes `model/wobbly-skin.json`. It needs the 3D model he started from, which is not in here |
| `train/env.cpp`, `train/gym.py`, `train/ppo.py`, `train/school.py` | The gym, its lessons, and the learning |
| `test/stages.mjs`, `test/lab.mjs`, `test/parity.mjs` | Measured checks per build stage and per situation; game senses equal training senses |

## Tests and training

```bash
node ragdoll/test/parity.mjs
node ragdoll/test/stages.mjs            # or: stages.mjs 5 7  for just those stages
node ragdoll/test/lab.mjs               # or: lab.mjs 2 3 motors gags fingers
BODY=round node ragdoll/test/lab.mjs 4  # the same for the round man (or wobbly); HAT=cone puts a hat on him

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

- No soft skin: the box man is made of boxes, fingers included, and the round man of balls and rods, however
  soft he looks. Only his belly gives, as one lump. Their palms are rubbery to make up for it.
- The round man is moved by brains that learned to walk and get up as a box man. He catches hold of rails less
  often, rocks for some seconds when he goes limp, and takes a second or two longer to get up from his side.
  He picks up three crates in four and tosses two in three. When he throws his hands to his head, one time in ten
  both stop 5 cm or more short of it. A 3 kg box to the head takes his hat off three times in four, not always.
- The wobbly man is one skin over the same kind of colliders, and it does not give. Standing, the two agree within 9 mm nearly
  everywhere and 19 mm at worst; at the crotch of a raised leg it is up to 50 mm, so thin things can sink in a little there.
  His brains learned to walk as a box man too. He never fell in 36 minutes of standing, walking and running on flat ground, but
  running with sharp turns he now and then does. He turns about as fast as the box man, and needs about 3.5 m to stop from a run.
  He picks up the 10 kg crate 9 times in 10 and the 4 kg one 8 times in 10 (the box man 14 times in 15 and always).
  One time in four he needs a second go at getting up, 15 s at the longest. Hats come off him while he walks: about
  half of them are still on after 12 s, three at once last 5 s. Half of the boxes he sees coming get past his arms, and a 5 kg one
  at 7 m/s puts him down one time in three.
- He lifts things with a hand on each side. Wide or heavy ones he only pushes, and he does not pick
  things up with his fingers.
- His arms cannot stop much. About 5 kg at 7 m/s is what a good guard handles; past that he has to
  get out of the way or go down.
- His eyes feel along lines of sight. They do not make a picture: he knows a box from a person because
  the simulation says what the line hit, not because he recognises it.
- He reaches for a thing where he believes it is, but how big it is and how it is turned he always gets right.
- Which reaction he picks is a rule with chance in it. How his legs and body carry it out is learned.
- Every person costs about as much as the first one. Six at once is fine on a laptop and heavy on an
  old phone. When a phone cannot keep up, the game runs slower than real time; the physics stays the same.

MuJoCo is Apache-2.0 (`vendor/MUJOCO-LICENSE`).
