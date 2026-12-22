// 절차적 뼈대: 채널(각도·손 위치 등 스칼라) 자세 → 2본 IK → 뼈 행렬. 모든 자세가 여기 한 곳에서만 풀리므로 관절 한계가 언제나 지켜진다.
import * as T from 'three';
import { TAU, D2R } from './model-geo.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, damp = (r, dt) => 1 - Math.exp(-r * dt);
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, wrap = a => a > Math.PI || a < -Math.PI ? a - TAU * Math.floor((a + Math.PI) / TAU) : a;
export const LIMIT = { elbowMin: 34, elbowMax: 167, kneeMin: 36, kneeMax: 171 };
const reach = (a, b, deg) => Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(deg * D2R));

// ── 채널 ──
export const NAMES = 'tw pi ro hy hp hr hx hh hz bp rx ry rz lx ly lz ba be br ca ce cr g2 er el hw hn flx flz fly frx frz fry fw sk jw k1 k2 pr pl yo'.split(' ');
export const C = {}; NAMES.forEach((n, i) => C[n] = i);
export const NC = NAMES.length;
const ANG = new Set('tw pi ro hy hp hr bp ba be br ca ce cr er el hw hn pr pl yo'.split(' ')), WRAP = NAMES.map(n => ['bp', 'ba', 'ca', 'yo', 'br', 'cr'].includes(n));
const LOWER = ['hy', 'hx', 'hz', 'flx', 'flz', 'fly', 'frx', 'frz', 'fry'].map(n => C[n]);
/** 짧은 표기를 채널로: {R:[x,y,z], L:[..], B:[az,el,roll], C:[..], F:[lx,lz,rx,rz], tw:30 ...} (각도는 도) */
export function pose(o, base) {
  const p = base ? base.slice() : new Float32Array(NC), m = new Uint8Array(NC), set = (n, v) => { p[C[n]] = ANG.has(n) ? v * D2R : v; m[C[n]] = 1; };
  for (const k in o) { const v = o[k]; if (k === 'R') { set('rx', v[0]); set('ry', v[1]); set('rz', v[2]); } else if (k === 'L') { set('lx', v[0]); set('ly', v[1]); set('lz', v[2]); } else if (k === 'B') { set('ba', v[0]); set('be', v[1]); set('br', v[2] || 0); } else if (k === 'C') { set('ca', v[0]); set('ce', v[1]); set('cr', v[2] || 0); } else if (k === 'F') { set('flx', v[0]); set('flz', v[1]); set('frx', v[2]); set('frz', v[3]); } else if (k in C) set(k, v); else if (k !== 'e') throw new Error('채널? ' + k); }
  return { p, m };
}
/** 클립: keys [[t, {...}], ...]. 채널별 단조 3차 보간이라 키 범위를 절대 벗어나지 않는다 */
export function clip(keys, o = {}) {
  const n = keys.length, T0 = new Float32Array(n), val = new Float32Array(n * NC), use = []; const P = keys.map(k => pose(k[1])); keys.forEach((k, i) => T0[i] = k[0]);
  for (let c = 0; c < NC; c++) { let f = -1; for (let i = 0; i < n; i++) if (P[i].m[c]) { f = i; break; } if (f < 0) continue; use.push(c); let v = P[f].p[c]; for (let i = 0; i < n; i++) { if (P[i].m[c]) v = P[i].p[c]; val[i * NC + c] = v; } }
  const tan = new Float32Array(n * NC);
  for (const c of use) for (let i = 0; i < n; i++) { let a, b, ha, hb; if (i === 0 || i === n - 1) { if (!o.loop || n < 3) continue; ha = T0[n - 1] - T0[n - 2]; hb = T0[1] - T0[0]; a = (val[(n - 1) * NC + c] - val[(n - 2) * NC + c]) / ha; b = (val[NC + c] - val[c]) / hb; } else { ha = T0[i] - T0[i - 1]; hb = T0[i + 1] - T0[i]; a = (val[i * NC + c] - val[(i - 1) * NC + c]) / ha; b = (val[(i + 1) * NC + c] - val[i * NC + c]) / hb; } if (a * b <= 0) continue; const w1 = 2 * hb + ha, w2 = hb + 2 * ha; tan[i * NC + c] = (w1 + w2) / (w1 / a + w2 / b); }
  return { T0, val, tan, use, n, hit: o.hit, air: o.air, add: o.add, legs: o.legs, stab: o.stab };
}
export function sample(cl, t, out) {
  const { T0, val, tan, use, n } = cl; let i = 0; while (i < n - 2 && t >= T0[i + 1]) i++; const h = T0[i + 1] - T0[i], u = clamp((t - T0[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = -2 * u3 + 3 * u2, d = (u3 - u2) * h, p = i * NC, q = p + NC;
  for (let k = 0; k < use.length; k++) { const j = use[k]; out[j] = a * val[p + j] + b * tan[p + j] + c * val[q + j] + d * tan[q + j]; }
}

// ── 관절 ──
export class Limb {
  constructor(a, b, lo, hi) { this.a = a; this.b = b; this.min = reach(a, b, lo); this.max = reach(a, b, hi); this.root = V(); this.mid = V(); this.end = V(); this.bend = V(0, 0, 1); this.lb = V(0, 0, 0); this.ax = V(1, 0, 0); this.X = V(); this.Ya = V(); this.Za = V(); this.Yb = V(); this.Zb = V(); this.miss = 0; }
}
const d_ = V(), b_ = V(), t_ = V(), u_ = V(), q_ = Q(), qi_ = Q(), w_ = V(), x_ = V(), y_ = V(), z_ = V();
/** root→target 2본 IK. 도달 거리는 관절 한계로 자르고, 굽는 쪽은 frame 기준 직전 방향에서 turn(rad) 이상 못 돈다 → 뒤집힘 없음 */
export function solve(l, target, pole, frame, turn) {
  d_.subVectors(target, l.root); const raw = d_.length() || 1e-4, len = clamp(raw, l.min, l.max); d_.multiplyScalar(1 / raw); l.miss = Math.abs(raw - len);
  b_.copy(pole).normalize(); const pd = b_.dot(d_); b_.addScaledVector(d_, -pd); const k = smooth(.04, .3, b_.lengthSq());
  if (l.lb.lengthSq() > .1) {
    u_.copy(l.lb).applyQuaternion(frame); u_.addScaledVector(d_, -u_.dot(d_)); if (u_.lengthSq() < 1e-4) u_.copy(b_); u_.normalize(); if (b_.lengthSq() > 1e-8) b_.normalize();
    b_.lerpVectors(u_, b_, k); if (b_.lengthSq() < 1e-4) b_.copy(u_); b_.normalize(); const c = clamp(u_.dot(b_), -1, 1), an = Math.acos(c);
    if (an > turn) { t_.crossVectors(d_, u_); const s = t_.dot(b_) >= 0 ? 1 : -1; b_.copy(u_).multiplyScalar(Math.cos(turn)).addScaledVector(t_, Math.sin(turn) * s).normalize(); }
  } else { if (b_.lengthSq() < 1e-6) b_.set(d_.y, d_.z, d_.x).addScaledVector(d_, -(d_.x * d_.y + d_.y * d_.z + d_.z * d_.x)); b_.normalize(); }
  l.bend.copy(b_); l.lb.copy(b_).applyQuaternion(qi_.copy(frame).invert());
  const x = (l.a * l.a - l.b * l.b + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l.a * l.a - x * x));
  l.mid.copy(l.root).addScaledVector(d_, x).addScaledVector(b_, h); l.end.copy(l.root).addScaledVector(d_, len); axes(l, d_);
}
/** 마디 축: Y=뼈 방향, Z=굽는 쪽(팔꿈치/무릎 바깥), X=경첩 */
function axes(l, d) { l.X.crossVectors(d, l.bend).normalize(); l.Ya.subVectors(l.mid, l.root).normalize(); l.Za.crossVectors(l.X, l.Ya); l.Yb.subVectors(l.end, l.mid).normalize(); l.Zb.crossVectors(l.X, l.Yb); }
/** 이미 정해진 세 점에서 축만 구한다(래그돌) */
export function fromPoints(l, frame) { d_.subVectors(l.end, l.root).normalize(); b_.subVectors(l.mid, l.root); b_.addScaledVector(d_, -b_.dot(d_)); u_.copy(l.lb).applyQuaternion(frame); u_.addScaledVector(d_, -u_.dot(d_)).normalize(); const k = smooth(.0004, .006, b_.lengthSq()); b_.normalize(); b_.lerpVectors(u_, b_, k); if (b_.lengthSq() < 1e-5) b_.copy(u_); b_.normalize(); const an = Math.acos(clamp(u_.dot(b_), -1, 1)); if (an > .2) { t_.crossVectors(d_, u_); const s = t_.dot(b_) >= 0 ? 1 : -1; b_.copy(u_).multiplyScalar(Math.cos(.2)).addScaledVector(t_, Math.sin(.2) * s).normalize(); } l.bend.copy(b_); l.lb.copy(b_).applyQuaternion(qi_.copy(frame).invert()); l.X.crossVectors(d_, b_).normalize(); l.Ya.subVectors(l.mid, l.root).normalize(); l.Yb.subVectors(l.end, l.mid).normalize(); l.Za.crossVectors(l.X, l.Ya).normalize(); l.Zb.crossVectors(l.X, l.Yb).normalize(); }
export const jointAngle = l => { const a = l.root.distanceTo(l.mid), b = l.mid.distanceTo(l.end), c = l.root.distanceTo(l.end); return Math.acos(clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1)) / D2R; };

// ── 천·사슬 ──  (격자 노드마다 뼈 하나)
const X0 = V(1, 0, 0), ac = V(), al = V(), nn = V();
export class Cloth {
  constructor(def, bone0) {
    Object.assign(this, { drag: 1.6, grav: 9.8, stiff: 0, wind: .6, r: .02, hstiff: .5, legs: false, body: false, closed: false, floor: .02, loose: 1 }, def); const { cols, rows } = this; this.n = cols * rows; this.bone0 = bone0; const n = this.n;
    this.p = Array.from({ length: n }, () => V()); this.v = Array.from({ length: n }, () => V()); this.o = Array.from({ length: n }, () => V()); this.rest = []; this.inv = new Float32Array(n * 12); this.len = new Float32Array(n); this.wid = new Float32Array(n); this.fr = new Float32Array(n * 9);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.rest.push(V(...def.rest(cols > 1 ? c / (this.closed ? cols : cols - 1) : 0, r / (rows - 1), c, r)));
    for (let i = 0; i < n; i++) { if (i >= cols) this.len[i] = this.rest[i].distanceTo(this.rest[i - cols]); this.wid[i] = this.rest[i].distanceTo(this.rest[this.right(i)]); }
    this.frames(this.rest, X0); for (let i = 0; i < n; i++) { const f = i * 9, F = this.fr, p = this.rest[i], o = i * 12, I = this.inv; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) I[o + a * 3 + b] = F[f + a * 3 + b]; I[o + 9 + a] = -(F[f + a * 3] * p.x + F[f + a * 3 + 1] * p.y + F[f + a * 3 + 2] * p.z); } }
    this.live = false;
  }
  right(i) { const c = i % this.cols; return c < this.cols - 1 ? i + 1 : this.closed ? i - c : i; }
  /** 노드별 축(X 가로, Y 위, Z 바깥) */
  frames(P, side) {
    const { cols, rows, n } = this; for (let i = 0; i < n; i++) {
      const c = i % cols, r = (i / cols) | 0; al.subVectors(P[r > 0 ? i - cols : i], P[r < rows - 1 ? i + cols : i]); if (al.lengthSq() < 1e-10) al.set(0, 1, 0); al.normalize();
      if (cols > 1) { const a = c > 0 ? i - 1 : this.closed ? i + cols - 1 : i, b = c < cols - 1 ? i + 1 : this.closed ? i - c : i; ac.subVectors(P[b], P[a]); } else ac.copy(side); ac.addScaledVector(al, -ac.dot(al)); if (ac.lengthSq() < 1e-8) ac.set(al.y, al.z, al.x).addScaledVector(al, -(al.x * al.y + al.y * al.z + al.z * al.x)); ac.normalize(); nn.crossVectors(ac, al);
      const f = i * 9, F = this.fr; F[f] = ac.x; F[f + 1] = ac.y; F[f + 2] = ac.z; F[f + 3] = al.x; F[f + 4] = al.y; F[f + 5] = al.z; F[f + 6] = nn.x; F[f + 7] = nn.y; F[f + 8] = nn.z;
    }
  }
  /** at/q: 붙은 뼈의 위치·회전, bind: 그 뼈의 바인드 위치 */
  step(dt, at, q, bind, rig, time) {
    const { cols, n, p, v, o } = this, S = this.stiff; const g = this.grav * dt, dk = Math.exp(-this.drag * dt), wx = Math.sin(time * 1.3 + rig.seed) * this.wind, wz = Math.cos(time * .9 + rig.seed * 2) * this.wind;
    for (let i = 0; i < n; i++) { w_.copy(this.rest[i]).sub(bind).applyQuaternion(q).add(at); if (i < cols || !this.live) { p[i].copy(w_); v[i].set(0, 0, 0); o[i].copy(w_); continue; } const u = p[i], a = v[i]; o[i].copy(u); a.y -= g; a.multiplyScalar(dk); const f = .5 + .5 * Math.sin(time * 3.1 + i * 1.7 + rig.seed); a.x += wx * f * dt * 3; a.z += wz * f * dt * 3; u.addScaledVector(a, dt); if (S) u.lerp(w_, 1 - Math.exp(-S * dt)); }
    if (this.live) {
      const cap = rig.caps, nc = rig.ncap; for (let it = 0; it < 3; it++) {
        for (let i = n - 1; i >= cols; i--) { const a = p[i - cols], b = p[i], pin = i < cols * 2; t_.subVectors(b, a); const L = t_.length() || 1e-5, m = this.len[i]; if (L > m || L < m * .8) { const e = (L - (L > m ? m : m * .8)) / L; if (pin) b.addScaledVector(t_, -e); else { b.addScaledVector(t_, -e * .55); a.addScaledVector(t_, e * .45); } } }
        if (cols > 1) for (let i = cols; i < n; i++) { const j = this.right(i); if (j === i) continue; const a = p[i], b = p[j]; t_.subVectors(b, a); const L = t_.length() || 1e-5, m = this.wid[i], k = L > m ? this.hstiff : L < m * .55 ? this.hstiff * .5 : 0; if (k) { const e = (L - (L > m ? m : m * .55)) / L * .5 * k; a.addScaledVector(t_, e); b.addScaledVector(t_, -e); } }
        for (let c = 0; c < nc; c++) { const K = cap[c]; if (K.kind === 0 ? !this.body : !this.legs) continue; const R = K.r + this.r, bx = K.b.x - K.a.x, by = K.b.y - K.a.y, bz = K.b.z - K.a.z, l2 = bx * bx + by * by + bz * bz || 1; for (let i = cols; i < n; i++) { const u = p[i], k = clamp(((u.x - K.a.x) * bx + (u.y - K.a.y) * by + (u.z - K.a.z) * bz) / l2, 0, 1), dx = u.x - K.a.x - bx * k, dy = u.y - K.a.y - by * k, dz = u.z - K.a.z - bz * k, D = dx * dx + dy * dy + dz * dz; if (D < R * R && D > 1e-8) { const m = (R / Math.sqrt(D) - 1); u.x += dx * m; u.y += dy * m; u.z += dz * m; } } }
        const fl = rig.groundY + this.floor; for (let i = cols; i < n; i++) if (p[i].y < fl) p[i].y = fl;
      }
      const inv = 1 / dt, a0 = this.pv ??= V(); if (this.lp) a0.subVectors(p[0], this.lp).multiplyScalar(inv).clampLength(0, 16); (this.lp ??= V()).copy(p[0]); // 속도는 고정점 기준 5m/s 안쪽으로
      for (let i = cols; i < n; i++) { v[i].subVectors(p[i], o[i]).multiplyScalar(inv).sub(a0); const s = v[i].length(), mx = 5.5; if (s > mx) v[i].multiplyScalar(mx / s); v[i].add(a0); if (p[i].y <= rig.groundY + this.floor + .001) { v[i].x *= .6; v[i].z *= .6; } }
      for (let i = cols; i < n; i++) { const a = p[i - cols], b = p[i]; t_.subVectors(b, a); const L = t_.length() || 1e-5, m = this.len[i]; if (L > m) b.copy(a).addScaledVector(t_, m / L); } // 마지막 길이 고정(속도에는 안 넣어 채찍질을 막는다)
    } this.live = true;
  }
  shift(x, y, z) { for (const a of this.p) { a.x += x; a.y += y; a.z += z; } if (this.lp) { this.lp.x += x; this.lp.y += y; this.lp.z += z; } }
  write(M, s, side) {
    this.frames(this.p, side); const F = this.fr, I = this.inv; for (let i = 0; i < this.n; i++) { const f = i * 9, o = i * 12, m = (this.bone0 + i) * 16, p = this.p[i]; for (let c = 0; c < 4; c++) { const a = c < 3 ? I[o + c] : I[o + 9], b = c < 3 ? I[o + 3 + c] : I[o + 10], d = c < 3 ? I[o + 6 + c] : I[o + 11]; for (let r = 0; r < 3; r++) M[m + c * 4 + r] = (F[f + r] * a + F[f + 3 + r] * b + F[f + 6 + r] * d) * s; M[m + c * 4 + 3] = c === 3 ? 1 : 0; } M[m + 12] += p.x * s; M[m + 13] += p.y * s; M[m + 14] += p.z * s; }
  }
  /** 정점 가중치: uv(가로 0..1, 세로 0..1) */
  weights(u, v) { const { cols, rows, closed, bone0 } = this, a = closed ? ((u % 1) + 1) % 1 * cols : clamp(u, 0, 1) * (cols - 1), b = clamp(v, 0, 1) * (rows - 1), c0 = Math.min(closed ? cols - 1 : Math.max(0, cols - 2), Math.floor(a)), r0 = Math.min(rows - 2, Math.floor(b)), c1 = closed ? (c0 + 1) % cols : Math.min(cols - 1, c0 + 1), s = cols > 1 ? a - c0 : 0, t = b - r0; return [bone0 + r0 * cols + c0, (1 - s) * (1 - t), bone0 + r0 * cols + c1, s * (1 - t), bone0 + (r0 + 1) * cols + c0, (1 - s) * t, bone0 + (r0 + 1) * cols + c1, s * t]; }
}

// ── 사람형 뼈 번호 ──
export const B = { pelvis: 0, waist: 1, chest: 2, head: 3, shL: 4, shR: 5, uaL: 6, uaR: 7, faL: 8, faR: 9, hdL: 10, hdR: 11, thL: 12, thR: 13, snL: 14, snR: 15, ftL: 16, ftR: 17, wR: 18, wL: 19, jaw: 20, x0: 21, x1: 22, x2: 23, x3: 24, x4: 25, tsL: 26, tsR: 27 };
export const NB = 28;
const E = new T.Euler(), qa = Q(), qb = Q(), qc = Q(), va = V(), vb = V(), vc = V(), vd = V(), ve = V(), S_ = V(), E_ = V(), AZ = V(), p0 = V(), hY = V(), hZ = V(), hX = V(), pole = V();
export const eul = (q, x, y, z) => q.setFromEuler(E.set(x, y, z, 'YXZ'));
class Foot { constructor() { this.pos = V(); this.from = V(); this.k = 1; this.dur = .2; this.yaw = 0; this.pitch = 0; this.sw = false; this.ank = V(); } }

/** 두 발로 서는 모든 캐릭터. D(체형): hip,waist,chest,neck,sh[w,y],ua,fa,th,sn,ank,hipW,s(전체크기) ... */
export class Biped {
  constructor(D, M) {
    this.D = D; this.M = M; this.P = new Float32Array(NC); this.O = new Float32Array(NC); this.base = new Float32Array(NC); this.L = new Float32Array(NC); this.K = new Float32Array(NC); this.offT = 1; this.offD = .15; this.first = true; this.seed = 1; this.time = 0; this.phase = 0; this.groundY = 0;
    const lo = LIMIT.elbowMin, hi = LIMIT.elbowMax; this.arms = [new Limb(D.uaL || D.ua, D.faL || D.fa, lo, hi), new Limb(D.ua, D.fa, lo, hi)]; this.legs = [new Limb(D.th, D.sn, LIMIT.kneeMin, LIMIT.kneeMax), new Limb(D.th, D.sn, LIMIT.kneeMin, LIMIT.kneeMax)]; this.feet = [new Foot(), new Foot()];
    this.pel = V(); this.wai = V(); this.che = V(); this.shc = V(); this.hea = V(); this.headC = V(); this.qB = Q(); this.qP = Q(); this.qW = Q(); this.qC = Q(); this.qH = Q(); this.qSh = [Q(), Q()]; this.wp = [V(), V()]; this.wS = [V(0, 1, 0), V(0, 1, 0)]; this.wE = [V(0, 0, 1), V(0, 0, 1)]; this.fwd = V(); this.lft = V();
    this.vx = 0; this.vz = 0; this.ax = 0; this.az = 0; this.hipYaw = 0; this.moveW = 0; this.runW = 0; this.back = false; this.lean = V(); this.hurtT = 9; this.hurtA = V(); this.hurtK = 0; this.pelY = 0; this.look = 0;
    this.caps = [0, 0, 1, 1, 1, 1].map(kind => ({ kind, a: V(), b: V(), r: .1 })); this.ncap = 6; this.cloth = []; this.B = [V(0, D.hip, 0), V(0, D.waist, 0), V(0, D.chest, 0), V(0, D.neck, 0), V(D.sh[0], D.sh[1], 0), V(-D.sh[0], D.sh[1], 0)];
    this.fb = [V(0, D.uaL || D.ua, 0), V(0, D.ua, 0)]; this.sb = V(0, D.th, 0); this.tb = [V(D.hipW, D.hip - .04, 0), V(-D.hipW, D.hip - .04, 0)]; this.cutR = (D.cutR ?? -200) * D2R; this.cutL = (D.cutL ?? -160) * D2R; this.cur = null; this.t = 0; this.dur = 1; this.loopC = false; this.hold = false; this.grip2 = 0; this.still = 0;
  }
  play(cl, dur, loop, hold, bt) { this.blendFrom(bt ?? Math.min(.12, (cl.hit || .4) * dur * .45)); this.cur = cl; this.t = 0; this.dur = dur; this.loopC = loop; this.hold = hold; }
  stop(bt = .2) { if (this.cur) { this.blendFrom(bt); this.cur = null; } }
  /** 관성 이어붙이기: 지금 자세와 새 자세의 차이를 서서히 지운다 */
  blendFrom(d) { this.L.set(this.K); if (d < 1e-3) { this.offT = 1; return; } this.need = true; this.offD = d; this.offT = 0; }
  basePose(dt) {
    const D = this.D, G = D.gait, b = this.base, m = this.moveW, r = this.runW, I = D.idle, W = D.walk, R = D.run, br = Math.sin(this.time * (D.breath || 1.9) + this.seed), ph = this.phase * TAU, c = Math.cos(ph), s2 = Math.sin(ph * 2);
    for (let i = 0; i < NC; i++) { const mv = W[i] + (R[i] - W[i]) * r; b[i] = I[i] + (mv - I[i]) * m; }
    b[C.pi] += br * .018 * (1 - m); b[C.ry] += br * .008; b[C.ly] += br * .008; b[C.hh] += (br * .5 - .5) * .012 * (1 - m); b[C.hn] -= br * .02; b[C.hx] += Math.sin(this.time * .8 + this.seed) * .008 * (1 - m); b[C.hw] += Math.sin(this.time * .55 + this.seed * 3) * .1 * (1 - m);
    const A = m * (G.arm ?? .16) * (.55 + .75 * r), f = this.fs = (this.fs ?? 1) + ((Math.cos(this.dirA) >= -.35 ? 1 : -1) - (this.fs ?? 1)) * damp(9, dt), fL = D.freeL ?? 1, fR = D.freeR ?? 1;
    b[C.lz] -= A * c * f * fL; b[C.rz] += A * c * f * fR; b[C.ly] += A * .3 * Math.abs(c) * fL * r; b[C.ry] += A * .3 * Math.abs(c) * fR * r; b[C.lx] -= A * .35 * Math.max(0, -c) * fL * r;
    b[C.hy] -= m * c * .13 * f * (G.sway ?? 1); b[C.tw] += m * c * (.12 + .08 * r) * f * (G.sway ?? 1); b[C.ro] += m * Math.sin(ph) * .05 * (G.roll ?? 1) * (1 - .5 * r); b[C.hx] += m * Math.sin(ph) * .028 * (1 - .6 * r) * (G.roll ?? 1);
    b[C.hh] += -m * Math.cos(2 * (ph - Math.PI * this.stance)) * (.014 + .026 * r) * (G.bob ?? 1) - m * (.02 + .035 * r); b[C.pi] += m * s2 * .018; if (G.fx) G.fx(b, ph, m, r, this);
  }
  /** s: {x,y,z,yaw,vx,vz,look} 월드 단위 */
  update(dt, st) {
    const D = this.D, s = D.s, P = this.P; this.time += dt; const X = st.x / s, Y = (st.y || 0) / s, Z = st.z / s;
    if (this.first) { this.x = X; this.y = Y; this.z = Z; this.yaw = st.yaw; this.feet.forEach((f, i) => { f.yaw = st.yaw; const h = D.idle, a = i ? C.frx : C.flx; const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw); f.pos.set(X + fz * h[a] + fx * h[a + 1], Y, Z - fx * h[a] + fz * h[a + 1]); f.ank.copy(f.pos); }); }
    let dx = X - this.x, dz = Z - this.z; const dist = Math.hypot(dx, dz);
    if (dist * s > 1.2 || Math.abs(Y - this.y) * s > 2.5) { for (const f of this.feet) { f.pos.x += dx; f.pos.z += dz; f.from.x += dx; f.from.z += dz; f.pos.y += Y - this.y; } for (const c of this.cloth) c.shift(dx, Y - this.y, dz); dx = dz = 0; this.yaw = st.yaw; }
    this.x = X; this.y = Y; this.z = Z; this.groundY = Y > .02 ? 0 : Y; this.yaw += wrap(st.yaw - this.yaw) * damp(D.turn || 32, dt);
    // 의도한 속도(gv)와 실제 이동(dv). 비슷하면 실제 이동을 쓰고, 밀려나면 발이 끌린다
    const idt = dt > 1e-6 ? 1 / dt : 0, rx = dx * idt, rz = dz * idt, rs = Math.hypot(rx, rz); let gx = (st.vx || 0) / s, gz = (st.vz || 0) / s, gs = Math.hypot(gx, gz); if (gs < .05 && rs > .05) { if (st.vx === undefined || rs * s < 9) { gx = rx; gz = rz; } gs = Math.hypot(gx, gz); } if (Math.hypot(rx - gx, rz - gz) < .4 * Math.max(rs, .3)) { gx = rx; gz = rz; gs = rs; }
    const slx = (rx - gx) * dt, slz = (rz - gz) * dt, kv = damp(18, dt); const ox = this.vx, oz = this.vz; this.vx += (gx - this.vx) * kv; this.vz += (gz - this.vz) * kv; if (idt) { this.ax += ((this.vx - ox) * idt - this.ax) * damp(10, dt); this.az += ((this.vz - oz) * idt - this.az) * damp(10, dt); }
    const u = Math.hypot(this.vx, this.vz), G = D.gait; this.speed = u; this.moveW += (smooth(.12, .7, u) - this.moveW) * damp(16, dt); this.runW += (smooth(G.run0 ?? 1.7, G.run1 ?? 3.8, u) - this.runW) * damp(12, dt); if (u > .1) this.dirA = wrap(Math.atan2(this.vx, this.vz) - this.yaw); this.dirA ??= 0;
    const run = this.runW, Lc = (G.L0 ?? .85) + (G.L1 ?? .4) * u, stance = this.stance = lerp(.62, .33, smooth(1, 5, u)); this.contact = Math.min(.92, Lc * stance); this.period = Math.max(.2, Lc / Math.max(u, .3));
    if (this.moveW > .02 && u > .08) this.phase = (this.phase + dt / this.period) % 1;
    // 1) 자세 = 이동 자세 위에 클립
    this.basePose(dt); P.set(this.base); let cl = this.cur; if (cl) { this.t += dt / this.dur; if (this.t >= 1) { if (this.loopC) this.t %= 1; else if (this.hold) this.t = 1; else { this.t = 1; this.stop(cl.legs ? .14 : .24); cl = null; } } }
    if (cl) { const S = this.S ??= new Float32Array(NC); S.set(P); sample(cl, this.t, S); const mv = cl.air ? 0 : this.moveW; for (const j of cl.use) P[j] = S[j]; if (mv > 0) { for (const j of LOWER) P[j] = lerp(P[j], this.base[j], mv); P[C.hh] = lerp(P[C.hh], this.base[C.hh] + P[C.hh] * .3, mv); P[C.hp] *= 1 - mv; P[C.fw] *= 1 - mv; } if (cl.add) cl.add(P, this.t, this); }
    if (this.offT < 1) { const O = this.O, L = this.L; if (this.need) { this.need = false; for (let i = 0; i < NC; i++) { O[i] = L[i] - P[i]; if (WRAP[i]) O[i] = i === C.ba ? win(L[i], this.cutR) - win(P[i], this.cutR) : i === C.ca ? win(L[i], this.cutL) - win(P[i], this.cutL) : wrap(O[i]); } } const k = 1 - smooth(0, 1, this.offT); for (let i = 0; i < NC; i++) P[i] += O[i] * k; this.offT = this.offD > 0 ? this.offT + dt / this.offD : 1; } this.K.set(P);
    // 2) 가속·이동 기울임, 맞은 반응
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), la = clamp(this.az * cy + this.ax * sy, -25, 25), lb = clamp(this.ax * cy - this.az * sy, -25, 25), vf = this.vz * cy + this.vx * sy, vs = this.vx * cy - this.vz * sy, lk = (G.lean ?? 1) * (cl?.air ? 0 : 1); this.lean.x += ((vf * .02 + la * .006) * lk - this.lean.x) * damp(12, dt); this.lean.z += ((-vs * .022 - lb * .006) * lk - this.lean.z) * damp(12, dt);
    P[C.pi] += this.lean.x * (1 + run); P[C.ro] += this.lean.z; if (this.hurtT < .5) { this.hurtT += dt; const h = this.hurtK * Math.exp(-this.hurtT * 9) * smooth(0, .035, this.hurtT); P[C.pi] -= this.hurtA.z * h; P[C.ro] -= this.hurtA.x * h; P[C.tw] += this.hurtA.y * h; P[C.hn] += this.hurtA.z * h * 1.2; P[C.hw] -= this.hurtA.y * h * .7; P[C.hz] -= this.hurtA.z * h * .12; P[C.hh] -= .07 * h; const o = .16 * h; P[C.lx] += o; P[C.rx] -= o * (1 - P[C.g2]); P[C.ly] += o * .6; P[C.ry] += o * .5; }
    if (st.look !== null && st.look !== undefined) { const ty = typeof st.look === 'number' ? st.look : Math.atan2(st.look.x - st.x, st.look.z - st.z); this.look += (clamp(wrap(ty - this.yaw - P[C.yo] - P[C.tw]), -1.1, 1.1) - this.look) * damp(9, dt); } else this.look *= 1 - damp(6, dt);
    P[C.hw] = clamp(P[C.hw] + this.look, -1.25, 1.25); this.pose(dt, slx, slz); this.first = false;
  }
  pose(dt, slx = 0, slz = 0) {
    const D = this.D, P = this.P, yaw = this.yaw + P[C.yo], X = this.x, Y = this.y - P[C.sk], Z = this.z; let hipT = 0; const mv = this.moveW * (1 - P[C.fw]);
    if (this.moveW > .05) { const a = this.dirA; this.back = Math.cos(a) < (this.back ? .05 : -.3); hipT = clamp(this.back ? wrap(a - Math.PI) : a, -.95, .95); } this.hipYaw += (hipT * mv - this.hipYaw) * damp(12, dt);
    this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); this.lft.set(this.fwd.z, 0, -this.fwd.x);
    // 몸 전체 구르기는 진행 방향 축으로
    const qB = eul(this.qB, 0, yaw, 0); let hh = D.hip + P[C.hh]; const bp = P[C.bp];
    if (Math.abs(bp) > 1e-4) { const a = this.rollA ?? 0; va.set(Math.cos(a), 0, -Math.sin(a)); qB.multiply(qa.setFromAxisAngle(va, bp)); }
    this.pel.set(P[C.hx], 0, P[C.hz]).applyQuaternion(qB); this.pel.x += X; this.pel.z += Z; this.pel.y += Y + hh;
    eul(qa, P[C.hp] + P[C.pi] * .22, P[C.hy] + this.hipYaw, P[C.hr]); this.qP.copy(qB).multiply(qa); eul(qb, P[C.pi], P[C.tw], P[C.ro]); this.qC.copy(qB).multiply(qb); this.qW.copy(this.qP).slerp(this.qC, .5);
    this.updateFeet(dt, slx, slz, yaw);
    // 디딘 발이 닿을 수 있는 높이까지 골반을 낮춘다(발 미끄럼 방지)
    const L0 = this.legs[0]; let top = 1e9; if (P[C.fw] < .99) for (let i = 0; i < 2; i++) { const f = this.feet[i]; if (f.sw && f.k < .85) continue; const sd = i ? -1 : 1; va.set(sd * D.hipW, -.04, 0).applyQuaternion(this.qP).add(this.pel); const h2 = (va.x - f.ank.x) ** 2 + (va.z - f.ank.z) ** 2, m = L0.max * .997; top = Math.min(top, f.ank.y + Math.sqrt(Math.max(.02, m * m - h2)) + this.pel.y - va.y); }
    const low = Math.min(0, top - this.pel.y) * (1 - P[C.fw]); this.drop = this.first ? low : (this.drop ?? 0) + (low - (this.drop ?? 0)) * damp(low < (this.drop ?? 0) ? 40 : 14, dt); this.pel.y += this.drop;
    this.wai.set(0, D.waist - D.hip, 0).applyQuaternion(this.qP).add(this.pel); this.che.set(0, D.chest - D.waist, 0).applyQuaternion(this.qW).add(this.wai); this.shc.set(0, D.sh[1] - D.chest, D.shZ || 0).applyQuaternion(this.qC).add(this.che);
    this.hea.set(0, D.neck - D.chest, D.neckZ || 0).applyQuaternion(this.qC).add(this.che); const back = clamp(-P[C.pi] * .55, -.9, .6); eul(qa, P[C.hn] + back + (D.headP || 0), P[C.hw] - P[C.tw] * .35, -P[C.ro] * .4); this.qH.copy(this.qC).multiply(qa); this.headC.set(0, .13, .02).applyQuaternion(this.qH).add(this.hea);
    this.solveArms(dt); this.solveLegs(dt); this.capsules(); this.flush(dt);
  }
  dirOf(az, el, roll, S, Ed) { const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), cr = Math.cos(roll), sr = Math.sin(roll); S.set(sa * ce, se, ca * ce).applyQuaternion(this.qC); Ed.set(sa * se * cr + ca * sr, -ce * cr, ca * se * cr - sa * sr).applyQuaternion(this.qC); }
  /** 손이 몸통·머리를 뚫지 않게 밀어낸다 (가슴 좌표) */
  keepOut(p) { const D = this.D, rx = D.body[0], rz = D.body[1]; if (p.y < .06 && p.y > -.62) { const k = Math.hypot(p.x / rx, p.z / rz); if (k < 1) { const a = p.x / rx, c = p.z / rz, f = 1 / Math.max(k, .3), m = smooth(-.45, .05, c); p.x = lerp(p.x * f, p.x, m); p.z = lerp(p.z * f, rz * Math.sqrt(1 - a * a), m); } } const hy = D.neck - D.sh[1] + .13, dy = p.y - hy, dz = p.z - (D.neckZ || 0), r = Math.hypot(p.x, dy, dz), R = D.headR || .19; if (r < R && r > 1e-4) { p.x *= R / r; p.y = hy + dy * R / r; p.z = (D.neckZ || 0) + dz * R / r; } }
  shoulder(i, h) { // 어깨는 손 쪽으로 조금 따라간다
    const D = this.D, sd = i ? -1 : 1, a = this.arms[i]; a.root.set(sd * D.sh[0], (i ? 0 : D.shL || 0), 0); va.subVectors(h, a.root); const l = va.length() || 1, k = D.clav ?? .05; a.root.x += va.x / l * k * .6; a.root.y += Math.max(-.2, va.y / l) * k; a.root.z += va.z / l * k; }
  solveArms(dt) {
    const D = this.D, P = this.P, turn = this.first ? 9 : Math.max(.02, dt * 15), g2 = clamp(P[C.g2], 0, 1), H = this.H ??= [V(), V()]; H[1].set(P[C.rx], P[C.ry], P[C.rz]); H[0].set(P[C.lx], P[C.ly], P[C.lz]); this.keepOut(H[1]); this.keepOut(H[0]);
    this.dirOf(P[C.ba], P[C.be], P[C.br], this.wS[1], this.wE[1]); this.dirOf(P[C.ca], P[C.ce], P[C.cr], this.wS[0], this.wE[0]); if (D.armR && !this.cur?.stab) this.offGround(1, H[1], D.tipR); if (D.armL && !this.cur?.stab) this.offGround(0, H[0], D.tipL); qi_.copy(this.qC).invert(); S_.copy(this.wS[1]).applyQuaternion(qi_);
    if (g2 > 0) { // 두 손 잡기: 두 손 모두 닿는 곳으로 무기를 옮긴다
      const G0 = D.gap || .2, A = this.arms; let gap = G0; for (let it = 0; it < 6; it++) {
        let ex = 0, ey = 0, ez = 0, ne = 0; vb.copy(H[1]).addScaledVector(S_, -gap); vc.copy(vb); this.keepOut(vc); ex += vc.x - vb.x; ey += vc.y - vb.y; ez += vc.z - vb.z; ne += Math.abs(ex) + Math.abs(ey) + Math.abs(ez) > 1e-4 ? 1 : 0; // 뒷손이 배를 뚫으면 무기째 앞으로
        for (let i = 0; i < 2; i++) { vb.copy(H[1]); if (!i) vb.addScaledVector(S_, -gap); this.shoulder(i, vb); vc.subVectors(vb, A[i].root); const l = vc.length() || 1, m = clamp(l, A[i].min * 1.03, A[i].max * .993); if (Math.abs(l - m) > 1e-4) { ex += vc.x * (m / l - 1); ey += vc.y * (m / l - 1); ez += vc.z * (m / l - 1); ne++; } }
        if (!ne) break; H[1].x += ex * g2; H[1].y += ey * g2; H[1].z += ez * g2; }
      // 그래도 안 닿으면 왼손이 자루를 따라 미끄러진다(항상 자루 위)
      vb.copy(H[1]).addScaledVector(S_, -gap); this.shoulder(0, vb); vc.subVectors(H[1], A[0].root); const pd = vc.dot(S_), m = A[0].max * .99, q = pd * pd - vc.lengthSq() + m * m, sq = Math.sqrt(Math.max(0, q)); gap = clamp(clamp(gap, pd - sq, pd + sq), .1, G0); this.gapNow = gap;
      vb.copy(H[1]).addScaledVector(S_, -gap); H[0].lerp(vb, g2); if (g2 < 1) this.keepOut(H[0]);
    } this.grip2 = g2;
    for (let i = 1; i >= 0; i--) {
      const a = this.arms[i], sd = i ? -1 : 1; this.shoulder(i, H[i]); vb.subVectors(H[i], a.root).normalize(); pole.set(sd * (.6 + .25 * vb.y), -.7, -.35 + .65 * vb.y); const cr = Math.max(0, -sd * vb.x); pole.x += sd * cr * .9; pole.y += cr * .35; pole.z += cr * .75; const sw = P[i ? C.er : C.el]; if (Math.abs(sw) > 1e-3) pole.applyQuaternion(qa.setFromAxisAngle(vb, -sd * sw));
      a.root.applyQuaternion(this.qC).add(this.shc); vc.copy(H[i]).applyQuaternion(this.qC).add(this.shc); pole.applyQuaternion(this.qC); solve(a, vc, pole, this.qC, turn);
    }
    this.wp[1].copy(this.arms[1].end); this.wp[0].copy(this.arms[0].end);
  }
  /** 날 끝이 땅속으로 들어가면 땅을 스치도록 눕힌다 */
  offGround(i, h, L) { const S = this.wS[i], e = this.wE[i]; vb.copy(h).applyQuaternion(this.qC).add(this.shc); const y = clamp((this.groundY + .03 - vb.y) / L, -1, .6); if (S.y >= y) return; const k = Math.hypot(S.x, S.z); if (k < .02) return; const m = Math.sqrt(1 - y * y) / k; S.x *= m; S.z *= m; S.y = y; e.addScaledVector(S, -e.dot(S)); if (e.lengthSq() < .01) e.set(0, -1, 0).addScaledVector(S, S.y); e.normalize(); }
  updateFeet(dt, slx, slz, yaw) {
    const D = this.D, P = this.P, fw = P[C.fw], G = D.gait, mv = this.moveW > .35 && this.speed > .3 && fw < .5, F = this.fwd, L = this.lft, X = this.x, Z = this.z, Y = this.y - P[C.sk], fr = this.first; const u = this.speed;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], o = this.feet[1 - i], c = i ? C.frx : C.flx, narrow = 1 - .5 * this.runW * this.moveW, hx = P[c] * narrow, hz = P[c + 1] * (1 - this.moveW), gx = X + L.x * hx + F.x * hz, gz = Z + L.z * hx + F.z * hz; let lift = 0, pt = 0; f.pos.x += slx; f.pos.z += slz;
      if (mv && !fr) {
        const p = (this.phase + i * .5) % 1, st = this.stance; if (p < (f.pr ?? 1)) f.early = false; f.pr = p; const sw = p >= st || f.early, hipY = this.yaw + P[C.yo] + this.hipYaw; if (sw && !f.sw) { f.from.copy(f.pos); f.k = 0; f.sw = true; f.p0 = p; } if (!sw && f.sw) { f.sw = false; f.k = 1; }
        if (f.sw) { const s0 = Math.min(f.p0 ?? st, .98), k = clamp((p - s0) / (1 - s0), 0, 1), tr = (1 - p) * this.period + st * this.period * .5; f.k = k; const tx = gx + this.vx * tr, tz = gz + this.vz * tr, e = k * k * (3 - 2 * k); f.pos.x = lerp(f.from.x, tx, e); f.pos.z = lerp(f.from.z, tz, e); const h = (G.lift ?? .07) + .045 * u * (G.kick ?? 1); lift = Math.sin(Math.PI * Math.pow(k, .8)) * Math.min(h, .34) * (i ? G.liftR ?? 1 : 1); pt = lerp(.75 * this.runW + .35, -.3, smooth(0, .8, k)) * Math.sin(Math.PI * Math.min(1, k * 1.02 + .02)); }
        else { const k = p / st; pt = smooth(.55, 1, k) * (.35 + .35 * this.runW); const ex = f.pos.x - gx, ez = f.pos.z - gz, m = this.contact * .5 + .28, d = Math.hypot(ex, ez); if (d > m && !o.sw) f.early = true; if (d > m + .3) { f.pos.x = gx + ex / d * (m + .3); f.pos.z = gz + ez / d * (m + .3); } }
        f.yaw += wrap(hipY + (i ? -1 : 1) * .12 - f.yaw) * damp(f.sw ? 16 : 5, dt);
      } else {
        if (f.sw && f.k < 1 && !f.stp) { f.from.copy(f.pos); f.from.y = 0; f.k = 0; f.dur = .16; f.stp = true; } f.sw = f.k < 1; const d = Math.hypot(f.pos.x - gx, f.pos.z - gz);
        if (f.k >= 1) { f.stp = false; const thr = this.cur ? .07 : .15; if ((d > thr && (o.k >= 1 || o.k > .7)) || d > .55) { f.from.copy(f.pos); f.k = 0; f.dur = clamp(.12 + d * .13, .12, .24) * (D.stepT || 1); if (this.cur) f.dur = Math.min(f.dur, this.dur * .16); f.stp = true; f.sw = true; } }
        if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.dur); const e = f.k * f.k * (3 - 2 * f.k); f.pos.x = lerp(f.from.x, gx, e); f.pos.z = lerp(f.from.z, gz, e); lift = Math.sin(Math.PI * f.k) * Math.min(.05 + d * .22, .2); pt = .3 * Math.sin(Math.PI * f.k); if (f.k >= 1) f.stp = f.sw = false; }
        f.yaw += wrap(yaw + (i ? -1 : 1) * (D.toe ?? .3) - f.yaw) * damp(f.k < 1 ? 18 : 6, dt);
      }
      f.pos.y = Y > .02 || Y < -.02 ? Y : this.groundY; const ex = P[c + 2]; f.pitch += (pt - f.pitch) * damp(28, dt); const hl = Math.max(0, f.pitch); f.ank.set(f.pos.x - Math.sin(f.yaw) * (hl * -.05), f.pos.y + lift + D.ank + Math.sin(hl) * .13 + ex * (1 - fw), f.pos.z - Math.cos(f.yaw) * (hl * -.05));
      if (fw > 0) { // 몸에 붙은 발(구르기·도약)
        const hp = D.hip + P[C.hh]; va.set(P[c], ex + D.ank - hp, P[c + 1]).applyQuaternion(this.qB); va.x += X; va.z += Z; va.y += Y + hp; f.ank.lerp(va, fw); if (fw > .5) { f.pos.x = va.x; f.pos.z = va.z; f.k = 1; f.sw = false; f.yaw += wrap(yaw - f.yaw) * damp(40, dt); } if (Y >= 0 && f.ank.y < D.ank && P[C.sk] < .01) f.ank.y = D.ank; }
    }
  }
  solveLegs(dt) {
    const D = this.D, turn = this.first ? 9 : Math.max(.02, dt * 18); for (let i = 0; i < 2; i++) { const l = this.legs[i], f = this.feet[i], sd = i ? -1 : 1; l.root.set(sd * D.hipW, -.04, 0).applyQuaternion(this.qP).add(this.pel); pole.set(sd * (D.knee ?? .22), .12, 1).applyQuaternion(this.qP); va.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)); pole.addScaledVector(va, .5 * (1 - this.P[C.fw])); solve(l, f.ank, pole, this.qP, turn); }
  }
  capsules() { const D = this.D, c = this.caps, L = this.legs; c[0].a.copy(this.pel); c[0].b.copy(this.che); c[0].r = D.body[1] * .82; c[1].a.copy(this.che); c[1].b.copy(this.shc); c[1].r = D.body[1] * .9; for (let i = 0; i < 2; i++) { c[2 + i * 2].a.copy(L[i].root); c[2 + i * 2].b.copy(L[i].mid); c[3 + i * 2].a.copy(L[i].mid); c[3 + i * 2].b.copy(L[i].end); c[2 + i * 2].r = c[3 + i * 2].r = D.legR || .09; } }
  // ── 뼈 행렬 쓰기 ──
  bq(i, at, q, b, k = 1) { const s = this.D.s * k, x = q.x, y = q.y, z = q.z, w = q.w, m = i * 16, M = this.M; const a = 1 - 2 * (y * y + z * z), e = 2 * (x * y + w * z), f = 2 * (x * z - w * y), g = 2 * (x * y - w * z), h = 1 - 2 * (x * x + z * z), j = 2 * (y * z + w * x), l = 2 * (x * z + w * y), n = 2 * (y * z - w * x), o = 1 - 2 * (x * x + y * y); this.b9(m, M, s, a, e, f, g, h, j, l, n, o, at, b); }
  bb(i, at, X, Y, Z, b, k = 1) { this.b9(i * 16, this.M, this.D.s * k, X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z, at, b); }
  b9(m, M, s, a, e, f, g, h, j, l, n, o, at, b) { M[m] = a * s; M[m + 1] = e * s; M[m + 2] = f * s; M[m + 3] = 0; M[m + 4] = g * s; M[m + 5] = h * s; M[m + 6] = j * s; M[m + 7] = 0; M[m + 8] = l * s; M[m + 9] = n * s; M[m + 10] = o * s; M[m + 11] = 0; let x = at.x, y = at.y, z = at.z; const u = this.D.s; x *= u; y *= u; z *= u; if (b) { x -= (a * b.x + g * b.y + l * b.z) * s; y -= (e * b.x + h * b.y + n * b.z) * s; z -= (f * b.x + j * b.y + o * b.z) * s; } M[m + 12] = x; M[m + 13] = y; M[m + 14] = z; M[m + 15] = 1; }
  flush(dt) {
    const D = this.D, N = this.B, P = this.P; this.bq(0, this.pel, this.qP, N[0]); this.bq(1, this.wai, this.qW, N[1]); this.bq(2, this.che, this.qC, N[2]); this.bq(3, this.hea, this.qH, N[3]);
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i], sd = i ? -1 : 1; this.bb(B.uaL + i, a.root, a.X, a.Ya, a.Za, null); this.bb(B.faL + i, a.mid, a.X, a.Yb, a.Zb, this.fb[i]);
      // 어깨 갑옷: 팔이 든 만큼 절반쯤 따라 든다
      va.copy(a.Ya).applyQuaternion(qi_.copy(this.qC).invert()); va.x += sd * .45; va.normalize(); vb.set(0, -1, 0); qa.setFromUnitVectors(vb, va); qb.identity().slerp(qa, D.paul ?? .45); this.qSh[i].slerp(qb, this.first ? 1 : damp(26, dt || .001)); qc.copy(this.qC).multiply(this.qSh[i]); vc.copy(a.root); this.bq(B.shL + i, vc, qc, N[4 + i]);
      this.hand(i, a); const l = this.legs[i], f = this.feet[i]; this.bb(B.thL + i, l.root, l.X, l.Ya, l.Za, null); this.bb(B.snL + i, l.mid, l.X, l.Yb, l.Zb, this.sb);
      va.copy(l.Ya).applyQuaternion(qi_.copy(this.qP).invert()); va.z += .1; va.normalize(); qa.setFromUnitVectors(vb.set(0, -1, 0), va); qb.identity().slerp(qa, D.tass ?? .7); qc.copy(this.qP).multiply(qb); this.bq(B.tsL + i, l.root, qc, this.tb[i]); this.foot(i, l, f);
    }
    this.bq(B.jaw, this.jawP(va), eul(qa, P[C.jw] * .6, 0, 0).premultiply(this.qH), D.jaw || null); D.extra?.(this, dt);
    if (this.cloth.length) { const n = dt > .02 ? 2 : 1; for (const c of this.cloth) { const [at, q, b] = this.anchor(c.anchor); if (dt > 1e-5) for (let k = 0; k < n; k++) c.step(Math.min(dt, .05) / n, at, q, b, this, this.time); else if (!c.live) c.step(1e-3, at, q, b, this, 0); c.write(this.M, D.s, vc.set(1, 0, 0).applyQuaternion(q)); } }
  }
  anchor(n) { const r = this.an ??= {}; return r[n] ??= n === 'head' ? [this.hea, this.qH, this.B[3]] : n === 'pelvis' ? [this.pel, this.qP, this.B[0]] : n === 'waist' ? [this.wai, this.qW, this.B[1]] : [this.che, this.qC, this.B[2]]; }
  jawP(o) { const j = this.D.jaw || V0; return o.copy(j).sub(this.B[3]).applyQuaternion(this.qH).add(this.hea); }
  hand(i, a) {
    const D = this.D, armed = !this.loose && (i ? D.armR : D.armL), sd = i ? -1 : 1, pw = this.P[i ? C.pr : C.pl], g = i ? 1 : this.loose ? 0 : Math.max(armed ? 1 : 0, this.grip2), j = i || !this.grip2 || D.armL ? i : 1; const S = this.wS[j], Ed = this.wE[j];
    // 빈손: 아래팔 축 그대로 + 엎침
    const c = Math.cos(pw * sd), s = Math.sin(pw * sd); hY.copy(a.Yb); hZ.copy(a.Zb).multiplyScalar(c).addScaledVector(a.X, s); if (i ? armed : g > 0) { va.copy(a.Yb).addScaledVector(S, -S.dot(a.Yb)).addScaledVector(Ed, .28); if (va.lengthSq() < 1e-4) va.copy(Ed); va.normalize(); vb.copy(S).negate(); hY.lerp(va, g).normalize(); hZ.lerp(vb, g); hZ.addScaledVector(hY, -hZ.dot(hY)).normalize(); }
    hX.crossVectors(hY, hZ); this.bb(B.hdL + i, a.end, hX, hY, hZ, null); hX.crossVectors(this.wS[i], this.wE[i]); this.bb(i ? B.wR : B.wL, this.wp[i], hX, this.wS[i], this.wE[i], null);
  }
  foot(i, l, f) { const c = this.P[C.fw]; hZ.set(Math.sin(f.yaw) * Math.cos(f.pitch), -Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch)); if (c > 0) { va.copy(l.Zb).addScaledVector(l.Yb, .35).normalize(); hZ.lerp(va, c).normalize(); } hY.set(0, 1, 0); if (c > 0) hY.lerp(va.copy(l.Yb).negate(), c); hX.crossVectors(hY, hZ).normalize(); hY.crossVectors(hZ, hX); this.bb(B.ftL + i, l.end, hX, hY, hZ, null); }
}
const V0 = V(), win = (a, lo) => a - TAU * Math.floor((a - lo) / TAU);
export { V, Q };
