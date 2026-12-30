"""The wobbly man's skin. Takes the body of a 3D model somebody made (README.md says who), puts it on our
bones and works on it from there: a head with planes and a brow, an angular chest, hands with real
fingers instead of mittens, feet like wedges, and more edges where he bends. What comes out is a list of
points with the bones they hang on, and triangles: model/wobbly-skin.json.

Only his left half is worked on, standing with his arms straight out; the right one is its mirror image.
Lengths are in metres; x is forwards, y to his left, z up. The model itself is not in here: it is only
read, as plain numbers, and nothing in it is run.
"""
import collections
import json
import math
import struct


def read(path):
    """points and triangles of the only mesh in a .glb file, points at the same place made one"""
    b = open(path, 'rb').read(); assert b[:4] == b'glTF', 'not a .glb file'
    n = struct.unpack('<I', b[12:16])[0]; doc = json.loads(b[20:20 + n]); start = 28 + n; part = doc['meshes'][0]['primitives'][0]

    def values(i):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; wide = {'SCALAR': 1, 'VEC3': 3}[a['type']]; kind = {5126: 'f', 5123: 'H', 5125: 'I', 5121: 'B'}[a['componentType']]
        q = struct.unpack_from(f"<{wide * a['count']}{kind}", b, start + v.get('byteOffset', 0) + a.get('byteOffset', 0)); return [q[k * wide:k * wide + wide] for k in range(a['count'])]
    seen = {}; same = [seen.setdefault(tuple(round(c, 4) for c in p), len(seen)) for p in values(part['attributes']['POSITION'])]
    flat = [same[i[0]] for i in values(part['indices'])]; tri = [t for t in (tuple(flat[k:k + 3]) for k in range(0, len(flat), 3)) if len(set(t)) == 3]
    # there is a lid inside his neck: a point whose triangles all end at edges that two others share already. Off it comes
    count = collections.Counter(e for t in tri for e in edges(t)); at = collections.defaultdict(list)
    for t in tri:
        for i in t: at[i].append(t)
    lids = {i for i, ts in at.items() if all(count[tuple(sorted(set(t) - {i}))] > 2 for t in ts)}
    low = min(p[1] for p in seen); return [(z, x, y - low) for x, y, z in seen], [t for t in tri if not lids & set(t)]          # it looks along its own z and is upright along y


def edges(t): return [tuple(sorted((t[i], t[(i + 1) % 3]))) for i in range(3)]
def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def mix(a, b, t): return tuple(p + (q - p) * t for p, q in zip(a, b))
def bend(x, points):
    """a line through points, straight on past its ends"""
    for (a, p), (b, q) in zip(points, points[1:]):
        if x <= b or b == points[-1][0]: return p + (q - p) * (x - a) / (b - a)


class Half:
    """his left half: points, triangles, and rows of points round him or round a limb"""
    def __init__(self, at, tri):
        keep = [t for t in tri if all(at[i][1] > -.001 for i in t)]; assert 2 * len(keep) == len(tri), 'not the same on both sides'
        new = {i: k for k, i in enumerate(sorted({i for t in keep for i in t}))}; self.at = [None] * len(new); self.tri = [tuple(new[i] for i in t) for t in keep]; self.hold = {}
        for i, k in new.items(): x, y, z = at[i]; self.at[k] = (x, 0. if abs(y) < .001 else y, z)

    def row(self, test, count, limb=None):
        """the points a test picks, in order: round him from the front to the back, or all the way round an arm (y) or a leg (z)"""
        ids = [i for i, p in enumerate(self.at) if test(*p)]; assert len(ids) == count, (count, [self.at[i] for i in ids]); c = [sum(self.at[i][k] for i in ids) / count for k in range(3)]
        if not limb: c[1] = 0
        return sorted(ids, key=lambda i: math.atan2(self.at[i][2 if limb == 'y' else 1] - c[2 if limb == 'y' else 1], self.at[i][0] - c[0]))

    def add(self, points): self.at += [tuple(p) for p in points]; return list(range(len(self.at) - len(points), len(self.at)))
    def put(self, ids, points):
        for i, p in zip(ids, points): self.at[i] = tuple(p)

    def sew(self, a, b, closed=True):
        """triangles between two rows, always along the shorter diagonal. The rows may have different numbers of points"""
        n, m = len(a), len(b); d = lambda i, j, b: math.dist(self.at[a[i % n]], self.at[b[j % m]])
        if closed: b = min((q[k:] + q[:k] for q in (b, b[::-1]) for k in range(m)), key=lambda q: sum(d(i, round(i * m / n), q) for i in range(n)))
        i = j = 0; ends = (n, m) if closed else (n - 1, m - 1)
        while i < ends[0] or j < ends[1]:
            if j >= ends[1] or (i < ends[0] and d(i + 1, j, b) <= d(i, j + 1, b)): self.tri.append((a[i % n], a[(i + 1) % n], b[j % m])); i += 1
            else: self.tri.append((a[i % n], b[(j + 1) % m], b[j % m])); j += 1

    def between(self, a, b, shares, closed=True):
        """more rows between two that are there already, so that he can bend there"""
        both = set(a) | set(b); band = {t for t in self.tri if set(t) <= both and not set(t) <= set(a) and not set(t) <= set(b)}; n = len(a); assert len(b) == n and len(band) == 2 * (n if closed else n - 1), (n, len(band)); self.tri = [t for t in self.tri if t not in band]
        if closed: b = min((q[k:] + q[:k] for q in (b, b[::-1]) for k in range(n)), key=lambda q: sum(math.dist(self.at[i], self.at[j]) for i, j in zip(a, q)))
        rows = [a] + [self.add([mix(self.at[p], self.at[q], t) for p, q in zip(a, b)]) for t in shares] + [b]
        for p, q in zip(rows, rows[1:]): self.sew(p, q, closed)
        return rows[1:-1]


# ---- his head, from the neck up: how far above the joint of his neck, half his width, then x of the front, the front corner, the side, the back corner and the back,
# how far out the front corner is, how much lower the middle of the front is, how much higher the back is than the front, and how much of the turn of his head it takes along
HEAD = dict(
    neck0=(-.012, .058, (.062, .050, .012, -.044, -.056), .62, 0, .010, .06), neck1=(.004, .050, (.056, .049, .008, -.042, -.052), .62, 0, .004, .32), neck2=(.020, .049, (.057, .050, .007, -.042, -.052), .62, 0, .004, .60), neck3=(.034, .051, (.062, .054, .007, -.044, -.055), .62, 0, .012, .88),
    chin=(.040, .062, (.112, .105, .016, -.054, -.070), .76, 0, .036, 1), cheek=(.116, .093, (.128, .121, .022, -.068, -.092), .84, .016, .018, 1), eye=(.166, .099, (.113, .110, .016, -.074, -.101), .85, 0, 0, 1),
    brow=(.212, .100, (.111, .108, .015, -.074, -.103), .85, 0, 0, 1), ridge=(.234, .100, (.123, .119, .015, -.072, -.101), .85, 0, 0, 1), top=(.298, .089, (.103, .100, .012, -.062, -.086), .84, -.006, -.006, 1))
CROWN = (.004, 0, .321)
SCALE = .9045                                                                                # of the model, to be as tall as he is
# ---- his hand, seen from the wrist: how far down each row of the palm is, half how wide, half how thick, how far towards the palm. The last is his knuckles. His thumb leaves it between the first two
PALM = ((-.019, .031, .0205, -.007), (-.036, .0350, .0165, -.013), (-.0536, .0368, .0135, -.016)); GAPS = (1, .51, .01, -.49, -1)      # the lines between his fingers, as shares of that
THICK = dict(finger=(.0076, .0072, .0062), thumb=(.0090, .0084, .0070))                      # half as wide: near the hand, at its joint, at its tip


def left(path, bones, place, sole):
    """@param bones where each bone starts, with his arms straight out @param place(where, point) a point of a bone, from the ground up @param sole his heel, his toes, half his width there"""
    half = Half(*read(path)); R = {}; row = half.row; at = half.at; P = lambda ids: [half.at[i] for i in ids]
    # --- rows that are there, and new ones between them. These numbers are heights and widths in the model
    for name, lo, hi, w in (('neck0', 1.688, 1.712, .07), ('neck3', 1.73, 1.755, .07), ('cheek', 1.80, 1.81, .1), ('eye', 1.85, 1.87, .1), ('brow', 1.91, 1.93, .1)): R[name] = row(lambda x, y, z: lo < z < hi and y < w, 5)
    R['top'] = row(lambda x, y, z: 1.95 < z and not (y == 0 and abs(x) < .02), 5); crown = row(lambda x, y, z: 1.95 < z and y == 0 and abs(x) < .02, 1)
    for a, b, names, shares in (('neck0', 'neck3', ('neck1', 'neck2'), (.33, .66)), ('neck3', 'cheek', ('chin',), (.25,)), ('brow', 'top', ('ridge',), (.3,))): R.update(zip(names, half.between(R[a], R[b], shares, False)))
    arm = lambda lo, hi: row(lambda x, y, z: lo < y < hi and z > 1.5, 6, 'y'); leg = lambda lo, hi: row(lambda x, y, z: lo < z < hi and .005 < y < .2, 7, 'z')
    a0, a1, a3, a4, a5 = arm(.2575, .30), arm(.45, .46), arm(.51, .52), arm(.77, .78), arm(.80, .81)
    b0, b1, b2, b3, b5, b7, b8 = leg(.93, .967), leg(.82, .84), leg(.68, .70), leg(.526, .54), leg(.46, .48), leg(.225, .235), leg(.070, .085)
    plate, edge, under = (row(lambda x, y, z: lo < z < hi and x > .03 and y < .2, 3) for lo, hi in ((1.57, 1.585), (1.49, 1.505), (1.40, 1.42))); corner, slope = row(lambda x, y, z: z > 1.66 and .18 < y < .23, 4), row(lambda x, y, z: 1.66 < z < 1.7 and .097 < y < .17, 4)
    for a, b, shares in ((a0, a1, (.3, .65)), (a3, a4, (.45, .82)), (b0, b1, (.5,)), (b1, b2, (.5,)), (b2, b3, (.5,)), (b7, b8, (.6,))): half.between(a, b, shares)
    for r, y in ((a1, .440), (a3, .530)): half.put(r, [(x, y, z) for x, _, z in P(r)])        # the rows at his elbows and knees further apart: a rounder bend
    for r, by in ((b3, .012), (b5, -.012)): half.put(r, [(x, y - (.007 if by > 0 and y < .05 else 0), z + by) for x, y, z in P(r)])
    mitten = {i for i, p in enumerate(half.at) if p[1] > .82}; half.tri = [t for t in half.tri if not mitten & set(t)]                  # off with the mittens
    # --- onto our bones: how high, how far forwards, how far apart, and his arms out along theirs
    neck, shoulder, elbow, wrist, hip, knee, ankle = (bones[n][0] for n in ('head', 'uparm_L', 'forearm_L', 'hand_L', 'thigh_L', 'shin_L', 'foot_L'))
    high = [(0, 0), (.08, .084), (.50, knee[2]), (.95, .864), (1.42, 1.262), (1.607, shoulder[2]), (1.70, neck[2] - .008), (2, 1.78)]; ahead = [(0, .040), (.08, .039), (.50, .022), (.83, .011), (.96, .002), (1.45, -.010), (1.70, -.007), (2, -.007)]
    apart = [(0, ankle[1] - .0615), (.08, ankle[1] - .0615), (.50, knee[1] - .073), (.83, hip[1] - .083), (.97, 0), (2, 0)]; out = [(0, 0), (.10, .094), (.155, .152), (.19, .193), (.226, .238), (.264, .284), (.291, .312), (.485, elbow[1]), (.79, wrist[1])]
    middle = [(.26, -.028, 1.610), (.485, -.036, 1.601), (.79, -.020, 1.577)]
    for i, (x, y, z) in enumerate(half.at):
        body = (SCALE * x + bend(z, ahead), SCALE * y + (ease(y / .05) * bend(z, apart) if z < .97 else 0), bend(z, high)); far = bend(y, out); cx, cz = (bend(y, [(m[0], m[k]) for m in middle]) for k in (1, 2)); slim = ease((y - .52) / .26)      # wrists thinner than the model's
        body = (body[0], body[1] + (ease((z - 1.46) / .06) * (far - body[1]) if z > 1.4 else 0), body[2]); half.at[i] = mix(body, (SCALE * (x - cx) * (1 - .10 * slim), far, shoulder[2] + SCALE * (z - cz) * (1 - .30 * slim)), ease((y - .16) / .10) if z > 1.4 else 0)
    # --- his head
    for n, (z, w, xs, share, lower, tilt, _) in HEAD.items(): half.put(R[n], [(neck[0] + x, w * s, neck[2] + z + tilt * (xs[0] - x) / (xs[0] - xs[-1]) - (0 if k else lower)) for k, (x, s) in enumerate(zip(xs, (0, share, 1, .66, 0)))])
    half.put(crown, [tuple(a + b for a, b in zip(neck, CROWN))])
    # --- the angular chest: a plate from his collar down to a point in the middle, with an edge under it. And corners on his shoulders
    half.put(edge, [(.134, 0, 1.250), (.117, .090, 1.310), (.078, .158, 1.372)]); half.put(plate, [(.110, 0, 1.385), (.095, .104, 1.402), (.058, .170, 1.418)]); half.put(under, [(.119, 0, 1.196), (.104, .070, 1.236), (.069, .127, 1.284)])
    half.put(corner, [(x, y, z - .006) for x, y, z in P(corner)]); half.put(slope, [(x, y, z + .012) for x, y, z in P(slope)])
    # --- feet like wedges, as long as his soles
    heel, toe, wide = sole; long = toe - heel
    for i in {i for i, p in enumerate(half.at) if p[2] < .060}:
        x, y, z = half.at[i]; x = bend(x, [(-.050, heel - .003), (.035, heel + .42 * long), (.170, toe + .003)]); y = ankle[1] + (wide + .001) / .0415 * (y - ankle[1]); top = bend(x, [(heel - .007, .052), (heel + .40 * long, .078), (heel + .75 * long, .050), (toe, .030)]); half.at[i] = (x, y, z if z < .003 else top if z > .5 * .047 and x > -.02 else z)
    thumb = hand(half, a5, bones, place); weigh(half, bones, R, thumb); return half


def hand(half, wrist, bones, place):
    """grown out of the last row of his arm: a palm, four fingers and a thumb, square like the rest of him"""
    here = lambda x, y, z: place(bones['hand_L'], (x, y, z)); rows = [half.add([here(w * g, y + t, z) for g in GAPS] + [here(w * g, y - t, z) for g in GAPS[::-1]]) for z, w, t, y in PALM]      # over the back of his hand from the thumb to the little finger, and back through the palm
    a, b, k = rows; half.sew(wrist, a); half.sew(a, b, False); half.sew(b, k); half.palm = rows          # the side of the palm where his thumb leaves it stays open
    for n, name in enumerate(('index', 'middle', 'ring', 'little')): digit(half, [k[n], k[n + 1], k[8 - n], k[9 - n]], name, THICK['finger'], bones, place)
    digit(half, [a[0], b[0], b[9], a[9]], 'thumb', THICK['thumb'], bones, place)


def digit(half, root, name, thick, bones, place):
    """a square finger on its two bones"""
    one, two = bones[name + '_L'], bones[name + '2_L']; ends = (one[3], two[3]); last = root
    for bone, along, r, share in ((name + '_L', .35, thick[0], 0), (name + '2_L', 0, thick[1], .5), (name + '2_L', 1, thick[2], 1)):
        v = ends[bone.endswith('2_L')]; l = math.sqrt(sum(c * c for c in v)); u = tuple(c / l for c in v); w = (-u[2], 0, u[0]); q = tuple(c * along + d * (.004 if along == 1 else 0) for c, d in zip(v, u))
        new = half.add([place(bones[bone], (q[0] + r * s * w[0], q[1] + r * t * 1.1, q[2] + r * s * w[2])) for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))]); half.sew(last, new); last = new
        for i in new: half.hold[i] = {name + '_L': 1 - share, name + '2_L': share} if share < 1 else {name + '2_L': 1}
    half.tri += [(last[0], last[1], last[2]), (last[0], last[2], last[3])]


def weigh(half, bones, R, _):
    """which bones every point hangs on, and how much on each"""
    z0 = {n: bones[n][0][2] for n in ('belly', 'chest', 'shin_L', 'foot_L')}; ring = {i: HEAD[n][6] for n, r in R.items() for i in r}; elbow, wrist = bones['forearm_L'][0][1], bones['hand_L'][0][1]
    for i, (x, y, z) in enumerate(half.at):
        if i in half.hold: continue
        if i in ring or z > bones['head'][0][2] + .03: s = ring.get(i, 1); h = {'chest': 1 - s, 'head': s}
        elif y > .15 and z > 1.25: a, e, w = ease((y - .150) / .150), ease((y - elbow + .05) / .10), ease((y - wrist + .066) / .09); h = {'chest': 1 - a, 'uparm_L': a * (1 - e), 'forearm_L': a * e * (1 - w), 'hand_L': w}
        else:
            t = ease((.99 - z) / .12) * (1 if z < .85 else ease(y / .06)); k = ease((z0['shin_L'] + .05 - z) / .10); f = ease((z0['foot_L'] + .045 - z) / .06); b = ease((z - z0['belly'] + .055) / .11); c = ease((z - z0['chest'] + .06) / .12)
            h = {'pelvis': (1 - t) * (1 - b), 'belly': (1 - t) * b * (1 - c), 'chest': (1 - t) * c, 'thigh_L': t * (1 - k), 'shin_L': t * k * (1 - f), 'foot_L': t * f}
        half.hold[i] = h


def whole(half, bones, spread):
    """both halves, his arms let down to where he is drawn from (rad under straight out), every triangle facing outwards"""
    turn = math.pi / 2 - spread; o = bones['uparm_L'][0]; used = sorted({i for t in half.tri for i in t}); at, hold, new = [], [], {}
    for side in (1, -1):
        for i in used:
            x, y, z = half.at[i]
            if side < 0 and y == 0: new[i, side] = new[i, 1]; continue
            a = -turn * (ease((y - .150) / .150) if z > 1.25 else 0); c, s = math.cos(a), math.sin(a); y, z = (o[1] + c * (y - o[1]) - s * (z - o[2]), o[2] + s * (y - o[1]) + c * (z - o[2])) if a else (y, z)
            w = {(n[:-1] + 'R' if side < 0 and n.endswith('_L') else n): v for n, v in half.hold[i].items() if v > .03}; l = sum(w.values()); w = {n: v / l for n, v in w.items()}
            if y == 0:
                for n in [n for n in w if n.endswith('_L')]: w[n] /= 2; w[n[:-1] + 'R'] = w[n]
            new[i, side] = len(at); at.append((x, side * y, z)); hold.append(w)
    tri = [tuple(new[i, s] for i in t) for s in (1, -1) for t in half.tri]
    # turn them all the same way round, starting from any and going from neighbour to neighbour; then outwards
    by = collections.defaultdict(list)
    for k, t in enumerate(tri):
        for e in edges(t): by[e].append(k)
    done = {0}; todo = [0]
    while todo:
        k = todo.pop(); t = tri[k]
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            for n in by[min(a, b), max(a, b)]:
                if n in done: continue
                q = tri[n]; done.add(n); todo.append(n)
                if any((q[j], q[(j + 1) % 3]) == (a, b) for j in range(3)): tri[n] = q[::-1]
    size = sum(at[a][0] * (at[b][1] * at[c][2] - at[b][2] * at[c][1]) + at[a][1] * (at[b][2] * at[c][0] - at[b][0] * at[c][2]) + at[a][2] * (at[b][0] * at[c][1] - at[b][1] * at[c][0]) for a, b, c in tri) / 6
    if size < 0: tri = [t[::-1] for t in tri]
    assert len(done) == len(tri), 'more than one piece'; assert all(len(v) == 2 for v in by.values()), f'{sum(len(v) != 2 for v in by.values())} edges that do not join two triangles'
    return at, hold, tri
