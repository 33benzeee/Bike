// The test lab: one small world per situation. A scene only sets up things around him (a thrown
// box, a rod on a motor, a car, a patch of ice) and sometimes asks him to walk. What he does
// about it is never written down here.
import { quat } from './level.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), pick = (a) => a[Math.floor(Math.random() * a.length)];

/** an empty white room with a rack of things to throw */
export function room(o = {}) {
  const L = { theme: 'studio', map: [700, 0.04], fixed: [], loose: [], machines: [], movers: [], paint: [], xml: { world: [], act: [], sensor: [], eq: [] }, start: [0, 0, 0], ...o };
  for (let i = 0; i < 6; i++) L.loose.push({ name: `shot_${i}`, kind: 'box', mass: 3, s: [0.15, 0.15, 0.15], p: [60 + i * 2, 60, 0.16], yaw: 0, mat: 'yellow', shot: true });
  for (let i = 0; i < 6; i++) L.loose.push({ name: `ball_${i}`, kind: 'ball', mass: 3, r: 0.12, s: [0.12, 0.12, 0.12], p: [60 + i * 2, 64, 0.13], yaw: 0, mat: 'orange', shot: true });
  L.box = (mat, x, y, z, sx, sy, sz, k = {}) => { L.fixed.push({ mat, p: [x, y, z], s: [sx / 2, sy / 2, sz / 2], yaw: 0, pitch: 0, roll: 0, ...k }); return L; };
  L.block = (mat, x0, x1, y0, y1, top, k) => L.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, top / 2, x1 - x0, y1 - y0, top, k);
  return L;
}

/** an orange rod on a motor that can only push so hard. It comes in from any side at chest height, then goes back. */
function addRod(L) {
  L.xml.world.push('<body name="rod_base" mocap="true" pos="0 0 -9"><body name="rod" pos="0 0 0"><joint name="rod" type="slide" axis="1 0 0" damping="8" range="-0.2 3"/><geom type="box" pos="-0.75 0 0" size="0.75 0.022 0.022" mass="4"/><geom type="box" pos="0 0 0" size="0.03 0.07 0.07" mass="1"/></body></body>');
  L.xml.act.push('<velocity name="rod" joint="rod" kv="700" ctrlrange="-7 7" forcerange="-1100 1100"/>');
  L.machines.push({ body: 'rod', parts: [{ mat: 'orange', s: [0.75, 0.022, 0.022], p: [-0.75, 0, 0] }, { mat: 'orange', s: [0.03, 0.07, 0.07], p: [0, 0, 0] }] }); L.movers.push({ name: 'rod', kind: 'box', mass: 5, s: [0.03, 0.07, 0.07], p: [0, 0, 0] });
  /** poke person k from an angle (0 is from the front of the room, +x), with at most this many newtons, for this long */
  L.poke = (sim, k, angle, force = 260, secs = 0.22, high = 1.22, speed = 2.6) => { L.rod = { k, a: angle, force, secs, high, speed, t: 0, hit: 0 }; };
  L.moveRod = (sim, V) => {
    const r = L.rod, i = sim.motor('rod'), mc = sim.m.body_mocapid[sim.id('mjOBJ_BODY', 'rod_base')], q = sim.joint('rod'), P = sim.d.mocap_pos, Q = sim.d.mocap_quat, R = sim.m.actuator_forcerange;
    if (!r) { P.set([0, 0, -9], 3 * mc); V.ctrl[i] = 0; V.qpos[q] = 0; return; }
    const f = sim.dummies[r.k].f; if (!r.placed) { r.placed = true; const c = Math.cos(r.a), s = Math.sin(r.a); r.at = [f.com[0] + c * 1.9, f.com[1] + s * 1.9, f.gnd + r.high]; P.set(r.at, 3 * mc); Q.set(quat({ yaw: r.a + Math.PI }), 4 * mc); V.qpos[q] = 0; V.qvel[sim.dof('rod')] = 0; }
    if (!r.hit && r.t < 1.6) { const x = r.at[0] + 0.005 * (f.c * f.comv[0] - f.s * f.comv[1]), y = r.at[1] + 0.005 * (f.s * f.comv[0] + f.c * f.comv[1]); r.at[0] = x; r.at[1] = y; P.set(r.at, 3 * mc); }      // the stand it is on keeps up with him
    r.t += 0.005; if (V.qpos[q] > 0.8 && V.actuator_force[i] > 0.7 * r.force) r.hit += 0.005; const go = r.hit < r.secs && r.t < 1.6 && V.qpos[q] < 2.7; R[2 * i] = -r.force; R[2 * i + 1] = r.force; V.ctrl[i] = go ? r.speed : -2.5;
    if (!go && V.qpos[q] < 0.05) { L.rod = null; }
  };
  return L;
}

/** a rocking, sliding floor on a machine; moves the same way in training */
function addDeck(L, size = 2.6) {
  L.xml.world.push(`<body name="deck" pos="0 0 0.7"><joint name="deck_x" type="slide" axis="1 0 0" damping="0" armature="0"/><joint name="deck_y" type="slide" axis="0 1 0" damping="0" armature="0"/><joint name="deck_r" axis="1 0 0" damping="0" armature="0"/><joint name="deck_p" axis="0 1 0" damping="0" armature="0"/><geom type="box" size="${size} ${size} 0.12" mass="200000"/></body>`);
  L.machines.push({ body: 'deck', parts: [{ mat: 'yellow', s: [size, size, 0.12], p: [0, 0, 0] }] }); L.movers.push({ name: 'deck', kind: 'box', deck: true, still: true, mass: 1, s: [size, size, 0.12], p: [0, 0, 0.7] });
  L.sway = (sim, V, amp, t0 = 0) => {
    const w = L.waves ||= [[0.35, 0.33], [0.3, 0.41], [0.16, 0.37], [0.15, 0.29]].map(([a, f]) => [a * rnd(0.7, 1.1), TAU * f * rnd(0.8, 1.25), rnd(-3, 3)]), t = Math.max(0, sim.time - t0), u = Math.min(1, t / 1.5), g = u * u * (3 - 2 * u), gd = t < 1.5 ? 4 * u * (1 - u) : 0;
    ['deck_x', 'deck_y', 'deck_r', 'deck_p'].forEach((n, k) => { const [a, f, p] = w[k], s = Math.sin(f * t + p), c = Math.cos(f * t + p); V.qpos[sim.joint(n)] = amp * g * a * s; V.qvel[sim.dof(n)] = amp * a * (g * f * c + gd * s); });
  };
  return L;
}

/** a car: 1200 kg on a straight road, with an engine and brakes of limited force */
function addCar(L, y = 0) {
  const parts = [{ mat: 'coral', s: [2.05, 0.84, 0.25], p: [0, 0, -0.17] }, { mat: 'coral', s: [1.3, 0.76, 0.05], p: [-0.35, 0, 0.12] }, { mat: 'glass', s: [0.95, 0.7, 0.24], p: [-0.55, 0, 0.4] }, { mat: 'coral', s: [0.9, 0.72, 0.04], p: [-0.6, 0, 0.66] }, { mat: 'glass', s: [0.4, 0.68, 0.03], p: [0.62, 0, 0.36], pitch: 0.72 }, { mat: 'white', s: [0.02, 0.16, 0.06], p: [2.05, 0.58, -0.08], ghost: true }, { mat: 'white', s: [0.02, 0.16, 0.06], p: [2.05, -0.58, -0.08], ghost: true }];
  const mass = [700, 100, 180, 60, 30], g = parts.filter((p) => !p.ghost).map((p, i) => `<geom type="box" pos="${p.p.join(' ')}" size="${p.s.join(' ')}" ${p.pitch ? `euler="0 ${p.pitch} 0"` : ''} mass="${mass[i]}" friction="0.35" solref="0.03 1"/>`).join('');
  for (const [x, s] of [[1.3, 1], [-1.3, 1], [1.3, -1], [-1.3, -1]]) parts.push({ mat: 'dark', wheel: 0.32, w: 0.2, p: [x, 0.78 * s, -0.36] });
  L.xml.world.push(`<body name="car" pos="0 ${y} 0.68"><joint name="car" type="slide" axis="1 0 0" damping="20"/>${g}</body>`); L.xml.act.push('<velocity name="car" joint="car" kv="9000" ctrlrange="-20 20" forcerange="-9000 9000"/>');
  L.machines.push({ body: 'car', parts }); L.movers.push({ name: 'car', kind: 'box', mass: 1200, s: [2.05, 0.84, 0.5], p: [0, y, 0.68] }); return L;
}

const facing = (D, on) => { D.want.face = on; };
/** do something every so often, once he is ready for it */
function every(L, sim, secs, fn, first = 1.2) { const D = sim.dummy; if (L.next === undefined || sim.time < 0.01) { L.next = first; L.count = 0; } if (sim.time >= L.next && D.state === 'up' && D.balance.wobble < 0.2) { fn(L.count++); L.next = sim.time + secs; } }

const BLUE = 0x3f7be0;
export const SCENES = [
  { id: 'stand', title: 'Standing', say: 'Nothing happens. He still has to work at it.', cam: { yaw: 2.6, dist: 3.4 },
    make: () => room() },
  { id: 'box', title: 'Incoming box', say: 'He sees it, guesses where it will land, and gets his arms up.', cam: { yaw: 2.2, dist: 3.8 },
    make: () => { const L = room(); L.drive = (sim) => every(L, sim, 3.6, (n) => sim.throwAt(0, { a: rnd(-0.5, 0.5), dist: 5.5, speed: 7, mass: 5, at: n % 3 === 2 ? 1.62 : 1.28 })); return L; } },
  { id: 'heavy', title: 'Too heavy', say: 'Forty kilos. Bracing does not save him.', cam: { yaw: 2.0, dist: 4.4 }, again: 11,
    make: () => { const L = room(); L.drive = (sim) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.4) { L.sent = true; sim.throwAt(0, { a: rnd(-0.25, 0.25), dist: 5.5, speed: 8, mass: 40, at: 1.2 }); } }; return L; } },
  { id: 'push', title: 'Balance', say: 'A rod pokes him from every side. He steps, catches himself, settles.', cam: { yaw: 2.4, dist: 3.8 },
    make: () => { const L = addRod(room()); L.drive = (sim, V) => { every(L, sim, 3.2, (n) => L.poke(sim, 0, [0, 1.6, 3.1, -1.6][n % 4] + rnd(-0.4, 0.4), rnd(220, 330), rnd(0.12, 0.2))); L.moveRod(sim, V); }; return L; } },
  { id: 'stumble', title: 'Stumble', say: 'Shoved while he walks. It takes a few steps to save it.', cam: { yaw: 1.9, dist: 4.6 }, again: 9,
    make: () => { const L = addRod(room({ start: [-4, 0, 0] })); L.drive = (sim, V) => { const w = sim.dummy.want; if (sim.time < 0.01) L.sent = false; if (!sim.steer) { w.dir = 0; w.speed = sim.time > 0.5 && sim.time < 5.5 ? 1.3 : 0; } if (!L.sent && sim.time > 2.6) { L.sent = true; L.poke(sim, 0, Math.PI + rnd(-0.8, 0.8), 520, 0.26, 1.28, 4); } L.moveRod(sim, V); }; return L; } },
  { id: 'again', title: 'Hit while off balance', say: 'Shoved, then hit by a box before he has his feet back.', cam: { yaw: 2.2, dist: 4.4 }, again: 10,
    make: () => { const L = addRod(room()); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = L.sent2 = false; if (!L.sent && sim.time > 1.2) { L.sent = true; L.side = pick([1.5, -1.5]); L.poke(sim, 0, L.side + rnd(-0.3, 0.3), 480, 0.24, 1.25, 3.5); } if (L.sent && !L.sent2 && sim.dummy.balance.wobble > 0.35) { L.sent2 = true; sim.throwAt(0, { a: L.side * 0.6, dist: 3.6, speed: 8, mass: 12, at: 1.3 }); } L.moveRod(sim, V); }; return L; } },
  { id: 'ice', title: 'Ice', say: 'Friction 0.05. Good luck.', cam: { yaw: 2.3, dist: 4.0 }, again: 20,
    make: () => { const L = addRod(room({ slick: 0.05 })); L.drive = (sim, V) => { const w = sim.dummy.want, f = sim.dummy.f; if (sim.time < 0.01) L.turn = 1.2; if (!sim.steer && sim.time > L.turn) { L.turn = sim.time + rnd(1.6, 2.6); w.speed = w.speed ? 0 : 0.9; w.dir = Math.hypot(f.x, f.y) > 2 ? Math.atan2(-f.y, -f.x) : rnd(-3, 3); } every(L, sim, 3.4, () => L.poke(sim, 0, rnd(-3, 3), 160, 0.18, 1.25, 3), 2.4); L.moveRod(sim, V); }; return L; } },
  { id: 'deck', title: 'Moving ground', say: 'The floor slides and tilts. Nobody tells him which way.', cam: { yaw: 2.3, dist: 5.2 }, again: 18,
    make: () => { const L = addDeck(room({ start: [0, 0, 0, 0.82] })); L.begin = (sim) => { L.waves = null; }; L.drive = (sim, V) => L.sway(sim, V, 1, 1); return L; } },
  { id: 'hits', title: 'Hit reactions', say: 'Small, hard and fast. He grabs where it hurts. No two alike.', cam: { yaw: 2.4, dist: 3.6 },
    make: () => { const L = room(); L.drive = (sim) => every(L, sim, 3.3, () => { const p = pick([['shoulder', 1.38, 0.17], ['shoulder', 1.38, -0.17], ['thigh', 0.72, 0.09], ['thigh', 0.72, -0.09], ['belly', 1.08, 0], ['chest', 1.28, 0]]); sim.throwAt(0, { a: rnd(-0.6, 0.6), dist: 3.5, speed: 15, mass: 2.4, ball: 0.07, at: p[1], side: p[2] }); }); return L; } },
  { id: 'back', title: 'From behind', say: 'He cannot see it. Sometimes he hears it.', cam: { yaw: 0.9, dist: 3.8 },
    make: () => { const L = room(); L.drive = (sim) => every(L, sim, 3.8, () => sim.throwAt(0, { a: Math.PI + rnd(-0.4, 0.4), dist: 5, speed: 7.5, mass: 6, at: rnd(1.2, 1.5), facing: true })); return L; } },
  { id: 'car', title: 'Car', say: 'Twelve hundred kilos at 25 km/h.', cam: { yaw: 3.7, dist: 6.6 }, again: 12,
    make: () => {
      const L = addCar(room({ people: [{ start: [0, -2.8, Math.PI / 2], traits: { reflexes: 0.2, fear: 0.8 } }] })); L.paint.push({ mat: 'road', w: 60, h: 4.4, p: [0, 0, 0.006] }); for (let i = -3; i <= 3; i++) L.paint.push({ mat: 'stripe', w: 2.4, h: 0.32, p: [0, i * 0.62, 0.012] });
      L.begin = (sim, V) => { L.v = rnd(6.4, 7.6); L.hit = 0; V.qpos[sim.joint('car')] = -2.2 - 3.05 * L.v; V.qvel[sim.dof('car')] = L.v; }; L.drive = (sim, V) => { const D = sim.dummy, x = V.qpos[sim.joint('car')]; if (!sim.steer) { D.want.dir = Math.PI / 2; D.want.speed = sim.time > 0.3 && D.f.y < 2.4 ? 1.35 : 0; } if (!L.hit && x > D.f.x - 2.3) L.hit = sim.time; V.ctrl[sim.motor('car')] = L.hit ? 0 : L.v; }; return L;
    } },
  { id: 'fall', title: 'Falling', say: 'Shoved hard, or his feet taken away. Hands out, chin in, joints soft.', cam: { yaw: 1.7, dist: 4.4 }, again: 9,
    make: () => { const L = addRod(room()); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.2) { L.sent = true; L.poke(sim, 0, pick([0, Math.PI, 1.6, -1.6]) + rnd(-0.3, 0.3), ...pick([[1100, 0.4, 1.32, 5], [1100, 0.3, 0.32, 6]])); } L.moveRod(sim, V); }; return L; } },
  { id: 'high', title: 'High fall', say: 'Pushed off a three metre block.', cam: { yaw: 1.6, dist: 6.5 }, again: 11,
    make: () => { const L = addRod(room({ start: [2.45, 0, 0] })); L.block('grey', 0.5, 3, -1.5, 1.5, 3); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.2) { L.sent = true; L.poke(sim, 0, Math.PI + rnd(-0.3, 0.3), 520, 0.3, 1.25, 3.5); } L.moveRod(sim, V); }; return L; } },
  { id: 'stairs', title: 'Down the stairs', say: 'Every step is a new collision.', cam: { yaw: 1.7, dist: 6.8 }, again: 13,
    make: () => { const L = addRod(room({ start: [0.55, 0, 0] })), n = 15; L.block('grey', -1.6, 0.95, -1.6, 1.6, n * 0.17); for (let i = 1; i < n; i++) L.block(i % 2 ? 'white' : 'grey', 0.95 + (i - 1) * 0.3, 0.95 + i * 0.3, -1.6, 1.6, (n - i) * 0.17, { step: true }); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.2) { L.sent = true; L.poke(sim, 0, Math.PI + rnd(-0.4, 0.4), 720, 0.3, 1.32, 4); } L.moveRod(sim, V); }; return L; } },
  { id: 'wall', title: 'Over the wall', say: 'It stops his legs. Not the rest of him.', cam: { yaw: 1.7, dist: 5 }, again: 11,
    make: () => { const L = addRod(room({ start: [-3, 0, 0] })); L.box('grey', 1.2, 0, 0.36, 0.24, 3.4, 0.72); L.drive = (sim, V) => { const w = sim.dummy.want; if (sim.time < 0.01) L.sent = false; if (!sim.steer) { w.dir = 0; w.speed = sim.dummy.f.x < 1 && sim.time < 5 ? 3 : 0; } if (!L.sent && sim.dummy.f.x > 0.1) { L.sent = true; L.poke(sim, 0, Math.PI, 520, 0.3, 1.3, 5); } L.moveRod(sim, V); }; return L; } },
  { id: 'rail', title: 'Something to hold', say: 'A wall on one side, a rail on the other. A hand goes out for them.', cam: { yaw: 2.2, dist: 4.4 },
    make: () => { const L = addRod(room()); L.box('grey', 0, 0.72, 1.1, 3.4, 0.16, 2.2); L.box('orange', 0, -0.62, 1.0, 3.4, 0.045, 0.045); for (const x of [-1.65, 0, 1.65]) L.box('dark', x, -0.62, 0.49, 0.05, 0.05, 0.98); L.drive = (sim, V) => { every(L, sim, 3.8, (n) => L.poke(sim, 0, (n % 2 ? 0.55 : -0.55) + (n % 4 > 1 ? 0 : 2.4) * (n % 2 ? 1 : -1), rnd(330, 430), 0.24)); L.moveRod(sim, V); }; return L; } },
  { id: 'up', title: 'Getting up', say: 'From his back, his belly, his side, sitting. Same brain, no recipe.', cam: { yaw: 2.2, dist: 6 }, again: 10,
    make: () => room({ people: [[0, -2.4, 'back'], [0, -0.8, 'belly'], [0, 0.8, 'side'], [0, 2.4, 'sit']].map(([x, y, lie], i) => ({ start: [x, y, 0], lie, skin: [BLUE, 0xe8727a, 0x35a37c, 0xf0a32f][i], alert: false })) }) },
  { id: 'drunk', title: 'Drunk', say: 'Same body, worse sense of balance.', cam: { yaw: 2.4, dist: 4.2 },
    make: () => { const L = room({ people: [{ start: [0, 0, 0], traits: 'drunk' }] }); L.drive = (sim) => { const w = sim.dummy.want; if (sim.steer) return; if (sim.time < 0.01) L.turn = 0; w.speed = sim.time > 1.5 ? 0.8 : 0; if (sim.time > (L.turn || 0)) { L.turn = sim.time + rnd(2, 4); w.dir = Math.hypot(sim.dummy.f.x, sim.dummy.f.y) > 3 ? Math.atan2(-sim.dummy.f.y, -sim.dummy.f.x) : rnd(-3, 3); } }; return L; } },
  { id: 'people', title: 'No two alike', say: 'The same ball for everyone. Alert, nervous, sleepy, tough, frail, drunk.', cam: { yaw: 2.75, dist: 7.6 }, again: 7,
    make: () => { const names = ['alert', 'nervous', 'sleepy', 'tough', 'frail', 'drunk'], L = room({ people: names.map((t, i) => ({ start: [0, (2.5 - i) * 1.5, 0], traits: t, name: t, wear: ['tophat', 'party', 'pan', 'cone', 'duck', 'bucket'][i], skin: [0x35a37c, 0xf0a32f, 0x8f7fd6, 0x30343c, 0xe58fb0, BLUE][i] })) }); L.drive = (sim) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.3) { L.sent = true; const at = rnd(1.2, 1.7); sim.dummies.forEach((_, i) => sim.throwAt(i, { a: 0, dist: 6, speed: 7, mass: 9, ball: 0.17, at })); } }; return L; } },
];
for (const [i, s] of SCENES.entries()) s.no = String(i + 1).padStart(2, '0');
