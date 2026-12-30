// Lines a finished walk up with the streets. No phone APIs here, so all of it is unit tested.
import { smooth } from './track';

export type LatLng = [number, number];
/** A street as whole-number map positions, so streets from neighbouring tiles meet exactly. */
export type Street = { line: [number, number][]; cost: number };

export const TILE_ZOOM = 14;
const EXTENT = 4096;
const WORLD = 2 ** TILE_ZOOM * EXTENT; // map units around the world

const NEAR_M = 28; // a street farther away than this isn't the one being walked
const GPS_ERROR_M = 8;
const OFF_STREET_COST = 3.2; // about the same as being 20 m from a street
const SWITCH_COST = 3; // leaving or joining a street
const DETOUR_M = 5; // each extra 5 m of street needed to join two fixes costs 1
const REACH_M = 160;
const SPUR_M = 15;

const toUnits = ([lat, lng]: LatLng): [number, number] => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * WORLD, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD];
};
const toLatLng = (x: number, y: number): LatLng => {
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  return [round(lat), round((x / WORLD) * 360 - 180)];
};

/** The map tiles a walk touches, with a margin so streets just over an edge are included. */
export function tilesFor(segments: LatLng[][]): string[] {
  const seen = new Set<string>();
  for (const p of segments.flat()) {
    const [x, y] = toUnits(p);
    for (const dx of [-60, 60]) for (const dy of [-60, 60]) seen.add(`${Math.floor((x + dx) / EXTENT)}/${Math.floor((y + dy) / EXTENT)}`);
  }
  return [...seen];
}

// ---------- reading map tiles (Mapbox Vector Tile format) ----------

class Reader {
  constructor(private b: Uint8Array, public pos = 0, public end = b.length) {}
  varint() {
    let v = 0;
    let mul = 1;
    for (;;) {
      if (this.pos >= this.end) throw new Error('Damaged map tile');
      const c = this.b[this.pos++];
      v += (c & 127) * mul;
      if (c < 128) return v;
      mul *= 128;
    }
  }
  sub() {
    const n = this.varint();
    if (this.pos + n > this.end) throw new Error('Damaged map tile');
    const r = new Reader(this.b, this.pos, this.pos + n);
    this.pos += n;
    return r;
  }
  text() {
    const r = this.sub();
    let s = '';
    while (r.pos < r.end) s += String.fromCharCode(this.b[r.pos++]);
    return s;
  }
  fields(on: (field: number) => boolean) {
    while (this.pos < this.end) {
      const tag = this.varint();
      if (on(tag >>> 3)) continue;
      const wire = tag & 7;
      if (wire === 0) this.varint();
      else if (wire === 1) this.pos += 8;
      else if (wire === 2) this.sub();
      else if (wire === 5) this.pos += 4;
      else throw new Error('Damaged map tile');
    }
  }
}

const STREET_COST: Record<string, number> = {
  trunk: 0, primary: 0, secondary: 0, tertiary: 0, minor: 0, busway: 0,
  service: 0.5, track: 0.5, path: 1, // a pavement beside a road loses to the road itself
};

/** Streets and paths in one tile. x and y are the tile's place on the map. */
export function readStreets(bytes: Uint8Array, x: number, y: number): Street[] {
  const out: Street[] = [];
  const tile = new Reader(bytes);
  while (tile.pos < tile.end) {
    const tag = tile.varint();
    if (tag !== 26) throw new Error('Damaged map tile');
    const layer = tile.sub();
    let name = '';
    let extent = EXTENT;
    const keys: string[] = [];
    const values: string[] = [];
    const features: Reader[] = [];
    layer.fields((f) => {
      if (f === 1) name = layer.text();
      else if (f === 2) features.push(layer.sub());
      else if (f === 3) keys.push(layer.text());
      else if (f === 4) {
        const v = layer.sub();
        let s = '';
        v.fields((k) => (k === 1 ? ((s = v.text()), true) : false));
        values.push(s);
      } else if (f === 5) extent = layer.varint();
      else return false;
      return true;
    });
    if (name !== 'transportation') continue;
    for (const f of features) {
      let type = 0;
      let kind = '';
      let shape: Reader | null = null;
      f.fields((k) => {
        if (k === 2) {
          const t = f.sub();
          while (t.pos < t.end) {
            const key = keys[t.varint()];
            const value = values[t.varint()];
            if (key === 'class') kind = value;
          }
        } else if (k === 3) type = f.varint();
        else if (k === 4) shape = f.sub();
        else return false;
        return true;
      });
      if (type !== 2 || !shape || !(kind in STREET_COST)) continue;
      const g = shape as Reader;
      let px = 0;
      let py = 0;
      let line: [number, number][] = [];
      const signed = () => {
        const v = g.varint();
        return v % 2 ? -(v + 1) / 2 : v / 2;
      };
      const finish = () => {
        if (line.length > 1) out.push({ line, cost: STREET_COST[kind] });
        line = [];
      };
      while (g.pos < g.end) {
        const cmd = g.varint();
        if ((cmd & 7) === 7) continue;
        if ((cmd & 7) === 1) finish();
        for (let n = cmd >>> 3; n > 0; n--) {
          px += signed();
          py += signed();
          line.push([x * EXTENT + (px * EXTENT) / extent, y * EXTENT + (py * EXTENT) / extent]);
        }
      }
      finish();
    }
  }
  return out;
}

// ---------- matching ----------

type XY = [number, number];
type Edge = { a: number; b: number; len: number; cost: number };
type Spot = { edge: number; at: number; p: XY; cost: number }; // edge -1: not on a street
const far = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function project(p: XY, a: XY, b: XY) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return { t, q: [a[0] + dx * t, a[1] + dy * t] as XY };
}

class Grid {
  private cells = new Map<string, number[]>();
  constructor(private size: number) {}
  private each(a: XY, b: XY, pad: number, on: (key: string) => void) {
    const c = (v: number) => Math.floor(v / this.size);
    for (let x = c(Math.min(a[0], b[0]) - pad); x <= c(Math.max(a[0], b[0]) + pad); x++)
      for (let y = c(Math.min(a[1], b[1]) - pad); y <= c(Math.max(a[1], b[1]) + pad); y++) on(`${x},${y}`);
  }
  add(id: number, a: XY, b: XY) {
    this.each(a, b, 0, (k) => {
      const cell = this.cells.get(k);
      if (cell) cell.push(id);
      else this.cells.set(k, [id]);
    });
  }
  near(p: XY, r: number) {
    const ids = new Set<number>();
    this.each(p, p, r, (k) => this.cells.get(k)?.forEach((i) => ids.add(i)));
    return ids;
  }
}

/** Joins the streets into a network that can be followed from one to the next. */
function network(streets: Street[], metres: (u: [number, number]) => XY) {
  const nodes: XY[] = [];
  const ids = new Map<string, number>();
  const node = (u: [number, number]) => {
    const key = `${u[0]},${u[1]}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = nodes.push(metres(u)) - 1;
      ids.set(key, id);
    }
    return id;
  };
  const raw: { a: number; b: number; cost: number }[] = [];
  const ends = new Set<number>();
  const known = new Set<string>();
  for (const s of streets) {
    const line = s.line.map(node);
    ends.add(line[0]).add(line[line.length - 1]);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (a === b || known.has(key)) continue;
      known.add(key);
      raw.push({ a, b, cost: s.cost });
    }
  }
  const grid = new Grid(50);
  raw.forEach((e, i) => grid.add(i, nodes[e.a], nodes[e.b]));
  // Side streets often stop on another street without a shared corner. Add the corner.
  const cuts = new Map<number, { t: number; id: number }[]>();
  for (const id of ends) {
    for (const i of grid.near(nodes[id], 1.5)) {
      const e = raw[i];
      if (e.a === id || e.b === id) continue;
      const { t, q } = project(nodes[id], nodes[e.a], nodes[e.b]);
      if (far(q, nodes[id]) <= 1.5) cuts.set(i, [...(cuts.get(i) ?? []), { t, id }]);
    }
  }
  const edges: Edge[] = [];
  const links: number[][] = nodes.map(() => []);
  const index = new Grid(50);
  raw.forEach((e, i) => {
    const stops = [e.a, ...(cuts.get(i) ?? []).sort((x, y) => x.t - y.t).map((c) => c.id), e.b];
    for (let k = 1; k < stops.length; k++) {
      const [a, b] = [stops[k - 1], stops[k]];
      if (a === b) continue;
      const id = edges.push({ a, b, len: far(nodes[a], nodes[b]), cost: e.cost }) - 1;
      links[a].push(id);
      links[b].push(id);
      index.add(id, nodes[a], nodes[b]);
    }
  });
  return { nodes, edges, links, index };
}

/** One stretch of a walk, moved onto the streets where it was on one. */
function matchOne(route: LatLng[], streets: Street[]): LatLng[] {
  if (route.length < 2) return route;
  const units = route.map(toUnits);
  const [ox, oy] = units[0];
  const scale = (Math.cos((route[0][0] * Math.PI) / 180) * 40075016.7) / WORLD;
  const metres = (u: [number, number]): XY => [(u[0] - ox) * scale, (u[1] - oy) * scale];
  const back = (p: XY) => toLatLng(p[0] / scale + ox, p[1] / scale + oy);
  const all = units.map(metres);
  const fixes = all.filter(((last: XY | null) => (p: XY, i: number) => {
    if (last && i < all.length - 1 && far(last, p) < 8) return false;
    last = p;
    return true;
  })(null));
  const { nodes, edges, links, index } = network(streets, metres);

  // Shortest way along the streets from one corner to the others nearby.
  const reached = new Map<number, Map<number, { d: number; from: number }>>();
  const reach = (start: number) => {
    let done = reached.get(start);
    if (done) return done;
    done = new Map();
    const open = new Map([[start, { d: 0, from: -1 }]]);
    while (open.size) {
      let best = -1;
      let bestD = Infinity;
      for (const [n, v] of open) if (v.d < bestD) [best, bestD] = [n, v.d];
      done.set(best, open.get(best)!);
      open.delete(best);
      for (const l of links[best]) {
        const e = edges[l];
        const to = e.a === best ? e.b : e.a;
        const d = bestD + e.len;
        if (d > REACH_M || done.has(to) || (open.get(to)?.d ?? Infinity) <= d) continue;
        open.set(to, { d, from: best });
      }
    }
    reached.set(start, done);
    return done;
  };
  const between = (s: Spot, t: Spot): { d: number; via: number[] } | null => {
    const [e, f] = [edges[s.edge], edges[t.edge]];
    if (s.edge === t.edge) return { d: Math.abs(s.at - t.at) * e.len, via: [] };
    let best: { d: number; out: number; into: number } | null = null;
    for (const [out, d1] of [[e.a, s.at * e.len], [e.b, (1 - s.at) * e.len]])
      for (const [into, d2] of [[f.a, t.at * f.len], [f.b, (1 - t.at) * f.len]]) {
        const mid = reach(out).get(into);
        if (mid && d1 + mid.d + d2 < (best?.d ?? Infinity)) best = { d: d1 + mid.d + d2, out, into };
      }
    if (!best) return null;
    const via: number[] = [];
    for (let n = best.into; n !== -1; n = reach(best.out).get(n)!.from) via.unshift(n);
    return { d: best.d, via };
  };

  const spots = fixes.map((p) => {
    const near: Spot[] = [];
    for (const i of index.near(p, NEAR_M)) {
      const e = edges[i];
      const { t, q } = project(p, nodes[e.a], nodes[e.b]);
      const d = far(p, q);
      if (d <= NEAR_M) near.push({ edge: i, at: t, p: q, cost: (d / GPS_ERROR_M) ** 2 / 2 + e.cost });
    }
    near.sort((a, b) => a.cost - b.cost);
    return [...near.slice(0, 6), { edge: -1, at: 0, p, cost: OFF_STREET_COST }];
  });

  // Viterbi: the cheapest story for the whole walk, not the nearest street at each moment.
  let score = spots[0].map((s) => s.cost);
  const cameFrom: number[][] = [[]];
  for (let i = 1; i < spots.length; i++) {
    const straight = far(fixes[i - 1], fixes[i]);
    const from: number[] = [];
    score = spots[i].map((t, n) => {
      let best = Infinity;
      spots[i - 1].forEach((s, k) => {
        let c = score[k] + t.cost;
        if (c >= best) return;
        if ((s.edge < 0) !== (t.edge < 0)) c += SWITCH_COST;
        else if (s.edge >= 0) {
          const r = between(s, t);
          if (!r) return;
          c += Math.abs(r.d - straight) / DETOUR_M;
        }
        if (c < best) [best, from[n]] = [c, k];
      });
      return best;
    });
    cameFrom.push(from);
  }
  const path: Spot[] = [];
  for (let i = spots.length - 1, k = score.indexOf(Math.min(...score)); i >= 0; k = cameFrom[i][k], i--) path.unshift(spots[i][k]);

  // Draw corner to corner. Bends come from the street's own shape.
  const out: { p: XY; node: number }[] = [];
  let tip: XY | null = null; // how far down a street we got since the last corner
  const corner = (id: number) => {
    const last = out[out.length - 1];
    const p = nodes[id];
    if (last?.node === id) {
      if (tip && far(tip, p) > SPUR_M) out.push({ p: tip, node: -1 }, { p, node: id });
    } else if (out[out.length - 2]?.node === id && far(last.p, p) < SPUR_M) out.pop(); // GPS wobble into a side street
    else out.push({ p, node: id });
    tip = null;
  };
  let loose: XY[] = [];
  const settle = (end?: XY) => {
    if (!loose.length) return;
    const run = [...(out.length ? [out[out.length - 1].p] : []), ...loose, ...(end ? [end] : [])];
    smooth(run.map(back)).forEach((q) => out.push({ p: metres(toUnits(q)), node: -1 }));
    loose = [];
  };
  path.forEach((s, i) => {
    const prev = path[i - 1];
    if (s.edge < 0) {
      if (prev && prev.edge >= 0) out.push({ p: prev.p, node: -1 });
      loose.push(s.p);
      return;
    }
    if (!prev || prev.edge < 0) {
      settle(s.p);
      out.push({ p: s.p, node: -1 });
    } else {
      between(prev, s)!.via.forEach(corner);
      const last = out[out.length - 1].p;
      if (!tip || far(s.p, last) > far(tip, last)) tip = s.p;
    }
    if (i === path.length - 1) out.push({ p: s.p, node: -1 });
  });
  settle();
  return out.filter((q, i) => !i || far(q.p, out[i - 1].p) > 0.05).map((q) => back(q.p));
}

export const matchToStreets = (segments: LatLng[][], streets: Street[]) => segments.map((s) => matchOne(s, streets));
