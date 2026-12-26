// What he makes of it. Once the reflex is over, or while he still can't believe it: hopping about
// on one leg, holding his backside, peeking out from behind his arms, a slow look at the thing and
// then round the room to see who did that. None of these is a recorded move. Each one only says
// where a hand should go or which leg hurts, worked out from where his body is at that moment, with
// fresh dice every time. The muscles do the rest, and a shove in the middle of it still wins.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), rnd = (a, b) => a + (b - a) * Math.random(), S1 = [1, -1];
const HIP = [5, 11], KNEE = [6, 12];
export const HOP = { beat: 0.5, up: 0.8, hip: -1.6, knee: 2.1, w: 0.95, over: 0.25 };     // one hop (s), the share of it the sore leg is up, how far hip and knee fold (rad), how firmly, and how much he leans over the good leg (m/s)

export class Antics {
  constructor(A, who, limbs, motors, feelings) { Object.assign(this, { A, who, limbs, motors, feelings }); motors.layer('gag', { rise: 9, fall: 4, speed: 13 }); this.reset(); }
  reset() { this.now = null; this.scare = 0; }

  /** @param name one of the methods below. opts: wait (s) before it, o the thing it is about, src where that came from, s which side, D someone else */
  play(name, opts = {}) { if (this.now && this.now.t >= 0 && this.now.rank > (opts.rank || 1)) return; this.now = { name, t: -(opts.wait || 0), rank: 1, s: Math.random() < 0.5 ? 0 : 1, a: Math.random(), b: Math.random(), k: clamp(this.feelings.drama, 0.35, 1.4), late: 0, ...opts }; }

  /** @returns {{ see, doing }|null} what he looks at and what it is called; adds to the urges u */
  update(c, u, clear) {
    const g = this.now; if (!g) return null; if (g.t < 0) { g.t += c.dt; return null; }
    if (!clear || c.busy || c.wobble > (g.name === 'hop' ? 0.85 : 0.6)) { g.late += c.dt; if (g.late > (g.t > 0 ? 0.35 : 1.6)) this.now = null; return null; }      // no time for it just now
    const f = c.f, X = c.V.xpos, C = 3 * this.A.chest, H = 3 * this.A.head; this.c = c; this.g = g; g.t += c.dt;
    const from = (b) => (ahead, left, up) => [X[b] + f.c * ahead - f.s * left, X[b + 1] + f.s * ahead + f.c * left, X[b + 2] + up]; this.chest = from(C); this.head = from(H); this.hip = from(3 * this.A.pelvis);
    if (g.rank === 3 || g.name === 'peek') this.feelings.hold(c.dt); const r = this[g.name](g, u, c); if (!r) this.now = null; return r;
  }
  hand(s, to, w = 0.9) { if (this.c.holding?.[s]) return; const q = this.limbs.point(this.c.V, s, to); for (let i = 0; i < 4; i++) this.motors.ask('gag', 15 + 4 * s + i, q[i], w); }
  thing(g) { return g.o ? this.feelings.spot(this.c.V, { o: g.o }) : g.D ? this.feelings.spot(this.c.V, { D: g.D }) : g.src || this.chest(3, 0, 0); }
  side(a) { const f = this.c.f, y = f.yaw + a; return [f.x + 4 * Math.cos(y), f.y + 4 * Math.sin(y), f.gnd + 1.45]; }

  /** looks at it, looks left, looks right, turns up his palms: who did that? */
  ask(g, u) {
    const a = 0.45 + 0.35 * g.a, b = a + 0.45 + 0.2 * g.b, e = b + 0.5, way = S1[g.s]; if (g.t > e + 0.9) return null;
    if (g.t > b) { const w = Math.min(0.9, (g.t - b) * 5), up = 0.06 * Math.min(1, Math.max(0, g.t - b - 0.3) * 6) * g.k; for (let s = 0; s < 2; s++) this.hand(s, this.chest(0.3, S1[s] * 0.5, -0.02 + 1.6 * up), w); }
    if (g.t < a) u.bend = Math.max(u.bend, 0.15);
    return { see: g.t < a ? this.thing(g) : g.t < b ? this.side(1.1 * way) : g.t < e ? this.side(-1.1 * way) : g.src || this.side(0), doing: g.t < a ? 'looks at it' : 'asks who did that' };
  }

  /** a glance, nothing, then it sinks in */
  double(g, u) {
    const a = 0.3 + 0.15 * g.a, b = a + 0.35 + 0.35 * g.b; if (g.t > b + 1) return null; if (g.t < a) return { see: this.thing(g), doing: 'glances at it' }; if (g.t < b) return { see: this.side(-0.25 * S1[g.s]), doing: 'thinks nothing of it' };
    if (!g.done) { g.done = true; this.scare = 0.75 + 0.4 * g.k; this.up = true; } u.vx -= 0.6 * g.k * (g.t < b + 0.4 ? 1 : 0); return { see: this.thing(g), doing: 'does a double take' };
  }

  /** stays behind his arms a while after it is over, then peeps past one of them, and sometimes thinks better of it */
  peek(g, u) {
    const hold = 0.35 + 0.7 * g.a * g.k, out = hold + 0.75 + 0.3 * g.b, again = g.b < 0.45 && g.k > 0.6 ? 0.7 : 0; if (g.t > out + again + (again ? 0.6 : 0)) return null;
    const hid = g.t < hold || (again && g.t > out && g.t < out + again), shake = 0.012 * g.k * Math.sin(38 * g.t), w = S1[g.s];
    for (let s = 0; s < 2; s++) this.hand(s, !hid && s === g.s ? this.chest(0.25, S1[s] * 0.2, 0.02) : this.head(0.17, S1[s] * 0.05, 0.13 + shake)); u.crouch = Math.max(u.crouch, (hid ? 0.16 : 0.08) * g.k); u.bend = Math.max(u.bend, (hid ? 0.4 : 0.12) * g.k);
    if (!hid) this.motors.ask('twist', 1, -0.28 * w * g.k, 0.8); return { see: hid ? this.head(0.6, 0, -0.5) : g.o ? this.thing(g) : g.src || this.side(0), doing: hid ? 'hides behind his arms' : 'peeks out' };
  }

  /** ow, ow, ow: the leg that got it comes up, again and again, and a hand goes for it */
  hop(g, u) {
    const beat = HOP.beat + 0.12 * g.a, n = 3 + Math.round(2 * g.b * g.k), at = g.t % beat, s = g.s, V = this.c.V, k = clamp(g.k, 0.6, 1.1); if (g.t > n * beat) return null;
    if (at < HOP.up * beat) { this.motors.ask('gag', HIP[s], HOP.hip * k, HOP.w); this.motors.ask('gag', KNEE[s], HOP.knee * k, HOP.w); }
    const b = 3 * this.A.partIds[this.A.parts.indexOf(s ? 'shin_R' : 'shin_L')], X = V.xpos; this.hand(s, [X[b] + 0.06 * this.c.f.c, X[b + 1] + 0.06 * this.c.f.s, X[b + 2] + 0.02], 0.9); this.hand(1 - s, this.chest(0.1, S1[1 - s] * 0.55, 0.1 + 0.12 * Math.sin(12 * g.t)), 0.7);
    u.bend = Math.max(u.bend, 0.2 * k); u.vy += HOP.over * S1[1 - s]; return { see: [X[b], X[b + 1], X[b + 2]], doing: 'hops about on one leg' };
  }

  /** hit from behind, low down: both hands go back there, and he scoots forwards */
  seat(g, u) {
    if (g.t > 0.9 + 0.7 * g.a * g.k) return null; const rub = 0.03 * Math.sin(13 * g.t); for (let s = 0; s < 2; s++) this.hand(s, this.hip(-0.15, S1[s] * 0.12, 0.02 + rub * S1[s]));
    if (g.t < 0.4) { u.vx += 0.75 * g.k; u.hurry = 2.2; } this.motors.ask('twist', 2, -0.22 * g.k, 0.7); return { see: g.t < 0.35 ? this.side(0) : this.side(1.15 * S1[g.s]), doing: 'holds his backside' };
  }

  /** nothing happened. Brushes his shoulder off */
  brush(g) { if (g.t > 0.8 + 0.4 * g.a) return null; const s = g.s; this.hand(s, this.chest(0.13, -S1[s] * 0.19, 0.2 + 0.075 * Math.sin(15 * g.t))); return { see: g.t < 0.6 ? this.chest(0.3, -S1[s] * 0.35, 0.1) : g.src || this.side(0), doing: 'brushes himself off' }; }

  /** shakes a fist at wherever that came from */
  fist(g, u) { if (g.t > 0.9 + 0.6 * g.a) return null; const k = Math.sin(15 * g.t); this.hand(g.s, this.head(0.3 + 0.08 * k, S1[g.s] * 0.3, 0.2 + 0.05 * k)); u.vx += g.t < 0.4 ? 0.2 : 0; return { see: g.t < 0.35 && g.o ? this.thing(g) : g.src || this.side(0), doing: 'shakes a fist' }; }

  /** that was close: the back of a hand across his forehead, and he sags */
  phew(g, u) { const e = 0.9 + 0.3 * g.a; if (g.t > e) return null; const x = clamp((g.t - 0.25) / 0.5, 0, 1); this.hand(g.s, this.head(0.17, S1[g.s] * (-0.1 + 0.26 * x), 0.2)); u.crouch = Math.max(u.crouch, 0.07 * x); u.bend = Math.max(u.bend, 0.18 * x); return { see: g.t < 0.3 ? this.thing(g) : this.side(0), doing: 'phew' }; }

  /** somebody else got it: hands on his head */
  ohno(g, u) { if (g.t > 0.9 + 0.8 * g.a * g.k) return null; for (let s = 0; s < 2; s++) this.hand(s, this.head(0.04, S1[s] * 0.15, 0.17)); u.crouch = Math.max(u.crouch, 0.04 * g.k); return { see: this.thing(g), doing: 'holds his head in horror' }; }
}
