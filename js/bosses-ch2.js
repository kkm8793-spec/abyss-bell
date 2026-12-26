// 2장 중간 보스: 야경꾼 도로테(lamp), 때밀이 구스타프(bather)
// 도로테: 방의 등불을 하나씩 끈다. 켜진 등 곁에서는 그녀가 약해지고, 어둠에서 덮쳐 올 때 등 곁에 서 있으면 눈이 멀어 큰 빈틈. 꺼진 등은 곁에 잠깐 서면 다시 켜진다.
// 구스타프: 끓는 물이 식으면 미끄러운 바닥이 남는다. 그 위에서 몸을 던지면 벽까지 멈추지 못한다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, rand, yawTo } from './core.js';
import { hurtFoe } from './combat.js';
import { K, addHaz, ahead, aim, contact, go, hit, inside, killTele, lob, lunge, mark, reach, snd, strike, swing, tele, till, turn, warmRings, wave, run } from './foes-kit.js';
import { adds, bossHurt, bossTick, facing, gap, quake, shine, slashFx, tired } from './foes-boss.js';

const M4 = new T.Matrix4(), QT = new T.Quaternion(), EU = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3(), COL = new T.Color();
const S = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .6, size: .3, size1: .6, color: '#fff', intensity: 1, sprite: 'smoke', grav: 0, drag: 1, add: 0 };
function puff(sprite, x, y, z, vy, life, size, size1, color, intensity, add = 0, sp = .2) { S.sprite = sprite; S.x = x; S.y = y; S.z = z; S.vx = rand(-sp, sp); S.vy = vy; S.vz = rand(-sp, sp); S.life = life; S.size = size; S.size1 = size1; S.color = color; S.intensity = intensity; S.add = add; G.fx.spawn(S); }
const say = (f, t, c = '#ffe08a') => G.ui?.number(f.x, f.h + .4, f.z, t, 'info', c);
/** 한 판에 한 번만 알려 주는 말 */
const tip = (f, k, t) => { const s = f.tips ??= {}; if (s[k]) return; s[k] = true; G.ui?.toast?.(t); };
const play = (f, clip, w, k) => { f.rig.play(clip, { dur: w / k }); return w / k - w; };
/** 이 보스들의 큰 빈틈: 받는 피해 +80% */
function* open(f, t, word) { const g = tired(f, t, word); let r = g.next(); f.vuln = 1.8; while (!r.done) { yield r.value; r = g.next(); } }
const near = (x, z) => G.hero ? Math.hypot(G.hero.x - x, G.hero.z - z) : 99;
/** 방 크기(열두 방향 벽까지 거리의 가운데값) */
function room(f, a, b) { const L = []; for (let i = 0; i < 12; i++) L.push(reach(f.x, f.z, i * Math.PI / 6, 18, .3)); L.sort((x, y) => x - y); return clamp(L[5], a, b); }
function* roar(f, t, c) { f.unstop = true; f.rig.play('roar', { dur: t }); yield t * .4; G.audio?.play('bossRoar'); G.shake(.8); G.fx.shock(f.x, 2, f.z, { radius: 9, strength: .8, life: .8 }); G.fx.decal('ring', f.x, f.z, { size: 9, color: c, life: .8 }); G.fx.light(f.x, 2.5, f.z, { color: c, intensity: 32, dist: 14, life: .7 }); yield t * .5; }
function guests(f, n) { for (let i = 0; i < n; i++) { const c = G.level.near(f.x, f.z, 2.5, 6) || f; K.spawn('sleeper', c.x, c.z, { level: f.level, pack: f.pack, asleep: false, rise: true, summoned: true }); } }

// ═════════════════════ 야경꾼 도로테 ═════════════════════
const LR = 2.7, FIRE = '#ffc45a', DUSK = '#7f97c8', NL = 6;
let posts = null, glass = null; const used = new Array(NL).fill(false);
/** 등주: 인스턴스 두 개(쇠, 유리)로 전부 그린다 */
function postMesh() {
  if (!posts) {
    const L = a => new T.LatheGeometry(a.map(p => new T.Vector2(p[0], p[1])), 8);
    posts = new T.InstancedMesh(L([[.001, 2.62], [.03, 2.56], [.05, 2.44], [.25, 2.24], [.25, 2.19], [.03, 2.18], [.025, 1.76], [.17, 1.75], [.17, 1.69], [.08, 1.6], [.05, 1.5], [.045, .5], [.085, .44], [.07, .34], [.12, .16], [.24, .1], [.26, .001]].reverse()), new T.MeshStandardMaterial({ color: '#4b4a50', roughness: .55, metalness: .6, flatShading: true, side: T.DoubleSide }), NL);
    glass = new T.InstancedMesh(L([[.15, 1.76], [.2, 2.18]]), new T.MeshBasicMaterial({ side: T.DoubleSide }), NL); M4.makeScale(0, 0, 0); for (let i = 0; i < NL; i++) { posts.setMatrixAt(i, M4); glass.setMatrixAt(i, M4); glass.setColorAt(i, COL.set('#000')); } posts.castShadow = true; posts.frustumCulled = glass.frustumCulled = false;
  }
  if (posts.parent !== G.scene) G.scene?.add(posts); if (glass.parent !== G.scene) G.scene?.add(glass); posts.visible = glass.visible = true;
}
/** 등 하나. warm: 다시 켜지는 정도 0..1 */
function mkLamp(f, x, z) {
  let i = used.indexOf(false), t = rand(9), q = 0, made = false, D = []; if (i < 0) return null; used[i] = true;
  const clear = () => { for (const d of D) d?.kill?.(); D = []; };
  const dress = () => { clear(); if (l.lit) D = [G.fx.decal('aura', x, z, { size: LR * 1.15, color: FIRE, intensity: .5 }), G.fx.decal('range', x, z, { size: LR, color: FIRE, intensity: .8 })]; else D = [G.fx.decal('shadow', x, z, { size: LR * 1.25, color: '#000000', intensity: .9 }), G.fx.decal('range', x, z, { size: 1.25, color: DUSK, intensity: .45 })]; };
  const l = addHaz({ foe: null, type: 'lamp', x, z, lit: true, warm: 0, offAt: -9, boss: f,
    off() { if (!l.lit) return; l.lit = false; l.warm = 0; l.offAt = G.time; if (made) dress(); for (let k = 0; k < 6; k++) puff('smoke', x, 2, z, rand(.5, 1.3), rand(.7, 1.2), .25, .9, '#59606e', .8); snd('smoke', l, .7, 1.2); tip(f, 'relight', tr('꺼진 등 곁에 잠깐 서 있으면 다시 켜져요')); },
    on() { if (l.lit) return; l.lit = true; l.warm = 0; if (made) dress(); G.fx.burst('fireImpact', x, 2, z, { color: FIRE, scale: .7 }); G.fx.decal('ring', x, z, { size: LR, color: FIRE, life: .5 }); G.fx.light(x, 2, z, { color: FIRE, intensity: 20, dist: 7, life: .5 }); snd('boltFire', l, .6, 1.2); },
    update(dt) {
      if (f.lampEnd && G.time > f.lampEnd) return false; t += dt; if (!made) { made = true; postMesh(); QT.setFromEuler(EU.set(0, x * 3, 0)); M4.compose(V1.set(x, 0, z), QT, V2.set(1, 1, 1)); posts.setMatrixAt(i, M4); glass.setMatrixAt(i, M4); posts.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true; dress(); }
      if (!l.lit && !f.gone && f.awake) { const h = G.hero; if (h && !h.dead && near(x, z) < 1.25 && G.time - l.offAt > 1) { l.warm += dt / 1.1; if (chance(dt * 30)) puff('glow', x + rand(-.1, .1), 1.9, z + rand(-.1, .1), .8, .4, .12 + l.warm * .3, 0, FIRE, 2.5, 1); if (l.warm >= 1) l.on(); } else l.warm = Math.max(0, l.warm - dt * .8); }
      const k = l.lit ? 1.7 + .25 * Math.sin(t * 11) * Math.sin(t * 7.3) : .05 + l.warm * .8; glass.setColorAt(i, COL.set(FIRE).multiplyScalar(k)); glass.instanceColor.needsUpdate = true;
      if (l.lit && near(x, z) < 16 && (q -= dt) < 0) { q = .13; puff('flame', x, 1.86, z, .5, .35, .32, .1, '#ffb04a', 1.6, 1, .05); } return true;
    }, kill() { clear(); used[i] = false; if (posts) { M4.makeScale(0, 0, 0); posts.setMatrixAt(i, M4); glass.setMatrixAt(i, M4); posts.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true; if (!used.includes(true)) posts.visible = glass.visible = false; } } });
  return l;
}
/** (x,z)를 비추는 켜진 등 */
const lightAt = (f, x, z) => f.lamps.find(l => l.lit && !l.dead && Math.hypot(l.x - x, l.z - z) < LR);
const litN = f => { let n = 0; for (const l of f.lamps) if (l.lit) n++; return n; }, heroLit = f => lightAt(f, G.hero.x, G.hero.z);
function lampInit(f) {
  warmRings(2); f.lamps = []; f.speed0 = f.speed; f.lampK = 1; const g = f.guard; f.guard = o => (g(o) ?? 1) * f.lampK; const R = f.R = room(f, 4, 14), n = R > 8 ? 5 : 4, a0 = rand(6.28);
  for (let i = 0; i < n; i++) { const a = a0 + i * Math.PI * 2 / n; let r = Math.min(R > 8 ? 6 : 4.4, reach(f.x, f.z, a, 7, .8) - .5), x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r; if (r < 2.2 || G.level.blocked(x, z, .3)) { const p = G.level.near(f.x, f.z, 2.6, 5); if (!p) continue; x = p.x; z = p.z; } if (f.lamps.some(l => Math.hypot(l.x - x, l.z - z) < 2)) continue; const l = mkLamp(f, x, z); if (l) f.lamps.push(l); }
}
function lampTick(f, dt) {
  const l = !f.vanish && !!lightAt(f, f.x, f.z); if (l !== f.inLit) { f.inLit = l; f.lampK = l ? 1.35 : 1; f.speed = f.speed0 * (l ? .6 : 1.2); f.rig.aura(l ? FIRE : null); if (l && G.time - (f.litSay || -9) > 6) { f.litSay = G.time; say(f, tr('약해짐')); } }
  bossTick(f, dt);
}
/** 불빛에 눈이 먼 큰 빈틈 */
function* blind(f, t = 3.8) { G.fx.burst('perfect', f.x, 2, f.z, { color: FIRE, scale: 1.4 }); G.fx.shock(f.x, 1.5, f.z, { radius: 5, strength: .6, life: .5 }); G.fx.light(f.x, 2, f.z, { color: FIRE, intensity: 34, dist: 10, life: .6 }); snd('crit', f, 1, .8); G.shake(.4); G.hitstop(.06); yield* open(f, t, tr('눈이 멂')); }
const LG = [[.9, 1.35], [.6, 1]];
const lm = {
  *sweep(f) { // 장대 휩쓸기. 2단계는 되돌려 한 번 더
    for (let i = 0; i < f.phase; i++) { const w = i ? .72 : .95, r = 4.5; mark(f); const t = tele(f, 'cone', { r, arc: 1.05, t: w }), post = swing(f, i ? 'atk2' : 'atk', w); snd('swing', f, .5, .6); yield* aim(f, [t], w - .2, w * .5, 3.4); t.follow = false; yield* lunge(f, f.yaw, .9, w); strike(t, 1, { knock: 6 }); slashFx(f, r, 1.05, { reverse: i === 1, width: 1.2 }); snd('swing2', f, 1, .7); G.shake(.18); yield i < f.phase - 1 ? .12 : post * .8; } gap(f, LG);
  },
  *hook(f) { // 긴 갈고리로 찔러 끌어당기고, 걸리면 곧바로 휩쓴다
    const w = .9, len = reach(f.x, f.z, f.yaw, 7.4, .2), t = tele(f, 'line', { h: len, w: 1.3, t: w }), post = swing(f, 'hook', w); snd('chain', f, .5, 1.4); yield* aim(f, [t], w, w * .62, 3.6); const s = Math.sin(t.yaw), c = Math.cos(t.yaw), r = strike(t, .85, { x: G.hero.x + s * 2, z: G.hero.z + c * 2, knock: 13 }); snd('stab', f, 1, .7); G.fx.slash({ x: f.x + s * 3.4, y: 1.2, z: f.z + c * 3.4, yaw: t.yaw, radius: 3.4, arc: .5, color: '#ff4a2a', color2: '#ffd9b0', dur: .2, width: .6, intensity: 2.2 });
    if (r === 'hit') { say(f, tr('걸렸다'), '#ff8a6a'); yield .25; yield* lm.sweep(f); return; } yield post + .15; gap(f, LG);
  },
  *embers(f) { // 훔친 불씨를 던진다. 꺼진 등 곁에 떨어지면 등이 켜진다
    const w = .9, n = f.phase > 1 ? 5 : 3, post = swing(f, 'cast', w); snd('castDark', f, .7, 1.2); yield* aim(f, [], w, w, 4); const a0 = rand(6.28);
    for (let i = 0; i < n; i++) { const a = a0 + i * 2.4, r = i ? 1.3 + i * .55 : 0, p = G.level.clamp(f.tx + Math.sin(a) * r, f.tz + Math.cos(a) * r, f.tx, f.tz, .3), q = ahead(f, .8); lob(f, 'orb', q.x, 2, q.z, p.x, p.z, { r: 1.45, t: 1 + i * .16, k: .8, color: '#ffa84a', scale: 1.1, high: 3.2, hit: { element: 'fire' }, land: (x, z) => { G.fx.burst('fireImpact', x, .3, z, { color: '#ff9a3a', scale: 1 }); snd('boltFire', { x, z }, .6, .9); const l = f.lamps.find(l => !l.lit && !l.dead && Math.hypot(l.x - x, l.z - z) < 1.7); if (l && !f.gone) l.on(); } }); }
    gap(f, LG); f.cd += .3; yield post + .3;
  },
  *snuff(f) { // 등 하나를 끄러 간다. 끄는 동안 때리면 불이 치솟아 눈이 먼다
    const L = f.lamps.filter(l => l.lit).sort((a, b) => near(a.x, a.z) - near(b.x, b.z)), l = L[0]; if (!l) return; for (let t = 0; t < 2.6 && Math.hypot(l.x - f.x, l.z - f.z) > 2.3; t += f.dt) { const los = f.los; f.los = G.level.los(f.x, f.z, l.x, l.z); go(f, l.x, l.z, 5.6); f.los = los; turn(f, yawTo(f.x, f.z, l.x, l.z), 6, f.dt); yield 0; } f.wx = f.wz = 0;
    if (!l.lit || Math.hypot(l.x - f.x, l.z - f.z) > 4) { f.cd = .3; return; } mark(f); const w = 2.1, h0 = f.hp, t = tele(f, 'circle', { x: l.x, z: l.z, r: 2.4, t: w, follow: false }); play(f, 'snuff', w, .88); say(f, tr('등을 끄려 한다'), '#ffb08a'); tip(f, 'guard', tr('등을 끄는 동안 때리면 등을 지킬 수 있어요')); snd('castDark', f, .6, 1.5);
    while (f.actT < w - 1e-5) { turn(f, yawTo(f.x, f.z, l.x, l.z), 6, f.dt); if (chance(.3)) puff('glow', l.x + rand(-.3, .3), 2 + rand(-.2, .3), l.z + rand(-.3, .3), -.4, .4, .16, 0, FIRE, 2, 1); if (h0 - f.hp > f.maxHp * .035) { killTele(t); G.fx.burst('explosion', l.x, 2, l.z, { color: FIRE, scale: .9 }); f.unstop = true; yield* blind(f); f.unstop = false; gap(f, LG); return; } yield 0; }
    strike(t, 1.05, { knock: 6, slow: 1 }); G.fx.burst('shadowPuff', l.x, 1, l.z, { scale: 1.6 }); G.fx.decal('ring', l.x, l.z, { size: 3, color: DUSK, life: .5 }); l.off(); gap(f, LG); f.cd *= .6; yield .45;
  },
  *step(f) { // 어둠에서 사라졌다가 영웅 곁에 나타나 내려찍는다. 켜진 등 곁으로 달려가면 눈이 먼다
    const n = f.phase; tip(f, 'step', tr('그녀가 사라지면 켜진 등 곁으로'));
    for (let i = 0; i < n; i++) {
      mark(f); f.unstop = true; f.rig.play('wrap', { dur: .55, hold: true }); snd('shadow', f, .8, .8); yield .42; G.fx.burst('shadowPuff', f.x, 1.2, f.z, { scale: 2, color: DUSK }); f.hidden = f.vanish = true; yield i ? .4 : .75; const h = G.hero; if (h.dead) { f.hidden = f.vanish = f.unstop = false; return; }
      const a = yawTo(h.x, h.z, f.home.x, f.home.z) + rand(-.6, .6), p = G.level.clamp(h.x + Math.sin(a) * 2.2, h.z + Math.cos(a) * 2.2, h.x, h.z, f.r * .9), w = .95, tx = h.x, tz = h.z; f.x = p.x; f.z = p.z; f.mvx = f.mvz = 0; G.level.move(f, 0, 0, f.r); f.yaw = yawTo(f.x, f.z, tx, tz); mark(f);
      const t = tele(f, 'circle', { x: tx, z: tz, r: 2.35, t: w, follow: false }); while (f.actT < w - .6) { if (chance(.5)) puff('smoke', f.x + rand(-.5, .5), .3, f.z + rand(-.5, .5), 1.2, .6, .5, 1.1, '#2a3042', .9); yield 0; }
      f.hidden = f.vanish = false; G.fx.burst('shadowPuff', f.x, 1.2, f.z, { scale: 1.8, color: DUSK }); f.rig.play('slam', { dur: 1 }); if (lightAt(f, tx, tz) || lightAt(f, f.x, f.z)) { killTele(t); yield .12; yield* blind(f, 4); f.unstop = false; gap(f, LG); return; }
      yield* till(f, w); f.unstop = false; strike(t, 1.2, { knock: 8 }); quake(tx, tz, 2.2, .4); yield i < n - 1 ? .35 : .8;
    } gap(f, LG);
  },
  *night(f) { // 소등: 어둠의 고리가 방을 훑는다. 켜진 등 곁이 안전하고, 그 등은 대신 꺼진다
    const w = 1.5, g = []; f.rig.play('summon', { dur: w / .5 }); snd('wail', f, .8, .7); say(f, tr('소등'), '#ff8a6a'); tip(f, 'night', tr('어둠의 고리는 켜진 등 곁에서 막을 수 있어요')); const q = wave(f, f.x, f.z, { r0: 1.2, r1: Math.max(9, f.R + 3), speed: 5, k: 1.1, hold: w, gaps: g, half: .5, height: 1.1, color: '#ff2a3a', from: f, start: () => { snd('nova', f, 1, .6); G.shake(.5); G.fx.shock(f.x, 1, f.z, { radius: 8, strength: .7, life: .6 }); } }); q.inGap = (x, z) => !!lightAt(f, x, z);
    addHaz({ foe: f, type: 'night', update() { if (q.dead) return false; g.length = 0; const h = G.hero; if (heroLit(f)) g.push(Math.atan2(h.x - q.x, h.z - q.z)); if (q.wait <= 0) for (const l of f.lamps) if (l.lit && q.R > Math.hypot(l.x - q.x, l.z - q.z) + LR + .4) l.off(); return true; }, kill() {} });
    yield* aim(f, [], w, w, 2); gap(f, LG); f.cd += .6; yield 1.6; yield* open(f, 2.2);
  },
  *call(f) { const w = 1, post = swing(f, 'summon', w); snd('wail', f, .6, 1.1); yield* aim(f, [], w, w, 3); guests(f, Math.min(2, 4 - adds(f))); gap(f, LG); yield post; },
};
function* lampWake(f) { yield* roar(f, 1.9, DUSK); f.invuln = f.unstop = false; f.script = ['snuff']; f.cd = .6; }
function* lampChange(f) { yield* roar(f, 1.7, DUSK); const L = [...f.lamps].sort((a, b) => near(b.x, b.z) - near(a.x, a.z)); L.forEach((l, i) => { if (i === 1 || (i === 0 && L.length > 4)) l.on(); else l.off(); }); G.fx.burst('shadowPuff', f.x, 1.5, f.z, { scale: 3 }); yield .5; f.invuln = f.unstop = false; f.script = ['call', 'step', 'embers']; f.cd = .4; }
/** 쓰러지면 꺼 둔 등이 차례로 다시 켜진다 */
function* lampFall(f, dx, dz) { f.lampEnd = G.time + 7; f.rig.aura(null); f.rig.play('stagger', { dur: 1.3, loop: true }); G.fx.burst('blood', f.x, 1.6, f.z, { scale: 1.6, dirX: dx, dirZ: dz }); for (const l of f.lamps) { yield .16; l.on(); } yield .2; shine(f, FIRE); f.rig.die(dx, dz, 3); yield .3; G.fx.burst('souls', f.x, 1, f.z, { scale: 1.6 }); G.shake(.4); snd('smoke', f, 1, .7); }

// ═════════════════════ 때밀이 구스타프 ═════════════════════
const HOT = '#ff5a3a', WATER = '#8fd0d0', STEAM = '#c9d6d6', _l = { x: 0, y: 0, z: 0 };
/** 바닥의 물. hot초 동안은 끓어서 아프고, 식으면 미끄럽기만 하다 */
function addWet(f, x, z, r, hot = 0) {
  if (G.level.blocked(x, z, .1)) return; for (const w of f.wets) if (!w.dead && Math.hypot(w.x - x, w.z - z) < .9) { w.t = 0; if (hot) w.boil(hot); return; } if (f.wets.length > 15) { const o = f.wets.shift(); o.dead = true; o.kill(); }
  let left = hot, tick = .7, q = 0, ring = null; const d = G.fx.decal('frost', x, z, { size: r * 1.3, color: WATER, intensity: .65, fadeIn: .3 }), wet = { foe: null, type: 'fire', x, z, r, t: 0, get hot() { return left > 0; }, boil(s) { left = Math.max(left, s); ring ??= G.fx.decal('warn', x, z, { size: r, color: HOT, intensity: .7, progress: 1 }); }, cool() { left = 0; ring?.kill?.(); ring = null; },
    update(dt) { wet.t += dt; if (wet.t > 18 || f.gone && wet.t > 1) return false; if (left > 0) { left -= dt; if ((q -= dt) < 0) { q = .1; const a = rand(6.28), m = Math.sqrt(Math.random()) * r; puff('smoke', x + Math.sin(a) * m, .15, z + Math.cos(a) * m, rand(1, 1.9), rand(.6, 1), .4, 1.3, STEAM, .8); } if ((tick -= dt) <= 0) { const h = G.hero; if (h && !f.gone && !(h.inv > 0) && Math.hypot(h.x - x, h.z - z) < r) { tick = .6; hit(f, .22, { x, z, far: true, element: 'fire', knock: 0 }); } } if (left <= 0) wet.cool(); } return true; }, kill() { d?.kill?.(); ring?.kill?.(); ring = null; const i = f.wets.indexOf(wet); if (i >= 0) f.wets.splice(i, 1); } };
  if (hot) wet.boil(hot); f.wets.push(wet); addHaz(wet);
}
const wetAt = (f, x, z, m = .5) => f.wets.some(w => !w.dead && Math.hypot(w.x - x, w.z - z) < w.r + m);
const slick = (f, yaw) => { for (let d = 0; d <= 5; d += .7) if (wetAt(f, f.x + Math.sin(yaw) * d, f.z + Math.cos(yaw) * d)) return true; return false; };
// 던지는 젖은 수건: 인스턴스 메시 하나로 8개까지
let ragM = null; const ragUse = new Array(8).fill(false);
function rag() {
  if (!ragM) { const g = new T.IcosahedronGeometry(.5, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .8 + .28 * Math.sin(x * 9 + y * 5) * Math.cos(z * 8 + y * 7); p.setXYZ(i, x * k * 1.15, y * k * .7, z * k); } g.computeVertexNormals(); ragM = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: '#6f7350', roughness: .5 }), 8); ragM.frustumCulled = false; ragM.castShadow = true; M4.makeScale(0, 0, 0); for (let i = 0; i < 8; i++) ragM.setMatrixAt(i, M4); }
  if (ragM.parent !== G.scene) G.scene?.add(ragM); let i = ragUse.indexOf(false); if (i < 0) i = 0; ragUse[i] = true; ragM.visible = true;
  return { set(x, y, z, a = 0, b = 0) { QT.setFromEuler(EU.set(b, a, a * .6)); ragM.setMatrixAt(i, M4.compose(V1.set(x, y, z), QT, V2.set(1, 1, 1))); ragM.instanceMatrix.needsUpdate = true; if (chance(.3)) puff('drop', x, y, z, -.5, .5, .12, .06, WATER, 1.2); }, kill() { ragUse[i] = false; ragM.setMatrixAt(i, M4.makeScale(0, 0, 0)); ragM.instanceMatrix.needsUpdate = true; ragM.visible = ragUse.includes(true); } };
}
function splash(x, z, s = 1) { for (let i = 0; i < 9 * s; i++) { S.sprite = 'drop'; S.x = x + rand(-.4, .4) * s; S.y = .3; S.z = z + rand(-.4, .4) * s; S.vx = rand(-2.6, 2.6); S.vy = rand(2, 4.6); S.vz = rand(-2.6, 2.6); S.life = .55; S.size = .16; S.size1 = .08; S.color = '#cfeeea'; S.intensity = 1.5; S.add = 0; S.grav = -12; G.fx.spawn(S); } S.grav = 0; for (let i = 0; i < 4 * s; i++) puff('smoke', x + rand(-.6, .6), .3, z + rand(-.6, .6), rand(.8, 1.6), .9, .6, 1.7, STEAM, .8); }
const BG = [[1, 1.45], [.7, 1.1]];
const bt = {
  *scrub(f) { // 때수건으로 밀고 당기기. 한 번 밀 때마다 한 걸음 다가온다
    const n = f.phase + 1; let post = 0; for (let i = 0; i < n; i++) { const w = i ? .68 : 1, r = 4.1; mark(f); const t = tele(f, 'cone', { r, arc: 1.1, t: w }); post = swing(f, i % 2 ? 'atk2' : 'atk', w); if (!i) snd('growl', f, .7, .5); yield* aim(f, [t], w - .2, w * .45, 3); t.follow = false; yield* lunge(f, f.yaw, 1.1, w); strike(t, .95, { knock: 6 }); slashFx(f, r, 1.1, { reverse: i % 2 === 1, width: 2 }); snd('heavy', f, .9, .75); G.shake(.22); const p = ahead(f, 2.4); G.fx.burst('dust', p.x, .2, p.z, { scale: .8 }); yield .1; } gap(f, BG); yield post * .8;
  },
  *pour(f) { // 끓는 물 끼얹기: 부채꼴. 물이 떨어진 자리는 잠시 끓고, 식으면 미끄럽다
    const w = 1.1, r = 6.4, t = tele(f, 'cone', { r, arc: .52, t: w }), post = play(f, 'pour', w, .6); snd('potion', f, .8, .6); yield* aim(f, [t], w, w * .58, 3); strike(t, 1, { element: 'fire', knock: 5 }); snd('burst', f, .8, 1.3); tip(f, 'wet', tr('젖은 바닥에서 몸을 던지면 벽까지 멈추지 못해요'));
    for (const [d, a, s] of f.phase > 1 ? [[2.6, 0, 1.2], [4.3, -.27, 1.3], [4.3, .27, 1.3], [5.9, 0, 1.3], [5.8, .4, 1.1], [5.8, -.4, 1.1]] : [[2.6, 0, 1.2], [4.3, -.24, 1.3], [4.3, .24, 1.3], [5.8, 0, 1.2]]) { const p = ahead(f, d, a); if (!G.level.los(f.x, f.z, p.x, p.z)) continue; splash(p.x, p.z, .9); addWet(f, p.x, p.z, s, 3); } gap(f, BG); yield post * .6; yield* open(f, 1.5, tr('들통이 비었다'));
  },
  *fling(f) { // 젖은 수건 던지기. 떨어진 자리가 젖는다
    const n = f.phase > 1 ? 4 : 2; for (let i = 0; i < n; i++) { const w = i ? .55 : .85; mark(f); const post = play(f, 'cast', w, .6); if (!i) snd('growl', f, .5, .7); yield* aim(f, [], w, w, 4.5); const h = G.hero, k = i % 2 ? .75 : .1, p = G.level.clamp(f.tx + (h.vx || 0) * k, f.tz + (h.vz || 0) * k, f.tx, f.tz, .3), q = ahead(f, 1); snd('swing2', f, .7, .7); lob(f, rag(), q.x, 2.6, q.z, p.x, p.z, { r: 1.7, t: .95, k: .9, high: 2.8, hit: { slow: 1 }, land: (x, z) => { splash(x, z); G.fx.burst('dust', x, .1, z, { scale: .8 }); snd('slam', { x, z }, .4, 1.5); if (!f.gone) addWet(f, x, z, 1.4, f.phase > 1 ? 1.8 : 0); } }); if (i === n - 1) { gap(f, BG); yield post * .8; } }
  },
  *slide(f) { // 배로 미끄러지기. 마른 바닥은 6m 남짓, 젖은 바닥은 벽까지. 벽에 처박히면 큰 빈틈
    const n = f.phase; for (let j = 0; j < n; j++) {
      const w = j ? .85 : 1.15, L = () => { const s = slick(f, f.yaw); f.slick = s; return reach(f.x, f.z, f.yaw, s ? 20 : 6.6, f.r * .85); }; mark(f); turn(f, facing(f), 9, .1); let len = L(); const t = tele(f, 'line', { h: len + f.r, w: 2.6, t: w }); play(f, 'ready', w, 1); if (!j) snd('bruteRoar', f, .8, .75);
      while (f.actT < w - 1e-5) { if (f.actT < w * .64) { const b = f.yaw; turn(f, facing(f), 3.6, f.dt); if (b !== f.yaw) { t.yaw = f.yaw; t.dirty = true; } const l = L(); if (Math.abs(l - len) > .35) { len = l; t.h = l + f.r; t.d?.set?.({ h: t.h }); } } yield 0; }
      const s = f.slick, v = s ? 15.5 : 12, full = reach(f.x, f.z, t.yaw, len + 1.2, f.r * .85) < len + .6; t.follow = false; f.rig.play('charge', { dur: .5, loop: true }); snd('dash', f, 1, .6); let q = 0, d0 = 0; const x0 = f.x, z0 = f.z;
      const wall = yield* lunge(f, t.yaw, len + (full ? 1 : 0), w + (len + (full ? 1 : 0)) / v, () => { if (!f.hitOnce && inside(t)) contact(f, 1.25, { knock: 11 }, .5); if ((q -= f.dt) < 0) { q = .07; splash(f.x, f.z, .4); G.shake(.1); } for (const o of G.foes) if (o.summoned && !o.dead && !o.hidden && Math.hypot(o.x - f.x, o.z - f.z) < f.r + o.r + .3 && G.time - (o.bowl || -9) > 1) { o.bowl = G.time; hurtFoe(o, { flat: o.maxHp * .6, noProc: true, knock: 12, stagger: .7, dir: { x: Math.sin(t.yaw), z: Math.cos(t.yaw) } }); } const d = Math.hypot(f.x - x0, f.z - z0); if (f.phase > 1 && d - d0 > 3.2) { d0 = d; addWet(f, f.x, f.z, 1.2); } }); f.rig.stop();
      if (wall) { const a = t.yaw; G.fx.burst('slam', f.x + Math.sin(a) * f.r, 1, f.z + Math.cos(a) * f.r, { scale: s ? 2 : 1.4 }); G.fx.shock(f.x, 1.2, f.z, { radius: 6, strength: .8, life: .5 }); snd('slam', f, 1, .7); snd('crit', f, .8, .7); G.shake(s ? 1 : .7); if (s) G.hitstop(.09); gap(f, BG); yield .08; yield* open(f, s ? 4.8 : 3.3, s ? tr('크게 부딪힘') : tr('부딪힘')); return; }
      f.rig.play('roar', { dur: .6 }); yield j < n - 1 ? .3 : .75; } gap(f, BG);
  },
  *whirl(f) { // 들통 돌리기: 끓는 물을 흩뿌리며 쫓아온다. 도망치고 나면 어지러워한다
    const w = 1.15, r = 3; let t = tele(f, 'circle', { r, t: w }); play(f, 'wind', w, 1); snd('growl', f, .9, .45); yield* aim(f, [], w, w, 3); f.rig.play('whirl', { dur: .6, loop: true }); snd('whirl', f, .8, .7); strike(t, .8, { knock: 6 });
    for (let i = 0; i < 5; i++) { t = tele(f, 'circle', { r, t: .78, intensity: .9 }); mark(f); for (; f.actT < .78 - 1e-5;) { f.flowT = f.los ? 0 : .3; go(f, f.tx, f.tz, 2.7); if (chance(.5)) { const a = rand(6.28); puff('drop', f.x + Math.sin(a) * 2.6, 1.6, f.z + Math.cos(a) * 2.6, .5, .4, .16, .08, '#cfeeea', 1.4); } yield 0; } strike(t, .7, { knock: 6 }); snd('swing', f, .7, .55); G.shake(.12); const a = rand(6.28), p = G.level.clamp(f.x + Math.sin(a) * rand(2.4, 4.4), f.z + Math.cos(a) * rand(2.4, 4.4), f.x, f.z, .5); splash(p.x, p.z, .7); addWet(f, p.x, p.z, 1.15, 1.6); }
    f.wx = f.wz = 0; gap(f, BG); yield* open(f, 3.8, tr('어지러움'));
  },
  *guest(f) { const w = 1, post = swing(f, 'summon', w); snd('bruteRoar', f, .6, 1.1); say(f, tr('다음 손님'), '#ffb08a'); yield* aim(f, [], w, w, 3); guests(f, Math.min(2, 4 - adds(f))); gap(f, BG); yield post; },
};
let steamT = 0;
function batherTick(f, dt) { if ((steamT -= dt) < 0) { steamT = .16; f.rig.hand(_l, 'L'); puff('smoke', _l.x + rand(-.15, .15), Math.max(.2, _l.y - .35), _l.z + rand(-.15, .15), rand(.7, 1.2), rand(.7, 1.1), .3, .95, STEAM, .7); } bossTick(f, dt); }
function* batherWake(f) { yield* roar(f, 1.9, WATER); f.invuln = f.unstop = false; f.script = ['pour']; f.cd = .6; }
function* batherChange(f) { for (const w of f.wets) w.cool(); yield* roar(f, 1.7, WATER); splash(f.x, f.z, 2.5); snd('burst', f, 1, .8); yield .5; f.invuln = f.unstop = false; f.script = ['guest', 'whirl', 'slide']; f.cd = .4; }
function* batherFall(f, dx, dz) { f.rig.play('stagger', { dur: 1.3, loop: true }); G.fx.burst('blood', f.x, 1.6, f.z, { scale: 1.8, dirX: dx, dirZ: dz }); for (let i = 0; i < 3; i++) { yield .2; splash(f.x + rand(-1, 1), f.z + rand(-1, 1), 1.2); shine(f, WATER); snd('burst', f, .6, .8 + i * .12); } f.rig.die(dx, dz, 3); yield .35; splash(f.x, f.z, 3); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.6 }); G.shake(.8); snd('slam', f, 1, .6); }

export const CH2 = {
  lamp: { phases: [.5], poise: .16, near: 3.2, init: lampInit, wake: f => run(f, lampWake(f)), hurt: bossHurt, tick: lampTick, change: lampChange, fall: lampFall, moves: {
    sweep: { w: d => d < 5.2 ? 3 : 0, go: lm.sweep }, hook: { w: d => d > 3 && d < 8 ? 2.8 : .4, go: lm.hook, cd: 6 }, embers: { w: d => d > 4 ? 2.4 : 1, go: lm.embers, cd: 7 }, snuff: { w: () => 3.4, go: lm.snuff, cd: 9, ok: f => litN(f) > (heroLit(f) ? 0 : 1) }, step: { w: d => d > 6 ? 5 : 2.8, go: lm.step, cd: 8, ok: f => !heroLit(f) && litN(f) < f.lamps.length },
    night: { phase: 2, w: () => 2.6, go: lm.night, cd: 17, ok: f => litN(f) > 0 }, call: { phase: 2, w: () => 1.6, go: lm.call, cd: 20, ok: f => adds(f) < 1 } } },
  bather: { phases: [.5], poise: .15, near: 3.2, init: f => { f.wets = []; ragM && G.scene && (ragM.visible = false); }, wake: f => run(f, batherWake(f)), hurt: bossHurt, tick: batherTick, change: batherChange, fall: batherFall, moves: {
    scrub: { w: d => d < 5 ? 3 : 0, go: bt.scrub }, pour: { w: d => d < 7.5 ? 2.6 : .5, go: bt.pour, cd: 7 }, fling: { w: d => d > 4 ? 2.6 : .7, go: bt.fling, cd: 6 }, slide: { w: (d) => d > 3.5 ? 3.4 : 1.2, go: bt.slide, cd: 7 },
    whirl: { phase: 2, w: () => 2.4, go: bt.whirl, cd: 16 }, guest: { phase: 2, w: () => 1.6, go: bt.guest, cd: 20, ok: f => adds(f) < 1 } } },
};
