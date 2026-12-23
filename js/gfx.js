import * as THREE from '../vendor/three/three.module.js';
export { THREE };

// Shared uniforms. Lengths called "view" are fractions of the screen height at the focus plane.
/** Random numbers on a 256 x 256 grid; the second channel is the same grid shifted, so one lookup gives two neighbouring slices of 3-D noise. */
const GRID = (() => { const N = 256, v = new Float32Array(N * N), d = new Uint16Array(N * N * 2); let s = 20261; for (let i = 0; i < N * N; i++) { s = (s * 1664525 + 1013904223) >>> 0; let x = s; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; v[i] = (x >>> 0) / 4294967296; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; d[i * 2] = THREE.DataUtils.toHalfFloat(v[i]); d[i * 2 + 1] = THREE.DataUtils.toHalfFloat(v[(y + 17) % N * N + (x + 37) % N]); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
export const G = { tRnd: { value: GRID }, uTime: { value: 0 }, uPx: { value: 1 / 800 }, uBgA: { value: new THREE.Vector3() }, uBgB: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector4() }, uAsp: { value: 1 }, uBake: { value: 0 }, uMinA: { value: .004 }, uJit: { value: 0 }, uSkyOn: { value: 0 } };

export const NOISE = /* glsl */`
uniform highp sampler2D tRnd; uniform float uJit;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn2(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(tRnd,(i+f+.5)/256.,0.).r;}
float vn3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 s=textureLod(tRnd,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.,0.).rg;return mix(s.x,s.y,f.z);}
float fbm2(vec2 p){return vn2(p)*.5+vn2(p*2.03+7.1)*.28+vn2(p*4.1+3.7)*.15+vn2(p*8.3)*.07;}
float fbm3(vec3 p){return vn3(p)*.55+vn3(p*2.03+7.1)*.3+vn3(p*4.1+3.7)*.15;}
float ign(vec2 p){p+=5.588238*uJit;return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
/** The backdrop. Haze fades things into exactly this colour, so there is never an edge between scene and sky. */
export const BACKDROP = /* glsl */`
uniform vec3 uBgA,uBgB; uniform vec4 uGlow; uniform float uAsp;
vec3 backdrop(vec2 uv){ vec2 p=(uv-vec2(.5,.56))*vec2(uAsp,1.); vec3 c=mix(uBgB,uBgA,smoothstep(0.,.95,uv.y)); c*=1.1-.30*smoothstep(.1,1.05,length(p));
 vec2 g=(uv-uGlow.xy)*vec2(uAsp,1.); return c+uGlow.w*vec3(1.,.93,.78)*(exp(-dot(g,g)*uGlow.z)+.35*exp(-dot(g,g)*uGlow.z*.18)); }`;
// Colours are written as display colours, lit in linear light, then put through a filmic curve.
const LIGHT = BACKDROP + /* glsl */`
uniform float uTime,uPx,uScale,uExp,uHaze,uBake,uMinA,uShOn; uniform vec2 uNear; uniform vec3 uSky,uGround,uSun,uL,uUp; uniform mat4 uShA,uShB; uniform vec2 uShT; uniform highp sampler2DShadow tShA,tShB,tShC; uniform mat4 uShC; uniform vec3 uSkyL; uniform float uSkyOn,uShU;
vec3 lin(vec3 c){ return c*(c*(c*.305306011+.682171111)+.012522878); }
vec3 tone(vec3 c){ c=max(c*uExp,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(.4545)); }
float tap(highp sampler2DShadow t,vec3 q){ return textureLod(t,q,0.); } // an explicit level lets the graphics card skip lookups it does not need
float tapsh(highp sampler2DShadow t,vec3 q,float r){ return .25*(tap(t,q+vec3(r,.4*r,0.))+tap(t,q+vec3(-.4*r,r,0.))+tap(t,q+vec3(-r,-.4*r,0.))+tap(t,q+vec3(.4*r,-r,0.))); }
/** Sunlight reaching P (local units). Two baked maps: a sharp one around the target, a wide one for the rest. */
float sunAt(vec3 P,vec3 nl){ if(uShOn<.5) return 1.; vec3 a=(uShA*vec4(P+nl*uShT.x*1.6,1.)).xyz; vec3 e=abs(a-.5); float k=smoothstep(.40,.48,max(e.x,max(e.y,e.z))); float s=0.;
 if(k<1.) s+=(1.-k)*tapsh(tShA,a,1.5/1024.);
 if(k>0.){ vec3 b=(uShB*vec4(P+nl*uShT.y*1.6,1.)).xyz; e=abs(b-.5); float o=max(e.x,max(e.y,e.z)); s+=k*(o>.5?1.:mix(tapsh(tShB,b,1.8/float(textureSize(tShB,0).x)),1.,smoothstep(.40,.5,o))); } return s; }
/** While a still picture is refined, every pass lights the scene from one more point of the sky, with its own shadow map. */
float skyAt(vec3 P,vec3 nl){ vec3 c=(uShC*vec4(P+nl*uShU*1.8,1.)).xyz; vec3 e=abs(c-.5); return max(e.x,max(e.y,e.z))>.5?.7:tap(tShC,c); }
`;
const SHADE = /* glsl */`
 vec3 alb=lin(col); float nl=dot(n,uL),nv=max(dot(n,v),1e-3),up=dot(n,uUp)*.5+.5; vec3 sun=uSun*sh; vec3 amb=mix(uGround,uSky,up*up*(3.-2.*up))*(.78+.44*dot(n,vec3(.64,.26,.72)))*ao,thru=mix(uSky,uGround,up)*ao; /* a little brighter from the open side behind the viewer */
 if(uSkyOn>0.){ float c_=dot(n,uSkyL)*2.,a_=mix(1.,ao,.35); vec3 s_=uSky*uSkyOn*sky_*(.6+.8*dot(uSkyL,uUp)); amb=(s_*max(c_,0.)+uGround*(1.-up)*a_)*(.78+.44*dot(n,vec3(.64,.26,.72))); thru=s_*max(-c_,0.)+uGround*up*a_; }
 vec3 lc=alb*(amb+sun*max(0.,(nl+wrap)/(1.+wrap))*mix(1.,ao,.35));
 if(trans>0.) lc+=trans*alb*tint*(sun*(max(0.,-nl)*.8+.55*pow(max(0.,dot(-v,uL)),3.))+.45*thru);
 vec3 hv=normalize(uL+v); float nh=max(dot(n,hv),0.),lh=max(dot(uL,hv),.05),r4=rough*rough; r4*=r4; float q_=nh*nh*(r4-1.)+1.; float D=min(r4/(q_*q_*max(.1,lh*lh)*(rough*4.+2.)),24.);
 vec3 rf=reflect(-v,n); float ru=dot(rf,uUp); float fr=pow(1.-nv,5.)*(1.-rough*.75); vec3 er=mix(uGround,uSky*1.25,smoothstep(-.35,.5,ru))+uSky*1.6*smoothstep(.72-.3*rough,1.,ru)*(1.-rough);
 lc+=spec*(sun*D*max(nl,0.)*(.04+.96*(1.-rough)*(1.-rough)*pow(1.-lh,5.))*3.1+er*(.04*(1.-.4*rough)+fr*.6)*ao);`;
const DUMMY = (() => { const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; return t; })();
/** Until a level has its shadow maps, its shaders read this one-pixel map. It must exist on the graphics card before the first draw. */
export function prime(renderer) { const rt = new THREE.WebGLRenderTarget(1, 1, { depthTexture: DUMMY }); renderer.setRenderTarget(rt); renderer.clear(); renderer.setRenderTarget(null); }
const HAZE = new WeakMap(), PLAIN = 'float clear_(vec3 P,float d){ return exp(-d*uHaze); }';
/** Light and haze of one level. `haze` may replace the function giving how clearly a point at distance d is seen. */
export function env(o = {}, haze = PLAIN) {
  const e = { uScale: { value: 1 }, uHaze: { value: 0 }, uNear: { value: new THREE.Vector2(.03, .12) }, uExp: { value: 1 }, uShrink: { value: 0 },
    uSky: { value: new THREE.Color(.42, .52, .56) }, uGround: { value: new THREE.Color(.10, .12, .08) }, uSun: { value: new THREE.Color(2.4, 2.15, 1.7) }, uL: { value: V(-.45, .72, .53).normalize() }, uUp: { value: V(0, 1, 0) },
    uShOn: { value: 0 }, uShA: { value: new THREE.Matrix4() }, uShB: { value: new THREE.Matrix4() }, uShT: { value: new THREE.Vector2(1, 1) }, tShA: { value: DUMMY }, tShB: { value: DUMMY }, tShC: { value: DUMMY }, uShC: { value: new THREE.Matrix4() }, uShU: { value: 1 }, uSkyL: { value: V(0, 1, 0) }, ...G };
  for (const k in o) { const v = o[k]; if (Array.isArray(v)) e[k].value.setRGB ? e[k].value.setRGB(...v) : e[k].value.set(...v); else if (typeof v === 'number') e[k].value = v; else e[k] = v; }
  HAZE.set(e, haze); return e;
}
/** The alpha channel holds how much of the backdrop still shows: cleared to 1, set to 0 by anything solid, scaled down by anything clear.
 *  With alpha-to-coverage this stays exact for every sample, so leaves in front of leaves have no pale fringe. */
const SOLID = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor };
const CLEAR = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
/** Lit surface material. `vert` may change p (local position) and nn (normal). `frag` fills in col, n, and any of
 *  spec (1 = ordinary), rough, wrap, at_ (the point whose shadow counts), trans + tint (light passing through), ao, alpha, emis (linear light). */
export function mat(env, { vert = '', frag = '', head = '', vhead = '', uniforms = {}, wrap = 0, plain = false, ...opts } = {}) { // plain: colour and slope only, for baking; it compiles many times faster
  return new THREE.ShaderMaterial({
    uniforms: { ...env, ...uniforms }, side: THREE.DoubleSide, ...(opts.transparent ? CLEAR : SOLID), ...opts,
    vertexShader: `${NOISE} uniform float uTime,uScale; ${vhead}
#ifdef USE_INSTANCING
attribute vec4 aData;
#endif
varying vec3 vPos,vView,vN,vObj; varying vec2 vUv; varying vec4 vData;
void main(){ vec3 p=position,nn=normal; vUv=uv; vObj=position; vData=vec4(1.);
#ifdef USE_INSTANCING
 vData=aData;
#endif
 ${vert}
 vec4 w=vec4(p,1.);
#ifdef USE_INSTANCING
 w=instanceMatrix*w; mat3 im=mat3(instanceMatrix); nn=im*(nn/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
#endif
 vPos=w.xyz; vec4 mv=modelViewMatrix*w; vView=mv.xyz; vN=normalize(mat3(modelViewMatrix)*nn); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${NOISE}${LIGHT} uniform mat4 modelViewMatrix; varying vec3 vPos,vView,vN,vObj; varying vec2 vUv; varying vec4 vData; ${HAZE.get(env)}
vec3 toLocal(vec3 d){ return normalize(d*mat3(modelViewMatrix)); } vec3 toView(vec3 d){ return normalize(mat3(modelViewMatrix)*d); }
${BUMP} ${head}
void main(){ vec3 col=vData.rgb,emis=vec3(0.),tint=vec3(1.),v=normalize(-vView),at_=vPos; float spec=1.,rough=.6,trans=0.,alpha=1.,ao=1.,wrap=${wrap.toFixed(2)},lit_=1.;
 bool front=gl_FrontFacing; vec3 n=normalize(vN)*(front?1.:-1.);
 float nf=smoothstep(uNear.x,uNear.y,-vView.z);
 ${opts.transparent ? '' : 'if(nf<ign(gl_FragCoord.xy)) discard;'}
 ${frag}
 ${opts.transparent ? 'alpha*=nf;' : ''}
 if(alpha<uMinA) discard;
 if(uBake>.5){ gl_FragColor=uBake<1.5?vec4(col*ao,alpha):vec4(n*.5+.5,alpha); return; }
 ${plain ? 'gl_FragColor=vec4(col,alpha);' : `if(trans>0.){ float q_=dot(n,v); if(q_<.22) n=normalize(n+v*(.22-q_)); } float sh=lit_>.01&&(trans>0.||wrap>0.||dot(n,uL)>0.)?lit_*sunAt(at_,toLocal(n)):0.,sky_=uSkyOn>0.?skyAt(at_,toLocal(n)):1.; ${SHADE}
 vec3 out_=tone(lc+emis); float cl_=clear_(vPos,length(vView)/uScale); if(cl_<.997) out_=mix(backdrop(gl_FragCoord.xy*uPx/vec2(uAsp,1.)),out_,cl_); gl_FragColor=vec4(out_,alpha);`} }`,
  });
}
/** Bump mapping from screen-space derivatives of a height given in local units. */
const BUMP = /* glsl */`
vec3 bump(vec3 n,float h){ vec3 dx=dFdx(vView),dy=dFdy(vView); vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1);
 vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*uScale; return normalize(abs(det)*n-g); }`;

/** Spheres drawn as camera-facing quads with a true sphere normal and depth: cheap enough for thousands of atoms. */
export function spheres(env, list, { frag = '', uniforms = {}, head = '', spec = 1, rough = .45, ...opts } = {}) {
  const g = new THREE.InstancedBufferGeometry(), n = list.length;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const c = new Float32Array(n * 4), t = new Float32Array(n * 4);
  list.forEach((s, i) => { c.set([s.p[0], s.p[1], s.p[2], s.r], i * 4); t.set([...s.c, s.k ?? 1], i * 4); });
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(t, 4));
  g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...env, ...uniforms }, alphaToCoverage: !opts.transparent, ...(opts.transparent ? CLEAR : SOLID), ...opts,
    vertexShader: `attribute vec4 aC,aT; uniform float uScale; varying vec3 vC; varying vec2 q; varying float vR; varying vec4 vT; varying vec3 vPos; uniform float uShrink;
void main(){ vPos=aC.xyz; vec4 mv=modelViewMatrix*vec4(aC.xyz,1.); vR=aC.w*uScale*(1.-uShrink); q=position.xy*1.12; vC=mv.xyz; vT=aT; mv.xy+=q*vR; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${NOISE}${LIGHT} uniform mat4 projectionMatrix,modelViewMatrix; varying vec3 vC; varying vec2 q; varying float vR; varying vec4 vT; varying vec3 vPos; ${HAZE.get(env)} ${head}
void main(){ float r2=dot(q,q); float w=fwidth(r2); float cov=1.-smoothstep(1.-w,1.+w*.3,r2); if(cov<max(.02,uMinA)) discard;
 float z=sqrt(max(0.,1.-r2)); vec3 n=vec3(q,z),col=vT.rgb,emis=vec3(0.),tint=vec3(1.); vec3 p=vC+n*vR,v=normalize(-p); float alpha=1.,spec=${spec.toFixed(2)},rough=${rough.toFixed(2)},wrap=.12,trans=0.,ao=.8+.2*z,lit_=1.;
 float nf=smoothstep(uNear.x,uNear.y,-p.z); ${opts.transparent ? '' : 'if(nf<ign(gl_FragCoord.xy)) discard;'} ${frag}
 ${opts.transparent ? 'alpha*=nf*cov;' : 'alpha=cov;'}
 vec4 cp=projectionMatrix*vec4(p,1.); gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);
 vec3 nL=normalize(n*mat3(modelViewMatrix)); vec3 P=vPos+nL*vR/uScale; float sh=dot(n,uL)>-.13?lit_*sunAt(P,nL):0.,sky_=uSkyOn>0.?skyAt(P,nL):1.; ${SHADE}
 vec3 out_=tone(lc+emis); float cl_=clear_(P,length(p)/uScale); if(cl_<.997) out_=mix(backdrop(gl_FragCoord.xy*uPx/vec2(uAsp,1.)),out_,cl_); gl_FragColor=vec4(out_,alpha); }` }));
  m.frustumCulled = false; return m;
}

/** list: [{m: Matrix4, d: [r,g,b,seed]}] */
export function instances(geo, material, list) {
  const mesh = new THREE.InstancedMesh(geo, material, list.length), d = new Float32Array(list.length * 4);
  list.forEach((e, i) => { mesh.setMatrixAt(i, e.m); d.set(e.d || [1, 1, 1, 0], i * 4); });
  mesh.geometry = geo.clone(); mesh.geometry.setAttribute('aData', new THREE.InstancedBufferAttribute(d, 4));
  mesh.frustumCulled = false; return mesh;
}
/** The same, split into blocks that can be skipped when they are out of view. Nearest first, so hidden leaves cost little. */
export function patches(geo, material, list, cell, pad = 1.5, tall = 1e9) {
  const m = new Map(), g = new THREE.Group(); for (const e of list) { const a = e.m.elements, k = Math.floor(a[12] / cell) + ',' + Math.floor(a[13] / tall) + ',' + Math.floor(a[14] / cell); m.has(k) ? m.get(k).push(e) : m.set(k, [e]); }
  for (const l of m.values()) { l.sort((a, b) => b.m.elements[14] - a.m.elements[14]); const x = instances(geo, material, l); x.computeBoundingSphere(); x.boundingSphere.radius += pad; x.frustumCulled = true; g.add(x); } return g;
}
/** Large levels are built by generators that pause between their parts (`yield 'what comes next'`, or a bare `yield`), so that the page can be painted meanwhile.
 *  They also yield the promises of `warm` and `settled`, to wait for the graphics card without holding up the page. This does the rest of the work in one go, waiting for nothing. */
export const whole = parts => { if (!parts.next) return parts; let p; do p = parts.next(); while (!p.done); return p.value; };
/** Something made once for each renderer. `start` gets its shaders going, `parts` makes it in steps, and calling it makes whatever is still missing at once. */
export const once = make => {
  const jobs = new WeakMap(), job = r => { let j = jobs.get(r); if (!j) jobs.set(r, j = { parts: make(r) }); return j; }, get = r => { const j = job(r); return j.made ||= whole(j.parts); };
  get.start = r => { const j = job(r); if (!j.made) j.first ||= j.parts.next(); };
  get.parts = function* (r) { const j = job(r); get.start(r); if (!j.made) yield j.first.value; while (!j.made) { const p = j.parts.next(); if (p.done) j.made = p.value; else yield p.value; } return j.made; };
  return get; };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function trs(p, q, s) { return new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), typeof s === 'number' ? V(s, s, s) : s || V(1, 1, 1)); }
export const euler = (x, y, z, o = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
/** Quaternion taking +Y to direction d. */
export const aim = d => new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
/** Rotation whose x and z axes are (about) x and z. */
export const frame = (x, z) => { const a = x.clone().normalize(), y = V().crossVectors(z, a).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, y, V().crossVectors(a, y))); };
export const rod = (a, b, r) => trs(a.clone().add(b).multiplyScalar(.5), aim(b.clone().sub(a)), V(r, a.distanceTo(b), r));
export function tube(points, radius, seg = 60, sides = 10) { // radius: t => r
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, sides), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = radius(i / seg);
    for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  return g;
}
export const add = (g, ...o) => { o.forEach(x => g.add(x)); return g; };

/** Start compiling the shaders that `objects` need. The promise is kept when they are ready and the graphics card has caught up: the first use of a shader asks it questions, and it answers only then.
 *  A hidden page has nobody to keep waiting, and its timers are slow, so there everything is simply done at once. */
export function warm(renderer, objects) { const s = new THREE.Scene(); objects.forEach(o => s.add(o)); const ready = renderer.compileAsync(s, new THREE.OrthographicCamera()); objects.forEach(o => s.remove(o)); return document.hidden ? null : ready.then(() => settled(renderer)); }
/** The promise is kept when the graphics card has done all it was asked to do. More work before that would hold up the page. */
export async function settled(renderer) { const gl = renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (f && !document.hidden && !gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise(r => setTimeout(r, 2)); gl.deleteSync(f); }
/** Draw objects once into a texture with mipmaps, seen flat from +z. kind: 1 colour (with ao), 2 normal. Alpha is 1 where empty. */
export const bake = (...a) => whole(baking(...a));
export function* baking(renderer, objects, { w, h, box: [x0, x1, y0, y1], depth = 100, kind = 1, clear = [.2, .28, .12], repeat = false, samples = 4 }) {
  yield warm(renderer, objects); const rt = new THREE.WebGLRenderTarget(w, h, { samples });
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(x0, x1, y1, y0, 0, depth * 2); cam.position.z = depth; objects.forEach(o => s.add(o));
  const old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.getClearColor(cc); s.traverse(o => { const u = o.material?.uniforms; if (u?.uNear) { o.userData.near = u.uNear.value; u.uNear.value = new THREE.Vector2(-2, -1); } });
  G.uBake.value = kind; renderer.autoClear = false; renderer.setRenderTarget(rt); kind === 2 ? renderer.setClearColor(new THREE.Color(.5, .5, 1), 1) : renderer.setClearColor(new THREE.Color(...clear), 1); renderer.clear(); renderer.render(s, cam);
  G.uBake.value = 0; renderer.setClearColor(cc, ca); renderer.autoClear = ac; s.traverse(o => { if (o.userData.near) { o.material.uniforms.uNear.value = o.userData.near; delete o.userData.near; } }); objects.forEach(o => s.remove(o));
  // keep the picture, not the much larger buffers it was drawn with
  renderer.setRenderTarget(old); yield settled(renderer); const done = yield* painting(renderer, w, h, 'o=texelFetch(tIn,ivec2(gl_FragCoord.xy),0);', { repeat, head: 'uniform sampler2D tIn;', uniforms: { tIn: { value: rt.texture } } }); rt.dispose(); return done;
}
/** A flat pattern computed per pixel, baked into a (tiling) texture. `frag` sets vec4 o from vec2 uv. */
export const paint = (...a) => whole(painting(...a));
export function* painting(renderer, w, h, frag, { repeat = true, head = '', uniforms = {}, exact = false } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, exact ? { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } : { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping });
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ uniforms: { tRnd: G.tRnd, ...uniforms }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `${NOISE} varying vec2 vUv; ${head} void main(){ vec2 uv=vUv; vec4 o=vec4(0.); ${frag} gl_FragColor=o; }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); yield warm(renderer, [quad]); s.add(quad); const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(old); m.dispose(); rt.texture.renderTarget = rt; return rt.texture;
}
/** Noise that repeats, for tiling textures. */
export const TILE = /* glsl */`
float tn(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }`;
