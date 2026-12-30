// 조작 연습: 새 캐릭터를 만들 때마다 야영지 연습장의 허수아비에게 가서 공격, 스킬 넷(궁극기까지), 회피를 한 번씩 해 본다(직업마다 스킬이 다르다). 언제든 건너뛸 수 있다.
// 그 뒤로는 물약, 더 강한 장비, 흡수한 힘이 처음 필요할 때 한 줄씩만 알려 준다(기기마다 한 번).
import * as T from 'three';
import { eul, tr } from './lang.js';
import { G, clamp, wrap } from './core.js';
import { CLASSES } from './data.js';
import { uber } from './gfx.js';
import { buildProp } from './level-props.js';
import { corpsesIn, hurtHero, spill, tickStatus } from './combat.js';
import { power } from './items.js';
import { setSetting, settings } from './ui-settings.js';
const kbm = () => document.documentElement.dataset.input === 'kbm', RED = '#ff2a1a', ZONE = 2.1, WARN = 1.35;

/** 때려도 부서지지 않는 과녁. G.foes에 적처럼 들어가므로 모든 직업의 조준과 스킬이 그대로 통한다. 야영지 연습장에 늘 서 있고, 지역을 떠날 때 다른 적과 함께 치워진다 */
function createDummy(x, z, yaw, parts) {
  const g = new T.Group(), none = () => {}; for (const [geo, m] of parts.list) { const q = new T.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); } parts.used++;
  g.position.set(x, 0, z); g.rotation.y = yaw; G.scene.add(g); let bx = 0, bz = 0, wx = 0, wz = 0, fluff = 0, off = false;
  const f = {
    prop: true, type: 'dummy', name: tr('허수아비'), title: '', x, z, y: 0, yaw, r: .42, h: 1.95, mass: 99, hp: 400, maxHp: 400, level: 1, dmg: 0, elite: [], aff: {}, st: {}, boss: false, dead: false, awake: true, hidden: false, invuln: false, shield: 0, shieldMax: 0, slowK: 1, vx: 0, vz: 0, act: null, teles: [], pack: 'practice', home: { x, z }, tx: x, tz: z, d: 9, flinch: 0, cd: 9,
    rig: { object: g, height: 1.95, play: none, stop: none, flash: none, tint: none, freeze: none, aura: none, glow: none, die: none, update: none, dissolve: none, tip: none, dispose() { if (off) return; off = true; if (!--parts.used) for (const [geo, m] of parts.list) { geo.dispose(); m.dispose(); } } }, wake: none, dazeNow: none, kill: none,
    undying() { f.onHurt(1, {}); return true; },
    onHurt(n, o) { const d = o?.dir, k = 1.7 + Math.min(2.2, (o?.knock || 0) * .16); if (o?.dot) return; if (d) { wx += d.z * k; wz -= d.x * k; } else wx += k; if (G.time - fluff > .06) { fluff = G.time; G.fx.burst('dust', x, 1.2, z, { color: '#54432a', scale: .5, dirX: d?.x, dirZ: d?.z }); } G.emit('dummy', f); },
    tick(dt) {
      tickStatus(f, dt); if (f.hp < 160) f.hp = f.maxHp; f.vx = f.vz = 0; f.x = x; f.z = z; // 끌어당기는 힘에도 제자리
      if (wx || wz || bx || bz) { wx += (-bx * 150 - wx * 7) * dt; wz += (-bz * 150 - wz * 7) * dt; bx = clamp(bx + wx * dt, -.5, .5); bz = clamp(bz + wz * dt, -.5, .5); if (Math.abs(bx) + Math.abs(bz) + Math.abs(wx) + Math.abs(wz) < .004) bx = bz = wx = wz = 0; g.quaternion.setFromAxisAngle(UP, yaw).premultiply(q1.setFromEuler(e1.set(bx, 0, bz))); }
      const h = G.hero, dx = h.x - x, dz = h.z - z, d = Math.hypot(dx, dz) || .01, m = f.r + .4; g.visible = d < 25; if (d < m && !(h.inv > 0)) { const o = d < .05 /* 바로 위에 내려앉았으면 앞으로 */, k = m - d; G.level.move(h, (o ? Math.sin(yaw) : dx / d) * k, (o ? Math.cos(yaw) : dz / d) * k, h.r || .4); }
    },
  };
  G.foes.push(f); return f;
}
const q1 = new T.Quaternion(), e1 = new T.Euler(), UP = new T.Vector3(0, 1, 0);
/** 연습장에 허수아비를 세운다(야영지에 들어갈 때마다). 과녁이 화면에 보이게 카메라 쪽으로 조금 튼다 */
export function raiseDummies(yard) {
  const parts = { used: 0, list: Object.entries(buildProp('dummy')).map(([k, geo]) => [geo, uber({ side: k === 'D' ? T.DoubleSide : T.FrontSide })]) };
  for (const p of yard.spots) createDummy(p.x, p.z, Math.PI / 4 + clamp(wrap(Math.atan2(yard.x - p.x, yard.z - p.z) - Math.PI / 4), -.55, .55), parts);
}

/** ended(): 연습이 끝났거나 건너뛰었다(이때 저장한다). gate(): 다음에 갈 문의 자리나 null */
export function createTutorial({ ended, gate }) {
  let R = null, tip = null, tipT = 0, lead = false; const STEPS = ['move', 'hit', 's1', 's2', 's3', 's4', 'dodge'], slotOf = k => k?.[0] === 's' ? +k[1] : 0;
  /** 스킬 하나: 이름을 부르고, 꾹 누르는 것과 끌어서 겨누는 것은 그 말도 붙인다 */
  function skillText(i) {
    const S = CLASSES[G.hero.cls].skills[i], n = eul(S.name); if (kbm()) return S.hold ? tr`[${i}] 키를 꾹 눌러 ${n} 써 보세요` : i === 4 ? tr`궁극기예요. [${i}] 키로 ${n} 써 보세요` : tr`[${i}] 키로 ${n} 써 보세요`;
    return S.hold ? tr`${n} 꾹 눌러 보세요` : i === 4 ? tr`궁극기예요. ${n} 써 보세요` : tr`${n} 써 보세요`;
  }
  const TEXT = {
    move: () => kbm() ? tr('[W] [A] [S] [D] 키로 화살표를 따라가세요') : settings.swap ? tr('화면 오른쪽을 끌어서 화살표를 따라가세요') : tr('화면 왼쪽을 끌어서 화살표를 따라가세요'),
    hit: () => kbm() ? tr('허수아비를 겨누고 마우스 왼쪽 버튼을 꾹 누르세요') : tr('공격 버튼을 꾹 누르세요'),
    s1: () => skillText(1), s2: () => parrying() ? parryText() : skillText(2), s3: () => skillText(3), s4: () => skillText(4),
    dodge: () => kbm() ? tr('빨간 바닥이 뜨면 [Space] 키로 피하세요') : tr('빨간 바닥이 뜨면 회피하세요'),
    end: () => tr('맞기 직전에 피하면 잠깐 더 세게 때려요'),
    potion: () => kbm() ? tr('[C] 키로 물약을 마셔 체력을 채우세요') : tr('물약을 마셔 체력을 채우세요'),
    bag: () => kbm() ? tr('더 강한 장비를 주웠어요. [I] 키로 가방을 열어 입으세요') : tr('더 강한 장비를 주웠어요. 가방을 열어 입으세요'),
    soul: () => kbm() ? tr('흡수한 힘이에요. [Z] 키로 써 보세요') : tr('흡수한 힘이에요. 눌러서 써 보세요'),
  }, AT = { move: 'stick', hit: 'attack', s1: 's1', s2: 's2', s3: 's3', s4: 's4', dodge: 'dodge', potion: 'potion', bag: 'bag', soul: 's5' };

  /** 이름 밑의 쉬운 한 줄. 받아치기는 때를 맞춰야 하니 연습 방법을 적는다 */
  const parrying = () => R && G.hero.cls === 'lancer' && id() === 's2', PARRY = 1.8, NOW = .62; // 자세는 0.5초. 「지금!」을 보고 누르는 데 걸리는 틈까지
  const tipText = () => { const i = slotOf(id()); return !i ? '' : !parrying() ? CLASSES[G.hero.cls].skills[i].tip + (!kbm() && i === CLASSES[G.hero.cls].skills.findIndex((s, k) => k && !s.hold && s.aim !== 'self') ? '. ' + tr('누른 채 끌면 방향을 정해요') : '') : R.won ? tr('성공하면 바로 또 쓸 수 있어요. 화살과 보스 공격도 받아칠 수 있어요') : kbm() ? tr('빨간 바닥이 터지기 직전에 [2] 키를 누르세요. 공격을 막고 크게 되받아쳐요') : tr('빨간 바닥이 터지기 직전에 누르세요. 공격을 막고 크게 되받아쳐요'); };
  const parryText = () => R.won ? tr('받아쳤어요!') : R.ok ? tr('괜찮아요. 다음에 또 해 봐요') : R.warn?.t > PARRY - NOW && !R.warn.cast ? tr('지금!') : R.miss === 1 ? tr('조금 빨랐어요. 다시 해 봐요') : R.miss === 2 ? tr('늦었어요. 다시 해 봐요') : tr`${CLASSES.lancer.skills[2].name}, 받아치기 스킬이에요`;
  const id = () => STEPS[R.i], yard = () => G.level.yard;
  /** 가장 가까운 허수아비와 그 거리 */
  function nearest() { const h = G.hero; let b = null, bd = 99; for (const f of G.foes) if (f.prop) { const d = Math.hypot(f.x - h.x, f.z - h.z); if (d < bd) { bd = d; b = f; } } return [b, bd]; }
  /** 이번에 쓸 스킬은 언제나 쓸 수 있게 채워 둔다 */
  function ready(i) {
    const h = G.hero; h.res = Math.max(h.res, h.maxRes * .8); if (h.act?.slot !== i && h.cds[i] > 0) { h.cds[i] = 0; h.charges[i] = h.chargeMax[i]; }
    if (h.cls === 'witch' && i === 3) { const [f] = nearest(); if (f && !corpsesIn(f.x, f.z, 2.4).length) spill(f.x + .9, f.z + .9); } // 터뜨릴 시체
  }
  function step() {
    R.i++; R.t = R.n = R.ok = 0; if (R.i >= STEPS.length) { G.ui.coach.show({ text: TEXT.end, of: STEPS.length, step: STEPS.length }); return; }
    R.miss = 0; R.won = false; if (slotOf(id())) ready(slotOf(id())); if (id() === 'dodge' || parrying()) R.next = parrying() ? 2.6 /* 글을 읽을 틈 */ : 1.3; G.ui.coach.show({ text: TEXT[id()], sub: tipText, at: AT[id()], step: R.i, of: STEPS.length, skip: () => stop(2), dim: true });
  }
  function good() { if (R.ok) return; R.ok = .01; G.ui.coach.good(); G.audio.play('equip', { vol: .7 }); G.input.vibrate?.(20); }
  /** how 1: 끝까지 했다, 2: 건너뛰었다(뒤의 안내도 띄우지 않는다), 0: 지역을 떠났다 */
  function stop(how) {
    const r = R; if (!r) return; R = null; r.warn?.d?.kill?.(); G.ui.coach.show(null); const h = G.hero; if (h && !h.dead) h.hp = h.stats.maxHp; if (how === 1) setSetting('tut', 1); else if (!r.again && !settings.tut) setSetting('tut', how === 2 ? 2 : 1); /* 한 줄 안내를 띄울지는 처음 고른 대로 */ if (how === 2) G.audio.play('click'); lead = how === 1; ended();
  }
  /** 빨간 바닥: 뜨고, 터진다. 회피로 벗어났으면(또는 맞기 직전에 피했으면) 통과 */
  function danger(dt) {
    const h = G.hero, W = R.warn; if (h.act?.id === 'dodge' && W) W.rolled = true;
    if (!W) { if ((R.next -= dt) > 0) return; const x = h.x, z = h.z; R.warn = { x, z, t: 0, d: G.fx.decal('warn', x, z, { size: ZONE, color: RED, life: WARN, intensity: 1.3 }) }; G.audio.play('growl', { x, z, vol: .35, rate: 1.5 }); return; }
    if ((W.t += dt) < WARN) return; R.warn = null; R.next = 1.1; G.fx.burst('explosion', W.x, .4, W.z, { color: '#ff5a2a', scale: .7 }); G.fx.shock(W.x, .4, W.z, { radius: 3, strength: .5, life: .4 }); G.audio.play('boom', { x: W.x, z: W.z, vol: .5 }); G.shake(.25);
    const inside = Math.hypot(h.x - W.x, h.z - W.z) < ZONE + .2, r = inside && h.hp > 5 ? hurtHero({ dmg: 0, x: W.x, z: W.z, level: 1, name: tr('허수아비') }) : 'none'; if (W.rolled && r !== 'hit' || r === 'perfect' || r === 'dodge' || (W.rolled || !inside) && ++R.n >= 3) good(); // 걸어서 벗어나거나 담에 막혀 못 벗어나도 세 번이면 넘어간다
  }
  /** 받아치기 연습: 빨간 바닥이 터지는 순간 자세 안에 있으면 통과. 빨랐는지 늦었는지 알려 준다. 다섯 번이면 넘어간다 */
  function spar(dt) {
    const h = G.hero, W = R.warn; if (!W) { if ((R.next -= dt) > 0) return; const { x, z } = h; R.warn = { x, z, t: 0, cast: 0, d: G.fx.decal('warn', x, z, { size: ZONE, color: RED, life: PARRY, intensity: 1.3 }) }; R.miss = 0; G.audio.play('growl', { x, z, vol: .35, rate: 1.5 }); G.ui.coach.redo(); return; }
    const was = W.t; W.t += dt; if (was <= PARRY - NOW && W.t > PARRY - NOW) G.ui.coach.redo(!W.cast); if (W.t < PARRY) return; const hit = Math.hypot(h.x - W.x, h.z - W.z) < ZONE + .2, won = hit && h.parry > 0, [f, d] = nearest(), p = d < 6 ? f : W;
    if (won) { h.inv = 0; R.won = true; hurtHero({ dmg: 0, x: p.x, z: p.z, level: 1, name: tr('허수아비') }); } R.warn = null; G.fx.burst('explosion', W.x, .4, W.z, { color: '#ff5a2a', scale: .7 }); G.audio.play('boom', { x: W.x, z: W.z, vol: .5 }); if (won) { good(); G.ui.coach.redo(); return; }
    if (hit && h.hp > 5) hurtHero({ dmg: 0, x: W.x, z: W.z, level: 1, name: tr('허수아비') }); G.shake(.25); R.miss = W.cast ? 1 : 2; R.next = 1.9; if (++R.n >= 5) good(); G.ui.coach.redo();
  }
  G.on('dummy', () => { if (R && id() === 'hit' && !R.ok && ++R.n >= 5) good(); });
  G.on('cast', i => {
    if (i > 4 && tip?.id === 'soul') hush(true); if (!R || slotOf(id()) !== i || R.ok) return; if (!parrying()) return good(); if (R.warn && !R.warn.cast) { R.warn.cast = R.warn.t || .01; G.ui.coach.redo(); }
  });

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
    get on() { return !!R; }, get step() { return R ? id() || 'end' : null; }, /** 빨간 바닥이 뜬 지 지난 시간(없으면 -1). 시험용 */ get red() { return R?.warn?.t ?? -1; }, skip: () => stop(2),
    /** again: 설정에서 다시 해 본다 */
    start(again = false) { if (R || !G.level?.yard) return; hush(); lead = false; R = { i: -1, t: 0, n: 0, again }; step(); },
    /** 지역이 바뀐다 */
    left() { tip = null; lead = false; G.ui.coach.arrow(null); if (R) { R.warn = null; stop(R.i >= STEPS.length ? 1 : 0); lead = false; } else G.ui.coach.show(null); },
    /** calm: 싸움이 멎은 뒤 지난 시간 */
    tick(dt, calm) {
      if (!R) { G.ui.coach.arrow(lead ? gate() : null); return watch(dt, calm); } const h = G.hero, Y = yard(), i = slotOf(id()), far = Math.hypot(Y.x - h.x, Y.z - h.z), away = id() === 'move' || (id() === 'hit' || i) && nearest()[1] > 5.2; /* 허수아비에서 멀어졌다 */ G.ui.coach.arrow(away && far > 1 ? Y : null); R.t += dt;
      if (R.ok) { if ((R.ok += dt) > (i === 4 ? 3.2 : R.won && i === 2 ? 3.4 : i ? 1.9 : .8)) step(); return; } // 기술이 끝나는 것까지 보고 넘어간다
      if (R.i >= STEPS.length) { if (R.t > 3.6) stop(1); return; }
      if (id() === 'move') { if (far < 2.6 || nearest()[1] < 3.6) good(); } else if (id() === 'dodge') danger(dt); else if (parrying()) { ready(i); spar(dt); } else if (i) { ready(i); if (h.held[i] && h.act?.slot === i) good(); /* 앞 단계 쉬는 동안부터 누르고 있었다 */ }
    },
  };
}
