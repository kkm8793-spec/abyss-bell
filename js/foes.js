// 적: 생성, 매 프레임 갱신(깨어남·길찾기·공격 차례·밀려남·경직), 정예, 죽음. 행동 대본은 foes-ai.js, 보스는 foes-boss.js
import { tr, wa } from './lang.js';
import { G, chance, clamp, damp, rand } from './core.js';
import { AFFIXES, FOES, SCALE, riseOf } from './data.js';
import { hurtFoe, tickStatus } from './combat.js';
import { createRig } from './model.js';
import { K, addHaz, clearHaz, dropRings, go, run, snd, stepAct, stopAct, strike, tele, turn, updateHaz } from './foes-kit.js';
import { AI, affixTick, guardBreak, guardUp } from './foes-ai.js';
import { BOSS, bossDeath, bossInit } from './foes-boss.js';
import './registry.js';

/** 실제 영웅(player.js)의 화력에 맞춘 체력 배율. data.js의 hp에 곱한다(시험: test/foes_test.mjs only=real) */
export const HPK = { zombie: 2.6, skel: 2.5, archer: 2.3, hound: 2.2, cultist: 2.4, bloater: 2, wraith: 2.4, brute: 2.4, digger: 4, ringer: 2.9, prior: 3.6, embalm: 3.6, sleeper: 2.5, lampman: 2.4, lamp: 3.3, bather: 3, sleep: 3, warden: 3.4, echo: 3.4, self: 2.7 };
const TALL = { zombie: 1.75, skel: 1.8, archer: 1.78, hound: 1.05, cultist: 1.9, bloater: 1.8, wraith: 2, brute: 2.7, digger: 3, ringer: 4, prior: 2.7, embalm: 2.8, sleeper: 1.8, lampman: 1.9, lamp: 2.8, bather: 3, sleep: 3.6, warden: 3, echo: 3.8, self: 1.9 };
const GORE = { zombie: 'blood', hound: 'blood', bloater: 'blood', brute: 'blood', cultist: 'blood', digger: 'blood', skel: 'bone', archer: 'bone', wraith: 'souls', ringer: 'spark', prior: 'blood', embalm: 'blood', sleeper: 'blood', lampman: 'blood', lamp: 'blood', bather: 'blood', sleep: 'souls', warden: 'spark', echo: 'souls', self: 'blood' };
const ELEMC = { fire: '#ff7a22', ice: '#8fdcff', light: '#b9a2ff', shadow: '#3df0c4', blood: '#ff2f3d', holy: '#ffe08a' };
const corpses = [], pose = { x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, look: null }, lookAt = { x: 0, y: 1.4, z: 0 }; let sortT = 0, awakeN = 0;
export const eliteName = (type, elite) => { const n = elite.map(a => AFFIXES[a].name); return tr`${n.length > 1 ? n.slice(0, -1).map(wa).join(' ') + ' ' + n[n.length - 1] : n[0]}의 ${FOES[type].name}`; };

/** 반환: foe(CONTRACT 참고). 추가 인자 summoned: 보스가 부른 부하(경험치·전리품 적게) */
export function spawnFoe(type, x, z, { level = 1, elite = [], pack = null, asleep = true, rise = false, summoned = false } = {}) {
  const B = FOES[type], boss = !!B.boss, el = !boss && elite.length > 0, size = el ? 1.25 : 1, U = riseOf(G.area, G.diff), hp = Math.round(B.hp * HPK[type] * SCALE.hp(level) * (el ? 3.2 : 1) * (boss ? 1 + (U.bhp - 1) * (G.hero?.cls === 'lancer' ? .5 : 1) : U.hp) /* 창기사는 혼자 있는 적에게 약해 보스전이 늘어진다 */), rig = createRig(type === 'self' ? G.hero.cls : type, { scale: size, seed: Math.random() * 1e9 | 0, elite: el });
  const f = {
    type, name: el ? eliteName(type, elite) : B.name, title: B.title || (el ? elite.map(a => AFFIXES[a].desc).join(', ') : ''), x, z, y: 0, yaw: rand(-Math.PI, Math.PI), r: B.r * (el ? 1.12 : 1), h: TALL[type] * size, mass: B.mass * (el ? 2.4 : 1), hp, maxHp: hp, level, dmg: B.dmg * SCALE.dmg(level) * (el ? 1.25 : 1), speed: B.speed * rand(.94, 1.06),
    elite, aff: {}, boss, phase: 1, vx: 0, vz: 0, mvx: 0, mvz: 0, wx: 0, wz: 0, rvx: 0, rvz: 0, st: {}, dead: false, awake: false, hidden: false, invuln: false, shield: 0, shieldMax: 0, slowK: 1, disabled: false, pack, rig, summoned, xpBase: B.xp,
    act: null, actT: 0, wait: 0, teles: [], token: null, engaged: false, hover: rand(3.4, 5), side: chance(.5) ? 1 : -1, cd: rand(.3, 1.3), cdK: 1, tk: 1, tx: x, tz: z, d: 99, los: false, losT: rand(.3), lost: false, lostT: 0, flinch: 0, jug: 0, tough: 0, poise: 0, vuln: 1, daze: 0, guardT: 0, ghostT: 0, look: '', age: rand(9), affT: rand(2, 4), hurtAt: -9, gore: 0, home: { x, z }, stuckT: 0, flowT: 0, rising: 0, wakeT: 0,
  };
  f.dmg *= boss ? U.bdmg * (type === 'self' ? { mage: .75, rogue: .8, gunner: .46 }[G.hero.cls] ?? 1 : 1) /* 거울 속의 나: 세 직업은 상대가 따라 쓰는 기술이 유난히 아프다 */ : 1 + (U.dmg - 1) * (B.dmg > 20 ? .4 : B.dmg > 14 ? .85 : 1); f.cdK = U.cd; f.tk = U.tk; f.grit = U.grit; f.see = U.see;   // 원래 한 방이 큰 적(도살꾼·부푼 시체, 사제·망령)은 덜 올린다: 한 대에 절반 넘게 깎지 않게
  for (const a of elite) f.aff[a] = true; if (f.aff.swift) { f.speed *= 1.4; f.cdK *= .6; f.tk = .85 * Math.sqrt(U.tk); } if (f.aff.ward) f.shield = f.shieldMax = Math.round(hp * .28);
  f.onHurt = (n, o, crit) => onHurt(f, n, o || {}, crit); f.kill = (o, crit) => kill(f, o || {}, crit); f.wake = () => wake(f); f.guard = o => guard(f, o); f.dazeNow = t => daze(f, t);
  if (type === 'bloater') f.popNow = () => { if (f.teles[0]) strike(f.teles[0], 1, { knock: 8 }); f.summoned = f.suicide = true; f.dead = true; G.emit('kill', f); kill(f, {}, false); };
  if (el) rig.aura(AFFIXES[elite[0]].color); if (rig.height > .3) f.h = rig.height;
  G.level.move(f, 0, 0, f.r); f.home.x = f.x; f.home.z = f.z; G.scene?.add(rig.object); G.foes.push(f);
  if (boss) bossInit(f); else if (rise && asleep) { f.buried = true; f.hidden = f.vanish = true; } if (!asleep) { if (rise) f.buried = true; wake(f); } paint(f, 0); return f;
}
K.spawn = spawnFoe;

function wake(f) {
  if (f.awake || f.dead) return; f.awake = true; f.wakeT = 0; f.cd = rand(.2, 1) * K.pace; if (f.boss) { BOSS[f.type].wake(f); return; }
  if (f.buried) { f.buried = f.vanish = f.hidden = false; f.rising = rand(1, 1.3); f.rig.play('rise', { dur: f.rising }); G.fx.burst('boneRise', f.x, 0, f.z, { scale: .8 }); snd('skelRise', f, .6, rand(.9, 1.1)); return; }
  if (f.type === 'hound') snd('howl', f, .5, rand(.9, 1.15)); else if (f.type === 'brute') { snd('bruteRoar', f, .9); f.rig.play('roar', { dur: 1.1 }); f.flinch = .8; } else if (f.type === 'zombie' || f.type === 'bloater') snd('growl', f, .4, rand(.7, .9)); else if (f.type === 'wraith') snd('wail', f, .4);
}
function wakePack(f) { wake(f); if (f.pack === null) return; for (const o of G.foes) if (o !== f && o.pack === f.pack && !o.awake && !o.boss && !o.wakeT) o.wakeT = rand(.05, .55); }

// ── 맞았을 때 ──
function guard(f, o) {
  let k = f.vuln || 1; if (f.ghostT > 0) k *= .5;
  if (f.guardT > 0 && !o.dot && !f.disabled) { const d = o.dir, a = d ? -(Math.sin(f.yaw) * d.x + Math.cos(f.yaw) * d.z) : 1; if (a > .25) { if ((o.stagger || 0) >= .3 || (o.knock || 0) >= 6 || o.crit) { guardBreak(f); k *= 1.25; } else { k *= .25; f.blocked = true; } } }
  return k;
}
function onHurt(f, n, o, crit) {
  f.hurtAt = G.time; if (!f.awake) { if (!f.boss) wakePack(f); return; } if (f.lost && G.hero) { f.tx = G.hero.x; f.tz = G.hero.z; }
  if (o.dot) { f.rig.flash(ELEMC[o.element] || '#ffffff', .3); return; }
  const dx = o.dir?.x || 0, dz = o.dir?.z || 0, heavy = crit || (o.stagger || 0) >= .3 || (o.knock || 0) >= 6;
  if (f.blocked) { f.blocked = false; f.rig.flash('#ffe6b0', .5); G.fx.burst('spark', f.x - dx * f.r, 1.2, f.z - dz * f.r, { scale: .7, dirX: -dx, dirZ: -dz }); snd('hitBone', f, .6, 1.35); return; }
  f.rig.flash(crit ? '#ffffff' : '#ffc2a6', crit ? 1 : .7); if (n > 0 && G.time - f.gore > .07) { f.gore = G.time; G.fx.burst(GORE[f.type], f.x - dx * f.r * .5, f.h * .55, f.z - dz * f.r * .5, { scale: crit || heavy ? .9 : .55, dirX: dx, dirZ: dz }); }
  if (f.boss) { BOSS[f.type].hurt(f, n, o, crit); return; } if (f.rising > 0) return;
  if (f.type === 'skel' && !f.act && !heavy && f.flinch <= 0 && G.time > (f.guardCd || 0) && chance(.35)) { guardUp(f); return; } if (f.guardT > 0) return;
  const lv = Math.min(2, AI[f.type].poise + (f.elite.length ? 1 : 0)); let dur = clamp((o.stagger ?? .14) + .1, .16, .75);
  if (lv === 2) { f.poise += n; if (f.poise < f.maxHp * (f.elite.length ? .16 : .24) || f.ghost) return; f.poise = 0; dur = .7; } else if (f.tough > 0 || (lv === 1 && !heavy) || (f.armor && !heavy)) return;
  flinch(f, dur); f.jug += dur; if (f.jug > .9 * f.grit) { f.jug = 0; f.tough = 4 - 2 * f.grit; f.cd = Math.min(f.cd, .3); }   // 몰아치면 잠시 버티며 반격한다
}
function flinch(f, dur) { stopAct(f); if (f.flinch < dur) { f.flinch = dur; f.rig.play('hurt', { dur: Math.max(.28, dur + .08) }); } f.cd = Math.max(f.cd, .25); }
function daze(f, t) { if (f.dead || f.boss) return; stopAct(f); f.flinch = Math.max(f.flinch, t); f.vuln = 1.25; f.dazed = true; f.rig.play('stun', { dur: 1, loop: true }); f.cd = Math.max(f.cd, .3); }

// ── 죽음 ──
function kill(f, o, crit) {
  if (f.gone) return; f.gone = f.dead = true; f.hp = 0; const frozen = !!f.st.freeze, burnt = o.element === 'fire' || f.st.burn, h = G.hero; stopAct(f); f.hidden = false; f.rig.object.visible = true; f.rig.freeze(false);
  let dx = o.dir?.x, dz = o.dir?.z; if (dx === undefined) { const a = h ? Math.atan2(f.x - h.x, f.z - h.z) : f.yaw + Math.PI; dx = Math.sin(a); dz = Math.cos(a); }
  const over = crit || (o.mul || 0) * (h?.stats?.atk || 0) > f.maxHp * .7 ? 1 : 0, force = clamp(2.5 + (o.knock || 0) * .5 + over * 3, 2, 10); f.deadT = 0;
  if (f.boss) { f.corpseLife = bossDeath(f, dx, dz); corpses.push(f); return; }
  const kn = (3 + over * 4) / Math.sqrt(f.mass); f.vx = f.vx * .6 + dx * kn; f.vz = f.vz * .6 + dz * kn; f.rig.die(dx, dz, force); f.corpseLife = burnt ? 1.3 : 1.9; f.ash = burnt ? '#ff7a22' : frozen ? '#8fdcff' : f.type === 'wraith' ? '#9fc4ff' : '#ff5a2a';
  if (frozen) { G.fx.burst('iceShatter', f.x, f.h * .5, f.z); snd('shatter', f, .7); f.corpseLife = .25; } G.fx.burst(GORE[f.type], f.x, f.h * .5, f.z, { scale: over ? 1.7 : 1.1, dirX: dx, dirZ: dz }); if (over && GORE[f.type] !== 'souls') G.fx.burst(GORE[f.type], f.x, f.h * .7, f.z, { scale: 1.2 });
  if (GORE[f.type] === 'blood') G.fx.decal('blood', f.x + dx * .6, f.z + dz * .6, { size: rand(.8, 1.2) * (f.r / .45), yaw: rand(6.28), life: 9 }); snd(f.r > .55 ? 'foeDie2' : 'foeDie', f, .8, f.type === 'hound' ? 1.35 : f.type === 'wraith' ? 1.2 : rand(.9, 1.1)); if (GORE[f.type] === 'bone') snd('hitBone', f, .7, .8);
  if (f.elite.length) { G.shake(.45); G.hitstop(.06); G.fx.burst('explosion', f.x, f.h * .5, f.z, { color: AFFIXES[f.elite[0]].color, scale: .9 }); G.fx.decal('ring', f.x, f.z, { size: 4.5, color: AFFIXES[f.elite[0]].color, life: .6 }); for (const m of G.foes) if (m.pack === f.pack && f.pack !== null && !m.dead && m.awake && !m.elite.length) daze(m, 1.1); }   // 우두머리가 죽으면 무리가 얼이 빠진다
  if (f.type === 'bloater') bloat(f); corpses.push(f);
}
function bloat(f) { // 부푼 시체: 스스로 터졌으면 바로, 잡았으면 0.75초 뒤. 다른 적도 날린다
  const now = f.suicide, x = f.x, z = f.z; let t = now ? 9 : 0; f.vx = f.vz = 0; f.corpseLife = now ? .02 : .78; f.fade = .22; const w = now ? null : tele(f, 'circle', { r: 2.9, t: .75, free: true }); if (!now) snd('bloat', f, .8, 1.4);
  addHaz({ foe: f, type: 'blast', update(dt) { t += dt; if (t < .75) { if (!f.dropped) f.rig.tint('#ff5a2a', t); return true; } if (w) strike(w, 1, { knock: 7, x, z, far: true });
    G.fx.burst('explosion', x, .7, z, { color: '#b6ff4a', scale: 1.1 }); G.fx.burst('blood', x, 1, z, { scale: 2 }); G.fx.decal('blood', x, z, { size: 2.4, life: 9 }); G.fx.shock(x, .8, z, { radius: 4, strength: .5, life: .4 }); snd('burst', { x, z }); G.shake(.4);
    for (const o of [...G.foes]) if (o !== f && !o.dead && !o.hidden && !o.boss) { const d = Math.hypot(o.x - x, o.z - z); if (d < 2.9 + o.r) hurtFoe(o, { flat: Math.max(f.dmg * 2.4, o.maxHp * (o.elite.length || o.mass > 3 ? .15 : .5)), element: 'blood', noProc: true, knock: 9, stagger: .5, dir: { x: (o.x - x) / (d || 1), z: (o.z - z) / (d || 1) } }); } return false; }, kill() { if (w && t < .75) { w.dead = true; w.d?.kill?.(); } } });
}
function corpse(f, dt) {
  f.deadT += dt; if (f.act) stepAct(f, dt); const k = Math.exp(-6 * dt); if (Math.abs(f.vx) + Math.abs(f.vz) > .05) { G.level.move(f, f.vx * dt, f.vz * dt, f.r * .7); f.vx *= k; f.vz *= k; }
  draw(f, dt); const u = (f.deadT - f.corpseLife) / (f.fade || .8); if (u > 0) f.rig.dissolve(Math.min(1, u), f.ash); return u < 1;
}
function drop(f) { if (f.dropped) return; f.dropped = true; f.rig.object.parent?.remove(f.rig.object); f.rig.dispose(); }

// ── 매 프레임 ──
function draw(f, dt) {
  pose.x = f.x; pose.z = f.z; pose.y = f.y; pose.yaw = f.yaw; if (f.dead) pose.vx = pose.vz = 0; else { pose.vx = f.rvx || f.mvx; pose.vz = f.rvz || f.mvz; }
  if (!f.dead && f.awake && !f.lost && f.d < 12) { lookAt.x = f.tx; lookAt.z = f.tz; pose.look = lookAt; } else pose.look = null; f.rig.update(dt, pose);
}
/** 상태 이상 색·얼림·입자 */
function paint(f, dt) {
  const s = f.st, L = s.freeze ? 'ice' : s.stun ? 'stun' : s.burn ? 'burn' : s.poison ? 'poison' : s.chill ? 'chill' : s.bleed ? 'bleed' : '-';
  if (L !== f.look) { f.rig.freeze(L === 'ice' && !f.boss); if (L === 'ice') f.rig.tint('#8fdcff', .8); else if (L === 'burn') f.rig.tint('#ff7a22', .35); else if (L === 'poison') f.rig.tint('#6fdc4a', .4); else if (L === 'chill') f.rig.tint('#8fdcff', .4); else f.rig.tint(null, 0); f.look = L; }
  if ((L === 'burn' || L === 'poison' || L === 'bleed') && chance(dt * 9)) { Q.x = f.x + rand(-f.r, f.r); Q.y = rand(.3, f.h); Q.z = f.z + rand(-f.r, f.r); Q.vy = L === 'burn' ? 1.4 : L === 'bleed' ? -1 : .5; Q.color = L === 'burn' ? '#ff7a22' : L === 'bleed' ? '#ff2f3d' : '#7dff5a'; Q.sprite = L === 'burn' ? 'flame' : 'glow'; Q.size = L === 'burn' ? .4 : .16; G.fx.spawn(Q); }
}
/** 기절·빈틈을 알리는 머리 위 별 */
function stars(f, dt) { if (!chance(dt * 13)) return; const a = G.time * 7 + rand(.6), r = f.r * .8; Q.x = f.x + Math.sin(a) * r; Q.y = f.h + .15; Q.z = f.z + Math.cos(a) * r; Q.vy = .1; Q.color = '#ffe08a'; Q.sprite = 'flare'; Q.size = f.boss ? .6 : .34; G.fx.spawn(Q); }
const Q = { x: 0, y: 0, z: 0, vx: 0, vy: 1, vz: 0, life: .5, size: .3, size1: 0, color: '#fff', intensity: 2, sprite: 'glow', add: 1 };
function sleep(f, dt, d) {
  if (f.wakeT > 0) { if ((f.wakeT -= dt) <= 0) wake(f); return; } if (f.boss || (f.losT -= dt) > 0) return; f.losT = .2; const h = G.hero; if (h.dead || h.stealth > 0) return;
  if (d < 3.2 || d < (f.buried ? 5.5 : f.see) && awakeN < K.crowd && G.level.los(f.x, f.z, h.x, h.z)) wakePack(f);
}
function search(f, dt) { // 영웅을 놓쳤다: 마지막 본 곳까지 가서 두리번거린다
  f.lostT += dt; const d = Math.hypot(f.tx - f.x, f.tz - f.z); f.wx = f.wz = 0; if (d > 1.4 && f.lostT < 3.5 && !G.hero.dead) { go(f, f.tx, f.tz, f.speed * .45); turn(f, Math.atan2(f.wx, f.wz) + Math.sin(f.age * 3) * .6, 3, dt); } else turn(f, f.lookY + Math.sin(f.age * 1.5) * 1.3, 2.2, dt);
}
function update(f, dt) {
  if (f.prop) { f.tick(dt); return; } // 조작 연습용 허수아비(tutorial.js)
  const h = G.hero, d0 = Math.hypot(h.x - f.x, h.z - f.z); f.age += dt; tickStatus(f, dt); if (f.dead) return; paint(f, dt); f.rig.object.visible = !f.vanish && d0 < 25;
  if (!f.awake) { sleep(f, dt, d0); if (d0 < 21) { f.wx = f.wz = f.mvx = f.mvz = 0; slide(f, dt); draw(f, dt); } return; }
  // 목표: 영웅, 유인물(G.lure), 또는 마지막으로 본 자리
  const L = G.lure, hid = h.dead || h.stealth > 0, lure = L && G.time < L.until && Math.hypot(L.x - f.x, L.z - f.z) < 11; if (lure) { f.tx = L.x; f.tz = L.z; f.lost = false; } else if (hid) { if (!f.lost) { f.lost = true; f.lostT = 0; f.lookY = f.yaw; } } else { if (f.lost && (f.lostT += dt) > 0) { f.lost = false; f.cd = Math.max(f.cd, rand(.2, .6)); } f.tx = h.x; f.tz = h.z; }
  f.d = Math.hypot(f.tx - f.x, f.tz - f.z); if ((f.losT -= dt) <= 0) { f.losT = rand(.14, .26); f.los = f.d < 24 && G.level.los(f.x, f.z, f.tx, f.tz); } if (f.flowT > 0) f.flowT -= dt;
  f.cd -= dt * Math.max(.4, f.slowK); if (f.tough > 0) f.tough -= dt; if (f.jug > 0) f.jug -= dt * .3; if (f.elite.length) affixTick(f, dt);
  f.wx = f.wz = 0;
  if (f.boss) BOSS[f.type].tick(f, dt);
  else if (f.rising > 0) f.rising -= dt;
  else if (f.disabled) { if (f.act || !f.held) { stopAct(f); f.held = true; f.guardT = 0; paint(f, 0); if (f.st.stun) f.rig.play('stun', { dur: 1, loop: true }); } }
  else {
    if (f.held) { f.held = false; f.rig.stop(); f.cd = Math.max(f.cd, .25); }
    if (f.flinch > 0) { if ((f.flinch -= dt) <= 0 && f.dazed) { f.dazed = false; f.vuln = 1; f.rig.stop(); } }
    else if (f.act) { stepAct(f, dt); if (f.dead) return; if (f.daze > 0) { daze(f, f.daze); f.daze = 0; } }
    else if (f.lost) search(f, dt); else { AI[f.type].think(f, dt, f.d); if (f.act) { f.wx = f.wz = 0; } }
  }
  if (f.dead) return; if (f.vuln > 1 || f.st.stun) stars(f, dt); slide(f, dt); unstick(f, dt); draw(f, dt);
}
/** 걷기 + 밀려남 + 서로 겹치지 않기 */
function slide(f, dt) {
  const a = damp(f.boss ? 7 : 10, dt); f.mvx += (f.wx - f.mvx) * a; f.mvz += (f.wz - f.mvz) * a; let x = (f.mvx + f.vx) * dt, z = (f.mvz + f.vz) * dt;
  if (!f.ghost && !f.vanish) {
    for (const o of G.foes) { if (o === f || o.dead || o.hidden || o.ghost) continue; const dx = f.x - o.x, dz = f.z - o.z, m = f.r + o.r + .12, q = dx * dx + dz * dz; if (q >= m * m) continue; const d = Math.sqrt(q) || .01, k = (m - d) * Math.min(1, dt * 9) * o.mass / (o.mass + f.mass); x += (q ? dx / d : 1) * k; z += dz / d * k; }
    const h = G.hero, dx = f.x - h.x, dz = f.z - h.z, m = f.r + .36, d = Math.hypot(dx, dz) || .01; if (d < m && !h.dead) { const k = (m - d) * Math.min(1, dt * 14); if (f.mass >= 4) { x += dx / d * k * .25; z += dz / d * k * .25; if (!(h.inv > 0)) G.level.move(h, -dx / d * k, -dz / d * k, h.r || .4); } else { x += dx / d * k; z += dz / d * k; } }
  }
  const sp = Math.hypot(f.vx, f.vz); if (x || z) { const b = G.level.move(f, x, z, f.r); if (b && sp > 5.5 && G.time - (f.bonk || 0) > .5) { f.bonk = G.time; f.vx *= -.2; f.vz *= -.2; G.fx.burst('dust', f.x, .6, f.z, { scale: .6 }); if (!f.boss && f.flinch > 0) f.flinch += .25; } }
  if (sp > .02) { const k = Math.exp(-6.5 * dt); f.vx *= k; f.vz *= k; if (sp * k < .04) f.vx = f.vz = 0; }
}
function unstick(f, dt) { const w = Math.hypot(f.wx, f.wz); if (w < .6 || f.act) { f.stuckT = 0; f.sx = f.x; f.sz = f.z; return; } f.stuckT += dt; if (f.stuckT > .8) { if (Math.hypot(f.x - f.sx, f.z - f.sz) < w * .2) { f.flowT = 1.4; f.side = -f.side; } f.stuckT = 0; f.sx = f.x; f.sz = f.z; } }

const byD = (a, b) => a.d - b.d, near = [];
export function updateFoes(dt) {
  if (!(dt > 0) || !G.hero || !G.level) return; const F = G.foes;
  if ((sortT -= dt) <= 0) { sortT = .3; near.length = awakeN = 0; for (const f of F) if (f.awake && !f.dead && !f.boss && !f.prop) { awakeN++; if (AI[f.type].pool !== 'ranged') near.push(f); } near.sort(byD); const U = riseOf(G.area, G.diff); K.maxMelee = U.gang + (G.diff > 0 ? 1 : 0) + (G.horde ? 2 : 0); K.maxRanged = U.shots + (G.horde ? 1 : 0); /* horde: 제단의 시련 */ K.pace = U.cd; K.crowd = U.crowd; for (let i = 0; i < near.length; i++) near[i].engaged = i <= K.maxMelee; }
  for (let i = 0; i < F.length; i++) if (!F[i].dead) update(F[i], dt);
  updateHaz(dt); let n = 0; for (let i = 0; i < F.length; i++) if (!F[i].gone) F[n++] = F[i]; F.length = n;
  for (let i = 0; i < corpses.length; i++) if (corpses.length > 14 && i < corpses.length - 14 && !corpses[i].boss) corpses[i].corpseLife = Math.min(corpses[i].corpseLife, corpses[i].deadT);
  n = 0; for (let i = 0; i < corpses.length; i++) { const f = corpses[i]; if (corpse(f, dt)) corpses[n++] = f; else drop(f); } corpses.length = n;
}
export function clearFoes() {
  for (const f of G.foes) { f.dead = true; stopAct(f); if (!f.gone) drop(f); } for (const f of corpses) { stopAct(f); drop(f); } G.foes.length = corpses.length = 0; clearHaz(); dropRings();
  K.tok.melee.clear(); K.tok.ranged.clear(); K.next.melee = K.next.ranged = 0; sortT = 0; G.lure = null;
}
/** 시험·디버그용 */
export const debug = { K, corpses, run };
