import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as db from './db';
import { syncSteps } from './recorder';
import { RouteMap } from './RouteMap';
import { color, font, gutter } from './theme';
import { activeMs, clock, count, km, pace, toSegments, type Point, type Walk } from './track';
import { Button, Figure, Stat, Txt } from './ui';

type Props = { onPause: () => void; onResume: () => void; onFinish: () => void; busy: boolean; notice: React.ReactNode };

export function Live({ onPause, onResume, onFinish, busy, notice }: Props) {
  const safe = useSafeAreaInsets();
  const [walk, setWalk] = useState<Walk | null>(() => db.activeWalk());
  const [points, setPoints] = useState<Point[]>(() => (walk ? db.pointsOf(walk.id) : []));

  // The recorder writes to the database even with the screen off, so this screen just reads it every second.
  useEffect(() => {
    const tick = () => {
      syncSteps();
      const w = db.activeWalk();
      if (!w) return;
      setWalk(w);
      setPoints((old) => (db.lastPoint(w.id)?.t === old.at(-1)?.t ? old : db.pointsOf(w.id)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [busy]);

  const segments = useMemo(() => toSegments(points), [points]);
  if (!walk) return <View style={{ flex: 1, backgroundColor: color.ink }} />;

  const paused = walk.resumed_at === null;
  const ms = activeMs(walk, Date.now());
  const status = paused ? 'Paused' : points.length ? 'Recording' : 'Looking for GPS. Go outside if you can.';
  return (
    <View style={{ flex: 1, backgroundColor: color.ink }}>
      <View style={{ flex: 1 }}><RouteMap segments={segments} live /></View>
      <View style={[styles.panel, { paddingBottom: safe.bottom + 16 }]}>
        <Txt accessibilityLiveRegion="polite" style={styles.status}>{status}</Txt>
        <Figure size={84} style={{ color: color.white }} accessibilityLabel={`Time walking ${clock(ms)}`}>{clock(ms)}</Figure>
        <View style={styles.stats}>
          <Stat onInk value={walk.steps === null ? '–' : count(walk.steps)} label="Steps" />
          <Stat onInk value={km(walk.distance_m)} label="Km" />
          <Stat onInk value={pace(ms, walk.distance_m)} label="Min per km" />
        </View>
        {walk.steps === null && (
          <Txt style={styles.hint}>Steps are off. Allow Physical activity for Trod in your phone settings to count them next time.</Txt>
        )}
        {notice}
        {paused ? (
          <View style={styles.actions}>
            <Button kind="light" label="Resume" onPress={onResume} busy={busy} style={{ flex: 1 }} />
            <Button label="Finish" onPress={onFinish} busy={busy} style={{ flex: 1 }} />
          </View>
        ) : (
          <Button kind="light" label="Pause" onPress={onPause} busy={busy} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: color.ink, paddingHorizontal: gutter, paddingTop: 18 },
  status: { color: color.onInkMuted, fontFamily: font.bold },
  stats: { flexDirection: 'row', gap: 16, marginTop: 6, marginBottom: 20 },
  hint: { color: color.onInkMuted, fontSize: 15, marginBottom: 16 },
  actions: { flexDirection: 'row', gap: 12 },
});
