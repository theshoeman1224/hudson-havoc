/**
 * Keeps the game playable without a connection: all files of this version, and the pieces of the
 * map used most recently. The build writes the list of files and the version into this script, so
 * every new version is a changed script, which is how browsers notice it.
 */
import { routeOf, surplus } from './offlineRules';

declare const self: ServiceWorkerGlobalScope;
/** Filled in by tools/vite/offlineFiles.ts. */
declare const __APP_FILES__: readonly string[];
declare const __APP_VERSION__: string;

const APP_CACHE = `app-${__APP_VERSION__}`;
/** Pieces carry a hash of their content in their name, so versions of the game can share them. */
const MAP_CACHE = 'map';
/** About half of the town, or 8 MB. */
const MAX_MAP_FILES = 150;
/** A weak connection must not keep a saved game from opening. */
const PAGE_TIMEOUT_MS = 4000;

const appFiles = new Set(__APP_FILES__);
const { scope } = self.registration;

async function fetchFresh(request: Request | string): Promise<Response> {
  const response = await fetch(request);
  if (!response.ok) throw new Error(`${response.status} for ${response.url}`);
  return response;
}

async function saveMapFile(request: Request | string, response: Response): Promise<void> {
  try {
    const cache = await caches.open(MAP_CACHE);
    // Saving again moves a file to the end of the list, so the list is in order of use.
    await cache.delete(request);
    await cache.put(request, response);
    const old = surplus(await cache.keys(), MAX_MAP_FILES);
    await Promise.all(old.map((key) => cache.delete(key)));
  } catch {
    // The storage is full or forbidden. The game works without saved pieces.
  }
}

async function openPage(event: FetchEvent): Promise<Response> {
  const saved = (await caches.open(APP_CACHE)).match('index.html');
  const fresh = fetchFresh(event.request);
  const patience = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new Error('Too slow'));
    }, PAGE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([fresh, patience]);
  } catch {
    return (await saved) ?? fresh;
  }
}

async function openAppFile(path: string, request: Request): Promise<Response> {
  return (await (await caches.open(APP_CACHE)).match(path)) ?? fetch(request);
}

async function openChunk(event: FetchEvent): Promise<Response> {
  const saved = await (await caches.open(MAP_CACHE)).match(event.request);
  const response = saved ?? (await fetch(event.request));
  if (response.ok) event.waitUntil(saveMapFile(event.request, response.clone()));
  return response;
}

async function openManifest(event: FetchEvent): Promise<Response> {
  try {
    const response = await fetchFresh(event.request);
    event.waitUntil(saveMapFile(event.request, response.clone()));
    return response;
  } catch (error) {
    const saved = await (await caches.open(MAP_CACHE)).match(event.request);
    if (saved) return saved;
    throw error;
  }
}

/** Hosts may redirect index.html to its folder, and browsers reject a redirect as a saved page. */
async function saveAppFile(cache: Cache, path: string): Promise<void> {
  // The browser's own cache may still hold files of the version before, except for those with a
  // hash in their name. The page has just loaded most of these, so they need no second download.
  const freshness = path.startsWith('assets/') ? 'default' : 'reload';
  const response = await fetchFresh(new Request(path, { cache: freshness }));
  const { headers } = response;
  await cache.put(path, response.redirected ? new Response(response.body, { headers }) : response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => Promise.all(__APP_FILES__.map((path) => saveAppFile(cache, path)))),
  );
});

self.addEventListener('activate', (event) => {
  // Runs once no page uses the version before, so its files can go.
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('app-') && name !== APP_CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  switch (routeOf(request, scope, appFiles)) {
    case 'page':
      event.respondWith(openPage(event));
      break;
    case 'app':
      event.respondWith(
        openAppFile(new URL(request.url).pathname.slice(new URL(scope).pathname.length), request),
      );
      break;
    case 'chunk':
      event.respondWith(openChunk(event));
      break;
    case 'manifest':
      event.respondWith(openManifest(event));
      break;
    case 'network':
      break;
  }
});

/** On the first visit the map was loaded before this script existed. The page lists its files. */
self.addEventListener('message', (event) => {
  const urls: unknown = event.data;
  if (!Array.isArray(urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(MAP_CACHE);
      for (const url of urls.slice(0, MAX_MAP_FILES)) {
        if (typeof url !== 'string') continue;
        const route = routeOf({ method: 'GET', mode: 'cors', url }, scope, appFiles);
        if ((route === 'chunk' || route === 'manifest') && !(await cache.match(url))) {
          const response = await fetchFresh(url).catch(() => undefined);
          if (response) await saveMapFile(url, response);
        }
      }
    })(),
  );
});
