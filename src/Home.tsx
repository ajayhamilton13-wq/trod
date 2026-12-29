import { memo, useMemo } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import * as db from './db';
import { color, font, gutter } from './theme';
import { count, dayName, duration, miles, routePath, timeOfDay, weekTotals, type Walk } from './track';
import { Button, Figure, Press, Txt } from './ui';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const GROUND = 200;

/** One streetlight a day. Days with a walk are lit, and the longer the walk, the taller the light. */
function Lights({ days, today }: { days: number[]; today: number }) {
  const { width } = useWindowDimensions();
  const most = Math.max(...days, 1);
  const spoken = days.map((m, i) => (m ? `${NAMES[i]} ${miles(m)} miles` : '')).filter(Boolean).join(', ');
  const lights = days.map((m, i) => ({ x: 31 + i * 51, top: m ? 106 - (m / most) * 66 : 122, lit: m > 0 }));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken || 'No walks yet this week'}>
      <Svg width={width} height={(width * 236) / 390} viewBox="0 0 390 236">
        <Path fill={color.roof} d="M0 200V184H38V164H82V188H140V172H178V190H236V160H284V184H330V170H390V200Z" />
        {lights.map(({ x, top, lit }) => lit && (
          <Path key={x} fill={color.lamp} opacity={0.28} d={`M${x + 17} ${top + 8}L${x - 10} ${GROUND}H${x + 45}Z`} />
        ))}
        <Rect x={0} y={GROUND} width={390} height={36} fill={color.night} />
        {lights.map(({ x, top, lit }, i) => (
          <G key={x}>
            <Path fill="none" stroke={color.post} strokeWidth={4} strokeLinecap="round" d={`M${x} ${GROUND - 2}V${top + 6}Q${x} ${top - 2} ${x + 16} ${top}`} />
            <Circle cx={x + 18} cy={top + 4} r={lit ? 9 : 6} fill={lit ? color.lamp : color.dusk} stroke={lit ? color.lamp : color.post} strokeWidth={lit ? 0 : 3} />
            <SvgText x={x + 8} y={224} textAnchor="middle" fontFamily={font.bold} fontSize={16} fill={i === today ? color.lamp : color.text}>{LETTERS[i]}</SvgText>
          </G>
        ))}
      </Svg>
    </View>
  );
}

function Week({ walks, now }: { walks: Walk[]; now: number }) {
  const week = weekTotals(walks, now);
  const { width } = useWindowDimensions();
  const headline = Math.min(36, width * 0.086); // keeps the sentence on two lines on small phones
  const summary = week.steps === null ? `Walking for ${duration(week.ms)}` : `${count(week.steps)} steps in ${duration(week.ms)}`;
  return (
    <View style={styles.week}>
      <View style={{ paddingHorizontal: gutter }}>
        {week.ms === 0 ? (
          <Figure size={headline} accessibilityRole="header">No walks yet{'\n'}this week</Figure>
        ) : (
          <Figure size={headline} accessibilityRole="header">You walked{'\n'}{miles(week.metres)} miles this week</Figure>
        )}
        <Txt style={styles.summary}>{week.ms === 0 ? 'Each day you walk lights up a streetlight.' : summary}</Txt>
      </View>
      <Lights days={week.days} today={(new Date(now).getDay() + 6) % 7} />
    </View>
  );
}

const Row = memo(function Row({ walk, now, onOpen }: { walk: Walk; now: number; onOpen: (id: number) => void }) {
  const path = useMemo(() => routePath(db.pointsOf(walk.id), 48), [walk.id]);
  const when = `${dayName(walk.started_at, now)}, ${timeOfDay(walk.started_at)}`;
  const detail = `${duration(walk.active_ms)}${walk.steps === null ? '' : `, ${count(walk.steps)} steps`}`;
  return (
    <Press onPress={() => onOpen(walk.id)} accessibilityLabel={`${when}. ${miles(walk.distance_m)} miles, ${detail}`} style={styles.row}>
      <Svg width={48} height={48}>
        <Path d={path || 'M24 24h.01'} stroke={color.lamp} strokeWidth={path ? 3.5 : 9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: font.bold, fontSize: 17 }}>{when}</Txt>
        <Txt style={{ color: color.muted }}>{detail}</Txt>
      </View>
      <Figure size={20}>{miles(walk.distance_m)} mi</Figure>
    </Press>
  );
});

type Props = { walks: Walk[]; onOpen: (id: number) => void; onStart: () => void; busy: boolean; notice: React.ReactNode };

export function Home({ walks, onOpen, onStart, busy, notice }: Props) {
  const safe = useSafeAreaInsets();
  const now = Date.now();
  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <FlatList
        data={walks}
        keyExtractor={(w) => String(w.id)}
        renderItem={({ item }) => <Row walk={item} now={now} onOpen={onOpen} />}
        ListHeaderComponent={<Week walks={walks} now={now} />}
        ListEmptyComponent={
          <Txt style={styles.empty}>Press Start walk and put your phone in your pocket. Your route, steps and time will be saved here.</Txt>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponentStyle={{ backgroundColor: color.dusk, paddingTop: safe.top + 24 }}
        style={{ backgroundColor: color.night }}
      />
      <View style={[styles.dock, { paddingBottom: safe.bottom + 16 }]}>
        {notice}
        <Button label={busy ? 'Starting…' : 'Start walk'} onPress={onStart} busy={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { gap: 4 },
  summary: { color: color.muted, fontSize: 17, lineHeight: 23, marginTop: 8 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 78, marginHorizontal: gutter,
    borderBottomWidth: 1, borderBottomColor: color.line,
  },
  empty: { padding: gutter, color: color.muted, maxWidth: 440 },
  dock: { paddingHorizontal: gutter, paddingTop: 12, backgroundColor: color.night },
});
