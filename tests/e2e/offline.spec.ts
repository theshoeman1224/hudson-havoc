import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { expectSceneVisible, numberFrom, test, uiOf } from './helpers';

// The other tests run without the service worker, which would bypass their faked answers.
test.use({ serviceWorkers: 'allow' });

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Serves the production build like Cloudflare Pages does, without `.html` in addresses. It can go
 * away, or move on to a next version of the game.
 */
class Host {
  #server: Server | undefined;
  #port = 0;
  #version = 1;
  /** Requested paths since the last look. */
  asked: string[] = [];

  get url(): string {
    return `http://localhost:${this.#port}/`;
  }

  async start(): Promise<void> {
    const server = createServer((request, response) => {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      if (pathname.endsWith('.html')) {
        const location = pathname.replace(/(index)?\.html$/, '');
        response.writeHead(308, { Location: location }).end();
        return;
      }
      const page = pathname === '/' ? '/index' : pathname;
      const path = extname(page) ? page : `${page}.html`;
      this.asked.push(path);
      readFile(join('dist', path)).then(
        (file) => {
          response.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
          // As in public/_headers.
          const isHashed = path.startsWith('/assets/');
          response.setHeader(
            'Cache-Control',
            isHashed ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
          response.end(this.#inVersion(path, file));
        },
        () => {
          response.writeHead(404).end();
        },
      );
    });
    this.#server = server;
    await new Promise<void>((resolve) => server.listen(this.#port, 'localhost', resolve));
    this.#port = (server.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    const server = this.#server;
    this.#server = undefined;
    await new Promise((resolve) => {
      if (server) {
        server.close(resolve);
        server.closeAllConnections();
      } else {
        resolve(undefined);
      }
    });
  }

  publishNextVersion(): void {
    this.#version = 2;
  }

  #inVersion(path: string, file: Buffer): Buffer | string {
    if (this.#version === 1) return file;
    const text = file.toString('utf8');
    if (path === '/index.html') return text.replace('<title>', '<title>New: ');
    return path === '/sw.js' ? text.replace(/app-\$\{"\w+"\}/, 'app-next') : file;
  }
}

let host: Host;
test.beforeEach(async () => {
  host = new Host();
  await host.start();
});
test.afterEach(async () => {
  await host.stop();
});

async function play(page: Page, query = ''): Promise<void> {
  await page.goto(`${host.url}${query}`);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
}

/** The versions of the game that are saved, without map files. */
const savedVersions = (page: Page): Promise<string[]> =>
  page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith('app-')));

/** Map files that the page has loaded and that are not saved yet. */
const unsavedMapFiles = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const names = performance.getEntriesByType('resource').map(({ name }) => name);
    const loaded = [...new Set(names)].filter((name) => new URL(name).pathname.includes('/world/'));
    const cache = await caches.open('map');
    const saved = await Promise.all(loaded.map((name) => cache.match(name)));
    return loaded.filter((_, index) => !saved[index]);
  });

/** Plays once until the game and the map around the start are saved. */
async function saveGame(page: Page): Promise<void> {
  await play(page);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  expect(await numberFrom(page, 'chunks')).toBeGreaterThan(3);
  // Counting is not enough: besides the pieces there are the list of them and the lanes.
  await expect.poll(() => unsavedMapFiles(page)).toEqual([]);
}

test('can be installed: names, icons and colors', async ({ page }) => {
  await page.goto(host.url);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const response = await page.request.get(new URL(href ?? '', host.url).href);
  const manifest = (await response.json()) as {
    name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest).toMatchObject({ name: 'Hudson Scooter Simulator', display: 'standalone' });
  expect(manifest.icons.some(({ purpose }) => purpose === 'maskable')).toBe(true);
  const touchIcon = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  for (const { src, sizes } of [...manifest.icons, { src: touchIcon ?? '', sizes: '180x180' }]) {
    const size = await page.evaluate(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, new URL(src, host.url).href);
    if (sizes !== 'any') expect(size, src).toBe(sizes);
  }
});

test('opens and plays without a connection after one visit', async ({ page }) => {
  test.slow();
  await saveGame(page);
  await host.stop();
  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(uiOf(page)).toHaveAttribute('data-map', 'hudson');
  await expect(uiOf(page)).toHaveAttribute('data-failed-chunks', '0');
  await expect(page.locator('.credits')).toContainText('© OpenStreetMap contributors');
  await expectSceneVisible(page);
  await page.goto(`${host.url}about.html`);
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  // The test block needs nothing that is not there.
  await page.goto(`${host.url}?map=test-block`);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(uiOf(page)).toHaveAttribute('data-map', '');
});

test('moves on to a new version, and forgets the old one', async ({ page, context }) => {
  test.slow();
  await saveGame(page);
  await expect(page).toHaveTitle('Hudson Scooter Simulator');
  host.publishNextVersion();
  // With a connection, the next visit already is the new version.
  await play(page);
  await expect(page).toHaveTitle('New: Hudson Scooter Simulator');
  // Once no page shows the old version, the new one is also what opens without a connection.
  await expect.poll(() => savedVersions(page)).toContain('app-next');
  await page.close();
  const later = await context.newPage();
  // The closed page may count as open for a moment longer, and then this visit still belongs to the
  // old version. Leaving and coming back is another visit.
  await expect(async () => {
    await later.goto('about:blank');
    await play(later);
    await expect.poll(() => savedVersions(later), { timeout: 3000 }).toEqual(['app-next']);
  }).toPass();
  await host.stop();
  await later.reload();
  await expect(later).toHaveTitle('New: Hudson Scooter Simulator');
  await expect(uiOf(later)).toHaveAttribute('data-state', 'playing');
});

test('downloads saved files only once', async ({ page, browserName }) => {
  test.slow();
  await saveGame(page);
  // Not even for saving them after the first visit.
  const engine = host.asked.filter((path) => path.endsWith('.wasm') || path.includes('/index-'));
  // WebKit has a cache of its own for service workers and downloads them twice.
  expect(engine).toHaveLength(new Set(engine).size * (browserName === 'webkit' ? 2 : 1));
  host.asked = [];
  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('.credits')).not.toBeEmpty();
  // Only what may have changed is asked for again. Browsers look for a new sw.js when they like.
  expect(new Set(host.asked.filter((path) => path !== '/sw.js'))).toEqual(
    new Set(['/index.html', '/world/hudson/manifest.json']),
  );
});
