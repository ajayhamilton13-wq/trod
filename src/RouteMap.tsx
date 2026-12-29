import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { MAP_ORIGIN, mapHtml } from './mapHtml';
import { color } from './theme';

export type RouteMapProps = { segments: [number, number][][]; live?: boolean };

export function RouteMap({ segments, live = false }: RouteMapProps) {
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0); // Android can kill the map to free memory; a new key rebuilds it

  useEffect(() => {
    if (ready) web.current?.injectJavaScript(`window.setRoute(${JSON.stringify(segments)},${live});true;`);
  }, [ready, segments, live]);

  return (
    <WebView<object>
      key={attempt}
      ref={web}
      source={{ html: mapHtml, baseUrl: MAP_ORIGIN }}
      style={styles.map}
      applicationNameForUserAgent="Trod/1.0"
      onLoadEnd={() => setReady(true)}
      onRenderProcessGone={() => {
        setReady(false);
        setAttempt((n) => n + 1);
      }}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      overScrollMode="never"
      onShouldStartLoadWithRequest={({ url }) => {
        if (url === MAP_ORIGIN || url === 'about:blank') return true;
        if (url.startsWith('https://')) Linking.openURL(url).catch(() => {});
        return false;
      }}
    />
  );
}

const styles = StyleSheet.create({ map: { flex: 1, backgroundColor: color.dusk } });
