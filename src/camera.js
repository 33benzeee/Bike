// Camera rig: free-look chase, far chase, first-person and handlebar views.
import * as THREE from 'three';
import { circleVsObstacle } from './world/terrain.js';
import { LEAN_LOOK } from './rider.js';

export const CAM_MODES = [
  { id: 'move', label: 'Move cam' },
  { id: 'far', label: 'Far chase' },
  { id: 'first', label: 'First person' },
  { id: 'bars', label: 'Handlebar cam' },
];

export const ZOOM_MIN = 0.4, ZOOM_MAX = 2.2;
// closer in, the camera also drops lower so you still see over the rider's shoulder
const zh = (z) => 0.75 + 0.25 * z;
const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _h = { nx: 0, nz: 0 };
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class CameraRig {
  constructor(camera, terrain) {
    this.camera = camera; this.terrain = terrain;
    this.mode = 0; this.yaw = 0; this.side = 0; this.shake = 0; this.fov = 65; this.snap = true;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.orbit = 0;
    // zoom: 1 = normal distance, smaller = closer (scroll, pinch, + / -)
    this.zoom = 1;
    // move cam: where the player has swung the view, relative to straight behind
    this.lookYaw = 0; this.lookPitch = 0; this.lookT = 99; this.dragging = false;
  }

  get id() { return CAM_MODES[this.mode].id; }
  next() { this.mode = (this.mode + 1) % CAM_MODES.length; this.snap = true; return CAM_MODES[this.mode]; }
  set(id) { const i = CAM_MODES.findIndex((m) => m.id === id); if (i >= 0) { this.mode = i; this.snap = true; } }
  zoomBy(f) { this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.zoom * f)); return this.zoom; }
  setZoom(z) { this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, +z || 1)); }
  kick(a) { this.shake = Math.min(1, this.shake + a); }

  // move cam: swing the view by a drag (pixels) or a stick (already scaled)
  lookBy(dx, dy, k = 0.0058) {
    this.lookYaw -= dx * k; this.lookPitch = Math.max(-0.22, Math.min(1.15, this.lookPitch + dy * k * 0.8));
    const tau = Math.PI * 2; this.lookYaw = ((((this.lookYaw + Math.PI) % tau) + tau) % tau) - Math.PI;
    this.lookT = 0;
  }

  // ...and drift back behind the rider once they have let go and are moving
  _settle(dt, speed) {
    if (this.id !== 'move') { this.lookYaw = 0; this.lookPitch = 0; return; }
    this.lookT += dt;
    if (this.dragging || this.lookT < 2.2 || speed < 2) return;
    const k = 1 - Math.min(1, dt * 2.4);
    this.lookYaw *= k; this.lookPitch *= k;
  }

  _blocked(x, z) {
    let hit = false;
    this.terrain.query(x, z, 0.5, (o) => { if (!hit && o.y1 > 4 && circleVsObstacle(o, x, z, 0.35, _h) > 0) hit = true; });
    return hit;
  }

  // menu / garage orbit
  orbitAround(dt, x, y, z, dist = 5.5, height = 1.6, speed = 0.25) {
    this.orbit += dt * speed;
    this.camera.position.set(x + Math.sin(this.orbit) * dist, y + height, z + Math.cos(this.orbit) * dist);
    this.camera.lookAt(x, y + 0.7, z);
    this.camera.fov += (50 - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
    this.snap = true;
  }

  // third-person follow while walking
  foot(dt, f) {
    const cam = this.camera;
    this.yaw += angDiff(f.yaw, this.yaw) * Math.min(1, dt * 3.2);
    this._settle(dt, Math.abs(f.speed || 0));
    const a = this.yaw + this.lookYaw, sx = Math.sin(a), sz = Math.cos(a), R = 4.4 * this.zoom, up = Math.sin(this.lookPitch) * R;
    let d = R * Math.cos(this.lookPitch), cx = f.x - sx * d, cz = f.z - sz * d;
    if (this._blocked(cx, cz)) for (let k = 0.8; k > 0.2; k -= 0.15) { cx = f.x - sx * d * k; cz = f.z - sz * d * k; if (!this._blocked(cx, cz)) break; }
    _v.set(cx, Math.max(f.y + 2.1 * zh(this.zoom) + up, this.terrain.height(cx, cz) + 0.6), cz);
    _t.set(f.x, f.y + 1.2, f.z);
    if (this.snap) { this.pos.copy(_v); this.look.copy(_t); this.snap = false; }
    this.pos.lerp(_v, Math.min(1, dt * 6)); this.look.lerp(_t, Math.min(1, dt * 10));
    cam.position.copy(this.pos); cam.lookAt(this.look);
    this.fov += (62 - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  update(dt, phys, model, rider) {
    const cam = this.camera, id = this.id;
    const speed = Math.abs(phys.speed);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * this.shake * 0.12;
    let fovT = 64 + Math.min(22, speed * 0.75);
    this._settle(dt, speed);

    if (phys.crashed) {
      // watch the rider tumble
      const r = phys.rag;
      _t.set(r.x, r.y + 0.5, r.z);
      _v.set(r.x - Math.sin(this.yaw) * 5.5, r.y + 2.6, r.z - Math.cos(this.yaw) * 5.5);
      this.pos.lerp(_v, Math.min(1, dt * 3)); this.look.lerp(_t, Math.min(1, dt * 6));
      cam.position.copy(this.pos); cam.lookAt(this.look);
      fovT = 60;
    } else if (id === 'far' || id === 'move') {
      const far = id === 'far', turned = Math.min(1, Math.abs(this.lookYaw) * 2 + Math.abs(this.lookPitch) * 2);
      // follow where the bike is going, not every twitch of the bars
      // (rolling backwards, the bike still faces the way it was: don't swing round to the travel)
      const travel = phys.speed > 2.5 ? Math.atan2(phys.vx, phys.vz) : phys.speed < -2.5 ? Math.atan2(-phys.vx, -phys.vz) : phys.yaw;
      const want = phys.yaw + angDiff(travel, phys.yaw) * 0.5;
      this.yaw += angDiff(want, this.yaw) * Math.min(1, dt * (far ? 3 : 4.2));
      const wheelie = phys.wheelieT > 0.15 || (phys.pitch < -0.25 && phys.frontContact);
      this.side += ((wheelie && !far ? 1 - turned : 0) - this.side) * Math.min(1, dt * 2.2);
      const reach = ((far ? 9 : 4.7) + speed * 0.045) * this.zoom, dist = reach * Math.cos(this.lookPitch), height = ((far ? 4.4 : 1.75) - this.side * 0.5) * zh(this.zoom) + Math.sin(this.lookPitch) * reach;
      const a = this.yaw + this.lookYaw, sx = Math.sin(a), sz = Math.cos(a);
      _t.set(phys.x + sx * 1.2, phys.y + 0.45, phys.z + sz * 1.2);
      // swing out to the right during wheelies so you can read the angle
      const off = this.side * 1.9 * Math.min(1, this.zoom);
      let cx = phys.x - sx * dist - sz * off, cz = phys.z - sz * dist + sx * off;
      // pull in if a building is in the way
      if (this._blocked(cx, cz)) {
        for (let f = 0.85; f > 0.15; f -= 0.14) {
          cx = phys.x - sx * dist * f - sz * off * f; cz = phys.z - sz * dist * f + sx * off * f;
          if (!this._blocked(cx, cz)) break;
        }
      }
      const gy = this.terrain.height(cx, cz);
      _v.set(cx, Math.max(phys.y - 0.6 + height, gy + 0.5), cz);
      if (this.snap) { this.pos.copy(_v); this.look.copy(_t); this.snap = false; }
      this.pos.x += (_v.x - this.pos.x) * Math.min(1, dt * 9);
      this.pos.z += (_v.z - this.pos.z) * Math.min(1, dt * 9);
      this.pos.y += (_v.y - this.pos.y) * Math.min(1, dt * 5);
      this.look.lerp(_t, Math.min(1, dt * 12));
      cam.position.copy(this.pos);
      cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh;
      cam.lookAt(this.look);
      cam.rotation.z += -phys.lean * 0.07;
    } else {
      this.yaw = phys.yaw;
      if (id === 'first') {
        rider.headWorld(_v);
        const hx = Math.sin(phys.yaw), hz = Math.cos(phys.yaw);
        cam.position.set(_v.x + hx * 0.06, _v.y + 0.06, _v.z + hz * 0.06);
        cam.rotation.set(phys.pitch * 0.45 - 0.26, phys.yaw + Math.PI - phys.steer * 0.08, phys.lean * LEAN_LOOK * 0.65, 'YXZ');
        fovT += 12;
      } else {
        // bolted to the bars: you feel every degree (the bike's own lean, deeper than the rider's)
        _v.set(0, 0.42, -0.12); model.fork.localToWorld(_v);
        cam.position.copy(_v);
        cam.rotation.set(phys.pitch * 0.9 - 0.12, phys.yaw + Math.PI, (phys.lean + ((rider && rider.tp) ? rider.tp.e : 0)) * LEAN_LOOK * 0.9, 'YXZ');
        fovT += 16;
      }
      fovT *= Math.max(0.5, Math.min(1, this.zoom)); // zooming in on these views narrows them
      cam.position.y += (Math.random() - 0.5) * sh;
      this.pos.copy(cam.position); this.snap = false;
    }
    this.fov += (fovT - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
