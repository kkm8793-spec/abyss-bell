// 언어: 코드에는 한국어를 그대로 적고 tr()로 감싼다. 다른 언어는 js/text-<언어>.js의 { 한국어: 번역 } 표에서 찾는다(lang/<언어>/*.json에서 tools/lang.mjs가 만든다).
// 어떤 언어로 열지는 index.html이 가장 먼저 정하고 표를 받아 globalThis에 올려 둔다. 여기서 기다리지 않는다(모듈마다 await가 얽히면 사파리가 순서를 놓친다).
// 바꾸면 페이지를 새로 연다. 그래서 data.js처럼 불러올 때 한 번만 만드는 글도 늘 맞는 언어다.
const D = globalThis.ABYSS_TEXT || null;
export const LANGS = { en: 'English', ko: '한국어' };
export const lang = D ? globalThis.ABYSS_LANG : 'ko', KO = lang === 'ko';
const th = n => { const a = Math.abs(n) % 100, b = a % 10; return n + (a > 10 && a < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][b] || 'th'); };
/** {0} 값, {0#} 1st·2nd, {0|enemy|enemies} 수에 맞는 말(값은 적지 않는다) */
const fill = (s, v) => s.replace(/\{(\d+)(#|\|([^|}]*)\|([^}]*))?\}/g, (_, i, k, one, many) => !k ? v[i] : k === '#' ? th(+v[i]) : String(v[i]).replace(/,/g, '') === '1' ? one : many);
const lost = new Set();
/** tr('글') 또는 tr`글 ${값}`. 번역이 없으면 한국어가 그대로 나온다 */
export function tr(s, ...v) {
  if (typeof s === 'string') { if (!D) return s; const t = D[s]; if (t === undefined) lost.add(s); return t ?? s; }
  if (!D) { let o = s[0]; for (let i = 0; i < v.length; i++) o += v[i] + s[i + 1]; return o; }
  let k = s[0]; for (let i = 0; i < v.length; i++) k += `{${i}}` + s[i + 1]; const t = D[k]; if (t === undefined) lost.add(k); return fill(t ?? k, v);
}
/** 번역이 빠진 글(시험용) */ export const missing = () => [...lost];
/** 고른 언어를 기억하고 새로 연다 */
export function setLang(l) { if (!LANGS[l] || l === lang) return; try { localStorage.setItem('abyss-lang', l); } catch { /* 저장소를 못 쓰면 주소로 넘긴다 */ } const u = new URL(location.href); u.searchParams.delete('lang'); try { if (localStorage.getItem('abyss-lang') !== l) u.searchParams.set('lang', l); } catch { u.searchParams.set('lang', l); } location.replace(u.href); if (u.href === location.href) location.reload(); }
// 한국어 조사. 다른 언어에서는 낱말만 돌려준다
const tail = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c < 0 || c > 11171 ? 0 : c % 28; };
/** 이/가 */ export const iga = w => KO ? w + (tail(w) ? '이' : '가') : w;
/** 을/를 */ export const eul = w => KO ? w + (tail(w) ? '을' : '를') : w;
/** 과/와 */ export const wa = w => KO ? w + (tail(w) ? '과' : '와') : w;
/** 으로/로 */ export const ro = w => KO ? w + (tail(w) && tail(w) !== 8 ? '으로' : '로') : w;
