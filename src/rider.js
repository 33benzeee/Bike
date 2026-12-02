// The rider: a low-poly figure whose arms and legs are solved with two-bone IK
// every frame so hands stay on the grips and feet on the pegs — until a trick
// (or a crash) says otherwise.
import * as THREE from 'three';
import { buildHelmet } from './helmets.js';
import { circleVsObstacle } from './world/terrain.js';
import { toGlb } from './bikeGlb.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

// How far over bike and rider are drawn in a turn, against the lean the physics turns with:
// below 1 they tip over less on screen while the turn itself stays just as tight
export const LEAN_LOOK = 0.75;

const UP = new THREE.Vector3(0, 1, 0);
const V = () => new THREE.Vector3();
const _d = V(), _p = V(), _t = V(), _f = V(), _x = V(), _z = V(), _q = V();
const _m = new THREE.Matrix4(), _hit = { nx: 0, nz: 0 };
const _flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const L_UPPER = 0.31, L_FORE = 0.3, L_THIGH = 0.45, L_SHIN = 0.47;
const SHOULDER_W = 0.19, HIP_W = 0.1, TORSO = 0.48;

function ik(a, t, l1, l2, pole, mid, end) {
  _d.subVectors(t, a);
  let dist = _d.length();
  if (dist < 1e-5) { _d.set(0, -1, 0); dist = 1e-5; }
  _d.divideScalar(dist);
  const dc = clamp(dist, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.004);
  const x = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-6) _p.set(1, 0, 0);
  _p.normalize();
  mid.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
  end.copy(a).addScaledVector(_d, dc);
}

// Put a limb part between joints a and b. The classic parts are unit cylinders, stretched to
// fit. The modelled parts (userData.L = their length) keep their shape, and turn so their
// front (+Z) faces the way the joint bends (bend * sign): knee guards stay on the knees.
function seg(mesh, a, b, bend, sign = 1) {
  _d.subVectors(b, a);
  const len = _d.length() || 1e-5;
  mesh.position.copy(a).addScaledVector(_d, 0.5);
  _d.divideScalar(len);
  const L = mesh.userData.L;
  if (!L) { mesh.quaternion.setFromUnitVectors(UP, _d); mesh.scale.y = len; return; }
  if (bend) _z.copy(bend).multiplyScalar(sign); else _z.set(0, 0, 1);
  _z.addScaledVector(_d, -_z.dot(_d));
  if (_z.lengthSq() < 1e-8) { _z.set(0, 0, 1).addScaledVector(_d, -_d.z); if (_z.lengthSq() < 1e-8) _z.set(1, 0, 0).addScaledVector(_d, -_d.x); }
  _z.normalize(); _x.crossVectors(_d, _z);
  _m.makeBasis(_x, _d, _z); mesh.quaternion.setFromRotationMatrix(_m);
  mesh.scale.y = len / L;
}

export const OUTFITS = {
  hoodie: 0x2a2e37, pants: 0x1f2126, shoes: 0xf0f0f0, gloves: 0x111111, helmet: 0xf4f4f4, visor: 0x15181d, skin: 0xd8a47c, pack: 0x8a1f1f,
};

// ---- Rider (New): the motocross rider modelled in Blender (blender/rider2_build.py) ----------
// Seven rigid parts the IK moves like the classic figure's: torso, upper arm, forearm, hand,
// thigh, shin and boot (one of each, used on both sides).
export const RIDER_STYLES = ['classic', 'new'];
export const RIDER_NAMES = { classic: 'CLASSIC', new: 'MOTOCROSS (NEW)' };
const PART_L = { R2_upperArm: L_UPPER, R2_foreArm: L_FORE, R2_thigh: L_THIGH, R2_shin: L_SHIN };
const PART_NAMES = ['R2_torso', 'R2_upperArm', 'R2_foreArm', 'R2_hand', 'R2_thigh', 'R2_shin', 'R2_foot'];
let riderModel = null;

export function loadRiderModel(url = 'assets/models/rider2.json') {
  if (riderModel) return Promise.resolve(true);
  return fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((json) => new Promise((resolve, reject) => new GLTFLoader().parse(toGlb(json), url.slice(0, url.lastIndexOf('/') + 1), resolve, reject)))
    .then((gltf) => {
      const parts = {};
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        let n = o; while (n && !PART_NAMES.includes(n.name)) n = n.parent;
        if (!n) return;
        const m = o.material;
        if (m.roughness !== undefined) m.envMapIntensity = 0.8;
        (parts[n.name] = parts[n.name] || []).push({ geometry: o.geometry, material: m });
      });
      if (!PART_NAMES.every((k) => parts[k])) throw new Error('rider model is missing parts');
      riderModel = parts;
      return true;
    })
    .catch((e) => { console.warn('rider model did not load; the classic rider stays', e); return false; });
}

function riderPart(name) {
  const list = riderModel[name];
  let o;
  if (list.length === 1) o = new THREE.Mesh(list[0].geometry, list[0].material);
  else { o = new THREE.Group(); for (const p of list) { const me = new THREE.Mesh(p.geometry, p.material); me.castShadow = true; o.add(me); } }
  o.castShadow = true;
  o.userData.L = PART_L[name] || 0;
  return o;
}

export class Rider {
  constructor(colors = OUTFITS) {
    this.group = new THREE.Group();
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0.05, ...o });
    const mats = {
      hoodie: M(colors.hoodie), pants: M(colors.pants), shoes: M(colors.shoes), gloves: M(colors.gloves),
      helmet: M(colors.helmet, { roughness: 0.3, metalness: 0.2 }), visor: M(colors.visor, { roughness: 0.15, metalness: 0.6 }), pack: M(colors.pack),
    };
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 7);
    const limb = (r, m) => { const me = new THREE.Mesh(cyl, m); me.scale.set(r, 1, r * 1.05); me.castShadow = true; this.group.add(me); return me; };
    const boxM = (sx, sy, sz, m, parent = this.group) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.castShadow = true; parent.add(me); return me; };

    // torso + head hang off a hip pivot
    this.torso = new THREE.Group(); this.group.add(this.torso);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.155, TORSO, 8), mats.hoodie);
    chest.scale.z = 0.62; chest.position.y = TORSO / 2 + 0.01; chest.castShadow = true; this.torso.add(chest);
    const hips = boxM(0.3, 0.16, 0.2, mats.pants, this.torso); hips.position.y = 0.0;
    const pack = boxM(0.24, 0.3, 0.1, mats.pack, this.torso); pack.position.set(0, 0.28, -0.14);
    const hood = boxM(0.2, 0.1, 0.12, mats.hoodie, this.torso); hood.position.set(0, TORSO - 0.02, -0.1);
    this.head = new THREE.Group(); this.head.position.set(0, TORSO + 0.15, 0.02); this.torso.add(this.head);
    const helm = buildHelmet(mats.helmet, mats.visor); this.head.add(helm.group); this.helm = helm;
    const neck = boxM(0.09, 0.1, 0.09, mats.hoodie, this.torso); neck.position.set(0, TORSO + 0.03, 0);
    this.helmetMat = mats.helmet; this.visorMat = mats.visor; // restyled by the helmet the player wears
    this.helmetEyes = helm.eyes;

    this.arm = [0, 1].map(() => ({ up: limb(0.047, mats.hoodie), fore: limb(0.04, mats.hoodie), hand: boxM(0.075, 0.09, 0.085, mats.gloves), mid: V(), end: V(), root: V(), target: V(), bend: new THREE.Vector3(0, 0, -1) }));
    this.leg = [0, 1].map(() => ({ up: limb(0.072, mats.pants), fore: limb(0.054, mats.pants), foot: boxM(0.095, 0.075, 0.25, mats.shoes), mid: V(), end: V(), root: V(), target: V(), bend: new THREE.Vector3(0, 0, 1) }));
    // the classic figure's parts, so a style change can swap them back in
    for (const a of this.arm) a.c = { up: a.up, fore: a.fore, hand: a.hand };
    for (const l of this.leg) l.c = { up: l.up, fore: l.fore, foot: l.foot };
    this.classicTorso = [chest, hips, pack, hood, neck];
    this.style = 'classic'; this.newTorso = null;

    this.w = { one: 0, no: 0, stand: 0, drag: 0, hand: 0, stop: 0, air: 0 };
    // turning with the body (see turnPose): the bike's lean past the pair's, the rider's roll
    // against the bike, the hips across the seat, the twist into the turn, where the head looks
    this.tp = { e: 0, ev: 0, rel: 0, relV: 0, push: 0, lv: null, hip: 0, twist: 0, look: 0, upright: 0 };
    this.handContact = false; this.terrain = null;
    this.hip = V(); this.torsoPitch = 0.3; this.t = 0; this.crankA = 0;
    this.firstPerson = false;
    this.ragdoll = false; this.walking = false;
    this._gl = V(); this._gr = V(); this._foot = V();
    // the one-hander's free hand is a weight on the end of the arm, simulated in world space
    // one state per arm: [left, right]. The left is free on a one-hander, both on a no-hander.
    this._sw = [0, 1].map(() => ({ P: V(), Q: V(), S: V(), prev: V(), on: false, ok: false, contact: false }));
    this._hl = V();
    this.handWorld = this._sw[0].P; this.handWorlds = [this._sw[0].P, this._sw[1].P]; this.handContacts = [false, false];
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    this.head.visible = !on;
  }

  // 'classic' (the original figure) or 'new' (Rider (New), once its model has loaded).
  // Returns the style now showing.
  setStyle(style) {
    const on = style === 'new' && !!riderModel;
    if (on && !this.newTorso) {
      this.newTorso = riderPart('R2_torso'); this.torso.add(this.newTorso);
      for (const a of this.arm) { a.n = { up: riderPart('R2_upperArm'), fore: riderPart('R2_foreArm'), hand: riderPart('R2_hand') }; this.group.add(a.n.up, a.n.fore, a.n.hand); }
      for (const l of this.leg) { l.n = { up: riderPart('R2_thigh'), fore: riderPart('R2_shin'), foot: riderPart('R2_foot') }; this.group.add(l.n.up, l.n.fore, l.n.foot); }
    }
    this.style = on ? 'new' : 'classic';
    for (const p of this.classicTorso) p.visible = !on;
    if (this.newTorso) this.newTorso.visible = on;
    const swap = (o, keys) => {
      for (const k of keys) {
        const next = on ? o.n[k] : o.c[k];
        if (o.n) o.n[k].visible = on;
        o.c[k].visible = !on;
        if (o[k] !== next) { next.position.copy(o[k].position); next.quaternion.copy(o[k].quaternion); o[k] = next; }
      }
    };
    for (const a of this.arm) swap(a, ['up', 'fore', 'hand']);
    for (const l of this.leg) swap(l, ['up', 'fore', 'foot']);
    return this.style;
  }

  // which way a limb bends, from its three joints (keeps the last one when it's straight)
  static bendOf(o, root, mid, end) {
    _q.subVectors(end, root);
    const n = _q.length(); if (n < 1e-5) return;
    _q.divideScalar(n);
    _x.subVectors(mid, root); _x.addScaledVector(_q, -_x.dot(_q));
    if (_x.lengthSq() > 1e-8) o.bend.copy(_x.normalize());
  }

  // ---- ragdoll: 13 point masses held together by distance constraints
  // (verlet), colliding with the ground and walls. Started from the exact pose
  // and motion the rider had at the moment of the crash.
  beginRagdoll(scene, bikeGroup, phys, terrain) {
    if (this.ragdoll) return;
    this.ragdoll = true; this.terrain = terrain;
    const P = [V(), V(), V(), V(), V(), V(), V(), V(), V(), V(), V(), V(), V()];
    P[0].set(0, TORSO + 0.15, 0.02).applyMatrix4(this.torso.matrix);
    for (let s = 0; s < 2; s++) {
      P[1 + s].copy(this.arm[s].root); P[5 + s].copy(this.arm[s].mid); P[7 + s].copy(this.arm[s].end);
      P[3 + s].copy(this.leg[s].root); P[9 + s].copy(this.leg[s].mid); P[11 + s].copy(this.leg[s].end);
    }
    for (const p of P) p.applyMatrix4(bikeGroup.matrixWorld);
    // velocities: the crash throw plus the spin the bike had
    const rg = phys.rag, hx = Math.sin(phys.yaw), hz = Math.cos(phys.yaw);
    const cx = (P[3].x + P[4].x) / 2, cy = (P[3].y + P[4].y) / 2, cz = (P[3].z + P[4].z) / 2;
    const w = clamp(phys.pitchVel + (phys.crashReason === 'endo' ? -5 : phys.crashReason === 'loopout' ? 2.5 : -2), -7, 7);
    const dt = 1 / 120;
    this.prev = P.map((p) => {
      const rs = (p.x - cx) * hx + (p.z - cz) * hz, ry = p.y - cy;
      const vs = -w * ry, vy = w * rs;
      const j = () => (Math.random() - 0.5) * 1.5;
      return V().set(p.x - (rg.vx + hx * vs + j()) * dt, p.y - (rg.vy + vy + j()) * dt, p.z - (rg.vz + hz * vs + j()) * dt);
    });
    this.pts = P;
    const link = (a, b, min) => ({ a, b, d: P[a].distanceTo(P[b]), min: !!min });
    this.links = [link(1, 2), link(3, 4), link(1, 3), link(2, 4), link(1, 4), link(2, 3), link(0, 1), link(0, 2), link(0, 3), link(0, 4)];
    for (let s = 0; s < 2; s++) {
      this.links.push({ a: 1 + s, b: 5 + s, d: L_UPPER }, { a: 5 + s, b: 7 + s, d: L_FORE }, { a: 3 + s, b: 9 + s, d: L_THIGH }, { a: 9 + s, b: 11 + s, d: L_SHIN });
      // keep limbs from folding flat or passing through the body
      this.links.push({ a: 1 + s, b: 7 + s, d: 0.22, min: true }, { a: 3 + s, b: 11 + s, d: 0.35, min: true }, { a: 0, b: 7 + s, d: 0.2, min: true }, { a: 9 + s, b: 2 - s, d: 0.3, min: true });
    }
    this.links.push({ a: 9, b: 10, d: 0.14, min: true }, { a: 11, b: 12, d: 0.14, min: true });
    scene.add(this.group);
    this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0);
    this.head.visible = true;
  }

  // how fast the tumbling body is still moving (m/s)
  ragdollSpeed() {
    if (!this.ragdoll) return 0;
    let v = 0;
    for (let i = 0; i < this.pts.length; i++) v = Math.max(v, this.pts[i].distanceTo(this.prev[i]) * 120);
    return v;
  }

  // ---- on foot
  beginWalk(scene) {
    this.ragdoll = false; this.walking = true;
    scene.add(this.group);
    this.head.visible = true;
  }

  // f: { x, y, z, yaw, speed, phase, rise } — rise 0..1 is getting up off the ground
  updateWalk(dt, f) {
    const g = this.group, sp = Math.min(1, Math.abs(f.speed) / 4.8), up = f.rise;
    g.position.set(f.x, f.y, f.z); g.rotation.set(0, f.yaw, 0);
    const bob = Math.abs(Math.sin(f.phase)) * 0.035 * sp;
    this.torso.position.set(0, 0.34 + 0.56 * up + bob, -0.1 * (1 - up));
    const cuffed = !!f.cuffed; // hands held behind the back, head down
    this.torso.rotation.set(0.06 + sp * 0.16 + (1 - up) * 0.9 + (cuffed ? 0.1 : 0), Math.sin(f.phase) * 0.12 * sp, 0, 'YXZ');
    this.head.rotation.set(cuffed ? 0.32 : -(1 - up) * 0.6 - sp * 0.1, 0, 0);
    this.torso.updateMatrix();
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? 1 : -1, a = f.phase + (s ? Math.PI : 0), dir = f.speed < 0 ? -1 : 1;
      const l = this.leg[s];
      l.root.set(sx * HIP_W, -0.02, 0).applyMatrix4(this.torso.matrix);
      // swing forward lifted, push back planted
      l.target.set(sx * 0.11, 0.07 + Math.max(0, -Math.sin(a)) * 0.2 * sp, Math.cos(a) * 0.34 * sp * dir + 0.02);
      _p.set(sx * 0.15, 0.3, 1);
      ik(l.root, l.target, L_THIGH, L_SHIN, _p, l.mid, l.end); l.bend.copy(_p);
      seg(l.up, l.root, l.mid, l.bend, 1); seg(l.fore, l.mid, l.end, l.bend, 1);
      l.foot.position.copy(l.end); l.foot.position.z += 0.06; l.foot.position.y -= 0.03; l.foot.rotation.set(0, 0, 0);
      const ar = this.arm[s];
      ar.root.set(sx * SHOULDER_W, TORSO - 0.04, 0).applyMatrix4(this.torso.matrix);
      if (cuffed) { ar.target.set(sx * 0.045, 0.1, -0.2).applyMatrix4(this.torso.matrix); _p.set(sx * 1.2, 0.1, -1); }
      else { ar.target.copy(ar.root); ar.target.x += sx * 0.07; ar.target.y -= 0.5 - sp * 0.08; ar.target.z += 0.06 - Math.cos(a) * 0.26 * sp * dir + (1 - up) * 0.3; _p.set(sx * 0.4, -0.2, -1); }
      ik(ar.root, ar.target, L_UPPER, L_FORE, _p, ar.mid, ar.end); ar.bend.copy(_p);
      seg(ar.up, ar.root, ar.mid, ar.bend, -1); seg(ar.fore, ar.mid, ar.end, ar.bend, -1);
      ar.hand.position.copy(ar.end); ar.hand.quaternion.copy(ar.fore.quaternion);
    }
  }

  // back onto the bike, from a ragdoll or from walking
  endRagdoll(bikeGroup) {
    if (!this.ragdoll && !this.walking) return;
    this.ragdoll = false; this.walking = false;
    bikeGroup.add(this.group);
    this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0);
    this.head.visible = !this.firstPerson;
  }

  updateRagdoll(dt, rag) {
    const P = this.pts, Q = this.prev, T = this.terrain;
    const n = Math.max(1, Math.min(6, Math.round(dt * 120))), h = dt / n;
    for (let it = 0; it < n; it++) {
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = Q[i];
        const vx = (p.x - q.x) * 0.998, vy = (p.y - q.y) * 0.998 - 9.81 * h * h, vz = (p.z - q.z) * 0.998;
        q.copy(p); p.x += vx; p.y += vy; p.z += vz;
      }
      for (let k = 0; k < 5; k++) {
        for (let c = 0; c < this.links.length; c++) {
          const l = this.links[c], a = P[l.a], b = P[l.b];
          _d.subVectors(b, a);
          const len = _d.length() || 1e-6;
          if (l.min && len >= l.d) continue;
          _d.multiplyScalar(((len - l.d) / len) * 0.5);
          a.add(_d); b.sub(_d);
        }
      }
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = Q[i], r = i === 0 ? 0.14 : 0.09;
        const g = T.height(p.x, p.z) + r;
        if (p.y < g) {
          // land, lose most of the bounce, scrub speed along the ground
          const vy = p.y - q.y;
          p.y = g; q.y = g + vy * 0.25;
          q.x += (p.x - q.x) * 0.1; q.z += (p.z - q.z) * 0.1;
        }
        if (i < 5 || i > 10) T.query(p.x, p.z, 0.3, (o) => {
          if (o.carOnly || o.y1 < p.y - 0.05) return;
          const pen = circleVsObstacle(o, p.x, p.z, 0.12, _hit);
          if (pen > 0) { p.x += _hit.nx * pen; p.z += _hit.nz * pen; }
        });
      }
    }
    // draw the body through the points
    const hipM = _t.addVectors(P[3], P[4]).multiplyScalar(0.5);
    const up = _p.addVectors(P[1], P[2]).multiplyScalar(0.5).sub(hipM).normalize();
    const left = _d.subVectors(P[1], P[2]).normalize();
    const fwd = _f.crossVectors(left, up).normalize();
    left.crossVectors(up, fwd);
    _m.makeBasis(left, up, fwd);
    this.torso.quaternion.setFromRotationMatrix(_m);
    this.torso.position.copy(hipM);
    this.head.rotation.set(0.15, 0, 0);
    for (let s = 0; s < 2; s++) {
      const a = this.arm[s], l = this.leg[s];
      Rider.bendOf(a, P[1 + s], P[5 + s], P[7 + s]); Rider.bendOf(l, P[3 + s], P[9 + s], P[11 + s]);
      seg(a.up, P[1 + s], P[5 + s], a.bend, -1); seg(a.fore, P[5 + s], P[7 + s], a.bend, -1);
      a.hand.position.copy(P[7 + s]); a.hand.quaternion.copy(a.fore.quaternion);
      seg(l.up, P[3 + s], P[9 + s], l.bend, 1); seg(l.fore, P[9 + s], P[11 + s], l.bend, 1);
      if (this.style === 'new') {
        // the boot: toes the way the knee points, its top up the shin, the ankle on the joint
        l.foot.quaternion.copy(l.fore.quaternion).multiply(_flip);
        l.foot.position.set(0, 0.03, -0.06).applyQuaternion(l.foot.quaternion).negate().add(P[11 + s]);
      } else { l.foot.position.copy(P[11 + s]); l.foot.quaternion.copy(l.fore.quaternion); }
    }
    // the camera and the cops track the body, not the scripted estimate
    rag.x = hipM.x; rag.y = hipM.y; rag.z = hipM.z;
  }

  // ---- turning with the body
  // A rider doesn't tip over in one piece with the bike. They keep their shoulders up over the
  // turn and push the bike down under them with their hips and knees, so the bike leans further
  // than they do, and the two together lean just as far as the turn needs (the physics' lean is
  // the pair's). How far the bike goes past them depends on its weight against theirs: a 14 kg
  // BMX goes over freely while the rider barely moves, a 105 kg dirt bike only gets more lean
  // if the rider leans less. Throwing the bike from one side to the other, the hips shove it
  // and the bike leads, the shoulders follow. Called before the bike is posed: returns how much
  // further than the pair the bike itself leans.
  turnPose(dt, phys, spec) {
    const tp = this.tp, w = this.w;
    dt = Math.min(dt, 1 / 20);
    const on = phys.crashed ? 0 : (1 - w.air) * (1 - w.stop) * (1 - 0.6 * w.stand);
    const lean = phys.lean || 0, lv = phys.leanVel || 0;
    // the hips' shove: how hard the bike is being thrown over right now (on two wheels or one)
    const push = clamp((lv - (tp.lv ?? lv)) / Math.max(dt, 1e-3) / 14, -1, 1) * on;
    tp.lv = lv;
    tp.push += (push - tp.push) * Math.min(1, dt / 0.08);
    // the bike's lean past the pair's: a share of the turn, plus a lead while the hips shove. A
    // pedal bike is light enough that the rider's lean all but is the pair's, so it goes past
    // less (and keeps its inside pedal off the road)
    const pedal = spec.cls === 'pedal', share = pedal ? 0.3 : 0.45, most = pedal ? 0.18 : 0.28, deepest = pedal ? 0.86 : 0.95;
    let eT = (clamp(share * lean, -most, most) + 0.08 * tp.push) * on;
    eT = clamp(eT, -deepest - lean, deepest - lean); // footpegs off the road
    // the rider's share: whatever keeps bike + rider at the pair's lean (by weight and height)
    const q = clamp(((spec.totalMass || 85) - 70) * 0.55 / 70, 0.1, 0.95);
    // the bike follows briskly; the shoulders a touch behind it on a softer spring, so they sway
    // with a quick change of side
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, wn = 14, wr = 11;
    for (let i = 0; i < n; i++) {
      tp.ev += (wn * wn * (eT - tp.e) - 2 * 0.75 * wn * tp.ev) * h; tp.e += tp.ev * h;
      tp.relV += (wr * wr * (tp.e * (1 + q) - tp.rel) - 2 * 0.55 * wr * tp.relV) * h; tp.rel += tp.relV * h;
    }
    // the hips slide across the seat to the outside of the turn, and shove the other way to throw it
    tp.hip += ((-0.08 * clamp(tp.e / 0.28, -1, 1) - 0.045 * tp.push) * on - tp.hip) * Math.min(1, dt / 0.1);
    // shoulders turn into the corner, eyes further still
    const turn = clamp(lean / 0.7, -1, 1) * on;
    tp.twist += (0.3 * turn - tp.twist) * Math.min(1, dt / 0.15);
    tp.look += ((0.42 * turn + 0.12 * (phys.steer || 0)) * (1 - w.air * 0.5) - tp.look) * Math.min(1, dt / 0.12);
    // how far over the rider's shoulders are in the world: the head levels most of it out
    tp.upright = (lean + tp.e - tp.rel) * LEAN_LOOK;
    return tp.e;
  }

  // tr: { one, no, stand, drag } booleans. ground: world Y under the rear wheel.
  update(dt, phys, model, tr, ground) {
    this.t += dt;
    const w = this.w, k = Math.min(1, dt * 9);
    const air = !phys.rearContact && !phys.frontContact && phys.airTime > 0.1;
    const stopped = Math.abs(phys.speed) < 0.7 && phys.rearContact && phys.frontContact && !tr.stand;
    w.one += ((tr.one ? 1 : 0) - w.one) * k;
    w.no += ((tr.no ? 1 : 0) - w.no) * k;
    w.stand += ((tr.stand ? 1 : 0) - w.stand) * k;
    w.drag += ((tr.drag ? 1 : 0) - w.drag) * k;
    // a hand on the tarmac counts as a hand drag
    w.hand += ((this.handContact && (w.one > 0.5 || w.no > 0.5) ? 1 : 0) - w.hand) * Math.min(1, dt * 8);
    w.stop += ((stopped ? 1 : 0) - w.stop) * Math.min(1, dt * 6);
    // in a wheelie the feet hook under the pegs; with the foot brake kit the right foot presses it
    const wheeling = phys.rearContact && !phys.frontContact && phys.pitch - (phys.groundPitch || 0) > 0.15;
    this.hook = (this.hook || 0) + ((wheeling ? 1 : 0) - (this.hook || 0)) * Math.min(1, dt * 7);
    const fb = model.spec.footBrake && phys.brakeIn > 0.15 && !phys.crashed ? Math.min(1, phys.brakeIn) : 0;
    this.press = (this.press || 0) + (fb - (this.press || 0)) * Math.min(1, dt * 14);
    w.air += ((air ? 1 : 0) - w.air) * Math.min(1, dt * 7);

    const A = model.anchors, cls = model.style;
    const lean = phys.comShift, hop = phys.hopCharge / 0.3;
    const wheelie = clamp(phys.pitch, -0.7, 1.2);
    const standG = w.stand * (1 - w.air), superman = w.stand * w.air;
    // deep wheelies (bikes that go past vertical): the rider stays sat on the seat and keeps
    // leaning back as the bike comes over, instead of rotating with it
    const overT = wheeling && !phys.crashed && model.spec.loopAngle > 1.6 ? Math.max(0, phys.pitch - 1.2) * (1 - w.stand) : 0;
    this.over = (this.over || 0) + (overT - (this.over || 0)) * Math.min(1, dt * 8);
    const over = this.over;

    // ---- hips & torso
    const base = cls === 'emoto' ? 0.3 : cls === 'moped' ? 0.2 : cls === 'mtb' ? 0.52 : 0.36;
    let pitch = base + (wheelie > 0 ? wheelie * 0.5 : wheelie * 0.35) - lean * 0.2 + hop * 0.25 - w.no * 0.3 + standG * 0.5 + superman * 0.85;
    pitch = clamp(pitch, -0.25, 1.35) + over * 0.95;
    this.torsoPitch += (pitch - this.torsoPitch) * Math.min(1, dt * 10);
    const hip = this.hip;
    hip.set(0, A.seat.y + 0.09, A.seat.z - 0.02);
    hip.z += -lean * 0.11 - Math.max(0, wheelie) * 0.06;
    hip.y += -hop * 0.07 + standG * 0.43 + superman * 0.28 + Math.abs(lean) * 0.02;
    hip.z += standG * 0.08 - superman * 0.25;
    // turning (see turnPose): hips across the seat, shoulders held up against the bike's lean and
    // turned into the corner, the head level and looking through it. Walking pace, with no lean
    // to speak of, the rider just leans a little into the bars.
    const tp = this.tp, slow = 1 - clamp((Math.abs(phys.speed) - 1) / 2, 0, 1);
    hip.x = phys.steer * 0.02 + w.stop * 0.04 + tp.hip;
    this.torso.position.copy(hip);
    this.torso.rotation.set(this.torsoPitch, phys.steer * 0.12 * (1 - w.no) + tp.twist, -phys.steer * 0.06 * slow + w.one * 0.08 + tp.rel * LEAN_LOOK, 'YXZ');
    this.head.rotation.set(clamp(0.12 + phys.pitch - this.torsoPitch, -0.9, 0.8), phys.steer * 0.3 * slow + tp.look, 0.7 * tp.upright);
    this.torso.updateMatrix();
    // the bike's own lean, for which elbow rides high and which knee opens
    const bikeLean = ((phys.lean || 0) + tp.e) * LEAN_LOOK;
    const dirt = cls === 'emoto';

    // ---- arms
    model.fork.updateMatrix();
    const ft = model.fork.parent; ft.updateMatrix();
    this._gl.copy(model.gripL.position).applyMatrix4(model.fork.matrix).applyMatrix4(ft.matrix);
    this._gr.copy(model.gripR.position).applyMatrix4(model.fork.matrix).applyMatrix4(ft.matrix);
    for (let s = 0; s < 2; s++) {
      const a = this.arm[s], sx = s === 0 ? 1 : -1;
      a.root.set(sx * SHOULDER_W, TORSO - 0.04, 0).applyMatrix4(this.torso.matrix);
      a.target.copy(s === 0 ? this._gl : this._gr);
      a.target.y += 0.02;
      // free-hand poses
      // free hands hang loose (no animation): the left on a one-hander, both on a no-hander
      const free = s === 0 ? Math.max(w.one, w.no) : w.no;
      if (free > 0.01) a.target.lerp(this._swingHand(s, dt, a.root, model, ground), free);
      // (keep tracking the shoulder, so a hand let go at speed starts moving with the bike)
      else { const st = this._sw[s]; st.prev.copy(a.root); model.group.localToWorld(st.prev); st.ok = true; st.on = false; st.contact = false; this.handContacts[s] = false; this.handContact = this._sw[0].contact || this._sw[1].contact; }
      // elbows out (up and out on a motor bike: the attack position), the outside one riding
      // high over the grip as the bike leans away beneath it
      const outside = clamp(-sx * bikeLean / 0.6, 0, 1);
      _p.set(sx * 1, (dirt ? -0.32 : -0.5) + 0.55 * outside, -0.5);
      ik(a.root, a.target, L_UPPER, L_FORE, _p, a.mid, a.end); a.bend.copy(_p);
      seg(a.up, a.root, a.mid, a.bend, -1); seg(a.fore, a.mid, a.end, a.bend, -1);
      a.hand.position.copy(a.end); a.hand.quaternion.copy(a.fore.quaternion);
    }

    // ---- legs
    if (model.crank) this.crankA = model.crank.rotation.x;
    for (let s = 0; s < 2; s++) {
      const l = this.leg[s], sx = s === 0 ? 1 : -1;
      l.root.set(sx * HIP_W, -0.02, 0).applyMatrix4(this.torso.matrix);
      const peg = s === 0 ? A.pegL : A.pegR;
      l.target.copy(peg);
      if (model.crank) {
        // feet ride the pedals
        const r = model.crankLen * (s === 0 ? -1 : 1);
        l.target.set(peg.x, A.bb.y + r * Math.cos(this.crankA), A.bb.z + r * Math.sin(this.crankA));
      }
      l.target.y += 0.085; l.target.z -= 0.03;
      if (!model.crank) {
        // toes under the peg, the top of the boot against it
        const hook = this.hook * (1 - w.stand) * (1 - w.air * 0.5);
        if (hook > 0.01) { l.target.y -= 0.13 * hook; l.target.z += 0.035 * hook; }
        // right foot pushes the foot brake: up against the peg
        if (s === 1 && this.press > 0.01) l.target.y += 0.045 * this.press;
      }
      // kick-starting: the right foot rides the kickstarter's pad down
      if (s === 1 && model.kickW > 0.01) { _t.copy(A.kick); _t.y += 0.07; l.target.lerp(_t, model.kickW); }
      if (standG > 0.01) { _t.set(sx * 0.07, A.seat.y + 0.1, A.seat.z + (s ? 0.1 : -0.06)); l.target.lerp(_t, standG); }
      if (superman > 0.01) { _t.copy(l.root); _t.x += sx * 0.04; _t.y += 0.06; _t.z -= 0.86; l.target.lerp(_t, superman); }
      if (s === 0) {
        const down = Math.max(w.drag * (1 - w.air), w.stop);
        if (down > 0.01 && ground !== undefined) {
          // plant / drag the left foot on the tarmac
          const g = model.group;
          const hx = Math.sin(phys.yaw), hz = Math.cos(phys.yaw);
          const back = w.drag > w.stop ? -0.25 : A.seat.z + 0.15;
          this._foot.set(g.position.x + hz * 0.34 + hx * back, ground + 0.09, g.position.z - hx * 0.34 + hz * back);
          g.worldToLocal(this._foot);
          l.target.lerp(this._foot, down);
        }
        const out = w.drag * w.air;
        if (out > 0.01) { _t.copy(l.root); _t.x += 0.72; _t.y += 0.1; _t.z += 0.3; l.target.lerp(_t, out); }
      }
      // the inside knee opens towards the corner
      const inside = clamp(sx * bikeLean / 0.6, 0, 1);
      _p.set(sx * (0.35 + 0.9 * inside), 0.35, 1);
      ik(l.root, l.target, L_THIGH, L_SHIN, _p, l.mid, l.end); l.bend.copy(_p);
      seg(l.up, l.root, l.mid, l.bend, 1); seg(l.fore, l.mid, l.end, l.bend, 1);
      l.foot.position.copy(l.end); l.foot.position.z += 0.06; l.foot.position.y -= 0.03;
      const toes = model.crank ? 0 : -0.45 * this.hook * (1 - w.stand) - (s === 1 ? 0.25 * this.press : 0);
      l.foot.rotation.set(superman * 1.2 + (s === 0 ? w.drag * (1 - w.air) * 0.4 : 0) + toes, 0, 0);
    }
  }

  // A free hand (s: 0 left, 1 right): no animation, just a weight on a two-part arm hanging from
  // the shoulder. It lags behind when the bike moves, swings with the bumps, and when the
  // rider leans far enough it touches the road and drags behind. Returns a rider-space target.
  _swingHand(s, dt, root, model, ground) {
    const st = this._sw[s], sx = s === 0 ? 1 : -1;
    // in a deep wheelie the rider reaches down for the road
    const g = model.group, S = st.S.copy(root), P = st.P, Q = st.Q, L = (L_UPPER + L_FORE) * (1.02 + 0.4 * Math.min(1, (this.over || 0) * 1.5));
    g.localToWorld(S);
    dt = Math.min(dt, 1 / 30);
    if (!st.ok) { st.prev.copy(S); st.ok = true; }
    if (!st.on || P.distanceTo(S) > 3) {
      // let go of the bar: start where the hand is, moving with the shoulder
      st.on = true;
      P.copy(S); P.y -= L * 0.8;
      Q.copy(P).sub(S).add(st.prev);
    }
    // a loose elbow takes the energy out of the swing (relative to the shoulder, which is doing
    // the bike's speed), so it settles hanging down instead of trailing like a flag
    const damp = Math.pow(0.02, dt), sp = st.prev;
    const ux = S.x - sp.x, uy = S.y - sp.y, uz = S.z - sp.z;
    const vx = ux + (P.x - Q.x - ux) * damp, vy = uy + (P.y - Q.y - uy) * damp, vz = uz + (P.z - Q.z - uz) * damp;
    Q.copy(P);
    P.x += vx; P.y += vy - 9.81 * dt * dt; P.z += vz;
    // the arm can bend but not stretch
    const reach = () => { const d = P.distanceTo(S); if (d > L) P.sub(S).multiplyScalar(L / d).add(S); };
    // the road under the glove (only the ground below the shoulder: never a wall or roof the
    // hand has swung into)
    const gy = (this.terrain ? this.terrain.height(P.x, P.z) : ground ?? -1e9) + 0.045;
    const onRoad = ground === undefined || gy < ground + 0.6;
    if (P.y <= gy && onRoad) {
      // the glove stops on the road and drags along: friction, then while the shoulder is close
      // enough it stays down and is pulled along behind it, instead of the arm lifting it off
      P.y = gy; Q.y = P.y;
      Q.x += (P.x - Q.x) * 0.8; Q.z += (P.z - Q.z) * 0.8;
      const dy = S.y - gy;
      if (dy < L * 0.98) {
        const ex = P.x - S.x, ez = P.z - S.z, hd = Math.hypot(ex, ez), maxH = Math.sqrt(L * L - dy * dy);
        if (hd > maxH) { P.x = S.x + (ex * maxH) / hd; P.z = S.z + (ez * maxH) / hd; }
      } else reach();
    } else reach();
    // stay out on this arm's side of the body
    const l = this._hl.copy(P); g.worldToLocal(l);
    if (l.x * sx < SHOULDER_W * 0.7) { l.x = sx * SHOULDER_W * 0.7; g.localToWorld(l); P.copy(l); }
    // within a few centimetres counts: the glove is skimming the tarmac
    st.contact = P.y <= gy + 0.07 && onRoad;
    st.prev.copy(S);
    this.handContacts[s] = st.contact;
    this.handContact = this._sw[0].contact || this._sw[1].contact;
    return g.worldToLocal(this._hl.copy(P));
  }

  headWorld(out) {
    return this.head.getWorldPosition(out);
  }
}
