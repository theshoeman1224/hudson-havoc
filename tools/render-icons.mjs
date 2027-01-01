/** Draws the app icons from public/icons/icon.svg. Usage: `node tools/render-icons.mjs` */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
/** Paths, sizes in pixels, and the margin around the picture in its own units of 1/512. */
const ICONS = [
  ['public/icons/icon-192.png', 192],
  ['public/icons/icon-512.png', 512],
  // iOS ignores the sizes in the manifest and rounds the corners itself.
  ['public/icons/apple-touch-icon.png', 180],
  ['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024],
  // Android shows the middle two thirds and cuts them to the shape of the phone's icons.
  ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png', 432, 128],
];

const browser = await chromium.launch();
try {
  for (const [path, size, margin = 0] of ICONS) {
    const box = [-margin, -margin, 512 + 2 * margin, 512 + 2 * margin].join(' ');
    const picture = svg.replace('viewBox="0 0 512 512"', `viewBox="${box}"`);
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${picture}`);
    await page.screenshot({ path });
    await page.close();
    console.log(path);
  }
} finally {
  await browser.close();
}
