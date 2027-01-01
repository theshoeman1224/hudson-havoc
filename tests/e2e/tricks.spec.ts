import { expect } from '@playwright/test';
import { landTrick, openGame, pauseGame, test, uiOf } from './helpers';

test('does a front flip while going forwards', async ({ page }) => {
  await openGame(page, '?props=0');
  await landTrick(page, 'KeyW');
  await expect(page.locator('.award-title')).toHaveText('Front flip');
});

test('explains every trick for the controls in use, and leads back to the game', async ({
  page,
}) => {
  await openGame(page, '?props=0');
  await pauseGame(page);
  await page.getByRole('button', { name: 'Tricks' }).click();
  const guide = page.getByRole('dialog', { name: 'Tricks' });
  await expect(guide.getByRole('listitem').filter({ has: page.locator('strong') })).toHaveCount(4);
  const usesTouch = (await uiOf(page).getAttribute('data-touch')) === 'true';
  const frontFlip = guide.getByRole('listitem').filter({ hasText: 'Front flip' });
  await expect(frontFlip).toContainText(usesTouch ? 'Push the stick up' : 'Hold W');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Tricks' }).click();
  await guide.getByRole('button', { name: 'Back' }).click();
  await page.keyboard.press('Escape');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
});

test('fits the tricks on a phone in either orientation', async ({ page }) => {
  await openGame(page, '?props=0&dpr=1');
  await page.addStyleTag({ content: ':root { font-family: "DejaVu Sans", sans-serif; }' });
  await pauseGame(page);
  await page.getByRole('button', { name: 'Tricks' }).click();
  const guide = page.getByRole('dialog', { name: 'Tricks' });
  for (const size of [
    { width: 780, height: 360 },
    { width: 844, height: 390 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    await expect(guide.getByRole('button', { name: 'Back' })).toBeInViewport({ ratio: 1 });
    const hidden = await guide.evaluate((box) => [
      box.scrollWidth - box.clientWidth,
      box.scrollHeight - box.clientHeight,
    ]);
    expect(hidden, `${size.width}x${size.height}`).toEqual([0, 0]);
  }
});
