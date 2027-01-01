/** What the service worker does with a request. Free of browser APIs, so that it can be tested. */

/**
 * - `page`: the newest from the network, else the saved one.
 * - `app`: belongs to this version of the game, so the saved one is right.
 * - `chunk`: a piece of the map whose name changes with its content; saved once used.
 * - `manifest`: what a map consists of; the newest, else the saved one.
 * - `network`: not our business.
 */
export type Route = 'page' | 'app' | 'chunk' | 'manifest' | 'network';

export interface AskedFor {
  readonly method: string;
  readonly mode: string;
  readonly url: string;
}

/** `appFiles` are paths relative to `scope`, the folder the game is served from. */
export function routeOf(
  { method, mode, url }: AskedFor,
  scope: string,
  appFiles: ReadonlySet<string>,
): Route {
  const address = new URL(url);
  const root = new URL(scope);
  if (
    method !== 'GET' ||
    address.origin !== root.origin ||
    !address.pathname.startsWith(root.pathname)
  ) {
    return 'network';
  }
  const path = address.pathname.slice(root.pathname.length);
  if (mode === 'navigate') {
    // Only the game itself; a link to the license texts must not open the game.
    return path === '' || path === 'index.html' ? 'page' : appFiles.has(path) ? 'app' : 'network';
  }
  if (path.startsWith('assets/world/')) return 'chunk';
  if (path.startsWith('world/')) return 'manifest';
  return appFiles.has(path) ? 'app' : 'network';
}

/** The entries to drop so that `limit` remain; the ones unused for longest come first. */
export function surplus<T>(entries: readonly T[], limit: number): readonly T[] {
  return entries.slice(0, Math.max(0, entries.length - limit));
}
