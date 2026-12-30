# Trod

A walking tracker for Android: steps, walking time, distance, pace and a map of your route.
Walks are stored on the phone, with no account, server or API key. If the phone's Google backup is on, Android may include them in the owner's own backup.

## How it works
- `src/recorder.ts` starts, pauses and finishes walks. GPS updates arrive through an Android foreground service, so recording continues with the screen locked.
- `src/track.ts` holds the maths: filtering bad GPS, distance, pace, weekly totals.
- `modules/step-counter` reads the phone's hardware step counter, including in the background.
- `src/RouteMap.tsx` draws the route on OpenStreetMap. Viewing the map sends OpenStreetMap the map squares being viewed, never the walk itself.
- `src/streetMap.ts` and `src/roads.ts` move a finished walk onto the streets. Street shapes come from OpenFreeMap as map squares, and the matching happens on the phone.
- `*.web.ts(x)` files are stand-ins with sample walks, used only for `npm run web`.

## Commands
- `npm test` runs the recording tests
- `npm run web` previews the screens in a browser
- Pushing to `main` builds the APK and adds it to Releases

## Before sharing widely or publishing to a store
The APK is signed with Expo's standard development key. Make a private signing key first, and keep it in GitHub Actions secrets, not in this repository.
