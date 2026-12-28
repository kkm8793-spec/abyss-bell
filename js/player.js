// 영웅: 입력 → 이동·공격·스킬·회피·물약, 자원·대기시간·버프, 조준 표시, 전설 효과. 직업별 기술은 player-<직업>.js
import { tr } from './lang.js';
import { G, chance, clamp, damp, rand, wrap, yawTo } from './core.js';
import { CLASSES, DODGE, RARITY, SCALE } from './data.js';
import { calcStats, hasLegend, talentRank } from './items.js';
import { foesIn, healHero } from './combat.js';
import { createRig } from './model.js';
import { flashLight, halo, landing, live, pickFoe, puff, shoot, smash, snd, strike } from './player-common.js';
import { knight } from './player-knight.js';
import { mage } from './player-mage.js';
import { rogue, stepTarget } from './player-rogue.js';
import { gunner } from './player-gunner.js';
import { witch } from './player-witch.js';
import { lancer } from './player-lancer.js';
import { castSoul, mendEquip, mendSouls, skillOf, taintOf } from './pact.js';

const KIT = { knight, mage, rogue, gunner, witch, lancer }, BUFFER = .28, POTION = { now: .35, over: .2, time: 2.5, cd: .8 };
const DS = {}, P2 = { x: 0, z: 0 };   // 매 프레임 재사용

export function createHero(cls, save = {}) {
  const C = CLASSES[cls], K = KIT[cls]; save ||= {};
  const h = {
    cls, name: C.name, C, kit: K, level: save.level || 1, xp: save.xp || 0, xpNeed: SCALE.need(save.level || 1), gold: save.gold || 0, souls: mendSouls(save.souls, save.pacts), equip: null, comboT5: 0, comboSlot: 0, comboBy: null, comboAt: null, boons: null, ward: 0, /** 지난 3초의 자리(되돌린 문) */ past: [], taint: 0, gear: save.gear || {}, bag: save.bag || [], talents: save.talents || {}, kills: save.kills || 0,
    potions: save.potions ?? 3, potionMax: 4, potionCd: 0, hp: 1, stats: null, shield: 0, shieldT: 0, res: C.resStart, maxRes: C.resMax,
    x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, r: .4, look: null, height: 1.85,
    inv: 0, dodgeAge: 99, perfectWin: DODGE.perfect, perfectUsed: true, stealth: 0, lock: 0, dr: 0, slowT: 0, dead: false,
    /* 0 공격, 1~3 스킬, 4 궁극기, 5·6 흡수한 힘 */ cds: [0, 0, 0, 0, 0, 0, 0], cdMax: [0, 0, 0, 0, 0, 0, 0], charges: [1, 1, 1, 1, 1, 0, 0], chargeMax: [1, 1, 1, 1, 1, 0, 0], held: [false, false, false, false, false],
    dodgeN: DODGE.charges, dodgeMax: DODGE.charges, dodgeCd: 0, buff: { insight: 0, resonance: 0, iron: 0 }, combo: 0, comboT: 0, camZoom: 1,
    /** 카메라가 볼 곳. null이면 영웅 자리 */ focus: null, act: null, ents: [], rig: null, target: null, stickOn: false, stickYaw: 0, fightT: 0,
  };
  h.equip = mendEquip(save.equip, h.souls); const costOf = i => i > 4 ? 0 : K.costOf(h, i); h.costOf = costOf; /* 버튼 흐림(ui-hud)도 지금 값으로 본다: 전설이 공짜로 만드는 때가 있다 */
  let buf = null, dodgeBuf = 0, atkBuf = 0, atkI = 0, atkT = 0, trails = [], zoomT = 0, alpha = 1, stepT = 0, skullT = 3, potT = 0, potN = 0, denyT = 0, lowT = 0, low = null, mark = null, markF = null, aim = null, chaseT = 0, lastInsight = 0, auraOn = null, prevX = 0, prevZ = 0, broken = false, seenAt = 0, way = null;
  const offs = [];

  // ── 도구(직업 파일이 쓴다) ──
  h.tal = id => talentRank(h, id);
  h.leg = id => hasLegend(h, id);
  h.add = e => { h.ents.push(e); return e; };
  h.gain = n => { if (!h.dead && n) h.res = clamp(h.res + n, 0, h.maxRes); };
  h.push = (x, z) => { h.kx += x; h.kz += z; };
  h.setPos = (x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) { h.x = x; h.z = z; } };
  /** 벽에 미끄러지며 이동. 막혔으면 true */
  h.shift = (dx, dz) => { if (!Number.isFinite(dx) || !Number.isFinite(dz)) return false; if (!G.level) { h.x += dx; h.z += dz; return false; } const x = h.x, z = h.z, b = G.level.move(h, dx, dz, h.r); if (!Number.isFinite(h.x) || !Number.isFinite(h.z)) { h.x = x; h.z = z; } return !!b; };
  /** 카메라가 잠시 다른 곳을 본다(큰 기술의 무대가 화면에 다 들어오게). 영웅이 멀어지면 끝난다 */
  h.look2 = (x, z, t) => { const c = h.focus = { x: h.x, z: h.z }; let left = t; h.add({ up(dt) { left -= dt; const k = 1 - Math.exp(-4 * dt), back = left < .5 || Math.hypot(h.x - x, h.z - z) > 6; c.x += ((back ? h.x : x) - c.x) * k * (back ? 1.6 : 1); c.z += ((back ? h.z : z) - c.z) * k * (back ? 1.6 : 1); return left <= 0 || h.focus !== c; }, end() { if (h.focus === c) h.focus = null; } }); };
  h.zoomTo = (z, t) => { h.camZoom = z; zoomT = t; };
  h.weaponTrail = (color, dur, life = .2, intensity = 2, both = false, width = .42) => {
    const mk = (a, b) => { const t = G.fx.trail(o => h.rig[a](o), o => h.rig[b](o), { color, life, intensity, width }); if (t) trails.push({ t: dur, h: t }); }; mk('tip', 'base'); if (both && h.rig.tip2) mk('tip2', 'base2');
  };
  h.stopTrail = () => { for (const t of trails) t.h.stop(); trails.length = 0; };
  h.startCd = i => { if (h.cds[i] <= 0) h.cds[i] = h.cdMax[i]; };
  /** 은신이 풀린다. attack=true면 잠깐 다시 숨지 못한다 */
  h.reveal = attack => { if (h.stealth > 0) { h.stealth = 0; G.fx.burst('shadowPuff', h.x, 1, h.z, { color: K.color, scale: .7 }); } if (attack) h.lock = 1.5; };
  h.toSave = () => { const { level, xp, gold, gear, bag, talents, potions, kills, souls, equip } = h; return { cls, level, xp, gold, gear, bag, talents, potions, kills, souls, equip }; };

  // ── 동작 ── 한 번에 하나. 반드시 dur 안에 끝난다
  /** {id, clip, clipDur, loop, dur, slot, move 이동배율, turn, ev:[[초,fn]], up(a,dt), end(a,quiet), cancelSkill/Dodge/Atk/Move 초, alpha(a)} */
  h.start = a => {
    h.finish(false); a.t = 0; a.ei = 0; a.dur = Math.min(a.dur || .3, 30); h.act = a; if (a.clip && !a.noClip) h.rig.play(a.clip, { dur: a.clipDur || a.dur, loop: !!a.loop }); return a;
  };
  /** 지금 동작을 끝낸다. quiet: 연출 없이(지역 이동·죽음) */
  h.finish = (quiet, natural) => { const a = h.act; if (!a) return; h.act = null; a.end?.(a, !!quiet); if (a.loop || !natural) h.rig.stop(); h.y = 0; };
  function stepAct(dt) {
    const a = h.act; if (!a) return; a.t += dt;
    while (a.ev && a.ei < a.ev.length && a.t >= a.ev[a.ei][0]) { a.ev[a.ei++][1](h, a); if (h.act !== a) return; }
    a.up?.(a, dt); if (h.act !== a) return; if (a.t >= a.dur) h.finish(false, true);
  }
  const free = (a, key) => !a || a.t >= (a[key] ?? a.dur);

  // ── 입력 ──
  function readInput(dt) {
    const I = G.input, on = !!I && I.enabled !== false && !h.dead, m = on ? I.move : null, mx = m?.x || 0, mz = m?.z || 0, ml = Math.min(1, Math.hypot(mx, mz));
    h.stickOn = ml > .12; h.stickK = h.stickOn ? clamp((ml - .12) / .7, .35, 1) : 0; if (h.stickOn) h.stickYaw = Math.atan2(mx, mz);
    if (buf && (buf.t -= dt) <= 0) buf = null; if (dodgeBuf > 0) dodgeBuf -= dt; atkBuf = on && I.attack ? .16 : atkBuf - dt;
    if (!on) { for (let i = 0; i < 5; i++) h.held[i] = false; buf = null; dodgeBuf = 0; atkBuf = 0; }
    const Q = I?.queue; if (!Q?.length) return; let w = 0;
    for (let i = 0; i < Q.length; i++) {
      const q = Q[i]; if (q.type === 'use') { Q[w++] = q; continue; } if (!on) continue;
      if (q.type === 'dodge') dodgeBuf = BUFFER; else if (q.type === 'potion') drink();
      else if (q.type === 'up') h.held[q.slot] = false;
      else if ((q.type === 'skill' || q.type === 'down') && q.slot > 0 && q.slot < 7 && skillOf(h, q.slot)) { if (q.type === 'down') h.held[q.slot] = true; if (q.slot === h.act?.slot && h.act.id === 'whirl') { if (q.type === 'skill') h.finish(false); continue; } buf = { slot: q.slot, aim: q.aim && Number.isFinite(q.aim.yaw) ? q.aim : null, t: BUFFER, hold: q.type === 'down' }; }
    }
    Q.length = w;
  }
  function deny(slot, text) { if (denyT > 0) return; denyT = .5; G.ui?.number(h.x, 2.35, h.z, text, 'info', C.resColor); snd('click', h.x, h.z, .5, .7); if (slot > 0) G.ui?.deny?.(slot); G.emit('deny', { slot, text }); }

  // ── 스킬 ──
  function trySkill() {
    const b = buf, i = b.slot, a = h.act, S = skillOf(h, i); if (!S) { buf = null; return; } if (h.charges[i] <= 0) { if (h.cds[i] <= b.t && a?.slot !== i) return; if (!b.told) { b.told = true; if (a?.slot !== i) deny(i, tr('준비 중')); } buf = null; return; }
    const cost = costOf(i); if (h.res < cost) { deny(i, tr`${C.res} 부족`); buf = null; return; }
    const no = i < 5 && K.can?.(h, i, b.aim); if (no) { deny(i, no); buf = null; return; }
    if (!free(a, 'cancelSkill')) return; buf = null;
    h.res -= cost; const again = i === 1 && !h.part && h.leg('twin') && chance(.3);
    if (!again) { h.charges[i]--; if (!S.hold) h.startCd(i); }
    h.finish(false); if (i > 4 && a?.id === 'whirl') h.cds[2] = Math.min(h.cds[2], .3); /* 흡수한 힘을 섞어도 회오리를 곧바로 이을 수 있다 */ h.kx = h.kz = 0; h.fightT = Math.max(h.fightT, 2); atkI = 0; if (cls === 'rogue' && i === 3) h.lock = 0;
    if (i > 4) castSoul(h, i, b.aim); else K.skills[i](h, b.aim, b.hold); G.emit('cast', i);
    if (again) { G.fx.burst('perfect', h.x, 1.2, h.z, { color: '#ff8a1f', scale: .6 }); G.ui?.number(h.x, 2.6, h.z, tr('쌍둥이!'), 'info', '#ff8a1f'); h.rig.afterimage('#ff8a1f', .5); }
  }

  // ── 회피 ──
  function tryDodge() {
    if (h.dodgeN <= 0) { if (h.dodgeCd > dodgeBuf) { deny(-1, tr('회피 준비 중')); dodgeBuf = 0; } return; } if (!free(h.act, 'cancelDodge')) return; dodgeBuf = 0;
    const D = K.dodge, yaw = h.stickOn ? h.stickYaw : h.yaw, s = Math.sin(yaw), c = Math.cos(yaw), x0 = h.x, z0 = h.z, dist = DODGE.dist[cls], run = DODGE.dur * .86; h.finish(false); let gone = 0, jumped = false;
    h.dodgeN--; if (h.dodgeCd <= 0) h.dodgeCd = DODGE.recharge; h.dodgeAge = 0; h.perfectUsed = false; h.inv = Math.max(h.inv, DODGE.iframe); h.yaw = yaw; h.kx = h.kz = 0; h.vx = s * 2; h.vz = c * 2; atkI = 0; snd(D.sound, x0, z0, .85); D.begin(h, s, c);
    if (h.leg('comet')) comet(x0, z0);
    h.start({
      id: 'dodge', clip: D.clip, dur: DODGE.dur, move: 0, turn: false, cancelSkill: D.cancel, cancelDodge: D.cancel, cancelAtk: D.cancel + .02, cancelMove: DODGE.dur * .9, alpha: D.hide ? a => a.t >= D.hide[0] && a.t < D.hide[1] ? 0 : 1 : null,
      up(a, dt) {
        if (D.blinkAt !== undefined) { if (!jumped && a.t >= D.blinkAt) { jumped = true; const p = landing(h, x0 + s * dist, z0 + c * dist, P2); h.setPos(p.x, p.z); h.vx = s * 4; h.vz = c * 4; D.arrive(h, x0, z0); } }
        else { const k = Math.min(1, a.t / run), e = 1 - (1 - k) ** D.ease, w = dist * e - gone; gone += w; h.shift(s * w, c * w); if (D.hop) h.y = Math.sin(k * Math.PI) * D.hop; D.up(h, a, dt, s, c); if (k >= 1) h.y = 0; else { h.vx = s * 4; h.vz = c * 4; } }
      },
      end(a, quiet) { if (!quiet) D.end?.(h); },
    });
  }
  function comet(x, z) { h.add({ t: .06, up(dt) { if ((this.t -= dt) > 0) return false; smash(x, z, 2.4); snd('boom', x, z, .6, 1.2); G.shake(.3); G.fx.burst('explosion', x, .6, z, { color: '#ffb04a', scale: .9 }); G.fx.decal('ring', x, z, { size: 2.7, color: '#ffd98a', intensity: 3, life: .3 }); G.fx.decal('scorch', x, z, { size: 1.6, life: 3 }); flashLight(x, 1.2, z, '#ffb04a', 34, 7, .25); halo('streak', 12, x, .3, z, .3, 8, .35, .11, 0, '#ffd98a', 5, 5, 1, 1.7, -14); strike(h, foesIn(x, z, 2.4), { sneak: true, mul: 1.5, element: 'fire', knock: 5, ox: x, oz: z, noProc: true, sound: null }); return true; } }); }
  function skulls(dt) {
    if (!h.leg('skulls')) { skullT = 3; return; } if (h.fightT <= 0) return; if ((skullT -= dt) > 0) return; const f = pickFoe(h, 12); if (!f) { skullT = .5; return; } skullT = 6; snd('castDark', h.x, h.z, .6, 1.2); G.fx.burst('souls', h.x, 1.6, h.z, { color: '#6dffb0', scale: .6 });
    for (let i = 0; i < 3; i++) shoot(h, { x: h.x, z: h.z, y: 1.5, yaw: yawTo(h.x, h.z, f.x, f.z) + (i - 1) * 1.1, speed: 9.5, range: 18, r: .4, prop: 'skull', propOpt: { color: '#6dffb0' }, homing: 5.5, seekR: 14, target: f, onHit: g => { strike(h, [g], { sneak: true, mul: .9, element: 'shadow', knock: 3, noProc: true, shake: .1, vol: .5, fx: 'souls', fxScale: .5, color: '#6dffb0' }); return true; }, trail: (x, y, z) => { puff('flame', x, y, z, rand(-.3, .3), rand(.2, .9), rand(-.3, .3), .4, .55, .05, '#3dffa0', 2.6, 0, 1); }, onEnd: (x, y, z) => G.fx.burst('souls', x, y, z, { color: '#6dffb0', scale: .4 }) });
  }

  // ── 물약 ──
  function drink() {
    if (h.dead || h.potionCd > 0) return; if (h.potions <= 0) { deny(-2, tr('물약 없음')); return; } if (h.hp >= h.stats.maxHp - .5) { deny(-2, tr('체력이 가득하다')); return; }
    h.potions--; h.potionCd = POTION.cd; healHero(h.stats.maxHp * POTION.now); potT = POTION.time; potN = h.stats.maxHp * POTION.over / POTION.time; h.slowT = 0; snd('potion', h.x, h.z); G.fx.burst('heal', h.x, .9, h.z, { color: '#ff5a6a' }); G.fx.decal('ring', h.x, h.z, { size: 1.6, color: '#ff5a6a', intensity: 2, life: .4 }); flashLight(h.x, 1.2, h.z, '#ff6a7a', 16, 5, .4);
  }

  // ── 기본 공격 ──
  const sticky = f => f === h.target ? .9 : 0;
  function findTarget() {
    const I = G.input, ay = I?.attackAim, R = K.seek; if (ay !== null && ay !== undefined && Number.isFinite(ay)) return { f: pickFoe(h, R, ay, K.ranged ? .3 : .75, 5, sticky), yaw: ay };
    if (h.stickOn) return { f: pickFoe(h, R, h.stickYaw, 1.15, 2, sticky) || pickFoe(h, K.ranged ? R : K.reach + .5, null, Math.PI, 0, sticky), yaw: h.stickYaw };
    return { f: pickFoe(h, R, h.yaw, Math.PI, .55, sticky), yaw: h.yaw };
  }
  function tryAttack(dt) {
    if (!free(h.act, 'cancelAtk')) return false; const { f, yaw } = findTarget(); h.target = f; const S = K.atk[atkT > 0 ? atkI : 0]; let L = S.step, to = yaw;
    if (f) {
      to = yawTo(h.x, h.z, f.x, f.z); if (!Number.isFinite(to)) to = h.yaw; const gap = Math.hypot(f.x - h.x, f.z - h.z) - f.r - K.reach * .62; L = clamp(gap, 0, S.lunge); if (h.stickOn && Math.abs(wrap(h.stickYaw - to)) > 1.7) L = 0;
      if (!K.ranged && !h.stickOn && gap > S.lunge + .25 && chaseT < 1.1 && (G.input.attackAim ?? null) === null) { chaseT += dt; if (h.act) h.finish(false); h.chase = f; return false; }   // 버튼만 누르고 있으면 가까운 적에게 다가간다
    }
    chaseT = 0; h.chase = null; h.finish(false); const i = atkT > 0 ? atkI : 0, T = S.dur * S.hit, s = Math.sin(to), c = Math.cos(to); let gone = 0; if (K.ranged) L = 0; else h.weaponTrail(K.trail, S.dur * Math.min(.85, S.hit + .3), cls === 'rogue' ? .13 : .16, 2, cls === 'rogue');
    h.start({
      id: 'atk', clip: S.clip, dur: S.dur, move: S.move, target: f, turn: to, cancelDodge: 0, cancelSkill: S.dur * S.cancel, cancelAtk: S.dur * S.next, cancelMove: S.dur * (S.next - .04), ev: [[Math.max(0, T - .05), () => S.arc(h, i)], [T, (_, a) => { a.turn = false; S.fn(h, a, i); }]],
      up(a) { if (a.target && live(a.target) && a.turn !== false) a.turn = yawTo(h.x, h.z, a.target.x, a.target.z); if (L > .01 && a.t < T + .03) { const k = Math.min(1, a.t / T), w = L * k * k * (3 - 2 * k) - gone; gone += w; h.shift(s * w, c * w); } },
    });
    atkI = (i + 1) % K.atk.length; atkT = S.dur + .5; return true;
  }

  // ── 조준 표시 ──
  function aimFx() {
    const A = G.input?.aiming, i = A?.slot; if (!A || h.dead || !(i > 0) || !skillOf(h, i)) { if (aim) { for (const d of aim.d) d.kill(); aim = null; } return; }
    const S = skillOf(h, i), T = i > 4 ? { kind: S.aim === 'point' ? 'circle' : S.aim === 'dir' ? 'line' : 'self', w: (S.radius || 1) * 2 } : K.aim[i] || { kind: 'self' }, bad = A.cancel || h.res < costOf(i), AC = i > 4 ? S.color : K.aimColor || K.color, col = A.cancel ? '#5a6068' : bad ? '#9a8f86' : AC, F = G.fx, rad = S.radius || 1, far = i > 4 ? S.range : K.aimFar?.(h, i) ?? S.range; /* 전설로 닿는 거리가 달라진다. 0이면 겨눌 것이 없다 */ if (!far) { if (aim) { for (const d of aim.d) d.kill(); aim = null; } return; }
    if (!aim || aim.i !== i || aim.far !== far) {
      if (aim) for (const d of aim.d) d.kill(); const R = F.decal('range', h.x, h.z, { size: far, color: AC, intensity: .8 }), d = [R]; let m = null, m2 = null;
      if (T.kind === 'line') { m = F.decal('aimLine', h.x, h.z, { w: T.w, h: far, yaw: A.yaw, size: far, color: AC, intensity: 1.5 }); if (T.spot) m2 = F.decal('aimCircle', h.x, h.z, { size: T.spot, color: AC, intensity: 1.5 }); }
      else if (T.kind === 'cone') m = F.decal('aimCone', h.x, h.z, { size: far, arc: T.arc(h), yaw: A.yaw, color: AC, intensity: 1.5 });
      else if (T.kind === 'circle') m = F.decal('aimCircle', h.x, h.z, { size: rad, color: AC, intensity: 1.7 });
      else if (T.kind === 'foe') { m = F.decal('target', h.x, h.z, { size: 1, color: AC, intensity: 2.2 }); m2 = F.decal('aimCircle', h.x, h.z, { size: .7, color: AC, intensity: 1.2 }); }
      else m = F.decal('aimCircle', h.x, h.z, { size: far, color: AC, intensity: 1.2 });
      if (m) d.push(m); if (m2) d.push(m2); aim = { i, d, R, m, m2, T, far };
    }
    const set = (d, x, z, yaw, size) => { if (!d) return; DS.x = x; DS.z = z; DS.yaw = yaw; DS.color = col; if (size) DS.size = size; else delete DS.size; d.set(DS); }, yaw = Number.isFinite(A.yaw) ? A.yaw : h.yaw, k = clamp(A.k ?? 1, 0, 1); set(aim.R, h.x, h.z, 0);
    if (T.kind === 'line' || T.kind === 'cone') { set(aim.m, h.x, h.z, yaw); if (aim.m2) { const d = far * clamp(k, .4, 1), p = landing(h, h.x + Math.sin(yaw) * d, h.z + Math.cos(yaw) * d, P2); set(aim.m2, p.x, p.z, yaw); } }
    else if (T.kind === 'circle') { const d = far * k, p = landing(h, h.x + Math.sin(yaw) * d, h.z + Math.cos(yaw) * d, P2); set(aim.m, p.x, p.z, 0); }
    else if (T.kind === 'foe') { const f = A.cancel ? null : stepTarget(h, { yaw, k }), d = far * clamp(k, .25, 1), p = landing(h, h.x + Math.sin(yaw) * d, h.z + Math.cos(yaw) * d, P2), px = p.x, pz = p.z; set(aim.m, f ? f.x : px, f ? f.z : pz, G.time * 2, f ? f.r + .7 : .01); set(aim.m2, px, pz, 0); }
    else set(aim.m, h.x, h.z, 0);
  }
  /** 마우스로 할 때: 발밑에서 포인터 쪽으로 펼친 작은 부채꼴. 포인터를 보지 않아도 어디를 칠지 안다 */
  function wayFx() {
    const y = h.dead ? null : G.input?.pointYaw ?? null; if (y === null) { way?.kill(); way = null; return; }
    if (!way || way.dead) way = G.fx.decal('aimCone', h.x, h.z, { size: 1.7, arc: .3, yaw: y, color: '#ffe6b0', intensity: .4 }); way.set({ x: h.x, z: h.z, yaw: y });
  }
  /** 지금 노리는 적의 발밑 고리 */
  function targetFx() {
    const f = h.target && live(h.target) && !h.dead && (h.fightT > 0 || atkBuf > 0) ? h.target : null; if (f !== markF) { mark?.kill(); mark = f ? G.fx.decal('target', f.x, f.z, { size: f.r + .45, color: K.aimColor || K.color, intensity: .8 }) : null; markF = f; }
    if (mark) { DS.x = f.x; DS.z = f.z; DS.yaw = G.time * 1.2; DS.color = K.aimColor || K.color; delete DS.size; mark.set(DS); }
  }

  // ── 매 프레임 ──
  function clocks(dt) {
    if (h.comboT5 > 0 && (h.comboT5 -= dt) <= 0) h.comboT5 = h.comboSlot = 0;
    for (let i = 1; i < 7; i++) { if (h.cds[i] > 0) h.cds[i] = Math.max(0, h.cds[i] - dt); if (h.cds[i] <= 0 && h.charges[i] < h.chargeMax[i] && !(h.act?.slot === i && skillOf(h, i)?.hold)) { h.charges[i]++; if (h.charges[i] < h.chargeMax[i]) h.cds[i] = h.cdMax[i]; if (skillOf(h, i)?.ult) { snd('orbHit', h.x, h.z, .5, .8); halo('glow', 10, h.x, .3, h.z, .9, .4, .7, .16, .02, K.color, 5, 2.2, 1); } } }
    if (h.dodgeN < h.dodgeMax && (h.dodgeCd -= dt) <= 0) { h.dodgeN++; h.dodgeCd = h.dodgeN < h.dodgeMax ? DODGE.recharge : 0; } else if (h.dodgeN >= h.dodgeMax) h.dodgeCd = 0;
    if (h.inv > 0) h.inv = Math.max(0, h.inv - dt); if (h.dodgeAge < 99) h.dodgeAge += dt; if (h.slowT > 0) h.slowT = Math.max(0, h.slowT - dt); if (h.comboT > 0 && (h.comboT -= dt) <= 0) { h.comboT = 0; h.combo = 0; }
    if (h.stealth > 0 && (h.stealth -= dt) <= 0) { h.stealth = 0; G.fx.burst('shadowPuff', h.x, 1, h.z, { color: K.color, scale: .5 }); } if (h.shieldT > 0 && (h.shieldT -= dt) <= 0) { h.shieldT = 0; h.shield = 0; }
    const b = h.buff; if (b.insight > 0) b.insight = Math.max(0, b.insight - dt); if (b.iron > 0) b.iron = Math.max(0, b.iron - dt); h.dr = 1 - (b.iron > 0 ? .6 : 1) * (h.ward > 0 ? .75 : 1) * (h.act?.id === 'whirl' ? .75 : 1); if (h.ward > 0) h.ward -= dt; if ((h.pastT = (h.pastT || 0) - dt) <= 0) { h.pastT = .1; const p = h.past; p.push({ x: h.x, z: h.z, hp: h.hp }); if (p.length > 30) p.shift(); } if (h.fightT > 0) h.fightT -= dt; if (atkT > 0 && (atkT -= dt) <= 0) atkI = 0; if (denyT > 0) denyT -= dt; if (h.potionCd > 0) h.potionCd = Math.max(0, h.potionCd - dt);
    if (!h.dead) { if (potT > 0) { potT -= dt; healHero(potN * dt, true); if (Math.random() < dt * 14) puff('glow', h.x + rand(-.4, .4), rand(.1, .8), h.z + rand(-.4, .4), 0, 1.7, 0, .6, .13, .02, '#ff6a78', 4, 0, 0); } if (C.resRegen > 0 || h.fightT <= 0) h.res = clamp(h.res + C.resRegen * dt, 0, h.maxRes); }
    if (zoomT > 0 && (zoomT -= dt) <= 0) h.camZoom = 1; for (let i = trails.length - 1; i >= 0; i--) if ((trails[i].t -= dt) <= 0) { trails[i].h.stop(); trails.splice(i, 1); }
  }
  function move(dt) {
    const a = h.act; let wx = 0, wz = 0; const sp = h.stats.speed * (h.slowT > 0 ? .62 : 1) * (a ? a.move ?? 0 : 1) * (h.stealth > 0 ? 1.12 : 1);
    if (h.stickOn) { wx = Math.sin(h.stickYaw) * sp * h.stickK; wz = Math.cos(h.stickYaw) * sp * h.stickK; }
    else if (h.chase && !a) { if (live(h.chase) && atkBuf > 0) { const y = yawTo(h.x, h.z, h.chase.x, h.chase.z); wx = Math.sin(y) * sp; wz = Math.cos(y) * sp; } else h.chase = null; }
    if (a && a.move === 0) { h.vx = h.vz = 0; } else { const k = damp(wx || wz ? 20 : 30, dt); h.vx += (wx - h.vx) * k; h.vz += (wz - h.vz) * k; if (!wx && !wz && Math.hypot(h.vx, h.vz) < .08) h.vx = h.vz = 0; }
    const kk = Math.exp(-9 * dt), dx = (h.vx + h.kx) * dt, dz = (h.vz + h.kz) * dt; h.kx *= kk; h.kz *= kk; if (Math.abs(h.kx) + Math.abs(h.kz) < .05) h.kx = h.kz = 0; if (dx || dz) { if (h.shift(dx, dz) && h.chase) chaseT += dt * 2; }
    const v = Math.hypot(h.vx, h.vz); if (a) { if (Number.isFinite(a.turn)) h.yaw += wrap(a.turn - h.yaw) * damp(32, dt); } else if (v > .4) h.yaw += wrap(Math.atan2(h.vx, h.vz) - h.yaw) * damp(17, dt); h.yaw = wrap(h.yaw); if (!Number.isFinite(h.yaw)) h.yaw = 0;
    if (!a && v > 1.5) { if ((stepT -= dt * v / h.stats.speed) <= 0) { stepT = K.step; snd('step', h.x, h.z, .3, rand(.9, 1.1)); puff('smoke', h.x, .08, h.z, rand(-.3, .3), .25, rand(-.3, .3), .5, .22, .7, '#4c4a4c', 1, 0, 1, 0); } } else stepT = K.step * .5;
  }
  function ents(dt) {
    const E = h.ents; let w = 0; for (let i = 0; i < E.length; i++) { const e = E[i]; let done = true; try { done = e.up(dt); } catch (x) { if (!broken) { broken = true; console.error(x); } } if (h.ents !== E) return; if (done) e.end?.(); else E[w++] = e; if (h.ents !== E) return; } E.length = w;
  }
  function looks(dt) {
    const a = h.act; let t = a?.alpha ? a.alpha(a) : 1; if (h.stealth > 0 && !(a?.id === 'dance')) t *= .4; if (h.dead) t = 1; const n = Math.abs(t - alpha) < .02 ? t : alpha + (t - alpha) * damp(a?.alpha ? 60 : 14, dt); if (n !== alpha) { alpha = n; h.rig.alpha(alpha); auraOn = null; }   // alpha()가 테두리빛을 지우므로 다시 건다
    const b = h.buff, au = b.iron > 0 ? '#ffb27a' : h.shield > 0 ? '#8fdcff' : b.insight > 0 ? '#ffe08a' : null; if (au !== auraOn) { auraOn = au; h.rig.aura(au); }
    if (dt > 0) {
      if (b.insight > 0 && Math.random() < dt * 22) puff('glow', h.x + rand(-.5, .5), rand(.1, 1.2), h.z + rand(-.5, .5), 0, rand(1, 2.2), 0, .55, .1, .01, '#ffe08a', 5, 0, 0);
      if (b.iron > 0 && Math.random() < dt * 20) { const q = rand(6.283); puff('streak', h.x + Math.sin(q) * .7, .1, h.z + Math.cos(q) * .7, 0, rand(2, 4), 0, .35, .07, 0, '#ffb27a', 4, 0, 0, 1, 1.4); }
      if (h.shield > 0 && Math.random() < dt * 20) { const q = G.time * 5 + rand(.5); puff('glow', h.x + Math.sin(q) * .75, rand(.3, 1.7), h.z + Math.cos(q) * .75, 0, 0, 0, .3, .13, .02, '#8fdcff', 4, 0, 0); }
    }
    const lo = !h.dead && h.hp < h.stats.maxHp * .28; if (lo && !low) { low = G.audio?.loop?.('lowhp') || null; low?.vol(.5); } else if (!lo && low) { low.stop(); low = null; }
  }
  h.update = dt => {
    if (!(dt >= 0)) dt = 0; dt = Math.min(dt, .1); prevX = h.x; prevZ = h.z; h.chase = null;
    if (G.real - seenAt > .3) h.held.fill(false); seenAt = G.real;   // 대화·메뉴로 멈춘 사이 놓친 '떼기'를 떼어진 것으로 친다
    clocks(dt); readInput(dt);
    if (!h.dead) {
      if (dodgeBuf > 0) tryDodge(); if (!buf && !h.act && h.held[2] && C.skills[2].hold && h.charges[2] > 0 && h.res > 32) buf = { slot: 2, aim: null, t: BUFFER, hold: true };   // 회오리 버튼을 계속 누르고 있으면 분노가 차는 대로 다시 돈다
      if (buf) trySkill(); const a = h.act; if (atkBuf > 0 && !buf && !(dodgeBuf > 0)) tryAttack(dt); else if (a && h.stickOn && atkBuf <= 0 && a.t >= (a.cancelMove ?? 99) && a.id !== 'whirl') h.finish(false);
      if (atkBuf <= 0) { chaseT = 0; if (h.fightT <= 0) h.target = null; }
      try { stepAct(dt); } catch (e) { if (!broken) { broken = true; console.error(e); } h.finish(true); }
      if (!h.dead) move(dt); skulls(dt); K.tick(h, dt);
    }
    ents(dt); if (!Number.isFinite(h.x) || !Number.isFinite(h.z)) { h.x = Number.isFinite(prevX) ? prevX : 0; h.z = Number.isFinite(prevZ) ? prevZ : 0; h.vx = h.vz = 0; }
    aimFx(); wayFx(); targetFx(); looks(dt); h.rig.update(dt, h);
  };

  // ── 맞음·죽음 ──
  h.onHurt = (n, o = {}) => {
    const k = n / h.stats.maxHp; K.hurt(h, n); h.fightT = Math.max(h.fightT, 3); h.rig.flash('#ff2a2a', clamp(.5 + k * 2, .5, 1)); snd('hurt', h.x, h.z, clamp(.5 + k * 3, .5, 1), rand(.94, 1.06)); G.shake(clamp(.12 + k * 1.8, .12, .8)); if (k > .12) G.hitstop(.05);
    h.rig.play('hurt', { dur: .26 }); if (o.knock && Number.isFinite(o.x) && (!h.act || h.act.move !== 0)) { const d = Math.hypot(h.x - o.x, h.z - o.z) || 1; h.push((h.x - o.x) / d * o.knock * .9, (h.z - o.z) / d * o.knock * .9); }
    G.fx.burst('blood', h.x, 1.1, h.z, { scale: clamp(.4 + k * 3, .4, 1.1) });
  };
  h.onDeath = (o = {}) => {
    h.finish(true); h.stopTrail(); buf = null; dodgeBuf = atkBuf = 0; h.held.fill(false); h.stealth = 0; h.inv = 0; h.y = 0; h.vx = h.vz = h.kx = h.kz = 0; h.shield = 0; potT = 0; h.camZoom = .86; zoomT = 0; h.buff.resonance = 0; h.died = true;
    let dx = -Math.sin(h.yaw), dz = -Math.cos(h.yaw); if (Number.isFinite(o.x)) { const d = Math.hypot(h.x - o.x, h.z - o.z); if (d > .05) { dx = (h.x - o.x) / d; dz = (h.z - o.z) / d; } } h.rig.alpha(1); alpha = 1; h.rig.die(dx, dz, 4); G.fx.burst('blood', h.x, 1, h.z, { scale: 1.8 }); G.shake(.8);
  };

  // ── 상태 바꾸기 ──
  const makeRig = () => { if (h.rig) { h.rig.object.parent?.remove(h.rig.object); h.rig.dispose(); } h.rig = createRig(cls, {}); G.scene?.add(h.rig.object); alpha = 1; auraOn = null; glow(); };
  const glow = () => { const w = h.gear.weapon; h.rig?.glow(w && w.rar > 0 ? RARITY[w.rar].color : null, w ? [0, .6, 1, 1.7][w.rar] + Math.min(w.up || 0, 12) * .1 : 0); };
  /** 특성·장비가 바뀐 뒤 능력치 다시 계산. 체력은 비율을 지키되 줄지는 않게 */
  h.refresh = () => {
    const old = h.stats?.maxHp; calcStats(h); h.xpNeed = SCALE.need(h.level); if (!old) h.hp = h.stats.maxHp; else if (!h.dead) h.hp = clamp(Math.round(h.hp * h.stats.maxHp / old), 1, h.stats.maxHp);
    h.maxRes = C.resMax; h.res = clamp(h.res, 0, h.maxRes); const m = K.charges(h); for (let i = 5; i < 7; i++) m[i] = skillOf(h, i) ? 1 : 0; for (let i = 0; i < 7; i++) { h.cdMax[i] = i ? (i > 4 ? (skillOf(h, i)?.cd || 0) * Math.max(.5, (1 - (h.boons?.soulCd || 0)) * (1 - h.stats.cdr)) : K.cdOf(h, i) * (1 - h.stats.cdr)) : 0; /* 흡수한 힘도 일반 스킬처럼 절반까지만 줄어든다 */ h.cds[i] = Math.min(h.cds[i], Math.max(0, h.cdMax[i] - .01)); /* 꽉 찬 값은 '방금 다 찼다'는 뜻으로도 쓰이므로 살짝 아래로 */ if (m[i] > h.chargeMax[i]) h.charges[i] += m[i] - h.chargeMax[i]; h.chargeMax[i] = m[i]; h.charges[i] = clamp(h.charges[i], 0, m[i]); }
    h.taint = taintOf(h); h.potionMax = 4; const n = h.tal('dodge3') ? 3 : DODGE.charges; if (n > h.dodgeMax) h.dodgeN += n - h.dodgeMax; h.dodgeMax = n; h.dodgeN = clamp(h.dodgeN, 0, n); glow();
  };
  /** 진행 중인 모든 것을 지운다 */
  function reset() {
    h.finish(true); h.stopTrail(); const E = h.ents; h.ents = []; for (const e of E) { try { e.end?.(); } catch { /* 이미 지워진 이펙트 */ } } if (aim) { for (const d of aim.d) d.kill(); aim = null; } mark?.kill(); mark = markF = null; way?.kill(); way = null; low?.stop(); low = null;
    buf = null; dodgeBuf = atkBuf = atkT = chaseT = potT = zoomT = denyT = 0; atkI = 0; h.held.fill(false); h.target = h.chase = h.look = h.focus = null; h.y = h.vx = h.vz = h.kx = h.kz = 0; h.stealth = h.slowT = h.lock = h.dr = h.fightT = 0; h.dodgeAge = 99; h.perfectUsed = true; h.camZoom = 1; h.shieldT = 0; h.combo = h.comboT = h.comboT5 = h.comboSlot = h.ward = 0; h.past.length = 0; h.buff.iron = 0; skullT = 3; K.reset?.(h); h.rig?.stop(); if (h.rig && alpha !== 1) h.rig.alpha(1); alpha = 1; G.lure = null;
  }
  h.place = (x, z, yaw = 0) => { reset(); h.x = prevX = x; h.z = prevZ = z; h.yaw = yaw; h.inv = .8; h.rig.update(0, h); };
  h.revive = () => { reset(); if (h.died || h.dead || h.rig.deadT > 0) makeRig(); h.died = h.dead = false; h.hp = h.stats.maxHp; h.shield = 0; h.res = C.resStart; h.cds.fill(0); for (let i = 0; i < 7; i++) h.charges[i] = h.chargeMax[i]; h.dodgeN = h.dodgeMax; h.dodgeCd = 0; h.buff.insight = 0; h.inv = 1.2; };
  h.dispose = () => { reset(); for (const f of offs) f(); offs.length = 0; h.rig.object.parent?.remove(h.rig.object); h.rig.dispose(); };

  offs.push(G.on('perfect', () => { if (G.hero !== h) return; h.zoomTo(.88, .5); h.rig.afterimage('#ffe08a', .6); halo('streak', 16, h.x, 1, h.z, .5, 9, .4, .1, 0, '#ffe08a', 6, .5, 2, 2); }));
  makeRig(); h.refresh(); return h;
}
