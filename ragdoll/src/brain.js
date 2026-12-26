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
      for (let j = 0; j < m; j++) {
        let s = b[j]; const r = j * n;
        for (let i = 0; i < n; i++) s += W[r + i] * x[i];
        out[j] = last || s > 0 ? s : Math.exp(s) - 1;      // ELU
      }
      x = out;
    }
    return x;
  }
}
