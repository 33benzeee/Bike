// The muscles. Every joint has a motor that, 200 times a second, compares the angle it wants
// with the angle it has and pulls with a torque:
//
//     torque = stiffness * (wanted - actual) - damping * speed        never more than its limit
//
// (a PD controller; the physics engine evaluates it inside its solver, which keeps it stable).
// A shove or a load bigger than the limit simply wins. Nothing here can set an angle.
//
// What is wanted comes in layers, weakest first: the balance or getting-up brain says something
// for every joint, and reflexes, hands and falling can each talk over it for the joints they
// need. A layer fades in and out and its target can only move so fast, so nothing ever snaps.
// How hard each part of the body pulls is its activation, which takes time to build, like a
// real muscle's, and drops when he goes slack.

import { NA } from './senses.js';

export const N = NA + 2;                                       // 23 body joints and two for the neck
export const PARTS = { trunk: [0, 1, 2], legL: [3, 4, 5, 6, 7, 8], legR: [9, 10, 11, 12, 13, 14], armL: [15, 16, 17, 18], armR: [19, 20, 21, 22], neck: [23, 24] };
const PART_OF = []; for (const [k, v] of Object.entries(PARTS)) for (const i of v) PART_OF[i] = k; const HIPS = [3, 4, 5, 9, 10, 11];

/** Everything about the muscles that can be tuned. Traits and the Inspector write `strength`, `stiffness` and `damping`. */
export const MOTOR = {
  strength: 1,          // torque limits and stiffness together: how strong he is
  stiffness: 1,         // extra on the proportional gain only
  damping: 1,           // on the derivative gain
  wake: 4.5, slack: 17, // how fast activation builds and drops, per second
  limit: 1.6,           // torque limits never grow past this many times the normal ones
  fast: 20, brake: 0.12, // a joint spinning faster than this (rad/s) gets extra damping, this much per rad/s over
  snap: 24,             // whatever the layers ask between them, a target they hold never moves faster than this (rad/s)
  over: 0.3,            // how far past a joint's end the target may go (rad): leaning on the stop, not breaking it
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

class Layer {
  constructor(rise, fall, speed) { Object.assign(this, { rise, fall, speed }); this.w = new Float64Array(N); this.want = new Float64Array(N); this.to = new Float64Array(N); this.q = new Float64Array(N); }
}

export class Motors {
  constructor(m, d, A) {
    Object.assign(this, { m, d, A, tune: { ...MOTOR } }); this.kp = []; this.kd = []; this.max = [];
    const g = m.actuator_gainprm, b = m.actuator_biasprm, r = m.actuator_forcerange; this.ng = g.length / m.nu; this.nb = b.length / m.nu;
    for (let i = 0; i < N; i++) { const a = A.act0 + i; this.kp.push(g[a * this.ng]); this.kd.push(-b[a * this.nb + 2]); this.max.push(r[2 * a + 1]); }
    this.base = new Float64Array(N); this.target = new Float64Array(N); this.was = new Float64Array(N); this.taken = new Float64Array(N);        // taken: how far a layer has overruled the brain
    this.lean = new Float64Array(N);                       // extra room past a joint's end for this step's target: hands pressing on something
    this.layers = {}; this.tone = {}; this.aim = {}; this.boost = {}; for (const k in PARTS) { this.tone[k] = 1; this.aim[k] = 1; this.boost[k] = 1; }
    this.set = new Float64Array(3 * N).fill(-1); this.dangle = false; this.idle = this.firm = 0;      // dangle: he is on his feet, so a loose man (bodies.js) may let whatever has nothing to do hang. firm: how much of that his trunk and hips give up again
  }

  /** a voice that may talk over the brain. rise, fall: how fast it fades in and out (per second); speed: how fast its target may move (rad/s) */
  layer(name, { rise = 9, fall = 4, speed = 16 } = {}) { return (this.layers[name] ||= new Layer(rise, fall, speed)); }

  /** ask for an angle, this step, through a layer. Not asking again lets it fade. */
  ask(name, i, angle, weight = 1) { const L = this.layers[name]; if (!(L.w[i] > 0.01)) L.q[i] = this.target[i]; L.to[i] = angle; L.want[i] = weight; }

  /** activation wanted for a part of the body (0 slack .. 1 normal .. 1.4 braced), and how much stiffer than usual */
  flex(part, tone, boost = 1) { for (const k of part === 'all' ? Object.keys(PARTS) : [part]) { this.aim[k] = tone; this.boost[k] = boost; } }
  /** only ever loosen */
  loosen(part, tone) { for (const k of part === 'all' ? Object.keys(PARTS) : [part]) this.aim[k] = Math.min(this.aim[k], tone); }

  /** mix the layers, move the targets, set the gains */
  commit(V, dt) {
    const { A, tune: T } = this, q = this.target, b = this.base, was = this.was; was.set(q); q.set(b); this.taken.fill(0);
    for (const k in this.layers) {
      const L = this.layers[k];
      for (let i = 0; i < N; i++) {
        L.w[i] += clamp(L.want[i] - L.w[i], -L.fall * dt, L.rise * dt); if (L.want[i] > 0) L.q[i] += clamp(L.to[i] - L.q[i], -L.speed * dt, L.speed * dt); L.want[i] = 0;
        if (L.w[i] > 1e-4) { q[i] += (L.q[i] - q[i]) * L.w[i]; this.taken[i] = Math.max(this.taken[i], L.w[i]); }
      }
    }
    for (let i = 0; i < N; i++) if (this.taken[i] > 0.01) q[i] = clamp(q[i], was[i] - T.snap * dt, was[i] + T.snap * dt);
    for (const k in PARTS) this.tone[k] += clamp(this.aim[k] - this.tone[k], -T.slack * dt, T.wake * dt);
    const m = this.m, g = m.actuator_gainprm, c = m.actuator_biasprm, r = m.actuator_forcerange, S = this.set, easy = A.loose && (this.easy ||= PART_OF.map((p, i) => A.loose[HIPS.includes(i) ? 'hips' : i < 2 ? 'sides' : p])); if (easy) this.idle += clamp((this.dangle ? 1 : 0) - this.idle, -(A.loose.wake || 6) * dt, 2.5 * dt);
    for (let i = 0; i < N; i++) {
      const over = T.over + this.lean[i]; this.lean[i] = 0; q[i] = clamp(q[i], A.lo[i] - over, A.hi[i] + over); V.ctrl[A.act0 + i] = q[i];
      const p = PART_OF[i], tone = this.tone[p], spin = Math.abs(V.qvel[A.dadr[i]]), k = T.strength * tone, e = easy && easy[i], hang = e ? this.idle * (1 - this.taken[i] * (1 - (e[2] || 0))) * (i < 15 ? 1 - this.firm : 1) : 0, kp = k * T.stiffness * this.boost[p] * (hang ? 1 - (1 - e[0]) * hang : 1);
      const kd = T.damping * (0.12 + 0.88 * tone) * Math.sqrt(this.boost[p]) * (1 + T.brake * Math.max(0, spin - T.fast)) * (hang ? 1 - (1 - e[1]) * hang : 1), top = Math.min(T.limit, k);
      if (Math.abs(S[3 * i] - kp) < 1e-3 && Math.abs(S[3 * i + 1] - kd) < 1e-3 && Math.abs(S[3 * i + 2] - top) < 1e-3) continue;
      const a = A.act0 + i; S[3 * i] = kp; S[3 * i + 1] = kd; S[3 * i + 2] = top;
      g[a * this.ng] = this.kp[i] * kp; c[a * this.nb + 1] = -this.kp[i] * kp; c[a * this.nb + 2] = -this.kd[i] * kd; r[2 * a] = -this.max[i] * top; r[2 * a + 1] = this.max[i] * top;
    }
  }

  /** what a motor is doing right now: torque in Nm, and as a share of the most it can do */
  torque(V, i) { return V.actuator_force[this.A.act0 + i]; }
  effort(V, i) { return Math.min(1, Math.abs(this.torque(V, i)) / (this.max[i] || 1)); }

  reset(V) { for (const k in PARTS) { this.tone[k] = this.aim[k] = this.boost[k] = 1; } for (const k in this.layers) { this.layers[k].w.fill(0); this.layers[k].want.fill(0); } for (let i = 0; i < N; i++) { const q = this.A.neutral[i]; this.base[i] = this.target[i] = q; V.ctrl[this.A.act0 + i] = q; } this.set.fill(-1); this.idle = 0; }
}
