import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchToStreets, readStreets, tilesFor, TILE_ZOOM, type LatLng } from '../src/roads';
import { metresBetween } from '../src/track';

// Real streets in Kingston, (c) OpenStreetMap contributors, ODbL.
const MAIN: LatLng[] = [[18.0154695, -76.7516932], [18.0153245, -76.7508409], [18.0151963, -76.7501487], [18.0150628, -76.7494636], [18.0149187, -76.7487608], [18.0147121, -76.7476492]];
const EAST: LatLng[] = [[18.0149187, -76.7487608], [18.0146641, -76.7488306], [18.0145291, -76.7488577], [18.0143831, -76.7488449], [18.0141306, -76.748718], [18.0138686, -76.7485356], [18.0134658, -76.7482604], [18.0133111, -76.7482088], [18.0131774, -76.7482126], [18.0129468, -76.7482996], [18.0127385, -76.7483891], [18.0121239, -76.7486418]];
const MID: LatLng[] = [[18.0150628, -76.7494636], [18.0148653, -76.7495096], [18.0144936, -76.749551], [18.0142717, -76.7495295], [18.0140421, -76.7494678], [18.0137156, -76.7492667], [18.0133687, -76.749028], [18.0130371, -76.7487919], [18.0129036, -76.7487019], [18.0128177, -76.7485881], [18.0127385, -76.7483891]];

// ---- a tiny map tile writer, so the reader is tested on the real format
const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) | 128, ...varint(Math.floor(n / 128))]);
const field = (id: number, body: number[]) => [...varint(id * 8 + 2), ...varint(body.length), ...body];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const zig = (n: number) => varint(n < 0 ? -n * 2 - 1 : n * 2);
function tileOf(streets: [string, LatLng[]][]) {
  const units = ([lat, lng]: LatLng) => {
    const s = Math.sin((lat * Math.PI) / 180);
    const w = 2 ** TILE_ZOOM * 4096;
    return [Math.round(((lng + 180) / 360) * w), Math.round((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w)];
  };
  const [x, y] = units(MAIN[0]).map((v) => Math.floor(v / 4096));
  const features = streets.flatMap(([, line], n) => {
    let [px, py] = [x * 4096, y * 4096];
    const step = (p: LatLng) => { const [a, b] = units(p); const o = [...zig(a - px), ...zig(b - py)]; [px, py] = [a, b]; return o; };
    const g = [...varint(9), ...step(line[0]), ...varint((line.length - 1) * 8 + 2), ...line.slice(1).flatMap(step)];
    return field(2, [...field(2, [0, n]), ...varint(24), 2, ...field(4, g)]);
  });
  const layer = [...field(1, text('transportation')), ...features, ...field(3, text('class')), ...streets.flatMap(([kind]) => field(4, field(1, text(kind)))), ...varint(40), ...varint(4096), ...varint(120), 2];
  const other = [...field(1, text('water')), ...varint(120), 2];
  return { bytes: Uint8Array.from([...field(3, other), ...field(3, layer)]), x, y };
}
const read = (s: [string, LatLng[]][]) => { const t = tileOf(s); return readStreets(t.bytes, t.x, t.y); };

const K = Math.cos((18 * Math.PI) / 180) * 111195;
const ll = ([lat, lng]: LatLng) => ({ lat, lng });
/** Points every `step` metres along a line, each pushed off by a slowly wandering GPS error. */
function walkAlong(line: LatLng[], step = 5, error = 7): LatLng[] {
  const out: LatLng[] = [];
  let left = 0;
  let n = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const d = metresBetween(ll(a), ll(b));
    for (; left < d; left += step, n++) {
      const f = left / d;
      out.push([a[0] + (b[0] - a[0]) * f + (error * Math.sin(n / 6) + 1.5 * Math.sin(n * 2.1)) / 111195, a[1] + (b[1] - a[1]) * f + (error * Math.cos(n / 9) + 1.5 * Math.cos(n * 1.7)) / K]);
    }
    left -= d;
  }
  return out;
}
/** Farthest any part of `r` gets from `line`, in metres. */
function drift(r: LatLng[], line: LatLng[]) {
  const xy = ([lat, lng]: LatLng) => [(lng + 76.75) * K, (lat - 18) * 111195];
  const q = line.map(xy);
  let worst = 0;
  for (let i = 1; i < r.length; i++) for (let f = 0; f <= 1; f += 0.25) {
    const [a, b] = [xy(r[i - 1]), xy(r[i])];
    const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    let best = Infinity;
    for (let j = 1; j < q.length; j++) {
      const [c, d] = [q[j - 1], q[j]];
      const [dx, dy] = [d[0] - c[0], d[1] - c[1]];
      const t = Math.min(1, Math.max(0, ((p[0] - c[0]) * dx + (p[1] - c[1]) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(p[0] - c[0] - dx * t, p[1] - c[1] - dy * t));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}
const length = (r: LatLng[]) => r.slice(1).reduce((s, p, i) => s + metresBetween(ll(r[i]), ll(p)), 0);

test('a wobbly walk is drawn on the streets that were walked, turn included', () => {
  const route = [...MAIN.slice(0, 4), ...EAST];
  const [drawn] = matchToStreets([walkAlong(route)], read([['tertiary', MAIN], ['minor', EAST], ['minor', MID]]));
  assert.ok(drift(walkAlong(route), route) > 6);
  assert.ok(drift(drawn, route) < 1, String(drift(drawn, route)));
  assert.ok(Math.abs(length(drawn) - length(route)) < 25, `${length(drawn)} ${length(route)}`);
});

test('streets that touch without sharing a corner still join up', () => {
  const main = MAIN.filter((p) => p[1] !== EAST[0][1]);
  const route = [...MAIN.slice(0, 4), ...EAST];
  const [drawn] = matchToStreets([walkAlong(route)], read([['tertiary', main], ['minor', EAST]]));
  assert.ok(drift(drawn, route) < 2.5, String(drift(drawn, route)));
});

test('walking up a street and back keeps the turning point', () => {
  const half = EAST.slice(0, 7);
  const [drawn] = matchToStreets([walkAlong([...half, ...half.slice(0, -1).reverse()])], read([['minor', EAST], ['tertiary', MAIN]]));
  const reached = Math.min(...drawn.map((p) => metresBetween(ll(p), ll(half[6]))));
  assert.ok(reached < 15, String(reached));
  assert.ok(drift(drawn, EAST) < 10); // it may start a few metres along the cross street
});

test('off the street, the line stays where the walker was', () => {
  const cut: LatLng[] = [EAST[4], [18.0142, -76.7478], [18.0137, -76.7473]];
  const route = [...EAST.slice(0, 5), ...cut.slice(1)];
  const [drawn] = matchToStreets([walkAlong(route, 5, 3)], read([['minor', EAST], ['tertiary', MAIN]]));
  assert.ok(metresBetween(ll(drawn.at(-1)!), ll(cut[2])) < 12);
  assert.ok(drift(drawn, route) < 14, String(drift(drawn, route)));
});

test('a path beside a road does not steal the line', () => {
  const beside = EAST.map(([a, b]): LatLng => [a, b + 5 / K]);
  const [drawn] = matchToStreets([walkAlong(EAST, 5, 4)], read([['minor', EAST], ['path', beside]]));
  assert.ok(drift(drawn, EAST) < 1, String(drift(drawn, EAST)));
});

test('no streets, tiny walks and motorways are handled', () => {
  const route = walkAlong(EAST);
  assert.ok(drift(matchToStreets([route], [])[0], EAST) < 10);
  assert.deepEqual(matchToStreets([[], [EAST[0]]], []), [[], [EAST[0]]]);
  assert.equal(read([['motorway', EAST], ['rail', MID]]).length, 0);
  assert.throws(() => readStreets(Uint8Array.from([1, 2, 3, 200]), 0, 0));
  assert.equal(tilesFor([EAST]).length, 1);
});

test('a two hour walk is matched quickly', () => {
  const lap = [...EAST, ...[...EAST].reverse()];
  const long = Array.from({ length: 14 }, () => lap).flat();
  const at = performance.now();
  matchToStreets([walkAlong(long)], read([['tertiary', MAIN], ['minor', EAST], ['minor', MID]]));
  assert.ok(performance.now() - at < 1500, String(performance.now() - at));
});
