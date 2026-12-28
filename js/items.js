// 아이템 생성, 능력치 계산
import { tr } from './lang.js';
import { AFFIX, BASES, CLASSES, COMMON_TALENTS, LEGENDS, PREFIX, RARITY, SLOTS, UPGRADE } from './data.js';
import { chance, pick, rand } from './core.js';
let uid = Date.now() % 1e9;
/** 전설이 떨어질 확률에 곱하는 값. 광고를 켠 판에서는 광고 상자가 전설을 늘 주므로 main이 낮춘다(광고가 없는 판에서 낮추면 전설을 얻을 길이 없다) */
export const DROP = { legend: 1 };
const affRoll = (a, ilvl, rar) => Math.max(1, Math.round((rand(...AFFIX[a].roll) + AFFIX[a].grow * (ilvl - 1)) * (rar === 3 ? 1.2 : 1)));
/** 옵션 다시 뽑기: i번째 옵션을 대신할 후보 둘. 다른 줄에 이미 있는 것은 안 나온다(같은 종류가 다른 수치로 나올 수는 있다). it.pick에 담아 두고 repick이 정한다 */
export function reroll(it, i) {
  const has = new Set(it.aff.filter((_, j) => j !== i).map(a => a[0])), keys = Object.keys(AFFIX).filter(a => !has.has(a) && (a !== 'speed' || it.slot === 'boots' || chance(.3))).sort(() => Math.random() - .5), [k, v] = it.aff[i], o = [];
  for (const a of keys) { let n = affRoll(a, it.ilvl, it.rar); for (let q = 0; q < 12 && a === k && n === v; q++) n = affRoll(a, it.ilvl, it.rar); if (a !== k || n !== v) o.push([a, n]); /* 지금 것과 똑같은 것은 새 옵션이 아니다 */ if (o.length > 1) break; }
  it.re = (it.re || 0) + 1; it.pick = { i, o }; return it.pick;
}
/** n: 0이면 지금 것 그대로, 1·2면 새 옵션 */
export function repick(it, n) { const p = it.pick; if (!p) return; if (n && p.o[n - 1]) { it.aff[p.i] = p.o[n - 1]; if (!p.i && it.k) { it.k[0] = it.aff[0][0]; rename(it); } /* 이름 앞말은 첫 옵션에서 온다 */ } delete it.pick; }
/** 저장에서 읽은 장비의 고르던 옵션이 온전한지 본다 */
export function mendPick(it) { const p = it.pick, ok = p && Number.isInteger(p.i) && it.aff[p.i] && Array.isArray(p.o) && p.o.length > 0 && p.o.length < 3 && p.o.every(a => Array.isArray(a) && Object.hasOwn(AFFIX, a[0]) && Number.isFinite(a[1]) && a[1] > 0 && !it.aff.some((b, j) => j !== p.i && b[0] === a[0])); if (!ok) delete it.pick; it.re = Math.max(0, Math.min(99, Math.floor(it.re) || 0)); return it; }
/** 아이템: {id, slot, name, rar 0..3, ilvl, main, aff:[[key,값]], leg?:전설id, up 강화단계, re? 옵션을 바꾼 횟수, pick? 고르는 중인 새 옵션, fresh 새것 표시} */
export function makeItem(ilvl, { rar, slot, cls = 'knight', leg, luck = 1 } = {}) {
  if (rar === undefined) { const r = Math.random() / luck; rar = r < .025 * DROP.legend ? 3 : r < .15 ? 2 : r < .52 ? 1 : 0; }
  let L = null;
  if (rar === 3) { const mine = LEGENDS.filter(l => !l.cls || l.cls === cls), pool = mine.filter(l => (!slot || l.slot === slot) && (!leg || l.id === leg)), own = pool.filter(l => l.cls); L = pick(own.length && !leg && chance(.45) ? own : pool.length ? pool : mine); slot = L.slot; } /* 직업 전용이 절반쯤 나온다 */
  slot ??= pick(Object.keys(SLOTS)); ilvl = Math.max(1, Math.round(ilvl));
  const k = RARITY[rar].k * rand(.93, 1.07), main = Math.round((slot === 'weapon' ? 5 + ilvl * 3.3 : slot === 'charm' ? 4 + ilvl * .8 : slot === 'armor' ? 5 + ilvl * 2 : 3 + ilvl * 1.2) * k);
  const keys = Object.keys(AFFIX).sort(() => Math.random() - .5), aff = [];
  for (const a of keys) { if (aff.length >= RARITY[rar].affix) break; if (a === 'speed' && slot !== 'boots' && chance(.7)) continue; aff.push([a, affRoll(a, ilvl, rar)]); }
  const b = slot === 'weapon' ? BASES.weapon[cls] : BASES[slot], base = b[Math.min(b.length - 1, Math.floor(rand(0, 1 + ilvl / 3)))];
  return { id: ++uid, slot, name: L ? L.name : aff[0] ? `${PREFIX[aff[0][0]]} ${base}` : base, k: L ? undefined : [aff[0]?.[0] || 0, slot === 'weapon' ? cls : 0, b.indexOf(base)], rar, ilvl, main, aff, leg: L?.id, up: 0, fresh: true };
}
/** 장비 이름을 지금 언어로 다시 짓는다. k: [앞말의 능력치, 무기면 직업, 몇 번째]. k가 없는 예전 저장은 한국어 이름에서 찾아낸다 */
export function rename(it) {
  const L = it.leg && legend(it); if (L) { it.name = L.name; return it; }
  const list = c => it.slot === 'weapon' ? BASES.weapon[c] : BASES[it.slot];
  if (!it.k) for (const c of it.slot === 'weapon' ? Object.keys(BASES.weapon) : [0]) for (let i = -1; i < it.name.length && !it.k; i = it.name.indexOf(' ', i + 1), i < 0 && (i = it.name.length)) { const n = list(c).indexOf(tr(it.name.slice(i + 1))), p = i < 0 ? 0 : Object.keys(PREFIX).find(a => PREFIX[a] === tr(it.name.slice(0, i))); if (n >= 0 && p !== undefined) it.k = [p, c, n]; }
  const base = it.k && list(it.k[1])?.[it.k[2]]; if (base) it.name = PREFIX[it.k[0]] ? `${PREFIX[it.k[0]]} ${base}` : base; return it;
}
export const MAIN = { weapon: tr('공격력'), helm: tr('방어력'), armor: tr('방어력'), boots: tr('방어력'), charm: tr('스킬 피해 %') };
export const mainOf = it => Math.round(it.main * (1 + it.up * UPGRADE.perLevel));
export const legend = it => LEGENDS.find(l => l.id === it.leg);
export const isPlate = slot => slot === 'helm' || slot === 'armor' || slot === 'boots';
/** 비교용 전투력 점수 */
export const power = it => !it ? 0 : Math.round(mainOf(it) * (it.slot === 'weapon' ? 3 : 2) + it.aff.reduce((s, [a, v]) => s + v * ({ hp: .5, dmg: 2.4, crit: 3.5, critDmg: 1, armor: 1.3, speed: 2, cdr: 2.4, loh: 3, elem: 1.8, gold: .3 })[a], 0) + (it.leg ? 25 + it.ilvl * 2 : 0) + (isPlate(it.slot) ? it.up * (2 + it.ilvl * .5) : 0));
export const sellPrice = it => Math.round((6 + it.ilvl * 3) * [1, 2, 5, 14][it.rar] * (1 + it.up * .5));
export const talentRank = (h, id) => h.talents[id] || 0;
export const hasLegend = (h, id) => Object.values(h.gear).some(i => i?.leg === id);
const REST = { digger: { hp: .08 }, ringer: { dmg: .08 }, prior: { guard: .05 }, embalm: { crit: .04 }, lamp: { elem: .06 }, bather: { speed: .04 }, sleep: { cdr: .04 }, warden: { hp: .06 }, echo: { dmg: .06 } };
/** hero.stats 재계산. hero: {cls, level, gear:{slot:item}, talents:{id:rank}} */
export function calcStats(h) {
  const C = CLASSES[h.cls], s = { dmg: 0, crit: 5, critDmg: 50, hp: 0, armor: C.armor, speed: 0, cdr: 0, loh: 0, elem: 0, gold: 0 }; let atk = 9, plate = 0;
  for (const it of Object.values(h.gear)) { if (!it) continue; const m = mainOf(it); if (it.slot === 'weapon') atk += m; else if (it.slot === 'charm') s.elem += m; else { s.armor += m; plate += it.up; } for (const [a, v] of it.aff) s[a] += v; }
  const t = id => talentRank(h, id); s.dmg += t('might') * 10; s.crit += t('precision') * 6; s.critDmg += t('precision') * 15; s.speed += t('haste') * 7; s.cdr += t('haste') * 8;
  // 끼우지 않은 힘은 작은 보너스를 준다(글은 data.js의 SOULS.passive). 탑의 은총은 h.boons
  const lv = 1 + .055 * (h.level - 1), R = {}, b = k => h.boons?.[k] || 0; for (const id in REST) if (h.souls?.[id] > 0 && !h.equip?.includes(id)) for (const k in REST[id]) R[k] = (R[k] || 0) + REST[id][k]; const r = k => R[k] || 0;
  h.stats = { atk: atk * lv * (1 + s.dmg / 100) * (1 + r('dmg')) * (1 + b('dmg')), crit: Math.min(.75, s.crit / 100 + r('crit') + b('crit')), critMul: 1 + s.critDmg / 100, maxHp: Math.round((C.hp + (h.level - 1) * 15 + s.hp) * (1 + t('vigor') * .15) * (1 + r('hp')) * (1 + b('hp')) * (1 + plate * UPGRADE.hp)), armor: s.armor, speed: C.speed * (1 + Math.min(48, s.speed) / 100 + r('speed') + b('speed')), cdr: Math.min(.5, s.cdr / 100 + r('cdr') + b('cdr')), loh: s.loh, elem: 1 + s.elem / 100 + r('elem'), gold: 1 + s.gold / 100, guard: r('guard') };
  return h.stats;
}
/** 레벨업 특성 후보 3개 */
export function talentOffer(h) {
  const own = CLASSES[h.cls].talents.filter(t => !h.talents[t.id]), com = COMMON_TALENTS.filter(t => (h.talents[t.id] || 0) < t.max), out = [];
  const take = a => { if (a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); };
  take(own); take(own); take(com); while (out.length < 3 && (own.length || com.length)) take(own.length ? own : com); return out;
}
