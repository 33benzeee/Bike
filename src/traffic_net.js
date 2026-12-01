// Civilian traffic on a road network of any shape (the maps built in Blender): cars follow
// their lane along each road, take a curve through each junction, stop for the lights, queue
// behind each other and brake for the bike. Also renders the parked cars. Same interface as
// Traffic (traffic.js), which keeps running the old grid city.
import * as THREE from 'three';
import { Batch, mat } from './world/geo.js';
import { carGeometry } from './traffic.js';
import { netLight } from './world/roadnet.js';

const _m = new THREE.Matrix4(), _c = new THREE.Color(), _p = {};

export class TrafficNet {
  constructor(scene, terrain, city, count, shadows = true) {
    this.scene = scene; this.terrain = terrain; this.city = city; this.net = city.net;
    this.cars = []; this.dyn = []; this.time = Math.random() * 100;
    this.onNearMiss = null; this.onHonk = null;
    this.group = new THREE.Group(); scene.add(this.group);
    this.edges = this.net.trafficEdges();

    const parked = [city.parked.filter((p) => p.type === 0), city.parked.filter((p) => p.type === 1)];
    const perType = this.edges.length ? [Math.ceil(count * 0.72), Math.floor(count * 0.28)] : [0, 0];
    const paintMat = new THREE.MeshLambertMaterial({ vertexColors: false });
    const trimMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.inst = [];
    for (let t = 0; t < 2; t++) {
      const g = carGeometry(t), total = Math.max(1, parked[t].length + perType[t]);
      const paint = new THREE.InstancedMesh(g.paint, paintMat, total);
      const trim = new THREE.InstancedMesh(g.trim, trimMat, total);
      paint.castShadow = trim.castShadow = shadows; paint.frustumCulled = trim.frustumCulled = false;
      paint.count = trim.count = parked[t].length + perType[t];
      parked[t].forEach((p, k) => {
        _m.copy(mat(p.x, p.y, p.z, 0, p.rot, 0));
        paint.setMatrixAt(k, _m); trim.setMatrixAt(k, _m); paint.setColorAt(k, _c.set(p.color));
      });
      this.inst.push({ paint, trim, base: parked[t].length });
      this.group.add(paint, trim);
      for (let k = 0; k < perType[t]; k++) {
        const car = { type: t, idx: parked[t].length + k, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, vmax: 9 + Math.random() * 4.5, len: g.len, hx: 0.95, hz: g.len / 2, stuck: 0, prevF: 0, hitT: 0, honkT: 0, dynO: null };
        car.dynO = { t: 0, x: 0, z: 0, hx: 0.98, hz: g.len / 2 + 0.05, c: 1, s: 0, y0: 0, y1: t ? 1.95 : 1.45, h: t ? 1.95 : 1.45, vx: 0, vz: 0, ref: car, stamp: 0 };
        paint.setColorAt(car.idx, _c.set(city.carColors[Math.floor(Math.random() * city.carColors.length)]));
        this.cars.push(car);
      }
      if (paint.instanceColor) paint.instanceColor.needsUpdate = true;
    }
    this._buildLights();
    for (const c of this.cars) this._spawn(c, 0, 0, 30, 260);
  }

  // ---- traffic lights: a pole beside each approach to a lit junction --------------------------
  _buildLights() {
    const poles = new Batch(), heads = [], T = this.terrain, net = this.net;
    for (const n of net.nodes) {
      if (!n.light) continue;
      for (const l of n.tlegs) {
        // approaching driver travels -o; the pole stands on the right-hand kerb by the stop line
        const ux = -l.ox, uz = -l.oz, rx = -uz, rz = ux;
        const back = n.stop - 1.2, side = l.e.half + 1.0;
        const px = n.x - ux * back + rx * side, pz = n.z - uz * back + rz * side;
        if (net.onRoad(px, pz, 0.4)) continue;
        const y = T.height(px, pz);
        poles.color(0x33363b).box(px, y, pz, 0.16, 5.4, 0.16);
        const hx = px - rx * 3.4, hz = pz - rz * 3.4;
        poles.box((px + hx) / 2, y + 5.2, (pz + hz) / 2, Math.abs(rx) * 3.4 + 0.12, 0.12, Math.abs(rz) * 3.4 + 0.12, { bottom: true });
        poles.color(0x15171a).box(hx, y + 4.15, hz, 0.42, 1.2, 0.42, { bottom: true });
        T.addCircle(px, pz, 0.13, y - 0.5, y + 6);
        heads.push({ n, phase: l.phase, x: hx - ux * 0.23, y, z: hz - uz * 0.23, state: -1 });
      }
    }
    this.heads = heads;
    if (!heads.length) return;
    this.group.add(poles.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }), { cast: true }));
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshBasicMaterial(), heads.length * 3);
    this.lamps.frustumCulled = false;
    heads.forEach((h, k) => {
      for (let i = 0; i < 3; i++) { this.lamps.setMatrixAt(k * 3 + i, _m.makeTranslation(h.x, h.y + 5.1 - i * 0.36, h.z)); this.lamps.setColorAt(k * 3 + i, _c.set(0x222222)); }
    });
    this.group.add(this.lamps);
  }

  _updateLights() {
    if (!this.lamps) return;
    let dirty = false;
    const ON = [0x2bff5a, 0xffc21a, 0xff2a1a], OFF = [0x0c2a12, 0x2a2208, 0x2a0a08];
    this.heads.forEach((h, k) => {
      const s = netLight(h.n, h.phase, this.time);
      if (s === h.state) return;
      h.state = s; dirty = true;
      this.lamps.setColorAt(k * 3, _c.set(s === 2 ? ON[2] : OFF[2]));
      this.lamps.setColorAt(k * 3 + 1, _c.set(s === 1 ? ON[1] : OFF[1]));
      this.lamps.setColorAt(k * 3 + 2, _c.set(s === 0 ? ON[0] : OFF[0]));
    });
    if (dirty) this.lamps.instanceColor.needsUpdate = true;
  }

  // ---- lane following ----------------------------------------------------------------------
  // a car is on edge e travelling dir (1: a->b), s metres from where it entered
  _setLeg(c, l, s, off) {
    c.e = l.e; c.dir = l.dir; c.from = l.dir > 0 ? l.e.a : l.e.b; c.to = l.dir > 0 ? l.e.b : l.e.a;
    c.off = off ?? c.e.lanes[Math.random() < 0.6 ? 0 : c.e.lanes.length - 1];
    c.s = s; c.mode = 0;
    c.leg = c.to.tlegs.find((q) => q.e === c.e && q.dir === -c.dir); // our approach, as a leg of the node ahead
    this._place(c);
  }

  _place(c) {
    this.net.at(c.e, c.s, c.off, c.dir, _p);
    c.x = _p.x; c.z = _p.z; c.yaw = Math.atan2(_p.tx, _p.tz);
  }

  _spawn(c, px, pz, rMin, rMax) {
    const E = this.edges;
    for (let tries = 0; tries < 40; tries++) {
      const e = E[Math.floor(Math.random() * E.length)];
      if (e.len < 30) continue;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const from = dir > 0 ? e.a : e.b;
      const l = from.tlegs.find((q) => q.e === e && q.dir === dir);
      if (!l) continue;
      this._setLeg(c, l, 14 + Math.random() * Math.max(1, e.len - 30));
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < rMin || d > rMax) continue;
      let clear = true;
      for (const o of this.cars) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 9) { clear = false; break; }
      if (!clear) continue;
      c.speed = c.vmax * 0.8; c.stuck = 0;
      return;
    }
  }

  _nextLeg(c) {
    const n = c.to;
    const inX = Math.sin(c.yaw), inZ = Math.cos(c.yaw);
    const opts = [];
    for (const l of n.tlegs) {
      if (l.e === c.e && l.dir === -c.dir && n.tlegs.length > 1) continue; // no U-turns unless it's a dead end
      const straight = l.ox * inX + l.oz * inZ;
      opts.push({ l, w: straight > 0.8 ? 3 : 1 });
    }
    let r = Math.random() * opts.reduce((s, o) => s + o.w, 0), pick = opts[0];
    for (const o of opts) { r -= o.w; if (r <= 0) { pick = o; break; } }
    const l = pick.l;
    const keep = pick.w === 3 && l.e.lanes.includes(c.off);
    const off2 = keep ? c.off : l.e.lanes[0];
    const s2 = Math.min(n.enter, l.e.len * 0.4);
    this.net.at(l.e, s2, off2, l.dir, _p);
    c.p0x = c.x; c.p0z = c.z; c.p2x = _p.x; c.p2z = _p.z;
    // control point: where the incoming and outgoing lanes would meet
    const ax = Math.sin(c.yaw), az = Math.cos(c.yaw), bx = _p.tx, bz = _p.tz;
    const den = ax * bz - az * bx;
    let p1x = (c.p0x + c.p2x) / 2, p1z = (c.p0z + c.p2z) / 2;
    if (Math.abs(den) > 0.15) {
      const t = ((c.p2x - c.p0x) * bz - (c.p2z - c.p0z) * bx) / den;
      const ix = c.p0x + ax * t, iz = c.p0z + az * t;
      if (t > 0 && Math.hypot(ix - n.x, iz - n.z) < n.half + 12) { p1x = ix; p1z = iz; }
    }
    c.p1x = p1x; c.p1z = p1z;
    c.tLen = Math.hypot(c.p1x - c.p0x, c.p1z - c.p0z) + Math.hypot(c.p2x - c.p1x, c.p2z - c.p1z) || 1;
    c.t = 0; c.mode = 1;
    c.nl = l; c.ns = s2; c.noff = off2;
  }

  update(dt, player, cops) {
    this.time += dt;
    this._updateLights();
    const cars = this.cars, T = this.terrain;
    this.dyn.length = 0;
    const px = player.x, pz = player.z;

    for (let k = 0; k < cars.length; k++) {
      const c = cars[k];
      if (Math.hypot(c.x - px, c.z - pz) > 300) this._spawn(c, px, pz, 130, 260);

      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      let gap = 60;
      const look = 7 + c.speed * 1.7;
      const probe = (ox, oz, halfLen, width) => {
        const dx = ox - c.x, dz = oz - c.z;
        const f = dx * fx + dz * fz;
        if (f <= 0 || f > look + halfLen) return;
        const l = Math.abs(dx * fz - dz * fx);
        if (l < width) gap = Math.min(gap, f - halfLen - c.hz - 1.2);
      };
      for (let q = 0; q < cars.length; q++) if (q !== k) probe(cars[q].x, cars[q].z, cars[q].hz, 1.7);
      probe(px, pz, 0.8, 1.35);
      if (cops) for (const u of cops) if (u.car) probe(u.x, u.z, 2.3, 1.9);

      let target = c.vmax;
      if (c.mode === 0) {
        const stopS = c.e.len - Math.min(c.to.stop, c.e.len * 0.45), dist = stopS - c.s;
        if (c.to.light && c.leg) {
          const st = netLight(c.to, c.leg.phase, this.time);
          if (dist > -0.5 && (st === 2 || (st === 1 && dist > (c.speed * c.speed) / 9))) gap = Math.min(gap, dist);
        }
        if (dist < 14 && c.to.tlegs.length >= 3) target = Math.min(target, 7.5);
      } else target = 5.5;
      if (c.hitT > 0) { c.hitT -= dt; gap = 0; }
      if (cops && cops.sirens) { for (const u of cops) if (u.chasing && Math.hypot(u.x - c.x, u.z - c.z) < 38) { gap = Math.min(gap, 2); break; } }

      const safe = Math.sqrt(Math.max(0, 2 * 5 * Math.max(0, gap)));
      target = Math.min(target, safe);
      if (c.speed < target) c.speed = Math.min(target, c.speed + 2.6 * dt);
      else c.speed = Math.max(target, c.speed - 8 * dt);
      if (gap < 0.3) c.speed = 0;
      if (c.speed < 0.2 && c.hitT <= 0) { c.stuck += dt; if (c.stuck > 9) { c.stuck = 0; this._spawn(c, px, pz, 130, 260); } } else c.stuck = 0;

      if (c.mode === 0) {
        c.s += c.speed * dt;
        this._place(c);
        if (c.s >= c.e.len - Math.min(c.to.stop, c.e.len * 0.45)) this._nextLeg(c);
      } else {
        c.t += (c.speed * dt) / c.tLen;
        const t = Math.min(1, c.t), u = 1 - t;
        c.x = u * u * c.p0x + 2 * u * t * c.p1x + t * t * c.p2x;
        c.z = u * u * c.p0z + 2 * u * t * c.p1z + t * t * c.p2z;
        const tx = 2 * u * (c.p1x - c.p0x) + 2 * t * (c.p2x - c.p1x), tz = 2 * u * (c.p1z - c.p0z) + 2 * t * (c.p2z - c.p1z);
        if (tx * tx + tz * tz > 1e-4) c.yaw = Math.atan2(tx, tz);
        if (c.t >= 1) this._setLeg(c, c.nl, c.ns, c.noff);
      }

      // sit on the road, nose following the slope
      const hx = Math.sin(c.yaw) * c.hz, hz = Math.cos(c.yaw) * c.hz;
      const yf = T.height(c.x + hx, c.z + hz), yb = T.height(c.x - hx, c.z - hz);
      c.y = (yf + yb) / 2; c.pitch = -Math.atan2(yf - yb, c.hz * 2);
      const inst = this.inst[c.type];
      _m.copy(mat(c.x, c.y, c.z, c.pitch, c.yaw, 0));
      inst.paint.setMatrixAt(c.idx, _m); inst.trim.setMatrixAt(c.idx, _m);

      const dx = px - c.x, dz = pz - c.z, d2 = dx * dx + dz * dz;
      if (d2 < 40 * 40) {
        const o = c.dynO;
        o.x = c.x; o.z = c.z; o.c = Math.cos(c.yaw); o.s = Math.sin(c.yaw); o.y0 = c.y; o.y1 = c.y + o.h;
        o.vx = Math.sin(c.yaw) * c.speed; o.vz = Math.cos(c.yaw) * c.speed;
        this.dyn.push(o);
        const f = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw);
        const l = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw));
        if (c.prevF * f < 0 && l < 2.5 && l > 0.9 && c.hitT <= 0) {
          const rel = Math.hypot(player.vx - o.vx, player.vz - o.vz);
          if (rel > 5 && this.onNearMiss) this.onNearMiss(c, l - 0.95, rel);
        }
        c.prevF = f;
        if (c.honkT > 0) c.honkT -= dt;
        if (gap < 3 && d2 < 64 && c.honkT <= 0 && f > 0) { c.honkT = 4 + Math.random() * 3; if (this.onHonk) this.onHonk(c); }
      } else c.prevF = 0;
    }
    for (const inst of this.inst) { inst.paint.instanceMatrix.needsUpdate = true; inst.trim.instanceMatrix.needsUpdate = true; }
  }

  bumped(car) { if (car && car.hitT !== undefined) { car.hitT = 2.5; car.speed = 0; } }
}
