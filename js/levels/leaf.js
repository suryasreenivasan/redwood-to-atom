// The underside of the hero needle. Unit: micrometre. The surface lies DEPTH above the target, which is inside the leaf.
import { THREE, V, env, mat, tube, add } from '../gfx.js';
import { SKIN } from '../scale.js';
import { NEEDLE, needlePoint, HERO_ANGLE } from './foliage.js';

export const DEPTH = SKIN * 1e6, PORE = { a: 13, b: 4.6 };          // pore half-length and half-width
// Wax: a bloom of tiny rods, each about a micrometre long, lying at every angle.
const WAX = /* glsl */`
float rods(vec2 q){ vec2 i=floor(q),f=fract(q); float h=0.; for(int k=0;k<9;k++){ vec2 g=vec2(k%3-1,k/3-1),o=h22(i+g); float a=o.x*37.; vec2 d=g+o-f,u=vec2(cos(a),sin(a)); float t=clamp(dot(d,u),-.55,.55); h=max(h,(.55+.45*o.y)*(1.-smoothstep(.02,.24,length(d-u*t)))); } return h; }`;
export function buildLeaf() {
  const g = new THREE.Group(), e = env({ uExp: 1.1, uSky: [.44, .54, .48], uGround: [.13, .18, .10], uSun: [1.55, 1.36, 1.0] }); g.userData.env = e; g.rotation.z = HERO_ANGLE * Math.PI / 180;
  const { L, W, u0, v0 } = NEEDLE, o = needlePoint(L, W, u0, v0), pos = [], uv = [], idx = [], nu = 90, nv = 60;
  const warp = (t, c) => { const d = t - c, m = d < 0 ? c : 1 - c; return c + Math.sign(d) * m * Math.pow(Math.abs(d) / m, 1.8); }; // finer mesh near the target
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = warp(i / nu, u0), v = warp(j / nv, (v0 + 1) / 2) * 2 - 1, p = needlePoint(L, W, u, v);
    pos.push((p[0] - o[0]) * 1e3, (p[1] - o[1]) * 1e3, (p[2] - o[2]) * 1e3 + DEPTH); uv.push(u, v); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  add(g, new THREE.Mesh(geo, mat(e, { head: WAX, frag: /* glsl */`
 vec2 q=vPos.xy; float px=max(length(dFdx(q)),length(dFdy(q))),av=abs(vUv.y);
 if(length(q/vec2(21.,14.5))<1.) discard;                       // the hero stoma is real geometry
 vec3 green=mix(vec3(.095,.215,.085),vec3(.185,.325,.115),.30+.35*vUv.x*vUv.x)*1.35+vec3(.02,.03,.02);
 float band=smoothstep(.17,.27,av)*(1.-smoothstep(.70,.80,av))*smoothstep(.02,.1,vUv.x)*(1.-smoothstep(.9,.97,vUv.x));
 float dc=1.-smoothstep(2.,7.,px), ds=1.-smoothstep(9.,30.,px);
 // stomata in rows along the needle
 vec2 sp=vec2(88.,58.); float row=floor(q.y/sp.y+.5); float ofs=row==0.?0.:h11(row+.5)*sp.x; vec2 id=vec2(floor((q.x+ofs)/sp.x+.5),row);
 bool hero=id.x==0.&&row==0.; vec2 c=vec2(id.x*sp.x-ofs,row*sp.y),rn=h22(id+3.); if(!hero) c+=(rn-.5)*vec2(26.,9.);
 float on=step(.12,h21(id+9.))*step(.45,band); if(hero) on=1.;
 vec2 d=q-c; if(!hero){ float tw=(rn.x-.5)*.35; d=vec2(d.x*cos(tw)-d.y*sin(tw),d.x*sin(tw)+d.y*cos(tw))/(.9+.2*rn.y); } float el=length(d/vec2(21.,14.5)); float st=on*(1.-smoothstep(.97,1.05,el));
 // ordinary skin cells: long, with slanting ends, bending round the pores
 float qy=q.y+5.*(vn2(vec2(q.x*.006,q.y*.05))-.5)+on*sign(d.y)*6.*exp(-pow(max(el-1.,0.)/.33,2.)); float rw=floor(qy/15.),fy=fract(qy/15.)*15.; float len=mix(80.,165.,h11(rw*1.7+2.)),cx=(q.x+h11(rw)*300.+(fy-7.5)*(h11(rw*3.3)-.5)*3.6)/len; float fx=fract(cx)*len,tone_=h21(vec2(floor(cx),rw));
 float edge=min(min(fx,len-fx),min(fy,15.-fy)); float dome=sqrt(smoothstep(0.,6.5,edge));
 float ring=on*exp(-pow((el-1.20)/.17,2.));                     // the cells around a pore form a raised collar
 dome=mix(dome,1.,on*(1.-smoothstep(1.15,1.5,el)));
 float mott=vn2(q*.045)*.6+vn2(q*.11+9.)*.4,lump=vn2(q*.33)*.6+vn2(q*.8+4.)*.4;
 float ge=length(d/vec2(17.5,10.2)),slit=1.-smoothstep(.80,1.05,length(d/vec2(12.8,4.6))),guard=exp(-pow((ge-.80)/.30,2.))*(1.-slit);
 float fine=1.-smoothstep(.10,.34,px),rod_=fine>0.?mix(.5,rods(q*.85)*.65+rods(q*1.7+7.)*.35,fine):.5;
 float wx=band*(1.-st)*clamp(.45+1.1*(lump-.35)+.35*dome*dc,0.,1.);
 vec3 skin_=green*(.82+.30*mott)*mix(1.,(.84+.32*tone_)*(.62+.45*dome),dc);
 col=mix(skin_,mix(vec3(.47,.60,.53),vec3(.60,.69,.65),dc),wx*mix(.80,.92*(.62+.60*rod_),dc));
 // the other pores: a waxy wall down to two guard cells and a dark slit
 vec3 wall=mix(vec3(.30,.43,.28),vec3(.52,.62,.56),lump); vec3 gd=mix(vec3(.16,.30,.10),vec3(.30,.45,.17),guard)*(.85+.3*vn2(d*.35+rn*9.)); vec3 pit=mix(mix(wall,gd,1.-smoothstep(.96,1.06,ge)),vec3(.022,.045,.018),slit);
 vec2 ld=normalize(toLocal(uL).xy); float shade_=smoothstep(-.35,.75,dot(d/vec2(21.,14.5),ld))*st; float near_=1.-smoothstep(1.5,6.,px);
 col=mix(col,pit,st*mix(.35,1.,near_)); ao*=mix(1.,.62+.38*dome,dc*(1.-st))*mix(1.,mix(.95,.32,shade_)*(.5+.5*smoothstep(.3,1.,el)+.35*guard),st*near_); lit_=1.-.8*shade_*near_;
 col*=1.-.16*exp(-pow((av-.17)/.05,2.));
 n=bump(n,(dome*2.6+ring*3.+lump*1.2*band-st*(10.-6.*guard+3.*slit))*dc+rod_*.62*wx*fine); rough=mix(.55,.9,wx); spec=mix(.6,.35,wx)*(1.-slit*st); trans=.35; tint=vec3(1.08,1.02,.55); ` })));
  // hero stoma: raised collar, sloping wall, two sunken guard cells and an open pore between them
  const ell = (a, b, z, n = 48) => Array.from({ length: n }, (_, i) => V(Math.cos(i / n * 6.2832) * a, Math.sin(i / n * 6.2832) * b, z));
  const waxMat = mat(e, { head: WAX, frag: `float px=length(fwidth(vPos)),fine=1.-smoothstep(.10,.34,px),deep=smoothstep(${(DEPTH - 15).toFixed(1)},${(DEPTH - 1).toFixed(1)},vPos.z); vec2 q=vPos.xy; float a=atan(q.y/14.5,q.x/21.); vec2 w=mix(vec2(a*17.,vPos.z),q,smoothstep(.55,.9,abs(normalize(vN*mat3(modelViewMatrix)).z)));
    float lump=vn3(vPos*.33)*.6+vn3(vPos*.8+4.)*.4,rod_=fine>0.?mix(.5,rods(w*.85)*.65+rods(w*1.7+7.)*.35,fine):.5,wx=clamp(.5+1.1*(lump-.35),0.,1.)*mix(.45,1.,deep); col=mix(vec3(.24,.37,.16),vec3(.60,.69,.65),wx*(.62+.60*rod_)*.92); n=bump(n,lump*1.2+rod_*.62*wx*fine); rough=mix(.5,.9,wx); spec=mix(1.,.4,wx); ao*=mix(.30,1.,deep); trans=.3; tint=vec3(1.1,1.15,.6);` });
  const collar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ell(23.8, 17.2, DEPTH - 2.4), true), 128, 4.6, 16, true);
  const funnel = new THREE.CylinderGeometry(1, .80, 15, 96, 10, true); funnel.rotateX(Math.PI / 2); funnel.scale(21.5, 15, 1); funnel.translate(0, 0, DEPTH - 8.5);
  // guard cells: clear, turgid sausages with a few chloroplasts inside and a thickened lip along the pore
  const gm = mat(e, { frag: `float px=length(fwidth(vPos)); float s=vn3(vPos*.24+2.),gr=smoothstep(.52,.70,vn3(vPos*.40+11.)); float lip=length(vPos.xy/vec2(13.6,${(PORE.b + 1.0).toFixed(1)})); float f=1.-max(dot(n,v),0.);
    col=mix(vec3(.17,.33,.10),vec3(.27,.43,.16),s); col=mix(col,vec3(.075,.21,.035),gr*.72*(1.-.6*f)); col=mix(col,vec3(.44,.56,.34),.75*exp(-pow((lip-1.06)/.10,2.))); col=mix(col,vec3(.36,.52,.24),f*f*.6); n=bump(n,vn3(vPos*1.6)*.10+s*.5); rough=.34; spec=1.5; trans=.7; tint=vec3(1.1,1.2,.5); ao*=mix(.45,1.,smoothstep(1.55,1.05,lip));` });
  add(g, new THREE.Mesh(collar, waxMat), new THREE.Mesh(funnel, waxMat));
  for (const s of [1, -1]) { const pts = []; for (let i = 0; i <= 18; i++) { const a = -.10 + (Math.PI + .20) * (i / 18), x = Math.cos(a) * 17.2, y = s * (Math.sin(a) * (PORE.b + 5.2) + .9); pts.push(V(x, y, DEPTH - 13 + Math.max(0, Math.sin(a)) * 1.4)); }
    add(g, new THREE.Mesh(tube(pts, t => 5.9 * Math.pow(Math.sin(Math.PI * (.10 + .80 * t)), .34) * (1 - Math.pow(Math.abs(2 * t - 1), 14)) + .02, 90, 24), gm)); }
  return g;
}
