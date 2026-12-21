import { NoToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';
import { GlView } from './hero/view-gl.js';
import { Stage, softenShadows } from './stage/stage.js';
import { studioEnvironment } from './stage/studio.js';

/*
 * One renderer and one canvas for the whole page. The canvas is moved into whichever part of the page
 * needs it, so there is never more than one live 3D context, and none in the text sections.
 */
export class Graphics {
  constructor({ high }) {
    softenShadows(high ? 14 : 7);
    this.canvas = document.createElement('canvas');
    const renderer = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NoToneMapping; // brand colours must arrive on screen unchanged
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    this.renderer = renderer;
    this.density = high ? 2 : 1.6;
    const environment = studioEnvironment(renderer);
    this.hero = new GlView(renderer, environment, { high });
    this.stage = new Stage(renderer, environment, { high });
    this.host = null;
    this.times = [];
  }

  // Moves the canvas into `host`. Returns true if anything changed and a frame must be drawn.
  mount(host) {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (host === this.host && w === this.width && h === this.height) return false;
    if (host !== this.host) {
      this.host?.classList.remove('has-canvas');
      host.append(this.canvas);
      host.classList.add('has-canvas');
      host.querySelector('.frozen')?.remove();
      this.host = host;
    }
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.density));
    this.renderer.setSize(w, h, false);
    this.stage.resize(w, h);
    return true;
  }

  // Lowers the resolution when frames arrive too slowly. Call it just before `mount`, which applies the change.
  watch(dt) {
    if (dt > 0.25) return;
    this.times.push(dt);
    if (this.times.length < 45) return;
    const typical = this.times.sort((a, b) => a - b)[30];
    this.times = [];
    const { lowered } = this;
    this.lowered = null;
    if (lowered && typical > lowered.typical * 0.85) {
      // Fewer pixels made no difference, so something else sets the pace: a phone saving its battery, for example.
      this.capped = true;
      this.setDensity(lowered.density);
    } else if (typical > 0.03 && this.density > 0.8 && !this.capped) {
      this.lowered = { density: this.density, typical };
      this.setDensity(Math.max(0.8, Math.min(this.density, window.devicePixelRatio || 1) * 0.75));
    } else if (typical > 0.055) this.onslow?.();
  }

  setDensity(density) {
    this.density = density;
    this.width = 0; // the next `mount`, wherever it is, sizes the canvas and asks for a drawing
  }

  // Leaves a picture of the scene behind in `slot`, as it looks at `p`, while the live canvas is elsewhere.
  leave(slot, p, region) {
    const { stage, renderer } = this;
    const w = slot.clientWidth;
    const h = slot.clientHeight;
    if (!w || !h) return;
    const before = stage.region;
    stage.region = region;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.density));
    renderer.setSize(w, h, false);
    stage.resize(w, h);
    stage.pose(p);
    // copied in the same task, while the drawing is still in the buffer
    const picture = slot.querySelector('.frozen') || Object.assign(document.createElement('canvas'), { className: 'frozen' });
    picture.width = this.canvas.width;
    picture.height = this.canvas.height;
    picture.getContext('2d').drawImage(this.canvas, 0, 0);
    slot.append(picture);
    slot.p = p;
    stage.region = before;
    this.width = 0; // the live canvas has to be sized and drawn again
  }

  dispose() {
    this.canvas.remove();
    document.querySelectorAll('.frozen').forEach((picture) => picture.remove());
    this.renderer.dispose();
  }
}
