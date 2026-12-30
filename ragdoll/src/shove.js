// Walking into something heavy. A person does not bump along with his hands dangling: they come
// up, flat against it, and he leans in. Where they go is worked out from the thing itself, every
// time again. It is there because he sees it right in front of him, or has just walked into it.
import { nearest } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const SHOVE = {
  heavy: 15,             // lighter things he just walks through (kg)
  see: 0.95, lost: 1.1, // hands come up when its near side is this far in front of his hips, and drop when it is this far (m)
  wide: 0.12, stay: 0.26, // it is in his way when it reaches to within this of his middle line (m); once he is at it, this is enough. What only brushes his shoulder he walks past
  low: 0.4, high: 1.12,  // lower than this it is something to step over (m); no higher than this do his hands go (m)
  edge: 0.1,             // how far from its near top edge his palms go: down its front when it is tall, onto its top when it is low (m)
  apart: 0.17,           // each hand this far off his middle (m)
  push: 100, more: 80,   // how hard each palm pushes (N), and how much more once it hardly moves
  down: 0.5, into: 0.12, // on top of it they press straight down with this share of that, aimed this far below the top (m); their grip and his legs do the rest
  bend: 0.25, crouch: 0.05, // how far he leans in and sinks when it hardly moves (rad, m)
  from: 0.95, stoop: 2.6, sink: 0.5, // things lower than this (m) he leans on from above, and for that he bends (rad per m) and sinks (m per m)
  follow: 3,             // how eagerly he steps sideways to stay behind it (per second)
  drive: 1.2,            // how much more he puts his legs into it when it will not budge (m/s)
  pace: 1.2,             // apart from that he wants no more than this while he shoves (m/s)
};

export class Shove {
  constructor(A, limbs, motors, fingers, touch, belief) { Object.assign(this, { A, limbs, motors, fingers, touch, belief }); motors.layer('shove', { rise: 7, fall: 5, speed: 9 }); this.reset(); }
  reset() { this.on = null; this.effort = 0; this.bend = this.crouch = this.side = this.drive = 0; }

  /** what is in his way, if anything: the nearest heavy thing right in front. Walls do not count */
  find(V, f, loose, go) {
    let best = null, bd = this.on ? SHOVE.lost : SHOVE.see; const wide = this.on ? SHOVE.stay : SHOVE.wide; const c = Math.cos(go), s = Math.sin(go);
    for (const o of loose) {
      if (o.mass < SHOVE.heavy || o.kind === 'ball' || (o.shot && !o.live)) continue; const it = this.belief.thing(o); if (!it) continue; const { p, R } = it.at; if (Math.hypot(p[0] - f.x, p[1] - f.y) > 1.6) continue;
      const top = p[2] + [0, 1, 2].reduce((h, k) => h + o.s[k] * Math.abs(R[6 + k]), 0) - f.gnd; if (top < SHOVE.low) continue;
      const n = nearest(p, R, o.s, [f.x, f.y, Math.min(f.z, f.gnd + top - 0.05)]), a = c * (n[0] - f.x) + s * (n[1] - f.y), b = -s * (n[0] - f.x) + c * (n[1] - f.y); if (a < 0.02 || a > bd || Math.abs(b) > wide) continue;
      bd = a; best = { o, p, R, s: o.s, top, far: a };
    }
    return best;
  }

  /** @param free are his arms his own? @returns true while his hands are at it */
  update(V, f, want, loose, free, dt) {
    const go = want.speed > 0.05 && Math.cos(want.dir - f.yaw) > 0.7, it = free && go ? this.find(V, f, loose, f.yaw) : null, T = SHOVE; this.on = it && it.o;
    const e = it ? clamp(1 - f.comv[0] / Math.min(want.speed, 1), 0, 1) : 0, k = (this.effort += clamp(e - this.effort, -2 * dt, 1.2 * dt)); if (!it) { this.bend = this.crouch = this.side = this.drive = 0; return false; }
    const deep = Math.max(0, T.from - it.top); this.bend = T.bend * k + T.stoop * deep; this.crouch = T.crouch * k + T.sink * deep; this.drive = T.drive * Math.max(0, 2 * k - 1); this.side = clamp(T.follow * (f.c * (it.p[1] - f.y) - f.s * (it.p[0] - f.x)), -0.4, 0.4);
    const onTop = it.top < T.from, N = T.push + T.more * k, z = f.gnd + (onTop ? it.top + 0.02 : Math.min(it.top - T.edge, T.high)), F = [f.c, f.s, 0];
    for (let s = 0; s < 2; s++) {
      const g = s ? -1 : 1, ahead = it.far + (onTop ? T.edge : 0), n = nearest(it.p, it.R, it.s, [f.x + f.c * ahead - f.s * T.apart * g, f.y + f.s * ahead + f.c * T.apart * g, z]), P = 3 * this.A.palms[s], X = V.site_xpos;
      const short = f.c * (n[0] - X[P]) + f.s * (n[1] - X[P + 1]), up = onTop && short > T.edge && X[P + 2] < z + 0.12, near = !up && (onTop ? X[P + 2] - z : short) < 0.1;           // still in front of it: up first, then over its edge and down. There: lean on it
      const q = this.limbs.reach(V, s, [n[0] + 0.02 * f.c, n[1] + 0.02 * f.s, up ? z + 0.16 : onTop ? z - T.into : n[2]], 'shove', { most: 0.8, push: near ? (onTop ? [0, 0, -T.down * N] : [F[0] * N, F[1] * N, 0]) : null });
      for (let i = 0; i < 4; i++) this.motors.ask('shove', 15 + 4 * s + i, q[i]); this.fingers.ask(s, 'flat', onTop ? [0.3 * f.c, 0.3 * f.s, -1] : F, 1, onTop ? F : null); this.motors.flex(s ? 'armR' : 'armL', 1 + 0.3 * k);
    }
    return true;
  }
}
