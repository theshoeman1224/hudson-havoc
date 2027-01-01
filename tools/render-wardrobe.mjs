// Run from the repo root after changing the rig or the order of the wardrobe options.
import { writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const scooters = process.argv.includes('--scooters');
const [bundle] = await build({
  configFile: false,
  build: { write: false, lib: { entry: 'tools/wardrobe.ts', name: 'wardrobe', formats: ['iife'] } },
});
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.output[0].code });
  const data = await page.evaluate((flag) => globalThis.wardrobe.render(flag), scooters);
  if (!data.startsWith('data:image/webp;base64,')) throw new Error('Expected WebP');
  await writeFile(
    scooters ? 'src/ui/scooters.webp' : 'src/ui/wardrobe.webp',
    Buffer.from(data.split(',')[1], 'base64'),
  );
} finally {
  await browser.close();
}
