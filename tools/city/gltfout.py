"""Core glTF 2.0 output (no extensions). Section files place library pieces by reference: they share the library's .bin files, so no geometry is stored twice."""
import json, math, os
import numpy as np
from collections import defaultdict
import layout as L
HERE = os.path.dirname(os.path.abspath(__file__)); _m = json.load(open(os.path.join(HERE, 'mats.json'))); MATS, TINT = _m['mats'], _m['tint']
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [round(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4, 4) for v in c]
base = lambda slot: slot.split('#')[0]
def tint_of(slot, way):                       # same rule as Kit.tintOf in kit.mjs
    i = slot.find('#')
    if slot.startswith('far_') and i > 0: return tint_of(slot[i + 1:], way)
    b = base(slot); return way.get(slot) or way.get(b) or TINT.get(b) or '#ffffff'
r3 = lambda v: round(float(v), 3)
class Out:
    """one .gltf file, with its own .bin when it holds new surfaces"""
    def __init__(s, root, path, name, extras=None, binname=None):
        s.binname = binname; s.root, s.path, s.name = root, path, name; s.up = '../' * path.count('/'); s.nodes = [dict(name=name, children=[])]; s.meshes = []; s.mats = []; s.mk = {}; s.acc = []; s.views = []; s.bufs = [None]; s.tex = []; s.lib = {}; s.libv = {}; s.own = []; s.off = 0; s.tris = 0; s.count = 0; s.lo = np.full(3, 1e9); s.hi = np.full(3, -1e9)
        if extras: s.nodes[0]['extras'] = extras
    def texture(s, f):
        u = s.up + f
        if u not in s.tex: s.tex.append(u)
        return dict(index=s.tex.index(u))
    def material(s, slot, hexv, key=None, spec=None):
        k = key or (base(slot), hexv)
        if k in s.mk: return s.mk[k]
        if spec: m = {**spec['mat']}; m = json.loads(json.dumps(m), object_hook=lambda o: {**{a: b for a, b in o.items() if a != 'tex'}, 'index': s.texture(o['tex'])['index']} if 'tex' in o else o)
        else:
            M = MATS[base(slot)]; p = dict(baseColorFactor=[*lin(hexv), 1], metallicFactor=M.get('m', 0), roughnessFactor=M.get('r', .8)); m = dict(name=f'{base(slot)}_{hexv[1:].lower()}', pbrMetallicRoughness=p)
            if M.get('map'): p['baseColorTexture'] = s.texture(f'textures/{M["map"]}.jpg')
            if M.get('png'): p['baseColorTexture'] = s.texture(f'textures/{M["png"]}.png'); m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
            if M.get('n'): m['normalTexture'] = s.texture(f'textures/{M["n"]}.jpg')
            if M.get('e'): m['emissiveFactor'] = [round(v * .6, 4) for v in lin(hexv)]
        s.mats.append(m); s.mk[k] = len(s.mats) - 1; return s.mk[k]
    def lib_mesh(s, name, way, lod):
        k = (name, way, lod)
        if k in s.lib: return s.lib[k]
        e = L.A[name]; ld = e['lods'][min(lod, len(e['lods']) - 1)]; w = e['ways'][way % len(e['ways'])]; vk = (name, lod)
        if vk not in s.libv:
            bi = len(s.bufs); s.bufs.append(dict(uri=s.up + 'library/' + ld['bin'], byteLength=ld['bytes'])); prims = []
            for p in ld['prims']:
                a = len(s.acc); big = p['n'] > 65535; sizes = [p['n'] * 12, p['n'] * 12, p['n'] * 8, p['n'] * 4, p['i'] * (4 if big else 2)]
                for j, (o, z) in enumerate(zip(p['v'], sizes)):
                    if o is None: continue
                    s.views.append(dict(buffer=bi, byteOffset=o, byteLength=z, target=34963 if j == 4 else 34962)); v = len(s.views) - 1
                    s.acc.append([dict(bufferView=v, componentType=5126, count=p['n'], type='VEC3', min=p['min'], max=p['max']), dict(bufferView=v, componentType=5126, count=p['n'], type='VEC3'), dict(bufferView=v, componentType=5126, count=p['n'], type='VEC2'), dict(bufferView=v, componentType=5121, normalized=True, count=p['n'], type='VEC4'), dict(bufferView=v, componentType=5125 if big else 5123, count=p['i'], type='SCALAR')][j])
                has = [o is not None for o in p['v']]; at = {}; q = a
                for j, nm in enumerate(('POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0')):
                    if has[j]: at[nm] = q; q += 1
                prims.append((at, q, p))
            s.libv[vk] = prims
        out = []
        for at, ix, p in s.libv[vk]: sp = e.get('specs', {}).get(p['slot']) if e.get('specs') else None; out.append(dict(attributes=at, indices=ix, material=s.material(p['slot'], None if sp else tint_of(p['slot'], w), key=('spec', sp['mat'].get('name'), e['cat']) if sp else None, spec=sp)))
        s.meshes.append(dict(name=f'{name}{"_lod1" if lod else ""}' + (f'_c{way}' if len(e['ways']) > 1 else ''), primitives=out)); s.lib[k] = len(s.meshes) - 1; return s.lib[k]
    def put(s, arr, target):
        b = arr.tobytes(); s.views.append(dict(buffer=0, byteOffset=s.off, byteLength=len(b), target=target)); s.own.append(b); s.off += len(b); pad = -s.off % 4
        if pad: s.own.append(b'\0' * pad); s.off += pad
        return len(s.views) - 1
    def group(s, name, parent=0): s.nodes.append(dict(name=name, children=[])); s.nodes[parent]['children'].append(len(s.nodes) - 1); return len(s.nodes) - 1
    def place(s, parent, name, way, lod, x, y, z, ry, sx=1., k=1., label=None, pitch=0.):
        n = dict(name=label or name, mesh=s.lib_mesh(name, way, lod), translation=[round(x, 2), round(y, 2), round(z, 2)]); a = ry % (2 * math.pi)
        if abs(pitch) > 1e-3: sa, ca, sp, cp = math.sin(a / 2), math.cos(a / 2), math.sin(pitch / 2), math.cos(pitch / 2); n['rotation'] = [round(v, 5) for v in (ca * sp, sa * cp, -sa * sp, ca * cp)]      # nose down when positive
        elif abs(a) > 1e-4: n['rotation'] = [0, round(math.sin(a / 2), 5), 0, round(math.cos(a / 2), 5)]
        if abs(sx - 1) > 1e-3 or abs(k - 1) > 1e-3: n['scale'] = [round(sx * k, 3), round(k, 3), round(k, 3)]
        s.nodes.append(n); s.nodes[parent]['children'].append(len(s.nodes) - 1); s.count += 1; e = L.A[name]; s.tris += e['lods'][min(lod, len(e['lods']) - 1)]['tris']; r = max(e['w'], e['d']); s.lo = np.minimum(s.lo, [x - r, y, z - r]); s.hi = np.maximum(s.hi, [x + r, y + e['h'] * k, z + r])
    def add_mesh(s, parent, M):
        """surfaces collected in ground.Mesh"""
        by = defaultdict(list)
        for (nm, mat, tint), b in M.m.items(): by[nm].append((mat, tint, b))
        for nm, parts in by.items():
            pr = []
            for mat, tint, (P, N, U, Cc, Ix) in parts:
                P, N, U, Cc, Ix = (np.concatenate(v) for v in (P, N, U, Cc, Ix)); n = len(P)
                if not n: continue
                P = np.round(P, 3).astype('<f4'); U = U.astype('<f4'); a = len(s.acc); lo, hi = P.min(0), P.max(0); s.lo = np.minimum(s.lo, lo); s.hi = np.maximum(s.hi, hi)
                s.acc.append(dict(bufferView=s.put(P, 34962), componentType=5126, count=n, type='VEC3', min=[float(v) for v in lo], max=[float(v) for v in hi])); at = dict(POSITION=a, NORMAL=a + 1, TEXCOORD_0=a + 2)
                s.acc.append(dict(bufferView=s.put(N.astype('<f4'), 34962), componentType=5126, count=n, type='VEC3')); s.acc.append(dict(bufferView=s.put(U, 34962), componentType=5126, count=n, type='VEC2'))
                if (Cc[:, :3] < 255).any(): s.acc.append(dict(bufferView=s.put(Cc.astype('u1'), 34962), componentType=5121, normalized=True, count=n, type='VEC4')); at['COLOR_0'] = a + 3
                big = n > 65535; ix = Ix.astype('<u4' if big else '<u2'); s.acc.append(dict(bufferView=s.put(ix, 34963), componentType=5125 if big else 5123, count=len(ix), type='SCALAR')); pr.append(dict(attributes=at, indices=len(s.acc) - 1, material=s.material(mat, tint or TINT.get(mat, '#ffffff')))); s.tris += len(ix) // 3
            if pr: s.meshes.append(dict(name=f'{s.name}_{nm}', primitives=pr)); s.nodes.append(dict(name=nm, mesh=len(s.meshes) - 1)); s.nodes[parent]['children'].append(len(s.nodes) - 1)
    def save(s):
        for n in s.nodes:
            if n.get('children') == []: del n['children']
        if s.tris == 0: return None
        os.makedirs(os.path.dirname(os.path.join(s.root, s.path)), exist_ok=True); f = os.path.join(s.root, s.path); size = 0
        if s.own:                                                        # own geometry is buffer 0, library buffers follow
            data = b''.join(s.own); bn = s.binname or os.path.basename(f)[:-5] + '.bin'; s.bufs[0] = dict(uri=bn, byteLength=len(data))
            if not s.binname: open(f[:-5] + '.bin', 'wb').write(data); size += len(data)
        else:
            s.bufs.pop(0)
            for v in s.views: v['buffer'] -= 1
        g = dict(asset=dict(version='2.0', generator='New Meridian city builder'), scene=0, scenes=[dict(name=s.name, nodes=[0])], nodes=s.nodes, meshes=s.meshes, materials=s.mats, accessors=s.acc, bufferViews=s.views, buffers=s.bufs)
        if s.tex: g['images'] = [dict(uri=u) for u in s.tex]; g['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]; g['textures'] = [dict(sampler=0, source=i) for i in range(len(s.tex))]
        t = json.dumps(g, separators=(',', ':')); open(f, 'w').write(t); size += len(t)
        return dict(file=s.path, name=s.name, bytes=size, triangles=int(s.tris), pieces=s.count, min=[r3(v) for v in s.lo], max=[r3(v) for v in s.hi])
