import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import * as db from '../src/db';
import * as rec from '../src/recorder';
import * as T from '../src/track';
import { phone } from './fake-device';

const T0 = new Date(2026, 11, 28, 7, 0, 0).getTime(); // a Monday
const LAT = 18.0179;
const LNG = -76.7447;
const metre = 1 / 111195;
const fix = (metres: number, acc = 8): T.Fix => ({ t: Date.now(), lat: LAT + metres * metre, lng: LNG, acc });
const wait = (s: number) => mock.timers.tick(s * 1000);

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: T0 });
  Object.assign(phone, { raw: 5000, listening: false, gps: false, problem: null, steps: true, failStart: false });
});
afterEach(() => {
  mock.timers.reset();
  const a = db.activeWalk();
  if (a) db.deleteWalk(a.id);
  db.finishedWalks().forEach((w) => db.deleteWalk(w.id));
});

/** Walk north at 1.25 m/s with 1.6 steps a second. */
function walk(from: number, seconds: number) {
  for (let s = 5; s <= seconds; s += 5) {
    wait(5);
    phone.raw! += 8;
    rec.onFixes([fix(from + s * 1.25)]);
  }
}

test('a full walk: steps, distance and time', async () => {
  assert.equal(await rec.start(), null);
  rec.onFixes([fix(0)]);
  walk(0, 600);
  const id = (await rec.finish())!;
  const w = db.getWalk(id)!;
  assert.equal(w.steps, 960);
  assert.ok(Math.abs(w.distance_m - 750) < 5, String(w.distance_m));
  assert.equal(w.active_ms, 600_000);
  assert.equal(db.activeWalk(), null);
  assert.equal(phone.gps, false);
});

test('pausing leaves out time, steps and distance', async () => {
  await rec.start();
  rec.onFixes([fix(0)]);
  walk(0, 100);
  await rec.pause();
  wait(3600);
  phone.raw! += 4000;
  await rec.resume();
  rec.syncSteps();
  rec.onFixes([fix(2000)]);
  walk(2000, 100);
  const w = db.getWalk((await rec.finish())!)!;
  assert.equal(w.active_ms, 200_000);
  assert.equal(w.steps, 320);
  assert.ok(Math.abs(w.distance_m - 250) < 3, String(w.distance_m));
  assert.equal(T.toSegments(db.pointsOf(w.id)).length, 2);
});

test('steps survive Android restarting the app mid-walk', async () => {
  await rec.start();
  rec.onFixes([fix(0)]);
  walk(0, 60);
  phone.listening = false; // process killed
  wait(60);
  phone.raw! += 100;
  rec.onFixes([fix(150)]);
  assert.equal(db.activeWalk()!.steps, 96 + 100);
});

test('a phone reboot does not make steps negative', () => {
  assert.equal(T.newSteps(9000, 40), 40);
});

test('standing still does not add distance, and GPS jumps are ignored', async () => {
  await rec.start();
  rec.onFixes([fix(0)]);
  for (const m of [2, -3, 1, 3, -2]) { wait(5); rec.onFixes([fix(m)]); }
  wait(5);
  rec.onFixes([fix(900)]); // 180 m/s
  wait(5);
  rec.onFixes([fix(30, 80)]); // poor accuracy
  assert.equal(db.activeWalk()!.distance_m, 0);
});

test('a dead phone does not add hours to the walk', async () => {
  await rec.start();
  rec.onFixes([fix(0)]);
  walk(0, 120);
  phone.gps = false;
  wait(8 * 3600);
  assert.equal(await rec.recover(), true);
  const w = db.activeWalk()!;
  assert.equal(w.resumed_at, null);
  assert.equal(w.active_ms, 120_000);
  assert.equal(await rec.recover(), false);
});

test('permission problems and failed starts leave no half-made walk', async () => {
  phone.problem = 'location-denied';
  assert.equal(await rec.start(), 'location-denied');
  assert.equal(db.activeWalk(), null);
  phone.problem = null;
  phone.failStart = true;
  await assert.rejects(rec.start());
  assert.equal(db.activeWalk(), null);
});

test('walks without step permission record steps as unknown, not zero', async () => {
  phone.steps = false;
  await rec.start();
  rec.onFixes([fix(0)]);
  walk(0, 60);
  assert.equal(db.getWalk((await rec.finish())!)!.steps, null);
});

test('starting and finishing straight away saves nothing', async () => {
  await rec.start();
  assert.equal(await rec.finish(), null);
  assert.equal(db.finishedWalks().length, 0);
});

test('only one walk can be active, and deleting removes its route', async () => {
  await rec.start();
  assert.throws(() => db.createWalk(Date.now(), true));
  rec.onFixes([fix(0)]);
  walk(0, 60);
  const id = (await rec.finish())!;
  db.deleteWalk(id);
  assert.equal(db.pointsOf(id).length, 0);
});

test('formatting', () => {
  assert.equal(T.clock(59_000), '00:59');
  assert.equal(T.clock(3_725_000), '1:02:05');
  assert.equal(T.duration(3_600_000), '1 h');
  assert.equal(T.duration(5_400_000), '1 h 30 min');
  assert.equal(T.count(1234567), '1,234,567');
  assert.equal(T.count(950), '950');
  assert.equal(T.pace(1_200_000, 1609.344), '20:00');
  assert.equal(T.miles(1609.344), '1.00');
  assert.equal(T.miles(5000), '3.11');
  assert.equal(T.pace(600_000, 10), '–');
  assert.equal(T.dayName(T0 - 86400000, T0), 'Yesterday');
  assert.equal(new Date(T.weekStart(T0 + 6 * 86400000)).getTime(), new Date(2026, 11, 28).getTime());
  assert.equal(T.timeOfDay(T0), '7:00 am');
});
