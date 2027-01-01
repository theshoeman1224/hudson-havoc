import { expect, type Page } from '@playwright/test';
import { activeSounds, numberFrom, openGame, pauseGame, soundLevel, test, uiOf } from './helpers';

type CountingWindow = Window & { contexts?: AudioContext[] };

const AUDIBLE = 0.005;
const SILENT = 0.0001;
/** Look often: some effects last only a quarter of a second. */
const OFTEN = { intervals: [100] };

test('is silent until the first input, then follows the ride and the pause menu', async ({
  page,
}) => {
  await openGame(page, '?props=0');
  expect(await activeSounds(page)).toBe(0);
  await page.keyboard.down('KeyW');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);

  await page.keyboard.press('Escape');
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
  await expect.poll(() => soundLevel(page), OFTEN).toBeLessThan(SILENT);
  await expect.poll(() => activeSounds(page)).toBe(0);

  await page.keyboard.up('KeyW');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.press('Space');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);
});

test('honors and remembers mute and volume', async ({ page }) => {
  await openGame(page, '?props=0');
  await pauseGame(page);
  const mute = page.getByRole('checkbox', { name: 'Mute' });
  const volume = page.getByRole('slider', { name: 'Volume' });
  // Changing the volume plays a sample.
  await volume.fill('100');
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);
  await volume.fill('30');
  await mute.check();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(5);
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'false');
  expect(await soundLevel(page)).toBe(0);
  await page.keyboard.up('KeyW');

  await page.reload();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await pauseGame(page);
  await expect(mute).toBeChecked();
  await expect(volume).toHaveValue('30');
  await mute.uncheck();
  await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE / 5);
});

test('leaves no sounds behind when the session restarts', async ({ page }) => {
  await openGame(page, '?props=0');
  await page.keyboard.down('KeyW');
  await expect.poll(() => activeSounds(page)).toBeGreaterThan(0);
  const riding = await activeSounds(page);
  for (let run = 2; run <= 4; run += 1) {
    await pauseGame(page);
    await page.getByRole('button', { name: 'Restart' }).click();
    await expect(uiOf(page)).toHaveAttribute('data-runs', String(run));
  }
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => activeSounds(page)).toBeLessThanOrEqual(riding);
});

test('stops the audio hardware in the background', async ({ page }) => {
  await openGame(page, '?props=0');
  await page.keyboard.press('KeyW');
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(uiOf(page)).toHaveAttribute('data-audible', 'false');
  expect(await soundLevel(page)).toBe(0);
});

test('plays on without sound when the browser has none', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined });
  });
  await openGame(page, '?props=0');
  await page.keyboard.down('KeyW');
  await expect.poll(() => numberFrom(page, 'speed')).toBeGreaterThan(5);
});

/** What an iPhone does differently, acted out in the browsers that tests can use. */
test.describe('like on an iPhone', () => {
  const kindOfSound = (page: Page): Promise<string | undefined> =>
    page.evaluate(() => (navigator as { audioSession?: { type: string } }).audioSession?.type);

  test('keeps playing with the silent switch on, and gives music back when muted', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
    });
    await openGame(page, '?props=0');
    // Music from another app goes on until the game makes a sound.
    expect(await kindOfSound(page)).toBe('auto');
    await page.keyboard.press('KeyW');
    expect(await kindOfSound(page)).toBe('playback');
    await pauseGame(page);
    await page.getByRole('checkbox', { name: 'Mute' }).check();
    expect(await kindOfSound(page)).toBe('auto');
    await page.getByRole('checkbox', { name: 'Mute' }).uncheck();
    expect(await kindOfSound(page)).toBe('playback');
  });

  test('offers a button until a tap has turned the sound on', async ({ page }) => {
    // Sliding over the stick does not count as a tap there, so only the button helps.
    await page.addInitScript(() => {
      const RealContext = AudioContext;
      let hasTapped = false;
      window.addEventListener('click', () => (hasTapped = true), { capture: true });
      window.AudioContext = class extends RealContext {
        constructor(options?: AudioContextOptions) {
          super(options);
          if (!hasTapped) void super.suspend();
        }
        override resume(): Promise<void> {
          return hasTapped ? super.resume() : new Promise(() => undefined);
        }
      };
    });
    await openGame(page, '?props=0');
    const button = page.getByRole('button', { name: 'Turn on sound' });
    const touch = (type: string): Promise<void> =>
      page.evaluate((name) => {
        window.dispatchEvent(new PointerEvent(name, { pointerType: 'touch' }));
      }, type);
    await touch('pointerdown');
    await expect(button).toBeVisible();
    await touch('pointerup');
    await expect(uiOf(page)).toHaveAttribute('data-audible', 'false');
    await expect(button).toBeVisible();
    await button.evaluate((element: HTMLButtonElement) => {
      element.click();
    });
    await expect(uiOf(page)).toHaveAttribute('data-audible', 'true');
    await expect(button).toBeHidden();
  });

  test('never shows the button to somebody who muted the game', async ({ page }) => {
    await openGame(page, '?props=0');
    await pauseGame(page);
    await page.getByRole('checkbox', { name: 'Mute' }).check();
    await page.reload();
    await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
    await page.evaluate(() => {
      window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
    });
    await expect(page.locator('[data-control=stick]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Turn on sound' })).toBeHidden();
  });

  for (const { trouble, breakAudio } of [
    {
      trouble: 'audio that stays interrupted after a call',
      breakAudio: () => {
        const [first] = (window as CountingWindow).contexts ?? [];
        if (!first) throw new Error('No audio yet');
        Object.defineProperty(first, 'state', { get: () => 'interrupted' });
        first.resume = () => new Promise(() => undefined);
        first.dispatchEvent(new Event('statechange'));
      },
    },
    {
      trouble: 'audio that claims to run but stands still',
      breakAudio: () => {
        const [first] = (window as CountingWindow).contexts ?? [];
        if (!first) throw new Error('No audio yet');
        Object.defineProperty(first, 'currentTime', { get: () => 1 });
      },
    },
    {
      trouble: 'audio that was in the background',
      breakAudio: () => {
        for (const value of ['hidden', 'visible']) {
          Object.defineProperty(document, 'visibilityState', { configurable: true, value });
          document.dispatchEvent(new Event('visibilitychange'));
        }
      },
    },
  ]) {
    test(`starts over with ${trouble}`, async ({ page }) => {
      await page.addInitScript(() => {
        const RealContext = AudioContext;
        const contexts: AudioContext[] = [];
        (window as CountingWindow).contexts = contexts;
        window.AudioContext = class extends RealContext {
          constructor(options?: AudioContextOptions) {
            super(options);
            contexts.push(this);
          }
        };
      });
      const count = (): Promise<number | undefined> =>
        page.evaluate(() => (window as CountingWindow).contexts?.length);
      await openGame(page, '?props=0');
      await page.keyboard.press('KeyW');
      await expect(uiOf(page)).toHaveAttribute('data-audible', 'true');
      await page.keyboard.press('KeyW');
      expect(await count()).toBe(1);
      await page.evaluate(breakAudio);
      // Somebody who keeps pressing keys until there is sound.
      await expect
        .poll(
          async () => {
            await page.keyboard.press('KeyW');
            return count();
          },
          { intervals: [500] },
        )
        .toBe(2);
      // The page paused itself in the background.
      const resume = page.getByRole('button', { name: 'Resume' });
      if (await resume.isVisible()) await resume.click();
      await expect(uiOf(page)).toHaveAttribute('data-audible', 'true');
      await page.keyboard.press('Space');
      await expect.poll(() => soundLevel(page), OFTEN).toBeGreaterThan(AUDIBLE);
    });
  }
});
