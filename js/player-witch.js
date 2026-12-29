// 강령술사: 원혼 화살, 망자 소환(실제로 싸우는 해골), 뼈창, 시체 폭발, 백골 거인, 흩어지기
// 흐름: 적을 잡으면 시체가 9초 남는다(보랏빛 표식) → 그 자리에서 해골을 일으키거나 터뜨린다. 표식이 밝으면 지금 터뜨릴 때다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, V, clamp, damp, lerp, rand, wrap, yawTo } from './core.js';
import { ELEM, addStatus, corpses, corpsesIn, foesIn, healHero } from './combat.js';
import { cutLine, during, flashLight, halo, landing, later, live, pickFoe, propFx, puff, seen, shoot, shut, smash, snd, strike } from './player-common.js';
import * as MODEL from './model.js';

const VIO = '#a94dff', DEEP = '#6420d8', SOUL = '#cf96ff', PALE = '#f1dcff', WHITE = '#ffffff', ROT = '#7f9a3a', GORE = '#ff4d8a', BONE = '#d8ccb0', DUST = '#5a5060';
ELEM.soul ??= '#d3a2ff';   // 피해 숫자 색
const TAU = Math.PI * 2, HIT = { atk: .5, atk2: .5, shoot: .7 }, KEEP = 9, FOCUS = 3;
const O = { x: 0, z: 0 }, O2 = { x: 0, z: 0 }, FL = { x: 0, z: 0 }, TIP = V(), HEAD = V(), DS = {}, POSE = { x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, look: null }, LOOK = { x: 0, y: 1.3, z: 0 };
const W = h => h.necro ||= { marks: new Map(), seen: new WeakSet(), allies: [], giant: null, knight: null, focus: null, focusT: 0, taunt: 2.5, souls: 0, fy: h.yaw, orb: 0 };
const staff = h => { const o = TIP; h.rig.tip(o); if (!Number.isFinite(o.x) || Math.hypot(o.x - h.x, o.z - h.z) > 3) { o.x = h.x + Math.sin(h.yaw) * .7; o.y = 1.5; o.z = h.z + Math.cos(h.yaw) * .7; } return o; };
const sees = (x0, z0, x1, z1) => !G.level || G.level.los(x0, z0, x1, z1);
/** 십자 섬광(공용 star보다 덜 하얗게: 뼈가 빛에 묻히지 않도록) */
const glint = (x, y, z, s = 1) => { puff('flare', x, y, z, 0, 0, 0, .17, 1.5 * s, .2, SOUL, 3.6, 0, 0); puff('glow', x, y, z, 0, 0, 0, .1, .8 * s, .3, PALE, 1.8, 0, 0); };
const weigh = f => f.boss ? 4 : f.elite?.length ? 2 : 1;

// ───────────── 뼈 소품: 갈비(rib) · 큰 창(lance) · 조각(shard). 종류마다 드로콜 하나 ─────────────
function tube(out, pts, rad, { n = 7, ridge = .16, twist = 0, sq = 1, dark = 0 } = {}) {
  const b = out.p.length / 3, m = pts.length, t = V(), a = V(), c = V(), ref = V(); let last = null;
  for (let i = 0; i < m; i++) {
    const p = pts[i], q = pts[Math.min(m - 1, i + 1)], o = pts[Math.max(0, i - 1)], k = i / (m - 1); t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
    if (!last) { ref.set(1, 0, 0); if (Math.abs(t.x) > .8) ref.set(0, 1, 0); a.crossVectors(ref, t).normalize(); last = a.clone(); } else a.copy(last).addScaledVector(t, -last.dot(t)).normalize(); last.copy(a); c.crossVectors(t, a);
    for (let j = 0; j < n; j++) { const g = j / n * TAU + twist * k, r = rad(k) * (1 + (j % 2 ? ridge : -ridge)), u = Math.cos(g) * r, v = Math.sin(g) * r * sq; out.p.push(p[0] + a.x * u + c.x * v, p[1] + a.y * u + c.y * v, p[2] + a.z * u + c.z * v); out.k.push(k, (j % 2 ? .35 : -.35) - dark); }
    if (i) for (let j = 0; j < n; j++) { const A = b + (i - 1) * n + j, B = b + (i - 1) * n + (j + 1) % n; out.i.push(A, B, A + n, B, B + n, A + n); }
  }
}
const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const SHAPE = {
  rib(o) { // 땅에서 솟아 +z로 휘는 갈비뼈, 높이 약 2.2m
    tube(o, curve(11, t => [Math.sin(t * 3) * .05, -.35 + 2.55 * Math.sin(t * 1.45), 1.25 * t * t * t]), t => .17 * (1 - t) ** .7 * (1 + .22 * Math.sin(t * 24) * (1 - t)) + .004, { n: 7, sq: .72 });
    tube(o, curve(4, t => [.05 + t * .3, .75 + t * .5, .12 - t * .12]), t => .065 * (1 - t) + .003, { n: 5 }); tube(o, curve(4, t => [-.04 - t * .24, 1.2 + t * .42, .3 + t * .05]), t => .05 * (1 - t) + .003, { n: 5 });
  },
  lance(o) { // +z로 뻗은 비틀린 뼈창, 길이 약 4.4m(끝 z=1.7)
    tube(o, curve(26, t => [Math.sin(t * 9) * .03 * (1 - t), Math.cos(t * 9) * .03 * (1 - t), -2.7 + 4.4 * t]), t => (t < .72 ? .15 + .07 * t + .035 * Math.sin(t * 46) : .235 * ((1 - t) / .28) ** .8) + .003, { n: 6, ridge: .24, twist: 7 });
    for (const s of [0, Math.PI]) tube(o, curve(30, t => { const a = s + t * 11, r = .25 * Math.sin(Math.min(1, t * 1.6) * 1.57) * (1 - t * .75); return [Math.sin(a) * r, Math.cos(a) * r, -2.4 + 3.5 * t]; }), t => .055 * Math.sin((t * .92 + .08) * Math.PI) + .004, { n: 5, dark: .15 });
    for (let i = 0; i < 11; i++) { const a = i * 2.4, z = -2.2 + i * .27, l = .62 - i * .03, s = Math.sin(a), c = Math.cos(a); tube(o, curve(4, t => [s * (.12 + l * .75 * t), c * (.12 + l * .75 * t), z + .1 - l * 1.1 * t * t]), t => .07 * (1 - t) + .003, { n: 5 }); }
  },
  shard(o) { tube(o, curve(5, t => [.04 * Math.sin(t * 3), 0, -.27 + .54 * t]), t => t < .2 ? .075 - t * .17 : .042 * (1 - t) ** .5 + .003, { n: 5, ridge: .2 }); },
};
const POOL = {}, CAP = { rib: 84, lance: 9, shard: 84 }, M4 = new T.Matrix4(), QU = new T.Quaternion(), EU = new T.Euler(), P3 = V(), S3 = V();
let boneMat = null;
const boneMaterial = () => boneMat ||= new T.ShaderMaterial({
  side: T.DoubleSide, uniforms: { uC: { value: new T.Color('#8a2cff') } },
  vertexShader: 'attribute vec2 aK;attribute vec4 iA;varying vec3 vN,vP,vW;varying vec2 vK;varying vec4 vA;void main(){vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;vP=position;vK=aK;vA=iA;gl_Position=projectionMatrix*viewMatrix*w;}',
  // iA: x 사라짐 0..1, y 달아오름, z 무늬 씨앗
  fragmentShader: `uniform vec3 uC;varying vec3 vN,vP,vW;varying vec2 vK;varying vec4 vA;
float h1(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(!gl_FrontFacing)N=-N;float s=vA.z*17.,n=vn(vP*8.+s),g=vn(vP*23.+s);
vec3 b=mix(vec3(.20,.15,.11),vec3(.86,.78,.60),smoothstep(.12,.72,n*.5+g*.35+vK.y*.42+.08));
float d=max(0.,dot(N,normalize(vec3(.62,.74,.18)))),low=smoothstep(-.15,.7,vW.y);vec3 c=b*(.10+.10*N.y+.86*d)*mix(.35,1.,low);
float r=pow(1.-max(0.,dot(N,V)),2.6);c+=uC*r*(.35+1.5*vA.y);float k=1.-smoothstep(0.,.06,abs(vn(vP*5.5+s*1.7)-.5));c+=uC*k*vA.y*3.4;c+=uC*smoothstep(.5,0.,vK.x)*vA.y*.9;
if(vA.x>0.){float q=n*.6+g*.4;if(q<vA.x*1.05)discard;c+=mix(uC,vec3(1.),.4)*smoothstep(.13,0.,q-vA.x*1.05)*4.5;}gl_FragColor=vec4(c,1.);}`,
});
function pool(kind) {
  let P = POOL[kind]; if (!P) {
    const o = { p: [], k: [], i: [] }, n = CAP[kind], g = new T.BufferGeometry(); SHAPE[kind](o); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(o.k, 2)); g.setIndex(o.i); g.computeVertexNormals();
    const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), m = new T.InstancedMesh(g, boneMaterial(), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute('iA', a); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.visible = false; m.name = 'witch-' + kind; M4.makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, M4); P = POOL[kind] = { m, a, on: new Array(n).fill(false), live: 0 };
  }
  if (G.scene && P.m.parent !== G.scene) G.scene.add(P.m); return P;
}
/** 뼈 하나. set(x,y,z,yaw,pitch,roll,크기,높이배율), look(달아오름, 사라짐), kill(). 모자라면 null */
function bone(kind, heat = 1) {
  const P = pool(kind), i = P.on.indexOf(false); if (i < 0) return null; P.on[i] = true; P.live++; P.m.visible = true; let hi = P.m.count; if (P.live === 1) hi = 0; P.m.count = Math.max(hi, i + 1); const A = P.a.array, sd = Math.random(); A[i * 4] = 0; A[i * 4 + 1] = heat; A[i * 4 + 2] = sd; P.a.needsUpdate = true;
  return {
    dead: false, sd,
    set(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, sy = 1, order = 'YXZ') { if (this.dead) return; EU.set(pitch, yaw, roll, order); QU.setFromEuler(EU); M4.compose(P3.set(x, y, z), QU, S3.set(s, s * sy, s)); P.m.setMatrixAt(i, M4); P.m.instanceMatrix.needsUpdate = true; },
    look(ht, fade = 0) { if (this.dead) return; A[i * 4] = fade; A[i * 4 + 1] = ht; P.a.needsUpdate = true; },
    kill() { if (this.dead) return; this.dead = true; P.on[i] = false; M4.makeScale(0, 0, 0); P.m.setMatrixAt(i, M4); P.m.instanceMatrix.needsUpdate = true; if (--P.live <= 0) { P.live = 0; P.m.visible = false; P.m.count = 1; } },
  };
}
/** 땅을 뚫고 솟았다가 타서 사라지는 갈비뼈들. list: [{x,z,yaw,pitch,s,delay}] */
function erupt(h, list, life = .7, heat = 1.4) {
  const B = []; for (const q of list) { if (G.level?.blocked(q.x, q.z, .05)) continue; const b = bone('rib', heat); if (b) B.push([b, q, q.delay || 0]); } if (!B.length) return;
  let end = 0; for (const b of B) end = Math.max(end, b[2]); end += life;
  h.add({ t: 0, up(dt) {
    this.t += dt; for (const [b, q, d] of B) { const t = this.t - d; if (t < 0) { b.set(0, -9, 0, 0, 0, 0, .001); continue; } const u = Math.min(1, t / .11), up = 1 - (1 - u) ** 3, pop = 1 + .28 * Math.sin(Math.min(1, t / .2) * Math.PI), k = clamp((t - life * .55) / (life * .45), 0, 1), s = q.s || 1; b.set(q.x, -2.3 * s * (1 - up), q.z, q.yaw, q.pitch || 0, q.roll || 0, s, pop); b.look(heat * (1 - k * .3), k); if (!q.in) { q.in = true; if (q.dust !== false) { puff('smoke', q.x, .15, q.z, rand(-.8, .8), rand(.4, 1), rand(-.8, .8), .6, .45, 1.3, DUST, 1, 0, 2, 0); puff('shard', q.x, .2, q.z, rand(-2, 2), rand(2, 5), rand(-2, 2), .5, .13, .06, BONE, 1.3, -14, .5, 0); } } }
    return this.t >= end;
  }, end() { for (const b of B) b[0].kill(); } });
}
const crown = (x, z, n, r, o = {}) => { const a0 = o.a0 ?? rand(TAU); return Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU + rand(-.12, .12), q = r * rand(.92, 1.08); return { x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, yaw: a + (o.inn ? Math.PI : 0), pitch: (o.lean ?? .35) * rand(.8, 1.2), s: (o.s ?? 1) * rand(.82, 1.15), delay: (o.delay || 0) + (o.jit ? rand(o.jit) : 0) + (o.wave ? i * o.wave : 0) }; }); };
/** 사방으로 튀는 뼛조각(바닥에 튕긴다) */
function shrapnel(h, x, y, z, n, v, o = {}) {
  const B = []; for (let i = 0; i < n; i++) { const b = bone('shard', o.heat ?? 1.2); if (!b) break; const a = o.yaw !== undefined ? o.yaw + rand(-1, 1) * (o.arc ?? .8) : i / n * TAU + rand(-.3, .3), s = v * rand(.55, 1.15); B.push({ b, x, y, z, vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy: rand(2, 6.5), a: rand(TAU), p: rand(TAU), w: rand(-16, 16), s: rand(.7, 1.5) * (o.s ?? 1) }); } if (!B.length) return; const T1 = o.life ?? .85;
  h.add({ t: 0, up(dt) { this.t += dt; const k = clamp((this.t - T1 * .5) / (T1 * .5), 0, 1); for (const q of B) { q.vy -= 17 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < .07) { q.y = .07; q.vy *= -.32; q.vx *= .55; q.vz *= .55; q.w *= .5; } q.p += q.w * dt; q.b.set(q.x, q.y, q.z, q.a, q.p, 0, q.s); q.b.look(1.2 * (1 - k) + .4, k); if (this.t < .3 && Math.random() < dt * 26) puff('glow', q.x, q.y, q.z, 0, 0, 0, .22, .2, .02, VIO, 3, 0, 0); } return this.t >= T1; }, end() { for (const q of B) q.b.kill(); } });
}

// ───────────── 영혼 ─────────────
/** 떠올랐다가 강령술사에게 빨려 오는 영혼. o: {gain, heal, size, color, delay} */
function wisp(h, x, y, z, o = {}) {
  const w = W(h), got = () => { if (o.gain) h.gain(o.gain); if (o.heal) healHero(o.heal, true); }; if (w.souls >= 26 || h.dead) { got(); return; } w.souls++;
  const a = rand(TAU), v0 = rand(1.4, 3), c = o.color || SOUL, sz = o.size ?? .3; let vx = Math.sin(a) * v0, vz = Math.cos(a) * v0, vy = rand(2.4, 3.8), acc = 0;
  h.add({ x, y, z, t: -(o.delay || 0), up(dt) {
    this.t += dt; if (this.t < 0 || dt <= 0) return false; if (h.dead) return true; const k = Math.min(1, this.t / .6), dx = h.x - this.x, dy = h.y + 1.05 - this.y, dz = h.z - this.z, d = Math.hypot(dx, dy, dz) || 1, f = (4 + k * k * 110) * dt / d, q = Math.exp(-(1.4 + k * 3.6) * dt);
    vx = (vx + dx * f) * q; vy = (vy + dy * f) * q; vz = (vz + dz * f) * q; this.x += vx * dt; this.y = Math.max(.15, this.y + vy * dt); this.z += vz * dt;
    if (d < .6 || this.t > 2.4) { got(); puff('ring', h.x, h.y + 1.05, h.z, 0, 0, 0, .2, .3, 1.1 + sz, c, 1.6, 0, 0); puff('glow', h.x, h.y + 1.05, h.z, 0, 0, 0, .2, 1 + sz * 2, .2, c, 1.8, 0, 0); if (sz > .25) snd('orbHit', h.x, h.z, .2, rand(1.5, 1.9)); return true; }
    for (acc += dt; acc > .016; acc -= .016) { puff('glow', this.x, this.y, this.z, 0, .2, 0, .3, sz, .02, c, 3.4, 0, 0); if (Math.random() < .4) puff('flame', this.x, this.y, this.z, -vx * .08, .5, -vz * .08, .34, sz * 1.5, .06, VIO, 2, 0, 1); }
    return false;
  }, end() { w.souls--; } });
}
/** 새로 생긴 시체에서 영혼이 나오고, 쓸 수 있는 시체에는 표식을 단다. 폭발 범위에 적이 있으면 밝아진다 */
function corpseMarks(h, dt) {
  const w = W(h), S = h.C.skills[3], R = S.radius * .85, A = G.input?.aiming, on = A && A.slot === 3 && !A.cancel && !h.dead; let pick = null;
  if (on) { const d = S.range * clamp(A.k ?? 1, 0, 1), p = landing(h, h.x + Math.sin(A.yaw) * d, h.z + Math.cos(A.yaw) * d, O); pick = gather(p.x, p.z, S.radius); }
  for (const c of corpses) {
    if (!w.seen.has(c)) { w.seen.add(c); if (G.time - c.t < .3 && Math.hypot(c.x - h.x, c.z - h.z) < 17 && !h.dead) { const n = c.r > 1.2 ? 6 : c.r > .55 ? 3 : 1; G.fx.burst('souls', c.x, .5, c.z, { color: SOUL, scale: n > 1 ? .8 : .45 }); for (let i = 0; i < n; i++) wisp(h, c.x, .8, c.z, { gain: 6, size: .36, delay: .12 + i * .09 }); } }
    const age = G.time - c.t; let m = w.marks.get(c); if (c.used || age >= KEEP || age < .25 || Math.hypot(c.x - h.x, c.z - h.z) > 15) { if (m) { m.kill(); w.marks.delete(c); } continue; }
    if (!m) { if (w.marks.size >= 14) continue; m = G.fx.decal('rune', c.x, c.z, { size: .5, color: VIO, intensity: .35, fadeIn: .35 }); w.marks.set(c, m); }
    let near = 0; for (const f of G.foes) if (live(f) && Math.hypot(f.x - c.x, f.z - c.z) < R + f.r) near++; const sel = pick?.includes(c), left = KEEP - age, dim = left < 2 ? .45 + .45 * Math.sin(left * 11) : 1;
    DS.x = c.x; DS.z = c.z; DS.size = (.36 + c.r * .35) * (sel ? 1.6 : near ? 1.12 : 1); DS.color = sel ? PALE : near ? SOUL : VIO; DS.intensity = (sel ? 2.4 : near ? .75 + .25 * Math.sin(G.time * 9) : .32) * dim; m.set(DS);
    if (dt > 0 && Math.random() < dt * (sel ? 40 : near ? 15 : 7)) { const a = rand(TAU), r = rand(.1, .4); puff(near || sel ? 'flame' : 'glow', c.x + Math.sin(a) * r, .12, c.z + Math.cos(a) * r, Math.cos(a) * .5, rand(.7, 1.5) * (sel ? 1.6 : 1), -Math.sin(a) * .5, rand(.5, .9), near || sel ? .42 : .17, .03, sel ? SOUL : VIO, near || sel ? 1.6 : 2.4, 0, .6); }
  }
  for (const [c, m] of w.marks) if (!corpses.includes(c)) { m.kill(); w.marks.delete(c); }
}
/** 조준점 가까운 순서로 시체 4구까지 */
const gather = (x, z, r) => corpsesIn(x, z, r).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 4);

// ───────────── 원혼 화살 ─────────────
function soul(h, a, i) {
  const S = h.C.skills[0], big = i === 2, o = staff(h), f = a.target && live(a.target) ? a.target : null, w = W(h), sd = rand(TAU); let ot = 0; snd('castDark', o.x, o.z, big ? .6 : .32, big ? 1.05 : rand(1.5, 1.75)); if (big) { snd('wail', o.x, o.z, .3, 1.35); h.push(-Math.sin(h.yaw) * 1.2, -Math.cos(h.yaw) * 1.2); G.shake(.1); flashLight(o.x, 1.5, o.z, VIO, 20, 6, .2); }
  G.fx.burst('arcane', o.x, o.y, o.z, { color: SOUL, scale: big ? .85 : .42, dirX: Math.sin(h.yaw), dirZ: Math.cos(h.yaw) });
  shoot(h, { x: o.x, z: o.z, y: 1.2, yaw: h.yaw + (big || !f ? 0 : i ? -.32 : .32), speed: big ? 12.5 : 16, range: S.range * (big ? 1.15 : 1.05), r: big ? .75 : .4, pierce: big, prop: 'skull', propOpt: { color: big ? VIO : '#b45cff', trail: !big }, scale: big ? 1.95 : .85, homing: big ? 4.6 : 7.5, target: f, seekR: big ? 7 : 5,
    onHit(g, p) {
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), r = strike(h, [g], { mul: big ? S.mul * 1.5 : S.mul, element: 'soul', knock: big ? 3.2 : 1.3, dirX: s, dirZ: c, stop: big ? .04 : .02, shake: big ? .16 : .06, sound: big ? 'hit2' : 'orbHit', vol: .55, color: SOUL }); w.focus = g; w.focusT = FOCUS;
      if (r.n) wisp(h, g.x, 1, g.z, { gain: big ? 5 : 4, size: .2 }); G.fx.burst('souls', g.x, 1, g.z, { color: VIO, scale: big ? .55 : .35 }); puff('ring', g.x, 1.1, g.z, 0, 0, 0, .22, .3, big ? 2.4 : 1.3, SOUL, 2.2, 0, 0); if (!big) return true;
      glint(g.x, 1.2, g.z, 1); let n = null, bs = 7; for (const q of G.foes) { if (!live(q) || p.hit.has(q)) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bs && Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw)) < 1.5) { bs = d; n = q; } } p.o.target = n; if (!n) p.o.homing = 0; return false;
    },
    onEnd(x, y, z) { G.fx.burst('souls', x, y, z, { color: SOUL, scale: big ? .9 : .4 }); if (big) halo('streak', 10, x, y, z, .3, 6, .25, .1, 0, SOUL, 4, .5, 1, 1.8); },
    trail(x, y, z, dt, p) { // 뱀처럼 흔들리며 난다
      p.y = 1.2 + Math.sin(p.t * 9 + sd) * (big ? .14 : .1); p.yaw += Math.cos(p.t * 13 + sd) * (big ? .5 : 1.5) * dt; const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      for (ot += dt; ot > .016; ot -= .016) {
        if (big) { for (let j = 0; j < 3; j++) { const q = p.t * 12 + j / 3 * TAU, r = .52; puff('glow', x + c * Math.sin(q) * r, p.y + Math.cos(q) * r, z - s * Math.sin(q) * r, -s * 2, 0, -c * 2, .34, .24, .02, j ? SOUL : PALE, 3.6, 0, 1); } puff('flame', x - s * .4 + rand(-.2, .2), p.y + rand(-.1, .3), z - c * .4 + rand(-.2, .2), -s * 2, rand(.3, 1.2), -c * 2, rand(.35, .55), 1.05, .1, Math.random() < .5 ? VIO : DEEP, 2.4, 0, 1); }
        else { puff('flame', x - s * .25, p.y + .05, z - c * .25, -s + rand(-.3, .3), rand(.1, .6), -c + rand(-.3, .3), rand(.24, .4), .46, .04, VIO, 2.2, 0, 1); puff('glow', x + c * Math.sin(p.t * 20) * .2, p.y, z - s * Math.sin(p.t * 20) * .2, 0, 0, 0, .3, .13, .01, PALE, 3, 0, 0); }
      }
    } });
}
const cue = (h, i) => { const o = staff(h), n = i === 2 ? 9 : 4; for (let j = 0; j < n; j++) { const a = rand(TAU), r = i === 2 ? .8 : .5; puff('glow', o.x + Math.sin(a) * r, o.y + rand(-.3, .3), o.z + Math.cos(a) * r, -Math.sin(a) * r * 7, 0, -Math.cos(a) * r * 7, .14, .17, .04, SOUL, 4, 0, 0); } if (i === 2) snd('swing', h.x, h.z, .35, 1.1); };
const atk = [
  { clip: 'atk1', dur: .42, hit: .35, cancel: .5, next: .84, lunge: 0, step: 0, move: .6, arc: cue, fn: soul },
  { clip: 'atk2', dur: .42, hit: .35, cancel: .5, next: .84, lunge: 0, step: 0, move: .6, arc: cue, fn: soul },
  { clip: 'atk3', dur: .6, hit: .42, cancel: .56, next: .9, lunge: 0, step: 0, move: .4, arc: cue, fn: soul },
];

// ───────────── 해골 전사 ─────────────
/** 가려는 쪽으로 걷는다. 영웅·동료·적과 겹치지 않게 자기만 비켜선다. 반환: 실제로 움직인 비율 */
function walk(h, a, tx, tz, v, dt) {
  let dx = tx - a.x, dz = tz - a.z; const d = Math.hypot(dx, dz); if (d > .05) { dx /= d; dz /= d; } else dx = dz = 0;
  const L = G.level; if (L && d > 1 && L.blocked(a.x + dx * .8, a.z + dz * .8, a.r * .9)) for (const q of [.6, -.6, 1.15, -1.15, 1.7, -1.7]) { const s = Math.sin(q * a.side), c = Math.cos(q * a.side), x = dx * c + dz * s, z = dz * c - dx * s; if (!L.blocked(a.x + x * .8, a.z + z * .8, a.r * .9)) { dx = x; dz = z; break; } }
  const k = damp(9, dt); a.vx += (dx * v - a.vx) * k; a.vz += (dz * v - a.vz) * k; let px = 0, pz = 0; const off = (x, z, r, g) => { const ex = a.x - x, ez = a.z - z, e = Math.hypot(ex, ez) || .01; if (e < r) { px += ex / e * (r - e) * g; pz += ez / e * (r - e) * g; } };
  off(h.x, h.z, a.r + .62, 7); for (const b of W(h).allies) if (b !== a) off(b.x, b.z, a.r + b.r + .25, 5); for (const g of [W(h).giant, W(h).knight]) if (g && g !== a) off(g.x, g.z, a.r + g.r + .2, 6); for (const f of G.foes) if (live(f)) off(f.x, f.z, a.r + f.r, 8);
  const x0 = a.x, z0 = a.z, mx = (a.vx + px) * dt, mz = (a.vz + pz) * dt; if (L) L.move(a, mx, mz, a.r); else { a.x += mx; a.z += mz; } if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) { a.x = h.x; a.z = h.z; } const want = v * dt; return want > 1e-5 && d > .6 ? Math.hypot(a.x - x0, a.z - z0) / want : 1;
}
function face(a, yaw, rate, dt) { a.yaw = wrap(a.yaw + wrap(yaw - a.yaw) * damp(rate, dt)); }
function draw(h, a, dt, look) { const far = Math.hypot(a.x - h.x, a.z - h.z) > 22; a.rig.object.visible = !far; POSE.x = a.x; POSE.z = a.z; POSE.y = a.y; POSE.yaw = a.yaw; POSE.vx = a.vx; POSE.vz = a.vz; if (look) { LOOK.x = look.x; LOOK.z = look.z; POSE.look = LOOK; } else POSE.look = null; a.rig.update(dt, POSE); }
/** 연기로 흩어졌다가 강령술사 곁에 나타난다(멀거나 끼었을 때) */
function rejoin(h, a) { G.fx.burst('shadowPuff', a.x, .9, a.z, { color: SOUL, scale: .6 }); const y = h.yaw + Math.PI + rand(-1, 1), c = G.level?.clamp(h.x + Math.sin(y) * 1.5, h.z + Math.cos(y) * 1.5, h.x, h.z, a.r), ok = c && Number.isFinite(c.x); a.x = ok ? c.x : h.x; a.z = ok ? c.z : h.z; a.vx = a.vz = 0; a.stuck = 0; a.act = null; a.target = null; a.rig.stop(); G.fx.burst('shadowPuff', a.x, .9, a.z, { color: SOUL, scale: .6 }); snd('shadow', a.x, a.z, .25, 1.4); }
function chooseFoe(h, a, reach) {
  const w = W(h); let best = null, bs = 1e9; for (const f of G.foes) {
    if (!live(f) || f.awake === false && f !== h.target) continue; if (Math.hypot(f.x - h.x, f.z - h.z) - f.r > 13) continue; const d = Math.hypot(f.x - a.x, f.z - a.z) - f.r; if (d > reach) continue;
    let s = d; if (f === w.focus && w.focusT > 0) s -= 4.5; if (f === a.target) s -= 1; if (f.invuln) s += 6; if (!a.ranged) for (const b of w.allies) if (b !== a && b.target === f && !f.boss) s += 1.1; if (s < bs && sees(a.x, a.z, f.x, f.z)) { bs = s; best = f; }
  } return best;
}
/** 적의 눈을 잠깐 자기에게 돌린다 */
function taunt(a, t) { const L = G.lure; if (L && L.until > G.time && !L.bone) return; G.lure = a.lure = { x: a.x, z: a.z, until: G.time + t, bone: true }; puff('flare', a.x, a.big ? 4 : a.tall ? 3.2 : 2.1, a.z, 0, .4, 0, .35, a.big ? 2.4 : a.tall ? 1.7 : 1.2, .1, SOUL, 4, 0, 0); }
const lureTick = a => { if (!a.lure) return; if (G.lure !== a.lure) { a.lure = null; return; } if (G.time >= a.lure.until) { G.lure = a.lure = null; return; } a.lure.x = a.x; a.lure.z = a.z; };
const unlure = a => { if (a.lure && G.lure === a.lure) G.lure = null; a.lure = null; };
export function skeleton(h, x, z, strong, ranged) {
  const w = W(h), S = h.C.skills[1], rig = MODEL.createRig(ranged ? 'archer' : 'skel', { scale: strong ? 1.16 : 1, tint: strong ? '#fff6ff' : '#e4d8ff' }), yaw = w.focus && live(w.focus) ? yawTo(x, z, w.focus.x, w.focus.z) : h.yaw;
  const a = { rig, x, z, y: 0, yaw: Number.isFinite(yaw) ? yaw : 0, r: .34, vx: 0, vz: 0, t: 0, life: 22, rise: strong ? .8 : .95, strong, ranged, target: null, pickT: 0, act: null, cd: rand(.05, .35), stuck: 0, side: Math.random() < .5 ? 1 : -1, slot: 0, gone: 0, fly: null, lure: null, alt: false };
  rig.aura(strong ? '#c26bff' : '#8a3dff', strong ? 1.15 : .7); rig.glow('#b45cff', strong ? 1.6 : 1); rig.object.castShadow = false; G.scene?.add(rig.object); rig.play('rise', { dur: a.rise }); const sh = G.fx.decal('shadow', x, z, { size: .55, color: '#000000', intensity: .8 });
  /** 무너진다. burst: 마지막 충성 폭발을 낼 수 있는 끝인가 */
  a.fall = (burst, dx = Math.sin(a.yaw), dz = Math.cos(a.yaw), force = 3) => {
    if (a.gone) return; a.gone = 1e-4; a.act = a.target = a.fly = null; unlure(a); const i = w.allies.indexOf(a); if (i >= 0) w.allies.splice(i, 1); sh?.kill(); rig.tint('#8a3dff', .45); rig.die(dx, dz, force); G.fx.burst('bone', a.x, .9, a.z, { color: BONE, scale: .7 }); G.fx.burst('souls', a.x, .6, a.z, { color: SOUL, scale: .5 }); snd('hitBone', a.x, a.z, .4, .8);
    if (burst && h.tal('raiseBurst') && !h.dead) { const px = a.x, pz = a.z; boomFx(h, px, pz, .72, 0); smash(px, pz, 2.4); strike(h, foesIn(px, pz, 2.4), { sneak: true, mul: S.mul * 2.4, element: 'soul', skill: true, knock: 5, ox: px, oz: pz, noProc: true, stop: .02, sound: 'hit2', vol: .5, color: SOUL }); }
  };
  a.up = dt => {
    a.t += dt; lureTick(a); if (h.dead && !a.gone) a.fall(false);
    if (a.gone) { a.gone += dt; a.vx = a.vz = 0; draw(h, a, dt); rig.object.castShadow = false; if (a.gone > .55) rig.dissolve(Math.min(1, (a.gone - .55) / .6), VIO); return a.gone > 1.15; }
    if (a.fly) { const q = a.fly; q.t += dt; const k = Math.min(1, q.t / q.T); a.x = lerp(q.x0, q.x1, k); a.z = lerp(q.z0, q.z1, k); a.y = Math.sin(k * Math.PI) * 2.1; a.vx = a.vz = 0; for (let i = 0; i < 2; i++) puff('flame', a.x + rand(-.3, .3), a.y + rand(.3, 1.5), a.z + rand(-.3, .3), 0, 1, 0, .4, .8, .08, i ? VIO : DEEP, 2.6, 0, 1); draw(h, a, dt); if (k >= 1) { a.y = 0; a.fly = null; q.done(); } return false; }
    if (a.rise > 0) { a.rise -= dt; a.life -= dt; if (dt > 0 && Math.random() < dt * 24) puff('flame', a.x + rand(-.4, .4), .1, a.z + rand(-.4, .4), 0, rand(1, 2.4), 0, .5, .5, .05, VIO, 2, 0, .5); draw(h, a, dt); return false; }
    if ((a.life -= dt) <= 0) { a.fall(true); return false; } if (a.cd > 0) a.cd -= dt; const hd = Math.hypot(h.x - a.x, h.z - a.z);
    if (hd > 17) rejoin(h, a); if ((a.pickT -= dt) <= 0 || a.target && !live(a.target)) { a.pickT = .22; a.target = a.act ? a.act.f : hd > 13.5 ? null : chooseFoe(h, a, 12); }
    const f = a.target;
    if (a.act) { // 공격 중
      const c = a.act; c.t += dt; if (live(c.f) && c.t < c.at) face(a, yawTo(a.x, a.z, c.f.x, c.f.z), 12, dt); const lunge = !ranged && c.t > c.at - .12 && c.t < c.at && live(c.f) && Math.hypot(c.f.x - a.x, c.f.z - a.z) > c.f.r + .8; walk(h, a, a.x + Math.sin(a.yaw) * 2, a.z + Math.cos(a.yaw) * 2, lunge ? 4 : 0, dt);
      if (!c.hit && c.t >= c.at) { c.hit = true; ranged ? arrow(h, a, c.f, S) : blow(h, a, c.f, S); } if (c.t >= c.dur) { a.act = null; a.cd = ranged ? rand(.5, .8) : rand(.3, .55); }
    } else if (f) {
      const d = Math.hypot(f.x - a.x, f.z - a.z) - f.r, yaw = yawTo(a.x, a.z, f.x, f.z), reach = ranged ? 7.5 : 1.02;
      if (d < reach) { face(a, yaw, 14, dt); walk(h, a, ranged && d < 3 ? a.x * 2 - f.x : a.x, ranged && d < 3 ? a.z * 2 - f.z : a.z, ranged && d < 3 ? 3 : 0, dt); if (a.cd <= 0) { const clip = ranged ? 'shoot' : (a.alt = !a.alt) ? 'atk' : 'atk2', dur = ranged ? .95 : .74; a.act = { f, t: 0, dur, at: dur * HIT[clip], hit: false }; rig.play(clip, { dur }); if (!ranged) snd('swing', a.x, a.z, .16, rand(.8, 1)); } }
      else { let tx = f.x, tz = f.z; if (!ranged && d < 3.5) { let i = 0; for (const b of w.allies) { if (b === a) break; if (b.target === f && !b.ranged) i++; } const q = yawTo(f.x, f.z, h.x, h.z) + RING[i % 6], r = f.r + .72; tx += Math.sin(q) * r; tz += Math.cos(q) * r; }   // 한 적을 둘러싼다
        const m = walk(h, a, tx, tz, 5.3, dt); face(a, Math.atan2(a.vx, a.vz), 12, dt); a.stuck = m < .25 ? a.stuck + dt : Math.max(0, a.stuck - dt * 2); if (a.stuck > .7) { a.stuck = 0; a.side = -a.side; a.target = null; a.pickT = .6; } }
    } else { // 강령술사 앞에 부채꼴로 늘어선다
      const n = w.allies.length, i = w.allies.indexOf(a), b = ranged ? Math.PI + (i % 2 ? .5 : -.5) : (i - (n - 1) / 2) * Math.min(.85, 3 / n), q = w.fy + b, r = ranged ? 1.7 : 2.1; let tx = h.x + Math.sin(q) * r, tz = h.z + Math.cos(q) * r; const clear = hd < 2.5 || sees(a.x, a.z, h.x, h.z); if (!clear && G.level?.flow) { G.level.flow(a.x, a.z, FL); if (Number.isFinite(FL.x) && (FL.x || FL.z)) { tx = a.x + FL.x * 3; tz = a.z + FL.z * 3; } } else if (G.level?.blocked(tx, tz, .3)) { tx = h.x; tz = h.z; }
      const d = Math.hypot(tx - a.x, tz - a.z), m = walk(h, a, tx, tz, d < .35 ? 0 : Math.min(hd > 6 ? 8 : 6.2, .6 + d * 3.4), dt); if (Math.hypot(a.vx, a.vz) > .7) face(a, Math.atan2(a.vx, a.vz), 11, dt); else face(a, w.fy, 5, dt); a.stuck = m < .25 && hd > 3 ? a.stuck + dt : 0; if (a.stuck > 1.3) rejoin(h, a);
    }
    if (dt > 0 && Math.random() < dt * (strong ? 9 : 4)) puff('flame', a.x + rand(-.22, .22), rand(.5, 1.6), a.z + rand(-.22, .22), 0, rand(.5, 1.1), 0, .5, .32, .04, VIO, 1.7, 0, .5);
    if (a.life < 1.6 && Math.random() < dt * 20) puff('glow', a.x + rand(-.3, .3), rand(.2, 1.7), a.z + rand(-.3, .3), 0, 1.6, 0, .5, .14, .02, SOUL, 3, 0, 0); if (sh) { DS.x = a.x; DS.z = a.z; DS.size = .55; DS.color = '#000000'; DS.intensity = .8; sh.set(DS); } draw(h, a, dt, f); return false;
  };
  a.end = () => { unlure(a); sh?.kill(); const i = w.allies.indexOf(a); if (i >= 0) w.allies.splice(i, 1); rig.object.parent?.remove(rig.object); rig.dispose(); };
  w.allies.push(a); h.add(a); return a;
}
const RING = [.7, -.7, 1.75, -1.75, 2.75, -2.75];
const power = a => a.strong ? 1.5 : 1;
function blow(h, a, f, S) {
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw); smash(a.x + s, a.z + c, .9); G.fx.slash({ x: a.x, y: 1.05, z: a.z, yaw: a.yaw, radius: 1.45, arc: 1.9, tilt: a.alt ? .5 : -.3, reverse: !a.alt, color: VIO, color2: PALE, dur: .16, width: .5, intensity: a.strong ? 2.6 : 1.7, sparks: 2 }); if (!live(f) || Math.hypot(f.x - a.x, f.z - a.z) > f.r + 1.65) return;
  strike(h, [f], { sneak: true, minor: true, mul: S.mul * power(a), element: 'soul', skill: true, knock: a.strong ? 2 : 1.2, stagger: 0, noProc: true, ox: a.x, oz: a.z, fx: 'swordHit', fxScale: .35, color: SOUL, sound: 'hitBone', vol: .3 });
}
function arrow(h, a, f, S, k = power(a), y = 1.25, scale = 1) {
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw), yaw = live(f) ? yawTo(a.x, a.z, f.x, f.z) : a.yaw; snd('bow', a.x, a.z, .35, 1.15);
  shoot(h, { x: a.x + s * .4, z: a.z + c * .4, y, yaw, speed: 19, range: 10, r: .3 * scale, prop: 'arrow', propOpt: { color: SOUL }, scale, homing: 2, target: live(f) ? f : null, onHit(g, p) { strike(h, [g], { sneak: true, mul: S.mul * k, element: 'soul', skill: true, knock: 1.5, stagger: 0, noProc: true, dirX: Math.sin(p.yaw), dirZ: Math.cos(p.yaw), fx: 'swordHit', fxScale: .35, color: SOUL, sound: 'arrowHit', vol: .35 }); return true; }, trail(x, y, z) { puff('glow', x, y, z, 0, 0, 0, .26, .2, .02, VIO, 3, 0, 0); }, onEnd: (x, y, z) => puff('flare', x, y, z, 0, 0, 0, .14, .8, .1, SOUL, 3, 0, 0) });
}

// ───────────── 망자 소환 ─────────────
function raise(h) {
  const S = h.C.skills[1], w = W(h), n = h.tal('raise3') ? 3 : 2, cap = h.tal('raise3') ? 6 : 4, fx = G.fx, x0 = h.x, z0 = h.z;
  const sites = () => corpsesIn(h.x, h.z, S.range).filter(c => sees(h.x, h.z, c.x, c.z)).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).slice(0, n);
  snd('castDark', x0, z0, .7, .85); fx.decal('rune', x0, z0, { size: 2.2, color: VIO, intensity: 1, life: .85, fadeIn: .12 }); halo('glow', 14, x0, .15, z0, 1.7, -1.5, .55, .2, .03, SOUL, 4, 3.4, 1); for (const c of sites()) { fx.decal('ring', c.x, c.z, { size: 1.2, color: SOUL, intensity: 2, life: .3 }); for (let i = 0; i < 8; i++) puff('glow', c.x + rand(-.7, .7), rand(.9, 1.7), c.z + rand(-.7, .7), 0, -4, 0, .28, .2, .03, SOUL, 4, 0, 0); }
  h.start({ id: 'raise', clip: 'raise', dur: .62, slot: 1, cancelSkill: .37, cancelDodge: .32, cancelAtk: .4, cancelMove: .4, move: .2, turn: false,
    up(a) { if (a.t < .31) for (const s of ['L', 'R']) { h.rig.hand(TIP, s); if (Number.isFinite(TIP.x) && Math.hypot(TIP.x - h.x, TIP.z - h.z) < 3) puff('flame', TIP.x, TIP.y, TIP.z, 0, 1.2, 0, .3, .5, .06, VIO, 2.6, 0, 1); } },
    ev: [[.31, () => {
      const C = sites(), front = w.focus && live(w.focus) ? yawTo(h.x, h.z, w.focus.x, w.focus.z) : h.yaw; if (!h.leg('boneknight')) while (w.allies.length + n > cap) w.allies[0].fall(true); snd('skelRise', h.x, h.z, .9, .9); snd('dig', h.x, h.z, .5, .8); G.shake(.34); G.input?.vibrate?.(24); if (h.leg('boneknight')) { muster(h, S, C, n, cap, front); return; }
      for (let i = 0; i < n; i++) {
        const c = C[i]; let x, z; if (c) { c.used = true; x = c.x; z = c.z; } else { const y = front + (i - (n - 1) / 2) * .95, p = landing(h, h.x + Math.sin(y) * 2, h.z + Math.cos(y) * 2); x = p.x; z = p.z; } const p = G.level?.clamp(x, z, h.x, h.z, .34); if (p && Number.isFinite(p.x) && G.level.blocked(x, z, .34)) { x = p.x; z = p.z; }
        later(h, i * .07, () => { if (h.dead) return; skeleton(h, x, z, !!c, h.tal('raiseMage') && i === n - 1).raised = true; fx.burst('boneRise', x, 0, z, { color: VIO, scale: c ? 1.15 : .85 }); fx.beam(x, z, { color: c ? SOUL : VIO, height: c ? 5.5 : 3.4, width: c ? .8 : .5, life: .55 }); erupt(h, crown(x, z, c ? 6 : 4, c ? .85 : .65, { s: c ? .62 : .42, lean: .42, jit: .06 }), c ? .75 : .55, 1.6); flashLight(x, 1.2, z, VIO, c ? 34 : 20, 6, .4); halo('streak', c ? 12 : 6, x, .3, z, .5, 2, .45, .1, 0, SOUL, 4, 6, .6, 2); if (c) { smash(x, z, 1.4); glint(x, 1, z, 1.3); strike(h, foesIn(x, z, 1.4), { sneak: true, mul: S.mul, element: 'soul', skill: true, knock: 4, ox: x, oz: z, noProc: true, sound: null, color: SOUL }); } if (i === 0) smash(x, z, 1.2); });
      }
    }]] });
}

// ───────────── 전설 '혼자 걷는 기사' ─────────────
/** 무리 하나(4명, 늘어나는 무리면 6명)를 한 몸에 담은 해골 기사. mul: 해골 하나치에 곱하는 한 번의 무게(노린 적), side: 함께 베인 적의 몫 */
const KN = { scale: 1.6, life: 22, reach: 2.75, half: 1.2, dur: 1.3, mul: 1.2, side: .3, arrow: 1.6 };
/** 시체의 혼과 먼저 일어난 해골을 모아 기사 하나를 일으킨다. 기사가 서 있으면 힘을 되찾아 준다 */
function muster(h, S, C, n, cap, front) {
  const w = W(h), fx = G.fx, k0 = w.knight, c0 = C[0]; let x, z; if (k0) { x = k0.x; z = k0.z; } else { const p = c0 || landing(h, h.x + Math.sin(front) * 2.2, h.z + Math.cos(front) * 2.2); x = p.x; z = p.z; const q = G.level?.clamp(x, z, h.x, h.z, .5); if (q && Number.isFinite(q.x) && G.level.blocked(x, z, .5)) { x = q.x; z = q.z; } }
  const gift = (gx, gz) => { cutLine(gx, .6, gz, x, 1.4, z, VIO, .16, .24); cutLine(gx, .6, gz, x, 1.4, z, PALE, .05, .18); };
  for (const c of C) { c.used = true; gift(c.x, c.z); fx.burst('boneRise', c.x, 0, c.z, { color: VIO, scale: .8 }); smash(c.x, c.z, 1.4); strike(h, foesIn(c.x, c.z, 1.4), { sneak: true, mul: S.mul, element: 'soul', skill: true, knock: 4, ox: c.x, oz: c.z, noProc: true, sound: null, color: SOUL }); }
  for (const a of [...w.allies]) if (a.raised) { gift(a.x, a.z); a.fall(true); }   // 흩어진 해골은 기사에게 뼈를 내준다
  const strong = C.length / n; if (k0) { k0.mend(strong, n); return; }
  later(h, .08, () => { if (h.dead || w.knight) return; boneKnight(h, S, x, z, strong, n, cap); fx.burst('boneRise', x, 0, z, { color: VIO, scale: 1.7 }); fx.beam(x, z, { color: SOUL, height: 7, width: 1.1, life: .6 }); fx.shock(x, .5, z, { radius: 3.4, strength: .45, life: .35 }); fx.decal('crack', x, z, { size: 1.7, color: VIO, intensity: 2.8, life: 2.4 }); erupt(h, crown(x, z, 9, 1.15, { s: .8, lean: .45, jit: .08 }), .85, 1.7); flashLight(x, 1.4, z, VIO, 36, 8, .45); halo('streak', 14, x, .3, z, .7, 2.4, .5, .11, 0, SOUL, 4, 7, .6, 2.2); smash(x, z, 1.6); });
}
/** 커다란 해골 기사 하나. 느리고 무겁게 휘둘러 앞의 적을 함께 벤다. 시체 폭발의 제물이 되지 않도록 allies와 따로 둔다(w.knight) */
function boneKnight(h, S, x, z, strong, n, cap) {
  const w = W(h), fx = G.fx, rig = MODEL.createRig('skel', { scale: KN.scale * (cap > 4 ? 1.08 : 1), tint: '#cfc6e6' }), horns = [-1, 1].map(q => [bone('rib', 1.5), q]).filter(q => q[0]), yaw = w.focus && live(w.focus) ? yawTo(x, z, w.focus.x, w.focus.z) : h.yaw;
  const a = { rig, tall: true, x, z, y: 0, yaw: Number.isFinite(yaw) ? yaw : 0, r: .5, vx: 0, vz: 0, t: 0, life: KN.life, rise: 1.05, pow: 1 + .5 * strong, fury: 0, target: null, pickT: 0, act: null, cd: .1, shot: 1.2, stuck: 0, side: 1, gone: 0, lure: null, alt: false, stepT: 0 };
  rig.aura('#a94dff', .95); rig.glow('#b45cff', 2.2); rig.object.castShadow = false; G.scene?.add(rig.object); rig.play('rise', { dur: a.rise }); const sh = fx.decal('shadow', x, z, { size: .9, color: '#000000', intensity: .85 });
  /** 투구 양옆의 뿔 */
  const hornsAt = (k, fade) => { rig.head(HEAD); const s = Math.sin(a.yaw), c = Math.cos(a.yaw), ok = Number.isFinite(HEAD.x) && Math.hypot(HEAD.x - a.x, HEAD.z - a.z) < 3; for (const [b, q] of horns) { b.set((ok ? HEAD.x : a.x) + c * q * .2 - s * .06, (ok ? HEAD.y : 2.5) + .08, (ok ? HEAD.z : a.z) - s * q * .2 - c * .06, a.yaw + q * 1.75, .5, 0, .3 * k); b.look(1.3 + a.fury * 1.2, fade); } };
  const blast = r => { boomFx(h, a.x, a.z, r / 3.2, 0); smash(a.x, a.z, r); strike(h, foesIn(a.x, a.z, r), { sneak: true, mul: S.mul * 2.4 * n, element: 'soul', skill: true, knock: 6, ox: a.x, oz: a.z, noProc: true, stop: .03, sound: 'hitHeavy', vol: .55, color: SOUL }); };
  a.fall = (burst, dx = Math.sin(a.yaw), dz = Math.cos(a.yaw), force = 3.5) => {
    if (a.gone) return; a.gone = 1e-4; a.act = a.target = null; unlure(a); if (w.knight === a) w.knight = null; sh?.kill(); rig.tint('#8a3dff', .45); rig.die(dx, dz, force); fx.burst('bone', a.x, 1.5, a.z, { color: BONE, scale: 1.4 }); fx.burst('souls', a.x, 1, a.z, { color: SOUL, scale: .9 }); snd('hitBone', a.x, a.z, .7, .6); snd('foeDie2', a.x, a.z, .4, .8); if (burst && h.tal('raiseBurst') && !h.dead) blast(3.2);
  };
  /** 다시 부르면: 시간이 처음으로 돌아가고 시체만큼 더 강해진다. '마지막 충성'이면 낡은 뼈를 터뜨려 벗는다 */
  a.mend = (k, m) => { n = m; a.life = KN.life; a.pow = Math.max(a.pow, 1 + .5 * k); a.fury = 1; if (!a.act) rig.play('roar', { dur: .6 }); if (a.rise <= 0) taunt(a, 2); fx.burst('boneRise', a.x, 0, a.z, { color: VIO, scale: 1.3 }); fx.decal('ring', a.x, a.z, { size: 2, color: SOUL, intensity: 2, life: .4 }); fx.beam(a.x, a.z, { color: SOUL, height: 5, width: .8, life: .45 }); halo('glow', 14, a.x, .4, a.z, 1.8, -5, .35, .22, .03, SOUL, 4, 3, 0); flashLight(a.x, 1.6, a.z, VIO, 26, 7, .35); if (h.tal('raiseBurst')) blast(3.2); };
  /** '다시 일어난 것들': 터진 시체의 혼을 먹는다. 6초 더 버티고 다음 한 번이 1.5배 */
  a.feed = (gx, gz) => { a.life = Math.min(KN.life, a.life + 6); a.fury = 1; cutLine(gx, .6, gz, a.x, 1.6, a.z, VIO, .16, .26); cutLine(gx, .6, gz, a.x, 1.6, a.z, PALE, .05, .2); fx.decal('ring', a.x, a.z, { size: 1.5, color: SOUL, intensity: 1.8, life: .35 }); halo('glow', 9, a.x, .5, a.z, 1.5, -5, .3, .2, .03, SOUL, 4, 2.6, 0); snd('orbHit', a.x, a.z, .4, .8); };
  a.up = dt => {
    a.t += dt; lureTick(a); if (h.dead && !a.gone) a.fall(false);
    if (a.gone) { a.gone += dt; a.vx = a.vz = 0; draw(h, a, dt); hornsAt(1, Math.min(1, a.gone / .4)); rig.object.castShadow = false; if (a.gone > .55) rig.dissolve(Math.min(1, (a.gone - .55) / .6), VIO); return a.gone > 1.15; }
    if (a.rise > 0) { a.rise -= dt; a.life -= dt; if (dt > 0 && Math.random() < dt * 30) puff('flame', a.x + rand(-.7, .7), .1, a.z + rand(-.7, .7), 0, rand(1, 3), 0, .5, .7, .06, VIO, 2, 0, .5); draw(h, a, dt); hornsAt(clamp(1 - a.rise / .5, .001, 1), 0); if (a.rise <= 0) { rig.play('roar', { dur: .55 }); snd('skelRise', a.x, a.z, .5, .6); taunt(a, 1.8); } return false; }
    if ((a.life -= dt) <= 0) { a.fall(true); return false; } if (a.cd > 0) a.cd -= dt; if (a.shot > 0) a.shot -= dt; const hd = Math.hypot(h.x - a.x, h.z - a.z);
    if (hd > 17) rejoin(h, a); if ((a.pickT -= dt) <= 0 || a.target && !live(a.target)) { a.pickT = .22; if (!h.leg('boneknight')) { a.fall(false); return false; } a.target = a.act ? a.act.f : hd > 13.5 ? null : chooseFoe(h, a, 12); }
    const f = a.target;
    if (a.act) { // 크게 휘두르는 중: 닿기 직전에 한 걸음 내딛는다
      const c = a.act; c.t += dt; if (live(c.f) && c.t < c.at) face(a, yawTo(a.x, a.z, c.f.x, c.f.z), 8, dt); const step = c.t > c.at - .2 && c.t < c.at && live(c.f) && Math.hypot(c.f.x - a.x, c.f.z - a.z) > c.f.r + 1.3; walk(h, a, a.x + Math.sin(a.yaw) * 2, a.z + Math.cos(a.yaw) * 2, step ? 5 : 0, dt); if (!c.hit && c.t >= c.at) { c.hit = true; cleave(h, a, c.f, S, cap); } if (c.t >= c.dur) { a.act = null; a.cd = .3; }
    } else if (f) {
      const d = Math.hypot(f.x - a.x, f.z - a.z) - f.r; if (h.tal('raiseMage') && a.shot <= 0 && d > .4 && d < 9) { a.shot = 2.4; puff('flare', a.x, 2.6, a.z, 0, 0, 0, .18, 1.3, .1, SOUL, 4, 0, 0); arrow(h, a, f, S, KN.arrow * a.pow, 2.3, 1.7); }   // 해골 술사: 걷거나 숨을 고르는 사이 뼈 화살을 던진다
      if (d < 1.6) { face(a, yawTo(a.x, a.z, f.x, f.z), 11, dt); walk(h, a, a.x, a.z, 0, dt); if (a.cd <= 0) { a.alt = !a.alt; a.act = { f, t: 0, dur: KN.dur, at: KN.dur * HIT.atk, hit: false }; rig.play('atk', { dur: KN.dur }); snd('swing2', a.x, a.z, .3, .62); } }
      else { const m = walk(h, a, f.x, f.z, 5, dt); face(a, Math.atan2(a.vx, a.vz), 10, dt); a.stuck = m < .25 ? a.stuck + dt : Math.max(0, a.stuck - dt * 2); if (a.stuck > .7) { a.stuck = 0; a.side = -a.side; a.target = null; a.pickT = .6; } }
    } else { // 강령술사의 한 걸음 앞을 지킨다
      const q = w.fy + .35; let tx = h.x + Math.sin(q) * 2.5, tz = h.z + Math.cos(q) * 2.5; const clear = hd < 2.8 || sees(a.x, a.z, h.x, h.z); if (!clear && G.level?.flow) { G.level.flow(a.x, a.z, FL); if (Number.isFinite(FL.x) && (FL.x || FL.z)) { tx = a.x + FL.x * 3; tz = a.z + FL.z * 3; } } else if (G.level?.blocked(tx, tz, .45)) { tx = h.x; tz = h.z; }
      const d = Math.hypot(tx - a.x, tz - a.z), m = walk(h, a, tx, tz, d < .4 ? 0 : Math.min(hd > 6 ? 8 : 6, .6 + d * 3), dt); if (Math.hypot(a.vx, a.vz) > .7) face(a, Math.atan2(a.vx, a.vz), 9, dt); else face(a, w.fy, 4, dt); a.stuck = m < .25 && hd > 3.4 ? a.stuck + dt : 0; if (a.stuck > 1.3) rejoin(h, a);
    }
    const v = Math.hypot(a.vx, a.vz); if (v > .8 && (a.stepT -= dt * v) <= 0) { a.stepT = 1.5; snd('slam', a.x, a.z, .08, 1.6); puff('smoke', a.x, .1, a.z, rand(-.4, .4), .4, rand(-.4, .4), .6, .4, 1.1, DUST, 1, 0, 1.5, 0); }
    if (dt > 0 && Math.random() < dt * (12 + a.fury * 16)) puff('flame', a.x + rand(-.4, .4), rand(.7, 2.6), a.z + rand(-.4, .4), 0, rand(.6, 1.4), 0, .5, .48, .05, a.fury ? SOUL : VIO, 1.8, 0, .5);
    if (a.life < 1.6 && Math.random() < dt * 26) puff('glow', a.x + rand(-.5, .5), rand(.3, 2.6), a.z + rand(-.5, .5), 0, 1.8, 0, .5, .16, .02, SOUL, 3, 0, 0); if (sh) { DS.x = a.x; DS.z = a.z; DS.size = .9; DS.color = '#000000'; DS.intensity = .85; sh.set(DS); } draw(h, a, dt, f); hornsAt(1, 0); return false;
  };
  a.end = () => { unlure(a); sh?.kill(); if (w.knight === a) w.knight = null; for (const [b] of horns) b.kill(); rig.object.parent?.remove(rig.object); rig.dispose(); };
  w.knight = a; h.add(a); return a;
}
/** 기사의 한 번: 노린 적은 온전히, 함께 베인 적은 일부 */
function cleave(h, a, f, S, cap) {
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw), x = a.x + s * 1.3, z = a.z + c * 1.3, k = S.mul * cap * KN.mul * a.pow * (a.fury ? 1.5 : 1), fx = G.fx; a.fury = 0;
  fx.slash({ x: a.x, y: 1.35, z: a.z, yaw: a.yaw, radius: 2.7, arc: 2.5, tilt: -.45, color: VIO, color2: PALE, dur: .24, width: 1, intensity: 2.4, sparks: 5 }); fx.decal('crack', x + s * .5, z + c * .5, { size: 1.25, yaw: a.yaw, color: VIO, intensity: 2.2, life: 1.3 }); fx.burst('dust', x, .1, z, { scale: .8 }); snd('heavy', a.x, a.z, .4, .72); snd('slam', x, z, .32, 1.15); smash(x, z, 1.7);
  const L = foesIn(a.x, a.z, KN.reach).filter(q => { const d = Math.hypot(q.x - a.x, q.z - a.z); return (d < q.r + .9 || Math.abs(wrap(Math.atan2(q.x - a.x, q.z - a.z) - a.yaw)) < KN.half) && sees(a.x, a.z, q.x, q.z); }); if (!L.length) return; let main = L.includes(f) ? f : L[0]; for (const q of L) if (main !== f && Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(main.x - a.x, main.z - a.z)) main = q;
  const o = { sneak: true, minor: true, element: 'soul', skill: true, stagger: 0, noProc: true, ox: a.x, oz: a.z, fx: 'swordHit', color: SOUL }; strike(h, [main], { ...o, mul: k, knock: 3.5, fxScale: .75, stop: .02, shake: .14, sound: 'hitHeavy', vol: .5 }); if (L.length > 1) strike(h, L.filter(q => q !== main), { ...o, mul: k * KN.side, knock: 2.5, fxScale: .45, sound: null });
}
/** 전설 '다시 일어난 것들': 터진 시체 자리에서 해골 전사 하나가 일어난다. 거느릴 수 있는 수를 넘으면 가장 오래된 해골이 무너진다. 기사가 있으면 기사가 혼을 먹는다 */
function riseAgain(h, x, z) {
  if (h.dead) return; const w = W(h), A = w.allies, cap = h.tal('raise3') ? 6 : 4; if (w.knight) { w.knight.feed(x, z); return; } while (A.length >= cap) { let o = A[0]; for (const a of A) if (a.strong === o.strong ? a.life < o.life : !a.strong) o = a; const n = A.length; o.fall(true); if (A.length >= n) break; }
  const p = G.level?.blocked(x, z, .34) ? G.level.clamp(x, z, h.x, h.z, .34) : null; if (p && Number.isFinite(p.x)) { x = p.x; z = p.z; } skeleton(h, x, z, true, false).raised = true; G.fx.burst('boneRise', x, 0, z, { color: VIO, scale: .9 }); G.fx.decal('rune', x, z, { size: 1, color: SOUL, intensity: 2, life: .6 }); G.fx.beam(x, z, { color: SOUL, height: 4.5, width: .6, life: .5 }); erupt(h, crown(x, z, 5, .7, { s: .5, lean: .42, jit: .06 }), .65, 1.6); snd('skelRise', x, z, .6, 1.05);
}

// ───────────── 뼈창 ─────────────
const lineYaw = (h, aim, R) => { if (aim) return aim.yaw; const f = h.stickOn ? pickFoe(h, R, h.stickYaw, .8) || pickFoe(h, R) : pickFoe(h, R, h.yaw, Math.PI, .8); return f ? yawTo(h.x, h.z, f.x, f.z) : h.stickOn ? h.stickYaw : h.yaw; };
function spear(h, aim) {
  const S = h.C.skills[2], yaw = lineYaw(h, aim, S.range), s = Math.sin(yaw), c = Math.cos(yaw), fx = G.fx, three = h.tal('spearThree'); h.yaw = yaw; snd('dig', h.x, h.z, .5, 1.3); snd('castDark', h.x, h.z, .5, 1.1);
  const x = h.x - s * 1.1, z = h.z - c * 1.1; fx.burst('boneRise', x, 0, z, { color: VIO, scale: .75 }); const b = bone('lance', 1.3); if (b) during(h, .2, k => { const e = 1 - (1 - k) ** 2; b.set(lerp(x - s * .4, h.x + s * .9, e), lerp(-1.1, 1.55, e), lerp(z - c * .4, h.z + c * .9, e), yaw, lerp(-1.15, 0, e), k * 5, lerp(.45, 1, e)); }, null, () => b.kill()); halo('glow', 12, h.x + s * .5, 1.4, h.z + c * .5, 1.6, -8, .2, .2, .03, SOUL, 4, 0, 0);
  h.start({ id: 'spear', clip: 'spear', dur: .5, slot: 2, cancelSkill: .27, cancelDodge: .22, cancelAtk: .31, cancelMove: .32, move: .15, turn: false, ev: [[.2, () => {
    const got = new Set(); snd('heavy', h.x, h.z, .9, .85); snd('sword', h.x, h.z, .5, .7); G.shake(.42); h.push(-s * 3, -c * 3); G.input?.vibrate?.(26); fx.shock(h.x + s, 1.2, h.z + c, { radius: 2.6, strength: .6, life: .28 }); flashLight(h.x + s, 1.4, h.z + c, VIO, 20, 8, .2); glint(h.x + s * 1.2, 1.4, h.z + c * 1.2, 1); halo('streak', 16, h.x + s, 1.3, h.z + c, .3, 8, .24, .12, 0, SOUL, 5, .5, 1, 2);
    const back = h.leg('returnspear') ? three ? RET.three : RET.one : 0; throwLance(h, S, yaw, 1, got, back); if (three) { throwLance(h, S, yaw + .3, .5, got, back); throwLance(h, S, yaw - .3, .5, got, back); }
  }]] });
}
/** back: 전설 '돌아오는 뼈'로 되돌아올 때의 피해 몫. 0이면 끝에서 부서진다 */
function throwLance(h, S, yaw, k, got, back = 0) {
  const x0 = h.x, z0 = h.z, s = Math.sin(yaw), c = Math.cos(yaw), fx = G.fx, sc = k < 1 ? .72 : 1.12, b = bone('lance', 1); let run = 0, side = 1, n = 0;
  const e = shoot(h, { x: h.x + s * .7, z: h.z + c * .7, y: 1.25, yaw, speed: 31, range: S.range, r: k < 1 ? .4 : .62, pierce: true,
    onHit(f, p) {
      const x = f.x, z = f.z, y = Math.min(f.h ?? 1.8, 2.6) * .55; strike(h, [f], { mul: S.mul * k, element: 'soul', skill: true, knock: h.tal('spearWall') ? 1 : 6 * k, dirX: s, dirZ: c, stop: p.hit.size < 4 ? .045 * k : .015, shake: .24, color: SOUL, sound: 'hitHeavy', vol: .6 }); fx.burst('bone', x, y, z, { color: BONE, scale: .8, dirX: s, dirZ: c }); if (p.hit.size < 4) glint(x, y, z, .9 * k + .3); puff('ring', x, y, z, 0, 0, 0, .2, .4, 2 * k, SOUL, 1.6, 0, 0); for (let i = 0; i < 6; i++) puff('streak', x, y, z, s * rand(6, 14) + rand(-3, 3), rand(-1, 4), c * rand(6, 14) + rand(-3, 3), .26, .12, 0, i % 2 ? PALE : VIO, 5, -6, 1, 1, 2);
      if (h.tal('spearWall') && live(f)) cage(h, f); if (h.tal('spearSoul') && !got.has(f)) wisp(h, x, 1, z, { gain: 7, size: .32 }); got.add(f); return false;
    },
    trail(x, y, z, dt, p) {
      b?.set(x, y, z, yaw, 0, p.t * 17, sc * Math.min(1, .7 + p.t * 5)); const d = 31 * dt; for (let i = 0; i < 4; i++) { const q = rand(TAU), r = rand(.2, .5) * sc, l = rand(-3, .2); puff(i === 3 ? 'flame' : 'streak', x + s * l + c * Math.sin(q) * r, y + Math.cos(q) * r, z + c * l - s * Math.sin(q) * r, s * 5, rand(-.2, .6), c * 5, rand(.22, .42), i === 3 ? .5 * sc : rand(.07, .13), .02, i === 3 ? DEEP : i ? VIO : PALE, i === 3 ? 1.6 : 3.4, 0, 3, 1, i === 3 ? 0 : 3); }
      for (run += d; run > 1.05; run -= 1.05) { side = -side; n++; const w = (.42 + rand(.12)) * side, px = x - s * run + c * w, pz = z - c * run - s * w; if (n > 1) erupt(h, [{ x: px, z: pz, yaw: yaw + side * 1.1, pitch: .3, s: rand(.55, .8) * sc }], .62, 1.6); if (n % 2) fx.decal('crack', x - s * run, z - c * run, { size: .95 * sc, color: VIO, intensity: 2, life: 1.4 }); smash(x - s * run, z - c * run, 1); }
    },
    onEnd(x, y, z, wall) { // 끝에서 산산이 부서진다(되돌아올 창이면 파편만 털고 몸을 돌린다)
      const R = k < 1 ? 1.7 : 2.3; if (back) turnBack(h, S, x, z, yaw, k, got, back, x0, z0); else snd('shatter', x, z, .8 * k + .2, .8); snd('hitBone', x, z, .8, .7); if (k === 1) G.shake(.4); fx.burst('bone', x, 1.1, z, { color: BONE, scale: (1.7 * k + .3) * (back ? .5 : 1) }); fx.burst('arcane', x, 1.1, z, { color: VIO, scale: .8 * k + .2 }); fx.decal('ring', x, z, { size: R, color: SOUL, intensity: 1.8, life: .3 }); flashLight(x, 1.2, z, VIO, 24 * k, 8, .3); if (wall) fx.burst('dust', x, 1, z, { scale: 1.2 }); glint(x, 1.2, z, 1.1 * k);
      shrapnel(h, x, 1.2, z, back ? 3 : k < 1 ? 5 : 11, 7, wall ? { yaw: yaw + Math.PI, arc: 1.5, s: 1.4 } : { yaw, arc: 2.2, s: 1.4 }); smash(x, z, R); strike(h, foesIn(x, z, R), { mul: S.mul * .3 * k, element: 'soul', skill: true, knock: 3, ox: x, oz: z, noProc: true, sound: null, color: SOUL, fx: 'swordHit', fxScale: .4 });
    } });
  const e0 = e.end; e.end = () => { e0.call(e); b?.kill(); };
}
/** 되돌아오는 창의 피해 몫. 세 갈래면 셋이 강령술사 앞에서 모이므로 낮춘다 */
const RET = { one: .8, three: .5 };
/** 돌아오는 창: 끝에서 떠올라 몸을 돌리고, 강령술사에게 날아오며 한 번 더 꿰뚫는다. 강령술사가 벽에 가려 안 보이면 던진 자리까지만 온다. 묶기·영혼은 한 번 던질 때 적마다 한 번(got) */
function turnBack(h, S, x, z, yaw, k, got, back, x0, z0) {
  const b = bone('lance', 1.8), hit = new Set(), sc = k < 1 ? .72 : 1.12, fx = G.fx, TURN = .17, to = O2; let t = 0, y = 1.25, cy = yaw; snd('swing2', x, z, .6 * k + .15, .8); snd('wail', x, z, .16 * k, 1.7); puff('ring', x, 1.4, z, 0, 0, 0, .24, .4, 2.4 * sc, SOUL, 2.2, 0, 0);
  const crumble = () => { snd('shatter', x, z, .5 * k + .15, .95); fx.burst('bone', x, y, z, { color: BONE, scale: 1.1 * k + .2 }); shrapnel(h, x, y, z, k < 1 ? 3 : 6, 5, { s: 1.2 }); return true; };
  h.add({ up(dt) {
    if (dt <= 0) return false; t += dt; if (h.dead || t > 1.9) return crumble();
    if (t < TURN) { const q = t / TURN, e = q * q * (3 - 2 * q), u = Math.sin(q * Math.PI); y = 1.25 + u * .8; cy = yaw + Math.PI * e; b?.set(x, y, z, cy, -u * .7, t * 20, sc); for (let i = 0; i < 2; i++) { const a = rand(TAU), r = rand(.7, 1.5) * sc; puff('glow', x + Math.sin(a) * r, y + rand(-.4, .4), z + Math.cos(a) * r, -Math.sin(a) * r * 6, 0, -Math.cos(a) * r * 6, .15, .22, .04, i ? SOUL : PALE, 4, 0, 0); } return false; }
    const home = sees(x, z, h.x, h.z); to.x = home ? h.x : x0; to.z = home ? h.z : z0; const D = Math.hypot(to.x - x, to.z - z), go = Math.min(D, 30 * dt); cy = yawTo(x, z, to.x, to.z); if (D < .01) return home ? true : crumble(); const s = Math.sin(cy), c = Math.cos(cy), n = Math.max(1, Math.ceil(go / .35)); y += (1.2 - y) * damp(10, dt);
    for (let i = 0; i < n; i++) {
      x += s * go / n; z += c * go / n; if (shut(x, z, .1)) { smash(x, z, .5); x -= s * go / n; z -= c * go / n; return crumble(); }
      for (const f of G.foes) { if (!live(f) || hit.has(f) || Math.hypot(f.x - x, f.z - z) > (k < 1 ? .4 : .62) + f.r) continue; hit.add(f); const fx0 = f.x, fz0 = f.z, fy = Math.min(f.h ?? 1.8, 2.6) * .55; strike(h, [f], { mul: S.mul * k * back, element: 'soul', skill: true, knock: 1, dirX: s, dirZ: c, noProc: true, stop: hit.size < 3 ? .02 * k : 0, shake: .14, color: SOUL, sound: 'hitHeavy', vol: .45, fx: 'bone', fxScale: .5 }); puff('ring', fx0, fy, fz0, 0, 0, 0, .2, .4, 1.7 * sc, PALE, 1.8, 0, 0); for (let j = 0; j < 4; j++) puff('streak', fx0, fy, fz0, s * rand(5, 11) + rand(-3, 3), rand(-1, 4), c * rand(5, 11) + rand(-3, 3), .24, .11, 0, j % 2 ? PALE : SOUL, 5, -6, 1, 1, 2); if (!got.has(f)) { if (h.tal('spearWall') && live(f)) cage(h, f); if (h.tal('spearSoul')) wisp(h, fx0, 1, fz0, { gain: 7, size: .32 }); got.add(f); } }
    }
    smash(x, z, .8); b?.set(x, y, z, cy, 0, t * 24, sc); for (let i = 0; i < 3; i++) { const q = rand(TAU), r = rand(.15, .4) * sc, l = rand(-2.6, .2); puff(i ? 'streak' : 'flame', x + s * l + c * Math.sin(q) * r, y + Math.cos(q) * r, z + c * l - s * Math.sin(q) * r, -s * 3, rand(-.1, .5), -c * 3, rand(.2, .36), i ? rand(.08, .14) : .5 * sc, .02, i === 1 ? PALE : i ? SOUL : VIO, i ? 3.8 : 1.8, 0, 2, 1, i ? 3 : 0); }
    if (!home || Math.hypot(h.x - x, h.z - z) > 1) return home || Math.hypot(x0 - x, z0 - z) > .3 ? false : crumble();
    fx.burst('souls', h.x, 1.2, h.z, { color: SOUL, scale: .6 * k + .15 }); puff('ring', h.x, 1.2, h.z, 0, 0, 0, .24, 2.2 * sc, .5, SOUL, 2, 0, 0); halo('glow', k < 1 ? 5 : 9, h.x, 1.2, h.z, 1.1, -5, .2, .2, .03, SOUL, 4, 0, 0); snd('orbHit', h.x, h.z, .3 * k + .1, .7); return true;   // 손안에서 혼으로 흩어진다
  }, end() { b?.kill(); } });
}
/** 뼈의 벽: 갈비뼈가 적을 움켜쥔다 */
function cage(h, f) {
  addStatus(f, 'stun', 1); if (!f.st.stun) return; const n = f.r > .7 ? 6 : 4, r = f.r + .42, B = [], a0 = rand(TAU); for (let i = 0; i < n; i++) { const b = bone('rib', 1.8); if (b) B.push([b, a0 + i / n * TAU]); } snd('hitBone', f.x, f.z, .5, .65); G.fx.decal('crack', f.x, f.z, { size: r + .3, color: VIO, intensity: 2, life: 1.2 });
  h.add({ t: 0, off: 0, up(dt) { this.t += dt; if (!this.off && (this.t > 1 || !live(f) || !f.st.stun)) this.off = this.t; const u = Math.min(1, this.t / .13), up = 1 - (1 - u) ** 3, k = this.off ? Math.min(1, (this.t - this.off) / .25) : 0, s = .62 * Math.max(.9, (f.h ?? 1.8) / 2); if (!this.off) { this.x = f.x; this.z = f.z; } for (const [b, a] of B) { b.set(this.x + Math.sin(a) * r, -1.5 * (1 - up), this.z + Math.cos(a) * r, a + Math.PI, -.1, 0, s, 1); b.look(1.8, k); } return k >= 1; }, x: f.x, z: f.z, end() { for (const b of B) b[0].kill(); } });
}

// ───────────── 시체 폭발 ─────────────
const BLAST = .85;   // 시체 하나의 폭발 반지름 = 스킬 반지름 × 이 값
/** 터질 거리를 고른다. 반환 {list 시체들} | {ally 해골} | null */
function fuse(h, aim) {
  const S = h.C.skills[3], w = W(h), R = S.radius * BLAST, near = (x, z, set) => { let s = 0; for (const f of G.foes) if (live(f) && Math.hypot(f.x - x, f.z - z) < R + f.r) { const n = set.get(f) || 0; set.set(f, n + 1); s += weigh(f) * (n ? .5 : 1); } return s; }, ok = a => !a.gone && !a.fly && a.rise <= 0;
  if (aim) {
    const d = S.range * clamp(aim.k ?? 1, 0, 1), p = landing(h, h.x + Math.sin(aim.yaw) * d, h.z + Math.cos(aim.yaw) * d), x = p.x, z = p.z, list = gather(x, z, S.radius); if (list.length) return { list }; let b = null, bs = 1e9; for (const a of w.allies) { const e = Math.hypot(a.x - x, a.z - z); if (ok(a) && e < bs) { bs = e; b = a; } } return b ? { ally: b, x, z, move: bs > 1.2 } : null;
  }
  let best = null, bs = -1; for (const c of corpsesIn(h.x, h.z, S.range)) { if (!sees(h.x, h.z, c.x, c.z)) continue; const list = gather(c.x, c.z, S.radius), hit = new Map(); let s = 0; for (const q of list) s += near(q.x, q.z, hit); s -= Math.hypot(c.x - h.x, c.z - h.z) * .02; if (s > 0 && !seen(c.x, c.z)) s *= .3; if (s > bs) { bs = s; best = { list }; } }
  if (bs < .3) { let as = .3; for (const a of w.allies) { if (!ok(a) || Math.hypot(a.x - h.x, a.z - h.z) > S.range) continue; const s = near(a.x, a.z, new Map()); if (s > as) { as = s; best = { ally: a, x: a.x, z: a.z }; } } if (!best && w.allies.length) { let b = null, d = 1e9; for (const a of w.allies) { const e = Math.hypot(a.x - h.x, a.z - h.z); if (ok(a) && e < d) { d = e; b = a; } } if (b) best = { ally: b, x: b.x, z: b.z }; } } return best;
}
function corpse(h, aim) {
  const S = h.C.skills[3], A = fuse(h, aim), fx = G.fx; if (!A) { // 터뜨릴 것이 없다: 쓴 것을 돌려주고 거절
    h.gain(S.cost); h.cds[3] = 0; h.charges[3] = h.chargeMax[3]; G.ui?.number(h.x, 2.35, h.z, tr('시체 없음'), 'info', h.C.resColor); snd('click', h.x, h.z, .5, .7); G.ui?.deny?.(3); G.emit('deny', { slot: 3, text: tr('시체 없음') }); return; }
  const list = A.list, c0 = list ? list[0] : A, hits = new Map(), o = staff(h), ctx = { n: 0, hits }; if (Math.hypot(c0.x - h.x, c0.z - h.z) > .4) h.yaw = yawTo(h.x, h.z, c0.x, c0.z); snd('castDark', h.x, h.z, .6, 1.2); if (list) for (const c of list) c.used = true;
  // 움켜쥐는 동안: 손에서 시체로 뻗는 보랏빛 실, 부풀어 오르는 시체
  for (const c of list || [A.ally]) { cutLine(o.x, o.y, o.z, c.x, .5, c.z, VIO, .16, .22); cutLine(o.x, o.y, o.z, c.x, .5, c.z, PALE, .05, .16); fx.decal('rune', c.x, c.z, { size: 1.1, color: SOUL, intensity: 2.6, life: .5 }); halo('glow', 10, c.x, .6, c.z, 1.5, -7, .2, .24, .04, SOUL, 5, 0, 0); halo('flame', 6, c.x, .2, c.z, .2, .6, .4, .7, .1, VIO, 2.6, 2.4, 0); }
  h.start({ id: 'corpse', clip: 'grasp', dur: .44, slot: 3, cancelSkill: .24, cancelDodge: .19, cancelAtk: .27, cancelMove: .28, move: .4, turn: false, ev: [[.176, () => {
    G.input?.vibrate?.(20); if (list) list.forEach((c, i) => i ? later(h, i * .085, () => { if (!h.dead) detonate(h, S, c, ctx); }) : detonate(h, S, c, ctx)); else sacrifice(h, S, A, ctx);
    if (list && h.leg('riseagain')) later(h, .26, () => riseAgain(h, c0.x, c0.z));
  }]] });
}
function detonate(h, S, c, ctx) { ctx.n++; const big = c.r > .55 ? 1.18 : 1; if (h.tal('corpseHeal')) wisp(h, c.x, .8, c.z, { heal: h.stats.maxHp * .04, size: .34, color: GORE }); blast(h, S, c.x, c.z, big, ctx); }
function sacrifice(h, S, A, ctx) {
  const a = A.ally; if (a.gone) return; const go = () => { const x = a.x, z = a.z; a.fall(false, 0, 1, 8); ctx.n++; blast(h, S, x, z, 1, ctx); }; if (!A.move) { go(); return; }
  const p = G.level?.clamp(A.x, A.z, a.x, a.z, a.r), x1 = p && Number.isFinite(p.x) ? p.x : A.x, z1 = p && Number.isFinite(p.z) ? p.z : A.z, d = Math.hypot(x1 - a.x, z1 - a.z); a.act = null; a.yaw = d > .1 ? yawTo(a.x, a.z, x1, z1) : a.yaw; a.rig.play('roar', { dur: .5 }); snd('swing', a.x, a.z, .5, .8); a.fly = { t: 0, T: .16 + d * .025, x0: a.x, z0: a.z, x1, z1, done: go };
}
function blast(h, S, x, z, big, ctx) {
  const R = S.radius * BLAST * big, L = foesIn(x, z, R), A = [], B = []; for (const f of L) { const n = ctx.hits.get(f) || 0; ctx.hits.set(f, n + 1); (n ? B : A).push(f); } boomFx(h, x, z, big, ctx.n); smash(x, z, R); if (h.tal('corpseCurse')) miasma(h, x, z, R);
  const each = f => { if (!f.dead || !h.tal('corpseChain') || ctx.n + (ctx.wait || 0) >= 14) return; const c = corpses.findLast(q => !q.used && q.x === f.x && q.z === f.z); if (!c) return; c.used = true; ctx.wait = (ctx.wait || 0) + 1; G.fx.decal('rune', c.x, c.z, { size: 1, color: PALE, intensity: 2.4, life: .3 }); later(h, .15, () => { ctx.wait--; if (!h.dead) detonate(h, S, c, ctx); }); };
  // 한 번의 시전에서 같은 적이 여러 폭발에 맞으면 두 번째부터 절반
  const o = { sneak: true, element: 'soul', skill: true, knock: 7, ox: x, oz: z, fx: 'swordHit', fxScale: .7, color: SOUL, each }; strike(h, A, { ...o, mul: S.mul, stop: .045, shake: .3, sound: 'hitHeavy', vol: .6 }); strike(h, B, { ...o, mul: S.mul * .5, knock: 3, noProc: true, sound: null });
}
/** 갈비뼈가 벌어지며 터지는 폭발. i번째일수록 소리가 높아진다 */
function boomFx(h, x, z, k, i) {
  const fx = G.fx; snd('burst', x, z, .75 * k, .9 + i * .07); snd('boom', x, z, .7 * k, 1.05 + i * .06); snd('hitBone', x, z, .5, .75); G.shake(.42 * k + Math.min(.4, i * .06));
  fx.burst('explosion', x, .6, z, { color: VIO, scale: .62 * k }); fx.burst('bone', x, .8, z, { color: BONE, scale: 1.35 * k }); fx.shock(x, .8, z, { radius: 3.6 * k, strength: .6, life: .32 }); flashLight(x, 1.4, z, VIO, 34 * k, 9, .34); fx.decal('scorch', x, z, { size: 2 * k, color: VIO, life: 5 }); fx.decal('ring', x, z, { size: 3 * k, color: VIO, intensity: 1.9, life: .3 }); fx.decal('crack', x, z, { size: 1.8 * k, color: VIO, intensity: 2.6, life: 1.8 });
  erupt(h, crown(x, z, 7, .55 * k, { s: .72 * k, lean: .85 }), .5, 1.5); shrapnel(h, x, .7, z, 8, 8.5 * k, { s: 1.15 }); halo('streak', 16, x, .7, z, .3, 13 * k, .34, .14, 0, SOUL, 3.4, 2.4, 1.4, 2.6, -8); halo('flame', 12, x, .4, z, .5, 5.2 * k, .6, 1.15 * k, .1, DEEP, 2, 1.6, 2.6);
  for (let j = 0; j < 7; j++) puff('flame', x + rand(-.4, .4), .4, z + rand(-.4, .4), rand(-1, 1), rand(3, 7), rand(-1, 1), rand(.4, .7), rand(.7, 1.2) * k, .1, j % 2 ? VIO : DEEP, 2.2, -2, 1.4);
  propFx(h, 'skull', { color: SOUL, trail: false }, .55, (p, q) => { p.set(x, .8 + q * 2.4, z, Math.PI / 4 + q * 2); p.scale((.7 + q * 1.1) * k); p.alpha(1 - q); });   // 빠져나가는 혼
}
/** 썩은 숨결: 4초 동안 머무는 독기. 겹쳐도 피해는 한 겹 */
function miasma(h, x, z, R) {
  const r = R * .92, d = G.fx.decal('smoke', x, z, { size: r * 1.05, color: '#5b4a7a', intensity: .9, life: 4 }), rim = G.fx.decal('range', x, z, { size: r, color: ROT, intensity: .7 }); let tick = .1;
  h.add({ t: 0, up(dt) { this.t += dt; if ((tick -= dt) <= 0) { tick = .25; for (const f of foesIn(x, z, r)) addStatus(f, 'poison', .7, { dps: h.stats.atk * .5 * h.stats.elem }); } if (Math.random() < dt * 9) { const a = rand(TAU), q = r * Math.sqrt(Math.random()); puff('smoke', x + Math.sin(a) * q, rand(.2, .6), z + Math.cos(a) * q, Math.cos(a) * .5, .35, -Math.sin(a) * .5, 1.3, .7, 1.7, Math.random() < .5 ? '#4d5c2c' : '#54406f', 1, 0, .5, 0); } if (Math.random() < dt * 8) { const a = rand(TAU), q = r * Math.sqrt(Math.random()); puff('glow', x + Math.sin(a) * q, .1, z + Math.cos(a) * q, 0, rand(.6, 1.6), 0, .8, .14, .02, Math.random() < .6 ? '#b6e04a' : VIO, 2.4, 0, .4); } return this.t >= 4; }, end() { d?.kill(); rim?.kill(); } });
}

// ───────────── 백골 거인 ─────────────
function giant(h, aim) {
  const S = h.C.skills[4], fx = G.fx; let x, z; if (aim) { const d = S.range * clamp(aim.k ?? 1, .15, 1); x = h.x + Math.sin(aim.yaw) * d; z = h.z + Math.cos(aim.yaw) * d; }
  else { let b = null, bs = 0; for (const f of G.foes) { const d = Math.hypot(f.x - h.x, f.z - h.z); if (!live(f) || d > S.range + 1 || !sees(h.x, h.z, f.x, f.z)) continue; let s = 0; for (const g of G.foes) if (live(g) && Math.hypot(g.x - f.x, g.z - f.z) < S.radius) s += weigh(g); s -= d * .05; if (s > bs) { bs = s; b = f; } } const y = h.stickOn ? h.stickYaw : h.yaw; x = b ? b.x : h.x + Math.sin(y) * 4; z = b ? b.z : h.z + Math.cos(y) * 4; const d = Math.hypot(x - h.x, z - h.z); if (d > S.range) { x = h.x + (x - h.x) * S.range / d; z = h.z + (z - h.z) * S.range / d; } }
  const p = G.level?.clamp(x, z, h.x, h.z, .8) || { x, z }; x = Number.isFinite(p.x) ? p.x : h.x; z = Number.isFinite(p.z) ? p.z : h.z; const far = Math.hypot(x - h.x, z - h.z), yaw = h.yaw = far > .3 ? yawTo(h.x, h.z, x, z) : h.yaw, s = Math.sin(yaw), c = Math.cos(yaw); h.inv = Math.max(h.inv, .75); h.zoomTo(1.2, 3.2); snd('castDark', h.x, h.z, 1, .6); snd('dig', x, z, .8, .6); G.slowmo(.55, .3);
  const rune = fx.decal('rune', x, z, { size: S.radius, color: VIO, intensity: .9, fadeIn: .25 }), light = fx.light(x, .8, z, { color: VIO, intensity: 26, dist: 11 }); h.add({ t: 0, up(dt) { return (this.t += dt) > 2.2; }, end() { rune?.kill(); light?.kill(); } }); halo('streak', 24, x, .2, z, S.radius, -S.radius / .5, .45, .13, .02, SOUL, 5, 1, 0, 2.4);
  h.start({ id: 'giant', clip: 'ult', dur: .95, slot: 4, cancelSkill: .66, cancelDodge: .54, cancelAtk: .7, cancelMove: .7, move: 0, turn: false,
    up() { for (let i = 0; i < 3; i++) { const a = rand(TAU), r = S.radius * Math.sqrt(Math.random()); puff(i ? 'flame' : 'streak', x + Math.sin(a) * r, .1, z + Math.cos(a) * r, 0, rand(2, 6), 0, .5, i ? .5 : .1, .03, i ? VIO : PALE, i ? 2 : 5, 0, 0, 1, i ? 0 : 2); } G.shake(.12); },
    ev: [[.475, () => { // 낫이 땅을 찢는다: 강령술사에게서 표적까지 갈라지고, 두 손이 틈을 벌린다
      h.look2(h.x + (x - h.x) * .55, h.z + (z - h.z) * .55, 2.4); snd('slam', h.x, h.z, 1, .7); snd('thunder', x, z, .6, .7); G.shake(.9); G.hitstop(.06); G.input?.vibrate?.(60); const n = Math.max(2, Math.ceil(far / 1.1)), L = []; for (let i = 0; i <= n; i++) { const k = i / n, o = (i % 2 ? .5 : -.5) * (i < n ? 1 : 0), qx = lerp(h.x + s * .8, x, k) + c * o, qz = lerp(h.z + c * .8, z, k) - s * o; fx.decal('crack', qx, qz, { size: 1 + k * .7, color: VIO, intensity: 3, life: 3, delay: k * .16 }); L.push({ x: qx + c * o, z: qz - s * o, yaw: yaw + Math.sign(o || 1) * 1.4, pitch: .45, s: .7 + k * .35, delay: k * .16 }); smash(qx, qz, 1); } erupt(h, L, .95, 2);
      later(h, .17, () => { if (!h.dead) rift(h, S, x, z, yaw); });
    }]] });
}
/** 땅이 열린다 → 손 두 개가 가장자리를 움켜쥔다 → 거인이 몸을 끌어올린다 */
function rift(h, S, x, z, yaw) {
  const fx = G.fx, w = W(h), R = S.radius, s = Math.sin(yaw), c = Math.cos(yaw); w.giant?.fall();
  snd('boom', x, z, 1, .65); snd('skelRise', x, z, 1, .55); snd('wail', x, z, .5, .6); G.shake(1.1); fx.shock(x, .5, z, { radius: 7, strength: 1, life: .5 }); flashLight(x, 1.6, z, VIO, 46, 15, .6); fx.burst('explosion', x, .4, z, { color: VIO, scale: .85 }); fx.burst('boneRise', x, 0, z, { color: VIO, scale: 2 }); fx.decal('scorch', x, z, { size: R * .8, color: VIO, life: 9 }); fx.decal('crack', x, z, { size: R, color: VIO, intensity: 3.4, life: 5 }); fx.decal('ring', x, z, { size: R * 1.25, color: VIO, intensity: 1.8, life: .4 }); fx.beam(x, z, { color: VIO, height: 9, width: 1.6, life: .8 });
  erupt(h, crown(x, z, 13, R * .82, { s: 1.25, lean: .4, wave: .018 }), 1.5, 2); erupt(h, crown(x, z, 8, R * .45, { s: .8, lean: .7, delay: .08 }), .9, 2.4); shrapnel(h, x, .6, z, 14, 10, { s: 1.7, life: 1.2 }); halo('flame', 16, x, .3, z, 1.4, 7, .8, 1.5, .2, DEEP, 2, 2, 2); halo('glow', 26, x, .4, z, 1.2, 5, 1.5, .2, .02, SOUL, 5, 5, 1.2, 0, -3);
  strike(h, foesIn(x, z, R), { mul: S.mul, element: 'soul', skill: true, knock: 5, ox: x, oz: z, stop: .07, sound: 'hitHeavy', fx: 'swordHit', fxScale: 1, color: SOUL, each: f => { if (!f.boss) addStatus(f, 'stun', .9); } }); smash(x, z, R);
  for (const q of [1, -1]) { const hx = x + c * q * 2.1 + s * .7, hz = z - s * q * 2.1 + c * .7; propFx(h, 'gravehand', { color: '#c9a4ff', scale: 3.1 }, 1.6, (p, k) => { const t = k * 1.6, grip = clamp((t - .22) / .16, 0, 1), sink = clamp((t - 1.15) / .4, 0, 1); p.set(hx, -sink * 3.2, hz, yaw - q * .5, grip * .55, q * grip * .35); }, null); later(h, .3, () => { snd('slam', hx, hz, .5, .8); fx.burst('dust', hx + s, .2, hz + c, { scale: 1.6 }); G.shake(.4); }); }
  colossus(h, S, x, z, yaw);
}
function colossus(h, S, x, z, yaw) {
  const w = W(h), K = 2.35, rig = MODEL.createRig('skel', { scale: K, tint: '#efe4ff' }), horns = [], fx = G.fx; for (let i = 0; i < 7; i++) { const b = bone('rib', 1.8); if (b) horns.push([b, i - 3]); } rig.aura('#b14dff', .8); rig.glow('#b45cff', 2.4); G.scene?.add(rig.object); rig.play('rise', { dur: 1.35 });
  const a = { rig, big: true, x, z, y: 0, yaw, r: .8, vx: 0, vz: 0, t: 0, life: 14, rise: 1.35, act: null, cd: .1, pickT: 0, target: null, stuck: 0, side: 1, gone: 0, lure: null, stepT: 0, hold: 0, mark: null };
  const hornsAt = (k, fade) => { rig.head(HEAD); const s = Math.sin(a.yaw), c = Math.cos(a.yaw), ok = Number.isFinite(HEAD.x) && Math.hypot(HEAD.x - a.x, HEAD.z - a.z) < 4, bx = (ok ? HEAD.x : a.x) - s * .55, by = (ok ? HEAD.y : 3.8) - .55, bz = (ok ? HEAD.z : a.z) - c * .55; for (const [b, i] of horns) { const q = i * .47 + Math.sin(G.time * 1.7 + i) * .04, r = .35; b.set(bx + c * Math.sin(q) * r, by + Math.cos(q) * r, bz - s * Math.sin(q) * r, a.yaw + Math.PI, -.12, q, (i === 0 ? .74 : .66 - Math.abs(i) * .05) * k, 1, 'YZX'); b.look(1.8, fade); } };
  a.fall = () => { if (a.gone) return; a.gone = 1e-4; a.act = null; a.mark?.kill(); a.mark = null; unlure(a); if (w.giant === a) w.giant = null; rig.tint('#8a3dff', .5); rig.die(Math.sin(a.yaw), Math.cos(a.yaw), 4); snd('foeDie2', a.x, a.z, .9, .7); snd('hitBone', a.x, a.z, 1, .5); G.shake(.5); fx.burst('bone', a.x, 2.2, a.z, { color: BONE, scale: 2.4 }); fx.burst('souls', a.x, 1.5, a.z, { color: SOUL, scale: 1.6 }); shrapnel(h, a.x, 2.6, a.z, 10, 5, { s: 1.6, life: 1.1 }); };
  a.up = dt => {
    a.t += dt; lureTick(a); if (h.dead && !a.gone) a.fall(); if (a.gone) { a.gone += dt; a.vx = a.vz = 0; draw(h, a, dt); hornsAt(1, Math.min(1, a.gone / .5)); if (a.gone > .7) rig.dissolve(Math.min(1, (a.gone - .7) / .8), VIO); return a.gone > 1.5; }
    if (a.rise > 0) { a.rise -= dt; a.life -= dt; if (dt > 0) if (Math.random() < dt * 34) puff('flame', a.x + rand(-1.5, 1.5), .1, a.z + rand(-1.5, 1.5), 0, rand(1.5, 4), 0, .6, .9, .1, Math.random() < .5 ? VIO : DEEP, 2, 0, .5); draw(h, a, dt); hornsAt(clamp(1 - a.rise / .5, 0.001, 1), 0); if (a.rise <= 0) { rig.play('roar', { dur: .8 }); a.hold = .5; snd('bossRoar', a.x, a.z, .55, 1.25); G.shake(.6); fx.shock(a.x, 2.6, a.z, { radius: 6, strength: .8, life: .45 }); fx.decal('ring', a.x, a.z, { size: 5, color: SOUL, intensity: 2, life: .5 }); taunt(a, 2.6); } return false; }
    if ((a.life -= dt) <= 0) { a.fall(); return false; } if (a.cd > 0) a.cd -= dt; if (a.hold > 0) { a.hold -= dt; a.vx = a.vz = 0; draw(h, a, dt); hornsAt(1, 0); return false; }
    const hd = Math.hypot(h.x - a.x, h.z - a.z); if (hd > 18) rejoin(h, a); if ((a.pickT -= dt) <= 0 || a.target && !live(a.target)) { a.pickT = .3; let b = null, bs = -1e9; if (hd < 14) for (const f of G.foes) { if (!live(f) || f.awake === false && f !== h.target || Math.hypot(f.x - h.x, f.z - h.z) > 14) continue; const d = Math.hypot(f.x - a.x, f.z - a.z); if (d > 11 || !sees(a.x, a.z, f.x, f.z)) continue; let q = -d * .55; for (const g of G.foes) if (live(g) && Math.hypot(g.x - f.x, g.z - f.z) < 3) q += weigh(g); if (f === w.focus && w.focusT > 0) q += 1.5; if (q > bs) { bs = q; b = f; } } a.target = b; }
    const f = a.target;
    if (a.act) { const q = a.act; q.t += dt; a.vx = a.vz = 0; face(a, q.yaw, 9, dt); if (a.mark && !q.hit) { MK.progress = Math.min(.95, q.t / q.at); a.mark.set(MK); } if (!q.hit && q.t >= q.at) { q.hit = true; a.mark?.kill(); a.mark = null; quake(h, S, q.x, q.z, q.yaw); } if (q.t >= q.dur) { a.act = null; a.cd = .4; if (!a.lure && Math.random() < .5) taunt(a, 1.8); } }
    else if (f) {
      const d = Math.hypot(f.x - a.x, f.z - a.z) - f.r, y = yawTo(a.x, a.z, f.x, f.z); if (d < 3) { face(a, y, 8, dt); walk(h, a, a.x, a.z, 0, dt); if (a.cd <= 0) { const at = .72, k = clamp(d + f.r, 1.3, 2.9), qx = a.x + Math.sin(y) * k, qz = a.z + Math.cos(y) * k; rig.play('atk', { dur: at / .5 }); a.act = { t: 0, at, dur: at / .5 * .86, x: qx, z: qz, yaw: y, hit: false }; a.mark = fx.decal('warn', qx, qz, { size: SLAM, color: VIO, intensity: .85, progress: .01 }); snd('heavy', a.x, a.z, .5, .55); } }
      else { const m = walk(h, a, f.x, f.z, 4.3, dt); face(a, Math.atan2(a.vx, a.vz), 7, dt); a.stuck = m < .25 ? a.stuck + dt : 0; if (a.stuck > .8) { a.stuck = 0; a.side = -a.side; } }
    } else { let tx = h.x + Math.sin(w.fy) * 3.4, tz = h.z + Math.cos(w.fy) * 3.4; if (hd > 3 && !sees(a.x, a.z, h.x, h.z) && G.level?.flow) { G.level.flow(a.x, a.z, FL); if (Number.isFinite(FL.x) && (FL.x || FL.z)) { tx = a.x + FL.x * 3; tz = a.z + FL.z * 3; } } const d = Math.hypot(tx - a.x, tz - a.z), m = walk(h, a, tx, tz, d < .8 ? 0 : Math.min(hd > 7 ? 7 : 5.2, d * 2.4), dt); if (Math.hypot(a.vx, a.vz) > .8) face(a, Math.atan2(a.vx, a.vz), 7, dt); a.stuck = m < .25 && hd > 5 ? a.stuck + dt : 0; if (a.stuck > 1.5) rejoin(h, a); }
    const v = Math.hypot(a.vx, a.vz); if (v > .8 && (a.stepT -= dt * v) <= 0) { a.stepT = 1.9; G.shake(.09); snd('slam', a.x, a.z, .16, 1.3); puff('smoke', a.x, .12, a.z, rand(-.6, .6), .5, rand(-.6, .6), .8, .7, 2, DUST, 1, 0, 1.5, 0); } if (dt > 0 && Math.random() < dt * 26) puff('flame', a.x + rand(-.7, .7), rand(1, 3.8), a.z + rand(-.7, .7), 0, rand(.8, 1.8), 0, .6, .75, .06, Math.random() < .5 ? VIO : DEEP, 1.8, 0, .5); draw(h, a, dt, f); hornsAt(1, 0); return false;
  };
  a.end = () => { unlure(a); a.mark?.kill(); if (w.giant === a) w.giant = null; for (const [b] of horns) b.kill(); rig.object.parent?.remove(rig.object); rig.dispose(); };
  w.giant = a; h.add(a); return a;
}
const SLAM = 3.2, MK = { progress: 0 };
function quake(h, S, x, z, yaw) {
  const fx = G.fx; snd('slam', x, z, 1, .8); snd('boom', x, z, .7, .8); G.shake(.85); G.input?.vibrate?.(30); fx.burst('slam', x, .1, z, { color: DUST, scale: 1.05 }); fx.burst('arcane', x, .5, z, { color: VIO, scale: .9 }); fx.shock(x, .4, z, { radius: 4.6, strength: .9, life: .4 }); flashLight(x, 1.2, z, VIO, 34, 10, .35); fx.decal('crack', x, z, { size: SLAM * .95, yaw, color: VIO, intensity: 3, life: 2.6 }); fx.decal('ring', x, z, { size: SLAM * 1.25, color: VIO, intensity: 1.5, life: .34 });
  erupt(h, crown(x, z, 9, SLAM * .62, { s: .82, lean: .6, jit: .05 }), .62, 2); shrapnel(h, x, .4, z, 8, 9, { s: 1.4 }); halo('streak', 18, x, .3, z, .5, 13, .36, .15, 0, PALE, 5, 3, 1.4, 2.4, -10); halo('flame', 12, x, .3, z, 1, 5, .6, 1.4, .1, DEEP, 2.3, 1.4, 2.4);
  smash(x, z, SLAM); strike(h, foesIn(x, z, SLAM), { sneak: true, mul: S.mul, element: 'soul', skill: true, knock: 7, ox: x, oz: z, stop: .06, sound: 'hitHeavy', vol: .7, fx: 'swordHit', fxScale: .8, color: SOUL });
}

// ───────────── 회피: 원혼으로 흩어져 미끄러진다 ─────────────
const ghostly = a => a.t > .03 && a.t < .25 ? .1 : 1;
const dodge = {
  clip: 'dodge', cancel: .25, ease: 1.7, sound: 'dodge',
  begin(h) { const x = h.x, z = h.z; h.rig.afterimage(SOUL, .5); G.fx.burst('shadowPuff', x, .9, z, { color: SOUL, scale: .8 }); snd('shadow', x, z, .5, 1.25); G.fx.decal('rune', x, z, { size: .9, color: VIO, intensity: 1.4, life: .45 }); for (let i = 0; i < 5; i++) puff('feather', x + rand(-.4, .4), rand(.5, 1.7), z + rand(-.4, .4), rand(-1.4, 1.4), rand(.5, 1.8), rand(-1.4, 1.4), rand(.6, 1), .22, .12, '#2c1a44', 1.6, -2, 2, 0); },
  up(h, a, dt, s, c) {
    a.alpha = ghostly; if (dt <= 0 || a.t > .33) return; if ((a.g = (a.g ?? .04) - dt) <= 0) { a.g = .08; h.rig.afterimage(a.odd ? SOUL : VIO, .26); a.odd = !a.odd; }
    for (let i = 0; i < 4; i++) { const q = a.t * 26 + i / 4 * TAU, r = .4; puff(i % 2 ? 'glow' : 'flame', h.x + c * Math.sin(q) * r, 1 + Math.cos(q) * .55, h.z - s * Math.sin(q) * r, -s * 2.4, .3, -c * 2.4, .4, i % 2 ? .2 : .55, .03, i % 2 ? SOUL : VIO, i % 2 ? 3 : 1.7, 0, 1); }
  },
  end(h) { G.fx.burst('souls', h.x, .8, h.z, { color: SOUL, scale: .45 }); snd('step', h.x, h.z, .4, 1.1); },
};

export const witch = {
  color: '#c77dff', trail: VIO, atk, skills: [null, raise, spear, corpse, giant], dodge, reach: 10, seek: 11, ranged: true, step: .3,
  charges: () => [1, 1, 1, 1, 1], costOf: (h, i) => h.C.skills[i].cost, cdOf: (h, i) => h.C.skills[i].cd,
  aim: { 2: { kind: 'line', w: 1.5 }, 3: { kind: 'circle' }, 4: { kind: 'circle' } },
  /** 쓸 수 없는 까닭(있으면 문자열). player.js가 자원을 쓰기 전에 물어볼 수 있게. 묻지 않아도 corpse()가 스스로 돌려준다 */
  can: (h, i, aim) => i === 3 && !fuse(h, aim) ? tr('시체 없음') : null,
  hurt() {},
  tick(h, dt) {
    const w = W(h); w.fy = wrap(w.fy + wrap(h.yaw - w.fy) * damp(3, dt)); if (w.focusT > 0) w.focusT -= dt; if (w.focus && !live(w.focus)) w.focus = null; w.guard ||= h.add({ up() { if (!h.dead) return false; for (const m of w.marks.values()) m.kill(); w.marks.clear(); w.guard = null; return true; } }); corpseMarks(h, dt);
    if ((w.allies.length || w.knight) && (w.taunt -= dt) <= 0) { const L = (w.knight ? [w.knight] : w.allies).filter(a => a.rise <= 0 && !a.gone && a.target && Math.hypot(a.target.x - a.x, a.target.z - a.z) < 3); if (L.length && !(G.lure && G.lure.until > G.time)) { taunt(L[Math.random() * L.length | 0], w.knight ? 2 : 1.5); w.taunt = rand(4.5, 6.5); } else w.taunt = .6; }
    // 모은 영혼이 몸 둘레를 돈다(25마다 하나)
    if (dt > 0 && (w.orb += dt) > .016) { w.orb = 0; const n = Math.floor(h.res / 25); for (let i = 0; i < n; i++) { const a = -G.time * 2.2 + i / n * TAU; puff('glow', h.x + Math.sin(a) * .8, h.y + .95 + Math.sin(G.time * 2.6 + i * 1.9) * .25, h.z + Math.cos(a) * .8, 0, .1, 0, .26, .19, .02, i % 2 ? SOUL : VIO, 3.4, 0, 0); } }
  },
  reset(h) { const w = h.necro; if (w) { for (const m of w.marks.values()) m.kill(); for (const a of [...w.allies]) unlure(a); } h.necro = null; if (G.lure?.bone) G.lure = null; for (const k in SHAPE) pool(k); MODEL.preload?.(['skel', 'archer'])?.catch?.(() => {}); },
};
