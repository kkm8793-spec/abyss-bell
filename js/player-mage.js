// 원소술사: 원소 화살 3연발, 유성, 연쇄 번개, 서릿발, 별의 종말, 점멸
import { G, V, clamp, rand, wrap, yawTo } from './core.js';
import { addStatus, foesIn } from './combat.js';
import { bestSpot, cutLine, during, flashLight, halo, landing, later, live, pickFoe, propFx, puff, shoot, smash, snd, star as sparkle, strike } from './player-common.js';

const FIRE = '#ff8a2a', FLAME = '#ff5a12', GOLD = '#ffd98a', ICE = '#8fe2ff', DEEPICE = '#3f9dff', LIGHT = '#b48cff', PALE = '#e9dcff', ARC = '#5aa8ff', WHITE = '#ffffff';
const EL = ['fire', 'ice', 'light'], ECOL = { fire: FIRE, ice: ICE, light: LIGHT, star: ARC };
const O = { x: 0, z: 0 }, TIP = V();
/** 지팡이 끝(그림이 아직 없거나 값이 이상하면 몸 앞) */
function staff(h) { const o = TIP; h.rig.tip(o); if (!Number.isFinite(o.x) || Math.hypot(o.x - h.x, o.z - h.z) > 3) { o.x = h.x + Math.sin(h.yaw) * .8; o.y = 1.5; o.z = h.z + Math.cos(h.yaw) * .8; } return o; }
/** 공명: 4초 안에 다른 원소로 스킬을 쓰면 1중첩(최대 5). 화살은 이어 주기만 한다 */
export function resonate(h, el) {
  const b = h.buff; if (h.lastEl && h.lastEl !== el && h.elT > 0) { const n = Math.min(5, (b.resonance || 0) + 1); if (n > (b.resonance || 0)) { b.resonance = n; snd('orbHit', h.x, h.z, .35, .9 + n * .12); halo('glow', 6 + n * 2, h.x, 1, h.z, 1.3, -2.4, .4, .16, .03, ECOL[el], 5, .6, 0); } }
  h.lastEl = el; h.elT = 4; h.resT = 5;
}

// ── 원소 화살 ──
function bolt(h, a, i) {
  const S = h.C.skills[0], y = h.yaw, n = i === 2 ? 3 : 1, o = staff(h), f = a.target && live(a.target) ? a.target : null; h.elT = Math.max(h.elT, 4); if (h.buff.resonance) h.resT = Math.max(h.resT, 2.5);
  for (let j = 0; j < n; j++) { const el = EL[(h.boltN = (h.boltN || 0) + 1) % 3]; one(h, S, o.x, o.z, y + (n > 1 ? (j - 1) * .24 : 0), el, n > 1 && j !== 1 ? null : f, n > 1); }
  const c = ECOL[EL[h.boltN % 3]]; G.fx.burst('arcane', o.x, o.y, o.z, { color: c, scale: n > 1 ? .75 : .45, dirX: Math.sin(y), dirZ: Math.cos(y) }); puff('flare', o.x, o.y, o.z, 0, 0, 0, .14, n > 1 ? 1.7 : 1.1, .1, c, 6, 0, 0); if (n > 1) { flashLight(o.x, 1.5, o.z, c, 18, 6, .16); h.push(-Math.sin(y) * 1.6, -Math.cos(y) * 1.6); }
}
function one(h, S, x, z, yaw, el, target, tri) {
  const c = ECOL[el], fx = G.fx; let lt = 0; snd(el === 'fire' ? 'boltFire' : el === 'ice' ? 'boltIce' : 'boltLight', x, z, tri ? .5 : .75);
  shoot(h, { x, z, y: 1.2, yaw, speed: el === 'light' ? 25 : 20, range: S.range, r: .34, prop: el === 'fire' ? 'firebolt' : el === 'ice' ? 'icebolt' : 'orb', propOpt: { color: c, scale: el === 'light' ? .55 : 1 }, homing: target ? 5 : 2.6, target, seekR: 4.5,
    onHit(f, p) {
      const r = strike(h, [f], { mul: S.mul, element: el, knock: 1.6, dirX: Math.sin(p.yaw), dirZ: Math.cos(p.yaw), stop: tri ? 0 : .025, shake: .07, sound: 'orbHit', vol: .55 }); if (r.n) { h.gain(tri ? 3 : 4); if (!f.dead) { if (el === 'ice') addStatus(f, 'chill', 1.2, { slow: .65 }); } }
      pop(p.x, p.y, p.z, el, Math.sin(p.yaw), Math.cos(p.yaw)); return true;
    },
    onEnd: (px, py, pz) => pop(px, py, pz, el, 0, 0),
    trail(px, py, pz, dt) {
      if (el === 'fire') { for (let i = 0; i < 2; i++) puff('flame', px + rand(-.07, .07), py + rand(-.07, .07), pz + rand(-.07, .07), rand(-.4, .4), rand(0, .8), rand(-.4, .4), rand(.18, .34), .46, .04, i ? FLAME : FIRE, 3, 0, 1); }
      else if (el === 'ice') { puff('glow', px, py, pz, 0, 0, 0, .26, .36, .02, ICE, 3, 0, 1); puff('shard', px + rand(-.1, .1), py, pz + rand(-.1, .1), rand(-.8, .8), rand(-.3, .9), rand(-.8, .8), .4, .09, 0, WHITE, 3, -3, 1); }
      else { puff('glow', px, py, pz, 0, 0, 0, .14, .42, .05, LIGHT, 4, 0, 1); if ((lt -= dt) <= 0) { lt = .035; const s = Math.sin(yaw), k = Math.cos(yaw); fx.lightning({ x: px - s * 1.4, y: py + rand(-.15, .15), z: pz - k * 1.4 }, { x: px, y: py, z: pz }, { color: LIGHT, width: .07, life: .1, jag: .35, branches: 0 }); } }
    } });
}
function pop(x, y, z, el, dx, dz) { const fx = G.fx; if (el === 'fire') fx.burst('fireImpact', x, y, z, { color: FIRE, scale: .6, dirX: dx, dirZ: dz }); else if (el === 'ice') fx.burst('iceShatter', x, y, z, { color: ICE, scale: .5, dirX: dx, dirZ: dz }); else fx.burst('lightHit', x, y, z, { color: LIGHT, scale: .7, dirX: dx, dirZ: dz }); }
const cue = (h, i) => { const o = staff(h), c = ECOL[EL[((h.boltN || 0) + 1) % 3]]; for (let j = 0; j < 4; j++) { const a = rand(6.28); puff('glow', o.x + Math.sin(a) * .5, o.y + rand(-.3, .3), o.z + Math.cos(a) * .5, -Math.sin(a) * 4, 0, -Math.cos(a) * 4, .12, .16, .04, c, 4, 0, 0); } if (i === 2) snd('swing', h.x, h.z, .35, 1.3); };
const atk = [
  { clip: 'atk1', dur: .4, hit: .35, cancel: .5, next: .82, lunge: 0, step: 0, move: .62, arc: cue, fn: bolt },
  { clip: 'atk2', dur: .4, hit: .35, cancel: .5, next: .82, lunge: 0, step: 0, move: .62, arc: cue, fn: bolt },
  { clip: 'atk3', dur: .54, hit: .42, cancel: .55, next: .92, lunge: 0, step: 0, move: .45, arc: cue, fn: bolt },
];

const spot = (h, aim, S, back = .55) => {
  if (aim) { const d = S.range * clamp(aim.k ?? 1, .05, 1); O.x = h.x + Math.sin(aim.yaw) * d; O.z = h.z + Math.cos(aim.yaw) * d; }
  else if (!bestSpot(h, S.ult ? 7.5 : S.range, S.radius, O)) { const y = h.stickOn ? h.stickYaw : h.yaw; O.x = h.x + Math.sin(y) * S.range * back; O.z = h.z + Math.cos(y) * S.range * back; }
  const p = landing(h, O.x, O.z); if (Math.hypot(p.x - h.x, p.z - h.z) > .3) h.yaw = yawTo(h.x, h.z, p.x, p.z); return p;
};

// ── 유성 ──
function meteor(h, aim) {
  const S = h.C.skills[1], p = spot(h, aim, S), x = p.x, z = p.z, fast = h.tal('meteorFast'); resonate(h, 'fire'); snd('boltFire', h.x, h.z, .7, .7);
  const sigil = G.fx.decal('rune', x, z, { size: S.radius, color: ARC, intensity: 1.05, fadeIn: .1 }); let let1 = false; h.weaponTrail(FIRE, .5, .25, 3);
  h.start({ id: 'meteor', clip: 'castUp', dur: .5, slot: 1, cancelSkill: .27, cancelDodge: .23, cancelAtk: .32, cancelMove: .34, move: .3, turn: false,
    ev: [[.225, () => {
      let1 = true; const o = staff(h); G.fx.burst('arcane', o.x, o.y, o.z, { color: FIRE, scale: .9 }); puff('flare', o.x, o.y, o.z, 0, 0, 0, .2, 2, .1, GOLD, 7); cutLine(o.x, o.y, o.z, o.x + 1.4, 12, o.z - 1.4, GOLD, .1, .2);
      drop(h, x, z, S.radius, S.mul, 1.35, fast ? .3 : .62, sigil, true);
      if (h.tal('meteor3')) for (let i = 0; i < 2; i++) { const a = rand(6.283), q = landing(h, x + Math.sin(a + i * 2.6) * 2.7, z + Math.cos(a + i * 2.6) * 2.7), qx = q.x, qz = q.z; later(h, .2 + i * .17, () => drop(h, qx, qz, 2, S.mul * .45, .75, fast ? .3 : .5, G.fx.decal('rune', qx, qz, { size: 2, color: ARC, intensity: .9 }), false)); }
    }]], end() { if (!let1) sigil?.kill(); } });
}
function drop(h, x, z, R, mul, sc, t, sigil, main) {
  const fx = G.fx, X = 7.5, Y = 17, Z = -5; snd('meteorFall', x, z, main ? .9 : .5, main ? 1 : 1.25); const light = main ? fx.light(x, 4, z, { color: FIRE, intensity: 20, dist: 12 }) : null;
  const p = fx.prop('meteor', { color: FIRE, scale: sc });
  during(h, t, (k, dt) => {
    const q = 1 - k * k * .55 - k * .45, px = x + X * q, py = .4 + Y * q, pz = z + Z * q; p?.set(px, py, pz, k * 7, k * 5); light?.set(x + X * q * .5, 2 + Y * q * .3, z + Z * q * .5);
    for (let i = 0; i < (main ? 5 : 3); i++) puff('flame', px + rand(-.35, .35) * sc, py + rand(-.35, .35) * sc, pz + rand(-.35, .35) * sc, X * .35 + rand(-1, 1), Y * .25, Z * .35 + rand(-1, 1), rand(.25, .5), rand(.8, 1.5) * sc, .1, i % 2 ? FLAME : GOLD, 3.2, 0, 1);
    puff('smoke', px, py, pz, rand(-.5, .5), 1, rand(-.5, .5), .7, .8 * sc, 2 * sc, '#3a2a26', 1, 0, 1, 0); puff('streak', px + rand(-.6, .6), py, pz + rand(-.6, .6), X * .6, Y * .6, Z * .6, .22, .12, 0, GOLD, 5, 0, 0, 1, 2.4);
  }, () => {
    smash(x, z, R); snd('boom', x, z, main ? 1 : .55, main ? .95 : 1.25); G.shake(main ? .9 : .4); if (main) { snd('slam', x, z, .5, .9); G.input?.vibrate?.(35); }
    fx.burst('explosion', x, .5, z, { color: FIRE, scale: R / 2.6 }); fx.burst('fireImpact', x, .4, z, { color: GOLD, scale: R / 3 }); flashLight(x, 1.8, z, FIRE, main ? 50 : 24, R * 3.6, .5);
    fx.decal('scorch', x, z, { size: R * .95, life: 7 }); fx.decal('ring', x, z, { size: R * 1.35, color: '#ffa050', intensity: 1.8, life: .34 }); fx.decal('crack', x, z, { size: R * .8, yaw: rand(6), color: FLAME, intensity: 3, life: 3 });
    halo('streak', main ? 20 : 10, x, .3, z, .4, 9, .5, .14, 0, GOLD, 6, 8, 1.2, 1.8, -20); halo('shard', main ? 10 : 5, x, .3, z, .3, 5, .8, .2, .05, '#4a3a34', .7, 8, 1, 0, -18);
    strike(h, foesIn(x, z, R), { mul, element: 'fire', skill: true, knock: main ? 7 : 4, ox: x, oz: z, stop: main ? .07 : .03, sound: 'hitHeavy', vol: .6, each: f => addStatus(f, 'burn', 3, { dps: h.stats.atk * .45 }) });
    if (main) lava(h, x, z); if (main && h.leg('stormcloud')) cloud(h, x, z);
  }, () => { p?.kill(); light?.kill(); sigil?.kill(); });
}
function lava(h, x, z) {
  const big = h.tal('meteorBurn'), R = big ? 3.3 : 2.3, T = big ? 6 : 3, fx = G.fx, lp = G.audio?.loop?.('fire'), d = fx.decal('fire', x, z, { size: R, color: FLAME, intensity: 1.7, life: T }); lp?.vol(.35); let tick = .5;
  h.add({ t: 0, up(dt) {
    this.t += dt; if ((tick -= dt) <= 0) { tick += .5; smash(x, z, R); strike(h, foesIn(x, z, R), { mul: .28, element: 'fire', skill: true, noProc: true, sound: null, each: f => addStatus(f, 'burn', 2, { dps: h.stats.atk * .3 }) }); }
    if (Math.random() < dt * (big ? 34 : 20)) { const a = rand(6.283), r = R * Math.sqrt(Math.random()) * .9; puff('flame', x + Math.sin(a) * r, .1, z + Math.cos(a) * r, 0, rand(1, 2.4), 0, rand(.35, .7), rand(.4, .9), .08, Math.random() < .5 ? FLAME : FIRE, 2.2, 0, .5); }
    return this.t >= T;
  }, end() { d?.kill(); lp?.stop(); } });
}
/** 먹구름 지팡이: 큰 유성이 떨어진 자리 위에 작은 비구름이 3초 떠서 0.5초마다 가까운 적 하나나 둘을 친다 */
function cloud(h, x, z) {
  const fx = G.fx, R = 4, Y = 3.3, T = 3, light = fx.light(x, Y - .8, z, { color: LIGHT, intensity: 7, dist: 7 }), shade = fx.decal('shadow', x, z, { size: 2, intensity: .55, fadeIn: .3 }); let tick = .4, mist = 0, spark = .15, a = null, b = null; snd('thunder', x, z, .35, .75);
  h.add({ t: 0, up(dt) {
    this.t += dt; const k = this.t / T;
    if ((mist -= dt) <= 0 && k < .86) { mist = .062; const q = rand(6.283), r = 1.05 * Math.sqrt(Math.random()), c = Math.random(); puff('smoke', x + Math.sin(q) * r, Y + rand(0, .45) - r * .25, z + Math.cos(q) * r, rand(-.2, .2), rand(-.05, .1), rand(-.2, .2), rand(.7, 1), rand(.75, 1), rand(1.2, 1.55), c < .45 ? '#4a4664' : c < .8 ? '#312f46' : '#625d80', 1.05, 0, .4, 0); }
    if (Math.random() < dt * 16) { const q = rand(6.283), r = rand(1.1); puff('streak', x + Math.sin(q) * r, Y - .5, z + Math.cos(q) * r, 0, -11, 0, .26, .05, .02, PALE, 2.2, 0, 0, 1, 2.4); }
    if ((spark -= dt) <= 0) { spark = rand(.12, .3); const q = rand(6.283), s = Math.sin(q), c = Math.cos(q); fx.lightning({ x: x - s, y: Y + rand(-.2, .2), z: z - c }, { x: x + s, y: Y + rand(-.2, .2), z: z + c }, { color: LIGHT, width: .05, life: .12, jag: .6, branches: 0 }); puff('glow', x + s * .4, Y, z + c * .4, 0, 0, 0, .14, 1.5, .9, LIGHT, 1.6, 0, 0); }
    if ((tick -= dt) <= 0) {
      tick += .5; let f = null, g = null, fs = 9, gs = 9;   // 방금 친 적은 뒤로 미루고 아무나 둘까지
      for (const e of G.foes) { if (!live(e) || Math.hypot(e.x - x, e.z - z) > R + e.r || G.level && !G.level.los(x, z, e.x, e.z)) continue; const s = Math.random() + (e === a || e === b ? 1 : 0); if (s < fs) { g = f; gs = fs; f = e; fs = s; } else if (s < gs) { g = e; gs = s; } }
      a = f; b = g; if (f) { flashLight(x, Y - 1, z, LIGHT, 30, 8, .18); puff('flare', x, Y - .1, z, 0, 0, 0, .13, 2.4, .5, PALE, 4, 0, 0); snd('zap', x, z, .5, rand(.8, .95)); hurl(h, x, Y - .25, z, f); if (g) hurl(h, x, Y - .25, z, g); }
    }
    return this.t >= T;
  }, end() { light?.kill(); shade?.kill(); } });
}
function hurl(h, x, y, z, f) {
  const fx = G.fx, ex = f.x, ez = f.z, ey = Math.min(f.h ?? 1.8, 2.6) * .5, p = { x: x + rand(-.6, .6), y, z: z + rand(-.6, .6) }, q = { x: ex, y: ey, z: ez };
  fx.lightning(p, q, { color: LIGHT, width: .2, life: .22, jag: .45, branches: 2 }); fx.lightning(p, q, { color: PALE, width: .07, life: .15, jag: .4, branches: 0 }); fx.burst('lightHit', ex, ey, ez, { color: LIGHT, scale: .65 }); smash(ex, ez, .9);
  strike(h, [f], { mul: .8, element: 'light', skill: true, noProc: true, knock: 1, ox: x, oz: z, shake: .08, sound: null });
}

// ── 연쇄 번개 ──
function chain(h, aim) {
  const S = h.C.skills[2]; let yaw = aim ? aim.yaw : null; if (yaw === null) { const f = h.stickOn ? pickFoe(h, S.range, h.stickYaw, .9) || pickFoe(h, S.range) : pickFoe(h, S.range, h.yaw, Math.PI, .8); yaw = f ? yawTo(h.x, h.z, f.x, f.z) : h.stickOn ? h.stickYaw : h.yaw; }
  h.yaw = yaw; resonate(h, 'light');
  h.start({ id: 'chain', clip: 'castFwd', dur: .42, slot: 2, cancelSkill: .2, cancelDodge: .165, cancelAtk: .26, cancelMove: .26, move: .45, turn: false, ev: [[.16, () => { arcs(h, S, yaw, 1); if (h.tal('chainEcho')) later(h, .4, () => { if (!h.dead) arcs(h, S, yaw, .999); }); }]] });
  const o = staff(h); halo('streak', 10, o.x, o.y, o.z, 1.1, -8, .14, .09, .02, LIGHT, 5, 0, 0, 1.6);
}
function arcs(h, S, yaw, k) {
  const fx = G.fx, max = h.tal('chain12') ? 12 : 6, used = new Set(), o = staff(h), sy = Math.sin(yaw), cy = Math.cos(yaw); let px = o.x, py = Math.min(1.9, Math.max(1, o.y)), pz = o.z;
  snd('zap', h.x, h.z, .9); snd('boltLight', h.x, h.z, .6, .8); G.shake(.22); puff('flare', px, py, pz, 0, 0, 0, .2, 2.2, .1, PALE, 8); flashLight(px, py, pz, LIGHT, 40, 9, .2);
  let f = pickFoe(h, S.range, yaw, .5, 6), hops = 0;
  if (!f) { const p = landing(h, h.x + sy * S.range, h.z + cy * S.range), ex = p.x, ez = p.z; jag(px, py, pz, ex, .6, ez, 1.2); fx.burst('lightHit', ex, .5, ez, { color: LIGHT, scale: 1 }); for (let i = 1; i <= 5; i++) smash(h.x + (ex - h.x) * i / 5, h.z + (ez - h.z) * i / 5, 1); return; }
  const hop = (tx, x0, y0, z0) => {
    if (!live(tx)) { const n = next(x0, z0); if (n) hop(n, x0, y0, z0); return; } used.add(tx); hops++; const x = tx.x, z = tx.z, y = Math.min(tx.h ?? 1.8, 2.8) * .55, frozen = !!tx.st?.freeze, d = Math.hypot(x - x0, z - z0) || 1;
    jag(x0, y0, z0, x, y, z, frozen ? 1.6 : 1); fx.burst('lightHit', x, y, z, { color: frozen ? '#d8f4ff' : LIGHT, scale: frozen ? 1.3 : .85 }); fx.lightning({ x: x + rand(-.4, .4), y: 0, z: z + rand(-.4, .4) }, { x, y: y * 1.8, z }, { color: PALE, width: .08, life: .16, jag: .3, branches: 1 }); smash(x, z, .9); if (hops % 3 === 1) flashLight(x, 1.4, z, LIGHT, 26, 7, .16);
    snd('zap', x, z, .45, 1 + hops * .07);
    strike(h, [tx], { mul: S.mul * k, element: 'light', skill: true, knock: 1.5, dirX: (x - x0) / d, dirZ: (z - z0) / d, stop: hops === 1 ? .045 : .012, shake: .12, sound: null, each: g => { if (h.tal('chainStun')) addStatus(g, 'stun', .7); } });
    if (frozen) fx.burst('iceShatter', x, y, z, { color: ICE, scale: .8 });
    if (hops < max) later(h, .045, () => { let n = next(x, z); if (n) return hop(n, x, y, z); for (const g of used) if ((n = next(g.x, g.z))) return hop(n, g.x, y, g.z); });
  };
  const next = (x, z) => { let b = null, bs = 5.6; for (const g of G.foes) { if (!live(g) || used.has(g)) continue; const d = Math.hypot(g.x - x, g.z - z) - g.r; if (d < bs && (!G.level || G.level.los(x, z, g.x, g.z))) { bs = d; b = g; } } return b; };
  hop(f, px, py, pz);
}
/** 굵은 번개: 넓은 보라 + 흰 심지 + 곁가지 */
function jag(x0, y0, z0, x1, y1, z1, k = 1) {
  const a = { x: x0, y: y0, z: z0 }, b = { x: x1, y: y1, z: z1 }, d = Math.hypot(x1 - x0, z1 - z0); G.fx.lightning(a, b, { color: LIGHT, width: .26 * k, life: .26, jag: .5, branches: 2 }); G.fx.lightning(a, b, { color: PALE, width: .09 * k, life: .18, jag: .42, branches: 1 });
  for (let i = 0, n = Math.min(8, Math.ceil(d)); i < n; i++) { const t = Math.random(); puff('streak', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, rand(-3, 3), rand(-2, 3), rand(-3, 3), .24, .07, 0, PALE, 5, -6, 1, 1, 1.4); }
}

// ── 서릿발 ──
function nova(h) {
  const S = h.C.skills[3]; resonate(h, 'ice'); snd('freeze', h.x, h.z, .5, 1.3); h.inv = Math.max(h.inv, .24); halo('glow', 18, h.x, .5, h.z, 3.2, -14, .22, .22, .04, ICE, 4, .4, 0); halo('smoke', 8, h.x, .3, h.z, 2.6, -7, .3, .5, .2, '#bfe6ff', 1, 0, 0);
  h.start({ id: 'nova', clip: 'nova', dur: .56, slot: 3, cancelSkill: .29, cancelDodge: .235, cancelAtk: .34, cancelMove: .34, move: .1, turn: false, ev: [[.224, () => {
    const x = h.x, z = h.z, fx = G.fx, R = S.range; smash(x, z, R); snd('nova', x, z); snd('freeze', x, z, .9); const struck = h.leg('icestrike') ? [] : null; G.shake(.55); G.input?.vibrate?.(30);
    fx.burst('iceBurst', x, .3, z, { color: DEEPICE, scale: .62 }); fx.shock(x, .5, z, { radius: R * 1.3, strength: .6, life: .42 }); flashLight(x, 1.6, z, ICE, 13, 12, .5); fx.decal('frost', x, z, { size: R * 1.05, color: ICE, intensity: 1.6, life: 4.5 }); fx.decal('ring', x, z, { size: R * 1.15, color: ICE, intensity: 1.1, life: .4 }); fx.decal('ring', x, z, { size: R * 1.2, color: DEEPICE, intensity: .8, life: .6 });
    halo('smoke', 16, x, .25, z, .8, 8, .8, .7, 1.8, '#8fc4e6', .4, .2, 2.2); halo('shard', 22, x, .3, z, .6, 9, .6, .16, 0, ICE, 4, 4, 1.4, 0, -12);
    // 바깥으로 번지며 솟는 얼음 기둥 두 겹
    const a0 = rand(6.28); for (let i = 0; i < 16; i++) { const outer = i >= 6, a = a0 + (outer ? (i - 6) / 10 : i / 6 + .08) * 6.283 + rand(-.1, .1), r = (outer ? 3.9 : 2) + rand(-.25, .25), sx = x + Math.sin(a) * r, sz = z + Math.cos(a) * r, sc = (outer ? 1.15 : .8) * rand(.8, 1.2); if (G.level?.blocked(sx, sz, .1)) continue; later(h, outer ? .07 : .015, () => propFx(h, 'icespike', { color: ICE, scale: sc }, rand(1.05, 1.35), (p, k) => { const up = Math.min(1, k * 11), dn = k > .88 ? (k - .88) / .12 : 0; p.set(sx, -1.2 * sc * (1 - up) - dn * .8, sz, a, .38); p.alpha(1 - dn); }, () => { if (Math.random() < .5) fx.burst('iceShatter', sx, .5, sz, { color: ICE, scale: .4 }); })); }
    later(h, 1.05, () => snd('shatter', x, z, .5, 1.15));
    strike(h, foesIn(x, z, R), { mul: S.mul, element: 'ice', skill: true, knock: 2.5, ox: x, oz: z, stop: .06, sound: 'hit2', vol: .5, each: f => { addStatus(f, 'freeze', 2); addStatus(f, 'chill', 3.5, { slow: .55 }); struck?.push(f); } });
    if (struck) skyfall(h, x, z, struck);
    if (h.tal('novaShield')) { h.shield = Math.max(h.shield, h.stats.maxHp * .25); h.shieldT = 8; fx.burst('shield', x, 1, z, { color: ICE, scale: 1.1 }); }
    if (h.tal('novaSpike')) for (let i = 0; i < 12; i++) { const yw = a0 + i / 12 * 6.283, s = Math.sin(yw), c = Math.cos(yw); later(h, .1, () => shoot(h, { x: x + s, z: z + c, y: .8, yaw: yw, speed: 17, range: 8.5, r: .4, pierce: true, prop: 'icebolt', propOpt: { color: ICE }, scale: 1.4, onHit: f => { strike(h, [f], { mul: S.mul * .5, element: 'ice', skill: true, knock: 2, dirX: s, dirZ: c, fx: 'iceShatter', fxScale: .5, vol: .4 }); return false; }, trail: (px, py, pz) => puff('glow', px, py, pz, 0, 0, 0, .26, .3, .02, ICE, 3), onEnd: (px, py, pz) => fx.burst('iceShatter', px, py, pz, { color: ICE, scale: .45 }) })); }
  }]] });
}
/** 얼음에 내린 벼락: 서릿발에 맞은 적(L)을 한 바퀴 돌며 차례로 친다. 얼음을 버틴 보스도 맞는다 */
function skyfall(h, x, z, L) {
  if (!L.length) return; const y0 = h.yaw, turn = f => { const a = wrap(Math.atan2(f.x - x, f.z - z) - y0); return a < 0 ? a + 6.283 : a; }, gap = Math.min(.09, .72 / L.length);
  L.sort((a, b) => turn(a) - turn(b)); L.forEach((f, i) => later(h, .16 + i * gap, () => {
    if (!live(f)) return; const fx = G.fx, x = f.x, z = f.z, y = Math.min(f.h ?? 1.8, 2.6) * .5, a = { x: x + rand(.2, 1), y: 9, z: z - rand(.2, 1) }, b = { x, y: .1, z };
    fx.lightning(a, b, { color: LIGHT, width: .22, life: .24, jag: .4, branches: 2 }); fx.lightning(a, b, { color: PALE, width: .08, life: .17, jag: .35, branches: 0 }); fx.burst('lightHit', x, y, z, { color: '#c4d8ff', scale: .7 }); fx.decal('ring', x, z, { size: 1.7, color: ICE, intensity: 1.8, life: .3 }); if (i % 2 === 0) flashLight(x, 1.8, z, LIGHT, 34, 8, .2);
    for (let j = 0; j < 6; j++) puff('shard', x + rand(-.3, .3), y, z + rand(-.3, .3), rand(-4, 4), rand(1, 5), rand(-4, 4), rand(.4, .7), .17, .05, j % 2 ? ICE : WHITE, 2.4, -14, .8);
    snd(i % 3 ? 'zap' : 'thunder', x, z, i % 3 ? .45 : .6, 1 + i * .05); G.shake(.24); smash(x, z, .9);
    strike(h, [f], { mul: 3.5 / (f.st.freeze ? 1.5 : 1) /* 언 적에게 번개 스킬은 1.5배라, 그만큼 덜어 350%로 맞춘다 */, element: 'light', skill: true, noProc: true, knock: 2, ox: x + .3, oz: z - .3, stop: i ? 0 : .04, sound: null });
  }));
}

// ── 별의 종말 ── 0.55초 떠올라 별을 띄움 → 1.9초 빨아들임 → 0.22초 정적 → 초신성
function star(h, aim) {
  const S = h.C.skills[4], p = spot(h, aim, S), x = p.x, z = p.z, fx = G.fx; let cast = false; resonate(h, 'star'); const more = h.leg('secondstar') ? .5 : 0; h.inv = Math.max(h.inv, .9); h.zoomTo(1.2, 3.4 + more); snd('castDark', h.x, h.z, .7, .8); snd('blackhole', x, z, .5);
  const rune = fx.decal('rune', x, z, { size: S.radius, color: ARC, intensity: .6, fadeIn: .3 }); halo('glow', 20, h.x, .3, h.z, 2.6, -4, .6, .16, .03, ARC, 5, 2.4, 0);
  h.start({ id: 'star', clip: 'channel', clipDur: 1.2, loop: true, dur: 1, slot: 4, cancelSkill: .72, cancelDodge: .56, cancelAtk: .76, cancelMove: .76, move: 0, turn: false,
    up(a) { h.y = Math.sin(Math.min(1, a.t / .5) * Math.PI / 2) * .55 * (a.t > .75 ? Math.max(0, 1 - (a.t - .75) / .25) : 1); if (Math.random() < .6) { const t = rand(6.28); puff('streak', h.x + Math.sin(t), h.y + .1, h.z + Math.cos(t), 0, rand(3, 7), 0, .35, .07, 0, Math.random() < .5 ? ARC : PALE, 4, 0, 0, 1, 1.8); } },
    ev: [[.5, () => { cast = true; const o = staff(h); h.look2((h.x + x) / 2, (h.z + z) / 2, 2.6 + more * 2.2); cutLine(o.x, o.y, o.z, x, 2.3, z, PALE, .16, .3); G.shake(.4); hole(h, S, x, z, rune); }]],
    end() { h.y = 0; if (!cast) rune?.kill(); } });
}
function hole(h, S, x, z, rune) {
  const fx = G.fx, T = 1.9, Q = .22, R = S.radius, H = 2.1; let tick = .2, arc = 0; const p = fx.prop('blackhole', { color: ARC, scale: 1 }), light = fx.light(x, 2.4, z, { color: '#7a8cff', intensity: 30, dist: 13 }); snd('blackhole', x, z, 1); fx.shock(x, H, z, { radius: 5, strength: -.7, life: .6 }); p?.scale(.05); p?.set(x, H, z);
  h.add({ t: 0, up(dt) {
    this.t += dt; const t = this.t;
    if (t < T) {
      const k = t / T, sc = (1 - (1 - Math.min(1, k * 3)) ** 3) * (1.5 + k * .9) + Math.sin(t * 22) * .05; p?.scale(sc); p?.set(x, H, z, t * 3); light?.set(x, H, z); G.shake(.08 + k * .16);
      if (dt > 0) for (const f of G.foes) { if (!live(f)) continue; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d > R + 1.2 || d < .5) continue; const v = (f.boss ? 5 : 30) * (.55 + k * .6) * dt / Math.sqrt(Math.max(.6, f.mass || 1)); f.vx += dx / d * v; f.vz += dz / d * v; }
      for (let i = 0; i < 4; i++) { const a = rand(6.283), r = rand(R * .45, R), s = Math.sin(a), c = Math.cos(a), y = rand(.1, 3.6), l = rand(.35, .6); puff(i ? 'streak' : 'glow', x + s * r, y, z + c * r, -s * r / l * .9 + c * 3.5, (H - y) / l * .9, -c * r / l * .9 - s * 3.5, l, i ? .09 : .2, .02, i % 2 ? ARC : i ? PALE : GOLD, 5, 0, 0, 1, i ? 2.2 : 0); }
      if ((arc -= dt) <= 0) { arc = .16 - k * .08; const a = rand(6.283), r = R * rand(.5, .95); fx.lightning({ x, y: H, z }, { x: x + Math.sin(a) * r, y: .1, z: z + Math.cos(a) * r }, { color: Math.random() < .5 ? LIGHT : ARC, width: .1, life: .14, jag: .5, branches: 1 }); if (k > .5) fx.decal('ring', x, z, { size: R * .5, color: ARC, intensity: .8, life: .2 }); }
      if ((tick -= dt) <= 0) { tick += .27; smash(x, z, R * .8); strike(h, foesIn(x, z, R * .8), { mul: S.mul * .035, element: 'light', skill: true, noProc: true, sound: null }); }
      return false;
    }
    if (t < T + Q) { if (!this.q) { this.q = true; light?.kill(); snd('blackhole', x, z, .6, 1.8); G.slowmo(.4, .3); halo('streak', 30, x, H, z, R, -R / .2, .2, .16, .02, WHITE, 6, 0, 0, 2.6); } const k = (t - T) / Q; p?.scale(2.4 * (1 - k) ** 2 + .05); return false; }
    boom(h, S, x, z, H); return true;
  }, end() { p?.kill(); light?.kill(); rune?.kill(); } });
}
function boom(h, S, x, z, H) {
  const fx = G.fx, R = S.radius; smash(x, z, R + .5); snd('supernova', x, z, 1); snd('boom', x, z, .9, .7); snd('thunder', x, z, .5, .8); G.shake(1.5); G.hitstop(.05); G.slowmo(.4, .4); G.input?.vibrate?.(110);
  fx.burst('supernova', x, H * .6, z, { color: ARC, scale: .8 }); flashLight(x, 3.4, z, '#8fb4ff', 80, 22, 1);
  const C3 = [ICE, ARC, LIGHT, FIRE]; for (let i = 1; i < 4; i++) fx.decal('ring', x, z, { size: R * (.75 + i * .25), color: C3[i], intensity: 1.7 - i * .2, life: .5 + i * .18, delay: i * .08 }); fx.decal('scorch', x, z, { size: R * .75, life: 7 }); fx.decal('rune', x, z, { size: R * .8, color: ARC, intensity: 1, life: 1.6 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rand(-.2, .2), l = R * rand(.9, 1.4); cutLine(x, H * .7, z, x + Math.sin(a) * l, rand(.1, 3.5), z + Math.cos(a) * l, C3[i % 3], .2, .34); }
  halo('streak', 40, x, H * .6, z, .6, 19, .7, .18, 0, WHITE, 6, 3, 1.4, 2.4, -5); halo('glow', 26, x, H * .5, z, 1, 7, 1.7, .22, .02, ARC, 5, 3.5, 1.4, 0, -2.4); halo('glow', 16, x, H * .5, z, 1, 5, 2, .18, .02, GOLD, 5, 4, 1.4, 0, -2.2);
  strike(h, foesIn(x, z, R), { mul: S.mul, element: 'light', skill: true, knock: 13, ox: x, oz: z, sound: 'hitHeavy', fx: 'lightHit', fxScale: 1, color: LIGHT });
  if (h.leg('secondstar')) second(h, S, x, z);
}
/** 두 번째 별: 초신성이 걷힌 자리에서 작은 별이 태어나, 밀려난 적이 가장 많은 곳으로 날아가 터진다 */
function second(h, S, x0, z0) {
  const R = S.radius * .62, T = .6, fx = G.fx;
  later(h, .3, () => {
    let x = x0, z = z0, bs = 0;
    for (const f of G.foes) { if (!live(f) || Math.hypot(f.x - x0, f.z - z0) > S.radius + 2.5 || G.level && !G.level.los(x0, z0, f.x, f.z)) continue; let s = 0; for (const g of G.foes) if (live(g) && Math.hypot(g.x - f.x, g.z - f.z) < R * .85 + g.r) s += g.boss ? 4 : g.elite?.length ? 2 : 1; if (s > bs) { bs = s; x = f.x; z = f.z; } }
    const p = fx.prop('blackhole', { color: ARC, scale: .05 }), light = fx.light(x0, 2, z0, { color: '#8fb4ff', intensity: 20, dist: 8 }), rune = fx.decal('rune', x, z, { size: R, color: ARC, intensity: .7, fadeIn: .15 }); snd('blackhole', x0, z0, .5, 1.7);
    during(h, T, (k, dt) => {
      const m = Math.min(1, k / .7), e = m * m * (3 - 2 * m), px = x0 + (x - x0) * e, pz = z0 + (z - z0) * e, py = 1.5 + Math.sin(e * Math.PI) * .9, sc = k < .8 ? .35 + k * .75 : .95 * (1 - (k - .8) / .2) ** 2 + .05; p?.scale(sc); p?.set(px, py, pz, k * 9); light?.set(px, py, pz);
      if (dt > 0) for (let i = 0; i < 2; i++) { const a = rand(6.283), r = rand(.8, 1.7), s = Math.sin(a), c = Math.cos(a); puff('streak', px + s * r, py + rand(-.5, .5), pz + c * r, -s * r * 4, 0, -c * r * 4, .24, .08, .02, i ? PALE : ARC, 5, 0, 0, 1, 2); }
    }, () => {
      const C2 = [ICE, ARC, LIGHT]; smash(x, z, R); snd('supernova', x, z, .55, 1.5); snd('boom', x, z, .5, 1.3); G.shake(.7); G.input?.vibrate?.(40); flashLight(x, 2.4, z, '#8fb4ff', 60, 13, .5); fx.shock(x, 1.2, z, { radius: R * 1.4, strength: .8, life: .4 });
      fx.burst('lightHit', x, 1.4, z, { color: ARC, scale: 2 }); puff('flare', x, 1.4, z, 0, 0, 0, .22, 5.5, .8, ARC, 7, 0, 0); for (let i = 0; i < 2; i++) fx.decal('ring', x, z, { size: R * (1 + i * .22), color: i ? LIGHT : ARC, intensity: 2 - i * .6, life: .4 + i * .14, delay: i * .06 }); fx.decal('scorch', x, z, { size: R * .6, life: 5 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + rand(-.2, .2), l = R * rand(.8, 1.15); cutLine(x, 1.4, z, x + Math.sin(a) * l, rand(.1, 2.4), z + Math.cos(a) * l, C2[i % 3], .15, .26); } halo('streak', 18, x, 1.3, z, .4, 13, .5, .14, 0, WHITE, 6, 2, 1.6, 2.2, -5); halo('glow', 12, x, 1, z, .6, 5, 1.1, .16, .02, ARC, 5, 2.6, 1.4, 0, -2.2);
      strike(h, foesIn(x, z, R), { mul: S.mul * .9, element: 'light', skill: true, noProc: true, knock: 7, ox: x, oz: z, stop: .05, sound: 'hitHeavy', vol: .7, fx: 'lightHit', fxScale: .6, color: LIGHT });
    }, () => { p?.kill(); light?.kill(); rune?.kill(); });
  });
}

// ── 점멸 ──
const dodge = {
  clip: 'dodge', cancel: .19, blinkAt: .07, sound: 'blink', hide: [.03, .13],
  begin(h, s, c) { const x = h.x, z = h.z; h.rig.afterimage(ARC, .45); G.fx.burst('arcane', x, 1, z, { color: ARC, scale: 1.1 }); halo('glow', 14, x, 1, z, 1.2, -7, .18, .2, .03, ARC, 5, 0, 0); G.fx.decal('rune', x, z, { size: 1.1, color: ARC, intensity: 2.2, life: .5 }); },
  arrive(h, x0, z0) {
    const d = Math.hypot(h.x - x0, h.z - z0), n = Math.ceil(d * 3.2), dx = (h.x - x0) / (d || 1), dz = (h.z - z0) / (d || 1); for (let i = 0; i < n; i++) { const k = i / n; puff('streak', x0 + (h.x - x0) * k, rand(.3, 1.7), z0 + (h.z - z0) * k, dx * 7, 0, dz * 7, rand(.18, .34), rand(.07, .15), 0, i % 3 ? ARC : PALE, 5, 0, 2, 1, 2.6); }
    cutLine(x0, 1.05, z0, h.x, 1.05, h.z, ARC, .16, .2); G.fx.burst('arcane', h.x, 1, h.z, { color: PALE, scale: 1.1 }); G.fx.decal('ring', h.x, h.z, { size: 1.8, color: ARC, intensity: 2.6, life: .3 }); G.fx.shock(h.x, 1, h.z, { radius: 2, strength: .5, life: .25 }); flashLight(h.x, 1.3, h.z, ARC, 26, 7, .25); sparkle(h.x, 1.1, h.z, ARC, 1.4);
  },
};

export const mage = {
  color: ARC, trail: ARC, atk, skills: [null, meteor, chain, nova, star], dodge, reach: 11, seek: 12, ranged: true, step: .31,
  charges: () => [1, 1, 1, 1, 1], costOf: (h, i) => Math.max(0, h.C.skills[i].cost - (i === 1 && h.tal('meteorFast') ? 10 : 0)), cdOf: (h, i) => h.C.skills[i].cd,
  aim: { 1: { kind: 'circle' }, 2: { kind: 'line', w: 1.8, foe: .5 }, 4: { kind: 'circle' } },
  hurt() {},
  tick(h, dt) {
    const b = h.buff; if (h.elT > 0) h.elT -= dt; if (h.resT > 0) h.resT -= dt; else if (b.resonance > 0) { b.resonance--; h.resT = .7; }
    const n = b.resonance || 0; if (n && dt > 0) for (let i = 0; i < n; i++) { const a = G.time * 2.6 + i / n * 6.283; puff('glow', h.x + Math.sin(a) * .85, h.y + 1.05 + Math.sin(G.time * 3 + i * 1.7) * .22, h.z + Math.cos(a) * .85, 0, 0, 0, .2, .2, .02, ECOL[EL[i % 3]], 4.5, 0, 0); }
  },
  reset(h) { h.lastEl = null; h.elT = h.resT = 0; h.buff.resonance = 0; },
};
