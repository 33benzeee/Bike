// The characters he can be. Both have the same bones, muscles and weight, so the same brains move
// them; what differs is the solid shape round every bone, and with that how they roll, bump and hold.
// model: a file in model/, written by train/make_model.py. soft: drawn straight from its colliders,
// smoothly (shapes.js). skinned: one skin over all his bones, from the model file (skin.js). skin: his colour where a scene does not give him one. made: what of, for the menu.
// girth: how much further out his belly and knees come than the box man's (m), for holding things.
// The rest is in the frame of his head (m). eye: where he looks from, the left one. goggle: where a googly
// eye goes, and how big. crown: what a hat has to fit (wardrobe.js): the middle of its top, half its size,
// the air a hat leaves round it, and for a round one how far a hat comes down over it and how low its rim is at least.
export const BODIES = {
  box: { label: 'Box man', model: 'humanoid', made: 'boxes', girth: 0, eye: [0.085, 0.0325, 0.17], goggle: [0.099, 0.038, 0.178, 1], crown: { top: [0.012, 0, 0.26], half: [0.088, 0.078], gap: 0.005, sink: 0 } },
  round: { label: 'Round man', model: 'round', made: 'belly', soft: true, skin: 0x8398f5, girth: 0.045, eye: [0.1, 0.039, 0.134], goggle: [0.12, 0.042, 0.138, 1.15], crown: { top: [0.011, 0, 0.258], half: [0.101, 0.101], gap: -0.0004, sink: 0.035, low: 0.095 } },
  wobbly: { label: 'Wobbly man', model: 'wobbly', made: 'skin', skinned: true, skin: 0xf0a090, girth: 0, eye: [0.115, 0.046, 0.163], goggle: [0.118, 0, 0.245, 0.9], crown: { top: [0, 0, 0.292], half: [0.082, 0.08], gap: 0.004, sink: 0 } },
};
export const bodyOf = (name) => (BODIES[name] ? name : 'box');
