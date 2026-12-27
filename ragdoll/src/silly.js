// The silly half of the test lab. Every gag is a machine: bodies with weight, hinges, springs and
// motors that can only pull so hard. Nobody tells him what is coming, and nothing here touches him
// except by hitting him.
import { quat } from './level.js';
import { room } from './scenes.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), pick = (a) => a[Math.floor(Math.random() * a.length)];
const nums = (a) => a.map((v) => +v.toFixed(4)).join(' ');

/**
 * One thing made of parts: the same list makes the colliders and the picture. joints: xml, or 'free'.
 * parts: { mat, s: half sizes | ball: radius, p, yaw, pitch, roll, mass, grip, ghost: only a picture }
 * size: rough half sizes, for his eyes and his bruises; wood: sounds like it; still: a floor, not something that comes at him.
 */
function build(L, name, { p = [0, 0, 0], yaw = 0, joints = 'free', parts, size, still, deck, wood }) {
  const geoms = parts.filter((q) => !q.ghost).map((q) => `<geom type="${q.ball ? 'sphere' : 'box'}" size="${q.ball || nums(q.s)}" pos="${nums(q.p)}" quat="${nums(quat(q))}" mass="${q.mass ?? 1}" ${q.grip != null ? `priority="${q.first ?? 3}" friction="${q.grip} 0.005 0.0005"` : 'friction="0.6 0.01 0.001"'}/>`).join('');
  L.xml.world.push(`<body name="${name}" pos="${nums(p)}" quat="${nums(quat({ yaw }))}">${joints === 'free' ? `<freejoint name="${name}"/>` : joints}${geoms}</body>`);
  L.machines.push({ body: name, parts }); if (size) L.movers.push({ name, kind: 'box', s: size, p, mass: parts.reduce((a, q) => a + (q.ghost ? 0 : q.mass ?? 1), 0), still, deck, wood }); return L;
}
const motor = (L, name, kind, o) => L.xml.act.push(`<${kind} name="${name}" joint="${name}" ${o}/>`);
/** send person k somewhere, unless the player is steering */
function walk(sim, k, to, speed) { const D = sim.dummies[k], f = D.f, w = D.want; if (sim.steer && k === 0) return 9; const dx = to[0] - f.x, dy = to[1] - f.y, l = Math.hypot(dx, dy); w.dir = Math.atan2(dy, dx); w.speed = l > 0.35 ? speed : 0; return l; }
const SKIN = [0x3f7be0, 0xe8727a, 0x35a37c, 0xf0a32f, 0x8f7fd6, 0xe58fb0];

/**
 * A practical joke, in four honest parts. The pad is a button on a stiff spring: it takes about 300 N to push it down.
 * Pushed down, it lets go of the catch that holds the handle. A strong spring then throws the handle up, and only the
 * spring: 1.8 kg, and whatever is in the way gets it. After a second a winch winds it down again, and the catch bites
 * once nobody is standing on the pad. The code below is the catch and the winch. It never asks where he is.
 */
const RAKE = { spring: 125, ref: 1.6, pad: 14000, down: -0.007 };
function rake(L, i, x, y) {
  const n = `rake_${i}`, b = `pad_${i}`; (L.rakes ||= []).push({ n, b, x, y });
  build(L, b, { p: [x - 0.54, y, 0.02], size: [0.28, 0.33, 0.006], still: true, deck: true, joints: `<joint name="${b}" type="slide" axis="0 0 1" range="-0.012 0" stiffness="${RAKE.pad}" springref="0.014" damping="120"/>`, parts: [{ mat: 'coral', s: [0.28, 0.33, 0.006], p: [0, 0, 0], mass: 1.5, grip: 1, first: 1 }] });
  // the body sits in the middle of the handle and turns about its far end, so that he can see, and feel, what it is that hits him
  build(L, n, { p: [x + 0.8, y, 0.04], size: [0.84, 0.05, 0.05], still: true, wood: true, joints: `<joint name="${n}" pos="-0.8 0 0" axis="0 -1 0" range="0 2.2" damping="0.4" stiffness="${RAKE.spring}" springref="${RAKE.ref}"/>`, parts: [
    { mat: 'yellow', s: [0.8, 0.026, 0.026], p: [0, 0, 0], mass: 0.9 }, { mat: 'coral', s: [0.045, 0.15, 0.045], p: [0.8, 0, 0], mass: 0.9 }, { ghost: true, mat: 'dark', s: [0.03, 0.27, 0.03], p: [-0.8, 0, 0] },
    ...[-2, -1, 0, 1, 2].map((k) => ({ ghost: true, mat: 'dark', s: [0.012, 0.012, 0.11], p: [-0.8, k * 0.12, 0.13] }))] });
  motor(L, n, 'motor', 'ctrlrange="-260 0"'); L.xml.eq.push(`<joint name="catch_${i}" joint1="${n}" polycoef="0 0 0 0 0" active="false" solref="0.01 1"/>`);
}
function rakes(L, sim, V) {
  for (const [i, k] of L.rakes.entries()) {
    const q = V.qpos[sim.joint(k.n)], v = V.qvel[sim.dof(k.n)], e = sim.id('mjOBJ_EQUALITY', `catch_${i}`), down = V.qpos[sim.joint(k.b)] < RAKE.down, t = sim.time - k.at, o = L.movers.find((m) => m.name === k.n);
    if (V.eq_active[e] && down && sim.time > 0.3) { V.eq_active[e] = 0; k.at = sim.time; k.shots++; }
    else if (!V.eq_active[e] && t > 1.2 && q < 0.015 && !down) V.eq_active[e] = 1;
    V.ctrl[sim.motor(k.n)] = !V.eq_active[e] && t > 1.2 ? -k.spring * (RAKE.ref - q) - 40 * (v + 1.6) : 0; o.still = t > 1.2;      // lying down, or on its way down, it is only floor to him
  }
}

export const SILLY = [
  { id: 'rakes', group: 'silly', title: 'Rakes', say: 'Someone left the garden tools out.', cam: { yaw: 1.75, dist: 4 }, again: 20,
    make: () => {
      const L = room({ start: [-3.3, 0, 0] }); for (let i = 0; i < 4; i++) rake(L, i, -1.55 + i * 2.6, rnd(-0.1, 0.1));
      L.begin = (sim, V) => { L.go = rnd(0.2, 0.7); L.pace = rnd(1.05, 1.4); L.hits = 0; L.rakes.forEach((k, i) => { Object.assign(k, { at: -9, shots: 0, spring: RAKE.spring * rnd(0.85, 1.2) }); sim.m.jnt_stiffness[sim.id('mjOBJ_JOINT', k.n)] = k.spring; V.eq_active[sim.id('mjOBJ_EQUALITY', `catch_${i}`)] = 1; }); };
      // he takes a moment to suffer, then goes for the next one. Shorter steps close to a pad
      L.drive = (sim, V) => {
        rakes(L, sim, V); const D = sim.dummy, n = L.rakes.reduce((a, k) => a + k.shots, 0); if (n > L.hits) { const again = L.rakes.some((k) => k.at === sim.time && k.shots > 1); L.hits = n; L.go = sim.time + (again ? rnd(0.7, 1.2) : rnd(2.3, 3.2)); }
        const next = L.rakes.find((k) => !k.shots && k.x > D.f.x); walk(sim, 0, next ? [next.x + 0.6, next.y] : [8, 0], sim.time > L.go ? L.pace * (next && next.x - D.f.x < 1.5 ? 0.75 : 1) : 0);
      }; return L;
    } },
  { id: 'wet', group: 'silly', title: 'Wet floor', say: 'There is a sign. He is not a reader.', cam: { yaw: 1.9, dist: 4.6 }, again: 13,
    make: () => {
      const L = room({ start: [-3.4, 0, 0] }); L.box('ice', 2.6, 0, 0.0125, 7, 3, 0.025, { slick: 0.03 });
      build(L, 'sign', { p: [-1.15, -0.75, 0.31], yaw: 1.4, size: [0.16, 0.16, 0.3], still: true, parts: [{ mat: 'yellow', s: [0.012, 0.15, 0.31], p: [-0.09, 0, 0], pitch: 0.28, mass: 0.6 }, { mat: 'yellow', s: [0.012, 0.15, 0.31], p: [0.09, 0, 0], pitch: -0.28, mass: 0.6 }, { ghost: true, mat: 'dark', s: [0.004, 0.02, 0.1], p: [0.1, 0, 0.05], pitch: -0.28 }, { ghost: true, mat: 'dark', s: [0.004, 0.02, 0.02], p: [0.145, 0, -0.12], pitch: -0.28 }] });
      L.begin = () => { L.go = rnd(0.1, 0.6); L.pace = rnd(2.7, 3.4); L.y = rnd(-0.6, 0.6); }; L.drive = (sim) => { const w = sim.dummy.want, f = sim.dummy.f; if (sim.steer) return; w.dir = Math.atan2(L.y - f.y, 2); w.speed = sim.time > L.go && f.x < 4 ? L.pace : 0; }; return L;
    } },
  { id: 'launch', group: 'silly', title: 'Lift off', say: 'Please keep both feet on the plank.', cam: { yaw: 1.7, dist: 6.4, phone: { yaw: 2.6, wide: 1.4 } }, again: 11,
    make: () => {
      const L = room({ start: [-1.35, 0, 0, 0.1] }); build(L, 'plank', { p: [0, 0, 0.42], size: [1.75, 0.5, 0.035], still: true, deck: true, joints: '<joint name="plank" axis="0 1 0" damping="4" range="-0.25 0.25"/>', parts: [{ mat: 'orange', s: [1.75, 0.5, 0.035], p: [0, 0, 0], mass: 18, grip: 1, first: 1 }] }); L.box('dark', 0, 0, 0.18, 0.2, 0.9, 0.36);
      L.loose.push({ name: 'weight', kind: 'box', mass: 160, s: [0.3, 0.3, 0.3], p: [1.4, 0, 5], yaw: 0, mat: 'dark' }); L.xml.eq.push('<weld name="rope" body1="weight" body2="world" active="false" solref="0.01 1"/>');
      // hung up in a slightly different place every time
      L.begin = (sim, V) => { const e = sim.id('mjOBJ_EQUALITY', 'rope'), o = L.loose.find((q) => q.name === 'weight'), p = [rnd(1.05, 1.5), rnd(-0.22, 0.22), rnd(4.4, 5.6)]; V.qpos.set(p, o.qadr); sim.m.eq_data.set(p.map((v) => -v), 12 * e + 3); V.eq_active[e] = 1; V.qpos[sim.joint('plank')] = -0.2; L.cut = rnd(0.7, 2); }; L.drive = (sim, V) => { if (sim.time > L.cut) V.eq_active[sim.id('mjOBJ_EQUALITY', 'rope')] = 0; }; return L;
    } },
  { id: 'gloves', group: 'silly', title: 'The gauntlet', say: 'Five gloves, five springs, one short walk.', cam: { yaw: 1.9, dist: 4.8 }, again: 16,
    make: () => {
      const L = room({ start: [-4.4, 0, 0] }), n = 5, X = (i) => -2.6 + i * 1.5; L.box('grey', 0.4, -1.45, 1.1, 8.6, 0.3, 2.2);
      for (let i = 0; i < n; i++) {
        build(L, `glove_${i}`, { p: [X(i), -1.18, 1.3], size: [0.23, 0.23, 0.23], joints: `<joint name="glove_${i}" type="slide" axis="0 1 0" range="0 1.5" stiffness="1200" springref="1.35" damping="6"/>`, parts: [
          { ball: 0.23, mat: 'coral', p: [0, 0.04, 0], mass: 8 }, { ball: 0.09, mat: 'coral', p: [0.17, 0.04, 0.12], mass: 0.5 }, { mat: 'white', s: [0.13, 0.06, 0.13], p: [0, -0.2, 0], mass: 1 }, ...Array.from({ length: 12 }, (_, k) => ({ ghost: true, mat: 'metal', s: [0.075, 0.012, 0.075], p: [0, -0.32 - k * 0.1, 0], roll: k % 2 ? 0.18 : -0.18 }))] }); motor(L, `glove_${i}`, 'motor', 'ctrlrange="-2200 0"');
      }
      L.begin = (sim) => { L.start0 = rnd(0.2, 0.8); L.pace = rnd(1.1, 1.6); L.g = Array.from({ length: n }, (_, i) => { sim.m.body_pos[3 * sim.id('mjOBJ_BODY', `glove_${i}`) + 2] = pick([1.5, 1.35, 1.2, 0.9]); return { at: 0, early: rnd(0.15, 0.5), drag: -rnd(0, 350) }; }); };
      L.drive = (sim, V) => { const f = sim.dummy.f; walk(sim, 0, [5.2, 0], sim.time > L.start0 ? L.pace : 0); L.g.forEach((g, i) => { if (!g.at && f.x > X(i) - g.early) g.at = sim.time; V.ctrl[sim.motor(`glove_${i}`)] = g.at && sim.time - g.at < 0.7 ? g.drag : -1750; }); }; return L;
    } },
  { id: 'cheap', group: 'silly', title: 'Cheap shots', say: 'One from behind, one in the shins. Repeat.', cam: { yaw: 2.15, dist: 3.6 }, again: 24,
    make: () => {
      const L = room(); L.begin = () => { L.n = Math.random() < 0.5 ? 0 : 1; L.next = rnd(0.6, 1.5); };
      L.drive = (sim) => {
        const D = sim.dummy; if (!sim.steer) D.want.face = 0; if (D.state !== 'up') L.next = Math.max(L.next, sim.time + 1.4); if (sim.time < L.next) return;
        const low = L.n++ % 2; L.next = sim.time + rnd(4.2, 5);
        if (low) sim.throwAt(0, { a: rnd(-0.12, 0.12), dist: 3.2, speed: rnd(10, 12), mass: 2.2, ball: 0.065, at: 0.4, side: pick([-0.09, 0.09]), from: 0.7, facing: true });
        else sim.throwAt(0, { a: Math.PI + rnd(-0.15, 0.15), dist: 3.2, speed: rnd(9, 11), mass: 3, ball: 0.075, at: 0.93, from: 1.1, facing: true });
      }; return L;
    } },
  { id: 'stay', group: 'silly', title: 'Stay down', say: 'Every time he gets up, it is back.', cam: { yaw: 2.2, dist: 5.4 }, again: 24,
    make: () => {
      const L = room({ start: [1.35, 0, 1.57] }), arm = (n, x, z, mat, h) => { build(L, n, { p: [x, 0, z], size: [1.05, h, h], joints: `<joint name="${n}" pos="${-x} 0 0" axis="0 0 1" damping="4"/>`, parts: [{ mat, s: [1.05, h, h], p: [0, 0, 0], mass: 14 }] }); motor(L, n, 'velocity', 'kv="2000" ctrlrange="-4 4" forcerange="-2500 2500"'); };
      L.box('grey', 0, 0, 0.8, 0.09, 0.09, 1.6); arm('high', 1.2, 1.42, 'coral', 0.1); arm('low', -1.2, 0.24, 'yellow', 0.08);
      L.begin = (sim, V) => { for (const n of ['high', 'low']) V.qpos[sim.joint(n)] = rnd(1.3, 2.1); L.v = [rnd(1.6, 2.2), rnd(1.9, 2.4)]; L.up = rnd(0.4, 1); };
      // while he is down the arms stop as soon as they are clear of him. They start again once he stands
      L.drive = (sim, V) => {
        const D = sim.dummy, him = Math.atan2(D.f.y, D.f.x); if (D.state !== 'up') L.up = sim.time + rnd(0.3, 1.1); const go = sim.time > L.up;
        for (const [i, n] of ['high', 'low'].entries()) { const a = V.qpos[sim.joint(n)] + i * Math.PI - him, clear = Math.cos(a) < 0.1; V.ctrl[sim.motor(n)] = go || (sim.time > 1 && !clear) ? L.v[i] : 0; }
        walk(sim, 0, [1.35, 0], 0.6); if (!sim.steer) D.want.face = 1.57;
      }; return L;
    } },
  { id: 'dominoes', group: 'silly', title: 'Queue', say: 'Somebody at the back is in a hurry.', cam: { yaw: 1.75, dist: 6 }, again: 11,
    make: () => { const n = 5, L = room({ people: Array.from({ length: n }, (_, i) => ({ start: [1.5 - i * 0.7, 0, 0], skin: SKIN[i], traits: { fear: Math.random(), reflexes: rnd(0.2, 0.9), strength: rnd(0, 0.5), sturdiness: Math.random() } })) }); L.begin = () => { L.at = rnd(0.7, 1.8); }; L.drive = (sim) => { if (sim.time > L.at) { L.at = 1e9; sim.throwAt(n - 1, { a: Math.PI + rnd(-0.25, 0.25), dist: 4, speed: rnd(9, 11), mass: rnd(90, 130), at: rnd(1.1, 1.45) }); } }; return L; } },
  { id: 'belt', group: 'silly', title: 'Special delivery', say: 'He is on the wrong side of the parcel service.', cam: { yaw: 1.9, dist: 5 }, again: 20,
    make: () => {
      const L = room({ start: [0, 0, 0, 0.22] }); build(L, 'belt', { p: [28, 0, 0.1], size: [32, 0.8, 0.1], still: true, deck: true, joints: '<joint name="belt" type="slide" axis="1 0 0"/>', parts: [{ mat: 'dark', s: [32, 0.8, 0.1], p: [0, 0, 0], mass: 500, grip: 1, first: 1 }, ...Array.from({ length: 64 }, (_, k) => ({ ghost: true, mat: 'metal', s: [0.03, 0.78, 0.004], p: [-31.5 + k, 0, 0.1] }))] }); motor(L, 'belt', 'velocity', 'kv="4000" ctrlrange="-5 5" forcerange="-9000 9000"');
      for (const y of [-0.95, 0.95]) L.box('yellow', 0, y, 0.14, 9, 0.24, 0.28); for (let i = 0; i < 9; i++) { const q = i ? rnd(0.16, 0.3) : 0.26; L.loose.push({ name: `parcel_${i}`, kind: 'box', mass: 500 * q * q * q, s: [q, q, q], p: [3.2 + i * 2.6, 0, 0.22 + q], yaw: rnd(0, 1), mat: pick(['crate', 'crateLight', 'orange']) }); }
      L.begin = (sim, V) => { L.v0 = rnd(1.4, 1.9); L.more = rnd(0.3, 0.45); for (const o of L.loose) if (o.name.startsWith('parcel')) { const k = o.name === 'parcel_0' ? 0.15 : 0.4; V.qpos[o.qadr] += rnd(-0.4, 0.4); V.qpos[o.qadr + 1] = rnd(-k, k); } };
      // starts with a jerk, then keeps speeding up until it runs out of belt
      L.drive = (sim, V) => { const f = sim.dummy.f, w = sim.dummy.want, t = Math.max(0, sim.time - 0.3), v = V.qpos[sim.joint('belt')] < -52 ? 0 : Math.min(4.4, Math.min(3 * t, L.v0) + L.more * t); V.ctrl[sim.motor('belt')] = -v; if (!sim.steer) { w.dir = Math.atan2(-f.y, 2); w.speed = Math.max(0, Math.min(3, -f.x * 1.2 + 0.2 + v * 0.4)); } }; return L;
    } },
  { id: 'spin', group: 'silly', title: 'Roundabout', say: 'It only goes faster.', cam: { yaw: 1.9, dist: 6.8, phone: { pitch: 0.34 } }, again: 15,
    make: () => {
      const L = room({ people: [0, 1, 2].map((i) => { const a = (i * TAU) / 3; return { start: [1.15 * Math.cos(a), 1.15 * Math.sin(a), a + 1.57, 0.32], skin: SKIN[i], traits: i ? { fear: rnd(0.2, 1), balance: 0.8 } : undefined }; }) }), r = 1.95, h = r * Math.tan(Math.PI / 8);
      build(L, 'disc', { p: [0, 0, 0.25], size: [1.75, 1.75, 0.05], still: true, deck: true, joints: '<joint name="disc" axis="0 0 1" damping="5"/>', parts: [[0, 'yellow'], [1, 'orange'], [2, 'yellow'], [3, 'orange']].map(([k, mat]) => ({ mat, s: [r, h, 0.05 - k * 0.0004], p: [0, 0, 0], yaw: (k * Math.PI) / 4, mass: 40, grip: 0.9, first: 1 })) });
      L.box('dark', 0, 0, 0.08, 0.4, 0.4, 0.16); motor(L, 'disc', 'velocity', 'kv="900" ctrlrange="-9 9" forcerange="-900 900"'); L.begin = () => { L.way = pick([1, -1]); L.go = rnd(0.2, 0.6); L.jerk = rnd(2.2, 2.9); L.more = rnd(0.6, 0.9); }; L.drive = (sim, V) => { const t = Math.max(0, sim.time - L.go); V.ctrl[sim.motor('disc')] = L.way * Math.min(6.5, Math.min(2.6 * t, L.jerk) + L.more * t); }; return L;
    } },
  { id: 'tramp', group: 'silly', title: 'Trampoline', say: 'It has a motor. It likes him.', cam: { yaw: 1.9, dist: 6 }, again: 16,
    make: () => {
      const L = room({ people: [{ start: [-0.6, 0.3, 0, 1.2] }, { start: [0.7, -0.4, 2.5, 1.9], skin: SKIN[1], traits: 'nervous' }] });
      build(L, 'mat', { p: [0, 0, 0.8], size: [2.1, 2.1, 0.04], still: true, deck: true, joints: '<joint name="mat" type="slide" axis="0 0 1" stiffness="11000" damping="40" range="-0.7 0.6"/><joint name="tip_x" axis="1 0 0" stiffness="14000" damping="60"/><joint name="tip_y" axis="0 1 0" stiffness="14000" damping="60"/>', parts: [{ mat: 'blue', s: [2.1, 2.1, 0.04], p: [0, 0, 0], mass: 16, grip: 1, first: 1 }] });
      for (const [x, y, a, b] of [[2.2, 0, 0.1, 4.5], [-2.2, 0, 0.1, 4.5], [0, 2.2, 4.3, 0.1], [0, -2.2, 4.3, 0.1]]) L.box('orange', x, y, 0.6, a, b, 0.1); for (const [x, y] of [[2.2, 2.2], [2.2, -2.2], [-2.2, 2.2], [-2.2, -2.2]]) L.box('dark', x, y, 0.3, 0.1, 0.1, 0.6); motor(L, 'mat', 'motor', 'ctrlrange="0 7000"');
      L.begin = (sim, V) => {
        // who comes down first, from how high, on which side and facing where: never the same twice
        const a = rnd(0, TAU), first = Math.random() < 0.5 ? 0 : 1; sim.dummies.forEach((D, k) => { const r = rnd(0.4, 0.95), b = a + k * Math.PI + rnd(-0.5, 0.5), high = k === first ? rnd(1.1, 1.6) : rnd(1.8, 2.7); V.qpos.set([r * Math.cos(b), r * Math.sin(b), 0.955 + high, ...quat({ yaw: rnd(0, TAU) })], D.A.root); });
        V.qvel[sim.dof('mat')] = rnd(-3, 3); for (const n of ['tip_x', 'tip_y']) V.qvel[sim.dof(n)] = rnd(-1, 1); L.pull = rnd(2800, 3900); L.nap = rnd(0.15, 0.6); L.moved = L.fun = 0;
      };
      L.drive = (sim, V) => { const v = V.qvel[sim.dof('mat')], q = V.qpos[sim.joint('mat')]; const t = sim.time; if (Math.abs(v) > 0.4) L.moved = t; if (sim.dummies.some((D) => D.state !== 'up')) L.fun = t;
        // pushes along on the way up, wakes up again when it has been still for a moment, and tries harder the longer they both stay on their feet
        V.ctrl[sim.motor('mat')] = (v > 0.2 && q < -0.02) || t > L.moved + L.nap ? Math.min(7000, L.pull + 1600 * Math.max(0, t - L.fun - 0.8)) : 0; }; return L;
    } },
  { id: 'size', group: 'silly', title: 'Big ball, small ball', say: 'One is full of air. Guess which one hurts.', cam: { yaw: 2.2, dist: 5.2 }, again: 10,
    make: () => {
      const L = room(); L.loose.push({ name: 'giant', kind: 'ball', mass: 2, r: 0.95, s: [0.95, 0.95, 0.95], p: [8.5, 0, 0.96], yaw: 0, mat: 'coral' });
      L.begin = (sim, V) => { L.at = rnd(2.2, 2.9); const o = L.loose.find((q) => q.name === 'giant'), v = rnd(5, 6.5), x = rnd(6.5, 9), y = rnd(-0.4, 0.4); V.qpos.set([x, y], o.qadr); V.qvel.set([-v, (-y * v) / x, 0, 0, -v / 0.95, 0], o.dadr); };
      // the small one comes past the side of the big one, where he can see it and think nothing of it
      L.drive = (sim, V) => { if (sim.time < L.at || sim.dummy.state !== 'up') return; const f = sim.dummy.f, o = L.loose.find((q) => q.name === 'giant'), x = V.qpos[o.qadr] - f.x, y = V.qpos[o.qadr + 1] - f.y; if (Math.hypot(x, y) < 1.5 && sim.time < L.at + 1) return; L.at = 1e9; sim.throwAt(0, { a: Math.atan2(y, x) + pick([1, -1]) * rnd(0.8, 1.2), dist: 5, speed: rnd(11, 13), mass: 26, ball: 0.075, at: rnd(1, 1.35) }); }; return L;
    } },
];
