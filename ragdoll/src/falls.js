// Knowing he is going over, and falling well: hands out towards where he will land, chin tucked,
// limbs giving instead of locking. The spot is worked out from how he is tipping right now.
import { NA } from './senses.js';
import { NECK } from './poses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const FALL = {
  gone: { up: 0.35, pelvis: 0.2, height: 0.38 },   // past this he is down, whatever he does
  tip: 0.62, drop: 0.75,                          // leaning this far and dropping: stop trying to stand, start falling well
  reach: 0.75,                                    // how far out he puts his hands (m)
  soft: 0.9, brace: 1.35,                // muscle tone while tumbling, and in his arms
  right: 1, side: 0.7, back: 1.2, front: 0.6,     // pulling his head away from the ground: how much of it, and how far his waist bends sideways, forwards when he lands on his back, backwards when he lands on his front (rad)
  sit: 0.8, knee: 1.4,                            // hips and knees while going down (rad), on an ordinary fall. Then:
  tuck: 0.35, under: 0.35,                        // how much more they fold when he goes fast with room to fall, and how much more the leg on the side that comes down first folds
  early: 0.92,                                     // hips lower than this (m) and still dropping counts as going
};

export class Falls {
  constructor(A, limbs, motors, who) { Object.assign(this, { A, limbs, motors, who, on: false, t: 0 }); motors.layer('catch', { rise: 12, fall: 4, speed: 18 }); }
  /** is he past saving? */
  gone(f) { const g = FALL.gone; return !(f.up[2] > g.up && f.pup[2] > g.pelvis && f.h > g.height); }
  /** will he be, any moment? */
  going(f, wobble) { return wobble > 0.9 && f.up[2] < FALL.tip + 0.2 && f.comv[2] < -FALL.drop && f.h < FALL.early; }

  start() { this.way = null; this.on = true; this.t = 0; this.flat = 0; }

  /** @returns true once he has come to rest and it is time to get up */
  update(V, f, ground, busy, dt) {
    this.t += dt; const X = V.xpos, H = 3 * this.A.head, C = 3 * this.A.chest, speed = Math.hypot(...f.comv), head = [X[H], X[H + 1], X[H + 2] + 0.1];
    const vx = f.c * f.comv[0] - f.s * f.comv[1], vy = f.s * f.comv[0] + f.c * f.comv[1], tx = f.c * f.up[0] - f.s * f.up[1], ty = f.s * f.up[0] + f.c * f.up[1];           // which way he is going over, in the world
    let dx = tx + 0.25 * vx, dy = ty + 0.25 * vy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const fwd = f.c * dx + f.s * dy, left = -f.s * dx + f.c * dy;
    const high = head[2] - ground.at(head[0], head[1]); this.way = { fwd, left, high, speed };
    // whichever side of him is down, his head and shoulders pull the other way. Goes by which way his chest feels gravity
    if (FALL.right) { const Q = 9 * this.A.chest, R = V.xmat, gx = -R[Q + 6], gy = -R[Q + 7], w = FALL.right * (high < 1.3 ? 1 : 0.5); this.motors.ask('catch', 2, gx > 0 ? -FALL.front * gx : -FALL.back * gx, w); this.motors.ask('catch', 1, FALL.side * clamp(1.5 * gy, -1, 1), w); }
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

  /**
   * What the legs do. They fold, more so the faster he goes and the further there is to fall. Going over sideways the leg
   * that comes down first folds, and the other one stays out to stop him rolling.
   */
  think(obs, out) {
    const A = this.A, sc = A.scale.getup, { left, high, speed } = this.way || { left: 0, high: 1, speed: 1 }, hurry = 1 + FALL.tuck * clamp(0.5 * (speed - 1.2) + 0.5 * (high - 0.8), -1, 1);
    const curl = (n) => { const S = n.endsWith('_L') ? 1 : -1, down = FALL.under * S * left; switch (n.replace(/_[LR]$/, '')) { case 'hip_pitch': return -FALL.sit * hurry * (1 + down); case 'knee': return FALL.knee * hurry * (1 + down); case 'waist_pitch': return 0.35 * hurry; } };
    for (let i = 0; i < NA; i++) out[i] = sc[i] ? ((curl(A.names[i]) ?? A.neutral[i]) - A.neutral[i]) / sc[i] : 0;
  }
}
