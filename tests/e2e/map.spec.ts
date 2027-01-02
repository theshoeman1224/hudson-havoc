import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import {
  expectSceneVisible,
  expectPlaying,
  numberFrom,
  openGame,
  pauseGame,
  test,
  uiOf,
} from './helpers';

const FIXTURES = new URL('../fixtures/world/', import.meta.url);

/** Serves the invented test map, except for files whose names begin like the given ones. */
async function serveFixtureMap(page: Page, missing: readonly string[] = []): Promise<void> {
  await page.route(/\/world\/fixture\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (missing.some((name) => pathname.includes(`/${name}-`))) {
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
  await openGame(page, '?map=fixture&traffic=0');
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
  await openGame(page, '?map=fixture&traffic=0');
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

test('opens in town, in the lot by the start house', async ({ page }) => {
  test.slow();
  await page.goto('./');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(uiOf(page)).toHaveAttribute('data-map', 'hudson');
  // Families are out for a walk nearby.
  await expect.poll(() => numberFrom(page, 'people')).toBeGreaterThan(2);
  await expectSceneVisible(page);
  await pauseGame(page);
  await expect(page.getByRole('dialog')).toContainText('discoveries');
});

test('switches between the test block and the town in the menu', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('.credits')).toHaveText('');
  const before = await numberFrom(page, 'native-bodies');
  await pauseGame(page);
  await page.getByRole('button', { name: 'Hudson', exact: true }).click();
  await expect(uiOf(page)).toHaveAttribute('data-map', 'hudson');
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

test('drives traffic on the streets, as much as the player likes', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', ({ message }) => problems.push(message));
  await serveFixtureMap(page);
  await openGame(page, '?map=fixture');
  await expect.poll(() => numberFrom(page, 'vehicles')).toBeGreaterThan(2);
  await expectSceneVisible(page);
  await pauseGame(page);
  const traffic = page.getByRole('combobox', { name: 'Traffic' });
  await expect(traffic).toHaveValue('normal');
  await traffic.selectOption('Off');
  // Applies to the ride at hand too, but vehicles in sight drive on.
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-runs', '2');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(30);
  await expect(uiOf(page)).toHaveAttribute('data-vehicles', '0');
  await page.reload();
  await expectPlaying(page);
  await expect(uiOf(page)).toHaveAttribute('data-vehicles', '0');
  expect(problems).toEqual([]);
});

test('rides without traffic when its lanes do not load', async ({ page }) => {
  await serveFixtureMap(page, ['lanes']);
  await openGame(page, '?map=fixture');
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(30);
  await expect(uiOf(page)).toHaveAttribute('data-vehicles', '0');
  await pauseGame(page);
  // The block without streets does not offer the choice at all.
  await expect(page.getByRole('combobox', { name: 'Traffic' })).toBeVisible();
  await page.getByRole('button', { name: 'Test block' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-map', '');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await pauseGame(page);
  await expect(page.getByRole('combobox', { name: 'Traffic' })).toBeHidden();
});

test('leads to privacy, credits and licenses from the menu', async ({ page }) => {
  await openGame(page);
  await pauseGame(page);
  const link = page.getByRole('link', { name: 'Privacy & licenses' });
  await expect(link).toHaveAttribute('target', '_blank');
  await page.goto((await link.getAttribute('href')) ?? '');
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
  const licenses = await page.getByRole('link', { name: 'License texts' }).getAttribute('href');
  const response = await page.request.get(new URL(licenses ?? '', page.url()).href);
  expect(await response.text()).toContain('Babylon.js');
});

test('shows what the lady on the lawn says, and clears it again', async ({ page }) => {
  test.slow();
  // Starts within earshot.
  await page.route('**/world/hudson/manifest.json', async (route) => {
    const response = await route.fetch();
    const manifest = (await response.json()) as { spawn: { x: number; z: number } };
    Object.assign(manifest.spawn, { x: 58, z: 54, heading: 0.6 });
    await route.fulfill({ response, json: manifest });
  });
  await openGame(page, '?map=hudson&traffic=0');
  const speech = page.locator('.speech');
  // The page itself looks, in every frame: remarks stay for only 5 s, which is few frames without a
  // GPU, and the next one comes after 6 s of game time, which can take a minute there.
  await page.waitForFunction(
    () => {
      const elements = [...document.querySelectorAll('.speech .speech-bubble')];
      const boxes = elements.map((element) => element.getBoundingClientRect());
      const [first, second] = boxes;
      const speakers = elements.map((element) => element.textContent.split(':')[0]);
      return (
        speakers.join() === 'Auntie Mai,Biscuit' &&
        elements.every((element) => getComputedStyle(element).visibility === 'visible') &&
        boxes.every(
          ({ left, top, right, bottom }) =>
            left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight,
        ) &&
        first !== undefined &&
        second !== undefined &&
        (first.right <= second.left ||
          second.right <= first.left ||
          first.bottom <= second.top ||
          second.bottom <= first.top)
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await pauseGame(page);
  await expect(speech).toBeHidden();
  await page.getByRole('button', { name: 'Test block' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-runs', '2');
  await expect(speech).toBeEmpty();
});

test('pays for a family that is hit, and shows what they say', async ({ page }) => {
  test.slow();
  // On the sidewalk, right behind a family that always walks away from here.
  await page.route('**/world/hudson/manifest.json', async (route) => {
    const response = await route.fetch();
    const manifest = (await response.json()) as { spawn: object };
    Object.assign(manifest.spawn, { x: 24.4, z: 36.6, heading: -1.986 });
    await route.fulfill({ response, json: manifest });
  });
  await openGame(page, '?map=hudson&traffic=0');
  await expect.poll(() => numberFrom(page, 'people')).toBeGreaterThanOrEqual(4);
  await page.keyboard.down('KeyW');
  await expect(page.locator('.speech-bubble')).toHaveCount(1, { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'bonked')).toBeGreaterThan(0);
  // At least one of them is a kid.
  await expect.poll(() => numberFrom(page, 'score')).toBeGreaterThanOrEqual(1000);
});

test('takes off with a gas can', async ({ page }) => {
  test.slow();
  // On the street, a few meters in front of the first can.
  await page.route('**/world/hudson/manifest.json', async (route) => {
    const response = await route.fetch();
    const manifest = (await response.json()) as { spawn: object };
    Object.assign(manifest.spawn, { x: 36.5, z: 30.5, heading: -2.07 });
    await route.fulfill({ response, json: manifest });
  });
  await openGame(page, '?map=hudson&traffic=0');
  await expect.poll(() => numberFrom(page, 'pickups')).toBeGreaterThan(0);
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'collected'), { timeout: 40_000 }).toBe(1);
  // Faster than the scooter can go by itself, and without the throttle.
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'speed'), { intervals: [100] }).toBeGreaterThan(15);
});

test('hiccups after a beer, and says something about it', async ({ page }) => {
  test.slow();
  await page.route('**/world/hudson/manifest.json', async (route) => {
    const response = await route.fetch();
    const manifest = (await response.json()) as { spawn: object };
    Object.assign(manifest.spawn, { x: 80, z: 48.6, heading: 1.53 });
    await route.fulfill({ response, json: manifest });
  });
  await openGame(page, '?map=hudson&traffic=0');
  await page.keyboard.down('KeyW');
  await expect(page.locator('.speech-bubble')).toContainText('drink and drive', {
    timeout: 40_000,
  });
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'hiccuped'), { timeout: 30_000 }).toBeGreaterThan(0);
});

test('has consequences for whoever eats a kiwi', async ({ page }) => {
  test.slow();
  await page.route('**/world/hudson/manifest.json', async (route) => {
    const response = await route.fetch();
    const manifest = (await response.json()) as { spawn: object };
    Object.assign(manifest.spawn, { x: -26, z: -2, heading: -1.98 });
    await route.fulfill({ response, json: manifest });
  });
  await openGame(page, '?map=hudson&traffic=0');
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'collected'), { timeout: 40_000 }).toBe(1);
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'pooped'), { timeout: 30_000 }).toBe(1);
  await expect(page.locator('.speech-bubble')).toContainText('fiber');
});
