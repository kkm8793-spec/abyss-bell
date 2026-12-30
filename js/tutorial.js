// 조작 연습: 처음 하는 사람이 야영지에서 허수아비를 두고 이동, 공격, 스킬, 회피를 한 번씩 해 본다. 언제든 건너뛸 수 있다.
// 그 뒤로는 물약, 더 강한 장비, 흡수한 힘이 처음 필요할 때 한 줄씩만 알려 준다(기기마다 한 번).
import * as T from 'three';
import { tr } from './lang.js';
import { G, clamp, wrap } from './core.js';
import { CLASSES } from './data.js';
import { uber } from './gfx.js';
import { buildProp } from './level-props.js';
import { hurtHero, tickStatus } from './combat.js';
import { power } from './items.js';
import { setSetting, settings } from './ui-settings.js';
const kbm = () => document.documentElement.dataset.input === 'kbm', RED = '#ff2a1a', ZONE = 2.1, WARN = 1.35;

/** 때려도 부서지지 않는 과녁. G.foes에 적처럼 들어가므로 모든 직업의 조준과 스킬이 그대로 통한다 */
function createDummy(x, z, yaw, onHit) {
  const g = new T.Group(), mats = [], none = () => {}; for (const [k, geo] of Object.entries(buildProp('dummy'))) { const m = uber({ side: k === 'D' ? T.DoubleSide : T.FrontSide }); mats.push(m, geo); const q = new T.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); }
  g.position.set(x, -2.2, z); g.rotation.y = yaw; G.scene.add(g); let up = 0, bx = 0, bz = 0, wx = 0, wz = 0, gone = 0, fluff = 0;
  const f = {
    prop: true, type: 'dummy', name: tr('허수아비'), title: '', x, z, y: 0, yaw, r: .42, h: 1.95, mass: 99, hp: 400, maxHp: 400, level: 1, dmg: 0, elite: [], aff: {}, st: {}, boss: false, dead: false, awake: true, hidden: true, invuln: false, shield: 0, shieldMax: 0, slowK: 1, vx: 0, vz: 0, act: null, teles: [], pack: 'practice', home: { x, z }, tx: x, tz: z, d: 9, flinch: 0, cd: 9,
    rig: { object: g, height: 1.95, play: none, stop: none, flash: none, tint: none, freeze: none, aura: none, glow: none, die: none, update: none, dissolve: none, tip: none, dispose() { for (const m of mats) m.dispose(); } }, wake: none, dazeNow: none, kill: none,
    undying() { f.onHurt(1, {}); return true; },
    onHurt(n, o) { const d = o?.dir, k = 1.7 + Math.min(2.2, (o?.knock || 0) * .16); if (o?.dot) return; if (d) { wx += d.z * k; wz -= d.x * k; } else wx += k; if (G.time - fluff > .06) { fluff = G.time; G.fx.burst('dust', x, 1.2, z, { color: '#54432a', scale: .5, dirX: d?.x, dirZ: d?.z }); } onHit(f); },
    tick(dt) {
      tickStatus(f, dt); if (f.hp < 160) f.hp = f.maxHp; f.vx = f.vz = 0; f.x = x; f.z = z; // 끌어당기는 힘에도 제자리
      if (gone) { gone += dt; g.position.y = -2.3 * clamp((gone - .1) / .6, 0, 1) ** 2; if (gone > .8) { f.gone = f.dead = true; g.removeFromParent(); f.rig.dispose(); } return; }
      if (up < 1) { up = Math.min(1, up + dt / .5); g.position.y = -2.2 * (1 - up) ** 3; if (up > .5) f.hidden = false; }
      wx += (-bx * 150 - wx * 7) * dt; wz += (-bz * 150 - wz * 7) * dt; bx = clamp(bx + wx * dt, -.5, .5); bz = clamp(bz + wz * dt, -.5, .5); q1.setFromEuler(e1.set(bx, 0, bz)); g.quaternion.setFromAxisAngle(UP, yaw).premultiply(q1);
      const h = G.hero, dx = h.x - x, dz = h.z - z, d = Math.hypot(dx, dz) || .01, m = f.r + .4; if (d < m && !(h.inv > 0)) G.level.move(h, dx / d * (m - d), dz / d * (m - d), h.r || .4);
    },
    /** 연습이 끝났다: 땅으로 꺼진다 */ leave() { if (gone) return; gone = .01; f.hidden = true; G.fx.burst('dust', x, .3, z, { color: '#5a4a30', scale: 1 }); },
  };
  G.fx.burst('dust', x, .2, z, { color: '#5a4a30', scale: 1.1 }); G.audio.play('skelRise', { x, z, vol: .5, rate: 1.25 }); G.foes.push(f); return f;
}
const q1 = new T.Quaternion(), e1 = new T.Euler(), UP = new T.Vector3(0, 1, 0);

/** ended(): 연습이 끝났거나 건너뛰었다(이때 저장한다). gate(): 다음에 갈 문의 자리나 null */
export function createTutorial({ ended, gate }) {
  let R = null, tip = null, tipT = 0, lead = false; const STEPS = ['move', 'hit', 'skill', 'dodge'];
  const TEXT = {
    move: () => kbm() ? tr('[W] [A] [S] [D] 키로 움직이세요') : settings.swap ? tr('화면 오른쪽을 끌어서 움직이세요') : tr('화면 왼쪽을 끌어서 움직이세요'),
    hit: () => kbm() ? tr('허수아비를 겨누고 마우스 왼쪽 버튼을 꾹 누르세요') : tr('공격 버튼을 꾹 누르세요'),
    skill: () => kbm() ? tr('마우스로 겨누고 [1] 키로 스킬을 쓰세요') : CLASSES[G.hero.cls].skills[1].aim === 'self' ? tr('스킬을 써 보세요') : tr('스킬을 써 보세요. 누른 채 끌면 방향을 정해요'),
    dodge: () => kbm() ? tr('빨간 바닥이 뜨면 [Space] 키로 피하세요') : tr('빨간 바닥이 뜨면 회피하세요'),
    end: () => tr('맞기 직전에 피하면 잠깐 더 세게 때려요'),
    potion: () => kbm() ? tr('[C] 키로 물약을 마셔 체력을 채우세요') : tr('물약을 마셔 체력을 채우세요'),
    bag: () => kbm() ? tr('더 강한 장비를 주웠어요. [I] 키로 가방을 열어 입으세요') : tr('더 강한 장비를 주웠어요. 가방을 열어 입으세요'),
    soul: () => kbm() ? tr('흡수한 힘이에요. [Z] 키로 써 보세요') : tr('흡수한 힘이에요. 눌러서 써 보세요'),
  }, AT = { move: 'stick', hit: 'attack', skill: 's1', dodge: 'dodge', potion: 'potion', bag: 'bag', soul: 's5' };

  /** 허수아비가 설 자리: 영웅 가까이, 화면 오른쪽이나 왼쪽부터(위쪽은 글상자에 가린다). 물건이나 문 곁은 피한다 */
  function spot() {
    const h = G.hero, L = G.level; let best = null, bs = 9; for (let i = 0; i < 24; i++) for (const d of [2.6, 2.2, 3.2]) { const a = i / 24 * 6.283, x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d; let s = Math.min(Math.abs(a - 2.1), Math.abs(a - 5.75) + .15) + (d === 2.6 ? 0 : .2); if (s >= bs || L.blocked(x, z, .95) || !L.los(h.x, h.z, x, z) || L.things.some(t => t.type !== 'urn' && Math.hypot(t.x - x, t.z - z) < 2.1)) continue; bs = s; best = { x, z }; }
    return best || L.near(h.x, h.z, 1.8, 6) || { x: h.x + 2, z: h.z };
  }
  const id = () => STEPS[R.i];
  function step() {
    const h = G.hero; R.i++; R.t = R.n = 0; R.ok = 0; if (R.i >= STEPS.length) { R.ok = 0; G.ui.coach.show({ text: TEXT.end, of: STEPS.length, step: STEPS.length }); return; }
    if (id() === 'hit') { const p = spot(); R.f = createDummy(p.x, p.z, Math.PI / 4 + clamp(wrap(Math.atan2(h.x - p.x, h.z - p.z) - Math.PI / 4), -.6, .6) /* 과녁이 화면에 보이게 */, () => { if (R && id() === 'hit' && ++R.n >= 5) good(); }); }
    if (id() === 'skill') { h.res = h.maxRes; h.cds[1] = 0; h.charges[1] = h.chargeMax[1]; } if (id() === 'dodge') R.next = .9; G.ui.coach.show({ text: TEXT[id()], at: AT[id()], step: R.i, of: STEPS.length, skip: () => stop(2), dim: true });
  }
  function good() { if (R.ok) return; R.ok = .01; G.ui.coach.good(); G.audio.play('equip', { vol: .7 }); G.input.vibrate?.(20); }
  /** how 1: 끝까지 했다, 2: 건너뛰었다(뒤의 안내도 띄우지 않는다), 0: 지역을 떠났다 */
  function stop(how) {
    const r = R; if (!r) return; R = null; r.f?.leave(); r.warn?.d?.kill?.(); G.ui.coach.show(null); const h = G.hero; if (h && !h.dead) h.hp = h.stats.maxHp; if (!r.again || how === 1) setSetting('tut', how === 2 ? 2 : 1); if (how === 2) G.audio.play('click'); lead = how === 1; ended();
  }
  /** 빨간 바닥: 뜨고, 터진다. 회피로 벗어났으면(또는 맞기 직전에 피했으면) 통과 */
  function danger(dt) {
    const h = G.hero, W = R.warn; if (h.act?.id === 'dodge' && W) W.rolled = true;
    if (!W) { if ((R.next -= dt) > 0) return; const x = h.x, z = h.z; R.warn = { x, z, t: 0, d: G.fx.decal('warn', x, z, { size: ZONE, color: RED, life: WARN, intensity: 1.3 }) }; G.audio.play('growl', { x, z, vol: .35, rate: 1.5 }); return; }
    if ((W.t += dt) < WARN) return; R.warn = null; R.next = 1.1; G.fx.burst('explosion', W.x, .4, W.z, { color: '#ff5a2a', scale: .7 }); G.fx.shock(W.x, .4, W.z, { radius: 3, strength: .5, life: .4 }); G.audio.play('boom', { x: W.x, z: W.z, vol: .5 }); G.shake(.25);
    const inside = Math.hypot(h.x - W.x, h.z - W.z) < ZONE + .2, r = inside && h.hp > 5 ? hurtHero({ dmg: 0, x: W.x, z: W.z, level: 1, name: tr('허수아비') }) : 'none'; if (W.rolled && r !== 'hit' || r === 'perfect' || r === 'dodge' || !inside && ++R.n >= 3) good(); // 걸어서 벗어나도 세 번이면 넘어간다
  }
  G.on('cast', i => { if (R && id() === 'skill' && i > 0) good(); if (i > 4 && tip?.id === 'soul') hush(true); });

  // ── 처음 필요할 때 한 번 ──
  const told = k => settings.tips.split(',').includes(k), tell = k => { if (!told(k)) setSetting('tips', settings.tips ? settings.tips + ',' + k : k); };
  function hush(done) { if (!tip) return; if (done) tell(tip.id); tip = null; G.ui.coach.show(null); }
  function need(calm) {
    const h = G.hero; if (!told('potion') && h.hp < h.stats.maxHp * .45 && h.potions > 0 && !(h.potionCd > 0)) return 'potion'; if (calm < 1.2) return null;
    if (!told('soul') && h.equip?.[0] && !document.querySelector('.soul.due')) return 'soul'; if (!told('bag') && h.bag.some(it => it.fresh && power(it) > power(h.gear[it.slot]) * 1.05)) return 'bag'; return null;
  }
  function watch(dt, calm) {
    const h = G.hero; if (settings.tut !== 1 || h.dead) return hush(); if (tip) { tip.t += dt; if (tip.id === 'potion' ? h.potions < tip.n || h.hp > h.stats.maxHp * .75 : tip.id === 'bag' && !h.bag.some(it => it.fresh)) return hush(true); if (tip.t > 9) hush(true); return; }
    if ((tipT -= dt) > 0) return; tipT = .4; if (document.querySelector('.banner.on, .twb.on')) return; /* 큰 이름이 사라진 뒤에 */ const k = need(calm); if (k) { tip = { id: k, t: 0, n: h.potions }; G.ui.coach.show({ text: TEXT[k], at: AT[k] }); }
  }

  return {
    get on() { return !!R; }, get step() { return R ? id() || 'end' : null; }, get dummy() { return R?.f; }, skip: () => stop(2),
    /** again: 설정에서 다시 해 본다 */
    start(again = false) { if (R || G.area !== 'camp') return; hush(); lead = false; const h = G.hero; R = { i: -1, t: 0, n: 0, x: h.x, z: h.z, again }; step(); },
    /** 지역이 바뀐다 */
    left() { tip = null; lead = false; G.ui.coach.arrow(null); if (R) { R.f = null; R.warn = null; stop(R.i >= STEPS.length ? 1 : 0); lead = false; } else G.ui.coach.show(null); },
    /** calm: 싸움이 멎은 뒤 지난 시간 */
    tick(dt, calm) {
      const away = R?.f && R.i < 3 && Math.hypot(R.f.x - G.hero.x, R.f.z - G.hero.z) > 4.6; /* 허수아비에서 멀어졌다 */ G.ui.coach.arrow(away ? R.f : !R && lead ? gate() : null); if (!R) return watch(dt, calm); const h = G.hero; R.t += dt;
      if (R.ok) { if ((R.ok += dt) > (id() === 'skill' ? 1.5 : .8)) step(); return; }
      if (R.i >= STEPS.length) { if (R.t > 3.6) stop(1); return; }
      if (id() === 'move') { const d = Math.hypot(h.x - R.x, h.z - R.z); R.x = h.x; R.z = h.z; if (d < 1 && (R.n += d) > 3.2) good(); }
      else if (id() === 'dodge') danger(dt); else if (id() === 'skill' && h.res < h.maxRes * .5) h.res = h.maxRes;
    },
  };
}
