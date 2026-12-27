// One check per build stage, measured on the same physics the page runs.
//   node test/stages.mjs            all stages
//   node test/stages.mjs 5 6        just those
import { make, run } from './lib.mjs';
import { NA } from '../src/senses.js';

const rows = []; const ok = (stage, name, pass, value) => { rows.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${stage}  ${name.padEnd(52)} ${value}`); };
const n2 = (x) => (Math.round(x * 100) / 100).toString(), deg = Math.PI / 180;
const open = [-20, -20, 0];                                     // empty floor, nothing to bump into
const go = (s, dir, speed) => { s.dummy.want.dir = dir; s.dummy.want.speed = speed; };
const quiet = (s) => { let f = 0; for (const x of s.d.xfrc_applied) f += Math.abs(x); for (const x of s.d.qfrc_applied) f += Math.abs(x); return f; };
/** limp until he is on the floor, falling whichever way he was pushed */
function knockDown(s, a) {
  const D = s.dummy; for (let i = 0; i < 12 && D.state === 'up'; i++) { const f = D.f; s.throwBox([f.x + Math.cos(a) * 1.6, f.y + Math.sin(a) * 1.6, f.gnd + 1.35], [-Math.cos(a) * 11, -Math.sin(a) * 11, 1], 22); D.want.limp = i > 1; run(s, 0.5); } D.want.limp = false;
}

const stages = {
  async 1() {
    const s = await make({ start: open }), { m, A } = s; const col = A.partIds.filter((b) => m.body_geomnum[b] > 0 && m.body_mass[b] > 0).length;
    ok(1, 'separate rigid bodies, each with mass and collider', col === 16, col); ok(1, 'total mass', Math.abs(A.weight / 9.81 - 68.8) < 1, n2(A.weight / 9.81) + ' kg');
  },
  async 2() {
    const s = await make({ start: open }), D = s.dummy; ok(2, 'joint muscles', A_count(s) === 25, A_count(s)); const rest = s.body === 'round' ? 10 : 4; D.want.limp = true; run(s, rest);      // a round man rocks for a while before he lies still; the limit is the same for both
    // no two drops are the same, and in about 4 of 30 something is still sliding or twitching after 4 s (as often before he had eyes): the middle one of three drops counts
    const V = D.V, still = () => { let v = 0; for (let i = 0; i < NA; i++) v = Math.max(v, Math.abs(V.qvel[s.A.dadr[i]])); return v; }, t = [still()]; for (let i = 0; i < 2; i++) { s.reset(); D.want.limp = true; run(s, rest); t.push(still()); } const v = t.sort((a, b) => a - b)[1]; let pen = 0; for (let c = 0; c < s.d.ncon; c++) { const k = s.d.contact.get(c); pen = Math.max(pen, -k.dist); }
    ok(2, 'muscles off: he drops like a bag', D.f.h < 0.35, 'pelvis at ' + n2(D.f.h) + ' m'); ok(2, 'and lies still, no joint jitter', v < 0.4, 'fastest joint ' + n2(v) + ' rad/s'); ok(2, 'nothing sinks into anything', pen < 0.012, (pen * 1000).toFixed(1) + ' mm');
  },
  async 3() {
    const s = await make({ start: open }), D = s.dummy; run(s, 2); const x = [...D.f.com]; let sway = 0, j = 0, n = 0; run(s, 20, () => { sway = Math.max(sway, Math.hypot(D.f.com[0] - x[0], D.f.com[1] - x[1])); for (let i = 0; i < NA; i++) { j += D.V.qvel[s.A.dadr[i]] ** 2; n++; } });
    ok(3, 'stands for 20 s on muscles alone', D.state === 'up' && D.falls === 0, 'falls ' + D.falls); ok(3, 'sway', sway < 0.12, (sway * 100).toFixed(1) + ' cm'); ok(3, 'joint jitter (rms)', Math.sqrt(j / n) < 0.15, n2(Math.sqrt(j / n)) + ' rad/s'); ok(3, 'outside forces on him', quiet(s) === 0, quiet(s) + ' N');
  },
  async 4() {
    const s = await make({ start: open }), D = s.dummy; let F = 0, n = 0; run(s, 1); run(s, 4, () => { F += D.mind.load[0] + D.mind.load[1]; n++; }); ok(4, 'feet carry his whole weight', Math.abs(F / n / s.A.weight - 1) < 0.03, `${(F / n) | 0} N of ${s.A.weight | 0} N`);
    go(s, 0, 1.3); run(s, 2); let slip = 0, k = 0, prev = null; run(s, 5, () => { const p = D.f.sole.map((q) => [...q]); if (prev) for (let i = 0; i < 2; i++) if (D.mind.load[i] > 200) { slip += Math.hypot(p[i][0] - prev[i][0], p[i][1] - prev[i][1]) / 0.02; k++; } prev = p; });
    ok(4, 'planted foot stays planted (mean slip)', slip / k < 0.3, n2(slip / k) + ' m/s');
  },
  async 5() {
    const s = await make({ start: open }), D = s.dummy; go(s, 0, 1.35); run(s, 3); const x0 = D.f.com[0], y0 = D.f.com[1], st = D.steps; let one = 0, two = 0, n = 0, knee = [9, -9], alt = 0, lastFoot = -1, count = 0, up = [0, 0];
    run(s, 10, () => { const c = D.touching[0] + D.touching[1]; one += c === 1; two += c === 2; n++; const k = D.V.qpos[s.A.qadr[6]]; knee = [Math.min(knee[0], k), Math.max(knee[1], k)]; for (let i = 0; i < 2; i++) if (!D.touching[i]) up[i] += 0.02; else { if (up[i] > 0.05) { if (lastFoot !== i) alt++; count++; lastFoot = i; } up[i] = 0; } });   // a toe flicker of a tick or two is not a step
    const v = (D.f.com[0] - x0) / 10; ok(5, 'walks at the asked speed (1.35 m/s)', Math.abs(v - 1.35) < 0.25 && !D.falls, n2(v) + ' m/s'); ok(5, 'left, right, left, right', alt / Math.max(count, 1) > 0.9, `${count} steps, ${Math.round((alt / count) * 100)}% alternate`);
    ok(5, 'lifts one foot at a time', one / n > 0.5, Math.round((one / n) * 100) + '% on one foot'); ok(5, 'knee works', knee[1] - knee[0] > 0.5, `${(knee[0] / deg) | 0} to ${(knee[1] / deg) | 0} deg`); ok(5, 'walks straight', Math.abs(D.f.com[1] - y0) < 1.2, n2(D.f.com[1] - y0) + ' m off line'); ok(5, 'outside forces on him', quiet(s) === 0, quiet(s) + ' N');
  },
  async 6() {
    const s = await make({ start: open }), D = s.dummy; go(s, 0, 1.3); run(s, 3); go(s, Math.PI, 1.3); let t = 0, done = 0; run(s, 5, () => { t += 0.02; if (!done && Math.abs(Math.atan2(Math.sin(D.f.yaw - Math.PI), Math.cos(D.f.yaw - Math.PI))) < 0.35) done = t; }); ok(6, 'turns right round while walking', done > 0 && !D.falls, n2(done) + ' s');
    go(s, Math.PI, 3); run(s, 4); const a = [...D.f.com]; let air = 0, n = 0; run(s, 4, () => { air += D.touching[0] + D.touching[1] === 0; n++; }); const v = Math.hypot(D.f.com[0] - a[0], D.f.com[1] - a[1]) / 4; ok(6, 'runs', v > 2.4 && !D.falls, `${n2(v)} m/s, both feet off the ground ${Math.round((air / n) * 100)}%`);
    go(s, 0, 0); D.want.speed = 0; run(s, 3); ok(6, 'stops from a run without falling', !D.falls && Math.hypot(D.f.comv[0], D.f.comv[1]) < 0.3, n2(Math.hypot(D.f.comv[0], D.f.comv[1])) + ' m/s'); D.want.crouch = 1; run(s, 2.5); ok(6, 'crouches', D.f.h < 0.72 && !D.falls, 'pelvis at ' + n2(D.f.h) + ' m'); D.want.crouch = 0; D.want.bend = 0.9; run(s, 2.5); ok(6, 'bends', Math.asin(D.f.up[0]) > 0.5 && !D.falls, ((Math.asin(D.f.up[0]) / deg) | 0) + ' deg'); D.want.bend = 0; run(s, 2); ok(6, 'straightens up again', D.f.h > 0.88 && !D.falls, n2(D.f.h) + ' m');
  },
  async 7() {
    const s = await make({ start: open }), D = s.dummy; let kept = 0, hits = 0; for (let i = 0; i < 10; i++) { const a = i * 2.4, f = D.f; const o = s.throwBox([f.x + Math.cos(a) * 2.5, f.y + Math.sin(a) * 2.5, f.gnd + 1.4], [-Math.cos(a) * 8, -Math.sin(a) * 8, 1.4], 3), w = D.falls; let near = 9; run(s, 2, () => { const X = D.V.xpos; for (const b of s.A.partIds) near = Math.min(near, Math.hypot(...[0, 1, 2].map((k) => X[3 * b + k] - X[3 * o.id + k]))); }); hits += near < 0.34; if (D.falls === w) kept++; else run(s, 6); } ok(7, 'hit by ten 3 kg boxes at 8 m/s: stays up', kept >= 8 && hits >= 9, `${kept} of 10, ${hits} really hit him`);
    const times = []; for (let i = 0; i < 8; i++) { if (D.state !== 'up') run(s, 6); knockDown(s, i * 0.785); let t = 0; const g = D.gotUp; run(s, 10, () => { if (D.gotUp === g) t += 0.02; }); times.push(D.gotUp > g && D.state === 'up' ? t : Infinity); }
    const good = times.filter((t) => t < 99); ok(7, 'floored from 8 directions: gets back up', good.length >= 7, `${good.length} of 8, ${good.map((t) => t.toFixed(1)).join(' ')} s`); ok(7, 'outside forces on him', quiet(s) === 0, quiet(s) + ' N');
  },
  async 8() {
    const far = []; let falls = 0; for (let i = 0; i < 7; i++) { const s = await make({ start: [0.9, -4.6, 0], sweep: 0 }), D = s.dummy, o = s.level.loose.find((q) => q.name === 'crate_25'), x = D.V.xpos[3 * o.id]; go(s, 0, 1.2); run(s, 6); far.push(Math.abs(D.V.xpos[3 * o.id] - x)); falls += D.falls; s.free(); }      // now and then he walks past a corner of it, so the middle one of seven counts
    far.sort((a, b) => a - b); ok(8, 'shoves a 25 kg crate by walking into it', far[3] > 0.8, `${far.map(n2).join(', ')} m, falls ${falls}`);
    let lifted = 0, tossed = 0, both = 0; for (const [name, x, y, yaw] of [['crate_4', 1.75, -2.6, 0], ['crate_10', 2.75, -3.5, 0], ['crate_terrace', 9.2, 2.9, Math.PI]]) {
      const s = await make({ start: [x, y, yaw], sweep: 0 }), D = s.dummy, o = s.level.loose.find((q) => q.name === name), at = () => [...D.V.xpos.subarray(3 * o.id, 3 * o.id + 3)];
      run(s, 0.5); D.want.grab = true; run(s, 5.5, () => { if (D.arms[0].grip && D.arms[1].grip) both |= 1 << o.id; }); const a = at(), up = a[2] - D.f.gnd; if (up > 0.6 && D.held() && !D.falls) lifted++;
      D.want.toss = true; run(s, 0.55); D.want.toss = false; D.want.grab = false; run(s, 1.5); const b = at(), far = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!D.held() && far > 0.3) tossed++; console.log(`       ${name}: lifted to ${n2(up)} m, tossed ${n2(far)} m, falls ${D.falls}`);
    }
    ok(8, 'picks crates up off the floor (4, 10, 9 kg)', lifted >= 2, lifted + ' of 3'); ok(8, 'tosses them away', tossed >= 2, tossed + ' of 3');
  },
  async 9() {
    let s = await make({ start: [3, 2, 0], sweep: 0 }), D = s.dummy; go(s, 0, 1.1); run(s, 9); ok(9, 'climbs seven 15 cm stairs', D.f.gnd > 1, `${n2(D.f.gnd)} m up, falls ${D.falls}`);
    s = await make({ start: [12.5, -1.2, 0], sweep: 0 }); D = s.dummy; go(s, 0, 1.2); run(s, 8); ok(9, 'walks down the 12 deg ramp', D.f.x > 17 && D.f.gnd < 0.3 && !D.falls, `at x ${n2(D.f.x)}, falls ${D.falls}`);
    s = await make({ start: [0, 8, 0], sweep: 0 }); D = s.dummy; go(s, 0, 1.1); run(s, 8); ok(9, 'crosses the broken slabs', D.f.x > 6 && D.falls <= 1, `x ${n2(D.f.x)}, falls ${D.falls}`);
    s = await make({ start: [-1.5, 6.5, Math.PI], sweep: 0 }); D = s.dummy; go(s, Math.PI, 1.2); run(s, 12); ok(9, 'up and over the hill', D.f.x < -11 && !D.falls, `x ${n2(D.f.x)}, falls ${D.falls}`);
  },
  async 10() {
    const s = await make(), D = s.dummy; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let vmax = 0, bad = 0, pen = 0; const t0 = performance.now();
    for (let i = 0; i < 24; i++) { go(s, rnd() * 6.28, rnd() < 0.25 ? 0 : rnd() < 0.5 ? 1.3 : 3); D.want.crouch = rnd() < 0.15 ? 1 : 0; D.want.grab = rnd() < 0.3; if (rnd() < 0.3) { const f = D.f; s.throwBox([f.x + 2.5, f.y, f.gnd + 1.4], [-9, 0, 1.4], 2 + rnd() * 12); } run(s, 2.5, () => { for (let k = 0; k < NA; k++) { const v = Math.abs(D.V.qvel[s.A.dadr[k]]); if (!(v < 1e9)) bad++; vmax = Math.max(vmax, v); } }); }
    const ms = (performance.now() - t0) / 60; ok(10, 'a minute of chaos: numbers stay sane', !bad && vmax < 60, `fastest joint ${n2(vmax)} rad/s, falls ${D.falls}, got up ${D.gotUp}`); ok(10, 'cost of physics and brain', ms < 400, `${ms.toFixed(0)} ms per second of play`);
  },
};
const A_count = (s) => s.A.names.length, want = process.argv.slice(2);
for (const k of want.length ? want : Object.keys(stages)) await stages[k](); process.exit(rows.every(Boolean) ? 0 : 1);
