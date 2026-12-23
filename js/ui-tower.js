// 무한의 탑: 전투 중 층 표시, 새 층 배너, 은총 고르기, 도전이 끝난 화면
import { CLASSES } from './data.js';
import { G } from './core.js';
import { REDUCED, el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { span } from './ui-chars.js';
import { snd } from './ui-sheets.js';
import { demonOf } from './ui-voice.js';

/** 이번 열 층: 지나온 층은 차 있고, 지금 층은 크게, 5층은 정예, 10층은 보스 */
function rungs(floor) { const a = Math.floor((floor - 1) / 10) * 10; return el('div.tw-r', { role: 'img', 'aria-label': `${a + 10}층까지 ${a + 10 - floor}층` }, el('span', { text: String(a + 1) }), Array.from({ length: 10 }, (_, i) => { const n = a + 1 + i; return el('i' + (n < floor ? '.on' : n === floor ? '.now' : '') + (n % 10 === 0 ? '.bs' : n % 5 === 0 ? '.elite' : ''), n % 10 === 0 ? { svg: svg('skull') } : null); }), el('span', { text: String(a + 10) })); }

export function createTower(sheets, hud) {
  const num = el('b'), foes = el('span.tw-f'), pips = el('span.tw-w'), best = el('span.tw-b'), box = el('div.tower', { 'aria-live': 'off' }, el('div.tw-n', null, num, el('span', { text: '층' })), el('div.tw-s', null, el('div', null, foes, pips), best)); hud.el.append(box); let was = '', now = null, bT = 0;
  /** 여러 번 불러도 값이 바뀔 때만 다시 그린다 */
  function towerHud(o) {
    now = o || null; hud.el.classList.toggle('climb', !!o); if (!o) { was = ''; return; } const { floor = 1, best: top = 0, left = 0, wave = 0, waves = 1 } = o, k = [floor, top, left, wave, waves].join(); if (k === was) return; was = k;
    num.textContent = floor; foes.textContent = left > 0 ? `남은 적 ${left}` : wave > 0 && wave >= waves ? '모두 쓰러뜨렸다' : '적이 다가온다'; pips.replaceChildren(...(waves > 1 ? Array.from({ length: waves }, (_, i) => el('i' + (i < wave ? '.on' : ''))) : [])); pips.setAttribute('aria-label', `${waves}무리 가운데 ${wave}번째`); best.textContent = floor > top && top > 0 ? '새 기록' : top > 0 ? `최고 ${top}층` : '첫 도전'; best.classList.toggle('new', floor > top && top > 0);
  }
  const roll = el('div.twb', { 'aria-live': 'polite' }); hud.el.append(roll);
  /** 새 층: 아래층 숫자가 밀려 내려가고 새 숫자가 위에서 내려온다 */
  function towerFloor(n, sub) {
    clearTimeout(bT); roll.className = 'twb'; void roll.offsetWidth; roll.replaceChildren(el('div.twb-n', { 'aria-label': `${n}층` }, el('div.twb-v', { 'aria-hidden': 'true' }, el('b.old', { text: n > 1 ? String(n - 1) : '' }), el('b.cur', { text: String(n) })), el('span', { text: '층', 'aria-hidden': 'true' })), rungs(n), sub ? el('p', { text: sub }) : ''); roll.classList.add('on'); if (n % 10 === 0) roll.classList.add('boss-in'); bT = setTimeout(() => roll.classList.remove('on'), 2600);
  }
  // ── 은총 ──
  /** 한 번 눌러 고르고, 다시 누르거나 아래 버튼으로 받는다. 레벨업 화면과 같은 규칙 */
  function boon(list) {
    if (!list?.length) return Promise.resolve(null); snd('open'); return new Promise(ok => {
      const s = sheets.open('boon', { cls: 'talent boon', label: '은총 고르기', bare: true, sticky: true, noscroll: true }), t0 = performance.now(); let sel = null, over = false;
      const take = () => { if (!sel || over) return; over = true; snd('equip'); cards[list.indexOf(sel)].classList.add('taken'); setTimeout(() => { s.close(true); ok(sel); }, REDUCED ? 0 : 340); }, btn = el('button.plaque.wax.wide', { disabled: true, tap: take }, '하나를 고르세요');
      const cards = list.map(b => el('button.card', { 'aria-label': `${b.name}. ${b.desc}`, 'data-boon': b.id, tap: () => { if (performance.now() - t0 < 450 || over) return; if (sel === b) return take(); sel = b; snd('click'); cards.forEach((c, i) => { c.classList.toggle('on', list[i] === b); c.classList.toggle('dimmed', list[i] !== b); }); btn.disabled = false; btn.textContent = `${b.name}, 받는다`; } }, el('span.cd-ic.com', { svg: svg(b.icon) }), el('div.cd-t', null, el('b', { text: b.name }), el('p', { text: b.desc }))));
      s.body.append(el('div.tl-head', null, el('span.sigil', { svg: svg('tower') }), el('small', { text: now ? `${now.floor}층을 넘었다` : '탑의 은총' }), el('h2', { text: '은총을 고른다' }), el('p', { text: '이번 도전이 끝날 때까지 이어진다.' })), el('div.cards', null, cards), btn); s.key = c => { const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[c]; if (n !== undefined) cards[n]?.click(); else if (c === 'Enter') take(); };
    });
  }
  // ── 도전 끝 ──
  /** loot: 얻은 장비 수(또는 배열), boons: 고른 은총 배열 → 'again' | 'camp' | 'title' */
  function towerEnd({ floor = 1, best: top = floor, isBest = false, kills = 0, time = 0, loot, boons = [] } = {}) {
    return new Promise(ok => {
      const s = sheets.open('towerend', { cls: 'towerend' + (isBest ? ' best' : ''), label: '탑 도전 끝', bare: true, sticky: true, noscroll: true }), D = demonOf(); let over = false; s.el.style.setProperty('--ac', CLASSES[G.hero?.cls]?.color || D.color);
      const go = r => { if (over || performance.now() - s.at < 700) return; over = true; snd('click'); s.close(true); ok(r); }, n = Array.isArray(loot) ? loot.length : +loot || 0, got = []; for (const b of boons || []) { const g = got.find(x => x.b.id === b.id); g ? g.n++ : got.push({ b, n: 1 }); }
      const rows = [['쓰러뜨린 적', kills.toLocaleString('ko-KR')], ['버틴 시간', time < 60 ? `${Math.round(time)}초` : span(time)], ['얻은 장비', `${n}개`]];
      s.body.append(el('div.te-top', null, el('small', { text: isBest ? '새 기록' : '여기까지 올랐다' }), el('div.te-n', null, el('b', { text: String(floor) }), el('span', { text: '층' })), rungs(floor), el('p.te-b', { text: isBest ? `${top}층까지 넘었다. 지금까지 가장 높다.` : `최고 기록 ${top}층` })),
        el('div.te-x', null, el('ul.te-s', null, rows.map(([a, b]) => el('li', null, el('b', { text: b }), el('span', { text: a })))), got.length ? el('ul.te-g', { 'aria-label': '이번에 받은 은총' }, got.map(({ b, n }) => el('li', null, el('i', { svg: svg(b.icon) }), el('span', { text: b.name + (n > 1 ? ` ×${n}` : '') })))) : '', el('div.te-a', null, el('button.plaque.wax.wide', { tap: () => go('again') }, '다시 오르기'), el('div.acts', null, el('button.plaque.iron.small', { tap: () => go('camp') }, '야영지로'), el('button.plaque.iron.small', { tap: () => go('title') }, '첫 화면으로')))));
      s.key = c => { if (c === 'Enter') go('again'); else if (c === 'Escape') go('camp'); };
    });
  }
  return { towerHud, towerFloor, boon, towerEnd, get climbing() { return !!now; } };
}
