// Small helpers shared by bridges.mjs, infrastructure.mjs and street.mjs (no assets here, so build.mjs skips it)
import * as THREE from '../../../vendor/three.module.min.js';
export const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, V3 = (p) => new THREE.Vector3(...p);

// Smooth round tube through points; r is a number or fn(0..1)
export function tube(k, slot, pts, r, n = 6, o = {}) {
  const P = pts.map(V3), pos = [], nor = [], idx = [], R = typeof r === 'function' ? r : () => r; let u;
  P.forEach((p, i) => {
    const t = (P[i + 1] || p).clone().sub(P[i - 1] || p).normalize(); u = u ? u.addScaledVector(t, -u.dot(t)) : (Math.abs(t.y) > .95 ? V3([1, 0, 0]) : V3([0, 1, 0]).cross(t)); u = u.clone().normalize(); const v = t.clone().cross(u), rr = R(i / (P.length - 1));
    for (let j = 0; j < n; j++) { const a = TAU * (j + (n === 4 ? .5 : 0)) / n, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); pos.push(p.x + d.x * rr, p.y + d.y * rr, p.z + d.z * rr); nor.push(d.x, d.y, d.z); }
    if (i) for (let j = 0; j < n; j++) { const a = (i - 1) * n + j, b = (i - 1) * n + (j + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); }
  });
  if (o.cap) for (const [s, f] of [[0, 1], [(P.length - 1) * n, 0]]) for (let j = 1; j < n - 1; j++) idx.push(s, ...(f ? [s + j + 1, s + j] : [s + j, s + j + 1]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return k.geo(slot, g, null, o);
}
export const rod = (k, slot, a, b, r, n = 4, o) => tube(k, slot, [a, b], r, n, o);
export const ring = (k, slot, x, y, z, R, r, n = 12, m = 4, o = {}) => { const g = new THREE.TorusGeometry(R, r, m, n), M = new THREE.Matrix4(); if (o.flat) M.makeRotationX(Math.PI / 2); if (o.side) M.makeRotationY(Math.PI / 2); M.setPosition(x, y, z); return k.geo(slot, g, M, o); };
// Turned shape: profile [[radius, y], ...] bottom to top
export const lathe = (k, slot, prof, seg = 10, x = 0, y = 0, z = 0, o = {}) => k.geo(slot, new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg), new THREE.Matrix4().makeTranslation(x, y, z), o);
export const ball = (k, slot, x, y, z, r, a = 8, b = 6, o = {}) => k.geo(slot, new THREE.SphereGeometry(r, a, b), new THREE.Matrix4().makeTranslation(x, y, z), o);
export const icos = (k, slot, x, y, z, r, o = {}) => k.geo(slot, new THREE.IcosahedronGeometry(r, 0), new THREE.Matrix4().makeTranslation(x, y, z), o);

// Horizontal rectangle ring (ch: corner chamfer) and lofted solid between such rings (flat shaded)
export const rect = (x, y, z, hw, hd = hw, ch = 0) => ch ? [[-hw, hd - ch], [-hw + ch, hd], [hw - ch, hd], [hw, hd - ch], [hw, -hd + ch], [hw - ch, -hd], [-hw + ch, -hd], [-hw, -hd + ch]].map(([a, b]) => [x + a, y, z + b]) : [[x - hw, y, z + hd], [x + hw, y, z + hd], [x + hw, y, z - hd], [x - hw, y, z - hd]];
export function loft(k, slot, rings, o = {}) {
  for (let i = 1; i < rings.length; i++) { const A = rings[i - 1], B = rings[i], n = A.length; for (let j = 0; j < n; j++) k.quad(slot, A[j], A[(j + 1) % n], B[(j + 1) % n], B[j], o); }
  if (o.top !== false) { const T = rings.at(-1); for (let j = 1; j < T.length - 1; j++) k.tri(slot, T[0], T[j], T[j + 1], o); } if (o.bottom) { const T = rings[0]; for (let j = 1; j < T.length - 1; j++) k.tri(slot, T[0], T[j + 1], T[j], o); } return k;
}
// Slab with holes: outline and holes are [[u,v],...]; runs from z0 to z1 in the local frame (u = x, v = y)
export function slab(k, slot, outline, holes, z0, z1, o = {}) {
  const S = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b))); for (const h of holes || []) S.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b)))); return k.geo(slot, new THREE.ExtrudeGeometry(S, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 }), new THREE.Matrix4().makeTranslation(0, 0, z0), o);
}
// Same, but the slab stands across the road: u = z, v = y, thickness along x. (at() turned by 90 deg: local x = -z)
export const slabX = (k, slot, outline, holes, x0, x1, o) => { k.at(0, 0, 0, Math.PI / 2, () => slab(k, slot, outline.map(([a, b]) => [-a, b]).reverse(), (holes || []).map((h) => h.map(([a, b]) => [-a, b]).reverse()), x0, x1, o)); return k; };
// Arch openings as point lists: pointed (rad > .5 times the width) or round (rad = .5)
export function archPts(cx, w, y0, ys, rad = .5, n = 6) { const R = rad * w, A = Math.acos((R - w / 2) / R), p = [[cx + w / 2, y0]]; for (let i = 0; i <= n; i++) { const t = A * i / n; p.push([cx + w / 2 - R + R * Math.cos(t), ys + R * Math.sin(t)]); } for (let i = n - (rad === .5 ? 1 : 1); i >= 0; i--) { const t = A * i / n; p.push([cx - w / 2 + R - R * Math.cos(t), ys + R * Math.sin(t)]); } p.push([cx - w / 2, y0]); return p; }
// Raised moulding along a polyline (local xy), standing from z0 out to z1, on the outer side of an arch point list
export function band(k, slot, pts, w, z0, z1, o = {}) { const N = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] + (b[1] - a[1]) / l * w, p[1] - (b[0] - a[0]) / l * w]; }); for (let i = 1; i < pts.length; i++) { const [a, b, c, d] = [pts[i - 1], pts[i], N[i], N[i - 1]]; k.quad(slot, [...d, z1], [...c, z1], [...b, z1], [...a, z1], o); k.quad(slot, [...d, z0], [...c, z0], [...c, z1], [...d, z1], o); k.quad(slot, [...a, z1], [...b, z1], [...b, z0], [...a, z0], o); } return k; }
// Two-sided flat strip between two points in the local xy plane (wires, mesh, thin flats)
export function flat(k, slot, a, b, t, o = {}) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = -(b[1] - a[1]) / l * t / 2, v = (b[0] - a[0]) / l * t / 2, z = a[2] || 0, q = [[a[0] - u, a[1] - v, z], [b[0] - u, b[1] - v, z], [b[0] + u, b[1] + v, z], [a[0] + u, a[1] + v, z]]; k.quad(slot, ...q, o); if (!o.one) k.quad(slot, ...q.reverse(), o); return k; }
export const plate = (k, slot, x0, y0, x1, y1, z, o = {}) => { k.quad(slot, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], o); return k.quad(slot, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], { ...o, ...(o.back || {}) }); };
// Flat polygon facing +z (convex, counter-clockwise)
export const poly = (k, slot, pts, z, o) => { for (let i = 1; i < pts.length - 1; i++) k.tri(slot, [...pts[0], z], [...pts[i], z], [...pts[i + 1], z], o); return k; };
export const ngon = (n, r, x = 0, y = 0, ph = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos(ph + TAU * i / n) * r, y + Math.sin(ph + TAU * i / n) * r]);

// Stroke lettering, facing +z: each glyph is polylines on a 4 x 6 grid
const F = {
  A: '0004264440 0242', B: '00063645443303 3342413000', C: '4536160501103041', D: '00062644422000', E: '46060040 0333', F: '460600 0333', G: '45361605011030414323', H: '0006 4046 0343', I: '2026', J: '4641301001', K: '0006 460340', L: '060040', M: '0006234640', N: '00064046',
  O: '103041453616050110', P: '00063645443303', Q: '103041453616050110 2240', R: '00063645443303 2340', S: '453616050413334241301001', T: '0646 2620', U: '060110304146', V: '062046', W: '0610233046', X: '0046 0640', Y: '062346 2320', Z: '06460040',
  0: '103041453616050110', 1: '152620 1030', 2: '05163645440040', 3: '05163645443313 334241301001', 4: '30360242', 5: '460604344341301001', 6: '4536160501103041423303', 7: '064620', 8: '13334445361605041302011030414233', 9: '0110304145361605041343', '-': '1333', '.': '2021', '/': '0046', ':': '2122 2425',
};
export function text(k, str, x, y, z, h, o = {}) {
  if (k.far) return k; const s = h / 6, gap = 5.6 * s, t = o.t || h * .15, W = str.length * gap - 1.6 * s; let q = x - (o.left ? 0 : W / 2);
  for (const c of str) { for (const st of (F[c] || '').split(' ')) for (let i = 0; i + 3 < st.length; i += 2) { const a = [q + st[i] * s, y + st[i + 1] * s, z], b = [q + st[i + 2] * s, y + st[i + 3] * s, z], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = t * .42 / l; flat(k, o.slot || 'paint', [a[0] - (b[0] - a[0]) * e, a[1] - (b[1] - a[1]) * e, z], [b[0] + (b[0] - a[0]) * e, b[1] + (b[1] - a[1]) * e, z], t, { col: o.col || '#ffffff', one: true }); } q += gap; } return k;
}
