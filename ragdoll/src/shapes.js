// Smooth pictures of a body's own colliders, for characters without corners. Size, place and
// direction come from the physics model, so what you see is what bumps into things. The one thing
// the engine does not know is a taper of a few millimetres: that is in the model file's `user` numbers.
import * as THREE from 'three';

const CAPSULE = 3, ELLIPSOID = 4, BOX = 6, MESH = 7, TAU = Math.PI * 2;

/** a closed skin round the z axis. at(s, t): point for s 0..1 from bottom to top and angle t; its normals come from how it bends */
function skin(at, rows, round) {
  const pos = [], nor = [], idx = [], e = 1e-3, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= round; j++) {
    const s = i / rows, t = (j / round) * TAU, q = Math.min(1 - 2 * e, Math.max(2 * e, s)), u = sub(at(q + e, t), at(q - e, t)), v = sub(at(q, t + e), at(q, t - e));
    const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1; pos.push(...at(s, t)); nor.push(n[0] / l, n[1] / l, n[2] / l);
    if (i < rows && j < round) { const a = i * (round + 1) + j, b = a + round + 1; if (i) idx.push(a, a + 1, b + 1); if (i < rows - 1) idx.push(a, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** a ball stretched three ways */
const egg = ([a, b, c], k = 1) => skin((s, t) => { const h = -Math.cos(s * Math.PI), w = Math.sin(s * Math.PI); return [a * w * Math.cos(t), b * w * Math.sin(t), c * h]; }, Math.round(16 * k), Math.round(28 * k));

/** two balls and the cone that just touches both: radius r0 at z = -half, r1 at z = +half */
function rod(r0, r1, half, k = 1) {
  const lean = Math.asin((r0 - r1) / (2 * half)), n = Math.round(7 * k), ring = [];      // where the cone leaves the balls
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + ((lean + Math.PI / 2) * i) / n; ring.push([r0 * Math.cos(a), -half + r0 * Math.sin(a), a]); }
  for (let i = 0; i <= n; i++) { const a = lean + ((Math.PI / 2 - lean) * i) / n; ring.push([r1 * Math.cos(a), half + r1 * Math.sin(a), a]); }
  const g = skin((s, t) => { const [r, z] = ring[Math.round(s * (2 * n + 1))]; return [r * Math.cos(t), r * Math.sin(t), z]; }, 2 * n + 1, Math.round(20 * k)), N = g.attributes.normal, w = Math.round(20 * k) + 1;
  for (let i = 0; i < N.count; i++) { const a = ring[(i / w) | 0][2], t = ((i % w) / (w - 1)) * TAU; N.setXYZ(i, Math.cos(a) * Math.cos(t), Math.cos(a) * Math.sin(t), Math.sin(a)); }
  return g;
}

/** a box with round edges of radius r; drop: how much lower its front is than its back; hang: how much further down it goes */
function pillow([hx, hy, hz], r, drop = 0, hang = 0) {
  hz += hang / 2; const h = [hx, hy, hz];
  r = Math.min(r, ...h); const n = r > 0.012 ? 10 : 6, g = new THREE.BoxGeometry(2, 2, 2, n, n, n), P = g.attributes.position, N = g.attributes.normal; g.deleteAttribute('uv');
  for (let i = 0; i < P.count; i++) {
    const c = [P.getX(i), P.getY(i), P.getZ(i)].map((v, k) => { const in_ = h[k] - r, u = Math.abs(v), edge = 0.6; return [Math.sign(v) * (u < edge ? (u / edge) * in_ : in_), u < edge ? 0 : (Math.sign(v) * (u - edge)) / (1 - edge)]; });      // the outer part of every face goes round the edge
    const out = c.map((q) => Math.tan((q[1] * Math.PI) / 4)), l = Math.hypot(...out) || 1, m = out.map((v) => v / l), p = c.map((q, k) => q[0] + m[k] * r);
    if (drop) { const t = (p[2] + hz) / (2 * hz), f = drop * (0.5 - (p[0] + hx) / (2 * hx)), up = m[2] / (1 + f / (2 * hz)); m[0] += (t * drop * up) / (2 * hx); m[2] = up; p[2] += t * f; const q = Math.hypot(...m); m.forEach((v, k) => { m[k] = v / q; }); }
    P.setXYZ(i, p[0], p[1], p[2] - hang / 2); N.setXYZ(i, ...m);
  }
  return g;
}

/** a hull the way the engine has it */
function hull(m, k) {
  const g = new THREE.BufferGeometry(), v = 3 * m.mesh_vertadr[k], f = 3 * m.mesh_faceadr[k]; g.setAttribute('position', new THREE.Float32BufferAttribute(m.mesh_vert.slice(v, v + 3 * m.mesh_vertnum[k]), 3)); g.setIndex([...m.mesh_face.subarray(f, f + 3 * m.mesh_facenum[k])]); g.computeVertexNormals(); return g;
}

/** one mesh for everything solid on body b of model m, in the body's own frame. k: how fine */
export function solid(m, b, k = 1) {
  const all = [], T = m.geom_type, S = m.geom_size, U = m.geom_user, nu = m.nuser_geom;
  for (let g = m.body_geomadr[b], end = g + m.body_geomnum[b]; g < end; g++) {
    const s = [S[3 * g], S[3 * g + 1], S[3 * g + 2]], u = [0, 1, 2].map((i) => (i < nu ? U[nu * g + i] : 0)), fine = k * Math.min(1, Math.max(0.5, 0.35 + 9 * s[0])); if ((u[0] < 0 && T[g] === BOX) || u[0] === 9) continue;      // 9: an eyeball (skin.js)
    const shape = T[g] === MESH ? hull(m, m.geom_dataid[g]) : T[g] === CAPSULE ? rod(u[1] || s[0], u[0] || s[0], s[1], fine) : T[g] === BOX ? pillow(s, u[0] || 0.004, u[1], u[2]) : egg(T[g] === ELLIPSOID ? s : [s[0], s[0], s[0]], fine);
    const q = 4 * g, p = 3 * g, Q = m.geom_quat, P = m.geom_pos; shape.applyQuaternion(new THREE.Quaternion(Q[q + 1], Q[q + 2], Q[q + 3], Q[q])); shape.translate(P[p], P[p + 1], P[p + 2]); all.push(shape);
  }
  const out = new THREE.BufferGeometry(), pos = [], nor = [], idx = []; let n = 0;
  for (const g of all) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; g.dispose(); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}

/** soft, matte shading: darker where a surface turns away from you or down, so rolls and joints read as round without any lines */
export function velvet(mat) {
  mat.flatShading = false; mat.roughness = 0.9;
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `
    float away = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), down = .5 - .5 * (vec4(normal, 0.) * viewMatrix).y;
    diffuseColor.rgb *= 1.3 * (1. - .62 * away * away) * (1. - .5 * down);
    #include <lights_physical_fragment>`); };
  return mat;
}
