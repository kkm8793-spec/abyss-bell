// 일반 적의 행동. AI[type] = {range 공격 거리, poise 버티는 힘(0 약함·1 무거운 공격에만·2 누적), pool 공격 차례 종류, think(f,dt,d)}
// think는 f.wx/wz(걷는 속도)를 정하고, 때가 되면 run(f, 대본)을 시작한다.
import { tr } from './lang.js';
import { G, chance, clamp, rand, wrap, yawTo } from './core.js';
import { RED, addHaz, ahead, aim, blast, contact, go, hit, inside, lunge, mark, orbit, reach, run, shoot, snd, strike, swing, takeToken, tele, till, turn } from './foes-kit.js';

const PALE = '#ffd9c2', DARK = '#ff2f62';
const facing = f => yawTo(f.x, f.z, f.tx, f.tz);
const offYaw = f => Math.abs(wrap(facing(f) - f.yaw));
/** 공격 차례가 온 근접 적은 붙고, 아닌 적은 거리를 두고 맴돈다 */
function press(f, d, dt, reachD, sp = f.speed) {
  if (f.engaged || f.solo) { if (d > reachD || !f.los) go(f, f.tx, f.tz, d > 8 ? sp * 1.15 : sp); else if (d < f.r + .7) orbit(f, f.r + 1.2, sp * .4); else orbit(f, reachD * .85, sp * .28); }
  else if (!f.los || d > f.hover + 1) go(f, f.tx, f.tz, sp); else orbit(f, f.hover, sp * .5);
  look(f, d, dt);
}
function look(f, d, dt, rate = 5) { if (f.los && d < 11) turn(f, facing(f), rate, dt); else if (f.wx || f.wz) turn(f, Math.atan2(f.wx, f.wz), rate + 2, dt); }
const ready = (f, d, r) => f.cd <= 0 && f.los && d < r && !f.lost;
/** 화면 안에 있는가. 원거리 공격과 긴 돌진은 보이는 자리에서만 시작한다(세로 화면은 좌우 약 5.5m) */
const seen = f => { const a = G.camera?.aspect || .5, dx = f.x - G.hero.x, dz = f.z - G.hero.z, u = Math.abs(dx - dz) * .7071, v = Math.abs(dx + dz) * .7071; return a < 1 ? u < 5.1 && v < 10.5 : u < 5.2 * a && v < 5.8; };
const rest = (f, a, b) => { f.cd = rand(a, b) * f.cdK; };
const slashFx = (f, r, half, o = {}) => G.fx.slash({ x: f.x, y: o.y ?? f.h * .6, z: f.z, yaw: f.yaw, radius: r, arc: half * 2, color: o.color || '#ff5a3a', color2: o.color2 || PALE, dur: o.dur || .22, width: o.width || .8, reverse: !!o.reverse, tilt: o.tilt || 0, intensity: o.intensity || 2.2 });

// ── 썩은 순례자 ── 느리게 비틀거리다 팔을 길게 뻗어 덮친다
function* grab(f) {
  const w = 1 * f.tk, t = tele(f, 'line', { h: 3, w: 1.4, t: w, small: true }), post = swing(f, 'atk', w); snd('growl', f, .35, rand(.75, .95));
  yield* aim(f, [t], w - .2, w * .55, 2.6); t.follow = false; f.armor = true; yield* lunge(f, f.yaw, 1.25, w); f.armor = false;
  strike(t, 1, { slow: .7, knock: 1 }); snd('swing', f, .5, .7); G.fx.burst('dust', f.x, .1, f.z, { scale: .5 }); rest(f, 1.5, 2.8); yield post * .8;
}
// ── 해골 파수병 ── 한 바퀴 돌며 틈을 보다가 빠르게 벤다. 정면 공격을 방패로 막기도 한다
function* slash(f) {
  let w = .62 * f.tk, t = tele(f, 'cone', { r: 2.45, arc: .8, t: w, small: true }), post = swing(f, 'atk', w);
  yield* aim(f, [t], w - .14, w * .5, 5); t.follow = false; yield* lunge(f, f.yaw, .45, w); strike(t); slashFx(f, 2.3, .85); snd('swing', f, .7);
  if (chance(.35) && !f.lost) {
    yield post * .3; mark(f); w = .58 * f.tk; turn(f, facing(f), 12, .1); t = tele(f, 'cone', { r: 2.7, arc: .8, t: w, small: true }); post = swing(f, 'atk2', w); yield* aim(f, [t], w - .14, w * .4, 5); t.follow = false; yield* lunge(f, f.yaw, .7, w); strike(t, 1.1); slashFx(f, 2.6, .85, { reverse: true }); snd('swing', f, .7, 1.1);
  }
  rest(f, 1.3, 2.5); f.circle = rand(.5, 1.4); yield post * .75;
}
export function guardUp(f) { f.guardT = 1.25; f.guardCd = G.time + rand(4, 7); f.rig.play(f.rig.clips?.includes?.('guard') ? 'guard' : 'atk2', { dur: f.rig.clips?.includes?.('guard') ? 1.3 : 7 }); snd('hitBone', f, .5, 1.3); }
export function guardBreak(f) { f.guardT = 0; G.ui?.number(f.x, f.h + .5, f.z, tr('방패 깨짐'), 'info'); G.fx.burst('bone', f.x, 1.1, f.z, { scale: 1.2 }); snd('shatter', f, .7, .8); f.dazeNow?.(1.3); }
// ── 해골 궁수 ── 6~8m를 지키며 붉은 선으로 겨눈 뒤 쏜다. 쏘고 나면 자리를 옮긴다
function* volley(f) {
  const w = 1 * f.tk, n = f.elite.length || f.level >= 12 ? 3 : 1, T = []; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .24; T.push(tele(f, 'line', { yaw: f.yaw + a, h: reach(f.x, f.z, f.yaw + a, 12, .1), w: .5, t: w, proj: true, intensity: .85, small: true })); }
  const post = swing(f, 'shoot', w); yield* aim(f, T, w - .36, w - .36, 7); for (const t of T) t.follow = false; yield* till(f, w);
  snd('bow', f, .8); for (const t of T) arrow(f, t.yaw); rest(f, 1.7, 2.9); f.side = chance(.5) ? 1 : -1; f.move = rand(.9, 1.6); yield post * .7;
}
const TIP = { x: 0, y: 0, z: 0 };
function arrow(f, yaw) { shoot(f, 'arrow', { x: f.x + Math.sin(yaw) * .7, z: f.z + Math.cos(yaw) * .7, y: 1.25, yaw, speed: 16, r: .14, life: .85, color: '#ff8a5a', hit: { knock: 2 }, trail: spark, pop: (x, y, z, h) => { if (!h) { G.fx.burst('spark', x, y, z, { scale: .4 }); } snd('arrowHit', { x, z }, .5); } }); }
const P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .25, size: .12, size1: 0, color: RED, intensity: 2.5, sprite: 'glow', add: 1 };
function spark(x, y, z) { P.x = x; P.y = y; P.z = z; P.life = .22; P.size = .13; P.color = '#ff6a3a'; G.fx.spawn(P); }
function orbTrail(x, y, z) { P.x = x + rand(-.1, .1); P.y = y + rand(-.1, .1); P.z = z + rand(-.1, .1); P.life = .5; P.size = .26; P.color = DARK; G.fx.spawn(P); }
function* hopBack(f) { const y = facing(f) + Math.PI; f.rig.play('hurt', { dur: .4 }); f.hopCd = G.time + 4; yield* lunge(f, y + rand(-.5, .5), 3.2, .3, k => { f.y = Math.sin(k * Math.PI) * .5; }); f.y = 0; f.cd = Math.min(f.cd, .5); yield .08; }
// ── 굶주린 사냥개 ── 무리로 둘러싸고 돌다가 한 마리씩 직선으로 뛰어든다
function* pounce(f) {
  const w = .66 * f.tk, len = clamp(Math.hypot(f.tx - f.x, f.tz - f.z) + 1.7, 3.4, 6), t = tele(f, 'line', { h: len + .3, w: 1.1, t: w, small: true }), post = swing(f, 'atk', w); snd('growl', f, .7, 1.2);
  yield* aim(f, [t], w, w * .6, 6); t.follow = false; const s = t; yield* lunge(f, f.yaw, len, w + len / 14, k => { f.y = Math.sin(k * Math.PI) * .75; if (!f.hitOnce && inside(s)) contact(f, 1, { knock: 2 }, .42); });
  f.y = 0; G.fx.burst('dust', f.x, .1, f.z, { scale: .5 }); rest(f, 1.6, 3); f.side = -f.side; f.move = rand(.7, 1.3); yield Math.max(.12, post - len / 14) * .6;
}
// ── 침묵의 사제 ── 느린 추적 구슬, 발밑 폭발, 가까이 붙으면 순간이동
function* orbs(f) {
  const w = .75 * f.tk, post = swing(f, 'cast', w); G.fx.decal('rune', f.x, f.z, { size: 1.1, color: DARK, life: w + .3, intensity: 1.4 }); snd('castDark', f, .6);
  yield* aim(f, [], w, w, 5); const n = f.elite.length ? 3 : 1; for (let i = 0; i < n; i++) shoot(f, 'orb', { x: f.x, z: f.z, y: 1.3, yaw: f.yaw + (i - (n - 1) / 2) * .7, speed: 4.3, homing: 1.25, homeT: 3.6, life: 5, r: .24, bob: true, color: DARK, scale: .55, trail: orbTrail, hit: { element: 'shadow', knock: 1 }, pop: (x, y, z) => { G.fx.burst('arcane', x, y, z, { color: DARK, scale: .6 }); snd('orbHit', { x, z }, .6); } });
  rest(f, 2, 3.2); yield post;
}
function* doom(f) {
  const w = .5 * f.tk, post = swing(f, 'cast', w); snd('castDark', f, .7, .8); yield* aim(f, [], w, w, 5); const h = G.hero; if (f.lost) return;
  const n = f.elite.length ? 3 : 1; for (let i = 0; i < n; i++) { const a = rand(6.28), q = i ? 3 : 0; doomAt(f, h.x + Math.sin(a) * q, h.z + Math.cos(a) * q, 1.05 + i * .25); }
  rest(f, 2.4, 3.6); yield post;
}
function doomAt(f, x, z, t) { blast(f, x, z, { r: 1.9, t, k: 1.25, hit: { element: 'shadow' }, boom: (x, z) => { G.fx.burst('explosion', x, .4, z, { color: DARK, scale: .7 }); G.fx.decal('scorch', x, z, { size: 1.8, life: 4 }); G.fx.light(x, 1.4, z, { color: DARK, intensity: 14, dist: 6, life: .25 }); snd('orbHit', { x, z }, .8, .7); } }); }
function* blink(f) {
  f.blinkCd = G.time + rand(5, 7); f.rig.play('cast', { dur: .5 }); yield .26; G.fx.burst('shadowPuff', f.x, 1, f.z, { color: DARK }); snd('blink', f, .6, .8); f.vanish = f.hidden = true; yield .22;
  let p = null; for (let i = 0; i < 6 && !p; i++) { const q = G.level.near(f.x, f.z, 3.5, 7.5); if (q && Math.hypot(q.x - f.tx, q.z - f.tz) > 5 && G.level.los(q.x, q.z, f.tx, f.tz)) p = q; } if (p) { f.x = p.x; f.z = p.z; f.yaw = facing(f); }
  f.vanish = f.hidden = false; G.fx.burst('shadowPuff', f.x, 1, f.z, { color: DARK }); f.cd = Math.min(f.cd, .4); yield .15;
}
// ── 부푼 시체 ── 달려와 부풀어 터진다. 죽여도 잠시 뒤 터져서 다른 적까지 날린다
function* swell(f) {
  const w = 1.15 * f.tk; f.armor = true; tele(f, 'circle', { r: 3.1, t: w }); swing(f, 'atk', w); snd('bloat', f, .9); yield* till(f, w, () => { f.rig.tint('#ff5a2a', clamp(f.actT / w, 0, 1) * .7); }); f.popNow?.();
}
// ── 흐느끼는 망령 ── 반투명해져 빠르게 스며든 뒤, 모습을 드러내고 할퀸다
function* phase(f) {
  f.ghostT = 1; f.rig.alpha(.24); snd('wail', f, .5, rand(.9, 1.1)); G.fx.burst('shadowPuff', f.x, 1, f.z, { color: '#9fb8d8', scale: .7 }); const end = rand(1.1, 1.9), a = rand(1.6, 2.6) * f.side;
  while (f.actT < end) { // 영웅의 옆·뒤로 돌아 들어간다
    const h = G.hero, d = Math.hypot(h.x - f.x, h.z - f.z), an = yawTo(f.tx, f.tz, f.x, f.z) + (d < 6 ? a * .35 : 0); if (f.los && d < 7) { const gx = f.tx + Math.sin(an) * 1.7, gz = f.tz + Math.cos(an) * 1.7; go(f, gx, gz, f.speed * 1.75); } else go(f, f.tx, f.tz, f.speed * 1.75);
    f.wx += Math.cos(f.actT * 9) * .8; f.wz += Math.sin(f.actT * 9) * .8; turn(f, facing(f), 9, f.dt); if (d < 2 && f.actT > .7) break; yield 0;
  }
  f.wx = f.wz = 0; f.ghostT = 0; f.rig.alpha(1); f.cd = Math.min(f.cd, .1); yield .12;
}
function* claw(f) {
  const w = .68 * f.tk, t = tele(f, 'cone', { r: 2.5, arc: .85, t: w, small: true }), post = swing(f, 'atk', w); snd('wail', f, .35, 1.4); yield* aim(f, [t], w - .16, w * .5, 6); t.follow = false; yield* lunge(f, f.yaw, .8, w);
  strike(t, 1, { slow: 1.4, element: 'shadow' }); slashFx(f, 2.4, .9, { color: '#ff4a6a', color2: '#dfe8ff' }); snd('swing2', f, .7); rest(f, 1.3, 2.2); f.phaseCd = G.time + rand(.4, 1.2); yield post * .75;
}
// ── 도살꾼 ── 크고 느린 큰칼. 돌진이 벽에 박히면 스스로 기절한다
function* cleave(f) {
  const w = .98 * f.tk; let t = tele(f, 'cone', { r: 3.7, arc: 1, t: w }), post = swing(f, 'atk', w); f.armor = true; snd('bruteRoar', f, .5, 1.2); yield* aim(f, [t], w - .2, w * .5, 2.6); t.follow = false; yield* lunge(f, f.yaw, .8, w);
  strike(t, 1, { knock: 7 }); slashFx(f, 3.6, 1.05, { width: 1.3, dur: .28 }); snd('heavy', f, .9, .85); G.shake(.18);
  if (f.hp < f.maxHp * .5 && !f.lost) { yield post * .35; mark(f); const v = .85 * f.tk; t = tele(f, 'cone', { r: 4, arc: 1, t: v }); post = swing(f, 'atk2', v); yield* aim(f, [t], v - .2, v * .5, 3); t.follow = false; yield* lunge(f, f.yaw, 1.2, v); strike(t, 1.05, { knock: 7 }); slashFx(f, 3.9, 1.05, { width: 1.3, reverse: true, dur: .28 }); snd('heavy', f, .9); G.shake(.2); }
  f.armor = false; rest(f, 1.3, 2.2); yield post;
}
function* pound(f) {
  const w = 1.1 * f.tk, p = ahead(f, 2.2), t = tele(f, 'circle', { x: p.x, z: p.z, r: 2.7, t: w }), post = swing(f, 'atk2', w); f.armor = true; yield* aim(f, [t], w, w * .5, 2.6);
  strike(t, 1.15, { knock: 8 }); G.fx.burst('slam', t.x, .1, t.z, { scale: 1 }); G.fx.decal('ring', t.x, t.z, { size: 3, color: '#ff7a4a', life: .4 }); G.fx.decal('crack', t.x, t.z, { size: 2.3, life: 4, color: '#c8622e', intensity: .8 }); snd('slam', f, .9); G.shake(.4); f.armor = false; rest(f, 1.5, 2.4); yield post * 1.1;
}
function* bull(f) {
  const w = 1 * f.tk; let len = reach(f.x, f.z, f.yaw, 11, f.r); const t = tele(f, 'line', { h: len + f.r, w: 2, t: w }); f.armor = true; swing(f, 'roar', w * .8); snd('bruteRoar', f, .9);
  while (f.actT < w - 1e-5) { if (f.actT < w * .6) { const b = f.yaw; turn(f, facing(f), 2.8, f.dt); if (b !== f.yaw) { t.yaw = f.yaw; const n = reach(f.x, f.z, f.yaw, 11, f.r); if (Math.abs(n - len) > .3) { len = n; t.h = len + f.r; t.d?.set?.({ h: t.h }); } t.dirty = true; } } if (chance(.2)) G.fx.burst('dust', f.x, .1, f.z, { scale: .4 }); yield 0; }
  t.follow = false; f.rig.play('atk', { dur: 2.2 }); let q = 0; const wall = yield* lunge(f, t.yaw, 11, w + 11 / 11.5, () => { contact(f, 1.25, { knock: 9 }, .5); if ((q -= f.dt) < 0) { q = .1; G.fx.burst('dust', f.x, .1, f.z, { scale: .6 }); snd('step', f, .7, .6); } });
  f.armor = false; rest(f, 1.6, 2.6);
  if (wall) { G.fx.burst('slam', f.x + Math.sin(t.yaw) * f.r, .8, f.z + Math.cos(t.yaw) * f.r); snd('slam', f, 1, .8); G.shake(.5); f.vuln = 1.4; f.rig.play('stun', { dur: 1, loop: true }); yield 2.1; f.rig.stop(); } else yield .7;
}

/** 잠깐 옮겨 다니기. true면 아직 움직이는 중 */
function shuffle(f, dt, d, want, sp) { if (f.move > 0) { f.move -= dt; orbit(f, want, sp); look(f, d, dt, 7); return true; } return false; }

export const AI = {
  zombie: { range: 2.5, poise: 0, think(f, dt, d) { f.sway = (f.sway || rand(9)) + dt; if (ready(f, d, 2.5) && offYaw(f) < .7 && takeToken(f)) return run(f, grab(f)); press(f, d, dt, 1.7, f.speed * (.8 + .35 * Math.sin(f.sway * 2.4))); } },
  skel: { range: 2.4, poise: 0, think(f, dt, d) {
    if (f.guardT > 0) { f.guardT -= dt; orbit(f, 2, f.speed * .25); look(f, d, dt, 8); if (f.guardT <= 0) f.rig.stop(); return; }
    if (f.circle > 0 && d < 4 && f.los) { f.circle -= dt; orbit(f, 2.7, f.speed * .7); look(f, d, dt, 7); return; } if (ready(f, d, 2.45) && offYaw(f) < .6 && takeToken(f)) return run(f, slash(f)); press(f, d, dt, 1.8); } },
  archer: { range: 9, poise: 0, pool: 'ranged', think(f, dt, d) {
    if (d < 2.6 && f.los && G.time > (f.hopCd || 0)) return run(f, hopBack(f)); if (shuffle(f, dt, d, 7, f.speed)) return; const on = seen(f); if (on && ready(f, d, 9.5) && offYaw(f) < .5 && takeToken(f, 'ranged')) return run(f, volley(f));
    if (!f.los || d > 8.5 || !on && d > 3.5) go(f, f.tx, f.tz, f.speed); else orbit(f, 7, f.speed * (d < 5 ? 1 : .4)); look(f, d, dt, 7); } },
  hound: { range: 5, poise: 0, think(f, dt, d) {
    if (f.move > 0) { f.move -= dt; orbit(f, 4.8, f.speed); if (d < 4) look(f, 99, dt, 9); else look(f, d, dt, 8); return; }
    if (ready(f, d, 5.2) && d > 1.2 && offYaw(f) < .5 && takeToken(f)) return run(f, pounce(f)); if (!f.los || d > 6.5) { go(f, f.tx, f.tz, f.speed); look(f, d > 6.5 ? 99 : d, dt, 8); } else { orbit(f, 4.3, f.speed * .55); look(f, d, dt, 8); } } },
  cultist: { range: 9.5, poise: 0, pool: 'ranged', think(f, dt, d) {
    if (d < 3 && f.los && G.time > (f.blinkCd || 0)) return run(f, blink(f)); const on = seen(f); if (on && ready(f, d, 9.5) && takeToken(f, 'ranged')) return run(f, (f.alt = !f.alt) ? orbs(f) : doom(f));
    if (!f.los || d > 8.5 || !on && d > 3.5) go(f, f.tx, f.tz, f.speed); else orbit(f, 7.2, f.speed * (d < 5 ? 1 : .35)); look(f, d, dt, 6); } },
  bloater: { range: 2, poise: 1, think(f, dt, d) { if (f.los && d < 1.9 && !f.lost) return run(f, swell(f)); go(f, f.tx, f.tz, f.speed * (d < 7 && f.los ? 1.75 : 1)); look(f, d, dt, 4); } },
  wraith: { range: 2.4, poise: 0, think(f, dt, d) { if (ready(f, d, 2.4) && offYaw(f) < .7 && takeToken(f)) return run(f, claw(f)); if (G.time > (f.phaseCd || 0) && d < 11 && (f.engaged || f.solo) && !f.lost) { f.phaseCd = G.time + rand(3.5, 5); return run(f, phase(f)); } press(f, d, dt, 1.8); f.wx += Math.cos(f.age * 2.2) * .3; f.wz += Math.sin(f.age * 2.7) * .3; } },
  brute: { range: 4, poise: 2, think(f, dt, d) {
    if (f.cd <= 0 && f.los && !f.lost) { if (d > 4.2 && d < 10.5 && G.time > (f.bullCd || 0) && offYaw(f) < .4 && seen(f) && takeToken(f)) { f.bullCd = G.time + rand(6, 9); return run(f, bull(f)); } if (d < 3.6 && offYaw(f) < .7 && takeToken(f)) return run(f, chance(.42) ? pound(f) : cleave(f)); }
    press(f, d, dt, 2.5); } },
};

// ── 정예 속성 ──
export function affixTick(f, dt) {
  const A = f.aff; f.affT -= dt;
  if (A.fire) { f.fireD = (f.fireD || 0) + Math.hypot(f.mvx, f.mvz) * dt; if (f.fireD > 1.1) { f.fireD = 0; flameAt(f, f.x, f.z); } if (chance(dt * 7)) { P.x = f.x + rand(-.4, .4); P.y = rand(.2, f.h); P.z = f.z + rand(-.4, .4); P.life = .5; P.size = .3; P.color = '#ff6a1f'; G.fx.spawn(P); } }
  if (A.ward && f.shield < f.shieldMax && G.time - f.hurtAt > 5) { const b = f.shield; f.shield = Math.min(f.shieldMax, f.shield + f.shieldMax * dt * .8); if (b <= 0) { G.fx.burst('shield', f.x, f.h * .6, f.z, { color: '#9dffb0' }); G.ui?.number(f.x, f.h + .3, f.z, tr('수호'), 'info', '#9dffb0'); } }
  if (f.affT <= 0 && !f.lost && f.d < 9 && f.los) { f.affT = rand(4.5, 6.5); if (A.storm) storm(f); if (A.frost) blast(f, f.x, f.z, { r: 3, t: .95, k: .6, hit: { element: 'ice', slow: 2 }, boom: (x, z) => { G.fx.burst('iceBurst', x, .3, z); G.fx.decal('frost', x, z, { size: 3, life: 3 }); snd('freeze', { x, z }, .7); } }); }
}
function storm(f) { // 세 갈래 번개. 붉은 선이 먼저 보인다
  const a0 = facing(f) + rand(-.3, .3), n = 5; snd('chain', f, .5, 1.3); for (let i = 0; i < n; i++) { const yaw = a0 + i * Math.PI * 2 / n, len = reach(f.x, f.z, yaw, 6.5, .1), x = f.x, z = f.z, t = tele(f, 'line', { yaw, h: len, w: .7, t: .85, free: true }); let q = 0;
    addHaz({ foe: f, type: 'blast', update(dt) { q += dt; if (q < .85) return true; strike(t, .7, { element: 'light', x, z, far: true }); G.fx.lightning({ x, y: .8, z }, { x: x + Math.sin(yaw) * len, y: .3, z: z + Math.cos(yaw) * len }, { color: '#c9a0ff', width: .2, life: .22, branches: 1 }); if (!i) snd('zap', f, .8); return false; }, kill() { if (q < .85) { t.dead = true; t.d?.kill?.(); } } }); }
}
function flameAt(f, x, z) { // 지나간 자리의 불. 잠깐 뒤부터 뜨겁고, 구르는 중에는 데지 않는다(공짜 간파 방지)
  let t = 0, tick = 0; const d = G.fx.decal('fire', x, z, { size: .85, color: '#ff6a1f', life: 3.4, fadeIn: .4 });
  addHaz({ foe: f, type: 'fire', x, z, r: .85, get hot() { return t > .5; }, update(dt) { t += dt; tick -= dt; const h = G.hero; if (t > .5 && tick <= 0 && h && !(h.inv > 0) && Math.hypot(h.x - x, h.z - z) < .85 && G.time > (h.burnAt || 0)) { tick = .5; h.burnAt = G.time + .45; hit(f, .22, { x, z, element: 'fire', knock: 0, far: true }); } return t < 3.3; }, kill() { d?.kill?.(); } });
}
