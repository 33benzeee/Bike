"""Places the grid runs around: parks, the national mall, campus, squares, stadium, station, port, airport, plus highways, rail, bridges and water.
Each one is its own component (its own file); see ground.comp."""
import math, random
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, substring
import layout as L, ground as G
from layout import I, Frame, polys, lines, smooth, A, BYTAG, D, supers
from ground import prop, site, surf, wallp, one, names, face, along, park, parking, scatter, walk, comp, CARS, TREES, Mesh, ribbon
R = random.Random(77); NET = {k: Mesh() for k in ('highways', 'water', 'rail')}
N_, S_, E_, W_ = (0, -1), (0, 1), (1, 0), (-1, 0)
def put(e, x, z, dx, dz, d='capital', y=.15):
    """building e with the middle of its front wall at (x, z), looking towards (dx, dz)"""
    return site(d, e, x, z, face(dx, dz), y)
def foot(e, x, z, dx, dz, m=3): return L.rectp(x, z, face(dx, dz), e['w'] + 2 * m, e['d'] + m, 0, m)
def bytag(*t, big=0): return sorted([e for q in t for e in BYTAG[q] if e['w'] >= big], key=lambda e: e['name'])
def row(d, tags, F, u0, u1, v, sgn, gap=8, rnd=R, group=None):
    """buildings side by side along local u at local v; sgn = +1 looks towards +v"""
    pool = tags if isinstance(tags[0], dict) else bytag(*tags); a, b = F.w(0, 0), F.w(0, sgn); dx, dz = b[0] - a[0], b[1] - a[1]; u = u0; out = []; last = None
    while pool:
        c = [e for e in pool if e['w'] <= u1 - u and (e['name'] != last or len(pool) == 1)]
        if not c: break
        e = rnd.choice(c); x, z = F.w(u + e['w'] / 2, v); site(d, e, x, z, face(dx, dz)); out.append(foot(e, x, z, dx, dz)); u += e['w'] + gap; last = e['name']
    return out
def lamps(line, step, group='street_lights', kind='st_lantern', off=0, y=.15):
    for s, x, z, tx, tz in walk(line, step, step / 2, 3): prop(group, kind, x - tz * off, z + tx * off, face(tz, -tx), y)
def trees_along(line, step, off=0, rx=TREES, s=(.9, 1.2), y=.15):
    for q, x, z, tx, tz in walk(line, step, step / 2, 2): prop('trees', one(rx, R), x - tz * off, z + tx * off, R.uniform(0, 6.28), y, R.uniform(*s))
def fence(line, e='st_iron_fence', y=.15, group='fences'):
    e = one(e)
    if not e: return
    n = max(1, round(line.length / e['w']))
    for i in range(n): p = line.interpolate((i + .5) / n, normalized=True); q = line.interpolate(min(1, (i + .51) / n), normalized=True); G.props.append((group, e['name'], p.x, y, p.y, along(q.x - p.x or 1e-6, q.y - p.y), 1., 0, G.CTX[0]))

# ================================================================ parks
def build_parks():
    S = supers; F = I
    with comp('parks/grand_park'):
        lakes = [[F.w(*p) for p in ((-170, -2090), (40, -2190), (200, -2080), (190, -1880), (30, -1800), (-160, -1880))], [F.w(*p) for p in ((-250, -1290), (-90, -1370), (40, -1260), (160, -1330), (240, -1190), (90, -1090), (-60, -1130), (-190, -1080))], [F.w(*p) for p in ((150, -850), (270, -880), (300, -770), (190, -720))]]
        mus = one('civ_museum_grand'); av = []
        if mus: x, z = F.w(380 - 14, -1640); d = F.w(1, 0); o = F.w(0, 0); dx, dz = d[0] - o[0], d[1] - o[1]; put(mus, x, z, dx, dz, 'grand_park'); av.append(foot(mus, x, z, dx, dz, 8)); surf('grand_park', 'park_plazas', 'pavers', av[0], .165)
        cz = [F.rect(-280 + i * 34, -1010, -280 + i * 34 + 28, -995) for i in range(3)]; tn = [F.rect(-285 + 42 * i, -2420, -249 + 42 * i, -2380) for i in range(4)] + [F.rect(-285 + 42 * i, -2370, -249 + 42 * i, -2330) for i in range(4)]; pg = F.rect(250, -1010, 330, -960); av += [c.buffer(3) for c in cz + tn] + [pg]
        for c in cz: prop('furniture', 'st_basketball_court', c.centroid.x, c.centroid.y, along(*np.subtract(F.w(1, 0), F.w(0, 0))))
        for c in tn: prop('furniture', 'st_tennis_court', c.centroid.x, c.centroid.y, along(*np.subtract(F.w(1, 0), F.w(0, 0))))
        surf('grand_park', 'park_plazas', 'pavers', unary_union([c.buffer(3) for c in cz + tn]), .15); surf('grand_park', 'park_plazas', 'sand', pg, .15)
        for k in range(4): x, z = F.w(262 + k * 18, -985 + (k % 2) * 8); prop('furniture', 'st_playground', x, z, R.uniform(0, 6.28))
        x0, z0 = F.w(40, -1420); park('grand_park', S['grand_park'], lakes, [(x0, z0, 34), (*F.w(-60, -2480), 22), (*F.w(40, -720), 26), (*F.w(-180, -1560), 20)], 17, True, 12, unary_union(av)); prop('monuments', 'civ_park_fountain', x0, z0)
        x, z = F.w(-180, -1560); prop('monuments', 'civ_bandstand|civ_park_gazebo', x, z); x, z = F.w(40, -720); prop('monuments', 'civ_equestrian_statue', x, z, face(*np.subtract(F.w(0, 1), F.w(0, 0)))); x, z = F.w(-60, -2480); prop('monuments', 'civ_column_statue', x, z)
        e = one('civ_triumphal_arch.*'); x, z = F.w(40, -668); e and put(e, x, z, *np.subtract(F.w(0, 1), F.w(0, 0)), 'grand_park')
        x, z = F.w(10, -1185); prop('monuments', 'brg_foot_iron', x, z, along(*np.subtract(F.w(0, 1), F.w(0, 0))))
        fence(LineString(S['grand_park']['poly'].buffer(-1.2).exterior), 'st_iron_fence')
    def simple(k, comp_, lakes=(), pl=(), dens=17, paths=6, mon=(), courts=None, portal=None):
        with comp(comp_):
            av = []
            if portal: x, z, dx, dz = portal; ry = face(dx, dz); av.append(L.rectp(x, z, ry, 34, 26, 0, 6)); prop('tunnels', 'inf_tunnel_portal_road', x, z, along(dx, dz), 0., way=0); L.RAMP = L.RAMP.union(L.rectp(x, z, ry, 17, 0, 0, 16)); surf(S[k]['d'], 'tunnel_road', 'asphalt', L.rectp(x, z, ry, 17, 0, 0, 6).intersection(S[k]['poly']), .02); surf(S[k]['d'], 'park_lawn', 'grass', av[-1].difference(L.rectp(x, z, ry, 34, 26)).difference(L.rectp(x, z, ry, 17, 0, 0, 6)).intersection(S[k]['poly']), .15)
            if courts:
                for i, (e, x, z) in enumerate(courts): a = one(e); av.append(box(x - a['w'] / 2 - 3, z - a['d'] / 2 - 3, x + a['w'] / 2 + 3, z + a['d'] / 2 + 3)) if a else None; prop('furniture', e, x, z)
                surf(S[k]['d'], 'park_plazas', 'pavers', unary_union(av), .15)
            for e, x, z, dx, dz in mon:
                q = one(e)
                if not q: continue
                if q.get('kind', 'building') == 'building': put(q, x, z, dx, dz, S[k]['d']); av.append(foot(q, x, z, dx, dz, 4)); surf(S[k]['d'], 'park_plazas', 'pavers', av[-1], .165)
                else: prop('monuments', q['name'], x, z, face(dx, dz))
            park(k, S[k], lakes, pl, dens, S[k]['poly'].area > 9e4, paths, unary_union(av))
    simple('kings_park', 'parks/kings_park', [[(2700, 1250), (2860, 1210), (2940, 1330), (2850, 1470), (2690, 1440)]], [(2540, 980, 26), (2800, 1050, 18)], 16, 9, [('civ_column_statue', 2540, 980, 0, 1), ('civ_bandstand|civ_park_gazebo', 2800, 1050, 0, 1)], [('st_tennis_court', 2960, 900), ('st_tennis_court', 3000, 900), ('st_basketball_court', 2960, 960), ('st_playground', 2620, 1500), ('st_playground', 2645, 1510)])
    c = S['union_square']['poly'].centroid; simple('union_square', 'parks/union_square', [], [(c.x, c.y, 24)], 13, 6, [('civ_equestrian_statue', c.x, c.y, 0, 1)])
    c = S['founders_square']['poly'].centroid; v = np.subtract(I.w(0, -1), I.w(0, 0)); x, z = I.w(-685, 2003); simple('founders_square', 'parks/founders_square', [], [(c.x, c.y, 27)], 13, 7, [('civ_park_fountain', c.x, c.y, 0, 1)])
    c = S['battery_park']['poly'].centroid; simple('battery_park', 'parks/battery_park', [], [(c.x, c.y, 30), (*I.w(-200, 4000), 16), (*I.w(260, 4000), 16)], 15, 9, [('civ_war_memorial_wall', c.x, c.y - 8, 0, 1)], portal=(*I.w(38, 3868), *np.subtract(I.w(0, -1), I.w(0, 0))))
    c = S['astor_park']['poly'].centroid; simple('astor_park', 'parks/astor_park', [[(2350, -3200), (2440, -3230), (2470, -3130), (2370, -3090)]], [(c.x + 60, c.y, 22)], 17, 8, [('civ_park_gazebo', c.x + 60, c.y, 0, 1)], [('st_basketball_court', 2660, -3300), ('st_basketball_court', 2660, -3280), ('st_tennis_court', 2560, -2980), ('st_tennis_court', 2600, -2985), ('st_playground', 2300, -2960)])
    simple('oak_common', 'parks/oak_common', [[(-3900, -3990), (-3800, -4020), (-3770, -3920), (-3880, -3880)]], [(-3660, -3920, 18)], 19, 6, [('civ_bandstand|civ_park_gazebo', -3660, -3920, 0, 1)], [('st_basketball_court', -3650, -4080), ('st_playground', -3700, -3800), ('st_tennis_court', -3600, -3800)])
    simple('eastfield_park', 'parks/eastfield_park', [[(4450, -3500), (4620, -3520), (4680, -3380), (4520, -3300), (4420, -3380)]], [(4600, -3180, 20)], 18, 8, [('civ_bandstand|civ_park_gazebo', 4600, -3180, 0, 1)], [('st_tennis_court', 4760, -3560), ('st_tennis_court', 4800, -3560), ('st_basketball_court', 4330, -3150), ('st_playground', 4360, -3560)])
    simple('capital_river', 'parks/capital_river', [[(-4720, 3640), (-4420, 3600), (-4260, 3720), (-4420, 3860), (-4700, 3840)]], [(-4000, 3560, 24), (-5150, 3650, 22)], 18, 14, [('civ_rotunda.*', -4490, 3895, 0, -1), ('civ_war_memorial_wall', -4000, 3560, 0, 1), ('civ_park_fountain', -5150, 3650, 0, 1)], [('st_tennis_court', -3500, 3600), ('st_tennis_court', -3460, 3600), ('st_basketball_court', -3500, 3660)], portal=(-4184, 3428, 0, -1))
    with comp('parks/lantern_island'):                                   # harbour statue
        p = L.liberty; st = one('civ_harbor_statue.*'); av = []
        if st: put(st, -2250, 4080 + st['d'] / 2, 0, 1, 'financial'); av.append(foot(st, -2250, 4080 + st['d'] / 2, 0, 1, 7))
        S['liberty'] = dict(poly=p.buffer(-11), d='financial', kind='isle'); av = unary_union(av); surf('financial', 'park_plazas', 'pavers', av, .16); park('liberty', S['liberty'], (), (), 15, False, 6, av); surf('financial', 'park_paths', 'pavers', p.difference(p.buffer(-11)), .15); lamps(LineString(p.buffer(-3).exterior), 34)

# ================================================================ the mall and the capital
def build_mall():
    z0 = 2455; P = supers['mall']['poly']
    with comp('government/national_mall'):
        cap = one('civ_capitol'); ob = one('civ_obelisk'); mem = one('civ_memorial_temple'); av = []
        if cap: put(cap, -3292, z0, -1, 0); av.append(foot(cap, -3292, z0, -1, 0, 14)); surf('capital', 'plazas', 'pavers', av[-1].union(box(-3400, z0 - 60, -3280, z0 + 60)).intersection(P), .17); av[-1] = av[-1].union(box(-3400, z0 - 60, -3280, z0 + 60))
        if ob: put(ob, -4250 + ob['d'] / 2, z0, 1, 0); q = Point(-4250, z0).buffer(52, 16); av.append(q); surf('capital', 'plazas', 'pavers', q, .17)
        if mem: put(mem, -4935, z0, 1, 0); q = foot(mem, -4935, z0, 1, 0, 12).union(box(-4935, z0 - 40, -4880, z0 + 40)); av.append(q); surf('capital', 'plazas', 'pavers', q.intersection(P), .17)
        pool = box(-4850, z0 - 22, -4330, z0 + 22); av.append(pool.buffer(6)); surf('capital', 'pools', 'water', pool, -.1); wallp('capital', 'pools', 'stone', pool, -.8, .3, True); rim = pool.buffer(1.2, join_style='mitre').difference(pool); surf('capital', 'plazas', 'smooth', rim, .3); wallp('capital', 'plazas', 'smooth', pool.buffer(1.2, join_style='mitre'), .15, .3); surf('capital', 'plazas', 'pavers', pool.buffer(6, join_style='mitre').difference(pool.buffer(1.2, join_style='mitre')).difference(unary_union([a for a in av[:-1]])), .17)
        AV = unary_union(av); path = unary_union([box(-4870, z0 + s * 52 - 5, -3400, z0 + s * 52 + 5) for s in (-1, 1)] + [box(x - 4, z0 - 92, x + 4, z0 + 92) for x in range(-4100, -3420, 170)]).intersection(P).difference(AV); surf('capital', 'park_paths', 'gravel', path, .17); surf('capital', 'park_lawn', 'grass', P.difference(AV).difference(path), .15)
        for s in (-1, 1):
            for off in (62, 74, 86): trees_along(LineString([(-4820, z0 + s * off), (-3420, z0 + s * off)]).difference(AV.buffer(5)) if 0 else LineString([(-4820, z0 + s * off), (-3420, z0 + s * off)]), 15, 0, TREES, (1., 1.3))
            lamps(LineString([(-4820, z0 + s * 46), (-3420, z0 + s * 46)]), 40); ln = LineString([(-4820, z0 + s * 58), (-3420, z0 + s * 58)])
            for q, x, z, tx, tz in walk(ln, 24, 9): prop('furniture', 'st_park_bench', x, z, face(0, -s))
        for k in range(24): a = k / 24 * 2 * math.pi; prop('monuments', 'civ_flagpole', -4250 + 40 * math.cos(a), z0 + 40 * math.sin(a), 0)
        prop('monuments', 'civ_equestrian_statue', -3440, z0, face(-1, 0))
    ms = sorted([e for e in bytag('museum', 'library') if e['w'] > 34], key=lambda e: -e['w']); used = {}
    for sg in (-1, 1):                                                                       # museums line both sides of the mall
        bl = [b['poly'] for b in L.blocks if b['d'] == 'capital' and 105 < (b['poly'].centroid.y - z0) * sg < 225 and -5050 < b['poly'].centroid.x < -3200 and b['poly'].area > 7000]; bl.sort(key=lambda p: p.centroid.x)
        for i, p in enumerate(bl):
            w_, d_ = p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]; c = [e for e in ms if e['w'] < w_ - 4 and e['d'] < d_ - 4]
            if c and i % 4 != 3: e = min(c, key=lambda e: (used.get(e['name'], 0), -e['w'])); used[e['name']] = used.get(e['name'], 0) + 1; q = p.representative_point(); L.LANDMARKS.append((q.x, q.y, e['name'], (0, -sg), 'grass'))
    for x, z, rx, f in ((-4250 + 14, 1950, 'civ_executive_mansion.*', S_), (-3700, 1830, 'civ_courthouse', S_), (-4040, 1480, 'civ_federal_brutalist', S_), (-3360, 2110, 'civ_library_main', S_), (-4900, 1950, 'civ_embassy_a', S_)):
        e = one(rx); e and L.LANDMARKS.append((x, z, e['name'], f, 'grass'))

def build_landmarks():
    def lm(x, z, rx, f, yard='pavers'):
        e = one(rx); e and L.LANDMARKS.append((x, z, e['name'], f, yard))
    f = lambda a, b: tuple(np.subtract(I.w(a, b), I.w(0, 0))); LM = lambda u, v, rx, d=(1, 0), y='pavers': lm(*I.w(u, v), rx, f(*d), y)
    LM(270, 2790, 'civ_city_hall_a', (0, 1)); LM(-200, 2790, 'civ_municipal_tower', (0, 1)); LM(275, -200, 'civ_cathedral.*', (-1, 0)); LM(-440, -2240, 'civ_museum_modern'); LM(500, -1760, 'civ_museum_spiral', (-1, 0)); LM(930, 680, 'civ_hospital.*', (-1, 0)); LM(930, -2000, 'civ_hospital.*', (-1, 0)); LM(-440, -3400, 'civ_univ.*'); LM(100, 3700, 'civ_customs_house', (0, 1))
    lm(1560, 820, 'civ_courthouse', (0, 1)); lm(1720, 1000, 'civ_library_branch_a', (0, 1)); lm(-3000, 180, 'civ_city_hall_b', (0, 1)); lm(-3000, -30, 'civ_federal_block_a', (0, 1)); lm(-3284, 447, 'civ_post_office', (0, 1)); lm(-2440, -400, 'civ_museum_castle', (1, 0), 'grass')

# ================================================================ campus, station, stadium, arena, shopping, power
SITES = [I.w(700, -480), I.w(275, 520), (-3700, -650), (-3010, 640), I.w(-150, 3150), I.w(1780, -700), I.w(-680, 1400), (1500, 1050)]
def build_construction():
    for x, z in SITES:
        c = [b for b in L.blocks if b['poly'].contains(Point(x, z)) and not b.get('corr')]
        if c: p = c[0]['poly'].representative_point(); L.LANDMARKS.append((p.x, p.y, 'inf_concrete_frame', (0, 1), 'dirt'))
def dress_site(b, r):
    """hoarding, crane and machines around an unfinished frame"""
    P = b['poly']; f = [q for q in L.places if q['b'] == b['i']]
    if not f: return
    q = f[0]; c, s = math.cos(q['ry']), math.sin(q['ry']); at = lambda lx, lz: (q['x'] + lx * c + lz * s, q['z'] - lx * s + lz * c); G.prop('construction', 'inf_tower_crane', *at(21, -12), r.uniform(0, 6.28)); fence(LineString(P.buffer(-.8, join_style='mitre').exterior), 'inf_hoarding_3', .15, 'construction'); o = Polygon([at(-17, 2), at(26, 2), at(26, -32), at(-17, -32)]); free = P.buffer(-6).difference(o)
    for k, (x, z) in enumerate(scatter(free, 13, r)): G.prop('construction', r.choice(['inf_excavator', 'inf_site_trailer', 'ind_pallets', 'ind_pallets', 'ind_skip', 'inf_portable_toilet', 'os_generator_portable', 'truck_box']), x, z, r.uniform(0, 6.28)) if k < 14 else None
def build_civic_sites():
    P = supers['campus']['poly']; F = Frame(-5180, -1670, 0)
    with comp('landmarks/university_campus'):
        uni = bytag('university', big=20); av = []
        if uni:
            dome = [e for e in uni if any(k in e['name'] for k in ('library', 'dome', 'rotunda'))] or uni; rest = [e for e in uni if e not in dome] or uni; tower = [e for e in uni if e['h'] > 40]; halls = [e for e in rest if e['w'] > 28] or rest
            av += [foot(dome[0], *F.w(0, -250), 0, 1)]; site('university_heights', dome[0], *F.w(0, -250), face(0, 1))
            for u, dx in ((-118, 1), (118, -1)):                                          # halls along the long green
                v = -200
                for k in range(9):
                    e = halls[k % len(halls)] if dx > 0 else halls[(k + 2) % len(halls)]
                    if v + e['w'] > 300: break
                    x, z = F.w(u, v + e['w'] / 2); site('university_heights', e, x, z, face(dx, 0)); av.append(foot(e, x, z, dx, 0)); v += e['w'] + 14
            fr = Frame(-5180, -1670, 0); av += row('university_heights', halls, fr, -300, -180, -270, 1, 12); av += row('university_heights', halls, fr, 190, 305, -270, 1, 12); av += row('university_heights', halls, fr, -300, 300, 322, -1, 14) if 0 else []
            if tower: x, z = F.w(0, 150); site('university_heights', tower[0], x, z, face(0, -1)); av.append(foot(tower[0], x, z, 0, -1, 6))
        av = unary_union(av); surf('university_heights', 'plazas', 'pavers', av.intersection(P), .165); park('campus', dict(poly=P, d='university_heights'), (), [(-5180, -1870, 26), (-5180, -1560, 22)], 19, False, 14, av); prop('monuments', 'civ_column_statue', -5180, -1870, face(0, 1))
    P = supers['station']['poly']; f = np.subtract(I.w(0, -1), I.w(0, 0)); e = one('hub_grand_station')
    with comp('infrastructure/grand_station'):
        av = Polygon()
        if e: x, z = I.w(275, 385 - 8 - e['d']); put(e, x, z, *f, 'midtown'); av = foot(e, x, z, *f, 1)
        surf('midtown', 'plazas', 'pavers', P, .15)
        for u in range(180, 375, 13): x, z = I.w(u, 262); prop('trees', one(TREES, R), x, z, 0, s=.8); x, z = I.w(u + 6, 266); prop('furniture', 'st_park_bench', x, z, face(*f))
        x, z = I.w(200, 272); prop('subway', 'inf_subway_entrance', x, z, along(*np.subtract(I.w(1, 0), I.w(0, 0)))); x, z = I.w(350, 272); prop('subway', 'inf_subway_entrance', x, z, along(*np.subtract(I.w(1, 0), I.w(0, 0))))
    with comp('landmarks/ballpark'):
        P = supers['stadium']['poly']; e = one('com_stadium'); F = Frame(3420, 740, 0); surf('eastfield_center', 'parking', 'asphalt', P, .15); r = random.Random(5)
        if e: x, z = 3620 - 90, 750 + 6; cx = 3420 + 6 + e['w'] / 2; site('eastfield_center', e, cx, 1122 - e['d'], face(0, -1)); surf('eastfield_center', 'plazas', 'pavers', foot(e, cx, 1122 - e['d'], 0, -1, 12).intersection(P), .17); parking('eastfield_center', F, 8, 6, 392, 376 - e['d'] - 14, r, .55); parking('eastfield_center', F, e['w'] + 24, 390 - e['d'] - 6, 392, 384, r, .4)
        else: parking('eastfield_center', F, 8, 6, 392, 384, r, .4)
        for u in range(30, 390, 45):
            for v in range(24, 190 if e else 380, 52): prop('street_lights', 'st_lamp_twin', 3420 + u, 740 + v, 0)
    with comp('landmarks/arena'):
        P = supers['arena']['poly']; e = one('com_arena'); surf('westworks', 'plazas', 'pavers', P, .15)
        if e: site('westworks', e, -4690, 330 + (180 - e['d']) / 2, face(0, -1))
        trees_along(LineString(P.buffer(-5, join_style='mitre').exterior), 12, 0, s=(.7, .9)); lamps(LineString(P.buffer(-9, join_style='mitre').exterior), 30)
    with comp('commercial/eastfield_mall'):
        P = supers['shopping']['poly']; F = Frame(3480, 1230, 0); surf('eastfield_center', 'parking', 'asphalt', P, .15); r = random.Random(9); m = bytag('mall') or []; b = bytag('bigbox', 'supermarket') or []; u = 20; used = 0
        seq = (m[:1] + b[:2] + m[1:2] + b[2:3] + b[:1])
        for e in seq:
            if u + e['w'] > 690: break
            site('eastfield_center', e, 3480 + u + e['w'] / 2, 1230 + 404 - e['d'], face(0, -1)); surf('eastfield_center', 'plazas', 'sidewalk', box(3480 + u - 2, 1230 + 404 - e['d'] - 7, 3480 + u + e['w'] + 2, 1230 + 404 - e['d'] + 1), .18); used = max(used, e['d']); u += e['w'] + 12
        parking('eastfield_center', F, 8, 40, 690, 404 - max(used, 60) - 20, r, .5); row('eastfield_center', ('restaurant', 'gas_station'), F, 30, 680, 34 + 0, -1, 40, r)
        for u in range(40, 690, 56):
            for v in range(58, 320, 70): prop('street_lights', 'st_lamp_twin', 3480 + u, 1230 + v, 0)
        trees_along(LineString(P.buffer(-3, join_style='mitre').exterior), 13, 0, s=(.6, .85))
    with comp('infrastructure/power_station'):
        P = supers['power']['poly']; surf('longpoint', 'lots', 'concrete', P, .15); pw = bytag('powerplant'); f = np.subtract(I.w(1, 0), I.w(0, 0)); v = -1490
        for e in pw:
            if v + e['w'] > -1185: break
            x, z = I.w(1930 - 10, v + e['w'] / 2 + 6); site('longpoint', e, x, z, face(*f)); v += e['w'] + 18
        for k in range(11): x, z = I.w(1782, -1478 + k * 27); prop('industrial', 'ind_piperack' if k % 4 else 'ind_pallets', x, z, face(*f)); x, z = I.w(1742, -1480 + k * 27); prop('trees' if k % 2 else 'industrial', 'tree_street_oak_a' if k % 2 else 'ind_skip', x, z, k * 1.3)
        for k, rx in enumerate(('ind_gasholder', 'ind_tankfarm', 'ind_tank', 'ind_substation', 'ind_silos')):
            e = one(rx)
            if e: x, z = I.w(1660 + 45, -1475 + k * 52); prop('industrial', e['name'], x, z, face(*f))
        fence(LineString(P.buffer(-1.5, join_style='mitre').exterior), 'st_chain_fence')

# ================================================================ container port
def build_port():
    P = supers['port']['poly']; Q = L.QUAY; r = random.Random(3); f = np.subtract(Q.w(0, 1), Q.w(0, 0)); X = np.subtract(Q.w(1, 0), Q.w(0, 0))
    with comp('industrial/port_meridian'):
        surf('red_harbor', 'port_apron', 'concrete', P.difference(L.RAILS), .15); surf('red_harbor', 'port_apron', 'gravel', P.intersection(L.RAILS), .15); av = []
        crane = one('hub_sts_crane'); rtg = one('hub_yard_crane')
        for u in (-330, -190, -50, 90, 230, 350): x, z = Q.w(u, 162); crane and prop('cranes', crane['name'], x, z, face(*f))
        for v in (184.5, 160): x0, z0 = Q.w(0, v); a, b = Q.w(-430, v), Q.w(430, v); surf('red_harbor', 'crane_rails', 'metal', LineString([a, b]).buffer(.12, cap_style='flat'), .2)
        big = names('hub_container_(block|stack6)'); sm = names('hub_container|os_container_20ft_.*')
        for i, v in enumerate(range(-140, 110, 34)):
            for u in np.arange(-420, 421, 15.5):
                x, z = Q.w(float(u), float(v)); 
                if not P.buffer(-8).contains(Point(x, z)) or r.random() < .12 or abs(u + 100) < 9 or abs(u - 160) < 9: continue
                e = A[r.choice(big or sm)] if big or sm else None; e and prop('containers', e['name'], x, z, along(*X) + (math.pi if r.random() < .5 else 0))
            if rtg and i % 2 == 0: x, z = Q.w(r.uniform(-300, 300), float(v)); prop('cranes', rtg['name'], x, z, face(*f))
        ship = one('hub_ship_container'); x, z = Q.w(-150, 190 + 4 + (ship['d'] / 2 if ship else 16)); ship and prop('ships', ship['name'], x, z, face(*f), -2.5)
        bulk = one('hub_ship_bulk'); x, z = Q.w(250, 190 + 4 + (bulk['d'] / 2 if bulk else 16)); bulk and prop('ships', bulk['name'], x, z, face(*f), -2.5)
        for u in (420,): tug = one('hub_tugboat'); x, z = Q.w(u + 60, 140); tug and prop('ships', 'hub_tugboat|os_tug_x', x, z, face(1, 0), -2.5)
        wh = [e for e in bytag('warehouse') if e['w'] > 40]                                       # sheds along the land side
        c = [p for p in polys(P.difference(Q.rect(-440, -160, 440, 190).buffer(14)).difference(L.RAILS.buffer(6)))]
        for p in c:
            for u in range(-700, 1100, 96):
                for v in range(-700, -160, 84):
                    if not wh: break
                    e = r.choice(wh); x, z = Q.w(u, v); g = foot(e, x, z, *f, 5)
                    if p.buffer(-4).contains(g) and not any(g.intersects(o) for o in av): site('red_harbor', e, x, z, face(*f)); av.append(g)
        free = P.difference(unary_union(av + [Q.rect(-440, -160, 440, 190), L.RAILS.buffer(5)])).buffer(-12)
        for x, z in scatter(free, 26, r):
            u = r.random(); n = big if u < .35 else sm if u < .6 else names('ind_(pallets|skip)') if u < .72 else names('truck_.*') if u < .9 else []
            if n: prop('containers' if u < .6 else 'vehicles' if u >= .72 else 'industrial', r.choice(n), x, z, along(*X) + r.choice([0, math.pi / 2, math.pi]))
        for x, z in scatter(P.buffer(-10).difference(unary_union(av).buffer(4) if av else Polygon()), 95, r): prop('street_lights', 'inf_light_highmast', x, z)
        fence(lines(P.buffer(-2).exterior.difference(L.water.buffer(14)))[0] if lines(P.buffer(-2).exterior.difference(L.water.buffer(14))) else LineString([(0, 0), (4, 0)]), 'st_chain_fence')
        wallp('red_harbor', 'fenders', 'wood', Q.rect(-440, -160, 440, 190).buffer(.35, join_style='mitre').intersection(Q.rect(-441, 150, 441, 191)), -3.4, -.6)

# ================================================================ airport
def build_airport():
    P = supers['airport']['poly']; F = Frame(4080, 3250, -6.4); r = random.Random(11); south = np.subtract(F.w(0, 1), F.w(0, 0)); north = -south; X = np.subtract(F.w(1, 0), F.w(0, 0)); d = 'airport'; av = []
    with comp('infrastructure/meridian_airport'):
        def clip(p): return p.intersection(P.buffer(-6))
        pave = []; rw = []
        for v, u0, u1 in ((330, -960, 1040), (690, -600, 1040)):
            rr = F.rect(u0, v - 25, u1, v + 25); rw.append((v, u0, u1)); pave.append(rr.buffer(8, join_style='mitre')); surf(d, 'runways', 'asphalt', rr, .19); surf(d, 'runway_shoulders', 'tar', pave[-1].difference(rr), .17)
            q = lambda a, b, c, e: surf(d, 'runway_markings', 'paint', F.rect(a, b, c, e), .21)
            for u in np.arange(u0 + 120, u1 - 120, 50): q(u, v - .45, u + 30, v + .45)
            for s in (-1, 1): q(u0 + 4, v + s * 23.6 - .45, u1 - 4, v + s * 23.6 + .45)
            for e_, sg in ((u0, 1), (u1, -1)):
                for k in range(12): o = -21 + k * 3.8; a, b = sorted((e_ + sg * 8, e_ + sg * 38)); q(a, v + o - .9, b, v + o + .9)
                for s in (-1, 1): a, b = sorted((e_ + sg * 300, e_ + sg * 345)); q(a, v + s * 10 - 3, b, v + s * 10 + 3)
        tw = [F.rect(-960, 175, 1040, 198)] + [F.rect(u - 12, 190, u + 12, 320) for u in (-945, -480, 0, 480, 1025)] + [F.rect(u - 12, 340, u + 12, 680) for u in (-585, 100, 1025)] + [F.rect(u - 12, 90, u + 12, 190) for u in (-560, -80, 520, 860)]; term = one('hub_airport_terminal'); apron = unary_union([F.rect(-420, -262 + term['d'], 620, 100), F.rect(-420, -190, 620, 100), F.rect(-760, -190, -420, -60), F.rect(620, -190, 900, 20)]); pave += tw + [apron]
        surf(d, 'taxiways', 'asphalt', clip(unary_union(tw).difference(apron)), .175); surf(d, 'apron', 'concrete', clip(apron), .175)
        for u, v0, v1 in [(u, 190, 320) for u in (-945, -480, 0, 480, 1025)]: surf(d, 'taxi_lines', 'paint_yellow', F.rect(u - .2, v0, u + .2, v1), .195)
        surf(d, 'taxi_lines', 'paint_yellow', F.rect(-960, 186, 1040, 186.4), .195)
        for v, u0, u1 in rw:
            for u in np.arange(u0, u1 + 1, 60):
                for s in (-1, 1): x, z = F.w(u, v + s * 26.5); prop('airfield', 'os_bollard_cast_iron', x, z, 0, s=.5)
        v0 = -260
        if term: x, z = F.w(60, v0); put(term, x, z, *north, d); av.append(foot(term, x, z, *north, 1)); vb = v0 + term['d']
        else: vb = -200
        pier = one('hub_airport_concourse'); planes = names('hub_airliner_narrow'); wide = names('hub_airliner_wide'); jets = names('hub_private_jet')
        if pier:
            lng = max(pier['w'], pier['d']); xl = pier['w'] >= pier['d']
            for u in (-10, 130) if 0 else (-60, 180):
                if xl: x, z = F.w(u - pier['d'] / 2, vb + lng / 2 + .5); ry = face(*(-X))                          # long side along the pier axis
                else: x, z = F.w(u, vb + lng + .5); ry = face(*south)
                site(d, pier, x, z, ry); av.append(F.rect(u - 20, vb, u + 20, vb + lng))
                for k in range(3):
                    for s in (-1, 1):
                        if planes and r.random() < .85: e = A[r.choice(planes)]; x, z = F.w(u + s * (24 + e['w'] / 2), vb + 30 + k * 45); prop('aircraft', e['name'], x, z, along(*(X * -s)), .18)
        for u in (-370, -296, -222, 330, 404, 478, 552):                                      # remote stands for the wide-body jets
            if wide and r.random() < .9: e = A[r.choice(wide)]; x, z = F.w(u, 48 - e['w'] / 2 + 20); prop('aircraft', e['name'], x, z, along(*(-south)), .18)
        for u, v in [(u, 100 - 60) for u in (-400,)]: pass
        for u in (-407, -333, -259, -185, 293, 367, 441, 515, 589): surf(d, 'taxi_lines', 'paint_yellow', F.rect(u - .2, -20, u + .2, 78), .195)
        sv = names('truck_(box|tanker|delivery).*|bus_coach|car_van.*')
        for k in range(46): u, v = r.uniform(-400, 600), r.uniform(-165, 90); x, z = F.w(u, v); q = Point(x, z).buffer(9); (sv and not any(a.intersects(q) for a in av) and not any(math.hypot(g[2] - x, g[4] - z) < 34 for g in G.props if g[0] == 'aircraft')) and prop('service_vehicles', r.choice(sv), x, z, r.choice([0, 1.57, 3.14, 4.71]) - .11, .18)
        hang = one('hub_hangar'); 
        if hang:
            for u in (-700, -600, -500, -400): x, z = F.w(u - 10, -205); u + hang['w'] / 2 < -330 and (put(hang, x, z, *south, d), av.append(foot(hang, x, z, *south, 2)))
        tow = one('hub_control_tower'); x, z = F.w(330, -215); tow and put(tow, x, z, *south, d); fire = one('hub_airport_fire_station'); x, z = F.w(640, -205); fire and put(fire, x, z, *south, d); heli = one('hub_heliport'); x, z = F.w(760, -205); heli and (put(heli, x, z, *south, d) if heli.get('kind') == 'building' else prop('airfield', heli['name'], x, z, face(*south)))
        for k in range(6): x, z = F.w(820 + (k % 3) * 24, -150 + (k // 3) * 30); prop('airfield', 'hub_fuel_tanks', x, z)
        for k, u in enumerate((420, 460, 500, 540, 580)):
            if jets: x, z = F.w(u + 200, -90); prop('aircraft', r.choice(jets), x, z, along(*south), .18)
        for k in range(14): x, z = F.w(r.uniform(-200, 330), r.uniform(-150, 60)); q = Point(x, z); (not any(a.buffer(3).contains(q) for a in av)) and prop('airfield', 'hub_baggage_tug', x, z, r.uniform(0, 6.28), .18)
        for u in range(-720, 900, 110): x, z = F.w(u, -176); prop('street_lights', 'inf_light_highmast', x, z)
        fr = F.rect(-300, v0 - 26, 420, v0 - 8); road = F.rect(-960, v0 - 34, 1100, v0 - 16); 
        surf(d, 'plazas', 'sidewalk', F.rect(-90, v0 - 9, 210, v0), .17); surf(d, 'parking', 'asphalt', clip(road), .17); lots = []
        for a, b in ((-380, -90), (-80, 120), (130, 420), (430, 720)):
            g = F.rect(a, v0 - 130, b, v0 - 40)
            if P.buffer(-8).contains(g): parking(d, F, a, v0 - 130, b, v0 - 40, r, .6); lots.append(g)
        gar = bytag('parking_garage'); x, z = F.w(520, v0 - 60); pv = unary_union(pave + av + lots + [road]); surf(d, 'airfield_grass', 'grass', P.difference(pv), .15); surf(d, 'plazas', 'concrete', P.intersection(unary_union(av)).difference(apron), .16)
        fence(LineString(P.buffer(-2).exterior), 'st_chain_fence')
        gl = P.difference(pv.buffer(10)).intersection(F.rect(-1200, -700, 1200, v0 - 30)); [prop('trees', one(TREES, r), x, z, r.uniform(0, 6.28), s=r.uniform(.8, 1.1)) for x, z in scatter(gl.buffer(-4), 21, r)]

# ================================================================ highways, rail, bridges, water
EL = Polygon(); TRACK_Y = 7.02; NETP = []; DECKS = []
def netp(group, e, x, y, z, ry, sx=1., way=0, pitch=0.):
    if isinstance(e, str): e = one(e)
    if e: NETP.append((group, e['name'], round(x, 2), y, round(z, 2), ry, sx, way, pitch))
def flow(line, offs, yf, r, s0, s1, mean, tr=.2, both=True):
    """traffic in the lanes at `offs` metres right of the line; lanes left of it drive the other way"""
    cr, bu, tk = [A[n] for n in names(CARS)], [A[n] for n in names('bus_.*')], [A[n] for n in names('truck_.*')]
    for off in offs:
        s = s0 + r.expovariate(1 / mean) * .8 + 4; sg = 1 if off > 0 or not both else -1
        while s < s1: x, z, tx, tz = next(walk(line, 1e9, s))[1:]; u = r.random(); e = r.choice(tk) if u < (tr if abs(off) > 5 else .06) else r.choice(bu) if u > .97 else r.choice(cr); g = e['d'] / 2; netp('traffic', e, x - tz * off, (yf(s - g) + yf(s + g)) / 2 + .01, z + tx * off, face(tx * sg, tz * sg), 1., r.randrange(len(e['ways'])), -sg * math.atan2(yf(s + g) - yf(s - g), 2 * g)); s += e['d'] + 14 + r.expovariate(1 / mean)
def modules(group, e, line, y=0., pick=None):
    """linear pieces end to end along a curve, slightly stretched to fit"""
    if isinstance(e, str): e = one(e)
    if not e or line.length < 1: return
    n = max(1, round(line.length / e['w'])); st = line.length / n
    for i in range(n):
        a, b = line.interpolate(i * st), line.interpolate((i + 1) * st); ln = math.hypot(b.x - a.x, b.y - a.y); netp(group, (pick(i) if pick else e), (a.x + b.x) / 2, y, (a.y + b.y) / 2, along(b.x - a.x, b.y - a.y), ln / e['w'] * 1.004)
def build_net():
    global EL
    # ---- highways
    H = NET['highways']; Y = '#e0a92e'; rw = unary_union([r.line.buffer(r.w / 2 - r.sw + .4) for r in L.roads]); base = unary_union([L.land, L.canal.buffer(40)])
    for hi, h in enumerate(L.highways):
        l = h['line']; end = h['name'].startswith('Eastern'); T = l.length; yf = (lambda s: 8. if s < T - 172 else 8 * (1 - (lambda t: t * t * (3 - 2 * t))((s - T + 172) / 172))) if end else (lambda s: 8.)
        gaps = [(s0 - 92, s0 + 4, 1) if dr > 0 else (s0 - 4, s0 + 92, -1) for s0, dr in h.get('merges', [])]
        ribbon(H, l, 24, yf, f'{"eastern" if end else "western"}_expressway', [(-.35, 'paint', Y), (.35, 'paint', Y), (-11.3, 'paint', None), (11.3, 'paint', None)] + [(o, 'dash', None) for o in (-7.8, -4.2, 4.2, 7.8)], 10, gaps=gaps)
        for s, x, z, tx, tz in walk(l, 30, 12, 60): netp('highway_piers', 'inf_viaduct_pier_24', x, 0, z, along(tx, tz)) if not rw.contains(Point(x, z)) and base.contains(Point(x, z)) and yf(s) > 7.9 else None
        for s, x, z, tx, tz in walk(l, 52, 20, 180): netp('highway_lights', 'inf_light_mast', x, 8., z, along(tx, tz))
        for s, x, z, tx, tz in walk(l, 900, 420, 300): netp('highway_signs', 'inf_gantry_sign', x, 8., z, along(tx, tz))
        flow(l, (2.4, 6., 9.6, -2.4, -6., -9.6), yf, random.Random(hi + 40), 60, T - 12, 75)
        for s, x, z, tx, tz in walk(l, 640, 300, 300): x, z = x + tz * 15.2, z - tx * 15.2; netp('billboards', 'inf_billboard', x, .15, z, face(-tx, -tz)) if not rw.contains(Point(x, z).buffer(1.5)) and L.land.contains(Point(x, z)) else None
        jb = one('inf_jersey_barrier')
        if jb: modules('median_barriers', jb, substring(l, 0, T - 175 if end else T), 8.)
        for a in L.AUX: 
            if a.distance(l) < 20: ribbon(H, a, 10.5, lambda s: 8., 'exit_lanes', [(4.4, 'paint', None)], 10, gaps=[(0, 1e9, 1), (0, 1e9, -1)])
    sm = lambda t: t * t * (3 - 2 * t)
    for i, (a, b, w) in enumerate(L.ramps):
        ln = LineString([a, b]); T = ln.length; P = ribbon(H, ln, w, lambda s, T=T: 8 * (1 - sm(s / T)), 'bridge_ramps' if w > 12 else 'slip_ramps', [(-.2, 'paint', Y), (.2, 'paint', Y), (-3.8, 'dash', None), (3.8, 'dash', None), (-7.3, 'paint', None), (7.3, 'paint', None)] if w > 12 else [(-3.9, 'paint', None), (3.9, 'paint', None)], 7)
        for p, q in zip(P[:-1], P[1:]) if w > 12 else ():                                           # raised walkways carry on from the bridge deck
            f = lambda c, o, y: (c[0] + c[2] * o, c[4] + y, c[1] + c[3] * o)
            for o in (1, -1): i_, o_ = o * 7.75, o * 11.6; H.quad('bridge_ramps_walkway', 'sidewalk', *([f(p, o_, .2), f(q, o_, .2), f(q, i_, .2), f(p, i_, .2)] if o > 0 else [f(p, i_, .2), f(q, i_, .2), f(q, o_, .2), f(p, o_, .2)])); H.quad('bridge_ramps_walkway', 'concrete', *([f(p, i_, 0), f(p, i_, .2), f(q, i_, .2), f(q, i_, 0)] if o > 0 else [f(q, i_, 0), f(q, i_, .2), f(p, i_, .2), f(p, i_, 0)]))
    rt = random.Random(91)                                                                           # cars and trucks on the big bridges, their ramps and the slip roads
    for n, Lb, u, v in L.BR:
        ra = [r for r in L.ramps if r[2] > 12 and abs(I.l(*r[0])[1] - v) < 1]; ra.sort(key=lambda r: I.l(*r[0])[0]); a, b = ra[0][1], ra[1][1]; l0, l1 = (math.dist(r[0], r[1]) for r in ra); ln = LineString([a, b]); T = ln.length
        yf = lambda s: 8 * (1 - sm(min(1, max(0, 1 - s / l0)))) if s < l0 else 8 * (1 - sm(min(1, max(0, (s - T + l1) / l1)))) if s > T - l1 else 8 + 8 * (1 + math.cos(2 * math.pi * (s - l0 - Lb / 2) / Lb))
        flow(ln, (1.95, 5.6, -1.95, -5.6), yf, rt, 8, T - 10, 38)
    for (a, b, w), (h, s0, dr) in zip([r for r in L.ramps if r[2] < 12], [(h, *m) for h in L.highways for m in h.get('merges', [])]):
        ln = LineString([a, b] if dr > 0 else [b, a]); T = ln.length; flow(ln, (.01,), lambda s, T=T, dr=dr: 8 * (1 - sm(min(1, max(0, s / T if dr > 0 else 1 - s / T)))), rt, 6, T - 6, 60, both=False)
    # ---- rail
    for nm, l in (('east_line', L.rail), ('west_line', L.rail2)): modules('tracks', 'inf_rail_track_30', l, .0)
    loco, coach, box_, tank = one('hub_locomotive'), one('hub_rail_coach'), names('hub_boxcar'), names('hub_tank_car'); r = random.Random(21)
    def train(l, s, cars, off, y=.655):
        for e in cars:
            if not e: continue
            s += e['w'] / 2 + .5; a, b = l.interpolate(s - 3), l.interpolate(s + 3); p = l.interpolate(s); t = np.array([b.x - a.x, b.y - a.y]); t /= np.hypot(*t) or 1; netp('trains', e, p.x - t[1] * off, y, p.y + t[0] * off, along(*t), 1., r.randrange(len(e['ways']))); s += e['w'] / 2 + .5
    if loco and coach: train(L.rail, 1500, [loco] + [coach] * 5, 2.1); train(L.rail2, 1700, [loco] + [coach] * 5, 2.1); train(L.rail, 3900, [coach] * 4 + [loco], -2.1)
    if loco and box_: train(L.rail2, 3600, [loco] + [A[r.choice(box_ + tank)] for _ in range(14)], -2.1); train(L.rail, 200, [loco] + [A[r.choice(box_ + tank)] for _ in range(16)], -2.1)
    e = one('inf_catenary_mast')
    if e: [netp('catenary', e, x, 0., z, along(tx, tz)) for l in (L.rail, L.rail2) for s, x, z, tx, tz in walk(l, 30, 15, 14) if not any(r.line.distance(Point(x, z)) < r.w / 2 - r.sw + 6 for r in L.roads)]
    for l in (L.rail, L.rail2): NET['rail'].flat('ballast', 'gravel', l.buffer(6.5, cap_style='flat').intersection(L.land), .06)
    gate = one('inf_rail_crossing_gate'); seen = []                                               # level crossings: the road rises to the rails and falls again
    for rd in L.roads:
        for rl in (L.rail, L.rail2):
            x_ = rd.line.intersection(rl)
            for p in [x_] if x_.geom_type == 'Point' else list(getattr(x_, 'geoms', [])):
                if p.geom_type != 'Point' or any(math.dist(q, (p.x, p.y)) < 14 for q in seen): continue
                m, k = rd.line.project(p), rl.project(p); a, b = rd.line.interpolate(max(0, m - 2)), rd.line.interpolate(min(rd.line.length, m + 2)); c, e = rl.interpolate(k - 2), rl.interpolate(k + 2); t = np.array([b.x - a.x, b.y - a.y]); t /= np.hypot(*t); q = np.array([e.x - c.x, e.y - c.y]); q /= np.hypot(*q); sn = max(.45, abs(t[0] * q[1] - t[1] * q[0])); h_ = rd.w / 2 - rd.sw; seen.append((p.x, p.y))
                F = 5.2 / sn + h_ * math.sqrt(1 - min(1, sn * sn)) / sn; E = F + 11; yf = lambda s, F=F, E=E: .645 * (1 - sm(max(0, abs(s - E) - F) / 11)); at_ = lambda d, o=0.: (p.x + t[0] * d - t[1] * o, p.y + t[1] * d + t[0] * o)
                ribbon(NET['rail'], LineString([at_(-E), at_(E)]), 2 * h_, yf, 'level_crossings', [(0, 'paint', Y)] + [(o, 'paint', None) for o in (-h_ + .25, h_ - .25)], 2.6, 0)
                for o in (-1, 1): W_2 = 10.6 / sn; ribbon(NET['rail'], LineString([at_(-W_2, o * (h_ + rd.sw / 2 + .01)), at_(W_2, o * (h_ + rd.sw / 2 + .01))]), rd.sw, lambda s, W_2=W_2, F=F: .645 - .49 * sm(min(1, max(0, (abs(s - W_2) - F) / max(1.5, W_2 - F)))), 'level_crossings', (), 2.6, 0)
                for sg in (1, -1): f = t * sg; ri = np.array([f[1], -f[0]]); g = np.array([p.x, p.y]) + f * (F + 2.2) + ri * (h_ + .7); netp('crossing_gates', gate, g[0], .5, g[1], face(*(-ri)))
    p, q = L.rail2.interpolate(L.rail2.length), L.rail2.interpolate(L.rail2.length - 5); netp('tunnels', 'inf_tunnel_portal_rail', p.x, 0., p.y, along(q.x - p.x, q.y - p.y))
    # ---- elevated subway
    EA = LineString(smooth([L.eb(-2080), (2700, -1750), (3110, -1876)], 0)); loop = LineString([(-3073, -834), (-2650, -834), (-2650, -102), (-3073, -102), (-3073, -834)]); seg = one('inf_el_segment'); sta = one('inf_el_station'); car = one('hub_subway_car')
    segs = [LineString([a, b]) for l in (EA, loop) for a, b in zip(l.coords[:-1], l.coords[1:])]; EL = unary_union(segs)      # EA first
    if seg and seg != sta:
        for ln in segs:
            T = ln.length; stops = [T * k / (max(1, round(T / 520)) + 0) - T / max(1, round(T / 520)) / 2 for k in range(1, max(1, round(T / 520)) + 1)] if sta else []; s = 0
            if ln.equals(segs[0]): s = 26; stops[0] = 26 + sta['w'] / 2                       # the line ends in stations, clear of the crossing
            if ln.equals(segs[len(EA.coords) - 2]): stops[-1] = T - sta['w'] / 2
            for q in stops: s1 = q - sta['w'] / 2; modules('elevated_subway', seg, substring(ln, s, s1), 0.); modules('elevated_stations', sta, substring(ln, s1, s1 + sta['w']), 0.); s = s1 + sta['w']
            if T - s > 4: modules('elevated_subway', seg, substring(ln, s, T), 0.)
            if car: train(ln, T * .2, [car] * 6, 2.1 if r.random() < .5 else -2.1, TRACK_Y)
    # ---- bridges
    for n, x, z, ry in L.bridges: netp('bridges', n, x, 0., z, ry)
    bas = one('brg_bascule.*'); mid = L.canal.centroid
    if bas:
        c = LineString([I.w(-1700, -1180), (-2900, -1240), (-3600, -1240), (-4330, -1230), (-4560, -1500), (-4640, -2200), (-4660, L.Z0 - 50)])
        for x in (-3480, -3214, -2932, -2650, -3778): p = c.intersection(LineString([(x, -1500), (x, -1000)])); netp('bridges', bas, x, -.28, p.y, math.pi / 2)
        p = c.intersection(LineString([I.w(-2135, -1500), I.w(-2135, -900)])); netp('bridges', bas, p.x, -.28, p.y, math.pi / 2 - math.radians(12))
        for z in (-2085, -2900, -3500, -4050): p = c.intersection(LineString([(-4800, z), (-4400, z)])); netp('bridges', bas, p.x, -.28, p.y, 0.)
        for q in [q for q in NETP if q[1] == bas['name']]:
            ax = np.array([math.cos(q[5]), -math.sin(q[5])]); ln = LineString([(q[2] - ax[0] * 45, q[4] - ax[1] * 45), (q[2] + ax[0] * 45, q[4] + ax[1] * 45)]); DECKS.append(ln.buffer(7.6, cap_style='flat')); flow(ln, (2.2, 5.4, -2.2, -5.4), lambda s: .01, rt, 0, 74, 40)
    # ---- water
    W = NET['water']; W.flat('river_and_harbor', 'water', L.region.buffer(900, join_style='mitre').difference(L.land.buffer(.0)), -2.5); W.flat('river_bed', 'dirt', L.region.buffer(900, join_style='mitre').difference(L.land.buffer(0)), -8., shade=.55); W.rim('edge', 'dirt', L.region.buffer(900, join_style='mitre'), -8., -2.5) if 0 else None
    fl = [('hub_ferry', 1390, 700, 1), ('hub_ferry', -1460, 600, 1), ('hub_tugboat|os_tug_x', 1400, -900, 1), ('hub_ship_bulk', -1460, 2300, 1), ('hub_ship_container', 100, 4660, 0), ('hub_tugboat|os_tug_x', -1440, -400, 1)]
    for rx, u, v, up in fl: x, z = I.w(u, v); f = np.subtract(I.w(0, 1), I.w(0, 0)) if up else np.array([1, .1]); netp('ships', rx, x, -2.5, z, along(*f))
    sail = names('hub_sailboat'); wat = L.region.buffer(-60).difference(L.land.buffer(40)).difference(unary_union([Point(b[1], b[2]).buffer(500) for b in L.bridges]))
    for x, z in scatter(wat, 330, random.Random(6)): sail and netp('ships', A[sail[0]], x, -2.5, z, R.uniform(0, 6.28), 1., R.randrange(len(A[sail[0]]['ways'])))
    # ---- finger piers and boat basins along the shores
    pr = one('hub_pier_shed'); ft = one('hub_ferry_terminal'); cr = one('hub_cruise_terminal'); wd = one('inf_pier_wood'); md = one('inf_marina_dock'); west = np.subtract(I.w(-1, 0), I.w(0, 0)); est = -west
    def shore_x(u0, v, sg):
        """distance from the island axis to the shore at local v"""
        g = L.island.intersection(LineString([I.w(0, v), I.w(sg * 2500, v)])); return max(I.l(*p)[0] * sg for q in lines(g) for p in q.coords) * sg if lines(g) else sg * 1150
    def pier(e, v, sg):
        if not e: return
        u = shore_x(0, v, sg); lng = max(e['w'], e['d']); out = west if sg < 0 else est
        if e['d'] >= e['w']: x, z = I.w(u + sg * (lng + 1), v); slab = I.rect(*sorted((u - sg * 1, u + sg * (lng + 6)))[:1], v - e['w'] / 2 - 4, sorted((u - sg * 1, u + sg * (lng + 6)))[1], v + e['w'] / 2 + 4); ry = face(*out)
        else: x, z = I.w(u + sg * (e['d'] + 1), v); slab = I.rect(min(u - sg, u + sg * (e['d'] + 6)), v - e['w'] / 2 - 4, max(u - sg, u + sg * (e['d'] + 6)), v + e['w'] / 2 + 4); ry = face(*out)
        slab = slab.difference(L.land); NET['water'].flat('piers', 'concrete', slab, .1); NET['water'].rim('piers', 'wood', slab, -7.9, .1, shade=.6); netp('piers', e, x, .12, z, ry)
    for v in (-300, -170, 60, 190, 420, 560, 2350, 2480, 2700): pier(pr, v, -1)
    for v in (2420, 2560, 3050): pier(pr, v, 1)
    pier(cr, -30 if 0 else 820, -1); pier(ft, 3560, 1); pier(ft, 1180, -1)
    for v in list(range(-2400, -900, 120)): u = shore_x(0, v, -1); wd and netp('piers', wd, *(lambda q: (q[0], 0., q[1]))(I.w(u - wd['w'] / 2, v)), along(*west)); md and v % 240 == 0 and netp('piers', md, *(lambda q: (q[0], -2.5, q[1]))(I.w(u - md['w'] / 2 - 2, v + 50)), along(*west))

def after_fill():
    """gardens, small plazas, lots and yards inside the blocks"""
    prop = lambda g, *a, **k: G.prop('lot_' + g, *a, **k)
    yp = {k: one(k) for k in ('house_garage_detached', 'house_garden_shed', 'house_pool_above_ground', 'house_swing_set', 'house_basketball_hoop', 'house_mailbox', 'st_planter|os_planter_.*', 'st_bench', 'ind_skip|os_dumpster_.*')}; cars = [A[n] for n in names(CARS)]; T = names(TREES)
    from collections import defaultdict
    occ = defaultdict(list)
    for q in L.places:
        if q['b'] >= 0: e = A[q['a']]; occ[q['b']].append(L.rectp(q['x'], q['z'], q['ry'], e['w'] * q['sx'], e['d'], .5, 1.2))
    sh = one('inf_sidewalk_shed_6'); sc = one('inf_scaffold_facade'); rs = random.Random(8)
    for q in L.places:
        e = A[q['a']]
        if q['b'] < 0 or e['w'] < 11 or e.get('cat') == 'infrastructure' or D[q['d']]['recipe'] not in ('midtown', 'financial', 'loop', 'loft', 'uptown', 'borough', 'tenement', 'village') or rs.random() > .035: continue
        n = int(e['w'] * q['sx'] / 6); c, s = math.cos(q['ry']), math.sin(q['ry'])
        for k in range(n):
            lx = (k - (n - 1) / 2) * 6; G.prop('construction', sh['name'], q['x'] + lx * c, q['z'] - lx * s, q['ry'], way=0)
            if sc and q['a'].startswith(('row_', 'apt_', 'mid_')) and e['h'] > 16 and k % 7 == 0 and rs.random() < .3: pass
    for i, b in enumerate(L.blocks):
        if b.get('corr'): continue
        r = random.Random(i * 31 + 5); P = b['poly']; b['i'] = i
        if b.get('yard') == 'dirt': dress_site(b, r); continue
        rec = D[b['d']]['recipe']; yard = b.get('yard'); o = unary_union(occ[i]) if occ[i] else Polygon(); free = P.buffer(-2).difference(o.buffer(1.5)); hs = b.get('houses')
        if hs:
            for x, z, e, q, t in hs:
                n, tt = e['n'], e['t']; bk = lambda s, dt: (x + tt[0] * dt - n[0] * s, z + tt[1] * dt - n[1] * s); u = r.random()
                for rx, ch, s, dt in (('house_garden_shed', .16, q['d'] + 9, 4), ('house_pool_above_ground', .13, q['d'] + 9, -3), ('house_swing_set', .1, q['d'] + 8, 0)):
                    if r.random() < ch and yp[rx]: p = bk(s, dt); free.contains(Point(p).buffer(2.6)) and prop('yard', yp[rx]['name'], *p, e['ry']); break
                if r.random() < .5 and T: p = bk(q['d'] + r.uniform(5, 11), r.uniform(-6, 6)); free.contains(Point(p)) and prop('trees', r.choice(T), *p, r.uniform(0, 6.28), s=r.uniform(.8, 1.3))
                if r.random() < .25 and T: p = bk(-4.6, r.uniform(-5, 5)); prop('trees', r.choice(T), *p, r.uniform(0, 6.28), s=r.uniform(.6, .95))
                if yp['house_mailbox'] and r.random() < .6: p = bk(-(7.0 - 0), 5.); P.contains(Point(p)) and prop('yard', yp['house_mailbox']['name'], *p, e['ry'])
                if r.random() < .3:                                        # side fence or hedge along the back garden
                    fe = r.choice(['house_picket_fence', 'house_chain_fence', 'house_hedge']); side = r.choice([-1, 1]) * (q['w'] / 2 + .1); way = r.randrange(9)
                    for k_ in range(4):
                        p = bk(q['d'] + 1.4 + k_ * 3, side)
                        if P.contains(Point(p).buffer(1.2)) and not o.buffer(-.9).contains(Point(p)): prop('yard', fe, *p, e['ry'] + math.pi / 2, way=way % len(A[fe]['ways']))
                if cars and r.random() < .5: p = bk(-2.6, q['w'] / 2 - 2.2); prop('vehicles', r.choice(cars)['name'], *p, e['ry'] + (math.pi if r.random() < .5 else 0), .16)
            continue
        if free.is_empty: continue
        if yard == 'grass' and T:
            g = free.buffer(-1.5)
            for x, z in scatter(g, 19 if b.get('green') else 13 if rec != 'capital' else 16, r): r.random() < .62 and prop('trees', r.choice(T), x, z, r.uniform(0, 6.28), s=r.uniform(.6, 1.05))
        elif yard == 'pavers' and T and P.area > 90:
            for x, z in scatter(free.buffer(-1), 9, r): prop('trees', r.choice(T), x, z, r.uniform(0, 6.28), s=r.uniform(.6, .9)) if r.random() < .6 else (yp['st_bench'] and prop('furniture', yp['st_bench']['name'], x, z, r.uniform(0, 6.28)))
        elif yard == 'asphalt' and cars:
            for p in polys(free.buffer(-4)):
                if p.area < 700: continue
                f = D[b['d']]['frame']; pts = [f.l(x, z) for x, z in p.exterior.coords]; u0, u1, v0, v1 = min(p[0] for p in pts), max(p[0] for p in pts), min(p[1] for p in pts), max(p[1] for p in pts); v = v0 + 2
                while v + 5.4 < v1:
                    for k in range(int((u1 - u0) / 2.8)):
                        c = f.w(u0 + k * 2.8 + 1.4, v + 2.7); s = L.rectp(*c, 0, 2.7, 5.4, -2.7, 2.7)
                        if p.contains(s): surf(b['d'], 'parking_lines', 'paint', L.rectp(c[0] - 1.35, c[1], 0, .12, 5.2, -2.6, 2.6), .17); r.random() < .42 and prop('vehicles', r.choice(cars)['name'], *c, r.choice([0, math.pi]), .16)
                    v += 11.8
        elif yard == 'concrete':
            for x, z in scatter(free.buffer(-1.5), 17, r):
                u = r.random()
                if u < .22 and cars: prop('vehicles', r.choice(cars)['name'], x, z, r.choice([0, 1.57, 3.14]) + D[b['d']]['frame'].deg * -.01745, .16)
                elif u < .34 and yp['ind_skip|os_dumpster_.*']: prop('yard', yp['ind_skip|os_dumpster_.*']['name'], x, z, r.choice([0, 1.57]))
                elif u < .55 and T and P.area > 900: prop('trees', r.choice(T), x, z, 0, s=r.uniform(.55, .85))
build_parks(); build_mall(); build_landmarks(); build_construction(); build_civic_sites(); build_port(); build_airport(); build_net()
