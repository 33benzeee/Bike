"""Writes model/round.xml: the round man. Same skeleton, joints, muscles, weights and inertias as
the man of boxes in make_model.py, so the same brains move him, but other solid shapes round the bones.

He is made from the finished XML of the box man: every collider is taken off and replaced by the ones
in ROUND below. The game draws him from these very shapes (src/view.js), so what you see is what bumps
into things. `user` holds the only thing the engine does not know about a shape, how it tapers:
  capsule   radius at its first and at its last end (the engine uses the mean of the two)
  ellipsoid how much wider it is at the bottom (-) or the top (+), and how full its sides are
  box       how round its edges are, how much lower its front is than its back (a wedge), and how far
            its round edge hangs below it: the sole of a foot is a box of its own there, not drawn (-1)
"""
import xml.etree.ElementTree as ET

import mujoco


def ball(p, r, **k): return dict(type='sphere', pos=p, size=(r,), **k)
def egg(p, s, up=0, full=0): return dict(type='ellipsoid', pos=p, size=s, user=(up, full, 0))
def rod(a, b, r0, r1): return dict(type='capsule', fromto=(*a, *b), size=((r0 + r1) / 2,), user=(r0, r1, 0))
def button(p): return ball(p, .025, contype=0, conaffinity=0)      # an eye: too small to bump into anything
def shoulder(y): return ball((0, .194 * y, .212), .085)      # sits on his chest, a bit in and down from the joint, so chest and arm make one soft line
def uparm(y): return [rod((0, -.006 * y, 0), (0, 0, -.28), .058, .054)]


FINGERS = {'index': (.0485, -.11), 'middle': (.0165, -.03), 'ring': (-.0155, .05), 'little': (-.047, .15)}      # where along the palm, and how far it fans out (rad)
PALM, FAT, FAT_THUMB, BIG = (.063, .026), .0178, .0195, 1.2      # half sizes; radius of his fingers; how much longer than the box man's

ROUND = {
    'pelvis': [egg((0, 0, -.05), (.12, .172, .115)), egg((0, 0, .04), (.119, .168, .1))],
    'belly': [egg((0, 0, .045), (.121, .168, .1))],
    'chest': [egg((0, 0, .02), (.123, .17, .11)), rod((0, -.09, .185), (0, .09, .185), .12, .12), egg((-.008, 0, .222), (.08, .23, .106)), shoulder(1), shoulder(-1)],
    'head': [rod((.004, 0, .01), (.008, 0, .06), .072, .06), egg((.01, 0, .124), (.107, .102, .137), .05, .1), button((.098, .039, .142)), button((.098, -.039, .142))],
    'uparm_L': uparm(1), 'uparm_R': uparm(-1),
    'forearm': [rod((0, 0, 0), (0, 0, -.243), .05, .043)],
    'thigh': [rod((0, 0, 0), (0, 0, -.43), .096, .084)],
    'shin': [rod((0, 0, 0), (0, 0, -.42), .073, .066)],
    'foot': [dict(type='box', pos=(.055, 0, -.0335), size=(.13, .064, .0285), user=(.014, .034, .013))],      # the part above the sole
}


def text(v): return ' '.join(f'{x:.5g}' for x in v) if isinstance(v, tuple) else f'{v:g}'


def make(box_xml):
    root = ET.fromstring(box_xml, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
    m = mujoco.MjModel.from_xml_string(box_xml); root.set('model', 'round'); root.find('size').set('nuser_geom', '3')
    for b in root.iter('body'):
        name = b.get('name'); part, _, side = name.partition('_'); old = b.findall('geom'); i = m.body(name).id; at = list(b).index(old[0])
        b.insert(at, ET.Element('inertial', pos=text(tuple(m.body_ipos[i])), quat=text(tuple(m.body_iquat[i])), mass=text(float(m.body_mass[i])), diaginertia=text(tuple(m.body_inertia[i]))))
        for g in old: g.attrib.pop('mass')
        if part == 'foot': old[0].set('user', '-1'); at += 1; old = []      # his sole stays as it was: he learned to walk on it
        if part in ROUND or name in ROUND:
            for g in old: b.remove(g)
            for k, s in enumerate(ROUND.get(part) or ROUND[name]): b.insert(at + 1 + k, ET.Element('geom', name=name if not k and old else f'{part}{k + 1 + (not old)}{"_" + side if side else ""}', **{a: text(v) if a != 'type' else v for a, v in s.items()}))
        elif part == 'hand': grow(old[0], BIG); old[0].set('size', text((*PALM, float(old[0].get('size').split()[2]) * BIG))); old[0].set('user', '0.022 0 0')
        else: finger(b, old[0], part.rstrip('2'), part.endswith('2'))
    xml = ET.tostring(root, encoding='unicode').replace(' />', '/>') + '\n'
    return xml


def grow(e, k, x=1):
    """make a hand longer: everything lies further down it"""
    a, b, c = map(float, e.get('pos').split()); e.set('pos', text((a * x, b, c * k)))


def finger(b, g, name, tip):
    """the same bones and joints, but as thick as sausages and a little fanned out"""
    g.set('size', text((FAT_THUMB if name == 'thumb' else FAT) * (.95 if tip else 1))); g.set('fromto', text(tuple(float(v) * BIG for v in g.get('fromto').split())))
    grow(b, BIG, BIG if tip or name == 'thumb' else 1)
    if name in FINGERS and not tip: x, (_, y, z) = FINGERS[name][0], b.get('pos').split(); b.set('pos', f'{x:g} {y} {z}'); b.set('euler', f'0 {FINGERS[name][1]:g} 0')
