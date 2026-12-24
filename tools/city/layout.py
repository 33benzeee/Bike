"""City plan for New Meridian: land, water, street grids, blocks, lots, parks and street furniture.
2D points are (x, z): x east, z south, metres. Proportions follow tools/city/geo_notes.md (measured from real cities); the map itself is invented."""
import json, math, random, glob, os
import numpy as np, shapely
from collections import defaultdict
from shapely.geometry import Polygon, MultiPolygon, LineString, MultiLineString, Point, box
from shapely.ops import unary_union, substring
from shapely import affinity, STRtree
from shapely.prepared import prep

LIB = os.environ.get('CITY_LIB') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/city/library')
X0, X1, Z0, Z1 = -5600, 5200, -4500, 4700
R = random.Random(20)

# ---- frames --------------------------------------------------------------------------------------
class Frame:
    def __init__(s, x, z, deg): s.x, s.z, s.deg = x, z, deg; a = math.radians(deg); s.c, s.s = math.cos(a), math.sin(a)
    def w(s, u, v): return (s.x + u * s.c - v * s.s, s.z + u * s.s + v * s.c)
    def l(s, x, z): dx, dz = x - s.x, z - s.z; return (dx * s.c + dz * s.s, -dx * s.s + dz * s.c)
    def poly(s, pts): return Polygon([s.w(*p) for p in pts])
    def rect(s, u0, v0, u1, v1): return s.poly([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    def line(s, *pts): return LineString([s.w(*p) for p in pts])
I = Frame(-600, 0, 12)      # the island; u across, v along (south positive)
W0 = Frame(0, 0, 0)
def smooth(pts, n=3, closed=False):
    P = np.array(pts, float)
    for _ in range(n):
        Q = np.roll(P, -1, 0) if closed else P[1:]; A = P if closed else P[:-1]; q = np.empty((len(A) * 2, 2)); q[0::2] = A * .75 + Q * .25; q[1::2] = A * .25 + Q * .75
        P = q if closed else np.vstack([P[:1], q, P[-1:]])
    return P
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in g.geoms for p in polys(q)] if hasattr(g, 'geoms') else []
def lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    return [p for q in g.geoms for p in lines(q)] if hasattr(g, 'geoms') else []

# ---- land and water ------------------------------------------------------------------------------
region = box(X0, Z0, X1, Z1)
island = Polygon(smooth([I.w(*p) for p in [(-500, -4330), (420, -4330), (900, -3900), (1150, -3100), (1150, -1000), (1150, 1200), (1150, 2600), (1120, 3250), (760, 3900), (250, 4290), (-250, 4230), (-640, 3800), (-960, 3000), (-1150, 2200), (-1150, 0), (-1150, -2600), (-1000, -3700)]], 3, True))
west = Polygon([(X0, Z0), I.w(-1770, -4900), I.w(-1770, 2300)] + list(map(tuple, smooth([I.w(-1770, 2300), I.w(-1800, 3000), (-3050, 3700), (-3500, 4050), (-4300, 4120), (X0, 4060)], 3)))[1:])
west = west.intersection(region)
east = Polygon(list(map(tuple, smooth([I.w(1630, -5200), I.w(1630, -3500), I.w(1630, 0), I.w(1630, 2500), I.w(1620, 3050), (1150, 3650), (1750, 3950), (2400, 3700), (2750, 3400), (3000, 3900), (3600, 4250), (4500, 4300), (X1, 4150)], 3))) + [(X1, Z0)]).buffer(0).intersection(region)
QUAY = Frame(1690, 3800, 4); east = east.union(QUAY.rect(-440, -160, 440, 190))                    # container quay
liberty = Point(-2250, 4080).buffer(135, 12)                                 # statue island in the harbour
canal = LineString([I.w(-1700, -1180), (-2900, -1240), (-3600, -1240), (-4330, -1230), (-4560, -1500), (-4640, -2200), (-4660, Z0 - 50)]).buffer(32, cap_style='flat', join_style='round')   # Chicago-style river branch
land = unary_union([island, west.difference(canal), east, liberty])
water = region.buffer(1500).difference(land)

# ---- roads: every road is a centre line with a right of way (w) and pavement width (sw) ---------------------
class Road:
    __slots__ = 'line w sw cls d lights el'.split()
    def __init__(s, line, w, sw, cls, d=None, el=False): s.line, s.w, s.sw, s.cls, s.d, s.el = line, w, sw, cls, d, el
roads = []
def road(line, w, sw=4.2, cls='avenue', d=None, el=False): roads.append(Road(line if isinstance(line, LineString) else LineString(line), w, sw, cls, d, el)); return roads[-1]
AVE = [-1060, -805, -565, -325, -85, 155, 395, 605, 815, 1060]
for u in (-805, 815): road(I.line((u, -4400), (u, 4400)), 30, 5, 'avenue')
road(I.line((1965, -4900), (1965, 2950)), 30, 5, 'avenue'); road(I.line((-2135, -4700), (-2135, 2300)), 30, 5, 'avenue')
road([I.w(-805, -4000), I.w(-650, -3100), I.w(-565, -2560), I.w(-565, -900), I.w(-85, 520), I.w(60, 1750), I.w(20, 2800), I.w(40, 4150)], 28, 5, 'avenue')   # Grand Way: the old diagonal
CROSS = {-3520: 30, -2560: 30, -2080: 30, -1520: 30, -640: 30, -320: 30, 240: 30, 960: 30, 1520: 30, 1760: 30, 2640: 26}
eb = lambda v: I.w(1965, v)
QB = [eb(-320), (2300, 20), (3300, -250), (X1, -700)]; road(QB, 46, 5, 'avenue')                     # boulevards on the east side
road([eb(1520), (2300, 1880), (3250, 1950), (4000, 1900), (X1, 1750)], 40, 5, 'avenue')
road([eb(-2080), (2700, -1750), (4000, -2150), (X1, -2300)], 34, 5, 'avenue', el=False)
road([eb(2880), (1500, 3130), (2350, 2950), (3300, 2450)], 30, 5, 'avenue')
road([I.w(-2135, -1520), (-3300, -1950), (-4400, -2050), (X0, -2100)], 34, 5, 'avenue')
road([(-3490, -4500), (-3480, -1950), (-3480, 1000), (-3560, 4000)], 34, 5, 'avenue')
road([(X0, 1000), I.w(-2135, 900)], 34, 5, 'avenue')
for x in (-3214, -2932): road([(x, -2470), (x, 1000)], 30, 5, 'avenue')
# shore drives
def shore(poly, off): return [LineString(p.exterior) for p in polys(poly.buffer(-off))]
shore_w = 20
SHORE = 26
for body in (island, west, east):
    for l in shore(body, 18):
        for q in lines(l.intersection(region.buffer(-25))): roads.append(Road(q.simplify(1.2), shore_w, 3.2, 'shore'))

for l in lines(canal.buffer(12).boundary.intersection(west.buffer(-20))): roads.append(Road(l.simplify(.8), 20, 3.2, 'shore'))
CANAL = canal.buffer(1)
# ---- superblocks: parks and special sites the grid runs around ------------------------------------------------
supers = {}
def sup(name, poly, kind, d, ring=20): supers[name] = dict(poly=poly, kind=kind, d=d, ring=ring)
sup('grand_park', I.rect(-310, -2545, 380, -655), 'park', 'grand_park', 0)
sup('mall', box(-5000, 2350, -3190, 2560), 'mall', 'capital', 24)
sup('kings_park', Polygon(smooth([(2350, 760), (3080, 700), (3130, 1250), (2900, 1640), (2430, 1600)], 2, True)), 'park', 'kings_heights', 24)
sup('campus', box(-5500, -2010, -4860, -1330), 'campus', 'university_heights', 20)
sup('union_square', I.rect(-60, 990, 140, 1115), 'square', 'loftside', 0)
sup('founders_square', I.rect(-790, 1995, -580, 2160), 'square', 'old_village', 20)
sup('battery_park', island.intersection(I.rect(-700, 3860, 700, 4400)).buffer(-27), 'park', 'financial', 0)
sup('astor_park', Polygon([(2150, -3300), (2700, -3420), (2760, -2950), (2220, -2880)]), 'park', 'queens_gate', 22)
sup('oak_common', box(-4010, -4130, -3560, -3760), 'park', 'oakfield', 20)
sup('eastfield_park', Polygon(smooth([(4200, -3700), (4900, -3650), (4850, -3000), (4150, -3100)], 2, True)), 'park', 'eastfield', 20)
sup('stadium', box(3420, 740, 3820, 1130), 'stadium', 'eastfield_center', 24)
sup('arena', box(-4780, 330, -4600, 510), 'arena', 'westworks', 22)
sup('shopping', box(3480, 1230, 4180, 1640), 'mallsite', 'eastfield_center', 24)
sup('airport', Polygon([(2960, 2580), (5180, 2330), (5180, 4060), (4500, 4200), (3600, 4150), (3080, 3800), (2860, 3300)]), 'airport', 'airport', 24)
sup('port', east.intersection(box(700, 3080, 2660, 4300)).difference(LineString([eb(2880), (1500, 3130), (2350, 2950), (3300, 2450)]).buffer(45)), 'port', 'red_harbor', 0); supers['port']['poly'] = max(polys(supers['port']['poly']), key=lambda p: p.area)
sup('station', I.rect(170, 255, 380, 385), 'station', 'midtown', 0)
sup('power', east.intersection(I.rect(1660, -1500, 1930, -1180)).buffer(-1), 'power', 'longpoint', 0)
sup('capital_river', west.intersection(box(-5590, 3420, -3250, 4200)).buffer(-27), 'park', 'capital', 0)
for r in list(roads):
    if r.cls == 'shore' and r.line.intersects(supers['port']['poly']):
        roads.remove(r); roads += [Road(q, r.w, r.sw, 'shore') for q in lines(r.line.difference(supers['port']['poly'].buffer(6))) if q.length > 40]
S_ALL = unary_union([s['poly'] for s in supers.values()])
for k, s in supers.items():
    if s['ring']: roads.append(Road(LineString(s['poly'].buffer(s['ring'] / 2, join_style='mitre').exterior), s['ring'], 4, 'ring', s['d']))

# ---- districts ------------------------------------------------------------------------------------------------------
D = {}
def dist(name, title, area, body, frame, us, vs, uw, vw, sw, recipe, jitter=0, **k):
    D[name] = dict(name=name, title=title, area=area.intersection(body.buffer(-28)).difference(canal.buffer(22)), frame=frame, us=us, vs=vs, uw=uw, vw=vw, sw=sw, recipe=recipe, jitter=jitter, **k)
rng = lambda a, b, s: list(np.arange(a, b + .1, s))
ST = lambda a, b: [v for v in rng(-4320, 4320, 80) if a - 1 <= v <= b + 1]
WA = [u for u in AVE if u not in (-805, 815)]
IW = lambda a, b, u0=-2000, u1=2000: I.rect(u0, a, u1, b)
dist('northgate', 'Northgate', IW(-4400, -2560), island, I, WA, ST(-4320, -2560), 30, CROSS, 4.2, 'harlem')
dist('riverside', 'Riverside West', IW(-2560, -640, -2000, -325), island, I, WA, ST(-2560, -640), 30, CROSS, 4.2, 'uptown')
dist('carlton_hill', 'Carlton Hill', IW(-2560, -640, 395, 2000), island, I, WA, ST(-2560, -640), 30, CROSS, 4.2, 'uptown')
dist('grand_park', 'Grand Park', IW(-2560, -640, -325, 395), island, I, [], [], 30, {}, 4.2, 'none')
dist('midtown', 'Midtown', IW(-640, 960), island, I, WA, ST(-640, 960), 30, CROSS, 4.8, 'midtown')
dist('loftside', 'Loftside', IW(960, 1760), island, I, WA, ST(960, 1760), 30, CROSS, 4.2, 'loft')
OV = Frame(*I.w(-480, 2200), -17); LE = Frame(*I.w(520, 2200), 19)
dist('old_village', 'Old Village', IW(1760, 2640, -2000, 40), island, OV, rng(-900, 900, 150), rng(-900, 900, 74), 22, {}, 3.6, 'village', 7)
dist('lower_east', 'Lower East', IW(1760, 2640, 40, 2000), island, LE, rng(-900, 900, 175), rng(-900, 900, 77), 22, {}, 3.6, 'tenement')
FI = Frame(*I.w(0, 3400), 41)
dist('financial', 'Financial District', IW(2640, 4400), island, FI, rng(-1200, 1200, 122), rng(-1200, 1200, 84), 17, {}, 3.4, 'financial', 14)
lo = box(-4300, -1200, 0, 1000); 
dist('lakeshore_loop', 'The Loop', box(-4060, -1200, 0, 1000), west, W0, rng(-4060, -1400, 141), rng(-1200, 1000, 122), 27, {}, 4.6, 'loop')
dist('westworks', 'Westworks', box(X0, -1200, -4060, 1000), west, W0, rng(X0 + 90, -4060, 200), rng(-1200, 1000, 92), 22, {}, 3.6, 'westworks')
dist('university_heights', 'University Heights', box(X0, -2480, -1000, -1200), west, W0, rng(X0 + 60, -1000, 214), rng(-2480, -1200, 80), 24, {}, 3.6, 'georgetown')
dist('oakfield', 'Oakfield', box(X0, Z0, -1000, -2480), west, Frame(-4000, -3500, 4), rng(-1900, 2300, 262), rng(-1200, 1200, 86), 17, {}, 2.4, 'suburb', 16)
dist('capital', 'Capital District', box(X0, 1000, -1000, 4300), west, W0, rng(X0 + 40, -1000, 172), rng(1000, 4200, 118), 30, {}, 5, 'capital')
QG = Frame(2300, -2400, -14); KH = Frame(1900, 900, 24)
dist('longpoint', 'Longpoint', I.rect(1500, -2560, 1965, -320), east, I, [1800], rng(-2560, -320, 112), 22, {}, 4, 'longpoint')
dist('queens_gate', 'Queens Gate', Polygon([I.w(1965, -4900), I.w(1965, -320), (2300, 20), (3300, -250), (3300, Z0)]).union(I.rect(1500, -4900, 1965, -2560)), east, QG, rng(-1500, 2300, 218), rng(-2600, 3400, 80), 25, {}, 3.6, 'queens')
KP = Polygon([I.w(1500, -320), I.w(1965, -320), (2300, 20), (3300, -250), (3300, 1950), (2300, 1880), I.w(1965, 1520), I.w(1500, 1520)])
BC = Polygon([I.w(1600, 350), I.w(1965, 350), (2060, 420), (2080, 1500), I.w(1965, 1520), I.w(1500, 1520)])
dist('borough_center', 'Borough Center', BC, east, KH, rng(-1200, 1500, 150), rng(-1196, 1472, 92), 24, {}, 4.4, 'borough')
dist('kings_heights', 'Kings Heights', KP.difference(BC), east, KH, rng(-1200, 1800, 226), rng(-1700, 1700, 80), 25, {}, 3.8, 'brooklyn')
dist('red_harbor', 'Red Harbor', Polygon([I.w(1500, 1520), I.w(1965, 1520), (2300, 1880), (3300, 1950), (3300, 2450), (2900, 2660), (2700, 4300), (300, 4300), (300, 2500)]), east, KH, rng(-1964, 2828, 232), rng(-600, 3500, 92), 24, {}, 3.4, 'industrial')
dist('eastfield_center', 'Eastfield Center', box(3300, 560, 4300, 1950).intersection(east), east, W0, rng(3300, 4300, 200), rng(560, 1950, 120), 24, {}, 3.6, 'strip')
dist('eastfield', 'Eastfield', box(3300, Z0, X1 + 1, 2300).difference(box(3300, 560, 4300, 1950)), east, Frame(4200, -1500, 7), rng(-1800, 1800, 264), rng(-3600, 4200, 88), 17, {}, 2.4, 'suburb', 20)
dist('airport', 'Meridian International Airport', Polygon([(3300, 1950), (3300, 2300), (X1, 2300), (X1, 4400), (2700, 4300), (2700, 2660), (2900, 2660), (3300, 2450)]), east, W0, [], [], 20, {}, 3, 'none')
taken = Polygon()
for d in D.values():                      # districts never overlap; earlier ones win
    d['area'] = d['area'].difference(taken).buffer(-.01); taken = taken.union(d['area'].buffer(.02))
for d in D.values():
    f, a = d['frame'], d['area']; keep = a.difference(S_ALL)
    if d['recipe'] == 'none': continue
    jr = random.Random(d['name']); L = 6000
    for axis, vals, dw in (('u', d['us'], d['uw']), ('v', d['vs'], None)):
        for q in vals:
            ww = dw if axis == 'u' else (d['vw'].get(int(round(q)), 18 if d['uw'] >= 22 and d['recipe'] not in ('loop', 'capital', 'suburb') else {'loop': 24, 'capital': 26, 'suburb': 15}.get(d['recipe'], 13)) if isinstance(d['vw'], dict) else d['vw'])
            j = d['jitter']; n = 13; pts = [(q + (jr.uniform(-j, j) if j else 0), -L + 2 * L * i / n) for i in range(n + 1)] if j else [(q, -L), (q, L)]
            if j and d['recipe'] == 'suburb': pts = smooth(pts, 2)
            ln = LineString([f.w(*(p if axis == 'u' else p[::-1])) for p in pts]); cls = 'avenue' if axis == 'u' and d['recipe'] != 'suburb' or ww >= 26 else 'street'
            for s in lines(ln.intersection(keep)):
                if s.length > 25: roads.append(Road(s, ww, d['sw'], cls, d['name']))
    for s in lines(a.boundary.intersection(land.buffer(-45)).difference(unary_union([r.line for r in roads if r.d is None or r.cls == 'ring']).buffer(24)).simplify(.5)):   # a street along every seam
        if s.length > 40: roads.append(Road(s, 24, 4, 'avenue', d['name']))

# ---- highways, ramps, big bridges (elevated: they reserve ground but the streets pass below) ------------------------------
BR = [('brg_suspension_steel', 960, -1460, -1520), ('brg_arch_steel', 760, 1390, -2080), ('brg_truss_cantilever', 760, 1390, -320), ('brg_cable_stayed', 760, 1390, 1520), ('brg_suspension_stone', 760, 1390, 2880)]
ramps = []        # (from xz at y=8, to xz at y=0, width)
bridges = []
for n, Lb, u, v in BR:
    x, z = I.w(u, v); bridges.append((n, x, z, -math.radians(I.deg))); 
    for s in (-1, 1): ramps.append((I.w(u + s * Lb / 2, v), I.w(u + s * (Lb / 2 + (164 if u < 0 < s else 178)), v), 24))
highways = [dict(name='Eastern Expressway', pts=[(2460, Z0), (2560, -3900), (3180, -2900), (3240, -1500), (3230, 200), (3250, 1500), (3330, 2050), (3560, 2330), (4100, 2420)], w=24),
            dict(name='Western Expressway', pts=[(-4260, Z0), (-4240, -3000), (-4175, -1600), (-4160, 0), (-4160, 900), (-4420, 1500), (-5000, 1720), (X0, 1760)], w=24)]
for h in highways: h['line'] = LineString(smooth(h['pts'], 4))
AUX = []          # exit lanes on the deck before each slip road
def side_ramp(h, s0, sgn, dirn):          # slip road beside a highway: leaves the deck edge and comes down over 170 m
    l = h['line']; a = l.interpolate(s0); b = l.interpolate(s0 + dirn * 30); t = np.array([b.x - a.x, b.y - a.y]); t /= np.hypot(*t); n = np.array([-t[1], t[0]]) * sgn; p = np.array([a.x, a.y]) + n * 18
    ramps.append((tuple(p), tuple(p + t * 175), 9)); AUX.append(LineString([l.interpolate(s0 - dirn * q).coords[0] for q in range(90, -1, -6)]).parallel_offset(17.25, 'right' if sgn > 0 else 'left')); h.setdefault('merges', []).append((s0, dirn))
for h, ss in ((highways[0], (1500, 3700, 5300, 6350)), (highways[1], (1500, 3300, 5000))):
    for s in ss: side_ramp(h, s, 1, 1); side_ramp(h, s, 1, -1)
CORR = unary_union([h['line'].buffer(h['w'] / 2 + 5, cap_style='flat') for h in highways] + [LineString(r[:2]).buffer(r[2] / 2 + 3, cap_style='flat') for r in ramps] + [LineString([I.w(u - L / 2, v), I.w(u + L / 2, v)]).buffer(17, cap_style='flat') for _, L, u, v in BR])
MASON = {'brg_suspension_steel': [(434, 480, 26)], 'brg_suspension_stone': [(340, 380, 23)], 'brg_truss_cantilever': [(364, 380, 22)], 'brg_cable_stayed': [(364, 380, 14)], 'brg_arch_steel': [(222, 249, 28), (278, 286, 15), (308, 318, 15), (342, 352, 15), (374, 380, 15)]}      # masonry on the ground: from, to along the deck, half width
MASON = unary_union([I.rect(*sorted((u + s * a, u + s * b))[:1], v - w, sorted((u + s * a, u + s * b))[1], v + w) for n, _, u, v in BR for a, b, w in MASON[n] for s in (-1, 1)])
PORTALS = unary_union([I.rect(20, 3855, 56, 3896), box(-4202, 3415, -4166, 3456), box(-4846, 100, -4824, 131)]); CORR = unary_union([CORR, MASON.buffer(1.5), PORTALS])
CORR = unary_union([CORR] + [a.buffer(8, cap_style='flat') for a in AUX])
def longer(a, b, k): d = math.hypot(b[0] - a[0], b[1] - a[1]); return LineString([a, (b[0] + (b[0] - a[0]) / d * k, b[1] + (b[1] - a[1]) / d * k)])
RAMP = unary_union([longer(r[0], r[1], 100 if r[2] < 12 else 0).buffer(r[2] / 2 + .4, cap_style='flat') for r in ramps] + [substring(highways[0]['line'], highways[0]['line'].length - 175, highways[0]['line'].length + 1).buffer(12.4, cap_style='flat')])
CORR = CORR.union(RAMP.buffer(1.5))
rail = LineString(smooth([(X1, -1180), (4300, -1100), (3700, -500), (3368, 300), (3366, 1000), (3366, 1700), (2950, 2350), (2300, 2750), (1700, 3060)], 4)); RAIL = rail.buffer(8, cap_style='flat')
rail2 = LineString(smooth([(-4800, Z0), (-4790, -2600), (-4795, -1300), (-4835, -800), (-4835, 110)], 4)); RAIL2 = rail2.buffer(8, cap_style='flat')
RAILS = unary_union([RAIL, RAIL2])
# streets end at ramp walls, bridge masonry and tunnel mouths; the ones that would run along a railway or under a bridge approach are left out
def low(a, b, w, k=62): d = math.hypot(b[0] - a[0], b[1] - a[1]); return LineString([(a[0] + (b[0] - a[0]) * k / d, a[1] + (b[1] - a[1]) * k / d), b]).buffer(w / 2 + .4, cap_style='flat')
SOLID = unary_union([low(*r) for r in ramps] + [substring(highways[0]['line'], highways[0]['line'].length - 112, highways[0]['line'].length - 4).buffer(12.4, cap_style='flat'), MASON])
UNDER = [(I.rect(u - s_ - 178, v - 15, u + s_ + 178, v + 15), I.line((u - 1000, v), (u + 1000, v))) for _, L_, u, v in BR for s_ in [L_ / 2]]
def steep(p, l):                          # angle between a piece of road and a line, 0..90 degrees
    a, b = np.array(p.coords[0]), np.array(p.coords[-1]); m = l.project(Point((a + b) / 2)); q = l.interpolate(min(l.length, m + 3)); o = l.interpolate(max(0, m - 3)); t = np.array([q.x - o.x, q.y - o.y]); return math.degrees(math.acos(min(1, abs(float((b - a) @ t)) / (np.hypot(*(b - a)) * np.hypot(*t) + 1e-9))))
new = []
for r in roads:
    g = r.line
    if r.cls != 'ring':
        for z, l in UNDER + [(q.buffer(8 + r.w / 2, cap_style='flat'), q) for q in (rail, rail2)]:
            for p in lines(g.intersection(z)):
                if p.length > 24 and steep(p, l) < 38: g = g.difference(p.buffer(.05))
        g = g.difference(SOLID.buffer(max(3, r.w / 2 - r.sw), cap_style='flat', join_style='mitre'))
    new += [Road(p, r.w, r.sw, r.cls, r.d) for p in lines(g) if p.length > (12 if p.equals(r.line) else 34)]
roads[:] = new

# ---- blocks -----------------------------------------------------------------------------------------------------------
row = unary_union([r.line.buffer(r.w / 2, cap_style='flat' if r.cls != 'avenue' else 'square', join_style='mitre', mitre_limit=2) for r in roads])
blocks = []
for d in D.values():
    if d['recipe'] == 'none': continue
    g = d['area'].difference(row).difference(S_ALL).difference(CORR).difference(RAILS.buffer(2))
    for p in polys(g):
        p = p.buffer(-1.2, join_style='mitre').buffer(1.2, join_style='mitre').simplify(.4)
        for q in polys(p):
            if q.area > 60: blocks.append(dict(d=d['name'], poly=Polygon(q.exterior), sw=d['sw']))

for d in D.values():
    g = d['area'].intersection(unary_union([CORR, RAILS.buffer(2)])).difference(row).difference(S_ALL).difference(RAMP.buffer(.5))
    for p in polys(g.buffer(-.6).buffer(.6).simplify(.3)):
        if p.area > 40: blocks.append(dict(d=d['name'], poly=Polygon(p.exterior), sw=1.5, corr=True, yard='gravel', occ=[]))
rest = land.buffer(-29).difference(unary_union([row, S_ALL, CORR, RAILS.buffer(2), RAMP.buffer(2), canal.buffer(24), liberty.buffer(2)])).difference(unary_union([b['poly'].buffer(.5) for b in blocks]))      # land no street grid reaches: meadows with trees
dt_ = STRtree([d['area'] for d in D.values()])
for p in polys(rest.buffer(-6).buffer(5.9).simplify(.3)):
    if p.area > 350: blocks.append(dict(d=list(D)[int(dt_.nearest(p.representative_point()))], poly=Polygon(p.exterior), sw=1.5, green=True, yard='grass', occ=[]))
# ---- library -------------------------------------------------------------------------------------------------------------
A = {}; BYTAG = defaultdict(list)
for f in sorted(glob.glob(LIB + '/*.json')):
    c = os.path.basename(f)[:-5]
    if c.startswith('_') or c == 'library': continue
    for e in json.load(open(f)):
        A[e['name']] = e
        for t in e['tags']: BYTAG[t].append(e)
_pc = {}
def pool(tags):
    k = tuple(tags.items())
    if k not in _pc: _pc[k] = [(e, w * e.get('weight', 1) / max(1, len(BYTAG[t]))) for t, w in tags.items() if w > 0 for e in BYTAG[t] if e.get('kind', 'building') == 'building' and 'monument' not in e['tags'] and e['w'] < 100 and e.get('weight', 1) > 0]
    return _pc[k]

# ---- placing buildings -----------------------------------------------------------------------------------------------------
places = []      # dict(d, b, a, way, x, y, z, ry, sx)
def rectp(x, z, ry, w, d, back=0, front=0): c, s = math.cos(ry), math.sin(ry); f = lambda lx, lz: (x + lx * c + lz * s, z - lx * s + lz * c); return Polygon([f(-w / 2, front), f(w / 2, front), f(w / 2, -d - back), f(-w / 2, -d - back)])
def put(dn, b, e, x, z, ry, sx=1., y=.15, way=None, r=R): places.append(dict(d=dn, b=b, a=e['name'], way=r.randrange(len(e['ways'])) if way is None else way, x=round(x, 2), y=y, z=round(z, 2), ry=round(ry, 5), sx=round(sx, 4)))
# recipe: ave / side = tag weights for lots on avenues / side streets; anchor = (tag weights, tries per block, chance); set = front setback; yard = ground inside the block
REC = {
 'midtown': dict(anchor=({'core_tower': 6, 'hotel': .5, 'lux_tower': 1}, 5, .8), ave={'core_mid': 4, 'core_low': 2, 'hotel': 1, 'loft': 1}, side={'core_mid': 4, 'core_low': 3, 'loft': 1.5, 'parking_garage': .25, 'brownstone': .5}, set=0, yard='concrete', peak=(430, 1100)),
 'financial': dict(anchor=({'fin_tower': 5, 'core_tower': 2}, 4, .75), ave={'core_mid': 4, 'core_low': 2, 'chi_mid': 1}, side={'core_mid': 4, 'core_low': 2, 'loft': 1}, set=0, yard='concrete', peak=(380, 800)),
 'loop': dict(anchor=({'chi_tower': 6, 'core_tower': 1.2, 'lux_tower': .4}, 5, .8), ave={'chi_mid': 4, 'core_mid': 3, 'hotel': .6, 'core_low': 1}, side={'chi_mid': 3, 'core_mid': 3, 'parking_garage': .7, 'loft': 1}, set=0, yard='concrete', peak=(450, 900)),
 'borough': dict(anchor=({'core_tower': 2, 'lux_tower': 2, 'postwar_apt': 1}, 3, .4), ave={'core_mid': 3, 'core_low': 2, 'shop_row': 1, 'prewar_apt': 1}, side={'core_mid': 2, 'loft': 2, 'prewar_apt': 2, 'tenement': 1}, set=0, yard='concrete', peak=(220, 500)),
 'uptown': dict(anchor=({'prewar_apt': 3, 'postwar_apt': 1.2, 'lux_tower': .5}, 2, .55), ave={'prewar_apt': 5, 'tenement': 1, 'shop_row': .8}, side={'brownstone': 7, 'prewar_apt': 1, 'townhouse': 1, 'church': .02}, set=1.6, yard='grass', peak=(170, 900)),
 'harlem': dict(anchor=({'projects': 1, 'prewar_apt': 1}, 1, .10), ave={'tenement': 4, 'prewar_apt': 2, 'shop_row': 1.2}, side={'brownstone': 4, 'tenement': 4, 'church': .03}, set=1.4, yard='grass', peak=(90, 900)),
 'loft': dict(anchor=({'core_tower': 1.2, 'lux_tower': 1.5, 'core_mid': 2}, 2, .32), ave={'loft': 4, 'core_mid': 3, 'core_low': 1.5, 'shop_row': .5}, side={'loft': 5, 'core_mid': 2, 'tenement': 1.2, 'brownstone': .5, 'parking_garage': .2}, set=0, yard='concrete', peak=(190, 900)),
 'village': dict(anchor=({'prewar_apt': 1}, 1, .12), ave={'tenement': 3, 'shop_row': 2, 'loft': 1.5, 'core_low': .6, 'restaurant': .1}, side={'brownstone': 4, 'townhouse': 3, 'tenement': 3, 'church': .03}, set=.8, yard='grass', peak=(60, 700)),
 'tenement': dict(anchor=({'projects': 2, 'prewar_apt': 1}, 1, .12), ave={'tenement': 5, 'shop_row': 2, 'core_low': .5}, side={'tenement': 7, 'loft': .7, 'church': .03, 'school': .02}, set=0, yard='concrete', peak=(80, 700)),
 'brooklyn': dict(anchor=({'prewar_apt': 2, 'postwar_apt': .6}, 1, .12), ave={'shop_row': 3, 'tenement': 3, 'prewar_apt': 1.6}, side={'brownstone': 7, 'townhouse': 1, 'tenement': 1.2, 'church': .03, 'school': .015}, set=2, yard='grass', peak=(70, 700)),
 'queens': dict(anchor=({'garden_apt': 2, 'prewar_apt': 1.4, 'postwar_apt': .8, 'school': .1, 'supermarket': .15}, 1, .22), ave={'shop_row': 4, 'tenement': 1.5, 'prewar_apt': 1.2, 'garden_apt': .5}, side={'queens_row': 7, 'garden_apt': .8, 'tenement': .7, 'church': .03}, set=2.8, yard='grass', peak=(70, 700)),
 'longpoint': dict(anchor=({'waterfront_condo': 4, 'lux_tower': .7, 'warehouse': 1}, 3, .7), ave={'warehouse': 1.5, 'loft': 2, 'waterfront_condo': 2, 'shop_row': .6}, side={'warehouse': 2, 'loft': 2, 'factory': 1, 'tenement': .6}, set=0, yard='concrete', peak=(190, 900)),
 'westworks': dict(anchor=({'factory': 2, 'warehouse': 2, 'waterfront_condo': .6}, 1, .4), ave={'loft': 3, 'chi_mid': 1, 'warehouse': 1.5, 'shop_row': 1.5}, side={'warehouse': 2, 'factory': 1.5, 'loft': 3, 'tenement': 1.5}, set=0, yard='concrete', peak=(80, 700)),
 'industrial': dict(anchor=({'factory': 3, 'warehouse': 3}, 2, .6), ave={'warehouse': 3, 'factory': 1.5, 'shop_row': 1, 'loft': 1}, side={'warehouse': 3, 'factory': 2, 'loft': 1, 'tenement': 1.5}, set=0, yard='concrete', peak=(60, 700)),
 'georgetown': dict(anchor=({'university': .5, 'school': .2, 'prewar_apt': 1, 'garden_apt': 1}, 1, .16), ave={'shop_row': 3, 'prewar_apt': 1, 'townhouse': 2, 'tenement': 1}, side={'townhouse': 5, 'brownstone': 3, 'queens_row': 2, 'church': .04}, set=1.8, yard='grass', peak=(60, 700)),
 'capital': dict(anchor=({'civic': 4, 'museum': .5, 'hotel': .5, 'library': .15}, 2, .5), ave={'core_mid': 3, 'chi_mid': 1, 'hotel': 1, 'prewar_apt': 1.5, 'core_low': 1}, side={'townhouse': 5, 'core_mid': 1.4, 'prewar_apt': 1.6, 'brownstone': 1.5}, set=2, yard='grass', peak=(46, 9999)),
 'strip': dict(anchor=({'bigbox': 1, 'supermarket': 1.5, 'gas_station': 1, 'restaurant': 1.5, 'hotel': .5, 'garden_apt': 1, 'strip': 2}, 3, .8), ave={'shop_row': 3, 'restaurant': 1, 'gas_station': .5}, side={'shop_row': 2, 'garden_apt': 2, 'restaurant': .5}, set=4, yard='asphalt', peak=(40, 9999)),
 'suburb': dict(anchor=({'school': 1, 'church': 1, 'gas_station': .5, 'supermarket': .4}, 1, .035), ave={'suburb_house': 1}, side={'suburb_house': 1}, set=7.5, yard='grass', peak=(20, 9999), gap=(3.5, 7.5)),
}
CENTERS = {'midtown': I.w(100, 150), 'financial': I.w(150, 3350), 'lakeshore_loop': (-3050, -250), 'borough_center': (1560, 900), 'longpoint': I.w(1800, -1000), 'loftside': I.w(-100, 1200)}
def outward(poly, a, b):
    m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); L = math.hypot(b[0] - a[0], b[1] - a[1]); n = ((b[1] - a[1]) / L, -(b[0] - a[0]) / L)
    return n if not poly.contains(Point(m[0] + n[0] * .6, m[1] + n[1] * .6)) else (-n[0], -n[1])
ENT = I.rect(-560, -330, -90, 330)      # the theatre district in Midtown
REC['bright_mile'] = dict(anchor=({'entertainment': 1}, 2, .5), ave={'entertainment': 6, 'core_low': 1, 'hotel': .5}, side={'entertainment': 4, 'core_low': 2, 'restaurant': .5, 'core_mid': 1}, set=0, yard='concrete', peak=(150, 9999))
for k_, v_ in REC.items():
    if k_ not in ('suburb', 'industrial'): v_['side'] = {**v_['side'], 'fire_station': .05, 'police_station': .03, 'corner_store': .3 if k_ in ('harlem', 'tenement', 'brooklyn', 'queens', 'village', 'uptown', 'georgetown') else 0}; v_['ave'] = {**v_['ave'], 'corner_store': .12 if k_ not in ('midtown', 'financial', 'loop', 'strip') else 0}; v_['anchor'] = ({**v_['anchor'][0], 'hospital': .05}, *v_['anchor'][1:])
LANDMARKS = []   # (x, z, name pattern, facing (dx, dz) or None): a chosen building gets the block that contains the point
def at_(e, t, w, s): return (e['a'][0] + e['t'][0] * (t + w / 2) - e['n'][0] * s, e['a'][1] + e['t'][1] * (t + w / 2) - e['n'][1] * s)
def fill_block(bi, B):
    if B.get('corr') or B.get('green'): return
    d = D[B['d']]; P = B['poly']; rec = REC['bright_mile' if d['name'] == 'midtown' and ENT.contains(P.centroid) else d['recipe']]; f = d['frame']; r = random.Random(bi * 7919 + 13); occ = []; B['occ'] = occ; dn = B['d']
    if P.area < 230 or P.buffer(-5.5).is_empty: B['yard'] = 'pavers'; return
    B['yard'] = rec['yard']; PP = P.buffer(.35, join_style='mitre'); pc = P.centroid; cx, cz = CENTERS.get(dn, (pc.x, pc.y)); pk, rad = rec['peak']; dist_ = math.hypot(pc.x - cx, pc.y - cz)
    limit = pk * (0.30 + .70 * math.exp(-(dist_ / rad) ** 2)) if rad < 9999 else pk
    C = list(P.exterior.coords)[:-1]; E = []
    for i in range(len(C)):
        a, b = C[i], C[(i + 1) % len(C)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 5: continue
        n = outward(P, a, b); ln = f.l(f.x + n[0], f.z + n[1]); ave = abs(ln[0]) > .5 * abs(ln[1]) if d['recipe'] != 'suburb' else False
        dirv = (n[1], -n[0])                                   # local +x of a building facing n
        if (b[0] - a[0]) * dirv[0] + (b[1] - a[1]) * dirv[1] < 0: a, b = b, a
        E.append(dict(a=a, b=b, L=L, n=n, t=dirv, ave=ave, ry=math.atan2(n[0], n[1])))
    setb = rec['set']
    for lm in LANDMARKS:
        if P.contains(Point(lm[0], lm[1])):
            q = A.get(lm[2]); fx = lm[3]
            if not q: print('landmark missing', lm[2]); break
            e = max(E, key=lambda e: (e['n'][0] * fx[0] + e['n'][1] * fx[1]) + min(0, e['L'] - q['w']) * .02); s = max(2., min(14., (P.area / e['L'] - q['d']) * .35)); x, z = at_(e, e['L'] / 2 - q['w'] / 2, q['w'], s); g = rectp(x, z, e['ry'], q['w'], q['d'])
            if not P.buffer(3).contains(g): print('landmark tight', lm[2], round(g.difference(P).area))
            put(dn, bi, q, x, z, e['ry'], way=0); occ.append(g.buffer(6)); B['yard'] = lm[4] if len(lm) > 4 else 'pavers'; B['landmark'] = True; return
    def ok(poly): return PP.contains(poly) and not any(poly.intersects(o) for o in occ)
    def at(e, t, w, dd, s): return (e['a'][0] + e['t'][0] * (t + w / 2) - e['n'][0] * s, e['a'][1] + e['t'][1] * (t + w / 2) - e['n'][1] * s)
    # anchors: towers and other big detached buildings, on the avenue ends first
    tags, tries, ch = rec['anchor']; an = pool(tags)
    if an:
        for k in range(tries):
            if r.random() > ch: continue
            es = sorted(E, key=lambda e: (-e['ave'], -e['L'] * r.random())); e = es[0] if r.random() < .7 or len(es) < 2 else r.choice(es)
            for _ in range(14):
                q = r.choices(an, [w * (1 if x['h'] < limit * 1.12 else .015) * (1.6 if x['h'] > limit * .42 else 1) for x, w in an])[0][0]
                if q['w'] > e['L'] + .5: continue
                t = r.choice([0, e['L'] - q['w'], r.uniform(0, max(0, e['L'] - q['w']))]); s = setb if q['h'] < 60 else r.choice([0, 0, 2]); x, z = at(e, t, q['w'], q['d'], s); g = rectp(x, z, e['ry'], q['w'] + .3, q['d'])
                if ok(g.buffer(-.2)): put(dn, bi, q, x, z, e['ry'], r=r); occ.append(g); break
    hist = []
    for e in sorted(E, key=lambda e: (not e['ave'], -e['L'])):
        pl = pool(rec['ave'] if e['ave'] else rec['side'])
        if not pl: continue
        s = setb if not e['ave'] else min(setb, 1.); probe = LineString([at(e, 0, 0, 0, s + 6), at(e, e['L'], 0, 0, s + 6)])
        free = probe.difference(unary_union(occ).buffer(.02)) if occ else probe
        for seg in lines(free):
            t0 = max(0, probe.project(Point(seg.coords[0]))); t1 = min(e['L'], probe.project(Point(seg.coords[-1]))); t0, t1 = min(t0, t1), max(t0, t1)
            if t1 - t0 < 5.2: continue
            if 'gap' in rec:                                   # detached houses with side yards
                t = t0 + r.uniform(2, 4)
                while t < t1 - 9:
                    q = r.choices([x for x, _ in pl], [w for _, w in pl])[0]; ss = s + r.uniform(-1, 1.5); x, z = at(e, t, q['w'], q['d'], ss); g = rectp(x, z, e['ry'], q['w'] + 1, q['d'] + 2)
                    if t + q['w'] < t1 - 1 and ok(g): put(dn, bi, q, x, z, e['ry'], r=r); occ.append(g); hist.append((x, z, e, q, t)); t += q['w'] + r.uniform(*rec['gap'])
                    else: t += 3
                B.setdefault('houses', []).extend(hist); hist = []; continue
            seq = []; t = t0; prev = None; run = 0; tail = None
            cn = [(x, w) for x, w in pl if (x.get('corner') or not x['attached']) and x['h'] <= max(limit * 1.3, 26)] or [(x, w) for x, w in pool({'corner_store': 1, 'prewar_apt': .5}) if x.get('corner') and x['h'] <= max(limit * 1.3, 26)]      # buildings with windows on the side street
            if t1 > e['L'] - .6 and r.random() < .9:                  # the far corner is chosen first, the row fills up to it
                c = [(x, w) for x, w in cn if x['w'] <= t1 - t0 and ok(rectp(*at(e, t1 - x['w'], x['w'], x['d'], s), e['ry'], x['w'] - .06, x['d']).buffer(-.12, join_style='mitre'))]
                if c: q = r.choices([x for x, _ in c], [w * (.1 if x['name'] in hist[-6:] else 1) for x, w in c])[0]; tail = (q, r.randrange(len(q['ways']))); t1 -= q['w']; hist.append(q['name'])
            while True:
                left = t1 - t; c = [(x, w) for x, w in pl if x['w'] <= left + .5 and x['h'] <= max(limit * 1.3, 26)]
                if not c: break
                atcorner = (t < .6) or None
                if atcorner and r.random() < .9: c = [(x, w) for x, w in cn if x['w'] <= left + .5 and ok(rectp(*at(e, t, x['w'], x['d'], s), e['ry'], x['w'] - .06, x['d']).buffer(-.12, join_style='mitre'))] or c
                if prev and run > 0 and prev[0]['w'] <= left + .5: q, wy = prev; run -= 1
                else:
                    ws = [w * (3.5 if (x.get('corner') or not x['attached']) and atcorner else (.15 if x.get('corner') and not atcorner and x['attached'] is False else 1)) * (1e-6 if x['name'] in hist[-2:] and x['w'] > 9 else .05 if x['name'] in hist[-4:] else 1) for x, w in c]
                    q = r.choices([x for x, _ in c], ws)[0]; wy = r.randrange(len(q['ways'])); run = r.choice([0, 0, 1, 2, 3, 4]) if q['w'] < 8 and not atcorner and set(q['tags']) & {'brownstone', 'townhouse', 'queens_row'} else 0
                seq.append((q, wy)); hist.append(q['name']); prev = (q, wy); t += q['w']
            if tail: t1 += tail[0]['w']; seq.append(tail)
            if not seq: continue
            tot = sum(q['w'] for q, _ in seq); fit = (t1 - t0) / tot
            if 1.0 < fit <= 1.12 or .95 < fit < 1: sx = fit
            else: sx = 1.0
            last = seq[-1][0]; t = t0
            for k_, (q, wy) in enumerate(seq):
                w = q['w'] * sx
                if tail and k_ == len(seq) - 1: t = max(t, t1 - w)
                for dd in (0, 1.5, 4):
                    x, z = at(e, t, w, q['d'], s + dd * 0); g = rectp(x, z, e['ry'], w - .06, q['d'])
                    if ok(g.buffer(-.12, join_style='mitre')): put(dn, bi, q, x, z, e['ry'], sx, way=wy, r=r); occ.append(g); break
                    alts = [y for y, _ in pl if y['w'] <= w + .2 and y['d'] < q['d'] - 1]      # too deep for this lot: take a shallower one
                    if not alts: break
                    q = r.choice(alts); wy = r.randrange(len(q['ways']))
                t += w
def fill():
    for i, b in enumerate(blocks): fill_block(i, b)
