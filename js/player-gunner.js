// 마탄사수: 달아오르는 연발 석궁, 관통탄, 폭렬 덫, 산탄 도약, 일곱 번째 마탄, 구르기
import { G, V, clamp, lerp, rand, wrap, yawTo } from './core.js';
import { addStatus, foesIn, foesInCone, foesInLine } from './combat.js';
import { FOES } from './data.js';
import { bestSpot, during, flashLight, halo, landing, later, live, pickFoe, puff, seen, shoot, shut, smash, smashCone, snd, strike } from './player-common.js';

const AMBER = '#ffb43a', GOLD = '#ffd98a', EMBER = '#ff8a1e', PALE = '#ffeec2', BRASS = '#d09a48', SOOT = '#4a4038', DUSTY = '#6a5c4c', ICE = '#8fe2ff';
const FAR = 6, TRIG = 1.15, TRAPS = 5, TRAP_LIFE = 25, HALF = .5;   // 저격 거리, 덫이 밟히는 반지름, 깔아 둘 수 있는 덫, 덫 수명, 산탄 반각
const O = { x: 0, z: 0 }, MZ = V(), HD = V(), LA = { x: 0, y: 0, z: 0 }, LB = { x: 0, y: 0, z: 0 }, LO = { color: '', width: .1, life: .1, jag: 0, branches: 0, intensity: 3, delay: 0 };
/** 곧은 빛줄기. cutLine과 같지만 세기와 늦춤을 고를 수 있다 */
function ray(x0, y0, z0, x1, y1, z1, color, width, life, intensity = 3, delay = 0) { LA.x = x0; LA.y = y0; LA.z = z0; LB.x = x1; LB.y = y1; LB.z = z1; LO.color = color; LO.width = width; LO.life = life; LO.intensity = intensity; LO.delay = delay; G.fx.lightning(LA, LB, LO); }
/** 날아가는 방향에 수직인 충격 고리 */
const hoop = (x, y, z, yaw, r, color, dur, intensity = 3.2, width = .62) => G.fx.slash({ x, y, z, yaw: yaw + Math.PI / 2, tilt: Math.PI / 2, radius: r, arc: 6.2, color, color2: PALE, dur, width, intensity, sparks: 0 });
/** 총구(그림이 이상하거나 벽 너머로 나갔으면 몸 앞) */
function muzzle(h) { const o = MZ; h.rig.tip(o); if (!Number.isFinite(o.x + o.y + o.z) || Math.hypot(o.x - h.x, o.z - h.z) > 2.6) { o.x = h.x + Math.sin(h.yaw) * .8; o.y = 1.3; o.z = h.z + Math.cos(h.yaw) * .8; } if (G.level?.blocked(o.x, o.z, .05)) { o.x = h.x; o.z = h.z; } o.y = clamp(o.y, .75, 2.6); return o; }
/** 벽 너머 적은 뺀다 */
const sight = (x, z, list) => G.level ? list.filter(f => Math.hypot(f.x - x, f.z - z) < f.r + .5 || G.level.los(x, z, f.x, f.z)) : list;
/** 빈 약실이 오른쪽으로 튄다 */
const CS = { sprite: 'shard', color: BRASS, intensity: 1.7, add: .35, grav: -15, drag: .4, floor: .04, size1: .06, stretch: 0, delay: 0 };
function casing(x, y, z, yaw, k = 1) { const r = rand(1.6, 3) * k, b = rand(-.8, .5); CS.x = x; CS.y = y; CS.z = z; CS.vx = -Math.cos(yaw) * r + Math.sin(yaw) * b; CS.vz = Math.sin(yaw) * r + Math.cos(yaw) * b; CS.vy = rand(2.2, 3.8); CS.life = rand(.6, .95); CS.size = .12 * k; CS.rot = rand(6.28); CS.spin = rand(-22, 22); G.fx.spawn(CS); }

// ── 연발 사격 ── 쏠수록 달아오른다(h.heat 0→1). 구르거나 기술을 쓰는 동안에는 식지 않는다
const hot = h => !h ? 0 : h.reload > 0 ? 1 : h.heat || 0;
const NEXT = .9, gap = () => lerp(.42, .2, hot(G.hero));
function fire(h, a) {
  const S = h.C.skills[0], k = hot(h), fan = h.fanT > 0, m = muzzle(h), f = a.target && live(a.target) ? a.target : null, d = f ? Math.hypot(f.x - h.x, f.z - h.z) : 9, close = d < 1.7; h.fanT = 0;
  const yaw = f ? close ? yawTo(h.x, h.z, f.x, f.z) : yawTo(m.x, m.z, f.x, f.z) : h.yaw, x = close ? h.x : m.x, z = close ? h.z : m.z, s = Math.sin(yaw), c = Math.cos(yaw), y = clamp(m.y, .95, 1.5), mx = m.x, my = m.y, mz = m.z;
  for (let j = fan ? -1 : 0; j <= (fan ? 1 : 0); j++) arrow(h, S, x, y, z, yaw + j * .2, j ? null : f, k, fan);
  // 총구 불꽃: 짧은 십자 섬광 + 앞으로 뿜는 불혀 + 화약 연기 + 탄피
  puff('flare', mx, my, mz, 0, 0, 0, .09, fan ? 1.9 : 1 + k * .45, .15, AMBER, 5, 0, 0); puff('glow', mx, my, mz, 0, 0, 0, .1, .9 + k * .4, .3, EMBER, 1.8, 0, 0);
  for (let i = 0, n = fan ? 7 : 3; i < n; i++) { const q = yaw + rand(-1, 1) * (fan ? .42 : .2), v = rand(5, 11); puff(i % 2 ? 'streak' : 'flame', mx, my, mz, Math.sin(q) * v, rand(-.4, .9), Math.cos(q) * v, rand(.09, .17), i % 2 ? .08 : .42, .04, i % 2 ? GOLD : EMBER, i % 2 ? 5 : 2.4, 0, 3, 1, i % 2 ? 2 : 0); }
  puff('smoke', mx + s * .2, my, mz + c * .2, s * 1.1 + rand(-.3, .3), rand(.4, .8), c * 1.1 + rand(-.3, .3), rand(.4, .65), .22, .75, SOOT, 1, 0, 2.2, 0); casing(mx - s * .55, my + .05, mz - c * .55, yaw); if (fan) { casing(mx - s * .5, my, mz - c * .5, yaw, 1.2); casing(mx - s * .6, my, mz - c * .6, yaw, 1.1); }
  snd('bow', mx, mz, .5, 1.2 + k * .38); snd('knife', mx, mz, .22, 1.35 + k * .5); G.shake(fan ? .16 : .035 + k * .03);
  if (fan) { snd('boltFire', mx, mz, .5, 1.35); flashLight(mx, 1.3, mz, AMBER, 18, 6, .16); G.fx.slash({ x: h.x, y: my, z: h.z, yaw, radius: 1.7, arc: 1.1, color: EMBER, color2: GOLD, dur: .15, width: .5, intensity: 2.6, sparks: 2 }); }
  h.push(-s * (fan ? 3.4 : .5), -c * (fan ? 3.4 : .5)); h.heatT = .7;
  if (h.heat < 1) { h.heat = Math.min(1, (h.heat || 0) + .11); if (h.heat >= 1 && !(h.reload > 0)) { snd('chain', mx, mz, .3, 2); puff('ring', mx, my, mz, 0, 0, 0, .22, .3, 1.5, AMBER, 2.6, 0, 0); } }
}
function arrow(h, S, x, y, z, yaw, target, k, fan) {
  const tail = 1.5 + k * 1.1;
  shoot(h, { x, y, z, yaw, speed: 36, range: S.range, r: .32, prop: 'arrow', propOpt: { color: AMBER, trail: false }, homing: fan && !target ? 0 : target ? 2.6 : 1.3, target, seekR: 3.5,
    onHit(f, p) {
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), far = Math.hypot(f.x - h.x, f.z - h.z) > FAR, fx = p.x, fz = p.z, big = f.r > .7;
      strike(h, [f], { mul: S.mul * (far ? 1.25 : 1), element: 'phys', knock: far ? 1.7 : 1.1, dirX: s, dirZ: c, stop: far ? .016 : .008, shake: .05, sound: 'arrowHit', vol: .5, fx: 'spark', fxScale: far ? 1.15 : .75, color: far ? GOLD : AMBER, y });
      for (let i = 0; i < 3; i++) puff('streak', fx, y, fz, -s * rand(2, 6) + rand(-3, 3), rand(.5, 3.5), -c * rand(2, 6) + rand(-3, 3), .2, .08, 0, AMBER, 4, -9, 1, 1, 1.8);
      if (far) { // 저격 거리: 조준 고리가 조여들고 꿰뚫은 줄이 뒤로 빠진다
        puff('ring', f.x, y + .1, f.z, 0, 0, 0, .2, big ? 2.4 : 1.7, .35, GOLD, 3.4, 0, 0); puff('flare', fx, y, fz, 0, 0, 0, .15, 1.5, .1, GOLD, 5, 0, 0); ray(fx - s * .4, y, fz - c * .4, fx + s * 1.9, y, fz + c * 1.9, GOLD, .12, .16, 3.4); snd('orbHit', fx, fz, .3, 1.75);
      }
      return true;
    },
    onEnd(px, py, pz, wall) { if (wall) { G.fx.burst('spark', px, py, pz, { color: GOLD, scale: .6, dirX: -Math.sin(yaw), dirZ: -Math.cos(yaw) }); puff('smoke', px, py, pz, 0, .4, 0, .5, .25, .8, DUSTY, 1, 0, 1, 0); snd('arrowHit', px, pz, .25, 1.2); } else puff('glow', px, py, pz, 0, 0, 0, .14, .35, .05, AMBER, 2, 0, 0); },
    trail(px, py, pz, dt, p) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), l = Math.min(tail, p.t * 36 + .3); ray(px - s * l, py, pz - c * l, px + s * .3, py, pz + c * .3, EMBER, .15 + k * .06, .075, 2.6); ray(px - s * l * .5, py, pz - c * l * .5, px + s * .35, py, pz + c * .35, GOLD, .06, .06, 4.2); if (k > .55 || fan) puff('glow', px, py, pz, rand(-.3, .3), rand(-.2, .3), rand(-.3, .3), rand(.18, .32), .1, .01, EMBER, 4, 0, 1); } });
}
const cue = h => { const m = muzzle(h); puff('glow', m.x, m.y, m.z, 0, 0, 0, .07, .3, .1, AMBER, 2.4, 0, 0); };
const beat = clip => ({ clip, hit: .3, cancel: .34, next: NEXT, lunge: 0, step: 0, move: .68, arc: cue, fn: fire, get dur() { return gap() / NEXT; } });
const atk = [beat('atk1'), beat('atk2')];

// ── 관통탄 ── 멀수록 강하다: 4m까지 1배, 12m에서 1.5배
const farK = d => 1 + .5 * clamp((d - 4) / 8, 0, 1);
// '두 번째 총성': 벽에 맞은 탄이 한 번 튕긴다. 지형은 막혔는지만 알려 주므로 벽까지의 거리를 반씩 좁혀 재고, 거리가 가장 빨리 늘어나는 쪽을 벽이 보는 쪽으로 친다
const REB = { x0: 0, z0: 0, x1: 0, z1: 0, s: 0, c: 1, L: 0, wall: false }, ECHO = 1, MORE = 10, BANK = [0, .35, -.35, .7, -.7, 1, -1];   // 튕긴 탄의 세기, 튕긴 뒤 적어도 날아가는 거리, 저절로 겨눌 때 견줘 보는 각
const room = (x, z) => { let a = 0, b = .4; if (!shut(x, z, b)) return b; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (shut(x, z, m)) b = m; else a = m; } return a; };
/** 곧게 나아가다 막히기 전의 자리. o.x, o.z에 쓰고 막혔으면 true. pot: 지나는 자리의 항아리를 부순다 */
function trace(x, z, s, c, R, o, pot) { let wall = false; for (let d = 0; d < R; d += .3) { const nx = x + s * .3, nz = z + c * .3; if (pot) smash(nx, nz, .75); if (shut(nx, nz, .08)) { wall = true; break; } x = nx; z = nz; } o.x = x; o.z = z; return wall; }
/** (x, z)에서 (s, c)로 날아와 벽에 막힌 탄의 둘째 길을 REB에 쓴다. 안쪽 모서리에서는 온 길로 되돌아간다 */
function rebound(x, z, s, c, R) {
  let a = 0, b = .3; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (shut(x + s * m, z + c * m, .08)) b = m; else a = m; } x += s * a; z += c * a;
  const e = .04, nx = room(x + e, z) - room(x - e, z), nz = room(x, z + e) - room(x, z - e), l = Math.hypot(nx, nz), d = l > 1e-4 ? (s * nx + c * nz) / l : 0; let u = -s, w = -c;
  if (d < -.01) { u = s - 2 * d * nx / l; w = c - 2 * d * nz / l; if (shut(x + u * .3, z + w * .3, .08)) { u = -s; w = -c; } }
  REB.x0 = x; REB.z0 = z; REB.s = u; REB.c = w; REB.wall = trace(x, z, u, w, R, O); REB.x1 = O.x; REB.z1 = O.z; REB.L = Math.hypot(O.x - x, O.z - z); return REB;
}
/** 튕긴 길에 꿰이는 적. 닫힌 문이나 벽 바로 뒤에 선 적은 뺀다 */
const onLeg = q => foesInLine(q.x0, q.z0, q.x1, q.z1, .6).filter(f => { const t = clamp((f.x - q.x0) * q.s + (f.z - q.z0) * q.c, 0, q.L), px = q.x0 + q.s * t, pz = q.z0 + q.c * t; return !G.level || Math.hypot(f.x - px, f.z - pz) < f.r + .05 || G.level.los(px, pz, f.x, f.z); });
const worth = g => g.boss ? 4 : g.elite?.length ? 2 : 1;
/** 저절로 겨눌 때: 노린 적(f)은 그대로 꿰면서, 튕긴 탄이 적을 가장 많이 다시 맞히는 각. 가운데에서 비낀 만큼(라디안)을 돌려준다 */
function bank(h, f, R) {
  const y = yawTo(h.x, h.z, f.x, f.z), slack = Math.min(.3, Math.atan2(f.r + .25, Math.hypot(f.x - h.x, f.z - h.z) || 1)); let best = 0, bs = -1;
  for (const k of BANK) { const s = Math.sin(y + slack * k), c = Math.cos(y + slack * k); let v = -Math.abs(k) * .1; const wall = trace(h.x, h.z, s, c, R, O), d = Math.hypot(O.x - h.x, O.z - h.z); for (const g of foesInLine(h.x, h.z, O.x, O.z, .5)) v += worth(g); if (wall) for (const g of onLeg(rebound(O.x, O.z, s, c, Math.max(MORE, R - d)))) v += worth(g) * ECHO; if (v > bs) { bs = v; best = slack * k; } }
  return best;
}
/** 한 줄에 가장 많이 꿰이는 적. 스틱을 밀고 있으면 그쪽을 조금 더 친다 */
function lineFoe(h, R) {
  let best = null, bs = 0; const L = G.level, twice = h.leg('ricochet');
  for (const f of G.foes) {
    if (!live(f)) continue; const d = Math.hypot(f.x - h.x, f.z - h.z); if (d - f.r > R || (L && d > .6 && !L.los(h.x, h.z, f.x, f.z))) continue; const y = yawTo(h.x, h.z, f.x, f.z), s = Math.sin(y), c = Math.cos(y); let v = 0;
    for (const g of G.foes) { if (!live(g)) continue; const gx = g.x - h.x, gz = g.z - h.z, t = gx * s + gz * c; if (t > -.2 && t < R && Math.abs(gx * c - gz * s) < g.r + .5) v += worth(g) * (1 + t * .04); }
    if (twice && trace(h.x, h.z, s, c, R, O)) for (const g of onLeg(rebound(O.x, O.z, s, c, Math.max(MORE, R - Math.hypot(O.x - h.x, O.z - h.z))))) v += worth(g) * .6;   // 튕겨서 한 번 더 맞는 줄이면 조금 더 친다
    if (f.awake === false) v *= .6; if (f.invuln) v *= .3; if (d > 3 && !seen(f.x, f.z)) v *= .3; if (h.stickOn) v *= 1 + .25 * Math.cos(y - h.stickYaw); if (v > bs) { bs = v; best = f; }
  }
  return best;
}
// '물러서며 한 발': 산탄 도약 뒤 3초 동안 다음 관통탄은 기다림도 화약도 없다. 진짜 충전과 대기시간은 h.part에 따로 재고(ch, cd), 단추에는 한 발 더 쏠 수 있다고 보인다. 쏘거나 때가 지나면 진짜 값으로 되돌린다
const PART = 3;
function lend(h, t) { if (h.part) h.part.t = t; else h.part = { t, ch: h.charges[1], cd: h.cds[1], max: h.chargeMax[1] }; lent(h); const m = muzzle(h); snd('click', h.x, h.z, .6, 1.4); snd('orbHit', h.x, h.z, .5, 1.3); puff('ring', m.x, m.y, m.z, 0, 0, 0, .3, 1.7, .3, GOLD, 3.2, 0, 0); puff('flare', m.x, m.y, m.z, 0, 0, 0, .22, 1.5, .1, GOLD, 4.5, 0, 0); }
const lent = h => { const p = h.part; h.charges[1] = Math.min(p.max, p.ch + 1); h.cds[1] = p.max > 1 ? Math.min(p.cd, h.cdMax[1]) : 0; };
function giveBack(h) { const p = h.part; if (!p) return; h.part = null; h.charges[1] = clamp(p.ch, 0, h.chargeMax[1]); h.cds[1] = Math.min(p.cd, h.cdMax[1]); }
function lending(h, dt) {
  const p = h.part; if (!p) return; if ((p.t -= dt) <= 0) { giveBack(h); return; }
  if (h.chargeMax[1] !== p.max) { p.ch = clamp(p.ch + h.chargeMax[1] - p.max, 0, h.chargeMax[1]); p.max = h.chargeMax[1]; }   // 그사이 특성을 얻었다
  if (p.ch < p.max && (p.cd -= dt) <= 0) { p.ch++; p.cd = p.ch < p.max ? h.cdMax[1] : 0; } lent(h);
  const m = muzzle(h), k = clamp(p.t / PART, 0, 1); for (let i = 0; i < 2; i++) { const q = G.time * 11 + i * 3.142, r = .2 + k * .16; puff('glow', m.x + Math.sin(q) * r, m.y + Math.cos(q) * r, m.z + Math.cos(q) * r * .5, 0, 0, 0, .13, .2, .04, i ? GOLD : AMBER, 5, 0, 0); } puff('glow', m.x, m.y, m.z, 0, 0, 0, .06, .3 + k * .25, .2, GOLD, 1.8, 0, 0);
}
G.on('perfect', () => { const h = G.hero; if (h?.part?.cd > 0 && h.tal('insight')) h.part.cd = Math.max(.01, h.part.cd - 2); });   // '악마의 눈'이 줄이는 대기시간은 진짜 값에서 뺀다
function pierce(h, aim) {
  giveBack(h); const S = h.C.skills[1], lock = aim ? null : lineFoe(h, S.range), HIT = .27, two = h.leg('ricochet'); let off = lock && two ? bank(h, lock, S.range) : 0, look = .05; h.yaw = aim ? aim.yaw : lock ? yawTo(h.x, h.z, lock.x, lock.z) + off : h.stickOn ? h.stickYaw : h.yaw; let g = 0;
  snd('chain', h.x, h.z, .5, 1.5); snd('castDark', h.x, h.z, .25, 1.9);
  h.start({ id: 'pierce', clip: 'pierce', dur: .6, slot: 1, move: .1, turn: h.yaw, cancelDodge: HIT + .03, cancelSkill: HIT + .1, cancelAtk: HIT + .15, cancelMove: HIT + .17,
    up(a, dt) {
      if (a.t >= HIT) return; if (lock && live(lock)) { if (two && (look -= dt) <= 0) { look = .05; off = bank(h, lock, S.range); } a.turn = yawTo(h.x, h.z, lock.x, lock.z) + off; } const k = a.t / HIT, m = muzzle(h), y = lock && live(lock) ? a.turn : h.yaw, s = Math.sin(y), c = Math.cos(y), e = landing(h, h.x + s * S.range, h.z + c * S.range);
      ray(m.x, m.y, m.z, e.x, lerp(m.y, 1, .5), e.z, k > .8 ? AMBER : EMBER, .025 + k * .04, .045, .9 + k * 1.3);
      if (two && trace(h.x, h.z, s, c, S.range, O)) { const q = rebound(O.x, O.z, s, c, 3.5); ray(q.x0, 1.1, q.z0, q.x1, 1.1, q.z1, EMBER, .02 + k * .03, .045, .6 + k); }   // 어디로 튕길지 미리 보인다
      if ((g -= dt) > 0 || dt <= 0) return; g = .02;   // 가늘게 떨리다 굵어지는 조준선
      for (let i = 0; i < 2; i++) { const q = rand(6.283), r = 1.1 - k * .5; puff('streak', m.x + Math.sin(q) * r, m.y + rand(-.5, .5), m.z + Math.cos(q) * r, -Math.sin(q) * r * 9, 0, -Math.cos(q) * r * 9, .1, .07, .02, i ? GOLD : EMBER, 4, 0, 0, 1, 1.6); } puff('glow', m.x, m.y, m.z, 0, 0, 0, .06, .25 + k * .4, .2, EMBER, 1.5 + k * 1.5, 0, 0);
    },
    ev: [[HIT, (_, a) => { const y = lock && live(lock) ? yawTo(h.x, h.z, lock.x, lock.z) + (two ? bank(h, lock, S.range) : 0) : h.yaw; h.yaw = y; a.turn = false; rail(h, S, y); }]] });
}
function rail(h, S, yaw) {
  const fx = G.fx, s = Math.sin(yaw), c = Math.cos(yaw), m = muzzle(h), x0 = m.x, y0 = clamp(m.y, .9, 1.6), z0 = m.z, sx = h.x, sz = h.z, wall = trace(sx, sz, s, c, S.range, O, true); let x = O.x, z = O.z, leg = null;   // 항아리는 부수며 지나가고 벽에서 멈춘다
  if (wall && h.leg('ricochet')) { leg = { ...rebound(x, z, s, c, Math.max(MORE, S.range - Math.hypot(x - sx, z - sz))) }; x = leg.x0; z = leg.z0; }
  const L = Math.max(.4, Math.hypot(x - x0, z - z0)), y1 = y0 * .85; snd('boom', x0, z0, .85, 1.35); snd('thunder', x0, z0, .45, 1.5); snd('bow', x0, z0, .9, .6); G.shake(.62); G.input?.vibrate?.(32);
  // 1) 탄도: 넓은 불빛, 금빛 심지, 늦게까지 남는 가는 선
  ray(x0, y0, z0, x, y1, z, EMBER, .34, .38, .7); ray(x0, y0, z0, x, y1, z, AMBER, .1, .34, 1); ray(x0, y0, z0, x, y1, z, GOLD, .045, .6, 1.8);
  // 2) 탄도를 감는 나선 불씨. 총구에서 멀수록 늦게 켜진다
  for (let i = 0, n = Math.round(L * 5); i < n; i++) { const d = (i + .5) / n * L, q = i * .62, px = Math.cos(q), py = Math.sin(q), r = .2 + d * .012; puff('glow', x0 + s * d + c * px * r, lerp(y0, y1, d / L) + py * r, z0 + c * d - s * px * r, c * px * .9, py * .9 + .15, -s * px * .9, rand(.45, .8), .13, .02, i % 3 ? AMBER : EMBER, 2.4, 0, 1.4, 1, 0, d * .006); }
  // 3) 음속 고리와 갈라지는 흙먼지
  for (const [d, r] of [[.9, 1.2], [2.8, 1], [5.2, .85], [8.2, .7], [11.4, .55]]) if (d < L) later(h, d * .008, () => hoop(x0 + s * d, lerp(y0, y1, d / L), z0 + c * d, yaw, r, AMBER, .2 + r * .08));
  for (let d = .8; d < L; d += .85) for (let q = -1; q < 2; q += 2) puff('smoke', x0 + s * d + c * q * .2, .15, z0 + c * d - s * q * .2, c * q * rand(1.4, 2.8) + s * 1.5, rand(.2, .7), -s * q * rand(1.4, 2.8) + c * 1.5, rand(.5, .85), .3, 1.1, DUSTY, .9, 0, 2.6, 0, 0, d * .008);
  for (let i = 0; i < 12; i++) { const d = rand(L * .7), q = rand(-1, 1); puff('streak', x0 + s * d, y0 + rand(-.2, .2), z0 + c * d, s * rand(9, 20) + c * q * 2.5, rand(-.6, 2), c * rand(9, 20) - s * q * 2.5, rand(.2, .36), .1, 0, i % 2 ? GOLD : EMBER, 5, -4, 1.4, 1, 2.8); }
  // 4) 총구 폭풍
  puff('flare', x0, y0, z0, 0, 0, 0, .15, 2, .2, EMBER, 3, 0, 0); for (let i = 0; i < 14; i++) { const q = yaw + rand(-.3, .3), v = rand(6, 17); puff('flame', x0, y0, z0, Math.sin(q) * v, rand(-.4, 1), Math.cos(q) * v, rand(.16, .34), .35, rand(.55, .9), i % 3 ? EMBER : AMBER, 1.05, 0, 4.2); } fx.shock(x0, y0, z0, { radius: 2.8, strength: .32, life: .26 }); flashLight(x0 + s, 1.6, z0 + c, AMBER, 24, 9, .26); fx.decal('ring', sx, sz, { size: 1.3, color: EMBER, intensity: .9, life: .24 }); halo('smoke', 9, sx, .15, sz, .3, 4, .7, .4, 1.3, DUSTY, .9, .3, 2.6); casing(x0 - s * .8, y0, z0 - c * .8, yaw, 1.7);
  if (wall) { fx.burst('hit', x, y1, z, { color: AMBER, scale: 1.3, dirX: -s, dirZ: -c }); halo('shard', 7, x - s * .1, y1, z - c * .1, .1, 3.5, .7, .16, .06, DUSTY, 1, 3, 1, 0, -14); snd('slam', x, z, .4, 1.4); flashLight(x, 1.2, z, EMBER, 18, 5, .22); }
  // 5) 맞은 적: 한꺼번에, 먼 적일수록 크게
  const list = foesInLine(sx, sz, x, z, .6).sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz)); let i = 0;
  for (const f of list) {
    const d = Math.hypot(f.x - sx, f.z - sz), k = farK(d), fy = Math.min(f.h ?? 1.8, 2.6) * .55, px = f.x, pz = f.z;
    strike(h, [f], { mul: S.mul * k, element: 'phys', skill: true, knock: 6.5, dirX: s, dirZ: c, fx: 'spark', fxScale: 1 + (k - 1), color: EMBER, stop: i ? 0 : .06, shake: i ? 0 : .3, sound: i ? null : 'hitHeavy', vol: .8, each: h.tal('pierceMark') ? g => addStatus(g, 'hunted', 4) : undefined });
    if (d > FAR) { puff('ring', px, fy, pz, 0, 0, 0, .24, 1.7, .4, GOLD, 2.6, 0, 0); puff('flare', px, fy, pz, 0, 0, 0, .2, 1.3 * k, .1, GOLD, 3, 0, 0); if (i < 3) snd('orbHit', px, pz, .35, 1.5); }
    if (i++ < 5) for (let j = 0; j < 5; j++) puff('streak', px, fy, pz, s * rand(6, 14) + rand(-2.5, 2.5), rand(-1, 3.5), c * rand(6, 14) + rand(-2.5, 2.5), .28, .1, 0, j % 2 ? AMBER : EMBER, 3.4, -7, 1, 1, 2.4);
  }
  for (const t of [...(h.traps || [])]) { const tx = t.x - sx, tz = t.z - sz, u = tx * s + tz * c; if (u > 0 && u < L + 1.5 && Math.abs(tx * c - tz * s) < 1.2) t.poke(.05); }   // 관통탄이 스친 덫은 곧바로 터진다(근처에 적이 있을 때)
  if (leg) later(h, .07, () => second(h, S, leg, y1, L)); if (h.tal('pierceFire')) burnLine(h, S, x0, z0, x, z, L, leg); h.push(-s * 18, -c * 18);
}
/** 튕겨 나간 둘째 길. 날아온 거리까지 쳐서 먼 만큼 강하고, 전설이 낸 피해라 다른 전설을 부르지 않는다 */
function second(h, S, q, y, went) {
  const fx = G.fx, { x0, z0, x1, z1, s, c, L } = q, yaw = Math.atan2(s, c); for (let d = .3; d < L; d += .6) smash(x0 + s * d, z0 + c * d, .75);
  snd('clang', x0, z0, .55, 1.7); snd('boom', x0, z0, .6, 1.75); snd('bow', x0, z0, .7, .8); G.shake(.34); G.input?.vibrate?.(18);
  ray(x0, y, z0, x1, y, z1, EMBER, .3, .34, .75); ray(x0, y, z0, x1, y, z1, GOLD, .1, .3, 1.5); ray(x0, y, z0, x1, y, z1, PALE, .045, .55, 2.4);
  puff('flare', x0, y, z0, 0, 0, 0, .2, 2.6, .2, GOLD, 5, 0, 0); puff('ring', x0, y, z0, 0, 0, 0, .28, .3, 2.6, AMBER, 3, 0, 0); fx.shock(x0, y, z0, { radius: 2.2, strength: .35, life: .26 }); flashLight(x0 + s, 1.4, z0 + c, AMBER, 26, 8, .26); for (const [d, r] of [[.7, .95], [2.8, .75], [5.4, .55]]) if (d < L) later(h, d * .008, () => hoop(x0 + s * d, y, z0 + c * d, yaw, r, GOLD, .18 + r * .08));
  for (let i = 0; i < 9; i++) { const v = rand(7, 16), b = rand(-4, 4); puff('streak', x0, y, z0, s * v + c * b, rand(-1, 4), c * v - s * b, rand(.2, .38), .1, 0, i % 2 ? GOLD : EMBER, 5, -7, 1.2, 1, 2.6); } for (let i = 0, n = Math.round(L * 2.4); i < n; i++) { const d = (i + .5) / n * L; puff('glow', x0 + s * d, y + rand(-.15, .15), z0 + c * d, rand(-.5, .5), rand(.1, .7), rand(-.5, .5), rand(.4, .7), .12, .02, i % 3 ? AMBER : EMBER, 2.6, 0, 1.4, 1, 0, d * .006); }
  if (q.wall) fx.burst('spark', x1, y, z1, { color: AMBER, scale: 1, dirX: -s, dirZ: -c });
  let i = 0; for (const f of onLeg(q).sort((a, b) => Math.hypot(a.x - x0, a.z - z0) - Math.hypot(b.x - x0, b.z - z0))) strike(h, [f], { sneak: true, noProc: true, mul: S.mul * ECHO * farK(went + Math.hypot(f.x - x0, f.z - z0)), element: 'phys', skill: true, knock: 5, dirX: s, dirZ: c, fx: 'spark', fxScale: 1.2, color: GOLD, stop: i ? 0 : .04, shake: i ? 0 : .2, sound: i++ ? null : 'hitHeavy', vol: .7, each: h.tal('pierceMark') ? g => addStatus(g, 'hunted', 4) : undefined });
  for (const t of [...(h.traps || [])]) { const tx = t.x - x0, tz = t.z - z0, u = tx * s + tz * c; if (u > 0 && u < L + 1 && Math.abs(tx * c - tz * s) < 1.2) t.poke(.05); }
}
function burnLine(h, S, x0, z0, x1, z1, L, leg = null) {
  const fx = G.fx, T = 3, n = Math.max(1, Math.round(L / 1.55)), D = [], lp = G.audio?.loop?.('fire'); lp?.vol(.3); for (let i = 0; i < n; i++) { const k = (i + .5) / n; D.push(fx.decal('fire', lerp(x0, x1, k), lerp(z0, z1, k), { size: 1.05, color: AMBER, intensity: 1.2, life: T, delay: k * .12 })); } let tick = .3;
  if (leg) for (let i = 0, m = Math.round(leg.L / 1.7); i < m; i++) { const d = (i + .5) / m * leg.L; D.push(fx.decal('fire', leg.x0 + leg.s * d, leg.z0 + leg.c * d, { size: 1.05, color: AMBER, intensity: 1.2, life: T - .15, delay: .12 + d * .01 })); }
  const inFire = () => { const a = foesInLine(x0, z0, x1, z1, .75); if (leg) for (const f of foesInLine(leg.x0, leg.z0, leg.x1, leg.z1, .75)) if (!a.includes(f)) a.push(f); return a; };   // 꺾인 자리에 서 있어도 한 번만 탄다
  h.add({ t: 0, up(dt) {
    this.t += dt; if ((tick -= dt) <= 0) { tick += .5; strike(h, inFire(), { sneak: true, mul: .28, element: 'fire', skill: true, noProc: true, sound: null, each: f => addStatus(f, 'burn', 2, { dps: h.stats.atk * .35 }) }); }
    if (Math.random() < dt * L * 2.6) { const k = Math.random(); puff('flame', lerp(x0, x1, k) + rand(-.4, .4), .1, lerp(z0, z1, k) + rand(-.4, .4), 0, rand(1, 2.2), 0, rand(.3, .6), rand(.35, .7), .06, Math.random() < .5 ? EMBER : AMBER, 2, 0, .5); }
    if (leg && Math.random() < dt * leg.L * 2.6) { const d = rand(leg.L); puff('flame', leg.x0 + leg.s * d + rand(-.4, .4), .1, leg.z0 + leg.c * d + rand(-.4, .4), 0, rand(1, 2.2), 0, rand(.3, .6), rand(.35, .7), .06, Math.random() < .5 ? EMBER : AMBER, 2, 0, .5); } return this.t >= T;
  }, end() { for (const d of D) d?.kill(); lp?.stop(); } });
}

// ── 폭렬 덫 ──
function trap(h, aim) {
  const S = h.C.skills[2]; let x, z;
  if (aim) { const d = S.range * clamp(aim.k ?? 1, 0, 1); x = h.x + Math.sin(aim.yaw) * d; z = h.z + Math.cos(aim.yaw) * d; }
  else if (bestSpot(h, S.range, S.radius, O)) { // 무장까지 0.8초쯤 걸리니, 걸어오는 적은 그만큼 앞질러 길목에 놓는다. 제자리에서 쏘는 적과 자는 적은 발밑에
    let f = null, bs = 9; for (const g of G.foes) { const e = Math.hypot(g.x - O.x, g.z - O.z); if (live(g) && e < bs) { bs = e; f = g; } } const d = Math.hypot(O.x - h.x, O.z - h.z) || 1, still = !f || f.awake === false || f.disabled || f.type === 'archer' || f.type === 'cultist', k = still ? 1 : clamp(d - Math.min(2.4, (FOES[f.type]?.speed ?? 2) * .8), Math.min(d, 1.5), d) / d; x = h.x + (O.x - h.x) * k; z = h.z + (O.z - h.z) * k; }
  else { x = h.x + Math.sin(h.yaw) * 2.8; z = h.z + Math.cos(h.yaw) * 2.8; }
  const p = landing(h, x, z); x = p.x; z = p.z; const d = Math.hypot(x - h.x, z - h.z); if (d > .5) h.yaw = yawTo(h.x, h.z, x, z);
  h.start({ id: 'trap', clip: 'plant', dur: .42, slot: 2, cancelSkill: .23, cancelDodge: .195, cancelAtk: .26, cancelMove: .25, move: .55, turn: false, ev: [[.189, () => {
    h.rig.hand(HD, 'R'); if (!Number.isFinite(HD.x + HD.y + HD.z) || Math.hypot(HD.x - h.x, HD.z - h.z) > 2.5) { HD.x = h.x; HD.y = 1; HD.z = h.z; } const x0 = HD.x, y0 = HD.y, z0 = HD.z, T = .17 + d * .028, b = G.fx.prop('bomb', { color: AMBER, scale: .95, trail: false }); snd('swing', h.x, h.z, .45, 1.3); snd('chain', h.x, h.z, .3, 1.7);
    during(h, T, k => { const px = lerp(x0, x, k), pz = lerp(z0, z, k), py = lerp(y0, .1, k) + Math.sin(k * Math.PI) * (.5 + d * .15); b?.set(px, py, pz, k * 7, k * 12.5); puff('streak', px, py, pz, 0, .3, 0, .22, .13, .02, AMBER, 4, 0, 0, 1, 1); puff('glow', px, py, pz, 0, .2, 0, .16, .32, .05, EMBER, 1.8, 0, 0); }, () => setTrap(h, S, x, z), () => b?.kill());
  }]] });
}
// '잠들지 않는 덫': 준비된 덫이 가까이 보이는 적을 스스로 쏜다. 가장 나중에 놓은 셋까지. 자는 적은 건드리지 않는다(안 보이는 무리를 깨우지 않고, 덫을 다 깔 때까지 기다려 준다)
const WATCH = { r: 6.5, every: .7, mul: .8, n: 3 };
function spot(h, x, z) { let b = null, bs = WATCH.r; if (Math.hypot(h.x - x, h.z - z) > 18) return null; for (const f of G.foes) { if (!live(f) || f.awake === false || f.invuln) continue; const d = Math.hypot(f.x - x, f.z - z) - f.r; if (d < bs && (!G.level || G.level.los(x, z, f.x, f.z))) { bs = d; b = f; } } return b; }
function dart(h, x, z, f, col) {
  const yaw = yawTo(x, z, f.x, f.z), s = Math.sin(yaw), c = Math.cos(yaw), y = .62, sx = x + s * .4, sz = z + c * .4; puff('flare', sx, y, sz, 0, 0, 0, .1, 1.1, .1, col, 4.5, 0, 0); for (let i = 0; i < 2; i++) puff('streak', sx, y, sz, s * rand(5, 9) + rand(-1.5, 1.5), rand(-.2, 1), c * rand(5, 9) + rand(-1.5, 1.5), .13, .08, 0, GOLD, 4.5, 0, 2, 1, 1.8); snd('bow', x, z, .3, 1.75);
  shoot(h, { x: shut(sx, sz, .1) ? x : sx, y, z: shut(sx, sz, .1) ? z : sz, yaw, speed: 25, range: WATCH.r + 2, r: .28, prop: 'arrow', propOpt: { color: col, trail: false, scale: .7 }, homing: 3, seekR: 2, target: f,
    onHit(g, p) { if (g.awake === false) return false; strike(h, [g], { sneak: true, noProc: true, mul: WATCH.mul, element: 'phys', skill: true, knock: .5, dirX: Math.sin(p.yaw), dirZ: Math.cos(p.yaw), fx: 'spark', fxScale: .6, color: col, sound: 'arrowHit', vol: .3 }); return true; },
    onEnd(px, py, pz) { puff('glow', px, py, pz, 0, 0, 0, .14, .35, .05, col, 2.4, 0, 0); }, trail(px, py, pz, dt, p) { const u = Math.sin(p.yaw), w = Math.cos(p.yaw), l = Math.min(1.1, p.t * 25); ray(px - u * l, py, pz - w * l, px + u * .25, py, pz + w * .25, col, .1, .07, 3); } });
}
/** 바닥의 덫. st 0 펼쳐지는 중 → 1 준비됨 → 2 물었다(곧 폭발). h.traps에 산 것만 있다 */
export function setTrap(h, S, x, z) {
  const fx = G.fx, all = h.traps ??= []; while (all.length >= TRAPS) all[0].fizzle();
  const frost = h.tal('trapFrost'), pull = h.tal('trapPull'), col = frost ? ICE : AMBER, a0 = rand(6.28), body = fx.prop('bomb', { color: col, scale: .95, trail: false, intensity: .45 }), jaw = [0, 1, 2, 3].map(() => fx.prop('knife', { color: col, scale: 1.1 })), eye = h.leg('sentry') ? fx.prop('arrow', { color: col, trail: false, scale: .85, intensity: 1.4 }) : null;
  const base = fx.decal('rune', x, z, { size: .9, color: col, intensity: .3, fadeIn: .3 }), rim = fx.decal('range', x, z, { size: TRIG + .35, color: col, intensity: .32 }); let hooks = null; smash(x, z, .8);
  snd('chain', x, z, .5, 1.25); snd('step', x, z, .6, .8); halo('smoke', 6, x, .1, z, .2, 2.4, .5, .25, .8, DUSTY, .9, .2, 2.4); halo('streak', 6, x, .12, z, .3, 4, .18, .07, 0, col, 4, 1, 1, 1.4);
  const gone = () => { const i = all.indexOf(e); if (i >= 0) all.splice(i, 1); };
  const e = h.add({
    x, z, t: 0, st: 0, q: 0, fuse: .1, blink: 0, open: 1.5, dead: false, prey: null, look: 0, gun: .3, face: a0,
    /** 물기 전까지 망을 본다: 화살이 적을 따라 돌다가 쏘고, 볼 것이 없으면 천천히 둘러본다 */
    guard(dt) {
      if ((this.look -= dt) <= 0) { this.look = .2; const was = this.prey; this.prey = all.indexOf(this) >= all.length - WATCH.n ? spot(h, x, z) : null; if (!was) this.gun = Math.max(this.gun, .15); } const f = this.prey && live(this.prey) ? this.prey : null; if (this.gun > 0) this.gun -= dt;
      this.face += f ? wrap(yawTo(x, z, f.x, f.z) - this.face) * (1 - Math.exp(-18 * dt)) : dt * 1.1; const back = this.gun > WATCH.every - .12 ? (this.gun - WATCH.every + .12) * 1.6 : 0;
      eye.set(x - Math.sin(this.face) * back, .62, z - Math.cos(this.face) * back, this.face); if (Math.random() < dt * 5) puff('glow', x, .62, z, 0, .3, 0, .4, .2, .04, col, 3, 0, 0); if (f && this.gun <= 0) { this.gun = WATCH.every; dart(h, x, z, f, col); }
    },
    /** 적이 폭발 범위에 있으면 강제로 터뜨린다(관통탄·산탄·옆 덫) */
    poke(delay) { if (this.st > 1 || this.dead || !foesIn(x, z, S.radius).some(f => !f.invuln)) return false; this.bite(delay); return true; },
    bite(fuse) {
      this.st = 2; this.q = 0; this.fuse = fuse; gone(); eye?.kill(); snd('chain', x, z, .8, 1.1); snd('knife', x, z, .6, .8); puff('flare', x, .5, z, 0, 0, 0, .14, 1.6, .1, col, 5, 0, 0);
      if (!pull) return; this.fuse = Math.max(fuse, .36); hooks = []; // 갈고리 사슬이 튀어나가 적을 물고 당긴다
      for (const f of sight(x, z, foesIn(x, z, S.radius + 2.6)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 7)) hooks.push({ f, p: fx.prop('chain', { color: col }), on: false });
    },
    fizzle() { if (this.dead) return; this.dead = true; gone(); fx.burst('dust', x, .1, z, { scale: .5 }); puff('smoke', x, .3, z, 0, .7, 0, .8, .4, 1, SOOT, 1, 0, 1, 0); },
    up(dt) {
      if (this.dead) return true; this.t += dt; const want = this.st === 2 ? 1.95 : this.t < .12 ? 1.5 : .42; this.open += (want - this.open) * (1 - Math.exp(-(this.st === 2 ? 60 : 16) * dt));
      body?.set(x, .02 + (this.st === 2 ? this.q * .5 : 0), z, a0); for (let i = 0; i < 4; i++) { const a = a0 + i * 1.5708; jaw[i]?.set(x + Math.sin(a) * .27, .09, z + Math.cos(a) * .27, a, -this.open); }
      if (this.st === 0) { if (this.t >= .4) { this.st = 1; snd('click', x, z, .5, 1.5); puff('flare', x, .45, z, 0, 0, 0, .2, 1, .05, col, 4, 0, 0); puff('ring', x, .3, z, 0, 0, 0, .26, .4, 2, col, 1.6, 0, 0); } return false; }
      if (this.st === 1) {
        if ((this.blink -= dt) <= 0) { this.blink = .95; puff('glow', x, .42, z, 0, 0, 0, .42, .34, .08, col, 3, 0, 0); if (Math.random() < .5) puff('streak', x, .42, z, rand(-.7, .7), rand(1, 2), rand(-.7, .7), .35, .05, 0, GOLD, 4, -6, 0, 1, 1.2); }
        for (const f of G.foes) if (live(f) && !f.invuln && Math.hypot(f.x - x, f.z - z) < TRIG + f.r) { this.bite(.1); break; }
        if (eye && this.st === 1) { if (h.leg('sentry')) this.guard(dt); else eye.set(x, -9, z, 0); }
        if (this.st === 1 && this.t > TRAP_LIFE) this.fizzle(); return this.dead;
      }
      this.q += dt; const k = clamp(this.q / this.fuse, 0, 1); puff('glow', x, .4, z, 0, 0, 0, .06, .3 + k * 1.1, .2, col, 2 + k * 2, 0, 0);
      if (hooks) for (const q of hooks) { const f = q.f, r = clamp(this.q / .11, 0, 1), fy = Math.min(f.h ?? 1.8, 2.4) * .5; if (f.dead) { q.p?.kill(); q.p = null; continue; }
        q.p?.span?.(x, .35, z, lerp(x, f.x, r), lerp(.35, fy, r), lerp(z, f.z, r)); if (r >= 1 && !q.on) { q.on = true; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz) || 1, v = Math.max(0, d - .9) * (f.boss ? 1.2 : 8.2) / Math.sqrt(Math.max(1, f.mass || 1)); if (!f.invuln) { f.vx += dx / d * v; f.vz += dz / d * v; } snd('chain', f.x, f.z, .4, 1.3); fx.burst('spark', f.x, fy, f.z, { color: col, scale: .6 }); } }
      if (this.q < this.fuse) return false; blow(h, S, x, z, frost, pull, all); return true;
    },
    end() { gone(); eye?.kill(); body?.kill(); for (const j of jaw) j?.kill(); base?.kill(); rim?.kill(); if (hooks) for (const q of hooks) q.p?.kill(); hooks = null; },
  });
  all.push(e); return e;
}
function blow(h, S, x, z, frost, pull, all) {
  const fx = G.fx, R = S.radius; smash(x, z, R); snd('boom', x, z, .95, 1.05); snd('slam', x, z, .5, 1.1); G.shake(.62); G.input?.vibrate?.(28);
  fx.burst('explosion', x, .5, z, { color: EMBER, scale: .66 }); fx.shock(x, .6, z, { radius: 3.6, strength: .6, life: .35 }); flashLight(x, 1.6, z, AMBER, 24, 10, .4); fx.decal('ring', x, z, { size: R * 1.12, color: AMBER, intensity: 1.5, life: .34 }); fx.decal('crack', x, z, { size: R * .72, yaw: rand(6), color: AMBER, intensity: 1.8, life: 2.6 }); halo('smoke', 10, x, .15, z, .5, 6.5, .8, .5, 1.6, DUSTY, .9, .4, 2.6);
  halo('streak', 18, x, .3, z, .3, 10, .5, .13, 0, GOLD, 5, 8, 1.2, 2, -20); halo('flame', 12, x, .5, z, .5, 7, .45, .9, .4, EMBER, 1.4, 1.8, 3.4); halo('shard', 9, x, .3, z, .3, 5, .9, .17, .08, BRASS, 1.2, 7, 1, 0, -16);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + rand(-.3, .3), r = R * rand(.5, .8), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; later(h, .05 + i * .026, () => { fx.burst('fireImpact', px, .35, pz, { color: i % 2 ? AMBER : EMBER, scale: .42 }); puff('smoke', px, .5, pz, Math.sin(a) * .8, 1.3, Math.cos(a) * .8, .95, .5, 1.6, SOOT, 1, 0, 1, 0); }); }   // 자탄이 한 바퀴 뒤따라 터진다
  for (let i = 0; i < 5; i++) puff('smoke', x + rand(-.5, .5), .6, z + rand(-.5, .5), rand(-.4, .4), rand(1.6, 3), rand(-.4, .4), rand(1, 1.5), .8, 2.2, SOOT, .9, 0, .9, 0, 0, .06);
  if (frost) { snd('freeze', x, z, .7, 1.2); fx.burst('iceBurst', x, .3, z, { color: '#3f9dff', scale: .5 }); fx.decal('frost', x, z, { size: R, color: ICE, intensity: 1.4, life: 3.5 }); halo('shard', 14, x, .4, z, .4, 8, .7, .17, 0, ICE, 3.4, 4, 1.2, 0, -12); }
  strike(h, sight(x, z, foesIn(x, z, R)), { sneak: true, mul: S.mul, element: 'fire', skill: true, knock: pull ? 2.5 : 6, ox: x, oz: z, stop: .055, sound: 'hitHeavy', vol: .7, fx: 'hit', fxScale: .5, color: EMBER, each: f => { if (frost) addStatus(f, 'freeze', 1.5); addStatus(f, 'stun', 1); } });
  for (const t of [...all]) if (Math.hypot(t.x - x, t.z - z) < R + .6) later(h, .1, () => t.poke(.05));
}

// ── 산탄 도약 ──
const half = h => HALF * (h.tal('blastWide') ? 1.4 : 1);
function blast(h, aim) {
  const S = h.C.skills[3]; let yaw = aim ? aim.yaw : null;
  if (yaw === null) { const back = h.stickYaw + Math.PI, f = (h.stickOn && pickFoe(h, S.range + 1.5, back, 1.6, 1)) || pickFoe(h, S.range + 1.5); yaw = f ? yawTo(h.x, h.z, f.x, f.z) : h.stickOn ? back : h.yaw; }   // 스틱을 밀면 그쪽으로 물러난다
  h.yaw = yaw; const T = .5, HIT = .3 * T, RUN = .31, D = 5, s = Math.sin(yaw), c = Math.cos(yaw), x0 = h.x, z0 = h.z; let gone = 0, g = 0, land = false; h.inv = Math.max(h.inv, HIT + RUN + .02); snd('chain', h.x, h.z, .5, 1.9);
  h.start({ id: 'blast', clip: 'blast', dur: T, slot: 3, move: 0, turn: false, cancelDodge: HIT + RUN - .04, cancelSkill: HIT + RUN - .02, cancelAtk: HIT + RUN, cancelMove: HIT + RUN,
    ev: [[HIT, () => { scatter(h, S, yaw); if (h.tal('blastReload')) { h.reload = 3 + RUN; h.heat = 1; h.heatT = 3.5; } if (h.tal('blastTrap')) setTrap(h, h.C.skills[2], x0, z0); if (h.leg('partingshot')) lend(h, PART + RUN); }]],
    up(a, dt) {
      if (a.t < HIT) { h.y = 0; return; } const k = Math.min(1, (a.t - HIT) / RUN), w = D * (1 - (1 - k) ** 1.7) - gone; gone += w; h.shift(-s * w, -c * w); h.y = Math.sin(k * Math.PI) * 1.05; h.vx = -s * 3; h.vz = -c * 3;
      if ((g -= dt) <= 0 && k < .85 && dt > 0) { g = .05; h.rig.afterimage(EMBER, .17); a.odd = !a.odd; } if (k < 1) for (let i = 0; i < 2; i++) puff('streak', h.x + rand(-.4, .4), h.y + rand(.3, 1.5), h.z + rand(-.4, .4), s * rand(2, 6), 0, c * rand(2, 6), .2, .07, 0, i ? AMBER : EMBER, 3.6, 0, 1, 1, 2);
      if (k >= 1 && !land) { land = true; h.y = 0; snd('step', h.x, h.z, .8, .85); halo('smoke', 7, h.x, .1, h.z, .25, 3.4, .55, .3, 1, DUSTY, .9, .3, 2.6); G.fx.decal('ring', h.x, h.z, { size: 1.2, color: GOLD, intensity: 1.2, life: .24 }); }
    }, end() { h.y = 0; } });
}
function scatter(h, S, yaw) {
  const fx = G.fx, wide = h.tal('blastWide'), H = half(h), R = S.range, m = muzzle(h), x0 = m.x, y0 = clamp(m.y, .8, 1.4), z0 = m.z, x = h.x, z = h.z, s = Math.sin(yaw), c = Math.cos(yaw), n = wide ? 18 : 13;
  smashCone(h, yaw, R); snd('boom', x0, z0, 1, 1.2); snd('heavy', x0, z0, .7, 1.2); snd('dash', x, z, .6, 1.1); G.shake(.72); G.input?.vibrate?.(35);
  for (let i = 0; i < n; i++) { const a = yaw + ((i + .5) / n - .5) * 2 * H + rand(-.03, .03), q = Math.sin(a), w = Math.cos(a), d = R * rand(.78, 1.04), e = G.level?.clamp(x + q * d, z + w * d, x, z, .1), ex = e ? e.x : x + q * d, ez = e ? e.z : z + w * d, ey = rand(.12, 1.1); ray(x0, y0, z0, ex, ey, ez, i % 3 ? EMBER : AMBER, i % 3 ? .1 : .06, rand(.14, .28), i % 3 ? 1 : 1.5); puff('flare', ex, ey, ez, 0, 0, 0, .13, .6, .1, AMBER, 3, 0, 0, 1, 0, .03); for (let j = 0; j < 2; j++) puff('streak', ex, ey, ez, -q * rand(1, 4) + rand(-2, 2), rand(1, 4), -w * rand(1, 4) + rand(-2, 2), .26, .07, 0, AMBER, 4, -12, 1, 1, 1.6, .03); }
  for (let i = 0; i < 24; i++) { const a = yaw + rand(-H, H) * .92, v = rand(7, 21); puff('flame', x0, y0 + rand(-.15, .15), z0, Math.sin(a) * v, rand(-.5, 1.4), Math.cos(a) * v, rand(.2, .42), rand(.32, .55), rand(.75, 1.2), i % 3 ? EMBER : AMBER, 1.15, 0, 4.4); }
  for (let i = 0; i < 12; i++) { const a = yaw + rand(-H, H), v = rand(4, 11); puff('smoke', x0, y0 - .2, z0, Math.sin(a) * v, rand(.2, 1.2), Math.cos(a) * v, rand(.6, 1.05), .4, 1.6, SOOT, .9, 0, 3.4, 0, 0, .05); }
  for (const [r, d, w] of [[R * .45, 0, .9], [R * .72, .035, .75], [R * .98, .075, .55]]) later(h, d, () => fx.slash({ x, y: .85, z, yaw, radius: r, arc: H * 2 + .25, color: EMBER, color2: AMBER, dur: .19, width: w, intensity: 1.9, sparks: 3 }));   // 밀려 나가는 압력파 세 겹
  puff('flare', x0, y0, z0, 0, 0, 0, .13, 1.8, .2, EMBER, 2.6, 0, 0); fx.shock(x0 + s, 1, z0 + c, { radius: 3.6, strength: .5, life: .28 }); flashLight(x0 + s, 1.4, z0 + c, AMBER, 26, 10, .28); fx.decal('ring', x, z, { size: 1.4, color: EMBER, intensity: .9, life: .24 }); fx.decal('scorch', x + s * 1.6, z + c * 1.6, { size: 1.2, color: AMBER, life: 3 }); halo('smoke', 8, x, .12, z, .3, 4.4, .7, .4, 1.3, DUSTY, .9, .3, 2.6); for (let i = 0; i < 4; i++) casing(x0 - s * .5, y0, z0 - c * .5, yaw, 1.3);
  strike(h, sight(x, z, foesInCone(x, z, yaw, R, H)), { mul: S.mul, element: 'fire', skill: true, knock: wide ? 13 : 5, ox: x, oz: z, stop: .07, sound: 'hitHeavy', fx: 'swordHit', fxScale: .6, color: EMBER });
  for (const t of [...(h.traps || [])]) { const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz); if (d < R && d > .5 && (dx * s + dz * c) / d > Math.cos(H)) t.poke(.05); }
}

// ── 일곱 번째 마탄 ── 0.5초 장전(일곱 별이 하나씩 켜짐) → 2.7초 도탄 → 가장 강한 적 머리 위에 고리로 모여 한 발씩 → 일곱째가 터진다
const TINT = ['#ffb43a', '#ff9a26', '#ffc45a', '#ff8a1e', '#ffb43a', '#ffa030', '#ffdc7a'];
function seventh(h) {
  const S = h.C.skills[4], fx = G.fx, T0 = .5; let n = 0, shot = false; h.inv = Math.max(h.inv, .95); h.zoomTo(1.16, 3.7); snd('castDark', h.x, h.z, .7, 1.2); snd('chain', h.x, h.z, .6, .9); G.slowmo(.6, .3);
  const rune = fx.decal('rune', h.x, h.z, { size: 2.3, color: AMBER, intensity: 1.1, fadeIn: .2 }); halo('glow', 16, h.x, .3, h.z, 2.8, -4.5, .55, .15, .03, AMBER, 4.5, 2.2, 0);
  h.start({ id: 'seventh', clip: 'ult', dur: T0 * 2, slot: 4, cancelSkill: T0 + .18, cancelDodge: T0 + .04, cancelAtk: T0 + .22, cancelMove: T0 + .22, move: 0, turn: false,
    up(a) {
      if (a.t >= T0) return; const m = Math.min(7, Math.floor(a.t / .05) + 1), k = clamp((a.t - .37) / .13, 0, 1), r = 1.35 * (1 - k * k), o = muzzle(h), cx = lerp(h.x, o.x, k), cz = lerp(h.z, o.z, k), cy = lerp(1.35, o.y, k);
      while (n < m) { n++; snd('orbHit', h.x, h.z, .4, .85 + n * .11); const q = (n - 1) / 7 * 6.283 + a.t * 5; puff('flare', h.x + Math.sin(q) * r, 1.35, h.z + Math.cos(q) * r, 0, 0, 0, .2, 1.3, .1, TINT[n - 1], 5, 0, 0); }
      for (let i = 0; i < n; i++) { const q = i / 7 * 6.283 + a.t * 5, px = cx + Math.sin(q) * r, py = cy + Math.sin(q * 2 + a.t * 6) * .12 * (1 - k), pz = cz + Math.cos(q) * r; puff('glow', px, py, pz, 0, 0, 0, .16, i === 6 ? .42 : .3, .05, TINT[i], 4.4, 0, 0); puff('streak', px, py, pz, Math.cos(q) * 2, rand(.2, 1), -Math.sin(q) * 2, .2, .06, 0, EMBER, 3.4, 0, 1, 1, 1.4); }
    },
    ev: [[T0, () => { shot = true; const o = muzzle(h), x = o.x, y = o.y, z = o.z; snd('boltFire', x, z, .9, .8); snd('boom', x, z, .6, 1.5); snd('clang', x, z, .35, 1.5); G.shake(.45); G.input?.vibrate?.(30); puff('flare', x, y, z, 0, 0, 0, .18, 2, .2, AMBER, 3, 0, 0); fx.shock(x, y, z, { radius: 3.6, strength: .4, life: .32 }); fx.decal('ring', h.x, h.z, { size: 2.6, color: AMBER, intensity: 1.2, life: .36 }); flashLight(x, y, z, AMBER, 22, 10, .35); halo('streak', 14, x, y, z, .1, 7, .35, .1, 0, GOLD, 5, 4, 1.4, 2, -8); volley(h, S, x, y, z); let cx = 0, cz = 0, n = 0; for (const f of G.foes) if (live(f) && Math.hypot(f.x - h.x, f.z - h.z) < S.range) { cx += f.x; cz += f.z; n++; } if (n) h.look2(lerp(h.x, cx / n, .55), lerp(h.z, cz / n, .55), 2.7); }]],
    end() { rune?.kill(); void shot; } });
}
function volley(h, S, x0, y0, z0) {
  const fx = G.fx, B = [], took = new Map(), light = fx.light(x0, 2.4, z0, { color: AMBER, intensity: 15, dist: 9 }), near = f => live(f) && Math.hypot(f.x - h.x, f.z - h.z) < S.range + f.r, los = (x, z, f) => !G.level || G.level.los(x, z, f.x, f.z), body = f => Math.min(f.h ?? 1.8, 3) * .55;
  let t = 0, mode = 0, q = 0, idle = 0, main = null, pitch = 0, left = 14 + 2 * clamp(G.foes.filter(f => near(f) && los(h.x, h.z, f)).length - 1, 0, 7), wound = false;   // 도탄은 혼자 있는 적에게 14번, 무리에게는 28번까지
  for (let i = 0; i < 7; i++) {
    const a = h.yaw + (i - 3) * .55, b = { i, x: x0, y: y0, z: z0, dx: Math.sin(a) * .66, dy: .75, dz: Math.cos(a) * .66, v: 15.5 + (i * 5 % 7) * .55, coast: .16 + i * .03, seek: 0, f: null, last: null, lastT: 0, on: true, sx: 0, sy: 0, sz: 0, dive: false };
    b.p = fx.prop('orb', { color: TINT[i], scale: i === 6 ? .62 : .42, trail: false }); b.tr = fx.trail(o => { o.x = b.x; o.y = b.y; o.z = b.z; }, null, { color: TINT[i], width: i === 6 ? .5 : .34, life: .46, intensity: i === 6 ? 3 : 2.5 }); b.p?.set(b.x, b.y, b.z); B.push(b);
  }
  const drop = b => { b.on = false; b.p?.kill(); b.tr?.stop(); };
  const choose = b => { let best = null, bs = 1e9; for (const f of G.foes) { if (!near(f)) continue; const s = Math.random() * 3 + Math.hypot(f.x - b.x, f.z - b.z) * .25 + (f === b.last ? 4 : 0) + (took.get(f) || 0) * 1.8 + (f.invuln ? 6 : 0); if (s < bs && (los(h.x, h.z, f) || los(b.x, b.z, f))) { bs = s; best = f; } } return best; };
  const boss = () => { let best = null, bs = -1; for (const f of G.foes) { if (!near(f) || f.invuln || !(took.has(f) || los(h.x, h.z, f))) continue; const s = (f.boss ? 1e8 : 0) + (f.elite?.length ? 1e6 : 0) + f.hp; if (s > bs) { bs = s; best = f; } } return best; };
  const spark = (b, s) => { puff('flare', b.x, b.y, b.z, 0, 0, 0, .14, 1.5 * s, .1, TINT[b.i], 5, 0, 0); puff('ring', b.x, b.y, b.z, 0, 0, 0, .22, .25, 1.4 * s, AMBER, 2.4, 0, 0); };
  function hit(b, f) {
    left--; took.set(f, (took.get(f) || 0) + 1); b.last = f; b.lastT = .34; const side = Math.random() < .5 ? -1 : 1, w = side * rand(.5, 1.25), s = Math.sin(w), c = Math.cos(w), l = Math.hypot(b.dx, b.dz) || 1, dx = b.dx / l, dz = b.dz / l;
    strike(h, [f], { sneak: true, mul: S.mul, element: 'holy', skill: true, knock: 1.4, dirX: dx, dirZ: dz, fx: 'swordHit', fxScale: .5, color: AMBER, stop: .012, shake: .12, sound: 'arrowHit', vol: .55 }); snd('orbHit', b.x, b.z, .4, 1 + (pitch++ % 7) * .11); spark(b, .9);
    b.dx = dx * c + dz * s; b.dz = dz * c - dx * s; b.dy = rand(.08, .6); b.coast = rand(.09, .2); b.seek = 0; b.f = choose(b); norm(b);   // 맞고 비껴 튕겨 나간 뒤 다시 휘어 든다
  }
  const norm = b => { const l = Math.hypot(b.dx, b.dy, b.dz) || 1; b.dx /= l; b.dy /= l; b.dz /= l; };
  function fly(b, dt, deal) {
    if (b.lastT > 0) b.lastT -= dt;
    if ((b.coast -= dt) <= 0) {
      if (deal && (!b.f || !near(b.f))) b.f = choose(b); b.seek += dt; let tx, ty, tz; if (deal && b.f) { tx = b.f.x; ty = body(b.f); tz = b.f.z; } else { const a = t * 3.4 + b.i * .9; tx = h.x + Math.sin(a) * 3; ty = 2 + Math.sin(a * 1.7) * .7; tz = h.z + Math.cos(a) * 3; }
      const wx = tx - b.x, wy = ty - b.y, wz = tz - b.z, l = Math.hypot(wx, wy, wz) || 1, k = 1 - Math.exp(-(4.5 + 13 * Math.min(1, b.seek / .5)) * dt); b.dx += (wx / l - b.dx) * k; b.dy += (wy / l - b.dy) * k; b.dz += (wz / l - b.dz) * k; norm(b);
    }
    const len = b.v * dt, n = Math.max(1, Math.ceil(len / .35)), st = len / n;
    for (let i = 0; i < n; i++) {
      let nx = b.x + b.dx * st, nz = b.z + b.dz * st; b.y = clamp(b.y + b.dy * st, .35, 4.6); if (b.y < 1.6 && i === 0) smash(nx, nz, .6);
      if (shut(nx, nz, .05) && !shut(b.x, b.z, .05)) { // 벽에서도 튕긴다
        const X = shut(nx, b.z, .05), Z = shut(b.x, nz, .05); if (X || !Z) b.dx = -b.dx; if (Z || !X) b.dz = -b.dz; b.coast = Math.max(b.coast, .06); nx = b.x; nz = b.z; fx.burst('spark', b.x, b.y, b.z, { color: GOLD, scale: .5, dirX: b.dx, dirZ: b.dz }); snd('orbHit', b.x, b.z, .2, 1.9);
      }
      b.x = nx; b.z = nz; if (!deal || left <= 0) continue; for (const f of G.foes) { if (!live(f) || (f === b.last && b.lastT > 0) || Math.hypot(f.x - b.x, f.z - b.z) > f.r + .42 || b.y > (f.h ?? 1.8) + .6) continue; hit(b, f); return; }
    }
  }
  h.add({
    up(dt) {
      if (dt <= 0) return false; t += dt; let cx = 0, cy = 0, cz = 0, n = 0; if (h.dead && mode < 3) { mode = 3; q = 0; }
      if (mode === 0) {
        for (const b of B) fly(b, dt, true); idle = G.foes.some(near) ? 0 : idle + dt; if (idle > .8) { mode = 3; q = 0; } else if (t > 2.7 || (left <= 0 && t > 1.2)) { main = boss(); q = 0; mode = main ? 1 : 3; if (main) { h.look2(lerp(h.x, main.x, .6), lerp(h.z, main.z, .6), 2); snd('castDark', main.x, main.z, .6, 1.5); fx.decal('rune', main.x, main.z, { size: 2.4, color: AMBER, intensity: .9, fadeIn: .15, life: 1.6 }); for (const b of B) { b.sx = b.x; b.sy = b.y; b.sz = b.z; } } }
      } else if (mode < 3) {
        q += dt; if (!main || !live(main) || main.invuln) { main = boss(); if (!main) { mode = 3; q = 0; return false; } } const top = Math.max(3.1, (main.h ?? 1.8) + 1.35), k = mode === 1 ? clamp(q / .4, 0, 1) : 1, e = k * k * (3 - 2 * k);
        for (const b of B) {
          if (!b.on) continue; const at = b.i < 6 ? b.i * .092 : .92, z7 = b.i === 6 && mode === 2 ? clamp((q - .5) / .34, 0, 1) : 0, a = b.i / 7 * 6.283 + t * 5, r = 1.55 * (1 - z7); let px = main.x + Math.sin(a) * r, py = top + z7 * 2, pz = main.z + Math.cos(a) * r;
          if (mode === 1) { px = lerp(b.sx, px, e); py = lerp(b.sy, py, e) + Math.sin(e * Math.PI) * .8; pz = lerp(b.sz, pz, e); }
          else if (q >= at) { if (!b.dive) { b.dive = true; b.sx = px; b.sy = py; b.sz = pz; } const d = clamp((q - at) / .065, 0, 1); px = lerp(b.sx, main.x, d); py = lerp(b.sy, body(main), d); pz = lerp(b.sz, main.z, d); b.x = px; b.y = py; b.z = pz; if (d >= 1) { if (b.i < 6) nail(b); else last(b); drop(b); continue; } }
          else if (z7 > 0) { if (!wound) { wound = true; snd('blackhole', main.x, main.z, .35, 2); G.slowmo(.45, .4); } const w = rand(6.283), l = rand(1.4, 2.4); puff('streak', px + Math.sin(w) * l, py + rand(-.7, .7), pz + Math.cos(w) * l, -Math.sin(w) * l * 6, 0, -Math.cos(w) * l * 6, .15, .08, .02, GOLD, 4.5, 0, 0, 1, 2); puff('flare', px, py, pz, 0, 0, 0, .07, .8 + z7 * 1.8, .3, TINT[6], 4, 0, 0); }
          b.x = px; b.y = py; b.z = pz;
        }
        if (mode === 1 && q > .42) { mode = 2; q = 0; }
      } else { q += dt; for (const b of B) { if (!b.on) continue; fly(b, dt, false); if (q > .1 + b.i * .075) { spark(b, 1.5); fx.burst('spark', b.x, b.y, b.z, { color: TINT[b.i], scale: 1 }); halo('glow', 6, b.x, b.y, b.z, .1, 2.6, .7, .12, .02, GOLD, 4, 1.4, 1.6, 0, -3); smash(b.x, b.z, 1.2); snd('orbHit', b.x, b.z, .45, 1 + b.i * .12); drop(b); } } }
      for (const b of B) { if (!b.on) continue; n++; cx += b.x; cy += b.y; cz += b.z; b.p?.set(b.x, b.y, b.z); if (Math.random() < dt * 26) puff('glow', b.x, b.y, b.z, rand(-.6, .6), rand(-.2, .6), rand(-.6, .6), rand(.3, .55), .11, .01, EMBER, 4, -1, 1); }
      if (n) light?.set(cx / n, cy / n, cz / n); return n === 0;
    },
    end() { for (const b of B) if (b.on) drop(b); light?.kill(); },
  });
  function nail(b) {
    const x = main.x, z = main.z, y = body(main), dx = x - b.sx, dz = z - b.sz, l = Math.hypot(dx, dz) || 1; ray(b.sx, b.sy, b.sz, x, y, z, TINT[b.i], .3, .24, 1.5); ray(b.sx, b.sy, b.sz, x, y, z, GOLD, .06, .32, 2.4);
    strike(h, [main], { sneak: true, mul: S.mul, element: 'holy', skill: true, knock: .6, dirX: dx / l, dirZ: dz / l, fx: 'swordHit', fxScale: .6, color: AMBER, stop: .02, shake: .2, sound: 'hit2', vol: .7 }); snd('bow', x, z, .6, 1 + b.i * .1); snd('orbHit', x, z, .5, 1 + b.i * .13); spark(b, 1.1); fx.decal('ring', x, z, { size: 1.1 + b.i * .14, color: AMBER, intensity: 1.5, life: .24 });
  }
  function last(b) {
    const x = main.x, z = main.z, y = body(main), R = 3.2; smash(x, z, R); snd('supernova', x, z, .6, 1.2); snd('boom', x, z, 1, .9); snd('heart', x, z, .4, 1.4); G.shake(1.15); G.hitstop(.08); G.slowmo(.4, .35); G.input?.vibrate?.(90);
    ray(b.sx, b.sy + 3, b.sz, x, .1, z, EMBER, .6, .5, .9); ray(b.sx, b.sy + 3, b.sz, x, .1, z, AMBER, .16, .42, 1.4); ray(b.sx, b.sy + 3, b.sz, x, .1, z, PALE, .07, .6, 2.6);
    fx.burst('explosion', x, y, z, { color: AMBER, scale: .72 }); flashLight(x, 2.4, z, AMBER, 30, 15, .7); fx.shock(x, 1, z, { radius: 7, strength: 1.1, life: .5 }); for (let i = 0; i < 3; i++) fx.decal('ring', x, z, { size: R * (.8 + i * .32), color: [GOLD, AMBER, EMBER][i], intensity: 1.9 - i * .35, life: .42 + i * .16, delay: i * .07 }); fx.decal('scorch', x, z, { size: R * .8, life: 7 }); fx.decal('crack', x, z, { size: R * .85, color: AMBER, intensity: 2.6, life: 3 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + .22, u = Math.sin(a), w = Math.cos(a), d = R * 1.25; ray(x + u * .4, .5, z + w * .4, x + u * d, .22, z + w * d, TINT[i], .17, .5, 1.3, .02); puff('flare', x + u * d, .35, z + w * d, 0, 0, 0, .3, 1.2, .1, TINT[i], 3.2, 0, 0, 1, 0, .07); }   // 바닥에 일곱 갈래 별
    halo('streak', 26, x, y, z, .4, 14, .6, .14, 0, AMBER, 3.6, 5, 1.4, 2.4, -8); halo('glow', 22, x, .8, z, .8, 5, 1.6, .17, .02, AMBER, 4.5, 3.6, 1.4, 0, -2); halo('smoke', 10, x, .4, z, .6, 5, 1.1, .8, 2.2, SOOT, .9, .8, 2.4);
    strike(h, sight(x, z, foesIn(x, z, R)), { sneak: true, mul: S.mul * 5.5, element: 'holy', skill: true, knock: 8, ox: x, oz: z, sound: 'hitHeavy', fx: 'swordHit', fxScale: .55, color: AMBER });
  }
}

// ── 회피: 구르기 ── 구르며 장전한다. 다음 첫 발은 세 갈래
const dodge = {
  clip: 'dodge', cancel: .24, ease: 1.7, sound: 'dodge', hop: .2,
  begin(h, s, c) { h.fanT = 1.5; h.rig.afterimage(AMBER, .32); G.fx.burst('dust', h.x, .1, h.z, { scale: .7, dirX: -s, dirZ: -c }); snd('chain', h.x, h.z, .35, 1.8); for (let i = 0; i < 2; i++) casing(h.x, .8, h.z, h.yaw, 1); },
  up(h, a, dt) { if ((a.g = (a.g || 0) - dt) <= 0 && a.t < .3) { a.g = .07; h.rig.afterimage(EMBER, .2); puff('smoke', h.x, .15, h.z, rand(-.4, .4), .4, rand(-.4, .4), .5, .35, 1, DUSTY, .9, 0, 1.4, 0); } },
  end(h) { snd('step', h.x, h.z, .5, 1.1); snd('click', h.x, h.z, .4, 1.8); const m = muzzle(h); puff('flare', m.x, m.y, m.z, 0, 0, 0, .18, .9, .1, GOLD, 4.5, 0, 0); },
};

export const gunner = {
  color: AMBER, trail: AMBER, atk, skills: [null, pierce, trap, blast, seventh], dodge, reach: 11, seek: 11.8, ranged: true, step: .3,
  charges: h => [1, h.tal('pierce2') ? 2 : 1, h.tal('trap3') ? 3 : 2, 1, 1], costOf: (h, i) => i === 1 && h.part ? 0 : h.C.skills[i].cost, cdOf: (h, i) => h.C.skills[i].cd * (i === 2 && h.tal('trap3') ? .75 : 1),
  aim: { 1: { kind: 'line', w: 1.2 }, 2: { kind: 'circle' }, 3: { kind: 'cone', arc: half } },
  hurt() {},
  tick(h, dt) {
    if (dt <= 0) return; const a = h.act, firing = a?.id === 'atk'; if (h.reload > 0) h.reload = Math.max(0, h.reload - dt); if (h.fanT > 0 && a?.id !== 'dodge') h.fanT -= dt; lending(h, dt);
    if (!a && (h.heatT = (h.heatT || 0) - dt) <= 0 && h.heat > 0) h.heat = Math.max(0, h.heat - dt * 1.3); const k = hot(h);
    if (k > .45 || h.fanT > 0) { // 달아오른 총구에서 김이 오르고, 세 갈래 장전이면 불씨 셋이 돈다
      const m = muzzle(h); if (!firing && k > .45 && Math.random() < dt * 14 * k) puff('smoke', m.x, m.y, m.z, rand(-.15, .15), rand(.7, 1.2), rand(-.15, .15), rand(.5, .9), .12, .5, '#8a8078', .8, 0, .6, 0); if (k > .85 && Math.random() < dt * (h.reload > 0 ? 34 : 14)) puff('glow', m.x + rand(-.12, .12), m.y, m.z + rand(-.12, .12), rand(-.5, .5), rand(.6, 1.6), rand(-.5, .5), rand(.25, .5), .09, .01, h.reload > 0 ? GOLD : EMBER, 4.5, 0, 1);
      if (h.fanT > 0 && a?.id !== 'dodge') for (let i = 0; i < 3; i++) { const q = G.time * 9 + i * 2.094; puff('glow', m.x + Math.sin(q) * .24, m.y + Math.cos(q) * .24, m.z + Math.cos(q) * .1, 0, 0, 0, .09, .15, .04, GOLD, 4, 0, 0); }
    }
    for (const f of G.foes) { if (!f.st?.hunted || !live(f)) continue; const y = Math.min(f.h ?? 1.8, 3) * .55, r = f.r + .42; for (let i = 0; i < 4; i++) { const q = G.time * 1.6 + i * 1.5708, u = Math.sin(q) * r, v = Math.cos(q) * r; puff('streak', f.x + u * .7071, y + v, f.z - u * .7071, -u * 1.4, -v * 2, u * 1.4, .06, .1, .06, AMBER, 3.6, 0, 0, 1, 1); } }   // 사냥 표식: 적을 둘러 도는 네 갈래 조준점
    const g = h.target; if (g && firing && live(g) && Math.hypot(g.x - h.x, g.z - h.z) > FAR && Math.random() < dt * 12) puff('flare', g.x, (g.h ?? 1.8) + .38, g.z, 0, 0, 0, .18, .55, .15, GOLD, 3.4, 0, 0);   // 저격 거리 표시
  },
  reset(h) { giveBack(h); h.heat = h.heatT = h.fanT = h.reload = 0; h.traps = []; },
};
