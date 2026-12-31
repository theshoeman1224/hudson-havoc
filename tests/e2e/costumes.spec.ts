import { expect } from '@playwright/test';
import {
  chooseCostume,
  expectSceneVisible,
  numberFrom,
  openGame,
  pauseGame,
  uiOf,
  test,
} from './helpers';

test('offers every costume from the start and remembers the choice', async ({ page }) => {
  await openGame(page, '?props=5');
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'hot-dog');
  await pauseGame(page);
  const options = page.getByRole('group', { name: 'Costume' }).getByRole('radio');
  await expect(options).toHaveCount(2);
  for (const option of await options.all()) {
    await expect(option).toBeEnabled();
  }

  const steps = await numberFrom(page, 'steps');
  const meshes = await numberFrom(page, 'meshes');
  for (const name of ['Pickle', 'Hot dog', 'Pickle'] as const) {
    await chooseCostume(page, name);
  }
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'pickle');
  // Changing clothes neither restarts the ride nor leaves old models behind.
  expect(await numberFrom(page, 'steps')).toBe(steps);
  expect(await numberFrom(page, 'runs')).toBe(1);
  expect(await numberFrom(page, 'meshes')).toBe(meshes);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expectSceneVisible(page);

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-costume', 'pickle');
  await pauseGame(page);
  await expect(page.getByRole('radio', { name: 'Pickle' })).toBeChecked();
});

test('draws the chosen costume', async ({ page }) => {
  await openGame(page, '?props=0');
  /** Share of the area around the rider that has bun colors or pickle colors. */
  const share = async (kind: 'bun' | 'pickle'): Promise<number> => {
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
          hits += Number(wanted === 'bun' ? isBun : isPickle);
        }
        return hits / (data.length / 4);
      },
      [image.toString('base64'), kind] as const,
    );
  };
  await expect.poll(() => share('bun')).toBeGreaterThan(0.05);
  expect(await share('pickle')).toBeLessThan(0.02);
  await pauseGame(page);
  await chooseCostume(page, 'Pickle');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => share('pickle')).toBeGreaterThan(0.05);
  expect(await share('bun')).toBeLessThan(0.02);
});
