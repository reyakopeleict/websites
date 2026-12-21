import { outline, pathData, setLine } from './letters.js';

/*
 * Display lines that arrive squat and stand up. They are drawn as SVG over real text, and the room they
 * will need is reserved from the start, so nothing on the page moves when they do.
 */

const NS = 'http://www.w3.org/2000/svg';
const SETTING = { tracking: 0.13, space: 0.54 };
const phone = matchMedia('(max-width: 899px)');
const running = new Set();
let ticking = false;
let last = 0;

function tick(now) {
  const dt = Math.min((now - last) / 1000 || 0.016, 0.033);
  last = now;
  for (const item of running) if (!item.step(dt)) running.delete(item);
  if (running.size) requestAnimationFrame(tick);
  else ticking = false;
}

function run(item) {
  running.add(item);
  if (!ticking) {
    ticking = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }
}

export class Stand {
  constructor(element, still) {
    this.element = element;
    this.still = still;
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('class', 'stand-svg');
    this.svg.setAttribute('aria-hidden', 'true');
    this.svg.setAttribute('focusable', 'false');
    const text = document.createElement('span');
    text.className = 'sr';
    text.append(...element.childNodes);
    element.append(text, this.svg);
    this.up = still;
    this.level = 1; // multiplier on the resting height, used when a neighbour gives or takes room
    this.origin = 0;
    this.letters = [];
    this.share = 1; // of the height asked for in the page, on screens too short for all of it
    this.layout();
  }

  scale(share) {
    if (share === this.share) return this.layout();
    this.share = share;
    this.width = 0;
    this.layout();
  }

  layout() {
    const width = this.element.clientWidth;
    if (!width || width === this.width) return;
    this.width = width;
    const d = this.element.dataset;
    const small = phone.matches;
    const lines = ((small && d.linesPhone) || d.lines).split('|');
    this.tall = +((small && d.tallPhone) || d.tall);
    this.max = small ? this.tall : +(d.tallMax || this.tall);
    if (d.high) {
      // height given as a share of the column, so neighbours with longer names still match
      const { cap } = setLine(lines[0], width, SETTING);
      this.tall = (d.high * width) / cap;
      this.max = small ? this.tall : (d.highMax * width) / cap;
    }
    this.tall = Math.max(1, this.tall * this.share);
    this.max = Math.max(1, this.max * this.share);
    this.svg.replaceChildren();
    this.letters = [];
    let y = 0;
    lines.forEach((line, row) => {
      const { letters, cap } = setLine(line, width, SETTING);
      const tall = this.tall;
      y += cap * Math.max(tall, this.max) + (row ? Math.min(14, width * 0.018) : 0);
      for (const l of letters) {
        const path = this.svg.appendChild(document.createElementNS(NS, 'path'));
        this.letters.push({ ...l, cap, tall, base: y, path, h: this.up ? tall : 1, v: 0, at: l.x / width, drawn: 0 });
      }
    });
    this.height = y;
    this.svg.setAttribute('viewBox', `0 0 ${width} ${y}`);
    this.svg.style.height = `${y}px`;
    this.draw();
  }

  rise() {
    if (this.up) return;
    this.up = true;
    this.clock = 0;
    run(this);
  }

  setLevel(level, origin = this.origin) {
    this.level = level;
    this.origin = origin;
    this.clock = 1;
    if (this.still) {
      for (const l of this.letters) l.h = Math.max(1, l.tall * level);
      this.draw();
      this.onstep?.(this);
    } else if (this.up) run(this);
  }

  step(dt) {
    this.clock += dt;
    let busy = false;
    for (const l of this.letters) {
      if (this.clock < Math.abs(l.at - this.origin) * 0.32) {
        busy = true;
        continue;
      }
      const goal = Math.max(1, l.tall * this.level);
      l.v += ((goal - l.h) * 150 - l.v * 15.5) * dt;
      l.h += l.v * dt;
      if (Math.abs(goal - l.h) > 0.002 || Math.abs(l.v) > 0.01) busy = true;
      else l.h = goal;
    }
    this.draw();
    this.onstep?.(this);
    return busy;
  }

  draw() {
    for (const l of this.letters) {
      if (Math.abs(l.drawn - l.h) < 0.0005) continue;
      l.drawn = l.h;
      l.path.setAttribute('d', pathData(outline(l.set, l.char, Math.max(0.6, l.h)), l.cap, l.x, l.base));
    }
  }

  // Height of the tallest letter now, in pixels.
  get top() {
    return Math.max(...this.letters.map((l) => l.h * l.cap));
  }
}

export function standAll(still) {
  const items = [...document.querySelectorAll('.stand')].map((element) => {
    const stand = new Stand(element, still);
    element.stand = stand;
    return stand;
  });
  const seen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.stand.rise();
        seen.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -18% 0px' },
  );
  for (const item of items) seen.observe(item.element);
  new ResizeObserver(() => items.forEach((item) => item.layout())).observe(document.body);

  // Neighbours share their height: point at one and it stands taller while the other makes room.
  const groups = new Map();
  for (const element of document.querySelectorAll('[data-seesaw]')) {
    const key = element.dataset.seesaw;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(element);
  }
  if (matchMedia('(hover: hover)').matches && !still) {
    for (const group of groups.values()) {
      for (const element of group) {
        const favour = () => group.forEach((other) => {
          const stand = other.querySelector('.stand').stand;
          stand.setLevel(other === element ? stand.max / stand.tall : 0.72);
        });
        const level = () => group.forEach((other) => other.querySelector('.stand').stand.setLevel(1));
        element.addEventListener('pointerenter', favour);
        element.addEventListener('pointerleave', level);
        element.addEventListener('focusin', favour);
        element.addEventListener('focusout', level);
      }
    }
    const phoneNumber = document.querySelector('.contact-phone');
    phoneNumber.addEventListener('pointerenter', (e) => phoneNumber.stand.setLevel(phoneNumber.stand.max / phoneNumber.stand.tall, e.offsetX / phoneNumber.clientWidth));
    phoneNumber.addEventListener('pointerleave', () => phoneNumber.stand.setLevel(1));
  }
  return items;
}
