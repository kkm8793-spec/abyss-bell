// 흡수한 힘: 보스에게서 얻은 스킬 두 개를 s5·s6에 끼워 쓴다. 규약은 SOULS.md, 수치는 data.js의 SOULS
// h.souls = { 힘: 0~3 }(다시 흡수할수록 강해진다), h.equip = [s5, s6], h.comboT5: 조합을 이을 수 있는 남은 초, h.comboSlot: 이어 누를 버튼(0이면 없음)
import { G, clamp, rand, yawTo } from './core.js';
import { CLASSES, COMBOS, SOULS } from './data.js';
import { addStatus, foesIn, healHero } from './combat.js';
import { bestSpot, flashLight, halo, landing, later, live, puff, smash, snd, strike } from './player-common.js';

const IDS = Object.keys(SOULS), WINDOW = 4;
export const soulOf = (h, id) => h?.souls?.[id] || 0;
/** 겹칠 때의 피해 배율: 1, 1.35, 1.6 */
export const power = n => [0, 1, 1.35, 1.6][clamp(n, 0, 3)];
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
const comboFor = (h, id) => h.comboT5 > 0 && COMBOS.find(c => c.need[1] === id && c.need[0] === h.comboBy) || null;
function link(h, id, x, z) { const c = COMBOS.find(c => c.need[0] === id && h.equip.includes(c.need[1])); if (!c) return; h.comboT5 = WINDOW; h.comboBy = id; h.comboAt = { x, z }; h.comboSlot = 5 + h.equip.indexOf(c.need[1]); }
export function castSoul(h, i, aim) {
  const id = h.equip[i - 5], S = SOULS[id], c = comboFor(h, id); if (!S) return; const [far, self] = CAST[h.cls];
  if (id === 'digger') {
    const p = aim ? landing(h, h.x + Math.sin(aim.yaw) * S.range * clamp(aim.k ?? 1, 0, 1), h.z + Math.cos(aim.yaw) * S.range * clamp(aim.k ?? 1, 0, 1)) : bestSpot(h, S.range, S.radius, SPOT) ? SPOT : landing(h, h.x + Math.sin(h.yaw) * 4, h.z + Math.cos(h.yaw) * 4), x = p.x, z = p.z, yaw = Math.hypot(x - h.x, z - h.z) > .3 ? yawTo(h.x, h.z, x, z) : h.yaw;
    h.start({ id: 'soul', clip: far, dur: .5, move: 0, turn: yaw, cancelDodge: .12, cancelSkill: .3, cancelAtk: .36, cancelMove: .32 }); G.fx.decal('rune', x, z, { size: S.radius, color: S.color, life: .8, intensity: .7 }); snd('dig', x, z, 1, .7); later(h, .2, () => grasp(h, S, power(soulOf(h, id)), x, z));
  } else {
    h.start({ id: 'soul', clip: self, dur: .55, move: .5, cancelDodge: .1, cancelSkill: .3, cancelAtk: .4, cancelMove: .4 }); const at = c ? h.comboAt : null, n = power(soulOf(h, id)) * (c ? 1.8 : 1);
    if (c) { h.comboT5 = h.comboSlot = 0; G.ui?.number(at.x, 3, at.z, c.name, 'crit', '#ffb27a'); G.hitstop(.06); G.demon?.rise('ult'); G.emit('combo', c); } for (let k = 0; k < 3; k++) later(h, .12 + k * .42, () => beat(h, S, n, k, at));
  }
}

// ── 무덤의 손아귀: 끌어모으고 붙잡는다 ──
function hand(h, x, z, yaw, scale, t) { const p = G.fx.prop('gravehand', { color: '#d79a62', scale }); if (!p) return; p.set(x, 0, z, yaw, 0); h.add({ up(dt) { t -= dt; if (t < .25) p.alpha(Math.max(0, t / .25)); return t <= 0; }, end() { p.kill(); } }); }
function grasp(h, S, n, x, z) {
  const R = S.radius, c = S.color, F = foesIn(x, z, R).filter(live); smash(x, z, R); snd('slam', x, z, .9, .8); snd('dig', x, z, 1, 1); G.shake(.55);
  G.fx.decal('crack', x, z, { size: R * .75, color: c, life: 2.2 }); G.fx.decal('ring', x, z, { size: R, color: c, intensity: 2, life: .45 }); G.fx.burst('dust', x, .1, z, { scale: 1.7 }); flashLight(x, 1.5, z, c, 30, 9, .6);
  hand(h, x, z, rand(6.28), 2.5, 1.5); for (let i = 0; i < 7; i++) { const a = i * .898 + rand(-.2, .2), r = R * rand(.5, .85); later(h, i * .025, () => { const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; hand(h, px, pz, a + Math.PI, rand(1.1, 1.6), 1.25); puff('smoke', px, .2, pz, 0, 1.2, 0, .7, .3, 1.1, '#5a4a3c', 1, 0, 1, 0); }); }
  strike(h, F, { mul: S.mul * n, element: 'shadow', skill: true, noProc: true, sneak: true, ox: x, oz: z, sound: 'hitHeavy', stop: .05, shake: .2, fx: 'boneRise', fxScale: .5, color: c });
  const held = F.filter(live); for (const f of held) { addStatus(f, 'stun', 1.2); if (f.boss) continue; const w = Math.min(1, 1.5 / Math.sqrt(f.mass || 1)); let t = .34; h.add({ up(dt) { if (!live(f)) return true; t -= dt; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), go = Math.min(Math.max(0, d - f.r - .35), 17 * w * dt); if (d > .01 && go > 0) { if (G.level?.move) G.level.move(f, dx / d * go, dz / d * go, f.r); else { f.x += dx / d * go; f.z += dz / d * go; } } return t <= 0; } }); }
  if (F.length) link(h, 'digger', x, z);
}

// ── 굶주린 심장: 세 번 뛴다. at이 있으면 그 자리에서 ──
function beat(h, S, n, i, at) {
  if (h.dead) return; const x = at ? at.x : h.x, z = at ? at.z : h.z, R = S.radius * (at ? 1.12 : 1), c = S.color, last = i === 2;
  snd('heart', x, z, 1, 1 + i * .07); G.shake(last ? .75 : .45); G.input?.vibrate?.(last ? 45 : 25); G.fx.shock(x, 1, z, { radius: R, strength: last ? .5 : .3, life: .45 }); G.fx.decal('ring', x, z, { size: R, color: c, intensity: 2.4, life: .45 }); G.fx.decal('crack', x, z, { size: R * .5, color: c, life: 1.2 }); flashLight(x, 1.4, z, c, last ? 24 : 14, 9, .35);
  G.fx.burst('embers', x, .8, z, { color: c, scale: last ? 1.2 : .8 }); halo('streak', 18, x, .7, z, .5, 11, .38, .11, 0, '#ff8a5a', 4, .6, 3, 2.2); if (at && last) G.fx.burst('explosion', x, .7, z, { color: c, scale: 1 });
  smash(x, z, R); const r = strike(h, foesIn(x, z, R), { mul: S.mul * n * (last ? 1.3 : 1), element: 'blood', skill: true, noProc: true, sneak: true, ox: x, oz: z, knock: last ? 9 : at ? 0 : 3, sound: 'hitHeavy', vol: .6, stop: last ? .06 : .025, fx: 'blood', fxScale: .8 });
  if (r.n) healHero(h.stats.maxHp * .06);
}
