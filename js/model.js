// 캐릭터 만들기. createRig(kind) → 스킨드 메시 하나 + 절차적 애니메이션. 규약은 CONTRACT.md의 model.js 절.
import * as T from 'three';
import { G } from './core.js';
import { uber, cloneUber } from './gfx.js';
import { Builder } from './model-geo.js';
import { B, C, NB, Biped, Cloth, V, clip as mk } from './model-rig.js';
import { BodyRag, Shatter } from './model-dead.js';
import { HEROES } from './model-hero.js';
import { FOES } from './model-foe.js';
import { BOSSES } from './model-boss.js';
import { RIG1 } from './model-ch1.js';
import { RIG2 } from './model-ch2.js';
import { RIG2F } from './model-ch2foe.js';
import { RIG3 } from './model-ch3.js';
import { Beast } from './model-beast.js';
import { lodMesh } from './meshpack.js';
import { applyBind, bindInverse, dropSculpts, loadSculpt, sculpted } from './model-skin.js';
export const KINDS = { ...HEROES, ...FOES, ...BOSSES, ...RIG1, ...RIG2, ...RIG2F, ...RIG3 };
for (const [k, v] of Object.entries({ prior: 'digger', embalm: 'digger', lamp: 'digger', bather: 'digger', sleep: 'digger', warden: 'digger', echo: 'ringer', sleeper: 'zombie', lampman: 'cultist' })) KINDS[k] ??= { ...KINDS[v] }; // 조각이 끝나기 전의 대역
// 어둠 속에서도 윤곽이 보이도록 기본 테두리빛
for (const k in KINDS) KINDS[k].rim ??= HEROES[k] ? ['#ffdcb8', .55] : ['#a8c8f2', .8];
/** 조각이 끝난 종류 */
for (const k in KINDS) KINDS[k].sculpt = true;
const cache = new Map(), _v = V(), _c = new T.Color(), _m = new T.Matrix4();
let base = null, baseT = null;
const material = tr => tr ? (baseT ??= uber({ rough: .8, skinned: true, transparent: true })) : (base ??= uber({ rough: .8, skinned: true }));

/** kind별 클립은 한 번만 만든다. 절차 모델(geo)은 조각 파일을 못 읽었을 때만 필요하므로 처음 찾을 때 만든다(한 종류에 폰에서 수백 ms) */
function data(kind) {
  let d = cache.get(kind); if (d) return d; const K = KINDS[kind]; if (!K) throw new Error('모르는 종류: ' + kind);
  const D = K.D, clothN = (K.cloth || []).reduce((a, c) => a + c.cols * c.rows, 0), nb = (K.beast ? Beast.NB : NB) + clothN, clips = {}; for (const k in K.clips) { const c = K.clips[k]; clips[k] = Array.isArray(c) ? mk(c[0], c[1]) : c; } let geo = null;
  cache.set(kind, d = { nb, clips, K, get geo() {
    if (geo) return geo; const core = make(K, D, new Float32Array(nb * 16)), b = new Builder(); K.build(b, D, core.cloth);
    core.seed = 0; core.update(0, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }); b.bake(core.M, D.s, { post: K.post, ...(K.bake || {}) }); return geo = b.geometry();
  } }); return d;
}
/** 이 지역에 안 나오는 조각 모델의 텍스처를 내려놓는다(폰 메모리) */
export function evict(keep) { for (const g of GH) { g.t = g.life; g.m.parent?.remove(g.m); g.m.geometry = new T.BufferGeometry(); } dropSculpts(keep); }
function make(K, D, M) { const c = K.beast ? new Beast(D, M) : new Biped(D, M); let n = K.beast ? Beast.NB : NB; c.cloth = (K.cloth || []).map(d => { const q = new Cloth(d, n); n += q.n; return q; }); c.nb = K.beast ? Beast.NB : NB; return c; }
/** 조각 모델까지 읽는다(약속). 파일이 없으면 절차 모델로 대신한다 */
export async function preload(kinds) { await Promise.all(kinds.filter(k => KINDS[k]?.sculpt).map(async k => { const s = await loadSculpt(k); if (s && !s.inv) { s.inv = bindInverse(KINDS[k], k); const tr = !!KINDS[k].transparent; s.mat = uber({ skinned: true, transparent: tr, maps: { alb: s.alb, nor: s.nor, orm: s.orm } }); G.uploads.push(s); } })); for (const k of kinds) if (KINDS[k] && !sculpted(k)) void data(k).geo; }
/** 행렬을 우리가 직접 쓰는 뼈대 */
function skeleton(n) { const s = new T.Skeleton(new Array(n).fill(null)); s.computeBoneTexture(); s.dirty = true; s.update = () => { if (s.dirty) { s.boneTexture.needsUpdate = true; s.dirty = false; } }; return s; }

class Rig {
  constructor(kind, { scale = 1, seed = Math.random() * 1e6, tint = null, weaponGlow = null, elite = false } = {}) {
    const d = data(kind), K = d.K; this.kind = kind; this.def = K; this.nb = d.nb; this.map = d.clips; this.clips = [...Object.keys(d.clips), 'hurt']; const D = this.D = { ...K.D, s: K.D.s * scale };
    const sc = this.sc = sculpted(kind)?.mat ? sculpted(kind) : null, mat = this.mat = cloneUber(sc ? sc.mat : material(!!K.transparent)), u = this.u = mat.userData.u, r = (seed % 97) / 97 - .5, sk = this.skeleton = skeleton(d.nb); if (u.uGlowAll) u.uGlowAll.value = 0; if (tint) mat.color.set(tint); if (K.vary) { mat.color.r *= 1 + r * K.vary; mat.color.g *= 1 + r * K.vary * .7; mat.color.b *= 1 + r * K.vary * .5; }
    const m = this.mesh = this.object = new T.SkinnedMesh(sc ? sc.geo : d.geo, mat); m.bindMode = 'detached'; m.bind(sk, new T.Matrix4()); m.bindMatrixInverse.identity(); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.boundingSphere = new T.Sphere(V(), 4); m.boundingBox = new T.Box3(new T.Vector3(-1e3, -1e3, -1e3), new T.Vector3(1e3, 1e3, 1e3)); m.name = kind; m.userData.rig = this; if (sc) lodMesh(m, { k: D.s });
    this.core = make(K, D, sc ? new Float32Array(sk.boneMatrices.length) : sk.boneMatrices); this.core.seed = seed % 100; this.height = K.height * scale; this.radius = Math.max(this.height * .8, 1.4) + (K.reach || .8) * scale; this.clip = null; this.deadT = 0; this.dead = null; this.flashK = 0; this.frozen = false; this.want = 1; this.glowDef = weaponGlow || K.glow || null; this.dis = 0; this.glow(null); this.aura(null); this.alpha(1); if (!HEROES[kind]) mat.color.multiplyScalar(1.3); this.st = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, look: null }; if (K.init) K.init(this);
  }
  get clipT() { return this.core.cur ? this.core.t : 0; }
  update(dt, s) {
    const c = this.core, u = this.u, sm = this.D.s; dt = Math.min(dt, .1); if (this.flashK > 0) { this.flashK = Math.max(0, this.flashK - dt * 7.5); u.uFlash.value.w = this.flashK; }
    if (this.dead) { this.deadT += dt; const mx = (s.x - this.lx) / sm, mz = (s.z - this.lz) / sm; this.lx = s.x; this.lz = s.z; this.fall(dt, mx, mz); this.sphere(s); this.touch(); return; }
    if (this.frozen && !c.first) { const dx = s.x - this.lx, dz = s.z - this.lz, dy = (s.y || 0) - this.ly; if (dx || dz || dy) { const M = c.M; for (let i = 0; i < this.nb; i++) { M[i * 16 + 12] += dx; M[i * 16 + 13] += dy; M[i * 16 + 14] += dz; } c.x += dx / sm; c.z += dz / sm; c.y += dy / sm; for (const f of c.feet) { f.pos.x += dx / sm; f.pos.z += dz / sm; f.from.x += dx / sm; f.from.z += dz / sm; } for (const k of c.cloth) k.shift(dx / sm, dy / sm, dz / sm); this.touch(); } this.keep(s); this.sphere(s); return; }
    if (!this.mesh.visible && !c.first) { if (c.cur) { c.t += dt / c.dur; if (c.t >= 1) c.loopC ? c.t %= 1 : c.hold ? c.t = 1 : c.cur = null; } this.after(); return; }
    if (dt < 1e-6 && !c.first && s.x === this.lx && s.z === this.lz && (s.y || 0) === this.ly && s.yaw === this.lyaw) return;
    c.update(dt, s); this.keep(s); this.after(); this.sphere(s); this.touch();
  }
  /** 뼈 행렬이 바뀌었다: 조각 모델이면 바인드 역행렬을 곱해 넘긴다 */
  touch() { if (this.sc) applyBind(this.core.M, this.sc.inv, this.skeleton.boneMatrices, this.nb); this.skeleton.dirty = true; }
  after() { if (!this.core.cur) this.clip = null; }
  keep(s) { this.lx = s.x; this.lz = s.z; this.ly = s.y || 0; this.lyaw = s.yaw; }
  sphere(s) { const b = this.mesh.boundingSphere; b.center.set(s.x, (s.y || 0) + this.height * .5, s.z); b.radius = this.radius; }
  play(name, { dur = .6, loop = false, hold = false } = {}) {
    if (this.dead) return this; const c = this.core; if (name === 'hurt') { const a = Math.random() * 6.28, s = this.def.flinch ?? 1; c.hurtT = 0; c.hurtK = 1.5 * s; c.hurtA.set(Math.sin(a) * .35, (Math.random() - .5) * .9, .55 + Math.random() * .3); return this; }
    const cl = this.map[name] || this.map[this.def.alias?.[name]] || this.map.atk; if (!cl) return this; if (cl.legs === 'roll') c.rollA = c.speed > .5 ? c.dirA : 0; if (loop && this.clip === name && c.cur === cl) { c.dur = dur; return this; } c.play(cl, Math.max(dur, .05), loop, hold, name === 'rise' ? 0 : undefined); this.clip = name; return this;
  }
  stop() { if (this.dead) this.revive(); this.core.stop(.16); this.clip = null; }
  flash(color = '#ffffff', k = 1) { _c.set(color); this.flashK = Math.max(this.flashK, Math.min(1.2, k)); this.u.uFlash.value.set(_c.r, _c.g, _c.b, this.flashK); }
  tint(color, k = .5) { if (!color) { this.u.uTint.value.w = 0; return; } _c.set(color); this.u.uTint.value.set(_c.r, _c.g, _c.b, k); }
  freeze(b) { this.frozen = !!b; }
  dissolve(k, color) { this.dis = k; this.u.uDis.value = Math.max(k, this.selfDis || 0); if (color) this.u.uDisCol.value.set(color); this.mesh.castShadow = k < .45; }
  glow(color, k = 1) { _c.set(color || this.glowDef || '#000000'); const m = (color ? 2.6 : this.def.glowK ?? 2.2) * k; this.u.uGlow.value.set(_c.r * m, _c.g * m, _c.b * m); }
  aura(color, k = 1.6) { if (!color) { this.u.uRim.value.w = this.def.rim ? this.def.rim[1] * (this.sc ? .3 : 1) : 0; if (this.def.rim) { _c.set(this.def.rim[0]); const v = this.u.uRim.value; v.x = _c.r; v.y = _c.g; v.z = _c.b; } return; } _c.set(color); this.u.uRim.value.set(_c.r, _c.g, _c.b, k); }
  alpha(a) { const g = this.def.ghost || 0; this.a = a; this.u.uGhost.value = Math.max(g, a < 1 ? Math.min(1, (1 - a) * 1.5) : 0); if (this.mat.transparent) this.mat.opacity = Math.max(.02, a < 1 ? .35 + a * .65 : 1); this.mesh.castShadow = a > .5; this.aura(null); if (a < 1 && !this.def.rim) this.u.uRim.value.set(.15, .9, .75, (1 - a) * 1.2); }
  /** 무기 뼈 좌표 → 월드 */
  wpt(out, i, y, z = 0) { const M = this.core.M, m = (i ? this.B.wR : this.B.wL) * 16; out.x = M[m + 4] * y + M[m + 8] * z + M[m + 12]; out.y = M[m + 5] * y + M[m + 9] * z + M[m + 13]; out.z = M[m + 6] * y + M[m + 10] * z + M[m + 14]; return out; }
  get B() { return this.def.beast ? Beast.B : B; }
  tip(o) { const D = this.D; return D.armR ? this.wpt(o, 1, D.tipR, D.tipZ || 0) : this.hand(o, 'R'); }
  base(o) { const D = this.D; return D.armR ? this.wpt(o, 1, D.baseR || .15, 0) : this.hand(o, 'R'); }
  tip2(o) { const D = this.D; return D.armL ? this.wpt(o, 0, D.tipL, D.tipZ || 0) : this.hand(o, 'L'); }
  base2(o) { const D = this.D; return D.armL ? this.wpt(o, 0, D.baseL || .1, 0) : this.hand(o, 'L'); }
  bonePos(o, i) { const M = this.core.M, m = i * 16; o.x = M[m + 12]; o.y = M[m + 13]; o.z = M[m + 14]; return o; }
  hand(o, side = 'R') { if (this.def.beast) return this.head(o); return this.bonePos(o, side === 'L' ? B.hdL : B.hdR); }
  head(o) { const h = this.core.headC, s = this.D.s; o.x = h.x * s; o.y = h.y * s; o.z = h.z * s; return o; }
  afterimage(color, life = .3) { ghost(this, color, life, null); }
  ghostAt(x, z, yaw, color, life = .3) { const c = this.core; _m.makeRotationY(yaw - c.yaw); const e = _m.elements, px = this.lx, pz = this.lz; e[12] = x - (e[0] * px + e[8] * pz); e[14] = z - (e[2] * px + e[10] * pz); ghost(this, color, life, _m); }
  die(dx = 0, dz = 1, force = 3) {
    if (this.dead) return; const l = Math.hypot(dx, dz) || 1, c = this.core; dx /= l; dz /= l; this.frozen = false; this.deadT = 0; this.lx ??= 0; this.lz ??= 0; if (c.first) c.update(0, this.st); const mode = this.def.death || 'rag'; this.clip = 'die'; this.dd = [dx, dz, force];
    if (mode === 'boss') { c.play(this.map.death, this.def.deathDur || 1.6, false, true); this.dead = { mode, stage: 0 }; } else if (mode === 'wraith') { c.play(this.map.death, 1.1, false, true, .1); this.dead = { mode, stage: 0 }; } else this.dead = { mode, sim: this.body(mode, dx, dz, force) };
  }
  body(mode, dx, dz, force) { const c = this.core; c.cur = null; return mode === 'bones' ? (c.nb = NB, new Shatter(c, dx, dz, force)) : c.rag ? c.rag(dx, dz, force) : new BodyRag(c, dx, dz, force); }
  fall(dt, mx, mz) {
    const q = this.dead, c = this.core, s = this.D.s; if (dt < 1e-6) return;
    if (q.mode === 'boss' && q.stage === 0) { this.st.x = c.x * s; this.st.z = c.z * s; this.st.yaw = c.yaw; this.st.y = 0; c.update(dt, this.st); if (this.deadT > (this.def.deathDur || 1.6) * .98) { q.stage = 1; q.sim = new BodyRag(c, Math.sin(c.yaw), Math.cos(c.yaw), 1.6 * s); } return; }
    if (q.mode === 'wraith') { this.st.x = c.x * s; this.st.z = c.z * s; this.st.yaw = c.yaw; this.st.y = 0; c.update(dt, this.st); this.selfDis = Math.min(1, Math.max(0, this.deadT - .25) / 1.1); this.u.uDis.value = Math.max(this.dis, this.selfDis); return; }
    if (q.off) return; if (mx || mz) q.sim.shift(mx, mz); q.sim.update(dt); this.def.dying?.(this, dt); if (this.deadT > 3.2 || (this.deadT > 1.1 && q.sim.K && q.sim.K.mx < .12)) q.off = true;
  }
  /** 되살리기(영웅 재시작용): 자세와 상태를 처음으로 */
  revive() { this.dead = null; this.deadT = 0; this.selfDis = 0; this.dissolve(0); this.frozen = false; this.flashK = 0; this.u.uFlash.value.w = 0; this.tint(null); const c = this.core; c.first = true; c.cur = null; c.offT = 1; c.loose = false; c.drop = 0; c.hurtT = 9; for (const k of c.cloth) k.live = false; for (const l of [...(c.arms || []), ...c.legs]) l.lb.set(0, 0, 0); this.clip = null; this.lx = undefined; }
  dispose() { this.skeleton.dispose(); this.mat.dispose(); this.object.parent?.remove(this.object); }
}
export function createRig(kind, opts) { return new Rig(kind, opts); }

// ── 잔상 ──
const GH = []; let ghostMat = null;
/** 잔상 하나를 싸움 전에 만들어 셰이더를 미리 컴파일해 둔다 */
G.spare.push(() => { const geo = !GH.length && G.hero?.rig?.mesh.geometry; if (!geo) return null; const g = newGhost(geo); g.m.visible = false; GH.push(g); return g.m; });
function newGhost(geo) {
    ghostMat ??= new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Color() }, uA: { value: 1 }, uK: { value: 0 } },
      vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN;varying vec3 vV;varying vec3 vP;uniform float uK;\nvoid main(){\n#include <skinbase_vertex>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\ntransformed+=normalize(objectNormal)*uK*.05;vec4 mv=modelViewMatrix*vec4(transformed,1.);vP=transformed;vN=normalMatrix*objectNormal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying vec3 vN;varying vec3 vV;varying vec3 vP;uniform vec3 uC;uniform float uA;uniform float uK;\nvoid main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);float s=.75+.25*sin(vP.y*42.+uK*9.);gl_FragColor=vec4(uC*(.10+f*1.5)*s*uA,1.);}` });
    const m = new T.SkinnedMesh(geo, ghostMat.clone()), sk = skeleton(256); m.bindMode = 'detached'; m.bind(sk, new T.Matrix4()); m.bindMatrixInverse.identity(); m.frustumCulled = false; m.boundingSphere = new T.Sphere(new T.Vector3(), 1e3); m.boundingBox = new T.Box3(new T.Vector3(-1e3, -1e3, -1e3), new T.Vector3(1e3, 1e3, 1e3)); m.matrixAutoUpdate = false; m.renderOrder = 3; lodMesh(m, { low: 2 }); return { m, sk, t: 0, life: 0 };
}
function ghost(rig, color, life, mtx) {
  const parent = rig.object.parent || G.scene; if (!parent) return; let g = GH.find(q => q.t >= q.life); if (!g && GH.length < 8) GH.push(g = newGhost(rig.mesh.geometry));
  if (!g) { g = GH[0]; for (const q of GH) if (q.t / q.life > g.t / g.life) g = q; } g.m.geometry = rig.mesh.geometry; g.sk.boneMatrices.set(rig.skeleton.boneMatrices.subarray(0, rig.nb * 16)); g.sk.dirty = true; g.t = 0; g.life = life; if (mtx) g.m.matrix.copy(mtx); else g.m.matrix.identity(); g.m.matrixWorldNeedsUpdate = true; g.m.material.uniforms.uC.value.set(color).multiplyScalar(1.7); g.m.material.uniforms.uA.value = 1; g.m.visible = true; if (g.m.parent !== parent) parent.add(g.m);
}
export function updateGhosts(dt) { for (const g of GH) { if (g.t >= g.life) continue; g.t += dt; const k = Math.min(1, g.t / g.life), u = g.m.material.uniforms; u.uA.value = (1 - k) ** 1.5; u.uK.value = k; if (k >= 1) { g.m.visible = false; g.m.parent?.remove(g.m); } } }
void _v; void C;
