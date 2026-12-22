// Inside the leaf. Unit: micrometre. Origin: a thylakoid membrane inside the hero chloroplast.
import { THREE, V, env, mat, instances, trs, aim, euler, add } from '../gfx.js';
import { rng } from '../scale.js';

export const CHL = { x: 2.7, y: 1.12, z: 1.9 };             // half-axes of the hero chloroplast
export function chloroplastGeometry(detail = 24) { // a lens, a little fuller than an ellipsoid and fatter at one end
  const s = new THREE.SphereGeometry(1, detail * 2, detail), p = s.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * CHL.x, Math.sign(y) * Math.pow(Math.abs(y), .88) * CHL.y * (1 + .1 * x), p.getZ(i) * CHL.z); }
  s.computeVertexNormals(); return s; }
/** Outside of a chloroplast; the grana inside show through as darker green dots, as in a light microscope. */
export const OUTSIDE = /* glsl */`
 vec2 gq=vObj.xz*2.5+vData.a*17.; vec2 gi=floor(gq); float dot_=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 o=vec2(i,j);vec2 c=gi+o+.2+.6*h22(gi+o);dot_=max(dot_,1.-smoothstep(.12,.5,length(gq-c)));}
 float px=length(fwidth(gq)); dot_=mix(dot_,.35,smoothstep(.4,1.2,px));
 col=mix(vec3(.33,.52,.17),vec3(.19,.39,.10),dot_)*vData.rgb; spec=.22; wrap=.6; emis=col*.18; `;
export function buildCell(quality) {
  const g = new THREE.Group(), e = env({ uSky: { value: new THREE.Color(.72, .80, .58) }, uGround: { value: new THREE.Color(.34, .44, .22) }, uSun: { value: new THREE.Color(.66, .68, .5) } }); g.userData.env = e;
  e.uHaze.value = .0105; e.uNear.value.set(.12, .5);
  const r = rng(9), cells = [{ c: V(-1.5, 15.2, -5), r: V(19, 16.6, 16), hero: 1 }];
  const spots = [[-34, -17, -12], [2, -21, -16], [36, -14, -10], [38, 19, -14], [-39, 20, -12], [4, 49, -18], [-30, 50, -20], [36, 52, -18], [-16, -50, -18], [22, -48, -20], [70, 2, -24], [-72, 4, -24], [-14, 6, -46], [22, 14, -48], [-44, -8, -52], [48, 34, -52], [6, 44, -56], [-30, 30, -52], [10, -30, -52], [66, -34, -30], [-62, -36, -30]];
  for (const s of spots) cells.push({ c: V(...s), r: V(15 + r() * 5, 14 + r() * 4, 14 + r() * 4) });
  const blob = new THREE.IcosahedronGeometry(1, 12), walls = [], chl = [], mito = [], vac = [], nuc = [], lens = chloroplastGeometry(8), mg = new THREE.CapsuleGeometry(.32, .9, 4, 8);
  for (const c of cells) { const q = c.hero ? null : euler(r() * 3, r() * 3, r() * 3); walls.push({ m: trs(c.c, q, c.r), d: [1, 1, 1, c.hero ? 0 : r()] }); vac.push({ m: trs(c.c.clone().add(V(1, 1.2, -1)), q, c.r.clone().multiplyScalar(.70)), d: [1, 1, 1, r()] });
    const nd = V(-.62, .35, .55).applyAxisAngle(V(0, 0, 1), c.hero ? 0 : r() * 6).multiply(c.r).multiplyScalar(.72); nuc.push({ m: trs(c.c.clone().add(nd), null, 3.3), d: [1, 1, 1, r()] });
    const N = Math.floor((c.hero ? 62 : 46) * (quality < 1 && !c.hero ? .6 : 1));
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, a = i * 2.39996 + r() * .35, s = Math.sqrt(1 - y * y), d = V(Math.cos(a) * s, y, Math.sin(a) * s), p = d.clone().multiply(c.r).multiplyScalar(.905);
      const nn = d.clone().divide(c.r); if (q) { p.applyQuaternion(q); nn.applyQuaternion(q); } const at = c.c.clone().add(p);
      if (at.length() < 5.2) continue; // the hero chloroplast belongs to the next level
      const v = .85 + .3 * r(), t = aim(nn).multiply(euler(0, r() * 6.28, 0)); chl.push({ m: trs(at, t, .82 + .3 * r()), d: [v, v, v, r()] });
      if (i % 3 === 0) { const mp = c.c.clone().add(p.clone().multiplyScalar(.86).add(V((r() - .5) * 4, (r() - .5) * 4, (r() - .5) * 4))); if (mp.length() > 5) mito.push({ m: trs(mp, euler(r() * 6, r() * 6, 0), 1), d: [1, 1, 1, r()] }); } } }
  add(g, instances(lens, mat(e, { frag: OUTSIDE }), chl), instances(mg, mat(e, { frag: 'col=mix(vec3(.62,.44,.30),vec3(.78,.60,.42),vn3(vPos*4.)); wrap=.6;' }), mito));
  add(g, instances(new THREE.SphereGeometry(1, 28, 20), mat(e, { transparent: true, depthWrite: false, side: THREE.FrontSide, frag: 'float f=1.-abs(dot(n,v)); col=mix(vec3(.50,.30,.74),vec3(.72,.54,.94),vn3(vPos*2.)); float nu=length(vObj-vec3(.2,.1,.35)); col=mix(vec3(.42,.32,.55),col,smoothstep(.28,.36,nu)); alpha=.85+.15*f; wrap=.7; emis=col*.72; col*=.25;' }), nuc));
  const shell = (list, frag, order) => { const m = instances(blob, mat(e, { transparent: true, depthWrite: false, side: THREE.FrontSide, vert: 'float k=vn3(p*1.9+aData.w*31.)-.5; p*=1.+k*.13; ', frag }), list); m.renderOrder = order; return m; };
  add(g, shell(vac, 'float f=1.-abs(dot(n,v)); col=vec3(.80,.90,.80); alpha=.03+.20*pow(f,2.5); spec=.4;', 2));
  add(g, shell(walls, 'float f=1.-abs(dot(n,v)); col=mix(vec3(.74,.84,.58),vec3(.93,.98,.82),f); float rim=smoothstep(.50,.93,f); alpha=.07+(.45+.45*step(vData.a,.0001))*rim; emis=col*.18*rim; spec=.25;', 3));
  return g;
}

/** The hero chloroplast, cut open. Unit: micrometre. */
export function buildChloroplast() {
  const g = new THREE.Group(), e = env({ uSky: { value: new THREE.Color(.70, .80, .60) }, uGround: { value: new THREE.Color(.26, .36, .2) }, uSun: { value: new THREE.Color(.66, .66, .5) } }); g.userData.env = e;
  const cut = { value: 3 }; g.userData.cut = cut; const r = rng(31), C = { head: 'uniform float uCut;', uniforms: { uCut: cut } };
  const outer = chloroplastGeometry(40), shell = (k, frag) => instances(outer, mat(e, { ...C, frag }), [{ m: trs(V(0, -.05, 0), null, k), d: [1, 1, 1, .2] }]);
  add(g, shell(1, `if(vPos.z>uCut) discard; if(front){${OUTSIDE}} else {col=vec3(.13,.27,.10); spec=.05; col*=.8+.3*fbm3(vPos*9.);} col=mix(col,vec3(.62,.80,.40),(1.-smoothstep(.0,.035,uCut-vPos.z))*step(uCut,1.8));`));
  add(g, shell(.972, 'if(vPos.z>uCut||front) discard; col=vec3(.17,.33,.12)*(.8+.3*fbm3(vPos*9.)); col=mix(col,vec3(.62,.80,.40),1.-smoothstep(.0,.03,uCut-vPos.z));'));
  const inside = (x, y, z, k) => (x / CHL.x) ** 2 + Math.pow(Math.abs((y + .05) / (CHL.y * (1 + .1 * x / CHL.x))), 2.27) + (z / CHL.z) ** 2 < k;
  const grana = [{ x: 0, y: -.0129, z: -.25, r: .25, h: .217 }], starch = [{ p: V(-1.32, .22, -.1), s: V(.52, .2, .34) }, { p: V(1.36, -.38, -.12), s: V(.40, .15, .3) }];
  for (let i = 0; i < 6000 && grana.length < 92; i++) { const c = { x: (r() * 2 - 1) * 2.5, y: (r() * 2 - 1) * .95, z: -.22 - Math.pow(r(), 1.4) * 1.3, r: .19 + r() * .1, h: .0157 * Math.floor(5 + 19 * r() * r()) };
    if (![1, -1].every(k => inside(c.x + k * c.r, c.y + k * c.h / 2, c.z, .84))) continue;
    if (grana.some(o => Math.hypot(o.x - c.x, (o.z - c.z) * .8) < (o.r + c.r) * 1.08 && Math.abs(o.y - c.y) < (o.h + c.h) / 2 + .05)) continue;
    if (starch.some(s => ((c.x - s.p.x) / (s.s.x + c.r)) ** 2 + ((c.y - s.p.y) / (s.s.y + c.h * .6)) ** 2 < 1)) continue; grana.push(c); }
  const prof = [[0, -.5], [.96, -.5], [1, -.46], [1, .46], [.96, .5], [0, .5]].map(p => new THREE.Vector2(...p)), cyl = new THREE.LatheGeometry(prof, 36);
  add(g, instances(cyl, mat(e, { frag: `float y=vPos.y/.0157+.822; float px=fwidth(y); float s=smoothstep(.30,.42,abs(fract(y)-.5)); s=mix(s,.35,smoothstep(.35,.9,px));
    vec3 a=vec3(.20,.42,.12)*(.8+.35*vData.a),b=vec3(.04,.12,.03); col=abs(vObj.y)<.47?mix(a,b,s):a*1.12*(.86+.28*vn2(vPos.xz*70.)); spec=.2; wrap=.5; emis=col*.12;` }), grana.map(c => ({ m: trs(V(c.x, c.y, c.z), null, V(c.r, c.h, c.r)), d: [1, 1, 1, r()] }))));
  // stroma thylakoids: long, gently wavy sheets that run between the grana
  const sheets = []; for (let y = -.98; y <= .9; y += .062) { const yy = y + (r() - .5) * .02, w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(yy + .05) / 1.12, 2.27)), .5); if (w > .25) sheets.push({ m: trs(V(0, yy, 0), null, V(w * .94, 1, w * .94)), d: [1, 1, 1, r()] }); }
  const sheet = new THREE.PlaneGeometry(CHL.x * 2, CHL.z * 2, 90, 30); sheet.rotateX(-Math.PI / 2);
  add(g, instances(sheet, mat(e, { vert: 'p.y+=.034*sin(p.x*3.1+aData.w*40.)+.022*sin(p.x*7.3+p.z*3.+aData.w*90.);', frag: `if(vPos.z>.02||length(vObj.xz/vec2(${CHL.x},${CHL.z}))>1.) discard; float k=fbm2(vObj.xz*vec2(1.5,2.6)+vData.a*60.); if(k<.44) discard;
    if(length(vPos.xz-vec2(0.,-.25))<.245&&abs(vPos.y)<.12) discard; for(int i=0;i<2;i++){ vec3 c=i==0?vec3(-1.32,.22,-.1):vec3(1.36,-.38,-.12),s=i==0?vec3(.55,.215,.37):vec3(.43,.165,.33); if(length((vPos-c)/s)<1.) discard; } col=mix(vec3(.19,.34,.12),vec3(.13,.26,.09),vData.a)*(.9+.2*vn2(vPos.xz*40.)); col=mix(col,vec3(.46,.64,.30),1.-smoothstep(.0,.02,.02-vPos.z)); wrap=.7; emis=col*.1;` }), sheets));
  const ball = new THREE.SphereGeometry(1, 28, 20);
  add(g, instances(ball, mat(e, { frag: 'col=vec3(.88,.88,.80)*(.9+.12*vn3(vPos*9.)); spec=.3; wrap=.6;' }), starch.map(s => ({ m: trs(s.p, euler(0, 0, .06), s.s), d: [1, 1, 1, 0] }))));
  const glob = []; for (let i = 0; i < 300 && glob.length < 34; i++) { const p = V((r() * 2 - 1) * 2.3, (r() * 2 - 1) * .85, -.05 - r() * .4); if (inside(p.x, p.y, p.z, .75) && !grana.some(c => Math.hypot(c.x - p.x, c.z - p.z) < c.r + .07 && Math.abs(c.y - p.y) < c.h / 2 + .07)) glob.push({ m: trs(p, null, .032 + r() * .032), d: [1, 1, 1, 0] }); }
  add(g, instances(ball, mat(e, { frag: 'col=vec3(.62,.47,.14); spec=.5;' }), glob));
  return g;
}
