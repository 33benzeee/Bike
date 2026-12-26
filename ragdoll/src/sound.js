// Everything you hear, made on the spot out of what the physics just did: how hard, how heavy, how
// fast, how far down. No recordings and no cues. hear() looks at the world once a picture and turns
// knocks, slides, falls and moods into sounds; his voice itself is in voice.js.
import { utter, throat, cords } from './voice.js';
import { gapBox } from './things.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), rnd = (a, b) => a + (b - a) * Math.random(), pick = (a) => a[Math.floor(Math.random() * a.length)];

/** noises that can wait until he has finished the one before */
const LATER = new Set(['whoa', 'waah', 'uhoh', 'proud', 'sigh', 'groan', 'strain', 'giggle', 'phew']);

export const SOUND = {
  loud: 0.8,          // everything
  most: 10, voices: 2,  // sounds at once, and how many people may be heard at once
  voice: 0.42, body: 0.5, things: 0.45, feet: 0.2,   // how loud each kind is
  duck: 0.62,         // everything else drops to this much while somebody speaks
  wince: [0.11, 0.19],  // first the knock, then what he has to say about it, this much later (s)
  tire: 0.3, rest: 5,   // the same sound over and over gets quieter by this much each time, and recovers in this many seconds
  whistle: 4,         // at least this long between two slide whistles (s)
  stale: 20,          // a noise he has not made for this long (s) is never held back
};

export class Sound {
  constructor() { this.heard = {}; this.live = []; this.gone = []; this.tired = {}; this.last = {}; this.told = {}; this.mute = false; this.now = null; }
  get on() { return !this.mute; }
  set on(v) { this.mute = !v; this.fade(); }

  /** call from a tap or a key: browsers, iPhones above all, stay silent until then */
  start(c) {
    if (this.c) { if (this.c.state !== 'running' && this.c.resume) this.c.resume(); return; }
    try { const C = globalThis.AudioContext || globalThis.webkitAudioContext; c = this.c = c || new C({ latencyHint: 'interactive' }); if (c.state === 'suspended' && c.resume && !c.startRendering) c.resume(); } catch { this.c = null; return; }
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; for (let i = 0; i < 400; i++) d[i] = d[i] * (i / 400) + d[d.length - 400 + i] * (1 - i / 400); this.noise = n; this.buzz = cords(c);
    // everything goes through one volume, a limiter, and a soft ceiling
    this.bus = c.createGain(); this.bus.gain.value = this.mute ? 0 : SOUND.loud; const lim = c.createDynamicsCompressor(), top = c.createWaveShaper(), y = new Float32Array(1025); lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 7; lim.attack.value = 0.002; lim.release.value = 0.14;
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; y[i] = 0.9 * Math.tanh(x / 0.9); } top.curve = y; const trim = c.createGain(); trim.gain.value = 0.72; this.bus.connect(lim).connect(trim).connect(top).connect(c.destination);
    // his voice is the joke, so it has a way of its own, evened out a little. Everything else makes room for it
    this.rest = c.createGain(); this.rest.connect(this.bus); this.vox = c.createGain(); const even = (this.even = c.createDynamicsCompressor()); even.threshold.value = -20; even.knee.value = 8; even.ratio.value = 3; even.attack.value = 0.004; even.release.value = 0.12; this.vox.connect(even).connect(this.bus);
    if (globalThis.addEventListener && !c.startRendering) { const wake = () => { if (c.state !== 'running' && !document.hidden) c.resume(); }; for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true }); document.addEventListener('visibilitychange', () => (document.hidden ? c.suspend() : c.resume())); }      // a phone call or a locked screen stops it
  }
  fade() { if (!this.c) return; const g = this.bus.gain, t = this.c.currentTime, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(this.mute || this.asleep ? 0 : SOUND.loud, t + 0.09); }

  /** make room while somebody speaks, now or in a moment; let go when nobody does */
  duck() {
    const g = this.rest.gain, t = this.c.currentTime, say = [...this.me.values()].map((q) => q.say).filter((s) => s && s.end > t).sort((a, b) => a.from - b.from); let end = t; g.cancelScheduledValues(t); if (!say.length || say[0].from > t) g.setTargetAtTime(1, t, 0.004);
    for (const s of say) { if (s.from > end || end === t) { if (end > t) g.setTargetAtTime(1, end, 0.08); g.setTargetAtTime(SOUND.duck, Math.max(t, s.from), 0.025); } end = Math.max(end, s.end); } if (end > t) g.setTargetAtTime(1, end, 0.08);
  }

  // ---------------------------------------------------------------- the parts sounds are made of
  /** room for one more? Returns where to send it, or null. Loud ones push out quiet ones */
  open(kind, vol, where) {
    const c = this.c; if (!c || this.mute || !(vol > 0.006)) return null; const t = c.currentTime, old = (x) => { if (x.end > t) return true; x.out.disconnect(); x.to.disconnect(); return false; }; this.live = this.live.filter(old); this.gone = this.gone.filter(old);
    const w = (this.tired[kind] ||= { n: 0, t }); w.n *= Math.exp(-(t - w.t) / SOUND.rest); w.t = t; vol = Math.min(0.75, vol) / (1 + (kind === 'voice' ? 0.25 : 1) * SOUND.tire * w.n); if (vol < 0.006) return null; w.n += Math.min(1, vol / 0.12);
    if (this.live.length >= SOUND.most) { const worth = (x) => (x.kind === 'voice' ? 9 : x.vol); let q = this.live[0]; for (const x of this.live) if (worth(x) < worth(q)) q = x; if (worth(q) > worth({ kind, vol })) return null; q.out.gain.setTargetAtTime(0, t, 0.01); q.end = t + 0.08; this.gone.push(...this.live.splice(this.live.indexOf(q), 1)); }
    const out = c.createGain(); out.gain.value = 2.4; const way = kind === 'voice' ? this.vox : this.rest; let to = way; if (where && c.createStereoPanner) { to = c.createStereoPanner(); to.pan.value = clamp(where.pan, -0.8, 0.8); to.connect(way); } out.connect(to);
    const x = { kind, vol, out, to: to === way ? out : to, end: t + 9, t: t + 0.004 }; this.live.push(x); this.heard[kind] = (this.heard[kind] || 0) + 1; return x;
  }
  /** a ringing tone: starts at f * bend, settles on f, dies away; shake makes it wobble like a spring */
  ring(x, f, len, vol, { bend = 1, slide = 0.02, wave = 'sine', attack = 0.002, shake = 0, rate = 16, to = null } = {}) {
    const c = this.c, s = this.slow || 1, o = c.createOscillator(), g = c.createGain(), t = x.t; f *= s ** 0.35; len *= s ** -0.4; o.type = wave; o.frequency.setValueAtTime(f * bend, t); o.frequency.exponentialRampToValueAtTime(f, t + slide); if (to) o.frequency.exponentialRampToValueAtTime(to * s ** 0.35, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(vol * 0.003, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.01);
    if (shake) { const l = c.createOscillator(), q = c.createGain(); l.frequency.value = rate; q.gain.setValueAtTime(f * shake, t); q.gain.exponentialRampToValueAtTime(f * shake * 0.05, t + len); l.connect(q).connect(o.frequency); l.start(t); l.stop(t + len); }
    o.connect(g).connect(x.out); o.start(t); o.stop(t + len + 0.02); x.till = Math.max(x.till || 0, t + len + 0.02); return x;
  }
  /** a puff of noise through a filter */
  puff(x, type, f, q, len, vol, { attack = 0.002, to = null } = {}) {
    const c = this.c, s = this.slow || 1, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = x.t; len *= s ** -0.4; n.buffer = this.noise; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(vol * 0.004, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.01); n.connect(b).connect(g).connect(x.out); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02); x.till = Math.max(x.till || 0, t + len + 0.02); return x;
  }
  done(x) { x.end = x.till + 0.05; return x; }

  // ---------------------------------------------------------------- body and things. v: how hard, 0 to 1
  /** his head. Hollow */
  bonk(v, w) { const x = this.open('bonk', SOUND.body * w.gain * (0.12 + 0.88 * v), w); if (!x) return; const f = rnd(400, 560) * (1.12 - 0.25 * v), l = 0.13 + 0.16 * v; this.ring(x, f, l, x.vol, { bend: 1.35, slide: 0.018, shake: v > 0.45 ? 0.09 * v : 0, rate: rnd(15, 21) }); this.ring(x, f * rnd(2.3, 2.55), l * 0.4, x.vol * 0.32, { bend: 1.1 }); this.puff(x, 'bandpass', 1500, 1.2, 0.018, x.vol * 0.45); this.done(x); }
  /** the soft parts of him, on anything. heavy: 0 a hand, 1 all of him */
  thud(v, heavy, w) { const x = this.open(heavy > 0.5 ? 'thud' : 'pat', SOUND.body * w.gain * (0.12 + 0.88 * v) * (0.45 + 0.55 * heavy), w); if (!x) return; const f = rnd(0.9, 1.12) * (170 - 95 * heavy), l = 0.07 + 0.14 * heavy + 0.06 * v; this.ring(x, f, l, x.vol, { bend: 1.9, slide: 0.05 }); this.ring(x, f * 2.1, l * 0.55, x.vol * 0.4, { bend: 1.5, slide: 0.04, wave: 'triangle' }); this.puff(x, 'lowpass', 900 - 450 * heavy, 0.6, l * 0.6, x.vol * 0.7); this.done(x); }
  /** a wooden box of half size s */
  wood(v, s, w) { const x = this.open('wood', SOUND.things * w.gain * (0.1 + 0.9 * v), w); if (!x) return; const f = rnd(0.92, 1.1) * 245 * (0.15 / s) ** 0.75, l = 0.07 + 0.05 * v + 0.12 * s; [[1, 1, 1], [rnd(1.7, 1.9), 0.55, 0.7], [rnd(2.6, 2.9), 0.32, 0.45], [rnd(4, 4.6), 0.14, 0.25]].forEach(([r, a, d]) => this.ring(x, f * r, l * d, x.vol * a * 0.62, { bend: 1.06 })); this.puff(x, 'bandpass', f * 4, 0.9, 0.022, x.vol * 0.5); this.done(x); }
  /** a ball: boing. Little bounces are higher and shorter */
  boing(v, r, w) { const x = this.open('boing', SOUND.things * w.gain * (0.14 + 0.86 * v), w); if (!x) return; const f = rnd(0.9, 1.12) * 185 * (0.12 / r) ** 0.5 * (1.35 - 0.35 * v), l = 0.13 + 0.38 * v; this.ring(x, f, l, x.vol, { bend: 0.62, slide: 0.045, shake: 0.13 + 0.12 * v, rate: rnd(13, 19), to: f * rnd(1.2, 1.6), attack: 0.004 }); this.ring(x, f * 2.01, l * 0.7, x.vol * 0.3, { bend: 0.62, slide: 0.045, shake: 0.13, rate: 17, wave: 'triangle', to: f * 2.6, attack: 0.004 }); this.puff(x, 'lowpass', 700, 0.7, 0.03, x.vol * 0.5); this.done(x); }
  /** a metal rail */
  clang(v, w) { const x = this.open('clang', SOUND.things * w.gain * (0.12 + 0.5 * v), w); if (!x) return; const f = rnd(330, 460), l = 0.35 + 0.6 * v; [[1, 0.6, 1], [2.756, 0.55, 0.6], [5.404, 0.3, 0.35], [8.933, 0.12, 0.16]].forEach(([r, a, d]) => this.ring(x, f * r, l * d, x.vol * a * 0.6)); this.puff(x, 'bandpass', 2400, 1, 0.015, x.vol * 0.4); this.done(x); }
  /** a car: tin and weight */
  bang(v, w) { const x = this.open('bang', SOUND.things * w.gain * (0.4 + 0.6 * v), w); if (!x) return; this.ring(x, rnd(62, 75), 0.3, x.vol, { bend: 2.2, slide: 0.06 }); for (const r of [1, 1.47, 2.09, 2.95]) this.ring(x, rnd(195, 225) * r, 0.24 / r ** 0.4, x.vol * 0.24, { wave: 'triangle', bend: 1.05 }); this.puff(x, 'bandpass', 1100, 0.5, 0.12, x.vol * 0.55); this.done(x); }
  /** a shoe dragged over the floor at this speed (m/s) */
  squeak(speed, w, ice) {
    const v = clamp((speed - 0.5) / 2.5, 0, 1), x = this.open(ice ? 'glide' : 'squeak', SOUND.feet * w.gain * (0.3 + 0.5 * v), w); if (!x) return; if (ice) { this.puff(x, 'bandpass', 2600 + 1500 * v, 1.6, 0.14 + 0.1 * v, x.vol * 0.8, { attack: 0.04, to: 1700 }); return this.done(x); }
    const f = rnd(820, 1050) * (1 + 0.55 * v), l = rnd(0.05, 0.09) + 0.05 * v; this.ring(x, f, l, x.vol * 0.8, { bend: rnd(0.7, 0.85), slide: l * 0.6, wave: 'triangle', attack: 0.008, shake: 0.05, rate: rnd(48, 75), to: f * rnd(0.9, 1.35) }); this.ring(x, f * 2, l * 0.8, x.vol * 0.2, { bend: 0.8, slide: l * 0.6, attack: 0.008 }); this.done(x);
  }
  /** a foot coming down with this many newtons */
  step(force, w, ice) { const v = clamp((force - 120) / 1500, 0, 1), x = this.open('step', SOUND.feet * w.gain * (0.12 + 0.88 * v), w); if (!x) return; const f = rnd(0.9, 1.12) * (165 - 60 * v); this.ring(x, f, 0.05 + 0.04 * v, x.vol, { bend: 1.7, slide: 0.03 }); this.puff(x, 'lowpass', (ice ? 2600 : 1100) + 500 * v, 0.7, 0.03 + 0.02 * v, x.vol * 0.75); this.done(x); }
  whoosh(v, w) { const x = this.open('whoosh', SOUND.things * w.gain * (0.1 + 0.25 * v), w); if (!x) return; this.puff(x, 'bandpass', 380 + 300 * v, 1.4, 0.26 - 0.1 * v, x.vol, { attack: 0.06, to: 1300 }); this.done(x); }
  /** something let fly */
  tick() { const x = this.open('pop', 0.14); if (!x) return; this.ring(x, rnd(620, 760), 0.07, x.vol, { bend: 0.4, slide: 0.045, attack: 0.004 }); this.done(x); }
  /** well done: a few wooden notes going up */
  chime() { if (!this.c) return; const f = pick([392, 440, 494]); [0, 4, 7, 12].forEach((s, i) => { const x = this.open('chime', 0.16); if (!x) return; x.t += i * 0.095; const q = f * 2 ** (s / 12); this.ring(x, q, 0.34, x.vol, { attack: 0.007 }); this.ring(x, q * 4, 0.07, x.vol * 0.25, { attack: 0.005 }); this.done(x); }); }

  // ---------------------------------------------------------------- listening to the world
  /** where a thing is for whoever holds the camera: how loud, how far to the side */
  place(p) { const c = this.cam; if (!c) return { gain: 1, pan: 0 }; const r = [p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]], d = Math.hypot(...r) || 1; return { gain: Math.min(1.1, 7.5 / (4 + d)), pan: (0.75 * (r[0] * c.right[0] + r[1] * c.right[1] + r[2] * c.right[2])) / d }; }
  wait(what, secs) { const t = this.c.currentTime; if (t < (this.last[what] ?? -9)) return true; this.last[what] = t + secs; return false; }

  /**
   * Once a picture, before anybody empties the event lists. cam: the three.js camera, or null.
   * rate: how fast time runs, 0 when the menu is up. In slow motion he sounds slow too.
   */
  hear(sim, cam, rate = 1) {
    const c = this.c; if (!c) return; if (!!this.asleep !== !(rate > 0)) { this.asleep = !(rate > 0); this.fade(); }
    if (this.sim !== sim || sim.time < this.T) { this.sim = sim; this.T = sim.time; this.me = new Map(); this.was = new Map(); this.hush(); }
    const dt = sim.time - this.T; this.T = sim.time; if (this.mute || this.asleep) { this.was.clear(); this.hush(); return; } if (dt <= 0) return; this.slow = clamp(rate, 0.15, 1);
    if (cam) { const e = cam.matrixWorld.elements, p = cam.position; this.cam = { at: [p.x, -p.z, p.y], right: [e[0], -e[2], e[1]] }; }
    this.crowd = sim.dummies.length; for (const D of sim.dummies) this.follow(D, sim, dt); this.knocks(sim, dt);
  }
  hush() { let n = 0; if (this.me) for (const q of this.me.values()) { if (q.say) { q.say.cut(0.05); q.say = null; n++; } q.later = null; this.drop(q); } if (n) this.duck(); }

  /** loose things: whatever changed their speed, other than gravity, was a knock */
  knocks(sim, dt) {
    const V = sim.V, t = this.c.currentTime, head = sim.dummy.V.xpos, H = 3 * sim.A.head;
    for (const o of sim.level.loose) {
      if (o.shot && !o.live) continue; const q = V.qvel, a = o.dadr, v = [q[a], q[a + 1], q[a + 2]]; let w = this.was.get(o); if (!w || w.thrown !== o.thrownAt) { this.was.set(o, { v, thrown: o.thrownAt, quiet: 0, near: 9 }); continue; }
      const free = Math.abs(v[2] - w.v[2]) < 1e-6 ? 0 : 9.81 * dt, d = Math.hypot(v[0] - w.v[0], v[1] - w.v[1], v[2] - w.v[2] + free), p = [0, 1, 2].map((k) => V.xpos[3 * o.id + k]), sp = Math.hypot(...v); w.v = v;
      if (d > 0.8 && t > w.quiet && !sim.dummies.some((D) => D.held() === o)) { w.quiet = t + 0.09; const E = clamp(0.055 * Math.sqrt(0.5 * o.mass) * (d - 0.5), 0, 1), at = this.place(p); if (o.kind === 'ball') this.boing(E, o.r, at); else this.wood(E, (o.s[0] + o.s[1] + o.s[2]) / 3, at); }
      if (o.shot && sp > 5) { const n = Math.hypot(p[0] - head[H], p[1] - head[H + 1], p[2] - head[H + 2] - 0.15); if (n > w.near && w.near < 0.75 && w.near > o.s[0] + 0.12 && !this.wait('whoosh', 0.3)) { this.whoosh(clamp((sp - 4) / 8, 0, 1), this.place(p)); const D = sim.dummy, me = this.me.get(D); if (me && D.state === 'up') this.speak(D, me, 'phew', 0.5, 1.9, this.place([head[H], head[H + 1], head[H + 2]]), 0.6, 0.3); } w.near = n > w.near ? 99 : n; }      // it only just missed his head
    }
  }

  /** one person: his feet, his bumps, and what he has to say about it */
  follow(D, sim, dt) {
    const V = D.V, f = D.f, T = sim.time, t = this.c.currentTime, ice = sim.level.slick > 0 && sim.level.slick < 0.3; let me = this.me.get(D); if (!me) this.me.set(D, (me = { feet: [0, 1].map(() => ({ at: null, peak: 0, since: 0 })), close: 0, idle: T + rnd(2.5, 4), run: 0 }));
    const X = 3 * D.A.head, mouth = this.place([V.xpos[X], V.xpos[X + 1], V.xpos[X + 2]]), up = D.state === 'up', load = D.mind.load;
    const floor = sim.decks?.[0]?.vel(V) || [0, 0];        // on a moving floor only sliding over it counts
    // feet: a step as loud as the force it lands with; a squeak when a foot with weight on it slides
    for (let s = 0; s < 2; s++) {
      const q = me.feet[s], S = 3 * D.A.soles[s], p = [V.site_xpos[S], V.site_xpos[S + 1], V.site_xpos[S + 2]], v = q.at ? Math.hypot((p[0] - q.at[0]) / dt - floor[0], (p[1] - q.at[1]) / dt - floor[1]) : 0; q.at = p; q.v = 0.5 * (q.v || 0) + 0.5 * v;
      if (load[s] < 15) { q.down = 0; q.peak = 0; } else if (!q.down) { q.down = T; q.peak = load[s]; q.told = false; } else q.peak = Math.max(q.peak, load[s]); if (q.down && !q.told && T - q.down > 0.03 && up) { q.told = true; if (!this.wait('step', 0.07)) this.step(q.peak, this.place(p), ice); }
      if (up && load[s] > 130 && q.v > (ice ? 0.9 : 0.65) && T - q.down > 0.06 && !this.wait('squeak' + s, ice ? rnd(0.35, 0.7) : rnd(0.16, 0.4))) this.squeak(q.v, this.place(p), ice);
    }
    // bumps: every knock on every part, by what hit it
    const news = D.touch.open.filter((h) => !h.heard && h.age >= 0.01 && h.push >= 2.2).sort((a, b) => b.push - a.push);      // hardest first: it drowns out the rest
    for (const h of news) {
      h.heard = true; const thing = typeof h.by === 'object' ? h.by : null, v = clamp((h.push - 1.5) / 32, 0, 1), at = this.place(h.at), head = h.region === 'head', limb = /^(arm|leg)/.test(h.region);
      const rail = h.by === 'something' && D.around.solid.find((b) => gapBox(b.p, b.R, b.s, h.at) < 0.3); if (h.by === 'something' && !rail && !sim.dummies.some((q) => q !== D && Math.hypot(q.f.x - D.f.x, q.f.y - D.f.y) < 1.4)) continue;          // only his own arm against his own leg
      if (this.drowned(me, head ? 'bonk' : 'thud', v)) continue; if (head) this.bonk(v, at); else this.thud(v, limb ? (h.part.startsWith('hand') || h.part.startsWith('forearm') ? 0.15 : 0.4) : 1, at);
      if (thing?.wood && !this.wait('stick', 0.12)) this.wood(v, 0.1, at);
      if (thing?.mass > 300) this.bang(clamp(h.push / 120, 0.2, 1), at); if (rail?.rail && !this.wait('clang', 0.4)) this.clang(v, at);
      const hurt = thing ? h.push * (head ? 2.2 : 1) : h.push * (head ? 1.6 : 0.6); if (hurt > (thing ? 5 : 14)) this.speak(D, me, hurt > 45 ? this.one(['yow', 'oof', 'bah', 'ow']) : head ? this.one(['ow', 'ow', 'bah', 'ngh', 'yow']) : this.one(['oof', 'oof', 'ngh', 'bah', 'ow']), clamp(hurt / 60, 0.05, 1), 4 + clamp(hurt / 60, 0, 0.9), mouth, 1, rnd(...SOUND.wince));
      else if (thing && up && /chest|belly|back/.test(h.region + h.part) && !this.wait('tickle', 3)) this.speak(D, me, 'giggle', 0.5, 1.7, mouth, 0.6, 0.15);      // too soft to hurt: it tickles
    }
    // what happened to him, as his own systems tell it
    for (const e of D.events) {
      if (e.type === 'knock') { if (e.out) this.speak(D, me, 'dazed', 1, 5, mouth, 0.7, 0.3); }
      else if (e.type === 'fall') { me.close = 0; me.fell = T; me.top = f.com[2]; if (!me.air) this.speak(D, me, this.one(['whoa', 'waah', 'whoa', 'uhoh']), 0.4, 3, mouth); }
      else if (e.type === 'landed') { me.haul = false; if (Math.random() < 0.8) this.speak(D, me, 'groan', 0.4, 1.5, mouth, 0.6, rnd(0.25, 0.4)); }
      else if (e.type === 'doubletake') this.speak(D, me, this.one(['hmm', 'gasp', 'uhoh']), 0.6, 1.7, mouth, 0.6, 0.12);
      else if (e.type === 'dropped') this.speak(D, me, this.one(['uhoh', 'sigh', 'uhoh']), 0.5, 2, mouth, 0.65, rnd(0.45, 0.6));      // it lands with a knock of its own, and then he has seen it
      else if (e.type === 'hat') { const h = sim.hats.find((o) => o.hat === e.what && o.lost && sim.dummies[o.by] === D); if (!this.wait('hat', 0.25)) this.whoosh(0.7, h ? this.place([0, 1, 2].map((k) => V.xpos[3 * h.id + k])) : mouth); if (up) this.speak(D, me, this.one(['uhoh', 'hmm', 'sigh']), 0.4, 1.7, mouth, 0.55, rnd(0.3, 0.45)); }
      else if (e.type === 'squirm') this.speak(D, me, this.one(['strain', 'groan', 'ngh']), 0.4, 1.5, mouth, 0.55);
      else if (e.type === 'up') { if (e.after > 2.5) me.run = 2.6; this.speak(D, me, this.one(['proud', 'proud', 'sigh']), 0.5, 2, mouth, 0.7); }      // that took it out of him
      else if (e.type === 'toss') { this.speak(D, me, 'hup', 0.6, 2, mouth, 0.8); this.whoosh(0.4, mouth); } else if (e.type === 'grab') { if (e.rail && !this.wait('clang', 0.4)) this.clang(0.15, mouth); const o = D.held(); if (o && o.mass <= 3 && !this.wait('lift', 2)) this.speak(D, me, 'hmm', 0.5, 1.5, mouth, 0.6); else if (o && o.mass > 3 && !this.wait('lift', 2)) this.speak(D, me, 'strain', o.mass / 20, 2, mouth, 0.6); }
      else if (e.type === 'react') { const q = D.eyes.threats.find((x) => x.o.name === e.to), shove = q ? q.shove : 0.3, big = clamp(0.3 * shove + 0.6 * (D.who.fear - 0.3), 0, 1); if (Math.random() < 0.35 + big) { if (e.eta > 0.42) this.speak(D, me, big > 0.3 ? this.one(['worry', 'worry', 'uhoh']) : this.one(['hmm', 'uhoh']), clamp((e.eta - 0.4) / 1.1, 0.1, 1), 2, mouth, 0.45 + 0.4 * big); else this.speak(D, me, big > 0.5 || D.who.fear > 0.7 ? this.one(['eep', 'eep', 'gasp', 'yow']) : this.one(['hup', 'gasp', 'uhoh', 'eep']), big, 2, mouth, 0.45 + 0.35 * big); } }
    }
    // tipping over, and getting away with it
    const w = D.balance.wobble; if (up && w > 0.6) { if (!me.close && Math.random() < 0.8) this.speak(D, me, this.one(['whoa', 'wobble', 'wobble']), clamp(D.balance.slip + 0.3, 0, 1), 1.8, mouth, 0.7); me.close = T; } else if (up && me.close && w < 0.15 && T - me.close > 0.35) { if (T - me.close < 4 && !this.wait('phew', 4)) this.speak(D, me, this.one(['giggle', 'phew']), 0.5, 1.6, mouth, 0.6); me.close = 0; } if (!up) me.close = 0;
    // a long way down: the pitch goes with him
    const g = sim.ground.at(f.x, f.y), drop = f.z - g, air = load[0] + load[1] < 20 && f.comv[2] < -2 && T > 0.6 && drop > (me.air ? 0.9 : 1.25);
    if (air && !me.air && !this.wait('fall' + sim.dummies.indexOf(D), 1.2)) { me.air = true; let fly = this.one(['wheee', 'wheee', 'waah']); const left = (Math.sqrt(f.comv[2] ** 2 + 19.6 * Math.max(0, drop - 0.3)) + f.comv[2]) / 9.81 / this.slow; if (drop > 1.45 && !this.wait('whistle', SOUND.whistle)) { this.whistle(me, mouth); fly = 'wheee'; } this.speak(D, me, fly, clamp(left - 0.2, 0, 1), 5, mouth); if (me.word === fly && me.say) me.say.rank = 3.5; }      // over the oof that sent him off, but the landing shuts him up
    if (me.pipe) { const p = me.pipe; if (load[0] + load[1] > 40 || f.comv[2] > -0.8 || D.press.some((x) => x > 200)) this.drop(me); else p.o.frequency.setTargetAtTime(clamp(420 * 2 ** (0.62 * drop), 300, 2600) * this.slow ** 0.3, t, 0.025); }
    if (!air && me.air && !me.pipe && f.comv[2] > -1) me.air = false;
    // hard work: hauling himself off the floor, or leaning on something that will not budge
    if (D.state === 'down' && !me.haul && f.h > 0.3 && f.comv[2] > 0.25) { me.haul = true; this.speak(D, me, this.one(['strain', 'groan', 'hup']), 0.5, 1.6, mouth, 0.6); }
    const big = D.hands.target; me.lean = up && big?.mass > 14 && D.press[D.A.parts.indexOf('hand_L')] + D.press[D.A.parts.indexOf('hand_R')] > 40 ? (me.lean || 0) + dt : Math.max(0, (me.lean || 0) - dt); if (big && me.lean > 0.35 && !this.wait('shove', 3)) this.speak(D, me, 'strain', clamp(big.mass / 60, 0.3, 1), 1.6, mouth, 0.7);
    // busy a moment ago, but it still holds
    if (me.later && !(me.say && t < me.say.end + 0.16)) { const q = me.later; me.later = null; if (t < q.till && D.state === q.state) this.speak(D, me, ...q.a); }
    // out of breath after a run; bored when nothing happens
    const v = Math.hypot(f.comv[0], f.comv[1]); me.run = up && v > 1.9 ? Math.min(6, me.run + dt) : Math.max(0, me.run - 2 * dt); if (me.run > 1.6) me.blown = true; else if (me.run < 0.5) me.blown = false; if (me.blown && !this.wait('puff', rnd(0.55, 0.7))) this.speak(D, me, 'puff', 0.5, 0.2, mouth, 0.4);
    if (!up || v > 0.3 || w > 0.2 || D.eyes.threats.length) me.idle = T + rnd(2.5, 4); else if (T > me.idle) { me.idle = T + rnd(7, 12); this.speak(D, me, this.one(['bored', 'bored', 'bored', 'sigh', 'hmm']), 0.5, 0.1, mouth, 0.35); }
  }

  /** right after a loud knock the ear misses the little ones of the same kind */
  drowned(me, kind, v) { const t = this.c.currentTime, q = (me.ear ||= {})[kind]; if (q && v < 1.05 * q.v * Math.exp((q.t - t) / 0.3) + 0.02 && t - q.t < 1.2) return true; if (q && t - q.t < 0.06) return true; me.ear[kind] = { v, t }; return false; }

  /** of these noises, more or less the one he has not made for the longest time: he has many, and all of them want out */
  one(names) { let best, b = 1e9; for (const n of names) { const a = (this.told[n] ?? -60) + rnd(0, 12); if (a < b) { b = a; best = n; } } return best; }
  /** say something (wait: in this many seconds), unless he is busy saying something more urgent, or others are already shouting */
  speak(D, me, name, k, rank, w, loud = 1, wait = 0) {
    const c = this.c, t = c.currentTime; const old = t - (this.told[name] ?? -99) < SOUND.stale; if (me.say && t < me.say.from && rank < 5) return;      // he is about to say something: that will do for both
    if (me.say && t < me.say.end + (rank < 3 ? 0.15 : 0)) { if (t >= me.say.end || rank <= me.say.rank) { if (LATER.has(name)) me.later = { a: [name, k, rank, w, loud], till: me.say.end + 1.2, state: D.state }; return; } } if (name === me.word && rank < 4 && name !== 'puff') return; if (this.crowd > 2 && rank < 3 && old && Math.random() < 0.5) return; if (rank < 4 && old && Math.random() < 0.13 * (this.tired.voice?.n || 0) * Math.exp(((this.tired.voice?.t || 0) - t) / SOUND.rest)) return;      // not a chatterbox
    const talking = [...this.me.values()].filter((q) => q !== me && q.say && t < q.say.end); if (talking.length >= SOUND.voices) { const q = talking.reduce((a, b) => (a.say.rank < b.say.rank ? a : b)); if (q.say.rank >= rank) return; q.say.cut(); q.say.end = t; }
    const who = throat(D.traits), x = this.open('voice', SOUND.voice * w.gain * (0.6 + 0.4 * loud) * who.big * (0.7 + 0.3 * k), w); if (!x) return; me.say?.cut(0.02); me.word = name; const from = x.t + wait / (this.slow || 1) ** 0.6;
    me.say = utter(c, x.out, { name, k, who, loud: x.vol, t: from, slow: this.slow || 1, noise: this.noise, buzz: this.buzz }); me.say.rank = rank; me.say.from = from; this.told[name] = from; x.end = me.say.end + 0.05; this.duck(); this.heard['voice ' + name] = (this.heard['voice ' + name] || 0) + 1;
  }

  /** a slide whistle that knows how high up he still is */
  whistle(me, w) {
    const x = this.open('whistle', SOUND.things * w.gain * 0.3, w); if (!x) return; const c = this.c, t = x.t, o = c.createOscillator(), l = c.createOscillator(), q = c.createGain(), g = c.createGain(), k = c.createGain(), n = c.createBufferSource(), b = c.createBiquadFilter(), z = c.createGain();
    o.frequency.value = 1500; l.frequency.value = 5.6; q.gain.value = 26; l.connect(q); q.connect(o.detune); k.gain.value = 0.9; o.connect(k).connect(g); n.buffer = this.noise; n.loop = true; b.type = 'bandpass'; b.frequency.value = 1900; b.Q.value = 2; z.gain.value = 0.1; n.connect(b).connect(z).connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(x.vol, t + 0.05); g.connect(x.out); for (const s of [o, l, n]) { s.start(t); s.stop(t + 4); } x.end = t + 4; me.pipe = { o, g, x };
  }
  drop(me) { const p = me.pipe; if (!p) return; const t = this.c.currentTime; p.g.gain.setTargetAtTime(0, t, 0.012); p.o.stop(t + 0.1); p.x.end = t + 0.15; me.pipe = null; }
}
