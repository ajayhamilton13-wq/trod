import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { useFonts } from 'expo-font';
import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as db from './src/db';
import { Detail } from './src/Detail';
import { openSettings, type StartProblem } from './src/device';
import { Home } from './src/Home';
import { Live } from './src/Live';
import * as recorder from './src/recorder';
import { color } from './src/theme';
import { Problem, useReducedMotion } from './src/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

type Screen = { name: 'home' } | { name: 'live' } | { name: 'detail'; id: number };
type Message = { text: string; settings?: boolean };

const PROBLEMS: Record<StartProblem, Message> = {
  'location-denied': { text: 'Trod needs your location to draw your route. Allow it in settings, then try again.', settings: true },
  'location-approximate': { text: 'Trod only has your rough area. Turn on "Use precise location" in settings to draw your route.', settings: true },
  'location-off': { text: "Your phone's location is turned off. Turn it on, then try again." },
};

export default function App() {
  const [fontsReady, fontError] = useFonts({ Barlow_500Medium, Barlow_600SemiBold, BarlowCondensed_600SemiBold });
  const [screen, setScreen] = useState<Screen>(() => (db.activeWalk() ? { name: 'live' } : { name: 'home' }));
  const [walks, setWalks] = useState(() => db.finishedWalks());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const slide = useRef(new Animated.Value(0)).current;

  /** Forward comes in from the right, back from the left. */
  const go = useCallback((next: Screen, from: 1 | -1) => {
    setMessage(null);
    setWalks(db.finishedWalks());
    setScreen(next);
    if (reduced) return;
    slide.setValue(from * width * 0.25);
    Animated.spring(slide, { toValue: 0, speed: 22, bounciness: 0, useNativeDriver: true }).start();
  }, [reduced, slide, width]);

  const run = useCallback(async (job: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await job();
    } catch {
      setMessage({ text: "That didn't work. Check that location is on, then try again." });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    recorder.recover()
      .then((stopped) => stopped && setMessage({ text: 'Your phone stopped recording, so this walk was paused at the last spot saved. Resume it or finish it.' }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (fontsReady || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady, fontError]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.name !== 'detail') return false; // leaves the app; a walk keeps recording
      go({ name: 'home' }, -1);
      return true;
    });
    return () => sub.remove();
  }, [screen, go]);

  if (!fontsReady && !fontError) return null;

  const buzz = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  const onStart = () => run(async () => {
    const problem = await recorder.start();
    if (problem) return setMessage(PROBLEMS[problem]);
    buzz();
    go({ name: 'live' }, 1);
  });
  const onPause = () => run(async () => { buzz(); await recorder.pause(); });
  const onResume = () => run(async () => {
    const problem = await recorder.resume();
    if (problem) return setMessage(PROBLEMS[problem]);
    buzz();
  });
  const onFinish = () => run(async () => {
    const id = await recorder.finish();
    buzz();
    if (id !== null) return go({ name: 'detail', id }, 1);
    go({ name: 'home' }, -1);
    setMessage({ text: "That walk was too short to save. Walk at least 20 steps and it'll be kept." });
  });

  const notice = message && (
    <Problem text={message.text} action={message.settings ? 'Open settings' : undefined} onAction={() => void openSettings()} />
  );
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: screen.name === 'live' ? color.ink : color.paper, overflow: 'hidden' }}>
        <Animated.View style={{ flex: 1, transform: [{ translateX: slide }] }}>
          {screen.name === 'home' && (
            <Home walks={walks} busy={busy} notice={notice} onStart={onStart} onOpen={(id) => go({ name: 'detail', id }, 1)} />
          )}
          {screen.name === 'live' && (
            <Live busy={busy} notice={notice} onPause={onPause} onResume={onResume} onFinish={onFinish} />
          )}
          {screen.name === 'detail' && (
            <Detail
              key={screen.id}
              id={screen.id}
              onBack={() => go({ name: 'home' }, -1)}
              onDelete={() => { db.deleteWalk(screen.id); go({ name: 'home' }, -1); }}
            />
          )}
        </Animated.View>
      </View>
    </SafeAreaProvider>
  );
}
