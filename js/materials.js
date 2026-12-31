// Surface materials. The hull is shaded procedurally in metres, so welds and tiles stay sharp at any zoom:
// every line is widened to the pixel footprint and dimmed to match, which keeps it free of shimmer.
import * as THREE from 'three';
import { NOISE } from './earth.js';
export const R = 4.5, BOOSTER_H = 72.3, SHIP_H = 52.1, NOSE0 = 36.6;
export const noseR = y => { if (y <= NOSE0) return R; const s = (y - NOSE0) / (SHIP_H - NOSE0); return R * Math.pow(Math.max(0, 1 - Math.pow(s, 2.05)), .72); };
// hull profile with arc length s; tiles are laid out along s so that they keep their size on the nose
export const PROFILE = (() => { const p = []; for (let y = 0; y < NOSE0 - .01; y += NOSE0 / 12) p.push([R, y, y]); let s = NOSE0, l = [R, NOSE0]; for (let k = 0; k <= 64; k++) { const y = NOSE0 + (SHIP_H - NOSE0) * (1 - (1 - k / 64) ** 1.5), r = Math.max(.004, noseR(y)); s += Math.hypot(r - l[0], y - l[1]); l = [r, y]; p.push([r, y, s]); } return p; })();
const SE = PROFILE.at(-1)[2], radii = Array.from({ length: 33 }, (_, i) => { const s = NOSE0 + (SE - NOSE0) * i / 32, k = Math.max(1, PROFILE.findIndex(p => p[2] >= s - 1e-6)), a = PROFILE[k - 1], b = PROFILE[k]; return a[0] + (b[0] - a[0]) * Math.min(1, (s - a[2]) / Math.max(1e-6, b[2] - a[2])); });
// weather and wear, driven by mission time in main.js
export const WX = { frostB: { value: 0 }, frostS: { value: 0 }, soot: { value: 0 }, burn: { value: 0 } };

const PARS = `
varying vec3 vLp,vLn,vTu,vTr;varying float vS;uniform float uFrost,uWear;uniform float uR[33];
${NOISE}
float ln1(float d,float w,float f){float a=max(w,f);return (1.-smoothstep(a*.55,a*1.3,abs(d)))*min(1.,w/f);}
float radAt(float s){float u=clamp((s-${NOSE0.toFixed(4)})/${((SE - NOSE0) / 32).toFixed(6)},0.,31.999);int i=int(u);return mix(uR[i],uR[i+1],fract(u));}
// half-angle covered by tiles: wider beside the flap roots, closed at the tip
float wrapAt(float s){return 1.66+.12*smoothstep(.5,2.5,s)*(1.-smoothstep(16.5,19.,s))+.46*smoothstep(35.5,39.5,s)*(1.-smoothstep(47.,51.,s))+1.6*smoothstep(${(SE - 1.6).toFixed(3)},${(SE - .5).toFixed(3)},s);}
`;
const HULL = `
vec3 q=vLp;float ft=clamp(length(fwidth(q)),1e-4,4.),ang=atan(q.x,q.z),sA=vS;vec2 dn=vec2(0.);float glow=0.;
{
 float ringH=1.83,yy=sA/ringH,ri=floor(yy),fy=(yy-ri)*ringH,dw=min(fy,ringH-fy),hr=h13(vec3(ri,KEY,2.3)),dv=(ang-(hr-.5)*6.)*4.5,ax=ang*4.5;
 #ifdef FLAP
  ringH=1.5;yy=q.y/ringH;ri=floor(yy);fy=(yy-ri)*ringH;dw=min(fy,ringH-fy);float cx=floor(q.x/1.3);dv=(.5-abs(fract(q.x/1.3)-.5))*1.3;hr=h13(vec3(ri,cx,KEY));ax=q.x;
 #endif
 #ifdef SHIP
  if(sA>36.6){float gw=.44879895,gi=floor(ang/gw),lv=sA<41.2?0.:sA<45.6?1.:2.;float off=lv*.5*gw;gi=floor((ang+off)/gw);dv=(.5-abs(fract((ang+off)/gw)-.5))*gw*radAt(sA);dw=min(abs(sA-36.6),min(abs(sA-41.2),abs(sA-45.6)));fy=sA<38.9?dw:9.;hr=h13(vec3(gi,lv,4.7));}
 #endif
 // ---- stainless steel: coil rings with one vertical weld each, heat tint beside the welds, puckered sheet
 float n1=vn(vec3(q.x*.55,q.y*.30,q.z*.55)+KEY),n2=vn(vec3(q.x*1.9,q.y*.32,q.z*1.9)+2.),near=1.-smoothstep(.008,.05,ft);
 
 #ifdef FLAP
 hr=.35+.3*hr;
 #endif
 vec3 sc=vec3(.60,.595,.585)*(.86+.15*hr)*(.88+.22*n2);float ro=.33+.10*hr+.20*(n1-.35),me=.97;
 if(near>0.){float br=vn(vec3(q.x*1.3,sA*44.,q.z*1.3));ro+=.12*(br-.5)*near;sc*=1.+.07*(br-.5)*near;}
 float stn=smoothstep(.60,.86,vn(q*vec3(1.3,.8,1.3)+11.));sc*=1.-.13*stn;ro+=.14*stn;
 float ht=clamp(exp(-dw*dw*300.)+exp(-dv*dv*300.),0.,1.)*min(1.,.08/ft);sc*=mix(vec3(1.),vec3(.74,.62,.50),ht*.55);
 float bead=max(ln1(dw,.010,ft),ln1(dv,.010,ft));sc*=1.-.5*bead;ro+=.25*bead;
 dn+=(vec2(vn(q*vec3(1.1,.8,1.1)+3.),vn(q*vec3(1.1,.8,1.1)+17.))-.5)*.085*(1.-smoothstep(.5,2.,ft));
 dn+=(vec2(vn(q*3.3+5.),vn(q*3.3+29.))-.5)*.045*(1.-smoothstep(.14,.5,ft));
 dn.y+=(fy<ringH*.5?-1.:1.)*.06*exp(-dw*8.)*(1.-smoothstep(.1,.35,ft));
 // spot-welded stringers behind the unpressurised sections
 float sr=STRINGERS*(1.-smoothstep(.03,.13,ft));if(sr>0.){float u=fract(ax/.305)-.5;dn.x+=sr*.035*sin(u*6.2831853);sc*=1.-.30*sr*ln1(u*.305,.009,ft)*(.45+.55*step(.45,fract(sA/.055)));}
 // cryogenic frost
 float fr=uFrost*(TANKS);if(fr>0.){float fn=.5*vn(q*vec3(.9,.35,.9)+7.)+.32*vn(q*vec3(3.,1.,3.))+.18*vn(q*vec3(9.,5.,9.));fr=smoothstep(1.-fr*1.3,1.42-fr*1.3,fn);
  float fs=vn(vec3(q.x*2.6,q.y*.16,q.z*2.6)+31.);sc=mix(sc,vec3(.60,.63,.665)*(.52+.38*fn+.36*fs)*(1.-.22*bead)*(1.-.10*ht),fr*.92);ro=mix(ro,.93,fr);me=mix(me,.02,fr);dn*=1.-.4*fr;}
 #ifdef BOOST
  float so=uWear*(.18+.82*(1.-smoothstep(3.,36.,sA)))*smoothstep(.22,.72,n2*.55+.45*vn(q*vec3(5.,.5,5.)));sc=mix(sc,vec3(.06,.055,.05),so*.8);ro=mix(ro,.78,so);me=mix(me,.3,so);
 #endif
 #ifdef SHIP
  float hT=uWear*clamp((1.-smoothstep(0.,.8,abs(ang)-wrapAt(sA)))*.75+(n1-.45)*.8+.3*smoothstep(30.,46.,sA),0.,1.);
  vec3 tm=mix(vec3(1.),vec3(1.,.80,.54),smoothstep(0.,.35,hT));tm=mix(tm,vec3(.74,.52,.54),smoothstep(.35,.65,hT));tm=mix(tm,vec3(.50,.56,.74),smoothstep(.65,1.,hT));sc*=mix(vec3(1.),tm,.5);ro+=.14*hT;
 #endif
 float tk=0.;
 #ifdef TILES
  // ---- hexagonal tiles: nearest centre over three rows; on the nose the rows close up into odd shapes, as the real ones do
  const float TP=.30,TW=.2598;vec2 v1=vec2(9.),v2=vec2(8.),id=vec2(0.);float d1=99.,d2=99.,j0=floor(sA/TW);
  for(int k=-1;k<=1;k++){float j=j0+float(k),s0=(j+.5)*TW,of=.5*mod(j,2.);
   #ifdef FLAP
    float x=q.x/TP-of;
   #else
    float x=ang*radAt(s0)/TP-of;
   #endif
   float i=floor(x+.5);for(int m=0;m<2;m++){float ii=m==0?i:(x>i?i+1.:i-1.);vec2 v=vec2((x-ii)*TP,sA-s0);float d=dot(v,v);if(d<d1){d2=d1;v2=v1;d1=d;v1=v;id=vec2(ii+of,j);}else if(d<d2){d2=d;v2=v;}}}
  vec2 en=normalize(v1-v2+1e-6);float bd=max(0.,-dot(.5*(v1+v2),en));
  #ifdef FLAP
   tk=smoothstep(-.42,-.30,vLn.z);float wind=smoothstep(-.3,.5,vLn.z);
  #else
   float sm=(id.y+.5)*TW;tk=step(abs(id.x*TP/max(radAt(sm),.05)),wrapAt(sm));float wind=smoothstep(-.25,.65,cos(ang));
  #endif
  if(tk>0.){
   float ff=1.-smoothstep(.06,.24,ft),hx=h13(vec3(id,1.7)),hy=h13(vec3(id,5.1)),hz=h13(vec3(id,9.3)),lo=vn(q*vec3(.42,.27,.42)+KEY),str=vn(vec3(q.x*2.3,sA*.22,q.z*2.3)+6.);
   vec3 tc=vec3(.036,.036,.038)*(.62+.55*lo+.75*(hx-.5)*ff);tc=mix(tc,vec3(.10,.098,.094),step(.985,hy)*ff*.8);
   float gap=ln1(bd,.0065,ft);tc*=1.-.88*gap;float tr=.46+.24*hz*ff+.18*lo+.3*gap;
   vec2 td=(vec2(hy,hz)-.5)*.055*ff+en*.42*(1.-smoothstep(0.,.022,bd))*(1.-smoothstep(.010,.035,ft));
   if(near>0.){float mt=vn(q*31.);tc*=1.+.22*(mt-.5)*near;tr+=.10*(mt-.5)*near;}
   float ash=uWear*wind*smoothstep(.34,.80,str*.62+lo*.42),rst=uWear*wind*smoothstep(.55,.85,vn(vec3(q.x*1.2,sA*.35,q.z*1.2)+21.));
   tc=mix(tc,vec3(.21,.20,.185),ash*(.16+.22*hx*ff));tc=mix(tc,vec3(.15,.085,.05),rst*.13);tr=mix(tr,.92,ash);
   sc=mix(sc,tc,tk);ro=mix(ro,tr,tk);me*=1.-tk;dn=mix(dn,td,tk);glow=tk*wind*(.45+.75*str+.5*(hx-.5)*ff)*(1.-.5*gap);
  }
 #endif
 diffuseColor.rgb=sc;roughnessFactor=clamp(ro,.12,1.);metalnessFactor=me;
}
`;
function inject(m, key, pars, main, uniforms, defs = {}) {
  m.defines = { ...m.defines, ...defs };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vLp,vLn,vTu,vTr;varying float vS;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vLp=position;vLn=normal;vTu=normalMatrix*vec3(0.,1.,0.);
 #ifdef FLAP
  vTr=normalMatrix*vec3(1.,0.,0.);vS=position.y;
 #else
  vTr=normalMatrix*(vec3(position.z,0.,-position.x)/max(length(position.xz),.001));
  #ifdef SHIP
   vS=uv.y;
  #else
   vS=position.y;
  #endif
 #endif`);
    s.fragmentShader = pars + s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + main).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+vTr*dn.x*faceDirection+vTu*dn.y*faceDirection);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.55;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=glow;');
  }; m.customProgramCacheKey = () => key; return m;
}
const std = o => new THREE.MeshStandardMaterial(o);
const hull = (key, frost, wear, defs) => inject(std({ color: 0xffffff, metalness: 1, roughness: .4, ...(defs.TILES ? { emissive: 0xff4a18, emissiveIntensity: 0 } : {}) }), key, PARS, HULL, { uFrost: frost, uWear: wear, uR: { value: radii } }, defs);
// painted, cast and bare parts: uneven tone, optional rust, plate seams and nozzle cooling channels
const GRIME = `
vec3 q=vLp;float ft=clamp(length(fwidth(q)),1e-4,4.);vec2 dn=vec2(0.);float glow=1.;
{float a=vn(q*.35+KEY),b=vn(q*vec3(2.1,.6,2.1)+KEY),c=vn(q*7.);diffuseColor.rgb*=max(.1,1.+AMP*((a-.5)*.9+(b-.5)*.8+(c-.5)*.5*(1.-smoothstep(.05,.2,ft))));roughnessFactor=clamp(roughnessFactor+.25*(b-.5),.1,1.);
 #ifdef RUST
  float ru=smoothstep(.58,.86,vn(q*vec3(1.1,.22,1.1)+4.))*RUST;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.105,.06),ru);metalnessFactor*=1.-ru;
 #endif
 #ifdef PLATES
  vec3 an=abs(vLn);vec2 u=(an.y>.6?q.xz:an.x>.6?q.zy:q.xy)/PLATES;vec2 g=(.5-abs(fract(u)-.5))*PLATES;float l=max(ln1(g.x,.014,ft),ln1(g.y,.014,ft));diffuseColor.rgb*=(1.-.45*l)*(.90+.2*h13(vec3(floor(u),KEY)));
 #endif
 #ifdef CHANNELS
  float an=atan(q.x,q.z),r=length(q.xz),cw=6.2831853/CHANNELS*r;dn.x+=.10*sin(an*CHANNELS)*(1.-smoothstep(cw*.2,cw*.7,ft));float hot=1.-smoothstep(.0,1.,q.y);diffuseColor.rgb*=mix(vec3(1.),vec3(.80,.62,.48),hot*(.35+.5*b));
 #endif
}
`;
const grime = (key, o, defs) => inject(std(o), 'g' + key, PARS, GRIME, { uFrost: { value: 0 }, uWear: { value: 0 }, uR: { value: radii } }, { KEY: key + '.', AMP: '.5', ...defs });
export const MAT = {};
export function initMaterials() {
  MAT.steelB = hull('booster', WX.frostB, WX.soot, { BOOST: 1, KEY: '3.', STRINGERS: '(1.-smoothstep(4.,4.6,sA)+smoothstep(65.,65.6,sA))', TANKS: '(.98*smoothstep(4.,5.5,sA)*(1.-smoothstep(38.5,40.,sA))+.8*smoothstep(41.,42.4,sA)*(1.-smoothstep(63.,65.,sA)))' });
  MAT.tile = hull('ship', WX.frostS, WX.burn, { SHIP: 1, TILES: 1, KEY: '8.', STRINGERS: '(1.-smoothstep(3.4,3.9,sA)+smoothstep(29.5,30.,sA)*(1.-smoothstep(36.3,36.6,sA)))', TANKS: '(.98*smoothstep(3.5,5.,sA)*(1.-smoothstep(18.,19.4,sA))+.78*smoothstep(20.,21.2,sA)*(1.-smoothstep(27.8,29.4,sA)))' });
  MAT.tileFlap = hull('flap', { value: 0 }, WX.burn, { FLAP: 1, TILES: 1, KEY: '5.', STRINGERS: '0.', TANKS: '0.' });
  MAT.plain = grime(1, { color: 0xa3a5a7, metalness: .9, roughness: .38 }, { AMP: '.35' });
  MAT.dark = grime(2, { color: 0x24262a, metalness: .55, roughness: .58 }, { AMP: '.8', PLATES: '1.8' });
  MAT.fin = grime(3, { color: 0x67625c, metalness: .85, roughness: .5, side: THREE.DoubleSide }, { AMP: '.6' });
  MAT.bell = grime(4, { color: 0x9b958d, metalness: .95, roughness: .33, side: THREE.DoubleSide }, { AMP: '.3', CHANNELS: '96.' });
  MAT.power = grime(5, { color: 0x6b6a69, metalness: .85, roughness: .45 }, { AMP: '.9' });
  MAT.tower = grime(6, { color: 0x44484d, metalness: .4, roughness: .66 }, { AMP: '.7', RUST: '.35' });
  MAT.arm = grime(7, { color: 0x5b5f64, metalness: .45, roughness: .58 }, { AMP: '.7', RUST: '.4', PLATES: '2.4' });
  MAT.concrete = grime(8, { color: 0xa9a49b, metalness: 0, roughness: .95 }, { AMP: '.45', PLATES: '3.' });
  MAT.tank = grime(9, { color: 0xdcdddc, metalness: .05, roughness: .5 }, { AMP: '.25', RUST: '.12' });
  MAT.sat = grime(10, { color: 0xcfd2d6, metalness: .7, roughness: .35, side: THREE.DoubleSide }, { AMP: '.3' });
  MAT.slot = new THREE.MeshBasicMaterial({ color: 0x030304 });
}
