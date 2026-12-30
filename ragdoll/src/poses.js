// Poses made up on the spot. Nothing here is stored: every target is worked out from where his
// body and the thing he is dealing with are right now, fifty times a second.
import { NA } from './senses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Limbs {
  constructor(mj, m, d, A) { Object.assign(this, { mj, m, d, A }); this.jac = new mj.DoubleBuffer(3 * m.nv); this.lean = [[0, 0, 0, 0], [0, 0, 0, 0]]; this.who = [null, null]; const n = m.actuator_gainprm.length / m.nu; this.kp = [0, 1, 2, 3].map((k) => m.actuator_gainprm[(A.act0 + 15 + k) * n]); }

  /**
   * Which angles would take a palm towards a point, from where the arm really is now. Steers by
   * the palm's Jacobian, and leans into it (a slow integral) when something holds the arm back.
   * who: whoever is using the arm; a new user starts with a clean slate. most: effort, as how far
   * the target may run ahead of the joint (rad). push: a force to lean on it with (N, in the world). elbow: how far out to the side the upper arm would like to be (rad).
   */
  reach(V, s, to, who, { eager = 1, most = 0.7, hold = 1, push = null, elbow = 0 } = {}) {
    const { mj, m, d, A } = this, nv = m.nv, S = 3 * A.palms[s], e = [0, 1, 2].map((k) => clamp(to[k] - V.site_xpos[S + k], -0.22 * eager, 0.22 * eager));
    const I = this.lean[s]; if (this.who[s] !== who) { this.who[s] = who; I.fill(0); }
    mj.mj_jacSite(m, d, this.jac, null, A.palms[s]); const J = this.jac.GetView(), cols = [0, 1, 2, 3].map((k) => A.dadr[15 + 4 * s + k]);
    const j = [0, 1, 2].map((r) => cols.map((c) => J[r * nv + c])), M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => j[r][0] * j[c][0] + j[r][1] * j[c][1] + j[r][2] * j[c][2] + j[r][3] * j[c][3] + (r === c ? 0.012 : 0)));
    const y = solve3(M, e), out = [];
    for (let k = 0; k < 4; k++) {
      const i = 15 + 4 * s + k, q = V.qpos[A.qadr[i]], dq = j[0][k] * y[0] + j[1][k] * y[1] + j[2][k] * y[2];
      I[k] = clamp(0.995 * I[k] + 0.05 * eager * hold * clamp(dq, -0.5, 0.5), -most, most);
      const lean = push ? (j[0][k] * push[0] + j[1][k] * push[1] + j[2][k] * push[2]) / this.kp[k] : 0;            // the torque that makes that force, as a target that far off
      out.push(clamp(q + clamp(0.9 * eager * dq, -most, most) + I[k] + 0.05 * (A.neutral[i] - q) + (elbow && k === 1 ? 0.3 * (elbow - q) : 0), A.lo[i] - 0.2, A.hi[i] + 0.2) + lean);
    }
    return out;
  }

  /**
   * Shoulder and elbow angles that would put a palm on a point, worked out from the lengths of the
   * arm. Many elbow positions would do; he takes the one that suits his joints, keeps the elbow
   * roughly down and out, and is not far from where the arm is now.
   */
  point(V, s, to, { elbow = [-0.3, 0.6, -0.75], stiff = 1 } = {}) {
    const A = this.A, c = 9 * A.chest, R = V.xmat, X = V.xpos, sh = 3 * A.shoulders[s], sg = s ? -1 : 1, L1 = 0.28, L2 = 0.31, r = [to[0] - X[sh], to[1] - X[sh + 1], to[2] - X[sh + 2]];
    let t = [0, 1, 2].map((k) => R[c + k] * r[0] + R[c + 3 + k] * r[1] + R[c + 6 + k] * r[2]); const l = Math.hypot(...t) || 1e-6, d = clamp(l, 0.14, 0.592), n = t.map((v) => v / l);
    const e = -Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1)), ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), now = [0, 1, 2, 3].map((k) => V.qpos[A.qadr[15 + 4 * s + k]]);
    const pole = [elbow[0], elbow[1] * sg, elbow[2]], dp = dot(pole, n); let u = pole.map((v, k) => v - dp * n[k]); const ul = Math.hypot(...u) || 1; u = u.map((v) => v / ul); const w = cross(n, u); let best = null, bc = 1e9;
    const [n0, n1, n2] = n, [u0, u1, u2] = u, [w0, w1, w2] = w, i0 = 15 + 4 * s, { lo, hi } = A, over = (k, v) => 6 * Math.max(0, lo[i0 + k] - v, v - hi[i0 + k]) + 0.12 * Math.abs(v - now[k]);      // plain numbers: this runs hundreds of times a second
    for (let h = -5; h <= 6; h++) {
      const a = h * 0.5236, c1 = Math.cos(a), s1 = Math.sin(a), E0 = n0 * ca + (u0 * c1 + w0 * s1) * sa, E1 = n1 * ca + (u1 * c1 + w1 * s1) * sa, E2 = n2 * ca + (u2 * c1 + w2 * s1) * sa, F0 = (n0 * d - E0 * L1) / L2, F1 = (n1 * d - E1 * L1) / L2, F2 = (n2 * d - E2 * L1) / L2, z0 = -E0, z1 = -E1, z2 = -E2, fz = F0 * z0 + F1 * z1 + F2 * z2;
      let x0 = F0 - fz * z0, x1 = F1 - fz * z1, x2 = F2 - fz * z2; const xl = Math.hypot(x0, x1, x2); if (xl < 1e-4) [x0, x1, x2] = Math.abs(z1) < 0.9 ? cross([0, 1, 0], [z0, z1, z2]) : [1, 0, 0]; else { x0 /= xl; x1 /= xl; x2 /= xl; } const y1 = z2 * x0 - z0 * x2;        // axes of the upper arm: x, y and z
      const roll = -Math.asin(clamp(z1, -1, 1)), pitch = Math.atan2(z0, z2), yaw = Math.atan2(x1, y1);
      for (let other = 0; other < 2; other++) {
        const q0 = other ? wrap(pitch + Math.PI) : pitch, q2 = (other ? wrap(yaw + Math.PI) : yaw) * sg; let q1 = other ? Math.PI - roll * sg : roll * sg; if (q1 > Math.PI) q1 -= 2 * Math.PI;
        const cost = 0.25 * Math.abs(h) * 0.52 + over(0, q0) + over(1, q1) + over(2, q2) + over(3, e); if (cost < bc) { bc = cost; best = [q0, q1, q2, e]; }
      }
    }
    const I = this.lean[s]; if (this.who[s] !== 'point') { this.who[s] = 'point'; I.fill(0); }
    return best.map((q, k) => { const i = 15 + 4 * s + k, v = clamp(q, A.lo[i], A.hi[i]); I[k] = stiff ? clamp(0.97 * I[k] + 0.06 * stiff * clamp(v - now[k], -0.4, 0.4), -0.5, 0.5) : 0; return v + I[k]; });        // leans into whatever holds the arm back, its own weight included
  }

  /** that spot, moved out to his skin if he is round there */
  skin(part, at) { const A = this.A, { mid, half } = A.hull[A.parts.indexOf(part)]; if (!A.soft) return at; const r = at.map((v, k) => (v - mid[k]) / half[k]), l = Math.hypot(...r) || 1; return r.map((v, k) => mid[k] + (v / l) * half[k]); }

  /** a spot on his skin that he felt (contacts.js), wherever that part of him is now, and which way is out there */
  spot(V, part, at) {
    const A = this.A, i = A.parts.indexOf(part), b = A.partIds[i], { mid, half } = A.hull[i], X = V.xpos, R = V.xmat, world = (v) => [0, 1, 2].map((k) => R[9 * b + 3 * k] * v[0] + R[9 * b + 3 * k + 1] * v[1] + R[9 * b + 3 * k + 2] * v[2]); at ||= mid;
    let face = 0, most = -1; const r = at.map((v, k) => (v - mid[k]) / half[k]), p = world(at).map((v, k) => X[3 * b + k] + v); if (A.soft) { const q = r.map((v, k) => v / half[k]), l = Math.hypot(...q); return { p, n: world(l > 1e-6 ? q.map((v) => v / l) : [1, 0, 0]) }; } r.forEach((v, k) => { if (Math.abs(v) > most) { most = Math.abs(v); face = k; } });
    return { p, n: world([0, 1, 2].map((k) => (k === face ? Math.sign(r[k]) || 1 : 0))) };
  }

  /** neck angles that point the face at a spot in the world */
  look(V, f, at) {
    const H = 3 * this.A.head, C = 9 * this.A.chest, R = V.xmat, r = [0, 1, 2].map((k) => at[k] - V.xpos[H + k]), l = Math.hypot(...r) || 1;
    const c = [0, 1, 2].map((k) => (R[C + k] * r[0] + R[C + 3 + k] * r[1] + R[C + 6 + k] * r[2]) / l);        // in the chest's own frame
    return [clamp(Math.atan2(c[1], c[0]), -1.15, 1.15), clamp(-Math.asin(clamp(c[2] - 0.05, -1, 1)), -0.6, 0.6)];
  }
}

export function solve3(M, b) {
  const [a, c, d] = M, det = a[0] * (c[1] * d[2] - c[2] * d[1]) - a[1] * (c[0] * d[2] - c[2] * d[0]) + a[2] * (c[0] * d[1] - c[1] * d[0]);
  const D = (p, q, r) => p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  const rep = (i) => M.map((r, k) => r.map((v, j) => (j === i ? b[k] : v)));
  return [0, 1, 2].map((i) => D(...rep(i)) / det);
}
export const NECK = [NA, NA + 1];
