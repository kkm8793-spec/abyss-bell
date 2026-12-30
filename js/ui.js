// UI 입구: 규약의 ui.* 를 모아 내보낸다. 각 화면은 ui-*.js에 나뉘어 있다.
import { KO, tr } from './lang.js';
import { G } from './core.js';
import { CLASSES, DIFFS } from './data.js';
import { el, skin } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { dropTitle, fail, mountTitle, restTitle, setLoading } from './ui-title.js';
import { getControls } from './ui-controls.js';
import { createFloat } from './ui-float.js';
import { createHud } from './ui-hud.js';
import { createSheets, snd } from './ui-sheets.js';
import { createMenus } from './ui-menus.js';
import { createSkillTip } from './ui-skills.js';
import { createSouls } from './ui-souls.js';
import { createStory } from './ui-story.js';
import { createChars, lastOf, where } from './ui-chars.js';
import { createTower } from './ui-tower.js';
import { createRank, titleRank } from './ui-rank.js';
import { createMove } from './ui-move.js';
import { createCoach } from './ui-coach.js';
import { createNick } from './ui-nick.js';
import { portal } from './box.js';
import { whoami } from './rank.js';
import { demonOf, voice } from './ui-voice.js';
import { emitSettings, setSetting, settings } from './ui-settings.js';

export function createUI(root) {
  skin(); mountTitle(root); const C = getControls(), sheets = createSheets(root), power = createSouls(sheets), menus = createMenus(sheets, power.leaf), story = createStory(sheets), float = createFloat(); let titleOn = true, ready = false, told = false, hudOn = false, area = false;
  const may = () => hudOn && !sheets.count && G.input?.enabled !== false && G.mode !== 'load', hud = createHud({ map: () => may() && menus.map(), bag: () => may() && menus.inventory(), set: () => may() && menus.settings() }), nick = createNick(sheets), rank = createRank(sheets, nick), move = createMove(sheets), picker = createChars(sheets, rank), tower = createTower(sheets, hud);
  let gone = 0; /** 첫 화면을 치운다. keep이면 뒤로 돌아올 때를 위해 쉬게만 한다 */ const hideTitle = keep => { titleOn = false; clearTimeout(gone); mountTitle(root).box.classList.add('out'); gone = setTimeout(() => keep ? restTitle(true) : dropTitle(), 750); }, freeTitle = () => { if (!titleOn) { clearTimeout(gone); gone = setTimeout(dropTitle, 750); } }, /** 첫 화면을 거치지 않고 바로 열릴 때(캐릭터 선택으로 나왔을 때) */ cover = () => { if (!told) { told = true; emitSettings(); } if (titleOn) hideTitle(true); };
  const going = el('div.going', null, el('span', { svg: svg('heart') }), el('p')); root.prepend(float.el, C.el, hud.el); root.append(going); hud.show(false); const wh = el('div.whisper', { 'aria-live': 'polite' }); hud.el.append(wh); let wT = 0;
  const tip = createSkillTip(C, root, may), coach = createCoach(hud, C);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const s = sheets.top, c = e.code;
    if (s) { if (e.repeat) return; if (typeof s.key === 'function') { if (['Space', 'Enter'].includes(c) && document.activeElement?.closest?.('.sheet button')) return; if (c === 'Space') e.preventDefault(); s.key(c); } else if (c === 'Escape' || c === s.key) { e.preventDefault(); if (!s.sticky) s.close(); } return; }
    if (e.repeat || !may()) return; if (c === 'KeyI' || c === 'Tab') { e.preventDefault(); menus.inventory(); } else if (c === 'KeyK') menus.inventory('tal'); else if (c === 'KeyM') menus.map(); else if (c === 'Escape') menus.settings();
  });
  // 준비하다 멈추면 로딩 줄에 매달려 있지 않고 이유를 보여 준다
  addEventListener('unhandledrejection', e => { if (!titleOn || ready) return; const m = String(e.reason?.message || e.reason || ''); fail(/webgl/i.test(m) ? tr('이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 보세요') : /import|fetch|module|load/i.test(m) ? undefined : tr('게임을 준비하다 문제가 생겼어요. 다시 불러와 보세요')); });
  // 메뉴 크기가 바뀌면(회전) 다시 그린다
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => sheets.find('map')?.draw?.(), 150); }); setTimeout(emitSettings, 0);

  const ui = {
    loading(k, text) { if (k >= 1) ready = true; if (titleOn) setLoading(k, text); },
    /** 첫 화면 → { go:'move' } | { go:'nick' } | { go:'continue', slot } | { go:'chars' } | { go:'tower' } | { go:'new' } */
    title({ slots = [], last } = {}) {
      titleOn = true; clearTimeout(gone); const p = mountTitle(root), hot = lastOf(slots, last); restTitle(false); p.box.classList.remove('out'); told = true; emitSettings(); return new Promise(ok => {
        const end = r => { removeEventListener('keydown', key); if (!titleOn) return; snd('click'); hideTitle(r.go !== 'continue'); ok(r); }, main = () => end(hot ? { go: 'continue', slot: hot.slot } : { go: 'new' }), key = e => { if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') main(); };
        p.rank.replaceChildren(titleRank(slots, () => end({ go: 'rank' }))); p.menu.replaceChildren(...(hot ? [el('button.plaque.wax', { tap: main }, tr('이어하기'), el('span.t-info', { text: tr`${whoami().nick ? whoami().nick + ', ' : ''}${CLASSES[hot.cls]?.name}, 레벨 ${hot.level}, ${whoami().nick || !KO ? where(hot).split(', ').pop() : where(hot)}${hot.diff ? `, ${DIFFS[hot.diff]?.name}` : ''}` })), el('div.t-row', null, el('button.plaque.iron', { tap: () => end({ go: 'chars' }) }, tr('캐릭터')), el('button.plaque.iron', { 'aria-label': tr('무한의 탑'), tap: () => end({ go: 'tower' }) }, KO ? tr('무한의 탑') : tr('탑')), el('button.plaque.iron', { 'aria-label': whoami().nick ? tr('닉네임 바꾸기') : tr('닉네임 정하기'), tap: () => end({ go: 'nick' }) }, tr('닉네임')))] : [el('button.plaque.wax', { tap: main }, tr('모험 시작하기')), portal ? '' : el('button.plaque.iron.small', { tap: () => end({ go: 'move' }) }, tr('캐릭터 가져오기'))])); addEventListener('keydown', key); p.box.classList.add('ready');
      });
    },
    /** 캐릭터 화면. del(slot)은 지운 뒤의 새 slots를 돌려준다 */
    chars: (o = {}) => (cover(), picker.chars(o)).then(r => { if (r.act === 'play') freeTitle(); return r; }), classSelect: cb => (cover(), story.classSelect(cb)).then(c => { if (c) freeTitle(); return c; }),
    towerHud: tower.towerHud, towerFloor: tower.towerFloor, boon: tower.boon, boonMany: tower.boonMany, /** 랭킹 rank(slots, 지금 칸, { net }) */ rank, /** 첫 화면에서 연 랭킹. 닫으면 끝난다 */ rankPage: (slots, last) => (cover(), new Promise(ok => rank(slots, last, { net: true, done: ok }))), /** 닉네임 정하기 nick({ slots, first }) → 닉네임이나 null */ nick: o => (cover(), nick(o)), /** 저장 옮기기 → 가져온 것이 있으면 true */ move: o => (cover(), move(o)), towerEnd: tower.towerEnd,
    dialog: story.dialog, talents: story.talents, absorb: power.absorb, souls: power.souls, death: story.death, ending: story.ending,
    /** 몸속 악마의 속삭임. 싸움을 멈추지 않는다. 새 말이 오면 앞의 말을 밀어낸다 */
    whisper(text) { if (!text) return; const D = demonOf(), e = el('div.wh', { style: { '--ac': D.color } }, el('span.wh-ic', { svg: svg(D.icon) }), el('p', null, voice(text))); clearTimeout(wT); for (const o of [...wh.children]) { o.classList.add('out'); setTimeout(() => o.remove(), 260); } wh.append(e); wT = setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 700); }, 3000 + Math.min(2400, text.length * 40)); },
    showHud(on) { hudOn = !!on; if (hudOn && !told) { told = true; emitSettings(); } if (hudOn) titleOn ? hideTitle() : freeTitle(); hud.show(hudOn); if (!on) { tip.hide(); float.clear(); clearTimeout(wT); wh.replaceChildren(); } },
    /** 매 프레임. dt는 실제 시간(초) */
    update(dt) { const load = G.mode === 'load' && !titleOn; if (load !== area) { area = load; going.classList.toggle('on', load); going.lastChild.textContent = load ? tower.climbing ? tr('위로 올라가는 중') : tr('아래로 내려가는 중') : ''; } if (!hudOn) return; hud.update(dt); float.draw(dt); tip.tick(); coach.update(); },
    /** 조작 연습과 첫 안내의 글상자(ui-coach.js) */ coach,
    number: float.number, banner: hud.banner, toast: hud.toast, objective: hud.objective, boss: hud.boss, prompt: hud.prompt, loot: float.loot,
    inventory: menus.inventory, smith: menus.smith, map: menus.map, settings: menus.settings, waystone: menus.waystone,
    refresh: () => sheets.refresh(), get blocking() { return sheets.count > 0 || titleOn; },
    /** 덧붙임 */ options: settings, setSetting, emitSettings, closeAll: f => sheets.closeAll(f), deny: hud.deny, get sheet() { return sheets.top?.id || null; },
  }; return ui;
}
