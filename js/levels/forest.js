// The forest. Unit: metre. The origin is the target needle, 34 m above the ground.
import { THREE, V, env, mat, instances, trs, euler, add } from '../gfx.js';
import { rng, smooth } from '../scale.js';
import { TRUNK, barkFrag } from './foliage.js';

const GROUND = -34;
function sprayTexture() { // drawn in code: a drooping bough of flat redwood sprays
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(12); x.lineCap = 'round';
  const shoot = (px, py, a, len, shade) => { const n = Math.floor(len / 2.6);
    for (let i = 0; i < n; i++) { const t = i / n, cx = px + Math.cos(a) * len * t, cy = py + Math.sin(a) * len * t + t * t * len * .15, w = 9 * Math.sin(Math.PI * Math.min(1, .18 + t * .8));
      for (const s of [1, -1]) { const b = a + s * (1 - .3 * t), v = shade * (.75 + .5 * r()); x.strokeStyle = `rgb(${74 * v | 0},${104 * v | 0},${58 * v | 0})`; x.lineWidth = 1.7; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * w, cy + Math.sin(b) * w + 1); x.stroke(); } } };
  for (let k = 0; k < 9; k++) { const a0 = .15 + (k / 8) * 2.84, L = 150 + r() * 95, sh = .55 + .75 * r();
    x.strokeStyle = 'rgb(70,52,38)'; x.lineWidth = 2.4; let px = S / 2, py = 40, a = a0 * .6 + .62;
    for (let i = 0; i < 26; i++) { const t = i / 26; a += (1.5 - a) * .035; const nx = px + Math.cos(a) * L / 26 * 1.75, ny = py + Math.sin(a) * L / 26 * 1.75; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny;
      if (i > 1) shoot(px, py, a + (i % 2 ? .85 : -.85) + (r() - .5) * .4, 30 + 34 * Math.sin(Math.PI * t), sh * (.7 + .5 * t)); } }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
function fernTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(4); x.lineCap = 'round';
  for (let k = 0; k < 13; k++) { let a = -Math.PI * (.08 + .84 * k / 12), px = S / 2, py = S - 4; const v = .6 + .7 * r();
    for (let i = 0; i < 34; i++) { a += (Math.cos(a) > 0 ? 1 : -1) * .026; px += Math.cos(a) * 4.6; py += Math.sin(a) * 4.6; const w = 15 * Math.sin(Math.PI * Math.min(1, .2 + i / 42));
      x.strokeStyle = `rgb(${88 * v | 0},${122 * v | 0},${52 * v | 0})`; x.lineWidth = 2.6; for (const s of [1, -1]) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a + s * 1.3) * w, py + Math.sin(a + s * 1.3) * w); x.stroke(); } } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
const hill = (x, z) => 5 * Math.sin(x * .021 + 1) * Math.cos(z * .018) + (z < 0 ? .075 * -z : -.035 * z) + 1.2 * Math.sin(x * .09) * Math.sin(z * .08);
const gy = (x, z) => GROUND + hill(x, z) - hill(TRUNK.x, TRUNK.z);

export function buildForest(quality) {
  const g = new THREE.Group(), r = rng(77), e = env({ uSky: { value: new THREE.Color(.56, .64, .62) }, uGround: { value: new THREE.Color(.17, .2, .16) }, uSun: { value: new THREE.Color(.62, .57, .45) } });
  g.userData.env = e; e.uFog.value.set(.71, .77, .765, .0036); e.uNear.value.set(.05, .3);
  const trees = [{ x: TRUNK.x, z: TRUNK.z, h: 104, r: 2.45, hero: 1 }];
  const tries = 2600; for (let i = 0; i < tries && trees.length < 150; i++) {
    const z = 95 - Math.pow(r(), .8) * 420, x = (r() - .5) * (150 + 1.25 * (300 - z)), corridor = z > -2 ? 11 + z * .29 : 0;
    if (Math.abs(x) < corridor) continue; if (trees.some(t => Math.hypot(t.x - x, t.z - z) < (t.hero ? 13 : 8.5))) continue;
    const big = r(); trees.push({ x, z, h: 58 + 50 * Math.sqrt(big), r: 1 + 1.7 * big * big });
  }
  const trunks = [], cards = [], limbs = [], seg = new THREE.CylinderGeometry(1, 1, 1, 14, 26, true); seg.translate(0, .5, 0);
  for (const t of trees) { const y0 = gy(t.x, t.z) - 1, lean = trs(V(t.x, y0, t.z), euler((r() - .5) * .025, 0, t.hero ? 0 : (r() - .5) * .03), V(t.r, t.h, t.r)); t.y0 = y0;
    trunks.push({ m: lean, d: [t.x, t.z, t.hero ? 1 : 0, r()] });
    const near = t.hero || t.z > -120, n = Math.floor((t.hero ? 620 : near ? 200 : 105) * quality), base = .3 + .14 * r();
    for (let i = 0; i < n; i++) { const f = Math.pow(r(), .85), h = base + (1 - base) * f, w = (t.hero ? 7.2 : 5.6) * Math.pow(1 - f, .55) * (.75 + .5 * Math.sin(h * 40 + t.x)) + .7, a = r() * 6.283, d = w * Math.sqrt(.12 + .88 * r());
      const s = (near ? 3.4 : 5.2) * (.65 + .6 * r()) * (1 - .45 * f), px = t.x + Math.cos(a) * d, pz = t.z + Math.sin(a) * d, py = y0 + h * t.h - d * .22;
      if (t.hero && Math.hypot(px, py) < 1.4 + s * .4 && pz > -3) continue; // leave the hero branch in view
      const v = (.62 + .6 * r()) * (.72 + .4 * d / w); cards.push({ m: trs(V(px, py, pz), euler((r() - .5) * .9, Math.PI / 2 - a + (r() - .5) * 1.6, (r() - .5) * .5, 'YXZ'), s), d: [v * (.95 + .2 * r()), v, v * (.86 + .2 * r()), r()] }); } }
  add(g, instances(seg, mat(e, { vhead: 'varying float vH;', head: 'uniform vec2 uTrunk; varying float vH;', uniforms: { uTrunk: { value: new THREE.Vector2() } },
    vert: `float hh=p.y; vH=hh; float fl=mix(1.,.5,smoothstep(0.,.36,hh))*(1.-smoothstep(.36,1.02,hh)*.93)+.55*exp(-hh*34.); if(aData.z>.5) fl=max(fl,mix(1.5,.553,smoothstep(0.,.3,hh))*(1.-smoothstep(.34,1.02,hh)*.95));
      float an=atan(p.x,p.z); fl*=1.+.10*exp(-hh*20.)*sin(an*7.+aData.w*30.); p.xz*=fl;`,
    frag: barkFrag.replaceAll('uTrunk', 'vData.xy') + `col*=vec3(.92,.9,.94); col=mix(col,vec3(.16,.2,.1),.5*exp(-vH*26.)*vn2(vPos.xy*2.)); ao*=.55+.45*smoothstep(0.,.05,vH);` }), trunks));
  const card = new THREE.PlaneGeometry(1.35, 1.35, 2, 2); card.translate(0, -.32, 0);
  add(g, instances(card, mat(e, { uniforms: { map: { value: sprayTexture() } }, head: 'uniform sampler2D map;', alphaToCoverage: true, wrap: .8,
    vert: 'p.z-=p.x*p.x*.5+p.y*p.y*.35; p.x+=sin(uTime*.8+aData.w*40.)*.012;',
    frag: 'vec4 t=texture2D(map,vUv); float w=fwidth(t.a)+.02; alpha=smoothstep(.34-w,.34+w,t.a); if(alpha<.05) discard; col=t.rgb/max(t.a,.3)*vData.rgb*1.12; n=normalize(n+vec3(0.,.55,0.)); spec=.03; emis=col*vec3(.55,.6,.2)*.25*max(0.,-dot(normalize(vN),L));' }), cards));
  // forest floor
  const floor = new THREE.PlaneGeometry(900, 640, 110, 80); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, -160); const p = floor.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, gy(p.getX(i), p.getZ(i))); floor.computeVertexNormals();
  add(g, new THREE.Mesh(floor, mat(e, { frag: 'if(n.y<0.) n=-n; float k=fbm2(vPos.xz*.35),k2=vn2(vPos.xz*3.); col=mix(vec3(.25,.165,.105),vec3(.17,.23,.085),smoothstep(.38,.6,k))*(.6+.7*k2); spec=0.;' })));
  const ferns = []; for (let i = 0; i < 2600 * quality; i++) { const z = 90 - Math.pow(r(), 1.2) * 260, x = (r() - .5) * (90 + .9 * (260 - z)), s = 1.5 + 1.9 * r() * r(), v = .55 + .55 * r(); ferns.push({ m: trs(V(x, gy(x, z) + s * .36, z), euler(-.25 * r(), r() * 6.28, 0, 'YXZ'), V(s * 1.5, s, s)), d: [v, v * 1.02, v * .9, r()] }); }
  add(g, instances(new THREE.PlaneGeometry(1, 1), mat(e, { uniforms: { map: { value: fernTexture() } }, head: 'uniform sampler2D map;', alphaToCoverage: true, frag: 'vec4 t=texture2D(map,vUv); float w=fwidth(t.a)+.02; alpha=smoothstep(.34-w,.34+w,t.a); if(alpha<.05) discard; col=t.rgb/max(t.a,.3)*vData.rgb; n=vec3(0.,.9,.43); ao=.4+.75*(1.-vUv.y)*0.+.6*vUv.y; spec=.02;' }), ferns));
  // a person, 1.7 m tall, for scale
  const px = 6, pz = 34, man = new THREE.Group(), cloth = mat(e, { frag: 'col=vPos.y>.8?vec3(.75,.22,.12):vec3(.13,.16,.24);' });
  const body = new THREE.CapsuleGeometry(.2, .55, 4, 10); body.translate(0, 1.1, 0); const l1 = new THREE.CapsuleGeometry(.09, .65, 3, 8); l1.translate(-.1, .42, 0); const l2 = l1.clone().translate(.2, 0, 0), head = new THREE.SphereGeometry(.12, 12, 10); head.translate(0, 1.6, 0);
  add(man, new THREE.Mesh(body, cloth), new THREE.Mesh(l1, cloth), new THREE.Mesh(l2, cloth), new THREE.Mesh(head, mat(e, { frag: 'col=vec3(.5,.36,.28);' }))); man.position.set(px, gy(px, pz) + .3, pz); add(g, man);
  // shafts of light in the mist
  const beams = []; for (let i = 0; i < 9; i++) beams.push({ m: trs(V(-70 + i * 17 + r() * 8, 8, -28 - r() * 70), euler(0, 0, -.52), V(5 + r() * 9, 190, 1)), d: [1, 1, 1, r()] });
  const b = instances(new THREE.PlaneGeometry(1, 1), mat(e, { transparent: true, depthWrite: false, frag: 'float e1=sin(3.1416*vUv.x); alpha=.13*e1*e1*smoothstep(0.,.35,vUv.y)*(.5+.5*vn2(vec2(vUv.x*5.+vData.a*30.,uTime*.05))); gl_FragColor=vec4(vec3(1.,.97,.86),alpha*nf); return;' }), beams); b.renderOrder = 5; add(g, b);
  return g;
}
