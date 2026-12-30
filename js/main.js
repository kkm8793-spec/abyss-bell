// 게임 흐름: 부팅, 지역 이동, 만남, 진행, 저장, 메인 루프
import { KO, iga, ro, setLang, tr } from './lang.js';
import * as T from 'three';
import { G, chance, clamp, dist, pick, rand } from './core.js';
import { adopt, lap, ranking, sync, whoami } from './rank.js';
import { decode, encode } from './pack.js';
import { createAltar } from './altar.js';
import { createTutorial, raiseDummies } from './tutorial.js';
import { AFFIX, AFFIXES, AREAS, CLASS_ORDER, CLASSES, DIFFS, FOES, MAX_LEVEL, ORDER, RARITY, REROLL, SCALE, SLOTS, SOULS, UPGRADE, BOONS, BOON_MAX, boonsAt, startOf, CHAPTERS, TOWER } from './data.js';
import { DROP, calcStats, hasLegend, makeItem, mendPick, power, rename, repick, reroll, sellPrice, talentOffer } from './items.js';
import { createUI } from './ui.js';
import { corpses, healHero } from './combat.js';
import * as STORY from './story.js';
import { DEMONS, lines } from './story.js';
import { BOSS } from './foes-boss.js';
import { absorb, mendEquip, mendSouls, soulOf } from './pact.js';
import { createDemon } from './demon.js';
import { createInput } from './input.js';
import { setSetting, settings } from './ui-settings.js';
import { between, hasAds, reward, startAds } from './ads.js';
import { box, portal, settled } from './box.js';
import { cheer, watchPlay } from './portal.js';
import { clearLoot, dropGold, dropItem, dropOrb, rollLoot, sweepLoot, updateLoot, weakSlot } from './loot.js';

const root = document.getElementById('ui'), canvas = document.getElementById('c'), TEST = new URLSearchParams(location.search).has('test');
const OLD = 'abyss-bell-save', SAVES = 'abyss-bell-saves', SLOTN = 6; let book = null, slot = 0, run = null; /* 탑 도전 */ let mods = {}, P = null, preview = null, booted = false;
const store = { get(k) { try { return JSON.parse(box.getItem(k)); } catch { return null; } }, set(k, v) { try { box.setItem(k, JSON.stringify(v)); return true; } catch { return false; /* 저장 불가 환경 */ } }, del(k) { try { box.removeItem(k); } catch { /* 무시 */ } } };
/** P: 진행 상황. done[area], flags, diff, open: 최고 도달 지역 index */
const freshP = () => ({ v: 1, diff: 0, maxDiff: 0, done: {}, flags: {}, open: 1, time: 0, deaths: 0 });

// ── 저장 ──
/** 캐릭터 칸. { v:2, last, slots:{ 번호: 저장 } }. 칸이 하나뿐이던 때의 저장은 첫 칸으로 옮긴다 */
function shelf() {
  if (book) return book; const b = store.get(SAVES); book = { v: 2, last: 0, slots: {} }; if (b?.slots && typeof b.slots === 'object') { for (let i = 0; i < SLOTN; i++) { const m = mend(b.slots[i]); if (m) book.slots[i] = m; } book.last = Number.isInteger(b.last) ? b.last : 0; }
  else { const o = mend(store.get(OLD)); if (o) { if (o.P.diff > 0) Object.assign(o.P, { diff: 0, maxDiff: 0, open: 5, done: { grave: true, abbey: true, crypt: true, belfry: true } }); /* 1장이 끝이던 때 다음 난이도로 넘어간 저장: 2장부터 잇는다 */ book.slots[0] = o; } if (o || !store.get(OLD)) { store.set(SAVES, book); if (o && store.get(SAVES)) store.del(OLD); } }
  if (!book.slots[book.last]) book.last = +Object.keys(book.slots)[0] || 0; return book;
}
const brief = i => { const v = shelf().slots[i]; if (!v) return null; const { P: p, hero: h } = v, n = ORDER.slice(1).find(a => !p.done[a]) || 'mirror', c = AREAS[v.area]?.ch || AREAS[n].ch; return { slot: i, cls: h.cls, level: h.level, area: v.area, ch: c, diff: p.diff, tower: p.tower || 0, towerT: p.towerT || 0, check: startOf(p.tower), /** 흡수한 힘을 끼웠는가: 안 끼웠으면 고를 은총이 하나 적다 */ soul: !!h.equip?.some?.(Boolean), time: Math.round(p.time), at: v.at || 0, souls: Object.keys(SOULS).filter(k => h.souls[k]) }; };
const briefs = () => Object.keys(shelf().slots).map(i => brief(+i)).filter(Boolean).sort((a, b) => b.at - a.at);
const wipe = async i => { delete shelf().slots[i]; if (book.last === i) book.last = briefs()[0]?.slot ?? 0; store.set(SAVES, book); return briefs(); };
/** 저장 옮기기: 모든 캐릭터와 순위 이름표를 코드 하나로 */
const sendOut = () => { save(); const m = whoami(); return encode({ v: 1, slots: Object.values(shelf().slots), rank: m.nick || m.on ? { id: m.id, secret: m.secret, nick: m.nick, on: m.on } : null }); };
/** 코드의 캐릭터를 빈 칸에 더한다. 이미 있는 것(같은 직업, 같은 때 저장)은 건너뛰고, 있던 것은 건드리지 않는다 */
async function takeIn(code) {
  const d = await decode(code), L = (Array.isArray(d?.slots) ? d.slots : []).slice(0, SLOTN).map(mend).filter(m => m && JSON.stringify(m).length < 2e5); if (!L.length) return null; const S = shelf().slots; let added = 0, left = 0, same = 0; const put = [], last = book.last;
  for (const m of L) { if (Object.values(S).some(x => x.hero.cls === m.hero.cls && x.at === m.at && x.P.time === m.P.time)) { same++; continue; } const i = Array.from({ length: SLOTN }, (_, i) => i).find(i => !S[i]); if (i === undefined) { left++; continue; } S[i] = m; put.push(i); added++; }
  if (added) { if (!S[book.last] || added === Object.keys(S).length) book.last = briefs()[0].slot; if (!store.set(SAVES, book)) { for (const i of put) delete S[i]; book.last = last; return 'full'; } } if (added || same) adopt(d.rank); return { added, left, same };
}
const moveSaves = () => G.ui.move({ out: sendOut, take: takeIn, count: briefs().length });
function pack() { const h = G.hero; if (!h || !P) return null; const { cls, level, xp, gold, gear, bag, talents, potions, kills, souls, equip } = h; return { P, area: G.area === 'tower' ? 'camp' : G.area, hero: { cls, level, xp, gold, gear, bag, talents, potions, kills, souls, equip, owed: h.owed || 0 }, at: Date.now() }; }
const save = () => { const s = pack(); if (!s) return; shelf().slots[slot] = JSON.parse(JSON.stringify(s)); book.last = slot; store.set(SAVES, book); };
self.claude?.hot?.snapshot?.(() => { const s = pack(); return s ? { ...s, slot } : {}; });
/** 오래됐거나 깨진 저장을 고쳐서 돌려준다. 쓸 수 없으면 null */
function mend(s) {
  const H = s?.hero; if (!H || !Object.hasOwn(CLASSES, H.cls)) return null; const num = (v, d, a = 0, b = 1e9) => Number.isFinite(v) ? clamp(v, a, b) : d, int = (...a) => Math.round(num(...a)), obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, p = obj(s.P);
  const item = i => i && Object.hasOwn(SLOTS, i.slot) && RARITY[i.rar] && Number.isFinite(i.ilvl) && Number.isFinite(i.main) ? mendPick(rename({ ...i, name: String(i.name || SLOTS[i.slot]), k: Array.isArray(i.k) ? i.k : undefined, up: int(i.up, 0, 0, UPGRADE.maxOf(i)), aff: (Array.isArray(i.aff) ? i.aff : []).filter(a => Array.isArray(a) && Object.hasOwn(AFFIX, a[0]) && Number.isFinite(a[1])) })) : null;
  const gear = {}, talents = {}, diff = int(p.diff, 0, 0, DIFFS.length - 1); for (const k in SLOTS) { const it = item(obj(H.gear)[k]); if (it?.slot === k) gear[k] = it; } for (const [k, v] of Object.entries(obj(H.talents))) if (v > 0) talents[k] = int(v, 1, 1, 9);
  return { ...s, area: Object.hasOwn(AREAS, s.area) ? s.area : 'camp', P: { ...freshP(), ...p, diff, maxDiff: int(p.maxDiff, diff, diff, DIFFS.length - 1), done: obj(p.done), flags: obj(p.flags), open: int(p.open, 1, 1, ORDER.length - 1), time: num(p.time, 0), tower: int(p.tower, 0, 0, 99999), /** 최고 층을 가장 빨리 깬 시간(초) */ towerT: Math.min(num(p.towerT, 0), 35999), deaths: int(p.deaths, 0) }, hero: { cls: H.cls, level: int(H.level, 1, 1, MAX_LEVEL + DIFFS[DIFFS.length - 1].lv), xp: int(H.xp, 0), gold: int(H.gold, 0), gear, bag: (Array.isArray(H.bag) ? H.bag : []).map(item).filter(Boolean), talents, potions: int(H.potions, 3, 0, 9), kills: int(H.kills, 0), souls: mendSouls(H.souls, H.pacts), equip: mendEquip(H.equip, mendSouls(H.souls, H.pacts)), owed: int(H.owed, 0, 0, 30) } };
}

// ── 부팅 ──
async function boot(hot) {
  G.ui = createUI(root); G.ui.loading(.05, tr('등불에 불을 붙이는 중'));
  const [gfxM, fxM, model, level, player, foes, audioM] = await Promise.all(['gfx', 'fx', 'model', 'level', 'player', 'foes', 'audio'].map((n, i) => import(`./${n}.js`).then(m => { G.ui.loading(.1 + i * .03, tr('등불에 불을 붙이는 중')); return m; })));
  mods = { gfxM, fxM, model, level, player, foes };
  // 영웅 모델과 소리는 요청만 먼저 보내고 기다리지 않는다. 첫 화면은 모듈과 WebGL만 준비되면 바로 열린다
  const sv0 = hot?.hero ? hot : shelf().slots[shelf().last], hero = model.preload([CLASSES[sv0?.hero?.cls] ? sv0.hero.cls : CLASS_ORDER[0]]).catch(() => {}); G.audio = audioM.createAudio(); G.audio.load(null, hero);
  G.gfx = gfxM.createGfx(canvas); G.scene = G.gfx.scene; G.camera = G.gfx.camera; G.fx = fxM.createFx(G.gfx); G.demon = createDemon(); G.input = createInput(canvas); G.ui.loading(.7, tr('망자들을 깨우는 중')); await nap();
  addEventListener('resize', () => G.gfx.resize()); G.gfx.resize(); wire();
  const unlock = () => { G.audio.unlock(); }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { capture: true });
  booted = true; if (hasAds()) DROP.legend = .25; watchPlay(); G.ui.loading(1, ''); requestAnimationFrame(loop);
  const sv = hot?.hero && mend(hot); if (sv && !TEST) { slot = clamp(hot.slot | 0, 0, SLOTN - 1); await resume(sv); return; }
  let to = null; try { to = sessionStorage.getItem('abyss-go'); sessionStorage.removeItem('abyss-go'); } catch { /* 막힌 환경 */ } titleFlow(to);
}
const nap = (ms = 0) => new Promise(r => setTimeout(r, ms));
/** 첫 화면 → 캐릭터 → 직업 고르기. to: 'chars'면 캐릭터 화면부터 */
async function titleFlow(to) {
  G.mode = 'title'; G.ui.showHud(false); startAds(settings.music > 0 || settings.sfx > 0); const at = AREAS[shelf().slots[book.last]?.area]; G.audio.music('title', 1.5, at?.music);
  for (;;) {
    const L = briefs(); let go = to === 'chars' && L.length ? { go: 'chars' } : await G.ui.title({ slots: L, last: book.last }); to = null;
    if (go.go === 'continue') { const i = go.slot ?? book.last; if (!book.slots[i]) continue; slot = i; return resume(book.slots[i]); }
    if (go.go === 'nick') { await G.ui.nick({ slots: briefs() }); continue; }
    if (go.go === 'rank') { await G.ui.rankPage(briefs(), book.last); continue; }
    if (go.go === 'move') { await moveSaves(); continue; }
    if (go.go === 'chars' || go.go === 'tower') {
      const c = await G.ui.chars({ slots: L, last: book.last, mode: go.go === 'tower' ? 'tower' : 'play', max: SLOTN, del: wipe, move: portal ? null : async () => { await moveSaves(); return briefs(); } }); if (c.act === 'back') continue;
      if (c.act === 'play') { if (!book.slots[c.slot]) continue; slot = c.slot; return go.go === 'tower' ? resume(book.slots[slot], c.floor || 1) : resume(book.slots[slot]); }
    }
    const free = Array.from({ length: SLOTN }, (_, i) => i).find(i => !book.slots[i]); if (free === undefined) { G.ui.toast(tr('빈 칸이 없어요. 캐릭터를 하나 지워 주세요'), '#ff8a6a'); to = 'chars'; continue; }
    G.mode = 'load'; await Promise.race([mods.model.preload([CLASS_ORDER[0]]), nap(20000)]);
    G.mode = 'select'; G.gfx.setFloor(1.25); startPreview('knight'); const cls = await G.ui.classSelect(c => startPreview(c)); stopPreview(); if (cls) { if (!portal && !whoami().nick) await G.ui.nick({ first: true }); /* 포털에서는 빨리 놀이로. 닉네임은 순위에 올릴 때 묻는다 */ slot = free; return begin(cls); } G.mode = 'title'; to = L.length ? 'chars' : null;
  }
}
/** 모델이 아직 안 왔으면 mode 'load'가 까만 화면 대신 기다림 표시를 띄운다 */
async function begin(cls) {
  const first = !TEST || !!self.TUT; /* 직업마다 스킬이 다르니 새 캐릭터는 누구나 처음에 조작을 연습한다(건너뛸 수 있다) */
  G.mode = 'load'; await Promise.race([mods.model.preload([cls]), nap(20000)]); P = freshP(); if (first) P.flags.tut = true; makeHero(cls, { level: 1, xp: 0, gold: 30, gear: { weapon: makeItem(1, { slot: 'weapon', rar: 0, cls }), armor: makeItem(1, { slot: 'armor', rar: 0, cls }) }, bag: [], talents: {}, potions: 3, kills: 0 });
  await travel('camp'); G.ui.banner(CHAPTERS[1].name, CHAPTERS[1].title); await wait(1.6); await talk('intro'); P.flags.intro = true; objective(); save(); if (first) tutorial.start();
}
async function resume(sv, floor = 0) {
  P = { ...freshP(), ...sv.P }; if (P.done.grave && !P.flags.owe && !sv.hero.souls?.digger) P.flags.owe = 'digger'; /* 이야기가 바뀌기 전의 저장 */ G.mode = 'load'; await Promise.race([mods.model.preload([sv.hero.cls]), nap(20000)]); makeHero(sv.hero.cls, sv.hero);
  if (floor) return climb(floor); if (P.done.mirror && deeper()) { await travel('camp'); deepToast(); } else await travel(sv.area); if (P?.flags.tut && zone?.id === 'camp') { /* 첫 대화나 연습 중에 나갔다 */ if (!P.flags.intro) { await talk('intro'); if (moving) return; P.flags.intro = true; objective(); save(); } tutorial.start(); }
}
/** 3장까지 마치면 다음 난이도로. 결말을 보다가 창을 닫아도 이어하기에서 넘어간다 */
function deeper() { if (P.maxDiff <= P.diff) return false; P.diff = P.maxDiff; P.done = {}; P.open = 1; P.flags.end = true; P.flags.seen = {}; P.flags.spent = {}; return true; }
const deepToast = () => G.ui.toast(tr`${DIFFS[P.diff].name} 난이도가 열렸어요. 적이 강해지고 전리품이 좋아져요`, '#ffe08a');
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
const lvOf = id => id === 'tower' ? Math.max(1, Math.round(TOWER.lv(run.floor))) : Math.max(1, AREAS[id].lv + DIFFS[P.diff].lv);
async function travel(id, seed = (Math.random() * 1e9) | 0) {
  if (moving) return; moving = true; tutorial.left(); if (id !== 'camp' && P.flags.tut) { delete P.flags.tut; if (!settings.tut) setSetting('tut', 1); } /* 연습을 마치지 않고 떠난 캐릭터 */ G.horde = false; const prev = G.mode; G.mode = 'load'; G.input.enabled = false; if (prev !== 'boot') G.audio.play('portal', { vol: .6 });
  for (let i = G.level ? 0 : 8; i <= 8; i++) { G.gfx.fade(i / 8); await frame(); } /* 처음에는 보이던 지역이 없으니 바로 까맣게 */
  disposeNpcs(); G.ui.boss(null); G.ui.prompt(null); G.ui.loot([]); G.clearTimers(); clearLoot(); corpses.length = 0; mods.foes.clearFoes(); G.fx.clear(); G.demon.clear(); G.level?.dispose(); G.level = null; G.gfx.gray(0); G.slowT = G.stopT = 0;
  const lv = lvOf(id), A = AREAS[id]; G.area = id; G.diff = P.diff; promptT = null; if (G.input.queue) G.input.queue.length = 0;
  const need = [...new Set([G.hero.cls, ...(G.hero.cls === 'witch' ? ['skel', 'archer'] : []), ...(A.foes || []), ...(A.brutes ? ['brute'] : []), ...(A.boss && A.boss !== 'self' ? [A.boss] : []), ...(A.mid ? [A.mid] : []), ...(id === 'tower' ? [...run.foes, ...(run.horde?.waves.some(w => w.brute) ? ['brute'] : []), ...(run.boss && run.boss !== 'self' ? [run.boss] : [])] : []), ...(id === 'camp' ? ['nun', 'smith', 'boy'] : [])])]; mods.model.evict?.(need); await Promise.all([mods.model.preload(need), Promise.race([G.demon.preload(G.hero.cls, { lord: !!FOES[A.boss]?.lord || A.boss === 'ringer' || !!P.flags.owe }), nap(8000)])]).catch(e => console.warn(e));
  for (let n = 0; !G.level; n++) try { G.level = await mods.level.buildLevel(id, { seed: seed + n * 101, diff: id === 'tower' ? 0 : P.diff, theme: id === 'tower' ? run.theme : undefined }); } catch (e) { if (n > 3) throw e; } if (!G.level.group.parent) G.scene.add(G.level.group);
  zone = { id, lv, seen: new Set(), seals: 0, npcs: [], bossState: 0, foe: null, calm: 9, t: 0, exitOpen: false, kills: 0 };
  if (P.flags.spent?.[id]) { const t = G.level.things.find(t => t.type === 'shrine'); if (t) { t.spent = true; t.snuff(); } }
  const h = G.hero, s = G.level.start, was = h.hp / h.stats.maxHp; if (!h.rig.object.parent) G.scene.add(h.rig.object); h.revive(); if (id === 'tower' && run.floor > run.from) h.hp = Math.round(h.stats.maxHp * Math.min(1, Math.max(.05, was) + .3)); h.place(s.x, s.z, s.yaw ?? 0); if (id === 'camp') h.potions = h.potionMax; h.potions = id === 'tower' ? Math.min(h.potionMax, h.potions + (run.floor > run.from ? 1 : 9)) : Math.max(h.potions, 2);
  for (const t of G.level.things) if (t.type === 'npc') { const r = mods.model.createRig(t.npc, {}); r.object.name = t.npc; G.scene.add(r.object); zone.npcs.push({ rig: r, t, yaw: t.yaw ?? Math.PI / 4 }); if (t.npc === 'smith') r.play('hammer', { dur: 1.3, loop: true }); }
  if (G.level.yard) raiseDummies(G.level.yard);
  P.open = Math.max(P.open, ORDER.indexOf(id)); if (id !== 'tower') G.ui.towerHud?.(null); if (id === 'camp' || P.done[id]) unlockExit(true); objective(); G.gfx.hero(h.x, h.z); G.gfx.follow(h.x, h.z, .016, { snap: true }); await Promise.race([G.gfx.warm(), nap(6000)]).catch(e => console.warn(e)); /* 셰이더와 텍스처를 다 올린 다음에 화면을 연다 */ G.level.updateFlow(h.x, h.z);
  battle = false; G.audio.music(...areaMusic()); G.ui.showHud(true); G.ui.refresh(); G.mode = 'play'; G.input.enabled = true; save(); moving = false;
  for (let i = 8; i >= 0; i--) { G.gfx.fade(i / 8); await frame(); } if (moving || G.area !== id) return; // 밝아지는 사이 벌써 다른 곳으로 떠났으면 그만둔다
  if (id === 'camp' && P.flags.intro && Date.now() - (+P.flags.gift || 0) > GIFT_REST) gift('campchest', G.level.start.x, G.level.start.z);
  if (id === 'tower') return floorIn(); if (id !== 'camp') { const C = CHAPTERS[A.ch]; G.ui.banner(A.name, P.diff ? `${C.name}, ${DIFFS[P.diff].name}` : `${C.name}${KO ? '  ' : ', '}${C.areas.indexOf(id) + 1} / ${C.areas.length}`); }
  G.demon.taint(h.taint); const D = DEMONS[h.cls], seen = P.flags.seen ||= {}; if (D.area[id] && !seen[id]) { seen[id] = true; const z = zone; G.after(3.2, () => { if (zone === z && G.mode === 'play') murmur(D.area[id]); }); }
  if (P.flags.owe) { const k = P.flags.owe; await nap(TEST ? 0 : 700); if (G.area === id && !moving) { await take(k, h.x + 1.6, h.z - 1.6); if (zone?.id === id && !P.flags.owe && !P.done[homeOf(k)]) await settle(k); } }
}
/** 싸움을 멈추지 않는 악마의 속삭임 */
function murmur(t) { if (!t) return; G.ui.whisper?.(t); G.audio.play('whisper', { vol: .8 }); }
/** 쓰러뜨린 보스의 악마를 흡수한다. 그 전에 창을 닫아도 다음에 이어진다(P.flags.owe) */
const homeOf = k => ORDER.find(a => AREAS[a].boss === k || AREAS[a].mid === k);
async function take(key, x, z) {
  if (!SOULS[key]) { P.flags.owe = null; return; }
  const h = G.hero, D = DEMONS[h.cls], S = SOULS[key], run = zone, off = () => zone !== run || moving; G.mode = 'talk'; G.input.enabled = false; await G.ui.absorb({ key, cls: h.cls }); if (off()) return;
  absorb(h, key); P.flags.owe = null; save(); G.mode = 'cut'; h.inv = Math.max(h.inv, 5); await Promise.race([Promise.resolve(G.demon.swallow(x, z, { lord: key === 'ringer' || !!FOES[key].lord, color: S.color })), real(5)]); if (off()) return;
  G.demon.taint(h.taint); murmur(Array.isArray(D.took) ? D.took[(P.flags.took = (P.flags.took ?? -1) + 1) % D.took.length] : D.took); G.ui.banner(S.name, h.souls[key] > 1 ? tr`${h.souls[key]}단계로 강해졌다` : tr('새 힘을 흡수했다')); G.ui.refresh(); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; save();
}
const frame = () => TEST ? nap() : new Promise(r => { let ok = false; const f = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
function disposeNpcs() { zone?.npcs.forEach(n => { G.scene.remove(n.rig.object); n.rig.dispose(); }); if (zone) zone.npcs = []; }
/** 무기를 강화할 때가 됐나: 2장은 2단계, 3장은 3단계까지, 금이 모자라지 않을 때. 2장부터는 강화 없이는 버겁다(AREAS의 up) */
const forge = ch => { const w = G.hero.gear.weapon, to = P.diff ? 5 : ch > 1 ? ch : 0; return !!w && w.up < to && !P.done.mirror && G.hero.gold >= UPGRADE.cost(w.ilvl, w.up); };
function objective() {
  const id = zone.id, A = AREAS[id]; let s;
  if (zone.trial) s = altar.line(); else if (id === 'camp') { const n = nextArea(); s = !P.flags.intro ? tr('엘리즈 수녀와 이야기하기') : forge(AREAS[n].ch) ? tr('대장장이 브람에게 무기 강화 맡기기') : P.done.mirror ? tr('탑에 오르거나 쉬기') : n === 'grave' ? tr('북쪽 문으로 나가 안개 묘지로 가기') : tr`지도석으로 ${AREAS[n].name}에 가기`; }
  else if (P.done[id] || zone.exitOpen) s = A.next === 'camp' ? tr('야영지로 돌아가기') : tr('아래로 내려가는 문으로 가기'); else s = A.seals && zone.seals < A.seals ? tr`봉인의 촛대 부수기 ${zone.seals}/${A.seals}` : A.mid && !zone.midDown ? tr`${FOES[A.mid].name} 쓰러뜨리기` : A.goal; G.ui.objective(s);
}
/** 보스와 싸우는 중이거나, 쓰러뜨린 뒤 마무리(열쇠·결말)를 기다리는 중 */
const bossBusy = () => zone.id === 'tower' || zone.bossState > 0 && (zone.bossState < 3 || zone.settling);
/** 지역의 할 일이 다 끝났으면 문을 연다 */
function check(id) { const A = AREAS[id]; if ((!A.seals || zone.seals >= A.seals) && (!A.mid || zone.midDown)) finish(id); else objective(); }
const nextArea = () => ORDER.slice(1).find(a => !P.done[a]) || 'grave';
function unlockExit(quiet) { if (!zone || zone.exitOpen) return; zone.exitOpen = true; const e = G.level.things.find(t => t.type === 'exit'); e?.unlock?.(); if (!quiet) { G.audio.play('gate'); G.ui.toast(tr('문이 열렸어요'), '#ffe08a'); } }
function finish(id) { const t = G.level?.things.find(t => t.type === 'shrine' && !t.used); delete P.flags.spent?.[id]; if (t && zone.id === id) { const lit = t.spent; if (lit) { t.spent = false; t.kindle(); } t.known = true; G.after(3.5, () => { if (zone?.id === id && !t.used) G.ui.toast(lit ? tr('시련의 제단이 다시 켜졌어요. 지도에 표시했어요') : tr('아직 시련의 제단이 남아 있어요. 지도에 표시했어요'), '#ffe08a'); }); } P.done[id] = true; unlockExit(); objective(); G.audio.play('questDone'); save(); }

// ── 대화 ──
async function talk(key, before = 'play') { G.mode = 'talk'; G.input.enabled = false; const L = lines(key, G.hero.cls); if (L.some(l => l[0] === 'demon' || l[0] === 'lord')) G.demon.rise('speak'); await G.ui.dialog(L); if (moving) return; G.mode = before; G.input.enabled = before === 'play'; if (G.input.queue) G.input.queue.length = 0; }
async function npc(t) {
  const n = zone.npcs.find(q => q.t === t), h = G.hero; if (n) { n.yaw = Math.atan2(h.x - t.x, h.z - t.z); if (t.npc !== 'smith') n.rig.play('talk', { dur: 2, loop: true }); }
  if (t.npc === 'smith') { if (!P.flags.smith) { P.flags.smith = true; await talk('smith'); } else { const c = AREAS[nextArea()].ch; if (c > 1 && P.flags.smith !== c) { P.flags.smith = c; await talk('smith' + c); } } G.ui.smith(); }
  else if (t.npc === 'boy') { const own = Object.values(h.souls).reduce((a, b) => a + b, 0); const c = AREAS[nextArea()].ch, B = P.flags.heard ||= {}, k = !own ? 'boy' : [['boyTook', c === 1 && !h.souls.ringer], ['boyLord', h.souls.ringer && c < 3], ['boy2', c === 2], ['boy3', c === 3]].find(([q, on]) => on && !B[q])?.[0]; if (k) { B[k] = true; await talk(k); } if (own && !moving) G.ui.souls(); } // 이안은 몸속의 힘을 갈아 끼워 준다
  else { const f = +P.flags.fresh || 0, n = nextArea(), tag = n === 'belfry' && !P.flags.tag; P.flags.fresh = false; if (tag) P.flags.tag = true; await talk(!P.flags.intro ? 'intro' : tag ? 'nunMid+nunBoss' : f ? ['', 'nunEnd', 'nunEnd2', 'nunEnd3'][f] : { grave: 'nunGrave', abbey: 'nunAbbey', crypt: 'nunCrypt', belfry: 'nunBoss', city: 'nunCity', bath: 'nunBath', bed: 'nunBed', regrave: 'nunRegrave', rehouse: 'nunRehouse', mirror: 'nunMirror' }[n]); P.flags.intro = true; }
  if (n && t.npc !== 'smith') n.rig.stop(); objective();
}

/** 다음 구역으로(숫자면 탑의 그 층으로, 10층마다). 켜져 있으면 문을 나서는 사이에 광고가 한 번 나온다(js/ads.js의 between이 간격을 지킨다) */
async function goOn(to) { const here = zone, up = typeof to === 'number'; G.mode = 'talk'; G.input.enabled = false; await between(up ? 'tower' : 'area'); if (zone !== here || moving) return; G.mode = 'play'; G.input.enabled = true; return up ? climb(to) : travel(to); }

// ── 광고 상자 ──
/** 광고를 끝까지 보면 열리는 상자를 (x, z) 옆 빈자리에 꺼낸다. only: 전설 하나만 들었다(시련의 제단). 한 지역에서 name마다 한 번. 볼 광고가 없으면 나오지 않는다. 못 보고 돌아오면 상자는 그대로 남는다 */
let asking = null; // 애드센스는 보상 광고를 새로 청하면 먼저 청한 것이 죽는다. 상자가 둘이면 다가선 상자의 것을 다시 청한다
function gift(name, x, z, only) {
  const t = G.level?.things.find(q => q.type === 'adchest' && !q.asked), here = zone; if (!t || here.gave?.[name]) return; let at = null; for (let k = 0; k < 40 && !at; k++) { const a = k * 2.4, r = 2.4 + k * .09, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (!G.level.blocked(X, Z, 1) && G.level.things.every(q => q === t || Math.hypot(q.x - X, q.z - Z) > 2.2)) at = [X, Z]; } if (!at) return;
  t.asked = true; (here.gave ||= {})[name] = true; const back = () => { if (zone === here && !moving) { G.mode = 'play'; G.input.enabled = true; } }, ask = t.ask = () => { asking = t; t.show = null; reward(name, { offer: show => { if (zone !== here || moving || t.opened) return; if (t.used) { t.place(...at, Math.atan2(x - at[0], z - at[1])); G.fx.burst('holy', ...[at[0], .6, at[1]], { color: '#ffd27a', scale: .6 }); } t.show = () => { t.show = null; G.mode = 'talk'; G.input.enabled = false; show(); }; },
    yes: () => { back(); if (zone !== here) return; t.opened = true; t.open(); G.audio.play('chest', t); if (here.id === 'camp') { P.flags.gift = Date.now(); save(); } G.after(.35, () => { const h = G.hero, lv = here.id === 'camp' ? h.level : here.lv, q = { cls: h.cls, luck: DIFFS[P.diff].loot * 2 }; G.fx.burst('holy', t.x, .8, t.z, { color: '#ffd27a' }); dropItem(makeItem(lv + 1, { ...q, rar: 3, slot: weakSlot(.7) }), t.x, t.z); if (!only) dropItem(makeItem(lv, { ...q, rar: 2 }), t.x, t.z); if (!only) dropGold(Math.round(rand(50, 85) * (1 + lv * .4) * h.stats.gold), t.x, t.z); }); },
    no: r => { back(); if (zone !== here) return; G.ui.toast(r ? tr('지금은 볼 광고가 없어요') : tr('광고를 끝까지 봐야 열려요'), '#ff8a6a'); ask(); } }); };
  ask();
}
const GIFT_REST = 6e5; // 야영지 상자는 10분에 한 번

// ── 물체 ──
async function use(t) {
  const h = G.hero, lv = zone.lv;
  switch (t.type) {
    case 'npc': return npc(t);
    case 'anvil': return G.ui.smith();
    case 'tower': return enterTower();
    case 'board': save(); return G.ui.rank(briefs(), slot, { net: true });
    case 'waystone': { if (bossBusy()) { G.ui.toast(tr('지금은 돌아갈 수 없어요'), '#ff8a6a'); return; } const list = ORDER.filter((a, i) => i === 0 ? zone.id !== 'camp' : i <= P.open || P.done[ORDER[i - 1]]).map(a => a); G.audio.play('seal', { vol: .5 }); const to = await chooseTravel(list); if (to) goOn(to); return; }
    case 'chest': case 'bigchest': { if (t.used) return; t.used = true; t.open?.(); G.audio.play('chest', t); G.after(.35, () => { const big = t.type === 'bigchest', q = { cls: h.cls, luck: DIFFS[P.diff].loot * (big ? 2.2 : 1.3) }; G.fx.burst('holy', t.x, .8, t.z, { color: '#ffd27a', scale: .7 }); for (let i = 0; i < (big ? 4 : 2); i++) dropItem(makeItem(lv + (big ? 1 : 0), { ...q, rar: big && i === 0 ? (chance(.3 * DROP.legend) ? 3 : 2) : undefined, slot: i === 0 ? weakSlot(.7) : undefined }), t.x, t.z); dropGold(Math.round(rand(20, 35) * (1 + lv * .4) * (big ? 2.5 : 1) * h.stats.gold), t.x, t.z); if (big) dropOrb(t.x, t.z); }); return; }
    case 'adchest': if (t.show) t.show(); else { G.ui.toast(tr('지금은 볼 광고가 없어요'), '#ff8a6a'); t.ask?.(); } return;
    case 'shrine': return altar.start(t);
    case 'exit': if (!zone.exitOpen) { G.ui.toast(AREAS[zone.id].seals ? tr('봉인이 문을 막고 있어요') : AREAS[zone.id].boss ? tr('열쇠가 필요해요') : tr('아직 잠겨 있어요'), '#ff8a6a'); return; } if (zone.id === 'tower') return run.floor % 10 ? climb(run.floor + 1) : goOn(run.floor + 1); return goOn(zone.id === 'camp' ? nextArea() : AREAS[zone.id].next);
  }
}
async function chooseTravel(list) { G.mode = 'talk'; G.input.enabled = false; const to = await G.ui.waystone(list); G.mode = 'play'; G.input.enabled = true; return to; }
G.smash = (x, z, r) => { if (!G.level || !zone) return; for (const t of G.level.things) { if (t.used || t.type !== 'urn' && t.type !== 'seal') continue; if (Math.hypot(t.x - x, t.z - z) > r + (t.r || .4)) continue; if (t.type === 'urn') breakUrn(t); else hitSeal(t); } };
function breakUrn(t) { t.used = true; t.break?.(); G.fx.burst('urn', t.x, .5, t.z); G.audio.play('urn', t); const h = G.hero; if (chance(.35)) dropGold(Math.round(rand(3, 8) * (1 + zone.lv * .3) * h.stats.gold), t.x, t.z); else if (chance(.1)) dropOrb(t.x, t.z); else if (chance(.035)) dropItem(makeItem(zone.lv, { cls: h.cls }), t.x, t.z); }
function hitSeal(t) {
  const guards = G.foes.some(f => !f.dead && f.pack === t.packId); if ((t.cd || 0) > G.time) return; t.cd = G.time + .35;
  if (guards) { G.ui.number(t.x, 2.6, t.z, tr('지키는 자가 남았다'), 'info'); G.fx.burst('shield', t.x, 1.2, t.z, { color: '#7fd4ff' }); return; }
  t.hits = (t.hits || 0) + 1; G.shake(.2); G.audio.play('hitHeavy', t); G.fx.burst('iceShatter', t.x, 1.4, t.z, { scale: .6 }); if (t.hits < 3) return;
  t.used = true; t.break?.(); zone.seals++; G.audio.play('seal', t); G.audio.play('shatter', t); G.shake(.8); G.hitstop(.08); G.fx.burst('supernova', t.x, 1.4, t.z, { color: '#7fd4ff', scale: .45 }); G.fx.shock(t.x, 1.4, t.z, { radius: 6, strength: .8, life: .7 }); const n = AREAS[zone.id].seals; dropItem(makeItem(zone.lv + 1, { cls: G.hero.cls, rar: 2, slot: weakSlot(1) }), t.x, t.z); G.ui.banner(tr('봉인이 깨졌다'), `${zone.seals} / ${n}`); check(zone.id); save();
}

// ── 적 배치 ──
function spawnPacks() {
  if (zone.id === 'tower') return; const h = G.hero, A = AREAS[zone.id];
  for (const p of G.level.packs) {
    if (zone.seen.has(p.id)) continue; const d = Math.hypot(p.x - h.x, p.z - h.z); if (d > (p.kind === 'ambush' ? 5.5 : 22)) continue; zone.seen.add(p.id);
    const lv = zone.lv + (P.done[zone.id] ? Math.min(2, Math.max(0, h.level - zone.lv - 2)) : Math.round(p.along ? p.along * 2 : 0)), at = r => G.level.near(p.x, p.z, 0, r) || p, put = (type, o = {}, r = Math.min(3.2, p.r || 3)) => { const q = at(r); return mods.foes.spawnFoe(type, q.x, q.z, { level: lv, pack: p.id, asleep: true, ...o }); };
    if (p.kind === 'mid') { if (A.mid) { zone.foe = mods.foes.spawnFoe(A.mid, p.x, p.z, { level: lv, pack: p.id, asleep: true }); zone.foe.arena = p; } continue; }
    if (p.kind === 'boss') { zone.foe = mods.foes.spawnFoe(A.boss, p.x, p.z, { level: lv, pack: p.id, asleep: true }); zone.foe.arena = p; continue; }
    const affs = Object.keys(AFFIXES).sort(() => Math.random() - .5);
    if (p.kind === 'ambush') { const n = 4 + Math.floor(rand(3)); G.shake(.4); G.audio.play('skelRise', p); for (let i = 0; i < n; i++) G.after(i * .13, () => put(pick(A.ch > 1 ? A.foes : ['skel', 'zombie', 'skel']), { rise: true, asleep: false }, 5)); continue; }
    if (p.kind === 'seal') { const t = G.level.things.filter(t => t.type === 'seal').sort((a, b) => dist(a, p) - dist(b, p))[0]; if (t) t.packId = p.id; }
    if (p.kind === 'brute') { put('brute'); for (let i = 0; i < (A.ch > 1 ? 3 : 2); i++) put(pick(A.foes)); continue; }
    if (p.kind === 'elite' || p.kind === 'seal') { const nAff = 1 + (P.diff > 0 || zone.lv > 6 ? 1 : 0) + (P.diff > 1 ? 1 : 0), pool = A.foes.filter(f => f !== 'bloater'); put(pick(pool), { elite: affs.slice(0, nAff) }); for (let i = 0; i < 3 + (A.ch > 2 ? 1 : 0) + (P.diff ? 1 : 0); i++) put(pick(A.foes)); continue; }
    const n = clamp(3 + Math.floor(rand(3)) + (zone.lv > 3 ? 1 : 0) + (A.ch > 1 ? 1 : 0) + (A.ch > 2 ? 1 : 0) + (P.diff ? 1 : 0), 3, 8), lead = pick(A.foes); for (let i = 0; i < n; i++) put(i < 2 ? lead : pick(A.foes));
  }
}
// ── 보스 ──
const gates = () => G.level.things.filter(t => t.type === 'gate');
/** 문을 완전히 지나 보스 방 안쪽에 들어왔을 때만 시작한다 */
function inArena(f, h) { if (f.type === AREAS[zone.id].mid) return dist(f, h) < 8 && G.level.los(h.x, h.z, f.x, f.z); const gs = gates(); if (gs.some(g => dist(g, h) < 2.6)) return false; if (AREAS[zone.id].arena) return Math.hypot(h.x, h.z) < 11; const d = dist(f, h); return d < 10.5 && G.level.los(h.x, h.z, f.x, f.z) && gs.every(g => d < dist(g, f) - 1); }
async function bossIntro(f) {
  const here = zone, off = () => zone !== here || moving; // 그사이 다른 지역으로 갔으면 멈춘다
  const mid = !!FOES[f.type].mid; if (!mid) gates().forEach(g => g.close?.()); // 중간 보스는 문을 닫지 않는다
  zone.bossState = 1; const key = f.type + 'In'; G.mode = 'cut'; G.input.enabled = false; G.hero.vx = G.hero.vz = 0; zone.cam = { x: f.x, z: f.z, k: 0 }; G.audio.music(null, 1, bossMusic(f.type));
  if (f.type === 'ringer') { zone.cam = { x: -5.5, z: -5.5, k: 0 }; await real(.9); if (off()) return; for (let i = 0; i < 2; i++) { G.level.things.find(t => t.type === 'bell')?.ring?.(); G.audio.play('heart'); G.shake(.4); await real(1.15); if (off()) return; } zone.cam = { x: f.x, z: f.z, k: 1 }; } // 매달린 심장을 먼저 비춘다
  await real(1); if (off()) return; G.audio.play(f.type === 'ringer' ? 'heart' : f.type === 'self' ? 'whisper' : 'growl'); await talk(key, 'cut'); if (off()) return; f.wake(); G.audio.play('bossRoar'); G.shake(1); G.fx.shock(f.x, 2, f.z, { radius: 9, strength: 1, life: .8 }); G.ui.banner(f.name, f.title); G.audio.music(bossMusic(f.type), .3, AREAS[zone.id].arena ? 'clear' + AREAS[zone.id].ch : AREAS[zone.id].music); await real(1.4); if (off()) return; zone.cam = null; G.ui.boss(f); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; zone.bossState = 2;
}
/** 광고를 보고 쓰러진 자리에서 일어난다. 한 지역에 들어가서 한 번만. 둘레의 적을 밀어내고 3초 동안 다치지 않는다 */
function rise() {
  const h = G.hero, f = zone.bossState === 2 ? zone.foe : null; zone.rose = true; h.revive(); h.inv = 3; if (!h.rig.object.parent) G.scene.add(h.rig.object); for (const o of G.foes) { const d = dist(o, h); if (!o.dead && !o.boss && d < 6) { o.vx += (o.x - h.x) / (d || 1) * 10; o.vz += (o.z - h.z) / (d || 1) * 10; } } G.fx.shock(h.x, .3, h.z, { radius: 5, strength: 1, life: .6 }); G.demon.taint(h.taint); G.demon.rise('level');
  G.input.queue.length = 0; G.mode = 'play'; G.input.enabled = true; G.audio.music(f ? bossMusic(f.type) : areaMusic()[0], .6); if (f) G.ui.boss(f); G.ui.refresh(); save();
}
const real = s => new Promise(r => { const t = G.real + s, k = () => G.real >= t ? r() : setTimeout(k, 16); k(); });
/** 보스 곡: 마지막 보스(나)만 따로 있다 */
const bossMusic = t => t === 'self' ? 'final' : 'boss';
/** 지금 지역의 [곡, 넘어가는 시간, 다음에 올 곡]. 탑은 열 층마다 곡이 바뀐다 */
function areaMusic() {
  const A = AREAS[zone.id]; if (zone.id === 'tower') { const k = i => 'tower' + (Math.floor((i - 1) / 10) % 3 + 1), n = run.floor; return run.boss ? [bossMusic(run.boss), 1.5, k(n + 1)] : [k(n), 1.5, n % 10 > 6 ? bossMusic(TOWER.bosses[Math.floor((n - 1) / 10) % TOWER.bosses.length]) : undefined]; }
  return [A.music, 1.5, zone.id === 'camp' ? AREAS[nextArea()].music : A.arena ? bossMusic(A.boss) : undefined];
}
async function bossDown(f) {
  const mid = !!FOES[f.type].mid, big = !!FOES[f.type].lord || f.type === 'ringer'; gates().forEach(g => g.open?.());
  zone.bossState = 3; zone.settling = true; const here = zone; G.hero.inv = Math.max(G.hero.inv, 4); G.hitstop(.18); G.slowmo(.2, 1.6); G.shake(1.4); G.audio.music(null, 1, run ? undefined : AREAS[zone.id].arena ? 'clear' + AREAS[zone.id].ch : AREAS[zone.id].music); G.audio.play('bossDie'); for (const o of G.foes) if (!o.dead && o !== f && (!mid || o.pack === f.pack || dist(o, f) < 12)) { o.hp = 0; o.dead = true; o.kill({ dir: { x: 0, z: 1 } }); }
  await real(big ? 4.2 : 2.6); while (G.hero.dead && zone === here) await nap(50); if (zone !== here || moving) return; G.ui.boss(null); if (run) return floorDone(); P.flags.owe = f.type; await talk(f.type + 'Out'); if (zone !== here || moving) return; await take(f.type, f.x, f.z); if (zone !== here || moving) return;
  await settle(f.type); if (zone === here) here.settling = false;
}
/** 흡수한 뒤의 마무리: 중간 보스는 문, 그롬은 열쇠, 장의 보스는 결말 */
async function settle(key) {
  const here = zone, home = homeOf(key), A = AREAS[home], off = () => zone !== here || moving;
  if (!A.arena) { zone.midDown = true; await real(1.6); if (off()) return; if (key === 'digger') { G.ui.toast(tr('수도원 열쇠를 얻었어요'), '#ffe08a'); G.audio.play('legend'); } battle = false; G.audio.music(A.music, 2); if (A.mid) check(home); else finish(home); save(); gift('bosschest', G.hero.x, G.hero.z); return; }
  const ch = A.ch, C = CHAPTERS[ch], h = G.hero, first = !P.done[home]; await real(1.6); if (off()) return; G.audio.play('heart'); G.level.things.find(t => t.type === 'bell')?.ring?.(); await real(1.2); if (off()) return; G.mode = 'talk'; G.input.enabled = false; P.done[home] = true; cheer(); if (first) P.flags.fresh = ch; P.open = Math.max(P.open, ORDER.indexOf(home) + 1); sweepLoot(); if (ch === 3 && P.diff === P.maxDiff && P.maxDiff < 2) P.maxDiff++; save();
  G.audio.music('clear' + ch, .1); await G.ui.ending(STORY.endingOf(ch, h.cls), { cls: CLASSES[h.cls].name, level: h.level, kills: h.kills, time: Math.round(P.time), deaths: P.deaths, diff: DIFFS[P.diff].name, title: tr`${C.name}을 마쳤다`, next: ch < 3 ? tr`${CHAPTERS[ch + 1].name} 「${CHAPTERS[ch + 1].title}」 길이 열렸다. 야영지의 엘리즈 수녀에게 가 보자.` : P.maxDiff > P.diff ? tr`${DIFFS[P.maxDiff].name} 난이도가 열렸다. 적이 강해지고 전리품이 좋아진다.` : tr('무한의 탑이 기다린다.') });
  await between('chapter'); if (off()) return; const deep = ch === 3 && deeper(); G.mode = 'play'; G.input.enabled = true; await travel('camp'); if (deep) deepToast();
}

// ── 무한의 탑 ── run: { from 시작 층, floor, theme, foes, boss, wave, waves, kills, t0, loot, boons:[] }. 저장에는 최고 층만 남는다
async function enterTower() { const c = await G.ui.chars({ slots: briefs().filter(b => b.slot === slot), last: slot, mode: 'tower', max: SLOTN, one: true, all: briefs(), del: wipe }); if (c.act === 'play') climb(c.floor || 1); }
async function climb(n) {
  while (moving) await nap(50);
  if (!run) { run = { from: n, floor: n, best0: P.tower || 0, kills: 0, t0: P.time, loot: 0, boons: [] }; G.hero.boons = null; } run.floor = n; const k = Math.floor((n - 1) / 10), F = TOWER.foes; run.theme = TOWER.themes[k % TOWER.themes.length]; run.foes = F[(n - 1) % F.length]; run.boss = n % 10 ? null : TOWER.bosses[(k) % TOWER.bosses.length]; run.horde = TOWER.horde(n); run.waves = run.horde ? run.horde.waves.length : TOWER.waves(n); run.wave = 0; run.list = []; await travel('tower');
}
/** 층에 들어섰다 */
async function floorIn() {
  const h = G.hero, z = zone; zone.calm = 0; G.demon.taint(h.taint); hudTower(); if (run.floor === run.from && !run.picked) { run.picked = true; await headStart(); if (zone !== z || !run) return; }
  G.ui.towerFloor?.(run.floor, run.boss ? FOES[run.boss].name : ''); G.horde = !!run.horde; if (run.floor === run.from) murmur(DEMONS[h.cls].tower); hudTower(); G.after(1.3, () => { if (zone === z) nextWave(); }); }
/** 지금 겹칠 수 있는 은총. 흡수한 힘을 끼우지 않았으면 「열린 가슴」은 빠진다 */
const boonList = () => BOONS.filter(b => run.boons.filter(x => x.id === b.id).length < BOON_MAX && (b.id !== 'soul' || G.hero.equip.some(Boolean)));
function wearBoons() { const S = {}, h = G.hero; for (const x of run.boons) for (const k in x.fx) S[k] = (S[k] || 0) + x.fx[k]; h.boons = S; h.refresh(); }
/** 중간 층에서 시작하면 건너뛴 층의 은총을 모두 고르고 들어간다. 그 층에서 지난번에 고른 대로 미리 채워 준다(P.boons = { 시작 층: { id: 수 } }). 처음 시작하는 층이면 그 아래에서 가장 가까운 층의 것을 쓴다 */
async function headStart() {
  const h = G.hero, z = zone; while (picking) await nap(80); /* 밀린 특성을 고르는 중이면 그것부터 */ if (zone !== z || !run) return; const L = boonList(), n = Math.min(boonsAt(run.from), L.length * BOON_MAX); if (n < 1 || !G.ui.boonMany) return; const old = Object.entries(P.boons && typeof P.boons === 'object' ? P.boons : {}).filter(([k, v]) => +k > 0 && v && typeof v === 'object'), near = old.filter(([k]) => +k <= run.from).sort((a, b) => b[0] - a[0])[0]; G.mode = 'talk'; G.input.enabled = false; const got = await G.ui.boonMany(L, n, { floor: run.from, last: near?.[1] }); if (zone !== z || !run) return;
  const now = {}; P.boons = { ...Object.fromEntries(old), [run.from]: now }; for (const b of L) { const k = got?.[b.id] || 0; if (k) now[b.id] = k; for (let i = 0; i < k; i++) run.boons.push(b); } wearBoons(); h.hp = h.stats.maxHp; G.audio.play('equip'); save(); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0;
}
const hudTower = () => run && G.ui.towerHud?.({ floor: run.floor, best: Math.max(P.tower || 0, 0), left: G.foes.filter(f => !f.dead).length + (run.list?.length || 0), wave: run.wave, waves: run.waves });
function nextWave() {
  const h = G.hero, n = run.floor, lv = lvOf('tower'), spot = (d0, d1) => { for (let i = 0; i < 14; i++) { const p = G.level.near(0, 0, 1, 10.5); if (p && dist(p, h) > d0 && dist(p, h) < d1) return p; } return G.level.near(0, 0, 2, 9) || { x: 0, z: 0 }; }; run.wave++; zone.awaiting = false; if (run.wave === 1) zone.t0 = zone.t;
  if (run.boss) { const f = mods.foes.spawnFoe(run.boss, 0, 0, { level: lv, pack: 'boss', asleep: true }); zone.foe = null; zone.bossState = 2; f.wake(); G.audio.play('bossRoar'); G.shake(.8); G.ui.banner(f.name, f.title); G.ui.boss(f); hudTower(); return; }
  if (run.horde) { // 정예 떼: 차례표를 짜 두면 towerTick이 빈자리마다 채운다
    const w = run.horde.waves[run.wave - 1], last = run.wave === run.waves, L = Array.from({ length: w.n }, () => ({ aff: w.aff })); for (let i = 0; i < w.brute; i++) L.splice(2 + i * 4, 0, { type: 'brute' }); run.list.push(...L); run.next = 0; zone.spawning = .2;
    G.audio.play('skelRise'); G.audio.play(last ? 'bruteRoar' : 'growl'); G.shake(last ? .6 : .35); hudTower(); return;
  }
  const el = n > 20 && run.wave === run.waves && chance(.5), affs = Object.keys(AFFIXES).sort(() => Math.random() - .5), N = Math.min(16, 5 + Math.floor(n * .3)); G.audio.play('skelRise'); for (let i = 0; i < N; i++) G.after(i * .07, () => { if (zone.id !== 'tower' || !run) return; const p = spot(4.5, 16); mods.foes.spawnFoe(pick(run.foes), p.x, p.z, { level: lv, pack: 't' + run.wave, asleep: false, rise: true }); });
  if (el) for (let i = 0; i < 1 + Math.floor(n / 25); i++) { const p = spot(6, 16), t = pick(run.foes.filter(x => x !== 'bloater')); mods.foes.spawnFoe(t, p.x, p.z, { level: lv, pack: 't' + run.wave, asleep: false, elite: affs.slice(i, i + Math.min(3, 1 + Math.floor(n / 15))) }); } zone.spawning = N * .07 + .3;
}
/** 정예 떼 층의 한 마리. 잡몹보다 경험치를 조금만 주어 한 층의 몫을 다른 층과 맞춘다 */
function hordeFoe(q) {
  const h = G.hero, far = G.foes.filter(f => !f.dead && ['archer', 'cultist', 'lampman'].includes(f.type)).length, L = run.foes.filter(t => t !== 'bloater' && (far < 3 || !['archer', 'cultist', 'lampman'].includes(t))), affs = Object.keys(AFFIXES).sort(() => Math.random() - .5); let p = null; for (let i = 0; i < 14; i++) { p = G.level.near(0, 0, 3, 10.5); if (p && dist(p, h) > 5) break; } p ||= { x: 0, z: 0 };
  const f = mods.foes.spawnFoe(q.type || pick(L.length ? L : run.foes), p.x, p.z, { level: lvOf('tower'), pack: 't' + run.wave, asleep: false, rise: true, elite: q.aff ? affs.slice(0, q.aff) : [] }); f.horde = true; f.xpBase = xpOf(f) * .25; if (q.aff) { const H = run.horde; f.hp = f.maxHp = Math.round(f.maxHp * H.hp); f.shield = f.shieldMax = Math.round((f.shieldMax || 0) * H.hp); f.dmg *= H.dmg; }
}
/** 매 프레임: 다 잡았으면 다음 무리, 마지막이면 층 끝 */
function towerTick(dt) { if (zone.done || !run?.wave) return; if ((zone.spawning = (zone.spawning || 0) - dt) > 0) return; zone.hudT = (zone.hudT || 0) - dt; if (zone.hudT <= 0) { zone.hudT = .25; hudTower(); }
  if (run.horde) { const live = G.foes.filter(f => !f.dead).length; if (run.list.length) { if (live < run.horde.cap && (run.next -= dt) <= 0) { run.next = .16; hordeFoe(run.list.shift()); } return; } if (run.wave < run.waves && live <= 3 && !G.hero.dead) return nextWave(); }
  if (run.boss || zone.awaiting || G.foes.some(f => !f.dead)) return; if (run.wave < run.waves) { zone.awaiting = true; G.after(.9, () => { if (zone.id === 'tower' && run && !G.hero.dead) nextWave(); }); } else floorDone(); }
async function floorDone() {
  if (zone.done || !run) return; const here = zone, h = G.hero, n = run.floor, best = n > (P.tower || 0), T = Math.round((zone.t - (zone.t0 ?? zone.t)) * 10) / 10, old = P.towerT || 0, quick = !best && n === P.tower && T > 0 && T < (P.towerT || Infinity); zone.done = true; if (best) P.tower = n; if (best || quick) P.towerT = T; G.audio.play('questDone'); hudTower();
  const lv = Math.min(lvOf('tower'), 25 + 20 * P.maxDiff) /* 탑에서 다음 난이도를 건너뛸 장비는 안 나온다 */, q = { cls: h.cls, luck: 1 + n * .04 }, drop = (o = {}) => { run.loot++; const p = G.level.near(h.x, h.z, .8, 2.6) || h; dropItem(makeItem(lv + 1, { ...q, ...o }), p.x, p.z); }; if (run.boss) { drop({ rar: DROP.legend < 1 && chance(.6) ? 2 : 3 }); drop({ rar: 2, slot: 'weapon' }); drop({ rar: 2 }); } else if (n % 5 === 0) { drop({ rar: 2, slot: weakSlot(1) }); drop(); } else if (chance(.5)) drop(); dropGold(Math.round((12 + n * 5) * h.stats.gold), h.x, h.z); unlockExit(true); G.ui.toast(best && n > 1 ? tr`${n}층, 새 기록이에요` : quick ? old ? tr`${n}층 기록을 ${lap(T)}로 줄였어요` : tr`${n}층을 ${lap(T)}에 깼어요` : tr`${n}층을 비웠어요`, '#ffe08a'); save(); if (best || quick) sync(briefs()); await real(1.1); if (zone !== here || moving || h.dead) return;
  if (n % 5 === 0 && G.ui.boon) { const L = boonList().sort(() => Math.random() - .5).slice(0, 3); G.mode = 'talk'; G.input.enabled = false; const b = await G.ui.boon(L); if (zone !== here) return; if (b) { run.boons.push(b); wearBoons(); G.audio.play('equip'); } G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; }
}
/** 설정의 「탑에서 나가기」: 도전을 접고 야영지로. 최고 층은 층을 비울 때마다 이미 남겼다 */
async function leaveTower() {
  const h = G.hero; if (G.mode !== 'play' || h.dead || G.ui.blocking) return; run = null; h.boons = null; h.refresh(); G.ui.towerHud?.(null); await travel('camp');
}
async function towerOver() {
  const h = G.hero, r = run, from = r.floor; save(); const order = ranking(briefs()).filter(x => x.rank), mine = order.find(x => x.slot === slot); const go = await G.ui.towerEnd({ floor: from, best: P.tower || 0, isBest: r.best0 !== undefined && (P.tower || 0) > r.best0, kills: r.kills, time: Math.round(P.time - r.t0), loot: r.loot, boons: r.boons, lapT: P.towerT || 0, place: mine && { rank: mine.rank, of: order.length } }); run = null; h.boons = null; h.refresh(); G.ui.towerHud?.(null); save();
  if (go === 'again') return climb(r.from); if (go === 'title') { try { sessionStorage.setItem('abyss-go', 'chars'); } catch { /* 막힌 환경 */ } settled(() => location.reload()); return; } await travel('camp');
}

// ── 시련의 제단 ──
/** 이긴 보상: 희귀 장비 하나는 그냥, 전설 하나는 광고를 보고 */
const altar = createAltar({ zone: () => zone, spawn: (...a) => mods.foes.spawnFoe(...a), objective, busy: bossBusy, prize: t => { const s = Math.sin(t.yaw || 0), c = Math.cos(t.yaw || 0), p = G.level.near(t.x + s * 1.6, t.z + c * 1.6, 0, 1.2) || G.hero; dropItem(makeItem(zone.lv + 1, { cls: G.hero.cls, luck: DIFFS[P.diff].loot, rar: 2, slot: weakSlot(1) }), p.x, p.z); (P.flags.spent ||= {})[zone.id] = 1; save(); gift('altarchest', t.x + s * 1.2, t.z + c * 1.2, true); } });

// ── 조작 연습 ──
const tutorial = createTutorial({ ended: () => { if (P) { delete P.flags.tut; objective(); save(); } }, gate: () => zone?.id === 'camp' && !P.done.grave && nextArea() === 'grave' ? G.level.things.find(t => t.type === 'exit') : null });
G.on('practice', () => { if (zone?.id === 'camp' && G.mode === 'play') tutorial.start(true); });

// ── 성장 ──
G.on('kill', f => {
  const h = G.hero; if (!zone || !h) return; zone.kills++; if (run) run.kills++; if (h.boons?.leech) healHero(h.stats.maxHp * h.boons.leech, true); if (f.summoned) { if (chance(.12)) dropOrb(f.x, f.z); gainXp(f, .25); return; }
  gainXp(f, 1); if (run) { if (chance(.06)) rollLoot(f, Math.min(f.level, 25 + 20 * P.maxDiff), 1); else if (chance(.12)) dropOrb(f.x, f.z); } else rollLoot(f, f.level, DIFFS[P.diff].loot); if (f.boss) bossDown(f);
});
function gainXp(f, k) { const h = G.hero; if (h.level >= MAX_LEVEL + DIFFS[P.diff].lv) return; const gap = f.level - h.level, m = clamp(1 + gap * .12, .25, 1.4), x = (f.xpBase ?? xpOf(f)) * SCALE.xp(f.level) * (f.elite?.length ? 3.5 : 1) * m * k; h.xp += Math.round(x); while (h.xp >= h.xpNeed && h.level < MAX_LEVEL + DIFFS[P.diff].lv) { h.xp -= h.xpNeed; h.level++; h.xpNeed = SCALE.need(h.level); levelUp(); } }

/** 가는 곳 안내 */ const toward = w => KO ? ro(w) : tr`${w}로`;
const xpOf = f => FOES[f.type].xp;
function levelUp() { const h = G.hero; h.owed = (h.owed || 0) + 1; h.refresh(); if (!h.dead) h.hp = h.stats.maxHp; h.res = h.maxRes; G.audio.play('levelup'); G.fx.burst('levelup', h.x, .2, h.z); G.fx.decal('ring', h.x, h.z, { size: 5, color: '#ffe08a', life: 1 }); G.fx.light(h.x, 2, h.z, { color: '#ffdf8a', intensity: 40, dist: 10, life: .9 }); G.ui.banner(tr`레벨 ${h.level}`, tr`${iga(DEMONS[h.cls].name)} 거래를 청한다`); G.demon.rise('level'); save(); }
let picking = false;
async function talents() { const h = G.hero; if (picking || !h.owed) return; const offer = talentOffer(h); if (!offer.length) { h.owed = 0; return; } picking = true; G.mode = 'talk'; G.input.enabled = false; const t = await G.ui.talents(offer); h.owed--; if (t) { h.talents[t.id] = (h.talents[t.id] || 0) + 1; h.refresh(); G.ui.toast(tr`특성: ${t.name}`, CLASSES[h.cls].color); } G.audio.play('equip'); G.ui.refresh(); G.mode = 'play'; G.input.enabled = true; G.input.queue.length = 0; picking = false; save(); }
G.pickup = it => { const h = G.hero; if (h.bag.length >= 24) { if ((G.fullT || 0) < G.real) { G.fullT = G.real + 3; G.ui.toast(tr('가방이 가득 찼어요'), '#ff8a6a'); } return false; } h.bag.push(it); G.audio.play('item', { vol: .7 }); if (!h.gear[it.slot]) { equip(it); G.ui.toast(tr`${it.name} 착용`, '#c9f5b0'); } else if (power(it) > power(h.gear[it.slot]) * 1.05) G.ui.toast(tr`더 강한 장비: ${it.name}`, '#c9f5b0'); G.ui.refresh(); return true; };
function equip(it) { const h = G.hero, i = h.bag.indexOf(it); if (i < 0) return; const old = h.gear[it.slot]; h.gear[it.slot] = it; it.fresh = false; if (old) h.bag[i] = old; else h.bag.splice(i, 1); h.refresh(); G.audio.play('equip'); }
function sell(it) { const h = G.hero, i = h.bag.indexOf(it); if (i < 0) return 0; h.bag.splice(i, 1); const g = sellPrice(it); h.gold += g; return g; }
function wire() {
  G.on('equip', it => { equip(it); G.ui.refresh(); save(); });
  G.on('sell', it => { const g = sell(it); if (g) { G.audio.play('coin'); G.ui.refresh(); save(); } });
  G.on('lang', l => { save(); settled(() => setLang(l)); });
  G.on('sellAll', () => { let s = 0; for (const it of [...G.hero.bag]) if (it.rar < 2 && !(G.hero.gear[it.slot] && power(it) > power(G.hero.gear[it.slot]))) s += sell(it); if (s) { G.audio.play('coin'); G.ui.toast(tr`골드 +${s}`, '#ffd84a'); } G.ui.refresh(); save(); });
  G.on('reroll', ({ it, i }) => { const h = G.hero, c = REROLL.cost(it.ilvl, it.re || 0); if (it.pick || !it.aff[i] || h.gold < c) { G.audio.play('close'); return; } h.gold -= c; reroll(it, i); G.audio.play('hammer'); G.ui.refresh(); save(); });
  G.on('repick', ({ it, n }) => { if (!it.pick) return; repick(it, n); G.hero.refresh(); G.audio.play(n ? 'equip' : 'click'); G.ui.refresh(); save(); });
  G.on('upgrade', it => { const h = G.hero, c = UPGRADE.cost(it.ilvl, it.up); if (it.up >= UPGRADE.maxOf(it) || h.gold < c) { G.audio.play('close'); return; } h.gold -= c; it.up++; h.refresh(); G.audio.play('hammer'); G.ui.refresh(); if (zone?.id === 'camp') objective(); save(); });
  G.on('setting', ({ key, value }) => { if (key === 'music' || key === 'sfx') G.audio.set({ [key]: value }); else if (key === 'quality') G.gfx.setQuality(value); else if (key === 'shake') G.noShake = !value; else if (key === 'reset') { P = null; G.hero = null; wipe(slot).then(() => location.reload()); } else if (key === 'title') location.reload(); });
  G.on('travelCamp', () => { if (!zone || moving) return; if (zone.id === 'tower') return leaveTower(); if (bossBusy() || G.hero.dead) { G.ui.toast(tr('지금은 돌아갈 수 없어요'), '#ff8a6a'); return; } if (G.mode === 'play' && zone.id !== 'camp' && !G.ui.blocking) travel('camp'); });
  G.on('quit', () => { save(); P = null; try { sessionStorage.setItem('abyss-go', 'chars'); } catch { /* 막힌 환경 */ } settled(() => location.reload()); });
  G.on('souls', () => save());
  G.on('cast', i => { if (i === 4) G.demon.rise('ult'); });
  G.on('perfect', () => { G.input.vibrate?.(30); G.audio.muffle?.(true); clearTimeout(wire.m); wire.m = setTimeout(() => G.audio.muffle?.(false), 600); });
  G.on('heroHurt', k => { G.gfx.hurt(clamp(.35 + k * 2, 0, 1)); G.input.vibrate?.(k > .15 ? 60 : 25); });
  G.on('heroDead', async () => { const h = G.hero, here = zone; if (!run) P.deaths++; G.slowmo(.25, 1.2); G.audio.music(null, .8); G.audio.play('die'); const lost = Math.floor(h.gold * .1); await real(2.2); if (zone !== here || moving) return; if (here.bossState === 3 && (here.settling || run)) { h.revive(); return; } /* 보스와 함께 쓰러졌으면 이긴 것으로 친다 */ G.ui.closeAll(); G.ui.boss(null); G.mode = 'talk'; G.input.enabled = false; if (run) return towerOver(); const how = await G.ui.death({ by: h.hurtBy || tr('어둠'), gold: lost, tip: forge(AREAS[here.id].ch) && h.gold - lost >= UPGRADE.cost(h.gear.weapon.ilvl, h.gear.weapon.up), ad: here.rose ? null : (offer, yes, no) => { asking = null; reward('revive', { offer, yes, no }); } }); if (how === 'ad' && zone === here && !moving) return rise(); h.gold -= lost; await travel(zone.id); });
  G.on('bossPhase', f => { const t = BOSS[f.type].say?.[f.phase] ?? { ringer: ['', '', tr('심장이 든 쇠우리가 떨어진다'), tr('바르낙이 모르반을 찢고 나오려 한다')], digger: ['', '', tr('그롬의 뱃속에서 묻힌 자들이 기어 나온다')] }[f.type]?.[f.phase]; if (t) G.ui.toast(t, '#ff8a6a'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); last = 0; }); addEventListener('pagehide', save);
}

// ── 루프 ──
let last = 0, uiT = 0, flowT = 0, saveT = 0, gray = 0, hurtV = 0, promptT = null, zoom = 1, battle = false;
function loop(t) { if (!TEST || !G.halt) requestAnimationFrame(loop); const dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t; try { step(dt); } catch (e) { if (!loop.err) { loop.err = 1; console.error(e); } } }
function step(rdt, render = true) {
  G.real += rdt; let dt = rdt; if (G.stopT > 0) { G.stopT -= rdt; dt = rdt * .04; } else if (G.slowT > 0) { G.slowT -= rdt; dt = rdt * G.slowK; }
  if (G.noShake) G.shakeAmt = 0;
  if (G.mode === 'select' && preview) { G.time += dt; G.runTimers(dt); drawPreview(dt); G.fx.update(dt); G.demon.update(rdt); if (render) G.gfx.render(rdt); G.ui.update(rdt); return; }
  if (!G.level || !G.hero || G.mode === 'load') { if (booted && render && G.mode === 'load' && G.hero) G.gfx.render(rdt); G.ui.update(rdt); return; }
  const menu = G.ui.blocking, sim = (G.mode === 'play' || G.mode === 'cut') && !menu; if (!sim) dt = 0; G.dt = dt;
  if (sim) { const n = dt > .026 ? 2 : 1; for (let i = 0; i < n; i++) { G.time += dt / n; if (G.level && G.mode !== 'load') world(dt / n); else return; } }
  else { G.hero.rig.update(0, G.hero); idle(rdt); }
  const h = G.hero; G.gfx.hero(h.x, h.z); zoom += ((h.camZoom || 1) * (zone.cam ? .85 : 1) - zoom) * Math.min(1, rdt * 3.5); if (zone.cam) { zone.cam.k = Math.min(1, zone.cam.k + rdt * 1.2); const k = zone.cam.k * zone.cam.k * (3 - 2 * zone.cam.k) * .72; G.gfx.follow(h.x + (zone.cam.x - h.x) * k, h.z + (zone.cam.z - h.z) * k, rdt, { zoom: 1 / zoom }); } else { const a = G.input.aiming, c = h.focus || h; G.gfx.follow(c.x + (a && !a.cancel ? Math.sin(a.yaw) * a.k * 2 : 0), c.z + (a && !a.cancel ? Math.cos(a.yaw) * a.k * 2 : 0), rdt, { zoom: 1 / zoom }); }
  gray += ((h.dead ? .85 : 0) - gray) * Math.min(1, rdt * 3); G.gfx.gray(gray); G.fx.update(dt); G.demon.update(sim ? dt : rdt); if (render) G.gfx.render(rdt); G.ui.update(rdt);
}
function idle(rdt) { for (const n of zone.npcs) n.rig.update(rdt, { x: n.t.x, z: n.t.z, y: n.t.y || 0, yaw: n.yaw }); }
function world(dt) {
  const h = G.hero; zone.t += dt; P.time += dt; flowT -= dt; if (flowT <= 0) { flowT = .22; G.level.updateFlow(h.x, h.z); G.level.reveal(h.x, h.z, 9); if (zone.id !== 'camp') spawnPacks(); }
  h.update(dt); if (!G.level || moving) return; mods.foes.updateFoes(dt); updateLoot(dt); G.level.update(dt); mods.model.updateGhosts(dt); idle(dt); G.runTimers(dt); if (moving) return; if (zone.trial) altar.tick(dt); tutorial.tick(dt, zone.calm);
  for (let i = G.input.queue.length - 1; i >= 0; i--) if (G.input.queue[i].type === 'use') { G.input.queue.splice(i, 1); if (promptT && G.mode === 'play' && !h.dead) { const t = promptT; G.ui.prompt(null); promptT = null; use(t); return; } }
  // 상호작용 안내
  let best = null, bd = 9; if (G.mode === 'play' && !h.dead) for (const t of G.level.things) { if (t.used || t.type === 'urn' || t.type === 'seal' || t.type === 'bell' || t.type === 'gate' || t.hidden) continue; const d = Math.hypot(t.x - h.x, t.z - h.z) - (t.r || .5); if (d < 1.5 && d < bd) { bd = d; best = t; } }
  if (best !== promptT) { promptT = best; if (best?.type === 'adchest' && best !== asking) best.ask?.(); G.ui.prompt(best ? { npc: `${best.label || tr('이야기')}`, chest: tr('상자 열기'), bigchest: tr('큰 상자 열기'), adchest: tr('광고 보고 전설 얻기'), board: tr('랭킹 보기'), shrine: best.spent ? tr('꺼진 제단') : tr('시련 시작하기'), exit: best.type === 'exit' && !zone.exitOpen ? tr('문 살펴보기') : zone.id === 'tower' ? tr`${run?.floor + 1}층으로` : zone.id === 'camp' ? toward(AREAS[nextArea()].name) : toward(AREAS[AREAS[zone.id].next].name), tower: tr('무한의 탑'), waystone: tr('지도석'), anvil: tr('장비 강화') }[best.type] || best.label : null); }
  // 전투 분위기
  let near = 0; for (const f of G.foes) if (!f.dead && f.awake && !f.prop && Math.hypot(f.x - h.x, f.z - h.z) < 14) near++;
  zone.calm = near ? 0 : zone.calm + dt; if (zone.id !== 'camp' && zone.id !== 'tower' && !AREAS[zone.id].arena && zone.bossState !== 1 && zone.bossState !== 2 && !zone.settling) { if (near >= 3 && !battle) { battle = true; G.audio.music(AREAS[zone.id].music + 'fight', 1); } else if (battle && zone.calm > 4) { battle = false; G.audio.music(AREAS[zone.id].music, 3); } } else battle = false;
  if (h.owed && !zone.trial && zone.calm > .9 && !h.dead && G.mode === 'play' && zone.bossState !== 1 && !zone.settling) talents(); if (zone.id === 'tower') towerTick(dt); if (moving) return;
  if (zone.foe && !zone.trial && !zone.bossState && !h.dead && G.mode === 'play' && inArena(zone.foe, h)) bossIntro(zone.foe);
  saveT += dt; if (saveT > 20) { saveT = 0; save(); }
}

G.travel = travel;
if (TEST) { Object.defineProperty(self, 'zone', { get: () => zone }); Object.defineProperty(self, 'P', { get: () => P }); Object.defineProperty(self, 'run', { get: () => run }); }
if (TEST) Object.assign(self, { G, tutorial, settings, step, travel, begin, climb, briefs, wipe, setSlot: i => { slot = i; }, save, use, dropItem, makeItem, READY: () => booted });
const hot = self.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
