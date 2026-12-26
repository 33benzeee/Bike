// "What he sees": a small picture of what his eyes pick up, shown with the Senses. Drawing only.
// It gets one spot per line of sight of either eye (dummy.sight: which way it went, what it landed
// on, how far) and nothing else, so whatever is missing from the picture is missing for him too. The part he
// looks at is drawn large and sharp, the sides small and smeared, much as an eye has it.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const SIGHT_VIEW = { fps: 20, wide: 1.66, high: 0.95, zoom: 0.62, far: 9, dark: 0.3 };   // redraws a second; how far the picture reaches (rad); below 1 the middle is enlarged; at this distance (m) things are at their darkest; how dark that is

const NONE = [38, 43, 53], INK = { 0: [186, 192, 205], 1: [246, 240, 226], 2: [255, 116, 44], 3: [236, 112, 128], 4: [84, 140, 240] };        // nothing; floor, fixed, loose, someone else, himself
const ORDER = [0, 1, 4, 3, 2];                                   // small moving things go on top
const SHADES = 7, SOFT = 4, BINS = 16, bin = (r, g) => Math.min(BINS - 1, Math.floor(Math.hypot(r.yaw - g.yaw, r.pitch - g.pitch) * 8));

export class SightView {
  constructor(root) {
    this.root = root; this.c = root.querySelector('canvas'); this.say = root.querySelector('figcaption'); this.g = this.c.getContext('2d'); this.t = 0; this.spots = new Map();
    this.w = this.c.width; this.h = this.c.height;
  }

  /** @param sight what his eyes gave him, or undefined @param on whether to show it at all */
  update(sight, on, dt) {
    const show = !!(on && sight?.rays?.length); if (this.root.hidden === show) { this.root.hidden = !show; this.t = 0; }
    if (!show || (this.t -= dt) > 0) return; this.t = Math.max(0, this.t + 1 / SIGHT_VIEW.fps); this.draw(sight);
  }

  /** a soft round spot of one colour, made once and stamped from then on */
  spot(label, shade, soft) {
    const key = label * 100 + shade * 10 + soft; let s = this.spots.get(key); if (s) return s;
    const k = 1 - (1 - SIGHT_VIEW.dark) * (shade / (SHADES - 1)), rgb = INK[label].map((v, i) => Math.round(NONE[i] + (v - NONE[i]) * k)).join(','), g = (s = Object.assign(document.createElement('canvas'), { width: 32, height: 32 })).getContext('2d');
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.72 - 0.2 * soft, `rgba(${rgb},${1 - 0.12 * soft})`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); this.spots.set(key, s); return s;
  }

  /** how far apart his lines of sight are, by how far they are from the middle of his gaze. Worked out once: the pattern spins, but it is as dense as before */
  spacing(q) {
    const R = q.rays, n = R.length; if (this.n === n) return; this.n = n; const sum = new Float64Array(BINS), cnt = new Float64Array(BINS), near = new Float64Array(5);
    for (let i = 0; i < n; i += 2) {
      near.fill(1e9); for (let j = 0; j < n; j++) { if (j === i) continue; let d = (R[j].yaw - R[i].yaw) ** 2 + (R[j].pitch - R[i].pitch) ** 2; for (let k = 0; k < 5; k++) if (d < near[k]) { const t = near[k]; near[k] = d; d = t; } }
      const b = bin(R[i], q.gaze); sum[b] += Math.sqrt(near[4]); cnt[b]++;
    }
    this.gap = sum.map((v, b) => (cnt[b] ? v / cnt[b] : 0)); for (let b = 1; b < BINS; b++) if (!this.gap[b]) this.gap[b] = this.gap[b - 1]; for (let b = BINS - 2; b >= 0; b--) if (!this.gap[b]) this.gap[b] = this.gap[b + 1];
  }

  /** angle to place in the picture (-1..1): the edges stay put, what lies near the middle of his gaze is spread out */
  static warp(a, g) { a = clamp(a, -1, 1); const d = a - g, R = d > 0 ? 1 - g : 1 + g; return R < 1e-3 ? a : g + Math.sign(d) * R * (Math.abs(d) / R) ** SIGHT_VIEW.zoom; }

  draw(q) {
    const { g, w, h } = this, V = SIGHT_VIEW, W = SightView.warp, gy = clamp(-q.gaze.yaw / V.wide, -0.8, 0.8), gp = clamp(-q.gaze.pitch / V.high, -0.8, 0.8), n = q.rays.length;
    this.shut = q.closed ? (this.shut || 0) + 1 : 0; const say = this.shut > 0.4 * V.fps ? 'Eyes shut' : 'What he sees'; if (this.say.textContent !== say) this.say.textContent = say;      // a blink is not worth a word
    g.fillStyle = q.closed ? '#050608' : `rgb(${NONE})`; g.fillRect(0, 0, w, h); if (q.closed) return; this.spacing(q);
    for (const l of ORDER) for (let i = 0; i < n; i++) {
      if (q.label[i] !== l) continue; const r = q.rays[i], a = -r.yaw / V.wide, b = -r.pitch / V.high, off = Math.hypot(r.yaw - q.gaze.yaw, r.pitch - q.gaze.pitch), s = this.gap[bin(r, q.gaze)] * (0.66 + 0.6 * Math.min(1, off));
      const x0 = W(a - s / V.wide, gy), x1 = W(a + s / V.wide, gy), y0 = W(b - s / V.high, gp), y1 = W(b + s / V.high, gp), rx = Math.max(0.03 * w, (x1 - x0) * w / 4), ry = Math.max(0.03 * w, (y1 - y0) * h / 4);
      const shade = Math.round(clamp(q.dist[i] / V.far, 0, 1) * (SHADES - 1)), soft = Math.round(clamp((off - 0.12) / 0.8, 0, 1) * (SOFT - 1));
      g.drawImage(this.spot(l, shade, soft), (W(a, gy) + 1) * w / 2 - rx, (W(b, gp) + 1) * h / 2 - ry, 2 * rx, 2 * ry);
    }
    const mx = (gy + 1) * w / 2, my = (gp + 1) * h / 2; g.lineWidth = w / 60; g.strokeStyle = 'rgba(20,23,29,.75)'; g.beginPath(); g.arc(mx, my, w / 26, 0, 7); g.stroke(); g.lineWidth = w / 130; g.strokeStyle = '#fff'; g.stroke();      // where he is looking
  }
}
