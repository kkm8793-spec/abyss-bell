// 2장의 적: 몽유병자(sleeper), 등불지기(lampman), 그리고 잠의 군주 누메아(sleep). 겉모습은 sculpt/*.cpp가 정본이고 build()는 조각 파일을 못 읽었을 때의 예비다.
import { ball, box, loft, ring, tube } from './model-geo.js';
import { B, S2, U, armTube, armW, bareFoot, boot, claw, drape, fist, legTube, legW, torsoW } from './model-parts.js';
import { C, V, Q, clamp, damp, eul, pose, smooth } from './model-rig.js';
const P = o => pose(o).p, t1 = V(), t2 = V(), t3 = V(), q1 = Q(), q2 = Q();
const wool = { r: .95, m: 0, nz: .35, edge: 1.15 };

// ── 함께 쓰는 동작 ── 땅에서 일어나기(누워 자다가), 비틀거리기
const riseK = (o = {}) => [[[0, { sk: .62, pi: 70, hh: -.2, tw: 16, ro: 10, hz: 0, R: [-.24, .3, .3], L: [.2, .36, .3], g2: 0, hn: 30, F: [.12, .05, -.12, -.05], fw: 1 }], [.3, { sk: .5, pi: 60, tw: -8, hn: 34, R: [-.3, -.1, .46], L: [.3, -.2, .42] }], [.6, { sk: .22, pi: 40, tw: 6, ro: -6, hn: 30, R: [-.3, -.4, .3], L: [.28, -.42, .3] }], [.86, { sk: 0, fw: 0, pi: 20, hh: -.1, tw: 0, ro: 5, hn: 34 }], [1, { pi: 8, hh: -.03, R: [-.26, -.5, .12], L: [.25, -.5, .12], hn: 24, ro: 4, ...o }]], { air: true }];
const stunK = (o = {}) => [[[0, { tw: 0, pi: 12, ro: 9, hx: .04, hh: -.06, hy: 0, hz: 0, R: [-.27, -.5, .12], L: [.26, -.5, .12], g2: 0, hn: 26, hw: 12, F: [.17, .04, -.17, -.06], ...o }], [.25, { pi: 6, ro: 0, hx: 0, tw: 8, hn: 16, hw: 0 }], [.5, { pi: 13, ro: -9, hx: -.04, tw: 0, hn: 27, hw: -12 }], [.75, { pi: 19, ro: 0, hx: 0, tw: -8, hn: 34, hw: 0 }], [1, { tw: 0, pi: 12, ro: 9, hx: .04, hn: 26, hw: 12 }]], { loop: true }];

// ═════════════════════ 몽유병자 ═════════════════════
/** 끌리는 이불이 지나는 길(z, y, 반폭). sculpt/sleeper.cpp의 QP와 같다 */
const QP = [[-.13, 1.40, .17], [-.19, 1.03, .22], [-.25, .66, .27], [-.33, .30, .31], [-.55, .045, .34], [-.93, .035, .36]];
const slD = {
  s: 1.0, hip: .92, waist: 1.07, chest: 1.23, neck: 1.46, neckZ: .02, sh: [.182, 1.4], ua: .3, fa: .31, th: .45, sn: .43, ank: .07, hipW: .085, body: [.19, .165], headR: .16, legR: .1, armR: true, tipR: .56, baseR: .12, turn: 9, toe: .12, paul: .4, breath: 1, freeL: .5, freeR: .2, clav: .06,
  idle: P({ pi: 9, tw: 5, ro: 6, hh: -.03, hn: 24, hw: 8, F: [.11, .05, -.11, -.05], R: [-.25, -.55, .08], B: [-14, -72, 20], L: [.24, -.56, .07], pl: 25, hx: .015 }),
  walk: P({ pi: 13, tw: 3, ro: 5, hh: -.035, hn: 27, hw: 4, F: [.09, 0, -.09, 0], R: [-.25, -.54, .06], B: [-20, -66, 20], L: [.22, -.4, .3], pl: 60 }),
  run: P({ pi: 34, tw: 0, ro: 3, hh: -.09, hn: -26, hw: 0, F: [.1, 0, -.1, 0], R: [-.36, .1, -.04], B: [-120, 34, 0], L: [.12, -.02, .56], pl: 85, el: 10 }),
  gait: { L0: .62, L1: .34, arm: .05, lift: .025, kick: .8, roll: 2.8, sway: 1.5, bob: 1, run0: 2.5, run1: 4.2, fx: (b, ph, m, r, R) => { const w = (1 - r) * Math.sin(R.time * .9 + R.seed); b[C.ro] += .07 * w; b[C.hx] += .02 * w; b[C.hn] += (1 - r) * .1 * Math.sin(R.time * .63 + R.seed * 2); b[C.hw] += r * .22 * Math.sin(ph * 2); b[C.ro] += r * .12 * Math.sin(ph); } },
};
const SHIRT = '#8b8d8c', SHIRTD = '#4a4640', SKIN = '#b7a596';
const sleeper = {
  height: 1.74, reach: 1.1, spd: 1.2, vary: .3, D: slD, rim: ['#b8c0f0', .7],
  cloth: [{ cols: 8, rows: 4, closed: true, anchor: 'pelvis', legs: true, drag: 1.7, r: .025, stiff: 3, hstiff: .22, rest: (u, v) => { const a = u * 6.2832; return [Math.sin(a) * (.162 + .115 * v), 1.03 - v * .65, Math.cos(a) * (.132 + .125 * v)]; } },
    { cols: 4, rows: 6, anchor: 'chest', body: true, legs: true, drag: 2.4, wind: .25, r: .05, hstiff: .9, floor: .03, rest: (u, v) => { const [z, y, w] = QP[Math.round(v * 5)]; return [.03 + (u - .5) * 2 * w, y, z]; } },
    { cols: 1, rows: 4, anchor: 'head', drag: 1.5, wind: .5, r: .02, rest: (u, v) => [-.105 - .03 * v, 1.715 - .33 * v, -.13 - .05 * v] }],
  build(b, D, cl) {
    const W = torsoW(D), y = D.neck; b.add(loft([[.9, .165, .135], [1.05, .15, .125], [1.22, .17, .135], [1.36, .175, .12], [1.45, .07, .07]], 12), { ...wool, c: [SHIRTD, SHIRT], w: W }); drape(b, cl[0], { nu: 22, nv: 7, folds: 7, c: SHIRT }); drape(b, cl[1], { nu: 8, nv: 10, th: .02, folds: 3, c: (u, v) => (Math.floor(u * 5) + Math.floor(v * 12)) % 2 ? '#3d4a63' : '#7a5550' });
    b.add(ball(.105, 12, 9, .9, 1.12, 1).at(0, y + .13, .03), { b: B.head, c: SKIN }); b.add(loft([[y + .16, .112], [y + .25, .085], [y + .32, .04], [y + .33, .003]], 11), { ...wool, b: B.head, c: '#6a3038' }); for (const s of S2) { b.add(armTube(D, s, [.07, .066, .06, .064, .06], 9), { ...wool, c: SHIRT, w: armW(D, s) }); s < 0 ? fist(b, s, { c: SKIN, m: 0, k: .85 }) : claw(b, s, { c: SKIN, k: .8, len: .09, curl: .4 }); b.add(legTube(D, s, [.09, .075, .055, .058, .036], 8), { c: SKIN, w: legW(D, s) }); bareFoot(b, s, D, SKIN); }
    b.add(box(.12, .46, .34, .05).at(0, .34, 0), { ...wool, b: B.wR, c: '#b8ae96' });
  },
  clips: {
    // 베개를 머리 위로 들었다가 온몸으로 내리친다
    atk: [[[0, { tw: 0, pi: 18, ro: 0, hz: 0, hh: -.05, R: [-.3, -.1, .16], B: [-90, 40, 0], L: [.16, -.12, .46], pl: 70, hn: -10, hw: 0, F: [.13, .1, -.14, -.1], hy: 0, er: 0 }], [.24, { tw: -26, pi: -4, ro: 6, hz: -.07, R: [-.26, .34, .1], B: [-60, 104, 0], L: [.2, .02, .46], hn: -22, hy: -12 }], [.41, { tw: -30, pi: -12, hz: -.1, hh: -.01, R: [-.2, .42, .02], B: [-30, 136, 0], hn: -30, F: [.13, .34, -.14, -.12], er: 10 }], [.5, { tw: 12, pi: 40, ro: -4, hz: .18, hh: -.18, R: [-.05, -.12, .58], B: [0, -14, 0], L: [.28, -.3, .16], hn: -20, hy: 10, er: 0 }], [.57, { tw: 16, pi: 48, R: [-.03, -.28, .54], B: [4, -30, 0], hz: .2, hh: -.22 }], [.8, { tw: 10, pi: 42, R: [-.06, -.34, .46], hn: 8 }], [1, { tw: 4, pi: 16, ro: 4, hz: 0, hh: -.04, R: [-.25, -.5, .14], B: [-14, -66, 20], L: [.24, -.5, .1], hn: 22, hy: 0, F: [.11, .06, -.11, -.06] }]], { hit: .5 }],
    // 두 팔로 끌어안으려 덮친다
    atk2: [[[0, { pi: 20, tw: 0, ro: 0, R: [-.3, -.06, .3], B: [-60, 30, 0], L: [.28, -.06, .4], pl: 70, hz: 0, hh: -.06, hn: -14, F: [.14, .04, -.15, -.08] }], [.3, { pi: -6, R: [-.52, .08, .14], B: [-80, 30, 0], L: [.52, .1, .16], hz: -.1, hh: -.1, hn: -28 }], [.42, { pi: -9, R: [-.54, .12, .1], L: [.54, .13, .12], hz: -.12 }], [.5, { pi: 38, R: [-.06, -.06, .56], B: [60, 20, 0], L: [.08, -.1, .54], hz: .2, hh: -.15, hn: -20, F: [.14, -.12, -.15, .32] }], [.7, { pi: 40, R: [-.02, -.14, .46], L: [.04, -.18, .44], hn: 10 }], [1, { pi: 14, R: [-.25, -.5, .14], B: [-14, -66, 20], L: [.24, -.5, .1], hz: 0, hh: -.04, hn: 22 }]], { hit: .5 }],
    // 꿈에서 놀라 움찔한다: 축 늘어졌던 몸이 줄에 당긴 듯 곧추선다
    roar: [[[0, { pi: 9, ro: 6, tw: 0, hn: 26, hw: 8, R: [-.25, -.55, .08], B: [-14, -72, 20], L: [.24, -.56, .07], hh: -.04, hz: 0 }], [.14, { pi: 22, hn: 40, hh: -.12, ro: 2 }], [.4, { pi: -16, ro: -7, hn: -34, hw: -10, R: [-.42, -.3, -.04], B: [-60, -10, 0], L: [.44, -.26, .0], hh: .03, hz: -.05 }], [.55, { ro: 6, hw: 14, pi: -12 }], [.7, { ro: -5, hw: -12, pi: -8, L: [.4, -.2, .1] }], [1, { pi: 26, ro: 0, hn: -22, hw: 0, R: [-.36, .0, .0], B: [-110, 30, 0], L: [.14, -.06, .52], pl: 80, hh: -.07 }]], { hit: .4 }],
    // 선 채로 다시 잠든다
    nod: [[[0, { pi: 22, hn: -6, ro: 0, tw: 0, hw: 0, R: [-.3, -.3, .14], B: [-40, -20, 0], L: [.24, -.3, .3], hh: -.06 }], [.35, { pi: 12, hn: 34, ro: 9, R: [-.26, -.54, .1], B: [-14, -70, 20], L: [.25, -.55, .08], hh: -.05 }], [.6, { pi: 7, hn: 20, ro: -3 }], [.8, { pi: 14, hn: 36, ro: 6 }], [1, { pi: 9, hn: 25, ro: 5, hw: 8 }]], {}],
    rise: riseK({ B: [-14, -70, 20] }), stun: stunK({ B: [-14, -66, 20] }),
  }, alias: { cast: 'roar', summon: 'roar' },
};

// ═════════════════════ 등불지기 ═════════════════════
/** 장대 끝에 매달린 등: 끝점의 가속에 늦게 따라 흔들린다 */
function lantern(R, dt) {
  const s = R.ln ??= { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0, ux: 0, uz: 0, ok: false }, S = R.wS[1], E = R.wE[1], w = R.wp[1]; t1.copy(w).addScaledVector(S, 1.155).addScaledVector(E, .31);
  if (dt > 1e-5) { const vx = (t1.x - s.px) / dt, vz = (t1.z - s.pz) / dt; if (!s.ok || Math.abs(vx) + Math.abs(vz) > 60) { s.ok = true; s.ux = vx; s.uz = vz; } const l = v => clamp(v, -.9, .9); s.vx += l((s.ux - vx) * 1.5) - (s.x * 34 + s.vx * 2.6) * dt; s.vz += l((s.uz - vz) * 1.5) - (s.z * 34 + s.vz * 2.6) * dt; s.ux = vx; s.uz = vz; s.x = clamp(s.x + s.vx * dt, -1, 1); s.z = clamp(s.z + s.vz * dt, -1, 1); } s.px = t1.x; s.pz = t1.z;
  eul(q1, -s.z + .05 * Math.sin(R.time * 1.9 + R.seed), 0, s.x + .05 * Math.cos(R.time * 1.6)); q1.multiply(eul(q2, 0, R.yaw, 0)); R.bq(B.x0, t1, q1, null, 1 + .12 * R.P[C.k1]);
}
const lpD = {
  s: 1.0, hip: .95, waist: 1.1, chest: 1.26, neck: 1.49, neckZ: .035, sh: [.19, 1.42], ua: .31, fa: .32, th: .46, sn: .44, ank: .08, hipW: .09, body: [.22, .19], headR: .17, headP: .05, legR: .1, armR: true, tipR: 1.1, tipZ: .31, baseR: .8, gap: .36, turn: 9, paul: .4, toe: .2, breath: 1, freeL: 0, freeR: 0,
  idle: P({ pi: 15, tw: -8, ro: 5, hh: -.03, hn: 24, hw: -6, F: [.13, .02, -.13, -.06], R: [-.15, -.14, .38], B: [18, 80, 0], g2: 1, L: [.0, -.4, .4], hx: .02 }),
  walk: P({ pi: 18, tw: -4, ro: 3, hh: -.035, hn: 22, F: [.1, 0, -.1, 0], R: [-.16, -.14, .38], B: [10, 68, 0], g2: 1, L: [0, -.4, .4] }),
  run: P({ pi: 26, tw: -8, hh: -.05, hn: 6, F: [.1, 0, -.1, 0], R: [-.18, -.16, .36], B: [4, 48, 0], g2: 1, L: [0, -.4, .4] }),
  gait: { L0: .66, L1: .32, arm: .03, lift: .035, roll: 2, sway: .9, bob: 1.2, run0: 2.4, run1: 4.4, fx: (b, ph, m, r, R) => { b[C.hn] += .1 * Math.max(0, Math.sin(R.time * .7 + R.seed)) * (1 - r); b[C.ro] += .035 * Math.sin(R.time * .8 + R.seed); } },
  extra: lantern,
};
const COAT = '#2f4244', COATD = '#141c1f';
const lampman = {
  height: 1.92, reach: 1.7, spd: 1.8, vary: .25, D: lpD, rim: ['#ffcf90', .6],
  cloth: [{ cols: 8, rows: 4, closed: true, anchor: 'pelvis', legs: true, drag: 1.7, wind: .4, r: .03, stiff: 1.6, hstiff: .25, rest: (u, v) => { const a = u * 6.2832; return [Math.sin(a) * (.175 + .125 * v), 1.0 - v * .72, Math.cos(a) * (.145 + .13 * v)]; } }, { cols: 1, rows: 4, anchor: 'chest', drag: 1.5, wind: .9, r: .03, body: true, rest: (u, v) => [.09 + .03 * v, 1.42 - .42 * v, .16 + .07 * v] }],
  build(b, D, cl) {
    const W = torsoW(D), y = D.neck; b.add(loft([[.92, .175, .145], [1.08, .16, .135], [1.24, .19, .155], [1.38, .2, .14], [1.48, .08, .08]], 12), { ...wool, c: [COATD, COAT], w: W }); drape(b, cl[0], { nu: 22, nv: 7, folds: 6, c: COAT }); b.add(ball(.105, 12, 9, .9, 1.12, 1).at(0, y + .12, .05), { b: B.head, c: '#b39a86' }); b.add(loft([[y + .19, .19], [y + .2, .19], [y + .205, .115], [y + .42, .125], [y + .425, .01]], 14).at(0, 0, .03), { ...wool, b: B.head, c: '#1c2022' });
    for (const s of S2) { b.add(armTube(D, s, [.082, .078, .066, .072, .062], 9), { ...wool, c: COAT, w: armW(D, s) }); fist(b, s, { c: '#4a3a2c', m: 0, k: .95 }); b.add(legTube(D, s, [.09, .08, .06, .06, .045], 8), { ...wool, c: '#26231f', w: legW(D, s) }); boot(b, s, D, { c: '#1c1612', w: .05, len: .18, m: 0 }); }
    b.add(tube([[0, -.85, 0], [0, 1.1, 0], [0, 1.24, .1], [0, 1.19, .31]], .017, 6), { b: B.wR, c: '#4a3524' }); b.add(ring(.08, .01, 8, 4), { b: B.x0, c: '#8a6a3a' }); b.add(ball(.08, 9, 7).at(0, -.16, 0), { b: B.x0, c: '#ffb04a', e: 2.4, nz: 0 });
  },
  clips: {
    // 장대를 어깨 뒤로 젖혔다가 등을 휙 휘둘러 불덩이를 털어 낸다
    cast: [[[0, { tw: -10, pi: 14, ro: 3, R: [-.16, -.12, .38], B: [10, 74, 0], g2: 1, L: [0, -.4, .4], hh: -.03, hz: 0, hn: 18, hw: 0, k1: 0, F: [.13, .06, -.13, -.08], hy: 0, er: 0 }], [.3, { tw: -38, pi: -2, ro: 6, R: [-.26, .04, .26], B: [-60, 78, 0], hz: -.07, hn: 4, k1: .8, hy: -16 }], [.5, { tw: -48, pi: -8, R: [-.28, .12, .2], B: [-100, 66, 0], hz: -.1, hh: 0, k1: 1.3, F: [.13, .3, -.14, -.14], hn: -4 }], [.6, { tw: 4, pi: 26, ro: -4, R: [-.08, -.08, .5], B: [0, 30, 0], hz: .14, hh: -.12, k1: .5, hy: 6, hn: -8 }], [.68, { tw: 26, pi: 28, R: [.0, -.12, .5], B: [28, 14, 0], k1: 0 }], [.84, { tw: 22, pi: 24, B: [30, 20, 0], hn: 8 }], [1, { tw: -6, pi: 15, ro: 5, R: [-.15, -.14, .38], B: [16, 78, 0], hz: 0, hh: -.03, hn: 24, hy: 0, F: [.13, .04, -.13, -.06] }]], { hit: .6 }],
    // 바닥을 쓸듯 등을 크게 돌려 가까운 적을 떼어 낸다
    atk: [[[0, { tw: -12, pi: 18, R: [-.16, -.16, .38], B: [-10, 40, 0], g2: 1, L: [0, -.4, .4], hh: -.05, hz: 0, hn: 10, k1: 0, hy: 0, F: [.15, .08, -.15, -.1] }], [.3, { tw: -46, pi: 16, R: [-.26, -.14, .3], B: [-96, 8, 0], hz: -.08, hy: -18, k1: .6 }], [.42, { tw: -52, pi: 14, B: [-108, 4, 0], hz: -.1, hh: -.09 }], [.5, { tw: 6, pi: 26, R: [-.04, -.24, .48], B: [0, -14, 0], hz: .1, hh: -.16, hy: 6, k1: .2 }], [.6, { tw: 48, pi: 24, R: [.1, -.24, .42], B: [84, -8, 0], hz: .12, hy: 18 }], [.8, { tw: 44, B: [92, 0, 0] }], [1, { tw: -6, pi: 15, R: [-.15, -.14, .38], B: [16, 78, 0], hz: 0, hh: -.03, hn: 24, hy: 0, k1: 0 }]], { hit: .5 }],
    // 장대에 기대 깜빡 존다
    nod: [[[0, { pi: 15, hn: 24, ro: 5, hh: -.03 }], [.3, { pi: 30, hn: 40, ro: 12, hh: -.14 }], [.42, { pi: 4, hn: -12, ro: -2, hh: -.01 }], [.6, { pi: 12, hn: 20, ro: 3 }], [.85, { pi: 26, hn: 38, ro: 9, hh: -.1 }], [1, { pi: 15, hn: 24, ro: 5, hh: -.03 }]], {}],
    roar: [[[0, { pi: 15, hn: 28, R: [-.15, -.14, .38], B: [16, 80, 0], g2: 1, L: [0, -.4, .4], k1: 0, hh: -.03 }], [.4, { pi: -8, hn: -20, R: [-.12, .1, .36], B: [0, 88, 0], k1: 1.4, hh: .02 }], [.7, { pi: -6, hn: -14 }], [1, { pi: 15, hn: 22, R: [-.15, -.14, .38], B: [16, 80, 0], k1: 0, hh: -.03 }]], { hit: .4 }],
    rise: riseK({ R: [-.15, -.14, .38], B: [16, 80, 0], L: [0, -.4, .4] }), stun: stunK({ B: [-10, 40, 0] }),
  }, alias: { atk2: 'atk', shoot: 'cast', summon: 'roar' },
};

// ═════════════════════ 잠의 군주 누메아 ═════════════════════
// 두 팔(사람형 뼈대) 말고도 긴 팔이 넷 더 있다. 넷은 천 뼈 여섯 개씩을 굽은 곡선 위에 얹은 '늘어나는 팔'이다.
// 0·1(위): 머리 위 커튼 고리를 받쳐 들다가 멀리 뻗어 토닥인다. 2(왼쪽 아래): 요람을 받친다. 3(오른쪽 아래): 요람을 흔든다.
const LX = t => [t, 1], unit = (x, y, z) => { const l = Math.hypot(x, y, z); return V(x / l, y / l, z / l); }; void LX;
/** 팔 뿌리(가슴 기준이 아닌 바인드 좌표)와 조각할 때의 곧은 방향, 팔꿈치 쪽. sculpt/sleep.cpp의 AX와 같다(왼팔 기준, 오른팔은 거울) */
export const LONG = [{ o: [.17, 1.44, -.07], t: [.86, .2, -.47], b: [-.40, -.28, -.87], L: 1.0 }, { o: [.17, 1.2, .0], t: [.86, -.42, .28], b: [.28, -.05, -.96], L: .84 }];
const KNOT = 6;
class LongArm {
  constructor(k, bone0) { // k: 0 위왼 1 위오 2 아래왼 3 아래오
    const A = LONG[k >> 1], m = this.m = k & 1 ? -1 : 1; this.k = k; this.n = KNOT; this.bone0 = bone0; this.anchor = 'chest'; this.L = A.L; this.o = V(A.o[0] * m, A.o[1], A.o[2]); const t = unit(A.t[0] * m, A.t[1], A.t[2]), b = V(A.b[0] * m, A.b[1], A.b[2]); b.addScaledVector(t, -b.dot(t)).normalize(); const x = V().crossVectors(t, b);
    this.R = [x, t, b]; this.r = Array.from({ length: KNOT }, (_, i) => V().copy(this.o).addScaledVector(t, A.L * i / (KNOT - 1))); this.p = Array.from({ length: KNOT }, () => V()); this.F = Array.from({ length: KNOT }, () => [V(), V(), V()]); this.live = false; this.h = V(); this.g = V(); this.el = V(); this.hd = V(); this.roll = 0;
  }
  shift(x, y, z) { for (const p of this.p) { p.x += x; p.y += y; p.z += z; } this.h.x += x; this.h.y += y; this.h.z += z; }
  /** 곡선 위에 마디를 놓는다. 손 자리 g, 팔꿈치 쪽 el, 손끝 방향 hd(모두 세계 좌표/s) */
  step(dt, at, q, b, R) {
    const w = this.p, root = va.copy(this.o).sub(b).applyQuaternion(q).add(at); R.lull?.arm(this, R, at, q, b); const k = this.live ? 1 - Math.exp(-dt * (this.quick || 9)) : 1; this.h.lerp(this.g, k); this.live = true;
    vb.subVectors(this.h, root); const d = vb.length() || .01, free = Math.sqrt(Math.max(.01, (this.L * 1.02) ** 2 - Math.min(d, this.L * .985) ** 2)) * .62; vc.copy(this.el).addScaledVector(vb, -this.el.dot(vb) / (d * d)).normalize(); vd.copy(root).addScaledVector(vb, .5).addScaledVector(vc, free * 1.25);
    for (let i = 0; i < KNOT; i++) { const u = i / (KNOT - 1), v = 1 - u; w[i].set(0, 0, 0).addScaledVector(root, v * v).addScaledVector(vd, 2 * u * v).addScaledVector(this.h, u * u); const T = this.F[i][1]; T.set(0, 0, 0).addScaledVector(root, -2 * v).addScaledVector(vd, 2 * v - 2 * u).addScaledVector(this.h, 2 * u).normalize(); if (i === KNOT - 1 && this.hd.lengthSq() > .01) T.lerp(this.hd, .8).normalize(); const X = this.F[i][0], Z = this.F[i][2]; X.crossVectors(T, vc).normalize(); Z.crossVectors(X, T); const a = this.roll * this.m * u * u; if (a) { ve.copy(X); X.multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)); Z.multiplyScalar(Math.cos(a)).addScaledVector(ve, -Math.sin(a)); } }
  }
  write(M, s) { // 바인드 정점 → 굽은 팔. 회전 = 지금 축 × 바인드 축의 전치
    const R = this.R; for (let i = 0; i < KNOT; i++) { const F = this.F[i], m = (this.bone0 + i) * 16, r = this.r[i], p = this.p[i]; for (let c = 0; c < 3; c++) { const a = R[0].getComponent(c), b = R[1].getComponent(c), e = R[2].getComponent(c); M[m + c * 4] = (F[0].x * a + F[1].x * b + F[2].x * e) * s; M[m + c * 4 + 1] = (F[0].y * a + F[1].y * b + F[2].y * e) * s; M[m + c * 4 + 2] = (F[0].z * a + F[1].z * b + F[2].z * e) * s; M[m + c * 4 + 3] = 0; } for (let c = 0; c < 3; c++) M[m + 12 + c] = p.getComponent(c) * s - (M[m + c] * r.x + M[m + 4 + c] * r.y + M[m + 8 + c] * r.z); M[m + 15] = 1; }
  }
}
const va = V(), vb = V(), vc = V(), vd = V(), ve = V(), vf = V(), e1 = V(), qa = Q(), qb = Q(), qc = Q();
/** 군주의 덧동작: 긴 팔 넷, 요람(안김/떨어짐), 눈꺼풀, 매달린 모빌. 전투가 rig.core.lull로 부린다 */
class Lull {
  constructor() { this.eye = 0; this.eyeNow = 0; this.rock = 0; this.shake = 0; this.drop = 0; this.dk = 0; this.cx = 0; this.cz = 0; this.reach = [null, null, null, null]; this.spread = 0; this.open = 0; this.cp = V(); this.cq = Q(); this.mob = [0, 0, 0, 0]; }
  /** 요람을 놓친다. fx, fz: 앞쪽 방향 */
  let(R) { this.drop = 1; this.dk = 0; this.y0 = this.cp.y; this.cx = this.cp.x + R.fwd.x * .35; this.cz = this.cp.z + R.fwd.z * .35; }
  take() { this.drop = 2; this.dk = 0; }
  /** 긴 팔 k를 세계 좌표(x,z)로 뻗는다. k01: 0 들어 올림 → 1 바닥을 토닥 */
  pat(k, x, z, k01) { const r = this.reach[k] ??= {}; r.x = x; r.z = z; r.u = k01; return r; }
  rest(k) { this.reach[k] = null; }
  extra(R, dt) {
    const t = R.time, s = R.D.s; this.eyeNow += (this.eye - this.eyeNow) * damp(14, dt); if (dt < 1e-6) this.eyeNow = this.eye;
    // 요람: 왼쪽 옆구리 앞. 노래할 때 크게 흔들린다
    const sw = Math.sin(t * 1.57) * (.1 + .22 * this.rock) + this.shake * .3 * Math.sin(t * 31); eul(qa, .12, .35, sw); e1.set(.2 + .06 * sw, -.2 - .015 * Math.cos(t * 3.14), .4).applyQuaternion(R.qC).add(R.che); qb.copy(R.qB).multiply(qa);
    if (this.drop) { this.dk = Math.min(1, this.dk + dt / (this.drop === 1 ? .42 : .7)); const u = this.drop === 1 ? this.dk : 1 - this.dk, y = R.groundY + .115; vf.set(this.cx, this.drop === 1 ? Math.max(y, this.y0 + (y - this.y0) * this.dk * this.dk) : y, this.cz); if (this.drop === 1) { vf.x += (this.cp.x - this.cx) * (1 - u) * .3; e1.copy(vf); } else e1.lerp(vf, u); eul(qc, 0, R.yaw + .5, (this.drop === 1 ? .5 * Math.sin(t * 6) * Math.exp(-this.dk * 2) : 0) + .16 * Math.sin(t * 3)); qb.slerp(qc, u); if (this.drop === 2 && this.dk >= 1) this.drop = 0; }
    this.cp.copy(e1); this.cq.copy(qb); R.bq(B.x0, e1, qb, null);
    // 모빌: 커튼 고리 앞쪽에 달과 별이 매달려 돈다
    const m = this.mob, ax = clamp(-(R.ax || 0) * .01, -.4, .4), az = clamp(-(R.az || 0) * .01, -.4, .4); m[2] += (ax * 30 - m[0] * 26 - m[2] * 2.2) * Math.min(dt, .05); m[3] += (az * 30 - m[1] * 26 - m[3] * 2.2) * Math.min(dt, .05); m[0] = clamp(m[0] + m[2] * Math.min(dt, .05), -.8, .8); m[1] = clamp(m[1] + m[3] * Math.min(dt, .05), -.8, .8);
    for (const k of S2) { e1.set(k * .262, RAILY - R.D.chest, RAILZ + .185).applyQuaternion(R.qC).add(R.che); eul(qa, m[1] + .1 * Math.sin(t * 1.3 + k), t * .5 * k, -m[0] + .1 * Math.sin(t * 1.1 + k * 2)); R.bq(k > 0 ? B.x1 : B.x2, e1, qa, null); }
    // 눈: 머리를 따라가고, 감으면 납작해진다
    e1.set(0, HEADY - R.D.neck, HEADZ - (R.D.neckZ || 0)).applyQuaternion(R.qH).add(R.hea); R.bq(B.x3, e1, R.qH, null); const o = B.x3 * 16, y = Math.max(.001, this.eyeNow), z = this.eyeNow < .03 ? .001 : 1; for (let i = 0; i < 3; i++) { R.M[o + i] *= z; R.M[o + 4 + i] *= Math.min(y, z); R.M[o + 8 + i] *= z; } void s;
  }
  /** 긴 팔마다 손이 갈 자리 */
  arm(a, R, at, q, b) {
    const k = a.k, m = a.m, r = this.reach[k], t = R.time, w = (x, y, z, o) => o.set(x * m, y, z).sub(b).applyQuaternion(q).add(at), d = (x, y, z, o) => o.set(x * m, y, z).normalize().applyQuaternion(q); a.quick = 9; a.roll = 0; a.hd.set(0, 0, 0);
    if (r) { const u = r.u, up = Math.sin(Math.min(1, u) * Math.PI); a.g.set(r.x, R.groundY + .07 + (1 - u) * (1.5 + .25 * Math.sin(t * 3)) * (u < 1 ? 1 : 0), r.z); if (u < 1) { vf.set(R.x, 0, R.z).sub(a.g); vf.y = 0; a.g.addScaledVector(vf.normalize(), .35 * (1 - u)); } d(.8, .75, -.2, a.el); a.hd.set(R.fwd.x * .5, -.12 - (1 - u) * .2, R.fwd.z * .5); vf.set(r.x - R.x, 0, r.z - R.z).normalize(); a.hd.addScaledVector(vf, .8).normalize(); a.quick = u > .02 && u < 1 ? 34 : u >= 1 ? 40 : 8; void up; return; }
    if (k < 2) { if (this.spread > 0) { w(.95, 1.25 + .05 * Math.sin(t * 2), .55, a.g); d(.7, .5, -.6, a.el); d(.3, -.1, 1, a.hd); } else { w(.292, RAILY - .012, RAILZ - .02, a.g); d(1, -.25, -.15, a.el); d(-.35, .9, .25, a.hd); a.roll = -.5; } return; }
    if (this.spread > 0) { w(.85, .72, .6, a.g); d(.8, .3, -.5, a.el); d(0, 0, 1, a.hd); if (k === 3 || this.drop === 1) return; }
    if (k === 2) { if (this.drop === 1) { w(.42, .78 + .04 * Math.sin(t * 5), .5, a.g); d(.9, .2, -.4, a.el); d(0, -.4, 1, a.hd); return; } va2.set(-.04, -.085, .02).applyQuaternion(this.cq).add(this.cp); a.g.copy(va2); d(1, -.2, -.35, a.el); d(-.75, -.05, .5, a.hd); a.roll = 2.9; a.quick = 40; return; }
    if (this.drop === 1) { w(.3, .8, .56, a.g); d(.9, .2, -.4, a.el); d(0, -.3, 1, a.hd); return; } va2.set(-.2, .075 + .02 * Math.sin(t * 1.57), .02).applyQuaternion(this.cq).add(this.cp); a.g.copy(va2); d(1, .1, -.1, a.el); d(-.8, -.35, .35, a.hd); a.quick = 20;
  }
}
const va2 = V();
export const RAILY = 1.87, RAILZ = -.07, HEADY = 1.64, HEADZ = .075;
const nuD = {
  s: 1.86, hip: .95, waist: 1.1, chest: 1.26, neck: 1.5, neckZ: .045, sh: [.19, 1.43], ua: .35, fa: .38, th: .46, sn: .44, ank: .08, hipW: .09, body: [.25, .22], headR: .2, headP: .04, legR: .12, turn: 5, toe: .1, paul: .3, breath: 1, stepT: 1.5, freeL: .3, freeR: .3, clav: .07,
  idle: P({ pi: 9, tw: 0, ro: 0, hh: 0, hn: -8, F: [.1, .04, -.1, -.04], R: [-.22, -.36, .36], L: [.3, -.42, .3], pr: 80, pl: 60, er: 10 }), walk: P({ pi: 14, hh: 0, hn: -12, F: [.08, 0, -.08, 0], R: [-.24, -.34, .38], L: [.3, -.42, .28], pr: 80, pl: 60 }), run: P({ pi: 20, hh: 0, hn: -14, F: [.08, 0, -.08, 0], R: [-.3, -.2, .44], L: [.34, -.3, .36], pr: 85, pl: 85 }),
  gait: { L0: .6, L1: .3, arm: .03, lift: .02, roll: .3, sway: .3, bob: .2, lean: .7, fx: (b, ph, m, r, R) => { const w = Math.sin(R.time * 1.57); b[C.ro] += .055 * w; b[C.hx] += .018 * w; b[C.hw] += .09 * Math.sin(R.time * .785 + .6); } },
  extra: (R, dt) => (R.lull ??= new Lull()).extra(R, dt),
};
const SK = '#a9a3b4', QA = '#39406a', QB = '#6a5570', LINEN = '#c2bba6', VELV = '#23264a';
const NC2 = 9;
const sleep = {
  height: 3.6, reach: 3.2, spd: 1.6, flinch: .15, death: 'boss', deathDur: 2.1, D: nuD, rim: ['#a99cff', .9],
  cloth: [{ cols: 10, rows: 5, closed: true, anchor: 'pelvis', legs: true, drag: 1.9, wind: .3, r: .05, stiff: 4, hstiff: .3, rest: (u, v) => { const a = u * 6.2832; return [Math.sin(a) * (.2 + .32 * v), 1.1 - v * 1.07, Math.cos(a) * (.17 + .31 * v) - .1 * v * v]; } },
    { cols: NC2, rows: 5, anchor: 'chest', body: true, drag: 2, wind: .5, r: .04, stiff: 2.2, hstiff: .3, rest: (u, v) => { const a = 1.75 + u * (6.2832 - 3.5), k = .305 + .3 * v; return [Math.sin(a) * k * (1 + .12 * v), RAILY - .01 - v * 1.8, RAILZ + Math.cos(a) * k - .12 * v]; } },
    ...[0, 1, 2, 3].map(k => ({ cols: 1, rows: KNOT, anchor: 'chest', long: k, rest: (u, v) => { const A = LONG[k >> 1], m = k & 1 ? -1 : 1, l = Math.hypot(...A.t); return [m * (A.o[0] + A.t[0] / l * A.L * v), A.o[1] + A.t[1] / l * A.L * v, A.o[2] + A.t[2] / l * A.L * v]; } }))],
  /** 천 뼈로 자리만 잡아 둔 네 팔을 진짜 팔로 바꾼다 */
  init(rig) { const c = rig.core; c.lull ??= new Lull(); c.cloth = c.cloth.map(q => q.long === undefined ? q : new LongArm(q.long, q.bone0)); },
  build(b, D, cl) {
    const W = torsoW(D), y = D.neck; b.add(loft([[.95, .2, .17], [1.1, .16, .14], [1.28, .2, .16], [1.42, .21, .14], [1.52, .08, .08]], 14), { ...wool, c: [QB, LINEN], w: W }); drape(b, cl[0], { nu: 30, nv: 9, th: .02, folds: 9, c: (u, v) => (Math.floor(u * 14) + Math.floor(v * 7)) % 2 ? QA : QB }); drape(b, cl[1], { nu: 24, nv: 8, folds: 8, c: VELV }); b.add(ball(.13, 14, 11, .92, 1.15, 1).at(0, y + .14, .06), { ...wool, b: B.head, c: LINEN }); b.add(ring(.3, .02, 26, 6).at(0, RAILY, RAILZ), { b: B.chest, c: '#8a6f3e', m: .6, r: .5 });
    for (const s of S2) { b.add(armTube(D, s, [.075, .08, .09, .1, .11], 10), { ...wool, c: LINEN, w: armW(D, s) }); claw(b, s, { c: SK, k: 1.2, len: .14, curl: .3 }); } for (let k = 0; k < 4; k++) { const c = cl[2 + k]; b.add(tube(c.rest.map(p => [p.x, p.y, p.z]), t => [.034, .024], 7), { c: SK, r: .6, w: (x, yy, z) => { let j = 0, d = 9; c.rest.forEach((p, i) => { const e = Math.hypot(p.x - x, p.y - yy, p.z - z); if (e < d) { d = e; j = i; } }); return [c.bone0 + j, 1]; } }); }
    b.add(box(.42, .12, .2, .04), { b: B.x0, c: '#5a4330' }); b.add(ball(.07, 8, 6).at(0, .07, 0), { b: B.x0, c: '#b3a4ff', e: 2, nz: 0 }); for (const s of S2) b.add(ball(.022, 8, 6, 1.4, .8, .4).at(s * .045, 0, .02), { b: B.x3, c: '#d8d0ff', e: 3, nz: 0 });
  },
  clips: {
    // 이불깃을 여미듯 한 팔로 크게 쓸어 덮는다
    atk: [[[0, { tw: -6, pi: 10, ro: 0, hz: 0, hh: 0, R: [-.3, -.2, .36], L: [.28, -.36, .32], pr: 60, hn: 10, hy: 0, F: [.1, .06, -.1, -.06] }], [.26, { tw: -46, pi: 2, ro: 7, R: [-.62, .18, .08], pr: 20, hz: -.06, hy: -14, hn: 2, L: [.2, -.26, .4] }], [.43, { tw: -56, pi: -2, ro: 9, R: [-.66, .24, -.04], hz: -.08 }], [.5, { tw: 2, pi: 26, ro: -5, R: [-.12, -.2, .68], pr: 90, hz: .14, hh: -.08, hy: 6, hn: 4 }], [.58, { tw: 44, pi: 24, R: [.26, -.26, .56], hz: .15, hy: 16 }], [.78, { tw: 48, pi: 20, R: [.3, -.28, .5] }], [1, { tw: 0, pi: 9, ro: 0, R: [-.22, -.36, .36], L: [.3, -.42, .3], hz: 0, hh: 0, hn: -8, hy: 0 }]], { hit: .5 }],
    slam: [[[0, { pi: 10, tw: 0, ro: 0, R: [-.26, -.2, .38], L: [.28, -.2, .38], hz: 0, hh: 0, hn: 10, pr: 80, pl: 80 }], [.3, { pi: -12, R: [-.3, .46, .2], L: [.3, .46, .2], hn: -8, hz: -.08 }], [.5, { pi: -16, R: [-.28, .52, .1], L: [.28, .52, .1], hz: -.1 }], [.6, { pi: 36, R: [-.14, -.18, .66], L: [.14, -.18, .66], hz: .16, hh: -.14, hn: -8 }], [.8, { pi: 38, R: [-.14, -.28, .6], L: [.14, -.28, .6], hh: -.16 }], [1, { pi: 9, R: [-.22, -.36, .36], L: [.3, -.42, .3], hz: 0, hh: 0, hn: -8 }]], { hit: .6 }],
    // 두 손을 벌려 던져 준다
    cast: [[[0, { tw: 0, pi: 10, R: [-.28, -.26, .36], L: [.28, -.26, .36], hn: 10, hz: 0, hh: 0, pr: 60, pl: 60, ro: 0 }], [.36, { pi: -10, R: [-.6, .06, .1], L: [.6, .06, .1], hn: -4, hz: -.06, pr: 10, pl: 10 }], [.5, { pi: -13, R: [-.63, .12, .04], L: [.63, .12, .04] }], [.6, { pi: 24, R: [-.2, -.04, .68], L: [.2, -.04, .68], hz: .12, hh: -.06, pr: -60, pl: -60, hn: 0 }], [.8, { pi: 20, R: [-.26, -.02, .64], L: [.26, -.02, .64] }], [1, { pi: 9, R: [-.22, -.36, .36], L: [.3, -.42, .3], hz: 0, hh: 0, hn: -8, pr: 80, pl: 60 }]], { hit: .6 }],
    summon: [[[0, { tw: 0, pi: 10, R: [-.3, -.3, .3], L: [.3, -.3, .3], hn: 14, hh: 0, ro: 0 }], [.5, { pi: -10, R: [-.5, .3, .26], L: [.5, .3, .26], hn: -12, hh: .04, pr: 20, pl: 20 }], [.75, { pi: -8, R: [-.52, .28, .28], L: [.52, .28, .28] }], [1, { pi: 9, R: [-.22, -.36, .36], L: [.3, -.42, .3], hn: -8, hh: 0 }]], { hit: .5 }],
    // 자장가: 요람 쪽으로 몸을 기울여 천천히 흔든다
    lull: [[[0, { tw: 14, pi: 14, ro: 7, hx: .04, hn: 2, hw: 14, hh: -.02, hz: 0, hy: 0, R: [-.06, -.3, .46], L: [.36, -.4, .34], pr: 80, pl: 60 }], [.25, { ro: 0, hx: 0, pi: 11 }], [.5, { tw: 6, ro: -7, hx: -.04, hw: 12, pi: 14, R: [-.1, -.26, .48] }], [.75, { ro: 0, hx: 0, pi: 11 }], [1, { tw: 14, ro: 7, hx: .04, hw: 20, pi: 14, R: [-.06, -.3, .46] }]], { loop: true }],
    // 모든 팔을 벌렸다가 한 번에 끌어안는다
    hug: [[[0, { tw: 0, pi: 8, ro: 0, R: [-.36, -.2, .34], L: [.36, -.2, .34], hn: 8, hh: 0, hz: 0, pr: 40, pl: 40 }], [.3, { pi: -14, R: [-.7, .1, .06], L: [.7, .1, .06], hn: -8, hh: .03 }], [.5, { pi: -16, R: [-.72, .14, .0], L: [.72, .14, .0] }], [.58, { pi: 20, R: [-.08, -.18, .44], L: [.1, -.22, .44], hn: 20, hh: -.06, pr: 90, pl: 90 }], [.85, { pi: 22, R: [-.05, -.2, .42], L: [.07, -.24, .42], hn: 26 }], [1, { pi: 9, R: [-.22, -.36, .36], L: [.3, -.42, .3], hn: -8, hh: 0 }]], { hit: .55 }],
    // 고개를 번쩍 들고 똑바로 본다
    gaze: [[[0, { tw: 0, pi: 2, ro: 0, hn: -24, hw: 0, hh: .02, hz: 0, R: [-.3, -.6, .1], L: [.3, -.6, .1], pr: 10, pl: 10 }], [.5, { pi: 0, hn: -27, ro: 1.5 }], [1, { pi: 2, hn: -24, ro: 0 }]], { loop: true }],
    roar: [[[0, { pi: 10, tw: 0, ro: 0, hn: 16, R: [-.26, -.36, .34], L: [.3, -.42, .3], hh: 0 }], [.4, { pi: -14, hn: -20, R: [-.6, -.06, .16], L: [.6, -.06, .16], hh: .05, pr: 10, pl: 10 }], [.75, { pi: -11, hn: -16, R: [-.62, -.02, .14], L: [.62, -.02, .14] }], [1, { pi: 9, hn: 12, R: [-.22, -.36, .36], L: [.3, -.42, .3], hh: 0 }]], { hit: .4 }],
    // 주저앉아 얼굴을 감싼다
    stagger: [[[0, { tw: -6, pi: 42, ro: 5, hh: -.3, hz: .04, hn: 30, hw: 6, R: [-.12, -.02, .4], L: [.24, -.62, .36], pr: 90, pl: 60, F: [.18, .16, -.16, -.2] }], [.5, { pi: 47, ro: -3, hh: -.33, hn: 36, hw: -6 }], [1, { pi: 42, ro: 5, hh: -.3, hn: 30, hw: 6 }]], { loop: true }],
    stun: [[[0, { pi: 24, ro: 6, hn: 24, hh: -.08 }], [.5, { ro: -6, hn: 30 }], [1, { ro: 6, hn: 24 }]], { loop: true }], rise: [[[0, { pi: 50, hn: 40, hh: -.34, R: [-.2, -.4, .4], L: [.24, -.4, .4] }], [.6, { pi: 22, hn: 20, hh: -.1 }], [1, { pi: 9, hn: 12, hh: 0, R: [-.22, -.36, .36], L: [.3, -.42, .3] }]], {}],
    death: [[[0, { tw: 0, pi: 24, ro: 0, hh: -.12, hn: 16, R: [-.2, -.2, .42], L: [.26, -.3, .4], hz: 0 }], [.2, { pi: -10, hn: -22, hh: 0, R: [-.44, .0, .3], L: [.44, .0, .3] }], [.5, { pi: 18, hn: 14, hh: -.2, ro: 6, R: [-.16, -.3, .44], L: [.2, -.34, .42] }], [.8, { pi: 40, hn: 34, hh: -.42, ro: 10, R: [-.14, -.5, .4], L: [.18, -.52, .4] }], [1, { pi: 56, hn: 40, hh: -.5, ro: 14 }]], {}],
  }, alias: { atk2: 'slam', toll: 'lull', dig: 'cast', shoot: 'cast', charge: 'gaze' },
};

export const RIG2F = { sleeper, lampman, sleep };
void t2; void t3; void smooth; void U;
