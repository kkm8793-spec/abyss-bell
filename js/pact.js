// 삼킨 힘: 보스를 삼키거나 태운 뒤 영웅에게 붙는 효과. h.pacts = { digger: {eat, burn}, ringer: {eat, burn} } (난이도마다 한 번, 최대 3)
import { G, clamp, rand } from './core.js';
import { DEMONS, PACTS } from './story.js';
import { addStatus, foesIn, healHero, hurtFoe } from './combat.js';
export const freshPacts = () => ({ digger: { eat: 0, burn: 0 }, ringer: { eat: 0, burn: 0 } });
export const pact = (h, key, kind) => h?.pacts?.[key]?.[kind] || 0;
/** 겹칠수록 조금씩 덜 는다: 1, 1.6, 2.1 */
export const stack = n => [0, 1, 1.6, 2.1][clamp(n, 0, 3)];
export const taintOf = h => Math.min(3, Object.keys(PACTS).reduce((s, k) => s + (pact(h, k, 'eat') ? PACTS[k].eat.taint : 0), 0));
export const mendPacts = p => { const o = freshPacts(); for (const k in o) for (const q in o[k]) { const v = p?.[k]?.[q]; if (Number.isFinite(v)) o[k][q] = clamp(Math.round(v), 0, 3); } return o; };

// ── 무덤의 손아귀 ──
let graspAt = 0;
function grasp(f) {
  const h = G.hero, n = stack(pact(h, 'digger', 'eat')), x = f.x, z = f.z, c = '#c98a5a', R = 2.7; if (!h || h.dead) return;
  G.fx.decal('crack', x, z, { size: R * .8, color: c, life: 1.5 }); G.fx.burst('dust', x, .1, z, { scale: 1.1 }); G.audio.play('dig', { x, z, vol: .9, rate: .8 }); G.audio.play('slam', { x, z, vol: .5, rate: 1.2 }); G.shake(.25);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rand(.6), r = i ? .9 + rand(.5) : .2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, p = G.fx.prop('gravehand', { color: c, scale: i ? rand(.9, 1.2) : 1.7 }); if (!p) continue; p.set(px, 0, pz, a + 2, 0); let t = .95; h.add({ up(dt) { t -= dt; if (t < .2) p.alpha(Math.max(0, t / .2)); return t <= 0; }, end() { p.kill(); } }); }
  for (const e of foesIn(x, z, R)) { const d = Math.hypot(x - e.x, z - e.z) || 1; hurtFoe(e, { mul: 2.2 * n, element: 'shadow', noProc: true, dir: { x: (x - e.x) / d, z: (z - e.z) / d }, knock: 4 }); addStatus(e, 'stun', .7); }
}
/** 공격이 맞을 때마다 combat.js가 부른다 */
export function onStrike(f) { const h = G.hero; if (!pact(h, 'digger', 'eat')) return; if (graspAt > G.time + 6) graspAt = 0; if (G.time < graspAt) return; graspAt = G.time + 5; G.after(.06, () => grasp(f)); }

// ── 굶주린 심장 ──
function beat(i) {
  const h = G.hero; if (!h || h.dead || G.mode !== 'play') return; const n = stack(pact(h, 'ringer', 'eat')), x = h.x, z = h.z, R = 5.5, c = '#ff5a2a';
  G.audio.play('heart', { x, z, vol: .9, rate: 1 + i * .06 }); G.shake(.5); G.input?.vibrate?.(35); G.fx.shock(x, 1, z, { radius: R, strength: .3, life: .45 }); G.fx.decal('ring', x, z, { size: R, color: c, life: .5 }); G.fx.decal('crack', x, z, { size: R * .55, color: '#7a1408', life: 1.1 }); G.fx.burst('embers', x, .6, z, { color: '#c23a18', scale: .8 }); G.fx.light(x, 1.6, z, { color: '#ff3a1a', intensity: 14, dist: 9, life: .3 });
  for (const e of foesIn(x, z, R)) { const d = Math.hypot(e.x - x, e.z - z) || 1; hurtFoe(e, { mul: 2.5 * n, element: 'blood', noProc: true, dir: { x: (e.x - x) / d, z: (e.z - z) / d }, knock: 6 }); } healHero(h.stats.maxHp * .08);
}
export function onUlt() { if (pact(G.hero, 'ringer', 'eat')) for (let i = 0; i < 3; i++) G.after(.55 + i * .62, () => beat(i)); }

/** 받는 피해 배율 */
export const guard = h => 1 - .12 * stack(pact(h, 'ringer', 'burn'));
export const demonOf = h => DEMONS[h.cls];
