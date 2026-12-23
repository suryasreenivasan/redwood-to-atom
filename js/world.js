// Nested levels around one fixed point. Every level is modelled with its origin on the same target atom, so zooming is
// only a change of scale about the origin: the camera never moves far from (0, 0, 0) and nothing can jitter.
import { THREE, G, V, prime, whole, settled } from './gfx.js';
import { CAM, FOV, viewHeight, logFade, smooth, track } from './scale.js';
import { Post, BAKE_TX, BAKE_TY } from './post.js';
import { buildForest } from './levels/forest.js';
import { buildBranch, buildShoot, HERO_ANGLE } from './levels/foliage.js';
import { buildLeaf, DEPTH } from './levels/leaf.js';
import { buildCell, buildChloroplast } from './levels/cell.js';
import { buildGranum, buildMembrane, buildMolecule } from './levels/membrane.js';

const um = 1e-6, nm = 1e-9, A = 1e-10, OPEN = new THREE.Vector2(-2, -1);
const SKYMAP = 1024, SKYGAIN = 1.12; // size of the sky shadow maps, and how much brighter an open sky is than the average light under trees
/** Evenly spread numbers from 0 to 1 that stay even however many are used. */
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
// `unit` is the size of one model unit in metres. `alpha` says how strongly a level shows when the view is H metres high.
// Levels are drawn in this order, so the leaf surface (whose pore you look through) comes after the cells behind it.
// `sun` points at the light; `shade` gives the half-widths (in units) of the sharp and the wide shadow map.
export const LEVELS = [
  { id: 'forest', unit: 1, build: buildForest, alpha: H => logFade(1.5, 2.5, H), sun: [-.55, .62, -.56], shade: [15, 175], wide: 1, ao: .75, R: .035, shafts: H => 1.7 * logFade(1.2, 5, H) * (1 - .30 * logFade(60, 140, H)), dof: H => .010 * logFade(9, 2.4, H),
    tick: (g, H) => { g.userData.nearK.value = logFade(10, 16, H); g.userData.env.uHaze.value = .85 + 1.0 * logFade(120, 34, H); }, open: g => { g.userData.nearK.value = 1; } },
  { id: 'branch', unit: 1, build: buildBranch, alpha: H => logFade(16, 9, H) * logFade(.15, .21, H), sun: [-.55, .62, -.56], shade: [.32, 3.4], wide: 1, ao: .8, R: .05, dof: H => .012 * logFade(3, .5, H) },
  { id: 'shoot', unit: 1e-3, build: buildShoot, alpha: H => logFade(.30, .21, H) * logFade(1.0e-3, 1.7e-3, H), sun: [-.58, .70, -.16], shade: [16, 120], ao: .9, R: .06, dof: H => .016 + .012 * logFade(.1, .02, H) },
  { id: 'cell', unit: um, build: buildCell, alpha: H => logFade(520 * um, 330 * um, H) * logFade(1.9 * um, 3.4 * um, H), sun: [-.35, .80, .30], shade: [12, 75], ao: .7, R: .07, dof: H => .022 },
  { id: 'chloroplast', unit: um, build: buildChloroplast, alpha: H => logFade(100 * um, 70 * um, H) * logFade(.40 * um, .70 * um, H), sun: [-.35, .72, .60], shade: [.75, 3.1], ao: 1, R: .05,
    tick: (g, H) => { const c = g.userData.cut.value = .02 + 2.2 * logFade(5.6 * um, 11 * um, H); g.children.forEach((x, i) => { if (i > 1) x.visible = c < 1.9; }); }, open: g => { g.userData.cut.value = .02; } },
  { id: 'leaf', unit: um, build: buildLeaf, alpha: H => logFade(9e-3, 5e-3, H) * (H > 44.6 * um ? 1 : 0), sun: [-.60, .70, .36], shade: [34, 62], ao: .8, R: .05, dof: H => .007 * logFade(400 * um, 150 * um, H) },
  { id: 'granum', unit: nm, build: buildGranum, alpha: H => logFade(1.15 * um, .72 * um, H) * logFade(26 * nm, 36 * nm, H), sun: [-.35, .72, .60], shade: [260, 900], ao: .9, R: .05,
    tick: (g, H, px, s) => { g.userData.cut.value = 262 * logFade(.55 * um, .9 * um, s); }, open: g => { g.userData.cut.value = 0; } },
  { id: 'membrane', unit: nm, build: buildMembrane, alpha: H => logFade(56 * nm, 37 * nm, H) * logFade(3.9 * nm, 5.0 * nm, H), sun: [-.40, .62, .68], shade: [9, 48], ao: 1, R: .07, dof: H => .008 },
  { id: 'molecule', unit: A, build: buildMolecule, alpha: H => logFade(7.2 * nm, 5.3 * nm, H), sun: [-.40, .62, .68], shade: [14, 40], ao: 1, R: .06, fade: H => 1 - logFade(10.5 * A, 5.6 * A, H),
    tick: (g, H, px, s) => { g.userData.cloud.value = logFade(10.5 * A, 5.6 * A, s); g.userData.env.uShrink.value = g.userData.cloud.value; g.userData.dim.value = logFade(5.4 * nm, 3.7 * nm, H); g.userData.points.visible = g.userData.halo.visible = g.userData.cloud.value > .002; const u = g.userData.points.material.uniforms; u.uSize.value = Math.max(1.7, px / 330); u.uGain.value = .62; const h = g.userData.halo.material.uniforms; h.uSize.value = px / 17; h.uGain.value = .012 / g.userData.dots; } },
];
// Camera framing by view size: shift right, shift up (fractions of the view), look-down angle and turn (radians).
const VIEW = [
  [150, 0, .10, .06, 0], [55, .0, .06, .02, 0], [12, -.04, 0, 0, 0], [2.5, -.03, .0, 0, 0], [.13, .0, -.02, .0, 0], [.018, 0, 0, .0, 0], [50 * um, 0, 0, 0, 0], [33 * um, 0, .27, .04, 0], [14 * um, 0, .16, .06, 0],
  [4.6 * um, 0, -.03, .10, -.05], [.62 * um, .0, -.02, .16, .10], [26 * nm, 0, 0, .12, .06], [2.85 * nm, .16, -.20, 0, 0], [.95 * nm, 0, 0, 0, 0], [.46 * nm, 0, 0, 0, 0]];
// Backdrop by view height: top colour, bottom colour, then the glow of the hidden sun (x, y, tightness, strength).
const SKY = [
  [150, .57, .67, .72, .43, .50, .48, .33, .84, 4.2, .26], [42, .61, .69, .68, .41, .49, .43, .32, .86, 3.4, .26], [14, .56, .65, .60, .37, .46, .38, .28, .90, 3.6, .24], [3, .50, .62, .54, .30, .41, .31, .25, .92, 3, .20], [.9, .38, .48, .38, .20, .29, .20, .25, .92, 2.4, .16], [.12, .27, .36, .26, .12, .19, .12, .25, .92, 2.4, .10], [2e-3, .24, .33, .24, .11, .18, .12, .25, .92, 2.4, .06],
  [1.6e-4, .20, .29, .15, .10, .17, .07, .4, .9, 2, .0], [60 * um, .56, .70, .36, .30, .45, .16, .42, .80, 1.7, .14], [18 * um, .58, .71, .38, .29, .44, .16, .42, .78, 1.7, .16], [5 * um, .40, .54, .27, .17, .29, .11, .4, .8, 1.8, .08], [1.6 * um, .26, .38, .20, .12, .21, .09, .4, .9, 2, 0], [.55 * um, .15, .25, .15, .07, .14, .08, .4, .9, 2, 0], [26 * nm, .04, .10, .09, .02, .055, .05, .4, .9, 2, 0], [2.6 * nm, .060, .115, .118, .022, .046, .050, .36, .72, 2.2, .045], [1.1 * nm, .040, .078, .084, .014, .030, .034, .36, .72, 2.2, .03], [.5 * nm, .012, .020, .024, .004, .008, .010, .4, .9, 2, 0]];

export class World {
  constructor(canvas, { quality = 1, fx = 2 } = {}) {
    this.quality = quality; this.fx = fx;            // fx 2: everything. 1: no depth of field. 0: no contact shade or shafts either
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; // shaders write display colours directly
    prime(r);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, .02, 60); this.scene = new THREE.Scene(); this.pivot = new THREE.Group(); this.scene.add(this.pivot);
    this.post = new Post(r, quality < .5 ? 0 : 4); this.rt = this.post.rt;
    this.levels = LEVELS.map(l => ({ ...l, group: null })); this.orbit = { x: 0, y: 0 };
  }
  resize(w, h, ratio) { this.w = w; this.h = h; this.aspect = w / h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); const pw = Math.floor(w * ratio), ph = Math.floor(h * ratio); this.post.size(pw, ph); this.camera.aspect = this.aspect; this.tall = this.aspect < .8; if (this.tall) this.camera.setViewOffset(w, h, 0, h * .15, w, h); else this.camera.clearViewOffset(); /* portrait: keep the subject above the text */ this.camera.updateProjectionMatrix(); this.pw = pw; this.ph = ph; this.lens(ph, this.aspect); }
  lens(ph, aspect) { G.uPx.value = 1 / ph; G.uAsp.value = aspect; }
  /** Put a freshly built level in the scene. All its shaders start compiling at once; `finish` then draws its shadow maps, which needs them. */
  adopt(l, group) { const r = this.renderer, old = r.getRenderTarget(); l.group = group; this.pivot.add(l.group); const seen = this.levels.map(x => x.group?.visible); for (const x of this.levels) if (x.group) x.group.visible = x === l; r.setRenderTarget(this.rt); r.compile(this.scene, this.camera); r.setRenderTarget(old); this.levels.forEach((x, i) => { if (x.group) x.group.visible = !!seen[i] && x !== l; }); }
  *finish(l) { for (let i = 0; l.shade && i < 2; i++) { yield 'Light and shadow'; this.shadow(l, i); yield settled(this.renderer); } if (l.id === 'forest') { yield 'The view into the distance'; this.surroundings(l); yield settled(this.renderer); } l.ready = true; }
  /** A level that is wanted now: whatever is still missing is done in one go. */
  ensure(l) { if (!l.group) this.adopt(l, whole(l.parts ||= l.build(this.quality, this.renderer))); if (!l.ready) whole(l.rest ||= this.finish(l)); return l.group; }
  /** Build a level ahead of time, in steps. `pause` is told what comes next and awaited before it. If the level is wanted meanwhile, `ensure` does the rest and this stops. */
  async ahead(l, pause) {
    this.effects ||= this.post.warm(); l.parts ||= l.build(this.quality, this.renderer);
    while (!l.group) { const p = l.parts.next?.() ?? { done: true, value: l.parts }; if (p.done) this.adopt(l, p.value); else if (p.value?.then) await p.value; else await pause(p.value); }
    if (l.ready) return; await pause('Colours and surfaces'); if (l.ready) return;
    const seen = l.group.visible; l.group.visible = true; const wait = this.renderer.compileAsync(this.scene, this.camera); l.group.visible = seen; if (!document.hidden) { await wait; await this.effects; await settled(this.renderer); }
    for (const p of [...this.renderer.info.programs]) { p.getUniforms(); await pause(); if (l.ready) return; }   // the first look at each finished shader takes a moment
    l.rest ||= this.finish(l); while (!l.ready) { const p = l.rest.next(); if (p.value?.then) await p.value; else if (!p.done) await pause(p.value); }
  }
  /** The light never moves, so its two shadow maps, one near and one wide, are drawn once, when the level is built. */
  shadow(l, i) {
    const g = l.group, e = g.userData.env, r = this.renderer, L = V(...l.sun).normalize(), half = l.shade[i], keep = [this.pivot.rotation.clone(), e.uNear.value, e.uScale.value, r.getRenderTarget()], hidden = []; e.uShOn.value = 0;
    this.pivot.rotation.set(0, 0, 0); g.scale.setScalar(1); e.uScale.value = 1; e.uNear.value = new THREE.Vector2(-2, -1); G.uMinA.value = .5; if (l.open) l.open(g); const seen = this.levels.map(x => x.group?.visible); for (const x of this.levels) if (x.group) x.group.visible = false; g.visible = true;
    g.traverse(o => { if (o.material?.transparent || o.userData.noShadow) { hidden.push(o); o.visible = false; } });
    const size = i && l.wide ? 2048 : 1024, t = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: t, format: THREE.RedFormat }), deep = l.shade[1] * 1.6, cam = new THREE.OrthographicCamera(-half, half, half, -half, 0, deep * 2); cam.position.copy(L).multiplyScalar(deep); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); this.pivot.updateMatrixWorld(true);
    r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, cam);
    const m = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - .0006, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(g.matrixWorld);
    e[i ? 'uShB' : 'uShA'].value.copy(m); e[i ? 'tShB' : 'tShA'].value = t; e.uShT.value.setComponent(i, 2 * half / size); if (i) { l.map = t; l.mapM = m; e.uShOn.value = 1; }
    hidden.forEach(o => { o.visible = true; }); this.levels.forEach((x, k) => { if (x.group) x.group.visible = !!seen[k] && x !== l; }); this.pivot.rotation.copy(keep[0]); e.uNear.value = keep[1]; e.uScale.value = keep[2]; G.uMinA.value = .004; r.setRenderTarget(keep[3]);
  }
  /** The forest as seen from the branch, drawn once. Out of focus, it is the backdrop for everything from the branch to the needle. */
  surroundings(l) {
    const r = this.renderer, W = 1024, h = 512, H = 1.5, g = l.group, e = g.userData.env, rt = new THREE.WebGLRenderTarget(W, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.PerspectiveCamera(2 * Math.atan(BAKE_TY) * 180 / Math.PI, 2, 3, 900); cam.position.z = CAM * H;
    const keep = [this.pivot.rotation.clone(), r.getRenderTarget(), G.uPx.value, G.uAsp.value]; this.pivot.rotation.set(0, 0, 0); this.sky(1.6); e.uHaze.value = 2.5; g.visible = true; g.scale.setScalar(1); e.uScale.value = 1; const near = e.uNear.value; e.uNear.value = new THREE.Vector2(17, 26); this.lens(h, 2);
    r.setRenderTarget(rt); this.post.bgU.kF.value = 0; r.render(this.post.bg, this.post.flat); r.render(this.scene, cam); g.visible = false; e.uNear.value = near; this.post.bgU.tF.value = rt.texture; this.pivot.rotation.copy(keep[0]); r.setRenderTarget(keep[1]); G.uPx.value = keep[2]; G.uAsp.value = keep[3];
  }
  /** One more shadow map, from direction S, fitted to what is in view. It says which surfaces see that point of the sky. */
  skyMap(l, S, H) {
    const key = l.id + this.skyN; if (this.skyKey === key) { G.uSkyOn.value = SKYGAIN; return; } this.skyKey = key;
    const g = l.group, e = g.userData.env, r = this.renderer, keep = [this.pivot.rotation.clone(), e.uNear.value]; if (!this.skyRT) { const t = new THREE.DepthTexture(SKYMAP, SKYMAP, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; this.skyRT = new THREE.WebGLRenderTarget(SKYMAP, SKYMAP, { depthTexture: t, format: THREE.RedFormat }); this.skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); }
    l.skip ||= (() => { const a = []; g.traverse(o => { if (o.material?.transparent || o.userData.noShadow) a.push(o); }); return a; })(); const seen = l.skip.map(o => o.visible); l.skip.forEach(o => { o.visible = false; });
    const half = Math.min(l.shade[1], Math.max(l.shade[0], H / l.unit * 1.25)), deep = l.shade[1] * 1.6, cam = this.skyCam; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.far = deep * 2; cam.updateProjectionMatrix(); cam.position.copy(S).multiplyScalar(deep); cam.up.set(.3, .1, 1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    this.pivot.rotation.set(0, 0, 0); g.scale.setScalar(1); e.uScale.value = 1; e.uNear.value = OPEN; G.uMinA.value = .5; if (l.open) l.open(g); g.visible = true; e.tShC.value = null; G.uSkyOn.value = 0;
    r.setRenderTarget(this.skyRT); r.setClearColor(0, 1); r.clear(); r.render(this.scene, cam);
    e.uShC.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - .0006, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(g.matrixWorld); e.tShC.value = this.skyRT.depthTexture; e.uShU.value = 2 * half / SKYMAP;
    l.skip.forEach((o, i) => { o.visible = seen[i]; }); this.pivot.rotation.copy(keep[0]); e.uNear.value = keep[1]; G.uMinA.value = .004; G.uSkyOn.value = SKYGAIN; e.uSkyL.value.copy(S).applyEuler(this.pivot.rotation);
  }
  /** Refine a still picture. Pass 0 is the ordinary picture; every later pass moves the picture by part of a pixel, the eye by part of a lens,
   *  and the sky light to a new point of the sky, and the average of them all has soft light, smooth edges and true blur. */
  refine(s, time, i) {
    const P = this.post; P.hold(); if (i === 0) { this.skyKey = ''; this.shown = 0; this.render(s, time, P.first); P.show(0); return; }
    const a = halton(i, 5) * 6.2832, R = Math.sqrt(halton(i, 7)), m = this.skyN = (i + 1) >> 1, b = halton(m, 2) * 6.2832, y = .06 + .94 * halton(m, 3), c = Math.sqrt(1 - y * y);
    this.jit = { x: halton(i, 2) - .5, y: halton(i, 3) - .5, lx: Math.cos(a) * R, ly: Math.sin(a) * R, sky: V(Math.cos(b) * c, y, Math.sin(b) * c) }; G.uJit.value = i % 97; G.uSkyOn.value = SKYGAIN;
    try { this.render(s, time, P.one); } finally { this.jit = null; G.uJit.value = 0; G.uSkyOn.value = 0; this.lensAt(0, 0, 0, 0); } P.gather(1 / i); P.show(this.shown = smooth(2, 18, i));
  }
  /** While the view starts moving again, the refined picture of size `from` lies over the new one and fades, growing or shrinking with it. */
  linger(o, from) { const [x, y] = this.project([0, 0, 0]); this.post.show(this.shown, o, this.s / from, x / this.w - .5, .5 - y / this.h); }
  /** Camera projection moved by (x, y) pixels, for an eye moved by (lx, ly) that keeps the plane in focus where it is. */
  lensAt(x, y, lx, ly) { const c = this.camera, m = c.projectionMatrix.elements; c.updateProjectionMatrix(); m[8] += x * 2 / this.pw - m[0] * lx / CAM; m[9] += y * 2 / this.ph - m[5] * ly / CAM; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
  sky(H) { const c = track(SKY, H); G.uBgA.value.set(c[0], c[1], c[2]); G.uBgB.value.set(c[3], c[4], c[5]); G.uGlow.value.set(c[6], c[7], c[8], c[9]); }
  /** Draw the view for short-side size s (metres). The picture depends only on s, the orbit and the clock. */
  render(s, time = 0, out = null) {
    this.s = s; const H = this.H = viewHeight(s, this.aspect), r = this.renderer, [px, py, pitch, yaw] = track(VIEW, s), k = s / H, P = this.post; G.uTime.value = time;
    this.ensure(this.levels[0]); this.camera.position.set(px * k, py * k, CAM); this.pivot.rotation.set(pitch + this.orbit.x, yaw + this.orbit.y, 0); this.sky(H);
    const b = P.bgU, off = this.tall ? -.30 : 0; b.kF.value = logFade(4.2, 2.4, H) * logFade(260 * um, 900 * um, H); b.lod.value = 2.2 + 3.1 * logFade(1.6, .06, H); b.T.value.set(P.P.value.x, P.P.value.y, 0, off); b.rot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(this.pivot.rotation).transpose()); { const f = 1 - .45 * logFade(.9, .05, H); b.dim.value.set(f, f, f); }
    P.pass(P.bg, out); this.drawn = []; const J = this.jit;
    for (const l of this.levels) {
      const a = l.alpha(H); if (a < .004) continue; const g = this.ensure(l), e = g.userData.env, scale = l.unit / H; this.drawn.push([l.id, a]); const hole = l.id === 'cell' && H > 44.6 * um ? this.pore() : null; if (hole && (hole[2] < 2 || hole[3] < 2)) continue;
      if (J && l.shade) this.skyMap(l, J.sky, H); const blur = J && l.dof ? l.dof(H) : 0; if (J) { this.camera.position.set(px * k + J.lx * blur, py * k + J.ly * blur, CAM); this.lensAt(J.x, J.y, J.lx * blur, J.ly * blur); }
      g.visible = true; g.scale.setScalar(scale); e.uScale.value = scale; e.uL.value.set(...l.sun).normalize().applyEuler(this.pivot.rotation); e.uUp.value.set(0, 1, 0).applyEuler(this.pivot.rotation); if (l.tick) l.tick(g, H, this.ph, s);
      r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); if (hole) { this.rt.scissor.set(...hole); this.rt.scissorTest = true; r.setRenderTarget(this.rt); } r.render(this.scene, this.camera); this.rt.scissorTest = false; g.visible = false;
      // effects on a level that is only faintly there cost a lot and show little, so they arrive with it
      const kf = logFade(.35, .8, a) * (l.fade ? l.fade(H) : 1), fx = this.fx, o = { R: l.R, ao: fx > 0 && l.ao ? l.ao * kf : 0, dof: fx > 1 && l.dof ? l.dof(H) * kf : 0, shafts: fx > 0 && l.shafts ? l.shafts(H) : 0 }; if (J) { o.ao *= .55; o.dof *= .22; }
      if (o.shafts) { const u = P.shU, inv = u.inv.value.multiplyMatrices(this.camera.matrixWorldInverse, g.matrixWorld).invert(); u.cam.value.set(0, 0, 0).applyMatrix4(inv); u.m.value.copy(l.mapM); u.sm.value = l.map; u.L.value.set(...l.sun).normalize(); u.off.value = off; u.beam.value = 1 - .75 * logFade(60, 140, H); u.reach.value = 150 + 180 * logFade(50, 130, H); }
      P.finish(a, o, hole, out);
    }
  }
  /** The part of the picture (x, y, width, height in pixels, from the bottom left) in which the open pore lies. */
  pore() {
    this.pivot.updateMatrixWorld(true); this.camera.updateMatrixWorld(true); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = V();
    for (const z of [DEPTH - 20, DEPTH]) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; v.set(Math.cos(a) * 24, Math.sin(a) * 18, z).applyAxisAngle(V(0, 0, 1), HERO_ANGLE * Math.PI / 180).multiplyScalar(um / this.H).applyMatrix4(this.pivot.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse); if (v.z > -.03) return [0, 0, this.pw, this.ph]; v.applyMatrix4(this.camera.projectionMatrix); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const px = (t, n) => Math.min(n, Math.max(0, Math.round((t + 1) / 2 * n))), a = px(x0, this.pw), b = px(y0, this.ph); return [a, b, px(x1, this.pw) - a, px(y1, this.ph) - b];
  }
  /** Where a point given in metres from the target lands on screen, in CSS pixels. Used by the scale-bar tests. */
  project(p) { // p is relative to the target
    this.pivot.updateMatrixWorld(true); this.camera.updateMatrixWorld(true); const v = new THREE.Vector3(...p).divideScalar(this.H).applyMatrix4(this.pivot.matrixWorld).project(this.camera); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
}
