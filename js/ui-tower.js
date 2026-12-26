// 무한의 탑: 전투 중 층 표시, 새 층 배너, 은총 고르기, 도전이 끝난 화면
import { tr } from './lang.js';
import { BOON_MAX, CLASSES } from './data.js';
import { G } from './core.js';
import { REDUCED, el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { span } from './ui-chars.js';
import { snd } from './ui-sheets.js';
import { demonOf } from './ui-voice.js';
import { lap } from './rank.js';

/** 이번 열 층: 지나온 층은 차 있고, 지금 층은 크게, 5층은 정예, 10층은 보스 */
function rungs(floor) { const a = Math.floor((floor - 1) / 10) * 10; return el('div.tw-r', { role: 'img', 'aria-label': tr`${a + 10}층까지 ${a + 10 - floor}층` }, el('span', { text: String(a + 1) }), Array.from({ length: 10 }, (_, i) => { const n = a + 1 + i; return el('i' + (n < floor ? '.on' : n === floor ? '.now' : '') + (n % 10 === 0 ? '.bs' : n % 5 === 0 ? '.elite' : ''), n % 10 === 0 ? { svg: svg('skull') } : null); }), el('span', { text: String(a + 10) })); }

export function createTower(sheets, hud) {
  const num = el('b'), foes = el('span.tw-f'), pips = el('span.tw-w'), best = el('span.tw-b'), box = el('div.tower', { 'aria-live': 'off' }, el('div.tw-n', null, num, el('span', { text: tr('층') })), el('div.tw-s', null, el('div', null, foes, pips), best)); hud.el.append(box); let was = '', now = null, bT = 0;
  /** 여러 번 불러도 값이 바뀔 때만 다시 그린다 */
  function towerHud(o) {
    now = o || null; hud.el.classList.toggle('climb', !!o); if (!o) { was = ''; return; } const { floor = 1, best: top = 0, left = 0, wave = 0, waves = 1 } = o, k = [floor, top, left, wave, waves].join(); if (k === was) return; was = k;
    num.textContent = floor; foes.textContent = left > 0 ? tr`남은 적 ${left}` : wave > 0 && wave >= waves ? tr('모두 쓰러뜨렸다') : tr('적이 다가온다'); pips.replaceChildren(...(waves > 1 ? Array.from({ length: waves }, (_, i) => el('i' + (i < wave ? '.on' : ''))) : [])); pips.setAttribute('aria-label', tr`${waves}무리 가운데 ${wave}번째`); best.textContent = floor > top && top > 0 ? tr('새 기록') : top > 0 ? tr`최고 ${top}층` : tr('첫 도전'); best.classList.toggle('new', floor > top && top > 0);
  }
  const roll = el('div.twb', { 'aria-live': 'polite' }); hud.el.append(roll);
  /** 새 층: 아래층 숫자가 밀려 내려가고 새 숫자가 위에서 내려온다 */
  function towerFloor(n, sub) {
    clearTimeout(bT); roll.className = 'twb'; void roll.offsetWidth; roll.replaceChildren(el('div.twb-n', { 'aria-label': tr`${n}층` }, el('div.twb-v', { 'aria-hidden': 'true' }, el('b.old', { text: n > 1 ? String(n - 1) : '' }), el('b.cur', { text: String(n) })), el('span', { text: tr('층'), 'aria-hidden': 'true' })), rungs(n), sub ? el('p', { text: sub }) : ''); roll.classList.add('on'); if (n % 10 === 0) roll.classList.add('boss-in'); bT = setTimeout(() => roll.classList.remove('on'), 2600);
  }
  // ── 은총 ──
  /** 한 번 눌러 고르고, 다시 누르거나 아래 버튼으로 받는다. 레벨업 화면과 같은 규칙 */
  function boon(list) {
    if (!list?.length) return Promise.resolve(null); snd('open'); return new Promise(ok => {
      const s = sheets.open('boon', { cls: 'talent boon', label: tr('은총 고르기'), bare: true, sticky: true, noscroll: true }), t0 = performance.now(); let sel = null, over = false;
      const take = () => { if (!sel || over) return; over = true; snd('equip'); cards[list.indexOf(sel)].classList.add('taken'); setTimeout(() => { s.close(true); ok(sel); }, REDUCED ? 0 : 340); }, btn = el('button.plaque.wax.wide', { disabled: true, tap: take }, tr('하나를 고르세요'));
      const cards = list.map(b => el('button.card', { 'aria-label': `${b.name}. ${b.desc}`, 'data-boon': b.id, tap: () => { if (performance.now() - t0 < 450 || over) return; if (sel === b) return take(); sel = b; snd('click'); cards.forEach((c, i) => { c.classList.toggle('on', list[i] === b); c.classList.toggle('dimmed', list[i] !== b); }); btn.disabled = false; btn.textContent = tr`${b.name}, 받는다`; } }, el('span.cd-ic.com', { svg: svg(b.icon) }), el('div.cd-t', null, el('b', { text: b.name }), el('p', { text: b.desc }))));
      s.body.append(el('div.tl-head', null, el('span.sigil', { svg: svg('tower') }), el('small', { text: now ? tr`${now.floor}층을 넘었다` : tr('탑의 은총') }), el('h2', { text: tr('은총을 고른다') }), el('p', { text: tr('이번 도전이 끝날 때까지 이어진다.') })), el('div.cards', null, cards), btn); s.key = c => { const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[c]; if (n !== undefined) cards[n]?.click(); else if (c === 'Enter') take(); };
    });
  }
  /** 건너뛴 층의 은총 total개를 한 화면에서 나눠 고른다. last {id: 수}는 지난번 선택 → {id: 수}. 다 골라야 닫힌다 */
  function boonMany(list, total, { floor = 1, last } = {}) {
    if (!list?.length || total < 1) return Promise.resolve({}); snd('open'); return new Promise(ok => {
      const s = sheets.open('boonmany', { cls: 'talent boon many', label: tr('은총 고르기'), bare: true, sticky: true, noscroll: true }), N = Object.fromEntries(list.map(b => [b.id, 0])), left = () => total - list.reduce((a, b) => a + N[b.id], 0); let over = false;
      for (const b of list) N[b.id] = Math.max(0, Math.min(BOON_MAX, left(), Math.floor(last?.[b.id]) || 0));
      const sum = (b, n) => b.desc.replace(/([+-]?)(\d+)%/g, (_, g, v) => `${g}${v * Math.max(1, n)}%`), rows = list.map(b => { const pips = Array.from({ length: BOON_MAX }, () => el('i')), p = el('p'), less = el('button.bm-b', { 'aria-label': tr`${b.name} 빼기`, tap: () => put(b, -1) }, '−'), more = el('button.bm-b', { 'aria-label': tr`${b.name} 더하기`, tap: () => put(b, 1) }, '+'), r = el('div.bm-r', { 'data-boon': b.id }, el('span.cd-ic.com', { svg: svg(b.icon) }), el('div.bm-t', null, el('b', { text: b.name }), p, el('span.bm-p', { role: 'img' }, pips)), less, more); return { b, r, p, pips, less, more }; });
      const put = (b, d) => { if (over || d > 0 && (left() < 1 || N[b.id] >= BOON_MAX) || d < 0 && !N[b.id]) return; N[b.id] += d; snd('click'); draw(); };
      /** 남은 만큼 적게 가진 것부터 고르게 채운다 */
      const even = () => { if (over) return; if (!left()) for (const b of list) N[b.id] = 0; while (left() > 0) { const b = list.filter(x => N[x.id] < BOON_MAX).sort((x, y) => N[x.id] - N[y.id])[0]; if (!b) break; N[b.id]++; } snd('click'); draw(); };
      const go = el('button.plaque.wax.wide', { tap: () => { if (over || left() > 0 || performance.now() - s.at < 450) return; over = true; snd('equip'); s.close(true); ok({ ...N }); } }), fill = el('button.plaque.iron.small', { tap: even }), head = el('p');
      function draw() { const k = left(); for (const o of rows) { const n = N[o.b.id]; o.p.textContent = sum(o.b, n); o.r.classList.toggle('on', n > 0); o.pips.forEach((i, j) => i.classList.toggle('on', j < n)); o.pips[0].parentNode.setAttribute('aria-label', tr`${BOON_MAX}번 가운데 ${n}번`); o.less.disabled = !n; o.more.disabled = !k || n >= BOON_MAX; } go.disabled = k > 0; go.textContent = k ? tr`${k}개 더 고르세요` : tr`${floor}층으로`; fill.textContent = k ? tr('고르게 채우기') : tr('고르게 다시'); head.textContent = k ? tr`${total}개 가운데 ${k}개 남았다.` : tr`${total}개를 모두 골랐다.`; }
      s.body.append(el('div.tl-head', null, el('span.sigil', { svg: svg('tower') }), el('small', { text: tr`${floor}층부터 오른다` }), el('h2', { text: tr('건너뛴 층의 은총') }), head), el('div.bm', null, rows.map(o => o.r)), el('div.bm-a', null, fill, go)); s.key = c => { if (c === 'Enter') go.click(); }; draw();
    });
  }
  // ── 도전 끝 ──
  /** loot: 얻은 장비 수(또는 배열), boons: 고른 은총 배열 → 'again' | 'camp' | 'title' */
  function towerEnd({ floor = 1, best: top = floor, isBest = false, kills = 0, time = 0, loot, boons = [], lapT = 0, place } = {}) {
    return new Promise(ok => {
      const s = sheets.open('towerend', { cls: 'towerend' + (isBest ? ' best' : ''), label: tr('탑 도전 끝'), bare: true, sticky: true, noscroll: true }), D = demonOf(); let over = false; s.el.style.setProperty('--ac', CLASSES[G.hero?.cls]?.color || D.color);
      const go = r => { if (over || performance.now() - s.at < 700) return; over = true; snd('click'); s.close(true); ok(r); }, n = Array.isArray(loot) ? loot.length : +loot || 0, got = []; for (const b of boons || []) { const g = got.find(x => x.b.id === b.id); g ? g.n++ : got.push({ b, n: 1 }); }
      const rows = [[tr('쓰러뜨린 적'), kills.toLocaleString('ko-KR')], [tr('버틴 시간'), time < 60 ? tr`${Math.round(time)}초` : span(time)], [tr('얻은 장비'), tr`${n}개`]];
      s.body.append(el('div.te-top', null, el('small', { text: isBest ? tr('새 기록') : tr('여기까지 올랐다') }), el('div.te-n', null, el('b', { text: String(floor) }), el('span', { text: tr('층') })), rungs(floor), el('p.te-b', { text: isBest ? tr`${top}층까지 넘었다. 지금까지 가장 높다.` : tr`최고 기록 ${top}층` }), place?.of > 1 ? el('p.te-p', null, tr`내 캐릭터 ${place.of}명 가운데 ${place.rank}위`, lapT ? el('span', { text: tr`${top}층을 ${lap(lapT)}에 깼다` }) : '') : ''),
        el('div.te-x', null, el('ul.te-s', null, rows.map(([a, b]) => el('li', null, el('b', { text: b }), el('span', { text: a })))), got.length ? el('ul.te-g', { 'aria-label': tr('이번에 받은 은총') }, got.map(({ b, n }) => el('li', null, el('i', { svg: svg(b.icon) }), el('span', { text: b.name + (n > 1 ? ` ×${n}` : '') })))) : '', el('div.te-a', null, el('button.plaque.wax.wide', { tap: () => go('again') }, tr('다시 오르기')), el('div.acts', null, el('button.plaque.iron.small', { tap: () => go('camp') }, tr('야영지로')), el('button.plaque.iron.small', { tap: () => go('title') }, tr('첫 화면으로'))))));
      s.key = c => { if (c === 'Enter') go('again'); else if (c === 'Escape') go('camp'); };
    });
  }
  return { towerHud, towerFloor, boon, boonMany, towerEnd, get climbing() { return !!now; } };
}
