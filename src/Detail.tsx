import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as db from './db';
import { RouteMap } from './RouteMap';
import { lockToStreets } from './streetMap';
import { color, gutter } from './theme';
import { clock, count, dayName, miles, pace, smooth, timeOfDay, toSegments } from './track';
import { Button, Figure, Stat, Txt } from './ui';

export function Detail({ id, onBack, onDelete }: { id: number; onBack: () => void; onDelete: () => void }) {
  const safe = useSafeAreaInsets();
  const walk = useMemo(() => db.getWalk(id), [id]);
  const recorded = useMemo(() => toSegments(db.pointsOf(id)), [id]);
  const [onStreets, setOnStreets] = useState(() => db.streetRoute(id));
  const [failed, setFailed] = useState(false);
  const segments = useMemo(() => onStreets ?? recorded.map(smooth), [onStreets, recorded]);

  // Done once per walk, then kept. Older walks get it the first time they're opened.
  useEffect(() => {
    if (onStreets || !recorded.length) return;
    let open = true;
    lockToStreets(recorded)
      .then((route) => {
        db.saveStreetRoute(id, route);
        if (open) setOnStreets(route);
      })
      .catch(() => open && setFailed(true));
    return () => { open = false; };
  }, [id, onStreets, recorded]);
  const [asking, setAsking] = useState(false);
  if (!walk) return <View style={{ flex: 1, backgroundColor: color.night }} />;
  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <View style={{ flex: 1, backgroundColor: color.dusk }}>
        {segments.length ? (
          <RouteMap segments={segments} />
        ) : (
          <View style={styles.noRoute}><Txt style={{ textAlign: 'center' }}>No route for this walk. GPS never got a clear signal, but your time and steps were saved.</Txt></View>
        )}
      </View>
      <View style={[styles.panel, { paddingBottom: safe.bottom + 16 }]}>
        <Txt style={{ color: color.muted }}>{dayName(walk.started_at, Date.now())}, {timeOfDay(walk.started_at)}</Txt>
        {recorded.length > 0 && !onStreets && (
          <Txt accessibilityLiveRegion="polite" style={{ color: color.muted }}>
            {failed ? "Couldn't load the streets, so this is your GPS line. Open this walk again with data on." : 'Lining your route up with the streets…'}
          </Txt>
        )}
        <Figure size={52} accessibilityRole="header">{miles(walk.distance_m)} miles</Figure>
        <View style={styles.stats}>
          <Stat value={walk.steps === null ? '–' : count(walk.steps)} label="Steps" />
          <Stat value={clock(walk.active_ms)} label="Time" />
          <Stat value={pace(walk.active_ms, walk.distance_m)} label="Min per mile" />
        </View>
        {asking && <Txt style={{ marginBottom: 12 }}>Delete this walk? You can't undo this.</Txt>}
        <View style={styles.actions}>
          <Button kind="plain" label={asking ? 'Keep walk' : 'Delete'} onPress={() => setAsking(!asking)} style={{ flex: 1 }} />
          <Button label={asking ? 'Delete walk' : 'Done'} onPress={asking ? onDelete : onBack} style={{ flex: asking ? 1 : 2 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: gutter, paddingTop: 18 },
  stats: { flexDirection: 'row', gap: 16, marginTop: 8, marginBottom: 22 },
  actions: { flexDirection: 'row', gap: 12 },
  noRoute: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
});
