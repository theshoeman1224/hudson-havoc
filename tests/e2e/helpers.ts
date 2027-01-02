import { expect, test as base, type Locator, type Page } from '@playwright/test';

interface SoundProbe {
  readonly meters: AnalyserNode[];
  readonly sources: Set<AudioScheduledSourceNode>;
}
type ProbedWindow = Window & { soundProbe?: SoundProbe };

/** Runs in the page: measures all sound on its way out and keeps it off the speakers. */
function probeSound(): void {
  const probe: SoundProbe = { meters: [], sources: new Set() };
  (window as ProbedWindow).soundProbe = probe;
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the right `this` below
  const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
  AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
    if (!(to instanceof AudioDestinationNode)) {
      return connect.call(this, to);
    }
    const meter = to.context.createAnalyser();
    const silence = to.context.createGain();
    // The longest window there is, so that slow machines do not look too late for a short effect.
    meter.fftSize = 32768;
    silence.gain.value = 0;
    probe.meters.push(meter);
    connect.call(this, meter);
    connect.call(meter, silence);
    return connect.call(silence, to);
  } as typeof AudioNode.prototype.connect;
  for (const { prototype } of [OscillatorNode, AudioBufferSourceNode]) {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the right `this` below
    const start = prototype.start as (this: AudioScheduledSourceNode, ...times: number[]) => void;
    prototype.start = function (this: AudioScheduledSourceNode, ...times: number[]) {
      probe.sources.add(this);
      this.addEventListener('ended', () => probe.sources.delete(this));
      start.apply(this, times);
    };
  }
}

/**
 * What Firefox says when it cannot start WebGL. Without a GPU that happens now and then, and works
 * again a moment later (see docs/testing/ci-reliability.md).
 */
const GRAPHICS_REFUSED = 'FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS';
const pagesWithRefusal = new WeakSet<Page>();

/** Whether Firefox refused graphics since the last call. */
export function takeGraphicsRefusal(page: Page): boolean {
  const wasRefused = pagesWithRefusal.delete(page);
  if (wasRefused) console.warn(`Firefox refused graphics in "${test.info().title}"`);
  return wasRefused;
}

/** Every test page has the sound probe, and notices when Firefox refuses graphics. */
export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('console', (message) => {
      if (message.text().includes(GRAPHICS_REFUSED)) pagesWithRefusal.add(page);
    });
    await page.addInitScript(probeSound);
    await use(page);
  },
});

/** Loudness of the last 0.7 s, or 0 while audio is stopped. */
export function soundLevel(page: Page): Promise<number> {
  return page.evaluate(() => {
    const levels = ((window as ProbedWindow).soundProbe?.meters ?? []).map((meter) => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
      return meter.context.state === 'running' ? Math.sqrt(power) : 0;
    });
    return Math.max(0, ...levels);
  });
}

/** Tones and noises that have started and not ended yet. */
export function activeSounds(page: Page): Promise<number> {
  return page.evaluate(() => (window as ProbedWindow).soundProbe?.sources.size ?? 0);
}

export function uiOf(page: Page): Locator {
  return page.locator('#ui-root');
}

export async function numberFrom(page: Page, attribute: string): Promise<number> {
  return Number(await uiOf(page).getAttribute(`data-${attribute}`));
}

/**
 * Waits until the game has started. Loads the page again, at most twice, if Firefox refused graphics;
 * every other error fails.
 *
 * It asks the page only once if all is well: on a slow machine each question can take a second, and
 * tests may look for something that happens right at the start.
 */
export async function expectPlaying(page: Page): Promise<void> {
  const settled = page.locator('#ui-root:is([data-state=playing], [data-state=error])');
  for (let reloads = 0; reloads < 2; reloads += 1) {
    const state = await settled.getAttribute('data-state', { timeout: 20_000 });
    if (state === 'playing') return;
    if (!takeGraphicsRefusal(page)) break;
    await page.reload();
  }
  await expect(uiOf(page)).toHaveAttribute('data-state', 'playing');
}

// Give the game multiple chances to advance even on a slow renderer.
export async function waitForGameFrames(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame++) {
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    }
  });
}

/** Opens the test block, which needs no download, unless the query names a map. */
export async function openGame(page: Page, query = ''): Promise<void> {
  const params = new URLSearchParams(query);
  if (!params.has('map')) params.set('map', 'test-block');
  await page.goto(`./?${params.toString()}`);
  await expectPlaying(page);
}

export async function pauseGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(uiOf(page)).toHaveAttribute('data-state', 'paused');
}

/**
 * Checks that the rider is coasting. A stuck throttle also ends at speed 0 eventually, by crashing
 * into something, so slowing down only counts without a new crash. Waiting for a full stop would
 * be unreliable: from top speed that takes about 40 m, which can reach a fence.
 */
export async function expectCoasting(page: Page): Promise<void> {
  const crashes = await numberFrom(page, 'crashed');
  const speed = await numberFrom(page, 'speed');
  await expect.poll(() => numberFrom(page, 'speed')).toBeLessThan(speed - 1.5);
  expect(await numberFrom(page, 'crashed')).toBe(crashes);
}

/**
 * Counts distinct coarse colors in the drawn scene. `middle` avoids the HUD and touch controls;
 * `left-edge` stays visible beside an open menu.
 */
async function countSceneColors(
  page: Page,
  area: 'middle' | 'left-edge' = 'middle',
): Promise<number> {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const image = await page.screenshot({
    clip:
      area === 'middle'
        ? { x: width * 0.3, y: height * 0.2, width: width * 0.35, height: height * 0.7 }
        : { x: 0, y: 0, width: width * 0.12, height },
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

/**
 * Checks that the 3D scene is visible. It retries because WebKit on Linux sometimes captures an
 * empty canvas under load although the game drew the frame (see docs/testing/m2-baseline.md).
 * A canvas that stays blank still fails.
 */
export async function expectSceneVisible(
  page: Page,
  area: 'middle' | 'left-edge' = 'middle',
): Promise<void> {
  // Sky, grass, road and rider; a blank canvas has one or two colors.
  await expect.poll(() => countSceneColors(page, area)).toBeGreaterThan(area === 'middle' ? 4 : 2);
}

export async function openWardrobe(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Rider & outfit/ }).click();
  await expect(page.getByRole('dialog', { name: 'Rider & outfit' })).toBeVisible();
}

/** Chooses an outfit in the rider picker. */
export async function chooseCostume(
  page: Page,
  name: 'Hot dog' | 'Pickle' | 'Rocker' | 'Emo',
): Promise<void> {
  await page.getByRole('radio', { name }).check();
}

/** Runs in the page: presses jump again as soon as the rider is in the air. */
function pressJumpInTheAir(): void {
  const ui = document.querySelector<HTMLElement>('#ui-root');
  if (!ui) return;
  const observer = new MutationObserver(() => {
    if (ui.dataset.grounded !== 'false') return;
    observer.disconnect();
    for (const type of ['keydown', 'keyup']) {
      document.body.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true }));
    }
  });
  observer.observe(ui, { attributeFilter: ['data-grounded'] });
}

/**
 * Jumps and does a trick. The second press comes from the page itself, because one from the test
 * can arrive after the jump, which lasts only a second, when the machine is busy. `heldKey` picks
 * the trick.
 */
export async function landTrick(page: Page, heldKey?: string): Promise<void> {
  await expect(async () => {
    await expect(uiOf(page)).toHaveAttribute('data-mode', 'riding');
    await expect(uiOf(page)).toHaveAttribute('data-grounded', 'true');
    const score = await numberFrom(page, 'score');
    await page.evaluate(pressJumpInTheAir);
    if (heldKey !== undefined) await page.keyboard.down(heldKey);
    await page.keyboard.press('Space');
    await expect.poll(() => numberFrom(page, 'trick')).toBeGreaterThan(0);
    if (heldKey !== undefined) await page.keyboard.up(heldKey);
    // Only a landed trick can earn this here.
    await expect
      .poll(() => numberFrom(page, 'score'), { timeout: 5000 })
      .toBeGreaterThanOrEqual(score + 100);
  }).toPass();
}
