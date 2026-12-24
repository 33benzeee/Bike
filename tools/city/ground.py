"""Surfaces, markings, viaducts, special sites and street furniture. Everything is collected per section (see assemble.py)."""
import math, random, re
import numpy as np, shapely, mapbox_earcut as earcut
from collections import defaultdict
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, substring
from shapely import STRtree
import layout as L
from layout import I, polys, lines, smooth, A

TILE = dict(asphalt=8, sidewalk=3, concrete=4, grass=6, pavers=2.4, gravel=3, dirt=4, sand=5, water=24, stone=2.4, smooth=4, wood=1.6, tar=6)
class Mesh:
    """Triangles by (mesh name, material, colour)."""
    def __init__(s): s.m = defaultdict(lambda: ([], [], [], [], []))
    def _add(s, key, P, N, U, Cc, Ix): b = s.m[key]; k = sum(map(len, b[0])); b[0].append(P); b[1].append(N); b[2].append(U); b[3].append(Cc); b[4].append(np.asarray(Ix, np.uint32) + k)
    def flat(s, name, mat, poly, y, tint=None, up=1, shade=1.):
        for p in polys(poly):
            if p.area < .05: continue
            p = shapely.set_precision(p, .001)
            for p in polys(p):
                rings = [np.array(p.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in p.interiors]; V = np.vstack(rings); ix = earcut.triangulate_float64(V, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
                if not len(ix): continue
                a, b, c = V[ix[:, 0]], V[ix[:, 1]], V[ix[:, 2]]; cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); f = (cr > 0) if up > 0 else (cr < 0); ix = ix.copy(); ix[f] = ix[f][:, ::-1]
                n = len(V); t = TILE.get(mat, 4); s._add((name, mat, tint), np.column_stack([V[:, 0], np.full(n, y), V[:, 1]]), np.tile([0, up, 0], (n, 1)), V / t, np.full((n, 4), [int(255 * shade)] * 3 + [255]), ix.ravel())
    def quad(s, name, mat, a, b, c, d, uv=None, tint=None, shade=1.):
        P = np.array([a, b, c, d], float); n = np.cross(P[1] - P[0], P[2] - P[0]); l = np.linalg.norm(n)
        if l < 1e-9: return
        n /= l; t = TILE.get(mat, 4)
        if uv is None: h = np.hypot(P[:, 0] - P[0, 0], P[:, 2] - P[0, 2]); uv = P[:, [0, 2]] / t if abs(n[1]) > .7 else np.column_stack([h / t, -P[:, 1] / t])
        s._add((name, mat, tint), P, np.tile(n, (4, 1)), np.array(uv, float), np.full((4, 4), [int(255 * shade)] * 3 + [255]), [0, 1, 2, 0, 2, 3])
    def wall(s, name, mat, ring, y0, y1, tint=None, shade=1.):
        """vertical faces along a line, visible from its left-hand side as seen from above going a->b (x east, z south): outside of a shapely exterior ring that is clockwise on the map"""
        C = np.asarray(ring, float); t = TILE.get(mat, 4); D = np.hypot(*(C[1:] - C[:-1]).T); u = np.concatenate([[0], np.cumsum(D)])
        for i in range(len(D)):
            if D[i] < .01: continue
            (ax, az), (bx, bz) = C[i], C[i + 1]; n = np.array([(az - bz), 0, (bx - ax)]) / D[i]
            s._add((name, mat, tint), np.array([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]]), np.tile(n, (4, 1)), np.array([[u[i] / t, -y0 / t], [u[i + 1] / t, -y0 / t], [u[i + 1] / t, -y1 / t], [u[i] / t, -y1 / t]]), np.full((4, 4), [int(255 * shade)] * 3 + [255]), [0, 1, 2, 0, 2, 3])
    def rim(s, name, mat, poly, y0, y1, inward=False, tint=None, shade=1.):
        for p in polys(poly):
            for k, r in enumerate([p.exterior, *p.interiors]):
                c = np.array(r.coords); ccw = shapely.is_ccw(r); out = (k == 0) != inward      # exterior rings look outwards, holes look into the hole
                if ccw == out: c = c[::-1]
                s.wall(name, mat, c, y0, y1, tint, shade)

# ---- names of library pieces -----------------------------------------------------------------------------------
missing = set()
def names(rx): r = re.compile(rx); return sorted(n for n in A if r.fullmatch(n))
def one(rx, rnd=None):
    n = names(rx)
    if not n: missing.add(rx); return None
    return A[(rnd or L.R).choice(n)]
props = []                                   # (group, asset, x, y, z, ry, scale, colourway, component)
CTX = [None]                                 # component that collects what is being built: None = the city section it stands in
class comp:
    def __init__(s, c): s.c = c
    def __enter__(s): s.o = CTX[0]; CTX[0] = s.c
    def __exit__(s, *a): CTX[0] = s.o
def prop(group, e, x, z, ry=0., y=.15, s=1., way=None):
    if isinstance(e, str): e = one(e)
    if e: props.append((group, e['name'], x, y, z, ry, s, L.R.randrange(len(e['ways'])) if way is None else way, CTX[0]))
def face(dx, dz): return math.atan2(dx, dz)
def along(dx, dz): return math.atan2(-dz, dx)      # turns the piece's X axis onto (dx, dz)
special = []                                 # extra surfaces: (district, mesh name, material, polygon, y)
walls = []                                   # (district, name, material, polygon, y0, y1, inward)
def surf(d, name, mat, poly, y): special.append((d, name, mat, poly, y, CTX[0]))
def wallp(d, name, mat, poly, y0, y1, inward=False): walls.append((d, name, mat, poly, y0, y1, inward, CTX[0]))
def site(d, e, x, z, ry, y=.15, sx=1.):
    if isinstance(e, str): e = one(e)
    if e: L.places.append(dict(d=d, b=-1, a=e['name'], way=0, x=round(x, 2), y=y, z=round(z, 2), ry=round(ry, 5), sx=sx, c=CTX[0]))
    return e
def scatter(poly, step, rnd, jitter=.45):
    if poly.is_empty: return []
    x0, y0, x1, y1 = poly.bounds; X, Y = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step)); n = X.size; g = np.random.default_rng(rnd.randrange(1 << 30)); X = X.ravel() + g.uniform(-jitter, jitter, n) * step; Y = Y.ravel() + g.uniform(-jitter, jitter, n) * step
    k = shapely.contains_xy(poly, X, Y); return list(zip(X[k], Y[k]))
def walk(line, step, start=0., end=0.):
    s = start
    while s <= line.length - end: a = line.interpolate(s); b = line.interpolate(min(line.length, s + .5)) if s < line.length - .5 else a; a0 = line.interpolate(max(0, s - .5)); t = (b.x - a0.x, b.y - a0.y); h = math.hypot(*t) or 1; yield s, a.x, a.y, t[0] / h, t[1] / h; s += step

# ---- parks -----------------------------------------------------------------------------------------------------------
TREES = r'tree_(park_elm_vase|park_oak_.*|street_oak_.*|street_honeylocust_.*|conifer_[ab])'; STREET_TREES = r'tree_street_(honeylocust_.*|oak_.*|small_pear)'
def park(name, S, lakes=(), plazas=(), density=17, loop=True, paths=6, avoid=None):
    P, d, r = S['poly'], S['d'], random.Random(name); taken = []
    def cut(poly): taken.append(poly); return poly
    lk = unary_union([Polygon(smooth(l, 3, True)).intersection(P.buffer(-12)) for l in lakes]) if lakes else Polygon()
    pz = unary_union([Point(x, z).buffer(rr, 10) for x, z, rr in plazas]).intersection(P) if plazas else Polygon(); pz = pz.difference(lk.buffer(2)); av = avoid or Polygon()
    ways = []
    if loop: ways += [(LineString(q.exterior).simplify(3), 3.4) for q in polys(P.buffer(-38).buffer(-30).buffer(30))]
    C = list(P.exterior.coords); hub = [(x, z) for x, z, _ in plazas] or [(P.centroid.x, P.centroid.y)]
    for k in range(paths):
        a = P.exterior.interpolate((k + r.uniform(.2, .8)) / paths, normalized=True); h = r.choice(hub); m = [(a.x * (1 - t) + h[0] * t + r.uniform(-1, 1) * 30, a.y * (1 - t) + h[1] * t + r.uniform(-1, 1) * 30) for t in (.25, .5, .75)]; ways.append((LineString(smooth([(a.x, a.y), *m, h], 3)), 2.0))
    for a, b in zip(hub, hub[1:]): ways.append((LineString(smooth([a, ((a[0] + b[0]) / 2 + r.uniform(-40, 40), (a[1] + b[1]) / 2 + r.uniform(-40, 40)), b], 3)), 2.4))
    pth = unary_union([w.buffer(h, quad_segs=3) for w, h in ways]).intersection(P).difference(lk.buffer(2.5)).difference(pz).difference(av).simplify(.25)
    surf(d, 'park_paths', 'asphalt' if loop else 'pavers', pth, .17); surf(d, 'park_plazas', 'pavers', pz.difference(av), .17); surf(d, 'park_lawn', 'grass', P.difference(lk).difference(av), .15)
    if not lk.is_empty: surf(d, 'park_lakes', 'water', lk, -.45); wallp(d, 'park_lakes', 'stone', lk, -.9, .15, True)
    free = P.buffer(-4).difference(unary_union([pth.buffer(1.6), pz.buffer(2), lk.buffer(2), av.buffer(4)])); meadow = unary_union([Point(q).buffer(r.uniform(35, 75)) for q in scatter(P.buffer(-90), 260, r)]) if P.area > 3e5 else Polygon(); free = free.difference(meadow)
    for x, z in scatter(free, density, r): prop('trees', one(TREES, r), x, z, r.uniform(0, 6.28), s=r.uniform(.8, 1.35))
    for w, h in ways:
        for s, x, z, tx, tz in walk(w, 34, 12, 8):
            q = Point(x - tz * (h + .9), z + tx * (h + .9))
            if P.contains(q) and not lk.contains(q) and not pz.contains(q) and not av.contains(q): prop('street_lights', 'st_lantern', q.x, q.y, face(tz, -tx))
            q = Point(x + tz * (h + .8), z - tx * (h + .8))
            if P.contains(q) and not lk.contains(q) and not pz.contains(q) and not av.contains(q) and int(s / 34) % 2: prop('furniture', 'st_park_bench', q.x, q.y, face(-tz, tx))
    return free
def parking(d, F, u0, v0, u1, v1, rnd, fill=.5, y=.16):
    """car park: asphalt, stall lines, parked cars"""
    surf(d, 'parking', 'asphalt', F.rect(u0, v0, u1, v1), y); v = v0 + 6
    while v + 17 <= v1 + 1:
        for vv, sg in ((v, 1), (v + 5.4, -1)):
            n = int((u1 - u0 - 8) / 2.8)
            for i in range(n + 1):
                u = u0 + 4 + i * 2.8; surf(d, 'parking_lines', 'paint', F.rect(u - .06, vv, u + .06, vv + 5.2), y + .02)
                if i < n and rnd.random() < fill: x, z = F.w(u + 1.4, vv + 2.7); a, b = F.w(0, 0), F.w(0, sg); prop('vehicles', one(CARS, rnd), x, z, face(b[0] - a[0], b[1] - a[1]), y)
        v += 17.4
CARS = r'(car_.*)'

# ---- raised roads --------------------------------------------------------------------------------------------------------
def ribbon(M, line, w, yf, name='deck', lanes=(), step=8., barrier=.9, thick=1.4, solid=True, gaps=()):
    """road deck on a curve: top, sides, underside, barriers, lane lines. yf(s) = height of the road surface at distance s; gaps = (from, to, side +1 right / -1 left) without barrier"""
    n = max(2, int(math.ceil(line.length / step))); S = [line.length * i / n for i in range(n + 1)]; P = []; h = w / 2
    for s_ in S: a = line.interpolate(max(0, s_ - .5)); b = line.interpolate(min(line.length, s_ + .5)); p = line.interpolate(s_); t = np.array([b.x - a.x, b.y - a.y]); t /= np.hypot(*t); P.append((p.x, p.y, -t[1], t[0], yf(s_)))     # normal points to the right of travel
    at = lambda q, o, dy=0.: (q[0] + q[2] * o, q[4] + dy, q[1] + q[3] * o)
    for i in range(n):
        p, q = P[i], P[i + 1]; ua, ub = S[i] / 8, S[i + 1] / 8; k = w / 8
        M.quad(name, 'asphalt', at(p, h), at(q, h), at(q, -h), at(p, -h), [(ua, 0), (ub, 0), (ub, k), (ua, k)])
        low = max(p[4], q[4]) < 4.6 and solid; bp, bq = (-p[4], -q[4]) if low else (-thick, -thick)
        for o in (h, -h):
            a, b = (p, q) if o < 0 else (q, p); ba, bb = (bp, bq) if o < 0 else (bq, bp); e = .35 if o > 0 else -.35; bar = barrier if not any(g0 - .1 <= (S[i] + S[i + 1]) / 2 <= g1 + .1 and gs * o > 0 for g0, g1, gs in gaps) else 0
            M.quad(name + '_concrete', 'concrete', at(a, o, ba), at(b, o, bb), at(b, o, bar), at(a, o, bar))
            if not bar: continue
            M.quad(name + '_concrete', 'concrete', at(b, o - e, 0), at(a, o - e, 0), at(a, o - e, barrier), at(b, o - e, barrier), shade=.9); M.quad(name + '_concrete', 'concrete', at(b, o - e, barrier), at(a, o - e, barrier), at(a, o, barrier), at(b, o, barrier))
        if not low: M.quad(name + '_concrete', 'concrete', at(p, -h, -thick), at(q, -h, -thick), at(q, h, -thick), at(p, h, -thick), shade=.6)
        for o, mat, tint in lanes:
            if mat == 'dash': M.quad(name + '_lines', 'dash', at(p, o + .08, .03), at(q, o + .08, .03), at(q, o - .08, .03), at(p, o - .08, .03), [(1, S[i] / 12), (1, S[i + 1] / 12), (0, S[i + 1] / 12), (0, S[i] / 12)])
            else: M.quad(name + '_lines', 'paint', at(p, o + .07, .03), at(q, o + .07, .03), at(q, o - .07, .03), at(p, o - .07, .03), tint=tint)
    return P
