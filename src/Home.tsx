import { memo, useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import * as db from './db';
import { color, font, gutter } from './theme';
import { count, dayName, duration, km, routePath, timeOfDay, weekTotals, type Walk } from './track';
import { Button, Figure, Press, Txt } from './ui';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BAR = 76;

function Week({ walks, now }: { walks: Walk[]; now: number }) {
  const week = weekTotals(walks, now);
  const most = Math.max(...week.days, 1);
  const today = (new Date(now).getDay() + 6) % 7;
  const spoken = week.days.map((m, i) => (m ? `${NAMES[i]} ${km(m)} km` : '')).filter(Boolean).join(', ');
  return (
    <View style={styles.week}>
      <Figure size={50} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{km(week.metres)} km this week</Figure>
      <Txt style={{ color: color.muted }}>
        {week.ms === 0
          ? 'No walks yet this week.'
          : `${week.steps === null ? 'Walking' : `${count(week.steps)} steps`} ${week.steps === null ? 'for' : 'in'} ${duration(week.ms)}`}
      </Txt>
      <View accessible accessibilityLabel={spoken || 'No distance this week'} style={styles.bars}>
        {week.days.map((m, i) => (
          <View key={i} style={styles.day}>
            <View style={[styles.bar, { height: m ? Math.max(6, (m / most) * BAR) : 3, backgroundColor: m ? color.ink : color.mist }]} />
            <Txt style={[styles.letter, i === today && { color: color.ink, fontFamily: font.bold }]}>{LETTERS[i]}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const Row = memo(function Row({ walk, now, onOpen }: { walk: Walk; now: number; onOpen: (id: number) => void }) {
  const path = useMemo(() => routePath(db.pointsOf(walk.id), 64), [walk.id]);
  const when = `${dayName(walk.started_at, now)}, ${timeOfDay(walk.started_at)}`;
  const detail = `${duration(walk.active_ms)}${walk.steps === null ? '' : `, ${count(walk.steps)} steps`}`;
  return (
    <Press onPress={() => onOpen(walk.id)} accessibilityLabel={`${when}. ${km(walk.distance_m)} km, ${detail}`} style={styles.row}>
      <Svg width={64} height={64}>
        <Path d={path || 'M32 32h.01'} stroke={color.route} strokeWidth={path ? 3.5 : 9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: font.bold, fontSize: 17 }}>{when}</Txt>
        <Txt style={{ color: color.muted }}>{detail}</Txt>
      </View>
      <Figure size={28}>{km(walk.distance_m)} km</Figure>
    </Press>
  );
});

type Props = { walks: Walk[]; onOpen: (id: number) => void; onStart: () => void; busy: boolean; notice: React.ReactNode };

export function Home({ walks, onOpen, onStart, busy, notice }: Props) {
  const safe = useSafeAreaInsets();
  const now = Date.now();
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <FlatList
        data={walks}
        keyExtractor={(w) => String(w.id)}
        renderItem={({ item }) => <Row walk={item} now={now} onOpen={onOpen} />}
        ListHeaderComponent={<Week walks={walks} now={now} />}
        ListEmptyComponent={
          <Txt style={styles.empty}>Press Start walk and put your phone in your pocket. Your route, steps and time will be saved here.</Txt>
        }
        contentContainerStyle={{ paddingTop: safe.top + 24, paddingHorizontal: gutter, paddingBottom: 24 }}
      />
      <View style={[styles.dock, { paddingBottom: safe.bottom + 16 }]}>
        {notice}
        <Button label={busy ? 'Starting…' : 'Start walk'} onPress={onStart} busy={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { paddingBottom: 28 },
  bars: { flexDirection: 'row', gap: 8, marginTop: 24, alignItems: 'flex-end', height: BAR + 28 },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  bar: { alignSelf: 'stretch', borderRadius: 3 },
  letter: { fontSize: 14, lineHeight: 20, color: color.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: color.mist },
  empty: { paddingTop: 20, borderTopWidth: 1, borderTopColor: color.mist, color: color.muted, maxWidth: 420 },
  dock: { paddingHorizontal: gutter, paddingTop: 12, backgroundColor: color.paper, borderTopWidth: 1, borderTopColor: color.mist },
});
