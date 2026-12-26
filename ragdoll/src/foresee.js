// Seeing things coming. For everything that moves nearby he works out, from its present position
// and velocity alone, whether and when it will reach him, how high, from which side, and how much
// of a shove it carries. He only knows about it once he has seen it for as long as his reflexes
// take, he sees worse out of the corner of his eye and not at all behind him (though he may hear
// it late), and his estimate is off by as much as he is clumsy.
import { place, speedOf, extent } from './things.js';
import { gauss } from './balance.js';

export const SIGHT = { ahead: 1.7, view: 1.75, sharp: 0.9, hear: 0.35, min: 0.7 };   // seconds ahead; half field of view and its sharp part (rad); chance to hear one coming from behind; slowest thing worth a look (m/s)

export class Foresight {
  constructor(A, who) { this.A = A; this.who = who; this.known = new Map(); }

  update(V, f, things, held, time, dt) {
    const H = 3 * this.A.head, Q = 9 * this.A.head, X = V.xpos, head = [X[H], X[H + 1], X[H + 2] + 0.15], eye = [V.xmat[Q], V.xmat[Q + 3], V.xmat[Q + 6]], out = [];
    const me = [f.c * f.comv[0] - f.s * f.comv[1], f.s * f.comv[0] + f.c * f.comv[1]], tall = head[2] - f.gnd;
    for (const o of things) {
      if (o === held || o.still || (o.shot && !o.live)) continue; const v = speedOf(V, o), { p } = place(V, o), vx = v[0] - me[0], vy = v[1] - me[1], sp = Math.hypot(vx, vy), size = extent(V, o, sp > 0.1 ? [-vy / sp, vx / sp, 0] : [1, 0, 0]), deep = extent(V, o, sp > 0.1 ? [vx / sp, vy / sp, 0] : [1, 0, 0]), half = extent(V, o, [0, 0, 1]);
      const rx = p[0] - f.com[0], ry = p[1] - f.com[1], dist = Math.hypot(rx, ry); let t = null;
      const drop = !o.driven && v[2] < -1 && dist < size + 0.35 && p[2] > head[2];                        // straight down on his head
      if (!drop && (Math.hypot(v[0], v[1]) < SIGHT.min || sp < SIGHT.min || dist > 14)) continue;
      const tca = drop ? 0 : -(rx * vx + ry * vy) / (sp * sp), miss = drop ? 0 : Math.hypot(rx + vx * tca, ry + vy * tca); if (tca < -0.05 && !drop) { continue; }
      let eta = drop ? (Math.sqrt(v[2] * v[2] + 19.62 * Math.max(0, p[2] - half - head[2])) + v[2]) / 9.81 : Math.max(0, tca - (deep + 0.14) / sp); if (eta > SIGHT.ahead || miss > size + 0.75) continue;
      let z = p[2]; if (!o.driven && p[2] - half > f.gnd + 0.06) z = Math.max(f.gnd + half, p[2] + v[2] * eta - 4.905 * eta * eta); if (o.driven || half > 0.45) z = Math.min(z + half, Math.max(z - half, f.gnd + 1.05));
      const u = drop ? [0, 0] : [-vx / sp, -vy / sp], from = drop ? 0 : Math.atan2(-f.s * u[0] + f.c * u[1], f.c * u[0] + f.s * u[1]);                 // 0 from the front, + from his left
      const speed = Math.hypot(...v), low = f.gnd + 0.52 * tall;                              // below this it takes his legs
      t = { o, eta, miss, over: drop ? 0 : z + (o.driven ? 0 : Math.min(0, v[2] - 9.81 * eta) * 0.09) - 0.7 * half - (head[2] - 0.34), u, from, z, drop, part: drop || (o.driven ? z > head[2] - 0.2 : z + 0.5 * half > head[2] - 0.14) ? 'head' : z > low ? 'body' : 'legs', speed, mass: o.mass, size, shove: (o.mass * speed) / 70, side: Math.sign(rx * -u[1] + ry * u[0]) || 1, p: [p[0], p[1], p[2]], v };
      // seen? for how long?
      const id = o.name + (o.thrownAt ?? ''), q = [p[0] - head[0], p[1] - head[1], p[2] - head[2]], l = Math.hypot(...q) || 1, ang = Math.acos(Math.max(-1, Math.min(1, (q[0] * eye[0] + q[1] * eye[1] + q[2] * eye[2]) / l)));
      let k = this.known.get(id); if (!k) { const w = this.who; k = { seen: 0, need: w.delay * (0.75 + 0.5 * Math.random()), hears: Math.random() < SIGHT.hear + 0.3 * w.fear, err: [gauss() * w.miss, gauss() * w.miss, gauss() * w.miss], late: gauss() * w.timing * 0.4, at: time }; this.known.set(id, k); }
      if (ang < SIGHT.view) k.seen += dt * (ang < SIGHT.sharp ? 1 : 0.65); else if (k.hears && eta < 0.55) k.seen += dt * 0.8; k.at = time;
      t.seen = k.seen >= k.need; t.know = k; t.id = id; t.ang = ang; out.push(t);
    }
    for (const [id, k] of this.known) if (time - k.at > 1.5) this.known.delete(id);
    return (this.threats = out.sort((a, b) => a.eta - b.eta));
  }
}
