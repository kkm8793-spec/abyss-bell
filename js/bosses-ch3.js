// 3장의 보스 셋: 문지기(warden, 문으로 드나든다), 기억 속의 모르반(echo, 못 박는 박자), 나(self, 내가 방금 쓴 기술을 따라 쓴다)
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, rand, wrap, yawTo } from './core.js';
import { CLASSES, SOULS } from './data.js';
import { K, addHaz, ahead, aim, blast, contact, go, inside, killTele, lob, lunge, mark, orbit, reach, run, shoot, snd, strike, swing, tele, till, turn, wave } from './foes-kit.js';
import { adds, bossHurt, bossTick, facing, gap, gone, pop, quake, shine, tired } from './foes-boss.js';
import { SELF_CLIPS } from './model-ch3.js';

const TAU = Math.PI * 2;
const spot = (f, x, z, r = f.r) => { const c = G.level.clamp(x, z, f.x, f.z, r); return Number.isFinite(c?.x) ? c : { x: f.x, z: f.z }; };
/** t초 뒤에 한 번(시전자가 무너지면 함께 거둬진다) */
const later = (f, t, fn) => addHaz({ foe: f, type: 'later', update(dt) { if ((t -= dt) > 0) return true; fn(); return false; }, kill() {} });
/** 소품을 dur 동안 움직인다: fn(p, k 0..1, t) */
function move(f, kind, opt, dur, fn, end) { const p = G.fx.prop(kind, opt); if (!p) return null; let t = 0; fn(p, 0, 0); return addHaz({ foe: f, type: 'prop', update(dt) { t += dt; fn(p, Math.min(1, t / dur), t); if (t < dur) return true; end?.(); return false; }, kill() { p.kill(); } }); }
const S = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .4, size: .2, size1: 0, color: '#fff', intensity: 3, sprite: 'glow', grav: 0, drag: 0, add: 1, stretch: 0, delay: 0 };
function puff(sprite, x, y, z, vx, vy, vz, life, size, color, intensity = 3, grav = 0) { S.sprite = sprite; S.x = x; S.y = y; S.z = z; S.vx = vx; S.vy = vy; S.vz = vz; S.life = life; S.size = size; S.size1 = sprite === 'smoke' ? size * 2.4 : 0; S.color = color; S.intensity = intensity; S.grav = grav; S.stretch = sprite === 'streak' ? 2 : 0; S.add = sprite === 'smoke' ? 0 : 1; G.fx.spawn(S); }
const line = (x0, y0, z0, x1, y1, z1, color, width = .14, life = .2, jag = 0, branches = 0) => G.fx.lightning({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, { color, width, life, jag, branches });
/** 선 예고를 몸과 함께 돌리며 벽까지 길이를 맞춘다. 방향은 lock초에 굳는다 */
function* aimLine(f, t, w, lock, max, rate = 5) {
  while (f.actT < w - 1e-5) {
    if (f.actT < lock) { const b = f.yaw; turn(f, facing(f), rate, f.dt); if (b !== f.yaw) { t.yaw = f.yaw; const l = reach(f.x, f.z, f.yaw, max, .3); if (Math.abs(l - t.h) > .3) { t.h = l; t.d?.set?.({ h: l }); } t.dirty = true; } } else f.armor = true;
    yield 0;
  }
}
function* roar(f, t, color, big = true) { f.unstop = true; f.rig.play('roar', { dur: t }); yield t * .4; if (big) { G.audio?.play('bossRoar'); G.shake(.9); G.fx.shock(f.x, 1.5, f.z, { radius: 9, strength: .9, life: .8 }); G.fx.decal('ring', f.x, f.z, { size: 10, color, life: .9 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.3 }); G.fx.light(f.x, 2.2, f.z, { color, intensity: 34, dist: 14, life: .8 }); } yield t * .5; }
const free = f => { f.invuln = f.unstop = false; };

// ═════════════════════ 나 ═════════════════════
// 푸는 재미: 내가 쓴 기술이 2초 뒤 그대로 돌아온다. 피하기 쉬운 기술을 먼저 보여 주고 비켜서면, 헛친 쪽이 크게 비틀거린다.
const HIT = {
  knight: { atk1: .38, atk2: .38, atk3: .5, leap: .72, ult: .45 }, mage: { atk1: .35, atk2: .35, atk3: .42, castUp: .45, castFwd: .38, nova: .4 }, rogue: { atk1: .35, atk2: .35, atk3: .35, atk4: .45, throw: .4, stab: .3, toss: .42 },
  gunner: { atk1: .3, atk2: .3, pierce: .45, plant: .45, blast: .3, ult: .5 }, witch: { atk1: .35, atk2: .35, atk3: .42, raise: .5, spear: .4, grasp: .4, ult: .5 }, lancer: { atk1: .38, atk2: .38, atk3: .38, atk4: .45, thrust1: .35, thrust2: .35, thrust3: .4, counter: .25, vault: .7, ult: .5 },
};
/** 직업별 색(내 것과 같은 색에 붉은 심), 바라는 거리, 회피 거리, 뜬 동작 */
const LOOK = {
  knight: { c: '#ff2418', d: '#c4101a', near: 3, roll: 3.8 }, mage: { c: '#5aa8ff', d: '#3f5dff', near: 7, roll: 5, blink: true }, rogue: { c: '#1fe8bb', d: '#5a3cff', near: 2.9, roll: 4.6 },
  gunner: { c: '#ffb43a', d: '#ff8a1e', near: 7.5, roll: 4.4 }, witch: { c: '#a94dff', d: '#6420d8', near: 7, roll: 4.8, blink: true }, lancer: { c: '#9fb2ff', d: '#3850cc', near: 3.8, roll: 4.6 },
};
const CORE = '#ff4a3a', SHADE = '#150c24';
/** w초 뒤에 맞도록 클립을 튼다. 남는 여운(초)을 돌려준다 */
const act = (f, clip, w) => { const k = HIT[f.cls]?.[clip] ?? .4; f.rig.play(clip, { dur: w / k }); return w / k - w; };
const cut = (f, r, half, o = {}) => G.fx.slash({ x: o.x ?? f.x, y: o.y ?? 1.15, z: o.z ?? f.z, yaw: o.yaw ?? f.yaw, radius: r, arc: half * 2, tilt: o.tilt || 0, color: o.color || f.L.c, color2: CORE, dur: o.dur || .26, width: o.width || 1.1, reverse: !!o.rev, intensity: o.k || 2.8 });
const ghost = (f, life = .3, c) => f.rig.afterimage(c || f.L.c, life);
const boom = (f, x, z, r, { c = f.L.c, s = 'slam', shake = .4, crack = true } = {}) => { G.fx.burst('slam', x, .1, z, { scale: r / 2.4 }); G.fx.burst('explosion', x, .6, z, { color: c, scale: r / 3 }); G.fx.decal('ring', x, z, { size: r * 1.2, color: c, life: .4 }); if (crack) G.fx.decal('crack', x, z, { size: r * .9, color: c, life: 2.5, yaw: rand(TAU) }); G.fx.light(x, 1.6, z, { color: c, intensity: 24, dist: r * 3, life: .35 }); snd(s, { x, z }, .9); G.shake(shake); };
const hand = (f, o = 1) => { const p = ahead(f, .7 * o); return { x: p.x, y: 1.35, z: p.z }; };
/** 몸으로 꿰뚫는 돌진 한 번 */
function* rush(f, { w, len, wid, clip, k = 1, sp = 24, knock = 5, loop = false, lock = .62, over = 1.5 }) {
  mark(f); const max = clamp(f.d + over, 3.4, len), t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, max), w: wid, t: w }), dur = max / sp; if (loop) f.rig.play(clip, { dur: w + dur + .12 }); else act(f, clip, w + dur * .4);
  yield* aimLine(f, t, w, w * lock, max, 8); t.follow = false; const x0 = f.x, z0 = f.z; G.fx.burst('dust', x0, .1, z0, { scale: .9 }); snd('dash', f, .9); snd('swing', f, .6, .8); let q = 0;
  yield* lunge(f, t.yaw, Math.max(.3, t.h - .4), w + dur, () => { if ((q -= f.dt) <= 0) { q = .04; ghost(f, .28); } if (inside(t)) contact(f, k, { knock }, wid / 2); });
  if (!f.hitOnce && inside(t) && f.d < 1.6) contact(f, k, { knock }, 1.1); line(x0, 1.05, z0, f.x + Math.sin(t.yaw) * 1.4, 1.05, f.z + Math.cos(t.yaw) * 1.4, f.L.c, .2, .28); line(x0, 1.08, z0, f.x, 1.08, f.z, CORE, .06, .2);
}
/** 자리를 옮기고 부채꼴로 벤다. steps: [시간, 클립, 반지름, 반각, 기울기, 세기] */
function* combo(f, steps) {
  let post = 0; for (let i = 0; i < steps.length; i++) {
    const [w, clip, r, arc, tilt, k, ring] = steps[i]; mark(f); const t = ring ? tele(f, 'ring', { w: ring, r, t: w }) : tele(f, 'cone', { r, arc, t: w }); post = act(f, clip, w);
    yield* aim(f, [t], w - .13, w * .6, 7); t.follow = false; yield* lunge(f, f.yaw, clamp(f.d - 1.5, .1, 1), w); strike(t, k, { knock: 4 + i }); if (ring) { cut(f, r, 3, { width: 1.3 }); G.fx.decal('ring', f.x, f.z, { size: r, color: f.L.c, life: .3 }); } else cut(f, r, arc, { tilt, rev: i % 2 === 1 }); snd(i % 2 ? 'swing2' : 'swing', f, .9, r > 3.3 ? .9 : 1.1); G.shake(.12); yield .06;
  } return post;
}
/** 겨눈 뒤 투사체 여러 발 */
function* volley(f, { w, clip, n, every = 0, spread = 0, kind, scale = 1, speed = 13, k = .6, r = .24, homing = 0, homeT = .8, color, sound, len = 12, life = 1.5, y = 1.2, pop: pp, el, reaim = false, wide = .5 }) {
  mark(f); const T0 = [], even = !every && n > 1; for (let i = 0; i < (even ? n : 1); i++) T0.push(tele(f, 'line', { yaw: f.yaw + (even ? (i / (n - 1) - .5) * spread : 0), h: len, w: wide, t: w, proj: true })); const post = act(f, clip, w); yield* aim(f, T0, w, w * .8, 7);
  for (let i = 0; i < n; i++) {
    if (reaim && i) turn(f, facing(f), 9, .1); const a = f.yaw + (even ? (i / (n - 1) - .5) * spread : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * spread), h = hand(f), c = Array.isArray(color) ? color[i % color.length] : color || f.L.c, kd = Array.isArray(kind) ? kind[i % kind.length] : kind;
    shoot(f, kd, { x: h.x, y, z: h.z, yaw: a, speed, k, r, homing, homeT, life, scale, color: c, hit: { element: el, knock: 1.5 }, trail: (x, yy, z) => puff('glow', x, yy, z, 0, 0, 0, .26, .3 * scale, CORE, 2.4), pop: (x, yy, z, hit) => { G.fx.burst(pp || 'spark', x, yy, z, { color: c, scale: .6 }); if (!hit) snd('orbHit', { x, z }, .3); } });
    if (!even || !i) { snd(sound, f, .7, rand(.94, 1.06)); G.fx.burst('arcane', h.x, h.y, h.z, { color: c, scale: .4 }); } if (every && i < n - 1) yield every;
  } return post;
}
/** 뛰어올라 영웅 자리에 내리꽂힌다 */
function* leap(f, { w, r, clip, high, k, s = 'slam', stay = 0 }) {
  mark(f); act(f, clip, w); snd('leap', f, .9); G.fx.burst('dust', f.x, .1, f.z, { scale: 1 }); let t; if (stay) { yield* till(f, .22); while (f.actT < stay) { f.y = high * Math.sin(Math.min(1, (f.actT - .22) / (stay - .22)) * Math.PI / 2); if (!t) t = tele(f, 'circle', { x: f.tx, z: f.tz, r, t: w - f.actT, free: true }); t.x += (f.tx - t.x) * Math.min(1, f.dt * 7); t.z += (f.tz - t.z) * Math.min(1, f.dt * 7); t.dirty = true; f.ghost = true; yield 0; } } else { const p = spot(f, f.tx, f.tz); t = tele(f, 'circle', { x: p.x, z: p.z, r, t: w, free: true }); yield* till(f, w * .22); }
  const p = spot(f, t.x, t.z), y0 = f.y, a = f.actT, d = Math.hypot(p.x - f.x, p.z - f.z); if (d > .2) f.yaw = yawTo(f.x, f.z, p.x, p.z); let q = 0;
  yield* lunge(f, f.yaw, d, w, () => { const u = clamp((f.actT - a) / (w - a), 0, 1); f.y = stay ? y0 * (1 - u * u) : Math.sin(u ** 1.15 * Math.PI) * high; if ((q -= f.dt) < 0) { q = .05; ghost(f, .24); } }); f.y = 0; yield* till(f, w); f.ghost = false; strike(t, k, { knock: 8 }); boom(f, t.x, t.z, r, { s, shake: .7 });
}
/** 궁극기의 시작: 악마가 등 뒤에서 솟는다 */
function* omen(f, clip, w = 1) { mark(f); G.demon?.rise('ult', { host: f }); f.demonT = 2; snd('bossRoar', f, .5, 1.4); const post = clip === 'channel' || clip === 'roar' ? (f.rig.play(clip, { dur: 1.2, loop: clip === 'channel' }), 0) : act(f, clip, w); G.fx.decal('rune', f.x, f.z, { size: 3, color: f.L.c, life: w + .4 }); for (let q = 0; f.actT < w;) { if ((q -= f.dt) <= 0) { q = .04; const a = rand(TAU); puff('streak', f.x + Math.sin(a) * 3, rand(.3, 2), f.z + Math.cos(a) * 3, -Math.sin(a) * 9, .4, -Math.cos(a) * 9, .3, .12, chance(.5) ? f.L.c : CORE, 5); } turn(f, facing(f), 4, f.dt); yield 0; } G.shake(.6); G.fx.shock(f.x, 1, f.z, { radius: 5, strength: .7, life: .4 }); return post; }

const KIT = {
  knight: {
    *atk(f) { const p = yield* combo(f, [[.62, 'atk1', 3.1, 1.15, -.2, .8], [.44, 'atk2', 3.1, 1.15, .22, .8]]); mark(f); void p; const w = .62, a = ahead(f, 1.7), t = tele(f, 'circle', { x: a.x, z: a.z, r: 2.1, t: w }), post = act(f, 'atk3', w); yield* aim(f, [t], w, w * .55, 6); strike(t, 1.15, { knock: 8 }); cut(f, 2.9, 1.3, { tilt: 1.45, width: 1.3 }); boom(f, t.x, t.z, 2.1, { shake: .4 }); yield post * .7; },
    *s1(f) { const n = f.phase > 1 ? 2 : 1; for (let i = 0; i < n; i++) { yield* rush(f, { w: i ? .55 : .75, len: 8.5, wid: 2, clip: 'dash', loop: true, k: 1.05 }); cut(f, 3, 1.7); snd('sword', f, .8); yield i < n - 1 ? .12 : .4; } },
    *s2(f) { // 피의 회오리: 뒤로 걸으면 못 따라온다. 끝나면 어지럽다
const n = f.phase > 1 ? 6 : 4, E = .42, W = .84, Q = [tele(f, 'circle', { r: 2.8, t: W, intensity: 1.3 })]; mark(f); f.rig.play('spin', { dur: .62, loop: true }); snd('swing', f, 1, .7); let q = 0;
      for (let i = 0; i < n; i++) { while (f.actT < W + i * E) { if (Q.length < n && f.actT > W + (Q.length - 1) * E - E) Q.push(tele(f, 'circle', { r: 2.8, t: W + Q.length * E - f.actT, intensity: .7 })); if (i) { go(f, f.tx, f.tz, 3.6); if ((q -= f.dt) < 0) { q = .19; cut(f, 2.9, 2.3, { yaw: G.time * 14, y: rand(.8, 1.4), k: 2.4 }); snd('swing2', f, .4, .9); } } yield 0; } if (!i) f.rig.play('spin', { dur: .36, loop: true }); strike(Q[i], i ? .55 : .8, { knock: 3 }); }
      f.rig.stop(); cut(f, 3.1, 2.8); yield .3; if (!f.copying) yield* tired(f, 1.3, tr('어지러움'));
    },
    *s3(f) { yield* leap(f, { w: 1, r: 3.3, clip: 'leap', high: 2.8, k: 1.25 }); if (f.phase > 1) for (let i = 1; i < 3; i++) { const t = tele(f, 'ring', { w: 1.6 + i * 1.7, r: 3.6 + i * 1.7, t: .55 }); yield .55; strike(t, .6); boom(f, f.x, f.z, 3 + i, { shake: .25, crack: false }); } yield .55; },
    *ult(f) { yield* omen(f, 'ult', .95); const n = 9 + f.phase * 2; for (let i = 0; i < n; i++) { const a = rand(TAU), d = i % 3 ? rand(1.6, 4.6) : 0, p = spot(f, f.tx + Math.sin(a) * d, f.tz + Math.cos(a) * d, .3); sword(f, p.x, p.z, 1.3, 1.7, .95, .8); yield .2; } sword(f, f.tx, f.tz, 2.8, 4.7, 1.5, 1.5); yield 2; },
  },
  mage: {
    *atk(f) { yield* volley(f, { w: .55, clip: 'atk1', n: 2, every: .3, kind: ['firebolt', 'icebolt'], color: ['#ff8a2a', '#8fe2ff'], speed: 13.5, homing: .9, sound: 'boltFire', reaim: true }); yield .1; const p = yield* volley(f, { w: .5, clip: 'atk3', n: f.phase > 1 ? 5 : 3, spread: f.phase > 1 ? 1.2 : .7, kind: ['firebolt', 'orb', 'icebolt'], color: ['#ff8a2a', '#b48cff', '#8fe2ff'], speed: 13, scale: .9, sound: 'boltLight', k: .7 }); yield p * .6; },
    *s1(f) { const n = f.phase, w = .6; mark(f); const post = act(f, 'castUp', w); yield* aim(f, [], w, w, 6); snd('boltFire', f, .8, .7); for (let i = 0; i < n; i++) { meteor(f, f.tx, f.tz, i ? 2.6 : 3.1, 1.15); if (i < n - 1) yield .42; } yield 1.15 + post * .3; },
    *s2(f) { const n = f.phase > 1 ? 3 : 1; for (let i = 0; i < n; i++) { mark(f); const w = i ? .5 : .75, t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, 12), w: 1.5, t: w }); act(f, 'castFwd', w); yield* aimLine(f, t, w, w * .6, 12, 7); strike(t, .95, { element: 'light', knock: 2 }); const h = hand(f), e = ahead(f, t.h); for (let j = 0; j < 3; j++) line(h.x, 1.4, h.z, e.x, .8, e.z, j ? '#e9dcff' : '#b48cff', j ? .1 : .3, .28, .5, 2); G.fx.burst('lightHit', e.x, .8, e.z, { color: '#b48cff' }); snd('zap', f, .9); G.shake(.25); yield .1; } yield .4; },
    *s3(f) { const w = .95, R = 4.6; mark(f); f.unhurt = 0; const t = tele(f, 'circle', { r: R, t: w }); act(f, 'nova', w); snd('freeze', f, .6, 1.3); yield* till(f, w, dt => { f.unhurt += dt; if (chance(.5)) { const a = rand(TAU); puff('glow', f.x + Math.sin(a) * R, .3, f.z + Math.cos(a) * R, -Math.sin(a) * 7, .4, -Math.cos(a) * 7, .5, .26, '#8fe2ff', 4); } }); strike(t, .95, { element: 'ice', slow: 2.2 }); snd('nova', f); G.shake(.5); G.fx.burst('iceBurst', f.x, .3, f.z, { color: '#3f9dff', scale: .7 }); G.fx.decal('frost', f.x, f.z, { size: R, color: '#8fe2ff', life: 3.5 }); const a0 = rand(TAU), x = f.x, z = f.z; for (let i = 0; i < 12; i++) { const a = a0 + i / 12 * TAU, r = i % 2 ? 3.6 : 2, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (!G.level.blocked(X, Z, .1)) move(f, 'icespike', { color: '#8fe2ff', scale: 1 }, 1, (p, k) => { p.set(X, -1.2 * (1 - Math.min(1, k * 9)) - (k > .85 ? (k - .85) * 6 : 0), Z, a, .35); }); }
      if (f.phase > 1) { yield .35; const n = 10; for (let i = 0; i < n; i++) { const a = a0 + (i + .5) / n * TAU; shoot(f, 'icebolt', { x: f.x + Math.sin(a), z: f.z + Math.cos(a), yaw: a, speed: 9, k: .55, life: 1.3, color: '#8fe2ff', hit: { element: 'ice', slow: 1 }, pop: (X, Y, Z) => G.fx.burst('iceShatter', X, Y, Z, { scale: .4 }) }); } snd('shatter', f, .7); } yield .6; },
    *ult(f) { // 별의 종말: 빨려 들어가지 않게 바깥으로 걷는다
      yield* omen(f, 'channel', .9); const c = spot(f, f.tx, f.tz, .3), x = c.x, z = c.z, D = 2.3, R = 5.4, t = tele(f, 'circle', { x, z, r: R, t: D, free: true }); snd('blackhole', { x, z }); mark(f); move(f, 'blackhole', { color: '#5aa8ff', scale: 1 }, D, (p, k) => { p.set(x, 2.1, z, k * 7); p.scale(.2 + Math.min(1, k * 3) * 1.9); });
      while (f.actT < D) { const h = G.hero, dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d > .3 && d < 9 && !(h.inv > 0) && !h.dead) { const v = 1.9 * f.dt; G.level.move(h, dx / d * v, dz / d * v, h.r || .4); } const a = rand(TAU), r = rand(3, 6); puff('streak', x + Math.sin(a) * r, rand(.2, 3), z + Math.cos(a) * r, -Math.sin(a) * r * 2.2, 0, -Math.cos(a) * r * 2.2, .42, .12, chance(.4) ? CORE : '#5aa8ff', 5); f.y = Math.sin(Math.min(1, f.actT * 2) * 1.57) * .5; yield 0; }
      f.y = 0; f.rig.stop(); strike(t, 1.6, { element: 'light', knock: 9, far: true }); G.fx.burst('supernova', x, 1.4, z, { color: '#5aa8ff', scale: .8 }); boom(f, x, z, R, { s: 'supernova', shake: 1.2 }); yield 1;
    },
  },
  rogue: {
    *atk(f) { const p = yield* combo(f, [[.5, 'atk1', 2.5, 1, .5, .5], [.3, 'atk2', 2.5, 1, -.5, .5], [.3, 'atk3', 2.5, 1, .1, .5], [.48, 'atk4', 3, 1.15, .85, .95]]); cut(f, 2.8, 1, { tilt: -.85, rev: true, color: f.L.d }); yield p * .7; },
    *s1(f) { // 칼날 부채: 나간 칼은 끝에서 멈췄다 되돌아온다
      const w = .62, n = f.phase > 1 ? 9 : 7, arc = 1.25; mark(f); const T0 = []; for (let i = 0; i < n; i++) T0.push(tele(f, 'line', { yaw: f.yaw + (i / (n - 1) - .5) * arc, h: 8, w: .42, t: w, proj: true })); act(f, 'throw', w); yield* aim(f, T0, w, w * .75, 7); snd('knife', f, 1); snd('swing', f, .6, 1.4); const h = hand(f), E = [];
      for (let i = 0; i < n; i++) { const a = f.yaw + (i / (n - 1) - .5) * arc, l = reach(h.x, h.z, a, 7.6, .15); knife(f, h.x, h.z, a, l); E.push([h.x + Math.sin(a) * l, h.z + Math.cos(a) * l]); }
      yield .78; for (const e of E) tele(f, 'line', { x: e[0], z: e[1], yaw: yawTo(e[0], e[1], f.x, f.z), h: Math.hypot(e[0] - f.x, e[1] - f.z), w: .36, t: .5, proj: true, follow: false }); snd('knife', f, .7, 1.4); yield .5; for (const e of E) { const l = Math.hypot(e[0] - f.x, e[1] - f.z); knife(f, e[0], e[1], yawTo(e[0], e[1], f.x, f.z), l); } yield .75;
    },
    *s2(f) { const n = f.phase > 1 ? 2 : 1; for (let i = 0; i < n; i++) { behind(f); mark(f); const w = i ? .5 : .62, t = tele(f, 'cone', { r: 2.9, arc: .85, t: w }); act(f, 'stab', w); yield* aim(f, [t], w, w * .3, 5); strike(t, 1.15, { knock: 5 }); cut(f, 2.7, .7, { tilt: 1.3, color: f.L.d }); line(f.x, 1.1, f.z, ...pt(f, 2.8, 1.1), f.L.c, .2, .2); snd('stab', f); G.shake(.3); yield .28; } yield .35; },
    *s3(f) { // 연막: 옅어진 채 돌아다니다 세 번 튀어나온다. 바닥의 붉은 선이 단서다
      const w = .5; act(f, 'toss', w); yield w; snd('smoke', f); G.fx.burst('smokeCloud', f.x, .3, f.z, { color: '#3d6360', scale: 1 }); f.rig.alpha(.14); f.ghostT = 99; const n = f.phase + 1;
      for (let i = 0; i < n; i++) { mark(f); const T1 = rand(.55, .85); f.side = chance(.5) ? 1 : -1; while (f.actT < T1) { orbit(f, 4.6, 5.4); turn(f, facing(f), 9, f.dt); if (chance(.25)) puff('smoke', f.x, .3, f.z, 0, .4, 0, .6, .4, '#2b4a4a', 1); yield 0; } f.wx = f.wz = 0; f.yaw = facing(f); yield* rush(f, { w: .58, len: 8, wid: 1.4, clip: 'rush', loop: true, k: .85, sp: 26 }); cut(f, 2.4, 1); yield .12; }
      f.ghostT = 0; skin(f); G.fx.burst('shadowPuff', f.x, 1, f.z, { color: f.L.d }); yield .45;
    },
    *ult(f) { // 무영난무: 선이 그어진 차례대로 베고 지나간다
      yield* omen(f, 'roar', .85); f.rig.stop(); const n = 7 + f.phase * 2, w = .85; f.rig.alpha(.45); f.ghostT = 99; for (let i = 0; i < n; i++) { const a = rand(TAU), s = spot(f, f.tx - Math.sin(a) * 4.5, f.tz - Math.cos(a) * 4.5, .4), y = yawTo(s.x, s.z, f.tx + rand(-.4, .4), f.tz + rand(-.4, .4)), l = reach(s.x, s.z, y, 9.5), t = tele(f, 'line', { x: s.x, z: s.z, yaw: y, h: l, w: 1, t: w, free: true });
        later(f, w, () => { strike(t, .6, { knock: 2 }); const ex = s.x + Math.sin(y) * l, ez = s.z + Math.cos(y) * l; line(s.x, .9, s.z, ex, 1.3, ez, i % 2 ? f.L.c : f.L.d, .24, .3); line(s.x, .95, s.z, ex, 1.35, ez, CORE, .07, .22); if (!f.dead) { f.x = ex; f.z = ez; f.yaw = y; G.level.move(f, 0, 0, f.r); f.rig.play('rush', { dur: .2 }); ghost(f, .4); } snd(i % 2 ? 'swing' : 'swing2', f, .7, 1.3); }); yield .24; }
      yield w + .1; f.ghostT = 0; skin(f); act(f, 'atk4', .2); snd('shatter', f, .7); yield .7;
    },
  },
  gunner: {
    *atk(f) { const n = f.phase > 1 ? 2 : 1; for (let i = 0; i < n; i++) { yield* volley(f, { w: i ? .42 : .58, clip: i ? 'atk2' : 'atk1', n: 5, every: .1, spread: .045, kind: 'arrow', speed: 18, k: .42, sound: 'bow', wide: .7, len: 13, scale: 1.1 }); yield .16; } yield .3; },
    *s1(f) { const w = f.phase > 1 ? .85 : 1; for (let i = 0; i < (f.phase > 2 ? 2 : 1); i++) { mark(f); const t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, 16), w: 1.3, t: w }); act(f, 'pierce', w); snd('equip', f, .8, .8); yield* aimLine(f, t, w, w * .68, 16, 6); strike(t, 1.35, { knock: 8 }); const e = ahead(f, t.h), h = hand(f, 1.4); line(h.x, 1.3, h.z, e.x, 1.2, e.z, f.L.c, .34, .3); line(h.x, 1.3, h.z, e.x, 1.2, e.z, CORE, .1, .36); G.fx.burst('explosion', h.x, 1.3, h.z, { color: f.L.c, scale: .5 }); snd('boom', f, .7, 1.3); G.shake(.45); mark(f); yield* lunge(f, f.yaw + Math.PI, 1.1, .16); yield .2; } yield .45; },
    *s2(f) { const n = 2 + f.phase; mark(f); const w = .5; act(f, 'plant', w); yield* aim(f, [], w, w, 5); const h = hand(f); for (let i = 0; i < n; i++) { const a = i ? rand(TAU) : 0, d = i ? rand(2.2, 4.4) : 0, p = spot(f, f.tx + Math.sin(a) * d, f.tz + Math.cos(a) * d, .3); lob(f, 'bomb', h.x, 1.3, h.z, p.x, p.z, { r: 1.1, t: .75 + i * .08, k: .4, color: f.L.c, scale: .9, high: 1.6, land: (x, z) => trap(f, x, z) }); } snd('swing', f, .7); yield .75; },
    *s3(f) { const w = .6; mark(f); const t = tele(f, 'cone', { r: 5.2, arc: .58, t: w }); act(f, 'blast', w); yield* aim(f, [t], w, w * .6, 8); strike(t, 1.2, { knock: 9 }); for (let i = 0; i < 9; i++) { const a = f.yaw + (i / 8 - .5) * 1.1; line(f.x, 1.2, f.z, f.x + Math.sin(a) * 5, .6, f.z + Math.cos(a) * 5, i % 2 ? CORE : f.L.c, .1, .16); } G.fx.burst('fireImpact', ...pt(f, 1.2, 1.2), { color: f.L.c, scale: 1 }); snd('boom', f, .9, 1.1); G.shake(.5); mark(f); yield* lunge(f, f.yaw + Math.PI, 4.6, .36, k => { f.y = Math.sin(k * Math.PI) * .9; }); f.y = 0; if (f.phase > 1) trap(f, ...pt2(f, 2.4)); yield .4; },
    *ult(f) { // 일곱 마탄: 느리게 쫓아온다. 맞닿기 직전에 파고들어 지나친다
      yield* omen(f, 'ult', 1); for (let i = 0; i < 7; i++) { const last = i === 6, a = f.yaw + (i % 2 ? 1 : -1) * (1.1 - i * .12); shoot(f, 'orb', { x: f.x + Math.sin(a) * .8, y: 1.3, z: f.z + Math.cos(a) * .8, yaw: a, speed: last ? 7.5 : 8.6, homing: 2.1, homeT: 2, life: 3.4, k: last ? 1.1 : .5, r: last ? .42 : .26, scale: last ? .75 : .42, color: last ? CORE : f.L.c, trail: (x, y, z) => puff('glow', x, y, z, 0, 0, 0, .4, last ? .6 : .34, last ? CORE : f.L.c, 3), pop: (x, y, z) => { G.fx.burst('explosion', x, y, z, { color: f.L.c, scale: last ? .9 : .45 }); snd('burst', { x, z }, .4, 1.4); } }); snd('bow', f, .8, .8 + i * .06); yield last ? .3 : .3; } yield 1.6; },
  },
  witch: {
    *atk(f) { yield* volley(f, { w: .6, clip: 'atk1', n: 2, every: .34, kind: 'skull', scale: .7, speed: 8.6, homing: 1.3, homeT: 1.2, k: .65, sound: 'castDark', life: 2.2, pop: 'souls', reaim: true }); const p = yield* volley(f, { w: .6, clip: 'atk3', n: f.phase > 1 ? 3 : 1, spread: f.phase > 1 ? .9 : 0, kind: 'skull', scale: 1.15, speed: 10, k: .9, r: .4, sound: 'wail', life: 1.8, pop: 'souls', wide: .9 }); yield p * .5; },
    *s1(f) { // 뼈 우리: 테두리가 솟을 때는 가운데가, 가운데가 터질 때는 바깥이 안전하다
      const w = .55; act(f, 'raise', w); snd('skelRise', f, .9, .8); yield* aim(f, [], w, w, 6); for (let j = 0; j < (f.phase > 1 ? 2 : 1); j++) { const x = f.tx, z = f.tz; mark(f); const t = tele(f, 'ring', { x, z, w: 1.5, r: 4, t: .85, free: true }), c = tele(f, 'circle', { x, z, r: 2.3, t: 1.75, free: true, intensity: .8 }); yield .85; strike(t, .8, { slow: .8 }); G.shake(.35); snd('skelRise', { x, z }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; pop(f, 'gravehand', x + Math.sin(a) * 2.8, z + Math.cos(a) * 2.8, { life: .95, scale: 1.4, color: '#c9a4ff', yaw: a + Math.PI }); } yield .9; strike(c, 1.05, { knock: 5 }); boom(f, x, z, 2.3, { s: 'burst' }); G.fx.burst('souls', x, 1, z, { color: f.L.c }); yield .2; } yield .4;
    },
    *s2(f) { const w = .82; mark(f); const n = f.phase > 1 ? 3 : 1, T0 = [], A = n > 1 ? [-.42, 0, .42] : [0]; for (const a of A) T0.push(tele(f, 'line', { yaw: f.yaw + a, h: 13, w: 1.15, t: w })); act(f, 'spear', w); yield* aim(f, T0, w, w * .62, 6); snd('sword', f, .9, .7); G.shake(.3); for (const [i, a] of A.entries()) { const y = f.yaw + a, l = reach(f.x, f.z, y, 13), x = f.x, z = f.z; if (inside(T0[i]) && !f.hitOnce) { f.hitOnce = true; } strike(T0[i], 1.15, { knock: 5 }); move(f, 'icespike', { color: '#e9dcc8', scale: 1.7 }, .2, (p, k) => p.set(x + Math.sin(y) * l * k, 1.1, z + Math.cos(y) * l * k, y, 1.45), () => { const X = x + Math.sin(y) * l, Z = z + Math.cos(y) * l; G.fx.burst('bone', X, 1, Z, { scale: 1.4 }); snd('hitBone', { x: X, z: Z }, .8); }); line(x, 1.1, z, x + Math.sin(y) * l, 1.1, z + Math.cos(y) * l, f.L.c, .24, .3); } yield .6; },
    *s3(f) { const n = 3 + f.phase; act(f, 'grasp', .4); yield .3; for (let i = 0; i < n; i++) { const x = f.tx, z = f.tz; if (i % 2 === 0) f.rig.play('grasp', { dur: .8 }); turn(f, facing(f), 9, .1); G.fx.decal('blood', x, z, { size: 1.1, life: 1.4 }); blast(f, x, z, { r: 2.25, t: .95, k: .8, boom: (X, Z) => { G.fx.burst('blood', X, .8, Z, { scale: 1.8 }); G.fx.burst('explosion', X, .7, Z, { color: f.L.c, scale: .8 }); move(f, 'skull', { color: '#cf96ff', scale: 1 }, .5, (p, k) => { p.set(X, .8 + k * 2, Z, k * 3); p.alpha(1 - k); }); snd('burst', { x: X, z: Z }, .8); G.shake(.3); } }); yield .42; } yield 1; },
    *ult(f) { // 백골 거인의 손이 세 번 내려앉고, 마지막에 틈이 난 고리가 퍼진다
      yield* omen(f, 'ult', 1); for (let i = 0; i < 2 + f.phase; i++) { const x = f.tx, z = f.tz, y = rand(TAU); G.fx.decal('rune', x, z, { size: 3.2, color: f.L.c, life: 1.1 }); blast(f, x, z, { r: 3.3, t: 1.1, k: 1.2, hit: { knock: 8 }, early: .16, onEarly: () => move(f, 'gravehand', { color: '#c9a4ff', scale: 3.4 }, .9, (p, k) => p.set(x, k < .18 ? 6 * (1 - k / .18) : -(Math.max(0, k - .75)) * 12, z, y, k < .75 ? 1.1 : 1.1)), boom: (X, Z) => { boom(f, X, Z, 3.3, { shake: .8 }); G.fx.burst('bone', X, .6, Z, { scale: 1.8 }); } }); yield .8; }
      yield .6; const a = facing(f) + rand(-.6, .6); wave(f, f.x, f.z, { r0: 1, r1: 13, speed: 6.5, k: .9, gaps: [a, a + 2.09, a + 4.19], half: .36, hold: .5, color: '#b04aff' }); snd('wail', f, .9); yield 1.6;
    },
  },
  lancer: {
    *atk(f) { const p = yield* combo(f, [[.58, 'atk1', 3.7, 1.15, -.15, .7], [.42, 'atk2', 3.7, 1.15, .15, .7], [.42, 'atk3', 3.7, 1.15, -.1, .7], [.68, 'atk4', 4.4, 3.2, 0, 1.05, 1.7]]); yield p * .6; },
    *s1(f) { for (let i = 0; i < 3; i++) { yield* rush(f, { w: [.68, .5, .5][i], len: 6.4 + i * .6, wid: 1.25, clip: 'thrust' + (i + 1), k: .65 + i * .15, sp: 26, over: 1.8 }); snd('sword', f, .6, 1.2); yield .1; } yield .5; },
    *s2(f) { // 달그림자: 때리면 받아친다. 손을 멈추고 기다리면 자세가 풀리며 빈틈이 난다
      mark(f); f.rig.play('parry', { dur: 1.2, hold: true }); f.parryT = 1; f.countered = false; f.vuln = .15; snd('equip', f, .8, 1.3); G.ui?.number(f.x, f.h + .5, f.z, tr('받아치기 자세'), 'info', f.L.c); G.fx.burst('shield', f.x, 1, f.z, { color: f.L.c }); const d = G.fx.decal('rune', f.x, f.z, { size: 1.8, color: f.L.c, life: 1.15 }); while (f.actT < 1.15 && !f.countered) { f.parryT = 1; turn(f, facing(f), 8, f.dt); yield 0; } f.parryT = 0; d?.kill?.();
      if (f.countered) { f.countered = false; mark(f); snd('clang', f, 1, 1.4); G.fx.burst('perfect', f.x, 1.2, f.z, { color: f.L.c }); const t = tele(f, 'circle', { r: 4.2, t: .5 }); act(f, 'counter', .5); yield* till(f, .5); strike(t, 1.4, { knock: 9 }); cut(f, 4.2, 3, { width: 1.5 }); boom(f, f.x, f.z, 4, { s: 'heavy', crack: false }); f.vuln = 1; yield .6; } else { f.vuln = 1; if (!f.copying) yield* tired(f, 1.7, tr('빈틈')); }
    },
    *s3(f) { const n = f.phase > 2 ? 2 : 1; for (let i = 0; i < n; i++) { yield* leap(f, { w: 1.3, r: 3.1, clip: 'vault', high: 6.5, k: 1.25, stay: .75 }); G.fx.decal('frost', f.x, f.z, { size: 2.6, color: f.L.c, life: 1.8 }); yield .3; } yield .4; },
    *ult(f) { // 개기월식: 초승달 사이의 틈에 서 있다가, 달이 떨어질 자리에서 벗어난다
      yield* omen(f, 'ult', 1); const n = 3 + f.phase, A = facing(f); const moon = G.fx.prop('blackhole', { color: '#aebcff', scale: 1 }); let ph = 0; const m = { x: f.x, z: f.z, y: 6.5, s: 1.7 }; const M = addHaz({ foe: f, type: 'prop', update(dt) { ph += dt; moon?.set(m.x, m.y, m.z, ph); moon?.scale(m.s); return !m.end; }, kill() { moon?.kill(); } }); void M; f.rig.play('spin', { dur: .8, loop: true });
      for (let j = 0; j < n; j++) { const T0 = [], c = 8; for (let i = 0; i < c; i++) T0.push(tele(f, 'line', { yaw: A + (i + (j % 2) * .5) / c * TAU, h: 9, w: .8, t: .62, proj: true, follow: false, intensity: .8 })); yield .62; snd('swing', f, 1, .8); for (const t of T0) shoot(f, 'wave', { x: f.x + Math.sin(t.yaw) * .8, y: .9, z: f.z + Math.cos(t.yaw) * .8, yaw: t.yaw, speed: 11, k: .7, r: .3, life: 1.15, scale: .9, color: f.L.c, pop: (x, y, z) => G.fx.burst('spark', x, y, z, { color: f.L.c, scale: .4 }) }); cut(f, 2.4, 3); yield .12; }
      f.rig.stop(); const p = spot(f, f.tx, f.tz, .3), t = tele(f, 'circle', { x: p.x, z: p.z, r: 5.2, t: 1.5, free: true }), x0 = m.x, z0 = m.z; f.rig.play('roar', { dur: 1.6 }); mark(f); snd('meteorFall', p, .9, .7); while (f.actT < 1.5) { const k = f.actT / 1.5; m.x = x0 + (p.x - x0) * Math.min(1, k * 1.5); m.z = z0 + (p.z - z0) * Math.min(1, k * 1.5); m.y = .6 + 5.9 * (1 - k * k * k); m.s = 1.7 + k * .9; yield 0; } m.end = true; strike(t, 1.6, { knock: 10, far: true }); boom(f, p.x, p.z, 5.2, { s: 'supernova', shake: 1.2 }); yield 1;
    },
  },
};
const pt = (f, d, y) => { const p = ahead(f, d); return [p.x, y, p.z]; }, pt2 = (f, d) => { const p = ahead(f, d); return [p.x, p.z]; };
/** 하늘에서 꽂히는 핏빛 검 */
function sword(f, x, z, sc, r, t, k) { const y = rand(TAU), H = 11 * Math.sqrt(sc); blast(f, x, z, { r, t, k, hit: { knock: 5 }, early: .22, onEarly: () => move(f, 'sword', { color: '#ff2418', scale: sc }, .85, (p, u, tt) => { const q = Math.min(1, tt / .22); p.set(x, H * (1 - q * q), z, y, .1); p.alpha(u > .75 ? (1 - u) * 4 : 1); }), boom: () => boom(f, x, z, r, { s: 'sword', shake: sc > 2 ? 1.2 : .25 }) }); }
function meteor(f, x, z, r, t) { blast(f, x, z, { r, t, k: 1.15, hit: { element: 'fire', knock: 6 }, early: .6, onEarly: () => { snd('meteorFall', { x, z }, .8); move(f, 'meteor', { color: '#ff8a2a', scale: 1.2 }, .6, (p, k) => { const q = 1 - k; p.set(x + 7 * q, .4 + 15 * q, z - 5 * q, k * 7, k * 5); puff('flame', x + 7 * q, .4 + 15 * q, z - 5 * q, 2, 4, -1, .4, 1, '#ff5a12', 3); }); }, boom: () => { boom(f, x, z, r, { c: '#ff8a2a', s: 'boom', shake: .7 }); G.fx.decal('scorch', x, z, { size: r, life: 5 }); } }); }
function knife(f, x, z, yaw, len) { const sp = 17; shoot(f, 'knife', { x, z, yaw, speed: sp, life: len / sp, k: .5, r: .16, scale: 1.25, color: f.L.c, trail: (a, b, c) => puff('glow', a, b, c, 0, 0, 0, .2, .22, CORE, 3) }); }
/** 영웅의 등 뒤로 옮겨 간다 */
function behind(f) { const h = G.hero, a = Number.isFinite(h.yaw) ? h.yaw + Math.PI : rand(TAU), c = G.level.clamp(f.tx + Math.sin(a) * 1.8, f.tz + Math.cos(a) * 1.8, f.tx, f.tz, f.r), x0 = f.x, z0 = f.z; ghost(f, .5); G.fx.burst('shadowPuff', x0, 1, z0, { color: f.L.d }); snd('shadow', f); if (c && Number.isFinite(c.x)) { f.x = c.x; f.z = c.z; G.level.move(f, 0, 0, f.r); } f.yaw = facing(f); line(x0, 1, z0, f.x, 1, f.z, f.L.d, .2, .25); G.fx.burst('shadowPuff', f.x, .8, f.z, { color: f.L.c, scale: .6 }); }
/** 폭렬 덫: 밟으면 반 박자 뒤 터진다 */
function trap(f, x, z) {
  if (K.haz.filter(h => h.type === 'trap' && !h.dead).length > 5) return; const p = G.fx.prop('bomb', { color: f.L.c, scale: .95 }), d = G.fx.decal('rune', x, z, { size: 1.25, color: CORE, intensity: 1.2, life: 9 }); p?.set(x, .12, z); let t = 0, s = 0, w = null;
  addHaz({ foe: f, type: 'trap', x, z, update(dt) { t += dt; if (!s) { if (t > .5 && G.hero && Math.hypot(G.hero.x - x, G.hero.z - z) < 1.25) { s = 1; t = 0; w = tele(f, 'circle', { x, z, r: 2.5, t: .55, free: true }); snd('click', { x, z }, 1, .7); } return s || t < 8.5; } p?.set(x, .12, z, t * 9); if (t < .55) return true; strike(w, .95, { far: true, knock: 6, element: 'fire' }); boom(f, x, z, 2.5, { s: 'boom' }); return false; }, kill() { p?.kill(); d?.kill?.(); if (w && !w.done) killTele(w); } });
}
/** 구르기(마법사·강령술사는 점멸). 도는 동안 거의 다치지 않는다 */
function* roll(f, yaw) {
  const L = f.L, c = spot(f, f.x + Math.sin(yaw) * L.roll, f.z + Math.cos(yaw) * L.roll), d = Math.hypot(c.x - f.x, c.z - f.z); f.rollAt = G.time + [4.2, 3.4, 2.7][f.phase - 1]; f.vuln = .12; f.dodged = true; snd(L.blink ? 'blink' : 'dodge', f, .9); ghost(f, .4);
  if (L.blink) { f.rig.play('dodge', { dur: .34 }); G.fx.burst('arcane', f.x, 1, f.z, { color: L.c }); yield .08; line(f.x, 1, f.z, c.x, 1, c.z, L.c, .16, .2); f.x = c.x; f.z = c.z; G.level.move(f, 0, 0, f.r); G.fx.burst('arcane', f.x, 1, f.z, { color: L.c }); yield .2; }
  else { const b = f.yaw; f.yaw = yaw; f.rig.play('dodge', { dur: .38 }); let q = 0; yield* lunge(f, yaw, d, .34, () => { if ((q -= f.dt) < 0) { q = .07; ghost(f, .22); } }); void b; yield .06; } f.vuln = 1; f.yaw = facing(f); f.cd = Math.min(f.cd, .25);
}
const sideways = f => facing(f) + (chance(.5) ? 1 : -1) * (f.d < 3.5 ? rand(1.9, 2.6) : rand(1.2, 1.9));
/** 악마의 손톱: 나란한 세 줄. 줄 사이가 안전하다 */
function* claw(f) {
  const n = f.phase > 2 ? 2 : 1; f.rig.play('roar', { dur: 1.6 }); for (let j = 0; j < n; j++) { const w = j ? .85 : 1.05, a = facing(f) + (j ? Math.PI / 2 : rand(-.5, .5)), s = Math.sin(a), c = Math.cos(a), x = f.tx, z = f.tz, L = []; if (!j) { G.demon?.rise('ult', { host: f }); f.demonT = 2; } snd(j ? 'heavy' : 'demonRise', f, .7); for (const o of [-2.7, 0, 2.7]) L.push(tele(f, 'line', { x: x - s * 9 + c * o, z: z - c * 9 - s * o, yaw: a, h: 18, w: 1.3, t: w, free: true })); yield w;
    for (const t of L) { strike(t, 1.1, { knock: 5 }); line(t.x, .3, t.z, t.x + s * 18, .3, t.z + c * 18, f.L.c, .42, .34, .06); line(t.x, .4, t.z, t.x + s * 18, .4, t.z + c * 18, CORE, .12, .3); for (let i = 1; i < 6; i++) G.fx.burst('spark', t.x + s * i * 3, .2, t.z + c * i * 3, { color: f.L.c, scale: .7 }); } snd('slam', f, 1, .8); G.shake(.8); } yield .7;
}
/** 물약을 꺼내 마신다. 마시는 동안 때리면 떨어뜨리고 비틀거린다 */
function* drink(f) {
  f.drunk = f.phase; mark(f); const hp0 = f.hp, w = 1.5, near = hp0 - f.maxHp * .012; f.rig.play('drink', { dur: w + .3 }); G.ui?.number(f.x, f.h + .5, f.z, tr('물약을 마신다'), 'info', '#ff8a96'); while (f.actT < w) { if (f.hp < near) { snd('shatter', f, .8, 1.3); G.fx.burst('blood', f.x, 1.3, f.z, { scale: .8 }); yield* tired(f, 2.2, tr('떨어뜨렸다')); return; } if (chance(.3)) puff('glow', f.x + rand(-.4, .4), rand(.4, 1.6), f.z + rand(-.4, .4), 0, 1, 0, .5, .14, '#ff5a6a', 3); yield 0; }
  const cap = f.maxHp * (f.phase > 1 ? BOSS_SELF.phases[f.phase - 2] : 1); f.hp = Math.min(cap, f.hp + f.maxHp * .05); snd('potion', f); G.fx.burst('heal', f.x, .9, f.z, { color: '#ff5a6a' }); G.ui?.number(f.x, f.h + .4, f.z, tr('회복'), 'heal'); yield .3;
}
/** 흡수한 힘까지 흉내 낸다. 모양은 그 힘을 닮고 판정은 붉은 예고 그대로 */
function* soul(f, id) {
  const P = SOULS[id], c = P?.color || f.L.c, clip = { knight: 'atk3', mage: 'castUp', rogue: 'throw', gunner: 'plant', witch: 'raise', lancer: 'atk4' }[f.cls], w = .55; mark(f); const post = act(f, clip, w); G.fx.decal('rune', f.x, f.z, { size: 2, color: c, life: .9 }); yield* aim(f, [], w, w, 7); const x = f.tx, z = f.tz;
  if (id === 'ringer') { for (let i = 0; i < 3; i++) { const t = tele(f, 'circle', { r: 4.2, t: .62 }); yield .62; strike(t, .75, { knock: 4 }); snd('heart', f, 1, 1 + i * .07); G.fx.decal('ring', f.x, f.z, { size: 4.6, color: c, life: .45 }); G.fx.burst('explosion', f.x, .8, f.z, { color: c, scale: 1 }); G.shake(.4); } }
  else if (id === 'echo' || id === 'bather') { const y = f.yaw; for (let i = 0; i < 3; i++) { const p = ahead(f, 2.4 + i * 2.9); if (G.level.blocked(p.x, p.z, .2)) break; blast(f, p.x, p.z, { r: 1.9, t: .7 + i * .32, k: .85, hit: { knock: 5 }, boom: (X, Z) => { boom(f, X, Z, 1.9, { c }); if (id === 'bather') G.fx.burst('iceBurst', X, .3, Z, { color: c, scale: .5 }); } }); } void y; yield 1.5; }
  else if (id === 'digger' || id === 'embalm' || id === 'lamp') { const n = id === 'lamp' ? 3 : 1; for (let i = 0; i < n; i++) { const X = i ? f.tx : x, Z = i ? f.tz : z; blast(f, X, Z, { r: n > 1 ? 1.9 : 3.3, t: .95, k: .9, hit: { slow: 1.2 }, boom: () => { boom(f, X, Z, 2.6, { c }); if (id === 'digger') for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; pop(f, 'gravehand', X + Math.sin(a) * 2, Z + Math.cos(a) * 2, { life: 1, scale: 1.4, yaw: a + Math.PI }); } } }); yield .35; } yield .9; }
  else { const t = tele(f, 'circle', { r: 4.3, t: .85 }); yield .85; strike(t, 1, { knock: 7, slow: id === 'sleep' ? 2.5 : 0 }); boom(f, f.x, f.z, 4.3, { c }); } yield post * .4 + .3;
}

// ── 따라 하기 ──
const LAG = [2, 1.8, 1.5], SLOT = ['atk', 's1', 's2', 's3', 'ult'];
G.on('cast', i => { for (const f of G.foes) if (f.type === 'self' && f.awake && !f.dead && f.L) watch(f, i); });
function watch(f, i) {
  const h = G.hero; if (f.invuln || !h || h.dead || h.cls !== f.cls) return; const id = i > 4 ? h.equip?.[i - 5] : null, name = i > 4 ? SOULS[id]?.name : CLASSES[f.cls].skills[i]?.name; if (!name) return; const q = f.copies;
  if (q.length && G.time < q[0].at - .25) { if (f.phase > 2 && q.length < 2) q.push({ i, id, name, at: q[0].at }); else Object.assign(q[q.length - 1], { i, id, name }); say(f, name); } // 이미 노리고 있으면 마지막에 쓴 것으로 바꾼다
  else if (!q.length && G.time > f.copyAt) { q.push({ i, id, name, at: G.time + LAG[f.phase - 1] }); say(f, name); }
  if (!f.act && !f.disabled && f.d < 9 && G.time > f.rollAt && (i === 4 || chance([.4, .5, .6][f.phase - 1]))) run(f, roll(f, sideways(f)));   // 기술을 보고 구른다. 큰 기술은 반드시
}
const say = (f, name) => { G.ui?.number(f.x, f.h + .55, f.z, tr`따라 한다: ${name}`, 'info', f.L.c); snd('whisper', f, .5, 1.2); };
function* copy(f, q) {
  f.copying = true; const n = f.landed || 0; ghost(f, .6, CORE); G.fx.decal('ring', f.x, f.z, { size: 1.8, color: f.L.c, life: .35 }); if (q.i > 4) yield* soul(f, q.id); else yield* KIT[f.cls][SLOT[q.i]](f);
  f.copying = false; f.copyAt = G.time + [2.6, 2.2, 1.6][f.phase - 1]; f.cd = [.7, .5, .35][f.phase - 1]; if ((f.landed || 0) === n) { if (f.copies.length) { yield .15; return; } yield* tired(f, q.i === 4 ? 2.6 : [2, 1.8, 1.7][f.phase - 1], tr('헛쳤다')); }
}
/** 진짜 나와 헷갈리지 않게: 어둡게 가라앉은 몸, 강한 테두리빛 */
function skin(f) { f.rig.alpha(1); f.rig.aura(f.L.c, f.phase > 2 ? 1.35 : .9); f.rig.glow?.(CORE, .8); }
function selfInit(f) {
  const cls = f.cls = G.hero?.cls && KIT[G.hero.cls] ? G.hero.cls : 'knight'; f.L = LOOK[cls]; f.copies = []; f.copyAt = f.rollAt = f.demonT = 0; f.drunk = 0; f.parryT = 0; f.pots = G.hero?.potions; f.side = 1;
  const thin = { witch: .7, lancer: .88 }[cls] || 1; f.hp = f.maxHp = Math.round(f.maxHp * thin); f.poiseMax *= thin; f.dmg *= .85;   // 혼자 있는 적에게 약한 직업은 판이 늘어지지 않게
  if (f.rig.map) { f.rig.map = { ...f.rig.map, ...SELF_CLIPS }; } skin(f);
}
function* selfIntro(f) { yield* roar(f, 2, f.L.c); free(f); f.cd = .6; }
function* selfChange(f) {
  f.copies.length = 0; f.copying = false; skin(f); f.rig.play('roar', { dur: 2 }); yield .3; G.demon?.rise('level', { host: f }); f.demonT = 1.8; G.audio?.play('bossRoar'); G.fx.burst('supernova', f.x, 1.2, f.z, { color: f.L.c, scale: .6 }); G.fx.shock(f.x, 1.2, f.z, { radius: 11, strength: 1, life: .9 }); G.fx.decal('ring', f.x, f.z, { size: 11, color: f.L.c, life: .9 }); G.shake(1.1); for (let i = 0; i < 4; i++) { ghost(f, .8, i % 2 ? CORE : f.L.c); yield .3; }
  free(f); f.script = f.phase > 2 ? ['claw', 'ult', 's1'] : ['claw', 's3', 's1']; f.cd = .4;
}
function selfTick(f, dt) {
  const h = G.hero; if (f.copying && !f.act) f.copying = false; if (f.parryT > 0 && !f.act) f.parryT = 0; if (f.wasGhost && !(f.ghostT > 0)) skin(f); f.wasGhost = f.ghostT > 0; if (f.look === '-') f.rig.tint(SHADE, .42);
  if (f.phase > 2 && (f.demonT -= dt) < 0 && !f.invuln) { f.demonT = 1; if (G.demon && !G.demon.busy) G.demon.rise('level', { host: f, hold: true, quiet: true, scale: .8 }); }
  if (h && f.pots > h.potions && !f.invuln && f.script.length < 2 && !gone()) { f.script.unshift('s1'); f.cd = Math.min(f.cd, .1); } f.pots = h?.potions;   // 물약을 마시면 틈을 놓치지 않고 덤빈다
  const q = f.copies[0]; if (q) {
    if (chance(dt * 26) && h) { const L = .4, x = h.x + rand(-.3, .3), z = h.z + rand(-.3, .3); puff('streak', x, rand(.6, 1.6), z, (f.x - x) / L, 0, (f.z - z) / L, L, .1, f.L.c, 4); }   // 내 기술이 저쪽으로 흘러간다
    if (gone() || f.lost && G.time > q.at + 4) f.copies.length = 0; else if (!f.act && !f.force && !f.disabled && !f.lost && G.time >= q.at && f.poise < f.poiseMax) { f.copies.shift(); f.last = ''; run(f, copy(f, q)); f.wx = f.wz = 0; return; } else if (!f.act) f.cd = Math.max(f.cd, .1);
  }
  bossTick(f, dt); if (f.act || f.disabled || f.dead || gone() || f.lost || f.d > f.L.near + 2.5 || !f.los) return;
  // 거울처럼: 내가 걷는 쪽으로 같은 빠르기로 걷고, 내가 서면 선다
  const dx = f.x - f.tx, dz = f.z - f.tz, d = Math.hypot(dx, dz) || 1, vx = h.vx || 0, vz = h.vz || 0, s = (vx * dz - vz * dx) / d; if (Math.abs(s) > .6) f.side = Math.sign(s); orbit(f, f.L.near, clamp(Math.hypot(vx, vz), Math.abs(d - f.L.near) > .8 ? 3 : .35, 4.8));
}
function* selfFall(f, dx, dz) {
  f.copies.length = 0; f.rig.play('stagger', { dur: 1.2, loop: true }); G.demon?.rise('level', { host: f }); for (let i = 0; i < 5; i++) { yield .2; ghost(f, .7, i % 2 ? '#ffffff' : f.L.c); shine(f, f.L.c); snd('heart', f, .7, 1.2 - i * .12); G.shake(.25); } snd('shatter', f, 1, .6); f.rig.die(dx, dz, 2.5); G.fx.burst('supernova', f.x, 1.2, f.z, { color: f.L.c, scale: .8 }); G.fx.beam(f.x, f.z, { color: f.L.c, height: 14, width: 1.6, life: 1.8 }); G.fx.shock(f.x, 1.5, f.z, { radius: 13, strength: 1.3, life: 1.1 }); for (let i = 0; i < 3; i++) G.fx.decal('ring', f.x, f.z, { size: 6 + i * 4, color: i % 2 ? CORE : f.L.c, life: .9 + i * .3, delay: i * .12 }); yield .4; G.fx.burst('souls', f.x, 1.1, f.z, { color: f.L.c, scale: 2 }); G.shake(1);
}
const kit = id => f => KIT[f.cls][id](f), rested = g => function* (f) { yield* g(f); gap(f, [[.7, 1.1], [.5, .85], [.35, .6]]); };
const RANGED = { mage: 1, gunner: 1, witch: 1 };
const BOSS_SELF = {
  phases: [.66, .33], poise: .13, get near() { return LOOK[G.hero?.cls]?.near ?? 3; }, init: selfInit, wake: f => run(f, selfIntro(f)), hurt(f, n, o) { if (f.parryT > 0 && !o?.dot) { f.parryT = 0; f.countered = true; } if (f.dodged) { f.dodged = false; if (f.vuln < .2 && !(f.parryT > 0)) G.ui?.number(f.x, f.h + .3, f.z, tr('회피'), 'info'); } bossHurt(f, n); }, tick: selfTick, change: selfChange, fall: selfFall,
  moves: {
    atk: { w: (d) => RANGED[G.hero?.cls] ? 3 : d < LOOK[G.hero?.cls]?.near + 1.8 ? 3.4 : 0, go: rested(kit('atk')) }, s1: { w: d => d > 3 ? 2.4 : 1, go: rested(kit('s1')), cd: 6 }, s2: { w: d => G.hero?.cls === 'lancer' ? (d < 5 ? 2 : .2) : 1.8, go: rested(kit('s2')), cd: 8 }, s3: { w: d => G.hero?.cls === 'gunner' || G.hero?.cls === 'mage' ? (d < 5.2 ? 5 : 0) : 1.8, go: rested(kit('s3')), cd: 8 },
    roll: { w: d => RANGED[G.hero?.cls] && d < 4 ? 3 : .7, go: f => roll(f, sideways(f)), cd: 4 }, claw: { phase: 2, w: () => 2.2, go: rested(claw), cd: 13 }, ult: { phase: 2, w: () => 2, go: rested(kit('ult')), cd: 30 }, drink: { w: () => 2.5, go: drink, cd: 30, ok: f => f.drunk < f.phase && f.d > 3.5 && f.phase < 3 && f.hp < f.maxHp * (f.phase > 1 ? .55 : .85) },
  },
};


// ═════════════════════ 문지기 ═════════════════════
// 푸는 재미: 그가 드나든 문은 열린 채 남는다(안에서 금빛이 샌다). 그 문을 사이에 두고 서면 돌진하다 문틀에 끼인다.
const M4 = new T.Matrix4(), QT = new T.Quaternion(), EU = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3(), DW = 1.15, DH = 3.3;
/** 상자 여러 개를 한 메시로: [x,y,z, 너비,높이,두께, 색] */
function boxes(L) { const pos = [], nor = [], col = [], c = new T.Color(); for (const [x, y, z, w, h, d, k] of L) { const g = new T.BoxGeometry(w, h, d).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); nor.push(N.getX(i), N.getY(i), N.getZ(i)); c.set(k).multiplyScalar(.85 + .3 * Math.abs(Math.sin(x * 7.3 + y * 3.1 + P.getY(i) * 1.7))); col.push(c.r, c.g, c.b); } g.dispose(); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g; }
let doorKit = null; const doorPool = [];
function doorGroup() {
  if (!doorKit) { const F = '#54463a', I = '#6a6868', leaf = []; for (let i = 0; i < 5; i++) leaf.push([.22 + i * .41, 1.55, 0, .39, 3.02, .13, i % 2 ? '#664a30' : '#765738']); for (const y of [.5, 1.55, 2.6]) leaf.push([1.05, y, .08, 2.02, .16, .06, I], [1.05, y, -.08, 2.02, .16, .06, I]); leaf.push([1.75, 1.35, .13, .26, .34, .12, '#8a6a3a'], [1.75, 1.35, -.13, .26, .34, .12, '#8a6a3a']);
    doorKit = { frame: boxes([[-DW - .1, 1.6, 0, .34, DH, .5, F], [DW + .1, 1.6, 0, .34, DH, .5, F], [0, DH + .1, 0, 2.9, .4, .56, F], [0, .06, 0, 2.6, .14, .6, '#5a5550']]), leaf: boxes(leaf), glow: new T.PlaneGeometry(2.1, 3.1).translate(0, 1.6, 0), mat: new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .05, emissive: '#18110a' }) }; }
  let g = doorPool.find(q => !q.userData.busy); if (!g) { g = new T.Group(); const fr = new T.Mesh(doorKit.frame, doorKit.mat), hinge = new T.Group(), lf = new T.Mesh(doorKit.leaf, doorKit.mat), gl = new T.Mesh(doorKit.glow, new T.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); fr.castShadow = lf.castShadow = true; hinge.position.x = -1.05; hinge.add(lf); g.add(fr, hinge, gl); g.userData = { hinge, gl, busy: false }; doorPool.push(g); }
  g.userData.busy = true; g.visible = true; if (g.parent !== G.scene) G.scene?.add(g); return g;
}
const doorsOf = f => (f.doors || []).filter(d => !d.dead && d.up);
function standDoor(f, x, z, yaw) { // 붉은 원 → 땅에서 솟는다
  const w = tele(f, 'circle', { x, z, r: 1.6, t: .95, free: true }); let t = -.95, g = null; const d = { x, z, yaw, open: 0, want: 0, up: false, dead: false, rattle: 0, smash() { if (d.dead) return; d.dead = q.dead = true; q.kill(); G.fx.burst('slam', x, .8, z, { scale: 1.1 }); for (let i = 0; i < 14; i++) puff('shard', x + rand(-1, 1), rand(.3, 3), z + rand(-1, 1), rand(-4, 4), rand(1, 6), rand(-4, 4), .8, rand(.2, .4), '#6a4c30', .8, -14); snd('urn', { x, z }, 1, .6); snd('slam', { x, z }, .7, 1.1); G.shake(.4); } }; (f.doors ||= []).push(d);
  const q = addHaz({ foe: f, type: 'door', x, z, update(dt) { t += dt; if (t < 0) return true; if (!g) { g = doorGroup(); strike(w, .8, { far: true, knock: 6 }); d.up = true; G.fx.burst('slam', x, .1, z, { scale: .9 }); snd('gate', { x, z }, .7, 1.2); G.shake(.25); } d.open += (d.want - d.open) * Math.min(1, dt * 9); d.rattle = Math.max(0, d.rattle - dt); const r = d.rattle > 0 ? Math.sin(t * 60) * .03 : 0, k = Math.min(1, t / .16); g.position.set(x, -3.5 * (1 - k) ** 2, z); g.rotation.set(0, yaw + r, r * .6); g.userData.hinge.rotation.y = -d.open * 1.9; g.userData.gl.material.opacity = .07 + d.open * (.3 + .08 * Math.sin(t * 5)) + (d.rattle > 0 ? .12 : 0); if (d.open > .5 && chance(dt * 9)) puff('glow', x + rand(-.9, .9), rand(.2, 2.6), z + rand(-.4, .4), 0, .5, 0, .8, .12, '#ffd58a', 2.5); return t < 26; }, kill() { d.dead = true; if (g) { g.visible = false; g.userData.busy = false; } if (t < 0) killTele(w); } }); return d;
}
/** 몸에 매단 자물쇠를 던진다(직접 그리는 소품) */
let lockM = null; const lockUse = new Array(10).fill(false);
function lock() {
  if (!lockM) { const g = boxes([[0, 0, 0, .5, .46, .24, '#8a6a3a'], [0, .02, .13, .1, .2, .03, '#1c1612'], [-.17, .36, 0, .1, .34, .1, '#5d5a58'], [.17, .36, 0, .1, .34, .1, '#5d5a58'], [0, .53, 0, .44, .1, .1, '#5d5a58']]); lockM = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5 }), 10); lockM.frustumCulled = false; lockM.castShadow = true; M4.makeScale(0, 0, 0); for (let i = 0; i < 10; i++) lockM.setMatrixAt(i, M4); }
  if (lockM.parent !== G.scene) G.scene?.add(lockM); let i = lockUse.indexOf(false); if (i < 0) i = 0; lockUse[i] = true; lockM.visible = true;
  return { set(x, y, z, a = 0, b = 0) { EU.set(b, a, 0); lockM.setMatrixAt(i, M4.compose(V1.set(x, y, z), QT.setFromEuler(EU), V2.set(1.25, 1.25, 1.25))); lockM.instanceMatrix.needsUpdate = true; }, kill() { lockUse[i] = false; lockM.setMatrixAt(i, M4.makeScale(0, 0, 0)); lockM.instanceMatrix.needsUpdate = true; lockM.visible = lockUse.includes(true); } };
}
const WG = [[.9, 1.4], [.6, 1]];
function* jam(f, d) { // 문틀에 끼었다
  sweepHazKeep(f, d); f.poise = 0; f.unstop = true; f.y = 0; f.x = d.x; f.z = d.z; d.want = 1; d.rattle = 5; const s = Math.sign(Math.cos(f.yaw - d.yaw)) || 1; f.yaw = s > 0 ? d.yaw : wrap(d.yaw + Math.PI); G.fx.burst('perfect', f.x, 1.6, f.z, { color: '#ffe08a', scale: 1.5 }); G.fx.shock(f.x, 1.5, f.z, { radius: 6, strength: .8, life: .5 }); snd('slam', f, 1, .6); snd('crit', f, 1, .7); snd('chain', f, 1, .8); G.shake(.9); G.hitstop(.1); f.vuln = 1.6; G.ui?.number(f.x, f.h + .5, f.z, tr('문틀에 끼었다'), 'info', '#ffe08a'); f.rig.play('stuck', { dur: .9, loop: true }); for (let i = 0; i < 9; i++) { yield .5; d.rattle = .4; snd('gate', f, .4, 1.3); } f.rig.stop(); d.smash(); f.vuln = 1; f.unstop = false; f.cd = .6;
}
function sweepHazKeep(f, d) { for (const h of K.haz) if (h.foe === f && !h.dead && h.type !== 'door') { h.dead = true; h.kill?.(); } for (const t of K.teles) if (t.f === f) killTele(t); f.doors = (f.doors || []).filter(q => !q.dead); void d; }
/** 돌진. 열린 문에 닿으면 끼고, 닫힌 문은 부순다. true면 끼었다 */
function* ram(f, t, sp, from) {
  t.follow = false; f.rig.play('charge', { dur: .55, loop: true }); snd('bruteRoar', f, .8, .75); let q = 0, jamAt = null; const wall = yield* lunge(f, t.yaw, t.h, f.actT + t.h / sp, () => { if (!f.hitOnce && inside(t)) contact(f, 1.2, { knock: 10 }, .5); if ((q -= f.dt) < 0) { q = .1; G.fx.burst('dust', f.x, .1, f.z, { scale: .9 }); snd('step', f, .9, .55); G.shake(.12); } for (const d of doorsOf(f)) if (d !== from && Math.hypot(d.x - f.x, d.z - f.z) < 1.05) { if (d.want) { jamAt = d; return true; } d.smash(); } return false; }); f.rig.stop();
  if (jamAt) { run(f, jam(f, jamAt)); return true; } if (wall) { G.fx.burst('slam', f.x + Math.sin(t.yaw), 1, f.z + Math.cos(t.yaw), { scale: 1.2 }); snd('slam', f, .9, .8); G.shake(.5); yield .1; yield* tired(f, 1.4); } return false;
}
const wd = {
  *sweep(f) { // 열쇠 휘두르기, 2단계는 이어서 문짝으로 민다
    mark(f); let w = .95, t = tele(f, 'cone', { r: 4.1, arc: 1.15, t: w }), post = swing(f, 'atk', w); snd('growl', f, .6, .6); yield* aim(f, [t], w - .18, w * .55, 3.4); t.follow = false; yield* lunge(f, f.yaw, .9, w); strike(t, 1, { knock: 7 }); G.fx.slash({ x: f.x, y: 1.3, z: f.z, yaw: f.yaw, radius: 4, arc: 2.4, color: '#d8a04a', color2: '#ffe6b8', dur: .3, width: 1.5, intensity: 2.2 }); snd('heavy', f, 1, .8); G.shake(.28); if (f.phase > 1) { yield post * .3; yield* wd.shove(f, .72); } gap(f, WG); yield post * .6;
  },
  *shove(f, w0) { mark(f); const w = w0 || .9, t = tele(f, 'line', { h: 5, w: 2.8, t: w }), post = swing(f, 'bash', w); yield* aim(f, [t], w - .12, w * .6, 4.5); t.follow = false; yield* lunge(f, f.yaw, 2.4, w + .06); strike(t, 1.05, { knock: 13 }); G.fx.burst('slam', ...pt(f, 1.6, .8), { scale: 1.2 }); snd('slam', f, 1, 1); G.shake(.4); if (!w0) gap(f, WG); yield post * .6; },
  *turnkey(f) { // 열쇠를 바닥에 꽂고 돌린다: 원 → 열십자로 갈라지는 금. 2단계는 한 번 더 비틀어 어긋난 열십자
    const w = 1.05, p = ahead(f, 2.4), t = tele(f, 'circle', { x: p.x, z: p.z, r: 2.4, t: w }); mark(f); swing(f, 'slam', w); yield* aim(f, [t], w, w * .5, 3.2); strike(t, 1.15, { knock: 7 }); quake(t.x, t.z, 2.4, .5); snd('clang', f, .8, .7); yield .15;
    for (let j = 0; j < f.phase; j++) { const T0 = [], v = j ? .72 : .85, a = f.yaw + Math.PI / 4 + j * Math.PI / 4; f.rig.play('twist', { dur: v / .6 }); snd('seal', f, .7, 1.3); for (let i = 0; i < 4; i++) { const y = a + i * Math.PI / 2; T0.push(tele(f, 'line', { x: t.x, z: t.z, yaw: y, h: reach(t.x, t.z, y, 9), w: 1.35, t: v, follow: false })); } yield v; for (const q of T0) { strike(q, .95, { knock: 4 }); line(q.x, .25, q.z, q.x + Math.sin(q.yaw) * q.h, .25, q.z + Math.cos(q.yaw) * q.h, '#ffcf7a', .34, .34, .08); for (let d = 1.5; d < q.h; d += 2.4) G.fx.burst('dust', q.x + Math.sin(q.yaw) * d, .1, q.z + Math.cos(q.yaw) * d, { scale: .8 }); } snd('boom', f, .7, .8); G.shake(.45); } gap(f, WG); yield .2; yield* tired(f, 1.5, tr('열쇠가 박혔다'));
  },
  *locks(f) { const n = f.phase > 1 ? 5 : 3, w = .7, post = swing(f, 'summon', w); mark(f); snd('chain', f, .8, 1.2); yield* aim(f, [], w, w, 5); for (let i = 0; i < n; i++) { const a = i ? rand(TAU) : 0, d = i ? rand(1.8, 4) : 0, p = spot(f, f.tx + Math.sin(a) * d, f.tz + Math.cos(a) * d, .3); lob(f, lock(), f.x, 2.4, f.z, p.x, p.z, { r: 1.5, t: .95 + i * .13, k: .75, high: 3.2, hit: { slow: 1.6 }, land: (x, z) => { G.fx.burst('slam', x, .1, z, { scale: .6 }); G.fx.burst('spark', x, .3, z, { color: '#ffcf7a', scale: .8 }); snd('clang', { x, z }, .5, 1.4); } }); } gap(f, WG); yield Math.max(post, .7); },
  *doors(f) { // 문 셋을 세운다
    const w = .8, post = swing(f, 'summon', w); mark(f); snd('gate', f, .9, .7); yield* aim(f, [], w, w, 4); f.doors = doorsOf(f); const P = f.doors.map(d => d), n = 3; for (let i = 0; i < n && f.doors.length < 4; i++) { let c = null; for (let k = 0; k < 18 && !c; k++) { const q = G.level.near(f.tx, f.tz, 3.6, k < 9 ? 6 : 8.5); if (q && !G.level.blocked(q.x, q.z, 1.2) && P.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 3.6) && Math.hypot(q.x - f.x, q.z - f.z) > 2.2) c = q; } if (!c) continue; P.push(c); later(f, i * .14, () => standDoor(f, c.x, c.z, yawTo(c.x, c.z, f.tx, f.tz) + rand(-.25, .25))); } gap(f, WG); f.script.unshift('pass'); f.cd = .3; yield Math.max(post, 1.45);
  },
  *pass(f) { // 문으로 들어가 다른 문에서 튀어나온다
    for (let j = 0; j < f.phase; j++) {
      let D = doorsOf(f); if (D.length < 2) break; D.sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)); const A = D[0]; mark(f); f.ghost = true; A.want = 1; while (f.actT < 1.7 && !A.dead && Math.hypot(A.x - f.x, A.z - f.z) > .45) { const dx = A.x - f.x, dz = A.z - f.z, d = Math.hypot(dx, dz), v = Math.min(d, 7 * f.dt); G.level.move(f, dx / d * v, dz / d * v, f.r * .85); f.rvx = dx / d * 7; f.rvz = dz / d * 7; turn(f, Math.atan2(dx, dz), 9, f.dt); yield 0; } f.ghost = false; f.rvx = f.rvz = 0; if (A.dead) break;
      f.unstop = true; f.hidden = f.vanish = true; G.fx.burst('portal', A.x, 1.4, A.z, { color: '#ffd58a', scale: .8 }); snd('close', A, 1, .8); D = doorsOf(f).filter(d => d !== A); for (const d of D) d.rattle = .55; snd('gate', A, .6, 1.5); yield .55; D = D.filter(d => !d.dead); const E = D.length ? D[Math.floor(rand(D.length))] : A; const y = yawTo(E.x, E.z, f.tx, f.tz); mark(f); f.x = E.x; f.z = E.z; f.yaw = y; E.rattle = 1.05; const w = f.phase > 1 ? .9 : 1.05, len = Math.min(reach(E.x, E.z, y, 13, .8), Math.hypot(f.tx - E.x, f.tz - E.z) + 5), t = tele(f, 'line', { x: E.x, z: E.z, yaw: y, h: len, w: 2.5, t: w, follow: false }); yield w - .16; E.want = 1; E.open = 1; snd('open', E, 1, .7); f.hidden = f.vanish = false; f.rig.play('charge', { dur: .5, loop: true }); yield .16; f.unstop = false; if (yield* ram(f, t, 16, E)) { yield 0; return; } yield .25;
    } gap(f, WG); yield .5;
  },
  *charge(f) { const w = 1.05; mark(f); const max = clamp(f.d + 5, 7, 14), t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, max, .8), w: 2.4, t: w }); f.rig.play('roar', { dur: w * 1.2 }); snd('growl', f, .9, .7); yield* aimLine(f, t, w, w * .62, max, 4); if (yield* ram(f, t, 14.5, null)) { yield 0; return; } gap(f, WG); yield .5; },
  *summon(f) { const w = .9, post = swing(f, 'summon', w); snd('skelRise', f, .9, .7); yield* aim(f, [], w, w, 3); const n = 3 - adds(f), D = doorsOf(f); for (let i = 0; i < n; i++) { const d = D[i % D.length], c = d ? { x: d.x, z: d.z } : G.level.near(f.tx, f.tz, 3, 6.5) || f; if (d) d.want = 1; K.spawn(i === 2 ? 'archer' : 'skel', c.x, c.z, { level: f.level, pack: f.pack, asleep: false, rise: !d, summoned: true }); } gap(f, WG); f.cd += .4; yield post; },
};
function* wdIntro(f) { yield* roar(f, 2, '#e6c27a'); free(f); f.script = ['sweep', 'doors']; f.cd = .5; }
function* wdChange(f) { f.doors = []; yield* roar(f, 1.8, '#ffcf7a'); snd('chain', f, 1, .6); for (let i = 0; i < 3; i++) { G.fx.burst('spark', f.x + rand(-.6, .6), rand(1, 2.4), f.z + rand(-.6, .6), { color: '#ffcf7a', scale: 1.2 }); snd('clang', f, .7, 1 + i * .2); yield .12; } free(f); f.script = ['doors', 'summon']; f.cd = .3; }
function* wdFall(f, dx, dz) { f.rig.play('stagger', { dur: 1.3, loop: true }); for (let i = 0; i < 6; i++) { yield .16; G.fx.burst('spark', f.x + rand(-.7, .7), rand(.8, 2.6), f.z + rand(-.7, .7), { color: '#ffcf7a', scale: 1.1 }); snd('clang', f, .7, .9 + i * .12); shine(f, '#e6c27a'); G.shake(.2); } f.rig.die(dx, dz, 3); snd('gate', f, 1, .6); G.fx.light(f.x, 1.6, f.z, { color: '#ffd58a', intensity: 40, dist: 14, life: 1.2 }); G.fx.beam(f.x, f.z, { color: '#ffd58a', height: 9, width: 1.4, life: 1.5 }); yield .55; G.fx.burst('slam', f.x, .1, f.z, { scale: 1.5 }); G.shake(.7); snd('slam', f, 1, .6); }

// ═════════════════════ 기억 속의 모르반 ═════════════════════
// 푸는 재미: 못 박는 박자. 쿵, 쿵, 쿵 세 번은 언제나 같은 간격이고 넷째 박자에는 망치가 박혀 크게 빈다.
const EG = [[1, 1.5], [.75, 1.15]], BEAT = [.84, .66], WOOD = '#ffb46a';
/** 박자 하나: 발밑 고리와 망치 소리. 세 번째일수록 높다 */
const tick = (f, i) => { snd('hammer', f, .9, [.8, .9, 1.02, .6][i]); G.fx.decal('ring', f.x, f.z, { size: 1.4 + i * .35, color: WOOD, life: .35 }); };
function* rest(f, t) { snd('clang', f, .8, .55); G.fx.burst('perfect', ...pt(f, 1.6, .6), { color: '#ffe08a', scale: 1 }); f.vuln = 1.8; f.rig.play('stuck', { dur: 1.1, loop: true }); G.ui?.number(f.x, f.h + .4, f.z, tr('넷째 박자'), 'info', '#ffe08a'); yield t; f.rig.stop(); f.vuln = 1; }
const nail = (x, z, r, sh = .45) => { quake(x, z, r, sh); G.fx.burst('spark', x, .3, z, { color: WOOD, scale: 1.2 }); };
const ec = {
  *nails(f) { const B = BEAT[f.phase - 1], sets = f.phase;
    for (let s = 0; s < sets; s++) { for (let i = 0; i < 3; i++) { const w = i || s ? B : 1.15; mark(f); if (i || s) tick(f, i); turn(f, facing(f), 12, .1); const len = clamp(f.d - .8, 1.4, 4.4), step = Math.max(0, Math.min(len - 1.4, reach(f.x, f.z, f.yaw, len, f.r) - .2)), p = ahead(f, step + 1.7), t = tele(f, 'circle', { x: p.x, z: p.z, r: 2.45, t: w, follow: false }); swing(f, 'slam', w); yield* till(f, w * .4); if (step > .1) yield* lunge(f, f.yaw, step, w - .02); yield* till(f, w); if (!i && !s) tick(f, 0); strike(t, 1, { knock: 6 }); nail(t.x, t.z, 2.45); } if (s < sets - 1) { f.vuln = 1.4; yield B; f.vuln = 1; } }
    gap(f, EG); yield* rest(f, f.phase > 1 ? 2.5 : 3);
  },
  *rings(f) { // 제자리 세 박자: 안쪽 → 가운데 → 바깥. 방금 친 자리로 한 걸음씩 들어간다
    const B = BEAT[f.phase - 1] + .1, R = [[0, 2.9], [2.9, 5.6], [5.6, 8.4]], A = f.phase > 1 && chance(.5) ? [2, 1, 0] : [0, 1, 2]; for (let i = 0; i < 3; i++) { const w = i ? B : 1.2, [a, b] = R[A[i]]; mark(f); if (i) tick(f, i); const t = a ? tele(f, 'ring', { w: a, r: b, t: w, follow: false }) : tele(f, 'circle', { r: b, t: w, follow: false }); swing(f, 'slam', w); yield* till(f, w); if (!i) tick(f, 0); strike(t, .95, { knock: 3 }); const n = a ? 8 : 3; for (let j = 0; j < n; j++) { const y = j / n * TAU + rand(.4), r = (a + b) / 2; G.fx.burst('dust', f.x + Math.sin(y) * r, .1, f.z + Math.cos(y) * r, { scale: 1.1 }); } G.fx.decal('ring', f.x, f.z, { size: b, color: WOOD, life: .4 }); nail(...pt2(f, 1.7), 1.6, .5); } gap(f, EG); yield* rest(f, 2.4);
  },
  *sweep(f) { mark(f); const w = [1, .86][f.phase - 1], t = tele(f, 'cone', { r: 4.7, arc: 1.12, t: w }), post = swing(f, 'atk', w); snd('growl', f, .5, .6); yield* aim(f, [t], w - .18, w * .5, 3.2); t.follow = false; yield* lunge(f, f.yaw, 1.1, w); strike(t, 1, { knock: 8 }); G.fx.slash({ x: f.x, y: 1.5, z: f.z, yaw: f.yaw, radius: 4.6, arc: 2.4, color: '#e08a4a', color2: '#ffe0b8', dur: .32, width: 1.7, intensity: 2.2 }); snd('heavy', f, 1, .75); G.shake(.3); gap(f, EG); yield post * .8; },
  *push(f) { // 어깨의 문짝을 앞세워 밀고 나온다
    mark(f); const w = 1.05, t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, 8, .5), w: 3.4, t: w }), post = swing(f, 'bash', w); snd('gate', f, .6, .8); yield* aimLine(f, t, w, w * .6, 8, 4); t.follow = false; let q = 0; yield* lunge(f, t.yaw, Math.max(.6, t.h - 1.4), w + .42, () => { if (!f.hitOnce && inside(t)) contact(f, 1.1, { knock: 13 }, .85); if ((q -= f.dt) < 0) { q = .07; G.fx.burst('dust', ...pt(f, 1.2, .1), { scale: 1 }); } }); snd('slam', f, .9, .9); G.shake(.4); gap(f, EG); yield post * .6 + .3;
  },
  *toss(f) { // 못 한 줌을 세 박자로 뿌린다. 부채 사이의 틈이 박자마다 반 칸씩 옮겨 간다
    const B = BEAT[f.phase - 1]; for (let i = 0; i < 3; i++) { const w = i ? B : 1, n = f.phase > 1 ? 6 : 5, arc = f.phase > 1 ? 1.8 : 1.6; mark(f); if (i) tick(f, i); const T0 = []; for (let j = 0; j < n; j++) T0.push(tele(f, 'line', { yaw: f.yaw + (j - (n - 1) / 2 + (i % 2 ? .5 : 0)) * arc / n, h: 9, w: .45, t: w, proj: true })); f.rig.play('summon', { dur: w / .5 }); yield* aim(f, T0, w, w * .7, 5); if (!i) tick(f, 0); for (const t of T0) shoot(f, 'knife', { x: f.x + Math.sin(t.yaw) * .9, y: 1.1, z: f.z + Math.cos(t.yaw) * .9, yaw: t.yaw, speed: 14, k: .6, r: .18, life: 1, scale: 1.3, color: '#ffc58a', pop: (x, y, z) => G.fx.burst('spark', x, y, z, { color: WOOD, scale: .5 }) }); snd('knife', f, .9, .7); } gap(f, EG); yield* rest(f, 2);
  },
};
function* ecIntro(f) { f.unstop = true; f.rig.play('roar', { dur: 2.2 }); for (let i = 0; i < 3; i++) { yield .55; tick(f, i); G.shake(.3); } yield .3; free(f); f.script = ['nails']; f.cd = .6; }   // 첫 박자를 들려준다
function* ecChange(f) { f.unstop = true; f.rig.play('stagger', { dur: 1.4, loop: true }); yield .7; f.rig.play('roar', { dur: 1.5 }); yield .5; G.audio?.play('bossRoar'); G.shake(1); G.fx.shock(f.x, 2, f.z, { radius: 9, strength: .9, life: .8 }); G.fx.decal('ring', f.x, f.z, { size: 10, color: WOOD, life: .9 }); for (let i = 0; i < 3; i++) { tick(f, i); yield .3; } free(f); f.script = ['nails', 'rings']; f.cd = .3; }
function* ecFall(f, dx, dz) { f.rig.play('stagger', { dur: 1.6, loop: true }); for (let i = 0; i < 3; i++) { yield .42; tick(f, i); G.fx.burst('souls', f.x, 1.6 + i * .3, f.z, { color: '#ffd9a8', scale: .9 }); } f.rig.die(dx, dz, 2); G.fx.light(f.x, 2, f.z, { color: '#ffd9a8', intensity: 34, dist: 13, life: 1.4 }); G.fx.beam(f.x, f.z, { color: '#ffd9a8', height: 10, width: 1.8, life: 1.8 }); yield .6; G.fx.burst('souls', f.x, 1, f.z, { color: '#ffe6c8', scale: 2 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.2 }); snd('hammer', f, 1, .5); G.shake(.5); }

export const CH3 = {
  self: BOSS_SELF,
  warden: { phases: [.5], poise: .18, near: 3, init(f) { f.doors = []; const q = lock(); q.kill(); }, wake: f => run(f, wdIntro(f)), hurt: bossHurt, tick: bossTick, change: wdChange, fall: wdFall, moves: {
    sweep: { w: d => d < 5 ? 3 : 0, go: wd.sweep }, shove: { w: d => d < 5.5 ? 1.8 : .3, go: f => wd.shove(f), cd: 5 }, turnkey: { w: d => d < 7 ? 2.2 : .6, go: wd.turnkey, cd: 9 }, locks: { w: d => d > 3.5 ? 2.6 : .8, go: wd.locks, cd: 7 }, doors: { w: () => 6, go: wd.doors, cd: 17, ok: f => doorsOf(f).length < 2 }, pass: { w: () => 5, go: wd.pass, cd: 4, ok: f => doorsOf(f).length > 1 }, charge: { w: d => d > 4 ? 3 : .6, go: wd.charge, cd: 6 }, summon: { phase: 2, w: () => 2.5, go: wd.summon, cd: 32, ok: f => adds(f) < 1 } } },
  echo: { phases: [.5], poise: .18, near: 3.6, wake: f => run(f, ecIntro(f)), hurt: bossHurt, tick: bossTick, change: ecChange, fall: ecFall, moves: {
    nails: { w: d => d < 7 ? 3.4 : 1.4, go: ec.nails, cd: 6 }, sweep: { w: d => d < 5.5 ? 2.6 : 0, go: ec.sweep }, push: { w: d => d > 4 ? 3 : 1.2, go: ec.push, cd: 5 }, toss: { w: d => d > 3.5 ? 2.6 : .8, go: ec.toss, cd: 9 }, rings: { w: () => 1.9, go: ec.rings, cd: 12 } } },
};
