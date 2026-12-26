import { Sim, DT } from './sim.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { WALK, RUN } from './dummy.js';
import { LAB, GROUPS } from './lab.js';
import { TRAITS, PEOPLE, traits } from './traits.js';
import { SightView } from './sightview.js';
import { TOASTS, pick, Mood, Tally } from './words.js';
import { HATS } from './wardrobe.js';

const $ = (id) => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const play = $('play'), snd = new Sound(), eyes = new SightView($('sight')), mood = new Mood(), tally = new Tally(); let sim, view, inp, mj, files, mode = 'menu', scene = null;
const cam = { yaw: Math.PI * 0.86, pitch: 0.06, dist: 3.3, at: [0, 0, 1] }, tune = { mass: 3, speed: 8, auto: false, time: 1, slow: false, reel: false, muscle: 1, stiffness: 1, damping: 1, alert: true, who: null, hat: 'random' };

// ---------------------------------------------------------------- loading
async function bytes(url, on) {
  const r = await fetch(new URL('../' + url, import.meta.url)); if (!r.ok) throw new Error(`${url} did not load (${r.status})`);
  if (!r.body || !on) return r.arrayBuffer(); const rd = r.body.getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; on(n); } const b = new Uint8Array(n); let k = 0; for (const c of out) { b.set(c, k); k += c.length; } return b.buffer;
}
async function boot() {
  const engine = import('../vendor/mujoco.js');
  const [wasm, walk, getup, xml] = await Promise.all([bytes('vendor/mujoco.wasm', (n) => { play.textContent = `Loading physics… ${(n / 1048576).toFixed(1)} MB`; }), bytes('model/walk.bin'), bytes('model/getup.bin'), bytes('model/humanoid.xml')]);
  play.textContent = 'Waking him up…'; mj = await (await engine).default({ wasmBinary: wasm });
  files = { humanoid: new TextDecoder().decode(xml), walk, getup }; sim = new Sim(mj, files); inp = new Input($('view'));
  view = new View($('view'), sim, { low: inp.touch && Math.min(screen.width, screen.height) < 900 });
  inp.onmode = () => { $('touch').hidden = !inp.touch || mode !== 'play'; }; const fit = () => view.resize(innerWidth, innerHeight, devicePixelRatio || 1); addEventListener('resize', fit); fit();
  play.textContent = 'Play'; play.disabled = $('lab').disabled = false; window.game = { get sim() { return sim; }, view, inp, cam, tune, goals, start: begin, open, scenes: LAB }; ui(); requestAnimationFrame(frame);
}
boot().catch((e) => { console.error(e); play.textContent = 'Could not start'; $('pitch').textContent = `Something stopped the physics engine from loading: ${e.message}. Reload to try again.`; });

// ---------------------------------------------------------------- worlds
/** go to a scene of the lab, or (null) to the playground */
function open(id) {
  const next = id ? LAB.find((s) => s.id === id) : null, old = sim; sim = new Sim(mj, files, next ? { level: next.make(), wear: tune.hat } : { wear: tune.hat === 'random' ? 'none' : tune.hat }); scene = next; view.load(sim); old.free(); acc = 0; settle();
  document.body.classList.toggle('lab', !!scene); $('scene').hidden = $('reel').hidden = !scene; $('scenes').hidden = true; $('l-swp').hidden = !!scene;
  if (scene) { $('s-no').textContent = scene.no; $('s-title').textContent = scene.title; $('s-say').textContent = scene.say; cam.yaw = scene.cam.yaw + Math.PI; cam.pitch = scene.cam.pitch ?? 0.14; cam.dist = scene.cam.dist; cam.goT = 0; const f = focus(); cam.at = [f[0], f[1], f[2]]; view.pose(1); for (const b of $('l-items').querySelectorAll('[data-id]')) b.firstChild.setAttribute('aria-current', b.dataset.id === id); }
  else { cam.goYaw = undefined; cam.yaw = Math.PI * 0.86; cam.dist = 4.1; cam.at = [0, 0, 1]; }
}
const step = (d) => open(LAB[(LAB.indexOf(scene) + d + LAB.length) % LAB.length].id);
/** hand the sliders' settings to whoever is there */
function settle() { sim.sweep = tune.sweep ?? 0.9; for (const D of sim.dummies) { D.muscle = tune.muscle; D.damping = tune.damping; D.stiff = tune.stiffness; D.alert = tune.alert && sim.people[sim.dummies.indexOf(D)].alert !== false; } if (tune.who) sim.dummy.setTraits(tune.who); }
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
  drawGoals(); play.onclick = () => { if (scene) open(null); begin(); }; $('b-pause').onclick = () => pause(); $('b-senses').onclick = senses; $('b-insp').onclick = insp; $('i-close').onclick = insp; $('b-reset').onclick = again;
  const link = (id, out, fmt, set) => { const r = $(id), f = () => { set(+r.value); $(out).textContent = fmt(+r.value); }; r.oninput = f; f(); };
  link('r-mus', 'o-mus', (v) => v + '%', (v) => { tune.muscle = v / 100; settle(); }); link('r-dmp', 'o-dmp', (v) => v + '%', (v) => { tune.damping = v / 100; settle(); }); link('r-stf', 'o-stf', (v) => v + '%', (v) => { tune.stiffness = v / 100; settle(); });
  $('c-alert').onchange = (e) => { tune.alert = e.target.checked; settle(); }; const rows = {};
  for (const k in TRAITS) { const l = document.createElement('label'), o = document.createElement('output'), r = document.createElement('input'); Object.assign(r, { type: 'range', min: 0, max: 100, value: TRAITS[k].d * 100 }); l.title = TRAITS[k].say; l.append(TRAITS[k].label + ' ', o, r); $('traits').append(l); o.textContent = r.value; r.oninput = () => { o.textContent = r.value; tune.who = { ...(tune.who || traits()), [k]: r.value / 100 }; settle(); }; rows[k] = [r, o]; }
  $('c-who').append(...Object.keys(PEOPLE).map((k) => new Option(k[0].toUpperCase() + k.slice(1), k))); $('c-who').onchange = (e) => { tune.who = traits(e.target.value); for (const k in rows) { rows[k][0].value = rows[k][1].textContent = Math.round(tune.who[k] * 100); } settle(); };
  $('c-hat').append(new Option('Surprise me', 'random'), new Option('None', 'none'), ...Object.keys(HATS).map((k) => new Option(HATS[k].label, k))); $('c-hat').onchange = (e) => { tune.hat = e.target.value; open(scene && scene.id); }; $('c-goo').onchange = (e) => view.setGoogly(e.target.checked);
  $('l-items').append(...LAB.flatMap((q, i) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'); li.dataset.id = q.id; n.textContent = q.no; b.append(n, q.title); b.onclick = () => open(q.id); li.append(b); if (q.group === LAB[i - 1]?.group || !LAB.some((s) => s.group === 'silly')) return [li]; const h = document.createElement('li'); h.className = 'group'; h.textContent = GROUPS[q.group]; return [h, li]; }));
  $('lab').onclick = () => { if (!scene) open(LAB[0].id); begin(); }; $('s-prev').onclick = () => step(-1); $('s-next').onclick = () => step(1); $('s-again').onclick = again; $('s-list').onclick = () => { $('scenes').hidden = !$('scenes').hidden; }; $('l-close').onclick = () => { $('scenes').hidden = true; }; $('l-park').onclick = () => { open(null); begin(); };
  $('s-auto').onclick = () => { tune.reel = !tune.reel; $('s-auto').setAttribute('aria-pressed', tune.reel); }; $('s-slow').onclick = slowly;
  link('r-mass', 'o-mass', (v) => v + ' kg', (v) => { tune.mass = v; }); link('r-spd', 'o-spd', (v) => v + ' m/s', (v) => { tune.speed = v; });
  link('r-swp', 'o-swp', (v) => (v / 10).toFixed(1), (v) => { tune.sweep = sim.sweep = v / 10; }); link('r-time', 'o-time', (v) => v + '%', (v) => { tune.time = v / 100; }); $('c-auto').onchange = (e) => { tune.auto = e.target.checked; };
  addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(true); });
}
function again() { sim.reset(); view.snap(); view.snap(); }
function slowly() { tune.slow = !tune.slow; $('s-slow').setAttribute('aria-pressed', tune.slow); }
function begin() { snd.start(); mode = 'play'; $('menu').hidden = true; $('hud').hidden = false; $('touch').hidden = !inp.touch; if (!scene) { cam.goYaw = cam.goYaw ?? sim.dummy.f.yaw; cam.goT = 1; } play.textContent = 'Carry on'; inp.once.clear(); inp.taps.length = 0; }
function pause() { if (mode !== 'play') return; mode = 'menu'; $('menu').hidden = false; $('hud').hidden = true; $('touch').hidden = true; $('inspector').hidden = true; $('b-insp').setAttribute('aria-pressed', 'false'); document.body.classList.remove('inspecting', 'beside'); }
function senses() { const on = !view.x.visible; view.showSenses(on); $('b-senses').setAttribute('aria-pressed', on); }
function insp() { const p = $('inspector'); p.hidden = !p.hidden; $('b-insp').setAttribute('aria-pressed', !p.hidden); document.body.classList.toggle('inspecting', !p.hidden && innerWidth < 900); document.body.classList.toggle('beside', !p.hidden); }

// ---------------------------------------------------------------- throwing
function throwAt(target, from) {
  const s = tune.speed, d = [0, 1, 2].map((i) => target[i] - from[i]), l = Math.hypot(...d), t = l / s, v = d.map((x) => (x / l) * s); v[2] += 0.5 * 9.81 * t;
  const o = sim.throwBox(from, v, tune.mass); o.hit = false; snd.tick(); return o;
}
function throwAtHim() { const f = sim.dummy.f, a = cam.yaw + Math.PI / 2 + (Math.random() - 0.5) * 1.6 + (Math.random() < 0.5 ? Math.PI : 0), c = sim.dummy.V.xpos, k = 3 * sim.A.chest; throwAt([c[k] + f.v[0] * 0.2 * f.c, c[k + 1] + f.v[0] * 0.2 * f.s, c[k + 2] + 0.05], [f.x + Math.cos(a) * 3.2, f.y + Math.sin(a) * 3.2, f.gnd + 1.5]); }

// ---------------------------------------------------------------- the loop
let last = 0, acc = 0, autoT = 0, slow = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(0.1, (now - last) / 1000 || 0.016); last = now; const D = sim.dummy, w = D.want, f = D.f;
  const r = inp.read();
  if (mode === 'play') {
    if (inp.hit('Escape', 'KeyP')) pause(); if (inp.hit('KeyV')) senses(); if (inp.hit('KeyI', 'Tab')) insp(); if (inp.hit('KeyR')) $('b-reset').onclick(); if (inp.hit('KeyM')) snd.on = !snd.on; if (inp.hit('KeyT')) slowly(); if (scene && inp.hit('KeyN')) { step(1); return; }
    if (inp.hit('KeyF', 'box')) throwAtHim(); w.toss = inp.hit('KeyQ', 'toss') ? 0.3 : Math.max(0, (w.toss || 0) - real);
    cam.yaw -= inp.look[0] * 0.0052; cam.pitch = clamp(cam.pitch + inp.look[1] * 0.004, -0.25, 1.25); if (inp.look[0]) cam.goT = 0; cam.dist = clamp(cam.dist + inp.zoom, 1.6, 9);
    if (cam.goT > 0) { cam.goT -= real; const e = wrap(cam.goYaw - cam.yaw); cam.yaw += e * Math.min(1, real * 4); cam.pitch += (0.2 - cam.pitch) * Math.min(1, real * 4); cam.dist += (4.1 - cam.dist) * Math.min(1, real * 4); }
    if (r.speed > 0.05) sim.steer = true; if (!scene || sim.steer) { w.speed = r.speed * (r.run ? RUN : WALK); if (r.speed > 0.05) w.dir = cam.yaw - Math.atan2(r.x, r.y); }      // in the lab the scene steers until you do
    w.crouch = r.crouch ? 1 : 0; w.bend = r.bend ? 0.95 : 0; w.limp = r.limp; const had = D.held(); w.grab = r.grab; if (had && !D.held()) inp.letGo('grab');
    const lk = scene ? 0 : wrap(cam.yaw - f.yaw); w.look = [Math.abs(lk) < 1.7 ? lk : 0, clamp(cam.pitch * 0.6 - 0.1, -0.4, 0.4)];
    for (const [x, y] of inp.taps) { const q = view.pickRay((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), from = q.from.map((v, i) => v + q.dir[i] * Math.min(1.2, cam.dist * 0.3)); throwAt(q.hit || q.from.map((v, i) => v + q.dir[i] * 20), from); }
    if (tune.auto && (autoT -= real * tune.time) < 0) { autoT = 1.6; throwAtHim(); }
  } else { w.speed = 0; w.grab = w.limp = false; w.crouch = w.bend = 0; cam.goYaw = undefined; const lk = wrap(cam.yaw + Math.PI - f.yaw); w.look = [clamp(lk, -0.9, 0.9), 0]; if (!inp.touch) inp.once.clear(); }
  inp.look[0] = inp.look[1] = 0; inp.zoom = 0; inp.taps.length = 0;

  acc += real * (mode === 'play' ? tune.time * (tune.slow ? 0.2 : 1) : 1); let n = 0;
  while (acc >= DT && n < 14) { sim.step(); view.snap(); acc -= DT; n++; } if (acc > DT) acc = 0;      // too slow a machine: time stretches, physics stays true
  const p = view.pose(clamp(acc / DT, 0, 1));
  for (const q of sim.dummies) if (q !== D) q.events.length = 0;
  if (mode === 'play') tally.rest(real);
  for (const e of D.events.splice(0)) {
    if (mode === 'play') tally.note(e, sim.time);
    if (e.type === 'step') snd.step(e.force); else if (e.type === 'fall') { if (mode === 'play' && !scene) toast(pick(TOASTS.fall)); } else if (e.type === 'knock') snd.thud(e.force); else if (e.type === 'hit') snd.thud(e.force); else if (e.type === 'grab') snd.tick(); else if (e.type === 'hat' && mode === 'play') toast(pick(TOASTS.hat)); else if (e.type === 'slip' && mode === 'play') toast(pick(TOASTS.slip));
  }
  if (D.state !== 'up') snd.thud(D.press[8] + D.press[0] > 900 ? D.press[8] + D.press[0] : 0);
  if (mode === 'play' && !scene) checkGoals(real);
  if (mode === 'play' && scene) { const T = scene.again || (tune.reel ? scene.reel || 9 : 0); if (T && sim.time > T && (sim.time > T + 5 || sim.dummies.every((q) => q.state === 'up' && q.balance.wobble < 0.2))) { if (tune.reel) step(1); else again(); } }

  // camera: follows the pelvis the physics gives us
  const portrait = innerWidth < innerHeight, k = 1 - Math.exp(-real * 9), up = mode === 'menu' ? 0.02 : 0.2; for (let i = 0; i < 3; i++) cam.at[i] += (p[i] + (i === 2 ? up : 0) - cam.at[i]) * k;
  const cp = Math.cos(cam.pitch), dir = [-Math.cos(cam.yaw) * cp, -Math.sin(cam.yaw) * cp, Math.sin(cam.pitch)]; let at = cam.at;
  if (mode === 'menu') { cam.yaw += Math.sin(now / 5000) * 0.0004; if (!portrait) at = [cam.at[0] + Math.sin(cam.yaw) * -0.75, cam.at[1] + Math.cos(cam.yaw) * 0.75, cam.at[2] + 0.05]; else at = [cam.at[0], cam.at[1], cam.at[2] - 0.45]; }
  const dist = view.clear(at, dir, cam.dist * (portrait ? (sim.dummies.length > 1 ? 1.9 : 1.25) : 1)), eye = at.map((v, i) => v + dir[i] * dist); eye[2] = Math.max(eye[2], sim.ground.at(eye[0], eye[1]) + 0.18); view.look(eye, at);
  if (mode === 'play') { hud(real); eyes.update(D.sight, view.x.visible, real); } view.draw();
}
let hudT = 0;
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = 0.12; const D = sim.dummy, f = D.f, v = Math.hypot(f.comv[0], f.comv[1]);
  $('mood').textContent = mood.of(D.mood(), 0.12); $('info').textContent = `${v.toFixed(1)} m/s · ${Math.round(D.mind.load[0] + D.mind.load[1])} N on his feet`; $('tally').textContent = tally.say();
}
