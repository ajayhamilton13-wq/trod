import * as db from './db';
import * as device from './device';
import { activeMs, newSteps, stepForward, type Fix } from './track';

/** Runs for every batch of GPS fixes, including with the screen locked. */
export function onFixes(fixes: Fix[]) {
  const walk = db.activeWalk();
  if (!walk || walk.resumed_at === null) return;
  let prev = db.lastPoint(walk.id);
  for (const fix of fixes) {
    if (fix.t < walk.resumed_at - 5000) continue; // stale fix from before the walk
    const metres = stepForward(prev, fix, walk.seg);
    if (metres === null) continue;
    prev = { seg: walk.seg, t: fix.t, lat: fix.lat, lng: fix.lng };
    db.addPoint(walk.id, prev, metres);
  }
  syncSteps();
}
device.onLocations(onFixes);

export function syncSteps() {
  const walk = db.activeWalk();
  if (!walk || walk.resumed_at === null || walk.steps === null) return;
  device.startSteps(); // does nothing if already listening; restarts it if Android restarted the app
  const raw = device.readSteps();
  if (raw === null || raw === walk.last_raw) return;
  db.saveWalk({ ...walk, steps: walk.steps + newSteps(walk.last_raw, raw), last_raw: raw });
}

export async function start(): Promise<device.StartProblem | null> {
  if (db.activeWalk()) return null;
  const problem = await device.askForLocation();
  if (problem) return problem;
  await device.askForExtras();
  const steps = (await device.canCountSteps()) && device.startSteps();
  const id = db.createWalk(Date.now(), steps);
  try {
    await device.startLocation();
  } catch (e) {
    device.stopSteps();
    db.deleteWalk(id);
    throw e;
  }
  return null;
}

export async function pause(at = Date.now()) {
  syncSteps();
  const walk = db.activeWalk();
  if (!walk || walk.resumed_at === null) return;
  db.saveWalk({ ...walk, active_ms: activeMs(walk, at), resumed_at: null, last_raw: null });
  device.stopSteps();
  await device.stopLocation();
}

export async function resume(): Promise<device.StartProblem | null> {
  const walk = db.activeWalk();
  if (!walk || walk.resumed_at !== null) return null;
  const problem = await device.askForLocation();
  if (problem) return problem;
  await device.startLocation();
  if (walk.steps !== null) device.startSteps();
  db.saveWalk({ ...walk, resumed_at: Date.now(), last_raw: null, seg: walk.seg + 1 });
  return null;
}

/** Ends the walk. Returns its id, or null if there was nothing worth keeping. */
export async function finish() {
  await pause();
  const walk = db.activeWalk();
  if (!walk) return null;
  if (walk.distance_m < 20 && (walk.steps ?? 0) < 20) {
    db.deleteWalk(walk.id);
    return null;
  }
  db.saveWalk({ ...walk, ended_at: Date.now() });
  return walk.id;
}

/**
 * On opening the app: if a walk was running but Android stopped the tracking (phone died, force stop),
 * pause it at the last recorded spot so the clock doesn't count hours that weren't walked.
 */
export async function recover(): Promise<boolean> {
  const walk = db.activeWalk();
  if (!walk || walk.resumed_at === null || (await device.locationRunning())) return false;
  await pause(db.lastPoint(walk.id)?.t ?? walk.resumed_at);
  return true;
}
