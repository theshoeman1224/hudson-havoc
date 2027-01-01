/**
 * Runs the checks of CI on this computer, in the current folder.
 *
 * Usage: `node tools/check.mjs [--fast]`, where `--fast` leaves out the browsers.
 */
import { spawn } from 'node:child_process';
import { setPriority } from 'node:os';
import { chromium, firefox, webkit } from '@playwright/test';

/** More tests at once are hardly faster, because drawing without a GPU already uses every core. */
const BROWSER_TESTS_AT_ONCE = 6;

/** Resolves to whether the command succeeded. Prints its output only if it did not. */
function run(name, command, args) {
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    child.stdout.on('data', (data) => output.push(data));
    child.stderr.on('data', (data) => output.push(data));
    child.on('error', (error) => output.push(String(error)));
    child.on('close', (code) => {
      const seconds = Math.round((performance.now() - start) / 1000);
      console.log(`${code === 0 ? 'ok    ' : 'FAILED'} ${name} (${seconds} s)`);
      if (code !== 0) console.log(output.join(''));
      resolve(code === 0);
    });
  });
}

/** Resolves to whether every browser starts, and explains what to install otherwise. */
async function browsersStart() {
  const results = await Promise.all(
    [chromium, firefox, webkit].map(async (browser) => {
      try {
        await (await browser.launch()).close();
        return true;
      } catch (error) {
        console.log(`FAILED ${browser.name()} does not start\n${error.message}`);
        return false;
      }
    }),
  );
  const allStart = results.every(Boolean);
  if (!allStart) console.log('\nInstall them with: npx playwright install --with-deps');
  return allStart;
}

// Keeps the computer usable meanwhile. The commands below inherit it.
setPriority(10);

const isFast = process.argv.includes('--fast');
const results = await Promise.all([
  run('lint', 'npm', ['run', 'lint']),
  run('typecheck', 'npm', ['run', 'typecheck']),
  run('unit and integration tests', 'npm', ['test']),
  run('map tests', 'npm', ['run', 'test:world']),
  ...(isFast ? [] : [browsersStart()]),
]);
let passed = results.every(Boolean);
if (passed && !isFast) {
  process.env.E2E_WEBKIT = '1';
  console.log('...    browser tests, which take a few minutes');
  const options = ['--reporter=list', `--workers=${BROWSER_TESTS_AT_ONCE}`];
  // Builds the game first.
  passed = await run('browser tests', 'npm', ['run', 'test:e2e', '--', ...options]);
}
process.exitCode = passed ? 0 : 1;
