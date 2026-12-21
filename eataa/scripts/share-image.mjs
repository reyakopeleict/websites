// Photographs the finished hero as the image shown when the site is shared. Needs `npm run dev` and Playwright.
// Usage: node scripts/share-image.mjs [http://127.0.0.1:5173]
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${base}/?3d=always`);
await page.addStyleTag({ content: '.bar, .hero-actions, .hero-foot * { display: none !important } .hero-foot { min-height: 22px !important } .hero-copy { top: 48px !important; padding-bottom: 76px } :root { --bar: 0px !important }' });
await page.evaluate(() => dispatchEvent(new Event('resize')));
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelectorAll('.slab').forEach((slab) => slab.click()));
await page.waitForTimeout(5000);
await page.screenshot({ path: 'public/brand/share.jpg', type: 'jpeg', quality: 86 });
await browser.close();
