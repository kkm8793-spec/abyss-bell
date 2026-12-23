// 3장의 몸: 문지기(warden), 기억 속의 모르반(echo). '나'는 영웅의 몸을 그대로 쓰고 보스다운 동작 셋만 얹는다
import { ball, box, loft, ring, tube } from './model-geo.js';
import { B, S2, U, armTube, armW, boot, drape, eyes, fist, legTube, legW, torsoW } from './model-parts.js';
import { C, Q, V, clip, damp, eul, pose } from './model-rig.js';
import { BOSSES } from './model-boss.js';
const P = o => pose(o).p, t1 = V(), t2 = V(), q1 = Q(), q2 = Q(), D0 = V(), { digger, ringer } = BOSSES;

/** 영웅 뼈대에 얹는 동작: 무릎 꿇은 빈틈(반복), 팔을 벌리며 외침, 물약 마시기 */
export const SELF_CLIPS = {
  stagger: clip([[0, { tw: 6, pi: 38, ro: 4, hh: -.4, hz: 0, hx: 0, hy: 0, hp: 0, fw: 0, F: [.15, .24, -.13, -.34], R: [-.24, -.3, .34], B: [-30, -40, 0], g2: 0, L: [.18, -.42, .32], hn: 22, hw: 0 }], [.5, { pi: 44, ro: -3, hh: -.42, hn: 30 }], [1, { pi: 38, ro: 4, hh: -.4, hn: 22 }]], { loop: true }),
  roar: clip([[0, { tw: 0, pi: 10, ro: 0, hh: -.04, hz: 0, hx: 0, hy: 0, F: [.14, .06, -.14, -.05], R: [-.24, -.38, .22], B: [-20, -30, 0], g2: 0, L: [.24, -.38, .22], hn: 14 }], [.22, { pi: 24, hh: -.16, R: [-.2, -.34, .34], L: [.2, -.34, .34], hn: 20 }], [.4, { pi: -14, hh: .0, R: [-.5, .0, .12], B: [-70, 30, 0], L: [.5, .02, .12], hn: -26 }], [.75, { pi: -12, R: [-.51, .03, .1], L: [.51, .05, .1], hn: -28 }], [1, { pi: 6, hh: -.04, R: [-.26, -.38, .24], B: [-20, -20, 0], L: [.26, -.4, .22], hn: 0 }]], { hit: .4 }),
  drink: clip([[0, { tw: 0, pi: 4, ro: 0, hh: -.03, R: [-.28, -.4, .16], B: [-20, -30, 0], g2: 0, L: [.24, -.42, .16], hn: 0, hx: 0, hz: 0 }], [.25, { L: [.16, -.2, .34], pi: 8, hn: 10 }], [.42, { tw: -8, L: [.05, .1, .27], pi: -8, hn: -22, el: 20 }], [.85, { L: [.04, .13, .26], pi: -10, hn: -30 }], [1, { tw: 0, L: [.24, -.4, .18], pi: 4, hn: 0, el: 0 }]], {}),
};
/** 이미 있는 클립을 빌려 고친다: 타격 시점을 옮기고(a→b), 몸 숙임을 바꾸고, 왼팔을 갈아 끼운다 */
function borrow([keys, o], { a = 0, b = a, pi = 0, hn = 0, set = null, drop = [] } = {}) { return [keys.map(([t, k], i) => { const q = { ...k }; for (const d of drop) delete q[d]; if (q.pi !== undefined) q.pi += pi; if (q.hn !== undefined) q.hn += hn; if (set) Object.assign(q, typeof set === 'function' ? set(t, i) : set); return [a ? (t < a ? t * b / a : b + (t - a) * (1 - b) / (1 - a)) : t, q]; }), { ...o, ...(a && o.hit ? { hit: b } : {}) }]; }

// ═════════════════════ 문지기 ═════════════════════ 오른손 큰 열쇠, 왼손 문짝
const SH = { L: [.36, -.26, .36], C: [14, 86, 0], g2: 0 }, guard = o => borrow(o[0], { ...o[1], set: SH });
const wD = {
  s: 1.62, hip: .86, waist: 1.0, chest: 1.17, neck: 1.41, neckZ: .07, sh: [.36, 1.36], shZ: .01, ua: .36, fa: .38, th: .4, sn: .38, ank: .1, hipW: .15, body: [.36, .31], headR: .2, headP: -.04, legR: .15, gap: .32, armR: true, tipR: 1.12, baseR: .66, armL: true, tipL: .5, baseL: .1, turn: 7, paul: .45, toe: .35, stepT: 1.4, clav: .07, freeL: .15, freeR: .1, breath: 1.3,
  idle: P({ pi: 13, tw: -14, hh: -.05, hy: -8, F: [.27, .14, -.27, -.12], R: [-.38, -.2, .3], B: [172, 46, 80], ...SH, hn: 4, er: 6, el: 10 }), walk: P({ pi: 17, tw: -10, hh: -.05, F: [.23, 0, -.23, 0], R: [-.38, -.2, .3], B: [172, 44, 80], ...SH, hn: 0, el: 10 }), run: P({ pi: 28, tw: -18, hh: -.1, F: [.22, 0, -.22, 0], R: [-.4, -.24, .22], B: [176, 34, 80], L: [.24, -.18, .46], C: [2, 84, 0], g2: 0, hn: -12, el: 12 }),
  gait: { L0: .74, L1: .36, arm: .08, lift: .08, roll: 2.8, sway: 1.5, bob: 2, run0: 2.4, run1: 5 },
};
const dg = digger.clips, W0 = { pi: -9 };
const warden = {
  rim: ['#ffd9a0', .5], height: 2.95, reach: 2.4, spd: 2.5, flinch: .2, death: 'boss', deathDur: 1.9, D: wD, bake: { cell: .045 },
  cloth: [{ cols: 9, rows: 5, closed: true, anchor: 'pelvis', legs: true, drag: 1.2, grav: 12, r: .06, stiff: 1.6, hstiff: .3, rest: (u, v) => { const a = u * 6.2832; return [Math.sin(a) * (.29 + .13 * v), .98 - v * .62, Math.cos(a) * (.25 + .13 * v)]; } }],
  build(b, D, cl) { // 조각을 못 읽었을 때의 예비 모델
    const W = torsoW(D), wood = { c: ['#4a3422', '#7a583a'], r: .85, nz: .4 }, ir = { c: '#5a554e', r: .5, m: .6, nz: .3 }, gold = { c: '#c08f46', r: .4, m: .75 }; b.add(loft([[.84, .27, .24], [1.0, .28, .25], [1.18, .34, .28], [1.32, .35, .26], [1.42, .2, .18]], 16), { c: ['#2a2622', '#4a4038'], w: W, r: .9 }); b.add(box(.44, .56, .05, .02).at(0, 1.18, .29), { ...wood, b: B.chest }); for (const y of [1.02, 1.32]) b.add(box(.46, .05, .06, .01).at(0, y, .295), { ...ir, b: B.chest });
    drape(b, cl[0], { nu: 28, nv: 8, th: .02, rip: .02, c: '#33291f' }); b.add(box(.3, .3, .26, .05).at(0, D.neck + .15, D.neckZ + .02), { ...gold, b: B.head }); b.add(ring(.11, .03, 16, 6).rot(90, 0, 0).at(0, D.neck + .33, D.neckZ + .02), { ...ir, b: B.head }); eyes(b, B.head, .001, D.neck + .16, D.neckZ + .16, .03, '#ffc45a', 2.6);
    for (const s of S2) { b.add(armTube(D, s, [.14, .13, .1, .11, .08], 11), { c: '#3a322a', w: armW(D, s) }); fist(b, s, { c: '#5a4636', m: 0, k: 1.5 }); b.add(legTube(D, s, [.16, .14, .1, .11, .08], 10), { c: '#2a2520', w: legW(D, s) }); boot(b, s, D, { c: '#2c2119', w: .085, len: .24 }); b.add(ball(.16, 10, 8, 1, .7, 1).at(s * .4, 1.42, 0), { ...ir, b: U(s, 'sh') }); }
    b.add(tube([[0, -.4, 0], [0, 1.1, 0]], .035, 8), { ...ir, b: B.wR }); b.add(ring(.13, .03, 14, 6).rot(90, 0, 0).at(0, -.5, 0), { ...gold, b: B.wR }); for (const y of [.8, 1.0]) b.add(box(.05, .12, .3, .01).at(0, y, .16), { ...ir, b: B.wR }); b.add(box(.6, 1.15, .06, .01).at(0, .02, .1), { ...wood, b: B.wL });
  },
  clips: {
    atk: guard([dg.atk, { a: .55, b: .5, ...W0 }]), slam: guard([dg.slam, W0]), summon: guard([dg.summon, W0]), roar: borrow(dg.roar, { pi: -9, set: t => t > .3 && t < .8 ? { L: [.56, .06, .16], C: [60, 80, 0], g2: 0 } : SH }), stagger: borrow(dg.stagger, { pi: -4, set: { L: [.34, -.3, .34], C: [10, 80, 0], g2: 0, pl: 0 } }), stun: guard([dg.stun, W0]), death: borrow(dg.death, { pi: -6, set: { C: [10, 80, 0], g2: 0, pl: 0 } }),
    bash: [[[0, { tw: -6, pi: 16, ro: 0, R: [-.38, -.24, .24], B: [170, 40, 0], ...SH, hx: 0, hz: 0, hh: -.06, hy: 0, F: [.27, .12, -.27, -.12], hn: 2 }], [.3, { tw: 34, pi: 6, L: [.3, -.16, .2], C: [40, 84, 0], hz: -.12, hh: -.12, hy: 14 }], [.42, { tw: 38, pi: 4, L: [.3, -.14, .16], C: [44, 84, 0], hz: -.14, hh: -.14 }], [.5, { tw: -36, pi: 26, L: [.1, -.08, .64], C: [-34, 86, 0], hz: .2, hh: -.2, hy: -14, F: [.27, .4, -.27, -.2], hn: -10 }], [.7, { tw: -40, pi: 26, L: [.08, -.08, .64], C: [-38, 86, 0], hz: .2 }], [1, { tw: -14, pi: 14, L: [.36, -.26, .36], C: [14, 86, 0], hz: 0, hh: -.05, hy: 0, hn: 4, F: [.27, .14, -.27, -.12] }]], { hit: .5 }],
    twist: [[[0, { tw: 0, pi: 36, ro: 0, R: [-.08, -.1, .54], B: [0, -80, 0], ...SH, hz: .12, hh: -.2, hy: 0, hx: 0, F: [.27, .3, -.27, -.16], hn: 6 }], [.4, { tw: -20, pi: 38, R: [-.14, -.12, .52], B: [0, -80, -70], hh: -.24, hn: 10 }], [.6, { tw: 22, pi: 44, R: [.0, -.14, .54], B: [0, -80, 80], hh: -.3 }], [.82, { tw: 24, pi: 44, B: [0, -80, 92] }], [1, { tw: 0, pi: 34, R: [-.1, -.1, .52], B: [0, -78, 40], hh: -.2 }]], { hit: .6, stab: true }],
    charge: [[[0, { tw: -34, pi: 36, ro: 5, hh: -.14, R: [-.42, -.26, .1], B: [178, 26, 0], L: [.1, -.06, .52], C: [-32, 84, 0], g2: 0, hn: -18 }], [.5, { ro: -5, pi: 40, hh: -.1 }], [1, { ro: 5, pi: 36, hh: -.14 }]], { loop: true }],
    stuck: [[[0, { tw: 16, pi: 24, ro: 6, hh: -.1, hz: .1, R: [-.52, .04, .18], B: [160, 60, 0], L: [.5, .0, .24], C: [70, 80, 0], g2: 0, hn: -14, hw: 20, F: [.27, .3, -.27, -.2] }], [.25, { tw: -14, pi: 32, ro: -5, hz: .16, hn: 4, hw: -16 }], [.5, { tw: 18, pi: 20, ro: 4, hz: .06, hn: -20, hw: 14 }], [.75, { tw: -16, pi: 34, ro: -6, hz: .16, hn: 6, hw: -20 }], [1, { tw: 16, pi: 24, ro: 6, hz: .1, hn: -14, hw: 20 }]], { loop: true }],
    rise: dg.rise,
  }, alias: { atk2: 'slam', cast: 'summon' },
};

// ═════════════════════ 기억 속의 모르반 ═════════════════════ 허리가 아직 덜 굽은 거인 목수. 문짝(x0)은 왼 어깨에 메고, 밀 때는 앞에 세운다(k1)
const UP = -19, NK = ['k1', 'k2'], mg = ringer.clips, eK = (c, o = {}) => borrow(mg[c], { pi: UP, hn: 8, drop: NK, set: { k1: 0 }, ...o }), RD = ringer.D;
const eD = {
  ...RD, s: 2.08, neck: 1.39, neckZ: .12, headP: -.12, turn: 7, freeL: .6, freeR: .3, breath: 1.2, chest: 1.17, sh: [.335, 1.37],
  idle: P({ pi: 15, tw: -8, hh: -.03, F: [.25, .1, -.25, -.08], R: [-.42, -.46, .2], B: [-14, -40, 50], L: [.2, -.05, .3], pl: 60, hn: 12, el: 14, er: 8, k1: 0 }), walk: P({ pi: 19, tw: -6, hh: -.04, F: [.22, 0, -.22, 0], R: [-.42, -.46, .16], B: [-170, -18, 50], L: [.2, -.05, .3], pl: 60, hn: 8, el: 14, er: 8, k1: 0 }), run: P({ pi: 32, hh: -.1, F: [.22, 0, -.22, 0], R: [-.44, -.34, .1], B: [-164, 0, 50], L: [.2, -.04, .32], pl: 60, hn: -8, el: 14, er: 12, k1: 0 }), gait: { ...RD.gait, sway: 1.2, roll: 2 },
  /** 문짝: 등 왼쪽에 비스듬히 메고 있다가 k1만큼 앞으로 돌아와 두 손 앞에 선다 */
  extra(R, dt) { const k0 = Math.max(0, Math.min(1, R.P[C.k1])); R.dk = (R.dk ?? k0) + (k0 - (R.dk ?? k0)) * damp(16, dt); const k = R.dk, s = Math.sin(k * Math.PI) * .34; D0.set(.27 * (1 - k) + s, .16 * (1 - k) - .06 * k, -.33 * (1 - k) + .64 * k); t1.copy(D0).applyQuaternion(R.qC).add(R.che); eul(q1, .1 * (1 - k) + .04 * Math.sin(R.time * 1.3) * (1 - k) - R.P[C.pi] * .75 * k, -.12 * (1 - k), -.3 * (1 - k)); q2.copy(R.qC).multiply(q1); R.bq(B.x0, t1, q2, null); },
};
const echo = {
  height: 3.6, reach: 2.6, spd: 2.7, flinch: .15, death: 'boss', deathDur: 2.4, D: eD, bake: { cell: .045 },
  cloth: [{ cols: 5, rows: 6, anchor: 'pelvis', legs: true, drag: 1.1, grav: 12, r: .07, rest: (u, v) => { const x = (u - .5) * 2; return [x * (.24 + .05 * v), 1.0 - v * .62, .255 + .09 * v - .075 * x * x]; } }],
  build(b, D, cl) {
    const W = torsoW(D), y = D.neck, z = D.neckZ, sk = '#a57c62', sh = '#8d7f66', lea = '#5a3c26'; b.add(loft([[.82, .25, .22], [.95, .26, .23], [1.08, .27, .24, 0, .01], [1.2, .32, .25], [1.33, .33, .22], [1.42, .2, .16], [1.48, .11, .11, 0, .08]], 18), { c: [sh, '#6a5e4a'], w: W, r: .92 }); drape(b, cl[0], { nu: 12, nv: 10, th: .018, c: lea }); b.add(box(.36, .42, .03, .01).at(0, 1.18, .25), { c: lea, w: W, r: .75 });
    b.add(ball(.13, 13, 10, .92, 1.1, 1).at(0, y + .14, z), { c: sk, b: B.head }); b.add(ball(.115, 12, 8, 1, .9, .8).at(0, y + .045, z + .06), { c: '#6d6156', b: B.head }); b.add(ball(.14, 12, 8, .95, .8, 1).at(0, y + .2, z - .02), { c: '#5b5047', b: B.head }); eyes(b, B.head, .045, y + .15, z + .12, .013, '#2a2018', 0);
    for (const s of S2) { b.add(armTube(D, s, [.14, .13, .1, .12, .085], 12), { c: [sh, sk], w: armW(D, s, .08) }); fist(b, s, { c: sk, m: 0, k: 1.7 }); b.add(legTube(D, s, [.17, .15, .11, .12, .09], 11), { c: '#4a4438', w: legW(D, s, .08) }); boot(b, s, D, { c: '#3a2a1c', w: .09, len: .26 }); }
    b.add(tube([[0, -.5, 0], [0, .85, 0]], .032, 8), { c: '#7a5a3a', b: B.wR }); b.add(loft([[-.24, .13], [.24, .13]], 14).rot(90, 0, 0).at(0, .9, 0), { c: '#8a6640', b: B.wR }); b.add(box(.52, 1.1, .05, .01), { c: '#6a4a30', b: B.x0 });
  },
  clips: {
    atk: eK('atk', { a: .55, b: .5 }), slam: eK('slam'), summon: eK('summon'), roar: eK('roar'), stagger: eK('stagger', { pi: -8 }), stun: eK('stun'), death: eK('death', { pi: -10 }), rise: eK('rise', { pi: -10 }),
    bash: [[[0, { tw: 0, pi: 18, ro: 0, R: [-.4, -.4, .26], B: [-20, -30, 50], L: [.22, -.06, .3], g2: 0, hx: 0, hz: 0, hh: -.06, hy: 0, F: [.27, .12, -.27, -.1], hn: 6, k1: 0 }], [.24, { pi: 4, tw: 12, R: [-.34, -.1, .3], B: [-60, 30, 60], L: [.3, -.02, .34], hz: -.12, hh: -.12, k1: .5 }], [.42, { pi: 2, tw: 4, R: [-.24, -.06, .42], B: [-86, 14, 60], L: [.24, -.02, .44], hz: -.16, hh: -.14, k1: 1 }], [.5, { pi: 30, R: [-.22, -.08, .6], L: [.22, -.06, .62], hz: .22, hh: -.2, F: [.27, .42, -.27, -.2], hn: -14 }], [.78, { pi: 32, hz: .22, hh: -.2, k1: 1 }], [1, { pi: 15, tw: -8, R: [-.42, -.44, .22], B: [-16, -36, 50], L: [.2, -.05, .3], hz: 0, hh: -.03, k1: 0, hn: 10, F: [.25, .1, -.25, -.08] }]], { hit: .5 }],
    stuck: [[[0, { tw: 0, pi: 40, ro: 0, R: [-.06, -.26, .6], B: [0, -14, 0], g2: 1, L: [.2, -.4, .4], hz: .16, hh: -.28, hx: 0, hy: 0, F: [.28, .3, -.28, -.24], hn: -8, k1: 0, er: 0, el: 0 }], [.3, { pi: 26, hz: .0, hh: -.2, hn: 8 }], [.5, { pi: 24, hz: -.04, hh: -.18, hn: 12 }], [.75, { pi: 38, hz: .12, hh: -.27, hn: 2 }], [1, { pi: 40, hz: .16, hh: -.28, hn: -8 }]], { loop: true }],
  }, alias: { atk2: 'slam', cast: 'summon' },
};
void t2;
export const RIG3 = { warden, echo };
