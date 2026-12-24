// 캐릭터 고르기: 여섯 칸, 카드 안에서 묻는 지우기, 탑에 오를 때의 시작 층
import { AREAS, CHAPTERS, CLASSES, DIFFS, SOULS, STEP, boonsAt, BOONS, BOON_MAX } from './data.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { snd } from './ui-sheets.js';

/** 초 → '4시간 12분' */
export const span = t => { const m = Math.floor((t || 0) / 60), h = Math.floor(m / 60); return h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ''}` : m ? `${m}분` : '방금 시작'; };
/** 저장 한 칸이 있는 곳: '제2장, 물 고인 목욕탕' */
export const where = s => [CHAPTERS[s.ch]?.name, AREAS[s.area]?.name].filter(Boolean).join(', ');
/** 마지막에 한 칸. last가 비었으면 가장 최근에 저장한 칸 */
export const lastOf = (slots, last) => slots.find(s => s.slot === last) || [...slots].sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
/** 그 층에서 시작할 때 고르는 은총 수. 힘을 안 끼웠으면 「열린 가슴」이 빠져 끝이 낮다 */
const gifts = (s, floor) => Math.min(boonsAt(floor), (BOONS.length - (s?.soul === false ? 1 : 0)) * BOON_MAX);
/** 고를 수 있는 시작 층: 1, 6, 11 … check까지 */
const floors = s => Array.from({ length: Math.floor((Math.max(1, s?.check || 1) - 1) / STEP) + 1 }, (_, i) => i * STEP + 1);
/** 받침이 있으면 '으로', 없거나 ㄹ이면 '로' */
const ro = w => { const c = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return w + (c && c !== 8 ? '으로' : '로'); };

export function createChars(sheets, rank) {
  /** → { act:'play', slot, floor? } | { act:'new' } | { act:'back' }. one: 이미 고른 캐릭터로 층만 고른다. all: 순위표에 올릴 캐릭터 모두(one일 때) */
  function chars({ slots = [], last, mode = 'play', max = 6, one = false, all, del, move } = {}) {
    const tower = mode === 'tower'; snd('open');
    return new Promise(ok => {
      const s = sheets.open('chars', { title: tower ? '무한의 탑' : '캐릭터', cls: 'chars' + (tower ? ' tw' : '') + (one ? ' one' : ''), sticky: true, noscroll: true }); let list = slots, ask = null, busy = false, over = false, sel = null, floor = 1, askAt = 0;
      const end = r => { if (over || busy) return; over = true; snd('click'); s.close(true); ok(r); }, back = () => end({ act: 'back' });
      s.head.prepend(el('button.sh-prev', { 'aria-label': '뒤로', tap: back }, el('span', { svg: svg('left') }))); const count = el('span.ch-n'); if (!tower) { s.head.append(count); if (move) s.head.append(el('button.rk-o', { tap: async () => { if (busy || over) return; const L = await move(); if (over) return; list = L; if (!sel || !list.some(x => x.slot === sel.slot)) choose(lastOf(list, last)); ask = null; draw(); } }, '옮기기')); } else if (rank) s.head.append(el('button.rk-o', { tap: () => { if (!busy && !over) rank(one ? all || list : list, sel?.slot); } }, '순위'));
      const box = el('ul.ch-list', { 'data-scroll': '' }), foot = el('div.ch-f'); s.body.append(box, tower ? foot : '');
      const choose = c => { sel = c; floor = c ? floors(c).at(-1) : 1; }; choose(lastOf(list, last));
      const setAsk = (c, focus) => { if (busy) return; ask = c?.slot ?? null; askAt = performance.now(); snd('click'); draw(); if (focus) box.querySelector(c ? '.ch-no' : '.ch-go')?.focus(); };
      async function erase(c, li) {
        if (busy || performance.now() - askAt < 350) return; busy = true; li.classList.add('gone'); snd('close'); let L = null; // 두 번 톡톡 두드려도 지워지지 않게 잠깐 기다린다
        try { const [r] = await Promise.all([del(c.slot), new Promise(r => setTimeout(r, 320))]); L = Array.isArray(r) ? r : list.filter(x => x.slot !== c.slot); } catch (e) { console.warn(e); } if (L) list = L; busy = false; ask = null; if (!sel || !list.some(x => x.slot === sel.slot)) choose(lastOf(list, last)); draw();
      }
      function card(c, hot) {
        const K = CLASSES[c.cls]; if (!K) return ''; const D = DIFFS[c.diff], up = c.tower > 0, on = tower && sel?.slot === c.slot, li = el('li.ch-c' + (hot ? '.last' : '') + (on ? '.on' : '') + (ask === c.slot ? '.ask' : ''), { style: { '--ac': K.color }, 'data-slot': String(c.slot) }), crest = el('span.ch-s', { svg: svg('demon_' + c.cls) });
        if (ask === c.slot) { li.append(crest, el('div.ch-q', { role: 'alertdialog', 'aria-label': `${K.name} 지우기` }, el('p', null, el('b', { text: '정말 지울까요?' }), ' 되돌릴 수 없어요'), el('div.acts', null, el('button.plaque.wax.small.ch-yes', { tap: () => erase(c, li) }, '지우기'), el('button.plaque.iron.small.ch-no', { tap: v => setAsk(null, !v.pointerId) }, '그만두기')))); return li; }
        const place = where(c), stat = [c.diff ? el('em.d' + c.diff, { text: D?.name }) : el('span', { text: D?.name || DIFFS[0].name }), el('span.ch-tw' + (up ? '' : '.no'), { 'aria-label': up ? `탑 최고 ${c.tower}층` : '탑에 오른 적 없음' }, el('i', { svg: svg('tower_s') }), up ? `${c.tower}층` : '아직'), el('span.ch-tm', { text: span(c.time) })], souls = (c.souls || []).filter(id => SOULS[id]);
        li.append(el('button.ch-go', { 'aria-label': `${K.name}, 레벨 ${c.level}, ${place}`, 'aria-pressed': tower ? String(on) : null, tap: () => { if (busy) return; if (!tower) return end({ act: 'play', slot: c.slot }); if (ask !== null || !on) { ask = null; if (!on) choose(c); snd('click'); draw(); } } }, crest,
          el('span.ch-t', null, hot && !one && list.length > 1 ? el('small.ch-l', { text: '마지막 캐릭터' }) : '', el('span.ch-h', null, el('b', { text: K.name }), el('span', { text: `레벨 ${c.level}` })), el('span.ch-w', { text: place }), el('span.ch-i', null, stat), souls.length ? el('span.ch-so', { role: 'img', 'aria-label': `흡수한 힘 ${souls.length}개` }, souls.map(id => el('i', { style: { '--ac': SOULS[id].color }, svg: svg(SOULS[id].icon) }))) : '')));
        if (del && !one) li.append(el('button.ch-x', { 'aria-label': `${K.name} 지우기`, tap: v => setAsk(c, !v.pointerId) }, '지우기')); return li;
      }
      function draw() {
        const hot = lastOf(list, last), top = box.scrollTop, mine = [hot, ...list.filter(c => c !== hot)].filter(Boolean), free = tower ? 0 : Math.max(0, max - mine.length); s.el.classList.toggle('none', !mine.length); count.textContent = `${mine.length} / ${max}`;
        box.replaceChildren(...mine.map(c => card(c, c === hot)), ...Array.from({ length: free }, (_, i) => el('li.ch-c.free' + (i ? '' : '.first'), null, el('button.ch-go', { tap: () => end({ act: 'new' }) }, el('span.ch-p', { 'aria-hidden': 'true' }), el('b', { text: '새 캐릭터' }))))); box.scrollTop = top; if (tower) steps();
      }
      function steps() {
        if (!sel) { foot.replaceChildren(el('p.note', { text: '탑에 오를 캐릭터가 없어요.' })); return; } const F = floors(sel), x = foot.querySelector('.ch-fl')?.scrollLeft;
        const row = el('div.ch-fl', { 'data-scroll': 'x', role: 'radiogroup', 'aria-label': '시작할 층' }, F.map(f => el('button.ch-fb' + (f === floor ? '.on' : ''), { role: 'radio', 'aria-checked': String(f === floor), 'data-floor': String(f), tap: () => { if (f === floor) return; floor = f; snd('click'); steps(); } }, el('b', { text: String(f) }), '층')));
        foot.replaceChildren(el('div.ch-big', null, el('b', { text: String(floor) }), el('span', null, '층부터', el('small', { text: sel.tower > 0 ? `최고 ${sel.tower}층` : '첫 도전' }), gifts(sel, floor) ? el('small', { text: `은총 ${gifts(sel, floor)}개` }) : '')), F.length > 1 ? row : el('p.ch-1', { text: '5층을 넘으면 6층에서 시작할 수 있어요.' }), el('button.plaque.wax.wide', { tap: () => end({ act: 'play', slot: sel.slot, floor }) }, one ? '오르기' : `${ro(CLASSES[sel.cls].name)} 오르기`));
        if (x === undefined) row.scrollLeft = 1e5; else row.scrollLeft = x; const on = row.querySelector('.on'); if (on && (on.offsetLeft < row.scrollLeft || on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2;
      }
      s.key = k => {
        if (k === 'Escape') { if (ask !== null) setAsk(null); else back(); return; } if (ask !== null || busy) return;
        if (k === 'Enter') { const c = tower ? sel : lastOf(list, last); if (c) end(tower ? { act: 'play', slot: c.slot, floor } : { act: 'play', slot: c.slot }); else if (!tower) end({ act: 'new' }); } else if (tower && (k === 'ArrowLeft' || k === 'ArrowRight') && sel) { const F = floors(sel), n = F[F.indexOf(floor) + (k === 'ArrowLeft' ? -1 : 1)]; if (n) { floor = n; snd('click'); steps(); } }
      }; draw();
    });
  }
  return { chars };
}
