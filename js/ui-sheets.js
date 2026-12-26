// 메뉴 판의 공통 뼈대: 쌓기, 닫기, 뒤로가기, 멈춤 알림
import { tr } from './lang.js';
import { G } from './core.js';
import { el, tap } from './ui-dom.js';
import { svg } from './ui-icons.js';
export const snd = n => { try { G.audio?.play(n, { vol: .6 }); } catch { /* 소리 준비 전 */ } };
export function createSheets(root) {
  const stack = []; let was = false;
  const tell = () => { const b = stack.length > 0; document.documentElement.classList.toggle('scene', stack.some(s => s.sticky)); if (b !== was) { was = b; document.documentElement.classList.toggle('menu', b); G.emit('blocking', b); } };
  /** o: {cls, title, bare(테두리 없음), sticky(Esc·닫기 불가), onClose, icon} */
  function open(id, o = {}) {
    const body = el('div.sh-body', o.noscroll ? null : { 'data-scroll': '' }), head = o.title ? el('header.sh-head', null, el('h2', { text: o.title }), o.extra || '', o.sticky ? '' : el('button.sh-x', { 'aria-label': tr('닫기'), tap: () => s.close() }, el('span', { svg: svg('close') }))) : '';
    const panel = el(o.bare ? 'div.sh-bare' : 'div.sh-panel', null, head, body), e = el('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || o.label || '' }, el('div.sh-back'), panel); if (o.cls) e.classList.add(...o.cls.split(' ')); if (!o.sticky) tap(e.firstChild, () => { if (innerWidth >= 820) s.close(); });
    const s = { id, el: e, panel, body, head, sticky: !!o.sticky, at: performance.now(), closed: false, draw: null, key: o.key, close(silent) { if (s.closed) return; s.closed = true; const i = stack.indexOf(s); if (i >= 0) stack.splice(i, 1); e.classList.add('out'); setTimeout(() => e.remove(), 200); if (!silent) snd('close'); tell(); o.onClose?.(); } };
    stack.push(s); root.append(e); tell(); return s;
  }
  return { open, get top() { return stack[stack.length - 1] || null; }, get count() { return stack.length; }, find: id => stack.find(s => s.id === id), refresh() { for (const s of [...stack]) s.draw?.(); }, /** force면 대화·선택 화면까지 닫는다(그 약속은 끝나지 않으니 시험용) */ closeAll(force) { for (const s of [...stack]) if (force || !s.sticky) s.close(true); } };
}
