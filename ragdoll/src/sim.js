// The physical world: MuJoCo stepping at a fixed 200 Hz. No drawing in here, so the same
// code runs in the page and in the tests.
import { buildLevel, assemble, quat, matrix } from './level.js';
import { anatomy, GroundMap, SUB } from './senses.js';
import { Brain } from './brain.js';
import { Dummy } from './dummy.js';
import * as wardrobe from './wardrobe.js';
import { BODIES, bodyOf } from './bodies.js';

export const DT = 0.005;
const PARTS = ['pelvis', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'belly', 'chest', 'head', 'uparm_L', 'forearm_L', 'hand_L', 'uparm_R', 'forearm_R', 'hand_R'];
const VIEWS = ['qpos', 'qvel', 'ctrl', 'xpos', 'xmat', 'xquat', 'site_xpos', 'subtree_com', 'subtree_linvel', 'sensordata', 'eq_active', 'actuator_force', 'cvel'];

/** ways to start on the floor, for the getting-up tests: he is let go just above it and drops */
const LYING = {
  back: { pitch: -1.5, z: 0.2, bend: { knee: 0.25, shoulder_roll: 0.4 } }, belly: { pitch: 1.5, z: 0.2, bend: { shoulder_pitch: -2.2, elbow: -1.2 } },
  side: { roll: 1.45, z: 0.28, bend: { hip_pitch: -0.7, knee: 0.9 } }, sit: { pitch: -0.25, z: 0.2, bend: { hip_pitch: -1.7, knee: 0.7, shoulder_pitch: 0.6 } },
};

/**
 * One world and the people in it.
 * opts.body: which character everybody is, see bodies.js. files: one entry per file in model/, by its name.
 * opts.level: from buildLevel() or scenes.js. level.people (or opts.people): [{ start: [x, y, yaw, height], traits, alert, name }], one by default.
 */
export class Sim {
  constructor(mj, files, opts = {}) {
    this.mj = mj; const L = this.level = opts.level || buildLevel(); this.people = opts.people || L.people || [{}]; this.start = opts.start || L.start || [0, 0, 0];
    const B = BODIES[(this.body = bodyOf(opts.body))]; this.hide = B.skinned && files[B.skinned]; this.hats = wardrobe.dress(L, this.people, opts.wear, B.crown);
    const tags = this.people.map((_, i) => (i ? `p${i}_` : ''));
    const m = this.m = mj.MjModel.from_xml_string(assemble(files[B.model], L, PARTS, tags)); this.d = new mj.MjData(m);
    const id = this.id = (t, n) => mj.mj_name2id(m, mj.mjtObj[t].value, n); this.V = {}; this.views();
    let row, near; this.ground = new GroundMap(...(L.map || [])).build((x, y) => { if (x !== row) { row = x; near = L.fixed.filter((b) => Math.abs(x - b.p[0]) <= spread(b)[0]); } return near.length ? topOf(near, x, y) : 0; });      // row by row, with only the blocks that lie across that row
    for (const o of L.loose) { o.id = id('mjOBJ_BODY', o.name); const j = id('mjOBJ_JOINT', o.name); o.qadr = m.jnt_qposadr[j]; o.dadr = m.jnt_dofadr[j]; o.massAt = o.id; }
    wardrobe.tag(this.hats, id, m);
    for (const k of L.machines) k.id = id('mjOBJ_BODY', k.body);
    for (const o of L.movers || []) { o.id = id('mjOBJ_BODY', o.name); o.driven = true; if (o.arm) o.spin = (V) => Math.hypot(V.cvel[6 * o.id], V.cvel[6 * o.id + 1], V.cvel[6 * o.id + 2]) * o.arm; o.vel = (V) => { const b = 6 * o.id, w = V.cvel, c = 3 * m.body_rootid[o.id], r = [0, 1, 2].map((k) => V.xpos[3 * o.id + k] - V.subtree_com[c + k]); return [w[b + 3] + w[b + 1] * r[2] - w[b + 2] * r[1], w[b + 4] + w[b + 2] * r[0] - w[b] * r[2], w[b + 5] + w[b] * r[1] - w[b + 1] * r[0]]; }; }
    this.act = { sweeper: id('mjOBJ_ACTUATOR', 'sweeper'), gate: id('mjOBJ_ACTUATOR', 'gate') }; this.motor = (n) => id('mjOBJ_ACTUATOR', n);
    this.joint = (n) => m.jnt_qposadr[id('mjOBJ_JOINT', n)]; this.dof = (n) => m.jnt_dofadr[id('mjOBJ_JOINT', n)]; this.plateQ = this.joint('plate');
    const brains = { walk: new Brain(files.walk), getup: new Brain(files.getup) };
    this.dummies = this.people.map((p, i) => new Dummy({ mj, m, d: this.d, V: this.V, ground: this.ground, brains, level: L, people: this.people.length, views: () => this.views() }, Object.assign(anatomy(mj, m, tags[i]), { body: this.body, girth: B.girth, eye: B.eye, crown: B.crown, soft: B.soft, loose: B.loose, bent: B.bent, ways: B.ways }), tags[i], p));
    for (const D of this.dummies) D.others = this.dummies.filter((q) => q !== D); this.dummy = this.dummies[0]; this.A = this.dummy.A; this.decks = (L.movers || []).filter((o) => o.deck);
    this.ground.extra = (x, y, eyes) => Math.max(this.looseTop(x, y, eyes), this.deckTop(x, y));
    this.shots = L.loose.filter((o) => o.shot); this.sweep = opts.sweep ?? 0.9; this.reset();
  }

  /** (re)take live views of the simulation memory */
  views() { const V = this.V, d = this.d; if (!V.qpos || !V.qpos.length) for (const k of VIEWS) V[k] = d[k]; return V; }

  /** start of a run: the only moment a body is placed anywhere */
  reset() {
    const { mj, m, d } = this; mj.mj_resetData(m, d); const V = this.views(); this.time = 0; this.sub = 0; this.shot = 0; this.near = null; V.eq_active.fill(0);
    for (const o of this.level.loose) if (o.shot) o.live = false;
    this.dummies.forEach((D, i) => {
      const A = D.A, p = this.people[i].start || this.start, [x, y, yaw] = p; for (let j = 0; j < A.neutral.length; j++) V.qpos[A.qadr[j]] = A.neutral[j];
      const lie = LYING[this.people[i].lie], q = quat({ yaw, pitch: lie?.pitch || 0, roll: lie?.roll || 0 }); D.lie = !!lie;
      if (lie) A.names.forEach((n, j) => { const b = lie.bend[n.replace(/_[LR]$/, '')]; if (b != null) V.qpos[A.qadr[j]] = b; });
      V.qpos.set([x, y, this.ground.at(x, y) + (lie ? lie.z : 0.955) + (p[3] || 0), ...q], A.root);
    });
    this.level.begin?.(this, V); this.look(); if (this.hats.length) { wardrobe.wear(this); this.look(); } this.near = null; for (const D of this.dummies) { D.clear(); D.reflect(); if (D.lie) { D.state = 'down'; D.recovery.limp = 0.8; } }
  }

  /** bring positions, centres of mass and speeds up to date without moving anything */
  look() { const { mj, m, d } = this; mj.mj_kinematics(m, d); mj.mj_comPos(m, d); mj.mj_comVel(m, d); mj.mj_subtreeVel(m, d); this.views(); }

  /** one fixed physics step; every fourth one everybody decides again */
  step() {
    const V = this.views();
    if (this.act.sweeper >= 0) V.ctrl[this.act.sweeper] = this.sweep;
    if (this.act.gate >= 0) { this.pressed = V.qpos[this.plateQ] < -0.02; V.ctrl[this.act.gate] = this.pressed ? 2.2 : 0; }
    this.level.drive?.(this, V);
    if (this.sub === 0) { this.look(); wardrobe.check(this); for (const D of this.dummies) D.reflect(); for (const D of this.dummies) D.decide(); }
    this.advance(); this.views(); for (const D of this.dummies) D.touch.sample(V);
    this.sub = (this.sub + 1) % SUB; this.time += DT;
  }

  /**
   * One step of the engine. Now and then it stumbles over its own bookkeeping of which things
   * are asleep and refuses to step. Nothing has moved at that point, so wake everything up
   * from the very same positions and speeds, and take the step again.
   */
  advance() {
    try { this.mj.mj_step(this.m, this.d); } catch (e) {
      const d = this.d, all = ['qpos', 'qvel', 'ctrl', 'eq_active', 'qacc_warmstart'], keep = all.map((k) => d[k].slice()), t = d.time;
      this.mj.mj_resetData(this.m, d); all.forEach((k, i) => d[k].set(keep[i])); d.time = t; this.hiccups = (this.hiccups || 0) + 1;
      this.mj.mj_step(this.m, d);
    }
  }

  /** give the engine its memory back */
  free() { this.d.delete(); this.m.delete(); }

  /** tops of loose things lying around, so he can feel for them with his feet */
  looseTop(x, y, eyes) {
    if (!this.near || this.time - this.nearAt >= 0.1) {
      this.nearAt = this.time; this.near = []; const X = this.V.xpos, R = this.V.xmat;
      for (const o of this.level.loose) {
        if (o.kind !== 'box' || o.mass < 8 || (o.shot && !o.live)) continue; const b = o.id, px = X[3 * b], py = X[3 * b + 1], pz = X[3 * b + 2];
        if (!this.dummies.some((D) => Math.abs(px - D.f.x) < 2 && Math.abs(py - D.f.y) < 2 && pz - D.f.gnd < 0.3) || this.dummies.some((D) => D.held() === o)) continue;
        const up = [6, 7, 8].findIndex((k) => Math.abs(R[9 * b + k]) > 0.97); if (up < 0) continue;
        const k = up - 6, a = (k + 1) % 3, c = (k + 2) % 3;
        this.near.push({ o, px, py, top: pz + o.s[k], ax: R[9 * b + a], ay: R[9 * b + 3 + a], sa: o.s[a], bx: R[9 * b + c], by: R[9 * b + 3 + c], sb: o.s[c] });
      }
    }
    let t = 0;
    for (const n of this.near) { const w = eyes && eyes.where(n.o); if (eyes && !w) continue; const u = x - (w ? w[0] : n.px), v = y - (w ? w[1] : n.py); if (Math.abs(u * n.ax + v * n.ay) < n.sa && Math.abs(u * n.bx + v * n.by) < n.sb) t = Math.max(t, n.top); }
    return t < 0.45 ? t : 0;
  }

  /** height of a moving floor under a point. The same sum as groundAt() in train/env.cpp. */
  deckTop(x, y) {
    let z = 0; for (const o of this.decks || []) {
      const p = this.V.xpos.subarray(3 * o.id, 3 * o.id + 3), R = this.V.xmat.subarray(9 * o.id, 9 * o.id + 9), nz = R[8]; if (nz < 0.3) continue;
      const t = [0, 1, 2].map((i) => p[i] + R[3 * i + 2] * o.s[2]), q = t[2] - (R[2] * (x - t[0]) + R[5] * (y - t[1])) / nz, v = [x - t[0], y - t[1], q - t[2]];
      if (Math.abs(R[0] * v[0] + R[3] * v[1] + R[6] * v[2]) < o.s[0] && Math.abs(R[1] * v[0] + R[4] * v[1] + R[7] * v[2]) < o.s[1]) z = Math.max(z, q);
    }
    return z;
  }

  /**
   * Throw something at person k so that it would hit a certain height if he stayed put. a: where from, round him
   * (0 is the +x side of the room, or his front with `facing`); at: height (m); side: how far off his middle (m).
   */
  throwAt(k, { a = 0, dist = 5, speed = 8, mass = 3, at = 1.25, side = 0, ball = 0, from = 1.35, facing = false } = {}) {
    const f = this.dummies[k].f, b = a + (facing ? f.yaw : 0), c = Math.cos(b), s = Math.sin(b), t = dist / speed, lead = [f.c * f.comv[0] - f.s * f.comv[1], f.s * f.comv[0] + f.c * f.comv[1]];
    return this.throwBox([f.com[0] + c * dist - s * side, f.com[1] + s * dist + c * side, f.gnd + from], [-c * speed + lead[0], -s * speed + lead[1], (at - from) / t + 4.905 * t], mass, ball);
  }

  /** throw a box (or a ball of radius `ball`): it gets a mass, a starting point and a speed, then it is on its own */
  throwBox(from, vel, mass = 3, ball = 0) {
    const kind = ball ? 'ball' : 'box', rack = this.shots.filter((o) => o.kind === kind); if (ball && !rack.length) return this.throwBox(from, vel, mass);
    const o = rack[this.shot++ % rack.length], V = this.views(), m = this.m;
    for (const D of this.dummies) if (D.held() === o) D.release();
    const k = Math.cbrt(mass / 3), s = ball || 0.15 * Math.min(2.4, k), round = ball ? 1 : 1.7321; o.s = [s, s, s]; if (ball) o.r = s;
    m.geom_size.set(o.s, 3 * m.body_geomadr[o.id]); m.geom_rbound[m.body_geomadr[o.id]] = s * round;
    const g = m.body_geomadr[o.id]; m.geom_aabb.set([0, 0, 0, s, s, s], 6 * g);
    if (m.bvh_aabb && m.body_bvhadr[o.id] >= 0) m.bvh_aabb.set([0, 0, 0, s, s, s], 6 * m.body_bvhadr[o.id]);
    m.body_mass[o.id] = mass; m.body_subtreemass[o.id] = mass; const I = mass * s * s * (ball ? 0.4 : 2 / 3); m.body_inertia.set([I, I, I], 3 * o.id);
    m.body_invweight0.set([1 / mass, 1 / I], 2 * o.id); m.dof_invweight0.set([1 / mass, 1 / mass, 1 / mass, 1 / I, 1 / I, 1 / I], o.dadr); m.dof_M0.set([mass, mass, mass, I, I, I], o.dadr);
    const a = Math.random() * 3, b = Math.random() * 2;
    V.qpos.set([from[0], from[1], from[2], Math.cos(a / 2) * Math.cos(b / 2), Math.sin(b / 2), 0, Math.sin(a / 2) * Math.cos(b / 2)], o.qadr);
    V.qvel.set([vel[0], vel[1], vel[2], 2 - 4 * Math.random(), 2 - 4 * Math.random(), 0], o.dadr);
    o.mass = mass; o.live = true; o.thrownAt = this.time; return o;   // if it was asleep, its new speed wakes it
  }
}

/** how far a block reaches from its middle along x and along y, however it is turned */
const spread = (b) => (b.out ||= ((R) => [0, 3].map((r) => Math.abs(R[r]) * b.s[0] + Math.abs(R[r + 1]) * b.s[1] + Math.abs(R[r + 2]) * b.s[2] + 1e-6))(b.R || (b.R = matrix(quat(b)))));

/** height of the ground at a point: the top of whatever is built there, leaving out anything he can walk under */
export function topOf(fixed, x, y) {
  let best = 0; const spans = [];
  for (const b of fixed) {
    const far = spread(b); if (Math.abs(x - b.p[0]) > far[0] || Math.abs(y - b.p[1]) > far[1]) continue; const R = b.R;
    // ray straight down through an oriented box, slab method
    let lo = -1e9, hi = 1e9; const o = [x - b.p[0], y - b.p[1], 20 - b.p[2]];
    for (let k = 0; k < 3; k++) {
      const ok = R[k] * o[0] + R[3 + k] * o[1] + R[6 + k] * o[2], dk = -R[6 + k];
      if (Math.abs(dk) < 1e-9) { if (Math.abs(ok) > b.s[k]) { lo = 1; hi = 0; break; } continue; }
      let a = (-b.s[k] - ok) / dk, c = (b.s[k] - ok) / dk; if (a > c) [a, c] = [c, a]; lo = Math.max(lo, a); hi = Math.min(hi, c);
    }
    if (lo <= hi) spans.push([20 - hi, 20 - lo]);
  }
  for (const [under, top] of spans.sort((a, b) => a[0] - b[0])) if (under < best + 1.5) best = Math.max(best, top);
  return best;
}
