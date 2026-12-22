// 마탄사수: 삼각모와 사냥 외투, 까마귀 연발 쇠뇌. 무기 좌표: +Y 총열, -Z 위, +X 왼쪽. 오른손 방아쇠 손잡이가 원점, 왼손 앞받침은 +.27(D.gap 음수).
import { Matrix4 } from 'three';
import { ball, blade, box, curve, loft, mix, mul, noise, ring, shell, ss, tube } from './model-geo.js';
import { B, S2, U, armTube, armW, band, boot, drape, fist, jag, legTube, legW, strap, torsoW } from './model-parts.js';
import { C, Q, V, clamp, eul, pose, smooth, solve } from './model-rig.js';

const R2D = 180 / Math.PI, STOCK = .3, FORE = .27;
// ── 자세 도우미: W = [방위, 고도, 비틀기]는 몸(진행 방향) 기준 총열 방향. bt = 가슴 좌표의 개머리판 위치(견착), R = 오른손 위치 ──
const qa = Q(), qi = Q(), S0 = V(), E0 = V();
function barrel(tw, pi, ro, [az, el, roll = 0]) {
  eul(qa, pi / R2D, tw / R2D, ro / R2D); qi.copy(qa).invert(); const a = az / R2D, e = el / R2D, r = roll / R2D, sa = Math.sin(a), ca = Math.cos(a), se = Math.sin(e), ce = Math.cos(e), sr = Math.sin(r), cr = Math.cos(r);
  S0.set(sa * ce, se, ca * ce).applyQuaternion(qi); E0.set(sa * se * cr + ca * sr, -ce * cr, ca * se * cr - sa * sr).applyQuaternion(qi);
  const A = Math.atan2(S0.x, S0.z), L = Math.asin(clamp(S0.y, -1, 1)), X = Math.cos(A), Y = Math.sin(A); return [A * R2D, L * R2D, Math.atan2(E0.x * X - E0.z * Y, -E0.y / Math.max(.05, Math.cos(L))) * R2D];
}
/** 키 목록에서 tw·pi·ro·W·bt·R을 이어받아 B(가슴 기준 총열)와 고개(hw: 정면 보기)를 채운다 */
function seq(keys) {
  let tw = 0, pi = 0, ro = 0, W = null, bt = null, R = null, face = 0; return keys.map(([t, o]) => {
    o = { ...o }; tw = o.tw ?? tw; pi = o.pi ?? pi; ro = o.ro ?? ro; if (o.W) W = o.W; if (o.bt) { bt = o.bt; R = null; } if (o.R) { R = o.R; bt = null; } if (o.face !== undefined) face = o.face; delete o.W; delete o.bt; delete o.face; o.tw = tw; o.pi = pi; o.ro = ro; o.hw ??= -tw * .62 + face;
    if (W) { o.B = barrel(tw, pi, ro, W); o.R = R || bt.map((v, i) => v + STOCK * [S0.x, S0.y, S0.z][i]); } return [t, o];
  });
}
const P = o => pose(seq([[0, o]])[0][1]).p;

// ── 두 손 잡기: 왼손이 방아쇠손보다 '앞'에 있다. model-rig의 solveArms는 뒤쪽 잡기만 되므로 이 직업만 바꿔 끼운다 ──
const ta = V(), tb = V(), po = V(), Sc = V(), qx = Q();
function gunArms(dt) {
  const D = this.D, P = this.P, turn = this.first ? 9 : Math.max(.02, dt * 15), g2 = clamp(P[C.g2], 0, 1), H = this.H ??= [V(), V()], A = this.arms; H[1].set(P[C.rx], P[C.ry], P[C.rz]); H[0].set(P[C.lx], P[C.ly], P[C.lz]); this.keepOut(H[1]); this.keepOut(H[0]);
  this.dirOf(P[C.ba], P[C.be], P[C.br], this.wS[1], this.wE[1]); this.dirOf(P[C.ca], P[C.ce], P[C.cr], this.wS[0], this.wE[0]); if (!this.cur?.stab) this.offGround(1, H[1], D.tipR); Sc.copy(this.wS[1]).applyQuaternion(qi.copy(this.qC).invert());
  if (g2 > 0) {
    let fore = FORE; for (let it = 0; it < 8; it++) { // 두 손이 모두 닿을 때까지 무기를 옮긴다
      let ex = 0, ey = 0, ez = 0, ne = 0; for (let i = 0; i < 2; i++) { ta.copy(H[1]); if (!i) ta.addScaledVector(Sc, fore); this.shoulder(i, ta); tb.subVectors(ta, A[i].root); const l = tb.length() || 1, m = clamp(l, A[i].min * 1.03, A[i].max * .992), w = i ? .8 : 1; if (Math.abs(l - m) > 1e-4) { ex += tb.x * (m / l - 1) * w; ey += tb.y * (m / l - 1) * w; ez += tb.z * (m / l - 1) * w; ne++; } }
      if (!ne) break; H[1].x += ex * g2; H[1].y += ey * g2; H[1].z += ez * g2; }
    ta.copy(H[1]).addScaledVector(Sc, fore); this.shoulder(0, ta); tb.subVectors(A[0].root, H[1]); const pd = tb.dot(Sc), m = A[0].max * .992, q = Math.sqrt(Math.max(0, pd * pd - tb.lengthSq() + m * m)); fore = clamp(clamp(fore, pd - q, pd + q), .16, .34); this.gapNow = -fore; ta.copy(H[1]).addScaledVector(Sc, fore); H[0].lerp(ta, g2); if (g2 < .5) this.keepOut(H[0]);
  } this.grip2 = g2;
  for (let i = 1; i >= 0; i--) {
    const a = A[i], sd = i ? -1 : 1; this.shoulder(i, H[i]); tb.subVectors(H[i], a.root).normalize(); po.set(sd * (.6 + .25 * tb.y), -.7, -.35 + .65 * tb.y); const cr = Math.max(0, -sd * tb.x); po.x += sd * cr * .9; po.y += cr * .35; po.z += cr * .75; const sw = P[i ? C.er : C.el]; if (Math.abs(sw) > 1e-3) po.applyQuaternion(qx.setFromAxisAngle(tb, -sd * sw));
    a.root.applyQuaternion(this.qC).add(this.shc); ta.copy(H[i]).applyQuaternion(this.qC).add(this.shc); po.applyQuaternion(this.qC); solve(a, ta, po, this.qC, turn);
  }
  this.wp[1].copy(A[1].end); this.wp[0].copy(A[0].end);
}

// ── 떠 있는 뼈: x0 손에 든 덫(던지기 전까지만), x1 일곱 발 탄창(쏠 때마다 1/7 바퀴), x2 노리쇠(쏘면 뒤로) ──
const DRUM = [0, .15, -.075], BOLT = [0, .155, -.139], at = V(), ax = V(), qw = Q(), qr = Q(), Zax = V(0, 1, 0);
function extra(R, dt = 0) {
  const st = R.gun ??= { a: 0, to: 0, t: 0, sl: 0, cl: null }, c = R.cur, S = R.wS[1], E = R.wE[1]; ax.crossVectors(S, E);
  if (c?.add?.shot) { const p = st.cl === c ? st.t : 0; if (c.add.spin) { st.to += dt * 22; st.sl = .5 + .5 * Math.sin(R.time * 40); } else if (R.t >= c.hit && (p < c.hit || R.t < p)) { st.to += Math.PI * 2 / 7; st.sl = 1; } st.t = R.t; } st.cl = c; st.a += (st.to - st.a) * (1 - Math.exp(-26 * dt)); st.sl *= Math.exp(-13 * dt);
  M4.makeBasis(ax, S, E); qw.setFromRotationMatrix(M4);
  at.copy(R.wp[1]).addScaledVector(ax, DRUM[0]).addScaledVector(S, DRUM[1]).addScaledVector(E, DRUM[2]); R.bq(B.x1, at, qr.setFromAxisAngle(Zax, st.a).premultiply(qw), null);
  at.copy(R.wp[1]).addScaledVector(S, BOLT[1] - .055 * st.sl).addScaledVector(E, BOLT[2]); R.bq(B.x2, at, qw, null);
  const show = c?.add?.trap ? smooth(.1, .17, R.t) * (R.t < c.hit ? 1 : 0) : 0, a = R.arms[0]; at.copy(a.end).addScaledVector(a.Yb, .075).addScaledVector(R.lft, .01); eul(qr, 1.25, R.t * 1.5, 0).premultiply(R.qC); R.bq(B.x0, at, qr, null, Math.max(show, 1e-4));
}
const M4 = new Matrix4();

// ── 기본 자세 ──
const LOW = { W: [24, -36, 8], bt: [-.17, -.06, .15] };
const gI = P({ tw: -30, pi: 3, ro: 3, hy: -16, hr: -3, F: [.12, .13, -.12, -.1], hx: -.012, ...LOW, L: [.2, -.3, .4], g2: 1, hn: 4, er: 10, el: -6 });
const gW = P({ tw: -20, pi: 7, ro: 0, hy: -8, F: [.09, 0, -.09, 0], W: [28, -30, 8], bt: [-.18, -.1, .15], L: [.2, -.3, .4], g2: 1, hn: 0, er: 10, el: -4 });
const gR = P({ tw: -10, pi: 17, ro: 0, hh: -.03, F: [.085, 0, -.085, 0], W: [52, -6, 14], bt: [-.26, -.2, .12], L: [.2, -.3, .4], g2: 1, hn: -6, er: 14, el: 0 });

// ── 클립 ── (add: 떠 있는 뼈에게 알리는 표시. shot 발사, spin 난사, trap 왼손에 덫)
const tag = o => Object.assign(() => {}, o), SHOT = tag({ shot: true }), SPIN = tag({ shot: true, spin: true }), TRAP = tag({ trap: true });
const ST = { F: [.13, .24, -.15, -.2] };
/** 연발 한 발: k 반동 방향(±1) */
const shot = k => {
  const aim = { tw: -38 - k * 2, pi: 9, ro: -k, W: [0, -2, 6 * k], bt: [-.15, -.05, .16], g2: 1, hx: 0, hz: .02, hh: -.06, hy: -20 - k * 3, hn: 8, er: 26, el: 4, ...ST };
  return [seq([[0, { ...aim, pi: 7, W: [2 * k, -4, 6 * k], hz: .01 }], [.2, aim], [.3, { ...aim, pi: 10 }], [.42, { tw: -42 - k * 4, pi: 3, ro: -3 * k, W: [-3 * k, 7, 10 * k], bt: [-.155, -.035, .115], hz: -.035, hh: -.075, hn: 4 }], [.66, { tw: -39 - k * 2, pi: 7, ro: -k, W: [k, -1, 7 * k], bt: [-.15, -.05, .15], hz: .005, hh: -.06, hn: 7 }], [1, { ...aim, pi: 8, W: [k, -3, 5 * k] }]]), { hit: .3, add: SHOT }];
};
const clips = {
  atk1: shot(1), atk2: shot(-1),
  pierce: [seq([[0, { tw: -30, pi: 6, ro: 2, W: [16, -26, 6], bt: [-.17, -.07, .16], g2: 1, F: [.13, .16, -.13, -.12], hx: 0, hz: 0, hh: -.03, hy: -16, hn: 4, er: 12, el: 0 }], [.2, { tw: -48, pi: 6, ro: 5, W: [0, 3, 2], bt: [-.145, -.015, .17], F: [.15, .34, -.18, -.26], hz: .01, hh: -.13, hy: -30, hn: 14, er: 34, el: 6 }], [.34, { tw: -50, pi: 11, ro: 6, W: [0, -2, 0], hz: .05, hh: -.16, hn: 17 }], [.45, { tw: -50, pi: 12, ro: 6, W: [0, -2, 0], hz: .06, hh: -.165, hn: 18 }],
    [.53, { tw: -64, pi: -13, ro: -5, W: [-12, 34, -10], bt: [-.16, .01, .1], hz: -.14, hh: -.1, hy: -36, hn: 2, F: [.14, .2, -.2, -.36] }], [.63, { tw: -60, pi: -9, W: [-10, 26, -8], hz: -.16, hh: -.14 }], [.8, { tw: -42, pi: 5, ro: 2, W: [4, -6, 2], bt: [-.155, -.04, .15], hz: -.06, hh: -.1, hy: -24, hn: 8 }], [1, { tw: -32, pi: 6, ro: 2, W: [18, -26, 6], bt: [-.17, -.06, .15], hz: 0, hh: -.04, hy: -16, hn: 4, F: [.13, .16, -.14, -.14] }]]), { hit: .45, add: SHOT }],
  plant: [seq([[0, { tw: -24, pi: 8, ro: 2, W: [22, -24, 6], bt: [-.18, -.08, .15], g2: 1, L: [.2, -.4, .22], F: [.13, .16, -.13, -.12], hx: 0, hz: 0, hh: -.04, hy: -12, hn: 6, er: 12, el: 0 }], [.16, { tw: 10, pi: 20, ro: -4, W: [4, 44, 10], R: [-.33, -.2, .24], g2: 0, L: [.23, -.47, .04], hh: -.22, hz: -.03, hn: 14, hy: 6, F: [.15, .3, -.16, -.2], el: 20, er: 0 }], [.29, { tw: 30, pi: 27, ro: -6, W: [0, 46, 10], R: [-.37, -.16, .2], L: [.29, -.45, -.1], hh: -.33, hz: -.02, hn: 6, hy: 12, F: [.16, .4, -.17, -.24], el: 28, face: 0 }],
    [.45, { tw: -30, pi: 33, ro: 4, W: [-6, 40, 10], R: [-.38, -.16, .18], L: [.12, -.24, .5], hh: -.38, hz: .1, hn: -4, hy: -14, el: 0 }], [.56, { tw: -40, pi: 27, L: [.06, -.03, .54], W: [-4, 32, 10], hh: -.34, hz: .11, hn: -12 }], [.74, { tw: -30, pi: 16, L: [.14, -.12, .46], W: [4, 4, 8], R: [-.32, -.2, .24], hh: -.2, hz: .05, hn: -2 }], [1, { tw: -26, pi: 8, ro: 2, W: [20, -20, 6], bt: [-.18, -.08, .15], g2: 1, L: [.2, -.26, .4], hh: -.05, hz: 0, hn: 4, hy: -12, F: [.13, .16, -.14, -.12], er: 12 }]]), { hit: .45, add: TRAP }],
  blast: [seq([[0, { tw: -20, pi: 14, ro: 0, W: [0, -8, 0], R: [-.17, -.33, .27], g2: 1, F: [.14, .2, -.14, -.16], fw: 0, fly: 0, fry: 0, hx: 0, hz: .04, hh: -.12, hy: -10, hn: 0, er: 0, el: 0 }], [.18, { tw: -26, pi: 25, W: [0, -9, 0], R: [-.17, -.32, .28], hz: .1, hh: -.24, hn: -10 }], [.3, { tw: -26, pi: 20, W: [0, -8, 0], hz: .07, hh: -.18, hn: -8, fw: .25 }],
    [.42, { tw: -34, pi: -12, ro: -4, W: [-4, 12, -8], R: [-.2, -.33, .2], fw: 1, F: [.13, .36, -.14, .1], fly: .32, fry: .2, hz: -.12, hh: .06, hn: 10 }], [.62, { tw: -32, pi: 6, ro: 0, W: [0, 2, -4], R: [-.18, -.33, .24], F: [.13, .34, -.14, .02], fly: .36, fry: .3, hz: -.1, hh: .1, hn: 4 }], [.84, { tw: -28, pi: 20, W: [2, -8, 0], F: [.15, .26, -.16, -.24], fly: .04, fry: .02, fw: .8, hz: 0, hh: -.16, hn: -6 }], [.91, { pi: 26, fw: 0, fly: 0, fry: 0, hh: -.27, hz: .03 }], [1, { tw: -28, pi: 13, W: [10, -14, 4], R: [-.17, -.3, .28], hh: -.14, hz: .02, hn: 0, F: [.14, .22, -.15, -.18] }]]), { hit: .3, air: true, legs: 'air', add: SHOT }],
  spinfire: [seq([[0, { yo: 0, tw: -22, pi: 9, ro: 5, W: [0, -3, 0], R: [-.15, -.3, .3], g2: 1, F: [.16, .14, -.17, -.14], fw: 1, fly: 0, fry: .09, hh: -.12, hx: 0, hz: 0, hy: -10, hn: 2, er: 8, el: 0 }], [.25, { yo: 90, ro: -3, pi: 12, W: [0, -5, 0], fly: .07, fry: 0 }], [.5, { yo: 180, ro: 5, pi: 9, W: [0, -2, 0], fly: 0, fry: .09 }], [.75, { yo: 270, ro: -3, pi: 12, W: [0, -5, 0], fly: .07, fry: 0 }], [1, { yo: 360, ro: 5, pi: 9, W: [0, -3, 0], fly: 0, fry: .09 }]]), { loop: true, air: true, add: SPIN }],
  ult: [seq([[0, { tw: -24, pi: 6, ro: 2, W: [22, -24, 6], bt: [-.18, -.08, .15], g2: 1, L: [.2, -.3, .3], F: [.13, .14, -.13, -.1], hx: 0, hz: 0, hh: -.02, hy: -10, hn: 4, er: 8, el: 0 }], [.15, { tw: -8, pi: 10, ro: 0, W: [14, 54, 0], R: [-.15, -.29, .28], g2: 0, L: [.17, -.36, .19], hh: -.1, hn: 14, hy: -4 }], [.27, { tw: -14, pi: 15, W: [16, 60, 0], R: [-.14, -.28, .28], L: [.14, -.12, .32], hh: -.15, hn: 12, el: 10 }],
    [.35, { tw: -16, pi: 13, W: [15, 62, 0], L: [.03, -.12, .33], g2: .25, hh: -.14, hn: 8 }], [.5, { tw: -10, pi: -13, ro: -3, W: [6, 80, 0], R: [-.1, .02, .36], g2: 1, L: [0, .2, .42], hh: .045, hz: -.03, hn: -20, F: [.18, .16, -.18, -.14], el: 6, er: 14 }], [.6, { pi: -16, W: [4, 84, 0], R: [-.1, -.04, .35], hh: .02, hn: -24 }], [.82, { pi: -12, W: [6, 80, 0], R: [-.1, -.02, .36], hh: .03, hn: -20 }], [1, { tw: -22, pi: 5, ro: 2, W: [22, -10, 6], bt: [-.18, -.07, .15], hh: -.02, hz: 0, hn: 2, F: [.13, .14, -.13, -.1], er: 8, el: 0 }]]), { hit: .5, add: SHOT }],
  dodge: [seq([[0, { bp: 0, tw: -14, pi: 22, ro: 0, W: [58, 8, 0], R: [-.17, -.27, .25], g2: 1, L: [.2, -.25, .35], F: [.13, .1, -.13, -.12], fw: .4, fly: 0, fry: 0, hh: -.18, hx: 0, hz: 0, hn: 10, hy: 0, er: 0, el: 0 }], [.16, { bp: 70, tw: -8, pi: 46, W: [66, 22, 0], R: [-.15, -.25, .24], fw: 1, F: [.12, .22, -.12, .1], fly: .2, fry: .2, hh: -.38, hn: 32 }], [.45, { bp: 185, pi: 56, F: [.12, .3, -.12, .24], fly: .3, fry: .28, hh: -.45 }], [.74, { bp: 300, pi: 44, F: [.13, .24, -.13, .02], fly: .1, fry: .1, hh: -.4 }], [1, { bp: 360, tw: -24, pi: 14, W: [30, -14, 6], R: [-.12, -.22, .3], fw: 0, F: [.14, .18, -.14, -.14], fly: 0, fry: 0, hh: -.14, hn: 0 }]]), { air: true, legs: 'roll' }],
};

// ── 천: 외투 왼자락·오른자락(뒤트임으로 갈라짐), 땋은 머리 ──
const tail = s => ({ cols: 4, rows: 6, anchor: 'pelvis', legs: true, drag: 1.8, grav: 10, wind: .55, r: .03, stiff: 1.1, hstiff: .35, rest: (u, v) => { const a = s * (.62 + 2.36 * u), k = Math.pow(v, .8); return [Math.sin(a) * (.163 + .135 * k), 1.06 - v * .76, Math.cos(a) * (.128 + .15 * k) - .015 * v]; } });
const BRAID = [[.118, 1.445, .138], [.116, 1.385, .164], [.112, 1.32, .173], [.107, 1.255, .171], [.102, 1.19, .160], [.099, 1.125, .152]];

export const gunner = {
  height: 1.88, reach: 1.05, glow: '#ffa22e', glowK: 1.35,
  D: { s: 1, hip: .98, waist: 1.11, chest: 1.275, neck: 1.525, sh: [.176, 1.44], ua: .285, fa: .285, th: .475, sn: .46, ank: .08, hipW: .094, body: [.175, .15], headR: .17, legR: .088, gap: -FORE, armR: true, tipR: .66, tipZ: -.111, baseR: .24, paul: .36, clav: .055, toe: .3, turn: 34, idle: gI, walk: gW, run: gR, extra,
    gait: { arm: .035, lean: 1.05, L0: .87, L1: .42, roll: .75, sway: .8, kick: 1.1, fx(b, ph, m, r, R) { if (R.solveArms !== gunArms) R.solveArms = gunArms; } } },
  cloth: [tail(1), tail(-1), { cols: 1, rows: 6, anchor: 'chest', body: true, drag: 2.2, grav: 9, wind: .35, r: .012, stiff: 5, rest: (u, v) => { const i = Math.min(4, Math.floor(v * 5)), t = v * 5 - i, a = BRAID[i], c = BRAID[i + 1]; return a.map((q, k) => q + (c[k] - q) * t); } }],
  /** 조각 파일을 못 읽었을 때의 예비 모습 */
  build(b, D, cl) {
    const W = torsoW(D), LT = '#2a1f1a', LTL = '#4a3527', OCH = '#a8662a', BR = '#b98a3e', SK = '#c49a80', HAIR = '#5a2418', le = { r: .6, m: .05, edge: 1.7, nz: .25 }, br = { r: .34, m: .8, edge: '#f0cc82' }, st = { r: .34, m: .75, edge: '#cfd6e2' };
    b.add(loft([[.9, .16, .125], [.98, .165, .13], [1.09, .135, .11], [1.18, .15, .122], [1.3, .172, .14], [1.4, .16, .12], [1.47, .09, .085]], 16), { ...le, c: [LT, LTL], w: W });
    b.add(shell((u, v) => { const a = -.3 + .6 * u, y = 1.06 + .36 * v, r = .125 + .03 * Math.sin(v * 2.6); return [Math.sin(a) * r * 1.2, y, Math.cos(a) * r + .012]; }, 6, 6, .01), { ...le, c: '#6b5230', edge: BR, w: W });
    b.add(band(1.02, .175, .14, 1.065, .168, .134, .014, 18), { ...le, c: '#1b1512', w: W }); b.add(box(.05, .045, .015, .005).at(0, 1.043, .148), { ...br, c: BR, b: B.waist });
    for (const i of [0, 1]) drape(b, cl[i], { nu: 9, nv: 12, th: .012, rip: .012, folds: 2, hem: u => jag(u, .08, 5, i), c: (u, v, t) => t === 2 ? OCH : mul(mix(LTL, LT, v), .9 + .3 * noise(u * 8, v * 6, 1)) });
    for (let i = 0; i < 7; i++) { const k = i / 6, x = -.12 + .23 * k, y = 1.39 - .27 * k; b.add(ball(.013, 7, 6, 1, 2.1, 1).rot(0, 0, 50).at(x, y, .152 + .014 * Math.sin(k * 3)), { ...br, c: BR, w: W }); }
    const cw = (x, y) => { const k = ss(1.46, 1.28, y) * .6 * ss(.1, .22, Math.abs(x)); return [B.chest, 1 - k, x > 0 ? B.shL : B.shR, k]; };
    b.add(shell((u, v) => { const a = -u * Math.PI * 2, k = v ** .7; return [Math.sin(a) * (.085 + .175 * k), 1.515 - .19 * v ** 1.2 - .03 * Math.abs(Math.sin(a)) * v, Math.cos(a) * (.085 + .1 * k)]; }, 28, 5, .014, { closed: true }), { ...le, c: [LT, LTL], edge: BR, w: cw });
    b.add(loft([[1.46, .07, .07], [1.53, .062, .064], [1.58, .075, .08]], 12, { cap1: false }), { ...le, c: LTL, b: B.chest });
    const hd = { b: B.head }; b.add(ball(.09, 14, 11, .88, 1.22, 1.02).at(0, 1.64, .01), { ...hd, c: SK, r: .6 }); b.add(ball(.02, 6, 5, .7, 1, 1).at(0, 1.622, .1), { ...hd, c: SK, r: .6 }); for (const s of S2) { b.add(ball(.011, 6, 5, 1.4, .7, .6).at(s * .032, 1.645, .088), { ...hd, c: '#e8ded0', r: .3 }); b.add(ball(.006, 5, 4).at(s * .032, 1.645, .094), { ...hd, c: '#2a1a10', r: .2 }); }
    b.add(ball(.1, 12, 9, .94, 1.05, 1).at(0, 1.66, -.022), { ...hd, c: HAIR, r: .55 }); b.add(tube(curve([[.05, 1.6, -.08], [.11, 1.52, -.02], [.11, 1.45, .12], [.112, 1.32, .186], [.098, 1.13, .184]], 14), t => .026 - .01 * t, 7), { c: HAIR, r: .5, w: (x, y) => y > 1.45 ? [B.chest, 1] : cl[2].weights(0, (1.445 - y) / .32) });
    b.add(shell((u, v) => { const a = u * Math.PI * 2, r = .085 + .1 * v, up = v * v * (.055 + .03 * Math.cos(a * 3)); return [Math.sin(a) * r, 1.705 + up, Math.cos(a) * r * 1.1 - .005]; }, 30, 4, .01, { closed: true }), { ...le, ...hd, c: LT, edge: BR }); b.add(loft([[1.7, .092, .1], [1.77, .085, .092], [1.81, .06, .065]], 14, { dome: .01 }), { ...le, ...hd, c: LTL });
    for (const s of S2) {
      b.add(armTube(D, s, [.058, .052, .046, .046, .036], 10), { ...le, c: [LTL, LT], w: armW(D, s) }); b.add(loft([[D.ua + .1, .052, .052], [D.ua + .19, .058, .058]], 12, { cap0: false, cap1: false }).mx(s), { ...le, c: LTL, edge: BR, b: U(s, 'fa') }); fist(b, s, { c: '#2b211c', c2: '#3a2b22', k: .86 });
      b.add(legTube(D, s, [.088, .078, .056, .06, .042], 10), { ...le, c: '#2c2724', w: legW(D, s) }); b.add(loft([[D.th + .02, .07, .074], [D.th + .16, .062, .068], [D.th + D.sn, .05, .056]], 12, { cap0: false }).mx(-s), { ...le, c: '#33241b', b: U(s, 'sn') }); boot(b, s, D, { c: '#2a1d16', w: .045, len: .185 });
    }
    const w = { b: B.wR, ao: .5 }, wood = { ...w, c: ['#3a2114', '#6b4023'], r: .6, nz: .4 }; b.add(tube(curve([[0, -.33, .02], [0, -.2, .015], [0, -.06, 0], [0, .1, 0], [0, .45, -.01]], 14), t => t < .35 ? [.02, .05 - .09 * t] : .018, 8), wood); b.add(box(.05, .15, .11, .012).at(0, .15, -.075), { ...w, ...st, c: '#3d414c' });
    b.add(tube([[0, .2, -.111], [0, .62, -.111], [0, .66, -.111]], [.022, .021, .034], 8), { ...w, ...st, c: '#4b505d' }); b.add(ball(.03, 8, 6, .5, 1, 1).at(0, .15, -.13), { ...w, c: '#1a1008', e: -2 }); for (const s of S2) b.add(tube(curve([[s * .02, .4, -.115], [s * .16, .41, -.118], [s * .27, .32, -.122], [s * .29, .36, -.122]], 10), t => [.014 * (1 - .6 * t), .02 * (1 - .6 * t)], 6), { ...w, ...st, c: '#6b7180' });
    b.add(ball(.055, 12, 8, 1, 1.1, 1).at(0, 0, 0), { ...st, c: '#4b505d', b: B.x1 }); b.add(box(.02, .05, .02, .005), { ...br, c: BR, b: B.x2 }); b.add(ball(.06, 10, 6, 1, .4, 1), { ...st, c: '#3b3f4a', b: B.x0 });
    b.add(strap([[-.14, 1.42, .11], [0, 1.25, .16], [.13, 1.1, .14]], .02, .008, 10), { ...le, c: '#4a3020', w: W });
  },
  clips,
};
