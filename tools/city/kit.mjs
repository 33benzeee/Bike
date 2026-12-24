// Modular building kit (three.js geometry). See KIT.md. Units: metres, Y up.
// Building frame: origin on the ground at the middle of the FRONT wall, front faces +Z, body runs to -Z.
// Wall frame (inside k.sides / k.wall callbacks): x runs 0..W left to right as seen from outside,
// y is up, +z points out of the wall. The wall face is z = 0; recesses are z < 0.
import * as THREE from '../../vendor/three.module.min.js';
import fs from 'node:fs';

// tile = metres covered by one texture repeat. Tinted by baseColorFactor (the slot's tint).
export const MATS = {
  brick: { map: 'brick', n: 'brick_n', tile: [2, 2], r: .9 }, stone: { map: 'stone', n: 'stone_n', tile: [2.4, 2.4], r: .85 },
  smooth: { map: 'smooth', tile: [4, 4], r: .8 }, concrete: { map: 'concrete', n: 'concrete_n', tile: [4, 4], r: .92 },
  siding: { map: 'siding', n: 'siding_n', tile: [1.6, 1.6], r: .75 }, corrugated: { map: 'corrugated', n: 'corrugated_n', tile: [1.6, 1.6], r: .6, m: .2 },
  wood: { map: 'wood', tile: [1.6, 1.6], r: .85 }, slate: { map: 'slate', n: 'slate_n', tile: [2, 2], r: .7 }, shingle: { map: 'shingle', n: 'shingle_n', tile: [2.4, 2.4], r: .95 },
  tar: { map: 'tar', tile: [6, 6], r: .98 }, gravel: { map: 'gravel', tile: [3, 3], r: 1 }, asphalt: { map: 'asphalt', tile: [8, 8], r: .95 },
  sidewalk: { map: 'sidewalk', n: 'sidewalk_n', tile: [3, 3], r: .95 }, pavers: { map: 'pavers', n: 'pavers_n', tile: [2.4, 2.4], r: .9 },
  grass: { map: 'grass', tile: [6, 6], r: 1 }, dirt: { map: 'dirt', tile: [4, 4], r: 1 }, sand: { map: 'sand', tile: [5, 5], r: 1 }, water: { map: 'water', n: 'water_n', tile: [24, 24], r: .12 },
  paint: { r: .6 }, metal: { r: .42, m: .35 }, chrome: { r: .2, m: .7 }, glow: { r: .6, e: 1 },
  glass_res: { map: 'win_res', atlas: [4, 4], r: .15, m: .1 }, glass_off: { map: 'win_off', atlas: [4, 4], r: .1, m: .2 },
  shop: { map: 'shop', atlas: [4, 2], r: .15 }, sign: { map: 'signs', atlas: [4, 16], r: .5 }, billboard: { map: 'billboards', atlas: [4, 4], r: .5 },
  far_brick: { map: 'far_brick', atlas: [4, 4], r: .85, of: 'brick' }, far_stone: { map: 'far_stone', atlas: [4, 4], r: .8, of: 'stone' },
  far_glass: { map: 'far_glass', atlas: [4, 4], r: .3, m: .1, of: 'metal' }, far_strip: { map: 'far_strip', atlas: [4, 4], r: .6, of: 'smooth' },
  zebra: { png: 'zebra', r: .8, mask: 1 }, dash: { png: 'dash', r: .8, mask: 1 },
  q_trim: { map: 'q_trim', n: 'q_trim_n', r: .85 }, q_metal: { map: 'q_metal', n: 'q_metal_n', r: .75 }, q_ornament: { map: 'q_ornament', n: 'q_ornament_n', r: .8 },
};
const TINT = { brick: '#a4705c', stone: '#d9cfb8', smooth: '#d6d0c4', concrete: '#c4c1ba', siding: '#dcd8cc', corrugated: '#a9b0b3', wood: '#ffffff', slate: '#6d7177', shingle: '#6f665e', tar: '#6f6d69', gravel: '#b9b2a6', q_trim: '#d9cfb8', paint: '#ffffff', metal: '#ffffff', chrome: '#dfe4e8', grass: '#a8a48f', water: '#c9b8a6', pavers: '#d4cdc0' };
export const base = (slot) => slot.split('#')[0];

let MODS = null;
const mods = () => (MODS ||= JSON.parse(fs.readFileSync(new URL('./modules.json', import.meta.url))));
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = new THREE.Color();

export class Kit {
  constructor({ lod = 0, seed = 1, tint = {} } = {}) { this.lod = lod; this.tint = tint; this.prims = new Map(); this.m = new THREE.Matrix4(); this.stack = []; this.s = seed >>> 0 || 1; }
  rnd() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  range(a, b) { return a + (b - a) * this.rnd(); }
  int(a, b) { return Math.floor(a + this.rnd() * (b - a + 1)); }
  get far() { return this.lod > 0; }

  // ---- frames ------------------------------------------------------------------------------------
  at(x, y, z, ry, fn) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z)); fn(this); this.m = this.stack.pop(); return this; }
  with(matrix, fn) { this.stack.push(this.m.clone()); this.m.multiply(matrix); fn(this); this.m = this.stack.pop(); return this; }
  // Calls fn(W, side) in the wall frame of each side of a box footprint; side: 'front' 'right' 'back' 'left'
  sides({ x = 0, z = 0, w, d, y = 0, only }, fn) {
    const S = [['front', x - w / 2, z, 0, w], ['right', x + w / 2, z, Math.PI / 2, d], ['back', x + w / 2, z - d, Math.PI, w], ['left', x - w / 2, z - d, -Math.PI / 2, d]];
    for (const [n, px, pz, ry, W] of S) if (!only || only.includes(n)) this.at(px, y, pz, ry, () => fn(W, n));
  }
  // Same for any polygon footprint [[x,z],...]: counter-clockwise seen from above (front edge left to right, then back)
  polySides(pts, y, fn) { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], W = Math.hypot(b[0] - a[0], b[1] - a[1]); this.at(a[0], y, a[1], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => fn(W, i)); } }

  // ---- primitives ----------------------------------------------------------------------------------
  prim(slot) { let p = this.prims.get(slot); if (!p) { if (!MATS[base(slot)]) throw new Error('unknown material ' + slot); this.prims.set(slot, p = { pos: [], nor: [], uv: [], col: [], idx: [] }); } return p; }
  // One quad a,b,c,d counter-clockwise from outside ([x,y,z] each). o.uv = [u0,v0,u1,v1] for a..c, else world-scale tiling.
  quad(slot, a, b, c, d, o = {}) {
    const p = this.prim(slot), M = MATS[base(slot)], A = V(...a), B = V(...b), Cc = V(...c), D = d && V(...d);
    const n = V().subVectors(B, A).cross(V().subVectors(Cc, A)); if (n.lengthSq() < 1e-10 && D) n.subVectors(Cc, A).cross(V().subVectors(D, A)); if (n.lengthSq() < 1e-12) return this; n.normalize();
    const P = D ? [A, B, Cc, D] : [A, B, Cc]; let uv;
    if (o.uv) { const [u0, v0, u1, v1] = o.uv; uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; } else {
      const [tw, th] = M.tile || [4, 4]; const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ay > .92) uv = P.map((q) => [q.x / tw, q.z / th]);
      else { const h = V(n.z, 0, -n.x).normalize(), up = V().crossVectors(n, h); uv = P.map((q) => [q.dot(h) / tw, -q.dot(up) / th]); }
    }
    const nm = n.clone().transformDirection(this.m), k0 = p.pos.length / 3; C.set(o.col || '#ffffff');
    const auto = n.y < -.7 ? .6 : 1, sh = (o.shade ?? 1) * auto, cr = [C.r, C.g, C.b].map((v) => Math.max(0, Math.min(255, Math.round(v * sh * 255))));
    P.forEach((q, i) => { q.applyMatrix4(this.m); p.pos.push(q.x, q.y, q.z); p.nor.push(nm.x, nm.y, nm.z); p.uv.push(uv[i][0], uv[i][1]); const g = o.shades ? o.shades[i] : 1; p.col.push(cr[0] * g | 0, cr[1] * g | 0, cr[2] * g | 0, 255); });
    p.idx.push(k0, k0 + 1, k0 + 2); if (D) p.idx.push(k0, k0 + 2, k0 + 3); return this;
  }
  tri(slot, a, b, c, o) { return this.quad(slot, a, b, c, null, o); }
  // Box. o.skip: faces to leave out, letters from 'x' (-X) 'X' (+X) 'y' (bottom) 'Y' (top) 'z' (back) 'Z' (front)
  box(slot, x0, y0, z0, x1, y1, z1, o = {}) {
    const s = o.skip || ''; if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (!s.includes('Z')) this.quad(slot, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o);
    if (!s.includes('z')) this.quad(slot, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], o);
    if (!s.includes('X')) this.quad(slot, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], o);
    if (!s.includes('x')) this.quad(slot, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], o);
    if (!s.includes('Y')) this.quad(slot, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o);
    if (!s.includes('y')) this.quad(slot, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], o);
    return this;
  }
  // Any three.js geometry (Lathe, Extrude, Cylinder, Sphere, Torus...). worldUV retiles it at the material's scale.
  geo(slot, g, matrix, o = {}) {
    const p = this.prim(slot), M = MATS[base(slot)]; let q = g.clone(); if (matrix) q.applyMatrix4(matrix);
    if (!q.attributes.normal) q.computeVertexNormals(); const P = q.attributes.position, Nn = q.attributes.normal, U = q.attributes.uv, k0 = p.pos.length / 3, t = M.tile, v = V(), n = V(); C.set(o.col || '#ffffff');
    const nm = new THREE.Matrix3().getNormalMatrix(this.m), sh = o.shade ?? 1;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(Nn, i); let uv = [0, 0];
      if (t && o.worldUV !== false) uv = Math.abs(n.y) > .8 ? [v.x / t[0], v.z / t[1]] : [(Math.abs(n.z) > Math.abs(n.x) ? v.x : v.z) / t[0], -v.y / t[1]]; else if (U) uv = [U.getX(i), 1 - U.getY(i)];
      const f = (n.y < -.7 ? .6 : 1) * sh; v.applyMatrix4(this.m); n.applyMatrix3(nm).normalize();
      p.pos.push(v.x, v.y, v.z); p.nor.push(n.x, n.y, n.z); p.uv.push(...uv); p.col.push(C.r * f * 255 | 0, C.g * f * 255 | 0, C.b * f * 255 | 0, 255);
    }
    const I = q.index; for (let i = 0, c = I ? I.count : P.count; i < c; i++) p.idx.push(k0 + (I ? I.getX(i) : i)); return this;
  }
  cyl(slot, x, y0, z, r0, y1, r1 = r0, seg = 12, o = {}) { if (this.far) seg = Math.min(seg, 6); return this.geo(slot, new THREE.CylinderGeometry(Math.max(r1, .001), r0, y1 - y0, seg, 1, !!o.open), new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z), o); }
  // Square bar between two points: railings, trusses, cables, brackets
  beam(slot, a, b, t = .06, t2 = t, o = {}) { const A = V(...a), B = V(...b), L = A.distanceTo(B); if (L < 1e-4) return this; const dir = B.clone().sub(A).normalize(), q = new THREE.Quaternion(); const up = Math.abs(dir.y) > .999 ? V(1, 0, 0) : V(0, 1, 0); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(0, 0, 0), dir, up)); this.with(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), q, V(1, 1, 1)), () => this.box(slot, -t / 2, -t2 / 2, -L / 2, t / 2, t2 / 2, L / 2, { skip: 'zZ', ...o })); return this; }
  // Extruded footprint polygon [[x,z],...] (counter-clockwise from above, like polySides)
  prism(slot, pts, y0, y1, o = {}) { if (!o.capOnly) this.polySides(pts, y0, (W) => this.quad(slot, [0, 0, 0], [W, 0, 0], [W, y1 - y0, 0], [0, y1 - y0, 0], o)); return this.cap(o.top || slot, pts, y1, o); }
  cap(slot, pts, y, o = {}) { const f = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, -z)), []); for (const [a, b, c] of f) { const A = [pts[a][0], y, pts[a][1]], B = [pts[b][0], y, pts[b][1]], D = [pts[c][0], y, pts[c][1]]; const cr = (B[0] - A[0]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[0] - A[0]); if (cr < 0) this.tri(slot, A, B, D, o); else this.tri(slot, A, D, B, o); } return this; }
  // Ready-made CC0 module from Quaternius Downtown (names: Object.keys(modules)). 2 m or 4 m wide, 3 m tall, wall-frame oriented, centred on x.
  mod(name, x, y, z = 0, { ry = 0, sx = 1, sy = 1, sz = 1, map = {}, skip = [] } = {}) {
    if (this.far) return this; const mod = mods()[name]; if (!mod) throw new Error('no module ' + name); const cell = this.int(0, 15);
    this.with(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(sx, sy, sz)), () => {
      const nm = new THREE.Matrix3().getNormalMatrix(this.m), v = V();
      for (const q of mod) { if (skip.includes(q.slot)) continue; const slot = map[q.slot] || q.slot, p = this.prim(slot), k0 = p.pos.length / 3; for (let i = 0; i < q.pos.length; i += 3) { v.set(q.pos[i], q.pos[i + 1], q.pos[i + 2]).applyMatrix4(this.m); p.pos.push(v.x, v.y, v.z); v.set(q.nor[i], q.nor[i + 1], q.nor[i + 2]).applyMatrix3(nm).normalize(); p.nor.push(v.x, v.y, v.z); let u = q.uv[i / 3 * 2], w = q.uv[i / 3 * 2 + 1]; if (q.slot === 'glass_res') { u = (cell % 4 + .04 + u * .92) / 4; w = (Math.floor(cell / 4) + .04 + w * .92) / 4; } p.uv.push(u, w); p.col.push(255, 255, 255, 255); } for (const i of q.idx) p.idx.push(k0 + i); }
    }); return this;
  }
  cell(slot, i, inset = .03) { const [c, r] = MATS[base(slot)].atlas, x = i % c, y = Math.floor(i / c) % r; return [(x + inset) / c, (y + 1 - inset) / r, (x + 1 - inset) / c, (y + inset) / r]; }   // uv of one atlas cell
  // ---- walls ---------------------------------------------------------------------------------------
  blank(slot, W, y0, y1, o) { return this.quad(slot, [0, y0, 0], [W, y0, 0], [W, y1, 0], [0, y1, 0], o); }
  farWall(slot, W, y0, y1, bays, floors, far) { const s = far || { brick: 'far_brick', stone: 'far_stone', smooth: 'far_stone', concrete: 'far_strip', metal: 'far_glass', siding: 'far_brick' }[base(slot)] || 'far_stone'; const o = this.int(0, 3) / 4; const id = s + '#' + slot; return this.quad(id, [0, y0, 0], [W, y0, 0], [W, y1, 0], [0, y1, 0], { uv: [o, o + floors / 4, o + bays / 4, o] }); }

  // Wall with individually cut, recessed windows. For buildings up to ~8 storeys or lightly used sides.
  //  o: slot, y, floors, fh, bays, ww, wh, sill (height of sill in floor), depth, win ('sash' 'casement' 'single' 'paired' 'arch' 'steel' 'none'),
  //     lintel ('flat' 'stone' 'hood' 'pediment' 'arch' 'none'), trim (slot), frame ('#hex'), glass, skip(bay, floor) => true for solid wall, margin, detail (0..2), ac (0..1 chance)
  punched(W, o) {
    const { slot = 'brick', y = 0, floors = 1, fh = 3.2, bays = 3, ww = 1.1, wh = 1.75, sill = .85, depth = .22, win = 'sash', lintel = 'stone', trim = 'stone', frame = '#2f2f2d', glass = 'glass_res', skip, margin = 0, detail = 2, ac = 0, sills = true } = o, H = floors * fh;
    if (this.far) return this.farWall(slot, W, y, y + H, bays, floors, o.farTex);
    const bw = (W - 2 * margin) / bays, cx = (i) => margin + bw * (i + .5); let px = 0;
    for (let i = 0; i < bays; i++) {
      const x0 = cx(i) - ww / 2, x1 = cx(i) + ww / 2; this.quad(slot, [px, y, 0], [x0, y, 0], [x0, y + H, 0], [px, y + H, 0]); px = x1; let py = y;
      for (let f = 0; f < floors; f++) {
        if (skip && skip(i, f)) continue; const a = y + f * fh + sill, b = a + wh; this.quad(slot, [x0, py, 0], [x1, py, 0], [x1, a, 0], [x0, a, 0]); py = b;
        this.window(x0, a, x1, b, { slot, depth, win, lintel, trim, frame, glass, detail, sills }); if (ac && this.rnd() < ac) this.acUnit((x0 + x1) / 2, a, .05);
      }
      this.quad(slot, [x0, py, 0], [x1, py, 0], [x1, y + H, 0], [x0, y + H, 0]);
    }
    this.quad(slot, [px, y, 0], [W, y, 0], [W, y + H, 0], [px, y + H, 0]); return this;
  }
  // One window: reveals, glass, sash bars, sill and lintel (wall must already have the hole)
  window(x0, y0, x1, y1, o = {}) {
    if (this.far) return this; const { slot = 'brick', depth: D = .22, win = 'sash', lintel = 'stone', trim = 'stone', frame = '#2f2f2d', glass = 'glass_res', detail = 2, sills = true } = o, w = x1 - x0, h = y1 - y0, s = { shade: .7 };
    this.quad(slot, [x0, y0, 0], [x0, y0, -D], [x0, y1, -D], [x0, y1, 0], s).quad(slot, [x1, y0, -D], [x1, y0, 0], [x1, y1, 0], [x1, y1, -D], s).quad(slot, [x0, y1, -D], [x1, y1, -D], [x1, y1, 0], [x0, y1, 0], { shade: .85 });
    if (!sills) this.quad(slot, [x0, y0, 0], [x1, y0, 0], [x1, y0, -D], [x0, y0, -D]);
    if (win === 'none') this.quad(slot, [x0, y0, -D], [x1, y0, -D], [x1, y1, -D], [x0, y1, -D], { shade: .9 }); else {
      const n = win === 'paired' ? 2 : 1, F = { col: frame }; for (let i = 0; i < n; i++) this.quad(glass, [x0 + w * i / n, y0, -D], [x0 + w * (i + 1) / n, y0, -D], [x0 + w * (i + 1) / n, y1, -D], [x0 + w * i / n, y1, -D], { uv: this.cell(glass, this.int(0, 15)) });
      if (detail > 0) {
        const t = .06, z = -D + .05, bar = (a, b, c, d) => this.box('paint', a, b, -D, c, d, z, { ...F, skip: 'z' + (detail < 2 ? 'xXyY' : '') });
        if (detail > 1) { bar(x0, y0, x0 + t, y1); bar(x1 - t, y0, x1, y1); bar(x0 + t, y1 - t, x1 - t, y1); bar(x0 + t, y0, x1 - t, y0 + t); }
        if (win === 'sash' || win === 'paired') bar(x0, y0 + h * .5 - .03, x1, y0 + h * .5 + .03);
        if (win === 'paired') this.box('paint', x0 + w / 2 - .08, y0, -D, x0 + w / 2 + .08, y1, -D + .12, { ...F, skip: 'zyY' });
        if (win === 'casement') bar(x0 + w / 2 - .035, y0, x0 + w / 2 + .035, y1);
        if (win === 'steel') { for (const q of [1 / 3, 2 / 3]) bar(x0 + w * q - .025, y0, x0 + w * q + .025, y1); for (const q of [.25, .5, .75]) bar(x0, y0 + h * q - .025, x1, y0 + h * q + .025); }
        if (win === 'arch') bar(x0 + w / 2 - .035, y0, x0 + w / 2 + .035, y1);
      }
    }
    if (win === 'arch') this.archTop(slot, x0, y1, w, D, trim);
    if (sills) this.box(trim, x0 - .08, y0 - .13, -D, x1 + .08, y0, .09, { skip: 'z' });
    if (lintel === 'flat') this.box(trim, x0 - .1, y1, 0, x1 + .1, y1 + .22, .03, { skip: 'z' });
    if (lintel === 'stone') this.box(trim, x0 - .14, y1, 0, x1 + .14, y1 + .28, .07, { skip: 'z' });
    if (lintel === 'hood') { this.box(trim, x0 - .16, y1, 0, x1 + .16, y1 + .2, .08, { skip: 'z' }); this.box(trim, x0 - .24, y1 + .2, 0, x1 + .24, y1 + .32, .22, { skip: 'z' }); for (const q of [x0 - .14, x1 + .02]) this.box(trim, q, y1 - .22, 0, q + .12, y1 + .2, .14, { skip: 'zY' }); }
    if (lintel === 'pediment') { this.box(trim, x0 - .2, y1 + .02, 0, x1 + .2, y1 + .18, .14, { skip: 'z' }); const m = (x0 + x1) / 2, a = [x0 - .24, y1 + .18, .16], b = [x1 + .24, y1 + .18, .16], c = [m, y1 + .56, .16]; this.tri(trim, a, b, c); this.quad(trim, b, [b[0], b[1], 0], [m, c[1], 0], c); this.quad(trim, [a[0], a[1], 0], a, c, [m, c[1], 0]); }
    if (lintel === 'arch') { const m = (x0 + x1) / 2, n = 5; for (let i = 0; i < n; i++) { const t0 = -.62 + 1.24 * i / n, t1 = -.62 + 1.24 * (i + 1) / n, R = w * .86, cy = y1 - R * Math.cos(.62) + .02, f = (t, r) => [m + Math.sin(t) * r, cy + Math.cos(t) * r, .05]; this.quad(trim, f(t0, R), f(t1, R), f(t1, R + .3), f(t0, R + .3)); } }
    return this;
  }
  archTop(slot, x0, y, w, D, trim) { const m = x0 + w / 2, R = w / 2, n = 8, z = .05; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, p = (t, r, zz) => [m - Math.cos(t) * r, y + Math.sin(t) * r, zz]; this.quad(trim, p(a, R, z), p(b, R, z), p(b, R + .22, z), p(a, R + .22, z)); this.tri('glass_res', p(b, R, .02), p(a, R, .02), [m, y, .02], { uv: [.02, .2, .2, .05] }); } return this; }

  // Tower wall: full-height piers with recessed spandrels and glass. Cheap: ~6 triangles per window, real depth.
  //  o: slot (piers), span (spandrel slot), y, floors, fh, bays, pier (width), cornerPier, depth, sh (spandrel height), glass, mull (extra mullions per bay), proud (every nth pier stands out), frame
  gridwall(W, o) {
    const { slot = 'stone', span = slot, y = 0, floors = 10, fh = 3.6, bays = 6, pier = .9, cornerPier = pier, depth = .35, sh = 1.2, sdepth = depth * .45, glass = 'glass_off', mull = 1, proud = 0, proudBy = .25, frame = '#3a3c3e', spanShade = .92 } = o, H = floors * fh;
    if (this.far) return this.farWall(slot, W, y, y + H, bays, floors, o.farTex);
    const inner = W - 2 * cornerPier, bw = (inner - (bays - 1) * pier) / bays, uo = this.int(0, 3), vo = this.int(0, 3); let x = 0;
    for (let i = 0; i <= bays; i++) {
      const pw = i === 0 || i === bays ? cornerPier : pier, pz = proud && i % proud === 0 ? proudBy : 0; this.quad(slot, [x, y, pz], [x + pw, y, pz], [x + pw, y + H, pz], [x, y + H, pz]);
      if (pz) { this.quad(slot, [x, y, 0], [x, y, pz], [x, y + H, pz], [x, y + H, 0], { shade: .85 }); this.quad(slot, [x + pw, y, pz], [x + pw, y, 0], [x + pw, y + H, 0], [x + pw, y + H, pz], { shade: .85 }); this.quad(slot, [x, y + H, pz], [x + pw, y + H, pz], [x + pw, y + H, 0], [x, y + H, 0]); }
      x += pw; if (i === bays) break; const a = x, b = x + bw;
      this.quad(slot, [a, y, 0], [a, y, -depth], [a, y + H, -depth], [a, y + H, 0], { shade: .72 }); this.quad(slot, [b, y, -depth], [b, y, 0], [b, y + H, 0], [b, y + H, -depth], { shade: .72 });
      this.quad(glass, [a, y, -depth], [b, y, -depth], [b, y + H, -depth], [a, y + H, -depth], { uv: [(uo + i * 5) / 4, (vo + floors) / 4, (uo + i * 5 + 1) / 4, vo / 4] });
      for (let f = 0; f < floors; f++) { const s0 = y + f * fh, s1 = s0 + sh; this.quad(span, [a, s0, -sdepth], [b, s0, -sdepth], [b, s1, -sdepth], [a, s1, -sdepth], { shade: spanShade }); this.quad(span, [a, s1, -sdepth], [b, s1, -sdepth], [b, s1, -depth], [a, s1, -depth]); if (f) this.quad(span, [a, s0, -depth], [b, s0, -depth], [b, s0, -sdepth], [a, s0, -sdepth]); }
      this.quad(slot, [a, y + H, -depth], [b, y + H, -depth], [b, y + H, 0], [a, y + H, 0], { shade: .8 });
      for (let q = 1; q <= mull; q++) { const mx = a + bw * q / (mull + 1); this.box('paint', mx - .04, y, -depth, mx + .04, y + H, -depth + .08, { col: frame, skip: 'zyY' }); }
      x = b;
    }
    return this;
  }
  // Glass curtain wall: glass sheet, vertical mullions, floor bands. o: y, floors, fh, bays, glass, mull ('#hex'), fin (mullion depth), finW, band (height, 0 for none), bandCol, bandZ, every (heavier fin every nth)
  curtain(W, o) {
    const { y = 0, floors = 20, fh = 3.9, bays = Math.max(2, Math.round(W / 1.6)), glass = 'glass_off', mull = '#6f7a82', fin = .14, finW = .08, band = .9, bandCol = '#4d5a63', bandZ = .03, every = 0, slot = 'metal' } = o, H = floors * fh;
    if (this.far) return this.farWall(glass, W, y, y + H, Math.max(1, Math.round(bays / 2)), floors, 'far_glass');
    const uo = this.int(0, 3), vo = this.int(0, 3); this.quad(glass, [0, y, 0], [W, y, 0], [W, y + H, 0], [0, y + H, 0], { uv: [uo / 4, (vo + floors) / 4, (uo + bays / 2) / 4, vo / 4] });
    if (band) for (let f = 0; f < floors; f++) { const a = y + f * fh; this.quad(slot, [0, a, bandZ], [W, a, bandZ], [W, a + band, bandZ], [0, a + band, bandZ], { col: bandCol }); if (bandZ > .05) this.quad(slot, [0, a + band, bandZ], [W, a + band, bandZ], [W, a + band, 0], [0, a + band, 0], { col: bandCol }).quad(slot, [0, a, 0], [W, a, 0], [W, a, bandZ], [0, a, bandZ], { col: bandCol }); }
    if (fin) for (let i = 0; i <= bays; i++) { const big = every && i % every === 0, fw = (big ? 2 : 1) * finW, fd = (big ? 2 : 1) * fin, x = Math.min(W - fw, Math.max(0, W * i / bays - fw / 2)); this.box(slot, x, y, 0, x + fw, y + H, fd, { col: mull, skip: 'zyY' }); }
    return this;
  }

  // ---- street level ----------------------------------------------------------------------------------
  // Shopfront across the wall: bulkhead, glazing with displays, door, piers, sign band, optional awning. o: y, h, slot, door (0..1 position or -1), sign (0-63), signs [ids], awning '#hex', frame, cell, sig (sign band height)
  storefront(W, o = {}) {
    const { y = 0, h = 4, slot = 'brick', door = .5, sign = this.int(0, 37), awning, frame = '#25282a', pier = .35, cell = this.int(0, 7), sig = .75, bays = Math.max(1, Math.round((W - .7) / 3.2)), signBack = '#33302c', lit } = o;
    const top = y + h, gt = top - sig - .25; if (this.far) { this.quad(slot, [0, y, 0], [W, y, 0], [W, top, 0], [0, top, 0]); this.quad('shop', [pier, y + .3, .03], [W - pier, y + .3, .03], [W - pier, gt, .03], [pier, gt, .03], { uv: [0, .5, 1, 0] }); return this; }
    const D = .3, a = pier, b = W - pier; this.box(slot, 0, y, -D, a, top, 0, { skip: 'zyY' }).box(slot, b, y, -D, W, top, 0, { skip: 'zyY' }).quad(slot, [a, gt, 0], [b, gt, 0], [b, top, 0], [a, top, 0]).quad(slot, [a, gt, -D], [b, gt, -D], [b, gt, 0], [a, gt, 0]);
    const n = bays, bw = (b - a) / n, di = door < 0 ? -1 : Math.min(n - 1, Math.floor(door * n)), F = { col: frame };
    for (let i = 0; i < n; i++) {
      const x0 = a + i * bw, x1 = x0 + bw, c = this.cell('shop', (cell + i * 3) % 8, .02);
      if (i === di) {
        const m = (x0 + x1) / 2, dw = Math.min(.55, bw / 2 - .1), dz = -D - .7; this.quad('shop', [x0, y + .45, -D], [m - dw, y + .45, -D], [m - dw, gt, -D], [x0, gt, -D], { uv: [c[0], c[1], (c[0] + c[2]) / 2, c[3]] }); this.quad('shop', [m + dw, y + .45, -D], [x1, y + .45, -D], [x1, gt, -D], [m + dw, gt, -D], { uv: [(c[0] + c[2]) / 2, c[1], c[2], c[3]] });
        for (const [p, q] of [[x0, m - dw], [m + dw, x1]]) this.box('paint', p, y, -D - .02, q, y + .45, -D + .06, { ...F, skip: 'zy' });
        this.quad('shop', [m - dw, y, -D], [m - dw, y, dz], [m - dw, gt, dz], [m - dw, gt, -D], { uv: c, shade: .8 }); this.quad('shop', [m + dw, y, dz], [m + dw, y, -D], [m + dw, gt, -D], [m + dw, gt, dz], { uv: c, shade: .8 }); this.quad('sidewalk', [m - dw, y + .01, -D], [m + dw, y + .01, -D], [m + dw, y + .01, dz], [m - dw, y + .01, dz]);
        this.door(m, y, dz, dw * 2, 2.3, { glass: true, col: frame }); this.quad('glass_off', [m - dw, y + 2.3, dz], [m + dw, y + 2.3, dz], [m + dw, gt, dz], [m - dw, gt, dz], { uv: this.cell('glass_off', 0) }); this.quad(slot, [m - dw, gt, dz], [m + dw, gt, dz], [m + dw, gt, -D], [m - dw, gt, -D]);
      } else { this.quad('shop', [x0, y + .45, -D], [x1, y + .45, -D], [x1, gt, -D], [x0, gt, -D], { uv: c }); this.box('paint', x0, y, -D - .02, x1, y + .45, -D + .06, { ...F, skip: 'zy' }); this.box('paint', x0, gt - .7, -D, x1, gt - .64, -D + .05, { ...F, skip: 'zxX' }); }
      if (i) this.box('paint', x0 - .06, y, -D, x0 + .06, gt, -D + .12, { ...F, skip: 'zyY' });
    }
    this.box('paint', 0, top, 0, W, top + .14, .18, { col: signBack, skip: 'z' });
    const ids = o.signs || (sign == null ? [] : [sign]), sw = (b - a) / Math.max(1, ids.length); ids.forEach((id, i) => { const L = Math.min(sw - .3, sig * 7.4), m = a + sw * (i + .5); this.signboard(id, m, top - sig / 2 - .06, .02, L, L / 8 > sig - .1 ? sig - .1 : L / 8); });
    if (awning) this.awning(a + .05, b - .05, gt + .12, 1.25, awning); return this;
  }
  signboard(id, x, y, z, L, H = L / 8, o = {}) { if (this.far) return this; this.box('paint', x - L / 2 - .05, y - H / 2 - .05, z, x + L / 2 + .05, y + H / 2 + .05, z + .12, { col: '#2a2826', skip: 'z' }); return this.quad('sign', [x - L / 2, y - H / 2, z + .125], [x + L / 2, y - H / 2, z + .125], [x + L / 2, y + H / 2, z + .125], [x - L / 2, y + H / 2, z + .125], { uv: this.cell('sign', id, .01) }); }
  // Sign hung square to the wall, readable from both directions along the street
  bladeSign(id, x, y, H = 3.2, o = {}) { if (this.far) return this; const w = H / 4.2; this.box('paint', x - .1, y, .25, x + .1, y + H, .25 + w, { col: o.col || '#8c1f22' }); for (const q of [y + .3, y + H - .3]) this.beam('metal', [x, q, 0], [x, q, .3], .06, .06, { col: '#333333' }); const u = this.cell('sign', id, .01); const z0 = .29, z1 = .21 + w; this.quad('sign', [x + .105, y + .1, z1], [x + .105, y + .1, z0], [x + .105, y + H - .1, z0], [x + .105, y + H - .1, z1], { uv: null }); const p = this.prim('sign'), n = p.uv.length; const rot = [[u[0], u[3]], [u[0], u[1]], [u[2], u[1]], [u[2], u[3]]]; rot.forEach((q, i) => { p.uv[n - 8 + i * 2] = q[0]; p.uv[n - 7 + i * 2] = q[1]; }); this.quad('sign', [x - .105, y + .1, z0], [x - .105, y + .1, z1], [x - .105, y + H - .1, z1], [x - .105, y + H - .1, z0], { uv: null }); const m = p.uv.length; rot.forEach((q, i) => { p.uv[m - 8 + i * 2] = q[0]; p.uv[m - 7 + i * 2] = q[1]; }); return this; }
  billboard(id, x, y, z, w, h, o = {}) { this.box('paint', x - w / 2 - .15, y - .15, z - .25, x + w / 2 + .15, y + h + .15, z, { col: '#26282a' }); return this.quad('billboard', [x - w / 2, y, z + .02], [x + w / 2, y, z + .02], [x + w / 2, y + h, z + .02], [x - w / 2, y + h, z + .02], { uv: this.cell('billboard', id, .005) }); }
  awning(x0, x1, y, proj, col) { if (this.far) return this; const h = .8, n = Math.max(2, Math.round((x1 - x0) / .5)); for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, c = { col: i % 2 ? col : '#ece7da' }; this.quad('paint', [a, y - h * .55, proj], [b, y - h * .55, proj], [b, y + h * .45, .02], [a, y + h * .45, .02], c); this.quad('paint', [a, y - h * .8, proj], [b, y - h * .8, proj], [b, y - h * .55, proj], [a, y - h * .55, proj], c); this.quad('paint', [b, y - h * .56, proj], [a, y - h * .56, proj], [a, y + h * .44, .02], [b, y + h * .44, .02], { ...c, shade: .5 }); } for (const [x, s] of [[x0, 1], [x1, -1]]) { const t = [[x, y - h * .55, .02], [x, y - h * .55, proj], [x, y + h * .45, .02]]; if (s < 0) t.reverse(); this.tri('paint', ...t, { col }); } return this; }
  door(x, y, z, w = 1, h = 2.2, { col = '#3b2b20', glass = false, panels = true } = {}) { if (this.far) return this; this.box('paint', x - w / 2, y, z, x + w / 2, y + h, z + .06, { col, skip: 'zy' }); if (glass) this.quad('glass_off', [x - w * .36, y + .25, z + .07], [x + w * .36, y + .25, z + .07], [x + w * .36, y + h - .15, z + .07], [x - w * .36, y + h - .15, z + .07], { uv: this.cell('glass_off', 3) }); else if (panels) for (const [a, b] of [[.12, .44], [.52, .92]]) for (const s of [-1, 1]) this.box('paint', x + s * w * .22 - w * .15, y + h * a, z + .06, x + s * w * .22 + w * .15, y + h * b, z + .085, { col, shade: 1.15, skip: 'z' }); this.box('metal', x + w * .36, y + h * .45, z + .06, x + w * .41, y + h * .5, z + .13, { col: '#c9a54e' }); return this; }
  // Doorway cut in a wall frame: surround, recessed door, transom, optional canopy. o: w, h, slot, style 'simple' 'surround' 'arch' 'canopy' 'portico'
  doorway(x, y, o = {}) {
    if (this.far) return this; const { w = 1.3, h = 2.9, trim = 'stone', style = 'surround', col = '#2d3a30', glass = false, canopy = '#1f4a34' } = o; this.box(trim, x - w / 2 - .22, y, 0, x - w / 2, y + h, .12, { skip: 'zy' }).box(trim, x + w / 2, y, 0, x + w / 2 + .22, y + h, .12, { skip: 'zy' }).box(trim, x - w / 2 - .22, y + h, 0, x + w / 2 + .22, y + h + .28, .14, { skip: 'z' }); this.door(x, y, .015, w, 2.25, { col, glass }); this.quad('glass_res', [x - w / 2, y + 2.25, .03], [x + w / 2, y + 2.25, .03], [x + w / 2, y + h, .03], [x - w / 2, y + h, .03], { uv: this.cell('glass_res', 5) });
    if (style === 'surround') this.box(trim, x - w / 2 - .4, y + h + .28, 0, x + w / 2 + .4, y + h + .44, .4, { skip: 'z' }); if (style === 'arch') this.archTop(trim, x - w / 2, y + h, w, .2, trim);
    if (style === 'canopy') { const L = 3.2, cw = w + 1.2; this.box('paint', x - cw / 2, y + 2.75, 0, x + cw / 2, y + 3.05, L, { col: canopy, skip: 'z' }); for (const s of [-1, 1]) this.cyl('chrome', x + s * (cw / 2 - .1), y, L - .15, .04, y + 2.75, .04, 6, { col: '#c8a860' }); }
    if (style === 'portico') { for (const s of [-1, 1]) this.column(x + s * (w / 2 + .5), y, 1.1, .18, h + .1, trim); this.box(trim, x - w / 2 - .85, y + h + .1, 0, x + w / 2 + .85, y + h + .5, 1.4, { skip: 'z' }); } return this;
  }
  column(x, y, z, r, h, slot = 'smooth', { order = 'doric', seg = 12 } = {}) { this.box(slot, x - r * 1.45, y, z - r * 1.45, x + r * 1.45, y + r * .5, z + r * 1.45); this.cyl(slot, x, y + r * .5, z, r, y + h - r * 1.2, r * .84, seg, { open: true }); if (!this.far) this.cyl(slot, x, y + h - r * 1.2, z, r * .9, y + h - r * .5, r * (order === 'corinthian' ? 1.5 : 1.25), seg); this.box(slot, x - r * 1.4, y + h - r * .5, z - r * 1.4, x + r * 1.4, y + h, z + r * 1.4); return this; }
  // Brownstone stoop up to a raised first floor: steps, cheek walls, iron rails, door at the top
  stoop(x, rise, o = {}) {
    const { w = 1.7, slot = 'stone', rail = '#1d1d1e' } = o, n = Math.max(3, Math.round(rise / .18)), run = .28, L = n * run; if (this.far) { return this.quad(slot, [x - w / 2, 0, L], [x + w / 2, 0, L], [x + w / 2, rise, .4], [x - w / 2, rise, .4]).box(slot, x - w / 2 - .2, 0, 0, x + w / 2 + .2, rise * .5, L * .6, { skip: 'zy' }); }
    const pz = .9; this.quad(slot, [x - w / 2, rise, pz], [x + w / 2, rise, pz], [x + w / 2, rise, 0], [x - w / 2, rise, 0]); for (let i = 0; i < n; i++) { const y1 = rise * (n - i) / n, y0 = rise * (n - i - 1) / n, z = pz + i * run; this.quad(slot, [x - w / 2, y0, z], [x + w / 2, y0, z], [x + w / 2, y1, z], [x - w / 2, y1, z], { shade: .8 }); if (i < n - 1) this.quad(slot, [x - w / 2, y0, z + run], [x + w / 2, y0, z + run], [x + w / 2, y0, z], [x - w / 2, y0, z]); }
    const E = pz + (n - 1) * run; for (const s of [-1, 1]) { const a = x + s * w / 2, b = a + s * .22, [l, r] = s < 0 ? [b, a] : [a, b]; const side = (q, f) => { const pts = [[q, 0, 0], [q, 0, E], [q, .12, E], [q, rise + .12, pz], [q, rise + .12, 0]]; if (f) pts.reverse(); this.quad(slot, pts[0], pts[1], pts[2], pts[3]).tri(slot, pts[0], pts[3], pts[4]); }; side(l, true); side(r, false); this.quad(slot, [l, 0, E], [r, 0, E], [r, .12, E], [l, .12, E]).quad(slot, [l, .12, E], [r, .12, E], [r, rise + .12, pz], [l, rise + .12, pz]).quad(slot, [l, rise + .12, pz], [r, rise + .12, pz], [r, rise + .12, 0], [l, rise + .12, 0]); const c = (l + r) / 2, R = { col: rail }; this.beam('metal', [c, 1, E - .05], [c, rise + 1, pz], .05, .05, R).beam('metal', [c, rise + 1, pz], [c, rise + 1, .05], .05, .05, R); this.box('metal', c - .06, 0, E - .12, c + .06, 1.15, E, R); const k = Math.round(E / .32); for (let i = 1; i < k; i++) { const z = E - (E - .1) * i / k, t = Math.max(0, Math.min(1, (E - z) / (E - pz))), yy = .12 + rise * t; this.box('metal', c - .014, yy, z - .014, c + .014, yy + .88, z + .014, { ...R, skip: 'yYz' }); } } return this;
  }
  // ---- trim --------------------------------------------------------------------------------------------
  belt(W, y, h = .3, p = .1, slot = 'stone', o = {}) { const e = o.ends ?? p; return this.box(slot, -e, y, 0, W + e, y + h, p, { skip: 'z', ...o }); }
  // Cornice along the wall top. style: 'simple' 'bracket' 'modillion' 'deco' 'heavy'. ends: overhang past the corners (use proj on free-standing corners, 0 on party walls)
  cornice(W, y, o = {}) {
    const { style = 'bracket', h = .9, proj = .6, slot = 'paint', col = '#4a3a30', ends = proj, col2 = col } = o, c = { col }, b = (y0, y1, p) => this.box(slot, -ends * p / proj, y0, 0, W + ends * p / proj, y1, p, { ...c, skip: 'z' }); if (this.far) return b(y, y + h, proj * .7);
    if (style === 'simple') { b(y, y + h * .35, proj * .35); b(y + h * .35, y + h * .7, proj * .65); b(y + h * .7, y + h, proj); }
    if (style === 'deco') { b(y, y + h * .6, proj * .3); b(y + h * .6, y + h, proj * .6); const n = Math.round(W / 1.2); for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; this.box(slot, x - .22, y - h * .4, 0, x + .22, y + h * 1.35, proj * .8, { col: col2, skip: 'z' }); } }
    if (['bracket', 'modillion', 'heavy'].includes(style)) { b(y, y + h * .16, proj * .2); this.quad(slot, [0, y + h * .16, .05], [W, y + h * .16, .05], [W, y + h * .66, .05], [0, y + h * .66, .05], c); b(y + h * .66, y + h * .82, proj * .85); b(y + h * .82, y + h, proj); const n = Math.max(2, Math.round(W / (style === 'modillion' ? .6 : style === 'heavy' ? 2 : 1.3))), bw = style === 'modillion' ? .16 : .2; for (let i = 0; i <= n; i++) { const x = Math.min(W - bw, Math.max(0, W * i / n - bw / 2)), y1 = y + h * .66, y0 = y + h * (style === 'modillion' ? .42 : .05), P = proj * .75, q = { col: col2 }; this.quad(slot, [x, y0, .06], [x + bw, y0, .06], [x + bw, y1, P], [x, y1, P], q).tri(slot, [x, y0, .06], [x, y1, P], [x, y1, .05], q).tri(slot, [x + bw, y0, .06], [x + bw, y1, .05], [x + bw, y1, P], q); } }
    return this;
  }
  // Iron fire escape in a wall frame, centred on x: platforms, rails, stairs, drop ladder
  fireEscape(x, y0, floors, fh, w = 3.4, col = '#262524') {
    if (this.far) return this; const D = 1.05, c = { col }, B = (a, b, t = .035) => this.beam('metal', a, b, t, t, c), l = x - w / 2, r = x + w / 2;
    for (let f = 0; f < floors; f++) { const y = y0 + f * fh; this.box('metal', l, y - .05, .02, r, y, D, { ...c, skip: 'z' }); for (const h of [.5, 1]) { B([l, y + h, D], [r, y + h, D]); B([l, y + h, 0], [l, y + h, D]); B([r, y + h, 0], [r, y + h, D]); } const n = Math.round(w / .45); for (let i = 0; i <= n; i++) { const q = l + w * i / n; this.quad('metal', [q - .014, y, D], [q + .014, y, D], [q + .014, y + 1, D], [q - .014, y + 1, D], c); } for (const q of [l + .1, r - .1]) B([q, y - .7, .02], [q, y - .04, D - .1], .05);
      if (f < floors - 1) { const s = f % 2 ? 1 : -1, xa = x + s * w * .36, xb = x - s * w * .22, za = .34, zb = .78; for (const z of [za, zb]) B([xa, y, z], [xb, y + fh, z], .07); for (let i = 1; i < 9; i++) { const t = i / 9, sx = xa + (xb - xa) * t, sy = y + fh * t; this.quad('metal', [sx - .1, sy, zb], [sx + .1, sy, zb], [sx + .1, sy, za], [sx - .1, sy, za], c); } } }
    for (const z of [.4, .75]) B([r - .5, y0 - 1.9, z], [r - .5, y0 + .9, z], .04); for (let i = 0; i < 7; i++) B([r - .5, y0 - 1.8 + i * .36, .4], [r - .5, y0 - 1.8 + i * .36, .75], .03); return this;
  }
  balcony(x, y, w = 2.6, d = 1.3, { style = 'glass', col = '#d8d8d6', rail = '#33363a' } = {}) { this.box('paint', x - w / 2, y - .18, 0, x + w / 2, y, d, { col, skip: 'z' }); if (this.far) return this; const l = x - w / 2, r = x + w / 2, R = { col: rail }; if (style === 'solid') { this.box('paint', l, y, d - .1, r, y + 1, d, { col }); this.box('paint', l, y, 0, l + .1, y + 1, d - .1, { col, skip: 'zZy' }); this.box('paint', r - .1, y, 0, r, y + 1, d - .1, { col, skip: 'zZy' }); return this; } this.box('metal', l, y + 1, d - .05, r, y + 1.06, d, R); for (const q of [l, r - .05]) this.box('metal', q, y + 1, 0, q + .05, y + 1.06, d, R); if (style === 'glass') { const u = [.02, .24, .24, .02]; this.quad('glass_off', [l, y, d - .02], [r, y, d - .02], [r, y + 1, d - .02], [l, y + 1, d - .02], { uv: u }).quad('glass_off', [l, y, 0], [l, y, d], [l, y + 1, d], [l, y + 1, 0], { uv: u }).quad('glass_off', [r, y, d], [r, y, 0], [r, y + 1, 0], [r, y + 1, d], { uv: u }); } else { const n = Math.round(w / .22); for (let i = 0; i <= n; i++) { const q = l + w * i / n; this.quad('metal', [q - .012, y, d - .03], [q + .012, y, d - .03], [q + .012, y + 1, d - .03], [q - .012, y + 1, d - .03], R); } } return this; }
  acUnit(x, y, z = .05) { if (this.far) return this; this.box('paint', x - .33, y, z - .2, x + .33, y + .42, z + .4, { col: '#c9c6bb', skip: 'z' }); return this.quad('paint', [x - .26, y + .07, z + .41], [x + .26, y + .07, z + .41], [x + .26, y + .35, z + .41], [x - .26, y + .35, z + .41], { col: '#6d6c68' }); }
  // ---- roofs --------------------------------------------------------------------------------------------
  // Flat roof with a parapet for a box footprint. y = roof level; parapet rises h above it
  flatRoof({ x = 0, z = 0, w, d, y, h = 1, t = .3, slot = 'brick', cap = 'stone', roof = 'tar' }) {
    const a = x - w / 2, b = x + w / 2, f = z, g = z - d; this.quad(roof, [a, y, f], [b, y, f], [b, y, g], [a, y, g]); if (!h) return this; const O = y + h;
    this.sides({ x, z, w, d }, (W) => { this.quad(slot, [0, y, 0], [W, y, 0], [W, O, 0], [0, O, 0]); if (!this.far) { this.quad(slot, [W - t, y, -t], [t, y, -t], [t, O, -t], [W - t, O, -t], { shade: .8 }); this.box(cap, -.05, O, -t - .05, W + .05, O + .1, .06); } }); return this;
  }
  gable({ x = 0, z = 0, w, d, y, rise, over = .4, slot = 'shingle', wall = 'siding', axis = 'x', trim = '#efeae0' }) { // ridge along axis 'x' (parallel to the street) or 'z'
    const go = (W, D) => { const e = y - over * rise / (D / 2), a = -W / 2 - over, b = W / 2 + over, zf = over, zb = -D - over, m = -D / 2; this.quad(slot, [a, e, zf], [b, e, zf], [b, y + rise, m], [a, y + rise, m]).quad(slot, [b, e, zb], [a, e, zb], [a, y + rise, m], [b, y + rise, m]); this.tri(wall, [W / 2, y, 0], [W / 2, y, -D], [W / 2, y + rise, m]).tri(wall, [-W / 2, y, -D], [-W / 2, y, 0], [-W / 2, y + rise, m]); if (this.far) return; const T = .18, c = { col: trim }; this.quad('paint', [a, e - T, zf], [b, e - T, zf], [b, e, zf], [a, e, zf], c).quad('paint', [b, e - T, zb], [a, e - T, zb], [a, e, zb], [b, e, zb], c); for (const s of [1, -1]) { const q = s > 0 ? b : a, P = [[q, e - T, zf], [q, e - T, zb], [q, e, zb], [q, e, zf]], r = y + rise; const f = [[q, e - T, zf], [q, r - T, m], [q, r, m], [q, e, zf]], k = [[q, r - T, m], [q, e - T, zb], [q, e, zb], [q, r, m]]; if (s < 0) { f.reverse(); k.reverse(); } this.quad('paint', ...f, c).quad('paint', ...k, c); } this.quad('paint', [a, e - T, zf], [a, y + rise - T, m], [b, y + rise - T, m], [b, e - T, zf], { col: trim, shade: .6 }).quad('paint', [b, e - T, zb], [b, y + rise - T, m], [a, y + rise - T, m], [a, e - T, zb], { col: trim, shade: .6 }); };
    if (axis === 'x') this.at(x, 0, z, 0, () => go(w, d)); else this.at(x - w / 2, 0, z - d / 2, -Math.PI / 2, () => go(d, w)); return this;
  }
  hip({ x = 0, z = 0, w, d, y, rise, over = .4, slot = 'shingle' }) { const a = x - w / 2 - over, b = x + w / 2 + over, f = z + over, g = z - d - over, W = b - a, D = f - g, k = Math.min(W, D) / 2, Y = y + rise; const r0 = W > D ? [a + k, Y, (f + g) / 2] : [(a + b) / 2, Y, f - k], r1 = W > D ? [b - k, Y, (f + g) / 2] : [(a + b) / 2, Y, g + k]; if (W > D) this.quad(slot, [a, y, f], [b, y, f], r1, r0).quad(slot, [b, y, g], [a, y, g], r0, r1).tri(slot, [b, y, f], [b, y, g], r1).tri(slot, [a, y, g], [a, y, f], r0); else this.tri(slot, [a, y, f], [b, y, f], r0).tri(slot, [b, y, g], [a, y, g], r1).quad(slot, [b, y, f], [b, y, g], r1, r0).quad(slot, [a, y, g], [a, y, f], r0, r1); this.quad('paint', [a, y, g], [b, y, g], [b, y, f], [a, y, f], { col: '#e8e3d8' }); return this; }
  // Steep mansard with dormers all round; returns the flat top's inset
  mansard({ x = 0, z = 0, w, d, y, h = 3, inset = 1, slot = 'slate', trim = 'stone', dormers = 3, sides = ['front', 'back'] }) { const a = x - w / 2, b = x + w / 2, f = z, g = z - d, i = inset, Y = y + h; this.quad(slot, [a, y, f], [b, y, f], [b - i, Y, f - i], [a + i, Y, f - i]).quad(slot, [b, y, g], [a, y, g], [a + i, Y, g + i], [b - i, Y, g + i]).quad(slot, [b, y, f], [b, y, g], [b - i, Y, g + i], [b - i, Y, f - i]).quad(slot, [a, y, g], [a, y, f], [a + i, Y, f - i], [a + i, Y, g + i]).quad('tar', [a + i, Y, f - i], [b - i, Y, f - i], [b - i, Y, g + i], [a + i, Y, g + i]); if (!this.far) this.sides({ x, z, w, d, only: sides }, (W, s) => { const n = s === 'front' || s === 'back' ? dormers : Math.max(1, Math.round(dormers * d / w)); for (let q = 0; q < n; q++) { const m = W * (q + .5) / n, u = .55; this.box(slot, m - u - .14, y + .5, -i, m + u + .14, y + 2.2, -.1, { skip: 'zZ' }); this.quad('glass_res', [m - u, y + .55, -.12], [m + u, y + .55, -.12], [m + u, y + 2.1, -.12], [m - u, y + 2.1, -.12], { uv: this.cell('glass_res', this.int(0, 15)) }); for (const e of [-1, 1]) this.box(trim, m + e * (u + .07) - .09, y + .45, -.25, m + e * (u + .07) + .09, y + 2.2, -.05); this.box(trim, m - u - .25, y + 2.2, -i, m + u + .25, y + 2.36, .06); this.tri(trim, [m - u - .25, y + 2.36, .04], [m + u + .25, y + 2.36, .04], [m, y + 2.8, .04]); this.quad(slot, [m + u + .25, y + 2.36, .04], [m + u + .25, y + 2.36, -i], [m, y + 2.8, -i], [m, y + 2.8, .04]).quad(slot, [m - u - .25, y + 2.36, -i], [m - u - .25, y + 2.36, .04], [m, y + 2.8, .04], [m, y + 2.8, -i]); } }); return this; }
  // Rooftop furniture (building frame, y = roof level)
  waterTank(x, y, z, r = 1.7, h = 3.4, legs = 2.4) { const c = { col: '#4b4a48' }; if (!this.far) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.beam('metal', [x + a * r * .7, y, z + b * r * .7], [x + a * r * .62, y + legs, z + b * r * .62], .16, .16, c); for (const s of [-1, 1]) { this.beam('metal', [x - r * .7, y + .2, z + s * r * .68], [x + r * .62, y + legs, z + s * r * .62], .07, .07, c); this.beam('metal', [x + s * r * .68, y + .2, z - r * .7], [x + s * r * .62, y + legs, z + r * .62], .07, .07, c); } } this.box('metal', x - r * .8, y + legs - .1, z - r * .8, x + r * .8, y + legs + .08, z + r * .8, c); this.cyl('wood', x, y + legs + .08, z, r, y + legs + h, r * .97, 14, { col: '#c9ab8c', open: true }); if (!this.far) for (const q of [.15, .4, .65, .9]) this.cyl('metal', x, y + legs + h * q, z, r * 1.015, y + legs + h * q + .06, r * 1.015, 14, { ...c, open: true }); this.cyl('shingle', x, y + legs + h, z, r * 1.12, y + legs + h + r * .75, .05, 14); return this; }
  bulkhead(x, y, z, w = 3, d = 3.6, h = 2.7, slot = 'brick') { this.box(slot, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, { skip: 'yY' }); this.box('stone', x - w / 2 - .08, y + h, z - d / 2 - .08, x + w / 2 + .08, y + h + .14, z + d / 2 + .08); if (!this.far) this.at(x, y, z + d / 2, 0, () => this.door(0, 0, .01, .95, 2.1, { col: '#5b5f5a', panels: false })); return this; }
  hvac(x, y, z, s = 1, ry = 0) { this.at(x, y, z, ry, () => { const w = 1.3 * s, d = .9 * s, h = 1.3 * s; this.box('paint', -w, .15, -d, w, h, d, { col: '#aeb2b0' }); if (this.far) return; for (const q of [-.5, .5]) { this.cyl('metal', q * w, h, 0, d * .52, h + .14, d * .52, 10, { col: '#55595a' }); } this.quad('paint', [-w * .9, .35, d + .01], [w * .9, .35, d + .01], [w * .9, h * .85, d + .01], [-w * .9, h * .85, d + .01], { col: '#62676a' }); this.box('paint', -w * .9, 0, -d * .8, w * .9, .15, d * .8, { col: '#4a4a48' }); }); return this; }
  vent(x, y, z, h = .9, r = .14) { if (this.far) return this; this.cyl('metal', x, y, z, r, y + h, r, 7, { col: '#8c9092' }); this.cyl('metal', x, y + h, z, r * 1.7, y + h + .16, r * .6, 7, { col: '#8c9092' }); return this; }
  chimney(x, y, z, h = 2, w = .7, d = .7, slot = 'brick') { this.box(slot, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, { skip: 'yY' }); this.box('stone', x - w / 2 - .06, y + h, z - d / 2 - .06, x + w / 2 + .06, y + h + .12, z + d / 2 + .06); if (!this.far) this.cyl('paint', x, y + h + .1, z, .13, y + h + .5, .1, 7, { col: '#a4583f' }); return this; }
  antenna(x, y, z, h = 14, r = .18, col = '#b9bcbf') { this.cyl('metal', x, y, z, r, y + h * .55, r * .7, 7, { col }); this.cyl('metal', x, y + h * .55, z, r * .5, y + h, r * .15, 6, { col }); if (!this.far) this.cyl('glow', x, y + h, z, .14, y + h + .3, .14, 6, { col: '#ff3b30' }); return this; }
  // Scatter believable clutter over a free roof rectangle: tank, bulkhead, AC, vents. want: subset of ['tank','bulkhead','hvac','vents','skylight']
  clutter({ x = 0, z = 0, w, d, y, want = ['bulkhead', 'hvac', 'vents'], slot = 'brick', scale = 1 }) { const X = (t) => x - w / 2 + w * t, Z = (t) => z - d * t; if (want.includes('bulkhead')) this.bulkhead(X(.3), y, Z(.62), 2.8, 3.4, 2.6, slot); if (want.includes('tank')) this.waterTank(X(this.range(.62, .74)), y, Z(this.range(.6, .72)), Math.min(1.7, w * .16)); if (want.includes('hvac')) for (let i = 0, n = this.int(1, 3); i < n; i++) this.hvac(X(this.range(.18, .82)), y, Z(.16 + i * .1), .8 * scale, this.pick([0, Math.PI / 2])); if (want.includes('vents')) for (let i = 0; i < 4; i++) this.vent(X(this.range(.12, .88)), y, Z(this.range(.12, .9)), this.range(.5, 1.2)); if (want.includes('skylight') && !this.far) { const a = X(.62), b = Z(.32); this.box('paint', a - .9, y, b - .7, a + .9, y + .35, b + .7, { col: '#d9d9d5', skip: 'yY' }); this.quad('glass_off', [a - .9, y + .36, b + .7], [a + .9, y + .36, b + .7], [a + .9, y + .55, b - .7], [a - .9, y + .55, b - .7], { uv: [.27, .24, .48, .02] }); } return this; }

  // ---- result ----------------------------------------------------------------------------------------------
  result() { const out = []; let tris = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [slot, p] of this.prims) { if (!p.idx.length) continue; tris += p.idx.length / 3; for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.pos[i + k]); hi[k] = Math.max(hi[k], p.pos[i + k]); } out.push({ slot, ...p }); } return { prims: out, tris, min: lo, max: hi }; }
  // Tint for a slot: far_x#slot takes the slot it stands for, 'brick#2' falls back to 'brick'
  static tintOf(slot, tint) { const i = slot.indexOf('#'); if (slot.startsWith('far_') && i > 0) return Kit.tintOf(slot.slice(i + 1), tint); const b = base(slot); return tint[slot] || tint[b] || TINT[b] || '#ffffff'; }
}
