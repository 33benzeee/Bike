// A small neural network: senses in, muscle targets out. It has no memory, no clock and no
// stored poses, so whatever he does next depends only on the physical state he is in now.
//
// It is a hundred thousand multiplications per thought, fifty thoughts a second, for everybody in
// the scene. The sums run in a tiny piece of WebAssembly (SUMS) that does sixteen at a time, about
// five times as fast as JavaScript. Where a browser can't do that, JavaScript does them.

/**
 * for each of m rows:  y[row] += w[row] . x      n numbers to a row, a multiple of 16
 *
 * (func (export "f") (param $w i32) (param $x i32) (param $y i32) (param $n i32) (param $m i32) ..
 *   (loop $row  a = b = c = d = 0
 *     (loop $col  a += w[0..3] * x[0..3], b += w[4..7] * x[4..7], c += .. , d += ..     f32x4.mul, f32x4.add
 *     y += the sixteen partial sums added together, on to the next row
 */
const SUMS = 'AGFzbQEAAAABCQFgBX9/f39/AAMCAQAFAwEAAQcJAgFtAgABZgAACoACAf0BAgJ/BHsgASADQQJ0aiEGA0D9DAAAAAAAAAAAAAAAAAAAAAAhByAHIQggByEJIAchCiABIQUDQCAHIAD9AAQAIAX9AAQA/eYB/eQBIQcgCCAA/QAEECAF/QAEEP3mAf3kASEIIAkgAP0ABCAgBf0ABCD95gH95AEhCSAKIAD9AAQwIAX9AAQw/eYB/eQBIQogAEHAAGohACAFQcAAaiIFIAZJDQALIAcgCP3kASAJIAr95AH95AEhByAHIAcgB/0NCAkKCwwNDg8AAQIDBAUGB/3kASEHIAIgAioCACAH/R8AIAf9HwGSkjgCACACQQRqIQIgBEEBayIEDQALCw==';
let sums; const code = () => { if (sums === undefined) try { sums = new WebAssembly.Module(Uint8Array.from(atob(SUMS), (c) => c.charCodeAt(0))); } catch { sums = null; } return sums; };
const elu = (y, m) => { for (let j = 0; j < m; j++) if (!(y[j] > 0)) y[j] = Math.exp(y[j]) - 1; };
const fast = new WeakMap();                                    // file -> its weights in the memory of SUMS, shared by every world that uses that brain

/** the weights where SUMS can read them: rows filled up with zeros to a multiple of 16 */
function load(buf, layers, x) {
  if (fast.has(buf)) return fast.get(buf); if (!code()) return null; const up = (n) => Math.ceil(n / 16) * 16, I = new WebAssembly.Instance(code()).exports; let at = 0;
  const room = (n) => { const a = at; at += 4 * up(n); return a; }, L = layers.map(({ W, b }) => { const m = b.length, n = W.length / m; return { W, b, m, n: up(n), was: n, w: room(m * up(n)), y: room(m) }; }), into = room(x.length); I.m.grow(Math.ceil(at / 65536));
  const F = new Float32Array(I.m.buffer); for (const q of L) { for (let j = 0; j < q.m; j++) F.set(q.W.subarray(j * q.was, (j + 1) * q.was), q.w / 4 + j * q.n); q.out = F.subarray(q.y / 4, q.y / 4 + q.m); }
  const B = { f: I.f, L, into, x: F.subarray(into / 4, into / 4 + x.length) }; fast.set(buf, B); return B;
}

export class Brain {
  /** @param {ArrayBuffer} buf written by train/export.py: Int32 layer sizes, then Float32 weights */
  constructor(buf) {
    const n = new Int32Array(buf, 0, 1)[0], sizes = new Int32Array(buf, 4, n);
    this.sizes = Array.from(sizes);
    let at = 4 * (n + 1);
    const take = (k) => { const a = new Float32Array(buf, at, k); at += 4 * k; return a; };
    this.mean = take(sizes[0]); this.std = take(sizes[0]); this.layers = [];
    for (let i = 0; i + 1 < n; i++) this.layers.push({ W: take(sizes[i] * sizes[i + 1]), b: take(sizes[i + 1]), out: new Float32Array(sizes[i + 1]) });
    this.fast = load(buf, this.layers, this.mean); this.x = this.fast ? this.fast.x : new Float32Array(sizes[0]);
  }

  think(obs) {
    const x = this.x, F = this.fast; for (let i = 0; i < x.length; i++) x[i] = Math.max(-8, Math.min(8, (obs[i] - this.mean[i]) / this.std[i]));
    if (!F) return this.slowly(x); const L = F.L; let from = F.into;
    for (let l = 0; l < L.length; l++) { const q = L[l]; q.out.set(q.b); F.f(q.w, from, q.y, q.n, q.m); if (l < L.length - 1) elu(q.out, q.m); from = q.y; }
    return L[L.length - 1].out;
  }

  /** the same in JavaScript, four rows side by side because the processor can do those at the same time */
  slowly(x) {
    for (let l = 0; l < this.layers.length; l++) {
      const { W, b, out } = this.layers[l], n = x.length, m = out.length; let j = 0, r = 0;
      for (; j + 3 < m; j += 4, r += 4 * n) {
        const r1 = r + n, r2 = r1 + n, r3 = r2 + n; let a = b[j], c = b[j + 1], d = b[j + 2], e = b[j + 3];
        for (let i = 0; i < n; i++) { const v = x[i]; a += W[r + i] * v; c += W[r1 + i] * v; d += W[r2 + i] * v; e += W[r3 + i] * v; }
        out[j] = a; out[j + 1] = c; out[j + 2] = d; out[j + 3] = e;
      }
      for (; j < m; j++, r += n) { let s = b[j]; for (let i = 0; i < n; i++) s += W[r + i] * x[i]; out[j] = s; }
      if (l < this.layers.length - 1) elu(out, m); x = out;
    }
    return x;
  }
}
