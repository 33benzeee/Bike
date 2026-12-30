"""Writes model/wobbly.xml: the wobbly man. Same skeleton, joints, muscles and weights as the man of
boxes in make_model.py, so the same brains move him, in one skin from head to toe.

Everything about how he looks is in this file as rings: a few points round a bone, one ring after the
other from his hips to his crown and out along his arms and legs. Two things are made from them:
  the skin       one closed surface over all rings. A ring at a joint belongs half to either bone, so the
                 skin bends there. It is only for the eye, and goes into the file as the engine's own <skin>
  the colliders  the hull of the same rings for his head and trunk, capsules inside the limbs. They are
                 what bumps into things, mostly within 7 mm of the skin, 2 cm at the worst places (ankles, crotch, small of the back)
His eyes are two hollow balls. In each hangs a weight with a pupil on it, free to swing every way until
it meets the rim. Nobody tells it where to look.
"""
import math
import xml.etree.ElementTree as ET

import mujoco

from make_round import grow, text, rod, ball, add

# ---- his measures (m). Trunk and head: height of the ring, half its width, then x of the front middle, front, side front, side back, back, back middle
TRUNK = [  # heights are from the ground up, as he stands; the middle of the front may lie higher or lower than the rest
    (.892, .140, (.076, .080, .042, -.058, -.110, -.094), -.034, {'pelvis': 1}),
    (.970, .138, (.085, .080, .042, -.060, -.106, -.098), 0, {'pelvis': 1}),
    (1.055, .116, (.086, .078, .038, -.050, -.080, -.076), 0, {'pelvis': .5, 'belly': .5}),
    (1.120, .115, (.090, .081, .038, -.048, -.076, -.072), 0, {'belly': 1}),
    (1.185, .127, (.096, .088, .041, -.051, -.081, -.076), 0, {'belly': .5, 'chest': .5}),
    (1.270, .150, (.108, .104, .046, -.056, -.090, -.081), 0, {'chest': 1}),
    (1.345, .170, (.122, .116, .050, -.061, -.096, -.085), -.040, {'chest': 1}),
    (1.412, .176, (.100, .096, .046, -.059, -.091, -.083), 0, {'chest': 1}),
    (1.464, .148, (.060, .060, .036, -.050, -.074, -.069), .010, {'chest': 1}),
    (1.490, .057, (.054, .048, .026, -.030, -.050, -.053), -.006, {'chest': .94, 'head': .06}),
]
CROTCH = (-.008, 0, .836)
HEAD = [  # in his own frame. The numbers after the x row: how much higher the ring is at the back than at the front, how much of the width the front is
    (-.003, .051, (.053, .048, .027, -.029, -.049, -.052), 0, .53, {'head': .25, 'chest': .75}),      # his neck: the turn of his head is spread over four rings
    (.010, .049, (.054, .049, .028, -.029, -.048, -.052), 0, .52, {'head': .44, 'chest': .56}),
    (.023, .049, (.056, .051, .029, -.029, -.048, -.052), 0, .51, {'head': .63, 'chest': .37}),
    (.036, .050, (.059, .053, .030, -.030, -.049, -.053), 0, .50, {'head': .82, 'chest': .18}),
    (.046, .056, (.116, .108, .044, -.034, -.060, -.064), .034, .70, {'head': 1}),
    (.108, .088, (.136, .126, .068, -.044, -.080, -.088), .018, .76, {'head': 1}),
    (.136, .100, (.110, .108, .080, -.056, -.090, -.100), .004, .80, {'head': 1}),
    (.208, .104, (.113, .110, .082, -.062, -.096, -.106), 0, .80, {'head': 1}),
    (.228, .100, (.101, .098, .074, -.058, -.091, -.101), 0, .80, {'head': 1}),
    (.298, .090, (.086, .082, .062, -.052, -.078, -.084), -.010, .76, {'head': 1}),
]
CROWN = (-.004, 0, .317)
# limbs, in the frame of each bone: how far down, middle (x, outwards), half depth in front and behind, half width
LEG = [('thigh', -.130, (0, -.014), .072, .080, .064), ('thigh', -.270, (0, -.009), .064, .065, .054), ('thigh', -.375, (0, -.003), .055, .054, .046), ('thigh', -.430, (.002, 0), .054, .046, .044, 'shin'),
       ('shin', -.055, (0, 0), .044, .052, .043), ('shin', -.150, (0, 0), .040, .060, .044), ('shin', -.290, (0, 0), .035, .046, .035), ('shin', -.382, (0, 0), .035, .040, .033, 'foot')]
FOOT = [(-.012, .086, .022, .040, -.050, .034), (-.040, .186, .040, .050, -.076, .046), (-.075, .190, .040, .052, -.080, .048)]      # height, tip of his toes, x and half width where he is widest, heel, half width there
ARM = [('uparm', .016, .044, .036, 'chest'), ('uparm', -.042, .054, .051), ('uparm', -.120, .048, .046), ('uparm', -.225, .043, .041), ('uparm', -.280, .042, .040, 'forearm'), ('forearm', -.060, .043, .040), ('forearm', -.160, .036, .034), ('forearm', -.238, .032, .029, 'hand')]
SPREAD = math.radians(40)           # his skin is made with his arms this far out, so that his armpits work both ways
BIG, PALM, FAT, FAT_THUMB = 1.25, (.060, .022), .0158, .0180      # hands: longer than the box man's by this much; half sizes; how thick his fingers are
FINGERS = {'index': (.0480, -.16), 'middle': (.0165, -.05), 'ring': (-.0155, .07), 'little': (-.0470, .20)}

HULLS = {'pelvis': (0, 3), 'belly': (2, 5), 'chest': (4, 10)}      # which rings of the trunk each block is the hull of
LIMBS = {
    'thigh': lambda y: [rod((-.008, -.014 * y, -.030), (-.006, -.011 * y, -.220), .067, .067), rod((-.004, -.007 * y, -.240), (.002, 0, -.420), .053, .053)],
    'shin': lambda y: [rod((-.005, 0, -.030), (-.003, 0, -.360), .043, .043)],
    'uparm': lambda y: [rod((0, 0, -.004), (0, 0, -.270), .045, .045)],
    'forearm': lambda y: [rod((0, 0, -.010), (0, 0, -.110), .040, .040), rod((0, 0, -.110), (0, 0, -.225), .033, .033)],
}
# his eyes: where, how big, how heavy. down: how far below straight ahead the pupil rests (rad), out: how far outwards a very weak spring pulls it; drag: how fast it stops swinging (there is oil in it as well: the faster, the harder it brakes)
EYES = {'L': dict(at=(.112, .053, .174), r=.051, pupil=.0205, down=-.26, out=.42, drag=2.2e-5), 'R': dict(at=(.113, -.051, .160), r=.045, pupil=.0182, down=.44, out=.24, drag=6.5e-5)}
RIM = .74                           # as far as a pupil can turn from the middle (rad)


# ---- bones as he stands, with his arms spread for the skin
def bones(root):
    out = {}

    def go(b, p, up):
        n = b.get('name'); at = [float(v) for v in b.get('pos').split()]; q = rot(up, at); p = tuple(a + c for a, c in zip(p, q))
        if n.startswith('uparm'): up = SPREAD if n.endswith('L') else -SPREAD
        out[n] = (p, up, 0)
        for c in b.findall('body'): go(c, p, up)
    go(root.find('worldbody').find('body'), (0, 0, 0), 0); return out


def rot(a, v): c, s = math.cos(a), math.sin(a); return (v[0], c * v[1] - s * v[2], s * v[1] + c * v[2])      # round the x axis
def place(where, v):
    """a point of a bone, from the ground up. where: its joint, how far its arm is spread, how far it is fanned out (a finger)"""
    p, up, fan = where; c, s = math.cos(fan), math.sin(fan); return tuple(a + b for a, b in zip(p, rot(up, (c * v[0] + s * v[2], v[1], c * v[2] - s * v[0]))))
def sub(a, b): return tuple(x - y for x, y in zip(a, b))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


class Skin:
    """points with their bones, and triangles. A loop is a row of points round a limb, seen from its far end against the clock"""
    def __init__(self, bones): self.bones, self.at, self.hold, self.tri = bones, [], [], []

    def loop(self, bone, points, hold=None):
        """points in the frame of a bone (None: from the ground up)"""
        out = []; where = self.bones[bone] if bone else ((0, 0, 0), 0, 0)
        for i, q in enumerate(points):
            self.at.append(place(where, q)); w = hold[i] if isinstance(hold, list) else hold
            self.hold.append(w or {bone: 1}); out.append(len(self.at) - 1)
        return out

    def join(self, a, b, leave=()):
        """a sleeve between two loops of as many points, every square cut along its shorter side"""
        n = len(a); d = lambda i, j: sum(v * v for v in sub(self.at[i], self.at[j]))
        for i in range(n):
            if i in leave: continue
            j = (i + 1) % n
            self.tri += [(a[i], a[j], b[j]), (a[i], b[j], b[i])] if d(a[i], b[j]) <= d(a[j], b[i]) else [(a[i], a[j], b[i]), (a[j], b[j], b[i])]

    def close(self, a, middle, bone, hold=None):
        c = self.loop(bone, [middle], hold)[0]; self.tri += [(a[i], a[(i + 1) % len(a)], c) for i in range(len(a))]


def ten(z, w, x, tip, k, tilt=0):
    """ten points round the trunk or head, from the front middle to the left. tip: how much higher the front middle is; tilt: the back against the front"""
    f, c, s, t, b, m = x; lift = lambda u: z + tilt * (f - u) / (f - m)
    side = [(c, k * w), (s, w), (t, w), (b, k * w)]
    return [(f, 0, lift(f) + tip)] + [(u, v, lift(u)) for u, v in side] + [(m, 0, lift(m))] + [(u, -v, lift(u)) for u, v in reversed(side)]


def sole(z, toe, x, w, heel, hw):
    """seven points round a left foot, from the inside of his big toe"""
    return [(toe * .84, -w * .86, z), (x, -w, z), (heel * .72, -hw * .86, z), (heel, 0, z), (heel * .72, hw * .86, z), (x * 1.3, w, z), (toe, w * .22, z)]


def build(b):
    S = Skin(b); trunk = [S.loop(None, ten(z, w, x, tip, .56), hold) for z, w, x, tip, hold in TRUNK]
    # his hips give a little when a leg swings, his chest when an arm does
    for side, k in (('L', (1, 2, 3, 4)), ('R', (9, 8, 7, 6))):
        for i, w in zip(k, (.30, .5, .5, .25)): S.hold[trunk[0][i]] = {'pelvis': 1 - w, 'thigh_' + side: w}
        for i, w in ((1, .12), (2, .2), (3, .2), (4, .12)): S.hold[trunk[1][k[i - 1]]] = {'pelvis': 1 - w, 'thigh_' + side: w}
        for r, w in ((6, .25), (7, .32), (8, .22)):
            for i in k[1:3]: S.hold[trunk[r][i]] = {'chest': 1 - w, 'uparm_' + side: w}
    for r in range(len(trunk) - 1): S.join(trunk[r], trunk[r + 1], leave=(2, 7) if r in (6, 7) else ())
    head = [S.loop('head', ten(z, w, x, 0, k, tilt), hold) for z, w, x, tilt, k, hold in HEAD]
    for a, c in zip([trunk[-1]] + head, head): S.join(a, c)
    S.close(head[-1], CROWN, 'head'); crotch = S.loop(None, [CROTCH], {'pelvis': 1})[0]
    for side, y in (('L', 1), ('R', -1)):
        turn = (lambda q: q) if y > 0 else (lambda q: q[::-1]); T = lambda r, i: trunk[r][i if y > 0 else (10 - i) % 10]
        out = lambda pts: turn([(x, v * y, z) for x, v, z in pts])
        # a leg: seven points, from the inner front round the inside, back and outside to the front
        last = turn([T(0, 0), crotch, T(0, 5), T(0, 4), T(0, 3), T(0, 2), T(0, 1)])
        for bone, z, (cx, cy), f, bk, w, *more in LEG:
            pts = [(cx + (f if math.cos(a) > 0 else bk) * math.cos(a) * 1.05, cy + w * math.sin(a) * 1.05, z) for a in (math.radians(d) for d in (-48, -92, -142, 178, 122, 66, 8))]
            new = S.loop(f'{bone}_{side}', out(pts), {f'{bone}_{side}': .5, f'{more[0]}_{side}': .5} if more else None); S.join(last, new); last = new
        for z, toe, x, w, heel, hw in FOOT:
            new = S.loop(f'foot_{side}', out(sole(z, toe, x, w, heel, hw))); S.join(last, new); last = new
        S.close(last, (.05, 0, FOOT[-1][0]), f'foot_{side}')
        # an arm: six, out of the hole in the side of his chest
        last = turn([T(6, 3), T(7, 3), T(8, 3), T(8, 2), T(7, 2), T(6, 2)]); six = [math.radians(d) for d in (240, 180, 120, 60, 0, 300)]
        for bone, z, dx, dy, *more in ARM:
            new = S.loop(f'{bone}_{side}', out([(1.06 * dx * math.cos(a), 1.06 * dy * math.sin(a), z) for a in six]), {f'{bone}_{side}': .5 if more[0] != 'chest' else .5, more[0] + ('' if more[0] == 'chest' else f'_{side}'): .5} if more else None); S.join(last, new); last = new
        px, py = PALM; mid = -.016
        for z, fx, bx, t in ((-.022, .046, .042, .019), (-.050, px * 1.05, px * 1.03, py), (-.036 - .039 * BIG, px * 1.04, px * 1.02, py * .92)):
            new = S.loop(f'hand_{side}', out([(-bx * .66, mid - t, z), (-bx, mid, z), (-bx * .66, mid + t, z), (fx * .66, mid + t, z), (fx, mid, z), (fx * .66, mid - t, z)])); S.join(last, new); last = new
        S.close(last, (0, mid * y, -.040 - .039 * BIG), f'hand_{side}')
    return S


def digit(S, name, tip, a, b, r, rt):
    """a finger: a tube of its own that starts inside his palm. a, b: how its two bones run"""
    w = lambda n, v, rr, u=0: [tuple(p + rr * (math.cos(t) * e + math.sin(t) * g) for p, e, g in zip(tuple(x * u for x in v), *frame(v))) for t in (math.radians(60 * k + 30) for k in range(6))]
    one = S.loop(name, w(name, a, r * 1.02, .02)); knuckle = S.loop(tip, w(tip, unit(a, b), (r + rt) * .54), {name: .5, tip: .5}); end = S.loop(tip, w(tip, b, rt * .98, .86))
    S.join(one, knuckle); S.join(knuckle, end); S.close(end, tuple(x * (1 + rt * .75 / length(b)) for x in b), tip)
    c = S.loop(name, [(0, 0, 0)])[0]; S.tri += [(one[(i + 1) % 6], one[i], c) for i in range(6)]


def length(v): return math.sqrt(sum(x * x for x in v))
def unit(a, b): la, lb = length(a), length(b); return tuple(x / la + y / lb for x, y in zip(a, b))
def frame(v):
    """two directions square to v, turning against the clock seen from its end"""
    l = length(v); n = tuple(x / l for x in v); s = (0, 1, 0) if abs(n[1]) < .8 else (1, 0, 0); e = cross(s, n); le = length(e); e = tuple(x / le for x in e); return e, cross(n, e)


def make(box_xml):
    root = ET.fromstring(box_xml, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))); m = mujoco.MjModel.from_xml_string(box_xml)
    root.set('model', 'wobbly'); root.find('size').set('nuser_geom', '3'); assets = root.find('asset'); at = bones(root); S = build(at)
    for b in list(root.iter('body')):
        name = b.get('name'); part, _, side = name.partition('_'); y = -1 if side == 'R' else 1; old = b.findall('geom'); i = m.body(name).id; k = list(b).index(old[0]); digits = part.rstrip('2') in (*FINGERS, 'thumb')
        for g in old: g.attrib.pop('mass')                       # his weight, and where it sits, stay the box man's
        if part == 'head':
            for j in b.findall('joint'): j.set('damping', '0.1')      # a neck that nods, and further down arms that swing: hardly any friction in the joints themselves
        if part in ('uparm', 'forearm'):
            for j in b.findall('joint'):
                j.set('damping', '0.1')
                if 'roll' in j.get('name'): j.set('stiffness', '10'); j.set('springref', '0.35')      # springy armpits: his arms dangle beside him, not in front of him
        light = sum(WEIGHT.values()) * 2 if part == 'head' else 0
        b.insert(k, ET.Element('inertial', pos=text(tuple(m.body_ipos[i])), quat=text(tuple(m.body_iquat[i])), mass=text(float(m.body_mass[i]) - light), diaginertia=text(tuple(m.body_inertia[i]))))
        if part == 'foot':                                       # his sole stays as it was: he learned to walk on it. On top of it, his instep
            assets.append(ET.Element('mesh', name='instep_' + side, vertex=' '.join(text((x, v * y, z)) for ring in FOOT[:2] for x, v, z in sole(*ring)) + ' ' + ' '.join(text((x, v, .030)) for x in (-.036, .032) for v in (-.028, .028)))); b.insert(k + 2, ET.Element('geom', name='instep_' + side, type='mesh', mesh='instep_' + side))
        elif part == 'hand': grow(old[0], BIG); old[0].set('size', text((*PALM, .039 * BIG))); spot = b.find('site'); u, v, w = map(float, spot.get('pos').split()); spot.set('pos', text((u, v + math.copysign(PALM[1] - .017, v), w)))
        elif digits: finger(b, old[0], part.rstrip('2'), part.endswith('2'))
        else:
            for g in old: b.remove(g)
            if part in LIMBS: add(b, k + 1, LIMBS[part](y), part, side, 1)
            else:
                pts = [q for r in TRUNK[slice(*HULLS[part])] for q in ten(*r[:4], .56)] if part in HULLS else [q for r in HEAD[4:] for q in ten(r[0], r[1], r[2], 0, r[4], r[3])] + [CROWN]
                pts = [sub(q, at[name][0]) for q in pts + {'pelvis': [CROTCH, *((x, y * .056, .845) for x in (-.084, .062) for y in (1, -1))], 'chest': [(x, y * .205, 1.447) for x in (-.03, .02) for y in (1, -1)]}.get(part, [])] if part in HULLS else pts
                assets.append(ET.Element('mesh', name=part, vertex=' '.join(text(q) for q in pts))); b.insert(k + 1, ET.Element('geom', name=part, type='mesh', mesh=part))
                if part == 'head': add(b, k + 2, [rod((0, 0, 0), (0, 0, .060), .050, .050)] + [ball(e['at'], e['r'], user=(9, 0, 0)) for e in EYES.values()], part, '', 2); b.extend([x for s, e in EYES.items() for x in eye(s, e)])
    for f in (*FINGERS, 'thumb'):
        for s in 'LR':
            one, two = (next(b for b in root.iter('body') if b.get('name') == f'{f}{k}_{s}') for k in ('', 2)); a, c = ([float(v) for v in b.find('geom').get('fromto').split()[3:]] for b in (one, two))
            r, rt = (float(b.find('geom').get('size')) for b in (one, two)); root_, fan = place(at['hand_' + s], [float(v) for v in one.get('pos').split()]), float((one.get('euler') or '0 0 0').split()[1]); S.bones[f'{f}_{s}'] = (root_, at['hand_' + s][1], fan)
            S.bones[f'{f}2_{s}'] = (place(S.bones[f'{f}_{s}'], [float(v) for v in two.get('pos').split()]), at['hand_' + s][1], fan); digit(S, f'{f}_{s}', f'{f}2_{s}', a, c, r, rt)
    cords = root.find('tendon')
    # the rim of each eye: a springy cord that hangs slack until the pupil is that far out. A hard stop would not do: the solver counts in kilos and never gets round to 16 grams
    for s, e in EYES.items(): rim = ET.SubElement(cords, 'spatial', name=f'rim_{s}', springlength=f'0 {2 * e["r"] * math.sin(RIM / 2):.4f}', stiffness='300'); ET.SubElement(rim, 'site', site=f'iris_{s}'); ET.SubElement(rim, 'site', site=f'pupil_{s}')
    root.append(skin(S)); return ET.tostring(root, encoding='unicode').replace(' />', '/>') + '\n'


def finger(b, g, name, tip):
    """the same bones and joints, but chunky and a little fanned out"""
    g.set('size', text((FAT_THUMB if name == 'thumb' else FAT) * (.96 if tip else 1))); g.set('fromto', text(tuple(float(v) * BIG for v in g.get('fromto').split()))); grow(b, BIG, BIG if tip or name == 'thumb' else 1)
    if name in FINGERS and not tip: _, y, z = b.get('pos').split(); b.set('pos', f'{FINGERS[name][0]:g} {y} {z}'); b.set('euler', f'0 {FINGERS[name][1]:g} 0')


WEIGHT = dict(pupil=.004, lead=.012)      # kg, in each eye


def eye(s, e):
    """the middle of the rim, and the weight on its two hinges. The lead sits so that the eye hangs still with its pupil `down` below straight ahead"""
    r, a, b = e['r'], WEIGHT['pupil'], WEIGHT['lead']; deep = .55 * r; t = e['down']
    front = r * math.cos(t); lead = (-a * front / b, -deep)
    turn = lambda q: (math.cos(t) * q[0] - math.sin(t) * q[1], 0, math.sin(t) * q[0] + math.cos(t) * q[1])      # hanging still he is turned down by t: turn back
    body = ET.Element('body', name=f'pupil_{s}', pos=text(e['at']))
    ET.SubElement(body, 'joint', name=f'roll_{s}', axis='0 0 1', armature='1e-05', damping=f'{e["drag"] * .6:.2g} 2.5e-06 0', stiffness='6e-05 0 0.08', springref=text(e['out'] * (1 if s == 'L' else -1)))
    ET.SubElement(body, 'joint', name=f'nod_{s}', axis='0 1 0', armature='1e-05', stiffness='0 0 0.08', damping=f'{e["drag"]:.2g} 2.5e-06 0')
    ET.SubElement(body, 'geom', name=f'pupil_{s}', type='sphere', size=text(e['pupil'] / 2), pos=text((r, 0, 0)), mass=text(a), contype='0', conaffinity='0', user=text((9, e['pupil'], r)))
    ET.SubElement(body, 'geom', name=f'lead_{s}', type='sphere', size='0.006', pos=text(turn(lead)), mass=text(b), contype='0', conaffinity='0', user='9 0 0'); ET.SubElement(body, 'site', name=f'pupil_{s}', pos=text((r, 0, 0)))
    return ET.Element('site', name=f'iris_{s}', pos=text((e['at'][0] + r, *e['at'][1:]))), body


def skin(S):
    out = ET.Element('deformable'); n = lambda v: f'{round(v, 4):g}'; k = ET.SubElement(out, 'skin', name='skin', vertex=' '.join(n(v) for p in S.at for v in p), face=' '.join(str(i) for t in S.tri for i in t)); used = {}
    for i, h in enumerate(S.hold):
        for b, w in h.items(): used.setdefault(b, []).append((i, w))
    for b, vs in used.items():
        p, up, fan = S.bones[b]; c, s, f, g = math.cos(up / 2), math.sin(up / 2), math.cos(fan / 2), math.sin(fan / 2); q = (c * f, s * f, c * g, s * g)
        ET.SubElement(k, 'bone', body=b, bindpos=text(p), bindquat=' '.join(f'{v:.6g}' for v in q), vertid=' '.join(str(i) for i, _ in vs), vertweight=' '.join(f'{w:g}' for _, w in vs))
    return out
