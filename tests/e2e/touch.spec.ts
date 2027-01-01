import { expect, type Page } from '@playwright/test';
import { expectCoasting, numberFrom, openGame, pauseGame, uiOf, test } from './helpers';

interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

async function centerOf(page: Page, control: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-control=${control}]`).boundingBox();
  if (!box) {
    throw new Error(`${control} is not visible`);
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe('real multi-touch', () => {
  test.skip(
    ({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch,
    'Only Chromium can inject several real touch points',
  );

  /** Start and move events list every finger that is down; an end event lists the one lifted. */
  async function createHand(page: Page) {
    const session = await page.context().newCDPSession(page);
    const fingers = new Map<number, Finger>();
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      touchPoints = [...fingers.values()],
    ) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    return {
      down: async (finger: Finger) => {
        fingers.set(finger.id, finger);
        await send('touchStart');
      },
      move: async (finger: Finger) => {
        fingers.set(finger.id, finger);
        await send('touchMove');
      },
      up: async (id: number) => {
        const lifted = fingers.get(id);
        fingers.delete(id);
        await send('touchEnd', lifted && [lifted]);
      },
      cancel: async () => {
        fingers.clear();
        await send('touchCancel', []);
      },
    };
  }

  test('steers, accelerates and jumps at the same time', async ({ page }) => {
    await openGame(page);
    const hand = await createHand(page);
    const ride = await centerOf(page, 'ride');
    await hand.down({ id: 1, ...ride });
    await hand.move({ id: 1, x: ride.x + 50, y: ride.y - 40 });
    await hand.down({ id: 2, ...(await centerOf(page, 'jump-button')) });
    await expect.poll(() => numberFrom(page, 'jumped')).toBe(1);
    await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(3);
    await expect.poll(() => numberFrom(page, 'x')).toBeGreaterThan(0.5);
    // Holding Jump is one jump.
    expect(await numberFrom(page, 'jumped')).toBe(1);
  });

  test('keeps riding when the jump thumb lifts and coasts when the riding thumb does', async ({
    page,
  }) => {
    await openGame(page);
    const hand = await createHand(page);
    const ride = await centerOf(page, 'ride');
    await hand.down({ id: 1, ...ride });
    await hand.move({ id: 1, x: ride.x, y: ride.y - 40 });
    await hand.down({ id: 2, ...(await centerOf(page, 'jump-button')) });
    await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(3);
    await hand.up(2);
    const speed = await numberFrom(page, 'speed');
    await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(speed + 1);
    await hand.up(1);
    await expectCoasting(page);
  });

  test('releases everything when the system cancels the touch', async ({ page }) => {
    await openGame(page);
    const hand = await createHand(page);
    const ride = await centerOf(page, 'ride');
    await hand.down({ id: 1, ...ride });
    await hand.move({ id: 1, x: ride.x, y: ride.y - 40 });
    await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(3);
    await hand.cancel();
    await expectCoasting(page);
  });
});

/** Sends a synthetic touch pointer event to a control, which works in every browser. */
function sendPointer(
  page: Page,
  control: string,
  type: string,
  pointerId: number,
  [offsetX, offsetY]: readonly [number, number] = [0, 0],
): Promise<void> {
  return page.locator(`[data-control=${control}]`).evaluate(
    (element, [eventType, id, x, y]) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      element.dispatchEvent(
        new PointerEvent(eventType, {
          bubbles: true,
          pointerId: id,
          pointerType: 'touch',
          clientX: left + width / 2 + x,
          clientY: top + height / 2 + y,
        }),
      );
    },
    [type, pointerId, offsetX, offsetY] as const,
  );
}

/** Desktop browsers hide the controls until the first touch, and a finger cannot hit a hidden one. */
async function touchScreen(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
  });
  await expect(page.locator('[data-control=stick]')).toBeVisible();
}

async function startRiding(page: Page, pointerId: number): Promise<void> {
  await touchScreen(page);
  await sendPointer(page, 'ride', 'pointerdown', pointerId);
  await sendPointer(page, 'ride', 'pointermove', pointerId, [0, -40]);
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(3);
}

test('works from pointer events in every browser and shows controls on first touch', async ({
  page,
}) => {
  await openGame(page);
  await touchScreen(page);
  await sendPointer(page, 'ride', 'pointerdown', 11);
  await sendPointer(page, 'ride', 'pointermove', 11, [-50, -40]);
  await expect.poll(() => numberFrom(page, 'x')).toBeLessThan(-1);
  // The whole area around the button jumps, not only the button.
  await sendPointer(page, 'jump', 'pointerdown', 13);
  await expect.poll(() => numberFrom(page, 'jumped')).toBe(1);
});

test('brakes and then reverses when the stick is pulled down', async ({ page }) => {
  await openGame(page);
  await startRiding(page, 11);
  await sendPointer(page, 'ride', 'pointermove', 11, [0, 40]);
  // Only reversing can bring the rider back past where braking started.
  const start = await numberFrom(page, 'z');
  await expect.poll(() => numberFrom(page, 'z')).toBeGreaterThan(start);
  await expect.poll(() => numberFrom(page, 'z'), { timeout: 10_000 }).toBeLessThan(start - 0.5);
  expect(await numberFrom(page, 'crashed')).toBe(0);
});

test('ignores fingers that stayed down through a pause', async ({ page }) => {
  await openGame(page);
  await startRiding(page, 11);
  await pauseGame(page);
  await page.getByRole('button', { name: 'Resume' }).click();
  await sendPointer(page, 'ride', 'pointermove', 11, [50, -40]);
  await expectCoasting(page);
  expect(await numberFrom(page, 'x')).toBeCloseTo(0, 1);
});

test('stops riding when the browser cancels the pointer', async ({ page }) => {
  await openGame(page);
  await startRiding(page, 21);
  await sendPointer(page, 'ride', 'pointercancel', 21);
  await expectCoasting(page);
});

test('swaps the stick and the Jump button, and remembers it', async ({ page }) => {
  await openGame(page);
  const isLeft = async (control: string): Promise<boolean> => {
    const box = await page.locator(`[data-control=${control}]`).boundingBox();
    if (!box) throw new Error(`${control} is not shown`);
    return box.x + box.width / 2 < (page.viewportSize()?.width ?? 0) / 2;
  };
  const sides = async (): Promise<boolean[]> =>
    Promise.all(['ride', 'stick', 'jump', 'jump-button'].map(isLeft));
  await touchScreen(page);
  expect(await sides()).toEqual([true, true, false, false]);

  await pauseGame(page);
  const menu = page.getByRole('dialog', { name: 'Paused' });
  await expect(menu).toContainText('Left thumb: push up to go');
  await menu.getByRole('checkbox', { name: 'Swap stick and Jump' }).check();
  await expect(menu).toContainText('Right thumb: push up to go');
  await menu.getByRole('button', { name: 'Resume' }).click();
  expect(await sides()).toEqual([false, false, true, true]);

  // Left is still left for the stick.
  await sendPointer(page, 'ride', 'pointerdown', 11);
  await sendPointer(page, 'ride', 'pointermove', 11, [-50, -40]);
  await expect.poll(() => numberFrom(page, 'x')).toBeLessThan(-1);
  await sendPointer(page, 'jump', 'pointerdown', 13);
  await expect.poll(() => numberFrom(page, 'jumped')).toBe(1);

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await touchScreen(page);
  expect(await sides()).toEqual([false, false, true, true]);
});

test('offers to swap sides only where there are touch controls', async ({ page }) => {
  await openGame(page);
  const usesTouch = (await uiOf(page).getAttribute('data-touch')) === 'true';
  await pauseGame(page);
  await expect(page.getByRole('checkbox', { name: 'Swap stick and Jump' })).toBeVisible({
    visible: usesTouch,
  });
});

for (const { place, query, parts, swapped } of [
  { place: 'the test block', query: '?props=5&dpr=1', parts: 5, swapped: false },
  { place: 'a map with credits', query: '?map=hudson&dpr=1', parts: 6, swapped: false },
  { place: 'a map with swapped sides', query: '?map=hudson&dpr=1', parts: 6, swapped: true },
])
  test(`keeps every control on screen and separate in both orientations on ${place}`, async ({
    page,
  }) => {
    // Keeps the sound button on screen, like a browser that goes on blocking sound.
    await page.addInitScript(() => {
      Object.defineProperty(BaseAudioContext.prototype, 'state', { get: () => 'suspended' });
    });
    await openGame(page, query);
    await uiOf(page).evaluate((ui, value) => {
      ui.dataset.swapped = String(value);
    }, swapped);
    // The system font differs between devices. This is a wide one that CI and most Linux systems have.
    await page.addStyleTag({ content: ':root { font-family: "DejaVu Sans", sans-serif; }' });
    await touchScreen(page);
    for (const size of [
      { width: 568, height: 320 },
      { width: 780, height: 360 },
      { width: 844, height: 390 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.locator('#game-canvas')).toHaveJSProperty('width', size.width);
      await expect(page.locator('#game-canvas')).toHaveJSProperty('height', size.height);
      const boxes = await page
        .locator(
          '.hud, .pause-button, .sound-button, .touch-stick, .touch-jump-button, .credits:not(:empty)',
        )
        .evaluateAll((elements) =>
          elements.map((element) => {
            const { left, top, right, bottom } = element.getBoundingClientRect();
            return { name: element.getAttribute('class') ?? '', left, top, right, bottom };
          }),
        );
      expect(boxes).toHaveLength(parts);
      for (const [index, a] of boxes.entries()) {
        expect(a.left, a.name).toBeGreaterThanOrEqual(0);
        expect(a.top, a.name).toBeGreaterThanOrEqual(0);
        expect(a.right, a.name).toBeLessThanOrEqual(size.width);
        expect(a.bottom, a.name).toBeLessThanOrEqual(size.height);
        for (const b of boxes.slice(index + 1)) {
          const overlaps =
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          expect(overlaps, `${a.name} overlaps ${b.name} at ${size.width}x${size.height}`).toBe(
            false,
          );
        }
      }

      await pauseGame(page);
      const menu = await page.getByRole('dialog').boundingBox();
      expect(menu && menu.y >= 0 && menu.y + menu.height <= size.height).toBe(true);
      // Nothing may be hidden below the fold; only screens lower than 360 px may scroll.
      if (size.height >= 360) {
        const hidden = await page
          .getByRole('dialog')
          .evaluate((dialog) => dialog.scrollHeight - dialog.clientHeight);
        expect(hidden, `menu scrolls at ${size.width}x${size.height}`).toBeLessThanOrEqual(0);
      }
      await page.getByRole('button', { name: 'Resume' }).click();
      await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
    }
  });
