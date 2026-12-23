// 게임 흐름: 부팅, 지역 이동, 만남, 진행, 저장, 메인 루프
import * as T from 'three';
import { G, chance, clamp, dist, pick, rand } from './core.js';
import { AFFIX, AFFIXES, AREAS, CLASS_ORDER, CLASSES, DIFFS, FOES, MAX_LEVEL, ORDER, RARITY, SCALE, SLOTS, UPGRADE } from './data.js';
import { calcStats, hasLegend, makeItem, power, sellPrice, talentOffer } from './items.js';
import { createUI } from './ui.js';
import { corpses } from './combat.js';
import { DEMONS, ENDING, PACTS, lines } from './story.js';
import { mendPacts, pact } from './pact.js';
import { createDemon } from './demon.js';
import { createInput } from './input.js';
import { clearLoot, dropGold, dropItem, dropOrb, rollLoot, sweepLoot, updateLoot, weakSlot } from './loot.js';

const root = document.getElementById('ui'), canvas = document.getElementById('c'), TEST = new URLSearchParams(location.search).has('test');
const SAVE = 'abyss-bell-save'; let mods = {}, P = null, preview = null, booted = false;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } } };
/** P: 진행 상황. done[area], flags, diff, open: 최고 도달 지역 index */
const freshP = () => ({ v: 1, diff: 0, maxDiff: 0, done: {}, flags: {}, open: 1, time: 0, deaths: 0 });

// ── 저장 ──
function pack() { const h = G.hero; if (!h || !P) return null; const { cls, level, xp, gold, gear, bag, talents, potions, kills, pacts } = h; return { P, area: G.area, hero: { cls, level, xp, gold, gear, bag, talents, potions, kills, pacts, owed: h.owed || 0 }, at: Date.now() }; }
const save = () => { const s = pack(); if (s) store.set(SAVE, s); };
self.claude?.hot?.snapshot?.(() => pack() || {});
/** 오래됐거나 깨진 저장을 고쳐서 돌려준다. 쓸 수 없으면 null */
function mend(s) {
  const H = s?.hero; if (!H || !Object.hasOwn(CLASSES, H.cls)) return null; const num = (v, d, a = 0, b = 1e9) => Number.isFinite(v) ? clamp(v, a, b) : d, int = (...a) => Math.round(num(...a)), obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, p = obj(s.P);
  const item = i => i && Object.hasOwn(SLOTS, i.slot) && RARITY[i.rar] && Number.isFinite(i.ilvl) && Number.isFinite(i.main) ? { ...i, name: String(i.name || SLOTS[i.slot]), up: int(i.up, 0, 0, UPGRADE.max), aff: (Array.isArray(i.aff) ? i.aff : []).filter(a => Array.isArray(a) && Object.hasOwn(AFFIX, a[0]) && Number.isFinite(a[1])) } : null;
  const gear = {}, talents = {}, diff = int(p.diff, 0, 0, DIFFS.length - 1); for (const k in SLOTS) { const it = item(obj(H.gear)[k]); if (it?.slot === k) gear[k] = it; } for (const [k, v] of Object.entries(obj(H.talents))) if (v > 0) talents[k] = int(v, 1, 1, 9);
  return { ...s, area: Object.hasOwn(AREAS, s.area) ? s.area : 'camp', P: { ...freshP(), ...p, diff, maxDiff: int(p.maxDiff, diff, diff, DIFFS.length - 1), done: obj(p.done), flags: obj(p.flags), open: int(p.open, 1, 1, ORDER.length - 1), time: num(p.time, 0), deaths: int(p.deaths, 0) }, hero: { cls: H.cls, level: int(H.level, 1, 1, MAX_LEVEL + DIFFS[DIFFS.length - 1].lv), xp: int(H.xp, 0), gold: int(H.gold, 0), gear, bag: (Array.isArray(H.bag) ? H.bag : []).map(item).filter(Boolean), talents, potions: int(H.potions, 3, 0, 9), kills: int(H.kills, 0), pacts: mendPacts(H.pacts), owed: int(H.owed, 0, 0, 30) } };
}

// ── 부팅 ──
async function boot(hot) {
  G.ui = createUI(root); G.ui.loading(.05, '등불에 불을 붙이는 중');
  const [gfxM, fxM, model, level, player, foes, audioM] = await Promise.all(['gfx', 'fx', 'model', 'level', 'player', 'foes', 'audio'].map((n, i) => import(`./${n}.js`).then(m => { G.ui.loading(.1 + i * .03, '등불에 불을 붙이는 중'); return m; })));
  mods = { gfxM, fxM, model, level, player, foes };
  G.gfx = gfxM.createGfx(canvas); G.scene = G.gfx.scene; G.camera = G.gfx.camera; G.fx = fxM.createFx(G.gfx); G.demon = createDemon(); G.audio = audioM.createAudio(); G.input = createInput(canvas);
  G.ui.loading(.4, '망자들을 깨우는 중'); await nap(); const sv0 = hot?.hero ? hot : store.get(SAVE); heroJob = model.preload([CLASSES[sv0?.hero?.cls] ? sv0.hero.cls : CLASS_ORDER[0]]).catch(() => {});
  addEventListener('resize', () => G.gfx.resize()); G.gfx.resize(); wire();
  const unlock = () => { G.audio.unlock(); }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { capture: true });
  G.ui.loading(.6, '지옥문으로 내려가는 중'); const snd = G.audio.load(k => G.ui.loading(.6 + k * .4, '지옥문으로 내려가는 중')).catch(() => {}); await Promise.race([snd, nap(TEST ? 10 : 6000)]);
  booted = true; G.ui.loading(1, ''); requestAnimationFrame(loop);
  const sv = mend(hot?.hero ? hot : store.get(SAVE)); if (sv && hot?.hero && !TEST) { await resume(sv); return; }
  titleFlow(sv);
}
const nap = (ms = 0) => new Promise(r => setTimeout(r, ms));
async function titleFlow(sv) {
  G.mode = 'title'; G.ui.showHud(false); G.audio.music('title');
  const ok = sv?.hero && CLASSES[sv.hero.cls], go = await G.ui.title({ hasSave: !!ok, saveInfo: ok ? `${CLASSES[sv.hero.cls].name} · 레벨 ${sv.hero.level} · ${AREAS[sv.area]?.name || AREAS.camp.name}${sv.P.diff ? ' · ' + DIFFS[sv.P.diff].name : ''}` : '' });
  if (go === 'continue' && ok) return resume(sv);
  G.ui.loading(.7, '삼킨 자들을 부르는 중'); await Promise.race([mods.model.preload([CLASS_ORDER[0]]), nap(20000)]); G.ui.loading(1, '');
  G.mode = 'select'; G.gfx.setFloor(1.25); startPreview('knight'); const cls = await G.ui.classSelect(c => startPreview(c)); stopPreview(); await begin(cls);
}
let heroJob = null;
async function begin(cls) {
  await Promise.race([mods.model.preload([cls]), nap(20000)]); P = freshP(); makeHero(cls, { level: 1, xp: 0, gold: 30, gear: { weapon: makeItem(1, { slot: 'weapon', rar: 0, cls }), armor: makeItem(1, { slot: 'armor', rar: 0, cls }) }, bag: [], talents: {}, potions: 3, kills: 0 });
  await travel('camp'); G.ui.banner('제1장', '가라앉은 수도원'); await wait(1.6); await talk('intro'); P.flags.intro = true; objective(); save();
}
async function resume(sv) { P = { ...freshP(), ...sv.P }; if (P.done.grave && !P.flags.owe && !Object.values(sv.hero.pacts?.digger || {}).some(Boolean)) P.flags.owe = 'digger'; /* 이야기가 바뀌기 전의 저장 */ await Promise.race([mods.model.preload([sv.hero.cls]), nap(20000)]); makeHero(sv.hero.cls, sv.hero); if (P.done.belfry && deeper()) { await travel('camp'); deepToast(); } else await travel(sv.area); }
/** 다음 난이도로. 결말을 보다가 창을 닫아도 이어하기에서 넘어간다 */
function deeper() { if (P.maxDiff <= P.diff) return false; P.diff = P.maxDiff; P.done = {}; P.open = 1; P.flags.end = P.flags.fresh = true; P.flags.seen = {}; return true; }
const deepToast = () => G.ui.toast(P.diff ? `${DIFFS[P.diff].name} 난이도가 열렸어요. 적이 강해지고 전리품이 좋아져요` : '제1장을 마쳤어요', '#ffe08a');
function makeHero(cls, s) {
  G.hero?.dispose?.(); if (G.hero?.rig) G.scene.remove(G.hero.rig.object); const h = mods.player.createHero(cls, s); G.hero = h;
  Object.assign(h, { level: s.level, xp: s.xp, gold: s.gold, gear: s.gear || {}, bag: s.bag || [], talents: s.talents || {}, potions: s.potions ?? 3, potionMax: 4, kills: s.kills || 0, owed: s.owed || 0 }); h.xpNeed = SCALE.need(h.level); h.refresh?.(); if (!h.stats) calcStats(h); h.hp = h.stats.maxHp;
}
const wait = s => new Promise(r => G.after(s, r));

// ── 직업 선택 미리보기 ──
async function startPreview(cls) {
  if (!preview) {
    const { uber } = mods.gfxM, g = new T.Group(), stone = uber({ color: '#4a4d55', rough: .7 }), disc = new T.Mesh(new T.CylinderGeometry(1.7, 1.95, .3, 40), stone); disc.position.y = -.15; disc.receiveShadow = true;
    const floor = new T.Mesh(new T.CircleGeometry(16, 48).rotateX(-Math.PI / 2), uber({ color: '#24262c', rough: .5 })); floor.position.y = -.3; floor.receiveShadow = true; g.add(disc, floor); G.scene.add(g);
    preview = { g, rig: null, t: 0, cls: null }; G.gfx.setLightmap(null, 0, 0, 1, 1); G.gfx.hero(0, 0);
    G.gfx.setMood({ ambient: '#5b6c92', ambientI: .7, sun: '#ffe2bd', sunI: 2.6, fog: '#07080d', dark: [5, 15], lamp: '#ffb066', lampI: 9, bloom: .8, exposure: 1.15, tint: '#ffffff' }); G.fx.clear();
  }
  preview.want = cls; if (preview.cls === cls) return; const p = preview; G.demon.preload(cls)?.catch?.(() => {}); await Promise.race([mods.model.preload([cls]), nap(15000)]); if (preview !== p || p.want !== cls) return; // 불러오는 사이 다른 직업으로 넘어갔으면 그만
  if (preview.rig) { G.scene.remove(preview.rig.object); preview.rig.dispose(); } mods.model.evict?.([cls]);
  preview.cls = cls; preview.rig = mods.model.createRig(cls, {}); G.scene.add(preview.rig.object); preview.t = 0; preview.yaw = Math.PI / 4; preview.next = 1.1; const c = CLASSES[cls].color;
  preview.rune?.kill(); preview.rune = G.fx.decal('rune', 0, 0, { size: 1.6, color: c, intensity: 1.3 }); G.fx.burst({ rogue: 'shadowPuff', mage: 'arcane', witch: 'souls', lancer: 'arcane' }[cls] || 'embers', 0, .8, 0, { color: c }); G.audio.play({ knight: 'sword', mage: 'nova', rogue: 'shadow', gunner: 'bow', witch: 'wail', lancer: 'clang' }[cls] || 'click', { vol: .7 });
  G.demon.clear(); const host = preview.host = { cls, rig: preview.rig, x: 0, y: 0, z: 0, yaw: preview.yaw }; G.after(.45, () => { if (preview?.host === host) G.demon.rise('speak', { host }); });
}
const SHOW = { gunner: [['atk1', .42], ['atk2', .36], ['pierce', .8], ['blast', .7]], witch: [['atk1', .5], ['atk2', .5], ['raise', 1], ['spear', .7]], lancer: [['atk1', .45], ['atk2', .45], ['atk3', .45], ['atk4', .7], ['thrust3', .6]], knight: [['atk1', .5], ['atk2', .5], ['atk3', .75], ['ult', 1.1]], mage: [['atk1', .5], ['atk3', .6], ['castUp', .9], ['nova', .8]], rogue: [['atk1', .32], ['atk2', .32], ['atk3', .32], ['atk4', .5], ['throw', .5]] };
function drawPreview(dt) {
  if (!preview.rig) { const cam = G.camera; cam.position.set(6, 1.9, 6); cam.lookAt(0, .5, 0); return; }
  const p = preview, r = p.rig, c = CLASSES[p.cls].color; p.t += dt; p.next -= dt; const portrait = innerHeight > innerWidth;
  if (p.next < 0) { const list = SHOW[p.cls], [clip, dur] = list[p.i = ((p.i ?? -1) + 1) % list.length]; r.play(clip, { dur }); p.next = p.i === list.length - 1 ? 2.4 : dur * .92; if (/atk|thrust/.test(clip) && /knight|rogue|lancer/.test(p.cls)) { const tr = G.fx.trail(o => r.tip(o), o => r.base(o), { color: c, life: .2, intensity: 2 }); G.after(dur * .8, () => tr.stop()); G.audio.play('swing', { vol: .5 }); } else if (/atk|cast|pierce|spear|blast/.test(clip)) G.after(dur * (p.cls === 'gunner' ? clip === 'pierce' ? .45 : .3 : .38), () => { const o = clip === 'spear' ? r.hand(new T.Vector3(), 'L') : r.tip(new T.Vector3()); G.fx.burst('arcane', o.x, o.y, o.z, { color: c }); G.fx.light(o.x, o.y, o.z, { color: c, intensity: 20, dist: 6, life: .3 }); }); else if (clip === 'nova') G.after(dur * .4, () => { G.fx.decal('ring', 0, 0, { size: 3.5, color: '#8fdcff', life: .7 }); G.fx.burst('iceBurst', 0, .3, 0); }); else if (clip === 'ult') G.after(dur * .45, () => { G.fx.decal('ring', 0, 0, { size: 3.5, color: c, life: .8 }); G.fx.burst('embers', 0, .4, 0, { color: c }); }); }
  if (chance(dt * 14)) G.fx.spawn({ x: rand(-2.5, 2.5), y: rand(0, .4), z: rand(-2.5, 2.5), vx: rand(-.1, .1), vy: rand(.3, .9), vz: 0, life: rand(2, 4), size: rand(.03, .07), size1: 0, color: c, intensity: 3, sprite: 'glow', add: 1 });
  if (p.host) p.host.yaw = p.yaw + Math.sin(p.t * .35) * .5; r.update(dt, { x: 0, z: 0, yaw: p.yaw + Math.sin(p.t * .35) * .5 }); mods.model.updateGhosts(dt); const cam = G.camera, big = p.cls === 'witch' ? 1.2 : p.cls === 'lancer' ? 1.06 : 1, d = (portrait ? 9.2 : 7.4) * big, a = Math.PI / 4; cam.position.set(Math.sin(a) * d, portrait ? 1.9 : 2.1, Math.cos(a) * d); cam.lookAt(portrait ? 0 : .9, (portrait ? -.06 : .9) + (big - 1) * .5, portrait ? 0 : -.9);
}
function stopPreview() { G.gfx.setFloor(.6); G.demon.clear(); if (!preview) return; G.scene.remove(preview.g); if (preview.rig) { G.scene.remove(preview.rig.object); preview.rig.dispose(); } preview.rune?.kill(); preview = null; G.clearTimers(); G.fx.clear(); }

// ── 지역 이동 ──
let zone = null, moving = false;
const lvOf = id => Math.max(1, AREAS[id].lv + DIFFS[P.diff].lv);
async function travel(id, seed = (Math.random() * 1e9) | 0) {
  if (moving) return; moving = true; const prev = G.mode; G.mode = 'load'; G.input.enabled = false; if (prev !== 'boot') G.audio.play('portal', { vol: .6 });
  for (let i = 0; i <= 8; i++) { G.gfx.fade(i / 8); await frame(); }
  disposeNpcs(); G.ui.boss(null); G.ui.prompt(null); G.ui.loot([]); G.clearTimers(); clearLoot(); corpses.length = 0; mods.foes.clearFoes(); G.fx.clear(); G.demon.clear(); G.level?.dispose(); G.level = null; G.gfx.gray(0); G.slowT = G.stopT = 0;
  const lv = lvOf(id), A = AREAS[id]; G.area = id; G.diff = P.diff; promptT = null; if (G.input.queue) G.input.queue.length = 0;
  const need = [...new Set([G.hero.cls, ...(G.hero.cls === 'witch' ? ['skel', 'archer'] : []), ...(A.foes || []), ...(A.brutes ? ['brute'] : []), ...(A.boss ? [A.boss] : []), ...(id === 'camp' ? ['nun', 'smith', 'boy'] : [])])]; mods.model.evict?.(need); await Promise.all([mods.model.preload(need), Promise.race([G.demon.preload(G.hero.cls, { lord: A.boss === 'ringer' || P.flags.owe === 'ringer' }), nap(8000)])]).catch(e => console.warn(e));
  for (let n = 0; !G.level; n++) try { G.level = await mods.level.buildLevel(id, { seed: seed + n * 101, diff: P.diff }); } catch (e) { if (n > 3) throw e; } if (!G.level.group.parent) G.scene.add(G.level.group);
  zone = { id, lv, seen: new Set(), seals: 0, npcs: [], bossState: 0, foe: null, calm: 9, t: 0, exitOpen: false, kills: 0 };
  const h = G.hero, s = G.level.start; if (!h.rig.object.parent) G.scene.add(h.rig.object); h.revive(); h.place(s.x, s.z, s.yaw ?? 0); if (id === 'camp') h.potions = h.potionMax; h.potions = Math.max(h.potions, 2);
  for (const t of G.level.things) if (t.type === 'npc') { const r = mods.model.createRig(t.npc, {}); r.object.name = t.npc; G.scene.add(r.object); zone.npcs.push({ rig: r, t, yaw: t.yaw ?? Math.PI / 4 }); if (t.npc === 'smith') r.play('hammer', { dur: 1.3, loop: true }); }
  P.open = Math.max(P.open, ORDER.indexOf(id)); if (id === 'camp' || P.done[id]) unlockExit(true); objective(); G.gfx.hero(h.x, h.z); G.gfx.follow(h.x, h.z, .016, { snap: true }); G.gfx.warm?.(); G.level.updateFlow(h.x, h.z);
  G.audio.music(A.boss === 'ringer' ? 'dark' : A.music, 1.5); G.ui.showHud(true); G.ui.refresh(); G.mode = 'play'; G.input.enabled = true; save(); moving = false;
  for (let i = 8; i >= 0; i--) { G.gfx.fade(i / 8); await frame(); }
  if (id !== 'camp') G.ui.banner(A.name, P.diff ? DIFFS[P.diff].name : `${ORDER.indexOf(id)} / 4 구역`);
  G.demon.taint(h.taint); const D = DEMONS[h.cls], seen = P.flags.seen ||= {}; if (D.area[id] && !seen[id]) { seen[id] = true; const z = zone; G.after(3.2, () => { if (zone === z && G.mode === 'play') murmur(D.area[id]); }); }
  if (P.flags.owe) { const k = P.flags.owe; await nap(TEST ? 0 : 700); if (G.area === id && !moving) { const did = await choose(k, h.x + 1.6, h.z - 1.6); if (zone?.id === id && !P.flags.owe && !P.done[k === 'digger' ? 'grave' : 'belfry']) await settle(k, did); } }
}
/** 싸움을 멈추지 않는 악마의 속삭임 */
function murmur(t) { if (!t) return; G.ui.whisper?.(t); G.audio.play('whisper', { vol: .8 }); }
/** 쓰러뜨린 보스의 악마를 삼킬지 태울지 고른다. 고르기 전에 창을 닫아도 다음에 이어진다(P.flags.owe) */
async function choose(key, x, z) {
  const h = G.hero, D = DEMONS[h.cls], run = zone; G.mode = 'talk'; G.input.enabled = false; const k = await (G.ui.devour?.({ key, cls: h.cls }) ?? 'burn'); if (zone !== run || moving) return k;
  const q = h.pacts[key]; q[k] = Math.min(3, q[k] + 1); P.flags.owe = null; h.refresh(); save(); G.mode = 'cut'; h.inv = Math.max(h.inv, 5); await Promise.race([Promise.resolve(G.demon.swallow(x, z, k, { lord: key === 'ringer', color: key === 'ringer' ? '#ff5a2a' : '#c98a5a' })), real(5)]); if (zone !== run || moving) return k;
  G.demon.taint(h.taint); murmur(D[k]); const T = PACTS[key][k]; G.ui.banner(T.name, k === 'eat' ? '악마를 삼켰다' : '악마를 태웠다'); G.ui.refresh(); h.potions = Math.min(h.potionMax, h.potions + (k === 'burn' ? 1 : 0)); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; save(); return k;
}
const frame = () => TEST ? nap() : new Promise(r => { let ok = false; const f = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
function disposeNpcs() { zone?.npcs.forEach(n => { G.scene.remove(n.rig.object); n.rig.dispose(); }); if (zone) zone.npcs = []; }
function objective() {
  const id = zone.id, A = AREAS[id]; let s;
  if (id === 'camp') { const n = nextArea(); s = !P.flags.intro ? '엘리즈 수녀와 이야기하기' : P.done.belfry ? '더 깊은 악몽으로 떠나거나 쉬기' : n === 'grave' ? '북쪽 문으로 나가 안개 묘지로 가기' : `지도석으로 ${AREAS[n].name}에 가기`; }
  else if (P.done[id] || zone.exitOpen) s = id === 'belfry' ? '야영지로 돌아가기' : '아래로 내려가는 문으로 가기'; else s = A.seals ? `봉인의 촛대 부수기 ${zone.seals}/${A.seals}` : A.goal; G.ui.objective(s);
}
/** 보스와 싸우는 중이거나, 쓰러뜨린 뒤 마무리(열쇠·결말)를 기다리는 중 */
const bossBusy = () => zone.bossState > 0 && (zone.bossState < 3 || zone.id === 'belfry' || !P.done[zone.id]);
const nextArea = () => ORDER.slice(1).find(a => !P.done[a]) || 'grave';
function unlockExit(quiet) { if (!zone || zone.exitOpen) return; zone.exitOpen = true; const e = G.level.things.find(t => t.type === 'exit'); e?.unlock?.(); if (!quiet) { G.audio.play('gate'); G.ui.toast('문이 열렸어요', '#ffe08a'); } }
function finish(id) { P.done[id] = true; unlockExit(); objective(); G.audio.play('questDone'); save(); }

// ── 대화 ──
async function talk(key, before = 'play') { G.mode = 'talk'; G.input.enabled = false; const L = lines(key, G.hero.cls); if (L.some(l => l[0] === 'demon' || l[0] === 'lord')) G.demon.rise('speak'); await G.ui.dialog(L); if (moving) return; G.mode = before; G.input.enabled = before === 'play'; if (G.input.queue) G.input.queue.length = 0; }
async function npc(t) {
  const n = zone.npcs.find(q => q.t === t), h = G.hero; if (n) { n.yaw = Math.atan2(h.x - t.x, h.z - t.z); if (t.npc !== 'smith') n.rig.play('talk', { dur: 2, loop: true }); }
  if (t.npc === 'smith') { if (!P.flags.smith) { P.flags.smith = true; await talk('smith'); } G.ui.smith(); }
  else if (t.npc === 'boy') await talk(h.taint > 1 ? 'boyLord' : pact(h, 'digger', 'eat') ? 'boyEat' : pact(h, 'digger', 'burn') ? 'boyBurn' : 'boy');
  else await talk(P.done.belfry || P.flags.fresh ? pact(h, 'ringer', 'eat') ? 'nunEndEat' : 'nunEndBurn' : P.done.crypt ? 'nunBoss' : P.done.abbey ? 'nunCrypt' : P.done.grave ? 'nunAbbey' : P.flags.intro ? 'nunGrave' : 'intro'), P.flags.intro = true, P.flags.fresh = false;
  if (n && t.npc !== 'smith') n.rig.stop(); objective();
}

// ── 물체 ──
async function use(t) {
  const h = G.hero, lv = zone.lv;
  switch (t.type) {
    case 'npc': return npc(t);
    case 'anvil': return G.ui.smith();
    case 'waystone': { if (bossBusy()) { G.ui.toast('지금은 돌아갈 수 없어요', '#ff8a6a'); return; } const list = ORDER.filter((a, i) => i === 0 ? zone.id !== 'camp' : i <= P.open || P.done[ORDER[i - 1]]).map(a => a); G.audio.play('seal', { vol: .5 }); const to = await chooseTravel(list); if (to) travel(to); return; }
    case 'chest': case 'bigchest': { if (t.used) return; t.used = true; t.open?.(); G.audio.play('chest', t); G.after(.35, () => { const big = t.type === 'bigchest', q = { cls: h.cls, luck: DIFFS[P.diff].loot * (big ? 2.2 : 1.3) }; G.fx.burst('holy', t.x, .8, t.z, { color: '#ffd27a', scale: .7 }); for (let i = 0; i < (big ? 4 : 2); i++) dropItem(makeItem(lv + (big ? 1 : 0), { ...q, rar: big && i === 0 ? (chance(.3) ? 3 : 2) : undefined, slot: i === 0 ? weakSlot(.7) : undefined }), t.x, t.z); dropGold(Math.round(rand(20, 35) * (1 + lv * .4) * (big ? 2.5 : 1) * h.stats.gold), t.x, t.z); if (big) dropOrb(t.x, t.z); }); return; }
    case 'shrine': { if (t.used) return; t.used = true; t.open?.(); G.audio.play('shrine', t); const k = pick(['heal', 'fury', 'haste']); G.fx.burst('holy', h.x, 1, h.z); G.fx.decal('ring', t.x, t.z, { size: 5, color: '#ffe08a', life: 1 }); if (k === 'heal') { h.hp = h.stats.maxHp; h.potions = h.potionMax; G.ui.toast('제단의 축복: 체력과 물약이 가득 찼어요', '#ffe08a'); } else if (k === 'fury') { h.buff.insight = 25; G.ui.toast('제단의 축복: 25초 동안 피해 +50%', '#ff9a5a'); } else { h.cds = h.cds.map(() => 0); h.res = h.maxRes; h.shield = Math.max(h.shield || 0, h.stats.maxHp * .5); G.ui.toast('제단의 축복: 보호막과 모든 스킬 준비', '#8fdcff'); } return; }
    case 'exit': if (!zone.exitOpen) { G.ui.toast(AREAS[zone.id].seals ? '봉인이 문을 막고 있어요' : AREAS[zone.id].boss ? '열쇠가 필요해요' : '아직 잠겨 있어요', '#ff8a6a'); return; } return travel(zone.id === 'camp' ? (P.done.belfry ? 'grave' : nextArea()) : AREAS[zone.id].next);
  }
}
async function chooseTravel(list) { G.mode = 'talk'; G.input.enabled = false; const to = await G.ui.waystone(list); G.mode = 'play'; G.input.enabled = true; return to; }
G.smash = (x, z, r) => { if (!G.level || !zone) return; for (const t of G.level.things) { if (t.used || t.type !== 'urn' && t.type !== 'seal') continue; if (Math.hypot(t.x - x, t.z - z) > r + (t.r || .4)) continue; if (t.type === 'urn') breakUrn(t); else hitSeal(t); } };
function breakUrn(t) { t.used = true; t.break?.(); G.fx.burst('urn', t.x, .5, t.z); G.audio.play('urn', t); const h = G.hero; if (chance(.35)) dropGold(Math.round(rand(3, 8) * (1 + zone.lv * .3) * h.stats.gold), t.x, t.z); else if (chance(.1)) dropOrb(t.x, t.z); else if (chance(.035)) dropItem(makeItem(zone.lv, { cls: h.cls }), t.x, t.z); }
function hitSeal(t) {
  const guards = G.foes.some(f => !f.dead && f.pack === t.packId); if ((t.cd || 0) > G.time) return; t.cd = G.time + .35;
  if (guards) { G.ui.number(t.x, 2.6, t.z, '지키는 자가 남았다', 'info'); G.fx.burst('shield', t.x, 1.2, t.z, { color: '#7fd4ff' }); return; }
  t.hits = (t.hits || 0) + 1; G.shake(.2); G.audio.play('hitHeavy', t); G.fx.burst('iceShatter', t.x, 1.4, t.z, { scale: .6 }); if (t.hits < 3) return;
  t.used = true; t.break?.(); zone.seals++; G.audio.play('seal', t); G.audio.play('shatter', t); G.shake(.8); G.hitstop(.08); G.fx.burst('supernova', t.x, 1.4, t.z, { color: '#7fd4ff', scale: .45 }); G.fx.shock(t.x, 1.4, t.z, { radius: 6, strength: .8, life: .7 }); const n = AREAS[zone.id].seals; dropItem(makeItem(zone.lv + 1, { cls: G.hero.cls, rar: 2, slot: weakSlot(1) }), t.x, t.z); G.ui.banner('봉인이 깨졌다', `${zone.seals} / ${n}`); if (zone.seals >= n) finish(zone.id); else objective(); save();
}

// ── 적 배치 ──
function spawnPacks() {
  const h = G.hero, A = AREAS[zone.id];
  for (const p of G.level.packs) {
    if (zone.seen.has(p.id)) continue; const d = Math.hypot(p.x - h.x, p.z - h.z); if (d > (p.kind === 'ambush' ? 5.5 : 22)) continue; zone.seen.add(p.id);
    if (P.done[zone.id] && p.kind === 'boss' && zone.id !== 'belfry' && P.diff === 0 && false) continue;
    const lv = zone.lv + (P.done[zone.id] ? Math.min(2, Math.max(0, h.level - zone.lv - 2)) : Math.round(p.along ? p.along * 2 : 0)), at = r => G.level.near(p.x, p.z, 0, r) || p, put = (type, o = {}, r = Math.min(3.2, p.r || 3)) => { const q = at(r); return mods.foes.spawnFoe(type, q.x, q.z, { level: lv, pack: p.id, asleep: true, ...o }); };
    if (p.kind === 'boss') { zone.foe = mods.foes.spawnFoe(A.boss, p.x, p.z, { level: lv, pack: p.id, asleep: true }); zone.foe.arena = p; continue; }
    const affs = Object.keys(AFFIXES).sort(() => Math.random() - .5);
    if (p.kind === 'ambush') { const n = 4 + Math.floor(rand(3)); G.shake(.4); G.audio.play('skelRise', p); for (let i = 0; i < n; i++) G.after(i * .13, () => put(pick(['skel', 'zombie', 'skel']), { rise: true, asleep: false }, 5)); continue; }
    if (p.kind === 'seal') { const t = G.level.things.filter(t => t.type === 'seal').sort((a, b) => dist(a, p) - dist(b, p))[0]; if (t) t.packId = p.id; }
    if (p.kind === 'brute') { put('brute'); for (let i = 0; i < 2; i++) put(pick(A.foes)); continue; }
    if (p.kind === 'elite' || p.kind === 'seal') { const nAff = 1 + (P.diff > 0 || zone.lv > 6 ? 1 : 0) + (P.diff > 1 ? 1 : 0), pool = A.foes.filter(f => f !== 'bloater'); put(pick(pool), { elite: affs.slice(0, nAff) }); for (let i = 0; i < 3 + (P.diff ? 1 : 0); i++) put(pick(A.foes)); continue; }
    const n = clamp(3 + Math.floor(rand(3)) + (zone.lv > 3 ? 1 : 0) + P.diff, 3, 7), lead = pick(A.foes); for (let i = 0; i < n; i++) put(i < 2 ? lead : pick(A.foes));
  }
}
// ── 보스 ──
const gates = () => G.level.things.filter(t => t.type === 'gate');
/** 문을 완전히 지나 보스 방 안쪽에 들어왔을 때만 시작한다 */
function inArena(f, h) { const gs = gates(); if (gs.some(g => dist(g, h) < 2.6)) return false; if (zone.id === 'belfry') return Math.hypot(h.x, h.z) < 11; const d = dist(f, h); return d < 10.5 && G.level.los(h.x, h.z, f.x, f.z) && gs.every(g => d < dist(g, f) - 1); }
async function bossIntro(f) {
  gates().forEach(g => g.close?.());
  zone.bossState = 1; const key = f.type === 'digger' ? 'diggerIn' : 'ringerIn'; G.mode = 'cut'; G.input.enabled = false; G.hero.vx = G.hero.vz = 0; zone.cam = { x: f.x, z: f.z, k: 0 }; G.audio.music(null, 1);
  if (f.type === 'ringer') { zone.cam = { x: -5.5, z: -5.5, k: 0 }; await real(.9); for (let i = 0; i < 2; i++) { G.level.things.find(t => t.type === 'bell')?.ring?.(); G.audio.play('heart'); G.shake(.4); await real(1.15); } zone.cam = { x: f.x, z: f.z, k: 1 }; } // 매달린 심장을 먼저 비춘다
  await real(1); G.audio.play(f.type === 'ringer' ? 'heart' : 'growl'); await talk(key, 'cut'); f.wake(); G.audio.play('bossRoar'); G.shake(1); G.fx.shock(f.x, 2, f.z, { radius: 9, strength: 1, life: .8 }); G.ui.banner(f.name, f.title); G.audio.music('boss', .3); await real(1.4); zone.cam = null; G.ui.boss(f); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; zone.bossState = 2;
}
const real = s => new Promise(r => { const t = G.real + s, k = () => G.real >= t ? r() : setTimeout(k, 16); k(); });
async function bossDown(f) {
  gates().forEach(g => g.open?.());
  zone.bossState = 3; const run = zone; G.hero.inv = Math.max(G.hero.inv, 4); G.hitstop(.18); G.slowmo(.2, 1.6); G.shake(1.4); G.audio.music(null, 1); G.audio.play('bossDie'); for (const o of G.foes) if (!o.dead && o !== f) { o.hp = 0; o.dead = true; o.kill({ dir: { x: 0, z: 1 } }); }
  await real(f.type === 'ringer' ? 4.2 : 2.6); while (G.hero.dead && zone === run) await nap(50); if (zone !== run || moving) return; G.ui.boss(null); P.flags.owe = f.type; await talk(f.type === 'digger' ? 'diggerOut' : 'ringerOut'); const did = await choose(f.type, f.x, f.z); if (zone !== run || moving) return;
  await settle(f.type, did);
}
/** 고른 뒤의 마무리: 그롬은 열쇠, 모르반은 결말 */
async function settle(key, did) {
  const run = zone;
  if (key === 'digger') { await real(1.6); if (zone !== run || moving) return; G.ui.toast('수도원 열쇠를 얻었어요', '#ffe08a'); G.audio.play('legend'); G.audio.music('dark', 2); finish('grave'); return; }
  await real(1.6); G.audio.play('heart'); G.level.things.find(t => t.type === 'bell')?.ring?.(); await real(1.2); G.mode = 'talk'; G.input.enabled = false; P.done.belfry = true; sweepLoot(); if (P.diff === P.maxDiff && P.maxDiff < 2) P.maxDiff++; save();
  const h = G.hero, last = did === 'eat' ? [...(pact(h, 'digger', 'burn') && !pact(h, 'digger', 'eat') ? [ENDING.eatAfterBurn] : []), ...ENDING.eat] : [ENDING.burn[0], ...(pact(h, 'digger', 'eat') ? [ENDING.burnAfterEat] : []), ...ENDING.burn.slice(1)]; await G.ui.ending(last, { cls: CLASSES[h.cls].name, level: h.level, kills: h.kills, time: Math.round(P.time), deaths: P.deaths, diff: DIFFS[P.diff].name, nextDiff: P.maxDiff > P.diff ? DIFFS[P.maxDiff].name : null });
  deeper(); G.mode = 'play'; G.input.enabled = true; await travel('camp'); deepToast();
}

// ── 성장 ──
G.on('kill', f => {
  const h = G.hero; if (!zone || !h) return; zone.kills++; if (f.summoned) { if (chance(.12)) dropOrb(f.x, f.z); gainXp(f, .25); return; }
  gainXp(f, 1); rollLoot(f, f.level, DIFFS[P.diff].loot); if (f.boss) bossDown(f);
});
function gainXp(f, k) { const h = G.hero; if (h.level >= MAX_LEVEL + DIFFS[P.diff].lv) return; const gap = f.level - h.level, m = clamp(1 + gap * .12, .25, 1.4), x = (f.xpBase ?? xpOf(f)) * SCALE.xp(f.level) * (f.elite?.length ? 3.5 : 1) * m * k; h.xp += Math.round(x); while (h.xp >= h.xpNeed && h.level < MAX_LEVEL + DIFFS[P.diff].lv) { h.xp -= h.xpNeed; h.level++; h.xpNeed = SCALE.need(h.level); levelUp(); } }

/** 이/가 */ const iga = w => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');
const xpOf = f => FOES[f.type].xp;
function levelUp() { const h = G.hero; h.owed = (h.owed || 0) + 1; h.refresh(); if (!h.dead) h.hp = h.stats.maxHp; h.res = h.maxRes; G.audio.play('levelup'); G.fx.burst('levelup', h.x, .2, h.z); G.fx.decal('ring', h.x, h.z, { size: 5, color: '#ffe08a', life: 1 }); G.fx.light(h.x, 2, h.z, { color: '#ffdf8a', intensity: 40, dist: 10, life: .9 }); G.ui.banner(`레벨 ${h.level}`, `${iga(DEMONS[h.cls].name)} 거래를 청한다`); G.demon.rise('level'); save(); }
let picking = false;
async function talents() { const h = G.hero; if (picking || !h.owed) return; const offer = talentOffer(h); if (!offer.length) { h.owed = 0; return; } picking = true; G.mode = 'talk'; G.input.enabled = false; const t = await G.ui.talents(offer); h.owed--; if (t) { h.talents[t.id] = (h.talents[t.id] || 0) + 1; h.refresh(); G.ui.toast(`특성: ${t.name}`, CLASSES[h.cls].color); } G.audio.play('equip'); G.ui.refresh(); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; picking = false; save(); }
G.pickup = it => { const h = G.hero; if (h.bag.length >= 24) { if ((G.fullT || 0) < G.real) { G.fullT = G.real + 3; G.ui.toast('가방이 가득 찼어요', '#ff8a6a'); } return false; } h.bag.push(it); G.audio.play('item', { vol: .7 }); if (!h.gear[it.slot]) { equip(it); G.ui.toast(`${it.name} 착용`, '#c9f5b0'); } else if (power(it) > power(h.gear[it.slot]) * 1.05) G.ui.toast(`더 강한 장비: ${it.name}`, '#c9f5b0'); G.ui.refresh(); return true; };
function equip(it) { const h = G.hero, i = h.bag.indexOf(it); if (i < 0) return; const old = h.gear[it.slot]; h.gear[it.slot] = it; it.fresh = false; if (old) h.bag[i] = old; else h.bag.splice(i, 1); h.refresh(); G.audio.play('equip'); }
function sell(it) { const h = G.hero, i = h.bag.indexOf(it); if (i < 0) return 0; h.bag.splice(i, 1); const g = sellPrice(it); h.gold += g; return g; }
function wire() {
  G.on('equip', it => { equip(it); G.ui.refresh(); save(); });
  G.on('sell', it => { const g = sell(it); if (g) { G.audio.play('coin'); G.ui.refresh(); save(); } });
  G.on('sellAll', () => { let s = 0; for (const it of [...G.hero.bag]) if (it.rar < 2 && !(G.hero.gear[it.slot] && power(it) > power(G.hero.gear[it.slot]))) s += sell(it); if (s) { G.audio.play('coin'); G.ui.toast(`골드 +${s}`, '#ffd84a'); } G.ui.refresh(); save(); });
  G.on('upgrade', it => { const h = G.hero, c = UPGRADE.cost(it.ilvl, it.up); if (it.up >= UPGRADE.max || h.gold < c) { G.audio.play('close'); return; } h.gold -= c; it.up++; h.refresh(); G.audio.play('hammer'); G.ui.refresh(); save(); });
  G.on('setting', ({ key, value }) => { if (key === 'music' || key === 'sfx') G.audio.set({ [key]: value }); else if (key === 'quality') G.gfx.setQuality(value); else if (key === 'shake') G.noShake = !value; else if (key === 'reset') { store.del(SAVE); P = null; location.reload(); } else if (key === 'title') location.reload(); });
  G.on('travelCamp', () => { if (!zone || moving) return; if (bossBusy() || G.hero.dead) { G.ui.toast('지금은 돌아갈 수 없어요', '#ff8a6a'); return; } if (G.mode === 'play' && zone.id !== 'camp' && !G.ui.blocking) travel('camp'); });
  G.on('cast', i => { if (i === 4) G.demon.rise('ult'); });
  G.on('perfect', () => { G.input.vibrate?.(30); G.audio.muffle?.(true); clearTimeout(wire.m); wire.m = setTimeout(() => G.audio.muffle?.(false), 600); });
  G.on('heroHurt', k => { G.gfx.hurt(clamp(.35 + k * 2, 0, 1)); G.input.vibrate?.(k > .15 ? 60 : 25); });
  G.on('heroDead', async () => { const h = G.hero, run = zone; P.deaths++; G.slowmo(.25, 1.2); G.audio.music(null, .8); G.audio.play('die'); const lost = Math.floor(h.gold * .1); await real(2.2); if (zone !== run || moving) return; if (run.bossState === 3 && !P.done[run.id]) { h.revive(); return; } /* 보스와 함께 쓰러졌으면 이긴 것으로 친다 */ G.ui.closeAll(); G.mode = 'talk'; G.input.enabled = false; await G.ui.death({ by: h.hurtBy || '어둠', gold: lost }); h.gold -= lost; await travel(zone.id); });
  G.on('bossPhase', f => { G.ui.toast(f.type === 'ringer' ? ['', '', '심장이 든 쇠우리가 떨어진다', '바르낙이 모르반을 찢고 나오려 한다'][f.phase] || '' : '그롬의 뱃속에서 묻힌 자들이 기어 나온다', '#ff8a6a'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); last = 0; }); addEventListener('pagehide', save);
}

// ── 루프 ──
let last = 0, uiT = 0, flowT = 0, saveT = 0, gray = 0, hurtV = 0, promptT = null, zoom = 1, battle = false;
function loop(t) { if (!TEST || !G.halt) requestAnimationFrame(loop); const dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t; try { step(dt); } catch (e) { if (!loop.err) { loop.err = 1; console.error(e); } } }
function step(rdt, render = true) {
  G.real += rdt; let dt = rdt; if (G.stopT > 0) { G.stopT -= rdt; dt = rdt * .04; } else if (G.slowT > 0) { G.slowT -= rdt; dt = rdt * G.slowK; }
  if (G.noShake) G.shakeAmt = 0;
  if (G.mode === 'select' && preview) { G.time += dt; G.runTimers(dt); drawPreview(dt); G.fx.update(dt); G.demon.update(rdt); if (render) G.gfx.render(rdt); G.ui.update(rdt); return; }
  if (!G.level || !G.hero || G.mode === 'load') { if (booted && render && G.mode === 'load') G.gfx.render(rdt); G.ui.update(rdt); return; }
  const menu = G.ui.blocking, sim = (G.mode === 'play' || G.mode === 'cut') && !menu; if (!sim) dt = 0; G.dt = dt;
  if (sim) { const n = dt > .026 ? 2 : 1; for (let i = 0; i < n; i++) { G.time += dt / n; if (G.level && G.mode !== 'load') world(dt / n); else return; } }
  else { G.hero.rig.update(0, G.hero); idle(rdt); }
  const h = G.hero; G.gfx.hero(h.x, h.z); zoom += ((h.camZoom || 1) * (zone.cam ? .85 : 1) - zoom) * Math.min(1, rdt * 3.5); if (zone.cam) { zone.cam.k = Math.min(1, zone.cam.k + rdt * 1.2); const k = zone.cam.k * zone.cam.k * (3 - 2 * zone.cam.k) * .72; G.gfx.follow(h.x + (zone.cam.x - h.x) * k, h.z + (zone.cam.z - h.z) * k, rdt, { zoom: 1 / zoom }); } else { const a = G.input.aiming, c = h.focus || h; G.gfx.follow(c.x + (a && !a.cancel ? Math.sin(a.yaw) * a.k * 2 : 0), c.z + (a && !a.cancel ? Math.cos(a.yaw) * a.k * 2 : 0), rdt, { zoom: 1 / zoom }); }
  gray += ((h.dead ? .85 : 0) - gray) * Math.min(1, rdt * 3); G.gfx.gray(gray); G.fx.update(dt); G.demon.update(sim ? dt : rdt); if (render) G.gfx.render(rdt); G.ui.update(rdt);
}
function idle(rdt) { for (const n of zone.npcs) n.rig.update(rdt, { x: n.t.x, z: n.t.z, y: n.t.y || 0, yaw: n.yaw }); }
function world(dt) {
  const h = G.hero; zone.t += dt; P.time += dt; flowT -= dt; if (flowT <= 0) { flowT = .22; G.level.updateFlow(h.x, h.z); G.level.reveal(h.x, h.z, 9); if (zone.id !== 'camp') spawnPacks(); }
  h.update(dt); if (!G.level || moving) return; mods.foes.updateFoes(dt); updateLoot(dt); G.level.update(dt); mods.model.updateGhosts(dt); idle(dt); G.runTimers(dt); if (moving) return;
  for (let i = G.input.queue.length - 1; i >= 0; i--) if (G.input.queue[i].type === 'use') { G.input.queue.splice(i, 1); if (promptT && G.mode === 'play' && !h.dead) { const t = promptT; G.ui.prompt(null); promptT = null; use(t); return; } }
  // 상호작용 안내
  let best = null, bd = 9; if (G.mode === 'play' && !h.dead) for (const t of G.level.things) { if (t.used || t.type === 'urn' || t.type === 'seal' || t.type === 'bell' || t.type === 'gate' || t.hidden) continue; const d = Math.hypot(t.x - h.x, t.z - h.z) - (t.r || .5); if (d < 1.5 && d < bd) { bd = d; best = t; } }
  if (best !== promptT) { promptT = best; G.ui.prompt(best ? { npc: `${best.label || '이야기'}`, chest: '상자 열기', bigchest: '큰 상자 열기', shrine: '제단에 기도하기', exit: best.type === 'exit' && !zone.exitOpen ? '문 살펴보기' : zone.id === 'camp' ? `${AREAS[P.done.belfry ? 'grave' : nextArea()].name}로` : `${AREAS[AREAS[zone.id].next].name}로`, waystone: '지도석', anvil: '장비 강화' }[best.type] || best.label : null); }
  // 전투 분위기
  let near = 0; for (const f of G.foes) if (!f.dead && f.awake && Math.hypot(f.x - h.x, f.z - h.z) < 14) near++;
  zone.calm = near ? 0 : zone.calm + dt; if (zone.bossState !== 1 && zone.bossState !== 2 && zone.id !== 'camp' && zone.id !== 'belfry' && zone.bossState !== 3 || zone.id === 'grave' && zone.bossState === 3 && P.done.grave) { if (near >= 3 && !battle) { battle = true; G.audio.music('battle', 1); } else if (battle && zone.calm > 4) { battle = false; G.audio.music('dark', 3); } } else battle = false;
  if (h.owed && zone.calm > .9 && !h.dead && G.mode === 'play' && zone.bossState !== 1 && !(zone.bossState === 3 && !P.done[zone.id])) talents();
  if (zone.foe && !zone.bossState && !h.dead && G.mode === 'play' && inArena(zone.foe, h)) bossIntro(zone.foe);
  if (zone.id === 'crypt' && !zone.exitOpen) { const e = G.level.things.find(t => t.type === 'exit'); if (e && Math.hypot(e.x - h.x, e.z - h.z) < 7 && !G.foes.some(f => !f.dead && f.awake && dist(f, h) < 16)) finish('crypt'); }
  saveT += dt; if (saveT > 20) { saveT = 0; save(); }
}

G.travel = travel;
if (TEST) { Object.defineProperty(self, 'zone', { get: () => zone }); Object.defineProperty(self, 'P', { get: () => P }); }
if (TEST) Object.assign(self, { G, step, travel, begin, save, use, dropItem, makeItem, READY: () => booted });
const hot = self.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
