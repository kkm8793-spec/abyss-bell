// 메뉴 화면: 가방, 대장간, 지도, 지도석, 설정
import { iga, lang, LANGS, tr } from './lang.js';
import { whoami } from './rank.js';
import { CELL, G, clamp } from './core.js';
import { AFFIX, AREAS, CHAPTERS, CLASSES, COMMON_TALENTS, DIFFS, FOES, RARITY, REROLL, SLOTS, UPGRADE } from './data.js';
import { MAIN, isPlate, legend, mainOf, power, sellPrice } from './items.js';
import { el, tap } from './ui-dom.js';
import { AREA_ICON, slotIcon, svg } from './ui-icons.js';
import { KEYS } from './ui-controls.js';
import { setSetting, settings } from './ui-settings.js';
import { snd } from './ui-sheets.js';
import { skillInfo } from './ui-skills.js';

const BAG = 24, COMMON_ICON = { vigor: 'vigor', might: 'might', precision: 'precision', haste: 'haste', dodge3: 'dodge3', insight: 'insight' };
/** 특성 아이콘: 스킬 특성은 그 스킬 그림, 공통은 전용 그림 */
export const talentIcon = (cls, t) => t.skill ? CLASSES[cls].skills[t.skill].icon : COMMON_ICON[t.id] || 'insight';
const num = n => Math.round(n).toLocaleString('ko-KR'), coin = n => el('span.coin', null, el('span', { svg: svg('coin') }), el('b', { text: num(n) }));
const mainText = it => it.slot === 'charm' ? [tr('스킬 피해'), mainOf(it) + '%'] : [MAIN[it.slot], String(mainOf(it))];
const delta = (d, pct) => !d ? '' : el(d > 0 ? 'em.up' : 'em.dn', { 'aria-label': d > 0 ? tr('증가') : tr('감소'), text: `${Math.abs(d)}${pct ? '%' : ''}` });
const better = (h, it) => power(it) > power(h.gear[it.slot]);

function cell(h, it, o = {}) {
  const e = el('button.cell', { tap: o.tap, 'aria-label': it ? `${it.name}, ${RARITY[it.rar].name} ${SLOTS[it.slot]}` : o.label || tr('빈 칸') }); if (!it) { e.classList.add('empty'); if (o.slot) e.append(el('span.c-ic', { svg: svg(slotIcon(o.slot, h.cls)) })); return e; }
  e.style.setProperty('--q', RARITY[it.rar].color); e.classList.add('q' + it.rar); if (o.sel) e.classList.add('sel'); e.append(el('span.c-ic', { svg: svg(slotIcon(it.slot, h.cls)) })); if (it.up) e.append(el('b.c-up', { text: '+' + it.up })); if (it.fresh && !o.worn) e.append(el('i.c-new')); if (!o.worn && better(h, it)) e.append(el('i.c-better')); return e;
}
/** 아이템 설명 카드. cmp를 주면 그 장비와 견준 차이를 함께 적는다 */
export function itemCard(h, it, cmp) {
  const c = el('div.icard'); c.style.setProperty('--q', RARITY[it.rar].color); const [mn, mv] = mainText(it), pct = it.slot === 'charm', rows = [], old = cmp ? Object.fromEntries(cmp.aff) : {}, mine = Object.fromEntries(it.aff);
  for (const [k, v] of it.aff) rows.push(el('li', null, el('span', { text: AFFIX[k].name }), el('b', { text: `+${v}${AFFIX[k].pct ? '%' : ''}` }), cmp ? delta(v - (old[k] || 0), AFFIX[k].pct) : '')); if (cmp) for (const [k, v] of cmp.aff) if (!(k in mine)) rows.push(el('li.gone', null, el('span', { text: AFFIX[k].name }), el('b', { text: tr('없음') }), delta(-v, AFFIX[k].pct)));
  const L = legend(it), oldL = cmp && legend(cmp);
  c.append(el('div.ic-head', null, el('span.ic-ic', { svg: svg(slotIcon(it.slot, h.cls)) }), el('div', null, el('h3', { text: it.name + (it.up ? ` +${it.up}` : '') }), el('p', { text: tr`${RARITY[it.rar].name} ${SLOTS[it.slot]}, 레벨 ${it.ilvl}` }))), el('div.ic-body', null, el('div.ic-main', null, el('span', { text: mn }), el('b', { text: mv }), cmp ? delta(mainOf(it) - mainOf(cmp), pct) : ''), isPlate(it.slot) && it.up ? el('p.ic-up', null, el('span', { text: tr('강화로 최대 체력') }), el('b', { text: `+${Math.round(it.up * UPGRADE.hp * 100)}%` })) : '', L ? el('p.ic-leg', { text: L.desc }) : '', rows.length ? el('ul', null, rows) : '', oldL && oldL.id !== it.leg ? el('p.ic-lost', { text: tr`지금 장비의 전설 효과(${oldL.name})는 사라져요` }) : '')); return c;
}
/** 한 번 더 눌러야 실행되는 버튼 */
function sure(e, label, ask, fn) { let t = 0; const back = () => { t = 0; e.classList.remove('arm'); e.replaceChildren(label); }; back(); return tap(e, () => { if (t) { clearTimeout(t); back(); fn(); } else { snd('click'); e.classList.add('arm'); e.replaceChildren(ask()); t = setTimeout(back, 3200); } }); }

/** leaf(h): 인물 탭에 넣을 악마와 흡수한 힘(ui-souls.js) */
export function createMenus(sheets, leaf) {
  // ── 가방 ──
  function inventory(at) {
    const o = sheets.find('bag'); if (o) return o.close(); const h = G.hero; if (!h) return; snd('open'); let tab = at === 'tal' ? at : 'gear', sel = null, top = ''; const tabs = el('div.tabs', { role: 'tablist' }), s = sheets.open('bag', { title: tr('가방'), cls: 'bag', key: at === 'tal' ? 'KeyK' : 'KeyI', extra: tabs, onClose() { for (const i of h.bag) i.fresh = false; } });
    const pickSel = () => { if (sel && !h.bag.includes(sel) && h.gear[sel.slot] !== sel) sel = null; sel ||= h.bag.find(i => i.fresh) || h.bag.find(i => better(h, i)) || h.bag[0] || Object.values(h.gear).find(Boolean) || null; };
    s.draw = () => {
      tabs.replaceChildren(...[['gear', tr('장비')], ['stat', tr('능력치')], ['tal', tr('스킬')]].map(([k, n]) => el('button.tab' + (tab === k ? '.on' : ''), { role: 'tab', 'aria-selected': String(tab === k), tap: () => { if (tab !== k) { tab = k; snd('click'); s.draw(); } } }, n))); const y = s.body.scrollTop, y2 = s.body.querySelector('.b-left')?.scrollTop || 0; s.el.dataset.tab = tab; s.body.replaceChildren(...(tab === 'gear' ? gear() : tab === 'stat' ? stat() : tal())); s.body.scrollTop = tab === top ? y : 0; if (tab === top && y2) s.body.querySelector('.b-left').scrollTop = y2; top = tab;
    };
    const choose = it => () => { sel = it; it.fresh = false; snd('click'); s.draw(); };
    function gear() {
      pickSel(); const worn = el('div.worn', null, Object.keys(SLOTS).map(k => { const it = h.gear[k]; return el('div', null, cell(h, it, { slot: k, worn: true, sel: it && it === sel, label: tr`${SLOTS[k]} 칸, 비어 있음`, tap: it ? choose(it) : null }), el('span', { text: SLOTS[k] })); }));
      const grid = el('div.grid', null, Array.from({ length: Math.max(BAG, h.bag.length) }, (_, i) => { const it = h.bag[i]; return cell(h, it, { sel: it && it === sel, tap: it ? choose(it) : null }); }));
      const junk = h.bag.filter(i => i.rar < 2 && !(h.gear[i.slot] && better(h, i))), all = el('button.sellall', { disabled: !junk.length, 'aria-label': tr('일반, 마법 장비 모두 팔기. 더 좋은 장비는 남긴다') }); if (junk.length) sure(all, tr('일반, 마법 모두 팔기'), () => tr`${junk.length}개, 금 ${num(junk.reduce((a, i) => a + sellPrice(i), 0))}에 팔까요?`, () => { G.emit('sellAll'); s.draw(); }); else all.textContent = tr('모두 팔기');
      const wornNow = sel && h.gear[sel.slot] === sel, right = el('div.b-right'); if (sel) { right.append(itemCard(h, sel, wornNow ? null : h.gear[sel.slot]), wornNow ? el('p.note', { text: tr('착용 중인 장비예요. 강화는 야영지 대장장이에게 맡기세요.') }) : el('div.acts', null, el('button.plaque.wax', { tap: () => { G.emit('equip', sel); s.draw(); } }, tr('착용')), el('button.plaque.iron', { tap: () => { const it = sel, i = h.bag.indexOf(it); sel = h.bag[i + 1] || h.bag[i - 1] || null; G.emit('sell', it); s.draw(); } }, tr('팔기 '), coin(sellPrice(sel))))); } else right.append(el('p.note', { text: tr('아직 주운 장비가 없어요. 적을 쓰러뜨리거나 상자를 열어 보세요.') }));
      return [el('div.b-left', null, worn, el('div.b-info', null, el('span', { text: `${h.bag.length} / ${BAG}` }), all, coin(h.gold || 0)), grid), right];
    }
    function stat() {
      const t = h.stats, C = CLASSES[h.cls], p = v => Math.round(v * 100) + '%', red = t.armor / (t.armor + 45 + 13 * h.level), R = [[tr('공격력'), num(t.atk)], [tr('치명타 확률'), p(t.crit)], [tr('치명타 피해'), p(t.critMul)], [tr('스킬 피해'), p(t.elem)], [tr('최대 체력'), num(t.maxHp)], [tr('방어력'), tr`${num(t.armor)} (피해 ${p(red)} 감소)`], [tr('적중할 때 회복'), num(t.loh || 0)], [tr('이동 속도'), p(t.speed / C.speed)], [tr('재사용 대기시간 감소'), p(t.cdr)], [tr('골드 획득'), p(t.gold)]], legs = Object.values(h.gear).filter(i => i?.leg).map(legend);
      return [leaf(h), el('div.leaf', null, whoami().nick ? el('p.leaf-nick', { text: whoami().nick }) : '', el('h3', { text: tr`${C.name}, 레벨 ${h.level}` }), el('ul.stats', null, R.map(([a, b]) => el('li', null, el('span', { text: a }), el('b', { text: b })))), h.kills ? el('p.leaf-n', { text: tr`지금까지 ${num(h.kills)}마리를 쓰러뜨렸다.` }) : ''), el('div.leaf', null, el('h3', { text: tr('전설 효과') }), legs.length ? el('ul.legs', null, legs.map(l => el('li', null, el('b', { text: l.name }), el('span', { text: l.desc })))) : el('p.leaf-n', { text: tr('전설 장비를 착용하면 여기에 효과가 적힌다. 보스와 큰 상자에서 잘 나온다.') }))];
    }
    function tal() {
      const C = CLASSES[h.cls], row = t => { const r = h.talents[t.id] || 0; return el('li' + (r ? '.on' : ''), null, el('span.t-ic', { svg: svg(talentIcon(h.cls, t)) }), el('div', null, el('b', { text: t.name + (t.max > 1 ? ` ${r}/${t.max}` : '') }), el('span', { text: t.desc })), r ? el('i.t-ok', { svg: svg('check') }) : ''); };
      const group = i => { const L = C.talents.filter(t => t.skill === i); return el('div.tgroup' + (i ? '' : '.sk-w'), null, skillInfo(h, i), L.length ? el('ul', null, L.map(row)) : ''); };
      return [el('p.note.sk-n', { text: tr('흐린 글은 아직 배우지 않은 특성이에요. 레벨이 오를 때 하나씩 골라요.') }), ...[0, 1, 2, 3, 4].map(group), ...[5, 6].map(i => h.equip?.[i - 5] ? el('div.tgroup', null, skillInfo(h, i)) : ''), el('div.tgroup', null, el('h3', { text: tr('공통 특성') }), el('ul', null, COMMON_TALENTS.map(row)))];
    }
    s.draw();
  }
  // ── 대장간 ──
  function smith() {
    if (sheets.find('smith')) return; const h = G.hero; if (!h) return; snd('open'); const tabs = el('div.tabs', { role: 'tablist' }), s = sheets.open('smith', { title: tr('대장장이 브람'), cls: 'smith', extra: tabs }), due = [...Object.values(h.gear), ...h.bag].find(i => i?.pick) /* 고르다 만 옵션이 있으면 그 장비부터 */; let tab = due ? 'opt' : 'up', line = -1, rolled = 0 /* 새로 뽑은 때: 두 번 누른 손이 새 옵션을 저절로 고르지 않게 */, sel = due || h.gear.weapon || Object.values(h.gear).find(Boolean) || h.bag[0] || null, lastUp = sel?.up, spark = false;
    s.draw = () => {
      if (sel && !h.bag.includes(sel) && h.gear[sel.slot] !== sel) sel = null; spark = sel && lastUp !== undefined && sel.up > lastUp; lastUp = sel?.up; const pickIt = it => () => { if (sel !== it) line = -1; sel = it; lastUp = it.up; snd('click'); s.draw(); };
      tabs.replaceChildren(...[['up', tr('강화')], ['opt', tr('옵션')]].map(([k, n]) => el('button.tab' + (tab === k ? '.on' : ''), { role: 'tab', 'aria-selected': String(tab === k), tap: () => { if (tab !== k) { tab = k; snd('click'); s.draw(); } } }, n))); s.el.dataset.tab = tab;
      const worn = el('div.worn', null, Object.keys(SLOTS).map(k => { const it = h.gear[k]; return el('div', null, cell(h, it, { slot: k, worn: true, sel: it && it === sel, label: tr`${SLOTS[k]} 칸, 비어 있음`, tap: it ? pickIt(it) : null }), el('span', { text: SLOTS[k] })); })), grid = h.bag.length ? el('div.grid', null, h.bag.map(it => cell(h, it, { sel: it === sel, tap: pickIt(it) }))) : el('p.note', { text: tr('가방이 비어 있어요.') }); const right = el('div.b-right');
      if (sel && tab === 'opt') right.append(...options(sel)); else if (sel) {
        const max = sel.up >= UPGRADE.maxOf(sel), over = sel.ilvl >= UPGRADE.top && sel.up >= UPGRADE.max, pct = Math.round((over ? UPGRADE.over : UPGRADE.perLevel) * 100), cost = UPGRADE.cost(sel.ilvl, sel.up), lack = cost - (h.gold || 0), [mn, a] = mainText(sel), b = mainText({ ...sel, up: sel.up + 1 })[1];
        right.append(el('div.forge' + (spark ? '.spark' : ''), null, el('span.f-ic', { svg: svg('smith') }), el('div.f-it', null, el('h3', { text: sel.name, style: { color: RARITY[sel.rar].color } }), over ? el('p.f-over', { text: tr`강화 +${sel.up}` }) : el('div.f-pips', { 'aria-label': tr`강화 ${sel.up} / ${UPGRADE.max}` }, Array.from({ length: UPGRADE.max }, (_, i) => el('i' + (i < sel.up ? '.on' : ''))))), el('div.f-num', null, el('span', { text: mn }), el('b', { text: a }), max ? '' : el('span.f-ar', { svg: svg('right') }), max ? '' : el('b.f-to', { text: b })), Array.from({ length: spark ? 14 : 0 }, (_, i) => el('i.sp', { style: { '--a': (i * 26 - 90 + Math.random() * 20) + 'deg', '--l': 50 + Math.random() * 90 + 'px' } }))));
        right.append(max ? el('p.note', { text: sel.ilvl >= 45 ? tr`끝까지 강화한 장비예요. 레벨 ${UPGRADE.top} 장비는 끝없이 강화할 수 있어요.` : tr('끝까지 강화한 장비예요.') }) : lack > 0 ? el('p.note.bad', { text: tr`금이 ${num(lack)} 모자라요. 안 쓰는 장비를 팔면 금이 생겨요.` }) : el('p.note', { text: isPlate(sel.slot) ? tr`강화할 때마다 방어력이 ${pct}%, 최대 체력이 ${Math.round(UPGRADE.hp * 100)}%씩 올라요.` : tr`강화할 때마다 ${iga(mn.replace(' %', ''))} ${pct}%씩 올라요.` }), max ? '' : el('button.plaque.wax.wide', { disabled: lack > 0, tap: () => { G.emit('upgrade', sel); s.draw(); } }, tr('강화하기 '), coin(cost)));
      } else right.append(el('p.note', { text: tr('강화할 장비가 없어요. 적을 쓰러뜨려 장비부터 주우세요.') }));
      const y = s.body.querySelector('.b-left')?.scrollTop || 0; s.body.replaceChildren(el('div.b-left', null, worn, el('div.b-info', null, el('span', { text: tr('가방에서 고르기') }), coin(h.gold || 0)), grid), right); if (y) s.body.firstChild.scrollTop = y;
    };
    /** 옵션 다시 뽑기: 줄 하나를 고르고 금을 내면 후보 둘이 나온다. 셋 가운데 하나를 누르면 끝난다 */
    const affText = ([k, v]) => [el('span', { text: AFFIX[k].name }), el('b', { text: `+${v}${AFFIX[k].pct ? '%' : ''}` })];
    function options(it) {
      const head = el('div.o-h', null, el('span.f-ic', { svg: svg('smith') }), el('h3', { text: it.name, style: { color: RARITY[it.rar].color } }), it.re ? el('small', { text: tr`${it.re}번 바꿈` }) : ''), p = it.pick;
      if (p) { const now = it.aff[p.i], opts = [now, ...p.o]; return [el('div.opt', null, head, opts.map((a, n) => el('button.o-r' + (n ? '.new' : ''), { tap: () => { if (performance.now() - rolled < 400) return; line = -1; G.emit('repick', { it, n }); s.draw(); } }, el('i', { text: n ? tr('새 옵션') : tr('지금') }), ...affText(a)))), el('p.note', { text: tr('셋 가운데 하나를 고르세요.') })]; }
      if (!it.aff.length) return [el('div.opt', null, head), el('p.note', { text: tr('옵션이 없는 장비예요. 마법 등급부터 옵션이 있어요.') })];
      const cost = REROLL.cost(it.ilvl, it.re || 0), lack = cost - (h.gold || 0); if (line >= it.aff.length) line = -1;
      return [el('div.opt', null, head, it.aff.map((a, i) => el('button.o-r' + (i === line ? '.on' : ''), { 'aria-pressed': String(i === line), tap: () => { line = i; snd('click'); s.draw(); } }, ...affText(a)))), lack > 0 ? el('p.note.bad', { text: tr`금이 ${num(lack)} 모자라요. 안 쓰는 장비를 팔면 금이 생겨요.` }) : el('p.note', { text: line < 0 ? tr('바꿀 옵션을 고르세요.') : tr('새 옵션 둘이 나와요. 지금 것도 고를 수 있어요.') }), el('button.plaque.wax.wide', { disabled: lack > 0 || line < 0, tap: () => { rolled = performance.now(); G.emit('reroll', { it, i: line }); s.draw(); } }, tr('새로 뽑기 '), coin(cost))];
    }
    s.draw();
  }
  // ── 전체 지도 ──
  function map() {
    const o = sheets.find('map'); if (o) return o.close(); const h = G.hero; if (!h) return; snd('open'); const s = sheets.open('map', { title: AREAS[G.area]?.name || tr('지도'), cls: 'mapsheet', key: 'KeyM', noscroll: true }), cv = el('canvas'), camp = G.area && G.area !== 'camp' && G.area !== 'tower'; // 탑에서 나가는 것은 설정에서 한 번 더 묻고 한다
    s.body.append(el('div.m-wrap', null, cv), el('div.m-foot', null, el('p', { text: G.area === 'camp' ? tr('쉬어 가는 곳. 지도석으로 가 본 곳에 다시 갈 수 있어요.') : AREAS[G.area]?.goal || '' }), camp ? el('button.plaque.iron.small', { tap: () => { s.close(); G.emit('travelCamp'); } }, tr('야영지로 돌아가기')) : ''));
    s.draw = () => { const L = G.level, r = cv.parentNode.getBoundingClientRect(), w = Math.floor(r.width) - 20, H = Math.floor(r.height) - 20; if (!L?.map || w < 40 || H < 40) return; const d = Math.min(2, devicePixelRatio || 1), g = cv.getContext('2d'); cv.width = w * d; cv.height = H * d; cv.style.width = w + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); const span = ((L.W || 40) + (L.H || 40)) * CELL * Math.SQRT1_2; try { L.map(g, w, H, { x: h.x, z: h.z, yaw: h.yaw, scale: Math.min(w, H) / span, full: true }); } catch { /* 지도 준비 전 */ } }; requestAnimationFrame(() => s.draw());
  }
  // ── 지도석 ──
  /** areas: 갈 수 있는 지역 id 배열(또는 {id, locked, here}). 장별로 묶고, 아직 못 간 장은 한 줄로만 보여 준다 */
  function waystone(areas) {
    snd('open'); return new Promise(ok => { let out = null; const info = new Map((areas || []).map(a => typeof a === 'string' ? [a, {}] : [a.id, a])), s = sheets.open('way', { title: tr('지도석'), cls: 'way', onClose: () => ok(out) });
      const isOpen = id => { const a = info.get(id); return !!a && !a.locked && G.area !== id; }, note = (id, here, open) => { const A = AREAS[id], n = A.lv + (DIFFS[G.diff]?.lv || 0), lv = tr`적 레벨 ${n}부터`; return here ? tr('지금 있는 곳') : !open ? tr('아직 가 보지 못했다') : id === 'camp' ? tr('쉬고, 강화하고, 다시 준비하는 곳') : id === 'tower' ? tr('끝없이 이어지는 층') : A.boss ? tr`${FOES[A.boss].name}, 레벨 ${n}부터` : lv; };
      const row = id => { const here = G.area === id, open = isOpen(id); return el('li' + (here ? '.here' : open ? '' : '.shut'), null, el('button', { disabled: !open, 'data-area': id, tap: () => { out = id; snd('click'); s.close(true); } }, el('span.p-ic', { svg: svg(open || here ? AREA_ICON[id] : 'lock') }), el('span.p-t', null, el('b', { text: AREAS[id].name }), el('small', { text: note(id, here, open) })), open ? el('span.p-go', { svg: svg('right') }) : '')); };
      s.body.append(el('ol.path.solo', null, ['camp', ...(info.has('tower') ? ['tower'] : [])].map(row)), ...CHAPTERS.slice(1).map(C => { const been = C.areas.some(id => isOpen(id) || G.area === id); return el('section.p-ch' + (been ? '' : '.shut'), null, el('h3', null, el('span', { text: C.name }), been ? C.title : tr('아직 닿지 못했다'), been ? '' : el('i', { svg: svg('lock') })), been ? el('ol.path', { style: { '--n': C.areas.length } }, C.areas.map(row)) : ''); }));
      const at = s.body.querySelector('.here') || [...s.body.querySelectorAll('li:not(.shut)')].pop(); if (at) s.body.scrollTop = Math.max(0, at.offsetTop - s.body.clientHeight * .45); });
  }
  // ── 설정 ──
  function slider(key, label) {
    const fill = el('i'), knob = el('b'), val = el('span.sl-v'), bar = el('div.sl-b', { role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('div.sl-t', null, fill, knob)); const show = () => { const v = settings[key]; fill.style.transform = `scaleX(${v})`; knob.style.left = v * 100 + '%'; val.textContent = Math.round(v * 100); bar.setAttribute('aria-valuenow', Math.round(v * 100)); };
    let id = null; const at = e => { const r = bar.firstChild.getBoundingClientRect(); setSetting(key, Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 20) / 20); show(); }; bar.addEventListener('pointerdown', e => { id = e.pointerId; try { bar.setPointerCapture(id); } catch { /* 무시 */ } at(e); }); bar.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); }); for (const t of ['pointerup', 'pointercancel']) bar.addEventListener(t, e => { if (e.pointerId === id) { id = null; if (t === 'pointerup') snd('click'); } }); bar.addEventListener('keydown', e => { const d = { ArrowLeft: -.05, ArrowRight: .05 }[e.key]; if (d) { setSetting(key, clamp(Math.round((settings[key] + d) * 20) / 20, 0, 1)); show(); } }); show(); return el('div.set-row', null, el('span', { text: label }), bar, val);
  }
  function seg(key, label, opts) { const box = el('div.seg', { role: 'radiogroup', 'aria-label': label }); const show = () => box.replaceChildren(...opts.map(([v, n]) => el('button' + (settings[key] === v ? '.on' : ''), { role: 'radio', 'aria-checked': String(settings[key] === v), tap: () => { setSetting(key, v); snd('click'); show(); } }, n))); show(); return el('div.set-row', null, el('span', { text: label }), box); }
  /** 언어. 각 언어의 이름은 그 언어로 적는다. 탑에서는 나가면 도전이 끝나므로 먼저 묻는다 */
  const langRow = leave => el('div.set-row', null, el('span', { text: 'Language' }), el('div.seg', { role: 'radiogroup', 'aria-label': 'Language' }, Object.entries(LANGS).map(([k, n]) => el('button' + (k === lang ? '.on' : ''), { role: 'radio', lang: k, 'aria-checked': String(k === lang), tap: () => { if (k !== lang) leave(tr('나가기'), () => G.emit('lang', k)); } }, n))));
  function settingsSheet() {
    const o = sheets.find('set'); if (o) return o.close(); snd('open'); const s = sheets.open('set', { title: tr('설정'), cls: 'set' }), YN = [[true, tr('켬')], [false, tr('끔')]], ingame = G.mode === 'play' && G.hero, foot = el('div.set-foot'), tower = ingame && G.area === 'tower', /** 탑에서는 나가면 도전이 끝나므로 먼저 묻는다 */ leave = (yes, fn) => { snd('click'); tower ? ask(tr('지금 나가면 이번 도전이 끝나요. 최고 층은 남아요.'), yes, fn) : fn(); };
    const ask = (msg, yes, fn) => foot.replaceChildren(el('p', { text: msg }), el('div.acts', null, el('button.plaque.wax', { tap: fn }, yes), el('button.plaque.iron', { tap: () => { snd('click'); base(); } }, tr('그만두기'))));
    const base = () => foot.replaceChildren(tower ? el('button.plaque.iron.wide', { tap: () => leave(tr('야영지로 나가기'), () => { s.close(); G.emit('travelCamp'); }) }, tr('탑에서 나가기')) : ingame && G.area && G.area !== 'camp' ? el('button.plaque.iron.wide', { tap: () => { s.close(); G.emit('travelCamp'); } }, tr('야영지로 돌아가기')) : '', el('div.acts', null, el('button.plaque.iron.small.to-chars', { tap: () => leave(tr('나가기'), () => G.emit('quit')) }, tr('캐릭터 선택으로')), el('button.plaque.iron.small', { tap: () => leave(tr('나가기'), () => setSetting('title', true)) }, tr('첫 화면으로')))); base();
    s.body.append(el('div.set-col', null, slider('music', tr('음악')), slider('sfx', tr('효과음')), seg('quality', tr('화질'), [['auto', tr('자동')], ['low', tr('낮음')], ['mid', tr('보통')], ['high', tr('높음')]]), seg('zones', tr('적 공격 장판'), [['big', tr('큰 공격만')], ['all', tr('작은 공격까지')]]), seg('shake', tr('화면 흔들림'), YN), seg('vibration', tr('진동'), YN)), el('div.set-col', null, seg('size', tr('버튼 크기'), [['small', tr('작게')], ['normal', tr('보통')], ['large', tr('크게')]]), seg('swap', tr('조이스틱 위치'), [[false, tr('왼쪽')], [true, tr('오른쪽')]]), langRow(leave), ingame && G.area === 'camp' ? el('button.plaque.iron.wide.practice', { tap: () => { s.close(); G.emit('practice'); } }, tr('조작 연습하기')) : '', el('div.keys', null, el('h3', { text: tr('키보드와 마우스') }), el('ul', null, [['WASD', tr('이동')], [tr('마우스'), tr('조준')], [KEYS.attack, tr('공격')], [tr('1 2 3 4 또는 Q E R F'), tr('스킬')], [tr('우클릭'), tr('첫 번째 스킬')], [`${KEYS.s5} ${KEYS.s6}`, tr('흡수한 힘')], ['Space', tr('회피')], ['C', tr('물약')], ['G', tr('열기, 말 걸기')], ['I  K  M  Esc', tr('가방, 스킬, 지도, 설정')]].map(([k, t]) => el('li', null, el('b', { text: k }), el('span', { text: t }))))), el('div.touchhelp', null, el('h3', { text: tr('손가락 조작') }), el('p', { text: tr('스킬을 톡 누르면 알아서 조준하고, 누른 채 끌면 직접 겨눌 수 있어요. 취소 표시 위에서 떼면 쓰지 않아요.') }))), foot);
  }
  return { inventory, smith, map, waystone, settings: settingsSheet };
}
