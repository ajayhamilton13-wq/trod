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

/** Heavy figures with fixed-width digits, so numbers don't jiggle as they change. */
export function Figure({ size, style, ...rest }: TextProps & { size: number }) {
  return (
    <Text
      maxFontSizeMultiplier={1.25}
      style={[styles.figure, { fontSize: size, lineHeight: Math.round(size * 1.12) }, style]}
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
  main: { color: color.night }, light: { color: color.night }, plain: { color: color.text },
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
      <Txt>{text}</Txt>
      {action && onAction && (
        <Press onPress={onAction} hitSlop={8} style={styles.problemAction}>
          <Text style={styles.problemActionText}>{action}</Text>
        </Press>
      )}
    </Animated.View>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1 }}>
      <Figure size={30} numberOfLines={1} adjustsFontSizeToFit>{value}</Figure>
      <Txt style={{ color: color.muted }}>{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: font.body, fontSize: 16, lineHeight: 22, color: color.text },
  figure: { fontFamily: font.figure, color: color.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  button: { minHeight: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  main: { backgroundColor: color.lamp },
  light: { backgroundColor: color.text },
  plain: { backgroundColor: color.roof },
  buttonText: { fontFamily: font.bold, fontSize: 19, lineHeight: 25, textAlign: 'center' },
  problem: { backgroundColor: color.roof, borderRadius: 12, padding: 14, marginBottom: 12 },
  problemAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  problemActionText: { fontFamily: font.bold, fontSize: 16, color: color.lamp, textDecorationLine: 'underline' },
});
