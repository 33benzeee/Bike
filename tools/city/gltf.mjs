// Minimal core-glTF 2.0 writer (no extensions, so every engine can read it)
import * as THREE from '../../vendor/three.module.min.js';
import { MATS, Kit, base } from './kit.mjs';
export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map((v) => Math.round(v * 1e4) / 1e4); };   // three stores linear
export function material(slot, tint, tex, texDir) {
  const b = base(slot), M = MATS[b], hex = Kit.tintOf(slot, tint), T = (n) => { const uri = `${texDir}${n}.jpg`; let i = tex.findIndex((t) => t === uri); if (i < 0) i = tex.push(uri) - 1; return { index: i }; };
  const m = { name: `${b}_${hex.slice(1).toLowerCase()}`, pbrMetallicRoughness: { baseColorFactor: [...lin(hex), 1], metallicFactor: M.m || 0, roughnessFactor: M.r ?? .8 } };
  if (M.map) m.pbrMetallicRoughness.baseColorTexture = T(M.map); if (M.n) m.normalTexture = T(M.n); if (M.e) m.emissiveFactor = lin(hex).map((v) => v * .6); return m;
}
export function toGltf(name, result, tint, binUri, texDir, extras) {
  const chunks = []; let off = 0; const views = [], acc = [], mats = [], tex = [], prims = [], info = [];
  const put = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); chunks.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return views.length - 1; };
  for (const p of result.prims) {
    const n = p.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], P = Float32Array.from(p.pos); for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
    const a0 = acc.length, big = n > 65535; const N = Float32Array.from(p.nor); for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (!(l > 1e-6)) { N[i] = N[i + 2] = 0; N[i + 1] = 1; } else { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } }
    acc.push({ bufferView: put(P, 34962), componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi }, { bufferView: put(N, 34962), componentType: 5126, count: n, type: 'VEC3' }, { bufferView: put(Float32Array.from(p.uv), 34962), componentType: 5126, count: n, type: 'VEC2' }, { bufferView: put(Uint8Array.from(p.col), 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' }, { bufferView: put(big ? Uint32Array.from(p.idx) : Uint16Array.from(p.idx), 34963), componentType: big ? 5125 : 5123, count: p.idx.length, type: 'SCALAR' });
    const m = material(p.slot, tint, tex, texDir); let mi = mats.findIndex((q) => q.name === m.name); if (mi < 0) mi = mats.push(m) - 1; prims.push({ attributes: { POSITION: a0, NORMAL: a0 + 1, TEXCOORD_0: a0 + 2, COLOR_0: a0 + 3 }, indices: a0 + 4, material: mi }); info.push({ slot: p.slot, n, i: p.idx.length, v: views.slice(-5).map((v) => v.byteOffset), min: lo, max: hi });
  }
  const g = { asset: { version: '2.0', generator: 'metropolis kit' }, scene: 0, scenes: [{ name, nodes: [0] }], nodes: [{ name, mesh: 0, extras }], meshes: [{ name, primitives: prims }], materials: mats, accessors: acc, bufferViews: views, buffers: [{ uri: binUri, byteLength: off }] };
  if (tex.length) { g.images = tex.map((uri) => ({ uri })); g.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]; g.textures = tex.map((_, i) => ({ sampler: 0, source: i })); }
  return { gltf: g, bin: Buffer.concat(chunks), info };
}
