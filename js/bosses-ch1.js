// 1장 중간 보스 둘. 틀(단계·경직·기술 고르기)은 foes-boss.js, 예고·판정은 foes-kit.js.
// 베른(prior): 땅에 박은 사슬을 끝까지 놓지 않는다. 그동안 둘레를 한 바퀴 돌면 제 사슬에 감겨 넘어진다.
// 오스카(embalm): 방부액 웅덩이로 바닥을 좁히고 실로 끌어당긴다. 끌어당기는 길에 웅덩이가 있으면 제가 밟고 미끄러진다.
import { tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, rand, wrap, yawTo } from './core.js';
import { K, addHaz, ahead, aim, blast, contact, hit, inside, lob, lunge, mark, reach, run, snd, strike, swing, tele, till, turn } from './foes-kit.js';
import { adds, bossHurt, bossTick, facing, gap, quake, shine, slashFx, sweepHaz, tired } from './foes-boss.js';

const M4 = new T.Matrix4(), QT = new T.Quaternion(), QB = new T.Quaternion(), EU = new T.Euler(), P0 = new T.Vector3(), P1 = new T.Vector3(), ONE = new T.Vector3(1, 1, 1), ZERO = new T.Matrix4().makeScale(0, 0, 0), Y = new T.Vector3(0, 1, 0), HAND = { x: 0, y: 0, z: 0 };
const instanced = (geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; m.visible = false; return m; };
const attach = m => { if (m.parent !== G.scene) G.scene?.add(m); m.visible = true; return m; };
const say = (f, word, color = '#ffe08a') => G.ui?.number(f.x, f.h + .4, f.z, word, 'info', color);
/** 처음 한 번만 뜨는 귀띔 */
const told = {}, hint = (f, key, text) => { if (f[key]) return; f[key] = true; if (told[text] > G.real) return; told[text] = G.real + 60; G.ui?.toast?.(text, '#ffe08a'); };

// ── 사슬 줄 ── 꺾은선을 따라 고리를 늘어놓는다. 줄 SN개 × 고리 LN개를 메시 하나로
const SN = 12, LN = 46, PITCH = .3; let linkM = null, headM = null; const used = new Array(SN).fill(false);
function chainMeshes() {
  if (linkM) return; const g = new T.TorusGeometry(.105, .038, 5, 9); g.rotateY(Math.PI / 2); g.scale(1, 1, 1.75); linkM = instanced(g, new T.MeshStandardMaterial({ color: '#9a9ca6', metalness: .55, roughness: .42, emissive: '#23262f' }), SN * LN);
  const h = new T.TorusGeometry(.27, .065, 6, 14); h.rotateX(Math.PI / 2); headM = instanced(h, linkM.material, SN); linkM.castShadow = headM.castShadow = true;
}
/** 반환: { set([x,y,z, x,y,z …], 끝에 족쇄를 그릴지), kill() } */
function strand() {
  chainMeshes(); let s = used.indexOf(false); if (s < 0) return { set() {}, kill() {} }; used[s] = true; attach(linkM); attach(headM); let on = true;
  return {
    set(p, head = true) {
      if (!on) return; let total = 0; for (let i = 3; i < p.length; i += 3) total += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); const step = Math.max(PITCH, total / (LN - 1)), k0 = s * LN; let k = 0, acc = step * .5;
      for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dy = p[i + 1] - p[i - 2], dz = p[i + 2] - p[i - 1], L = Math.hypot(dx, dy, dz); if (L < 1e-4) continue; EU.set(-Math.asin(clamp(dy / L, -1, 1)), Math.atan2(dx, dz), 0, 'YXZ'); for (; acc <= L && k < LN; acc += step, k++) { const u = acc / L; EU.z = k & 1 ? 1.35 : -.2; QT.setFromEuler(EU); linkM.setMatrixAt(k0 + k, M4.compose(P0.set(p[i - 3] + dx * u, p[i - 2] + dy * u, p[i - 1] + dz * u), QT, ONE)); } acc -= L; }
      for (; k < LN; k++) linkM.setMatrixAt(k0 + k, ZERO); linkM.instanceMatrix.needsUpdate = true; const n = p.length; headM.setMatrixAt(s, head ? M4.makeTranslation(p[n - 3], Math.max(.08, p[n - 2]), p[n - 1]) : ZERO); headM.instanceMatrix.needsUpdate = true;
    },
    kill() { if (!on) return; on = false; used[s] = false; for (let k = 0; k < LN; k++) linkM.setMatrixAt(s * LN + k, ZERO); headM.setMatrixAt(s, ZERO); linkM.instanceMatrix.needsUpdate = headM.instanceMatrix.needsUpdate = true; if (!used.includes(true)) linkM.visible = headM.visible = false; },
  };
}
/** 보스 손에서 바닥의 한 점까지 늘어진 사슬 */
const LINE = new Array(12).fill(0);
function toGround(f, x, z, y0 = 1.3) { const L = LINE; L[0] = f.x; L[1] = y0; L[2] = f.z; for (let i = 1; i < 4; i++) { const u = i / 3; L[i * 3] = f.x + (x - f.x) * u; L[i * 3 + 1] = Math.max(.07, y0 * (1 - u) ** 2.4); L[i * 3 + 2] = f.z + (z - f.z) * u; } return L; }
/** 여러 예고를 한 번의 공격으로 판정한다 */
function volley(L, k, o) { let r = 'miss'; for (const t of L) if (r === 'miss') r = strike(t, k, o); else t.done = true; return r; }
/** 크게 넘어진다: 무력화와 같은 큰 빈틈. sweep이 false면 바닥에 깔린 것은 남긴다 */
function* fell(f, t, word, sweep = true, clip = null) {
  if (sweep) sweepHaz(f); f.poise = 0; f.unstop = true; f.y = 0; G.fx.burst('perfect', f.x, f.h * .5, f.z, { color: '#ffe08a', scale: 1.6 }); G.fx.shock(f.x, 1, f.z, { radius: 5, strength: .6, life: .5 }); snd('crit', f, 1, .7); G.hitstop(.08); G.shake(.5);
  if (clip) { f.vuln = 1.5; f.rig.play(clip, { dur: .7 }); yield .45; } G.fx.burst('slam', f.x, .1, f.z, { scale: 1.3 }); snd('slam', f, .9, .8); G.shake(.6); yield* tired(f, t, word); f.unstop = false; f.cd = .6;
}
function* roar(f, t, color, sound = 'bossRoar') { f.unstop = true; f.rig.play('roar', { dur: t }); yield t * .4; snd(sound, f); G.shake(.9); G.fx.shock(f.x, 2, f.z, { radius: 9, strength: 1, life: .8 }); G.fx.decal('ring', f.x, f.z, { size: 9, color, life: .8 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.4 }); G.fx.light(f.x, 2.5, f.z, { color, intensity: 34, dist: 14, life: .7 }); yield t * .5; }
const intro = color => function* (f) { yield* roar(f, 1.9, color); f.invuln = f.unstop = false; f.cd = .7; };
/** 영웅을 따라 도는 선 예고. lock초 뒤 방향이 굳는다 */
function* aimLine(f, t, w, lock, len) { while (f.actT < w - 1e-5) { if (f.actT < lock) { const b = f.yaw; turn(f, facing(f), 3.6, f.dt); if (b !== f.yaw) { t.yaw = f.yaw; const h = reach(f.x, f.z, f.yaw, len(), .25); if (Math.abs(h - t.h) > .35) { t.h = h; t.d?.set?.({ h }); } t.dirty = true; } } else f.armor = true; yield 0; } }

// ═════════════════════ 수도원장 베른 ═════════════════════
const PR = [[1, 1.5], [.7, 1.1]], STEEL = '#c3cfe6', TURNS = 5.7;   // TURNS: 감겨 넘어지기까지 돌아야 하는 각도(약 330도)
const pr = {
  *lash(f) { // 양손 사슬을 번갈아 휘두른다. 2단계는 마지막에 정면으로 길게 내리친다
    for (let i = 0; i < 2; i++) { const w = i ? .72 : .95; mark(f); const t = tele(f, 'cone', { r: 4.9, arc: .92, t: w }); swing(f, i ? 'atk2' : 'atk', w); snd('chain', f, .8, i ? 1.1 : .95); yield* aim(f, [t], w - .16, w * .5, 3.4); t.follow = false; yield* lunge(f, f.yaw, .8, w); strike(t, .95, { knock: 5 }); slashFx(f, 4.8, .98, { reverse: i === 1, color: STEEL, width: 1.2 }); snd('swing2', f, 1, .7); G.shake(.2); yield .16; }
    if (f.phase > 1) { const w = .8; mark(f); turn(f, facing(f), 9, .12); const t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, 8, .25), w: 1.5, t: w }); swing(f, 'slam', w); yield* aimLine(f, t, w, w * .4, () => 8); strike(t, 1.1, { knock: 6 }); flick(f, f.yaw, t.h); snd('clang', f, .9, .8); G.shake(.35); yield .2; }
    gap(f, PR); yield .7;
  },
  *whirl(f) { // 사슬을 크게 한 바퀴. 품 안이 안전하다. 그다음 발밑을 내리찍으니 다시 빠져나온다
    const w = 1.1, t = tele(f, 'ring', { w: 2.5, r: 6.7, t: w, follow: false }); swing(f, 'whirl', w); snd('chain', f, 1, .8); yield* till(f, w); strike(t, 1, { knock: 6 }); spin(f, 6.4); snd('heavy', f, 1, .8); G.shake(.3); yield .5;
    mark(f); const w2 = .85, c = tele(f, 'circle', { r: 2.7, t: w2, follow: false }); swing(f, 'slam', w2); yield* till(f, w2); strike(c, 1.05, { knock: 9 }); quake(f.x, f.z, 2.7, .45); gap(f, PR); yield .25; yield* tired(f, 1.3);
  },
  *pins(f) { // 사슬을 부채꼴로 박고, 잡아당겨 그 사이사이를 후린다. 사이로 파고들고, 다음엔 줄이 있던 자리로 옮긴다
    const wide = f.phase > 1, n = wide ? 8 : 5, step = wide ? Math.PI / 4 : .52, V = wide ? [1.1, .9, .78] : [1.15, .95], S = Array.from({ length: n }, strand), len = new Array(n).fill(0), ang = new Array(n).fill(0); let a0 = 0, show = 0, k = 1; const side = chance(.5) ? .5 : -.5;
    const h = addHaz({ foe: f, type: 'pins', x: f.x, z: f.z, update(dt) { if (!show) return true; k = Math.min(1, k + dt / .11); for (let i = 0; i < n; i++) { const b = ang[i] - (1 - k) * step * h.dir * .5; S[i].set(toGround(f, h.x + Math.sin(b) * len[i] * show, h.z + Math.cos(b) * len[i] * show)); } return true; }, kill() { for (const s of S) s.kill(); }, dir: 0 });
    for (let v = 0; v < V.length; v++) {
      const w = V[v]; mark(f); if (!v) { snd('chain', f, 1, .75); swing(f, 'slam', w); yield* aim(f, [], w * .25, w * .25, 9); a0 = f.yaw; } else { swing(f, 'yank', w); snd('chain', f, .9, .9 + v * .12); }
      const off = v % 2 ? side * step : 0, L = []; for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * step + off; L.push(tele(f, 'line', { yaw: a, h: reach(f.x, f.z, a, 9.5, .2), w: .95, t: w - f.actT, follow: false })); }
      yield* till(f, w); volley(L, v ? .9 : 1, { knock: 3, slow: .6 }); h.dir = v ? (v % 2 ? 1 : -1) * Math.sign(side) : 0; k = v ? 0 : 1; for (let i = 0; i < n; i++) { ang[i] = L[i].yaw; len[i] = L[i].h; G.fx.burst('spark', f.x + Math.sin(L[i].yaw) * (len[i] - .2), .2, f.z + Math.cos(L[i].yaw) * (len[i] - .2), { scale: .7, color: STEEL }); } show = 1; snd('clang', f, .8, .8 + v * .1); snd('slam', f, .7, 1.1); G.shake(.4); yield .14;
    }
    yield .2; h.dead = true; h.kill(); snd('chain', f, .6, 1.2); gap(f, PR); yield* tired(f, 1.4);
  },
  *bind(f) { // 족쇄를 던져 땅에 박고 버틴다. 이때 둘레를 한 바퀴 돌면 감겨 넘어진다
    const w = 1; mark(f); turn(f, facing(f), 12, .12); const far = () => clamp(f.d + 2.5, 5, 11), t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, far(), .25), w: 1.1, t: w }); swing(f, 'cast', w); snd('chain', f, 1, .9); yield* aimLine(f, t, w, w * .6, far); strike(t, .85, { knock: 3 });
    const ax = f.x + Math.sin(f.yaw) * t.h, az = f.z + Math.cos(f.yaw) * t.h, th = tether(f, ax, az); G.fx.burst('slam', ax, .1, az, { scale: .7 }); G.fx.decal('crack', ax, az, { size: 1.1, life: 6, color: '#8f9ab0', intensity: .5 }); snd('clang', { x: ax, z: az }, 1, .8); G.shake(.3); yield .3;
    hint(f, 'told', tr('원장은 박힌 사슬을 놓지 않는다. 둘레를 한 바퀴 돌아 감아 버리자')); f.rig.play('haul', { dur: 1.3, loop: true }); const D = f.phase > 1 ? 6 : 6.8; let c = 0, next = .55, hitT = null, b = null, half = false;
    while (c < D) {
      const h = G.hero; c += f.dt; if (h && !h.dead && !f.lost) { const nb = yawTo(f.x, f.z, h.x, h.z); if (b !== null && f.d < 9) th.wound += wrap(nb - b); b = nb; } else b = null;
      if (!half && Math.abs(th.wound) > TURNS * .5) { half = true; say(f, tr('사슬이 감긴다')); snd('chain', f, .9, 1.3); }
      if (Math.abs(th.wound) > TURNS) { run(f, fell(f, 3.9, tr('제 사슬에 걸렸다'))); yield 0; return; }
      if (!hitT) { turn(f, facing(f), 4.5, f.dt); if (c > next && c < D - 1.1 && f.d < 6) { hitT = tele(f, 'cone', { r: 4.3, arc: .72, t: .95 }); hitT.end = c + .95; swing(f, 'atk2', .95); } }
      else if (c < hitT.end - .55) { turn(f, facing(f), 4.5, f.dt); if (hitT.yaw !== f.yaw) { hitT.yaw = f.yaw; hitT.dirty = true; } }
      else if (c >= hitT.end - 1e-5) { strike(hitT, .8, { knock: 3 }); slashFx(f, 4.2, .78, { reverse: true, color: STEEL, width: 1 }); snd('swing2', f, 1, .8); hitT = null; next = c + (f.phase > 1 ? .5 : .8); f.after = c + .35; }
      if (f.after && c > f.after) { f.after = 0; f.rig.play('haul', { dur: 1.3, loop: true }); } yield 0;
    }
    // 못 감았다: 박힌 사슬을 홱 뽑아 끌어당긴다
    mark(f); const w2 = .9, y = yawTo(f.x, f.z, ax, az), p = tele(f, 'line', { yaw: y, h: Math.hypot(ax - f.x, az - f.z) + .3, w: 2.2, t: w2, follow: false }); swing(f, 'yank', w2); snd('chain', f, 1, 1.1); yield* till(f, w2); strike(p, 1.1, { knock: 5 }); th.reel(); snd('dash', f, .9, .8); G.shake(.35); gap(f, PR); yield .8;
  },
  *flock(f) { // 사슬로 묶어 둔 자들을 불러 세운다. 하나라도 서 있으면 원장이 덜 아프고, 다 쓰러지면 줄이 끊기며 휘청인다
    const w = 1; mark(f); const post = swing(f, 'summon', w); snd('chain', f, 1, .7); snd('castDark', f, .8, .8); G.fx.decal('rune', f.x, f.z, { size: 2.6, color: '#8f2a1a', life: 1.6 }); yield* aim(f, [], w, w, 3); G.shake(.3); const L = [], n = 3 - adds(f); for (let i = 0; i < n; i++) { const c = G.level.near(f.x, f.z, 2.5, 5.5) || f, o = K.spawn(i === 2 ? 'cultist' : 'skel', c.x, c.z, { level: f.level, pack: f.pack, asleep: false, rise: true, summoned: true }); if (o) L.push(o); } if (L.length) flock(f, L); say(f, tr('사슬이 대신 버틴다'), STEEL); gap(f, PR); yield post;
  },
};
/** 바닥을 치는 사슬 한 가닥이 잠깐 보였다 사라진다 */
function flick(f, yaw, len, life = .4) { const s = strand(); let t = 0; const x = f.x, z = f.z; addHaz({ foe: f, type: 'flick', update(dt) { t += dt; const k = t < .06 ? t / .06 : 1 - Math.max(0, (t - .2) / (life - .2)); s.set(toGround(f, x + Math.sin(yaw) * len * Math.max(.08, k), z + Math.cos(yaw) * len * Math.max(.08, k))); return t < life; }, kill() { s.kill(); } }); }
/** 두 가닥이 한 바퀴 돈다 */
function spin(f, len) { const A = [strand(), strand()], a0 = f.yaw; let t = 0; G.fx.slash({ x: f.x, y: .9, z: f.z, yaw: f.yaw, radius: len, arc: 6, color: STEEL, color2: '#ffffff', dur: .34, width: 1.3, intensity: 2 }); addHaz({ foe: f, type: 'spin', update(dt) { t += dt; for (let i = 0; i < 2; i++) { const p = LINE, a = a0 + i * Math.PI + t / .36 * 6.28; for (let j = 0; j < 4; j++) { const u = j / 3, b = a - u * u * .7, r = len * u * Math.min(1, t / .07, (.46 - t) / .1); p[j * 3] = f.x + Math.sin(b) * r; p[j * 3 + 1] = 1.25 - .35 * u; p[j * 3 + 2] = f.z + Math.cos(b) * r; } A[i].set(p); } return t < .44; }, kill() { A[0].kill(); A[1].kill(); } }); }
/** 땅에 박힌 사슬. wound(라디안)만큼 원장의 몸을 감는다 */
function tether(f, x, z) {
  const s = strand(), s2 = strand(), p = [], q = []; let t = 0, back = 0;
  const h = addHaz({ foe: f, type: 'tether', x, z, wound: 0, reel() { back = 1e-3; }, update(dt) {
    t += dt; if (back) { back += dt / .22; if (back >= 1) return false; } const a0 = yawTo(f.x, f.z, x, z), n = Math.min(26, 1 + Math.ceil(Math.abs(h.wound) / .3)), far = Math.min(1, t / .1) * (1 - back), sg = Math.sign(h.wound) || 1, d = Math.hypot(x - f.x, z - f.z); p.length = 0;
    p.push(f.x + Math.sin(a0 + sg * 1.2) * .5, 1, f.z + Math.cos(a0 + sg * 1.2) * .5); for (let i = 1; i <= 3; i++) { const u = i / 3, r = .5 + (d * far - .5) * u; p.push(f.x + Math.sin(a0) * r, Math.max(.06, 1.0 * (1 - u) ** 1.3), f.z + Math.cos(a0) * r); } s.set(p);
    q.length = 0; if (Math.abs(h.wound) > .3 && !back) { for (let i = 0; i < n; i++) { const u = i / (n - 1 || 1), a = a0 + h.wound * u; q.push(f.x + Math.sin(a) * (.62 + .05 * (i & 1)), 1 - .62 * u, f.z + Math.cos(a) * (.62 + .05 * (i & 1))); } if (q.length > 5) s2.set(q, false); }
    return true; }, kill() { s.kill(); s2.kill(); } });
  return h;
}
function flock(f, L) {
  const S = L.map(strand); f.linked = true; addHaz({ foe: f, type: 'flock', update() {
    let n = 0; L.forEach((o, i) => { if (o.dead) { S[i].kill(); return; } n++; const d = Math.hypot(o.x - f.x, o.z - f.z), sag = clamp(1 - d * .12, .15, .9); LINE[0] = f.x; LINE[1] = 1.4; LINE[2] = f.z; for (let j = 1; j < 4; j++) { const u = j / 3; LINE[j * 3] = f.x + (o.x - f.x) * u; LINE[j * 3 + 1] = (1.4 + (o.buried || o.rising > 0 ? -.6 : -.25) * u) * (1 - Math.sin(u * Math.PI) * sag * .7); LINE[j * 3 + 2] = f.z + (o.z - f.z) * u; } S[i].set(LINE); });
    if (n) return true; if (!f.dead && !f.unstop && !f.invuln) { snd('shatter', f, .8, .7); run(f, fell(f, 2.4, tr('사슬이 끊겼다'), true)); } return false;
  }, kill() { f.linked = false; for (const s of S) s.kill(); } });
}
function* prChange(f) { yield* roar(f, 1.8, '#8fa4d8'); f.invuln = f.unstop = false; f.script = ['flock', 'pins']; f.cd = .4; }
function* prFall(f, dx, dz) { f.rig.play('stagger', { dur: 1.3, loop: true }); G.fx.burst('blood', f.x, f.h * .5, f.z, { scale: 1.6, dirX: dx, dirZ: dz }); for (let i = 0; i < 4; i++) { yield .16; shine(f, i % 2 ? STEEL : '#8f2a1a'); G.fx.burst('spark', f.x + rand(-.8, .8), rand(.6, 2.4), f.z + rand(-.8, .8), { scale: 1.2, color: STEEL }); snd('chain', f, .9, .8 + i * .15); } f.rig.die(dx, dz, 3); yield .3; snd('clang', f, 1, .6); snd('slam', f, .9, .7); G.fx.burst('souls', f.x, 1, f.z, { scale: 2 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.4 }); G.shake(.7); }

// ═════════════════════ 염습사 오스카 ═════════════════════
const EM = [[1, 1.5], [.65, 1.05]], GREEN = '#9fdc3a', CAP = 8;
// 웅덩이: 출렁이는 초록 액체. 메시 하나로 CAP개. instanceColor = (보임, 씨앗, 끓는 정도)
let poolM = null; const poolUse = new Array(CAP).fill(false), COL = new T.Color();
function pools() {
  if (poolM) return poolM; const g = new T.PlaneGeometry(2.3, 2.3); g.rotateX(-Math.PI / 2);
  poolM = instanced(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vP;varying vec3 vI;void main(){vP=position.xz;vI=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT;varying vec2 vP;varying vec3 vI;
void main(){float s=vI.y*40.,r=length(vP),a=atan(vP.y,vP.x);float e=.93+.07*sin(a*3.+s)+.045*sin(a*5.-s*1.7)+.025*sin(a*11.+s*3.);float d=e-r;if(d<0.)discard;
vec2 q=vP*3.1+s;float n=sin(q.x+uT*.7+sin(q.y*1.4-uT*.5))*.5+sin(q.y*1.7-uT*.6+sin(q.x*1.9+uT*.4))*.5;float h=vI.z;
vec3 deep=mix(vec3(.012,.030,.008),vec3(.10,.03,.0),h),lit=mix(vec3(.10,.20,.022),vec3(.75,.20,.02),h);vec3 c=mix(deep,lit,smoothstep(-.7,.95,n));
float rim=smoothstep(.13,.02,d)*smoothstep(0.,.02,d);c+=mix(vec3(.30,.52,.07),vec3(1.7,.42,.06),h)*rim*(.8+.3*sin(a*7.+uT*2.));
float gl=smoothstep(.9,1.,sin(q.x*1.3-uT*.35+n)*sin(q.y*1.1+uT*.3));c+=vec3(.42,.55,.38)*gl*.7;
vec2 b=fract(vP*2.6+s)-.5,id=floor(vP*2.6+s);float ph=fract(uT*(.35+h*1.6)+fract(sin(dot(id,vec2(12.9,78.2)))*43758.5));float bd=abs(length(b)-ph*.2);c+=mix(vec3(.25,.4,.08),vec3(1.4,.5,.1),h)*smoothstep(.035,.0,bd)*(1.-ph);
gl_FragColor=vec4(c,smoothstep(0.,.05,d)*.93*vI.x);}` }), CAP); poolM.setColorAt(0, COL.set(0)); poolM.renderOrder = 1; return poolM;
}
export const poolsOf = f => K.haz.filter(h => h.type === 'pool' && h.foe === f && !h.dead && h.on);
function pool(f, x, z, r = 1.9, life = 17) {
  const m = pools(), mine = K.haz.filter(h => h.type === 'pool' && !h.dead); if (mine.length >= CAP - 1) mine[0].dry(); const s = poolUse.indexOf(false); if (s < 0) return null; poolUse[s] = true; attach(m); const seed = Math.random(); let t = 0, tick = .35;
  const q = addHaz({ foe: f, type: 'pool', x, z, r, heat: 0, get on() { return t > .3 && t < life - .35; }, dry() { life = Math.min(life, t + .35); }, update(dt) {
    t += dt; const k = clamp(Math.min(t / .3, (life - t) / .35), 0, 1), R = r * (.35 + .65 * k); m.setMatrixAt(s, M4.compose(P0.set(x, .035 + s * .003, z), QT.identity(), P1.set(R, 1, R))); m.setColorAt(s, COL.setRGB(k, seed, q.heat)); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.material.uniforms.uT.value = G.time % 600;
    const h = G.hero; if (h && !h.dead && q.on && !(h.inv > 0) && Math.hypot(h.x - x, h.z - z) < r * .92) { h.slowT = Math.max(h.slowT || 0, .3); if ((tick -= dt) <= 0) { tick = .7; hit(f, .2, { x, z, far: true, knock: 0 }); snd('orbHit', { x, z }, .35, .7); } } else tick = Math.max(tick, .35);
    if (chance(dt * (1.2 + q.heat * 10))) G.fx.spawn(bubble(x, z, r, q.heat)); return t < life;
  }, kill() { poolUse[s] = false; m.setMatrixAt(s, ZERO); m.instanceMatrix.needsUpdate = true; if (!poolUse.includes(true)) m.visible = false; } }); return q;
}
const _b = { x: 0, y: .1, z: 0, vx: 0, vy: .5, vz: 0, life: .8, size: .14, size1: .3, color: GREEN, intensity: 1, sprite: 'ring', grav: 0, drag: 1, add: .6 }; function bubble(x, z, r, heat) { const a = rand(6.28), d = Math.sqrt(Math.random()) * r * .8; _b.x = x + Math.sin(a) * d; _b.z = z + Math.cos(a) * d; _b.vy = .4 + heat; _b.color = heat > .3 ? '#ff8a3a' : GREEN; return _b; }
const splash = (x, z, k = 1) => { G.fx.burst('urn', x, .3, z, { scale: .7 * k, color: GREEN }); G.fx.burst('explosion', x, .3, z, { scale: .55 * k, color: GREEN }); snd('urn', { x, z }, .7, .8); };
// 날아가는 항아리
let jarM = null; const jarUse = new Array(CAP).fill(false);
function jar() {
  if (!jarM) jarM = instanced(new T.LatheGeometry([[0, -.24], [.17, -.24], [.21, -.12], [.2, .06], [.11, .17], [.12, .24], [0, .24]].map(p => new T.Vector2(...p)), 10), new T.MeshStandardMaterial({ color: '#5f8a2a', emissive: '#4a7a14', emissiveIntensity: .9, roughness: .2 }), CAP); jarM.castShadow = true; attach(jarM); let i = jarUse.indexOf(false); if (i < 0) i = 0; jarUse[i] = true;
  return { set(x, y, z, a = 0, b = 0) { EU.set(b, a, 0, 'XYZ'); jarM.setMatrixAt(i, M4.compose(P0.set(x, y, z), QT.setFromEuler(EU), ONE)); jarM.instanceMatrix.needsUpdate = true; }, kill() { jarUse[i] = false; jarM.setMatrixAt(i, ZERO); jarM.instanceMatrix.needsUpdate = true; if (!jarUse.includes(true)) jarM.visible = false; } };
}
// 실: 손에서 갈고리까지 팽팽한 붉은 줄 하나와 끝의 갈고리
let ropeM = null, barbM = null;
function rope(f, x, z) {
  if (!ropeM) { const g = new T.CylinderGeometry(.03, .03, 1, 5, 1, true); g.translate(0, .5, 0); ropeM = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color('#e8564a').multiplyScalar(1.25) })); const b = new T.TorusGeometry(.17, .04, 5, 12, 4.3); barbM = new T.Mesh(b, new T.MeshStandardMaterial({ color: '#b0aca0', metalness: .6, roughness: .35, emissive: '#26231d' })); ropeM.frustumCulled = barbM.frustumCulled = false; }
  attach(ropeM); attach(barbM); let t = 0; if (f.rig.core) f.rig.core.hookOut = true;
  return f.rope = addHaz({ foe: f, type: 'rope', x, z, y: .25, live: null, update(dt) {
    t += dt; f.rig.hand(HAND, 'L'); if (this.live) { this.x = this.live.x; this.z = this.live.z; this.y = 1.05; } const k = Math.min(1, t / .1); P0.set(HAND.x, HAND.y, HAND.z); if (!Number.isFinite(P0.x) || Math.hypot(P0.x - f.x, P0.z - f.z) > 4) P0.set(f.x, 1.4, f.z); P1.set(this.x, this.y, this.z).sub(P0).multiplyScalar(k); const L = P1.length() || .01; QB.setFromUnitVectors(Y, P1.divideScalar(L)); const j = 1 + Math.sin(t * 60) * .25 * Math.exp(-t * 3); ropeM.position.copy(P0); ropeM.quaternion.copy(QB); ropeM.scale.set(j, L, j); barbM.position.copy(P0).addScaledVector(P1, L); barbM.rotation.set(0, Math.atan2(P1.x, P1.z) + Math.PI / 2, .6); return true;
  }, kill() { ropeM.visible = barbM.visible = false; f.rope = null; if (f.rig.core) f.rig.core.hookOut = false; } });
}
const drop = h => { if (h && !h.dead) { h.dead = true; h.kill?.(); } };
const em = {
  *needle(f) { // 긴 바늘 연속 찌르기. 마지막은 길게 뛰어들고 바늘이 바닥에 박힌다
    const n = f.phase > 1 ? 4 : 3; for (let i = 0; i < n; i++) {
      const last = i === n - 1, w = [.95, .66, last ? .85 : .6, .85][i], len = last ? 7.4 : 5; mark(f); turn(f, facing(f), i ? 10 : 14, .12); const t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, len, .25), w: last ? 1.6 : 1.25, t: w, follow: !last }); if (!i) snd('growl', f, .7, .7); swing(f, 'stab', w); yield* aimLine(f, t, w - .12, w * .5, () => len); t.follow = false; f.ghost = true; yield* till(f, w); f.ghost = false; strike(t, last ? 1.15 : .85, { knock: last ? 7 : 3 }); snd('stab', f, 1, .7); G.fx.burst('spark', f.x + Math.sin(f.yaw) * t.h * .7, 1, f.z + Math.cos(f.yaw) * t.h * .7, { scale: .8, dirX: Math.sin(f.yaw), dirZ: Math.cos(f.yaw) }); G.shake(last ? .35 : .15);
      const go = Math.min(last ? 3 : 1.1, reach(f.x, f.z, f.yaw, 9, f.r) - .2); if (go > .1) yield* lunge(f, f.yaw, go, w + .13); yield last ? .15 : .1;
    } snd('clang', f, .7, 1.2); gap(f, EM); yield* tired(f, 1.7);
  },
  *hook(f) { // 갈고리로 크게 걸어 앞으로 끌어당긴 뒤 바늘로 내리찍는다
    const w = .98; mark(f); const t = tele(f, 'cone', { r: 4.5, arc: 1.15, t: w }); swing(f, 'atk', w); snd('swing', f, .7, .6); yield* aim(f, [t], w - .18, w * .5, 3.2); t.follow = false; yield* lunge(f, f.yaw, .9, w); const h = G.hero, d = Math.max(.1, Math.hypot(h.x - f.x, h.z - f.z)); strike(t, .9, { x: h.x + (h.x - f.x) / d, z: h.z + (h.z - f.z) / d, knock: 6 }); slashFx(f, 4.4, 1.2, { reverse: true, color: '#ff6a4a' }); snd('heavy', f, 1, .9); G.shake(.25); yield .3;
    mark(f); turn(f, facing(f), 9, .12); const w2 = f.phase > 1 ? .72 : .85, p = ahead(f, 2), c = tele(f, 'circle', { x: p.x, z: p.z, r: 2.1, t: w2, follow: false }); swing(f, 'slam', w2); yield* till(f, w2); strike(c, 1.1, { knock: 6 }); quake(c.x, c.z, 2.1, .4); gap(f, EM); yield .8;
  },
  *jars(f) { // 방부액 항아리를 던져 웅덩이를 남긴다. 하나는 발밑, 하나는 사이에
    const w = .85; mark(f); const post = swing(f, 'dig', w); snd('bloat', f, .5, 1.3); yield* aim(f, [], w, w, 4); const n = f.phase > 1 ? 5 : 3, d = clamp(f.d, 3.4, 10), a = facing(f), S = [[a, d], [a + rand(-.12, .12), d * .52], [a + (chance(.5) ? 1 : -1) * Math.min(1, 3.4 / d), d], [a - Math.min(1, 3.4 / d), d * .95], [a + rand(-1, 1), d + 3]], hx = f.x + Math.sin(f.yaw) * .9, hz = f.z + Math.cos(f.yaw) * .9; snd('swing2', f, .9, .8);
    for (let i = 0; i < n; i++) { const [q, r] = S[i], c = G.level.clamp(f.x + Math.sin(q) * r, f.z + Math.cos(q) * r, f.x, f.z, .5); lob(f, jar(), hx, 2.2, hz, c.x, c.z, { r: 1.75, t: .95 + i * .13, k: .75, high: 3, hit: { slow: .8 }, land: (x, z) => { splash(x, z); if (!f.dead) pool(f, x, z, 1.9 + rand(.25)); } }); }
    gap(f, EM); yield post * .7 + .4;
  },
  *thread(f) { // 실 매단 갈고리. 맞으면 서로 끌려가고, 빗나가면 박힌 곳으로 제 몸을 끌고 간다. 길에 웅덩이가 있으면 미끄러진다
    const w = 1; mark(f); turn(f, facing(f), 12, .12); const far = () => clamp(f.d + 3, 6, 12), t = tele(f, 'line', { h: reach(f.x, f.z, f.yaw, far(), .25), w: 1, t: w }); swing(f, 'cast', w); snd('bow', f, .8, .6); yield* aimLine(f, t, w, w * .62, far); const got = strike(t, .5, { knock: 0 }) === 'hit', x = f.x + Math.sin(f.yaw) * t.h, z = f.z + Math.cos(f.yaw) * t.h, r = rope(f, x, z), under = new Set(poolsOf(f).filter(q => Math.hypot(q.x - f.x, q.z - f.z) < q.r)); snd('arrowHit', { x, z }, 1, .7); if (poolsOf(f).length) hint(f, 'told', tr('실을 당길 때 사이에 웅덩이가 있으면 제가 밟고 미끄러진다'));
    const wet = () => { const q = poolsOf(f).find(q => !under.has(q) && Math.hypot(q.x - f.x, q.z - f.z) < q.r * .85); if (!q) return false; splash(q.x, q.z, 1.6); for (const o of poolsOf(f)) o.dry(); drop(r); run(f, fell(f, 3.4, tr('미끄러졌다'), false, 'slip')); return true; };
    if (got) { r.live = G.hero; say(G.hero.h ? G.hero : { x: G.hero.x, z: G.hero.z, h: 1.9 }, tr('실에 걸렸다'), '#ff8a7a'); f.rig.play('reel', { dur: .9, loop: true }); const v = f.phase > 1 ? 3.6 : 3; let c = 0, s = 0; yield .2;
      while (c < 3.4 && f.d > 2.3) { const h = G.hero; if (!h || h.dead || f.lost) break; c += f.dt; const ux = (h.x - f.x) / (f.d || 1), uz = (h.z - f.z) / (f.d || 1); f.yaw = Math.atan2(ux, uz); if (!(h.inv > 0)) G.level.move(h, -ux * 2.4 * f.dt, -uz * 2.4 * f.dt, h.r || .4); f.wx = ux * v; f.wz = uz * v; if ((s -= f.dt) < 0) { s = .45; snd('chain', f, .45, 1.7); } if (wet()) { yield 0; return; } yield 0; }
    } else { // 빈 바닥에 박혔다
      f.rig.play('reel', { dur: .8, loop: true }); mark(f); const y = f.yaw, len = Math.max(1, t.h - 1), T2 = .7, p = tele(f, 'line', { yaw: y, h: t.h, w: 2, t: T2, follow: false }); yield* till(f, T2); p.done = true; let slip = false; snd('dash', f, 1, .7); yield* lunge(f, y, len, T2 + len / 10.5, () => { if (!f.hitOnce && inside(p)) contact(f, .95, { knock: 7 }, .45); if (chance(.3)) G.fx.burst('dust', f.x, .1, f.z, { scale: .7 }); return slip = wet(); }); if (slip) { yield 0; return; }
    }
    drop(r); mark(f); const w2 = .85, c = tele(f, 'circle', { r: 2.7, t: w2, follow: false }); swing(f, 'slam', w2); yield* till(f, w2); strike(c, 1.15, { knock: 8 }); quake(f.x, f.z, 2.7, .5); gap(f, EM); yield .9;
  },
  *boil(f) { // 깔아 둔 웅덩이를 하나씩 끓여 터뜨린다. 터진 웅덩이는 마른다
    const w = .9; mark(f); swing(f, 'summon', w); snd('bloat', f, 1, .8); G.fx.decal('rune', f.x, f.z, { size: 2.6, color: '#ff6a2a', life: 1.5 }); yield* till(f, w * .7); const L = poolsOf(f).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
    L.forEach((q, i) => { const T1 = 1.15 + i * .2; let t = 0; addHaz({ foe: f, type: 'heat', update(dt) { t += dt; q.heat = clamp(t / T1, 0, 1); return t < T1 && !q.dead; }, kill() { q.heat = 0; } }); blast(f, q.x, q.z, { r: q.r + .75, t: T1, k: 1.05, hit: { knock: 5 }, boom: (x, z) => { q.dry(); splash(x, z, 1.7); G.fx.burst('fireImpact', x, .4, z, { scale: 1.2, color: '#ff9a3a' }); G.fx.shock(x, .8, z, { radius: 3.5, strength: .4, life: .35 }); snd('burst', { x, z }, .8, rand(.9, 1.1)); G.shake(.25); } }); });
    gap(f, EM); yield 1.2 + L.length * .2;
  },
};
function* emChange(f) {
  yield* roar(f, 1.8, GREEN, 'bruteRoar'); G.fx.burst('explosion', f.x, 2.2, f.z, { color: GREEN, scale: 1.3 }); snd('shatter', f, .9, .8); snd('skelRise', f, .9, .8); for (const type of ['zombie', 'zombie', 'bloater']) { if (adds(f) >= 3) break; const c = G.level.near(f.x, f.z, 3, 6.5) || f; K.spawn(type, c.x, c.z, { level: f.level, pack: f.pack, asleep: false, rise: true, summoned: true }); }
  f.invuln = f.unstop = false; f.script = ['jars', 'thread']; f.cd = .4;
}
function* emFall(f, dx, dz) { drop(f.rope); f.rig.play('stagger', { dur: 1.2, loop: true }); G.fx.burst('blood', f.x, f.h * .5, f.z, { scale: 1.8, dirX: dx, dirZ: dz }); for (let i = 0; i < 4; i++) { yield .16; shine(f, i % 2 ? GREEN : '#ff7a3a'); snd('urn', f, .8, .7 + i * .12); } G.fx.burst('explosion', f.x - Math.sin(f.yaw) * .6, 2, f.z - Math.cos(f.yaw) * .6, { color: GREEN, scale: 1.7 }); snd('burst', f, 1, .7); snd('shatter', f, 1, .7); f.rig.die(dx, dz, 3); yield .3; G.fx.burst('souls', f.x, 1, f.z, { scale: 1.8 }); G.fx.burst('slam', f.x, .1, f.z, { scale: 1.6 }); snd('slam', f, 1, .6); G.shake(.8); }

/** 방에 들어올 때 메시를 미리 올려 첫 공격의 끊김을 없앤다 */
const warm = L => { if (!G.scene) return; for (const m of L) { G.scene.add(m); m.visible = false; } };
export const CH1 = {
  prior: { phases: [.5], poise: .19, near: 3, init() { chainMeshes(); warm([linkM, headM]); }, wake: f => run(f, intro('#8fa4d8')(f)), hurt: bossHurt, change: prChange, fall: prFall, tick(f, dt) { bossTick(f, dt); if (f.linked && f.vuln === 1) f.vuln = .6; }, moves: {
    lash: { w: d => d < 5.8 ? 3 : 0, go: pr.lash }, whirl: { w: d => d < 7 ? 2.2 : .5, go: pr.whirl, cd: 8 }, pins: { w: d => d > 2.6 ? 2.6 : 1.5, go: pr.pins, cd: 9 }, bind: { w: d => d < 9 ? 3.2 : 2, go: pr.bind, cd: 15 }, flock: { phase: 2, w: () => 3, go: pr.flock, cd: 32, ok: f => adds(f) < 1 && !f.linked } } },
  embalm: { phases: [.5], poise: .19, near: 2.9, init() { warm([pools()]); }, wake: f => run(f, intro(GREEN)(f)), hurt: bossHurt, change: emChange, fall: emFall, tick(f, dt) { bossTick(f, dt); if (f.rope && !f.act) drop(f.rope); }, moves: {
    needle: { w: d => d < 6.5 ? 2.8 : .4, go: em.needle, cd: 4 }, hook: { w: d => d < 5 ? 2.8 : 0, go: em.hook }, jars: { w: () => 2.6, go: em.jars, cd: 7, ok: f => poolsOf(f).length < 5 }, thread: { w: d => d > 3 ? 3.6 : 1.6, go: em.thread, cd: 9, ok: f => poolsOf(f).length > 0 }, boil: { phase: 2, w: () => 3, go: em.boil, cd: 16, ok: f => poolsOf(f).length > 2 } } },
};
