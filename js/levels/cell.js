// Inside the leaf. Unit: micrometre. Origin: a thylakoid membrane inside the hero chloroplast.
import { THREE, V, env, mat, instances, patches, painting, once, spheres, trs, aim, euler, add } from '../gfx.js';
import { rng } from '../scale.js';

export const CHL = { x: 2.7, y: 1.12, z: 1.9 };             // half-axes of the hero chloroplast
export function chloroplastGeometry(detail = 24) { // a lens, a little fuller than an ellipsoid and fatter at one end
  const s = new THREE.SphereGeometry(1, detail * 2, detail), p = s.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * CHL.x, Math.sign(y) * Math.pow(Math.abs(y), .88) * CHL.y * (1 + .1 * x), p.getZ(i) * CHL.z); }
  s.computeVertexNormals(); return s; }
/** Outside of a chloroplast: a clear skin over deep green; the grana inside show through as faint, darker grains, as in a light microscope. */
export const OUTSIDE = /* glsl */`
 float dot_=texture2D(tDots,(vObj.xz*2.7+vData.a*17.)*.0625).r,rim_=1.-abs(dot(n,v));
 col=mix(vec3(.215,.415,.070),vec3(.105,.270,.035),dot_*.55)*vData.rgb; col=mix(col,vec3(.36,.56,.13),pow(rim_,2.5)*.65); col*=.88+.24*vn3(vPos*.55); rough=.6; spec=.38; wrap=.45; trans=.85; tint=vec3(1.1,1.2,.45); `;
/** The grains, sixteen by sixteen, worked out once. */
const dotTexture = once(r => painting(r, 512, 512, 'vec2 q=uv*16.,i=floor(q); float d=0.; for(int k=0;k<9;k++){ vec2 g=i+vec2(k%3-1,k/3-1),c=g+.15+.7*h22(mod(g,16.)); d=max(d,(.6+.4*h21(mod(g,16.)+7.))*(1.-smoothstep(.05,.55,length(q-c)))); } o=vec4(d);')), DOTS = r => ({ head: 'uniform sampler2D tDots; ', uniforms: { tDots: { value: dotTexture(r) } } });
/** Depth of clear water and protoplasm: things sink into the light behind them with distance from the plane in focus. */
const DEEP = (z, k) => `float clear_(vec3 P,float d){ return exp(min(0.,P.z-${z.toFixed(2)})*uHaze)*(1.-smoothstep(${(z + 4 * k).toFixed(2)},${(z + 14 * k).toFixed(2)},P.z)*.35); }`;
export function* buildCell(quality, renderer) {
  yield* dotTexture.parts(renderer);
  const g = new THREE.Group(), e = env({ uSky: [.50, .62, .36], uGround: [.24, .34, .13], uSun: [2.3, 2.2, 1.5], uHaze: .030, uExp: 1.05 }, DEEP(1, 1)); g.userData.env = e;
  e.uNear.value.set(.12, .5);
  const r = rng(9), cells = [{ c: V(-1.5, 15.2, -5), r: V(19, 16.6, 16), hero: 1 }];
  const spots = [[-34, -17, -12], [2, -21, -16], [36, -14, -10], [38, 19, -14], [-39, 20, -12], [4, 49, -18], [-30, 50, -20], [36, 52, -18], [-16, -50, -18], [22, -48, -20], [70, 2, -24], [-72, 4, -24], [-14, 6, -46], [22, 14, -48], [-44, -8, -52], [48, 34, -52], [6, 44, -56], [-30, 30, -52], [10, -30, -52], [66, -34, -30], [-62, -36, -30]];
  for (const s of spots) cells.push({ c: V(...s), r: V(15 + r() * 5, 14 + r() * 4, 14 + r() * 4) });
  const blob = new THREE.IcosahedronGeometry(1, 14), walls = [], chl = [], mito = [], vac = [], nuc = [], lens = chloroplastGeometry(12), mg = new THREE.CapsuleGeometry(.30, .9, 4, 10);
  for (const c of cells) { const q = c.hero ? null : euler(r() * 3, r() * 3, r() * 3); walls.push({ m: trs(c.c, q, c.r), d: [1, 1, 1, c.hero ? 0 : r()] }); vac.push({ m: trs(c.c.clone().add(V(1, 1.2, -1)), q, c.r.clone().multiplyScalar(.70)), d: [1, 1, 1, r()] });
    const nd = V(-.62, .35, .55).applyAxisAngle(V(0, 0, 1), c.hero ? 0 : r() * 6).multiply(c.r).multiplyScalar(.72); nuc.push({ m: trs(c.c.clone().add(nd), null, 3.3), d: [1, 1, 1, r()] });
    const N = Math.floor((c.hero ? 104 : 66) * (quality < 1 && !c.hero ? .6 : 1)), placed = [];
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, a = i * 2.39996 + r() * .5, s = Math.sqrt(1 - y * y), d = V(Math.cos(a) * s, y + (r() - .5) * .08, Math.sin(a) * s).normalize(), p = d.clone().multiply(c.r).multiplyScalar(.895 + .02 * r());
      const nn = d.clone().divide(c.r); if (q) { p.applyQuaternion(q); nn.applyQuaternion(q); } const at = c.c.clone().add(p);
      if (at.length() < 5.2 || at.distanceTo(nuc[nuc.length - 1].m ? V().setFromMatrixPosition(nuc[nuc.length - 1].m) : at) < 4.4) continue; // the hero chloroplast belongs to the next level
      if (placed.some(o => o.distanceTo(at) < 3.5)) continue; placed.push(at);
      const v = .82 + .36 * r(), t = aim(nn).multiply(euler((r() - .5) * .3, r() * 6.28, (r() - .5) * .3)); chl.push({ m: trs(at, t, V(.80 + .34 * r(), .85 + .35 * r(), .84 + .3 * r())), d: [v * (.92 + .2 * r()), v, v * .9, r()] });
      if (i % 3 === 0) { const mp = c.c.clone().add(p.clone().multiplyScalar(.87).add(V((r() - .5) * 4, (r() - .5) * 4, (r() - .5) * 4))); if (mp.length() > 5) mito.push({ m: trs(mp, euler(r() * 6, r() * 6, 0), .8 + .4 * r()), d: [1, 1, 1, r()] }); } } }
  yield;
  const skin = mat(e, { ...DOTS(renderer), frag: OUTSIDE }), close = c => { const a = c.m.elements; return Math.hypot(a[12], a[13], a[14]) < 26; };
  add(g, instances(lens, skin, chl.filter(close)), patches(chloroplastGeometry(6), skin, chl.filter(c => !close(c)), 30, 3, 30), instances(mg, mat(e, { frag: 'col=mix(vec3(.58,.36,.20),vec3(.76,.54,.33),vn3(vPos*4.)); wrap=.4; trans=.5; rough=.5;' }), mito));
  const kern = instances(new THREE.SphereGeometry(1, 36, 24), mat(e, { transparent: true, depthWrite: false, side: THREE.FrontSide, frag: 'float f=1.-abs(dot(n,v)); float s=fbm3(vObj*3.4+vData.a*9.); col=mix(vec3(.46,.33,.62),vec3(.61,.47,.76),smoothstep(.25,.75,s)); n=bump(n,s*.10); float nu=length(vObj-vec3(.22,.12,.30)+.1*s); col=mix(vec3(.30,.16,.46),col,smoothstep(.24,.42,nu)); col=mix(col,vec3(.80,.76,.90),pow(f,3.)*.7); alpha=.86+.14*f; wrap=.4; trans=.5; tint=vec3(1.,.85,1.1); rough=.5; spec=.4;' }), nuc);
  const shell = (list, frag, order) => { const m = instances(blob, mat(e, { transparent: true, depthWrite: false, side: THREE.FrontSide, vert: 'float k=vn3(p*1.9+aData.w*31.)-.5; p*=1.+k*.13; ', frag }), list); m.renderOrder = order; m.userData.noShadow = true; return m; };
  add(g, kern, shell(vac, 'float f=1.-abs(dot(n,v)); if(f<.70) discard; col=vec3(.62,.78,.46); alpha=.18*smoothstep(.72,.97,f); spec=.5; rough=.35; trans=.5;', 2));
  // cell wall: clear, and brighter than anything else where you look along it, with the dark edge that bent light leaves beside it
  add(g, shell(walls, 'float f=1.-abs(dot(n,v)); if(f<.48) discard; float a=smoothstep(.78,.90,f)*(1.-.35*smoothstep(.93,.99,f)),b=smoothstep(.50,.78,f)*(1.-a); col=mix(vec3(.16,.27,.08),vec3(.86,.94,.66),a); emis=lin(col)*a*.45; alpha=(.45*b+.97*a)*mix(.8,1.,step(vData.a,.0001)); spec=.5; rough=.3; trans=.4;', 3));
  return g;
}

/** The hero chloroplast, cut open. Unit: micrometre. */
export function* buildChloroplast(quality, renderer) {
  yield* dotTexture.parts(renderer);
  const g = new THREE.Group(), e = env({ uSky: [.95, 1.10, .76], uGround: [.40, .54, .27], uSun: [2.5, 2.35, 1.6], uHaze: .75, uExp: 1.2 }, 'float clear_(vec3 P,float d){ return exp(min(0.,P.z+.12)*uHaze); }'); g.userData.env = e;
  const cut = { value: 3 }; g.userData.cut = cut; const r = rng(31), dots = DOTS(renderer), C = { head: dots.head + 'uniform float uCut;', uniforms: { ...dots.uniforms, uCut: cut } };
  const outer = chloroplastGeometry(48), shell = (k, frag) => instances(outer, mat(e, { ...C, frag }), [{ m: trs(V(0, -.05, 0), null, k), d: [1, 1, 1, .2] }]);
  const flow = x => .055 * (1 - Math.cos(1.45 * x)), lean = x => Math.atan(.055 * 1.45 * Math.sin(1.45 * x)); // everything follows the curve of the chloroplast
  // two envelope membranes; the cut edge shows both as pale lines
  const LINE = w => `float cl=(uCut-vPos.z)/max(fwidth(vPos.z),1e-4),ew=1.-smoothstep(${w},${w}+1.2,cl); if(uCut<1.8){ col=mix(col,vec3(.60,.74,.38),ew); }`;
  add(g, shell(1, `if(vPos.z>uCut) discard; if(front){${OUTSIDE} col*=.74;} else { col=vec3(.25,.40,.13)*(.75+.5*fbm3(vPos*9.)); rough=.8; spec=.3; } ${LINE('1.6')}`));
  add(g, shell(.972, `if(vPos.z>uCut||front) discard; col=vec3(.27,.42,.16)*(.75+.5*fbm3(vPos*9.)); rough=.8; spec=.3; ${LINE('1.4')}`));
  const inside = (x, y, z, k) => (x / CHL.x) ** 2 + Math.pow(Math.abs((y + .05) / (CHL.y * (1 + .1 * x / CHL.x))), 2.27) + (z / CHL.z) ** 2 < k;
  const starch = [{ p: V(-1.32, .22, -.1), s: V(.52, .2, .34) }, { p: V(1.36, -.38, -.12), s: V(.40, .15, .3) }], grana = [{ x: 0, y: -.0129, z: -.25, r: .25, h: .217 }];
  const clash = (c, gap) => starch.some(s => ((c.x - s.p.x) / (s.s.x + c.r)) ** 2 + ((c.y - s.p.y) / (s.s.y + c.h * .55)) ** 2 < 1) || grana.some(o => Math.hypot(o.x - c.x, o.z - c.z) < (o.r + c.r) * gap && Math.abs(o.y - c.y) < (o.h + c.h) / 2 + .035);
  // first the stacks that touch the cut, packed as tightly as in a section through a spinach leaf; then the ones behind
  for (let i = 0; i < 26000 && grana.length < 330; i++) { const front = i < 17000, R = .15 + r() * .12, c = { x: (r() * 2 - 1) * 2.55, y: (r() * 2 - 1) * .98, z: front ? -(R + .01 + .10 * r()) : -.7 - r() * .95, r: R, h: .0157 * Math.floor(4 + (i < 6000 ? 7 : 0) + 13 * Math.pow(r(), 1.6)) };
    if (![1, -1].every(k => inside(c.x + k * c.r, c.y + flow(c.x) + k * c.h / 2, c.z, .84) && inside(c.x - k * c.r, c.y + flow(c.x) + k * c.h / 2, c.z, .84)) || clash(c, front ? 1.03 : 1.05)) continue; grana.push(c); }
  yield;
  const prof = [[0, -.5], [.96, -.5], [1, -.46], [1, .46], [.96, .5], [0, .5]].map(p => new THREE.Vector2(...p)), cyl = new THREE.LatheGeometry(prof, 32);
  add(g, instances(cyl, mat(e, { frag: `float y=vObj.y*vData.g/.0157+vData.r; float px=fwidth(y); float s=smoothstep(.24,.40,abs(fract(y)-.5)); s=mix(s,.42,smoothstep(.35,.9,px));
    vec3 a=vec3(.185,.390,.085)*(.75+.5*vData.a),b=vec3(.030,.095,.020); float gr=vn2(vec2(atan(vObj.x,vObj.z)*18.+floor(y)*7.,floor(y))); col=abs(vObj.y)<.47?mix(a*(.82+.36*gr),b,s):a*1.05*(.78+.44*vn2(vPos.xz*75.)); ao*=abs(vObj.y)<.47?1.-.45*s:.85; rough=.6; spec=.6; wrap=.2; trans=.25;` }), grana.map((c, i) => ({ m: trs(V(c.x, c.y + (i ? flow(c.x) : 0), c.z), i ? euler((r() - .5) * .10, 0, lean(c.x) + (r() - .5) * .16) : null, V(c.r, c.h, c.r)), d: [c.y / .0157 + .822, c.h, 1, r()] }))));
  // stroma thylakoids: long, nearly parallel sheets that run from stack to stack
  const sheets = []; for (let y = -1.0; y <= .92; y += .041) { const yy = y + (r() - .5) * .016, w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(yy + .05) / 1.12, 2.27)), .5); if (w > .25) sheets.push({ m: trs(V(0, yy, 0), null, V(w * .94, 1, w * .94)), d: [1, 1, 1, r()] }); }
  const sheet = new THREE.PlaneGeometry(CHL.x * 2, CHL.z * 2, 80, 16); sheet.rotateX(-Math.PI / 2);
  add(g, instances(sheet, mat(e, { vert: 'p.y+=.055*(1.-cos(1.45*p.x*length(instanceMatrix[0].xyz)))+.012*sin(p.x*2.6+aData.w*6.)+.010*sin(p.x*7.3+p.z*3.+aData.w*90.);', frag: `if(vPos.z>.02||length(vObj.xz/vec2(${CHL.x},${CHL.z}))>1.) discard; { vec3 w_=vPos/vec3(${CHL.x},${CHL.y},${CHL.z}); if(w_.x*w_.x+pow(abs((vPos.y+.05)/(${CHL.y}*(1.+.1*w_.x))),2.27)+w_.z*w_.z>.90) discard; } float k=fbm2(vObj.xz*vec2(1.7,2.6)+vData.a*60.); if(k<.47) discard;
    if(length(vPos.xz-vec2(0.,-.25))<.245&&abs(vPos.y)<.12) discard; for(int i=0;i<2;i++){ vec3 c=i==0?vec3(-1.32,.22,-.1):vec3(1.36,-.38,-.12),s=i==0?vec3(.55,.215,.37):vec3(.43,.165,.33); if(length((vPos-c)/s)<1.) discard; } col=mix(vec3(.150,.300,.070),vec3(.100,.225,.050),vData.a)*(.8+.4*vn2(vPos.xz*60.)); float ed=1.-smoothstep(0.,.014,.02-vPos.z); ed=max(ed,(1.-smoothstep(.47,.478,k))*.6); col=mix(col,vec3(.30,.47,.14),ed); ao*=.65+.35*ed; rough=.7; spec=.4; trans=.4;` }), sheets));
  const ball = new THREE.SphereGeometry(1, 36, 24);
  add(g, instances(ball, mat(e, { frag: 'float s=vn3(vPos*9.); col=mix(vec3(.72,.73,.60),vec3(.84,.84,.74),s); n=bump(n,s*.02); rough=.5; spec=.7; trans=.5; tint=vec3(1.,1.,.8);' }), starch.map(s => ({ m: trs(s.p, euler(0, 0, .06), s.s), d: [1, 1, 1, 0] }))));
  yield;
  const free = (p, m) => !grana.some(c => Math.hypot(c.x - p.x, c.z - p.z) < c.r + m && Math.abs(c.y - p.y) < c.h / 2 + m) && !starch.some(s => ((p.x - s.p.x) / (s.s.x + m)) ** 2 + ((p.y - s.p.y) / (s.s.y + m)) ** 2 + ((p.z - s.p.z) / (s.s.z + m)) ** 2 < 1);
  const glob = []; for (let i = 0; i < 900 && glob.length < 30; i++) { const p = V((r() * 2 - 1) * 2.3, (r() * 2 - 1) * .85, -.03 - r() * .3); if (inside(p.x, p.y, p.z, .75) && free(p, .05)) glob.push({ m: trs(p, null, .024 + r() * .026), d: [1, 1, 1, 0] }); }
  add(g, instances(ball, mat(e, { frag: 'col=vec3(.58,.42,.12); rough=.35; trans=.6; tint=vec3(1.3,1.,.5);' }), glob));
  // the stroma itself is thick with enzymes and ribosomes
  const grain = []; for (let i = 0; i < 9000 && grain.length < 4200 * quality; i++) { const p = V((r() * 2 - 1) * 2.6, (r() * 2 - 1) * 1.05, -.012 - .30 * r() * r()); if (inside(p.x, p.y, p.z, .86) && free(p, .012)) { const v = .7 + .5 * r(); grain.push({ p: p.toArray(), r: .0065 + .005 * r(), c: [.30 * v, .41 * v, .19 * v] }); } }
  const gm = spheres(e, grain, { rough: .7, spec: .4 }); gm.userData.noShadow = true; add(g, gm);
  return g;
}
