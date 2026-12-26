// 2장 군주: 잠의 군주 누메아(sleep). 다정하게 재우려 드는 침모.
// 푸는 재미 셋: ① 자장가 — 박자에 맞춰 잠이 방 가득 번졌다 줄어든다. 번질 때는 켜진 등불 곁에, 줄어들 때는 달려가 때려서 요람을 놓치게 한다. ② 토닥임이 남긴 졸음 자리. ③ 마지막에 눈을 뜨면 '자는 척' 멈춰 선다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, pick, rand, wrap, yawTo } from './core.js';
import { K, addHaz, ahead, aim, blast, contact, inside, hit, killTele, lob, lunge, mark, orbit, reach, run, snd, strike, swing, tele, till, turn } from './foes-kit.js';
import { adds, bossHurt, bossTick, facing, gap, gone, sweepHaz, tired } from './foes-boss.js';

const LAV = '#9a8cff', PALE = '#d9d0ff', WARM = '#ffcf7a', GAP = [[1, 1.5], [.75, 1.15], [.55, .95]];
const rig = f => f.rig.core?.lull, eyes = (f, k) => { const L = rig(f); if (L) L.eye = k; };
const Q = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: .6, size: .2, size1: 0, color: LAV, intensity: 1.8, sprite: 'glow', grav: 0, drag: 0, add: 1 };
const dot = (x, y, z, o = {}) => { Q.x = x; Q.y = y; Q.z = z; Q.vx = o.vx || 0; Q.vy = o.vy ?? .4; Q.vz = o.vz || 0; Q.life = o.life || .7; Q.size = o.size || .2; Q.size1 = o.size1 || 0; Q.color = o.color || LAV; Q.intensity = o.i ?? 1.8; Q.sprite = o.sprite || 'glow'; Q.add = o.add ?? 1; G.fx.spawn(Q); };
const feathers = (x, z, n, r = .8) => { for (let i = 0; i < n; i++) dot(x + rand(-r, r), rand(.1, .8), z + rand(-r, r), { vx: rand(-1.8, 1.8), vy: rand(.8, 2.4), vz: rand(-1.8, 1.8), life: rand(.8, 1.7), size: .24, size1: .16, color: '#dcd8cc', i: .7, sprite: 'feather' }); };
const hush = (x, z, r, s = 'step') => { G.fx.burst('dust', x, .1, z, { scale: r / 2 }); G.fx.decal('ring', x, z, { size: r * 1.15, color: LAV, life: .45 }); snd(s, { x, z }, .9, .6); };

// ══ 졸음 ══ 바닥에 깔린 보랏빛 안개. 원 하나(잠이 번진 넓이) + 작은 자리들 - 등불 둘레
const NZ = 8; let fog = null;
function fogMesh() {
  if (fog) return fog; const v4 = () => Array.from({ length: NZ }, () => new T.Vector4(0, 0, 0, 0));
  const m = new T.Mesh(new T.PlaneGeometry(34, 34).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uMain: { value: new T.Vector4() }, uZ: { value: v4() }, uL: { value: [new T.Vector4(), new T.Vector4()] }, uGaze: { value: 0 }, uG: { value: new T.Vector3() } },
    vertexShader: 'varying vec2 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec2 vP;uniform float uT,uGaze;uniform vec4 uMain;uniform vec4 uZ[${NZ}];uniform vec4 uL[2];uniform vec3 uG;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float w=n(vP*.9+uT*.25)*.6+n(vP*2.3-uT*.4)*.4;float a=0.,e=0.;
float d=length(vP-uMain.xy)-uMain.z;a=smoothstep(.12,-.25,d)*uMain.w;e=smoothstep(.34,.0,abs(d))*uMain.w;
for(int i=0;i<${NZ};i++){if(uZ[i].w<=0.)continue;float q=length(vP-uZ[i].xy)-uZ[i].z;float k=smoothstep(.1,-.2,q)*uZ[i].w;a=max(a,k);e=max(e,smoothstep(.16,.0,abs(q))*uZ[i].w*.8);}
float warm=0.,safe=0.;for(int i=0;i<2;i++){if(uL[i].w<=0.)continue;float r=length(vP-uL[i].xy);float k=smoothstep(uL[i].z+.12,uL[i].z-.12,r)*uL[i].w;safe=max(safe,k);warm=max(warm,k*(.05+.16*(1.-r/uL[i].z))+smoothstep(.13,.0,abs(r-uL[i].z))*uL[i].w*1.1);}
a*=1.-safe;e*=1.-safe;vec3 c=mix(vec3(.025,.016,.085),vec3(.13,.085,.40),w*w*1.1)*a+vec3(.42,.33,1.25)*e;float al=a*(.5+.25*w)+e*.4;
float gz=0.;if(uGaze>0.){float r=length(vP-uG.xy);float sp=.5+.5*sin(atan(vP.y-uG.y,vP.x-uG.x)*18.+sin(r*1.5-uT*3.)*.6);gz=uGaze*(.05+.15*sp)*smoothstep(17.,2.,r);c+=vec3(.85,.72,1.9)*gz;al+=gz*.45;}
c+=vec3(2.1,1.05,.32)*warm;al+=warm*.12;gl_FragColor=vec4(c,clamp(al,0.,.9));}`, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
  m.position.y = .045; m.frustumCulled = false; m.renderOrder = 2; m.visible = false; return fog = m;
}
/** 발밑 졸음 고리: 얼마나 졸린지 */
let gauge = null;
function gaugeMesh() {
  if (gauge) return gauge; const m = new T.Mesh(new T.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vP;uniform float uK,uT;void main(){float r=length(vP),a=fract(atan(vP.x,-vP.y)/6.2831853+.5);float b=smoothstep(.085,.05,abs(r-.82));float on=step(a,uK);vec3 c=mix(vec3(.5,.4,1.5),vec3(1.7,.5,1.1),smoothstep(.6,1.,uK));float p=1.+.4*sin(uT*14.)*step(.7,uK);gl_FragColor=vec4(c*b*(on*1.5*p+.12)*smoothstep(0.,.06,uK),1.);}' }));
  m.frustumCulled = false; m.renderOrder = 7; m.visible = false; return gauge = m;
}
/** 졸음을 관리하는 것 하나. 군주가 살아 있는 동안 유지된다 */
function dozeHaz(f) {
  const S = f.S = { d: 0, grace: 0, main: { x: 0, z: 0, r: 0, a: 0, core: 0 }, zones: [], lamps: [], gaze: 0, sp: 0, hx: G.hero.x, hz: G.hero.z, told: 0 }, M = fogMesh(), g = gaugeMesh(), u = M.material.uniforms; if (G.scene) { for (const m of [M, g]) if (m.parent !== G.scene) G.scene.add(m); }
  S.in = (x, z, pad = 0) => { for (const l of S.lamps) if (l.a > .3 && Math.hypot(x - l.x, z - l.z) < l.r - pad) return -1; if (S.main.a > .3 && Math.hypot(x - S.main.x, z - S.main.z) < S.main.r + pad) return S.main.core && Math.hypot(x - S.main.x, z - S.main.z) < S.main.core ? 1 : 2; for (const q of S.zones) if (q.a > .5 && Math.hypot(x - q.x, z - q.z) < q.r + pad * .5) return 1; return 0; };
  addHaz({ foe: null, type: 'doze', S, update(dt) {
    if (f.gone || !G.foes.includes(f)) return false; const h = G.hero, t = G.time; if (!h) return true; if (S.grace > 0) S.grace -= dt; const v = Math.hypot(h.x - S.hx, h.z - S.hz) / Math.max(dt, 1e-4); S.sp = v; S.hx = h.x; S.hz = h.z;
    for (let i = S.zones.length - 1; i >= 0; i--) { const q = S.zones[i]; q.t += dt; q.a = clamp(q.t / .35, 0, 1) * clamp((q.life - q.t) / .5, 0, 1); if (q.t > q.life) S.zones.splice(i, 1); }
    for (const l of S.lamps) { l.b?.set(l.x, 1.15 + .08 * Math.sin(t * 2 + l.x), l.z, t); if (chance(dt * 9)) dot(l.x + rand(-.3, .3), rand(.2, 1), l.z + rand(-.3, .3), { vy: rand(.6, 1.3), life: .8, size: .12, color: WARM, i: 2.4 }); }
    const w = h.dead ? 0 : S.in(h.x, h.z), rate = w === 2 ? .92 : w === 1 ? .3 : w === -1 ? -1.6 : -.22; S.d = clamp(S.d + (S.grace > 0 && rate > 0 ? 0 : rate) * dt, 0, 1);
    if (S.d > .45) { h.slowT = Math.max(h.slowT || 0, .12); if (chance(dt * 5)) dot(h.x + rand(-.3, .3), 1.9, h.z + rand(-.3, .3), { vy: .7, vx: .2, life: .9, size: .16 }); }
    if (S.d >= 1) { S.d = 0; S.grace = 1.8; G.ui?.number(h.x, 2.5, h.z, tr('깜빡 잠들었다'), 'info', PALE); G.fx.burst('shadowPuff', h.x, 1, h.z, { color: LAV }); snd('wail', h, .6, .6); hit(f, 1.25, { x: h.x + .01, z: h.z, far: true, element: 'shadow', knock: 0, slow: 1.8 }); }
    u.uT.value = t; u.uMain.value.set(S.main.x, S.main.z, S.main.r, S.main.a); for (let i = 0; i < NZ; i++) { const q = S.zones[i]; q ? u.uZ.value[i].set(q.x, q.z, q.r, q.a) : u.uZ.value[i].set(0, 0, 0, 0); } for (let i = 0; i < 2; i++) { const l = S.lamps[i]; l ? u.uL.value[i].set(l.x, l.z, l.r, l.a) : u.uL.value[i].set(0, 0, 0, 0); } u.uGaze.value = S.gaze; u.uG.value.set(f.x, f.z, 0); M.position.x = f.home.x; M.position.z = f.home.z; M.visible = S.main.a > 0 || S.zones.length > 0 || S.lamps.length > 0 || S.gaze > 0;
    g.visible = S.d > .02 && !h.dead; g.position.set(h.x, .07, h.z); g.material.uniforms.uK.value = S.d; g.material.uniforms.uT.value = t; return true;
  }, kill() { M.visible = g.visible = false; for (const l of S.lamps) l.off?.(); S.lamps.length = 0; } });
  return S;
}
/** 작은 졸음 자리 */
const puddle = (f, x, z, r, life) => { const Z = f.S?.zones; if (!Z) return; if (Z.length >= NZ) Z.shift(); Z.push({ x, z, r, life, t: 0, a: 0 }); };
/** 켜진 등불: 이 둘레에서는 잠이 오지 않는다 */
function light(f, x, z, r) {
  const l = { x, z, r, a: 0, off() { l.b?.kill(); l.b = null; } }; l.b = G.fx.prop('orb', { color: WARM, scale: .8 }); l.b?.set(x, 1.15, z); G.fx.burst('embers', x, .4, z, { color: WARM, scale: .7 }); snd('shrine', { x, z }, .4, 1.5); f.S.lamps.push(l); return l;
}
const dark = (f, l) => { l.off(); const i = f.S.lamps.indexOf(l); if (i >= 0) f.S.lamps.splice(i, 1); };
function clearSleep(f) { const S = f.S; if (!S) return; S.main.a = S.main.r = 0; S.zones.length = 0; for (const l of S.lamps) l.off(); S.lamps.length = 0; S.gaze = 0; const L = rig(f); if (L) { L.rock = L.shake = 0; L.spread = 0; for (let i = 0; i < 4; i++) L.rest(i); } }

// ══ 소품: 베개와 펼쳐지는 이불 ══
const M4 = new T.Matrix4(), QT = new T.Quaternion(), EU = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3(1, 1, 1); let pilM = null; const NP = 14, pilUse = new Array(NP).fill(false);
function pillow() {
  if (!pilM) { const g = new T.SphereGeometry(1, 14, 9), p = g.attributes.position, c = new Float32Array(p.count * 3), sg = v => Math.sign(v) * Math.abs(v) ** .45; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), X = sg(x), Z = sg(z), e = Math.max(Math.abs(X), Math.abs(Z)); p.setXYZ(i, X * .52, y * .2 * (1 - .75 * e ** 6), Z * .38); const s = Math.sin(X * 22) > .55 ? .72 : 1; c[i * 3] = .62 * s; c[i * 3 + 1] = .6 * s; c[i * 3 + 2] = .6; } g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); pilM = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), NP); pilM.frustumCulled = false; pilM.castShadow = true; M4.makeScale(0, 0, 0); for (let i = 0; i < NP; i++) pilM.setMatrixAt(i, M4); }
  if (pilM.parent !== G.scene) G.scene?.add(pilM); let i = pilUse.indexOf(false); if (i < 0) i = 0; pilUse[i] = true; pilM.visible = true;
  return { set(x, y, z, a = 0, b = 0) { EU.set(b, a, a * .6); pilM.setMatrixAt(i, M4.compose(V1.set(x, y, z), QT.setFromEuler(EU), V2)); pilM.instanceMatrix.needsUpdate = true; if (chance(.2)) dot(x, y, z, { vy: -.2, life: .9, size: .16, color: '#dcd8cc', i: .7, sprite: 'feather' }); }, kill() { pilUse[i] = false; pilM.setMatrixAt(i, M4.makeScale(0, 0, 0)); pilM.instanceMatrix.needsUpdate = true; pilM.visible = pilUse.includes(true); } };
}
const quilts = [], QW = 8, QL = 30, PATCH = ['#2b3350', '#4a3a52', '#6a6670', '#2c3c46', '#3a3148', '#746c5c'];
function quiltMesh() {
  let m = quilts.find(q => !q.userData.busy); if (!m) { const g = new T.BufferGeometry(), n = QW * QL * 4, p = new Float32Array(n * 3), c = new Float32Array(n * 3), ix = [], C = new T.Color(); let k = 0; for (let j = 0; j < QL; j++) for (let i = 0; i < QW; i++) { const I = i >> 1, J = j >> 1, hem = j === QL - 1, tri = (I * 5 + J * 3) % 4 === 0; for (let q = 0; q < 4; q++) { const vi = i + (q & 1), vj = j + (q >> 1), n = hem ? 5 : tri && (vi - I * 2) + (vj - J * 2) > 1 && (i & 1) + (j & 1) > 0 ? (I * 3 + J + 2) % 5 : (I * 2 + J * 3 + (I * J) % 3) % 5, seam = !(vi & 1) || !(vj & 1) ? .55 : 1.5; C.set(PATCH[n]).multiplyScalar(seam); c[k * 3] = C.r; c[k * 3 + 1] = C.g; c[k * 3 + 2] = C.b; k++; } const b = k - 4; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } g.setAttribute('position', new T.BufferAttribute(p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(ix); m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; quilts.push(m); }
  m.userData.busy = true; if (m.parent !== G.scene) G.scene?.add(m); m.visible = true; return m;
}
/** k: 0 말림 → 1 다 펼쳐짐. 끝은 돌돌 말려 있다 */
function layQuilt(m, w, len, k, t) {
  const p = m.geometry.attributes.position, L = len * k, roll = .34 * (1 - k) + .06; let q = 0; const pt = (i, j) => { const u = j / QL * len, x = (i / QW - .5) * w; let y = .05 + .045 * Math.sin(u * 2.1 + x * 1.7 + t * 2.2) * Math.sin(x * 2.3 + 1) + .04, z = u; if (u > L) { const a = (u - L) / roll; z = L + Math.sin(Math.min(a, 9)) * roll; y = .06 + roll * (1 - Math.cos(Math.min(a, 9))); } p.setXYZ(q++, x, y, z); };
  for (let j = 0; j < QL; j++) for (let i = 0; i < QW; i++) { pt(i, j); pt(i + 1, j); pt(i, j + 1); pt(i + 1, j + 1); } p.needsUpdate = true; m.geometry.computeVertexNormals();
}
/** 이불 한 채: 예고선 → 굴러 펼쳐지며 덮친다 → 잠깐 깔려 졸음 자리가 된다 → 걷힌다 */
function unroll(f, x, z, yaw, len, w, warn, lie) {
  const t0 = tele(f, 'line', { x, z, yaw, h: len, w, t: warn, free: true }); let t = 0, m = null, done = false; const sx = Math.sin(yaw), cz = Math.cos(yaw), RUN = .26, S = f.S;
  return addHaz({ foe: f, type: 'quilt', update(dt) {
    t += dt; if (t < warn - .1) return true; if (!m) { m = quiltMesh(); m.position.set(x, 0, z); m.rotation.y = yaw; snd('whirl', f, .6, .6); } const k = clamp((t - warn + .1) / RUN, 0, 1), out = clamp((t - warn - lie) / .5, 0, 1); layQuilt(m, w * (1 - out * .9), len, k * (1 - out) + .001, t);
    if (!done && t >= warn) { done = true; strike(t0, 1.05, { far: true, knock: 3, slow: 1, x, z }); feathers(x + sx * len * .6, z + cz * len * .6, 10, 1.4); G.shake(.2); for (let i = 1; i < 4; i++) puddle(f, x + sx * len * (i * .28), z + cz * len * (i * .28), w * .5, lie); } return t < warn + lie + .5;
  }, kill() { if (m) { m.userData.busy = false; m.visible = false; } if (t < warn) killTele(t0); void S; } });
}

// ══ 기술 ══
const heroAhead = q => { const h = G.hero; return G.level.clamp(h.x + (h.vx || 0) * q, h.z + (h.vz || 0) * q, h.x, h.z, .4); };
/** 미끄러지듯 가운데로 */
function* glide(f, x, z, sp = 9) { const d = Math.hypot(x - f.x, z - f.z); if (d < .6) return; mark(f); f.yaw = yawTo(f.x, f.z, x, z); f.rig.play('gaze', { dur: 1, loop: true }); snd('dash', f, .4, .5); yield* lunge(f, f.yaw, d, Math.max(.4, d / sp), () => { if (chance(.4)) dot(f.x + rand(-1, 1), .2, f.z + rand(-1, 1), { life: .6, size: .3 }); }); f.rig.stop(); }
const nu = {
  /** 여며 주기: 이불깃을 여미듯 크게 쓸어 덮는다. 뒤 단계는 되돌아온다 */
  *tuck(f) {
    const n = f.phase; let post = 0; for (let i = 0; i < Math.min(n, 2) + (f.phase > 2 && chance(.5) ? 1 : 0); i++) { const w = i ? .8 : 1.05, r = 4.6 + i * .3; mark(f); const t = tele(f, 'cone', { r, arc: 1.1, t: w }); post = swing(f, 'atk', w); if (!i) snd('wail', f, .3, .75); yield* aim(f, [t], w - .2, w * .5, 3.2); t.follow = false; yield* lunge(f, f.yaw, 1.1, w); strike(t, 1, { knock: 6 }); G.fx.slash({ x: f.x, y: 1.3, z: f.z, yaw: f.yaw, radius: r, arc: 2.3, color: '#6a5cd8', color2: PALE, dur: .32, width: 1.7, reverse: i % 2 === 1, intensity: 2 }); snd('swing2', f, .9, .6); feathers(...at(f, 2.6), 6, 1.4); G.shake(.2); yield .12; } gap(f, GAP); yield post * .8;
  },
  /** 토닥토닥: 긴 팔이 늘어나 영웅 자리를 박자 맞춰 두드린다. 마지막은 크다. 두드린 자리에는 졸음이 고인다 */
  *pat(f) {
    const n = f.phase + 2, L = rig(f); f.rig.play('lull', { dur: 2, loop: true }); snd('wail', f, .3, .9); const beat = f.phase > 2 ? .56 : .68, T1 = .92; mark(f); const Pn = []; let i = 0;
    while (i < n || Pn.length) { // 박자마다 하나씩 겨눈다
      if (i < n && f.actT >= i * beat + (i === n - 1 ? .3 : 0)) { const last = i === n - 1, h = last ? G.hero : heroAhead(.12), r = last ? 2.7 : 1.75, d = Math.hypot(h.x - f.x, h.z - f.z), k = Math.min(1, 9.5 / Math.max(d, .1)), x = f.x + (h.x - f.x) * k, z = f.z + (h.z - f.z) * k; Pn.push({ i, last, x, z, r, at: f.actT + T1 + (last ? .15 : 0), t0: f.actT, t: tele(f, 'circle', { x, z, r, t: T1 + (last ? .15 : 0), follow: false }) }); i++; }
      for (let j = Pn.length - 1; j >= 0; j--) { const q = Pn[j], arm = q.i % 2, u = clamp((f.actT - q.at + .16) / .16, 0, 1), s = f.rig.core?.D?.s || 1; if (L) { L.pat(arm, q.x / s, q.z / s, u); if (q.last) L.pat(1 - arm, (q.x + .5) / s, (q.z + .4) / s, u); } if (f.actT >= q.at && !q.hit) { q.hit = true; strike(q.t, q.last ? 1.25 : .9, { knock: q.last ? 6 : 2, slow: .6 }); hush(q.x, q.z, q.r, q.last ? 'slam' : 'step'); G.shake(q.last ? .4 : .16); if (f.phase > 1 || q.last) puddle(f, q.x, q.z, q.r * .95, f.phase > 1 ? 4.5 : 3); } if (f.actT > q.at + .22) { if (L) { L.rest(arm); if (q.last) L.rest(1 - arm); } Pn.splice(j, 1); } }
      turn(f, facing(f), 1.5, f.dt); yield 0;
    } f.rig.stop(); gap(f, GAP); yield* tired(f, f.phase > 2 ? .9 : 1.3);
  },
  /** 베개 던지기: 발밑과 둘레에 베개가 떨어져 깃털로 터진다 */
  *pillows(f) {
    for (let j = 0; j < (f.phase > 2 ? 2 : 1); j++) { const w = .85; mark(f); const post = swing(f, 'cast', w); snd('swing', f, .5, .6); yield* aim(f, [], w, w, 4); const n = 4 + f.phase, a0 = rand(6.28), h = G.hero; for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / (n - 1), r = i ? rand(2.7, 3.6) : 0, p = G.level.clamp(h.x + Math.sin(a) * r, h.z + Math.cos(a) * r, h.x, h.z, .3); if (i && Math.hypot(p.x - h.x, p.z - h.z) < 1.6) continue; lob(f, pillow(), f.x + Math.sin(f.yaw) * 1.2, 2.6, f.z + Math.cos(f.yaw) * 1.2, p.x, p.z, { r: 1.45, t: 1.05 + i * .07, k: .85, high: 3.2, hit: { slow: .7 }, land: (x, z) => { feathers(x, z, 9); G.fx.burst('dust', x, .2, z, { scale: .7 }); snd('swing2', { x, z }, .45, .55); if (f.phase > 1 && i % 2 === 0) puddle(f, x, z, 1.3, 2.6); } }); } if (f.phase < 3 || j) { gap(f, GAP); yield post * .9; } else yield post * .5; }
  },
  /** 이불 펴기: 긴 이불이 굴러가며 덮친다. 뒤 단계는 갈래가 는다 */
  *quilt(f) {
    const w = 1.05, post = swing(f, 'slam', w); snd('chain', f, .25, .6); yield* aim(f, [], w * .35, w * .35, 6); const A = f.phase === 1 ? [0] : f.phase === 2 ? [-.38, .38] : [-.62, 0, .62], y0 = f.phase === 2 && !chance(.5) ? facing(f) + .38 : facing(f), x = f.x, z = f.z, rest = w - f.actT; f.yaw = y0; for (const a of A) { const y = y0 + a, len = reach(x, z, y, 12, .3); if (len > 3) unroll(f, x + Math.sin(y) * 1.2, z + Math.cos(y) * 1.2, y, len - 1.2, 2.5, rest, f.phase > 1 ? 3 : 2.2); } yield* till(f, w); G.shake(.3); snd('slam', f, .5, .7); gap(f, GAP); yield post * .5; yield* tired(f, 1.4);
  },
  /** 끌어안기: 모든 팔이 크게 벌어졌다 모인다. 바짝 붙거나 멀리 물러난다. 마지막 단계는 품 안도 곧 닫힌다 */
  *hug(f) {
    const w = 1.35, L = rig(f), post = swing(f, 'hug', w * .55 / .5); f.rig.play('hug', { dur: w / .55 }); const t = tele(f, 'ring', { w: 2.75, r: 7.4, t: w }); snd('castDark', f, .6, .7); if (L) L.spread = 1; for (let k = 0; f.actT < w - 1e-5; k++) { turn(f, facing(f), 1.6, f.dt); if (k % 3 === 0) { const a = rand(6.28), r = rand(4, 7.4); dot(f.x + Math.sin(a) * r, .3, f.z + Math.cos(a) * r, { vx: -Math.sin(a) * 4, vz: -Math.cos(a) * 4, vy: .3, life: .6, size: .3 }); } yield 0; }
    strike(t, 1.25, { knock: -5 }); if (L) L.spread = 0; G.fx.decal('ring', f.x, f.z, { size: 7.6, color: LAV, life: .4 }); G.fx.shock(f.x, 1, f.z, { radius: 7, strength: .5, life: .4 }); snd('heavy', f, .9, .55); G.shake(.35);
    if (f.phase > 2) { mark(f); const v = 1, q = tele(f, 'circle', { r: 3.4, t: v }); f.rig.play('slam', { dur: v / .6 }); yield* till(f, v); strike(q, 1.1, { knock: 8 }); hush(f.x, f.z, 3.4, 'slam'); G.shake(.4); } gap(f, GAP); yield post * .3 + .4; yield* tired(f, 1.3);
  },
  /** 잠든 사람들을 불러 온다 */
  *dream(f) { const w = 1.1, post = swing(f, 'summon', w); snd('wail', f, .7, .55); G.fx.decal('rune', f.x, f.z, { size: 3, color: LAV, life: 1.7 }); yield* aim(f, [], w, w, 3); const n = Math.min(3, 5 - adds(f)); for (let i = 0; i < n; i++) { const c = G.level.near(G.hero.x, G.hero.z, 4, 8) || f; K.spawn(i === 2 ? 'lampman' : 'sleeper', c.x, c.z, { level: f.level, pack: f.pack, asleep: false, summoned: true }); G.fx.burst('shadowPuff', c.x, 1, c.z, { color: LAV }); } gap(f, GAP); f.cd += .4; yield post; },
  /** 자장가: 한 마디 = 등불이 켜지고 → 잠이 방 가득 번지고 → 줄어든다. 줄어든 사이에 때리면 요람을 놓친다 */
  *lull(f) {
    yield* glide(f, f.home.x, f.home.z); mark(f); const S = f.S, L = rig(f), bars = 3, R = f.R + 1.5, IN = f.phase > 2 ? 2.1 : 2.6, UP = .75, HOLD = f.phase > 2 ? .9 : .75, DN = .55, BAR = IN + UP + HOLD + DN, CORE = 2.7, need = f.maxHp * [.04, .038, .038][f.phase - 1]; S.main.x = f.x; S.main.z = f.z; S.main.core = 3.4; f.crib = 0; f.lulling = true; f.rig.play('lull', { dur: 4, loop: true }); if (L) L.rock = 1; f.unstop = false; f.armor = true; f.vuln = 1.3;
    if (!f.sung) { f.sung = true; G.ui?.toast?.(tr('자장가가 번지면 등불 곁으로. 잦아들면 때려서 요람을 놓치게 하자'), WARM); } let lamps = [], last = null, warned = false;
    try {
      for (let b = 0; b < bars; b++) { // 등불 자리는 늘 지금 자리에서 걸어갈 만한 곳, 전 마디와 다른 곳
        const t0 = f.actT, h = G.hero, n = f.phase === 1 ? 2 : 1; lamps = []; const ha = Math.atan2(h.x - f.x, h.z - f.z), sd = chance(.5) ? 1 : -1; for (let i = 0; i < n; i++) { let p = null; for (let q = 0; q < 24 && !p; q++) { const a = ha + (i ? -sd : sd) * rand(.45, 1.25), r = rand(4.8, Math.min(f.R - 2, 6.8)), x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r; if (!G.level.blocked(x, z, .6) && Math.hypot(x - h.x, z - h.z) < 7.2 && (!last || Math.hypot(x - last.x, z - last.z) > 2.6 || q > 16)) p = { x, z }; } p ??= G.level.near(h.x, h.z, 1, 5) || { x: h.x, z: h.z }; lamps.push(light(f, p.x, p.z, f.phase > 2 ? 1.9 : 2.2)); } last = lamps[0]; snd('heart', f, .5, .7);
        const stop = t0 + BAR; let swelled = false; while (f.actT < stop) {
          const t = f.actT - t0; S.main.a = 1; S.main.r = t < IN ? CORE + .12 * Math.sin(t * 5) : t < IN + UP ? CORE + (R - CORE) * ((t - IN) / UP) ** 1.6 : t < IN + UP + HOLD ? R : CORE + (R - CORE) * (1 - (t - IN - UP - HOLD) / DN) ** 2; for (const l of lamps) l.a = clamp(t / .3, 0, 1) * (t > BAR - .25 ? clamp((BAR - t) / .25, 0, 1) : 1);
          S.warn = { t: Math.max(0, IN - t), up: UP, hold: Math.max(0, IN + UP + HOLD - t), lamps, R }; if (!swelled && t >= IN) { swelled = true; snd('wail', f, .55, .5 + b * .05); G.fx.decal('ring', f.x, f.z, { size: R, color: LAV, life: UP + .15 }); G.shake(.15); }
          if (chance(.5)) { const a = rand(6.28), r = rand(1, S.main.r); dot(f.x + Math.sin(a) * r, .1, f.z + Math.cos(a) * r, { vy: rand(.4, 1), life: 1, size: .18 }); } f.yaw = wrap(f.yaw + clamp(wrap(facing(f) - f.yaw), -1, 1) * f.dt * .7);
          if (L) L.shake = Math.max(0, L.shake - f.dt * 2.5); if (f.crib > need * .5 && !warned) { warned = true; G.ui?.number(f.x, f.h + .5, f.z, tr('요람이 기운다'), 'info', WARM); } if (f.crib >= need) return yield* spill(f, lamps); yield 0;
        } for (const l of lamps) dark(f, l); lamps = [];
      }
    } finally { f.lulling = false; f.armor = false; f.vuln = 1; S.warn = null; S.main.a = S.main.r = 0; S.main.core = 0; for (const l of lamps) dark(f, l); if (L) L.rock = L.shake = 0; }
    f.rig.stop(); gap(f, GAP); yield* tired(f, 1);
  },
  /** 눈맞춤(3단계): 눈을 뜨고 보는 동안 움직이면 들킨다. 감은 사이에 토닥임을 피해 자리를 옮긴다 */
  *gaze(f) {
    const S = f.S, n = 3, L = rig(f); yield* glide(f, f.home.x, f.home.z); if (!f.stared) { f.stared = true; G.ui?.toast?.(tr('눈을 뜨고 보는 동안에는 꼼짝 말고 자는 척하자'), PALE); } f.rig.play('gaze', { dur: 3, loop: true }); let hx = 0;
    try {
      for (let i = 0; i < n; i++) { const TELL = i ? .8 : 1.15, LOOK = [.95, .8, 1.15][i], h = G.hero; mark(f); S.look = { t: TELL, hold: LOOK }; snd('heart', f, .8, .8); G.ui?.number(h.x, 2.6, h.z, tr('쉿'), 'info', PALE); const d = G.fx.decal('ring', h.x, h.z, { size: 1.5, color: PALE, life: TELL, intensity: .9 });
        while (f.actT < TELL) { const k = f.actT / TELL; eyes(f, .3 * (1 - k) + (k > .75 ? (k - .75) * 4 : 0)); S.gaze = Math.max(0, k - .6) * .8; S.look.t = TELL - f.actT; turn(f, facing(f), 3, f.dt); d?.set?.({ x: G.hero.x, z: G.hero.z }); yield 0; }
        eyes(f, 1); G.fx.shock(f.x, 3, f.z, { radius: 13, strength: .5, life: .5 }); G.fx.light(f.x + Math.sin(f.yaw) * 2.5, .8, f.z + Math.cos(f.yaw) * 2.5, { color: LAV, intensity: 9, dist: 12, life: LOOK }); snd('blackhole', f, .4, 1.5); let moved = 0, caught = false; const t0 = f.actT;
        while (f.actT < t0 + LOOK) { const u = f.actT - t0; S.gaze = 1; S.look.t = 0; S.look.hold = LOOK - u; const q = G.hero; if (u > .2 && !q.dead && !(G.time - (q.lastHurt ?? -9) < .35) && !gone()) { if (S.sp > .7) moved += Math.min(S.sp, 12) * f.dt; if (moved > .4 && !caught) { caught = true; seen(f); } } yield 0; }
        S.look = null; S.gaze = 0; eyes(f, 0); yield .12;
        if (i < n - 1) { const h2 = G.hero, r = 2.1, x = h2.x, z = h2.z, T1 = .95, arm = i % 2, s = f.rig.core?.D?.s || 1; mark(f); const t = tele(f, 'circle', { x, z, r, t: T1, follow: false }); while (f.actT < T1) { L?.pat(arm, x / s, z / s, clamp((f.actT - T1 + .16) / .16, 0, 1)); yield 0; } L?.pat(arm, x / s, z / s, 1); strike(t, 1, { knock: 4 }); hush(x, z, r); G.shake(.2); yield .18; L?.rest(arm); } }
    } finally { S.look = null; S.gaze = 0; eyes(f, f.phase > 2 && !f.gone ? .45 : 0); void hx; }
    f.rig.stop(); gap(f, GAP); yield* tired(f, 2);
  },
};
const _p = [0, 0]; function at(f, d) { const p = ahead(f, d); _p[0] = p.x; _p[1] = p.z; return _p; }
const HP = { x: 0, y: 0, z: 0 };
/** 들켰다: 눈빛이 꽂힌다 */
function seen(f) { const h = G.hero; f.rig.head?.(HP); G.fx.lightning({ x: HP.y ? HP.x : f.x, y: HP.y || 3, z: HP.y ? HP.z : f.z }, { x: h.x, y: 1, z: h.z }, { color: PALE, width: .3, life: .3, jag: .15, branches: 0 }); G.ui?.number(h.x, 2.5, h.z, tr('들켰다'), 'info', '#ff9ad0'); snd('zap', h, .6, .6); hit(f, 1.2, { x: f.x, z: f.z, far: true, element: 'shadow', knock: 3, slow: 1 }); }
/** 요람을 놓쳤다: 가장 큰 빈틈 */
function* spill(f, lamps) {
  const L = rig(f), S = f.S; for (const l of [...lamps]) dark(f, l); S.main.a = S.main.r = 0; S.zones.length = 0; S.d = 0; f.lulling = false; f.unstop = true; f.poise = 0; if (L) { L.rock = 0; L.shake = 0; L.let(f.rig.core); } mark(f); const p = ahead(f, 1.6); G.fx.burst('perfect', f.x, 2, f.z, { color: WARM, scale: 1.5 }); G.fx.shock(p.x, .6, p.z, { radius: 7, strength: .8, life: .5 }); G.fx.burst('souls', p.x, .6, p.z, { scale: 1.4 }); G.fx.light(p.x, 1, p.z, { color: LAV, intensity: 30, dist: 12, life: 1 }); snd('wail', f, 1, .8); snd('shatter', p, .7, .6); G.shake(.6); G.hitstop(.08); feathers(p.x, p.z, 16, 1.5);
  try { yield* tired(f, 4.6, tr('요람을 놓쳤다')); if (L) L.take(); f.rig.play('lull', { dur: 2.4 }); yield .75; } finally { f.unstop = false; if (L && L.drop === 1) L.take(); } gap(f, GAP);
}

// ══ 등장, 단계, 최후 ══
function* intro(f) { // 요람을 흔들며 노래하다 고개를 든다
  dozeHaz(f); f.unstop = true; eyes(f, 0); const L = rig(f); if (L) L.rock = 1; f.rig.play('lull', { dur: 2.6, loop: true }); snd('wail', f, .5, .6); yield 1.3; if (L) L.rock = 0; f.rig.play('roar', { dur: 1.7 }); yield .7; G.fx.decal('ring', f.x, f.z, { size: 11, color: LAV, life: .9 }); G.fx.shock(f.x, 2, f.z, { radius: 10, strength: .7, life: .8 }); G.fx.light(f.x, 2.5, f.z, { color: LAV, intensity: 36, dist: 16, life: .8 }); feathers(f.x, f.z, 18, 2); G.shake(.4); yield .7; f.invuln = f.unstop = false; f.cd = .6; f.script = ['pat'];
}
function* change(f) {
  clearSleep(f); const last = f.phase === 3; f.unstop = true; f.y = 0; const L = rig(f); if (L?.drop === 1) L.take(); f.rig.play(last ? 'stagger' : 'roar', { dur: last ? 1.3 : 1.8, loop: last }); yield last ? 1.2 : .7;
  if (last) { f.rig.play('roar', { dur: 2 }); for (let t = 0; t < .8; t += f.dt) { eyes(f, clamp(t / .8, 0, 1) ** 2); if (f.S) f.S.gaze = t; yield 0; } eyes(f, 1); G.fx.beam(f.x, f.z, { color: PALE, height: 12, width: 1.6, life: 1.4 }); G.audio?.play('bossRoar'); f.rig.aura?.('#b9a8ff', 1.5); }
  G.fx.decal('ring', f.x, f.z, { size: 12, color: LAV, life: .9 }); G.fx.shock(f.x, 2, f.z, { radius: 11, strength: 1, life: .9 }); G.fx.burst('supernova', f.x, 2.4, f.z, { color: LAV, scale: .7 }); G.fx.light(f.x, 3, f.z, { color: last ? PALE : LAV, intensity: 44, dist: 18, life: 1 }); feathers(f.x, f.z, 24, 2.5); G.shake(.8); yield .9; if (f.S) f.S.gaze = 0; if (last) eyes(f, .45); f.invuln = f.unstop = false; f.script = last ? ['gaze', 'quilt', 'lull'] : ['dream', 'lull', 'hug']; f.cd = .3;
}
function* fall(f, dx, dz) { // 눈을 감고, 요람의 빛이 흩어진다
  clearSleep(f); const L = rig(f); if (L) { L.eye = 0; if (L.drop !== 1) L.let(f.rig.core); } f.rig.play('stagger', { dur: 1.5, loop: true }); snd('wail', f, .8, .5); for (let i = 0; i < 6; i++) { yield .2; const a = i * 2.4, x = f.x + Math.sin(a) * (.6 + i * .3), z = f.z + Math.cos(a) * (.6 + i * .3); G.fx.beam(x, z, { color: i % 2 ? LAV : WARM, height: 6 + i, width: .35, life: 2.2 - i * .2 }); G.fx.burst('souls', x, .8, z, { scale: .8 }); feathers(f.x, f.z, 7, 1.8); f.rig.flash(PALE, .5); snd('shrine', f, .4, 1.4 - i * .1); }
  f.rig.die(dx, dz, 2); G.fx.burst('supernova', f.x, 2, f.z, { color: LAV, scale: .9 }); G.fx.shock(f.x, 2, f.z, { radius: 13, strength: 1, life: 1.1 }); for (let i = 0; i < 3; i++) G.fx.decal('ring', f.x, f.z, { size: 6 + i * 4, color: i ? WARM : LAV, life: .9 + i * .3, delay: i * .12 }); G.fx.burst('souls', f.x, 1.2, f.z, { scale: 2.2 }); feathers(f.x, f.z, 26, 2.6); G.shake(.8); snd('bossDie', f, .6, .7);
}
function hurt(f, n, o) { if (f.lulling) { const h = G.hero, far = h ? Math.hypot(h.x - f.x, h.z - f.z) : 0; f.crib += n * (far > 6.5 ? .55 : 1); const L = rig(f); if (L) L.shake = Math.min(1, L.shake + .35); f.poise = 0; } bossHurt(f, n, o); }

export const CH2L = {
  sleep: {
    phases: [.66, .33], poise: .115, near: 3.5, say: ['', '', tr('잠든 사람들이 노래를 듣고 걸어온다'), tr('누메아가 눈을 떴다')],
    init: f => { f.R = 13; const a = []; for (let i = 0; i < 12; i++) a.push(reach(f.x, f.z, i * Math.PI / 6, 18, .3)); a.sort((x, y) => x - y); f.R = clamp(a[5], 6, 16); f.ash = LAV; if (G.scene) { for (const m of [fogMesh(), gaugeMesh()]) { G.scene.add(m); m.visible = false; } } },
    wake: f => run(f, intro(f)), hurt, tick: bossTick, change, fall, moves: {
      tuck: { w: d => d < 6 ? 3 : 0, go: nu.tuck }, pat: { w: d => d > 3 ? 3 : 1.4, go: nu.pat, cd: 6 }, pillows: { w: d => d > 4 ? 2.6 : 1.4, go: nu.pillows, cd: 7 }, quilt: { w: d => d > 3.5 ? 2.6 : 1.2, go: nu.quilt, cd: 8 },
      lull: { w: () => 2.4, go: nu.lull, cd: 30 }, hug: { phase: 2, w: d => d < 8 ? 2.4 : .8, go: nu.hug, cd: 11 }, dream: { phase: 2, w: () => 2.2, go: nu.dream, cd: 34, ok: f => adds(f) < 2 }, gaze: { phase: 3, w: () => 2.6, go: nu.gaze, cd: 19 },
    },
  },
};
void pick; void blast; void contact; void inside; void orbit; void sweepHaz;
