import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { Line2 } from '../vendor/addons/lines/Line2.js';
import { LineGeometry } from '../vendor/addons/lines/LineGeometry.js';
import { LineMaterial } from '../vendor/addons/lines/LineMaterial.js';
import * as TR from './trajectory.js';
import * as MD from './models.js';
import * as FX from './effects.js';
import { WX } from './materials.js';
import { buildEarth, buildStars } from './earth.js';
import { EVENTS, CHAPTERS, T_START, T_END, T0, DEPLOY, boosterEngines, shipEngines } from './data.js';
import { initUI, L } from './ui.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = s => (s = clamp(s, 0, 1), s * s * (3 - 2 * s)), D2R = Math.PI / 180;
const mobile = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820;
const params = new URLSearchParams(location.search), hq = params.get('q') ? params.get('q') !== '0' : !mobile;

// ---------- load
const prog = (f, s) => { $('bar').style.width = Math.round(f * 100) + '%'; if (s) $('loadmsg').textContent = { images: L('載入衛星影像', 'Loading satellite images'), build: L('組裝火箭', 'Assembling the rocket') }[s]; };
async function load() {
  const max = renderer.capabilities.maxTextureSize, big = hq && max >= 8192 && (navigator.deviceMemory || 8) >= 4;
  const L = new THREE.TextureLoader(), list = [['day', big ? 'earth_day_8k.webp' : 'earth_day.webp'], ['night', 'earth_night.jpg'], ['maps', 'earth_maps.jpg'], ['region', 'region.webp'], ['local', 'starbase.webp'], ['mid', 'boca.webp'], ['pad', hq ? 'pad.webp' : 'pad_s.webp']], tex = {}, n = list.length + 2; let done = 0;
  const one = ([k, f]) => L.loadAsync('tex/' + f).then(t => { t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; if (/day|night|maps/.test(k)) t.wrapS = THREE.RepeatWrapping; tex[k] = t; prog(++done / n, 'images'); });
  await Promise.all([...list.map(one), TR.loadTrajectory('data/trajectory.json').then(() => prog(++done / n))]); prog(.95, 'build'); await new Promise(r => setTimeout(r, 30)); return tex;
}

// ---------- pacing: seconds of flight per second of playback in "auto"
const PACE = [[-20, 2], [-4, 1], [16, 3], [128, 1], [153, 7], [358, 1.2], [394, 12], [478, 3], [494, 95], [1548, 5], [1584, 70], [2070, 14], [2330, 170], [4512, 40], [4655, 3500], [77660, 9], [77750, 170], [79780, 45], [80880, 14], [81085, 1.2], [81140, 2]];
function autoRate(t) { let i = 0; while (i < PACE.length - 1 && PACE[i + 1][0] <= t) i++; let r = PACE[i][1]; const nx = PACE[i + 1]; if (nx && nx[1] < r) r = Math.max(nx[1], Math.min(r, (nx[0] - t) / .7)); return r; }

// ---------- camera direction: [time, target, azimuth from flight heading, elevation, distance m]
const CUES = [
  [-20, 'booster', 62, 9, 360], [-6, 'booster', 80, 4, 270], [5, 'booster', 88, 1, 400], [24, 'booster', 118, 14, 420], [70, 'booster', 150, 8, 340], [112, 'booster', 96, 12, 390],
  [136, 'ship', 84, 4, 210], [147, 'booster', 70, 14, 260], [186, 'booster', 40, 22, 4200], [225, 'booster', -60, 30, 90000], [300, 'booster', 118, 18, 260], [350, 'booster', 150, 26, 360], [374.5, 'tower', 132, 8, 320],
  [396, 'ship', 110, 14, 170], [484, 'ship', 150, 18, 210], [500, 'ship', 60, 34, 2600000], [1540, 'ship', 128, 16, 150], [1590, 'ship', 200, 24, 210], [2060, 'ship', 222, 32, 105], [2330, 'ship', 250, 26, 215],
  [4516, 'earth', 38, 20, 19000000], [77600, 'ship', 60, 18, 130], [77760, 'ship', 30, 30, 1500000], [79700, 'ship', 105, 10, 150], [80260, 'ship', 68, -8, 130], [80560, 'ship', 122, 24, 190], [80700, 'ship', 180, 46, 700000], [80880, 'ship', 82, 14, 200], [81060, 'ship', 100, 8, 200],
  [81107, 'ship', 122, 10, 230], [81119.5, 'tower', 52, 9, 400], [81140, 'tower', 66, 16, 340],
];
const S = { t: -20, playing: !matchMedia('(prefers-reduced-motion:reduce)').matches, mode: 'auto', rate: 1, target: 'booster', director: true, sound: false, lines: true, fx: 0 };
const cam = { az: 62, el: 9, ld: Math.log(330), gaz: 62, gel: 9, gld: Math.log(330), prev: null, blend: 1 };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !hq, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const tex = await load().catch(e => { $('loadmsg').textContent = L('載入失敗，請重新整理頁面。', 'Loading failed. Please reload the page.'); throw e; });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, .5, 1e9);
MD.initMaterials();
const earth = buildEarth(tex, hq ? 1 : 0), stars = buildStars(); scene.add(earth, stars);

const booster = MD.buildBooster(), ship = MD.buildShip(), site = MD.buildSite(), sats = MD.buildSats(DEPLOY.n); scene.add(booster.group, ship.group, site.group, sats);
const bPlume = new FX.Plume('booster'), sPlume = new FX.Plume('ship'); booster.group.add(bPlume.group); ship.group.add(sPlume.group); bPlume.group.position.y = .1; sPlume.group.position.y = .1;
const plasma = new FX.Plasma(ship); ship.group.add(plasma.group); scene.add(bPlume.light, sPlume.light, plasma.light);
const F = TR.FRAME, toSite = r => { const d = r.clone().sub(TR.SITE); return [d.dot(F.e), d.dot(F.u), -d.dot(F.n)]; };
const smoke = FX.buildSmoke(FX.makePuffs(t => toSite(TR.boosterState(t).r))); site.group.add(smoke);
const siteQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F.e, F.u, F.n.clone().negate()));

// lights and reflections
const sunL = new THREE.DirectionalLight(0xffffff, 3.3); sunL.castShadow = true; sunL.shadow.mapSize.set(hq ? 2048 : 1024, hq ? 2048 : 1024); sunL.shadow.bias = -.0006; sunL.shadow.normalBias = .12; scene.add(sunL, sunL.target);
const fill = new THREE.DirectionalLight(0xdce6fa, 0); scene.add(fill, fill.target); // stands in for moonlight so the night side stays readable
const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi);
const pm = new THREE.PMREMGenerator(renderer), envOf = fs => { const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y,a=atan(d.x,d.z);vec3 c;' + fs + 'gl_FragColor=vec4(c,1.);}' })); s.add(m); const r = pm.fromScene(s, .02).texture; m.geometry.dispose(); return r; };
const envLow = envOf('c=y>0.?mix(vec3(.62,.72,.82),vec3(.12,.24,.50),pow(max(y,0.),.45)):mix(vec3(.42,.42,.38),vec3(.20,.18,.14),pow(max(-y,0.),.4));c+=vec3(.25)*(1.-smoothstep(.0,.12,abs(y-.08)))*(.6+.4*sin(a*3.));');
const envHigh = envOf('c=y>-.28?vec3(.012,.014,.02):mix(vec3(.30,.52,.85),vec3(.22,.30,.40)*(.8+.3*sin(a*5.+y*9.)),(1.-smoothstep(-.45,-.28,y)));float w=(y+.27)*26.;c+=vec3(.25,.5,1.)*exp(-w*w)*.8;');

// ---------- trajectory lines (stored relative to the site, metres)
const mkLine = (pts, color, op, w = 2) => { const g = new LineGeometry(), a = []; pts.forEach(p => a.push(p.x - TR.SITE.x, p.y - TR.SITE.y, p.z - TR.SITE.z)); g.setPositions(a); const m = new LineMaterial({ color, linewidth: w, transparent: true, opacity: op, depthWrite: false }); const o = new Line2(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); return o; };
const pathOf = (fn, a, b, n) => { const T = [], P = []; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; T.push(t); P.push(fn(t).r); } return { T, P }; };
const BC = 0x9fd0ff, SC = 0xff8fb0, paths = [[TR.boosterState, 0, 389, 420, BC], [TR.shipState, 140, 1576, 420, SC], [TR.shipState, 77727, 81129, 900, SC]].map(([fn, a, b, n, c]) => { const p = pathOf(fn, a, b, n); return { ...p, a, b, past: mkLine(p.P, c, .95, 2.4), next: mkLine(p.P, c, .28, 1.4) }; });
const RN = 200, ringPts = TR.orbitRing(3000, RN, []), ringPast = mkLine(ringPts, SC, .9, 2.2), ringNext = mkLine(ringPts, SC, .25, 1.4);
function setRing(t) { TR.orbitRing(t, RN, ringPts); const a = []; for (const p of ringPts) a.push(p.x - TR.SITE.x, p.y - TR.SITE.y, p.z - TR.SITE.z); for (const l of [ringPast, ringNext]) { const s = l.geometry.attributes.instanceStart.data; for (let i = 0; i < RN; i++) { s.array.set(a.slice(i * 3, i * 3 + 6), i * 6); } s.needsUpdate = true; } }

// ---------- post
let composer, bloom; if (hq) { composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); composer.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .5, 1.25); { const h = bloom.materialHighPassFilter; h.fragmentShader = h.fragmentShader.replace('texture2D( tDiffuse, vUv )', 'clamp( texture2D( tDiffuse, vUv ), 0., 400. )'); } composer.addPass(bloom); composer.addPass(new OutputPass()); }
let dpr = Math.min(devicePixelRatio, hq ? 1.75 : 1.4), W = 1, H = 1;
function resize() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); composer?.setPixelRatio(dpr); composer?.setSize(W, H); camera.aspect = W / H; camera.fov = W < H ? 58 : 42; camera.setViewOffset(W, H, 0, Math.round(H * (H < 520 ? .05 : .115)), W, H); stars.material.uniforms.pr.value = dpr; }
let dirty = false; addEventListener('resize', () => { if (params.has('still')) resize(); else dirty = true; }); resize();

// ---------- frame composition
const headingAt = (() => { // compass heading of the flight, radians; frozen near the pad
  const h = t => { const v = TR.velocity(TR.shipState, t), f = TR.enu(TR.shipState(t).r); return Math.atan2(v.dot(f.e), v.dot(f.n)); }, h0 = 109 * D2R, h1 = h(80860);
  return (t, who) => who !== 'ship' || t < 300 ? h0 : t < 488 ? h0 + (h(488) - h0) * smooth((t - 300) / 188) : t < 80860 ? h(t) : h1;
})();
function vehicle(t) {
  const b = TR.boosterState(t), s = TR.shipState(t);
  const bc = b.r.clone().addScaledVector(b.nose, t < 139 ? 46 : 46 - 12 * smooth((t - 139) / 5)), sc = s.r.clone().addScaledVector(s.nose, 25);
  return { b, s, bc, sc };
}
const towerFocus = TR.SITE.clone().addScaledVector(F.u, 66), Z = V(0, 0, 1);
function pose(target, t, X, c = cam) { // camera position, focus and frame for a target, ECEF
  const focus = target === 'ship' ? X.sc.clone() : target === 'booster' ? X.bc.clone() : target === 'tower' ? towerFocus.clone() : V();
  const lonRef = target === 'earth' ? X.sc : focus, e = V(-lonRef.y, lonRef.x, 0).normalize(), u = target === 'earth' ? Z.clone() : focus.clone().normalize(), n = u.clone().cross(e);
  const hd = target === 'earth' ? 0 : headingAt(t, target);
  let d = Math.exp(c.ld), el = c.el * D2R; if (target === 'earth') d = Math.max(d, TR.RE * 1.06);
  const dir = target === 'earth' ? TR.sunDir(t, T0).clone().setZ(0).normalize().applyAxisAngle(Z, c.az * D2R).multiplyScalar(Math.cos(el)).addScaledVector(Z, Math.sin(el))
    : n.clone().multiplyScalar(Math.cos(hd + c.az * D2R) * Math.cos(el)).addScaledVector(e, Math.sin(hd + c.az * D2R) * Math.cos(el)).addScaledVector(u, Math.sin(el));
  // far away, drift the focus toward the planet so that all of it stays in view
  if (target !== 'earth') { const k = smooth((Math.log(d) - Math.log(4e6)) / (Math.log(3e7) - Math.log(4e6))); focus.multiplyScalar(1 - k * .9); }
  const C = focus.clone().addScaledVector(dir, d), minH = 2.5; if (C.length() < TR.RE + minH) C.setLength(TR.RE + minH);
  return { C, focus, e, u };
}
const HS = new THREE.Color(.05, .06, .08), HG = new THREE.Color(.35, .5, .75), Q = new THREE.Quaternion(), Qi = new THREE.Quaternion(), M = new THREE.Matrix4(), C = V(), tmp = V(), sun = V();
const place = (o, r, q) => { o.position.copy(r).sub(C).applyQuaternion(Q); if (q) o.quaternion.copy(Q).multiply(q); };
const vq = s => { const x = s.nose.clone().cross(s.belly).normalize(), z = x.clone().cross(s.nose); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, s.nose, z)); };

// camera path between a vehicle and the planet view: pull back from the vehicle, tilt down, then travel around the globe
let turn = 0;
const level = c => { const u = c.clone().normalize(), e = V(-u.y, u.x, 0).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, u, e.clone().cross(u))); };
const aim = P => level(P.C).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(P.C, P.focus, P.u))); // orientation relative to the local horizon
function swing(A, P, k) {
  const up = S.target === 'earth', N = up ? A : P, E = up ? P : A, s = up ? k : 1 - k, far = 1 - (1 - s) ** 2, go = smooth((far - .72) / .28); // N near the vehicle, E at the planet
  const rn = N.C.length(), re = E.C.length(), d0 = N.focus.distanceTo(N.C), ln = Math.atan2(N.C.y, N.C.x), d = Math.atan2(E.C.y, E.C.x) - ln, an = Math.asin(N.C.z / rn), ae = Math.asin(E.C.z / re);
  turn = cam.blend < .03 ? Math.atan2(Math.sin(d), Math.cos(d)) : turn + Math.atan2(Math.sin(d - turn), Math.cos(d - turn)); // keep turning the same way round
  const q = aim(N).slerp(aim(E), smooth(far * 1.3)), dist = Math.exp(Math.log(d0) * (1 - far) + Math.log(E.focus.distanceTo(E.C)) * far), r = rn + d0 * (Math.exp(Math.log((re - rn) / d0 + 1) * far) - 1), lon = ln + turn * go, lat = an + (ae - an) * go, u = A.u.clone().lerp(P.u, k).normalize();
  P.C.set(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)).multiplyScalar(r); q.premultiply(level(P.C));
  P.focus.set(0, 0, -dist).applyQuaternion(q).add(P.C); P.up = V(0, 1, 0).applyQuaternion(q); P.u = u;
}
export const live = {};
function compose(t) {
  const X = vehicle(t); let P = pose(S.target, t, X);
  if (cam.blend < 1 && cam.wide) swing(pose(cam.prev, t, X, cam.from), P, smooth(cam.blend));
  else if (cam.blend < 1) { const A = pose(cam.prev, t, X), k = smooth(cam.blend);
    P.C.lerpVectors(A.C, P.C, k); P.focus.lerpVectors(A.focus, P.focus, k); P.u.lerpVectors(A.u, P.u, k).normalize(); if (P.C.length() < TR.RE + 2.5) P.C.setLength(TR.RE + 2.5); }
  C.copy(P.C); const e = P.e, u = P.u.addScaledVector(e, -P.u.dot(e)).normalize(), so = e.clone().cross(u);
  M.makeBasis(e, u, so); Qi.setFromRotationMatrix(M); Q.copy(Qi).invert();
  camera.position.set(0, 0, 0); P.up ? camera.up.copy(P.up).applyQuaternion(Q) : camera.up.set(0, 1, 0); const fr = P.focus.clone().sub(C).applyQuaternion(Q); if (Math.abs(fr.x) + Math.abs(fr.z) < 1e-6 * fr.length()) fr.z += 1e-3 * fr.length();
  camera.lookAt(fr); camera.updateMatrixWorld();
  const alt = C.length() - TR.RE, dist = P.focus.distanceTo(C);
  TR.sunDir && sun.copy(TR.sunDir(t, T0));
  // Earth pass needs the camera orientation in ECEF
  earth.update(camera, C, sun); earth.material.uniforms.fine.value = S.playing && alt > 1e5 ? 1 - smooth((S.rate - 6) / 50) : 1; const m4 = new THREE.Matrix4().makeRotationFromQuaternion(Qi).multiply(new THREE.Matrix4().extractRotation(camera.matrixWorld)); earth.material.uniforms.camR.value.setFromMatrix4(m4); earth.material.uniforms.fwd.value.set(0, 0, -1).applyMatrix4(m4);
  const day = clamp(C.clone().normalize().dot(sun) * 4 + .3, 0, 1); stars.quaternion.copy(Q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -TR.W * t)); stars.material.uniforms.o.value = 1 - day * (1 - smooth((alt - 25000) / 65000));

  // vehicles
  place(booster.group, X.b.r, vq(X.b)); place(ship.group, X.s.r, vq(X.s)); place(site.group, TR.SITE, siteQ);
  for (const [f, g] of [[bPlume, booster.group], [sPlume, ship.group], [plasma, ship.group]]) f.light.position.copy(f.at).applyQuaternion(g.quaternion).add(g.position);
  booster.group.visible = t < 4600; site.group.visible = alt < 4e5; smoke.visible = (t > -10 && t < 130) || (t > 370 && t < 430) || t > 81110;
  const be = boosterEngines(t), se = shipEngines(t), bt = t < 0 ? .5 : X.b.thr || .7, st = X.s.thr || .7;
  booster.engines.set(be, bt); ship.engines.set(se, st); bPlume.set(S.fx, be, bt, X.b.h); sPlume.set(S.fx, se, st, X.s.h);
  const steer = t > 182 && t < 389 ? 1 : 0; booster.fins.forEach((f, i) => f.rotation.x = steer * .22 * Math.sin(t * .9 + i * 2.1) * Math.sin(t * .37 + i));
  const entry = t > 78800 ? smooth((t - 78800) / 300) : 0, belly = smooth((t - 80700) / 260), up = smooth((t - 81112) / 3);
  // flaps: 0 = spread flat, larger = folded toward the leeward side
  const fold = 1.15; ship.setFlaps(fold * (1 - entry * (1 - .62 * (1 - belly) - .28 * belly)) * (1 - up) + fold * up, fold * (1 - entry * (1 - .42 * (1 - belly) - .22 * belly)) * (1 - up) + fold * up, entry * (1 - up) * .10 * Math.sin(S.fx * 1.6) * (.4 + belly));
  const dOpen = smooth((t - 1980) / 60) * (1 - smooth((t - 4560) / 60)); ship.door.position.y = -1.25 * dOpen; ship.slot.visible = dOpen > .01;
  // satellites leave on the leeward side one after another
  const sm = new THREE.Matrix4(); for (let i = 0; i < DEPLOY.n; i++) { const a = t - (DEPLOY.t0 + i * (DEPLOY.t1 - DEPLOY.t0) / (DEPLOY.n - 1)); if (a < 0 || a > 5200) sm.makeScale(0, 0, 0); else sm.makeRotationZ(a > 8 ? .0009 * (a - 8) * (i % 3 - 1) : 0).setPosition(.0006 * a * (i % 5 - 2) * 20, 33.2 + .02 * a * (i % 4 - 1.5), -1.2 - .3 * a - .00012 * a * a); sats.setMatrixAt(i, sm); }
  sats.instanceMatrix.needsUpdate = true; sats.visible = t > DEPLOY.t0 && t < DEPLOY.t1 + 5200; sats.position.copy(ship.group.position); sats.quaternion.copy(ship.group.quaternion);
  // tower arms: open for launch, closing on each catch
  const c1 = smooth((t - 380.5) / 7.5) * (1 - smooth((t - 4600) / 60)), c2 = smooth((t - 81121) / 7.4), c = Math.max(c1, c2); site.setArms(t > 5000 ? 58 + 35.6 : 30 + 59.0, .62 - .69 * c); site.qd.rotation.y = 1.2 * smooth((t + 1) / 7);
  // plasma
  const heat = t > 79801 && t < 81000 ? clamp(Math.sqrt(X.s.q * 2) * X.s.v * X.s.v / 1.35e9, 0, 1.25) : 0, hot = smooth(heat * 1.3) * Math.min(1.1, .35 + heat);
  const vdir = t > 79801 ? TR.velocity(TR.shipState, t).normalize() : V(0, 0, 1), fl = vdir.clone().applyQuaternion(vq(X.s).invert()); plasma.set(S.fx, X.s.mach > 5 ? hot : 0, fl); MD.MAT.tile.emissiveIntensity = MD.MAT.tileFlap.emissiveIntensity = X.s.mach > 4 ? hot * .30 : 0;

  // frost on the filled tanks, soot on the booster, scorching on the ship
  WX.frostB.value = Math.max(0, .90 - Math.max(0, t) / 150); WX.frostS.value = t < 2000 ? Math.max(0, .88 - Math.max(0, t) / 420) : 0; WX.soot.value = smooth((t - 4) / 170) * .55 + smooth((t - 364) / 20) * .4; WX.burn.value = smooth((t - 79900) / 900);

  // sunlight: Earth shadow, sun colour low in the air, reflections by altitude
  const sr = sun.clone().applyQuaternion(Q), pr = P.focus, along = pr.dot(sun), perp = Math.sqrt(Math.max(0, pr.lengthSq() - along * along)), lit = along > 0 ? smooth((pr.clone().normalize().dot(sun) + .02) / .06 + (pr.length() - TR.RE) / 5e4) : smooth((perp - TR.RE + 2e4) / 9e4);
  const hi = smooth((alt - 14000) / 50000); sunL.color.setRGB(1, .93 + .05 * hi, .82 + .14 * hi); sunL.intensity = 3.4 * lit; const span = clamp(dist * .62, 70, 260), sc = sunL.shadow.camera; if (Math.abs(sc.right - span) > span * .12) { sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 100; sc.far = 1900; sc.updateProjectionMatrix(); }
  sunL.target.position.copy(fr); sunL.position.copy(fr).addScaledVector(sr, 1000); sunL.shadow.autoUpdate = dist < 5000 && lit > .02; fill.intensity = 2.7 * (1 - lit); fill.target.position.copy(fr); fill.position.copy(fr).add(tmp.set(.55, .7, .25).applyQuaternion(camera.quaternion).multiplyScalar(500));
  scene.environment = hi > .5 ? envHigh : envLow; scene.environmentIntensity = hi > .5 ? (.9 + .4 * day) * clamp((hi - .3) / .5, .3, 1) : 1.05 * (1 - hi * .6);
  hemi.intensity = hi > .5 ? .24 + .42 * day * hi + .55 * (1 - lit) : .55; hemi.color.setRGB(.55, .68, .9).lerp(HS, hi); hemi.groundColor.setRGB(.5, .47, .4).lerp(HG, hi); site.shade.material.opacity = .52 * lit; site.shade.visible = sunL.shadow.autoUpdate; // orbit: light comes from below
  const su = smoke.material.uniforms; su.t.value = t; su.sunV.value.copy(sr).transformDirection(camera.matrixWorldInverse); { const q = toSite(X.b.r), q2 = toSite(X.s.r), late = t > 1000, w = late ? se.length / 12 : be.length / 33; su.fire.value.set(...(late ? q2 : q), Math.min(1, w * 1.1)); su.fire.value.y -= 10; }

  // lines fade out when the camera is close to the hardware
  const lo = S.lines ? smooth((Math.log(dist) - Math.log(2500)) / 1.6) : 0, res = V(W, H);
  for (const p of paths) { const on = lo > .01 && t > p.a - 30 && (p.b < 2000 ? t < 2400 : true); p.past.visible = p.next.visible = on; if (!on) continue; const i = p.T.findIndex(x => x > t), k = i < 0 ? p.T.length - 1 : Math.max(0, i - 1); p.past.geometry.instanceCount = k; p.past.material.opacity = .95 * lo; p.next.material.opacity = .30 * lo; }
  const ro = lo * smooth((t - 700) / 200) * (1 - smooth((t - 79900) / 300)); ringPast.visible = ringNext.visible = ro > .01; if (ro > .01) { setRing(t); ringPast.geometry.instanceCount = RN / 2; ringPast.material.opacity = .85 * ro; ringNext.material.opacity = .28 * ro; }
  for (const l of [...paths.flatMap(p => [p.past, p.next]), ringPast, ringNext]) if (l.visible) { l.material.resolution.set(W, H); place(l, TR.SITE); l.quaternion.copy(Q); }

  // screen markers
  const mark = (el, r, show) => { const v = r.clone().sub(C), occ = (() => { const L = v.length(), d = v.clone().divideScalar(L), b = d.dot(C), cc = C.lengthSq() - (TR.RE - 9000) ** 2, q = b * b - cc; return q > 0 && b < 0 && -b - Math.sqrt(q) < L; })(); v.applyQuaternion(Q).project(camera); const on = show && !occ && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; el.style.opacity = on ? 1 : 0; if (on) el.style.transform = `translate(${(v.x * .5 + .5) * W}px,${(.5 - v.y * .5) * H}px)`; };
  const far = dist > 3000 && S.lines; mark($('mShip'), X.sc, far || (S.target !== 'ship' && t > 141 && X.sc.distanceTo(C) > 1500 && S.lines)); mark($('mBoost'), X.bc, t > 141 && t < 420 && (far || (S.target !== 'booster' && X.bc.distanceTo(C) > 1500 && S.lines))); mark($('mSite'), TR.SITE, far && (t < 2400 || t > 77000));
  Object.assign(live, { X, be, se, heat, dist, alt, lit }); return X;
}

// ---------- controls
const el = $('view'), ptr = new Map(); let pinch = 0;
const manual = () => { if (S.director) { S.director = false; ui.sync(); } };
el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; el.classList.add('drag'); });
el.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 1) { if (dx || dy) { manual(); cam.gaz += dx * .28 * (S.target === 'earth' ? -.6 : 1); cam.gel = clamp(cam.gel + dy * .24, -89, 89); } }
  else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { manual(); zoom(Math.log(pinch / d)); } pinch = d; }
});
const lift = e => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) el.classList.remove('drag'); }; el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift);
function zoom(d) { cam.gld = clamp(cam.gld + d, Math.log(S.target === 'earth' ? 6.8e6 : S.target === 'tower' ? 30 : 22), Math.log(9e7)); }
el.addEventListener('wheel', e => { e.preventDefault(); manual(); zoom(clamp(e.deltaY * (e.deltaMode ? 18 : 1), -160, 160) * .0022); }, { passive: false });
el.addEventListener('dblclick', () => { manual(); zoom(-.9); });
function setTarget(who, az, elv, d, snap) {
  if (who !== S.target) { cam.prev = S.target; cam.from = { az: cam.az, el: cam.el, ld: cam.ld }; cam.wide = who === 'earth' || S.target === 'earth'; S.target = who; cam.blend = snap ? 1 : 0; if (cam.wide) snap = true; }
  if (az !== undefined) { cam.gaz = cam.az + (((az - cam.az) % 360) + 540) % 360 - 180; cam.gel = elv; cam.gld = Math.log(d); if (snap) { cam.az = cam.gaz; cam.el = elv; cam.ld = cam.gld; } }
}
const sunAz = t => { const a = TR.sunDir(t, T0), b = TR.shipState(t).r; return (Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) / D2R; }; // longitude of the ship measured from the sun
let cueI = -1;
function direct(dt, force) {
  let i = 0; while (i < CUES.length - 1 && CUES[i + 1][0] <= S.t) i++;
  const [, who, az, e2, d] = CUES[i]; const k = W < H ? 1.35 : 1; if (i !== cueI || force) { cueI = i; setTarget(who, az, e2, d * k, force); } else if (S.playing) cam.gaz += dt * 1.6;
}
export const api = {
  S, cam, get duration() { return T_END; },
  seek(t, snap = true) { S.t = clamp(t, T_START, T_END); if (S.director) direct(0, snap); ui.sync(); },
  view(who) { S.director = false; const d = { ship: [110, 12, 160], booster: [100, 10, S.t < 139 ? 300 : 210], tower: [80, 9, 330], earth: [sunAz(S.t) + 15, 20, 2.1e7] }[who]; setTarget(who, ...d); ui.sync(); },
  director(on) { S.director = on; if (on) { cueI = -1; direct(0); } ui.sync(); }, zoom(d) { manual(); zoom(d); }, render(t) { S.t = t; tick(0, true); }
};
const ui = initUI(api, live);

// ---------- sound: filtered noise driven by thrust and distance
let au; function sound() {
  if (!S.sound) { if (au) au.g.gain.value = 0; return; }
  if (!au) { const c = new AudioContext(), b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .035 * (Math.random() * 2 - 1)) / 1.035; d[i] = l * 5; } const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(c.destination); s.start(); au = { c, g, f }; }
  const nb = live.be.length / 33 * (S.target !== 'ship' || S.t < 145 ? 1 : 0), ns = live.se.length / 14 * (S.target === 'ship' || S.t > 81000 ? 1 : 0), wind = live.X.s.q > 2000 && S.t > 80700 ? .12 : 0, on = S.playing ? 1 : 0;
  au.g.gain.setTargetAtTime(on * Math.min(.9, Math.max(Math.sqrt(nb), Math.sqrt(ns), wind) / (1 + live.dist / 2500)), au.c.currentTime, .15); au.f.frequency.setTargetAtTime(180 + 900 * Math.max(nb, ns) / (1 + live.dist / 900), au.c.currentTime, .2);
}

// ---------- loop
let last = 0, uiT = 0, slow = 0, n = 0;
function tick(dt, still) {
  if (S.playing && !still) S.fx = (S.fx + dt * Math.min(1, S.rate)) % 900;
  if (S.playing && !still) { const want = S.mode === 'auto' ? autoRate(S.t) : S.mode; S.rate = S.mode === 'auto' ? (want < S.rate ? want : Math.exp(Math.log(S.rate) + (Math.log(want) - Math.log(S.rate)) * Math.min(1, dt * 2.2))) : want; S.t += dt * S.rate; if (S.t >= T_END) { S.t = T_END; S.playing = false; ui.sync(); } }
  if (S.director) direct(dt); const k = still ? 1 : 1 - Math.exp(-dt * (S.director ? 1.7 : 9)); cam.az += (cam.gaz - cam.az) * k; cam.el += (cam.gel - cam.el) * k; cam.ld += (cam.gld - cam.ld) * k; cam.blend = Math.min(1, still ? 1 : cam.blend + dt / (cam.wide ? 3.4 : 1.7));
  compose(S.t); hq ? composer.render() : renderer.render(scene, camera);
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (document.hidden) return; if (dirty) { dirty = false; resize(); } tick(dt); if (now - uiT > 66) { uiT = now; ui.update(); sound(); }
  // trade resolution for frame rate on slower GPUs
  if (++n > 40) { slow = slow * .92 + dt * .08; if (slow > .034 && dpr > .75) { dpr = Math.max(.75, dpr * .75); slow = .02; n = 0; dirty = true; } }
}
const WARM = [3, 141, 200, 1560, 2330, 20000, 80300, 81125];
const start = d => { for (const t of params.has('still') ? [] : WARM) { S.t = t; direct(0, true); tick(0, true); } S.t = T_START; cueI = -1; if (d && d.t !== undefined) { Object.assign(S, { t: d.t, playing: d.playing, mode: d.mode }); } ui.hash(); direct(0, true); tick(0, true); ui.sync(); ui.update(); $('load').classList.add('gone'); window.__sim = api; if (!params.has('still')) requestAnimationFrame(frame); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ t: S.t, playing: S.playing, mode: S.mode })); hot?.ready ? hot.ready(start) : start(hot?.data);
