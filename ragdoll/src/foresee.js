// Seeing things coming. For everything his eyes are following (eyes.js) he works out, from where it
// is and how fast it goes as far as he can tell, whether and when it will reach him, how high, from
// which side, and how much of a shove it carries. How heavy it is he can only guess from its size.
// It takes his reflexes a while to act on what he sees, and his hands are off by as much as he is
// clumsy. What comes from behind he does not see at all. If it makes a noise he may
// hear it (ears.js), late and roughly.
import { gauss } from './balance.js';

export const SIGHT = { ahead: 1.7, hear: 0.35, near: 0.8, min: 0.7, nerves: 0.1, edge: 0.8, other: 0.35, swing: 0.06 };   // seconds ahead; chance to hear one coming, and how late (s before it lands); slowest thing worth a look (m/s); part of his reaction time that is spent looking (s); how much slower it sinks in from the corner of his eye, and while he is busy watching something else; how much longer to make out that something swings round (s)

/** he knows a car or a pole when he sees one; boxes and balls he judges by size, as if they were all packed the same */
const weigh = (o, s) => (o.driven ? o.mass : Math.min(80, 3 * (s / (o.kind === 'ball' ? 0.12 : 0.15)) ** 3));

export class Foresight {
  constructor(A, who) { this.A = A; this.who = who; this.known = new Map(); this.threats = []; }

  update(V, f, eyes, ears, held, time, dt) {
    const H = 3 * this.A.head, X = V.xpos, head = [X[H], X[H + 1], X[H + 2] + 0.15], me = [f.c * f.comv[0] - f.s * f.comv[1], f.s * f.comv[0] + f.c * f.comv[1]], out = [], had = new Set();
    for (const T of eyes.tracks.values()) {
      const o = T.o, age = eyes.time - T.last; if (!o || o.hat || o === held || age > 0.6 || T.looks < 3) continue; const s = Math.min(0.6, age), v = [T.v[0], T.v[1], T.v[2] - (T.air ? 9.81 * s : 0)], sure = o.arm ? Math.hypot(v[0], v[1]) > 1.5 * T.vs : o.driven ? Math.hypot(v[0] - me[0], v[1] - me[1]) > 1.5 * T.vs : eyes.time - T.left < 0.5 && (T.air || Math.hypot(v[0], v[1]) > 1.5 * T.vs); if (!sure) continue;
      const t = this.reckon(f, head, me, o, eyes.now(T), v, T.wide, T.high, o.driven ? 0 : 1.2 * T.s, weigh(o, T.s)); if (!t) continue; had.add(o); T.aimed = eyes.time;
      const k = this.notice(T.key, time, o.arm ? SIGHT.swing : 0); if (age < 0.05) k.seen += dt * (eyes.on && eyes.on !== T && eyes.on.moving ? SIGHT.other : eyes.time - T.fine < 0.05 ? 1 : SIGHT.edge); t.seen = k.seen >= k.need; t.know = k; t.id = T.key; out.push(t);
    }
    if (ears) for (const [o, n] of ears.heard) {                 // ears: which way, about how far, and that it is coming. Not what it is
      if (o.A || had.has(o) || o === held || time - n.t > 0.1 || !n.v) continue; const rx = n.at[0] - f.com[0], ry = n.at[1] - f.com[1], l = Math.hypot(rx, ry) || 1; if (-(n.v[0] * rx + n.v[1] * ry) / l < 1 + 0.7 * Math.hypot(me[0], me[1])) continue;          // it has to come at him, not he at it
      const motor = n.kind === 'motor', t = this.reckon(f, head, me, o, n.at, n.v, 0.2, 0.2, 0.2, motor ? (n.loud * l > 12 ? 1000 : 30) : 4); if (!t || t.eta > SIGHT.near) continue;                 // a roaring engine is something big, that much he can tell
      const k = this.notice(o.name + (o.thrownAt ?? ''), time); if (n.chance > SIGHT.hear + 0.3 * this.who.fear + 0.12 * n.loud) continue; k.seen += dt * 0.8; t.seen = k.seen >= k.need; t.heard = true; t.know = k; t.id = o.name + (o.thrownAt ?? ''); out.push(t);
    }
    for (const [id, k] of this.known) { if (k.at < time) k.seen = Math.max(0, k.seen - 2 * dt); if (time - k.at > 1.5) this.known.delete(id); }      // it was nothing after all: flickers must not add up to a fright
    return (this.threats = out.sort((a, b) => a.eta - b.eta));
  }

  /** what he makes of it, once per thing: how long it takes to sink in, how badly he aims */
  notice(id, time, more = 0) {
    let k = this.known.get(id); if (!k) { const w = this.who; k = { seen: 0, need: more + Math.max(0.04, w.delay * (0.75 + 0.5 * Math.random()) - SIGHT.nerves), err: [gauss() * w.miss, gauss() * w.miss, gauss() * w.miss], late: gauss() * w.timing * 0.4, at: time }; this.known.set(id, k); } k.at = time; return k;
  }

  /** will it hit him? p, v, size (half width), half (half height), deep (centre to front): as he sees them */
  reckon(f, head, me, o, p, v, size, half, deep, mass) {
    const vx = v[0] - me[0], vy = v[1] - me[1], sp = Math.hypot(vx, vy), rx = p[0] - f.com[0], ry = p[1] - f.com[1], dist = Math.hypot(rx, ry), tall = head[2] - f.gnd;
    const drop = !o.driven && v[2] < -1 && dist < size + 0.35 && p[2] > head[2];                          // straight down on his head
    if (!drop && (Math.hypot(v[0], v[1]) < SIGHT.min || sp < SIGHT.min || dist > 14)) return null;
    const tca = drop ? 0 : -(rx * vx + ry * vy) / (sp * sp), miss = drop ? 0 : Math.hypot(rx + vx * tca, ry + vy * tca); if (tca < -0.05 && !drop) return null;
    const eta = drop ? (Math.sqrt(v[2] * v[2] + 19.62 * Math.max(0, p[2] - half - head[2])) + v[2]) / 9.81 : Math.max(0, tca - (deep + 0.14) / sp); if (eta > SIGHT.ahead || miss > size + 0.75) return null;
    let z = p[2]; if (!o.driven && p[2] - half > f.gnd + 0.06) z = Math.max(f.gnd + half, p[2] + v[2] * eta - 4.905 * eta * eta); if (o.driven || half > 0.45) z = Math.min(z + half, Math.max(z - half, f.gnd + 1.05));
    const u = drop ? [0, 0] : [-vx / sp, -vy / sp], from = drop ? 0 : Math.atan2(-f.s * u[0] + f.c * u[1], f.c * u[0] + f.s * u[1]);                   // 0 from the front, + from his left
    const speed = Math.hypot(...v), low = f.gnd + 0.52 * tall;                                // below this it takes his legs
    return { o, eta, miss, over: drop ? 0 : z + (o.driven ? 0 : Math.min(0, v[2] - 9.81 * eta) * 0.09) - 0.7 * half - (head[2] - 0.34), u, from, z, drop, part: drop || (o.driven ? z > head[2] - 0.2 : z + 0.5 * half > head[2] - 0.14) ? 'head' : z > low ? 'body' : 'legs', speed, mass, size, shove: (mass * speed) / 70, side: Math.sign(rx * -u[1] + ry * u[0]) || 1, p: [p[0], p[1], p[2]], v };
  }
}
