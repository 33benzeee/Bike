// What he makes of it, once the reflex is over or while he still can't believe it: hopping about on
// one leg, rubbing his backside, peeping past his own arms, thinking nothing of it until it sinks in.
//
// None of these is a stored move, and none of them runs on a clock. Each is a goal and a feeling:
//   where      the spot that hurts, felt on his skin; where he believes the thing is; his own brow or hat
//   how long   until the feeling is used up. Pain eases under a hand, anger burns off by swinging,
//              sweat has to be wiped, a question looked into
//   what beat  the arm's own. It turns round when the hand gets there, or gets no further, so a weak
//              arm, a wide swing or a body that is tipping over each has another one (Swing)
// A feeling is a number, 0 for nothing and about 1 for a lot. The muscles do the rest, and a shove in
// the middle of it still wins.
import { gauss } from './balance.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), rnd = (a, b) => a + (b - a) * Math.random(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), S1 = [1, -1];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const BULK = [0.24, 0.34];       // how far off the middle of a round man's chest a hand has to stay to get past it: ahead, to the side (m)
// his palms when he holds his head, in the frame of the head (m): at his mouth, his cheeks, the top of it, his eyes. Bare, and with a hat on
const HOLDS = { box: [[[0.17, 0.05, 0], [0.09, 0.1, 0.1], [0.03, 0.12, 0.27], [0.15, 0.05, 0.16]], [[0.17, 0.05, 0], [0.09, 0.1, 0.1], [0.05, 0.115, 0.07], [0.15, 0.05, 0.11]]],
  round: [[[0.18, 0.05, -0.03], [0.1, 0.12, 0.06], [0.03, 0.14, 0.24], [0.15, 0.05, 0.13]], [[0.18, 0.05, -0.04], [0.11, 0.11, 0.02], [0.05, 0.125, -0.02], [0.11, 0.05, 0.045]]],
  wobbly: [[[0.2, 0.05, 0.03], [0.11, 0.12, 0.13], [0.03, 0.135, 0.3], [0.18, 0.055, 0.17]], [[0.2, 0.05, 0.03], [0.11, 0.12, 0.12], [0.05, 0.13, 0.13], [0.18, 0.055, 0.14]]] };
const HIP = [5, 11], KNEE = [6, 12], ANKLE = [7, 13], SHIN = ['shin_L', 'shin_R'];

export const GAG = {
  slow: 0.03,           // a hand that gets no nearer than this (m/s) is not going to get there: it turns round
  touch: 0.12,          // a palm this near the sore spot (m) is on it
  ease: [0.22, 0.6],    // how fast pain goes by itself, and how much faster with a hand on it (per second)
  burn: [0.1, 0.27],    // how fast anger goes by itself (per second), and with every metre the fist travels
  bear: 0.75,           // the share of his weight a leg that does not hurt will take. Pain takes it away
  leap: [0.45, 0.3],    // hopping: how far the good knee gives before it pushes (rad), and how much of that is pain
  spring: [0.5, 0.3],   // and how fast he then wants to go up (m/s), the same way: that is when it stops pushing
};

/** An arm going to and fro between two places. It is after one of them, and turns round when it is there or stops getting nearer. There is no clock in it */
class Swing {
  constructor() { this.far = false; this.pace = 0.5; this.d = null; this.p = null; this.way = 0; }
  /** @param p where the palm is @param a,b the two ends @param near how close is close enough (m) @returns the end it is after, a bit beyond it by `over`, so that it does not dawdle there */
  go(p, a, b, near, dt, over = 0) {
    this.way = this.p ? dist(this.p, p) : 0; this.p = [...p]; const d = dist(p, this.far ? b : a); if (this.d != null) this.pace += ((this.d - d) / dt - this.pace) * Math.min(1, 9 * dt); this.d = d;
    if (d < near || this.pace < GAG.slow) { this.far = !this.far; this.pace = 0.4; this.d = null; } return this.far ? plus(b, plus(b, a, -1), over) : plus(a, plus(a, b, -1), over);
  }
}

export class Antics {
  constructor(A, who, limbs, motors, fingers, feelings) { Object.assign(this, { A, who, limbs, motors, fingers, feelings }); motors.layer('gag', { rise: 9, fall: 4, speed: 13 }); motors.layer('leap', { rise: 40, fall: 14, speed: 30 }); this.reset(); }
  reset() { this.now = null; this.scare = 0; this.whip = false; this.marks = []; }

  /** something hit him there: that is where it hurts */
  mark(h) { this.marks = this.marks.filter((m) => m.part !== h.part).slice(-3); this.marks.push({ part: h.part, spot: h.spot, hurt: h.push || 0 }); }

  /** @param name one of the methods below. opts: wait how long it takes him to come to his senses (s of standing steady), o the thing it is about, src where that came from, h the knock and hit how hard it was (0 to 1), s which leg, D someone else */
  play(name, opts = {}) { if (this.now?.on && this.now.rank > (opts.rank || 1)) return; this.now = { name, t: 0, on: false, wits: 0, wait: 0, rank: 1, hit: rnd(0.15, 0.85), dice: rnd(0.75, 1.3), k: clamp(this.feelings.drama, 0.35, 1.4), late: 0, swing: [new Swing(), new Swing()], ...opts }; }

  /** @returns {{ see, doing }|null} what he looks at and what it is called; adds to the urges u */
  update(c, u, clear) {
    const g = this.now; this.whip = false; if (!g) return null;
    if (!clear || c.busy || c.wobble > (g.name === 'hop' ? 0.85 : 0.6)) { g.late += c.dt; if (g.late > (g.on ? 0.35 : 2.6)) this.now = null; return null; }      // no time for it just now, and soon he has forgotten
    if (!g.on) { if ((g.wits += c.dt * clamp(1.25 - 2 * c.wobble, 0, 1)) < g.wait) return null; g.on = true; } g.t += c.dt;                              // for the record: nothing below looks at it
    const f = c.f, V = c.V, X = V.xpos, R = V.xmat, h = this.A.head; this.c = c; this.g = g; this.dt = c.dt;
    const from = (b) => (ahead, left, up) => [X[b] + f.c * ahead - f.s * left, X[b + 1] + f.s * ahead + f.c * left, X[b + 2] + up]; this.chest = from(3 * this.A.chest); this.hip = from(3 * this.A.pelvis);
    this.head = (x, y, z) => [0, 1, 2].map((k) => X[3 * h + k] + R[9 * h + 3 * k] * x + R[9 * h + 3 * k + 1] * y + R[9 * h + 3 * k + 2] * z);      // goes along with his head, whichever way it is turned
    this.palm = [0, 1].map((s) => { const p = 3 * this.A.palms[s]; return [V.site_xpos[p], V.site_xpos[p + 1], V.site_xpos[p + 2]]; }); this.facing = Math.atan2(R[9 * h + 3], R[9 * h]);
    if (g.rank === 3 || g.name === 'peek' || g.name === 'double') this.feelings.hold(c.dt); const r = this[g.name](g, u, c); if (!r) this.now = null; return r;
  }

  /** a hand goes there. haste: how far ahead of the hand he reaches (m), which is how much of a hurry he is in */
  hand(s, to, haste = 0.6, how, w = 0.9) { if (this.c.holding?.[s]) return; haste *= this.g.pace ?? 1; const l = dist(this.palm[s], to); if (l > haste) to = mix(this.palm[s], to, haste / l); if (this.A.soft) to = this.past(to); if (this.g.elbow) how ??= { elbow: this.g.elbow }; const q = this.limbs.point(this.c.V, s, to, how); for (let i = 0; i < 4; i++) this.motors.ask('gag', 15 + 4 * s + i, q[i], w); }
  /** a round man's hand on its way up goes round his belly and chest, or it gets stuck under a roll */
  past(to) {
    const f = this.c.f, C = this.chest(0, 0, 0), dx = to[0] - C[0], dy = to[1] - C[1], z = to[2] - C[2], a = f.c * dx + f.s * dy, l = f.c * dy - f.s * dx, wide = (this.g.wide ??= rnd(0.8, 1.35)), [ha, hl] = BULK.map((v) => v * wide * clamp(1.3 - 2.5 * z, 0.5, 1)), k = Math.hypot(Math.max(0, a) / ha, l / hl); if (k >= 1 || a < 0 || z < -0.2 || z > 0.3) return to;
    const out = Math.sqrt(Math.max(0, 1 - (l / hl) ** 2)) * ha; return [C[0] + f.c * out - f.s * l, C[1] + f.s * out + f.c * l, to[2]];
  }
  /** and what that hand looks like (fingers.js), which way the palm faces and the fingers point */
  shape(s, mode, face, along) { if (!this.c.holding?.[s]) this.fingers.ask(s, mode, face, 1, along); }
  /** where he believes the thing is, or where it came from. Once he has looked there and it is gone, he looks about for it */
  thing(g, look = true) {
    if (!g.o && !g.D) return g.src || this.side(0); const m = (g.mind ??= { o: g.o, D: g.D }), F = this.feelings, p = F.believes(m); if (!look) { m.lost = null; return p; } return m.lost != null || this.off(p) < 0.5 ? F.spot(this.c.V, m) : p;
  }
  /** a spot a few metres off, this far round from his front */
  side(a, up = 1.45) { const f = this.c.f, y = f.yaw + a; return [f.x + 4 * Math.cos(y), f.y + 4 * Math.sin(y), f.gnd + up]; }
  /** how far round from his front that is (rad, + to his left) */
  round(p) { const f = this.c.f; return wrap(Math.atan2(p[1] - f.y, p[0] - f.x) - f.yaw); }
  /** how far off his face is from pointing at it (rad) */
  off(p) { const f = this.c.f; return Math.abs(wrap(Math.atan2(p[1] - f.y, p[0] - f.x) - this.facing)); }
  /** which hand? One that is not holding on, does not hurt itself, and has not far to go. -1: neither */
  arm(to, not = -1) {
    const f = this.c.f, C = 3 * this.A.chest, X = this.c.V.xpos, y = -f.s * (to[0] - X[C]) + f.c * (to[1] - X[C + 1]); let best = -1, least = 9;
    for (let s = 0; s < 2; s++) { if (s === not || this.c.holding?.[s]) continue; const e = 3 * this.A.shoulders[s], far = dist([X[e], X[e + 1], X[e + 2]], to), sore = this.marks.some((m) => m.hurt > 6 && m.part.endsWith(s ? '_R' : '_L') && /arm|hand/.test(m.part)), cost = rnd(0, 0.1) + dist(this.palm[s], to) + 3 * Math.max(0, far - 0.55) + 0.8 * Math.max(0, -S1[s] * y) + (sore ? 0.5 : 0); if (cost < least) { least = cost; best = s; } } return best;
  }
  /** the arm he started with, or the other one if that has something better to do by now */
  same(g, to, not) { if (g.s == null || g.s < 0 || this.c.holding?.[g.s]) g.s = this.arm(to, not); return g.s; }
  /** turns to face it when his neck can't get there */
  face(p, u) { const a = this.round(p); if (Math.abs(a) > 0.8) u.wz += clamp(2.4 * a, -1.8, 1.8); return a; }

  /** Who did that? First the thing itself, then along the way it came from, and from there wherever he has not looked yet: people first. Every time there is nobody to blame his palms go up a bit more, and they sink again by themselves */
  ask(g, u) {
    const dt = this.dt, f = this.c.f, N = 16, F = this.feelings, from = g.src ? Math.atan2(g.src[1] - f.y, g.src[0] - f.x) : f.yaw + rnd(-1, 1); g.from ??= from; g.why ??= (0.6 + 0.5 * g.k) * g.dice; g.huff ??= 0; g.done ??= new Float64Array(N); g.hunch ??= Float64Array.from({ length: N }, () => rnd(0.08, 0.5)); g.clue ??= g.o ? 1 : 0;
    if (g.clue > 0) { const p = this.thing(g); g.clue -= dt * (this.off(p) < 0.5 ? 2 + 3 / g.dice : 0.7); u.bend = Math.max(u.bend, 0.2 * Math.min(1, g.why)); this.face(p, u); return { see: p, doing: 'looks at it' }; }
    const at = (i) => (i / N) * 2 * Math.PI, folk = F.sights.filter((q) => q.person != null && q.age < 1).map((q) => Math.atan2(q.p[1] - f.y, q.p[0] - f.x)); let best = -1, most = 0.12;
    for (let i = 0; i < N; i++) {
      const a = at(i), seen = Math.exp(-((wrap(a - this.facing) / 0.32) ** 2)); g.done[i] = Math.min(1, g.done[i] + 4.5 * dt * seen); if (Math.abs(wrap(a - f.yaw)) > 1.9 && Math.abs(wrap(a - g.from)) > 0.5) continue;
      const guilty = g.hunch[i] + Math.exp(-((wrap(a - g.from) / 0.8) ** 2)) + (folk.some((b) => Math.abs(wrap(a - b)) < 0.25) ? 0.9 : 0), w = (guilty + (i === g.look ? 0.5 : 0)) * (1 - g.done[i]) - 0.07 * Math.abs(wrap(a - this.facing)); if (w > most) { most = w; best = i; }
    }
    if (best !== g.look) { if (g.look != null) { g.huff = Math.min(1.3, g.huff + 0.35 + 0.4 * g.k); g.why -= 0.17; g.you = folk.find((b) => Math.abs(wrap(at(g.look) - b)) < 0.35); } g.look = best; }
    g.why -= 0.12 * dt; g.huff = Math.max(0, g.huff - 0.65 * dt); if ((best < 0 || g.why <= 0) && g.huff < 0.2) return null;
    const a = best < 0 || g.why <= 0 ? g.from : at(best), face = clamp(wrap(this.facing - f.yaw), -0.9, 0.9), lift = Math.min(1, g.huff);
    if (g.huff > 0.12) for (let s = 0; s < 2; s++) { const y = face + S1[s] * (0.75 + 0.35 * g.huff), one = g.you != null && Math.sign(wrap(g.you - f.yaw)) === S1[s], up = lift * (1 + 0.35 * S1[s] * Math.sin(face)); this.hand(s, one ? plus(this.chest(0, 0, 0.12), [Math.cos(g.you), Math.sin(g.you), 0], 0.5) : this.chest(0.42 * Math.cos(y), 0.2 * S1[s] + 0.4 * Math.sin(y), -0.16 + 0.27 * up), 0.08 + 0.3 * g.huff, undefined, Math.min(0.9, 3 * g.huff)); this.shape(s, one ? 'point' : 'open', one ? [0, 0, -1] : [0, 0, 1], one ? [Math.cos(g.you), Math.sin(g.you), 0] : [Math.cos(f.yaw + y), Math.sin(f.yaw + y), 0]); }
    const p = [f.x + 4 * Math.cos(a), f.y + 4 * Math.sin(a), f.gnd + 1.45]; this.face(p, u); return { see: p, doing: 'asks who did that' };
  }

  /** Has a look, thinks he knows what it is, and leaves it at that. But something keeps nagging: how hard that was, how near it is, that it is not where he left it. When that adds up his head whips back and the rest of him jumps; and then he has to see it from close by. If it never adds up, that was that */
  double(g, u) {
    const dt = this.dt, F = this.feelings, p = this.thing(g, !g.idea || !!g.shock), a = this.round(p), q = g.o || g.D ? F.seen(g, 0.3) : null, far = Math.hypot(p[0] - this.c.f.x, p[1] - this.c.f.y), fast = q ? Math.hypot(q.v[0], q.v[1]) : 0; g.sure ??= 0;
    if (!g.idea) {
      g.sure += (dt * (this.off(p) < 0.5 ? (q || !g.o ? 2.6 : 1) : 0.4)) / (g.dice * (0.6 + 0.25 * far) * (1 + fast)); this.face(p, u); u.bend = Math.max(u.bend, 0.12); if (g.sure < 1) return { see: p, doing: 'glances at it' };
      g.idea = { p: [...this.thing(g, false)], fast }; g.smug = (0.9 + 0.5 * g.k) * g.dice; g.nag = 0; g.away = Math.abs(a) > 0.15 ? -Math.sign(a) : S1[Math.random() < 0.5 ? 0 : 1];
    }
    if (!g.shock) {                                                // not his problem
      const wrong = clamp((dist(p, g.idea.p) - 0.05) / 0.4 + 0.5 * Math.max(0, fast - g.idea.fast), 0, 2); g.nag += (0.15 + 0.55 * g.hit * g.k + 0.25 * clamp(1.6 - far, 0, 1) + 1.6 * wrong - 0.15 * g.nag) * dt + 0.22 * Math.sqrt(dt) * gauss(); g.smug -= 0.22 * dt;
      if (g.nag > 1) { g.shock = clamp(0.75 + 0.35 * g.k + 0.4 * wrong, 0.7, 1.5); g.know = 0; this.scare = g.shock; this.up = true; } else if (g.smug < 0.25) return null;
      else { const free = clamp(1.6 * g.smug, 0, 0.9), first = (g.s ??= this.arm(this.hip(0, 0.2 * g.away, 0.1))); for (let s = 0; s < 2; s++) if (s === first || g.smug > 0.75) { this.hand(s, this.hip(0.03, S1[s] * 0.21, 0.1), 0.12 + 0.12 * g.smug, undefined, free); this.shape(s, 'cover', [this.c.f.s * S1[s], -this.c.f.c * S1[s], 0]); } this.motors.ask('twist', 0, 0.35 * g.away * Math.min(1, g.smug), 0.8); return { see: this.side(clamp(a + 1.7 * g.away, -1.25, 1.25), 2.1 - 0.4 * g.nag), doing: 'thinks nothing of it' }; }
    }
    this.whip = this.off(p) > 0.35; g.shock = Math.max(0.01, g.shock - dt * (0.9 + 0.5 * Math.min(1, far))); g.know += dt * (this.off(p) < 0.5 ? (fast > 0.5 ? -0.5 : 0.75 / g.dice) : 0);          // the shock wears off while curiosity takes over
    if (fast > 1 && g.shock < 0.4 && q.v[0] * (p[0] - this.c.f.x) + q.v[1] * (p[1] - this.c.f.y) < 0) { g.shock = 0.9; this.scare = 0.7; this.up = false; }                               // and it moves!
    if (g.know > 1.15) return null; const j = Math.max(0, g.shock - 0.35), near = clamp(1.4 * g.know - g.shock, 0, 1), wide = 0.2 + 0.18 * g.shock;
    if (j > 0) { u.vx -= 1.5 * j * Math.cos(a); u.vy -= 1.5 * j * Math.sin(a); u.hurry = 2.5; u.crouch = Math.max(u.crouch, 0.16 * j); } else if (far > 1.1) u.vx += 0.25 * near;
    if (g.shock < 0.75) for (let s = 0; s < 2; s++) { const y = clamp(a, -0.7, 0.7) + S1[s] * wide, z = clamp(p[2] - this.c.f.gnd - 1.15, -0.35, 0.1); this.hand(s, this.chest(0.36 * Math.cos(y), 0.1 * S1[s] + 0.36 * Math.sin(y), 0.18 + 0.5 * z), 0.12 + 0.4 * g.shock, undefined, 0.8); this.shape(s, g.shock > 0.4 ? 'shock' : 'open', [p[0] - this.palm[s][0], p[1] - this.palm[s][1], p[2] - this.palm[s][2]], [0, 0, 1]); }          // hands between him and it, as high as it is
    u.bend = Math.max(u.bend, 0.5 * near * clamp(g.k, 0.6, 1.2)); this.face(p, u); this.motors.ask('twist', 0, clamp(0.6 * a, -0.5, 0.5), 0.9); return { see: p, doing: 'does a double take' };
  }

  /** Behind his arms he feels safe, but there he sees nothing, and not knowing is worse and worse. So one arm comes down, just until he can see it. If it lies there quietly he calms down. If it moves, or is nearer than he thought: back behind the arms */
  peek(g, u) {
    const dt = this.dt, F = this.feelings, p = this.thing(g), q = g.o ? F.seen(g, 0.12) : null, a = clamp(this.round(p), -0.8, 0.8); g.fear ??= (0.35 + 0.55 * F.fear + 0.3 * g.hit) * g.dice; g.itch ??= 0; g.open ??= 0; g.s ??= this.arm(this.head(0.17, 0.12 * Math.sign(a), 0.13)); if (g.s < 0) return null;
    const sees = g.o ? !!q : g.open > 0.6 && this.off(p) < 0.6;
    if (sees && g.open > 0.25) { const bad = (g.last ? Math.max(0, (dist(g.last, this.head(0, 0, 0)) - dist(p, this.head(0, 0, 0)) - 0.12) / 0.5) : 0) + (q ? 0.7 * Math.max(0, Math.hypot(...q.v) - 0.6) : 0); if (bad * F.drama > 0.25 && !(g.again > 1)) { g.fear += 0.35 + 0.4 * Math.min(1, bad); g.itch = 0; g.again = (g.again || 0) + 1; this.scare = 0.35 + 0.3 * F.drama; } g.last = [...p]; g.fear -= 0.95 * dt; g.itch = Math.max(0, g.itch - 0.5 * dt); } else { g.fear -= 0.16 * dt; g.itch = Math.max(0, g.itch + 0.7 * dt * F.set.curious + 0.3 * Math.sqrt(dt) * gauss()); }
    if (g.fear < 0.12) return null; g.open = clamp(g.open + dt * (g.itch > 0.8 * g.fear || (sees && g.open > 0.25 && g.itch > 0.3 * g.fear) ? 2.2 : -7), 0, 1);
    const o = g.open, e = this.head(0.1, 0, 0.16), down = Math.atan2(e[2] - p[2], Math.hypot(p[0] - e[0], p[1] - e[1])), under = down > 0.45 ? 1 : 0, hat = this.c.hat, high = (hat ? 0.37 : 0.46) - 0.05 * g.fear - 0.08 * clamp(down, 0, 1) + 0.05 * (g.low ??= rnd(-1, 1));       // the lower the thing, the lower his arms. Something on the floor he sees from under his arm, the rest past it
    for (let s = 0; s < 2; s++) {
      if (s !== g.s && (g.brave ??= g.fear < 0.62)) continue; const y = a + S1[s] * (g.brave ? 0.05 : 0.3), w = s === g.s ? o : 0.15 * o, t = mix([0.19 * Math.cos(y), 0.19 * Math.sin(y), high], under ? [0.16, S1[s] * 0.26, 0.5] : [0.24, S1[s] * 0.24, 0.02], w), S = g.swing[s], r = 0.018 * Math.min(1.2, g.fear) * (1 - w), c = this.chest(...t);
      this.hand(s, r > 0.004 ? S.go(this.palm[s], plus(c, [0, 0, r]), plus(c, [0, 0, -r]), 0.006, dt, 1) : c, Math.min(hat ? 0.26 : 9, 0.12 + 0.5 * g.fear * (1 - w))); this.shape(s, 'open', [this.c.f.c, this.c.f.s, 0], hat ? [this.c.f.s * S1[s], -this.c.f.c * S1[s], 0.3] : [0, 0, 1]);      // shaking, too
    }
    const hide = g.fear * (1 - 0.6 * o); u.crouch = Math.max(u.crouch, 0.17 * hide); u.bend = Math.max(u.bend, 0.42 * hide); this.motors.ask('twist', 1, -0.3 * S1[g.s] * o, 0.8); this.face(p, u); return { see: o < 0.2 ? this.head(0.6, 0, -0.35) : p, doing: o < 0.35 ? 'hides behind his arms' : 'peeks out' };
  }

  /** Ow, ow, ow. The leg that got it will not take his weight: up it comes, and a hand goes for the spot. The other one has to do it alone, and hops. When he tips over too far the sore one has to help after all, and as soon as it does it hurts again */
  hop(g, u, c) {
    const V = c.V, f = c.f, dt = this.dt, s = (g.s ??= this.marks.findLast?.((m) => /^(thigh|shin|foot)/.test(m.part))?.part.endsWith('_R') ? 1 : Math.random() < 0.5 ? 0 : 1), j = 1 - s, W = this.A.weight, load = c.load; g.pain ??= (0.6 + 0.6 * g.hit) * g.dice * clamp(g.k, 0.7, 1.15); g.up ??= true;
    const m = g.h && g.h.part.endsWith(s ? '_R' : '_L') ? g.h : (g.shin ??= { part: SHIN[s], spot: this.limbs.skin(SHIN[s], [0.05, 0, rnd(-0.24, -0.06)]) }), { p, n } = this.limbs.spot(V, m.part, m.spot), ache = Math.min(1.1, g.pain), arm = (g.a ??= this.arm(p));
    g.pain -= dt * (GAG.ease[0] + (g.held ? GAG.ease[1] : 0.1)); if (g.pain < 0.15 && load[s] > 0.2 * W) return null; if (g.pain < -0.4) return null;
    if (g.up && (c.wobble > 0.55 || g.pain < 0.18)) g.up = false; else if (!g.up && load[s] > GAG.bear * W * Math.max(0, 1 - ache) * 0.6 && g.pain > 0.2 && c.wobble < 0.5) g.up = true;
    const held = arm >= 0 && dist(this.palm[arm], p) < 1.6 * GAG.touch, knee = V.qpos[this.A.qadr[KNEE[s]]], fold = 1.3 + 0.8 * ache;
    if (g.up) { const to = g.kick ? fold - 0.9 * ache : fold; if (Math.abs(knee - to) < 0.2 || g.was != null && Math.abs(knee - g.was) < 0.012) g.kick = !g.kick && !held; g.was = knee; this.motors.ask('gag', HIP[s], -0.75 - 0.85 * ache, 0.95); this.motors.ask('gag', KNEE[s], to, 0.95); } else g.was = null;      // shakes it, as long as he has not got hold of it
    if (g.up && load[s] < 0.15 * W && ache > 0.3) {              // sink, push off, and land: which of these goes by what the leg feels, not by the clock
      const q = V.qpos[this.A.qadr[KNEE[j]]], deep = GAG.leap[0] + GAG.leap[1] * ache, air = load[j] < 25;
      if (air) { g.push = false; g.flown = true; } else if (!g.push && (g.flown ? Math.abs(f.comv[2]) < 0.1 && load[j] > 0.4 * W : q > deep || (g.sank && f.comv[2] > -0.02))) { g.push = true; g.sank = false; } if (f.comv[2] < -0.1) g.sank = true;
      this.motors.ask('leap', KNEE[j], air ? 0.35 : g.push ? -0.1 : g.flown ? 0.3 : deep + 0.2, 1); if (air || g.push) this.motors.ask('leap', ANKLE[j], air ? -0.1 : 0.55, 0.9); if (g.push && (q < 0.25 || f.comv[2] > GAG.spring[0] + GAG.spring[1] * ache)) { g.push = false; g.flown = true; }
    }
    if (arm >= 0) { this.hand(arm, plus(p, n, 0.05), 0.15 + 0.3 * ache); this.shape(arm, 'cover', n.map((v) => -v)); } g.held = held; const o = arm < 0 ? s : 1 - arm, tip = clamp(3 * c.off[1] + f.up[1], -1, 1), t = clamp(3 * c.off[0] + f.up[0], -1, 1); this.hand(o, this.chest(0.1 - 0.25 * t, S1[o] * (0.5 - 0.1 * S1[o] * tip), 0.1 - 0.3 * S1[o] * tip), 0.4, undefined, 0.75); this.shape(o, 'jazz');          // the other arm keeps him up
    u.bend = Math.max(u.bend, 0.22 * ache); if (g.up) u.vy += 0.25 * S1[j]; return { see: p, doing: 'hops about on one leg' };
  }

  /** Got him from behind, low down. A hand to the spot, both if it is bad, rubbing; and he gets away from there, hips first */
  seat(g, u) {
    const dt = this.dt, V = this.c.V, f = this.c.f; g.pain ??= (0.8 + 0.7 * g.hit) * g.dice * clamp(g.k, 0.75, 1.2); const y0 = (g.y0 ??= rnd(-0.13, 0.13)), m = g.h || { part: 'pelvis', spot: this.limbs.skin('pelvis', [-0.082, y0, rnd(-0.06, 0.06)]) }; g.h = m;
    const { p, n } = this.limbs.spot(V, m.part, m.spot), a = this.same(g, p); let on = false;
    for (let s = 0; s < 2; s++) {
      if (s !== a && g.pain < 0.9) continue; const c = s === a ? plus(p, n, 0.045) : this.hip(-0.13, S1[s] * 0.1, 0.01), r = 0.03 + 0.05 * Math.min(1, g.pain), side = [-f.s * S1[s], f.c * S1[s], 0]; if (dist(this.palm[s], c) < GAG.touch + r) on = true;
      this.hand(s, on ? g.swing[s].go(this.palm[s], plus(plus(c, side, 0.5 * r), [0, 0, r]), plus(plus(c, side, -0.5 * r), [0, 0, -r]), 0.025, dt, 0.5) : c, 0.08 + 0.35 * g.pain); this.shape(s, 'cover', s === a ? n.map((v) => -v) : [f.c, f.s, 0]);
    }
    g.pain -= dt * (GAG.ease[0] + (on ? GAG.ease[1] : 0)); if (g.pain < 0.12) return null; const run = Math.max(0, g.pain - 0.35), d = m.dir ? [-(f.c * m.dir[0] + f.s * m.dir[1]), -(-f.s * m.dir[0] + f.c * m.dir[1])] : [1, 0], l = Math.hypot(...d) || 1;
    u.vx += (1.5 * run * d[0]) / l; u.vy += (0.9 * run * d[1]) / l; if (run > 0) u.hurry = 2.2; this.motors.ask('twist', 2, -0.38 * Math.min(1, g.pain), 0.75); this.motors.ask('twist', 0, 0.35 * S1[a] * Math.min(1, g.pain), 0.6);
    const back = g.src ? this.round(g.src) : Math.PI; return { see: this.side(Math.abs(back) > 1.2 ? 1.25 * (a < 0 ? 1 : S1[a]) : back, 1.45 - 0.5 * g.pain), doing: 'holds his backside' };
  }

  /** Somebody is going to pay for this. The fist goes up towards whoever he thinks it was and shakes along that line; every swing burns some of it off, and when he is out of anger the arm comes down */
  fist(g, u) {
    const dt = this.dt, at = this.thing(g), f = this.c.f, X = this.c.V.xpos, a = this.face(at, u), d = [Math.cos(f.yaw + a), Math.sin(f.yaw + a), 0]; g.anger ??= (0.5 + 0.8 * g.hit) * g.dice * clamp(1.35 - 0.5 * this.feelings.fear, 0.7, 1.3); const s = this.same(g, this.chest(0.2, 0.1 * Math.sign(a), 0.45)); if (s < 0 || g.anger < 0.12) return null;
    for (let k = 0; k < 2; k++) {
      if (k !== s && !(g.anger > 0.95)) continue; const e = 3 * this.A.shoulders[k], S = [X[e], X[e + 1], X[e + 2]], far = Math.hypot(at[0] - S[0], at[1] - S[1]) || 1, hot = Math.min(1.2, g.anger), L = 0.05 + 0.11 * hot, tilt = clamp((at[2] - S[2]) / far, -0.4, 0.8), mid = plus(plus(S, d, 0.13 + 0.07 * hot), [-f.s * S1[k] * 0.07, f.c * S1[k] * 0.07, 0.24 + 0.09 * hot]), w = g.swing[k];
      this.hand(k, w.go(this.palm[k], plus(plus(mid, d, -L), [0, 0, 0.35 * L]), plus(plus(mid, d, L), [0, 0, (tilt - 0.35) * L]), 0.045, dt, 0.6), 0.1 + 0.35 * hot, { stiff: 0.4 }); this.shape(k, 'fist', [f.s * S1[k], -f.c * S1[k], 0], [0, 0, 1]); if (this.palm[k][2] > S[2] - 0.05) g.anger -= GAG.burn[1] * w.way;
    }
    g.anger -= GAG.burn[0] * dt; const go = 0.45 * Math.max(0, g.anger - 0.4); u.vx += go * Math.cos(a); u.vy += go * Math.sin(a); return { see: at, doing: 'shakes a fist' };
  }

  /** That was close. The sweat goes off his brow with the back of a hand, and off the hand with a flick, until there is none; and with the relief his knees give a little */
  phew(g, u, c) {
    const dt = this.dt, F = this.feelings, p = this.thing(g), q = g.o && F.seen(g, 0.4), f = this.c.f; g.sweat ??= (0.3 + 0.45 * F.fear + 0.2 * g.hit) * g.dice; g.wet ??= 0; g.relief ??= 0;
    if (q && q.v[0] * (f.x - q.p[0]) + q.v[1] * (f.y - q.p[1]) > 0.5 && g.late < 1) { g.late += dt; return { see: p, doing: 'phew' }; }                         // not yet: it is still coming his way
    const s = this.same(g, this.head(0.12, 0, 0.19)); if (s < 0) return null; const soft = this.A.soft; if (soft) { g.pace ??= rnd(0.5, 1.15); g.elbow ??= [-0.3, rnd(0.25, 1), -0.75]; } const up = (c.hat ? 0.155 : 0.19) + (soft ? (g.low ??= rnd(-0.13, -0.03)) : 0), brow = this.head(soft ? 0.15 : 0.13, 0, up), S = g.swing[s], flick = g.wet > 0.5 || (g.sweat <= 0.04 && g.wet > 0.05); let wiping = false;
    this.shape(s, flick ? 'open' : 'rest', flick ? [-f.s * S1[s], f.c * S1[s], 0] : plus(this.head(1, 0, 0), this.head(0, 0, 0), -1), flick ? null : [f.s * S1[s], -f.c * S1[s], 0]);      // the back of it to his brow
    if (flick) { const to = this.chest(0.1, S1[s] * 0.52, -0.28), d = dist(this.palm[s], to); g.flick = g.flick == null ? 0.5 : g.flick + ((g.fd - d) / dt - g.flick) * Math.min(1, 9 * dt); g.fd = d; if (d < 0.14 || g.flick < GAG.slow) { g.wet = 0; g.flick = null; S.d = null; S.pace = 0.5; S.far = false; } this.hand(s, to, 0.45); }
    else if (g.sweat > 0.04) { this.hand(s, S.go(this.palm[s], this.head(0.12, -S1[s] * 0.09, up), this.head(0.1, S1[s] * 0.13, up + 0.01), 0.05, dt, 0.4), 0.2 + 0.4 * g.sweat); if (dist(this.palm[s], brow) < 0.19) { const w = Math.min(g.sweat, (S.far ? 2.8 : 1.4) * S.way); g.sweat -= w; g.wet += w; wiping = true; } }
    g.relief += ((wiping || flick ? 1 : 0) - g.relief) * dt * (wiping || flick ? 2.6 : 2.2 / g.dice); if (g.sweat <= 0.04 && g.wet <= 0.05 && g.relief < 0.2) return null;
    u.crouch = Math.max(u.crouch, 0.09 * g.relief * g.k); u.bend = Math.max(u.bend, 0.24 * g.relief * g.k); return { see: g.relief < 0.35 && g.sweat > 0.1 ? p : null, doing: 'phew' };          // his eyes go wherever they want
  }

  /** Somebody else got it, or that was his. His hands go to his head, higher the worse it looks, and when he can't bear it over his eyes. Then he sees nothing, so it gets better, so he looks; and there it still is */
  ohno(g, u) {
    const dt = this.dt, F = this.feelings, p = this.thing(g), q = g.o || g.D ? F.seen(g, 0.15) : null, sees = q || (!(g.o || g.D) && this.off(p) < 0.5 && !(g.woe > 1.05)), far = dist(p, this.head(0, 0, 0)), hat = this.c.hat; g.woe ??= 0.15; g.news ??= (0.65 + 0.5 * g.k + 0.35 * clamp(1.5 - 0.5 * far, 0, 1)) * g.dice;
    const w0 = g.woe, bad = sees ? 1 + (q ? 0.25 * Math.min(2, Math.hypot(...q.v)) : 0) : 0; g.news -= dt * (sees ? 0.3 : this.off(p) < 0.5 && w0 < 0.9 ? 1.2 : 0.15); g.woe += dt * (sees ? 3.2 * (Math.max(0, g.news) * bad - 0.55 * g.woe) : -0.75 * g.woe - 0.15); if (g.news < 0.1 && g.woe < 0.3) return null; if (g.woe < 0.05 && !sees && g.news < 0.6) return null;
    const w = g.woe, [mouth, cheek, top, eyes] = HOLDS[this.A.body][hat ? 1 : 0], at = w < 0.45 ? mix(mouth, cheek, Math.max(0, w) / 0.45) : w < 0.95 ? mix(cheek, top, (w - 0.45) / 0.5) : mix(top, eyes, Math.min(1, (w - 0.95) / 0.3));      // to his mouth, his cheeks, the top of his head, his eyes. With a hat on they stay under it, fingers to the back, and to the middle over his eyes
    const first = (g.s ??= this.arm(this.head(...top)));
    for (let s = 0; s < 2; s++) {
      if (s !== first && w <= 0.3) continue; const y = S1[s], o = hat ? (this.A.soft ? 0.3 : 0.4) * Math.max(0, dist(this.palm[s], this.head(at[0], y * at[1], at[2])) - 0.06) : 0; this.hand(s, this.head(at[0] + o, y * (at[1] + 0.5 * o), at[2] - 0.5 * o), 0.1 + 0.3 * w, undefined, Math.min(0.9, 0.35 + 2 * w));      // with a hat on he comes in from below it, and gently
      this.shape(s, 'cover', plus(this.head(0, 0, w > 0.45 && w < 0.95 && !hat ? 0.14 : 0.1), this.palm[s], -1), hat && w > 0.3 ? plus(w > 1 ? this.head(0, -y, 0.2) : this.head(-1, 0, 0.2), this.head(0, 0, 0), -1) : [0, 0, 1]);
    }
    u.crouch = Math.max(u.crouch, 0.07 * Math.min(1.2, w) * g.k); u.bend = Math.max(u.bend, 0.2 * clamp(1 - w, 0, 1) * Math.min(1, g.news)); this.face(p, u); return { see: p, doing: 'holds his head in horror' };
  }
}
