// The characters he can be. Both have the same bones, muscles and weight, so the same brains move
// them; what differs is the solid shape round every bone, and with that how they roll, bump and hold.
// model: a file in model/, written by train/make_model.py. soft: drawn straight from its colliders,
// smoothly (shapes.js). skin: his colour where a scene does not give him one.
export const BODIES = {
  box: { label: 'Box', model: 'humanoid' },
  round: { label: 'Round', model: 'round', soft: true, skin: 0x8398f5 },
};
export const bodyOf = (name) => (BODIES[name] ? name : 'box');
