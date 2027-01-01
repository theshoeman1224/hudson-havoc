import { expect } from '@playwright/test';
import {
  expectCoasting,
  expectSceneVisible,
  numberFrom,
  openGame,
  pauseGame,
  uiOf,
  waitForGameFrames,
  test,
} from './helpers';

test('renders the test block and settles the rider', async ({ page, baseURL }) => {
  const problems: string[] = [];
  const foreignRequests: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(message.text());
    }
  });
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(String(baseURL)) && !/^(data|blob):/.test(url)) {
      foreignRequests.push(url);
    }
  });

  await openGame(page);
  await expect(uiOf(page)).toHaveAttribute('data-grounded', 'true');
  await expect.poll(async () => Math.abs(await numberFrom(page, 'y'))).toBeLessThan(0.03);
  await expectSceneVisible(page);
  expect(problems).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test('restarts repeatedly without leaking native physics objects', async ({ page }) => {
  await openGame(page, '?props=20');
  const bodies = await numberFrom(page, 'native-bodies');
  const shapes = await numberFrom(page, 'native-shapes');
  expect(bodies).toBeGreaterThan(20);
  for (let run = 2; run <= 6; run += 1) {
    await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
    await pauseGame(page);
    await page.getByRole('button', { name: 'Restart' }).click();
    await expect(uiOf(page)).toHaveAttribute('data-runs', String(run));
  }
  expect(await numberFrom(page, 'native-bodies')).toBe(bodies);
  expect(await numberFrom(page, 'native-shapes')).toBe(shapes);
});

test('rides, jumps, crashes and recovers with the keyboard', async ({ page }) => {
  await openGame(page);
  const ui = uiOf(page);
  await expect(ui).toHaveAttribute('data-grounded', 'true');

  await page.keyboard.press('Space');
  await expect(ui).toHaveAttribute('data-jumped', '1');
  await expect(ui).toHaveAttribute('data-landed', '1');

  // Turn towards the nearby side fence and hold the throttle until impact.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => numberFrom(page, 'x')).toBeLessThan(-4);
  await page.keyboard.up('ArrowLeft');
  await expect.poll(() => numberFrom(page, 'crashed')).toBeGreaterThan(0);
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'recovered')).toBeGreaterThan(0);
  await expect(ui).toHaveAttribute('data-mode', 'riding');
  await expect(ui).toHaveAttribute('data-grounded', 'true');
});

test('stops accelerating when the window loses focus', async ({ page }) => {
  await openGame(page);
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(2);
  // The key is still physically held; only the blur can release it.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expectCoasting(page);
});

test('pauses and resumes the same session with Escape', async ({ page }) => {
  await openGame(page);
  const ui = uiOf(page);
  await page.keyboard.down('KeyW');
  // Fast enough to still be rolling when coasting is checked after the pause.
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(6);
  await page.keyboard.press('Escape');
  await expect(ui).toHaveAttribute('data-state', 'paused');
  const paused = await numberFrom(page, 'steps');
  await waitForGameFrames(page);
  expect(await numberFrom(page, 'steps')).toBe(paused);

  await page.keyboard.press('Escape');
  await expect(ui).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(paused);
  await expect(ui).toHaveAttribute('data-runs', '1');
  // The throttle held before the pause must not carry on by itself.
  await expectCoasting(page);
});

test('pauses when the page goes to the background', async ({ page }) => {
  await openGame(page, '?props=5');
  const setVisibility = (state: DocumentVisibilityState): Promise<void> =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);

  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
  await setVisibility('hidden');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  await setVisibility('visible');
  // Stay paused, so that returning players are not thrown into a moving game.
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  const paused = await numberFrom(page, 'steps');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(paused);
});

test('looks around by dragging, then returns behind the rider', async ({ page }) => {
  await openGame(page);
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.mouse.move(width * 0.6, height * 0.3);
  await page.mouse.down();
  await page.mouse.move(width * 0.6 + 150, height * 0.3, { steps: 5 });
  await expect.poll(() => numberFrom(page, 'camera-x')).toBeLessThan(-3);
  await page.mouse.up();
  await expect.poll(async () => Math.abs(await numberFrom(page, 'camera-x'))).toBeLessThan(0.3);
});

test('applies and remembers graphics settings', async ({ page }) => {
  await openGame(page);
  const canvasWidth = (): Promise<number> =>
    page.locator('#game-canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).width);
  const { width, density } = await page.evaluate(() => ({
    width: window.innerWidth,
    density: window.devicePixelRatio,
  }));

  await pauseGame(page);
  for (const [name, cap] of [
    ['High', 2.5],
    ['Low', 1],
  ] as const) {
    await page.getByRole('radio', { name }).check();
    const expected = width * Math.min(density, cap);
    await expect.poll(async () => Math.abs((await canvasWidth()) - expected)).toBeLessThan(2);
  }
  // Changing the size clears the canvas, so the paused scene must have been drawn again.
  await expectSceneVisible(page, 'left-edge');
  await page.getByRole('checkbox', { name: 'Show performance numbers' }).check();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByText('Frame p95')).toBeVisible();

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect(page.getByText('Frame p95')).toBeVisible();
  await pauseGame(page);
  await expect(page.getByRole('radio', { name: 'Low' })).toBeChecked();
});

test('runs a hands-free performance test and shows the results', async ({ page }) => {
  await page.goto('./?map=test-block&test=2&props=5');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'testing');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'results');
  expect(await numberFrom(page, 'steps')).toBeGreaterThanOrEqual(120);
  expect(await numberFrom(page, 'z')).toBeGreaterThan(-40);
  await expect(page.getByRole('dialog').getByText('Below 30 FPS')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the game' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
});

test('goes back step by step with the Back button of the Android app', async ({ page }) => {
  await openGame(page);
  /** Sends what MainActivity.java sends. Returns whether the game stays in front. */
  const goBack = (): Promise<boolean> =>
    page.evaluate(() => !window.dispatchEvent(new Event('backbutton', { cancelable: true })));
  expect(await goBack()).toBe(true);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  await page.getByRole('button', { name: 'Rider & outfit' }).click();
  await expect(page.getByRole('heading', { name: 'Rider & outfit' })).toBeVisible();
  expect(await goBack()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  expect(await goBack()).toBe(false);
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
});
