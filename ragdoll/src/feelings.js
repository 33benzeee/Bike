// What stays with him. A reflex is over in half a second; this is the rest: how jumpy the last
// knocks have left him, what he hears or sees happen around him, and what he wants to look at
// because of it. It moves nothing itself. reflex.js reads it and asks the muscles.
// What he knows of the world comes from his eyes (sights), his ears (ears.js) and what he felt.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + (b - a) * Math.random();

export class Feelings {
  /** @param set the REFLEX table */
  constructor(A, who, set) { Object.assign(this, { A, who, set }); this.reset(); }
  reset() { this.t = 0; this.nerves = 0; this.looks = []; this.felt = new Map(); this.folk = new Map(); this.struck = new Map(); this.home = null; this.sights = []; this.lastHit = -99; this.news = null; }

  /** how frightened he is right now, and how big his reactions are: who he is, and how rattled */
  get fear() { return clamp(this.who.fear + this.set.jumpy * this.nerves, 0, 1.4); }
  get size() { return this.who.size * (1 + 0.3 * this.nerves); }
  /** how much of a scene he makes: about 0.3 for a tough one, 0.85 for most, 1.5 for a nervous one */
  get drama() { return clamp(this.set.drama * this.size * (0.4 + 0.9 * this.fear), 0.1, 1.7); }
  /** how fast a thing was coming at him just before it touched him (m/s): as he saw it, or else by how hard it hit, less what he walked into it with himself */
  came(o, V, f) {
    if (this.t < 0.3) return 0;                                    // whatever he starts out leaning against did not hit him
    const s = this.seen({ o }, 0.5); if (s && s.watched && !s.moving) return 0; if (s && s.moving) { const r = [f.com[0] - s.p[0], f.com[1] - s.p[1], 0.5 * (f.com[2] - s.p[2])], l = Math.hypot(...r) || 1; return Math.max((s.v[0] * r[0] + s.v[1] * r[1] + s.v[2] * r[2]) / l, 0.4 * Math.hypot(...s.v) - 0.6); }
    const h = this.blow; if (!h) return 9; const me = [f.c * f.comv[0] - f.s * f.comv[1], f.s * f.comv[0] + f.c * f.comv[1]]; return h.force / 600 - 2.5 * Math.max(0, me[0] * h.dir[0] + me[1] * h.dir[1]);
  }
  /** something rattled him: 1 is a solid hit */
  rattle(k) { this.nerves = Math.min(1, this.nerves + k * (0.2 + 0.75 * this.who.fear)); }

  /** he wants to see this: a spot [x, y, z], { o } a thing or { D } a person, from `wait` seconds on, for `secs`. The highest rank wins */
  look(at, why, secs, { wait = 0, rank = 1, turn = false } = {}) { if (this.looks.length > 8) this.looks.shift(); this.looks.push({ at, why, from: this.t + wait, to: this.t + wait + secs, rank, turn }); }

  /** he is busy with something else: his curiosity keeps */
  hold(dt) { for (const l of this.looks) { l.from += dt; l.to += dt; } }

  /** what his eyes have of a thing { o } or a person { D }, if anything */
  seen(at, within = 1) { return this.sights.find((q) => q.age < within && (at.o ? q.o === at.o : q.person != null && q.person === at.D.sight?.own)); }
  /** where he believes a thing or a person is: where his eyes have it, or else where he last saw, heard or felt it. `at` is what he keeps of it from one moment to the next */
  believes(at) {
    if (!at.o && !at.D) return at; const s = this.seen(at), src = at.o || at.D; if (s) { at.seen = this.t; at.lost = null; return (at.last = [...s.p]); }
    const n = this.ears?.last(src), f = this.f; if (n && n.t > (at.seen ?? -9) && n.t > (at.told ?? -9)) { at.told = n.t; at.last = [...n.at]; at.lost = null; }
    return (at.last ||= this.felt.get(src) || (f ? [f.x + 2 * f.c, f.y + 2 * f.s, f.gnd + 0.4] : [0, 0, 0]));
  }
  /** where he looks to see it. If it is not where he believed, he looks about for it */
  spot(V, at) {
    const p = this.believes(at), f = this.f; if (p === at || at.seen === this.t || !f) return p; at.lost ??= this.t; const q = this.t - at.lost - 0.35; if (q < 0) return p;
    const a = Math.min(1.1, 0.5 + 0.5 * q) * Math.sin(3.6 * q), dx = at.last[0] - f.x, dy = at.last[1] - f.y, c = Math.cos(a), z = Math.sin(a); return [f.x + c * dx - z * dy, f.y + z * dx + c * dy, at.last[2] + 0.35 * Math.sin(5.3 * q)];
  }

  /** after a hit: where did that come from, what was it, is there more? */
  wonder(o, src, expected) {
    const s = this.set.curious * rnd(0.8, 1.5), t = rnd(0.22, 0.4); this.looks = this.looks.filter((l) => l.rank > 3); this.struck.set(o, this.t); this.lastHit = this.t; let at = t;
    if (this.f) this.felt.set(o, [this.f.x + 0.3 * (src[0] - this.f.x), this.f.y + 0.3 * (src[1] - this.f.y), this.f.gnd + 0.2]);                 // on that side of him, and by now on the floor
    if (!expected) { this.look(src, 'where that came from', 0.7 * s, { wait: at, rank: 3, turn: true }); at += 0.7 * s; }
    if (!o.driven) { this.look({ o }, 'what hit him', 0.95 * s, { wait: at, rank: 3, turn: !expected || Math.random() < 0.4 + 0.3 * this.fear }); at += 0.95 * s; }
    this.look(src, 'whether more is coming', (0.5 + 0.8 * this.fear) * s, { wait: at, rank: 2, turn: !expected });
  }

  /** @returns a scare, if something he heard or saw is worth one: { k, away } */
  update({ V, f, others = [], sights = [], dt }) {
    this.sights = sights; this.f = f; const S = this.set; let scare = null; this.news = null; this.t += dt; const t = this.t;
    this.nerves = Math.max(0, this.nerves - dt / (S.calm * (0.5 + this.who.fear)));
    const jolt = (k, p) => { const away = -Math.sign(-f.s * (p[0] - f.x) + f.c * (p[1] - f.y)) || 1; if (!scare || k > scare.k) scare = { k, away }; };
    for (const n of this.ears?.bangs || []) {                     // thuds: louder for heavy and near, fainter through a wall
      const o = n.src, body = n.kind === 'thump'; if (t - ((body ? this.folk.get(o)?.at : this.struck.get(o)) ?? -9) < 0.9 || t - (n.told ?? -9) < 0.8) continue;
      const loud = body ? n.loud : n.loud / S.loud, k = (loud - 1) * 0.5 + 0.5 * (this.fear - 0.5); if (loud < (body ? 0.8 : 1)) continue; n.told = t; const what = body ? { D: o } : { o };
      if (k > 0.05) { jolt(clamp(0.25 + k, 0, 1), n.at); this.rattle(0.12 * Math.min(1, loud / 2)); if (!body) this.news = { what: 'bang', o, k }; } this.look(what, 'what that noise was', rnd(0.6, 1.2) * S.curious, { wait: rnd(0.12, 0.28), rank: 1.5, turn: loud > 2 });
    }
    for (const D of others) {                                     // someone else goes down, or takes a bad knock, before his eyes
      const q = this.folk.get(D) || { falls: D.falls, at: -9 }; this.folk.set(D, q); const fell = D.falls > q.falls, s = this.seen({ D }, 0.3), hurt = s && (D.hits || []).some((h) => typeof h.by === 'object' && h.force > 900); q.falls = D.falls;
      if (!s || !(fell || hurt) || (t - q.at < 1.2 && !fell)) continue; const d = Math.hypot(s.p[0] - f.x, s.p[1] - f.y); if (d > S.near * (fell ? 1.4 : 1)) continue;
      q.at = t; this.look({ D }, fell ? 'someone fall' : 'someone get hit', rnd(0.9, 1.8) * S.curious, { wait: rnd(0.25, 0.5), rank: fell ? 1.8 : 1.2 }); if (fell) this.news = { what: 'fell', D }; if (fell && d < 2) { jolt(0.25 + 0.3 * this.fear, s.p); this.rattle(0.15); }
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
