// 시련의 제단: 구역마다 하나. 손을 얹으면 적이 몰려오고, 모두 쓰러뜨리면 희귀 장비 하나와 광고 상자(전설 하나)가 나온다. 제단에서 멀리 떠나면 처음부터 다시 할 수 있다
import { tr } from './lang.js';
import { G, pick } from './core.js';
import { AFFIXES, AREAS, trialOf } from './data.js';
const FAR = 24, COL = '#ffbe58';

/** zone(): 지금 지역. prize(제단): 이겼을 때의 보상 */
export function createAltar({ zone, spawn, prize, objective, busy }) {
  function start(t) {
    const z = zone(), h = G.hero; if (t.used || z.trial) return; if (busy()) { G.ui.toast(tr('지금은 손댈 수 없어요'), '#ff8a6a'); return; }
    t.used = true; const waves = trialOf(z.id); z.trial = { t, waves, wave: 0, foes: [], due: 0, left: 0, quiet: 0, away: 0, wait: 1.5, ring: G.fx.decal('rune', t.x, t.z, { size: 5.5, color: COL, intensity: 1.1 }) };
    G.audio.play('shrine', t); G.audio.play('skelRise', { ...t, vol: .8 }); G.shake(.5); G.fx.shock(t.x, .4, t.z, { radius: 7, strength: .7, life: .7 }); G.fx.burst('embers', t.x, 1.2, t.z, { color: COL }); G.ui.banner(tr('제단의 시련'), tr('몰려오는 적을 모두 쓰러뜨리면 보상을 얻는다')); objective();
  }
  function wave() {
    const z = zone(), T = z.trial, A = AREAS[z.id], h = G.hero, w = T.waves[T.wave++], affs = Object.keys(AFFIXES).sort(() => Math.random() - .5), x = T.t.x, z0 = T.t.z, L = G.level;
    // 제단이 보이는 자리에서 솟는다. 벽 너머에 나오면 찾아다니게 된다
    const spot = () => { let p = null; for (let i = 0; i < 16; i++) { p = L.near(x, z0, 2.5, 9); if (p && Math.hypot(p.x - h.x, p.z - h.z) > 2.8 && L.los(x, z0, p.x, p.z)) return p; } return p || { x, z: z0 }; };
    const put = elite => { const p = spot(), f = spawn(pick(elite ? A.foes.filter(q => q !== 'bloater') : A.foes), p.x, p.z, { level: z.lv, pack: 'trial' + T.wave, asleep: false, rise: true, summoned: true, elite: elite ? affs.slice(0, elite) : [] }); T.foes.push(f); };
    T.foes = T.foes.filter(f => !f.dead); T.due = w.n + (w.elite ? 1 : 0); T.quiet = 0; G.audio.play('skelRise', T.t); G.shake(.35);
    for (let i = 0, n = T.due; i < n; i++) G.after(i * .09, () => { if (zone() !== z || z.trial !== T || T.done) return; T.due--; put(i ? 0 : w.elite || 0); if (!T.due) objective(); });
    objective();
  }
  /** 제단에서 멀리 떠났다: 적은 사라지고 제단은 다시 쓸 수 있다 */
  function leave() { const z = zone(), T = z.trial; z.trial = null; T.done = true; T.ring?.kill?.(); T.t.used = false; for (const f of T.foes) if (!f.dead) { f.hp = 0; f.dead = true; f.kill({ dir: { x: 0, z: 1 } }); } G.ui.toast(tr('제단에서 너무 멀어졌어요. 돌아가면 다시 도전할 수 있어요'), '#ff8a6a'); objective(); }
  function win() {
    const z = zone(), T = z.trial, h = G.hero; z.trial = null; T.done = true; T.ring?.kill?.(); T.t.open?.(); h.inv = Math.max(h.inv, 1.5); h.hp = h.stats.maxHp; h.potions = h.potionMax;
    G.slowmo(.35, .7); G.audio.play('questDone'); G.fx.burst('holy', h.x, 1, h.z); G.fx.shock(T.t.x, .5, T.t.z, { radius: 8, strength: .9, life: .8 }); G.ui.toast(tr('시련을 이겨 냈어요. 체력과 물약이 가득 찼어요'), '#ffe08a'); objective(); prize(T.t);
  }
  function tick(dt) {
    const z = zone(), T = z.trial, h = G.hero; if (!T || T.done) return; T.away = Math.hypot(h.x - T.t.x, h.z - T.t.z) > FAR ? T.away + dt : 0; if (T.away > 4) return leave();
    const left = T.foes.filter(f => !f.dead).length; if (left !== T.left) { T.left = left; T.quiet = 0; objective(); } else T.quiet += dt; if ((T.wait -= dt) > 0 || T.due) return;
    if (left) { if (T.quiet > 14) { T.quiet = 6; for (const f of T.foes) if (!f.dead && Math.hypot(f.x - h.x, f.z - h.z) > 5 && !G.level.los(f.x, f.z, h.x, h.z) && G.time - (f.lastHit || 0) > 5) { const p = G.level.near(h.x, h.z, 3, 6); if (p) { G.fx.burst('shadowPuff', f.x, 1, f.z); f.x = p.x; f.z = p.z; f.wake?.(); G.fx.burst('shadowPuff', p.x, 1, p.z); } } } return; } // 어디 끼었거나 숨은 적은 곁으로 데려온다
    if (T.wave < T.waves.length) { if (T.wave && !T.rest) { T.rest = true; T.wait = 1; return; } T.rest = false; return wave(); } if (!h.dead && G.mode === 'play') win();
  }
  /** 목표 줄에 적을 글 */
  const line = () => { const T = zone().trial; return T.wave ? tr`제단의 시련 ${T.wave}/${T.waves.length}, 남은 적 ${T.foes.filter(f => !f.dead).length + T.due}` : tr('적이 몰려온다'); };

  return { start, tick, line };
}
