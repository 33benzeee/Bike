// His eyes. Two of them, in his head, going wherever his head goes. Up to fifty times a second one of
// them sends out some 400 lines of sight, packed close together where he is looking and further
// apart towards the edges, and all he gets back is what each line landed on and how far away that
// was. A wall, someone else or his own raised arm is in the way like it is for anybody, and with his
// eyes shut there is nothing.
//
// Out of those hits he works out where things are, how much of his view they fill (so how big they
// must be) and, by watching them for a few looks, how fast they go (a small Kalman filter per thing).
// Distances are blurred the way two eyes 6.5 cm apart blur them: good up close, poor far away, worse
// when only one eye has it. The rest of him knows a thing by these tracks, by
// his ears (ears.js) and by touch. What is still true to the millimetre: the thing he has already
// decided to grab (hands.js), how high the ground or a moving deck is where he has once looked, and the place of walls
// and rails he has seen, which do not move.
import { gauss } from './balance.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), D = Math.PI / 180, TAU = 2 * Math.PI;

export const EYES = {
  fine: 1.5,          // spacing of the lines of sight where he looks (degrees)
  coarse: 0.24, edge: 7,    // how fast that spacing grows away from there (per degree), and where it stops growing (degrees): enough to catch something stirring in the corner of his eye
  crowd: 1.2,         // the same, wider by this much when there are more than two people to see for
  side: 95, up: 45, down: 68, nose: 58,   // how far he sees to the sides, up, down, and past his nose with the far eye (degrees)
  turn: [0.7, 0.5],   // how far the eyes turn in his head, sideways and up or down (rad)
  speed: 11,          // how fast they turn (rad/s)
  depth: 0.00015,     // how finely two eyes tell distance (rad): 6 cm off at 5 m
  tiny: 1.5,          // somebody else's fingers are too small to make out from here on (m)
  budge: [0.09, 0.3],  // a thing has moved once it is this far from where it was (m, and per m of its size)
  keep: 4,            // how long he remembers a loose thing he no longer sees (s)
  blink: [2.5, 6], shut: 0.12,   // seconds between blinks, and how long one takes
  flinch: [0.03, 0.16],   // shuts his eyes this long before it hits (s): not scared at all .. very scared
  twice: 0.35,        // chance of a double take at something odd
  dizzy: 9, spin: 7,  // a harder knock on the head than this (Ns) sends his eyes wandering; how fast they go round (rad/s)
};
const SKY = -1, FLOOR = 0, WALL = 1, THING = 2, PERSON = 3, SELF = 4, OUT = -2;

/** lines of sight as rings round where he looks. Per line: cos and sin of its angle from the middle, cos and sin round the ring, spacing there (rad), how much of his view it stands for (sr) */
function lattice(wider) {
  const rings = [0]; for (let e = 0; ;) { e += wider * clamp(EYES.coarse * e, EYES.fine, EYES.edge); if (e > EYES.side + 30) break; rings.push(e); }
  const out = []; rings.forEach((e, k) => {
    const gap = wider * clamp(EYES.coarse * e, EYES.fine, EYES.edge) * D, a = e * D, n = k ? Math.max(4, Math.round((TAU * Math.sin(a)) / gap)) : 1, lo = k ? 0.5 * (rings[k - 1] + e) * D : 0, hi = 0.5 * (e + (rings[k + 1] ?? e + gap / D)) * D, each = (TAU * (Math.cos(lo) - Math.cos(hi))) / n;
    for (let i = 0; i < n; i++) { const b = ((i + 0.5 * (k % 2)) / n) * TAU; out.push(Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), gap, each); }
  });
  return new Float64Array(out);
}

const SEEN = [1, 1, 1, 1, 1, 0];                               // which groups of shapes the lines of sight can land on: not number 5
/** the finger bones of everybody else in the world (the only shapes with contype 2), person by person */
function fingersOf(m, own) {
  const by = new Map(), T = m.geom_contype, B = m.geom_bodyid, R = m.body_rootid; for (let g = 0; g < T.length; g++) { const root = R[B[g]]; if (T[g] === 2 && root !== own) { if (!by.has(root)) by.set(root, []); by.get(root).push(g); } } return [...by].map(([root, geoms]) => ({ root, geoms }));
}

/** the ground as he knows it: he has to have looked at a spot, or stood there, to know how high it is */
class Seen {
  constructor(ground) { this.ground = ground; this.res = 0.25; this.n = Math.ceil((ground.n * ground.res) / this.res) + 2; this.cells = new Uint8Array(this.n * this.n); this.level = 0; }
  cell(x, y) { const i = Math.floor(x / this.res + this.n / 2), j = Math.floor(y / this.res + this.n / 2); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : i * this.n + j; }
  mark(x, y) { const c = this.cell(x, y); if (c >= 0) this.cells[c] = 1; }
  /** never looked there: as flat as where he stands, unless he has seen the ground on most sides of it */
  at(x, y) { const c = this.cell(x, y), C = this.cells, n = this.n; return c >= 0 && !C[c] && !(C[c - 1] + C[c + 1] + C[c - n] + C[c + n] > 1) ? this.level : this.ground.at(x, y, this.eyes); }
}

export class Eyes {
  constructor({ mj, m, d, level, ground, people = 1 }, A, who, { blind = false } = {}) {
    Object.assign(this, { mj, m, d, A, who, blind }); this.lattice = lattice(people > 2 ? EYES.crowd : 1); const N = (this.N = this.lattice.length / 6), dir = (this.dir = new Float64Array(6 * N));
    // the last look of the left eye, then of the right one, for drawing
    this.rays = Array.from({ length: 2 * N }, (_, i) => ({ get yaw() { return Math.atan2(dir[3 * i + 1], dir[3 * i]); }, get pitch() { return Math.asin(clamp(dir[3 * i + 2], -1, 1)); } })); this.label = new Int16Array(2 * N).fill(OUT); this.dist = new Float32Array(2 * N); this.gaze = { yaw: 0, pitch: 0 }; this.closed = blind;
    this.vec = new Float64Array(3 * N + 96); this.which = new Int32Array(N); this.pools = new Map();
    this.things = new Map(); for (const o of level.loose.concat(level.movers || [], level.hats || [])) this.things.set(o.id, o);
    this.own = m.body_rootid[A.pelvis]; this.fingers = fingersOf(m, this.own); this.people = new Map(); this.solid = new Set(); this.known = new Seen(ground); this.known.eyes = this; this.clear();
  }

  clear() {
    this.tracks = new Map(); this.time = 0; this.tick = 0; this.eye = 0; this.at = null; this.until = 0; this.why = ''; this.on = null; this.next = 1 + 3 * Math.random(); this.shutTill = 0; this.dizzy = 0; this.take = null; this.took = -9; this.news = []; this.busyTill = 0;
    this.gaze.yaw = this.gaze.pitch = 0; this.solid.clear(); this.known.cells.fill(0); this.label.fill(OUT); this.start = true; this.turnHead = null; this.was = null; this.sway = [0, 0];
  }

  /** where he believes this loose thing is, if he has seen it lately. It may have moved since */
  where(o, within = EYES.keep) { for (const t of this.tracks.values()) if (t.o === o && t.p && this.time - t.last < within) return t.p; return null; }
  /** he is touching it: then he knows better than his eyes where it is */
  touch(o) { for (const t of this.tracks.values()) if (t.o === o && t.p && !o.driven) { const X = this.d.xpos, b = 3 * o.id; t.p = [X[b], X[b + 1], X[b + 2]]; t.home = [...t.p]; t.homeAt = this.time; t.step = null; } }
  /** is there something solid and fixed between two points? */
  blocked(a, b) {
    const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v); if (l < 0.3) return false; const one = (this.one ||= { gid: new this.mj.IntBuffer(1), far: new this.mj.DoubleBuffer(1) }); let from = 0;
    this.mj.mj_multiRay(this.m, this.d, a, v.map((q) => q / l), null, 1, this.A.head, one.gid, one.far, null, 1, l); const g = one.gid.GetView()[0]; from = one.far.GetView()[0]; return g > 0 && from >= 0 && from < l - 0.25 && this.m.geom_bodyid[g] === 0;
  }
  /** has he ever seen this fixed thing? By its number in level.fixed */
  knows(i) { return this.solid.has(i); }
  /** everything he has seen lately, for the reflexes */
  sights() { const out = []; for (const t of this.tracks.values()) if (t.looks > 1) out.push({ o: t.o, p: t.p, v: t.v, age: this.time - t.last, moving: t.moving, watched: t.looks > 8, person: t.person }); return out; }

  update(V, f, dt) {
    this.time += dt; this.tick++; const H = this.A.head, h = [V.xpos[3 * H], V.xpos[3 * H + 1], V.xpos[3 * H + 2]], R = [...V.xmat.subarray(9 * H, 9 * H + 9)], T = this.time;
    this.known.level = f.gnd; if (this.tick % 5 === 1) for (const s of f.sole) this.known.mark(s[0], s[1]);                                             // his feet know the ground they stand on, and no more than that
    for (const [k, t] of this.tracks) if (T - t.last > EYES.keep) this.tracks.delete(k);
    this.dizzy = Math.max(0, this.dizzy - dt); if (T > this.next) { this.shutTill = T + EYES.shut; this.next = T + EYES.blink[0] + (EYES.blink[1] - EYES.blink[0]) * Math.random(); }
    this.closed = this.blind || T < this.shutTill; if (this.closed) { this.label.fill(OUT); if (this.blind) this.turnHead = null; return; }
    this.aim(V, f, h, R, dt); if (this.start) { this.start = false; for (let k = 0; k < 6; k++) this.look(h, R); }
    if (T < this.busyTill || this.tick & 1) this.look(h, R);      // nothing going on: half as many looks will do
  }

  /** shut his eyes for a moment, as he does just before something hits */
  squeeze(secs) { this.shutTill = Math.max(this.shutTill, this.time + secs); }

  /** one look with one eye */
  look(h, R) {
    const { m, d, N, lattice: Z, vec, which, dir, label, dist } = this, e = (this.eye ^= 1), side = e ? -1 : 1, off = e * N, E = this.A.eye; this.looked = (this.looked || 0) + 1;
    const eye = [0, 1, 2].map((k) => h[k] + E[0] * R[3 * k] + E[1] * side * R[3 * k + 1] + E[2] * R[3 * k + 2]), [r0, r1, r2, r3, r4, r5, r6, r7, r8] = R;
    const cy = Math.cos(this.gaze.yaw), sy = Math.sin(this.gaze.yaw), cp = Math.cos(this.gaze.pitch), sp = Math.sin(this.gaze.pitch), F0 = cp * cy, F1 = cp * sy, U0 = -sp * cy, U1 = -sp * sy, turn = TAU * Math.random(), ct = Math.cos(turn), st = Math.sin(turn);
    const top = Math.sin(EYES.up * D), low = -Math.sin(EYES.down * D), out = Math.cos(EYES.side * D) / Math.sin(EYES.side * D), nose = Math.tan(EYES.nose * D); this.rim = [3 * off, side, top, low, out, nose];
    const B = this.was || { t: this.time, h, f: [r0, r3, r6] }, dt = Math.max(0.01, this.time - B.t); this.sway = [Math.hypot(h[0] - B.h[0], h[1] - B.h[1], h[2] - B.h[2]) / dt, Math.hypot(r0 - B.f[0], r3 - B.f[1], r6 - B.f[2]) / dt]; this.was = { t: this.time, h: [...h], f: [r0, r3, r6] }; let n = 0;
    for (let i = 0, k = 0; i < N; i++, k += 6) {               // the pattern turns a little every look, so nothing hides between the lines for long
      const c = Z[k], s = Z[k + 1], u = s * (Z[k + 2] * ct - Z[k + 3] * st), w = s * (Z[k + 3] * ct + Z[k + 2] * st), x = c * F0 - u * sy + w * U0, y = c * F1 + u * cy + w * U1, z = c * sp + w * cp, q = y * side, j = 3 * (off + i);
      dir[j] = x; dir[j + 1] = y; dir[j + 2] = z; label[off + i] = OUT; if (z > top || z < low || (q >= 0 ? x < out * q : -q > nose * x)) continue;
      vec[3 * n] = r0 * x + r1 * y + r2 * z; vec[3 * n + 1] = r3 * x + r4 * y + r5 * z; vec[3 * n + 2] = r6 * x + r7 * y + r8 * z; which[n++] = i;
    }
    const M = Math.ceil(n / 32) * 32; for (let j = 3 * n; j < 3 * M; j += 3) { vec[j] = vec[j + 1] = 0; vec[j + 2] = 1; }       // the engine wants buffers of exactly the right size
    let P = this.pools.get(M); if (!P) this.pools.set(M, (P = { gid: new this.mj.IntBuffer(M), far: new this.mj.DoubleBuffer(M) }));
    if (this.fingers.length) this.squint(eye);
    this.mj.mj_multiRay(m, d, eye, vec.subarray(0, 3 * M), this.fingers.length ? SEEN : null, 1, this.A.head, P.gid, P.far, null, M, 25); const G = P.gid.GetView(), T = P.far.GetView(), g = m.geom_bodyid, roots = m.body_rootid; let found = null;      // only now: if the engine had to ask for more memory, tables from before are dead
    for (let j = 0; j < n; j++) {
      const i = off + which[j], l = T[j], id = G[j]; dist[i] = l; if (id < 0 || l < 0) { label[i] = SKY; continue; }
      const b = g[id]; if (b === 0) { if (id > 0) { label[i] = WALL; this.solid.add(id - 1); } else label[i] = FLOOR; if (l < 9) this.known.mark(eye[0] + l * vec[3 * j], eye[1] + l * vec[3 * j + 1]); continue; }
      const root = roots[b]; const o = this.things.get(b); if (root === this.own || o?.worn) { label[i] = SELF; continue; }
      if (!o && this.other(root) < 0) { label[i] = WALL; continue; } label[i] = o ? (o.still ? FLOOR : THING) : PERSON; if (o?.still) continue;
      const key = o ? o.name + (o.thrownAt ?? '') : 'p' + root; found ||= new Map(); let q = found.get(key); if (!q) found.set(key, (q = { o, root, near: 1e9, hits: [] })); q.hits.push(j); if (l < q.near) q.near = l;
    }
    if (found) for (const [key, q] of found) this.watch(key, q, eye, e, T);
  }

  /** somebody else's fingers from further than EYES.tiny away fall between his lines of sight: he sees the hand, and no line has to be tried against each bone */
  squint(eye) {
    const { m, d } = this, X = d.xpos, G = m.geom_group; for (const { root, geoms } of this.fingers) { const g = Math.hypot(X[3 * root] - eye[0], X[3 * root + 1] - eye[1]) > EYES.tiny ? 5 : 0; if (G[geoms[0]] !== g) for (const i of geoms) G[i] = g; }
  }

  /** is this body part of somebody else? */
  other(root) { let k = this.people.get(root); if (k === undefined) { const n = this.mj.mj_id2name(this.m, this.mj.mjtObj.mjOBJ_BODY.value, root) || ''; this.people.set(root, (k = /(^|_)pelvis$/.test(n) ? root : -1)); } return k; }

  /** does it stick out past the edge of what this eye can see? Then the part he sees slides along with him, and that is not the thing moving */
  cut(hits, l) {
    if (this.sway[0] + l * this.sway[1] < 0.3) return false; const [o, side, top, low, out, nose] = this.rim, dir = this.dir; for (const j of hits) { const i = this.which[j], g = this.lattice[6 * i + 4], k = o + 3 * i, x = dir[k], q = dir[k + 1] * side, z = dir[k + 2]; if (z + g > top || z - g < low || (q >= 0 ? x - g < out * q : g - q > nose * x)) return true; } return false;
  }

  /** what those hits on one thing say about it, and what that makes of what he already knew */
  watch(key, q, eye, e, T) {
    const vec = this.vec, Z = this.lattice, which = this.which, solid = q.o && !q.o.driven, now = this.time; let x = 0, y = 0, z = 0, w = 0, l = 0, gap = 0, n = 0, t = this.tracks.get(key);
    if (t && t.still && now - t.last < 0.3 && this.looked & 3) { t.last = t.eyes[e] = now; return; }                     // a crate that just stands there gets a proper look one time in four
    for (const j of q.hits) { if (!solid && q.o && T[j] > q.near + 0.45) continue; const k = 6 * which[j], a = Z[k + 5]; x += a * vec[3 * j]; y += a * vec[3 * j + 1]; z += a * vec[3 * j + 2]; l += a * T[j]; gap += Z[k + 4]; w += a; n++; }     // of something long, its near end
    l /= w; gap /= n; { const s = Math.hypot(x, y, z); x /= s; y /= s; z /= s; } const area = w * l * l;                       // how much of his view it fills, times how far it is: the size of its outline (m2)
    if (!t) { t = { key, o: q.o, person: q.o ? null : q.root, p: null, v: [0, 0, 0], P: null, area, tall: 1, sure: 0, looks: 0, first: now, last: -1, eyes: [-1, -1], fine: 0, moving: false, odd: 0, stare: 0, stir: -9, aimed: -9 }; this.tracks.set(key, t); this.busyTill = Math.max(this.busyTill, now + 0.2); }
    t.eyes[e] = now; const both = now - t.eyes[e ^ 1] < 0.09, cut = this.cut(q.hits, l), hidden = cut || (t.sure > 25 && area < 0.55 * t.area), close = l < 0.75; if (hidden && t.still && t.sure > 25 && Math.hypot(eye[0] + (l + 0.67 * t.s) * x - t.p[0], eye[1] + (l + 0.67 * t.s) * y - t.p[1]) < 0.15 + t.s) { t.last = now; t.homeAt = now; t.home = [...t.p]; t.step = null; return; }                 // sees a bit of a crate he knows, about where it was: then it has not moved
    let sd = Math.max(0.006 * l, (EYES.depth * l * l) / 0.065) * (both ? 1 : 3) + 0.004, sa = l * (gap / Math.sqrt(12 * n) + 0.0015);
    if (q.o?.arm) sd += (5 * Math.hypot(q.o.s[0], q.o.s[1])) / (q.hits.length + 1);                 // two or three lines on a four metre bar: that could be any bit of it, and the next look lands on another bit. Not a bar on the move
    if (!t.wide || (!hidden && !(close && t.sure > 25))) {                  // half behind his own hands is no time to judge size
      const k = area > 1.7 * t.area && t.looks < 25 ? 1 : n / (n + t.sure); t.area += (area - t.area) * k; t.sure = Math.min(150, t.sure + n);
      if (!solid || n > 14) { const L = Math.hypot(x, y) || 1e-6, A0 = -y / L, A1 = x / L, B0 = -z * A1, B1 = z * A0, B2 = L; let a0 = 9, a1 = -9, b0 = 9, b1 = -9; for (const j of q.hits) { if (!solid && q.o && T[j] > q.near + 0.45) continue; const c = vec[3 * j], s = vec[3 * j + 1], a = c * A0 + s * A1, b = c * B0 + s * B1 + vec[3 * j + 2] * B2; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; } const W = l * ((a1 - a0) / 2 + 0.35 * gap), Hh = l * ((b1 - b0) / 2 + 0.35 * gap); if (solid) t.tall += (clamp(Hh / W, 0.25, 4) - t.tall) * 0.15; else { t.wide = t.wide ? t.wide + (W - t.wide) * 0.3 : W; t.high = t.high ? t.high + (Hh - t.high) * 0.3 : Hh; } }
      if (solid) { const s = Math.sqrt(t.area) / 2, k = clamp(Math.sqrt(t.tall), 0.5, 2); t.wide = s / k; t.high = s * k; t.s = q.o.kind === 'ball' ? Math.sqrt(t.area / Math.PI) : Math.sqrt(t.area / 5.5); }      // a box shows an outline of 4 s2 face on and 6 s2 on average when tumbling, s being half its side
    }
    if (hidden && !cut && l > 1) t.area += (area - t.area) * 0.06;                  // it keeps looking smaller than he thought: then it is
    t.s ??= Math.min(t.wide, t.high); if (hidden) { sd = sd * 2 + 0.04; sa = sa * 2 + 0.35 * t.s; } else if (close) sa += 0.15 * t.s; if (t.person) { sa += 0.3; sd += 0.12; }                 // which bit of somebody he happens to see says little about where they are
    const rest = solid && t.looks > 6 && now - t.left > 0.5; if (rest) { sa += 0.4 * t.s; sd += 0.3 * t.s; }                 // it has been standing there: that its middle seems to shift is because he sees another side or only a part of it
    const r = l + (solid ? 0.67 * t.s : 0) + sd * gauss() * (rest ? 0.3 : 1), M = [eye[0] + r * x, eye[1] + r * y, eye[2] + r * z], u = [x, y, z], S = u.map((c) => sd * sd * c * c + sa * sa * (1 - c * c) + 1e-5 + (t.person && u[2] === c ? 0.2 : 0)), air = (t.air = !!solid && (t.looks < 8 || now - t.left < 0.5) && M[2] - 1.1 * t.high > this.known.at(M[0], M[1]) + 0.07);          // off the ground and going somewhere: a crate on top of another one is not flying
    if (!t.p) { t.home = [...M]; t.homeAt = now; t.left = -9; t.p = M; t.P = S.map((s) => [s, 0, solid ? 60 : 9]); }
    else {
      const dt = Math.max(1e-3, now - t.last), Q = solid ? (air ? 4 : 0.8) : t.person ? 6 : q.o.arm ? 4 : 16; let off = 0;
      for (let k = 0; k < 3; k++) { const G = k === 2 && air ? -9.81 : 0, P = t.P[k]; t.p[k] += t.v[k] * dt + 0.5 * G * dt * dt; t.v[k] += G * dt; P[0] += 2 * dt * P[1] + dt * dt * P[2] + (Q * dt * dt * dt) / 3; P[1] += dt * P[2] + (Q * dt * dt) / 2; P[2] += Q * dt; off = Math.max(off, (M[k] - t.p[k]) ** 2 / (P[0] + S[k] + 2e-4)); }
      t.odd = off > 14 ? t.odd + 1 : 0; const fresh = t.odd > (close || hidden || rest ? 2 : 1) || (off > 60 && !close && !hidden && !rest);                 // not where it should be, more than once: it bounced, or someone hit it. Start its speed afresh
      if (!t.odd || fresh) for (let k = 0; k < 3; k++) { const P = t.P[k]; if (fresh) { P[2] += rest ? 2 : 20; P[0] += 0.03; } const s = P[0] + S[k], K0 = P[0] / s, K1 = P[1] / s, y = M[k] - t.p[k]; t.p[k] += K0 * y; t.v[k] += K1 * y; P[2] -= K1 * P[1]; P[1] *= 1 - K0; P[0] *= 1 - K0; }
      if (fresh) t.odd = 0;
    }
    if (solid && !air && Math.abs(t.v[2]) < 1) t.v[2] = 0;
    // has it left its place? Walking past a crate he sees another side of it all the time, and that looks a lot like moving
    if (cut) { t.home = [...t.p]; t.homeAt = now; t.step = null; } else if (!hidden) {
      const h = t.home, g = [0, 1, 2].map((k) => t.p[k] - h[k]), away = Math.hypot(...g) > EYES.budge[0] + (close ? 2 : 1) * EYES.budge[1] * t.s + (q.o?.arm ? 1.5 * sd : 0), on = t.step && now - t.homeAt < 0.4 && g[0] * t.step[0] + g[1] * t.step[1] + g[2] * t.step[2] > 0;
      if (away && on) t.left = now; if (away || now - t.homeAt > 0.7) { t.home = [...t.p]; t.homeAt = now; t.step = away ? g : null; }                 // one jump is his eyes playing tricks, two the same way is a crate on the move
    }
    t.vs = Math.sqrt(Math.max(t.P[0][2], t.P[1][2], t.person ? t.P[2][2] : 0)); const v = Math.hypot(...t.v), was = t.moving; t.moving = v > (t.person ? 0.9 : 0.45) && v > 1.7 * t.vs && (!solid || now - t.left < 0.5); if (t.moving) { this.busyTill = Math.max(this.busyTill, now + 0.4); if (!was && now - t.stir > 3) this.news.push(t); t.stir = now; } t.still = !!solid && !t.moving && t.looks > 14 && now - t.stir > 1 && v < 0.3; t.last = now; t.looks++; t.near = l; if (gap < 3 * D) t.fine = now;
  }

  /** where a tracked thing should be by now, seen or not */
  now(t) { const s = Math.min(0.8, this.time - t.last); return [0, 1, 2].map((k) => t.p[k] + t.v[k] * s - (k === 2 && t.air ? 4.905 * s * s : 0)); }

  /** what is worth looking at, and turn the eyes there: `ask` is what the reflexes want to see */
  aim(V, f, h, R, dt) {
    const T = this.time, was = this.on; let best = null, bs = 0;
    for (const t of this.tracks.values()) {
      if (T - t.last > 0.8) continue; const p = this.now(t), rx = p[0] - h[0], ry = p[1] - h[1], l = Math.hypot(rx, ry) || 1, toward = -(t.v[0] * rx + t.v[1] * ry) / l; let s = 0;
      if (t.moving || T - t.stir < 1.2) s = 2 + clamp(toward, -1, 8) * 0.4 + 2 / (0.5 + l) + (t.person && t.v[2] < -0.7 ? 1.5 : 0) + 1.5 * t.stare + (T - t.aimed < 0.1 ? 2 : 0); else if (t.looks < 20 && T - t.first < 0.9) s = 1.2 + 1 / (1 + l);                       // new, moving, coming his way, about to hit him, somebody falling over
      if (t === was && s) s += 0.5; if (s > bs) { bs = s; best = t; }
    }
    for (const t of this.tracks.values()) t.stare = clamp(t.stare + (t === was && T - t.stir < 1.2 && t.o?.kind === 'ball' && !t.air && Math.hypot(t.v[0], t.v[1]) < 2.2 ? 0.5 : -0.7) * dt, 0, 1);                 // a ball rolling slowly by: the longer he watches, the harder it is to stop
    // a double take: sees something odd, looks away, and only then does it sink in
    for (const t of this.news.splice(0)) if (!this.take && T - this.took > 5 && (t.person || Math.hypot(...t.v) < 4) && Math.random() < EYES.twice) this.take = { t, at: T + 0.28 + 0.15 * Math.random(), back: 0 };
    const k = this.take; if (k && !k.back && T > k.at) { k.back = T + 0.32 + 0.2 * Math.random(); this.at = [0.3 * gauss(), 4, false]; this.until = k.back; } const away = k && k.back && T < k.back && !(best && T - best.aimed < 0.3); if (k && k.back && T >= k.back) { if (T > k.back + 0.9) { this.take = null; this.took = T; } else if (!k.done) { k.done = true; this.events?.push({ type: 'doubletake', at: k.t.o?.name || 'someone' }); } }
    const ask = this.ask; let to = null, hard = 0; this.on = null;
    if (ask && !away && (!best || bs < 3.6)) { to = ask.at; hard = 1; this.why = ask.why || 'asked'; } else if (best && !away) { to = this.now(best); hard = k?.done && best === k.t ? 1 : best.moving ? clamp(bs / 4, 0.3, 1) : 0; this.on = best; this.why = best.person ? 'someone' : best.o.name; }
    if (!to) {                                                 // nothing going on: look about, mostly ahead and at the ground he is about to walk on
      if (T > this.until || !this.at) { const v = Math.hypot(f.comv[0], f.comv[1]), go = v > 0.5, a = go ? Math.atan2(f.comv[1], f.comv[0]) + 0.25 * gauss() : 0.45 * gauss() * (Math.random() < 0.5 ? 0.3 : 1), l = go ? 2 + v + Math.random() * 1.5 : 3 + 3 * Math.random(), down = Math.random() < (go ? 0.7 : 0.3); this.at = [a, l, down]; this.until = T + (go ? 0.3 + 0.5 * Math.random() : 0.6 + 1.6 * Math.random()); }
      const [a, l, down] = this.at, b = f.yaw + a; to = [h[0] + l * Math.cos(b), h[1] + l * Math.sin(b), down ? f.gnd : h[2] + 0.1]; this.why = '';
    }
    const [ex, , ez] = this.A.eye, rx = to[0] - h[0] - ex * R[0], ry = to[1] - h[1] - ex * R[3], rz = to[2] - h[2] - ez, x = R[0] * rx + R[3] * ry + R[6] * rz, y = R[1] * rx + R[4] * ry + R[7] * rz, z = R[2] * rx + R[5] * ry + R[8] * rz; let yaw = Math.atan2(y, x), pitch = Math.atan2(z, Math.hypot(x, y));
    const s = EYES.speed * dt, sick = Math.min(1, this.dizzy); this.turnHead = hard && (Math.abs(yaw) > 0.12 || Math.abs(pitch) > 0.15) ? { at: to, much: hard } : Math.abs(yaw) > 0.9 * EYES.turn[0] ? { at: to, much: 0.4 } : null;                                                     // the head comes after the eyes
    if (sick) { yaw += 0.6 * sick * Math.cos(EYES.spin * T); pitch += 0.4 * sick * Math.sin(EYES.spin * T); }                         // seeing stars
    this.gaze.yaw += clamp(clamp(yaw, -EYES.turn[0], EYES.turn[0]) - this.gaze.yaw, -s, s); this.gaze.pitch += clamp(clamp(pitch, -EYES.turn[1], EYES.turn[1]) - this.gaze.pitch, -s, s);
  }
}
