/**
 * Repeatable desktop baseline: builds the app, serves it on localhost, and measures fixed
 * scenarios in full Chromium. Usage: `npm run bench`. See docs/testing/m2-baseline.md.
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
/** Long enough to ride over the first ramp and jump. */
const TEST_SECONDS = 6;
const SCENARIOS = [
  { props: 60, cpuSlowdown: 1 },
  { props: 200, cpuSlowdown: 1 },
  { props: 500, cpuSlowdown: 1 },
  { props: 60, cpuSlowdown: 6 },
  { props: 200, cpuSlowdown: 6 },
  // The generated map has no props yet. Its vehicles are the same in every run.
  { map: 'hudson-pilot', props: 0, traffic: 0, cpuSlowdown: 1 },
  { map: 'hudson-pilot', props: 0, traffic: 16, cpuSlowdown: 1 },
  { map: 'hudson-pilot', props: 0, traffic: 28, cpuSlowdown: 1 },
  { map: 'hudson-pilot', props: 0, traffic: 0, cpuSlowdown: 6 },
  { map: 'hudson-pilot', props: 0, traffic: 16, cpuSlowdown: 6 },
  { map: 'hudson-pilot', props: 0, traffic: 28, cpuSlowdown: 6 },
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
    const map = scenario.map ? `&map=${scenario.map}&traffic=${scenario.traffic}` : '';
    await page.goto(`${URL_ROOT}?props=${scenario.props}&test=${TEST_SECONDS}${map}`);
    await page.waitForSelector('[data-state=results]', { state: 'attached', timeout: 45_000 });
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
      place: scenario.map ?? 'test block',
      props: scenario.props,
      vehicles: report.vehicles,
      'CPU slowdown': `${scenario.cpuSlowdown}x`,
      'ready ms': Math.round(readyMs),
      'mean FPS': Math.round(1000 / report.frame.mean),
      'frame p95 ms': Number(report.frame.p95.toFixed(1)),
      'CPU mean ms': Number(report.work.mean.toFixed(2)),
      'CPU p95 ms': Number(report.work.p95.toFixed(2)),
      'physics p95 ms': Number(report.step.p95.toFixed(2)),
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
