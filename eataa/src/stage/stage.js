import {
  Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Mesh,
  MeshPhysicalMaterial, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster, Scene, ShaderChunk, ShadowMaterial, SphereGeometry,
  Vector2, Vector3,
} from 'three';
import { armAt } from '../hero/model.js';
import { barGeometry, chevronGeometry } from './chevron.js';
import { COUNT, FORMATIONS, WOVEN } from './formations.js';

const { clamp, lerp } = MathUtils;
const FOV = 24;
const smooth = (t) => t * t * (3 - 2 * t);

// Wider, smoother shadow edges than three's default five samples.
export function softenShadows(samples) {
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  const taps = Array.from({ length: samples }, (_, i) => `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, ${samples}, phi ) * radius, shadowCoord.z ) )`);
  const pattern = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
  if (pattern.test(chunk)) ShaderChunk.shadowmap_pars_fragment = chunk.replace(pattern, `shadow = ( ${taps.join(' +\n')} ) / ${samples}.0;`);
}

/*
 * Each shot is a formation, a camera and the light that bounces off the page behind it.
 * `tilt` 0 looks straight at the page; a larger tilt lays the page down into a floor.
 * `fit` is how many world units must be visible across and down inside the region the shot is given;
 * `full` replaces it where the subject may not run off the screen.
 */
export const SHOTS = [
  { name: 'scatter', formation: 'scatter', tilt: 0.1, turn: 0, fit: [21, 12], target: [0, 0, 0], loose: 1, ground: '#c9cfe6', shadow: '#1c2c70', depth: 0.2 },
  { name: 'uneven', formation: 'uneven', tilt: 1.2, turn: 0.42, fit: [13.2, 9.4], full: [13.2, 11], target: [0, 0, 2.9], loose: 0, ground: '#DCE4F8', shadow: '#1c2c70', depth: 0.42 },
  { name: 'level', formation: 'level', tilt: 1.16, turn: 0.5, fit: [13.2, 9.4], full: [13.2, 11], target: [0, 0, 2.3], loose: 0, ground: '#DCE4F8', shadow: '#1c2c70', depth: 0.42 },
  { name: 'files', formation: 'files', tilt: 0.86, turn: -0.42, fit: [14.6, 10.6], full: [17.6, 12], target: [0, 0, 0], loose: 0, ground: '#374C83', shadow: '#0b1436', depth: 0.55 },
  { name: 'crowd', formation: 'crowd', tilt: 1.06, turn: 0, fit: [15, 5.6], full: [20.4, 10], target: [0, 1.2, 0.3], loose: 0, ground: '#EE6BC9', shadow: '#7c1060', depth: 0.5 },
  { name: 'broadcast', formation: 'broadcast', tilt: 0.66, turn: 0.3, fit: [15.4, 11], full: [17.4, 13.6], target: [0, 0, 0], loose: 0, ground: '#FBDDF3', shadow: '#8a2a75', depth: 0.38 },
  { name: 'mosaic', formation: 'mosaic', tilt: 0, turn: 0, fit: [9.6, 9.4], target: [0, 0, 0], loose: 0, ground: '#dfe3f3', shadow: '#1c2c70', depth: 0.36 },
  { name: 'mark', formation: 'sealed', tilt: 0, turn: 0, fit: [9.6, 9.4], target: [0, 0, 0], loose: 0, ground: '#dfe3f3', shadow: '#1c2c70', depth: 0.36 },
];

export class Stage {
  constructor(renderer, environment, { high = true } = {}) {
    this.renderer = renderer;
    this.high = high;
    this.p = 0;
    this.targetP = 0;
    this.time = 0;
    this.energy = 1; // ambient movement; fades away when nobody is scrolling or pointing
    this.quiet = 0;
    this.pointer = new Vector2(0, 0);
    this.pointerSmooth = new Vector2(0, 0);
    this.pointerActive = 0;
    this.full = false;
    this.region = null; // (shot index) => { x, y, w, h } in canvas pixels

    const scene = new Scene();
    scene.environment = environment;
    scene.environmentIntensity = 0.42;
    // light bouncing back off whatever colour the page is at that moment
    this.bounce = new HemisphereLight('#ffffff', '#8f5fb0', 0.78);
    this.bounce.position.set(0, 0, 1);
    scene.add(this.bounce);
    this.grounds = SHOTS.map((shot) => new Color(shot.ground));
    this.scene = scene;
    this.camera = new PerspectiveCamera(FOV, 1, 1, 120);

    const key = new DirectionalLight('#ffffff', 1.5);
    key.position.set(-6, 8, 16);
    key.castShadow = true;
    const size = high ? 2048 : 1024;
    key.shadow.mapSize.set(size, size);
    Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
    key.shadow.radius = high ? 9 : 4;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    this.key = key;
    scene.add(key);

    this.world = new Group();
    scene.add(this.world);

    this.shadows = SHOTS.map((shot) => new Color(shot.shadow));
    this.floorMaterial = new ShadowMaterial({ opacity: 0.4 });
    const floor = new Mesh(new PlaneGeometry(80, 80), this.floorMaterial);
    floor.receiveShadow = true;
    floor.position.z = -0.01;
    this.floor = floor;
    this.world.add(floor);

    this.buildInstances();
    this.buildMark();
    this.raycaster = new Raycaster();
    this.plane = new Plane(new Vector3(0, 0, 1), 0);
    this.hit = new Vector3(99, 99, 0);
    this.hitSmooth = new Vector3(99, 99, 0);
  }

  material(colour, extra) {
    return new MeshPhysicalMaterial({ color: colour, roughness: 0.46, metalness: 0, specularIntensity: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.3, ...extra });
  }

  buildInstances() {
    const { high } = this;
    const geometry = chevronGeometry({ depth: 1, bevel: 0.2, segments: high ? 5 : 3, bevelSegments: high ? 3 : 2 });
    const white = this.material('#ffffff');
    this.items = new InstancedMesh(geometry, white, COUNT);
    this.heads = new InstancedMesh(new SphereGeometry(1, high ? 20 : 12, high ? 14 : 8), white, COUNT);
    for (const mesh of [this.items, this.heads]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(COUNT * 3).fill(1), 3);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.world.add(mesh);
    }
    const rand = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
    this.seeds = Array.from({ length: COUNT }, (_, i) => ({ delay: rand(i), lift: rand(i + 500), spin: rand(i + 900) - 0.5 }));
  }

  // The solid logo that the woven one closes into at the very end.
  buildMark() {
    const { high } = this;
    const paint = { navy: this.material('#374C83', { clearcoat: 0.12, specularIntensity: 0.4 }), orchid: this.material('#EE6BC9', { clearcoat: 0.12, specularIntensity: 0.4 }) };
    this.mark = new Group();
    const add = (geometry, colour) => {
      const mesh = new Mesh(geometry, paint[colour]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.mark.add(mesh);
      return mesh;
    };
    this.bar = barGeometry({ depth: 1, bevel: 0.1, segments: high ? 14 : 8, bevelSegments: high ? 10 : 6 });
    this.barX = Float32Array.from(this.bar.attributes.position.array);
    this.arms = [0, 1, 2, 3].map((i) => add(this.bar, i < 2 ? 'navy' : 'orchid'));
    const small = chevronGeometry({ depth: 1.2, bevel: 0.44, segments: 12, bevelSegments: 7, arm: 2.72, radius: 0.49 });
    this.tips = ['navy', 'orchid'].map((colour) => add(small, colour));
    this.tips[1].rotation.z = Math.PI;
    this.world.add(this.mark);
  }

  // t 0 is the woven logo, 1 the solid one. The arms grow out from the corner they share.
  drawMark(t) {
    this.mark.visible = t > 0.001;
    if (!this.mark.visible) return;
    const T = WOVEN;
    const thick = 0.8;
    const grown = smooth(clamp(t / 0.7, 0, 1));
    const born = smooth(clamp(t / 0.16, 0, 1));
    const length = 1 + 1.684 * grown;
    const { position } = this.bar.attributes;
    for (let v = 0; v < this.barX.length; v += 3) position.array[v] = this.barX[v] + Math.sign(this.barX[v]) * (length / 2 - 1);
    position.needsUpdate = true;
    this.arms.forEach((mesh, i) => {
      const arm = armAt(i, length);
      mesh.position.set(arm.x * T, -arm.y * T, 0.44 + arm.z * 0.83);
      mesh.rotation.z = -arm.angle;
      mesh.scale.set(T * born, T * born, thick * born);
    });
    const k = clamp((t - 0.72) / 0.28, 0, 1);
    const pop = k * (1 + Math.sin(k * Math.PI) * 0.35) * 0.344 * T;
    this.tips.forEach((mesh, i) => {
      mesh.position.set((i ? 1 : -1) * 1.615 * T, (i ? 0.293 : -0.236) * T, i ? 1.3 : 0.47);
      mesh.scale.setScalar(Math.max(pop, 0.0001));
    });
  }

  // Draws the scene as it stands at `p` without disturbing what it was doing.
  pose(p) {
    const { p: now, targetP } = this;
    this.p = this.targetP = p;
    this.frame(0);
    Object.assign(this, { p: now, targetP });
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
  }

  stir() {
    this.quiet = 0;
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
    this.pointerActive = 1;
    this.quiet = 0;
  }

  // Draws one frame. Returns false once everything has come to rest.
  frame(dt) {
    dt = Math.min(dt, 0.05);
    this.quiet += dt;
    this.energy += ((this.quiet < 2.6 ? 1 : 0) - this.energy) * (1 - Math.exp(-dt * 2.2));
    this.time += dt * this.energy;
    this.p += (this.targetP - this.p) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.targetP - this.p) < 0.0005) this.p = this.targetP;
    this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-dt * 5));

    const last = SHOTS.length - 1;
    const p = clamp(this.p, 0, last);
    const i = Math.min(Math.floor(p), last - 1);
    const t = clamp(p - i, 0, 1);
    const a = SHOTS[i];
    const b = SHOTS[i + 1];
    const e = smooth(t);
    const mix = (key) => lerp(a[key], b[key], e);

    this.bounce.groundColor.lerpColors(this.grounds[i], this.grounds[i + 1], e);
    this.floorMaterial.color.lerpColors(this.shadows[i], this.shadows[i + 1], e);
    this.floorMaterial.opacity = mix('depth');

    // the loose pieces cast shadows further out than anything that follows
    const reach = lerp(15.5, 11, clamp(p, 0, 1));
    if (this.reach !== reach) {
      this.reach = reach;
      Object.assign(this.key.shadow.camera, { left: -reach, right: reach });
      this.key.shadow.camera.updateProjectionMatrix();
    }

    // camera
    const tilt = mix('tilt') - this.pointerSmooth.y * 0.05;
    const from = this.region(i);
    const to = this.region(i + 1);
    const box = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), w: lerp(from.w, to.w, e), h: lerp(from.h, to.h, e) };
    // pixels per world unit that make both dimensions fit, then the distance that gives them
    const fitA = (this.full && a.full) || a.fit;
    const fitB = (this.full && b.full) || b.fit;
    const scale = Math.min(box.w / lerp(fitA[0], fitB[0], e), box.h / lerp(fitA[1], fitB[1], e));
    const dist = this.height / (2 * scale * Math.tan((FOV * Math.PI) / 360));
    const target = [0, 1, 2].map((n) => lerp(a.target[n], b.target[n], e));
    this.camera.position.set(target[0] + this.pointerSmooth.x * 0.5, target[1] - Math.sin(tilt) * dist, target[2] + Math.cos(tilt) * dist);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target[0], target[1], target[2]);
    this.camera.setViewOffset(this.width, this.height, this.width / 2 - box.x - box.w / 2, this.height / 2 - box.y - box.h / 2, this.width, this.height);
    this.camera.updateProjectionMatrix();
    this.world.rotation.z = mix('turn') + this.pointerSmooth.x * 0.06 * Math.min(1, p);

    // pointer on the floor, in world-group space
    this.raycaster.setFromCamera(this.pointerSmooth, this.camera);
    if (this.raycaster.ray.intersectPlane(this.plane, this.hit)) {
      this.hit.applyAxisAngle(new Vector3(0, 0, 1), -this.world.rotation.z);
      this.hitSmooth.lerp(this.hit, 1 - Math.exp(-dt * 8));
    }

    this.updateItems(i, t);
    this.drawMark(clamp(p - (last - 1), 0, 1));
    this.renderer.render(this.scene, this.camera);
    return this.p !== this.targetP || this.energy > 0.02 || this.pointerSmooth.distanceTo(this.pointer) > 0.002;
  }

  updateItems(i, t) {
    const A = FORMATIONS[SHOTS[i].formation];
    const B = FORMATIONS[SHOTS[i + 1].formation];
    const items = this.items;
    const heads = this.heads;
    const M = (this._m ||= new Matrix4());
    const P = (this._p ||= new Vector3());
    const Q = (this._q ||= new Quaternion());
    const S = (this._s ||= new Vector3());
    const C = (this._c ||= new Color());
    const spin = (this._spin ||= new Quaternion());
    const axis = (this._axis ||= new Vector3(0, 0, 1));
    const up = (this._up ||= new Vector3());
    const loose = lerp(SHOTS[i].loose, SHOTS[i + 1].loose, t);
    const wave = (name) => (SHOTS[i].name === name ? 1 - t : SHOTS[i + 1].name === name ? t : 0);
    const sea = wave('broadcast');
    const people = wave('crowd');
    const sealing = SHOTS[i + 1].name === 'mark';
    for (let n = 0; n < COUNT; n++) {
      const a = A[n];
      const b = B[n];
      const seed = this.seeds[n];
      // woven pieces go as the solid arm, growing from its corner, reaches them
      const side = n < COUNT / 2 ? 1 : -1;
      const reach = sealing ? Math.hypot(a.p.x - 1.35 * side, a.p.y + 0.486 * side) / 5 : 0;
      const u = smooth(sealing ? clamp((t - 0.05 - 0.43 * reach) / 0.16, 0, 1) : clamp((t - seed.delay * 0.42) / 0.58, 0, 1));
      const arc = sealing ? 0 : Math.sin(u * Math.PI);
      P.lerpVectors(a.p, b.p, u);
      P.z += arc * (1.2 + seed.lift * 3.2) * (this.calm && i === 1 ? 0.1 : 1); // calm: words right above the towers
      Q.slerpQuaternions(a.q, b.q, u);
      if (arc > 0.001) Q.multiply(spin.setFromAxisAngle(axis, arc * seed.spin * 2.4));
      S.lerpVectors(a.s, b.s, u);
      if (loose > 0.001) {
        P.z += Math.sin(this.time * 0.7 + n) * 0.35 * loose;
        P.y += Math.cos(this.time * 0.5 + n * 1.7) * 0.25 * loose;
        Q.multiply(spin.setFromAxisAngle(axis, Math.sin(this.time * 0.4 + n) * 0.4 * loose));
      }
      const dx = P.x - this.hitSmooth.x;
      const dy = P.y - this.hitSmooth.y;
      const near = Math.exp(-(dx * dx + dy * dy) / 3.2) * this.pointerActive * (1 - loose) * (1 - arc);
      if (sea > 0.01) {
        const d = Math.hypot(P.x, P.y);
        P.z += Math.max(0, Math.sin(d * 1.15 - this.time * 2.6)) * 0.62 * sea;
      }
      P.z += near * (people > 0.5 ? 0.45 : 0.6);
      M.compose(P, Q, S);
      items.setMatrixAt(n, M);
      C.lerpColors(a.colour, b.colour, clamp((u - 0.42) * 6, 0, 1));
      items.instanceColor.setXYZ(n, C.r, C.g, C.b);
      const head = lerp(a.head, b.head, u);
      up.set(1, 0, 0).applyQuaternion(Q);
      P.addScaledVector(up, S.x * (1.14 + 0.72));
      S.setScalar(Math.max(head, 0.0001));
      M.compose(P, Q, S);
      heads.setMatrixAt(n, M);
      heads.instanceColor.setXYZ(n, C.r, C.g, C.b);
    }
    items.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    items.instanceColor.needsUpdate = heads.instanceColor.needsUpdate = true;
  }
}
