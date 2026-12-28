// 스킬 설명: 가방의 스킬 탭, PC에서 스킬 칸에 마우스를 올렸을 때 뜨는 쪽지
import { tr } from './lang.js';
import { G } from './core.js';
import { CLASSES, TWISTS } from './data.js';
import { skillOf } from './pact.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { KEYS } from './ui-controls.js';

const sec = v => Math.round(v * 10) / 10;
/** 스킬 한 장. i: 0 기본 공격, 1~3 스킬, 4 궁극기, 5·6 흡수한 힘. 대기시간은 특성과 장비로 줄어든 지금 값이다 */
export function skillInfo(h, i) {
  const S = skillOf(h, i); if (!S) return null; const C = CLASSES[h.cls], cd = sec(h.cdMax?.[i] || S.cd), own = i > 4 && TWISTS[h.equip[i - 5]]?.[h.cls];
  const how = !i ? tr('기본 공격') : i > 4 ? tr`흡수한 힘, 대기 ${cd}초` : S.ult ? tr`궁극기, 대기 ${cd}초` : S.cost ? tr`${C.res} ${S.cost}, 대기 ${cd}초` : tr`대기 ${cd}초`;
  return el('div.sk-i' + (S.ult ? '.ult' : ''), i > 4 ? { style: { '--ac': S.color } } : null, el('span.sk-ic', { svg: svg(S.icon) }), el('div', null, el('h3', null, el('span', { text: S.name }), el('kbd', { text: KEYS[i ? 's' + i : 'attack'] })), el('small', { text: how }), el('p', { text: S.desc }), own ? el('p.sk-o', null, el('b', { text: C.name }), ' ', own) : ''));
}
/** 마우스를 스킬 칸에 잠깐 올려 두면 설명이 뜬다. 싸움을 가리지 않게 금방 스친 것은 넘긴다 */
export function createSkillTip(C, root, may) {
  const tip = el('div.sk-tip', { role: 'tooltip' }); let t = 0, on = null; root.append(tip);
  const hide = () => { clearTimeout(t); on = null; tip.classList.remove('on'); };
  const show = (e, i) => { const h = G.hero, card = C.bar && h && may() && skillInfo(h, i); if (!card) return; on = e; tip.replaceChildren(card); const r = e.getBoundingClientRect(), w = Math.min(360, innerWidth - 24); tip.style.width = w + 'px'; tip.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.bottom = innerHeight - r.top + 14 + 'px'; tip.classList.add('on'); };
  for (const [k, i] of [['attack', 0], ['s1', 1], ['s2', 2], ['s3', 3], ['s4', 4], ['s5', 5], ['s6', 6]]) { const e = C.b[k].e; e.addEventListener('pointerenter', v => { if (v.pointerType !== 'mouse') return; clearTimeout(t); t = setTimeout(show, 220, e, i); }); for (const q of ['pointerleave', 'pointerdown']) e.addEventListener(q, hide); }
  return { hide, tick() { if (on && (!may() || on.hidden)) hide(); } };
}
