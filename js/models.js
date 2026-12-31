// Vehicles and launch site. Units are metres. Local axes: +Y nose, +Z belly (heat shield), X sideways.
import * as THREE from 'three';
import { mergeGeometries } from './../vendor/addons/utils/BufferGeometryUtils.js';
import { MAT, R, BOOSTER_H, SHIP_H, NOSE0, PROFILE, noseR, initMaterials } from './materials.js';
export { MAT, R, BOOSTER_H, SHIP_H, initMaterials };
const TAU = Math.PI * 2, M4 = () => new THREE.Matrix4();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p?.add(o); return o; };
const box = (w, h, d, x = 0, y = 0, z = 0, rot) => { const g = new THREE.BoxGeometry(w, h, d); if (rot) g.applyMatrix4(M4().makeRotationFromEuler(new THREE.Euler(...rot))); return g.translate(x, y, z); };
function beam(a, b, w) { // square bar between two points
  const d = b.clone().sub(a), L = d.length(), g = new THREE.BoxGeometry(w, L, w);
  return g.applyMatrix4(M4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
}
const P3 = (x, y, z) => new THREE.Vector3(x, y, z);
const cyl = (r0, r1, h, seg = 12, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const pipe = (pts, r, seg = 24, rs = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs, false);
// Raptor bell, exit plane at y = 0; h = exit to throat
const bellGeo = (r, h, vac) => {
  const p = [new THREE.Vector2(r * .965, 0), new THREE.Vector2(r * 1.035, .02), new THREE.Vector2(r * 1.035, .075), new THREE.Vector2(r, .09)], N = 26;
  for (let i = 1; i <= N; i++) { const s = i / N; p.push(new THREE.Vector2(r * (.25 + .75 * Math.pow(1 - s, .62) * (1 - .05 * (1 - s))), .09 + s * (h - .09))); }
  const g = [new THREE.LatheGeometry(p, 48)];
  if (vac) for (const s of [.16, .36, .56]) g.push(new THREE.TorusGeometry(r * (.25 + .75 * Math.pow(1 - s, .62)) + .015, .028, 6, 48).rotateX(Math.PI / 2).translate(0, s * h, 0));
  return merge(g);
};
// combustion chamber, turbopumps and main pipes above the throat
const powerGeo = (r, h) => {
  const t = r * .25, k = r > 1 ? .66 : r, y = h, g = [cyl(t * 1.0 + .10, t + .02, .34, 24).translate(0, y + .1, 0), cyl(k * .42, k * .42, k * 1.0, 24).translate(0, y + .28 + k * .5, 0), cyl(k * .52, k * .52, .09, 24).translate(0, y + .3, 0), cyl(k * .5, k * .5, .1, 24).translate(0, y + .26 + k, 0), cyl(k * .30, k * .42, k * .5, 24).translate(0, y + .3 + k * 1.25, 0)];
  for (const [a, q, l] of [[.5, .24, 1.5], [2.7, .19, 1.25]]) { const x = Math.sin(a) * k * .72, z = Math.cos(a) * k * .72; g.push(cyl(k * q, k * q, k * l, 16).translate(x, y + .35 + k * .8, z), cyl(k * q * 1.25, k * q * 1.25, k * .16, 16).translate(x, y + .35 + k * .55, z), cyl(k * q * 1.25, k * q * 1.25, k * .16, 16).translate(x, y + .35 + k * 1.2, z), pipe([new THREE.Vector3(x, y + .35 + k * 1.5, z), new THREE.Vector3(x * .8, y + .35 + k * 1.95, z * .8), new THREE.Vector3(0, y + .3 + k * 1.75, 0)], k * .1, 12)); }
  g.push(pipe([new THREE.Vector3(k * .5, y + .5, -k * .3), new THREE.Vector3(k * .75, y - .1, -k * .4), new THREE.Vector3(r * .62, h * .55, -r * .3), new THREE.Vector3(r * .82, h * .30, -r * .36)], k * .065, 20), pipe([new THREE.Vector3(-k * .5, y + .7, -k * .2), new THREE.Vector3(-k * .85, y + .2, -k * .3), new THREE.Vector3(-k * .3, y - .05, -k * .2)], k * .06, 14));
  return merge(g);
};

export function enginePositions(kind) {
  const out = [], ring = (n, r, off, type) => { for (let i = 0; i < n; i++) { const a = off + i * TAU / n; out.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, type }); } };
  if (kind === 'booster') { ring(3, .95, 0, 0); ring(10, 2.45, 0, 0); ring(20, 3.92, .1, 0); }
  else { ring(3, 1.0, Math.PI, 0); ring(3, 2.95, 0, 1); }
  return out;
}
// Lit throat discs, one instance per engine so any engine can be switched off
function engines(group, kind) {
  const pos = enginePositions(kind), rs = kind === 'booster' ? [.62] : [.66, 1.18], hs = kind === 'booster' ? [1.6] : [1.7, 3.1];
  rs.forEach((r, k) => {
    const list = pos.filter(p => p.type === k); for (const [g, m] of [[bellGeo(r, hs[k], k === 1), MAT.bell], [powerGeo(r, hs[k]), MAT.power]]) {
      const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => im.setMatrixAt(i, M4().makeRotationY(Math.atan2(p.x, p.z)).setPosition(p.x, 0, p.z))); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im); }
  });
  const glow = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(Math.PI / 2).translate(0, .45, 0), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), pos.length);
  pos.forEach((p, i) => { const r = rs[p.type] * .82; glow.setMatrixAt(i, M4().makeScale(r, 1, r).setPosition(p.x, 0, p.z)); glow.setColorAt(i, new THREE.Color(0, 0, 0)); });
  glow.frustumCulled = false; group.add(glow); const c = new THREE.Color();
  return { pos, set(lit, thr) { const s = new Set(lit); pos.forEach((p, i) => glow.setColorAt(i, s.has(i) ? c.setRGB(7 * thr + 1, 4.4 * thr + .5, 5.2 * thr + .5) : c.setRGB(.004, .004, .005))); glow.instanceColor.needsUpdate = true; } };
}
function gridFin() { // lattice shelf sticking out along +X; air passes through along Y
  const g = [], L = 7.0, w = 5.4, t = 1.15; g.push(box(L, t, .16, L / 2, 0, w / 2), box(L, t, .16, L / 2, 0, -w / 2), box(.2, t, w, L, 0, 0), box(.3, t * 1.2, w, .6, 0, 0));
  const s = 1.02; for (let k = -12; k <= 16; k++) for (const dir of [1, -1]) {
    // diagonal web clipped to the frame
    const pts = []; const c = k * s; for (const x of [.6, L]) { const z = dir * (x - c); if (Math.abs(z) <= w / 2) pts.push(P3(x, 0, z)); }
    for (const z of [-w / 2, w / 2]) { const x = c + dir * z; if (x > .6 && x < L) pts.push(P3(x, 0, z)); }
    if (pts.length >= 2) { const a = pts[0], b = pts[1], d = b.clone().sub(a), len = d.length(); if (len > .3) g.push(box(len, t * .82, .07).rotateY(-Math.atan2(d.z, d.x)).translate((a.x + b.x) / 2, 0, (a.z + b.z) / 2)); }
  }
  g.push(box(2.4, 1.0, 1.2, -.2, 0, 0)); return mergeGeometries(g.map(x => x.toNonIndexed()));
}
// half-round fairing with tapered ends, standing on the hull at the belly side
function chine(w, L, d) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 20, 24, true, -Math.PI / 2, Math.PI).translate(0, .5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) * L, e = Math.min(1, Math.min(y + .25, L - y + .05) / 2.4), k = Math.sqrt(Math.max(0, 1 - (1 - e) ** 2)), a = Math.atan2(p.getX(i), p.getZ(i)), c = Math.max(0, Math.cos(a)); p.setXYZ(i, Math.sin(a) * w / 2, y + 3, R - .12 + d * k * Math.pow(c, .55)); }
  g.computeVertexNormals(); return g;
}
export function buildBooster() {
  const G = new THREE.Group(), H = BOOSTER_H, top = 68.4;
  mesh(new THREE.CylinderGeometry(R, R, top - .6, 128, 1, true).translate(0, (top + .6) / 2, 0), MAT.steelB, G);
  mesh(merge([cyl(R + .05, R + .07, .5, 96, true).translate(0, .75, 0), new THREE.TorusGeometry(R + .03, .07, 8, 96).rotateX(Math.PI / 2).translate(0, .52, 0), new THREE.TorusGeometry(R + .02, .045, 6, 96).rotateX(Math.PI / 2).translate(0, 3.66, 0)]), MAT.plain, G); // engine skirt rim
  mesh(new THREE.CylinderGeometry(R - .06, R - .06, 3.2, 72, 1, true).translate(0, 2.1, 0), MAT.dark, G).material.side = THREE.DoubleSide;
  mesh(new THREE.CircleGeometry(R, 48).rotateX(Math.PI / 2).translate(0, 3.1, 0), MAT.dark, G);
  mesh(new THREE.SphereGeometry(R, 48, 16, 0, TAU, 0, Math.PI / 2).scale(1, .62, 1).translate(0, top - .6, 0), MAT.plain, G);
  // integrated hot-stage ring: open truss
  const tr = []; for (let i = 0; i < 24; i++) { const a = i * TAU / 24, b = (i + 1) * TAU / 24, m = (a + b) / 2, c = (q, y) => P3(Math.sin(q) * (R - .12), y, Math.cos(q) * (R - .12)); tr.push(beam(c(a, top), c(m, H - .5), .26), beam(c(m, H - .5), c(b, top), .26)); }
  mesh(mergeGeometries(tr), MAT.plain, G);
  for (const [y, h] of [[H - .3, .6], [top, .5]]) mesh(new THREE.CylinderGeometry(R, R, h, 72, 1, true).translate(0, y, 0), MAT.plain, G).material.side = THREE.DoubleSide;
  // four chines along the methane... lower tank, plus raceway
  const ch = []; for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; ch.push(chine(1.7, 27, .72).rotateY(a)); }
  ch.push(chine(.7, 34, .24).translate(0, 26, 0).rotateY(Math.PI)); mesh(merge(ch), MAT.steelB, G);
  // brackets, feed line, umbilical plate, vents
  const bits = []; for (let y = 34; y < 62; y += 1.83) bits.push(box(.95, .09, .32, 0, y, -R - .12)); for (const a of [.5, -.5, 2.2, -2.2]) bits.push(cyl(.07, .07, 26, 8).translate(0, 48, R + .09).rotateY(a), ...[36, 40, 44, 48, 52, 56, 60].map(y => box(.26, .1, .2, 0, y, R + .07).rotateY(a)));
  bits.push(box(2.0, 1.5, .22, 0, 3.6, -R - .06), box(.5, .9, .34, -.5, 3.6, -R - .12), box(.5, .9, .34, .5, 3.6, -R - .12)); for (let i = 0; i < 8; i++) bits.push(cyl(.16, .22, .3, 14).rotateX(Math.PI / 2).translate(0, 66.6, R + .1).rotateY(.39 + i * TAU / 8)); mesh(merge(bits), MAT.plain, G);
  const fg = gridFin(), fins = []; [0, Math.PI / 2, Math.PI].forEach(a => { const f = new THREE.Group(); f.rotation.y = a; f.position.y = 60.5; const m = mesh(fg, MAT.fin, f); m.position.x = R; G.add(f); fins.push(m); });
  const pins = []; for (const x of [1, -1]) pins.push(box(.16, 2.2, 1.7, x * (R + .05), 58.7, 0), cyl(.34, .42, 1.1, 20).rotateZ(Math.PI / 2).translate(x * (R + .5), 58.6, 0), new THREE.SphereGeometry(.36, 16, 10).translate(x * (R + 1.05), 58.6, 0)); [0, Math.PI / 2, Math.PI].forEach(a => pins.push(cyl(.75, .75, 1.7, 24).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(R - .25, 60.5, 0).rotateY(a), box(.12, 2.6, 2.6, R + .02, 60.5, 0).rotateY(a))); mesh(merge(pins), MAT.dark, G);
  const eng = new THREE.Group(); G.add(eng);
  return { group: G, fins, engines: engines(eng, 'booster'), height: H };
}
function flapGeo(pts, th) { // rounded leading edge, thinner toward the tip
  const s = new THREE.Shape(new THREE.SplineCurve(pts.slice(1, -1).map(p => new THREE.Vector2(...p))).getPoints(40)); s.lineTo(...pts.at(-1)); s.lineTo(...pts[0]);
  const g = new THREE.ExtrudeGeometry(s, { depth: th * .3, bevelEnabled: true, bevelThickness: th * .35, bevelSize: th * .5, bevelSegments: 6, bevelOffset: -th * .25, curveSegments: 6 }).translate(0, 0, -th * .15), p = g.attributes.position, xm = Math.max(...pts.map(q => q[0]));
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - .45 * Math.max(0, p.getX(i) / xm))); g.computeVertexNormals(); return g;
}
export function buildShip() {
  const G = new THREE.Group(), lathe = (n, a, len) => { const g = new THREE.LatheGeometry(PROFILE.map(p => new THREE.Vector2(p[0], p[1])), n, a, len), u = g.attributes.uv, m = PROFILE.length; for (let i = 0; i < u.count; i++) u.setY(i, PROFILE[i % m][2]); return g; };
  // one skin: the shader decides tile by tile where the heat shield ends, which gives the stepped edge of the real vehicle
  mesh(lathe(144, 0, TAU), MAT.tile, G); const half = Math.PI * .535, tileMesh = { geometry: lathe(52, -half, 2 * half) };
  mesh(new THREE.CylinderGeometry(R - .05, R - .05, 3.9, 72, 1, true).translate(0, 1.95, 0), MAT.dark, G).material.side = THREE.DoubleSide;
  mesh(new THREE.CircleGeometry(R, 48).rotateX(Math.PI / 2).translate(0, 3.7, 0), MAT.dark, G); mesh(new THREE.TorusGeometry(R - .01, .055, 8, 96).rotateX(Math.PI / 2).translate(0, .03, 0), MAT.plain, G);
  // flaps: pivot groups on the body sides, hinge axis along Y
  const aft = flapGeo([[0, 0], [2.6, .02], [5.0, .28], [5.75, .95], [5.85, 2.4], [5.72, 7.2], [4.9, 9.9], [2.6, 14.2], [0, 15.8]], .62), fwd = flapGeo([[0, 0], [1.9, .3], [3.55, .78], [3.98, 1.5], [3.9, 2.7], [3.4, 5.1], [2.3, 7.2], [.9, 8.6], [0, 8.9]], .5), flaps = [];
  for (const [g, y, ang] of [[aft, 1.6, 0], [fwd, 38.2, .34]]) for (const sgn of [1, -1]) {
    const up = y > 30, piv = new THREE.Group(), a = Math.PI / 2 + ang, rr = (up ? noseR(y + 1.6) : R) - .15; piv.position.set(sgn * Math.sin(a) * rr, y, Math.cos(a) * rr); const lean = new THREE.Group(); lean.rotation.z = sgn * (up ? .17 : 0); piv.add(lean); G.add(piv);
    const hinge = new THREE.Group(); lean.add(hinge); if (sgn < 0) hinge.scale.x = -1; const blade = new THREE.Group(); hinge.add(blade); mesh(g, MAT.tileFlap, blade);
    // hinge fairing: long tapered pod, tiled on the belly side
    const L = up ? 9.3 : 16.6, rb = up ? .5 : .66, fp = []; for (let i = 0; i <= 28; i++) { const s = i / 28; fp.push(new THREE.Vector2(Math.max(.01, rb * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, s < .12 ? s / .24 : s > .8 ? .5 + (s - .8) / .4 : .5))), .6)), s * L)); }
    mesh(new THREE.LatheGeometry(fp, 28).translate(0, up ? -.2 : -.7, 0), MAT.tileFlap, hinge);
    const lug = []; for (let k = 0; k < (up ? 3 : 5); k++) lug.push(cyl(rb * .62, rb * .62, .34, 16).translate(.18, (up ? 1.4 : 1.6) + k * (up ? 2.5 : 2.9), -.16)); mesh(merge(lug), MAT.plain, hinge);
    flaps.push({ blade, aft: !up, sgn });
  }
  // dispenser slot on the leeward side, just below the nose
  const slot = mesh(new THREE.CylinderGeometry(R + .03, R + .03, 1.0, 24, 1, true, Math.PI - .84, 1.68).translate(0, 33.2, 0), MAT.slot, G);
  const door = mesh(new THREE.CylinderGeometry(R + .06, R + .06, 1.2, 32, 1, true, Math.PI - .87, 1.74).translate(0, 33.2, 0), MAT.plain, G);
  { const fr = []; for (const y of [32.56, 33.84]) fr.push(new THREE.TorusGeometry(R + .03, .05, 6, 40, 1.8).rotateZ(-.9).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, y, 0)); for (const s of [1, -1]) fr.push(box(.1, 1.3, .1, 0, 33.2, R + .04).rotateY(Math.PI + s * .9)); mesh(merge(fr), MAT.plain, G); }
  // leeward fittings: cable raceways, brackets, docking ports, vents, thrusters, antennas, catch pins, umbilical plate
  const L = Math.PI, bits = [], dk = [];
  for (const s of [1, -1]) { bits.push(chine(.42, 27, .17).rotateY(L + s * .42)); for (let y = 5; y < 29; y += 1.83) bits.push(box(.62, .08, .2, 0, y, R + .05).rotateY(L + s * .42)); bits.push(cyl(.045, .045, 24, 8).translate(0, 16, R + .07).rotateY(L + s * .62)); }
  for (const [a, y] of [[.26, 9], [-.26, 9], [.26, 25.5], [-.26, 25.5]]) { bits.push(new THREE.TorusGeometry(.42, .07, 8, 28).translate(0, y, R + .09).rotateY(L + a), cyl(.5, .62, .16, 28).rotateX(Math.PI / 2).translate(0, y, R + .02).rotateY(L + a)); dk.push(cyl(.4, .12, .5, 24).rotateX(Math.PI / 2).translate(0, y, R + .12 - .24).rotateY(L + a), cyl(.36, .36, .03, 24).rotateX(Math.PI / 2).translate(0, y, R + .115).rotateY(L + a)); }
  for (const s of [1, -1]) {
    bits.push(box(.16, 2.0, 1.5, s * (R + .03), 35.2, -.5), cyl(.3, .4, .7, 20).rotateZ(Math.PI / 2).translate(s * (R + .3), 35.2, -.5), new THREE.SphereGeometry(.32, 16, 10).translate(s * (R + .68), 35.2, -.5));
    for (const y of [2.4, 30.9]) for (const k of [-.05, .05]) dk.push(cyl(.10, .15, .22, 14).rotateX(Math.PI / 2).translate(0, y, R + .08).rotateY(L + s * 1.02 + k)); bits.push(box(1.1, .5, .12, 0, 2.4, R + .02).rotateY(L + s * 1.02), box(1.1, .5, .12, 0, 30.9, R + .02).rotateY(L + s * 1.02));
  }
  bits.push(box(1.7, 1.3, .16, 0, 2.5, R + .03).rotateY(L)); dk.push(box(.46, .7, .3, -.42, 2.5, R + .05).rotateY(L), box(.46, .7, .3, .42, 2.5, R + .05).rotateY(L));
  for (const [a, y] of [[.13, 40.2], [-.13, 40.2], [.14, 42.4], [-.14, 42.4]]) { const r = noseR(y), sl = Math.atan2(noseR(y - .5) - noseR(y + .5), 1); dk.push(box(.78, 1.5, .07, 0, 0, 0).rotateX(-sl).translate(0, y, r + .05).rotateY(L + a)); }
  mesh(merge(bits), MAT.plain, G); mesh(merge(dk), MAT.dark, G);
  const eng = new THREE.Group(); G.add(eng);
  return { group: G, flaps, door, slot, tileMesh, engines: engines(eng, 'ship'), height: SHIP_H, setFlaps(f, a, d = 0) { for (const p of flaps) p.blade.rotation.y = (p.aft ? a : f) + d * p.sgn * (p.aft ? 1 : -1); } };
}
export function buildSats(n) { // flat-packed V3 satellite: long plate with a folded array and antenna panels
  const g = mergeGeometries([box(7, .22, 3, 0, 0, 0), box(3.2, .1, 2.8, -1.6, .17, 0), box(2.2, .14, 2.6, 2.2, -.17, 0), box(.3, .34, 3.02, .2, 0, 0)]);
  const im = new THREE.InstancedMesh(g, MAT.sat, n); im.castShadow = true; im.frustumCulled = false; return im;
}
// ---------- Launch site. Origin = Pad 2 mount centre at ground level; x east, y up, z south.
function lattice(H, w, seg, col, br) {
  const g = [], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * w / 2, z * w / 2]);
  c.forEach(([x, z]) => g.push(box(col, H, col, x, H / 2, z)));
  const n = Math.round(H / seg); for (let i = 0; i < n; i++) { const y0 = i * H / n, y1 = (i + 1) * H / n; for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; g.push(beam(P3(a[0], y1, a[1]), P3(b[0], y1, b[1]), br), beam(P3(a[0], y0, a[1]), P3(b[0], y1, b[1]), br * .7), beam(P3(b[0], y0, b[1]), P3(a[0], y1, a[1]), br * .7)); } }
  return mergeGeometries(g);
}
function armGeo(L, side) { // truss reaching +x, catch rail on the inner side
  const g = [], h = 4.2, d = 2.6, n = 7, o = side * d; for (const [y, z] of [[0, 0], [h, 0], [0, o], [h, o]]) g.push(beam(P3(0, y, z), P3(L, y * (1) + (y ? -.9 : 0), z), .5));
  for (let i = 0; i < n; i++) { const x0 = i * L / n, x1 = (i + 1) * L / n, k = 1 - .9 / h * ((x0 + x1) / 2 / L); for (const z of [0, o]) g.push(beam(P3(x0, 0, z), P3(x1, h * k, z), .28), beam(P3(x1, 0, z), P3(x1, h * k, z), .28)); g.push(beam(P3(x0, h * k, 0), P3(x1, h * k, o), .24), beam(P3(x0, 0, o), P3(x1, 0, 0), .24)); }
  g.push(box(L * .62, .7, .8, L * .66, h - .1, -side * .3)); return mergeGeometries(g);
}
export const TOWER_X = -27;
export function buildSite() {
  const S = new THREE.Group(), T = new THREE.Group(); T.position.x = TOWER_X; S.add(T);
  mesh(lattice(140, 11, 9.3, 1.1, .55), MAT.tower, T); mesh(box(12, 6, 12, 0, 3, 0), MAT.concrete, T);
  { const g = [lattice(138, 3.4, 4.6, .3, .16)], n = 15; for (let i = 1; i < n; i++) { const y = i * 140 / n; g.push(box(3.4, .22, 10.6, -3.6, y, 0), box(7, .22, 3, 1.7, y, -3.8), box(7, .22, 3, 1.7, y, 3.8)); for (const z of [-5.35, 5.35]) g.push(box(10.6, .07, .07, 0, y + 1.1, z), box(10.6, .07, .07, 0, y + .6, z)); } for (let i = 0; i < 7; i++) g.push(cyl(i % 3 ? .16 : .3, i % 3 ? .16 : .3, 134, 10).translate(-6.2, 70, -3.6 + i * 1.1)); mesh(merge(g), MAT.tower, T); } mesh(box(4, 5, 4, 0, 142.5, 0), MAT.tower, T); mesh(new THREE.CylinderGeometry(.12, .3, 14, 8).translate(0, 151, 0), MAT.tower, T);
  const carriage = new THREE.Group(); T.add(carriage); mesh(mergeGeometries([box(1.6, 9, 14, 6.6, 2, 0), box(13, 1.2, 1.2, 0, 5.6, 7), box(13, 1.2, 1.2, 0, 5.6, -7), box(13, 1.2, 1.2, 0, -1.6, 7), box(13, 1.2, 1.2, 0, -1.6, -7)]), MAT.arm, carriage);
  const arms = [1, -1].map(s => { const p = new THREE.Group(); p.position.set(7.4, 0, s * 6.2); mesh(armGeo(30, s), MAT.arm, p); carriage.add(p); return p; });
  // quick-disconnect arm for the ship
  const qd = new THREE.Group(); qd.position.set(5, 95, -6); mesh(mergeGeometries([beam(P3(0, 0, 0), P3(16, 0, 0), .5), beam(P3(0, 3, 0), P3(16, 2, 0), .5), beam(P3(0, 0, 2), P3(16, 0, 2), .5), ...[0, 4, 8, 12].map(x => beam(P3(x, 0, 0), P3(x + 4, 2.7, 0), .3)), box(1.4, 3.4, 3, 16, 1, 1)]), MAT.arm, qd); T.add(qd);
  // launch mount over the flame trench (trench runs north-south)
  const mount = [box(5, 15, 5, 9.5, 7.5, 9.5), box(5, 15, 5, -9.5, 7.5, 9.5), box(5, 15, 5, 9.5, 7.5, -9.5), box(5, 15, 5, -9.5, 7.5, -9.5), box(24, 4, 5.5, 0, 16.6, 9.4), box(24, 4, 5.5, 0, 16.6, -9.4), box(5.5, 4, 14, 9.4, 16.6, 0), box(5.5, 4, 14, -9.4, 16.6, 0), box(9, 10, 6, 17, 5, -8)];
  mesh(mergeGeometries(mount), MAT.arm, S); const ring = mesh(new THREE.TorusGeometry(5.6, .55, 8, 40).rotateX(Math.PI / 2).translate(0, 18.9, 0), MAT.dark, S); ring.castShadow = false;
  const clamps = []; for (let i = 0; i < 20; i++) clamps.push(box(.6, 1.6, 1.2, 0, 19.2, 5.5).rotateY(i * TAU / 20)); mesh(mergeGeometries(clamps), MAT.dark, S);
  // concrete apron, outline traced from the launch-day satellite image; the photo layer below carries the same shape
  const AP = [[-114, -162], [-58, -164], [58, -151], [131, -139], [134, -84], [110, -30], [62, 4], [26, 46], [-26, 48], [-78, 24], [-100, -90]], SZ = 256, X0 = -118, Z0 = -186;
  const apron = canvas(2048, 2048, (g, W) => {
    const k = W / SZ, px = x => (x - X0) * k, pz = z => (z - Z0) * k; g.fillStyle = '#d0ccc1'; g.fillRect(0, 0, W, W);
    const cloud = (n, a, dark) => { const c = canvas(n, n, (q) => { const d = q.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = rnd(); d.data.set(dark ? [58, 54, 48, v * 255 * a] : [v * 255, v * 252, v * 244, 255 * a], i * 4); } q.putImageData(d, 0, 0); }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, W); };
    for (let i = Math.floor(X0 / 6); i <= (X0 + SZ) / 6; i++) for (let j = Math.floor(Z0 / 6); j <= (Z0 + SZ) / 6; j++) { const v = rnd(); g.fillStyle = v > .5 ? `rgba(228,224,214,${(v - .5) * .34})` : `rgba(70,66,60,${(.5 - v) * .30})`; g.fillRect(px(i * 6), pz(j * 6), 6 * k, 6 * k); }
    cloud(14, .16); cloud(46, .13, 1); cloud(170, .10); cloud(700, .10, 1);
    g.strokeStyle = 'rgba(56,52,46,.55)'; g.lineWidth = 1; for (let i = Math.floor(X0 / 6); i <= (X0 + SZ) / 6; i++) { g.beginPath(); g.moveTo(px(i * 6), 0); g.lineTo(px(i * 6), W); g.stroke(); } for (let j = Math.floor(Z0 / 6); j <= (Z0 + SZ) / 6; j++) { g.beginPath(); g.moveTo(0, pz(j * 6)); g.lineTo(W, pz(j * 6)); g.stroke(); }
    g.lineWidth = .9; for (let i = 0; i < 150; i++) { let x = rnd() * W, y = rnd() * W, a = rnd() * TAU; g.strokeStyle = `rgba(48,44,40,${.15 + rnd() * .35})`; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 9; s++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * W, r = 5 + rnd() * 26, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(40,36,32,${.10 + rnd() * .3})`); q.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 26; i++) { const x = px(-90 + rnd() * 190), y = pz(-140 + rnd() * 130), a = (rnd() - .5) * .5 + (rnd() > .5 ? 1.57 : 0), l = 160 + rnd() * 420; g.strokeStyle = `rgba(34,32,30,${.05 + rnd() * .10})`; g.lineWidth = 3.4; for (const o of [-8, 8]) { g.beginPath(); g.moveTo(x - Math.sin(a) * o, y + Math.cos(a) * o); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 30, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
    const s = g.createRadialGradient(px(0), pz(0), 30, px(0), pz(0), 62 * k); s.addColorStop(0, 'rgba(48,42,37,.72)'); s.addColorStop(.3, 'rgba(62,52,44,.46)'); s.addColorStop(1, 'rgba(90,80,70,0)'); g.fillStyle = s; g.fillRect(0, 0, W, W);
    for (const [x, z, rx, rz] of [[-8, -94, 13, 25], [54, -110, 15, 17]]) { g.beginPath(); g.ellipse(px(x), pz(z), rx * k, rz * k, 0, 0, TAU); g.fillStyle = '#2d3833'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#bdb9af'; g.stroke(); }
    // sand blown in from the edge
    g.lineJoin = 'round'; for (const [w, a] of [[92, .10], [56, .14], [28, .20], [10, .30]]) { g.beginPath(); AP.forEach(([x, z]) => g.lineTo(px(x), pz(z))); g.closePath(); g.lineWidth = w; g.strokeStyle = `rgba(166,152,134,${a})`; g.stroke(); }
  });
  const flat = (pts, y) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, (p.getX(i) - X0) / SZ, 1 - (p.getZ(i) - Z0) / SZ); return g; };
  const deck = mesh(flat(AP, .3), new THREE.MeshStandardMaterial({ map: tex(apron), roughness: .95 }), S); deck.castShadow = false;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2).translate(0, .15, 0), new THREE.ShadowMaterial({ transparent: true, opacity: .5 })); shade.receiveShadow = true; shade.renderOrder = -40; S.add(shade);
  const trench = mesh(new THREE.PlaneGeometry(17, 96).rotateX(-Math.PI / 2).translate(0, .4, -8), new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 1 }), S); trench.castShadow = false;
  mesh(merge([box(1.5, 2.2, 96, 9.2, 1.1, -8), box(1.5, 2.2, 96, -9.2, 1.1, -8)]), MAT.concrete, S);
  // propellant farm on the bright strip east of the pad: horizontal vessels on saddles, header pipes, a few sheds
  const tk = [], sd = [], row = (x, n, z, L, r = 2) => { for (let i = 0; i < n; i++) { const X = x + i * (2 * r + 1.4); tk.push(new THREE.CapsuleGeometry(r, L, 8, 24).rotateX(Math.PI / 2).translate(X, r + 1.5, z)); for (const o of [-.34, .34]) sd.push(box(r * 1.5, 1.9, .7, X, .95, z + o * L)); for (const o of [-.3, 0, .3]) tk.push(new THREE.TorusGeometry(r + .02, .05, 6, 24).translate(X, r + 1.5, z + o * L)); sd.push(cyl(.16, .16, 3, 8).translate(X, 1.6, z + L * .5 + r + .6)); } sd.push(cyl(.28, .28, n * (2 * r + 1.4), 10).rotateZ(Math.PI / 2).translate(x + (n - 1) * (r + .7), 2.6, z + L * .5 + r + .6)); };
  row(170, 8, -58, 26); row(222, 5, -50, 28, 2.4); row(262, 6, -44, 26); row(306, 9, -34, 30); row(384, 7, -30, 24, 2.3);
  mesh(merge(tk), MAT.tank, S); mesh(merge(sd), MAT.arm, S);
  mesh(merge([box(26, 6, 12, 214, 3, -104), box(14, 4, 9, 158, 2, -112), box(34, 5, 9, 330, 2.5, -78), box(9, 3.2, 14, -70, 1.6, -118), box(12.2, 2.6, 2.4, -52, 1.3, -132), box(12.2, 2.6, 2.4, -52, 1.3, -128.4), box(2.4, 2.6, 12.2, 92, 1.3, -96)]), MAT.tank, S);
  for (const [x, z] of [[-88, -60], [-70, 14], [96, -60], [60, -146], [-60, -152]]) mesh(merge([cyl(.18, .34, 32, 10).translate(x, 16, z), box(3.4, .9, .5, x, 32, z)]), MAT.tower, S);
  // Pad 1 tower in the distance, position read from its shadow in the Sentinel-2 image
  const T1 = mesh(lattice(140, 11, 14, 1.3, .7), MAT.tower, S); T1.position.set(301, 0, 46);
  // arms: spread = opening half-angle, y = height of the catch rail
  return { group: S, tower: T, qd, shade, setArms(y, spread) { carriage.position.y = y - 4; arms[0].rotation.y = -spread; arms[1].rotation.y = spread; } };
}
