// 그림자 칼잡이: 쌍검 난격, 되돌아오는 칼날 부채, 그림자 걸음, 연막, 무영난무
import { tr } from './lang.js';
import { G, V, clamp, lerp, rand, smooth, wrap, yawTo } from './core.js';
import { addStatus, foesIn, foesInCone, healHero } from './combat.js';
import { behind, bestSpot, cutLine, during, flashLight, halo, landing, later, live, pickFoe, puff, shut, smash, smashCone, snd, star, strike } from './player-common.js';

const TEAL = '#1fe8bb', AQUA = '#8dffe6', NIGHT = '#0c5a55', VIO = '#5a3cff', WHITE = '#eafffa', VENOM = '#8cff4a';
const O = { x: 0, z: 0 }, HAND = V();
const hand = (h, side) => { h.rig.hand(HAND, side); if (!Number.isFinite(HAND.x) || Math.hypot(HAND.x - h.x, HAND.z - h.z) > 3) { HAND.x = h.x; HAND.y = 1.2; HAND.z = h.z; } return HAND; };

// ── 쌍검 난격 ──
function cut(h, a, i) {
  const S = h.C.skills[0], y = h.yaw, last = i === 3; smashCone(h, y, S.range);
  const hit = (k, half, knock) => strike(h, foesInCone(h.x, h.z, y, S.range, half), { mul: S.mul, element: 'shadow', knock, crit: f => behind(h, f), fx: 'swordHit', fxScale: last ? .7 : .45, color: AQUA, stop: last ? .05 : .026, shake: last ? .2 : .08, sound: k ? 'hit2' : undefined, vol: .8 });
  const r = hit(0, .95, last ? 1 : 1.4); if (r.n) h.gain(2 + Math.min(3, r.n));
  if (last) later(h, .06, () => { if (h.dead) return; hit(1, 1.05, 5.5); G.fx.shock(h.x + Math.sin(y), 1.1, h.z + Math.cos(y), { radius: 1.5, strength: .35, life: .2 }); });
}
const SW = [[.55, false], [-.5, true], [.15, false]];
const arc = (h, i) => {
  const s = h.yaw, x = h.x + Math.sin(s) * .3, z = h.z + Math.cos(s) * .3, fx = G.fx, o = { x, y: 1.1, z, yaw: s, radius: 2.05, color: TEAL, color2: WHITE, dur: .16, width: .62, intensity: 3.4 };
  if (i < 3) { fx.slash({ ...o, arc: 2.1, tilt: SW[i][0], reverse: SW[i][1] }); fx.slash({ ...o, y: 1, radius: 1.6, arc: 1.7, tilt: SW[i][0] * .5, reverse: SW[i][1], color: VIO, color2: TEAL, dur: .2, width: .4, intensity: 2.4 }); snd(i % 2 ? 'swing2' : 'swing', h.x, h.z, .6, 1.35 + i * .06); }
  else { fx.slash({ ...o, radius: 2.4, arc: 2, tilt: .85, dur: .22, width: .85, intensity: 4.4 }); fx.slash({ ...o, radius: 2.4, arc: 2, tilt: -.85, reverse: true, dur: .22, width: .85, intensity: 4.4 }); snd('swing2', h.x, h.z, .8, 1.15); snd('knife', h.x, h.z, .5); }
};
const atk = [
  { clip: 'atk1', dur: .28, hit: .35, cancel: .45, next: .8, lunge: 1.7, step: .25, move: .55, arc, fn: cut },
  { clip: 'atk2', dur: .27, hit: .35, cancel: .45, next: .8, lunge: 1.4, step: .2, move: .55, arc, fn: cut },
  { clip: 'atk3', dur: .27, hit: .35, cancel: .45, next: .8, lunge: 1.4, step: .2, move: .55, arc, fn: cut },
  { clip: 'atk4', dur: .44, hit: .45, cancel: .66, next: .9, lunge: 1.7, step: .4, move: .35, arc, fn: cut },
];
const knifeRig = h => h.weaponTrail(TEAL, .3, .13, 4, true);

// ── 칼날 부채 ── 나갈 때 한 번, 돌아올 때 한 번. 한 적은 나갈 때 3개, 돌아올 때 2개까지만 맞는다
function fan(h, aim) {
  const S = h.C.skills[1]; let yaw = aim ? aim.yaw : null; if (yaw === null) { const f = h.stickOn ? pickFoe(h, S.range, h.stickYaw, .8) || pickFoe(h, S.range) : pickFoe(h, S.range, h.yaw, Math.PI, .8); yaw = f ? yawTo(h.x, h.z, f.x, f.z) : h.stickOn ? h.stickYaw : h.yaw; }
  h.yaw = yaw;
  h.start({ id: 'fan', clip: 'throw', dur: .36, slot: 1, cancelSkill: .2, cancelDodge: .145, cancelAtk: .23, cancelMove: .23, move: .5, turn: false, ev: [[.144, () => { spray(h, S, yaw); h.push(-Math.sin(yaw) * 2.2, -Math.cos(yaw) * 2.2); }]] });
}
const fanN = h => h.tal('fan12') ? 12 : 7, fanArc = h => h.tal('fan12') ? 1.5 : 1.05;
/** 단검을 부채꼴로 뿌린다. free: '뒤따르는 칼날'이 저절로 던진 것 */
function spray(h, S, yaw, free = false) {
  const n = fanN(h), spread = fanArc(h), s = Math.sin(yaw), c = Math.cos(yaw), out = new Map(), back = new Map(), fx = G.fx; snd('knife', h.x, h.z, free ? .8 : 1); snd('swing', h.x, h.z, .6, 1.5); G.shake(.12); fx.slash({ x: h.x, y: 1.15, z: h.z, yaw, radius: 1.9, arc: spread * 2 + .5, color: free ? VIO : TEAL, color2: free ? AQUA : WHITE, dur: .2, width: .7, intensity: 4 }); halo('streak', 8, h.x + s * .6, 1.1, h.z + c * .6, .2, 6, .16, .07, 0, AQUA, 4, 0, 1, 1.6);
  for (let i = 0; i < n; i++) knife(h, S, yaw + (n > 1 ? (i / (n - 1) - .5) * spread : 0), out, back, n, i, free);
}
/** '뒤따르는 칼날'이 볼 곳: 가장 가까운 적. 그 곁에 적이 더 있으면 부채를 그쪽으로 조금 튼다. 아무도 없으면 앞 */
function nearYaw(h, R) {
  const a = pickFoe(h, R); if (!a) return h.yaw; const y = yawTo(h.x, h.z, a.x, a.z), arc = fanArc(h); let sum = 0, w = 0;
  for (const f of G.foes) { if (!live(f) || f.awake === false) continue; const d = Math.hypot(f.x - h.x, f.z - h.z), q = wrap(yawTo(h.x, h.z, f.x, f.z) - y); if (d - f.r > R || Math.abs(q) > arc * .75) continue; const k = 1 / (1 + d); sum += q * k; w += k; }
  return y + (w ? clamp(sum / w, -arc * .3, arc * .3) : 0);
}
function chase(h) { if (h.dead) return; const S = h.C.skills[1], yaw = nearYaw(h, S.range); h.rig.afterimage(VIO, .45); G.fx.burst('shadowPuff', h.x, 1, h.z, { color: NIGHT, scale: .7 }); spray(h, S, yaw, true); }
function knife(h, S, yaw, out, back, n, i, free) {
  const fx = G.fx, venom = h.tal('fanVenom'), col = venom ? VENOM : TEAL, p = fx.prop('knife', { color: col, scale: 1.25 }), set = new Set(), capO = n > 7 ? 4 : 3, capB = n > 7 ? 3 : 2, s0 = Math.sin(yaw), c0 = Math.cos(yaw), OUT = .3, HANG = .07 + (i % 3) * .02; let gone = 0;
  h.add({ x: h.x + s0 * .5, z: h.z + c0 * .5, t: 0, st: 0, v: 9, up(dt) {
    if (dt <= 0) return false; this.t += dt; const px = this.x, pz = this.z; let dx, dz;
    if (this.st === 0) {
      const k = Math.min(1, this.t / OUT), e = 1 - (1 - k) ** 2, d = S.range * e - gone; gone += d; const m = Math.max(1, Math.ceil(d / .35)); let wall = false; for (let j = 0; j < m && !wall; j++) { this.x += s0 * d / m; this.z += c0 * d / m; if (shut(this.x, this.z, .08)) { this.x -= s0 * d / m; this.z -= c0 * d / m; wall = true; smash(this.x, this.z, .6); puff('flare', this.x, 1.1, this.z, 0, 0, 0, .12, .9, .1, WHITE, 5); } }
      dx = s0; dz = c0; if (wall || k >= 1) { this.st = 1; this.t = 0; set.clear(); }
    } else if (this.st === 1) { dx = s0; dz = c0; if (this.t > HANG) { this.st = 2; this.t = 0; } }
    else {
      const ax = h.x - this.x, az = h.z - this.z, d = Math.hypot(ax, az) || 1; this.v = Math.min(34, this.v + 90 * dt); dx = ax / d; dz = az / d; const m = Math.min(d, this.v * dt); this.x += dx * m; this.z += dz * m;
      if (d < .7 || this.t > 1.6) { if (!h.dead && d < 2) { const o = hand(h, i % 2 ? 'L' : 'R'); puff('flare', o.x, o.y, o.z, 0, 0, 0, .1, .7, .1, col, 4); if (i < 3) snd('knife', h.x, h.z, .22, 1.5 + i * .12); if (h.tal('fanFree') && h.cds[1] > 0) h.cds[1] = Math.max(.01, h.cds[1] - .2); } return true; }
    }
    if (this.st !== 1) {
      const mp = this.st === 0 ? out : back, cap = this.st === 0 ? capO : capB; smash(this.x, this.z, .5);
      for (const f of G.foes) { if (!live(f) || set.has(f)) continue; const lx = this.x - px, lz = this.z - pz, l2 = lx * lx + lz * lz || 1e-6, t = clamp(((f.x - px) * lx + (f.z - pz) * lz) / l2, 0, 1); if (Math.hypot(f.x - px - lx * t, f.z - pz - lz * t) > f.r + .3) continue; set.add(f); const c = mp.get(f) || 0; if (c >= cap) continue; mp.set(f, c + 1);
        strike(h, [f], { sneak: free || this.st === 2, noProc: free, mul: S.mul, element: 'shadow', skill: true, knock: this.st === 0 ? 1.4 : -1.2, dirX: s0, dirZ: c0, fx: 'swordHit', fxScale: .5, color: venom ? VENOM : AQUA, stop: c ? 0 : .02, shake: .06, vol: .5, each: g => { addStatus(g, 'mark', 8, { n: 1 }); if (venom) addStatus(g, 'poison', 4, { dps: h.stats.atk * .32 }); } }); }
    }
    p?.set(this.x, 1.1, this.z, Math.atan2(dx, dz), 0, this.t * 26);
    puff('streak', this.x, 1.1, this.z, -dx * 2, 0, -dz * 2, .16, .13, 0, col, 4.5, 0, 0, 1, 2.2); if (Math.random() < .4) puff('glow', this.x, 1.1, this.z, 0, 0, 0, .2, .2, .02, WHITE, 3);
    return this.t > 4;
  }, end() { p?.kill(); } });
}

// ── 그림자 걸음 ──
const markBonus = f => (f.st?.mark?.n || 0) * .9 + (f.boss ? .5 : 0);
export function stepTarget(h, aim) {
  const S = h.C.skills[2]; if (aim) { const px = h.x + Math.sin(aim.yaw) * S.range * (aim.k ?? 1), pz = h.z + Math.cos(aim.yaw) * S.range * (aim.k ?? 1); let b = null, bs = 1e9; for (const f of G.foes) { if (!live(f)) continue; const d = Math.hypot(f.x - h.x, f.z - h.z) - f.r; if (d > S.range) continue; const a = Math.abs(wrap(Math.atan2(f.x - h.x, f.z - h.z) - aim.yaw)); if (a > .55 && Math.hypot(f.x - px, f.z - pz) > 1.6 + f.r) continue; const s = Math.hypot(f.x - px, f.z - pz) + a * 3; if (s < bs && (!G.level || G.level.los(h.x, h.z, f.x, f.z))) { bs = s; b = f; } } return b; }
  return h.stickOn ? pickFoe(h, S.range, h.stickYaw, .8, 2, markBonus) || pickFoe(h, S.range, null, Math.PI, 0, markBonus) : pickFoe(h, S.range, h.yaw, Math.PI, .5, markBonus);
}
function step(h, aim) {
  const S = h.C.skills[2], f = stepTarget(h, aim), x0 = h.x, z0 = h.z, fx = G.fx; let tx, tz;
  if (f) { const b = (f.yaw || 0) + Math.PI, d = f.r + h.r + .5; tx = f.x + Math.sin(b) * d; tz = f.z + Math.cos(b) * d; const c = G.level?.clamp(tx, tz, f.x, f.z, h.r); if (c && Number.isFinite(c.x)) { tx = c.x; tz = c.z; } if (Math.hypot(tx - f.x, tz - f.z) < f.r * .5 || G.level?.blocked(tx, tz, h.r * .8)) { const q = landing(h, f.x - (f.x - h.x) * .1, f.z - (f.z - h.z) * .1); tx = q.x; tz = q.z; } }
  else { const yaw = aim ? aim.yaw : h.stickOn ? h.stickYaw : h.yaw, d = S.range * (aim ? clamp(aim.k ?? 1, .25, 1) : .62), p = landing(h, x0 + Math.sin(yaw) * d, z0 + Math.cos(yaw) * d); tx = p.x; tz = p.z; }
  // 떠난 자리: 검은 연기와 잔상
  h.rig.afterimage(TEAL, .5); fx.burst('shadowPuff', x0, 1, z0, { color: NIGHT, scale: 1.1 }); snd('shadow', x0, z0); for (let i = 0; i < 6; i++) puff('feather', x0 + rand(-.4, .4), rand(.6, 1.8), z0 + rand(-.4, .4), rand(-1.5, 1.5), rand(.5, 2), rand(-1.5, 1.5), rand(.6, 1), .2, .12, NIGHT, 1.6, -2, 2, 0);
  if (h.tal('stepClone')) clone(h, S, x0, z0, h.yaw);
  h.setPos(tx, tz); h.vx = h.vz = 0; const yaw = f ? yawTo(tx, tz, f.x, f.z) : yawTo(x0, z0, tx, tz); h.yaw = Number.isFinite(yaw) ? yaw : h.yaw; h.inv = Math.max(h.inv, .3);
  cutLine(x0, 1, z0, tx, 1, tz, VIO, .22, .22); cutLine(x0, 1.05, z0, tx, 1.05, tz, TEAL, .07, .28); const d = Math.hypot(tx - x0, tz - z0), ux = (tx - x0) / (d || 1), uz = (tz - z0) / (d || 1); for (let i = 0; i < d * 2.5; i++) { const k = Math.random(); puff('streak', x0 + (tx - x0) * k, rand(.3, 1.6), z0 + (tz - z0) * k, ux * 9, 0, uz * 9, .22, .1, 0, i % 3 ? TEAL : VIO, 4, 0, 2, 1, 2.6); }
  fx.burst('shadowPuff', tx, .4, tz, { color: TEAL, scale: .32 }); h.weaponTrail(TEAL, .35, .16, 5, true);
  h.start({ id: 'step', clip: 'stab', dur: .36, slot: 2, cancelSkill: .17, cancelDodge: .12, cancelAtk: .21, cancelMove: .22, move: .1, turn: false, alpha: a => a.t < .05 ? .1 : 1, ev: [[.108, () => stab(h, S, f)]] });
}
function stab(h, S, f) {
  const fx = G.fx, s = Math.sin(h.yaw), c = Math.cos(h.yaw), hx = h.x + s * 1.1, hz = h.z + c * 1.1; smashCone(h, h.yaw, 2); snd('stab', h.x, h.z); fx.slash({ x: h.x, y: 1.15, z: h.z, yaw: h.yaw, radius: 2.1, arc: 1.2, tilt: 1.35, color: VIO, color2: AQUA, dur: .2, width: .8, intensity: 4.5 });
  const list = f && live(f) && Math.hypot(f.x - h.x, f.z - h.z) < 2.6 + f.r ? [f] : foesInCone(h.x, h.z, h.yaw, 2, .7).slice(0, 1); if (!list.length) return;
  const g = list[0], n = g.st?.mark?.n || 0, gx = g.x, gz = g.z, gy = Math.min(g.h ?? 1.8, 2.8) * .55; if (n) delete g.st.mark;
  const r = strike(h, list, { mul: S.mul + n * .7, element: 'shadow', skill: true, knock: 3 + n, crit: true, fx: 'swordHit', fxScale: .9, color: AQUA, stop: .06 + n * .008, shake: .26 + n * .07, sound: 'crit', vol: .7 });
  let fell = r.kills; if (n) bloom(h, gx, gy, gz, n, h.yaw);
  for (let i = 0; i < 7; i++) puff('streak', hx, 1.1, hz, s * rand(4, 11) + rand(-2, 2), rand(-1, 3), c * rand(4, 11) + rand(-2, 2), .24, .1, 0, i % 2 ? WHITE : TEAL, 5, -6, 1, 1, 2);
  if (r.kills) { h.cds[2] = 0; h.charges[2] = h.chargeMax[2]; h.gain(5); G.ui?.number(h.x, 2.5, h.z, tr('걸음 초기화'), 'info'); snd('perfect', h.x, h.z, .35, 1.4); fx.decal('ring', h.x, h.z, { size: 1.6, color: TEAL, intensity: 2.6, life: .35 }); }
  if (h.tal('stepNova')) { smash(gx, gz, 3); fx.burst('shadowPuff', gx, .8, gz, { color: TEAL, scale: 1.4 }); fx.decal('ring', gx, gz, { size: 3.3, color: TEAL, intensity: 2.8, life: .32 }); halo('streak', 16, gx, .8, gz, .4, 11, .26, .12, 0, TEAL, 5, 1, 1, 2.2); fell += strike(h, foesIn(gx, gz, 3).filter(q => q !== g), { mul: S.mul * .6, element: 'shadow', skill: true, knock: 4, ox: gx, oz: gz, fx: 'swordHit', fxScale: .8, color: AQUA, sound: 'hit2', vol: .6 }).kills; }
  if (fell && h.leg('killfan')) later(h, .06, () => chase(h));   // 몇을 쓰러뜨려도 걸음 한 번에 부채 한 번
}
/** 표식이 표식 수만큼 꽃잎처럼 터진다. 걸음과 '다섯 번째 상처'가 함께 쓴다 */
function bloom(h, x, y, z, n, yaw, lamp = 1) {
  const fx = G.fx; snd('shatter', x, z, .5, 1.3); fx.shock(x, y, z, { radius: 1.6 + n * .4, strength: .4 + n * .1, life: .35 }); flashLight(x, y, z, TEAL, (18 + n * 9) * lamp, 5 + n, .28); fx.decal('ring', x, z, { size: 1 + n * .4, color: TEAL, intensity: 3, life: .35 });
  for (let i = 0; i < n; i++) { const a = yaw + i / n * 6.283, sx = Math.sin(a), sz = Math.cos(a); later(h, i * .022, () => { cutLine(x - sx * .3, y, z - sz * .3, x + sx * (1.5 + n * .22), y + rand(-.3, .8), z + sz * (1.5 + n * .22), i % 2 ? AQUA : TEAL, .16, .2); for (let j = 0; j < 4; j++) puff('shard', x, y, z, sx * rand(3, 8) + rand(-1, 1), rand(1, 5), sz * rand(3, 8) + rand(-1, 1), .45, .14, 0, AQUA, 4, -10, 1); }); }
}
/** '다섯 번째 상처': 표식 다섯이 차는 순간 저절로 터진다. 세기는 걸음의 폭발(표식마다 0.7, 치명타)에 FIFTH를 곱한다(1이면 전체 피해가 40%까지 늘었다). k: 이번 프레임의 몇 번째인가. 떼로 터지면 뒤엣것은 가볍게 그린다 */
const FIFTH = .5;
function fifth(h, f, k) {
  const x = f.x, z = f.z, y = Math.min(f.h ?? 1.8, 2.8) * .55, a0 = rand(6.283); delete f.st.mark;
  if (k < 2) bloom(h, x, y, z, 5, a0, .45); else for (let i = 0; i < 5; i++) { const a = a0 + i * 1.2566, s = Math.sin(a), c = Math.cos(a); cutLine(x, y, z, x + s * 2, y + .3, z + c * 2, i % 2 ? AQUA : TEAL, .14, .2); }
  puff('ring', x, y, z, 0, 0, 0, .3, .5, 3.4, VIO, 3.4, 0, 0); puff('flare', x, y, z, 0, 0, 0, .18, 1.2, .2, AQUA, 4, 0, 0); if (k < 2) snd('stab', x, z, .5, 1.25);
  strike(h, [f], { sneak: true, noProc: true, mul: 5 * .7 * FIFTH, element: 'shadow', skill: true, crit: true, knock: 3, fx: 'swordHit', fxScale: .55, color: AQUA, stop: k ? 0 : .04, shake: .3, sound: k ? null : 'crit', vol: .6 });
}
/** 분신: 2초 동안 적을 끌어들이고 터진다. 적은 G.lure {x,z,until}를 쫓는다(foes.js) */
export function clone(h, S, x, z, yaw) {
  const fx = G.fx, dec = fx.decal('rune', x, z, { size: 1.5, color: TEAL, intensity: 1.6, life: 2 }), me = { x, z, until: G.time + 2 }; let g = 0; G.lure = me;
  h.add({ t: 0, up(dt) {
    this.t += dt; if ((g -= dt) <= 0) { g = .11; h.rig.ghostAt ? h.rig.ghostAt(x, z, yaw, TEAL, .42) : fx.burst('shadowPuff', x, 1, z, { color: NIGHT, scale: .5 }); }
    for (let i = 0; i < 2; i++) { const a = G.time * 7 + i * 3.14, y = rand(.1, 1.8); puff('glow', x + Math.sin(a + y * 2) * .38, y, z + Math.cos(a + y * 2) * .38, 0, .6, 0, .3, .24, .04, i ? VIO : TEAL, 3.4); }
    if (dt > 0) for (const f of G.foes) { if (!live(f) || f.boss) continue; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d < 5 && d > .9) { const v = 13 * dt / Math.sqrt(f.mass || 1); f.vx += dx / d * v; f.vz += dz / d * v; } }
    if (this.t < 2) return false; smash(x, z, 3); snd('boom', x, z, .6, 1.3); snd('shadow', x, z, .7, .7); G.shake(.35); fx.burst('explosion', x, 1, z, { color: TEAL, scale: .9 }); fx.burst('shadowPuff', x, 1, z, { color: NIGHT, scale: 1.6 }); fx.decal('ring', x, z, { size: 3.2, color: TEAL, intensity: 3, life: .35 }); fx.shock(x, 1, z, { radius: 3.5, strength: .7, life: .35 }); flashLight(x, 1.3, z, TEAL, 40, 8, .3);
    strike(h, foesIn(x, z, 3), { sneak: true, mul: S.mul * .8, element: 'shadow', skill: true, knock: 6, ox: x, oz: z, stop: .03, fx: 'swordHit', color: AQUA, sound: 'hit2' }); return true;
  }, end() { dec?.kill(); if (G.lure === me) G.lure = null; } });
}

// ── 연막탄 ──
function smoke(h, aim) {
  const S = h.C.skills[3]; let x, z;
  if (aim) { const d = S.range * clamp(aim.k ?? 1, 0, 1); x = h.x + Math.sin(aim.yaw) * d; z = h.z + Math.cos(aim.yaw) * d; }
  else { const f = pickFoe(h, S.radius + 2.5); if (f) { const d = Math.hypot(f.x - h.x, f.z - h.z) || 1, k = Math.min(d * .6, S.radius - 1.1) / d; x = h.x + (f.x - h.x) * k; z = h.z + (f.z - h.z) * k; } else if (bestSpot(h, S.range, S.radius, O)) { x = O.x; z = O.z; } else { x = h.x; z = h.z; } }
  const p = landing(h, x, z); x = p.x; z = p.z; const d = Math.hypot(x - h.x, z - h.z); if (d > .5) h.yaw = yawTo(h.x, h.z, x, z);
  h.start({ id: 'smoke', clip: 'toss', dur: .42, slot: 3, cancelSkill: .24, cancelDodge: .18, cancelAtk: .26, cancelMove: .26, move: .55, turn: false, ev: [[.176, () => {
    const o = hand(h, 'R'), x0 = o.x, y0 = o.y, z0 = o.z, b = G.fx.prop('bomb', { color: TEAL, scale: 1 }), T = .16 + d * .03; snd('swing', h.x, h.z, .5, 1.2);
    during(h, T, k => { const px = lerp(x0, x, k), pz = lerp(z0, z, k), py = lerp(y0, .15, k) + Math.sin(k * Math.PI) * (.4 + d * .16); b?.set(px, py, pz, k * 9, k * 12); puff('glow', px, py, pz, 0, .4, 0, .2, .2, .03, TEAL, 4); }, () => cloud(h, S, x, z), () => b?.kill());
  }]] });
}
/** '안개 외투': 따라다니는 연막은 한 번에 하나. 가만히 숨어 있으면 MIST초마다 GAP초쯤 모습이 드러난다(은신이 끝없이 이어지지 않게 h.mistT로 잰다). 치고 빠지는 동안에는 걸리지 않는다 */
const MIST = 4.7, GAP = 2.3, MV = { x: 0, z: 0, intensity: 1 };
function cloud(h, S, x, z) {
  const fx = G.fx, blast = h.tal('smokeBlast'), T = h.tal('smokeLong') ? 9 : 4.5, R = S.radius, mist = h.leg('mistcloak'); let tick = 0, re = 0, heal = 0, in0 = false, vx = 0, vz = 0, thin = 1; if (h.mist) h.mist.over = true; smash(x, z, R); snd('smoke', x, z); flashLight(x, 1, z, TEAL, 24, 8, .25); fx.decal('ring', x, z, { size: R, color: TEAL, intensity: 2.6, life: .35 });
  if (blast) { snd('boom', x, z, .8); G.shake(.55); fx.burst('explosion', x, .6, z, { color: '#ffb04a', scale: 1.2 }); fx.shock(x, .8, z, { radius: 4.5, strength: .8, life: .4 }); fx.decal('scorch', x, z, { size: R * .8, life: 5 }); flashLight(x, 1.5, z, '#ffb04a', 60, 11, .35); }
  strike(h, foesIn(x, z, R), { sneak: true, mul: S.mul + (blast ? 1.8 : 0), element: blast ? 'fire' : 'shadow', skill: true, knock: blast ? 7 : 1.5, ox: x, oz: z, stop: blast ? .05 : .02, sound: blast ? 'hitHeavy' : 'hit2', vol: .6 });
  const edge = fx.decal('smoke', x, z, { size: R * 1.12, color: '#5f9a95', intensity: 1, life: T }), rim = fx.decal('range', x, z, { size: R, color: TEAL, intensity: 1.1 });
  halo('smoke', 12, x, .5, z, .4, 6.5, 1, .9, 2.2, '#4a7a76', 1, .4, 2.6);
  const me = h.add({ t: 0, over: false, up(dt) {
    this.t += dt; if (this.t >= T || this.over) return true;
    if (mist && dt > 0) { // 던진 자리에서 스르르 흘러와 영웅을 감싼다. 걸으면 한 걸음 뒤에서 따라온다
      const k = h.dead ? 0 : 1 - Math.exp(-6.5 * smooth(.05, .6, this.t) * dt), dx = (h.x - x) * k, dz = (h.z - z) * k; x += dx; z += dz; vx = dx / dt; vz = dz / dt; thin += ((h.mistOut > 0 ? .3 : 1) - thin) * (1 - Math.exp(-7 * dt)); MV.x = x; MV.z = z; MV.intensity = 1.1 * thin; rim?.set(MV); MV.intensity = .55 + .45 * thin; edge?.set(MV);
      for (let q = dt * 15 * (.4 + .6 * thin); q > 0; q--) { if (q < 1 && Math.random() > q) break; const a = rand(6.283), r = R * Math.sqrt(Math.random()) * .95; puff('smoke', x + Math.sin(a) * r, rand(.2, .8), z + Math.cos(a) * r, vx * .8 + Math.cos(a) * .7, .25, vz * .8 - Math.sin(a) * .7, rand(1, 1.5), .9, 2.1, '#3d6763', 1, 0, .5, 0); }
    }
    const inn = !h.dead && Math.hypot(h.x - x, h.z - z) < R;
    if (!mist && (re -= dt) <= 0) { re = 3.4; if (T - this.t > .8) fx.burst('smokeCloud', x, .3, z, { color: '#3d6360', scale: R / 3.7 }); }
    if (!mist && Math.random() < dt * 7) { const a = rand(6.283), r = R * Math.sqrt(Math.random()); puff('smoke', x + Math.sin(a) * r, rand(.2, .9), z + Math.cos(a) * r, Math.cos(a) * .7, .25, -Math.sin(a) * .7, 1.5, .8, 1.9, '#3d6763', 1, 0, .6, 0); } if (Math.random() < dt * 8) { const a = rand(6.283); puff('glow', x + Math.sin(a) * R * .95, .2, z + Math.cos(a) * R * .95, Math.cos(a), rand(.4, 1.1), -Math.sin(a), .9, .12, .02, TEAL, 3.5, 0, .5); }
    if ((tick -= dt) <= 0) { tick = .2; for (const f of foesIn(x, z, R)) addStatus(f, 'blind', .5); }
    if (inn && h.lock <= 0 && !(mist && h.mistOut > 0)) { h.mistIn = mist; if (!(h.stealth > 0)) { snd('shadow', h.x, h.z, .5, 1.3); fx.burst('shadowPuff', h.x, 1, h.z, { color: NIGHT, scale: .7 }); } h.stealth = Math.max(h.stealth, in0 ? .3 : .4); }
    if (inn && h.tal('smokeHeal') && !(mist && h.mistOut > 0)) { heal += h.stats.maxHp * (mist ? .02 : .04) * dt; /* 따라다니는 연막은 거의 늘 안에 있으므로 회복이 절반 */ if (heal >= 1) { healHero(heal, true); heal = 0; } if (Math.random() < dt * 9) puff('glow', h.x + rand(-.4, .4), rand(.2, 1), h.z + rand(-.4, .4), 0, 1.4, 0, .6, .13, .02, '#7dff9a', 4); }
    in0 = inn; return false;
  }, end() { edge?.kill(); rim?.kill(); if (h.mist === this) h.mist = null; } }); h.mist = mist ? me : null;
}

// ── 무영난무 ── 0.28초 모습을 감춤 → 14번 베기(점점 빨라짐) → 멈춤 → 한꺼번에 터지는 선들
function dance(h) {
  const S = h.C.skills[4], N = 14, fx = G.fx, ox = h.x, oz = h.z, T0 = .28, lines = []; const times = []; let t = T0; for (let i = 0; i < N; i++) { times.push(t); t += .125 - i * .0035; } const TE = t + .16, dur = TE + .42; let last = null, back = false; const focus = { x: ox, z: oz }; h.focus = focus;   // 순간이동하는 동안 카메라는 제자리에서 천천히 따라간다
  h.zoomTo(1.12, dur + .2); snd('shadow', ox, oz, 1, .7); snd('castDark', ox, oz, .5, 1.3); G.slowmo(.45, .22); h.rig.afterimage(TEAL, .7); h.inv = Math.max(h.inv, .5);
  const dome = fx.decal('rune', ox, oz, { size: S.range * .6, color: TEAL, intensity: .5, fadeIn: .2, life: dur }); halo('streak', 26, ox, .8, oz, 6, -20, .28, .13, .02, TEAL, 5, .3, 0, 2.6); halo('smoke', 14, ox, .4, oz, 1, 7, 1, .9, 2.2, '#123b3d', 1, .4, 2.5);
  const slashAt = i => {
    let f = null, bs = 1e9; for (const g of G.foes) { if (!live(g) || Math.hypot(g.x - ox, g.z - oz) > S.range + g.r) continue; if (G.level && !G.level.los(h.x, h.z, g.x, g.z) && !G.level.los(ox, oz, g.x, g.z)) continue; const s = Math.random() * 3 + (g === last ? 5 : 0) + Math.hypot(g.x - h.x, g.z - h.z) * .12 - (g.boss ? 1 : 0); if (s < bs) { bs = s; f = g; } }
    const x0 = h.x, z0 = h.z, a = rand(6.283); let x, z; last = f;
    if (f) { const q = a, d = f.r + 1; x = f.x + Math.sin(q) * d; z = f.z + Math.cos(q) * d; const c = G.level?.clamp(x, z, f.x, f.z, h.r); if (c && Number.isFinite(c.x)) { x = c.x; z = c.z; } } else { const p = G.level?.clamp(ox + Math.sin(a) * 4.5, oz + Math.cos(a) * 4.5, ox, oz, h.r); x = p ? p.x : ox + Math.sin(a) * 4.5; z = p ? p.z : oz + Math.cos(a) * 4.5; }
    if (!Number.isFinite(x) || !Number.isFinite(z)) { x = x0; z = z0; } h.setPos(x, z); h.yaw = f ? yawTo(x, z, f.x, f.z) : a + Math.PI; const cx = f ? f.x : (x + x0) / 2, cz = f ? f.z : (z + z0) / 2, s = Math.sin(h.yaw), c = Math.cos(h.yaw), y = rand(.7, 1.5), col = i % 3 === 2 ? VIO : i % 3 ? TEAL : WHITE;
    h.rig.play('rush', { dur: .12 }); h.rig.afterimage(i % 2 ? TEAL : VIO, .34); const L = 2.6; lines.push([cx - s * L, y + rand(-.5, .5), cz - c * L, cx + s * L, y + rand(-.5, .5), cz + c * L]);
    cutLine(x0, 1, z0, x, 1, z, VIO, .14, .13); cutLine(cx - s * L, y - .3, cz - c * L, cx + s * L, y + .3, cz + c * L, col, .17, .2); fx.slash({ x: cx - s * .9, y, z: cz - c * .9, yaw: h.yaw, radius: 2.4, arc: 2.6, tilt: rand(-1, 1), reverse: i % 2 === 0, color: i % 2 ? TEAL : VIO, color2: WHITE, dur: .17, width: .8, intensity: 4.4 });
    snd(i % 2 ? 'swing' : 'swing2', x, z, .6, 1.3 + i * .035); if (i % 3 === 0) snd('sword', x, z, .4, 1.3); smash(cx, cz, 1.5); G.shake(.14);
    if (f) strike(h, [f], { mul: S.mul, element: 'shadow', skill: true, knock: .6, fx: 'swordHit', fxScale: .85, color: AQUA, stop: .014, sound: i % 2 ? 'hit2' : 'hit', vol: .6 });
    const side = f ? foesIn(cx, cz, 2.2).filter(g => g !== f && live(g)) : []; if (side.length) strike(h, side, { mul: S.mul * .35, element: 'shadow', skill: true, noProc: true, minor: true, knock: .3, sound: null, fx: 'swordHit', fxScale: .5, color: VIO });   // 벤 자리 옆의 적도 스친다
  };
  const ev = times.map((q, i) => [q, () => slashAt(i)]);
  ev.push([T0 + .02 - .24, () => { fx.burst('shadowPuff', h.x, 1, h.z, { color: NIGHT, scale: 1.5 }); }]);
  ev.push([TE, () => { // 칼을 거두는 순간 남은 선들이 한꺼번에 터진다
    back = true; strike(h, foesIn(ox, oz, S.range * .85).filter(live), { mul: S.mul * 1.3, element: 'shadow', skill: true, noProc: true, knock: 3, ox, oz, sound: 'hitHeavy', vol: .6, fx: 'swordHit', fxScale: .9, color: AQUA }); h.rig.play('atk4', { dur: .42 }); snd('stab', h.x, h.z, .9, .8); snd('shatter', h.x, h.z, .7, 1.1); snd('perfect', h.x, h.z, .4, .8); G.hitstop(.1); G.slowmo(.4, .28); G.shake(.95); G.input?.vibrate?.(70); fx.shock(h.x, 1, h.z, { radius: 10, strength: 1.2, life: .6 }); flashLight(ox, 2.4, oz, TEAL, 110, 18, .6);
    for (const l of lines) { cutLine(l[0], l[1], l[2], l[3], l[4], l[5], WHITE, .12, .3); puff('flare', (l[0] + l[3]) / 2, (l[1] + l[4]) / 2, (l[2] + l[5]) / 2, 0, 0, 0, .22, 1.8, .1, TEAL, 6); for (let j = 0; j < 3; j++) { const k = Math.random(); puff('shard', lerp(l[0], l[3], k), lerp(l[1], l[4], k), lerp(l[2], l[5], k), rand(-3, 3), rand(1, 5), rand(-3, 3), .6, .15, 0, AQUA, 4, -9, 1); } }
    fx.decal('ring', ox, oz, { size: S.range * .85, color: TEAL, intensity: 3.2, life: .5 }); fx.decal('ring', ox, oz, { size: S.range * .6, color: VIO, intensity: 2.4, life: .7 }); for (let i = 0; i < 20; i++) puff('feather', ox + rand(-4, 4), rand(1.5, 4), oz + rand(-4, 4), rand(-.6, .6), rand(-.7, -.2), rand(-.6, .6), rand(1.2, 2.2), .26, .2, i % 3 ? NIGHT : TEAL, 1.6, 0, .4, 0);
  }]);
  ev.sort((a, b) => a[0] - b[0]);
  h.start({ id: 'dance', clip: 'channel', noClip: true, dur, slot: 4, cancelSkill: TE + .16, cancelDodge: TE + .12, cancelAtk: TE + .18, cancelMove: TE + .2, move: 0, turn: false, ev, alpha: a => back ? 1 : a.t < T0 ? Math.max(.12, 1 - a.t / T0) : .62, up(a, dt) { h.inv = Math.max(h.inv, .22); const k = 1 - Math.exp(-(back ? 9 : 2.2) * dt); focus.x += (h.x - focus.x) * k; focus.z += (h.z - focus.z) * k; }, end() { dome?.kill(); if (h.focus === focus) h.focus = null; } });
}

// ── 회피: 공중제비 ──
const dodge = {
  clip: 'dodge', cancel: .26, ease: 1.7, sound: 'dodge', hop: .75,
  begin(h) { h.rig.afterimage(TEAL, .34); G.fx.burst('shadowPuff', h.x, .6, h.z, { color: NIGHT, scale: .55 }); snd('swing', h.x, h.z, .3, 1.7); },
  up(h, a, dt) { if ((a.g = (a.g || 0) - dt) <= 0 && a.t < .3) { a.g = .055; a.odd = !a.odd; h.rig.afterimage(a.odd ? TEAL : VIO, .22); puff('smoke', h.x, .4, h.z, 0, .3, 0, .5, .4, 1, '#173f41', 1, 0, 1, 0); } },
  end(h) { snd('step', h.x, h.z, .5, 1.2); },
};

export const rogue = {
  color: TEAL, trail: TEAL, atk, atkFx: knifeRig, skills: [null, fan, step, smoke, dance], dodge, reach: 2.2, seek: 5.4, step: .28,
  charges: h => [1, 1, h.tal('step2') ? 2 : 1, 1, 1], costOf: (h, i) => h.C.skills[i].cost, cdOf: (h, i) => h.C.skills[i].cd - (i === 3 && h.tal('smokeLong') ? 3 : 0),
  aim: { 1: { kind: 'cone', arc: h => h.tal('fan12') ? .75 : .53 }, 2: { kind: 'foe' }, 3: { kind: 'circle' } },
  hurt() {},
  tick(h, dt) {
    if (h.lock > 0) h.lock -= dt; if (dt <= 0) return; if (h.mistOut > 0) h.mistOut -= dt;
    if (h.mistIn && h.stealth > 0) { if ((h.mistT = (h.mistT || 0) + dt) >= MIST) { h.mistT = 0; h.mistOut = GAP; } } else if (h.mistT > 0) h.mistT = Math.max(0, h.mistT - dt * MIST / 2); h.mistIn = false;
    const five = h.leg('fifthmark'); let k = 0;
    for (const f of G.foes) { const m = f.st?.mark; if (!m || !live(f)) continue; if (five && m.n >= 5 && !f.invuln) { fifth(h, f, k++); continue; } const y = (f.h ?? 1.8) + .32; for (let i = 0; i < m.n; i++) { const a = G.time * 3 + i / m.n * 6.283; puff('glow', f.x + Math.sin(a) * .34, y, f.z + Math.cos(a) * .34, 0, 0, 0, .12, .2, .06, m.n >= (five ? 4 : 5) ? WHITE : TEAL, 5, 0, 0); } }
  },
  reset(h) { h.lock = h.mistT = h.mistOut = 0; h.mistIn = false; h.mist = null; },
};
