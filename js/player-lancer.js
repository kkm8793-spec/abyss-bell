// 월식창: 창끝 거리의 4연무, 3단 찌르기, 받아치기, 초승달 낙하, 개기월식
import { tr } from './lang.js';
import { G, V, clamp, damp, rand, yawTo } from './core.js';
import { ELEM, addStatus, foesIn, foesInCone, foesInLine, healHero, nearestFoe } from './combat.js';
import { bestSpot, cutLine, flashLight, halo, landing, later, live, pickFoe, propFx, puff, seen, shoot, smash, smashCone, snd, strike } from './player-common.js';

// 은백 + 짙은 남색. 더운 색(CORONA)은 월식의 코로나에만 쓴다
const SILVER = '#c6d3ff', MOON = '#8ea3ff', INDIGO = '#3850cc', WHITE = '#dfe7ff', CORONA = '#ffa258';
// 은빛은 세 색이 모두 밝아 같은 세기라도 붉은 검기보다 훨씬 눈부시다. 검기 세기를 한꺼번에 낮춰 흰 덩어리가 되지 않게 한다
const GLOW = .5, slash = o => G.fx.slash({ ...o, intensity: (o.intensity ?? 2.4) * GLOW }), HIT = { fx: 'swordHit', color: INDIGO };
ELEM.moon ??= '#cfdcff';   // 피해 숫자 색
const O = { x: 0, z: 0 }, TIPV = V(), SR = Math.SQRT1_2, SIDE = Math.PI * .75;   // SIDE: 화면 오른쪽을 보는 방향각(세로로 선 고리를 카메라에 보이게)
/** 창끝 판정: 적의 몸 가장자리까지 이 거리(m)부터 */
const TIP = 1.85;
/** 벽 너머의 적은 뺀다 */
const clear = (x, z, L) => L.filter(f => !G.level || Math.hypot(f.x - x, f.z - z) < 1 + f.r || G.level.los(x, z, f.x, f.z));
const say = (h, text, color = SILVER, y = 2.55) => G.ui?.number(h.x, y, h.z, text, 'info', color);
/** 은빛 별: 흰 번짐 없이 가는 빛살만 */
const glint = (x, y, z, k = 1) => { puff('flare', x, y, z, 0, 0, 0, .17, 1.15 * k, .15, SILVER, 3, 0, 0); puff('flare', x, y, z, 0, 0, 0, .12, .6 * k, .1, WHITE, 3.4, 0, 0); };
/** 달 모양으로 도는 칼빛. 고리 하나를 초승달 n개로 채운다 */
function crescents(x, y, z, R, n, o = {}) { const a0 = o.yaw ?? rand(6.283); for (let i = 0; i < n; i++) slash({ x, y, z, yaw: a0 + i / n * 6.283, radius: R, arc: o.arc ?? 5.4 / n, tilt: o.tilt ?? 0, color: i % 2 ? INDIGO : MOON, color2: WHITE, dur: o.dur ?? .26, width: o.width ?? 1, intensity: o.k ?? 2.4, reverse: o.reverse, sparks: o.sparks ?? 4 }); }
/** 천천히 떠오르는 달가루 */
function motes(n, x, z, r, y = .2) { for (let i = 0; i < n; i++) { const a = rand(6.283), d = r * Math.sqrt(Math.random()); puff(i % 4 ? 'glow' : 'flare', x + Math.sin(a) * d, y + rand(.5), z + Math.cos(a) * d, rand(-.3, .3), rand(.6, 2), rand(-.3, .3), rand(.7, 1.5), i % 4 ? rand(.07, .13) : .24, .01, i % 3 ? MOON : SILVER, 4, 0, .5); } }

// ── 언월무 ── 창끝(먼 거리)으로 맞히면 +30%. 마지막은 한 바퀴 돌며 벤다
function sweep(h, a, i) {
  const S = h.C.skills[0], y = h.yaw, spin = i === 3, R = S.range, k = spin ? 1.7 : 1, far = [], near = []; if (spin) smash(h.x, h.z, R * .92); else smashCone(h, y, R);
  for (const f of clear(h.x, h.z, spin ? foesIn(h.x, h.z, R) : foesInCone(h.x, h.z, y, R, 1.2))) (Math.hypot(f.x - h.x, f.z - h.z) - f.r >= TIP ? far : near).push(f);
  const base = { element: 'moon', knock: spin ? 6.5 : 1.6, stop: spin ? .06 : .032, shake: spin ? .34 : .11, ...HIT }; let n = 0;
  if (near.length) n += strike(h, near, { ...base, mul: S.mul * k, fxScale: spin ? .6 : .45, sound: spin ? 'hitHeavy' : undefined, vol: .75 }).n;
  if (far.length) {
    let first = null; const r = strike(h, far, { ...base, mul: S.mul * k * 1.3, knock: base.knock + 1, stop: spin ? .085 : .05, shake: spin ? .42 : .17, fxScale: spin ? .75 : .6, sound: 'hit2', vol: .8, each: f => { first ??= f; tipSpark(h, f); } });
    n += r.n; if (r.n) { h.gain(Math.min(6, r.n * 2 + 1)); snd('sword', h.x, h.z, .5, 1.75 + i * .07); snd('knife', h.x, h.z, .35, 1.5); G.input?.vibrate?.(spin ? 16 : 8); if (G.time - (h.tipAt ?? -9) > .5 || G.time < h.tipAt) { h.tipAt = G.time; G.ui?.number(first.x, (first.h ?? 1.8) + .75, first.z, tr('창끝'), 'info', SILVER); } }
  }
  if (n) h.gain(3 + Math.min(4, n - 1));
  if (spin) { G.fx.decal('ring', h.x, h.z, { size: R + .5, color: INDIGO, intensity: .9, life: .32 }); G.fx.shock(h.x, 1, h.z, { radius: R, strength: .3, life: .25 }); halo('streak', 12, h.x, .5, h.z, R * .8, 5, .28, .09, 0, SILVER, 4, 1.4, 2, 2); snd('swing2', h.x, h.z, .6, .8); }
}
/** 창끝 표시: 날이 스친 자리에 가는 은빛 가로획과 별 */
function tipSpark(h, f) { const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz) || 1, x = f.x - dx / d * f.r * .7, z = f.z - dz / d * f.r * .7, y = Math.min(f.h ?? 1.8, 2.6) * .6, sx = dz / d, sz = -dx / d; glint(x, y, z); cutLine(x - sx * 1.05, y - .18, z - sz * 1.05, x + sx * 1.05, y + .18, z + sz * 1.05, SILVER, .1, .2); puff('ring', x, y, z, 0, 0, 0, .2, .3, 1.35, MOON, 2.4); }
const TILT = [-.16, .2, -.62];
const arc = (h, i) => {
  const y = h.yaw, fx = G.fx, o = { x: h.x, y: 1.12, z: h.z, yaw: y, color2: WHITE };
  if (i < 3) { const rev = i === 1; slash({ ...o, radius: 3.15, arc: 2.75, tilt: TILT[i], reverse: rev, color: INDIGO, dur: .25, width: 1.25, intensity: 2.6 }); slash({ ...o, y: 1.16, radius: 3.55, arc: 2.45, tilt: TILT[i], reverse: rev, color: SILVER, dur: .2, width: .42, intensity: 3, sparks: 10 }); snd(rev ? 'swing2' : 'swing', h.x, h.z, .75, 1.02 + i * .07); }
  else { slash({ ...o, radius: 3.6, arc: 5.9, tilt: -.08, color: INDIGO, dur: .32, width: 1.55, intensity: 2.8, sparks: 14 }); slash({ ...o, y: 1.3, yaw: y + Math.PI, radius: 3.65, arc: 5.2, tilt: .1, color: SILVER, dur: .28, width: .5, intensity: 3.2, sparks: 12 }); snd('heavy', h.x, h.z, .6, 1.3); snd('swing2', h.x, h.z, .7, 1.15); }
};
const atk = [
  { clip: 'atk1', dur: .42, hit: .38, cancel: .22, next: .74, lunge: 1.7, step: .35, move: .55, arc, fn: sweep },
  { clip: 'atk2', dur: .4, hit: .38, cancel: .22, next: .74, lunge: 1.4, step: .3, move: .55, arc, fn: sweep },
  { clip: 'atk3', dur: .4, hit: .38, cancel: .22, next: .76, lunge: 1.4, step: .3, move: .55, arc, fn: sweep },
  { clip: 'atk4', dur: .58, hit: .45, cancel: .28, next: .88, lunge: 1.6, step: .45, move: .45, arc, fn: sweep },
];

// ── 월광 찌르기 ── 세 번 이어 누른다. 충전 칸(3)이 남은 단수, 재사용 고리가 이어 누를 수 있는 시간을 보여 준다
const WINDOW = 2, STAGE = [
  { clip: 'thrust1', dur: .36, hit: .35, pre: .02, go: 2.7, poke: 2, mul: 1, w: .7, knock: 2.5, stop: .035, shake: .16 },
  { clip: 'thrust2', dur: .36, hit: .35, pre: .02, go: 3.5, poke: 2.4, mul: 1.3, w: .85, knock: 3.5, stop: .05, shake: .26 },
  { clip: 'thrust3', dur: .54, hit: .4, pre: .07, go: 4.7, poke: 3, mul: 1.8, w: 1.2, knock: 9, stop: .1, shake: .62 },
];
/** 전설 '네 번째 걸음': 셋째가 이어지는 찌르기가 되고, 마지막은 닿는 거리가 두 배(7.7 → 15.4m). v: 연출의 크기(0~2) */
const FOUR = [STAGE[0], STAGE[1], { clip: 'thrust1', dur: .4, hit: .35, pre: .02, go: 4, poke: 2.7, mul: 1.9, w: 1, knock: 4, stop: .06, shake: .34, v: 1 }, { ...STAGE[2], dur: .6, pre: .08, go: 6.6, poke: 8.8, mul: 3, w: 1.3, v: 2, long: true }];
const chain = h => h.thr ||= { on: false, left: 3, max: 3, t: 0, renew: false };
/** 여러 칸짜리 충전은 대기시간이 끝날 때 한꺼번에 찬다. 장비를 갈아 끼워 칸만 늘어난 것은 채우지 않는다 */
const refill = (h, i) => { if (!(h.charges[i] > 0 && h.charges[i] < h.chargeMax[i])) return; if (h.cds[i] <= 0 || h.cds[i] >= h.cdMax[i] - .001) { h.charges[i] = h.chargeMax[i]; h.cds[i] = 0; } else h.charges[i] = 0; };
function rearm(h) { const c = chain(h); c.on = c.renew = false; h.charges[1] = h.chargeMax[1]; h.cds[1] = 0; if (h.dead) return; say(h, tr('연격 재개')); snd('perfect', h.x, h.z, .35, 1.5); G.fx.decal('ring', h.x, h.z, { size: 1.7, color: SILVER, intensity: 2.2, life: .35 }); }
function endChain(h) { const c = chain(h); if (c.renew) { rearm(h); return; } c.on = false; h.charges[1] = 0; h.cds[1] = h.cdMax[1]; }
function thrust(h, aim) {
  const S = h.C.skills[1], c = chain(h); if (!c.on) c.max = h.chargeMax[1]; const before = c.on ? c.left : c.max, L = c.max > 3 ? FOUR : STAGE, i = clamp(c.max - before, 0, L.length - 1), Q = L[i], st = Q.v ?? i, reach = Q.go + Q.poke, T = Q.dur * Q.hit, fx = G.fx; let yaw, d;
  if (!c.on) c.renew = false; c.left = h.charges[1]; c.on = true; c.t = WINDOW + T;   // '쌍둥이' 전설이면 충전이 줄지 않아 같은 단을 한 번 더 찌른다
  if (aim) { yaw = aim.yaw; d = Q.go * clamp(aim.k ?? 1, .35, 1); }
  else { const aimAt = r => h.stickOn ? pickFoe(h, r + 1, h.stickYaw, .8) : pickFoe(h, r + 1.5, h.yaw, Math.PI, .7); let f = aimAt(Math.min(reach, 7.7)); if (!f && Q.long) { f = aimAt(reach - 1.5); if (f && !seen(f.x, f.z)) f = null; } if (f) { const D = Math.hypot(f.x - h.x, f.z - h.z); yaw = yawTo(h.x, h.z, f.x, f.z); d = st === 2 ? clamp(D + f.r + .9, 2.2, Q.go) : clamp(D - f.r - TIP + .1, .35, Q.go); } else { yaw = h.stickOn ? h.stickYaw : h.yaw; d = Q.go; } }
  if (!Number.isFinite(yaw)) yaw = h.yaw; const s = Math.sin(yaw), co = Math.cos(yaw), x0 = h.x, z0 = h.z; let gone = 0, ghost = 0; h.yaw = yaw; if (st === 2) h.inv = Math.max(h.inv, T + .05);
  fx.burst('dust', x0, .1, z0, { scale: .6 + st * .3, dirX: -s, dirZ: -co }); snd('dash', x0, z0, .5 + st * .15, 1.35 - st * .12); h.rig.afterimage(INDIGO, .2 + st * .07); h.weaponTrail(st === 2 ? SILVER : MOON, Q.dur * .8, .16 + st * .05, 2.4);
  if (st === 2) { fx.decal('rune', x0, z0, { size: 1.5, color: INDIGO, intensity: 1.2, life: .4 }); halo('streak', 14, x0, 1, z0, 2.4, -14, .16, .09, .02, SILVER, 4, 0, 0, 2.4); snd('castDark', x0, z0, .35, 1.6); }
  h.start({
    id: 'thrust', clip: Q.clip, dur: Q.dur, slot: 1, st, cancelSkill: T + (st === 2 ? .1 : .045), cancelDodge: T, cancelAtk: T + (st === 2 ? .16 : .09), cancelMove: T + .13, move: 0, turn: false, ev: [[T, () => pierce(h, S, Q, st, x0, z0, yaw)]],
    up(a, dt) {
      if (a.t < Q.pre || a.ei > 0) return; const k = clamp((a.t - Q.pre) / (T - Q.pre - .012), 0, 1), w = d * (1 - (1 - k) ** 1.7) - gone; gone += w; h.shift(s * w, co * w); smash(h.x, h.z, .9);
      if (st > 0 && (ghost -= dt) <= 0) { ghost = .05; h.rig.afterimage(INDIGO, .16); }
      for (let i = 0; i <= st; i++) puff('streak', h.x + rand(-.4, .4), rand(.4, 1.6), h.z + rand(-.4, .4), -s * rand(3, 8), rand(-.2, .4), -co * rand(3, 8), rand(.14, .26), rand(.05, .1), 0, i % 2 ? INDIGO : SILVER, 4, 0, 1, 1, 2.4);
    },
  });
  if (c.left <= 0) endChain(h);
}
/** 창끝이 닿는 순간. 지나온 길과 창이 뻗은 길 위의 적을 모두 꿰뚫는다 */
function pierce(h, S, Q, st, x0, z0, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw), hx = h.x, hz = h.z, p = landing(h, hx + s * Q.poke, hz + c * Q.poke), x = p.x, z = p.z, y = 1.08, fx = G.fx; h.vx = s * 2; h.vz = c * 2; if (Q.long) for (let d = 1; d < Math.hypot(x - hx, z - hz); d += 1.6) smash(hx + s * d, hz + c * d, 1); else smash((hx + x) / 2, (hz + z) / 2, Q.poke * .55 + .3); smash(x, z, .7);
  const r = strike(h, clear(hx, hz, foesInLine(x0 + s * .3, z0 + c * .3, x, z, Q.w)), { mul: S.mul * Q.mul, element: 'moon', skill: true, knock: Q.knock, dirX: s, dirZ: c, ...HIT, fxScale: .5, stop: Q.stop, shake: Q.shake, sound: st === 2 ? 'hitHeavy' : 'hit2', each: f => { if (h.tal('thrustBleed')) addStatus(f, 'bleed', 4, { dps: h.stats.atk * .4 }); } }); thrustHit(h, r);
  // 길: 남색 겉빛 → 은빛 → 흰 심
  const bx = x0 + s * .5, bz = z0 + c * .5, ex = x + s * (.5 + st * .35), ez = z + c * (.5 + st * .35); cutLine(bx, y, bz, ex, y, ez, INDIGO, .26 + st * .1, .26 + st * .05); cutLine(hx + s * .5, y + .02, hz + c * .5, ex, y + .02, ez, MOON, .1 + st * .04, .22 + st * .04); cutLine(hx + s * .7, y + .04, hz + c * .7, ex, y + .04, ez, WHITE, .05 + st * .035, .18 + st * .05);
  puff('ring', x, y, z, s * 3, 0, c * 3, .22 + st * .05, .3, 1.5 + st * .8, SILVER, 2.4); glint(x, y, z, .9 + st * .15); snd('sword', x, z, .55 + st * .15, 1.5 - st * .18); snd('stab', x, z, .45 + st * .2, 1.2 - st * .15);
  for (let i = 0; i < 6 + st * 5; i++) { const o = rand(-.3, .3); puff(i % 5 ? 'streak' : 'shard', x + c * o, y + rand(-.3, .3), z - s * o, s * rand(4, 13) + rand(-2, 2), rand(-1, 3), c * rand(4, 13) + rand(-2, 2), rand(.16, .34), i % 5 ? .1 : .16, 0, i % 3 ? SILVER : INDIGO, 4.5, -6, 2, 1, i % 5 ? 2.4 : 0); }
  if (st > 0) { slash({ x: x - s * 1.5, y, z: z - c * 1.5, yaw, radius: 1.7 + st * .5, arc: 2.5, tilt: .95, color: INDIGO, color2: WHITE, dur: .22, width: .8 + st * .2, intensity: 2.8 }); slash({ x: x - s * 1.5, y, z: z - c * 1.5, yaw, radius: 1.7 + st * .5, arc: 2.5, tilt: -.95, reverse: true, color: MOON, color2: WHITE, dur: .22, width: .8 + st * .2, intensity: 2.8 }); }
  if (st < 2) { if (!r.n) G.shake(.08 + st * .06); return; }
  // 3단: 길을 따라 고리가 터지고 끝에서 초승달이 벌어진다
  const L = Math.hypot(ex - x0, ez - z0); G.shake(r.n ? .62 : .38); G.input?.vibrate?.(30); snd('boom', x, z, .45, 1.5); snd('clang', x, z, .3, 1.9); fx.shock(x, y, z, { radius: 4, strength: .7, life: .36 }); flashLight(x, 1.4, z, INDIGO, 13, 7, .3); fx.decal('crack', (hx + x) / 2, (hz + z) / 2, { size: 1.7, yaw, color: MOON, intensity: 2.2, life: 1.6 });
  for (const q of [-1, 1]) later(h, .035, () => { const ox = c * q * .55, oz = -s * q * .55; cutLine(x0 + ox * 1.6, y, z0 + oz * 1.6, ex + ox * .2 + s * .5, y, ez + oz * .2 + c * .5, INDIGO, .3, .26); cutLine(x0 + ox * 1.6, y + .02, z0 + oz * 1.6, ex + ox * .2 + s * .5, y + .02, ez + oz * .2 + c * .5, SILVER, .07, .24); });
  slash({ x: ex - s * 3.1, y: 1, z: ez - c * 3.1, yaw, radius: 3.4, arc: 2.3, color: INDIGO, color2: WHITE, dur: .34, width: 1.5, intensity: 3, sparks: 12 });
  if (Q.long) farMoon(h, hx, hz, x, z, yaw);
  const rings = Q.long ? clamp(Math.round(L / 2.1), 4, 7) : 4; for (let i = 0; i < rings; i++) later(h, .02 + i * (Q.long ? .02 : .028), () => { const k = (i + 1) / (rings + .4), px = x0 + s * L * k, pz = z0 + c * L * k; puff('ring', px, y, pz, 0, 0, 0, .26, .4, 2.1 + i * .3, i % 2 ? INDIGO : SILVER, 2.4); for (const q of [-1, 1]) for (let j = 0; j < 3; j++) puff('streak', px, y, pz, c * q * rand(4, 9) + s * 3, rand(-1, 3), -s * q * rand(4, 9) + c * 3, .26, .1, 0, j ? MOON : WHITE, 4, -4, 2, 1, 2.4); });
  if (h.tal('thrustWave')) spearWave(h, S, x0, z0, yaw);
}
/** 두 배로 뻗은 찌르기: 창끝에서 자라난 달빛 창대가 길 끝까지 꽂히고, 지난 자리마다 초승달이 벌어진다 */
function farMoon(h, x0, z0, x1, z1, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw), D = Math.hypot(x1 - x0, z1 - z0), y = 1.08, fx = G.fx; if (D < 3.2) return; snd('swing2', x1, z1, .7, .7); snd('nova', x1, z1, .3, 1.6);
  for (const [q, w, col, l] of [[0, .5, INDIGO, .34], [0, .15, MOON, .3], [.01, .06, WHITE, .24]]) cutLine(x0 + s * .6, y + q, z0 + c * .6, x1 + s * .5, y + q, z1 + c * .5, col, w, l);
  for (let d = 2.4, j = 0; d < D; d += 2.3, j++) { const px = x0 + s * d, pz = z0 + c * d; later(h, .02 + d * .008, () => { slash({ x: px - s * 1.5, y: .95, z: pz - c * 1.5, yaw, radius: 1.9, arc: 2, tilt: j % 2 ? .8 : -.8, reverse: j % 2 === 0, color: j % 2 ? INDIGO : MOON, color2: WHITE, dur: .26, width: .9, intensity: 2.6, sparks: 2 }); if (j % 2) fx.decal('crack', px, pz, { size: 1.2, yaw, color: MOON, intensity: 1.8, life: 1.3 }); }); }
  later(h, .02 + D * .008, () => { puff('ring', x1, y, z1, 0, 0, 0, .3, .4, 3.2, SILVER, 2.2); glint(x1, y, z1, 1.5); fx.decal('ring', x1, z1, { size: 1.8, color: MOON, intensity: 1.5, life: .35 }); halo('streak', 10, x1, y, z1, .2, 8, .26, .1, 0, SILVER, 4.4, .6, 2, 2.2); flashLight(x1, 1.4, z1, INDIGO, 14, 7, .3); });
}
function thrustHit(h, r) { if (r.n) h.gain(2 * Math.min(3, r.n)); if (!r.kills || !h.tal('thrustReset')) return; const c = chain(h); if (c.on) { if (!c.renew) { c.renew = true; snd('perfect', h.x, h.z, .25, 1.8); } } else if (h.charges[1] <= 0) rearm(h); }
/** 특성 '창기': 창 모양 달빛이 뻗어 나간다 */
function spearWave(h, S, x, z, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw); snd('swing2', x, z, .7, .8);
  shoot(h, { x, z, y: 1.05, yaw, speed: 21, range: 11, r: .85, pierce: true, prop: 'wave', propOpt: { color: MOON, intensity: .6 }, scale: 1.25,
    onHit: f => { thrustHit(h, strike(h, [f], { mul: S.mul * .8, element: 'moon', skill: true, knock: 5, dirX: s, dirZ: c, ...HIT, fxScale: .6, shake: .1, vol: .6 })); return false; },
    trail: (px, y, pz, dt, q) => { if ((q.gap = (q.gap || 0) - dt) > 0) return; q.gap = .03; cutLine(px - s * 2.6, y, pz - c * 2.6, px + s * 1.7, y, pz + c * 1.7, SILVER, .16, .09); for (let i = 0; i < 2; i++) { const o = rand(-.8, .8); puff('streak', px + c * o, y + rand(-.2, .2), pz - s * o, -s * 3, 0, -c * 3, .24, .09, 0, i ? INDIGO : SILVER, 4, 0, 1, 1, 2); } },
    onEnd: (px, y, pz) => { halo('streak', 9, px, y, pz, .2, 6, .22, .09, 0, SILVER, 4, 0, 3, 1.6); puff('ring', px, y, pz, 0, 0, 0, .2, .3, 1.8, MOON, 2.2); } });
}

// ── 달그림자 ── 자세 동안 h.parry가 남아 있고, 이때 맞으면 combat.hurtHero가 onParry를 부른다
function parry(h) {
  const S = h.C.skills[2], T = .5 + (h.tal('parryLong') ? .35 : 0), fx = G.fx; let ring = 0, turn = rand(6.28), off = false; if (h.inv <= .65) h.inv = 0;   // 남은 무적이 받아치기를 가로채지 않게
  h.parry = Math.max(h.parry || 0, T); h.onParry = o => riposte(h, S, o); const rest = () => Math.max(0, (h.braced || 0) - G.time);   // 원장의 사슬이 준 자세가 남아 있으면 끝나고도 이어진다
  snd('shadow', h.x, h.z, .5, 1.7); snd('equip', h.x, h.z, .45, 1.5); fx.decal('rune', h.x, h.z, { size: 1.5, color: INDIGO, intensity: .9, life: T, fadeIn: .05 }); halo('streak', 12, h.x, 1, h.z, 1.9, -10, .16, .08, .02, SILVER, 4, 0, 0, 2.2);
  const light = fx.light(h.x, 1.4, h.z, { color: INDIGO, intensity: 6, dist: 5 });
  h.start({
    id: 'parry', clip: 'parry', dur: T + .24, slot: 2, move: .25, turn: false, cancelDodge: 0, cancelSkill: T + .07, cancelAtk: T + .13, cancelMove: T + .15,
    up(a, dt) {
      const y = 1.08; light?.set(h.x, 1.4, h.z);
      if (a.t < T) { // 몸을 감싼 달 원반: 은빛 테, 남색 바탕, 안을 도는 초승달
        if ((ring -= dt) <= 0) { ring = .05; turn += .62; const g = Math.min(1, a.t / .07), q = 2.5 * (1.25 - .25 * g); puff('ring', h.x, y, h.z, 0, 0, 0, .13, q, q * 1.03, SILVER, .95); puff('glow', h.x, y, h.z, 0, 0, 0, .14, 2.7, 2.7, INDIGO, .22); slash({ x: h.x, y, z: h.z, yaw: SIDE, radius: 1.28, arc: 2.1, tilt: Math.PI / 2 + Math.sin(turn) * .25, reverse: Math.sin(turn * .7) > 0, color: MOON, color2: WHITE, dur: .15, width: .5, intensity: 2, sparks: 1 }); }
        const q = a.t * 11; for (let i = 0; i < 2; i++) puff('glow', h.x + Math.sin(q + i * 3.14) * 1.15, y + Math.sin(q * .5) * .5, h.z + Math.cos(q + i * 3.14) * 1.15, 0, 0, 0, .18, .16, .02, i ? MOON : SILVER, 4, 0, 0);
      } else if (!off) { off = true; h.parry = rest(); light?.kill(); halo('smoke', 5, h.x, .8, h.z, .7, 1.4, .4, .5, .9, '#2a3052', 1, .2, 3); snd('swing', h.x, h.z, .3, .7); }
    },
    end() { h.parry = rest(); light?.kill(); },
  });
}
/** 받아쳤다: 쇳소리·멈춤 → 초승달 반격 */
export function riposte(h, S, o = {}) {
  const fx = G.fx, D = Number.isFinite(o.x) && Number.isFinite(o.z) ? Math.hypot(o.x - h.x, o.z - h.z) : 0; if (D > .15) h.yaw = yawTo(h.x, h.z, o.x, o.z); const yaw = h.yaw, s = Math.sin(yaw), c = Math.cos(yaw), px = h.x + s * .95, pz = h.z + c * .95;
  h.parry = h.braced = 0; h.inv = Math.max(h.inv, .6); h.cds[2] = 0; h.charges[2] = h.chargeMax[2]; h.gain(15); h.fightT = 4;
  G.hitstop(.13); G.slowmo(.28, .42); G.shake(.4); G.input?.vibrate?.(40); snd('clang', h.x, h.z, .75, 1.55); snd('perfect', h.x, h.z, .6, 1.2); snd('sword', h.x, h.z, .8, 1.35); say(h, tr('받아치기!'));
  glint(px, 1.25, pz, 2); puff('ring', px, 1.2, pz, 0, 0, 0, .34, .5, 3.4, SILVER, 1.5); puff('ring', px, 1.2, pz, 0, 0, 0, .5, .3, 5, INDIGO, 2, 0, 0, 1, 0, .05); fx.shock(h.x, 1.1, h.z, { radius: 5, strength: .45, life: .5 }); flashLight(px, 1.4, pz, INDIGO, 18, 8, .4); h.rig.afterimage(SILVER, .5);
  for (let i = 0; i < 12; i++) { const q = yaw + rand(-1.2, 1.2); puff('streak', px, 1.2, pz, Math.sin(q) * rand(5, 12), rand(-1, 5), Math.cos(q) * rand(5, 12), rand(.2, .4), .09, 0, i % 3 ? SILVER : MOON, 5, -8, 1.5, 1, 2.6); }
  if (h.tal('parryHeal')) { healHero(h.stats.maxHp * .12); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; puff('glow', h.x + Math.sin(a) * 1.6, .3, h.z + Math.cos(a) * 1.6, -Math.sin(a) * 2.6, 1.5, -Math.cos(a) * 2.6, .5, .2, .03, i % 2 ? '#b9ffd8' : SILVER, 3.4, 0, 0); } fx.decal('ring', h.x, h.z, { size: 1.8, color: '#b9ffd8', intensity: 1.6, life: .5 }); }
  h.weaponTrail(SILVER, .4, .2, 2.6);
  h.start({ id: 'counter', clip: 'counter', dur: .46, slot: 2, move: .35, turn: false, cancelDodge: .05, cancelSkill: .15, cancelAtk: .2, cancelMove: .24, ev: [[.115, () => counter(h, S, yaw, D)]] }); if (h.leg('moonfall')) moonfall(h, o);
}
/** 전설 '떨어지는 초승달': 받아친 지 .35초 뒤, 때린 적(없으면 가까운 적) 위로 초승달이 떨어진다 */
const MF = { t: .35, R: 2.6, mul: 4.5 };
function moonfall(h, o) {
  const fx = G.fx, see = f => f && (!G.level || G.level.los(h.x, h.z, f.x, f.z)) ? f : null, f = o.by && live(o.by) && !o.by.hidden && Math.hypot(o.by.x - h.x, o.by.z - h.z) < 16 && see(o.by) || Number.isFinite(o.x) && Number.isFinite(o.z) && see(nearestFoe(o.x, o.z, 2.5, { los: false })) || pickFoe(h, 12); let x, z, t = 0, drop = null, px = 0, py = 0, pz = 0; if (f) { x = f.x; z = f.z; } else { const p = landing(h, h.x + Math.sin(h.yaw) * 2, h.z + Math.cos(h.yaw) * 2); x = p.x; z = p.z; }
  const mark = fx.decal('aimCircle', x, z, { size: MF.R, color: MOON, intensity: 1 }), at = v => { const e = 1 - v; return [x - 2.6 * e, .9 + 11 * e, z + 1.2 * e]; }; snd('castDark', x, z, .3, 1.7); halo('streak', 12, x, .4, z, MF.R + .8, -9, .3, .09, .02, SILVER, 4, .8, 0, 2.4);
  h.add({ up(dt) {
    if (h.dead) return true; t += dt; if (f && live(f) && t < MF.t - .06) { x = f.x; z = f.z; } DS2.x = x; DS2.z = z; mark?.set(DS2); const v = clamp((t - .13) / (MF.t - .13), 0, 1);
    if (v > 0) { const [a, b, c] = at(v * v); if (!drop) { drop = fx.prop('wave', { color: MOON, intensity: .62 }); px = a; py = b; pz = c; } drop?.set(a, b, c, SIDE, 0, Math.PI / 2 - .3); drop?.scale(1.1 + v * .9); if (dt > 0) { cutLine(px, py, pz, a, b, c, INDIGO, .6, .22); cutLine(px, py, pz, a, b, c, SILVER, .16, .18); for (let i = 0; i < 2; i++) puff('streak', a + rand(-.6, .6), b + rand(-.5, .9), c + rand(-.6, .6), -2, rand(4, 8), 1, .3, .1, 0, i ? SILVER : MOON, 4, 0, 0, 1, 2.6); } px = a; py = b; pz = c; }
    if (t < MF.t) return false; moonHit(h, x, z); return true;
  }, end() { mark?.kill(); drop?.kill(); } });
}
const DS2 = { x: 0, z: 0 };
function moonHit(h, x, z) {
  const fx = G.fx, R = MF.R; smash(x, z, R); G.shake(.5); G.input?.vibrate?.(26); snd('slam', x, z, .6, 1.3); snd('sword', x, z, .6, .8); snd('nova', x, z, .35, 1.7);
  strike(h, clear(x, z, foesIn(x, z, R)), { mul: MF.mul, element: 'moon', noProc: true, knock: 5, ox: x, oz: z, ...HIT, fxScale: .55, stop: .05, shake: .3, sound: 'hitHeavy', vol: .7 });
  crescents(x, .7, z, R * .95, 3, { arc: 1.7, tilt: .1, width: 1.1, dur: .32, k: 2.6 }); for (const q of [-1, 1]) slash({ x: x + q * .5, y: .7, z: z - q * .5, yaw: SIDE + (q < 0 ? Math.PI : 0), radius: R * .85, arc: 1.7, tilt: Math.PI / 2 - .3, reverse: q < 0, color: q < 0 ? INDIGO : MOON, color2: WHITE, dur: .34, width: 1, intensity: 2.2, sparks: 4 });
  fx.decal('ring', x, z, { size: R, color: SILVER, intensity: 1, life: .34 }); fx.decal('crack', x, z, { size: R * .75, color: INDIGO, intensity: 2.6, life: 2 }); fx.decal('aura', x, z, { size: R * .8, color: INDIGO, intensity: .6, life: 1.2 }); fx.shock(x, .8, z, { radius: 4.2, strength: .45, life: .35 }); fx.burst('dust', x, .1, z, { scale: 1 }); flashLight(x, 1.6, z, INDIGO, 20, 8, .4); halo('streak', 14, x, .4, z, .5, 9, .34, .12, 0, SILVER, 4.5, 4, 1.4, 2.3, -12); motes(9, x, z, R * .8);
}
function counter(h, S, yaw, D) {
  const x = h.x, z = h.z, R = S.range, fx = G.fx; smash(x, z, R); snd('heavy', x, z, .9, 1.15); snd('nova', x, z, .35, 1.5); snd('swing2', x, z, .8, .8);
  const r = strike(h, clear(x, z, foesIn(x, z, R)), { mul: S.mul, element: 'moon', skill: true, knock: 7, ...HIT, fxScale: .7, stop: .08, shake: .7, sound: 'hitHeavy', each: f => addStatus(f, 'stun', 1.4) }), hit = r.n; flashLight(x, 1.2, z, INDIGO, 16, 8, .3);
  slash({ x, y: 1.1, z, yaw, radius: R + .25, arc: 6, tilt: -.06, color: INDIGO, color2: WHITE, dur: .4, width: 2, intensity: 2.8, sparks: 18 }); slash({ x, y: 1.35, z, yaw: yaw + Math.PI, radius: R + .3, arc: 5.4, tilt: .12, reverse: true, color: SILVER, dur: .32, width: .55, intensity: 3.2, sparks: 14 }); slash({ x, y: 1.2, z, yaw: yaw + 1.2, radius: R * .66, arc: 4.4, tilt: .2, color: MOON, color2: WHITE, dur: .3, width: .9, intensity: 2.2 });
  later(h, .07, () => crescents(x, 1.1, z, R * .92, 4, { yaw: yaw + .5, arc: 1.15, tilt: .32, width: .8, dur: .3, k: 2.6 })); fx.decal('ring', x, z, { size: R + .7, color: MOON, intensity: 1.3, life: .42 }); fx.decal('ring', x, z, { size: R * .7, color: INDIGO, intensity: 2, life: .55 }); halo('streak', 20, x, .7, z, .8, 13, .32, .11, 0, SILVER, 4.5, 1.2, 1.6, 2.4); G.shake(.5);
  if (!hit && D > 1.2) { // 멀리서 쏜 것을 받아치면 초승달이 쏜 쪽으로 되돌아간다
    const s = Math.sin(yaw), c = Math.cos(yaw); shoot(h, { x: x + s, z: z + c, yaw, speed: 20, range: 11, r: .9, pierce: true, prop: 'wave', propOpt: { color: MOON, intensity: .6 }, scale: 1.35, homing: 2.4, seekR: 9, onHit: f => { strike(h, [f], { mul: S.mul * .6, element: 'moon', skill: true, knock: 5, dirX: s, dirZ: c, ...HIT, fxScale: .7, shake: .2, each: g => addStatus(g, 'stun', .8) }); return false; }, onEnd: (px, y, pz) => halo('streak', 9, px, y, pz, .2, 6, .22, .09, 0, SILVER, 4, 0, 3, 1.6) });
  }
  if (h.tal('parryMoon')) for (let i = 0; i < 6; i++) later(h, .05 + i * .035, () => { // 되비친 달빛: 꽃잎처럼 퍼졌다가 적을 쫓는다
    const a = yaw + (i - 2.5) * 1.05; if (i % 2 === 0) snd('knife', h.x, h.z, .35, 1.5 + i * .06);
    shoot(h, { x: h.x + Math.sin(a) * .9, z: h.z + Math.cos(a) * .9, y: 1.2, yaw: a, speed: 13, range: 17, r: .45, prop: 'wave', propOpt: { color: i % 2 ? MOON : SILVER, trail: false }, scale: .5, homing: 8.5, seekR: 13, target: pickFoe(h, 12, a, 1.2) || pickFoe(h, 12), onHit: f => { strike(h, [f], { mul: S.mul * .2, element: 'moon', skill: true, knock: 2, ...HIT, fxScale: .45, shake: .08, vol: .45, sound: 'hit2', ox: h.x, oz: h.z }); return true; }, trail: (px, y, pz, dt, q) => { if ((q.gap = (q.gap || 0) - dt) > 0) return; q.gap = .016; puff('glow', px, y, pz, 0, 0, 0, .28, .28, .03, INDIGO, 2.6, 0, 0); puff('streak', px, y, pz, rand(-.5, .5), rand(-.2, .5), rand(-.5, .5), .2, .07, 0, SILVER, 4, 0, 0, 1, 1.5); }, onEnd: (px, y, pz) => puff('flare', px, y, pz, 0, 0, 0, .15, .8, .05, MOON, 4) });
  });
}

// ── 초승달 낙하 ── 화면 밖으로 솟았다가 은빛 혜성으로 내리꽂힌다
function vault(h, aim) {
  const S = h.C.skills[3], R = way(h); if (R.on) { goBack(h); return; }
  if (aim) { const d = S.range * clamp(aim.k ?? 1, .12, 1); O.x = h.x + Math.sin(aim.yaw) * d; O.z = h.z + Math.cos(aim.yaw) * d; }
  else if (!bestSpot(h, S.range, S.radius, O)) { const y = h.stickOn ? h.stickYaw : h.yaw, d = h.stickOn ? S.range * .75 : 3.5; O.x = h.x + Math.sin(y) * d; O.z = h.z + Math.cos(y) * d; }
  const p = landing(h, O.x, O.z), x0 = h.x, z0 = h.z; G.fx.burst('dust', x0, .1, z0, { scale: 1.2 }); G.fx.decal('ring', x0, z0, { size: 2.2, color: MOON, intensity: 2, life: .32 }); G.fx.shock(x0, .6, z0, { radius: 2.4, strength: .25, life: .25 }); snd('leap', x0, z0, 1, 1.15); snd('swing2', x0, z0, .5, .7); h.rig.afterimage(SILVER, .55);
  cutLine(x0, .3, z0, x0, 12, z0, INDIGO, .42, .34); cutLine(x0, .3, z0, x0, 12, z0, SILVER, .12, .28); halo('streak', 16, x0, .3, z0, .4, 2.5, .4, .1, 0, SILVER, 4, 10, 1, 2.6);
  if (h.leg('moonreturn')) { R.x = x0; R.z = z0; R.level = G.level; h.charges[3] = 0; } fall(h, S, p.x, p.z, { up: .25, hang: .1, dive: .17, top: 15, mul: 1, R: S.radius });
}
/** 도약 한 번. up초 솟고 hang초 머물고 dive초에 꽂힌다 */
function fall(h, S, x1, z1, q) {
  const x0 = h.x, z0 = h.z, hit = q.up + q.hang + q.dive, dur = hit / .7, fx = G.fx, first = q.mul === 1, far = Math.hypot(x1 - x0, z1 - z0); let ghost = 0, down = false, lx = x0, ly = 1, lz = z0; if (far > .3) h.yaw = yawTo(x0, z0, x1, z1);
  const mark = fx.decal('rune', x1, z1, { size: q.R * .62, color: INDIGO, intensity: .7 }), edge = fx.decal('aimCircle', x1, z1, { size: q.R, color: MOON, intensity: .7 }), light = fx.light(x1, 3, z1, { color: INDIGO, intensity: 5, dist: 7 }); h.weaponTrail(SILVER, dur, .22, 2.6);
  h.start({
    id: 'vault', clip: 'vault', dur, slot: 3, cancelSkill: hit + .07, cancelDodge: hit + .03, cancelAtk: hit + .1, cancelMove: hit + .13, move: 0, turn: false, alpha: () => h.y > 11 ? 0 : 1,
    ev: [[hit, () => { down = true; h.y = 0; h.setPos(x1, z1); cutLine(lx, ly, lz, x1, .1, z1, MOON, .16, .22); mark?.kill(); edge?.kill(); light?.kill(); crater(h, S, x1, z1, q); if (!(first && h.tal('vaultTwice') && skip(h, S))) openWay(h); }]],
    up(a, dt) {
      if (down) { h.y = 0; return; } const k = clamp(a.t / hit, 0, 1), e = k * k * (3 - 2 * k); h.setPos(x0 + (x1 - x0) * e, z0 + (z1 - z0) * e); h.inv = Math.max(h.inv, .09);   // 공중에서는 무적
      const t = a.t, v = clamp((t - q.up - q.hang) / q.dive, 0, 1); h.y = t < q.up ? q.top * (1 - (1 - t / q.up) ** 2) : q.top * (1 - v * v);
      light?.set(x1, 3 - v * 1.5, z1, 5 + v * 12);
      if (v > 0) { // 혜성
        cutLine(lx, ly, lz, h.x, h.y + 1, h.z, INDIGO, first ? .48 : .32, .26); cutLine(lx, ly, lz, h.x, h.y + 1, h.z, SILVER, first ? .15 : .1, .2); for (let i = 0; i < 4; i++) puff(i ? 'streak' : 'glow', h.x + rand(-.35, .35), h.y + rand(.4, 2), h.z + rand(-.35, .35), 0, rand(3, 9), 0, rand(.2, .4), i ? .11 : .5, 0, i % 2 ? SILVER : INDIGO, i ? 4.5 : 1.6, 0, 0, 1, i ? 2.6 : 0);
        if ((ghost -= dt) <= 0) { ghost = .04; h.rig.afterimage(MOON, .22); }
      } else if (t < q.up) { if ((ghost -= dt) <= 0) { ghost = .05; h.rig.afterimage(ghost && h.y > 3 ? INDIGO : SILVER, .3); } puff('streak', h.x + rand(-.3, .3), h.y + rand(.2, 1.4), h.z + rand(-.3, .3), 0, -rand(2, 6), 0, .3, .1, 0, SILVER, 4, 0, 0, 1, 2.6); }
      lx = h.x; ly = h.y + 1; lz = h.z;
      if (Math.random() < dt * 40) { const b = rand(6.283); puff('streak', x1 + Math.sin(b) * q.R, .1, z1 + Math.cos(b) * q.R, -Math.sin(b) * 4, rand(1, 3), -Math.cos(b) * 4, .3, .08, .01, i3(b), 3.6, 0, 0, 1, 2); }
      if (first && h.tal('vaultGrav') && dt > 0 && t > q.up * .5) for (const f of G.foes) { if (!live(f) || f.boss) continue; const dx = x1 - f.x, dz = z1 - f.z, d = Math.hypot(dx, dz); if (d < q.R + 3.2 && d > .7 && (!G.level || G.level.los(x1, z1, f.x, f.z))) { const w = 78 * dt * Math.min(1, d / 1.6) / Math.sqrt(f.mass || 1); f.vx += dx / d * w; f.vz += dz / d * w; } }
    },
    end() { h.y = 0; mark?.kill(); edge?.kill(); light?.kill(); },
  });
  if (first && h.tal('vaultGrav')) { snd('blackhole', x1, z1, .5, 1.5); halo('streak', 22, x1, .5, z1, q.R + 2.6, -11, .5, .1, .02, INDIGO, 4.5, .4, 0, 2.6); fx.decal('ring', x1, z1, { size: q.R + 2.8, color: INDIGO, intensity: 1.4, life: .5 }); }
}
const i3 = b => b % .3 > .1 ? MOON : SILVER;
/** 달빛 구덩이 */
function crater(h, S, x, z, q) {
  const fx = G.fx, k = q.R / S.radius, frost = h.tal('vaultFrost'), big = q.mul === 1; smash(x, z, q.R);
  const L = clear(x, z, foesIn(x, z, q.R)), r = strike(h, L, { mul: S.mul * q.mul, element: 'moon', skill: true, knock: frost ? 2 : 6.5, ox: x, oz: z, ...HIT, fxScale: L.length > 2 ? .28 : .5, stop: big ? .085 : .055, sound: 'hitHeavy', each: f => { if (frost) addStatus(f, 'freeze', 1.5); } }); if (r.n) h.gain(3 + Math.min(6, r.n * 2));
  G.shake(.95 * k); G.input?.vibrate?.(big ? 48 : 28); snd('slam', x, z, .9 * k, 1.05); snd('boom', x, z, .55 * k, 1.25); snd('clang', x, z, .3 * k, 2); if (frost) snd('freeze', x, z, .7);
  fx.burst('dust', x, .1, z, { scale: 1.7 * k }); fx.shock(x, .8, z, { radius: 6.5 * k, strength: .5 * k, life: .4 }); flashLight(x, 1.8, z, INDIGO, 24 * k, 10, .5); fx.beam(x, z, { color: INDIGO, height: 11, width: 1.3 * k, life: .6, intensity: .5 });
  fx.decal('crack', x, z, { size: q.R * 1.15, color: INDIGO, intensity: 2.6, life: 3.4 }); fx.decal('aura', x, z, { size: q.R * 1.05, color: INDIGO, intensity: .7, life: 2.2 }); fx.decal('ring', x, z, { size: q.R * 1.3, color: SILVER, intensity: .55, life: .34 }); fx.decal('ring', x, z, { size: q.R * 1.7, color: INDIGO, intensity: 1.1, life: .6, delay: .05 }); if (frost) { halo('shard', 14, x, .3, z, .8, 5, .8, .2, .05, '#8fc4ff', 1.4, 5, 1, 0, -14); halo('smoke', 7, x, .4, z, .6, 5, .8, .6, 1.6, '#33496e', 1, .4, 3); fx.decal('frost', x, z, { size: q.R * 1.2, life: 3 }); }
  // 초승달이 위로 벌어지는 꽃
  const n = big ? 6 : 4, a0 = rand(6.28); for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, s = Math.sin(a), c = Math.cos(a); slash({ x: x + s * .5 * k, y: .7, z: z + c * .5 * k, yaw: a + Math.PI / 2, radius: q.R * .78, arc: 1.75, tilt: Math.PI / 2 - .35, reverse: i % 2 === 0, color: i % 2 ? INDIGO : MOON, color2: WHITE, dur: .32, width: 1.05 * k, intensity: 1.7, sparks: 5 }); later(h, .03 + i * .012, () => { for (let j = 0; j < 4; j++) puff('streak', x + s * q.R * .7, .1, z + c * q.R * .7, s * rand(1, 4), rand(5, 11), c * rand(1, 4), rand(.3, .5), rand(.08, .16), 0, j % 2 ? SILVER : INDIGO, 4.5, -20, 1, 1, 2); }); }
  halo('shard', 12, x, .2, z, .6, 6 * k, .7, .15, .04, '#5d6488', .8, 7, 1, 0, -18); motes(big ? 22 : 12, x, z, q.R * .9);
}
/** 특성 '물수제비': 가까운 적에게 한 번 더 */
function skip(h, S) { const f = (h.stickOn && pickFoe(h, 7, h.stickYaw, .9)) || pickFoe(h, 6.5, null, Math.PI, 0, g => Math.hypot(g.x - h.x, g.z - h.z) > 1.6 ? 2 : 0); if (!f) return false; const p = landing(h, f.x, f.z); G.fx.decal('ring', h.x, h.z, { size: 1.8, color: SILVER, intensity: 2, life: .3 }); snd('leap', h.x, h.z, .7, 1.4); fall(h, S, p.x, p.z, { up: .17, hang: .05, dive: .13, top: 4.2, mul: .6, R: 2.5 }); return true; }

// ── 전설 '달로 돌아가는 길' ── 착지하면 3초 동안 같은 버튼이 뛰어오른 자리로 돌려보낸다. 충전 두 칸 가운데 하나가 돌아갈 몫이고, 그동안 고리는 남은 시간을 보여 준다(찌르기를 이어 누를 때와 같다)
const BACK = 3, WAY = { x: 0, z: 0, size: 1, intensity: 1 };
/** cd: 처음 뛸 때부터 흐르는 진짜 대기시간, show: 지난번에 고리에 넣은 값 */
const way = h => h.way ||= { on: false, x: 0, z: 0, t: 0, cd: 0, show: 0, chk: 0, level: null, mark: null, rim: null };
/** 뛰어오른 자리로 걸어서도 갈 수 있는가. 그사이 닫힌 문 너머면 돌아가지 않는다. fresh: 길 지도를 지금 자리로 새로 잰다(아니면 main이 .22초마다 재어 둔 것을 본다) */
function homeward(h, R, fresh) {
  const L = G.level; if (R.level !== L) return false; if (!L?.pathLen) return true; if (fresh) L.updateFlow?.(h.x, h.z); if (L.blocked(R.x, R.z, h.r - .02)) return false;
  for (const r of [0, .6, 1.1]) for (let i = 0; i < (r ? 8 : 1); i++) { const a = i * .785, x = R.x + Math.sin(a) * r, z = R.z + Math.cos(a) * r; if (L.pathLen(x, z) < 1e6 && (!r || L.los(R.x, R.z, x, z))) return true; } return false;
}
function openWay(h) {
  const R = way(h); if (R.on || !R.level || h.dead || !h.leg('moonreturn')) return; if (!homeward(h, R, true)) { R.level = null; return; } R.on = true; R.t = BACK; R.chk = .25; R.cd = h.cds[3]; h.charges[3] = 1; h.cds[3] = R.show = h.cdMax[3];
  const o = { color: MOON, intensity: 1, fadeIn: .15 }; R.mark = G.fx.decal('rune', R.x, R.z, { size: 1.15, ...o }); R.rim = G.fx.decal('aimCircle', R.x, R.z, { size: 1.5, ...o }); snd('perfect', h.x, h.z, .22, 1.7); halo('streak', 8, R.x, .2, R.z, .9, .4, .5, .08, 0, SILVER, 3.6, 4, 1, 2);
}
function closeWay(h) { const R = way(h); R.level = null; if (!R.on) return; R.on = false; R.mark?.kill(); R.rim?.kill(); R.mark = R.rim = null; h.cds[3] = Math.min(R.cd, h.cdMax[3]); h.charges[3] = h.cds[3] > 0 ? 0 : h.chargeMax[3]; }
function tickWay(h, dt) {
  const R = way(h); if (!R.on) { refill(h, 3); return; } const cut = R.show - dt - h.cds[3]; R.cd = h.cds[3] <= 0 && R.show > dt + .05 ? 0 : Math.max(0, R.cd - dt - (cut > .02 ? cut : 0));   // 간파나 제단이 대기시간을 깎으면 진짜 대기시간에서도 깎는다
  R.t -= dt; if ((R.chk -= dt) <= 0) { R.chk = .25; if (!homeward(h, R)) R.t = 0; } if (R.t <= 0 || !h.leg('moonreturn')) { closeWay(h); return; } const k = R.t / BACK; h.charges[3] = 1; h.cds[3] = R.show = h.cdMax[3] * clamp(k, .001, 1);
  const dim = R.t < .8 ? .45 + .4 * Math.sin(R.t * 22) : 1; WAY.x = R.x; WAY.z = R.z; WAY.size = 1.15; WAY.intensity = dim; R.mark?.set(WAY); WAY.size = .5 + k; WAY.intensity = 1.4 * dim; R.rim?.set(WAY); if (dt > 0 && Math.random() < dt * 16) { const a = rand(6.283); puff(Math.random() < .3 ? 'flare' : 'streak', R.x + Math.sin(a) * .8, .1, R.z + Math.cos(a) * .8, 0, rand(1.4, 3), 0, .7, .1, .01, Math.random() < .5 ? SILVER : MOON, 3.6, 0, .2, 1, 1.6); }
}
/** 떠난 자리와 돌아온 자리를 한 번씩 베는 초승달 고리 */
const RING = { R: 2.8, mul: 2.5 };
function moonRing(h, x, z, back) {
  const R = RING.R, fx = G.fx, a = back ? .5 : 0; smash(x, z, R); snd(back ? 'swing' : 'swing2', x, z, .7, back ? 1.25 : 1); snd('sword', x, z, .4, back ? 1.8 : 1.5); G.input?.vibrate?.(16);
  crescents(x, .95, z, R * .98, 3, { yaw: SIDE + a, arc: 1.75, tilt: back ? -.08 : .08, width: 1.15, dur: .26, k: 2.5, reverse: back, sparks: 3 }); slash({ x, y: 1.15, z, yaw: SIDE + a, radius: R, arc: 5.6, tilt: back ? .1 : -.1, reverse: back, color: SILVER, dur: .22, width: .4, intensity: 2.6, sparks: 4 });
  fx.decal('ring', x, z, { size: R, color: MOON, intensity: 1.2, life: .3 }); fx.decal('crack', x, z, { size: R * .6, color: INDIGO, intensity: 2, life: 1.1 }); fx.shock(x, .9, z, { radius: R + .8, strength: .3, life: .28 }); halo('streak', 10, x, .7, z, 1, 9, .24, .1, 0, SILVER, 4.2, .8, 2, 2.2);
  strike(h, clear(x, z, foesIn(x, z, R)), { mul: RING.mul, element: 'moon', noProc: true, knock: 4, ox: x, oz: z, ...HIT, fxScale: .5, stop: .03, shake: .2, sound: 'hitHeavy', vol: .6 });
}
/** 달빛으로 솟아 사라졌다가 뛰어오른 자리에 내려선다. 벽을 지나는 순간이 없도록 꼭대기에서 자리를 옮긴다 */
function goBack(h) {
  const R = way(h), x0 = h.x, z0 = h.z, x1 = R.x, z1 = R.z, fx = G.fx, UP = .14, HIT_T = .3; closeWay(h); let moved = false; h.inv = Math.max(h.inv, .1); h.rig.afterimage(SILVER, .6); snd('leap', x0, z0, .8, 1.5); snd('swing2', x0, z0, .45, 1.3); moonRing(h, x0, z0, false); cutLine(x0, .3, z0, x0, 10, z0, INDIGO, .36, .3); cutLine(x0, .3, z0, x0, 10, z0, SILVER, .1, .24); if (!G.level || G.level.los(x0, z0, x1, z1)) { cutLine(x0, 1.1, z0, x1, 1.1, z1, INDIGO, .3, .4); cutLine(x0, 1.1, z0, x1, 1.1, z1, SILVER, .08, .34); }
  h.start({ id: 'moonway', clip: 'vault', dur: .44, slot: 3, cancelSkill: .34, cancelDodge: .32, cancelAtk: .35, cancelMove: .37, move: 0, turn: false, alpha: () => h.y > 8 ? 0 : 1,
    up(a) { if (a.t >= HIT_T) { h.y = 0; return; } h.inv = Math.max(h.inv, .09); if (a.t < UP) h.y = 12 * (1 - (1 - a.t / UP) ** 2); else { if (!moved) { moved = true; h.setPos(x1, z1); if (Math.hypot(x0 - x1, z0 - z1) > .3) h.yaw = yawTo(x1, z1, x0, z0); h.vx = h.vz = 0; } const v = (a.t - UP) / (HIT_T - UP); h.y = 12 * (1 - v * v); } },
    ev: [[HIT_T, () => { h.y = 0; if (!moved) { moved = true; h.setPos(x1, z1); } snd('step', x1, z1, .8, 1.1); snd('sword', x1, z1, .35, 1.9); cutLine(x1, .2, z1, x1, 10, z1, INDIGO, .42, .32); cutLine(x1, .2, z1, x1, 10, z1, SILVER, .12, .26); fx.decal('aura', x1, z1, { size: 1.5, color: INDIGO, intensity: .7, life: .8 }); moonRing(h, x1, z1, true); motes(8, x1, z1, 1.3); flashLight(x1, 1.6, z1, INDIGO, 14, 6, .35); }]],
    end() { h.y = 0; } });
}

// ── 개기월식 ── 창을 하늘로 → 검은 달이 뜨고 3초 동안 초승달이 돌며 뻗어 나감(춤추는 동안 무적, 언제든 끊고 싸울 수 있다) → 달이 떨어진다
function eclipse(h) {
  const S = h.C.skills[4], x = h.x, z = h.z; h.inv = Math.max(h.inv, .9); h.zoomTo(1.17, 4.7); snd('castDark', x, z, .8, .7); snd('heart', x, z, .3, 1.5); h.rig.afterimage(INDIGO, .6); halo('streak', 28, x, .6, z, 6.5, -12, .5, .11, .02, MOON, 4.5, .5, 0, 2.6); G.fx.decal('rune', x, z, { size: 3, color: MOON, intensity: 1.2, life: 1, fadeIn: .2 });
  h.start({ id: 'eclipse', clip: 'ult', dur: .88, slot: 4, cancelSkill: 9, cancelDodge: .5, cancelAtk: 9, cancelMove: 9, move: 0, turn: false, up() { h.inv = Math.max(h.inv, .12); },
    ev: [[.44, () => { const a = h.x, b = h.z; rise(h, S); G.shake(.5); snd('nova', a, b, .7, .6); snd('swing2', a, b, .7, .6); cutLine(a, 1.6, b, a, 7, b, SILVER, .2, .4); cutLine(a, 1.6, b, a, 7, b, INDIGO, .5, .45); G.fx.decal('ring', a, b, { size: S.range, color: INDIGO, intensity: 2, life: .7 }); G.fx.shock(a, 2, b, { radius: 8, strength: .8, life: .6 }); crescents(a, 1.1, b, 3.4, 3, { width: 1.3, dur: .34 }); strike(h, clear(a, b, foesIn(a, b, 3.6)), { mul: S.mul * .5, element: 'moon', skill: true, knock: 7, stop: .04, ...HIT, fxScale: .6 }); }], [.86, () => dance(h, S)]] });
}
/** 달 아래의 춤: 천천히 움직인다. 회피나 다른 기술로 끊어도 달은 계속 뜬다 */
function dance(h) { let g = 0; h.weaponTrail(SILVER, 99, .24, 2.2); h.start({ id: 'moondance', clip: 'spin', clipDur: .66, loop: true, dur: 2.65, slot: 4, move: .5, turn: false, cancelDodge: 0, cancelSkill: .1, cancelAtk: 99, cancelMove: 99, up(a, dt) { h.inv = Math.max(h.inv, .1); if ((g -= dt) <= 0) { g = .22; h.rig.afterimage(INDIGO, .3); slash({ x: h.x, y: 1.1, z: h.z, yaw: a.t * 9.5, radius: 2.7, arc: 3.6, tilt: Math.sin(a.t * 4) * .22, color: INDIGO, color2: SILVER, dur: .28, width: .9, intensity: 2.2, sparks: 3 }); } }, end() { h.stopTrail(); } }); }
/** 화면을 차분히 어둡게(빛의 세기만). 월식이 겹쳐도 하나로 셈하고, 다른 곳(보스 단계 등)이 분위기를 바꾸면 그 값을 새 기준으로 삼는다. 지역이 바뀌면 손대지 않는다 */
const AMT = { ambientI: .5, sunI: .62, lampI: .55 }, DIM = { on: new Set(), L: null, base: {}, last: {}, out: {} };
function dimmer() {
  const g = G.gfx, me = { k: 0 }; if (!g?.mood || !g.setMood || !G.level) return { set() { }, off() { } }; if (DIM.L !== G.level || !DIM.on.size) { DIM.on.clear(); DIM.L = G.level; DIM.last = {}; } DIM.on.add(me);
  const put = () => { if (DIM.L !== G.level) return; let k = 0; for (const d of DIM.on) k = Math.max(k, d.k); for (const n in AMT) { if (g.mood[n] !== DIM.last[n]) DIM.base[n] = g.mood[n]; DIM.out[n] = DIM.last[n] = DIM.base[n] * (1 - AMT[n] * k); } g.setMood(DIM.out); };
  return { set(k) { if (DIM.on.has(me)) { me.k = k; put(); } }, off() { if (DIM.on.has(me)) { me.k = 0; put(); DIM.on.delete(me); } } };
}
function rise(h, S) {
  const fx = G.fx, DUR = 3.05, wide = typeof innerWidth !== 'undefined' && innerWidth > innerHeight, H = wide ? 4.9 : 6.5, SC = wide ? 1.5 : 2.1, cnt = new Map(), hitAt = new Map(), dim = dimmer(), moon = fx.prop('blackhole', { color: '#aebcff', scale: .1, trail: false, intensity: .55 }), orb = [0, 1, 2].map(i => fx.prop('wave', { color: i ? INDIGO : MOON, trail: false, scale: 1.45, intensity: .5 })), shade = fx.decal('shadow', h.x, h.z, { size: S.range * 1.15, intensity: .9, fadeIn: .5 }), rim = fx.decal('range', h.x, h.z, { size: S.range, color: MOON, intensity: .8 }), light = fx.light(h.x, 4.5, h.z, { color: INDIGO, intensity: 9, dist: 12 }), lp = G.audio?.loop?.('whirl'); let t = 0, vol = 0, tick = .25, cor = 0, ring = 0, gem = 0, mx = h.x, mz = h.z, spin = rand(6.28), fell = false; lp?.vol(.35);
  h.add({
    up(dt) {
      if (h.dead) return true; t += dt; const k = Math.min(1, t / .4), g = k * k * (3 - 2 * k), out = clamp((DUR - t) / .3, 0, 1), f = damp(5, dt); mx += (h.x - mx) * f; mz += (h.z - mz) * f; dim.set(g); const sc = SC * g * (1 + .03 * Math.sin(t * 7)); moon?.set(mx, H, mz, Math.PI / 4, .66, 0); moon?.scale(Math.max(.05, sc)); light?.set(mx, 4.5, mz); O.x = h.x; O.z = h.z; shade?.set(O); rim?.set(O);
      if (dt <= 0) return false;
      // 코로나: 달 둘레에서 카메라를 향한 면으로 뻗는 빛살. 더운 색은 여기 하나
      cor += dt * 70 * g; while (cor > 1) { cor--; const a = rand(6.283), s = Math.sin(a), c = Math.cos(a), vx = SR * s - .557 * c, vy = .616 * c, vz = -SR * s - .557 * c, r = sc * .56, warm = Math.sin(a * 2 + t * .8) > .8, v = rand(1.2, 3.2); puff('streak', mx + vx * r, H + vy * r, mz + vz * r, vx * v, vy * v, vz * v, rand(.3, .65), rand(.08, .15), .01, warm ? CORONA : Math.random() < .3 ? INDIGO : SILVER, 3.6, 0, .8, 1, 3.2); }
      if ((ring -= dt) <= 0) { ring = .5; puff('ring', mx, H, mz, 0, 0, 0, .8, sc * 1.1, sc * 3, INDIGO, 1); }
      if ((gem -= dt) <= 0 && g > .6) { gem = .07; const a = 1 + t * .55, s = Math.sin(a), c = Math.cos(a), r = sc * .53, x = mx + (SR * s - .557 * c) * r, y = H + .616 * c * r, z = mz + (-SR * s - .557 * c) * r; puff('flare', x, y, z, 0, 0, 0, .13, sc * .95, sc * .9, CORONA, 4.2, 0, 0); puff('glow', x, y, z, 0, 0, 0, .13, sc * .4, sc * .36, CORONA, 1.3, 0, 0); }   // 다이아몬드 고리: 단 하나의 더운 빛
      if (Math.random() < dt * 34) { const a = rand(6.283), r = rand(1.5, S.range); puff(Math.random() < .3 ? 'feather' : 'glow', h.x + Math.sin(a) * r, rand(.1, .6), h.z + Math.cos(a) * r, 0, rand(.8, 2.6), 0, rand(.7, 1.3), .12, .02, Math.random() < .5 ? MOON : SILVER, 3, 0, .2); }
      // 도는 초승달 셋: 가까운 적을 벤다
      const R = 1.2 + 1.9 * g; for (let i = 0; i < 3; i++) { const a = spin + t * 5.2 + i * 2.094, x = h.x + Math.sin(a) * R, z = h.z + Math.cos(a) * R; orb[i]?.set(x, 1 + Math.sin(t * 5 + i * 2) * .25, z, a + 1.35, 0, .18); orb[i]?.alpha(g * out); if (Math.random() < dt * 30) puff('streak', x, 1, z, Math.cos(a) * 5, rand(0, 1), -Math.sin(a) * 5, .3, .1, 0, i ? INDIGO : SILVER, 4, 0, 1, 1, 2.6); }
      if ((tick -= dt) <= 0 && out > 0) { tick = .1; smash(h.x, h.z, 3.2); const L = clear(h.x, h.z, foesIn(h.x, h.z, 4.1)).filter(f => t - (hitAt.get(f) ?? -9) >= .5); for (const f of L) hitAt.set(f, t); if (L.length) strike(h, L, { mul: S.mul * .4, element: 'moon', skill: true, knock: 1.6, ...HIT, fxScale: .4, stop: .012, shake: .1, sound: 'hit2', vol: .55 }); }
      if (vol < 6 && t > .12 + vol * .47) volley(h, S, cnt, vol++);
      if (t >= DUR && !fell) { fell = true; plunge(h, S, mx, H, mz, sc, dim); return true; } return false;
    },
    end() { moon?.kill(); for (const p of orb) p?.kill(); shade?.kill(); rim?.kill(); light?.kill(); lp?.stop(); if (!fell) dim.off(); },
  });
}
/** 사방으로 뻗는 거대한 초승달 5개. 하나는 언제나 가까운 적을 향한다. 한 적은 모두 합쳐 4번까지 */
function volley(h, S, cnt, i) {
  const f = pickFoe(h, S.range), a0 = f ? yawTo(h.x, h.z, f.x, f.z) : i * 1.1, x = h.x, z = h.z; snd(i % 2 ? 'swing' : 'swing2', x, z, .8, .72 + i * .05); snd('sword', x, z, .4, .9 + i * .08); G.shake(.2); G.fx.decal('ring', x, z, { size: 3.4 + i * .3, color: INDIGO, intensity: 1.5, life: .34 }); smash(x, z, 1.6);
  for (let j = 0; j < 5; j++) { const yaw = a0 + j * 1.2566, s = Math.sin(yaw), c = Math.cos(yaw); shoot(h, { x: x + s * .7, z: z + c * .7, y: .95, yaw, speed: 12.5, range: S.range - 1.2, r: 1.25, pierce: true, prop: 'wave', propOpt: { color: (i + j) % 2 ? MOON : INDIGO, intensity: .55 }, scale: 1.75, onHit: g => { const n = cnt.get(g) || 0; if (n >= 4) return false; cnt.set(g, n + 1); strike(h, [g], { mul: S.mul, element: 'moon', skill: true, knock: 2.4, dirX: s, dirZ: c, ...HIT, fxScale: .6, stop: .014, shake: .16, sound: i % 2 ? 'hit2' : undefined, vol: .6 }); return false; }, onEnd: (px, y, pz) => { halo('streak', 7, px, y, pz, .4, 5, .24, .1, 0, MOON, 4, .5, 3, 1.8); } }); }
}
/** 달이 떨어진다 */
function plunge(h, S, x0, y0, z0, sc, dim) {
  const fx = G.fx; let x = h.x, z = h.z; if (bestSpot(h, S.range * .8, 4.5, O)) { x = O.x; z = O.z; } else { const p = landing(h, h.x + Math.sin(h.yaw) * 2, h.z + Math.cos(h.yaw) * 2); x = p.x; z = p.z; } const T = .46; let done = false; snd('meteorFall', x, z, .9, .75); snd('heart', x, z, .35, .9);
  const mark = fx.decal('rune', x, z, { size: 5, color: INDIGO, intensity: 1 }), mo = fx.prop('blackhole', { color: '#aebcff', scale: sc, intensity: .6, trail: false }); halo('streak', 26, x, .3, z, 6.5, -14, .46, .12, .02, SILVER, 4.5, 1, 0, 2.6); let px = x0, py = y0, pz = z0;
  h.add({ t: 0, up(dt) {
    if (h.dead) return true; this.t += dt; const k = Math.min(1, this.t / T), e = k < .3 ? -.09 * Math.sin(k / .3 * Math.PI) : ((k - .3) / .7) ** 2.2, nx = x0 + (x - x0) * Math.max(0, e), ny = y0 + (.9 - y0) * e, nz = z0 + (z - z0) * Math.max(0, e); dim.set(1); mo?.set(nx, ny, nz, Math.PI / 4, .66, 0); mo?.scale(sc * (1 + .45 * k));
    if (k > .3 && dt > 0) { cutLine(px, py, pz, nx, ny, nz, INDIGO, 1.1, .24); cutLine(px, py, pz, nx, ny, nz, MOON, .28, .2); for (let i = 0; i < 4; i++) puff('streak', nx + rand(-1.3, 1.3), ny + rand(0, 1.6), nz + rand(-1.3, 1.3), (x0 - x) * .6, rand(5, 11), (z0 - z) * .6, .34, .14, 0, i ? SILVER : CORONA, 4, 0, 0, 1, 3); } px = nx; py = ny; pz = nz;
    if (k < 1) return false; done = true; impact(h, S, x, z, dim); return true;
  }, end() { mo?.kill(); mark?.kill(); if (!done) dim.off(); } });
}
function impact(h, S, x, z, dim) {
  const fx = G.fx, R = S.range * .78; smash(x, z, R); G.shake(1.35); G.hitstop(.11); G.slowmo(.35, .36); G.input?.vibrate?.(90); snd('boom', x, z, 1, .7); snd('slam', x, z, .9, .7); snd('supernova', x, z, .6, 1.1); snd('heart', x, z, .5, 1.35);
  strike(h, clear(x, z, foesIn(x, z, R)), { mul: S.mul * 3.2, element: 'moon', skill: true, knock: 13, ox: x, oz: z, ...HIT, fxScale: .7, sound: 'hitHeavy', each: f => addStatus(f, 'stun', .9) });
  let t = 0; h.add({ up(dt) { t += dt; dim.set(Math.max(0, 1 - t / .7)); return t > .7 || h.dead; }, end() { dim.off(); } });   // 달빛이 돌아온다
  fx.burst('dust', x, .1, z, { scale: 3 }); fx.shock(x, 1, z, { radius: 12, strength: .7, life: .7 }); flashLight(x, 3, z, INDIGO, 38, 15, .8); fx.beam(x, z, { color: INDIGO, height: 13, width: 2.6, life: .9, intensity: .7 });
  fx.decal('crack', x, z, { size: 6, color: INDIGO, intensity: 4, life: 4.2 }); fx.decal('aura', x, z, { size: 5.4, color: INDIGO, intensity: .7, life: 3 }); fx.decal('ring', x, z, { size: R * .75, color: SILVER, intensity: .6, life: .4 }); fx.decal('ring', x, z, { size: R * 1.05, color: INDIGO, intensity: 1.3, life: .62, delay: .05 }); fx.decal('ring', x, z, { size: R * 1.3, color: MOON, intensity: .8, life: .8, delay: .1 });
  for (let i = 0; i < 3; i++) later(h, i * .07, () => crescents(x, .8 + i * .15, z, 2.6 + i * 1.9, 5, { yaw: i * .5, arc: 1.05, tilt: 0, width: 1.7, dur: .34 + i * .05, k: 2.6, reverse: i === 1, sparks: 5 }));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .2; shoot(h, { x: x + Math.sin(a) * 1.4, z: z + Math.cos(a) * 1.4, y: .9, yaw: a, speed: 17, range: 6.5, r: .1, pierce: true, prop: 'wave', propOpt: { color: i % 2 ? MOON : INDIGO, intensity: .5 }, scale: 1.6, onHit: () => false }); }
  halo('streak', 32, x, .5, z, .6, 15, .6, .15, 0, SILVER, 5, 7, 1.5, 2.2, -14); halo('streak', 12, x, .8, z, .6, 11, .7, .13, 0, CORONA, 4, 9, 1.2, 2, -14); halo('shard', 16, x, .3, z, .8, 8, .9, .22, .04, '#6a7298', 1, 9, 1, 0, -18); motes(40, x, z, 6);
}

// ── 회피: 달 위를 미끄러지는 회전 스텝 ──
const dodge = {
  clip: 'dodge', cancel: .24, ease: 1.7, sound: 'dodge', hop: .3,
  begin(h, s, c) { h.rig.afterimage(SILVER, .34); snd('swing2', h.x, h.z, .3, 1.7); G.fx.decal('ring', h.x, h.z, { size: 1.3, color: MOON, intensity: 1.4, life: .26 }); slash({ x: h.x, y: .5, z: h.z, yaw: Math.atan2(-s, -c), radius: 1.5, arc: 3, color: INDIGO, color2: SILVER, dur: .22, width: .6, intensity: 2, sparks: 3 }); },
  up(h, a, dt, s, c) { if (a.t > .32) return; if ((a.g = (a.g || 0) - dt) <= 0) { a.g = .055; a.odd = !a.odd; h.rig.afterimage(a.odd ? INDIGO : MOON, .22); } puff('streak', h.x + rand(-.3, .3), rand(.2, 1.4), h.z + rand(-.3, .3), -s * 3, .2, -c * 3, .24, .08, 0, a.odd ? SILVER : INDIGO, 3.6, 0, 1, 1, 2.2); },
  end(h) { snd('step', h.x, h.z, .5, 1.3); },
};

export const lancer = {
  color: SILVER, trail: MOON, atk, skills: [null, thrust, parry, vault, eclipse], dodge, reach: 3.4, seek: 6, step: .3,
  charges: h => [1, h.leg('fourthstep') ? 4 : 3, 1, h.leg('moonreturn') ? 2 : 1, 1], costOf: (h, i) => i === 3 && h.way?.on ? 0 : h.C.skills[i].cost, /** 끌어서 겨눌 때 보여 줄 거리. 0이면 겨누지 않는다 */ aimFar: (h, i) => i === 1 && h.thr?.on && h.thr.max > 3 && h.thr.left === 1 ? 15.4 : i === 3 && h.way?.on ? 0 : undefined, cdOf: (h, i) => h.C.skills[i].cd,
  aim: { 1: { kind: 'line', w: 1.7, spot: .9 }, 3: { kind: 'circle' } },
  can: (h, i) => i === 3 && h.way?.on && !homeward(h, h.way, true) ? tr('지금은 돌아갈 수 없어요') : null,
  hurt() { },
  tick(h, dt) {
    if (h.parry > 0) h.parry = Math.max(0, h.parry - dt); tickWay(h, dt); const c = chain(h);
    if (c.on) {
      if ((c.t -= dt) <= 0) { endChain(h); return; } h.charges[1] = c.left; h.cds[1] = h.cdMax[1] * clamp(c.t / WINDOW, .001, 1);
      if (dt > 0 && h.act?.id !== 'vault') { h.rig.tip(TIPV); if (Number.isFinite(TIPV.x)) { const st = c.max - c.left; puff('glow', TIPV.x, TIPV.y, TIPV.z, 0, .3, 0, .22, .16 + st * .1, .02, MOON, 2.6, 0, 0); if (Math.random() < dt * 14 * st) puff('flare', TIPV.x, TIPV.y, TIPV.z, 0, 0, 0, .16, .3 + st * .2, .05, SILVER, 3.6); } }   // 이어 찌를 수 있으면 창끝이 빛난다
    } else refill(h, 1);
  },
  reset(h) { h.parry = h.braced = 0; closeWay(h); const c = chain(h); if (c.on) { c.on = c.renew = false; h.charges[1] = 0; h.cds[1] = h.cdMax[1]; } h.tipAt = -9; },
};
