// The characters he can be. Both have the same bones, muscles and weight, so the same brains move
// them; what differs is the solid shape round every bone, and with that how they roll, bump and hold.
// model: a file in model/, written by train/make_model.py. soft: drawn straight from its colliders,
// smoothly (shapes.js). skinned: one skin over all his bones, from a file of its own (skin.js). skin: his colour where a scene does not give him one. made, wish: what of and what for, for the menu.
// loose: what is left of the pull, and of the damping, of a part of him that has nothing to do while he is on his feet:
// far under 1 it dangles and swings by itself. A third number says how much of that stays while it does have something
// to do. sides: his waist sideways and round. firm: how much of it his trunk and hips give up while he stands still, and
// in a run: he can mind his legs or his back, not both. wake: how fast he pulls himself together (1/s).
// bent: what he has more or less of than others, on top of his personality (traits.js).
// ways: heed, how much whirling arms confuse his legs; halt, how hard he brakes (m/s2); grit, how much he puts into
// his first go at getting up (at least, at most) and how much more with every second on the floor.
// girth: how much further out his belly and knees come than the box man's (m), for holding things.
// The rest is in the frame of his head (m). eye: where he looks from, the left one. goggle: where a googly
// eye goes, how big, and how far it is tipped; in the middle (0) there is one only. crown: what a hat has to fit (wardrobe.js): the middle of its top, half its size,
// the air a hat leaves round it, and for a round one how far a hat comes down over it and how low its rim is at least.
// over, brow: how far down, and how wide, what covers his eyes has to be. flare: how much wider the head gets on the way
// down (m per m). least: every hat comes down this far (m), further than it is drawn; grip: how rough it is inside. He
// throws his head about, and they should last a while. hole: this share of a hat's lid is open, for a head that is not
// flat. big: how much wider his hats are drawn.
// The wobbly man's body is based on a 3D model by pyke, brought in by the owner of this project and changed by us.
export const BODIES = {
  box: { label: 'Box man', model: 'humanoid', made: 'boxes', girth: 0, eye: [0.085, 0.0325, 0.17], goggle: [0.099, 0.038, 0.178, 1], crown: { top: [0.012, 0, 0.26], half: [0.088, 0.078], gap: 0.005, sink: 0 } },
  round: { label: 'Round man', model: 'round', made: 'belly', soft: true, skin: 0x8398f5, girth: 0.045, eye: [0.1, 0.039, 0.134], goggle: [0.12, 0.042, 0.138, 1.15], crown: { top: [0.011, 0, 0.258], half: [0.101, 0.101], gap: -0.0004, sink: 0.035, low: 0.095 } },
  wobbly: { label: 'Wobbly man', model: 'wobbly', made: 'noodles', wish: 'ten fingers and a vague idea of how walking works', skinned: 'wobblySkin', skin: 0xff4a4b, girth: 0, 
    loose: { armL: [0.08, 0.06, 0.12], armR: [0.08, 0.06, 0.12], trunk: [0.3, 0.08, 0.8], sides: [0.14, 0.04, 0.8], hips: [0.7, 0.5], neck: [0.8, 0.02], hands: 0.25, firm: [0.4, 0.6], wake: 1.5 },
    bent: { reflexes: -0.15, intensity: 0.35, coordination: -0.25, fear: 0.1, sturdiness: -0.45 }, ways: { heed: 1, halt: 2.5, grit: [0.5, 0.9, 0.06] },
    eye: [0.137, 0.054, 0.172], goggle: [0.127, 0, 0.235, 0.88, -0.1], crown: { top: [0.0092, 0, 0.312], half: [0.0907, 0.0866], flare: [0.273, 0.172], gap: -0.0015, grip: 2, sink: 0, least: 0.06, hole: 0.4, over: 0.181, brow: [0.131, 0.106], big: 1.07 } },
};
export const bodyOf = (name) => (BODIES[name] ? name : 'box');
