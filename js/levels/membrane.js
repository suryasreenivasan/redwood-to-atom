// A granum and one of its membranes (unit: nanometre), then chlorophyll and its atoms (unit: angstrom).
import { THREE, V, env, mat, instances, patches, spheres, trs, euler, rod, add } from '../gfx.js';
import { rng } from '../scale.js';
import { buildChlorophyll } from '../chlorophyll.js';

/** Spacing measured in frozen-hydrated spinach grana (Daum et al. 2010): repeat 15.7, lumen 4.5, stromal gap 3.2 nm. */
export const GRANA = { repeat: 15.7, lumen: 4.5, gap: 3.2, membrane: 4.0, y0: -.8, R: 250, discs: 14 };
const D = GRANA, HALF = D.membrane + D.lumen / 2, MID = D.y0 - D.lumen / 2 - D.membrane / 2; // half-thickness and centre of the hero disc
const light = { uSky: [.58, .70, .60], uGround: [.16, .23, .16], uSun: [2.3, 2.15, 1.65], uExp: 1.05 };
/** Things sink into the dark with depth behind the plane in focus, not with distance from the eye. */
const DEEP = z => `float clear_(vec3 P,float d){ return exp(min(0.,P.z+${z.toFixed(1)})*uHaze); }`;

export function* buildGranum() {
  const g = new THREE.Group(), e = env({ ...light, uHaze: .0021 }, DEEP(40)); g.userData.env = e;
  const cut = { value: 400 }, r = rng(6); g.userData.cut = cut;
  const prof = [[0, -1]]; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 10; prof.push([1 - .025 + .025 * Math.cos(a), Math.sin(a)]); } prof.push([0, 1]);
  const disc = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0] * D.R, p[1] * HALF)), 96), H = D.membrane.toFixed(2), LU = (D.lumen / 2).toFixed(2);
  // Where the cut opens a sac we see its inner face; the ray is followed back to the cut plane and the section is drawn there.
  const SECTION = `
   if(vPos.z>uCut) discard; bool cap=!front; vec3 P=vPos; if(cap){ float t=(uCut-vCam.z)/(vPos.z-vCam.z); P=mix(vCam,vPos,t); n=toView(vec3(0.,0.,1.)); at_=P+vec3(0.,0.,3.); }
   float yy=P.y-vBase-lift(P.x,vData.a)-wave(P.xz); float k=abs(yy); if(cap&&k>${(HALF + .5).toFixed(2)}) discard; // the cut does not open this sac here, so its inside cannot be seen
   if(cap){ float w=fwidth(yy); float m=smoothstep(${LU}-w,${LU}+w,k); float far=smoothstep(85.,300.,1./uScale); vec3 lum=mix(vec3(.13,.21,.15),vec3(.50,.60,.38),far); if(far<.99) lum*=.9+.2*vn2(P.xy*.5);
     float c=(k-${LU})/${H}*2.-1.,ac=abs(c); vec3 fat=mix(vec3(.56,.52,.36),vec3(.74,.52,.28),smoothstep(.62,.80,ac)); float row=vBase*1.7+sign(yy)*3.1; // lipid tails inside, heads on both faces
     float gx=P.x/9.2+h11(row)*9.; float gi=floor(gx),rnd=h21(vec2(gi,row)); float rn2=h21(vec2(gi+7.,row)); vec2 bl=vec2((fract(gx)-.5+.10*(rn2-.5))*(2.12+.50*rn2),c*(.76+.10*rn2-.06*rnd)); float lump_=far<.99?.18*(vn2(vec2(P.x*.9,yy*.9)+row)-.5):0.; float blob=1.-smoothstep(.92-w*.2,1.02+w*.2,length(bl)+lump_);
     float bead=.7,bh=.5; vec2 bo=vec2(0.); if(blob>.01&&far<.99){ vec2 bq=vec2(P.x,yy)/1.12+row*3.7,bi=floor(bq),bf=fract(bq); float bd=9.; for(int k=0;k<9;k++){ vec2 g=vec2(k%3-1,k/3-1),o=.2+.6*h22(bi+g),q=g+o-bf; float d=dot(q,q); if(d<bd){ bd=d; bo=-q; bh=h21(bi+g+5.); } } bead=1.-smoothstep(.05,.62,bd); }
     vec3 pr=mix(rnd<.34?vec3(.070,.270,.265):vec3(.125,.310,.095),rnd<.34?vec3(.160,.440,.400):vec3(.245,.470,.150),bh); if(far<.99) fat*=.80+.35*vn2(vec2(P.x*3.4,yy*.5+row)); vec3 dn=vec3(bl*.55+bo*1.25,0.); dn.z=sqrt(max(.10,1.-dot(dn.xy,dn.xy))); n=normalize(mix(n,toView(dn),blob*(1.-far))); ao*=mix(1.,.40+.60*bead,blob*(1.-far)); vec3 near=mix(mix(lum,fat,m),pr,blob); vec3 fl=mix(lum,mix(vec3(.060,.185,.045),vec3(.115,.300,.075),blob*.9),m); col=mix(near,fl,far); wrap=mix(.5,1.,far); spec=.5*blob*(1.-far); rough=.6; ao*=.80+.20*m; }
   else { vec3 mem=mix(vec3(.11,.29,.065),vec3(.21,.43,.105),smoothstep(.30,.62,vn2(P.xz*.16+vBase+yy*.1))); float px=length(fwidth(P.xz)); float b=0.; vec2 c=P.xz/17.; vec2 i0=floor(c); for(int a=0;a<4;a++){ vec2 o=i0+vec2(a&1,a>>1)-.5+0.*c; o=floor(c-.5)+vec2(a&1,a>>1); vec2 q=o+.5+.5*(h22(o+vBase)-.5); b=max(b,1.-smoothstep(.20,.36,length(c-q)));} col=mix(mem,vec3(.32,.52,.17),b*.75*(1.-smoothstep(3.,9.,px)))*mix(.30,1.,smoothstep(100.,420.,1./uScale)); rough=.7; spec=.6; trans=.2; ao*=.55+.45*smoothstep(0.,.9,abs(n.y)+.35*b); } col*=vData.r; `;
  const O = { uniforms: { uCut: cut }, vhead: 'varying vec3 vCam; varying float vBase; float wave(vec2 p){ float d=smoothstep(26.,130.,length(p)); return d*(2.3*sin(p.x*.021+1.3)+1.5*sin(p.x*.047+p.y*.02+.6)+1.1*sin(p.y*.033+2.)); } float lift(float x,float s){ if(s<.01) return 0.; float d=max(0.,abs(x)-235.); return (s-.5)*d*.16+10.*sin(d*.011+s*30.)*smoothstep(0.,160.,d); }', head: 'uniform float uCut; varying vec3 vCam; varying float vBase; float wave(vec2 p){ float d=smoothstep(26.,130.,length(p)); return d*(2.3*sin(p.x*.021+1.3)+1.5*sin(p.x*.047+p.y*.02+.6)+1.1*sin(p.y*.033+2.)); } float lift(float x,float s){ if(s<.01) return 0.; float d=max(0.,abs(x)-235.); return (s-.5)*d*.16+10.*sin(d*.011+s*30.)*smoothstep(0.,160.,d); }',
    vert: 'vCam=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz; vBase=instanceMatrix[3].y; p.y+=lift(p.x+instanceMatrix[3].x,aData.w)+wave(vec2(p.x*instanceMatrix[0].x+instanceMatrix[3].x,p.z*instanceMatrix[2].z+instanceMatrix[3].z));', frag: SECTION };
  const list = [], stack = (x, y, z, n, s, hero) => { let dx = 0, w = .97; for (let k = 0; k < n; k++) { dx = dx * .75 + (r() - .5) * (hero ? 13 : 26); w += (.96 - w) * .4 + (r() - .5) * (hero ? .07 : .13); list.push({ m: trs(V(x + dx, MID + (k - (n >> 1)) * D.repeat + y, z), null, V(s * w, 1, s)), d: [.88 + .24 * r(), r(), 1, 0] }); } };
  stack(0, 0, 0, D.discs, 1, true); stack(-690, 47.1, -190, 9, .85); stack(655, -78.5, -230, 12, .9); stack(-140, 361.1, -300, 8, .9); stack(330, -345.4, -260, 10, 1); stack(-560, -298.3, -330, 7, .8); stack(720, 298.3, -380, 9, .85);
  add(g, instances(disc, mat(e, O), list));
  const sac = new THREE.CapsuleGeometry(HALF, 760, 6, 12, 60); sac.rotateZ(Math.PI / 2); sac.scale(1, 1, 1); { const p = sac.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 22); } sac.computeVertexNormals();
  const arms = []; for (const [k, s] of [[-6, 1], [-5, -1], [-3, 1], [-2, -1], [0, -1], [1, 1], [3, -1], [4, 1], [6, -1], [5, 1]]) arms.push({ m: trs(V(s * 612, MID + k * D.repeat, -70 - 40 * r())), d: [1, 1, 1, .15 + .75 * r()] });
  add(g, instances(sac, mat(e, O), arms));
  yield;
  // enzymes in the stroma (rubisco is about 11 nm across) and the heads of ATP synthase on exposed membranes
  const dots = [], top = MID + 6 * D.repeat + HALF, bottom = MID - 7 * D.repeat - HALF;
  for (let i = 0; i < 2600; i++) { const p = [(r() - .5) * 2000, (r() - .5) * 1100, -r() * 420 - 6]; if (list.some(l => { const q = l.m.elements; return Math.abs(p[1] - q[13]) < 16 && Math.hypot(p[0] - q[12], p[2] - q[14]) < D.R * q[0] + 8; }) || (Math.abs(p[0]) > 200 && p[1] > bottom - 45 && p[1] < top + 45)) continue; const v = .7 + .5 * r(); dots.push({ p, r: 4.6 + 1.6 * r(), c: [.30 * v, .41 * v, .19 * v] }); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 238, z = -Math.abs(Math.sin(a) * d), s = i % 2 ? 1 : -1; dots.push({ p: [Math.cos(a) * d, s > 0 ? top + 8 : bottom - 8, z - 6], r: 5.2, c: [.72, .48, .20] }); }
  add(g, spheres(e, dots, { spec: .5, rough: .7 })); return g;
}

/** A folded protein as a chemist's space-filling model: beads of a few atoms each, packed in lobes. The surface is worked out once,
 *  by asking how far out the beads reach in every direction, and stored with its creases (uv.x) and one random number per bead (uv.y). */
function beadBody(seed, detail, lobes, R = .60) {
  const r = rng(seed), beads = []; for (const [cx, cy, cz, ax, ay, az] of lobes) { const n = Math.round(1.15 * (ax * ay + ay * az + ax * az) / (R * R)); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + r() * .5, s = Math.sqrt(1 - y * y), k = .74 + .20 * r(); beads.push([cx + Math.cos(a) * s * ax * k, cy + y * ay * k, cz + Math.sin(a) * s * az * k, R * (.80 + .45 * r()), r()]); } }
  const ico = new THREE.IcosahedronGeometry(1, detail), p = ico.attributes.position, keys = new Map(), pos = [], nor = [], uv = [], idx = [];
  const hit = (x, y, z) => { let t = .4, w = beads[0]; for (const b of beads) { const d = x * b[0] + y * b[1] + z * b[2], q = b[3] * b[3] - (b[0] * b[0] + b[1] * b[1] + b[2] * b[2] - d * d); if (q > 0 && d + Math.sqrt(q) > t) { t = d + Math.sqrt(q); w = b; } } return [t, w]; };
  for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(4) + p.getY(i).toFixed(4) + p.getZ(i).toFixed(4); let j = keys.get(k); if (j === undefined) { j = pos.length / 3; keys.set(k, j); const d = V(p.getX(i), p.getY(i), p.getZ(i)), [t, w] = hit(d.x, d.y, d.z), q = d.clone().multiplyScalar(t), n = V(q.x - w[0], q.y - w[1], q.z - w[2]).normalize(); if (!(n.dot(d) > .05)) n.copy(d);
    pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(Math.max(0, n.dot(d)), w[4]); } idx.push(j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const LHC = [0, 1, 2].map(k => [Math.cos(k * 2.0944) * 1.75, 0, Math.sin(k * 2.0944) * 1.75, 1.85, 2.45, 1.85]), CORE = [[-2.1, 0, 0, 2.3, 2.7, 2.7], [2.1, 0, 0, 2.3, 2.7, 2.7], [0, .2, 0, 1.8, 2.5, 2.2]], EXTRA = [[0, 0, 0, 1.3, 1.1, 1.3]];

let chlor; export const chlorophyll = () => chlor ||= buildChlorophyll();
/** Where the pigments of the hero light-harvesting trimer sit (nm). Two layers, rings standing upright in the membrane. */
export function trimer() {
  const r = rng(14), c0 = V(.3, D.y0, -1.35), centre = c0.clone().add(V(1.15, 0, -1.75)), chl = [], mono = [];
  const hero = euler(-.14, Math.PI + .28, -.06);
  for (let m = 0; m < 3; m++) { const q = euler(0, m * 2 * Math.PI / 3, 0), at = p => p.clone().sub(centre).applyQuaternion(q).add(centre); mono.push(at(c0));
    for (let i = 0; i < 14; i++) { const upper = i < 8, n = upper ? 8 : 6, a0 = Math.atan2(1.35, -.3), a = a0 + (upper ? i / 8 : (i - 7.5) / 6) * 6.2832, rr = 1.383, p = V(c0.x + Math.cos(a) * rr, upper ? 0 : D.y0 - 1.0, c0.z + Math.sin(a) * rr);
      if (m === 0 && i === 0) { chl.push({ p: V(), q: hero, hero: true }); continue; }
      const rot = euler((r() - .5) * .5, Math.PI / 2 - a + (r() - .5) * .8, upper ? .1 + r() * .3 : Math.PI + r() * .3, 'YXZ'); chl.push({ p: at(p), q: q.clone().multiply(rot) }); } }
  return { chl, mono, centre };
}
const EL = { C: [.43, .46, .47], H: [.86, .88, .88], N: [.20, .36, .86], O: [.82, .16, .12], Mg: [.42, .80, .16] };
const helixPoints = (a, b, r = .23, pitch = .54) => { const d = b.clone().sub(a), L = d.length(), n = Math.ceil(L / pitch * 11), u = d.clone().normalize(), s = V().crossVectors(u, V(.3, .1, 1)).normalize(), t = V().crossVectors(u, s); return Array.from({ length: n + 1 }, (_, i) => { const f = i / n * L, w = f / pitch * 6.2832; return a.clone().addScaledVector(u, f).addScaledVector(s, r * Math.cos(w)).addScaledVector(t, r * Math.sin(w)); }); };
function helices(k) { const { mono, centre } = trimer(), out = []; mono.forEach((c, m) => { const o = c.clone().sub(centre).normalize(), side = V(-o.z, 0, o.x);
  for (const [x, z, tx, tz, h] of [[.42, .1, .9, .5, 2.4], [-.42, -.1, -.9, -.5, 2.4], [.05, .95, .15, .1, 1.7]]) { const at = (s) => c.clone().addScaledVector(side, x + tx * s * .5 - tx * 0).addScaledVector(o, z + tz * s * .4).add(V(0, s * h, 0)); out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPoints(at(-1), at(1)).map(p => p.multiplyScalar(k))), 220, .085 * k, 6)); } }); return out; }

export function* buildMembrane(quality) {             // unit: nm
  const g = new THREE.Group(), e = env({ ...light, uHaze: .042 }, DEEP(4)); g.userData.env = e; const r = rng(44), T = trimer();
  const centres = []; for (let k = -3; k <= 3; k++) centres.push([D.y0 + k * D.repeat, 1], [D.y0 + k * D.repeat + D.gap + D.membrane, -1]);
  const heads = [], tails = [], prot = [[], [], []], psii = [[], [], []], oec = [];
  for (const [y, s] of centres) { if (Math.abs(y) > 34) continue; const hero = y === D.y0, blobs = [];           // s: +1 when the stroma is above this membrane
    for (let i = 0; i < 15; i++) for (let j = 0; j < 5; j++) { const x = (i - 7 + (j % 2) * .5) * 8.7 + (r() - .5) * 1.2, z = -2.4 - j * 7.4 + (r() - .5) * 1.4; if (hero && Math.hypot(x - T.centre.x, z - T.centre.z) < 7.4) continue; const core = r() < .34; blobs.push([x, z, core ? 4.3 : 3.5]);
      const v = .85 + .3 * r(), sc = .96 + .08 * r(), kind = core ? psii : prot, near = Math.abs(y - D.y0) < 9 && j < 2 && Math.abs(x) < 34; kind[near ? 0 : j < 2 ? 1 : 2].push({ m: trs(V(x, y - (core ? s * .3 : 0), z), euler(0, core ? (r() - .5) * 1.2 : r() * 6, 0), sc), d: [v, v, v, r()] }); if (core) for (const w of [-1.5, 1.5]) oec.push({ m: trs(V(x + w, y - s * 3.1, z), euler(0, r() * 6, 0), 1), d: [v, v, v, r()] }); }
    if (hero) blobs.push([T.centre.x, T.centre.z, 3.7]);
    const near = Math.abs(y) < 14, step = near ? .84 : 1.3;
    for (let x = -56; x < 56; x += step) for (let z = near ? (hero ? .6 : 1.2) : 0; z > (near ? -11 : -5) * (quality < 1 ? .6 : 1); z -= step) { const px = x + (r() - .5) * .35, pz = z + (r() - .5) * .35; if (blobs.some(b => Math.hypot(px - b[0], pz - b[1]) < b[2])) continue; if (hero && Math.hypot(px, pz) < 2.7 && pz > -1) continue;
      for (const l of [1, -1]) { const hy = y + l * (D.membrane / 2 - .24) + (r() - .5) * .16, v = .85 + .3 * r(); heads.push({ p: [px, hy, pz], r: near ? .36 : .5, c: [.78 * v, .53 * v, .27 * v] }); if (near) for (const w of [-.14, .16]) { const a = V(px + w, hy - l * .3, pz + w * .5), b = V(px + w * 2 + (r() - .5) * .35, y + l * .12, pz + (r() - .5) * .4); tails.push({ m: rod(a, b, .075), d: [.70, .64, .43, 0] }); } } } }
  yield;
  add(g, spheres(e, heads, { spec: .9, rough: .42 }), instances(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), mat(e, { frag: 'spec=.5; rough=.6; trans=.3;' }), tails));
  const skin = (a, b) => mat(e, { frag: `float tone_=vUv.y; col=mix(${a},${b},tone_)*vData.rgb; ao*=.28+.72*smoothstep(.25,.98,vUv.x); rough=.62; spec=.75; wrap=.12; trans=.18;` });
  const green = skin('vec3(.125,.310,.095)', 'vec3(.245,.470,.150)'), teal = skin('vec3(.070,.270,.265)', 'vec3(.160,.440,.400)'), slate = skin('vec3(.130,.235,.330)', 'vec3(.255,.400,.480)');
  [16, 10, 7].forEach((d, i) => add(g, patches(beadBody(5, d, LHC), green, prot[i], 14, 4.6, 8), patches(beadBody(8, d, CORE), teal, psii[i], 14, 5.2, 8)));
  add(g, patches(beadBody(11, 7, EXTRA, .42), slate, oec, 14, 2, 8));
  yield;
  const lump = new THREE.IcosahedronGeometry(1, 8), bumpy = { vhead: 'float lumps(vec3 q,float s){ return .84+.26*fbm3(q*2.1+s*40.); }', vert: 'p*=lumps(p,aData.w);' };
  // the hero light-harvesting trimer: helices, pigments and a ghost of its outer surface
  const ribbon = mat(e, { frag: 'col=mix(vec3(.50,.66,.55),vec3(.70,.79,.62),n.y*.5+.5); spec=1.; rough=.4;' }); helices(1).forEach(h => g.add(new THREE.Mesh(h, ribbon)));
  const mol = chlorophyll(), balls = [], q = V(); for (const c of T.chl) mol.atoms.forEach(a => { if (a.el === 'H') return; q.fromArray(a.p).multiplyScalar(.1).applyQuaternion(c.q).add(c.p); const cc = c.hero ? [.46, .84, .16] : [.13, .44, .10]; balls.push({ p: q.toArray(), r: a.el === 'Mg' ? .13 : .085, c: a.el === 'Mg' ? [.95, 1, .55] : cc }); });
  add(g, spheres(e, balls, { spec: .9, rough: .4 }));
  const ghost = instances(lump, mat(e, { ...bumpy, transparent: true, depthWrite: false, side: THREE.FrontSide, frag: 'float f=1.-abs(dot(n,v)); col=vec3(.40,.68,.36); alpha=.02+.30*pow(f,2.4); spec=.3; rough=.5;' }), T.mono.map(c => ({ m: trs(c, null, V(2.35, 2.5, 2.35)), d: [1, 1, 1, .5] }))); ghost.renderOrder = 3; g.add(ghost);
  return g;
}

/** Hydrogen-like shells with Slater's screening rules: [electrons, principal quantum number, zeta in 1/bohr]. */
export const SHELLS = { Mg: [[2, 1, 11.7], [8, 2, 3.925]], N: [[2, 1, 6.7], [5, 2, 1.95]], C: [[2, 1, 5.7], [4, 2, 1.625]], O: [[2, 1, 7.7], [6, 2, 2.275]], H: [[1, 1, 1]] };
export const BOHR = .529177;                             // angstrom
export function sampleRadius(n, zeta, r) {             // r^(2n) e^(-2 zeta r) is a gamma distribution: a sum of exponentials
  let s = 0; for (let i = 0; i < 2 * n + 1; i++) s -= Math.log(1 - r()); return s / (2 * zeta) * BOHR; }

export function* buildMolecule(quality) {             // unit: angstrom
  const g = new THREE.Group(), e = env({ uSky: [.55, .64, .64], uGround: [.14, .19, .19], uSun: [2.3, 2.15, 1.75], uExp: 1.05 }); g.userData.env = e;
  const mol = chlorophyll(), T = trimer(), cloud = { value: 0 }; g.userData.cloud = cloud; const R = { C: .34, H: .21, N: .37, O: .36, Mg: .62 };
  const tint = { head: 'uniform float uCloud;', vhead: 'uniform float uShrink;', uniforms: { uCloud: cloud } }, hide = '', thin = 'p.xz*=1.-uShrink; ', dim = 'float dk=mix(1.,.16+.44*exp(min(0.,vPos.z-2.)*.060),uDim)*(1.-uCloud); col*=dk; spec*=dk;', near = { value: 0 }; g.userData.dim = near; tint.uniforms.uDim = near; tint.head += ' uniform float uDim;';
  const hero = T.chl[0], at = (c, p) => V(...p).applyQuaternion(c.q).add(c.p.clone().multiplyScalar(10)), pos = mol.atoms.map(a => at(hero, a.p));
  add(g, spheres(e, mol.atoms.map((a, i) => ({ p: pos[i].toArray(), r: R[a.el], c: EL[a.el] })), { ...tint, frag: hide, spec: 1.3, rough: .30 }));
  const sticks = []; mol.bonds.forEach(([a, b, o]) => { const m = pos[a].clone().lerp(pos[b], .5), rr = mol.atoms[b].el === 'H' ? .085 : a === 0 ? .07 : .115; for (const [x, y, k] of [[pos[a], m, a], [m, pos[b], b]]) { const c = EL[mol.atoms[k].el]; sticks.push({ m: rod(x, y, rr), d: [...c, 0] }); } });
  add(g, instances(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), mat(e, { ...tint, vert: thin, frag: hide + 'spec=1.1; rough=.34;' }), sticks));
  // neighbouring pigments and helices, dimmed so the hero stays readable
  const far = []; for (const c of T.chl) { if (c.hero || c.p.length() > 3.6) continue; mol.atoms.forEach(a => { if (a.el === 'H') return; const p = at(c, a.p); if (p.z > -4.5) return; /* keep the hero in plain view */ far.push({ p: p.toArray(), r: a.el === 'Mg' ? 1.3 : .85, c: a.el === 'Mg' ? [.95, 1, .55] : [.16, .56, .14] }); }); }
  add(g, spheres(e, far, { ...tint, frag: dim, spec: .5 }));
  const ribbon = mat(e, { ...tint, frag: 'col=mix(vec3(.50,.66,.55),vec3(.70,.79,.62),n.y*.5+.5); spec=1.; rough=.4;' + dim + 'if(uCloud>.97) discard;' }); helices(10).forEach(h => g.add(new THREE.Mesh(h, ribbon)));
  yield;
  // electron clouds: each dot is one random draw of where an electron could be found
  const p = [], c = [], r = rng(99), CC = { Mg: [.62, 1, .34], N: [.42, .60, 1], C: [.50, .54, .53], O: [1, .42, .34], H: [.9, .9, .9] };
  mol.atoms.forEach((a, i) => { const d = pos[i].length(); if (d > 5.2) return; const per = (a.el === 'Mg' ? 1700 : a.el === 'N' ? 1500 : 620) * quality; for (const [ne, n, z] of SHELLS[a.el]) for (let k = 0; k < ne * per; k++) { const rr = sampleRadius(n, z, r), u = 2 * r() - 1, f = r() * 6.2832, s = Math.sqrt(1 - u * u); p.push(pos[i].x + rr * s * Math.cos(f), pos[i].y + rr * u, pos[i].z + rr * s * Math.sin(f)); const w = n === 1 && a.el !== 'H' ? 1.25 : 1; c.push(...CC[a.el].map(v => v * w)); } });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uCloud: cloud, uSize: { value: 2 }, uGain: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uSize; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=uSize; }',
    fragmentShader: 'varying vec3 vC; uniform float uCloud,uGain; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*3.)*uCloud*uGain; gl_FragColor=vec4(vC,a); }' }));
  pts.frustumCulled = false; pts.renderOrder = 9; g.add(pts); g.userData.points = pts; g.userData.dots = quality;
  // the same draws, a few of them, as large faint discs: together they glow where the dots are thick
  const few = 14, gp = [], gc = []; for (let i = 0; i < p.length / 3; i += few) { gp.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); gc.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const hm = pts.material.clone(); hm.uniforms.uCloud = cloud; const halo = new THREE.Points(hg, hm); halo.frustumCulled = false; halo.renderOrder = 8; g.add(halo); g.userData.halo = halo;
  return g;
}
