// What he wears. A hat is a loose thing like any crate: a few solid blocks with a weight and some
// friction, sitting on his head because of its shape and nothing else. It is put there when a run
// starts and never again, so if he loses it, it stays where it lands. Nothing here holds it on.
//
//   { start: [0, 0, 0], wear: 'cone' }      on a person in a scene; 'random' picks one, 'none' leaves him bare
//
// The box man's head is flat on top, 17.6 by 15.6 cm. Hats with a rim reach a few centimetres down
// past it on all four sides, with 5 mm to spare: the deeper the rim, the longer it stays on. On the
// round man's head, a ball 20 cm across, the same rim would only touch the slope and slide off. His hats
// come 3.5 cm further down until the rim is where he is widest, and they are a hair too small:
// they pinch, and that is all that holds them. The wobbly man's head comes to a blunt point: the lid of his
// hats is open in the middle, or they would seesaw on it.
import { BODIES } from './bodies.js';
const T = 0.007;       // half the thickness of a hat (m)

/** the tools for making a hat, for a head like this (bodies.js) */
function tools({ half: [a0, b0], flare = [0, 0], sink, low = 0, gap: GAP, over = 0.115, least = 0, brow, hole }) {
  /** a cap that fits over the head: a lid and four sides reaching `deep` below the hat's own zero, with `air` to spare. On a round head the sides are short, unless they have to be `shut` all round, and hug it */
  const cap = (deep, air = GAP, shut = !sink) => {
    if (sink) { deep = Math.max(deep, low - sink); air = shut ? 0.004 : GAP; } deep = Math.max(deep, least); const a = a0 + flare[0] * deep, b = b0 + flare[1] * deep, x = a + air + 2 * T, y = b + air + 2 * T, z = (sink + deep) / 2, m = (sink - deep) / 2, lid = sink ? 0.72 : 1; return [
    ...(hole ? [1, -1].flatMap((k) => { const h = hole * a, w = hole * b; return [slab((x - h) / 2, y, T, k * (x + h) / 2, 0, T), slab(h, (y - w) / 2, T, 0, k * (y + w) / 2, T)]; }) : [slab(x * lid, y * lid, T, 0, 0, sink + T)]),
    ...[1, -1].map((k) => ({ s: [T, shut ? y : 0.05, z], p: [k * (x - T), 0, m] })), ...[1, -1].map((k) => ({ s: [shut ? a + air : 0.05, T, z], p: [0, k * (y - T), m] })),
  ];
  };
  /** a rim round the outside, `out` wide, at height z */
  const rim = (out, z, h = 0.006) => { const a = a0 - flare[0] * z, b = b0 - flare[1] * z, x = a + GAP + 2 * T, y = b + GAP + 2 * T; return [...[1, -1].map((k) => slab(out / 2, sink ? 0.7 * (y + out) : y + out * 0.8, h, k * (x + out / 2), 0, z)), ...[1, -1].map((k) => slab(x, out / 2, h, 0, k * (y + out / 2), z))]; };
  /** what sits on top of the lid: the part of it that would be inside a round head is left out */
  const top = (...blocks) => blocks.map((g) => { const lo = sink + 2 * T, z = g.p[2]; if (!sink || g.r || z - g.s[2] >= lo) return g; const hi = z + g.s[2]; return { s: [g.s[0], g.s[1], (hi - lo) / 2], p: [g.p[0], g.p[1], (hi + lo) / 2] }; });
  /** the same for what comes down over his eyes: wide enough for his brow, and as deep as they are far down */
  const mask = (air) => (brow ? tools({ half: brow, sink, low, gap: GAP, hole }).cap(over, 0, true) : cap(over, air, true));
  return { cap, rim, top, mask };
}
const slab = (x, y, z, px, py, pz) => ({ s: [x, y, z], p: [px, py, pz] }), ball = (r, x, y, z) => ({ r, p: [x, y, z] });

// kg: weight. solid: what he, the floor and the boxes bump into, made to measure. look: what you see, from the same measures:
// tube = [radius below, radius above, height], egg = half sizes, box = half sizes, loop = [radius, thickness]; p: middle; mat: colour from view.js
export const HATS = {
  cone: { label: 'Traffic cone', kg: 0.35, solid: ({ cap, rim, top }) => [...cap(0.05), ...rim(0.035, -0.045), ...top(slab(0.075, 0.075, 0.05, 0, 0, 0.06), slab(0.04, 0.04, 0.055, 0, 0, 0.165), slab(0.02, 0.02, 0.03, 0, 0, 0.25))],
    look: [{ box: [0.15, 0.14, 0.008], p: [0, 0, -0.045], mat: 'orange' }, { tube: [0.142, 0.104, 0.09], p: [0, 0, 0.005], mat: 'orange' }, { tube: [0.105, 0.073, 0.075], p: [0, 0, 0.0875], mat: 'white' }, { tube: [0.073, 0.027, 0.155], p: [0, 0, 0.2025], mat: 'orange' }] },
  tophat: { label: 'Top hat', kg: 0.2, solid: ({ cap, rim, top }) => [...cap(0.045), ...rim(0.06, -0.04), ...top(slab(0.088, 0.088, 0.085, 0, 0, 0.098))],
    look: [{ tube: [0.185, 0.185, 0.012], p: [0, 0, -0.04], mat: 'dark' }, { tube: [0.126, 0.126, 0.045], p: [0, 0, -0.012], mat: 'coral' }, { tube: [0.123, 0.135, 0.172], p: [0, 0, 0.096], mat: 'dark' }] },
  bucket: { label: 'Bucket', kg: 0.45, blind: true, solid: ({ mask, top }) => [...mask(0.014), ...top(slab(0.075, 0.075, 0.04, 0, 0, 0.055))],      // comes down over his eyes, and then he really cannot see
    look: ({ over = 0.115 }) => [{ tube: [0.154, 0.118, 0.1 + over], p: [0, 0, (0.091 - over) / 2], mat: 'metal' }, { loop: [0.155, 0.007], p: [0, 0, -0.003 - over], mat: 'metal' }, { loop: [0.152, 0.005], p: [0, 0, 0.015 - over], half: true, mat: 'dark' }] },
  chef: { label: "Chef's hat", kg: 0.15, solid: ({ cap, top }) => [...cap(0.055), ...top(slab(0.085, 0.085, 0.045, 0, 0, 0.058), slab(0.11, 0.11, 0.05, 0, 0, 0.15))],
    look: [{ tube: [0.127, 0.123, 0.15], p: [0, 0, 0.022], mat: 'white' }, { egg: [0.165, 0.165, 0.085], p: [0, 0, 0.145], mat: 'white' }, { egg: [0.09, 0.09, 0.06], p: [0.05, 0.05, 0.19], mat: 'white' }, { egg: [0.1, 0.09, 0.06], p: [-0.04, -0.04, 0.195], mat: 'white' }] },
  pan: { label: 'Saucepan', kg: 0.55, solid: ({ cap }) => [...cap(0.04, 0.008), slab(0.012, 0.1, 0.007, 0, -0.21, -0.03)],
    look: [{ tube: [0.135, 0.13, 0.085], p: [0, 0, -0.002], mat: 'grey' }, { loop: [0.136, 0.006], p: [0, 0, -0.044], mat: 'grey' }, { box: [0.013, 0.1, 0.008], p: [0, -0.23, -0.03], mat: 'dark' }] },
  party: { label: 'Party hat', kg: 0.07, solid: ({ cap, top }) => [...cap(0.022), ...top(slab(0.07, 0.07, 0.04, 0, 0, 0.054), slab(0.042, 0.042, 0.045, 0, 0, 0.139), slab(0.018, 0.018, 0.03, 0, 0, 0.214)), ball(0.026, 0, 0, 0.27)],
    look: [{ tube: [0.132, 0.1, 0.08], p: [0, 0, 0.018], mat: 'coral' }, { tube: [0.1, 0.068, 0.075], p: [0, 0, 0.0955], mat: 'yellow' }, { tube: [0.068, 0.037, 0.07], p: [0, 0, 0.168], mat: 'coral' }, { tube: [0.037, 0.008, 0.06], p: [0, 0, 0.233], mat: 'yellow' }, { egg: [0.03, 0.03, 0.03], p: [0, 0, 0.27], mat: 'white' }] },
  duck: { label: 'Rubber duck', kg: 0.2, solid: ({ cap, top }) => [...cap(0.02), ...top(slab(0.08, 0.07, 0.03, -0.015, 0, 0.044)), slab(0.03, 0.05, 0.02, -0.115, 0, 0.07), ball(0.062, 0.055, 0, 0.142), slab(0.025, 0.028, 0.009, 0.128, 0, 0.135)],
    look: [{ egg: [0.15, 0.118, 0.075], p: [-0.01, 0, 0.035], mat: 'yellow' }, { tube: [0.112, 0.122, 0.035], p: [0, 0, -0.004], mat: 'yellow' }, { egg: [0.045, 0.06, 0.032], p: [-0.135, 0, 0.078], mat: 'yellow' }, { egg: [0.066, 0.061, 0.062], p: [0.055, 0, 0.142], mat: 'yellow' }, { egg: [0.032, 0.03, 0.009], p: [0.125, 0, 0.135], mat: 'orange' }, { egg: [0.011, 0.011, 0.011], p: [0.1, 0.037, 0.165], mat: 'dark' }, { egg: [0.011, 0.011, 0.011], p: [0.1, -0.037, 0.165], mat: 'dark' }, { egg: [0.065, 0.02, 0.036], p: [-0.03, 0.105, 0.05], mat: 'yellow' }, { egg: [0.065, 0.02, 0.036], p: [-0.03, -0.105, 0.05], mat: 'yellow' }] },
};
/** a felt hat: the first goes over his head, the next ones over the crown of the one below */
const NEST = 0.02, felt = (k, band, under) => {
  const lid = 0.006, up = 0.045 * k, a = under ? 0.075 * under + 0.004 : 0, t = 0.008, base = ({ cap, rim }) => (under ? [slab(a + 2 * t, a + 2 * t, lid, 0, 0, lid), ...[1, -1].map((q) => slab(t, a + 2 * t, NEST / 2, q * (a + t), 0, -NEST / 2)), ...[1, -1].map((q) => slab(a, t, NEST / 2, 0, q * (a + t), -NEST / 2))] : [...cap(0.045), ...rim(0.045, -0.04)]), low = under ? -NEST : -0.045, h = 2 * lid + 2 * up, crown = slab(0.075 * k, 0.075 * k, up, 0, 0, 2 * lid + up);
  return { kg: 0.12 * k ** 3, top: h, solid: (t) => [...base(t), ...(under ? [crown] : t.top(crown))], look: [{ tube: [0.17 * k, 0.17 * k, 0.012], p: [0, 0, low + 0.006], mat: 'dark' }, { tube: [0.127 * k, 0.125 * k, 0.034], p: [0, 0, low + 0.028], mat: band }, { tube: [0.123 * k, 0.108 * k, h - low - 0.002], p: [0, 0, (h + low) / 2], mat: 'dark' }] };
};
const PILE = [felt(1, 'coral'), felt(0.86, 'yellow', 1), felt(0.72, 'mint', 0.86)];
HATS.stack = { label: 'Three hats', pile: PILE };
export const CHOICES = Object.keys(HATS), RANDOM = CHOICES.filter((k) => !HATS[k].blind);      // a bucket over his eyes is only for those who ask for it

const f = (a) => a.map((v) => v.toFixed(4)).join(' ');
let last = '';
/** hang hats on a level before it is built. people[i].wear says who gets what; `wear` is for whoever has no hat of his own, and a hat picked by name goes to everyone */
export function dress(level, people, wear, crown = BODIES.box.crown) {
  const make = tools(crown); if (level.hats) return level.hats; const out = (level.hats = []);
  people.forEach((p, i) => {
    let w = wear && wear !== 'random' ? wear : p.wear ?? (p.lie ? 'none' : wear); if (w === 'random') { do w = RANDOM[Math.floor(Math.random() * RANDOM.length)]; while (w === last && RANDOM.length > 1); last = w; } const h = HATS[w]; if (!h) return; let z = 0.001 - crown.sink;
    (h.pile || [h]).forEach((q, k) => { const solid = q.solid(make), o = { name: `hat_${i}_${k}`, hat: w, by: i, kind: 'hat', mass: q.kg, seat: z, look: q.look.call ? q.look(crown) : q.look, big: crown.big || 1, s: [0.12, 0.12, 0.1], worn: false }; out.push(o); z += (q.top || 0) + 0.001;
      const vol = solid.reduce((a, g) => a + (g.r ? 4.19 * g.r ** 3 : 8 * g.s[0] * g.s[1] * g.s[2]), 0), kg = (g) => ((g.r ? 4.19 * g.r ** 3 : 8 * g.s[0] * g.s[1] * g.s[2]) / vol) * q.kg;
      level.xml.world.push(`<body name="${o.name}" pos="${60 + i} ${70 + k} 0.2"><freejoint name="${o.name}"/>` + solid.map((g) => `<geom type="${g.r ? 'sphere' : 'box'}" size="${g.r || f(g.s)}" pos="${f(g.p)}" mass="${kg(g).toFixed(5)}" friction="${crown.grip || 1} 0.02 0.002"/>`).join('') + '</body>'); });
  });
  return out;
}
/** find them again in the finished model */
export function tag(hats, id, m) { for (const o of hats) { o.id = id('mjOBJ_BODY', o.name); const j = id('mjOBJ_JOINT', o.name); o.qadr = m.jnt_qposadr[j]; o.dadr = m.jnt_dofadr[j]; } }

/** put them on (or only these), once, as a run starts */
export function wear(sim, hats = sim.level.hats || []) {
  const V = sim.V; for (const o of hats) {
    const D = sim.dummies[o.by], h = D.A.head, R = V.xmat.subarray(9 * h, 9 * h + 9), [x, y, z] = D.A.crown.top, l = [x, y, z + o.seat]; o.lost = false; o.worn = true;
    V.qpos.set([0, 1, 2].map((k) => V.xpos[3 * h + k] + R[3 * k] * l[0] + R[3 * k + 1] * l[1] + R[3 * k + 2] * l[2]), o.qadr); V.qpos.set(V.xquat.subarray(4 * h, 4 * h + 4), o.qadr + 3); V.qvel.fill(0, o.dadr, o.dadr + 6);
  }
}
/** he changes hats, or into the other character, where he is: everything in the old world goes on in the new one from the same place, at the same speed. A hat he has lost stays where it is */
export function carryOver(from, to) {
  const { mj } = from, J = mj.mjtObj.mjOBJ_JOINT.value, a = from.m, b = to.m, V = from.views(), W = to.views(), kept = (to.level.hats || []).filter((o) => (from.level.hats || []).some((q) => q.name === o.name && q.hat === o.hat && !q.worn)), named = new Set(kept.map((o) => o.name));
  for (let j = 0; j < a.njnt; j++) {
    const n = mj.mj_id2name(a, J, j), k = /^(shot|ball)_/.test(n) || (n.startsWith('hat_') && !named.has(n)) ? -1 : mj.mj_name2id(b, J, n); if (k < 0) continue; const t = a.jnt_type[j], q = a.jnt_qposadr[j], d = a.jnt_dofadr[j];
    W.qpos.set(V.qpos.slice(q, q + [7, 4, 1, 1][t]), b.jnt_qposadr[k]); W.qvel.set(V.qvel.slice(d, d + [6, 3, 1, 1][t]), b.jnt_dofadr[k]);
  }
  to.look(); if (from.body !== to.body) room(to); wear(to, (to.level.hats || []).filter((o) => !kept.includes(o))); for (const o of kept) { o.worn = false; o.lost = true; } to.look();
  to.dummies.forEach((D, i) => { const was = from.dummies[i]; D.clear(); D.reflect(); if (was.state !== 'up') { D.state = 'down'; D.recovery.limp = 0.5; } });
}
/** somebody rounder may not fit where he was: move him out of whatever he is stuck in, floor first, before anything moves */
function room(sim) {
  const { mj, m, d } = sim, roots = m.body_rootid, G = m.geom_bodyid, hat = new Set(sim.hats.map((o) => o.id));      // they are put on afterwards
  for (let k = 0; k < 8; k++) {
    mj.mj_forward(m, d); const V = sim.views(), C = d.contact, push = new Map(); let worst = 0;
    for (let i = 0; i < d.ncon; i++) { const c = C.get(i), deep = -c.dist, [p, q] = [roots[G[c.geom1]], roots[G[c.geom2]]]; if (deep > 0.004 && p !== q && !hat.has(p) && !hat.has(q)) for (const [r, way] of [[q, 1], [p, -1]]) { const D = sim.dummies.find((x) => x.A.pelvis === r); if (!D) continue; const v = push.get(D) || push.set(D, [0, 0, 0]).get(D); for (let x = 0; x < 3; x++) { const s = way * c.frame[x] * deep; if (Math.abs(s) > Math.abs(v[x])) v[x] = s; } worst = Math.max(worst, deep); } c.delete(); } C.delete();
    if (!worst) break; for (const [D, v] of push) for (let x = 0; x < 3; x++) V.qpos[D.A.root + x] += v[x];
  } sim.look();
}
/** is it still on? Only so that he does not take his own hat for something coming at him */
export function check(sim) {
  const V = sim.V; for (const o of sim.level.hats || []) {
    const D = sim.dummies[o.by], h = D.A.head, r = [0, 1, 2].map((k) => V.xpos[3 * o.id + k] - V.xpos[3 * h + k]), l = [0, 1, 2].map((k) => V.xmat[9 * h + k] * r[0] + V.xmat[9 * h + 3 + k] * r[1] + V.xmat[9 * h + 6 + k] * r[2]), [x, y, z] = D.A.crown.top, off = Math.hypot(l[0] - x, l[1] - y, l[2] - z - o.seat);
    o.worn = off < 0.09; if (!o.worn && !o.lost && off > 0.16) { o.lost = true; D.events.push({ type: 'hat', what: o.hat }); }
  }
}

// ---------------------------------------------------------------- drawing
/** a mesh group for a hat, out of the same colours as everything else */
export function drawHat(THREE, o, mat) {
  const g = new THREE.Group(); for (const p of o.look) {
    let m; if (p.tube) m = new THREE.CylinderGeometry(p.tube[1], p.tube[0], p.tube[2], 20).rotateX(Math.PI / 2); else if (p.egg) m = new THREE.SphereGeometry(1, 18, 12).scale(...p.egg); else if (p.loop) m = new THREE.TorusGeometry(p.loop[0], p.loop[1], 6, 24, p.half ? Math.PI : 2 * Math.PI); else m = new THREE.BoxGeometry(...p.box.map((v) => 2 * v));
    const q = new THREE.Mesh(m, mat[p.mat]); q.position.set(...p.p); if (p.half) q.rotation.set(0.5, 0, 0); q.castShadow = q.receiveShadow = true; g.add(q);
  } g.scale.set(o.big, o.big, 1); return g;
}

/**
 * Googly eyes, if you ask for them. The pupils are worked out from how his head really moves: a
 * little disc in a dish, with gravity, friction and a rim to bounce off. But this one runs in the
 * drawing only. It weighs nothing, he cannot see through it, and the game never knows it is there.
 */
export class Googly {
  constructor(THREE, view) {
    const [x, y, z, k, tip = 0.08] = (this.at = BODIES[view.sim.body].goggle); this.R = 0.034 * k; this.r = 0.019 * k; this.eyes = []; this.view = view; const M = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.35 }), white = M(0xffffff), black = M(0x15171b);
    for (const { mesh, name, id } of view.parts) if (name === 'head') for (const s of y ? [1, -1] : [1]) { const g = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(this.R, this.R, 0.012, 24).rotateZ(Math.PI / 2), white), pupil = new THREE.Mesh(new THREE.CylinderGeometry(this.r, this.r, 0.006, 18).rotateZ(Math.PI / 2), black); g.position.set(x, y * s, z); g.rotation.y = tip; disc.castShadow = true; g.add(disc, pupil); mesh.add(g); this.eyes.push({ g, pupil, id, s, y: 0, z: -(this.R - this.r), vy: 0, vz: 0, was: null }); }
  }
  /** one physics step of head movement (dt) further */
  step(V, dt) {
    for (const e of this.eyes) {
      const R = V.xmat.subarray(9 * e.id, 9 * e.id + 9), l = [this.at[0], this.at[1] * e.s, this.at[2]], at = [0, 1, 2].map((k) => V.xpos[3 * e.id + k] + R[3 * k] * l[0] + R[3 * k + 1] * l[1] + R[3 * k + 2] * l[2]), v = e.was ? at.map((x, k) => (x - e.was.at[k]) / dt) : [0, 0, 0];
      const a = e.was && Math.hypot(...v) < 30 ? v.map((x, k) => (x - e.was.v[k]) / dt) : [0, 0, 0]; e.was = { at, v }; const G = [-a[0], -a[1], -9.81 - a[2]], c = (x) => Math.max(-300, Math.min(300, x));
      e.vy += (c(R[1] * G[0] + R[4] * G[1] + R[7] * G[2]) - 3 * e.vy) * dt; e.vz += (c(R[2] * G[0] + R[5] * G[1] + R[8] * G[2]) - 3 * e.vz) * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const m = this.R - this.r - 0.001, d = Math.hypot(e.y, e.z); if (d > m) { const ny = e.y / d, nz = e.z / d, u = e.vy * ny + e.vz * nz; e.y = ny * m; e.z = nz * m; if (u > 0) { e.vy -= 1.45 * u * ny; e.vz -= 1.45 * u * nz; } }
      e.pupil.position.set(0.0065, e.y, e.z);
    }
  }
  remove() { for (const e of this.eyes) { e.g.removeFromParent(); e.g.traverse((o) => o.geometry?.dispose()); } this.eyes = []; }
}
