import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View,
  type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { color, font } from './theme';

const useNativeDriver = true;

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

export function Txt({ style, ...rest }: TextProps) {
  return <Text style={[styles.text, style]} {...rest} />;
}

/** Condensed road-sign figures with fixed-width digits, so numbers don't jiggle as they change. */
export function Figure({ size, style, ...rest }: TextProps & { size: number }) {
  return (
    <Text
      maxFontSizeMultiplier={1.25}
      style={[styles.figure, { fontSize: size, lineHeight: Math.round(size * 1.08) }, style]}
      {...rest}
    />
  );
}

/** Presses down to 97% and springs back; a new press can interrupt the last one. */
export function Press({ style, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (toValue: number) =>
    Animated.spring(scale, { toValue, speed: 40, bounciness: toValue === 1 ? 6 : 0, useNativeDriver }).start();
  return (
    <Pressable accessibilityRole="button" onPressIn={() => to(0.97)} onPressOut={() => to(1)} {...rest}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

type ButtonProps = { label: string; onPress: () => void; kind?: 'main' | 'light' | 'plain'; busy?: boolean; style?: StyleProp<ViewStyle> };

export function Button({ label, onPress, kind = 'main', busy = false, style }: ButtonProps) {
  return (
    <View style={style}>
      <Press onPress={onPress} disabled={busy} accessibilityState={{ busy }} style={[styles.button, styles[kind]]}>
        <Text maxFontSizeMultiplier={1.4} style={[styles.buttonText, buttonText[kind]]}>{label}</Text>
      </Press>
    </View>
  );
}

const buttonText: Record<string, TextStyle> = {
  main: { color: color.white }, light: { color: color.ink }, plain: { color: color.ink },
};

/** Says what's wrong and how to fix it. Shakes once so it isn't missed. */
export function Problem({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
    if (reduced) return;
    x.setValue(0);
    Animated.sequence(
      [8, -7, 5, -3, 0].map((toValue) => Animated.timing(x, { toValue, duration: 55, useNativeDriver })),
    ).start();
  }, [text, reduced, x]);
  return (
    <Animated.View accessibilityRole="alert" style={[styles.problem, { transform: [{ translateX: x }] }]}>
      <Txt style={{ color: color.ink }}>{text}</Txt>
      {action && onAction && (
        <Press onPress={onAction} hitSlop={8} style={styles.problemAction}>
          <Text style={styles.problemActionText}>{action}</Text>
        </Press>
      )}
    </Animated.View>
  );
}

export function Stat({ value, label, onInk = false, size = 34 }: { value: string; label: string; onInk?: boolean; size?: number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1 }}>
      <Figure size={size} numberOfLines={1} adjustsFontSizeToFit style={{ color: onInk ? color.white : color.ink }}>{value}</Figure>
      <Txt style={{ color: onInk ? color.onInkMuted : color.muted, fontSize: 15 }}>{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: font.body, fontSize: 16, lineHeight: 22, color: color.ink },
  figure: { fontFamily: font.figure, color: color.ink, fontVariant: ['tabular-nums'] },
  button: { minHeight: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  main: { backgroundColor: color.route },
  light: { backgroundColor: color.white },
  plain: { backgroundColor: color.mist },
  buttonText: { fontFamily: font.bold, fontSize: 19, lineHeight: 25, textAlign: 'center' },
  problem: { backgroundColor: color.white, borderRadius: 10, padding: 14, marginBottom: 12 },
  problemAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  problemActionText: { fontFamily: font.bold, fontSize: 16, color: color.route, textDecorationLine: 'underline' },
});
