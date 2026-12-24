// Buildings assembled from the CC0 Quaternius Downtown modules (see ../modules.json; lighter copies in downtown_kit.json, made by _downtown_bake.mjs).
// A facade is a list of rows. Each row is a string of tokens on the pack's 2 m / 4 m grid, 'left|repeat|right' fits any width.
import fs from 'node:fs'; import * as THREE from '../../../vendor/three.module.min.js'; import { MATS, base } from '../kit.mjs';
const load = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url))), LITE = load('./downtown_kit.json'); let FULL = null; const V = new THREE.Vector3();
export const stat = { mod: 0 };
// ---- one module (like k.mod, plus lighter copies, mirroring and a choice of glass)
function P(k, name, x, y, z = 0, { ry = 0, sx = 1, sy = 1, sz = 1, us = 1, map = {}, glass, cell, quads } = {}) {
  if (k.far) return; const m = LITE[name] || (FULL ||= load('../modules.json'))[name]; if (!m) throw new Error('no module ' + name); const gs = glass || map.glass_res || 'glass_res', [ac, ar] = MATS[base(gs)].atlas, flip = sx < 0; let c = cell ?? k.int(0, base(gs) === 'shop' ? 6 : ac * ar - 1);
  k.with(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz)), () => {
    const nm = new THREE.Matrix3().getNormalMatrix(k.m);
    for (const q of m) {
      const g = q.slot === 'glass_res', p = k.prim(g ? gs : map[q.slot] || q.slot), k0 = p.pos.length / 3; stat.mod += q.idx.length / 3; if (process.env.V) stat[name] = (stat[name] || 0) + q.idx.length / 3;
      for (let i = 0; i < q.pos.length; i += 3) { V.set(q.pos[i], q.pos[i + 1], q.pos[i + 2]).applyMatrix4(k.m); p.pos.push(V.x, V.y, V.z); V.set(q.nor[i], q.nor[i + 1], q.nor[i + 2]).applyMatrix3(nm).normalize(); p.nor.push(V.x, V.y, V.z); let u = q.uv[i / 3 * 2] * (q.slot === 'brick' ? Math.abs(sx) : us), v = q.uv[i / 3 * 2 + 1] * (q.slot === 'brick' ? sy : 1); if (g) { if (quads) { const b = Math.floor(i / 12) * 12, X = [0, 3, 6, 9].map((j) => q.pos[b + j]), Y = [1, 4, 7, 10].map((j) => q.pos[b + j]); if (i === b) c = k.int(0, 15); u = (q.pos[i] - Math.min(...X)) / (Math.max(...X) - Math.min(...X)); v = 1 - (q.pos[i + 1] - Math.min(...Y)) / (Math.max(...Y) - Math.min(...Y)); } u = (c % ac + .03 + u * .94) / ac; v = (Math.floor(c / ac) + .03 + v * .94) / ar; } p.uv.push(u, v); p.col.push(255, 255, 255, 255); }
      for (let i = 0; i < q.idx.length; i += 3) p.idx.push(k0 + q.idx[i], k0 + q.idx[i + (flip ? 2 : 1)], k0 + q.idx[i + (flip ? 1 : 2)]);
    }
  });
}
// ---- tokens: module, width, family (b brick, m metal, s stone), windows for the far wall
const T = {
  '.': ['brick-plain-3', 2, 'b', 0], o: ['brick-toptrim', 2, 'b', 0], b: ['brick-bottomtrim', 2, 'b', 0], h: ['brick-halftrim', 2, 'b', 0], '-': ['brick-plain-3', 1, 'b', 0], '~': ['brick-toptrim', 1, 'b', 0],
  s: ['brick-window-square-single', 2, 'b', 1], S: ['brick-window-square-single', 3, 'b', 1], t: ['brick-window-trim-single', 2, 'b', 1], T: ['brick-window-trim', 2, 'b', 1], C: ['brick-window-curveddouble', 4, 'b', 1], D: ['brick-redwhite-doublewindow', 4, 'b', 2],
  i: ['brick-inset', 4, 'b', 0], I: ['brick-inset-window', 4, 'b', 1], J: ['brick-inset-window-curved', 4, 'b', 1], j: ['brick-inset-window-curved-small', 4, 'b', 1], M: ['metal-window', 4, 'b', 1],
  F: ['metal-fullwindow', 2, 'm', 1], H: ['metal-window-half', 2, 'm', 1], W: ['metal-firstfloor-window', 2, 'm', 1], w: ['metal-firstfloor-wall', 2, 'm', 0], p: ['metal-plain-3', 2, 'm', 0], q: ['metal-plain-3', 1, 'm', 0],
  L: ['trim-firstfloor-window-001', 2, 's', 1], l: ['trim-firstfloor-wall', 2, 's', 0], P: ['trim-plain-3', 2, 's', 0], '=': ['trim-plain-3', 1, 's', 0], R: ['trim-window', 2, 's', 1],
  d: ['doorframe-metal-single', 2, 'm', 0], e: ['doorframe-trim', 2, 's', 0], E: ['doorframe-wooden', 2, 'x', 0], '[': ['brick-90angle-l', .706, 'b', 0], ']': ['brick-90angle-r', .706, 'b', 0], '(': [null, 0], ')': [null, 0], ':': [null, 0], O: ['roof-slate-window-1', 2, 'b', 1],
};
const FILL = { b: 'brick-plain-3', B: 'brick-toptrim', m: 'metal-plain-3', s: 'trim-plain-3' }, TRIM_UV = [.02, .4, .98, .05], IRON_UV = [.02, .36, .98, .22], len = (t) => [...t].reduce((a, c) => a + T[c][1], 0);
const fit = (t, W) => { const [a, m, b] = t.split('|'); return m === undefined ? t : a + m.repeat(Math.max(1, Math.round((W - len(a) - len(b)) / len(m)))) + b; };
const family = (t) => { const n = {}; for (const c of t) if (T[c][2]) n[T[c][2]] = (n[T[c][2]] || 0) + T[c][1]; return Object.keys(n).filter((q) => q !== 'x').sort((x, y) => n[y] - n[x])[0] || 'b'; };
const COL = { brick: ['brick-cornercolumn', .23], metal: ['metal-column', .32], small: ['metal-column-small', .16], trim: ['trim-column', .36], half: ['brick-halfcolumn', .55] };
const part = (kind, i, n) => `${COL[kind][0]}-${n > 1 && i === 0 ? 'bottom' : i === n - 1 ? 'top' : 'center'}`;
// Plain metal / limestone / brick surfaces cut from the same textures as the modules
const skin = (o, f) => { const s = { m: 'q_metal', s: 'q_trim', b: 'brick', B: 'brick' }[f], t = o.map?.[s] || s; return [t, t === 'q_metal' ? { uv: IRON_UV } : t === 'q_trim' ? { uv: TRIM_UV } : {}]; };

// Row fields: t tokens (front), s tokens (sides), n floors, h floor height, glass, e edge margin, ef edge fill, cm column kind for ':', ce corner element, p projection of '( )', belt
// or b band ('cmetal' 'ctrim' 'cbrick' 'guard' 'metal1' 'base1' 'brick1') with h
const BAND = { cmetal: ['cornice-metal-center', 1, 'm', .1], ctrim: ['cornice-trim-center', 1, 's', .5], cbrick: ['cornice-brick-center', 1, 'b', 0], guard: ['trim-wall-guard', .64, 's', .12], metal1: ['metal-plain-1', 1, 'm', 0], base1: ['metal-firstfloor-wall-1', 1, 'm', .04], brick1: ['brick-plain-1', 1, 'b', 0] };
function band(k, o, W, y, r, free) {
  const [m, H, f, pr] = BAND[r.b], h = r.h || H, map = { ...o.map, ...r.map }, step = r.b === 'ctrim' ? o.cw || 2.6 : r.b === 'guard' ? 2.2 : 8, side = /^c/.test(r.b) && m.replace('-center', '');
  if (k.far) { const [s, u] = skin({ map }, f); if (pr > .3) { k.box(s, free ? -.35 : 0, y + h * .45, 0, W + (free ? .35 : 0), y + h, .4, { ...u, skip: free ? 'z' : 'zxX' }); k.quad(s, [0, y, .02], [W, y, .02], [W, y + h * .45, .02], [0, y + h * .45, .02], u); } else k.quad(s, [0, y, pr], [W, y, pr], [W, y + h, pr], [0, y + h, pr], u); return; }
  const run = (a, b) => { const n = Math.max(1, Math.round((b - a) / step)), w = (b - a) / n; for (let i = 0; i < n; i++) P(k, m, a + w * (i + .5), y, 0, { sx: w / 2, us: w / 2, sy: h / H, map }); };
  if (side && free && r.b !== 'cmetal') { P(k, side + '-l', 1, y, 0, { sy: h / H, map }); P(k, side + '-r', W - 1, y, 0, { sy: h / H, map }); if (W > 4.5) run(2, W - 2); } else if (r.b === 'cmetal' && free) run(-.1, W + .1); else run(0, W);
  if (r.b === 'guard' && free) for (const x of [-.12, W]) k.box(...((s) => [s[0], x, y, 0, x + .12, y + h, .12, { ...s[1], skip: 'z' }])(skin({ map }, 's')));
}
function row(k, o, W, y, r, side, door) {
  const party = !o.corner; if (r.k) { k[r.k](W, { slot: 'brick', trim: 'q_trim', y, floors: r.n, fh: r.h, bays: side === 'front' ? r.bays : r.side || Math.max(2, Math.round(r.bays * W / o.w)), ...r.o }); return; }
  const e = r.e ?? o.e ?? 0, h = r.h || 3, n = r.n || 1, t = fit(side !== 'front' && r.s ? r.s : r.t, W - 2 * e), sc = (W - 2 * e) / len(t), map = { ...o.map, ...r.map }, fam = family(t), banded = /[sSoijIJ]/.test(t), H = n * h;
  if (sc < .87 || sc > 1.17) if (!k.far) console.log(`  ! ${o.name} ${side}: row '${t}' stretched ${sc.toFixed(2)}`);
  if (door) { let x = e; for (const c of t) { if ('deE'.includes(c)) door.push([x + sc, y]); x += T[c][1] * sc; } }
  if (k.far) {
    const w = [...t].reduce((a, c) => a + (T[c][3] || 0), 0), [s, u] = skin({ map }, fam), big = /[MFHWL]/.test(t);
    if (!w) return k.quad(s, [0, y, 0], [W, y, 0], [W, y + H, 0], [0, y + H, 0], u); if (r.glass === 'shop') { k.quad(s, [0, y, 0], [W, y, 0], [W, y + H, 0], [0, y + H, 0], u); return k.quad('shop', [e + .3, y + .4, .03], [W - e - .3, y + .4, .03], [W - e - .3, y + H - .3, .03], [e + .3, y + H - .3, .03], { uv: [0, .5, 1, 0] }); }
    if (big) { k.quad(s, [0, y, 0], [W, y, 0], [W, y + H, 0], [0, y + H, 0], u); let x = e, g = null; const strip = (a, b, m) => k.quad('far_glass#gl', [a, y + .1, .03], [b, y + .1, .03], [b, y + H - .1, .03], [a, y + H - .1, .03], { uv: [0, n / 4, m / 4, 0] }); for (const c of t) { const w2 = T[c][1] * sc; if (T[c][3]) { if (T[c][1] === 4) strip(x + .4, x + w2 - .4, 2); else if (g) { g[1] = x + w2; g[2]++; } else g = [x, x + w2, 1]; } else if (w2 && g) { strip(g[0] + .08, g[1] - .08, g[2]); g = null; } x += w2; } if (g) strip(g[0] + .08, g[1] - .08, g[2]); return; }
    k.farWall(s, W, y, y + H, w, n, fam === 's' ? 'far_stone' : 'far_brick'); if (banded && n * h > 4) for (let i = 1; i <= n; i++) k.quad(...((q) => [q[0], [0, y + i * h - .3, .02], [W, y + i * h - .3, .02], [W, y + i * h, .02], [0, y + i * h, .02], q[1]])(skin({ map }, 's'))); return;
  }
  for (let f = 0; f < n; f++) {
    const yy = y + f * h, sy = h / 3; let x = e, z = 0, px = 0; const opt = { sy, map, glass: r.glass };
    if (e) for (const c of [e / 2, W - e / 2]) P(k, FILL[r.ef || (banded ? 'B' : fam)], c, yy, 0, { sx: e / 2, sy, map });
    for (let a = 0; a < t.length; a++) {
      const c = t[a]; let nat = T[c][1]; const m = T[c][0]; if ('.o-~pqP=h'.includes(c)) while (T[t[a + 1]]?.[0] === m) nat += T[t[++a]][1]; const w = nat * sc, cx = x + w / 2;
      if (c === '(' || c === ')') { if (banded) { const g = c === '(' ? x - .012 : x + .012, [q, v] = skin({ map }, 's'), y0 = yy + h * .889, a = [g, y0, 0], b = [g, y0, r.p ?? .6], A = [g, yy + h, 0], B = [g, yy + h, r.p ?? .6]; if (c === '(') k.quad(q, a, b, B, A, v); else k.quad(q, b, a, A, B, v); } const p = r.p ?? .6, [s, u] = skin({ map }, 'b'), a = [x, yy, 0], b = [x, yy, p]; if (c === '(') { z = p; px = x; k.quad(s, a, b, [x, yy + h, p], [x, yy + h, 0], { ...u, shade: .92 }); } else { z = 0; k.quad(s, b, a, [x, yy + h, 0], [x, yy + h, p], { ...u, shade: .92 }); const [q, v] = skin({ map }, 's'); if (f === 0 && r.lo) k.quad(q, [px, yy, 0], [x, yy, 0], [x, yy, p], [px, yy, p], { ...v, shade: .7 }); if (f === n - 1 && r.hi) { k.quad(q, [px, yy + h, p], [x, yy + h, p], [x, yy + h, 0], [px, yy + h, 0], v); } } continue; }
      if (c === ':') { const g = r.cm || 'metal', i = r.ci ? r.ci[0] + f : f, N = r.ci ? r.ci[1] : n; P(k, r.part ? `${COL[g][0]}-${r.part}` : part(g, i, N), Math.min(W - (party ? COL[g][1] : 0), Math.max(party ? COL[g][1] : 0, x)), yy, z, { sy, map }); continue; }
      if (c === '[' || c === ']') { const s = c === '[' ? 1 : -1; P(k, banded ? m.replace('brick-', 'brick-toptrim-') : m, c === '[' ? x + w / .706 : x + w - w / .706, yy, 0, { sx: w / .706, sy, map }); const [q, v] = skin({ map }, 's'); if (s > 0) { z = -.6; px = x + w; } else { z = 0; if (f === 0 && r.lo) k.quad(q, [px, yy + .02, 0], [x, yy + .02, 0], [x, yy + .02, -.6], [px, yy + .02, -.6], v); if (f === n - 1 && r.hi) k.quad(q, [px, yy + h, -.6], [x, yy + h, -.6], [x, yy + h, 0], [px, yy + h, 0], { ...v, shade: .7 }); } x += w; continue; }
      if (c === 'd' || c === 'e' || c === 'E') {
        const D = { d: 'door-2', e: 'door-1', E: 'door-3' }[c], zd = { d: -.1, e: -.15, E: -.12 }[c]; P(k, m, cx, yy, z, opt); P(k, r.dm || D, cx + .5, yy, z + zd, { sy, map: { q_metal: 'paint#door' } });
        k.quad('glass_off', [cx - .95, yy, z - .24], [cx + .95, yy, z - .24], [cx + .95, yy + 2.97 * sy, z - .24], [cx - .95, yy + 2.97 * sy, z - .24], { uv: k.cell('glass_off', 11, .1) });
      } else P(k, m, cx, yy, z, { ...opt, sx: w / (T[c][1] === 4 ? 4 : 2), us: '.o-~pqP=h'.includes(c) ? nat / 2 : 1 });
      x += w;
    }
    if (r.belt) k.box(...((s) => [s[0], 0, yy + h - .12, 0, W, yy + h + .1, .1, { ...s[1], skip: 'z' }])(skin({ map }, 's')));
  }
}
// Corner elements: brick piers, cast iron or stone columns, quoins; runs of rows with the same `ce` get base, shaft and capital
function corners(k, o, W, rows, ends, party) {
  if (k.far) return; for (let a = 0; a < rows.length;) {
    const c = rows[a].ce; let b = a; while (b < rows.length && rows[b].ce === c) b++; if (!c) { a = b; continue; }
    const y0 = rows[a].y, y1 = rows[b - 1].y + rows[b - 1].H, n = Math.max(1, Math.round((y1 - y0) / 3)), h = (y1 - y0) / n, q = c === 'quoin' || c === 'toothed', inset = party ? (q ? .15 : COL[c][1]) : 0, map = { ...o.map, ...rows[a].map };
    for (const E of ends) for (let i = 0; i < n; i++) { if (c === 'brick' && n > 3 && i > 0 && i < n - 1) { if (i === 1) P(k, part(c, 1, n), E ? W - inset : inset, y0 + h, 0, { sy: h * (n - 2) / 3, map, ry: E ? 0 : -Math.PI / 2 }); continue; } const x = E ? W - inset : inset, O = { sy: h / 3, map }; if (q) P(k, c === 'quoin' ? 'brick-column-trimbricks' : 'brick-column-redbricks', x, y0 + i * h, 0, { ...O, sx: E ? -1 : 1 }); else P(k, part(c, i, n), x, y0 + i * h, 0, { ...O, ry: c === 'brick' && !E ? -Math.PI / 2 : 0 }); }
    if (c === 'brick' && b === rows.length && o.cap !== false) for (const E of ends) P(k, 'brick-cornercolumn-cap', E ? W - inset : inset, y1 - 2, 0, { sy: 1.0, map, ry: E ? 0 : -Math.PI / 2 });
    a = b;
  }
}
// Sloping slate top floor on the street sides, dormers from tokens: '.' slate, 'O' dormer
function mansard(k, o, H, party) {
  const { w, d } = o, c = o.top.trim === false ? 'roof-slate-' : 'roof-slatecornice-', Y = H + 2.8, map = o.map || {}, h = .3; if (k.far) { k.mansard({ w: party ? w - .6 : w, d: party ? d + 1 : d, y: H, h: 3, inset: 1 }); } else {
    const run = (W, t, a, b) => { const g = fit(t, W - a - b), s = (W - a - b) / (g.length * 2); [...g].forEach((q, i) => P(k, c + (q === 'O' ? 'window-1' : 'center'), a + (i + .5) * 2 * s, H, 0, { sx: s, map })); };
    k.sides({ w, d, only: party ? ['front'] : ['front', 'right', 'left'] }, (W, s) => { if (s === 'front') run(W, o.top.t, party ? h : 2, party ? h : 2); else run(W, o.top.s || o.top.t, s === 'right' ? 2 : 0, s === 'right' ? 0 : 2); });
    if (!party) { P(k, c + 'corner', -w / 2 + 1, H, 0, { map }); P(k, c + 'corner', w / 2, H, -1, { ry: Math.PI / 2, map }); }
  }
  const x0 = party ? -w / 2 + h : -w / 2 + 2, x1 = -x0; k.quad('tar', [x0, Y, -2], [x1, Y, -2], [x1, Y, -d], [x0, Y, -d]);
  if (party) k.sides({ w, d, only: ['back'] }, (W) => { if (k.far) return k.blank('brick', W, H, H + 3.2); k.punched(W, { slot: 'brick', y: H, floors: 1, fh: 3.2, bays: Math.max(2, Math.round(W / 4.5)), ww: 1.05, wh: 1.6, sill: .8, lintel: 'none', trim: 'concrete', detail: 1 }); k.quad('brick', [W - .3, H + 2.8, -.2], [.3, H + 2.8, -.2], [.3, H + 3.2, -.2], [W - .3, H + 3.2, -.2]); k.quad('concrete', [0, H + 3.2, 0], [W, H + 3.2, 0], [W - .3, H + 3.2, -.2], [.3, H + 3.2, -.2]); });
  if (party) for (const s of [-1, 1]) { const a = s < 0 ? -w / 2 : w / 2 - h; k.box('brick', a, H, -d, a + h, H + 3.5, 0, { skip: 'y' }); k.box(...((q) => [q[0], a - (s < 0 ? 0 : .04), H + 3.5, -d, a + h + (s < 0 ? .04 : 0), H + 3.6, .02, { ...q[1], skip: 'y' }])(skin(o, 's'))); }
  else k.sides({ w, d, only: ['back'] }, (W) => { k.quad('brick', [0, H, 0], [W, H, 0], [W - 1, H + 3, 0], [1, H + 3, 0]); k.quad('brick', [W - 1, H + 2.8, -.02], [1, H + 2.8, -.02], [1, H + 3, -.02], [W - 1, H + 3, -.02]); }); return Y;
}
// Dark wall just behind the modules: hairline seams between them show this instead of sky and leak no light
const shell = (k, w, d, H, only, t) => k.sides({ w, d, only }, (W) => k.quad('brick', [t, 0, -t], [W - t, 0, -t], [W - t, H, -t], [t, H, -t], { shade: .25 }));
// ---- one building
const BR2 = (a, b) => ['[', '('].some((c) => a?.t?.includes(c) && b.t?.includes(c));   // the recess or bay goes on in the next row
function make(name, o) {
  const party = !o.corner, floors = o.floors ?? o.rows.reduce((a, r) => a + (r.t || r.k ? r.n || 1 : 0), 0) + (o.top?.t ? 1 : 0); o.name = 'dt_' + name;
  return {
    name: 'dt_' + name, w: o.w, d: o.d, floors, tags: o.tags, attached: party, corner: !party, weight: o.weight ?? 1, ways: o.ways,
    build(k) {
      const { w, d } = o; let y = 0; const rows = o.rows.map((r, i) => { const H = r.b ? r.h || BAND[r.b][1] : (r.n || 1) * (r.h || 3), q = { ...r, y, H, lo: !BR2(o.rows[i - 1], r), hi: !BR2(o.rows[i + 1], r) }; y += H; return q; }), H = y, doors = [], m0 = stat.mod;
      const street = (W, s) => { for (const r of rows) if (r.b) band(k, o, W, r.y, r, !party); else row(k, o, W, r.y, r, s, s === 'front' ? doors : null); };
      k.sides({ w, d }, (W, s) => {
        if (s === 'front') { street(W, s); corners(k, o, W, rows, [0, 1], party); }
        else if (s !== 'back' && !party) { street(W, s); corners(k, o, W, rows.map((r) => (r.ce === 'quoin' ? { ...r, ce: 0 } : r)), [s === 'right' ? 1 : 0], false); }
        else if (s !== 'back') k.blank('brick', W, 0, H);
        else if (o.backGrid) k.gridwall(W, { slot: 'brick', y: 0, floors, fh: H / floors, bays: Math.round(W / 3), pier: 1.5, sh: 1.2, depth: .25, glass: 'glass_res', mull: 0 }); else { const n = Math.max(1, floors - (o.top?.t ? 1 : 0)), b = o.back || Math.max(2, Math.round(W / 4.5)); k.punched(W, { slot: 'brick', y: 0, floors: n, fh: H / n, bays: b, ww: 1.05, wh: Math.min(1.7, H / n * .55), sill: .9, lintel: n * b > 16 ? 'none' : 'flat', trim: 'concrete', detail: n * b > 24 ? 0 : 1, win: 'sash', ac: o.ac || 0, skip: (i, f) => f === 0 && i === b - 1 }); if (!k.far) k.at(W - W / b / 2, 0, 0, 0, () => k.door(0, .02, .01, 1.05, 2.15, { col: '#4a4d49', panels: false })); }
      });
      if (!k.far) shell(k, w, d, H, party ? ['front'] : ['front', 'right', 'left'], rows.some((r) => r.t?.includes('[')) ? 1 : .32);
      let R = H; const top = o.top || { b: 'cbrick' };
      if (top.t) R = mansard(k, o, H, party); else {
        const h = top.h || 1, O = H + h; R = H + .1; k.sides({ w, d }, (W, s) => {
          const st = s === 'front' || (!party && s !== 'back'), [c, u] = skin({ map: { ...o.map, ...top.map } }, top.b === 'cbrick' ? 'b' : top.b === 'cmetal' ? 'm' : 's'); if (st) band(k, o, W, H, top, !party); else k.blank('brick', W, H, O);
          if (k.far) return k.quad('brick', [W - .3, R, -.3], [.3, R, -.3], [.3, O, -.3], [W - .3, O, -.3]); k.quad('brick', [W - .4, R, -.4], [.4, R, -.4], [.4, O, -.4], [W - .4, O, -.4], { shade: .85 }); if (top.b !== 'cbrick' || !st) k.quad(st ? c : 'concrete', [0, O, st ? -.08 : 0], [W, O, st ? -.08 : 0], [W - .4, O, -.4], [.4, O, -.4], st ? u : {});
        });
        k.quad('tar', [-w / 2 + .02, R, -.02], [w / 2 - .02, R, -.02], [w / 2 - .02, R, -d + .02], [-w / 2 + .02, R, -d + .02]);
      }
      const c = (o.clutter || ['bulkhead', 'hvac', 'vents']).filter((n) => !k.far || n !== 'hvac'); if (c.length) k.clutter({ w: w - (top.t && !party ? 5 : 1.6), d: d - 4, z: -2.4, y: R, want: c }); if (!k.far) for (const [x, z] of o.ac2 || []) P(k, 'prop-acunit', x, R + .02, z);
      if (o.extra) o.extra(k, { w, d, H, R, doors, rows, M: (...a) => P(k, ...a) }); if (process.env.V && !k.far) { let t = 0; for (const p of k.prims.values()) t += p.idx.length / 3; console.log(`${o.name.padEnd(28)} ${t} tris, ${Math.round((stat.mod - m0) / t * 100)}% modules`); if (process.env.V > 1) console.log(Object.entries(stat).filter(([n]) => n !== 'mod').sort((a, b) => b[1] - a[1]).slice(0, 9).map((e) => e.join(' ')).join(', ')); for (const n of Object.keys(stat)) if (n !== 'mod') delete stat[n]; }
    },
  };
}
// ---- street furniture of a building
const stairs = (k, M, x, y = 1.01) => { if (k.far) { k.box('concrete', x - 1, 0, 0, x + 1, y * .7, 1.6, { skip: 'zy' }); return; } M('stairs-entrance-concrete', x, 0, .7, { sy: y / 1.01 }); k.box('concrete', x - 1, 0, 0, x + 1, y, .7, { skip: 'zZy' }); M('stairs-rails-metal', x, 0, .7, {}); };
const bollards = (k, M, xs, z = 1.7) => xs.forEach((x) => M('prop-bollard', x, 0, z));
const canopy = (k, x, y, w, L, col) => { k.box('paint', x - w / 2, y, 0, x + w / 2, y + .32, L, { col, skip: 'z' }); if (!k.far) for (const s of [-1, 1]) k.cyl('metal', x + s * (w / 2 - .12), 0, L - .12, .045, y, .045, 6, { col: '#b89a5c' }); };
const sign = (k, id, x, y, L, z = .12) => k.signboard(id, x, y, z, L);
const BR = { red: '#a4705c', deep: '#8d5f4e', tan: '#b98d6f', buff: '#cdb898', white: '#d8d3c8', brown: '#7d6a5f', coal: '#6f6a68', sand: '#b7a07f' }, ST = { lime: '#d9cfb8', grey: '#cfc8bb', brown: '#96745c', granite: '#b9b4aa', white: '#e6e2d8' };
const DOOR = { red: '#33261d', deep: '#23372f', tan: '#4a2320', buff: '#27323f', white: '#5b2a24', brown: '#2c3b33', coal: '#6b2a22', sand: '#2f3f39' }, way = (b, t, x = {}) => ({ brick: BR[b] || b, q_trim: ST[t] || t, 'paint#door': DOOR[b] || '#33261d', concrete: '#b9b4aa', gl: '#a3abb1', ...x });

// ---- the catalogue
const C = [], add = (name, o) => C.push(make(name, o)), RED = way('red', 'lime'), IRON = { q_metal: 'paint#iron', q_trim: 'paint#iron', brick: 'paint#iron' }, iron = (c, b = 'red') => way(b, 'lime', { 'paint#iron': c, 'paint#door': '#2b2f2c' });
const G = (t, s, x = {}) => ({ t, s, glass: 'shop', h: 3.2, ...x }), side = (k, w, fn) => k.at(w / 2, 0, 0, Math.PI / 2, fn), mode = (c) => ({ map: { q_metal: 'paint#iron' }, c });
// Corner blocks
add('corner_arch', { w: 16, d: 16, corner: true, tags: ['loft', 'corner_store'], e: 2, clutter: ['bulkhead', 'tank', 'vents'], ways: [RED, way('tan', 'lime'), way('coal', 'grey')],
  rows: [G('WWdWWW', '|W|', { ce: 'brick' }), { b: 'cmetal', ce: 'brick' }, { t: '|C|', n: 3, h: 3.2, ce: 'brick' }, { b: 'cmetal', h: .7, ce: 'brick' }, { t: '|j|', ce: 'brick' }], top: { b: 'cmetal' },
  extra(k, { w }) { sign(k, 0, -1, 3.7, 5.6); k.awning(-5.8, -2.2, 3.1, 1.2, '#2f5a45'); side(k, w, () => sign(k, 0, 8, 3.7, 4.6)); } });
add('corner_quoin', { w: 12, d: 16, corner: true, tags: ['core_low', 'prewar_apt'], e: 1, ways: [RED, way('buff', 'white'), way('deep', 'brown')],
  rows: [{ t: 'LLeLLL', s: '|L|', e: 0, h: 3.4, ce: 'trim' }, { b: 'guard' }, { t: 't.t.t', s: 't|..t|', n: 3, h: 3.2, ce: 'quoin' }], top: { b: 'ctrim' }, extra(k) { sign(k, 53, 3.4, 3.72, 3.4, .13); } });
add('corner_mansard', { w: 20, d: 16, corner: true, tags: ['hotel', 'prewar_apt'], e: 1, ways: [RED, way('white', 'grey'), way('brown', 'lime')],
  rows: [{ t: 'LLLLeLLLLL', s: '|L|', e: 0, h: 3.4, ce: 'trim' }, { b: 'guard' }, { t: 'T.T.T.T.T', s: 'T..T..T', h: 3.3, n: 1, ce: 'quoin' }, { t: 'S|S|', s: '|S|', n: 2, ce: 'quoin' }], top: { t: 'O.O..O.O', s: '.O...O.' }, clutter: ['bulkhead', 'vents', 'skylight'],
  extra(k, { doors, M }) { const x = doors[0][0] - 10; canopy(k, x, 2.95, 3.4, 2.6, '#1d3a2c'); bollards(k, M, [x - 2.8, x + 2.8], 2.3); sign(k, 40, x, 3.75, 4.2, .14); } });
add('corner_iron', { cw: 3.6, w: 20, d: 16, corner: true, tags: ['loft'], map: IRON, weight: 1.2, ways: [iron('#d9d4c4'), iron('#8fa39a'), iron('#c9b48f'), iron('#5f6a70')], clutter: ['bulkhead', 'tank', 'vents'],
  rows: [G(':WW:WW:Wd:WW:WW:', '|:WW|:', { h: 3.5, cm: 'metal' }), { b: 'cmetal', h: .9 }, ...[0, 1, 2, 3].flatMap((i) => [{ t: ':FF:FF:FF:FF:FF:', s: '|:FF|:', h: 3.1, glass: 'glass_off', cm: 'small', part: 'center' }, { b: 'cmetal', h: .55 }])], top: { b: 'ctrim' }, extra(k, { w }) { sign(k, 51, 0, 3.95, 6); side(k, w, () => sign(k, 51, 6, 3.95, 5)); } });
add('corner_deli', { w: 10, d: 12, corner: true, tags: ['corner_store', 'core_low', 'tenement'], weight: 2, e: 1, ways: [RED, way('sand', 'lime'), way('brown', 'grey')],
  rows: [G('WdWWW', '|W|', { e: 0 }), { b: 'metal1', h: .85 }, { t: 's~s~s', s: 's|os|', n: 2, h: 3.1 }], top: { b: 'cbrick' }, clutter: ['vents', 'hvac'],
  extra(k, { w, H }) { sign(k, 0, 0, 3.65, 5.4, .02); k.awning(-4.8, -3.1, 3.1, 1.1, '#9c2f2a'); k.awning(-.9, 4.8, 3.1, 1.1, '#9c2f2a'); side(k, w, () => { k.awning(.2, 5.8, 3.1, .85, '#9c2f2a'); sign(k, 13, 9, 3.65, 4, .02); }); } });
add('corner_factory', { w: 24, d: 20, corner: true, tags: ['loft'], e: 1, ways: [way('deep', 'grey'), way('sand', 'grey'), way('coal', 'grey')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [{ t: 'MMMdMM', s: 'M|M|.', h: 3.4, ce: 'brick', glass: 'glass_off' }, { b: 'cmetal', h: .5, ce: 'brick' }, { t: 'MMM.MM', s: 'M|M|.', n: 4, h: 3.3, ce: 'brick', glass: 'glass_off' }], top: { b: 'cbrick' }, extra(k, { doors, M }) { sign(k, 61, 0, 3.72, 6); bollards(k, M, [-1.5 + doors[0][0] - 12, 1.5 + doors[0][0] - 12], 1.4); } });
add('corner_inset', { w: 24, d: 16, corner: true, tags: ['core_low', 'loft'], e: 2, ways: [RED, way('tan', 'white'), way('coal', 'lime')],
  rows: [G(':WWW:WWd:WWWW:', '|W|', { e: 2, ce: 'brick', cm: 'small' }), { b: 'cmetal', h: .9, ce: 'brick' }, { t: '|J|', s: '|J|', h: 3.2, ce: 'brick' }, { t: '|I|', h: 3.2, ce: 'brick' }, { t: '|j|', ce: 'brick' }], top: { b: 'cbrick' }, extra(k) { sign(k, 51, -4.5, 3.65, 6); sign(k, 23, 4.5, 3.65, 4.6); } });
add('corner_blocks', { w: 16, d: 20, corner: true, tags: ['prewar_apt', 'core_low'], cw: 3, ways: [RED, way('buff', 'lime'), way('deep', 'white')],
  rows: [{ t: 'LLLeLLLL', s: '|L|', h: 3.4, ce: 'trim' }, { b: 'guard' }, { t: '|D|', s: 'D|so|D', h: 3.2 }, { t: '|ss|', s: 'ss|S|ss', n: 2, h: 3.1 }], top: { b: 'ctrim' }, clutter: ['bulkhead', 'hvac', 'vents'], extra(k, { doors, M }) { const x = doors[0][0] - 8; sign(k, 34, 4, 3.72, 4, .14); bollards(k, M, [x - 1.4, x + 1.4]); } });
add('corner_bays', { w: 16, d: 16, corner: true, tags: ['prewar_apt', 'tenement'], e: 1, cw: 3, ways: [RED, way('tan', 'lime'), way('brown', 'white')],
  rows: [G('WWWdWWWW', '|W|', { e: 0 }), { b: 'cmetal', h: .8 }, { t: 's(ss)o(ss)s', n: 3, h: 3.1, p: .8 }, { t: 'sssosss', h: 3.1 }], top: { b: 'ctrim' }, extra(k, { w }) { sign(k, 24, -3.5, 3.6, 5); sign(k, 19, 4, 3.6, 5); side(k, w, () => sign(k, 24, 4, 3.6, 5)); } });
add('corner_hotel', { w: 24, d: 16, corner: true, tags: ['hotel', 'prewar_apt'], e: 1, cw: 3.6, weight: .7, ways: [way('buff', 'lime'), RED, way('brown', 'grey')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [{ t: 'LLLLLeLLLLLL', s: 'PLLPPLLP', e: 0, h: 3.45, ce: 'trim' }, { t: 'PLPLPLPLPLPL', s: 'PLPPPPLP', e: 0, h: 3.2, ce: 'trim', belt: 1 }, { t: 'T.|T.|T', s: 'T..T..T', h: 3.3 }, { t: '|S|', n: 3, h: 3.1 }], top: { b: 'ctrim' },
  extra(k, { doors, M }) { const x = doors[0][0] - 12; k.box('paint', x - 2.4, 3.3, 0, x + 2.4, 3.8, 2.8, { col: '#6b1f22', skip: 'z' }); if (!k.far) for (const s of [-1, 1]) k.cyl('metal', x + s * 2.1, 0, 2.6, .06, 3.3, .06, 8, { col: '#c8a860' }); sign(k, 39, x, 3.55, 4, 2.7); bollards(k, M, [x - 3, x + 3], 2.4); k.bladeSign(39, 9.6, 8, 7); } });
add('corner_bank', { w: 16, d: 16, corner: true, tags: ['core_low', 'civic'], e: 1, weight: .7, ways: [way('buff', 'lime'), way('white', 'grey'), way('sand', 'brown')],
  rows: [{ t: ':LL:LeL:LL:', s: ':LL:LLL:LL:', h: 3.6, cm: 'trim', part: 'bottom', ef: 's' }, { t: ':RR:PRP:RR:', s: ':RR:PPP:RR:', h: 3.2, cm: 'trim', part: 'top', ef: 's' }, { b: 'ctrim' }, { t: 'PRRPRRP', s: 'PRPPPRP', h: 3, ef: 's' }], top: { b: 'guard', h: .9 }, clutter: ['hvac', 'skylight', 'vents'], extra(k, { M }) { sign(k, 8, 0, 7.15, 6, .54); } });
add('corner_saloon', { w: 8, d: 16, corner: true, tags: ['restaurant', 'corner_store'], e: 1, weight: 1.2, ways: [RED, way('deep', 'brown'), way('buff', 'white')], clutter: ['vents'],
  rows: [G('WEWW', '|W|', { e: 0, h: 3.3 }), { b: 'cmetal', h: .7 }, { t: 'TTT', s: 'T|.T|', h: 3.2 }], top: { t: 'OO', s: '.O.O.O.' }, extra(k, { w }) { sign(k, 20, 1, 3.62, 4.8); side(k, w, () => { sign(k, 20, 5, 3.62, 4.8); k.awning(9, 15.8, 3.2, .85, '#28452f'); }); k.bladeSign(20, 3.6, 4.4, 2.6, { col: '#28452f' }); } });
add('corner_loft', { w: 24, d: 20, corner: true, tags: ['loft'], e: 2, map: { q_metal: 'paint#iron' }, ways: [iron('#2f3b36', 'deep'), iron('#cfc8b4', 'red'), iron('#3a4652', 'sand')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [G('WWWWdWWWWW', '|W|', { ce: 'brick', h: 3.45 }), { b: 'cmetal', h: .8, ce: 'brick' }, { t: '|M|', n: 2, h: 3.4, ce: 'brick' }, { t: '|C|', h: 3.3, ce: 'brick' }], top: { b: 'cmetal' }, extra(k, { w }) { sign(k, 26, -5, 3.85, 5); sign(k, 14, 5, 3.85, 5); side(k, w, () => sign(k, 14, 12, 3.85, 5)); } });
add('corner_court', { w: 24, d: 18, corner: true, tags: ['prewar_apt'], e: 1, cw: 3.6, ways: [RED, way('tan', 'white'), way('coal', 'grey')], clutter: ['bulkhead', 'tank', 'vents'],
  rows: [{ t: 'LPL=PPeP=PLPL', s: 'P|LP|', e: 0, h: 3.4, ce: 'trim', belt: 1 }, { t: 'SS[SSS]SS', s: '|S|', n: 5, h: 3.1 }], top: { b: 'ctrim' }, extra(k, { doors, M }) { const x = doors[0][0] - 12; canopy(k, x, 2.95, 3, 2.5, '#20392d'); bollards(k, M, [x - 2.6, x + 2.6], 2.3); } });
// Attached mid-block buildings
add('mid_tenement_a', { w: 8, d: 18, tags: ['tenement', 'core_low'], weight: 2, ac: .3, ways: [RED, way('deep', 'brown'), way('sand', 'lime')],
  rows: [G('WWdW'), { b: 'cmetal', h: .8 }, { t: 's~s~s', n: 4, h: 3.1, e: .1 }], top: { b: 'ctrim' }, extra(k) { sign(k, 2, -1, 3.6, 4.6); k.fireEscape(0, 7.15, 3, 3.1, 3.2); } });
add('mid_tenement_b', { w: 10, d: 20, tags: ['tenement', 'prewar_apt'], weight: 2, e: 1, ac: .3, ways: [way('deep', 'brown'), RED, way('buff', 'lime')],
  rows: [{ b: 'base1' }, { t: 'sEss', h: 3.1 }, { t: 't.tt', n: 1, h: 3.2 }, { t: 'soss', n: 3, h: 3 }, { t: '~jj~', e: 0 }], top: { b: 'cmetal' }, extra(k, { doors, M }) { stairs(k, M, doors[0][0] - 5); if (!k.far) k.acUnit(1, 8.2); } });
add('mid_iron_a', { w: 8, d: 24, tags: ['loft', 'shop_row'], map: IRON, weight: 1.5, ways: [iron('#e0dccf'), iron('#7f9488'), iron('#b9a27e'), iron('#4c565c')],
  rows: [G(':WWdW:', null, { h: 3.5, cm: 'metal' }), { b: 'cmetal', h: .9 }, ...[0, 1, 2, 3].flatMap((i) => [{ t: ':H:H:H:H:', h: 3.2, cm: 'small', part: i === 3 ? 'top' : 'bottom' }, { b: 'cmetal', h: .5 }])], top: { b: 'ctrim' }, extra(k) { sign(k, 26, 0, 3.95, 5); k.bladeSign(47, 3.6, 5, 2.4, { col: '#22313a' }); } });
add('mid_iron_b', { w: 16, d: 24, tags: ['loft'], map: { ...IRON, q_metal: 'paint#frame' }, clutter: ['bulkhead', 'tank', 'vents'], ways: [iron('#d6cfba'), iron('#a9b3a6'), iron('#c7a98a'), iron('#8d9aa3')].map((w) => ({ ...w, 'paint#frame': '#2e3432' })),
  rows: [G(':WW:WWdW:WW:', null, { h: 3.5, cm: 'metal', map: { q_metal: 'paint#iron' } }), { b: 'ctrim', h: .9 }, ...[0, 1, 2, 3, 4].flatMap((i) => [{ t: ':C:C:C:C:', h: 3.2, e: .5, cm: 'half', part: i === 0 ? 'bottom' : i === 4 ? 'top' : 'center' }, ...(i % 2 ? [{ b: 'cmetal', h: .5, map: { q_metal: 'paint#iron' } }] : [])])], top: { b: 'ctrim' }, extra(k) { sign(k, 51, -3, 3.9, 6, .5); } });
add('mid_arch', { w: 12, d: 22, tags: ['loft', 'core_low'], e: 0, weight: 1.5, ways: [RED, way('brown', 'grey'), way('tan', 'lime')],
  rows: [{ b: 'base1', ce: 'brick' }, { t: 'qwwdwwq', h: 3.1, ce: 'brick' }, { b: 'cmetal', h: .5, ce: 'brick' }, { t: '|C|', n: 3, h: 3.2, ce: 'brick' }, { b: 'cmetal', h: .5, ce: 'brick' }, { t: '|j|', ce: 'brick' }], top: { b: 'cmetal' }, extra(k, { M }) { stairs(k, M, 0); sign(k, 53, -3.6, 3.6, 3, .06); } });
add('mid_mansard', { w: 10, d: 16, tags: ['core_low', 'restaurant', 'townhouse'], e: 1, weight: 1.5, ways: [RED, way('white', 'white'), way('deep', 'lime')], clutter: ['vents', 'skylight'],
  rows: [{ t: 'LLeLL', e: 0, h: 3.4, glass: 'shop' }, { b: 'guard' }, { t: 'T.TT', h: 3.3, ce: 'quoin' }, { t: 't.tt', h: 3.1, ce: 'quoin' }], top: { t: 'O.OO' }, extra(k) { k.awning(-4.7, -1.2, 3.2, 1.2, '#7a2230'); k.awning(1.2, 4.7, 3.2, 1.2, '#7a2230'); k.bladeSign(30, 4.2, 4.6, 2.4, { col: '#7a2230' }); } });
add('mid_court', { w: 20, d: 20, tags: ['prewar_apt'], e: 1, weight: 1.5, ways: [way('tan', 'lime'), RED, way('coal', 'grey')], clutter: ['bulkhead', 'tank', 'vents'],
  rows: [{ t: 'LLLPePLLLL', e: 0, h: 3.4 }, { b: 'guard' }, { t: 'tt[t.t.t]tt', h: 3.2 }, { t: 'ss[SSS]ss', n: 5, h: 3 }, { t: 'tt[t.t.t]tt', h: 3.2 }], top: { b: 'ctrim' }, extra(k, { doors, M }) { const x = doors[0][0] - 10; canopy(k, x, 2.95, 2.8, 2.6, '#2a2f45'); bollards(k, M, [x - 2.5, x + 2.5], 2.3); } });
add('mid_doublebay', { w: 16, d: 18, tags: ['prewar_apt', 'tenement'], weight: 1.5, ways: [RED, way('buff', 'white'), way('brown', 'brown')], clutter: ['bulkhead', 'vents', 'skylight'],
  rows: [{ b: 'base1' }, { t: 'tt.Ettt.', h: 3.2 }, { t: '-(TT)T.(TT)-', n: 1, h: 3.3, p: .9 }, { t: '~(ss)so(ss)~', n: 3, h: 3.1, p: .9 }, { t: '-tt.t.tt-', h: 3.1 }], top: { b: 'ctrim' }, extra(k, { doors, M }) { stairs(k, M, doors[0][0] - 8); } });
add('mid_hotel', { w: 20, d: 20, tags: ['hotel'], e: 1, weight: .8, ways: [way('buff', 'lime'), RED, way('white', 'grey')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [{ t: ':LLL:LeL:LLL:', e: 1, ef: 's', h: 3.6, cm: 'trim', part: 'top' }, { b: 'ctrim', h: .8 }, { t: 'T.T.T.T.T', h: 3.3, ce: 'quoin' }, { t: '|S|', n: 5, h: 3.05, ce: 'quoin' }], top: { t: '|O.|O' },
  extra(k, { M }) { k.box('paint', -2.6, 3.3, 0, 2.6, 3.8, 2.9, { col: '#24382f', skip: 'z' }); sign(k, 40, 0, 3.55, 4, 2.8); bollards(k, M, [-3, 3], 2.5); k.bladeSign(40, 8.6, 7, 8, { col: '#24382f' }); } });
add('mid_inset', { w: 24, d: 20, tags: ['core_low', 'shop_row'], weight: 1.2, ways: [RED, way('sand', 'white'), way('coal', 'grey')],
  rows: [G(':WWWd:WWdW:WdWW:', null, { cm: 'metal' }), { b: 'cmetal', h: .9 }, { t: '|J|', h: 3.2 }, { t: '|I|', h: 3.2 }, { t: '|j|' }], top: { b: 'ctrim' }, extra(k) { sign(k, 3, -8, 3.65, 5.4); sign(k, 16, 0, 3.65, 5.4); sign(k, 21, 8, 3.65, 5.4); k.awning(4.4, 9.4, 3.1, 1.2, '#7b2d26'); } });
add('mid_limestone', { w: 12, d: 20, tags: ['core_low', 'townhouse', 'prewar_apt'], weight: 1.2, ways: [way('buff', 'lime'), way('red', 'brown'), way('white', 'grey')], ef: 's',
  rows: [{ t: 'LLLeLL', h: 3.5, glass: 'shop' }, { b: 'guard' }, ...[[':LL:LL:LL:', 'bottom', 3.3], [':RR:RR:RR:', 'center', 3.2], [':RR:RR:RR:', 'top', 3.1]].map(([t, part, h]) => ({ t, h, cm: 'trim', part, e: .5, ef: 's' })), { b: 'ctrim', h: .8 }, { t: 'PRPPRP' }], top: { b: 'guard', h: .8 }, extra(k) { sign(k, 8, 3.5, 3.82, 4, .13); } });
add('mid_taxpayer', { w: 30, d: 16, tags: ['shop_row', 'core_low'], cw: 3, ways: [RED, way('tan', 'lime'), way('brown', 'white')],
  rows: [G('WdW:WWd:WWd:WdW:WWd', null, { cm: 'small' }), { b: 'cmetal', h: .9 }, { t: '-|j|-' }, { t: '~|ss|~', h: 3 }], top: { b: 'cbrick' }, clutter: ['hvac', 'vents', 'bulkhead'], extra(k) { [1, 5, 12, 22, 29].forEach((id, i) => sign(k, id, -12 + i * 6, 3.65, 4.8)); k.awning(-14.8, -9.2, 3.1, 1.2, '#2c5a3f'); k.awning(3.2, 8.8, 3.1, 1.2, '#8c2a24'); } });
add('mid_studio', { w: 12, d: 18, tags: ['loft', 'townhouse'], weight: 1.2, map: { q_metal: 'paint#iron' }, ways: [iron('#28302e', 'red'), iron('#d4cdbb', 'deep'), iron('#38505a', 'sand')], clutter: ['skylight', 'vents'],
  rows: [{ t: 'WEWWWd', glass: 'shop', h: 3.4 }, { b: 'cmetal', h: .7 }, { t: '|D|', h: 3.2 }, { t: '|ss|', h: 3.1 }, { b: 'cmetal', h: .5 }, { t: '|F|', h: 3.4 }], top: { b: 'cbrick', h: .8 }, extra(k) { sign(k, 30, -2, 3.75, 5); } });
// Taller hybrids: modules at the street and the crown, kit walls between
add('hybrid_prewar', { w: 20, d: 20, corner: true, tags: ['core_mid', 'prewar_apt'], e: 1, cw: 3.6, floors: 12, backGrid: true, ways: [way('tan', 'lime'), RED, way('buff', 'white')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [{ t: 'LLLLeLLLLL', s: 'P|LLP|', e: 0, h: 3.5, ce: 'trim', belt: 1 }, { t: 'T.T.T.T.T', s: 'T...T...T', n: 1, h: 3.3 }, { t: '|S|', h: 3.1 }, { k: 'punched', n: 7, h: 3.1, bays: 5, side: 5, o: { ww: 1.05, wh: 1.65, sill: .85, detail: 0, lintel: 'none', margin: .2, win: 'sash' } }, { b: 'cmetal', h: .5, map: { q_metal: 'q_trim' } }, { t: '|S|', h: 3.1, n: 2 }], top: { b: 'ctrim' }, extra(k, { doors }) { const x = doors[0][0] - 10; canopy(k, x, 3, 3.2, 2.8, '#1f3b2e'); } });
add('hybrid_office', { w: 24, d: 16, corner: true, tags: ['core_mid', 'chi_mid'], e: 0, cw: 3.4, floors: 14, backGrid: true, map: { q_metal: 'paint#iron' }, ways: [iron('#4b5047', 'buff'), iron('#3c3a37', 'red'), iron('#5a6266', 'white')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [G('WWWWWdWWWWWW', '|W|', { h: 3.5, ce: 'metal' }), { b: 'cmetal', h: .9 }, { t: '|M|', n: 2, h: 3.4, glass: 'glass_off' }, { b: 'cmetal', h: .5 }, { k: 'gridwall', n: 9, h: 3.4, bays: 6, side: 4, o: { pier: 1.2, cornerPier: .6, sh: 1.1, depth: .3, mull: 2, glass: 'glass_off', span: 'brick' } }, { b: 'cmetal', h: .5 }, { t: '|C|', n: 1, h: 3.4, glass: 'glass_off' }, { t: '|M|', n: 1, h: 3.3, glass: 'glass_off' }], top: { b: 'cmetal' }, extra(k) { sign(k, 8, -6, 3.95, 6); sign(k, 23, 6, 3.95, 5); } });
add('hybrid_mansard', { w: 16, d: 20, corner: true, tags: ['hotel', 'core_mid'], e: 1, floors: 11, backGrid: true, ways: [way('buff', 'lime'), RED, way('white', 'grey')], clutter: ['bulkhead', 'vents'],
  rows: [{ t: 'LLLeLLLL', s: '|L|', e: 0, h: 3.5, ce: 'trim', belt: 1 }, { t: 'T.T.T.T', s: 'T...T...T', h: 3.3 }, { t: '|S|', h: 3.1 }, { k: 'punched', n: 6, h: 3.1, bays: 5, side: 6, o: { ww: 1.1, wh: 1.75, sill: .8, detail: 0, lintel: 'none', win: 'sash' } }, { b: 'guard' }, { t: '|S|', h: 3.1 }], top: { t: '.O..O.', s: '|..O|' }, extra(k) { k.bladeSign(39, 7.2, 9, 8); canopy(k, -1, 3.05, 3.6, 2.8, '#5e1d22'); } });
add('hybrid_loft', { w: 24, d: 16, corner: true, tags: ['core_mid', 'loft'], e: 2, floors: 10, backGrid: true, ways: [way('coal', 'grey'), way('deep', 'lime'), way('sand', 'grey')], clutter: ['bulkhead', 'tank', 'hvac', 'vents'],
  rows: [G('WWWWWWdWWW', '|W|', { ce: 'brick', h: 3.4 }), { b: 'cmetal', h: .9, ce: 'brick' }, { t: '|C|', n: 1, h: 3.3, ce: 'brick' }, { k: 'punched', n: 6, h: 3.3, bays: 5, side: 3, ce: 'brick', o: { ww: 2.3, wh: 1.95, sill: .8, detail: 0, lintel: 'none', margin: 2, win: 'paired', frame: '#3a332c' } }, { t: '|C|', n: 1, h: 3.3, ce: 'brick' }, { b: 'cmetal', h: .6, ce: 'brick' }, { t: '|j|', ce: 'brick' }], top: { b: 'cmetal' }, extra(k, { w }) { sign(k, 60, -5, 3.85, 6); sign(k, 4, 6, 3.85, 4.6); } });
add('hybrid_slim', { w: 12, d: 22, tags: ['core_mid', 'hotel'], e: 1, floors: 13, backGrid: true, ways: [RED, way('buff', 'lime'), way('coal', 'white')], clutter: ['bulkhead', 'tank', 'vents'],
  rows: [{ t: 'LLeLLL', e: 0, h: 3.5, glass: 'shop' }, { b: 'guard' }, { t: 'T.T.T', n: 2, h: 3.3, ce: 'quoin' }, { k: 'punched', n: 8, h: 3.1, bays: 3, ce: 'quoin', o: { ww: 1.15, wh: 1.8, sill: .8, detail: 1, lintel: 'flat', trim: 'q_trim', win: 'sash' } }, { b: 'guard' }, { t: 't.t.t', n: 2, h: 3.2 }], top: { b: 'ctrim' }, extra(k) { k.bladeSign(39, 5.2, 8, 9); sign(k, 10, 3, 3.82, 3.6, .13); } });

// The pack's three finished buildings, lightened, with doors, rear windows and roof equipment added
const wrap = (name, mod, o) => C.push({ name: 'dt_' + name, w: o.w, d: o.d, floors: o.floors, attached: true, tags: o.tags, ways: o.ways, build(k) {
  const { w, d } = o, zb = -o.back, wi = o.wi, t = (s) => skin(o, s); P(k, mod, -o.cx, 0, 0, { quads: true, map: o.map });
  k.at(wi / 2, 0, zb, Math.PI, () => k.punched(wi, { slot: 'brick', y: o.by, floors: o.bf, fh: ((o.bt || o.H) - o.by) / o.bf, bays: o.bb, ww: 1.1, wh: 1.65, sill: .85, lintel: 'flat', trim: 'concrete', detail: 1 }));
  const [dx, dy] = o.door; if (!k.far) { shell(k, wi, o.back, o.H - .3, ['front'], .36); P(k, o.leaf || 'door-1', dx + .5, dy, -.14, { map: { q_metal: 'paint#door' } }); k.quad('glass_off', [dx - .95, dy, -.27], [dx + .95, dy, -.27], [dx + .95, dy + 2.9, -.27], [dx - .95, dy + 2.9, -.27], { uv: k.cell('glass_off', 11, .1) }); }
  else { k.sides({ w: wi, d: o.back, only: ['front', 'left', 'right'] }, (W, s) => { for (const [y0, y1, f, bays, n] of o.far) { const [q, u] = t(f); if (s !== 'front' || !n) k.quad(...(s !== 'front' && f !== 's' ? ['brick', [0, y0, 0], [W, y0, 0], [W, y1, 0], [0, y1, 0]] : [q, [0, y0, 0], [W, y0, 0], [W, y1, 0], [0, y1, 0], u])); else if (o.big) { k.quad('brick', [0, y0, 0], [W, y0, 0], [W, y1, 0], [0, y1, 0]); for (let i = 0; i < bays; i++) k.quad('far_glass#gl', [W * (i + .1) / bays, y0, .03], [W * (i + .9) / bays, y0, .03], [W * (i + .9) / bays, y1, .03], [W * (i + .1) / bays, y1, .03], { uv: [0, n / 4, .5, 0] }); } else k.farWall(q, W, y0, y1, bays, n, f === 's' ? 'far_stone' : 'far_brick'); } }); const [q, u] = t(o.crown[0]); k.box(q, -w / 2, o.H - o.crown[1], -d, w / 2, o.H + (o.up || 0), o.crown[2], { ...u, skip: 'yY' }); k.quad('tar', [-wi / 2, o.R, 0], [wi / 2, o.R, 0], [wi / 2, o.R, zb], [-wi / 2, o.R, zb]); }
  k.clutter({ w: wi - 2, d: o.back - 3, z: -1.6, y: o.R, want: o.clutter }); o.extra?.(k, (...a) => P(k, ...a));
} });
wrap('pack_small', 'building-small-1', { w: 12.46, d: 12.23, wi: 12, cx: -1, back: 12, H: 16, R: 15.82, floors: 5, tags: ['loft', 'core_low'], door: [1, 1.01], by: 4, bt: 16, bf: 4, bb: 3, big: false, far: [[0, 4, 'm', 0, 0], [4, 16, 'b', 3, 4]], crown: ['m', 1, .1], clutter: ['bulkhead', 'vents'], ways: [RED, way('tan', 'lime'), way('coal', 'grey')], extra(k) { sign(k, 54, -3.6, 3.4, 3, .06); } });
wrap('pack_medium', 'building-medium-2-001', { w: 15.06, d: 12.49, wi: 14, cx: 0, back: 12, H: 25, R: 23.82, floors: 8, tags: ['hotel', 'prewar_apt'], door: [0, 0], by: 6, bt: 24, bf: 6, bb: 4, far: [[0, 4, 's', 6, 1], [4, 6, 's', 0, 0], [6, 24, 'b', 3, 6]], crown: ['s', 1, .5], clutter: ['bulkhead', 'vents'], ways: [RED, way('buff', 'white'), way('brown', 'grey')], extra(k) { k.bladeSign(39, 5.6, 9, 7, { col: '#2b2f3a' }); if (!k.far) { k.box('q_trim', -7.53, 24, -12.4, 7.53, 24.6, -11.9, { uv: TRIM_UV }); k.box('q_trim', -7.53, 24.6, -12.49, 7.53, 25, -11.9, { uv: TRIM_UV }); } } });
wrap('pack_large', 'building-large-2', { w: 20.64, d: 16.32, wi: 20, cx: 1, back: 16, H: 28, R: 27.8, floors: 8, tags: ['loft', 'core_mid'], leaf: 'door-3', door: [-1, 0], by: 0, bf: 8, bb: 5, big: true, far: [[0, 5, 'm', 0, 0], [5, 28, 'b', 5, 7]], crown: ['m', 1, .1], clutter: ['bulkhead', 'tank', 'hvac', 'vents'], ways: [RED, way('sand', 'grey'), way('coal', 'grey')], extra(k) { sign(k, 51, 0, 4.4, 6, .12); } });
export const assets = C;
