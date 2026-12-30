// His ears. Things make a noise when they roll, slide or scrape, when they stop with a bang, when
// they have a motor, or when they are so fast that the air whooshes past them. What flies quietly
// is quiet. This file knows what really goes on, because it makes the noise. What it passes on is
// only what ears can tell: roughly which way, even more roughly how far, how loud, and whether it
// gets nearer. Never how big or how heavy. Through a wall it is fainter, and vaguer.
import { place, speedOf } from './things.js';
import { gauss } from './balance.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const EARS = {
  aim: 0.24, far: 0.35,        // how far off he is about which way (rad) and how far away (0.35: a third too near or too far is normal)
  wall: 0.3, vague: 1.6,        // what a wall leaves of the loudness, and how much worse his guesses get
  quiet: 0.5,                  // fainter than this he does not hear it
  whoosh: 13,                  // faster than this it can be heard flying (m/s)
  whirr: 0.35,                 // a motor makes this much noise per m/s, however light the thing it moves: a lance shooting out, a bag swinging on its chain
  keep: 3,                     // how long he remembers where a noise came from (s)
};

export class Ears {
  constructor(A, sight, deaf = false) { Object.assign(this, { A, sight, deaf }); this.reset(); }
  reset() { this.was = new Map(); this.heard = new Map(); this.bangs = []; }

  /** something made a noise at p: what does he make of it? `loud` as it would be one metre away */
  hear(src, p, kind, loud) {
    const h = this.head, dx = p[0] - h[0], dy = p[1] - h[1], d = Math.hypot(dx, dy, p[2] - h[2]), t = this.t; let n = this.heard.get(src);
    if (!n || t - n.t > 1.5) { const last = n?.at; n = { src, a: gauss(), k: gauss(), chance: Math.random(), first: t, at: last, v: null, mark: null, wall: false, look: -1 }; }
    if (loud < EARS.quiet * Math.max(0.8, d)) return null; if (t - n.look > 0.15) { n.wall = this.sight.blocked(h, p); n.look = t; }
    const w = n.wall ? EARS.vague : 1, l = (loud / Math.max(0.8, d)) * (n.wall ? EARS.wall : 1); if (l < EARS.quiet) return null;
    const a = Math.atan2(dy, dx) + clamp(EARS.aim * w * n.a, -1.2, 1.2), r = d * Math.exp(clamp(EARS.far * w * n.k, -1, 0.7));
    n.at = [h[0] + r * Math.cos(a), h[1] + r * Math.sin(a), this.gnd + (kind === 'whoosh' ? 1.3 : kind === 'motor' ? 0.9 : 0.2)]; n.t = t; n.kind = kind; n.loud = l; this.heard.set(src, n);
    // nearer or further: he has to listen for a moment
    if (!n.mark) n.mark = { t, at: n.at }; else if (t - n.mark.t > 0.12) { const s = t - n.mark.t, v = [(n.at[0] - n.mark.at[0]) / s, (n.at[1] - n.mark.at[1]) / s, 0]; n.v = n.v ? n.v.map((q, i) => 0.5 * (q + v[i])) : v; n.mark = { t, at: n.at }; }
    return n;
  }

  update(V, f, things, others, held, time, dt) {
    this.bangs = []; if (this.deaf) return; const X = V.xpos, H = 3 * this.A.head; this.head = [X[H], X[H + 1], X[H + 2] + 0.15]; this.gnd = f.gnd; this.t = time;
    const noises = [];                                          // all of it first: listening through walls may move the engine's memory
    for (const o of things) {
      if (o.still || o.hat || o === held || (o.shot && !o.live)) { this.was.delete(o); continue; }
      const v = speedOf(V, o), p = [...place(V, o).p], w = this.was.get(o); this.was.set(o, { v, at: o.thrownAt }); if (!w || w.at !== o.thrownAt) continue; const sp = Math.hypot(...v), away = Math.hypot(p[0] - f.x, p[1] - f.y);
      if (o.driven) { const go = Math.max(sp, o.spin ? o.spin(V) : 0); if (go > 0.5) noises.push([o, p, 'motor', Math.min(30, Math.max(EARS.whirr, 0.016 * o.mass) * go)]); continue; }
      const jerk = Math.hypot(v[0] - w.v[0], v[1] - w.v[1], v[2] - w.v[2] + 9.81 * dt);                // nothing touched it if only gravity changed its speed
      if (away < 0.7) continue;                                    // the clatter he makes himself
      if (jerk > 0.8) noises.push([o, p, 'bang', o.mass * jerk]);
      else if (jerk > 0.05 && sp > 0.7) noises.push([o, p, 'roll', 0.5 * Math.sqrt(o.mass) * sp]);
      else if (sp > EARS.whoosh) noises.push([o, p, 'whoosh', 0.6 * (sp - EARS.whoosh) + 2]);
    }
    for (const D of others) for (const h of D.hits || []) if (h.by === 'ground' && h.force > 500 && D.state !== 'up') { noises.push([D, [D.f.x, D.f.y, D.f.gnd], 'thump', Math.min(9, h.force / 250)]); break; }      // someone landing on the floor
    for (const q of noises) { const n = this.hear(...q); if (n && (q[2] === 'bang' || q[2] === 'thump')) this.bangs.push(n); }
  }

  /** the last he heard of a thing or a person: { at, t, .. }, if that is not too long ago */
  last(src) { const n = this.heard.get(src); return n && this.t - n.t < EARS.keep ? n : null; }
}
