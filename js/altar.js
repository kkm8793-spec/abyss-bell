// 시련의 제단: 구역마다 하나. 손을 얹으면 정예가 떼로 몰려오고(쓰러뜨리는 만큼 바로 채워진다), 모두 쓰러뜨리면 희귀 장비 하나와 광고 상자(전설 하나)가 나온다. 제단에서 멀리 떠나면 처음부터 다시 할 수 있다.
// 한 번 이기면 꺼지고(P.flags.spent), 그 구역을 깨야 다시 켜진다: 제단만 되풀이할 수 없다
import { tr } from './lang.js';
import { G, pick } from './core.js';
import { AFFIXES, AREAS, trialOf } from './data.js';
const FAR = 24, COL = '#ffbe58', RANGED = new Set(['archer', 'cultist', 'lampman']);

/** zone(): 지금 지역. prize(제단): 이겼을 때의 보상 */
export function createAltar({ zone, spawn, prize, objective, busy }) {
  function start(t) {
    const z = zone(), h = G.hero; if (t.used || z.trial) return; if (t.spent) { G.audio.play('click'); G.ui.toast(tr('이 구역을 깨면 제단이 다시 켜져요'), '#c9bca8'); return; } if (busy()) { G.ui.toast(tr('지금은 손댈 수 없어요'), '#ff8a6a'); return; }
    t.used = true; const { cap, hp, dmg, waves } = trialOf(z.id); G.horde = true; z.trial = { t, waves, cap, hp, dmg, wave: 0, foes: [], list: [], next: 0, left: 0, quiet: 0, away: 0, wait: 1.4, ring: G.fx.decal('rune', t.x, t.z, { size: 5.5, color: COL, intensity: 1.1 }) };
    G.audio.play('shrine', t); G.audio.play('skelRise', { ...t, vol: .8 }); G.shake(.5); G.fx.shock(t.x, .4, t.z, { radius: 7, strength: .7, life: .7 }); G.fx.burst('embers', t.x, 1.2, t.z, { color: COL }); G.ui.banner(tr('제단의 시련'), tr('몰려오는 정예를 모두 쓰러뜨려라')); objective();
  }
  /** 다음 무리: 차례표를 짠다. 도살꾼은 정예 사이에 섞여 들어온다 */
  function wave() {
    const z = zone(), T = z.trial, A = AREAS[z.id], w = T.waves[T.wave++], last = T.wave === T.waves.length, L = Array.from({ length: w.n }, () => ({ elite: w.aff })); T.up = w.up;
    for (let i = 0; i < (w.brute || 0); i++) L.splice(2 + i * 4, 0, { type: 'brute' }); T.list.push(...L); T.next = 0; T.quiet = 0;
    G.audio.play('skelRise', T.t); G.audio.play(last ? 'bruteRoar' : 'growl', T.t); G.shake(last ? .6 : .35); G.fx.shock(T.t.x, .4, T.t.z, { radius: 9, strength: .6, life: .7 }); if (last) G.ui.banner(tr('마지막 무리'), tr('가장 센 놈들이 온다')); objective();
  }
  /** 솟을 자리: 제단 둘레와 이웃한 통로. 영웅에게서 걸어서 금방 닿는 곳만 쓴다. 안 보이는 곳에서 나온 적은 달려 들어온다 */
  function spot(T) {
    const h = G.hero, L = G.level; for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283, d = 5 + Math.random() * (i < 14 ? 9 : 4), x = T.t.x + Math.sin(a) * d, z = T.t.z + Math.cos(a) * d; if (Math.hypot(x - h.x, z - h.z) < 4 || L.blocked(x, z, .6) || !(L.pathLen(x, z) < 22)) continue; return { x, z }; }
    return L.near(T.t.x, T.t.z, 2.5, 8) || T.t;
  }
  function put(q) {
    const z = zone(), T = z.trial, A = AREAS[z.id], affs = Object.keys(AFFIXES).sort(() => Math.random() - .5), p = spot(T), far = T.foes.filter(f => !f.dead && RANGED.has(f.type)).length; let type = q.type || pick(A.foes); for (let i = 0; i < 12 && !q.type && (RANGED.has(type) && far >= Math.ceil(T.cap * .3) || q.elite && type === 'bloater'); i++) type = pick(A.foes);
    const f = spawn(type, p.x, p.z, { level: z.lv + T.up, pack: 'trial', asleep: false, rise: G.level.los(p.x, p.z, G.hero.x, G.hero.z), summoned: true, elite: q.elite ? affs.slice(0, q.elite) : [] }); f.horde = true; f.hp = f.maxHp = Math.round(f.maxHp * T.hp); f.shield = f.shieldMax = Math.round(f.shieldMax * T.hp); if (q.elite) f.dmg *= T.dmg; T.foes.push(f);
  }
  /** 제단에서 멀리 떠났다: 적은 사라지고 제단은 다시 쓸 수 있다 */
  function leave() { const z = zone(), T = z.trial; z.trial = null; G.horde = false; T.done = true; T.ring?.kill?.(); T.t.used = false; for (const f of T.foes) if (!f.dead) { f.hp = 0; f.dead = true; f.kill({ dir: { x: 0, z: 1 } }); } G.ui.toast(tr('제단에서 너무 멀어졌어요. 돌아가면 다시 도전할 수 있어요'), '#ff8a6a'); objective(); }
  function win() {
    const z = zone(), T = z.trial, h = G.hero; z.trial = null; G.horde = false; T.done = true; T.ring?.kill?.(); T.t.open?.(); h.inv = Math.max(h.inv, 1.5); h.hp = h.stats.maxHp; h.potions = h.potionMax;
    G.slowmo(.35, .7); G.audio.play('questDone'); G.fx.burst('holy', h.x, 1, h.z); G.fx.shock(T.t.x, .5, T.t.z, { radius: 8, strength: .9, life: .8 }); G.ui.toast(tr('시련을 이겨 냈어요. 체력과 물약이 가득 찼어요'), '#ffe08a'); objective(); prize(T.t);
  }
  function tick(dt) {
    const z = zone(), T = z.trial, h = G.hero; if (!T || T.done) return; T.away = Math.hypot(h.x - T.t.x, h.z - T.t.z) > FAR ? T.away + dt : 0; if (T.away > 4) return leave();
    T.foes = T.foes.filter(f => !f.dead); const live = T.foes.length, left = live + T.list.length; if (left !== T.left) { if (left < T.left) T.quiet = 0; T.left = left; objective(); } T.quiet += dt; if ((T.wait -= dt) > 0) return;
    if (T.list.length && live < T.cap && (T.next -= dt) <= 0) { T.next = .28; put(T.list.shift()); } // 빈자리는 바로 채운다
    if (T.quiet > 10) { T.quiet = 5; for (const f of T.foes) if (Math.hypot(f.x - h.x, f.z - h.z) > 5 && !G.level.los(f.x, f.z, h.x, h.z) && G.time - (f.lastHit || 0) > 5) { const p = G.level.near(h.x, h.z, 3, 6); if (p) { G.fx.burst('shadowPuff', f.x, 1, f.z); f.x = p.x; f.z = p.z; f.wake?.(); G.fx.burst('shadowPuff', p.x, 1, p.z); } } } // 어디 끼었거나 숨은 적은 곁으로 데려온다
    if (T.list.length) return; if (T.wave < T.waves.length) { if (left <= 2) wave(); return; } /* 숨 돌릴 틈 없이 다음 무리가 온다 */ if (!left && !h.dead && G.mode === 'play') win();
  }
  /** 목표 줄에 적을 글 */
  const line = () => { const T = zone().trial; return T.wave ? tr`제단의 시련 ${T.wave}/${T.waves.length}, 남은 적 ${T.left}` : tr('적이 몰려온다'); };

  return { start, tick, line };
}
