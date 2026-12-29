// Browser preview only. The phone app uses RouteMap.tsx.
import { createElement, useEffect, useRef, useState } from 'react';
import { mapHtml } from './mapHtml';
import type { RouteMapProps } from './RouteMap';

export function RouteMap({ segments, live = false }: RouteMapProps) {
  const frame = useRef<any>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.setRoute(segments, live);
  }, [ready, segments, live]);
  return createElement('iframe', {
    ref: frame, srcDoc: mapHtml, title: 'Map of your walk', onLoad: () => setReady(true),
    style: { border: 0, width: '100%', height: '100%' },
  });
}
