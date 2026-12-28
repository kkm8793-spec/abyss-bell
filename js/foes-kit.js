// 적 공통 도구: 행동 대본(제너레이터), 위험 예고와 판정, 투사체, 파동, 공격 차례(토큰), 걷기.
// 판정은 언제나 "바닥에 보이는 예고 모양"과 같은 값으로 한다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, clamp, damp, rand, wrap, yawTo } from './core.js';
import { hurtHero } from './combat.js';
import { settings } from './ui-settings.js';

export const RED = '#ff2a1a';
export const HR = .2;                       // 바닥 예고 판정에서 영웅 반지름(실제 .4보다 후하게)
export const K = {
  spawn: null,                              // foes.js가 넣어 준다(순환 import 방지)
  haz: [], teles: [], maxMelee: 3, maxRanged: 2, pace: 1, crowd: 99,
  tok: { melee: new Set(), ranged: new Set() }, next: { melee: 0, ranged: 0 }, calm: false,
};
const _o = { x: 0, z: 0 };
export const snd = (name, f, vol = 1, rate = 1) => G.audio?.play(name, f ? { x: f.x, z: f.z, vol, rate } : { vol, rate });

// ── 행동 대본 ── 제너레이터가 yield 초 만큼 쉰다(yield 0 = 다음 프레임). f.actT = 대본 시작 후 시간
export function run(f, gen) { const tk = f.token; f.token = null; stopAct(f); f.token = tk; f.act = gen; f.wait = 0; f.fresh = true; f.hitOnce = false; f.wx = f.wz = 0; }
/** 대본을 끊는다. 예고 장판·공격권·자세까지 한 번에 정리 */
export function stopAct(f) {
  const g = f.act; f.act = null; if (g && !f.running) g.return();
  freeToken(f); f.armor = f.ghost = false; f.rvx = f.rvz = 0; f.wx = f.wz = 0; f.sunk = false; if (!f.dead) f.y = 0;
  for (const t of f.teles) killTele(t); f.teles.length = 0;
  f.vuln = 1; if (f.vanish) { f.vanish = f.hidden = false; f.rig.object.visible = true; } if (f.ghostT > 0) { f.ghostT = 0; f.rig.alpha(1); } f.look = '';   // look: 상태 색을 다시 칠하게
}
export function stepAct(f, dt) {
  f.dt = dt; if (f.fresh) { f.fresh = false; f.actT = 0; } else { f.actT += dt; f.wait -= dt; }
  for (let i = 0; f.act && f.wait <= 0 && i < 40; i++) {
    const g = f.act; let r; f.running = true; try { r = g.next(); } finally { f.running = false; }
    if (f.act !== g) { try { g.return(); } catch { /* 이미 끝남 */ } return; }
    if (r.done) { stopAct(f); return; }
    if (!r.value) { f.wait = 0; return; } f.wait += r.value;
  }
}
/** 대본 시계를 0으로(연속기의 다음 동작) */
export const mark = f => { f.actT = 0; f.hitOnce = false; };
export function* till(f, t, fn) { while (f.actT < t - 1e-5) { fn?.(f.dt); yield 0; } }
/** t초까지 기다리며 lock초까지는 영웅 쪽으로 몸과 예고를 돌린다. 그 뒤는 방향 고정 */
export function* aim(f, teles, t, lock, rate = 4) {
  while (f.actT < t - 1e-5) {
    if (f.actT < lock) { const b = f.yaw; turn(f, yawTo(f.x, f.z, f.tx, f.tz), rate, f.dt); const d = wrap(f.yaw - b); if (d) for (const q of teles) { q.yaw += d; if (q.ox || q.oz) { const c = Math.cos(d), s = Math.sin(d), x = q.ox; q.ox = x * c + q.oz * s; q.oz = q.oz * c - x * s; q.x = f.x + q.ox; q.z = f.z + q.oz; } q.dirty = true; } }
    else f.armor = true;   // 겨눔이 끝나면 약한 공격으로는 끊기지 않는다
    yield 0;
  }
}
/** yaw 방향으로 len미터를 t초 시점까지 이동. on(k)이 true면 멈춤. 벽에 막히면 true 반환 */
export function* lunge(f, yaw, len, t, on) {
  const t0 = f.actT, dur = Math.max(t - t0, .04), sx = Math.sin(yaw), cz = Math.cos(yaw), v = len / dur; let wall = false, stop = false; f.ghost = true; f.rvx = sx * v; f.rvz = cz * v;
  while (f.actT < t - 1e-5 && !wall && !stop) {
    const s = v * f.dt, x = f.x, z = f.z, b = G.level.move(f, sx * s, cz * s, f.r * .85);
    if (b && s > .001 && (f.x - x) * sx + (f.z - z) * cz < s * .45) wall = true;
    stop = !!on?.(clamp((f.actT - t0) / dur, 0, 1)); yield 0;
  }
  f.ghost = false; f.rvx = f.rvz = 0; return wall;
}
// 클립마다 정해진 타격 시점(CONTRACT). w초 뒤에 맞도록 클립 길이를 맞추고, 남는 여운(초)을 돌려준다
const HITS = { atk: .5, atk2: .5, cast: .6, shoot: .7, roar: .4, summon: .5, slam: .6, toll: .55, dig: .5 }, HITS_BY = { hound: { atk: .55 }, digger: { atk: .55 }, ringer: { atk: .55 }, bloater: { atk: 1 } };
export function swing(f, clip, w) { const k = HITS_BY[f.type]?.[clip] ?? HITS[clip] ?? .5; f.rig.play(clip, { dur: w / k }); return w / k - w; }

// ── 위험 예고 ──
const DECAL = { circle: 'warn', cone: 'warnCone', line: 'warnLine', ring: 'warnRing' };
/** kind: circle(r) cone(r, arc 반각, yaw) line(w 폭, h 길이, yaw) ring(w 안쪽, r 바깥). t초 뒤가 타격 순간.
 *  small: 졸개의 기본 공격. 설정이 '큰 공격만'이면 그리지 않는다(판정은 같다. 정예는 언제나 그린다)
 *  free: 시전자가 끊겨도 남음. follow: 시전자를 따라감(ox,oz만큼 떨어진 채) */
export function tele(f, kind, o) {
  const t = { f, kind, x: o.x ?? f.x, z: o.z ?? f.z, yaw: o.yaw ?? f.yaw, r: o.r || 0, arc: o.arc || 0, w: o.w || 0, h: o.h || 0, t: o.t, life: o.t, follow: o.follow ?? !o.free, proj: !!o.proj, dirty: false, dead: false, d: null };
  t.ox = t.x - f.x; t.oz = t.z - f.z;
  if (!o.small || settings.zones !== 'big' || f.elite?.length) t.d = G.fx.decal(DECAL[kind], t.x, t.z, { size: t.r, w: t.w, h: t.h, yaw: t.yaw, arc: t.arc, color: o.color || RED, life: o.t, intensity: o.intensity ?? clamp(1.75 - Math.max(t.r * 2, Math.sqrt(t.w * t.h) * 1.6) * .09, .75, 1.6) });   // 넓을수록 은은하게
  K.teles.push(t); if (!o.free) f.teles.push(t); return t;
}
export function killTele(t) { if (t.dead) return; t.dead = true; t.d?.kill?.(); }
export function inside(t, x = G.hero.x, z = G.hero.z, m = HR) {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  switch (t.kind) {
    case 'circle': return d < t.r + m;
    case 'ring': return d > t.w - m && d < t.r + m;
    case 'cone': return d < t.r + m && Math.abs(wrap(Math.atan2(dx, dz) - t.yaw)) < t.arc + Math.asin(Math.min(1, m / Math.max(d, .01)));
    case 'line': { const s = Math.sin(t.yaw), c = Math.cos(t.yaw), a = dx * s + dz * c; return a > -m && a < t.h + m && Math.abs(dx * c - dz * s) < t.w / 2 + m; }
  } return false;
}
/** 예고가 끝난 순간의 판정. 'miss' | hurtHero 결과 */
export function strike(t, k = 1, o = {}) {
  t.done = true; const h = G.hero; if (!h || !inside(t)) return 'miss';
  if (!t.f.boss && t.follow && !G.level.los(t.f.x, t.f.z, h.x, h.z)) return 'miss';
  return hit(t.f, k, { x: t.kind === 'circle' ? t.x : t.f.x, z: t.kind === 'circle' ? t.z : t.f.z, ...o });
}
/** 영웅에게 피해. 정예 속성(서리·흡혈)과 간파 반격 기회도 여기서 */
export function hit(f, k, o = {}) {
  const frost = f.aff?.frost, r = hurtHero({ by: f, dmg: f.dmg * k * (o.far && G.hero.act?.id === 'whirl' ? .4 : 1) /* 회오리는 날아오는 공격을 쳐낸다 */, x: o.x ?? f.x, z: o.z ?? f.z, level: f.level, name: f.name, knock: o.knock ?? 2, element: o.element || (frost ? 'ice' : 'phys'), slow: Math.max(o.slow || 0, frost ? 1.6 : 0) });
  if (r === 'hit') { f.landed = (f.landed || 0) + 1; if (f.aff?.vamp && !f.dead && f.hp < f.maxHp && (f.fed = (f.fed || 0) + 1) <= 8) { f.hp = Math.min(f.maxHp, f.hp + f.maxHp * .1); /* 여덟 번까지: 서로 회복만 하며 끝나지 않는 싸움을 막는다 */ G.fx.burst('heal', f.x, f.h * .6, f.z, { color: '#ff4468', scale: .8 }); G.ui?.number(f.x, f.h + .3, f.z, tr('흡혈'), 'info', '#ff4468'); } if (frost) G.fx.burst('iceBurst', G.hero.x, 1, G.hero.z, { scale: .5 }); }
  else if (r === 'perfect' && !o.far) { if (f.boss) f.poise += f.maxHp * .035; else f.daze = .9; }   // 간파당한 적은 비틀거린다
  return r;
}
/** 몸으로 부딪히는 돌진 판정(대본당 한 번) */
export function contact(f, k, o = {}, pad = .3) { const h = G.hero; if (f.hitOnce || !h || Math.hypot(h.x - f.x, h.z - f.z) > f.r + pad) return null; f.hitOnce = true; return hit(f, k, o); }

// ── 떠도는 위험(투사체·파동·늦게 터지는 것) ── {update(dt)->살아있음, kill(), foe}
export function addHaz(h) { K.haz.push(h); return h; }
export function updateHaz(dt) {
  const L = K.haz; let n = 0; for (let i = 0; i < L.length; i++) { const h = L[i]; if (!h.dead && h.update(dt)) L[n++] = h; else if (!h.dead) { h.dead = true; h.kill?.(); } } L.length = n;
  const Q = K.teles; n = 0; for (let i = 0; i < Q.length; i++) {
    const t = Q[i]; if (t.dead) continue; t.t -= dt; if (t.t < -.12) { t.dead = true; continue; }
    if (t.follow && t.f && !t.done) { const x = t.f.x + t.ox, z = t.f.z + t.oz; if (Math.abs(x - t.x) + Math.abs(z - t.z) > .015) { t.x = x; t.z = z; t.dirty = true; } }
    if (t.dirty) { t.dirty = false; _set.x = t.x; _set.z = t.z; _set.yaw = t.yaw; t.d?.set?.(_set); } Q[n++] = t;
  } Q.length = n;
}
const _set = { x: 0, z: 0, yaw: 0 };
export function clearHaz() { for (const h of K.haz) if (!h.dead) { h.dead = true; h.kill?.(); } K.haz.length = 0; for (const t of K.teles) killTele(t); K.teles.length = 0; }

/** 투사체. homing: 초당 회전(rad). 구르면 그대로 통과한다 */
export function shoot(f, kind, o) {
  const p = G.fx.prop(kind, { color: o.color, scale: o.scale ?? 1 }), sp = o.speed; let x = o.x, z = o.z, y = o.y ?? 1.1, yaw = o.yaw, t = 0, seen = false, puff = 0; p.set(x, y, z, yaw);
  const q = addHaz({ foe: f, type: 'proj', r: (o.r ?? .25) + .28, get x() { return x; }, get z() { return z; }, get vx() { return Math.sin(yaw) * sp; }, get vz() { return Math.cos(yaw) * sp; }, get spent() { return seen; },
    update(dt) {
      t += dt; const h = G.hero; if (o.homing && !seen && h && !(h.stealth > 0) && t < (o.homeT ?? 9)) { const d = wrap(yawTo(x, z, h.x, h.z) - yaw); yaw += clamp(d, -o.homing * dt, o.homing * dt); }
      const n = Math.ceil(sp * dt / .35) || 1; for (let i = 0; i < n; i++) {
        x += Math.sin(yaw) * sp * dt / n; z += Math.cos(yaw) * sp * dt / n;
        if (!seen && h && Math.hypot(h.x - x, h.z - z) < q.r) { seen = true; const r = hit(f, o.k ?? 1, { x: x - Math.sin(yaw), z: z - Math.cos(yaw), far: true, ...o.hit }); if (r === 'hit') { o.pop?.(x, y, z, true); return false; } }
        if (G.level.blocked(x, z, .08)) { o.pop?.(x, y, z, false); return false; }
      }
      if (o.trail && (puff -= dt) <= 0) { puff = .045; o.trail(x, y, z); }
      if (t > (o.life ?? 3)) { o.pop?.(x, y, z, false); return false; }
      p.set(x, y + (o.bob ? Math.sin(t * 5) * .1 : 0), z, yaw); return true;
    }, kill() { p.kill(); } });
  return q;
}
/** 포물선으로 던져 원 안에 떨어진다. kind: fx 소품 이름 또는 {set,kill} */
export function lob(f, kind, x0, y0, z0, x1, z1, { r, t: life, k = 1, color, scale = 1, high = 4, hit: ho, land }) {
  const p = typeof kind === 'string' ? G.fx.prop(kind, { color, scale }) : kind, w = tele(f, 'circle', { x: x1, z: z1, r, t: life, free: true }); let t = 0; p.set(x0, y0, z0);
  return addHaz({ foe: f, type: 'lob', update(dt) {
    t += dt; const u = Math.min(1, t / life); p.set(x0 + (x1 - x0) * u, y0 * (1 - u) + high * 4 * u * (1 - u), z0 + (z1 - z0) * u, t * 5, t * 4); if (u < 1) return true; strike(w, k, { far: true, ...ho }); land?.(x1, z1); return false;
  }, kill() { p.kill(); if (t < life) killTele(w); } });
}
/** 예고 뒤 그 자리에서 터진다. 시전자가 죽어도 남는다 */
export function blast(f, x, z, { r, t: life, k = 1, hit: ho, early = 0, onEarly, boom }) {
  const w = tele(f, 'circle', { x, z, r, t: life, free: true }); let t = 0, e = !onEarly;
  return addHaz({ foe: f, type: 'blast', update(dt) { t += dt; if (!e && t >= life - early) { e = true; onEarly(x, z); } if (t < life) return true; const res = strike(w, k, { far: true, ...ho }); boom?.(x, z, res); return false; }, kill() { if (t < life) killTele(w); } });
}

// ── 퍼지는 소리 고리 ── 틈(gaps)이 있는 얇은 파동. 틈으로 걸어 나가거나 구르기로 통과한다
let ringGeo, ringMat; const ringPool = [];
function ringMesh() {
  if (!ringGeo) {
    const N = 96, pos = [], idx = []; for (let i = 0; i <= N; i++) for (let j = 0; j < 5; j++) pos.push(i / N * Math.PI * 2, j, 0);
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
    ringGeo = new T.BufferGeometry(); ringGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ringGeo.setIndex(idx);
    ringMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { uR: { value: 1 }, uA: { value: 1 }, uT: { value: 0 }, uH: { value: .8 }, uGap: { value: new T.Vector4() }, uN: { value: 0 }, uHalf: { value: 0 }, uC: { value: new T.Color(RED) } },
      vertexShader: `uniform float uR,uH;varying float vA,vV;void main(){vA=position.x;int j=int(position.y+.5);float dr=j==0?-1.9:j==1?-.45:j==2?0.:j==3?.06:.42;float y=j==2?uH:j==3?uH*.35:.05;vV=float(j)/4.;float r=max(.05,uR+dr);gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(vA)*r,y,cos(vA)*r,1.);}`,
      fragmentShader: `uniform float uA,uT,uR,uHalf,uN;uniform vec4 uGap;uniform vec3 uC;varying float vA,vV;
float gd(float g){float d=abs(mod(vA-g+3.14159265,6.2831853)-3.14159265);return d;}
void main(){float b=vV<.25?pow(vV*4.,2.)*.22:vV<.5?mix(.22,1.,pow((vV-.25)*4.,1.5)):vV<.75?1.:1.-(vV-.75)*4.;
float s=.72+.28*sin(vA*46.+uT*7.)*sin(vA*17.-uT*11.);float m=1.;float e=0.;
if(uN>.5){float d=gd(uGap.x);if(uN>1.5)d=min(d,gd(uGap.y));if(uN>2.5)d=min(d,gd(uGap.z));if(uN>3.5)d=min(d,gd(uGap.w));float w=.35/max(uR,1.);m=smoothstep(uHalf-w*.2,uHalf+w*.3,d);e=m*(1.-smoothstep(uHalf,uHalf+w*1.6,d));}
float crest=smoothstep(.36,.5,vV)*(1.-smoothstep(.5,.8,vV));vec3 c=uC*(.75+crest*1.5)+vec3(1.,.55,.18)*(crest*crest*crest*1.1+e*1.4);
gl_FragColor=vec4(c*b*s*m,b*m)*uA;}`,
    });
  }
  let m = ringPool.find(q => !q.userData.busy); if (!m) { m = new T.Mesh(ringGeo, ringMat.clone()); m.frustumCulled = false; m.renderOrder = 6; ringPool.push(m); }
  m.userData.busy = true; if (m.parent !== G.scene) G.scene?.add(m); m.visible = true; return m;
}
/** 보스 방에 들어갈 때 미리 만들어 셰이더 컴파일 끊김을 막는다 */
export function warmRings(n = 4) { const a = []; for (let i = 0; i < n; i++) a.push(ringMesh()); for (const m of a) { m.userData.busy = false; m.visible = false; } }
export function dropRings() { for (const m of ringPool) { m.userData.busy = false; m.visible = false; m.parent?.remove(m); } }
/** hold: 이만큼 r0 크기로 보여 준 뒤(예고) speed로 퍼진다. from: 따라붙을 시전자(예고 동안) */
export function wave(f, x, z, { r0 = 1.4, r1 = 14, speed = 5.5, band = .34, k = 1, gaps = [], half = .3, hold = 0, height = .8, color = '#ff3418', from = null, hit: ho, start }) {
  const m = ringMesh(), u = m.material.uniforms; let R = r0, t = 0, seen = false, go = false; u.uGap.value.set(gaps[0] || 0, gaps[1] || 0, gaps[2] || 0, gaps[3] || 0); u.uN.value = gaps.length; u.uHalf.value = half; u.uC.value.set(color); m.position.set(x, 0, z);
  const inGap = (hx, hz) => { const a = Math.atan2(hx - q.x, hz - q.z), d = Math.max(.6, Math.hypot(hx - q.x, hz - q.z)), pad = .12 / d; for (const g of gaps) if (Math.abs(wrap(a - g)) < half + pad) return true; return false; };
  const q = addHaz({ foe: f, type: 'wave', x, z, speed, band, r1, inGap, get R() { return R; }, get wait() { return Math.max(0, hold - t); }, get spent() { return seen; },
    update(dt) {
      t += dt; if (from && !go) { if (from.dead) return false; q.x = from.x; q.z = from.z; m.position.set(q.x, 0, q.z); }
      if (t < hold) { const s = t / hold; R = r0 + (1 - s * s) * 2.2 + Math.sin(t * 34) * .05 * s; u.uA.value = .2 + .75 * s; u.uH.value = height * (.15 + .6 * s); }   // 숨을 들이쉬듯 모였다가
      else {
        if (!go) { go = true; start?.(); } const p = R; R = r0 + (t - hold) * speed; const h = G.hero; u.uH.value = height; u.uA.value = clamp((r1 - R) / 1.6, 0, 1);
        if (!seen && h && r1 - R > .7) { const d = Math.hypot(h.x - q.x, h.z - q.z);   // 흐려진 끝자락은 아프지 않다
          if (d < R + band && d > p - band - HR) { if (!inGap(h.x, h.z)) { seen = true; hit(f, k, { x: q.x, z: q.z, far: true, knock: 3, ...ho }); } } }
      }
      u.uR.value = R; u.uT.value = t; return R < r1;
    }, kill() { m.userData.busy = false; m.visible = false; } });
  return q;
}

// ── 공격 차례 ──
export function takeToken(f, pool = 'melee') {
  const s = K.tok[pool]; if (s.has(f)) return true; if (s.size >= (pool === 'melee' ? K.maxMelee : K.maxRanged) || G.time < K.next[pool]) return false;
  s.add(f); f.token = pool; K.next[pool] = G.time + rand(.3, .55) * K.pace; return true;
}
export function freeToken(f) { if (f.token) { K.tok[f.token].delete(f); f.token = null; } }

// ── 걷기 ── f.wx,f.wz = 이번 프레임에 원하는 속도(m/s). 실제 이동은 foes.js가 한다
export function turn(f, yaw, rate, dt) { const d = wrap(yaw - f.yaw); f.yaw = wrap(f.yaw + clamp(d * damp(rate * 2.2, dt), -rate * dt * 1.6, rate * dt * 1.6)); }
export function go(f, x, z, sp) {
  let dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if ((!f.los || f.flowT > 0) && !f.lost) { _o.x = _o.z = 0; G.level.flow(f.x, f.z, _o, f.r); if (_o.x || _o.z) { dx = _o.x; dz = _o.z; d = Math.hypot(dx, dz); } }
  if (d < .05) { f.wx = f.wz = 0; return; } sp *= f.slowK; f.wx = dx / d * sp; f.wz = dz / d * sp;
}
/** 영웅 둘레를 want 거리로 돈다 */
export function orbit(f, want, sp, side = f.side) {
  const dx = f.x - f.tx, dz = f.z - f.tz, d = Math.hypot(dx, dz) || 1, rx = dx / d, rz = dz / d, e = clamp((want - d) * 1.4, -1, 1), s = Math.sqrt(Math.max(0, 1 - e * e * .7)) * side; sp *= f.slowK; f.wx = (rx * e + rz * s) * sp; f.wz = (rz * e - rx * s) * sp;
}
/** yaw 방향으로 벽까지의 거리(최대 len) */
export function reach(x, z, yaw, len, r = .3) { const p = G.level.clamp(x + Math.sin(yaw) * len, z + Math.cos(yaw) * len, x, z, r); return Math.max(.6, Math.hypot(p.x - x, p.z - z)); }
export const ahead = (f, d, a = 0) => ({ x: f.x + Math.sin(f.yaw + a) * d, z: f.z + Math.cos(f.yaw + a) * d });
