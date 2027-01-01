import { expect, type Page } from '@playwright/test';
import { expectSceneVisible, numberFrom, openGame, uiOf, test } from './helpers';

test('explains when WebGL 2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('./?map=test-block');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('dialog')).toContainText('WebGL 2');
});

test('recovers from a failed physics download', async ({ page }) => {
  await page.route('**/*.wasm', (route) => route.abort());
  await page.goto('./?map=test-block&props=5');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('dialog')).toContainText('Could not start');

  await page.unroute('**/*.wasm');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
});

/** Takes the graphics device away the way a phone does, and optionally gives it back. */
async function loseGraphics(page: Page): Promise<{ restore: () => Promise<void> }> {
  const extension = await page.evaluateHandle(() => {
    const canvas = document.querySelector('canvas');
    return canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  });
  await extension.evaluate((lose) => lose?.loseContext());
  return { restore: () => extension.evaluate((lose) => lose?.restoreContext()) };
}

test('continues the same session after graphics are lost and restored', async ({ page }) => {
  await openGame(page);
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
  const { restore } = await loseGraphics(page);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'graphics-lost');
  await restore();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  const paused = await numberFrom(page, 'steps');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(paused);
  await expect(uiOf(page)).toHaveAttribute('data-runs', '1');
  await expectSceneVisible(page);
});

test('can restart when graphics never come back', async ({ page }) => {
  await openGame(page);
  await loseGraphics(page);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'graphics-lost');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
  await expectSceneVisible(page);
});
