// A road network of any shape: nodes (junctions) joined by edges (polylines). Used by the maps
// built in Blender (City (New), Desert (New)) in place of the old city's fixed grid: traffic
// follows the lanes, cops route along it, jobs pick kerbside spots from it.
const CELL = 32;

export class RoadNet {
  // net: { nodes: { id: [x, z] }, edges: [{ a, b, half, lanes, traffic, kind, pts: [[x, z], ...] }] }
  constructor(net) {
    this.nodes = []; this.byId = {};
    for (const [id, [x, z]] of Object.entries(net.nodes)) {
      const n = { id, i: this.nodes.length, x, z, legs: [] };
      this.nodes.push(n); this.byId[id] = n;
    }
    this.edges = net.edges.map((e, k) => {
      const pts = e.pts.map(([x, z]) => ({ x, z }));
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
      const ed = { k, a: this.byId[e.a], b: this.byId[e.b], half: e.half, lanes: e.lanes, traffic: !!e.traffic, kind: e.kind || 'main', pts, cum, len: cum[cum.length - 1] };
      return ed;
    });
    // legs: each edge leaving a node, with its outward direction
    for (const e of this.edges) {
      const p = e.pts, n = p.length;
      const da = this._dir(p[0], p[Math.min(n - 1, 3)]), db = this._dir(p[n - 1], p[Math.max(0, n - 4)]);
      e.a.legs.push({ e, dir: 1, ox: da.x, oz: da.z });
      e.b.legs.push({ e, dir: -1, ox: db.x, oz: db.z });
    }
    for (const n of this.nodes) {
      n.tlegs = n.legs.filter((l) => l.e.traffic);
      n.light = n.tlegs.length >= 3;
      n.half = Math.max(0, ...n.legs.map((l) => l.e.half));
      // how far from the centre a car stops, and where it rejoins the lane after the junction
      n.stop = n.light ? n.half + 5.6 : n.tlegs.length >= 3 ? n.half + 4 : 4;
      n.enter = n.light ? n.half + 4 : n.tlegs.length >= 3 ? n.half + 3 : 4;
      // light phases: legs roughly along the first leg's axis go together
      if (n.light) {
        const a0 = Math.atan2(n.tlegs[0].ox, n.tlegs[0].oz);
        for (const l of n.tlegs) {
          let d = Math.abs(Math.atan2(l.ox, l.oz) - a0) % Math.PI;
          if (d > Math.PI / 2) d = Math.PI - d;
          l.phase = d < Math.PI / 4 ? 0 : 1;
        }
      }
    }
    this._grid();
    this._paths();
  }

  _dir(a, b) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; }

  _grid() {
    this.cells = new Map();
    const key = (i, j) => (i + 512) * 1024 + (j + 512);
    this._key = key;
    for (const e of this.edges) {
      for (let i = 1; i < e.pts.length; i++) {
        const a = e.pts[i - 1], b = e.pts[i], r = e.half + 2;
        const x0 = Math.floor((Math.min(a.x, b.x) - r) / CELL), x1 = Math.floor((Math.max(a.x, b.x) + r) / CELL);
        const z0 = Math.floor((Math.min(a.z, b.z) - r) / CELL), z1 = Math.floor((Math.max(a.z, b.z) + r) / CELL);
        for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
          const k = key(ix, iz); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push([e, i]);
        }
      }
    }
  }

  // all-pairs next hop (Dijkstra from every node; the networks are small)
  _paths() {
    const N = this.nodes.length;
    this.next = []; this.distTo = [];
    for (const src of this.nodes) {
      const dist = new Array(N).fill(Infinity), first = new Array(N).fill(null), done = new Array(N).fill(false);
      dist[src.i] = 0;
      for (;;) {
        let u = -1, best = Infinity;
        for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
        if (u < 0) break;
        done[u] = true;
        for (const l of this.nodes[u].legs) {
          const v = (l.dir > 0 ? l.e.b : l.e.a).i, nd = dist[u] + l.e.len;
          if (nd < dist[v]) { dist[v] = nd; first[v] = u === src.i ? l : first[u]; }
        }
      }
      this.next.push(first); this.distTo.push(dist);
    }
  }

  // the leg to take from node `from` towards node `to` (null when already there)
  hop(from, to) { return from === to ? null : this.next[from.i][to.i]; }
  other(l, n) { return l.dir > 0 ? l.e.b : l.e.a; }

  // position on an edge: s metres from the start of travel (dir 1 = a->b, -1 = b->a),
  // `off` metres to the right of travel. Returns { x, z, tx, tz } (tangent along travel)
  at(e, s, off = 0, dir = 1, out = {}) {
    const L = e.len;
    let u = dir > 0 ? s : L - s;
    u = Math.max(0, Math.min(L, u));
    const c = e.cum, p = e.pts;
    let lo = 1, hi = c.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < u) lo = m + 1; else hi = m; }
    const i = Math.max(1, lo), seg = c[i] - c[i - 1] || 1, t = (u - c[i - 1]) / seg;
    const a = p[i - 1], b = p[i];
    let tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
    if (dir < 0) { tx = -tx; tz = -tz; }
    out.x = a.x + (b.x - a.x) * t - tz * off; out.z = a.z + (b.z - a.z) * t + tx * off;
    out.tx = tx; out.tz = tz;
    return out;
  }

  // nearest point on any road: { e, s (along a->b), d, x, z, tx, tz }
  nearest(x, z, maxR = 96) {
    let best = null, bd = Infinity;
    const key = this._key;
    for (let r = 0; r * CELL <= maxR; r++) {
      const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      for (let ix = ci - r; ix <= ci + r; ix++) for (let iz = cj - r; iz <= cj + r; iz++) {
        if (Math.max(Math.abs(ix - ci), Math.abs(iz - cj)) !== r) continue;
        const c = this.cells.get(key(ix, iz)); if (!c) continue;
        for (const [e, i] of c) {
          const a = e.pts[i - 1], b = e.pts[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
          const qx = a.x + dx * t, qz = a.z + dz * t, d = Math.hypot(x - qx, z - qz);
          if (d < bd) { const l = Math.sqrt(L2); bd = d; best = { e, s: e.cum[i - 1] + l * t, d, x: qx, z: qz, tx: dx / l, tz: dz / l }; }
        }
      }
      if (best && bd < r * CELL) break;
    }
    return best;
  }

  onRoad(x, z, margin = 0) { const q = this.nearest(x, z, 48); return !!q && q.d <= q.e.half + margin; }

  nodeNear(x, z, trafficOnly = true) {
    let best = null, bd = Infinity;
    for (const n of this.nodes) {
      if (trafficOnly && !n.tlegs.length) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  randomNode(rnd = Math.random) { const t = this.nodes.filter((n) => n.tlegs.length); return t[Math.floor(rnd() * t.length)]; }
  trafficEdges() { return this._te || (this._te = this.edges.filter((e) => e.traffic)); }

  // road-following route between two points for the minimap: [[x, z], ...]
  route(px, pz, wx, wz) {
    const a = this.nodeNear(px, pz, false), b = this.nodeNear(wx, wz, false);
    const out = [[px, pz]];
    if (!a || !b || a === b || Math.hypot(px - wx, pz - wz) < 60) { out.push([wx, wz]); return out; }
    let n = a, guard = 0;
    out.push([a.x, a.z]);
    while (n !== b && guard++ < 64) {
      const l = this.hop(n, b); if (!l) break;
      const pts = l.dir > 0 ? l.e.pts : [...l.e.pts].reverse();
      for (let i = 1; i < pts.length; i += 3) out.push([pts[i].x, pts[i].z]);
      n = this.other(l, n); out.push([n.x, n.z]);
    }
    out.push([wx, wz]);
    return out;
  }
}

// traffic light: 0 green, 1 yellow, 2 red, for a leg of a lit node
export const NET_CYCLE = 22;
export function netLight(node, phase, time) {
  const t = (time + ((node.i * 7) % 11) * 2) % NET_CYCLE;
  const own = phase === 0 ? t : (t + NET_CYCLE / 2) % NET_CYCLE;
  return own < 8 ? 0 : own < 10 ? 1 : 2;
}
