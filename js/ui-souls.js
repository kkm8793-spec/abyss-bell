// 흡수한 힘 화면: 보스를 쓰러뜨린 뒤의 흡수, 두 칸에 끼우기, 가방의 인물 탭에 들어가는 요약
import { tr } from './lang.js';
import { G } from './core.js';
import { COMBOS, SOULS, CLASSES, TWISTS } from './data.js';
import { equipSoul } from './pact.js';
import { REDUCED, el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { KEYS, RIM_SOUL } from './ui-controls.js';
import { snd } from './ui-sheets.js';
import { demonOf, say, taintMeter } from './ui-voice.js';

const SLOT = [tr('첫째 칸'), tr('둘째 칸')], MAX = 3, camp = () => G.area === 'camp', count = (h, id) => h?.souls?.[id] || 0, owned = h => Object.keys(SOULS).filter(id => count(h, id) > 0), on = (h, c) => c.need.every(id => h.equip?.includes(id));
const pips = n => el('span.so-p', { role: 'img', 'aria-label': tr`${n}단계` }, Array.from({ length: MAX }, (_, i) => el('i' + (i < n ? '.on' : ''))));
/** 아가리 테두리를 두른 둥근 그림. 전투 버튼과 같은 모양이다 */
const orb = (S, cls = '') => el('span.orb' + cls + (S ? '' : '.empty'), { style: S ? { '--ac': S.color } : null, svg: `${RIM_SOUL}${S ? svg(S.icon) : ''}` });

export function createSouls(sheets) {
  G.on('souls', () => { for (const k of ['bag', 'souls']) sheets.find(k)?.draw?.(); });
  /** 이 직업에서만 달라지는 점 한 줄 */
  const mine = (id, cls) => TWISTS[id]?.[cls] ? el('span.tw-l', { style: { '--cc': CLASSES[cls].color } }, el('b', { text: CLASSES[cls].name }), TWISTS[id][cls]) : '';
  // ── 흡수 ──
  /** 쓰러진 보스의 힘 한 장. 실제로 더하는 것은 화면이 닫힌 뒤 main.js가 한다 → Promise<void> */
  function absorb({ key, cls } = {}) {
    const S = SOULS[key]; if (!S) return Promise.resolve(); const D = demonOf(cls), n = count(G.hero, key), word = D.absorb?.[key]; snd('heart');
    return new Promise(ok => {
      const s = sheets.open('absorb', { cls: 'absorb', label: tr`${S.name} 흡수`, bare: true, sticky: true, noscroll: true }), t0 = performance.now(); s.el.style.setProperty('--ac', S.color); let over = false;
      const go = () => { if (over || performance.now() - t0 < 600) return; over = true; snd('heart'); s.el.classList.add('done'); setTimeout(() => { s.close(true); ok(); }, REDUCED ? 0 : 820); };
      s.body.append(el('div.ab-orb', null, el('i.ab-w'), el('i.ab-w'), el('i.ab-w'), orb(S)), el('div.ab-t', null, el('small', { text: S.from }), el('h2', { text: S.name }), el('p.ab-d', { text: S.desc }), mine(key, cls), el('p.ab-c', null, el('span', { text: tr`대기 ${S.cd}초` }), n ? el('span.ab-n', null, n >= MAX ? tr`지금 ${n}단계, 더 깊어지지 않는다` : [tr`지금 ${n}단계`, el('i', { svg: svg('right') }), el('b', { text: tr`${n + 1}단계` })]) : ''), word ? say(D, word) : '', el('button.plaque.wax.wide', { tap: go }, tr('흡수한다'))));
      s.key = c => { if (c === 'Enter' || c === 'Space') go(); };
    });
  }
  // ── 끼우기 ──
  function comboCard(h, c) {
    const known = c.need.every(id => count(h, id) > 0), live = on(h, c);
    return el('div.so-c' + (live ? '.on' : ''), null, el('span.so-ci', null, c.need.flatMap((id, i) => [i ? el('i', { svg: svg('right') }) : '', orb(count(h, id) ? SOULS[id] : null)])), el('div', null, el('b', { text: known ? c.name : tr('아직 모르는 조합') }), el('p', { text: known ? c.desc : tr`${c.need.filter(id => count(h, id)).map(id => SOULS[id].name).join(', ')}에 이어 쓸 힘을 아직 얻지 못했다.` }), known ? el('small', { text: live ? tr('두 힘을 모두 끼웠다') : tr('두 힘을 함께 끼우면 쓸 수 있다') }) : ''));
  }
  function souls() {
    const o = sheets.find('souls'); if (o) return o.close(); const h = G.hero; if (!h) return; snd('open'); let sel = Math.max(0, (h.equip || []).indexOf(null)), was = [...(h.equip || [null, null])], top = 0;
    const s = sheets.open('souls', { title: tr('흡수한 힘'), cls: 'souls', noscroll: true });
    const put = id => { if (!camp()) { const n = s.body.querySelector('.so-note'); n.classList.remove('nope'); void n.offsetWidth; n.classList.add('nope'); return; } const at = sel; if (h.equip[at] === id) return; if (id && h.equip[h.equip.includes(id) ? at : 1 - at] === null) sel = 1 - at; /* 다음에 누를 힘은 남은 빈 칸으로 */ if (equipSoul(h, at, id)) { snd(id ? 'equip' : 'close'); if (id) snd('heart'); G.input?.vibrate?.(18); } };
    s.draw = () => {
      const can = camp(), e = h.equip || [null, null], own = owned(h), live = COMBOS.find(c => on(h, c)); top = s.body.querySelector('.so-list')?.scrollTop || 0;
      const slot = i => { const S = SOULS[e[i]], fresh = S && e[i] !== was[i]; return el('button.so-s' + (can && sel === i ? '.on' : '') + (fresh ? '.set' : ''), { 'aria-label': `${SLOT[i]}, ${S ? S.name : tr('비어 있음')}`, 'aria-pressed': String(can && sel === i), style: { '--ac': S?.color || '#8a7d6c' }, tap: () => { if (can && sel !== i) { sel = i; snd('click'); s.draw(); } } }, el('span.so-o', null, orb(S), el('i.so-b'), el('kbd', { text: KEYS['s' + (5 + i)] })), el('small', { text: SLOT[i] }), el('b', { text: S ? S.name : tr('비어 있음') })); };
      const row = id => { const S = SOULS[id], i = e.indexOf(id); return el('li', null, el('button.so-r' + (i >= 0 ? '.put' : ''), { 'aria-label': tr`${S.name}, ${count(h, id)}단계. ${S.desc} ${TWISTS[id]?.[h.cls] || ''} ${i >= 0 ? tr`${SLOT[i]}에 끼움` : tr`끼우지 않은 동안 ${S.passive}`}`, style: { '--ac': S.color }, tap: () => put(id) }, orb(S), el('span.so-t', null, el('span.so-h', null, el('b', { text: S.name }), pips(count(h, id))), el('small', { text: tr`${S.from}, 대기 ${S.cd}초` }), el('span.so-d', { text: S.desc }), mine(id, h.cls), el('span.so-w', null, i >= 0 ? el('em', { text: SLOT[i] }) : '', i >= 0 ? tr`빼 두면 ${S.passive}` : tr`안 끼운 보너스 ${S.passive}`)))); };
      s.body.replaceChildren(el('div.so-top', null, el('div.so-ss' + (live ? '.live' : ''), null, slot(0), el('span.so-l', null, live ? el('b', null, live.name.split(' ').flatMap((w, i) => [i ? ' ' : '', el('span', { text: w })])) : ''), slot(1)), el('div.so-note', null, el('p', { text: !own.length ? tr('보스를 쓰러뜨리면 그 힘을 흡수한다.') : can ? tr('칸을 고르고 힘을 누르면 끼워져요.') : tr('야영지에서 바꿀 수 있어요') }), can && e[sel] ? el('button.so-x', { tap: () => put(null) }, tr('비우기')) : '')),
        el('div.so-list', { 'data-scroll': '' }, own.length ? [el('h3', { text: tr`모은 힘 ${own.length}` }), el('ul', null, own.map(row)), COMBOS.some(c => c.need.some(id => count(h, id))) ? el('h3', { text: tr('조합') }) : '', COMBOS.filter(c => c.need.some(id => count(h, id))).map(c => comboCard(h, c))] : el('p.so-0', { text: tr('아직 흡수한 힘이 없다.') })));
      was = [...e]; s.body.querySelector('.so-list').scrollTop = top;
    };
    s.draw();
  }
  // ── 가방의 인물 탭 ──
  /** 몸속의 악마, 타락, 모은 힘. '바꾸기'를 누르면 끼우는 화면이 열린다 */
  function leaf(h) {
    const D = demonOf(h.cls), own = owned(h).sort((a, b) => (h.equip?.includes(b) ? 1 : 0) - (h.equip?.includes(a) ? 1 : 0));
    return el('div.leaf.inner', { style: { '--ac': D.color } }, el('div.in-h', null, el('span', { svg: svg(D.icon) }), el('div', null, el('h3', { text: D.name }), el('p', { text: tr`몸속에 든 ${D.title}` }))), el('div.in-t', null, el('span', { text: tr('타락') }), taintMeter()),
      el('div.in-s', null, el('h4', { text: tr('흡수한 힘') }), own.length ? el('button.plaque.iron.small', { tap: () => souls() }, camp() ? tr('바꾸기') : tr('살펴보기')) : ''),
      own.length ? el('ul', null, own.map(id => { const S = SOULS[id], i = h.equip?.indexOf(id) ?? -1; return el('li', null, orb(S), el('div', null, el('span.so-h', null, el('b', { text: S.name }), pips(count(h, id))), el('small', { text: i >= 0 ? tr`${SLOT[i]}에 끼움` : S.passive }))); })) : el('p.in-n', { text: tr('아직 없다. 보스를 쓰러뜨리면 그 힘을 흡수한다.') }));
  }
  return { absorb, souls, leaf };
}
