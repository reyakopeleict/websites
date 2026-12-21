import data from './letters.json';

/*
 * Capitals that can stand up.
 * A letter is drawn squat and wide. Asked to be taller, it lengthens only in its `zones` (the straight
 * runs between strokes), so its bars and curves keep their weight instead of being smeared.
 */

const GROW = 0.16; // how much strokes thicken as a letter gets taller

// Piecewise-linear map from squat y (0..1) to stretched y (0..h), both in squat cap heights.
function yMap(zones, h) {
  if (!Array.isArray(zones)) return { at: (y) => y * h, breaks: [] };
  const k = 1 + Math.max(0, h - 1) * GROW * 0.5;
  const breaks = [0, 1];
  let kept = 1;
  let shares = 0;
  for (const [a, b, share] of zones) {
    breaks.push(a, b);
    kept -= b - a;
    shares += share;
  }
  const sorted = [...new Set(breaks)].sort((a, b) => a - b);
  const thick = Math.min(k, (h * 0.86) / kept);
  const spare = h - kept * thick;
  const points = [[sorted[0], 0]];
  let y = 0;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    const zone = zones.find(([z0, z1]) => a >= z0 - 1e-6 && b <= z1 + 1e-6);
    y += zone ? (spare * zone[2]) / shares : (b - a) * thick;
    points.push([b, y]);
  }
  const at = (v) => {
    if (v <= 0) return v * thick;
    if (v >= 1) return y + (v - 1) * thick;
    let i = 1;
    while (points[i][0] < v) i++;
    const [a0, b0] = points[i - 1];
    const [a1, b1] = points[i];
    return b0 + ((v - a0) / (a1 - a0)) * (b1 - b0);
  };
  return { at, breaks: sorted };
}

// Splits line and quadratic segments where they cross a break, so each piece maps exactly.
function splitSegments(contour, breaks) {
  const out = [contour[0].slice()];
  let from = contour[0];
  const closed = [...contour.slice(1), contour[0].slice(-2)];
  for (const seg of closed) {
    const x0 = from[from.length - 2];
    const y0 = from[from.length - 1];
    if (seg.length === 2) {
      const cuts = breaks.map((b) => (b - y0) / (seg[1] - y0)).filter((t) => t > 1e-4 && t < 1 - 1e-4).sort((a, b) => a - b);
      for (const t of cuts) out.push([x0 + (seg[0] - x0) * t, y0 + (seg[1] - y0) * t]);
      out.push(seg);
    } else {
      const [cx, cy, x1, y1] = seg;
      const a = y0 - 2 * cy + y1;
      const b = 2 * (cy - y0);
      const cuts = [];
      for (const br of breaks) {
        const c = y0 - br;
        if (Math.abs(a) < 1e-9) {
          if (Math.abs(b) > 1e-9) cuts.push(-c / b);
        } else {
          const d = b * b - 4 * a * c;
          if (d >= 0) cuts.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a));
        }
      }
      const ts = [0, ...cuts.filter((t) => t > 1e-4 && t < 1 - 1e-4).sort((m, n) => m - n), 1];
      const point = (t) => [
        (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1,
        (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1,
      ];
      for (let i = 1; i < ts.length; i++) {
        const t0 = ts[i - 1];
        const t1 = ts[i];
        const end = point(t1);
        const control = [
          (1 - t0) * (1 - t1) * x0 + (t0 + t1 - 2 * t0 * t1) * cx + t0 * t1 * x1,
          (1 - t0) * (1 - t1) * y0 + (t0 + t1 - 2 * t0 * t1) * cy + t0 * t1 * y1,
        ];
        out.push([...control, ...end]);
      }
    }
    from = seg;
  }
  return out;
}

const cache = new Map();
function prepared(set, char) {
  const key = set + char;
  if (!cache.has(key)) {
    const glyph = data[set][char];
    const { breaks } = yMap(glyph.z, 1);
    cache.set(key, { ...glyph, split: glyph.c.map((c) => splitSegments(c, breaks)) });
  }
  return cache.get(key);
}

// The A keeps its crossbar weight: its counter is lifted along its own sloping sides.
function liftBar(contours, h) {
  const bar = 0.217;
  const base = contours[1];
  if (!base) return;
  const apex = Math.max(...base.map((p) => p[p.length - 1]));
  const left = base[0];
  const right = base[base.length - 2] || base[base.length - 1];
  const target = 0.1606 * h + bar * (1 + Math.max(0, h - 1) * GROW * 0.5);
  const old = left[left.length - 1];
  const t = (target - old) / (apex - old);
  const centre = (left[left.length - 2] + right[right.length - 2]) / 2;
  for (const p of base) {
    const y = p[p.length - 1];
    if (Math.abs(y - old) < 1e-6) {
      p[p.length - 2] += (centre - p[p.length - 2]) * t * 0.93;
      p[p.length - 1] = target;
    }
  }
}

// Contours of a letter `h` squat cap heights tall. Units: squat cap heights, y up.
export function outline(set, char, h) {
  const glyph = prepared(set, char);
  const { at } = yMap(glyph.z, h);
  const contours = glyph.split.map((c) => c.map((p) => p.map((v, i) => (i % 2 ? at(v) : v))));
  if (glyph.z === 'bar') liftBar(contours, h);
  return contours;
}

// Sets a line of capitals to an exact width. Returns the squat cap height in the same unit as `width`.
export function setLine(text, width, { set = 'wide', tracking = 0.06, space = 0.62 } = {}) {
  const letters = [];
  let x = 0;
  for (const char of text) {
    if (char === ' ') {
      x += space;
      continue;
    }
    const glyph = data[set][char];
    letters.push({ char, set, x: x - glyph.l, w: glyph.r - glyph.l });
    x += glyph.r - glyph.l + tracking;
  }
  const cap = width / (x - tracking);
  for (const l of letters) l.x *= cap;
  return { letters, cap, width };
}

const f = (n) => Math.round(n * 100) / 100;

export function pathData(contours, scale, x, baseline) {
  let d = '';
  for (const c of contours) {
    d += `M${f(x + c[0][0] * scale)} ${f(baseline - c[0][1] * scale)}`;
    for (let i = 1; i < c.length; i++) {
      const p = c[i];
      d += p.length === 2
        ? `L${f(x + p[0] * scale)} ${f(baseline - p[1] * scale)}`
        : `Q${f(x + p[0] * scale)} ${f(baseline - p[1] * scale)} ${f(x + p[2] * scale)} ${f(baseline - p[3] * scale)}`;
    }
    d += 'Z';
  }
  return d;
}

// Contours flattened to points, for the extruded 3D letters.
export function flatten(contours, steps = 5) {
  return contours.map((c) => {
    const pts = [];
    let [x0, y0] = c[0];
    pts.push([x0, y0]);
    for (let i = 1; i < c.length; i++) {
      const p = c[i];
      if (p.length === 2) pts.push([p[0], p[1]]);
      else {
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          pts.push([
            (1 - t) ** 2 * x0 + 2 * (1 - t) * t * p[0] + t * t * p[2],
            (1 - t) ** 2 * y0 + 2 * (1 - t) * t * p[1] + t * t * p[3],
          ]);
        }
      }
      x0 = p[p.length - 2];
      y0 = p[p.length - 1];
    }
    // splitting a curve right at its end leaves points on top of each other, and those have no direction
    return pts.filter((p, i) => {
      const next = pts[(i + 1) % pts.length];
      return Math.hypot(p[0] - next[0], p[1] - next[1]) > 2e-3;
    });
  });
}
