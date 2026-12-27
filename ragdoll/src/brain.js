// A small neural network: senses in, muscle targets out. It has no memory, no clock and no
// stored poses, so whatever he does next depends only on the physical state he is in now.

export class Brain {
  /** @param {ArrayBuffer} buf written by train/export.py: Int32 layer sizes, then Float32 weights */
  constructor(buf) {
    const n = new Int32Array(buf, 0, 1)[0], sizes = new Int32Array(buf, 4, n);
    this.sizes = Array.from(sizes);
    let at = 4 * (n + 1);
    const take = (k) => { const a = new Float32Array(buf, at, k); at += 4 * k; return a; };
    this.mean = take(sizes[0]); this.std = take(sizes[0]); this.layers = [];
    for (let i = 0; i + 1 < n; i++) this.layers.push({ W: take(sizes[i] * sizes[i + 1]), b: take(sizes[i + 1]), out: new Float32Array(sizes[i + 1]) });
    this.x = new Float32Array(sizes[0]);
  }

  think(obs) {
    let x = this.x;
    for (let i = 0; i < x.length; i++) x[i] = Math.max(-8, Math.min(8, (obs[i] - this.mean[i]) / this.std[i]));
    for (let l = 0; l < this.layers.length; l++) {
      const { W, b, out } = this.layers[l], n = x.length, m = out.length, last = l === this.layers.length - 1;
      let j = 0, r = 0;                                        // four sums side by side: the processor does them at the same time, and each still adds up in the same order
      for (; j + 3 < m; j += 4, r += 4 * n) {
        const r1 = r + n, r2 = r1 + n, r3 = r2 + n; let a = b[j], c = b[j + 1], d = b[j + 2], e = b[j + 3];
        for (let i = 0; i < n; i++) { const v = x[i]; a += W[r + i] * v; c += W[r1 + i] * v; d += W[r2 + i] * v; e += W[r3 + i] * v; }
        out[j] = last || a > 0 ? a : Math.exp(a) - 1; out[j + 1] = last || c > 0 ? c : Math.exp(c) - 1; out[j + 2] = last || d > 0 ? d : Math.exp(d) - 1; out[j + 3] = last || e > 0 ? e : Math.exp(e) - 1;      // ELU
      }
      for (; j < m; j++, r += n) { let s = b[j]; for (let i = 0; i < n; i++) s += W[r + i] * x[i]; out[j] = last || s > 0 ? s : Math.exp(s) - 1; }
      x = out;
    }
    return x;
  }
}
