// What stays with him. A reflex is over in half a second; this is the rest: how jumpy the last
// knocks have left him, what he hears or sees happen around him, and what he wants to look at
// because of it. It moves nothing itself. reflex.js reads it and asks the muscles.
import { place, speedOf } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + (b - a) * Math.random();

export class Feelings {
  /** @param set the REFLEX table */
  constructor(A, who, set) { Object.assign(this, { A, who, set }); this.reset(); }
  reset() { this.t = 0; this.nerves = 0; this.looks = []; this.was = new Map(); this.folk = new Map(); this.struck = new Map(); this.home = null; this.sights = []; this.lastHit = -99; this.news = null; }

  /** how frightened he is right now, and how big his reactions are: who he is, and how rattled */
  get fear() { return clamp(this.who.fear + this.set.jumpy * this.nerves, 0, 1.4); }
  get size() { return this.who.size * (1 + 0.3 * this.nerves); }
  /** how much of a scene he makes: about 0.3 for a tough one, 0.85 for most, 1.5 for a nervous one */
  get drama() { return clamp(this.set.drama * this.size * (0.4 + 0.9 * this.fear), 0.1, 1.7); }
  /** how fast a thing was coming at him just before it touched him (m/s) */
  came(o, V, f) { const w = this.was.get(o); if (!w) return 9; const { p } = place(V, o), r = [f.com[0] - p[0], f.com[1] - p[1], 0.5 * (f.com[2] - p[2])], l = Math.hypot(...r) || 1; return Math.max((w.v[0] * r[0] + w.v[1] * r[1] + w.v[2] * r[2]) / l, 0.4 * Math.hypot(...w.v) - 0.6); }
  /** something rattled him: 1 is a solid hit */
  rattle(k) { this.nerves = Math.min(1, this.nerves + k * (0.2 + 0.75 * this.who.fear)); }

  /** he wants to see this: a spot [x, y, z], { o } a thing or { D } a person, from `wait` seconds on, for `secs`. The highest rank wins */
  look(at, why, secs, { wait = 0, rank = 1, turn = false } = {}) { if (this.looks.length > 8) this.looks.shift(); this.looks.push({ at, why, from: this.t + wait, to: this.t + wait + secs, rank, turn }); }

  /** he is busy with something else: his curiosity keeps */
  hold(dt) { for (const l of this.looks) { l.from += dt; l.to += dt; } }

  /** what his eyes have of a thing { o } or a person { D }, if anything */
  seen(at, within = 1) { return this.sights.find((q) => q.age < within && (at.o ? q.o === at.o : q.person != null && q.person === at.D.sight?.own)); }
  /** where the thing or person he wants to see is: as far as his eyes can tell, or else where he heard or felt it */
  spot(V, at) {
    if (!at.o && !at.D) return at; const s = this.seen(at); if (s) return (at.last = [...s.p]); if (at.last) return at.last;
    if (at.o) { const { p } = place(V, at.o); return (at.last = [p[0], p[1], p[2]]); } const h = 3 * at.D.A.head; return (at.last = [V.xpos[h], V.xpos[h + 1], V.xpos[h + 2]]);
  }

  /** after a hit: where did that come from, what was it, is there more? */
  wonder(o, src, expected) {
    const s = this.set.curious * rnd(0.8, 1.5), t = rnd(0.22, 0.4); this.looks = this.looks.filter((l) => l.rank > 3); this.struck.set(o, this.t); this.lastHit = this.t; let at = t;
    if (!expected) { this.look(src, 'where that came from', 0.7 * s, { wait: at, rank: 3, turn: true }); at += 0.7 * s; }
    if (!o.driven) { this.look({ o }, 'what hit him', 0.95 * s, { wait: at, rank: 3, turn: !expected || Math.random() < 0.4 + 0.3 * this.fear }); at += 0.95 * s; }
    this.look(src, 'whether more is coming', (0.5 + 0.8 * this.fear) * s, { wait: at, rank: 2, turn: !expected });
  }

  /** @returns a scare, if something he heard or saw is worth one: { k, away } */
  update({ V, f, things = [], others = [], sights = [], held, dt }) {
    this.sights = sights; const S = this.set, H = 3 * this.A.head, X = V.xpos; let scare = null; this.news = null; this.t += dt; const t = this.t;
    this.nerves = Math.max(0, this.nerves - dt / (S.calm * (0.5 + this.who.fear)));
    const jolt = (k, p) => { const away = -Math.sign(-f.s * (p[0] - f.x) + f.c * (p[1] - f.y)) || 1; if (!scare || k > scare.k) scare = { k, away }; };
    for (const o of things) {                                     // thuds: a sudden stop makes a noise, louder for heavy and near
      if (o.still) continue; if (o === held) { this.was.delete(o); continue; } if (o.shot && !o.live) { this.was.delete(o); continue; }
      const v = speedOf(V, o), { p } = place(V, o), w = this.was.get(o); this.was.set(o, { v, at: o.thrownAt }); if (!w || w.at !== o.thrownAt || o.driven) continue;
      const stop = Math.hypot(v[0] - w.v[0], v[1] - w.v[1], v[2] - w.v[2] + 9.81 * dt); this.was.get(o).heard = w.heard; if (stop < 0.8) continue;
      const bang = o.mass * stop, d = Math.hypot(p[0] - f.x, p[1] - f.y); if (d < 0.45 || d > 6 || t - (this.struck.get(o) ?? -9) < 0.9) continue;
      const loud = bang / Math.max(0.8, d) / S.loud, k = (loud - 1) * 0.5 + 0.5 * (this.fear - 0.5); if (loud < 1 || t - (w.heard ?? -9) < 0.8) continue;
      this.was.get(o).heard = t; if (k > 0.05) { jolt(clamp(0.25 + k, 0, 1), p); this.rattle(0.12 * Math.min(1, loud / 2)); this.news = { what: 'bang', o, k }; } this.look({ o }, 'what that noise was', rnd(0.6, 1.2) * S.curious, { wait: rnd(0.12, 0.28), rank: 1.5, turn: loud > 2 });
    }
    for (const D of others) {                                     // someone else goes down, or takes a bad knock: he has to see it, or it has to land right next to him
      const q = this.folk.get(D) || { falls: D.falls, at: -9 }; this.folk.set(D, q); const fell = D.falls > q.falls; q.falls = D.falls; const hurt = (D.hits || []).some((h) => typeof h.by === 'object' && h.force > 900);
      if (!(fell || hurt) || (t - q.at < 1.2 && !fell)) continue; const d = Math.hypot(D.f.x - f.x, D.f.y - f.y), near = fell && d < 2.5; if (d > S.near * (fell ? 1.4 : 1) || !(near || this.seen({ D }, 0.3))) continue;
      q.at = t; this.look({ D }, fell ? 'someone fall' : 'someone get hit', rnd(0.9, 1.8) * S.curious, { wait: rnd(0.25, 0.5), rank: fell ? 1.8 : 1.2 }); if (fell) this.news = { what: 'fell', D }; if (fell && d < 2) { jolt(0.25 + 0.3 * this.fear, [D.f.x, D.f.y]); this.rattle(0.15); }
    }
    this.looks = this.looks.filter((l) => l.to > t); return scare;
  }

  /** what he is looking at now, if anything: { at, why, for, turn } */
  gaze(V) { let best = null; for (const l of this.looks) if (l.from <= this.t && (!best || l.rank > best.rank)) best = l; return best && { at: this.spot(V, best.at), why: best.why, for: best.to - this.t, turn: best.turn }; }

  /** turning his whole body to see it when his neck can't, and back again afterwards. @returns rad/s, + to his left */
  turn(f, g, still) {
    if (!still) { this.home = null; return 0; }
    if (g?.turn) { const e = wrap(Math.atan2(g.at[1] - f.y, g.at[0] - f.x) - f.yaw); if (Math.hypot(g.at[0] - f.x, g.at[1] - f.y) > 0.4 && Math.abs(e) > (this.turning ? 0.5 : 1.1)) { this.home ??= f.yaw; this.turning = true; return clamp(2.4 * e, -this.set.whirl, this.set.whirl); } this.turning = false; return 0; }
    this.turning = false; if (this.home == null || this.looks.length) return 0; const e = wrap(this.home - f.yaw); if (Math.abs(e) < 0.2) { this.home = null; return 0; } return clamp(2 * e, -1, 1);
  }
}
