// The active ragdoll: where all his systems meet. Fifty times a second he feels his body
// (senses.js) and what touched him (contacts.js), looks out for what is coming (foresee.js),
// decides whether he is up, falling or down, and lets each system say what it wants. Balance or
// recovery gives a target for every joint, reflexes, hands, falling and support talk over it
// where they need to, and the muscles (motors.js) pull.
//
// The only things written into the simulation are muscle targets, muscle gains and limits.
// Positions, velocities and outside forces are never touched, and nothing is ever glued to his hands.

import { NA, NOBS, SUB, PRESS, H_STAND, feel, observe } from './senses.js';
import { Motors } from './motors.js';
import { Limbs, NECK } from './poses.js';
import { Hands, CARRY } from './hands.js';
import { Balance } from './balance.js';
import { Touch } from './contacts.js';
import { Foresight } from './foresee.js';
import { Ears } from './ears.js';
import { Eyes, EYES } from './eyes.js';
import { Reflex, REFLEX } from './reflex.js';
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
    const { mj, m, d, V, ground, brains, level } = world; Object.assign(this, { mj, m, d, V, A, ground, tag, name: who.name || '', views: world.views || (() => {}) });      // views: the engine may have moved its memory, take the numbers from where they are now
    this.obs = new Float32Array(NOBS); this.out = new Float64Array(NA); this.f = {}; this.events = [];
    this.mind = { act: new Float64Array(NA), cmd: [0, 0, 0, 0, 0], load: [0, 0], armBusy: [false, false] };
    this.want = { dir: 0, speed: 0, crouch: 0, bend: 0, grab: false, toss: false, limp: false, look: [0, 0], run: false };
    this.traits = traits(who.traits); this.who = {}; this.alert = who.alert ?? true;       // alert: reflexes on
    feel(V, A, ground, this.f);
    this.motors = new Motors(m, d, A); this.limbs = new Limbs(mj, m, d, A); this.touch = new Touch(A, m, d);
    this.balance = new Balance(A, brains.walk); this.recovery = new Recovery(A, brains.getup);
    // later layers talk over earlier ones
    this.motors.layer('gaze', { rise: 10, fall: 25, speed: 7 }); this.motors.layer('idle', { rise: 2.5, fall: 5, speed: 7 }); this.fingers = new Fingers(m, A, V, this.who, this.motors, this.limbs); this.belief = new Belief(A, V, this.touch); this.shove = new Shove(A, this.limbs, this.motors, this.fingers, this.touch, this.belief);
    this.reflex = new Reflex(A, this.who, this.limbs, this.motors, this.fingers, this.events); this.falling = new Falls(A, this.limbs, this.motors, this.who);
    this.around = new Surroundings(A, this.limbs, this.motors, this.fingers, this.touch, this.belief, level.fixed, this.events); this.hands = new Hands(A, V, this.f, level.loose, this.limbs, this.motors, this.fingers, this.touch, this.belief, this.events);
    this.eyes = new Foresight(A, this.who); this.sight = new Eyes({ mj, m, d, level, ground, people: world.people }, A, this.who, who); this.ears = new Ears(A, this.sight, who.deaf); this.sight.events = this.events; this.hats = (level.hats || []).filter((o) => o.by === (tag ? +tag.slice(1, -1) : 0)); this.loose = level.loose; this.things = level.loose.concat(level.movers || []);
    this.muscle = 1; this.damping = 1; this.stiff = 1; this.setTraits(); this.clear();
  }

  /** change who he is, any time */
  setTraits(t) { if (t) Object.assign(this.traits, t); Object.assign(this.who, character(this.traits, this.A.bent)); }

  clear() {
    this.state = 'up'; this.steps = 0; this.falls = 0; this.gotUp = 0; this.touching = [false, false]; this.t = 0; this.standing = 0; this.events.length = 0; this.hits = [];
    this.mind.act.fill(0); this.mind.cmd.fill(0); this.reflex.reset(); this.recovery.start(); this.eyes.known.clear(); this.ears.reset(); this.reflex.feelings.ears = this.ears; this.eyes.threats = []; this.sight.clear(); this.balance.wobble = this.balance.slip = 0; this.balance.was = null; this.air = this.shy = 0; this.motors.reset(this.V); this.fingers.reset(); this.hands.release(); this.shove.reset(); this.around.letGo(); this.touch.clear();
  }

  get tone() { return this.motors.tone.trunk; }
  get arms() { return this.hands.arms; }
  get press() { return this.touch.now; }
  held() { return this.hands.held(); }
  release() { this.hands.release(); }

  /** bring the measured quantities up to date with the last physics step */
  reflect() {
    feel(this.V, this.A, this.ground, this.f); const s = this.V.sensordata, a = this.A.press0, m = this.mind;
    m.load[0] = Math.abs(s[a + PRESS * 3 + 2]); m.load[1] = Math.abs(s[a + PRESS * 6 + 2]);
    for (let k = 0; k < 2; k++) { const t = m.load[k] > 15; if (t && !this.touching[k]) { this.steps++; this.events.push({ type: 'step', side: k, force: m.load[k] }); } this.touching[k] = t; }
  }

  decide() {
    const { A, f, mind, V, want, motors, reflex, falling, recovery, balance, hands, who } = this, dt = SUB * 0.005; this.t += dt;
    // --- what has touched him, and what is coming
    const hits = this.hits = this.touch.take(V, this.things, this.ground, dt), held = hands.held();
    this.belief.eyes = this.alert ? this.sight : null; const mine = (h) => h.by === held || h.by === this.shove.on;       // what he holds or shoves comes as no surprise
    for (const h of hits) if (!mine(h)) { reflex.feelings.blow = h; reflex.felt(h, f, V); if (typeof h.by === 'object') this.sight.touch(h.by); } reflex.ache(this.touch.shock, this.touch.done.filter((h) => !mine(h)), hands.busy());
    const eyes = this.sight; if (this.alert) { eyes.ask = reflex.gaze || null; eyes.update(V, f, dt); this.views(); this.ears.update(V, f, this.things, this.others || [], held, this.t, dt); this.views(); }
    const threats = this.alert ? this.eyes.update(V, f, eyes, this.ears, held, this.t, dt) : [];
    if (this.alert) {
      if (this.touch.shock.head > EYES.dizzy) eyes.dizzy = Math.max(eyes.dizzy, Math.min(3.5, this.touch.shock.head / EYES.dizzy));                 // seeing stars
      const w = EYES.flinch[0] + (EYES.flinch[1] - EYES.flinch[0]) * who.fear; if (threats.some((t) => t.seen && t.eta < w && t.eta > 0 && t.miss < t.size + 0.25 && t.shove > 0.08)) eyes.squeeze(0.1 + 0.15 * who.fear);        // here it comes: eyes shut
    }
    balance.feel(f, mind, dt, V.xpos); this.air = mind.load[0] + mind.load[1] < 20 && f.comv[2] < -0.5 ? (this.air || 0) + dt : 0;

    // --- what state is his body really in?
    if (this.state === 'up' && falling.gone(f)) { this.state = 'falling'; this.falls++; falling.start(); hands.release(); this.events.push({ type: 'fall' }); mind.act.fill(0); }
    else if (this.state === 'falling') {
      if (falling.done) { this.state = 'down'; recovery.start(); recovery.limp = who.rest * (0.7 + 0.6 * Math.random()); mind.act.fill(0); this.events.push({ type: 'landed', how: Recovery.lying(f) }); }
    } else if (this.state === 'down') {
      if (reflex.hiding > 0) recovery.stuck = 0; const r = recovery.update(f, mind, this.tone, dt); if (r === 'squirm') this.events.push({ type: 'squirm' });
      if (r === 'up') { this.state = 'up'; this.gotUp++; this.events.push({ type: 'up', after: recovery.down }); for (let i = 0; i < NA; i++) mind.act[i] = clamp((motors.target[i] - A.neutral[i]) / A.scale.walk[i], -3, 3); }
    }
    const up = this.state === 'up', going = up && falling.going(f, balance.wobble); if (want.limp && up && this.tone < 0.3) hands.release();
    const slack = want.limp || (reflex.limp > 0 && reflex.dazed < 0.3) || (this.state === 'down' && recovery.limp > 0);

    // --- everyone has their say
    if (reflex.drops && (reflex.drops.wait -= dt) <= 0) { if (hands.held() === reflex.drops.o) { hands.release(); this.shy = 2 + Math.random(); this.events.push({ type: 'dropped', what: reflex.drops.o.name }); } reflex.drops = null; }        // a fright, and it is out of his hands
    this.shy = Math.max(0, (this.shy || 0) - dt); hands.update(this.shy > 0 ? { ...want, grab: false, toss: false } : want, up, dt); const busy = hands.busy() || slack;
    const steady = up && !going && !slack && balance.wobble < 0.6;                 // once he loses his balance his neck has better things to do than look at things
    const urge = reflex.update({ V, f, threats, steady, dizzy: this.alert ? eyes.dizzy : 0, sights: this.alert ? eyes.sights() : [], wobble: balance.wobble, slip: balance.slip, off: balance.off, load: mind.load, hat: this.hats.some((o) => o.worn), air: this.air, up, down: this.state === 'down', busy, holding: this.around.hold, leaning: this.shove.on, still: !(want.speed > 0.05) && want.face == null && !hands.stepUp, held, things: this.things, others: this.others, look: null, dt });
    if (this.alert && steady && !(motors.layers.head.want[NECK[0]] > 0)) {         // one neck: the reflexes have it first, and otherwise it follows his eyes
      if (eyes.dizzy > 0.1) { const k = 0.3 * Math.min(1, eyes.dizzy); motors.ask('gaze', NECK[0], k * Math.cos(EYES.spin * eyes.time), 0.8); motors.ask('gaze', NECK[1], 0.1 + 0.7 * k * Math.sin(EYES.spin * eyes.time), 0.8); }
      else if (eyes.turnHead) {                                                    // swinging his head about spoils his walk: then the eyes do most of it
        const q = this.limbs.look(V, f, eyes.turnHead.at), calm = eyes.on && eyes.time - eyes.on.aimed < 0.2 ? 1 : clamp(1.3 - Math.max(want.speed || 0, Math.hypot(f.comv[0], f.comv[1])), 0.1, 1); for (let i = 0; i < 2; i++) motors.ask('gaze', NECK[i], q[i], eyes.turnHead.much * calm);
      }
    }
    const shoving = this.shove.update(V, f, want, this.loose, up && !going && !busy && !reflex.handsUp && !reflex.antics.now?.on, dt), go = clamp(1.6 - mind.cmd[0], 0.3, 1);
    urge.bend = Math.max(urge.bend, this.shove.bend / go); urge.crouch = Math.max(urge.crouch, this.shove.crouch / go); urge.pace = shoving ? SHOVE.pace : 9; if (shoving) urge.vx += this.shove.drive / 0.35; urge.vy += this.shove.side / 0.35;
    const lean = this.around.update(V, f, balance.wobble, going || this.state === 'falling', this.loose, !busy && !shoving && !reflex.handsUp && this.state !== 'down', dt); this.holding = lean;
    if (this.state === 'falling' || going) { if (going) falling.t = 0; falling.done = falling.update(V, f, this.alert ? eyes.known : this.ground, busy || lean, dt) && !going; } else falling.done = false;

    // --- how hard each part pulls
    if (slack) motors.flex('all', 0.06);
    else {
      motors.flex('all', this.state === 'falling' ? FALL.soft : 1);
      if (this.state === 'falling') { motors.flex('armL', FALL.brace); motors.flex('armR', FALL.brace); motors.flex('trunk', Math.max(FALL.soft, FALL.right)); motors.flex('neck', 1.3); }
      else if (reflex.tense > 1) { const t = reflex.tense; for (const p of ['trunk', 'armL', 'armR', 'neck']) motors.flex(p, t); motors.flex('legL', 1 + 0.3 * (t - 1)); motors.flex('legR', 1 + 0.3 * (t - 1)); }
      if (this.state === 'down' && A.ways?.grit) motors.flex('all', Math.min(1, recovery.grit + A.ways.grit[2] * recovery.down));      // a half-hearted first go at getting up. The longer he lies there, the more he means it
      if (reflex.limp > 0) motors.loosen('all', reflex.dazed);
      for (const p in reflex.give) motors.loosen(p, 1 - reflex.give[p]);
    }
    motors.tune.strength = this.muscle * who.strength; motors.tune.stiffness = this.stiff * who.stiffness; motors.tune.damping = this.damping;

    // --- think: a target for every joint
    const mode = up ? 'walk' : 'getup', sc = A.scale[mode], out = this.out;
    if (up) balance.orders(want, urge, hands, f, mind, dt); else mind.cmd.fill(0);
    observe(V, A, this.alert ? eyes.known : this.ground, f, mind, this.obs);
    if (up && reflex.wind > 0) for (const k of [24, 47, 70]) for (let i = 0; i < 8; i++) this.obs[k + i] *= A.ways?.heed ?? REFLEX.heed;        // legs that listen to whirling arms lose their footing
    if (up) { balance.blur(this.obs, who.wobble, dt); balance.think(this.obs, out); } else { this.obs.fill(0, 78, 83); (this.state === 'down' ? recovery : falling).think(this.obs, out); }
    for (let i = 0; i < NA; i++) motors.base[i] = A.neutral[i] + sc[i] * out[i];
    motors.base[NECK[0]] = up ? clamp(want.look[0], -0.9, 0.9) : 0; motors.base[NECK[1]] = up ? clamp(want.look[1] - f.up[0] * 0.5, -0.5, 0.5) : 0;
    this.fingers.fidget(f, up && !busy && !lean && !shoving && !going && !threats.length && !reflex.antics.now && !reflex.sore && !(reflex.startle > 0) && balance.wobble < 0.25 && Math.abs(want.speed) < 0.1 && !want.grab, dt);
    motors.dangle = up && !busy && !shoving && !lean; if (A.loose) { const v = Math.hypot(f.comv[0], f.comv[1]); motors.firm = A.loose.firm[0] * clamp(1 - v / 0.5, 0, 1) + A.loose.firm[1] * clamp(v / 1.2 - 1.3, 0, 1); } motors.commit(V, dt); this.fingers.update(f, this.state, slack, dt);

    // he knows what his muscles were really told, and whether an arm is spoken for
    for (let i = 0; i < NA; i++) mind.act[i] = motors.taken[i] > 0.01 ? (motors.target[i] - A.neutral[i]) / sc[i] : out[i];
    for (let s = 0; s < 2; s++) { let w = 0; for (let k = 0; k < 4; k++) w = Math.max(w, motors.taken[15 + 4 * s + k]); mind.armBusy[s] = w > 0.5; }
  }

  /** in plain words, what he is up to */
  mood() {
    const f = this.f, v = Math.hypot(f.comv[0], f.comv[1]);
    if (this.state === 'falling') return 'Falling'; if (this.state === 'down') return this.tone < 0.4 ? 'Limp' : f.h < 0.45 ? 'Down, ' + Recovery.lying(f) : 'Getting up';
    if (this.around.hold[0] || this.around.hold[1]) return 'Holding on'; if (this.shove.on && this.shove.effort > 0.3) return 'Shoving'; if (this.reflex.doing && this.balance.wobble < 0.9) return this.reflex.doing[0].toUpperCase() + this.reflex.doing.slice(1);
    if (this.fingers.bit) return this.fingers.bit.like ? 'Thumbs up' : 'Waving'; if (this.balance.slip > 0.5) return 'Slipping'; if (this.balance.wobble > 0.45) return this.holding ? 'Reaching for support' : 'Losing his balance'; if (this.held()) return v > 0.4 ? 'Carrying' : 'Holding';
    const eye = this.sight; if (eye.dizzy > 0.3) return 'Seeing stars'; if (eye.take?.done) return 'Double take'; if (v < 0.35 && eye.on && eye.on.stare > 0.6) return 'Hypnotised by a ball'; if (v < 0.35 && eye.on?.person && eye.on.v[2] < -0.7) return 'Watching someone fall over';
    if (v > 2) return 'Running'; if (v > 0.35) return Math.abs(f.comv[0] - this.mind.cmd[0]) > 0.6 ? 'Stumbling' : 'Walking'; return this.mind.cmd[3] < -0.12 ? 'Crouching' : 'Standing';
  }
}
