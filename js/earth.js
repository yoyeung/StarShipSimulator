// Sky + Earth in one full-screen pass. The planet is an exact ray-traced sphere, so the
// horizon stays right from the launch pad all the way to 40,000 km. Shader units are km.
import * as THREE from 'three';
import { RE, SITE, FRAME } from './trajectory.js';

export const NOISE = `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

const FRAG = `
precision highp float;
varying vec2 vUv2; varying vec3 vRay;
uniform vec3 camC, camS, sun, sE, sN, sU, fwd; uniform float camH, fc, steps, detail, fine;
uniform sampler2D tDay, tNight, tMaps, tRegion, tLocal, tMid, tPad;
float edge(vec2 u,float a){vec2 q=abs(u-.5);return 1.-smoothstep(a,.496,max(q.x,q.y));}
const float R=6378.137, RA=6478.137, PI=3.14159265;
const vec3 BR=vec3(5.8e-3,13.5e-3,33.1e-3); const float BM=3.2e-3;
${NOISE}
float chap(float X,float h,float c){float s=sqrt(X+h);
 if(c>=0.)return s/(s*c+1.)*exp(-h);
 float x0=sqrt(max(0.,1.-c*c))*(X+h),c0=sqrt(x0);return 2.*c0*exp(min(X-x0,40.))-s/(1.-s*c)*exp(-h);}
vec3 sunT(float h,float c){h=max(h,0.);float r=chap(R/8.,h/8.,c)*8.,m=chap(R/1.2,h/1.2,c)*1.2;return exp(-(BR*r+BM*1.1*m));}
float hAt(float c,float b,float t,vec3 p){return (c+2.*b*t+t*t)/(length(p)+R);}
// single scattering along the ray; returns inscatter, T = transmittance
vec3 scatter(vec3 rd,float b,float c,float t0,float t1,bool inside,out vec3 T){
 vec3 sumR=vec3(0.),sumM=vec3(0.),sumA=vec3(0.);vec2 od=vec2(0.);float mu=dot(rd,sun),pr=.0597*(1.+mu*mu),g=.78,pm=.1193*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 int N=int(steps);float prev=t0;
 for(int i=0;i<20;i++){if(i>=N)break;float s=float(i+1)/float(N);s=inside?s*s:s;float te=mix(t0,t1,s),ds=te-prev,tm=.5*(te+prev);prev=te;
  vec3 p=camC+rd*tm;float h=max(0.,hAt(c,b,tm,p));vec2 d=exp(-h/vec2(8.,1.2))*ds;vec2 o=od+d*.5;od+=d;
  float ce=dot(normalize(p),sun);vec3 vt=exp(-(BR*o.x+BM*1.1*o.y)),a=sunT(h,ce)*vt;sumR+=a*d.x;sumM+=a*d.y;sumA+=vt*(BR*d.x+BM*d.y)*smoothstep(-.12,.35,ce);}
 T=exp(-(BR*od.x+BM*1.1*od.y));return 7.5*(sumR*BR*pr+sumM*BM*pm)+sumA*vec3(.13,.19,.31);}
vec4 globe(sampler2D m,vec2 uv,vec2 dx,vec2 dy){return textureGrad(m,uv,dx,dy);}
void main(){
 vec3 rd=normalize(vRay);float b=dot(rd,camC),c=camH*(2.*R+camH);float disc=b*b-c;
 if(camH>400.){vec3 q=camC-b*rd;disc=R*R-dot(q,q);}
 bool hit=disc>0.&&b<0.;float t=hit?c/(-b+sqrt(max(disc,0.))):0.;
 vec3 q=camC-b*rd;float d2=RA*RA-dot(q,q);bool inside=camH<100.;
 float a0=inside?0.:-b-sqrt(max(d2,0.)),a1=-b+sqrt(max(d2,0.));bool air=d2>0.&&a1>0.;
 vec3 col=vec3(0.),T=vec3(1.),ins=vec3(0.);
 // coordinates are computed for every pixel so that derivatives stay valid
 vec3 p=camC+rd*(hit?t:max(-b,1.)),n=normalize(p),ps=camS+rd*(hit?t:max(-b,1.));
 vec2 uv=vec2(atan(n.y,n.x)/(2.*PI)+.5,asin(clamp(n.z,-1.,1.))/PI+.5);
 vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
 vec2 en=vec2(dot(ps,sE),dot(ps,sN));float dist=length(ps);
 vec2 ur=en/210.+.5,ul=en/20.48+.5;vec2 rx=dFdx(ur),ry=dFdy(ur),lx=dFdx(ul),ly=dFdy(ul);float foot=max(length(lx),length(ly))*20480.;
 if(hit){
  vec4 maps=globe(tMaps,uv,dx,dy);vec3 alb=pow(globe(tDay,uv,dx,dy).rgb,vec3(2.2))*1.55;
  float water=1.-smoothstep(.12,.45,maps.g);float cs=dot(n,sun);
  float farD=smoothstep(3.,60.,t);
  if(detail>.5)alb*=mix(1.,.82+.36*fbm(n*900.),.6*fine*(1.-smoothstep(1500.,6000.,t)));
  if(dist<170.){
   vec4 rg=textureGrad(tRegion,ur,rx,ry);float ra=rg.a*step(max(abs(ur.x-.5),abs(ur.y-.5)),.499);
   vec3 rc=pow(rg.rgb,vec3(2.0))*1.7;float w2=smoothstep(-.02,.05,rg.b-rg.r)*step(rg.r,.35);alb=mix(alb,rc,ra);water=mix(water,w2,ra);
   float la=edge(ul,.40);
   if(la>0.){vec3 lc=textureGrad(tLocal,ul,lx,ly).rgb;float w3=smoothstep(.0,.07,lc.b-lc.r)*step(lc.r,.4);
    // aerial photographs over the satellite image: 3.4 m per pixel, then 0.5 m per pixel around the pads
    vec2 um=en/7.+.5,uf=en/2.048+.5;float lm=edge(um,.40),lf=edge(uf,.42);
    if(lm>0.){vec4 mc=textureGrad(tMid,um,lx*(20.48/7.),ly*(20.48/7.));lc=mix(lc,mc.rgb,lm);w3=mix(w3,clamp((1.-mc.a)*2.,0.,1.),lm);}
    if(lf>0.)lc=mix(lc,textureGrad(tPad,uf,lx*10.,ly*10.).rgb,lf);
    vec3 l2=pow(lc,vec3(2.0))*1.6;
    // grain below the photo resolution: tufts on the dark scrub, fine sand elsewhere; each octave stops before it aliases
    float nr=1.-smoothstep(1.2,7.,t);if(nr>0.){vec3 k=vec3(en*1000.,0.);float far=1.-lf,veg=1.-smoothstep(.10,.42,dot(lc,vec3(.33)));
     float f=(vn(k*.11)-.5)*.45*far*(1.-smoothstep(2.5,6.,foot))+(vn(k*.47)-.5)*(.18+.3*far+.25*veg)*(1.-smoothstep(.6,1.4,foot))+(vn(k*1.7)-.5)*(.20+.45*veg)*(1.-smoothstep(.17,.4,foot))+(vn(k*6.3)-.5)*(.22+.4*veg)*(1.-smoothstep(.045,.11,foot))+(vn(k*23.)-.5)*.2*(1.-smoothstep(.012,.03,foot));
     l2*=mix(1.,mix(max(.25,1.+f),1.,w3),nr);}
    alb=mix(alb,l2,la);water=mix(water,w3,la);}
  }
  vec3 st=sunT(0.,cs);float dl=max(cs,0.);
  vec3 sky=vec3(.10,.15,.24)*smoothstep(-.12,.35,cs);
  col=alb*(st*dl*1.05+sky);
  // sun glint
  vec3 hv=normalize(sun-rd),wn=n;if(t<40.&&detail>.5){vec3 k=vec3(en*1000.,0.)*.09;wn=normalize(n+(vec3(vn(k),vn(k+9.),vn(k+21.))-.5)*.10*(1.-smoothstep(3.,9.,foot)));}
  float nh=max(dot(wn,hv),0.),fr=.02+.98*pow(clamp(1.-dot(hv,-rd),0.,1.),5.);
  col+=water*st*step(0.,cs)*fr*(pow(nh,180.)*16.+pow(nh,28.)*1.1);
  col+=water*vec3(.16,.26,.42)*pow(clamp(1.-dot(n,-rd),0.,1.),4.)*.5*smoothstep(-.05,.3,cs);
  // city lights
  vec3 nl=pow(globe(tNight,uv,dx,dy).rgb,vec3(2.2));col+=nl*vec3(1.,.72,.42)*1.4*(1.-smoothstep(-.16,.02,cs));
  // cloud deck at 7 km, visible from above
  if(camH>7.5){float cc=(camH-7.)*(2.*(R+7.)+camH-7.),dd=b*b-cc;if(camH>400.)dd=(R+7.)*(R+7.)-dot(q,q);
   float tc=cc/(-b+sqrt(max(dd,0.)));vec3 nc=normalize(camC+rd*tc);vec2 uc=vec2(atan(nc.y,nc.x)/(2.*PI)+.5,asin(clamp(nc.z,-1.,1.))/PI+.5);
   float cl=textureGrad(tMaps,uc,dx,dy).b,sh=textureGrad(tMaps,uc-vec2(dot(sun,vec3(-n.y,n.x,0.)),sun.z)*.0009,dx,dy).b;
   if(detail>.5){float f=mix(.47,fbm(nc*420.),.35+.65*fine)*.62+mix(.47,fbm(nc*2600.),fine*(1.-smoothstep(500.,1600.,tc)))*.38;cl=cl*(.55+.95*f)+ (f-.5)*.26*smoothstep(.04,.3,cl);}
   cl=smoothstep(.10,.72,cl)*smoothstep(120.,420.,dist);sh=smoothstep(.1,.72,sh)*smoothstep(120.,420.,dist);
   col*=1.-.45*sh*(1.-cl);float cs2=dot(nc,sun);vec3 cloud=vec3(.95)*(sunT(7.,cs2)*max(cs2*.85+.12,0.)*smoothstep(-.1,.1,cs2)*1.1+vec3(.09,.12,.18)*smoothstep(-.12,.3,cs2));
   cloud*=.72+.5*cl;col=mix(col,cloud,cl*.94);}
 }
 if(air){float e=hit?t:a1;ins=scatter(rd,b,c,max(a0,0.),e,inside,T);col*=T;}
 float mu=dot(rd,sun);
 if(!hit){float disk=smoothstep(.99996,.999985,mu);col+=T*(disk*90.+pow(max(mu,0.),900.)*.9+pow(max(mu,0.),60.)*.05*(1.-exp(-camH/60.)));}
 col+=ins;
 gl_FragColor=vec4(col,1.);
 gl_FragDepth=hit?log2(1.+max(t*1000.*dot(rd,fwd),0.))*fc*.5:1.;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function buildEarth(tex, quality) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const u = { camC: { value: new THREE.Vector3() }, camS: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3() }, fwd: { value: new THREE.Vector3() }, sE: { value: FRAME.e }, sN: { value: FRAME.n }, sU: { value: FRAME.u }, camH: { value: 1 }, fc: { value: 1 }, steps: { value: quality ? 12 : 8 }, detail: { value: quality }, fine: { value: 1 }, invP: { value: new THREE.Matrix4() }, camR: { value: new THREE.Matrix3() }, tDay: { value: tex.day }, tNight: { value: tex.night }, tMaps: { value: tex.maps }, tRegion: { value: tex.region }, tLocal: { value: tex.local }, tMid: { value: tex.mid }, tPad: { value: tex.pad } };
  const m = new THREE.ShaderMaterial({ uniforms: u, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, vertexShader: `uniform mat4 invP;uniform mat3 camR;varying vec3 vRay;varying vec2 vUv2;void main(){vec4 v=invP*vec4(position.xy,-1.,1.);vRay=camR*(v.xyz/v.w);vUv2=position.xy;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(tri, m); mesh.frustumCulled = false; mesh.renderOrder = -100;
  const rel = new THREE.Vector3();
  mesh.update = (camera, C, sun) => { // C = camera position, ECEF metres (double precision)
    u.camC.value.copy(C).multiplyScalar(1e-3); u.camS.value.copy(rel.copy(C).sub(SITE)).multiplyScalar(1e-3); u.camH.value = (C.length() - RE) / 1e3; u.sun.value.copy(sun);
    u.invP.value.copy(camera.projectionMatrixInverse); u.camR.value.setFromMatrix4(camera.matrixWorld); camera.getWorldDirection(u.fwd.value); u.fc.value = 2 / (Math.log(camera.far + 1) / Math.LN2);
  };
  return mesh;
}
export function buildStars() {
  let s = 11; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, N = 5200, p = new Float32Array(N * 3), c = new Float32Array(N * 3), z = new Float32Array(N), pole = new THREE.Vector3(-.868, -.198, .456); // galactic pole
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(); if (i % 5 < 3) { const d = v.dot(pole); v.addScaledVector(pole, -d * (.72 + .25 * r())).normalize(); }
    p.set([v.x, v.y, v.z], i * 3); const m = Math.pow(r(), 7), t = r(); z[i] = 1.2 + m * 2.6; const k = .10 + m * 1.5 + r() * .12; c.set([k * (.8 + .35 * t), k * .93, k * (1.2 - .35 * t)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('sz', new THREE.BufferAttribute(z, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, uniforms: { o: { value: 1 }, pr: { value: 1 } }, vertexShader: `attribute float sz;attribute vec3 color;varying vec3 vC;uniform float pr;void main(){vC=color;float s0=sz*pr,s1=max(s0,2.4);vC*=s0/s1;vec4 q=projectionMatrix*vec4(mat3(modelViewMatrix)*position*1e6,1.);gl_Position=vec4(q.xy,q.w*.9999995,q.w);gl_PointSize=s1;}`, fragmentShader: `varying vec3 vC;uniform float o;void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(vC*o*(1.-smoothstep(.1,.5,length(d))),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = -90; return o;
}
