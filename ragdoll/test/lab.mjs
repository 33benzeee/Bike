// The ten situations he has to handle, plus his motors and his surroundings, each measured on the
// same physics the page runs. He never does the same thing twice, so most checks count over
// several tries.
//   node test/lab.mjs              everything (a few minutes)
//   node test/lab.mjs 2 3 motors   just those. Run a few at once in separate shells to save time.
import { make, run } from './lib.mjs';
import { room } from '../src/scenes.js';
import { LAB } from '../src/lab.js';
import { SILLY } from '../src/silly.js';
import { NA } from '../src/senses.js';
import { speedOf } from '../src/things.js';
import { N, MOTOR } from '../src/motors.js';
import { CHOICES } from '../src/wardrobe.js';
import { quat } from '../src/level.js';

const rows = [], ok = (k, name, pass, value) => { rows.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${String(k).padEnd(7)} ${name.padEnd(58)} ${value}`); };
const n2 = (x) => (Math.round(x * 100) / 100).toString(), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), rnd = (a, b) => a + (b - a) * Math.random();
const one = (o = {}) => make({ people: [{ start: [-20, -20, 0], ...o }] }), scene = (id) => make({ level: LAB.find((s) => s.id === id).make() });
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
    const world = (o = {}) => make({ people: [{ start: [2.75, -3.5, 0], ...o }], sweep: 0 }), take = (s, secs) => { const D = s.dummy; D.want.grab = true; let t = 0; while (!D.held() && t < secs) { s.step(); t += 0.005; } return D.held() ? t : 0; }, says = (t) => (t ? 'took it after ' + n2(t) + ' s' : 'left it');
    { const s = await world({ blind: true, deaf: true }), D = s.dummy, m = s.m, O = s.mj.mjtObj, tied = []; for (let e = 0; e < m.neq; e++) for (const b of [m.eq_obj1id[e], m.eq_obj2id[e]]) { const n = s.mj.mj_id2name(m, O.mjOBJ_BODY.value, b) || ''; if (/hand|index|middle|ring|little|thumb/.test(n)) tied.push(n); }
      ok('fingers', 'no joint anywhere can tie a hand to anything', !tied.length, `${tied.length} of ${m.neq} constraints`);
      const blind = take(s, 5); D.sight.blind = false; const seen = take(s, 12); ok('fingers', 'only goes for what he has seen or felt', !blind && seen > 0, `eyes shut: ${says(blind)}, eyes open: ${says(seen)}`); }
    { const off = async (d) => { const s = await world(), D = s.dummy, o = s.level.loose.find((q) => q.name === 'crate_10'), X = D.V.xpos, b = 3 * o.id; D.sight.where = (q) => (q === o ? [X[b], X[b + 1] + d, X[b + 2]] : null); let t = 0, miss = 9, felt = false; D.want.grab = true; while (!D.held() && t < 12) { s.step(); t += 0.005; if (!(felt ||= D.belief.feels(o))) miss = Math.min(miss, Math.abs(D.hands.middle()[1] - X[b + 1] - d)); } return { got: !!D.held(), t: D.held() ? t : 0, miss, felt }; };      // what he bumps into on the way he knows about, and may take after all
      const near = await off(0.06), far = await off(0.6); ok('fingers', 'reaches where he believes it is, and his hands find out', near.got && (!far.got || far.felt) && far.miss < 0.2, `6 cm wrong: ${says(near.t)}. 60 cm wrong: ${'hands ' + n2(far.miss) + ' m from where he thinks it is'}${far.felt ? ', then felt it' : ''}${far.got ? ' and took it' : ''}`); }
    { const walk = async (o) => { const L = room({ people: [{ start: [0, 0, 0], ...o }] }); L.loose.push({ name: 'it', kind: 'box', mass: 25, s: [0.3, 0.4, 0.55], p: [2.2, 0, 0.55], yaw: 0, mat: 'crate' }); const s = await make({ level: L }), D = s.dummy, it = L.loose.at(-1); run(s, 1); Object.assign(D.want, { speed: 0.7, dir: 0 }); let up = 0, t = 0; while (t < 12) { s.step(); t += 0.005; if (!up && D.shove.on) up = D.V.xpos[3 * it.id] - 0.3 - D.f.x; } return { up, far: D.V.xpos[3 * it.id] - 2.2 }; };
      const seen = await walk({}), blind = await walk({ blind: true, deaf: true }); ok('fingers', 'hands up for a heavy crate he sees, or once he has walked into it', seen.up > 0.6 && blind.up < 0.4 && seen.far > 0.15, `at ${n2(seen.up)} m seen, ${blind.up ? 'at ' + n2(blind.up) + ' m' : 'never'} with his eyes shut; pushed it ${n2(seen.far)} m and ${n2(blind.far)} m`); }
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
    const s = await make({ level: room() }), D = s.dummy; let w = 0; run(s, 15, () => { w = Math.max(w, D.balance.wobble); }); ok(1, 'stands on motors alone', D.falls === 0 && w < 0.3, `wobble ${n2(w)} at most`);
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
    ok(10, 'the alert one is quicker than the sleepy one', when[0].length >= 4 && mean(when[0]) < mean(when[2]) - 0.1, `${n2(mean(when[0]))} s and ${n2(mean(when[2]))} s`); ok(10, 'same ball, different outcomes', fell[4] > fell[3] && new Set(what.flat()).size >= 4, `frail falls ${fell[4]}, tough ${fell[3]}; ${new Set(what.flat()).size} kinds of reaction`);
  },
  async reacts() {
    const s = await one(), D = s.dummy, V = () => s.V.xpos, F = D.reflex.feelings, n = 14;
    const own = () => { const f = D.f, P = 3 * D.A.pelvis, X = V(); return [D.A.head, ...D.A.hands].map((b) => { const x = X[3 * b] - X[P], y = X[3 * b + 1] - X[P + 1]; return [f.c * x + f.s * y, -f.s * x + f.c * y, X[3 * b + 2] - f.gnd]; }); }, moved = (a, b) => a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1], p[2] - b[i][2]));
    /** throw it, then: did he notice, did it show, how big was it, did he look at the thing afterwards, what did he do */
    const go = (o, secs = 3.4, keep) => { if (!keep) s.reset(); run(s, 0.8); D.events.length = 0; const still = own(), box = s.throwAt(0, o), T = o.dist / o.speed, r = { saw: false, show: false, big: 0, look: 0, start: false, did: new Set() }; run(s, secs, (_, t) => { for (const e of D.events.splice(0)) if (e.type === 'react') r.saw = true; const m = moved(own(), still); if (r.saw && t < T + 0.4) r.show ||= m[0] > 0.06 || Math.max(m[1], m[2]) > 0.12; r.big += (m[0] + 0.5 * (m[1] + m[2])) * 0.02; r.start ||= D.reflex.startle > 0; if (D.reflex.antics.now?.t > 0) r.did.add(D.reflex.antics.now.name); const g = D.reflex.gaze, h = 3 * D.A.head, q = 9 * D.A.head, p = V().subarray(3 * box.id, 3 * box.id + 3), X = V(); if (t > T + 0.2 && g && Math.hypot(g.at[0] - p[0], g.at[1] - p[1]) < 0.3) { const v = [p[0] - X[h], p[1] - X[h + 1], p[2] - X[h + 2]]; if ((v[0] * s.V.xmat[q] + v[1] * s.V.xmat[q + 3] + v[2] * s.V.xmat[q + 6]) / Math.hypot(...v) > 0.6) r.look += 0.02; } }); return r; };
    let r = []; for (let i = 0; i < n; i++) r.push(go({ a: rnd(-0.7, 0.7), dist: 5.5, speed: rnd(5.5, 7.5), mass: rnd(0.8, 8), at: rnd(0.6, 1.6), side: rnd(-0.15, 0.15) })); const saw = r.filter((q) => q.saw); ok('reacts', 'shows it, every time he sees something coming', saw.length > 0.8 * n && saw.filter((q) => q.show).length >= saw.length - 1, `${saw.filter((q) => q.show).length} of ${saw.length}`);
    ok('reacts', 'has a look at what hit him', r.filter((q) => q.look > 0.2).length >= 0.6 * n, `${r.filter((q) => q.look > 0.2).length} of ${n}`); const did = new Set(r.flatMap((q) => [...q.did])); ok('reacts', 'and makes something of it, not always the same', did.size >= 4, [...did].join(', '));
    r = []; for (let i = 0; i < n; i++) r.push(go({ a: rnd(-0.5, 0.5), dist: 5.5, speed: 7, mass: 5, at: 1.4, side: (i % 2 ? 1 : -1) * rnd(0.55, 0.75) }, 1.8)); const near = r.filter((q) => q.saw); ok('reacts', 'gives a start at a near miss', near.filter((q) => q.start && q.show).length >= near.length - 2, `${near.filter((q) => q.start && q.show).length} of ${near.length}`);
    const size = (who) => { D.setTraits({ fear: 0.5, intensity: 0.5, ...who }); let b = 0; for (let i = 0; i < n; i++) b += go({ a: rnd(-0.3, 0.3), dist: 5.5, speed: 7, mass: 3, at: 1.3 }, 3).big / n; D.setTraits({ fear: 0.5, intensity: 0.5 }); return b; }, lo = size({ fear: 0.05, intensity: 0.1 }), mid = size({}), hi = size({ fear: 1, intensity: 1 }); ok('reacts', 'the more fear and reaction size, the bigger the scene', lo < mid && mid < hi && hi > 1.4 * lo, `${n2(lo)}, ${n2(mid)}, ${n2(hi)}`);
    const palms = () => mean(own().slice(1).map((p) => p[2])); let rest = 0; for (let k = 0; k < 3; k++) { s.reset(); run(s, 1); rest = palms(); for (let i = 0; i < 4; i++) go({ a: rnd(-0.4, 0.4), dist: 4, speed: 8, mass: 3, at: 1.3 }, 1.4, true); if (D.state === 'up') break; }      // about one in forty times the boxes put him on the floor: then he can't show it, and it is done again
    const jumpy = F.nerves; let up = 0; run(s, 3, () => { up = Math.max(up, palms() - rest); }); run(s, 14); ok('reacts', 'four in a row leave him jumpy, and it wears off', jumpy > 0.4 && F.nerves < 0.1 && up > 0.12, `nerves ${n2(jumpy)}, then ${n2(F.nerves)}; hands kept ${n2(up)} m higher meanwhile`);
    const lie = ['back', 'belly', 'side', 'back', 'belly', 'side'], c = await make({ level: room({ people: lie.map((lie, i) => ({ start: [0, (i - 2.5) * 2.4, 0], lie })) }) }), got = lie.map(() => 9), when = lie.map(() => 0); run(c, 0.4); c.dummies.forEach((d) => c.throwBox([d.f.x + 0.5, d.f.y + 0.2, 2.4], [-0.6, 0, 0], 4)); run(c, 12, (_, t) => c.dummies.forEach((d, i) => { const X = c.V.xpos, h = 3 * d.A.head; if (t < 2 && d.state === 'down') for (const b of d.A.hands) got[i] = Math.min(got[i], Math.hypot(X[3 * b] - X[h], X[3 * b + 1] - X[h + 1], X[3 * b + 2] - X[h + 2] - 0.1)); if (d.state === 'up' && !when[i]) when[i] = t; }));
    ok('reacts', 'pelted while he is down: arms to his head, then up again', got.filter((x) => x < 0.26).length >= 4 && when.every(Boolean), `hands within ${got.map((x) => n2(x)).join(', ')} m; up after ${when.map((x) => (x ? n2(x) : '-')).join(', ')} s`);
    const B = await make({ start: [1.75, -2.6, 0], sweep: 0 }), b = B.dummy, held = {}; for (const [k, who] of [['tough', { fear: 0.05, intensity: 0.1 }], ['nervous', { fear: 1, intensity: 1 }]]) { const h = held[k] = { had: 0, drop: 0, look: 0, fell: 0 }; b.setTraits(who); for (let i = 0; i < 16 && h.had < 8; i++) { B.reset(); run(B, 0.4); b.want.grab = true; run(B, 5); if (!b.held()) continue;      // the round man gets hold of it four times out of five: this is about dropping it
      h.had++; let d = false, look = 0; b.events.length = 0; B.throwAt(0, { a: rnd(-0.4, 0.4), dist: 5, speed: 7, mass: 4, at: 1.4, side: i % 2 ? 0 : 0.6 }); run(B, 4, () => { for (const e of b.events.splice(0)) d ||= e.type === 'dropped'; if (d && b.reflex.gaze?.why === 'what he dropped') look += 0.02; }); h.drop += d; h.look += look > 0.3; h.fell += b.falls > 0; b.want.grab = false; } }
    ok('reacts', 'a fright makes a nervous man drop what he carries, never a tough one', held.tough.had >= 6 && held.nervous.had >= 6 && !held.tough.drop && held.nervous.drop >= 3 && held.nervous.look >= 0.5 * held.nervous.drop, `tough ${held.tough.drop} of ${held.tough.had}, nervous ${held.nervous.drop} of ${held.nervous.had}, then looks at it ${held.nervous.look}; falls ${held.tough.fell + held.nervous.fell}`);
    const w = await scene('stumble'), W = w.dummy, round = []; for (let i = 0; i < 8; i++) { w.reset(); const at = (k) => { const X = w.V.xpos, R = w.V.xmat, c = 9 * W.A.chest, o = 3 * W.A.shoulders[k], P = 3 * W.A.palms[k], r = [0, 1, 2].map((j) => w.V.site_xpos[P + j] - X[o + j]); return [0, 2].map((j) => R[c + j] * r[0] + R[c + 3 + j] * r[1] + R[c + 6 + j] * r[2]); }; let was = [at(0), at(1)], area = [0, 0]; run(w, 6, () => { const now = [at(0), at(1)]; if (W.state === 'up' && W.reflex.wind > 0) for (const k of [0, 1]) area[k] += 0.5 * (was[k][0] * now[k][1] - was[k][1] * now[k][0]); was = now; }); round.push(Math.max(...area.map(Math.abs)) / (Math.PI * 0.04)); }
    ok('reacts', 'really losing it: his arms go round in circles', round.filter((x) => x > 1).length >= 6, `${round.map((x) => n2(x)).join(', ')} circles of 20 cm`);
    const c2 = await scene('car'), K = c2.dummy, fr = [], pa = []; for (let i = 0; i < 6; i++) { c2.reset(); let a = 0, b2 = 0, hit = false; run(c2, 5, () => { for (const e of K.events.splice(0)) hit ||= e.type === 'hit' && e.by === 'car'; if (!hit) { a += K.reflex.doing === 'freezes' ? 0.02 : 0; b2 += K.reflex.doing === 'scrambles' ? 0.02 : 0; } }); fr.push(a); pa.push(b2); }
    ok('reacts', 'a car: freezes, then panics, before it gets there', fr.filter((x) => x > 0.25).length >= 5 && pa.filter((x) => x > 0.3).length >= 5, `frozen ${fr.map((x) => n2(x)).join(', ')} s, panicking ${pa.map((x) => n2(x)).join(', ')} s`);
  },
  /**
   * No gag may be a stored move. A calm man, always the same one on the same spot, is told 20 times to do one and nothing
   * else happens, which is when a stored curve shows best. Over all 20 the joints it uses are told to move so and so much:
   * how much of that is one and the same curve in time? With gags on a timer it was 93 to 99% for most of them.
   */
  async gags() {
    const s = await one(), D = s.dummy, An = D.reflex.antics, arms = [15, 16, 17, 18, 19, 20, 21, 22], all = { ask: arms, double: [0, ...arms], peek: [1, ...arms], hop: [5, 6, 11, 12, ...arms], seat: [2, ...arms], fist: arms, phew: arms, ohno: arms }, share = {}, secs = {}; let flew = 0;
    const extra = Object.getOwnPropertyNames(Object.getPrototypeOf(An)).filter((k) => !(k in all) && /doing: '/.test(An[k].toString()) && k !== 'update'); for (const k of extra) all[k] = [0, 1, 2, ...arms];          // a new one is held to it as well
    for (const [name, joints] of Object.entries(all)) {
      const tries = []; for (let i = 0; i < 20; i++) { s.reset(); run(s, rnd(0.6, 1.4)); const f = D.f, told = []; let air = false; An.play(name, { src: [f.x + 3 * f.c, f.y + 3 * f.s, 1.4], s: 0, rank: 3 }); run(s, 6, () => { if (An.now) { told.push([...D.motors.target]); air ||= D.mind.load[0] + D.mind.load[1] < 5; } }); tries.push(told); if (name === 'hop') flew += air; }
      let sum = 0, rest = 0; for (const j of joints) { const at = [], every = []; for (let t = 0; t < 300; t++) { const q = tries.filter((r) => r[t]).map((r) => r[t][j]); if (q.length >= 5) { at.push(q); every.push(...q); } } const m = mean(every); for (const q of at) { const c = mean(q); for (const x of q) { sum += (x - m) ** 2; rest += (x - c) ** 2; } } }
      share[name] = sum ? 1 - rest / sum : 1; const len = tries.map((r) => 0.02 * r.length); secs[name] = Math.sqrt(mean(len.map((x) => (x - mean(len)) ** 2))) / mean(len);
    }
    const v = Object.values(share); ok('gags', 'none of them is a stored move', v.every((x) => x < 0.65) && mean(v) < 0.5, 'the same every time: ' + Object.entries(share).map(([k, x]) => `${k} ${Math.round(100 * x)}%`).join(', '));
    ok('gags', 'over when he has had enough, not when the time is up', Object.values(secs).every((x) => x > 0.08), 'spread in length: ' + Object.entries(secs).map(([k, x]) => `${k} ${Math.round(100 * x)}%`).join(', ')); ok('gags', 'hopping on one leg really leaves the floor', flew >= 10, `${flew} of 20`);
  },
  async twice() {
    const s = await one(), end = []; for (let i = 0; i < 4; i++) { s.reset(); run(s, 1); s.throwAt(0, { a: 0.2, dist: 5, speed: 7, mass: 8 }); run(s, 1.6); end.push([...head(s.dummy)]); } const d = Math.min(...end.flatMap((a, i) => end.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))); ok('twice', 'the same throw never plays out the same way', d > 0.01, `heads end up at least ${n2(d * 100)} cm apart`);
  },
  /** what his eyes are worth: only what a line of sight lands on may count, and it has to be good enough to act on */
  async eyes() {
    const deaf = { start: [0, 0, 0], deaf: true }, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], alone = (o = {}, L = {}) => make({ level: room({ people: [{ ...deaf, ...o }], ...L }) });
    /** throw, and note when he first sees it, when it sinks in, and how right he is */
    const watch = (s, o, wait = 0, each) => {
      const D = s.dummy, E = D.sight, r = { seen: 0, react: 0, lines: 0, off: [], fast: [], kg: [] }; s.reset(); run(s, 0.9 + 0.4 * Math.random() + wait, each); D.events.length = 0; const b = s.throwAt(0, { a: D.f.yaw + o.a, dist: 5.2, speed: 8, mass: 4, at: 1.25, ...o.how }), t0 = s.time;
      while (s.time < t0 + (o.secs || 0.72)) { s.step(); if (s.sub !== 1) continue; each?.(s); const T = s.time - t0, t = [...E.tracks.values()].find((q) => q.o === b), h = D.eyes.threats.find((q) => q.o === b), X = D.V.xpos, v = D.V.qvel; if (t && !r.seen) r.seen = T; if (!r.hit && T < 0.16) for (const x of E.label) r.lines += x === 2; for (const e of D.events.splice(0)) { if (e.type === 'react' && !r.react && !r.hit) r.react = T; if (e.type === 'hit') r.hit = T; }
        if (h && t.looks > 5 && T - r.seen > 0.1 && h.eta > 0.02) { r.off.push(Math.hypot(...[0, 1, 2].map((k) => h.p[k] - X[3 * b.id + k]))); r.fast.push(Math.hypot(...[0, 1, 2].map((k) => h.v[k] - v[b.dadr + k]))); r.kg.push(h.mass / b.mass); } r.each?.(s); } return r;
    };
    const many = (s, n, o, each) => Array.from({ length: n }, (_, i) => watch(s, { ...o, a: (o.a || 0) * (i % 2 ? 1 : -1) }, 0, each)), n = 14, count = (r) => r.filter((q) => q.react).length;
    const s = await alone(), front = many(s, n, {}); ok('eyes', 'sees a box, and it sinks in a little later', count(front) >= n - 1 && mid(front.map((q) => q.react)) > mid(front.map((q) => q.seen)) + 0.08, `seen after ${n2(mid(front.map((q) => q.seen)))} s, reacts after ${n2(mid(front.map((q) => q.react)))} s`);
    const all = (k) => front.flatMap((q) => q[k]); ok('eyes', 'judges where it is, how fast and how heavy', mid(all('off')) < 0.08 && mid(all('fast')) < 0.8 && Math.abs(Math.log(mid(all('kg')))) < 0.3, `off by ${n2(mid(all('off')) * 100)} cm, ${n2(mid(all('fast')))} m/s, weight x${n2(mid(all('kg')))}`);
    const far = many(s, n, { a: 1.3 }); ok('eyes', 'notices it from the corner of his eye', count(far) >= n - 2, `${count(far)} of ${n} from 75 deg, after ${n2(mid(far.filter((q) => q.react).map((q) => q.react)))} s`);
    const back = many(s, n, { a: 2.7 }); ok('eyes', 'with his ears off, nothing from behind', count(back) === 0 && back.every((q) => !q.seen || q.seen > 0.45), `${count(back)} of ${n}`);
    const b = await alone({ blind: true }), dark = many(b, n, {}); ok('eyes', 'with his eyes shut too, nothing at all', count(dark) === 0 && dark.every((q) => !q.seen), `${count(dark)} of ${n}`);
    // a wall 2 m high, a box lobbed over it from behind: he may only know once it clears the top
    const wall = await alone({}, { fixed: [{ mat: 'white', p: [2.6, 0, 1.0], s: [0.1, 3, 1.0], yaw: 0, pitch: 0, roll: 0 }] }), W = []; for (let i = 0; i < 8; i++) {
      wall.reset(); run(wall, 0.9 + 0.1 * i); const D = wall.dummy, o = wall.throwBox([5.2, 0.6 * Math.random() - 0.3, 1.1], [-5.6, 0, 5.2], 4), t0 = wall.time; let clear = 0, seen = 0, react = 0; D.events.length = 0;
      while (wall.time < t0 + 1.3) { wall.step(); if (wall.sub !== 1) continue; const H = 3 * D.A.head, X = D.V.xpos, B = 3 * o.id, ex = X[H] + 0.085, ez = X[H + 2] + 0.17, top = X[B + 2] + 0.29; if (!clear && (X[B] < 2.5 || top > ez + ((2.0 - ez) / (2.7 - ex)) * (X[B] - ex) - 0.02)) clear = wall.time - t0; if (!seen && [...D.sight.tracks.values()].some((q) => q.o === o)) seen = wall.time - t0; for (const e of D.events.splice(0)) if (e.type === 'react' && !react) react = wall.time - t0; } W.push({ clear, seen, react }); }
    ok('eyes', 'a box behind a wall does not exist until it clears the top', W.every((q) => q.seen >= q.clear - 0.021) && W.filter((q) => q.react).length >= 6, `in view after ${n2(mid(W.map((q) => q.clear)))} s, seen after ${n2(mid(W.map((q) => q.seen)))}, reacts after ${n2(mid(W.map((q) => q.react)))}`);
    // his own hands held up in front of his face (only the first moment counts: after that it comes in over the top of them). The wobbly man's are smaller and hang through a little: he has to hold them 4 cm higher to have them before his eyes
    const hands = (x) => { const D = x.dummy, f = D.f, h = 3 * D.A.head, X = D.V.xpos; for (let k = 0; k < 2; k++) { const y = k ? -0.036 : 0.036, q = D.limbs.point(D.V, k, [X[h] + 0.21 * f.c - y * f.s, X[h + 1] + 0.21 * f.s + y * f.c, X[h + 2] + (D.A.body === 'wobbly' ? 0.19 : 0.15)]); for (let i = 0; i < 4; i++) D.motors.ask('hands', 15 + 4 * k + i, q[i]); } };
    const cover = many(s, n, { how: { from: 1.5, at: 1.6 } }, hands), open = many(s, n, { how: { from: 1.5, at: 1.6 } }), got = (r) => mean(r.map((q) => q.lines)); ok('eyes', 'his own hands can hide it', got(cover) < 0.6 * got(open), `${n2(got(cover))} lines of sight land on it with his hands in front of his face, ${n2(got(open))} without`);
    // steps he has not looked at are not there
    const step = [{ mat: 'white', p: [3.2, 0, 0.13], s: [1.8, 2, 0.13], yaw: 0, pitch: 0, roll: 0 }], trip = async (o) => { const x = await alone(o, { fixed: step.map((q) => ({ ...q })) }), D = x.dummy; let fell = 0, w = 0; for (let i = 0; i < 10; i++) { x.reset(); D.want.speed = 0; run(x, 0.6 + 0.05 * i); w += D.sight.known.at(1.8, 0) > 0.1; D.want.speed = 1.3; D.want.dir = 0; run(x, 5); fell += D.falls > 0; } return { fell, w }; }, up = await trip({}), no = await trip({ blind: true });
    ok('eyes', 'knows a 26 cm step he has looked at, trips over one he has not', up.w >= 9 && no.w === 0 && no.fell > up.fell, `falls ${up.fell} of 10 looking, ${no.fell} of 10 blind`);
    // seeing stars, and staring at a ball rolling by
    const D = s.dummy, sway = () => { let q = [], g = D.sight.gaze; run(s, 1.5, () => q.push(g.yaw)); return Math.sqrt(mean(q.map((v) => (v - mean(q)) ** 2))); }; const often = (dizzy) => mean([0, 1, 2, 3, 4].map(() => { s.reset(); run(s, 1); D.sight.dizzy = dizzy; return sway(); })), calm = often(0), stars = often(3); ok('eyes', 'eyes wander after a knock on the head', stars > 0.2 && stars > 1.3 * calm, `${n2(calm * 57.3)} deg before, ${n2(stars * 57.3)} deg after`);
    let on = 0, m = 0; for (let i = 0; i < 6; i++) { s.reset(); run(s, 1); const ball = s.throwBox([3, 2.4, 0.13], [0, -1.3, 0], 3, 0.12); run(s, 0.3); run(s, 2.2, () => { m++; on += D.sight.on?.o === ball; }); } ok('eyes', 'follows a ball that rolls by', on > 0.7 * m, `${Math.round((100 * on) / m)}% of the time`);
    let twice = 0; for (let i = 0; i < 20; i++) { s.reset(); run(s, 1); s.throwBox([3, 2.2, 0.13], [0, -1.4, 0], 3, 0.12); run(s, 1.6, () => { for (const e of D.events.splice(0)) twice += e.type === 'doubletake'; }); } ok('eyes', 'now and then a double take', twice >= 2 && twice <= 14, `${twice} of 20`);
    const roll = { a: -0.5, how: {} }, lost = []; for (let i = 0; i < n; i++) { s.reset(); run(s, 0.8); s.throwBox([2.4, 2.6, 0.13], [-0.1, -1.3, 0], 3, 0.12); run(s, 1.4); D.events.length = 0; s.throwAt(0, { a: D.f.yaw + roll.a, dist: 5.2, speed: 8, mass: 4, at: 1.25 }); let t = 0; run(s, 0.75, (_, T) => { for (const e of D.events.splice(0)) if (e.type === 'react' && !t) t = T; }); lost.push(t || 0.75); }
    const free = many(s, n, { a: 0.5 }).map((q) => q.react || 0.75); ok('eyes', 'slower when his eyes are glued to something else', mean(lost) > mean(free) + 0.02, `reacts after ${n2(mean(lost))} s while watching a ball roll by, ${n2(mean(free))} s otherwise`);
    const shut = async (fear) => { const x = await alone({ traits: { fear } }), E = x.dummy.sight, t = []; for (let i = 0; i < 12; i++) { x.reset(); run(x, 0.9 + 0.05 * i); E.next = 99; x.dummy.events.length = 0; x.throwAt(0, { a: x.dummy.f.yaw, dist: 5.2, speed: 8, mass: 4, at: 1.25 }); let c = 0, hit = 0; while (!hit && x.time < 4) { x.step(); if (x.sub === 1) { c = E.closed ? c + 0.02 : 0; if (x.dummy.events.splice(0).some((e) => e.type === 'hit')) hit = 1; } } if (hit) t.push(c); } return mean(t); }, [brave, scared] = [await shut(0), await shut(1)];
    ok('eyes', 'shuts his eyes before it lands, sooner when scared', scared > brave + 0.03, `${n2(brave)} s before when brave, ${n2(scared)} s when scared`);
    const park = await make({ start: [0.9, -4.6, 0], sweep: 0 }), P = park.dummy; let scares = 0, walks = 0, astray = 0, looked = 0; for (const [x, y, dir] of [[0.9, -4.6, 0], [0, -2, -0.6], [2, -3, -1.2], [6, 2, 3]]) for (let i = 0; i < 3; i++) { park.start = [x, y, dir]; park.reset(); P.want.dir = dir; P.want.speed = 1.2; P.events.length = 0; walks++; run(park, 6, () => { for (const t of P.sight.tracks.values()) if (t.o && !t.o.driven && P.sight.time - t.last < 0.1 && t.looks > 10) { looked++; const o = 3 * t.o.id, X = P.V.xpos; if (!(Math.hypot(t.p[0] - X[o], t.p[1] - X[o + 1], t.p[2] - X[o + 2]) < 0.6)) astray++; } for (const e of P.events.splice(0)) if (e.type === 'react') { const h = P.eyes.threats.find((q) => q.o.name === e.to); if (h && Math.hypot(...speedOf(P.V, h.o)) < 0.4) scares++; } }); }
    ok('eyes', 'walks past things that stand still without a fright', scares <= 1, `${scares} frights in ${walks} walks`);
    ok('eyes', 'and knows where they are all the while', looked > 3000 && astray < 0.03 * looked, `${n2((100 * astray) / looked)}% of ${looked} glances more than 0.6 m off`);
    let ms = 0, k = 0; const E = D.sight, up8 = E.update.bind(E); E.update = (...a) => { const t = performance.now(); up8(...a); ms += performance.now() - t; k++; }; many(s, 6, {}); ok('eyes', 'cost', (ms / k) * 50 < 20, `${n2((ms / k) * 50)} ms per second of play`);
  },
  /** he knows what he saw, heard or felt, and nothing else */
  async senses() {
    const off = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), pos = (s, o) => [s.dummy.V.xpos[3 * o.id], s.dummy.V.xpos[3 * o.id + 1]], mid = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
    let s = await make({ level: room({ people: [{ start: [0, 0, 0], blind: true, deaf: true }] }) }), D = s.dummy, e = [], n = 0;
    for (let i = 0; i < 10; i++) { s.reset(); run(s, 1); const b = s.throwAt(0, { a: D.f.yaw + Math.PI, dist: 4, speed: 8, mass: 4, at: 1.25 }); run(s, 3, () => { const g = D.reflex.gaze; if (g && g.why === 'what hit him') e.push(off(g.at, pos(s, b))); }); }
    ok('senses', 'blind and hit from behind: he has to feel about for it', e.length > 50 && mid(e) > 0.3 && e.filter((x) => x < 0.05).length < 0.1 * e.length, `looks ${n2(mid(e))} m from where it lies`);
    s = await make({ level: room({ people: [{ start: [0, 0, 0] }] }) }); D = s.dummy; const known = (go, secs) => { let k = 0; const e = []; for (let i = 0; i < 14; i++) { s.reset(); run(s, 1); const b = go(D.f.yaw + Math.PI); let t = null; run(s, secs, () => { t ||= D.eyes.threats.find((q) => q.o === b && q.seen); if (t && !t.used) { t.used = 1; k++; e.push(off(t.p, pos(s, b))); } }); } return [k, e]; };
    const [quiet] = known((a) => s.throwAt(0, { a, dist: 5, speed: 8, mass: 4, at: 1.25 }), 0.58), [loud, how] = known((a) => s.throwBox([4 * Math.cos(a), 4 * Math.sin(a), 0.16], [-5 * Math.cos(a), -5 * Math.sin(a), 0], 7, 0.15), 1.2);
    ok('senses', 'a silent box from behind: nothing', quiet <= 1, `noticed ${quiet} of 14`); ok('senses', 'a heavy ball rolling up behind him: he often hears it, roughly', loud >= 4 && mean(how) > 0.2, `noticed ${loud} of 14, ${n2(mean(how))} m from where it is`);
    const L = room({ people: [{ start: [0, 0, 0] }, { start: [0, 1.7, 0] }] }); L.block('grey', -2, 2, 0.75, 0.9, 2.6); s = await make({ level: L }); D = s.dummy; e = []; let falls = 0;
    for (let i = 0; i < 10; i++) { s.reset(); run(s, 1); const B = s.dummies[1], h = 3 * B.A.head, X = () => [B.V.xpos[h], B.V.xpos[h + 1]]; s.throwAt(1, { a: 0, dist: 3, speed: 9, mass: 45, at: 1.3 }); let best = 9; run(s, 2.5, () => { for (const l of D.reflex.feelings.looks) if (l.at.D === B && l.at.last) best = Math.min(best, off(l.at.last, X())); }); falls += B.falls > 0; if (best < 9) e.push(best); }
    ok('senses', 'someone falls behind a wall: a thump over there, not a spot', falls >= 8 && e.length > 1 && e.filter((x) => x < 0.03).length <= 0.2 * e.length && mean(e) > 0.15, `${falls} falls, he looked round for ${e.length}, ${e.length ? n2(mean(e)) + ' m off at best' : 'no looks'}`);
    let hit = 0, felt = 0, saw = 0; for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + 0.4; s = await make({ start: [-6 + 1.5 * Math.cos(a), 1.6 + 1.5 * Math.sin(a), a + (Math.PI / 2) * (i % 2 ? 1 : -1)], sweep: 1.4 }); D = s.dummy; let v = 0, f = 0; run(s, 8, () => { v ||= [...D.sight.tracks.values()].some((t) => t.o?.name === 'sweeper'); f ||= D.events.splice(0).some((x) => x.type === 'hit' && x.by === 'sweeper'); }); hit++; felt += !!f; saw += !!v; }
    ok('senses', 'the sweeper in the park: he sees it and feels it', saw === hit && felt >= hit - 1, `saw it in ${saw}, felt it in ${felt} of ${hit}`);
  },
  async around() {
    let s = await scene('rail'), D = s.dummy, g = 0; let falls = 0; for (let i = 0; i < 4; i++) { s.reset(); run(s, 16, () => { for (const e of D.events.splice(0)) { g += e.type === 'grab'; } }); falls += D.falls; } ok('around', 'grabs the rail or the wall when he loses his balance', g >= 5 && falls <= 3, `${g} grabs in 64 s of pokes, falls ${falls}`);
    s = await one(); let seen = 0, back = 0; for (let i = 0; i < 10; i++) { seen += !!toss(s, { a: 0, speed: 8, mass: 4 }, 1.1).react; back += !!toss(s, { a: Math.PI, speed: 8, mass: 4 }, 0.6).react; } ok('around', 'cannot see behind him', back < seen, `noticed ${seen} of 10 from the front, ${back} of 10 from behind`);
    s = await scene('ice'); D = s.dummy; run(s, 14); const ice = D.falls; s = await scene('deck'); run(s, 18); console.log(`             ice for 14 s: ${ice} falls. Moving deck for 17 s: ${s.dummy.falls} falls`);
  },
  async hats() {
    const line = (o) => room({ people: CHOICES.map((wear, i) => ({ start: [0, (i - 3.5) * 3, 0], wear, ...o })) }), on = (s, w) => s.hats.filter((h) => h.hat === w).every((h) => !h.lost), all = (s) => CHOICES.filter((w) => on(s, w)).length;
    let s = await make({ level: line() }), nan = 0, press = 0, mistaken = 0; run(s, 20, () => { for (const D of s.dummies) { press = Math.max(press, D.touch.now[HEAD]); for (const e of D.events.splice(0)) mistaken += e.type === 'react' || e.type === 'hit'; } }); const stood = all(s);
    s.dummies.forEach((D) => { D.want.speed = 0.9; }); run(s, 12, (_, t) => s.dummies.forEach((D) => { D.want.dir = Math.floor(t / 3) * 2; })); for (const x of s.V.qpos) nan += !Number.isFinite(x); const falls = s.dummies.reduce((a, D) => a + D.falls, 0);
    ok('hats', 'stay on for 20 s of standing and a gentle walk', stood === 8 && all(s) >= 7 && !nan, `${stood} and ${all(s)} of 8`); ok('hats', 'nobody falls over because of one', falls === 0, `${falls} falls`); ok('hats', 'he does not mind it being there', mistaken === 0 && press < 60, `${mistaken} false alarms, presses with ${n2(press)} N at most`);
    { const s = await make({ level: line() }); run(s, 1); s.dummies.forEach((D) => D.reflex.antics.play('ohno', { src: [D.f.x + 2, D.f.y, 0.3], wait: 0, hit: 0.8 })); const near = s.dummies.map(() => 9), parts = s.dummies.map((D) => [...D.A.hands, ...Object.values(D.A.bones).flat(2).map((b) => b.body)]);
      run(s, 5, () => s.dummies.forEach((D, k) => { const X = D.V.xpos, R = D.V.xmat, h = D.A.head, { mid, half } = D.A.hull[HEAD]; for (const b of parts[k]) { const v = [0, 1, 2].map((i) => X[3 * b + i] - X[3 * h + i]), l = [0, 1, 2].map((i) => R[9 * h + i] * v[0] + R[9 * h + 3 + i] * v[1] + R[9 * h + 6 + i] * v[2]); near[k] = Math.min(near[k], Math.hypot(...l.map((q, i) => Math.max(0, Math.abs(q - mid[i]) - half[i])))); } }));
      ok('hats', 'survive his own hands on his head', all(s) >= 7 && near.filter((d) => d < 0.05).length >= 7, `${all(s)} of 8 still on, a hand or finger within ${near.map((d) => Math.round(100 * d)).join(', ')} cm of his head`); }
    s = await make({ level: line({ alert: false }) }); const off = CHOICES.map(() => 0), hit = CHOICES.map(() => 0); for (let i = 0; i < 6; i++) { s.reset(); run(s, 0.7); s.dummies.forEach((D, k) => s.shots.length > k && k % 2 === i % 2 && s.throwAt(k, { a: rnd(-0.6, 0.6), dist: 3, speed: 8, mass: 3, at: 1.78 })); const h = s.dummies.map(() => 0); run(s, 2.5, () => s.dummies.forEach((D, k) => { h[k] = Math.max(h[k], D.touch.now[HEAD]); })); s.dummies.forEach((D, k) => { if (k % 2 === i % 2 && h[k] > 150) { hit[k]++; off[k] += !on(s, CHOICES[k]); } }); }
    const H = hit.reduce((a, b) => a + b), F = off.reduce((a, b) => a + b); ok('hats', 'a 3 kg box to the head sends it flying', F >= 0.7 * H && H > 8, `${F} of ${H} (${CHOICES.map((w, k) => `${w} ${off[k]}/${hit[k]}`).join(', ')})`);
    const cost = async (wear) => { const s = await one({ wear }); run(s, 1); const t = performance.now(); run(s, 6); return (performance.now() - t) / 6; }, bare = await cost(), cone = await cost('cone'), three = await cost('stack'); console.log(`             cost per second of play: ${n2(bare)} ms bare, ${n2(cone)} with a cone, ${n2(three)} with three hats`);
  },
  async silly() {
    for (const g of SILLY) {
      const s = await scene(g.id), n = 4; let bad = 0, far = 0, high = 0, fell = 0, back = 0, ms = 0; const first = [];
      for (let i = 0; i < n; i++) {
        s.reset(); const down = s.dummies.map(() => 0), t0 = performance.now(); let f = 0;
        run(s, 20, () => { s.dummies.forEach((D, k) => { for (const e of D.events.splice(0)) { if (!f && (e.type === 'fall' || (e.type === 'hit' && e.force > 1500))) f = s.time; if (e.type === 'fall') { fell++; down[k] = 1; } if (e.type === 'up' && down[k]) { back++; down[k] = 0; } } }); });
        ms += performance.now() - t0; first.push(f || 20); const V = s.views(); for (const x of V.qpos) bad += !Number.isFinite(x);
        for (let b = 1; b < s.m.nbody; b++) if (!s.shots.some((o) => o.id === b && !o.live)) { far = Math.max(far, Math.hypot(V.xpos[3 * b], V.xpos[3 * b + 1])); high = Math.max(high, Math.abs(V.xpos[3 * b + 2])); }
      }
      const early = Math.min(...first), late = Math.max(...first);      // a thrown ball may roll a long way, but nothing takes off
      ok('silly', `${g.title}: starts, restarts, stays on the floor`, !bad && !s.hiccups && high < 8 && far < 200 && (fell < 3 || back >= 0.5 * fell), `${fell} falls, up again ${back}, ${n2(far)} m away at most, ${Math.round(ms / (20 * n))} ms per second`);
      ok('silly', `${g.title}: starts early, and differently`, mean(first) < 4 && late - early > 0.04, `first knock ${n2(early)} to ${n2(late)} s`); s.free();
    }
  },
};

/** how he lands, against the same body going limp the moment it tips over. Matched falls, and a lot of them for his head: single falls differ far too much, and even forty can be unlucky */
async function falling(k, id, shield) {
  const s = await scene(id), D = s.dummy, res = {}, dice = Math.random, times = shield ? 200 : 40;
  for (const slack of [false, true]) {
    const h = [], first = [];
    for (let i = 0; i < times; i++) {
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
