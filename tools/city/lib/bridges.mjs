// Bridges. Each one is complete: runs along X, centred on the origin, land y = 0, water y = -2.5, river bed y = -8.
// Road deck z -12..12; its surface is y = 8 at x = +-L/2 and follows deckY (24 at midspan). Structure stands outside z = +-12.
import { TAU, lerp, tube, rod, lathe, ball, rect, loft, slab, slabX, archPts, band, ring } from './_infra_parts.mjs';
export const deckY = (L) => (x) => 8 + 8 * (1 + Math.cos(TAU * x / L));
const S2 = [-1, 1], ST = 'paint#steel', ASPH = { col: '#e8e8e8' }, YEL = { col: '#d9b030' }, WHT = { col: '#e4e3dc' };
const beam = (k, a, b, t, t2 = t, o) => k.beam(o?.slot || ST, a, b, t, t2, o);

// Road deck with kerbs, barriers, footways, railings, markings, lamps and floor beams
function deck(k, o) {
  const { L, seg = 10, D = 1.3, med = () => 0, walk = 'concrete', post = 5, lamp = 40, lampFn = cobra, beams = 1, beamZ = 12.7, beamH = .8, railZ = 11.75, barrier = 'concrete', fascia = ST } = o, n = k.far ? o.farSeg || 18 : Math.round(L / seg), X = (i) => -L / 2 + L * i / n, ys = Array.from({ length: n + 1 }, (_, i) => o.Y(X(i)));
  const y = (x) => { const t = Math.min(n - 1e-9, Math.max(0, (x + L / 2) / L * n)), i = Math.floor(t); return lerp(ys[i], ys[i + 1], t - i); }, R = (x) => 7.6 + med(x) * .72;
  const run = (slot, p, q, c, a0 = 0, a1 = 1) => { for (let i = 0; i < n; i++) { const a = lerp(X(i), X(i + 1), a0), b = lerp(X(i), X(i + 1), a1), [pa, ha] = p(a), [pb, hb] = p(b), [qa, ga] = q(a), [qb, gb] = q(b), A = y(a), B = y(b); k.quad(slot, [a, A + ga, qa], [b, B + gb, qb], [b, B + hb, pb], [a, A + ha, pa], c); } };
  const E = (z, h) => () => [z, h], W = E;
  if (k.far) { run(fascia, W(-12, -D), W(-12, .6)); run('concrete', W(-12, .6), W(-8, .3)); run('asphalt', W(-8, .02), W(8, .02), ASPH); run('concrete', W(8, .3), W(12, .6)); run(fascia, W(12, .6), W(12, -D)); run('concrete', W(12, -D), W(-12, -D)); }
  else {
    const B = (s, d, h) => (x) => [s * (R(x) + d), h], half = [['concrete', E(12, .4), E(12, -D), { slot: fascia }], ['concrete', E(11.55, .4), E(12, .4)], ['concrete', E(11.55, .2), E(11.55, .4)], [walk, B(1, .42, .2), E(11.55, .2)], [barrier, B(1, .42, .8), B(1, .42, .2)], [barrier, B(1, .2, .8), B(1, .42, .8)], [barrier, B(1, 0, 0), B(1, .2, .8)]];
    for (const [slot, p, q, c = {}] of half) { const s = c.slot || slot; run(s, p, q); const m = (f) => (x) => { const [z, h] = f(x); return [-z, h]; }; run(s, m(q), m(p)); }
    if (o.med) { const h = (x) => .28 * Math.min(1, med(x) / .4); run('asphalt', (x) => [-R(x), 0], (x) => [-med(x), 0], ASPH); run('asphalt', (x) => [med(x), 0], (x) => [R(x), 0], ASPH); run('concrete', (x) => [-med(x), 0], (x) => [-med(x), h(x)]); run('concrete', (x) => [-med(x), h(x)], (x) => [med(x), h(x)]); run('concrete', (x) => [med(x), h(x)], (x) => [med(x), 0]); } else run('asphalt', (x) => [-R(x), 0], (x) => [R(x), 0], ASPH);
    run('concrete', W(12, -D), W(-12, -D), { shade: .8 });
    for (const s of S2) { // open ends: only the slab, kerb and barrier sections are closed, nothing stands across the road
      const x = s * L / 2, z = (v) => -s * v, F = (slot, a, b, c) => k.quad(slot, [x, b, z(a)], [x, b, z(-a)], [x, c, z(-a)], [x, c, z(a)]); F('concrete', -12, ys[0] - D, ys[0]); for (const t of S2) { const r = R(x), P = [[r, 0], [r + .2, .8], [r + .42, .8], [r + .42, 0]].map(([u, v]) => [x, ys[0] + v, t * u]), Q = [[r + .42, 0], [r + .42, .2], [12, .2], [12, 0]].map(([u, v]) => [x, ys[0] + v, t * u]); if (s * t > 0) { P.reverse(); Q.reverse(); } k.quad(barrier, ...P); k.quad('concrete', ...Q); }
      const mk = (f, w, c, a, b) => run('paint', (q) => [f(q) - w / 2, .03], (q) => [f(q) + w / 2, .03], c, a, b); if (s > 0) for (const t of S2) { mk((q) => t * (med(q) + .22), .13, YEL); mk((q) => t * (R(q) - .3), .13, WHT); mk((q) => t * (med(q) + 3.75), .14, WHT, .1, .45); }
      // railing
      const zr = s * railZ, bar = (h, th, w, top) => { for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1), A = ys[i] + h, C = ys[i + 1] + h, u = zr - w / 2, v = zr + w / 2; k.quad(ST, [a, A, v], [b, C, v], [b, C + th, v], [a, A + th, v]); k.quad(ST, [b, C, u], [a, A, u], [a, A + th, u], [b, C + th, u]); if (top) k.quad(ST, [a, A + th, v], [b, C + th, v], [b, C + th, u], [a, A + th, u]); } }; bar(1.35, .12, .16, 1); bar(1, .07, .06); if (!o.lean) bar(.65, .07, .06);
      for (let i = 0, m = Math.round(L / post); i <= m; i++) { const px = Math.max(-L / 2 + .1, Math.min(L / 2 - .1, -L / 2 + L * i / m)), h = y(px); k.box(ST, px - .07, h + .4, zr - .07, px + .07, h + 1.36, zr + .07, { skip: 'yY' }); }
      if (lamp) for (let i = 0, m = Math.round(L / lamp); i < m; i++) { const px = -L / 2 + L * (i + (s > 0 ? .3 : .7)) / m; if (o.lampSkip?.(px)) continue; k.at(px, y(px) + .75, s * (R(px) + .31), s > 0 ? Math.PI : 0, () => lampFn(k)); }
    }
    if (beams) for (let i = 1; i < n; i += beams) { const x = X(i), a = ys[i] - D; if (o.beamSkip?.(x)) continue; k.box(ST, x - .22, a - beamH, -beamZ, x + .22, a + .05, beamZ, { skip: 'Y' }); if (beamZ > 12.05) for (const s of S2) k.quad(ST, [x - .22, a + .05, s > 0 ? beamZ : -12], [x + .22, a + .05, s > 0 ? beamZ : -12], [x + .22, a + .05, s > 0 ? 12 : -beamZ], [x - .22, a + .05, s > 0 ? 12 : -beamZ]); }
  }
  return { y, X, n, ys };
}
// Lamps stand on the barrier and reach over the road (+z)
const cobra = (k) => { k.cyl('metal#dark', 0, 0, 0, .1, 7, .07, 5, { open: true }); tube(k, 'metal#dark', [[0, 6.9, 0], [0, 8, .3], [0, 8.4, 1.6]], .055, 4); k.box('metal#dark', -.14, 8.34, 1.5, .14, 8.5, 2.2, { skip: 'y' }); k.quad('glow', [-.12, 8.335, 1.6], [.12, 8.335, 1.6], [.12, 8.335, 2.15], [-.12, 8.335, 2.15]); };
const globes = (k) => { k.cyl('metal#dark', 0, 0, 0, .16, .7, .1, 6, { open: true }); k.cyl('metal#dark', 0, .7, 0, .08, 5.2, .06, 5, { open: true }); k.beam('metal#dark', [-.75, 4.7, 0], [.75, 4.7, 0], .07); for (const s of S2) ball(k, 'glow', s * .72, 4.98, 0, .24, 6, 3); ball(k, 'glow', 0, 5.4, 0, .28, 6, 3); };
const fork = (k) => { k.cyl('metal#dark', 0, 0, 0, .1, 9, .06, 5, { open: true }); k.box('metal#dark', -.12, 8.9, -.1, .12, 9.02, 2.2, { skip: 'y' }); k.quad('glow', [-.1, 8.895, .9], [.1, 8.895, .9], [.1, 8.895, 2.1], [-.1, 8.895, 2.1]); };

// Truss girder along the deck edge between two heights relative to the deck
function edgeTruss(k, d, { z, lo, hi = null, t = .28, step = 1 }) { for (const s of S2) for (let i = 0; i < d.n; i += step) { const a = d.X(i), b = d.X(i + step), A = d.ys[i], B = d.ys[i + step], Z = s * z; beam(k, [a, A + lo, Z], [b, B + lo, Z], t * 1.4); if (hi !== null) beam(k, [a, A + hi, Z], [b, B + hi, Z], t * 1.4); rod(k, ST, i / step % 2 ? [a, A + lo, Z] : [a, A + (hi ?? -1.3), Z], i / step % 2 ? [b, B + (hi ?? -1.3), Z] : [b, B + lo, Z], t * .66, 3); rod(k, ST, [a, A + lo, Z], [a, A + (hi ?? -1.3), Z], t * .5, 3); } }
// Main cables over two towers at x = +-a, with vertical hangers down to the deck edge
function cables(k, d, { planes, a, top, low, end, endY, r, hangR = .07, n = 6, sag = 5, stations, skip = 9, endHang = end - 6, segs = 30 }) {
  const cy = (x) => { x = Math.abs(x); if (x <= a) return low + (top - low) * (x / a) ** 2; const t = (x - a) / (end - a); return lerp(top, endY, t) - sag * 4 * t * (1 - t); };
  const xs = []; const m = k.far ? 9 : segs, e = k.far ? 3 : Math.round(segs * .3); for (let i = 0; i <= e; i++) xs.push(-end + (end - a) * i / e); for (let i = 1; i <= m; i++) xs.push(-a + 2 * a * i / m); for (let i = 1; i <= e; i++) xs.push(a + (end - a) * i / e);
  for (const z of planes) {
    tube(k, ST + 'cable', xs.map((x) => [x, cy(x), z]), k.far ? r * 1.25 : r, k.far ? 3 : n);
    if (k.far) for (let i = 1; i < 24; i++) { const x = -end + 2 * end * i / 24; if (Math.abs(Math.abs(x) - a) < 12 || cy(x) - d.y(x) < 3) continue; k.box(ST + 'cable', x - .16, d.y(x), z, x + .16, cy(x), z, { skip: 'xXyY' }); }
    else for (const x of stations) { if (Math.abs(Math.abs(x) - a) < skip || Math.abs(x) > endHang || cy(x) - d.y(x) < 1) continue; rod(k, ST + 'cable', [x, d.y(x) - .6, z], [x, cy(x), z], hangR, 3); }
  }
  return cy;
}
const stations = (d) => Array.from({ length: d.n - 1 }, (_, i) => d.X(i + 1));
// Masonry anchorage / abutment under the last part of the deck, blind arches on the flanks. a..b along x (absolute), s = side
function anchorage(k, d, { a, b, s, slot, z0 = 12.15, z1 = 17.5, up = 4, cap = slot, D = 1.4, arches = 3 }) {
  const X = (v) => s * v, yb = d.y(X(b)), top = yb - D; k.box(slot, X(a), -8, -z0 - .1, X(b), top, z0 + .1, { skip: 'y' });
  for (const t of S2) {
    const y1 = d.y(X(a)) + up, w = (b - a) / arches; if (k.far) { loft(k, slot, [rect(X((a + b) / 2), -8, t * (z0 + z1) / 2, (b - a) / 2, (z1 - z0) / 2), rect(X((a + b) / 2 - 1), y1, t * (z0 + z1) / 2, (b - a) / 2 - 3, (z1 - z0) / 2)]); continue; }
    k.box(slot, X(a), -8, t * z0, X(b), y1 - 1.2, t * (z1 - 1.4), { skip: 'y' });
    const holes = Array.from({ length: arches }, (_, i) => archPts(X(a + w * (i + .5)), w * .62, -1, y1 - 7.5, .5, 5)); slab(k, slot, [[X(s > 0 ? a : b), -8], [X(s > 0 ? b : a), -8], [X(s > 0 ? b : a), y1 - 1.2], [X(s > 0 ? a : b), y1 - 1.2]], holes, t > 0 ? z1 - 1.4 : -z1, t > 0 ? z1 : -z1 + 1.4);
    const c = X((a + b) / 2), h = (b - a) / 2, m = t * (z0 + z1) / 2, g = (z1 - z0) / 2; k.box(cap, c - h, -8, t > 0 ? z0 : -z1 - .5, c + h, 1.2, t > 0 ? z1 + .5 : -z0, { skip: 'y' }); loft(k, cap, [rect(c, y1 - 1.2, t * (z0 + z1 + .4) / 2, h + .3, g + .2), rect(c, y1 - .5, t * (z0 + z1 + .4) / 2, h + .3, g + .2), rect(c, y1, m, h - .6, g - .5)], { bottom: true });
  }
}

// ---- 1. granite towers with twin pointed arches ----------------------------------------------------------
const G = 'stone#granite', G2 = 'stone#trim';
function stoneTower(k, x, yd, H) {
  const cz = 6.95, w = 10.3, ys = H - 32, rad = .95, ho = (n) => S2.map((s) => archPts(s * cz, w, yd - 2.3, ys, rad, n)); if (k.far) { slabX(k, G, [[-18, -8], [18, -8], [18, H], [-18, H]], ho(2), x - 6.5, x + 6.5); k.box(G2, x - 8, H - 5, -19.5, x + 8, H - 2.5, 19.5, { skip: '' }); k.box(G, x - 8.5, -8, -20.5, x + 8.5, 3, 20.5, { skip: 'y' }); return; }
  slabX(k, G, [[-18, -8], [18, -8], [18, H], [-18, H]], ho(7), x - 6, x + 6);
  loft(k, G, [rect(x, -8, 0, 10, 22), rect(x, 1.5, 0, 9.5, 21.5), rect(x, 2.6, 0, 8.4, 20.4), rect(x, 5.4, 0, 8.2, 20.2), rect(x, 6.6, 0, 6.05, 18.05)]);
  for (const s of S2) k.at(x + s * 6, 0, 0, s * Math.PI / 2, () => {
    for (const q of S2) { band(k, G2, archPts(q * cz, w, yd + 2, ys, rad, 7), .9, 0, .5); band(k, G2, archPts(q * cz, w + 3, ys, ys, rad, 7), .5, 0, .25); }
    for (const [c, h, top] of [[0, 1.45, ys + 5], [-15.1, 2.4, H - 8], [15.1, 2.4, H - 8]]) { loft(k, G, [rect(c, 4, .7, h, .7), rect(c, top - 14, .7, h, .7)], { top: false }); loft(k, G2, [rect(c, top - 14, .65, h + .25, .85), rect(c, top - 13.2, .65, h + .25, .85), rect(c, top - 12.6, .45, h - .2, .5)], { bottom: true }); loft(k, G, [rect(c, top - 12.7, .45, h - .25, .45), rect(c, top, .45, h - .25, .45), rect(c, top + 2, .1, h - .5, .1)]); }
    for (const q of S2) k.quad(G2, [q * cz - 4.3, ys + 13.3, .06], [q * cz + 4.3, ys + 13.3, .06], [q * cz + 4.3, ys + 14, .06], [q * cz - 4.3, ys + 14, .06]);
    for (let i = 0; i < 18; i++) { const c = -17 + 2 * i; k.box(G2, c - .45, H - 7, 0, c + .45, H - 5, 1.1, { skip: 'zY' }); }
  });
  for (const s of S2) k.at(x, 0, s * 18, s > 0 ? 0 : Math.PI, () => { loft(k, G, [rect(0, 4, .7, 3.4, .7), rect(0, H - 16, .7, 3.4, .7), rect(0, H - 13, .1, 3, .1)]); band(k, G2, archPts(0, 5, H - 12, H - 10, .7, 4), .5, 0, .35); for (let i = 0; i < 6; i++) k.box(G2, -5.4 + 2 * i, H - 7, 0, -4.6 + 2 * i, H - 5, 1.1, { skip: 'zY' }); });
  k.box(G2, x - 7.2, H - 5, -19.2, x + 7.2, H - 3.8, 19.2); k.box(G2, x - 7.8, H - 3.8, -19.8, x + 7.8, H - 3, 19.8); k.box(G, x - 6.8, H - 3, -18.8, x + 6.8, H - .4, 18.8, { skip: 'y' }); k.box(G2, x - 7.1, H - .4, -19.1, x + 7.1, H + .1, 19.1);
  for (const z of [-12.6, -.85, .85, 12.6]) loft(k, ST, [rect(x, H + .1, z, 3.2, .7), rect(x, H + 1.5, z, 1.6, .7)]);
}
const stone = { name: 'brg_suspension_stone', L: 760, a: 240, H: 74, build(k) {
  const { L, a, H } = stone, Y = deckY(L), med = (x) => 1.5 * Math.max(0, Math.min(1, (L / 2 - 4 - Math.abs(x)) / 34));
  const d = deck(k, { L, Y, med, seg: 12.67, post: 7, walk: 'wood', lampFn: globes, lamp: 58, beams: 1, beamZ: 12.75, lean: 1, lampSkip: (x) => Math.abs(Math.abs(x) - a) < 9 }), planes = k.far ? [-12.6, 12.6] : [-12.6, -.85, .85, 12.6], top = H + 1, ax = L / 2 - 40;
  for (const s of S2) { stoneTower(k, s * a, d.y(a), H); anchorage(k, d, { a: ax, b: L / 2, s, slot: G, cap: G2, up: 4.6 }); }
  cables(k, d, { planes, a, top, low: 27.4, end: ax + 5, endY: d.y(ax) + 1.8, r: .34, hangR: .06, n: 6, stations: stations(d), skip: 8, endHang: ax - 14, segs: 24 }); if (k.far) return;
  for (const s of S2) { loft(k, G2, [rect(s * (ax + 7), d.y(ax) - .1, 0, 6, 1.25), rect(s * (ax + 7), d.y(ax) + 2.6, 0, 5, 1.15)]); for (const z of planes) for (const e of S2) for (let i = 1; i <= 9; i++) { const x = a + e * (8 + i * 12); if (x > ax - 4) continue; rod(k, ST + 'cable', [s * (a + e * 1), H + .9, z], [s * x, d.y(x) + (Math.abs(z) < 2 ? .1 : -.6), z], .05, 3); } }
  edgeTruss(k, d, { z: 12.35, lo: -3.6, t: .24 });
} };

// ---- 2. steel lattice towers -----------------------------------------------------------------------------------
function steelTower(k, x, yd, H) {
  const c = (y) => lerp(17, 13.2, (y - 3) / (H - 3)), hz = (y) => lerp(2.5, 1.6, (y - 3) / (H - 3)), hx = (y) => lerp(4, 2.3, (y - 3) / (H - 3)), P = (sx, sz, side, y) => [x + sx * hx(y), y, side * c(y) + sz * hz(y)];
  if (k.far) { for (const s of S2) loft(k, ST, [rect(x, 0, s * 17, 4.2, 2.6), rect(x, H, s * 13.2, 2.6, 1.9)]); for (const y of [H - 5, (H + yd) / 2 + 6]) k.box(ST, x - 1.6, y - 2.5, -c(y), x + 1.6, y + 2.5, c(y), { skip: 'zZ' }); for (const e of S2) for (const s of S2) beam(k, [x + e, yd + 14, -s * c(yd + 14)], [x + e, (H + yd) / 2 + 4, s * c(60)], 1.4); k.box('concrete', x - 9, -8, -23, x + 9, 2.4, 23, { skip: 'y' }); return; }
  loft(k, 'concrete', [rect(x, -8, 0, 11, 25, 5), rect(x, 0, 0, 10.4, 24.4, 5), rect(x, 1, 0, 9.4, 23.4, 4.6)]); for (const s of S2) loft(k, 'concrete', [rect(x, .8, s * 17, 6, 4.6, 1), rect(x, 3, s * 17, 5.4, 4, 1)]);
  const N = 10, lv = Array.from({ length: N + 1 }, (_, i) => lerp(3, H, i / N));
  for (const s of S2) for (let i = 0; i < N; i++) { const a = lv[i], b = lv[i + 1]; for (const [p, q] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) if (i % 2 === 0) beam(k, P(p, q, s, a), P(p, q, s, lv[Math.min(N, i + 2)]), 1.05); for (const [m, n2] of [[[-1, 1], [1, 1]], [[1, -1], [-1, -1]], [[1, 1], [1, -1]], [[-1, -1], [-1, 1]]]) { const A = P(...m, s, a), B = P(...n2, s, b), C = P(...n2, s, a), Dd = P(...m, s, b); rod(k, ST, A, B, .24, 3); rod(k, ST, C, Dd, .24, 3); beam(k, Dd, B, .5); } }
  const cross = (y0, y1) => { for (const e of S2) { const X0 = x + e * hx(y0) * .8, z0 = c(y0) - hz(y0), z1 = c(y1) - hz(y1); beam(k, [X0, y0, -z0], [X0, y0, z0], .7, .9); beam(k, [X0, y1, -z1], [X0, y1, z1], .7, .9); beam(k, [X0, y0, -z0], [X0, y1, z1], .55, .7); beam(k, [X0, y1, -z1], [X0, y0, z0], .55, .7); } };
  const portal = (y0, y1, m) => { for (const e of S2) { const X0 = x + e * hx(y0) * .85, z0 = c(y0) - hz(y0), z1 = c(y1) - hz(y1); beam(k, [X0, y0, -z0], [X0, y0, z0], .7, .9); beam(k, [X0, y1, -z1], [X0, y1, z1], .7, .9); for (let i = 0; i < m; i++) { const f = (t, z) => -z + 2 * z * t, u = i / m, v = (i + 1) / m; rod(k, ST, [X0, y0, f(u, z0)], [X0, y1, f(v, z1)], .22, 3); rod(k, ST, [X0, y1, f(u, z1)], [X0, y0, f(v, z0)], .22, 3); } } };
  cross(4.5, yd - 5); portal(yd - 4.5, yd - 2.4, 8); const y1 = lerp(yd, H, .3), y2 = lerp(yd, H, .56), y3 = lerp(yd, H, .8); portal(y1 - 3.5, y1, 7); cross(y1, y2); cross(y2, y3); portal(H - 6, H - 1.2, 6);
  for (const e of S2) for (const [y, r] of [[y1 - 3.5, 8], [H - 6, 7.5]]) k.at(x + e * hx(y) * .85, 0, 0, Math.PI / 2, () => { const z = c(y) - hz(y); for (const s of S2) { let q; for (let i = 0; i <= 4; i++) { const t = Math.PI / 2 * i / 4, p = [s * (z - r + r * Math.cos(t)), y - r + r * Math.sin(t), 0]; if (q) k.beam(ST, q, p, .6); q = p; } } });
  for (const s of S2) { k.box(ST, x - 3.2, H - .4, s * 13.2 - 2.4, x + 3.2, H + .5, s * 13.2 + 2.4); loft(k, ST, [rect(x, H + .5, s * 13.2, 2.8, 1.2), rect(x, H + 2.2, s * 13.2, 1, 1.1)]); lathe(k, ST, [[.5, 0], [.35, .8], [.6, 1.2], [.2, 2], [.05, 5]], 6, x, H + 2.1, s * 13.2); }
}
const steel = { name: 'brg_suspension_steel', L: 960, a: 310, H: 100, build(k) {
  const { L, a, H } = steel, Y = deckY(L), d = deck(k, { L, Y, seg: 15, post: 7.5, lamp: 60, beamZ: 13.4, beamH: 1, lean: 1 }), ax = L / 2 - 46;
  for (const s of S2) { steelTower(k, s * a, d.y(a), H); anchorage(k, d, { a: ax, b: L / 2, s, slot: 'concrete', z1: 19.5, up: 7, cap: 'concrete' }); }
  cables(k, d, { planes: [-13.2, 13.2], a, top: H + 1.6, low: 28, end: ax + 6, endY: d.y(ax) + 3.5, r: .52, hangR: .08, n: 8, stations: stations(d), skip: 9, endHang: ax - 12, segs: 24, sag: 7 });
  if (!k.far) edgeTruss(k, d, { z: 12.3, lo: -6.2, t: .34 });
} };

// ---- 3. cable-stayed, A pylons ------------------------------------------------------------------------------------
const stayed = { name: 'brg_cable_stayed', L: 760, a: 240, H: 128, build(k) {
  const { L, a, H } = stayed, Y = deckY(L), C = 'smooth#pylon', d = deck(k, { L, Y, seg: 10, D: 1.1, lampFn: fork, lamp: 40, beams: 0, fascia: C, walk: 'concrete' }), J = 90, yd = d.y(a);
  if (!k.far) for (let i = 0; i < d.n; i++) { const p = d.X(i), q = d.X(i + 1), A = d.ys[i] - 1.1, B = d.ys[i + 1] - 1.1, g = 2.3; k.quad(C, [p, A - g, 5.5], [q, B - g, 5.5], [q, B, 10], [p, A, 10], { shade: .85 }); k.quad(C, [q, B - g, -5.5], [p, A - g, -5.5], [p, A, -10], [q, B, -10], { shade: .85 }); k.quad(C, [p, A - g, -5.5], [q, B - g, -5.5], [q, B - g, 5.5], [p, A - g, 5.5]); }
  for (const s of S2) {
    const x = s * a, ch = k.far ? 0 : .7;
    k.at(x, 0, 0, 0, () => {
      loft(k, 'concrete', k.far ? [rect(0, -8, 0, 8, 24), rect(0, 2, 0, 8, 24)] : [rect(0, -8, 0, 9.5, 26, 6), rect(0, 1.2, 0, 9.5, 26, 6), rect(0, 2.2, 0, 8.5, 25, 5.6)]);
      for (const t of S2) loft(k, C, [rect(0, 2, t * 18.4, 3.6, 2.2, ch), ...(k.far ? [] : [rect(0, yd - 3.5, t * 16.7, 3.3, 1.9, ch)]), rect(0, J, t * 1.7, 2.6, 1.6, ch)], { top: false });
      loft(k, C, [rect(0, J - 4, 0, 2.6, 3.4, ch), rect(0, H - 6, 0, 2.2, 2.2, ch), rect(0, H, 0, 1.3, .8, ch ? .4 : 0)]); k.box(C, -2.8, yd - 6.4, -17, 2.8, yd - 3.5, 17, { skip: 'zZ' });
      if (!k.far) { k.antenna(0, H, 0, 7, .12); for (const e of S2) k.at(e * 2.3, 0, 0, e * Math.PI / 2, () => { for (let i = 0; i < 14; i++) k.box('metal#dark', -.5, 95 + i * 1.9 - .5, 0, .5, 95 + i * 1.9 + .5, .35, { skip: 'z' }); }); k.box(C, -2, 62, -6.6, 2, 64.4, 6.6, { skip: 'zZ' }); }
    });
    const n = k.far ? 5 : 14; for (const t of S2) for (const e of S2) for (let i = 1; i <= n; i++) { const u = i / n, x1 = s * (a + e * (e < 0 ? 16 + u * 216 : 16 + u * 112)), y0 = lerp(95, 120, (i - 1) / (n - 1)), p0 = [x + s * e * 1.6, y0, t * .9], p1 = [x1, d.y(x1) - .3, t * 12.2]; rod(k, 'paint#stay', p0, p1, k.far ? .2 : .13, k.far ? 3 : 5); if (!k.far) { rod(k, 'metal#dark', p1, p1.map((v, j) => lerp(v, p0[j], .035)), .22, 5); k.box(C, x1 - .8, d.y(x1) - 1.1, t * 11.9, x1 + .8, d.y(x1) + .15, t * 12.75); } }
    for (const q of [300, 345]) for (const t of S2) { const y1 = d.y(q) - 3.3; loft(k, C, k.far ? [rect(s * q, -8, t * 5, 1.1, 1.8), rect(s * q, y1, t * 5, 1.1, 1.8)] : [rect(s * q, -8, t * 5.4, 1.2, 2, .4), rect(s * q, y1 - 1.6, t * 5, 1, 1.4, .4), rect(s * q, y1, t * 5, 1.2, 2.2, .4)], { top: false }); }
    k.box('concrete', s * (L / 2 - 9), -8, -12.1, s * L / 2, 6.85, 12.1, { skip: 'y' }); for (const t of S2) { k.box('concrete', s * (L / 2 - 14), -8, t * 12.05, s * L / 2, 9.3, t * 13.4, { skip: 'y' }); if (!k.far) k.box(C, s * (L / 2 - 14.2), 9.3, t * 12.03, s * L / 2, 9.7, t * 13.7); }
  }
} };

// ---- 4. cantilever truss with finials ---------------------------------------------------------------------------------
const cantilever = { name: 'brg_truss_cantilever', L: 760, a: 240, build(k) {
  const { L, a } = cantilever, Y = deckY(L), d = deck(k, { L, Y, seg: 15.2, post: 6, lamp: 63, lampFn: globes, beams: 1, beamZ: 13.6, beamH: 1.3 }), Z = 13.2, step = k.far ? 60 : 15, E = 375, lo = (x) => d.y(x) - 2, top = (x) => { const u = Math.abs(Math.abs(x) - a), w = Math.abs(x) < a ? 240 : 135; return lo(x) + 13 + 42 * Math.max(0, 1 - u / w) ** 1.75; };
  let U = []; if (k.far) U = [-375, -310, -240, -180, -100, 0, 100, 180, 240, 310, 375]; else for (let x = -E; x <= E + .1; x += step) U.push(x);
  for (const s of S2) for (let i = 0; i < U.length; i++) {
    const x = U[i], q = U[i + 1], A = lo(x), T = top(x), z = s * Z, away = q !== undefined && (Math.abs((x + q) / 2) > a ? x < 0 : x > 0); if (k.far) { if (q === undefined) continue; for (const f of [lo, top]) rod(k, ST, [x, f(x), z], [q, f(q), z], 1.3, 3); rod(k, ST, [x, A, z], [x, T, z], .9, 3); rod(k, ST, away ? [x, A, z] : [x, T, z], away ? [q, top(q), z] : [q, lo(q), z], .8, 3); continue; }
    const tower = Math.abs(Math.abs(x) - a) < 1, tall = T - A > 27, mid = (A + T) / 2; if (!tower) { beam(k, [x, A, z], [x, T, z], tall ? .75 : .6, .9); if (tall) for (const e of S2) beam(k, [x, A + 1, z + e * .55], [x, T - 1, z + e * .55], .8, .12); }
    if (q === undefined) continue; const B = lo(q), Q = top(q), m2 = (B + Q) / 2, tallQ = Q - B > 27; beam(k, [x, T, z], [q, Q, z], 1.1, 1.3); beam(k, [x, A, z], [q, B, z], 1.1, 1.3);
    const hi = away ? [q, Q, z] : [x, T, z], hl = away ? [x, A, z] : [q, B, z]; // diagonals fall away from the towers
    if (tall && tallQ) { const M = away ? [q, m2, z] : [x, mid, z], N = away ? [x, mid, z] : [q, m2, z]; beam(k, M, hl, .55, .7); beam(k, hi, N, .55, .7); beam(k, [x, mid, z], [q, m2, z], .45, .6); rod(k, ST, away ? [x, T, z] : [q, Q, z], M, .2, 4); rod(k, ST, away ? [q, B, z] : [x, A, z], N, .2, 4); } else { beam(k, hi, hl, .55, .7); rod(k, ST, away ? [x, T, z] : [q, Q, z], away ? [q, B, z] : [x, A, z], .16, 4); }
  }
  const TT = (x) => top(x) - .3; if (!k.far) for (let i = 0; i < U.length; i++) { const x = U[i], T = TT(x), q = U[i + 1]; beam(k, [x, T, -Z], [x, T, Z], .6, .9); if (q !== undefined) { rod(k, ST, [x, T, -Z], [q, TT(q), Z], .2, 4); rod(k, ST, [x, T, Z], [q, TT(q), -Z], .2, 4); } const h = d.y(x) + 8.2; if (T - h > 1) { beam(k, [x, h, -Z], [x, h, Z], .5, .7); for (const s of S2) rod(k, ST, [x, h, s * (Z - 4)], [x, h - 3.4, s * Z], .18, 4); if (T - h > 4) { rod(k, ST, [x, h, -Z], [x, T, Z], .18, 4); rod(k, ST, [x, T, -Z], [x, h, Z], .18, 4); } } }
  for (const s of S2) {
    const x = s * a, T = top(a), A = lo(a);
    for (const t of S2) {
      const z = t * Z; if (k.far) { k.box(ST, x - 1.4, A, z - 1.2, x + 1.4, T + 12, z + 1.2, { skip: 'yY' }); continue; }
      for (const e of S2) { beam(k, [x + e * 2.4, A - 1, z], [x + e * 1.3, T + 1.5, z], 1.2, 1.5); for (let j = 0; j < 8; j++) { const f = (v) => lerp(2.4, 1.3, v), p = j / 8, q = (j + 1) / 8; rod(k, ST, [x - e * f(p), lerp(A, T, p), z], [x + e * f(q), lerp(A, T, q), z], .2, 4); } }
      k.box(ST, x - 2.2, T + 1.2, z - 1.4, x + 2.2, T + 2.2, z + 1.4); loft(k, ST, [rect(x, T + 2.2, z, 1.6, 1.1), rect(x, T + 5.2, z, 1.2, .8)]); lathe(k, ST, [[1.35, 0], [1.35, .4], [.75, .7], [.95, 1.6], [.55, 2.6], [.35, 3.4], [.55, 3.9], [.22, 4.6], [.12, 9], [.02, 11]], 8, x, T + 5.2, z);
    }
    if (!k.far) { for (const y of [T - 1, T - 9]) for (const e of S2) beam(k, [x + e * 1.4, y, -Z], [x + e * 1.4, y, Z], .7, 1); for (let j = 0; j < 5; j++) { const z0 = -Z + 2 * Z * j / 5, z1 = z0 + Z * .4; rod(k, ST, [x, T - 9, z0], [x, T - 1, z1], .24, 4); rod(k, ST, [x, T - 1, z0], [x, T - 9, z1], .24, 4); } }
    const py = A - 1.4; if (k.far) k.box(G, x - 5, -8, -18, x + 5, py, 18, { skip: 'y' }); else {
      slabX(k, G, [[-17, -8], [17, -8], [17, py - 1.5], [-17, py - 1.5]], [archPts(0, 13, 1, py - 10.2, .5, 7)], x - 4, x + 4); loft(k, G, [rect(x, -8, 0, 8, 21, 4), rect(x, 0, 0, 7.4, 20.4, 4), rect(x, 1.2, 0, 5, 18, 2)]); loft(k, G2, [rect(x, py - 1.5, 0, 5, 18), rect(x, py - .4, 0, 5, 18), rect(x, py, 0, 4.4, 17.4)], { bottom: true }); for (const e of S2) k.at(x + e * 4, 0, 0, e * Math.PI / 2, () => { band(k, G2, archPts(0, 13, 1, py - 10.2, .5, 7), 1.1, 0, .3); for (const q of S2) k.box(G, q * 12 - 2.4, 1, 0, q * 12 + 2.4, py - 1.5, .7, { skip: 'zyY' }); }); }
    const e0 = L / 2 - 13, y1 = 8 - 1.35; k.box(G, s * e0, -8, -12.05, s * L / 2, y1, 12.05, { skip: 'y' }); for (const t of S2) { k.box(G, s * (e0 - 1), -8, t * 12.02, s * L / 2, 7.2, t * 16.5, { skip: 'y' }); if (!k.far) { loft(k, G2, [rect(s * (L / 2 - 8.6), 7.2, t * 14.4, 3.4, 2.3), rect(s * (L / 2 - 8.6), 8.1, t * 14.4, 3.4, 2.3)]); k.box(G2, s * (e0 - 1.2), 6.2, t * 12.02, s * L / 2, 7.2, t * 16.8); } }
  }
} };

// ---- 5. through arch between stone gate towers ---------------------------------------------------------------------------
const arch = { name: 'brg_arch_steel', L: 760, a: 226, build(k) {
  const { L, a } = arch, Y = deckY(L), d = deck(k, { L, Y, farSeg: 14, seg: 10, post: 5.4, lamp: 58, lampFn: globes, beams: 1, beamZ: 13.9, beamH: 1.2, lampSkip: (x) => Math.abs(Math.abs(x) - a - 9) < 12 }), Z = 13.6, N = k.far ? 8 : 30, R = a - 1.4, X = (i) => -R + 2 * R * i / N, lo = (x) => 3 + 70 * (1 - (x / R) ** 2), up = (x) => { const u = Math.abs(x) / R; return lo(x) + 8.5 + 26 * u ** 3; };
  for (const s of S2) { const z = s * Z; for (let i = 0; i <= N; i++) { const x = X(i), q = X(i + 1), h = d.y(x); if (k.far) { if (i < N) { rod(k, ST, [x, lo(x), z], [q, lo(q), z], 1.4, 3); rod(k, ST, [x, up(x), z], [q, up(q), z], 1.3, 3); rod(k, ST, i % 2 ? [x, lo(x), z] : [x, up(x), z], i % 2 ? [q, up(q), z] : [q, lo(q), z], .8, 3); } if (lo(x) > h + 4) k.box(ST, x - .2, h, z, x + .2, lo(x), z, { skip: 'xXyY' }); continue; }
    beam(k, [x, lo(x), z], [x, up(x), z], .7, .8); if (i < N) { beam(k, [x, lo(x), z], [q, lo(q), z], 1.4, 1.7); beam(k, [x, up(x), z], [q, up(q), z], 1.3, 1.5); const w = x < -.1; beam(k, w ? [x, up(x), z] : [x, lo(x), z], w ? [q, lo(q), z] : [q, up(q), z], .65, .8); if (up(x) - lo(x) > 14) rod(k, ST, w ? [x, lo(x), z] : [x, up(x), z], w ? [q, up(q), z] : [q, lo(q), z], .25, 4); }
    if (lo(x) > h + 2) for (const e of S2) rod(k, ST, [x + e * .28, h - 1.6, z], [x + e * .28, lo(x), z], .1, 4); else if (lo(x) < h - 3) beam(k, [x, lo(x), z], [x, h - 1.4, z], .8, .9); if (lo(x) > h + 2 || lo(x) < h - 3) beam(k, [x, h - 1.7, s * 11], [x, h - 1.7, z + s * .5], .5, .9); } }
  if (!k.far) for (let i = 0; i <= N; i++) { const x = X(i), h = d.y(x), q = X(i + 1); const ok = (f, x) => f(x) > d.y(x) + 8 || f(x) < d.y(x) - 3, row = (f) => { if (!ok(f, x)) return; beam(k, [x, f(x), -Z], [x, f(x), Z], .6, .8); if (i < N && ok(f, q) && (f(x) > h) === (f(q) > d.y(q))) { rod(k, ST, [x, f(x), -Z], [q, f(q), Z], .22, 4); rod(k, ST, [x, f(x), Z], [q, f(q), -Z], .22, 4); } }; row(up); row(lo); if (lo(x) > h + 8) { rod(k, ST, [x, lo(x), -Z], [x, up(x), 0], .22, 4); rod(k, ST, [x, lo(x), Z], [x, up(x), 0], .22, 4); } }
  for (const s of S2) {
    for (const t of S2) loft(k, G, k.far ? [rect(s * (a - 6), -8, t * 13.6, 6, 3.4), rect(s * (a - 6), 3, t * 13.6, 6, 3.4)] : [rect(s * (a - 6), -8, t * 13.8, 7, 3.6), rect(s * (a - 6), 1.6, t * 13.8, 7, 3.6), rect(s * (a - 4), 6.2, t * 13.8, 3.6, 2.6)]);
    const x0 = a - 4, x1 = a + 22, c = s * (x0 + x1) / 2, yd = d.y(a + 9), H = 62, h = (x1 - x0) / 2 - 3, A = c - h, B = c + h, w = 24.6, sp = yd + 9;
    if (k.far) { slabX(k, G, [[-23, -8], [23, -8], [23, H], [-23, H]], [archPts(0, w, yd - 3.2, sp, .5, 2)], A - 2, B + 2); k.box(G2, c - 13, H - 8, -25, c + 13, H - 5.5, 25); } else {
      slabX(k, G, [[-23, -8], [23, -8], [23, H - 8], [-23, H - 8]], [archPts(0, w, yd - 2.8, sp, .5, 10)], A, B); loft(k, G, [rect(c, -8, 0, 15.5, 27, 5), rect(c, .5, 0, 15, 26.5, 5), rect(c, 2, 0, 12.5, 24.5, 3)]);
      for (const e of S2) k.at(e > 0 ? B : A, 0, 0, e * Math.PI / 2, () => { band(k, G2, archPts(0, w, yd, sp, .5, 10), 1.5, 0, .6); k.box(G2, -1.1, sp + w / 2 - .3, 0, 1.1, sp + w / 2 + 3, 1.1, { skip: 'z' }); for (const q of S2) { loft(k, G, [rect(q * 18.2, 2, .9, 3.6, .9), rect(q * 18.2, H - 10, .9, 3.6, .9)]); k.quad('tar', [q * 18.2 - .7, 34, 1.82], [q * 18.2 + .7, 34, 1.82], [q * 18.2 + .7, 41, 1.82], [q * 18.2 - .7, 41, 1.82]); band(k, G2, [[q * 18.2 + .7, 34], [q * 18.2 + .7, 41], [q * 18.2 - .7, 41], [q * 18.2 - .7, 34]], .35, 1.8, 2.05); k.box(G2, q * 18.2 - 3.9, 24, 0, q * 18.2 + 3.9, 25.2, 2.1, { skip: 'z' }); } for (let i = 0; i < 12; i++) k.box(G2, -11.4 + i * 2, H - 10.5, 0, -10.6 + i * 2, H - 8, 1.2, { skip: 'zY' }); });
      for (const t of S2) k.at(c, 0, t * 23, t > 0 ? 0 : Math.PI, () => { for (const q of S2) loft(k, G, [rect(q * 7, 2, .9, 2.6, .9), rect(q * 7, H - 10, .9, 2.6, .9)]); band(k, G2, archPts(0, 6, 8, 30, .5, 6), .6, 0, .4); k.quad(G, [-3, 8, .05], [3, 8, .05], [3, 30, .05], [-3, 30, .05], { shade: .7 }); });
      k.box(G2, c - h - 2.1, H - 8, -25.1, c + h + 2.1, H - 6.8, 25.1); k.box(G2, c - h - 2.6, H - 6.8, -25.6, c + h + 2.6, H - 6, 25.6); k.box(G, c - h - .4, H - 6, -23.4, c + h + .4, H - 4, 23.4, { skip: 'y' }); for (const t of S2) { k.box(G, c - h, H - 4, t * 12.6, c + h, H + 3, t * 23, { skip: 'y' }); for (const e of S2) k.at(e > 0 ? c + h : c - h, 0, 0, e * Math.PI / 2, () => { for (let i = 0; i < 3; i++) { const u = -e * t * (15 + i * 2.8); k.box('tar', u - .7, H - 2.8, 0, u + .7, H + 1.2, .06, { skip: 'z' }); } }); k.box(G2, c - h - .8, H + 3, t * 12, c + h + .8, H + 4, t * 23.8); loft(k, 'metal#copper', [rect(c, H + 4, t * 17.9, h, 5.4), rect(c, H + 7, t * 17.9, h * .35, 1.6)]); lathe(k, 'metal#copper', [[.6, 0], [.3, 1], [.45, 1.5], [.05, 5]], 6, c, H + 6.9, t * 17.9); } }
    // masonry arcade between the gate and the end of the deck
    const p0 = x1 - 2, p1 = L / 2, PX = [p0, 282, 313, 347, p1], m = PX.length - 1, pts = [];      // openings at 264, 297, 330 and 363: streets run through them
    for (let i = 0; i <= 6; i++) { const x = lerp(p0, p1, i / 6); pts.push([s * x, d.y(x) - 1.35]); } const ol = [[s * p0, -8], [s * p1, -8], ...pts.reverse()]; if (s < 0) ol.reverse(); const holes = Array.from({ length: m }, (_, i) => { const w2 = PX[i + 1] - PX[i], cx = (PX[i] + PX[i + 1]) / 2, t = Math.min(d.y(cx + w2 / 2), d.y(cx)) - 3.2, ww = w2 * .74; return [[ww / 2, -7], [ww / 2, t - ww * .24], [ww * .36, t - ww * .09], [ww * .18, t - .4], [0, t], [-ww * .18, t - .4], [-ww * .36, t - ww * .09], [-ww / 2, t - ww * .24], [-ww / 2, -7]].map(([u, v]) => [s * cx + u, v]); });
    slab(k, G, ol, k.far ? holes.map((h) => [h[0], h[1], h[4], h[7], h[8]]) : holes, -12.4, 12.4); if (!k.far) for (let i = 0; i <= m; i++) { const x = Math.min(p1 - 1.4, PX[i]), y1 = d.y(x) - 1.4; for (const t of S2) loft(k, G, [rect(s * x, -8, t * 12.9, 1.8, .9), rect(s * x, y1 - 1.2, t * 12.9, 1.8, .9), rect(s * x, y1 - .4, t * 12.6, 1.8, .4)]); }
  }
} };

// ---- 6. double-leaf bascule with bridge houses ---------------------------------------------------------------------------------
const bascule = { name: 'brg_bascule', L: 90, build(k) {
  const L = 90, Y = () => .3; deck(k, { L, Y, farSeg: 2, seg: 10, D: .7, post: 2.5, lamp: 0, beams: 0, railZ: 11.75, barrier: ST }); const A = 29, W = 'stone#wall', T = 'stone#trim', leaf = (x) => .3 - .7 - (1 + 3.4 * Math.min(1, Math.abs(x) / A) ** 1.6);
  for (const s of S2) {
    k.box('concrete', s * A, -8, -19.4, s * L / 2, -.42, 19.4, { skip: 'yY' }); for (const t of S2) { k.box('sidewalk', s * A, -.42, t * 12.02, s * L / 2, .1, t * 19.4, { skip: 'y' }); k.box(T, s * (A - .3), -.9, t * 12.05, s * (A + .8), .35, t * 19.7); if (!k.far) { k.box(T, s * (A + .8), .1, t * 19, s * (L / 2 - .2), 1, t * 19.4, { skip: 'y' }); k.box(T, s * (A + .6), 1, t * 18.9, s * (L / 2 - .1), 1.2, t * 19.5); } }
    if (!k.far) for (let i = 0; i < 6; i++) k.box('wood', s * (A - .4), -8, -17.5 + i * 7, s * A, -.6, -16.9 + i * 7, { col: '#7d6a58' });
  }
  if (k.far) { for (const z of [-11.4, 11.4]) for (const s of S2) { const P = [[s * (s > 0 ? 0 : A), leaf(s > 0 ? 0 : A), z], [s > 0 ? A : 0, leaf(s > 0 ? A : 0), z], [s > 0 ? A : 0, .1, z], [s > 0 ? 0 : -A, .1, z]]; k.quad(ST, ...P); k.quad(ST, ...P.reverse()); k.box(ST, s, .6, z * 1.05, s * A, 2, z * 1.05, { skip: 'xXyY' }); } } else {
    for (const z of [-11.4, -6, 6, 11.4]) for (const s of S2) { const n = 7; for (let i = 0; i < n; i++) { const a = s * (.15 + (A - .15) * i / n), b = s * (.15 + (A - .15) * (i + 1) / n); beam(k, [a, leaf(a), z], [b, leaf(b), z], .5, .45); if (Math.abs(z) > 10) rod(k, ST, i % 2 ? [a, leaf(a), z] : [a, -.5, z], i % 2 ? [b, -.5, z] : [b, leaf(b), z], .16, 4); beam(k, [b, leaf(b), z], [b, -.4, z], .3); } beam(k, [s * .3, leaf(0), z], [s * .3, -.4, z], .4); }
    for (const s of S2) for (let i = 0; i <= 7; i++) { const x = s * (.35 + (A - .6) * i / 7); k.box(ST, x - .15, -1.1, -11.6, x + .15, -.38, 11.6, { skip: 'Y' }); if (i % 2) k.beam(ST, [x, leaf(x), -11.4], [x, leaf(x), 11.4], .3); }
    k.quad('metal#dark', [-.12, .36, 7.6], [.12, .36, 7.6], [.12, .36, -7.6], [-.12, .36, -7.6]); for (const s of S2) k.quad('metal#dark', [s * A - .15, .36, 7.6], [s * A + .15, .36, 7.6], [s * A + .15, .36, -7.6], [s * A - .15, .36, -7.6]);
    // trussed parapet girders above the deck on the moving leaves
    for (const z of [-12.05, 12.05]) for (const s of S2) { const n = 8, h = (x) => 1.7 + 1.5 * (Math.abs(x) / A) ** 2; for (let i = 0; i < n; i++) { const a = s * (.3 + (A - .5) * i / n), b = s * (.3 + (A - .5) * (i + 1) / n); beam(k, [a, h(a), z], [b, h(b), z], .36, .3); beam(k, [a, .1, z], [b, .1, z], .3, .3); beam(k, [a, .1, z], [a, h(a), z], .2); rod(k, ST, i % 2 ? [a, .1, z] : [a, h(a), z], i % 2 ? [b, h(b), z] : [b, .1, z], .09, 4); } beam(k, [s * (A - .2), .1, z], [s * (A - .2), h(A), z], .4); }
    for (const s of S2) for (const t of S2) { k.at(s * 40.5, .5, t * 8, t > 0 ? Math.PI : 0, () => globes(k)); k.at(s * 34, .5, t * 9, 0, () => { k.box('paint', -.4, 0, -.3, .4, 1.1, .3, { col: '#d8d6cc' }); k.beam('paint', [0, .95, 0], [0, 7.2, t * -.4], .16, .22, { col: '#e8e6e0' }); for (let i = 0; i < 4; i++) { const q = 1.8 + i * 1.3; k.box('paint', -.1, q, -.13 - t * .08 * i, .1, q + .65, .14 - t * .08 * i, { col: '#b5261e', skip: 'yY' }); } }); }
  }
  // four bridge-tender houses
  for (const s of S2) for (const t of S2) k.at(s * (A + 4.6), .1, t * 15.6, t > 0 ? 0 : Math.PI, () => {
    const big = s * t > 0, w = big ? 6.4 : 5, H = big ? 9.4 : 6.8; if (k.far) { k.box(W, -w / 2, -.5, -w / 2, w / 2, H, w / 2, { skip: 'yY' }); for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * Math.PI / 2, () => k.quad('far_stone#stone#wall', [-w * .42, 4.6, w / 2 + .03], [w * .42, 4.6, w / 2 + .03], [w * .42, H - .6, w / 2 + .03], [-w * .42, H - .6, w / 2 + .03], { uv: [0, .25, .5, 0] })); loft(k, 'slate#roof', [rect(0, H, 0, w / 2 + .3), rect(0, H + 3, 0, w / 4)]); return; }
    k.sides({ w, d: w, z: w / 2, y: 0 }, (Q, side) => { k.box(T, -.15, 0, 0, Q + .15, .8, .15, { skip: 'z' }); k.punched(Q, { slot: W, y: 0, floors: 1, fh: 4, bays: big ? 2 : 1, ww: 1.1, wh: 2, sill: 1.2, win: 'casement', lintel: 'flat', trim: T, frame: '#3a4a40', detail: 1, skip: (b) => side === 'back' && b === 0 }); if (side === 'back') k.at(Q * (big ? .25 : .5), 0, 0, 0, () => k.doorway(0, .1, { w: 1, h: 2.4, trim: T, col: '#3a2c20' })); k.belt(Q, 4, .3, .14, T); k.punched(Q, { slot: W, y: 4.3, floors: 1, fh: H - 4.3, bays: big ? 3 : 2, ww: 1.05, wh: big ? 2.6 : 1.5, sill: .5, win: big ? 'arch' : 'steel', lintel: 'none', trim: T, frame: '#3a4a40', detail: 1 }); k.cornice(Q, H - .5, { style: 'modillion', slot: T, col: '#ffffff', h: .9, proj: .5 }); });
    const m = big ? 3.4 : 2.4, u = w / 2 + .1; loft(k, 'slate#roof', [rect(0, H + .4, 0, u), rect(0, H + .4 + m * .7, 0, u * .72), rect(0, H + .4 + m, 0, u * .3)]); lathe(k, 'metal#copper', [[.5, 0], [.5, .4], [.2, .6], [.3, 1.1], [.04, 3]], 6, 0, H + .4 + m, 0); for (let i = 0; i < 4; i++) k.at(0, H + .4, 0, i * Math.PI / 2, () => { k.box(T, -.55, .1, u * .55, .55, 1.4, u * .97, { skip: 'yz' }); k.quad('glass_res', [-.4, .3, u * .975 + .01], [.4, .3, u * .975 + .01], [.4, 1.2, u * .975 + .01], [-.4, 1.2, u * .975 + .01], { uv: k.cell('glass_res', 3) }); k.tri(T, [-.65, 1.4, u], [.65, 1.4, u], [0, 2, u]); k.quad('slate#roof', [.65, 1.4, u], [.65, 1.4, u * .55], [0, 2, u * .5], [0, 2, u]); k.quad('slate#roof', [-.65, 1.4, u * .55], [-.65, 1.4, u], [0, 2, u], [0, 2, u * .5]); });
  });
} };

// ---- 7, 8. park footbridges --------------------------------------------------------------------------------------------------------
const park = { name: 'brg_park_stone', L: 24, build(k) {
  const L = 24, H = 2.9, y = (x) => H * (.5 + .5 * Math.cos(TAU * x / L)), W = 3, n = k.far ? 6 : 16, X = (i) => -L / 2 + L * i / n, R = 'stone#wall', T = 'stone#trim', aw = 9.4, ay = 2.15, ph = 1, m = k.far ? 4 : 13;
  const ap = []; for (let i = 0; i <= m; i++) { const t = Math.PI * i / m; ap.push([aw / 2 * Math.cos(t), -.4 + (ay + .4) * Math.sin(t)]); } const hole = [[aw / 2, -1.5], ...ap, [-aw / 2, -1.5]];
  for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1); k.quad('pavers', [a, y(a), W - .35], [b, y(b), W - .35], [b, y(b), -W + .35], [a, y(a), -W + .35], { col: '#cfc6b8' }); }
  const topPts = []; for (let i = n; i >= 0; i--) topPts.push([X(i), y(X(i)) + ph]); const lower = [...hole].reverse(), outline = [[-L / 2, -1.5], ...lower, [L / 2, -1.5], ...topPts];
  for (const s of S2) { slab(k, R, outline, [], s > 0 ? W - .35 : -W, s > 0 ? W : -W + .35);
    if (k.far) continue; k.at(0, 0, s * W, s > 0 ? 0 : Math.PI, () => { const f = (v, e) => { const l = Math.hypot(v[0], v[1] + 1.8); return [v[0] + v[0] / l * e, v[1] + (v[1] + 1.8) / l * e]; }; for (let i = 1; i <= m; i++) { const [p, q] = [ap[i - 1], ap[i]], e = i % 2 ? .62 : .5, P = f(p, e), Q = f(q, e); k.quad(T, [...p, .1], [...P, .1], [...Q, .1], [...q, .1], { shade: i % 2 ? 1 : .88 }); k.quad(T, [...P, 0], [...Q, 0], [...Q, .1], [...P, .1]); k.quad(T, [...q, 0], [...p, 0], [...p, .1], [...q, .1]); } loft(k, T, [rect(0, ay - .1, .12, .28, .14), rect(0, ay + .85, .16, .38, .2)], { bottom: true });
      for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1); k.quad(T, [a, y(a) - .12, .07], [b, y(b) - .12, .07], [b, y(b) + .06, .07], [a, y(a) + .06, .07]); k.quad(T, [a, y(a) + .06, .07], [b, y(b) + .06, .07], [b, y(b) + .06, 0], [a, y(a) + .06, 0]); k.beam(T, [a, y(a) + ph + .07, -.175], [b, y(b) + ph + .07, -.175], .5, .16); } });
    for (const e of S2) { const x = e * (L / 2 - .35), h = y(x) + ph, z = s * (W - .1); k.box(R, x - .45, -1.5, z - .42, x + .45, h + .35, z + .42, { skip: 'y' }); loft(k, T, [rect(x, h + .35, z, .56, .53), rect(x, h + .52, z, .56, .53), rect(x, h + .8, z, .2, .2)], { bottom: true }); ball(k, T, x, h + 1.05, z, .3, 8, 6); } }
  for (let i = 0; i < hole.length - 1; i++) { const a = hole[i], b = hole[i + 1]; k.quad(R, [a[0], a[1], W - .35], [a[0], a[1], -W + .35], [b[0], b[1], -W + .35], [b[0], b[1], W - .35], { shade: .75 }); }
  for (const e of S2) k.quad(R, ...(e > 0 ? [[12, -1.5, 2.65], [12, -1.5, -2.65], [12, 0, -2.65], [12, 0, 2.65]] : [[-12, -1.5, -2.65], [-12, -1.5, 2.65], [-12, 0, 2.65], [-12, 0, -2.65]]));
} };
const iron = { name: 'brg_foot_iron', L: 30, build(k) {
  const L = 30, y = (x) => 2.3 * (.5 + .5 * Math.cos(TAU * x / L)), n = k.far ? 6 : 20, X = (i) => -L / 2 + L * i / n, I = 'paint#iron', rib = (x) => -1 + 2.9 * (1 - (x / 12.4) ** 2);
  for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1), A = y(a), B = y(b); k.quad('wood', [a, A, 1.85], [b, B, 1.85], [b, B, -1.85], [a, A, -1.85], { col: '#b89f86' }); k.quad('wood', [a, A - .16, -2], [b, B - .16, -2], [b, B - .16, 2], [a, A - .16, 2]); for (const s of S2) { const z = s * 2; k.beam(I, [a, A - .04, z], [b, B - .04, z], .16, .34, { skip: 'zZ' }); if (k.far) { k.beam(I, [a, A + 1.1, z], [b, B + 1.1, z], .1, .1); k.quad(I, [a, A + .3, z], [b, B + .3, z], [b, B + .8, z], [a, A + .8, z]); k.quad(I, [b, B + .3, z], [a, A + .3, z], [a, A + .8, z], [b, B + .8, z]); } } }
  for (const e of S2) k.box('stone', e * 12.2, -1.6, -2.5, e * 15, -.03, 2.5, { skip: 'y' });
  const m = k.far ? 6 : 16; for (const z of k.far ? [-1.8, 1.8] : [-1.85, 0, 1.85]) for (let i = 0; i < m; i++) { const a = -12.2 + 24.4 * i / m, b = -12.2 + 24.4 * (i + 1) / m; if (rib(a) < y(a) - .3 || rib(b) < y(b) - .3) k.beam(I, [a, Math.min(rib(a), y(a) - .34), z], [b, Math.min(rib(b), y(b) - .34), z], .16, .3); if (!k.far && i && y(a) - rib(a) > .5) { k.beam(I, [a, rib(a), z], [a, y(a) - .2, z], .09); if (z && y(a) - rib(a) > .9) ring(k, I, a + (a < 0 ? 1 : -1) * .7, (y(a) + rib(a)) / 2 - .1, z, Math.max(.12, (y(a) - rib(a)) / 2 - .42), .05, 10, 3); } }
  if (k.far) return;
  for (const s of S2) { const z = s * 2; for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1), A = y(a), B = y(b), c = (a + b) / 2, C = (A + B) / 2; k.beam(I, [a, A + 1.12, z], [b, B + 1.12, z], .13, .09); k.beam(I, [a, A + .28, z], [b, B + .28, z], .05, .06); k.beam(I, [a, A + .98, z], [b, B + .98, z], .05, .05); ring(k, I, c, C + .63, z, .33, .026, 11, 3); ring(k, I, c, C + .63, z, .15, .022, 7, 3); if (i) { k.beam(I, [a, A, z], [a, A + 1.1, z], .06); } } for (const e of S2) { const x = e * 14.8; k.cyl(I, x, 0, z, .17, 1.4, .13, 8); lathe(k, I, [[.22, 0], [.22, .1], [.1, .2], [.19, .42], [.02, .75]], 8, x, 1.4, z); } }
  for (const e of S2) for (const s of S2) k.at(e * 13.2, -.03, s * 2.25, 0, () => { k.cyl(I, 0, 0, 0, .09, 3.3, .05, 6); lathe(k, 'glow', [[.1, 0], [.2, .15], [.17, .5], [.08, .6]], 6, 0, 3.3, 0); lathe(k, I, [[.24, .55], [.12, .75], [.02, 1]], 6, 0, 3.3, 0); });
} };

// Big masonry: enlarge the ashlar courses so 60 m towers do not show a 2.4 m repeat
const big = (build) => (k) => { build(k); for (const s of [G, G2, 'concrete']) { const p = k.prims.get(s); if (p) for (let i = 0; i < p.uv.length; i++) p.uv[i] *= s === 'concrete' ? .6 : .4; } };
const steels = (...c) => c.map(([a, b, g = '#c3b69c', t = '#cdc2aa']) => ({ 'paint#steel': a, 'paint#steelcable': b, 'stone#granite': g, 'stone#trim': t, 'metal#dark': '#3c4245', 'metal#copper': '#6f9c8a', glow: '#ffeccb' }));
const asset = (b, w, d, ways, tags, extra = {}) => ({ name: b.name, kind: 'module', w, d, tags: ['bridge', ...tags], ways, build: b.L > 700 ? big(b.build) : b.build, meta: { length: b.L, axis: 'x', deckWidth: 24, deckEndY: 8, deckMidY: 24, deckFormula: 'y = 8 + 8 * (1 + cos(2 * PI * x / length))', ...extra } });
export const assets = [
  asset(stone, 760, 44, steels(['#8c7f6d', '#8f887b', '#bfae92', '#cbbda3'], ['#6d7a80', '#878b8c', '#b3aca0', '#c2bcb0']), ['suspension'], { towerX: 240 }),
  asset(steel, 960, 50, steels(['#6c8798', '#7f949f'], ['#8f979b', '#a0a6a8'], ['#5f7d6d', '#7c9184']), ['suspension'], { towerX: 310 }),
  asset(stayed, 760, 52, [{ 'smooth#pylon': '#e2e0da', 'paint#stay': '#e9ebea' }, { 'smooth#pylon': '#cfcbc0', 'paint#stay': '#d0a840' }].map((w) => ({ 'paint#steel': '#9aa5ab', 'metal#dark': '#4a5156', glow: '#ffffff', ...w })), ['cable_stayed'], { towerX: 240 }),
  asset(cantilever, 760, 42, steels(['#a08e74', '#a08e74'], ['#5f6f68', '#5f6f68'], ['#77807f', '#77807f']), ['cantilever'], { towerX: 240 }),
  asset(arch, 760, 54, steels(['#84443a', '#84443a', '#c4b69b', '#d3c8b2'], ['#58707a', '#58707a', '#b5b0a6', '#c7c2b8']), ['arch'], { towerX: 235 }),
  asset(bascule, 90, 40, [{ 'paint#steel': '#7a332c', 'stone#wall': '#cfc3a8', 'stone#trim': '#dcd2bb', 'slate#roof': '#5d7f74' }, { 'paint#steel': '#4c6a5c', 'stone#wall': '#b99c82', 'stone#trim': '#d2c7b0', 'slate#roof': '#5b6068' }].map((w) => ({ 'metal#dark': '#3c4245', 'metal#copper': '#6f9c8a', glow: '#ffeccb', ...w })), ['bascule'], { deckEndY: .3, deckMidY: .3, deckFormula: 'y = 0.3' }),
  asset(park, 24, 6.8, [{ 'stone#wall': '#a89a84', 'stone#trim': '#c4b79f' }, { 'stone#wall': '#8a7a68', 'stone#trim': '#a8987f' }], ['park', 'footbridge'], { deckWidth: 5.3, deckEndY: 0, deckMidY: 2.9, deckFormula: 'y = 1.45 * (1 + cos(2 * PI * x / 24))' }),
  asset(iron, 30, 5, [{ 'paint#iron': '#d9d6cb', glow: '#ffeccb' }, { 'paint#iron': '#34463d', glow: '#ffeccb' }], ['park', 'footbridge'], { deckWidth: 3.7, deckEndY: 0, deckMidY: 2.3, deckFormula: 'y = 1.15 * (1 + cos(2 * PI * x / 30))' }),
];
