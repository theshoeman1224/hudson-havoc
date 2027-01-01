/**
 * Checks a deployed version like a first visitor would: headers, pages, attribution, playing, and
 * playing again without a connection. Usage: `npm run smoke` or `npm run smoke -- <address>`.
 */
import { chromium } from '@playwright/test';

const root = new URL(process.argv[2] ?? 'https://hudson-havoc.pages.dev/');
const problems = [];
const check = (name, isFine, detail = '') => {
  const suffix = detail === '' ? '' : `: ${detail}`;
  console.log(`${isFine ? 'ok  ' : 'FAIL'} ${name}${suffix}`);
  if (!isFine) problems.push(name);
};

async function checkFiles() {
  const get = (path) => fetch(new URL(path, root));
  const page = await get('');
  check('page', page.status === 200, page.status);
  check('no guessing of types', page.headers.get('x-content-type-options') === 'nosniff');
  check('not in search results', page.headers.get('x-robots-tag') === 'noindex');
  const script = /assets\/index-[\w-]+\.js/.exec(await page.text())?.[0] ?? 'missing';
  const cached = (await get(script)).headers.get('cache-control') ?? '';
  check('game files are kept', cached.includes('immutable'), cached);
  const worker = (await get('sw.js')).headers.get('cache-control') ?? '';
  check('updates are noticed', !worker.includes('immutable'), worker);
  for (const path of ['about', 'third-party-licenses.txt', 'manifest.webmanifest']) {
    check(path, (await get(path)).status === 200);
  }
  const missing = (await get('assets/world/hudson/missing.json')).status;
  check('missing files are missing', missing === 404, missing);
}

async function checkPlaying(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  page.on('response', (answer) => {
    if (answer.status() >= 400) errors.push(`${answer.status()} ${answer.url()}`);
  });
  const ui = page.locator('#ui-root');
  // Without a size of its own, this element never counts as visible.
  const playing = () =>
    page.locator('#ui-root[data-state=playing]').waitFor({ state: 'attached', timeout: 60_000 });
  const read = (name) => ui.getAttribute(`data-${name}`);
  await page.goto(root.href, { timeout: 60_000 });
  await playing();
  check('opens in town', (await read('map')) === 'hudson');
  const credits = (await page.locator('.credits').textContent()) ?? '';
  check('credits while riding', credits.includes('© OpenStreetMap contributors'), credits);
  const z = Number(await read('z'));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyW');
  check('rides', Math.abs(Number(await read('z')) - z) > 5);
  check('all map pieces load', (await read('failed-chunks')) === '0', await read('chunks'));
  await page.keyboard.press('Escape');
  const link = page.getByRole('dialog').getByRole('link', { name: /OpenStreetMap/ });
  const href = await link.getAttribute('href');
  check('license link', href === 'https://www.openstreetmap.org/copyright', href);

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForTimeout(3000);
  await context.setOffline(true);
  await page.reload();
  await playing();
  check('plays without a connection', (await read('failed-chunks')) === '0');
  check('no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

await checkFiles();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  await checkPlaying(browser);
} finally {
  await browser.close();
}
if (problems.length > 0) {
  console.error(`${problems.length} problem(s): ${problems.join(', ')}`);
  process.exitCode = 1;
}
