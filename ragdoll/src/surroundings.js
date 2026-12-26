// What is around him that could hold him: walls, rails, tables, heavy crates. When he is losing his
// balance and something solid is within reach on the side he is going, a hand goes there. A palm
// on a wall only pushes. Round an edge or a rail the fingers can hold: a joint between hand and
// world that gives way when it is asked for too much.
import { nearest, gapBox, place } from './things.js';
import { quat, matrix } from './level.js';

export const GRAB = { reach: 0.85, from: 0.45, slip: 0.09, thin: 0.09 };   // arm's length from the shoulder (m); wobble that sets it off; how far a hold stretches before it slips (m); things thinner than this (m) can be held

export class Surroundings {
  constructor(mj, m, A, limbs, motors, fixed, tag, events) {
    Object.assign(this, { m, A, limbs, motors, events }); motors.layer('support', { rise: 10, fall: 4, speed: 16 });
    this.solid = fixed.map((b, i) => ({ i, p: b.p, s: b.s, R: b.R || (b.R = matrix(quat(b))), rail: b.rail || [0, 1, 2].filter((k) => b.s[k] < GRAB.thin).length >= 2 }));
    this.eq = ['L', 'R'].map((s) => mj.mj_name2id(m, mj.mjtObj.mjOBJ_EQUALITY.value, `hold_${tag}${s}`)); this.hold = [null, null]; this.calm = 0;
  }
  letGo(V) { for (let s = 0; s < 2; s++) if (this.hold[s]) { V.eq_active[this.eq[s]] = 0; this.hold[s] = null; } }

  /** @returns true while a hand is on, or on its way to, something solid */
  update(V, f, wobble, falling, loose, free, dt, eyes) {
    const A = this.A, X = V.xpos, go = wobble > GRAB.from || falling; this.calm = go ? 0 : this.calm + dt; let any = false;
    if (!free) { this.letGo(V); return false; }
    for (let s = 0; s < 2; s++) {
      const h = this.hold[s], P = 3 * A.palms[s], palm = [V.site_xpos[P], V.site_xpos[P + 1], V.site_xpos[P + 2]];
      if (h) { const d = Math.hypot(palm[0] - h.at[0], palm[1] - h.at[1], palm[2] - h.at[2]); if (d > GRAB.slip || this.calm > 0.8) { V.eq_active[this.eq[s]] = 0; this.hold[s] = null; if (d > GRAB.slip) this.events.push({ type: 'slip' }); } else { any = true; const q = this.limbs.point(V, s, h.at, { stiff: 2 }); for (let k = 0; k < 4; k++) this.motors.ask('support', 15 + 4 * s + k, q[k]); } continue; }
      if (!go) continue;
      const b = 3 * A.partIds[A.parts.indexOf(s ? 'uparm_R' : 'uparm_L')], sh = [X[b], X[b + 1], X[b + 2]], ax = f.c * f.comv[0] - f.s * f.comv[1] + f.c * f.up[0] - f.s * f.up[1], ay = f.s * f.comv[0] + f.c * f.comv[1] + f.s * f.up[0] + f.c * f.up[1]; let best = null, bd = GRAB.reach;
      const list = this.solid.filter((q) => !eyes || eyes.knows(q.i)).concat(loose.filter((o) => o.mass > 30 && o.kind === 'box' && (!eyes || eyes.where(o))).map((o) => ({ ...place(V, o), ...(eyes && { p: eyes.where(o) }), s: o.s, o })));
      for (const q of list) {
        const n = nearest(q.p, q.R, q.s, [sh[0], sh[1], sh[2] - 0.15]), d = Math.hypot(n[0] - sh[0], n[1] - sh[1], n[2] - sh[2]), to = (n[0] - sh[0]) * ax + (n[1] - sh[1]) * ay; if (n[2] - f.gnd < 0.45) continue;
        const side = -f.s * (n[0] - f.x) + f.c * (n[1] - f.y), cost = d + (to < 0 ? 0.25 : 0) + (side * (s ? -1 : 1) < -0.25 ? 0.3 : 0) - (q.rail ? 0.15 : 0); if (cost < bd) { bd = cost; best = { q, n }; }
      }
      if (!best) continue; any = true; const n = best.n, l = Math.hypot(n[0] - palm[0], n[1] - palm[1], n[2] - palm[2]) || 1, to = n.map((v, k) => v + ((v - palm[k]) / l) * 0.05);
      const q = this.limbs.point(V, s, to); for (let k = 0; k < 4; k++) this.motors.ask('support', 15 + 4 * s + k, q[k]);
      if (best.q.rail && !best.q.o && gapBox(best.q.p, best.q.R, best.q.s, palm) < 0.05 && this.eq[s] >= 0) {           // got it
        const H = A.hands[s], R = V.xmat, D = this.m.eq_data, e = this.eq[s] * (D.length / this.m.neq), r = [palm[0] - X[3 * H], palm[1] - X[3 * H + 1], palm[2] - X[3 * H + 2]];
        for (let k = 0; k < 3; k++) { D[e + k] = R[9 * H + k] * r[0] + R[9 * H + 3 + k] * r[1] + R[9 * H + 6 + k] * r[2]; D[e + 3 + k] = palm[k]; } V.eq_active[this.eq[s]] = 1; this.hold[s] = { at: palm }; this.events.push({ type: 'grab', side: s, rail: true });
      }
    }
    return any;
  }
}
