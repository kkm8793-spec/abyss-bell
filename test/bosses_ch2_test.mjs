// 2장 중간 보스 논리 시험(node test/bosses_ch2_test.mjs [fast] [only=boss|fair|rules|real|fuzz]). foes_test.mjs의 틀을 그대로 쓴다.
// model/fx/audio는 기록만 하는 가짜, 이동·길찾기는 진짜 level-nav.js
import { registerHooks } from 'node:module';
const STUB = 'data:text/javascript,' + encodeURIComponent(`export const rigs=new Set();let bad=0;export const S={bad:()=>bad};
const num=v=>{if(!Number.isFinite(v))bad++;};
export function createRig(kind,o={}){const r={kind,object:{visible:true,parent:null,remove(){}},height:0,plays:0,dead:false,gone:false,clip:null,frozen:false,al:1,
update(dt,p){if(r.gone)throw new Error('update after dispose '+kind);num(p.x);num(p.z);num(p.y);num(p.yaw);num(p.vx);num(p.vz);r.y=p.y;},play(c,q={}){if(r.gone)throw new Error('play after dispose');num(q.dur??1);r.clip=c;r.plays++;},stop(){r.clip=null;},flash(){},tint(){if(r.gone)throw new Error('tint after dispose')},freeze(b){r.frozen=b;},dissolve(k){num(k);},glow(){},aura(){},alpha(a){r.al=a;},die(x,z,f){num(x);num(z);num(f);r.dead=true;},tip(o){o.x=o.y=o.z=0;return o},base(o){o.x=o.y=o.z=0;return o},tip2(o){return r.tip(o)},base2(o){return r.tip(o)},hand(o){return r.tip(o)},head(o){return r.tip(o)},afterimage(){},deadT:0,dispose(){if(r.gone)throw new Error('double dispose');r.gone=true;rigs.delete(r);}};rigs.add(r);return r;}`);
registerHooks({ resolve(s, c, n) { return s === './model.js' ? { url: STUB, shortCircuit: true } : n(s, c); } });
const { G, rand, wrap } = await import('../js/core.js'), { calcStats, makeItem } = await import('../js/items.js'), { DODGE, FOES, AFFIXES } = await import('../js/data.js'), { hurtFoe, foesInCone } = await import('../js/combat.js');
const { createHero } = await import('../js/player.js'), { talentOffer } = await import('../js/items.js'), { CLASSES } = await import('../js/data.js');
const { Nav } = await import('../js/level-nav.js'), { spawnFoe, updateFoes, clearFoes, debug } = await import('../js/foes.js'), { inside, K } = await import('../js/foes-kit.js'), { rigs, S } = await import(STUB);
const FAST = process.argv.includes('fast'), only = process.argv.find(a => a.startsWith('only='))?.slice(5);

// ── 가짜 화면·소리 ──
const live = { decal: new Set(), prop: new Set() }; let maxDecal = 0, maxProp = 0, fxErr = 0; const kinds = {}; const chk = (...a) => { for (const v of a) if (v !== undefined && !Number.isFinite(v)) { fxErr++; if (fxErr < 4) console.log('NaN fx', new Error().stack.split('\n').slice(2, 5).join('|')); } };
const DEC = new Set('warn warnCone warnLine warnRing ring rune scorch blood crack frost fire smoke aimCircle aimLine aimCone range shadow target aura web'.split(' ')), PROP = {}, BUR = new Set('hit blood bone dust spark explosion fireImpact iceBurst iceShatter lightHit shadowPuff smokeCloud slam shield perfect levelup heal pickup portal embers souls boneRise supernova arcane swordHit coin urn web holy'.split(' ')), SPR = new Set('glow flame smoke streak flare shard ring drop feather rune'.split(' ')), PK = new Set('orb firebolt icebolt knife arrow meteor sword skull icespike blackhole bell bomb wave gravehand chain'.split(' ')), SND = new Set('swing swing2 heavy hit hit2 hitHeavy hitBone crit slam dash whirl leap sword boltFire boltIce boltLight fire meteorFall boom zap thunder nova shatter freeze blackhole supernova knife shadow stab smoke dodge blink perfect hurt lowhp die foeDie foeDie2 growl howl skelRise bow arrowHit castDark orbHit bloat burst wail bruteRoar chain clang heart bossRoar bossDie dig urn chest coin item legend equip potion levelup click open close portal gate seal shrine step questDone hammer'.split(' '));
const need = (set, k, w) => { if (!set.has(k)) throw new Error(`없는 ${w}: ${k}`); };
G.fx = {
  t: 0, decal(type, x, z, o = {}) { need(DEC, type, '바닥'); chk(x, z, o.size, o.w, o.h, o.yaw, o.arc, o.life); const d = { type, left: (o.life ?? 1e9) + (o.delay || 0), set(q) { chk(q.x, q.z, q.yaw, q.size, q.h); }, kill() { live.decal.delete(d); } }; if (/warn/.test(type) && !o.life && o.progress === undefined) throw new Error('예고에 life 없음'); live.decal.add(d); return d; },
  prop(k) { need(PK, k, '소품'); const p = { k, set(...a) { chk(...a); }, scale() {}, alpha() {}, kill() { live.prop.delete(p); } }; live.prop.add(p); const n = [...live.prop].filter(q => q.k === k).length; PROP[k] = Math.max(PROP[k] || 0, n); return p; },
  burst(k, x, y, z, o = {}) { need(BUR, k, '폭발'); chk(x, y, z, o.scale, o.dirX, o.dirZ); }, spawn(o) { need(SPR, o.sprite, '입자'); chk(o.x, o.y, o.z); }, slash(o) { chk(o.x, o.z, o.yaw, o.radius); }, lightning(a, b) { chk(a.x, b.x); }, beam() { return { kill() {} }; }, shock() {}, light() { return { set() {}, kill() {} }; }, trail() { return { stop() {} }; }, clear() {},
  update(dt) { for (const d of live.decal) if ((d.left -= dt) <= 0) live.decal.delete(d); maxDecal = Math.max(maxDecal, live.decal.size); maxProp = Math.max(maxProp, live.prop.size); },
};
G.audio = { play(n) { need(SND, n, '소리'); kinds[n] = (kinds[n] || 0) + 1; }, loop: () => ({ vol() {}, stop() {} }) }; const words = {}; G.ui = { number(x, y, z, t, k) { if (k === 'info') words[t] = (words[t] || 0) + 1; }, toast(t) { words[t] = (words[t] || 0) + 1; } }; G.input = { move: { x: 0, z: 0 }, attack: false, attackAim: null, queue: [], aiming: null, enabled: true, vibrate() {} }; G.scene = { add(o) { if (o && 'parent' in o) o.parent = G.scene; }, remove() {} };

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
    if (q.type === 'fire' && q.hot) for (let t = 0; t < .5; t += .1) { const [x, z] = pos(t); if (Math.hypot(x - q.x, z - q.z) < (q.r || 1) + .1) { first = Math.min(first, t + .3); break; } } }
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


const { addStatus } = await import('../js/combat.js'), ok = (n, c, x = '') => { line(n, c ? '통과' : '실패', x); if (!c) fails++; };
const LVL = { lamp: 13, bather: 15 }, ROOMS = { 원형: [ARENA, [0, 7]], 방: [ROOM, [0, 6]] }, boss = () => G.foes.find(f => f.boss);
const put = (type, lv = LVL[type]) => { const f = spawnFoe(type, 0, 0, { level: lv, pack: 1 }); f.wake(); return f; };
if (!only || only === 'boss') {
  console.log('\n[보스] 가만히 / 붙어서 공격만 / 피하며 공격. 방 두 가지');
  for (const type of ['lamp', 'bather']) for (const rn in ROOMS) for (const [mode, dps] of [['still', 0], ['melee', 1.05], ['dodge', 1.05]]) {
    const N = FAST ? 1 : mode === 'still' ? 2 : 5, D = [], use = {}; for (const k in words) delete words[k]; for (let i = 0; i < N; i++) { const r = sim(type + rn + mode, ROOMS[rn][0](), () => put(type), { mode, dps, lv: LVL[type], at: ROOMS[rn][1], sec: mode === 'still' ? 120 : 300, see: .96, react: .25, until: () => !boss() && !debug.corpses.some(f => f.boss), each: () => { const f = boss(); if (f && f.count !== f._c) { f._c = f.count; use[f.last] = (use[f.last] || 0) + 1; } } }); if (r) D.push(r); }
    if (!D.length) continue; const killed = D.filter(r => r.evs.some(e => e[1] === type)).length; if (dps && (killed < D.length || D.some(r => r.evs.filter(e => e[0] === 'phase').length !== 1))) fail(type, mode, '처치/단계 이상', killed); if (!dps && D.some(r => r.h.hits < 10)) fail(type, '가만히 있는데 안 맞음');
    line(`${FOES[type].name} ${rn} ${mode}`, `처치 ${killed}/${D.length} ${avg(D.map(r => r.t)).toFixed(0)}초 분당 피해 ${avg(D.map(r => r.pct)).toFixed(0)}% 맞은 수 ${avg(D.map(r => r.h.hits)).toFixed(0)} 구르기 ${avg(D.map(r => r.h.dodged)).toFixed(0)}`, JSON.stringify(use), JSON.stringify(words));
  }
}
if (!only || only === 'fair') {
  console.log('\n[공정성] 다 보고 피하는 봇이 분당 몇 번 맞나, 어떤 기술에');
  for (const type of ['lamp', 'bather']) for (const ph of [1, 2]) { const why = {}; let hits = 0, time = 0, none = 0, rolls = 0; for (let i = 0; i < (FAST ? 2 : 6); i++) { let last = ''; const r = sim(type + '공정', ARENA(), h => { put(type); const o = h.onHurt; h.onHurt = (n, q) => { const st = new Error().stack, k = /contact/.test(st) ? '돌진' : /strike/.test(st) ? (/lob/.exec(st)?.[0] || '') + '예고' : /Object\.update/.test(st) && /bosses-ch2/.test(st) ? '끓는물' : '고리'; const key = `${last}/${q.name.slice(-3)}:${k}`; why[key] = (why[key] || 0) + 1; if (h.dodgeN <= 0) none++; o(n, q); }; }, { mode: 'dodge', dps: 0, lv: LVL[type], at: [0, 7], sec: 100, see: 1, react: .15, each: () => { const f = boss(); last = f.last; if (f.phase < ph && !f.invuln) { f.hp = 1; f.force = true; } } }); if (r) { hits += r.h.hits; time += r.t; rolls += r.h.dodged; } } line(`${FOES[type].name} ${ph}단계`, `분당 ${(hits / time * 60).toFixed(2)}회(구르기 바닥 ${none}) 구르기 ${(rolls / time * 60).toFixed(0)}`, JSON.stringify(why)); }
}
if (!only || only === 'rules') {
  console.log('\n[푸는 재미]'); const { inside: In } = await import('../js/foes-kit.js'); void In; void addStatus; const B = (await import('../js/foes-boss.js')).BOSS;
  const force = (f, m) => { f.script = [m]; f.cd = 0; f.last = ''; }, vul = () => { const f = boss(); return f && f.vuln > 1; };
  // 등 끄기: 때리면 지킨다 / 두면 꺼진다
  let seen, off; for (const guard of [false, true]) { seen = off = false; sim('snuff', ARENA(), () => put('lamp'), { sec: 9, at: [0, 7], lv: 13, each: () => { const f = boss(); f.cds.sweep = 1e9; if (guard && f.rig.clip === 'snuff' && !vul()) hurtFoe(f, { flat: f.maxHp * .012, noProc: true }); if (vul()) seen = true; if (f.lamps.some(l => !l.lit)) off = true; } }); ok(guard ? '때리면 등을 지키고 빈틈' : '두면 등이 꺼진다', guard ? seen && !off : off, `빈틈 ${seen} 꺼짐 ${off}`); }
  // 어둠 습격: 등 곁이면 눈이 먼다 / 아니면 맞는다
  for (const run of [true, false]) { let st = 0, bl = false, was = 0; const r = sim('step', ARENA(), h => { const f = put('lamp'); f.lamps[0].off(); f.lamps[0].offAt = 1e9; h.x = f.lamps[0].x; h.z = f.lamps[0].z; }, { sec: 7, at: [0, 5], lv: 13, each: (t, h) => { const f = boss(); if (!f.invuln && !st) { st = 1; f.cd = 0; f.script = ['step']; f.act?.return?.(); f.act = null; was = h.hits; } if (st) { f.cds.x = 0; if (f.hidden && run) { const l = f.lamps.find(l => l.lit); h.x = l.x + 1; h.z = l.z; } if (vul()) bl = true; if (st === 1 && f.last !== 'step' && f.act && !f.hidden) st = 1; } } }); ok(run ? '등 곁으로 가면 눈이 멂' : '어둠에 있으면 맞는다', run ? bl : !bl && r.h.hits > was, `빈틈 ${bl} 맞은 수 ${r.h.hits}`); }
  // 다시 켜기
  let on = false; sim('relight', ARENA(), h => { const f = put('lamp'); f.lamps[0].off(); h.x = f.lamps[0].x + .6; h.z = f.lamps[0].z; }, { sec: 3.2, lv: 13, each: () => { if (boss().lamps[0].lit) on = true; } }); ok('꺼진 등 곁에 서면 켜진다', on);
  // 소등 고리: 등 곁이면 안 맞고 대신 등이 꺼진다
  for (const safe of [true, false]) { let st = 0, h0n = 0, n = 0; const r = sim('night', ARENA(), h => put('lamp'), { sec: 7.5, at: [0, 7], lv: 13, each: (t, h) => { const f = boss(); if (st < 2) { const l = f.lamps[0]; if (safe) { h.x = l.x * 1.2; h.z = l.z * 1.2; } else { f.lamps.slice(0).forEach((q, i) => { if (i) return; }); const a = Math.atan2(l.x, l.z) + Math.PI / f.lamps.length; h.x = Math.sin(a) * 9; h.z = Math.cos(a) * 9; } } if (!f.invuln && !st) { st = 1; f.act?.return?.(); f.act = null; f.script = ['night']; f.cd = 0; h0n = h.hits; } if (st && f.last === 'night') { n = h.hits - h0n; off = f.lamps.filter(l => !l.lit).length; } else if (st && n >= 0 && f.last !== 'night' && f.count > 1) st = 2; } }); void r; ok(safe ? '등 곁은 고리를 막는다' : '맨바닥은 고리에 맞는다', safe ? n === 0 && off > 0 : n > 0, `맞은 수 ${n} 꺼진 등 ${off}`); }
  // 미끄럼: 젖은 바닥이면 벽까지 가서 큰 빈틈, 마르면 중간에 선다
  for (const wet of [true, false]) { let st = 0, x0 = 0, far = 0, big = 0; sim('slide', ARENA(), h => put('bather'), { sec: 9, at: [0, 5], lv: 15, each: (t, h) => { const f = boss(); h.x = 0; if (st < 2) h.z = 5; if (!f.invuln && !st) { st = 1; f.act?.return?.(); f.act = null; f.x = 0; f.z = 0; f.yaw = 0; if (wet) { const w = f.wets; w.length = 0; B.bather.moves.pour; f.script = ['pour']; f.cd = 0; } else { f.script = ['slide']; f.cd = 0; } } if (wet && st === 1 && f.last === 'pour' && f.wets.length > 2 && !f.act) { f.script = ['slide']; f.cd = 0; } if (f.last === 'slide') { if (!x0) x0 = 1, st = 2, f._z = [f.x, f.z]; far = Math.max(far, Math.hypot(f.x - f._z[0], f.z - f._z[1])); if (f.vuln > 1) big = Math.max(big, 1); } } }); ok(wet ? '젖은 바닥: 벽까지, 빈틈' : '마른 바닥: 중간에 선다', wet ? big && far > 8 : far > 5 && far < 8.2, `거리 ${far.toFixed(1)} 빈틈 ${big}`); }
}
if (!only || only === 'fuzz') {
  console.log('\n[마구 흔들기]'); let n = 0; const pk = a => a[Math.floor(Math.random() * a.length)];
  for (let i = 0; i < (FAST ? 6 : 24); i++) { const type = i % 2 ? 'lamp' : 'bather', rm = [ROOM, ARENA, () => map(9, 8, () => true)][i % 3]; const r = sim('fuzz' + i, rm(), () => { const f = spawnFoe(type, 0, 0, { level: 12, pack: 1 }); if (i % 4) f.wake(); }, { mode: pk(['still', 'melee', 'dodge']), dps: rand(0, 2), lv: 12, sec: 50, at: [0, 4], each: (t, h) => { n++; const f = boss(); if (Math.random() < .01) h.stealth = rand(0, 2); if (Math.random() < .004) { const p = G.level.near(h.x, h.z, 1, 9); h.x = p.x; h.z = p.z; } if (f && !f.dead) { if (Math.random() < .02) addStatus(f, pk(['freeze', 'stun', 'chill', 'burn', 'poison']), rand(.2, 2), { dps: rand(1, 30) }); if (Math.random() < .01) hurtFoe(f, { flat: f.maxHp * rand(.01, .2), knock: rand(0, 14), dir: { x: Math.sin(t), z: Math.cos(t) } }); } if (Math.random() < .0004) clearFoes(); } }); if (!r) break; } line('무작위', `${n} 프레임, 실패 ${fails}`);
}
if (!only || only === 'real') {
  console.log('\n[진짜 player.js 영웅, 물약 4개, 죽을 수 있음]'); const CL = process.argv.find(a => a.startsWith('cls='))?.slice(4).split(',') || (FAST ? ['knight', 'mage'] : ['knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer']);
  for (const type of ['lamp', 'bather']) for (const cls of CL) for (const mode of ['melee', 'dodge']) { const N = FAST ? 2 : 4, D = []; for (let i = 0; i < N; i++) { const r = sim(type + cls + mode, ARENA(), () => put(type), { mode, real: true, cls, lv: LVL[type], at: [0, 8], sec: 300, god: false, see: .92, react: .3, until: h => h.dead || !boss() }); if (r) D.push(r); } const w = D.filter(r => !r.h.dead); line(`${FOES[type].name} ${cls} ${mode}`, `승리 ${w.length}/${D.length}${w.length ? ` ${avg(w.map(r => r.t)).toFixed(0)}초 남은체력 ${avg(w.map(r => r.h.hp / r.h.stats.maxHp * 100)).toFixed(0)}% 물약 ${avg(w.map(r => r.h.drank)).toFixed(1)}` : ''}${w.length < D.length ? ` 죽은 시각 ${D.filter(r => r.h.dead).map(r => r.t.toFixed(0))}` : ''}`); }
}
if (fxErr || S.bad()) fail('NaN', fxErr, S.bad()); console.log(`\n바닥 표시 최대 ${maxDecal}, 소품 최대 ${maxProp} ${JSON.stringify(PROP)}`); console.log(fails ? `실패 ${fails}` : '전부 통과'); process.exit(fails ? 1 : 0);
