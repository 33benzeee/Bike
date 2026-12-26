// The physical world: MuJoCo stepping at a fixed 200 Hz. No drawing in here, so the same
// code runs in the page and in the tests.
import { buildLevel, assemble, quat } from './level.js';
import { anatomy, GroundMap } from './senses.js';
import { Brain } from './brain.js';
import { Dummy } from './dummy.js';

export const DT = 0.005;
const PARTS = ['pelvis', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'belly', 'chest', 'head', 'uparm_L', 'forearm_L', 'hand_L', 'uparm_R', 'forearm_R', 'hand_R'];

export class Sim {
  constructor(mj, files, opts = {}) {
    this.mj = mj; this.level = opts.level || buildLevel();
    const m = this.m = mj.MjModel.from_xml_string(assemble(files.humanoid, this.level, PARTS)), d = this.d = new mj.MjData(m);
    const id = (t, n) => mj.mj_name2id(m, mj.mjtObj[t].value, n);
    this.A = anatomy(mj, m);
    this.ground = new GroundMap().build((x, y) => topOf(this.level.fixed, x, y));
    for (const o of this.level.loose) { o.id = id('mjOBJ_BODY', o.name); const j = id('mjOBJ_JOINT', o.name); o.qadr = m.jnt_qposadr[j]; o.dadr = m.jnt_dofadr[j]; o.massAt = o.id; }
    for (const k of this.level.machines) k.id = id('mjOBJ_BODY', k.body);
    this.act = { sweeper: id('mjOBJ_ACTUATOR', 'sweeper'), gate: id('mjOBJ_ACTUATOR', 'gate') };
    this.joint = (n) => m.jnt_qposadr[id('mjOBJ_JOINT', n)];
    this.plateQ = this.joint('plate'); this.gateQ = this.joint('gate');
    this.start = opts.start || [0, 0, 0];
    this.dummy = new Dummy(mj, m, d, this.A, this.ground, { walk: new Brain(files.walk), getup: new Brain(files.getup) }, this.level.loose);
    this.ground.extra = (x, y) => this.looseTop(x, y);
    this.shots = this.level.loose.filter((o) => o.shot); this.shot = 0; this.time = 0; this.sweep = opts.sweep ?? 0.9;
    this.reset();
  }

  /** start of a run: the only moment his body is placed anywhere */
  reset() {
    const { mj, m, d, A } = this; mj.mj_resetData(m, d); const D = this.dummy, V = D.views(), r = A.root, [x, y, yaw] = this.start;
    for (let i = 0; i < A.neutral.length; i++) { V.qpos[A.qadr[i]] = A.neutral[i]; V.ctrl[i] = A.neutral[i]; }
    V.qpos.set([x, y, this.ground.at(x, y) + 0.955, Math.cos(yaw / 2), 0, 0, Math.sin(yaw / 2)], r);
    D.state = 'up'; D.tone = 1; D.limpFor = 0; D.sub = 0; D.mind.cmd.fill(0); D.mind.act.fill(0); D.release(); V.eq_active.fill(0);
    mj.mj_forward(m, d); D.reflect();
  }

  step() {
    const V = this.dummy.views();
    if (this.act.sweeper >= 0) V.ctrl[this.act.sweeper] = this.sweep;
    this.pressed = V.qpos[this.plateQ] < -0.02;
    V.ctrl[this.act.gate] = this.pressed ? 2 : 0;
    this.dummy.step(); this.time += DT;
  }

  /** tops of loose things lying around, so he can feel for them with his feet */
  looseTop(x, y) {
    if (!this.near || this.time - this.nearAt >= 0.1 || this.time < this.nearAt) {
      const f = this.dummy.f; this.nearAt = this.time; this.near = [];
      const X = this.dummy.V.xpos, R = this.dummy.V.xmat, held = this.dummy.held();
      for (const o of this.level.loose) {
        const b = o.id, px = X[3 * b], py = X[3 * b + 1], pz = X[3 * b + 2];
        if (o.kind !== 'box' || o === held || Math.abs(px - f.x) > 2 || Math.abs(py - f.y) > 2 || pz - f.gnd > 0.3 || o.mass < 8) continue;
        const up = [6, 7, 8].findIndex((k) => Math.abs(R[9 * b + k]) > 0.97); if (up < 0) continue;
        const k = up - 6, a = (k + 1) % 3, c = (k + 2) % 3;
        this.near.push({ px, py, top: pz + o.s[k], ax: R[9 * b + a], ay: R[9 * b + 3 + a], sa: o.s[a], bx: R[9 * b + c], by: R[9 * b + 3 + c], sb: o.s[c] });
      }
    }
    let t = 0;
    for (const n of this.near) { const u = x - n.px, v = y - n.py; if (Math.abs(u * n.ax + v * n.ay) < n.sa && Math.abs(u * n.bx + v * n.by) < n.sb) t = Math.max(t, n.top); }
    return t < 0.45 ? t : 0;
  }

  /** throw a box: it gets a mass, a starting point and a speed, then it is on its own */
  throwBox(from, vel, mass = 3) {
    const o = this.shots[this.shot++ % this.shots.length], V = this.dummy.views(), m = this.m;
    if (this.dummy.held() === o) this.dummy.release();
    const k = Math.cbrt(mass / 3), s = 0.15 * Math.min(2.4, k); o.s = [s, s, s];
    m.geom_size.set(o.s, 3 * m.body_geomadr[o.id]); m.geom_rbound[m.body_geomadr[o.id]] = s * 1.7321;
    const g = m.body_geomadr[o.id]; m.geom_aabb.set([0, 0, 0, s, s, s], 6 * g);
    if (m.bvh_aabb && m.body_bvhadr[o.id] >= 0) m.bvh_aabb.set([0, 0, 0, s, s, s], 6 * m.body_bvhadr[o.id]);
    m.body_mass[o.id] = mass; m.body_subtreemass[o.id] = mass; const I = mass * s * s * 2 / 3; m.body_inertia.set([I, I, I], 3 * o.id);
    m.body_invweight0.set([1 / mass, 1 / I], 2 * o.id); m.dof_invweight0.set([1 / mass, 1 / mass, 1 / mass, 1 / I, 1 / I, 1 / I], o.dadr);
    const a = Math.random() * 3, b = Math.random() * 2;
    V.qpos.set([from[0], from[1], from[2], Math.cos(a / 2) * Math.cos(b / 2), Math.sin(b / 2), 0, Math.sin(a / 2) * Math.cos(b / 2)], o.qadr);
    V.qvel.set([vel[0], vel[1], vel[2], 2 - 4 * Math.random(), 2 - 4 * Math.random(), 0], o.dadr);
    o.mass = mass; o.live = true; o.thrownAt = this.time; this.d.tree_asleep && this.wake(o); return o;
  }

  /** Things at rest sleep in groups, each pointing at the next. Waking one means waking its whole group. */
  wake(o) { const z = this.d.tree_asleep; for (let t = this.m.body_treeid[o.id]; t >= 0 && z[t] >= 0;) { const next = z[t]; z[t] = -11; t = next; } }
}

/** height of the highest fixed block over a point */
export function topOf(fixed, x, y) {
  let best = 0;
  for (const b of fixed) {
    const R = b.R || (b.R = matrix(quat(b)));
    // ray straight down through an oriented box, slab method
    let lo = -1e9, hi = 1e9; const o = [x - b.p[0], y - b.p[1], 20 - b.p[2]];
    for (let k = 0; k < 3; k++) {
      const ok = R[k] * o[0] + R[3 + k] * o[1] + R[6 + k] * o[2], dk = -R[6 + k];
      if (Math.abs(dk) < 1e-9) { if (Math.abs(ok) > b.s[k]) { lo = 1; hi = 0; break; } continue; }
      let a = (-b.s[k] - ok) / dk, c = (b.s[k] - ok) / dk; if (a > c) [a, c] = [c, a]; lo = Math.max(lo, a); hi = Math.min(hi, c);
    }
    if (lo <= hi) best = Math.max(best, 20 - lo);
  }
  return best;
}
export function matrix([w, x, y, z]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
}
