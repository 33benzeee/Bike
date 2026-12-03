// Maps modelled in Blender (City (New), Desert (New)). The Blender exporter writes two files:
//   assets/maps/<name>.glb   the look: meshes with materials named "<Class>_<rrggbb>"
//   assets/maps/<name>.json  the play: ground triangles, colliders, the height field, the road
//                            network, trees, lamps, parked cars, shops, homes, jobs and races
// This turns them into the same `city` object the procedural maps return, so the rest of the
// game (physics, traffic, cops, jobs, HUD, homes) works on them unchanged.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';
import { Batch, canvasTexture, mat } from './geo.js';
import { makeTextures } from './city.js';
import { RoadNet } from './roadnet.js';
import { toGlb } from '../bikeGlb.js';

export const MAP_FILES = { city2: 'assets/maps/city2', desert2: 'assets/maps/desert2' };

export function loadMapAssets(id) {
  const base = MAP_FILES[id];
  const get = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  const data = get(base + '.json');
  // the model ships as glTF JSON with its binary chunk in base64 (like the bikes): rebuild the GLB
  const model = get(base + '.model.json').then((json) => new Promise((resolve, reject) => new GLTFLoader().parse(toGlb(json), '', resolve, reject)));
  return Promise.all([data, model]).then(([d, g]) => ({ id, data: d, scene: g.scene }));
}

// metres per texture repeat for the ground classes
const UVS = { Asphalt: 9, Walk: 3, Grass: 5, Dirt: 5, Sand: 6, Rock: 7 };

export function buildBlenderMap(terrain, assets, { quality = 2 } = {}) {
  const D = assets.data, group = new THREE.Group();
  const desert = !!D.desert;
  const tex = makeTextures();
  terrain.bounds = D.bounds || 400;

  // ---- play: ground, colliders, the height field --------------------------------------------
  if (D.field) {
    const f = D.field, n = f.n, surf = f.surf.slice();
    // flat field cells (the city around the hill) are road level: asphalt, not grass
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      if (!desert && Math.max(f.h[k], f.h[k + 1], f.h[k + n], f.h[k + n + 1]) < 0.05) surf[j * (n - 1) + i] = 0;
    }
    terrain.setField(f.x0, f.z0, f.cell, n, Float32Array.from(f.h), surf, D.baseSurf ?? 0);
    terrain.fieldMaxSlope = D.fieldMaxSlope || 1.2;
  }
  const t = D.tris;
  for (let k = 0, s = 0; k < t.length; k += 9, s++) terrain.addTri(t[k], t[k + 1], t[k + 2], t[k + 3], t[k + 4], t[k + 5], t[k + 6], t[k + 7], t[k + 8], D.tsurf[s]);
  for (const [x, z, hx, hz, rot, y0, y1] of D.boxes) terrain.addBox(x, z, hx, hz, rot, y0, y1);
  for (const [x, z, r, y0, y1] of D.circles) terrain.addCircle(x, z, r, y0, y1);
  for (const [x0, z0, x1, z1] of D.sight) terrain.sightBoxes.push({ x0, z0, x1, z1 });
  for (const [x0, z0, x1, z1] of D.cover) terrain.cover.push({ x0, z0, x1, z1 });

  // ---- look: re-material the model by class, merge into a few meshes ---------------------------
  // Double-sided throughout: a face modelled the wrong way round in Blender (ramp sides, the odd
  // hand-made wall) would otherwise vanish when seen from outside. Lambert flips the normal for
  // back faces, so the shading is still right.
  const L = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
  const mats = {
    Asphalt: L({ map: tex.asphalt }),
    Walk: L({ map: tex.concrete }), Grass: L({ map: tex.grass }), Dirt: L({ map: tex.dirt }), Sand: L({ map: tex.dirt }), Rock: L({ map: tex.dirt }),
    Paint: L({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    Win: L({ map: tex.windows, emissiveMap: tex.lit, emissive: 0xffffff, emissiveIntensity: 0 }),
    Plain: L({ side: THREE.DoubleSide }), Wood: L({ side: THREE.DoubleSide }), Metal: L({ side: THREE.DoubleSide }),
    Glass: L({}), Glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  };
  const buckets = {};
  const doors = {};
  const _c = new THREE.Color(), _n = new THREE.Vector3();
  assets.scene.updateMatrixWorld(true);
  assets.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = (o.material && o.material.name) || 'Plain_ffffff';
    let cls = name.split('_')[0];
    if (cls === 'Door') {
      // a roll-up door: keep it as its own mesh, the game slides it up
      const node = o.parent && o.parent.name.startsWith('DOOR_') ? o.parent : o;
      const m = new THREE.Mesh(o.geometry, new THREE.MeshLambertMaterial({ map: canvasTexture(128, (ctx, s) => { ctx.fillStyle = '#c9cdd2'; ctx.fillRect(0, 0, s, s); ctx.fillStyle = '#9ba0a8'; for (let y = 0; y < s; y += 16) ctx.fillRect(0, y, s, 3); }) }));
      m.material.map.repeat.set(1, 3);
      o.getWorldPosition(m.position); o.getWorldQuaternion(m.quaternion);
      m.castShadow = true;
      doors[(node.name || o.name).replace(/^DOOR_/, '')] = m;
      group.add(m);
      return;
    }
    if (!mats[cls]) cls = 'Plain';
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const vcol = g.attributes.color || null; // painted in Blender (the desert floor)
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position, nor = g.attributes.normal, cnt = pos.count;
    _c.copy(o.material.color || _c.set(0xffffff));
    const col = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2);
    for (let i = 0; i < cnt; i++) {
      const r = vcol ? vcol.getX(i) : 1, gg = vcol ? vcol.getY(i) : 1, b = vcol ? vcol.getZ(i) : 1;
      col[i * 3] = _c.r * r; col[i * 3 + 1] = _c.g * gg; col[i * 3 + 2] = _c.b * b;
    }
    if (UVS[cls]) {
      const k = UVS[cls];
      for (let i = 0; i < cnt; i++) { uv[i * 2] = pos.getX(i) / k; uv[i * 2 + 1] = pos.getZ(i) / k; }
    } else if (cls === 'Win') {
      // windows run along each wall: across = horizontal distance along the face, up = height
      for (let i = 0; i < cnt; i += 3) {
        _n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
        const flat = Math.abs(_n.y) > 0.7, tx = -_n.z, tz = _n.x, l = Math.hypot(tx, tz) || 1;
        for (let j = i; j < i + 3; j++) {
          if (flat) { uv[j * 2] = 0.01; uv[j * 2 + 1] = 0.01; continue; }
          uv[j * 2] = (pos.getX(j) * tx + pos.getZ(j) * tz) / l / 12; uv[j * 2 + 1] = pos.getY(j) / 12.8;
        }
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    (buckets[cls] || (buckets[cls] = [])).push(g);
  });
  const castCls = { Win: 1, Plain: 1, Wood: 1, Metal: 1, Glass: 0 };
  for (const [cls, list] of Object.entries(buckets)) {
    // keep each merged mesh under ~1M vertices
    for (let s = 0; s < list.length;) {
      const part = []; let v = 0;
      while (s < list.length && (v === 0 || v + list[s].attributes.position.count < 900000)) { v += list[s].attributes.position.count; part.push(list[s++]); }
      const g = mergeGeometries(part, false);
      if (!g) continue;
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[cls]);
      m.castShadow = quality > 0 && !!castCls[cls]; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }

  // ---- water ------------------------------------------------------------------------------------
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ color: 0x2f6f8f }));
  water.rotation.x = -Math.PI / 2; water.position.y = D.waterY ?? -1.2; water.matrixAutoUpdate = false; water.updateMatrix();
  if (!D.noWater) group.add(water);
  if (D.floorColor !== undefined) {
    // the desert floor carries on past the mountains
    const far = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshLambertMaterial({ color: D.floorColor }));
    far.rotation.x = -Math.PI / 2; far.position.y = D.floorY ?? -1; far.matrixAutoUpdate = false; far.updateMatrix();
    group.add(far);
  }
  mats.walls = mats.Win; mats.water = water.material;

  // ---- instanced trees, palms, pines, cacti ---------------------------------------------------
  const kinds = {
    tree: () => { const b = new Batch(); b.color(0x6b4a2f).geom(new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6), mat(0, 1.2, 0)); b.color(0x3f8a3a).geom(new THREE.IcosahedronGeometry(1.7, 0), mat(0, 3.6, 0, 0, 0, 0, 1, 0.9, 1)); b.color(0x4c9a40).geom(new THREE.IcosahedronGeometry(1.2, 0), mat(0.8, 4.6, 0.3)); b.color(0x357a34).geom(new THREE.IcosahedronGeometry(1.25, 0), mat(-0.7, 4.2, -0.5)); return b; },
    palm: () => {
      const b = new Batch();
      b.color(0x8a6a48).geom(new THREE.CylinderGeometry(0.15, 0.26, 7.5, 6), mat(0.25, 3.75, 0, 0, 0, -0.07));
      b.color(0x3f8a3a);
      for (let k = 0; k < 7; k++) b.geom(new THREE.BoxGeometry(0.7, 0.06, 3.6), mat(Math.sin(k * 0.9) * 1.5 + 0.5, 7.2, Math.cos(k * 0.9) * 1.5, 0.35, k * 0.9, 0));
      b.color(0x6b4a2f).geom(new THREE.IcosahedronGeometry(0.45, 0), mat(0.5, 7.4, 0));
      return b;
    },
    pine: () => { const b = new Batch(); b.color(0x5a3e28).geom(new THREE.CylinderGeometry(0.14, 0.22, 2.2, 6), mat(0, 1.1, 0)); b.color(0x2f6a3a).geom(new THREE.ConeGeometry(2.1, 3.4, 8), mat(0, 3.2, 0)); b.color(0x346f3e).geom(new THREE.ConeGeometry(1.5, 2.8, 8), mat(0, 4.9, 0)); return b; },
    cactus: () => { const b = new Batch(); b.color(0x5f8a46).geom(new THREE.CylinderGeometry(0.32, 0.36, 4, 8), mat(0, 2, 0)); b.geom(new THREE.CylinderGeometry(0.2, 0.22, 1.6, 6), mat(0.7, 2.4, 0)); b.geom(new THREE.CylinderGeometry(0.2, 0.22, 1.3, 6), mat(-0.65, 2.9, 0)); b.box(0.45, 1.6, 0, 0.6, 0.3, 0.3); b.box(-0.42, 2.2, 0, 0.55, 0.3, 0.3); return b; },
    shrub: () => { const b = new Batch(); b.color(0x8a8a52).geom(new THREE.IcosahedronGeometry(0.9, 0), mat(0, 0.45, 0, 0, 0, 0, 1, 0.6, 1)); return b; },
  };
  const byKind = {};
  for (const tr of D.trees) (byKind[tr[5]] || (byKind[tr[5]] = [])).push(tr);
  const tcol = new THREE.Color();
  for (const [kind, list] of Object.entries(byKind)) {
    if (!kinds[kind]) continue;
    const im = new THREE.InstancedMesh(kinds[kind]().geometry(), L({}), list.length);
    list.forEach(([x, y, z, s, r], k) => {
      im.setMatrixAt(k, mat(x, terrain.height(x, z) - 0.05 || y, z, 0, r, 0, s));
      im.setColorAt(k, tcol.setHSL(kind === 'pine' ? 0.33 : kind === 'cactus' ? 0.27 : 0.27 + Math.random() * 0.07, 0.3 + Math.random() * 0.3, 0.5 + Math.random() * 0.2));
    });
    im.castShadow = quality > 0; im.receiveShadow = false;
    group.add(im);
  }

  // ---- street lamps (switched on at dusk by the sky) -------------------------------------------
  const lamps = D.lamps.map(([x, y, z, rot]) => ({ x, y, z, rot }));
  let lampHeads = null, lampPools = null;
  if (lamps.length) {
    const b = new Batch();
    b.color(0x3a3d42).geom(new THREE.CylinderGeometry(0.07, 0.1, 6, 6), mat(0, 3, 0));
    b.color(0x3a3d42).box(0, 5.9, 0.9, 0.12, 0.12, 2, { bottom: true });
    const im = new THREE.InstancedMesh(b.geometry(), L({}), lamps.length);
    const hb = new Batch();
    hb.color(0xffffff).box(0, 5.78, 1.7, 0.3, 0.1, 0.7, { bottom: true });
    lampHeads = new THREE.InstancedMesh(hb.geometry(), new THREE.MeshBasicMaterial({ color: 0x8f8f86 }), lamps.length);
    const glow = canvasTexture(64, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,225,160,1)'); g.addColorStop(0.4, 'rgba(255,210,140,0.45)'); g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }, { repeat: false });
    const pg = new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2).translate(0, 0.05, 1.7);
    lampPools = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), lamps.length);
    lampPools.visible = false; lampPools.renderOrder = 2;
    lamps.forEach((l, k) => {
      const m = mat(l.x, l.y, l.z, 0, l.rot, 0); im.setMatrixAt(k, m); lampHeads.setMatrixAt(k, m);
      // the pool lies on the road under the head
      const fx = Math.sin(l.rot) * 1.7, fz = Math.cos(l.rot) * 1.7;
      lampPools.setMatrixAt(k, mat(l.x, terrain.height(l.x + fx, l.z + fz) + 0.02, l.z, 0, l.rot, 0));
      terrain.addCircle(l.x, l.z, 0.11, l.y - 0.5, l.y + 6);
    });
    group.add(im, lampHeads, lampPools);
  }

  // ---- shops, signs, homes ------------------------------------------------------------------------
  const marker = (x, z, col) => {
    const g = new THREE.Group(); g.position.set(x, terrain.height(x, z) + 0.03, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3.2, 28, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 1.6; g.add(ring, beam); group.add(g);
    return g;
  };
  const SIGNS = {
    dealer: [['DEALERSHIP', '#ffd21f', 96], ['NEW BIKES', '#ffffff', 60]],
    customs: [['CUSTOMS', '#ffd21f', 150]],
    mods: [['MODS', '#ffffff', 110], ['PAINT · WRAPS', '#ffd21f', 64]],
  };
  for (const s of D.signs) {
    const lines = SIGNS[s.id] || [[String(s.text || s.id).toUpperCase(), '#ffd21f', 110]];
    const tx = canvasTexture(512, (ctx, sz) => {
      ctx.fillStyle = s.bg || '#15171c'; ctx.fillRect(0, 0, sz, sz);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach(([text, col, size], k) => { ctx.fillStyle = col; ctx.font = `italic 900 ${size}px system-ui, Arial, sans-serif`; ctx.fillText(text, sz / 2, (sz * (k + 0.5)) / lines.length + 6, sz * 0.94); });
    }, { repeat: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: tx }));
    m.position.set(s.x, s.y, s.z); m.rotation.y = s.yaw; group.add(m);
  }
  const spots = { ramps: [], pois: [] };
  const S = D.spots;
  spots.home = S.home;
  if (S.dealer) spots.dealer = { x: S.dealer.x, z: S.dealer.z, r: 2.9, view: S.dealer.view, marker: marker(S.dealer.x, S.dealer.z, 0xffd21f) };
  if (S.customs) {
    const dm = doors.customs, d = D.doors.customs;
    spots.customs = { x: S.customs.x, z: S.customs.z, r: 3.4, view: S.customs.view, marker: marker(S.customs.x, S.customs.z, 0x34d17a) };
    if (dm && d) Object.assign(spots.customs, { door: dm, doorY: dm.position.y, doorH: d.h, doorX: d.x, doorZ: d.z });
    else Object.assign(spots.customs, { door: new THREE.Object3D(), doorY: 0, doorH: 1, doorX: S.customs.x, doorZ: S.customs.z });
  }
  if (S.skate) spots.skate = S.skate;
  if (S.homes && S.homes.length) {
    spots.homes = S.homes.map((h) => {
      const dm = doors[h.id] || new THREE.Object3D(), d = D.doors[h.id] || { x: h.x, z: h.z, h: 3 };
      spots.pois.push({ x: h.x, z: h.z, color: '#b36bff', letter: 'H', name: h.name });
      return { ...h, r: 2.9, marker: marker(h.x, h.z, 0xb36bff), door: dm, doorY: dm.position.y, doorH: d.h, doorX: d.x, doorZ: d.z, floorY: terrain.height(h.x, h.z) };
    });
    const lm = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
    for (const [x, y, z] of D.homeLights) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.5), lm); m.position.set(x, y, z); group.add(m); }
    spots.homeLamp = new THREE.PointLight(0xffe6c4, 0, 22, 1.4); spots.homeLamp.position.set(0, -50, 0); group.add(spots.homeLamp);
  }
  for (const p of D.pois || []) spots.pois.push(p);

  group.traverse((o) => { if (o.isMesh && !o.matrixAutoUpdate) o.updateMatrix(); });

  const net = D.net && Object.keys(D.net.nodes).length ? new RoadNet(D.net) : null;
  // (leave out any that ended up under a roof in the file: there's one inside the desert's gas station)
  const parked = D.parked.map(([x, y, z, rot, type, color]) => ({ x, y, z, rot, type, color })).filter((p) => terrain.height(p.x, p.z) < p.y + 1.2);
  for (const p of parked) terrain.addBox(p.x, p.z, 0.95, p.type ? 2.45 : 2.2, p.rot, p.y - 0.5, p.y + (p.type ? 1.9 : 1.45));

  return {
    group, mats, parked, blocks: [], spots, lampHeads, lampPools, lamps, carColors: [0xc8c8c8, 0x1c1c1e, 0x8a1f1f, 0x1f3f8a, 0xeeeeee, 0x4a4f55, 0x2f6b46, 0xd4a017, 0x7a7f86, 0x5a2d82, 0xc2571a, 0xf2f2f2],
    desert, blender: assets.id, net, data: D, legend: D.legend || null,
    jobs: { food: D.food || [], races: D.races || [] },
    map: { world: (D.mapHalf || 420) * 2, draw: (c, size) => drawMap(c, size, D, net, terrain), route: net ? (px, pz, x, z) => net.route(px, pz, x, z) : null, bg: D.mapBg || '#244d63', bgFar: D.mapBgFar || '#12303f' },
  };
}

// ---- the minimap picture --------------------------------------------------------------------------
function drawMap(c, size, D, net, terrain) {
  const half = D.mapHalf || 420, k = size / (half * 2);
  const T = (x, z) => [(x + half) * k, (z + half) * k];
  const P = (poly, fill) => { c.fillStyle = fill; c.beginPath(); poly.forEach(([x, z], i) => { const [a, b] = T(x, z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.closePath(); c.fill(); };
  const pal = D.mapPalette || {};
  c.fillStyle = pal.sea || '#2a5d78'; c.fillRect(0, 0, size, size);
  // shaded ground from the height field (the desert is all field; the city only its hill)
  if (D.field) {
    const img = c.getImageData(0, 0, size, size), d = img.data, step = (half * 2) / size;
    const base = pal.ground || [196, 160, 112], hi = pal.groundHigh || [136, 90, 62];
    for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
      const x = -half + (px + 0.5) * step, z = -half + (py + 0.5) * step;
      const f = D.field;
      if (!D.desert && (x < f.x0 || z < f.z0 || x > f.x0 + f.cell * (f.n - 1) || z > f.z0 + f.cell * (f.n - 1))) continue;
      const h = terrain.fieldHeight(x, z);
      if (!D.desert && h < 0.3) continue;
      const hx = terrain.fieldHeight(x + step, z) - h, hz = terrain.fieldHeight(x, z + step) - h;
      const shade = Math.max(0.55, Math.min(1.25, 1 + ((hx + hz) * 0.7) / step * 1.4));
      const tt = Math.min(1, h / (pal.hMax || 45)), o = (py * size + px) * 4;
      d[o] = (base[0] + (hi[0] - base[0]) * tt) * shade; d[o + 1] = (base[1] + (hi[1] - base[1]) * tt) * shade; d[o + 2] = (base[2] + (hi[2] - base[2]) * tt) * shade; d[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }
  if (D.outline) {
    P(D.outline, pal.land || '#6b6a66');
  }
  if (D.beach) { const [x0, x1, zo] = D.beach; P([[x0, 376], [x1, 376], [x1, zo - 14], [x0, zo - 14]], '#d9c49a'); }
  // the hill over the land (city)
  if (D.field && !D.desert) {
    const f = D.field, step = 3;
    for (let z = f.z0; z < f.z0 + f.cell * (f.n - 1); z += step) for (let x = f.x0; x < f.x0 + f.cell * (f.n - 1); x += step) {
      const h = terrain.fieldHeight(x, z); if (h < 0.4) continue;
      const hx = terrain.fieldHeight(x + step, z) - h, hz = terrain.fieldHeight(x, z + step) - h;
      const sh = Math.max(0.6, Math.min(1.3, 1 + (hx + hz) * 0.9));
      c.fillStyle = `rgb(${(78 + h * 1.6) * sh | 0},${(124 + h * 1.2) * sh | 0},${(66 + h) * sh | 0})`;
      const [a, b] = T(x, z); c.fillRect(a, b, step * k + 0.6, step * k + 0.6);
    }
  }
  const AREA = { grass: '#4f8a44', plaza: '#b9b4a6', dirt: '#9a7448', sand: '#d9c49a', wood: '#a9824f', docks: '#55585f', yard: '#55585f', track: '#8a6a48', camp: '#a87a52' };
  for (const [kind, poly] of (D.map && D.map.areas) || []) P(poly, AREA[kind] || '#777');
  // roads
  if (net) {
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (const e of net.edges) {
      c.strokeStyle = e.kind === 'track' ? (pal.track || '#8f8a80') : e.kind === 'dirt' ? '#b08a5a' : (pal.road || '#2b2e35');
      c.lineWidth = Math.max(2, e.half * 2 * k);
      c.beginPath(); e.pts.forEach((p, i) => { const [a, b] = T(p.x, p.z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.stroke();
    }
  }
  for (const [kind, pts, w] of (D.map && D.map.lines) || []) {
    c.strokeStyle = kind === 'trail' ? '#6a3f22' : kind === 'fire' ? '#d8b483' : '#3b3b40'; c.lineWidth = Math.max(2, (w || 2) * k);
    c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = T(x, z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.stroke();
  }
  // buildings
  c.fillStyle = pal.building || '#8d8a84';
  for (const [x, z, hx, hz, rot] of (D.map && D.map.buildings) || []) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const q = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([lx, lz]) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs]);
    P(q, pal.building || '#8d8a84');
  }
}
