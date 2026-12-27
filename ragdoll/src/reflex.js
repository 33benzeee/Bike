// Reflexes and anticipation. Takes what he has noticed coming (foresee.js) and what has just hit
// him (contacts.js) and turns it into urges: hands there, down a bit, back off, tense up. The
// body still has to carry them out with its muscles, and they may be too late or not enough.
import { NA } from './senses.js';
import { NECK } from './poses.js';
import { gauss } from './balance.js';
import { speedOf } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), S1 = [1, -1];

export const REFLEX = {
  guardReach: 0.3,      // how far in front of what he protects he holds his palms (m)
  duck: 0.42, bend: 0.8,  // how deep he ducks at normal reaction size (m, rad)
  lean: 0.6, slip: 1.0, // to get his head off its line: how far he tips sideways (rad, positive is to his right), how fast he steps (m/s)
  backOff: 0.65,        // speed he backs away with (m/s)
  flail: 1, flailFrom: 0.45, // arms thrown out and against the tilt when he is losing it: how much, and the wobble that starts it
  start: [0.3, 0.08, 0.02],  // startled, his hands fly up to here, seen from each shoulder: ahead, outwards, up (m)
  tense: 1.25,          // muscle tone when bracing, before sturdiness
  after: 0.3,           // how long he stays covered once it should have hit (s)
  hurts: 16,            // a shove harder than this (Ns) makes him clutch the spot
  dazeHead: 16, dazeChest: 75,   // harder than this (Ns) and his muscles loosen for a moment, and at twice as much let go
};

export class Reflex {
  constructor(A, who, limbs, motors, events) {
    Object.assign(this, { A, who, limbs, motors, events }); motors.layer('flail', { rise: 9, fall: 3, speed: 14 }); motors.layer('guard', { rise: 11, fall: 3.5, speed: 17 }); motors.layer('sore', { rise: 6, fall: 2.5, speed: 9 }); motors.layer('flinch', { rise: 20, fall: 5, speed: 22 }); motors.layer('head', { rise: 14, fall: 6, speed: 9 }); motors.layer('twist', { rise: 6, fall: 3, speed: 5 });
    this.reset();
  }
  reset() { this.plans = new Map(); this.sore = null; this.bumped = null; this.recent = 0; this.startle = 0; this.away = 0; this.limp = 0; this.dazed = 0; this.give = {}; this.doing = ''; this.urge = { vx: 0, vy: 0, wz: 0, crouch: 0, bend: 0, hurry: 1 }; this.handsUp = false; this.tense = 1; }

  /** decide, once, what to do about something coming. Different each time and for each person. */
  plan(t, wobble) {
    const w = this.who, r = Math.random, front = Math.abs(t.from) < 0.9, back = Math.abs(t.from) > 2.1, care = clamp(t.shove * 2.2 + (t.part === 'head' ? 0.35 : 0) + (w.fear - 0.5) * 0.9 + 0.25 * gauss(), 0, 1.6);
    const p = { id: t.id, t, for: 0, end: t.eta + REFLEX.after + 0.25 * w.fear * r(), care, guard: 0, duck: 0, twist: 0, lean: 0, vx: 0, vy: 0, tense: 1, name: 'watches', wait: Math.max(0, t.know.late), near: r() * 0.08 };
    if (t.miss > t.size + 0.32) { if (w.fear + 0.3 * gauss() < 0.45) return p; p.name = 'leans away'; p.lean = t.side * 0.3 * w.size; p.guard = t.part === 'head' ? 0.7 : 0; p.vy = 0; return p; }      // it will only just miss
    if (care < 0.18) { p.name = 'shrugs it off'; p.tense = REFLEX.tense * w.brace; return p; }
    p.tense = REFLEX.tense * w.brace;
    const time = t.eta - p.wait, steady = wobble < 0.5;
    if (t.part === 'head' && (t.drop || t.over + t.know.err[2] > 0) && time > 0.24 && steady && r() < 0.35 + 0.35 * (1 - w.miss / 0.16)) { p.duck = (0.7 + 0.5 * r()) * w.size; p.name = 'ducks'; p.guard = r() < 0.3 + 0.6 * w.fear ? 0.8 : 0; if (t.drop) p.guard = 1; }
    else if (t.part === 'head' && !t.drop && !back && time > 0.22 && steady && r() < 0.3 + 0.35 * (1 - w.miss / 0.16) + 0.2 * (w.fear - 0.5)) { const way = -(Math.abs(t.side) > 0.02 ? Math.sign(t.side) : r() < 0.5 ? 1 : -1); p.lean = -way * REFLEX.lean * (0.8 + 0.4 * r()) * w.size; p.vy = way * REFLEX.slip * w.size; p.duck = 0.45 * w.size; p.guard = 1; p.name = 'slips it'; }      // head off its line, arms up on the way
    else if (t.part === 'legs') { p.name = 'steps aside'; if (steady && time > 0.35) p.vy = -(t.side || 1) * 0.6; p.duck = 0.25 * w.size; if (!steady || time < 0.35) p.name = 'braces'; }
    else { p.guard = 1; p.duck = back ? 0.3 * w.size : 0.1; p.fold = back ? 0.4 : 0; p.name = back ? 'hunches' : 'guards'; if (!front && !back) { p.twist = Math.sign(t.from) * 0.35; p.name = 'turns a shoulder'; } else if (front && r() < 0.35) { p.twist = (r() < 0.5 ? 1 : -1) * 0.4 * w.size; p.name = 'turns a shoulder'; } }
    if (!p.lean && steady && time > 0.4 && t.part !== 'legs' && t.shove > 0.12) {                     // give ground, along the way it is going
      const v = REFLEX.backOff * w.size * clamp(0.35 + t.shove, 0, 1.2) * (0.5 + w.fear); p.vx = -Math.cos(t.from) * v; p.vy = -Math.sin(t.from) * v * 0.8;
      if (t.shove > 1.2 && time > 0.65 && w.delay < 0.35) { const a = t.from + (t.side > 0 ? -1 : 1) * Math.PI / 2; p.vx = Math.cos(a) * 0.8 - 0.3 * Math.cos(t.from); p.vy = Math.sin(a) * 0.7; p.name = 'dodges'; }      // too heavy to stop: get out of the way
    }
    return p;
  }

  /** he has just felt this thing: for a while it is no surprise that it stands there */
  knows(thing) { this.bumped = thing; this.recent = 5; }

  /** something touched him */
  felt(h, f, V) {
    const w = this.who, thing = typeof h.by === 'object' && h.by; if (!thing) return;
    this.events.push({ type: 'hit', part: h.part, region: h.region, force: h.force, by: thing.name });
    this.give[h.region === 'chest' || h.region === 'belly' ? 'trunk' : h.region === 'head' ? 'neck' : h.region] = clamp(h.force / 6000, 0.08, 0.45) / w.brace;       // that part gives with the blow, then pulls back
    const stale = thing === this.bumped && this.recent > 0 && Math.hypot(...speedOf(V, thing)) < 0.5; this.knows(thing);       // standing still, and he has only just bumped it: that startles nobody twice
    const expected = stale || [...this.plans.values()].some((p) => p.t.o === thing); if (!expected && h.force > 300) { this.startle = 0.35 + 0.25 * w.fear; this.away = Math.sign(f.c * h.dir[1] - f.s * h.dir[0]) || 1; }
  }

  /** the whole shove is in: does it daze him, does it hurt? */
  ache(shock, done, busy) {
    const w = this.who, k = Math.max(shock.head / REFLEX.dazeHead, shock.chest / REFLEX.dazeChest) / w.daze;
    if (k > 1) { if (this.limp < 0.2) { this.limp = Math.min(1.1, 0.15 + 0.3 * k); this.dazed = clamp(1.6 - 0.8 * k, 0.06, 0.8); this.events.push({ type: 'knock', force: Math.max(shock.head, shock.chest) * 60, out: this.dazed < 0.3 }); } }
    for (const h of done) if (typeof h.by === 'object' && h.push > REFLEX.hurts * w.daze && !busy && (!this.sore || h.push > this.sore.push)) this.sore = { part: h.part, region: h.region, push: h.push, wait: 0.05 + w.delay * 0.4, left: (0.7 + 1.3 * Math.random()) * w.size * clamp(h.push / 35, 0.7, 1.5) };
  }

  /** @param c everything he knows right now: { V, f, threats, wobble, up, busy, steering, look, dt } */
  update(c) {
    const { V, f, threats, dt } = c, w = this.who, u = this.urge, X = V.xpos, A = this.A, P = (b) => [X[3 * b], X[3 * b + 1], X[3 * b + 2]];
    u.vx = u.vy = u.wz = u.crouch = u.bend = 0; u.hurry = 1; this.tense = 1; this.handsUp = false; this.doing = ''; this.limp = Math.max(0, this.limp - dt); this.startle = Math.max(0, this.startle - dt); this.recent -= dt;
    for (const t of threats) { if (!t.seen) continue; let p = this.plans.get(t.id); if (!p) { p = this.plan(t, c.wobble); this.plans.set(t.id, p); this.events.push({ type: 'react', what: p.name, to: t.o.name, eta: t.eta, part: t.part }); } p.t = t; p.end = Math.max(p.end, p.for + t.eta + 0.15); }
    let main = null;
    for (const [id, p] of this.plans) { p.for += dt; if (p.for > p.end) { this.plans.delete(id); continue; } if (p.for < p.wait) continue; if (!main || p.care > main.care) main = p; }
    let look = c.look;
    if (main && c.up) {
      const t = main.t, soon = t.eta < 0.9; this.doing = main.name; this.tense = 1 + (main.tense - 1) * (soon ? 1 : 0.4);
      const o = V.xpos.subarray(3 * t.o.id, 3 * t.o.id + 3), after = main.for > main.end - REFLEX.after - 0.1;
      u.vx += main.vx * (after ? 0.3 : 1); u.vy += main.vy * (after ? 0.3 : 1); u.hurry = 2.2;
      if (soon) { u.crouch = Math.max(u.crouch, REFLEX.duck * main.duck, 0.06 * main.care); u.bend = Math.max(u.bend, REFLEX.bend * main.duck * (main.fold ?? 1)); }
      if (main.twist && soon) this.motors.ask('twist', 0, main.twist, 0.7);
      if (main.lean && soon) this.motors.ask('twist', 1, main.lean, 0.85);
      if (main.guard && t.eta < 0.85 + 0.2 * w.fear && !c.busy) this.cover(V, f, t, main, P);
      look = this.limbs.look(V, f, t.eta < 0.13 && w.fear > 0.3 ? [X[3 * A.head] - (o[0] - X[3 * A.head]) + 0.001, X[3 * A.head + 1] + f.s, X[3 * A.head + 2] - 0.7] : o);      // eyes on it, and shut at the last moment
    }
    // an unexpected knock: head away, hands up in front of him
    if (this.startle > 0 && c.up) { const k = Math.min(1, this.startle * 4) * w.size; look = [0.6 * this.away * k, 0.35 * k]; this.doing ||= 'flinches'; if (!c.busy) for (let s = 0; s < 2; s++) { const S = P(A.shoulders[s]), T = REFLEX.start, q = this.limbs.point(V, s, [S[0] + f.c * T[0] - f.s * T[1] * S1[s], S[1] + f.s * T[0] + f.c * T[1] * S1[s], S[2] + T[2]]); for (let i = 0; i < 4; i++) this.motors.ask('flinch', 15 + 4 * s + i, q[i], 0.85 * k); } u.bend = Math.max(u.bend, 0.15 * k); }
    if (c.up && !c.busy && !c.leaning) this.flail(c.off, f, Math.max(c.wobble, 0.85 * c.slip), c.air);
    // it hurts there
    const z = this.sore; if (z) { if (z.wait > 0) z.wait -= dt; else if ((z.left -= dt) <= 0) this.sore = null; else if (c.up && !main) this.nurse(V, f, z, u, c.busy); }
    // neck
    if (look) { this.motors.ask('head', NECK[0], look[0]); this.motors.ask('head', NECK[1], look[1]); }
    for (const k in this.give) if ((this.give[k] -= dt * 1.6) <= 0) delete this.give[k];
    return u;
  }

  /** losing it, or nothing underfoot: arms out, swinging the way he tips, which takes some of the turn out of his body. Rock him and they swing with it. */
  flail(off, f, wobble, air) {
    const a = REFLEX.flail * Math.max(clamp((wobble - REFLEX.flailFrom) / 0.35, 0, 1), air > 0.12 ? 1 : 0); if (a < 0.05) return; const k = this.who.size;
    const ahead = clamp(3.2 * off[0] + 0.5 * f.up[0] + 0.22 * f.w[1], -1, 1) * k, left = clamp(3.2 * off[1] + 0.5 * f.up[1] - 0.22 * f.w[0], -1, 1) * k; this.doing ||= air > 0.12 ? 'is in the air' : '';
    for (let s = 0; s < 2; s++) { const q = [-0.7 + 1.5 * ahead - (air > 0.12 ? 0.5 : 0), 0.75 - 0.75 * S1[s] * left + (air > 0.12 ? 0.35 : 0), 0, -0.55]; for (let i = 0; i < 4; i++) this.motors.ask('flail', 15 + 4 * s + i, q[i], 0.85 * Math.min(1, a)); }
  }

  /** palms between him and it: worked out from where it will hit, and only as well as he aims */
  cover(V, f, t, p, P) {
    const A = this.A, w = this.who, head = P(A.head), chest = P(A.chest), e = t.know.err, hi = t.part === 'head' || p.duck > 0.5;
    const at = hi ? [head[0], head[1], head[2] + 0.12] : [chest[0], chest[1], clamp(t.z, chest[2] + 0.02, chest[2] + 0.3)], L = [-f.s, f.c], back = Math.abs(t.from) > 2.1; this.handsUp = true;
    let ux = t.u[0], uy = t.u[1]; if (t.drop || back) { ux = f.c * 0.25; uy = f.s * 0.25; } const n = Math.hypot(ux, uy) || 1, r = (hi ? 0.24 : REFLEX.guardReach) + p.near, lx = -uy / n, ly = ux / n;
    for (let s = 0; s < 2; s++) {
      const g = S1[s] * (back || t.drop ? 0.13 : 0.09), up = t.drop || back ? 0.16 : hi ? 0.02 : 0.03 * S1[s];
      const to = [at[0] + ux * r + (back ? L[0] : lx) * g + e[0], at[1] + uy * r + (back ? L[1] : ly) * g + e[1], at[2] + up + e[2]];
      const q = this.limbs.point(V, s, to), side = Math.abs(t.from) > 0.9 && !back, far = side && Math.sign(t.from) !== S1[s];
      for (let k = 0; k < 4; k++) this.motors.ask('guard', 15 + 4 * s + k, q[k], p.guard * (far ? 0.55 : 1));
    }
  }

  /** hold the spot that hurts, and fold up round it */
  nurse(V, f, z, u, busy) {
    const A = this.A, b = A.partIds[A.parts.indexOf(z.part)], X = V.xpos, R = V.xmat, L = [-f.s, f.c], S = z.region, k = Math.min(1, z.left * 2) * this.who.size, low = { head: 0.1, chest: 0.28, belly: 0.45, legL: 0.5, legR: 0.5, armL: 0.12, armR: 0.12 }[S];
    u.bend = Math.max(u.bend, low * k); u.crouch = Math.max(u.crouch, (S.startsWith('leg') ? 0.08 : 0.05) * k); this.doing = 'holds his ' + (S.startsWith('leg') ? 'leg' : S.startsWith('arm') ? 'arm' : S);
    if (busy) return; const c = [X[3 * b], X[3 * b + 1], X[3 * b + 2] + (S === 'head' ? 0.14 : S === 'chest' ? 0.12 : 0) - (S.startsWith('leg') ? 0.1 : 0)], out = S === 'head' ? 0.11 : 0.12;
    for (let s = 0; s < 2; s++) {
      if (S === 'armL' && s === 0) continue; if (S === 'armR' && s === 1) continue; if (S === 'legL' && s === 1) continue; if (S === 'legR' && s === 0) continue; if ((S === 'chest') && s === (z.side ??= Math.random() < 0.5 ? 0 : 1)) continue;
      const g = S1[s] * (S === 'head' ? 0.1 : S === 'belly' ? 0.06 : 0), q = this.limbs.point(V, s, [c[0] + f.c * out + L[0] * g, c[1] + f.s * out + L[1] * g, c[2]]); for (let i = 0; i < 4; i++) this.motors.ask('sore', 15 + 4 * s + i, q[i], 0.95);
    }
  }
}
