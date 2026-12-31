import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { expectSceneVisible, numberFrom, openGame, pauseGame, test, uiOf } from './helpers';

const FIXTURES = new URL('../fixtures/world/', import.meta.url);

/** Serves the invented test map, except for the given chunks. */
async function serveFixtureMap(page: Page, missing: readonly string[] = []): Promise<void> {
  await page.route(/\/world\/fixture\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (missing.some((id) => pathname.includes(`/${id}-`))) {
      await route.abort();
      return;
    }
    await route.fulfill({
      contentType: 'application/json',
      body: await readFile(new URL(pathname.slice(1), FIXTURES)),
    });
  });
}

test('rides on a generated map with its roads, credits and own session', async ({ page }) => {
  await serveFixtureMap(page);
  await openGame(page, '?map=fixture');
  await expect(uiOf(page)).toHaveAttribute('data-chunks', '9');
  await expect(page.locator('.credits')).toHaveText('Invented data');
  await expectSceneVisible(page);
  const start = await numberFrom(page, 'z');
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'z')).toBeGreaterThan(start + 25);
  await page.keyboard.up('KeyW');
  expect(await numberFrom(page, 'crashed')).toBe(0);
  await pauseGame(page);
  await expect(page.getByRole('link', { name: 'Invented data' })).toBeVisible();
  await expect(page.getByRole('dialog')).not.toContainText('discoveries');
});

test('keeps the rider out of a part of the map that does not load', async ({ page }) => {
  test.slow();
  await serveFixtureMap(page, ['0_0']);
  await openGame(page, '?map=fixture');
  expect(await numberFrom(page, 'chunks')).toBe(8);
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'crashed')).toBeGreaterThan(0);
  await page.keyboard.up('KeyW');
  expect(await numberFrom(page, 'z')).toBeLessThan(0);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');

  // The connection comes back while playing.
  await page.unrouteAll();
  await serveFixtureMap(page);
  // The next try can be 8 s of riding away, which take longer on a machine without a GPU.
  await expect(uiOf(page)).toHaveAttribute('data-chunks', '9', { timeout: 60_000 });
  await expect(uiOf(page)).toHaveAttribute('data-failed-chunks', '0');
});

test('explains when a map cannot be loaded, and offers the test block', async ({ page }) => {
  await page.goto('./?map=nowhere');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('dialog')).toContainText('The map could not be loaded');
  await page.getByRole('button', { name: 'Test block' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(uiOf(page)).toHaveAttribute('data-map', '');
});

test('switches between the test block and the pilot map in the menu', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('.credits')).toHaveText('');
  const before = await numberFrom(page, 'native-bodies');
  await pauseGame(page);
  await page.getByRole('button', { name: 'Hudson', exact: true }).click();
  await expect(uiOf(page)).toHaveAttribute('data-map', 'hudson-pilot');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('.credits')).toContainText('© OpenStreetMap contributors');
  await expectSceneVisible(page);
  await pauseGame(page);
  await expect(page.getByRole('link', { name: /OpenStreetMap/ })).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  );
  await page.getByRole('button', { name: 'Test block' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-map', '');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  expect(await numberFrom(page, 'native-bodies')).toBe(before);
});
