// 흡수한 힘: 보스에게서 얻은 스킬 두 개를 s5·s6에 끼워 쓴다. 규약은 SOULS.md, 수치는 data.js의 SOULS
// h.souls = { 힘: 0~3 }(다시 흡수할수록 강해진다), h.equip = [s5, s6], h.comboT5: 조합을 이을 수 있는 남은 초, h.comboSlot: 이어 누를 버튼(0이면 없음)
import { tr } from './lang.js';
import { G, clamp, rand, yawTo } from './core.js';
import { CLASSES, COMBOS, SOULS } from './data.js';
import { ELCOL, TWIST } from './pact-twist.js';
import { addStatus, foesIn, healHero } from './combat.js';
import { bestSpot, flashLight, halo, landing, later, live, pickFoe, puff, shoot, smash, snd, strike } from './player-common.js';

const IDS = Object.keys(SOULS), WINDOW = 4;
export const soulOf = (h, id) => h?.souls?.[id] || 0;
/** 겹칠 때의 피해 배율: 1, 1.2, 1.35. 다 겹쳐도 궁극기 한 번을 넘지 않게 잡았다 */
export const power = n => [0, 1, 1.2, 1.35][clamp(n, 0, 3)];
export const taintOf = h => Math.min(3, IDS.reduce((s, k) => s + (soulOf(h, k) ? SOULS[k].taint : 0), 0));
/** 저장을 고친다. old: 삼키거나 태우던 때의 저장({eat, burn}) — 어느 쪽을 골랐든 흡수한 것으로 친다 */
export function mendSouls(s, old) { const o = {}; for (const k of IDS) { const v = s?.[k] ?? (old?.[k]?.eat || 0) + (old?.[k]?.burn || 0); o[k] = Number.isFinite(v) ? clamp(Math.round(v), 0, 3) : 0; } return o; }
export function mendEquip(e, souls) { const own = IDS.filter(k => souls[k]), o = [0, 1].map(i => own.includes(e?.[i]) ? e[i] : null); if (o[0] && o[0] === o[1]) o[1] = null; if (!Array.isArray(e)) for (const k of own) { const i = o.indexOf(null); if (i >= 0 && !o.includes(k)) o[i] = k; } return o; }
/** 버튼 번호의 스킬. 1~4 직업 스킬, 5·6 끼운 힘(없으면 null) */
export const skillOf = (h, i) => i < 5 ? CLASSES[h.cls].skills[i] : SOULS[h.equip?.[i - 5]] || null;
/** slot 0|1에 id를 끼운다. 다른 칸에 있던 것이면 두 칸을 맞바꾼다 */
export function equipSoul(h, slot, id) {
  if (id && !soulOf(h, id) || slot !== 0 && slot !== 1) return false; const e = h.equip, was = id ? e.indexOf(id) : -1, a = slot + 5, b = 6 - slot; if (was === slot) return false;
  if (was >= 0) { e[was] = e[slot]; [h.cds[a], h.cds[b]] = [h.cds[b], h.cds[a]]; [h.charges[a], h.charges[b]] = [h.charges[b], h.charges[a]]; } else h.cds[a] = 0; e[slot] = id || null; h.comboT5 = h.comboSlot = 0; h.refresh(); for (const i of [5, 6]) if (h.cds[i] <= 0) h.charges[i] = h.chargeMax[i]; G.emit('souls'); return true;
}
/** 새로 흡수한다. 빈 칸이 있으면 바로 끼워진다 */
export function absorb(h, id) { h.souls[id] = Math.min(3, soulOf(h, id) + 1); const i = h.equip.indexOf(null); if (!h.equip.includes(id) && i >= 0) equipSoul(h, i, id); else { h.refresh(); G.emit('souls'); } }

// ── 쓰기 ──
const CAST = { knight: ['atk3', 'atk3'], mage: ['castUp', 'nova'], rogue: ['throw', 'channel'], gunner: ['plant', 'plant'], witch: ['raise', 'raise'], lancer: ['atk4', 'spin'] }, SPOT = { x: 0, z: 0 };
/** 조합이 이어지는가. 이어지면 그 조합 */
const twist = (h, id) => TWIST[id]?.[h.cls] || {};
const comboFor = (h, id) => h.comboT5 > 0 && COMBOS.find(c => c.need[1] === id && c.need[0] === h.comboBy) || null;
function link(h, id, x, z) { const c = COMBOS.find(c => c.need[0] === id && h.equip.includes(c.need[1])); if (c && h.cds[5 + h.equip.indexOf(c.need[1])] > WINDOW) return; if (!c) return; h.comboT5 = WINDOW; h.comboBy = id; h.comboAt = { x, z }; h.comboSlot = 5 + h.equip.indexOf(c.need[1]); }
const at2 = (h, S, aim, far = 4) => { if (aim) { const d = S.range * clamp(aim.k ?? 1, 0, 1); return landing(h, h.x + Math.sin(aim.yaw) * d, h.z + Math.cos(aim.yaw) * d); } return bestSpot(h, S.range, S.radius, SPOT) ? SPOT : landing(h, h.x + Math.sin(h.yaw) * far, h.z + Math.cos(h.yaw) * far); };
const yawOf = (h, S, aim) => { if (aim) return aim.yaw; const f = pickFoe(h, S.range + 1); return f ? yawTo(h.x, h.z, f.x, f.z) : h.yaw; };
/** 제자리·한 점·방향 스킬의 몸짓 */
function pose(h, clip, yaw, dur = .5, move = 0) { h.start({ id: 'soul', clip, dur, move, turn: yaw, cancelDodge: .12, cancelSkill: .3, cancelAtk: .36, cancelMove: .32 }); }
export function castSoul(h, i, aim) {
  const id = h.equip[i - 5], S = SOULS[id]; if (!S) return; const c = comboFor(h, id), at = c ? h.comboAt : null, n = power(soulOf(h, id)) * (1 + (c ? .5 : 0) + (h.boons?.soul || 0)); /* 조합과 은총은 더한다: 곱하면 궁극기보다 세진다 */
  if (c) { h.comboT5 = h.comboSlot = 0; const p = at || h; G.ui?.number(p.x, 3, p.z, c.name, 'crit', S.color); G.hitstop(.06); G.demon?.rise('ult'); G.emit('combo', c); }
  CASTS[id](h, S, n, aim, at, CAST[h.cls]);
}
const CASTS = {
  digger(h, S, n, aim, at, [far]) { const p = at2(h, S, aim), x = p.x, z = p.z; pose(h, far, Math.hypot(x - h.x, z - h.z) > .3 ? yawTo(h.x, h.z, x, z) : h.yaw); G.fx.decal('rune', x, z, { size: S.radius, color: S.color, life: .8, intensity: .7 }); snd('dig', x, z, 1, .7); later(h, .2, () => grasp(h, S, n, x, z)); },
  ringer(h, S, n, aim, at, [, self]) { pose(h, self, h.yaw, .55, .5); for (let k = 0; k < 3; k++) later(h, .12 + k * .42, () => beat(h, S, n, k, at, twist(h, 'ringer'))); },
  // 쇠고리 셋이 몸 둘레를 돈다
  prior(h, S, n, aim, at, [, self]) {
    pose(h, self, h.yaw, .45, .6); snd('clang', h.x, h.z, .9, .8); const W = twist(h, 'prior'), T = W.dur || 5; h.ward = T; W.start?.(h); const R = 2.3 * (W.wide || 1), RR = S.radius * (W.wide || 1), P = [0, 1, 2].map(() => G.fx.prop('chain', { color: S.color, scale: 2.3 })), seen = new Map(); let t = 0, tick = 0;
    h.add({ up(dt) {
      t += dt; const r = R * Math.min(1, t / .25) * clamp((T - t) / .3, 0, 1); for (let i = 0; i < 3; i++) { const a = t * 4.6 + i * 2.094, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; const b = a - .55; P[i]?.span ? P[i].span(h.x + Math.sin(b) * r, .95, h.z + Math.cos(b) * r, x, 1.05, z) : P[i]?.set(x, 1, z, a); for (let q = 0; q < 2; q++) { const w = a - rand(0, .5); puff('glow', h.x + Math.sin(w) * r, 1 + rand(-.12, .12), h.z + Math.cos(w) * r, 0, .2, 0, .26, .2, .02, S.color, 2.6, 0, 1); } if (Math.random() < dt * 30) puff('streak', x, 1, z, Math.cos(a) * 5, rand(1, 3), -Math.sin(a) * 5, .3, .07, 0, '#ffe6b8', 4, 9, 1, .5, 1.8); }
      if ((tick -= dt) <= 0) { tick = .12; const F = foesIn(h.x, h.z, RR).filter(f => live(f) && (seen.get(f) || 0) < t); for (const f of F) seen.set(f, t + .55); if (F.length) { strike(h, F, { mul: S.mul * n, element: 'phys', skill: true, noProc: true, sneak: true, knock: W.knock || 2.5, sound: 'clang', vol: .45, stop: .012, shake: .08, fx: 'spark', fxScale: .8, color: S.color }); W.hit?.(h, F, n); link(h, 'prior', h.x, h.z); } smash(h.x, h.z, RR * .8); }
      return t >= T || h.dead;
    }, end() { for (const p of P) p?.kill(); h.ward = 0; W.done?.(h); } });
  },
  // 항아리를 던져 독 웅덩이
  embalm(h, S, n, aim, at, [far]) {
    const p = at || at2(h, S, aim), x = p.x, z = p.z, x0 = h.x, z0 = h.z, b = G.fx.prop('bomb', { color: S.color, scale: 1.4 }); pose(h, far, Math.hypot(x - x0, z - z0) > .3 ? yawTo(x0, z0, x, z) : h.yaw); snd('swing2', x0, z0, .7, .8); let t = 0;
    h.add({ up(dt) { t += dt; const k = Math.min(1, t / .42); b?.set(x0 + (x - x0) * k, 1.4 + Math.sin(k * Math.PI) * 2.6 - k * 1.2, z0 + (z - z0) * k, t * 9, t * 7); if (k < 1) return false; pool(h, S, n, x, z); return true; }, end() { b?.kill(); } });
  },
  // 등불을 세운다
  lamp(h, S, n, aim, at, [far]) {
    const p = at || at2(h, S, aim, 3), x = p.x, z = p.z, c = S.color; pose(h, far, Math.hypot(x - h.x, z - h.z) > .3 ? yawTo(h.x, h.z, x, z) : h.yaw); snd('fire', x, z, .8); if (at) { G.fx.burst('explosion', x, .6, z, { color: '#c8e05a', scale: 1.5 }); smash(x, z, 4); snd('boom', x, z, .9); G.shake(.5); strike(h, foesIn(x, z, 4), { mul: 2 * n, element: 'fire', skill: true, noProc: true, sneak: true, ox: x, oz: z, knock: 6, sound: 'hitHeavy' }); }
    const W = twist(h, 'lamp'); W.start?.(h, x, z); const orb = G.fx.prop('orb', { color: c, scale: 1.1 }), ring = G.fx.decal('ring', x, z, { size: 1.4, color: c, life: .6 }); void ring; const glow = G.fx.decal('rune', x, z, { size: 1.3, color: c, life: 7, intensity: .8 }), li = G.fx.light(x, 2, z, { color: c, intensity: 16, dist: 9, life: 7 }); let t = 0, cd = .25, shotN = 0;
    h.add({ up(dt) { t += dt; orb?.set(x, 1.7 + Math.sin(t * 2.4) * .08, z, t); if (Math.random() < dt * 14) puff('flame', x + rand(-.1, .1), 1.8, z + rand(-.1, .1), 0, 1.2, 0, .4, .3, .05, c, 2.4, 0, 1); if (W.near && Math.hypot(h.x - x, h.z - z) < 4.5) W.near(h, dt); if ((cd -= dt) <= 0) { const L = []; for (const g of G.foes) { if (!live(g)) continue; const d = Math.hypot(g.x - x, g.z - z); if (d < 8.5 && (!G.level || G.level.los(x, z, g.x, g.z))) L.push([d - (W.pick?.(g) || 0), g]); } L.sort((a, b) => a[0] - b[0]); cd = L.length ? .5 : .15;
      for (const [, f] of L.slice(0, W.shots || 1)) { const q = shotN++, el = W.el?.(q) || 'fire', col = W.el ? ELCOL[el] : c; snd(el === 'ice' ? 'boltIce' : el === 'light' ? 'boltLight' : 'boltFire', x, z, .5, 1.15); shoot(h, { x, z, y: 1.7, yaw: yawTo(x, z, f.x, f.z), speed: 13, range: 10, r: .35, prop: el === 'ice' ? 'icebolt' : 'firebolt', propOpt: { color: col }, homing: 3, seekR: 9, target: f, onHit: g => { strike(h, [g], { mul: S.mul * n * (W.amp?.(g) || 1), element: el, skill: true, noProc: true, sneak: true, knock: 1.5, sound: null, fx: 'fireImpact', fxScale: .45, color: col }); if (el === 'fire') addStatus(g, 'burn', 2, { dps: h.stats.atk * .2 }); W.shot?.(h, g, q); return true; }, trail: (px, py, pz) => puff('flame', px, py, pz, 0, .4, 0, .3, .35, .05, col, 2, 0, 1) }); } } return t >= 7; }, end() { orb?.kill(); glow?.kill?.(); li?.kill?.(); } });
  },
  // 끓는 물결
  bather(h, S, n, aim, at, [, self]) {
    const W = twist(h, 'bather'), yaw = yawOf(h, S, aim); pose(h, self, yaw, W.ride ? .6 : .5); snd('nova', h.x, h.z, .9, .8); W.start?.(h); if (W.cold) snd('freeze', h.x, h.z, .6); const on = { any: false }; for (const o of W.yaws || [0]) wave(h, S, n * (W.share || 1), yaw + o, W, on);
  },
  // 재운다
  sleep(h, S, n, aim, at, [, self]) {
    const W = twist(h, 'sleep'); pose(h, self, h.yaw, .55, .3); const x = h.x, z = h.z; snd('whisper', x, z, 1, .7); snd('freeze', x, z, .5, .6); G.fx.decal('rune', x, z, { size: S.radius, color: S.color, life: 1.2, intensity: .35 }); for (let i = 0; i < 3; i++) later(h, .1 + i * .14, () => { G.fx.decal('ring', x, z, { size: S.radius, color: S.color, life: .9, intensity: .8 }); halo('feather', 14, x, 1.2, z, 2 + i * 1.5, 1.2, 1.6, .16, .05, '#d8d0ff', 1.6, .3, 1); });
    later(h, .3, () => { const F = foesIn(x, z, S.radius).filter(live); strike(h, F, { mul: S.mul * n, element: 'shadow', skill: true, noProc: true, sneak: true, sound: null, fx: 'arcane', fxScale: .4, color: S.color }); for (const f of F) if (live(f)) { addStatus(f, 'stun', W.dur || 3); addStatus(f, 'asleep', W.dur || 3); G.ui?.number(f.x, (f.h || 1.8) + .5, f.z, tr('쿨쿨'), 'info', '#cfc6ff'); } W.done?.(h, F, x, z); if (F.length) link(h, 'sleep', x, z); });
  },
  // 3초 전으로
  warden(h, S, n, aim, at, [, self]) {
    const W = twist(h, 'warden'), old = h.past[0] || h, x0 = h.x, z0 = h.z, p = landing(h, old.x, old.z), x = p.x, z = p.z, gate = (gx, gz) => { G.fx.burst('arcane', gx, 1, gz, { color: S.color, scale: 1.2 }); G.fx.shock(gx, 1, gz, { radius: S.radius, strength: .5, life: .4 }); G.fx.decal('ring', gx, gz, { size: S.radius, color: S.color, life: .5, intensity: 2 }); G.fx.beam(gx, gz, { color: S.color, height: 6, width: .9, life: .5 }); flashLight(gx, 1.5, gz, S.color, 26, 9, .4); smash(gx, gz, S.radius); strike(h, foesIn(gx, gz, S.radius), { mul: S.mul * n, element: 'light', skill: true, noProc: true, sneak: true, ox: gx, oz: gz, knock: 7, sound: 'hitHeavy', stop: .04, shake: .25, fx: 'lightHit', color: S.color, each: f => W.hit?.(h, f) }); };
    h.rig.afterimage(S.color, .8); snd('gate', x0, z0, .8, 1.4); snd('blink', x, z, .9, .8); h.inv = Math.max(h.inv, .45); h.setPos(x, z); if (old.hp > h.hp) healHero(old.hp - h.hp); gate(x0, z0); W.left?.(h, x0, z0); pose(h, self, h.yaw, .4, .4); W.back?.(h, x, z); later(h, .12, () => gate(h.x, h.z)); h.past.length = 0; link(h, 'warden', x, z);
  },
  // 거인의 망치가 세 번
  echo(h, S, n, aim, at, [far]) {
    const W = twist(h, 'echo'), yaw = yawOf(h, S, aim), x0 = h.x, z0 = h.z, N = W.fan ? W.fan.length : W.count || 3; pose(h, far, yaw, .55); for (let k = 0; k < N; k++) later(h, W.fan ? .2 + k * .06 : .16 + k * .26, () => {
      const q = yaw + (W.fan ? W.fan[k] : 0), d = W.fan ? 6.2 : 2.4 + k * (N > 3 ? 2.8 : 3.5), x = x0 + Math.sin(q) * d, z = z0 + Math.cos(q) * d; if (G.level && !G.level.los(x0, z0, x, z)) return; const g = W.fan ? 1 : k, R = S.radius + g * .25, el = W.el?.(k), col = el ? ELCOL[el] : S.color;
      G.fx.burst('slam', x, .05, z, { scale: 1.2 + g * .25 }); G.fx.decal('crack', x, z, { size: R, color: col, life: 2.5 }); G.fx.decal('ring', x, z, { size: R * 1.15, color: col, life: .4, intensity: 2 }); G.fx.shock(x, .6, z, { radius: R * 1.4, strength: W.fan ? .2 : .4, life: .35 }); G.fx.beam(x, z, { color: col, height: 7, width: .7, life: .22 }); flashLight(x, 1.4, z, col, W.fan ? 14 : 24, 9, .3); if (el) G.fx.burst(el === 'fire' ? 'fireImpact' : el === 'ice' ? 'iceBurst' : 'lightHit', x, .6, z, { scale: el === 'ice' ? .5 : 1.2 });
      snd('slam', x, z, 1, .95 - g * .1); G.shake(.35 + g * .12); G.input?.vibrate?.(25); smash(x, z, R); const F = foesIn(x, z, R).filter(live); strike(h, F, { mul: S.mul * n * (W.fan ? 1.35 : 1 + k * .15), element: el || 'phys', skill: true, noProc: true, sneak: true, ox: x, oz: z, knock: 5, stagger: .5, sound: 'hitHeavy', stop: .045, fx: 'dust', each: f => addStatus(f, 'stun', .7) }); W.slam?.(h, k, F, x, z, R, n);
    });
  },
};
function wave(h, S, n, yaw, W, on) {
  const s = Math.sin(yaw), c = Math.cos(yaw), col = W.cold ? '#a8ecff' : S.color, P = [-1.25, 0, 1.25].map(o => [o, G.fx.prop('wave', { color: col, scale: 1.25 })]), x0 = h.x, z0 = h.z; let hit = new Set(), d = .8, dir = 1, ride = !!W.ride;
  h.add({ up(dt) {
    d += 15 * dt * dir; const x = x0 + s * d, z = z0 + c * d;
    if (dir > 0 && (d > S.range || G.level?.blocked(x, z, .2))) { const b = Math.min(d, S.range) - 15 * dt; if (W.back) { dir = -1; hit = new Set(); return false; } W.stop?.(h, x0 + s * b, z0 + c * b); return true; } if (dir < 0 && d < .6) return true;
    if (ride && (h.dead || h.act?.id === 'dodge')) ride = false; if (ride) { const p = landing(h, x - s * .9, z - c * .9); if (Math.hypot(p.x - h.x, p.z - h.z) < 2.2) { h.setPos(p.x, p.z); h.yaw = yaw; h.inv = Math.max(h.inv, .15); if (Math.random() < dt * 14) h.rig.afterimage?.('#7fd8e8', .3); } }
    for (const [o, p] of P) p?.set(x + c * o, .7, z - s * o, dir > 0 ? yaw : yaw + Math.PI); for (let i = 0; i < (W.yaws ? 2 : 3); i++) { const o = rand(-2, 2); if (i && W.yaws && Math.random() < .5) continue; puff(i ? 'smoke' : W.cold ? 'shard' : 'drop', x + c * o, rand(.2, 1), z - s * o, s * 3 * dir, rand(1, 2.4), c * 3 * dir, i ? .7 : .35, i ? .4 : .09, i ? 1.1 : .02, i ? '#6fc4d6' : col, i ? .32 : 2.2, i ? 0 : 7, 1, 1); }
    smash(x, z, 1.6); const F = G.foes.filter(f => live(f) && !hit.has(f) && Math.abs((f.x - x) * s + (f.z - z) * c) < 1 + f.r && Math.abs((f.x - x) * c - (f.z - z) * s) < S.radius + f.r); if (!F.length) return false; for (const f of F) hit.add(f);
    strike(h, F, { mul: S.mul * n * (W.amp?.(clamp(d / S.range, 0, 1)) || 1) * (dir < 0 ? .7 : 1), element: 'ice', skill: true, noProc: true, sneak: true, dirX: s * dir, dirZ: c * dir, knock: W.cold ? 3 : W.ride ? 4 : 9, stagger: .35, sound: 'hitHeavy', vol: .7, stop: .03, shake: .2, fx: W.cold ? 'iceShatter' : 'spark', fxScale: W.cold ? .4 : 1, color: col, each: f => { if (!W.cold) addStatus(f, 'burn', 3, { dps: h.stats.atk * .5 }); W.hit?.(h, f); } });
    if (!on.any) { on.any = true; link(h, 'bather', x, z); } return false;
  }, end() { for (const [, p] of P) p?.kill(); } });
}
function pool(h, S, n, x, z) {
  const W = twist(h, 'embalm'), R = S.radius * (W.wide || 1), c = S.color; smash(x, z, R); snd('shatter', x, z, .7, .8); snd('burst', x, z, .6, .8); G.fx.burst('smokeCloud', x, .3, z, { color: c, scale: .5 }); G.fx.decal('ring', x, z, { size: R, color: c, life: .5, intensity: 2 }); const D = [G.fx.decal('smoke', x, z, { size: R * 1.1, color: c, life: 5.2, intensity: .9 }), G.fx.decal('rune', x, z, { size: R, color: c, life: 5.2, intensity: .28 })]; let t = 0, tick = 0, k = 0;
  h.add({ up(dt) { t += dt; if (Math.random() < dt * 26) { const a = rand(6.28), r = Math.sqrt(Math.random()) * R; puff('glow', x + Math.sin(a) * r, .1, z + Math.cos(a) * r, 0, rand(.6, 1.6), 0, .7, .12, .03, c, 3, 0, 0); } if ((tick -= dt) <= 0) { tick = .5; const F = foesIn(x, z, R).filter(live); W.tick?.(h, F, Math.hypot(h.x - x, h.z - z) < R, x, z, k++); if (F.length) { strike(h, F, { mul: S.mul * n, element: 'shadow', skill: true, noProc: true, sneak: true, sound: null, color: c }); for (const f of F) { addStatus(f, 'hunted', .8); addStatus(f, 'poison', 2, { dps: h.stats.atk * .25 }); } if (t < 4.5) link(h, 'embalm', x, z); } } if (t < 5) return false; W.dry?.(h, x, z, n); return true; }, end() { for (const d of D) d?.kill?.(); } });
}

// ── 무덤의 손아귀: 끌어모으고 붙잡는다 ──
function hand(h, x, z, yaw, scale, t) { const p = G.fx.prop('gravehand', { color: '#d79a62', scale }); if (!p) return; p.set(x, 0, z, yaw, 0); h.add({ up(dt) { t -= dt; if (t < .25) p.alpha(Math.max(0, t / .25)); return t <= 0; }, end() { p.kill(); } }); }
function grasp(h, S, n, x, z) {
  const R = S.radius, c = S.color, F = foesIn(x, z, R).filter(live); smash(x, z, R); snd('slam', x, z, .9, .8); snd('dig', x, z, 1, 1); G.shake(.55);
  G.fx.decal('crack', x, z, { size: R * .75, color: c, life: 2.2 }); G.fx.decal('ring', x, z, { size: R, color: c, intensity: 2, life: .45 }); G.fx.burst('dust', x, .1, z, { scale: 1.7 }); flashLight(x, 1.5, z, c, 30, 9, .6);
  hand(h, x, z, rand(6.28), 2.5, 1.5); for (let i = 0; i < 7; i++) { const a = i * .898 + rand(-.2, .2), r = R * rand(.5, .85); later(h, i * .025, () => { const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; hand(h, px, pz, a + Math.PI, rand(1.1, 1.6), 1.25); puff('smoke', px, .2, pz, 0, 1.2, 0, .7, .3, 1.1, '#5a4a3c', 1, 0, 1, 0); }); }
  strike(h, F, { mul: S.mul * n, element: 'shadow', skill: true, noProc: true, sneak: true, ox: x, oz: z, sound: 'hitHeavy', stop: .05, shake: .2, fx: 'boneRise', fxScale: .5, color: c });
  const held = F.filter(live); for (const f of held) { addStatus(f, 'stun', 1.2); if (f.boss) continue; const w = Math.min(1, 1.5 / Math.sqrt(f.mass || 1)); let t = .34; h.add({ up(dt) { if (!live(f)) return true; t -= dt; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), go = Math.min(Math.max(0, d - f.r - .35), 17 * w * dt); if (d > .01 && go > 0) { if (G.level?.move) G.level.move(f, dx / d * go, dz / d * go, f.r); else { f.x += dx / d * go; f.z += dz / d * go; } } return t <= 0; } }); }
  twist(h, 'digger').held?.(h, held, x, z); if (F.length) link(h, 'digger', x, z);
}

// ── 굶주린 심장: 세 번 뛴다. at이 있으면 그 자리에서 ──
function beat(h, S, n, i, at, W) {
  if (h.dead) return; const x = at ? at.x : h.x, z = at ? at.z : h.z, R = S.radius * (at ? 1.12 : 1) * (W.far || 1), el = W.el?.(i), c = el ? ELCOL[el] : S.color, last = i === 2;
  snd('heart', x, z, 1, 1 + i * .07); G.shake(last ? .75 : .45); G.input?.vibrate?.(last ? 45 : 25); G.fx.shock(x, 1, z, { radius: R, strength: last ? .5 : .3, life: .45 }); G.fx.decal('ring', x, z, { size: R, color: c, intensity: 2.4, life: .45 }); G.fx.decal('crack', x, z, { size: R * .5, color: c, life: 1.2 }); flashLight(x, 1.4, z, c, last ? 24 : 14, 9, .35);
  G.fx.burst('embers', x, .8, z, { color: c, scale: last ? 1.2 : .8 }); halo('streak', 18, x, .7, z, .5, 11, .38, .11, 0, '#ff8a5a', 4, .6, 3, 2.2); if (at && last) G.fx.burst('explosion', x, .7, z, { color: c, scale: 1 });
  smash(x, z, R); const F = foesIn(x, z, R).filter(live), out = W.edge ? F.filter(f => Math.hypot(f.x - x, f.z - z) > R * .55) : null; if (out?.length) strike(h, out, { mul: S.mul * n * (W.edge - 1), element: 'blood', skill: true, noProc: true, sneak: true, minor: true, sound: null, fx: 'swordHit', fxScale: .7, color: '#dfe6ff' });
  const r = strike(h, F, { mul: S.mul * n * (last ? 1.3 : 1), element: el || 'blood', skill: true, noProc: true, sneak: true, ox: x, oz: z, knock: last ? 9 : at ? 0 : 3, sound: 'hitHeavy', vol: .6, stop: last ? .06 : .025, fx: 'blood', fxScale: .8 });
  if (r.n) healHero(h.stats.maxHp * .06); W.beat?.(h, i, F, x, z, n);
}
