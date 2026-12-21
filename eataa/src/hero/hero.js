import { chosen, list, NAMES } from '../enquiry.js';
import { HeroModel } from './model.js';
import { SvgView } from './view-svg.js';

const phone = matchMedia('(max-width: 899px)');
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
const count = ['none', 'One', 'Two', 'Three', 'Four'];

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
    this.write = $('.hero-actions [data-write]');
    this.buttons = [...document.querySelectorAll('.slab')];
    this.wake = wake;
    this.still = still;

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
    this.words();
    this.listen();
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
    const bottom = this.foot.offsetTop - (phone.matches ? 4 : 8);
    const bar = phone.matches ? 64 : 78;
    let top;
    let mark;
    if (phone.matches) {
      const size = Math.min(26, Math.max(13, (height - 420) * 0.055));
      top = copyEnd + size * 4.25 + 26;
      mark = { size, x: edge + size * 2.1, y: copyEnd + 12 + size * 2.1 };
    } else {
      top = copyEnd + 26;
      const size = Math.min((top - bar - 30) / 4.15, 62);
      mark = { size, x: width - edge - size * 2.1, y: (bar + top) / 2 };
    }
    this.model.layout({ width, height, left: edge, right: width - edge, top, bottom, phone: phone.matches, mark });
    this.pin.style.setProperty('--slab', `${this.model.slab}px`);
    this.pin.classList.toggle('is-tight', this.model.slab < 58);
    Object.assign(this.dock.style, { width: `${mark.size * 5.2}px`, height: `${mark.size * 5.2}px`, transform: `translate(${mark.x - mark.size * 2.6}px, ${mark.y - mark.size * 2.6}px)` });
    this.tagline.style.top = `${mark.y}px`;
    if (phone.matches) Object.assign(this.tagline.style, { left: `${mark.x + mark.size * 2.5}px`, right: 'auto', textAlign: 'left' });
    else Object.assign(this.tagline.style, { left: 'auto', right: `${width - mark.x + mark.size * 2.7}px`, textAlign: 'right' });
    this.travel = Math.max(1, this.section.offsetHeight - height);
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
    this.wake();
  }

  words() {
    const { slabs } = this.model;
    const byHand = slabs.filter((s) => s.hand).map((s) => NAMES[s.id]);
    const byScroll = slabs.filter((s) => s.scroll && !s.hand).length;
    const left = 4 - byHand.length;
    let text;
    if (byHand.length === 4) text = 'All four handed over.';
    else if (byHand.length && phone.matches) {
      const what = byHand.length === 1 ? byHand[0] : count[byHand.length];
      text = `${what[0].toUpperCase()}${what.slice(1)} handed over.${byHand.length > 1 ? ` ${count[left]} left.` : ''}`;
    } else if (byHand.length) {
      const names = list(byHand);
      text = `${names[0].toUpperCase()}${names.slice(1)} handed over. ${count[left]} left${byHand.length === 1 ? ', if you need them' : ''}.`;
    } else if (byScroll) text = 'These are the four things we do.';
    else text = `${!mouse.matches ? 'Tap' : this.still ? 'Click' : 'Click or drag'} what you want to hand over.`;
    if (this.status.textContent !== text) this.status.textContent = text;
    this.resetButton.hidden = !byHand.length;
    this.write.textContent = byHand.length === 0 ? 'Write to us' : byHand.length === 1 ? `Write to us about ${byHand[0]}` : byHand.length === 4 ? 'Write to us about all four' : 'Write to us about these';
    this.buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(slabs[i].hand)));
  }

  listen() {
    this.buttons.forEach((button, i) => {
      let start = null;
      let dragged = false;
      button.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        dragged = false;
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      });
      button.addEventListener('pointermove', (e) => {
        if (!start || start.id !== e.pointerId || this.still) return;
        const s = this.model.slabs[i];
        if (!dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7 && !s.hand && !s.scroll) {
          dragged = true;
          button.setPointerCapture(e.pointerId);
          this.model.grab(i, start.x, start.y);
        }
        if (dragged) {
          this.model.pullTo(i, e.clientX, e.clientY);
          this.wake();
        }
      });
      const end = (e) => {
        if (dragged && start) {
          const s = this.model.slabs[i];
          if (e.type === 'pointercancel') s.drag && Object.assign(s.drag, { dx: 0, dy: 0 });
          if (this.model.release(i)) chosen.set(s.id, true, 'hand');
          this.words();
          this.wake();
        }
        start = null;
      };
      button.addEventListener('pointerup', end);
      button.addEventListener('pointercancel', end);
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
      for (const s of this.model.slabs) if (s.hand) chosen.set(s.id, false, 'hand');
      this.model.reset();
      this.words();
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
        graphics.watch(dt);
        document.documentElement.classList.add('gl');
      } else this.svg.draw(model);
      this.place();
      this.fresh = false;
    }
    return model.moving || looking || model.waiting;
  }

  // Lays the real buttons over the drawn slabs.
  place() {
    this.model.slabs.forEach((s, i) => {
      const button = this.buttons[i];
      button.style.width = `${s.w}px`;
      button.style.height = `${s.h}px`;
      button.style.transform = `translate(${s.x - s.w / 2}px, ${s.y - s.h / 2}px) rotate(${s.angle}rad)`;
      button.classList.toggle('is-away', s.t > 0.04);
    });
    this.tagline.classList.toggle('is-on', this.model.complete);
  }
}
