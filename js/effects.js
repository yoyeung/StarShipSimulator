// Exhaust plumes, smoke, plasma. Shape and brightness depend only on mission time, so scrubbing works both ways.
// The turbulence inside flames runs on wall-clock time (fx): at 45x mission time it would turn into a strobe.
import * as THREE from 'three';
import { enginePositions } from './models.js';
const LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const N2 = `float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

// Merged plume: nested shells, thickness from the view angle. r0 = source radius.
export class Plume {
  constructor(kind) {
    this.kind = kind; this.group = new THREE.Group(); this.r0 = kind === 'booster' ? 4.3 : 3.6;
    const g = new THREE.CylinderGeometry(1, 1, 1, 40, 60, true).translate(0, -.5, 0), mk = (layer) => {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, L: { value: 80 }, r0: { value: this.r0 }, ex: { value: 0 }, k: { value: 1 }, layer: { value: layer }, sp: { value: 1 } },
        vertexShader: `${LOGV}uniform float L,r0,ex,layer;varying vec3 vN,vV;varying vec2 vS;void main(){float s=max(0.,-position.y);
         float w=layer<.5?.62:layer<1.5?.95:1.25;float pinch=1.-.22*exp(-s*s*60.)*(1.-ex);float sea=(1.+.9*pow(s,.8))*pinch*(1.-.55*smoothstep(.55,1.,s)*(1.-min(layer,1.)*.5));
         float vac=1.+ex*(layer<.5?2.2:layer<1.5?7.:13.)*pow(s,.62);float r=r0*w*mix(sea,vac,ex);vec3 p=vec3(position.x*r,position.y*L*(layer<.5?.72:layer<1.5?1.:1.15),position.z*r);
         vS=vec2(atan(position.x,position.z),s);vec4 mv=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*vec3(position.x,.0,position.z));vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;
         #include <logdepthbuf_vertex>
         }`,
        fragmentShader: `${LOGF}${N2}uniform float t,L,ex,k,layer,sp;varying vec3 vN,vV;varying vec2 vS;void main(){
         #include <logdepthbuf_fragment>
         float s=clamp(vS.y,0.,1.),f=abs(dot(normalize(vN),normalize(vV)));float th=pow(max(f,0.),layer<.5?1.4:layer<1.5?1.8:2.2);
         vec2 c=vec2(cos(vS.x)*2.3,sin(vS.x)*2.3);float n=n2(c+vec2(0.,s*L*.10-t*5.))*.6+n2(c*2.7+vec2(3.,s*L*.24-t*10.))*.4;
         float fade=(layer<.5?exp(-s*3.2):layer<1.5?exp(-s*2.6):exp(-s*2.2))*(1.-smoothstep(.45,1.,s));
         float dia=layer<.5?1.+(1.-ex)*1.1*pow(.5+.5*cos(s*L*.42),5.)*exp(-s*4.):1.;
         vec3 hot=mix(vec3(6.,3.7,2.5),vec3(1.7,1.6,2.5),ex),mid=mix(vec3(3.1,1.05,.42),vec3(.42,.38,.85),ex),out_=mix(vec3(.75,.24,.12),vec3(.09,.10,.26),ex);
         vec3 col=layer<.5?hot:layer<1.5?mix(mid*1.15,mid*vec3(.95,.62,.5),s):out_;
         float a=th*fade*dia*mix(.55+.75*n,.85+.3*n,ex)*k*mix(1.,.34,ex);gl_FragColor=vec4(col*a,1.);${OUT}}` });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 20 + layer; this.group.add(o); return m;
    };
    this.mats = [0, 1, 2].map(mk);
    // a short flame below every lit engine
    this.pos = enginePositions(kind); const fg = new THREE.ConeGeometry(1, 1, 14, 6, true).rotateX(Math.PI).translate(0, -.5, 0);
    this.fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, ex: { value: 0 } },
      vertexShader: `${LOGV}varying float s;varying vec3 vN,vV;void main(){s=-position.y;vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vN=normalize(normalMatrix*vec3(position.x,.15,position.z));vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;
      #include <logdepthbuf_vertex>
      }`, fragmentShader: `${LOGF}uniform float t,ex;varying float s;varying vec3 vN,vV;void main(){
      #include <logdepthbuf_fragment>
      float f=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(mix(vec3(5.,3.6,3.4),vec3(1.6,1.7,3.),ex)*pow(max(f,0.),1.2)*pow(clamp(1.-s,0.,1.),1.4)*(.97+.03*sin(t*18.+s*9.)),1.);${OUT}}` });
    this.fl = new THREE.InstancedMesh(fg, this.fm, this.pos.length); this.fl.frustumCulled = false; this.fl.renderOrder = 19; this.group.add(this.fl);
    this.light = new THREE.PointLight(0xffa36b, 0, 900, 1.6); this.at = new THREE.Vector3(0, -16, 0); // main.js keeps the lights in the scene: a changing light count would recompile every material at ignition
  }
  set(t, lit, thr, h) {
    const n = lit.length; this.group.visible = n > 0; if (!n) { this.light.intensity = 0; return; }
    const ex = 1 - Math.exp(-Math.max(0, h - 4000) / 23000), full = this.kind === 'booster' ? 33 : 6, fr = Math.sqrt(n / full), r = this.r0 * (n >= full ? 1 : n > 5 ? .66 : n > 2 ? .42 : .26);
    const L = (this.kind === 'booster' ? 118 : 62) * (.35 + .65 * fr) * (.55 + .45 * thr) * (1 + ex * 2.1);
    for (const m of this.mats) { const u = m.uniforms; u.t.value = t % 1000; u.L.value = L; u.r0.value = r; u.ex.value = ex; u.k.value = (.45 + .55 * thr) * (.62 + .38 * fr); }
    this.fm.uniforms.t.value = t % 1000; this.fm.uniforms.ex.value = ex; const S = new Set(lit), m = new THREE.Matrix4();
    this.pos.forEach((p, i) => { const on = S.has(i), w = p.type ? 1.05 : .6; this.fl.setMatrixAt(i, on ? m.makeScale(w * (1 + ex * 1.4), (p.type ? 15 : 10) * (.5 + .5 * thr) * (1 + ex), w * (1 + ex * 1.4)).setPosition(p.x, .15, p.z) : m.makeScale(0, 0, 0)); }); this.fl.instanceMatrix.needsUpdate = true;
    this.light.intensity = 26000 * n / full * thr * (1 - ex * .8);
  }
}

// Smoke puffs with fixed birth time and place. Local site axes (x east, y up, z south).
export function buildSmoke(puffs) {
  const N = puffs.length, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = N;
  const a = new Float32Array(N * 4), b = new Float32Array(N * 4), c = new Float32Array(N * 4); puffs.forEach((p, i) => { a.set([p.x, p.y, p.z, p.t], i * 4); b.set([p.vx, p.vy, p.vz, p.life], i * 4); c.set([p.r0, p.r1, p.seed, p.a], i * 4); });
  g.setAttribute('A', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('B', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('C', new THREE.InstancedBufferAttribute(c, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, sunV: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color(1, .95, .88) }, fire: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: `${LOGV}attribute vec4 A,B,C;uniform float t;uniform vec4 fire;varying vec2 vP;varying float vA,vS,vF,vY;void main(){float age=t-A.w,s=clamp(age/B.w,0.,1.);
     if(age<0.||s>=1.){gl_Position=vec4(0.,0.,-9.,1.);vA=0.;vP=vec2(0.);vS=vF=vY=0.;
     #include <logdepthbuf_vertex>
     return;}
     float dr=(1.-exp(-age*.32))/.32;vec3 p=A.xyz+B.xyz*dr+vec3(-1.6,.55,.9)*age*smoothstep(3.,20.,age);float r=mix(C.x,C.y,1.-exp(-age*.24));p.y=max(p.y,r*.35);
     vP=position.xy;vS=C.z;vY=p.y;vA=C.w*smoothstep(0.,.05,s)*pow(1.-s,1.3);vF=fire.w*exp(-length(p-fire.xyz)/38.)*1.5;
     float an=C.z*6.28+age*.05*(C.z-.5);mat2 ro=mat2(cos(an),-sin(an),sin(an),cos(an));vec4 mv=modelViewMatrix*vec4(p,1.);mv.xy+=ro*position.xy*r;vP=ro*position.xy;gl_Position=projectionMatrix*mv;
     #include <logdepthbuf_vertex>
     }`,
    fragmentShader: `${LOGF}${N2}uniform vec3 sunV,sunC;varying vec2 vP;varying float vA,vS,vF,vY;void main(){
     #include <logdepthbuf_fragment>
     float r2=dot(vP,vP);if(vA<=.003||r2>1.)discard;float n=n2(vP*2.4+vS*37.)*.55+n2(vP*5.6+vS*91.)*.3+n2(vP*12.+vS*13.)*.15;
     float d=(1.-smoothstep(.25,1.,sqrt(r2)+(n-.5)*.75));vec3 N=normalize(vec3(vP+(n-.5)*.7,sqrt(max(0.,1.-r2))*.9+.15));float l=.5+.5*dot(N,sunV);
     vec3 col=mix(vec3(.34,.35,.39),sunC*1.15,smoothstep(.1,.95,l))*(.72+.5*n)+vec3(3.2,1.25,.45)*vF*(.5+n);gl_FragColor=vec4(col,d*vA);${OUT}}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; return o;
}
export function makePuffs(boosterLocal) { // boosterLocal(t) -> [x,y,z] of the booster base in site axes
  let s = 99; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, P = [];
  const burst = (n, t0, t1, reach, r1, life, a, y = 2) => { for (let i = 0; i < n; i++) { const side = r() < .5 ? 1 : -1, sp = reach * (.35 + .65 * r()), ang = (r() - .5) * 1.15, rad = r() < .3; const vx = rad ? Math.cos(r() * 6.28) * sp * .6 : Math.sin(ang) * sp, vz = rad ? Math.sin(r() * 6.28) * sp * .6 : side * Math.cos(ang) * sp; P.push({ x: (r() - .5) * 14, y, z: rad ? (r() - .5) * 20 : side * (14 + r() * 45), t: t0 + (t1 - t0) * Math.pow(r(), 1.3), vx, vy: sp * (.05 + .22 * r()), vz, life: life * (.6 + .6 * r()), r0: 5 + r() * 6, r1: r1 * (.6 + .7 * r()), seed: r(), a }); } };
  burst(90, -9, -2.6, 10, 18, 14, .4); burst(620, -2.6, 8, 40, 44, 46, .9); // deluge steam, then ignition
  burst(170, 377, 389.5, 18, 28, 24, .55); burst(150, 81119, 81129.5, 14, 24, 22, .5);
  for (let i = 0; i < 420; i++) { const t = 2 + Math.pow(i / 420, 1.15) * 62, q = boosterLocal(t), e = 1 + t * .05; P.push({ x: q[0] + (r() - .5) * 8, y: q[1] - 46 - r() * 30, z: q[2] + (r() - .5) * 8, t: t + .6, vx: (r() - .5) * 7, vy: -7 * r(), vz: (r() - .5) * 7, life: (22 + 26 * r()), r0: 7 * e, r1: 24 * e * (.7 + .6 * r()), seed: r(), a: .26 * Math.exp(-t / 55) + .03 }); }
  return P;
}

// Re-entry sheath: glow over the windward hull plus a wake streaming along the airflow.
export class Plasma {
  constructor(ship) {
    this.group = new THREE.Group(); const U = this.u = { t: { value: 0 }, k: { value: 0 }, flow: { value: new THREE.Vector3(0, 0, 1) } };
    const hull = ship.tileMesh.geometry; const shell = off => { const g = hull.clone(), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * off, p.getY(i) + n.getY(i) * off * .6, p.getZ(i) + n.getZ(i) * off); return g; };
    const mat = (vs, fs) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: LOGV + vs, fragmentShader: LOGF + N2 + fs });
    const skin = mat(`varying vec3 vN,vV,vP,vO;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vP=position;vO=normal;gl_Position=projectionMatrix*mv;
     #include <logdepthbuf_vertex>
     }`, `uniform float t,k;uniform vec3 flow;varying vec3 vN,vV,vP,vO;void main(){
     #include <logdepthbuf_fragment>
     float f=clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.);float w=max(dot(normalize(vO),flow),0.);float n=n2(vec2(vP.x*.5+vP.z*.2,vP.y*.22+t*3.));
     vec3 c=mix(vec3(3.2,.85,.42),vec3(2.7,.75,1.45),f);gl_FragColor=vec4(c*(pow(f,2.2)*.62+.035)*(.12+.88*w)*(.6+.6*n)*k*.56,1.);${OUT}}`);
    for (const o of [.2, .5, .85, 1.25, 1.7, 2.2]) { const m = new THREE.Mesh(shell(o), skin); m.frustumCulled = false; m.renderOrder = 22; this.group.add(m); }
    // wake: vertical ribbon set extruded along +flow in the shader
    const wk = new THREE.PlaneGeometry(1, 1, 24, 48), wm = mat(`uniform float t,k;uniform vec3 flow;attribute float idx;varying vec2 vQ;varying float vI;void main(){float s=uv.y,x=uv.x;vQ=vec2(x,s);vI=idx;
      float a=idx*.5236;float y=mix(1.,51.,x);float wid=mix(4.9,4.9-s*1.6,s)*(1.-.35*smoothstep(.72,1.,x));vec3 side=vec3(cos(a),0.,0.);vec3 p=vec3(sin(a)*wid,y+(.5-x)*s*20.,0.)-flow*(s*(70.+50.*k)-2.5*cos(a))+vec3(0.,0.,0.);
      p+=vec3(sin(s*13.+t*5.+idx*2.),sin(s*9.-t*4.+idx),0.)*s*1.3;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     #include <logdepthbuf_vertex>
     }`, `uniform float t,k;varying vec2 vQ;varying float vI;void main(){
     #include <logdepthbuf_fragment>
     float n=n2(vec2(vQ.x*16.+vI*7.,vQ.y*3.-t*3.))*.6+n2(vec2(vQ.x*44.+vI*3.,vQ.y*6.-t*5.))*.4;float a=pow(max(n,0.),1.7)*pow(clamp(1.-vQ.y,0.,1.),1.8)*smoothstep(0.,.05,vQ.x)*(1.-smoothstep(.93,1.,vQ.x))*smoothstep(0.,.04,vQ.y);
     vec3 c=mix(vec3(2.6,.8,.55),vec3(1.2,.32,1.05),smoothstep(0.,.55,vQ.y));gl_FragColor=vec4(c*a*k*.17,1.);${OUT}}`);
    for (let i = 0; i < 12; i++) { const g = wk.clone(); g.setAttribute('idx', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1)); const m = new THREE.Mesh(g, wm); m.frustumCulled = false; m.renderOrder = 21; this.group.add(m); }
    this.light = new THREE.PointLight(0xff7a55, 0, 200, 1.4); this.at = new THREE.Vector3(0, 26, 14);
  }
  set(t, k, flowLocal) { this.group.visible = k > .01; this.u.t.value = t % 500; this.u.k.value = k; this.u.flow.value.copy(flowLocal); this.light.intensity = k * 420; }
}
