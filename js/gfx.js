import * as THREE from '../vendor/three/three.module.js';
export { THREE };

// Shared uniforms. Lengths called "view" are fractions of the screen height at the focus plane.
export const G = { uTime: { value: 0 }, uPx: { value: 1 / 800 } };

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}
float fbm2(vec2 p){return vn2(p)*.5+vn2(p*2.03+7.1)*.28+vn2(p*4.1+3.7)*.15+vn2(p*8.3)*.07;}
float fbm3(vec3 p){return vn3(p)*.55+vn3(p*2.03+7.1)*.3+vn3(p*4.1+3.7)*.15;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
const LIGHT = /* glsl */`
uniform float uTime,uPx,uScale; uniform vec4 uFog; uniform vec2 uNear; uniform vec3 uSky,uGround,uSun;
const vec3 L=normalize(vec3(-.45,.72,.53));
vec3 lit(vec3 col,vec3 n,vec3 v,float spec,float wrap,float ao){
  float d=max(0.,(dot(n,L)+wrap)/(1.+wrap)); vec3 h=normalize(L+v);
  vec3 a=mix(uGround,uSky,n.y*.5+.5)*ao;
  return col*(a+uSun*d)+uSun*spec*pow(max(dot(n,h),0.),38.);
}
vec3 fogged(vec3 c,float viewDist){float d=viewDist/uScale; return mix(uFog.rgb,c,exp(-d*uFog.w));}
`;
const base = o => Object.assign({
  uScale: { value: 1 }, uFog: { value: new THREE.Vector4(0, 0, 0, 0) }, uNear: { value: new THREE.Vector2(.03, .12) },
  uSky: { value: new THREE.Color(.62, .7, .68) }, uGround: { value: new THREE.Color(.2, .24, .2) }, uSun: { value: new THREE.Color(.8, .76, .66) },
  uShrink: { value: 0 }, uTime: G.uTime, uPx: G.uPx }, o);

/** Lit surface material. `vert` may change p (local position) and nn (normal); `frag` fills in col, n, spec, alpha, emis. */
export function mat(env, { vert = '', frag = '', head = '', vhead = '', uniforms = {}, wrap = .35, ...opts } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...env, ...uniforms }, side: THREE.DoubleSide, ...opts,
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
    fragmentShader: `${NOISE}${LIGHT} varying vec3 vPos,vView,vN,vObj; varying vec2 vUv; varying vec4 vData; ${head}
void main(){ vec3 col=vData.rgb,emis=vec3(0.),v=normalize(-vView); float spec=.08,alpha=1.,ao=1.,wrap=${wrap.toFixed(2)};
 bool front=gl_FrontFacing; vec3 n=normalize(vN)*(front?1.:-1.);
 float nf=smoothstep(uNear.x,uNear.y,-vView.z);
 ${frag}
 ${opts.transparent ? 'alpha*=nf;' : 'if(nf<ign(gl_FragCoord.xy)) discard;'}
 if(alpha<.004) discard;
 gl_FragColor=vec4(fogged(lit(col,n,v,spec,wrap,ao)+emis,length(vView)),alpha); }`,
  });
}
/** Bump mapping from screen-space derivatives of a height given in local units. */
export const BUMP = /* glsl */`
vec3 bump(vec3 n,float h){ vec3 dx=dFdx(vView),dy=dFdy(vView); vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1);
 vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*uScale; return normalize(abs(det)*n-g); }`;

/** Spheres drawn as camera-facing quads with a true sphere normal and depth: cheap enough for thousands of atoms. */
export function spheres(env, list, { frag = '', uniforms = {}, head = '', spec = .5, ...opts } = {}) {
  const g = new THREE.InstancedBufferGeometry(), n = list.length;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const c = new Float32Array(n * 4), t = new Float32Array(n * 4);
  list.forEach((s, i) => { c.set([s.p[0], s.p[1], s.p[2], s.r], i * 4); t.set([...s.c, s.k ?? 1], i * 4); });
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(t, 4));
  g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...env, ...uniforms }, alphaToCoverage: !opts.transparent, ...opts,
    vertexShader: `attribute vec4 aC,aT; uniform float uScale; varying vec3 vC; varying vec2 q; varying float vR; varying vec4 vT; varying vec3 vPos; uniform float uShrink;
void main(){ vPos=aC.xyz; vec4 mv=modelViewMatrix*vec4(aC.xyz,1.); vR=aC.w*uScale*(1.-uShrink); q=position.xy*1.12; vC=mv.xyz; vT=aT; mv.xy+=q*vR; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${NOISE}${LIGHT} uniform mat4 projectionMatrix; varying vec3 vC; varying vec2 q; varying float vR; varying vec4 vT; varying vec3 vPos; ${head}
void main(){ float r2=dot(q,q); float w=fwidth(r2); float cov=1.-smoothstep(1.-w,1.+w*.3,r2); if(cov<.02) discard;
 float z=sqrt(max(0.,1.-r2)); vec3 n=vec3(q,z),col=vT.rgb,emis=vec3(0.); vec3 p=vC+n*vR; float alpha=1.,spec=${spec.toFixed(2)};
 float nf=smoothstep(uNear.x,uNear.y,-p.z); ${frag}
 ${opts.transparent ? 'alpha*=nf*cov;' : 'if(nf<ign(gl_FragCoord.xy)) discard; alpha=cov;'}
 vec4 cp=projectionMatrix*vec4(p,1.); gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);
 gl_FragColor=vec4(fogged(lit(col,n,normalize(-p),spec,.35,.75+.25*z)+emis,length(p)),alpha); }` }));
  m.frustumCulled = false; return m;
}

/** list: [{m: Matrix4, d: [r,g,b,seed]}] */
export function instances(geo, material, list) {
  const mesh = new THREE.InstancedMesh(geo, material, list.length), d = new Float32Array(list.length * 4);
  list.forEach((e, i) => { mesh.setMatrixAt(i, e.m); d.set(e.d || [1, 1, 1, 0], i * 4); });
  mesh.geometry = geo.clone(); mesh.geometry.setAttribute('aData', new THREE.InstancedBufferAttribute(d, 4));
  mesh.frustumCulled = false; return mesh;
}
export const env = (o = {}) => base(o);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function trs(p, q, s) { return new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), typeof s === 'number' ? V(s, s, s) : s || V(1, 1, 1)); }
export const euler = (x, y, z, o = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
/** Quaternion taking +Y to direction d. */
export const aim = d => new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
export const rod = (a, b, r) => trs(a.clone().add(b).multiplyScalar(.5), aim(b.clone().sub(a)), V(r, a.distanceTo(b), r));
export function tube(points, radius, seg = 60, sides = 10) { // radius: t => r
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, sides), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), r = radius(i / seg);
    for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  return g;
}
export const add = (g, ...o) => { o.forEach(x => g.add(x)); return g; };
