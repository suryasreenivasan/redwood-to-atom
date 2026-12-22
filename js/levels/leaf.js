// The underside of the hero needle. Unit: micrometre. The surface lies DEPTH above the target, which is inside the leaf.
import { THREE, V, env, mat, tube, add, BUMP } from '../gfx.js';
import { SKIN } from '../scale.js';
import { NEEDLE, needlePoint, HERO_ANGLE, FOLIAGE_ENV } from './foliage.js';

export const DEPTH = SKIN * 1e6, PORE = { a: 13, b: 4.6 };          // pore half-length and half-width
const WAX = /* glsl */`
uniform mat4 modelViewMatrix;
float wax(vec2 q);
vec3 waxBump(vec3 n,vec2 q,float f,float amp){ float e=.5,w0=wax(q*f); mat3 m=mat3(modelViewMatrix)/uScale; return normalize(n-amp*(m[0]*(wax((q+vec2(e,0.))*f)-w0)+m[1]*(wax((q+vec2(0.,e))*f)-w0))/e); }
float wax(vec2 q){ return vn2(q*.9)*.45+vn2(q*vec2(2.3,2.9)+5.)*.35+vn2(q*6.1)*.2; }`;
export function buildLeaf() {
  const g = new THREE.Group(), e = env(FOLIAGE_ENV); g.userData.env = e; g.rotation.z = HERO_ANGLE * Math.PI / 180;
  const { L, W, u0, v0 } = NEEDLE, o = needlePoint(L, W, u0, v0), pos = [], uv = [], idx = [], nu = 90, nv = 60;
  const warp = (t, c) => { const d = t - c, m = d < 0 ? c : 1 - c; return c + Math.sign(d) * m * Math.pow(Math.abs(d) / m, 1.8); }; // finer mesh near the target
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = warp(i / nu, u0), v = warp(j / nv, (v0 + 1) / 2) * 2 - 1, p = needlePoint(L, W, u, v);
    pos.push((p[0] - o[0]) * 1e3, (p[1] - o[1]) * 1e3, (p[2] - o[2]) * 1e3 + DEPTH); uv.push(u, v); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  add(g, new THREE.Mesh(geo, mat(e, { head: BUMP + WAX, frag: /* glsl */`
 vec2 q=vPos.xy; float px=max(length(dFdx(q)),length(dFdy(q))),av=abs(vUv.y),sd=.37;
 if(length(q/vec2(21.,14.5))<1.) discard;                       // the hero stoma is real geometry
 vec3 green=mix(vec3(.17,.31,.13),vec3(.27,.42,.16),h11(sd*91.)*.6+.4*vUv.x)*1.22;
 float band=smoothstep(.17,.27,av)*(1.-smoothstep(.70,.80,av))*smoothstep(.02,.1,vUv.x)*(1.-smoothstep(.9,.97,vUv.x));
 float dc=1.-smoothstep(2.5,9.,px), ds=1.-smoothstep(9.,30.,px);
 // stomata in rows along the needle
 vec2 sp=vec2(88.,58.); float row=floor(q.y/sp.y+.5); float sh=row==0.?0.:h11(row+.5)*sp.x; vec2 id=vec2(floor((q.x+sh)/sp.x+.5),row);
 bool hero=id.x==0.&&row==0.; vec2 c=vec2(id.x*sp.x-sh,row*sp.y); if(!hero) c+=(h22(id+3.)-.5)*vec2(26.,8.);
 float on=step(.12,h21(id+9.))*step(.45,band); if(hero) on=1.;
 vec2 d=q-c; float el=length(d/vec2(21.,14.5)); float st=on*(1.-smoothstep(.95,1.1,el));
 // ordinary epidermal cells: long, brick-like, parallel to the needle
 float wob=.4*vn2(q*.02); float rw=floor(q.y/15.+wob); float len=mix(95.,170.,h11(rw*1.7+2.)); float cx=(q.x+h11(rw)*300.)/len; vec2 f=vec2(fract(cx)*len,fract(q.y/15.+wob)*15.);
 float edge=min(min(f.x,len-f.x),min(f.y,15.-f.y)); float dome=smoothstep(0.,5.5,edge);
 float ring=on*exp(-pow((el-1.22)/.2,2.));                     // subsidiary cells form a raised collar
 dome=mix(dome,1.,on*(1.-smoothstep(1.35,1.6,el)));
 float slit=1.-smoothstep(.75,1.1,length(d/vec2(12.5,4.3)));
 float w=wax(q*.55);
 float h=dome*3.2+ring*5.5-st*(12.-7.*exp(-pow((length(d/vec2(17.,10.5))-.86)/.34,2.)));
 vec3 waxc=vec3(.70,.79,.76); float cover=band*mix(.9,.6+.55*w,dc);
 col=mix(green*mix(1.,.55+.55*dome,dc),waxc,clamp(cover,0.,.92));
 col=mix(col,vec3(.70,.78,.74),ring*.55*ds); col*=mix(1.,.72+.28*dome,dc*.7); col*=mix(1.,.80+.40*vn2(q*1.7)*vn2(q*.6+3.)*1.6,band*(1.-smoothstep(.1,.6,px)));
 float gc=exp(-pow((length(d/vec2(17.,10.5))-.86)/.30,2.)); vec3 pit=mix(mix(vec3(.10,.17,.08),vec3(.36,.50,.24),gc),vec3(.03,.07,.03),slit); col=mix(col,pit,st*mix(.12,.92,1.-smoothstep(1.2,5.5,px))*(1.-smoothstep(.8,1.1,el)));
 col*=1.-.16*exp(-pow((av-.17)/.05,2.)); n=bump(n,h*dc); n=waxBump(n,q,.55,1.35*band*(1.-st)*(1.-smoothstep(.15,.7,px))); spec=.10+.1*dc*(1.-band);
 emis=green*.16*max(0.,dot(-n,L)); ` })));
  // hero stoma: raised collar, sloping wall, two sunken guard cells and an open pore between them
  const ell = (a, b, z, n = 48) => Array.from({ length: n }, (_, i) => V(Math.cos(i / n * 6.2832) * a, Math.sin(i / n * 6.2832) * b, z));
  const waxMat = mat(e, { head: BUMP + WAX, frag: `vec2 q=vPos.xy; float w=wax(q*.55+vPos.z*.4),f=wax(q*2.1+vPos.z); col=mix(vec3(.25,.37,.2),vec3(.72,.80,.77),clamp(.35+.75*w,0.,.95)*smoothstep(${(DEPTH - 13).toFixed(1)},${(DEPTH - 2).toFixed(1)},vPos.z)); n=waxBump(n,q+vPos.z*.7,.55,1.2); spec=.08;` });
  const collar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ell(23.5, 17, DEPTH - 1.6), true), 96, 4.6, 14, true);
  const funnel = new THREE.CylinderGeometry(1, .78, 15, 64, 8, true); funnel.rotateX(Math.PI / 2); funnel.scale(21.5, 15, 1); funnel.translate(0, 0, DEPTH - 8.5);
  const gm = mat(e, { head: BUMP, frag: `float k=fbm3(vPos*.35); col=mix(vec3(.30,.44,.20),vec3(.46,.58,.33),k); float gr=vn3(vPos*.95+4.); col=mix(col,vec3(.17,.38,.11),smoothstep(.60,.76,gr)*.6); n=bump(n,k*.8); spec=.3; emis=col*.12;` });
  add(g, new THREE.Mesh(collar, waxMat), new THREE.Mesh(funnel, waxMat));
  for (const s of [1, -1]) { const pts = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14), x = Math.cos(a) * 17.5, y = s * (Math.sin(a) * (PORE.b + 5.4) + .5); pts.push(V(x, y, DEPTH - 13 + Math.sin(a) * 1.2)); }
    add(g, new THREE.Mesh(tube(pts, t => 4.3 + 1.6 * Math.sin(Math.PI * t), 60, 18), gm)); }
  return g;
}
