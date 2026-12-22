// Nested levels around one fixed point. Every level is modelled with its origin on the same target atom, so zooming is
// only a change of scale about the origin: the camera never moves far from (0, 0, 0) and nothing can jitter.
import { THREE, G } from './gfx.js';
import { CAM, FOV, viewHeight, logFade, track } from './scale.js';
import { buildForest } from './levels/forest.js';
import { buildBranch, buildShoot } from './levels/foliage.js';
import { buildLeaf } from './levels/leaf.js';
import { buildCell, buildChloroplast } from './levels/cell.js';
import { buildGranum, buildMembrane, buildMolecule } from './levels/membrane.js';

const um = 1e-6, nm = 1e-9, A = 1e-10;
// `unit` is the size of one model unit in metres. `alpha` says how strongly a level shows when the view is H metres high.
// Levels are drawn in this order, so the leaf surface (whose pore you look through) comes after the cells behind it.
export const LEVELS = [
  { id: 'forest', unit: 1, cov: 1, build: buildForest, alpha: H => logFade(1.0, 2.2, H) },
  { id: 'branch', unit: 1, build: buildBranch, alpha: H => logFade(16, 9, H) * logFade(.085, .15, H) },
  { id: 'shoot', unit: 1e-3, build: buildShoot, alpha: H => logFade(.44, .24, H) * logFade(1.0e-3, 1.7e-3, H) },
  { id: 'cell', unit: um, build: buildCell, alpha: H => logFade(520 * um, 330 * um, H) * logFade(1.9 * um, 3.4 * um, H) },
  { id: 'chloroplast', unit: um, build: buildChloroplast, alpha: H => logFade(100 * um, 70 * um, H) * logFade(.40 * um, .70 * um, H),
    tick: (g, H) => { g.userData.cut.value = .02 + 2.2 * logFade(5.6 * um, 11 * um, H); } },
  { id: 'leaf', unit: um, build: buildLeaf, alpha: H => logFade(9e-3, 5e-3, H) * (H > 44.6 * um ? 1 : 0) },
  { id: 'granum', unit: nm, cov: 1, build: buildGranum, alpha: H => logFade(1.15 * um, .72 * um, H) * logFade(20 * nm, 31 * nm, H),
    tick: (g, H) => { g.userData.cut.value = 262 * logFade(.55 * um, .9 * um, H); } },
  { id: 'membrane', unit: nm, build: buildMembrane, alpha: H => logFade(56 * nm, 33 * nm, H) * logFade(3.9 * nm, 5.0 * nm, H) },
  { id: 'molecule', unit: A, cov: 1, build: buildMolecule, alpha: H => logFade(7.2 * nm, 5.3 * nm, H),
    tick: (g, H, px) => { g.userData.cloud.value = logFade(10.5 * A, 5.6 * A, H); g.userData.env.uShrink.value = g.userData.cloud.value; g.userData.dim.value = logFade(5.4 * nm, 3.7 * nm, H); const u = g.userData.points.material.uniforms; u.uSize.value = Math.max(1.7, px / 330); u.uGain.value = .5; } },
];
// Camera framing by view size: shift right, shift up (fractions of the view), look-down angle and turn (radians).
const VIEW = [
  [150, 0, .10, .06, 0], [55, .0, .06, .02, 0], [12, -.04, 0, 0, 0], [2.5, -.03, .0, 0, 0], [.13, .0, -.02, .0, 0], [.018, 0, 0, .0, 0], [50 * um, 0, 0, 0, 0], [33 * um, 0, .27, .04, 0], [14 * um, 0, .16, .06, 0],
  [4.6 * um, 0, -.03, .10, -.05], [.62 * um, .0, -.02, .16, .10], [26 * nm, 0, 0, .12, .06], [2.85 * nm, .16, -.20, 0, 0], [.95 * nm, 0, 0, 0, 0], [.46 * nm, 0, 0, 0, 0]];
// Backdrop: top colour, bottom colour, by view height.
const SKY = [
  [150, .80, .85, .85, .66, .73, .71], [14, .70, .77, .76, .55, .64, .61], [3, .70, .77, .76, .52, .61, .58], [.9, .42, .52, .48, .25, .34, .29], [.12, .30, .40, .35, .16, .24, .19], [2e-3, .26, .36, .30, .14, .22, .16],
  [2e-4, .46, .60, .30, .30, .44, .18], [20 * um, .46, .60, .30, .28, .42, .17], [6 * um, .22, .36, .15, .10, .19, .07], [.6 * um, .07, .15, .09, .035, .09, .055], [26 * nm, .04, .10, .09, .02, .055, .05], [2.6 * nm, .022, .042, .046, .010, .020, .022], [.5 * nm, .012, .020, .024, .004, .008, .010]];

export class World {
  constructor(canvas, { quality = 1 } = {}) {
    this.quality = quality;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; // shaders write display colours directly
    this.camera = new THREE.PerspectiveCamera(FOV, 1, .02, 60); this.scene = new THREE.Scene(); this.pivot = new THREE.Group(); this.scene.add(this.pivot);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: quality < .5 ? 0 : 4 });
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = (frag, uniforms, blend) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, transparent: blend, blending: blend ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vUv; ' + frag }))); return s; };
    this.bgU = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, asp: { value: 1 } };
    this.bg = quad('uniform vec3 a,b; uniform float asp; void main(){ vec2 p=(vUv-vec2(.5,.56))*vec2(asp,1.); vec3 c=mix(b,a,smoothstep(0.,.9,vUv.y)); c*=1.16-.42*smoothstep(.1,1.05,length(p)); c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.; gl_FragColor=vec4(c,1.); }', this.bgU, false);
    this.coU = { t: { value: this.rt.texture }, k: { value: 1 }, cov: { value: 0 } };
    this.co = quad('uniform sampler2D t; uniform float k,cov; void main(){ vec4 c=texture2D(t,vUv); if(cov>.5) c.a=sqrt(c.a); /* alpha-to-coverage counts edge alpha twice */ c.rgb=min(c.rgb,vec3(1.)); vec2 q=vUv-.5; c.rgb*=1.-.55*dot(q,q)*.8; gl_FragColor=c*k; }', this.coU, true);
    this.levels = LEVELS.map(l => ({ ...l, group: null })); this.orbit = { x: 0, y: 0 };
  }
  resize(w, h, ratio) { this.w = w; this.h = h; this.aspect = w / h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); const pw = Math.floor(w * ratio), ph = Math.floor(h * ratio); this.rt.setSize(pw, ph); this.camera.aspect = this.aspect; if (this.aspect < .8) this.camera.setViewOffset(w, h, 0, h * .15, w, h); else this.camera.clearViewOffset(); /* portrait: keep the subject above the text */ this.camera.updateProjectionMatrix(); G.uPx.value = 1 / ph; this.ph = ph; }
  ensure(l) { if (!l.group) { l.group = l.build(this.quality); l.group.visible = false; this.pivot.add(l.group); } return l.group; }
  /** Draw the view for short-side size s (metres). The picture depends only on s, the orbit and the clock. */
  render(s, time = 0) {
    const H = this.H = viewHeight(s, this.aspect), r = this.renderer, [px, py, pitch, yaw] = track(VIEW, s), k = s / H; G.uTime.value = time;
    this.camera.position.set(px * k, py * k, CAM); this.pivot.rotation.set(pitch + this.orbit.x, yaw + this.orbit.y, 0);
    const c = track(SKY, H); this.bgU.a.value.set(c[0], c[1], c[2]); this.bgU.b.value.set(c[3], c[4], c[5]); this.bgU.asp.value = this.aspect;
    r.setRenderTarget(null); r.render(this.bg, this.flat); this.drawn = [];
    for (const l of this.levels) {
      const a = l.alpha(H); if (a < .004) continue; const g = this.ensure(l), scale = l.unit / H; this.drawn.push([l.id, a]);
      g.visible = true; g.scale.setScalar(scale); g.userData.env.uScale.value = scale; if (l.tick) l.tick(g, H, this.ph);
      r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.camera); g.visible = false;
      this.coU.k.value = a; this.coU.cov.value = l.cov && this.rt.samples ? 1 : 0; r.setRenderTarget(null); r.render(this.co, this.flat);
    }
  }
  /** Where a point given in metres from the target lands on screen, in CSS pixels. Used by the scale-bar tests. */
  project(p) { // p is relative to the target
    this.pivot.updateMatrixWorld(true); this.camera.updateMatrixWorld(true); const v = new THREE.Vector3(...p).divideScalar(this.H).applyMatrix4(this.pivot.matrixWorld).project(this.camera); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
}
