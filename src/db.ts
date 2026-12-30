import { openDatabaseSync } from 'expo-sqlite';
import type { Point, Walk } from './track';

const db = openDatabaseSync('trod.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS walks (
    id INTEGER PRIMARY KEY,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    active_ms INTEGER NOT NULL DEFAULT 0,
    resumed_at INTEGER,
    distance_m REAL NOT NULL DEFAULT 0,
    steps INTEGER,
    last_raw INTEGER,
    seg INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_walk ON walks ((1)) WHERE ended_at IS NULL;
  CREATE TABLE IF NOT EXISTS points (
    walk_id INTEGER NOT NULL REFERENCES walks(id) ON DELETE CASCADE,
    seg INTEGER NOT NULL,
    t INTEGER NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL
  );
  CREATE INDEX IF NOT EXISTS points_by_walk ON points (walk_id, t);
`);

// Added in 1.2: the route after it was lined up with the streets, or null until that's done.
if (!db.getAllSync<{ name: string }>('PRAGMA table_info(walks)').some((c) => c.name === 'streets')) {
  db.execSync('ALTER TABLE walks ADD COLUMN streets TEXT');
}

export const activeWalk = () => db.getFirstSync<Walk>('SELECT * FROM walks WHERE ended_at IS NULL');
export const getWalk = (id: number) => db.getFirstSync<Walk>('SELECT * FROM walks WHERE id = ?', id);
export const finishedWalks = () =>
  db.getAllSync<Walk>('SELECT * FROM walks WHERE ended_at IS NOT NULL ORDER BY started_at DESC');
export const pointsOf = (id: number) =>
  db.getAllSync<Point>('SELECT seg, t, lat, lng FROM points WHERE walk_id = ? ORDER BY t', id);
export const lastPoint = (id: number) =>
  db.getFirstSync<Point>('SELECT seg, t, lat, lng FROM points WHERE walk_id = ? ORDER BY t DESC LIMIT 1', id);

export const createWalk = (now: number, countsSteps: boolean) =>
  db.runSync('INSERT INTO walks (started_at, resumed_at, steps) VALUES (?, ?, ?)', now, now, countsSteps ? 0 : null)
    .lastInsertRowId;

export function addPoint(id: number, p: Point, metres: number) {
  db.withTransactionSync(() => {
    db.runSync('INSERT INTO points (walk_id, seg, t, lat, lng) VALUES (?, ?, ?, ?, ?)', id, p.seg, p.t, p.lat, p.lng);
    db.runSync('UPDATE walks SET distance_m = distance_m + ? WHERE id = ?', metres, id);
  });
}

export function saveWalk(w: Walk) {
  db.runSync(
    'UPDATE walks SET ended_at = ?, active_ms = ?, resumed_at = ?, steps = ?, last_raw = ?, seg = ? WHERE id = ?',
    w.ended_at, w.active_ms, w.resumed_at, w.steps, w.last_raw, w.seg, w.id,
  );
}

export function streetRoute(id: number): [number, number][][] | null {
  const row = db.getFirstSync<{ streets: string | null }>('SELECT streets FROM walks WHERE id = ?', id);
  return row?.streets ? JSON.parse(row.streets) : null;
}
export const saveStreetRoute = (id: number, route: [number, number][][]) =>
  void db.runSync('UPDATE walks SET streets = ? WHERE id = ?', JSON.stringify(route), id);

export const deleteWalk = (id: number) => void db.runSync('DELETE FROM walks WHERE id = ?', id);
