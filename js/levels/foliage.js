// The shoot (unit: millimetre) and the branch that carries it (unit: metre). Everything green above the needle is made
// from the same needles: they are drawn into textures of single shoots, and those shoots grow into the boughs of the forest.
import { THREE, V, env, mat, instances, patches, trs, euler, frame, rod, tube, add, baking, painting, once, warm, TILE, spheres } from '../gfx.js';
import { rng, clamp } from '../scale.js';

export const NEEDLE = { L: 19, W: 2.1, u0: .5, v0: .46 };     // hero needle: 19 x 2.1 mm; target inside one stomatal band
/** Outline of a linear-lanceolate needle: half-width fraction at u (0 base, 1 tip). */
export const outline = u => Math.min(1, .38 + 3.2 * u) * Math.pow(clamp(1 - Math.pow(u, 5.5)), .62) * (1 - .12 * u);
/** Point on the underside, relative to the needle's centre line at its base. x: along, y: across, z: towards the viewer. */
export function needlePoint(L, W, u, v, arch = 0, bend = 0) {
  const y = v * W * .5 * outline(u);
  return [u * L, y + bend * L * u * u, W * (.085 * (1 - v * v) - .05 * Math.exp(-Math.pow((Math.abs(v) - .2) / .1, 2))) * outline(u) - arch * L * u * u];
}
function needleGeo(L, W, arch, bend, nu, nv, out, matrix) {
  const start = out.pos.length / 3, p = V(), seed = out.seed++;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = Math.min(1, i / nu), v = j / nv * 2 - 1;
    p.fromArray(needlePoint(L, W, u, v, arch, bend)).applyMatrix4(matrix); out.pos.push(p.x, p.y, p.z); out.uv.push(u, v + seed * 4);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = start + i * (nv + 1) + j, b = a + nv + 1; out.idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
}
/** Axis of the hero needle on screen, degrees from horizontal. The leaf-surface level is turned by the same angle. */
export const HERO_ANGLE = 24;
const STEM = -34, SHOOT = 118;                      // direction of the hero shoot's stem (degrees) and its length (mm)
const stemAt = t => { const s = (t - .45) * SHOOT; return V(s, -.0011 * s * s, -.0007 * s * s - .3); };
/** flat: leave the shoot lying along x, for the textures. */
export function shootGeometry(nu, nv, seed = 3, { every = 1, flat = false, hero = true } = {}) {
  const out = { pos: [], uv: [], idx: [], seed: 0 }, r = rng(seed), step = 2.9, n = Math.floor(SHOOT / step), h = needlePoint(NEEDLE.L, NEEDLE.W, NEEDLE.u0, NEEDLE.v0);
  const heroI = 18, m = new THREE.Matrix4(); let off = null; const put = [];
  for (let i = 1; i <= n; i++) for (const side of [1, -1]) {
    const star = hero && i === heroI && side === 1, near = hero && side === 1 && Math.abs(i - heroI) < 3, t = (i + (side < 0 ? .5 : 0)) / (n + .5), wild = r();
    const env_ = Math.pow(Math.sin(Math.PI * clamp(.13 + t * .8)), .55), L = star ? NEEDLE.L : NEEDLE.L * env_ * (.88 + .2 * r()) * (wild < .04 ? .6 : 1);
    const a = star ? HERO_ANGLE - STEM : side * (60 - 24 * Math.pow(t, 3) + (r() - .5) * (near ? 5 : 15)), q = euler(star ? 0 : (r() - .5) * (near ? .3 : 1), star ? 0 : (r() - .5) * .34 + .04, a * Math.PI / 180, 'ZYX');
    m.compose(stemAt(t), q, V(1, 1, 1));
    if (star) off = V(...h).applyMatrix4(m); else if (i % every || (!near && wild > .975)) continue;
    put.push([L, star ? NEEDLE.W : NEEDLE.W * (.84 + .22 * r()), star ? 0 : .04 + .13 * r(), star ? 0 : -side * (.02 + .09 * r()), m.clone()]);
  }
  put.forEach(([L, W, arch, bend, mm]) => needleGeo(L, W, arch, bend, nu, nv, out, mm));
  const g = new THREE.BufferGeometry(); off ||= V();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setIndex(out.idx);
  g.computeVertexNormals(); const pts = []; for (let i = 0; i <= 12; i++) pts.push(stemAt(i / 12));
  if (!flat) { g.translate(-off.x, -off.y, -off.z); g.rotateZ(STEM * Math.PI / 180); pts.forEach(p => p.sub(off).applyAxisAngle(V(0, 0, 1), STEM * Math.PI / 180)); }
  return { geo: g, stem: pts };
}
/** uv.y holds the needle's number times 4 plus the position across it (-1 to 1). Front is the pale underside. */
export const NEEDLE_FRAG = /* glsl */`
 float no=floor(vUv.y*.25+.5), y_=vUv.y-no*4., av=abs(y_), sd=fract(vData.a+h11(no*7.3)), bw=min(fwidth(y_),.5), rs=h11(no*3.1+vData.a*50.);
 vec3 green=mix(vec3(.095,.215,.085),vec3(.185,.325,.115),rs*.65+.35*vUv.x*vUv.x);
 float gr=mix(.5,vn2(vec2(vUv.x*170.,y_*9.+no*5.)),uDetail), mott=mix(.5,vn2(vec2(vUv.x*14.+no,y_*2.)),.8);
 if(front){ // underside: two pale, waxy bands of stomata either side of the midrib
  float band=smoothstep(.17-bw,.27+bw,av)*(1.-smoothstep(.70-bw,.80+bw,av));
  band*=smoothstep(.02,.1,vUv.x)*(1.-smoothstep(.9,.97,vUv.x))*(.70+.30*gr)*(.8+.4*mott);
  col=mix(green*1.35+vec3(.02,.03,.02),vec3(.47,.60,.53),band*.80); col*=1.-.16*exp(-pow((av-.17)/.05,2.)); rough=mix(.42,.75,band); spec=1.;
 } else { col=green*(.78+.34*mott); col=mix(col,vec3(.30,.46,.14),.35*exp(-pow(av/.09,2.))); col*=1.-.35*exp(-pow((av-.13)/.05,2.)); rough=.36+.12*gr; spec=1.25; }
 col=mix(col,vec3(.42,.30,.12),(smoothstep(.93,1.,vUv.x)*.8+smoothstep(.72,.9,vn2(vec2(vUv.x*9.,no*3.7)))*.35)*step(.72,rs)); // a few brown tips and scars
 ao*=.45+.55*smoothstep(-.02,.24,vUv.x); trans=.45; tint=vec3(1.08,1.02,.55); `;

export const FOLIAGE_ENV = { uExp: 1.12, uSky: [.42, .54, .48], uGround: [.10, .15, .07], uSun: [3.0, 2.65, 1.9] };
const TWIG_FRAG = 'float k=vn3(vPos*vec3(420.,420.,420.)); col=mix(vec3(.30,.17,.085),vec3(.44,.27,.13),k); col=mix(col,vec3(.24,.30,.10),smoothstep(.0022,.0012,vData.g)*.7); rough=.7;';

// ---- textures, drawn once -------------------------------------------------------------------------------------------
const BOX = { x0: -60, w: 136, h: 68 };             // the piece of a flat shoot that one tile shows, mm
/** Four different shoots, seen from below (left half) and from above (right half). */
export const shootAtlas = once(function* (r) {
  const e = env(FOLIAGE_ENV), leafy = mat(e, { plain: true, head: 'uniform float uDetail;', uniforms: { uDetail: { value: 0 } }, frag: NEEDLE_FRAG }), wood = mat(e, { plain: true, frag: 'col=mix(vec3(.33,.37,.12),vec3(.40,.27,.12),smoothstep(.5,-.1,vUv.x));' }), all = [];
  for (let k = 0; k < 4; k++) { const { geo, stem } = shootGeometry(6, 6, 40 + k * 7, { flat: true, hero: false }), st = tube(stem, t => 1.0 - .6 * t, 40, 6);
    for (const up of [0, 1]) { const q = euler(up * Math.PI, 0, 0), at = trs(V(up * BOX.w, (k + .5) * BOX.h, 0), q); all.push(instances(geo, leafy, [{ m: at, d: [1, 1, 1, k * .23] }]), instances(st, wood, [{ m: at }])); } }
  const o = { w: 1024, h: 1024, box: [BOX.x0, BOX.x0 + 2 * BOX.w, 0, 4 * BOX.h], depth: 60 }; const c = yield* baking(r, all, { ...o, kind: 1, clear: [.24, .36, .16] }); yield; return { c, n: yield* baking(r, all, { ...o, kind: 2 }) };
});
const cardGeo = (() => { let g; return () => { if (g) return g; g = new THREE.PlaneGeometry(BOX.w, BOX.h, 3, 1); g.translate(BOX.x0 + BOX.w / 2, 0, 0); return g; }; })();
/** Foliage read from an atlas: softened edges that keep their coverage far away, relief from the baked normals. */
const LEAFCARD = (tile, size, tufts = '') => /* glsl */`
 vec2 q=${tile}; vec4 t=texture2D(tC,q); t.a=1.-t.a; float lod=clamp(log2(max(length(fwidth(q))*${size},1.))/5.,0.,1.),th=mix(.45,.33,lod),w=fwidth(t.a)*.7+.04; ${tufts} alpha=smoothstep(th-w,th+w,t.a); if(alpha<max(.05,uMinA)) discard;
 vec3 nt=texture2D(tN,q).xyz*2.-1.; nt.xy*=1.15; nt.z=max(nt.z,.15); vec3 T=normalize(vT-n*dot(vT,n)); n=normalize(T*nt.x+cross(n,T)*nt.y+n*nt.z); col=t.rgb*vData.rgb; trans=.45; tint=vec3(1.08,1.02,.55); `;
const CARD = { vhead: 'varying vec3 vT;', head: 'uniform sampler2D tC,tN; varying vec3 vT;', alphaToCoverage: true };
export const shootMaterial = (e, r, { frag = '', vert = '', ...o } = {}) => { const a = r ? shootAtlas(r) : { c: null, n: null }; return mat(e, { ...CARD, ...o, uniforms: { tC: { value: a.c }, tN: { value: a.n }, ...o.uniforms },
  vert: 'vT=mat3(modelViewMatrix)*instanceMatrix[0].xyz; float cu=(fract(aData.w*7.)-.35)*.0032; p.z-=cu*p.x*p.x+.004*p.y*p.y; p.y-=(fract(aData.w*13.)-.5)*.0022*p.x*p.x; ' + vert,
  frag: LEAFCARD('vec2((vUv.x*.99+.005+(front?0.:1.))*.5,(floor(vData.a*3.999)+(front?vUv.y:1.-vUv.y)*.98+.01)*.25)', '1024.') + (o.after || '') + 'rough=front?.65:.5; spec=.18*(1.-.8*lod); ' + frag }); };

// ---- how a bough grows ----------------------------------------------------------------------------------------------
/** Side twigs in two ranks, each carrying shoots in two ranks, with the gaps, bends and uneven lengths of a real spray. */
export class Spray {
  constructor(r) { this.r = r; this.shoots = []; this.twigs = []; this.curves = []; }
  shoot(at, dir, up, k) { // the foot of the shoot's stem sits on the twig; its upper side faces `up`
    const r = this.r, q = frame(dir, up.clone().negate().add(V((r() - .5) * .5, (r() - .5) * .5, (r() - .5) * .5))), s = k * 1e-3, v = .8 + .4 * r(), young = r() < .12 ? 1.35 : 1;
    this.shoots.push({ m: trs(at.clone().sub(stemAt(0).multiplyScalar(s).applyQuaternion(q)), q, s), d: [v * young * (.92 + .16 * r()), v * young, v * (.85 + .25 * r()), r()], p: at.clone() });
  }
  twig(pts, r0, r1) { const c = new THREE.CatmullRomCurve3(pts); this.curves.push({ c, r0, r1, p: c.getPoint(.5) }); const n = Math.max(3, pts.length); let a = c.getPoint(0); for (let i = 1; i <= n; i++) { const b = c.getPoint(i / n), k = r0 + (r1 - r0) * (i - .5) / n; this.twigs.push({ m: rod(a, b, k), d: [1, k, 1, this.r()] }); a = b; } return c; }
  /** One twig of length len from `start` along dir, lying in the plane whose upper side is `up`. */
  grow(start, dir, up, len, { droop = .3, order = 1, keep = () => true, sag = V(0, -1, 0) } = {}) {
    const r = this.r, side = V().crossVectors(up, dir).normalize(), b1 = (r() - .5) * .5, b2 = (r() - .5) * .35, pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(start.clone().addScaledVector(dir, t * len).addScaledVector(side, len * (b1 * t * t + b2 * t * (1 - t)) + (r() - .5) * .01 * (i ? 1 : 0)).addScaledVector(sag, droop * len * t * t)); }
    if (order < 9 && pts.some(p => !keep(p, dir, 0))) return; const c = this.twig(pts, .0011 + .0042 * len, .0009); let s = r() < .5 ? 1 : -1, at = .02 + .05 * r();
    while (at < len) { const t = at / len, p = c.getPoint(t), f = c.getTangent(t), sd = V().crossVectors(up, f).normalize(), rest = len - at;
      if (order > 0 && rest > .16 && r() < .42) { const L = Math.min(rest * (.5 + .5 * r()), .42) * (.6 + .5 * r()), d = f.clone().multiplyScalar(.75).addScaledVector(sd, s * (.75 + .3 * r())).normalize(); if (keep(p, d, L)) this.grow(p, d, up, L, { droop: droop * 1.1, order: order - 1, keep, sag }); }
      else if (r() < .9) { const d = f.clone().multiplyScalar(.8 + .5 * r()).addScaledVector(sd, s * .85).addScaledVector(sag, .1 + .28 * r()).normalize(), k = (.62 + .55 * r()) * clamp(.55 + rest * 3, .55, 1.05); if (keep(p, d, k * .118)) this.shoot(p, d, up, k); }
      s = r() < .85 ? -s : s; at += .017 + .03 * r(); }
    if (keep(c.getPoint(1), dir, .1)) this.shoot(c.getPoint(1), c.getTangent(1).addScaledVector(sag, .15).normalize(), up, .8 + .3 * r());
  }
  /** A whole limb along a curve, with side twigs that are longest a third of the way out. */
  limb(curve, L, up, { gap = .075, reach = .85, from = .12, droop = .35, keep, down = 0, sag = V(0, -1, 0) } = {}) {
    const r = this.r; let at = from * L, s = 1; while (at < L) { const t = at / L, p = curve.getPoint(t), f = curve.getTangent(t), sd = V().crossVectors(up, f).normalize();
      const len = reach * Math.pow(Math.sin(Math.PI * clamp(.16 + .8 * t)), .8) * (.45 + .75 * r()), d = f.clone().multiplyScalar(.55 + .5 * r()).addScaledVector(sd, s * (1 - down * .6)).addScaledVector(sag, down * (.7 + .9 * r()) + .1).addScaledVector(up, (r() - .5) * .35).normalize();
      if (r() > .1) this.grow(p, d, up, len, { droop, order: len > .4 ? 1 : 0, keep, sag }); s = r() < .8 ? -s : s; at += gap * (.4 + 1.3 * r()); }
    this.grow(curve.getPoint(1), curve.getTangent(1), up, reach * .45, { droop, order: 1, keep, sag });
  }
}
/** Four boughs, 4.2 m long: two spread flat and seen from above, two hanging and seen from the side. */
export const BOUGH = { w: 4.2, h: 2.1 };
export const boughAtlas = once(function* (r) {
  const e = env(FOLIAGE_ENV), { w, h } = BOUGH, all = [], rnd = rng(91), wood = new THREE.CylinderGeometry(.8, 1, 1, 6);
  for (let k = 0; k < 4; k++) { const flat = k < 2, s = new Spray(rnd), ox = (k % 2) * w, oy = flat ? h * 1.5 : h * .5 + .78, up = flat ? V(0, 0, 1) : V(0, .55, .8).normalize(), sag = flat ? V(0, 0, -1) : V(0, -1, 0);
    const pts = [0, .25, .5, .75, 1].map(t => V(ox + .03 + t * w * .80, oy + (flat ? (rnd() - .5) * .3 * t : .10 * Math.sin(t * 3) - .42 * t * t), 0)), c = new THREE.CatmullRomCurve3(pts);
    s.limb(c, w * .80, up, flat ? { gap: .085, reach: 1.0, from: .1, droop: .12, sag } : { gap: .085, reach: 1.1, from: .06, droop: .3, down: .8, sag });
    if (!flat) s.limb(c, w * .80, V(0, .4, -.9).normalize(), { gap: .16, reach: 1.0, from: .1, droop: .3, down: 1, sag });
    const lim = 1.02 * h / 2, cy = flat ? oy : h * .5; const inside = x => { const p = V().setFromMatrixPosition(x.m); return Math.abs(p.y - cy) < lim - .05 && p.x > ox && p.x < ox + w - .06; };
    all.push(instances(cardGeo(), shootMaterial(e, null, { plain: true, after: 'ao*=.42+.58*smoothstep(-.22,.10,vPos.z);' }), s.shoots.filter(inside)), instances(wood, mat(e, { plain: true, frag: TWIG_FRAG }), s.twigs.filter(inside)), new THREE.Mesh(tube(pts, t => .034 * (1 - t) + .004, 40, 7), mat(e, { plain: true, frag: 'col=mix(vec3(.16,.10,.07),vec3(.36,.25,.18),vn3(vPos*30.));' }))); }
  yield warm(r, all); { const a = yield* shootAtlas.parts(r); for (const { material: { uniforms: u } } of all) if (u.tC) { u.tC.value = a.c; u.tN.value = a.n; } }
  const o = { w: 2048, h: 1024, box: [0, 2 * w, 0, 2 * h], depth: 4 }; const c = yield* baking(r, all, { ...o, kind: 1, clear: [.12, .20, .07] }); yield; return { c, n: yield* baking(r, all, { ...o, kind: 2 }) };
});
/** Far away the needles blur into one smooth green, so the tufts they grow in, half a metre to a metre across, are put back: light ones and dark gaps. */
const TUFTS = 'float tuft=.56*vn3(vPos*vec3(1.05,1.5,1.05)+vData.a*17.)+.44*vn3(vPos*vec3(2.7,3.6,2.7)+vData.a*31.); t.a+=((tuft-.5)*1.7-.10)*lod*smoothstep(.02,.3,t.a);';
/** Bough cards: x along the limb. vUv.x runs outwards. Data: brightness, warmth, sky share, seed. */
export const boughMaterial = (e, r, { frag = '', vert = '', ...o } = {}) => { const a = boughAtlas(r); return mat(e, { ...CARD, ...o, uniforms: { tC: { value: a.c }, tN: { value: a.n }, ...o.uniforms },
  vert: 'vT=mat3(modelViewMatrix)*instanceMatrix[0].xyz; ' + vert,
  frag: LEAFCARD('vec2((floor(fract(vData.a*9.)*1.999)+vUv.x*.99+.005)*.5,(step(vData.a,.5)+vUv.y*.98+.01)*.5)', '2048.', TUFTS) + 'col=t.rgb*mix(1.,.34+1.22*tuft,.45+.55*lod); col*=mix(vec3(1.),mix(vec3(.90,.98,1.04),vec3(1.12,1.04,.80),tuft),lod); n=normalize(n+uUp*(tuft-.42)*1.1*lod); col*=vData.r*mix(vec3(.92,1.,1.02),vec3(1.10,1.02,.72),vData.g); if(!front&&vData.a<=.5) col=mix(col,vec3(dot(col,vec3(.33)))*vec3(.94,1.20,.98),.14)*.84; rough=.7; spec=.12; ' + frag }); };

/** Bark: rgb = slope across, slope up, height; a = weathering. One tile is about 1.7 m around and 6.4 m tall. */
export const barkTexture = once(function* (r) {
  // Long plates that lock into each other: cells ten times taller than wide, with fibres running up them.
  const H = `vec3 pl(vec2 p,vec2 per,float s){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int k=0;k<15;k++){ vec2 g=vec2(k%5-2,k/5-1),q=mod(i+g,per),o=h22(q+s); vec2 r=g+o-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=h21(q+s+3.); } else b=min(b,d); } return vec3(sqrt(b)-sqrt(a),id,sqrt(a)); }
  vec4 all_(vec2 u){ u=fract(u); vec2 w=u; w.x+=.022*(tn(u*vec2(4.,3.),vec2(4.,3.))-.5)+.012*(tn(u*vec2(14.,16.),vec2(14.,16.))-.5)+.0030*(tn(u*vec2(40.,70.),vec2(40.,70.))-.5);
   vec3 A=pl(w*vec2(15.,3.),vec2(15.,3.),0.),B=pl(w*vec2(41.,9.),vec2(41.,9.),9.); float f=tn(w*vec2(190.,7.),vec2(190.,7.)),f2=tn(w*vec2(430.,26.),vec2(430.,26.)),f3=tn(w*vec2(86.,5.),vec2(86.,5.)),cr=tn(u*vec2(33.,75.),vec2(33.,75.));
   float wd=mix(.10,.30,tn(u*vec2(9.,5.)+3.,vec2(9.,5.))),str_=.26*(f3-.5)+.20*(f-.5)+.10*(f2-.5)+.06*(cr-.5),a=smoothstep(-.10,wd+.14,A.x+str_),b=smoothstep(-.10,.34,B.x+1.1*str_); float h=.10+a*(.30+.08*A.y)+a*b*.20+(.6+.4*a)*(.15*f+.12*f2+.10*f3); return vec4(h,A.y,B.y,f); }`;
  // first the heights, then slopes read off them
  const raw = yield* painting(r, 1024, 2048, 'o=all_(uv);', { head: TILE + H, exact: true });
  yield; const out = yield* painting(r, 1024, 2048, 'ivec2 i=ivec2(gl_FragCoord.xy),S=ivec2(1024,2048); vec4 c=texelFetch(tIn,i,0); float x0=texelFetch(tIn,(i+S-ivec2(1,0))%S,0).x,x1=texelFetch(tIn,(i+ivec2(1,0))%S,0).x,y0=texelFetch(tIn,(i+S-ivec2(0,1))%S,0).x,y1=texelFetch(tIn,(i+ivec2(0,1))%S,0).x; o=vec4(.5+(x0-x1)*3.,.5+(y0-y1)*3.,c.x,.40*tn(uv*vec2(6.,5.)+2.,vec2(6.,5.))+.25*c.y+.15*c.z+.20*c.w);', { head: TILE + 'uniform sampler2D tIn;', uniforms: { tIn: { value: raw } } });
  raw.renderTarget?.dispose(); return out;
});
export const TRUNK = { x: -4.4, z: -4.6, r: 1.35 };       // the hero tree at the height of the branch, metres
/** Strips and strings of bark, from the same texture at a finer scale, lying a little askew. */
const CLOSE = `vec2 cu=vec2(ba*31.+.05*vPos.y+.22*vn2(vec2(ba*40.,vPos.y*.9)),vPos.y/1.35); vec4 c2=texture2D(tBark,cu,-.6),c3=texture2D(tBark,cu*vec2(3.1,2.3)+.37,-.4); float s2=smoothstep(.10,.62,c2.z),s3=smoothstep(.12,.60,c3.z);
 col*=(.50+.36*s2+.30*s3)*(.86+.34*c2.w)*vec3(1.13,.97,.87); col=mix(col,col*vec3(1.22,.92,.74),(1.-s2)*.55); n=normalize(n+bt*((c2.x-.5)*1.5+(c3.x-.5)*.9)+bu*((c2.y-.5)*1.1+(c3.y-.5)*.6)); ao*=.66+.24*s2+.14*s3;`;
/** Bark shading. Needs tBark; `centre` is the trunk's axis (x, z). k: strength of the relief. close: add the single fibres seen from a few metres. */
export const bark = (centre, k = 1, close = false) => /* glsl */`
 float ba=atan(vPos.x-${centre}.x,vPos.z-${centre}.y)*.15915494; vec4 bk=texture2D(tBark,vec2(ba*5.+vData.a*3.,vPos.y/6.4+vData.a*7.),-.4); vec3 bu=toView(vec3(0.,1.,0.)),bt=normalize(cross(bu,n));
 float big=vn2(vec2(ba*9.+vData.a*40.,vPos.y*.16)),moss=vn2(vec2(ba*14.,vPos.y*.5));
 // furrows a hand deep that run for many metres, wandering a little and merging
 float fp=ba*88.+2.6*vn2(vec2(ba*12.+vData.a*9.,vPos.y*.11))+1.1*vn2(vec2(ba*31.,vPos.y*.45)),fd=1.-smoothstep(.0,.62,abs(sin(fp))),fs=cos(fp)*sign(sin(fp))*fd,fk=1.-smoothstep(.5,1.6,fwidth(fp)); fd=mix(.28,fd,fk);
 float hue=fract(vData.a*7.7),hb=smoothstep(.12,.70,bk.z),fib=bk.w; vec3 deep=vec3(.255,.150,.108),cinn=mix(vec3(.400,.235,.165),vec3(.455,.275,.195),hue),gray=mix(vec3(.455,.345,.280),vec3(.500,.405,.340),hue);
 col=mix(deep,cinn,smoothstep(.0,.55,hb)); col=mix(col,gray,smoothstep(.45,1.0,hb*.55+fib*.40+(big-.5)*.65)*.85); col*=(.80+.42*fib)*(1.-.20*fd); col=mix(col,col*vec3(.80,.98,.72)+vec3(.0,.012,.0),smoothstep(.62,.9,moss)*.5);
 n=normalize(n+(bt*((bk.x-.5)*2.+fs*fk*.55)+bu*(bk.y-.5)*1.2)*${(k * 1.15).toFixed(2)}); ao*=(.62+.38*smoothstep(.10,.50,bk.z))*(1.-.30*fd); ${close ? CLOSE : ''} rough=.92; spec=.3; `;

/** The bough the hero shoot belongs to (metres). The branch and shoot levels both draw it, so nothing changes as one fades into the other. */
const LIMB = () => [V(TRUNK.x, -.35, TRUNK.z), V(-2.95, .28, -4.15), V(-1.75, .52, -2.2), V(-.72, .36, -.62), V(-.10, .19, -.30), V(.42, -.12, -.20), V(.95, -.72, -.16)];
const limbR = t => .075 * (1 - t) ** 1.2 + .004 + .085 * Math.exp(-(((t - .165) / .028) ** 2)) + (t < .165 ? .085 * (1 - Math.exp(-(((t - .165) / .028) ** 2))) : 0); // swollen where it leaves the trunk
export const heroBough = once(() => {
  const r = rng(21), S = new Spray(r), hero = shootGeometry(1, 1).stem[0].clone().multiplyScalar(1e-3), main = new THREE.CatmullRomCurve3(LIMB());
  // keep the space in front of the hero shoot clear, all the way back to the camera
  const keep = (p, d, L) => { for (const t of [0, .3, .65, 1]) { const x = p.x + d.x * L * t, y = p.y + d.y * L * t, z = p.z + d.z * L * t; if (z > -.035 && Math.hypot(x, y) < .085 + .34 * Math.max(0, z)) return false; } return true; };
  S.limb(main, 7.6, V(.10, .42, -.9).normalize(), { gap: .062, reach: .72, from: .20, droop: .34, down: .55, keep }); // it hangs, so its undersides face us
  const foot = main.getPoint(.62), way = hero.clone().sub(foot), len = way.length(); S.twig([foot, foot.clone().addScaledVector(way, .35).add(V(0, .018, 0)), foot.clone().addScaledVector(way, .7).add(V(0, .012, 0)), hero], .0032, .0011);
  for (let t = .12, s = 1; t < .97; t += .035 / len * (.7 + .7 * r()), s = -s) { const at = foot.clone().addScaledVector(way, t).add(V(0, .016 * Math.sin(t * 3.1), 0)), d = way.clone().normalize().multiplyScalar(.8).add(V(-way.y, way.x, 0).normalize().multiplyScalar(s * .9)).add(V(0, -.12, -.10)).normalize(); if (keep(at, d, .1)) S.shoot(at, d, V(.1, .3, -.95), .7 + .35 * r()); }
  return S;
});
/** Twigs as smooth, tapering tubes, for close views. k scales metres to the level's unit. */
function twigTubes(curves, k) { const pos = [], nor = [], uv = [], idx = []; for (const { c, r0, r1 } of curves) { const pts = c.points.map(p => p.clone().multiplyScalar(k)), g = tube(pts, t => (r0 + (r1 - r0) * t) * k, 14, 7), o = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.uv.count; i++) uv.push(r0 + (r1 - r0) * g.attributes.uv.getX(i), g.attributes.uv.getY(i)); for (const i of g.index.array) idx.push(i + o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
const WOOD = u => `vec3 pm=vPos*${u}; float k=fbm3(pm*vec3(700.,900.,700.)),l=vn3(pm*vec3(1900.,500.,1900.)); col=mix(vec3(.23,.32,.10),vec3(.43,.26,.12),smoothstep(.0009,.0017,vUv.x+(k-.5)*.0009)); col=mix(col,vec3(.30,.19,.125),smoothstep(.002,.004,vUv.x)); col*=.66+.55*l; rough=.7; spec=.6; ao*=.8;`;
const LIMBWOOD = u => `vec3 pm=vPos*${u}; float k=fbm3(pm*vec3(26.,60.,26.)),f=vn2(vec2(vUv.y*19.,vUv.x*120.+k)),f2=vn2(vec2(vUv.y*52.,vUv.x*420.)),l=smoothstep(.55,.75,fbm3(pm*11.+3.)); col=mix(vec3(.15,.095,.07),vec3(.41,.285,.21),k*.4+f*.35+f2*.3); col=mix(col,vec3(.36,.42,.31),l*.6*smoothstep(-.2,.6,dot(n,uUp))); rough=.9; spec=.4; ao*=.45+.35*f+.3*f2;`;
const stalk = e => mat(e, { frag: 'col=mix(vec3(.24,.33,.10),vec3(.46,.30,.13),smoothstep(.62,.05,vUv.x)); rough=.6;' });
const leafy = (e, detail, frag = '') => mat(e, { head: 'uniform float uDetail;', uniforms: { uDetail: { value: detail } }, frag: NEEDLE_FRAG + 'col*=vData.rgb;' + frag });

export function* buildShoot(quality, renderer) {                       // unit: mm
  const g = new THREE.Group(), e = env(FOLIAGE_ENV); g.userData.env = e;
  const { geo, stem } = shootGeometry(18, 10), r = rng(5), S = heroBough(renderer), mm = s => ({ m: s.m.clone().premultiply(new THREE.Matrix4().makeScale(1e3, 1e3, 1e3)), d: s.d });
  add(g, instances(geo, leafy(e, 1), [{ m: new THREE.Matrix4(), d: [1, 1, 1, .37] }]));
  const wood = mat(e, { frag: `float k=fbm3(vPos*vec3(1.4)),l=vn2(vec2(vUv.x*70.,vUv.y*7.)); col=mix(vec3(.24,.33,.10),vec3(.46,.30,.13),smoothstep(.62,.05,vUv.x+(k-.5)*.5)); col*=.72+.45*l; n=bump(n,k*.22+l*.14); rough=.6; ao*=.75;` });
  add(g, instances(tube(stem, t => 1.05 - .65 * t, 90, 12), wood, [{ m: new THREE.Matrix4() }]));
  yield;
  const near = S.shoots.filter(s => s.p.length() < .17), far = S.shoots.filter(s => s.p.length() >= .17 && s.p.length() < 1.3), low = shootGeometry(10, 6, 11, { flat: true, hero: false });
  add(g, patches(low.geo, leafy(e, .5), near.map(mm), 90, 120, 90), instances(tube(low.stem, t => 1.0 - .6 * t, 40, 7), stalk(e), near.map(mm)), patches(cardGeo(), shootMaterial(e, renderer), far.map(mm), 260, 130, 260));
  yield;
  add(g, new THREE.Mesh(twigTubes(S.curves.filter(c => c.p.length() < .6), 1e3), mat(e, { frag: WOOD('.001') })), new THREE.Mesh(tube(LIMB().map(p => p.multiplyScalar(1e3)), t => limbR(t) * 1e3, 400, 16), mat(e, { frag: LIMBWOOD('.001') })));
  yield;
  add(g, drops(e, geo, r, 210));
  return g;
}
/** Fog drip: beads of water on the needles. Each shows the bright sky upside down, as a small lens does. */
function drops(e, geo, r, count) {
  const p = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv, list = [], q = V();
  for (let t = 0; t < 6000 && list.length < count; t++) { const i = Math.floor(r() * p.count), u = uv.getX(i), w = Math.pow(r(), 3); q.fromBufferAttribute(p, i); const v = uv.getY(i) - Math.round(uv.getY(i) / 4) * 4;
    if (u < .1 || Math.hypot(q.x, q.y) < 4.2 || (Math.abs(v) < .9 && u < .95 && r() < .7)) continue; const R = .13 + .42 * w; q.z += R * .55; list.push({ p: q.toArray(), r: R, c: [1, 1, 1] }); }
  const m = spheres(e, list, { transparent: true, depthWrite: true, spec: 3, rough: .12, frag: `float low=dot(n,uUp),rim=1.-z; vec2 hl=q-vec2(-.36,.42); col=vec3(0.); emis=mix(vec3(.015,.05,.02),vec3(.62,.86,.60),smoothstep(-.1,.95,-low+.25*q.x)*smoothstep(1.02,.62,length(q)))*.9+vec3(3.)*exp(-dot(hl,hl)*90.)+vec3(.5,.55,.5)*exp(-dot(q-vec2(.34,-.5),q-vec2(.34,-.5))*26.); alpha=mix(.42,.95,smoothstep(.35,.95,rim)); alpha=max(alpha,smoothstep(.2,1.,emis.g)); ao=1.; spec=0.;` });
  m.userData.noShadow = true; return m;
}

export function* buildBranch(quality, renderer) {                     // unit: m
  heroBough(renderer); yield;
  const g = new THREE.Group(), e = env({ ...FOLIAGE_ENV, uHaze: .012 }); g.userData.env = e;
  const { geo, stem } = shootGeometry(5, 4), r = rng(22), woody = new THREE.CylinderGeometry(.8, 1, 1, 5, 1, true), S = heroBough(renderer), one = [{ m: trs(V(), null, 1e-3), d: [1, 1, 1, .37] }];
  // other limbs of the same tree, above, below and behind
  const wood = [], more = new Spray(rng(23)); for (const [y, az, L, dr] of [[2.6, .15, 4.6, .24], [3.4, .75, 4.2, .2], [1.7, 1.35, 3.6, .3], [-1.9, .55, 4.4, .3], [-2.9, 1.2, 4.0, .28], [-1.3, -.35, 3.2, .3], [-3.8, .2, 4.6, .3], [4.6, .4, 4.4, .2], [1.2, 2.2, 3.2, .3], [-.6, 2.7, 3.4, .3]]) {
    const dir = V(Math.cos(az), 0, -Math.sin(az)), a = V(TRUNK.x, y, TRUNK.z).addScaledVector(dir, 1.0), pts = [0, .25, .5, .75, 1].map(t => a.clone().addScaledVector(dir, t * L).add(V((r() - .5) * .3 * t, .25 * Math.sin(t * 3) - dr * L * t * t, (r() - .5) * .3 * t))), c = new THREE.CatmullRomCurve3(pts);
    more.limb(c, L, V(-dir.x * .2, 1, -dir.z * .2).normalize(), { gap: .085, reach: .9, from: .16, droop: .4, down: .5, keep: p => p.z < .3 && Math.hypot(p.x, p.y) > .9 }); wood.push(tube(pts, t => .062 * (1 - t) ** 1.1 + .005, 60, 8)); }
  yield;
  const close = .30, near = S.shoots.filter(s => s.p.length() < close), far = [...S.shoots.filter(s => s.p.length() >= close), ...more.shoots], low = shootGeometry(4, 4, 11, { flat: true, hero: false });
  const green = leafy(e, 0), tip = stalk(e), cards = shootMaterial(e, renderer, { frag: 'ao*=mix(1.,.55,smoothstep(-.6,-4.,vPos.z));' });
  yield;
  add(g, instances(geo, green, one), patches(low.geo, green, near, .12, .13, .12), patches(cardGeo(), cards, far.filter(s => s.p.length() < 1.6), .4, .13, .4), patches(cardGeo(), cards, far.filter(s => s.p.length() >= 1.6), 1.6, .13, 1.6));
  yield;
  add(g, patches(woody, mat(e, { frag: TWIG_FRAG }), more.twigs, 1.6, .2, 1.6), new THREE.Mesh(twigTubes(S.curves, 1), mat(e, { frag: WOOD('1.') })), patches(tube(low.stem, t => 1.0 - .6 * t, 12, 5), tip, near, .12, .13, .12), instances(tube(stem, t => 1.05 - .65 * t, 40, 7), tip, one));
  const limbMat = mat(e, { frag: LIMBWOOD('1.') }); add(g, new THREE.Mesh(tube(LIMB(), limbR, 160, 14), limbMat), ...wood.map(w => new THREE.Mesh(w, limbMat)));
  const trunk = new THREE.CylinderGeometry(TRUNK.r * .96, TRUNK.r * 1.04, 16, 96, 40, true); trunk.translate(TRUNK.x, 0, TRUNK.z);
  add(g, instances(trunk, mat(e, { head: 'uniform vec2 uTrunk; uniform sampler2D tBark;', uniforms: { uTrunk: { value: new THREE.Vector2(TRUNK.x, TRUNK.z) }, tBark: { value: barkTexture(renderer) } }, frag: bark('uTrunk', 1.5, true) }), [{ m: new THREE.Matrix4(), d: [1, 1, 1, .5] }]));
  return g;
}
