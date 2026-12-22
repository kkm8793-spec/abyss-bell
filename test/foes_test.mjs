// 적 논리 시험(node test/foes_test.mjs [빠르게=fast]). model/fx/audio는 기록만 하는 가짜, 이동·길찾기는 진짜 level-nav.js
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
const DEC = new Set('warn warnCone warnLine warnRing ring rune scorch blood crack frost fire smoke aimCircle aimLine aimCone range shadow target'.split(' ')), PROP = {}, BUR = new Set('hit blood bone dust spark explosion fireImpact iceBurst iceShatter lightHit shadowPuff smokeCloud slam shield perfect levelup heal pickup portal embers souls boneRise supernova arcane swordHit coin urn web holy'.split(' ')), SPR = new Set('glow flame smoke streak flare shard ring drop feather rune'.split(' ')), PK = new Set('orb firebolt icebolt knife arrow meteor sword skull icespike blackhole bell bomb wave gravehand chain'.split(' ')), SND = new Set('swing swing2 heavy hit hit2 hitHeavy hitBone crit slam dash whirl leap sword boltFire boltIce boltLight fire meteorFall boom zap thunder nova shatter freeze blackhole supernova knife shadow stab smoke dodge blink perfect hurt lowhp die foeDie foeDie2 growl howl skelRise bow arrowHit castDark orbHit bloat burst wail bruteRoar chain bell bellBig bossRoar bossDie dig urn chest coin item legend equip potion levelup click open close portal gate seal shrine step questDone hammer'.split(' '));
const need = (set, k, w) => { if (!set.has(k)) throw new Error(`없는 ${w}: ${k}`); };
G.fx = {
  t: 0, decal(type, x, z, o = {}) { need(DEC, type, '바닥'); chk(x, z, o.size, o.w, o.h, o.yaw, o.arc, o.life); const d = { type, left: (o.life ?? 1e9) + (o.delay || 0), set(q) { chk(q.x, q.z, q.yaw, q.size, q.h); }, kill() { live.decal.delete(d); } }; if (/warn/.test(type) && !o.life) throw new Error('예고에 life 없음'); live.decal.add(d); return d; },
  prop(k) { need(PK, k, '소품'); const p = { k, set(...a) { chk(...a); }, scale() {}, alpha() {}, kill() { live.prop.delete(p); } }; live.prop.add(p); const n = [...live.prop].filter(q => q.k === k).length; PROP[k] = Math.max(PROP[k] || 0, n); return p; },
  burst(k, x, y, z, o = {}) { need(BUR, k, '폭발'); chk(x, y, z, o.scale, o.dirX, o.dirZ); }, spawn(o) { need(SPR, o.sprite, '입자'); chk(o.x, o.y, o.z); }, slash(o) { chk(o.x, o.z, o.yaw, o.radius); }, lightning(a, b) { chk(a.x, b.x); }, beam() { return { kill() {} }; }, shock() {}, light() { return { set() {}, kill() {} }; }, trail() { return { stop() {} }; }, clear() {},
  update(dt) { for (const d of live.decal) if ((d.left -= dt) <= 0) live.decal.delete(d); maxDecal = Math.max(maxDecal, live.decal.size); maxProp = Math.max(maxProp, live.prop.size); },
};
G.audio = { play(n) { need(SND, n, '소리'); kinds[n] = (kinds[n] || 0) + 1; }, loop: () => ({ vol() {}, stop() {} }) }; G.ui = { number() {}, toast() {} }; G.input = { move: { x: 0, z: 0 }, attack: false, attackAim: null, queue: [], aiming: null, enabled: true, vibrate() {} }; G.scene = { add(o) { if (o && 'parent' in o) o.parent = G.scene; }, remove() {} };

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

export { sim, ROOM, ARENA, HALL, hero, G, spawnFoe, FOES, AFFIXES, line, K, kinds, debug, live };
// ══ 1. 종류별: 가만히 / 때리기만 / 피하며 때리기 ══
const SEC = FAST ? 40 : 90, LV = { zombie: 1, skel: 2, hound: 2, archer: 5, cultist: 5, bloater: 7, wraith: 7, brute: 7 }, PACK = { brute: 1 };
if (!only || only === 'foes') {
  console.log(`\n[무리 1종씩, 같은 레벨, 분당 최대체력 대비 피해 %] 가만히 서 있기 / 붙어서 공격만 / 피하며 공격 (${SEC}초, 죽으면 새로 채움)`);
  for (const type of Object.keys(LV)) {
    const lv = LV[type], n = PACK[type] || 4, fill = () => { while (G.foes.filter(f => !f.dead).length < n) { const h = G.hero, p = G.level.near(h.x, h.z, 6, 9); spawnFoe(type, p.x, p.z, { level: lv, pack: 1, asleep: false }); } };
    const R = [['still', 0], ['melee', 1], ['dodge', 1]].map(([mode, dps]) => sim(type + ' ' + mode, ROOM(), fill, { mode, dps, lv, sec: SEC, each: t => { if (Math.floor(t / 4) !== Math.floor((t - DT) / 4)) fill(); } }));
    if (R.every(Boolean)) line(`${FOES[type].name}x${n} Lv${lv}`, R.map(r => f1(r.pct) + '%').join(' '), `  맞은 수 ${R.map(r => r.h.hits).join('/')}  구르기 ${R[2].h.dodged}  공격권 최대 ${R[0].tok.join(',')}  처치 ${R[2].h.kills || 0}`);
  }
}
// ══ 2. 실제 구성 무리: 몇 초 만에 죽나 ══
if (!only || only === 'packs') {
  console.log('\n[실제 무리 4~5마리: 죽기까지 시간 / 생존율] 체력 회복 없음, 60초 제한');
  const sets = { '묘지 Lv1': [1, ['zombie', 'zombie', 'skel', 'hound']], '묘지 Lv3': [3, ['skel', 'skel', 'hound', 'hound', 'zombie']], '수도원 Lv5': [5, ['skel', 'skel', 'archer', 'cultist', 'zombie']], '납골당 Lv8': [8, ['wraith', 'bloater', 'skel', 'cultist', 'hound']], '납골당 도살꾼 Lv8': [8, ['brute', 'skel', 'wraith']] };
  for (const [n, [lv, L]] of Object.entries(sets)) {
    const out = []; for (const [mode, dps] of [['still', 0], ['still', 1], ['melee', 1], ['dodge', 1]]) { const N = FAST ? 3 : 10, D = []; for (let i = 0; i < N; i++) { const r = sim(n + mode, ROOM(), h => { L.forEach((t, k) => { const p = G.level.near(0, -5, 0, 3); spawnFoe(t, p.x, p.z, { level: lv, pack: 1 }); }); }, { mode, dps, lv, sec: 60, god: false, until: h => h.dead || !G.foes.some(f => !f.dead) }); if (r) D.push(r); } const dead = D.filter(r => r.h.dead); out.push(`${mode}${dps ? '+공격' : ''} 죽음 ${dead.length}/${D.length}${dead.length ? ` 평균 ${avg(dead.map(r => r.t)).toFixed(0)}초` : ''}${D.length > dead.length ? ` 승리 ${avg(D.filter(r => !r.h.dead).map(r => r.t)).toFixed(0)}초 체력 ${avg(D.filter(r => !r.h.dead).map(r => r.h.hp / r.h.stats.maxHp * 100)).toFixed(0)}%` : ''}`); }
    line(n, out.join(' | '));
  }
}
// ══ 3. 정예 ══
if (!only || only === 'elite') {
  console.log('\n[정예 속성] 60초, 분당 피해 % (공격만/피하며)');
  for (const a of Object.keys(AFFIXES)) for (const type of ['skel', 'archer']) { const go = mode => sim('elite ' + a, ROOM(), () => { spawnFoe(type, 0, -4, { level: 4, elite: [a], pack: 1, asleep: false }); }, { mode, dps: .25, lv: 4, sec: FAST ? 30 : 60 }); const R = [go('melee'), go('dodge')]; if (R.every(Boolean)) line(`${AFFIXES[a].name} ${FOES[type].name}`, R.map(r => f1(r.pct) + '%').join(' ')); }
  const { eliteName } = await import('../js/foes.js'); line('이름 예', eliteName('skel', ['fire']), '/', eliteName('zombie', ['frost', 'swift']), '/', eliteName('wraith', ['fire', 'storm', 'vamp']));
}
// ══ 4. 상태·규칙 ══
if (!only || only === 'rules') {
  console.log('\n[규칙]'); const ok = (n, c, x = '') => { line(n, c ? '통과' : '실패', x); if (!c) fails++; };
  const { addStatus } = await import('../js/combat.js');
  let r = sim('hall', HALL(), () => { for (let i = 0; i < 5; i++) spawnFoe('skel', 16 + i, 3 - i, { level: 1, pack: 1, asleep: false }); }, { sec: 40, at: [-18, -6] }); ok('방 건너 길찾기(40m)', r && r.h.hits > 0, `맞은 수 ${r?.h.hits}`);
  const once = {}; let asleep; r = sim('sleep', HALL(), () => { for (let i = 0; i < 4; i++) spawnFoe('zombie', 16 + i, 5, { pack: 7 }); }, { sec: 5, at: [-18, -6], each: () => { asleep = G.foes.every(f => !f.awake); } }); ok('멀면 잠든 채', asleep);
  let woke = 0; r = sim('wake', ROOM(), () => { for (let i = 0; i < 4; i++) spawnFoe('zombie', -8 + i * 1.5, -8, { pack: 7 }); }, { sec: 2, at: [8, 8], each: (t, h) => { if (t > .3 && !once.w) { once.w = 1; hurtFoe(G.foes[0], { mul: .1 }); } woke = G.foes.filter(f => f.awake).length; } }); ok('한 마리 맞으면 무리가 깸', woke === 4, woke);
  let lost = 0, hit0; r = sim('stealth', ROOM(), () => { for (let i = 0; i < 4; i++) spawnFoe('skel', i, -4, { pack: 7, asleep: false }); }, { sec: 8, each: (t, h) => { h.stealth = 5; if (t > 3 && !hit0) { h.x = 8; h.z = 8; hit0 = h.hits; } lost = G.foes.filter(f => f.lost).length; } }); ok('은신하면 놓침', lost === 4 && r.h.hits <= 2, `맞은 수 ${r.h.hits}`);
  let act = 0; r = sim('freeze', ROOM(), () => { for (let i = 0; i < 4; i++) spawnFoe('skel', i, 2, { pack: 7, asleep: false }); }, { sec: 6, each: () => { for (const f of G.foes) { addStatus(f, 'freeze', 1); } if (G.foes.some(f => f.act)) act++; } }); ok('얼면 못 움직임', act <= 1 && r.h.hits === 0, `행동 프레임 ${act}`);
  let flin = 0, tot = 0; r = sim('juggle', ROOM(), () => { const f = spawnFoe('skel', 0, 3.5, { level: 30, pack: 7, asleep: false }); f.r0 = 1; }, { sec: 30, each: t => { const f = G.foes[0]; if (!f) return; f.guardCd = 1e9; tot++; if (f.flinch > 0) flin++; if (Math.floor(t / .3) !== Math.floor((t - DT) / .3)) { f.hp = f.maxHp; hurtFoe(f, { mul: .01, stagger: .2, knock: 0 }); } } }); ok('연타해도 반격은 온다', r.h.hits > 2 && flin / tot < .8, `경직 ${(flin / tot * 100).toFixed(0)}% 맞은 수 ${r.h.hits}`);
  let hurtN = 0; const r0 = []; r = sim('bloat', ROOM(), () => { spawnFoe('bloater', 0, -6, { level: 7, asleep: false }); for (let i = 0; i < 4; i++) spawnFoe('zombie', Math.sin(i * 1.57) * 1.6, -6 + Math.cos(i * 1.57) * 1.6, { level: 7, asleep: true }); }, { sec: 3, at: [8, 8], each: t => { if (t > .2 && !once.b) { once.b = 1; hurtFoe(G.foes[0], { flat: 1e5 }); }   if (t > 1.5) hurtN = G.foes.filter(f => f.dead || f.hp < f.maxHp * .55).length + r0.length; } , lv: 7 }); ok('부푼 시체 폭발이 다른 적도 절반 깎음', hurtN >= 3, hurtN);
  let fr = 0; r = sim('front', ROOM(), () => { const f = spawnFoe('skel', 0, 2.5, { asleep: false }); }, { sec: .1, each: () => { const f = G.foes[0]; if (fr) return; f.hp = f.maxHp = 1000; G.hero.stats.crit = 0; f.guardT = 1; f.yaw = 0; const a = hurtFoe(f, { flat: 100, dir: { x: 0, z: -1 } }); f.guardT = 1; const b = hurtFoe(f, { flat: 20, dir: { x: 0, z: 1 } }); fr = [a, b]; } }); ok('방패: 정면만 막음', fr[0] < 30 && fr[1] >= 18, fr.join(' vs '));
  G.lure = null; r = sim('lure', ROOM(), () => { for (let i = 0; i < 3; i++) spawnFoe('zombie', i - 8, -8, { asleep: false }); }, { sec: 6, at: [8, 8], each: t => { if (t < DT) G.lure = { x: -8, z: 0, until: G.time + 6 }; } }); ok('유인물 G.lure', r.h.hits === 0);
}
// ══ 4b. 마구 흔들기 ══ 상태이상·큰 피해·은신·유인·순간이동·중간 정리를 무작위로 섞는다
if (!only || only === 'fuzz') {
  console.log('\n[마구 흔들기]'); const { addStatus } = await import('../js/combat.js'), types = Object.keys(LV), affs = Object.keys(AFFIXES), pick = a => a[Math.floor(Math.random() * a.length)]; let frames = 0, spawned = 0, clears = 0;
  for (let i = 0; i < (FAST ? 6 : 30); i++) {
    const nav = [ROOM, ARENA, HALL][i % 3](), boss = i % 5 === 4 ? pick(['digger', 'ringer']) : null, put = () => { const h = G.hero, p = G.level.near(h.x, h.z, 2, 9); spawned++; return spawnFoe(pick(types), p.x, p.z, { level: 1 + Math.floor(rand(12)), pack: pick([null, 1, 2]), asleep: Math.random() < .3, rise: Math.random() < .3, elite: Math.random() < .2 ? [...affs].sort(() => Math.random() - .5).slice(0, 1 + Math.floor(rand(3))) : [] }); };
    const r = sim('fuzz' + i, nav, () => { if (boss && i % 3) spawnFoe(boss, 0, 0, { level: 5, pack: 1 }).wake(); for (let k = 0; k < 6; k++) put(); }, { mode: pick(['still', 'melee', 'dodge']), dps: rand(0, 1.5), lv: 8, sec: 60, at: i % 3 === 2 ? [-18, -6] : [0, 4], real: i % 2 === 0, cls: pick(['knight', 'mage', 'rogue']), each: (t, h) => {
      frames++; if (G.foes.length < 14 && Math.random() < .02) put(); if (Math.random() < .01) h.stealth = rand(0, 2.5); if (Math.random() < .004) G.lure = { x: h.x + rand(-4, 4), z: h.z + rand(-4, 4), until: G.time + 2 }; if (Math.random() < .004) { const p = G.level.near(h.x, h.z, 1, 12); h.x = p.x; h.z = p.z; }
      for (const f of [...G.foes]) { if (Math.random() < .006) addStatus(f, pick(['freeze', 'stun', 'chill', 'burn', 'poison', 'bleed', 'blind', 'mark']), rand(.2, 2), { dps: rand(1, 30) }); if (Math.random() < .006 && !f.dead) hurtFoe(f, { mul: rand(.1, 4), knock: rand(0, 14), stagger: rand(0, .8), dir: Math.random() < .8 ? { x: Math.sin(t), z: Math.cos(t) } : undefined, crit: Math.random() < .2, element: pick(['fire', 'ice', 'light', 'shadow', 'phys']), dot: Math.random() < .1 }); if (Math.random() < .0004 && !f.dead) hurtFoe(f, { flat: 1e6, noProc: true }); }
      if (Math.random() < .0005) { clears++; clearFoes(); } } }); if (!r) break;
  }
  line('무작위', `${frames} 프레임, 생성 ${spawned}, 중간 정리 ${clears}, 실패 ${fails}`);
}
if (!only || only === 'perf') { let ms = 0, n = 0, worst = 0; const nav = HALL(); sim('perf', nav, () => { for (let i = 0; i < 24; i++) { const p = G.level.near(0, 0, 1, 14); spawnFoe(Object.keys(LV)[i % 8], p.x, p.z, { level: 5, asleep: false, elite: i % 6 === 0 ? ['fire', 'storm'] : [] }); } const u = updateFoes; }, { sec: 20, at: [-12, 0], each: () => { const a = performance.now(); updateFoes(1e-4); const d = performance.now() - a; ms += d; n++; worst = Math.max(worst, d); } }); line('\n[속도] 깨어 있는 적 약 24마리', `갱신 1회 평균 ${(ms / n).toFixed(3)}ms (rig 제외, 이 컴퓨터 기준)`); }
// ══ 5b. 진짜 영웅으로 보스 ══
if (!only || only === 'real') {
  console.log('\n[진짜 player.js 영웅, 물약 4개, 죽을 수 있음] 보스 / 무리');
  for (const [type, lv] of [['digger', 3], ['ringer', 10]]) for (const cls of ['knight', 'mage', 'rogue']) for (const mode of ['melee', 'dodge']) {
    const N = FAST ? 2 : 6, D = [], ks = []; for (let i = 0; i < N; i++) { const r = sim(type + cls + mode, ARENA(), () => { spawnFoe(type, 0, 0, { level: lv, pack: 1 }).wake(); }, { mode, real: true, cls, lv, at: [0, 8], sec: 420, god: false, see: .92, react: .3, until: h => h.dead || !G.foes.some(f => f.boss) }); if (r) D.push(r); }
    const w = D.filter(r => !r.h.dead); line(`${FOES[type].name} ${cls} ${mode}`, `승리 ${w.length}/${D.length}${w.length ? ` ${avg(w.map(r => r.t)).toFixed(0)}초 남은체력 ${avg(w.map(r => r.h.hp / r.h.stats.maxHp * 100)).toFixed(0)}% 물약 ${avg(w.map(r => r.h.drank)).toFixed(1)}` : ''}  받은 피해 ${avg(D.map(r => r.h.dmg / r.h.stats.maxHp * 100)).toFixed(0)}% 구르기 ${avg(D.map(r => r.h.dodged)).toFixed(0)}${w.length < D.length ? ` 죽은 시각 ${D.filter(r => r.h.dead).map(r => r.t.toFixed(0))}` : ''}`);
  }
  for (const [n, lv, L] of [['묘지 Lv1', 1, ['zombie', 'zombie', 'skel', 'hound']], ['수도원 Lv5', 5, ['skel', 'skel', 'archer', 'cultist', 'zombie']], ['납골당 Lv8', 8, ['wraith', 'bloater', 'skel', 'cultist', 'hound']]]) for (const cls of ['knight', 'mage', 'rogue']) { const o = []; for (const mode of ['still', 'melee', 'dodge']) { const D = []; for (let i = 0; i < (FAST ? 3 : 10); i++) { const r = sim(n + cls + mode, ROOM(), () => { L.forEach(t => { const p = G.level.near(0, -5, 0, 3); spawnFoe(t, p.x, p.z, { level: lv, pack: 1, asleep: false }); }); }, { mode, real: true, cls, lv, sec: 60, god: false, until: h => h.dead || !G.foes.some(f => !f.dead) }); if (r) D.push(r); } o.push(`${mode} ${D.filter(r => r.h.dead).length ? `죽음 ${D.filter(r => r.h.dead).length}/${D.length} ` : ''}${avg(D.map(r => r.t)).toFixed(0)}초 피해 ${avg(D.map(r => r.h.dmg / r.h.stats.maxHp * 100)).toFixed(0)}%`); } line(n + ' ' + cls, o.join(' | ')); }
}
// ══ 5c. 이어지는 사냥: 무리를 잡으면 3초 뒤 다음 무리 ══
if (!only || only === 'hunt') {
  console.log('\n[이어지는 사냥 90초, 진짜 영웅] 무리당 처치 시간 / 무리당 받은 피해(최대체력 %) / 무리당 맞은 수');
  for (const [n, lv, L] of [['묘지 Lv1', 1, ['zombie', 'zombie', 'skel', 'hound']], ['묘지 Lv3', 3, ['skel', 'skel', 'hound', 'zombie', 'zombie']], ['수도원 Lv5', 5, ['skel', 'skel', 'archer', 'cultist', 'zombie']], ['납골당 Lv8', 8, ['wraith', 'bloater', 'skel', 'cultist', 'hound']], ['도살꾼 Lv8', 8, ['brute', 'skel', 'wraith']]]) for (const cls of ['knight', 'mage', 'rogue']) {
    const o = []; for (const mode of ['still', 'melee', 'dodge']) { let packs = 0, fight = 0, gap = 0; const put = () => { packs++; const h = G.hero, c = G.level.near(h.x, h.z, 7, 9); L.forEach((t, k) => { const p = G.level.near(c.x, c.z, 0, 2.5); spawnFoe(t, p.x, p.z, { level: lv, pack: packs, asleep: false }); }); };
      const r = sim(n + cls + mode, ROOM(), put, { mode, real: true, cls, lv, sec: FAST ? 45 : 90, god: true, react: .3, each: () => { if (G.foes.some(f => !f.dead)) { fight += DT; gap = 0; } else if ((gap += DT) > 3) put(); } }); if (r) o.push(`${mode} ${(fight / packs).toFixed(1)}초 ${(r.h.dmg / r.h.stats.maxHp * 100 / packs).toFixed(0)}% ${(r.h.hits / packs).toFixed(1)}`); } line(n + ' ' + cls, o.join(' | ')); }
}
// ══ 5d. 공정성 ══ 예고를 모두 보고 0.15초에 반응하는 봇이 (거의) 안 맞아야 한다. 맞은 원인도 센다
if (!only || only === 'fair') {
  console.log('\n[공정성] 모두 보고 피하는 봇, 구르기 2회 규칙 그대로. 분당 맞은 수와 원인');
  for (const [type, lv] of [['digger', 3], ['ringer', 10]]) for (let ph = 1; ph <= (type === 'digger' ? 2 : 3); ph++) {
    const why = {}, TR = process.argv.includes('trace'); let hits = 0, time = 0, rolls = 0, none = 0; for (let i = 0; i < (FAST ? 2 : 8); i++) { let last = ''; const r = sim(type + '공정', ARENA(), h => { const f = spawnFoe(type, 0, 0, { level: lv, pack: 1 }); f.wake(); const o = h.onHurt; h.onHurt = (n, q) => { const st = new Error().stack, k = /spokes/.test(st) ? '사슬' : /contact/.test(st) ? '돌진' : /shoot/.test(st) ? '투사체' : /strike/.test(st) ? (/blast|lob|dropBell/.exec(st)?.[0] || '') + '예고' : '고리'; why[last + '/' + q.name.slice(-3) + ':' + k] = (why[last + '/' + q.name.slice(-3) + ':' + k] || 0) + 1; o(n, q); if (h.dodgeN <= 0) none++; if (TR && nTr++ < 14) console.log(last, '거리', Math.hypot(f.x - h.x, f.z - h.z).toFixed(1), '구르기 남음', h.dodgeN, 'inv', h.inv.toFixed(2), 'dodgeAge', h.dodgeAge.toFixed(2), 'actT', f.actT.toFixed(2), '위치', h.x.toFixed(1), h.z.toFixed(1), '최근', hist.slice(-9).join(' ')); }; f.lockPh = ph; }, { mode: 'dodge', dps: 0, lv, at: [0, 7], sec: 120, see: 1, react: .15, each: () => { const f = G.foes.find(f => f.boss); last = f.last; if (TR) { hist.push(`${(G.hero.fear0 ?? 9).toFixed(2)}>${(G.hero.fear1 ?? 9).toFixed(2)}`); if (hist.length > 60) hist.shift(); } if (f.phase < ph && !f.invuln) f.hp = 1, f.force = true; } }); if (r) { hits += r.h.hits; time += r.t; rolls += r.h.dodged; } }
    line(`${FOES[type].name} ${ph}단계`, `분당 ${(hits / time * 60).toFixed(2)}회 맞음(그중 구르기가 바닥난 때 ${none}회), 구르기 ${(rolls / time * 60).toFixed(0)}회`, JSON.stringify(why));
  }
}
// ══ 5. 보스 ══
if (!only || only === 'boss') {
  console.log('\n[보스]');
  for (const [type, lv, need] of [['digger', 3, 1], ['ringer', 10, 2]]) for (const [mode, dps, label] of [['still', 0, '가만히'], ['melee', 1.05, '공격만'], ['dodge', 1.05, '피하며']]) {
    const N = FAST ? 1 : mode === 'still' ? 2 : 5, D = [], use = {}; for (let i = 0; i < N; i++) { const r = sim(type + mode, ARENA(), () => { const f = spawnFoe(type, 0, 0, { level: lv, pack: 1 }); f.wake(); }, { mode, dps, lv, at: [0, 8], sec: mode === 'still' ? 120 : 420, see: .96, react: .25, until: () => !G.foes.some(f => f.boss) && !debug.corpses.some(f => f.boss), each: () => { const f = G.foes.find(f => f.boss); if (f && f.count !== f._c) { f._c = f.count; use[f.last] = (use[f.last] || 0) + 1; } } }); if (r) D.push(r); }
    if (!D.length) continue; const ph = D[0].evs.filter(e => e[0] === 'phase').map(e => e[1]), killed = D.filter(r => r.evs.some(e => e[1] === type)).length;
    if (dps && (killed < D.length || D.some(r => r.evs.filter(e => e[0] === 'phase').length !== need))) fail(type, mode, '처치/단계 이상', killed, JSON.stringify(ph));
    line(`${FOES[type].name} ${label}`, `처치 ${killed}/${D.length} 시간 ${avg(D.map(r => r.t)).toFixed(0)}초  분당 피해 ${avg(D.map(r => r.pct)).toFixed(0)}%  한 판 총 ${avg(D.map(r => r.h.dmg / r.h.stats.maxHp * 100)).toFixed(0)}%  맞은 수 ${avg(D.map(r => r.h.hits)).toFixed(0)} 구르기 ${avg(D.map(r => r.h.dodged)).toFixed(0)}  단계 ${ph}`); line('', JSON.stringify(use));
  }
}
if (fxErr || S.bad()) fail('NaN', fxErr, S.bad()); console.log(`\n바닥 표시 최대 ${maxDecal}, 소품 최대 ${maxProp} ${JSON.stringify(PROP)}, 소리 종류 ${Object.keys(kinds).length}`); console.log(fails ? `실패 ${fails}` : '전부 통과'); process.exit(fails ? 1 : 0);
