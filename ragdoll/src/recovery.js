// Getting back up. A second brain, taught on every way of lying, sitting and kneeling there is,
// works out of whatever heap he landed in; there is no "get up" move to play. If he strains and
// nothing moves, he squirms, goes slack and tries again from wherever that leaves him.
import { NA } from './senses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Recovery {
  constructor(A, brain) { Object.assign(this, { A, brain, twitch: new Float64Array(NA) }); this.start(); }
  start() { this.upFor = 0; this.stuck = 0; this.squirm = 0; this.limp = 0; this.down = 0; this.tries = 1; const g = this.A.ways?.grit; if (g) this.grit = g[0] + (g[1] - g[0]) * Math.random(); }

  /** how he is lying, in plain words */
  static lying(f) { if (f.h > 0.45) return 'crouched'; if (f.up[2] > 0.55) return 'sitting'; const g = f.grav; return g[0] > 0.65 ? 'on his belly' : g[0] < -0.65 ? 'on his back' : Math.abs(g[1]) > 0.5 ? 'on his side' : 'in a heap'; }

  /** @returns {'up'|'squirm'|undefined} */
  update(f, mind, tone, dt) {
    this.down += dt; this.limp = Math.max(0, this.limp - dt); let what;
    const ok = f.h > 0.84 && f.up[2] > 0.92 && f.pup[2] > 0.9 && mind.load[0] > 60 && mind.load[1] > 60 && Math.hypot(...f.comv) < 0.6;
    this.upFor = ok ? this.upFor + dt : 0; if (this.upFor > 0.2) return 'up';
    this.stuck = tone > 0.8 && this.squirm <= 0 && !ok && Math.hypot(...f.comv) < 0.12 ? this.stuck + dt : Math.max(0, this.stuck - 2 * dt);
    if (this.stuck > 0.9) { this.stuck = 0; this.tries++; this.squirm = 0.45 + 0.3 * Math.random(); for (let i = 0; i < NA; i++) this.twitch[i] = 2 * Math.random() - 1; what = 'squirm'; }
    if (this.squirm > 0 && (this.squirm -= dt) <= 0) this.limp = 0.45;
    return what;
  }

  think(obs, out) { const a = this.brain.think(obs), sc = this.A.scale.getup; for (let i = 0; i < NA; i++) out[i] = this.squirm > 0 ? (this.twitch[i] * 0.7) / sc[i] : clamp(a[i], -6, 6); }
}
