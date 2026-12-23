// The forest. Unit: metre. The origin is the target needle, 34 m above the ground.
import { THREE, V, env, mat, instances, patches, trs, euler, add, baking, painting, once, TILE } from '../gfx.js';
import { rng, clamp } from '../scale.js';
import { TRUNK, bark, barkTexture, boughMaterial, shootAtlas, boughAtlas, BOUGH } from './foliage.js';

const GROUND = -34;
const hill = (x, z) => 5 * Math.sin(x * .021 + 1) * Math.cos(z * .018) + (z < 0 ? .085 * -z : -.03 * z) + 1.2 * Math.sin(x * .09) * Math.sin(z * .08) + .5 * Math.sin(x * .31 + z * .2) * Math.sin(z * .27);
const gy = (x, z) => GROUND + hill(x, z) - hill(TRUNK.x, TRUNK.z);

/** Mist that lies thickest on the ground: the amount between the eye and a point, worked out exactly along the ray. */
const MIST = /* glsl */`
float clear_(vec3 P,float d){ vec3 c=P-vView*mat3(modelViewMatrix)/(uScale*uScale); float a=exp(-(c.y+34.)/15.),b=exp(-(P.y+34.)/15.),dy=P.y-c.y; float m=abs(dy)<.5?a:15.*(a-b)/dy; return exp(-d*(.0021+.0062*clamp(m,0.,3.))*uHaze); }`;

/** One fern frond, drawn flat: x along the stalk, y across. */
const frondTexture = once(r => painting(r, 512, 128, `float x=uv.x,y=(uv.y-.5)*2.,ay=abs(y); float w=.97*pow(sin(3.1416*clamp(.10+x*.90,0.,1.)),.75)*(1.-.35*x); float n=30.,g=x*n-ay*3.2; float c=fract(g)-.5,id=floor(g); float t=ay/max(w,.01); float th=.40*(1.-pow(clamp(t,0.,1.),2.5))+.02; float a=(1.-smoothstep(th-.10,th+.10,abs(c)))*step(t,1.); a=max(a,1.-smoothstep(.02,.05,ay)); float v=.75+.4*h21(vec2(id,step(0.,y)));
  o=vec4(mix(vec3(.16,.27,.06),vec3(.33,.45,.11),v*.6+.3*t)*(.7+.35*smoothstep(.0,.3,ay)),a*step(.015,x)*step(x,.985));`, { repeat: false }));
/** A mass of small leaves, for the shrubs. */
function* leafTexture(renderer, e) {
  const r = rng(8), list = [], leaf = new THREE.CircleGeometry(1, 7); leaf.scale(1, .46, 1); leaf.translate(1, 0, 0);
  for (let i = 0; i < 620; i++) { const a = r() * 6.28, d = Math.sqrt(r()), x = Math.cos(a) * d * .88, y = Math.sin(a) * d * .82 - .04, top = clamp(.5 + y * .5 + r() * .3), v = .34 + .75 * top * (i / 620); list.push({ m: trs(V(x, y, i * .001), euler((r() - .5) * 1.4, (r() - .5) * 1.4, r() * 6.28), .055 + .045 * r()), d: [v * (.9 + .5 * r()), v, v * .7, r()] }); }
  const m = instances(leaf, mat(e, { plain: true, frag: 'col=mix(vec3(.13,.25,.06),vec3(.38,.50,.13),vData.a)*vData.rgb*(.85+.3*vUv.x);' }), list), o = { w: 256, h: 256, box: [-1, 1, -1, 1], depth: 3, clear: [.12, .20, .06] };
  const c = yield* baking(renderer, [m], o); yield; return { c, n: yield* baking(renderer, [m], { ...o, kind: 2 }) };
}
/** Forest floor: red-brown needle litter with sorrel, whose leaves are three hearts. */
const floorTexture = once(r => painting(r, 1024, 1024, `vec3 c=mix(vec3(.17,.095,.060),vec3(.33,.20,.125),tn(uv*vec2(90.,90.),vec2(90.))*.6+tn(uv*vec2(230.,60.),vec2(230.,60.))*.4)*(.7+.5*tn(uv*vec2(12.),vec2(12.))); float cover=smoothstep(.36,.60,.6*tn(uv*vec2(5.),vec2(5.))+.4*tn(uv*vec2(17.)+3.,vec2(17.)));
  for(int l=0;l<2;l++){ float N=l==0?26.:34.; vec2 p=uv*N+float(l)*.37,i=floor(p); for(int k=0;k<9;k++){ vec2 g=i+vec2(k%3-1,k/3-1),rn=h22(mod(g,N)+float(l)*19.); vec2 d=p-g-rn; float a=atan(d.y,d.x)+rn.x*6.28,ra=length(d); float pet=.52*(.72+.28*cos(3.*a))*(1.-.22*smoothstep(.90,1.,cos(3.*a))); float on=step(rn.y,cover*1.1); float m=on*(1.-smoothstep(pet-.05,pet+.03,ra)); c=mix(c,mix(vec3(.10,.22,.05),vec3(.26,.43,.10),rn.x*.7+.4*ra)*(.65+.35*float(l)),m); } }
  o=vec4(c,cover);`, { head: TILE }));

/** A row of tree tops. */
const rowTexture = once(r => painting(r, 1024, 256, `float a=0.,shade=0.; for(int k=0;k<44;k++){ float f=float(k),c=h11(f*3.7+1.),h=.60+.30*h11(f*9.1),w=.022+.016*h11(f*5.3); float x=abs(fract(uv.x-c+.5)-.5),y=uv.y/h; float jag=.35+.95*tn(vec2(uv.x*220.,uv.y*70.+f*7.),vec2(220.,997.)); float t=w*pow(max(1.-y,0.),.62)*jag; float s=y<1.?(1.-smoothstep(t-.0012,t+.0012,x)):0.; s=max(s,(1.-smoothstep(.0022,.0032,x))*step(y,.9)); if(s>.5) shade=h11(f*2.2); a=max(a,s); } o=vec4(mix(vec3(.10,.17,.08),vec3(.17,.26,.11),shade)*(.7+.5*uv.y),a);`, { head: TILE }));
export function* buildForest(quality, renderer) {
  const g = new THREE.Group(), r = rng(77), e = env({ uSky: [.46, .58, .56], uGround: [.09, .12, .05], uSun: [5.2, 4.2, 2.7], uHaze: 1 }, MIST);
  g.userData.env = e; e.uNear.value.set(.05, .3);
  // the shaders that draw the textures can get ready while the trees are placed
  yield 'Trees'; const leaves = once(() => leafTexture(renderer, e)); for (const t of [barkTexture, shootAtlas, boughAtlas, floorTexture, rowTexture, frondTexture, leaves]) { t.start(renderer); yield; }
  // the trees: old giants with room between them, and an open way in for the camera
  const trees = [{ x: TRUNK.x, z: TRUNK.z, h: 104, r: 2.45, hero: 1 }];
  for (const [x, z, h, rr] of [[24, 118, 96, 2.9], [-33, 132, 101, 3.2], [-19, 34, 92, 2.2], [17, 22, 98, 2.6], [-15.5, -11, 90, 1.9], [12, -14, 97, 2.3], [3, -31, 88, 1.8]]) trees.push({ x, z, h, r: rr });
  for (let i = 0; i < 6000 && trees.length < 250 * (.55 + .45 * quality); i++) {
    const z = 178 - Math.pow(r(), .80) * 470, x = (r() - .5) * (170 + 1.25 * (300 - z)), corridor = z > -2 ? 8 + z * .17 : 0;
    if (Math.abs(x) < corridor) continue; if (trees.some(t => Math.hypot(t.x - x, t.z - z) < (t.hero ? 11 : 7.2))) continue;
    const big = r(); trees.push({ x, z, h: 55 + 52 * Math.sqrt(big), r: 1.0 + 1.9 * big * big, wide: .72 + .55 * r(), top: r() < .16 ? .955 + .03 * r() : 1 });
  }
  for (let i = 0; i < 900 && trees.length < 420 * quality; i++) { // young ones waiting for light
    const z = 150 - r() * 330, x = (r() - .5) * (130 + .9 * (260 - z)), corridor = z > -2 ? 10 + z * .2 : 3; if (Math.abs(x) < corridor || trees.some(t => Math.hypot(t.x - x, t.z - z) < 1.6 + t.r)) continue; const h = 5 + 24 * r() * r(); trees.push({ x, z, h, r: .05 + h * .009, young: 1 }); }
  const fine = [], rough = [], slim = [], cards = [], close = [];
  let done = 0; for (const t of trees) { if (++done % 40 === 0) yield; const y0 = gy(t.x, t.z) - 1, lean = trs(V(t.x, y0, t.z), euler((r() - .5) * .025, 0, t.hero ? 0 : (r() - .5) * .03), V(t.r, t.h, t.r)), seed = r();
    (t.hero || (!t.young && t.z > -40 && t.z < 140 && Math.abs(t.x) < 50) ? fine : t.young ? slim : rough).push({ m: lean, d: [t.x, t.z, t.hero ? 1 : 0, seed] });
    const n = t.young ? Math.floor(26 + t.h * 1.9) : Math.floor((t.hero ? 200 : t.z > -110 ? 138 : 74) * (.5 + .5 * quality)), base = t.young ? .06 : t.hero ? .24 : .30 + .22 * r(), _ = t.base = base, reach = t.young ? .9 + t.h * .13 : (5.6 + 1.6 * t.r) * (t.wide ?? 1);
    for (let i = 0; i < n; i++) { const f = Math.pow((i + r()) / n, t.young ? 1 : .74) * (t.top ?? 1), a = i * 2.39996 + r() * 1.5, hh = base + (1.0 - base) * f, y = y0 + hh * t.h;
      const gap = Math.sin(a * 1.0 + seed * 40 + f * 9) * Math.sin(f * 23 + seed * 60); if (!t.young && gap > .62) continue; // real crowns have holes
      const w = (reach * Math.pow(1 - f, .50) * (.38 + .74 * r()) * (t.young ? 1 : .62 + .38 * Math.min(1, f * 5)) + (t.young ? .35 : 1.1)) * (t.z > -110 ? 1 : 1.3), dir = V(Math.cos(a), 0, -Math.sin(a)), foot = V(t.x, y, t.z).addScaledVector(dir, t.r * (1 - f) * .45);
      const tip = foot.clone().addScaledVector(dir, w); if (t.hero && Math.abs(y) < 5.5 && (dir.z > -.55 || Math.abs(y) < 2)) continue; // the hero bough is modelled in full
      const slope = t.young ? .1 - .25 * r() : (f - .55) * .85 + (r() - .5) * .55, sky = clamp(.30 + .55 * f + .2 * r()), v = .68 + .38 * r(), warm = r() * r(), list = Math.hypot(tip.x, tip.y, tip.z) < 11 || Math.hypot(foot.x, foot.y, foot.z) < 9 ? close : cards;
      const put = (roll, sd, yaw = 0) => { const k0 = w / BOUGH.w * (1 - Math.abs(yaw) * .3), k = Math.max(k0, t.young ? .34 : .62), thin = clamp(.42 + .58 * k0 / k), q = euler(roll, a + yaw, slope, 'YZX'), at = k > k0 ? foot.clone().addScaledVector(V(1, 0, 0).applyQuaternion(q), (k0 - k) * BOUGH.w) : foot; list.push({ m: trs(at, q, V(k, k * thin * (sd > .5 ? 1.15 + .4 * r() : .8 + .3 * r()), k)), d: [v * (.85 + .3 * r()), warm, sky, sd] }); };
      put(-Math.PI / 2 + (r() - .5) * 1.2, r() * .5); if (t.z > -110 || i % 2) put((r() - .5) * .6, .5001 + r() * .4999, (r() - .5) * .5); if (!t.young && t.z > -110 && r() < .3) put((r() - .5) * .9, .5001 + r() * .4999, (r() < .5 ? 1 : -1) * (.4 + .5 * r())); } }
  // the shaded heart of each crown: hanging sprays behind the trunk, so that no sky shows through beside it
  for (const t of trees) { if (t.hero || t.young) continue; const n = t.z > -110 ? 18 : 10, y0 = gy(t.x, t.z) - 1, span = (5.6 + 1.6 * t.r) * (t.wide ?? 1); for (let i = 0; i < n; i++) { const f = (i + r()) / n * (t.top ?? 1), side = i % 2 ? 1 : -1, w = Math.max(1.6, span * Math.pow(1 - f, .6) * (.42 + .25 * r())), k = w / BOUGH.w; cards.push({ m: trs(V(t.x - side * .5, y0 + (t.base + (1 - t.base) * f) * t.h, t.z - t.r * (1 - f) * .7 - .3), euler((r() - .5) * .5, side > 0 ? 0 : Math.PI, -.12 - .25 * r(), 'YZX'), V(k, k * 1.35, k)), d: [.62 + .2 * r(), r() * .3, -.05, .5001 + r() * .4999] }); } }
  yield 'Bark'; yield* barkTexture.parts(renderer);
  yield 'Needles'; yield* shootAtlas.parts(renderer);
  yield 'Boughs'; yield* boughAtlas.parts(renderer);
  yield 'Trunks';
  // trunks: flared and fluted at the foot, straight and slightly uneven above
  const shape = 'float R(float a,float h,vec4 D){ float f; if(D.z>.5) f=mix(1.5,.553,smoothstep(0.,.3,h))*(1.-smoothstep(.34,1.,h)*.985); else f=mix(1.,.62,smoothstep(0.,.42,h))*(1.-smoothstep(.40,1.,h)*.985)+.42*exp(-h*30.); float s=D.w*50.; float fl=exp(-h*22.); return f*(1.+fl*(.13*sin(a*5.+s)+.10*sin(a*8.+s*2.3)+.05*sin(a*13.+s))+.022*sin(a*3.+h*9.+s)+.014*sin(a*7.-h*17.+s*3.)); } ';
  const trunkMat = mat(e, { vhead: 'varying float vH; ' + shape, head: 'uniform sampler2D tBark; varying float vH;', uniforms: { tBark: { value: barkTexture(renderer) } },
    vert: 'float hh=p.y,an=atan(p.x,p.z); vH=hh; float r0=R(an,hh,aData),r1=(R(an+.03,hh,aData)-r0)/.03; float sa=sin(an),ca=cos(an); nn=vec3(sa*r0-ca*r1,(R(an,hh+.01,aData)-r0)*-.0,ca*r0+sa*r1); nn=normalize(nn); p.xz=vec2(sa,ca)*r0;',
    frag: `float foot=exp(-vH*16.); ao*=1.-.6*exp(-vH*70.);${bark('vData.xy', 1.15)} col=mix(col,mix(vec3(.10,.15,.04),vec3(.24,.32,.09),moss),clamp(foot*1.3*smoothstep(.35,.75,moss+.25*n.y)+.35*smoothstep(.62,.85,big)*smoothstep(.4,.0,vH),0.,.85));
     // old burns: black hollows at the foot of some trees, as in most old groves
     if(fract(vData.a*13.7)>.60&&vData.z<.5){ float bx=abs(fract(ba-(fract(vData.a*31.)-.5)*.34+.5)-.5)*6.2832,by=vH/(.05+.11*fract(vData.a*57.)); float burn=1.-smoothstep(.72,1.02,by+bx*1.5+.55*(vn2(vec2(ba*70.,vPos.y*.7))-.5)); col=mix(col,vec3(.050,.045,.044)*(.6+.9*bk.w),burn*.94); ao*=1.-.35*burn; }` });
  const tall = (a, b) => { const c = new THREE.CylinderGeometry(1, 1, 1, a, b, true); c.translate(0, .5, 0); const p = c.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.pow(p.getY(i), 1.7)); return c; };
  add(g, instances(tall(72, 44), trunkMat, fine), instances(tall(16, 14), trunkMat, rough), instances(tall(6, 5), trunkMat, slim));
  yield 'Crowns';
  const cardOf = (a, b) => { const c = new THREE.PlaneGeometry(BOUGH.w, BOUGH.h, a, b); c.translate(BOUGH.w / 2, 0, 0); return c; }, card = cardOf(4, 1), farCard = cardOf(2, 1);
  const crown = (extra = {}) => boughMaterial(e, renderer, { ...extra,
    vert: 'float ux=p.x/4.2; bool fl=aData.w<=.5; if(fl) p.z-=.62*ux*ux+.10*p.y*p.y; else { p.y-=.95+.35*ux*ux; p.z+=.35*sin(ux*2.6+aData.w*30.)*ux; } p.y+=(fl?0.:1.)*sin(uTime*.7+aData.w*40.)*.012*p.x; p.z+=sin(uTime*.6+aData.w*50.)*.012*p.x; nn=fl?normalize(vec3(.30*ux,.2*p.y,1.)):nn; ' + (extra.vert || ''),
    frag: 'ao*=mix(.30,1.,smoothstep(0.,.75,vUv.x))*(.35+.75*vData.b); col*=.92; trans=.40*(.55+.75*tuft); tint=vec3(.92,1.12,.36); n=normalize(n+uUp*.38);' + (extra.frag || '') });
  const nearK = { value: 1 }; g.userData.nearK = nearK;
  const crownMat = crown(), far = x => x.m.elements[14] < -60 || Math.abs(x.m.elements[12]) > 70; add(g, patches(card, crownMat, cards.filter(x => !far(x)), 28, 6, 34), patches(farCard, crownMat, cards.filter(far), 60, 6, 45), instances(card, crown({ head: 'uniform sampler2D tC,tN; varying vec3 vT; uniform float uNearK;', uniforms: { uNearK: nearK }, frag: 'alpha*=uNearK;' }), close));
  yield 'Forest floor';
  // the ground
  const floor = new THREE.PlaneGeometry(900, 640, 150, 110); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, -140); { const p = floor.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, gy(p.getX(i), p.getZ(i))); floor.computeVertexNormals(); }
  add(g, new THREE.Mesh(floor, mat(e, { head: 'uniform sampler2D tF;', uniforms: { tF: { value: yield* floorTexture.parts(renderer) } }, frag: `if(dot(n,uUp)<0.) n=-n; vec4 t=texture2D(tF,vPos.xz*.21),t2=texture2D(tF,vPos.zx*.037+.3); float k=fbm2(vPos.xz*.11),fw=length(fwidth(vPos.xz));
   // clumps of sorrel and moss, a hand to a knee high, over dark needle litter
   float a1=vn2(vPos.xz*.8),a2=mix(vn2(vPos.xz*2.3+7.),.5,smoothstep(.20,.45,fw)),a3=mix(vn2(vPos.xz*6.1+3.),.5,smoothstep(.07,.16,fw)); vec2 sd=toLocal(uL).xz; sd=vPos.xz+sd/max(length(sd),.01)*.22; float h=a1*.46+a2*.34+a3*.20+.42*(k-.45),hs=(vn2(sd*2.3+7.)-a2)*.34+(vn2(sd*6.1+3.)-a3)*.20,rel=clamp(hs*(1.-smoothstep(.07,.22,fw))*5.,-.75,.75),cl=smoothstep(.45,.55,h),top_=smoothstep(.47,.78,h);
   vec3 litter=mix(t.rgb,t2.rgb,.45)*vec3(.62,.52,.44)*(.45+.6*a2); vec3 leafy=mix(vec3(.040,.095,.020),vec3(.170,.290,.060),top_*.65+.35*a3)*(.45+2.2*t.g);
   col=mix(litter,leafy,cl*.92); col*=1.-rel*(.35+.65*cl); ao*=mix(.62,.40+.55*top_,cl); rough=.95; spec=.3; trans=0.;` })));
  // the forest goes on: rows of tree tops behind the last modelled ones, mostly lost in the mist
  const row = yield* rowTexture.parts(renderer);
  const line = new THREE.PlaneGeometry(1, 1); line.translate(0, .5, 0);
  { const m = instances(line, mat(e, { uniforms: { tC: { value: row } }, head: 'uniform sampler2D tC;', alphaToCoverage: true, frag: 'vec4 t=texture2D(tC,vec2(vUv.x*vData.r+vData.g,vUv.y)); alpha=smoothstep(.35,.65,t.a)*step(vUv.y,.98); if(alpha<max(.05,uMinA)) discard; col=t.rgb; n=uUp; spec=0.;' }), [[-300, 760, 112, 2.1, .1], [-350, 900, 122, 2.6, .43], [-405, 1050, 138, 2.9, .77]].map(([z, w, h, k, o]) => ({ m: trs(V(0, gy(0, z) - 4, z), null, V(w, h, 1)), d: [k, o, 0, 0] }))); m.userData.noShadow = true; add(g, m); }
  yield 'Ferns';
  // ferns: arching fronds in a ring
  const open = (x, z, k = 0) => { const c = z > -2 ? 1.5 + z * .03 : 0; return Math.abs(x) > c + k || r() < .5; };
  const frond = new THREE.PlaneGeometry(1, .30, 4, 1); frond.translate(.5, 0, 0); frond.rotateX(-Math.PI / 2); { const p = frond.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * .86, .95 * x - .92 * x * x - 1.1 * z * z, z); } frond.computeVertexNormals(); }
  const fronds = []; for (let i = 0, N = 3000 * quality; i < N; i++) { const z = 112 - r() * 190, x = (r() - .5) * (56 + .75 * (200 - z)); if (!open(x, z) || Math.hypot(x - 2.3, z - 8) < 2.4 || trees.some(t => !t.young && Math.hypot(t.x - x, t.z - z) < t.r * 1.5)) continue; const s = .9 + .9 * r(), y = gy(x, z) - .05, k = 6 + Math.floor(r() * 3), a0 = r() * 6; for (let j = 0; j < k; j++) { const v = .7 + .55 * r(); fronds.push({ m: trs(V(x, y, z), euler(0, a0 + j / k * 6.283 + (r() - .5) * .5, (r() - .5) * .35, 'YZX'), V(s, s * (.8 + .4 * r()), s)), d: [v, v * (.95 + .1 * r()), v * .9, r()] }); } }
  add(g, patches(frond, mat(e, { uniforms: { tC: { value: yield* frondTexture.parts(renderer) } }, head: 'uniform sampler2D tC;', alphaToCoverage: true, frag: 'vec4 t=texture2D(tC,vUv); float w=fwidth(t.a)*.6+.04; alpha=smoothstep(.36-w,.36+w,t.a); if(alpha<max(.05,uMinA)) discard; col=t.rgb*vData.rgb; n=normalize(n+uUp*.5); trans=.8; tint=vec3(1.2,1.35,.45); ao*=.35+.65*smoothstep(0.,.55,vUv.x); rough=.55; spec=.3;' }), fronds, 40));
  yield 'Shrubs';
  // shrubs, in drifts
  const lt = yield* leaves.parts(renderer), bush = [], quadG = new THREE.PlaneGeometry(2, 2, 2, 1); { const p = quadG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -.25 * (p.getX(i) ** 2 + p.getY(i) ** 2)); quadG.computeVertexNormals(); }
  for (let i = 0; i < 15000 * quality; i++) { const z = 130 - Math.pow(r(), .85) * 330, x = (r() - .5) * (80 + .95 * (230 - z)), drift = Math.sin(x * .11 + 2) * Math.sin(z * .09 + 1) + .35 * Math.sin(x * .3 + z * .21); if (drift < .1 - .9 * r() || !open(x, z, 2.5) || Math.hypot(x - 2.3, z - 8) < 4) continue; const s = .6 + 1.7 * r() * r() * r() + (drift > .5 ? .45 : 0), y = gy(x, z) + s * .5, v = .65 + .5 * r(), wm = .9 + .5 * r() * r(), a0 = r() * 3.14; for (let j = 0; j < 3; j++) bush.push({ m: trs(V(x + (r() - .5) * s * .5, y + (r() - .3) * s * .25, z + (r() - .5) * s * .5), euler(-.35 * r(), a0 + j * 1.05, r() * 6.28, 'YXZ'), V(s * 1.15, s * .9, s)), d: [v * wm, v, v * .8, r()] }); }
  add(g, patches(quadG, mat(e, { vhead: 'varying vec3 vT;', head: 'uniform sampler2D tC,tN; varying vec3 vT;', uniforms: { tC: { value: lt.c }, tN: { value: lt.n } }, alphaToCoverage: true, vert: 'vT=mat3(modelViewMatrix)*instanceMatrix[0].xyz;', frag: 'vec4 t=texture2D(tC,vUv); t.a=1.-t.a; float w=fwidth(t.a)*.6+.05; alpha=smoothstep(.42-w,.42+w,t.a); if(alpha<max(.05,uMinA)) discard; vec3 nt=texture2D(tN,vUv).xyz*2.-1.; vec3 T=normalize(vT-n*dot(vT,n)); n=normalize(T*nt.x*(front?1.:-1.)+cross(n,T)*nt.y+n*max(nt.z,.2)+uUp*.45); col=t.rgb*vData.rgb; trans=.8; tint=vec3(1.2,1.35,.45); rough=.5; spec=.25; ' }), bush, 60, 2));
  // fallen trunks, slowly turning to soil
  const logs = [[-13, 14, 26, .95, .5], [15, 4, 31, 1.1, -.35], [-24, -20, 34, 1.3, .15], [9, -26, 24, .8, 1.1], [26, 62, 30, 1.2, .3], [-30, 70, 36, 1.35, -.5], [34, -40, 30, 1.1, .8]].map(([x, z, L, rad, a]) => ({ m: trs(V(x, gy(x, z) + rad * .55, z), euler(0, a, Math.PI / 2 + .02, 'YXZ'), V(rad, L, rad)), d: [1, 1, 1, r()] }));
  const lg = new THREE.CylinderGeometry(1, .86, 1, 22, 10, false);
  add(g, instances(lg, mat(e, { head: 'uniform sampler2D tBark;', uniforms: { tBark: { value: barkTexture(renderer) } }, frag: 'vec4 b=texture2D(tBark,vec2(vUv.x*4.,vUv.y*7.+vData.a)); col=mix(vec3(.09,.055,.04),vec3(.33,.22,.16),b.z); float m=fbm2(vPos.xz*1.3+vPos.y); col=mix(col,mix(vec3(.10,.17,.04),vec3(.25,.36,.09),b.w),smoothstep(.30,.60,m)*smoothstep(-.2,.6,dot(n,uUp))); ao*=(.3+.7*b.z)*mix(.35,1.,smoothstep(-.9,.3,dot(n,uUp))); rough=.9; spec=.5;' }), logs));
  // a walker in an orange rain cape, 1.7 m tall, for scale; the cape is a little brighter than life, to be found from 150 m up
  const px = 2.3, pz = 8, man = [], cap = (rad, len, x, y, z = 0, tilt = 0) => { const c = new THREE.CapsuleGeometry(rad, len, 5, 12); c.rotateZ(tilt); c.translate(x, y, z); return c; };
  const paintIt = c => mat(e, { frag: `col=${c}; rough=.8; ao*=.75+.25*vn3(vPos*9.); emis=col*.05;` }), cape = mat(e, { frag: 'col=vec3(1.,.20,.01)*(.8+.2*sin(atan(vObj.z,vObj.x)*9.)); rough=.7; emis=vec3(1.,.15,.0)*.75;' }), jeans = paintIt('vec3(.10,.13,.20)'), skin = paintIt('vec3(.62,.44,.33)'), hat = paintIt('vec3(.75,.25,.05)');
  for (const [geo, m] of [[new THREE.CylinderGeometry(.13, .43, .86, 20, 4).translate(0, 1.06, 0), cape], [cap(.078, .66, -.095, .45, .03, 0), jeans], [cap(.078, .66, .095, .45, -.04, 0), jeans], [new THREE.SphereGeometry(.105, 14, 12).translate(0, 1.56, 0), skin], [new THREE.SphereGeometry(.118, 14, 12, 0, 6.3, 0, 1.5).translate(0, 1.585, 0), hat]]) man.push(new THREE.Mesh(geo, m));
  man.forEach(m => m.position.set(px, gy(px, pz) - .02, pz)); add(g, ...man);
  return g;
}
