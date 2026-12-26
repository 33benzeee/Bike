// Grabbing, carrying, pushing and tossing. The palms are driven to a thing from wherever they
// really are; on touch, a joint is made between hand and thing, and it lets go when the load
// drags it too far.
import { place, extent, gap, into } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const CARRY = 14;                                       // the most he will try to lift (kg)

export class Hands {
  constructor(mj, m, A, V, f, loose, limbs, motors, events, tag) {
    Object.assign(this, { mj, m, A, V, f, loose, limbs, motors, events });
    motors.layer('hands', { rise: 60, fall: 10, speed: 200 });
    this.arms = [0, 1].map(() => ({ on: false, grip: null, target: null, gap: 9 }));
    this.grips = loose.map((o) => ['L', 'R'].map((s) => mj.mj_name2id(m, mj.mjtObj.mjOBJ_EQUALITY.value, `grip_${tag}${s}_${o.name}`)));
  }

  /** nearest thing in front that arms could plausibly get to */
  pick() {
    const f = this.f; let best = null, bs = 1.25;
    for (const o of this.loose) {
      const { p } = place(this.V, o), dx = p[0] - f.x, dy = p[1] - f.y, a = f.c * dx + f.s * dy, b = -f.s * dx + f.c * dy;
      const F = extent(this.V, o, [f.c, f.s, 0]), dist = Math.hypot(Math.max(0, a - F), b);
      if (a < 0.05 || Math.abs(b) > 0.65 || p[2] - f.gnd > 1.9) continue;
      const score = dist + 0.5 * Math.abs(b) + (o.shot ? 0.1 : 0); if (score < bs) { bs = score; best = o; }
    }
    return best;
  }

  held() { return this.arms[0].grip || this.arms[1].grip; }
  busy() { return this.arms[0].on || this.arms[1].on; }

  release() {
    const E = this.V.eq_active;
    for (let s = 0; s < 2; s++) { const a = this.arms[s]; if (a.grip) { E[a.eq] = 0; a.grip = null; } a.on = false; }
    this.target = null; this.stoop = 0; this.tossing = 0; this.stepUp = null; this.close = false;
  }

  update(want, up, dt) {
    const { V, A, f } = this;
    if (!up || (!want.grab && !want.toss && !this.tossing)) { if (this.arms[0].on || this.arms[1].on) this.release(); this.stoop = 0; this.stepUp = null; this.close = false; return; }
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
      const dep = extent(this.V, o, F), up = this.tossing ? 0.55 : 0.02, out = this.tossing ? 0.95 : 0.17 + dep;
      half = this.gripHalf; mid = [f.x + F[0] * out + 0, f.y + F[1] * out, f.z + 0.2 + up];
      const { p } = place(this.V, o); low = clamp((f.gnd + 0.62 - p[2]) / 0.5, 0, 1);
    } else if (o) {
      const { p } = place(this.V, o), wide = extent(this.V, o, L), dep = extent(this.V, o, F), tall = extent(this.V, o, [0, 0, 1]);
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
      a.on = true;
      const palm = [V.site_xpos[P], V.site_xpos[P + 1], V.site_xpos[P + 2]];
      a.gap = o ? gap(this.V, o, palm) : 9;
      const w = squeeze ? half + (a.gap < 0.15 ? -0.08 : 0.05) : half;      // come in from the side, then press
      a.target = [mid[0] + L[0] * w * sg, mid[1] + L[1] * w * sg, mid[2]]; if (o && !a.grip && !this.tossing && o.mass <= CARRY && a.gap < 0.2 && a.gap > 0 && (this.close || want.speed > 0.05)) a.target = into(this.V, o, palm, 0.08);
      if (a.grip && !(this.both || this.tossing || this.oneHand > 1.2)) a.target = palm;   // got it: hold still until the other hand has it too
      if (o && !a.grip && !this.tossing && !this.rested && o.mass <= CARRY && a.gap < 0.045) this.grab(s, o, palm);
      if (a.grip) {                                             // a grip is only so strong
        const slip = this.stretch(s); if (slip > 0.075) { V.eq_active[a.eq] = 0; a.grip = null; this.events.push({ type: 'slip' }); if (!this.held()) { this.target = null; } }
      }
      const q = this.limbs.reach(V, s, a.target, 'hands', { eager: this.tossing ? 4 : 1, most: this.tossing ? 1.5 : 0.7 });
      for (let k = 0; k < 4; k++) this.motors.ask('hands', 15 + 4 * s + k, q[k]);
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
