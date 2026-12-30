// The wobbly man's looks. His skin is one surface over all his bones; it comes with his body in the
// model file (train/make_wobbly.py), and says for every point which bones it hangs on. His eyes are
// drawn where the physics has them: a white ball on his head, and a pupil on a loose weight in it.
import * as THREE from 'three';

const TAU = Math.PI * 2;

/** the skin of a model as a mesh for the bones it hangs on. bone(name): the object that follows that body */
export function skinned(mj, m, bone, mat) {
  const n = m.skin_vertnum[0], g = new THREE.BufferGeometry(), index = new Uint16Array(4 * n), weight = new Float32Array(4 * n), used = new Uint8Array(n), bones = [], back = [], q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let b = 0; b < m.skin_bonebodyid.length; b++) {
    bones.push(bone(mj.mj_id2name(m, mj.mjtObj.mjOBJ_BODY.value, m.skin_bonebodyid[b]))); const P = m.skin_bonebindpos.subarray(3 * b, 3 * b + 3), Q = m.skin_bonebindquat.subarray(4 * b, 4 * b + 4); back.push(new THREE.Matrix4().compose(p.set(...P), q.set(Q[1], Q[2], Q[3], Q[0]), one).invert());
    for (let i = m.skin_bonevertadr[b], end = i + m.skin_bonevertnum[b]; i < end; i++) { const v = m.skin_bonevertid[i], k = 4 * v + used[v]++; index[k] = b; weight[k] = m.skin_bonevertweight[i]; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(m.skin_vert.slice(0, 3 * n), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(m.skin_face.subarray(0, 3 * m.skin_facenum[0])), 1)); g.computeVertexNormals();
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n).fill(1), 3));
  const mesh = new THREE.SkinnedMesh(g, mat); mesh.bind(new THREE.Skeleton(bones, back), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

/** colour every point by the bones it hangs on: how(k) gives bone k's share (0..1) of the way from white to `to` */
export function tint(mesh, how, to) {
  const { skinIndex: I, skinWeight: W, color: C } = mesh.geometry.attributes, a = C.array, e = mesh.skeleton.bones.map((_, k) => how(k));
  for (let v = 0; v < C.count; v++) { let h = 0; for (let k = 0; k < 2; k++) h += W.array[4 * v + k] * e[I.array[4 * v + k]]; a[3 * v] = 1 + (to[0] - 1) * h; a[3 * v + 1] = 1 + (to[1] - 1) * h; a[3 * v + 2] = 1 + (to[2] - 1) * h; } C.needsUpdate = true;
}

/** the balls of his eyes, for his head, and a pupil for each loose weight: { body, geo }. All sizes come from the model */
export function eyes(mj, m, head) {
  const balls = [], pupils = [], own = m.nuser_geom, B = mj.mjtObj.mjOBJ_BODY.value;
  for (let b = head; b < m.nbody; b++) {
    if (b !== head && m.body_parentid[b] !== head) continue; for (let g = m.body_geomadr[b], end = g + m.body_geomnum[b]; g < end; g++) {
      const [mark, wide, r] = m.geom_user.subarray(own * g, own * g + 3), P = m.geom_pos.subarray(3 * g, 3 * g + 3); if (mark !== 9) continue;
      if (b === head) balls.push(new THREE.IcosahedronGeometry(m.geom_size[3 * g], 2).translate(...P)); else if (wide) pupils.push({ body: b, geo: cap(r * 1.045, wide / r) });
    }
  } return { balls, pupils };
}
/** a round piece out of a ball of radius r, its middle on the x axis, reaching a (rad) to every side. Edges as coarse as the rest of him */
function cap(r, a) { const pos = [r, 0, 0], idx = [], n = 11; for (const k of [0.55, 1]) for (let i = 0; i < n; i++) { const t = (i / n) * TAU; pos.push(r * Math.cos(a * k), r * Math.sin(a * k) * Math.cos(t), r * Math.sin(a * k) * Math.sin(t)); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
