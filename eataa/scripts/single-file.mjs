// Builds the whole site into one HTML file that opens from a desktop or an email attachment.
// Usage: node scripts/single-file.mjs <output.html>
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { build } from 'vite';

const types = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.vcf': 'text/vcard', '.jpg': 'image/jpeg' };
const data = async (path) => `data:${types[extname(path)]};base64,${(await readFile(`public/${path}`)).toString('base64')}`;
const replaceAll = async (text, pattern, make) => {
  const found = [...new Set([...text.matchAll(pattern)].map((m) => m[0]))];
  for (const f of found) text = text.split(f).join(await make(f));
  return text;
};

const { output } = await build({ logLevel: 'warn', build: { write: false, rollupOptions: { output: { codeSplitting: false } } } });
const file = (test) => output.find((o) => test(o.fileName));
let html = file((n) => n.endsWith('.html')).source;
let css = file((n) => n.endsWith('.css')).source.toString();
const js = file((n) => n.endsWith('.js')).code;

css = await replaceAll(css, /url\([^)]*fonts\/[^)]*\)/g, async (m) => `url(${await data(m.match(/fonts\/[\w.-]+/)[0])})`);
html = html.replace(/<link rel="preload"[^>]*>\s*/, '').replace(/\s*srcset="[^"]*" sizes="[^"]*"/g, '');
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`);
html = html.replace(/<script type="module"[^>]*><\/script>/, '');
html = await replaceAll(html, /(?<=(?:src|href)=")\.\/(?:brand|team|stills)\/[^"]+|(?<=href=")\.\/eataa\.vcf/g, (m) => data(m.slice(2)));
html = html.replace('</body>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
await writeFile(process.argv[2], html);
console.log(process.argv[2], `${Math.round(html.length / 1024)} KB`);
