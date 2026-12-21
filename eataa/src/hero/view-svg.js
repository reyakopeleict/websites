import { outline, pathData } from '../type/letters.js';

const NS = 'http://www.w3.org/2000/svg';
const FILL = { navy: '#374C83', orchid: '#EE6BC9' };
const RADIUS = 0.433;
const el = (name, attributes) => {
  const node = document.createElementNS(NS, name);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  return node;
};

// The hero drawn as plain vector shapes: first paint, reduced motion, data saver and no WebGL.
export class SvgView {
  constructor(svg) {
    this.svg = svg;
    this.letters = el('g', { fill: '#141B3D' });
    this.bars = el('g', {});
    svg.append(this.letters, this.bars);
    this.paths = [];
    this.rects = [];
    this.small = ['navy', 'orchid'].map((colour) => this.bars.appendChild(el('path', { fill: 'none', stroke: FILL[colour], 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  }

  draw(model) {
    const { g } = model;
    if (!g) return;
    this.svg.setAttribute('viewBox', `0 0 ${g.width} ${g.height}`);
    while (this.paths.length < model.letters.length) this.paths.push(this.letters.appendChild(el('path', {})));
    this.paths.forEach((path, i) => {
      const l = model.letters[i];
      path.setAttribute('d', l ? pathData(outline(l.set, l.char, l.h / l.cap), l.cap, l.left, l.base) : '');
    });
    while (this.rects.length < 4) this.rects.push(this.bars.appendChild(el('rect', {})));
    model.slabs.forEach((s, i) => {
      const rect = this.rects[i];
      const attributes = {
        x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, rx: s.h * RADIUS, fill: FILL[s.colour],
        transform: `translate(${s.x} ${s.y}) rotate(${(s.angle * 180) / Math.PI})`,
      };
      for (const key in attributes) rect.setAttribute(key, attributes[key]);
    });
    const T = g.mark.size;
    this.small.forEach((path, i) => {
      const side = i ? 1 : -1;
      const x = g.mark.x + side * 1.615 * T;
      const y = g.mark.y + (i ? -0.293 : 0.236) * T;
      const k = Math.max(0, model.small) * T;
      const a = side * 0.27 * k;
      path.setAttribute('d', `M${x + a} ${y - 0.53 * k}L${x - a} ${y}L${x + a} ${y + 0.53 * k}`);
      path.setAttribute('stroke-width', 0.344 * k);
    });
  }
}
