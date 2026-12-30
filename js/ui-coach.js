// 조작 연습과 첫 안내가 쓰는 글상자: 한 줄 글, 단계 점, 건너뛰기, 눌러야 할 버튼의 고리, 문 쪽을 가리키는 화살표
import { tr } from './lang.js';
import { G } from './core.js';
import { el } from './ui-dom.js';
import { settings } from './ui-settings.js';
const root = document.documentElement;
/** 글 속의 [W]는 키 모양으로 그린다. 문장이 둘이면 문장 사이에서 줄을 바꾼다 */
const keyed = s => s.split('. ').flatMap((q, i, L) => [i ? ' ' : '', el('span', null, ...(q + (i < L.length - 1 ? '.' : '')).split(/\[([^\]]+)\]/).map((t, k) => k % 2 ? el('kbd', { text: t }) : t).filter(Boolean))]);

export function createCoach(hud, C) {
  const say = el('p'), sub = el('p.co-s'), pips = el('div.co-p', { 'aria-hidden': 'true' }), skip = el('button.co-skip', { tap: () => cur?.skip?.() }, tr('건너뛰기')), box = el('div.coach', { 'aria-live': 'polite' }, say, sub, pips, skip);
  const ring = el('i.co-ring'), thumb = el('i.co-thumb'), arrow = el('div.co-arrow', { svg: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 6L34 20L8 34L15 20Z" fill="#ffcf7a" stroke="#120b05" stroke-width="3" stroke-linejoin="round"/></svg>' });
  hud.el.append(arrow, box); let cur = null, look = '', here = null, goal = null, shown = false;
  const find = k => k === 'bag' ? hud.el.querySelector('.hbtn') : k ? C.b[k]?.e : null;
  function mark(k) { const e = find(k); if (here !== e) { here?.classList.remove('here'); here = e; } if (e) { e.classList.add('here'); if (ring.parentNode !== e) e.append(ring); } else ring.remove(); if (k === 'stick') C.base.append(thumb); else thumb.remove(); }
  return {
    /** o: { text(): 글, at: 'stick'|'attack'|'s1'|'dodge'|'potion'|'bag'|'s5'…, step, of: 단계 점, skip(): 건너뛰기, dim: 다른 버튼을 흐리게 }. null이면 치운다 */
    show(o) {
      cur = o; look = ''; hud.el.classList.toggle('coaching', !!o?.of); hud.el.classList.toggle('tipping', !!o && !o.of); C.el.classList.toggle('teach', !!o?.dim); if (!o) { box.classList.remove('on'); mark(null); return; }
      pips.hidden = !o.of; pips.replaceChildren(...Array.from({ length: o.of || 0 }, (_, i) => el(i < o.step ? 'i.on' : 'i'))); skip.hidden = !o.skip; box.classList.remove('on', 'good', 'now'); void box.offsetWidth; box.classList.add('on'); this.update();
    },
    /** 이번 단계를 해냈다 */
    good() { if (!cur) return; pips.children[cur.step]?.classList.add('on'); box.classList.add('good'); C.el.classList.remove('teach'); mark(null); },
    /** 글을 다시 읽는다. now: 바로 지금 눌러야 한다 */
    redo(now = false) { look = ''; box.classList.toggle('now', !!now); this.update(); },
    /** p: 가리킬 곳 {x, z}. null이면 치운다 */
    arrow(p) { goal = p; },
    get on() { return !!cur; },
    update() {
      const veil = G.mode !== 'play' || G.ui?.blocking; if (veil !== shown) { shown = veil; box.classList.toggle('veil', !!veil); }
      if (cur) { const k = (root.dataset.input || '') + settings.swap; if (k !== look) { look = k; say.replaceChildren(...keyed(cur.text())); const s = cur.sub?.() || ''; sub.hidden = !s; sub.replaceChildren(...keyed(s)); if (!box.classList.contains('good')) mark(cur.at); } }
      const h = G.hero, d = goal && h && !veil ? Math.hypot(goal.x - h.x, goal.z - h.z) : 0, on = d > 3.4 && !(cur && !cur.of); arrow.classList.toggle('on', on); if (!on) return;
      const q = G.gfx.screen(h.x, .9, h.z), x = goal.x - h.x, z = goal.z - h.z, a = Math.atan2((x + z) * .79, x - z), r = Math.min(innerWidth, innerHeight) * .1 + 34; arrow.style.transform = `translate3d(${(q.x + Math.cos(a) * r).toFixed(1)}px,${(q.y + Math.sin(a) * r).toFixed(1)}px,0) rotate(${a.toFixed(3)}rad)`;
    },
  };
}
