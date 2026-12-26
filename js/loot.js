// 바닥 전리품: 아이템, 금화, 생명 구슬
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, damp, rand } from './core.js';
import { RARITY } from './data.js';
import { DROP, makeItem } from './items.js';
import { healHero } from './combat.js';
const drops = G.drops = [], BAG = 24; let geo, mats;
function assets() {
  if (geo) return; const bag = new T.IcosahedronGeometry(.2, 0); bag.scale(1, 1.25, .7);
  geo = { item: bag, gold: new T.CylinderGeometry(.1, .1, .035, 10), orb: new T.SphereGeometry(.17, 14, 10) };
  const m = (c, e, i, o = {}) => new T.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: .35, metalness: .5, ...o });
  mats = { gold: m('#ffcf4a', '#ff9d1a', .9), orb: m('#ff2a3a', '#ff1026', 2.4, { metalness: 0 }), item: RARITY.map((r, i) => m(r.color, r.color, [.35, .9, 1.2, 1.8][i])) };
}
function add(kind, x, z, o = {}) {
  assets(); const m = new T.Mesh(geo[kind], kind === 'item' ? mats.item[o.item.rar] : mats[kind]); G.scene.add(m);
  const p = G.level.near(x, z, .3, 1.5) || { x, z }, d = { kind, m, x, z, x0: x, z0: z, x1: p.x, z1: p.z, t: 0, spin: rand(6), ...o }; drops.push(d); m.position.set(x, .6, z); return d;
}
/** 첫 전리품이 떨어질 때 멈칫하지 않게 셰이더를 미리 준비한다 */
G.spare.push(() => { if (geo) return null; assets(); return new T.Mesh(geo.orb, mats.orb); });
export function dropItem(item, x, z) {
  const d = add('item', x, z, { item }), r = RARITY[item.rar]; if (item.rar >= 1) G.after(.45, () => { if (!d.gone) d.beam = G.fx.beam(d.x1, d.z1, { color: r.color, height: [0, 2.6, 4.5, 9][item.rar], width: [0, .25, .4, .75][item.rar] }); });
  G.after(.45, () => { if (item.rar === 3) { G.audio.play('legend'); G.shake(.35); G.fx.burst('holy', d.x1, .5, d.z1, { color: r.color }); G.fx.decal('ring', d.x1, d.z1, { size: 3.5, color: r.color, life: .8 }); G.ui.toast(tr('전설 아이템이 떨어졌어요'), r.color); } else G.audio.play('item', { x: d.x1, z: d.z1, vol: item.rar ? .9 : .5 }); });
}
export function dropGold(n, x, z) { const k = Math.min(6, 1 + Math.floor(n / 14)); for (let i = 0; i < k; i++) add('gold', x, z, { n: Math.max(1, Math.round(n / k)) }); }
export const dropOrb = (x, z) => add('orb', x, z);
/** 운 보정: 절반쯤은 가장 뒤처진 부위가 나온다 */
/** 무기가 지역보다 3레벨 넘게 뒤처졌는가: 정예는 반드시, 일반 몬스터는 더 자주 무기를 떨어뜨린다 */
const lag = l => (G.hero.gear.weapon?.ilvl ?? -9) <= l - 3 && !drops.some(d => d.item?.slot === 'weapon' && d.item.ilvl > l - 3) && !G.hero.bag.some(i => i.slot === 'weapon' && i.ilvl > l - 3);
export function weakSlot(p = .5) { if (!chance(p)) return undefined; const g = G.hero.gear; return ['weapon', 'armor', 'helm', 'boots', 'charm'].sort((a, b) => (g[a] ? g[a].ilvl + g[a].rar * .6 : a === 'weapon' ? -1 : 0) - (g[b] ? g[b].ilvl + g[b].rar * .6 : b === 'weapon' ? -1 : 0))[0]; }
/** 처치 보상 */
export function rollLoot(f, ilvl, luck) {
  const h = G.hero, q = { cls: h.cls, luck }; dropGoldChance(f, ilvl);
  if (f.boss) { dropItem(makeItem(ilvl + 1, { ...q, rar: f.type === 'ringer' || chance(.35 * DROP.legend) ? 3 : 2, slot: 'weapon' }), f.x, f.z); for (let i = 0; i < 3; i++) dropItem(makeItem(ilvl + 1, { ...q, rar: i ? 1 : 2 }), f.x, f.z); for (let i = 0; i < 4; i++) dropOrb(f.x, f.z); return; }
  if (f.elite?.length) { dropItem(makeItem(ilvl + 1, { ...q, rar: lag(ilvl) ? chance(.5) ? 2 : 1 : chance(.14 * luck * DROP.legend) ? 3 : chance(.55) ? 2 : 1, slot: lag(ilvl) ? 'weapon' : weakSlot(.6) }), f.x, f.z); if (chance(.6)) dropItem(makeItem(ilvl, q), f.x, f.z); dropOrb(f.x, f.z); dropOrb(f.x, f.z); return; }
  const L = lag(ilvl); if (chance(f.type === 'brute' ? .9 : L ? .15 : .1)) dropItem(makeItem(ilvl, { ...q, luck: f.type === 'brute' ? luck * 1.6 : luck, slot: L && chance(.6) ? 'weapon' : weakSlot() }), f.x, f.z);
  if (chance(h.hp < h.stats.maxHp * .4 ? .2 : .08)) dropOrb(f.x, f.z);
}
function dropGoldChance(f, l) { if (f.boss || f.elite?.length || chance(.45)) dropGold(Math.round(rand(4, 9) * (1 + l * .45) * (f.boss ? 14 : f.elite?.length ? 5 : 1) * G.hero.stats.gold), f.x, f.z); }
function remove(d) { d.gone = true; d.beam?.kill(); G.scene.remove(d.m); drops.splice(drops.indexOf(d), 1); }
export function updateLoot(dt) {
  const h = G.hero, names = [];
  for (const d of [...drops]) {
    d.t += dt; const k = Math.min(1, d.t / .45); let y = kindY[d.kind];
    if (k < 1) { d.x = d.x0 + (d.x1 - d.x0) * k; d.z = d.z0 + (d.z1 - d.z0) * k; y += Math.sin(k * Math.PI) * 1.5; } else y += Math.sin(G.time * 3 + d.spin) * .05;
    const dx = h.x - d.x, dz = h.z - d.z, r = Math.hypot(dx, dz);
    if (k >= 1 && !h.dead) {
      if (d.kind === 'gold' && r < 4 || d.kind === 'item' && d.t > .7 && r < 2.8 && h.bag.length < BAG || d.kind === 'orb' && r < 2.6 && h.hp < h.stats.maxHp) { d.mag = true; }
      if (d.mag) { if (d.kind === 'item' && h.bag.length >= BAG) d.mag = false; else { const s = damp(d.kind === 'item' ? 7 : 9, dt); d.x += dx * s; d.z += dz * s; y += .4; } }
      if (r < (d.kind === 'item' ? 1 : .8)) {
        if (d.kind === 'gold') { h.gold += d.n; G.audio.play('coin', { vol: .5 }); remove(d); continue; }
        if (d.kind === 'orb' && h.hp < h.stats.maxHp) { healHero(h.stats.maxHp * .12); G.fx.burst('heal', h.x, 1, h.z, { scale: .7 }); G.audio.play('potion', { vol: .5, rate: 1.3 }); remove(d); continue; }
        if (d.kind === 'item' && G.pickup(d.item)) { G.fx.burst('pickup', d.x, .5, d.z, { color: RARITY[d.item.rar].color }); remove(d); continue; }
      }
    }
    d.m.position.set(d.x, y, d.z); d.m.rotation.set(d.kind === 'gold' ? 1.35 : 0, G.time * 2 + d.spin, 0);
    if (d.kind === 'item' && r < 12) names.push({ x: d.x, y: .95, z: d.z, name: d.item.name, color: RARITY[d.item.rar].color, r });
  }
  names.sort((a, b) => a.r - b.r); G.ui.loot(names.slice(0, 10));
}
const kindY = { item: .38, gold: .2, orb: .45 };
export function clearLoot() { for (const d of [...drops]) remove(d); }
/** 결말 뒤 바로 야영지로 가므로, 못 주운 전리품을 챙겨 준다. 마지막 보스의 전설을 잃지 않게 가방이 넘쳐도 넣는다 */
export function sweepLoot() { const h = G.hero; for (const d of [...drops]) { if (d.kind === 'gold') h.gold += d.n; else if (d.kind === 'item' && !G.pickup(d.item)) h.bag.push(d.item); remove(d); } }
export const lootCount = () => drops.length;
