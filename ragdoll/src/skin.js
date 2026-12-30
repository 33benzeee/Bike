// The wobbly man's looks. His skin is one surface over all his bones; it comes in a file of its own
// (model/wobbly-skin.json, train/make_wobbly.py), and says for every point which bones it hangs on. His eyes are
// drawn where the physics has them: a white ball on his head, and a pupil on a loose weight in it.
import * as THREE from 'three';

const TAU = Math.PI * 2, WHITE = [1, 1, 1], BLACK = [0.006, 0.004, 0.006];

/**
 * His skin, for view.js: { geo, rest }. geo says for every point on which of his parts it hangs, rest[i] leads from the
 * pose the skin was made in to the frame of part i.
 * @param look the skin, from its file @param own his parts, in the order view.js has them
 */
export function cover(look, own) {
  const g = new THREE.BufferGeometry(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), rest = own.map(() => new THREE.Matrix4()), at = look.bones.map((n) => own.findIndex((o) => o.name === n));
  look.bind.forEach(([x, y, z, w, a, b, c], i) => rest[at[i]].compose(p.set(x, y, z), q.set(a, b, c, w), one).invert());
  g.setAttribute('position', new THREE.Float32BufferAttribute(look.at, 3)); g.setIndex(look.tri); g.computeVertexNormals(); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(look.bone.map((i) => at[i]), 4));
  const W = look.weight.slice(); for (let i = 0; i < W.length; i += 4) { const s = W[i] + W[i + 1] + W[i + 2] + W[i + 3]; for (let k = 0; k < 4; k++) W[i + k] /= s; } g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return { geo: g, rest };
}

/** Senses paints every one of them differently: give this mesh colours of its own (and take them away again) */
export function bare(mesh, on) {
  const all = (mesh.all ||= mesh.geometry); if (!on || mesh.painted) { mesh.geometry = on ? mesh.painted : all; return; }
  const g = (mesh.geometry = mesh.painted = new THREE.BufferGeometry()); g.setIndex(all.index); for (const k in all.attributes) g.setAttribute(k, all.attributes[k]); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * all.attributes.position.count).fill(1), 3));
}

/** colour every point by the bones it hangs on: how(k) gives bone k's share (0..1) of the way from white to `to` */
export function tint(mesh, how, to) {
  const { skinIndex: I, skinWeight: W, color: C } = mesh.geometry.attributes, a = C.array, e = mesh.skeleton.bones.map((_, k) => how(k));
  for (let v = 0; v < C.count; v++) { let h = 0; for (let k = 0; k < 4; k++) h += W.array[4 * v + k] * e[I.array[4 * v + k]]; a[3 * v] = 1 + (to[0] - 1) * h; a[3 * v + 1] = 1 + (to[1] - 1) * h; a[3 * v + 2] = 1 + (to[2] - 1) * h; } C.needsUpdate = true;
}

/** both his eyes as one shape: white balls that hang on his head, a pupil on each loose weight. ids: the bodies they hang on. All sizes come from the model */
export function eyes(m, head) {
  const all = [], ids = [head], own = m.nuser_geom;
  for (let b = head; b < m.nbody; b++) {
    if (b !== head && m.body_parentid[b] !== head) continue; for (let g = m.body_geomadr[b], end = g + m.body_geomnum[b]; g < end; g++) {
      const [mark, wide, r] = m.geom_user.subarray(own * g, own * g + 3), P = m.geom_pos.subarray(3 * g, 3 * g + 3); if (mark !== 9) continue;
      if (b === head) all.push([new THREE.IcosahedronGeometry(m.geom_size[3 * g], 2).translate(...P), 0, WHITE]); else if (wide) { ids.push(b); all.push([cap(r * 1.045, wide / r).toNonIndexed(), ids.length - 1, BLACK]); }
    }
  }
  const at = [], bone = [], paint = []; for (const [g, b, c] of all) { const P = g.attributes.position; at.push(...P.array); for (let i = 0; i < P.count; i++) { bone.push(b, 0, 0, 0); paint.push(...c); } g.dispose(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.computeVertexNormals(); geo.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bone.map((_, i) => (i % 4 ? 0 : 1)), 4)); return { geo, ids };
}
/** a round piece out of a ball of radius r, its middle on the x axis, reaching a (rad) to every side. Edges as coarse as the rest of him */
function cap(r, a) { const pos = [r, 0, 0], idx = [], n = 11; for (const k of [0.55, 1]) for (let i = 0; i < n; i++) { const t = (i / n) * TAU; pos.push(r * Math.cos(a * k), r * Math.sin(a * k) * Math.cos(t), r * Math.sin(a * k) * Math.sin(t)); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }

/**
 * One flat colour under an open sky: from the front his chest, belly and legs would melt into one dark red patch. So he
 * is painted in a colour that shines a little by itself, and each facet is lighter or darker by the way it faces
 * whoever is looking, as if a lamp stood over their shoulder.
 */
export function facets(mat, glow = 0.45, much = 0.7) {
  mat.emissiveIntensity = glow; mat.customProgramCacheKey = () => 'facets' + much;
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight *= 1.0 + ${much.toFixed(3)} * (dot(normal, vec3(-0.48, 0.62, 0.62)) - 0.55);\n#include <opaque_fragment>`); };
}
