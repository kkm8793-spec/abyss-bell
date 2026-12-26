// 보스 둘: 묘지기 그롬(digger), 거인 모르반(ringer: 등에 멘 우리 속에서 군주 바르낙의 심장이 뛴다). 모든 공격은 예고 → 판정 → 숨 고르기 순서의 대본이다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, pick, rand, wrap, yawTo } from './core.js';
import { K, addHaz, ahead, aim, blast, contact, go, hit, inside, killTele, lob, lunge, mark, orbit, reach, run, snd, stepAct, strike, swing, tele, till, turn, warmRings, wave } from './foes-kit.js';

export const PALE = '#ffd9b0', EMBER = '#ff5a2a', BLOOD = '#c01810', facing = f => yawTo(f.x, f.z, f.tx, f.tz), gone = () => !G.hero || G.hero.dead;
export const adds = f => { let n = 0; for (const o of G.foes) if (o.summoned && !o.dead && o.pack === f.pack) n++; return n; };
export const slashFx = (f, r, half, o = {}) => G.fx.slash({ x: f.x, y: o.y ?? 1.3, z: f.z, yaw: f.yaw, radius: r, arc: half * 2, color: o.color || '#ff4a2a', color2: PALE, dur: .3, width: o.width || 1.5, reverse: !!o.reverse, intensity: 2.6 });
/** 이 보스가 깔아 둔 것을 모두 거둔다(경직·단계 전환 때 안전하게) */
export function sweepHaz(f) { for (const h of K.haz) if (h.foe === f && !h.dead) { h.dead = true; h.kill?.(); } for (const t of K.teles) if (t.f === f) killTele(t); f.bells = []; f.busy = 0; }
/** 땅에서 솟았다 들어가는 소품 */
export function pop(f, kind, x, z, { life = 1, deep = 1.5, scale = 1, color, yaw = rand(6.28) }) { const p = G.fx.prop(kind, { color, scale }); let t = 0; if (!p) return; p.set(x, 0, z, yaw); addHaz({ foe: f, type: 'prop', update(dt) { t += dt; p.set(x, -deep * (1 - clamp((life - t) / .3, 0, 1)), z, yaw + Math.sin(t * 22) * .06); return t < life; }, kill() { p.kill(); } }); }
// 무덤 흙덩이: 인스턴스 메시 하나로 12개까지
let clodM = null; const clodUse = new Array(12).fill(false);
function clod() {
  if (!clodM) { const g = new T.IcosahedronGeometry(.42, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .82 + .3 * Math.abs(Math.sin(x * 9 + z * 5) * Math.cos(y * 8 + x * 3)); p.setXYZ(i, x * k, y * k * .85, z * k); } g.computeVertexNormals(); clodM = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: '#6a4a30', roughness: .95, flatShading: true }), 12); clodM.frustumCulled = false; clodM.castShadow = true; M4.makeScale(0, 0, 0); for (let i = 0; i < 12; i++) clodM.setMatrixAt(i, M4); }
  if (clodM.parent !== G.scene) G.scene?.add(clodM); let i = clodUse.indexOf(false); if (i < 0) i = 0; clodUse[i] = true; clodM.visible = true;
  return { set(x, y, z, a = 0, b = 0) { EU.set(b, a, a * .7); clodM.setMatrixAt(i, M4.compose(V1.set(x, y, z), QT.setFromEuler(EU), V2.set(1, 1, 1))); clodM.instanceMatrix.needsUpdate = true; if (chance(.35)) G.fx.spawn(DP(x, y, z)); }, kill() { clodUse[i] = false; clodM.setMatrixAt(i, M4.makeScale(0, 0, 0)); clodM.instanceMatrix.needsUpdate = true; clodM.visible = clodUse.includes(true); } };
}
const _d = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .5, size: .2, size1: .5, color: '#5a4636', intensity: .8, sprite: 'smoke', grav: 0, drag: 1, add: 0 }, DP = (x, y, z) => { _d.x = x + rand(-.2, .2); _d.y = y; _d.z = z + rand(-.2, .2); return _d; };
const M4 = new T.Matrix4(), QT = new T.Quaternion(), EU = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3();
export function quake(x, z, r, shake = .5, s = 'slam') { G.fx.burst('slam', x, .1, z, { scale: r / 2.2 }); G.fx.decal('ring', x, z, { size: r * 1.2, color: '#ff7a4a', life: .45 }); G.fx.decal('crack', x, z, { size: r * .9, life: 5, yaw: rand(6.28), color: '#c8622e', intensity: .9 }); snd(s, { x, z }, 1, .85); G.shake(shake); }

// ── 공통 틀 ──
export function bossInit(f) { const B = BOSS[f.type]; f.invuln = true; f.phases = B.phases; f.poiseMax = f.maxHp * B.poise; f.cds = {}; f.script = []; f.last = ''; f.bells = []; f.busy = 0; f.undying = () => { if (f.phase > B.phases.length || f.gone) return false; f.force = true; return true; }; B.init?.(f); }
/** 비틀거리는 틈. 피해 +50% */
export function* tired(f, t, word = tr('빈틈')) { f.vuln = 1.5; f.rig.play('stagger', { dur: 1.3, loop: true }); G.ui?.number(f.x, f.h + .4, f.z, word, 'info', '#ffe08a'); yield t; f.rig.stop(); f.vuln = 1; }
function* collapse(f, t) { sweepHaz(f); f.poise = 0; f.poiseMax *= 1.12; f.unstop = true; f.y = 0; G.fx.burst('perfect', f.x, f.h * .5, f.z, { color: '#ffe08a', scale: 1.6 }); G.fx.shock(f.x, 1.5, f.z, { radius: 5, strength: .6, life: .5 }); snd('crit', f, 1, .7); G.shake(.5); G.hitstop(.08); yield* tired(f, t, tr('무너짐')); f.unstop = false; f.cd = .5; }
export function bossHurt(f, n) {
  if (f.unstop || f.invuln) return; const B = BOSS[f.type], th = B.phases[f.phase - 1]; f.poise += n * (f.vuln > 1 ? .3 : 1);
  if (th !== undefined && f.hp <= th * f.maxHp) { f.hp = Math.max(f.hp, Math.round(th * f.maxHp)); turnPhase(f); return; }
  if (f.poise >= f.poiseMax && !f.sunk) run(f, collapse(f, 3.2));
}
function turnPhase(f) { f.force = false; f.phase++; f.hp = Math.max(f.hp, Math.round(BOSS[f.type].phases[f.phase - 2] * f.maxHp)); f.invuln = true; f.unstop = true; f.poise = 0; sweepHaz(f); run(f, BOSS[f.type].change(f)); G.emit('bossPhase', f); }
export function bossTick(f, dt) {
  const B = BOSS[f.type]; if (f.force) return turnPhase(f); if (f.disabled && !f.held) f.poise += f.maxHp * .035; f.held = f.disabled;
  if (f.act) return stepAct(f, dt); if (gone()) { f.wx = f.wz = 0; return; } if (f.poise >= f.poiseMax) return run(f, collapse(f, 3.2)); if (f.disabled) return;
  const far = f.lost ? 1.5 : B.near; if (f.d > far || !f.los) go(f, f.tx, f.tz, f.speed * (f.d > 9 ? 1.4 : 1)); else if (!f.lost) orbit(f, B.near * .9, f.speed * .35); turn(f, f.los || f.lost ? facing(f) : Math.atan2(f.wx, f.wz), 3.2, dt);
  if (f.cd <= 0 && (f.los || f.d < 5) && Math.abs(wrap(facing(f) - f.yaw)) < .5) { const m = choose(f, B); if (m) { f.last = m; f.cds[m] = G.time + (B.moves[m].cd || 0); f.count = (f.count || 0) + 1; run(f, B.moves[m].go(f)); f.wx = f.wz = 0; } }
}
function choose(f, B) {
  if (f.script.length && G.time >= f.busy) return f.script.shift(); let sum = 0; const L = [];
  for (const m in B.moves) { const M = B.moves[m]; if (M.phase > f.phase || m === f.last || G.time < (f.cds[m] || 0) || (G.time < f.busy && !M.busy) || (M.ok && !M.ok(f))) continue; const w = M.w(f.d, f.phase); if (w > 0) { sum += w; L.push(m, w); } }
  let r = rand(sum); for (let i = 0; i < L.length; i += 2) if ((r -= L[i + 1]) <= 0) return L[i]; return L.length ? L[0] : (f.last = '');
}
export const gap = (f, a) => { const [x, y] = a[f.phase - 1]; f.cd = rand(x, y) * f.cdK; };

// ══ 묘지기 그롬 ══
const DG = [[1, 1.5], [.65, 1.05]];
const dg = {
  *sweep(f) { // 삽 휩쓸기. 2단계부터는 되돌려 한 번 더
    let w = .95, t = tele(f, 'cone', { r: 4.3, arc: 1.15, t: w }), post = swing(f, 'atk', w); snd('growl', f, .7, .6); yield* aim(f, [t], w - .2, w * .5, 3); t.follow = false; yield* lunge(f, f.yaw, .9, w); strike(t, 1, { knock: 7 }); slashFx(f, 4.2, 1.2); snd('heavy', f, 1, .8); G.shake(.25); G.fx.burst('dust', ...at(f, 2.4), { scale: 1 });
    if (f.phase > 1 || chance(.3)) { yield post * .25; mark(f); w = .78; t = tele(f, 'cone', { r: 4.7, arc: 1.15, t: w }); post = swing(f, 'atk', w); yield* aim(f, [t], w - .2, w * .45, 3.4); t.follow = false; yield* lunge(f, f.yaw, 1.2, w); strike(t, 1, { knock: 7 }); slashFx(f, 4.6, 1.2, { reverse: true }); snd('heavy', f, 1, .9); G.shake(.25); }
    gap(f, DG); yield post * .9;
  },
  *triple(f) { // 앞으로 뛰며 세 번 내려찍는다. 마지막엔 삽이 박혀 빈틈
    for (let i = 0; i < 3; i++) {
      const w = [1.05, .72, .72][i]; mark(f); turn(f, facing(f), i ? 9 : 14, .12); const len = clamp(f.d - .6, 1.6, 4.2), step = Math.min(len - 1.4, reach(f.x, f.z, f.yaw, len, f.r) - .2), p = ahead(f, Math.max(step, 0) + 1.5), t = tele(f, 'circle', { x: p.x, z: p.z, r: 2.25, t: w, follow: false }); swing(f, 'slam', w); if (!i) snd('growl', f, .8, .55);
      yield* till(f, w * .45); if (step > .1) yield* lunge(f, f.yaw, step, w, k => { f.y = Math.sin(k * Math.PI) * .7; }); f.y = 0; yield* till(f, w); strike(t, 1.05, { knock: 6 }); quake(t.x, t.z, 2.25, .45); yield i < 2 ? .16 : .3;
    } gap(f, DG); yield* tired(f, 1.9);
  },
  *dirt(f) { // 무덤 흙 다섯 덩이를 부채꼴로
    const n = f.phase > 1 ? 2 : 1; for (let j = 0; j < n; j++) {
      const w = j ? .6 : .8; mark(f); const post = swing(f, 'dig', w); snd('dig', f, .9); yield* aim(f, [], w, w, 4); const d = clamp(f.d, 3, 10), a = facing(f); G.fx.burst('dust', ...at(f, 1), { scale: 1 });
      for (let i = -2; i <= 2; i++) { const q = a + i * Math.min(.5, 2 / d), r = d * (1 - .03 * i * i); if (G.level.blocked(f.x + Math.sin(q) * r, f.z + Math.cos(q) * r, .1)) continue; lob(f, clod(), f.x + Math.sin(a) * .8, 1.8, f.z + Math.cos(a) * .8, f.x + Math.sin(q) * r, f.z + Math.cos(q) * r, { r: 1.4, t: 1.05 + Math.abs(i) * .09, k: .85, high: 3.4, hit: { slow: .8 }, land: (x, z) => { G.fx.burst('slam', x, .1, z, { scale: .6 }); G.fx.decal('scorch', x, z, { size: 1.4, life: 4, color: '#2a1d12' }); snd('dig', { x, z }, .6, .8); } }); }
      if (j < n - 1) yield post * .4 + .25; else { gap(f, DG); yield post * .9; }
    }
  },
  *hands(f) { // 묻힌 손들이 줄지어 솟는다. 2단계는 세 갈래
    const w = .8, post = swing(f, 'summon', w); snd('dig', f, .9, .7); yield* aim(f, [], w * .7, w * .7, 4); const A = f.phase > 1 ? [-.52, 0, .52] : [0], y = f.yaw;
    for (const a of A) { const len = reach(f.x, f.z, y + a, 12, .3), n = Math.floor((len - 1) / 1.3); for (let i = 0; i < n; i++) { const r = 1.7 + i * 1.3, x = f.x + Math.sin(y + a) * r, z = f.z + Math.cos(y + a) * r; blast(f, x, z, { r: 1, t: .75 + i * .085, k: .9, hit: { slow: 1.2, knock: 1 }, boom: (x, z) => { pop(f, 'gravehand', x, z, { life: 1.1, yaw: y + Math.PI }); G.fx.burst('dust', x, .1, z, { scale: .7 }); if (i % 2 === 0) snd('skelRise', { x, z }, .6, rand(.9, 1.2)); } }); } }
    gap(f, DG); f.cd += .5; yield post + .5;
  },
  *burrow(f) { // 땅속으로 들어가 영웅 발밑에서 솟구친다. 원이 뜨면 비켜서기
    const w = .7; swing(f, 'dig', w); snd('dig', f, 1, .6); yield w * .6; f.unstop = true; f.sunk = true; for (let t = 0; t < .5; t += f.dt) { f.y = -3.4 * (t / .5) ** 2; if (chance(.5)) G.fx.burst('dust', f.x + rand(-1, 1), .1, f.z + rand(-1, 1), { scale: .8 }); yield 0; }
    f.hidden = f.vanish = true; G.fx.decal('crack', f.x, f.z, { size: 1.6, life: 4, color: '#8a5a34', intensity: .5 }); let q = 0;
    for (let t = 0; t < 2.2 && f.d > 1; t += f.dt) { f.flowT = f.los ? 0 : .3; go(f, f.tx, f.tz, 8); if ((q -= f.dt) <= 0) { q = .09; G.fx.burst('dust', f.x, .1, f.z, { scale: .7 }); snd('dig', f, .35, rand(.8, 1.2)); } yield 0; }
    f.wx = f.wz = f.mvx = f.mvz = 0; const T2 = .95; mark(f); const t = tele(f, 'circle', { r: 2.8, t: T2, follow: false }); while (f.actT < T2 - .16) { if (chance(.3)) G.fx.burst('dust', f.x + rand(-1.5, 1.5), .1, f.z + rand(-1.5, 1.5), { scale: .5 }); yield 0; }
    f.hidden = f.vanish = false; f.yaw = facing(f); f.rig.play('slam', { dur: .9 }); for (let k = 0; f.actT < T2; k++) { f.y = -3 + (f.actT - T2 + .16) / .16 * 3.6; yield 0; } f.y = 0; f.sunk = f.unstop = false; strike(t, 1.2, { knock: 9 }); quake(f.x, f.z, 2.8, .7); G.fx.burst('boneRise', f.x, .1, f.z, { scale: 1.3 }); gap(f, DG); yield .35; yield* tired(f, 1.5);
  },
  *raise(f) { const w = 1; const post = swing(f, 'summon', w); snd('castDark', f, 1, .7); G.fx.decal('rune', f.x, f.z, { size: 2.6, color: '#8f2a1a', life: 1.6 }); yield* aim(f, [], w, w, 3); G.shake(.3); const n = 4 - adds(f); for (let i = 0; i < n; i++) summon(f, 'zombie', 2.5, 6.5); gap(f, DG); yield post; },
};
const _a = [0, 0, 0]; function at(f, d, y = .1) { const p = ahead(f, d); _a[0] = p.x; _a[1] = y; _a[2] = p.z; return _a; }
function summon(f, type, a, b) { const c = G.level.near(G.hero.x, G.hero.z, a, b) || f; K.spawn(type, c.x, c.z, { level: f.level, pack: f.pack, asleep: false, rise: true, summoned: true }); }

// ══ 거인 모르반 ══
const RG = [[1.1, 1.6], [.8, 1.2], [.55, .9]];
const SPIN = [.95, .74, .64], levelHeart = () => G.level.things?.find(t => t.type === 'bell')?.ring?.(), RATE = [.85, 1.1, 1.45];
/** 두근: 큰 박동이 울리고 .2초 뒤 작은 박동이 따른다(모양뿐, 판정은 없다). 검붉은 고리가 퍼지고 등의 심장이 함께 부푼다 */
function beat(f, x, z, k = 1) { const one = q => { G.fx.shock(x, 2, z, { radius: 6 * q, strength: .55 * q, life: .55 }); G.fx.light(x, 2.5, z, { color: '#ff3a1a', intensity: 26 * q, dist: 13, life: .5 }); G.fx.decal('ring', x, z, { size: 3.4 * q, color: BLOOD, life: .5, intensity: .8 }); G.fx.decal('scorch', x, z, { size: 2.2 * q, color: '#2a0505', life: .9, intensity: .7 }); }; one(k); let t = 0; addHaz({ foe: f, type: 'beat', x, z, update(dt) { t += dt; if (t < .2) return true; one(k * .62); G.shake(.15 * k); return false; }, kill() {} }); }
/** 심장이 크게 한 번 뛴다. n번째 고리일수록 다급하다 */
function toll(f, n) { snd('heart', f, 1, n ? .9 + n * .08 : .9); levelHeart(); f.rig.beat?.(1, RATE[f.phase - 1]); G.shake(.3); beat(f, f.x, f.z); }
function* center(f) { // 가운데로 뛰어 자리를 잡는다
  const d = Math.hypot(f.home.x - f.x, f.home.z - f.z); if (d < 2) return; const w = 1.05; mark(f); f.yaw = yawTo(f.x, f.z, f.home.x, f.home.z); const t = tele(f, 'circle', { x: f.home.x, z: f.home.z, r: 3, t: w, follow: false }); swing(f, 'slam', w); yield* till(f, .4); yield* lunge(f, f.yaw, d, w, k => { f.y = Math.sin(k * Math.PI) * 2.2; }); f.y = 0; yield* till(f, w); strike(t, 1.1, { knock: 9 }); quake(f.x, f.z, 3, .6); yield .45;
}
const rg = {
  *sweep(f) { // 망치 휩쓸기. 단계만큼 이어진다
    const n = f.phase; let post = 0; for (let i = 0; i < n; i++) { const w = i ? SPIN[f.phase - 1] + .06 : [1, .92, .85][f.phase - 1], r = 4.7 + i * .25; mark(f); const t = tele(f, 'cone', { r, arc: 1.12, t: w }); post = swing(f, 'atk', w); if (!i) snd('growl', f, .6, .5); yield* aim(f, [t], w - .2, w * .5, 3.2); t.follow = false; yield* lunge(f, f.yaw, 1.3, w); strike(t, 1, { knock: 8 }); slashFx(f, r, 1.18, { reverse: i % 2 === 1, width: 1.9 }); snd('heavy', f, 1, .75); G.shake(.3); yield .14; } gap(f, RG); yield post * .8;
  },
  *slam(f) { // 내려찍기 → 한 박자 뒤 앞쪽으로 퍼지는 파동. 뒤로 돌면 안전, 아니면 박자에 맞춰 구르기
    const w = 1.12, p = ahead(f, 2.7), t = tele(f, 'circle', { x: p.x, z: p.z, r: 2.9, t: w }), post = swing(f, 'slam', w); yield* aim(f, [t], w, w * .5, 3); strike(t, 1.3, { knock: 9 }); quake(t.x, t.z, 2.9, .7); snd('clang', f, .5, .6); f.rig.beat?.(.6);
    wave(f, t.x, t.z, { r0: 1.6, r1: 8.5, speed: 6, k: .8, hold: .45, gaps: [f.yaw + Math.PI], half: 1.05, height: .7 }); gap(f, RG); f.cd += .5; yield .6; if (f.phase < 3) yield* tired(f, 1.6); else yield post * .6;
  },
  *toll(f) { // 심장 박동 고리. 틈으로 걸어가거나 고리를 뚫고 구른다. 뒤 단계는 엇박자로 이어진다
    const beat = f.phase === 1 ? [] : f.phase === 2 ? [pick([1.2, .95])] : pick([[1.25, .8], [.8, 1.25], [1, 1]]), sp = [5.2, 5.7, 6.1][f.phase - 1]; let w = 1.35, a = rand(6.28), post = 0;
    for (let i = 0; i <= beat.length; i++) { mark(f); post = swing(f, 'toll', w); const g = [a, a + 2.094, a + 4.189]; wave(f, f.x, f.z, { r0: 1.2, r1: f.R + 1.5, speed: sp, k: .95, hold: w, gaps: g, half: .33, height: 1, from: f, color: '#ff4a1c', start: () => toll(f, i) }); if (!i) snd('castDark', f, .8, .6); yield w; a += rand(.2, .36) * (chance(.5) ? 1 : -1); w = beat[i] || 0; }
    f.cd = 0; yield Math.max(post * .6, f.phase < 3 ? 1 : .5); gap(f, RG); f.cd += .5; if (f.phase < 3) yield* tired(f, 1.5);
  },
  *charge(f) { // 돌진. 벽이나 떨어진 우리에 부딪히게 만들면 크게 비틀거린다
    const n = f.phase > 2 ? 2 : 1; for (let j = 0; j < n; j++) {
      const w = j ? .85 : 1.1; mark(f); turn(f, facing(f), 9, .1); let len = reach(f.x, f.z, f.yaw, clamp(f.d + 5, 8, 17), f.r * .85); const t = tele(f, 'line', { h: len + f.r, w: 2.7, t: w }); f.rig.play('roar', { dur: w * 1.2 }); if (!j) snd('bruteRoar', f, 1, .6);
      while (f.actT < w - 1e-5) { if (f.actT < w * .62) { const b = f.yaw; turn(f, facing(f), 3.4, f.dt); if (b !== f.yaw) { t.yaw = f.yaw; const l = reach(f.x, f.z, f.yaw, clamp(f.d + 5, 8, 17), f.r * .85); if (Math.abs(l - len) > .4) { len = l; t.h = l + f.r; t.d?.set?.({ h: t.h }); } t.dirty = true; } } yield 0; }
      t.follow = false; f.rig.play('charge', { dur: .5, loop: true }); let q = 0, bell = null; const wall = yield* lunge(f, t.yaw, len + 1, w + (len + 1) / 14.5, () => { if (!f.hitOnce && inside(t)) contact(f, 1.25, { knock: 11 }, .45); if ((q -= f.dt) < 0) { q = .09; G.fx.burst('dust', f.x, .1, f.z, { scale: 1 }); snd('step', f, 1, .5); G.shake(.12); } bell = f.bells.find(b => !b.dead && b.down && Math.hypot(b.x - f.x, b.z - f.z) < f.r + 1); return !!bell; }); f.rig.stop();
      if (bell) { bell.smash(); G.hitstop(.1); run(f, collapse(f, 4)); yield 0; return; }
      if (wall) { G.fx.burst('slam', f.x + Math.sin(t.yaw) * f.r, 1, f.z + Math.cos(t.yaw) * f.r, { scale: 1.4 }); snd('slam', f, 1, .7); G.shake(.8); gap(f, RG); yield .1; yield* tired(f, 2.4); return; } yield j < n - 1 ? .25 : .7;
    } gap(f, RG);
  },
  *bells(f) { // 하늘에서 심장이 든 쇠우리가 떨어지고, 잠시 뒤 부풀어 터진다. 이때 보스는 돌진만 한다
    const w = .95, post = swing(f, 'summon', w); snd('heart', f, .8, 1.3); f.rig.beat?.(.8); G.fx.decal('rune', f.x, f.z, { size: 3, color: '#a02a14', life: 1.7 }); yield* aim(f, [], w, w, 3); const n = f.phase > 2 ? 6 : 4, P = []; let last = 0;
    for (let i = 0; i < n; i++) { let p = i ? null : { x: f.tx, z: f.tz }; for (let k = 0; k < 14 && !p; k++) { const c = G.level.near(k < 7 ? f.tx : f.home.x, k < 7 ? f.tz : f.home.z, 2.5, f.R - 1.5); if (c && P.every(q => Math.hypot(q.x - c.x, q.z - c.z) > 4.6)) p = c; } if (!p) continue; P.push(p); last = i * .42; dropBell(f, p.x, p.z, last); }
    f.busy = G.time + last + 1.2 + 2 + .9; gap(f, RG); f.cd = .9; yield post * .8;
  },
  *chains(f) { // 가운데 서서 달군 사슬을 돌린다. 같은 방향으로 함께 걷거나 굴러서 넘는다
    yield* center(f); mark(f); const w = 1.25, n = f.phase > 2 ? 4 : 3, a = facing(f) + Math.PI / n, len = f.R - .3, L = []; f.rig.play('roar', { dur: 1.4 }); snd('chain', f, 1, .8); for (let i = 0; i < n; i++) L.push(tele(f, 'line', { yaw: a + i * Math.PI * 2 / n, h: len, w: .8, t: w, follow: false })); yield* till(f, w);
    const D = f.phase > 2 ? 7.5 : 6; spokes(f, { a, n, len, dur: D, sign: chance(.5) ? 1 : -1, turn: f.phase > 2, sp: f.phase > 2 ? .52 : .46 }); f.rig.play('summon', { dur: 2.6 }); snd('chain', f, 1); for (let t = 0; t < D; t += f.dt) { f.yaw = wrap(f.yaw + f.dt * .4); if (chance(f.dt * 1.2)) snd('chain', f, .5, rand(.8, 1.1)); yield 0; } gap(f, RG); yield* tired(f, 1.9);
  },
  *summon(f) { const w = 1, post = swing(f, 'summon', w); snd('skelRise', f, 1, .7); yield* aim(f, [], w, w, 3); const n = Math.min(f.phase + 1, 4 - adds(f)); for (let i = 0; i < n; i++) summon(f, 'skel', 3, 7); gap(f, RG); f.cd += .4; yield post; },
};
/** 떨어지는 쇠우리: 붉은 원 → 낙하 → 심장이 뛰며 서 있다가(1.2초) 부풀며 큰 원 예고 → 박동 고리로 터짐 */
function dropBell(f, x, z, wait) {
  const T1 = 1.2, STAND = 1.15, WARN = .95; let t = -wait, s = 0, p = null, w = null; const yaw = rand(6.28), b = { x, z, dead: false, down: false, smash() { if (b.dead) return; b.dead = true; q.dead = true; p?.kill(); p = null; if (w && s === 3) killTele(w); G.fx.burst('spark', x, 1.2, z, { scale: 2, color: EMBER }); G.fx.burst('blood', x, 1.1, z, { scale: 1.8 }); G.fx.burst('slam', x, .2, z); G.fx.shock(x, 1.2, z, { radius: 6, strength: .9, life: .5 }); snd('heart', { x, z }, 1, 1.25); snd('clang', { x, z }, .8, .7); G.shake(.8); } }; f.bells.push(b);
  const q = addHaz({ foe: f, type: 'bell', x, z, update(dt) {
    t += dt; if (t < 0) return true; if (s === 0) { s = 1; w = tele(f, 'circle', { x, z, r: 2.1, t: T1, free: true }); p = G.fx.prop('bell', { scale: 1 }); }
    if (s === 1) { const u = clamp((t - T1 + .45) / .45, 0, 1); p.set(x, 13 * (1 - u * u), z, yaw, (1 - u) * .25); if (t >= T1) { s = 2; b.down = true; strike(w, 1.25, { knock: 8, far: true }); quake(x, z, 2.1, .35); snd('clang', { x, z }, .8, .9); } return true; }
    const u = t - T1; if (s === 2) { const k = Math.exp(-u * 4) * .22; p.set(x, 0, z, yaw, Math.sin(u * 26) * k, Math.cos(u * 21) * k); if (u > STAND) { s = 3; w = tele(f, 'circle', { x, z, r: 4, t: WARN, free: true, intensity: 1.1 }); snd('heart', { x, z }, .45, 1.5); } return true; }
    const v = u - STAND; p.set(x, 0, z, yaw, Math.sin(v * 55) * .07 * v, Math.cos(v * 49) * .07 * v); p.scale(1 + .09 * v * Math.abs(Math.sin(v * (9 + v * 8)))); if (v < WARN) return true;
    w.done = true; b.dead = true; G.fx.burst('spark', x, 1.2, z, { scale: 1.8, color: EMBER }); G.fx.burst('explosion', x, 1, z, { color: '#ff4a1c', scale: .8 }); G.fx.burst('blood', x, 1.1, z, { scale: 1.5 }); snd('heart', { x, z }, .9, 1.2); G.shake(.3); wave(f, x, z, { r0: .8, r1: 4.2, speed: 7.5, k: .8, height: .8 }); return false;
  }, kill() { b.dead = true; p?.kill(); p = null; if (w && !w.done && w.t > 0) killTele(w); } }); return q;
}
// ── 도는 사슬 ── 인스턴스 1개로 전부 그린다
let chainM = null;
function chainMesh() {
  if (chainM) return chainM; const link = new T.TorusGeometry(.2, .062, 6, 10); link.scale(1, 1, 1); link.rotateY(Math.PI / 2); link.scale(1, 1, 1.5); const m = new T.InstancedMesh(link, new T.MeshBasicMaterial({ color: new T.Color('#ff4a1a').multiplyScalar(2.2) }), 4 * 34);
  const g = new T.BufferGeometry(), v = [], c = [], ix = []; for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { v.push((j - 1) * .62, .05, i); const k = j === 1 ? .9 : 0; c.push(k, k * .16, k * .05); } for (const [a, b] of [[0, 1], [1, 2]]) ix.push(a, b, a + 3, b, b + 3, a + 3); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  const s = new T.InstancedMesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }), 4); m.frustumCulled = s.frustumCulled = false; s.renderOrder = 4; chainM = new T.Group(); chainM.add(m, s); chainM.visible = false; return chainM;
}
function spokes(f, { a, n, len, dur, sign, turn: back, sp }) {
  const G3 = chainMesh(), [m, s] = G3.children, per = Math.min(34, Math.floor((len - 1) / .5)), seen = new Float32Array(n), cx = f.x, cz = f.z; let k = 0;
  for (let i = 0; i < n; i++) { const y = i * Math.PI * 2 / n; for (let j = 0; j < per; j++) { const r = 1.2 + j * .5; EU.set(0, y, j % 2 ? Math.PI / 2 : 0, 'YXZ'); QT.setFromEuler(EU); m.setMatrixAt(k++, M4.compose(V1.set(Math.sin(y) * r, .62 + Math.sin(j * .7) * .1, Math.cos(y) * r), QT, V2.set(1, 1, 1))); } EU.set(0, y, 0); QT.setFromEuler(EU); s.setMatrixAt(i, M4.compose(V1.set(Math.sin(y) * 1, 0, Math.cos(y) * 1), QT, V2.set(1, 1, len - 1))); }
  m.count = k; s.count = n; m.instanceMatrix.needsUpdate = s.instanceMatrix.needsUpdate = true; if (G3.parent !== G.scene) G.scene?.add(G3); G3.visible = true; G3.position.set(cx, 0, cz); let t = 0, ang = a;
  return addHaz({ foe: f, type: 'spokes', x: cx, z: cz, n, len, w: .8, get a() { return ang; }, get om() { return om(t); }, update(dt) {
    t += dt; ang += om(t) * dt; G3.rotation.y = ang; const u = Math.min(1, t / .25, (dur - t) / .3); G3.position.y = -1.2 * (1 - Math.max(0, u)); const h = G.hero;
    if (h) { const dx = h.x - cx, dz = h.z - cz, d = Math.hypot(dx, dz); for (let i = 0; i < n; i++) { if ((seen[i] -= dt) > 0 || d < 1.3 || d > len + .2) continue; const e = wrap(Math.atan2(dx, dz) - ang - i * Math.PI * 2 / n); if (Math.abs(e) < 1 && Math.abs(Math.sin(e)) * d < .42 + .16) { seen[i] = .9; hit(f, .8, { x: cx + Math.sin(ang + i * Math.PI * 2 / n) * d, z: cz + Math.cos(ang + i * Math.PI * 2 / n) * d, far: true, element: 'fire', knock: 4 }); } } }
    return t < dur; }, kill() { G3.visible = false; } });
  function om(t) { const g = clamp(t / 1.2, 0, 1); if (!back) return sign * sp * g; const mid = dur * .5, z = clamp(Math.abs(t - mid) / .7, 0, 1); return (t < mid ? sign : -sign) * sp * g * z; }
}

// ── 단계 전환·등장 ──
function* roar(f, t, big) { f.unstop = true; f.rig.play('roar', { dur: t }); yield t * .4; if (big) { G.audio?.play('bossRoar'); G.shake(1); G.fx.shock(f.x, 2, f.z, { radius: 10, strength: 1, life: .9 }); G.fx.decal('ring', f.x, f.z, { size: 11, color: big, life: .9 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.6 }); G.fx.light(f.x, 2.5, f.z, { color: big, intensity: 40, dist: 16, life: .8 }); } yield t * .5; }
function* intro(f) { f.rig.beat?.(.8, RATE[0]); yield* roar(f, 2, f.type === 'ringer' ? '#ff5a2a' : '#c8642a'); f.invuln = f.unstop = false; f.cd = .7; }
function* dgChange(f) { yield* roar(f, 1.8, '#c8642a'); f.invuln = f.unstop = false; f.script = ['raise', 'hands']; f.cd = .3; }
function* rgChange(f) {
  const last = f.phase === 3; yield* roar(f, 1.7, '#ff5a2a'); toll(f, 0); if (last) { G.emit('bossDark', true); darken(f, true); } G.fx.burst('supernova', f.x, 2, f.z, { color: '#ff5a2a', scale: .7 }); yield .8; f.invuln = f.unstop = false; f.script = last ? ['toll', 'bells', 'chains', 'charge'] : ['bells', 'chains', 'summon']; f.cd = .3;
}
/** 3단계의 어둠. 시야가 좁아지고 죽으면 되돌아온다 */
const NIGHT = { dark: [5.5, 13], ambientI: .45, sunI: .35 };
function darken(f, on) {
  const m = G.gfx?.mood; if (!m?.dark || (!on && !f.mood0)) return; f.mood0 ??= { dark: [...m.dark], ambientI: m.ambientI, sunI: m.sunI }; const a = { dark: [...m.dark], ambientI: m.ambientI, sunI: m.sunI }, b = f.mood0, c = on ? { dark: [Math.min(NIGHT.dark[0], b.dark[0]), Math.min(NIGHT.dark[1], b.dark[1])], ambientI: b.ambientI * NIGHT.ambientI, sunI: b.sunI * NIGHT.sunI } : b, o = { dark: [0, 0], ambientI: 0, sunI: 0 }; let t = 0;
  addHaz({ foe: null, type: 'mood', update(dt) { t += dt; const k = Math.min(1, t / 1.2), q = 1 - k; o.dark[0] = a.dark[0] * q + c.dark[0] * k; o.dark[1] = a.dark[1] * q + c.dark[1] * k; o.ambientI = a.ambientI * q + c.ambientI * k; o.sunI = a.sunI * q + c.sunI * k; G.gfx.setMood(o); return k < 1; }, kill() {} });
}

export const BOSS = {
  digger: { phases: [.5], poise: .2, near: 2.8, wake: f => run(f, intro(f)), hurt: bossHurt, tick: bossTick, change: dgChange, moves: {
    sweep: { w: d => d < 5 ? 3.2 : 0, go: dg.sweep }, triple: { w: d => d < 7.5 ? 2.2 : .3, go: dg.triple, cd: 7 }, dirt: { w: d => d > 3.5 ? 3 : 1, go: dg.dirt, cd: 5 }, hands: { w: d => d > 3 ? 2.6 : 1.2, go: dg.hands, cd: 6 }, burrow: { w: d => d > 7 ? 5 : 1.1, go: dg.burrow, cd: 12 }, raise: { phase: 2, w: () => 4, go: dg.raise, cd: 24, ok: f => adds(f) < 2 } } },
  ringer: { phases: [.66, .33], poise: .12, near: 3.6, init: f => { f.R = 13; const a = []; for (let i = 0; i < 12; i++) a.push(reach(f.x, f.z, i * Math.PI / 6, 18, .3)); a.sort((x, y) => x - y); f.R = clamp(a[5], 6, 16); warmRings(5); chainMesh(); if (G.scene) { G.scene.add(chainM); chainM.visible = false; } }, wake: f => run(f, intro(f)), hurt: bossHurt, tick: bossTick, change: rgChange, moves: {
    sweep: { w: d => d < 6 ? 3 : 0, go: rg.sweep }, slam: { w: d => d < 6.5 ? 2.4 : .3, go: rg.slam, cd: 5 }, toll: { w: () => 2.2, go: rg.toll, cd: 10 }, charge: { w: d => d > 5 ? 3.5 : .8, go: rg.charge, cd: 5, busy: true }, bells: { phase: 2, w: () => 2.4, go: rg.bells, cd: 15 }, chains: { phase: 2, w: () => 2, go: rg.chains, cd: 24 }, summon: { phase: 2, w: () => 2.5, go: rg.summon, cd: 30, ok: f => adds(f) < 1 } } },
};

// ── 최후 ── main이 'kill'에서 슬로모션을 걸고 약 2.7 게임초(그롬 1.1초) 뒤 대화를 연다. 그 안에 쓰러진다
export function bossDeath(f, dx, dz) {
  sweepHaz(f); f.ash = '#ff7a3a'; f.fade = 2.6; f.invuln = true; f.y = 0; f.actT = 0; run(f, BOSS[f.type].fall ? BOSS[f.type].fall(f, dx, dz) : f.type === 'ringer' ? fallRinger(f, dx, dz) : fallDigger(f, dx, dz)); if (f.type === 'ringer') { G.emit('bossDark', false); darken(f, false); } return f.type === 'ringer' ? 4 : 2.6;
}

export function shine(f, c) { const x = f.x + rand(-1, 1) * f.r, z = f.z + rand(-1, 1) * f.r, y = rand(.6, f.h); G.fx.burst('explosion', x, y, z, { color: c, scale: rand(.5, .9) }); G.fx.light(x, y, z, { color: c, intensity: 22, dist: 9, life: .25 }); }
export function* fallDigger(f, dx, dz) { f.rig.play('stagger', { dur: 1.3, loop: true }); G.fx.burst('blood', f.x, f.h * .5, f.z, { scale: 2, dirX: dx, dirZ: dz }); for (let i = 0; i < 3; i++) { yield .17; shine(f, '#c8642a'); snd('dig', f, .8, .7 + i * .1); } f.rig.die(dx, dz, 3); yield .3; G.fx.burst('souls', f.x, 1, f.z, { scale: 1.6 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.6 }); G.shake(.7); snd('slam', f, 1, .6); }
function* fallRinger(f, dx, dz) {
  f.rig.play('stagger', { dur: 1.4, loop: true }); for (let i = 0; i < 7; i++) { yield .3 - i * .015; shine(f, i % 2 ? EMBER : BLOOD); const a = i * 2.4; G.fx.beam(f.x + Math.sin(a) * (.4 + i * .28), f.z + Math.cos(a) * (.4 + i * .28), { color: i % 2 ? '#ff7a3a' : '#e02a14', height: 7 + i, width: .3 + i * .05, life: 2.6 - i * .28 }); f.rig.flash('#ffb090', .7); f.rig.beat?.(1.1 - i * .06); snd('heart', f, .7, .55 + i * .09); G.shake(.25 + i * .06); }
  yield .2; f.rig.die(dx, dz, 4); f.rig.glow?.('#ff3a10', .22); G.fx.burst('supernova', f.x, 2, f.z, { color: EMBER, scale: 1.05 }); G.fx.beam(f.x, f.z, { color: '#ff8a5a', height: 16, width: 2.2, life: 2 }); G.fx.shock(f.x, 2, f.z, { radius: 14, strength: 1.3, life: 1.2 }); for (let i = 0; i < 3; i++) G.fx.decal('ring', f.x, f.z, { size: 7 + i * 4, color: i ? BLOOD : EMBER, life: .9 + i * .35, delay: i * .12 }); G.fx.light(f.x, 3, f.z, { color: '#ff7a4a', intensity: 52, dist: 22, life: 1.4 }); G.fx.burst('souls', f.x, 1.2, f.z, { scale: 2.4 }); snd('heart', f, 1, .7); snd('clang', f, .9, .5); G.shake(1.4); levelHeart();
}

