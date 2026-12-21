import { setLine } from '../type/letters.js';

/*
 * "Your business", with four slabs lying on it.
 *
 * One rule drives the whole hero: the block always has the same height. Every slab taken away gives its
 * height back to the letters. Slabs that leave shorten to the proportions of the logo's arms and dock as
 * the EATAA mark, two navy arms and two orchid ones.
 *
 * The model knows nothing about how it is drawn. All positions are CSS pixels, y down, inside the stage.
 */

export const SERVICES = [
  { id: 'accounting', name: 'Accounting', colour: 'navy' },
  { id: 'administration', name: 'Administration', colour: 'navy' },
  { id: 'human-resources', name: 'Human resources', colour: 'orchid' },
  { id: 'marketing', name: 'Marketing', colour: 'orchid' },
];

const ARM = 2.684; // arm length in arm thicknesses, measured from the logo
const APEX = { x: 0.72, y: 0.2675 };
const K = Math.SQRT1_2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

// Where each arm sits in the finished mark, relative to its centre (y down), in arm thicknesses.
// A shorter arm still starts at the corner it shares with its partner.
export function armAt(i, length = ARM) {
  const [out, down] = [[-1, -1], [-1, 1], [1, -1], [1, 1]][i];
  const navy = i < 2;
  const u = [out * K, down * K];
  const w = [out * K, -down * K];
  return {
    x: (navy ? APEX.x : -APEX.x) + (u[0] * length) / 2 + w[0] / 2,
    y: (navy ? APEX.y : -APEX.y) + (u[1] * length) / 2 + w[1] / 2,
    angle: (out * down * Math.PI) / 4,
    z: navy ? 0 : 1,
    length,
  };
}
const DOCKS = [0, 1, 2, 3].map((i) => armAt(i));

export class HeroModel {
  constructor({ still = false, skipIntro = false } = {}) {
    this.still = still;
    this.time = 0;
    this.slabs = SERVICES.map((service, i) => ({
      ...service,
      index: i,
      hand: false, // taken off by the visitor
      scroll: false, // taken off by scrolling
      t: 0, // 0 on the pile, 1 docked
      v: 0,
      rest: still || skipIntro ? 0 : 1, // how much of its height is currently off the letters
      fall: 0,
      landed: still || skipIntro,
      dropAt: skipIntro || still ? null : 0.45 + (3 - i) * 0.26,
      drag: null,
      lift: 0,
      jolt: 0,
      x: 0, y: 0, w: 0, h: 0, angle: 0, z: 0,
    }));
    this.letters = [];
    this.history = [];
    this.origin = 0.5;
    this.nudgeAt = null;
    this.small = 0;
    this.smallV = 0;
    this.touched = false;
    this.moving = true;
    this.thud = 0;
  }

  static dock(index) {
    return DOCKS[index];
  }

  get away() {
    return this.slabs.filter((s) => s.hand || s.scroll).length;
  }

  // geometry: { width, height, left, right, top, bottom, phone, mark: {x, y, size} }
  layout(g) {
    this.g = g;
    const width = g.right - g.left;
    this.block = g.bottom - g.top;
    const previous = this.letters.map((l) => l.ratio);
    this.letters = [];
    if (g.phone) {
      const your = setLine('YOUR', width, { set: 'wide', tracking: 0.085 });
      const business = setLine('BUSINESS', width, { set: 'narrow', tracking: 0.075 });
      this.rows = [your, business];
      this.rowGap = 9;
    } else {
      this.rows = [setLine('YOUR BUSINESS', width, { tracking: 0.115, space: 0.5 })];
      this.rowGap = 0;
    }
    const caps = this.rows.reduce((sum, r) => sum + r.cap, 0) + this.rowGap * (this.rows.length - 1);
    this.gap = g.phone ? 4 : 5;
    this.slab = Math.max(30, (this.block - caps * (g.phone ? 0.92 : 1)) / 4 - this.gap);
    this.rows.forEach((row, r) => {
      row.letters.forEach((l) => {
        this.letters.push({ ...l, row: r, cap: row.cap, left: g.left + l.x, at: (l.x + (l.w * row.cap) / 2) / width, h: 0, v: 0, ratio: 1 });
      });
    });
    const target = this.letterTarget();
    this.letters.forEach((l, i) => {
      l.h = this.heightFor(l, target);
      l.ratio = previous[i] || 1;
    });
    this.history = [];
    this.moving = true;
  }

  // Total height available to the letters at this moment.
  letterTarget() {
    const load = this.slabs.reduce((sum, s) => sum + (1 - s.rest) * (this.slab + this.gap), 0);
    return this.block - load;
  }

  heightFor(letter, total) {
    if (this.rows.length === 1) return total;
    const caps = this.rows.reduce((sum, r) => sum + r.cap, 0);
    const spare = total - this.rowGap;
    // both lines grow, each in proportion to its own size
    return (spare * this.rows[letter.row].cap) / caps;
  }

  // The visitor takes a slab off, or puts it back.
  toggle(index, away = !(this.slabs[index].hand || this.slabs[index].scroll)) {
    const s = this.slabs[index];
    this.finishIntro();
    this.touched = true;
    if (away) s.hand = true;
    else {
      s.hand = false;
      s.scroll = false;
      s.kept = true; // stays on the pile until scrolling passes it again
    }
    this.origin = clamp((s.x || 0) / (this.g?.width || 1));
    this.moving = true;
  }

  // The enquiry changed somewhere else on the page, so the pile follows it.
  follow(index, chosen) {
    const s = this.slabs[index];
    if (s.hand === chosen) return;
    this.finishIntro();
    s.hand = chosen;
    s.kept = false;
    if (!chosen) s.scroll = index < (this.scrolled ?? 0);
    this.moving = true;
  }

  reset() {
    for (const s of this.slabs) Object.assign(s, { hand: false, scroll: false, kept: true });
    this.origin = 0.5;
    this.moving = true;
  }

  // Scrolling lifts them one after another. Slabs moved by hand are left alone.
  scrollTo(progress) {
    const count = progress <= 0.04 ? 0 : clamp(Math.ceil((progress - 0.04) / 0.2), 0, 4);
    if (count === this.scrolled) return;
    if (count > 0) this.finishIntro();
    this.slabs.forEach((s, i) => {
      const lifted = i < count;
      if (i >= (this.scrolled ?? 0) && i < count) s.kept = false; // scrolling has just passed it
      if (!s.hand && !s.kept) s.scroll = lifted;
      if (!lifted) s.kept = false;
    });
    this.scrolled = count;
    this.moving = true;
  }

  finishIntro() {
    for (const s of this.slabs) {
      if (s.dropAt !== null) {
        s.dropAt = null;
        s.fall = 0;
        s.landed = true;
      }
    }
  }

  grab(index, x, y) {
    this.finishIntro();
    this.touched = true;
    const s = this.slabs[index];
    s.drag = { x0: x, y0: y, dx: 0, dy: 0 };
    this.origin = clamp(x / this.g.width);
  }

  pullTo(index, x, y) {
    const d = this.slabs[index].drag;
    if (!d) return;
    d.dx = x - d.x0;
    d.dy = y - d.y0;
    this.moving = true;
  }

  // Returns true when the slab was pulled far enough to leave.
  release(index) {
    const s = this.slabs[index];
    const d = s.drag;
    if (!d) return false;
    const far = Math.hypot(d.dx, d.dy) > Math.min(90, this.g.width * 0.16);
    if (far) {
      s.from = { dx: d.dx, dy: d.dy };
      this.toggle(index, true);
    } else s.back = { dx: d.dx, dy: d.dy, k: 1 };
    s.drag = null;
    this.moving = true;
    return far;
  }

  step(dt) {
    if (!this.g) return;
    dt = Math.min(dt, 1 / 30);
    this.time += dt;
    let busy = this.time < 2.2;
    const { block, slab, gap } = this;

    // slabs: falling in, resting, leaving
    for (const s of this.slabs) {
      const target = s.hand || s.scroll ? 1 : 0;
      if (s.from && !target) {
        // the way back starts from where the slab is, not from where it was let go
        const share = 1 - s.t * 2;
        if (share > 0) s.back = { dx: s.from.dx * share, dy: s.from.dy * share, k: 1 };
        s.from = null;
      }
      if (this.still) {
        s.t = target;
        s.rest = target;
        continue;
      }
      if (s.dropAt !== null) {
        const since = this.time - s.dropAt;
        const duration = 0.3;
        if (since < duration) {
          s.fall = 1 - clamp(since / duration) ** 2;
        } else {
          s.fall = 0;
          if (!s.landed) {
            s.landed = true;
            this.thud = 1;
          }
          s.dropAt = null;
        }
        busy = true;
      }
      const stiffness = target ? 62 : 90;
      const damping = target ? 11.5 : 17;
      const wasFlying = s.t < 0.97;
      s.v += ((target - s.t) * stiffness - s.v * damping) * dt;
      s.t += s.v * dt;
      if (target && wasFlying && s.t >= 0.97) s.jolt = 1;
      if (Math.abs(target - s.t) < 0.0006 && Math.abs(s.v) < 0.004) {
        s.t = target;
        s.v = 0;
      } else busy = true;
      s.jolt *= Math.exp(-dt * 7);

      // height given back to the letters
      let lifted = smooth(s.t / 0.3);
      if (s.drag) lifted = Math.max(lifted, clamp(Math.hypot(s.drag.dx, s.drag.dy) / (slab * 1.5)) * 0.85);
      if (s.back) {
        s.back.k *= Math.exp(-dt * 13);
        lifted = Math.max(lifted, clamp((Math.hypot(s.back.dx, s.back.dy) * s.back.k) / (slab * 1.5)) * 0.85);
        if (s.back.k < 0.004) s.back = null;
        busy = true;
      }
      const want = s.landed ? lifted : 1;
      const rate = want < s.rest ? 26 : 40;
      s.rest += (want - s.rest) * (1 - Math.exp(-dt * rate));
      if (Math.abs(want - s.rest) < 0.0008) s.rest = want;
      else busy = true;
      if (s.drag) busy = true;
    }

    // an idle visitor sees the top slab stir, so it is clear that it moves
    let nudge = 0;
    if (!this.still && !this.touched && !this.scrolled && this.away === 0) {
      const phase = (this.time - 2.6) % 6.5;
      if (this.time > 2.6 && this.time < 13 && phase < 0.95) {
        nudge = Math.abs(Math.sin((phase / 0.95) * Math.PI * 2)) * (phase < 0.475 ? 1 : 0.45);
        busy = true;
      }
      this.waiting = this.time < 13;
    } else this.waiting = false;
    this.thud *= Math.exp(-dt * 9);

    // letters follow the space they are given, rippling out from where the hand was
    const hop = nudge * Math.min(slab * 0.54, this.g.air ?? 20); // never as far as the buttons above
    const total = this.letterTarget() + hop * 0.6;
    this.history.push([this.time, total]);
    while (this.history.length > 2 && this.history[1][0] < this.time - 0.4) this.history.shift();
    for (const l of this.letters) {
      if (this.still) {
        l.h = this.heightFor(l, total);
        l.v = 0;
        continue;
      }
      const when = this.time - Math.abs(l.at - this.origin) * 0.2;
      let seen = this.history[0][1];
      for (const [t, value] of this.history) if (t <= when) seen = value;
      const goal = this.heightFor(l, seen);
      const rising = goal > l.h;
      l.v += ((goal - l.h) * (rising ? 210 : 620) - l.v * (rising ? 15 : 46)) * dt;
      l.h = Math.max(this.rows[l.row].cap * 0.82, l.h + l.v * dt);
      if (Math.abs(goal - l.h) > 0.05 || Math.abs(l.v) > 1) busy = true;
    }
    const loaded = this.slabs.some((s) => s.rest < 0.5);
    if (loaded) {
      // nothing passes through the slab lying on top
      const ceiling = (row) => this.heightFor({ row }, total);
      for (const l of this.letters) if (l.h > ceiling(l.row)) { l.h = ceiling(l.row); l.v = Math.min(l.v, 0); }
    }

    // letters stand on the bottom edge; on phones the first line stands on the second
    const rowHeight = this.rows.map((_, r) => Math.max(...this.letters.filter((l) => l.row === r).map((l) => l.h)));
    let base = this.g.bottom;
    for (let r = this.rows.length - 1; r >= 0; r--) {
      for (const l of this.letters) if (l.row === r) l.base = base;
      base -= rowHeight[r] + this.rowGap;
    }

    // slabs rest on the pile, lowest first
    const centre = (this.g.left + this.g.right) / 2;
    const width = this.g.right - this.g.left;
    let y = this.g.bottom - total;
    const T = this.g.mark.size;
    for (let i = 3; i >= 0; i--) {
      const s = this.slabs[i];
      const occupied = (1 - s.rest) * (slab + gap);
      const restY = y - gap - slab / 2 - (s.fall || (!s.landed ? 1 : 0)) * (this.g.height * 0.9 + (3 - i) * 40);
      y -= occupied;
      const pull = s.drag || (s.back ? { dx: s.back.dx * s.back.k, dy: s.back.dy * s.back.k } : null);
      const dock = DOCKS[i];
      const t = s.t;
      const move = smooth(t) + Math.max(0, t - 1);
      const turn = smooth((t - 0.18) / 0.72) + Math.max(0, t - 1) * 1.4;
      const from = s.from || { dx: 0, dy: 0 };
      // A pulled slab gives its height to the letters, which would push it away from the hand that holds it.
      const given = s.rest * (slab + gap);
      const thrown = s.from ? 1 - clamp(t * 2) : 0;
      const px = centre + (pull ? pull.dx : 0) + from.dx * thrown;
      const py = restY + (pull ? pull.dy + given : 0) + (from.dy + given) * thrown - (i === 0 ? hop * 0.4 : 0);
      const arc = Math.sin(clamp(t) * Math.PI);
      const shake = s.jolt * Math.sin(this.time * 46) * T * 0.05;
      s.x = lerp(px, this.g.mark.x + dock.x * T + shake, move);
      s.y = lerp(py, this.g.mark.y + dock.y * T, move) - arc * (this.g.phone ? 18 : 40);
      s.h = lerp(slab, T, smooth(t * 1.25));
      s.w = lerp(width, ARM * T, smooth(t * 1.5)) ;
      s.angle = dock.angle * turn + (pull ? clamp(pull.dx / width, -0.4, 0.4) * 0.28 : 0) + (i === 0 ? nudge * 0.005 : 0);
      s.z = dock.z;
      s.docked = t > 0.9;
      s.flying = t > 0.02 && t < 0.98;
      s.tilt = arc;
    }

    const complete = this.slabs.every((s) => s.t > 0.9) ? 1 : 0;
    if (this.still) this.small = complete;
    else {
      this.smallV += ((complete - this.small) * 160 - this.smallV * 13) * dt;
      this.small += this.smallV * dt;
      if (Math.abs(complete - this.small) > 0.002) busy = true;
    }
    this.complete = !!complete;
    this.moving = busy;
  }
}
