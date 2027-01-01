import { expect, type Page } from '@playwright/test';
import { numberFrom, openGame, pauseGame, test, uiOf } from './helpers';

/** Runs in the page: presses jump again as soon as the rider is in the air. */
function pressJumpInTheAir(): void {
  const ui = document.querySelector('#ui-root');
  if (!ui) return;
  const observer = new MutationObserver(() => {
    if (ui.getAttribute('data-grounded') !== 'false') return;
    observer.disconnect();
    for (const type of ['keydown', 'keyup']) {
      document.body.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true }));
    }
  });
  observer.observe(ui, { attributeFilter: ['data-grounded'] });
}

/**
 * Jumps and does a trick. The second press comes from the page itself, because one from the test
 * can arrive after the jump, which lasts only a second, when the machine is busy.
 */
async function landTrick(page: Page): Promise<void> {
  await expect(async () => {
    await expect(uiOf(page)).toHaveAttribute('data-mode', 'riding');
    await expect(uiOf(page)).toHaveAttribute('data-grounded', 'true');
    const score = await numberFrom(page, 'score');
    await page.evaluate(pressJumpInTheAir);
    await page.keyboard.press('Space');
    // Only a landed trick can earn this here.
    await expect
      .poll(() => numberFrom(page, 'score'), { timeout: 5000 })
      .toBeGreaterThanOrEqual(score + 100);
  }).toPass();
}

test('scores a landed trick, shows it, and starts the next session from zero', async ({ page }) => {
  await openGame(page, '?props=0');
  const score = page.getByLabel('Score');
  await expect(score).toHaveText('0');
  await landTrick(page);
  await expect(page.locator('.award-title')).toHaveText('Tailwhip');
  await pauseGame(page);
  const points = await numberFrom(page, 'score');
  expect(points).toBeGreaterThanOrEqual(100);
  await expect(page.getByText(/Score [\d,]+ · 0 of 4 discoveries/)).toBeVisible();

  // Pausing keeps the score; restarting does not.
  await page.getByRole('button', { name: 'Resume' }).click();
  expect(await numberFrom(page, 'score')).toBe(points);
  await pauseGame(page);
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-runs', '2');
  await expect(uiOf(page)).toHaveAttribute('data-score', '0');
  await expect(score).toHaveText('0');
});

test('ends a ride with a summary that cannot be resumed', async ({ page }) => {
  await openGame(page, '?props=0');
  await landTrick(page);
  await pauseGame(page);
  const points = await numberFrom(page, 'score');
  await page.getByRole('button', { name: 'End ride' }).click();
  const ui = uiOf(page);
  await expect(ui).toHaveAttribute('data-state', 'ended');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Ride over' })).toBeVisible();
  await expect(dialog.getByText(points.toLocaleString('en-US'), { exact: true })).toBeVisible();
  await expect(dialog.getByText('Not found')).toHaveCount(4);
  await expect(dialog.getByRole('button')).toHaveText(['New ride']);

  const steps = await numberFrom(page, 'steps');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(ui).toHaveAttribute('data-state', 'ended');
  expect(await numberFrom(page, 'steps')).toBe(steps);

  await dialog.getByRole('button', { name: 'New ride' }).click();
  await expect(ui).toHaveAttribute('data-state', 'playing');
  await expect(ui).toHaveAttribute('data-score', '0');
  await expect(ui).toHaveAttribute('data-found', '');
});

test('never stores or sends the score', async ({ page }) => {
  const requests: string[] = [];
  await openGame(page, '?props=0');
  page.on('request', (request) => requests.push(request.url()));
  await landTrick(page);
  await pauseGame(page);
  // Saving a setting must not take the score along.
  await page.getByRole('radio', { name: 'Low' }).check();
  await page.getByRole('button', { name: 'End ride' }).click();
  const stored = await page.evaluate(async () => ({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
    databases: 'databases' in indexedDB ? (await indexedDB.databases()).length : 0,
    cookies: document.cookie,
  }));
  expect(stored.local.map(([key]) => key)).toEqual(['hudson-havoc.settings']);
  expect(Object.keys(JSON.parse(String(stored.local[0]?.[1])) as object).sort()).toEqual([
    'character',
    'costume',
    'muted',
    'quality',
    'showStats',
    'traffic',
    'version',
    'volume',
  ]);
  expect(stored).toMatchObject({ session: [], databases: 0, cookies: '' });
  expect(requests).toEqual([]);

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(uiOf(page)).toHaveAttribute('data-score', '0');
});

test('fits the ride summary on small screens', async ({ page }) => {
  await openGame(page, '?props=0&dpr=1');
  await pauseGame(page);
  await page.getByRole('button', { name: 'End ride' }).click();
  for (const size of [
    { width: 568, height: 320 },
    { width: 780, height: 360 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    const hidden = await page
      .getByRole('dialog')
      .evaluate((dialog) => dialog.scrollHeight - dialog.clientHeight);
    expect(hidden, `summary scrolls at ${size.width}x${size.height}`).toBeLessThanOrEqual(0);
  }
});
