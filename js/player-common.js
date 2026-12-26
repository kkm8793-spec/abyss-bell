// 영웅 공용 도구: 대상 고르기, 타격 처리, 투사체, 예약·연출 묶음. 세 직업 파일이 함께 쓴다.
import { G, clamp, rand, wrap } from './core.js';
import { ELEM, hurtFoe } from './combat.js';

export const live = f => !f.dead && !f.hidden;
export const BONY = { skel: 1, archer: 1 };
const D = { x: 0, z: 0 };
/** 항아리·봉인 부수기(총괄 담당의 고리). 공격이 실제로 닿는 순간마다 부른다 */
export const smash = (x, z, r) => { G.smash?.(x, z, r); };
/** 부채꼴 공격용: 중심 = 앞으로 range*0.5, 반지름 = range*0.6 */
export const smashCone = (h, yaw, range) => smash(h.x + Math.sin(yaw) * range * .5, h.z + Math.cos(yaw) * range * .5, range * .6);

// ── 소리 ──
const SO = { x: 0, z: 0, vol: 1, rate: 1 };
export function snd(name, x, z, vol = 1, rate = 1) { if (!G.audio) return; SO.x = x; SO.z = z; SO.vol = vol; SO.rate = rate; G.audio.play(name, SO); }

// ── 파티클 1개(매 프레임 부르는 용도라 인자 객체를 재사용) ──
const P = {};
export function puff(sprite, x, y, z, vx, vy, vz, life, size, size1, color, intensity = 2, grav = 0, drag = 1, add = 1, stretch = 0, delay = 0) {
  P.sprite = sprite; P.x = x; P.y = y; P.z = z; P.vx = vx; P.vy = vy; P.vz = vz; P.life = life; P.size = size; P.size1 = size1; P.color = color; P.intensity = intensity;
  P.grav = grav; P.drag = drag; P.add = add; P.stretch = stretch; P.delay = delay; P.rot = Math.random() * 6.28; P.spin = stretch ? 0 : rand(-3, 3); G.fx.spawn(P);
}
/** 원형으로 퍼지거나(speed>0) 모이는(speed<0) 파티클 고리 */
export function halo(sprite, n, x, y, z, r, speed, life, size, size1, color, intensity = 3, vy = 0, drag = 3, stretch = 0, grav = 0) {
  const a0 = Math.random() * 6.28;
  for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + rand(-.12, .12), s = Math.sin(a), c = Math.cos(a), v = speed * rand(.75, 1.2); puff(sprite, x + s * r, y, z + c * r, s * v, vy * rand(.6, 1.4), c * v, life * rand(.7, 1.15), size * rand(.7, 1.3), size1, color, intensity, grav, drag, sprite === 'smoke' ? 0 : 1, stretch); }
}
/** 곧은 빛줄기(번개 함수의 흔들림을 0으로) */
export const cutLine = (x0, y0, z0, x1, y1, z1, color, width = .12, life = .16) => G.fx.lightning({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, { color, width, life, jag: 0, branches: 0 });

// ── 영웅 소유 물체(투사체·장판·예약). 지역 이동이나 되살리기 때 영웅이 한꺼번에 지운다 ──
export const later = (h, t, fn) => h.add({ t, up(dt) { if ((this.t -= dt) > 0) return false; fn(); return true; } });
/** dur 동안 매 프레임 fn(k, dt). 자연히 끝나면 done, 어떻게 끝나든 end */
export const during = (h, dur, fn, done, end) => h.add({ t: 0, up(dt) { this.t += dt; const k = Math.min(1, this.t / dur); fn(k, dt); if (k < 1) return false; done?.(); return true; }, end });
/** 뜬 채로 사라지는 소품: dur 동안 fn(p, k, dt)로 움직이고 지운다 */
export function propFx(h, kind, opt, dur, fn, done) { const p = G.fx.prop(kind, opt); if (!p) return null; during(h, dur, (k, dt) => fn(p, k, dt), done, () => p.kill()); return p; }

// ── 대상 고르기 ──
const SC = { x: 0, y: 0, on: true };
/** 화면 안쪽(가장자리·위아래 단추 자리 제외)에 보이는가. 자동 조준이 안 보이는 곳을 고르지 않게 한다 */
export function seen(x, z) { const g = G.gfx; if (!g?.screen || typeof innerWidth === 'undefined') return true; g.screen(x, 1, z, SC); return SC.x > innerWidth * .05 && SC.x < innerWidth * .95 && SC.y > innerHeight * .1 && SC.y < innerHeight * .88; }
/** 원뿔 안에서 가장 알맞은 적. 점수 = 거리 + 각도 * wa - 우선값. yaw가 null이면 가까운 적 */
export function pickFoe(h, max, yaw = null, half = Math.PI, wa = 2.2, bonus = null) {
  let best = null, bs = 1e9; const L = G.level;
  for (const f of G.foes) {
    if (!live(f)) continue; const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz) - f.r; if (d > max) continue;
    let s = Math.max(0, d); if (yaw !== null) { const a = Math.abs(wrap(Math.atan2(dx, dz) - yaw)); if (a > half && d > .4) continue; s += a * wa; }
    if (f.awake === false) s += 1.5; if (f.invuln) s += 4; if (d > 3 && !seen(f.x, f.z)) s += 5; if (bonus) s -= bonus(f);
    if (s < bs && (!L || d < .6 || L.los(h.x, h.z, f.x, f.z))) { bs = s; best = f; }
  }
  return best;
}
/** 가장 많이 맞는 지점. 적 위치와 적 둘의 중간을 후보로 본다 */
export function bestSpot(h, range, radius, out) {
  const F = G.foes, L = G.level; let bs = 0; const n = F.length;
  const test = (x, z) => {
    const d = Math.hypot(x - h.x, z - h.z); if (d > range) { const k = range / d; x = h.x + (x - h.x) * k; z = h.z + (z - h.z) * k; }
    let s = 0; for (const f of F) { if (!live(f)) continue; const e = Math.hypot(f.x - x, f.z - z); if (e < radius + f.r * .5) s += (f.boss ? 4 : f.elite?.length ? 2 : 1) * (1.25 - .5 * e / (radius + f.r)); }
    s -= d * .05; if (s > 0 && d > 3 && !seen(x, z)) s *= .3; if (s > bs && (!L || L.los(h.x, h.z, x, z))) { bs = s; out.x = x; out.z = z; }
  };
  for (let i = 0; i < n; i++) { const a = F[i]; if (!live(a) || Math.hypot(a.x - h.x, a.z - h.z) > range + radius) continue; test(a.x, a.z); let c = 0; for (let j = i + 1; j < n && c < 5; j++) { const b = F[j]; if (!live(b) || Math.hypot(a.x - b.x, a.z - b.z) > radius * 1.9) continue; c++; test((a.x + b.x) / 2, (a.z + b.z) / 2); } }
  return bs > 0;
}
/** 적의 등 뒤에 서 있는가 */
export const behind = (h, f) => Math.abs(wrap(Math.atan2(f.x - h.x, f.z - h.z) - (f.yaw || 0))) < 1.1;

// ── 타격 ──
/** list의 적을 한 번에 때린다. o: {mul, element, skill, knock, ox, oz(밀어내는 중심), dirX, dirZ, crit(f)|true, noProc, fx, fxScale, color, y, stop, shake, sound, vol, each(f,dmg), sneak: 은신을 쓰지 않는 간접 피해}
 *  반환 {n, dmg, kills}(재사용되는 객체) */
const R = { n: 0, dmg: 0, kills: 0 };
export function strike(h, list, o) {
  let k = 1, bony = false, fxN = 0, n = 0, dmg = 0, kills = 0;
  if (h.stealth > 0 && !o.sneak && list.some(live)) { k = 3; h.reveal(true); }
  for (const f of list) {
    if (!live(f)) continue;
    let dx, dz; if (o.dirX !== undefined) { dx = o.dirX; dz = o.dirZ; } else { dx = f.x - (o.ox ?? h.x); dz = f.z - (o.oz ?? h.z); const d = Math.hypot(dx, dz); if (d < .01) { dx = Math.sin(h.yaw); dz = Math.cos(h.yaw); } else { dx /= d; dz /= d; } }
    const crit = typeof o.crit === 'function' ? o.crit(f) : o.crit, x = f.x, z = f.z, y = Math.min(f.h ?? 1.8, 2.6) * .58;
    const d = hurtFoe(f, { mul: o.mul * k, element: o.element, skill: o.skill, dir: { x: dx, z: dz }, knock: o.knock, stagger: o.stagger, crit, noProc: o.noProc, minor: o.minor });
    if (!(d > 0)) continue; n++; dmg += d; if (f.dead) kills++; if (BONY[f.type]) bony = true;
    if (o.fx && fxN++ < 7) G.fx.burst(o.fx, x - dx * f.r * .6, o.y ?? y, z - dz * f.r * .6, { color: o.color ?? ELEM[o.element || 'phys'], scale: (o.fxScale ?? 1) * (k > 1 ? 1.5 : 1), dirX: dx, dirZ: dz });
    if (crit && fxN < 8) star(x - dx * f.r * .5, y, z - dz * f.r * .5, o.color ?? '#ffffff', 1.1);
    o.each?.(f, d);
  }
  if (n) {
    if (o.stop) G.hitstop(k > 1 ? Math.max(.09, o.stop) : o.stop * (kills ? 1.25 : 1)); if (o.shake) G.shake(o.shake * (1 + Math.min(4, n - 1) * .08));
    if (o.sound !== null) snd(o.sound ?? (bony ? 'hitBone' : 'hit'), o.ox ?? h.x, o.oz ?? h.z, o.vol ?? .9);
    if (k > 1) { snd('crit', h.x, h.z, 1, .8); G.input?.vibrate?.(28); }
    h.fightT = 4;
  }
  R.n = n; R.dmg = dmg; R.kills = kills; return R;
}
/** 십자 섬광: 치명타·정확한 타격의 마침표 */
export function star(x, y, z, color, s = 1) { puff('flare', x, y, z, 0, 0, 0, .16, 1.5 * s, .2, color, 7, 0, 0, 1); puff('glow', x, y, z, 0, 0, 0, .12, 1.2 * s, .4, '#ffffff', 5, 0, 0, 1); }

// ── 투사체 ──
/** o: {x,y,z,yaw,speed,range,r,prop,propOpt,scale,homing(rad/s),target,pierce,spin, onHit(f)->true면 소멸, onEnd(x,y,z,wall), trail(x,y,z,dt,p)} */
export function shoot(h, o) {
  const fx = G.fx, p = o.prop ? fx.prop(o.prop, o.propOpt || {}) : null; if (p && o.scale) p.scale(o.scale); p?.set(o.x, o.y ?? 1.15, o.z, o.yaw);
  return h.add({
    x: o.x, y: o.y ?? 1.15, z: o.z, yaw: o.yaw, left: o.range, hit: o.pierce ? new Set() : null, t: 0, prop: p, o,
    up(dt) {
      if (dt <= 0) return false; this.t += dt;
      if (o.homing) { let f = o.target; if (!f || !live(f)) f = o.target = seek(this.x, this.z, this.yaw, o.seekR ?? 5, .9); if (f) { const w = wrap(Math.atan2(f.x - this.x, f.z - this.z) - this.yaw), m = o.homing * dt; this.yaw += clamp(w, -m, m); } }
      const step = Math.min(this.left, o.speed * dt), n = Math.max(1, Math.ceil(step / .35)), s = Math.sin(this.yaw) * step / n, c = Math.cos(this.yaw) * step / n;
      for (let i = 0; i < n; i++) {
        this.x += s; this.z += c;
        if (shut(this.x, this.z, .1)) { smash(this.x, this.z, .5); this.x -= s; this.z -= c; o.onEnd?.(this.x, this.y, this.z, true, this); return true; }
        for (const f of G.foes) { if (!live(f) || this.hit?.has(f) || Math.hypot(f.x - this.x, f.z - this.z) > (o.r ?? .35) + f.r) continue; this.hit?.add(f); if (o.onHit(f, this)) return true; }
      }
      smash(this.x, this.z, .5); this.left -= step; o.trail?.(this.x, this.y, this.z, dt, this); p?.set(this.x, this.y, this.z, this.yaw, 0, o.spin ? this.t * o.spin : 0);
      if (this.left <= .001) { o.onEnd?.(this.x, this.y, this.z, false, this); return true; } return false;
    },
    end() { p?.kill(); },
  });
}
/** 날아가는 것이 벽이나 키 큰 소품에 막히나. 낮은 소품 위로는 넘어간다: 보이는 적은 맞힐 수 있어야 한다 */
export const shut = (x, z, r) => { const L = G.level; return !!L && (L.barred ? L.barred(x, z, r) : L.blocked(x, z, r)); };
export function seek(x, z, yaw, r, half) { let b = null, bs = r; for (const f of G.foes) { if (!live(f)) continue; const d = Math.hypot(f.x - x, f.z - z) - f.r; if (d >= bs || (d > .8 && Math.abs(wrap(Math.atan2(f.x - x, f.z - z) - yaw)) > half)) continue; bs = d; b = f; } return b; }

/** 벽에 막히지 않는 착지점 */
export function landing(h, x, z, out = D) { const c = G.level?.clamp(x, z, h.x, h.z, h.r); if (c && Number.isFinite(c.x) && Number.isFinite(c.z)) { out.x = c.x; out.z = c.z; } else { out.x = c ? h.x : x; out.z = c ? h.z : z; } return out; }
/** 서서히 꺼지는 순간 조명 */
export const flashLight = (x, y, z, color, intensity, dist, life) => G.fx.light(x, y, z, { color, intensity, dist, life });
