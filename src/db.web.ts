// Browser preview only: sample walks kept in memory. The phone app uses db.ts.
import { metresBetween, type Point, type Walk } from './track';

let walks: Walk[] = [];
let points: Record<number, Point[]> = {};
let next = 1;
export const activeWalk = () => { const w = walks.find((x) => x.ended_at === null); return w ? { ...w } : null; };
export const getWalk = (id: number) => { const w = walks.find((x) => x.id === id); return w ? { ...w } : null; };
export const finishedWalks = () => walks.filter((w) => w.ended_at !== null).sort((a, b) => b.started_at - a.started_at);
export const pointsOf = (id: number) => points[id] ?? [];
export const lastPoint = (id: number) => points[id]?.at(-1) ?? null;
export function createWalk(now: number, countsSteps: boolean) {
  walks.push({ id: next, started_at: now, ended_at: null, active_ms: 0, resumed_at: now, distance_m: 0, steps: countsSteps ? 0 : null, last_raw: null, seg: 0 });
  points[next] = [];
  return next++;
}
export function addPoint(id: number, p: Point, metres: number) {
  points[id] = [...points[id], p];
  walks = walks.map((w) => (w.id === id ? { ...w, distance_m: w.distance_m + metres } : w));
}
export const saveWalk = (w: Walk) => { walks = walks.map((x) => (x.id === w.id ? { ...w, distance_m: x.distance_m } : x)); };
const streets: Record<number, [number, number][][]> = {};
export const streetRoute = (id: number) => streets[id] ?? null;
export const saveStreetRoute = (id: number, route: [number, number][][]) => { streets[id] = route; };
export const deleteWalk = (id: number) => { walks = walks.filter((w) => w.id !== id); delete points[id]; };

const shapes: [number, number][][] = [
  [[0, 0], [3, 1], [5, 4], [4, 8], [7, 10], [10, 8], [9, 4], [6, 1], [2, -1], [0, 0]],
  [[0, 0], [1, 5], [0, 9], [3, 12], [8, 11], [9, 7]],
  [[0, 0], [6, -1], [9, 2], [14, 1], [17, 4], [14, 7], [8, 6], [2, 3], [0, 0]],
  [[0, 0], [2, 4], [6, 5], [7, 9], [11, 12]],
];
if (!globalThis.location?.search.includes('empty')) {
  const day = 86400000;
  const now = Date.now();
  [[0, 0.2], [1, 0.7], [3, 0.28], [6, 0.3]].forEach(([ago, at], n) => {
    const t0 = Math.min(new Date(now - ago * day).setHours(0, 0, 0, 0) + at * day, now - 3600000);
    const id = createWalk(t0, true);
    let t = t0;
    shapes[n].forEach(([x, y], i) => {
      const a = shapes[n][Math.max(0, i - 1)];
      for (let k = 1; k <= 12; k++) {
        const f = k / 12;
        const p = { seg: 0, t: (t += 18000), lat: 18.0125 + (a[1] + (y - a[1]) * f + Math.sin(k + i) * 0.12) * 0.0009, lng: -76.75 + (a[0] + (x - a[0]) * f + Math.cos(k * 2 + i) * 0.12) * 0.0009 };
        const prev = lastPoint(id);
        addPoint(id, p, prev ? metresBetween(prev, p) : 0);
      }
    });
    const w = getWalk(id)!;
    saveWalk({ ...w, ended_at: t, resumed_at: null, active_ms: Math.round(w.distance_m / 1.3) * 1000, steps: Math.round(w.distance_m * 1.31) });
  });
}
