// Browser preview only: pretends to walk around Kingston. The phone app uses device.ts.
import type { Fix } from './track';

let handle: (f: Fix[]) => void = () => {};
let timer: ReturnType<typeof setInterval> | undefined;
let n = 0;
export type StartProblem = 'location-denied' | 'location-approximate' | 'location-off';
export const onLocations = (h: typeof handle) => { handle = h; };
export const startSteps = () => true;
export const stopSteps = () => {};
export const readSteps = () => Math.round(1000 + n * 2.6);
export const askForLocation = async (): Promise<StartProblem | null> =>
  globalThis.location?.search.includes('denied') ? 'location-denied' : null;
export const askForExtras = async () => {};
export const canCountSteps = async () => true;
export const startLocation = async () => {
  timer = setInterval(() => {
    n += 1;
    const a = n / 14;
    handle([{ t: Date.now(), lat: 18.0125 + Math.sin(a) * 0.0006 + n * 0.00001, lng: -76.75 + Math.cos(a * 0.7) * 0.0008, acc: 6 }]);
  }, 1000);
};
export const locationRunning = async () => timer !== undefined;
export const stopLocation = async () => { clearInterval(timer); timer = undefined; };
export const openSettings = async () => {};
