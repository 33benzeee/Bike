// Thuds, made on the spot. Loudness comes from how hard things actually hit.
export class Sound {
  constructor() { this.on = true; this.last = 0; }
  start() { if (this.c) return; try { const C = window.AudioContext || window.webkitAudioContext; this.c = new C(); const n = this.c.createBuffer(1, this.c.sampleRate * 0.4, this.c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n; } catch { this.c = null; } }
  hit(freq, len, vol, bright = 600) {
    const c = this.c; if (!c || !this.on || vol < 0.01) return; const t = c.currentTime, g = c.createGain(), o = c.createOscillator(), n = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createGain();
    o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = bright; h.gain.setValueAtTime(vol * 0.7, t); h.gain.exponentialRampToValueAtTime(0.001, t + len * 0.6);
    o.connect(g).connect(c.destination); n.connect(f).connect(h).connect(c.destination); o.start(t); o.stop(t + len); n.start(t); n.stop(t + len);
  }
  step(force) { this.hit(85, 0.09, Math.min(0.16, force / 7000), 900); }
  thud(force) { const t = performance.now(); if (t - this.last < 70) return; this.last = t; this.hit(62, 0.2, Math.min(0.5, force / 6000), 500); }
  tick() { this.hit(420, 0.05, 0.08, 3000); }
  chime() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.hit(f, 0.3, 0.12, 200), i * 90)); }
}
