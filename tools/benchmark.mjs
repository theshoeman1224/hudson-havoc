/**
 * Repeatable desktop baseline: builds the app, serves it on localhost, and measures fixed
 * scenarios in full Chromium. Usage: `npm run bench`. See docs/testing/m1-baseline.md.
 *
 * CPU throttling is a stress test, not a substitute for measuring a phone.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';

const PORT = 4198;
const URL_ROOT = `http://localhost:${PORT}/`;
/** Frames sampled per scenario; the throttle is held, so riding is included. */
const MIN_STEPS = 330;
const SCENARIOS = [
  { props: 60, cpuSlowdown: 1 },
  { props: 200, cpuSlowdown: 1 },
  { props: 500, cpuSlowdown: 1 },
  { props: 60, cpuSlowdown: 6 },
  { props: 200, cpuSlowdown: 6 },
];

await build({ logLevel: 'warn' });
const server = await preview({ preview: { port: PORT, strictPort: true } });
// The `chromium` channel is full Chromium in new headless mode, which can use the real GPU.
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'],
});

try {
  const results = [];
  let download = { rawBytes: 0, gzipBytes: 0, requests: 0 };
  for (const scenario of SCENARIOS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const bodies = [];
    page.on('response', (response) => bodies.push(response.body()));
    if (scenario.cpuSlowdown > 1) {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: scenario.cpuSlowdown });
    }
    await page.goto(`${URL_ROOT}?props=${scenario.props}`);
    await page.waitForSelector('[data-state=running]');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(
      (steps) => Number(document.getElementById('ui-root')?.dataset.steps) >= steps,
      MIN_STEPS,
      { timeout: 45_000 },
    );
    const { json, readyMs } = await page.evaluate(() => ({
      json: document.getElementById('ui-root')?.dataset.report ?? '',
      readyMs: performance.getEntriesByName('game-ready')[0]?.startTime ?? Number.NaN,
    }));
    const files = await Promise.all(bodies);
    download = {
      requests: files.length,
      rawBytes: files.reduce((sum, file) => sum + file.length, 0),
      gzipBytes: files.reduce((sum, file) => sum + gzipSync(file).length, 0),
    };
    results.push({ scenario, readyMs, report: JSON.parse(json) });
    await page.close();
  }

  console.table(
    results.map(({ scenario, readyMs, report }) => ({
      props: scenario.props,
      'CPU slowdown': `${scenario.cpuSlowdown}x`,
      'ready ms': Math.round(readyMs),
      'mean FPS': Math.round(1000 / report.frame.mean),
      'frame p95 ms': Number(report.frame.p95.toFixed(1)),
      'CPU mean ms': Number(report.work.mean.toFixed(2)),
      'CPU p95 ms': Number(report.work.p95.toFixed(2)),
      'physics p95 ms': Number(report.physicsStep.p95.toFixed(2)),
    })),
  );
  const environment = {
    date: new Date().toISOString(),
    browser: `Chromium ${browser.version()}`,
    cpu: cpus()[0]?.model ?? 'unknown',
    gpu: results[0]?.report.renderer ?? 'unknown',
  };
  console.log(environment, download);
  mkdirSync('benchmark-results', { recursive: true });
  writeFileSync(
    'benchmark-results/latest.json',
    `${JSON.stringify({ environment, download, results }, null, 2)}\n`,
  );
} finally {
  await browser.close();
  await server.close();
}
