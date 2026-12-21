import { composer, confirm, copyText } from './contact/composer.js';
import { Hero } from './hero/hero.js';
import { lean } from './lean.js';
import { Services } from './services.js';
import { standAll } from './type/stand.js';

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const asked = new URLSearchParams(location.search).get('3d'); // `?3d=always` and `?3d=never` are for reviewing
const forced = asked === 'always';
if (still) root.classList.add('still');

function canDraw3d() {
  if (forced) return true;
  if (asked === 'never' || still || navigator.connection?.saveData || (navigator.deviceMemory && navigator.deviceMemory < 2)) return false;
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
  if (busy && !frame) frame = requestAnimationFrame(tick); // giving up on 3D may have asked for one already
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
if (with3d) for (const picture of pictures) for (const name of ['srcset', 'src']) {
  if (!picture.hasAttribute(name)) continue; // the one-file version has no srcset
  picture.dataset[name] = picture.getAttribute(name);
  picture.removeAttribute(name);
}

let flat = !with3d;
function without3d() {
  if (flat) return;
  flat = true;
  graphics?.dispose(); // a lost canvas would sit on top of the pictures as a white box
  graphics = null;
  for (const picture of pictures) for (const name of ['srcset', 'src']) if (picture.dataset[name]) picture.setAttribute(name, picture.dataset[name]);
  hero.detach();
  document.querySelectorAll('.has-canvas').forEach((host) => host.classList.remove('has-canvas'));

  const was = whereabouts();
  services.pinnable = false;
  services.layout();
  goBack(was);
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

// The services take a different amount of room when the screen is turned, resized or loses its 3D. These two keep
// the reader where they were. The place is noted while scrolling: by the time a resize is reported it is too late.
const blocks = [...document.querySelectorAll('.hero, .about, .services-intro, .lean, .team, .offices, .contact, .foot')];
let place = null;
let field = null; // the box being typed in, while it is on screen

function whereabouts() {
  const active = document.activeElement;
  const box = active?.matches('input, textarea') && active.getBoundingClientRect();
  field = box && box.bottom > 0 && box.top < innerHeight ? active : null;
  if (scrollY < 10) return null;
  const { current: service, pinned } = services;
  if (service >= 0 && pinned) return { service, pinned, share: (scrollY - services.tops[service]) / innerHeight };
  const block = service >= 0 ? services.articles[service] : blocks.find((b) => b.getBoundingClientRect().bottom > innerHeight / 2);
  const { top, height } = block.getBoundingClientRect();
  return { service, pinned, block, share: (innerHeight / 2 - top) / height };
}

function goBack(was) {
  if (!was) return;
  let top;
  if (was.service >= 0 && was.pinned !== services.pinned) {
    const article = services.articles[was.service];
    top = services.pinned ? services.settled(was.service) : scrollY + article.getBoundingClientRect().top;
  } else if (was.block) {
    const box = was.block.getBoundingClientRect();
    top = scrollY + box.top + was.share * box.height - innerHeight / 2;
  } else top = services.tops[was.service] + was.share * innerHeight;
  const writing = field;
  if (Math.abs(top - scrollY) > 2) scrollTo({ top, behavior: 'instant' });
  const box = writing?.getBoundingClientRect();
  if (box && (box.top < 80 || box.bottom > innerHeight - 80)) writing.scrollIntoView({ block: 'center', behavior: 'instant' });
}

addEventListener('focusin', () => { place = whereabouts(); });
addEventListener('scroll', () => {
  place = whereabouts();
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
  const was = place;
  hero.layout();
  services.layout();
  goBack(was);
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

// Larger text, wider spacing or a longer button can change how much room the words need.
const heights = new Map();
const words = new ResizeObserver((entries) => {
  let changed = false;
  for (const { target } of entries) {
    const height = target.offsetHeight;
    if (heights.has(target) && Math.abs(heights.get(target) - height) > 1) changed = true;
    heights.set(target, height);
  }
  if (changed) requestAnimationFrame(relayout);
});
document.querySelectorAll('.hero-copy, .service-text').forEach((block) => words.observe(block));

// Goes to a part of the page. A pinned service is only in full view some way into its own stretch.
function goTo(target) {
  const service = services.articles.indexOf(target);
  if (service >= 0 && services.pinned) scrollTo({ top: services.settled(service), behavior: 'instant' });
  else target.scrollIntoView({ behavior: 'instant' });
}

// An address with a # opens at that place, unless the visitor has already moved on by the time everything is in.
let moved = false;
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, () => { moved = true; }, { passive: true, once: true });
addEventListener('load', () => {
  relayout();
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  const restored = performance.getEntriesByType('navigation')[0]?.type !== 'navigate';
  if (target && !moved && !restored) goTo(target);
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
    goTo(target);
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
  bar.classList.toggle('is-open', open);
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

// While the menu is open the bar's veil takes every tap outside it, so that none reaches the page underneath.
const bar = document.querySelector('.bar');
bar.addEventListener('click', (e) => e.target === bar && setMenu(false));
bar.addEventListener('focusout', (e) => { if (e.relatedTarget && !bar.contains(e.relatedTarget)) setMenu(false); });

// The bars at the top and bottom take on colour whenever the page behind them is white.
const whites = [...document.querySelectorAll('.about, .services-white, .lean, .foot, .letter')];
for (const [element, rootMargin] of [[bar, '-46px 0px -100% 0px'], [document.querySelector('.thumb'), '-85% 0px -74px 0px']]) {
  const white = new Set();
  const behind = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) white[isIntersecting ? 'add' : 'delete'](target);
    element.classList.toggle('on-white', white.size > 0);
  }, { rootMargin });
  whites.forEach((section) => behind.observe(section));
}

// Copying the address and saving the contact card
const told = document.querySelector('.contact-copied');
const tell = (text) => {
  told.textContent = text;
  told.scrollIntoView({ block: 'nearest', behavior: 'instant' });
};
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const ok = await copyText(button.dataset.copy);
    if (ok) confirm(button, 'Email address copied');
    tell(ok ? button.dataset.copied : `We could not copy it for you. Our email address is ${button.dataset.copy}.`);
  });
}
document.querySelector('[data-card]').addEventListener('click', () => {
  tell('Look for the file eataa.vcf in your downloads and open it to add us to your contacts.');
});

hero.scroll();
services.scroll();
wake();
window.eataaReady = true;
