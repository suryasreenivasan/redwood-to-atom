// What happens to each level after it is drawn: soft contact shade, depth of field, light shafts, then blending over the backdrop.
import { THREE, NOISE, BACKDROP, G } from './gfx.js';
import { CAM, FOV } from './scale.js';

const NEAR = .02, FAR = 60, TAN = Math.tan(FOV * Math.PI / 360);
const quad = (frag, uniforms, blend) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...uniforms, tRnd: G.tRnd, uJit: G.uJit }, depthTest: false, depthWrite: false, transparent: !!blend, blending: blend ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 vUv; ${NOISE} ${frag}` }))); return s; };
const DEPTH = `uniform highp sampler2D d; uniform vec4 P; float lin(float z){ return ${(NEAR * FAR).toFixed(3)}/(${FAR.toFixed(1)}-z*${(FAR - NEAR).toFixed(2)}); } float dep(vec2 q){ return lin(textureLod(d,q,0.).r); }`;

export class Post {
  constructor(renderer, samples) {
    this.r = renderer; this.vec = new THREE.Vector4(); this.box = null; this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const small = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.a = small(); this.b = small(); this.c = small(); this.s = small();
    const P = { value: new THREE.Vector4() }, d = { value: this.rt.depthTexture }, t = { value: this.rt.texture }; this.P = P;
    // Contact shade ("scalable ambient obscurance"): how much of the space around a point is filled by nearer things.
    this.aoU = { d, P, R: { value: .07 }, K: { value: 1 } };
    this.ao = quad(`${DEPTH} uniform float R,K; vec3 pos(vec2 q){ float z=dep(q); return vec3((q*2.-1.)*P.xy*z,-z); }
     void main(){ float z=dep(vUv); vec2 px=P.zw; if(z>40.){ gl_FragColor=vec4(1.,1.,1.,1.); return; } vec3 p=pos(vUv);
      vec3 l=p-pos(vUv-vec2(px.x,0.)),r=pos(vUv+vec2(px.x,0.))-p,b=p-pos(vUv-vec2(0.,px.y)),u=pos(vUv+vec2(0.,px.y))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(u.z)?b:u));
      float rad=min(R/(z*2.*P.y),.22),a0=ign(gl_FragCoord.xy)*6.2832,s=0.; vec2 asp=vec2(P.y/P.x,1.);
      for(int i=0;i<9;i++){ float f=(float(i)+.5)/9.,a=a0+float(i)*2.3999632*1.; vec3 v=pos(vUv+vec2(cos(a),sin(a))*rad*f*asp)-p; float vv=dot(v,v),vn=dot(v,n)-.004*z; float k=max(R*R-vv,0.)/(R*R); s+=k*k*k*max(vn,0.)/(vv+.0008*R)*R; }
      float ao=pow(clamp(1.-s*K*.42,0.,1.),1.3); float e=clamp(z*.12,0.,.999)*255.; gl_FragColor=vec4(ao,floor(e)/255.,fract(e),1.); }`, this.aoU);
    this.blU = { t: { value: null }, px: { value: new THREE.Vector2() } };
    this.bl = quad(`uniform sampler2D t; uniform vec2 px; float z(vec4 c){ return c.g*255.+c.b; } void main(){ vec4 c=texture2D(t,vUv); float s=c.r*2.,w=2.,zc=z(c); for(int i=0;i<8;i++){ float a=float(i)*.7854+.39; vec2 o=vec2(cos(a),sin(a))*(i%2==0?1.6:3.1)*px; vec4 q=texture2D(t,vUv+o); float k=exp(-abs(z(q)-zc)*1.6/(1.+zc*.02)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.gb,1.); }`, this.blU);
    // Depth of field: a disc of samples whose size follows the distance from the focus plane, which passes through the target.
    this.dfU = { d, P, t, C: { value: 0 }, F: { value: CAM } };
    const COC = `float coc(float z){ return clamp(abs(1.-F/z)-.03,0.,1.)*C; }`;
    this.df = quad(`${DEPTH} uniform sampler2D t; uniform float C,F; ${COC} vec4 px(vec2 q){ vec4 c=texture2D(t,q); c.a=1.-c.a; return c; }
     void main(){ float zc=dep(vUv),cc=coc(zc); vec4 s=px(vUv); float w=1.; vec2 asp=vec2(P.y/P.x,1.); float a0=ign(gl_FragCoord.xy)*6.2832,R=max(cc,C*.35);
      for(int i=0;i<18;i++){ float f=sqrt((float(i)+.6)/18.),a=a0+float(i)*2.3999632; vec2 q=vUv+vec2(cos(a),sin(a))*f*R*asp; float z=dep(q),c=coc(z); if(z>zc) c=min(c,cc*1.6); float k=smoothstep(f*R-.004,f*R+.004,c+.002); vec4 g=px(q); s+=g*k; w+=k; } gl_FragColor=s/w; }`, this.dfU);
    this.shU = { d, P, m: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, inv: { value: new THREE.Matrix4() }, sm: { value: null }, L: { value: new THREE.Vector3() }, uTime: G.uTime, off: { value: 0 }, beam: { value: 0 }, reach: { value: 330 } };
    // Light shafts: walk along each ray and ask the baked sun map whether that bit of mist is lit.
    this.sh = quad(`${DEPTH} uniform mat4 m,inv; uniform vec3 cam,L; uniform float uTime,off,beam,reach; uniform highp sampler2DShadow sm;
     void main(){ float z=min(dep(vUv),20.); vec3 e=(inv*vec4((vUv*2.-1.+vec2(0.,off))*P.xy*z,-z,1.)).xyz-cam; float len=length(e); vec3 dir=e/len; len=min(len,reach); float st=len/22.,j=ign(gl_FragCoord.xy),s=0.;
      for(int i=0;i<22;i++){ float f=(float(i)+j)*st; vec3 p=cam+dir*f; vec3 q=(m*vec4(p,1.)).xyz; float o=max(abs(q.x-.5),abs(q.y-.5)); float l=o>.5?1.:textureLod(sm,q+vec3(0.,0.,-.002),0.); /* the canopy goes on above and beyond what is modelled: only gaps in it let beams through */ l*=mix(1.,.10+3.4*smoothstep(.56,.80,vn2(q.xy*vec2(74.,74.)+3.)*.72+vn2(q.xy*190.)*.28),beam); float hgt=exp(-max(p.y+20.,0.)*.022); float n=.45+1.1*vn3(p*.045+vec3(uTime*.06,0.,uTime*.03)); s+=l*hgt*n*exp(-f*.0062)*st; }
      float g=dot(dir,L); float ph=.16+.9*pow(max(g*.5+.5,0.),5.); s=1.-exp(-s*.017*ph); gl_FragColor=vec4(vec3(s),1.); }`, this.shU);
    this.coU = { t, d, P, C: this.dfU.C, F: this.dfU.F, tA: { value: this.b.texture }, tD: { value: this.c.texture }, tS: { value: this.s.texture }, k: { value: 1 }, A: { value: 0 }, S: { value: 0 }, sc: { value: new THREE.Color(1, .9, .68) }, sp: { value: new THREE.Vector2() } };
    this.co = quad(`${DEPTH} uniform sampler2D t,tA,tD,tS; uniform float k,A,C,F,S; uniform vec3 sc; uniform vec2 sp; ${COC}
     void main(){ vec4 c=texture2D(t,vUv); c.a=1.-c.a; c.rgb=min(c.rgb,vec3(1.));
      if(C>0.){ float b=smoothstep(.0012,.006,coc(dep(vUv))); vec4 q=texture2D(tD,vUv); b=max(b,smoothstep(.1,.6,q.a-c.a)*step(.0015,C)); c=mix(c,q,b); }
      if(A>0.){ float a=mix(1.,texture2D(tA,vUv).r,A); c.rgb*=pow(vec3(a),vec3(.92,1.,1.08)); }
      if(S>0.){ float s=0.; for(int i=0;i<9;i++) s+=texture2D(tS,vUv+vec2(i%3-1,i/3-1)*sp).r/9.; s=max(0.,s-.05)*1.05; vec3 g=sc*s*S; c.rgb=c.rgb*(1.-g*.55)+g*.8; c.a=c.a+(1.-c.a)*s*S*.35; }
      vec2 q=vUv-.5; c.rgb*=1.-.40*dot(q,q); gl_FragColor=c*k; }`, this.coU, true);
    // The backdrop: a gradient with a glow. Close up it is the forest itself, drawn once and thrown out of focus.
    this.bgU = { uBgA: G.uBgA, uBgB: G.uBgB, uGlow: G.uGlow, uAsp: G.uAsp, tF: { value: null }, kF: { value: 0 }, lod: { value: 3 }, rot: { value: new THREE.Matrix3() }, T: { value: new THREE.Vector4() }, dim: { value: new THREE.Vector3(1, 1, 1) } };
    this.bg = quad(`${BACKDROP} uniform sampler2D tF; uniform float kF,lod; uniform mat3 rot; uniform vec4 T; uniform vec3 dim;
     vec3 soft(vec2 q){ vec2 r=vec2(1024.,512.)/exp2(lod),e=.75/r; vec3 c=vec3(0.); for(int i=0;i<9;i++) c+=textureLod(tF,q+vec2(float(i%3)-1.,float(i/3)-1.)*e,lod).rgb*(i==4?.24:(i&1)==0?.075:.115); return c; }
     void main(){ vec3 c=backdrop(vUv); if(kF>0.){ vec3 d=rot*vec3((vUv*2.-1.+vec2(0.,T.w))*T.xy,-1.); vec2 q=d.xy/-d.z/vec2(${BAKE_X},${BAKE_Y})*.5+.5; c=mix(c,soft(q)*dim,kF); } vec2 q=vUv-.5; c*=1.-.40*dot(q,q); c+=(ign(gl_FragCoord.xy)-.5)/255.; gl_FragColor=vec4(c,1.); }`, this.bgU);
  }
  /** Start compiling the shaders of all effects. */
  warm() { return Promise.all([this.bg, this.ao, this.bl, this.df, this.sh, this.co].map(s => this.r.compileAsync(s, this.flat))); }
  /** Targets for refining a still picture: the first picture, one pass, and the running average (kept as squares, so bright spots of blur stay bright). */
  hold() {
    if (this.sum?.width === this.w && this.sum.height === this.h) return; this.drop(); const o = { depthBuffer: false, minFilter: THREE.LinearFilter }, make = x => new THREE.WebGLRenderTarget(this.w, this.h, { ...o, ...x });
    this.first = make(); this.one = make(); this.sum = make({ type: THREE.HalfFloatType });
    if (!this.gaU) { this.gaU = { t: { value: null }, k: { value: 1 } }; this.ga = quad('uniform sampler2D t; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb; gl_FragColor=vec4(c*c*k,k); }', this.gaU, true);
      this.viU = { a: { value: null }, b: { value: null }, k: { value: 0 }, o: { value: 1 }, z: { value: new THREE.Vector4(1, 0, 0, 0) } };
      this.vi = quad('uniform sampler2D a,b; uniform float k,o; uniform vec4 z; void main(){ vec2 q=(vUv-.5-z.yz)*z.x+.5+z.yz; vec3 c=mix(texture2D(a,q).rgb,sqrt(max(texture2D(b,q).rgb,0.)),k)+(ign(gl_FragCoord.xy)-.5)/255.; gl_FragColor=vec4(c,1.)*o*step(max(abs(q.x-.5),abs(q.y-.5)),.5); }', this.viU, true); }
    this.viU.a.value = this.first.texture; this.viU.b.value = this.sum.texture; this.gaU.t.value = this.one.texture;
  }
  drop() { for (const k of ['first', 'one', 'sum']) { this[k]?.dispose(); this[k] = null; } }
  /** Add the latest pass to the average with weight k. */
  gather(k) { this.gaU.k.value = k; this.pass(this.ga, this.sum); }
  /** Put the refined picture on the screen: k, how far it has replaced the first one; o, opacity; zoom, its scale about (x, y) from the centre. */
  show(k, o = 1, zoom = 1, x = 0, y = 0) { this.viU.k.value = k; this.viU.o.value = o; this.viU.z.value.set(zoom, x, y, 0); this.pass(this.vi, null); }
  size(w, h) { this.w = w; this.h = h; this.rt.setSize(w, h); const half = [Math.ceil(w / 2), Math.ceil(h / 2)]; for (const t of [this.a, this.b, this.c]) t.setSize(...half); const th = [Math.ceil(w / 4), Math.ceil(h / 4)]; this.s.setSize(...th);
    this.P.value.set(TAN * w / h, TAN, 2 / w, 2 / h); this.blU.px.value.set(1 / half[0], 1 / half[1]); this.coU.sp.value.set(1 / th[0], 1 / th[1]); }
  pass(scene, target) { const box = this.box; if (box && target) { const k = target.width / this.w; target.scissor.set(Math.floor(box[0] * k), Math.floor(box[1] * k), Math.ceil(box[2] * k) + 1, Math.ceil(box[3] * k) + 1); target.scissorTest = true; } this.r.setRenderTarget(target); if (box && !target) { const g = this.r.state; g.scissor(this.vec.set(...box)); g.setScissorTest(true); } this.r.render(scene, this.flat); if (box) { if (target) target.scissorTest = false; else this.r.state.setScissorTest(false); } }
  /** Blend the level in `rt` over the canvas. a: opacity; ao {R, K}; dof: blur as a fraction of the view height; shafts 0..1; box: draw only this part */
  finish(a, { ao = 0, R = .07, dof = 0, shafts = 0 }, box = null, out = null) { this.box = box;
    this.coU.k.value = a; this.coU.A.value = ao; this.dfU.C.value = dof; this.coU.S.value = shafts;
    if (ao > .01) { this.aoU.R.value = R; this.pass(this.ao, this.a); this.blU.t.value = this.a.texture; this.pass(this.bl, this.b); }
    if (dof > 0) this.pass(this.df, this.c);
    if (shafts > 0) this.pass(this.sh, this.s);
    this.pass(this.co, out); this.box = null;
  }
}
/** Half-angles (as tangents) covered by the baked out-of-focus surroundings. */
export const BAKE_TX = 2.2, BAKE_TY = 1.1;
const BAKE_X = BAKE_TX.toFixed(2), BAKE_Y = BAKE_TY.toFixed(2);
