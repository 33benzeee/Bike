// What just hit him, where, and how hard. Reads the force on each of his 16 parts after every
// physics step, so a knock shorter than one thought (20 ms) is not missed. How hard is measured
// two ways: the peak force (N), and the shove it gave him (Ns), which is what hurts. And he feels
// where on that part it was: the spot on his skin, which goes along with the part from then on.
import { gap, speedOf } from './things.js';
import { PRESS } from './senses.js';

export const REGION = { pelvis: 'belly', belly: 'belly', chest: 'chest', head: 'head', thigh_L: 'legL', shin_L: 'legL', foot_L: 'legL', thigh_R: 'legR', shin_R: 'legR', foot_R: 'legR', uparm_L: 'armL', forearm_L: 'armL', hand_L: 'armL', uparm_R: 'armR', forearm_R: 'armR', hand_R: 'armR' };

export class Touch {
  constructor(A, m, d) { this.A = A; this.m = m; this.d = d; this.foot = A.parts.map((p) => p.startsWith('foot')); this.spots = Array.from({ length: 16 }, () => null); this.now = new Float64Array(16); this.peak = new Float64Array(16); this.at = new Float64Array(16); this.dir = new Float64Array(48); this.quiet = new Float64Array(16); this.last = new Float64Array(16); this.acc = new Float64Array(16); this.jolt = new Float64Array(16); this.open = []; }
  clear() { for (const k of ['now', 'peak', 'at', 'quiet', 'last', 'acc', 'jolt']) this[k].fill(0); this.open.length = 0; }

  sample(V) {
    const s = V.sensordata, a = this.A.press0;
    for (let i = 0; i < 16; i++) { const x = s[a + PRESS * i], y = s[a + PRESS * i + 1], z = s[a + PRESS * i + 2], F = this.now[i] = Math.hypot(x, y, z); this.acc[i] = 0.8 * this.acc[i] + 0.005 * F; if (this.acc[i] > this.jolt[i]) this.jolt[i] = this.acc[i]; if (F > this.peak[i]) { this.peak[i] = F; this.dir[3 * i] = x / F; this.dir[3 * i + 1] = y / F; this.dir[3 * i + 2] = z / F; if (F > 120 && F > 1.3 * this.at[i] && !this.foot[i]) { this.at[i] = F; this.spots[i] = this.skin(V, i); } } }
  }

  /** where on a part something is pressing right now, in that part's own frame (m): the middle of its contacts, where a harder one weighs more. The engine works it out along with the force */
  skin(V, i) {
    const b = this.A.partIds[i], k = this.A.press0 + PRESS * i + 3, R = V.xmat, X = V.xpos, s = V.sensordata, x = s[k] - X[3 * b], y = s[k + 1] - X[3 * b + 1], z = s[k + 2] - X[3 * b + 2];
    return [0, 1, 2].map((q) => R[9 * b + q] * x + R[9 * b + 3 + q] * y + R[9 * b + 6 + q] * z);
  }

  /** knocks since last asked: [{ part, region, force, push, dir, by, spot }], hardest first. `dir` points back to where the blow came from. `done`: those whose whole shove is in. `shock`: the latest shove on head and chest (Ns) */
  take(V, things, ground, dt) {
    const hits = [], X = V.xpos; this.done = []; for (const h of this.open) { h.push = Math.max(h.push, this.jolt[h.i]); if ((h.age += dt) > 0.07) this.done.push(h); } this.open = this.open.filter((h) => h.age <= 0.07);
    for (let i = 0; i < 16; i++) {
      const F = this.peak[i], part = this.A.parts[i]; this.quiet[i] = Math.max(0, this.quiet[i] - dt); this.last[i] = Math.max(0, this.last[i] - 4000 * dt); this.peak[i] = this.at[i] = 0;
      if (F < 120 || (this.quiet[i] > 0 && F < 1.5 * this.last[i])) continue;
      const b = 3 * this.A.partIds[i], p = [X[b], X[b + 1], X[b + 2]]; let by = null, best = part.startsWith('foot') ? 0.16 : 0.24;
      for (const o of things) { if (o.still || (o.shot && !o.live)) continue; const g = gap(V, o, p); if (g < best && Math.hypot(...speedOf(V, o)) + 0.1 > 0) { best = g; by = o; } }
      if (!by) { if (part.startsWith('foot')) continue; by = p[2] - ground.at(p[0], p[1]) < 0.28 ? 'ground' : 'something'; }
      this.quiet[i] = 0.25; this.last[i] = F; hits.push({ i, age: 0, push: this.jolt[i], part, region: REGION[part], force: F, dir: [this.dir[3 * i], this.dir[3 * i + 1], this.dir[3 * i + 2]], by, at: p, spot: this.spots[i] });
    }
    this.shock = { head: this.jolt[9], chest: this.jolt[8] }; this.jolt.fill(0); this.open.push(...hits); return hits.sort((a, b) => b.force - a.force);
  }
}
