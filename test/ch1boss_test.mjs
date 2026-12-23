// 1장 중간 보스 시험: node test/ch1boss_test.mjs [fast]. 틀은 foes_test.mjs와 같다(가짜 그림·소리, 진짜 길찾기)
import { registerHooks } from 'node:module';
const STUB = 'data:text/javascript,' + encodeURIComponent(`export const rigs=new Set();let bad=0;export const S={bad:()=>bad};
const num=v=>{if(!Number.isFinite(v))bad++;};
export function createRig(kind,o={}){const r={kind,object:{visible:true,parent:null,remove(){}},height:0,plays:0,dead:false,gone:false,clip:null,frozen:false,al:1,
update(dt,p){if(r.gone)throw new Error('update after dispose '+kind);num(p.x);num(p.z);num(p.y);num(p.yaw);num(p.vx);num(p.vz);r.y=p.y;},play(c,q={}){if(r.gone)throw new Error('play after dispose');num(q.dur??1);r.clip=c;r.plays++;},stop(){r.clip=null;},flash(){},tint(){if(r.gone)throw new Error('tint after dispose')},freeze(b){r.frozen=b;},dissolve(k){num(k);},glow(){},aura(){},alpha(a){r.al=a;},die(x,z,f){num(x);num(z);num(f);r.dead=true;},tip(o){o.x=o.y=o.z=0;return o},base(o){o.x=o.y=o.z=0;return o},tip2(o){return r.tip(o)},base2(o){return r.tip(o)},hand(o){return r.tip(o)},head(o){return r.tip(o)},afterimage(){},deadT:0,dispose(){if(r.gone)throw new Error('double dispose');r.gone=true;rigs.delete(r);}};rigs.add(r);return r;}`);
registerHooks({ resolve(s, c, n) { return s === './model.js' ? { url: STUB, shortCircuit: true } : n(s, c); } });
const { G, rand, wrap } = await import('../js/core.js'), { calcStats, makeItem } = await import('../js/items.js'), { DODGE, FOES, AFFIXES } = await import('../js/data.js'), { hurtFoe, foesInCone } = await import('../js/combat.js');
const { createHero } = await import('../js/player.js'), { talentOffer } = await import('../js/items.js'), { CLASSES } = await import('../js/data.js');
const { Nav } = await import('../js/level-nav.js'), { spawnFoe, updateFoes, clearFoes, debug } = await import('../js/foes.js'), { inside, K } = await import('../js/foes-kit.js'), { rigs, S } = await import(STUB);
const { poolsOf } = await import('../js/bosses-ch1.js'); const FAST = process.argv.includes('fast'), only = process.argv.find(a => a.startsWith('only='))?.slice(5);

// ── 가짜 화면·소리 ──
const live = { decal: new Set(), prop: new Set() }; let maxDecal = 0, maxProp = 0, fxErr = 0; const kinds = {}; const chk = (...a) => { for (const v of a) if (v !== undefined && !Number.isFinite(v)) { fxErr++; if (fxErr < 4) console.log('NaN fx', new Error().stack.split('\n').slice(2, 5).join('|')); } };
const DEC = new Set('warn warnCone warnLine warnRing ring rune scorch blood crack frost fire smoke aimCircle aimLine aimCone range shadow target aura'.split(' ')), PROP = {}, BUR = new Set('hit blood bone dust spark explosion fireImpact iceBurst iceShatter lightHit shadowPuff smokeCloud slam shield perfect levelup heal pickup portal embers souls boneRise supernova arcane swordHit coin urn web holy'.split(' ')), SPR = new Set('glow flame smoke streak flare shard ring drop feather rune'.split(' ')), PK = new Set('orb firebolt icebolt knife arrow meteor sword skull icespike blackhole bell bomb wave gravehand chain'.split(' ')), SND = new Set('swing swing2 heavy hit hit2 hitHeavy hitBone crit slam dash whirl leap sword boltFire boltIce boltLight fire meteorFall boom zap thunder nova shatter freeze blackhole supernova knife shadow stab smoke dodge blink perfect hurt lowhp die foeDie foeDie2 growl howl skelRise bow arrowHit castDark orbHit bloat burst wail bruteRoar chain clang heart bossRoar bossDie dig urn chest coin item legend equip potion levelup click open close portal gate seal shrine step questDone hammer'.split(' '));
const need = (set, k, w) => { if (!set.has(k)) throw new Error(`없는 ${w}: ${k}`); };
G.fx = {
  t: 0, decal(type, x, z, o = {}) { need(DEC, type, '바닥'); chk(x, z, o.size, o.w, o.h, o.yaw, o.arc, o.life); const d = { type, left: (o.life ?? 1e9) + (o.delay || 0), set(q) { chk(q.x, q.z, q.yaw, q.size, q.h); }, kill() { live.decal.delete(d); } }; live.decal.add(d); return d; },
  prop(k) { need(PK, k, '소품'); const p = { k, set(...a) { chk(...a); }, scale() {}, alpha() {}, kill() { live.prop.delete(p); } }; live.prop.add(p); const n = [...live.prop].filter(q => q.k === k).length; PROP[k] = Math.max(PROP[k] || 0, n); return p; },
  burst(k, x, y, z, o = {}) { need(BUR, k, '폭발'); chk(x, y, z, o.scale, o.dirX, o.dirZ); }, spawn(o) { need(SPR, o.sprite, '입자'); chk(o.x, o.y, o.z); }, slash(o) { chk(o.x, o.z, o.yaw, o.radius); }, lightning(a, b) { chk(a.x, b.x); }, beam() { return { kill() {} }; }, shock() {}, light() { return { set() {}, kill() {} }; }, trail() { return { stop() {} }; }, clear() {},
  update(dt) { for (const d of live.decal) if ((d.left -= dt) <= 0) live.decal.delete(d); maxDecal = Math.max(maxDecal, live.decal.size); maxProp = Math.max(maxProp, live.prop.size); },
};
G.audio = { play(n) { need(SND, n, '소리'); kinds[n] = (kinds[n] || 0) + 1; }, loop: () => ({ vol() {}, stop() {} }) }; const words = {}; G.ui = { number(x, y, z, t) { chk(x, y, z); if (typeof t === 'string') words[t] = (words[t] || 0) + 1; }, toast() {} }; G.input = { move: { x: 0, z: 0 }, attack: false, attackAim: null, queue: [], aiming: null, enabled: true, vibrate() {} }; G.scene = { add(o) { if (o && 'parent' in o) o.parent = G.scene; }, remove() {} };

// ── 지도 ──
function map(W, H, fn, caps = []) { const c = new Uint8Array(W * H); for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (x > 0 && z > 0 && x < W - 1 && z < H - 1 && fn(x, z)) c[z * W + x] = 1; const n = new Nav(W, H, -W, -H, c); for (const [x, z, r] of caps) n.add(x, z, x, z, r, true); return n; }
const ROOM = () => map(11, 11, () => true, [[-5, -4, .5], [5, 4, .5]]), ARENA = () => map(17, 17, (x, z) => Math.hypot(x - 8, z - 8) < 6.7), HALL = () => map(24, 14, (x, z) => (x < 8 || x > 15 || z === 6 || z === 7), [[-14, 3, .5], [16, -4, .6]]);
function setLevel(n) { n.bake(...(n === null ? [0, 0] : start)); G.level = { nav: n, things: [{ type: 'bell', rings: 0, ring() { this.rings++; } }], move: (e, a, b, r) => n.move(e, a, b, r), blocked: (x, z, r) => n.blocked(x, z, r), los: (...a) => n.los(...a), clamp: (...a) => n.clamp(...a), near: (x, z, a, b) => n.near(x, z, a, b), flow: (x, z, o) => n.flow(x, z, o), updateFlow: (x, z) => n.updateFlow(x, z) }; }
let start = [0, 0];

// ── 영웅 흉내 ── mode: still 가만히 / melee 달려가 때리기만 / dodge 0.28초 반응으로 예고를 피하며 때리기
function hero(cls, lv, x, z, god = true) {
  const g = (s, r) => makeItem(lv, { slot: s, rar: r, cls }), h = { cls, level: lv, x, z, yaw: 0, r: .4, gear: { weapon: g('weapon', 1), armor: g('armor', 1), helm: g('helm', 1), boots: g('boots', 0), charm: g('charm', 0) }, talents: {}, buff: { insight: 0, resonance: 0 }, combo: 0, comboT: 0, inv: 0, dodgeAge: 99, perfectWin: DODGE.perfect, perfectUsed: true, shield: 0, res: 0, maxRes: 100, cds: [0, 0, 0, 0, 0], stealth: 0, dead: false, dodgeN: 2, dodgeCd: 0, slowT: 0, dmg: 0, hits: 0, dodged: 0, perf: 0, dealt: 0, by: {}, god };
  calcStats(h); h.hp = h.stats.maxHp; h.onHurt = (n, o) => { h.dmg += n; h.hits++; h.by[o.name] = (h.by[o.name] || 0) + n; if (god) h.hp = h.stats.maxHp; }; h.onDeath = o => { if (god) { h.dead = false; h.hp = h.stats.maxHp; h.dmg += h.hp; h.hits++; } else h.deadAt = G.time; }; return h;
}
/** 진짜 player.js 영웅: 레벨에 맞는 마법 장비와 특성(레벨-1개) */
function realHero(cls, lv, x, z, god) {
  const g = (s, r) => makeItem(lv, { slot: s, rar: r, cls }), h = createHero(cls, { level: lv, gear: { weapon: g('weapon', 1), armor: g('armor', 1), helm: g('helm', 1), boots: g('boots', 0), charm: g('charm', 0) }, talents: {}, potions: 4 });
  for (let i = 1; i < lv; i++) { const t = talentOffer(h)[Math.floor(Math.random() * 3)]; if (t) h.talents[t.id] = (h.talents[t.id] || 0) + 1; } h.refresh(); h.hp = h.stats.maxHp; h.place(x, z, 0); Object.assign(h, { real: true, dmg: 0, hits: 0, dodged: 0, by: {}, god, drank: 0 });
  const a = h.onHurt, b = h.onDeath; h.onHurt = (n, o) => { h.dmg += n; h.hits++; h.by[o.name] = (h.by[o.name] || 0) + n; if (god) h.hp = h.stats.maxHp; a(n, o); }; h.onDeath = o => { if (god) { h.dead = false; h.dmg += h.stats.maxHp * .5; h.hits++; h.hp = h.stats.maxHp; } else { h.deadAt = G.time; b(o); } }; return h;
}
const DIRS = Array.from({ length: 16 }, (_, i) => [Math.sin(i / 8 * Math.PI), Math.cos(i / 8 * Math.PI)]);
let nTr = 0; const hist = []; const seen = new WeakMap(); const known = (o, react) => { let s = seen.get(o); if (!s) seen.set(o, s = { at: G.time, ok: Math.random() < h0.see }); return s.ok && G.time - s.at >= react; }; let h0;
/** 속도 (vx,vz)로 갈 때 앞으로 T초 안에 맞는 첫 시각 */
function risk(h, vx, vz, T, react, roll = false) {   // roll: (vx,vz) 방향으로 구른 뒤 멈춘다고 볼 때
  const L = G.level, inv = roll ? .29 : Math.max(0, h.inv - .01); let first = 9; const rl = roll ? DODGE.dist[h.cls] / Math.hypot(vx, vz) : 0, end = roll ? rl : T; let stop = end; if (vx || vz) for (let u = end / 7; u <= end + 1e-6; u += end / 7) if (L.blocked(h.x + vx * u, h.z + vz * u, .36)) { stop = u - end / 7; break; } const pos = t => { const u = Math.min(stop, roll ? Math.min(1, t / .36) * rl : t); return [h.x + vx * u, h.z + vz * u]; };
  // 벽에 닿으면 거기서 멈춘다고 본다
  for (const q of K.teles) { if (q.dead || q.done && q.t < -.01 || !known(q, react)) continue; const t = Math.max(0, q.t) + (q.proj ? Math.hypot(h.x - q.x, h.z - q.z) / 16 : 0); if (t > T || t < inv) continue; const [x, z] = pos(t); if (inside(q, x, z, .42)) first = Math.min(first, t); if (q.kind === 'line' && !q.proj) { const [a, b] = pos(t + .25); if (inside(q, a, b, .42)) first = Math.min(first, t + .1); } }
  for (const q of K.haz) { if (q.dead || !known(q, q.type === 'proj' ? .06 : react)) continue;
    if (q.type === 'proj' && !q.spent) for (let t = inv; t < T; t += .06) { const [x, z] = pos(t); if (Math.hypot(q.x + q.vx * t - x, q.z + q.vz * t - z) < q.r + .15) { first = Math.min(first, t); break; } }
    if (q.type === 'wave' && !q.spent) for (let t = 0; t < T; t += .04) { const R = q.wait > 0 ? 1.2 + Math.max(0, t - q.wait) * q.speed : q.R + t * q.speed; if (t < q.wait) continue; const [x, z] = pos(t), d = Math.hypot(x - q.x, z - q.z); if (R > q.r1 - .7) break; if (Math.abs(d - R) < q.band + .3 && !q.inGap(x, z)) { if (t < inv) break; first = Math.min(first, t); break; } }
    if (q.type === 'spokes') for (let t = inv; t < T; t += .08) { const [x, z] = pos(t), dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < 1.3) continue; let hit = false; for (let i = 0; i < q.n; i++) { const e = wrap(Math.atan2(dx, dz) - q.a - q.om * t - i * 6.2832 / q.n); if (Math.abs(e) < 1 && Math.abs(Math.sin(e)) * d < .85) hit = true; } if (hit) { first = Math.min(first, t); break; } }
    if (q.type === 'pool' && q.on) { const [x, z] = pos(Math.min(T, .35)); if (Math.hypot(x - q.x, z - q.z) < q.r) first = Math.min(first, .6); }
    if (q.type === 'fire' && q.hot) for (let t = 0; t < .5; t += .1) { const [x, z] = pos(t); if (Math.hypot(x - q.x, z - q.z) < 1) { first = Math.min(first, t + .3); break; } } }
  return first;
}
/** 진짜 영웅을 입력으로만 조종한다 */
function drive(h, mode, dt) {
  const I = G.input; I.attack = false; if (h.dead) return; let foe = null, bd = 99; for (const f of G.foes) if (!f.dead && !f.hidden && f.awake) { const d = Math.hypot(f.x - h.x, f.z - h.z) - f.r; if (d < bd) { bd = d; foe = f; } }
  const sp = h.stats.speed * (h.slowT > 0 ? .62 : 1), want = h.cls === 'mage' ? 6.5 : 1.3; let danger = 9;
  if ((think -= dt) <= 0) { think = .05; let wx = 0, wz = 0; if (foe) { const d = bd + foe.r || 1, s = bd > want ? 1 : h.cls === 'mage' && bd < 4 ? -1 : 0; wx = (foe.x - h.x) / d * s; wz = (foe.z - h.z) / d * s; } vx = wx * sp; vz = wz * sp;
    if (mode === 'dodge') { danger = risk(h, vx, vz, 1.1, h.react); if (danger < 1) { let best = danger, bx = vx, bz = vz; for (const [a, b] of [[0, 0], ...DIRS]) { const r = risk(h, a * sp, b * sp, 1.1, h.react) + Math.random() * .02; if (r > best) { best = r; bx = a * sp; bz = b * sp; } } vx = bx; vz = bz; if (best < .2 && h.dodgeN > 0 && h.inv <= 0) { let rb = -1; for (const [a, b] of DIRS) { const r = risk(h, a * sp, b * sp, 1.1, h.react, true) + Math.random() * .02; if (r > rb) { rb = r; vx = a * sp; vz = b * sp; } } I.queue.push({ type: 'dodge' }); h.dodged++; } } } h.fear = danger; }
  if (mode !== 'still') { I.move.x = vx / sp; I.move.z = vz / sp; } else I.move.x = I.move.z = 0; const safe = mode !== 'dodge' || (h.fear ?? 9) > .5; if (!foe || !safe) return;
  if (bd < (h.cls === 'mage' ? 10 : 2.2)) I.attack = true; if (h.hp < h.stats.maxHp * .45 && h.potions > 0 && h.potionCd <= 0 && !h.god) { I.queue.push({ type: 'potion' }); h.drank++; }
  if (bd < 6 && Math.random() < dt * 3) for (const i of [4, 3, 1, 2]) if (h.charges[i] > 0 && h.res >= CLASSES[h.cls].skills[i].cost && !(i === 4 && !foe.boss && !foe.elite.length && G.foes.length < 4)) { const hold = CLASSES[h.cls].skills[i].hold; I.queue.push({ type: hold ? 'down' : 'skill', slot: i, aim: null }); if (hold) G.after(1.4, () => I.queue.push({ type: 'up', slot: i })); break; }
}
let atkT = 0, atkN = 0, think = 0, vx = 0, vz = 0; const flow = { x: 0, z: 0 };
function bot(h, mode, dt, dps) {
  h.inv = Math.max(0, h.inv - dt); h.dodgeAge += dt; if (h.comboT > 0) h.comboT -= dt; if (h.buff.insight > 0) h.buff.insight -= dt; h.slowT = Math.max(0, h.slowT - dt); if (h.dodgeN < 2 && (h.dodgeCd -= dt) <= 0) { h.dodgeN++; h.dodgeCd = DODGE.recharge; } if (h.dead) return;
  let foe = null, bd = 99; for (const f of G.foes) if (!f.dead && !f.hidden && f.awake) { const d = Math.hypot(f.x - h.x, f.z - h.z) - f.r; if (d < bd) { bd = d; foe = f; } }
  const sp = h.stats.speed * (h.slowT > 0 ? .6 : 1);
  if (h.roll > 0) { h.roll -= dt; G.level.move(h, h.rx * h.dist / DODGE.dur * dt, h.rz * h.dist / DODGE.dur * dt, .4); return; }
  if (mode !== 'still') {
    if ((think -= dt) <= 0) { think = .05; let wx = 0, wz = 0; if (foe && bd > 1.5) { const d = bd + foe.r; wx = (foe.x - h.x) / d; wz = (foe.z - h.z) / d; } vx = wx * sp; vz = wz * sp;
      if (mode === 'dodge') { const T = 1.1, base = risk(h, vx, vz, T, h.react); if (base < 1) { let best = base, bx = vx, bz = vz; for (const [a, b] of [[0, 0], ...DIRS]) { const r = risk(h, a * sp, b * sp, T, h.react) + Math.random() * .02 + (a * vx + b * vz) * .002; if (r > best) { best = r; bx = a * sp; bz = b * sp; } } vx = bx; vz = bz; h.fear0 = base; h.fear1 = best; if (best < .2 && h.dodgeN > 0) { let rb = -1; for (const [a, b] of DIRS) { const r = risk(h, a * sp, b * sp, 1.1, h.react, true) + Math.random() * .02; if (r > rb) { rb = r; bx = a * sp; bz = b * sp; } } vx = bx; vz = bz; h.dodgeN--; if (h.dodgeCd <= 0) h.dodgeCd = DODGE.recharge; h.inv = DODGE.iframe; h.dodgeAge = 0; h.perfectUsed = false; h.roll = DODGE.dur; h.dist = DODGE.dist[h.cls]; const l = Math.hypot(vx, vz); if (l > .1) { h.rx = vx / l; h.rz = vz / l; } else { const a = Math.random() * 6.28; h.rx = Math.sin(a); h.rz = Math.cos(a); } h.dodged++; return; } } }
    }
    if (vx || vz) G.level.move(h, vx * dt, vz * dt, .4);
  }
  if (dps && foe && (atkT -= dt) <= 0) { const s = Math.hypot(vx, vz) > .5 && mode === 'dodge' && bd > 1.8; if (!s && bd < 2.4) { atkT = .46 / (h.fast || 1); atkN = (atkN + 1) % 3; h.yaw = Math.atan2(foe.x - h.x, foe.z - h.z); const big = atkN === 2; for (const f of foesInCone(h.x, h.z, h.yaw, big ? 3 : 2.7, 1.1)) { const d = Math.hypot(f.x - h.x, f.z - h.z) || 1; h.dealt += hurtFoe(f, { mul: (big ? 1.6 : 1) * dps, knock: big ? 7 : 2.5, stagger: big ? .35 : .15, dir: { x: (f.x - h.x) / d, z: (f.z - h.z) / d } }); } } }
}

// ── 한 판 ──
const DT = 1 / 60; let fails = 0; const fail = (...a) => { fails++; console.log('  실패:', ...a); }; const evs = []; G.on('bossPhase', f => evs.push(['phase', f.phase])); G.on('kill', f => evs.push(['kill', f.type]));
function sim(name, nav, spawn, { mode = 'still', sec = 60, lv = 1, cls = 'knight', dps = 0, god = true, react = .28, see = .93, each, until, at = [0, 4], real = false } = {}) {
  G.mode = 'play'; G.time += 100; start = at; setLevel(nav); evs.length = 0; const h = h0 = G.hero = (real ? realHero : hero)(cls, lv, at[0], at[1], god); h.react = react; h.see = see; atkT = 0; spawn(h); let flowT = 0, acts = new Map(), idle = new Map(), maxTok = [0, 0], t = 0;
  for (; t < sec; t += DT) {
    G.time += DT; if ((flowT -= DT) <= 0) { flowT = .22; G.level.updateFlow(h.x, h.z); } if (real) { drive(h, mode, DT); h.update(DT); } else bot(h, mode, DT, dps); updateFoes(DT); G.runTimers(DT); G.fx.update(DT); each?.(t, h);
    if (K.tok.melee.size > maxTok[0]) maxTok[0] = K.tok.melee.size; if (K.tok.ranged.size > maxTok[1]) maxTok[1] = K.tok.ranged.size;
    for (const f of G.foes) {
      if (![f.x, f.z, f.yaw, f.hp, f.mvx, f.vx, f.y].every(Number.isFinite)) { fail(name, f.type, 'NaN', f.x, f.z, f.yaw, f.hp, f.mvx, f.vx); return null; }
      if (!f.dead && nav.gap(f.x, f.z) < f.r * .7 - .06) { fail(name, f.type, '벽 속', f.x.toFixed(2), f.z.toFixed(2), 'gap', nav.gap(f.x, f.z).toFixed(2), f.rig.clip); return null; }
      const a = f.act; if (a && a === acts.get(f)?.a) { if (G.time - acts.get(f).t > 16) { fail(name, f.type, '대본이 16초 넘게 멈춤', f.rig.clip); return null; } } else acts.set(f, { a, t: G.time });
    }
    for (const s of [K.tok.melee, K.tok.ranged]) for (const f of s) if (f.dead || !f.act) { fail(name, '공격권 누수', f.type); return null; }
    if (until?.(h)) break;
  }
  const r = { t, h, dpm: h.dmg / t * 60, pct: h.dmg / t * 60 / h.stats.maxHp * 100, tok: maxTok, evs: [...evs] };
  if (real) h.dispose(); G.clearTimers(); clearFoes(); if (G.foes.length || debug.corpses.length || K.haz.length || K.teles.length || live.prop.size || rigs.size) fail(name, '정리 누수', G.foes.length, debug.corpses.length, K.haz.length, K.teles.length, live.prop.size, rigs.size); for (const d of live.decal) if (/warn/.test(d.type)) { fail(name, '예고 장판 누수'); break; } live.decal.clear();
  return r;
}
const line = (n, ...v) => console.log(n.padEnd(26), ...v); const avg = a => a.reduce((s, v) => s + v, 0) / a.length; const f1 = v => v.toFixed(0).padStart(5);

const ok = (n, c, x = '') => { line(n, c ? '통과' : '실패', x); if (!c) fails++; }, { run } = debug, { BOSS } = await import('../js/foes-boss.js'), BIG = () => map(13, 13, () => true, [[-7, -6, .5], [7, 6, .5]]);
const KINDS = ['prior', 'embalm'].filter(k => !only || only === k), LVB = { prior: 5, embalm: 8 };
/** 기술 하나만 되풀이해 쓰게 한다 */
const force = (f, m) => { f.script.length = 0; f.poise = 0; if (!f.act && !f.dead && !f.unstop && f.los && G.time > (f.rest || 0)) { f.rest = 0; f.count = (f.count || 0) + 1; f.last = m; run(f, BOSS[f.type].moves[m].go(f)); } f.cd = 9; };
// 1. 기술마다: 가만히 서 있으면 맞고, 다 보고 피하면 (거의) 안 맞는다
for (const type of KINDS) {
  console.log(`\n[${FOES[type].name}: 기술별] 가만히 / 피하기만, 기술 한 번당 맞은 수`);
  for (const m of Object.keys(BOSS[type].moves)) for (const ph of [1, 2]) {
    if ((BOSS[type].moves[m].phase || 1) > ph) continue; const R = ['still', 'dodge'].map(mode => { let uses = 0, hits = 0, sec = FAST ? 40 : 90; const r = sim(type + ' ' + m + ph + mode, BIG(), () => { const f = spawnFoe(type, 0, 0, { level: LVB[type], pack: 1 }); f.invuln = false; f.awake = true; f.phase = ph; f.rigged = true; }, { mode, dps: 0, lv: LVB[type], at: [0, 4.5], sec, see: 1, react: .15, each: (t, h) => { const f = G.foes.find(f => f.boss); if (!f) return; f.hp = f.maxHp; for (const o of G.foes) if (!o.boss && t % 6 < DT) o.kill({}, false); if (m === 'thread' || m === 'boil') { if (!f.act && poolsOf(f).length < 3) { force(f, 'jars'); return; } } force(f, m); if (f.count !== f._c) { f._c = f.count; if (f.last === m) uses++; } } }); if (!r) return null; hits = r.h.hits; return { per: hits / Math.max(1, uses), uses, hits }; });
    if (R.every(Boolean)) { line(`${m} ${ph}단계`, `${R[0].per.toFixed(2)} (${R[0].uses}번) / ${R[1].per.toFixed(2)} (${R[1].uses}번)`); if (m !== 'jars' && m !== 'flock' && R[0].per < .5) fail(m, '가만히 있어도 안 맞음'); if (m !== 'flock' && R[1].per > .45) fail(m, '피해도 맞음', R[1].per.toFixed(2)); }
  }
}
// 2. 푸는 재미: 규칙대로 하면 넘어지고, 안 하면 안 넘어진다
const trick = (type, move, act, want, N = FAST ? 4 : 12) => { let win = 0, hits = 0; for (let i = 0; i < N; i++) { let done = false; for (const k in words) delete words[k]; const r = sim(type + '꾀', BIG(), () => { const f = spawnFoe(type, 0, 0, { level: LVB[type], pack: 1 }); f.invuln = false; f.awake = true; }, { mode: 'still', lv: LVB[type], at: [0, 4], sec: 26, each: (t, h) => { const f = G.foes[0]; f.hp = f.maxHp; if (move === 'thread' && !f.act && !poolsOf(f).length) { const a = Math.atan2(h.x - f.x, h.z - f.z); force(f, 'jars'); return; } force(f, move); act(f, h); if (words[want]) done = true; }, until: () => done }); if (done) win++; hits += r?.h.hits || 0; } return [win, N, hits / N]; };
const go = (h, x, z, sp = h.stats.speed) => { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d > .05) G.level.move(h, dx / d * Math.min(d, sp * DT), dz / d * Math.min(d, sp * DT), .4); };
if (KINDS.includes('prior')) { const circle = (f, h) => { const t = K.haz.find(q => q.type === 'tether' && !q.dead); if (!t) { if (f.d < 3.4) go(h, h.x * 1.2, h.z * 1.2); return; } const a = Math.atan2(h.x - f.x, h.z - f.z) + .55, R = 2.3; go(h, f.x + Math.sin(a) * R, f.z + Math.cos(a) * R); }; const A = trick('prior', 'bind', circle, '제 사슬에 걸렸다'), B = trick('prior', 'bind', () => {}, '제 사슬에 걸렸다', 3); ok('베른: 둘레를 돌면 감긴다', A[0] >= A[1] * .8, `${A[0]}/${A[1]}, 그동안 맞은 수 ${A[2].toFixed(1)}`); ok('베른: 안 돌면 안 감긴다', B[0] === 0, `${B[0]}/${B[1]}`); }
if (KINDS.includes('embalm')) { const bait = (f, h) => { const p = poolsOf(f)[0]; if (!p || f.rope) return; const a = Math.atan2(p.x - f.x, p.z - f.z), d = Math.hypot(p.x - f.x, p.z - f.z) + 3; const t = K.teles.find(q => q.kind === 'line' && !q.dead); if (t && t.t < .3) return; go(h, f.x + Math.sin(a) * d, f.z + Math.cos(a) * d); }; const A = trick('embalm', 'thread', bait, '미끄러졌다'); ok('오스카: 웅덩이를 끼면 미끄러진다', A[0] >= A[1] * .7, `${A[0]}/${A[1]}, 그동안 맞은 수 ${A[2].toFixed(1)}`); }
// 3. 진짜 영웅과 한 판: 시간과 피해
console.log('\n[진짜 player.js 영웅, 물약 4개]');
for (const type of KINDS) for (const cls of ['knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer']) { const o = []; for (const mode of ['melee', 'dodge']) { const N = FAST ? 2 : 5, D = []; for (let i = 0; i < N; i++) { const r = sim(type + cls + mode, BIG(), () => { spawnFoe(type, 0, 0, { level: LVB[type], pack: 1 }).wake(); }, { mode, real: true, cls, lv: LVB[type], at: [0, 7], sec: 300, god: false, see: .92, react: .3, until: h => h.dead || !G.foes.some(f => f.boss) }); if (r) D.push(r); } const w = D.filter(r => !r.h.dead && r.t < 299); o.push(`${mode} 승리 ${w.length}/${D.length} ${w.length ? avg(w.map(r => r.t)).toFixed(0) + '초' : '(이긴 판 없음)'} 받은 피해 ${avg(D.map(r => r.h.dmg / r.h.stats.maxHp * 100)).toFixed(0)}%`); if (w.some(r => r.evs.filter(e => e[0] === 'phase').length !== 1)) fail(type, '단계 전환 횟수'); } line(`${FOES[type].name} ${cls}`, o.join(' | ')); }
// 4. 마구 흔들기: 상태 이상, 큰 피해, 은신, 순간이동, 중간 정리, 좁은 방과 벽가
{ const { addStatus } = await import('../js/combat.js'); let n = 0; for (let i = 0; i < (FAST ? 8 : 40); i++) { const type = KINDS[i % KINDS.length], nav = [ROOM, BIG, HALL][i % 3](), r = sim('흔들기' + i, nav, () => { const p = i % 3 === 2 ? { x: 16, z: 0 } : { x: rand(-7, 7), z: rand(-7, 7) }; spawnFoe(type, p.x, p.z, { level: 6, pack: 1 }).wake(); }, { mode: ['still', 'melee', 'dodge'][i % 3], dps: rand(0, 1), lv: 8, sec: 45, at: i % 3 === 2 ? [10, -1] : [0, 4], each: (t, h) => { n++; if (Math.random() < .01) h.stealth = rand(0, 2.5); h.stealth = Math.max(0, h.stealth - DT); if (Math.random() < .005) { const p = G.level.near(h.x, h.z, 1, 12); h.x = p.x; h.z = p.z; } for (const f of [...G.foes]) { if (Math.random() < .008) addStatus(f, ['freeze', 'stun', 'chill', 'burn', 'poison'][Math.floor(rand(5))], rand(.2, 2), { dps: rand(1, 30) }); if (Math.random() < .01 && !f.dead) hurtFoe(f, { mul: rand(.1, 9), knock: rand(0, 14), stagger: rand(0, .8), dir: { x: Math.sin(t), z: Math.cos(t) } }); } if (Math.random() < .0004) clearFoes(); } }); if (!r) break; } line('\n마구 흔들기', `${n} 프레임`); }
if (fxErr || S.bad()) fail('NaN', fxErr, S.bad()); console.log(`\n바닥 표시 최대 ${maxDecal}, 소품 최대 ${maxProp}`); console.log(fails ? `실패 ${fails}` : '전부 통과'); process.exit(fails ? 1 : 0);
