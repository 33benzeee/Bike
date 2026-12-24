"""Builds the whole city: python tools/city/assemble.py  ->  assets/city/districts, networks, overview, city_index.json"""
import json, math, os, random, shutil, struct, sys, time
import numpy as np, shapely
from collections import defaultdict
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import STRtree
import layout as L, ground as G
from layout import I, W0, Frame, polys, lines, smooth, A, D, supers, roads
from ground import prop, site, surf, walls, one, face, along, park, parking, scatter, walk, names, CARS, TREES
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('CITY_OUT') or os.path.join(HERE, '../../assets/city'); T0 = time.time()
def log(*a): print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)
import sites                                      # landmarks, parks, airport, port... (registers surfaces, props and buildings)
L.fill(); log(len(L.blocks), 'blocks', len(L.places), 'buildings'); sites.after_fill()

# ---- kerbs: every raised pavement outline ---------------------------------------------------------------------------------
kerb = []                                                                                       # (polygon outline incl. pavement, lot polygon, material of the lot, district)
for b in L.blocks: kerb.append((b['poly'].buffer(b['sw'], quad_segs=3), b['poly'], b.get('yard', 'concrete'), b['d'], b))
for k, s in supers.items(): kerb.append((s['poly'].buffer(3.4 if s['kind'] not in ('port', 'isle') else .01, quad_segs=3), s['poly'], None, s['d'], None) if s['kind'] != 'isle' else (L.liberty, L.liberty, None, s['d'], None))
landx = L.land; prom = unary_union([p.difference(p.buffer(-10.8)) for p in polys(landx)]).difference(supers['port']['poly'].buffer(20)).difference(L.canal.buffer(1)).intersection(L.region.buffer(-.5)).difference(L.liberty.buffer(1))
DECKS = unary_union(sites.DECKS); prom = prom.difference(DECKS); kerb = [(k[0].difference(DECKS), *k[1:]) if k[0].intersects(DECKS) else k for k in kerb]      # the canal bridges run level into the street
RAMP = L.RAMP; kt = STRtree([k[0] for k in kerb]); log('kerbs', len(kerb))

# ---- sections: districts cut into ~1 km pieces ----------------------------------------------------------------------------
CELL = 1000; sections = []                         # dict(name, d, poly)
left = L.land.difference(unary_union([d['area'] for d in D.values()]).buffer(.03)); pieces = defaultdict(list)
for dn, d in D.items():
    x0, z0, x1, z1 = d['area'].bounds; nx, nz = max(1, round((x1 - x0) / CELL)), max(1, round((z1 - z0) / CELL)); cells = []
    for j in range(nz):
        for i in range(nx): c = box(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz, x0 + (x1 - x0) * (i + 1) / nx, z0 + (z1 - z0) * (j + 1) / nz).intersection(d['area']); cells.append(c)
    cells = [c for c in cells if c.area > 1]
    while len(cells) > 1:
        cells.sort(key=lambda c: c.area)
        if cells[0].area > 2.2e5: break
        s = cells.pop(0); k = max(range(len(cells)), key=lambda q: (cells[q].buffer(1).intersection(s.buffer(1)).area, -cells[q].distance(s))); cells[k] = cells[k].union(s)
    cells.sort(key=lambda c: (round(c.centroid.y / 600), c.centroid.x))
    for i, c in enumerate(cells): sections.append(dict(name=f'{dn}_{i + 1:02d}', d=dn, core=c, parts=[c]))
st = STRtree([s['core'] for s in sections])
for g in [box(x, z, x + 250, z + 250) for x in range(L.X0, L.X1, 250) for z in range(L.Z0, L.Z1, 250)]:        # shore strips go to the nearest section
    for p in polys(left.intersection(g)):
        if p.area > .5: sections[int(st.nearest(p.representative_point()))]['parts'].append(p)
for s in sections: s['poly'] = unary_union([p.buffer(.015) for p in s['parts']])
def sec_of(x, z): return int(st.nearest(Point(x, z)))
log(len(sections), 'sections')

# ---- street furniture and markings ---------------------------------------------------------------------------------------
marks = defaultdict(list)                         # section -> quads (name, mat, pts, uv, tint)
rw = [r.line.buffer(max(1, r.w / 2 - r.sw), cap_style='flat') for r in roads]; rt = STRtree(rw)
STYLE = {  # lamp spacing, tree spacing (0 none), parked car density, lamp type
 'midtown': (34, 26, .30, 'st_lamp_cobra'), 'financial': (34, 0, .28, 'st_lamp_cobra'), 'loop': (34, 24, .30, 'st_lamp_twin'), 'borough': (34, 18, .3, 'st_lamp_cobra'), 'uptown': (36, 10, .55, 'st_lamp_cobra'), 'harlem': (36, 13, .55, 'st_lamp_cobra'),
 'loft': (36, 20, .35, 'st_lamp_cobra'), 'village': (34, 12, .45, 'st_lamp_twin'), 'tenement': (36, 16, .5, 'st_lamp_cobra'), 'brooklyn': (36, 10, .55, 'st_lamp_cobra'), 'queens': (40, 13, .5, 'st_lamp_cobra'), 'longpoint': (40, 20, .3, 'st_lamp_cobra'), 'westworks': (40, 24, .3, 'st_lamp_cobra'),
 'industrial': (44, 0, .25, 'st_lamp_cobra'), 'georgetown': (36, 12, .45, 'st_lantern'), 'capital': (36, 13, .3, 'st_lantern'), 'strip': (44, 22, .16, 'st_lamp_cobra'), 'suburb': (62, 24, .10, 'st_lamp_cobra'), 'none': (44, 24, .05, 'st_lamp_cobra')}
cand = []                                          # candidate pavement props, filtered in bulk: (group, asset, x, z, ry, y, scale, must be on pavement)
def add(group, e, x, z, ry, pave=True, y=.15, s=1.):
    if e is not None: cand.append((group, e['name'], x, z, ry, y, s, pave, L.R.randrange(len(e['ways']))))
dtree = STRtree([d['area'] for d in D.values()]); dn_ = list(D); BLOCKED = unary_union([L.water.buffer(1), L.canal.buffer(2), L.RAIL.buffer(9), L.RAIL2.buffer(9)]); CR = L.CORR
E1 = {k: one(k) for k in ('os_hydrant_(red|black|yellow)', 'st_bin_wire', 'st_mailbox', 'st_news_boxes', 'st_bench', 'st_bus_shelter', 'st_parking_meter', 'st_sign_stop', 'st_signal_mast', 'st_street_name', 'st_bike_rack', 'st_led_kiosk', 'st_hotdog_cart', 'st_bike_share', 'inf_subway_entrance_flat', 'st_tree_pit', 'st_bin_big', 'st_planter', 'st_food_truck', 'st_manhole', 'st_storm_drain', 'st_sign_no_parking', 'st_ped_signal', 'st_cafe_set|os_cafe_table_set')}
trees_ = [A[n] for n in names(G.STREET_TREES)]; cars_ = [A[n] for n in names(CARS) if 'police' not in n] * 3 + [A[n] for n in names('car_police.*|truck_delivery.*|truck_box.*')]; taxis = [A[n] for n in names('car_taxi.*')]; buses = [A['bus_city']]; trucks = [A[n] for n in names('truck_(box|delivery|semi|tanker).*')]; nseg = 0
for i, r in enumerate(roads):
    h = r.w / 2 - r.sw; near = [int(j) for j in rt.query(rw[i], predicate='intersects') if j != i]; cut = [rw[j] for j in near]
    cut = unary_union([RAMP] + [rw[j].buffer(.05) for j in near if not (rw[j].intersection(rw[i]).area > .6 * min(rw[i].area, rw[j].area) and j > i)])
    for g in lines(r.line.difference(cut).difference(BLOCKED)):
        if g.length < 9: continue
        q = random.Random(i * 1000003 + nseg); nseg += 1; mid = g.interpolate(.5, normalized=True); k = dtree.nearest(mid); recipe = D[dn_[int(k)]]['recipe']; LS, TS, CD, LT = STYLE[recipe]; sw_ = min(r.sw, 3.4 if r.cls == 'ring' else D[dn_[int(k)]]['sw'] if r.cls != 'shore' else r.sw); h = r.w / 2 - sw_; big = r.cls in ('avenue',); sid = sec_of(mid.x, mid.y); lit = marks[sid]
        c = np.array(g.coords); ends = []
        for e_, a, b in ((0, c[0], c[1]), (1, c[-1], c[-2])):                       # does this end meet a crossing? then paint a crosswalk
            t = (b - a) / np.hypot(*(b - a)); n = np.array([-t[1], t[0]]); hit = not cut.is_empty and cut.distance(Point(a)) < .3 and g.length > 24; ends.append(hit)
            if hit and recipe == 'suburb' and not big: p = a + t * 1.6 - n * (h + .7); add('traffic_control', E1['st_sign_stop'], p[0], p[1], face(*n))
            if not hit or recipe == 'suburb' and not big: continue
            def Q(name, mat, s0, s1, o0, o1, uv=None, tint=None): p = [a + t * s + n * o for s, o in ((s0, o0), (s0, o1), (s1, o1), (s1, o0))]; lit.append((name, mat, [(x, z) for x, z in p], uv, tint))
            Q('crosswalks', 'zebra', .9, 3.9, -h, h, [(0, 0), (2 * h / 1.2, 0), (2 * h / 1.2, 1), (0, 1)]); Q('road_lines', 'paint', 5., 5.45, -h, 0) if big else None
            # signal or stop sign on the approaching driver's right-hand kerb
            right = -n                                             # t points away from the crossing; drivers come along -t, their right is -n
            p = a + t * 1.6 + right * (h + .7); ry = face(*(-right)); sig = E1['st_signal_mast'] if big or any(roads[j].cls == 'avenue' for j in near) else E1['st_sign_stop']
            add('traffic_control', sig, p[0], p[1], ry); 
            if e_ == 0: p2 = a + t * 1.2 - right * (h + .8); add('traffic_control', E1['st_street_name'], p2[0], p2[1], ry)
            p3 = a + t * 5.5 + right * (h + .8); x = q.random()
            if x < .5: add('furniture', E1['st_bin_wire'] if recipe not in ('suburb',) else None, p3[0], p3[1], ry)
            p4 = a + t * 7.5 + right * (h + .9)
            if x < .12: add('furniture', E1['st_mailbox'], p4[0], p4[1], ry)
            elif x < .22 and big: add('furniture', E1['st_news_boxes'], p4[0], p4[1], ry)
            if big and r.sw >= 4.2 and recipe in ('midtown', 'financial', 'loop', 'borough', 'uptown', 'loft', 'harlem') and q.random() < .07: p5 = a + t * 16 + right * (h + 1.5); add('subway', E1['inf_subway_entrance_flat'], p5[0], p5[1], ry + math.pi / 2)
        L0, L1 = (6 if ends[0] else 0), g.length - (6 if ends[1] else 0)
        if L1 - L0 < 4: continue
        def strip(name, mat, o, wd, uvk=None, tint=None):
            for u, v in zip(c[:-1], c[1:]):
                s0, s1 = g.project(Point(u)), g.project(Point(v)); a0, a1 = max(s0, L0), min(s1, L1)
                if a1 - a0 < .5: continue
                t = (v - u) / np.hypot(*(v - u)); n = np.array([-t[1], t[0]]); p0, p1 = u + t * (a0 - s0), u + t * (a1 - s0); P = [tuple(p0 + n * (o - wd / 2)), tuple(p0 + n * (o + wd / 2)), tuple(p1 + n * (o + wd / 2)), tuple(p1 + n * (o - wd / 2))]; lit.append((name, mat, P, [(0, a0 / 12), (1, a0 / 12), (1, a1 / 12), (0, a1 / 12)] if uvk else None, tint))
        if recipe != 'suburb' or big:
            if big and h >= 9:
                for o in (-.16, .16): strip('road_lines', 'paint', o, .11, tint='#e0a92e')
                for o in ([-h / 2 + .4, h / 2 - .4] if h < 15 else [-h / 3 * 2 + .5, -h / 3, h / 3, h / 3 * 2 - .5]): strip('road_lines', 'dash', o, .16, True)
            elif h >= 5.5: strip('road_lines', 'paint', 0, .13, tint='#e0a92e') if r.cls != 'street' else strip('road_lines', 'dash', 0, .15, True)
        # lamps, trees, cars, hydrants along both kerbs
        G_ = LineString(c)
        for sd in (1, -1):
            for s, x, z, tx, tz in walk(G_, LS * (2 if not big else 1.2), L0 + 3 + (LS if sd < 0 and not big else (LS * .6 if sd < 0 else 0)), 4): nx, nz = -tz * sd, tx * sd; add('street_lights', one(LT, q), x + nx * (h + .6), z + nz * (h + .6), face(-nx, -nz))
            if TS:
                for s, x, z, tx, tz in walk(G_, TS, L0 + 6 + q.random() * 4, 6):
                    nx, nz = -tz * sd, tx * sd
                    if q.random() < .86: off = h + 1.15 if recipe != 'suburb' else h + r.sw + 1.6; p = (x + nx * off, z + nz * off); add('trees', q.choice(trees_) if trees_ else None, *p, q.uniform(0, 6.28), pave=recipe != 'suburb', s=q.uniform(.75, 1.1)); add('furniture', E1['st_tree_pit'], *p, face(-nx, -nz)) if recipe not in ('suburb', 'capital') else None
            if cars_ and h >= 4.4 and CD:
                run = 0
                for s, x, z, tx, tz in walk(G_, 6.1, L0 + 6, 7):
                    if run <= 0 and q.random() < .5: run = -q.randint(1, 3) if q.random() > CD * 1.35 else q.randint(2, 7)
                    if run > 0: nx, nz = -tz * sd, tx * sd; add('vehicles', q.choice(cars_), x + nx * (h - 1.15), z + nz * (h - 1.15), face(tx * sd, tz * sd) + (0 if q.random() < .97 else math.pi), pave=False, y=0.); run -= 1
                    elif run < 0: run += 1
            if h >= 5.2 and L1 - L0 > 30 and recipe != 'suburb':                                     # traffic in the lanes, driving on the right
                for ln_ in ([h - 4.2] if h < 9 else [h - 4.4, h - 7.8] if h < 15 else [h - 4.4, h - 7.8, h - 11.2]):
                    if ln_ < 1.3: continue
                    s = L0 + 6 + q.expovariate(1 / 40)
                    while s < L1 - 7:
                        x, z, tx, tz = next(walk(G_, 1e9, s))[1:]; u = q.random(); e = q.choice(taxis) if u < (.3 if recipe in ('midtown', 'financial', 'uptown', 'loft') else .08) else q.choice(buses) if u > .97 and big else q.choice(trucks) if u > .92 else q.choice(cars_); add('traffic', e, x - tz * sd * ln_, z + tx * sd * ln_, face(tx * sd, tz * sd), pave=False, y=0.); s += e['d'] + 5 + q.expovariate(1 / (45 if big else 110))
            m = L0 + (L1 - L0) * q.uniform(.3, .7); a = G_.interpolate(m); b = G_.interpolate(min(m + .5, G_.length)); t = np.array([b.x - a.x, b.y - a.y]); hh = np.hypot(*t)
            if hh > .1 and L1 - L0 > 30:
                t /= hh; n = np.array([-t[1], t[0]]) * sd; ry = face(-n[0], -n[1]); P_ = lambda ds, o: (a.x + t[0] * ds + n[0] * o, a.y + t[1] * ds + n[1] * o); u = q.random()
                if (sd > 0) == (nseg % 2 == 0): add('furniture', E1['os_hydrant_(red|black|yellow)'], *P_(0, h + .55), ry)
                if big and u < .16: add('furniture', E1['st_bus_shelter'], *P_(9, h + 1.7), ry)
                elif u < .30 and recipe not in ('suburb', 'industrial', 'none'): add('furniture', E1['st_bench'], *P_(6, h + 1.0), ry)
                elif u < .40 and recipe in ('midtown', 'village', 'loft', 'brooklyn', 'uptown', 'borough', 'loop'): add('furniture', E1['st_bike_rack'], *P_(6, h + .9), ry)
                elif u < .45 and recipe in ('midtown', 'loft', 'borough', 'loop', 'financial'): add('furniture', E1['st_bike_share'], *P_(9, h + 1.2), ry)
                elif u < .50 and recipe in ('midtown', 'financial', 'loop'): add('furniture', E1['st_hotdog_cart'], *P_(7, h + 1.3), ry)
                elif u < .56 and big: add('furniture', E1['st_led_kiosk'], *P_(7, h + 1.0), ry)
                if q.random() < .25 and recipe != 'suburb': add('furniture', E1['st_manhole'], *P_(3, h * .45), ry, pave=False, y=.01)
log(nseg, 'street segments', len(cand), 'candidate props')
if cand:                                          # keep only props that stand where they should
    X = np.array([c[2] for c in cand]); Z = np.array([c[3] for c in cand]); pts = shapely.points(X, Z); pv = np.array([c[7] for c in cand]); isc = np.array([c[0] in ('vehicles', 'traffic') for c in cand])
    def paved(p): o = np.zeros(len(p), bool); qi, _ = kt.query(p, predicate='within'); o[qi] = True; return o | shapely.contains_xy(prom, shapely.get_x(p), shapely.get_y(p))
    onk = paved(pts); RY = np.array([c[4] for c in cand]); edge = pv & np.array([c[0] not in ('trees',) for c in cand])       # rounded corners: step back from the kerb until the piece stands on the pavement
    for _ in range(4): i = np.flatnonzero(edge & ~onk); X[i] -= np.sin(RY[i]) * .5; Z[i] -= np.cos(RY[i]) * .5; pts[i] = shapely.points(X[i], Z[i]); onk[i] = paved(pts[i])
    occ = STRtree([L.rectp(q['x'], q['z'], q['ry'], A[q['a']]['w'] * q['sx'] + .6, A[q['a']]['d'], .3, .4) for q in L.places]); inb = np.zeros(len(cand), bool); qi, _ = occ.query(pts, predicate='within'); inb[qi] = True
    rmp = shapely.contains_xy(RAMP.buffer(2), X, Z); cor = shapely.contains_xy(CR.buffer(1), X, Z); tall = np.array([c[0] in ('street_lights', 'trees') for c in cand]); wet = shapely.contains_xy(L.water.buffer(1.5), X, Z) | shapely.contains_xy(L.canal.buffer(1), X, Z) | shapely.contains_xy(L.RAILS, X, Z); elv = shapely.contains_xy(sites.EL.buffer(9), X, Z) & np.array([c[0] in ('trees',) for c in cand])
    lot = STRtree([k[1] for k in kerb]); inl = np.zeros(len(cand), bool); qi, _ = lot.query(pts, predicate='within'); inl[qi] = True
    keep = ~inb & ~rmp & ~wet & ~(cor & tall) & ~elv & np.where(isc, ~onk, True) & np.where(pv, onk & ~inl, True)
    for c, k, x, z in zip(cand, keep, X, Z):
        if k: G.props.append((c[0], c[1], float(x), c[5], float(z), c[4], c[6], c[8], None))
V = [i for i, g in enumerate(G.props) if g[1].startswith(('car_', 'truck_', 'bus_'))]                       # no two vehicles in the same spot, none inside a building
def vq(g): e = A[g[1]]; w, d = e['w'] / 2, e['d'] / 2; c, s = math.cos(g[5]), math.sin(g[5]); f = lambda a, b: (g[2] + a * c + b * s, g[4] - a * s + b * c); return [f(-w, -d), f(w, -d), f(w, d), f(-w, d)]
VP = shapely.polygons([vq(G.props[i]) for i in V]); a, b = STRtree(VP).query(VP, predicate='intersects'); k = a < b; drop = set()
for i, j in sorted(zip(a[k], b[k])):
    if i not in drop: drop.add(j)
a, b = STRtree([L.rectp(q['x'], q['z'], q['ry'], A[q['a']]['w'] * q['sx'], A[q['a']]['d']) for q in L.places]).query(VP, predicate='intersects'); drop |= set(a); drop = {V[i] for i in drop}; G.props[:] = [g for i, g in enumerate(G.props) if i not in drop]; log(len(drop), 'colliding vehicles removed')
# nothing inside pillars and bridge masonry; no tree inside another piece
def feet(n, y=1.5):
    e = A[n]; B = open(os.path.join(L.LIB, e['lods'][0]['bin']), 'rb').read(); s = []
    for p in e['lods'][0]['prims']:
        V = np.frombuffer(B, '<f4', p['n'] * 3, p['v'][0]).reshape(-1, 3); T = V[np.frombuffer(B, '<u4' if p['n'] > 65535 else '<u2', p['i'], p['v'][4]).astype(int)].reshape(-1, 3, 3); T = T[(T[..., 1].min(1) < y) & (T[..., 1].max(1) > y)]
        for t in T:
            q = [t[a] + (t[b] - t[a]) * (y - t[a][1]) / (t[b][1] - t[a][1]) for a, b in ((0, 1), (1, 2), (2, 0)) if (t[a][1] - y) * (t[b][1] - y) < 0]
            if len(q) == 2: s.append(LineString([(q[0][0], q[0][2]), (q[1][0], q[1][2])]))
    return unary_union([Polygon(g.exterior) for g in polys(unary_union(shapely.buffer(s, .3, quad_segs=1)))]) if s else Polygon()
def spot(g, x, z, ry, sx=1.): c, s = math.cos(ry), math.sin(ry); return shapely.transform(g, lambda P: np.column_stack([x + P[:, 0] * sx * c + P[:, 1] * s, z - P[:, 0] * sx * s + P[:, 1] * c]))
FT = {}; big_ = [spot(FT.setdefault(q[1], feet(q[1])), q[2], q[4], q[5], q[6]) for q in sites.NETP if q[0] in ('highway_piers', 'highway_signs', 'billboards', 'elevated_subway', 'elevated_stations', 'bridges', 'tunnels')]
big_ += [spot(box(*[A[g[1]][k][j] for k in ('min', 'max') for j in (0, 2)]), g[2], g[4], g[5]) for g in G.props if g[1].startswith('inf_tunnel_portal')]
own = [i for i, g in enumerate(G.props) if g[0] in ('vehicles', 'traffic', 'trees', 'street_lights', 'furniture', 'traffic_control', 'subway', 'lot_trees', 'lot_vehicles') and g[3] < 1]; FP = shapely.polygons([vq(G.props[i]) if G.props[i][1].startswith(('car_', 'truck_', 'bus_')) else [(G.props[i][2] + a, G.props[i][4] + b) for a, b in ((-.3, -.3), (.3, -.3), (.3, .3), (-.3, .3))] for i in own])
a, _ = STRtree([p for g in big_ for p in polys(g)]).query(FP, predicate='intersects'); drop = {own[i] for i in set(a.tolist())}
SOLIDP = ('house_pool', 'house_garden_shed', 'house_garage', 'house_swing', 'st_bus_shelter', 'st_bike_share', 'st_hotdog', 'st_food', 'st_led', 'st_news', 'inf_sidewalk_shed', 'inf_subway', 'st_playground', 'st_basketball', 'st_tennis', 'ind_', 'inf_site', 'inf_excavator', 'inf_portable', 'civ_', 'car_', 'truck_', 'bus_')
O = [i for i, g in enumerate(G.props) if g[1].startswith(SOLIDP)]; TR = [i for i, g in enumerate(G.props) if g[0].endswith('trees') or g[1] == 'st_tree_pit']; a, _ = STRtree([spot(box(*[A[G.props[i][1]][k][j] for k in ('min', 'max') for j in (0, 2)]).buffer(.25, join_style='mitre'), G.props[i][2], G.props[i][4], G.props[i][5]) for i in O]).query(shapely.points([G.props[i][2] for i in TR], [G.props[i][4] for i in TR]), predicate='within'); n_ = len(drop); drop |= {TR[i] for i in set(a.tolist())}
YD = [i for i, g in enumerate(G.props) if g[0] == 'lot_yard']; b, _ = STRtree([L.rectp(q['x'], q['z'], q['ry'], A[q['a']]['w'] * q['sx'], A[q['a']]['d']) for q in L.places]).query(shapely.points([G.props[i][2] for i in YD], [G.props[i][4] for i in YD]), predicate='within'); n_ += len(set(b.tolist())); drop |= {YD[i] for i in set(b.tolist())}
log(n_, 'pieces in pillars, masonry or walls,', len(drop) - n_, 'trees in other pieces removed'); G.props[:] = [g for i, g in enumerate(G.props) if i not in drop]
at = {(round(g[2], 2), round(g[4], 2)) for g in G.props if g[0] == 'trees'}; G.props[:] = [g for g in G.props if g[1] != 'st_tree_pit' or (round(g[2], 2), round(g[4], 2)) in at]      # no empty tree pits
log(len(G.props), 'props', 'missing:', sorted(G.missing))

# ---- meshes of each section -------------------------------------------------------------------------------------------------
for s in sections: s['M'] = G.Mesh(); s['L'] = G.Mesh(); s['b'] = defaultdict(list); s['p'] = defaultdict(list)
for i, (o, lot_, mat, d, b) in enumerate(kerb):
    c = lot_.representative_point(); k = sec_of(c.x, c.y); s = sections[k]
    oo = o.difference(RAMP)
    if b is not None:
        s['M'].flat('sidewalks', 'sidewalk' if not b.get('corr') else 'concrete', oo.difference(lot_), .15); inner = lot_.difference(RAMP); front = L.REC[D[d]['recipe']]['set'] if not b.get('corr') and not b.get('green') else 0
        if mat == 'grass' and front < 3.2 and not b.get('landmark') and not b.get('green'): core = lot_.buffer(-(front + 9)).intersection(inner); s['L'].flat('lots', 'concrete', inner.difference(core), .15); s['L'].flat('yards', 'grass', core, .15)
        else: s['L'].flat({'grass': 'yards'}.get(mat, 'lots'), mat, inner, .15)
        s['M'].rim('kerbs', 'concrete', oo, 0, .15)
    else:
        for piece_s in ([s] if lot_.area < 1.2e6 else [s]): piece_s['M'].flat('sidewalks', 'sidewalk', oo.difference(lot_), .15); piece_s['M'].rim('kerbs', 'concrete', oo, 0, .15)
ku = [k[0].difference(RAMP) if k[0].intersects(RAMP) else k[0] for k in kerb]; kt2 = STRtree(ku)
for i, s in enumerate(sections):
    near = [ku[int(j)] for j in kt2.query(s['poly'])]; pr = prom.intersection(s['poly']).difference(unary_union(near)); s['M'].flat('promenade', 'pavers', pr, .15)
    s['road'] = s['poly'].difference(unary_union(near + [prom])); s['M'].flat('roads', 'asphalt', s['road'], 0)
    for sh in lines(L.land.boundary.intersection(s['poly'].buffer(.05))):                     # quay walls
        c = np.array(sh.coords); m = sh.interpolate(.5, normalized=True); m2 = sh.interpolate(min(sh.length, sh.length / 2 + .3)); n = np.array([-(m2.y - m.y), m2.x - m.x]); n /= np.hypot(*n) or 1
        if L.land.contains(Point(m.x + n[0] * .3, m.y + n[1] * .3)): c = c[::-1]
        if L.region.buffer(-3).contains(m): s['M'].wall('quay', 'stone', c, -5, .15, shade=.85)
    for sh in lines(unary_union([p.buffer(-10.8) for p in polys(L.land)]).boundary.intersection(s['poly']).difference(supers['port']['poly'].buffer(20)).difference(L.canal.buffer(12)).difference(L.region.boundary.buffer(12))):
        c = np.array(sh.coords); m = sh.interpolate(.5, normalized=True); m2 = sh.interpolate(min(sh.length, sh.length / 2 + .3)); n = np.array([-(m2.y - m.y), m2.x - m.x]); n /= np.hypot(*n) or 1
        if prom.contains(Point(m.x + n[0] * .4, m.y + n[1] * .4)): c = c[::-1]
        s['M'].wall('kerbs', 'concrete', c, 0, .15)
cm = defaultdict(G.Mesh); cb = defaultdict(list); cp = defaultdict(lambda: defaultdict(list))      # stand-alone components: parks, port, airport...
for d, nm, mat, p, y, c in G.special:
    if p.is_empty: continue
    M = cm[c] if c else sections[sec_of(p.representative_point().x, p.representative_point().y)]['L']; tint = None
    if mat == 'paint_yellow': mat, tint = 'paint', '#e0a92e'
    M.flat(nm, mat, p, y, tint)
for d, nm, mat, p, y0, y1, inw, c in G.walls: q = p.representative_point(); (cm[c] if c else sections[sec_of(q.x, q.y)]['L']).rim(nm, mat, p, y0, y1, inw)
for k, q in marks.items():
    for nm, mat, P, uv, tint in q: a, b, c, e = P; y = .02 if nm != 'crosswalks' else .025; sections[k]['M'].quad(nm, mat, *[(x, y, z) for x, z in (a, b, c, e)], uv=uv, tint=tint) if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0 else sections[k]['M'].quad(nm, mat, *[(x, y, z) for x, z in (e, c, b, a)], uv=None if uv is None else [uv[3], uv[2], uv[1], uv[0]], tint=tint)
for q in L.places:
    if q.get('c'): cb[q['c']].append(q)
    else: k = sec_of(q['x'], q['z']); q['sec'] = sections[k]['name']; sections[k]['b'][q['b']].append(q)
for g in G.props: (cp[g[8]] if g[8] else sections[sec_of(g[2], g[4])]['p'])[g[0]].append(g)
rp = [p for s in sections for p in polys(s['road'])]; rtree = STRtree(rp)                       # nothing but vehicles and manholes on the roadway
for s in sections:
    for k in list(s['p']):
        if k.endswith(('trees', 'street_lights', 'furniture', 'traffic_control', 'subway', 'yard')) and s['p'][k]: v = s['p'][k]; bad = set(rtree.query(shapely.points([g[2] for g in v], [g[4] for g in v]), predicate='within')[0].tolist()); s['p'][k] = [g for i, g in enumerate(v) if i not in bad or 'manhole' in g[1]]
log('surfaces done')
import write_city; write_city.write_all(OUT, sections, cm, cb, cp, sites, log)
