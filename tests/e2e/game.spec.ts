import { expect, test, type Locator, type Page } from '@playwright/test';

function panelOf(page: Page): Locator {
  return page.locator('#ui-root');
}

async function numberFrom(page: Page, attribute: string): Promise<number> {
  return Number(await panelOf(page).getAttribute(`data-${attribute}`));
}

async function openGame(page: Page, query = ''): Promise<void> {
  await page.goto(`./${query}`);
  await expect(panelOf(page)).toHaveAttribute('data-state', 'running');
}

/** Counts distinct coarse colors in a screenshot of the area to the right of the panel. */
async function countSceneColors(page: Page): Promise<number> {
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const left = Math.ceil(viewport.width / 2);
  const image = await page.screenshot({
    clip: { x: left, y: 0, width: viewport.width - left, height: viewport.height },
  });
  return page.evaluate(async (base64) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${base64}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D canvas unavailable');
    }
    context.drawImage(picture, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3);
      colors.add(((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5));
    }
    return colors.size;
  }, image.toString('base64'));
}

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
  await expect(panelOf(page)).toHaveAttribute('data-grounded', 'true');
  await expect.poll(async () => Math.abs(await numberFrom(page, 'y'))).toBeLessThan(0.03);
  // Sky, grass, road, fence and obstacles; a blank or failed canvas has one or two.
  expect(await countSceneColors(page)).toBeGreaterThan(4);
  expect(problems).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test('restarts repeatedly without leaking native physics objects', async ({ page }) => {
  await openGame(page, '?props=20');
  const panel = panelOf(page);
  const bodies = await numberFrom(page, 'native-bodies');
  const shapes = await numberFrom(page, 'native-shapes');
  expect(bodies).toBeGreaterThan(20);
  for (let run = 2; run <= 6; run += 1) {
    await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
    await page.getByRole('button', { name: 'Restart' }).click();
    await expect(panel).toHaveAttribute('data-runs', String(run));
  }
  expect(await numberFrom(page, 'native-bodies')).toBe(bodies);
  expect(await numberFrom(page, 'native-shapes')).toBe(shapes);
});

test('rides, jumps, crashes and recovers with the keyboard', async ({ page }) => {
  await openGame(page);
  const panel = panelOf(page);
  await expect(panel).toHaveAttribute('data-grounded', 'true');

  await page.keyboard.press('Space');
  await expect(panel).toHaveAttribute('data-jumped', '1');
  await expect(panel).toHaveAttribute('data-landed', '1');

  // Turn towards the nearby side fence and hold the throttle until impact.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => numberFrom(page, 'x')).toBeLessThan(-4);
  await page.keyboard.up('ArrowLeft');
  await expect.poll(() => numberFrom(page, 'crashed')).toBeGreaterThan(0);
  await page.keyboard.up('KeyW');
  await expect.poll(() => numberFrom(page, 'recovered')).toBeGreaterThan(0);
  await expect(panel).toHaveAttribute('data-mode', 'riding');
  await expect(panel).toHaveAttribute('data-grounded', 'true');
});

test('stops accelerating when the window loses focus', async ({ page }) => {
  await openGame(page);
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(2);
  // The key is still physically held; only the blur can release it.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => numberFrom(page, 'speed')).toBe(0);
});

test('pauses the simulation while the page is hidden', async ({ page }) => {
  await openGame(page, '?props=5');
  const setVisibility = (state: DocumentVisibilityState): Promise<void> =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);

  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(5);
  await setVisibility('hidden');
  await page.waitForTimeout(700);
  const paused = await numberFrom(page, 'steps');
  await page.waitForTimeout(1500);
  expect(await numberFrom(page, 'steps')).toBe(paused);

  await setVisibility('visible');
  await expect.poll(() => numberFrom(page, 'steps')).toBeGreaterThan(paused);
});

test('explains when WebGL 2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('./');
  await expect(panelOf(page)).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('status')).toContainText('WebGL 2');
});

test('recovers from a failed physics download', async ({ page }) => {
  await page.route('**/*.wasm', (route) => route.abort());
  await page.goto('./?props=5');
  const panel = panelOf(page);
  await expect(panel).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('status')).toContainText('Could not start');

  await page.unroute('**/*.wasm');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(panel).toHaveAttribute('data-state', 'running');
});

test('fits the viewport after a resize', async ({ page }) => {
  await openGame(page, '?props=5&dpr=1');
  for (const size of [
    { width: 400, height: 800 },
    { width: 800, height: 400 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.locator('#game-canvas')).toHaveJSProperty('width', size.width);
    await expect(page.locator('#game-canvas')).toHaveJSProperty('height', size.height);
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(overflow).toEqual({ x: 0, y: 0 });
    const button = await page.getByRole('button', { name: 'Restart' }).boundingBox();
    expect(button && button.y + button.height).toBeLessThanOrEqual(size.height);
  }
});
