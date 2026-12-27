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
import math
import xml.etree.ElementTree as ET

import mujoco


def ball(p, r, **k): return dict(type='sphere', pos=p, size=(r,), **k)
def egg(p, s, up=0, full=0): return dict(type='ellipsoid', pos=p, size=s, user=(up, full, 0))
def rod(a, b, r0, r1): return dict(type='capsule', fromto=(*a, *b), size=((r0 + r1) / 2,), user=(r0, r1, 0))
def button(p): return ball(p, .025, contype=0, conaffinity=0)      # an eye: too small to bump into anything
def shoulder(y): return ball((0, .194 * y, .212), .085)      # sits on his chest, a bit in and down from the joint, so chest and arm make one soft line
def uparm(y): return [rod((0, -.006 * y, 0), (0, 0, -.28), .058, .054)]


FINGERS = {'index': (.0485, -.11), 'middle': (.0165, -.03), 'ring': (-.0155, .05), 'little': (-.047, .15)}      # where along the palm, and how far it fans out (rad)
RUBBER = '4'                        # friction of his hands: he holds things further out than the box man, near their top edge, and they crept out of his hands
PALM, FAT, FAT_THUMB, BIG = (.063, .026), .0178, .0195, 1.2      # half sizes; radius of his fingers; how much longer than the box man's

ROUND = {
    'pelvis': [egg((0, 0, -.05), (.12, .172, .115))],
    'belly': [egg((0, 0, -.05), (.119, .168, .1)), egg((0, 0, .045), (.121, .168, .1)), egg((0, 0, .15), (.123, .17, .11))],      # three rolls, all in one soft lump, see flab()
    'chest': [rod((0, -.09, .185), (0, .09, .185), .12, .12), egg((-.008, 0, .222), (.08, .23, .106)), shoulder(1), shoulder(-1)],
    'head': [rod((.004, 0, .01), (.008, 0, .06), .072, .06), egg((.01, 0, .124), (.107, .102, .137), .05, .1), button((.098, .039, .142)), button((.098, -.039, .142))],
    'uparm_L': uparm(1), 'uparm_R': uparm(-1),
    'forearm': [rod((0, 0, 0), (0, 0, -.243), .05, .043)],
    'thigh': [rod((0, 0, 0), (0, 0, -.43), .096, .084)],
    'shin': [rod((0, 0, 0), (0, 0, -.42), .073, .066)],
    'foot': [dict(type='box', pos=(.055, 0, -.0335), size=(.13, .064, .0285), user=(.014, .034, .013))],      # the part above the sole
}


# His belly hangs on him by springs, a real weight that swings behind the rest of him: heavy (kg), how often it swings (per second), how soon that dies out (1: at once), how far it goes (m)
FLAB = dict(mass=3.0, spin=(.022, .014, .026), at=(0, 0, .045), swing=(3.2, 3.0, 2.9), calm=.16, far=.04)


def text(v): return ' '.join(f'{x:.5g}' for x in v) if isinstance(v, tuple) else f'{v:g}'


def make(box_xml):
    root = ET.fromstring(box_xml, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
    m = mujoco.MjModel.from_xml_string(box_xml); root.set('model', 'round'); root.find('size').set('nuser_geom', '3')
    for b in root.iter('body'):
        name = b.get('name'); part, _, side = name.partition('_'); old = b.findall('geom'); i = m.body(name).id; at = list(b).index(old[0])
        for g in old: g.attrib.pop('mass')                       # his weight, and where it sits, stay the box man's
        b.insert(at, ET.Element('inertial', pos=text(tuple(m.body_ipos[i])), quat=text(tuple(m.body_iquat[i])), mass=text(float(m.body_mass[i])), diaginertia=text(tuple(m.body_inertia[i]))))
        shapes = ROUND.get(part) or ROUND.get(name)
        if part == 'foot': old[0].set('user', '-1'); add(b, at + 2, shapes, part, side, 2)      # his sole stays as it was: he learned to walk on it
        elif shapes:
            for g in old: b.remove(g)
            add(b, at + 1, shapes, part, side, 1)
        else:
            old[0].set('friction', RUBBER)
            if part == 'hand': palm(b, old[0])
            else: finger(b, old[0], part.rstrip('2'), part.endswith('2'))
    flab(root, m)
    return ET.tostring(root, encoding='unicode').replace(' />', '/>') + '\n'


def add(b, at, shapes, part, side, first):
    for k, s in enumerate(shapes): n = first + k; b.insert(at + k, ET.Element('geom', name=part + (str(n) if n > 1 else '') + ('_' + side if side else ''), **{a: v if a == 'type' else text(v) for a, v in s.items()}))


def flab(root, m):
    """split his belly in two: a stiff spine that keeps the joints, and the rolls, sprung three ways. Together they weigh and turn like the box man's belly."""
    spine = next(b for b in root.iter('body') if b.get('name') == 'belly'); spine.set('name', 'spine'); i = m.body('belly').id; F = FLAB
    soft = ET.Element('body', name='belly'); rolls = spine.findall('geom'); hull = spine.find('inertial')
    for k, (axis, f) in enumerate(zip('xyz', F['swing'])):
        stiff = F['mass'] * (6.2832 * f) ** 2; ET.SubElement(soft, 'joint', name=f'flab_{axis}', type='slide', axis=('1 0 0', '0 1 0', '0 0 1')[k], range=f'-{F["far"]} {F["far"]}', stiffness=f'{stiff:.0f}',
                                                             damping=f'{2 * F["calm"] * (stiff * F["mass"]) ** .5:.1f}', armature='0', springref=f'{9.81 * F["mass"] / stiff if axis == "z" else 0:.4g}')
    ET.SubElement(soft, 'inertial', pos=text(F['at']), mass=text(F['mass']), diaginertia=text(F['spin']))
    for g in rolls: spine.remove(g); soft.append(g)
    M, at, I = float(m.body_mass[i]), m.body_ipos[i], m.body_inertia[i]; rest = M - F['mass']; mid = [(M * a - F['mass'] * b) / rest for a, b in zip(at, F['at'])]
    d = [(a - b) ** 2 for a, b in zip(at, F['at'])]; e = [(a - b) ** 2 for a, b in zip(at, mid)]; other = lambda v, k: sum(v) - v[k]
    hull.set('pos', text(tuple(mid))); hull.set('mass', text(rest)); hull.set('diaginertia', text(tuple(float(I[k]) - F['spin'][k] - F['mass'] * other(d, k) - rest * other(e, k) for k in range(3))))
    spine.insert(list(spine).index(hull) + 1, soft); no = root.find('contact')
    for b in ('pelvis', 'chest'): no.append(ET.Element('exclude', body1='belly', body2=b))


def grow(e, k, x=1):
    """make a hand longer: everything lies further down it"""
    a, b, c = map(float, e.get('pos').split()); e.set('pos', text((a * x, b, c * k)))


def palm(b, g):
    """bigger and thicker; the spot he reaches with stays as far under his skin as the box man's"""
    x, y, z = map(float, g.get('size').split()); grow(g, BIG); g.set('size', text((*PALM, z * BIG))); g.set('user', '0.022 0 0')
    spot = b.find('site'); u, v, w = map(float, spot.get('pos').split()); spot.set('pos', text((u, v + math.copysign(PALM[1] - y, v), w)))


def finger(b, g, name, tip):
    """the same bones and joints, but as thick as sausages and a little fanned out"""
    g.set('size', text((FAT_THUMB if name == 'thumb' else FAT) * (.95 if tip else 1))); g.set('fromto', text(tuple(float(v) * BIG for v in g.get('fromto').split())))
    grow(b, BIG, BIG if tip or name == 'thumb' else 1)
    if name in FINGERS and not tip: x, (_, y, z) = FINGERS[name][0], b.get('pos').split(); b.set('pos', f'{x:g} {y} {z}'); b.set('euler', f'0 {FINGERS[name][1]:g} 0')
