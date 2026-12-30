"""Writes model/wobbly.xml: the wobbly man. Same skeleton, joints, muscles and weights as the man of
boxes in make_model.py, so the same brains move him, in one skin from head to toe.

The skin is made by wobbly_skin.py and kept in model/wobbly-skin.json, which is all this needs:
  the skin       one closed surface over all his bones. It is only for the eye (src/skin.js)
  the colliders  the hull of its own points for his head, trunk and feet, capsules inside the limbs. They are
                 what bumps into things, as close under the skin as such simple shapes go
His eyes are two hollow balls. In each hangs a weight with a pupil on it, free to swing every way until
it meets the rim. Nobody tells it where to look.

To make the skin again, with the 3D model it starts from:  python3 -I train/make_wobbly.py body.glb
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_round import grow, text, rod, ball, add

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'model', '')
SPREAD = math.radians(40)           # his skin is made with his arms this far out, so that his armpits work both ways
EYE = .030                          # half as wide as his eyes are (m). Everything about them follows from this one number
LONG, PALM, FAT, FAT_THUMB = .80, (.0355, .0155), .0078, .0088      # hands: this much of the length of the box man's; half sizes; how thick his fingers are
FINGERS = {'index': (.0290, -.17), 'middle': (.0100, -.06), 'ring': (-.0090, .06), 'little': (-.0275, .20)}      # where they start, and how far they are fanned out (rad)

SOLE = (-.066, .154, .045)          # his soles: from the heel to the toes, measured from the ankle, and half as wide. The box man's are (-.073, .183, .050)
HULLS = ('pelvis', 'belly', 'chest', 'head')      # these are the hull of the points that hang on them
LIMBS = {
    'thigh': lambda y: [rod((-.004, -.008 * y, -.050), (0, -.004 * y, -.220), .070, .070), rod((0, -.004 * y, -.260), (.004, -.005 * y, -.410), .056, .056), rod((-.036, -.012 * y, -.085), (.022, -.004 * y, -.085), .062, .062)],      # the last lies across the top: his behind, and the fold of his hip
    'shin': lambda y: [rod((-.002, -.005 * y, -.020), (0, -.007 * y, -.180), .054, .054), rod((0, -.006 * y, -.200), (0, -.005 * y, -.370), .042, .042)],
    'uparm': lambda y: [rod((0, 0, -.020), (0, 0, -.260), .051, .051)],
    'forearm': lambda y: [rod((0, 0, -.010), (0, 0, -.110), .043, .043), rod((0, 0, -.120), (0, 0, -.225), .030, .030)],
}
# his eyes: where, how much bigger or smaller, how heavy. down: how far below straight ahead the pupil rests (rad), out: how far outwards a very weak spring pulls it; drag: how fast it stops swinging (there is oil in it as well: the faster, the harder it brakes)
EYES = {'L': dict(at=(.111 - .35 * EYE, .054, .172), r=1.04 * EYE, down=-.26, out=.42, drag=2.2e-5), 'R': dict(at=(.111 - .35 * EYE, -.054, .167), r=.96 * EYE, down=.44, out=.38, drag=6.5e-5)}
PUPIL = .45                         # as wide as this much of the ball
RIM = .74                           # as far as a pupil can turn from the middle (rad)




# ---- bones as he stands, with his arms spread
def bones(root, spread):
    """where each bone starts, how far its arm is spread, how far it is fanned out (a finger), and how far a finger bone reaches"""
    out = {}

    def go(b, up):
        n = b.get('name'); p = place(up, [float(v) for v in b.get('pos').split()]); turn, fan = up[1], up[2] + float((b.get('euler') or '0 0 0').split()[1]); g = b.find('geom')
        if n.startswith('uparm'): turn = spread if n.endswith('L') else -spread
        out[n] = (p, turn, fan, tuple(float(v) for v in g.get('fromto').split()[3:]) if g is not None and g.get('fromto') else None)
        for c in b.findall('body'): go(c, out[n])
    go(root.find('worldbody').find('body'), ((0, 0, 0), 0, 0)); return out


def rot(a, v): c, s = math.cos(a), math.sin(a); return (v[0], c * v[1] - s * v[2], s * v[1] + c * v[2])      # round the x axis
def place(where, v):
    """a point of a bone, from the ground up. where: one of the above"""
    p, up, fan = where[:3]; c, s = math.cos(fan), math.sin(fan); return tuple(a + b for a, b in zip(p, rot(up, (c * v[0] + s * v[2], v[1], c * v[2] - s * v[0]))))
def sub(a, b): return tuple(x - y for x, y in zip(a, b))


def hands(root):
    """his hands: short, and his fingers fanned out a little"""
    for b in root.iter('body'):
        part = b.get('name').partition('_')[0]; g = b.find('geom')
        if part == 'hand': grow(g, LONG); g.set('size', text((*PALM, .039 * LONG))); spot = b.find('site'); u, v, w = map(float, spot.get('pos').split()); spot.set('pos', text((u, v + math.copysign(PALM[1] - .017, v), w * LONG)))
        elif part.rstrip('2') in (*FINGERS, 'thumb'): finger(b, g, part.rstrip('2'), part.endswith('2'))
    return root


def make(box_xml):
    import mujoco
    root = ET.fromstring(box_xml, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))); m = mujoco.MjModel.from_xml_string(box_xml)
    root.set('model', 'wobbly'); root.find('size').set('nuser_geom', '3'); assets = root.find('asset'); hands(root); at = bones(root, SPREAD); S = json.load(open(HERE + 'wobbly-skin.json')); own = {n: [] for n in S['bones']}
    for v in range(len(S['bone']) // 4):
        for n, w in zip(S['bone'][4 * v:4 * v + 4], S['weight'][4 * v:4 * v + 4]):
            if w > (.02 if S['bones'][n] == 'pelvis' else .12): own[S['bones'][n]].append(tuple(S['at'][3 * v:3 * v + 3]))
    hull = lambda name, pts: assets.append(ET.Element('mesh', name=name, vertex=' '.join(text(tuple(round(c, 4) for c in sub(p, at[name.replace('instep', 'foot')][0]))) for p in pts))) or ET.Element('geom', name=name, type='mesh', mesh=name)
    for b in list(root.iter('body')):
        name = b.get('name'); part, _, side = name.partition('_'); y = -1 if side == 'R' else 1; old = b.findall('geom'); i = m.body(name).id; k = list(b).index(old[0])
        for g in old: g.attrib.pop('mass')                       # his weight, and where it sits, stay the box man's
        if part == 'head':
            for j in b.findall('joint'): j.set('damping', '0.1')      # a neck that nods, and further down arms that swing: hardly any friction in the joints themselves
        if part in ('uparm', 'forearm'):
            for j in b.findall('joint'):
                j.set('damping', '0.1')
                if 'roll' in j.get('name'): j.set('stiffness', '10'); j.set('springref', '0.35')      # springy armpits: his arms dangle beside him, not in front of him
        light = sum(WEIGHT.values()) * 2 if part == 'head' else 0
        b.insert(k, ET.Element('inertial', pos=text(tuple(m.body_ipos[i])), quat=text(tuple(m.body_iquat[i])), mass=text(float(m.body_mass[i]) - light), diaginertia=text(tuple(m.body_inertia[i]))))
        if part == 'foot':
            a, c, w = SOLE; g = old[0]; g.set('pos', text(((a + c) / 2, 0, -.045))); g.set('size', text(((c - a) / 2, w, .030))); b.insert(k + 2, hull('instep_' + side, [p for p in own[name] if p[2] > .028]))      # on top of the sole, his instep
        elif part in LIMBS or part in HULLS:
            for g in old: b.remove(g)
            if part in LIMBS: add(b, k + 1, LIMBS[part](y), part, side, 1)
            else: b.insert(k + 1, hull(part, own[name]))
            if part == 'head': add(b, k + 2, [rod((0, 0, 0), (0, 0, .060), .050, .050)] + [ball(e['at'], e['r'], user=(9, 0, 0)) for e in EYES.values()], part, '', 2); b.extend([x for s, e in EYES.items() for x in eye(s, e)])
    cords = root.find('tendon')
    # the rim of each eye: a springy cord that hangs slack until the pupil is that far out. A hard stop would not do: the solver counts in kilos and never gets round to 16 grams
    for s, e in EYES.items(): rim = ET.SubElement(cords, 'spatial', name=f'rim_{s}', springlength=f'0 {2 * e["r"] * math.sin(RIM / 2):.4f}', stiffness='500'); ET.SubElement(rim, 'site', site=f'iris_{s}'); ET.SubElement(rim, 'site', site=f'pupil_{s}')
    return ET.tostring(root, encoding='unicode').replace(' />', '/>') + '\n'


def finger(b, g, name, tip):
    """the same bones and joints, only shorter and a little fanned out"""
    g.set('size', text((FAT_THUMB if name == 'thumb' else FAT) * (.96 if tip else 1))); g.set('fromto', text(tuple(float(v) * LONG for v in g.get('fromto').split()))); grow(b, LONG, LONG if tip or name == 'thumb' else 1)
    if name in FINGERS and not tip: _, y, z = b.get('pos').split(); b.set('pos', f'{FINGERS[name][0]:g} {y} {z}'); b.set('euler', f'0 {FINGERS[name][1]:g} 0')


WEIGHT = dict(pupil=.004, lead=.012)      # kg, in each eye


def eye(s, e):
    """the middle of the rim, and the weight on its two hinges. The lead sits so that the eye hangs still with its pupil `down` below straight ahead"""
    r, a, b = e['r'], WEIGHT['pupil'], WEIGHT['lead']; k = (r / .048) ** 1.5; deep = .55 * r; t = e['down']
    front = r * math.cos(t); lead = (-a * front / b, -deep)
    turn = lambda q: (math.cos(t) * q[0] - math.sin(t) * q[1], 0, math.sin(t) * q[0] + math.cos(t) * q[1])      # hanging still he is turned down by t: turn back
    body = ET.Element('body', name=f'pupil_{s}', pos=text(e['at']))
    ET.SubElement(body, 'joint', name=f'roll_{s}', axis='0 0 1', armature='1e-05', damping=f'{e["drag"] * k * .6:.2g} 4e-06 0', stiffness=f'{6e-05 * k:.2g} 0 .08', springref=text(e['out'] * (1 if s == 'L' else -1)))
    ET.SubElement(body, 'joint', name=f'nod_{s}', axis='0 1 0', armature='1e-05', stiffness='0 0 .08', damping=f'{e["drag"] * k:.2g} 4e-06 0')
    ET.SubElement(body, 'geom', name=f'pupil_{s}', type='sphere', size=text(PUPIL * r / 2), pos=text((r, 0, 0)), mass=text(a), contype='0', conaffinity='0', user=text((9, PUPIL * r, r)))
    ET.SubElement(body, 'geom', name=f'lead_{s}', type='sphere', size='0.006', pos=text(turn(lead)), mass=text(b), contype='0', conaffinity='0', user='9 0 0'); ET.SubElement(body, 'site', name=f'pupil_{s}', pos=text((r, 0, 0)))
    return ET.Element('site', name=f'iris_{s}', pos=text((e['at'][0] + r, *e['at'][1:]))), body


def skin(path):
    """model/wobbly-skin.json: points as he stands with his arms spread, up to four bones and weights each, where those bones were then, and triangles"""
    from wobbly_skin import left, whole
    root = hands(ET.fromstring(open(HERE + 'humanoid.xml').read())); at, hold, tri = whole(left(path, bones(root, math.pi / 2), place, SOLE), bones(root, math.pi / 2), SPREAD); rest = bones(root, SPREAD); names = [n for n in rest if any(n in h for h in hold)]; bind = []
    for n in names: p, up, fan = rest[n][:3]; c, s, f, g = math.cos(up / 2), math.sin(up / 2), math.cos(fan / 2), math.sin(fan / 2); bind.append([round(v, 5) for v in (*p, c * f, s * f, c * g, s * g)])
    four = [(sorted(h.items(), key=lambda q: -q[1]) + [(names[0], 0)] * 4)[:4] for h in hold]
    out = dict(bones=names, bind=bind, at=[round(v, 4) for p in at for v in p], tri=[i for t in tri for i in t], bone=[names.index(n) for h in four for n, _ in h], weight=[round(w, 3) for h in four for _, w in h])
    open(HERE + 'wobbly-skin.json', 'w').write(json.dumps(out, separators=(',', ':')) + '\n'); print('wrote model/wobbly-skin.json:', len(at), 'points,', len(tri), 'triangles')


if __name__ == '__main__': skin(sys.argv[1])
