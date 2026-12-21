import { chosen, NAMES } from './enquiry.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const WIPE = 0.8; // share of a screen it takes for one colour to push out the last
const SETTLE = 0.62; // share of a screen each service then rests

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
    this.grounds = [...document.querySelectorAll('.ground')];
    this.articles = [...document.querySelectorAll('.service')];
    this.pins = this.articles.map((a) => a.querySelector('.service-pin'));
    this.slots = [...document.querySelectorAll('.services .service-slot')];
    this.footer = document.querySelector('.foot-slot');
    this.pinnable = pinnable;
    this.wake = wake;
    this.wipes = [-1, -1, -1, -1];
    this.layout();
    this.addButtons();

    // Tabbing into a service that is still covered brings that service up.
    this.articles.forEach((article, i) => {
      article.addEventListener('focusin', () => {
        if (!this.pinned) return;
        const at = this.tops[i];
        const settled = scrollY > at + WIPE * this.vh * 0.92 && scrollY < at + (WIPE + SETTLE) * this.vh * 1.02;
        if (!settled) scrollTo({ top: at + (WIPE + SETTLE * 0.5) * this.vh, behavior: 'instant' });
      });
    });
  }

  layout() {
    const root = document.documentElement;
    this.vh = innerHeight;
    this.vw = root.clientWidth;
    root.classList.add('pinned');
    root.style.setProperty('--wipe', WIPE);
    root.style.setProperty('--settle', SETTLE);
    const fits = this.pins.every((pin) => pin.scrollHeight <= this.vh + 1);
    this.pinned = this.pinnable && this.vw >= 900 && fits;
    root.classList.toggle('pinned', this.pinned);
    if (!this.pinned) this.pins.forEach((pin) => { pin.style.clipPath = ''; });
    const base = this.section.offsetTop;
    this.start = base;
    this.end = base + this.section.offsetHeight;
    this.tops = this.articles.map((a) => base + a.offsetTop);
    this.wipes = [-1, -1, -1, -1];
    this.boxes = null;
  }

  // Where each shot sits on a pinned screen.
  regions() {
    const w = this.vw;
    const h = this.vh;
    const right = { x: w * 0.45, y: h * 0.12, w: w * 0.55, h: h * 0.82 };
    const people = this.pins[2].querySelector('.service-text');
    const below = people.offsetTop + people.offsetHeight;
    return [
      { x: 0, y: 0, w, h },
      right,
      right,
      { x: -w * 0.13, y: h * 0.08, w: w * 0.62, h: h * 0.92 },
      { x: 0, y: below + h * 0.075, w, h: h * 1.02 - below },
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
    if (!this.pinned || !this.visible) return;
    this.passed = this.tops.map((top) => clamp((scrollY - top) / (WIPE * this.vh)));
    this.passed.forEach((t, i) => this.wipe(i, t));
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
        const [a, b, c, d] = this.passed || [0, 0, 0, 0];
        const level = clamp((scrollY - this.tops[0] - WIPE * this.vh * 0.85) / (SETTLE * this.vh * 0.55));
        stage.targetP = a + level + b + c + d;
        if (graphics.host !== host) stage.p = stage.targetP;
      } else host = this.slot(stage, graphics);
    } else if (this.footer.getBoundingClientRect().top < innerHeight) {
      host = this.footer;
      this.whole(stage, host);
      const box = host.getBoundingClientRect();
      stage.targetP = box.top + box.height * 0.45 < innerHeight ? 6 : 5.35;
      if (graphics.host !== host) stage.p = 5.35;
    }
    if (!host) return false;
    const moved = graphics.mount(host);
    if (moved) stage.stir();
    const busy = stage.frame(dt);
    graphics.watch(dt);
    return busy || moved;
  }

  whole(stage, host) {
    stage.region = framed(host.clientWidth, host.clientHeight);
  }

  // Without pinning: the scene lives in whichever slot shows most.
  slot(stage, graphics) {
    const seen = this.slots.map((slot) => {
      const r = slot.getBoundingClientRect();
      return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / Math.min(r.height, innerHeight);
    });
    const best = seen.indexOf(Math.max(...seen));
    if (seen[best] < 0.02) return null;
    const host = this.slots[best];
    const shot = [0, 2, 3, 4, 5][best];
    this.whole(stage, host);
    if (graphics.host !== host) stage.p = stage.targetP = best === 1 ? 1 : Math.max(0, shot - 0.5);
    if (seen[best] > 0.5) stage.targetP = shot;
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
        button.setAttribute('aria-pressed', String(on));
        button.textContent = on ? `${title(NAMES[id])} added. Remove it` : `Add ${NAMES[id]} to my enquiry`;
      }
    });
  }
}
