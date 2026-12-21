import { composer, copyText } from './contact/composer.js';
import { Hero } from './hero/hero.js';
import { lean } from './lean.js';
import { Services } from './services.js';
import { standAll } from './type/stand.js';

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const forced = new URLSearchParams(location.search).get('3d') === 'always'; // for reviewing on machines without a graphics card
if (still) root.classList.add('still');

function canDraw3d() {
  if (forced) return true;
  if (still || navigator.connection?.saveData || (navigator.deviceMemory && navigator.deviceMemory < 2)) return false;
  const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!probe;
}

let graphics = null;
let frame = 0;
let last = 0;

function tick(now) {
  frame = 0;
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  let busy = hero.frame(dt, graphics);
  if (graphics && !hero.visible) busy = services.frame(dt, graphics) || busy;
  if (busy) frame = requestAnimationFrame(tick);
}

// Frames are only drawn while something on screen is changing.
function wake() {
  if (frame) return;
  last = performance.now() - 16;
  frame = requestAnimationFrame(tick);
}

const with3d = canDraw3d();
standAll(still);
const hero = new Hero({ still, wake, waitFor3d: with3d });
const services = new Services({ pinnable: with3d, wake });
lean();
composer();

// The still pictures of the scenes are only downloaded by visitors who will see them.
const pictures = [...document.querySelectorAll('.service-slot img, .foot-slot img')];
if (with3d) for (const picture of pictures) {
  picture.dataset.src = picture.getAttribute('src');
  picture.removeAttribute('src');
}

function without3d() {
  graphics = null;
  for (const picture of pictures) if (picture.dataset.src) picture.src = picture.dataset.src;
  hero.detach();
  document.querySelectorAll('.has-canvas').forEach((host) => host.classList.remove('has-canvas'));
  services.pinnable = false;
  services.layout();
  wake();
}

if (with3d) {
  import('./gfx.js')
    .then(({ Graphics }) => {
      graphics = new Graphics({ high: !matchMedia('(max-width: 899px)').matches && (navigator.hardwareConcurrency || 8) > 4 });
      graphics.canvas.addEventListener('webglcontextlost', without3d);
      if (!forced) graphics.onslow = () => hero.visible && without3d();
      hero.attach(graphics.hero);
      wake();
    })
    .catch(without3d);
}

addEventListener('scroll', () => {
  hero.scroll();
  services.scroll();
  if (graphics) graphics.stage.stir();
  wake();
}, { passive: true });

if (matchMedia('(hover: hover)').matches) {
  addEventListener('pointermove', (e) => {
    if (!graphics || hero.visible || !graphics.host) return;
    const box = graphics.host.getBoundingClientRect();
    if (e.clientY < box.top || e.clientY > box.bottom) return;
    graphics.stage.setPointer(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    wake();
  }, { passive: true });
}

// Phone browsers resize the window whenever their address bar slides away. Only a real change counts.
let size = [innerWidth, innerHeight];
function relayout() {
  hero.layout();
  services.layout();
  hero.scroll();
  services.scroll();
  wake();
}
addEventListener('resize', () => {
  const small = innerWidth === size[0] && Math.abs(innerHeight - size[1]) < 140 && matchMedia('(pointer: coarse)').matches;
  if (small) return;
  size = [innerWidth, innerHeight];
  relayout();
});
document.fonts?.ready.then(relayout);
addEventListener('load', () => {
  relayout();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});

// Links within the page go straight there instead of dragging the visitor through everything between.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const target = document.querySelector(link.hash);
  if (!target) return;
  e.preventDefault();
  setMenu(false);
  const go = () => {
    target.scrollIntoView({ behavior: 'instant' });
    if (!target.matches('input, button, a')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  };
  history.pushState(null, '', link.hash);
  if (still || !document.startViewTransition) go();
  else document.startViewTransition(go);
});

// Phone menu
const menuButton = document.querySelector('.bar-menu');
const menu = document.querySelector('.bar-nav');
function setMenu(open) {
  menu.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.textContent = open ? 'Close' : 'Menu';
}
menuButton.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
menu.addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.classList.contains('is-open')) {
    setMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('pointerdown', (e) => !e.target.closest('.bar') && setMenu(false));

// The bar takes on colour whenever the page behind it is white.
const bar = document.querySelector('.bar');
const whites = [...document.querySelectorAll('.about, .services-intro, .lean, .foot')];
const behind = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.white = entry.isIntersecting;
  bar.classList.toggle('on-white', whites.some((section) => section.white));
}, { rootMargin: '-46px 0px -100% 0px' });
whites.forEach((section) => behind.observe(section));

// Copy buttons
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const ok = await copyText(button.dataset.copy);
    document.querySelector('.contact-copied').textContent = ok ? button.dataset.copied : `We could not copy it for you. Our email address is ${button.dataset.copy}.`;
  });
}

hero.scroll();
services.scroll();
wake();
