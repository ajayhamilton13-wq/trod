import { fetch } from 'expo/fetch';
import { matchToStreets, readStreets, tilesFor, TILE_ZOOM, type LatLng, type Street } from './roads';

// Free, keyless map tiles built from OpenStreetMap. The phone asks for the map squares around
// the walk (about 1.5 miles wide each) and does the matching itself, so the route is never sent.
const HOST = 'https://tiles.openfreemap.org/';
const HEADERS = { 'User-Agent': 'Trod/1.2 (github.com/ajayhamilton13-wq/trod)' };
const MAX_TILES = 60;

async function get(url: string) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(url, { headers: HEADERS, signal: stop.signal });
    if (r.status === 404 || r.status === 204) return null; // nothing mapped there, such as open sea
    if (!r.ok) throw new Error(`Map tiles answered ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

/** The address of the newest map, which changes every week. */
async function tileAddress() {
  const body = await get(`${HOST}planet`);
  const text = body ? Array.from(body, (c) => String.fromCharCode(c)).join('') : '{}';
  const url: unknown = JSON.parse(text).tiles?.[0];
  if (typeof url !== 'string' || !url.startsWith(HOST)) throw new Error('No map address');
  return url;
}

/** Moves a finished walk onto the streets. Throws when the streets can't be loaded. */
export async function lockToStreets(segments: LatLng[][]): Promise<LatLng[][]> {
  const tiles = tilesFor(segments);
  if (!tiles.length || tiles.length > MAX_TILES) return matchToStreets(segments, []);
  const address = await tileAddress();
  const streets: Street[] = [];
  for (let i = 0; i < tiles.length; i += 4) { // four at a time, as the map's rules ask
    await Promise.all(
      tiles.slice(i, i + 4).map(async (tile) => {
        const [x, y] = tile.split('/').map(Number);
        const bytes = await get(address.replace('{z}', String(TILE_ZOOM)).replace('{x}', String(x)).replace('{y}', String(y)));
        if (bytes) streets.push(...readStreets(bytes, x, y));
      }),
    );
  }
  return matchToStreets(segments, streets);
}
