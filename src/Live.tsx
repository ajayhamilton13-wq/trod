import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as db from './db';
import { syncSteps } from './recorder';
import { RouteMap } from './RouteMap';
import { color, font, gutter } from './theme';
import { activeMs, clock, count, miles, pace, smooth, toSegments, type Point, type Walk } from './track';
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

  const segments = useMemo(() => toSegments(points).map(smooth), [points]);
  if (!walk) return <View style={{ flex: 1, backgroundColor: color.night }} />;

  const paused = walk.resumed_at === null;
  const ms = activeMs(walk, Date.now());
  const status = paused ? 'Paused' : points.length ? 'Recording' : 'Looking for GPS. Go outside if you can.';
  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <View style={{ paddingTop: safe.top + 20, paddingHorizontal: gutter, paddingBottom: 14 }}>
        <Txt accessibilityLiveRegion="polite" style={styles.status}>{status}</Txt>
        <Figure size={ms < 3600000 ? 100 : 80} numberOfLines={1} adjustsFontSizeToFit style={styles.time} accessibilityLabel={`Time walking ${clock(ms)}`}>{clock(ms)}</Figure>
      </View>
      <View style={{ flex: 1 }}><RouteMap segments={segments} live /></View>
      <View style={[styles.panel, { paddingBottom: safe.bottom + 16 }]}>
        <View style={styles.stats}>
          <Stat value={walk.steps === null ? '–' : count(walk.steps)} label="Steps" />
          <Stat value={miles(walk.distance_m)} label="Miles" />
          <Stat value={pace(ms, walk.distance_m)} label="Min per mile" />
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
  status: { color: color.lamp, fontFamily: font.bold, fontSize: 17 },
  time: { letterSpacing: -3, marginLeft: -3 },
  panel: { paddingHorizontal: gutter, paddingTop: 18 },
  stats: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  hint: { color: color.muted, fontSize: 15, marginBottom: 16 },
  actions: { flexDirection: 'row', gap: 12 },
});
