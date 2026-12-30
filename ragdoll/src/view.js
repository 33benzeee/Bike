// Drawing only. Every mesh copies the position and rotation MuJoCo computed for its body;
// nothing here can move anything. (Frames that land between two physics steps are drawn
// between those two steps, so 60 or 120 fps screens stay smooth.)
import * as THREE from 'three';
import { quat } from './level.js';
import { drawHat, Googly } from './wardrobe.js';
import { BODIES } from './bodies.js';
import { solid, velvet, around } from './shapes.js';
import { cover, bare, tint, eyes, facets } from './skin.js';

const C = {
  skin: 0xd3b0a3, floor: 0xb3a2cf, floorLine: 0x9484b3, tile: 0xb4a9cc, tileLine: 0x9a8fb8, coral: 0xe8727a, coralLight: 0xf5aaa5, mint: 0xa7d6c2,
  white: 0xf7f8fa, grey: 0xc3c9d2, dark: 0x30343c, yellow: 0xffc531, orange: 0xff6a2b, blue: 0x3f7be0, glass: 0x9ec4dc, ice: 0xcfe6f5, stripe: 0xffffff, road: 0x595f69,
  crate: 0xf0a32f, crateLight: 0xf7bd5a, crateDark: 0xd9772c, ball: 0xf6ead9, ballDark: 0x5b4a86, ballLight: 0x7fb5dd, metal: 0x8d84a6, ringIn: 0xdb5f6b,
};

/** box with cut edges, texture coordinates in metres */
function chamferBox(hx, hy, hz, c = 0.02) {
  c = Math.min(c, hx * 0.4, hy * 0.4, hz * 0.4); const pos = [], uv = [], h = [hx, hy, hz];
  const face = (pts, n) => {                                     // convex polygon as a fan, facing n
    const [a, b, d] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const s = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    if (s < 0) pts = pts.slice().reverse();
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(n[i]) > Math.abs(n[m]) + 1e-6 ? i : m), 0), i = (k + 1) % 3, j = (k + 2) % 3, U = k === 1 ? j : i, V = k === 1 ? i : j;
    for (let t = 1; t + 1 < pts.length; t++) for (const p of [pts[0], pts[t], pts[t + 1]]) { pos.push(...p); uv.push(p[U] + h[U], p[V] + h[V]); }
  };
  const S = [-1, 1];
  for (let k = 0; k < 3; k++) for (const s of S) {
    const i = (k + 1) % 3, j = (k + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = []; p[k] = s * h[k]; p[i] = a * (h[i] - c); p[j] = b * (h[j] - c); return p; });
    const n = [0, 0, 0]; n[k] = s; face(q, n);
  }
  for (let k = 0; k < 3; k++) for (const a of S) for (const b of S) {
    const i = (k + 1) % 3, j = (k + 2) % 3, P = (t, w) => { const p = []; p[k] = t * (h[k] - c); p[i] = a * (h[i] - (w ? c : 0)); p[j] = b * (h[j] - (w ? 0 : c)); return p; };
    const n = [0, 0, 0]; n[i] = a; n[j] = b; face([P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)], n);
  }
  for (const a of S) for (const b of S) for (const d of S) face([[a * hx, b * (hy - c), d * (hz - c)], [a * (hx - c), b * hy, d * (hz - c)], [a * (hx - c), b * (hy - c), d * hz]], [a, b, d]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

/** hexahedron from a bottom and a top rectangle: [x0, x1, y0, y1, z] or per-corner z */
function hexa(b, t) {
  const P = [[b[0], b[2], b[4]], [b[1], b[2], b[5] ?? b[4]], [b[1], b[3], b[5] ?? b[4]], [b[0], b[3], b[4]], [t[0], t[2], t[4]], [t[1], t[2], t[5] ?? t[4]], [t[1], t[3], t[5] ?? t[4]], [t[0], t[3], t[4]]];
  const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], pos = [];
  for (const [a, c, d, e] of F) for (const i of [a, c, d, a, d, e]) pos.push(...P[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
/** many blocks drawn in one go: a phone pays for every separate thing it has to draw, hardly for the triangles. bone: the number of the block a vertex moves with */
function weld(parts, bones = false) {
  const size = (geo) => geo.attributes.position.count, all = parts.reduce((n, p) => n + size(p.geo), 0), g = new THREE.BufferGeometry(), order = [];
  for (const k of parts.every((p) => p.geo.attributes.uv) ? ['position', 'normal', 'uv'] : ['position', 'normal']) {
    const q = k === 'uv' ? 2 : 3, out = new Float32Array(q * all); let at = 0; for (const { geo, mat } of parts) { const a = mat ? geo.clone().applyMatrix4(mat) : geo; out.set(a.attributes[k].array, at); at += q * size(geo); } g.setAttribute(k, new THREE.BufferAttribute(out, q));
  }
  let v = 0; for (const { geo } of parts) { const n = size(geo); if (geo.index) for (const i of geo.index.array) order.push(v + i); else for (let i = 0; i < n; i++) order.push(v + i); v += n; } g.setIndex(order);
  if (bones) { const own = new Uint16Array(4 * all), w = new Float32Array(4 * all); v = 0; parts.forEach(({ geo }, b) => { for (let c = size(geo); c-- > 0; v++) { own[4 * v] = b; w[4 * v] = 1; } }); g.setAttribute('skinIndex', new THREE.BufferAttribute(own, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); }
  return g;
}
const HIDDEN = 1;                                              // layer of what is there to be aimed at and to say where things are, but is drawn as part of something bigger
const taper = (bx, by, tx, ty, z0, z1, ox = 0, oy = 0) => hexa([ox - bx, ox + bx, oy - by, oy + by, z0], [ox - tx, ox + tx, oy - ty, oy + ty, z1]);

function tileTexture(base, line, n = 2, px = 512) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), col = new THREE.Color(base), s = px / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = 1 + (((i * 7 + j * 13) % 5) - 2) * 0.012; g.fillStyle = '#' + col.clone().multiplyScalar(k).getHexString(); g.fillRect(i * s, j * s, s, s); }
  g.strokeStyle = '#' + new THREE.Color(line).getHexString(); g.lineWidth = px / 150;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, px); g.moveTo(0, i * s); g.lineTo(px, i * s); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.font = '700 84px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(90,40,10,.62)'; g.fillText(text, 128, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

// which muscles move which part, for showing how hard they work
const MOVES = { pelvis: [3, 4, 5, 9, 10, 11], thigh_L: [3, 4, 5], shin_L: [6], foot_L: [7, 8], thigh_R: [9, 10, 11], shin_R: [12], foot_R: [13, 14], belly: [0, 1], chest: [2], head: [23, 24], uparm_L: [15, 16, 17], forearm_L: [18], hand_L: [], uparm_R: [19, 20, 21], forearm_R: [22], hand_R: [] };
const HOT = new THREE.Color(0xff4a1c), WHITE = new THREE.Color(0xffffff);
/** rough blocks round the colliders of a body: never drawn, only there for the mouse */
function blocks(m, b) { const g = m.body_geomadr[b], [x, y, z, a, c, h] = m.geom_aabb.subarray(6 * g, 6 * g + 6), Q = m.geom_quat.subarray(4 * g, 4 * g + 4), box = new THREE.BoxGeometry(2 * a, 2 * c, 2 * h).translate(x, y, z); return box.applyQuaternion(new THREE.Quaternion(Q[1], Q[2], Q[3], Q[0])).translate(...m.geom_pos.subarray(3 * g, 3 * g + 3)); }

export class View {
  constructor(canvas, sim, { low = false } = {}) {
    this.low = low;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    const s = this.scene = new THREE.Scene(); s.fog = new THREE.Fog(0xd9c3da, 26, 95);
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xe6e4ff, 0xe0b6cc, 2.35); s.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffe3c6, 2.9); sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    const k = sun.shadow.camera; k.left = k.bottom = -9; k.right = k.top = 9; k.near = 1; k.far = 60; s.add(sun, sun.target);
    this.sky(); this.mats(); this.ray = new THREE.Raycaster(); this.ray.layers.enable(HIDDEN); this.load(sim);
  }

  /** draw another world */
  load(sim) {
    const seen = this.x?.visible; this.sim = sim; if (this.w) { this.scene.remove(this.w); this.w.traverse((o) => { o.geometry?.dispose(); o.skeleton?.dispose(); }); }
    this.w = new THREE.Group(); this.w.rotation.x = -Math.PI / 2; this.scene.add(this.w);          // physics is z-up, three.js is y-up
    this.fine = 0.001 * Math.min(3, Math.max(1, sim.dummies.length / 2)); this.theme(sim.level.theme || 'park');      // how far a round thing may be off (m): the more people, the further away the camera
    this.level(); this.people(); this.overlay(); if (this.wobbly) this.setGoogly(true);
    this.prev = new Float64Array(7 * sim.m.nbody); this.cur = new Float64Array(7 * sim.m.nbody); this.snap(); this.snap(); if (seen) this.showSenses(true);
  }

  theme(name) {
    const studio = this.studio = name === 'studio'; this.skyMesh.visible = !studio; this.scene.background = studio ? new THREE.Color(0xeceef1) : null;
    this.scene.fog.color.setHex(studio ? 0xeceef1 : 0xd9c3da); this.scene.fog.near = studio ? 14 : 26; this.scene.fog.far = studio ? 42 : 95;
    this.hemi.color.setHex(studio ? 0xffffff : 0xe6e4ff); this.hemi.groundColor.setHex(studio ? 0xd9dee6 : 0xe0b6cc); this.hemi.intensity = studio ? 2.5 : 2.35;
    this.sun.color.setHex(studio ? 0xffffff : 0xffe3c6); this.sun.intensity = studio ? 2.2 : 2.9;
  }

  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fb(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
          vec3 c=mix(vec3(.90,.79,.84), vec3(.70,.70,.88), smoothstep(0.,.22,y)); c=mix(c, vec3(.36,.52,.80), smoothstep(.12,.7,y));
          vec2 p=v.xz/(y+.22)*1.15; float k=smoothstep(.52,.80,fb(p*1.1+3.)) * smoothstep(.02,.2,y);
          c=mix(c, mix(vec3(.97,.86,.84), vec3(1.), smoothstep(.1,.6,y)), k*.75); gl_FragColor=vec4(pow(c,vec3(2.2)),1.); 
          #include <colorspace_fragment>
        }` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m); sky.renderOrder = -1; this.scene.add(sky); this.skyMesh = sky;
  }

  mats() {
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
    const tile = tileTexture(C.tile, C.tileLine, 2);  this.mat = {};
    for (const k of Object.keys(C)) this.mat[k] = M(C[k]);
    this.mat.tile = M(0xffffff, { map: tile }); this.mat.crate.roughness = this.mat.crateLight.roughness = this.mat.crateDark.roughness = 0.6;
    this.mat.skin = M(C.skin, { flatShading: true, roughness: 0.78 }); this.tex = tile;
    const fl = tileTexture(C.floor, C.floorLine, 2, 1024); fl.repeat.set(100, 100); this.mat.floor = M(0xffffff, { map: fl, roughness: 0.7 });
    const wh = tileTexture(0xf1f2f4, 0xd3d7de, 2, 1024); wh.repeat.set(200, 200); this.mat.white = M(0xffffff, { map: wh, roughness: 0.75 }); const ic = tileTexture(0xcfe6f5, 0xb4d6ec, 2, 1024); ic.repeat.set(100, 100); this.mat.iceFloor = M(0xffffff, { map: ic, roughness: 0.12, metalness: 0.05 });
  }

  add(mesh, cast = true) { mesh.castShadow = cast; mesh.receiveShadow = true; this.w.add(mesh); return mesh; }

  level() {
    const L = this.sim.level; this.bodies = []; this.solid = []; this.walls = []; this.plate = null;
    const floor = this.add(new THREE.Mesh(new THREE.PlaneGeometry(400, 400, 50, 50), L.slick ? this.mat.iceFloor : this.studio ? this.mat.white : this.mat.floor), false); this.floor = floor;
    for (const b of L.fixed) {
      const [w, x, y, z] = quat(b), g = new THREE.Group(); g.position.set(...b.p); g.quaternion.set(x, y, z, w); this.w.add(g);
      const put = (mat, s, p = [0, 0, 0], c = 0.02) => { const m = new THREE.Mesh(chamferBox(...s, c), this.mat[mat]); m.position.set(...p); m.castShadow = m.receiveShadow = true; g.add(m); this.solid.push(m); if ((!this.studio || s[2] > 0.3) && Math.max(s[0], s[1]) > 0.12) this.walls.push(m); };      // a post, or in the lab a kerb or a beam, does not push the camera into his neck
      if (b.cap) {                                             // tiled wall, coral lip, mint floor
        const [a, c, h] = b.s; put('tile', [a, c, h - 0.05], [0, 0, -0.05]); put('coral', [a + 0.03, c + 0.03, 0.045], [0, 0, h - 0.055]); put('mint', [a - 0.12, c - 0.12, 0.01], [0, 0, h - 0.0099], 0.002);
      } else if (b.ring) { const [a, l, t] = b.s, e = (++this.seg || (this.seg = 1)) % 2 ? 0 : 0.002; put('tile', [a - e, l, t * 0.62], [0, 0, -t * 0.38], 0.01); put('ringIn', [a * 0.86 - e, l * 0.9, t * 0.4], [0, 0, t * 0.6], 0.004); }
      else put(b.mat, b.s, [0, 0, 0], b.step ? 0.03 : 0.02);
    }
    this.weldLevel();
    for (const o of L.loose) {
      const m = this.add(new THREE.Mesh(o.kind === 'ball' ? new THREE.SphereGeometry(1, around(o.s[0], this.fine), around(o.s[0], this.fine) / 2) : chamferBox(1, 1, 1, 0.09), this.mat[o.mat]));
      if (o.kind === 'ball') { const q = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 6, 40), this.mat.coral); m.add(q); }
      if (o.kind === 'box' && !o.shot && Math.max(...o.s) / Math.min(...o.s) > 1.5) { m.geometry = chamferBox(...o.s, 0.025); o.unit = true; }
      if (o.tag) for (const [p, e] of [[[0, 0, 1.002], [0, 0, 0]], [[1.002, 0, 0], [Math.PI / 2, Math.PI / 2, 0]], [[-1.002, 0, 0], [Math.PI / 2, -Math.PI / 2, 0]], [[0, 1.002, 0], [-Math.PI / 2, Math.PI, 0]], [[0, -1.002, 0], [Math.PI / 2, 0, 0]]]) {
        const u = o.unit ? o.s : [1, 1, 1], t = new THREE.Mesh(new THREE.PlaneGeometry(o.unit ? 0.5 : 1.5, o.unit ? 0.25 : 0.75), this.tagMat?.[o.tag] || ((this.tagMat ||= {})[o.tag] = label(o.tag))); t.position.set(p[0] * u[0], p[1] * u[1], p[2] * u[2]); t.rotation.set(...e, 'XYZ'); if (p[0]) t.rotation.set(Math.PI / 2, Math.sign(p[0]) * Math.PI / 2, 0); m.add(t);
      }
      this.bodies.push({ mesh: m, id: o.id, o });
    }
    for (const o of L.hats || []) { const m = drawHat(THREE, o, this.mat); this.w.add(m); this.bodies.push({ mesh: m, id: o.id }); }
    // paint lies millimetres above the floor. Small triangles keep both exact, and each coat is pulled a little further towards the camera, or the road sinks into the floor now and then
    for (const q of L.paint || []) { const mat = this.mat[q.mat], m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h, Math.ceil(q.w / 4), 1), mat); mat.polygonOffset = true; mat.polygonOffsetFactor = -q.p[2] / 0.006; mat.polygonOffsetUnits = -8 * q.p[2] / 0.006; m.position.set(...q.p); m.receiveShadow = true; this.w.add(m); }
    for (const k of L.machines) { const g = new THREE.Group(); this.w.add(g); for (const p of k.parts) { const m = new THREE.Mesh(p.wheel ? new THREE.CylinderGeometry(p.wheel, p.wheel, p.w, 24) : p.ball ? new THREE.SphereGeometry(p.ball, 28, 18) : chamferBox(...p.s, 0.02), this.mat[p.mat]); m.position.set(...p.p); m.rotation.set(p.roll || 0, p.pitch || 0, p.yaw || 0, 'ZYX'); m.castShadow = m.receiveShadow = true; g.add(m); } this.bodies.push({ mesh: g, id: k.id }); if (k.body === 'plate') this.plate = g.children[0]; }
  }

  /** what never moves, one mesh per colour */
  weldLevel() {
    this.w.updateMatrixWorld(true); const back = this.w.matrixWorld.clone().invert(), by = new Map(); for (const m of this.solid) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push({ geo: m.geometry, mat: back.clone().multiply(m.matrixWorld) }); m.layers.set(HIDDEN); }
    for (const [mat, parts] of by) this.add(new THREE.Mesh(weld(parts), mat));
  }

  /**
   * Everybody in one piece each. His parts still go where the physics puts them, one by one; they are the bones of
   * this mesh, and each corner belongs to one part. A character may bring a skin of its own instead, in a file (`skinned`
   * in bodies.js, skin.js): that one hangs on up to four parts at a time. Aiming at him goes by the separate parts.
   */
  weldPeople() {
    const of = (D) => this.parts.filter((p) => p.D === D), one = of(this.sim.dummies[0]), { geo, rest } = this.sim.hide ? cover(this.sim.hide, one) : { geo: weld(one.map((p) => ({ geo: p.mesh.geometry })), true), rest: one.map(() => new THREE.Matrix4()) };
    this.whole = this.sim.dummies.map((D, k) => { const m = this.add(new THREE.SkinnedMesh(geo, this.skins[k])); m.own = of(D); m.frustumCulled = false; m.bind(new THREE.Skeleton(m.own.map((p) => p.mesh), rest), new THREE.Matrix4()); return m; }); this.apart(false);
  }
  /** draw his parts one by one (for the colours of Senses), or him as a whole */
  apart(on) { for (const m of this.whole) m.visible = !on; for (const p of this.parts) p.mesh.layers.set(on ? 0 : HIDDEN); }

  /** the dummy: one block per rigid body, tapered like the one in the video. A soft character is drawn straight from his colliders instead */
  people() {
    const { soft, skin: own, skinned } = BODIES[this.sim.body], { m: M, hide } = this.sim, fine = this.fine, made = {}, once = (key, make) => (made[key] ||= make()), round = (b) => (hide ? blocks(M, b) : solid(M, b, fine));      // everybody has the same shapes
    const G = {
      pelvis: taper(0.086, 0.152, 0.074, 0.122, -0.068, 0.082), belly: taper(0.074, 0.12, 0.068, 0.106, -0.004, 0.14), chest: taper(0.072, 0.118, 0.1, 0.188, 0.012, 0.292),
      head: hexa([-0.062, 0.078, -0.066, 0.066, 0.045, 0.035], [-0.08, 0.1, -0.08, 0.08, 0.262]),
      thigh: (y) => taper(0.05, 0.047, 0.074, 0.066, -0.415, -0.02, 0, 0.004 * y), shin: () => taper(0.037, 0.036, 0.052, 0.049, -0.4, -0.012, -0.004),
      foot: () => hexa([-0.073, 0.183, -0.05, 0.05, -0.075], [-0.06, 0.18, -0.044, 0.044, 0.008, -0.048]),
      uparm: () => taper(0.037, 0.034, 0.05, 0.045, -0.272, 0.018), forearm: () => taper(0.029, 0.027, 0.041, 0.037, -0.242, -0.004), hand: (y) => taper(0.041, 0.0155, 0.031, 0.019, -0.069, 0.009, 0, -0.016 * y),
    };
    this.parts = []; this.skins = this.sim.dummies.map((D, k) => {
      const skin = this.mat.skin.clone(); if (soft) velvet(skin); if (skinned) facets(skin); skin.color.setHex(this.sim.people[k].skin ?? own ?? (this.studio ? 0x3f7be0 : C.skin)); if (skinned) skin.emissive.copy(skin.color);
      D.A.parts.forEach((n, i) => { const [b, s] = n.split('_'), g = G[b], m = this.add(new THREE.Mesh(once(n, () => (soft || skinned ? round(D.A.partIds[i]) : typeof g === 'function' ? g(s === 'R' ? -1 : 1) : g)), skin)), e = { mesh: m, id: D.A.partIds[i], name: n, D, skin }; this.bodies.push(e); this.parts.push(e); });
      for (const n in D.A.bones) D.A.bones[n].forEach((two, s) => two.forEach((b, k) => {      // finger bones, drawn where their colliders are
        const shape = () => { if (soft || skinned) return round(b.body); const m = this.sim.m, q = m.body_geomadr[b.body], r = m.geom_size[3 * q], half = m.geom_size[3 * q + 1], g = taper(r * 0.84, r * 0.84, r * 1.02, r * 1.02, -half - r * 0.8, half + r * 0.7), Q = m.geom_quat, P = m.geom_pos;
        if (Q[4 * q + 1] ** 2 + Q[4 * q + 2] ** 2 > 0.5) g.rotateX(Math.PI); g.applyQuaternion(new THREE.Quaternion(Q[4 * q + 1], Q[4 * q + 2], Q[4 * q + 3], Q[4 * q])); g.translate(P[3 * q], P[3 * q + 1], P[3 * q + 2]); return g; };
        const mesh = this.add(new THREE.Mesh(once(n + s + k, shape), skin)), e = { mesh, id: b.body, name: `${n}${k ? 2 : ''}_${'LR'[s]}`, D, skin, pull: () => D.fingers.effort(s, n) }; this.bodies.push(e); this.parts.push(e);
      }));
      if (skinned) this.eyes(D);
      return skin;
    });
    this.weldPeople();
  }

  /** the wobbly man's eyes: the balls sit on his head, the pupils go where their loose weights are. One thing to draw for the two of them */
  eyes(D) {
    const paint = (this.mat.eyes ||= new THREE.MeshStandardMaterial({ roughness: 0.3, flatShading: true, vertexColors: true })), { geo, ids } = (this.w.look ||= eyes(this.sim.m, D.A.head)), more = D.A.head - this.sim.dummies[0].A.head;
    const bones = ids.map((id) => { const mesh = new THREE.Object3D(); this.w.add(mesh); this.bodies.push({ mesh, id: id + more }); return mesh; }), m = this.add(new THREE.SkinnedMesh(geo, paint), false); m.frustumCulled = false; m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  }

  /** what he is sensing: centre of mass, where he would fall to, his support area, foot forces */
  overlay() {
    const g = this.x = new THREE.Group(); g.visible = false; this.w.add(g); const flat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o, fog: false });
    const put = (geo, mat, k) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = 10; g.add(m); return (this[k] = m); };
    put(new THREE.SphereGeometry(0.045, 16, 12), flat(0xffffff), 'xCom'); put(new THREE.CylinderGeometry(0.006, 0.006, 1, 6).rotateX(Math.PI / 2), flat(0xffffff, 0.6), 'xDrop');
    put(new THREE.RingGeometry(0.07, 0.1, 28), flat(0xffd23f), 'xFall'); put(new THREE.BufferGeometry(), flat(0x57e39a, 0.4), 'xArea'); this.xArea.material.side = THREE.DoubleSide; this.xArea.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 3 * 6), 3)); this.xArea.frustumCulled = false;
    this.xF = [0, 1].map((i) => put(new THREE.CylinderGeometry(0.014, 0.014, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), flat(0x4fd1ff), 'xF' + i));
    this.xJ = this.sim.A.parts.map((_, i) => put(new THREE.SphereGeometry(0.02, 8, 6), flat(0xff5d73, 0.9), 'xj' + i));
    this.xT = [0, 1, 2].map(() => { const c = flat(0xff6a2b, 0.95), ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 32), c), dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), c), path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff6a2b, depthTest: false, transparent: true })); path.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 13), 3)); path.frustumCulled = false; for (const o of [ring, dot, path]) { o.renderOrder = 11; g.add(o); } return { ring, dot, path, c }; });
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.115, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })); this.aim.visible = false; this.aim.renderOrder = 9; this.w.add(this.aim);
  }

  showSenses(on) { this.x.visible = on; if (this.sim.hide) for (const w of this.whole) bare(w, on); else this.apart(on); for (const p of this.parts) { if (on && !p.glow) { p.glow = p.skin.clone(); p.glow.transparent = true; p.glow.opacity = 0.62; if (this.sim.hide) { p.glow.vertexColors = true; p.glow.emissiveIntensity = 0; } } p.mesh.material = on ? p.glow : p.skin; } if (this.sim.hide) for (const w of this.whole) w.material = on ? w.own[0].glow : w.own[0].skin; }

  /** googly eyes on or off (wardrobe.js); only a picture */
  setGoogly(on) { this.wobbly = on; this.goo?.remove(); this.goo = on ? new Googly(THREE, this) : null; }

  /** remember where every body is after a physics step */
  snap() {
    this.goo?.step(this.sim.V, 0.005);
    [this.prev, this.cur] = [this.cur, this.prev]; const V = this.sim.V, c = this.cur, n = this.sim.m.nbody, X = V.xpos, Q = V.xquat;
    for (let b = 0; b < n; b++) { const k = 7 * b; for (let i = 0; i < 3; i++) c[k + i] = X[3 * b + i]; for (let i = 0; i < 4; i++) c[k + 3 + i] = Q[4 * b + i]; }
  }

  pose(a) {
    const p = this.prev, c = this.cur, q1 = this._q1 ||= new THREE.Quaternion(), q2 = this._q2 ||= new THREE.Quaternion();
    for (const { mesh, id, o } of this.bodies) {
      const k = 7 * id, jump = Math.abs(c[k] - p[k]) + Math.abs(c[k + 1] - p[k + 1]) > 1, t = jump ? 1 : a;
      mesh.position.set(p[k] + (c[k] - p[k]) * t, p[k + 1] + (c[k + 1] - p[k + 1]) * t, p[k + 2] + (c[k + 2] - p[k + 2]) * t);
      q1.set(p[k + 4], p[k + 5], p[k + 6], p[k + 3]); q2.set(c[k + 4], c[k + 5], c[k + 6], c[k + 3]); mesh.quaternion.copy(q1.slerp(q2, t));
      if (o) { if (!o.unit) mesh.scale.set(...o.s); if (o.shot) mesh.visible = !!o.live; }
    }
    const o = [0, 0, 0], N = this.sim.dummies; for (const D of N) { const k = 7 * D.A.pelvis; for (let i = 0; i < 3; i++) o[i] += (p[k + i] + (c[k + i] - p[k + i]) * a) / N.length; } return o;
  }

  senses() {
    if (!this.x.visible) return; const V = this.sim.V;
    for (const p of this.parts) { let e = p.pull ? p.pull() : 0; for (const i of MOVES[p.name] || []) e = Math.max(e, p.D.motors.effort(V, i)); p.heat = (p.heat || 0) + (e - (p.heat || 0)) * 0.35; p.mesh.material.color.copy(p.skin.color).lerp(HOT, p.heat); }      // redder: pulling closer to the most it can
    if (this.sim.hide) for (const w of this.whole) { const c = (this.pale ||= new THREE.Color()).copy(w.own[0].skin.color).lerp(WHITE, 0.7); w.material.color.copy(c); tint(w, (k) => w.own[k].heat, [HOT.r / c.r, HOT.g / c.g, HOT.b / c.b]); }
    this.xT.forEach((q, i) => {                                 // what he expects: where it is going, and where it will hit him. Grey until he has noticed
      const t = this.sim.dummy.eyes.threats?.[i], on = !!t && t.eta > 0.01; q.ring.visible = q.dot.visible = q.path.visible = on; if (!on) return; const fall = !t.o.driven, at = [t.p[0] + t.v[0] * t.eta, t.p[1] + t.v[1] * t.eta, t.z];
      q.c.color.setHex(t.seen ? 0xff6a2b : 0x8a93a1); q.path.material.color.copy(q.c.color); q.ring.position.set(...at); q.dot.position.set(...at); q.ring.rotation.set(Math.PI / 2, Math.atan2(t.v[1], t.v[0]) + Math.PI / 2, 0, 'XYZ'); q.ring.scale.setScalar(1 + 0.8 * t.eta);
      const a = q.path.geometry.attributes.position; for (let k = 0; k <= 12; k++) { const s = (t.eta * k) / 12; a.setXYZ(k, t.p[0] + t.v[0] * s, t.p[1] + t.v[1] * s, t.p[2] + (fall ? t.v[2] * s - 4.905 * s * s : 0)); } a.needsUpdate = true;
    });
    const f = this.sim.dummy.f, D = this.sim.dummy, g = this.sim.ground;
    this.xCom.position.set(...f.com); const z = f.gnd + 0.01, h = Math.max(0.01, f.com[2] - z); this.xDrop.scale.z = h; this.xDrop.position.set(f.com[0], f.com[1], z + h / 2);
    this.xFall.position.set(f.fallTo[0], f.fallTo[1], g.at(...f.fallTo) + 0.012);
    const pts = []; for (let s = 0; s < 2; s++) if (D.touching[s]) { const b = this.sim.A.feet[s], g = 3 * this.sim.m.body_geomadr[b], p = this.sim.m.geom_pos, h = this.sim.m.geom_size, P = D.V.xpos, R = D.V.xmat; for (const i of [-1, 1]) for (const j of [-1, 1]) pts.push([0, 1, 2].map((k) => P[3 * b + k] + R[9 * b + 3 * k] * (p[g] + i * h[g]) + R[9 * b + 3 * k + 1] * (p[g + 1] + j * h[g + 1]) + R[9 * b + 3 * k + 2] * (p[g + 2] - h[g + 2]))); }      // the corners of his sole, the first shape of his foot
    const H = hull(pts), a = this.xArea.geometry.attributes.position; let n = 0; for (let i = 1; i + 1 < H.length && n < 18; i++) for (const p of [H[0], H[i], H[i + 1]]) a.setXYZ(n++, p[0], p[1], p[2] + 0.008);
    this.xArea.geometry.setDrawRange(0, n); a.needsUpdate = true;
    const inside = H.length > 2 && within(H, f.fallTo); this.xFall.material.color.setHex(inside ? 0x57e39a : 0xffd23f);
    for (let s = 0; s < 2; s++) { const m = this.xF[s], F = D.mind.load[s] / 900; m.visible = F > 0.01; m.position.set(...f.sole[s]); m.scale.z = Math.max(0.01, F); }
    this.xJ.forEach((m, i) => { const b = 3 * this.sim.A.partIds[i]; m.position.set(D.V.xpos[b], D.V.xpos[b + 1], D.V.xpos[b + 2]); });
  }

  /** @param {{x:number,y:number,z:number}} eye z-up */
  look(eye, at) { this.cam.position.set(eye[0], eye[2], -eye[1]); this.cam.lookAt(at[0], at[2], -at[1]); this.skyMesh.position.copy(this.cam.position);
    const s = this.sun, q = 1.5, tx = Math.round(at[0] / q) * q, tz = Math.round(-at[1] / q) * q; s.target.position.set(tx, 0, tz); s.position.set(tx - 11, 19, tz + 12); }

  /** camera distance that is not inside a wall */
  clear(at, dir, want) {
    const o = new THREE.Vector3(at[0], at[2], -at[1]), v = new THREE.Vector3(dir[0], dir[2], -dir[1]); this.ray.set(o, v); this.ray.far = want + 0.3; const h = this.ray.intersectObjects(this.walls, false)[0]; return h ? Math.max(0.9, h.distance - 0.3) : want;
  }

  /** screen point (-1..1) -> ray in physics coordinates, and what it hits */
  pickRay(nx, ny) {
    this.ray.setFromCamera({ x: nx, y: ny }, this.cam); this.ray.far = 200; const o = this.ray.ray.origin, v = this.ray.ray.direction, conv = (p) => [p.x, -p.z, p.y];
    const h = this.ray.intersectObjects([...this.parts.map((p) => p.mesh), ...this.solid, this.floor], false)[0]; return { from: conv(o), dir: conv(v), hit: h ? conv(h.point) : null };
  }

  /** move the middle of the picture this many pixels left and up, when something covers part of the screen */
  shift(x, y) { const c = this.cam; if (Math.abs(x) + Math.abs(y) < 0.5) { if (c.view?.enabled) c.clearViewOffset(); } else c.setViewOffset(this.w0, this.h0, x, y, this.w0, this.h0); }

  resize(w, h, dpr) { this.w0 = w; this.h0 = h; this.r.setPixelRatio(Math.min(dpr, this.low ? 1.5 : 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 62 : 50; this.cam.updateProjectionMatrix(); }
  draw() { this.senses(); this.r.render(this.scene, this.cam); }
}

function hull(P) {                                              // support area: convex hull of the sole corners on the ground
  P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (P.length < 3) return P; const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts) => { const h = []; for (const p of pts) { while (h.length > 1 && X(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return half(P).concat(half(P.reverse()));
}
const within = (H, p) => H.every((a, i) => { const b = H[(i + 1) % H.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; });
