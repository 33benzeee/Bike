// Staying on his feet. Turns orders (go there, crouch, back off) into the few plain numbers his
// walking brain takes, and lets that brain set a target for every joint. Where to step, when to
// shift weight and what to do about a shove is up to the brain: it only has its senses to go on.
import { NA } from './senses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// far gone: how far his upright leans (rad), how slowly it wanders (s), how late his senses are (s), how far off his course is (rad)
export const DRUNK = { tilt: 0.1, slow: 2, late: 0.05, veer: 0.8 };
const FELT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 84, 85, 86];      // tilt, turning, drifting

export class Balance {
  constructor(A, brain) { Object.assign(this, { A, brain, wobble: 0, slip: 0, was: null, drift: new Float64Array(8), tilt: new Float64Array(3), late: [], veer: 0 }); }

  /** how close he is to losing it: how far the spot he is falling towards has left his feet, 0 fine .. 1 going over */
  feel(f, mind, dt, X) {
    this.tick = (this.tick || 0) + 1;
    // a foot with weight on it that keeps sliding: he feels it go
    const at = this.A.feet.map((b) => [X[3 * b], X[3 * b + 1]]); let s = 0; if (this.was) for (let k = 0; k < 2; k++) if (mind.load[k] > 120) s = Math.max(s, Math.hypot(at[k][0] - this.was[k][0], at[k][1] - this.was[k][1]) / dt); this.was = at;
    this.slip += clamp(clamp((s - 0.8) / 0.8, 0, 1) - this.slip, -2 * dt, 7 * dt);
    const c = mind.cmd, x = 0.5 * (f.cap[0][0] + f.cap[1][0]) - c[0] / 3.2, y = 0.5 * (f.cap[0][1] + f.cap[1][1]) - c[1] / 3.2;
    this.off = [x, y]; const w = clamp((Math.hypot(x, y) - 0.12) / 0.3, 0, 1); this.wobble += clamp(w - this.wobble, -2.5 * dt, 20 * dt);
  }

  /** @param want the player's wishes @param urge what reflexes add @param hands stoop and step-up for grabbing */
  orders(want, urge, hands, f, mind, dt) {
    const c = mind.cmd; let vx = 0, vy = 0, wz = 0;
    if (want.speed > 0.05) {
      const e = wrap(want.dir + this.veer - f.yaw), top = want.speed > 1.8 ? 1.3 : 1.6;
      wz = clamp(3.2 * e, -top, top); vx = want.speed * (1 - (urge.brake || 0)) * Math.max(0, Math.cos(e)); if (Math.abs(e) > 1.2) vx = Math.min(vx, 0.35); vx = Math.min(vx, urge.pace ?? 9);
    } else if (hands.stepUp) { [vx, wz, vy = 0] = hands.stepUp; }           // walk up to the thing he is asked to grab
    else if (want.face != null) { const e = wrap(want.face - f.yaw); if (Math.abs(e) > 0.35) wz = clamp(2 * e, -1.2, 1.2); }
    const own = want.speed > 0.05 ? 0.35 : 1; vx = clamp(vx + own * urge.vx, -0.9, 3.4); vy = clamp(vy + own * urge.vy, -0.6, 0.6); wz = clamp(wz + own * urge.wz, -1.8, 1.8);
    const heavy = hands.held() ? hands.HOLD.load : 1, acc = (hands.held() && !(urge.hurry > 1) ? hands.HOLD.gentle : vx > c[0] ? 2.6 : this.A.ways?.halt ?? 5) * dt * (urge.hurry || 1);
    c[0] += clamp(vx * heavy - c[0], -acc, acc); c[1] += clamp(vy - c[1], -acc, acc); const w = hands.held() ? hands.HOLD.wheel : 9; c[2] += clamp(clamp(wz, -w, w) - c[2], (w < 9 ? -3 : -8) * dt, (w < 9 ? 3 : 8) * dt);      // arms full: no spinning round
    if (Math.abs(c[0]) < 0.02) c[0] = 0; if (Math.abs(c[1]) < 0.02) c[1] = 0; if (Math.abs(c[2]) < 0.02) c[2] = 0;
    const slow = clamp(1.6 - c[0], 0, 1), q = urge.hurry || 1;
    c[3] += clamp(-Math.max(want.crouch * 0.34, hands.stoop || 0, urge.crouch) * slow - c[3], -1.1 * dt * q, 0.9 * dt);
    c[4] += clamp(Math.max(want.bend, (hands.stoop || 0) * 2.35, urge.bend) * slow - c[4], -1.8 * dt * q, 1.8 * dt * q);
  }

  /**
   * A poor sense of balance. His idea of upright and of standing still wanders off, slowly, by a few degrees. What he
   * feels also arrives late. And he is not quite sure which way he is facing. His own legs do the rest.
   */
  blur(obs, much, dt) {
    if (!(much > 0)) { this.veer = 0; return; } const d = this.drift, w = this.tilt, k = Math.sqrt(2 * dt / 0.5), s = Math.sqrt(2 * dt / DRUNK.slow);
    for (let i = 0; i < 8; i++) d[i] += -d[i] * dt / 0.5 + k * gauss(); for (let i = 0; i < 3; i++) w[i] += -w[i] * dt / DRUNK.slow + s * gauss(); this.veer = DRUNK.veer * much * w[2];
    if (this.tick !== this.seen + 1) this.late.length = 0; this.seen = this.tick;      // just back on his feet: nothing old in his head
    const L = this.late, n = Math.round(DRUNK.late * much / dt); L.push(FELT.map((i) => obs[i])); while (L.length > n + 1) L.shift(); FELT.forEach((i, j) => { obs[i] = L[0][j]; });
    obs[0] += much * (0.1 * d[0] + DRUNK.tilt * w[0]); obs[1] += much * (0.1 * d[1] + DRUNK.tilt * w[1]); obs[3] += 0.1 * much * d[2]; obs[4] += 0.1 * much * d[3]; obs[83 + 1] += 0.3 * much * d[4]; obs[85] += 0.3 * much * d[5]; obs[6] += 0.3 * much * d[4]; obs[7] += 0.3 * much * d[5];
  }

  think(obs, out) { const a = this.brain.think(obs); for (let i = 0; i < NA; i++) out[i] = clamp(a[i], -6, 6); }
}
export const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(6.283185 * Math.random());
