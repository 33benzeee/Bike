"""Writes model/round.xml: the round man. Same skeleton, joints, muscles, weights and inertias as
the man of boxes in make_model.py, so the same brains move him, but other solid shapes round the bones.

He is made from the finished XML of the box man: every collider is taken off and replaced by the ones
in ROUND below. The game draws him from these very shapes (src/view.js), so what you see is what bumps
into things. `user` holds the only thing the engine does not know about a shape, how it tapers:
  capsule   radius at its first and at its last end (the engine uses the mean of the two)
  ellipsoid how much wider it is at the bottom (-) or the top (+), and how full its sides are
  box       how round its edges are, and how much lower its front is than its back (a wedge)
"""
import xml.etree.ElementTree as ET

import mujoco


def ball(p, r): return dict(type='sphere', pos=p, size=(r,))
def egg(p, s, up=0, full=0): return dict(type='ellipsoid', pos=p, size=s, user=(up, full))
def rod(a, b, r0, r1): return dict(type='capsule', fromto=(*a, *b), size=((r0 + r1) / 2,), user=(r0, r1))
def button(p, r): return dict(ball(p, r), contype=0, conaffinity=0, group=1)      # an eye: too small to bump into anything


FINGERS = {'index': (.041, -.11), 'middle': (.014, -.03), 'ring': (-.0135, .05), 'little': (-.0395, .15)}      # where along the palm, and how far it fans out (rad)
FAT, FAT_THUMB, LONG = .0142, .0158, 1.1

ROUND = {
    'pelvis': [egg((0, 0, -.05), (.118, .172, .115)), egg((0, 0, .04), (.119, .168, .1))],
    'belly': [egg((0, 0, .045), (.121, .168, .1))],
    'chest': [egg((0, 0, .02), (.123, .17, .11)), rod((0, -.09, .185), (0, .09, .185), .12, .12), egg((-.004, 0, .245), (.085, .2, .07))],
    'head': [rod((.004, 0, 0), (.008, 0, .06), .054, .054), egg((.01, 0, .128), (.106, .101, .133), .05, .22), button((.105, .039, .142), .018), button((.105, -.039, .142), .018)],
    'uparm': [ball((0, 0, 0), .069), rod((0, 0, 0), (0, 0, -.28), .056, .051)],
    'forearm': [rod((0, 0, 0), (0, 0, -.243), .047, .041)],
    'thigh': [rod((0, 0, 0), (0, 0, -.43), .086, .074)],
    'shin': [rod((0, 0, 0), (0, 0, -.42), .066, .052)],
}


def text(v): return ' '.join(f'{x:.5g}' for x in v) if isinstance(v, tuple) else f'{v:g}'


def make(box_xml):
    root = ET.fromstring(box_xml, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
    m = mujoco.MjModel.from_xml_string(box_xml); root.set('model', 'round'); root.find('size').set('nuser_geom', '2')
    for b in root.iter('body'):
        name = b.get('name'); part, _, side = name.partition('_'); old = b.findall('geom'); i = m.body(name).id; at = list(b).index(old[0])
        b.insert(at, ET.Element('inertial', pos=text(tuple(m.body_ipos[i])), quat=text(tuple(m.body_iquat[i])), mass=text(float(m.body_mass[i])), diaginertia=text(tuple(m.body_inertia[i]))))
        for g in old: g.attrib.pop('mass')
        if part in ROUND:
            for g in old: b.remove(g)
            for k, s in enumerate(ROUND[part]): b.insert(at + 1 + k, ET.Element('geom', name=name if not k else f'{part}{k + 1}{"_" + side if side else ""}', **{a: text(v) if a != 'type' else v for a, v in s.items()}))
        elif part == 'foot': old[0].set('user', '0.008 0.05')
        elif part == 'hand': x, y, z = map(float, old[0].get('size').split()); old[0].set('size', text((.054, .022, z))); old[0].set('user', '0.02 0')
        else: finger(b, old[0], part.rstrip('2'), part.endswith('2'))
    xml = ET.tostring(root, encoding='unicode').replace(' />', '/>') + '\n'
    return xml


def finger(b, g, name, tip):
    """the same bones and joints, but as thick as sausages and a little fanned out"""
    g.set('size', text(FAT_THUMB * (.95 if tip else 1) if name == 'thumb' else FAT * (.95 if tip else 1)))
    if name in FINGERS: g.set('fromto', ' '.join(f'{float(v) * LONG:.4g}' for v in g.get('fromto').split()))
    if name in FINGERS and tip: b.set('pos', ' '.join(f'{float(v) * LONG:.4g}' for v in b.get('pos').split()))
    if name in FINGERS and not tip: x, y, z = b.get('pos').split(); b.set('pos', f'{FINGERS[name][0]:g} {y} {z}'); a = FINGERS[name][1]; b.set('euler', f'0 {a:g} 0')
