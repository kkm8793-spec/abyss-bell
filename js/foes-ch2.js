// 2장 일반 적의 행동. 형식은 foes-ai.js와 같다.
// 몽유병자: 잠든 채 느릿느릿 헤맨다. 맞거나, 너무 가까이 가거나, 가까운 동료가 쓰러지는 소리가 나면 잠깐 폭주한 뒤 선 채로 다시 잠든다.
// 등불지기: 크게 휘는 느린 불덩이를 던지고, 떨어진 자리에 불씨가 남는다. 붙으면 등을 휘둘러 떼어 낸다.
import { G, chance, clamp, rand, wrap, yawTo } from './core.js';
import { addHaz, aim, go, hit, lunge, mark, orbit, reach, run, snd, strike, swing, takeToken, tele, till, turn } from './foes-kit.js';

const facing = f => yawTo(f.x, f.z, f.tx, f.tz), offYaw = f => Math.abs(wrap(facing(f) - f.yaw));
const seen = f => { const a = G.camera?.aspect || .5, dx = f.x - G.hero.x, dz = f.z - G.hero.z, u = Math.abs(dx - dz) * .7071, v = Math.abs(dx + dz) * .7071; return a < 1 ? u < 5.1 && v < 10.5 : u < 5.2 * a && v < 5.8; };
export const DREAM = '#9a8cff', AMBER = '#ffa53a';
const Q = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .5, size: .2, size1: 0, color: '#fff', intensity: 2, sprite: 'glow', grav: 0, drag: 0, add: 1 };
const dot = (x, y, z, o) => { Q.x = x; Q.y = y; Q.z = z; Q.vx = o.vx || 0; Q.vy = o.vy || 0; Q.vz = o.vz || 0; Q.life = o.life; Q.size = o.size; Q.size1 = o.size1 || 0; Q.color = o.color; Q.intensity = o.i ?? 2; Q.sprite = o.sprite || 'glow'; G.fx.spawn(Q); };

// ═══ 몽유병자 ═══
const RAGE = 5.2;
/** 소리: 가까이서 누가 쓰러지면 잠결에 놀란다 */
G.on('kill', d => { for (const f of G.foes) if (f.type === 'sleeper' && f !== d && !f.dead && f.awake && !(f.rage > 0) && G.time > (f.dull || 0) && Math.hypot(f.x - d.x, f.z - d.z) < 6.5) f.noise = G.time + rand(.12, .6); });
/** 움찔 놀라 폭주 시작. 고리가 뜨니 물러설 틈이 있다 */
function* startle(f) {
  f.noise = 0; const w = .58 * f.tk; f.rig.play('roar', { dur: w * 1.35 }); snd('wail', f, .45, rand(1.25, 1.45)); G.fx.decal('ring', f.x, f.z, { size: 1.7, color: DREAM, life: .45, intensity: 1.3 }); G.ui?.number(f.x, f.h + .25, f.z, '!', 'info', '#c9beff');
  while (f.actT < w) { turn(f, facing(f), 8, f.dt); yield 0; } f.rage = RAGE * rand(.85, 1.15); f.rig.aura(DREAM, 2); f.cd = Math.min(f.cd, .1); f.hitN = 0;
}
/** 다시 잠든다. 잠깐 무방비 */
function* doze(f) { f.rage = 0; calmAura(f); f.vuln = 1.25; f.rig.play('nod', { dur: 1.7 }); snd('wail', f, .16, .7); yield 1.5; f.vuln = 1; f.dull = G.time + .5; f.calmAt = G.time; f.cd = .4; }
const calmAura = f => { const c = f.elite.length ? { fire: '#ff6a1f', frost: '#7fd4ff', storm: '#c9a0ff', swift: '#ffe27a', ward: '#9dffb0', vamp: '#ff4468' }[f.elite[0]] : null; f.rig.aura(c); };
/** 달려들며 베개로 내리친다 */
function* smack(f) {
  const w = .6 * f.tk, t = tele(f, 'cone', { r: 2.3, arc: .75, t: w, small: true }), post = swing(f, 'atk', w); snd('growl', f, .3, 1.5); yield* aim(f, [t], w - .16, w * .55, 6); t.follow = false; f.armor = true; yield* lunge(f, f.yaw, 1.1, w); f.armor = false;
  strike(t, 1, { knock: 3, slow: .5 }); snd('swing2', f, .6, .8); const x = f.x + Math.sin(f.yaw) * 1.3, z = f.z + Math.cos(f.yaw) * 1.3; G.fx.burst('dust', x, .15, z, { scale: .6 }); feathers(x, .5, z, 6); f.cd = rand(.35, .7) * f.cdK; f.hitN = (f.hitN || 0) + 1; yield post * .55;
}
/** 껴안으려 덮친다. 빗나가면 앞으로 고꾸라져 틈이 난다 */
function* smother(f) {
  const w = .72 * f.tk, len = clamp(f.d - .4, 1.8, 3.6), t = tele(f, 'line', { h: len + .8, w: 1.2, t: w, small: true }), post = swing(f, 'atk2', w); yield* aim(f, [t], w - .12, w * .6, 5); t.follow = false; f.armor = true; yield* lunge(f, f.yaw, len, w + .1); f.armor = false;
  const r = strike(t, 1.1, { slow: 1.4 }); snd('swing', f, .5, .7); feathers(f.x, .9, f.z, 5); f.cd = rand(.5, .9) * f.cdK; if (r === 'miss' || r === 'dodge') { f.vuln = 1.2; yield post + .35; f.vuln = 1; } else yield post * .8;
}
function feathers(x, y, z, n) { for (let i = 0; i < n; i++) dot(x + rand(-.4, .4), y + rand(0, .5), z + rand(-.4, .4), { vx: rand(-1.4, 1.4), vy: rand(.6, 2), vz: rand(-1.4, 1.4), life: rand(.7, 1.4), size: .2, size1: .14, color: '#d8d4c4', i: .7, sprite: 'feather' }); }

// ═══ 등불지기 ═══
/** 떨어진 자리에 남는 불씨. 구르는 중에는 데지 않는다 */
export function ember(f, x, z, { r = .95, life = 2.8, k = .24 } = {}) {
  let t = 0, tick = 0; const d = G.fx.decal('fire', x, z, { size: r, color: '#ff8a2a', life: life + .1, fadeIn: .35 });
  return addHaz({ foe: f, type: 'fire', x, z, r, get hot() { return t > .45; }, update(dt) { t += dt; tick -= dt; const h = G.hero; if (t > .45 && tick <= 0 && h && !(h.inv > 0) && Math.hypot(h.x - x, h.z - z) < r && G.time > (h.burnAt || 0)) { tick = .5; h.burnAt = G.time + .45; hit(f, k, { x, z, element: 'fire', knock: 0, far: true }); } if (chance(dt * 5)) dot(x + rand(-r, r) * .7, .1, z + rand(-r, r) * .7, { vy: rand(.6, 1.4), life: .6, size: .12, color: '#ffb04a' }); return t < life; }, kill() { d?.kill?.(); } });
}
/** 크게 휘며 날아가는 불덩이. 처음에 옆으로 벌어졌다가 겨눈 자리로 감겨 든다. 겨눈 자리에는 붉은 원이 먼저 뜬다 */
export function curveBall(f, tx, tz, side, { x0 = f.x, z0 = f.z, y0 = 1.7, t: T1 = 1.5, r = 1.25, k = 1, bend = .55, color = AMBER, land } = {}) {
  const p = G.fx.prop('orb', { color, scale: .62 }), w = tele(f, 'circle', { x: tx, z: tz, r, t: T1, free: true, intensity: 1 }), dx = tx - x0, dz = tz - z0, L = Math.hypot(dx, dz) || 1, cx = (x0 + tx) / 2 + dz / L * side * L * bend, cz = (z0 + tz) / 2 - dx / L * side * L * bend; let t = 0, puff = 0; p.set(x0, y0, z0);
  return addHaz({ foe: f, type: 'lob', update(dt) {
    t += dt; const u = Math.min(1, t / T1), v = 1 - u, x = v * v * x0 + 2 * u * v * cx + u * u * tx, z = v * v * z0 + 2 * u * v * cz + u * u * tz, y = v * y0 + u * .25 + Math.sin(u * Math.PI) * .5; p.set(x, y, z, t * 4);
    if ((puff -= dt) <= 0) { puff = .04; dot(x + rand(-.08, .08), y, z + rand(-.08, .08), { vy: .5, life: .45, size: .34, color: chance(.5) ? '#ff7a1c' : '#ffc45a', sprite: 'flame' }); }
    if (u < 1) return true; strike(w, k, { far: true, element: 'fire', knock: 2 }); G.fx.burst('fireImpact', x, .3, z, { color, scale: .7 }); snd('fire', { x, z }, .5, 1.1); land?.(x, z); return false;
  }, kill() { p.kill(); if (t < T1) { w.dead = true; w.d?.kill?.(); } } });
}
const TP = { x: 0, y: 0, z: 0 };
function* fling(f) {
  const w = .95 * f.tk, post = swing(f, 'cast', w); G.fx.decal('rune', f.x, f.z, { size: 1, color: AMBER, life: w + .25, intensity: 1.1 }); snd('fire', f, .35, .7); f.rig.glow?.(AMBER, .6);
  yield* aim(f, [], w, w, 5); f.rig.glow?.(null); if (f.lost) return; f.rig.tip(TP); const y0 = TP.y || 1.7, x0 = TP.y ? TP.x : f.x, z0 = TP.y ? TP.z : f.z, h = G.hero, el = f.elite.length > 0, D = Math.hypot(h.x - x0, h.z - z0), T1 = clamp(.75 + D * .11, 1.05, 1.7);
  // 걷는 쪽을 조금 앞질러 던진다. 멈추거나 방향을 틀면 빗나간다
  const vx = (h.x - (f.hx ?? h.x)) / Math.max(.05, G.time - (f.ht ?? G.time)), vz = (h.z - (f.hz ?? h.z)) / Math.max(.05, G.time - (f.ht ?? G.time)), s = Math.hypot(vx, vz), q = s > .5 && s < 9 ? .42 : 0, c = G.level.clamp(h.x + vx * q, h.z + vz * q, h.x, h.z, .2), S = (f.side = -f.side);
  const drop = (x, z) => ember(f, x, z); curveBall(f, c.x, c.z, S, { x0, z0, y0, t: T1, land: drop }); if (el || f.level >= 14 && chance(.4)) curveBall(f, h.x, h.z, -S, { x0, z0, y0, t: T1 + .35, land: drop }); snd('boltFire', f, .5, .8);
  f.cd = rand(2, 3.2) * f.cdK; f.move = rand(.7, 1.3); yield post * .8;
}
/** 붙은 상대를 등으로 후려친다. 바닥에 불씨 셋 */
function* shoo(f) {
  const w = .72 * f.tk, t = tele(f, 'cone', { r: 2.7, arc: 1.15, t: w, small: true }), post = swing(f, 'atk', w); yield* aim(f, [t], w, w * .5, 5); strike(t, .9, { knock: 6, element: 'fire' }); snd('swing', f, .7, .75); snd('fire', f, .35);
  G.fx.slash({ x: f.x, y: .8, z: f.z, yaw: f.yaw, radius: 2.6, arc: 2.3, color: '#ff8a2a', color2: '#ffe0a0', dur: .26, width: .9, intensity: 2.2 }); for (let i = -1; i < 2; i++) { const a = f.yaw + i * .75, r = Math.min(2, reach(f.x, f.z, a, 2, .1)); ember(f, f.x + Math.sin(a) * r, f.z + Math.cos(a) * r, { r: .6, life: 1.8, k: .18 }); }
  f.shooCd = G.time + rand(3, 4.5); f.cd = Math.max(f.cd, .6); f.move = 1.3; yield post * .7;
}
/** 깜빡 존다. 다가갈 기회 */
function* nod(f) { f.nodCd = G.time + rand(8, 13); f.vuln = 1.3; f.rig.play('nod', { dur: 1.8 }); yield 1.5; f.vuln = 1; f.cd = Math.max(f.cd, .3); }

export const AI2 = {
  sleeper: { range: 2.3, poise: 0, think(f, dt, d) {
    f.calmAt ??= G.time;
    if (!(f.rage > 0)) {
      const hurt = f.hurtAt > f.calmAt, noise = f.noise && G.time > f.noise; if (hurt || noise || (d < 2.1 && f.los)) { f.calmAt = G.time; return run(f, startle(f)); }
      // 꿈길을 걷는다: 멈췄다가, 영웅 쪽으로 조금 기운 아무 데로나 비틀비틀
      f.wanT = (f.wanT ?? 0) - dt; if (f.wanT <= 0) { f.wanT = rand(1.4, 3.4); f.still = chance(.25); f.wan = facing(f) + rand(-1.25, 1.25); } if (f.still) return; const y = f.wan + Math.sin(f.age * 1.3) * .5; if (!f.los && d > 6) go(f, f.tx, f.tz, f.speed * .5); else { const sp = f.speed * .42 * f.slowK * (.7 + .3 * Math.sin(f.age * 2.1)); f.wx = Math.sin(y) * sp; f.wz = Math.cos(y) * sp; if (G.level.blocked(f.x + Math.sin(y) * (f.r + .5), f.z + Math.cos(y) * (f.r + .5), .3)) f.wanT = Math.min(f.wanT, .05); } turn(f, Math.atan2(f.wx, f.wz), 1.8, dt); return;
    }
    f.rage -= dt; if (chance(dt * 7)) dot(f.x + rand(-.3, .3), rand(1, f.h), f.z + rand(-.3, .3), { vy: .5, life: .6, size: .2, color: DREAM, i: 1.6 }); if (f.rage <= 0 || f.hitN >= 4) return run(f, doze(f));
    if (f.cd <= 0 && f.los && !f.lost && offYaw(f) < .7) { if (d > 2.2 && d < 4 && chance(dt * 2.2) && takeToken(f)) return run(f, smother(f)); if (d < 2.3 && takeToken(f)) return run(f, smack(f)); }
    const sp = f.speed * 2.35; if (d > 1.6 || !f.los) go(f, f.tx, f.tz, sp); else orbit(f, 1.5, sp * .3); f.wx += Math.cos(f.age * 7) * .5; f.wz += Math.sin(f.age * 6) * .5; turn(f, f.los && d < 5 ? facing(f) : Math.atan2(f.wx, f.wz), 8, dt);
  } },
  lampman: { range: 9, poise: 0, pool: 'ranged', think(f, dt, d) {
    const h = G.hero; if (G.time - (f.ht ?? -9) > .3) { f.hx = h.x; f.hz = h.z; f.ht = G.time; } f.nodCd ??= G.time + rand(4, 9);
    if (d < 2.5 && f.los && !f.lost && G.time > (f.shooCd || 0) && offYaw(f) < 1) return run(f, shoo(f)); const on = seen(f);
    if (f.move > 0) { f.move -= dt; orbit(f, 6.5, f.speed * .8); if (f.los && d < 11) turn(f, facing(f), 6, dt); return; }
    if (on && f.cd <= 0 && f.los && !f.lost && d < 9.5 && offYaw(f) < .6 && takeToken(f, 'ranged')) return run(f, fling(f)); if (G.time > f.nodCd && f.cd > .8 && d > 4) return run(f, nod(f));
    if (!f.los || d > 8.5 || !on && d > 3.5) go(f, f.tx, f.tz, f.speed); else orbit(f, 6.8, f.speed * (d < 4.5 ? 1 : .3)); if (f.los && d < 11) turn(f, facing(f), 6, dt); else if (f.wx || f.wz) turn(f, Math.atan2(f.wx, f.wz), 7, dt);
  } },
};
void mark; void till;
