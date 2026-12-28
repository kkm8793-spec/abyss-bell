// 혈기사: 묵직한 대검 3연격, 돌진, 회오리, 도약, 검비
import { tr } from './lang.js';
import { G, clamp, rand, yawTo } from './core.js';
import { addStatus, foesIn, foesInCone, foesInLine, sap } from './combat.js';
import { bestSpot, cutLine, flashLight, halo, landing, later, live, pickFoe, propFx, puff, shoot, smash, smashCone, snd, strike } from './player-common.js';

const RED = '#ff2418', DEEP = '#c4101a', EMB = '#ff7a30', HOT = '#ffd9a8', FIRE = '#ff8a2a', GOLD = '#ffb45e';   // GOLD: 바닥 문양·조준. 적의 붉은 예고와 헷갈리지 않게 한다
const O = { x: 0, z: 0 };
const rage = (h, n) => h.gain(n);

// ── 기본 공격 ──
function swing(h, a, i) {
  const y = h.yaw, big = i === 2, range = big ? 3.1 : 2.7, fx = G.fx, fxx = h.x + Math.sin(y) * 1.7, fzz = h.z + Math.cos(y) * 1.7;
  smashCone(h, y, range);
  if (!big) {
    const r = strike(h, foesInCone(h.x, h.z, y, range, 1.15), { mul: h.C.skills[0].mul, element: 'phys', knock: 3.2, fx: 'swordHit', fxScale: .8, color: '#ff9a6a', stop: .045, shake: .16, vol: 1 });
    if (r.n) rage(h, 5 + Math.min(6, (r.n - 1) * 2)); return;
  }
  const list = foesInCone(h.x, h.z, y, range, .85); for (const f of foesIn(fxx, fzz, 1.5)) if (!list.includes(f)) list.push(f);
  const r = strike(h, list, { mul: h.C.skills[0].mul * 1.7, element: 'phys', knock: 8, fx: 'swordHit', fxScale: 1.1, color: '#ffb27a', stop: .085, sound: 'hitHeavy' }); if (r.n) rage(h, 10 + Math.min(12, (r.n - 1) * 3));
  fx.burst('slam', fxx, .05, fzz, { scale: .7 }); fx.decal('crack', fxx, fzz, { size: 1.9, yaw: y, color: EMB, intensity: 2.4, life: 2.6 }); flashLight(fxx, 1, fzz, EMB, 26, 7, .24);
  halo('streak', 12, fxx, .15, fzz, .3, 7, .34, .1, 0, HOT, 5, 5, 2, 1.6, -16); snd('slam', fxx, fzz, .85); G.shake(r.n ? .48 : .3); G.input?.vibrate?.(18);
}
const arc = (h, i) => {
  const s = h.yaw, fx = G.fx;
  if (i < 2) { fx.slash({ x: h.x, y: 1.15, z: h.z, yaw: s, radius: 2.75, arc: 2.5, tilt: i ? .22 : -.2, color: RED, color2: HOT, dur: .24, width: 1.05, reverse: i === 1, intensity: 3 }); snd(i ? 'swing2' : 'swing', h.x, h.z, .8, i ? 1 : .94); }
  else { fx.slash({ x: h.x, y: 1.25, z: h.z, yaw: s, radius: 2.9, arc: 2.7, tilt: 1.45, color: RED, color2: HOT, dur: .26, width: 1.35, intensity: 3.6 }); snd('heavy', h.x, h.z, .9); }
};
const atk = [
  { clip: 'atk1', dur: .46, hit: .38, cancel: .55, next: .74, lunge: 1.5, step: .3, move: .34, arc, fn: swing },
  { clip: 'atk2', dur: .44, hit: .38, cancel: .55, next: .74, lunge: 1.5, step: .3, move: .34, arc, fn: swing },
  { clip: 'atk3', dur: .7, hit: .5, cancel: .66, next: .9, lunge: 1.9, step: .55, move: .2, arc, fn: swing },
];

// ── 돌진 베기 ──
function dash(h, aim) {
  const S = h.C.skills[1]; let yaw, d;
  if (aim) { yaw = aim.yaw; d = S.range * clamp(aim.k ?? 1, .4, 1); }
  else { const f = h.stickOn ? pickFoe(h, S.range, h.stickYaw, .7) : pickFoe(h, S.range, h.yaw, Math.PI, .8); if (f) { yaw = yawTo(h.x, h.z, f.x, f.z); d = clamp(Math.hypot(f.x - h.x, f.z - h.z) + f.r + 1.7, 3.6, S.range); } else { yaw = h.stickOn ? h.stickYaw : h.yaw; d = S.range; } }
  const s = Math.sin(yaw), c = Math.cos(yaw), run = d / 25, dur = run + .16, hit = new Set(), x0 = h.x, z0 = h.z, fx = G.fx; let gone = 0, ghost = 0, ended = false;
  h.yaw = yaw; h.inv = Math.max(h.inv, run + .1);
  fx.burst('dust', x0, .1, z0, { scale: 1.2, dirX: -s, dirZ: -c }); fx.decal('ring', x0, z0, { size: 1.9, color: RED, intensity: 2, life: .28 }); fx.shock(x0, 1, z0, { radius: 1.8, strength: .25, life: .22 }); snd('dash', x0, z0); snd('swing', x0, z0, .5, .7); G.shake(.14);
  h.rig.afterimage(RED, .42); h.weaponTrail(RED, dur, .28, 2.6);
  const finish = a => {
    if (ended) return; ended = true; a.t = Math.max(a.t, run); h.vx = s * 3; h.vz = c * 3;
    cutLine(x0 - s * .3, 1.02, z0 - c * .3, h.x + s * 1.6, 1.02, h.z + c * 1.6, RED, .2, .3); cutLine(x0, 1.04, z0, h.x + s * 1.9, 1.04, h.z + c * 1.9, HOT, .06, .22);
    fx.slash({ x: h.x, y: 1.05, z: h.z, yaw, radius: 3, arc: 3.4, tilt: -.12, color: RED, color2: HOT, dur: .28, width: 1.25, intensity: 4 }); halo('streak', 10, h.x, 1, h.z, .4, 6, .26, .09, 0, EMB, 5, 1, 3, 1.5); flashLight(h.x, 1.2, h.z, RED, 24, 7, .25); snd('sword', h.x, h.z, .8);
    smashCone(h, yaw, 2.6); cutThrough(h.x, h.z, h.x + s * 1.4, h.z + c * 1.4);
    if (h.tal('dashWave')) wave(h, x0, z0, yaw);
    if (h.leg('spindash') && h.act === a && !h.dead) whirl(h, null, false, SPIN);   // 멈추지 않는 발. 다른 동작이 돌진을 끊었으면 돌지 않는다
  };
  const cutThrough = (xa, za, xb, zb) => {
    const list = foesInLine(xa, za, xb, zb, 1.15).filter(f => !hit.has(f)); if (!list.length) return; for (const f of list) hit.add(f);
    const r = strike(h, list, { mul: S.mul, element: 'blood', skill: true, knock: 5, ox: xa - s, oz: za - c, fx: 'swordHit', fxScale: 1.25, color: '#ff6a4a', stop: .05, shake: .24, sound: 'hit2', each: f => { if (h.tal('dashBleed')) addStatus(f, 'bleed', 4, { dps: h.stats.atk * .4 }); } });
    if (r.n) rage(h, 3 * r.n);
  };
  h.start({
    id: 'dash', clip: 'dash', dur, slot: 1, cancelSkill: run + .02, cancelDodge: run, cancelAtk: run + .05, cancelMove: run + .1, move: 0, turn: false,
    up(a, dt) {
      if (ended) return; const k = Math.min(1, a.t / run), e = 1 - (1 - k) ** 1.6, want = d * e - gone, px = h.x, pz = h.z; gone += want; const stuck = h.shift(s * want, c * want); smash(h.x, h.z, 1.3); cutThrough(px, pz, h.x, h.z);
      ghost -= dt; if (ghost <= 0) { ghost = .034; h.rig.afterimage(RED, .3); }
      for (let i = 0; i < 3; i++) puff('streak', h.x + rand(-.5, .5), rand(.3, 1.7), h.z + rand(-.5, .5), -s * rand(3, 9), rand(-.3, .6), -c * rand(3, 9), rand(.16, .32), rand(.05, .13), 0, i ? RED : HOT, 5, 0, 1, 1, 2);
      puff('smoke', h.x, .2, h.z, rand(-.6, .6), rand(.3, .8), rand(-.6, .6), .55, .5, 1.3, '#4a3a38', 1, 0, 2, 0);
      if (stuck && k > .25) { G.shake(.25); fx.burst('dust', h.x + s * .4, .8, h.z + c * .4, { scale: .9 }); snd('slam', h.x, h.z, .4, 1.3); finish(a); } else if (k >= 1) finish(a);
    },
    end: (a, quiet) => { if (!ended && !quiet) finish(a); },
  });
}
/** 돌진을 시작한 자리에서 뻗어 나간다. 끝난 자리에서 쏘면 이미 지나친 적을 못 맞힌다 */
function wave(h, x, z, yaw) {
  const S = h.C.skills[1], s = Math.sin(yaw), c = Math.cos(yaw); snd('sword', h.x, h.z, .7, 1.25);
  shoot(h, { x: x + s * .6, z: z + c * .6, y: .95, yaw, speed: 24, range: 12, r: 1.05, pierce: true, prop: 'wave', propOpt: { color: RED }, scale: 1.35,
    onHit: f => { strike(h, [f], { mul: S.mul * .6, element: 'blood', skill: true, knock: 4, dirX: s, dirZ: c, fx: 'swordHit', color: '#ff6a4a', shake: .08, vol: .6 }); return false; },
    trail: (x, y, z) => { for (let i = 0; i < 2; i++) { const o = rand(-1, 1); puff('streak', x + c * o, y + rand(-.2, .2), z - s * o, -s * 2, rand(0, .5), -c * 2, .26, .1, 0, i ? EMB : RED, 4, 0, 1, 1, 1.5); } },
    onEnd: (x, y, z) => halo('streak', 8, x, y, z, .2, 5, .22, .09, 0, RED, 4, 0, 3, 1.4) });
}

// ── 피의 회오리 ── free: 돌진 뒤에 저절로 도는 초. 그동안은 분노를 쓰지 않고, 버튼을 누르고 있으면 끊기지 않고 진짜 회오리로 넘어간다
const SPIN = 1, HARD = 1.4, FULL = 2.8;   // HARD: 저절로 도는 동안의 피해 배수(그동안 기본 공격을 못 하는 몫). FULL: 붉은 파도가 다 차는 초(타격 정지를 더하면 손으로는 3초쯤)
function whirl(h, aim, hold, free = 0) {
  const S = h.C.skills[2], fire = h.tal('whirlFire'), fx = G.fx, PER = .38, MIN = .6; let paid = !free, rest = free || Math.max(0, (h.spinEnd || 0) - G.time), full = false; const surge = h.leg('redtide'), charge = t => clamp((t - MIN) / (FULL - MIN), 0, 1); if (free) h.spinEnd = G.time + free;
  let tick = .05, ring = 0, side = 1, sndT = 0, lp = G.audio?.loop?.('whirl') || null, fl = fire ? G.audio?.loop?.('fire') : null;
  lp?.vol(.75); fl?.vol(.5); snd('swing', h.x, h.z, .9, .8); h.weaponTrail(fire ? FIRE : RED, 99, .26, 2.2);
  const light = fx.light(h.x, 1.3, h.z, { color: fire ? FIRE : RED, intensity: 13, dist: 7 });
  h.start({
    id: 'whirl', clip: 'spin', clipDur: PER, loop: true, dur: 30, slot: 2, cancelSkill: free ? .02 : .25, cancelDodge: 0, cancelMove: 99, cancelAtk: 99, move: .92, turn: false, hold,
    up(a, dt) {
      const heat = Math.min(1, a.t / 1.2), k = surge && paid ? charge(a.t) : 0; if (rest > 0) rest -= dt; else if (h.res > 0) h.res = Math.max(0, h.res - S.drain * dt);
      if (!paid) { if (a.t >= free) { if (!h.held[2] || h.charges[2] <= 0 || h.res < S.cost) { h.finish(false); return; } paid = true; h.res -= S.cost; h.charges[2]--; G.emit('cast', 2); } }
      else if (a.t >= MIN && (h.res <= 0 || !h.held[2])) { h.finish(false); return; }
      if (k >= 1 && !full) { full = true; snd('orbHit', h.x, h.z, .7, .7); snd('heart', h.x, h.z, .5, 1.3); fx.decal('ring', h.x, h.z, { size: 5.8, color: RED, intensity: 2, life: .35 }); halo('streak', 14, h.x, .3, h.z, 4.2, -11, .32, .11, .02, RED, 5, .5, 0, 2); flashLight(h.x, 1.3, h.z, RED, 26, 9, .3); }
      light?.set(h.x, 1.2, h.z);
      if ((tick -= dt) <= 0) {
        tick += .2; if (tick < 0) tick = .2; smash(h.x, h.z, S.range);
        const r = strike(h, foesIn(h.x, h.z, S.range), { mul: S.mul * (rest > 0 ? HARD : 1), element: fire ? 'fire' : 'blood', skill: true, noProc: !paid, knock: h.tal('whirlPull') ? 0 : .9, fx: 'swordHit', fxScale: .8, color: fire ? '#ffb060' : '#ff6a4a', stop: .018, shake: .11, vol: .7, each: f => { if (fire) addStatus(f, 'burn', 3, { dps: h.stats.atk * .3 }); } });
        if (r.dmg && h.tal('whirlHeal')) { sap(r.dmg * .06); for (let i = 0; i < Math.min(6, r.n * 2); i++) { const t = rand(6.28); puff('glow', h.x + Math.sin(t) * 2, 1, h.z + Math.cos(t) * 2, -Math.sin(t) * 5, .6, -Math.cos(t) * 5, .38, .2, .04, '#ff3a4a', 4, 0, 0, 1); } }
      }
      if (h.tal('whirlPull') && dt > 0) for (const f of G.foes) { if (!live(f) || f.boss) continue; const dx = h.x - f.x, dz = h.z - f.z, d = Math.hypot(dx, dz); if (d < 6.2 && d > 1.3) { const p = 26 * dt / Math.sqrt(f.mass || 1); f.vx += dx / d * p; f.vz += dz / d * p; } }
      if ((ring -= dt) <= 0) { ring = PER * .5; side = -side; fx.slash({ x: h.x, y: 1.05 + side * .16, z: h.z, yaw: a.t * 6.283 / PER, radius: S.range + .1, arc: 4.6, tilt: side * .1, color: fire ? '#ff5a14' : RED, color2: fire ? '#ffe08a' : HOT, dur: .27, width: 1 + heat * .35, intensity: 2.6 + heat }); if (heat >= 1 && side > 0) fx.decal('ring', h.x, h.z, { size: S.range + .5 + k * 2, color: k ? RED : fire ? FIRE : DEEP, intensity: .9 + k, life: .34 }); }
      const n = (fire ? 4 : 2) + (heat > .6 ? 1 : 0); for (let i = 0; i < n; i++) { const t = rand(6.283), r = rand(1.6, S.range), s = Math.sin(t), c = Math.cos(t); puff(fire ? 'flame' : 'streak', h.x + s * r, rand(.1, 1.8), h.z + c * r, c * 9, rand(.6, 2.6), -s * 9, rand(.2, .4), fire ? rand(.7, 1.25) : rand(.06, .13), 0, fire ? (i ? '#ff6a1a' : '#ffd070') : i ? RED : HOT, fire ? 2.4 : 4.5, 0, 1, 1, fire ? 0 : 2); }
      if (Math.random() < dt * 14) { const t = rand(6.283); puff('smoke', h.x + Math.sin(t) * 2.4, .15, h.z + Math.cos(t) * 2.4, Math.cos(t) * 4, .5, -Math.sin(t) * 4, .6, .5, 1.2, '#4a4040', 1, 0, 2, 0); }
      if ((sndT -= dt) <= 0) { sndT = PER; snd('swing2', h.x, h.z, .4, .85 + heat * .2); }
      if (fire && Math.random() < dt * 5) { const t = rand(6.283), r = rand(1, 2.6); fx.decal('scorch', h.x + Math.sin(t) * r, h.z + Math.cos(t) * r, { size: .7, life: 2.5 }); }
    },
    end(a, quiet) {
      lp?.stop(); fl?.stop(); light?.kill(); lp = fl = null; if (paid) h.startCd(2); h.stopTrail();
      if (quiet) return; if (surge && a.t >= .3) tide(h, paid ? charge(a.t) : 0, paid);   // 갓 돌기 시작했으면 파도가 없다
      else if (paid || a.t >= .3) { fx.slash({ x: h.x, y: 1, z: h.z, yaw: h.yaw, radius: 3.3, arc: 5.6, color: fire ? '#ff5a14' : RED, color2: HOT, dur: .3, width: 1.2, intensity: 3 }); snd('heavy', h.x, h.z, .5, 1.2); }
    },
  });
}
/** 붉은 파도: 회오리가 멈춘 자리에서 고리가 퍼지고, 물마루가 닿는 순간에 맞는다. k 0~1 = 150~600%. big이 거짓이면(돌진 뒤의 회오리) 작게 퍼진다 */
const CREST = [];
function tide(h, k, big) {
  const x = h.x, z = h.z, y = h.yaw, R = big ? 4 + 1.8 * k : 3.5, T = .2 + .1 * k, fx = G.fx, hit = new Set(); let r = 1.6, n = 0;
  G.shake(.22 + .7 * k); snd('heavy', x, z, .8, .8); snd('slam', x, z, .5 + .5 * k, 1.15 - .3 * k); if (k > .6) { snd('boom', x, z, .6 * k, .85); G.input?.vibrate?.(35); }
  fx.shock(x, .6, z, { radius: R * 1.1, strength: .35 + .6 * k, life: .35 }); flashLight(x, 1.2, z, RED, 16 + 16 * k, R * 2, .3);
  for (let i = 0; i < 3; i++) fx.decal('ring', x, z, { size: R * (1.02 + i * .1), color: i ? DEEP : RED, intensity: (1.7 - i * .5) * (.75 + .4 * k), life: T * 1.5 + i * .1, delay: i * .05 });
  if (k > .3) fx.decal('crack', x, z, { size: R * .62, yaw: rand(6.28), color: RED, intensity: 1.2 + 1.6 * k, life: 1.4 + 1.6 * k });
  h.add({ s: 0, up(dt) {
    if (dt <= 0) return false; r = Math.min(R, r + (R - 1.6) / T * dt); smash(x, z, r); CREST.length = 0;
    for (const f of G.foes) { if (!live(f) || hit.has(f)) continue; const d = Math.hypot(f.x - x, f.z - z); if (d > r + f.r || d > 2 && G.level && !G.level.los(x, z, f.x, f.z)) continue; hit.add(f); CREST.push(f); }
    if (CREST.length) strike(h, CREST, { mul: 1.5 + 4.5 * k, element: 'blood', skill: true, noProc: true, knock: 4 + 5 * k, ox: x, oz: z, fx: 'swordHit', fxScale: .75, color: '#ff5a3a', stop: n++ ? 0 : .035 + .05 * k, sound: k > .5 ? 'hitHeavy' : 'hit2', vol: .7 });
    // 물마루: 겹겹이 퍼지는 검기와 그 위로 튀는 붉은 빛
    if ((this.s -= dt) <= 0) { this.s = T / 3; fx.slash({ x, y: .55 + .25 * k, z, yaw: y + r * 2, radius: r + .5, arc: 6, tilt: 0, color: RED, color2: EMB, dur: .2, width: .8 + .4 * k, intensity: 1.9 + .7 * k, sparks: 0 }); }
    for (let i = 0, m = 5 + Math.round(5 * k); i < m; i++) { const a = rand(6.283), s = Math.sin(a), c = Math.cos(a); puff('streak', x + s * r, rand(.1, .5 + k), z + c * r, s * rand(4, 9), rand(1, 3.5 + 3 * k), c * rand(4, 9), rand(.2, .4), rand(.08, .16), 0, i % 3 ? RED : EMB, 5, -9, 1.5, 1, 2); }
    return r >= R;
  } });
}

// ── 대지 파쇄 ──
/** 심판을 부르는 갑옷: 맞힌 적마다 검비가 2초 빨라진다. q.n은 이번 도약에 남은 횟수(다섯 번 = 10초). 맞은 적에게서 작은 붉은 검이 하늘로 뽑혀 올라간다(그 검이 검비로 내린다) */
function summon(h, q, f) {
  if (q.n <= 0 || !(h.cds[4] > 0) || q.hit.has(f)) return; q.hit.add(f); const i = 5 - q.n--, x = f.x, y = Math.min(f.h ?? 1.8, 2.4) * .5, z = f.z, yaw = rand(6.28); h.cds[4] = Math.max(0, h.cds[4] - 2);
  later(h, .16 + i * .05, () => { snd('sword', x, z, .3, 1.15 + i * .1); puff('flare', x, y, z, 0, 0, 0, .16, 1.5, .2, RED, 5, 0, 0); propFx(h, 'sword', { color: RED, scale: .42 }, .6, (p, k) => { p.set(x, y + 4.4 * k * k, z, yaw + k * 5, 0); p.alpha(k > .75 ? (1 - k) / .25 : 1); if (Math.random() < .4) puff('glow', x + rand(-.15, .15), y + 4.4 * k * k, z + rand(-.15, .15), 0, -1, 0, .3, .1, .02, i % 2 ? GOLD : RED, 5, 0, 1); }); });
}
function leap(h, aim) {
  const S = h.C.skills[3];
  if (aim) { const d = S.range * clamp(aim.k ?? 1, .15, 1); O.x = h.x + Math.sin(aim.yaw) * d; O.z = h.z + Math.cos(aim.yaw) * d; }
  else if (!bestSpot(h, S.range, S.radius, O)) { const y = h.stickOn ? h.stickYaw : h.yaw, d = h.stickOn ? S.range * .75 : 3.5; O.x = h.x + Math.sin(y) * d; O.z = h.z + Math.cos(y) * d; }
  const p = landing(h, O.x, O.z), x1 = p.x, z1 = p.z, x0 = h.x, z0 = h.z, d = Math.hypot(x1 - x0, z1 - z0), hit = .5 + d * .016, dur = hit / .72, top = 2.6 + d * .12, fx = G.fx; let ghost = 0, down = false;
  if (d > .3) h.yaw = yawTo(x0, z0, x1, z1);
  fx.burst('dust', x0, .1, z0, { scale: 1.3 }); fx.decal('ring', x0, z0, { size: 1.8, color: EMB, intensity: 1.6, life: .3 }); snd('leap', x0, z0); snd('swing', x0, z0, .5, .75); h.weaponTrail(RED, dur, .28, 2.6);
  const mark = fx.decal('rune', x1, z1, { size: S.radius, color: GOLD, intensity: .6 });
  h.start({
    id: 'leap', clip: 'leap', dur, slot: 3, cancelSkill: hit + .1, cancelDodge: hit + .02, cancelAtk: hit + .14, cancelMove: hit + .16, move: 0, turn: false, ev: [[hit, () => { down = true; h.y = 0; h.setPos(x1, z1); crash(h, x1, z1); }]],
    up(a, dt) {
      if (down) { h.y = 0; return; } const k = Math.min(1, a.t / hit), e = k * k * (3 - 2 * k) * .35 + k * .65; h.setPos(x0 + (x1 - x0) * e, z0 + (z1 - z0) * e); const q = k < .6 ? Math.sin(k / .6 * Math.PI / 2) : 1 - ((k - .6) / .4) ** 2; h.y = top * Math.max(0, q); if (h.y > .7) h.inv = Math.max(h.inv, .06);
      if ((ghost -= dt) <= 0) { ghost = .05; if (k > .35) h.rig.afterimage(k > .6 ? EMB : RED, .24); }
      if (k > .55) for (let i = 0; i < 2; i++) puff('streak', h.x + rand(-.4, .4), h.y + rand(.4, 2), h.z + rand(-.4, .4), 0, rand(4, 9), 0, .22, .1, 0, i ? EMB : HOT, 5, 0, 0, 1, 2);
    },
    end() { h.y = 0; mark?.kill(); },
  });
}
function crash(h, x, z) {
  const S = h.C.skills[3], fx = G.fx, call = h.leg('quakeult') ? { n: 5, hit: new Set() /* 여진이 같은 적을 또 세지 않게 */ } : null; smash(x, z, S.radius);
  const r = strike(h, foesIn(x, z, S.radius), { mul: S.mul, element: 'phys', skill: true, knock: 9, ox: x, oz: z, fx: 'swordHit', fxScale: .85, color: '#ff9a5a', stop: .09, sound: 'hitHeavy', each: f => { addStatus(f, 'stun', 1.3); if (call) summon(h, call, f); } });
  if (r.n) rage(h, 4 + Math.min(8, r.n * 2));
  if (r.kills && h.tal('leapReset')) { h.cds[3] *= .3; G.ui?.number(h.x, 2.5, h.z, tr('연속 강하!'), 'info'); snd('sword', x, z, .6, 1.4); }
  if (h.tal('leapArmor')) { h.buff.iron = 4; snd('equip', x, z, .7); fx.burst('shield', x, 1, z, { color: '#ffb27a' }); }
  G.shake(1); G.input?.vibrate?.(55); snd('slam', x, z, 1, .85); snd('boom', x, z, .7, .8);
  fx.burst('slam', x, .05, z, { scale: 1.55 }); fx.burst('fireImpact', x, .4, z, { color: EMB, scale: .9 }); flashLight(x, 1.6, z, EMB, 34, 12, .5);
  fx.decal('crack', x, z, { size: S.radius * 1.15, yaw: rand(6.28), color: '#ff5a1c', intensity: 3.6, life: 4 }); fx.decal('scorch', x, z, { size: S.radius * .8, life: 5 }); fx.decal('ring', x, z, { size: S.radius * 1.25, color: EMB, intensity: 1.5, life: .32 }); fx.decal('ring', x, z, { size: S.radius * 1.6, color: RED, intensity: 1.3, life: .55 });
  // 방사형으로 솟구치는 불씨 기둥: 도약만의 모양
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + rand(-.15, .15), s = Math.sin(a), c = Math.cos(a); later(h, .03 + (i % 4) * .025, () => { const px = x + s * 2.3, pz = z + c * 2.3; for (let j = 0; j < 5; j++) puff('streak', px + rand(-.2, .2), .1, pz + rand(-.2, .2), s * rand(1, 4), rand(6, 12), c * rand(1, 4), rand(.3, .5), rand(.09, .2), 0, j % 2 ? EMB : HOT, 5, -20, 1, 1, 1.8); }); }
  halo('shard', 14, x, .2, z, .6, 6, .7, .16, .04, '#5a5048', .6, 7, 1, 0, -18);
  if (h.tal('leapQuake')) for (let i = 1; i <= 2; i++) later(h, .5 * i, () => {
    const R = S.radius + i * .9; smash(x, z, R); snd('slam', x, z, .75, 1 - i * .08); G.shake(.5); fx.burst('slam', x, .05, z, { scale: 1.1 }); fx.decal('ring', x, z, { size: R, color: EMB, intensity: 1.6, life: .4 }); fx.decal('crack', x, z, { size: R, yaw: rand(6.28), color: '#ff5a1c', intensity: 2.6, life: 2 }); halo('streak', 14, x, .1, z, R * .7, 2, .4, .13, 0, EMB, 4, 8, 1, 1.6, -18);
    const q = strike(h, foesIn(x, z, R), { mul: S.mul * .35, element: 'phys', skill: true, knock: 3, ox: x, oz: z, stop: .03, sound: 'hitHeavy', vol: .7, each: call ? f => summon(h, call, f) : null }); if (q.kills && h.tal('leapReset')) h.cds[3] *= .3;
  });
}

// ── 심판의 검비 ── 0.5초 칼을 꽂고 외침 → 2초 동안 검이 쏟아짐(그동안 자유롭게 움직임) → 마지막 대검
function judge(h) {
  const S = h.C.skills[4], fx = G.fx, N = 12, cnt = new Map(); let rune, sky;
  h.inv = Math.max(h.inv, 1.15); h.zoomTo(1.16, 3); snd('bossRoar', h.x, h.z, .35, 1.35); snd('heavy', h.x, h.z, .8, .7);
  halo('streak', 26, h.x, .4, h.z, 6, -11, .5, .12, .02, RED, 5, .6, 0, 2);
  h.start({
    id: 'judge', clip: 'ult', dur: 1.1, slot: 4, cancelSkill: .8, cancelDodge: .62, cancelAtk: .84, cancelMove: .84, move: 0, turn: false,
    ev: [[.495, () => {
      const x = h.x, z = h.z; G.shake(.8); G.hitstop(.06); snd('slam', x, z, 1, .7); snd('clang', x, z, .5, .7); fx.burst('slam', x, .05, z, { scale: 1.25 }); flashLight(x, 2, z, RED, 60, 14, .6);
      fx.decal('ring', x, z, { size: S.range, color: EMB, intensity: 1.7, life: .55 }); fx.decal('crack', x, z, { size: 2.6, yaw: rand(6), color: RED, intensity: 3.2, life: 3 }); smash(x, z, 2.5);
      strike(h, foesIn(x, z, 3), { mul: S.mul * .5, element: 'blood', skill: true, knock: 9, stop: .05, sound: 'hitHeavy' });
      rune = fx.decal('rune', x, z, { size: 3.4, color: GOLD, intensity: 1.1, fadeIn: .2, life: 1.5 }); h.add({ t: 0, up(dt) { this.t += dt; if (Math.random() < dt * 30) { const a = rand(6.283), r = rand(2, S.range); puff('streak', h.x + Math.sin(a) * r, rand(4, 8), h.z + Math.cos(a) * r, 0, -rand(10, 18), 0, .35, .08, 0, RED, 4, 0, 0, 1, 2.6); } return this.t > 2.1; }, end() { rune?.kill(); } });
      for (let i = 0; i < N; i++) later(h, .1 + i * .14, () => rain(h, S, cnt, i)); later(h, .1 + N * .14 + .2, () => finale(h, S));
    }]],
  });
}
/** 검 하나. 적 위(한 적에게 최대 5번)나 빈자리로 떨어진다 */
function rain(h, S, cnt, i) {
  const L = G.foes.filter(f => live(f) && (cnt.get(f) || 0) < 5 && Math.hypot(f.x - h.x, f.z - h.z) < S.range + f.r); let x, z;
  if (L.length && (i % 4 !== 3 || L.length > 3)) { let f = L[0]; for (const g of L) if ((cnt.get(g) || 0) < (cnt.get(f) || 0) || ((cnt.get(g) || 0) === (cnt.get(f) || 0) && Math.random() < .5)) f = g; cnt.set(f, (cnt.get(f) || 0) + 1); x = f.x + rand(-.2, .2); z = f.z + rand(-.2, .2); }
  else { const a = i * 2.4, r = rand(2.5, S.range * .85), p = landing(h, h.x + Math.sin(a) * r, h.z + Math.cos(a) * r); x = p.x; z = p.z; }
  sword(h, x, z, 1.35, .2, .8, () => { smash(x, z, 1.9); strike(h, foesIn(x, z, 1.9), { mul: S.mul, element: 'blood', skill: true, knock: 3, ox: x, oz: z, fx: 'swordHit', color: '#ff6a5a', stop: .03, sound: 'hit2', vol: .7 }); G.shake(.3); snd('sword', x, z, .8, rand(.85, 1.1)); snd('slam', x, z, .4, 1.3); });
}
/** 하늘에서 떨어져 꽂히고 잠시 서 있다가 부서지는 검 */
function sword(h, x, z, sc, fall, stay, land) {
  const fx = G.fx, yaw = rand(6.28), tilt = rand(-.16, .16), H = 11 * Math.sqrt(sc); 
  propFx(h, 'sword', { color: RED, scale: sc }, fall, (p, k) => { p.set(x, H * (1 - k * k), z, yaw, tilt); puff('streak', x + rand(-.2, .2), H * (1 - k * k) + 3 * sc, z + rand(-.2, .2), 0, -4, 0, .24, .2 * sc, 0, RED, 5, 0, 0, 1, 3); }, () => {
    land(); fx.burst('dust', x, .1, z, { scale: 1.1 * sc }); fx.decal('crack', x, z, { size: 1.25 * sc, yaw, color: RED, intensity: 2.6, life: 1.8 }); fx.decal('ring', x, z, { size: 1.5 * sc, color: EMB, intensity: 1.5, life: .26 }); halo('streak', 8, x, .2, z, .2, 5 * sc, .3, .1, 0, HOT, 5, 6, 1, 1.6, -16);
    propFx(h, 'sword', { color: RED, scale: sc }, stay, (p, k) => { p.set(x, 0, z, yaw, tilt); p.alpha(k < .7 ? 1 : (1 - k) / .3); }, () => { for (let i = 0; i < 6; i++) puff('shard', x + rand(-.2, .2), rand(.4, 3.4) * sc, z + rand(-.2, .2), rand(-1, 1), rand(1, 3), rand(-1, 1), .5, .14, 0, RED, 3, 0, 1); });
  });
}
function finale(h, S) {
  let x = h.x + Math.sin(h.yaw) * 2, z = h.z + Math.cos(h.yaw) * 2; if (bestSpot(h, S.range * .8, 4, O)) { x = O.x; z = O.z; } else { const p = landing(h, x, z); x = p.x; z = p.z; }
  const fx = G.fx; snd('meteorFall', x, z, .9, .8); fx.decal('rune', x, z, { size: 4.6, color: GOLD, intensity: 1.6, life: .5 }); halo('streak', 24, x, .3, z, 5.5, -13, .4, .13, .02, RED, 5, 1, 0, 2);
  sword(h, x, z, 2.9, .42, 1.2, () => {
    const R = S.range; smash(x, z, R); G.shake(1.4); G.hitstop(.11); G.slowmo(.35, .35); G.input?.vibrate?.(90); snd('boom', x, z, 1, .7); snd('slam', x, z, 1, .6); snd('heart', x, z, .45, 1.2);
    fx.burst('slam', x, .05, z, { scale: 2 }); fx.burst('fireImpact', x, 1, z, { color: '#ff4a2a', scale: 2.4 }); fx.shock(x, 1, z, { radius: 13, strength: 1.3, life: .8 }); flashLight(x, 3, z, '#ff4a2a', 90, 20, .8);
    fx.decal('crack', x, z, { size: 6.5, yaw: rand(6), color: RED, intensity: 4.5, life: 4.5 }); for (let i = 0; i < 3; i++) fx.decal('ring', x, z, { size: R * (.6 + i * .3), color: i ? RED : EMB, intensity: 2.2 - i * .5, life: .45 + i * .16, delay: i * .05 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; cutLine(x, .5, z, x + Math.sin(a) * R, .15, z + Math.cos(a) * R, i % 2 ? HOT : RED, .22, .3); }
    halo('streak', 34, x, .4, z, .5, 15, .6, .16, 0, EMB, 6, 7, 1.5, 2, -14); fx.burst('embers', x, 1, z, { color: EMB, scale: 2 });
    strike(h, foesIn(x, z, R * .75), { mul: S.mul * 2, element: 'blood', skill: true, knock: 14, ox: x, oz: z, fx: 'swordHit', fxScale: 1.1, color: '#ff8a5a', sound: 'hitHeavy' });
  });
}

// ── 회피: 구르기 ──
const dodge = {
  clip: 'dodge', cancel: .3, ease: 1.5, sound: 'dodge',
  begin(h, s, c) { G.fx.burst('dust', h.x, .1, h.z, { scale: .8, dirX: -s, dirZ: -c }); h.rig.afterimage(DEEP, .26); },
  up(h, a, dt, s, c) { if ((a.g = (a.g || 0) - dt) <= 0 && a.t < .3) { a.g = .07; h.rig.afterimage(DEEP, .2); puff('smoke', h.x, .15, h.z, rand(-.5, .5), rand(.2, .6), rand(-.5, .5), .5, .45, 1.1, '#4a4444', 1, 0, 2, 0); } },
  end(h) { G.fx.burst('dust', h.x, .05, h.z, { scale: .55 }); snd('step', h.x, h.z, .7, .8); },
};

export const knight = {
  color: RED, aimColor: GOLD, trail: RED, atk, skills: [null, dash, whirl, leap, judge], dodge, reach: 2.7, seek: 5.2, step: .33,
  charges: h => [1, h.tal('dash2') ? 2 : 1, 1, 1, 1], costOf: (h, i) => h.C.skills[i].cost, cdOf: (h, i) => h.C.skills[i].cd,
  aim: { 1: { kind: 'line', w: 2.3, spot: 1.1 }, 3: { kind: 'circle' } },
  hurt(h, n) { rage(h, 4 + 70 * n / h.stats.maxHp); }, reset(h) { h.spinEnd = 0; },
  tick(h, dt) { if (h.res > 70 && Math.random() < dt * (h.res - 60) * .3) puff('glow', h.x + rand(-.4, .4), rand(.2, 1.4), h.z + rand(-.4, .4), 0, rand(.8, 1.8), 0, .6, .09, 0, RED, 4, 0, 1); },
};
