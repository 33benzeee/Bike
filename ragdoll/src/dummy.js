// The active ragdoll. Fifty times a second he senses his body (senses.js), his brain turns
// that into muscle targets, and the muscles pull. The only things written into the
// simulation are muscle targets, muscle strength and "is this hand gripping". Positions,
// velocities and outside forces are never touched, so there is no hand holding him up.

import { NA, NOBS, SUB, H_STAND, feel, observe } from './senses.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const WALK = 1.35, RUN = 3.0, CARRY = 14;               // m/s, m/s, and the most he will try to lift (kg)

export class Dummy {
  constructor(mj, m, d, A, ground, brains, loose) {
    Object.assign(this, { mj, m, d, A, ground, brains, loose });
    this.V = {}; this.views();
    this.obs = new Float32Array(NOBS); this.f = {};
    this.mind = { act: new Float64Array(NA), cmd: [0, 0, 0, 0, 0], load: [0, 0], armBusy: [false, false] };
    this.want = { dir: 0, speed: 0, crouch: 0, bend: 0, grab: false, toss: false, limp: false, look: [0, 0], run: false };
    this.state = 'up'; this.muscle = 1; this.damping = 1; this.tone = 1;      // tone: how hard he is flexing right now
    this.sub = 0; this.downFor = 0; this.upFor = 0; this.limpFor = 0; this.hurt = 0; this.stuck = 0; this.squirm = 0; this.twitch = new Float64Array(NA); this.press = new Float64Array(16);
    this.kp = []; this.kd = []; this.fr = [];
    const g = m.actuator_gainprm, b = m.actuator_biasprm, r = m.actuator_forcerange;
    this.ng = g.length / m.nu; this.nb = b.length / m.nu;
    for (let i = 0; i < NA + 2; i++) { this.kp.push(g[i * this.ng]); this.kd.push(-b[i * this.nb + 2]); this.fr.push(r[2 * i + 1]); }
    this.arms = [0, 1].map((s) => ({ on: false, q: [0, 0, 0, 0], grip: null, target: null, gap: 9 }));
    this.jac = new mj.DoubleBuffer(3 * m.nv);
    this.rest = 0; this.steps = 0; this.falls = 0; this.gotUp = 0; this.touching = [false, false]; this.events = [];
    this.grips = loose.map((o) => ['L', 'R'].map((s) => mj.mj_name2id(m, mj.mjtObj.mjOBJ_EQUALITY.value, `grip_${s}_${o.name}`)));
    this.reflect();
  }

  /** (re)take live views of the simulation memory */
  views() {
    if (this.V.qpos && this.V.qpos.length) return this.V;
    const d = this.d, V = this.V;
    for (const k of ['qpos', 'qvel', 'ctrl', 'xpos', 'xmat', 'xquat', 'site_xpos', 'subtree_com', 'subtree_linvel', 'sensordata', 'eq_active', 'actuator_force', 'cvel']) V[k] = d[k];
    return V;
  }

  /** bring the measured quantities up to date with the last physics step */
  reflect() {
    const { mj, m, d } = this; mj.mj_kinematics(m, d); mj.mj_comPos(m, d); mj.mj_comVel(m, d); mj.mj_subtreeVel(m, d);
    this.views(); feel(this.V, this.A, this.ground, this.f);
    const s = this.V.sensordata; for (let i = 0; i < 16; i++) this.press[i] = Math.hypot(s[3 * i], s[3 * i + 1], s[3 * i + 2]);
    this.mind.load[0] = Math.abs(s[3 * 3 + 2]); this.mind.load[1] = Math.abs(s[3 * 6 + 2]);
    for (let k = 0; k < 2; k++) { const t = this.mind.load[k] > 15; if (t && !this.touching[k]) { this.steps++; this.events.push({ type: 'step', side: k, force: this.mind.load[k] }); } this.touching[k] = t; }
    this.feelPain();
  }

  /** one fixed physics step; every fourth one he decides again */
  step() {
    if (this.sub === 0) { this.reflect(); this.decide(); }
    this.advance(); this.views();
    this.sub = (this.sub + 1) % SUB;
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

  feelPain() {
    const head = this.press[9], chest = this.press[8];           // a hard knock loosens the muscles for a moment
    const hit = Math.max(head / 1600, chest / 4200);
    if (hit > 1 && this.limpFor < 0.2) { this.limpFor = Math.min(1.2, 0.25 + 0.35 * hit); this.events.push({ type: 'knock', force: Math.max(head, chest) }); }
  }

  decide() {
    const { A, f, mind, V, want } = this, dt = SUB * 0.005;
    // --- what state is his body really in?
    const standing = f.up[2] > 0.35 && f.pup[2] > 0.2 && f.h > 0.38;
    if (this.state === 'up' && !standing) { this.state = 'down'; this.falls++; this.downFor = 0; this.upFor = 0; this.release(); this.events.push({ type: 'fall' }); this.limpFor = Math.max(this.limpFor, 0.25); mind.act.fill(0); }
    if (want.limp) { this.limpFor = Math.max(this.limpFor, 0.1); if (this.state === 'up' && this.tone < 0.3) this.release(); }
    if (this.state === 'down') {
      this.downFor += dt;
      const ok = f.h > 0.84 && f.up[2] > 0.92 && f.pup[2] > 0.9 && mind.load[0] > 60 && mind.load[1] > 60 && Math.hypot(...f.comv) < 0.6;
      this.upFor = ok ? this.upFor + dt : 0;
      if (this.upFor > 0.2) {
        this.state = 'up'; this.gotUp++; this.events.push({ type: 'up', after: this.downFor });
        for (let i = 0; i < NA; i++) mind.act[i] = clamp((V.ctrl[i] - A.neutral[i]) / A.scale.walk[i], -3, 3);
      }
      // wedged: straining but going nowhere. Give up, squirm (random muscles, new each time), go slack, try again from wherever that leaves him
      this.stuck = this.tone > 0.8 && this.squirm <= 0 && !ok && Math.hypot(...f.comv) < 0.12 ? this.stuck + dt : Math.max(0, this.stuck - 2 * dt);
      if (this.stuck > 0.9) { this.stuck = 0; this.squirm = 0.45 + 0.3 * Math.random(); for (let i = 0; i < NA; i++) this.twitch[i] = 2 * Math.random() - 1; this.events.push({ type: 'squirm' }); }
      if (this.squirm > 0 && (this.squirm -= dt) <= 0) this.limpFor = 0.45;
    } else { this.stuck = 0; this.squirm = 0; }
    this.limpFor = Math.max(0, this.limpFor - dt);
    const toneWant = this.limpFor > 0 ? 0.06 : 1;
    this.tone += clamp(toneWant - this.tone, -0.35, 0.09);
    this.flex(this.tone);

    // --- orders, as plain numbers: how fast, which way, how low
    const c = mind.cmd;
    if (this.state === 'up') {
      let vx = 0, vy = 0, wz = 0;
      if (want.speed > 0.05) {
        const e = wrap(want.dir - f.yaw), top = want.speed > 1.8 ? 1.3 : 1.6;
        wz = clamp(3.2 * e, -top, top);
        vx = want.speed * Math.max(0, Math.cos(e)); if (Math.abs(e) > 1.2) vx = Math.min(vx, 0.35);
      } else if (this.stepUp) { vx = this.stepUp[0]; wz = this.stepUp[1]; }           // walk up to the thing he is asked to grab
      else if (want.face != null) { const e = wrap(want.face - f.yaw); if (Math.abs(e) > 0.35) wz = clamp(2 * e, -1.2, 1.2); }
      const heavy = this.arms.some((a) => a.grip) ? 0.75 : 1;
      const acc = vx > c[0] ? 2.6 * dt : 5 * dt;
      c[0] += clamp(vx * heavy - c[0], -acc, acc); c[1] += clamp(vy - c[1], -acc, acc); c[2] += clamp(wz - c[2], -8 * dt, 8 * dt);
      if (Math.abs(c[0]) < 0.02) c[0] = 0;
      if (Math.abs(c[2]) < 0.02) c[2] = 0;
      const slow = clamp(1.6 - c[0], 0, 1);
      c[3] += clamp(-Math.max(want.crouch * 0.34, this.stoop || 0) * slow - c[3], -1.1 * dt, 0.9 * dt);
      c[4] += clamp(Math.max(want.bend, (this.stoop || 0) * 2.35) * slow - c[4], -1.8 * dt, 1.8 * dt);
    } else c.fill(0);

    this.reach(dt);

    // --- think
    observe(V, A, this.ground, f, mind, this.obs);
    if (this.state === 'down') this.obs.fill(0, 78, 83);
    const mode = this.state === 'up' ? 'walk' : 'getup', out = this.brains[mode].think(this.obs), sc = A.scale[mode];
    for (let i = 0; i < NA; i++) mind.act[i] = clamp(this.squirm > 0 ? this.twitch[i] * 0.7 / sc[i] : out[i], -6, 6);
    for (let s = 0; s < 2; s++) if (this.arms[s].on) for (let k = 0; k < 4; k++) { const i = 15 + 4 * s + k; mind.act[i] = (this.arms[s].q[k] - A.neutral[i]) / sc[i]; }
    for (let i = 0; i < NA; i++) V.ctrl[i] = clamp(A.neutral[i] + sc[i] * mind.act[i], A.lo[i] - 0.3, A.hi[i] + 0.3);
    // neck: turn the head towards whatever he is looking at
    const up = this.state === 'up';
    V.ctrl[NA] = up ? clamp(want.look[0], -0.9, 0.9) : 0; V.ctrl[NA + 1] = up ? clamp(want.look[1] - f.up[0] * 0.5, -0.5, 0.5) : 0;
  }

  /** muscle strength: scales every joint motor */
  flex(t) {
    const m = this.m, k = this.muscle * t, kd = this.damping * (0.12 + 0.88 * t);
    if (this._k === k && this._d === kd) return; this._k = k; this._d = kd;
    const g = m.actuator_gainprm, b = m.actuator_biasprm, r = m.actuator_forcerange;
    for (let i = 0; i < NA + 2; i++) {
      g[i * this.ng] = this.kp[i] * k; b[i * this.nb + 1] = -this.kp[i] * k; b[i * this.nb + 2] = -this.kd[i] * kd;
      r[2 * i] = -this.fr[i] * Math.min(1.6, k); r[2 * i + 1] = this.fr[i] * Math.min(1.6, k);
    }
  }

  // ---------------------------------------------------------------- hands

  bodyOf(o) { const b = o.id; const p = this.V.xpos.subarray(3 * b, 3 * b + 3), R = this.V.xmat.subarray(9 * b, 9 * b + 9); return { p, R }; }

  /** half-width of a thing along a direction */
  extent(o, dir) {
    if (o.kind === 'ball') return o.r;
    const { R } = this.bodyOf(o); let e = 0;
    for (let k = 0; k < 3; k++) e += o.s[k] * Math.abs(R[k] * dir[0] + R[3 + k] * dir[1] + R[6 + k] * dir[2]);
    return e;
  }

  /** how far a point is from a thing's surface */
  gap(o, x) {
    const { p, R } = this.bodyOf(o), r = [x[0] - p[0], x[1] - p[1], x[2] - p[2]];
    if (o.kind === 'ball') return Math.hypot(...r) - o.r;
    let s = 0, inside = -9;
    for (let k = 0; k < 3; k++) { const l = Math.abs(R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2]) - o.s[k]; if (l > 0) s += l * l; inside = Math.max(inside, l); }
    return s > 0 ? Math.sqrt(s) : inside;
  }

  /** a spot just under the surface of a thing, straight in from where the palm is */
  into(o, x, deep) {
    const { p, R } = this.bodyOf(o), r = [x[0] - p[0], x[1] - p[1], x[2] - p[2]]; let n;
    if (o.kind === 'ball') { const l = Math.hypot(...r) || 1; n = r.map((v) => (v / l) * o.r - v); }
    else { const e = [0, 1, 2].map((k) => { const l = R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2]; return clamp(l, -o.s[k], o.s[k]) - l; }); n = [0, 1, 2].map((k) => R[3 * k] * e[0] + R[3 * k + 1] * e[1] + R[3 * k + 2] * e[2]); }
    const l = Math.hypot(...n); return l < 1e-4 ? [...x] : x.map((v, k) => v + n[k] * (1 + deep / l));
  }

  /** nearest thing in front that arms could plausibly get to */
  pick() {
    const f = this.f; let best = null, bs = 1.25;
    for (const o of this.loose) {
      const { p } = this.bodyOf(o), dx = p[0] - f.x, dy = p[1] - f.y, a = f.c * dx + f.s * dy, b = -f.s * dx + f.c * dy;
      const F = this.extent(o, [f.c, f.s, 0]), dist = Math.hypot(Math.max(0, a - F), b);
      if (a < 0.05 || Math.abs(b) > 0.65 || p[2] - f.gnd > 1.9) continue;
      const score = dist + 0.5 * Math.abs(b) + (o.shot ? 0.1 : 0); if (score < bs) { bs = score; best = o; }
    }
    return best;
  }

  held() { return this.arms[0].grip || this.arms[1].grip; }

  release() {
    const E = this.V.eq_active;
    for (let s = 0; s < 2; s++) { const a = this.arms[s]; if (a.grip) { E[a.eq] = 0; a.grip = null; } a.on = false; }
    this.target = null; this.stoop = 0; this.tossing = 0; this.stepUp = null; this.close = false;
  }

  reach(dt) {
    const { V, A, f, want } = this;
    if (this.state !== 'up' || (!want.grab && !want.toss && !this.tossing)) { if (this.arms[0].on || this.arms[1].on) this.release(); this.stoop = 0; this.stepUp = null; this.close = false; return; }
    if (!this.target && !this.held()) this.target = this.pick();
    const o = this.held() || this.target, F = [f.c, f.s, 0], L = [-f.s, f.c, 0], C = 3 * A.chest, chest = V.xpos.subarray(C, C + 3);
    if (want.toss && this.held() && !this.tossing) { this.tossing = 0.5; this.tossV = 0; }
    this.rested = Math.max(0, (this.rested || 0) - dt);
    if (this.tossing) {                                          // heave, and let go once it is no longer speeding up
      this.tossing -= dt; const B = 6 * this.held().id, w = V.cvel, v = f.c * w[B + 3] + f.s * w[B + 4] + 0.5 * w[B + 5];
      if (this.tossing <= 0 || (this.tossing < 0.4 && v < this.tossV - 0.05)) { this.events.push({ type: 'toss' }); this.release(); this.rested = 0.8; return; }
      this.tossV = v;
    }

    let mid, half, squeeze = false, low = 0; this.stepUp = null;
    const grips = !!this.arms[0].grip + !!this.arms[1].grip; this.oneHand = grips === 1 ? (this.oneHand || 0) + dt : 0;
    if (grips === 2) this.both = true; else if (!grips) this.both = false;
    if (grips && (this.both || this.tossing || this.oneHand > 1.2)) {   // hold it against the front of the body; one hand waits a moment for the other
      const dep = this.extent(o, F), up = this.tossing ? 0.55 : 0.02, out = this.tossing ? 0.95 : 0.17 + dep;
      half = this.gripHalf; mid = [f.x + F[0] * out + 0, f.y + F[1] * out, f.z + 0.2 + up];
      const { p } = this.bodyOf(o); low = clamp((f.gnd + 0.62 - p[2]) / 0.5, 0, 1);
    } else if (o) {
      const { p } = this.bodyOf(o), wide = this.extent(o, L), dep = this.extent(o, F), tall = this.extent(o, [0, 0, 1]);
      const z = clamp(p[2] + tall * 0.7, p[2] - tall, f.gnd + 1.35), dx = p[0] - f.x, dy = p[1] - f.y;
      const ahead = f.c * dx + f.s * dy, turn = Math.atan2(-f.s * dx + f.c * dy, ahead), face = ahead - dep;
      if (face > 1.3 || ahead < -0.1) { this.target = null; }
      const busy = want.speed > 0.05;                          // the player is steering: hands out, but he goes where he is told
      if (this.close ? face > 0.6 || face < -0.05 : face < 0.22 && face > 0.05 && Math.abs(turn) < 0.16) this.close = !this.close;
      if (!this.close && !busy) this.stepUp = [Math.abs(turn) > 0.6 ? 0 : face < 0.05 ? -0.3 : clamp(1.4 * face, 0.25, 0.6), clamp(3 * turn, -1.2, 1.2)];
      const short = this.close && !busy && o.mass <= CARRY && Math.min(this.arms[0].gap ?? 9, this.arms[1].gap ?? 9) > 0.05;      // bent down, but can't quite get there
      this.shortFor = short ? (this.shortFor || 0) + dt : 0;
      if (this.shortFor > 0.7 && face > 0.2) this.stepUp = [0.3, clamp(2 * turn, -0.6, 0.6)];
      if (wide < 0.36 && o.mass <= CARRY) { half = wide; squeeze = true; mid = [p[0] - F[0] * dep * 0.35, p[1] - F[1] * dep * 0.35, z]; }   // one hand each side
      else if (o.mass <= CARRY) { half = 0.2; mid = [p[0] - F[0] * (dep - 0.04), p[1] - F[1] * (dep - 0.04), p[2] + tall]; }      // long and light: by its near edge
      else { half = 0.2; mid = [p[0] - F[0] * (dep - 0.05), p[1] - F[1] * (dep - 0.05), clamp(p[2] + tall * 0.5, f.gnd + 0.7, f.gnd + 1.3)]; }           // too wide or too heavy: palms on the front, and push
      low = this.close || (busy && face < 0.5) ? clamp((f.gnd + 1.0 - z) / 0.65, 0, 1) * (busy ? 0.5 : 1) : 0;
    } else { half = 0.17; mid = [f.x + F[0] * 0.55, f.y + F[1] * 0.55, f.z + 0.32]; }     // nothing there: hands out, ready to push
    this.stoop = low * 0.43;

    for (let s = 0; s < 2; s++) {
      const a = this.arms[s], sg = s ? -1 : 1, P = 3 * A.palms[s];
      if (!a.on) { a.on = true; a.i = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) a.q[k] = V.qpos[A.qadr[15 + 4 * s + k]]; }
      const palm = [V.site_xpos[P], V.site_xpos[P + 1], V.site_xpos[P + 2]];
      a.gap = o ? this.gap(o, palm) : 9;
      const w = squeeze ? half + (a.gap < 0.15 ? -0.08 : 0.05) : half;      // come in from the side, then press
      a.target = [mid[0] + L[0] * w * sg, mid[1] + L[1] * w * sg, mid[2]]; if (o && !a.grip && !this.tossing && o.mass <= CARRY && a.gap < 0.2 && a.gap > 0 && (this.close || want.speed > 0.05)) a.target = this.into(o, palm, 0.08);
      if (a.grip && !(this.both || this.tossing || this.oneHand > 1.2)) a.target = palm;   // got it: hold still until the other hand has it too
      if (o && !a.grip && !this.tossing && !this.rested && o.mass <= CARRY && a.gap < 0.045) this.grab(s, o, palm);
      if (a.grip) {                                             // a grip is only so strong
        const slip = this.stretch(s); if (slip > 0.075) { V.eq_active[a.eq] = 0; a.grip = null; this.events.push({ type: 'slip' }); if (!this.held()) { this.target = null; } }
      }
      this.pull(s, a, palm, this.tossing ? 4 : 1);
    }
    this.mind.armBusy[0] = this.arms[0].on; this.mind.armBusy[1] = this.arms[1].on;
  }

  /** drive one arm so the palm heads for its target, from where it really is now */
  pull(s, a, palm, eager) {
    const { mj, m, d, V, A } = this, nv = m.nv, e = [0, 1, 2].map((k) => clamp(a.target[k] - palm[k], -0.22 * eager, 0.22 * eager));
    mj.mj_jacSite(m, d, this.jac, null, A.palms[s]); const J = this.jac.GetView(), cols = [0, 1, 2, 3].map((k) => A.dadr[15 + 4 * s + k]);
    const j = [0, 1, 2].map((r) => cols.map((c) => J[r * nv + c])), lam = 0.012, M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => j[r][0] * j[c][0] + j[r][1] * j[c][1] + j[r][2] * j[c][2] + j[r][3] * j[c][3] + (r === c ? lam : 0)));
    const y = solve3(M, e);
    const most = this.tossing ? 1.5 : 0.7;                       // how far a muscle may aim past the joint: that is his effort
    for (let k = 0; k < 4; k++) {
      const i = 15 + 4 * s + k, q = V.qpos[A.qadr[i]], dq = j[0][k] * y[0] + j[1][k] * y[1] + j[2][k] * y[2];
      a.i[k] = clamp(0.995 * a.i[k] + 0.05 * eager * clamp(dq, -0.5, 0.5), -most, most);              // leans into a steady load
      a.q[k] = clamp(q + clamp(0.9 * eager * dq, -most, most) + a.i[k] + 0.05 * (A.neutral[i] - q), A.lo[i] - 0.2, A.hi[i] + 0.2);
    }
  }

  grab(s, o, palm) {
    const { V, A, m } = this, eq = this.grips[this.loose.indexOf(o)][s], H = A.hands[s], n = m.eq_data.length / m.neq, D = m.eq_data;
    const local = (b, x) => { const p = V.xpos, R = V.xmat, r = [x[0] - p[3 * b], x[1] - p[3 * b + 1], x[2] - p[3 * b + 2]]; return [0, 1, 2].map((k) => R[9 * b + k] * r[0] + R[9 * b + 3 + k] * r[1] + R[9 * b + 6 + k] * r[2]); };
    const h = local(H, palm), q = local(o.id, palm); for (let k = 0; k < 3; k++) { D[eq * n + k] = h[k]; D[eq * n + 3 + k] = q[k]; }
    V.eq_active[eq] = 1; Object.assign(this.arms[s], { grip: o, eq, holdHand: h, holdThing: q });
    const f = this.f, W = this.arms.map((a, i) => { const P = 3 * A.palms[i]; return -f.s * V.site_xpos[P] + f.c * V.site_xpos[P + 1]; });
    this.gripHalf = clamp(Math.abs(W[0] - W[1]) / 2, 0.08, 0.34); this.events.push({ type: 'grab', side: s });
  }

  stretch(s) {
    const a = this.arms[s], V = this.V, at = (b, l) => [0, 1, 2].map((k) => V.xpos[3 * b + k] + V.xmat[9 * b + 3 * k] * l[0] + V.xmat[9 * b + 3 * k + 1] * l[1] + V.xmat[9 * b + 3 * k + 2] * l[2]);
    const x = at(this.A.hands[s], a.holdHand), y = at(a.grip.id, a.holdThing); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }
}

function solve3(M, b) {
  const [a, c, d] = M, det = a[0] * (c[1] * d[2] - c[2] * d[1]) - a[1] * (c[0] * d[2] - c[2] * d[0]) + a[2] * (c[0] * d[1] - c[1] * d[0]);
  const D = (p, q, r) => p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  const rep = (i) => M.map((r, k) => r.map((v, j) => (j === i ? b[k] : v)));
  return [0, 1, 2].map((i) => D(...rep(i)) / det);
}
export { H_STAND };
