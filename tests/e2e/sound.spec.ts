import { expect } from '@playwright/test';
import { activeSounds, numberFrom, openGame, pauseGame, soundLevel, test, uiOf } from './helpers';

const AUDIBLE = 0.005;
const SILENT = 0.0001;
/** Look often: some effects last only a quarter of a second. */
const OFTEN = { intervals: [100] };

test('is silent until the first input, then follows the ride and the pause menu', async ({
  page,
}) => {
  await openGame(page, '?props=0');
  expect(await activeSounds(page)).toBe(0);
  await page.keyboard.down('KeyW');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);

  await page.keyboard.press('Escape');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  await expect.poll(() => soundLevel(page), OFTEN).toBeLessThan(SILENT);
  await expect.poll(() => activeSounds(page)).toBe(0);

  await page.keyboard.up('KeyW');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.press('Space');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);
});

test('honors and remembers mute and volume', async ({ page }) => {
  await openGame(page, '?props=0');
  await pauseGame(page);
  const mute = page.getByRole('checkbox', { name: 'Mute' });
  const volume = page.getByRole('slider', { name: 'Volume' });
  // Changing the volume plays a sample.
  await volume.fill('100');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);
  await volume.fill('30');
  await mute.check();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(5);
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'false');
  expect(await soundLevel(page)).toBe(0);
  await page.keyboard.up('KeyW');

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await pauseGame(page);
  await expect(mute).toBeChecked();
  await expect(volume).toHaveValue('30');
  await mute.uncheck();
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE / 5);
});

test('leaves no sounds behind when the session restarts', async ({ page }) => {
  await openGame(page, '?props=0');
  await page.keyboard.down('KeyW');
  await expect.poll(() => activeSounds(page)).toBeGreaterThan(0);
  const riding = await activeSounds(page);
  for (let run = 2; run <= 4; run += 1) {
    await pauseGame(page);
    await page.getByRole('button', { name: 'Restart' }).click();
    await expect(uiOf(page)).toHaveAttribute('data-runs', String(run));
  }
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => activeSounds(page)).toBeLessThanOrEqual(riding);
});

test('stops the audio hardware in the background', async ({ page }) => {
  await openGame(page, '?props=0');
  await page.keyboard.press('KeyW');
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'false');
  expect(await soundLevel(page)).toBe(0);
});

test('plays on without sound when the browser has none', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined });
  });
  await openGame(page, '?props=0');
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(5);
});
