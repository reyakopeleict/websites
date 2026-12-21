import { Color, Euler, Quaternion, Vector3 } from 'three';

export const COUNT = 192;

export const HUE = {
  navy: new Color('#374C83'),
  orchid: new Color('#EE6BC9'),
  ink: new Color('#1A2550'),
  white: new Color('#FFFFFF'),
  mist: new Color('#C3CEEC'),
  blush: new Color('#FAC9EC'),
};

// small deterministic random generator, so every visitor sees the same composition
function random(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const quat = (x, y, z, order = 'XYZ') => new Quaternion().setFromEuler(new Euler(x, y, z, order));
const item = (p, q, s, colour, head = 0) => ({ p, q, s, colour, head });

// Loose cloud: everything the owner is juggling before EATAA gets involved.
function scatter() {
  const r = random(7);
  return Array.from({ length: COUNT }, (_, i) => {
    const a = r() * Math.PI * 2;
    const d = 6.1 + r() ** 1.6 * 7;
    const s = 0.2 + r() * 0.24;
    return item(
      new Vector3(Math.cos(a) * d * 1.12, Math.sin(a) * d * 0.72, 0.6 + r() * 3.4),
      quat(r() * 6.28, r() * 6.28, r() * 6.28),
      new Vector3(s, s, s * 0.6),
      i % 2 ? HUE.orchid : HUE.navy,
    );
  });
}

// Accounting: two sides of the books. First the towers disagree, then every one is level.
const LEFT = [14, 35, 19, 28];
const RIGHT = [31, 16, 33, 16];
const LEVEL = 24;

function books() {
  const layer = 0.2;
  const uneven = [];
  const level = [];
  [LEFT, RIGHT].forEach((heights, side) => {
    const at = (col, k) => {
      const wobble = Math.sin(k * 12.9 + col * 4.1 + side * 2) * 0.018;
      return item(
        new Vector3((col - 1.5) * 3.02 + (side ? 0.66 : -0.66) + wobble, wobble, layer * (k + 0.5)),
        quat(0, 0, (side ? Math.PI : 0) + wobble * 1.5),
        new Vector3(0.5, 0.5, 0.185),
        side ? HUE.orchid : HUE.navy,
      );
    };
    // whatever stands above the line moves across to a tower that falls short
    const short = heights.flatMap((h, col) => Array.from({ length: Math.max(0, LEVEL - h) }, (_, n) => [col, h + n]));
    heights.forEach((h, col) => {
      for (let k = 0; k < h; k++) {
        uneven.push(at(col, k));
        level.push(at(...(k < LEVEL ? [col, k] : short.shift())));
      }
    });
  });
  return { uneven, level };
}

// Administration: rows of files, nested edge to edge.
function files() {
  const rows = 8;
  const cols = 24;
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const s = 0.4;
      const tab = (c * 7 + r * 5) % 24 === 0;
      out.push(
        item(
          new Vector3((c - (cols - 1) / 2) * 0.6, (r - (rows - 1) / 2) * 1.46, tab ? 0.95 : 0.24),
          quat(0, 0, 0),
          new Vector3(s, s, 0.44),
          tab ? HUE.orchid : r % 2 ? HUE.white : HUE.mist,
        ),
      );
    }
  }
  return out;
}

// Human resources: stand a chevron on its feet, give it a head, and it is a person.
function crowd() {
  const r = random(21);
  const colours = [HUE.navy, HUE.white, HUE.ink, HUE.navy, HUE.white, HUE.mist];
  const placed = [];
  let guard = 0;
  while (placed.length < COUNT && guard++ < 60000) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 8.6;
    const p = new Vector3(Math.cos(a) * d * 1.12, Math.sin(a) * d, 0);
    const min = guard < 40000 ? 0.93 : 0.8;
    if (placed.every((o) => o.distanceTo(p) > min)) placed.push(p);
  }
  // the centre of the crowd first, so the group reads even when the edges leave the frame
  placed.sort((a, b) => a.length() - b.length());
  return placed.map((p, i) => {
    const s = 0.25 + r() * 0.075;
    const turn = (r() - 0.5) * 1.5;
    // local +x becomes up, local z faces the viewer
    const q = quat(0, 0, turn).multiply(quat(Math.PI / 2, 0, 0)).multiply(quat(0, 0, Math.PI / 2));
    p.z = s * 1.14;
    return item(p, q, new Vector3(s, s, s * 1.02), colours[(i * 5 + (i >> 2)) % colours.length], s * 0.62);
  });
}

// Marketing: rings travelling out from one source.
function broadcast() {
  const rings = [12, 20, 28, 36, 44, 52];
  const out = [];
  rings.forEach((n, k) => {
    const radius = 2.05 + k * 1.28;
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2;
      const s = 0.25 + k * 0.012;
      out.push(
        item(
          new Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0.16),
          quat(0, 0, a),
          new Vector3(s, s, 0.28),
          k % 2 ? HUE.navy : HUE.orchid,
        ),
      );
    }
  });
  return out;
}

// Everyone back into the logo: each arm of the mark woven from its own shape.
export const WOVEN = 1.8; // arm thickness of the woven mark
function mosaic() {
  const T = WOVEN;
  const k = Math.SQRT1_2;
  const s = 0.262;
  const out = [];
  const weave = (apexX, apexY, dir, colour, base) => {
    // One arm runs right through the corner, the other butts against it, like a woven basket edge.
    for (const [v, along, start] of [[dir, 15, 0], [-dir, 9, 1]]) {
      const step = (2.684 - start) / along;
      for (let n = 0; n < along * 4; n++) {
        const layer = Math.floor(n / (along * 2));
        const across = Math.floor((n % (along * 2)) / along);
        const u = (start + (n % along + 0.5) * step) * T;
        const w = (across + 0.5) * 0.5 * T;
        const x = apexX - dir * (u * k + w * k);
        const y = apexY + v * (u * k - w * k);
        const angle = Math.atan2(v * k, -dir * k);
        out.push(item(new Vector3(x, y, base + layer * 0.3), quat(0, 0, angle), new Vector3(s, s, 0.3), colour));
      }
    }
  };
  weave(0.75 * T, -0.27 * T, 1, HUE.navy, 0.16);
  weave(-0.75 * T, 0.27 * T, -1, HUE.orchid, 0.95);
  return out;
}

// The same places, with the pieces gone: the solid logo has taken over.
const sealed = () => mosaic().map((piece) => ({ ...piece, s: new Vector3(0.0001, 0.0001, 0.0001) }));

export const FORMATIONS = {
  scatter: scatter(),
  ...books(),
  files: files(),
  crowd: crowd(),
  broadcast: broadcast(),
  mosaic: mosaic(),
  sealed: sealed(),
};
