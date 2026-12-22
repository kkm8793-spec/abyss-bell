// 죽음: 입자 래그돌(사람형·짐승), 뼈 무너짐(해골)
import * as T from 'three';
import { B, C, LIMIT, V, Q, clamp, fromPoints } from './model-rig.js';
import { D2R } from './model-geo.js';
const t = V(), u = V(), w = V(), X = V(), Y = V(), Z = V(), m4 = new T.Matrix4(), q1 = Q(), q2 = Q(), DOWN = V(0, -1, 0);
const rnd = (a, b) => a + Math.random() * (b - a), basis = (q, x, y) => { Y.copy(y).normalize(); X.copy(x).addScaledVector(Y, -x.dot(Y)).normalize(); Z.crossVectors(X, Y); return q.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); };
/** 막대로 이어진 입자들. 바닥 충돌·마찰 */
export class Sticks {
  constructor(n) { this.p = Array.from({ length: n }, () => V()); this.v = Array.from({ length: n }, () => V()); this.o = Array.from({ length: n }, () => V()); this.r = new Float32Array(n).fill(.06); this.s = []; this.w = new Float32Array(n).fill(1); }
  /** type 0 고정길이, 1 최소, 2 최대 */ link(a, b, L, k = 1, type = 0) { this.s.push([a, b, L, k, type]); }
  step(dt, g, fix) {
    const { p, v, o, r, s, w: wt } = this, d = Math.exp(-.7 * dt); for (let i = 0; i < p.length; i++) { v[i].y -= g * dt; v[i].multiplyScalar(d); o[i].copy(p[i]); p[i].addScaledVector(v[i], dt); }
    for (let it = 0; it < 6; it++) { for (let q = 0; q < s.length; q++) { const c = s[q], a = c[0], b = c[1], L = c[2], k = c[3], ty = c[4]; t.subVectors(p[b], p[a]); const l = t.length() || 1e-5; if (ty === 1 && l > L || ty === 2 && l < L) continue; const e = (l - L) / l * k, W = wt[a] + wt[b]; p[a].addScaledVector(t, e * wt[a] / W); p[b].addScaledVector(t, -e * wt[b] / W); } fix?.(); for (let i = 0; i < p.length; i++) if (p[i].y < r[i]) p[i].y = r[i]; }
    let mx = 0; for (let i = 0; i < p.length; i++) { v[i].subVectors(p[i], o[i]).multiplyScalar(1 / dt); const l = v[i].length(); if (l > 12) v[i].multiplyScalar(12 / l); if (p[i].y <= r[i] + .004) { const f = Math.exp(-10 * dt); v[i].x *= f; v[i].z *= f; if (v[i].y > 0) v[i].y *= .5; } mx = Math.max(mx, l); } this.mx = mx;
  }
}
const reach = (a, b, deg) => Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(deg * D2R));
/** 사람형 래그돌: 0 골반 1 어깨중심 2 머리 3,4 어깨 5,6 고관절 7,8 팔꿈치 9,10 손 11,12 무릎 13,14 발목, 15~18 무기 손잡이·끝(오른, 왼) */
export class BodyRag {
  constructor(R, dx, dz, force) {
    const D = R.D, K = this.K = new Sticks(19), p = K.p, A = R.arms, L = R.legs, len = D.sh[1] - D.hip, sw = D.sh[0], hw = D.hipW, s = D.s; this.R = R; this.t = 0; this.drop = .05 + Math.random() * .1; R.P[C.fw] = 1;
    p[0].copy(R.pel); p[1].copy(R.shc); p[2].copy(R.headC); for (let i = 0; i < 2; i++) { p[3 + i].copy(A[i].root); p[5 + i].copy(L[i].root); p[7 + i].copy(A[i].mid); p[9 + i].copy(A[i].end); p[11 + i].copy(L[i].mid); p[13 + i].copy(L[i].end); }
    const wl = this.wl = [D.tipL || .3, D.tipR || .3]; for (let i = 0; i < 2; i++) { p[15 + i * 2].copy(R.wp[1 - i]); p[16 + i * 2].copy(R.wp[1 - i]).addScaledVector(R.wS[1 - i], wl[1 - i]); }
    const rad = [D.body[1] * .7, D.body[1] * .75, (D.headR || .19) * .62, .09, .09, .09, .09, .06, .06, .05, .05, .08, .08, .07, .07, .03, .03, .03, .03]; rad.forEach((r, i) => K.r[i] = r); [2.5, 2.5, 1, 2, 2, 2, 2, .8, .8, .6, .6, 1, 1, .8, .8, .5, .3, .5, .3].forEach((m, i) => K.w[i] = 1 / m);
    const l = (...a) => K.link(...a); l(0, 1, len, 1, 2); l(0, 1, len * .8, 1, 1); l(3, 4, sw * 2); l(1, 3, sw); l(1, 4, sw); l(5, 6, hw * 2); l(0, 5, Math.hypot(hw, .04)); l(0, 6, Math.hypot(hw, .04)); const sd = Math.hypot(len, sw - hw), dg = Math.hypot(len, sw + hw); l(3, 5, sd * 1.04, .8, 2); l(4, 6, sd * 1.04, .8, 2); l(3, 6, dg * 1.02, .8, 2); l(4, 5, dg * 1.02, .8, 2); l(3, 5, sd * .72, .8, 1); l(4, 6, sd * .72, .8, 1); l(3, 6, dg * .8, .8, 1); l(4, 5, dg * .8, .8, 1);
    const hd = R.headC.distanceTo(R.shc), nk = Math.max(hd, D.neck - D.sh[1] + .11); l(1, 2, nk, 1, 2); l(1, 2, nk * .85, 1, 1); l(2, 3, Math.hypot(sw, nk) * .74, .7, 1); l(2, 4, Math.hypot(sw, nk) * .74, .7, 1); l(2, 0, (len + nk) * .82, .5, 1);
    for (let i = 0; i < 2; i++) { const a = A[i], g = L[i]; l(3 + i, 7 + i, a.a); l(7 + i, 9 + i, a.b); l(3 + i, 9 + i, reach(a.a, a.b, LIMIT.elbowMin + 14), 1, 1); l(3 + i, 9 + i, reach(a.a, a.b, 152), 1, 2); l(5 + i, 11 + i, g.a); l(11 + i, 13 + i, g.b); l(5 + i, 13 + i, reach(g.a, g.b, 52), 1, 1); l(5 + i, 13 + i, reach(g.a, g.b, 160), 1, 2); l(0, 7 + i, D.body[0] * 1.02, .6, 1); l(0, 9 + i, D.body[1] * 1.15, .6, 1); l(1, 9 + i, D.body[1] * 1.1, .6, 1); l(1, 11 + i, .34 * (D.th + D.sn), .7, 1); l(11 + i, 12 - i, .13, .4, 1); }
    l(13, 14, .16, .5, 1); l(15, 16, wl[1]); l(17, 18, wl[0]); this.held = [K.s.length, 0]; if (D.armR) { l(10, 15, 0); this.held[1]++; } if (D.armL) { l(9, 17, 0); this.held[1]++; }
    const f = clamp(force, 0, 12) * .6 / s, tw = rnd(-1, 1) * (1 + f * .25), up = (.35 + f * .16) * rnd(.7, 1.2), W = [.3, .62, .85, .62, .62, .22, .22, .6, .6, .75, .75, .05, .05, -.12, -.12, .5, .5, .5, .5]; const sx = -dz, sz = dx;
    for (let i = 0; i < 19; i++) { const side = i === 3 || i === 7 || i === 9 ? 1 : i === 4 || i === 8 || i === 10 ? -1 : 0, r = rnd(.85, 1.15) * W[i]; K.v[i].set(R.vx * .5 + dx * f * r + R.lft.x * 0 + R.fwd.x * side * tw + sx * rnd(-.3, .3), up * (W[i] > .5 ? 1 : .45), R.vz * .5 + dz * f * r + R.fwd.z * side * tw + sz * rnd(-.3, .3)); }
    this.bk = rnd(0, 1) < .5 ? 0 : 1; this.fix = this.fix.bind(this); R.loose = false;
  }
  /** 무릎은 골반 앞쪽으로만 굽는다 */
  fix() { const p = this.K.p; X.subVectors(p[5], p[6]); Y.subVectors(p[1], p[0]).normalize(); Z.crossVectors(X, Y).normalize(); for (let i = 0; i < 2; i++) { const h = p[5 + i], k = p[11 + i], a = p[13 + i]; t.subVectors(a, h); const l = t.length() || 1; t.multiplyScalar(1 / l); u.copy(Z).addScaledVector(t, -Z.dot(t)); const ul = u.length(); if (ul < .15) continue; u.multiplyScalar(1 / ul); w.subVectors(k, h); const d = w.dot(u); if (d < .015) { const e = (.015 - d) * .5; k.addScaledVector(u, e); h.addScaledVector(u, -e * .3); a.addScaledVector(u, -e * .5); } } }
  shift(x, z) { for (const p of this.K.p) { p.x += x; p.z += z; } }
  update(dt) {
    const R = this.R, D = R.D, K = this.K, p = K.p; this.t += dt; if (this.held && this.t > this.drop) { K.s.splice(this.held[0], this.held[1]); this.held = null; R.loose = true; for (const i of [16, 18]) K.v[i].addScaledVector(t.set(rnd(-1, 1), rnd(0, .6), rnd(-1, 1)), 1.2); }
    const n = Math.max(1, Math.ceil(dt / .018)); for (let i = 0; i < n; i++) K.step(dt / n, 13 / D.s, this.fix); this.write(dt);
  }
  write(dt) {
    const R = this.R, D = R.D, p = this.K.p; basis(R.qP, t.subVectors(p[5], p[6]), u.subVectors(p[1], p[0])); basis(R.qC, t.subVectors(p[3], p[4]), u.subVectors(p[1], p[0])); R.qW.copy(R.qP).slerp(R.qC, .5); R.pel.copy(p[0]);
    R.wai.set(0, D.waist - D.hip, 0).applyQuaternion(R.qP).add(R.pel); R.che.set(0, D.chest - D.sh[1], -(D.shZ || 0)).applyQuaternion(R.qC).add(p[1]); R.shc.copy(p[1]); R.hea.set(0, D.neck - D.chest, D.neckZ || 0).applyQuaternion(R.qC).add(R.che);
    w.subVectors(p[2], R.hea).normalize(); t.set(0, 1, 0).applyQuaternion(R.qC); w.addScaledVector(t, .6).normalize(); q1.setFromUnitVectors(t, w); q2.copy(q1).multiply(R.qC); R.qH.slerp(q2, 1 - Math.exp(-14 * dt)); R.headC.set(0, .13, .02).applyQuaternion(R.qH).add(R.hea);
    for (let i = 0; i < 2; i++) { const a = R.arms[i], l = R.legs[i]; a.root.copy(p[3 + i]); a.mid.copy(p[7 + i]); a.end.copy(p[9 + i]); fromPoints(a, R.qC); l.root.copy(p[5 + i]); l.mid.copy(p[11 + i]); l.end.copy(p[13 + i]); fromPoints(l, R.qP); }
    for (let i = 0; i < 2; i++) { const k = 1 - i; R.wp[k].copy(p[15 + i * 2]); t.subVectors(p[16 + i * 2], p[15 + i * 2]); if (t.lengthSq() < 1e-6) t.copy(R.wS[k]); q1.setFromUnitVectors(R.wS[k], t.normalize()); R.wE[k].applyQuaternion(q1); R.wS[k].copy(t); R.wE[k].addScaledVector(t, -R.wE[k].dot(t)).normalize(); if (!this.held) { w.set(R.wE[k].x, 0, R.wE[k].z).addScaledVector(t, -(R.wE[k].x * t.x + R.wE[k].z * t.z)); if (w.lengthSq() > .01) { R.wE[k].lerp(w.normalize(), 1 - Math.exp(-8 * dt)).addScaledVector(t, -R.wE[k].dot(t)).normalize(); } } }
    R.groundY = 0; R.capsules(); R.flush(dt);
  }
}
/** 해골: 뼈마다 따로 튀고 굴러 바닥에 눕는다. parts: [[뼈번호들], 반지름, 길이방향 로컬축 보정] */
export class Shatter {
  constructor(R, dx, dz, force) {
    const s = R.D.s, M = R.M; this.R = R; this.t = 0; this.M0 = M.slice(0, R.nb * 16); this.c = []; const D = R.D, f = clamp(force, 1, 12) * .5;
    const add = (bones, at, r, axis, k = 1) => { const c = { b: bones, p: at.clone().multiplyScalar(s), p0: at.clone().multiplyScalar(s), q: Q(), v: V(), w: V(), r: r * s, ax: axis ? axis.clone() : null, rest: false }; const h = c.p.y / (1.5 * s); c.v.set(dx * f * (.25 + .5 * h) * rnd(.4, 1.3) + rnd(-1, 1), rnd(.2, 1.6) + f * .22 * h, dz * f * (.25 + .5 * h) * rnd(.4, 1.3) + rnd(-1, 1)).multiplyScalar(k); c.w.set(rnd(-7, 7), rnd(-5, 5), rnd(-7, 7)); this.c.push(c); return c; };
    const mid = l => [t.copy(l.root).add(l.mid).multiplyScalar(.5).clone(), t.copy(l.mid).add(l.end).multiplyScalar(.5).clone()];
    this.pc = add([B.pelvis], R.pel, .09, V(0, 0, 1).applyQuaternion(R.qP)); this.cc = add([B.waist, B.chest, B.shL, B.shR], R.che, .13, V(1, 0, 0).applyQuaternion(R.qC)); add([B.head, B.jaw], R.headC, .1, null, 1.25);
    for (let i = 0; i < 2; i++) { const a = R.arms[i], l = R.legs[i], [a1, a2] = mid(a), [l1, l2] = mid(l); add([B.uaL + i], a1, .035, a.Ya); add([B.faL + i, B.hdL + i], a2, .035, a.Yb); add([B.thL + i], l1, .04, l.Ya); add([B.snL + i], l2, .035, l.Yb); add([B.ftL + i], l.end, .04, null); add([i ? B.wR : B.wL], t.copy(R.wp[i]).addScaledVector(R.wS[i], (i ? D.tipR : D.tipL) * .4 || .1).clone(), .03, R.wS[i]); }
    for (let i = 21; i < 26; i++) add([i], R.shc, .08, null);
  }
  shift(x, z) { const s = this.R.D.s; for (const c of this.c) { c.p.x += x * s; c.p.z += z * s; } }
  update(dt) {
    this.t += dt; const R = this.R, M = R.M, M0 = this.M0, s = R.D.s, n = dt > .02 ? 2 : 1, h = dt / n;
    for (let k = 0; k < n; k++) for (const c of this.c) {
      if (c.rest) continue; c.v.y -= 12 * h; c.p.addScaledVector(c.v, h); const a = c.w.length(); if (a > 1e-3) { q1.setFromAxisAngle(t.copy(c.w).multiplyScalar(1 / a), a * h); c.q.premultiply(q1); }
      let lie = 0; if (c.ax) { t.copy(c.ax).applyQuaternion(c.q); lie = Math.abs(t.y); } const fl = c.r + lie * .12 * s; if (c.p.y < fl) { c.p.y += (fl - c.p.y) * Math.min(1, h * 40); if (c.v.y < 0) { const im = -c.v.y; c.v.y = im > 1.2 ? im * .32 : 0; c.w.multiplyScalar(.7); } const f = Math.exp(-10 * h); c.v.x *= f; c.v.z *= f; c.w.multiplyScalar(Math.exp(-5 * h)); if (c.ax && lie > .02) { u.crossVectors(t, w.set(t.x, 0, t.z).normalize()); const sn = u.length(); if (sn > 1e-3) { q1.setFromAxisAngle(u.multiplyScalar(1 / sn), Math.asin(clamp(sn, 0, 1)) * Math.min(1, h * 10)); c.q.premultiply(q1); } } if (this.t > 1.2 && c.v.lengthSq() < .01 && lie < .05) c.rest = true; }
    }
    for (const c of this.c) { m4.makeRotationFromQuaternion(c.q); const e = m4.elements; for (const b of c.b) { const o = b * 16; for (let k = 0; k < 4; k++) { const x = M0[o + k * 4] - (k === 3 ? c.p0.x : 0), y = M0[o + k * 4 + 1] - (k === 3 ? c.p0.y : 0), z = M0[o + k * 4 + 2] - (k === 3 ? c.p0.z : 0); for (let r = 0; r < 3; r++) M[o + k * 4 + r] = e[r] * x + e[4 + r] * y + e[8 + r] * z + (k === 3 ? c.p.getComponent(r) : 0); } } }
    if (R.cloth.length) { this.q0P ??= R.qP.clone(); this.q0C ??= R.qC.clone(); this.pp ??= R.pel.clone(); this.pc0 ??= R.che.clone(); R.pel.copy(this.pc.p).multiplyScalar(1 / s); R.qP.copy(this.pc.q).multiply(this.q0P); R.che.copy(this.cc.p).multiplyScalar(1 / s); R.qC.copy(this.cc.q).multiply(this.q0C); const nc = R.ncap; R.ncap = 0; for (const c of R.cloth) { const [at, q, b] = R.anchor(c.anchor); c.step(Math.min(dt, .033), at, q, b, R, this.t); c.write(M, s, t.set(1, 0, 0).applyQuaternion(q)); } R.ncap = nc; }
  }
}
export { DOWN };
