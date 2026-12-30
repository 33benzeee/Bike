// His voice. No recordings: a buzz (the vocal cords) and some breath go through three filters (the
// throat and mouth) that move while he makes the noise, which is all a vowel is. He has no words,
// only noises. Who he is sets how high, how shaky and how sloppy it comes out; how hard he was hit
// sets how loud and how long. Every sound of it is rolled anew each time.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), rnd = (a, b) => a + (b - a) * Math.random(), pick = (a) => a[Math.floor(Math.random() * a.length)];

/** the three resonances of a grown-up mouth (Hz), and how loud each comes through */
const MOUTH = {
  a: [730, 1090, 2440, 1, 0.55, 0.16], o: [500, 860, 2410, 1, 0.4, 0.08], u: [320, 800, 2240, 1, 0.3, 0.06], i: [290, 2250, 3010, 1, 0.42, 0.3], e: [540, 1840, 2480, 1, 0.45, 0.24],
  A: [670, 1720, 2410, 1, 0.5, 0.2], U: [620, 1190, 2390, 1, 0.45, 0.12], r: [470, 1300, 1700, 1, 0.45, 0.25], m: [260, 1050, 2200, 0.9, 0.05, 0.03], n: [280, 1500, 2500, 0.8, 0.09, 0.05],
};

/** what kind of voice goes with a character: all of it from his traits, 0 to 1 */
export function throat(t) {
  const high = (t.fear - 0.5) * 0.95 - (t.strength - 0.5) * 0.85 - (t.sturdiness - 0.5) * 0.25, sloppy = clamp((0.6 - t.balance) * 1.6 + (0.4 - t.coordination) * 0.5, 0, 1);
  return { pitch: 172 * 2 ** high, tract: 1.08 * 2 ** (high * 0.32), shake: clamp((t.fear - 0.45) * 1.3, 0, 0.8), sloppy, slow: 1 + 0.5 * sloppy + 0.35 * clamp(0.5 - t.reflexes, 0, 0.5) - 0.25 * (t.fear - 0.5), big: 0.75 + 0.5 * t.intensity, short: clamp((t.sturdiness - 0.6) * 1.2, 0, 0.5) };
}

/**
 * The noises. Each is a row of sounds: [mouth, seconds, semitones up or down, loudness, breath, hiss].
 * k: how much of it, 0 to 1 (how hard the knock, how near the thing, how long the drop).
 */
export const NOISES = {
  oof: (k) => [['u', 0.03, 3, 0, 0.5], ['u', 0.07 + 0.1 * k, 2 + 4 * k, 1, 0.1], ['u', 0.06 + 0.14 * k, -3 - 3 * k, 0.75, 0.15], ['u', 0.06, -7, 0, 0, 0.35]],
  ow: (k) => [['a', 0.03, 5, 0.3, 0.2], ['a', 0.09 + 0.12 * k, 7 + 3 * k, 1, 0.05], ['o', 0.08 + 0.12 * k, 1, 0.8], ['u', 0.09 + 0.1 * k, -5, 0.35]],
  ngh: (k) => [['n', 0.03, 0, 0.6], ['r', 0.09 + 0.16 * k, 2, 0.9, 0.1], ['n', 0.09 + 0.12 * k, -4, 0.55, 0.2]],
  yow: (k) => [['i', 0.05, 2, 0.7], ['a', 0.11 + 0.1 * k, 11 + 3 * k, 1], ['a', 0.08, 6, 0.8], ['u', 0.11 + 0.08 * k, -2, 0.3]],
  bah: (k) => [['m', 0.035, -1, 0.5], ['A', 0.12 + 0.14 * k, 4 + 3 * k, 1, 0.12], ['U', 0.1, -4, 0.4, 0.3]],
  eep: (k) => [['i', 0.03, 7, 0.4], ['i', 0.07 + 0.05 * k, 13 + 5 * k, 0.8], ['i', 0.03, 17 + 5 * k, 0.6], ['i', 0.025, 17, 0], ['i', 0.02, 0, 0, 0, 0.12]],
  gasp: (k) => [['U', 0.05, 5, 0, 0.5], ['A', 0.1 + 0.05 * k, 8, 0.12, 0.8], ['A', 0.05, 9, 0, 0.1]],
  uhoh: () => [['U', 0.03, 4, 0.5], ['U', 0.09, 5, 0.75], ['U', 0.045, 4, 0], ['o', 0.05, 0, 0.65], ['o', 0.14, -1, 0.75], ['u', 0.08, -3, 0.2]],
  hmm: () => [['m', 0.04, 0, 0.4], ['m', 0.11, 1, 0.7], ['m', 0.1, 6, 0.5]],
  worry: (k) => { const n = 3 + Math.round(4 * k), out = [['m', 0.05, 0, 0.3]]; for (let i = 0; i < n; i++) out.push([i > n - 2 && k > 0.4 ? 'i' : 'm', 0.13, 1.3 * i + (i % 2 ? 1.2 : 0), 0.5 + (0.4 * i) / n]); return out; },
  whoa: (k) => [['u', 0.05, -3, 0.5], ['o', 0.1 + 0.1 * k, 5 + 4 * k, 1], ['o', 0.09 + 0.16 * k, 3, 0.9], ['U', 0.1 + 0.1 * k, -4, 0.4, 0.2]],
  wobble: (k) => { const out = [['u', 0.05, -2, 0.5]]; for (let i = 0; i < 2 + Math.round(2 * k); i++) out.push(['o', 0.07, 5 + 1.5 * i, 0.9], ['u', 0.055, 1 + i, 0.5]); return out.concat([['o', 0.12, 6, 0.7], ['u', 0.07, 0, 0.1]]); },
  wheee: (k) => [['u', 0.06, 0, 0.5], ['i', 0.12, 9, 0.9], ['i', 0.12 + 0.5 * k, 14, 1], ['i', 0.12 + 0.35 * k, 10 + 6 * k, 0.9], ['i', 0.1, 5, 0.3]],
  waah: (k) => [['u', 0.05, 0, 0.5], ['a', 0.12, 8, 1], ['A', 0.12 + 0.5 * k, 12, 1], ['a', 0.12 + 0.35 * k, 5 - 4 * k, 0.9], ['U', 0.1, -4, 0.3]],
  dazed: () => { const out = [['m', 0.05, -4, 0.4]]; for (let i = 0; i < 3; i++) out.push(['U', 0.12, -2 - 2 * i, 0.7 - 0.12 * i, 0.15], ['u', 0.1, -6 - 2 * i, 0.4]); return out.concat([['m', 0.16, -12, 0.2, 0.2]]); },
  groan: (k) => [['m', 0.08, -2, 0.4], ['r', 0.2 + 0.2 * k, 0, 0.6, 0.15], ['U', 0.16 + 0.2 * k, -4, 0.5, 0.25], ['m', 0.14, -8, 0.15, 0.2]],
  strain: (k) => [['n', 0.05, 0, 0.5, 0.3], ['n', 0.14 + 0.18 * k, 3 + 2 * k, 0.8], ['r', 0.12 + 0.15 * k, 6 + 3 * k, 0.9, 0.1], ['U', 0.07, 2, 0.4, 0.6]],
  hup: () => [['a', 0.03, 1, 0, 0.6], ['a', 0.07, 6, 0.9, 0.1], ['U', 0.025, 8, 0], ['U', 0.02, 0, 0, 0, 0.15]],
  proud: () => pick([
    () => [['m', 0.09, 0, 0.6], ['m', 0.03, 0, 0.1], ['m', 0.09, 4, 0.7], ['m', 0.03, 4, 0.1], ['m', 0.26, 7, 0.8], ['m', 0.08, 7, 0]],
    () => [['m', 0.1, 5, 0.7], ['m', 0.035, 2, 0], ['m', 0.09, 0, 0.6], ['m', 0.2, 7, 0.85], ['m', 0.08, 8, 0]],
    () => [['a', 0.03, 0, 0, 0.4], ['a', 0.1, 2, 0.7], ['a', 0.035, 2, 0], ['a', 0.04, 5, 0, 0.4], ['a', 0.24, 9, 0.85], ['a', 0.08, 7, 0.2]],
  ])(),
  sigh: () => [['a', 0.06, 2, 0, 0.35], ['a', 0.16, 4, 0.3, 0.5], ['U', 0.3, -2, 0.22, 0.55], ['u', 0.22, -7, 0, 0.3]],
  phew: () => [['u', 0.07, 0, 0, 0.1, 0.3], ['i', 0.06, 9, 0.35, 0.4], ['u', 0.26, 0, 0.25, 0.5], ['u', 0.1, -6, 0, 0.2]],
  giggle: () => { const v = pick(['i', 'e', 'A', 'U']), n = 3 + Math.floor(rnd(0, 3.99)), up = rnd(6, 11), out = []; for (let i = 0; i < n; i++) out.push([v, 0.035, up - i * 0.9 + 1, 0.05, 0.6], [v, rnd(0.045, 0.07), up - i * 1.1, 0.75 - 0.08 * i, 0.12], [v, 0.02, up - i * 1.1 - 2, 0.05, 0.2]); return out; },
  bored: () => { const out = [], tune = pick([[0, 4, 7, 4], [7, 5, 4, 0], [0, 0, 5, 7, 5], [4, 2, 0, 2, 4]]); for (const n of tune) out.push(['m', rnd(0.13, 0.24), n, 0.6], ['m', 0.035, n, 0.08]); return out; },
  puff: () => [['a', 0.03, 0, 0, 0.45], ['a', 0.07, 0, 0.04, 0.6], ['U', 0.07, 0, 0, 0.1]],
};

/** some noises carry further than others. This much makes them about equally loud to the ear */
const LEVEL = { oof: 1.18, ow: 0.83, ngh: 1.10, bah: 1.21, eep: 1.81, whoa: 0.73, wobble: 0.85, waah: 0.54, yow: 0.70, wheee: 0.52, uhoh: 1.16, worry: 0.89, dazed: 1.11, strain: 0.73, hup: 3.79, proud: 1.01, giggle: 1.66, hmm: 1.90, groan: 1.24, bored: 1.54, gasp: 3.28, sigh: 1.67, phew: 1.47, puff: 3.28 };

/** loose copies of a noise, so that no two come out alike: longer, higher, the mouth not quite where it was */
function roll(rows, who) {
  const key = rnd(-1.6, 1.6) + who.sloppy * rnd(-3, 2), long = rnd(0.85, 1.2) * who.slow * (1 - who.short * 0.5), mouth = [rnd(0.92, 1.1), rnd(0.93, 1.08)];
  return rows.map(([v, d, p, a = 0, b = 0, s = 0]) => ({ v: MOUTH[v].map((x, i) => (i < 2 ? x * mouth[i] * rnd(0.96, 1.04) : x)), d: Math.max(0.018, d * long * rnd(0.86, 1.16)), p: key + p * rnd(0.85, 1.12) + who.sloppy * rnd(-2.5, 1.5), a: a * rnd(0.9, 1.08), b, s }));
}

/**
 * Make one noise. c: audio context, out: where to, noise: a buffer of hiss, buzz: from cords().
 * Returns { end, cut(secs) } so that a knock can shut him up in the middle of a hum.
 */
export function utter(c, out, { name, k = 0.5, who, loud = 0.3, t = c.currentTime + 0.004, slow = 1, noise, buzz }) {
  const rows = roll(NOISES[name](clamp(k, 0, 1)), who), stretch = slow ** -0.6, low = slow ** 0.4, base = who.pitch * low, T = who.tract * low ** 0.5; let end = t; for (const r of rows) end += r.d * stretch; end += 0.05;
  const cords = c.createOscillator(), air = c.createBufferSource(), voiced = c.createGain(), breath = c.createGain(), hiss = c.createGain(), hp = c.createBiquadFilter(), cut = c.createGain(), nodes = [];
  cords.setPeriodicWave(buzz); air.buffer = noise; air.loop = true; hp.type = 'highpass'; hp.frequency.value = 2600; cut.gain.value = loud * (LEVEL[name] || 1) * (172 / who.pitch) ** 0.6; cords.connect(voiced); air.connect(breath); air.connect(hp).connect(hiss).connect(cut); cut.connect(out);
  const F = [0, 1, 2].map((i) => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = [6.5, 9, 14][i]; voiced.connect(f); breath.connect(f); f.connect(g).connect(cut); nodes.push(f, g); return [f, g]; });
  for (const g of [voiced, breath, hiss]) g.gain.setValueAtTime(0, t);
  // shaking with fear, a natural waver, and for the sloppy a slow slide up and down
  const wave = (rate, cents) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = cents; o.connect(g).connect(cords.detune); o.start(t); o.stop(end); }; wave(rnd(4.6, 6.2), 14 + 16 * Math.random()); if (who.shake > 0.05) wave(rnd(8, 10.5), 130 * who.shake); if (who.sloppy > 0.1) wave(rnd(1.4, 2.4), 260 * who.sloppy); if (/strain|ngh|groan/.test(name)) wave(rnd(27, 38), 90);
  let at = t; rows.forEach((r, i) => {
    const d = r.d * stretch, x = at + d * 0.45, first = i === 0, hz = clamp(base * 2 ** (r.p / 12), 45, 1100);
    const go = (p, v) => (first ? (p.setValueAtTime(v, t), p.setValueAtTime(v, x)) : p.linearRampToValueAtTime(v, x)); go(cords.frequency, hz);
    F.forEach(([f, g], j) => { go(f.frequency, clamp(r.v[j] * T, 150, 5200)); go(g.gain, r.v[3 + j]); });
    voiced.gain.linearRampToValueAtTime(1.5 * r.a, x); breath.gain.linearRampToValueAtTime(0.55 * r.b, x); hiss.gain.linearRampToValueAtTime(0.15 * r.s, x); at += d;
  });
  for (const g of [voiced, breath, hiss]) g.gain.linearRampToValueAtTime(0, end - 0.012);
  cords.start(t); air.start(t, Math.random() * 0.8); cords.stop(end); air.stop(end); cords.onended = () => { cut.disconnect(); };
  return { end, cut: (s = 0.03) => { cut.gain.setTargetAtTime(0, c.currentTime, s / 3); } };
}

/** the buzz of the vocal cords as one repeating wave: every overtone a bit weaker than the last */
export function cords(c) { const n = 48, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) { const a = k ** -1.15, p = (k * k * Math.PI) / n; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); } return c.createPeriodicWave(re, im); }
