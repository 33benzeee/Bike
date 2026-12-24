// Example category. Copy the shape: export const assets = [{ name, w, d, floors, tags, attached, ways, build(k) }]
const brownstone = (i, o) => ({
  name: `ex_brownstone_${i}`, w: o.w, d: 14, floors: o.floors, attached: true, tags: ['brownstone'], ways: o.ways,
  build(k) {
    const { w, floors, rise = 1.5 } = o, d = 14, fh = 3.4, H = rise + floors * fh;
    k.sides({ w, d }, (W, s) => {
      if (s === 'front') {
        k.punched(W, { slot: 'stone#wall', y: 0, floors: 1, fh: rise, bays: 3, ww: .9, wh: .7, sill: .4, win: 'single', lintel: 'none', trim: 'stone#wall', skip: (b) => b === 0 });
        k.punched(W, { slot: 'stone#wall', y: rise, floors, fh, bays: 3, ww: 1.05, wh: 2.1, sill: .7, lintel: 'hood', trim: 'stone#trim', skip: (b, f) => b === 0 && f === 0 });
        k.at(W / 6, 0, 0, 0, () => { k.doorway(0, rise, { w: 1.15, h: 2.8, trim: 'stone#trim', col: '#3a2418' }); k.stoop(0, rise, { w: 1.6, slot: 'stone#wall' }); });
        k.belt(W, rise - .1, .22, .1, 'stone#trim', { ends: 0 }); k.cornice(W, H, { style: 'bracket', h: 1.05, proj: .7, ends: 0, col: o.cor || '#3a2d26' });
      } else if (s === 'back') k.punched(W, { slot: 'brick', y: 0, floors: floors + 1, fh: H / (floors + 1), bays: 2, ww: 1, wh: 1.7, lintel: 'flat', ac: .3 }); else k.blank('brick', W, 0, H);
    });
    k.flatRoof({ w, d, y: H, h: .9, slot: 'brick' }); k.clutter({ w, d, y: H, want: ['bulkhead', 'vents', 'skylight'] }); k.chimney(w / 2 - .6, H, -4, 2);
  },
});
const tower = (i, o) => ({
  name: `ex_tower_${i}`, w: 36, d: 36, floors: o.floors, tags: ['office'], ways: o.ways,
  build(k) {
    const base = 14; k.sides({ w: 36, d: 36 }, (W, s) => { if (s === 'front') { k.storefront(W, { h: 5, slot: 'stone', door: .5, sign: 8 }); } else k.storefront(W, { h: 5, slot: 'stone', door: -1, sign: null }); k.gridwall(W, { slot: 'stone', y: 5.14, floors: 3, fh: 3.9, bays: 8, pier: 1.2, span: 'metal', sh: 1 }); k.cornice(W, 5.14 + 3 * 3.9, { style: 'modillion', slot: 'stone', col: '#ffffff', h: 1.2, proj: .8 }); });
    const y0 = 5.14 + 11.7; k.flatRoof({ w: 36, d: 36, y: y0, h: 1.2, slot: 'stone' }); const w = 28, d = 28;
    k.sides({ w, d, z: -4 }, (W) => { if (o.type === 'glass') k.curtain(W, { y: y0, floors: o.floors, bays: 16, every: 4 }); else k.gridwall(W, { slot: 'stone', y: y0, floors: o.floors, fh: 3.7, bays: 9, pier: 1, proud: 3, span: 'metal', sh: 1.1 }); }); const H = y0 + o.floors * (o.type === 'glass' ? 3.9 : 3.7);
    k.flatRoof({ w, d, z: -4, y: H, h: 1.5, slot: o.type === 'glass' ? 'metal' : 'stone' }); k.box('metal', -8, H, -26, 8, H + 6, -10, { col: '#8b9196' }); k.hvac(-10, H, -8, 2); k.antenna(0, H + 6, -18, 24);
  },
});
export const assets = [
  brownstone('a', { w: 6, floors: 3, ways: [{ 'stone#wall': '#6d4a3a', 'stone#trim': '#7a5544' }, { 'stone#wall': '#8a6a52', 'stone#trim': '#96745c' }] }), brownstone('b', { w: 5.5, floors: 4, cor: '#1f3a30', ways: [{ 'stone#wall': '#a88f74', 'stone#trim': '#c9b79a' }] }),
  tower('a', { floors: 28, type: 'glass', ways: [{ glass_off: '#cfe4f2' }] }), tower('b', { floors: 34, type: 'stone', ways: [{ stone: '#d8c9a8', metal: '#6a5a48' }] }),
];
