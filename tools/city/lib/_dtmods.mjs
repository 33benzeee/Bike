import fs from 'node:fs';
const M = JSON.parse(fs.readFileSync(new URL('./downtown_kit.json', import.meta.url)));
let z=0; export const assets = Object.keys(M).map((n) => ({ name: 'm_' + (z++<10?'0'+(z-1):z-1), w: 4, d: 2, floors: 1, kind: 'prop', tags: ['x'], build(k) { if (k.far) return k.box('metal', 0, 0, 0, 1, 1, 1); for(const q of M[n]){const p=k.prim(q.slot),k0=p.pos.length/3;p.pos.push(...q.pos);p.nor.push(...q.nor);p.uv.push(...q.uv.map(v=>q.slot==='glass_res'?v/4:v));for(let i=0;i<q.pos.length/3;i++)p.col.push(255,255,255,255);for(const i of q.idx)p.idx.push(k0+i);} } }));
