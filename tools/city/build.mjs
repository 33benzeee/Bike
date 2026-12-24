// Builds library categories: node tools/city/build.mjs brownstones [more...] ; tools/city/lib/<cat>.mjs must export `assets`
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Kit } from './kit.mjs'; import { toGltf } from './gltf.mjs';
const root = fileURLToPath(new URL('../../assets/city/library/', import.meta.url)), here = fileURLToPath(new URL('./lib/', import.meta.url));
for (const cat of process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(here).filter((f) => /^[a-z].*\.mjs$/.test(f)).map((f) => f.slice(0, -4))) {
  const { assets } = await import(path.join(here, cat + '.mjs')); if (!assets) continue; const dir = path.join(root, cat); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const man = []; let T = 0, B = 0, warn = 0; const names = new Set();
  for (const a of assets) {
    if (names.has(a.name) || !/^[a-z0-9_]+$/.test(a.name)) throw new Error('bad or duplicate name ' + a.name); names.add(a.name);
    const ways = a.ways?.length ? a.ways : [{}], e = { name: a.name, cat, kind: a.kind || 'building', tags: a.tags || [], w: a.w, d: a.d, floors: a.floors, attached: !!a.attached, corner: !!a.corner, weight: a.weight ?? 1, ways, lods: [], ...(a.meta || {}) };
    for (const lod of [0, 1]) {
      const k = new Kit({ lod, seed: a.seed || [...a.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), tint: ways[0] }); a.build(k); const r = k.result(); if (r.prims.some((p) => p.pos.some((v) => !Number.isFinite(v)))) throw new Error(a.name + ': NaN positions');
      const f = a.name + (lod ? '_lod1' : ''), g = toGltf(f, r, ways[0], f + '.bin', '../../textures/', { category: cat, tags: e.tags, floors: a.floors }); fs.writeFileSync(path.join(dir, f + '.bin'), g.bin); fs.writeFileSync(path.join(dir, f + '.gltf'), JSON.stringify(g.gltf));
      e.lods.push({ file: `${cat}/${f}.gltf`, bin: `${cat}/${f}.bin`, bytes: g.bin.length, tris: r.tris, prims: g.info }); if (!lod) { e.h = +r.max[1].toFixed(2); e.min = r.min.map((v) => +v.toFixed(2)); e.max = r.max.map((v) => +v.toFixed(2)); T += r.tris; const slackX = Math.max(-a.w / 2 - r.min[0], r.max[0] - a.w / 2), back = -a.d - r.min[2]; if (e.kind === 'building' && (slackX > .9 || back > .9)) { warn++; console.log(`  ! ${a.name}: sticks out of its w/d footprint (x ${slackX.toFixed(2)}, back ${back.toFixed(2)})`); } if (r.min[1] < -.6 && e.kind === 'building') console.log(`  ! ${a.name}: goes below ground ${r.min[1].toFixed(2)}`); }
      B += g.bin.length; if (process.env.V) console.log(f, 'tris', r.tris, 'mats', g.gltf.materials.length);
    }
    man.push(e);
  }
  fs.writeFileSync(path.join(root, cat + '.json'), JSON.stringify(man)); console.log(`${cat}: ${man.length} assets, ${man.reduce((s, e) => s + e.ways.length, 0)} colourways, avg ${Math.round(T / man.length)} tris, max ${Math.max(...man.map((e) => e.lods[0].tris))}, lod1 avg ${Math.round(man.reduce((s, e) => s + e.lods[1].tris, 0) / man.length)}, ${(B / 1048576).toFixed(1)} MB`);
}
