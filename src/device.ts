import { requireOptionalNativeModule } from 'expo';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';
import type { Fix } from './track';

const TASK = 'trod-walk';

const stepCounter = requireOptionalNativeModule<{
  start(): boolean;
  stop(): void;
  latest(): number | null;
}>('StepCounter');

export const startSteps = () => stepCounter?.start() ?? false;
export const stopSteps = () => stepCounter?.stop();
export const readSteps = () => stepCounter?.latest() ?? null;

/** Must run as the app's code loads, because Android can wake the app in the background with no screen. */
export function onLocations(handle: (fixes: Fix[]) => void) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data?.locations) return;
    handle(
      data.locations.map((l) => ({
        t: Math.round(l.timestamp),
        lat: l.coords.latitude,
        lng: l.coords.longitude,
        acc: l.coords.accuracy,
      })),
    );
  });
}

export type StartProblem = 'location-denied' | 'location-approximate' | 'location-off';

export async function askForLocation(): Promise<StartProblem | null> {
  const p = await Location.requestForegroundPermissionsAsync();
  if (!p.granted) return 'location-denied';
  if (p.android?.accuracy === 'coarse') return 'location-approximate';
  if (!(await Location.hasServicesEnabledAsync())) {
    // Shows Android's own "Turn on location?" prompt. It rejects if the person says no.
    await Location.enableNetworkProviderAsync().catch(() => {});
    if (!(await Location.hasServicesEnabledAsync())) return 'location-off';
  }
  return null;
}

/** Steps and the notification are optional: a walk still records without them. */
export async function askForExtras() {
  if (Platform.OS !== 'android') return;
  const version = Number(Platform.Version);
  const wanted: Permission[] = [];
  if (version >= 29) wanted.push(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION);
  if (version >= 33) wanted.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  if (wanted.length) await PermissionsAndroid.requestMultiple(wanted);
}

export async function canCountSteps() {
  if (Platform.OS !== 'android' || !stepCounter) return false;
  if (Number(Platform.Version) < 29) return true;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION);
}

export const startLocation = () =>
  Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 3000,
    distanceInterval: 4,
    foregroundService: {
      notificationTitle: 'Recording your walk',
      notificationBody: 'Open Trod to pause or finish.',
      notificationColor: '#FFC368',
      killServiceOnDestroy: false,
    },
  });

export const locationRunning = () => Location.hasStartedLocationUpdatesAsync(TASK);

export async function stopLocation() {
  if (await locationRunning()) await Location.stopLocationUpdatesAsync(TASK);
}

export const openSettings = () => Linking.openSettings();
