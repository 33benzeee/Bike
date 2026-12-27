// Reflexes and anticipation. Takes what he has noticed coming (foresee.js), what has just hit
// him (contacts.js) and what it left him feeling (feelings.js), and turns it into urges: a start,
// then hands there, down a bit, turn away, back off, tense up; and after it, give way, stagger,
// hold the spot, look what it was. The body still has to carry them out with its muscles, and
// they may be too late or not enough. Reacting matters more to him than stopping the thing.
import { NA } from './senses.js';
import { NECK } from './poses.js';
import { gauss } from './balance.js';
import { Feelings } from './feelings.js';
import { Antics } from './antics.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), S1 = [1, -1], rnd = (a, b) => a + (b - a) * Math.random();
/** pick a key by weight */
const draw = (o) => { let r = Math.random() * Object.values(o).reduce((a, b) => a + Math.max(0, b), 0); for (const k in o) if ((r -= Math.max(0, o[k])) <= 0) return k; return Object.keys(o)[0]; };

export const REFLEX = {
  guardReach: 0.3,      // how far in front of what he protects he holds his palms (m)
  duck: 0.42, bend: 0.8,  // how deep he ducks at normal reaction size (m, rad)
  lean: 0.6, slip: 1.0, // to get his head off its line: how far he tips sideways (rad, positive is to his right), how fast he steps (m/s)
  backOff: 0.65,        // speed he backs away with (m/s)
  flail: 1, flailFrom: 0.45, // arms thrown out and against the tilt when he is losing it: how much, and the wobble that starts it
  startle: [0.3, 0.08, 0.02], // the worse the fright, the more his hands fly up to here, seen from each shoulder: ahead, outwards, up (m)
  tense: 1.25,          // muscle tone when bracing, before sturdiness
  after: 0.3,           // how long he stays covered once it should have hit (s)
  drama: 1,             // how much of a scene he makes of everything (0 none). Fear and reaction size do the rest
  beat: 0.45,           // how often it takes a moment to sink in, and then all at once
  windmill: 1,          // when he really is losing it his arms go round in circles: how big they are (0 never)
  whirlFrom: 0.9, whirlFor: 0.8, // the wobble that sets that off (less for a nervous man), and how long it takes to wear off, about (s)
  circle: [0.22, 0.14], lead: [0.8, 0.7], // how wide the circles are (m) and how far ahead of itself each hand reaches (rad): just in a panic, and how much more when he is really going over. How fast that makes them go round is up to the arms
  tight: 1.35, heed: 0.3, // meanwhile: how hard his trunk holds still, and how much of the whirling his balance is told about
  drop: 1.2,            // how easily a fright makes him drop what he is carrying. A hard man never does
  start: 1, startFor: 0.15, // the start he gives first: how big, and for how long (s): chin in, shoulders up, elbows in, knees soft
  least: 0.4,           // how much of a guard he puts up even for something he shrugs off or that will miss (0 none, 1 a full one)
  turnAway: 0.35, whirl: 1.8, // how often he turns his back on it instead of facing it, and how fast he turns (rad/s)
  lookAway: 0.8,        // how often a frightened man shuts it out at the last moment
  stagger: 0.55, reel: 0.5, // after a knock: how fast he goes with it for a few steps (m/s), and how far his trunk follows (rad)
  hurts: 11,            // a shove harder than this (Ns) makes him clutch the spot
  curious: 1,           // how long he looks at what hit him, what made that noise, who fell over (1 is about a second each)
  jumpy: 0.6, calm: 12, // how much a rattled man's fear goes up, and how long an ordinary one takes to calm down (s)
  wary: 0.8,            // how high he keeps his hands while more may be coming
  loud: 9,              // a thud makes him start from here: Ns of stop at a metre away
  near: 4.5,            // other people being hit or falling within this get a look (m)
  hide: 0.95, hideFor: 1.0, // covering his head while he is down: how firmly, and for at most how long before he gets up anyway (s)
  dazeHead: 16, dazeChest: 75,   // harder than this (Ns) and his muscles loosen for a moment, and at twice as much let go
};

export class Reflex {
  constructor(A, who, limbs, motors, fingers, events) {
    Object.assign(this, { A, who, limbs, motors, fingers, events }); motors.layer('wary', { rise: 3, fall: 1.6, speed: 6 }); motors.layer('gag', { rise: 9, fall: 4, speed: 13 }); motors.layer('flail', { rise: 9, fall: 3, speed: 14 }); motors.layer('whirl', { rise: 12, fall: 4, speed: 24 }); motors.layer('guard', { rise: 11, fall: 3.5, speed: 17 }); motors.layer('sore', { rise: 6, fall: 2.5, speed: 9 }); motors.layer('flinch', { rise: 20, fall: 5, speed: 22 }); motors.layer('head', { rise: 14, fall: 6, speed: 9 }); motors.layer('twist', { rise: 9, fall: 3, speed: 7 }); motors.layer('hide', { rise: 8, fall: 3, speed: 14 });
    this.feelings = new Feelings(A, who, REFLEX); this.antics = new Antics(A, who, limbs, motors, fingers, this.feelings); this.reset();
  }
  reset() { this.plans = new Map(); this.sore = null; this.startle = 0; this.away = 0; this.limp = 0; this.dazed = 0; this.give = {}; this.doing = ''; this.urge = { vx: 0, vy: 0, wz: 0, crouch: 0, bend: 0, hurry: 1, brake: 0 }; this.handsUp = false; this.tense = 1; this.jump = { k: 0 }; this.reel = null; this.gaze = null; this.hiding = 0; this.hidden = 0; this.wasUp = true; this.sinks = null; this.turned = [0, 0]; this.wind = 0; this.tip = [0, 0]; this.peril = null; this.jolt = 0; this.drops = null; this.feelings.reset(); this.antics.reset(); }

  /** give a start: chin in, shoulders up, elbows in, the arm on that side most of all. How it looks goes by how bad the fright is and where it comes from (rad, 0 in front, + from his left), and then a bit by chance */
  scare(k, away = 0, throws = false, from = -away) {
    k = clamp(k * REFLEX.start, 0, 1.2); if (k < 0.08 || (this.startle > 0 && k < this.jump.k)) return; const w = this.who; this.jolt = Math.max(this.jolt, k);
    const F = this.feelings, up = throws || Math.random() < 0.3 * F.drama * k; this.startle = REFLEX.startFor * (0.75 + 0.6 * k) + 0.12 * w.fear + (up ? 0.12 : 0); this.away = away || (Math.random() < 0.5 ? 1 : -1);
    const beside = Math.abs(Math.sin(from)), behind = Math.cos(from) < -0.3, arm = (s) => { const n = (S1[s] * from > 0 ? 1 : -1) * beside; return up ? [-1.7 - 0.8 * k - 0.35 * n + rnd(-0.2, 0.2), 0.35 + 0.4 * k - 0.15 * n + rnd(-0.15, 0.15), rnd(-0.2, 0.2), -1 + 0.6 * k + rnd(-0.2, 0.2)] : [-0.15 - 0.5 * k - 0.3 * k * n + (behind ? 0.35 * k : 0) + rnd(-0.15, 0.15), 0.15 + 0.2 * k + (behind ? 0.3 * k : 0) + rnd(-0.1, 0.1), 0.15 * n + rnd(-0.15, 0.15), -1.1 - 0.6 * k - 0.25 * n + rnd(-0.2, 0.2)]; };
    this.jump = { k, up, high: up ? 0 : clamp((behind ? 0.5 : 1.35) * k + rnd(-0.3, 0.2), 0, 1), arms: [arm(0), arm(1)], one: !up && beside > 0.6 && k < 0.6 ? (from > 0 ? 0 : 1) : -1, chin: 0.2 + 0.3 * k + rnd(-0.08, 0.08), side: 0.15 + 0.4 * beside + rnd(-0.08, 0.08), twist: this.away * (0.05 + 0.2 * k * beside) + rnd(-0.06, 0.06) };
  }

  /** decide, once, what to do about something coming. Different each time and for each person. */
  plan(t, wobble) {
    const w = this.who, r = Math.random, F = this.feelings, fear = this.feelings.fear, size = this.feelings.size, front = Math.abs(t.from) < 0.9, back = Math.abs(t.from) > 2.1, care = clamp(t.shove * 2.2 + (t.part === 'head' ? 0.35 : 0) + (fear - 0.5) * 0.9 + 0.25 * gauss(), 0, 1.6), aim = clamp(1 - w.miss / 0.16, 0, 1);
    const p = { id: t.id, t, src: [...t.p], for: 0, end: t.eta + REFLEX.after + 0.25 * fear * r(), care, guard: 0, arms: 'both', duck: 0, twist: 0, lean: 0, turn: 0, vx: 0, vy: 0, tense: 1, name: 'watches', wait: Math.max(0, t.know?.late || 0), near: r() * 0.08, away: r() < REFLEX.lookAway * fear, lead: r() < 0.5 ? 0 : 1 };
    const time = t.eta - p.wait, steady = wobble < 0.5, less = REFLEX.least * clamp(size * (0.6 + 0.8 * fear), 0.3, 1.5), mine = Math.sign(t.side || t.from) || 1;
    if (t.miss > t.size + 0.32) {                                 // it will only just miss
      p.missing = true; p.arms = 'one'; p.guard = less * (t.part === 'legs' ? 0.5 : 1); p.twist = -mine * 0.15 * size; if (fear + 0.3 * gauss() < 0.35) return p;
      p.name = 'leans away'; p.lean = t.side * 0.35 * size; p.guard = Math.max(p.guard, t.part === 'head' ? 0.75 : 0.5 * fear); p.duck = t.part === 'head' ? 0.2 * size : 0; if (steady) p.vy = -mine * 0.35 * size * (0.4 + fear); return p;
    }
    if (t.mass > 300 && t.eta > 0.8) { p.wait = Math.max(p.wait, t.eta - (1.75 - 0.6 * w.delay + 0.2 * r())); p.dither = { t: 0, way: r() < 0.5 ? 1 : -1 }; }        // too big to be true: it takes him until too late, and then he can't make up his mind
    if (care < 0.18) { p.name = 'shrugs it off'; p.tense = REFLEX.tense * w.brace; p.arms = 'one'; p.guard = less; p.twist = (front ? -mine : Math.sign(t.from)) * 0.25 * size; return p; }
    p.tense = REFLEX.tense * w.brace;
    if (F.drama < 0.55 && t.shove < 0.9 && !t.drop && r() < 0.75) { p.name = 'lets it come'; p.arms = 'one'; p.guard = less; p.away = false; return p; }      // a hard man barely lifts a hand
    if (t.part === 'head' && (t.drop || t.over + (t.know?.err?.[2] || 0) > 0) && time > 0.24 && steady && r() < 0.35 + 0.35 * aim) { p.duck = (0.7 + 0.5 * r()) * size; p.name = 'ducks'; p.guard = r() < 0.3 + 0.6 * fear ? 0.8 : 0.45; p.arms = p.guard > 0.5 ? 'wrap' : 'one'; if (t.drop) { p.guard = 1; p.arms = 'both'; } }
    else if (t.part === 'head' && !t.drop && !back && time > 0.22 && steady && r() < 0.3 + 0.35 * aim + 0.2 * (fear - 0.5)) { const way = -(Math.abs(t.side) > 0.02 ? Math.sign(t.side) : r() < 0.5 ? 1 : -1); p.lean = -way * REFLEX.lean * (0.8 + 0.4 * r()) * size; p.vy = way * REFLEX.slip * size; p.duck = 0.45 * size; p.guard = 1; p.arms = draw({ both: 1, wrap: 0.3 + 0.5 * fear, one: 0.3 }); p.name = 'slips it'; }      // head off its line, arms up on the way
    else if (t.part === 'legs') { p.name = 'steps aside'; if (steady && time > 0.35) p.vy = -(t.side || 1) * 0.6; p.duck = 0.25 * size; p.guard = less; p.arms = 'low'; if (!steady || time < 0.35) p.name = 'braces'; }
    else {
      p.guard = 1; p.duck = back ? 0.3 * size : 0.1 + 0.25 * r() * fear * size; p.fold = back ? 0.4 : 0; p.name = back ? 'hunches' : 'guards';
      if (!back) p.arms = draw({ both: 1, push: 0.7 * aim * (1.3 - fear), one: 0.35 * (1.4 - fear) * (t.shove < 0.7), cross: 0.35 + 0.4 * fear, wrap: (t.part === 'head' || care > 0.9 ? 0.9 : 0.35) * fear }); else if (r() < 0.5 * fear) p.arms = 'wrap';
      if (p.arms === 'push') p.name = 'pushes at it'; else if (p.arms === 'one') p.name = 'puts an arm up'; else if (p.arms === 'cross') p.name = 'crosses his arms'; else if (p.arms === 'wrap' && !back) { p.name = 'curls up'; p.duck += 0.2 * size; p.fold = 0.7; }
      if (!front && !back) { p.twist = Math.sign(t.from) * 0.35; p.name = 'turns a shoulder'; } else if (front && r() < REFLEX.turnAway * (0.5 + fear) && t.shove > 0.15) { const way = r() < 0.5 ? 1 : -1; p.twist = way * 0.5 * size; p.name = 'turns a shoulder'; if (steady && time > 0.35) { p.turn = way * REFLEX.whirl * clamp(0.5 + fear, 0.5, 1.2); if (fear > 0.4) { p.name = 'turns away'; p.away = true; } } }
    }
    if (front && steady && t.mass < 2.6 && r() < 0.9 * (F.drama - 0.75)) { p.name = 'cowers'; p.arms = 'wrap'; p.guard = 1; p.duck = 1.1 * size; p.fold = 0.9; p.away = true; p.lean = 0; p.vy = 0; p.end += 0.3; }      // the smaller the ball, the bigger the fuss
    if (steady && !back && t.shove > 0.5 && time > 0.3 && r() < 0.5 * F.drama) { p.freeze = Math.min(0.12 + 0.22 * r(), time * 0.45); p.scramble = true; }      // stands there with his arms out, and only then runs for it
    if (p.dither) { p.freeze = Math.min(rnd(0.45, 0.65), (t.eta - p.wait) * 0.45); p.scramble = true; p.turn = 0; }
    if (!steady) p.guard *= 0.75;                                   // he needs his arms to stay up
    if (!p.lean && steady && time > 0.4 && t.part !== 'legs' && t.shove > 0.12) {                     // give ground, along the way it is going
      const v = REFLEX.backOff * size * clamp(0.35 + t.shove, 0, 1.2) * (0.5 + fear); p.vx = -Math.cos(t.from) * v; p.vy = -Math.sin(t.from) * v * 0.8;
      if (t.shove > 1.2 && time > 0.65 && w.delay < 0.35) { const a = t.from + (t.side > 0 ? -1 : 1) * Math.PI / 2; p.vx = Math.cos(a) * 0.8 - 0.3 * Math.cos(t.from); p.vy = Math.sin(a) * 0.7; p.name = 'dodges'; }      // too heavy to stop: get out of the way
    }
    return p;
  }

  /** something touched him */
  felt(h, f, V) {
    const w = this.who, thing = typeof h.by === 'object' && h.by; if (h.spot && h.force > 250) this.antics.mark(h); if (!thing) return;
    this.events.push({ type: 'hit', part: h.part, region: h.region, force: h.force, by: thing.name });
    this.give[h.region === 'chest' || h.region === 'belly' ? 'trunk' : h.region === 'head' ? 'neck' : h.region] = clamp(h.force / 6000, 0.08, 0.45) / w.brace;       // that part gives with the blow, then pulls back
    const plan = [...this.plans.values()].find((p) => p.t.o === thing), F = this.feelings, k = clamp(h.force / 2200, 0, 1), B = h.dir.map((v) => -v), ahead = f.c * B[0] + f.s * B[1], left = f.c * B[1] - f.s * B[0], again = F.t - (F.struck.get(thing) ?? -9) < 0.5; if (h.force < 250 || again || F.came(thing, V, f) < 0.8) return;      // his own doing if it was not coming at him
    const l = Math.hypot(ahead, left) || 1, fresh = !plan || plan.for < plan.wait, jolt = fresh ? 0.55 + 0.35 * k + 0.4 * (F.fear - 0.5) : 0.3 * k + 0.25 * (F.fear - 0.3);
    if (fresh && Math.random() < REFLEX.beat * (0.4 + F.drama)) this.sinks = { t: rnd(0.22, 0.45), k: jolt + 0.4 * F.drama, away: Math.sign(left), from: Math.atan2(-left, -ahead) }; else this.scare(jolt, Math.sign(left), false, Math.atan2(-left, -ahead)); F.rattle((0.35 + 0.65 * k) * (fresh ? 1.25 : 0.8));
    const p = h.spot ? this.limbs.spot(V, h.part, h.spot).p : h.at, off = clamp((-f.s * (p[0] - f.x) + f.c * (p[1] - f.y)) / 0.1, -1, 1), turn = -off * (ahead / l) + 0.3 * (left / l) * Math.sign(ahead);        // which way the blow spins his shoulders, by where he felt it, + to his left
    if (!this.reel || k > this.reel.k) this.reel = { k, x: ahead / l, y: left / l, turn, region: h.region, wait: rnd(0.04, 0.09), left: rnd(0.3, 0.45) + 0.2 * k };
    if (this.wasUp) { const src = plan ? plan.src : [f.x - B[0] * 4, f.y - B[1] * 4, f.gnd + 1.5]; F.wonder(thing, src, !fresh); this.after(h, thing, src, ahead / l > 0.3, k); } else { if (F.t - (F.struck.get(thing) ?? -9) > 2.5) { this.hiding = Math.max(this.hiding, 0.3 + 0.5 * F.fear); this.peril = h.at.map((v, i) => v + 1.5 * h.dir[i]); } F.struck.set(thing, F.t); }
  }

  /** and once he has his wits back: what does he make of it? */
  after(h, o, src, behind, k) {
    const F = this.feelings, d = F.drama, leg = h.region.startsWith('leg'), low = h.part === 'pelvis' || (leg && h.part.startsWith('thigh')), wait = rnd(0.35, 0.7), brave = 1.2 - F.fear; if (o.driven && o.mass > 300) return;
    if (behind && low && d > 0.3) return this.antics.play('seat', { o, src, h, hit: k, wait: 0.12, rank: 3 });
    if (leg && Math.random() < 0.35 + 0.5 * d) return this.antics.play('hop', { o, src, h, hit: k, wait: 0.12, rank: 3, s: h.region === 'legR' ? 1 : 0 });
    const what = draw({ ask: 0.65, double: 0.6 * d, peek: 0.8 * F.fear * d, fist: 0.8 * brave * (0.35 + 0.65 * k), phew: 0.6 * F.fear * (1 - k), none: 0.35 * (1.3 - Math.min(1, d)) }); if (what !== 'none') this.antics.play(what, { o: o.driven ? null : o, src, h, hit: k, wait: what === 'peek' ? 0.05 : wait, rank: 2 });
  }

  /** the whole shove is in: does it daze him, does it hurt? */
  ache(shock, done, busy) {
    const w = this.who, k = Math.max(shock.head / REFLEX.dazeHead, shock.chest / REFLEX.dazeChest) / w.daze;
    if (k > 1) { if (this.limp < 0.2) { this.limp = Math.min(1.1, 0.15 + 0.3 * k); this.dazed = clamp(1.6 - 0.8 * k, 0.06, 0.8); this.events.push({ type: 'knock', force: Math.max(shock.head, shock.chest) * 60, out: this.dazed < 0.3 }); } }
    for (const h of done) if (typeof h.by === 'object' && h.push > REFLEX.hurts * w.daze && !busy && !(this.antics.now?.rank === 3) && (!this.sore || h.push > this.sore.push)) this.sore = { part: h.part, region: h.region, push: h.push, wait: 0.05 + w.delay * 0.4, left: (0.7 + 1.3 * Math.random()) * w.size * clamp(h.push / 35, 0.7, 1.5), look: Math.random() < 0.6, spot: h.spot };
  }

  /** @param c everything he knows right now: { V, f, threats, sights, things, others, held, wobble, slip, off, air, up, down, busy, holding: [left, right], still, look, dt } */
  update(c) {
    const { V, f, threats, dt } = c, w = this.who, F = this.feelings, u = this.urge, X = V.xpos, A = this.A, P = (b) => [X[3 * b], X[3 * b + 1], X[3 * b + 2]], H = P(A.head);
    u.vx = u.vy = u.wz = u.crouch = u.bend = u.brake = 0; u.hurry = 1; this.tense = 1; this.handsUp = false; this.doing = ''; this.limp = Math.max(0, this.limp - dt); this.startle = Math.max(0, this.startle - dt);
    const scare = F.update(c); if (scare) this.scare(scare.k, scare.away); if (this.sinks && (this.sinks.t -= dt) <= 0) { this.scare(this.sinks.k, this.sinks.away, false, this.sinks.from); this.sinks = null; } if (this.antics.scare) { this.scare(this.antics.scare, 0, this.antics.up); this.antics.scare = 0; this.antics.up = false; }
    if (F.news && c.up && !this.antics.now) { const n = F.news, r = Math.random(); if (n.what === 'fell' && r < 0.35 + 0.4 * F.drama) this.antics.play('ohno', { D: n.D, wait: rnd(0.25, 0.45) }); else if (n.what === 'bang' && r < 0.6 * F.drama) this.antics.play('double', { o: n.o, wait: 0.2 }); }
    if (c.up && !this.wasUp) { this.hidden = 0; const y = f.yaw + rnd(-0.3, 0.3), g = Math.random() < 0.5 ? 1 : -1; F.look([f.x + 4 * Math.cos(y + 0.9 * g), f.y + 4 * Math.sin(y + 0.9 * g), f.gnd + 1.4], 'round, back on his feet', 0.5 * REFLEX.curious, { wait: 0.2 }); F.look([f.x + 4 * Math.cos(y - 0.9 * g), f.y + 4 * Math.sin(y - 0.9 * g), f.gnd + 1.2], 'round, back on his feet', 0.5 * REFLEX.curious, { wait: 0.2 + 0.5 * REFLEX.curious }); const m = draw({ ask: 1, phew: 0.7, fist: 0.8 * (1.2 - F.fear), none: 0.7 }); if (m !== 'none') this.antics.play(m, { wait: rnd(0.5, 1.1) }); } this.wasUp = c.up;
    for (const t of threats) {                                    // a rattled man is quicker
      if (!t.seen && !(t.know && t.know.seen > 0.05 && t.know.seen >= t.know.need * (1 - 0.35 * F.nerves))) continue; let p = this.plans.get(t.id);
      if (!p) { p = this.plan(t, c.wobble); this.plans.set(t.id, p); this.events.push({ type: 'react', what: p.name, to: t.o.name, eta: t.eta, part: t.part }); this.scare((0.2 + 0.45 * F.fear + 0.35 * clamp(1 - t.eta / 0.6, 0, 1) + 0.15 * gauss()) * clamp(0.45 + t.shove, 0.4, 1.1) * (p.missing ? 0.7 : 1), -Math.sign(t.side || t.from), false, t.from); }
      p.t = t; p.end = Math.max(p.end, p.for + t.eta + 0.15);
    }
    let main = null;
    for (const [id, p] of this.plans) {
      p.for += dt; if (p.for > p.end) { this.plans.delete(id); if (F.t - (F.struck.get(p.t.o) ?? -9) > 1.5) { F.rattle(p.missing ? 0.18 : 0.25); F.look({ o: p.t.o }, 'where it went', rnd(0.6, 1.2) * REFLEX.curious, { rank: 2 }); F.look(p.src, 'whether more is coming', (0.3 + 0.7 * F.fear) * REFLEX.curious, { wait: rnd(0.7, 1.1) }); if (c.up) this.antics.play(draw({ phew: 0.8, peek: p.arms === 'wrap' ? 1.5 * F.drama : 0.2, double: 0.6 * F.drama * p.missing || 0, fist: 0.4 * (1.2 - F.fear) }), { o: p.t.o, src: p.src, wait: rnd(0, 0.2) }); } continue; }
      if (p.for < p.wait) continue; if (!main || p.care > main.care) main = p;
    }
    const start = this.startle > 0 ? Math.min(1, this.startle * 12) * this.jump.k * F.size : 0, free = (s) => !c.holding?.[s] || (main && main.care > 1.1); let look = c.look, see = null;
    if (c.up && c.wobble < 0.6) u.brake = clamp(0.6 * start + (main && main.t.eta < 0.6 && !main.missing ? 0.25 * main.care : 0), 0, 0.6);
    if (main && c.up) {
      const t = main.t, stuck = main.for < main.wait + (main.freeze || 0), soon = t.eta < 0.9, after = main.for > main.end - REFLEX.after - 0.1; this.doing = stuck ? 'freezes' : main.scramble ? 'scrambles' : main.name; this.tense = 1 + (main.tense - 1) * (soon ? 1 : 0.4);
      const go = stuck ? 0 : after ? 0.3 : main.scramble ? 1.5 : 1; u.vx += main.vx * go; u.vy += main.vy * go; u.hurry = 2.2; if (main.turn && !after && !stuck) u.wz += main.turn; if (main.scramble && !stuck && t.eta > (main.dither ? 0.3 : 0.5)) this.whirl(0.1);
      const d = main.dither; if (d && !stuck && t.eta > 0.05) { if ((d.t -= dt) <= 0) { d.t = rnd(0.28, 0.5); d.way *= -1; } u.vx = 1.5 * d.way * F.size; u.vy = 0; u.hurry = 3; }      // forwards? no, back! no, forwards!
      if (stuck) { u.brake = main.dither ? 0.95 : 0.6; if (main.dither) { this.motors.ask('twist', 0, clamp(t.from, -0.5, 0.5), 0.8); u.crouch = Math.max(u.crouch, 0.09); } if (!c.busy) for (let s = 0; s < 2; s++) if (free(s)) { const C = P(A.chest), big = main.dither ? 1 : 0, x = 0.2 - 0.1 * big, y = (0.45 + 0.07 * big) * S1[s], q = this.limbs.point(V, s, [C[0] + x * f.c - y * f.s, C[1] + x * f.s + y * f.c, C[2] + 0.06 + 0.1 * main.near + 0.36 * big]); for (let i = 0; i < 4; i++) this.motors.ask('guard', 15 + 4 * s + i, q[i], 0.9); } }
      else if (soon) { u.crouch = Math.max(u.crouch, REFLEX.duck * main.duck, 0.06 * main.care); u.bend = Math.max(u.bend, REFLEX.bend * main.duck * (main.fold ?? 1)); }
      if (main.twist && soon && !stuck) this.motors.ask('twist', 0, main.twist, 0.7);
      if (main.lean && soon && !stuck) this.motors.ask('twist', 1, main.lean, 0.85);
      if (main.guard && !stuck && t.eta < 0.85 + 0.2 * F.fear && !c.busy && !(this.wind > 0 && t.eta > (main.dither ? 0.3 : 0.5))) this.cover(V, f, t, main, P, free);
      const o = t.p; if (main.away && t.eta < 0.16) { const y = f.yaw + t.from + (Math.sign(main.twist || main.turn) || S1[main.lead]) * 1.5; see = { at: [H[0] + Math.cos(y), H[1] + Math.sin(y), H[2] - 0.45], why: 'away from it', for: 0.2 }; } else see = { at: o, why: 'what is coming', for: t.eta };      // eyes on it, and shut at the last moment
    }
    // a start: head down and away, shoulders up, elbows in, knees soft
    if (start > 0.02 && c.up) {
      const J = this.jump; this.doing ||= 'flinches'; if (!main) { see = null; look = [J.side * this.away * start, J.chin * start]; } else if (start > 0.35 && main.for < 0.2) { see = null; look = [0.5 * J.side * this.away * start, J.chin * start]; }
      if (!c.busy) for (let s = 0; s < 2; s++) if (free(s) && !(c.wobble > 0.6 || this.wind > 0)) {
        const T = REFLEX.startle, S = P(A.shoulders[s]), h = J.one === 1 - s ? 0.5 * J.high : J.high, fly = h > 0.05 && this.limbs.point(V, s, [S[0] + f.c * T[0] - f.s * T[1] * S1[s], S[1] + f.s * T[0] + f.c * T[1] * S1[s], S[2] + T[2]]); this.fingers.hands[s].high = J.up || h > 0.4;
        for (let i = 0; i < 4; i++) this.motors.ask('flinch', 15 + 4 * s + i, fly ? J.arms[s][i] + (fly[i] - J.arms[s][i]) * h : J.arms[s][i], Math.min(0.9, (J.one === 1 - s ? 0.4 : 0.8) * start * (main && main.t.eta < 0.25 ? 0.4 : 1)));
      }
      if (!main?.twist) this.motors.ask('twist', 0, J.twist * start, 0.6); u.crouch = Math.max(u.crouch, 0.07 * start); u.bend = Math.max(u.bend, 0.22 * start); u.hurry = Math.max(u.hurry, 2.2);
    }
    // the blow goes through him: shoulders spin or fold with it a beat later, and he goes a step or two its way
    const z = this.reel; if (z) {
      if (z.wait > 0) z.wait -= dt; else if ((z.left -= dt) <= 0) this.reel = null; else if (c.up) {
        const k = z.k * F.size * Math.min(1, z.left * 5) / w.brace; this.motors.ask('twist', 0, REFLEX.reel * z.turn * k, 0.8); if (!main?.lean) this.motors.ask('twist', 1, -0.5 * REFLEX.reel * z.y * k, 0.7);
        u.bend = Math.max(u.bend, k * (z.region === 'belly' ? 0.55 : z.x > 0 ? 0.25 : 0.12)); u.vx += REFLEX.stagger * z.x * k; u.vy += REFLEX.stagger * z.y * k; u.hurry = Math.max(u.hurry, 2); this.doing ||= 'staggers';
      }
    }
    this.wind = Math.max(0, this.wind - dt * (c.wobble < 0.3 ? 1.6 : 0.8)); const losing = Math.max(c.wobble, 0.85 * c.slip);
    if (c.up && !c.busy && !c.leaning) { if (c.wobble + 0.35 * c.slip > REFLEX.whirlFrom + 0.17 * (0.85 - F.drama) || c.air > 0.12) this.whirl(REFLEX.whirlFor * rnd(0.8, 1.3) * clamp(0.5 + 0.6 * F.drama, 0.6, 1.4)); this.flail(c.off, f, losing, c.air); if (this.wind > 0) { this.windmill(V, f, c.off, free, dt); this.tense = Math.max(this.tense, REFLEX.tight); } }
    const gag = c.up ? this.antics.update(c, u, !main && !(this.wind > 0) && !this.sore && !(start > 0.4 && this.antics.now?.name !== 'double' && this.antics.now?.rank !== 3)) : (this.antics.now = null);
    // it hurts there
    const q = this.sore; if (q) { if (q.wait > 0) q.wait -= dt; else if ((q.left -= dt * (q.eased ? 1.35 : 0.65)) <= 0) this.sore = null; else if (c.up && !main) { this.nurse(V, f, q, u, c.busy || this.wind > 0 || c.slip > 0.4, free); if (q.look && q.region !== 'head' && !(start > 0.1)) see = { at: P(A.partIds[A.parts.indexOf(q.part)]), why: 'where it hurts', for: q.left }; } }
    // curious, or on edge
    if (gag) { this.doing = gag.doing; see = gag.see && { at: gag.see, why: gag.doing, for: 0.2 }; }
    const g = F.gaze(V); if (!see && g && !(start > 0.3 && c.up)) see = g; u.wz += c.up && !main && c.wobble < 0.35 && gag?.doing !== 'hops about on one leg' ? F.turn(f, g, c.still && !this.sore) : 0;
    if (c.up && see === g && g && g.why === 'what hit him') { const d = Math.hypot(g.at[0] - f.x, g.at[1] - f.y); if (d < 1.6) u.bend = Math.max(u.bend, 0.16 * F.size); this.doing ||= 'looks what hit him'; }
    const edge = c.up && !main && !gag && !c.busy && c.wobble < 0.5 && F.t - F.lastHit < 12 ? clamp((F.nerves - 0.15) * 2.6, 0, 1) * REFLEX.wary * (c.still ? 1 : 0.45) : 0; if (edge > 0.05 && !this.sore) { this.onEdge(V, f, P(A.chest), edge, free); u.crouch = Math.max(u.crouch, 0.05 * edge * F.size); this.doing ||= g ? 'looks round' : 'is on edge'; }
    if (g && c.up) this.doing ||= 'looks at ' + g.why;
    // on the ground, and more is coming: arms over his head, knees up
    this.hiding = Math.max(0, this.hiding - dt); if (!c.up && !c.busy) {
      for (const t of threats) if (t.know?.seen > 0 && t.eta < 0.8 && t.miss < t.size + 0.5) { this.peril = [...t.p]; this.hiding = Math.max(this.hiding, t.eta + 0.3); } if (scare) this.hiding = Math.max(this.hiding, 0.6 * scare.k * F.size);
      if (this.hiding > 0 && c.down && f.h < 0.55 && this.hidden < REFLEX.hideFor) { this.hidden += dt; this.shelter(V, f, H); this.doing = 'covers his head'; see = null; look = [0, 0.5]; }
    }
    // a fright, with his arms full
    if (this.jolt) { if (c.held && c.up && !this.drops && Math.random() < clamp(REFLEX.drop * (F.drama - 0.55) * this.jolt, 0, 0.85)) { this.drops = { o: c.held, wait: rnd(0, 0.1) }; F.look({ o: c.held }, 'what he dropped', rnd(1.7, 2.4) * REFLEX.curious, { wait: rnd(0.45, 0.7), rank: 3.5 }); this.antics.play(draw({ ohno: 1, ask: 0.5, double: 0.3 }), { o: c.held, wait: rnd(1.3, 1.8), rank: 2 }); } this.jolt = 0; }
    // neck, and where his eyes want to go
    this.gaze = see; if (see && (c.up || c.down)) look = this.limbs.look(V, f, see.at);
    const neck = this.motors.layers.head; neck.speed = this.antics.whip ? 24 : 9; neck.fall = c.steady ? 6 : 25; if (look && (c.up ? c.steady && !(c.dizzy > 0.3 && !main) : this.hiding > 0)) { this.motors.ask('head', NECK[0], look[0]); this.motors.ask('head', NECK[1], look[1]); }
    for (const k in this.give) if ((this.give[k] -= dt * 1.6) <= 0) delete this.give[k];
    return u;
  }

  /** more may be coming: hands half up in front of him */
  onEdge(V, f, chest, k, free) {
    const L = [-f.s, f.c]; for (let s = 0; s < 2; s++) { if (!free(s)) continue; const r = 0.24 + 0.05 * s, g = S1[s] * 0.12, q = this.limbs.point(V, s, [chest[0] + f.c * r + L[0] * g, chest[1] + f.s * r + L[1] * g, chest[2] + 0.02 + 0.1 * this.feelings.nerves]); for (let i = 0; i < 4; i++) this.motors.ask('wary', 15 + 4 * s + i, q[i], Math.min(0.9, k)); }
  }

  /** lying there: arms round his head, more on the side it comes from, and that knee up highest, between him and it. The more scared, the smaller he makes himself. On his belly his legs can stay where they are */
  shelter(V, f, H) {
    const b = 9 * this.A.head, c = 9 * this.A.pelvis, R = V.xmat, X = V.xpos, y = [R[b + 1], R[b + 4], R[b + 7]], x = [R[b], R[b + 3], R[b + 6]], z = [R[b + 2], R[b + 5], R[b + 8]], belly = f.grav[0] > 0.6, P = 3 * this.A.pelvis, from = this.peril || [H[0], H[1], H[2] + 1.5], d = [0, 1, 2].map((k) => from[k] - X[P + k]), l = Math.hypot(...d) || 1, e = [0, 1, 2].map((k) => (from[k] - H[k]) / (Math.hypot(from[0] - H[0], from[1] - H[1], from[2] - H[2]) || 1));
    for (let s = 0; s < 2; s++) { const to = [0, 1, 2].map((k) => H[k] + 0.17 * z[k] + 0.12 * S1[s] * y[k] + (belly ? -0.04 : 0.1) * x[k] + 0.05 * e[k]), q = this.limbs.point(V, s, to); for (let i = 0; i < 4; i++) this.motors.ask('hide', 15 + 4 * s + i, q[i], REFLEX.hide); }
    if (belly) return; const left = (R[c + 1] * d[0] + R[c + 4] * d[1] + R[c + 7] * d[2]) / l, foot = -(R[c + 2] * d[0] + R[c + 5] * d[1] + R[c + 8] * d[2]) / l, small = clamp(0.35 + 0.6 * this.feelings.fear, 0.3, 1.2); this.motors.ask('hide', 2, 0.15 + 0.5 * small, 0.7);
    for (let s = 0; s < 2; s++) { const near = S1[s] * left; this.motors.ask('hide', 5 + 6 * s, clamp(-0.75 - 0.85 * small - 0.4 * near - 0.2 * foot, -2.2, -0.4), 0.7); this.motors.ask('hide', 6 + 6 * s, clamp(1.1 + 0.9 * small + 0.3 * near - 0.4 * Math.max(0, foot), 0.5, 2.4), 0.7); }
  }

  /** losing it, or nothing underfoot: arms out, swinging the way he tips, which takes some of the turn out of his body. Rock him and they swing with it. */
  flail(off, f, wobble, air) {
    const a = REFLEX.flail * Math.max(clamp((wobble - REFLEX.flailFrom) / 0.35, 0, 1), air > 0.12 ? 1 : 0); if (a < 0.05) return; const k = this.who.size;
    const ahead = clamp(3.2 * off[0] + 0.5 * f.up[0] + 0.22 * f.w[1], -1, 1) * k, left = clamp(3.2 * off[1] + 0.5 * f.up[1] - 0.22 * f.w[0], -1, 1) * k; this.doing ||= air > 0.12 ? 'is in the air' : '';
    for (let s = 0; s < 2; s++) { const q = [-0.7 + 1.5 * ahead - (air > 0.12 ? 0.5 : 0), 0.75 - 0.75 * S1[s] * left + (air > 0.12 ? 0.35 : 0), 0, -0.55]; for (let i = 0; i < 4; i++) this.motors.ask('flail', 15 + 4 * s + i, q[i], 0.85 * Math.min(1, a)); }
  }

  /** set his arms going round. How long is how much of a panic it is: it wears off as he gets steady again */
  whirl(secs) { if (!REFLEX.windmill) return; if (!(this.wind > 0)) this.turned.fill(0); this.wind = Math.max(this.wind, secs); }

  /**
   * Round and round, up on the side he is tipping to and back over the top. (The other way round he falls more often.)
   * Each hand is after a point on that circle a little ahead of where it really is, so how fast it goes round is up
   * to the arm: the worse he tips, the wider the circle and the further ahead the point.
   */
  windmill(V, f, off, free, dt) {
    const A = this.A, X = V.xpos, R = V.xmat, C = 9 * A.chest, q = Math.min(1, 8 * dt), T = this.tip; [0, 1].forEach((i) => { T[i] += (off[i] + 0.3 * f.up[i] + 0.06 * f.comv[i] - T[i]) * q; }); this.doing ||= 'windmills';
    const l = Math.hypot(...T) || 1, bad = clamp(l / 0.35, 0, 1.4), e = [T[0] / l, T[1] / l], k = REFLEX.windmill * clamp(0.55 + 0.5 * this.feelings.drama, 0.5, 1.1), lead = REFLEX.lead[0] + REFLEX.lead[1] * bad;
    for (let s = 0; s < 2; s++) {
      if (!free(s)) continue; const b = 3 * A.shoulders[s], P = 3 * A.palms[s], inward = Math.max(0, -S1[s] * e[1]), r = k * (REFLEX.circle[0] + REFLEX.circle[1] * bad) * (1 - 0.4 * inward), m = [0.06 + 0.14 * Math.abs(e[0]), S1[s] * (0.3 + 0.1 * Math.abs(e[1])), 0.04], h = [0, 1, 2].map((i) => R[C + i] * (V.site_xpos[P] - X[b]) + R[C + 3 + i] * (V.site_xpos[P + 1] - X[b + 1]) + R[C + 6 + i] * (V.site_xpos[P + 2] - X[b + 2]) - m[i]);
      const now = Math.atan2(h[2], h[0] * e[0] + h[1] * e[1]), to = now + lead; if (this.at?.[s] != null) this.turned[s] += Math.atan2(Math.sin(now - this.at[s]), Math.cos(now - this.at[s])); (this.at ||= [])[s] = now;
      const x = m[0] + r * Math.cos(to) * e[0], y = S1[s] * Math.max(0.08, S1[s] * (m[1] + r * Math.cos(to) * e[1])), z = m[2] + r * Math.sin(to), a = this.limbs.point(V, s, [0, 1, 2].map((i) => X[b + i] + R[C + 3 * i] * x + R[C + 3 * i + 1] * y + R[C + 3 * i + 2] * z), { stiff: 0 }); for (let i = 0; i < 4; i++) this.motors.ask('whirl', 15 + 4 * s + i, a[i], 0.95);
    }
  }

  /** arms between him and it, one way or another: worked out from where it will hit, and only as well as he aims */
  cover(V, f, t, p, P, free) {
    const A = this.A, w = this.who, head = P(A.head), chest = P(A.chest), e = t.know?.err || [0, 0, 0], how = p.arms, hi = t.part === 'head' || p.duck > 0.5 || how === 'wrap';
    const at = how === 'low' ? [chest[0], chest[1], chest[2] - 0.3] : hi ? [head[0], head[1], head[2] + 0.12] : [chest[0], chest[1], clamp(t.z, chest[2] + 0.02, chest[2] + 0.3)], L = [-f.s, f.c], back = Math.abs(t.from) > 2.1; this.handsUp = p.guard > 0.6;
    let ux = t.u[0], uy = t.u[1]; if (t.drop || back) { ux = f.c * 0.25; uy = f.s * 0.25; } const n = Math.hypot(ux, uy) || 1, lx = -uy / n, ly = ux / n, near = how === 'one' ? (Math.abs(t.from) > 0.5 && !back ? (t.from > 0 ? 0 : 1) : p.lead) : -1;
    for (let s = 0; s < 2; s++) {
      if (!free(s)) continue; let r = (hi ? 0.24 : REFLEX.guardReach) + p.near, g = S1[s] * (back || t.drop ? 0.13 : 0.09), up = t.drop || back ? 0.16 : hi ? 0.02 : 0.03 * S1[s], k = p.guard;
      if (how === 'push') { r += 0.12; g *= 1.25; } else if (how === 'cross') { r = s === p.lead ? 0.2 : 0.29; g *= -0.9; up += s === p.lead ? 0.04 : -0.03; } else if (how === 'wrap' && !back) { r = 0.13; g = S1[s] * 0.12; up = 0.1; } else if (how === 'one' && s !== near) { k *= 0.45; r *= 0.75; up -= 0.2; } else if (how === 'low') { r = 0.24; g = S1[s] * 0.14; }
      const to = [at[0] + ux * r + (back ? L[0] : lx) * g + e[0], at[1] + uy * r + (back ? L[1] : ly) * g + e[1], at[2] + up + e[2]];
      const q = this.limbs.point(V, s, to), side = Math.abs(t.from) > 0.9 && !back, far = side && Math.sign(t.from) !== S1[s];
      for (let i = 0; i < 4; i++) this.motors.ask('guard', 15 + 4 * s + i, q[i], Math.min(1, k * (far ? 0.55 : 1)));
      if (how === 'push') this.fingers.ask(s, 'flat', [ux, uy, 0.1], 1, [0, 0, 1]);
    }
  }

  /** hold the spot that hurts, there where he felt it, and fold up round it. It stops sooner with a hand on it */
  nurse(V, f, z, u, busy, free = () => true) {
    const A = this.A, { p, n } = this.limbs.spot(V, z.part, z.spot), L = [-f.s, f.c, 0], S = z.region, k = Math.min(1, z.left * 2) * this.who.size, low = { head: 0.1, chest: 0.28, belly: 0.45, legL: 0.5, legR: 0.5, armL: 0.12, armR: 0.12 }[S];
    u.bend = Math.max(u.bend, low * k); u.crouch = Math.max(u.crouch, (S.startsWith('leg') ? 0.08 : 0.05) * k); this.doing = 'holds his ' + (S.startsWith('leg') ? 'leg' : S.startsWith('arm') ? 'arm' : S); z.eased = false;
    if (busy) return; const y = -f.s * (p[0] - f.x) + f.c * (p[1] - f.y), one = S === 'chest' || S.startsWith('leg') || (S !== 'head' && z.push < 1.6 * REFLEX.hurts); z.side ??= S === 'armL' ? 1 : S === 'armR' ? 0 : S === 'chest' ? (y > 0.02 ? 1 : y < -0.02 ? 0 : Math.random() < 0.5 ? 1 : 0) : y > 0 ? 0 : 1;          // across his chest, but down his own side
    for (let s = 0; s < 2; s++) {
      if (!free(s) || (s !== z.side && (one || S.startsWith('arm')))) continue; const g = one || S.startsWith('arm') ? 0 : S1[s] * (S === 'head' ? 0.09 : 0.05), to = [0, 1, 2].map((i) => p[i] + 0.05 * n[i] + g * L[i]), P = 3 * A.palms[s]; if (Math.hypot(V.site_xpos[P] - to[0], V.site_xpos[P + 1] - to[1], V.site_xpos[P + 2] - to[2]) < 0.12) z.eased = true;
      const q = this.limbs.point(V, s, to); for (let i = 0; i < 4; i++) this.motors.ask('sore', 15 + 4 * s + i, q[i], 0.95); this.fingers.ask(s, 'cover', n.map((v) => -v));
    }
  }
}
