// Hands that hold. Each hand has four fingers and a thumb of two bones each, and one muscle per
// finger pulling a tendon over both its joints. Nothing here says where a finger ends up: it is
// told how far to close and how hard to pull, and it wraps round whatever stops it. What he
// holds stays in his hand only by squeeze, friction and fingers round it.
//
// How far and how hard follows from what the arm is doing at that moment: which system is
// driving it (motors.js layers), or what hands.js and surroundings.js ask for.
import { gauss } from './balance.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), S1 = [1, -1];
export const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'];

// curl: how far the tendon is pulled in (rad, both joints together), -0.2 stretched .. 3 closed tight. thumb: 0 beside
// the hand, 1.45 across from the fingers, 2.6 closed over them. pull: share of the muscle's strength. wrist: share of the wrist's. slow: share of the usual speed. shake: how far the forearm shakes the hand (rad). cup: bent a little further towards the palm (rad). index: that finger has a mind of its own
export const GRIPS = {
  rest: { curl: 0.55, thumb: 0.45, pull: 0.35, wrist: 1 },         // hanging, nothing to do
  run: { curl: 1.7, thumb: 1.7, pull: 0.4, wrist: 1 },             // loosely closed
  open: { curl: -0.1, thumb: 0.1, pull: 0.55, wrist: 1.6 },        // guarding: spread, palm to it, and giving when it hits
  catch: { curl: 0.1, thumb: 0.15, pull: 0.7, wrist: 2 },          // about to land on it
  flat: { curl: 0, thumb: -0.4, pull: 0.8, wrist: 1.4 },           // pushing
  hold: { curl: 0.15, thumb: -0.4, pull: 1, wrist: 1.6, cup: 0.22 }, // a palm each side of something square, pressed on it
  ready: { curl: 0.45, thumb: 1.2, pull: 0.6, wrist: 1.5 },        // round something, not touching yet: a cup, thumb across from the fingers
  over: { curl: 0.25, thumb: 0.5, pull: 0.6, wrist: 1.5 },         // coming down on a rail, thumb out of its way
  hook: { curl: 1.1, thumb: 0.5, pull: 0.8, wrist: 2 },            // fingers over it, palm not on it yet
  grip: { curl: 3, thumb: 3, pull: 1, wrist: 2 },                  // closed on it with all he has
  round: { curl: 0.7, thumb: 0.5, pull: 0.8, wrist: 1.4, cup: 0.1 }, // the same for a ball: fingers bent round it
  cover: { curl: 0.5, thumb: 0.3, pull: 0.45, wrist: 1.2 },        // laid on something that hurts, or on his own head
  point: { curl: 2.3, index: -0.1, thumb: 2.2, pull: 0.6, wrist: 1.5 }, // you there!
  fist: { curl: 1.9, thumb: 2.1, pull: 0.45, wrist: 1 },           // clutching a sore spot, flinching
  sorry: { curl: 1.9, thumb: 2.1, pull: 0.45, wrist: 1, slow: 0.2 },  // that hurt: the same fist, made slowly
  shock: { curl: -0.2, thumb: -0.4, pull: 1, wrist: 1.5 },          // startled: every finger as far out as it goes
  jazz: { curl: 0.1, thumb: 0, pull: 1, wrist: 1.5, shake: 0.5 },   // losing his balance: jazz hands
  like: { curl: 2.9, thumb: -0.05, pull: 0.7, wrist: 1.5 },          // thumbs up
  down: { curl: 0.2, thumb: 0.2, pull: 0.5, wrist: 1 },            // on the floor, working his way up
};
export const FINGERS = { speed: 16, turn: 11, strength: 1, loose: 0.14, bored: 22 };   // how fast the pull may change (rad/s), how fast the forearm turns the hand (rad/s), how strong his grip is, how much hands differ from each other (rad), how long he stands about before he gets silly (s, at least)

export class Fingers {
  constructor(m, A, V, who, motors, limbs) {
    Object.assign(this, { m, A, V, who, motors, limbs }); this.ng = m.actuator_gainprm.length / m.nu; this.nb = m.actuator_biasprm.length / m.nu; this.t = 0; this.idle = 0; this.bit = null; this.next = FINGERS.bored * (1 + 1.5 * Math.random());
    this.hands = [0, 1].map((s) => {
      const muscles = ['wrist', 'twist', 'bend', ...DIGITS].map((n) => { const a = A.small[n][s]; return { a, kp: m.actuator_gainprm[a * this.ng], kd: -m.actuator_biasprm[a * this.nb + 2], lo: m.actuator_forcerange[2 * a], hi: m.actuator_forcerange[2 * a + 1], q: 0, set: -1 }; });
      return { muscles, asked: null, scare: 0, high: false, mode: 'rest', own: DIGITS.map(() => gauss() * FINGERS.loose) };
    });
  }
  reset() { this.idle = 0; this.bit = null; for (const h of this.hands) { h.asked = null; h.scare = 0; h.mode = 'rest'; h.muscles.forEach((u, i) => { u.q = i < 3 ? 0 : 0.3; u.set = -1; this.V.ctrl[u.a] = u.q; }); h.own = DIGITS.map(() => gauss() * FINGERS.loose); } }

  /** this hand, this moment: what it does and which way the palm should face (a direction in the world). pull: more or less than usual. along: which way the fingers should point */
  ask(s, mode, face = null, pull = 1, along = null) { this.hands[s].asked = { mode, face, pull, along }; }

  /** the tips' way round: how closed the fingers really are, 0 straight .. 1 rolled up */
  closed(s) { let q = 0; for (const n of DIGITS.slice(0, 4)) for (const j of this.A.bones[n][s]) q += this.V.qpos[j.q]; return q / 13.6; }

  /** nothing to do for a while? A wave, or a thumbs up. Arm and finger muscles only, and anything that happens talks over it */
  fidget(f, calm, dt) {
    this.idle = calm ? this.idle + dt : 0; if (!calm) { this.bit = null; return; }
    if (!this.bit && this.idle > this.next) { this.bit = { like: Math.random() < 0.5, s: Math.random() < 0.3 ? 0 : 1, t: 0, for: 1.8 + Math.random() }; this.next = FINGERS.bored * (1 + 1.5 * Math.random()); }
    const b = this.bit; if (!b) return; if ((b.t += dt) > b.for) { this.bit = null; this.idle = 0; return; }
    const S = 3 * this.A.shoulders[b.s], X = this.V.xpos, sg = S1[b.s], at = (x, y, z) => [X[S] + f.c * x - f.s * y * sg, X[S + 1] + f.s * x + f.c * y * sg, X[S + 2] + z];
    const q = this.limbs.point(this.V, b.s, b.like ? at(0.42, -0.02, -0.06) : at(0.2, 0.2 + 0.1 * Math.sin(b.t * 13), 0.4)); for (let k = 0; k < 4; k++) this.motors.ask('idle', 15 + 4 * b.s + k, q[k]);
    if (b.like) this.ask(b.s, 'like', [f.s * sg, -f.c * sg, 0], 1, [0.6 * f.c, 0.6 * f.s, 0.8]);          // his thumb sticks out half way between sideways and along the hand, so for it to point up the fist tips back
    else this.ask(b.s, 'shock', [f.c, f.s, 0], 0.7, [0, 0, 1]);
  }

  /** nobody asked: go by what the arm is busy with */
  guess(s, f, state) {
    const L = this.motors.layers, i = 15 + 4 * s, on = (n) => (L[n]?.w[i] || 0) > 0.3, X = this.V.xpos, P = 3 * this.A.palms[s], palm = [0, 1, 2].map((k) => this.V.site_xpos[P + k]), C = 3 * this.A.chest, H = 3 * this.A.head;
    if (on('hide')) return { mode: 'cover', face: [X[H] - palm[0], X[H + 1] - palm[1], X[H + 2] + 0.12 - palm[2]] };          // arms round his head
    if (state === 'down') return { mode: 'down' };
    if (on('catch')) { const near = Math.hypot(palm[0] - X[H], palm[1] - X[H + 1], palm[2] - X[H + 2] - 0.12) < 0.24; return near ? { mode: 'rest' } : { mode: 'catch', face: [0, 0, -1] }; }
    if (on('guard')) { const o = [palm[0] - X[C], palm[1] - X[C + 1]], l = Math.hypot(...o) || 1; return { mode: 'open', face: [o[0] / l, o[1] / l, 0.15] }; }          // palms away from what they protect
    if (on('sore')) return { mode: 'fist', face: [X[C] - palm[0], X[C + 1] - palm[1], 0], pull: 0.7 };
    const h = this.hands[s]; if (on('flinch')) return h.high && h.scare < 0.35 ? { mode: 'shock', face: [f.c, f.s, 0], along: [0, 0, 1] } : { mode: 'sorry' };
    if (on('wary')) return { mode: 'open', face: [f.c, f.s, 0], along: [0, 0, 1], pull: 0.7 };
    if (on('flail') || on('whirl') || state === 'falling') return { mode: 'jazz' };
    return { mode: Math.hypot(f.comv[0], f.comv[1]) > 2 ? 'run' : 'rest' };
  }

  /** how far to tip the wrist, turn the forearm and bend the wrist sideways so that the palm faces a direction (and the fingers point along another), from how the forearm lies now */
  turn(s, face, along, now) {
    const b = 9 * this.A.partIds[s ? 14 : 11], R = this.V.xmat, p = -S1[s], l = Math.hypot(...face) || 1, F = [0, 1, 2].map((k) => (R[b + k] * face[0] + R[b + 3 + k] * face[1] + R[b + 6 + k] * face[2]) / l); let tip = 0;
    if (along) { const d = [0, 2].map((k) => R[b + k] * along[0] + R[b + 3 + k] * along[1] + R[b + 6 + k] * along[2]); tip = clamp(Math.atan2(-d[0], -d[1]), -1.05, 0.85); const c = Math.cos(tip), z = Math.sin(tip), x = F[0]; F[0] = c * x - z * F[2]; F[2] = z * x + c * F[2]; }
    const flat = Math.hypot(F[0], F[1]), a = flat < 0.2 ? now : clamp(-p * Math.atan2(-p * F[0], p * F[1]), -1.7, 1.7), out = p * (Math.sin(p * a) * F[0] + Math.cos(p * a) * F[1]);
    return [tip, a, clamp(Math.atan2(F[2], Math.max(0.05, out)), -1.3, 1.25)];
  }

  update(f, state, slack, dt) {
    const m = this.m, V = this.V, T = FINGERS; this.t += dt;
    for (let s = 0; s < 2; s++) {
      const h = this.hands[s], i0 = 15 + 4 * s; h.scare = (this.motors.layers.flinch?.w[i0] || 0) > 0.05 ? h.scare + dt : 0; const want = slack ? { mode: 'rest', pull: 0.15 } : h.asked || this.guess(s, f, state); h.asked = null; h.mode = want.mode;
      const g = GRIPS[want.mode], pull = g.pull * (want.pull ?? 1), [tip, turn, bend] = want.face ? this.turn(s, want.face, want.along, h.muscles[1].q) : [0, want.mode === 'rest' || want.mode === 'run' ? 0.25 : 0, 0], aim = [tip, turn, bend + (g.cup || 0)], tight = g.curl > 2 ? 0 : 1; if (g.shake) { aim[1] += g.shake * Math.sin(33 * this.t + s); aim[0] += 0.3 * g.shake * Math.sin(21 * this.t); }
      h.muscles.forEach((u, i) => {
        const to = i < 3 ? aim[i] : i === 7 ? g.thumb + 0.6 * tight * h.own[4] : (i === 3 ? g.index ?? g.curl : g.curl) + tight * (h.own[i - 3] + (want.mode === 'rest' ? 0.09 * (i - 4.5) : 0) + (g.shake ? 0.35 * Math.sin(17 * this.t + i) : 0)), v = (i < 3 ? T.turn : T.speed * (g.slow || 1)) * dt;
        V.ctrl[u.a] = u.q += clamp(to - u.q, -v, v);
        const k = i < 3 ? (i === 2 ? g.wrist : 1) * (g.lock || 1) * (slack ? 0.3 : want.mode === 'rest' || want.mode === 'run' ? this.A.loose?.hands ?? 1 : 1) : Math.max(0.05, pull); if (Math.abs(k - u.set) < 1e-3) return; u.set = k;
        const lim = i < 3 ? Math.max(1, k) : k * T.strength * this.who.strength; m.actuator_gainprm[u.a * this.ng] = u.kp * k; m.actuator_biasprm[u.a * this.nb + 1] = -u.kp * k; m.actuator_biasprm[u.a * this.nb + 2] = -u.kd * Math.sqrt(Math.max(k, 0.2)); m.actuator_forcerange[2 * u.a] = u.lo * lim; m.actuator_forcerange[2 * u.a + 1] = u.hi * lim;
      });
    }
  }

  /** how hard a finger, or the wrist, pulls: a share of the most it can */
  effort(s, name) { const u = this.hands[s].muscles[name === 'hand' ? 2 : 3 + DIGITS.indexOf(name)]; return Math.min(1, Math.abs(this.V.actuator_force[u.a]) / u.hi); }
}
