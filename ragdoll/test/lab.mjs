// The ten situations he has to handle, plus his motors and his surroundings, each measured on the
// same physics the page runs. He never does the same thing twice, so most checks count over
// several tries.
//   node test/lab.mjs              everything (a few minutes)
//   node test/lab.mjs 2 3 motors   just those. Run a few at once in separate shells to save time.
import { make, run } from './lib.mjs';
import { SCENES, room } from '../src/scenes.js';
import { NA } from '../src/senses.js';
import { N, MOTOR } from '../src/motors.js';
import { quat } from '../src/level.js';

const rows = [], ok = (k, name, pass, value) => { rows.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${String(k).padEnd(7)} ${name.padEnd(58)} ${value}`); };
const n2 = (x) => (Math.round(x * 100) / 100).toString(), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), rnd = (a, b) => a + (b - a) * Math.random();
const one = (o = {}) => make({ people: [{ start: [-20, -20, 0], ...o }] }), scene = (id) => make({ level: SCENES.find((s) => s.id === id).make() });
const outside = (s) => { let f = 0; for (const x of s.d.xfrc_applied) f += Math.abs(x); for (const x of s.d.qfrc_applied) f += Math.abs(x); return f; };
const head = (D) => D.V.xpos.slice(3 * D.A.head, 3 * D.A.head + 3), HEAD = 9, isArm = (p) => /arm|hand/.test(p);

/** throw something at him and write down what happens */
function toss(s, o, secs = 3) {
  const D = s.dummy, r = { react: 0, what: '', first: '', head: 0, up: 0, hit: 0 }, t = (o.dist || 5) / (o.speed || 8); s.reset(); run(s, rnd(0.6, 1)); D.events.length = 0; const palms = () => mean([0, 1].map((k) => D.V.xpos[3 * D.A.partIds[k ? 15 : 12] + 2] - D.f.gnd)), rest = palms(); s.throwAt(0, o);
  let T = 0; for (let i = 0; i < secs / 0.005; i++) {
    s.step(); T += 0.005; if (!r.hit) r.up = Math.max(r.up, palms() - rest); if (T < t + 0.4) r.head = Math.max(r.head, D.touch.now[HEAD]);
    for (const e of D.events.splice(0)) { if (e.type === 'react' && !r.react) { r.react = T; r.what = e.what; } if (e.type === 'hit' && !r.hit) { r.hit = T; r.first = e.part; } }
  }
  r.fell = D.falls > 0; r.at = [...D.f.com]; return r;
}

/** forearm out in front, palm up, and something put in his right hand. He closes his fingers on it, and then it is up to the fingers. */
async function handed(o) {
  const L = room({ people: [{ start: [-20, -20, 0], alert: false }] }); L.loose.push({ name: 'it', p: [50, 50, 0.5], yaw: 0, mat: 'crate', ...o }); const s = await make({ level: L }), D = s.dummy, V = D.V, A = D.A, it = s.m.body_jntadr[s.id('mjOBJ_BODY', 'it')], q = s.m.jnt_qposadr[it], P = 3 * A.palms[1], b = s.id('mjOBJ_BODY', 'it');
  let mode = 'open', face = [0, 0, 1]; const pose = [0.1, 0.12, 0, -1.5], hold = (secs, each) => { for (let i = 0; i < secs / 0.005; i++) { for (let k = 0; k < 4; k++) D.motors.ask('hands', 19 + k, pose[k]); D.fingers.ask(1, mode, face); s.step(); each?.(i * 0.005); } };
  const away = () => Math.hypot(...[0, 1, 2].map((k) => V.xpos[3 * b + k] - V.site_xpos[P + k]));
  hold(1); mode = 'ready'; hold(0.3); const M = V.xmat, h = 9 * A.hands[1], r = Math.max(...o.s.slice(1)), at = [0, 1, 2].map((k) => V.site_xpos[P + k] - 0.024 * M[h + 3 * k + 2] + (k === 2 ? 0.012 + r : 0)); V.qpos.set([...at, ...quat({ yaw: D.f.yaw + Math.PI / 2 })], q); V.qvel.fill(0, s.m.jnt_dofadr[it], s.m.jnt_dofadr[it] + 6); hold(0.08); mode = 'grip'; hold(0.7);
  return { s, D, V, hold, away, b, turn: (f) => { face = f; }, let: () => { mode = 'open'; } };
}

const tests = {
  async fingers() {
    { const s = await make({ start: [2.75, -3.5, 0], sweep: 0 }), D = s.dummy, m = s.m, O = s.mj.mjtObj, tied = []; for (let e = 0; e < m.neq; e++) for (const b of [m.eq_obj1id[e], m.eq_obj2id[e]]) { const n = s.mj.mj_id2name(m, O.mjOBJ_BODY.value, b) || ''; if (/hand|index|middle|ring|little|thumb/.test(n)) tied.push(n); }
      ok('fingers', 'no joint anywhere can tie a hand to anything', !tied.length, `${tied.length} of ${m.neq} constraints`);
      D.belief.eyes = { where: () => null }; D.want.grab = true; run(s, 5); const blind = D.held(); D.belief.eyes = { where: (o) => [...D.V.xpos.subarray(3 * o.id, 3 * o.id + 3)] }; let t = 0; while (!D.held() && t < 12) { s.step(); t += 0.005; } ok('fingers', 'only goes for what he has seen or felt', !blind && !!D.held(), `unseen: ${blind ? 'took it' : 'left it'}, seen: ${D.held() ? 'took it after ' + n2(t) + ' s' : 'left it'}`); }
    { const off = async (d) => { const s = await make({ start: [2.75, -3.5, 0], sweep: 0 }), D = s.dummy, V = D.V, o = s.level.loose.find((q) => q.name === 'crate_10'), X = V.xpos, b = 3 * o.id; D.belief.eyes = { where: (q) => (q === o ? [X[b], X[b + 1] + d, X[b + 2]] : null) }; D.want.grab = true; let t = 0; while (!D.held() && t < 12) { s.step(); t += 0.005; } const m = D.hands.middle(); return { got: !!D.held(), t, miss: Math.abs(m[1] - X[b + 1] - d) }; };
      const near = await off(0.06), far = await off(0.6); ok('fingers', 'reaches where he believes it is, and his hands find out', near.got && !far.got && far.miss < 0.2, `6 cm wrong: ${near.got ? 'took it after ' + n2(near.t) + ' s' : 'never took it'}. 60 cm wrong: ${far.got ? 'took it all the same' : 'hands ' + n2(far.miss) + ' m from where he thinks it is'}`); }
    const k = 'fingers', bar = { kind: 'box', mass: 1, s: [0.25, 0.022, 0.022] }, ball = { kind: 'ball', mass: 0.5, r: 0.042, s: [0.042, 0.042, 0.042] };
    for (const [name, o, most] of [['a bar', bar, 60], ['a ball', ball, 15]]) {
      const t = await handed(o), D = t.D, touching = () => { const on = new Set(), m = t.s.m; for (let i = 0; i < t.s.d.ncon; i++) { const c = t.s.d.contact.get(i), a = m.geom_bodyid[c.geom1], b = m.geom_bodyid[c.geom2]; c.delete(); if (a === t.b || b === t.b) on.add(t.s.mj.mj_id2name(m, t.s.mj.mjtObj.mjOBJ_BODY.value, a === t.b ? b : a)); } return [...on].filter((n) => /index|middle|ring|little|thumb/.test(n)); };
      const round = D.fingers.closed(1), on = touching(); t.turn([0, 0, -1]); t.hold(2.5); const kept = t.away() < 0.1;
      let pull = 0; t.hold(12, () => { if (t.away() < 0.12) { pull += 0.005 * 50; t.s.d.xfrc_applied[6 * t.b + 2] = -pull; } else t.s.d.xfrc_applied[6 * t.b + 2] = 0; });
      ok(k, `goes round ${name} with his fingers`, on.length >= 4 && on.some((n) => /thumb/.test(n)), `${on.length} finger bones on it, ${n2(round)} closed`); ok(k, `holds ${name} with the palm down`, kept, kept ? 'still there after 2.5 s' : 'dropped it'); ok(k, `lets go of ${name} when it is pulled hard enough`, pull > most && pull < 590, n2(pull) + ' N');
    }
    const s = await one(), D = s.dummy, V = D.V; let past = 0, jump = 0; run(s, 1);
    for (let i = 0; i < 60 / 0.005; i++) { if (i % 2000 === 1000) s.throwAt(0, { a: rnd(-3, 3), dist: 5, speed: 8, mass: 4 }); s.step(); for (const n in D.A.bones) for (const h of [0, 1]) for (const b of D.A.bones[n][h]) { past = Math.max(past, V.qpos[b.q] - b.hi, b.lo - V.qpos[b.q]); jump = Math.max(jump, Math.abs(V.qvel[b.v])); } }
    ok(k, 'a minute of standing and being thrown at: fingers in one piece', past < 0.45 && [0, 1].every((h) => Number.isFinite(D.fingers.closed(h))), `${n2(past)} rad past a stop at worst, fastest ${n2(jump)} rad/s`);
  },
  async motors() {
    const s = await one(), D = s.dummy, V = D.V, M = D.motors; let over = 0, jump = 0, past = 0, push = 0; const was = new Float64Array(N);
    for (const a of [0.3, 2, -1.5]) s.throwAt(0, { a, dist: 5 + 3 * Math.abs(a), speed: 8, mass: 9 }); was.set(M.target);
    run(s, 6, () => { for (let i = 0; i < N; i++) { over = Math.max(over, Math.abs(M.torque(V, i)) / (M.max[i] * MOTOR.limit)); if (M.taken[i] > 0.99) jump = Math.max(jump, Math.abs(M.target[i] - was[i]) / 0.02); if (i < NA) past = Math.max(past, V.qpos[s.A.qadr[i]] - s.A.hi[i], s.A.lo[i] - V.qpos[s.A.qadr[i]]); } was.set(M.target); push = Math.max(push, outside(s)); });
    ok('motors', 'torque never passes its limit', over <= 1.001, n2(over * 100) + '% of it at most'); ok('motors', 'reflex targets move, never jump', jump <= MOTOR.snap + 0.01, n2(jump) + ' rad/s at most'); ok('motors', 'joint stops hold, giving a little under a hard blow', past < 0.27, n2(past * 57.3) + ' deg past the stop at worst'); ok('motors', 'outside forces on him', push === 0, n2(push) + ' N');
    // a hand held out: a small weight sags it, a big one simply wins
    const sag = async (kg) => { const s = await one(), D = s.dummy; const b = D.A.partIds[12], m0 = s.m.body_mass[b]; run(s, 0.5); s.m.body_mass[b] = m0 + kg; let q = 0, n = 0; run(s, 2.5, (_, t) => { for (const [i, a] of [[15, -1.4], [16, 0.1], [17, 0], [18, -0.2]]) D.motors.ask('guard', i, a, 1); if (t > 1.5) { q += D.V.qpos[s.A.qadr[15]]; n++; } }); return q / n; };
    const [a, b, c] = await Promise.all([0, 2, 6].map(sag)); ok('motors', 'a load on the hand bends the arm down, more for more', a < b && b < c && c - a > 0.1, `${n2(-a * 57.3)}, ${n2(-b * 57.3)}, ${n2(-c * 57.3)} deg up with 0, 2 and 6 kg`);
  },
  async 1() {
    const s = await scene('stand'), D = s.dummy; let w = 0; run(s, 15, () => { w = Math.max(w, D.balance.wobble); }); ok(1, 'stands on motors alone', D.falls === 0 && w < 0.3, `wobble ${n2(w)} at most`);
  },
  async 2() {
    const s = await one(), r = []; for (let i = 0; i < 14; i++) r.push(toss(s, { a: rnd(-0.4, 0.4), dist: 5.5, speed: 7, mass: 5, at: 1.28 }, 2.2)); const hit = r.filter((q) => q.hit);
    ok(2, 'reacts before a box reaches him', hit.filter((q) => q.react && q.react < q.hit).length >= 13 - (14 - hit.length), `${hit.filter((q) => q.react && q.react < q.hit).length} of ${hit.length}, ${n2(mean(r.map((q) => q.react)))} s after it leaves`);
    ok(2, 'not at once, and not always as fast', Math.min(...r.map((q) => q.react || 9)) > 0.1 && Math.max(...r.map((q) => q.react)) - Math.min(...r.map((q) => q.react || 9)) > 0.04, `${n2(Math.min(...r.map((q) => q.react || 9)))} to ${n2(Math.max(...r.map((q) => q.react)))} s`);
    ok(2, 'palms come up first', mean(r.map((q) => q.up)) > 0.35, `${n2(mean(r.map((q) => q.up)))} m`); ok(2, 'arms take it, not the chest', hit.filter((q) => isArm(q.first)).length >= 0.6 * hit.length, `${hit.filter((q) => isArm(q.first)).length} of ${hit.length}`); ok(2, 'stays up', r.filter((q) => q.fell).length <= 2, `falls ${r.filter((q) => q.fell).length} of 14`);
    ok(2, 'more than one kind of reaction', new Set(r.map((q) => q.what)).size > 1, [...new Set(r.map((q) => q.what))].join(', '));
  },
  async 3() {
    const s = await one(), n = 14, f = (mass) => { let k = 0; for (let i = 0; i < n; i++) k += toss(s, { a: rnd(-0.25, 0.25), dist: 5.5, speed: 8, mass, at: 1.2 }, 2.6).fell; return k; }, a = f(3), b = f(40);
    ok(3, 'a 3 kg box does not floor him, 40 kg does', a <= 1 && b >= 11, `${a} and ${b} falls of ${n}`);
  },
  async 4() {
    const s = await scene('push'), D = s.dummy; let w = 0, steps = 0, on = [1, 1], hits = 0; run(s, 26, () => { w = Math.max(w, D.balance.wobble); [D.mind.load[0], D.mind.load[1]].forEach((z, k) => { const g = z > 40; if (g && !on[k]) steps++; on[k] = g; }); for (const e of D.events.splice(0)) hits += e.type === 'hit' && e.by === 'rod'; });
    ok(4, 'poked from every side: steps and settles', D.falls <= 1 && w > 0.5 && steps > 6, `falls ${D.falls}, ${hits} hits, ${steps} steps, wobble up to ${n2(w)}`);
  },
  async 5() {
    const s = await scene('stumble'), D = s.dummy; let fell = 0, off = 0, w = 0; for (let i = 0; i < 6; i++) { s.reset(); let on = [1, 1], n = 0; run(s, 5.5, (_, t) => { if (D.balance.wobble > 0.3 && t > 2.5) { w += 0.02 / 6; [D.mind.load[0], D.mind.load[1]].forEach((z, k) => { const g = z > 40; if (g && !on[k]) n++; on[k] = g; }); } }); fell += D.falls > 0; off += n / 6; }
    ok(5, 'shoved while walking: saves it with a few steps', fell <= 2 && off >= 2, `falls ${fell} of 6, ${n2(off)} steps while off balance, for ${n2(w)} s`);
  },
  async 6() { await falling(6, 'fall'); }, async 7() { await falling(7, 'fall', true); },
  async 8() {
    const s = await scene('up'); const t = [0, 0, 0, 0]; run(s, 12, (_, T) => s.dummies.forEach((D, i) => { if (D.state === 'up' && !t[i]) t[i] = T; })); ok(8, 'gets up from back, belly, side and sitting', t.every(Boolean), t.map((x) => (x ? n2(x) : '-')).join(', ') + ' s');
    const lie = ['back', 'belly', 'side', 'sit', 'back', 'belly', 'side', 'sit'], c = await make({ level: room({ slick: 0.05, people: lie.map((lie, i) => ({ start: [0, (i - 3.5) * 1.7, 0], lie, alert: false })) }) }), u = lie.map(() => 0); run(c, 16, (_, T) => c.dummies.forEach((D, i) => { if (D.state === 'up' && !u[i]) u[i] = T; }));
    ok(8, 'and on ice with a grip of 0.05', u.filter(Boolean).length >= 6, `${u.filter(Boolean).length} of 8, ${u.map((x) => (x ? n2(x) : '-')).join(', ')} s`);
  },
  async 9() {
    const s = await one(), n = 30, box = { dist: 3, speed: 8, mass: 11, at: 1.3 }; let calm = 0, off = 0, D = s.dummy;
    for (let i = 0; i < n; i++) { const a = rnd(-3, 3); calm += toss(s, { a, ...box }, 2.2).fell; s.reset(); run(s, 0.8); s.throwAt(0, { a, dist: 1.6, speed: 9, mass: 9, at: 1.3 }); run(s, 0.45); s.throwAt(0, { a: a + 0.5, ...box, dist: 2 }); run(s, 2.2); off += D.falls > 0; }
    ok(9, 'the same box is worse when he is already off balance', off > calm, `${off} falls of ${n} when stumbling, ${calm} of ${n} when steady`);
  },
  async 10() {
    const who = ['alert', 'nervous', 'sleepy', 'tough', 'frail', 'drunk'], s = await scene('people'), when = who.map(() => []), what = who.map(() => []), fell = who.map(() => 0);
    for (let i = 0; i < 5; i++) { s.reset(); run(s, 4.5, (_, T) => s.dummies.forEach((D, k) => { for (const e of D.events.splice(0)) if (e.type === 'react' && T < 3 && what[k].length <= i) { when[k].push(T - 1.3); what[k].push(e.what); } })); s.dummies.forEach((D, k) => { fell[k] += D.falls > 0; }); }
    who.forEach((w, k) => console.log(`             ${w.padEnd(8)} reacts after ${when[k].length ? n2(mean(when[k])) : '-'} s, falls ${fell[k]} of 5: ${what[k].join(', ')}`));
    ok(10, 'the alert one is quicker than the sleepy one', mean(when[0]) < mean(when[2]) - 0.1, `${n2(mean(when[0]))} s and ${n2(mean(when[2]))} s`); ok(10, 'same ball, different outcomes', fell[4] > fell[3] && new Set(what.flat()).size >= 4, `frail falls ${fell[4]}, tough ${fell[3]}; ${new Set(what.flat()).size} kinds of reaction`);
  },
  async twice() {
    const s = await one(), end = []; for (let i = 0; i < 4; i++) { s.reset(); run(s, 1); s.throwAt(0, { a: 0.2, dist: 5, speed: 7, mass: 8 }); run(s, 1.6); end.push([...head(s.dummy)]); } const d = Math.min(...end.flatMap((a, i) => end.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))); ok('twice', 'the same throw never plays out the same way', d > 0.01, `heads end up at least ${n2(d * 100)} cm apart`);
  },
  async around() {
    let s = await scene('rail'), D = s.dummy, g = 0; let falls = 0; for (let i = 0; i < 4; i++) { s.reset(); run(s, 16, () => { for (const e of D.events.splice(0)) { g += e.type === 'grab'; } }); falls += D.falls; } ok('around', 'grabs the rail or the wall when he loses his balance', g >= 5 && falls <= 3, `${g} grabs in 64 s of pokes, falls ${falls}`);
    s = await one(); let seen = 0, back = 0; for (let i = 0; i < 10; i++) { seen += !!toss(s, { a: 0, speed: 8, mass: 4 }, 1.1).react; back += !!toss(s, { a: Math.PI, speed: 8, mass: 4 }, 0.6).react; } ok('around', 'cannot see behind him', back < seen, `noticed ${seen} of 10 from the front, ${back} of 10 from behind`);
    s = await scene('ice'); D = s.dummy; run(s, 14); const ice = D.falls; s = await scene('deck'); run(s, 18); console.log(`             ice for 14 s: ${ice} falls. Moving deck for 17 s: ${s.dummy.falls} falls`);
  },
};

/** how he lands, against the same body going limp the moment it tips over. 40 matched falls each: single falls differ far too much to say anything */
async function falling(k, id, shield) {
  const s = await scene(id), D = s.dummy, res = {}, dice = Math.random;
  for (const slack of [false, true]) {
    const h = [], first = [];
    for (let i = 0; i < 40; i++) {
      let seed = 5000 + 7919 * i; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      s.reset(); D.want.limp = false; let a = 0, arm = 0, tip = 0, fell = false;
      while (s.time < 3.8) {
        s.step(); const T = D.touch.now; if (!tip && s.time > 1.2 && (D.state !== 'up' || D.balance.wobble > 0.9)) tip = s.time; if (slack && tip) D.want.limp = true; fell ||= D.state !== 'up';
        if (tip && s.time > tip + 0.05 && D.f.h < 1.2) { a = Math.max(a, D.touch.acc[HEAD]); if (!arm && fell) { if (T[11] + T[12] + T[14] + T[15] > 60) arm = 1; else if (T[0] + T[7] + T[8] + T[9] > 60) arm = 2; } }
      }
      if (fell) { h.push(a); first.push(arm === 1); }
    }
    D.want.limp = false; res[slack] = { h: mean(h), hard: h.filter((x) => x > 40).length, n: h.length, arm: first.filter(Boolean).length };
  }
  Math.random = dice; const a = res.false, b = res.true;
  if (shield) ok(k, 'his head lands softer than when he goes limp', a.h < 0.8 * b.h, `${n2(a.h)} against ${n2(b.h)} Ns, hard knocks ${a.hard} of ${a.n} against ${b.hard} of ${b.n}`); else ok(k, 'really falls, and puts his arms out first', a.n >= 25 && a.arm >= 0.55 * a.n && a.arm / a.n > b.arm / b.n, `${a.n} falls of 40, arms first ${a.arm}, against ${b.arm} of ${b.n} when limp`);
}

const want = process.argv.slice(2); for (const k of want.length ? want : Object.keys(tests)) await tests[k]();
if (rows.includes(false)) { console.log('\nsome checks failed'); process.exit(1); } process.exit(0);
