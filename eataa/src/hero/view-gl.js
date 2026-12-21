import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, ShadowMaterial, ShapeUtils, Vector2,
} from 'three';
import { flatten, outline } from '../type/letters.js';
import { barGeometry, chevronGeometry } from '../stage/chevron.js';

const U = 100; // CSS pixels per world unit
const FOV = 17;
const INK = new Color('#141B3D');
const SIDE = new Color('#41579a');

// A letter as a solid block. Rebuilt in place whenever its height changes.
class LetterMesh {
  constructor(letter, material, depth) {
    this.key = letter.set + letter.char;
    this.depth = depth;
    const contours = this.contours(letter, 1.5);
    const edges = contours.reduce((n, c) => n + c.length, 0);
    // the number of points shifts a little with the height, so leave room
    this.capacity = Math.ceil((edges * 15 + 24) * 1.4);
    const g = new BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const attribute = new BufferAttribute(new Float32Array(this.capacity * 3), 3);
      attribute.setUsage(DynamicDrawUsage);
      g.setAttribute(name, attribute);
    }
    this.mesh = new Mesh(g, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.last = -1;
  }

  contours(letter, h) {
    return flatten(outline(letter.set, letter.char, h), 5);
  }

  update(letter, height) {
    this.mesh.position.set(letter.left / U, (height - letter.base) / U, 0);
    const h = letter.h / letter.cap;
    if (Math.abs(h - this.last) < 0.0008 && this.cap === letter.cap) return;
    this.last = h;
    this.cap = letter.cap;
    const k = letter.cap / U;
    const contours = this.contours(letter, h);
    const { position, normal, color } = this.mesh.geometry.attributes;
    const P = position.array;
    const N = normal.array;
    const C = color.array;
    let n = 0;
    const push = (x, y, z, nx, ny, nz) => {
      P[n] = x; P[n + 1] = y; P[n + 2] = z;
      N[n] = nx; N[n + 1] = ny; N[n + 2] = nz;
      const c = nz > 0.5 ? INK : SIDE;
      C[n] = c.r; C[n + 1] = c.g; C[n + 2] = c.b;
      n += 3;
    };
    const D = this.depth;
    const B = Math.min(0.022, k * 0.03); // bevel
    const inner = [];
    for (const c of contours) {
      const m = c.length;
      const area = c.reduce((s, p, i) => s + p[0] * c[(i + 1) % m][1] - c[(i + 1) % m][0] * p[1], 0);
      const outerSign = c === contours[0] ? Math.sign(area) : Math.sign(area);
      const hole = c !== contours[0];
      const dir = hole ? -outerSign : outerSign; // +1: material lies to the left of travel
      const normals = c.map((p, i) => {
        const q = c[(i + 1) % m];
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const len = Math.hypot(dx, dy) || 1;
        return [(dy / len) * dir, (-dx / len) * dir];
      });
      const inset = c.map((p, i) => {
        const a = normals[(i + m - 1) % m];
        const b = normals[i];
        let mx = a[0] + b[0];
        let my = a[1] + b[1];
        const dot = Math.max(0.35, (mx * mx + my * my) / 2);
        mx /= dot;
        my /= dot;
        return new Vector2(p[0] * k - mx * B, p[1] * k - my * B);
      });
      inner.push(inset);
      const S = Math.SQRT1_2;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m;
        const [nx, ny] = normals[i];
        const ax = c[i][0] * k, ay = c[i][1] * k, bx = c[j][0] * k, by = c[j][1] * k;
        const flip = dir < 0;
        const quad = (p1, p2, p3, p4, x, y, z) => {
          const order = flip ? [p1, p3, p2, p1, p4, p3] : [p1, p2, p3, p1, p3, p4];
          for (const v of order) push(v[0], v[1], v[2], x, y, z);
        };
        quad([ax, ay, 0], [bx, by, 0], [bx, by, D - B], [ax, ay, D - B], nx, ny, 0);
        quad([ax, ay, D - B], [bx, by, D - B], [inset[j].x, inset[j].y, D], [inset[i].x, inset[i].y, D], nx * S, ny * S, S);
      }
    }
    const shape = inner[0];
    const holes = inner.slice(1);
    const faces = ShapeUtils.triangulateShape(shape, holes);
    const all = shape.concat(...holes);
    for (const f of faces) {
      if (n + 9 > P.length) break;
      const [a, b, c] = f.map((i) => all[i]);
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      for (const v of area > 0 ? [a, b, c] : [a, c, b]) push(v.x, v.y, D, 0, 0, 1);
    }
    this.mesh.geometry.setDrawRange(0, n / 3);
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
  }
}

export class GlView {
  constructor(renderer, environment, { high = true } = {}) {
    this.renderer = renderer;
    this.high = high;
    const scene = new Scene();
    scene.environment = environment;
    scene.environmentIntensity = 0.42;
    this.scene = scene;
    this.camera = new PerspectiveCamera(FOV, 1, 1, 200);

    const key = new DirectionalLight('#ffffff', 1.62);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(high ? 2048 : 1024);
    key.shadow.radius = high ? 7 : 4;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    this.key = key;
    scene.add(key, key.target);
    const bounce = new HemisphereLight('#ffffff', '#b9c4f2', 0.62);
    bounce.position.set(0, 1, 0.6);
    scene.add(bounce);

    const wall = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ color: '#2b3f96', opacity: 0.36 }));
    wall.receiveShadow = true;
    scene.add(wall);

    const paint = (colour, extra) => new MeshPhysicalMaterial({ color: colour, roughness: 0.46, specularIntensity: 0.4, clearcoat: 0.12, clearcoatRoughness: 0.3, ...extra });
    this.ink = paint('#ffffff', { vertexColors: true, roughness: 0.7, clearcoat: 0, specularIntensity: 0.25 });
    this.materials = { navy: paint('#374C83'), orchid: paint('#EE6BC9') };
    this.letterGroup = new Group();
    scene.add(this.letterGroup);
    this.letters = [];

    this.bars = [0, 1, 2, 3].map((i) => {
      const geometry = barGeometry({ depth: 0.96, bevel: 0.1, segments: high ? 14 : 8, bevelSegments: high ? 10 : 6 });
      const mesh = new Mesh(geometry, this.materials[i < 2 ? 'navy' : 'orchid']);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.x = Float32Array.from(geometry.attributes.position.array);
      scene.add(mesh);
      return mesh;
    });
    const small = chevronGeometry({ depth: 1.6, bevel: 0.44, segments: 12, bevelSegments: 7, arm: 2.72, radius: 0.49 });
    this.small = ['navy', 'orchid'].map((c) => {
      const mesh = new Mesh(small, this.materials[c]);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    });
    this.small[1].rotation.z = Math.PI;
    this.pointer = new Vector2();
  }

  // How much bigger something at depth z appears, compared with the page itself.
  scaleAt(z) {
    return this.distance / (this.distance - z);
  }

  resize(g) {
    this.g = g;
    const h = g.height / U;
    this.distance = h / 2 / Math.tan((FOV * Math.PI) / 360);
    this.camera.aspect = g.width / g.height;
    this.camera.updateProjectionMatrix();
    const cx = g.width / 2 / U;
    const cy = g.height / 2 / U;
    this.key.position.set(cx - 5.5, cy + 9, 15);
    this.key.target.position.set(cx, cy, 0);
    const r = Math.max(g.width, g.height) / U / 2 + 1.5;
    Object.assign(this.key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.depth = g.phone ? 0.16 : 0.34;
    this.letterGroup.clear();
    this.letters.forEach((l) => l.mesh.geometry.dispose());
    this.letters = [];
  }

  draw(model) {
    const g = model.g;
    if (!g) return;
    if (g !== this.g) this.resize(g);
    if (this.letters.length !== model.letters.length) {
      this.letters = model.letters.map((l) => new LetterMesh(l, this.ink, this.depth));
      this.letters.forEach((l) => this.letterGroup.add(l.mesh));
    }
    model.letters.forEach((l, i) => this.letters[i].update(l, g.height));
    // the front of the letters, not their back, lines up with the page margins
    const front = 1 / this.scaleAt(this.depth);
    this.letterGroup.scale.set(front, front, 1);
    this.letterGroup.position.set((g.width / 2 / U) * (1 - front), (g.height / 2 / U) * (1 - front), 0);

    const T = g.mark.size;
    model.slabs.forEach((s, i) => {
      const mesh = this.bars[i];
      const rest = mesh.userData.x;
      const { position } = mesh.geometry.attributes;
      const stretch = s.w / s.h / 2 - 1; // the bar is built two thicknesses long
      for (let v = 0; v < rest.length; v += 3) position.array[v] = rest[v] + Math.sign(rest[v]) * stretch;
      position.needsUpdate = true;
      const k = s.h / U;
      const thick = Math.min(k, 0.95);
      const dockZ = thick * (0.52 + s.z * 0.98 + (i % 2) * 0.012);
      const pileZ = thick * 0.5 + 0.04 + (3 - i) * 0.02;
      const settled = Math.min(1, Math.max(0, s.t));
      const z = pileZ + (dockZ - pileZ) * settled + s.tilt * 2.2 + (s.drag ? 0.5 : 0);
      // the front face lands exactly on the model's page coordinates, whatever its depth
      const near = 1 / this.scaleAt(z + thick * 0.48);
      mesh.scale.set(k * near, k * near, thick);
      mesh.position.set((g.width / 2 + (s.x - g.width / 2) * near) / U, (g.height / 2 - (s.y - g.height / 2) * near) / U, z);
      mesh.rotation.set(s.tilt * 0.5, s.tilt * (i % 2 ? -0.35 : 0.35), -s.angle);
    });
    this.small.forEach((mesh, i) => {
      const k = Math.max(0, model.small) * 0.344 * T;
      mesh.visible = k > 0.5;
      mesh.scale.setScalar(k / U || 0.0001);
      const side = i ? 1 : -1;
      const z = (i ? 1.35 : 0.5) * (T / U);
      const near = 1 / this.scaleAt(z);
      const x = g.mark.x + side * 1.615 * T - g.width / 2;
      const y = g.mark.y + (i ? -0.293 : 0.236) * T - g.height / 2;
      mesh.position.set((g.width / 2 + x * near) / U, (g.height / 2 - y * near) / U, z);
    });

    const cx = g.width / 2 / U;
    const cy = g.height / 2 / U;
    const shake = model.thud * Math.sin(model.time * 70) * 0.035;
    this.camera.position.set(cx + this.pointer.x * 0.5, cy + this.pointer.y * 0.35 + shake, this.distance);
    this.camera.lookAt(cx, cy + shake, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
