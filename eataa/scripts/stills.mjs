// Renders the 3D scenes to public/stills for visitors without 3D. Needs `npm run dev` and Playwright.
// Usage: node scripts/stills.mjs [http://127.0.0.1:5173]
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:5173';
const shots = { scatter: 0, accounting: 2, administration: 3, 'human-resources': 4, marketing: 5, mark: 6 };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
await page.goto(`${base}/scripts/stills.html`);
await page.waitForFunction('window.ready');
await mkdir('public/stills', { recursive: true });
for (const [name, shot] of Object.entries(shots)) {
  const png = await page.evaluate((n) => window.still(n), shot);
  // the browser itself converts to WebP, which keeps the transparency
  const webp = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.78);
  }, png);
  await writeFile(`public/stills/${name}.webp`, Buffer.from(webp.split(',')[1], 'base64'));
}
await browser.close();
