// 악마의 목소리: 떨리는 글자, 문장, 타락 눈금. 대화·속삭임·흡수 화면이 함께 쓴다.
import { tr } from './lang.js';
import { DEMONS, TAINT } from './story.js';
import { G, clamp } from './core.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
export const demonOf = cls => { const c = DEMONS[cls] ? cls : DEMONS[G.hero?.cls] ? G.hero.cls : 'knight'; return { ...DEMONS[c], cls: c, icon: 'demon_' + c }; };
/** 한 글자씩 번져 나오고 가늘게 떨리는 말. 낱말 단위로 줄이 바뀐다 */
export function voice(text, cls = '') { let i = 0; return el('span.voice' + cls, { role: 'text', 'aria-label': text }, String(text).split(' ').flatMap((w, n) => [n ? ' ' : null, el('span.vw', { 'aria-hidden': 'true', style: { '--w': n } }, [...w].map(c => el('i', { style: { '--i': i++ } }, c)))])); }
/** 문장 + 말. o.name을 주면 이름도 적는다 */
export const say = (D, text, o = {}) => el('div.say' + (o.cls || ''), { style: { '--ac': D.color } }, el('span.say-ic', { svg: svg(D.icon) }), el('div', null, o.name ? el('b', { text: o.name === true ? D.name : o.name }) : '', el('p', null, voice(text))));
/** 타락 눈금 셋 */
export const taintNow = () => clamp(Math.round(G.hero?.taint || 0), 0, 3);
export function taintMeter(now = taintNow()) { return el('div.taint', { role: 'img', 'aria-label': tr`타락 ${now} / 3, ${TAINT[now]}` }, el('span.tn-p', null, [0, 1, 2].map(i => el('i' + (i < now ? '.on' : '')))), el('b', { text: TAINT[now] })); }
