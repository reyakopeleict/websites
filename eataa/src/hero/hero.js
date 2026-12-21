import { chosen, list, NAMES, ORDER } from '../enquiry.js';
import { HeroModel } from './model.js';
import { SvgView } from './view-svg.js';

const phone = matchMedia('(max-width: 899px)');
const low = matchMedia('(max-height: 500px)'); // a phone on its side, or a page zoomed far in
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
const count = ['None', 'One', 'Two', 'Three', 'Four'];
const upper = (text) => text[0].toUpperCase() + text.slice(1);

// Connects the hero's model to the page: buttons, dragging, scrolling, words and whichever view is drawing it.
export class Hero {
  constructor({ still, wake, waitFor3d }) {
    const $ = (s) => document.querySelector(s);
    this.section = $('.hero');
    this.pin = $('.hero-pin');
    this.copy = $('.hero-copy');
    this.canvasHost = $('.hero-canvas');
    this.dock = $('.hero-dock');
    this.tagline = $('.hero-tagline');
    this.foot = $('.hero-foot');
    this.status = $('.hero-status');
    this.resetButton = $('.hero-reset');
    this.writes = [...document.querySelectorAll('[data-write]')];
    this.thumb = $('.thumb');
    this.bar = $('.bar');
    this.announce = $('#announce');
    this.buttons = [...document.querySelectorAll('.slab')];
    this.wake = wake;
    this.still = still;
    for (const button of this.buttons) button.disabled = false; // without this script they would do nothing

    let seen = false;
    try {
      seen = sessionStorage.getItem('eataa-opened') === '1';
      sessionStorage.setItem('eataa-opened', '1');
    } catch { /* private mode: simply play the opening */ }
    this.model = new HeroModel({ still, skipIntro: seen || scrollY > 40 });
    this.svg = new SvgView($('.hero-svg'));
    this.gl = null;
    this.opensBy = waitFor3d ? performance.now() + 1800 : 0; // the slabs wait a moment for the 3D view
    this.pointer = { x: 0, y: 0 };
    this.eased = { x: 0, y: 0 };
    this.drawDock();
    this.layout();
    this.listen();
    // Services chosen or dropped further down the page move the pile up here too.
    chosen.subscribe((state, change) => {
      if (change.from !== 'hand') {
        this.model.slabs.forEach((s, i) => this.model.follow(i, !!state[s.id]));
        this.wake();
      }
      this.words();
    });
  }

  // The empty place where the slabs will land.
  drawDock() {
    const arm = (x, y, turn, fill) => `<rect fill="${fill}" x="${x - 1.342}" y="${y - 0.5}" width="2.684" height="1" rx=".433" transform="rotate(${turn} ${x} ${y})"/>`;
    const { slabs } = this.model;
    this.dock.setAttribute('viewBox', '-2.6 -2.6 5.2 5.2');
    this.dock.innerHTML = slabs.map((_, i) => {
      const d = HeroModel.dock(i);
      return arm(d.x, d.y, (d.angle * 180) / Math.PI, i < 2 ? '#c2cefa' : '#eed0f3');
    }).join('');
  }

  layout() {
    const width = this.pin.clientWidth;
    const height = this.pin.clientHeight;
    const edge = this.copy.offsetLeft;
    const copyEnd = this.copy.offsetTop + this.copy.offsetHeight;
    const upright = phone.matches && height > width; // two lines of letters; everything wider gets one
    const bottom = this.foot.offsetTop - (upright ? 4 : 8);
    const bar = this.bar.offsetTop + this.bar.offsetHeight;
    let top;
    let mark;
    if (upright) {
      const size = Math.min(26, Math.max(13, (height - 420) * 0.055));
      top = copyEnd + size * 4.25 + 26;
      mark = { size, x: edge + size * 2.1, y: copyEnd + 12 + size * 2.1 };
    } else {
      top = copyEnd + (low.matches ? 16 : 30);
      const size = Math.min((top - bar - (low.matches ? 14 : 30)) / 4.15, 62);
      mark = { size, x: width - edge - size * 2.1, y: (bar + top) / 2 };
    }
    this.model.layout({ width, height, left: edge, right: width - edge, top, bottom, phone: upright, mark, air: Math.min(20, top - copyEnd - 10) });
    this.pin.style.setProperty('--slab', `${this.model.slab}px`);
    this.pin.classList.toggle('is-tight', this.model.slab < 58);
    this.pin.classList.toggle('is-small', mark.size < 20); // docked arms too thin to aim at with a finger
    Object.assign(this.dock.style, { width: `${mark.size * 5.2}px`, height: `${mark.size * 5.2}px`, transform: `translate(${mark.x - mark.size * 2.6}px, ${mark.y - mark.size * 2.6}px)` });
    this.tagline.style.top = `${mark.y}px`;
    if (upright) Object.assign(this.tagline.style, { left: `${mark.x + mark.size * (width < 350 ? 2.5 : 3)}px`, right: 'auto', textAlign: 'left' });
    else Object.assign(this.tagline.style, { left: 'auto', right: `${width - mark.x + mark.size * 2.7}px`, textAlign: 'right' });
    const travel = this.section.offsetHeight - height;
    this.travel = travel > 40 ? travel : Infinity; // nothing to scroll through, nothing to lift
    this.fresh = true;
  }

  attach(gl) {
    this.gl = gl;
    this.fresh = true;
  }

  detach() {
    this.gl = null;
    document.documentElement.classList.remove('gl');
    this.fresh = true;
  }

  toggle(index, away) {
    this.model.toggle(index, away);
    const slab = this.model.slabs[index];
    chosen.set(slab.id, slab.hand, 'hand');
    this.words();
    this.announce.textContent = slab.hand ? this.handed() : `${upper(NAMES[slab.id])} put back.`;
    this.wake();
  }

  // "Accounting and marketing handed over. Two left." Scrolling may have lifted the rest already.
  handed() {
    const { slabs } = this.model;
    const byHand = slabs.filter((s) => s.hand).map((s) => NAMES[s.id]);
    const left = slabs.filter((s) => !s.hand && !s.scroll).length;
    if (byHand.length === 4) return 'All four handed over.';
    const rest = left === 4 - byHand.length ? ` ${count[left]} left${byHand.length === 1 ? ', if you need them' : ''}.` : '';
    return `${upper(list(byHand))} handed over.${rest}`;
  }

  words() {
    const { slabs } = this.model;
    const byHand = slabs.filter((s) => s.hand);
    const n = byHand.length;
    let text;
    if (n === 4) text = 'All four handed over.';
    else if (n && (phone.matches || this.still)) text = `${n === 1 && !phone.matches ? upper(NAMES[byHand[0].id]) : count[n]} added to your enquiry.`;
    else if (n) text = this.handed();
    else if (this.model.away === 4) text = 'All four are ours to carry.';
    else if (this.model.away) text = 'These are the four things we do.';
    else if (this.still) text = 'Choose what you want to hand over. We will add it to your enquiry.';
    else text = `${mouse.matches ? 'Click or drag' : 'Tap'} what you want to hand over.`;
    if (this.status.textContent !== text) this.status.textContent = text;
    this.resetButton.hidden = !n;
    for (const link of this.writes) {
      const short = link.closest('.thumb') ? { administration: 'admin', 'human-resources': 'HR' } : {};
      const about = n === 1 ? short[byHand[0].id] || NAMES[byHand[0].id] : n === 4 ? 'all four' : 'these';
      link.textContent = n ? `Write to us about ${about}` : 'Write to us';
    }
    this.thumb.classList.toggle('has-choice', n > 0);
    this.buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(slabs[i].hand)));
  }

  listen() {
    this.buttons.forEach((button, i) => {
      let start = null;
      let dragged = false;
      button.addEventListener('pointerdown', (e) => {
        if (e.button || start) return; // one finger at a time
        dragged = false;
        const s = this.model.slabs[i];
        if (this.still || s.hand || s.scroll) return; // nothing to drag: an ordinary button
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
        button.setPointerCapture(e.pointerId); // so that letting go outside the slab is noticed too
      });
      button.addEventListener('pointermove', (e) => {
        if (!start || start.id !== e.pointerId) return;
        const s = this.model.slabs[i];
        if (!dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7 && !s.hand && !s.scroll) {
          dragged = true;
          this.model.grab(i, start.x, start.y);
        }
        if (dragged) {
          this.model.pullTo(i, e.clientX, e.clientY);
          this.wake();
        }
      });
      const end = (e) => {
        if (!start || start.id !== e.pointerId) return;
        if (dragged) {
          const s = this.model.slabs[i];
          if (e.type !== 'pointerup') s.drag && Object.assign(s.drag, { dx: 0, dy: 0 });
          if (this.model.release(i)) {
            chosen.set(s.id, true, 'hand');
            this.announce.textContent = this.handed();
          }
          this.words();
          this.wake();
        }
        start = null;
      };
      button.addEventListener('pointerup', end);
      button.addEventListener('pointercancel', end);
      button.addEventListener('lostpointercapture', end);
      button.addEventListener('click', () => {
        if (dragged) {
          dragged = false;
          return;
        }
        const s = this.model.slabs[i];
        // a slab that scrolling lifted can still be claimed by hand
        this.toggle(i, !s.hand);
      });
    });
    this.resetButton.addEventListener('click', () => {
      this.model.reset();
      for (const id of ORDER) chosen.set(id, false, 'hand');
      this.words();
      this.announce.textContent = 'All put back.';
      this.buttons[0].focus({ preventScroll: true });
      this.wake();
    });
    if (mouse.matches && !this.still) {
      this.pin.addEventListener('pointermove', (e) => {
        this.pointer = { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 };
        this.wake();
      });
    }
  }

  scroll() {
    if (this.still) return;
    const before = this.model.away;
    this.model.scrollTo(Math.min(1, Math.max(0, scrollY / this.travel)));
    if (before !== this.model.away) this.words();
  }

  get visible() {
    return scrollY < this.section.offsetHeight;
  }

  frame(dt, graphics) {
    if (!this.visible) return false;
    const { model, eased, pointer } = this;
    if (this.gl) graphics.watch(dt); // may give up on 3D, so `gl` is read again below
    const changed = model.moving; // read before the step, which may settle everything at once
    model.step(!this.gl && performance.now() < this.opensBy ? 0 : dt);
    const k = 1 - Math.exp(-dt * 5);
    eased.x += (pointer.x - eased.x) * k;
    eased.y += (pointer.y - eased.y) * k;
    const looking = this.gl && Math.hypot(pointer.x - eased.x, pointer.y - eased.y) > 0.003;
    if (this.gl && graphics.mount(this.canvasHost)) this.fresh = true;
    if (changed || model.moving || looking || this.fresh) {
      if (this.gl) {
        this.gl.pointer.set(eased.x, eased.y);
        this.gl.draw(model);
        document.documentElement.classList.add('gl');
      } else this.svg.draw(model);
      this.place();
      this.fresh = false;
    }
    return model.moving || looking || model.waiting;
  }

  // Lays the real buttons over the drawn slabs.
  place() {
    const { slabs } = this.model;
    const above = slabs.filter((s) => s.drag || s.back || (s.t > 0.02 && s.t < 0.9)); // held, or on the move
    slabs.forEach((s, i) => {
      const button = this.buttons[i];
      button.style.width = `${s.w}px`;
      button.style.height = `${s.h}px`;
      button.style.transform = `translate(${s.x - s.w / 2}px, ${s.y - s.h / 2}px) rotate(${s.angle}rad)`;
      button.classList.toggle('is-away', s.t > 0.04);
      // the names are words on top of the drawing, so a slab that passes over another has to hide its name
      button.classList.toggle('is-covered', s.t < 0.04 && above.some((o) => o !== s && Math.abs(o.y - s.y) < (o.h + s.h) * 0.4));
    });
    this.pin.classList.toggle('is-light', this.model.complete);
  }
}
