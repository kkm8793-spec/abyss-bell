// UI 입구: 규약의 ui.* 를 모아 내보낸다. 각 화면은 ui-*.js에 나뉘어 있다.
import { G } from './core.js';
import { AREAS } from './data.js';
import { el, skin } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { dropTitle, fail, mountTitle, setLoading } from './ui-title.js';
import { getControls } from './ui-controls.js';
import { createFloat } from './ui-float.js';
import { createHud } from './ui-hud.js';
import { createSheets, snd } from './ui-sheets.js';
import { createMenus } from './ui-menus.js';
import { createSouls } from './ui-souls.js';
import { createStory } from './ui-story.js';
import { demonOf, voice } from './ui-voice.js';
import { emitSettings, setSetting, settings } from './ui-settings.js';

export function createUI(root) {
  skin(); mountTitle(root); const C = getControls(), sheets = createSheets(root), power = createSouls(sheets), menus = createMenus(sheets, power.leaf), story = createStory(sheets), float = createFloat(); let titleOn = true, ready = false, told = false, hudOn = false, area = false;
  const may = () => hudOn && !sheets.count && G.input?.enabled !== false && G.mode !== 'load', hud = createHud({ map: () => may() && menus.map(), bag: () => may() && menus.inventory(), set: () => may() && menus.settings() });
  const going = el('div.going', null, el('span', { svg: svg('heart') }), el('p')); root.prepend(float.el, C.el, hud.el); root.append(going); hud.show(false); const wh = el('div.whisper', { 'aria-live': 'polite' }); hud.el.append(wh); let wT = 0;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const s = sheets.top, c = e.code;
    if (s) { if (e.repeat) return; if (typeof s.key === 'function') { if (['Space', 'Enter'].includes(c) && document.activeElement?.closest?.('.sheet button')) return; if (c === 'Space') e.preventDefault(); s.key(c); } else if (c === 'Escape' || c === s.key) { e.preventDefault(); if (!s.sticky) s.close(); } return; }
    if (e.repeat || !may()) return; if (c === 'KeyI' || c === 'Tab') { e.preventDefault(); menus.inventory(); } else if (c === 'KeyM') menus.map(); else if (c === 'Escape') menus.settings();
  });
  // 준비하다 멈추면 로딩 줄에 매달려 있지 않고 이유를 보여 준다
  addEventListener('unhandledrejection', e => { if (!titleOn || ready) return; const m = String(e.reason?.message || e.reason || ''); fail(/webgl/i.test(m) ? '이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 보세요' : /import|fetch|module|load/i.test(m) ? undefined : '게임을 준비하다 문제가 생겼어요. 다시 불러와 보세요'); });
  // 메뉴 크기가 바뀌면(회전) 다시 그린다
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => sheets.find('map')?.draw?.(), 150); }); setTimeout(emitSettings, 0);

  const ui = {
    loading(k, text) { if (k >= 1) ready = true; if (titleOn) setLoading(k, text); },
    /** 첫 화면. 저장이 있는데 새로 시작하면 한 번 더 묻는다 */
    title({ hasSave = false, saveInfo = '' } = {}) {
      titleOn = true; const p = mountTitle(root); told = true; emitSettings(); return new Promise(ok => {
        const end = r => { titleOn = false; snd('click'); p.box.classList.add('out'); setTimeout(dropTitle, 750); removeEventListener('keydown', key); ok(r); }, fresh = () => p.menu.replaceChildren(el('div.t-ask', null, el('p', { text: '저장된 모험이 지워져요. 새로 시작할까요?' }), el('div.t-row', null, el('button.plaque.wax', { tap: () => end('new') }, '새로 시작'), el('button.plaque.iron', { tap: () => { snd('click'); menu(); } }, '돌아가기')))), info = typeof saveInfo === 'string' ? saveInfo.replaceAll(' · ', ', ') : saveInfo ? [saveInfo.name, saveInfo.level && '레벨 ' + saveInfo.level, AREAS[saveInfo.area]?.name].filter(Boolean).join(', ') : '';
        const menu = () => p.menu.replaceChildren(...(hasSave ? [el('button.plaque.wax', { tap: () => end('continue') }, '이어하기', info ? el('span.t-info', { text: info }) : ''), el('button.t-quiet', { tap: () => { snd('click'); fresh(); } }, '새로 시작')] : [el('button.plaque.wax', { tap: () => end('new') }, '모험 시작하기')])), key = e => { if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') end(hasSave ? 'continue' : 'new'); }; menu(); addEventListener('keydown', key); p.box.classList.add('ready');
      });
    },
    classSelect: story.classSelect, dialog: story.dialog, talents: story.talents, absorb: power.absorb, souls: power.souls, death: story.death, ending: story.ending,
    /** 몸속 악마의 속삭임. 싸움을 멈추지 않는다. 새 말이 오면 앞의 말을 밀어낸다 */
    whisper(text) { if (!text) return; const D = demonOf(), e = el('div.wh', { style: { '--ac': D.color } }, el('span.wh-ic', { svg: svg(D.icon) }), el('p', null, voice(text))); clearTimeout(wT); for (const o of [...wh.children]) { o.classList.add('out'); setTimeout(() => o.remove(), 260); } wh.append(e); wT = setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 700); }, 3000 + Math.min(1400, text.length * 40)); },
    showHud(on) { hudOn = !!on; if (hudOn && !told) { told = true; emitSettings(); } if (hudOn && titleOn) { titleOn = false; mountTitle(root).box.classList.add('out'); setTimeout(dropTitle, 750); } hud.show(hudOn); if (!on) { float.clear(); clearTimeout(wT); wh.replaceChildren(); } },
    /** 매 프레임. dt는 실제 시간(초) */
    update(dt) { const load = G.mode === 'load' && !titleOn; if (load !== area) { area = load; going.classList.toggle('on', load); going.lastChild.textContent = load ? '아래로 내려가는 중' : ''; } if (!hudOn) return; hud.update(dt); float.draw(dt); },
    number: float.number, banner: hud.banner, toast: hud.toast, objective: hud.objective, boss: hud.boss, prompt: hud.prompt, loot: float.loot,
    inventory: menus.inventory, smith: menus.smith, map: menus.map, settings: menus.settings, waystone: menus.waystone,
    refresh: () => sheets.refresh(), get blocking() { return sheets.count > 0 || titleOn; },
    /** 덧붙임 */ options: settings, setSetting, emitSettings, closeAll: f => sheets.closeAll(f), deny: hud.deny, get sheet() { return sheets.top?.id || null; },
  }; return ui;
}
