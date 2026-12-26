// His eyes. Two of them, in his head, going wherever his head goes. Fifty times a second one of
// them sends out some 300 lines of sight, packed close together where he is looking and further
// and further apart towards the edges, and all he gets back is what each line landed on and how
// far away that was. A wall, someone else or his own raised arm is in the way like it is for
// anybody, and with his eyes shut there is nothing.
//
// Out of those hits he works out where things are, how big they look and, by watching them for a
// few looks, how fast they go (a small Kalman filter per thing). Distances are blurred the way
// two eyes 6.5 cm apart blur them: good up close, poor far away, worse when only one eye has it.
// The rest of him never asks the simulation where a thing is, only these tracks.
import { gauss } from './balance.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), D = Math.PI / 180;

export const EYES = {
  fine: 1.5,          // spacing of the lines of sight where he looks (degrees)
  coarse: 0.25,       // how fast that spacing grows towards the edge (per degree)
  side: 95, up: 50, down: 68, nose: 58,   // how far he sees to the sides, up, down, and past his nose with the far eye (degrees)
  turn: [0.7, 0.5],   // how far the eyes turn in his head, sideways and up or down (rad)
  speed: 11,          // how fast they turn (rad/s)
  depth: 0.0004,      // how finely two eyes tell distance (rad)
  keep: 4,            // how long he remembers a loose thing he no longer sees (s)
  blink: [2.5, 6], shut: 0.12,   // seconds between blinks, and how long one takes
};
const SKY = -1, FLOOR = 0, WALL = 1, THING = 2, PERSON = 3, SELF = 4, OUT = -2;

/** lines of sight as rings round where he looks: [angle from the middle, round the ring, spacing there] */
function lattice() {
  const out = [[0, 0, EYES.fine * D]]; let e = 0;
  for (let k = 0; ; k++) { const gap = Math.max(EYES.fine, EYES.coarse * e); e += gap; if (e > EYES.side + 4) return out; const n = Math.max(4, Math.round((2 * Math.PI * Math.sin(e * D)) / (gap * D))); for (let i = 0; i < n; i++) out.push([e * D, ((i + 0.5 * (k % 2)) / n) * 2 * Math.PI, gap * D]); }
}

/** the ground as he knows it: he has to have looked at a spot, or stood there, to know how high it is */
class Seen {
  constructor(ground) { this.ground = ground; this.res = 0.5; this.n = Math.ceil((ground.n * ground.res) / this.res) + 2; this.cells = new Uint8Array(this.n * this.n); this.level = 0; }
  cell(x, y) { const i = Math.floor(x / this.res + this.n / 2), j = Math.floor(y / this.res + this.n / 2); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : i * this.n + j; }
  mark(x, y) { const c = this.cell(x, y); if (c >= 0) this.cells[c] = 1; }
  at(x, y) { const c = this.cell(x, y); return c >= 0 && !this.cells[c] ? this.level : this.ground.at(x, y, this.eyes); }     // never looked there: as flat as where he stands
}

export class Eyes {
  constructor({ mj, m, d, level, ground }, A, who, { blind = false } = {}) {
    Object.assign(this, { mj, m, d, A, who, blind }); this.lattice = lattice(); const N = (this.N = this.lattice.length);
    this.rays = Array.from({ length: 2 * N }, () => ({ yaw: 0, pitch: 0 })); this.label = new Int16Array(2 * N).fill(OUT); this.dist = new Float32Array(2 * N); this.gaze = { yaw: 0, pitch: 0 }; this.closed = blind;
    this.vec = new Array(3 * N).fill(0); this.which = new Int32Array(N); this.gid = new mj.IntBuffer(N); this.far = new mj.DoubleBuffer(N);
    this.things = new Map(); for (const o of level.loose.concat(level.movers || [], level.hats || [])) this.things.set(o.id, o);
    this.own = m.body_rootid[A.pelvis]; this.people = new Map(); this.solid = new Set(); this.known = new Seen(ground); this.known.eyes = this; this.clear();
  }

  clear() {
    this.tracks = new Map(); this.time = 0; this.eye = 0; this.at = null; this.until = 0; this.why = ''; this.next = 1 + 3 * Math.random(); this.shutTill = 0; this.gaze.yaw = this.gaze.pitch = 0; this.solid.clear(); this.known.cells.fill(0); this.label.fill(OUT); this.start = true; this.turnHead = null;
  }

  /** has he seen this loose thing lately? */
  sees(o, within = EYES.keep) { for (const t of this.tracks.values()) if (t.o === o && this.time - t.last < within) return true; return false; }
  /** has he ever seen this fixed thing? By its number in level.fixed */
  knows(i) { return this.solid.has(i); }
  /** everything he has seen lately, for the reflexes */
  sights() { const out = []; for (const t of this.tracks.values()) if (t.looks > 1) out.push({ o: t.o, p: t.p, v: t.v, age: this.time - t.last, moving: t.moving, person: t.person }); return out; }

  update(V, f, dt) {
    this.time += dt; const H = this.A.head, h = [V.xpos[3 * H], V.xpos[3 * H + 1], V.xpos[3 * H + 2]], R = V.xmat.subarray(9 * H, 9 * H + 9);
    this.known.level = f.gnd; for (const s of f.sole) for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) this.known.mark(s[0] + a, s[1] + b);                                             // his feet know the ground they stand on
    for (const [k, t] of this.tracks) if (this.time - t.last > EYES.keep) this.tracks.delete(k);
    if (this.time > this.next) { this.shutTill = this.time + EYES.shut; this.next = this.time + EYES.blink[0] + (EYES.blink[1] - EYES.blink[0]) * Math.random(); }
    this.closed = this.blind || this.time < this.shutTill; if (this.closed) { this.label.fill(OUT); return; }
    this.aim(V, f, h, R, dt); if (this.start) { this.start = false; for (let k = 0; k < 6; k++) this.look(V, f, h, R); } this.look(V, f, h, R);
  }

  /** shut his eyes for a moment, as he does just before something hits */
  squeeze(secs) { this.shutTill = Math.max(this.shutTill, this.time + secs); }

  /** one look with one eye */
  look(V, f, h, R) {
    const { m, d, N, lattice: Z, vec, which, rays, label, dist } = this, e = (this.eye ^= 1), side = e ? -1 : 1, off = e * N, g = m.geom_bodyid;
    const eye = [0, 1, 2].map((k) => h[k] + 0.085 * R[3 * k] + 0.0325 * side * R[3 * k + 1] + 0.17 * R[3 * k + 2]);
    const cy = Math.cos(this.gaze.yaw), sy = Math.sin(this.gaze.yaw), cp = Math.cos(this.gaze.pitch), sp = Math.sin(this.gaze.pitch), F = [cp * cy, cp * sy, sp], L = [-sy, cy, 0], U = [-sp * cy, -sp * sy, cp], spin = 6.283 * Math.random(); let n = 0;
    for (let i = 0; i < N; i++) {                              // the pattern turns a little every look, so nothing hides between the lines for long
      const [ec, a, gap] = Z[i], c = Math.cos(ec), s = Math.sin(ec), b = a + spin, u = s * Math.cos(b), w = s * Math.sin(b), x = c * F[0] + u * L[0] + w * U[0], y = c * F[1] + u * L[1] + w * U[1], z = c * F[2] + w * U[2];
      const yaw = Math.atan2(y, x), pitch = Math.asin(clamp(z, -1, 1)), q = rays[off + i]; q.yaw = yaw; q.pitch = pitch; label[off + i] = OUT;
      if (yaw * side > EYES.side * D || yaw * side < -EYES.nose * D || pitch > EYES.up * D || pitch < -EYES.down * D) continue;
      vec[3 * n] = R[0] * x + R[1] * y + R[2] * z; vec[3 * n + 1] = R[3] * x + R[4] * y + R[5] * z; vec[3 * n + 2] = R[6] * x + R[7] * y + R[8] * z; which[n++] = i;
    }
    for (let j = 3 * n; j < 3 * N; j += 3) { vec[j] = vec[j + 1] = 0; vec[j + 2] = 1; }       // the engine wants the same number every time
    this.mj.mj_multiRay(m, d, eye, vec, null, 1, this.A.head, this.gid, this.far, null, N, 25); const G = this.gid.GetView(), T = this.far.GetView(), found = new Map();
    for (let j = 0; j < n; j++) {
      const i = off + which[j], l = T[j], id = G[j]; dist[i] = l; if (id < 0 || l < 0) { label[i] = SKY; continue; }
      const b = g[id], x = eye[0] + l * vec[3 * j], y = eye[1] + l * vec[3 * j + 1];
      if (b === 0) { label[i] = id === 0 ? FLOOR : WALL; if (id > 0) this.solid.add(id - 1); if (l < 9) this.known.mark(x, y); continue; }
      const o = this.things.get(b), root = m.body_rootid[b]; if (root === this.own || o?.worn) { label[i] = SELF; continue; }
      if (!o && !this.people.has(root)) { if (this.other(root) < 0) { label[i] = WALL; continue; } }
      label[i] = o ? (o.still ? FLOOR : THING) : PERSON; if (o?.still) continue; const key = o ? o.name + (o.thrownAt ?? '') : 'p' + root; let q = found.get(key); if (!q) found.set(key, (q = { o, root, near: 1e9, hits: [] })); q.hits.push(j); if (l < q.near) q.near = l;
    }
    for (const [key, q] of found) this.watch(key, q, eye, e, T, which, V, f);
  }

  /** is this body part of somebody else? */
  other(root) { let k = this.people.get(root); if (k === undefined) { const n = this.mj.mj_id2name(this.m, this.mj.mjtObj.mjOBJ_BODY.value, root) || ''; k = /(^|_)pelvis$/.test(n) ? root : -1; if (k >= 0) this.people.set(root, k); } return k; }

  /** what those hits on one thing say about it, and what that makes of what he already knew */
  watch(key, q, eye, e, T, which, V, f) {
    const vec = this.vec, Z = this.lattice, near = q.hits.filter((j) => T[j] < q.near + 0.45), n = near.length, m = [0, 0, 0]; for (const j of near) for (let k = 0; k < 3; k++) m[k] += vec[3 * j + k]; const ml = Math.hypot(...m); for (let k = 0; k < 3; k++) m[k] /= ml;
    const hl = Math.hypot(m[0], m[1]) || 1e-6, A = [-m[1] / hl, m[0] / hl, 0], B = [-m[2] * A[1], m[2] * A[0], hl]; let a0 = 9, a1 = -9, b0 = 9, b1 = -9, l = 0, gap = 0;      // A across, B up, as he sees it
    for (const j of near) { const x = vec[3 * j], y = vec[3 * j + 1], z = vec[3 * j + 2], a = x * A[0] + y * A[1], b = x * B[0] + y * B[1] + z * B[2]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); l += T[j]; gap += Z[which[j]][2]; }
    l /= n; gap /= n; const wide = l * ((a1 - a0) / 2 + 0.4 * gap), high = l * ((b1 - b0) / 2 + 0.4 * gap), am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
    let t = this.tracks.get(key); if (!t) { t = { key, o: q.o, person: q.o ? null : q.root, p: null, v: [0, 0, 0], P: null, wide, high, sure: 0, looks: 0, first: this.time, last: -1, eyes: [-1, -1], fine: 0, moving: false }; this.tracks.set(key, t); }
    t.eyes[e] = this.time; const both = this.time - t.eyes[e ^ 1] < 0.07, sd = Math.max(0.006 * l, (EYES.depth * l * l) / 0.065) * (both ? 1 : 3) + 0.004, sa = l * (gap / Math.sqrt(12 * n) + 0.0015);
    const w = Math.min(1, n / (n + t.sure)) || 1; t.wide += (wide - t.wide) * w; t.high += (high - t.high) * w; t.sure = Math.min(120, 0.97 * t.sure + n);                              // the closer he looks, the surer he is of its size
    const deep = q.o?.driven || t.person ? 0 : 0.85 * Math.min(t.wide, t.high), r = l + deep + sd * gauss(), z = [0, 1, 2].map((k) => eye[k] + r * (m[k] + am * A[k] + bm * B[k])), S = [0, 1, 2].map((k) => sd * sd * m[k] * m[k] + sa * sa * (1 - m[k] * m[k]) + 1e-5);
    const loose = q.o && !q.o.driven, air = (t.air = !!loose && z[2] - t.high > this.known.ground.at(z[0], z[1]) + 0.07);
    if (!t.p) { t.p = z; t.P = S.map((s) => [s, 0, loose ? 40 : 9]); }
    else {
      const dt = Math.max(1e-3, this.time - t.last), Q = loose ? (air ? 4 : 30) : 16; let odd = false;
      for (let k = 0; k < 3; k++) { const G = k === 2 && air ? -9.81 : 0, P = t.P[k]; t.p[k] += t.v[k] * dt + 0.5 * G * dt * dt; t.v[k] += G * dt; P[0] += 2 * dt * P[1] + dt * dt * P[2] + (Q * dt * dt * dt) / 3; P[1] += dt * P[2] + (Q * dt * dt) / 2; P[2] += Q * dt; if ((z[k] - t.p[k]) ** 2 > 16 * (P[0] + S[k]) + 0.002) odd = true; }
      for (let k = 0; k < 3; k++) { const P = t.P[k]; if (odd) { P[2] += 20; P[0] += 0.02; } const s = P[0] + S[k], K0 = P[0] / s, K1 = P[1] / s, y = z[k] - t.p[k]; t.p[k] += K0 * y; t.v[k] += K1 * y; P[2] -= K1 * P[1]; P[1] *= 1 - K0; P[0] *= 1 - K0; }      // it bounced, or someone hit it: start its speed afresh
    }
    if (loose && !air && Math.abs(t.v[2]) < 1) t.v[2] = 0;
    t.vs = Math.sqrt(Math.max(t.P[0][2], t.P[1][2])); const v = Math.hypot(...t.v); t.moving = v > 0.6 && v > 1.6 * t.vs; t.last = this.time; t.looks++; t.near = l; t.fine = gap < 3 * D ? this.time : t.fine;
  }

  /** where a tracked thing should be by now, seen or not */
  now(t) { const s = Math.min(0.8, this.time - t.last); return [0, 1, 2].map((k) => t.p[k] + t.v[k] * s - (k === 2 && t.air ? 4.905 * s * s : 0)); }

  /** what is worth looking at, and turn the eyes there: `ask` is what the reflexes want to see */
  aim(V, f, h, R, dt) {
    const T = this.time; let best = null, bs = 0;
    for (const t of this.tracks.values()) {
      if (T - t.last > 0.8) continue; const p = this.now(t), r = [p[0] - h[0], p[1] - h[1]], l = Math.hypot(...r) || 1, toward = -(t.v[0] * r[0] + t.v[1] * r[1]) / l; let s = 0;
      if (t.moving) s = 2 + clamp(toward, -1, 8) * 0.4 + 2 / (0.5 + l); else if (t.looks < 7) s = 1.2 + 1 / (1 + l); if (t === this.on && s) s += 0.5; if (s > bs) { bs = s; best = t; }          // new, moving, coming his way
    }
    const ask = this.ask; let to = null, hard = 0; this.on = null; if (ask && (!best || bs < 3.6)) { to = ask.at; hard = 1; this.why = ask.why || 'asked'; } else if (best) { to = this.now(best); hard = best.moving ? clamp(bs / 4, 0.3, 1) : 0; this.on = best; this.why = best.person ? 'someone' : best.o.name; }
    if (!to) {                                                 // nothing going on: look about, mostly ahead and at the ground he is about to walk on
      if (T > this.until || !this.at) { const v = Math.hypot(f.comv[0], f.comv[1]), go = v > 0.5, a = go ? Math.atan2(f.comv[1], f.comv[0]) + 0.25 * gauss() : 0.45 * gauss() * (Math.random() < 0.5 ? 0.3 : 1), l = go ? 2 + v + Math.random() * 1.5 : 3 + 3 * Math.random(), down = Math.random() < (go ? 0.7 : 0.3); this.at = [a, l, down]; this.until = T + (go ? 0.3 + 0.5 * Math.random() : 0.6 + 1.6 * Math.random()); }
      const [a, l, down] = this.at, b = f.yaw + a; to = [h[0] + l * Math.cos(b), h[1] + l * Math.sin(b), down ? f.gnd : h[2] + 0.1]; this.why = '';
    }
    const r = [to[0] - h[0] - 0.085 * R[0], to[1] - h[1] - 0.085 * R[3], to[2] - h[2] - 0.17], x = R[0] * r[0] + R[3] * r[1] + R[6] * r[2], y = R[1] * r[0] + R[4] * r[1] + R[7] * r[2], z = R[2] * r[0] + R[5] * r[1] + R[8] * r[2], yaw = Math.atan2(y, x), pitch = Math.atan2(z, Math.hypot(x, y));
    const s = EYES.speed * dt; this.gaze.yaw += clamp(clamp(yaw, -EYES.turn[0], EYES.turn[0]) - this.gaze.yaw, -s, s); this.gaze.pitch += clamp(clamp(pitch, -EYES.turn[1], EYES.turn[1]) - this.gaze.pitch, -s, s);
    this.turnHead = hard && (Math.abs(yaw) > 0.12 || Math.abs(pitch) > 0.15) ? { at: to, much: hard } : Math.abs(yaw) > 0.9 * EYES.turn[0] ? { at: to, much: 0.6 } : null;                                                     // the head comes after the eyes
  }
}
