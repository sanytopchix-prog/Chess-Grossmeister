export const DEFAULT_ONLINE_CLUB_ORIGIN =
  'https://ais-pre-rfqguoekuczakcxg2qeeo5-1048059641905.europe-west2.run.app';

export interface LocationLike {
  protocol: string;
  hostname: string;
  host: string;
  port?: string;
}

/**
 * Returns true when running inside a native Capacitor WebView shell
 * (bundled local assets served at https://localhost without a port or capacitor://).
 */
export function isNativeWebViewShell(loc: LocationLike): boolean {
  if (loc.protocol === 'capacitor:' || loc.protocol === 'ionic:') return true;
  if (loc.protocol === 'https:' && loc.hostname === 'localhost' && !loc.port) return true;
  return false;
}

/**
 * Resolves the WebSocket endpoint for online multiplayer rooms.
 * - Returns null for local file:// offline bundles.
 * - Uses the hosted club WebSocket when running inside an APK WebView shell.
 * - Uses the current origin's /ws endpoint on web and local dev.
 */
export function resolveOnlineWsUrl(loc: LocationLike): string | null {
  if (loc.protocol === 'file:') return null;
  if (isNativeWebViewShell(loc)) {
    const clubUrl = new URL(DEFAULT_ONLINE_CLUB_ORIGIN);
    const proto = clubUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${clubUrl.host}/ws`;
  }
  const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${loc.host}/ws`;
}
