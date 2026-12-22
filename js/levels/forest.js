// The forest. Unit: metre. The origin is the target needle, 34 m above the ground.
import { THREE, V, env, mat, instances, trs, euler, add } from '../gfx.js';
import { rng, smooth } from '../scale.js';
import { TRUNK, barkFrag } from './foliage.js';

const GROUND = -34;
function boughTexture() { // drawn in code: one long bough seen from the side, trunk at the left, flat sprays hanging from it
  const W = 1024, S = 512, c = document.createElement('canvas'); c.width = W; c.height = S; const x = c.getContext('2d'), r = rng(12); c.width = W * 2; c.height = S * 2; x.scale(2, 2); x.lineCap = 'round';
  const shoot = (px, py, a, len, v0) => { x.strokeStyle = 'rgb(66,56,34)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    for (let d = 2; d < len; d += 3.1) { const t = d / len, cx = px + Math.cos(a) * d, cy = py + Math.sin(a) * d, w = 10.5 * Math.sin(Math.PI * Math.min(1, .25 + t * .7));
      for (const s of [1, -1]) { const b = a + s * (.98 - .3 * t), v = v0 * (.7 + .5 * r()); x.strokeStyle = `rgb(${62 * v | 0},${88 * v | 0},${50 * v | 0})`; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * w, cy + Math.sin(b) * w); x.stroke(); } } };
  const limb = t => [8 + 960 * t, 120 + 60 * Math.sin(t * 2.2) - 30 * t + 190 * t * t * t];
  x.strokeStyle = 'rgb(74,54,40)'; for (let i = 0; i < 60; i++) { x.lineWidth = 9 * (1 - i / 66) + 1; x.beginPath(); x.moveTo(...limb(i / 60)); x.lineTo(...limb((i + 1) / 60)); x.stroke(); }
  for (let k = 0; k < 58; k++) { const t = .08 + .92 * (k + r() * .8) / 58, down = r() < .78; let [px, py] = limb(t), a = down ? .75 + r() * .95 : -.35 - r() * .5; const L = (down ? 120 + 120 * r() : 50 + 45 * r()) * (1.05 - .55 * t) * (.5 + 1.1 * Math.min(1, t * 2.4)), v = .6 + .7 * r(), n = Math.ceil(L / 12);
    for (let i = 0; i < n; i++) { a += ((down ? 1.42 : .1) - a) * .07; px += Math.cos(a) * 12; py += Math.sin(a) * 12; if (py > S - 26) break; shoot(px, py, a + (i % 2 ? .8 : -.8) + (r() - .5) * .3, 20 + 26 * r() * (1.1 - i / n), v * (.75 + .4 * i / n)); } shoot(px, py, a, 26, v); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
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
  const tries = 2600; for (let i = 0; i < tries && trees.length < 190; i++) {
    const z = 95 - Math.pow(r(), .72) * 460, x = (r() - .5) * (150 + 1.25 * (300 - z)), corridor = z > -2 ? 11 + z * .29 : 0;
    if (Math.abs(x) < corridor) continue; if (trees.some(t => Math.hypot(t.x - x, t.z - z) < (t.hero ? 13 : 8.5))) continue;
    const big = r(); trees.push({ x, z, h: 58 + 50 * Math.sqrt(big), r: 1 + 1.7 * big * big });
  }
  const trunks = [], cards = [], limbs = [], seg = new THREE.CylinderGeometry(1, 1, 1, 14, 26, true); seg.translate(0, .5, 0);
  for (const t of trees) { const y0 = gy(t.x, t.z) - 1, lean = trs(V(t.x, y0, t.z), euler((r() - .5) * .025, 0, t.hero ? 0 : (r() - .5) * .03), V(t.r, t.h, t.r)); t.y0 = y0;
    trunks.push({ m: lean, d: [t.x, t.z, t.hero ? 1 : 0, r()] });
    const near = t.hero || t.z > -130, n = Math.floor((t.hero ? 300 : near ? 150 : 62) * quality), base = t.hero ? .26 : .24 + .18 * r(), reach = 5.2 + 1.7 * t.r; // boughs: long low down, short at the top, some missing
    for (let i = 0; i < n; i++) { const f = Math.pow((i + r()) / n, .92), h = base + (.995 - base) * f, w = (reach * Math.pow(1 - f, .62) * (.62 + .5 * r()) * (.55 + .45 * Math.min(1, f * 7)) + .9) * (near ? 1 : 1.25), a = i * 2.39996 + r() * 1.2, y = y0 + h * t.h;
      const tx = Math.cos(a), tz = -Math.sin(a), mx = t.x + tx * w * .5, mz = t.z + tz * w * .5; if (t.hero && Math.abs(y - 0) < 5.5 && (tz > -.55 || Math.abs(y) < 2)) continue; // leave the hero bough in view
      if (mz > -9 && !t.hero && Math.hypot(mx, y) < 6) continue;
      const v = (.55 + .5 * r()) * (.80 + .35 * f), warm = .92 + .22 * r(), k = trs(V(t.x + tx * t.r * .3, y, t.z + tz * t.r * .3), euler((r() - .5) * 1.1, a, (r() - .5) * .3 + .30 * f - .12, 'YXZ'), V(w, w * (near ? .62 : .8), w)); cards.push({ m: k, d: [v * warm, v, v * .92, r()] }); } }
  add(g, instances(seg, mat(e, { vhead: 'varying float vH;', head: 'uniform vec2 uTrunk; varying float vH;', uniforms: { uTrunk: { value: new THREE.Vector2() } },
    vert: `float hh=p.y; vH=hh; float fl=mix(1.,.5,smoothstep(0.,.36,hh))*(1.-smoothstep(.36,1.02,hh)*.93)+.55*exp(-hh*34.); if(aData.z>.5) fl=max(fl,mix(1.5,.553,smoothstep(0.,.3,hh))*(1.-smoothstep(.34,1.02,hh)*.95));
      float an=atan(p.x,p.z); fl*=1.+.10*exp(-hh*20.)*sin(an*7.+aData.w*30.); p.xz*=fl;`,
    frag: barkFrag.replaceAll('uTrunk', 'vData.xy') + `col*=vec3(.92,.9,.94); col=mix(col,vec3(.16,.2,.1),.5*exp(-vH*26.)*vn2(vPos.xy*2.)); ao*=.55+.45*smoothstep(0.,.05,vH);` }), trunks));
  const card = new THREE.PlaneGeometry(1, 1, 3, 1); card.translate(.5, -.27, 0);
  add(g, instances(card, mat(e, { uniforms: { map: { value: boughTexture() } }, head: 'uniform sampler2D map;', alphaToCoverage: true, wrap: .8,
    vert: 'p.z+=(p.y+.2)*p.x*.55*(aData.w>.5?1.:-1.); p.y+=sin(uTime*.7+aData.w*40.)*.012*p.x;',
    frag: `vec4 t=texture2D(map,vUv); float lod=clamp(log2(max(fwidth(vUv.x)*2048.,1.))/5.,0.,1.); float th=mix(.42,.24,lod),w=fwidth(t.a)*.7+.03; alpha=smoothstep(th-w,th+w,t.a); if(alpha<.05) discard; col=t.rgb/max(t.a,.3)*vData.rgb*1.15; n=normalize(n*.7+vec3(0.,.62,.25)); spec=.02; ao=.62+.38*vUv.x; emis=vec3(.10,.13,.04)*vData.rgb*max(0.,1.-abs(dot(normalize(vN),v)))*.6;` }), cards));
  // forest floor
  const floor = new THREE.PlaneGeometry(900, 640, 110, 80); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, -160); const p = floor.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, gy(p.getX(i), p.getZ(i))); floor.computeVertexNormals();
  add(g, new THREE.Mesh(floor, mat(e, { frag: 'if(n.y<0.) n=-n; float k=fbm2(vPos.xz*.35),k2=vn2(vPos.xz*3.); col=mix(vec3(.25,.165,.105),vec3(.17,.23,.085),smoothstep(.38,.6,k))*(.6+.7*k2); spec=0.;' })));
  const ferns = []; for (let i = 0; i < 6500 * quality; i++) { const z = 90 - Math.pow(r(), 1.2) * 260, x = (r() - .5) * (90 + .9 * (260 - z)), s = 1.1 + 1.5 * r() * r(), v = .34 + .42 * r(); if (Math.hypot(x - 1.6, (z - 9) * .4) < 3) continue; ferns.push({ m: trs(V(x, gy(x, z) + s * .36, z), euler(-.25 * r(), r() * 6.28, 0, 'YXZ'), V(s * 1.5, s, s)), d: [v, v * 1.02, v * .9, r()] }); }
  add(g, instances(new THREE.PlaneGeometry(1, 1), mat(e, { uniforms: { map: { value: fernTexture() } }, head: 'uniform sampler2D map;', alphaToCoverage: true, frag: 'vec4 t=texture2D(map,vUv); float w=fwidth(t.a)+.02; alpha=smoothstep(.34-w,.34+w,t.a); if(alpha<.05) discard; col=t.rgb/max(t.a,.3)*vData.rgb; n=vec3(0.,.9,.43); ao=.4+.75*(1.-vUv.y)*0.+.6*vUv.y; spec=.02;' }), ferns));
  // a person, 1.7 m tall, for scale
  const px = 1.6, pz = 5, man = new THREE.Group(), cloth = mat(e, { frag: 'col=vec3(.9,.3,.1); emis=vec3(1.5,.42,.02);' });
  const body = new THREE.CapsuleGeometry(.2, .55, 4, 10); body.translate(0, 1.1, 0); const l1 = new THREE.CapsuleGeometry(.09, .65, 3, 8); l1.translate(-.1, .42, 0); const l2 = l1.clone().translate(.2, 0, 0), head = new THREE.SphereGeometry(.12, 12, 10); head.translate(0, 1.6, 0);
  add(man, new THREE.Mesh(body, cloth), new THREE.Mesh(l1, cloth), new THREE.Mesh(l2, cloth), new THREE.Mesh(head, mat(e, { frag: 'col=vec3(.5,.36,.28);' }))); man.position.set(px, gy(px, pz) + .3, pz); add(g, man);
  // shafts of light in the mist
  const beams = []; for (let i = 0; i < 9; i++) beams.push({ m: trs(V(-70 + i * 17 + r() * 8, 8, -28 - r() * 70), euler(0, 0, -.52), V(5 + r() * 9, 190, 1)), d: [1, 1, 1, r()] });
  const b = instances(new THREE.PlaneGeometry(1, 1), mat(e, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, frag: 'float e1=sin(3.1416*vUv.x); alpha=.12*e1*e1*smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.35,.80,vUv.y))*(.5+.5*vn2(vec2(vUv.x*5.+vData.a*30.,uTime*.05))); gl_FragColor=vec4(vec3(1.,.97,.86),alpha*nf); return;' }), beams); b.renderOrder = 5; add(g, b);
  return g;
}
