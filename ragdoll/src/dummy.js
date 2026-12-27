// The active ragdoll: where all his systems meet. Fifty times a second he feels his body
// (senses.js) and what touched him (contacts.js), looks out for what is coming (foresee.js),
// decides whether he is up, falling or down, and lets each system say what it wants. Balance or
// recovery gives a target for every joint, reflexes, hands, falling and support talk over it
// where they need to, and the muscles (motors.js) pull.
//
// The only things written into the simulation are muscle targets, muscle gains and limits.
// Positions, velocities and outside forces are never touched, and nothing is ever glued to his hands.

import { NA, NOBS, SUB, H_STAND, feel, observe } from './senses.js';
import { Motors } from './motors.js';
import { Limbs, NECK } from './poses.js';
import { Hands, CARRY } from './hands.js';
import { Balance } from './balance.js';
import { Touch } from './contacts.js';
import { Foresight } from './foresee.js';
import { Reflex } from './reflex.js';
import { Falls, FALL } from './falls.js';
import { Recovery } from './recovery.js';
import { Surroundings } from './surroundings.js';
import { Fingers } from './fingers.js';
import { Belief } from './belief.js';
import { Shove, SHOVE } from './shove.js';
import { traits, character } from './traits.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const WALK = 1.35, RUN = 3.0;                           // m/s
export { CARRY, H_STAND };

export class Dummy {
  /** @param world { mj, m, d, V, ground, brains, level } @param A his body (senses.js, anatomy) @param tag prefix of his names in the model */
  constructor(world, A, tag = '', who = {}) {
    const { mj, m, d, V, ground, brains, level } = world; Object.assign(this, { mj, m, d, V, A, ground, tag, name: who.name || '' });
    this.obs = new Float32Array(NOBS); this.out = new Float64Array(NA); this.f = {}; this.events = [];
    this.mind = { act: new Float64Array(NA), cmd: [0, 0, 0, 0, 0], load: [0, 0], armBusy: [false, false] };
    this.want = { dir: 0, speed: 0, crouch: 0, bend: 0, grab: false, toss: false, limp: false, look: [0, 0], run: false };
    this.traits = traits(who.traits); this.who = {}; this.alert = who.alert ?? true;       // alert: reflexes on
    feel(V, A, ground, this.f);
    this.motors = new Motors(m, d, A); this.limbs = new Limbs(mj, m, d, A); this.touch = new Touch(A);
    this.balance = new Balance(A, brains.walk); this.recovery = new Recovery(A, brains.getup);
    // later layers talk over earlier ones
    this.motors.layer('idle', { rise: 2.5, fall: 5, speed: 7 }); this.fingers = new Fingers(m, A, V, this.who, this.motors, this.limbs); this.belief = new Belief(A, V, this.touch); this.shove = new Shove(A, this.limbs, this.motors, this.fingers, this.touch, this.belief);
    this.reflex = new Reflex(A, this.who, this.limbs, this.motors, this.events); this.falling = new Falls(A, this.limbs, this.motors, this.who);
    this.around = new Surroundings(A, this.limbs, this.motors, this.fingers, this.touch, this.belief, level.fixed, this.events); this.hands = new Hands(A, V, this.f, level.loose, this.limbs, this.motors, this.fingers, this.touch, this.belief, this.events);
    this.eyes = new Foresight(A, this.who); this.loose = level.loose; this.things = level.loose.concat(level.movers || []);
    this.muscle = 1; this.damping = 1; this.stiff = 1; this.setTraits(); this.clear();
  }

  /** change who he is, any time */
  setTraits(t) { if (t) Object.assign(this.traits, t); Object.assign(this.who, character(this.traits)); }

  clear() {
    this.state = 'up'; this.steps = 0; this.falls = 0; this.gotUp = 0; this.touching = [false, false]; this.t = 0; this.standing = 0; this.events.length = 0; this.hits = [];
    this.mind.act.fill(0); this.mind.cmd.fill(0); this.reflex.reset(); this.recovery.start(); this.eyes.known.clear(); this.eyes.threats = []; this.balance.wobble = this.balance.slip = 0; this.balance.was = null; this.air = 0; this.motors.reset(this.V); this.fingers.reset(); this.hands.release(); this.shove.reset(); this.around.letGo(); this.touch.clear();
  }

  get tone() { return this.motors.tone.trunk; }
  get arms() { return this.hands.arms; }
  get press() { return this.touch.now; }
  held() { return this.hands.held(); }
  release() { this.hands.release(); }

  /** bring the measured quantities up to date with the last physics step */
  reflect() {
    feel(this.V, this.A, this.ground, this.f); const s = this.V.sensordata, a = this.A.press0, m = this.mind;
    m.load[0] = Math.abs(s[a + 3 * 3 + 2]); m.load[1] = Math.abs(s[a + 3 * 6 + 2]);
    for (let k = 0; k < 2; k++) { const t = m.load[k] > 15; if (t && !this.touching[k]) { this.steps++; this.events.push({ type: 'step', side: k, force: m.load[k] }); } this.touching[k] = t; }
  }

  decide() {
    const { A, f, mind, V, want, motors, reflex, falling, recovery, balance, hands, who } = this, dt = SUB * 0.005; this.t += dt;
    // --- what has touched him, and what is coming
    const hits = this.hits = this.touch.take(V, this.things, this.ground, dt), held = hands.held();
    const mine = (h) => h.by === held || h.by === this.shove.on;       // what he holds or shoves comes as no surprise
    for (const h of hits) if (!mine(h)) reflex.felt(h, f, V); if (this.shove.on) reflex.knows(this.shove.on); reflex.ache(this.touch.shock, this.touch.done.filter((h) => !mine(h)), hands.busy());
    const threats = this.alert ? this.eyes.update(V, f, this.things, held, this.t, dt) : [];
    balance.feel(f, mind, dt, V.xpos); this.air = mind.load[0] + mind.load[1] < 20 && f.comv[2] < -0.5 ? (this.air || 0) + dt : 0;

    // --- what state is his body really in?
    if (this.state === 'up' && falling.gone(f)) { this.state = 'falling'; this.falls++; falling.start(); hands.release(); this.events.push({ type: 'fall' }); mind.act.fill(0); }
    else if (this.state === 'falling') {
      if (falling.done) { this.state = 'down'; recovery.start(); recovery.limp = who.rest * (0.7 + 0.6 * Math.random()); mind.act.fill(0); this.events.push({ type: 'landed', how: Recovery.lying(f) }); }
    } else if (this.state === 'down') {
      const r = recovery.update(f, mind, this.tone, dt); if (r === 'squirm') this.events.push({ type: 'squirm' });
      if (r === 'up') { this.state = 'up'; this.gotUp++; this.events.push({ type: 'up', after: recovery.down }); for (let i = 0; i < NA; i++) mind.act[i] = clamp((motors.target[i] - A.neutral[i]) / A.scale.walk[i], -3, 3); }
    }
    const up = this.state === 'up', going = up && falling.going(f, balance.wobble); if (want.limp && up && this.tone < 0.3) hands.release();
    const slack = want.limp || (reflex.limp > 0 && reflex.dazed < 0.3) || (this.state === 'down' && recovery.limp > 0);

    // --- everyone has their say
    hands.update(want, up, dt); const busy = hands.busy() || slack;
    const urge = reflex.update({ V, f, threats, wobble: balance.wobble, slip: balance.slip, off: balance.off, air: this.air, up, busy, leaning: this.shove.on, look: null, dt });
    const shoving = this.shove.update(V, f, want, this.loose, up && !going && !busy && !reflex.handsUp, dt); const go = clamp(1.6 - mind.cmd[0], 0.3, 1); urge.bend = Math.max(urge.bend, this.shove.bend / go); urge.crouch = Math.max(urge.crouch, this.shove.crouch / go); urge.pace = shoving ? SHOVE.pace : 9; if (shoving) urge.vx += this.shove.drive / 0.35; urge.vy += this.shove.side / 0.35;
    const lean = this.around.update(V, f, balance.wobble, going || this.state === 'falling', this.loose, !busy && !shoving && !reflex.handsUp && this.state !== 'down', dt); this.holding = lean;
    if (this.state === 'falling' || going) { if (going) falling.t = 0; falling.done = falling.update(V, f, this.ground, busy || lean, dt) && !going; } else falling.done = false;

    // --- how hard each part pulls
    if (slack) motors.flex('all', 0.06);
    else {
      motors.flex('all', this.state === 'falling' ? FALL.soft : 1);
      if (this.state === 'falling') { motors.flex('armL', FALL.brace); motors.flex('armR', FALL.brace); motors.flex('trunk', Math.max(FALL.soft, FALL.right)); motors.flex('neck', 1.3); }
      else if (reflex.tense > 1) { const t = reflex.tense; for (const p of ['trunk', 'armL', 'armR', 'neck']) motors.flex(p, t); motors.flex('legL', 1 + 0.3 * (t - 1)); motors.flex('legR', 1 + 0.3 * (t - 1)); }
      if (reflex.limp > 0) motors.loosen('all', reflex.dazed);
      for (const p in reflex.give) motors.loosen(p, 1 - reflex.give[p]);
    }
    motors.tune.strength = this.muscle * who.strength; motors.tune.stiffness = this.stiff * who.stiffness; motors.tune.damping = this.damping;

    // --- think: a target for every joint
    const mode = up ? 'walk' : 'getup', sc = A.scale[mode], out = this.out;
    if (up) balance.orders(want, urge, hands, f, mind, dt); else mind.cmd.fill(0);
    observe(V, A, this.ground, f, mind, this.obs);
    if (up) { balance.blur(this.obs, who.wobble, dt); balance.think(this.obs, out); } else { this.obs.fill(0, 78, 83); (this.state === 'down' ? recovery : falling).think(this.obs, out); }
    for (let i = 0; i < NA; i++) motors.base[i] = A.neutral[i] + sc[i] * out[i];
    motors.base[NECK[0]] = up ? clamp(want.look[0], -0.9, 0.9) : 0; motors.base[NECK[1]] = up ? clamp(want.look[1] - f.up[0] * 0.5, -0.5, 0.5) : 0;
    this.fingers.fidget(f, up && !busy && !lean && !going && !threats.length && balance.wobble < 0.25 && Math.abs(want.speed) < 0.1 && !want.grab, dt);
    motors.commit(V, dt); this.fingers.update(f, this.state, slack, dt);

    // he knows what his muscles were really told, and whether an arm is spoken for
    for (let i = 0; i < NA; i++) mind.act[i] = motors.taken[i] > 0.01 ? (motors.target[i] - A.neutral[i]) / sc[i] : out[i];
    for (let s = 0; s < 2; s++) { let w = 0; for (let k = 0; k < 4; k++) w = Math.max(w, motors.taken[15 + 4 * s + k]); mind.armBusy[s] = w > 0.5; }
  }

  /** in plain words, what he is up to */
  mood() {
    const f = this.f, v = Math.hypot(f.comv[0], f.comv[1]);
    if (this.state === 'falling') return 'Falling'; if (this.state === 'down') return this.tone < 0.4 ? 'Limp' : f.h < 0.45 ? 'Down, ' + Recovery.lying(f) : 'Getting up';
    if (this.around.hold[0] || this.around.hold[1]) return 'Holding on'; if (this.shove.on && this.shove.effort > 0.3) return 'Shoving'; if (this.reflex.doing && this.balance.wobble < 0.9) return this.reflex.doing[0].toUpperCase() + this.reflex.doing.slice(1);
    if (this.balance.slip > 0.5) return 'Slipping'; if (this.balance.wobble > 0.45) return this.holding ? 'Reaching for support' : 'Losing his balance'; if (this.held()) return v > 0.4 ? 'Carrying' : 'Holding';
    if (v > 2) return 'Running'; if (v > 0.35) return Math.abs(f.comv[0] - this.mind.cmd[0]) > 0.6 ? 'Stumbling' : 'Walking'; return this.mind.cmd[3] < -0.12 ? 'Crouching' : 'Standing';
  }
}
