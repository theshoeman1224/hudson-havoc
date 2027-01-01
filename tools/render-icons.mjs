/** Draws the app icons from public/icons/icon.svg. Usage: `node tools/render-icons.mjs` */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const ICONS = [
  ['public/icons/icon-192.png', 192],
  ['public/icons/icon-512.png', 512],
  // iOS ignores the sizes in the manifest and rounds the corners itself.
  ['public/icons/apple-touch-icon.png', 180],
];

const browser = await chromium.launch();
try {
  for (const [path, size] of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
    await page.screenshot({ path });
    await page.close();
    console.log(path);
  }
} finally {
  await browser.close();
}
