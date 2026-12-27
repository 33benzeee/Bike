// Grabbing, carrying, pushing and tossing. The palms are driven to a thing from wherever they
// really are. Picking something up means a palm each side of it, squeezed hard enough for what it
// weighs, fingers along its sides: friction is all that holds it. Knock it out of his hands, or
// make it too heavy, and it goes.
import { place, extent, gap } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const CARRY = 14;                                       // the most he will try to lift (kg)
export const HOLD = { squeeze: 10, least: 60, most: 150, touch: 6, near: 0.05, slip: 0.2, firm: 0.25, speed: 0.4, lead: 0.12, steady: 0.7, out: 0.11, up: -0.05, square: 0.2, deep: 0.16, wheel: 1.2, gentle: 5, load: 0.75, elbow: 1.3 };   // how hard each palm presses: N per kg, at least, at most; what counts as touching (N, and m from palm to thing); how far it may slide in his hands before he has lost it (m); how long he squeezes before he lifts (s); how fast he moves it (m/s), and how far ahead of his hands he aims (m); how far below its top edge he takes it (m); how eagerly he brings it square in front of him when it has swung round; how fast he turns with it (rad/s), how briskly he starts and stops with it (m/s2), and what is left of his walking speed; elbows out, so that his forearms stay off it (rad)

export class Hands {
  constructor(A, V, f, loose, limbs, motors, fingers, touch, events) {
    Object.assign(this, { A, V, f, loose, limbs, motors, fingers, touch, events });
    motors.layer('hands', { rise: 60, fall: 10, speed: 200 });
    this.HOLD = HOLD; this.side = -1; this.eyes = null; this.arms = [0, 1].map(() => ({ on: false, grip: null, target: null, gap: 9 }));
  }

  /** he only goes for what he has seen or has his hands on. eyes: anything with sees(thing); null while nobody has given him any */
  knows(o) { return !this.eyes || this.eyes.sees(o) || this.arms.some((a, s) => gap(this.V, o, [0, 1, 2].map((k) => this.V.site_xpos[3 * this.A.palms[s] + k])) < HOLD.near && this.touch.now[this.A.parts.indexOf(s ? 'hand_R' : 'hand_L')] > HOLD.touch); }

  /** nearest thing in front that arms could plausibly get to */
  pick() {
    const f = this.f; let best = null, bs = 1.25;
    for (const o of this.loose) {
      const { p } = place(this.V, o), dx = p[0] - f.x, dy = p[1] - f.y, a = f.c * dx + f.s * dy, b = -f.s * dx + f.c * dy;
      const F = extent(this.V, o, [f.c, f.s, 0]), dist = Math.hypot(Math.max(0, a - F), b);
      if (a < 0.05 || Math.abs(b) > 0.65 || p[2] - f.gnd > 1.9 || !this.knows(o)) continue;
      const score = dist + 0.5 * Math.abs(b) + (o.shot ? 0.1 : 0); if (score < bs) { bs = score; best = o; }
    }
    return best;
  }

  held() { return this.arms[0].grip || this.arms[1].grip; }
  busy() { return this.arms[0].on || this.arms[1].on; }

  release() {
    for (const a of this.arms) { a.grip = null; a.on = false; }
    this.target = null; this.stoop = 0; this.tossing = 0; this.stepUp = null; this.close = false; this.both = 0;
  }

  update(want, up, dt) {
    const { V, A, f } = this;
    if (!up || (!want.grab && !want.toss && !this.tossing)) { if (this.arms[0].on || this.arms[1].on) this.release(); this.stoop = 0; this.stepUp = null; this.close = false; return; }
    if (this.target && !this.held() && !this.knows(this.target)) this.target = null;
    if (!this.target && !this.held()) this.target = this.pick();
    const held = this.held(), o = held || this.target, F = [f.c, f.s, 0], L = [-f.s, f.c, 0];
    if (want.toss && held && !this.tossing) { this.tossing = 0.5; this.tossV = 0; }
    this.rested = Math.max(0, (this.rested || 0) - dt);
    if (this.tossing) {                                          // heave, and let go once it is no longer speeding up
      this.tossing -= dt; if (!held) { this.release(); return; } const B = 6 * held.id, w = V.cvel, v = f.c * w[B + 3] + f.s * w[B + 4] + 0.5 * w[B + 5];
      if (this.tossing <= 0 || (this.tossing < 0.4 && v < this.tossV - 0.05)) { this.events.push({ type: 'toss' }); this.release(); this.rested = 0.8; return; }
      this.tossV = v;
    }

    let mid, half, X = L, squeeze = false, low = 0; this.stepUp = null;
    if (held) {                                                  // hold it against the front of the body
      const dep = extent(V, o, F), up = this.tossing ? 0.55 : HOLD.up, crouched = clamp((0.88 - f.h) / 0.25, 0, 1), was = this.was, out = this.tossing ? 0.95 : HOLD.out + A.girth / 2 + dep + crouched * Math.max(0, 0.45 - dep * 0.8), { p } = place(V, o);          // knees in the way: up first, then in
      const k = this.k = this.tossing ? 1 : clamp(((this.since += dt) - HOLD.firm) / 0.5, 0, 1), at = this.at;
      if (was) { const c = Math.cos(f.yaw - was[2]), s = Math.sin(f.yaw - was[2]), x = at[0] - was[0], y = at[1] - was[1]; at[0] = f.x + c * x - s * y; at[1] = f.y + s * x + c * y; } this.was = [f.x, f.y, f.yaw];      // it comes along when he walks and turns; squeeze first, then lift, no faster than the grip can take
      X = this.across(o, L, 0.08, this.side); half = extent(V, o, X); mid = [f.x + F[0] * out, f.y + F[1] * out, f.z + 0.2 + up]; if (!this.tossing) { const d = mid.map((v, i) => v - at[i]), l = Math.hypot(...d), step = Math.min(1, (HOLD.speed * k * dt) / (l || 1)), P = this.middle(), r = at.map((v, i) => v + d[i] * step), b = r.map((v, i) => v - P[i]), e = Math.hypot(...b); mid = this.at = e > HOLD.lead ? b.map((v, i) => P[i] + (v * HOLD.lead) / e) : r; } low = clamp((f.gnd + 0.62 - p[2]) / 0.5, 0, 1); low = this.lowAt += clamp((low - this.lowAt) * k, -0.75 * dt, 0.75 * dt);
    } else if (o) {
      const side = this.across(o, L), { p } = place(V, o), wide = extent(V, o, side), dep = extent(V, o, F), tall = extent(V, o, [0, 0, 1]);
      const z = clamp(p[2] + Math.max(tall - HOLD.deep, 0), p[2] - tall, f.gnd + 1.35), dx = p[0] - f.x, dy = p[1] - f.y;
      const ahead = f.c * dx + f.s * dy, aside = -f.s * dx + f.c * dy, turn = Math.atan2(aside, ahead), face = ahead - dep;
      if (face > 1.3 || ahead < -0.1) { this.target = null; }
      const busy = want.speed > 0.05;                          // the player is steering: hands out, but he goes where he is told
      const lift = wide < 0.36 && o.mass <= CARRY, skew = lift ? Math.atan2(side[1] * L[0] - side[0] * L[1], side[0] * L[0] + side[1] * L[1]) : 0; this.nears = this.close || face > 0.4 ? 0 : (this.nears || 0) + dt; const ease = (o.mass < 6 ? 0.12 : 0.05) * this.nears;      // skew: how far from square the thing lies to him. ease: the longer he shuffles about, the less particular he gets, and a light one turns in his hands anyway
      if (this.close ? face > 0.62 || face < -0.08 : face < 0.25 && face > -0.02 && !this.back && Math.abs(turn) < 0.12 + ease && Math.abs(skew) < 0.15 + ease) this.close = !this.close;
      if (!this.close && !busy) { const round = face < 0.6 ? clamp(1.6 * skew, -0.5, 0.5) : 0; this.stepUp = this.back ? [-0.35, 0] : [Math.abs(turn) > 0.6 ? 0 : face < -0.02 ? -0.3 : face < 0.18 ? 0 : clamp(1.6 * face, 0.35, 0.7), clamp(3 * turn + round / Math.max(0.4, ahead), -1.4, 1.4), clamp((face < 0.4 ? 2 * aside : 0) - round, -0.5, 0.5)]; }      // up to it, and round to one of its sides
      const P = this.middle(), deep = ((P[0] - p[0]) * F[0] + (P[1] - p[1]) * F[1]) / dep; this.waits = this.close ? (this.waits || 0) + dt : 0; this.deep = busy || deep > (o.mass < 6 ? -0.68 : -0.35) - A.girth / dep || this.waits > 2.5; if (this.waits > 2 && lift && !busy && !this.both) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 0.8) { this.stuck = 0; this.close = false; this.back = 0.9; } } else this.stuck = 0; this.back = Math.max(0, (this.back || 0) - dt);      // hands well along its sides? If a knee keeps one from getting there: up, a step back, and again
      if (this.close && !busy && lift && (!this.deep || face > 0.5 || (this.waits > 0.6 && !(this.arms[0].by && this.arms[1].by)))) this.stepUp = [face > 0.32 ? 0.35 : 0, 0, Math.abs(aside) > 0.03 ? clamp(4 * aside, -0.4, 0.4) : 0];      // bent down, but it is still out of reach
      if (lift) { half = wide; squeeze = true; X = side; mid = [p[0] - F[0] * (dep * 0.1 + A.girth), p[1] - F[1] * (dep * 0.1 + A.girth), z]; }   // one hand each side; a fat man's knees keep him further off, so nearer his side of it
      else { half = 0.2; mid = [p[0] - F[0] * (dep - 0.05), p[1] - F[1] * (dep - 0.05), clamp(p[2] + tall * 0.5, f.gnd + 0.7, f.gnd + 1.3)]; }           // too wide or too heavy: palms on the front, and push
      low = this.close || (busy && face < 0.5) ? clamp((f.gnd + 1.0 - z) / 0.62, 0, 1.1) * (busy ? 0.5 : 1) : 0;
    } else { half = 0.17; mid = [f.x + F[0] * 0.55, f.y + F[1] * 0.55, f.z + 0.32]; }     // nothing there: hands out, ready to push
    this.stoop = low * 0.5; this.creep = held ? Math.max(this.arms[0].moved, this.arms[1].moved) - 0.02 : 0;

    const press = o ? clamp(HOLD.squeeze * o.mass, HOLD.least, HOLD.most) * (this.tossing ? 1.4 : 1 + 0.6 * clamp(this.creep / 0.05, 0, 1)) : 0;      // it is slipping: squeeze harder
    let on = 0;
    for (let s = 0; s < 2; s++) {
      const a = this.arms[s], sg = s ? -1 : 1, P = 3 * A.palms[s], palm = [V.site_xpos[P], V.site_xpos[P + 1], V.site_xpos[P + 2]]; a.on = true;
      a.gap = o ? gap(V, o, palm) : 9; const side = squeeze || held, b = 9 * A.hands[s] + 1, M = V.xmat, flat = -(M[b] * X[0] + M[b + 3] * X[1]) * (s ? 1 : -1) * sg;       // how squarely the palm faces it
      const over = o && o.kind !== 'ball' ? palm[2] - place(V, o).p[2] - extent(V, o, [0, 0, 1]) : -1, beside = !side || !o || !!held || (this.deep && this.beside(o, palm)); a.by = beside && over < (a.by ? 0 : this.waits > 1.6 ? -0.03 : -0.07);
      const set = held || !side || (this.arms[0].by && this.arms[1].by), near = a.gap < HOLD.near && beside && set; a.touch = near && (!squeeze || (flat > 0.8 && over < -0.02)) && this.touch.now[A.parts.indexOf(s ? 'hand_R' : 'hand_L')] > HOLD.touch; on += a.touch;
      const goal = side && (near || held) ? press : 0; a.sq = clamp(goal, (a.sq || 0) - 900 * dt, (a.sq || 0) + 400 * dt); const sq = a.sq;
      const w = side ? half + (near || held ? -0.01 : set && a.gap < 0.18 ? -0.05 : a.by ? 0.07 : 0.15) : half;      // both down beside it, then in together, then press
      let z = mid[2]; if (squeeze && !held && !beside) { const { p } = place(V, o), top = p[2] + extent(V, o, [0, 0, 1]), out = ((palm[0] - p[0]) * X[0] + (palm[1] - p[1]) * X[1]) * sg; if (out < half + 0.035 && palm[2] > top - 0.03) z = Math.max(z, top + 0.1); }      // still over it: out first, then down
      let fore = 0; if (held) { fore = a.off[0]; z += a.off[1]; const k = 2 * dt, d = this.pointing(s, X); a.dir[0] += (d[0] - a.dir[0]) * k; a.dir[1] += (d[1] - a.dir[1]) * k; }      // the two hands stay as level on it as they were, and a wrist that has been bent stops pulling after a while: hands that strain against each other work it loose
      a.target = [mid[0] + X[0] * w * sg + X[1] * fore, mid[1] + X[1] * w * sg - X[0] * fore, z];
      const lift = held ? 4.9 * o.mass * (this.tossing ? 1.5 : 0.3 + 0.7 * this.k) : 0;
      const q = this.limbs.reach(V, s, a.target, 'hands', { eager: this.tossing ? 4 : held ? HOLD.steady : 1, most: this.tossing ? 1.5 : held ? 0.35 : 0.7, push: [-X[0] * sg * sq, -X[1] * sg * sq, lift], elbow: squeeze || held ? HOLD.elbow : 0 });
      for (let k = 0; k < 4; k++) this.motors.ask('hands', 15 + 4 * s + k, q[k]); if (sq > 20) { this.motors.lean[16 + 4 * s] = 1.2; this.motors.flex(s ? 'armR' : 'armL', 1.3); }
      this.fingers.ask(s, !side ? 'flat' : o.kind === 'ball' ? 'round' : 'hold', side ? [-X[0] * sg, -X[1] * sg, 0] : F, 1, held && a.dir ? [X[1] * a.dir[0], -X[0] * a.dir[0], a.dir[1]] : null);      // the hand keeps its angle on it while the forearm swings up
    }
    // got it: both palms on it, and it stays put in them
    if (!held) { this.both = squeeze && on === 2 && this.arms[0].sq > 0.7 * press && this.arms[1].sq > 0.7 * press && !this.rested && this.close | (want.speed > 0.05) ? this.both + dt : 0; if (this.both > 0.2) { this.since = 0; this.k = 0; this.lowAt = this.stoop / 0.5; this.at = this.middle(); this.was = null; this.across(o, L); this.side = this.faces; } if (this.both > 0.2) for (let s = 0; s < 2; s++) { this.arms[s].grip = o; this.arms[s].spot = this.inHand(s, o); this.arms[s].moved = 0; { const P = 3 * A.palms[s], r = [0, 1, 2].map((k) => V.site_xpos[P + k] - this.at[k]); this.arms[s].off = [r[0] * X[1] - r[1] * X[0], r[2]]; this.arms[s].dir = this.pointing(s, X); } this.events.push({ type: 'grab', side: s }); } } else if (!this.tossing || this.arms.some((a) => a.gap > 0.12)) {
      for (let s = 0; s < 2; s++) { const a = this.arms[s], n = this.inHand(s, o), d = Math.hypot(n[0] - a.spot[0], n[1] - a.spot[1], n[2] - a.spot[2]); a.moved = d; if (a.gap > 0.09 || d > HOLD.slip) { this.events.push({ type: 'slip' }); for (const b of this.arms) b.grip = null; this.target = null; this.both = 0; break; } }
    }
  }

  /** which way his fingers point: along the thing's side, and up */
  pointing(s, X) { const b = 9 * this.A.hands[s], M = this.V.xmat; return [M[b + 5] * X[0] - M[b + 2] * X[1], -M[b + 8]]; }

  /** half way between his palms */
  middle() { const [a, b] = this.A.palms, X = this.V.site_xpos; return [0, 1, 2].map((k) => (X[3 * a + k] + X[3 * b + k]) / 2); }

  /** the way from its right side to its left one: a box is held by two of its own faces, however it lies. turn: swing it towards square in front of him, by at least this much ahead of where it is (rad). only: it is held by these two faces, whichever way they look by now */
  across(o, L, turn = 0, only = -1) {
    if (o.kind === 'ball') return L; const { R } = place(this.V, o); let best = 0, X = L;
    for (let k = 0; k < 3; k++) { if ((only >= 0 && k !== only) || Math.abs(R[6 + k]) > 0.7) continue; const l = Math.hypot(R[k], R[3 + k]), a = (R[k] * L[0] + R[3 + k] * L[1]) / l; if (Math.abs(a) > best) { best = Math.abs(a); this.faces = k; X = [(Math.sign(a) * R[k]) / l, (Math.sign(a) * R[3 + k]) / l, 0]; } }
    if (!turn) return X; const far = Math.atan2(X[0] * L[1] - X[1] * L[0], X[0] * L[0] + X[1] * L[1]), most = Math.max(turn, HOLD.square * Math.abs(far)), off = clamp(far, -most, most), c = Math.cos(off), s = Math.sin(off); return [c * X[0] - s * X[1], s * X[0] + c * X[1], 0];
  }

  /** low enough for palm or fingers to be on its side, and not above it */
  beside(o, palm) {
    const { p, R } = place(this.V, o), r = [palm[0] - p[0], palm[1] - p[1], palm[2] - p[2]]; if (r[2] > extent(this.V, o, [0, 0, 1]) + 0.045) return false; if (o.kind === 'ball') return Math.hypot(r[0], r[1]) > 0.7 * o.r;
    return [0, 1, 2].some((k) => Math.abs(R[6 + k]) < 0.7 && Math.abs(R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2]) > o.s[k] - 0.01);
  }

  /** where the palm is, seen from the thing */
  inHand(s, o) { const P = 3 * this.A.palms[s], X = this.V.site_xpos, { p, R } = place(this.V, o), r = [X[P] - p[0], X[P + 1] - p[1], X[P + 2] - p[2]]; return [0, 1, 2].map((k) => R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2]); }
}
