// The shoot (unit: millimetre) and the branch that carries it (unit: metre). Both use the same needle function,
// so the hero shoot is the same object before and after the cross-fade.
import { THREE, V, env, mat, instances, trs, aim, euler, rod, tube, add, BUMP } from '../gfx.js';
import { rng, clamp } from '../scale.js';

export const NEEDLE = { L: 19, W: 2.1, u0: .5, v0: .46 };     // hero needle: 19 x 2.1 mm; target inside one stomatal band
/** Outline of a linear-lanceolate needle: half-width fraction at u (0 base, 1 tip). */
export const outline = u => Math.min(1, .38 + 3.2 * u) * Math.pow(clamp(1 - Math.pow(u, 5.5)), .62) * (1 - .12 * u);
/** Point on the underside, relative to the needle's centre line at its base. x: along, y: across, z: towards the viewer. */
export function needlePoint(L, W, u, v, arch = 0) {
  const y = v * W * .5 * outline(u);
  return [u * L, y, W * (.085 * (1 - v * v) - .05 * Math.exp(-Math.pow((Math.abs(v) - .2) / .1, 2))) * outline(u) - arch * L * u * u];
}
function needleGeo(L, W, arch, nu, nv, out, matrix) {
  const start = out.pos.length / 3, p = V();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = Math.min(1, i / nu), v = j / nv * 2 - 1;
    p.fromArray(needlePoint(L, W, u, v, arch)).applyMatrix4(matrix); out.pos.push(p.x, p.y, p.z); out.uv.push(u, v);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = start + i * (nv + 1) + j, b = a + nv + 1; out.idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
}
/** Axis of the hero needle on screen, degrees from horizontal. The leaf-surface level is turned by the same angle. */
export const HERO_ANGLE = 24;
const STEM = -34;                                   // direction of the shoot's stem, degrees
export function shootGeometry(nu, nv, seed = 3, every = 1) { // every = 2 keeps half the needles, for distant shoots
  const out = { pos: [], uv: [], idx: [] }, r = rng(seed), len = 118, step = 2.35, n = Math.floor(len / step), h = needlePoint(NEEDLE.L, NEEDLE.W, NEEDLE.u0, NEEDLE.v0);
  const heroI = 21, m = new THREE.Matrix4();
  const stem = t => { const s = (t - .45) * len; return V(s, -.0011 * s * s, -.0007 * s * s - .3); };
  let off = null; const put = [];
  for (let i = 1; i <= n; i++) for (const side of [1, -1]) {
    const hero = i === heroI && side === 1, t = (i + (side < 0 ? .5 : 0)) / (n + .5);
    const env_ = Math.pow(Math.sin(Math.PI * clamp(.13 + t * .8)), .55), L = hero ? NEEDLE.L : NEEDLE.L * env_ * (.93 + .14 * r());
    const a = hero ? HERO_ANGLE - STEM : side * (58 - 22 * Math.pow(t, 3) + (r() - .5) * 9), q = euler(hero ? 0 : (r() - .5) * .75, hero ? 0 : (r() - .5) * .3, a * Math.PI / 180, 'ZYX');
    const b = stem(t); m.compose(b, q, V(1, 1, 1));
    if (hero) off = V(...h).applyMatrix4(m); else if (i % every) continue;
    put.push([L, hero ? NEEDLE.W : NEEDLE.W * (.86 + .2 * r()), hero ? 0 : .06 + .1 * r(), m.clone()]);
  }
  put.forEach(([L, W, arch, mm]) => needleGeo(L, W, arch, nu, nv, out, mm));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setIndex(out.idx);
  g.computeVertexNormals(); g.translate(-off.x, -off.y, -off.z); g.rotateZ(STEM * Math.PI / 180);
  const pts = []; for (let i = 0; i <= 12; i++) pts.push(stem(i / 12 * 1.0).sub(off).applyAxisAngle(V(0, 0, 1), STEM * Math.PI / 180));
  return { geo: g, stem: pts };
}
export const NEEDLE_FRAG = /* glsl */`
 float av=abs(vUv.y), sd=vData.a, bw=fwidth(vUv.y);
 vec3 green=mix(vec3(.17,.31,.13),vec3(.27,.42,.16),h11(sd*91.)*.6+.4*vUv.x);
 if(front){ // underside: two pale bands of stomata either side of the midrib
  float band=smoothstep(.17-bw,.27+bw,av)*(1.-smoothstep(.70-bw,.80+bw,av));
  vec3 q=vec3(vUv.x*150.,vUv.y*13.,sd*50.); float g=vn3(q);
  band*=smoothstep(.02,.1,vUv.x)*(1.-smoothstep(.9,.97,vUv.x))*(.82+.18*g*uDetail+.18*(1.-uDetail)*.5);
  col=mix(green*1.22,vec3(.70,.79,.76),band*.9); col*=1.-.12*exp(-pow((av-.17)/.05,2.)); spec=.10;
 } else { col=green*.92; col*=1.-.3*exp(-pow(av/.07,2.)); spec=.42; }
 col*=.72+.28*smoothstep(0.,.18,vUv.x);
 emis=green*.16*max(0.,dot(-n,L)); `;

export const FOLIAGE_ENV = { uSky: { value: new THREE.Color(.50, .60, .56) }, uGround: { value: new THREE.Color(.17, .22, .16) }, uSun: { value: new THREE.Color(.78, .74, .62) } };

export function buildShoot() {                       // unit: mm
  const g = new THREE.Group(), e = env(FOLIAGE_ENV); g.userData.env = e;
  const { geo, stem } = shootGeometry(18, 10);
  const needles = mat(e, { head: 'uniform float uDetail;', uniforms: { uDetail: { value: 1 } }, frag: NEEDLE_FRAG });
  add(g, instances(geo, needles, [{ m: new THREE.Matrix4(), d: [1, 1, 1, .37] }]));
  const bark = mat(e, { head: BUMP, frag: `float k=fbm3(vPos*vec3(1.2)); col=mix(vec3(.30,.36,.17),vec3(.42,.33,.18),smoothstep(.4,.7,k)); n=bump(n,k*.25);` });
  add(g, new THREE.Mesh(tube(stem, t => 1.05 - .65 * t, 70, 9), bark));
  // neighbours, behind the hero shoot and slightly out of its plane
  const { geo: low } = shootGeometry(6, 4, 8), r = rng(5), list = [];
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 50 + i * 13;
    list.push({ m: trs(V(Math.cos(a) * d, Math.sin(a) * d * .8, -28 - i * 9 - r() * 20), euler((r() - .5) * 1.1, (r() - .5) * 1.1, r() * 1.6 - .8), .8 + r() * .5), d: [1, 1, 1, r()] }); }
  add(g, instances(low, mat(e, { head: 'uniform float uDetail;', uniforms: { uDetail: { value: 0 } }, frag: NEEDLE_FRAG + 'col*=.8;' }), list));
  return g;
}

export const TRUNK = { x: -4.4, z: -4.6, r: 1.35 };       // the hero tree at the height of the branch, metres
export const barkFrag = `
 float a=atan(vPos.x-uTrunk.x,vPos.z-uTrunk.y); float tw=vPos.y*.035+.35*vn2(vec2(a*2.,vPos.y*.12));
 float f=vn2(vec2((a+tw)*11.,vPos.y*.33)), f2=vn2(vec2((a+tw)*31.,vPos.y*1.1)), f3=vn2(vec2((a+tw)*95.,vPos.y*6.));
 float ridge=smoothstep(.12,.62,f)*.7+f2*.3; col=mix(vec3(.10,.065,.05),vec3(.46,.29,.205),ridge); col=mix(col,vec3(.42,.38,.33),.42*smoothstep(.45,.8,f2)*ridge);
 col*=.7+.55*f3; ao=.35+.65*ridge; spec=.02; `;
export function buildBranch() {                      // unit: m
  const g = new THREE.Group(), e = env(FOLIAGE_ENV); g.userData.env = e; e.uFog.value.set(.44, .53, .50, .028);
  const { geo, stem } = shootGeometry(4, 2), far = shootGeometry(2, 2, 3, 2).geo, r = rng(21), shoots = [{ m: trs(V(), null, 1e-3), d: [1, 1, 1, .37] }], twigs = [], woody = new THREE.CylinderGeometry(.75, 1, 1, 7);
  const limb = [V(TRUNK.x, .1, TRUNK.z), V(-3, .55, -3.2), V(-1.7, .5, -1.6), V(-.75, .3, -.5), V(-.12, .1, -.055), V(.35, -.35, .02), V(.8, -.95, 0)];
  const main = new THREE.CatmullRomCurve3(limb), hero = stem[0].clone().multiplyScalar(1e-3);
  const branchlet = (start, dir, len, n, tilt) => { // a flat, drooping spray: one twig with shoots in two ranks
    const side = V().crossVectors(dir, V(0, .25, 1)).normalize(), pts = [];
    const bend = (r() - .5) * .34; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(start.clone().addScaledVector(dir, t * len).addScaledVector(side, bend * len * t * t).add(V(0, -.26 * len * t * t, 0))); }
    for (let i = 0; i < 5; i++) twigs.push({ m: rod(pts[i], pts[i + 1], .0027 * (1.3 - i * .19)), d: [1, 1, 1, r()] });
    const c = new THREE.CatmullRomCurve3(pts);
    for (let i = 0; i < n; i++) { const t = .12 + .88 * i / n, s = i % 2 ? 1 : -1, at = c.getPoint(t);
      const d = dir.clone().multiplyScalar(.75).addScaledVector(side, s * .8).add(V(0, -.18 - .3 * r(), (r() - .5) * .3)).normalize();
      if (i >= n - 1) d.copy(dir).add(V(0, -.35, 0)).normalize();
      // the shoot model points along +x turned by STEM; stand it along d with its underside mostly towards the viewer
      const x = d, z = V((r() - .5) * tilt, .35 + (r() - .5) * tilt, 1).addScaledVector(x, 0).normalize(), y = V().crossVectors(z, x).normalize(); z.crossVectors(x, y);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).multiply(euler(0, 0, -STEM * Math.PI / 180));
      const k = (.75 + .6 * r()) * 1e-3, base = stem[0].clone().multiplyScalar(k).applyQuaternion(q); // foot of the stem sits on the twig
      shoots.push({ m: trs(at.clone().sub(base), q, k), d: [1, 1, 1, r()] }); } };
  for (let i = 0; i < 40; i++) { const t = .3 + .7 * i / 40, p = main.getPoint(t), tan = main.getTangent(t), s = i % 2 ? 1 : -1;
    const d = tan.clone().multiplyScalar(.7).add(V(s * .35, s * .62 - .25, .1 + (r() - .5) * .9)).normalize();
    const start = p.clone(); const L = .34 + r() * .42;
    const end = start.clone().addScaledVector(d, L); if (Math.hypot(end.x, end.y) < .2 && end.z > 0) d.z -= .9, d.normalize(); // keep the view of the hero shoot clear
    if (r() < .14) continue; branchlet(start, d.add(V(0, 0, (r() - .5) * .5)).normalize(), L * (.55 + .6 * r()), 9 + Math.floor(L * 14), 1.0); }
  branchlet(V(-.55, .24, -.33), hero.clone().sub(V(-.55, .24, -.33)).normalize(), hero.distanceTo(V(-.55, .24, -.33)) * .985, 9, .3);
  const nearCount = shoots.length;
  // drooping branches behind, filling the crown
  for (let i = 0; i < 30; i++) { const p = V((r() - .4) * 7, (r() - .4) * 6, -2.4 - r() * 4); for (let k = 0; k < 3; k++) branchlet(p.clone().add(V(r() * .5, r() * .3, 0)), V(r() - .3, -.35 - .4 * r(), r() - .5).normalize(), .5 + r() * .5, 13, 1.1); }
  const leafy = mat(e, { head: 'uniform float uDetail;', uniforms: { uDetail: { value: 0 } }, frag: NEEDLE_FRAG + 'col*=mix(1.,.62,smoothstep(-.4,-3.5,vPos.z));' });
  add(g, instances(geo, leafy, shoots.slice(0, nearCount)), instances(far, leafy, shoots.slice(nearCount)));
  const twigMat = mat(e, { frag: 'float k=vn3(vPos*400.); col=mix(vec3(.33,.27,.15),vec3(.36,.22,.13),k); ' });
  add(g, instances(woody, twigMat, twigs), new THREE.Mesh(tube(limb, t => .075 * (1 - t) ** 1.2 + .004, 90, 10), mat(e, { head: BUMP, frag: 'float k=fbm3(vPos*vec3(26.,60.,26.)); col=mix(vec3(.2,.14,.1),vec3(.45,.32,.24),k); n=bump(n,k*.012);' })));
  const trunk = new THREE.CylinderGeometry(TRUNK.r * .96, TRUNK.r * 1.04, 16, 72, 40, true); trunk.translate(TRUNK.x, 0, TRUNK.z);
  add(g, new THREE.Mesh(trunk, mat(e, { head: BUMP + 'uniform vec2 uTrunk;', uniforms: { uTrunk: { value: new THREE.Vector2(TRUNK.x, TRUNK.z) } }, frag: barkFrag + 'n=bump(n,ridge*.05+f3*.006);' })));
  return g;
}
