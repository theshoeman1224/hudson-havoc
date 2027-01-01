import { expect } from '@playwright/test';
import { numberFrom, openGame, pauseGame, test, uiOf } from './helpers';

test('swaps scooters in place and rides the saved model after reloading', async ({ page }) => {
  await openGame(page, '?props=0&dpr=1');
  await pauseGame(page);
  const open = page.getByRole('button', { name: 'Scooters' });
  await open.click();
  const garage = page.getByRole('dialog', { name: 'Scooters' });
  const duck = garage.getByRole('radio', { name: /Quackzilla/ });
  await expect(garage.getByRole('radio')).toHaveCount(5);
  const classic = garage.getByRole('radio', { name: /Classic/ });
  await expect(classic).toBeChecked();
  await expect(duck).toHaveAccessibleName(/27 m\/s².*150 km\/h.*150%.*5 m/);
  const steps = await numberFrom(page, 'steps');
  const meshes = await numberFrom(page, 'meshes');
  const bodies = await numberFrom(page, 'native-bodies');
  for (const name of [/Hornet/, /Redline/, /Moonshot/, /Quackzilla/, /Classic/]) {
    await garage.getByRole('radio', { name }).check();
    expect(await numberFrom(page, 'meshes')).toBe(meshes);
    expect(await numberFrom(page, 'native-bodies')).toBe(bodies);
  }
  await page.keyboard.press('ArrowLeft');
  await expect(duck).toBeChecked();
  await expect(duck).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(classic).toBeChecked();
  await expect(classic).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(duck).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  expect(await numberFrom(page, 'steps')).toBe(steps);
  expect(await numberFrom(page, 'runs')).toBe(1);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.press('Space');
  // Observe the short peak in the browser. Round trips to the runner can miss it under load.
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLElement>('#ui-root')?.dataset.y) > 4.5,
    undefined,
    { polling: 'raf', timeout: 20_000 },
  );

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed'), { intervals: [100] }).toBeGreaterThan(35);
  await page.keyboard.up('KeyW');
  await pauseGame(page);
  await open.click();
  await expect(duck).toBeChecked();
  await garage.getByRole('button', { name: 'Done' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
});

test('shows all five scooters on narrow phones and in landscape', async ({ page }) => {
  await openGame(page, '?props=0&dpr=1');
  await pauseGame(page);
  await page.getByRole('button', { name: 'Scooters' }).click();
  await page.addStyleTag({ content: ':root { font-family: "DejaVu Sans", sans-serif; }' });
  const garage = page.getByRole('dialog', { name: 'Scooters' });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [780, 360],
    [844, 390],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    const overflow = await garage.evaluate((box) => [
      box.scrollWidth - box.clientWidth,
      box.scrollHeight - box.clientHeight,
    ]);
    expect(overflow, `${width}x${height}`).toEqual([0, 0]);
    await expect(garage.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 0.99 });
    await expect(garage.getByRole('radio', { name: /Quackzilla/ })).toBeInViewport({ ratio: 0.99 });
  }
});
