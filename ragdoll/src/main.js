import { Sim, DT } from './sim.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { WALK, RUN } from './dummy.js';
import { LAB, GROUPS } from './lab.js';
import { TRAITS, PEOPLE, traits } from './traits.js';
import { SightView } from './sightview.js';
import { TOASTS, pick, Mood, Tally } from './words.js';
import { HATS, carryOver } from './wardrobe.js';
import { BODIES, bodyOf } from './bodies.js';

const $ = (id) => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const play = $('play'), snd = new Sound(), eyes = new SightView($('sight')); let sim, view, inp, mj, files, mode = 'menu', scene = null, mood = new Mood(), tally = new Tally();      // mode: menu (the title), play, paused
const cam = { yaw: Math.PI * 0.86, pitch: 0.06, dist: 3.3, wide: 1.25, at: [0, 0, 1], off: [0, 0] }, tune = { mass: 3, speed: 8, auto: false, time: 1, slow: false, reel: false, muscle: 1, stiffness: 1, damping: 1, alert: true, who: null, as: 'normal', hat: 'random', body: 'box' };
const tall = () => innerWidth < innerHeight;

// ---------------------------------------------------------------- loading
async function bytes(url, on) {
  const r = await fetch(new URL('../' + url, import.meta.url)); if (!r.ok) throw new Error(`${url} did not load (${r.status})`);
  if (!r.body || !on) return r.arrayBuffer(); const rd = r.body.getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; on(n); } const b = new Uint8Array(n); let k = 0; for (const c of out) { b.set(c, k); k += c.length; } return b.buffer;
}
/** the engine, compiled while it comes in. Handed over like this (and not as a pile of bytes) the browser keeps the fast version it makes of it, and the next visit starts with that */
async function engineCode(on) {
  const url = new URL('../vendor/mujoco.wasm', import.meta.url), r = await fetch(url); if (!r.ok) throw new Error(`the engine did not load (${r.status})`); const copy = r.clone().body?.getReader(); let n = 0;
  const count = (async () => { while (copy) { const { done, value } = await copy.read(); if (done) break; on(n += value.length); } })(); try { return await WebAssembly.compileStreaming(r); } catch { await count; return WebAssembly.compile(await (await fetch(url)).arrayBuffer()); }      // a server that calls it something else than application/wasm
}
async function boot() {
  try { tune.body = bodyOf(localStorage.getItem('justphysics.body')); } catch { /* private window */ } showBody(); for (const b of $('who').children) b.onclick = () => become(b.dataset.body);      // before anything has loaded, so that he wakes up as the right one
  const engine = import('../vendor/mujoco.js');
  const [wasm, walk, getup, xml, round, wobbly, wobblySkin] = await Promise.all([engineCode((n) => { play.textContent = `Loading physics… ${(n / 1048576).toFixed(1)} MB`; }), bytes('model/walk.bin'), bytes('model/getup.bin'), bytes('model/humanoid.xml'), bytes('model/round.xml'), bytes('model/wobbly.xml'), bytes('model/wobbly-skin.json').then((b) => JSON.parse(new TextDecoder().decode(b))).catch(() => null)]);      // he can do without his skin: then you see what he is made of
  play.textContent = 'Waking him up…'; mj = await (await engine).default({ instantiateWasm: (needs, ready) => { WebAssembly.instantiate(wasm, needs).then((i) => ready(i, wasm)); return {}; } });
  files = { humanoid: new TextDecoder().decode(xml), round: new TextDecoder().decode(round), wobbly: new TextDecoder().decode(wobbly), wobblySkin, walk, getup }; sim = new Sim(mj, files, looks()); inp = new Input($('view'));
  view = new View($('view'), sim, { low: inp.touch && Math.min(screen.width, screen.height) < 900 });
  inp.onmode = () => { $('touch').hidden = !inp.touch || mode !== 'play'; }; const fit = () => { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (scene && cam.tall !== tall() && !cam.mine) aim(); layout(); }; addEventListener('resize', fit); fit();
  play.textContent = 'Play'; play.disabled = $('lab').disabled = false; window.game = { get sim() { return sim; }, view, inp, cam, tune, goals, start: begin, open, scenes: LAB }; ui(); requestAnimationFrame(frame);
}
boot().catch((e) => { console.error(e); play.textContent = 'Could not start'; $('pitch').textContent = `Something stopped the physics engine from loading: ${e.message}. Reload to try again.`; });

// ---------------------------------------------------------------- worlds
/** who he is and what he wears, for every new world. Everybody in it is the same character */
const looks = () => ({ body: tune.body, wear: tune.hat });
/** go to a scene of the lab, or (null) to the playground */
function open(id) {
  const next = id ? LAB.find((s) => s.id === id) : null, old = sim; if (!next !== !scene) { slowly(false); reel(false); } sim = new Sim(mj, files, { ...looks(), ...(next && { level: next.make() }) }); scene = next; view.load(sim); old.free(); acc = 0; settle();
  inp.rest(); afresh(); showWho(); hatDue = false; run2 = carried = hits = 0; lastPos = null;      // nothing left on, and nothing that happened, comes along
  document.body.classList.toggle('lab', !!scene); $('scene').hidden = $('reel').hidden = !scene; $('scenes').hidden = true; $('l-swp').hidden = !!scene;
  if (scene) { $('s-no').textContent = scene.no; $('s-title').textContent = scene.title; $('s-say').textContent = scene.say; aim(); const f = focus(); cam.at = [f[0], f[1], f[2] + 0.2]; view.pose(1); for (const b of $('l-items').querySelectorAll('[data-id]')) b.firstChild.setAttribute('aria-current', b.dataset.id === id); }
  else { cam.goYaw = undefined; cam.yaw = Math.PI * 0.86; cam.dist = 4.1; cam.wide = 1.25; cam.at = [0, 0, 1]; }
}
/** look at a scene from the side it asks for. An upright screen may have one of its own */
function aim() { const c = { ...scene.cam, ...(tall() && scene.cam.phone) }; cam.yaw = c.yaw + Math.PI; cam.pitch = c.pitch ?? 0.14; cam.dist = c.dist; cam.wide = c.wide ?? (sim.dummies.length > 1 ? 2.1 : 1.25); cam.goT = 0; cam.mine = false; cam.tall = tall(); cam.room = 0; }
/** how far back everybody fits in the picture, with some air round them */
function room(at, d) {
  const T = Math.tan((view.cam.fov * Math.PI) / 360), h = Math.hypot(d[0], d[1]) || 1, r = [-d[1] / h, d[0] / h], up = [-r[1] * d[2], r[0] * d[2], r[1] * d[0] - r[0] * d[1]]; let far = 0;
  for (const D of sim.dummies) { const q = [D.f.x - at[0], D.f.y - at[1], D.f.z - at[2]], x = q[0] * r[0] + q[1] * r[1], y = q[0] * up[0] + q[1] * up[1] + q[2] * up[2], near = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; far = Math.max(far, near + (Math.abs(x) + 0.45) / (T * view.cam.aspect * 0.94), near + (Math.abs(y) + 0.9) / (T * 0.56)); }
  return far;
}
/** the Inspector covers part of a phone: the picture moves into what is left */
function layout() {
  if (mode === 'paused') return; const p = $('inspector'), on = !p.hidden, small = on && (innerWidth < 900 || innerHeight < 480), c = document.body.classList; c.toggle('inspecting', small); c.toggle('beside', on);
  const r = p.getBoundingClientRect(), sheet = small && r.width > innerWidth * 0.8; cam.want = !small ? [0, 0] : sheet ? [0, (innerHeight - r.top - (scene ? 92 : 64)) / 2] : [(innerWidth - r.left) / 2, 0];
}
const step = (d) => open(LAB[(LAB.indexOf(scene) + d + LAB.length) % LAB.length].id);
/** hand the sliders' settings to whoever is there */
function settle() { sim.sweep = tune.sweep ?? 0.9; for (const D of sim.dummies) { D.muscle = tune.muscle; D.damping = tune.damping; D.stiff = tune.stiffness; const p = sim.people[sim.dummies.indexOf(D)]; D.alert = tune.alert && p.alert !== false; if (!p.traits) D.setTraits(tune.who || traits()); } }      // who comes with a character of his own keeps it
function focus() { let x = 0, y = 0, z = 0; const n = sim.dummies.length; for (const D of sim.dummies) { x += D.f.x / n; y += D.f.y / n; z += D.f.z / n; } return [x, y, z]; }

// ---------------------------------------------------------------- things to try
const goals = [
  { id: 'stairs', text: 'Climb the coral stairs', test: (f) => f.gnd > 1.0 && f.x > 7.8 },
  { id: 'ring', text: 'Step through the ring', test: (f) => f.gnd > 0.9 && Math.abs(f.x - 10.6) < 0.4 && Math.abs(f.y + 2.7) < 1.2 },
  { id: 'run', text: 'Run flat out for two seconds', test: (f, D, dt) => (run2 = f.comv[0] > 2.3 && D.state === 'up' ? run2 + dt : 0) > 2 },
  { id: 'getup', text: 'Fall over, then get back up', test: (f, D) => D.gotUp > 0 },
  { id: 'carry', text: 'Carry a crate five metres', test: () => carried > 5 },
  { id: 'tower', text: 'Bulldoze the tower', test: () => { const V = sim.dummy.V.xpos; return sim.level.loose.filter((o) => o.set === 'tower' && V[3 * o.id + 2] < 0.3).length >= 7; } },
  { id: 'gate', text: 'Weigh down the mint plate, get through the gate', test: (f) => f.x < -4.2 && f.x > -7 && f.y > 9.5 && f.y < 12.9 },
  { id: 'boxes', text: 'Take five boxes without falling', test: () => hits >= 5 },
];
let run2 = 0, carried = 0, lastPos = null, hits = 0; const saved = new Set(); try { for (const k of JSON.parse(localStorage.getItem('justphysics.done') || '[]')) saved.add(k); } catch { /* private window */ }
function drawGoals() { let open = 0; $('todo').replaceChildren(...goals.map((g) => { const li = document.createElement('li'), done = saved.has(g.id); li.textContent = g.text; li.className = done ? 'done later' : ++open > 3 ? 'later' : ''; return li; })); }
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
function checkGoals(dt) {
  const D = sim.dummy, f = D.f, o = D.held();
  if (o && sim.dummy.V.xpos[3 * o.id + 2] - f.gnd > 0.45) { if (lastPos) carried += Math.hypot(f.x - lastPos[0], f.y - lastPos[1]); lastPos = [f.x, f.y]; } else { lastPos = null; if (!o) carried = 0; }
  for (const s of sim.shots) if (s.live && !s.hit && sim.time - s.thrownAt < 3) { const p = 3 * s.id, X = D.V.xpos; if (D.parts?.length !== 0 && sim.A.partIds.some((b) => Math.hypot(X[3 * b] - X[p], X[3 * b + 1] - X[p + 1], X[3 * b + 2] - X[p + 2]) < s.s[0] + 0.17)) { s.hit = true; if (D.state === 'up') hits++; } }
  if (D.state !== 'up') hits = 0;
  for (const g of goals) if (!saved.has(g.id) && g.test(f, D, dt)) { saved.add(g.id); try { localStorage.setItem('justphysics.done', JSON.stringify([...saved])); } catch { /* fine */ } drawGoals(); toast(saved.size === goals.length ? 'That is everything. He did it all himself.' : g.text + '!'); snd.chime(); }
}

// ---------------------------------------------------------------- panels
function ui() {
  drawGoals(); play.onclick = begin; Input.press($('b-pause'), pause); Input.press($('b-senses'), senses); Input.press($('b-insp'), insp); Input.press($('i-close'), insp); Input.press($('b-sound'), () => sound()); $('i-normal').onclick = normal; $('b-reset').onclick = again;
  try { sound(localStorage.getItem('justphysics.sound') !== 'off'); } catch { sound(true); }
  const link = (id, out, fmt, set) => { const r = $(id), f = () => { set(+r.value); $(out).textContent = fmt(+r.value); }; r.oninput = f; f(); };
  link('r-mus', 'o-mus', (v) => v + '%', (v) => { tune.muscle = v / 100; settle(); }); link('r-dmp', 'o-dmp', (v) => v + '%', (v) => { tune.damping = v / 100; settle(); }); link('r-stf', 'o-stf', (v) => v + '%', (v) => { tune.stiffness = v / 100; settle(); });
  $('c-alert').onchange = (e) => { tune.alert = e.target.checked; settle(); };
  for (const k in TRAITS) { const l = document.createElement('label'), o = document.createElement('output'), r = document.createElement('input'); Object.assign(r, { type: 'range', min: 0, max: 100 }); l.title = TRAITS[k].say; l.append(TRAITS[k].label + ' ', o, r); $('traits').append(l); r.oninput = () => { tune.who = { ...(tune.who || traits()), [k]: r.value / 100 }; tune.as = 'mix'; settle(); showWho(); }; rows[k] = [r, o]; }
  $('c-who').append(...Object.keys(PEOPLE).map((k) => new Option(k[0].toUpperCase() + k.slice(1), k)), new Option('His own mix', 'mix')); $('c-who').lastChild.hidden = true; $('c-who').onchange = (e) => { tune.as = e.target.value; tune.who = traits(tune.as); settle(); showWho(); }; showWho();
  $('c-hat').append(new Option('Surprise me', 'random'), new Option('None', 'none'), ...Object.keys(HATS).map((k) => new Option(HATS[k].label, k))); $('c-hat').onchange = (e) => { tune.hat = e.target.value; newHat(); };
  $('c-body').onchange = (e) => become(e.target.value); $('c-goo').onchange = (e) => { view.setGoogly(e.target.checked); if (e.target.checked) face(); };
  $('l-items').append(...LAB.flatMap((q, i) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'); li.dataset.id = q.id; n.textContent = q.no; b.append(n, q.title); b.onclick = () => open(q.id); li.append(b); if (q.group === LAB[i - 1]?.group || !LAB.some((s) => s.group === 'silly')) return [li]; const h = document.createElement('li'); h.className = 'group'; h.textContent = GROUPS[q.group]; return [h, li]; }));
  $('lab').onclick = () => { open(scene ? null : LAB[0].id); begin(); }; $('s-prev').onclick = () => step(-1); $('s-next').onclick = () => step(1); $('s-again').onclick = again; $('s-list').onclick = () => { $('scenes').hidden = !$('scenes').hidden; }; $('l-close').onclick = () => { $('scenes').hidden = true; }; $('l-park').onclick = () => { open(null); begin(); };
  $('s-auto').onclick = () => reel(); $('s-slow').onclick = () => slowly();
  link('r-mass', 'o-mass', (v) => v + ' kg', (v) => { tune.mass = v; }); link('r-spd', 'o-spd', (v) => v + ' m/s', (v) => { tune.speed = v; });
  link('r-swp', 'o-swp', (v) => (v / 10).toFixed(1), (v) => { tune.sweep = sim.sweep = v / 10; }); link('r-time', 'o-time', (v) => v + '%', (v) => { tune.time = v / 100; }); $('c-auto').onchange = (e) => { tune.auto = e.target.checked; };
  addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(true); });
}
const rows = {};
/** the sliders of who he is. In a scene where he comes as somebody, they show that and leave him alone */
function showWho() {
  const own = sim.people[0].traits, t = own ? sim.dummy.traits : tune.who || traits(); for (const k in rows) { rows[k][0].value = rows[k][1].textContent = Math.round(t[k] * 100); rows[k][0].disabled = !!own; }
  $('c-who').value = !own ? tune.as : PEOPLE[own] ? own : 'mix'; $('c-who').disabled = !!own; $('n-who').hidden = !own;
}
/** every setting in the Inspector back to how it was on the first visit. Which character he is stays: that is no setting gone wrong */
function normal() {
  const hat = $('c-hat').value !== 'random'; tune.who = null; tune.as = 'normal'; for (const e of $('inspector').querySelectorAll('input')) { if (e.closest('#traits')) continue; if (e.type === 'range') { e.value = e.defaultValue; e.oninput(); } else if (e.checked !== e.defaultChecked) { e.checked = e.defaultChecked; e.onchange({ target: e }); } }
  settle(); showWho(); if (hat) { $('c-hat').value = tune.hat = 'random'; newHat(); }
}
/** another hat means another world, because a hat is a thing in it. In the playground he goes on where he stands, once he does; a scene starts again (the Inspector says so) */
function newHat() { if (scene) return open(scene.id); const D = sim.dummy; hatDue = D.state !== 'up' || D.balance.wobble > 0.3; if (hatDue) return; const old = sim; sim = new Sim(mj, files, looks()); move(old); }
/** the other character: at once, whatever he is up to, in the playground right where he is and with the hat he had */
function become(body) {
  if (body === tune.body) return; tune.body = bodyOf(body); try { localStorage.setItem('justphysics.body', tune.body); } catch { /* private window */ } showBody(); if (!sim) return; if (scene) return open(scene.id);
  const old = sim, hat = old.hats[0]?.hat; sim = new Sim(mj, files, { ...looks(), wear: hat || 'none' }); move(old);
}
function move(old) { carryOver(old, sim); view.load(sim); old.free(); settle(); }
function showBody() { if (!$('c-body').length) $('c-body').append(...Object.keys(BODIES).map((k) => new Option(BODIES[k].label, k))); $('c-body').value = tune.body; for (const b of $('who').children) b.setAttribute('aria-pressed', b.dataset.body === tune.body); if (mode === 'menu') $('pitch').textContent = `He has no animations. None. Just ${BODIES[tune.body].made}, ${BODIES[tune.body].wish || 'muscles, ten fingers and a very strong wish not to fall over'}.`; }
let hatDue = false, hatSaid = -1e9;

function hush() { clearTimeout(toast.t); $('toast').classList.remove('on'); }
/** a clean sheet: no hits, all his dignity */
function afresh() { tally = new Tally(); mood = new Mood(); hush(); }
function again(asked) { sim.reset(); view.snap(); view.snap(); if (asked) afresh(); }
function slowly(on = !tune.slow) { tune.slow = on; $('s-slow').setAttribute('aria-pressed', on); }
function reel(on = !tune.reel) { tune.reel = on; $('s-auto').setAttribute('aria-pressed', on); }
function sound(on = !snd.on) { const b = $('b-sound'); snd.on = on; b.classList.toggle('off', !on); b.setAttribute('aria-label', on ? 'Sound is on' : 'Sound is off'); try { localStorage.setItem('justphysics.sound', on ? 'on' : 'off'); } catch { /* private window */ } }
/** start, or carry on exactly where he was */
function begin() { snd.start(); const back = mode === 'paused'; mode = 'play'; document.body.classList.remove('paused'); $('menu').hidden = true; $('hud').hidden = false; $('touch').hidden = !inp.touch; if (!scene && (!back || cam.goYaw == null)) { cam.goYaw = sim.dummy.f.yaw; cam.goT = 1; } inp.once.clear(); inp.taps.length = 0; last = performance.now(); layout(); }
function pause() { if (mode !== 'play') return; mode = 'paused'; document.body.classList.add('paused'); inp.rest(false); $('menu').hidden = false; $('hud').hidden = $('touch').hidden = $('scenes').hidden = true; play.textContent = 'Carry on'; $('lab').textContent = scene ? 'Playground' : 'Test lab'; $('pitch').textContent = pick(PAUSED); }
const PAUSED = ['Paused. He is holding his breath.', 'Paused. Whatever was about to hit him is waiting too.', 'Paused. Gravity is having a coffee.'];
function senses() { const on = !view.x.visible; view.showSenses(on); $('b-senses').setAttribute('aria-pressed', on); }
function insp() { const p = $('inspector'); p.hidden = !p.hidden; $('b-insp').setAttribute('aria-pressed', !p.hidden); layout(); if (document.body.classList.contains('inspecting')) inp.rest(false); if (!p.hidden) { p.scrollTop = 0; face(); } }
/** in the playground you look at his back: go round to the front when it is about how he looks */
function face() { if (scene || mode !== 'play' || inp.read().speed) return; cam.goYaw = sim.dummy.f.yaw + Math.PI; cam.goT = 1.6; }

// ---------------------------------------------------------------- throwing
function throwAt(target, from) {
  const s = tune.speed, d = [0, 1, 2].map((i) => target[i] - from[i]), l = Math.hypot(...d), t = l / s, v = d.map((x) => (x / l) * s); v[2] += 0.5 * 9.81 * t;
  const o = sim.throwBox(from, v, tune.mass); o.hit = false; snd.tick(); return o;
}
function throwAtHim() { const f = sim.dummy.f, a = cam.yaw + Math.PI / 2 + (Math.random() - 0.5) * 1.6 + (Math.random() < 0.5 ? Math.PI : 0), c = sim.dummy.V.xpos, k = 3 * sim.A.chest; throwAt([c[k] + f.v[0] * 0.2 * f.c, c[k + 1] + f.v[0] * 0.2 * f.s, c[k + 2] + 0.05], [f.x + Math.cos(a) * 3.2, f.y + Math.sin(a) * 3.2, f.gnd + 1.5]); }

// ---------------------------------------------------------------- the loop
let last = 0, acc = 0, autoT = 0, slow = 0, work = 0, other = 12;      // ms the physics took last time, and ms everything else takes, drawing above all
function frame(now) {
  requestAnimationFrame(frame); if (hatDue && mode === 'play') newHat(); const gone = now - last, real = Math.min(0.1, gone / 1000 || 0.016); other += (clamp(gone - work, 0, 150) - other) * 0.2; last = now; const D = sim.dummy, w = D.want, f = D.f;
  const r = inp.read();
  if (mode === 'play') {
    if (inp.hit('Escape', 'KeyP')) pause(); if (inp.hit('KeyV')) senses(); if (inp.hit('KeyI', 'Tab')) insp(); if (inp.hit('KeyR')) again(true); if (inp.hit('KeyM')) sound(); if (inp.hit('KeyT')) slowly(); if (scene && inp.hit('KeyN')) { step(1); return; }
    if (inp.hit('KeyF', 'box')) throwAtHim(); w.toss = inp.hit('KeyQ', 'toss') ? 0.3 : Math.max(0, (w.toss || 0) - real);
    cam.yaw -= inp.look[0] * 0.0052; cam.pitch = clamp(cam.pitch + inp.look[1] * 0.004, -0.25, 1.25); if (inp.look[0]) cam.goT = 0; if (inp.look[0] || inp.zoom) cam.mine = true; cam.dist = clamp(cam.dist + inp.zoom, 1.6, 9);
    if (cam.goT > 0) { cam.goT -= real; const e = wrap(cam.goYaw - cam.yaw); cam.yaw += e * Math.min(1, real * 4); cam.pitch += (0.2 - cam.pitch) * Math.min(1, real * 4); cam.dist += (4.1 - cam.dist) * Math.min(1, real * 4); }
    if (r.speed > 0.05) sim.steer = true; if (!scene || sim.steer) { w.speed = r.speed * (r.run ? RUN : WALK); if (r.speed > 0.05) w.dir = cam.yaw - Math.atan2(r.x, r.y); }      // in the lab the scene steers until you do
    w.crouch = r.crouch ? 1 : 0; w.bend = r.bend ? 0.95 : 0; w.limp = r.limp; const had = D.held(); w.grab = r.grab; if (had && !D.held()) inp.letGo('grab');
    const lk = scene ? 0 : wrap(cam.yaw - f.yaw); w.look = [Math.abs(lk) < 1.7 ? lk : 0, clamp(cam.pitch * 0.6 - 0.1, -0.4, 0.4)];
    for (const [x, y] of inp.taps) { const q = view.pickRay((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), from = q.from.map((v, i) => v + q.dir[i] * Math.min(1.2, cam.dist * 0.3)); throwAt(q.hit || q.from.map((v, i) => v + q.dir[i] * 20), from); }
    if (tune.auto && (autoT -= real * tune.time) < 0) { autoT = 1.6; throwAtHim(); }
  } else if (mode === 'paused') { if (inp.hit('Escape', 'KeyP')) begin(); inp.once.clear(); }
  else { w.speed = 0; w.grab = w.limp = false; w.crouch = w.bend = 0; cam.goYaw = undefined; const lk = wrap(cam.yaw + Math.PI - f.yaw); w.look = [clamp(lk, -0.9, 0.9), 0]; if (!inp.touch) inp.once.clear(); }
  inp.look[0] = inp.look[1] = 0; inp.zoom = 0; inp.taps.length = 0;

  acc += real * (mode === 'paused' ? 0 : mode === 'play' ? tune.time * (tune.slow ? 0.2 : 1) : 1); let n = 0; const t0 = performance.now(), most = clamp(2 * other, 24, 130);
  while (acc >= DT && n < 20 && (!n || performance.now() - t0 < most)) { sim.step(); view.snap(); acc -= DT; n++; } if (acc > DT) acc = 0; work = performance.now() - t0;      // too slow a machine: time stretches, physics stays true. Where drawing is quick he gets drawn after 24 ms of it, so slow motion stays smooth; where drawing is slow, physics may take twice as long as that, or he would hardly move
  const p = view.pose(clamp(acc / DT, 0, 1));
  snd.hear(sim, view.cam, mode === 'play' ? tune.time * (tune.slow ? 0.2 : 1) : 0);
  for (const q of sim.dummies) if (q !== D) q.events.length = 0;
  if (mode === 'play') tally.rest(real);
  for (const e of D.events.splice(0)) if (mode === 'play') { tally.note(e, sim.time); if (e.type === 'fall' && !scene) toast(pick(TOASTS.fall)); else if (e.type === 'hat') { if (now - hatSaid > 9e4) { hatSaid = now; toast(pick(TOASTS.hat)); } } else if (e.type === 'slip' || e.type === 'dropped') toast(pick(TOASTS[e.type])); }      // hats come off all the time: worth a line once in a while
  if (mode === 'play' && !scene) checkGoals(real);
  if (mode === 'play' && scene) { const T = scene.again || (tune.reel ? scene.reel || 9 : 0); if (T && sim.time > T && (sim.time > T + 5 || sim.dummies.every((q) => q.state === 'up' && q.balance.wobble < 0.2))) { if (tune.reel) step(1); else again(); } }

  // camera: follows the pelvis the physics gives us
  const portrait = tall(), k = 1 - Math.exp(-real * 9), up = mode === 'menu' ? 0.02 : 0.2; for (let i = 0; i < 3; i++) cam.at[i] += (p[i] + (i === 2 ? up : 0) - cam.at[i]) * k;
  const cp = Math.cos(cam.pitch), dir = [-Math.cos(cam.yaw) * cp, -Math.sin(cam.yaw) * cp, Math.sin(cam.pitch)]; let at = cam.at;
  if (mode === 'menu') { cam.yaw += Math.sin(now / 5000) * 0.0004; if (!portrait) at = [cam.at[0] + Math.sin(cam.yaw) * -0.75, cam.at[1] + Math.cos(cam.yaw) * 0.75, cam.at[2] + 0.05]; else at = [cam.at[0], cam.at[1], cam.at[2] - 0.45]; }
  let far = cam.dist * (portrait ? cam.wide : 1); if (sim.dummies.length > 1) { const q = room(at, dir); cam.room = cam.room ? cam.room + (q - cam.room) * (1 - Math.exp(-real * (q > cam.room ? 3 : 0.7))) : q; far = clamp(cam.room, cam.dist, cam.dist * (portrait ? cam.wide : 1.5)); }      // a crowd: as close as they all fit
  const go = 1 - Math.exp(-real * 7); for (const i of [0, 1]) cam.off[i] += ((cam.want?.[i] || 0) - cam.off[i]) * go; view.shift(...cam.off);
  const dist = view.clear(at, dir, far), eye = at.map((v, i) => v + dir[i] * dist); eye[2] = Math.max(eye[2], sim.ground.at(eye[0], eye[1]) + 0.18); view.look(eye, at);
  if (mode === 'play') { hud(real); eyes.update(D.sight, view.x.visible, real); } view.draw();
}
let hudT = 0;
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = 0.12; const D = sim.dummy, f = D.f, v = Math.hypot(f.comv[0], f.comv[1]);
  $('mood').textContent = mood.of(D.mood(), 0.12, sim.body); $('info').textContent = `${v.toFixed(1)} m/s · ${Math.round(D.mind.load[0] + D.mind.load[1])} N on his feet`; $('tally').textContent = tally.say();
}
