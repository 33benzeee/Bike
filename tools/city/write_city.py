"""Writes every component of the city; all files share one origin, so loading any set of them side by side rebuilds that part of the map."""
import json, math, os, shutil, struct
import numpy as np
from collections import defaultdict
from shapely.geometry import box
import layout as L, ground as G
from gltfout import Out, lin, tint_of, base, TINT
KIND = dict(midtown='downtown', loftside='downtown', lakeshore_loop='downtown', borough_center='downtown', financial='financial_district', northgate='residential', riverside='residential', carlton_hill='residential', old_village='residential', lower_east='residential', queens_gate='residential', kings_heights='residential', university_heights='residential', longpoint='residential', westworks='industrial', red_harbor='industrial', eastfield_center='commercial', capital='government', oakfield='suburbs', eastfield='suburbs', grand_park='parks', airport='infrastructure')
TOP = sorted(set(KIND.values()) | {'roads_highways', 'bridges', 'infrastructure', 'landmarks', 'parks', 'overview'})
TITLE = {k: d['title'] for k, d in L.D.items()}
def write_all(OUT, sections, cm, cb, cp, sites, log):
    for t in TOP: shutil.rmtree(os.path.join(OUT, t), ignore_errors=True)
    idx = []
    def add(o, comp, title, lod=0, **k):
        r = o.save()
        if r: idx.append(dict(component=comp, title=title, lod=lod, **r, **k))
    def props(o, P, lod=0, only=None):
        g = o.group('props')
        for kind in sorted(P):
            if only and kind not in only: continue
            k = o.group(kind.replace('lot_', ''), g)
            for q in P[kind]: o.place(k, q[1], q[7], lod, q[2], q[3], q[4], q[5], 1., q[6])
    for s in sections:
        kind, d, nm = KIND[s['d']], s['d'], s['name']; lots = {k: v for k, v in s['p'].items() if k.startswith('lot_')}; street = {k: v for k, v in s['p'].items() if not k.startswith('lot_')}
        for lod in (0, 1):
            o = Out(OUT, f'{kind}/{d}/{nm}{"_lod1" if lod else ""}.gltf', nm + ('_lod1' if lod else ''), dict(district=TITLE[d], component=kind), f'{nm}.bin' if lod else None); g = o.group('ground'); o.add_mesh(g, s['L']); b = o.group('buildings')
            for bi in sorted(s['b']):
                k = o.group(f'block_{bi:04d}' if bi >= 0 else 'landmarks', b)
                for q in s['b'][bi]: o.place(k, q['a'], q['way'], lod, q['x'], q['y'], q['z'], q['ry'], q['sx'])
            props(o, lots, lod, ('lot_trees',) if lod else None); add(o, kind, TITLE[d], lod, district=d)
        o = Out(OUT, f'roads_highways/streets/{nm}_streets.gltf', nm + '_streets', dict(district=TITLE[d], component='roads_highways')); g = o.group('ground'); o.add_mesh(g, s['M']); props(o, street); add(o, 'roads_highways', f'{TITLE[d]} streets', 0, district=d)
    for c in sorted(set(cm) | set(cb) | set(cp)):
        kind, nm = c.split('/')
        for lod in (0, 1):
            if lod and not cb.get(c): continue
            o = Out(OUT, f'{c}{"_lod1" if lod else ""}.gltf', nm + ('_lod1' if lod else ''), dict(component=kind), f'{nm}.bin' if lod else None)
            if c in cm: o.add_mesh(o.group('ground'), cm[c])
            b = o.group('buildings')
            for q in cb.get(c, []): o.place(b, q['a'], q['way'], lod, q['x'], q['y'], q['z'], q['ry'], q['sx'])
            if c in cp: props(o, cp[c], lod, ('trees', 'cranes', 'ships', 'aircraft', 'containers') if lod else None)
            add(o, kind, nm.replace('_', ' ').title(), lod)
    net = defaultdict(list)
    for q in sites.NETP: net[q[0]].append(q)
    for path, title, mesh, groups in (('roads_highways/highways', 'Expressways, bridge ramps and slip roads', 'highways', ('highway_piers', 'highway_lights', 'highway_signs', 'median_barriers', 'billboards', 'traffic')), ('infrastructure/rail_and_subway', 'Rail lines, trains and elevated subway', 'rail', ('tracks', 'catenary', 'trains', 'tunnels', 'elevated_subway', 'elevated_stations', 'crossing_gates')), ('infrastructure/waterfront', 'River, harbour, piers and ships', 'water', ('piers', 'ships'))):
        o = Out(OUT, path + '.gltf', os.path.basename(path), dict(component=path.split('/')[0])); o.add_mesh(o.group('surfaces'), sites.NET[mesh])
        for g in groups:
            k = o.group(g)
            for q in net.get(g, []): o.place(k, q[1], q[7], 0, q[2], q[3], q[4], q[5], q[6], pitch=q[8])
        add(o, path.split('/')[0], title)
    big = [q for q in net.get('bridges', []) if q[1] != 'brg_bascule']; NM = {n: t for n, t in zip([b[0] for b in L.bridges], ('Meridian Narrows Bridge', 'Northgate Arch Bridge', 'Longpoint Cantilever Bridge', 'Borough Cable Bridge', 'Old Harbour Bridge'))}
    for lod in (0, 1):
        for q in big: t = NM[q[1]]; n = t.lower().replace(' ', '_'); o = Out(OUT, f'bridges/{n}{"_lod1" if lod else ""}.gltf', n, dict(component='bridges')); o.place(0, q[1], q[7], lod, q[2], q[3], q[4], q[5], q[6]); add(o, 'bridges', t, lod)
        o = Out(OUT, f'bridges/canal_bascule_bridges{"_lod1" if lod else ""}.gltf', 'canal_bascule_bridges', dict(component='bridges')); [o.place(0, q[1], q[7], lod, q[2], q[3], q[4], q[5], q[6]) for q in net.get('bridges', []) if q[1] == 'brg_bascule']; add(o, 'bridges', 'Canal bascule bridges', lod)
    log(len(idx), 'files'); overview(OUT, sections, cb, net, sites, idx, log)
    lib = sorted(({'name': e['name'], 'category': e['cat'], 'kind': e.get('kind', 'building'), 'width': e['w'], 'depth': e['d'], 'height': e.get('h'), 'triangles': e['lods'][0]['tris'], 'triangles_lod1': e['lods'][-1]['tris'], 'colourways': len(e['ways']), 'file': 'library/' + e['lods'][0]['file'], 'file_lod1': 'library/' + e['lods'][-1]['file']} for e in L.A.values()), key=lambda e: (e['category'], e['name']))
    json.dump(dict(name='New Meridian', units='metres', up='+Y', origin='all files share the same origin', bounds=dict(min=[L.X0, -8, L.Z0], max=[L.X1, 0, L.Z1]), buildings=len(L.places), pieces=sum(i['pieces'] for i in idx if not i['lod']), triangles=sum(i['triangles'] for i in idx if not i['lod']), components=idx, library=lib), open(os.path.join(OUT, 'city_index.json'), 'w'), separators=(',', ':'))
    log('done', len(L.places), 'buildings', sum(i['pieces'] for i in idx if not i['lod']), 'pieces', round(sum(i['triangles'] for i in idx if not i['lod']) / 1e6), 'M triangles', round(sum(i['bytes'] for i in idx) / 1e6, 1), 'MB of section files')

def lib_soup(name, way, lod, keep={}):
    """positions, vertex colours (tint x face colour, linear) and indices of a library piece, for the one-file overview"""
    k = (name, way, lod)
    if k in keep: return keep[k]
    e = L.A[name]; ld = e['lods'][min(lod, len(e['lods']) - 1)]; B = open(os.path.join(L.LIB, ld['bin']), 'rb').read(); P, C, X = [], [], []; n0 = 0; far = {'far_brick': .78, 'far_stone': .82, 'far_glass': .62, 'far_strip': .7}
    for p in ld['prims']:
        n, i = p['n'], p['i']; v = p['v']; pos = np.frombuffer(B, '<f4', n * 3, v[0]).reshape(-1, 3); sp = (e.get('specs') or {}).get(p['slot']); t = sp['mat']['pbrMetallicRoughness'].get('baseColorFactor', [.5, .5, .5])[:3] if sp else lin(tint_of(p['slot'], e['ways'][way % len(e['ways'])])); b = base(p['slot'])
        if b in ('glass_off', 'glass_res', 'shop'): t = [.09, .13, .17]
        col = (np.frombuffer(B, 'u1', n * 4, v[3]).reshape(-1, 4)[:, :3] / 255. if v[3] is not None else np.ones((n, 3))) * np.array(t) * far.get(b, 1.) * {'tar': .5, 'concrete': .75, 'grass': np.array([.12, .2, .06])}.get(b, 1.)
        P.append(pos); C.append(col); X.append(np.frombuffer(B, '<u4' if n > 65535 else '<u2', i, v[4]).astype(np.uint32) + n0); n0 += n
    keep[k] = (np.concatenate(P), np.concatenate(C), np.concatenate(X)); return keep[k]
def overview(OUT, sections, cb, net, sites, idx, log):
    """the whole map in one self-contained .glb: landmarks and towers as LOD1 shapes, everything else as coloured masses"""
    parts = {}
    def add(k, P, C, X): parts.setdefault(k, []).append((np.asarray(P, '<f4'), np.asarray(np.clip(C, 0, 1) * 255, 'u1'), np.asarray(X, np.uint32)))
    def tf(P, x, y, z, ry, sx=1., s=1.): c, q = math.cos(ry), math.sin(ry); a, b = P[:, 0] * sx * s, P[:, 2] * s; return np.column_stack([x + a * c + b * q, y + P[:, 1] * s, z - a * q + b * c])
    AV = {}
    def avg(n, w):                                        # wall and roof colour of a building
        if (n, w) in AV: return AV[n, w]
        P, C, X = lib_soup(n, w, 1); T = X.reshape(-1, 3); a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; cr = np.cross(b - a, c - a); A2 = np.linalg.norm(cr, axis=1); up = cr[:, 1] > .8 * np.maximum(A2, 1e-9); col = C[T].mean(1); f = lambda m: (col[m] * A2[m, None]).sum(0) / max(A2[m].sum(), 1e-9) if m.any() else np.array([.4, .4, .4]); AV[n, w] = (f(~up), f(up)); return AV[n, w]
    IX = np.array([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7, 8, 9, 10, 8, 10, 11])
    allp = L.places; n_l = 0
    for q in allp:
        e = L.A[q['a']]; k = 'buildings_' + (q['c'].split('/')[1] if q.get('c') else q['sec'])
        if e['h'] > 85 or e['lods'][-1]['tris'] < 14 or q.get('c') or (set(e['tags']) & {'monument', 'museum', 'church'}): P, C, X = lib_soup(q['a'], q['way'], 1); add(k, tf(P, q['x'], q['y'], q['z'], q['ry'], q['sx']), C, X); n_l += 1; continue
        w, d, h = e['w'] / 2, e['d'], e['h'] * (.93 if e['h'] > 12 else .8); a, b = avg(q['a'], q['way']); P = np.array([[-w, 0, 0], [w, 0, 0], [w, 0, -d], [-w, 0, -d], [-w, h, 0], [w, h, 0], [w, h, -d], [-w, h, -d], [-w, h, 0], [w, h, 0], [w, h, -d], [-w, h, -d]], float); add(k, tf(P, q['x'], q['y'], q['z'], q['ry'], q['sx']), np.vstack([np.tile(a * .72, (4, 1)), np.tile(a, (4, 1)), np.tile(b, (4, 1))]), IX)
    for g, nm in (('bridges', 'bridges'), ('elevated_subway', 'elevated_subway'), ('piers', 'piers')):
        for q in net.get(g, []): P, C, X = lib_soup(q[1], q[7], 1); add(nm, tf(P, q[2], q[3], q[4], q[5], q[6]), C, X)
    from shapely.ops import unary_union
    def surface(nm, poly, y, hexv, simp=.6):
        M = G.Mesh(); M.flat(nm, 'grass', poly.simplify(simp), y); [add(nm, np.concatenate(b[0]), np.tile(lin(hexv), (sum(map(len, b[0])), 1)), np.concatenate(b[4])) for b in M.m.values()]
    surface('water', sites.L.region.buffer(900, join_style='mitre').difference(L.land), -2.5, '#4d6f86'); surface('land', L.land, 0, '#5b5c5e'); M = G.Mesh(); [M.wall('q', 'stone', np.array(r.coords)[::-1] if r.is_ccw else np.array(r.coords), -3, 0) for p in L.polys(L.land.simplify(.6)) for r in (p.exterior,)]; [add('land', np.concatenate(b[0]), np.tile(lin('#8b867c'), (sum(map(len, b[0])), 1)), np.concatenate(b[4])) for b in M.m.values()]
    gr = [b['poly'] for b in L.blocks if b.get('yard') == 'grass']; pv = [b['poly'] for b in L.blocks if b.get('yard') != 'grass']
    for p, c, nm in ((pv, '#8f8b83', 'blocks'), (gr, '#6f7f56', 'blocks')):
        for q in p: surface(nm, q, .3, c, .8)
    for k, s in L.supers.items(): surface('parks' if s.get('kind') in ('park', 'square', 'mall', 'campus', None) else 'sites', s['poly'], .3, '#5f7a45' if s.get('kind') in ('park', 'square', 'mall', 'campus', None) else '#8c8a86')
    for d, nm, mat, p, y, c in G.special:
        if nm in ('park_lakes', 'pools', 'runways', 'taxiways', 'apron', 'airfield_grass', 'park_plazas') and p.area > 150: surface('sites' if 'park' not in nm else 'parks', p, .5 if nm != 'runways' else .7, {'water': '#4d6f86', 'asphalt': '#4c4d50', 'concrete': '#9a978f', 'grass': '#6f7f4d'}.get(mat, '#a8a092'))
    for (nm, mat, tint), b in sites.NET['highways'].m.items():
        if 'lines' not in nm: add('highways', np.concatenate(b[0]), np.tile(lin('#55565a' if mat == 'asphalt' else '#a5a199'), (sum(map(len, b[0])), 1)), np.concatenate(b[4]))
    r = __import__('random').Random(4)                     # parks keep their trees as small cones
    cone = np.array([[math.cos(a) * 1., 0, math.sin(a) * 1.] for a in (0, 2.09, 4.19)] + [[0, 2.4, 0]]); ci = np.array([0, 3, 1, 1, 3, 2, 2, 3, 0])
    for q in G.props:
        if q[0] == 'trees' and q[8]: s = q[6] * 3.6; add('trees_' + q[8].split('/')[1], cone * s + [q[2], .6, q[4]], np.tile(np.array(lin('#4f6b36')) * r.uniform(.7, 1.2), (4, 1)), ci)
    acc, views, prim, nodes, blob, off = [], [], [], [dict(name='new_meridian_overview', children=[])], [], 0; meshes = []; tris = 0
    def put(a, t):
        nonlocal off
        b = a.tobytes(); views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), target=t)); blob.append(b); off += len(b); p = -off % 4
        if p: blob.append(b'\0' * p); off += p
        return len(views) - 1
    for nm, ps in parts.items():
        run, prims = [], []; cnt = 0
        def flush():
            nonlocal run, cnt, tris
            if not run: return
            P = np.concatenate([p[0] for p in run]).astype('<f4'); C = np.concatenate([p[1] for p in run]); n = np.cumsum([0] + [len(p[0]) for p in run][:-1]); X = np.concatenate([p[2] + o for p, o in zip(run, n)]); wide = len(P) > 65535; X = X.astype('<u4' if wide else '<u2'); C = np.column_stack([C, np.full(len(C), 255, 'u1')]).astype('u1'); a = len(acc); tris += len(X) // 3
            acc.extend([dict(bufferView=put(P, 34962), componentType=5126, count=len(P), type='VEC3', min=[float(v) for v in P.min(0)], max=[float(v) for v in P.max(0)]), dict(bufferView=put(C, 34962), componentType=5121, normalized=True, count=len(P), type='VEC4'), dict(bufferView=put(X, 34963), componentType=5125 if wide else 5123, count=len(X), type='SCALAR')])
            prims.append(dict(attributes=dict(POSITION=a, COLOR_0=a + 1), indices=a + 2, material=1 if nm == 'water' else 0)); run = []; cnt = 0
        for p in ps:
            if cnt + len(p[0]) > 65000: flush()
            run.append(p); cnt += len(p[0])
        flush(); meshes.append(dict(name=nm, primitives=prims)); nodes.append(dict(name=nm, mesh=len(meshes) - 1)); nodes[0]['children'].append(len(nodes) - 1)
    g = dict(asset=dict(version='2.0', generator='New Meridian city builder'), scene=0, scenes=[dict(name='new_meridian_overview', nodes=[0])], nodes=nodes, meshes=meshes, materials=[dict(name='masses', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.85)), dict(name='water', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.2))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=off)])
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B = b''.join(blob); os.makedirs(os.path.join(OUT, 'overview'), exist_ok=True); f = 'overview/new_meridian_overview.glb'
    with open(os.path.join(OUT, f), 'wb') as h: h.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0')); h.write(B)
    idx.append(dict(component='overview', title='Whole city in one light file', lod=2, file=f, name='new_meridian_overview', bytes=28 + len(j) + len(B), triangles=int(tris), pieces=1, min=[L.X0 - 900, -8, L.Z0 - 900], max=[L.X1 + 900, 450, L.Z1 + 900])); log('overview', round((28 + len(j) + len(B)) / 1e6, 1), 'MB', tris, 'triangles', n_l, 'detailed')
