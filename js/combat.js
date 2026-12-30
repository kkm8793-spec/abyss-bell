// 피해 계산, 상태 이상, 전설 효과. 때리는 쪽/맞는 쪽 모두 여기를 거친다.
import { tr } from './lang.js';
import { G, chance, clamp, dist, rand, wrap } from './core.js';
import { FOES } from './data.js';
import { hasLegend, talentRank } from './items.js';
export const ELEM = { phys: '#ffe9c9', fire: '#ff7a22', ice: '#8fdcff', light: '#b9a2ff', shadow: '#3df0c4', blood: '#ff2f3d', holy: '#ffe08a', soul: '#d3a2ff', moon: '#cfdcff' };
const live = f => !f.dead && !f.hidden;
// ── 대상 찾기 ──
export const foesIn = (x, z, r) => G.foes.filter(f => live(f) && Math.hypot(f.x - x, f.z - z) < r + f.r);
export const foesInCone = (x, z, yaw, range, half) => G.foes.filter(f => { if (!live(f)) return false; const d = Math.hypot(f.x - x, f.z - z); return d < range + f.r && (d < f.r + .5 || Math.abs(wrap(Math.atan2(f.x - x, f.z - z) - yaw)) < half + Math.asin(clamp(f.r / d, 0, 1))); });
export function foesInLine(x0, z0, x1, z1, w) { const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-6; return G.foes.filter(f => { if (!live(f)) return false; const t = clamp(((f.x - x0) * dx + (f.z - z0) * dz) / l2, 0, 1); return Math.hypot(f.x - x0 - dx * t, f.z - z0 - dz * t) < w + f.r; }); }
/** 조준 보정용. yaw를 주면 그 방향에 가까운 적을 우선한다. los=true면 벽 너머 제외 */
export function nearestFoe(x, z, max, { yaw = null, half = Math.PI, los = true, skip = null } = {}) {
  let best = null, bs = 1e9; for (const f of G.foes) { if (!live(f) || skip?.has(f)) continue; const d = Math.hypot(f.x - x, f.z - z) - f.r; if (d > max) continue; let s = d; if (yaw !== null) { const a = Math.abs(wrap(Math.atan2(f.x - x, f.z - z) - yaw)); if (a > half) continue; s = d * .5 + a * 5; } if (s < bs && (!los || !G.level || G.level.los(x, z, f.x, f.z))) { bs = s; best = f; } } return best;
}
// ── 상태 이상 ── foe.st[name] = {t: 남은 시간, ...}
/** name: burn|poison|bleed(dps) , chill(slow), freeze, stun, blind, mark(n) */
export function addStatus(f, name, dur, o = {}) {
  if (f.dead) return; if (f.boss && (name === 'freeze' || name === 'stun')) { dur *= .25; if ((f.ccLock || 0) > G.time) return; f.ccLock = G.time + 6; }
  const s = f.st[name]; if (name === 'mark') { f.st.mark = { t: dur, n: Math.min(5, (s?.n || 0) + (o.n || 1)) }; return; }
  f.st[name] = { ...o, t: Math.max(dur, s?.t || 0), tick: s?.tick ?? .5, dps: Math.max(o.dps || 0, s?.dps || 0) }; if (name === 'freeze') f.onFreeze?.();
}
export function tickStatus(f, dt) {
  let slow = 1; for (const k in f.st) { const s = f.st[k]; s.t -= dt; if (s.t <= 0) { delete f.st[k]; continue; }
    if (s.dps) { s.tick -= dt; if (s.tick <= 0) { s.tick = .5; hurtFoe(f, { flat: s.dps * .5, element: k === 'burn' ? 'fire' : k === 'poison' ? 'shadow' : 'blood', dot: true }); if (f.dead) return; } }
    if (k === 'chill') slow *= s.slow ?? .55; if (k === 'blind') slow *= .5; }
  f.slowK = slow; f.disabled = !!(f.st.freeze || f.st.stun);
}
// ── 영웅 → 적 ──
/** o: {mul 공격력 배율 | flat 고정, element, skill(스킬이면 스킬피해 적용), dir:{x,z}, knock(m/s), stagger(초), crit:true 강제, noProc, dot}
 *  반환: 준 피해(0이면 안 맞음). 숫자·피격음·흔들림은 여기서 처리한다. */
export function hurtFoe(f, o) {
  const h = G.hero; if (f.dead || f.hidden) return 0; if (f.invuln) { if (!o.dot) G.ui?.number(f.x, f.h + .3, f.z, tr('무적'), 'info'); return 0; }
  const s = h.stats; let n = o.flat ?? s.atk * o.mul * (o.skill ? s.elem : 1), crit = false;
  if (!o.dot) {
    n *= rand(.92, 1.08); crit = o.crit || chance(s.crit); if (crit) n *= s.critMul;
    if (h.buff.insight > 0) n *= 1.5; if (h.buff.resonance > 0) n *= 1 + .07 * h.buff.resonance; if (hasLegend(h, 'oath') && h.hp < h.stats.maxHp * .4) n *= 1.4; if (f.st.freeze && o.element === 'light' && o.skill) n *= 1.5;
  }
  if (f.st.hunted) n *= 1.2; if (f.st.asleep && !o.dot && !o.minor && (o.mul ?? 1) >= .6) { n *= f.boss ? 2 : 3.5; delete f.st.asleep; delete f.st.stun; G.fx?.burst('perfect', f.x, f.h * .6, f.z, { color: '#b9acff', scale: .8 }); } // 잠든 적의 첫 매
  if (f.guard) n *= f.guard(o) ?? 1; n = Math.max(1, Math.round(n));
  if (f.shield > 0) { const a = Math.min(f.shield, n); f.shield -= a; if (f.shield <= 0) { G.fx?.burst('shield', f.x, f.h * .6, f.z, { color: '#9dffb0' }); G.audio?.play('shatter'); } if (a >= n) { G.ui?.number(f.x, f.h + .3, f.z, n, 'info'); f.onHurt?.(0, o); return n; } n -= a; }
  f.hp -= n; f.lastHit = G.time; G.ui?.number(f.x + rand(-.3, .3), f.h + .2, f.z + rand(-.3, .3), n, o.dot ? 'dot' : crit ? 'crit' : 'hit', ELEM[o.element || 'phys']);
  if (f.boss && h.cls === 'witch' && f.maxHp) { f.shed = (f.shed || 0) + n / f.maxHp; if (f.shed >= .042) { f.shed = 0; const a = rand(6.28), x = f.x + Math.sin(a) * (f.r + 1), z = f.z + Math.cos(a) * (f.r + 1), ok = !G.level || !G.level.blocked(x, z, .3); spill(ok ? x : f.x, ok ? z : f.z); } } // 강령술사에게는 보스가 맞을 때마다 뼛조각을 흘린다(시체로 친다)
  if (!o.dot) {
    const heal = (s.loh || 0) * Math.min(1, (o.mul ?? 1)); if (heal) sap(heal); if (hasLegend(h, 'oath')) sap(n * .04);
    if (o.knock && o.dir) { const k = o.knock / Math.sqrt(f.mass); f.vx += o.dir.x * k; f.vz += o.dir.z * k; }
    if (!o.noProc) { if (crit && hasLegend(h, 'thunder') && chance(.25)) G.after(.05, () => bolt(f)); if (hasLegend(h, 'frost')) { f.frostN = (f.frostN || 0) + 1; addStatus(f, 'chill', 2); if (f.frostN >= 5) { f.frostN = 0; addStatus(f, 'freeze', 1.4); } } }
    h.combo = (h.comboT > 0 ? h.combo : 0) + 1; h.comboT = 2.5;
  }
  if (f.hp <= 0) { if (f.undying?.()) { f.hp = 1; return n; } f.hp = 0; f.dead = true; killed(f, o, crit); f.kill(o, crit); } else f.onHurt?.(n, o, crit);
  return n;
}
function bolt(f) { if (f.dead) return; G.fx.lightning({ x: f.x + .5, y: 9, z: f.z - .5 }, { x: f.x, y: .2, z: f.z }, { color: '#b9a2ff', width: .28, life: .22, branches: 3 }); G.fx.light(f.x, 2, f.z, { color: '#b9a2ff', intensity: 30, dist: 9, life: .2 }); G.audio.play('thunder', { x: f.x, z: f.z, vol: .6 }); for (const e of foesIn(f.x, f.z, 1.4)) hurtFoe(e, { mul: 1.8, element: 'light', noProc: true }); }
function killed(f, o) {
  const h = G.hero; h.kills = (h.kills || 0) + 1;
  if (hasLegend(h, 'ember') && !o.chainKill) { const x = f.x, z = f.z; G.after(.12, () => { G.fx.burst('explosion', x, .8, z, { color: '#ff7a22', scale: .8 }); G.audio.play('boom', { x, z, vol: .5 }); for (const e of foesIn(x, z, 2.6)) hurtFoe(e, { mul: 1.2, element: 'fire', noProc: true, chainKill: false, dir: norm(e.x - x, e.z - z), knock: 4 }); }); }
  if (f.st.freeze && talentRank(h, 'novaShatter') && !o.shatter) { const x = f.x, z = f.z; G.after(.08, () => { G.fx.burst('iceShatter', x, 1, z); G.audio.play('shatter', { x, z }); for (const e of foesIn(x, z, 2.8)) hurtFoe(e, { mul: 1.3, element: 'ice', noProc: true }); }); }
  corpses.push({ x: f.x, z: f.z, t: G.time, r: f.r, type: f.type }); if (corpses.length > 24) corpses.shift(); G.emit('kill', f);
}
/** 최근 쓰러진 적의 자리(강령술사용). 9초 안의 것만, used면 이미 쓴 시체 */
export const corpses = [];
/** 시체로 치는 뼛조각을 떨군다(강령술사) */
export function spill(x, z) { corpses.push({ x, z, t: G.time, r: .5, type: 'shed' }); if (corpses.length > 24) corpses.shift(); G.fx?.burst('boneRise', x, 0, z, { color: '#a94dff', scale: .5 }); }
export const corpsesIn = (x, z, r) => corpses.filter(c => !c.used && G.time - c.t < 9 && Math.hypot(c.x - x, c.z - z) < r + c.r);
export const norm = (x, z) => { const d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; };
let crowdT = -1, crowdN = 1;
/** 7m 안에서 깨어 있는 적의 수(1~6). 0.25초마다 다시 센다 */
const crowd = h => { if (G.time - crowdT > .25 || G.time < crowdT) { crowdT = G.time; let n = 0; for (const f of G.foes) if (f.awake && !f.dead && !f.prop && (f.x - h.x) ** 2 + (f.z - h.z) ** 2 < 49) n++; crowdN = Math.max(1, Math.min(6, n)); } return crowdN; };
/** 때려서 회복(적중당 회복, 피의 갈증, 피의 서약). 모두 더해 1초에 최대 체력의 5%까지, 둘러싸이면 한 마리마다 1%씩 늘어 10%까지. 끝이 없으면 자주 때리는 광전사가 보스 앞에서 맞고만 있어도 안 죽는다 */
export function sap(n) { const h = G.hero, M = h.stats.maxHp * (.04 + .01 * crowd(h)); h.sapN = Math.max(0, (h.sapN || 0) - M * Math.max(0, G.time - (h.sapT ?? G.time))); h.sapT = G.time; const k = Math.min(n, M - h.sapN); if (k > 0) { h.sapN += k; healHero(k, true); } }
export function healHero(n, quiet) { const h = G.hero; if (h.dead) return; h.healAcc = (h.healAcc || 0) + n; const k = Math.floor(h.healAcc); if (k < 1) return; h.healAcc -= k; const b = h.hp; h.hp = Math.min(h.stats.maxHp, h.hp + k); if (!quiet && h.hp > b) G.ui?.number(h.x, 2.2, h.z, '+' + Math.round(h.hp - b), 'heal'); }
// ── 적 → 영웅 ──
/** o: {dmg, x, z(공격 근원), element, knock, sure(회피 불가), slow(초), name(공격자 이름)}. 반환 'hit'|'perfect'|'dodge'|'none' */
export function hurtHero(o) {
  const h = G.hero; if (!h || h.dead || G.mode !== 'play') return 'none';
  if (!o.sure && h.inv > 0) { if (h.dodgeAge !== undefined && h.dodgeAge < h.perfectWin && !h.perfectUsed) { h.perfectUsed = true; perfect(h); return 'perfect'; } return 'dodge'; }
  if (!o.sure && h.parry > 0) { h.onParry?.(o); return 'perfect'; }
  const lv = o.level ?? 1, red = h.stats.armor / (h.stats.armor + 45 + 13 * lv); let n = o.dmg * rand(.92, 1.08) * (1 - red) * (1 - (h.dr || 0)) * (1 - (h.stats.guard || 0)); n = Math.max(1, Math.round(n));
  if (h.shield > 0) { const a = Math.min(h.shield, n); h.shield -= a; n -= a; }
  if (n > 0) { h.hp -= n; G.ui?.number(h.x, 2.1, h.z, n, 'hurt'); } h.lastHurt = G.time; h.hurtBy = o.name; if (o.slow) h.slowT = Math.max(h.slowT || 0, o.slow);
  if (h.hp <= 0) { h.hp = 0; h.dead = true; h.onDeath?.(o); G.emit('heroDead', o); return 'hit'; }
  h.onHurt?.(n, o); G.emit('heroHurt', n / h.stats.maxHp); return 'hit';
}
function perfect(h) {
  G.slowmo(.28, .55); G.ui?.number(h.x, 2.5, h.z, tr('간파!'), 'info'); G.audio.play('perfect'); G.fx.burst('perfect', h.x, 1, h.z); G.fx.shock(h.x, 1, h.z, { radius: 4, strength: .6, life: .5 });
  h.buff.insight = talentRank(h, 'insight') ? 3 : 1.2; if (talentRank(h, 'insight')) h.cds = h.cds.map(c => Math.max(0, c - 2)); h.res = Math.min(h.maxRes, h.res + 25);
  if (hasLegend(h, 'bell')) { G.fx.decal('ring', h.x, h.z, { size: 6, color: '#ffe08a', life: .7 }); G.audio.play('heart', { vol: .7 }); for (const f of foesIn(h.x, h.z, 6)) addStatus(f, 'freeze', 1.5); } G.emit('perfect');
}
export const foeStat = (type, k) => FOES[type][k];
export { dist };
