// Photographs the finished hero as the image shown when the site is shared. Needs `npm run dev` and Playwright.
// Usage: node scripts/share-image.mjs [http://127.0.0.1:5173]
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${base}/?3d=always`);
// Without the page around it, the picture has to name the company itself.
await page.evaluate(() => {
  document.querySelector('.hero-line').textContent = 'Accounting, administration, HR and marketing all sit on your business. Hand them to EATAA.';
  document.querySelector('.hero-copy .hero-where').textContent = 'Empower AccounTechs & Administration';
});
await page.addStyleTag({ content: `
  .bar, .hero-actions, .hero-foot *, .hero-line-light { display: none !important; }
  :root { --bar: 0px !important; }
  .hero-copy { top: 40px !important; }
  .hero-line { opacity: 1 !important; max-width: 25ch !important; font-size: 2.1rem !important; }
  .hero-copy .hero-where { display: block !important; margin-top: 14px; font-size: 1.35rem !important; font-weight: 640; }
  .hero-foot { min-height: 22px !important; }
` });
await page.evaluate(() => dispatchEvent(new Event('resize')));
await page.waitForTimeout(4000);
await page.evaluate(() => document.querySelectorAll('.slab').forEach((slab) => slab.click()));
await page.waitForTimeout(9000); // long enough for a machine without a graphics card
await page.screenshot({ path: 'public/brand/share.jpg', type: 'jpeg', quality: 86 });
await browser.close();
