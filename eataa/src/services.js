import { chosen, NAMES } from './enquiry.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const WIPE = 0.5; // share of a screen it takes for one colour to push out the last
const SETTLE = 0.9; // share of a screen each service then rests

// Where the scene is when it has gathered for the opening words and for each service. Accounting has two shapes.
const GATHERED = [[0, 0], [1, 2], [3, 3], [4, 4], [5, 5]];

// Ways to fit a service on one screen, roomiest first. `tall` scales the height of the headings;
// `rows` puts the words in a band across the top with the scene below.
const FITS = [
  { tall: 1 },
  { tall: 0.84, tight: true },
  { tall: 0.7, tight: true },
  { tall: 0.8, tight: true, rows: true },
  { tall: 0.62, tight: true, rows: true },
];

// The whole of every shot, centred in a slot. The loose pieces of the opening shot run off all four edges instead.
export const framed = (w, h) => (n) => {
  if (n === 0) {
    const wide = Math.max(w, h * 1.5);
    return { x: (w - wide) / 2, y: 0, w: wide, h };
  }
  const inset = { 4: 0.05, 5: 0.12 }[n] ?? 0.04;
  return { x: w * inset, y: h * inset, w: w * (1 - inset * 2), h: h * (1 - inset * 2) };
};

/*
 * The four services share one 3D scene of 192 chevrons that re-form for each of them.
 * Large screens pin the scene and wipe from colour to colour along the logo's 45 degree edge.
 * Everywhere else the services simply follow each other, and the scene moves from slot to slot.
 */
export class Services {
  constructor({ pinnable, wake }) {
    this.section = document.querySelector('.services');
    this.host = document.querySelector('.services-canvas');
    this.about = document.querySelector('.about');
    this.white = document.querySelector('.services-white');
    this.intro = document.querySelector('.services-intro-text');
    this.shown = [1, 0, 0, 0, 0]; // how much of the opening words and of each service the scroll position shows
    this.ready = [1, 1, 1, 1, 1]; // and how much of that the scene allows, once there is one
    this.grounds = [...document.querySelectorAll('.ground')];
    this.articles = [...document.querySelectorAll('.service')];
    this.pins = this.articles.map((a) => a.querySelector('.service-pin'));
    this.texts = this.articles.map((a) => a.querySelector('.service-text'));
    this.stands = this.articles.map((a) => a.querySelector('.stand').stand);
    this.slots = [...document.querySelectorAll('.services .service-slot')];
    this.footer = document.querySelector('.foot-slot');
    this.pinnable = pinnable;
    this.wake = wake;
    this.layout();
    this.addButtons();

    // Tabbing into a service that is still covered brings that service up.
    this.articles.forEach((article, i) => {
      article.addEventListener('focusin', (event) => {
        if (!this.pinned || !event.target.matches(':focus-visible')) return;
        const at = this.tops[i];
        if (scrollY < at + WIPE * this.vh * 0.92 || scrollY > at + (WIPE + SETTLE) * this.vh * 1.02) scrollTo({ top: this.settled(i), behavior: 'instant' });
      });
    });
  }

  // The scroll position at which a service has the screen to itself.
  settled(i) {
    return this.tops[i] + (WIPE + SETTLE / 2) * this.vh;
  }

  // Index of the service on screen, or -1.
  get current() {
    if (!this.visible) return -1;
    if (this.pinned && scrollY > this.end - this.vh / 2) return -1; // the next section has most of the screen
    if (this.pinned) return this.tops.filter((top) => scrollY - top > WIPE * this.vh * 0.5).length - 1;
    return this.articles.findIndex((a) => {
      const box = a.getBoundingClientRect();
      return box.top < innerHeight / 2 && box.bottom > innerHeight / 2;
    });
  }

  arrange({ tall, tight = false, rows = false }) {
    const { classList } = document.documentElement;
    classList.toggle('tight', tight);
    classList.toggle('rows', rows);
    this.rows = rows;
    this.stands.forEach((stand) => stand.scale(tall));
    return this.pins.every((pin, i) => {
      const text = this.texts[i];
      const band = rows || i === 2; // here the scene needs the lower part of the screen
      return pin.scrollHeight <= this.vh + 1 && (!band || text.offsetTop + text.offsetHeight < this.vh * 0.7);
    });
  }

  layout() {
    const root = document.documentElement;
    this.vh = innerHeight;
    this.vw = root.clientWidth;
    root.style.setProperty('--wipe', WIPE);
    root.style.setProperty('--settle', SETTLE);
    root.classList.add('pinned');
    this.pinned = this.pinnable && this.vw >= 900 && FITS.some((fit) => this.arrange(fit));
    if (!this.pinned) {
      root.classList.remove('pinned');
      this.arrange({ tall: 1 });
      this.pins.forEach((pin) => Object.assign(pin.style, { clipPath: '', translate: '' }));
      [this.intro, ...this.texts].forEach((text) => Object.assign(text.style, { opacity: '', translate: '' }));
    }
    const base = this.section.offsetTop;
    this.start = base;
    this.end = base + this.section.offsetHeight;
    this.tops = this.articles.map((a) => base + a.offsetTop);
    // how far down the page behind the bars is still white
    this.white.style.height = `${this.tops[0] - base + (this.pinned ? this.vh * 0.25 : Math.min(this.vw / 2, 200))}px`;
    this.wipes = [-1, -1, -1, -1];
    this.shifts = [];
    this.boxes = null;
    for (const slot of this.slots) slot.querySelector('.frozen')?.remove();
  }

  // Where each shot sits on a pinned screen.
  regions() {
    const { vw: w, vh: h } = this;
    const below = this.texts.map((text) => text.offsetTop + text.offsetHeight);
    const people = { x: 0, y: below[2] + h * 0.075, w, h: h * 1.02 - below[2] };
    if (this.rows) {
      // Each scene rises out of the bottom edge. `unit` is one world unit in pixels, `up` how far the
      // subject reaches above its middle, and the first two numbers are the shot's own `fit`.
      const rise = (i, across, down, unit, up) => ({
        x: (w - across * unit) / 2,
        y: below[i] + (h - below[i]) * 0.1 + (up - down / 2) * unit,
        w: across * unit,
        h: down * unit,
      });
      const tower = Math.min(w / 19, (h - below[0]) * 0.3);
      return [
        { x: 0, y: 0, w, h },
        rise(0, 13.2, 9.4, tower, 4.9),
        rise(0, 13.2, 9.4, tower, 3.4),
        rise(1, 14.6, 10.6, w / 9.4, 3.9),
        people,
        rise(3, 15.4, 11, w / 15.4, 5.8),
      ];
    }
    const right = { x: w * 0.45, y: h * 0.12, w: w * 0.55, h: h * 0.82 };
    return [
      { x: 0, y: 0, w, h },
      right,
      right,
      { x: -w * 0.13, y: h * 0.08, w: w * 0.62, h: h * 0.92 },
      people,
      { x: w * 0.53, y: h * 0.07, w: w * 0.6, h: h * 1.04 },
    ];
  }

  get visible() {
    return scrollY + innerHeight > this.start - 60 && scrollY < this.end;
  }

  // Slides a colour in behind a chevron-shaped edge. Navy arms point right, orchid arms point left.
  wipe(i, t) {
    if (this.wipes[i] === t) return;
    this.wipes[i] = t;
    const { vw: w, vh: h } = this;
    const half = h / 2;
    const at = t * (w + half);
    const previous = this.pins[i - 1];
    let shown;
    let rest;
    if (i < 2) {
      shown = `0 0, ${at - half}px 0, ${at}px ${half}px, ${at - half}px ${h}px, 0 ${h}px`;
      rest = `${at - half}px 0, ${w}px 0, ${w}px ${h}px, ${at - half}px ${h}px, ${at}px ${half}px`;
    } else {
      shown = `${w - at + half}px 0, ${w}px 0, ${w}px ${h}px, ${w - at + half}px ${h}px, ${w - at}px ${half}px`;
      rest = `0 0, ${w - at + half}px 0, ${w - at}px ${half}px, ${w - at + half}px ${h}px, 0 ${h}px`;
    }
    const mine = t >= 1 ? 'none' : t <= 0 ? 'inset(100%)' : `polygon(${shown})`;
    this.grounds[i].style.clipPath = mine;
    this.pins[i].style.clipPath = mine;
    if (previous && t > 0) previous.style.clipPath = t >= 1 ? 'inset(100%)' : `polygon(${rest})`;
    else if (previous && this.wipes[i - 1] >= 1) previous.style.clipPath = 'none';
  }

  // Keeps the wipes in step with the page, whether or not there is any 3D.
  scroll() {
    if (!this.pinned) return;
    // Covered services wait where a jump to their words (find in page, a screen reader) will uncover them.
    this.tops.forEach((top, i) => {
      const passed = i < 3 && scrollY - top >= (WIPE * 2 + SETTLE) * this.vh;
      const shift = scrollY <= top ? '0 85vh' : passed ? '0 -85vh' : '';
      if (this.shifts[i] !== shift) this.pins[i].style.translate = this.shifts[i] = shift;
    });
    this.intro.style.translate = scrollY - this.tops[0] >= WIPE * this.vh ? '0 -85vh' : '';
    if (!this.visible) return;
    const arriving = clamp((this.start - scrollY) / this.vh);
    this.host.classList.toggle('is-arriving', arriving > 0);
    this.host.style.setProperty('--arriving', arriving.toFixed(3));
    // On tall screens this part is already in view while the hero still has the canvas, so the scene fades in.
    this.host.style.opacity = clamp((scrollY - this.about.offsetTop) / (this.vh * 0.2));
    this.passed = this.tops.map((top) => clamp((scrollY - top) / (WIPE * this.vh)));
    this.passed.forEach((t, i) => this.wipe(i, t));
    // The words leave before the edge reaches them and arrive once the scene has gathered.
    this.shown = this.shown.map((_, i) => {
      const arrived = i ? clamp((this.passed[i - 1] - 0.68) / 0.2) : 1;
      const left = i < 4 ? clamp(this.passed[i] / 0.18) : 0;
      return arrived * (1 - left);
    });
    this.showWords();
  }

  showWords() {
    [this.intro, ...this.texts].forEach((text, i) => { text.style.opacity = this.shown[i] * this.ready[i]; });
  }

  frame(dt, graphics) {
    const { stage } = graphics;
    let host = null;
    stage.full = !this.pinned;
    if (this.visible) {
      if (this.pinned) {
        host = this.host;
        this.boxes ||= this.regions();
        stage.region = (n) => this.boxes[Math.min(n, 5)];
        stage.calm = this.rows;
        const [a, b, c, d] = this.passed || [0, 0, 0, 0];
        const level = clamp((scrollY - this.tops[0] - WIPE * this.vh * 0.9) / (SETTLE * this.vh * 0.4));
        stage.targetP = a + level + b + c + d;
        if (graphics.host !== host) stage.p = stage.targetP;
      } else host = this.slot(stage, graphics);
    } else {
      const box = this.footer.getBoundingClientRect();
      if (box.top < innerHeight) {
        host = this.footer;
        stage.region = framed(host.clientWidth, host.clientHeight);
        // the pieces come together as the footer comes up, then close into the solid logo
        stage.targetP = 5.1 + 1.9 * clamp((innerHeight - box.top) / (box.height * 0.96));
        if (graphics.host !== host) stage.p = stage.targetP;
      }
    }
    if (!host) return false;
    graphics.watch(dt);
    const moved = graphics.mount(host);
    if (moved) stage.stir();
    const busy = stage.frame(dt);
    if (host === this.host) {
      // The scene runs a little behind a fast scroll, and the words wait until nothing flies across them.
      this.ready = GATHERED.map(([from, to]) => 1 - clamp((Math.max(from - stage.p, stage.p - to) - 0.12) / 0.2));
      this.showWords();
    }
    return busy || moved;
  }

  // Without pinning: the live scene is in whichever slot shows most, and the others hold a picture of it.
  slot(stage, graphics) {
    const seen = this.slots.map((slot) => {
      const r = slot.getBoundingClientRect();
      return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / Math.min(r.height, innerHeight);
    });
    const live = this.slots.indexOf(graphics.host);
    let best = seen.indexOf(Math.max(...seen));
    if (live >= 0 && seen[live] > seen[best] - 0.12) best = live; // no flickering between two equal slots
    if (seen[best] < 0.02) return null;
    const host = this.slots[best];
    const arrival = [0, 1, 2.5, 3.5, 4.5];
    const leave = (slot, p) => graphics.leave(slot, p, framed(slot.clientWidth, slot.clientHeight));
    if (graphics.host !== host) {
      if (live >= 0) leave(this.slots[live], stage.p);
      stage.p = stage.targetP = host.p ?? arrival[best];
    }
    this.slots.forEach((slot, i) => {
      if (slot !== host && seen[i] > 0 && !slot.querySelector('.frozen')) leave(slot, slot.p ?? arrival[i]);
    });
    stage.region = framed(host.clientWidth, host.clientHeight);
    if (seen[best] > 0.5) stage.targetP = [0, 2, 3, 4, 5][best];
    return host;
  }

  addButtons() {
    const announce = document.querySelector('#announce');
    const buttons = [...document.querySelectorAll('.add')];
    const title = (name) => name[0].toUpperCase() + name.slice(1);
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const id = button.dataset.add;
        const on = !chosen.has(id);
        chosen.set(id, on, 'page');
        announce.textContent = `${title(NAMES[id])} ${on ? 'added to' : 'removed from'} your enquiry.`;
      });
    }
    chosen.subscribe((state) => {
      for (const button of buttons) {
        const id = button.dataset.add;
        const on = !!state[id];
        button.classList.toggle('is-on', on);
        button.textContent = on ? `${title(NAMES[id])} added. Remove it` : `Add ${NAMES[id]} to my enquiry`;
      }
    });
  }
}
