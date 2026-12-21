import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';

/*
 * The EATAA chevron, measured from the logo artwork.
 * Units are arm thicknesses: arm length 2.684, corner radius 0.433, arms at 45 degrees.
 * The outline points towards +x (the blue ">"). Rotate by PI for the pink "<".
 */
const ARM = 2.684;
const RADIUS = 0.433;
const INNER_RADIUS = 0.1;

// Rounds every corner of a polygon and returns evenly sampled points with outward normals.
function roundedOutline(corners, segments) {
  const points = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const { p, r } = corners[i];
    const a = corners[(i + n - 1) % n].p;
    const b = corners[(i + 1) % n].p;
    const inDir = new Vector2().subVectors(p, a).normalize();
    const outDir = new Vector2().subVectors(b, p).normalize();
    const cross = inDir.x * outDir.y - inDir.y * outDir.x;
    const turn = Math.atan2(cross, inDir.dot(outDir));
    const cut = r * Math.tan(Math.abs(turn) / 2);
    const start = p.clone().addScaledVector(inDir, -cut);
    const side = Math.sign(turn);
    const centre = start.clone().add(new Vector2(-inDir.y, inDir.x).multiplyScalar(r * side));
    const from = Math.atan2(start.y - centre.y, start.x - centre.x);
    for (let s = 0; s <= segments; s++) {
      const angle = from + (turn * s) / segments;
      const dir = new Vector2(Math.cos(angle), Math.sin(angle));
      points.push({
        p: centre.clone().addScaledVector(dir, r),
        n: dir.multiplyScalar(side),
      });
    }
  }
  return points;
}

export function chevronGeometry({ arm = ARM, radius = RADIUS, segments = 6, ...solid } = {}) {
  const k = Math.SQRT1_2;
  // apex at the right; walk the outline anticlockwise
  const apex = new Vector2(0, 0);
  const up = new Vector2(-k, k);
  const down = new Vector2(-k, -k);
  const inner = new Vector2(-Math.SQRT2, 0);
  return solidGeometry(
    roundedOutline(
      [
        { p: apex, r: radius },
        { p: up.clone().multiplyScalar(arm), r: radius },
        { p: up.clone().multiplyScalar(arm).add(down), r: radius },
        { p: inner, r: INNER_RADIUS },
        { p: down.clone().multiplyScalar(arm).add(up), r: radius },
        { p: down.clone().multiplyScalar(arm), r: radius },
      ],
      segments,
    ),
    solid,
  );
}

// One arm of the chevron on its own: a bar two thicknesses long, to be stretched as needed.
export function barGeometry({ radius = RADIUS, segments = 10, ...solid } = {}) {
  const corners = [[1, 0.5], [-1, 0.5], [-1, -0.5], [1, -0.5]].map(([x, y]) => ({ p: new Vector2(x, y), r: radius }));
  return solidGeometry(roundedOutline(corners, segments), solid);
}

function solidGeometry(outline, { depth = 1, bevel = 0.2, bevelSegments = 4 }) {
  const minX = Math.min(...outline.map((o) => o.p.x));
  const maxX = Math.max(...outline.map((o) => o.p.x));
  const shift = -(minX + maxX) / 2;
  const m = outline.length;
  const half = depth / 2;
  const pos = [];
  const nor = [];
  const idx = [];
  const profile = [];
  for (let i = 0; i <= bevelSegments; i++) {
    const t = -Math.PI / 2 + (i / bevelSegments) * (Math.PI / 2);
    profile.push({ inset: bevel * (1 - Math.cos(t)), z: -half + bevel + Math.sin(t) * bevel, c: Math.cos(t), s: Math.sin(t) });
  }
  for (let i = 0; i <= bevelSegments; i++) {
    const t = (i / bevelSegments) * (Math.PI / 2);
    profile.push({ inset: bevel * (1 - Math.cos(t)), z: half - bevel + Math.sin(t) * bevel, c: Math.cos(t), s: Math.sin(t) });
  }
  for (const ring of profile) {
    for (const o of outline) {
      pos.push(o.p.x - o.n.x * ring.inset + shift, o.p.y - o.n.y * ring.inset, ring.z);
      nor.push(o.n.x * ring.c, o.n.y * ring.c, ring.s);
    }
  }
  for (let r = 0; r < profile.length - 1; r++) {
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      const a = r * m + i;
      const b = r * m + j;
      idx.push(a, b, b + m, a, b + m, a + m);
    }
  }
  // caps
  const cap = outline.map((o) => new Vector2(o.p.x - o.n.x * bevel + shift, o.p.y - o.n.y * bevel));
  const faces = ShapeUtils.triangulateShape(cap, []);
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const c of cap) {
      pos.push(c.x, c.y, half * side);
      nor.push(0, 0, side);
    }
    for (const [a, b, c] of faces) {
      if (side > 0) idx.push(base + a, base + b, base + c);
      else idx.push(base + a, base + c, base + b);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// size of the unit chevron, for laying formations out
export const CHEVRON = { width: 2.28, height: 3.48 };
