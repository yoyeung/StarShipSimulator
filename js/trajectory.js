// Time -> vehicle state, all in Earth-fixed metres (ECEF, z = north pole).
import * as THREE from 'three';
export const MU = 3.986004418e14, RE = 6378137, W = 7.2921159e-5, J2 = 1.08262668e-3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = s => (s = Math.min(1, Math.max(0, s)), s * s * (3 - 2 * s));
export const LAT = 25.99667 * Math.PI / 180, LON = -97.1577 * Math.PI / 180;
export const SITE = V(Math.cos(LAT) * Math.cos(LON), Math.cos(LAT) * Math.sin(LON), Math.sin(LAT)).multiplyScalar(RE);
export function enu(p) {
  const u = p.clone().normalize(), e = V(-u.y, u.x, 0).normalize();
  return { e, n: u.clone().cross(e), u };
}
export const FRAME = enu(SITE);

let D;
export async function loadTrajectory(url) { D = await (await fetch(url)).json(); return D; }
export const raw = () => D;

function orbitECI(el, t) { // Kepler + secular J2, same formulas as the offline solver
  const { a, e, i } = el, dt = t - el.t0, n = Math.sqrt(MU / a ** 3), p = a * (1 - e * e), k = 1.5 * J2 * (RE / p) ** 2 * n;
  const O = el.O - k * Math.cos(i) * dt, w = el.w + k * (2 - 2.5 * Math.sin(i) ** 2) * dt;
  const M = el.M + (n + k * Math.sqrt(1 - e * e) * (1 - 1.5 * Math.sin(i) ** 2)) * dt;
  let E = M; for (let j = 0; j < 8; j++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i);
  const P = V(cw * cO - sw * ci * sO, cw * sO + sw * ci * cO, sw * si), Q = V(-sw * cO - cw * ci * sO, -sw * sO + cw * ci * cO, cw * si);
  const b = Math.sqrt(1 - e * e), cE = Math.cos(E), sE = Math.sin(E), f = a * n / (1 - e * cE);
  return { r: P.clone().multiplyScalar(a * (cE - e)).addScaledVector(Q, a * b * sE), v: P.multiplyScalar(-f * sE).addScaledVector(Q, f * b * cE) };
}
const rotZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(c * v.x - s * v.y, s * v.x + c * v.y, v.z); };
function orbitECEF(el, t) {
  const { r, v } = orbitECI(el, t), R = rotZ(r, -W * t), U = rotZ(v, -W * t);
  return { r: R, v: U.add(V(W * R.y, -W * R.x, 0)) };
}
function sample(A, t) {
  let lo = 0, hi = A.length - 1;
  if (t <= A[0][0]) hi = 1; else if (t >= A[hi][0]) lo = hi - 1; else while (hi - lo > 1) { const m = (lo + hi) >> 1; A[m][0] <= t ? lo = m : hi = m; }
  hi = lo + 1;
  const a = A[lo], b = A[hi], h = b[0] - a[0], s = Math.min(1, Math.max(0, (t - a[0]) / h));
  // cubic Hermite on position, tangents by finite difference
  const p = A[Math.max(0, lo - 1)], q = A[Math.min(A.length - 1, hi + 1)], out = [];
  for (let k = 1; k < 4; k++) {
    const ma = lo ? (b[k] - p[k]) / (b[0] - p[0]) : (b[k] - a[k]) / h, mb = hi < A.length - 1 ? (q[k] - a[k]) / (q[0] - a[0]) : (b[k] - a[k]) / h;
    const s2 = s * s, s3 = s2 * s; out.push((2 * s3 - 3 * s2 + 1) * a[k] + (s3 - 2 * s2 + s) * h * ma + (3 * s2 - 2 * s3) * b[k] + (s3 - s2) * h * mb);
  }
  const L = k => a[k] + (b[k] - a[k]) * s;
  return { r: V(...out), nose: V(L(4), L(5), L(6)).normalize(), belly: V(L(7), L(8), L(9)).normalize(), h: L(10), v: L(11), mach: L(12), q: L(13), g: L(14), thr: L(15), prop: L(16) };
}
// attitude expressed in the local orbital frame so it can be blended while coasting
function basis(r, v) { const u = r.clone().normalize(), w = v.clone().cross(u).normalize(), f = u.clone().cross(w); return { f, u, w }; }
const toL = (B, x) => V(x.dot(B.f), x.dot(B.u), x.dot(B.w));
const fromL = (B, x) => B.f.clone().multiplyScalar(x.x).addScaledVector(B.u, x.y).addScaledVector(B.w, x.z);
function quatL(n, b) { const y = n.clone().normalize(), z = b.clone().addScaledVector(y, -b.dot(y)).normalize(), x = y.clone().cross(z); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
let keys; // [time, quaternion in local orbital frame]
function rowL(A, i, el) { const a = A[i], s = sample(A, a[0]), o = orbitECEF(el, a[0]), B = basis(o.r, o.v); return quatL(toL(B, s.nose), toL(B, s.belly)); }
function buildKeys() {
  const pro = quatL(V(1, 0, 0), V(0, -1, 0)), retro = quatL(V(-1, 0, 0), V(0, -1, 0));
  const side = quatL(V(1, 0, 0), V(0, -.94, .34));
  keys = [[488, rowL(D.ship1, D.ship1.length - 1, D.el0)], [700, pro], [1480, pro], [1556, rowL(D.ship2, 0, D.el0)], [1576, rowL(D.ship2, D.ship2.length - 1, D.el1)], [1660, pro], [1900, pro], [2060, side], [4560, side], [5200, pro], [77200, pro], [77560, retro], [77760, retro], [78700, rowL(D.ship4, 0, D.el2)], [79801, rowL(D.ship4, 0, D.el2)]];
}
const orbitEl = t => t < 1576 ? D.el0 : t < 77737 ? D.el1 : D.el2;
export function shipState(t) {
  if (!keys) buildKeys();
  if (t < 140) { // riding on the booster
    const s = boosterState(t); s.r.addScaledVector(s.nose, 72.3); s.prop = 1600; s.attached = true; return s;
  }
  if (t <= 488) {
    const s = sample(D.ship1, t);
    if (t < 162) { const b = sample(D.booster, 139.9), k = smooth((t - 140) / 22); s.nose = b.nose.lerp(s.nose, k).normalize(); }
    return s;
  }
  if (t >= 79801) return sample(D.ship4, t);
  if (t > 1556 && t < 1576) { const s = sample(D.ship2, t); return s; }
  if (t > 77727 && t < 77737) return sample(D.ship3, t);
  const o = orbitECEF(orbitEl(t), t), B = basis(o.r, o.v);
  let i = 1; while (i < keys.length - 1 && keys[i][0] < t) i++;
  const q = keys[i - 1][1].clone().slerp(keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  const prop = t < 1576 ? D.ship1.at(-1)[16] : t < 77737 ? D.ship3[0][16] : D.ship4[0][16];
  return { r: o.r, nose: fromL(B, V(0, 1, 0).applyQuaternion(q)), belly: fromL(B, V(0, 0, 1).applyQuaternion(q)), h: o.r.length() - RE, v: o.v.length(), mach: 0, q: 0, g: 0, thr: 0, prop, vel: o.v };
}
export const boosterState = t => sample(D.booster, Math.min(389, Math.max(0, t)));
export function velocity(fn, t) { const a = fn(t - .25).r, b = fn(t + .25).r; return b.sub(a).multiplyScalar(2); }
// Closed orbit ring as it looks in inertial space right now, rotated into the Earth-fixed frame.
export function orbitRing(t, n, out) {
  const el = orbitEl(Math.max(489, t)), P = 2 * Math.PI * Math.sqrt(el.a ** 3 / MU);
  for (let i = 0; i <= n; i++) { const r = rotZ(orbitECI({ ...el }, t - P / 2 + P * i / n).r, -W * t); out[i] = r; }
  return out;
}
export const orbitsDone = t => t < 1576 ? 0 : (Math.min(t, 79801) - 1576) / 5393;
export const latlon = r => [Math.asin(r.z / r.length()) * 180 / Math.PI, Math.atan2(r.y, r.x) * 180 / Math.PI];
export function sunDir(t, T0) { // low-precision solar position, Earth-fixed
  const d = (T0 + t * 1000) / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * Math.PI / 180, L = 280.459 + .98564736 * d;
  const l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * Math.PI / 180, e = 23.437 * Math.PI / 180;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const gmst = (280.46062 + 360.98564737 * d) * Math.PI / 180, a = ra - gmst;
  return V(Math.cos(dec) * Math.cos(a), Math.cos(dec) * Math.sin(a), Math.sin(dec));
}
