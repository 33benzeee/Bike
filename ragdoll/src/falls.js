// Knowing he is going over, and falling well: hands out towards where he will land, chin tucked,
// limbs giving instead of locking. The spot is worked out from how he is tipping right now.
import { NA } from './senses.js';
import { NECK } from './poses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const FALL = {
  gone: { up: 0.35, pelvis: 0.2, height: 0.38 },   // past this he is down, whatever he does
  tip: 0.62, drop: 0.75,                          // leaning this far and dropping: stop trying to stand, start falling well
  reach: 0.75,                                    // how far out he puts his hands (m)
  arms: 1, soft: 0.55,                                     // muscle tone while tumbling
};

export class Falls {
  constructor(A, limbs, motors, who, brain) { Object.assign(this, { A, limbs, motors, who, brain, on: false, t: 0 }); motors.layer('catch', { rise: 12, fall: 4, speed: 18 }); }
  /** is he past saving? */
  gone(f) { const g = FALL.gone; return !(f.up[2] > g.up && f.pup[2] > g.pelvis && f.h > g.height); }
  /** will he be, any moment? */
  going(f, wobble) { return wobble > 0.9 && f.up[2] < FALL.tip + 0.2 && f.comv[2] < -FALL.drop && f.h < 0.8; }

  start() { this.on = true; this.t = 0; this.flat = 0; }

  /** @returns true once he has come to rest and it is time to get up */
  update(V, f, ground, busy, dt) {
    this.t += dt; const X = V.xpos, H = 3 * this.A.head, C = 3 * this.A.chest, speed = Math.hypot(...f.comv), head = [X[H], X[H + 1], X[H + 2] + 0.1];
    const vx = f.c * f.comv[0] - f.s * f.comv[1], vy = f.s * f.comv[0] + f.c * f.comv[1], tx = f.c * f.up[0] - f.s * f.up[1], ty = f.s * f.up[0] + f.c * f.up[1];           // which way he is going over, in the world
    let dx = tx + 0.25 * vx, dy = ty + 0.25 * vy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const fwd = f.c * dx + f.s * dy, left = -f.s * dx + f.c * dy;
    const high = head[2] - ground.at(head[0], head[1]);
    if (this.brain && !FALL.arms) { this.flat = speed < 0.35 ? this.flat + dt : 0; return this.t > 0.35 && (this.flat > 0.12 || this.t > 2.5); }
    if (high > 0.28 && !busy && f.comv[2] < 0.3) for (let s = 0; s < 2; s++) {          // hands to meet the ground
      const sg = s ? -1 : 1, near = left * sg, w = fwd > -0.35 || near > 0.3 ? 1 : 0.7; if (near < -0.75) { this.shield(V, s, head, f); continue; }
      const g = [X[C] + dx * FALL.reach - f.s * sg * 0.2, X[C + 1] + dy * FALL.reach + f.c * sg * 0.2], q = this.limbs.point(V, s, [g[0], g[1], ground.at(g[0], g[1]) + 0.04], { elbow: [0, 0.8, 0.2] });
      for (let k = 0; k < 4; k++) this.motors.ask('catch', 15 + 4 * s + k, q[k], w);
    } else if (!busy && speed > 1.2) for (let s = 0; s < 2; s++) this.shield(V, s, head, f);
    this.motors.ask('catch', NECK[0], clamp(-0.6 * left, -0.6, 0.6)); this.motors.ask('catch', NECK[1], fwd < 0.2 ? 0.65 : -0.45);         // chin in going backwards, face up going forwards
    this.flat = speed < 0.35 ? this.flat + dt : 0; return this.t > 0.35 && (this.flat > 0.12 || this.t > 2.5);
  }

  /** arm round the head */
  shield(V, s, head, f) { const sg = s ? -1 : 1, q = this.limbs.point(V, s, [head[0] + 0.1 * f.c - 0.12 * f.s * sg, head[1] + 0.1 * f.s + 0.12 * f.c * sg, head[2] + 0.06]); for (let k = 0; k < 4; k++) this.motors.ask('catch', 15 + 4 * s + k, q[k], 0.8); }

  /** what the rest of the body does: the falling brain if there is one, else curl a little and give */
  think(obs, out) {
    if (this.brain) { const a = this.brain.think(obs); for (let i = 0; i < NA; i++) out[i] = clamp(a[i], -6, 6); return; }
    const A = this.A, sc = A.scale.getup, curl = { hip_pitch: -0.7, knee: 0.9, waist_pitch: 0.35 }; for (let i = 0; i < NA; i++) out[i] = sc[i] ? ((curl[A.names[i].replace(/_[LR]$/, '')] ?? A.neutral[i]) - A.neutral[i]) / sc[i] : 0;
  }
}
