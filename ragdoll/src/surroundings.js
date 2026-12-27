// What is around him that could hold him: walls, rails, tables, heavy crates. When he is losing his
// balance and something solid is within reach on the side he is going, a hand goes there. A palm
// on a wall only pushes. Round a rail the fingers close and hold: as hard as they can, no harder.
import { nearest } from './things.js';
import { quat, matrix } from './level.js';

export const GRAB = { reach: 0.95, from: 0.45, slip: 0.11, shut: 0.04, after: 0.8, thin: 0.05, calm: 0.8, hook: 0.08 };   // arm's length from the shoulder (m); wobble that sets it off; how far his palm may slide off a rail before he has lost it (m); how near the palm is when the fingers start to close (m); how long he keeps trying once he is steady (s); half thickness of what a hand goes round (m); how long he holds on once steady (s); how near the palm is when the fingers bend to hook over it (m)

export class Surroundings {
  constructor(A, limbs, motors, fingers, touch, belief, fixed, events) {
    Object.assign(this, { A, limbs, motors, fingers, touch, belief, events }); motors.layer('support', { rise: 10, fall: 4, speed: 16 });
    this.solid = fixed.map((b, i) => ({ i, p: b.p, s: b.s, R: b.R || (b.R = matrix(quat(b))), rail: b.rail || [0, 1, 2].filter((k) => b.s[k] < GRAB.thin).length >= 2 }));
    this.hold = [null, null]; this.calm = 0; this.shut = [0, 0]; this.miss = [0, 0];
  }
  letGo() { this.hold = [null, null]; this.shut = [0, 0]; }

  /** where a palm goes on a rail: on top of it, fingers over the far side */
  over(q, n) {
    const k = [0, 1, 2].reduce((m, i) => (q.s[i] > q.s[m] ? i : m), 0), d = [q.R[k], q.R[3 + k], q.R[6 + k]], t = (n[0] - q.p[0]) * d[0] + (n[1] - q.p[1]) * d[1] + (n[2] - q.p[2]) * d[2];
    const half = Math.max(...q.s.filter((_, i) => i !== k)); return { on: [q.p[0] + d[0] * t, q.p[1] + d[1] * t, q.p[2] + d[2] * t], d, half };
  }

  /** @returns true while a hand is on, or on its way to, something solid */
  update(V, f, wobble, falling, loose, free, dt) {
    this.dt = dt; const A = this.A, X = V.xpos, shaky = wobble > GRAB.from || falling, go = shaky || this.after > 0; this.after = Math.max(0, (this.after || 0) - (shaky ? 0 : 2 * dt)); this.calm = shaky ? 0 : this.calm + dt; let any = false;
    if (!free) { this.letGo(); return false; }
    for (let s = 0; s < 2; s++) {
      const h = this.hold[s], P = 3 * A.palms[s], palm = [V.site_xpos[P], V.site_xpos[P + 1], V.site_xpos[P + 2]], b = 3 * A.partIds[A.parts.indexOf(s ? 'uparm_R' : 'uparm_L')], sh = [X[b], X[b + 1], X[b + 2]];
      if (h) { any = this.keep(V, s, h, palm, sh) || any; continue; }
      if (!go) { this.shut[s] = 0; continue; }
      const ax = f.c * f.comv[0] - f.s * f.comv[1] + f.c * f.up[0] - f.s * f.up[1], ay = f.s * f.comv[0] + f.c * f.comv[1] + f.s * f.up[0] + f.c * f.up[1]; let best = null, bd = GRAB.reach;
      const list = this.solid.filter((q) => this.belief.fixed(q.i)); for (const o of loose) { const it = o.mass > 30 && o.kind === 'box' && this.belief.thing(o); if (it) list.push({ ...it.at, s: o.s, o }); }
      for (const q of list) {
        const n = nearest(q.p, q.R, q.s, [sh[0], sh[1], sh[2] - 0.15]), d = Math.hypot(n[0] - sh[0], n[1] - sh[1], n[2] - sh[2]), to = (n[0] - sh[0]) * ax + (n[1] - sh[1]) * ay; if (n[2] - f.gnd < 0.45) continue;
        const side = -f.s * (n[0] - f.x) + f.c * (n[1] - f.y), cost = d + (to < 0 ? 0.25 : 0) + (side * (s ? -1 : 1) < -0.25 ? 0.3 : 0) - (q.rail ? 0.15 : 0); if (cost < bd) { bd = cost; best = { q, n }; }
      }
      if (!best) continue; any = true; const n = best.n;
      if (best.q.rail && !best.q.o) {
        const r = this.over(best.q, n); r.q = best.q; this.toRail(V, s, r, palm, sh);
        if (shaky) this.after = GRAB.after;
        if (r.near < GRAB.shut + r.half) { this.shut[s] = this.pressed(s) > 8 ? this.shut[s] + dt : 0; if (this.shut[s] > 0.05 && this.pressed(s) > 8 && this.fingers.closed(s) > 0.3 && !this.miss[s]) { this.hold[s] = r; this.events.push({ type: 'grab', side: s, rail: true }); } } else this.shut[s] = 0;
        continue;
      }
      const l = Math.hypot(n[0] - palm[0], n[1] - palm[1], n[2] - palm[2]) || 1, to = n.map((v, k) => v + ((v - palm[k]) / l) * 0.05);
      const q = this.limbs.point(V, s, to); for (let k = 0; k < 4; k++) this.motors.ask('support', 15 + 4 * s + k, q[k]); this.fingers.ask(s, 'flat', [n[0] - sh[0], n[1] - sh[1], n[2] - sh[2]]);
    }
    return any;
  }
  pressed(s) { return this.touch.now[s ? 15 : 12]; }

  /** hand over the rail, palm down on it; fingers round it as soon as it is there */
  toRail(V, s, r, palm, sh) {
    let ox = r.on[0] - sh[0], oy = r.on[1] - sh[1]; const k = ox * r.d[0] + oy * r.d[1]; ox -= k * r.d[0]; oy -= k * r.d[1]; const l = Math.hypot(ox, oy) || 1; ox /= l; oy /= l;       // outwards, across the rail
    const x = [palm[0] - r.on[0], palm[1] - r.on[1], palm[2] - r.on[2]], a = x[0] * r.d[0] + x[1] * r.d[1] + x[2] * r.d[2]; r.near = Math.hypot(x[0] - a * r.d[0], x[1] - a * r.d[1], x[2] - a * r.d[2]);
    if (this.fingers.closed(s) > 0.88) this.miss[s] = 0.15; else this.miss[s] = Math.max(0, this.miss[s] - this.dt);      // a fist with nothing in it: open up and try again
    const close = !this.miss[s] && r.near < (this.hold[s] ? 0.075 : GRAB.shut) + r.half, hook = !this.miss[s] && r.near < GRAB.hook, side = -((palm[0] - r.on[0]) * ox + (palm[1] - r.on[1]) * oy), above = palm[2] - r.on[2], up = close || hook || Math.abs(side) < 0.05 ? -0.03 : r.half + 0.07, to = [r.on[0], r.on[1], r.on[2] + up];
    const q = this.limbs.point(V, s, to, { stiff: close ? 2.5 : 1.5 }); for (let i = 0; i < 4; i++) this.motors.ask('support', 15 + 4 * s + i, q[i]);
    const w = Math.max(-1.75, Math.min(0.2, r.near < 0.2 ? Math.atan2(-above, side) : -1.25)), u = Math.cos(w), v = Math.sin(w);      // palm towards the rail from wherever it is, fingers over the top
    this.fingers.ask(s, close ? 'grip' : hook ? 'hook' : 'over', [u * ox, u * oy, v], 1, [-v * ox, -v * oy, u]);
  }

  /** hold on, until he is steady again or it is pulled out of his hand */
  keep(V, s, h, palm, sh) {
    this.toRail(V, s, h, palm, sh); h.air = this.pressed(s) > 2 ? 0 : (h.air || 0) + this.dt; const off = h.near > GRAB.slip + h.half || h.air > 0.12 || this.miss[s] > 0; if (off || this.calm > GRAB.calm) { this.hold[s] = null; this.shut[s] = 0; if (off) this.events.push({ type: 'slip' }); return false; }
    return true;
  }
}
