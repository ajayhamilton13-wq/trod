// Pure walking maths. No phone APIs here, so all of it is unit tested.
export type Fix = { t: number; lat: number; lng: number; acc: number | null };
export type Point = { seg: number; t: number; lat: number; lng: number };
export type Walk = {
  id: number;
  started_at: number;
  ended_at: number | null;
  active_ms: number; // walking time banked before the latest resume
  resumed_at: number | null; // null while paused or finished
  distance_m: number;
  steps: number | null; // null when the phone can't count steps
  last_raw: number | null; // last hardware step counter reading
  seg: number; // goes up on every resume, so pauses leave a gap in the route
};

const MAX_ACCURACY_M = 35; // worse fixes than this are guesses
const MAX_SPEED_MS = 8; // faster than a sprint means the GPS jumped

export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Metres to add for this fix, or null when it should be thrown away. */
export function stepForward(prev: Point | null, fix: Fix, seg: number): number | null {
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return null;
  if (fix.acc !== null && fix.acc > MAX_ACCURACY_M) return null;
  if (!prev || prev.seg !== seg) return 0;
  if (fix.t <= prev.t) return null;
  const d = metresBetween(prev, fix);
  // Standing still, GPS wanders a few metres. Ignore moves smaller than its own error.
  if (d < Math.max(4, (fix.acc ?? 10) / 2)) return null;
  if (d / ((fix.t - prev.t) / 1000) > MAX_SPEED_MS) return null;
  return d;
}

/** New steps between two hardware readings. The counter restarts at 0 when the phone reboots. */
export function newSteps(last: number | null, raw: number) {
  if (last === null) return 0;
  return raw >= last ? raw - last : raw;
}

export const activeMs = (w: Walk, now: number) =>
  w.active_ms + (w.resumed_at === null ? 0 : Math.max(0, now - w.resumed_at));

export function toSegments(points: Point[]): [number, number][][] {
  const out: [number, number][][] = [];
  let seg: number | null = null;
  for (const p of points) {
    if (p.seg !== seg) {
      out.push([]);
      seg = p.seg;
    }
    out[out.length - 1].push([p.lat, p.lng]);
  }
  return out;
}

/** The route drawn as an SVG path that fits a size x size box. */
export function routePath(points: Point[], size: number, pad = 5): string {
  if (points.length < 2) return '';
  const k = Math.cos((points[0].lat * Math.PI) / 180);
  const xy = points.map((p) => [p.lng * k, -p.lat]);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const min = (v: number[]) => v.reduce((a, b) => Math.min(a, b));
  const max = (v: number[]) => v.reduce((a, b) => Math.max(a, b));
  const [x0, y0, w, h] = [min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)];
  const scale = (size - pad * 2) / (Math.max(w, h) || 1);
  const ox = (size - w * scale) / 2;
  const oy = (size - h * scale) / 2;
  return xy
    .map(([x, y], i) => {
      const move = i === 0 || points[i].seg !== points[i - 1].seg;
      return `${move ? 'M' : 'L'}${((x - x0) * scale + ox).toFixed(1)} ${((y - y0) * scale + oy).toFixed(1)}`;
    })
    .join('');
}

/** Monday 00:00 of the week holding `now`, in the phone's own time zone. */
export function weekStart(now: number) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function weekTotals(walks: Walk[], now: number) {
  const from = weekStart(now);
  const days = [0, 0, 0, 0, 0, 0, 0];
  let steps: number | null = null;
  let ms = 0;
  for (const w of walks) {
    if (w.started_at < from || w.ended_at === null) continue;
    days[(new Date(w.started_at).getDay() + 6) % 7] += w.distance_m;
    if (w.steps !== null) steps = (steps ?? 0) + w.steps;
    ms += w.active_ms;
  }
  return { days, metres: days.reduce((a, b) => a + b, 0), steps, ms };
}

export function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}

export function duration(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

const METRES_PER_MILE = 1609.344;
export const miles = (m: number) => (m / METRES_PER_MILE).toFixed(2);
export const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

/** Minutes per mile, or a dash until there's enough distance to mean anything. */
export function pace(ms: number, metres: number) {
  if (metres < 50) return '–';
  const s = Math.round((ms / 1000 / metres) * METRES_PER_MILE);
  if (s >= 3600) return '–';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dayName(t: number, now: number) {
  const midnight = (x: number) => new Date(x).setHours(0, 0, 0, 0);
  const ago = Math.round((midnight(now) - midnight(t)) / 86400000);
  const d = new Date(t);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  if (ago < 7) return DAYS[d.getDay()];
  const date = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? date : `${date} ${d.getFullYear()}`;
}

export function timeOfDay(t: number) {
  const d = new Date(t);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
}
