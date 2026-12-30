// What he can feel about himself. Everything here is measured from the simulation, nothing
// is scheduled: tilt, joint angles and speeds, centre of mass, where he is about to fall
// (the capture point) against each foot, and how hard each foot presses on the ground.
//
// observe() must stay number-for-number the same as observe() in train/env.cpp: it is the
// sense he was trained with. test/parity.mjs checks that.

export const NA = 23;            // muscles the brain drives (the neck is separate)
export const NOBS = 128;
export const H_STAND = 0.945;    // pelvis height when standing
export const SUB = 4;            // physics steps per decision
export const PRESS = 6;          // what the engine measures on each part of him: the force on it (3) and where on it that is (3)
const SCANX = [-0.3, -0.1, 0.1, 0.25, 0.4, 0.55, 0.7, 0.9];
const SCANY = [0.2, 0, -0.2];

const NEUTRAL = { hip_pitch: -0.15, knee: 0.3, ankle_pitch: -0.15, shoulder_roll: 0.12, elbow: -0.25 };
const SCALE = {
  walk: { waist_yaw: .25, waist_roll: .2, waist_pitch: .25, hip_yaw: .3, hip_roll: .3, hip_pitch: .5, knee: .5, ankle_pitch: .4, ankle_roll: .25, shoulder_pitch: .4, shoulder_roll: .25, shoulder_yaw: .25, elbow: .4 },
  getup: { waist_yaw: .35, waist_roll: .3, waist_pitch: .6, hip_yaw: .4, hip_roll: .5, hip_pitch: 1, knee: 1, ankle_pitch: .5, ankle_roll: .3, shoulder_pitch: 1.2, shoulder_roll: .9, shoulder_yaw: .7, elbow: 1 },
};
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Ground heights of the fixed level, sampled once by casting rays down. */
export class GroundMap {
  constructor(n = 900, res = 0.04) { this.n = n; this.res = res; this.h = new Float32Array(n * n); this.extra = null; }
  build(top) {
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.n; j++) this.h[i * this.n + j] = top((i - this.n / 2) * this.res, (j - this.n / 2) * this.res);
    return this;
  }
  /** eyes: whose eyes the loose things have to have been seen by; left out, all of them count */
  at(x, y, eyes) {
    const i = Math.floor(x / this.res + this.n / 2 + 0.5), j = Math.floor(y / this.res + this.n / 2 + 0.5);
    const g = i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.h[i * this.n + j];
    return this.extra ? Math.max(g, this.extra(x, y, eyes)) : g;
  }
}

/** the box round everything solid on body b, in its own frame: its middle and half its size (m). For a round part that is the egg that just fits in it */
function hull(m, b) {
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let g = m.body_geomadr[b], n = g + m.body_geomnum[b]; g < n; g++) if (m.geom_contype[g]) {
    const mesh = m.geom_dataid[g];
    const [w, x, y, z] = m.geom_quat.subarray(4 * g, 4 * g + 4), R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
    if (mesh >= 0) { for (let i = 3 * m.mesh_vertadr[mesh], end = i + 3 * m.mesh_vertnum[mesh]; i < end; i += 3) R.forEach((r, k) => { const v = m.geom_pos[3 * g + k] + r[0] * m.mesh_vert[i] + r[1] * m.mesh_vert[i + 1] + r[2] * m.mesh_vert[i + 2]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); continue; }
    R.forEach((r, k) => { const h = r.reduce((q, v, i) => q + Math.abs(v) * m.geom_aabb[6 * g + 3 + i], 0), p = m.geom_pos[3 * g + k]; lo[k] = Math.min(lo[k], p - h); hi[k] = Math.max(hi[k], p + h); });
  } return { mid: lo.map((v, k) => (v + hi[k]) / 2), half: lo.map((v, k) => (hi[k] - v) / 2) };
}

/** Ids and constants of the body inside a model, found once by name. */
export function anatomy(mj, m, tag = '') {
  const O = mj.mjtObj, id = (t, s) => mj.mj_name2id(m, t.value ?? t, tag + s);
  const A = { names: [], qadr: [], dadr: [], lo: [], hi: [], tmax: [], neutral: [], scale: { walk: [], getup: [] } };
  const trn = m.actuator_trnid, qa = m.jnt_qposadr, da = m.jnt_dofadr, rg = m.jnt_range, fr = m.actuator_forcerange;
  A.act0 = id(O.mjOBJ_ACTUATOR, 'waist_yaw'); { const s = id(O.mjOBJ_SENSOR, 'press_pelvis'); A.press0 = s < 0 ? 0 : m.sensor_adr[s]; }
  for (let i = 0; i < NA + 2; i++) {
    const a = A.act0 + i, name = mj.mj_id2name(m, O.mjOBJ_ACTUATOR.value, a).slice(tag.length), base = name.replace(/_[LR]$/, ''), j = trn[2 * a];
    A.names.push(name); A.qadr.push(qa[j]); A.dadr.push(da[j]); A.lo.push(rg[2 * j]); A.hi.push(rg[2 * j + 1]); A.tmax.push(fr[2 * a + 1]);
    A.neutral.push(NEUTRAL[base] ?? 0); A.scale.walk.push(SCALE.walk[base] ?? 0); A.scale.getup.push(SCALE.getup[base] ?? 0);
  }
  const body = (n) => id(O.mjOBJ_BODY, n), site = (n) => id(O.mjOBJ_SITE, n);
  Object.assign(A, {
    pelvis: body('pelvis'), chest: body('chest'), head: body('head'), feet: [body('foot_L'), body('foot_R')], hands: [body('hand_L'), body('hand_R')], shoulders: [body('uparm_L'), body('uparm_R')],
    soles: [site('sole_L'), site('sole_R')], palms: [site('palm_L'), site('palm_R')],
    parts: ['pelvis', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'belly', 'chest', 'head', 'uparm_L', 'forearm_L', 'hand_L', 'uparm_R', 'forearm_R', 'hand_R'],
    root: qa[id(O.mjOBJ_JOINT, 'root')], rootV: da[id(O.mjOBJ_JOINT, 'root')],
  });
  A.partIds = A.parts.map(body); A.hull = A.partIds.map((b) => hull(m, b));
  // the hands' own muscles and finger bones, [left, right]
  const both = (t, n) => ['L', 'R'].map((s) => id(t, `${n}_${s}`)); A.small = {}; A.bones = {};
  for (const n of ['wrist', 'twist', 'bend', 'index', 'middle', 'ring', 'little', 'thumb']) A.small[n] = both(O.mjOBJ_ACTUATOR, n);
  for (const n of ['index', 'middle', 'ring', 'little', 'thumb']) { const j = [both(O.mjOBJ_JOINT, n), both(O.mjOBJ_JOINT, n + '2')], b = [both(O.mjOBJ_BODY, n), both(O.mjOBJ_BODY, n + '2')]; A.bones[n] = [0, 1].map((s) => [0, 1].map((k) => ({ q: qa[j[k][s]], v: da[j[k][s]], lo: rg[2 * j[k][s]], hi: rg[2 * j[k][s] + 1], body: b[k][s] }))); }
  A.weight = m.body_subtreemass[A.pelvis] * 9.81;
  return A;
}

/** Measure the body. V holds live views of the simulation arrays. */
export function feel(V, A, ground, out = {}) {
  const q = V.qpos, r = A.root, P = 9 * A.pelvis, R = V.xmat, v = V.qvel, rv = A.rootV;
  const w = q[r + 3], x = q[r + 4], y = q[r + 5], z = q[r + 6];
  let c = 1 - 2 * (y * y + z * z), s = 2 * (x * y + w * z); const l = Math.hypot(c, s);
  if (l < 1e-6) { c = 1; s = 0; } else { c /= l; s /= l; }
  const H = (a, b, k) => [c * a + s * b, -s * a + c * b, k];
  out.c = c; out.s = s; out.yaw = Math.atan2(s, c);
  out.x = q[r]; out.y = q[r + 1]; out.z = q[r + 2];
  out.grav = [-R[P + 6], -R[P + 7], -R[P + 8]];
  out.w = [v[rv + 3], v[rv + 4], v[rv + 5]];
  out.pup = H(R[P + 2], R[P + 5], R[P + 8]);
  out.v = H(v[rv], v[rv + 1], v[rv + 2]);
  const k = 3 * A.pelvis, com = V.subtree_com, cv = V.subtree_linvel;
  out.com = [com[k], com[k + 1], com[k + 2]];
  out.comv = H(cv[k], cv[k + 1], cv[k + 2]);
  out.gnd = 0; out.foot = []; out.cap = []; out.sole = [];
  const w0 = Math.sqrt(9.81 / 0.95);
  for (let f = 0; f < 2; f++) {
    const a = 3 * A.soles[f], sx = V.site_xpos[a], sy = V.site_xpos[a + 1], sz = V.site_xpos[a + 2];
    const p = H(sx - com[k], sy - com[k + 1], sz - com[k + 2]);
    out.sole.push([sx, sy, sz]); out.foot.push(p); out.gnd += 0.5 * ground.at(sx, sy);
    out.cap.push([out.comv[0] / w0 - p[0], out.comv[1] / w0 - p[1]]);
  }
  // capture point on the ground, in the world: put a foot there and he stops falling
  out.fallTo = [com[k] + cv[k] / w0, com[k + 1] + cv[k + 1] / w0];
  const C = 9 * A.chest; out.up = H(R[C + 2], R[C + 5], R[C + 8]);
  out.h = out.z - out.gnd;
  return out;
}

export function observe(V, A, ground, f, mind, o) {
  let k = 0; const q = V.qpos, v = V.qvel;
  for (let i = 0; i < 3; i++) o[k++] = f.grav[i];
  for (let i = 0; i < 3; i++) o[k++] = clamp(f.w[i] * 0.25, -5, 5);
  for (let i = 0; i < 3; i++) o[k++] = clamp(f.v[i], -8, 8);
  for (let i = 0; i < NA; i++) o[k++] = q[A.qadr[i]] - A.neutral[i];
  for (let i = 0; i < NA; i++) o[k++] = clamp(v[A.dadr[i]] * 0.05, -5, 5);
  for (let i = 0; i < NA; i++) o[k++] = mind.act[i];
  const c = mind.cmd; o[k++] = c[0]; o[k++] = c[1]; o[k++] = c[2]; o[k++] = c[3] * 3; o[k++] = c[4];
  o[k++] = clamp(f.h - H_STAND, -1.2, 1);
  for (let i = 0; i < 3; i++) o[k++] = clamp(f.comv[i], -8, 8);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) o[k++] = f.foot[j][i];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) o[k++] = clamp(f.cap[j][i], -3, 3);
  for (let j = 0; j < 2; j++) o[k++] = clamp(mind.load[j] / A.weight, 0, 3);
  for (let i = 0; i < 3; i++) o[k++] = f.up[i];
  o[k++] = mind.armBusy[0] ? 1 : 0; o[k++] = mind.armBusy[1] ? 1 : 0;
  for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) {
    const x = f.x + f.c * SCANX[a] - f.s * SCANY[b], y = f.y + f.s * SCANX[a] + f.c * SCANY[b];
    o[k++] = clamp((ground.at(x, y) - f.gnd) * 3, -2, 2);
  }
  return o;
}
