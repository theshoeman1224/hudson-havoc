import { expect } from '@playwright/test';
import {
  chooseCostume,
  expectSceneVisible,
  numberFrom,
  openGame,
  openWardrobe,
  pauseGame,
  uiOf,
  test,
} from './helpers';

test('offers every costume from the start and remembers the choice', async ({ page }) => {
  await openGame(page, '?props=5');
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'hot-dog');
  await pauseGame(page);
  await openWardrobe(page);
  await expect(page.getByRole('group', { name: 'Character' }).getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: 'Man', exact: true })).toBeChecked();
  const options = page.getByRole('group', { name: 'Outfit' }).getByRole('radio');
  await expect(options).toHaveCount(4);
  for (const option of await options.all()) {
    await expect(option).toBeEnabled();
  }

  const steps = await numberFrom(page, 'steps');
  const meshes = await numberFrom(page, 'meshes');
  for (const name of ['Pickle', 'Hot dog', 'Emo', 'Rocker', 'Pickle'] as const) {
    await chooseCostume(page, name);
    await expect(uiOf(page)).toHaveAttribute('data-costume', name.toLowerCase().replace(' ', '-'));
    expect(await numberFrom(page, 'meshes')).toBe(meshes);
  }
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'pickle');
  await page.getByRole('radio', { name: 'Woman' }).check();
  await expect(page.getByRole('img', { name: 'Woman · Pickle, front' })).toBeVisible();
  await page.getByRole('button', { name: 'Show back' }).click();
  await expect(page.getByRole('img', { name: 'Woman · Pickle, back' })).toBeVisible();
  // Changing clothes neither restarts the ride nor leaves old models behind.
  expect(await numberFrom(page, 'steps')).toBe(steps);
  expect(await numberFrom(page, 'runs')).toBe(1);
  expect(await numberFrom(page, 'meshes')).toBe(meshes);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expectSceneVisible(page);

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-character', 'woman');
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'pickle');
  await pauseGame(page);
  await openWardrobe(page);
  await expect(page.getByRole('radio', { name: 'Pickle' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Woman' })).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(uiOf(page)).toHaveAttribute('data-character', 'man');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Rider & outfit/ })).toBeFocused();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
});

test('draws the chosen costume', async ({ page }) => {
  await openGame(page, '?props=0');
  /** Share of the area around the rider that has bun colors or pickle colors. */
  const share = async (kind: 'bun' | 'pickle' | 'pink' | 'red'): Promise<number> => {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
    const size = Math.min(width, height) * 0.4;
    const image = await page.screenshot({
      clip: { x: width / 2 - size / 2, y: height * 0.35, width: size, height: size },
    });
    return page.evaluate(
      async ([base64, wanted]) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${base64}`;
        await picture.decode();
        const canvas = document.createElement('canvas');
        canvas.width = picture.width;
        canvas.height = picture.height;
        const context = canvas.getContext('2d');
        context?.drawImage(picture, 0, 0);
        const { data } = context?.getImageData(0, 0, canvas.width, canvas.height) ?? { data: [] };
        let hits = 0;
        for (let index = 0; index < data.length; index += 4) {
          const [r = 0, g = 0, b = 0] = data.slice(index, index + 3);
          const isBun = r > 150 && r > g * 1.15 && g > b * 1.3;
          // Darker than the lawn, which is green as well.
          const isPickle = g > r * 1.3 && g > b * 1.7 && g < 165;
          const pink = r > 140 && g < 110 && b > 100 && r > b * 1.25;
          const red = r > 155 && g < 95 && b < 90;
          hits += Number({ bun: isBun, pickle: isPickle, pink, red }[wanted]);
        }
        return hits / (data.length / 4);
      },
      [image.toString('base64'), kind] as const,
    );
  };
  await expect.poll(() => share('bun')).toBeGreaterThan(0.05);
  expect(await share('pickle')).toBeLessThan(0.02);
  await pauseGame(page);
  await openWardrobe(page);
  await chooseCostume(page, 'Pickle');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => share('pickle')).toBeGreaterThan(0.05);
  expect(await share('bun')).toBeLessThan(0.02);
  for (const [name, color] of [
    ['Emo', 'pink'],
    ['Rocker', 'red'],
  ] as const) {
    await pauseGame(page);
    await openWardrobe(page);
    await page.getByRole('radio', { name: 'Woman' }).check();
    await chooseCostume(page, name);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(() => share(color)).toBeGreaterThan(0.001);
    expect(await share('pickle')).toBeLessThan(0.02);
  }
});

test('fits the wardrobe and its preview on a phone in either orientation', async ({ page }) => {
  await openGame(page, '?props=0&dpr=1');
  await pauseGame(page);
  await openWardrobe(page);
  await page.addStyleTag({ content: ':root { font-family: "DejaVu Sans", sans-serif; }' });
  await page.getByRole('radio', { name: 'Woman' }).check();
  await chooseCostume(page, 'Rocker');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [780, 360],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    const overflow = await page
      .getByRole('dialog')
      .evaluate((box) => [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight]);
    expect(overflow, `wardrobe at ${width} × ${height}`).toEqual([0, 0]);
    // Both characters side by side below their title, which Safari once put into the first tile.
    const [title, man, woman] = await Promise.all(
      [
        page.getByText('Character', { exact: true }),
        page.getByRole('radio', { name: 'Man', exact: true }),
        page.getByRole('radio', { name: 'Woman' }),
      ].map((part) => part.boundingBox()),
    );
    expect(man?.y).toBeCloseTo(woman?.y ?? 0, 0);
    expect(man?.y).toBeGreaterThanOrEqual((title?.y ?? 0) + (title?.height ?? 0) - 4);
    await expect(page.getByRole('img', { name: 'Woman · Rocker, front' })).toBeInViewport({
      ratio: 0.99,
    });
    await expect(page.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 0.99 });
  }
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
});
