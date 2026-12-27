// Plain geometry about the things around him: how big, how far, where is the nearest spot.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** where a thing is, or where he believes it is (belief.js) */
export const place = (V, o) => o.at || ({ p: V.xpos.subarray(3 * o.id, 3 * o.id + 3), R: V.xmat.subarray(9 * o.id, 9 * o.id + 9) });
/** linear velocity of a thing's centre, in the world */
export const speedOf = (V, o) => (o.dadr != null ? [V.qvel[o.dadr], V.qvel[o.dadr + 1], V.qvel[o.dadr + 2]] : o.vel ? o.vel(V) : [0, 0, 0]);

/** half-width of a thing along a direction */
export function extent(V, o, dir) {
  if (o.kind === 'ball') return o.r;
  const { R } = place(V, o); let e = 0;
  for (let k = 0; k < 3; k++) e += o.s[k] * Math.abs(R[k] * dir[0] + R[3 + k] * dir[1] + R[6 + k] * dir[2]);
  return e;
}

/** how far a point is from a box given by centre, rotation and half sizes; negative inside */
export function gapBox(p, R, s, x) {
  const r = [x[0] - p[0], x[1] - p[1], x[2] - p[2]]; let d = 0, inside = -9;
  for (let k = 0; k < 3; k++) { const l = Math.abs(R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2]) - s[k]; if (l > 0) d += l * l; inside = Math.max(inside, l); }
  return d > 0 ? Math.sqrt(d) : inside;
}
export function gap(V, o, x) {
  const { p, R } = place(V, o); if (o.kind === 'ball') return Math.hypot(x[0] - p[0], x[1] - p[1], x[2] - p[2]) - o.r;
  if (o.parts) return Math.min(...o.parts.map((q) => gapBox([0, 1, 2].map((k) => p[k] + R[3 * k] * q.p[0] + R[3 * k + 1] * q.p[1] + R[3 * k + 2] * q.p[2]), R, q.s, x)));          // a machine made of several boxes
  return gapBox(p, R, o.s, x);
}

/** nearest point of a box to x (x itself when inside) */
export function nearest(p, R, s, x) {
  const r = [x[0] - p[0], x[1] - p[1], x[2] - p[2]], l = [0, 1, 2].map((k) => clamp(R[k] * r[0] + R[3 + k] * r[1] + R[6 + k] * r[2], -s[k], s[k]));
  return [0, 1, 2].map((k) => p[k] + R[3 * k] * l[0] + R[3 * k + 1] * l[1] + R[3 * k + 2] * l[2]);
}
/** a spot just under the surface of a thing, straight in from x */
export function into(V, o, x, deep) {
  const { p, R } = place(V, o); let n;
  if (o.kind === 'ball') { const r = [x[0] - p[0], x[1] - p[1], x[2] - p[2]], l = Math.hypot(...r) || 1; n = r.map((v) => (v / l) * o.r - v); } else n = nearest(p, R, o.s, x).map((v, k) => v - x[k]);
  const l = Math.hypot(...n); return l < 1e-4 ? [...x] : x.map((v, k) => v + n[k] * (1 + deep / l));
}
