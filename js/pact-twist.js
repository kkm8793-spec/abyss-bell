// 같은 흡수 스킬이 직업마다 달라지는 부분. 글은 data.js의 TWISTS, 부르는 곳은 pact.js
// 직업의 고유 장치를 그대로 쓴다: 분노 · 공명 · 표식/은신/분신 · 덫 · 시체/해골 · 창끝/받아치기
import { tr } from './lang.js';
import { G, clamp, rand } from './core.js';
import { CLASSES } from './data.js';
import { addStatus, foesIn, healHero, spill } from './combat.js';
import { cutLine, flashLight, landing, later, live, puff, shoot, snd, strike } from './player-common.js';
import { resonate } from './player-mage.js';
import { clone } from './player-rogue.js';
import { setTrap } from './player-gunner.js';
import { skeleton } from './player-witch.js';
import { riposte } from './player-lancer.js';

const sk = (h, i) => CLASSES[h.cls].skills[i], EL = ['fire', 'ice', 'light'], COL = { fire: '#ff7a22', ice: '#8fdcff', light: '#ffe46a' };
/** 스킬을 바로 쓸 수 있게 */
const ready = (h, ...L) => { let on = false; if (h.thr?.on && L.includes(1)) h.thr.on = h.thr.renew = false; /* 잇던 찌르기는 끝내야 새 충전이 남는다 */ for (const i of L) { if (h.cds[i] > 0) on = true; h.cds[i] = 0; h.charges[i] = h.chargeMax[i]; } if (on) { G.ui?.number(h.x, 2.6, h.z, tr('바로 준비'), 'info'); snd('perfect', h.x, h.z, .35, 1.4); } };
const mark = (f, n) => { if (live(f)) addStatus(f, 'mark', 8, { n }); };
/** 표식을 터뜨린다. 표식 하나에 공격력의 1.05배 */
const pop = (h, f, n) => { const m = f.st?.mark?.n || 0; if (!m || !live(f)) return; delete f.st.mark; const y = Math.min(f.h ?? 1.8, 2.8) * .55; for (let i = 0; i < m; i++) { const a = i / m * 6.283 + rand(.4); cutLine(f.x, y, f.z, f.x + Math.sin(a) * (1.4 + m * .2), y + rand(-.3, .7), f.z + Math.cos(a) * (1.4 + m * .2), '#7fffe0', .14, .2); } strike(h, [f], { mul: 1.05 * m * n, element: 'shadow', skill: true, noProc: true, sneak: true, sound: 'shatter', vol: .4, fx: 'swordHit', fxScale: .35, color: '#7fffe0' }); };
/** 원소를 입힌다 */
const soak = (h, f, el) => { if (!live(f)) return; if (el === 'fire') addStatus(f, 'burn', 3, { dps: h.stats.atk * .35 }); else if (el === 'ice') addStatus(f, 'chill', 2.5); else { const y = Math.min(f.h ?? 1.8, 2.6) * .6; G.fx.lightning({ x: f.x + rand(-.6, .6), y: y + 3.2, z: f.z + rand(-.6, .6) }, { x: f.x, y, z: f.z }, { color: COL.light, width: .14, life: .16, branches: 1 }); } };
const bones = (h, x, z, n, r = 1.1) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rand(.6), p = landing(h, x + Math.sin(a) * (n > 1 ? r : 0), z + Math.cos(a) * (n > 1 ? r : 0)); spill(p.x, p.z); } };
/** 해골 전사. 거느릴 수 있는 수를 넘으면 오래된 것부터 무너진다 */
const rise = (h, x, z) => { if (h.dead) return; const cap = h.tal('raise3') ? 6 : 4, A = h.necro?.allies || []; while (A.length >= cap) { const n = A.length; A[0].fall(true); if (A.length >= n) break; } const p = landing(h, x, z), px = p.x, pz = p.z; skeleton(h, px, pz, true, false); G.fx.burst('boneRise', px, 0, pz, { color: '#a94dff', scale: 1 }); snd('skelRise', px, pz, .7); };
/** 잠깐 받아치기 자세(창기사) */
const brace = (h, t) => { h.braced = Math.max(h.braced || 0, G.time + t); h.parry = Math.max(h.parry || 0, t); h.onParry = o => riposte(h, sk(h, 2), o); G.fx.decal('rune', h.x, h.z, { size: 1.5, color: '#5a6cff', life: Math.min(t, 1), intensity: .7 }); };

export const TWIST = {
  // held(h, F, x, z): 붙잡은 뒤
  digger: {
    knight: { held: (h, F) => h.gain(10 * F.length) }, mage: { held(h, F) { resonate(h, 'ice'); for (const f of F) { addStatus(f, 'freeze', 1.6); G.fx.burst('iceShatter', f.x, .8, f.z, { scale: .4 }); } } }, rogue: { held(h, F) { for (const f of F) mark(f, 2); } },
    gunner: { held: (h, F, x, z) => setTrap(h, sk(h, 2), x, z) }, witch: { held: (h, F, x, z) => bones(h, x, z, 2, .9) }, lancer: { held: (h, F) => F.length && ready(h, 1) },
  },
  // far 범위 배율, el(i), beat(h, i, F, x, z, n): 박동 뒤, edge: 바깥쪽 피해 배율
  ringer: {
    knight: { beat: (h, i, F) => F.length && h.gain(15) }, mage: { el: i => EL[i], beat(h, i, F) { resonate(h, EL[i]); for (const f of F) soak(h, f, EL[i]); } }, rogue: { beat(h, i, F, x, z, n) { for (const f of F) i < 2 ? mark(f, 1) : pop(h, f, n * .7); } },
    gunner: { beat(h, i, F, x, z, n) { snd('bow', x, z, .7, .8); for (let k = 0; k < 8; k++) shoot(h, { x, z, y: 1.1, yaw: k * .785 + i * .26, speed: 19, range: 9, r: .35, prop: 'arrow', propOpt: { color: '#ffb84a' }, onHit: f => { strike(h, [f], { mul: .55 * n, element: 'phys', skill: true, noProc: true, sneak: true, knock: 2, sound: null, fx: 'spark', fxScale: .7 }); return true; } }); } },
    witch: { beat: (h, i, F, x, z) => { const a = rand(6.28), p = landing(h, x + Math.sin(a) * 2, z + Math.cos(a) * 2); spill(p.x, p.z); } }, lancer: { far: 1.3, edge: 1.5 },
  },
  // dur, wide(범위 배율), knock, hit(h, F, n), start(h)
  prior: {
    knight: { dur: 7, hit: (h, F) => h.gain(3 * F.length) }, rogue: { hit(h, F) { for (const f of F) mark(f, 1); } }, gunner: { wide: 1.5, knock: 8 }, witch: { hit: (h, F) => h.gain(4 * F.length) }, lancer: { start: h => brace(h, 5), done: h => { if (h.act?.id !== 'parry') h.parry = 0; } },
    mage: { hit(h, F, n) { const f = F[0], g = foesIn(f.x, f.z, 5).filter(q => q !== f && live(q)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)).slice(0, 2); resonate(h, 'light'); for (const q of g) { G.fx.lightning({ x: f.x, y: 1.1, z: f.z }, { x: q.x, y: 1.1, z: q.z }, { color: COL.light, width: .16, life: .18, branches: 2 }); } if (g.length) strike(h, g, { mul: .7 * n, element: 'light', skill: true, noProc: true, sneak: true, sound: 'boltLight', vol: .4, fx: 'lightHit', fxScale: .5 }); } },
  },
  // wide, tick(h, F, inside, x, z, k): .5초마다, dry(h, x, z, n): 마를 때
  embalm: {
    knight: { tick: (h, F, inside) => inside && healHero(h.stats.maxHp * .02) }, mage: { tick(h, F, inside, x, z, k) { if (!k) resonate(h, 'fire'); for (let i = 0; i < 16; i++) later(h, rand(.5), () => { const a = rand(6.28), r = Math.sqrt(Math.random()) * 3.1; puff('flame', x + Math.sin(a) * r, .35, z + Math.cos(a) * r, rand(-.2, .2), rand(1.2, 2), rand(-.2, .2), rand(.5, .8), rand(.8, 1.3), .15, i % 3 ? '#ff7a22' : '#ffc45a', 2, 0, 1); }); for (const f of F) addStatus(f, 'burn', 2, { dps: h.stats.atk * .4 }); } },
    rogue: { tick: (h, F, inside) => { if (inside && !(h.lock > 0)) h.stealth = Math.max(h.stealth, .7); } }, witch: { tick: (h, F, inside, x, z, k) => { if (k % 3 === 1) { const a = rand(6.28), r = rand(.5, 2); spill(x + Math.sin(a) * r, z + Math.cos(a) * r); } } }, lancer: { wide: 1.3, tick(h, F) { for (const f of F) addStatus(f, 'chill', .8); } },
    gunner: { dry(h, x, z, n) { snd('boom', x, z, .9); G.shake(.6); G.fx.burst('explosion', x, .5, z, { color: '#b8e05a', scale: 1.1 }); G.fx.shock(x, .6, z, { radius: 5, strength: .6, life: .35 }); flashLight(x, 1.6, z, '#c8f07a', 28, 10, .4); G.fx.decal('crack', x, z, { size: 2.6, color: '#8fd06a', life: 2.4 }); strike(h, foesIn(x, z, 4.2), { mul: 1.4 * n, element: 'fire', skill: true, noProc: true, sneak: true, ox: x, oz: z, knock: 7, sound: 'hitHeavy', stop: .05, fx: 'hit', fxScale: .6 }); } },
  },
  // near(h, dt): 등불 곁에 있을 때, el(i), shots, pick(f): 고를 때 덤, amp(f): 피해 배율, shot(h, f), start(h, x, z)
  lamp: {
    knight: { near: h => { h.ward = Math.max(h.ward, .12); } }, mage: { el: i => EL[i % 3], shot(h, f, i) { resonate(h, EL[i % 3]); soak(h, f, EL[i % 3]); } }, rogue: { pick: f => (f.st?.mark?.n || 0) * 2, amp: f => 1 + .18 * (f.st?.mark?.n || 0), shot: (h, f) => mark(f, 1) }, gunner: { shots: 2 },
    witch: { start: (h, x, z) => later(h, .25, () => rise(h, x + 1, z + .4)) }, lancer: { start: h => ready(h, 3) },
  },
  // yaws, share(갈래마다 피해), el, hit(h, f), amp(k 0~1), back, ride, stop(h, x, z)
  bather: {
    knight: { ride: true }, mage: { cold: true, hit(h, f) { addStatus(f, 'freeze', 1.4); }, start: h => resonate(h, 'ice') }, rogue: { back: true }, gunner: { yaws: [-.42, 0, .42], share: .62 }, witch: { stop: (h, x, z) => bones(h, x, z, 3, 1.3) }, lancer: { amp: k => 1 + k },
  },
  // dur, done(h, F, x, z)
  sleep: {
    knight: { done: (h, F) => F.length && healHero(h.stats.maxHp * Math.min(.3, .03 * F.length)) }, mage: { done(h) { h.buff.resonance = 5; h.resT = 6; h.elT = 4; G.ui?.number(h.x, 2.6, h.z, tr('공명 최대'), 'info', COL.ice); } }, rogue: { done: h => { h.lock = 0; h.stealth = Math.max(h.stealth, 3); G.fx.burst('shadowPuff', h.x, 1, h.z, { color: '#1c3a3a', scale: .8 }); } }, gunner: { dur: 5 },
    witch: { done: (h, F, x, z) => { for (const s of [-1, 1]) later(h, .1, () => rise(h, x + s * 1.6, z + .5)); } }, lancer: { done: (h, F) => F.length && ready(h, 1, 2, 3) },
  },
  // left(h, x, z): 떠난 자리, back(h, x, z): 돌아온 자리, hit(h, f)
  warden: {
    knight: { back: h => h.gain(h.maxRes) }, mage: { hit: (h, f) => addStatus(f, 'freeze', 1.6), back: h => resonate(h, 'ice') }, rogue: { left: (h, x, z) => clone(h, sk(h, 2), x, z, h.yaw) }, gunner: { left: (h, x, z) => setTrap(h, sk(h, 2), x, z) }, witch: { left: (h, x, z) => bones(h, x, z, 3, 1.4) }, lancer: { back: h => brace(h, 1) },
  },
  // count, fan(한꺼번에), el(k), slam(h, k, F, x, z, R, n)
  echo: {
    knight: { count: 4 }, mage: { el: k => EL[k % 3], slam(h, k, F) { resonate(h, EL[k % 3]); for (const f of F) soak(h, f, EL[k % 3]); } }, gunner: { fan: [-.5, 0, .5] }, witch: { slam: (h, k, F, x, z) => spill(x, z) },
    rogue: { slam(h, k, F, x, z, R, n) { later(h, .22, () => { snd('shadow', x, z, .5, 1.3); for (let i = 0; i < 4; i++) { const a = i * .785 + rand(.3), s = Math.sin(a) * R, c = Math.cos(a) * R; cutLine(x - s, .8, z - c, x + s, 1.3, z + c, i % 2 ? '#7fffe0' : '#9a6bff', .16, .2); } strike(h, foesIn(x, z, R), { mul: .9 * n, element: 'shadow', skill: true, noProc: true, sneak: true, ox: x, oz: z, sound: 'hit2', vol: .5, fx: 'swordHit', fxScale: .7, color: '#7fffe0', each: f => mark(f, 1) }); }); } },
    lancer: { slam(h, k, F, x, z) { if (k < 2 || h.dead) return; h.rig.afterimage('#c8d4ff', .7); const p = landing(h, x, z); h.inv = Math.max(h.inv, .5); h.setPos(p.x, p.z); snd('leap', x, z, .6, 1.2); G.fx.decal('ring', x, z, { size: 3, color: '#c8d4ff', life: .4, intensity: 2 }); } },
  },
};
export { COL as ELCOL };
void clamp;
