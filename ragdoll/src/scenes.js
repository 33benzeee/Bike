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

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * The poker: a 130 kg cart with a lance. Four motors of limited force drive it about, turn it, lift the lance and
 * thrust it. It knows where he is the way a camera on its mast would, and has to drive there. A blow pushes it back too.
 * z: the floor it stands on, box: [x0, x1, y0, y1] it stays inside, from: which side of him it starts on
 */
const POKER = { near: 1.55, far: 2.35, speed: 4 };
function addRod(L, { z = 0, box = [-40, 40, -40, 40], from = () => rnd(-0.4, 0.4) } = {}) {
  const base = [[0.3, 0.24, 0.08], [0, 0, 0.17]], mast = [[0.03, 0.03, 0.66], [-0.05, 0.15, 0.9]], S = (a) => a.join(' ');
  L.xml.world.push(`<body name="cart" pos="0 0 ${z}"><joint name="cart_x" type="slide" axis="1 0 0"/><joint name="cart_y" type="slide" axis="0 1 0"/><joint name="cart_a" axis="0 0 1"/><geom type="box" size="${S(base[0])}" pos="${S(base[1])}" mass="112"/><geom type="box" size="${S(mast[0])}" pos="${S(mast[1])}" mass="8"/>
    <body name="lift"><joint name="lift" type="slide" axis="0 0 1" damping="60" range="0.3 1.6"/><geom type="box" size="0.05 0.03 0.05" pos="-0.05 0.08 0" mass="4" contype="0" conaffinity="0"/>
    <body name="rod" pos="0.35 0 0"><joint name="rod" type="slide" axis="1 0 0" damping="8" range="0 1.6"/><geom type="box" pos="-0.95 0 0" size="0.95 0.022 0.022" mass="4"/><geom type="box" size="0.03 0.07 0.07" mass="1"/></body></body></body>`);
  L.xml.act.push('<velocity name="cart_x" joint="cart_x" kv="1100" forcerange="-1500 1500"/><velocity name="cart_y" joint="cart_y" kv="1100" forcerange="-1500 1500"/><velocity name="cart_a" joint="cart_a" kv="160" forcerange="-350 350"/><position name="lift" joint="lift" kp="8000" kv="400" forcerange="-900 900"/><velocity name="rod" joint="rod" kv="700" ctrlrange="-7 7" forcerange="-1100 1100"/>');
  L.machines.push({ body: 'cart', parts: [{ mat: 'coral', s: base[0], p: base[1] }, { mat: 'dark', s: mast[0], p: mast[1] }, { mat: 'white', s: [0.02, 0.045, 0.045], p: [0, 0.09, 1.66] }, { mat: 'white', s: [0.02, 0.045, 0.045], p: [0, 0.21, 1.66] }, { mat: 'dark', s: [0.01, 0.018, 0.018], p: [0.02, 0.09, 1.66] }, { mat: 'dark', s: [0.01, 0.018, 0.018], p: [0.02, 0.21, 1.66] }, { mat: 'coral', s: [0.05, 0.13, 0.07], p: [-0.05, 0.15, 1.66] }, ...[[0.2, 1], [-0.2, 1], [0.2, -1], [-0.2, -1]].map(([x, y]) => ({ mat: 'dark', wheel: 0.09, w: 0.05, p: [x, 0.26 * y, 0.09] }))] },
    { body: 'lift', parts: [{ mat: 'dark', s: [0.05, 0.03, 0.05], p: [-0.05, 0.08, 0] }] }, { body: 'rod', parts: [{ mat: 'orange', s: [0.95, 0.022, 0.022], p: [-0.95, 0, 0] }, { mat: 'orange', s: [0.03, 0.07, 0.07], p: [0, 0, 0] }] });
  L.movers.push({ name: 'rod', kind: 'box', mass: 5, s: [0.03, 0.07, 0.07], p: [0, 0, 0] }, { name: 'cart', kind: 'box', mass: 126, s: [0.3, 0.24, 0.25], p: [0, 0, 0] });
  L.begin = (sim, V) => {
    const [x, y] = sim.people[0].start || sim.start, a = L.side = from(), q = (n, v) => { V.qpos[sim.joint(n)] = v; }; L.rod = null; L.cam = null; L.stand = a;
    q('cart_x', clamp(x + POKER.far * Math.cos(a), box[0], box[1])); q('cart_y', clamp(y + POKER.far * Math.sin(a), box[2], box[3])); q('cart_a', wrap(a + Math.PI)); q('lift', 1.22);
  };
  /** poke person k from an angle (0 is from the front of the room, +x), with at most this many newtons, for this long, and not before `when`. It drives there first */
  L.poke = (sim, k, angle, force = 260, secs = 0.22, high = 1.22, speed = 2.6, when = 0) => { L.rod = { k, a: angle, force, secs, high, speed, when, wait: 0, t: 0, hit: 0 }; L.stand = angle; };
  L.moveRod = (sim, V) => {
    const r = L.rod, f = sim.dummies[r?.k ?? 0].f, m = (n) => sim.motor(n), P = V.qpos, x = P[sim.joint('cart_x')], y = P[sim.joint('cart_y')], yaw = P[sim.joint('cart_a')], q = P[sim.joint('rod')], c = L.cam ||= { x: f.com[0], y: f.com[1], vx: 0, vy: 0 };
    if (sim.sub === 0) { const g = 0.02 / 0.12; c.vx += ((f.com[0] - c.x) / 0.02 - c.vx) * g; c.vy += ((f.com[1] - c.y) / 0.02 - c.vy) * g; c.x = f.com[0]; c.y = f.com[1]; }       // its own guess at how fast he goes, from where it saw him last
    const at = Math.atan2(y - c.y, x - c.x), turn = wrap(L.stand - at), close = r && Math.abs(turn) < 0.4 && sim.time > r.when - 0.7, a = at + clamp(turn, -0.7, 0.7), d = close ? POKER.near : POKER.far / Math.cos(clamp(turn, -0.7, 0.7) / 2);
    const tx = clamp(c.x + d * Math.cos(a), box[0], box[1]) - x, ty = clamp(c.y + d * Math.sin(a), box[2], box[3]) - y, gone = f.gnd < z - 0.5, k = gone ? 0 : 1; let vx = k * (c.vx + 5 * tx), vy = k * (c.vy + 5 * ty); const v = Math.hypot(vx, vy), s = v > POKER.speed ? POKER.speed / v : v < 0.06 ? 0 : 1;
    const e = wrap(at + Math.PI - yaw); V.ctrl[m('cart_x')] = vx * s; V.ctrl[m('cart_y')] = vy * s; V.ctrl[m('cart_a')] = gone ? 0 : clamp(8 * e, -5, 5); V.ctrl[m('lift')] = r?.high ?? 1.22;
    if (!r) { V.ctrl[m('rod')] = -1; return; }
    if (!r.go) { r.wait += 0.005; V.ctrl[m('rod')] = -1; if (r.wait > 6 + r.when) L.rod = null; r.go = sim.time > r.when && Math.abs(e) < 0.12 && Math.abs(turn) < 0.25 && Math.hypot(x - c.x, y - c.y) < POKER.near + 0.3 && Math.abs(P[sim.joint('lift')] - r.high) < 0.07; return; }
    const i = m('rod'), R = sim.m.actuator_forcerange; r.t += 0.005; if (q > 0.5 && V.actuator_force[i] > 0.7 * r.force) r.hit += 0.005; const out = r.hit < r.secs && r.t < 1.2 && q < 1.55 && !r.done; if (!out) r.done = true;
    R[2 * i] = -r.force; R[2 * i + 1] = r.force; V.ctrl[i] = out ? r.speed : -2.5; if (!out && q < 0.05) L.rod = null;
  };
  return L;
}

/**
 * The bull: 220 kg of floor on springs, on a turntable, on a rail, clear of the ground. Motors of limited force kick it
 * about, a new kick every second or so, ruder all the time. His weight and his steps move it as well.
 */
function addDeck(L, size = 1.45) {
  L.xml.world.push(`<body name="deck" pos="0 0 0.8"><joint name="deck_x" type="slide" axis="1 0 0" range="-0.45 0.45" stiffness="600" damping="80"/><joint name="deck_a" axis="0 0 1" damping="25"/><joint name="deck_p" axis="0 1 0" range="-0.28 0.28" stiffness="900" damping="60"/><joint name="deck_r" axis="1 0 0" range="-0.16 0.16" stiffness="1600" damping="60"/><geom type="box" size="${size} ${size} 0.1" mass="205"/><geom type="box" size="0.22 0.26 0.17" pos="${size + 0.2} 0 0.16" mass="13"/><geom type="box" size="0.04 0.2 0.04" pos="${size + 0.2} 0.45 0.32" mass="1"/><geom type="box" size="0.04 0.2 0.04" pos="${size + 0.2} -0.45 0.32" mass="1"/></body>`);
  L.xml.act.push('<position name="deck_x" joint="deck_x" kp="9000" kv="1200" forcerange="-2600 2600"/><velocity name="deck_a" joint="deck_a" kv="1000" forcerange="-2000 2000"/><position name="deck_p" joint="deck_p" kp="16000" kv="1100" forcerange="-2400 2400"/><position name="deck_r" joint="deck_r" kp="16000" kv="1100" forcerange="-2000 2000"/>');
  const X = size + 0.2; L.machines.push({ body: 'deck', parts: [{ mat: 'yellow', s: [size, size, 0.1], p: [0, 0, 0] }, { mat: 'crateDark', s: [0.22, 0.26, 0.17], p: [X, 0, 0.16] }, { mat: 'coral', s: [0.03, 0.17, 0.08], p: [X + 0.23, 0, 0.09] }, ...[1, -1].flatMap((k) => [{ mat: 'white', s: [0.04, 0.2, 0.04], p: [X, 0.45 * k, 0.32] }, { mat: 'white', s: [0.04, 0.04, 0.12], p: [X, 0.62 * k, 0.42] }, { mat: 'white', s: [0.02, 0.05, 0.05], p: [X + 0.215, 0.14 * k, 0.24] }, { mat: 'dark', s: [0.012, 0.02, 0.02], p: [X + 0.235, 0.14 * k, 0.24] }])] });
  L.box('dark', 0, 0, 0.17, 1.5, 0.5, 0.34); L.movers.push({ name: 'deck', kind: 'box', deck: true, still: true, mass: 220, s: [size, size, 0.1], p: [0, 0, 0.8] });
  L.buck = (sim, V, t0 = 0.8) => {
    const t = sim.time - t0, k = clamp(0.4 + t / 7, 0, 1), C = (n, v) => { V.ctrl[sim.motor(n)] = v; }; if (sim.time < 0.01) L.beat = t0; if (sim.time < L.beat) return; L.beat = sim.time + rnd(0.3, 1.0 - 0.45 * k);
    if (t > 0) { C('deck_p', pick([-1, 1]) * rnd(0.1, 0.28) * k); C('deck_r', rnd(-0.15, 0.15) * k); C('deck_x', rnd(-0.4, 0.4) * k); if (Math.random() < 0.5) C('deck_a', pick([-1, 1]) * rnd(1, 4) * k); }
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

/** walk back to where he belongs and turn to the front, unless you are steering. True once he is there */
function home(sim, { x = 0, y = 0, near = 0.45, k = 0 } = {}) {
  const face = 0, D = sim.dummies[k], w = D.want, f = D.f, dx = x - f.x, dy = y - f.y, far = Math.hypot(dx, dy); if (sim.steer) { w.face = null; return true; } if (sim.time < 0.01) w.back = false;
  if (far > (w.back ? 0.2 : near) && D.state === 'up') { w.back = true; w.dir = Math.atan2(dy, dx); w.speed = 0.7; return false; }
  w.back = false; w.speed = 0; w.face = face; return Math.abs(Math.atan2(Math.sin(f.yaw - face), Math.cos(f.yaw - face))) < 0.45;
}
/** the next thing waits until he is back on his spot and looking */
const ready = (L, sim, o) => { if (!home(sim, o)) L.next = Math.max(L.next || 0, sim.time + 0.7); };
/** do something every so often, once he is ready for it */
function every(L, sim, secs, fn, first = 1.2) { const D = sim.dummy; if (L.next === undefined || sim.time < 0.01) { L.next = first; L.count = 0; } if (sim.time >= L.next && D.state === 'up' && D.balance.wobble < 0.2) { fn(L.count++); L.next = sim.time + secs; } }

const BLUE = 0x3f7be0;
export const SCENES = [
  { id: 'stand', title: 'Just standing', say: 'Nothing happens. Almost nothing. This is already the hard part.', cam: { yaw: 2.6, dist: 3.4 },
    make: () => { const L = room(); L.begin = () => { L.at = rnd(2.2, 3.4); }; L.drive = (sim) => { home(sim, { near: 0.6 }); if (sim.time < L.at) return; L.at = sim.time + rnd(6, 9); const X = sim.V.xpos, h = 3 * sim.A.head; sim.throwBox([X[h] + rnd(-0.03, 0.05), X[h + 1] + rnd(-0.05, 0.05), X[h + 2] + 2.3], [0, 0, 0], rnd(1.6, 2.8), 0.1); }; return L; } },      // a ball, from nowhere, on his head
  { id: 'box', title: 'Incoming box', say: 'He sees it, guesses where it lands, gets his arms up. Usually in that order.', cam: { yaw: 2.2, dist: 3.8 },
    make: () => { const L = room(); L.drive = (sim) => { ready(L, sim, { near: 0.8 }); every(L, sim, 3.6, (n) => sim.throwAt(0, { a: rnd(-0.5, 0.5), dist: 5.5, speed: 7, mass: 5, at: n % 3 === 2 ? 1.62 : 1.28 })); }; return L; } },
  { id: 'eyes', title: 'Look out', say: 'A wall in the way, a person in the way. He cannot duck what he cannot see.', cam: { yaw: 2.75, dist: 5.4 }, reel: 15,
    make: () => {
      const L = room({ people: [{ start: [0, 0, 0] }, { start: [2.3, -1.35, 0], skin: 0xe8727a }] }), wall = 0.5; L.box('grey', 1.75 * Math.cos(wall), 1.75 * Math.sin(wall), 1.12, 0.16, 1.5, 2.24, { yaw: wall });
      L.drive = (sim) => {
        const f = sim.dummy.f; ready(L, sim);
        every(L, sim, 3.8, (n) => {
          if (n % 3 === 0) sim.throwAt(0, { a: Math.atan2(1.75 * Math.sin(wall) - f.y, 1.75 * Math.cos(wall) - f.x), dist: 5.5, speed: 4.9, mass: 3, ball: 0.12, at: 1.5, from: 1 });            // lobbed over the wall: there it is
          else if (n % 3 === 1) { const o = sim.dummies[1].f; sim.throwAt(0, { a: Math.atan2(o.y - f.y, o.x - f.x), dist: 6.5, speed: 8.2, mass: 3, ball: 0.12, at: 1.5, from: 0.9 }); }      // from behind the other one's back, just over his head
          else sim.throwAt(0, { a: -0.12, dist: 5.5, speed: 7, mass: 3, at: 1.45 });                                                                                                           // in plain view
        });
      }; return L;
    } },
  { id: 'shut', title: 'Eyes shut', say: 'Same box for both. The orange one said it would be fine.', cam: { yaw: 0.6, dist: 4.6 }, reel: 12,
    make: () => { const L = room({ people: [{ start: [0, -0.95, 0], blind: true, skin: 0xf0a32f }, { start: [0, 0.95, 0] }] }); L.drive = (sim) => { ready(L, sim, { y: -0.95, near: 0.8 }); home(sim, { k: 1, y: 0.95, near: 0.8 }); every(L, sim, 3.6, (n) => { const a = rnd(-0.4, 0.4), at = n % 3 === 2 ? 1.62 : 1.28; sim.dummies.forEach((_, i) => sim.throwAt(i, { a, dist: 5.5, speed: 7, mass: 5, at })); }); }; return L; } },
  { id: 'glance', title: 'Catch his eye', say: 'Small balls from everywhere. He only has the two eyes.', cam: { yaw: 0.55, dist: 3.6 }, reel: 12,
    make: () => { const L = room(); L.drive = (sim) => { home(sim, { near: 1.2 }); every(L, sim, rnd(0.8, 1.4), (n) => { const s = n % 2 ? -1 : 1, near = Math.random() < 0.35; sim.throwAt(0, { a: s * rnd(0.3, 1.5), dist: 4.5, speed: rnd(5.5, 7.5), mass: 0.6, ball: 0.07, at: rnd(1.1, 1.7), side: near ? 0 : pick([-1, 1]) * rnd(0.45, 0.8) }); }); }; return L; } },
  { id: 'jumpy', title: 'It is only foam', say: 'Soft, light, harmless. They just do not stop.', cam: { yaw: 0.7, dist: 3.4 }, reel: 16,
    make: () => { const L = room(); L.drive = (sim) => { home(sim, { near: 1.2 }); every(L, sim, rnd(1.1, 1.6), () => sim.throwAt(0, { a: rnd(-0.7, 0.7), dist: 4.5, speed: 7, mass: 0.4, ball: 0.1, at: rnd(1.1, 1.6), side: rnd(-0.12, 0.12) })); }; return L; } },
  { id: 'heavy', title: 'Forty kilos', say: 'Arms up, knees bent, perfect form. Does not help.', cam: { yaw: 2.0, dist: 4.4 }, again: 11,
    make: () => { const L = room(); L.drive = (sim) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.4) { L.sent = true; sim.throwAt(0, { a: rnd(-0.25, 0.25), dist: 5.5, speed: 8, mass: 40, at: 1.2 }); } }; return L; } },
  { id: 'push', title: 'Rush hour', say: 'A rod pokes him from every side. He takes it like a commuter.', cam: { yaw: 2.4, dist: 3.8 },
    make: () => { const L = addRod(room()); L.drive = (sim, V) => { ready(L, sim, { near: 1.2 }); every(L, sim, 3.2, (n) => L.poke(sim, 0, [0, 1.6, 3.1, -1.6][n % 4] + rnd(-0.4, 0.4), rnd(220, 330), rnd(0.12, 0.2))); L.moveRod(sim, V); }; return L; } },
  { id: 'stumble', title: 'A nice walk', say: 'Shoved halfway. A few quick steps and it almost looks planned.', cam: { yaw: 1.9, dist: 4.6 }, again: 9,
    make: () => { const L = addRod(room({ start: [-4, 0, 0] }), { from: () => Math.PI + rnd(-0.6, 0.6) }); L.drive = (sim, V) => { const w = sim.dummy.want; if (sim.time < 0.01) L.sent = false; if (!sim.steer) { w.dir = 0; w.speed = sim.time > 0.5 && sim.time < 5.5 ? 1.3 : 0; } if (!L.sent) { L.sent = true; L.poke(sim, 0, L.side, 520, 0.26, 1.28, 4, rnd(2.2, 3)); } L.moveRod(sim, V); }; return L; } },
  { id: 'again', title: 'Bad timing', say: 'First a shove, then a box before he has his feet back.', cam: { yaw: 2.2, dist: 4.4 }, again: 10,
    make: () => { const L = addRod(room(), { from: () => pick([1.5, -1.5]) + rnd(-0.3, 0.3) }); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = L.sent2 = false; if (!L.sent) { L.sent = true; L.poke(sim, 0, L.side, 480, 0.24, 1.25, 3.5, rnd(1, 1.6)); } if (L.sent && !L.sent2 && sim.dummy.balance.wobble > 0.35) { L.sent2 = true; sim.throwAt(0, { a: L.side * 0.4, dist: 3.6, speed: 8, mass: 12, at: 1.3 }); } L.moveRod(sim, V); }; return L; } },
  { id: 'ice', title: 'Ice', say: 'Friction 0.05. Everybody thinks they can walk on ice.', cam: { yaw: 2.3, dist: 4.0 }, again: 20,
    make: () => { const L = addRod(room({ slick: 0.05 })); L.drive = (sim, V) => { const w = sim.dummy.want, f = sim.dummy.f; if (sim.time < 0.01) L.turn = 1.2; if (!sim.steer && sim.time > L.turn) { L.turn = sim.time + rnd(1.6, 2.6); w.speed = w.speed ? 0 : 0.9; w.dir = Math.hypot(f.x, f.y) > 2 ? Math.atan2(-f.y, -f.x) : rnd(-3, 3); } every(L, sim, 3.4, () => L.poke(sim, 0, rnd(-3, 3), 160, 0.18, 1.25, 3), 2.4); L.moveRod(sim, V); }; return L; } },
  { id: 'deck', title: 'Moving ground', say: 'It was a perfectly good floor. Then somebody gave it horns.', cam: { yaw: 2.3, dist: 5.2 }, again: 18,
    make: () => { const L = addDeck(room({ start: [0, 0, 0, 0.9] })); L.drive = (sim, V) => L.buck(sim, V); return L; } },
  { id: 'hits', title: 'Where does it hurt?', say: 'Small, hard and fast. He will show you exactly where.', cam: { yaw: 2.4, dist: 3.6 },
    make: () => { const L = room(); L.drive = (sim) => { ready(L, sim, { near: 1 }); every(L, sim, 3.3, () => { const p = pick([['shoulder', 1.38, 0.17], ['shoulder', 1.38, -0.17], ['thigh', 0.72, 0.09], ['thigh', 0.72, -0.09], ['belly', 1.08, 0], ['chest', 1.28, 0]]); sim.throwAt(0, { a: rnd(-0.6, 0.6), dist: 3.5, speed: 15, mass: 2.4, ball: 0.07, at: p[1], side: p[2] }); }); }; return L; } },
  { id: 'back', title: 'Behind you!', say: 'He cannot see it. Sometimes he hears it. Sometimes.', cam: { yaw: 0.9, dist: 3.8 },
    make: () => { const L = room(); L.drive = (sim) => every(L, sim, 3.8, () => sim.throwAt(0, { a: Math.PI + rnd(-0.4, 0.4), dist: 5, speed: 7.5, mass: 6, at: rnd(1.2, 1.5), facing: true })); return L; } },
  { id: 'car', title: 'Road safety', say: '1200 kilos at 25 km/h. He did not look both ways.', cam: { yaw: 0.45, dist: 6.6 }, again: 12,
    make: () => {
      const L = addCar(room({ people: [{ start: [0, -2.8, Math.PI / 2], traits: { reflexes: 0.2, fear: 0.8 } }] })); L.paint.push({ mat: 'road', w: 60, h: 4.4, p: [0, 0, 0.006] }); for (let i = -3; i <= 3; i++) L.paint.push({ mat: 'stripe', w: 2.4, h: 0.32, p: [0, i * 0.62, 0.012] });
      L.begin = (sim, V) => { L.v = rnd(6.4, 7.6); L.hit = 0; V.qpos[sim.joint('car')] = -2.2 - 3.05 * L.v; V.qvel[sim.dof('car')] = L.v; }; L.drive = (sim, V) => { const D = sim.dummy, x = V.qpos[sim.joint('car')]; if (!sim.steer) { D.want.dir = Math.PI / 2; D.want.speed = sim.time > 0.3 && D.f.y < 2.4 ? 1.35 : 0; } if (!L.hit && x > D.f.x - 2.3) L.hit = sim.time; V.ctrl[sim.motor('car')] = L.hit ? 0 : L.v; }; return L;
    } },
  { id: 'fall', title: 'Falling over', say: 'Shoved, or his feet swept away. Hands out, chin in, hope for the best.', cam: { yaw: 1.7, dist: 4.4 }, again: 9,
    make: () => { const L = addRod(room(), { from: () => pick([0, Math.PI, 1.6, -1.6]) + rnd(-0.3, 0.3) }); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent) { L.sent = true; L.poke(sim, 0, L.side, ...pick([[1100, 0.4, 1.32, 5], [1100, 0.3, 0.34, 6]]), rnd(1, 1.6)); } L.moveRod(sim, V); }; return L; } },
  { id: 'high', title: 'The quick way down', say: 'A three metre block, and a push nobody asked for.', cam: { yaw: 1.6, dist: 6.5 }, again: 11,
    make: () => { const L = addRod(room({ start: [2.45, 0, 0] }), { z: 3, box: [-0.4, 1.4, -1, 1], from: () => Math.PI + rnd(-0.3, 0.3) }); L.block('grey', -0.8, 3, -1.5, 1.5, 3); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent) { L.sent = true; L.poke(sim, 0, L.side, 520, 0.3, 1.25, 3.5, rnd(1, 1.6)); } L.moveRod(sim, V); }; return L; } },
  { id: 'stairs', title: 'Down the stairs', say: 'The long way. He does not skip a step.', cam: { yaw: 1.7, dist: 6.8 }, again: 13,
    make: () => { const n = 15, L = addRod(room({ start: [0.55, 0, 0] }), { z: n * 0.17, box: [-1.8, 0, -1.1, 1.1], from: () => Math.PI + rnd(-0.3, 0.3) }); L.block('grey', -2.2, 0.95, -1.6, 1.6, n * 0.17); for (let i = 1; i < n; i++) L.block(i % 2 ? 'white' : 'grey', 0.95 + (i - 1) * 0.3, 0.95 + i * 0.3, -1.6, 1.6, (n - i) * 0.17, { step: true }); L.drive = (sim, V) => { if (sim.time < 0.01) L.sent = false; if (!L.sent) { L.sent = true; L.poke(sim, 0, L.side, 720, 0.3, 1.32, 4, rnd(1, 1.6)); } L.moveRod(sim, V); }; return L; } },
  { id: 'wall', title: 'Low wall', say: 'It stops his legs. The rest of him has other plans.', cam: { yaw: 1.7, dist: 5 }, again: 11,
    make: () => { const L = addRod(room({ start: [-3, 0, 0] }), { from: () => Math.PI }); L.box('grey', 1.2, 0, 0.36, 0.24, 3.4, 0.72); L.drive = (sim, V) => { const w = sim.dummy.want; if (sim.time < 0.01) L.sent = false; if (!sim.steer) { w.dir = 0; w.speed = sim.dummy.f.x < 1 && sim.time < 5 ? 3 : 0; } if (!L.sent && sim.dummy.f.x > -0.6) { L.sent = true; L.poke(sim, 0, Math.PI, 520, 0.3, 1.3, 5); } L.moveRod(sim, V); }; return L; } },
  { id: 'rail', title: 'Something to hold', say: 'A wall on one side, a rail on the other. He is not picky.', cam: { yaw: 2.58, dist: 4.4, pitch: 0.42 },
    make: () => {
      const L = addRod(room()); L.box('grey', 0, -0.72, 1.1, 2.4, 0.16, 2.2); L.box('orange', 0, 0.62, 1.0, 2.4, 0.045, 0.045); for (const x of [-1.15, 0, 1.15]) L.box('dark', x, 0.62, 0.49, 0.05, 0.05, 0.98);
      // from either end, or over the rail. In between he goes back to his place
      L.drive = (sim, V) => { ready(L, sim, { near: 0.9 }); every(L, sim, 3.8, (n) => L.poke(sim, 0, [rnd(-0.15, 0.15), 1.57 + rnd(-0.6, 0.6), Math.PI + rnd(-0.15, 0.15), 1.57 + rnd(-0.6, 0.6)][n % 4], rnd(330, 430), 0.24)); L.moveRod(sim, V); }; return L;
    } },
  { id: 'fingers', title: 'Ten fingers', say: 'He just got them. They close on anything that holds still.', cam: { yaw: 1.0, dist: 3.0, pitch: 0.24 }, again: 17,
    make: () => {
      const L = addRod(room()); for (const y of [0.56, -0.56]) { L.box('orange', 0, y, 1.0, 1.5, 0.04, 0.04); for (const x of [-0.7, 0.7]) L.box('dark', x, y, 0.49, 0.04, 0.04, 0.98); }
      L.box('grey', 1.0, 0, 0.86, 0.26, 0.5, 0.06); L.box('dark', 1.0, 0, 0.415, 0.06, 0.06, 0.83);
      [['toy_ball', 'ball', 0.25, [0.05, 0.05, 0.05], 0, 'coral'], ['toy_bar', 'box', 0.5, [0.022, 0.022, 0.13], 0.15, 'dark'], ['toy_box', 'box', 0.4, [0.045, 0.045, 0.045], -0.15, 'yellow']].forEach(([name, kind, mass, q, y, mat]) => L.loose.push({ name, kind, mass, s: q, r: q[0], p: [1.0, y, 0.892 + q[2]], yaw: 0, mat }));
      L.drive = (sim, V) => { ready(L, sim, { near: 0.35 }); every(L, sim, 3.6, (n) => L.poke(sim, 0, [1.35, -1.35, 0.2, Math.PI][n % 4] + rnd(-0.25, 0.25), rnd(230, 330), 0.2)); L.moveRod(sim, V); }; return L;
    } },
  { id: 'up', title: 'Monday morning', say: 'Back, belly, side, sitting. Four ways to get up, none of them graceful.', cam: { yaw: 0.35, dist: 6, pitch: 0.24, phone: { yaw: 1.0, pitch: 0.48 } }, again: 10,
    make: () => room({ people: [[0, -2.4, 'back'], [0, -0.8, 'belly'], [0, 0.8, 'side'], [0, 2.4, 'sit']].map(([x, y, lie], i) => ({ start: [x, y, 0], lie, skin: [BLUE, 0xe8727a, 0x35a37c, 0xf0a32f][i], alert: false })) }) },
  { id: 'drunk', title: 'One too many', say: 'Same body, worse sense of balance. He says he is fine.', cam: { yaw: -1.35, dist: 4.4, pitch: 0.24 },
    make: () => {
      const L = room({ people: [{ start: [0, 0, 0], traits: 'drunk' }] }); L.box('dark', 1.15, 0.75, 1.3, 0.09, 0.09, 2.6); L.box('yellow', 1.15, 0.75, 2.66, 0.34, 0.34, 0.2); L.box('grey', -1.5, 1.3, 0.24, 0.5, 1.5, 0.48);
      [[1.2, -1, 'crate'], [1.62, -1.1, 'crateLight'], [1.4, -1.05, 'crate'], [-1.1, -1.3, 'coral'], [-0.2, 1.7, 'crateLight']].forEach(([x, y, mat], i) => L.loose.push({ name: `case_${i}`, kind: 'box', mass: 6, s: [0.19, 0.15, 0.14], p: [x, y, i === 2 ? 0.43 : 0.145], yaw: i === 2 ? 0.2 : 0, mat }));
      // he only ever wants to go home: from one end of the street to the other
      L.begin = () => { L.goal = pick([[2.3, 0.5], [-2.2, -0.6]]); L.go = rnd(0.6, 1.2); };
      L.drive = (sim) => { const D = sim.dummy, w = D.want, f = D.f; if (sim.steer) return; const x = L.goal[0] - f.x, y = L.goal[1] - f.y; if (Math.hypot(x, y) < 0.6) { L.goal = [-Math.sign(f.x) * rnd(1.9, 2.5), rnd(-1.2, 1.2)]; L.go = sim.time + rnd(0.4, 1.4); } w.dir = Math.atan2(y, x); w.speed = sim.time > L.go ? 0.9 : 0; }; return L;
    } },
  { id: 'people', title: 'Six opinions', say: 'One ball each. Alert, nervous, sleepy, tough, frail, drunk.', cam: { yaw: 2.75, dist: 7.6, phone: { yaw: 1.08, pitch: 0.46 } }, again: 7,
    make: () => { const names = ['alert', 'nervous', 'sleepy', 'tough', 'frail', 'drunk'], L = room({ people: names.map((t, i) => ({ start: [0, (2.5 - i) * 1.5, 0], traits: t, name: t, wear: ['tophat', 'party', 'pan', 'cone', 'duck', 'bucket'][i], skin: [0x35a37c, 0xf0a32f, 0x8f7fd6, 0x30343c, 0xe58fb0, BLUE][i] })) }); L.drive = (sim) => { if (sim.time < 0.01) L.sent = false; if (!L.sent && sim.time > 1.3) { L.sent = true; const at = rnd(1.2, 1.7); sim.dummies.forEach((_, i) => sim.throwAt(i, { a: 0, dist: 6, speed: 7, mass: 9, ball: 0.17, at })); } }; return L; } },
];
for (const [i, s] of SCENES.entries()) s.no = String(i + 1).padStart(2, '0');
