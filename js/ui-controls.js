// 조작부의 DOM과 배치. input.js(손가락 처리)와 ui.js(쿨다운 표시)가 같은 버튼을 함께 쓴다.
import { tr } from './lang.js';
import { G } from './core.js';
import { CLASSES, SOULS } from './data.js';
import { el } from './ui-dom.js';
import { ICONS, attackIcon, svg } from './ui-icons.js';
import { settings } from './ui-settings.js';

export const KEYS = { attack: tr('좌클릭'), s1: '1', s2: '2', s3: '3', s4: '4', s5: 'Z', s6: 'X', dodge: 'Space', potion: 'C', use: 'G' };
const TICKS = Array.from({ length: 16 }, (_, i) => `<path d="M50 3.4L51.6 7.4L50 9.6L48.4 7.4Z" transform="rotate(${i * 22.5} 50 50)"/>`).join('');
// 쇠고리(보통), 큰 고리(공격), 뿔 달린 고리(궁극기)
const RIM = `<svg class="rim" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46.5" fill="none" stroke="#080605" stroke-width="7"/><circle class="m" cx="50" cy="50" r="46.5" fill="none" stroke-width="4.6"/><circle cx="50" cy="50" r="48.4" fill="none" stroke="#fff1cc" stroke-width=".9" opacity=".5" stroke-dasharray="70 240" stroke-dashoffset="-150"/><g fill="#0b0806"><circle cx="17" cy="17" r="4.6"/><circle cx="83" cy="17" r="4.6"/><circle cx="17" cy="83" r="4.6"/><circle cx="83" cy="83" r="4.6"/></g><g class="mf"><circle cx="17" cy="17" r="3"/><circle cx="83" cy="17" r="3"/><circle cx="17" cy="83" r="3"/><circle cx="83" cy="83" r="3"/></g></svg>`;
const RIM_BIG = `<svg class="rim" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="#080605" stroke-width="8"/><circle class="m" cx="50" cy="50" r="46" fill="none" stroke-width="5.6"/><circle cx="50" cy="50" r="41" fill="none" stroke="#080605" stroke-width="1.6"/><g fill="#0b0806" opacity=".85">${TICKS}</g><circle cx="50" cy="50" r="48.4" fill="none" stroke="#fff1cc" stroke-width=".9" opacity=".55" stroke-dasharray="70 240" stroke-dashoffset="-150"/></svg>`;
const HORN = '<path d="M50 -12C54 -5 57 -1 64 3C59 5 54 7 50 11C46 7 41 5 36 3C43 -1 46 -5 50 -12Z"/>', CLAW = '<path d="M50 -5C52 0 55 3 60 5C56 6.5 53 7.5 50 10C47 7.5 44 6.5 40 5C45 3 48 0 50 -5Z"/>';
const RIM_ULT = `<svg class="rim" viewBox="0 0 100 100" aria-hidden="true"><g class="runes" fill="none" stroke-width="2.2"><circle cx="50" cy="50" r="55" stroke-dasharray="2 7.6"/></g><g fill="#080605" stroke="#080605" stroke-width="3.4" stroke-linejoin="round">${HORN}<g transform="rotate(120 50 50)">${CLAW}</g><g transform="rotate(240 50 50)">${CLAW}</g><g transform="rotate(62 50 50)">${CLAW}</g><g transform="rotate(-62 50 50)">${CLAW}</g></g><circle cx="50" cy="50" r="46.5" fill="none" stroke="#080605" stroke-width="8"/><circle class="m" cx="50" cy="50" r="46.5" fill="none" stroke-width="5"/><g class="mf">${HORN}<g transform="rotate(120 50 50)">${CLAW}</g><g transform="rotate(240 50 50)">${CLAW}</g><g transform="rotate(62 50 50)">${CLAW}</g><g transform="rotate(-62 50 50)">${CLAW}</g></g><path d="M50 -6L53 2L50 7L47 2Z" fill="var(--ac)"/><circle cx="50" cy="50" r="48.6" fill="none" stroke="#fff1cc" stroke-width=".9" opacity=".55" stroke-dasharray="70 240" stroke-dashoffset="-150"/></svg>`;

// 흡수한 힘: 안으로 이빨이 난 아가리. 바깥 가시는 빨아들이는 쪽으로 휜다
const TOOTH = '<path d="M44.500 7Q50 9 55.500 7Q52.500 12.500 50 18Q47.500 12.500 44.500 7Z"/>', BARB = '<path d="M42 5Q46-5 57-6Q51-1 54 5.500Z"/>', around = (n, a, s) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${a + i * 360 / n} 50 50)">${s}</g>`).join('');
export const RIM_SOUL = `<svg class="rim maw" viewBox="0 0 100 100" aria-hidden="true"><g class="barbs"><g fill="#080405" stroke="#080405" stroke-width="3" stroke-linejoin="round">${around(6, 30, BARB)}</g><g class="mb">${around(6, 30, BARB)}</g></g><circle cx="50" cy="50" r="45.500" fill="none" stroke="#080405" stroke-width="9"/><circle class="m" cx="50" cy="50" r="46" fill="none" stroke-width="4"/><g fill="#080405" stroke="#080405" stroke-width="2.400" stroke-linejoin="round">${around(10, 18, TOOTH)}</g><g class="mt">${around(10, 18, TOOTH)}</g></svg>`;
const SURGE = '<svg class="b-surge" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="54" fill="none" stroke="#080405" stroke-width="7"/><circle class="sg" cx="50" cy="50" r="54" fill="none" stroke-width="4.600" pathLength="100" transform="rotate(-90 50 50)"/></svg>';

function button(id, label, rim) {
  const ic = el('span.b-ic'), cd = el('span.b-cd'), num = el('span.b-num'), pips = el('span.b-pips'), key = el('kbd', { text: KEYS[id] });
  const e = el(`button.btn.b-${id}`, { 'data-b': id, 'aria-label': label, tabindex: '-1' }, el('span.b-face'), ic, cd, el('span.b-poor'), num, pips, key, el('span.b-flash')); e.insertAdjacentHTML('beforeend', rim); return { id, e, ic, cd, num, pips, key };
}
let C = null;
/** 조작부는 하나뿐이다. createUI든 createInput이든 먼저 부른 쪽이 만든다 */
export function getControls() {
  if (C) return C;
  const b = { attack: button('attack', tr('공격'), RIM_BIG), s1: button('s1', tr('스킬 1'), RIM), s2: button('s2', tr('스킬 2'), RIM), s3: button('s3', tr('스킬 3'), RIM), s4: button('s4', tr('궁극기'), RIM_ULT), s5: button('s5', tr('흡수한 힘 1'), RIM_SOUL + SURGE), s6: button('s6', tr('흡수한 힘 2'), RIM_SOUL + SURGE), dodge: button('dodge', tr('회피'), RIM), potion: button('potion', tr('물약'), RIM) };
  for (const k of ['s5', 's6']) { b[k].e.classList.add('soul'); b[k].e.hidden = true; b[k].soul = null; } b.dodge.ic.innerHTML = svg('dodge'); b.potion.ic.innerHTML = svg('potion');
  const stick = el('div.stick', null, el('div.st-base', { svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="#0c0a0899"/><circle cx="50" cy="50" r="47" fill="none" stroke="#080605" stroke-width="4"/><circle cx="50" cy="50" r="47" fill="none" stroke="#a37c45" stroke-width="2"/><circle cx="50" cy="50" r="30" fill="none" stroke="#a37c45" stroke-width=".8" opacity=".6" stroke-dasharray="3 4"/><g fill="#c39b5b"><path d="M50 5L55 13H45Z"/><path d="M50 5L55 13H45Z" transform="rotate(90 50 50)"/><path d="M50 5L55 13H45Z" transform="rotate(180 50 50)"/><path d="M50 5L55 13H45Z" transform="rotate(270 50 50)"/></g></svg>` }), el('div.st-knob', { svg: `<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" fill="#2c261e" stroke="#080605" stroke-width="3"/><circle cx="30" cy="30" r="25" fill="#4c4130"/><circle cx="30" cy="30" r="25" fill="none" stroke="#dcb673" stroke-width="2"/><path d="M12 22A20 20 0 0 1 38 11" fill="none" stroke="#fff1cc" stroke-width="2" opacity=".5"/><path d="M30 14L34 26L46 30L34 34L30 46L26 34L14 30L26 26Z" fill="#c39b5b"/></svg>` }));
  const pad = el('div.aimpad', { svg: `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" fill="#0a080755" stroke="var(--ac)" stroke-width="1.6" opacity=".9"/><circle cx="100" cy="100" r="60" fill="none" stroke="var(--ac)" stroke-width="1" stroke-dasharray="4 6" opacity=".6"/></svg>` }), needle = el('div.needle'), dot = el('div.aimdot'); pad.append(needle, dot);
  const cancel = el('div.cancel', null, el('span', { svg: svg('close') }), el('b', { text: tr('취소') })), use = el('button.usebtn.plaque', { 'data-b': 'use', tabindex: '-1' }, el('span.u-ic', { svg: svg('use') }), el('span.u-t'), el('kbd', { text: 'G' }));
  const e = el('div.controls', null, el('div.touch', { 'data-b': 'pad' }), stick, pad, ...Object.values(b).map(x => x.e), use, cancel);
  C = { el: e, b, stick, base: stick.firstChild, knob: stick.lastChild, pad, needle, dot, cancel, use, useText: use.children[1], cls: null, R: 56, aimR: 74, scale: 1, bar: false, hero: null, due: false };
  setClass('knight'); layout(); addEventListener('resize', layout); G.on('setting', s => { if (s.key === 'size' || s.key === 'swap') layout(); }); G.on('souls', () => setSouls()); return C;
}
/** 직업에 맞춰 아이콘과 이름을 바꾼다 */
export function setClass(cls) {
  setSouls(); if (!C || C.cls === cls || !CLASSES[cls]) return; C.cls = cls; const K = CLASSES[cls]; document.documentElement.style.setProperty('--ac', K.color);
  C.b.attack.ic.innerHTML = svg(attackIcon(cls)); C.b.attack.e.setAttribute('aria-label', K.skills[0].name);
  for (let i = 1; i <= 4; i++) { const s = K.skills[i], B = C.b['s' + i]; B.ic.innerHTML = ICONS[s.icon] ? svg(s.icon) : ''; B.e.setAttribute('aria-label', s.name); B.e.classList.toggle('hold', !!s.hold); }
}
/** 끼운 힘을 s5·s6에 비춘다. 빈 칸은 버튼이 아예 없다. 빈 칸이 채워지면 due로 두었다가 전투 화면이 보일 때 bearSouls가 터뜨린다 */
export function setSouls(h = G.hero) {
  if (!C) return; const fresh = C.hero !== h; C.hero = h; let moved = false;
  for (const i of [0, 1]) {
    const B = C.b['s' + (5 + i)], S = SOULS[h?.equip?.[i]], id = S ? h.equip[i] : null; if (fresh) B.e.classList.remove('due', 'born'); if (B.soul === id) continue; const was = B.soul; B.soul = id; moved = true; B.e.hidden = !S; if (!S) { B.e.classList.remove('due', 'born'); continue; }
    B.ic.innerHTML = svg(S.icon); B.e.style.setProperty('--ac', S.color); B.e.setAttribute('aria-label', S.name); if (!was && !fresh) { B.e.classList.remove('born'); B.e.classList.add('due'); }
  }
  C.due = ['s5', 's6'].some(k => C.b[k].e.classList.contains('due')); if (moved) layout();
}
/** 기다리던 버튼을 번쩍이며 띄운다 */
export function bearSouls() { C.due = false; for (const k of ['s5', 's6']) { const e = C.b[k].e; if (e.classList.contains('due')) { e.classList.remove('due'); e.classList.add('born'); } } }
/** 배치표: 모서리에서 버튼 중심까지(px, 크기 1 기준), 지름. 세로는 엄지가 닿는 두 겹 호, 가로는 낮게. 흡수한 힘(s5·s6)은 궁극기 양옆 */
const PORT = { attack: [66, 78, 88], dodge: [169, 60, 56], s1: [159, 128, 58], s2: [111, 174, 58], s3: [45, 182, 58], s4: [106, 248, 68], s5: [37, 248, 58], s6: [174, 260, 58], potion: [182, 198, 48], cancel: [54, 386, 64] };
const LAND = { attack: [70, 70, 88], dodge: [173, 50, 56], s1: [165, 118, 58], s2: [117, 165, 58], s3: [51, 174, 58], s4: [180, 196, 68], s5: [108, 228, 58], s6: [238, 156, 58], potion: [236, 94, 48], cancel: [282, 42, 64] };
/** 넓은 화면 + 키보드·마우스: 아래 가운데 한 줄. [바닥에서 y, 지름]. 숨은 칸은 건너뛰고 다시 가운데로 모은다 */
const BAR = { attack: [67, 60], s1: [67, 60], s2: [67, 60], s3: [67, 60], s4: [72, 72], s5: [67, 60], s6: [67, 60], dodge: [65, 52], potion: [65, 52] }, GAP = 8;
function barTable() { const ids = Object.keys(BAR).filter(k => !C.b[k].e.hidden), half = (ids.reduce((s, k) => s + BAR[k][1] + GAP, 0) - GAP) / 2, T = { cancel: [0, 170, 64] }; let x = -half; for (const k of ids) { const [y, d] = BAR[k]; T[k] = [x + d / 2, y, d]; x += d + GAP; } return { T, half }; }
export function layout() {
  if (!C) return; const w = innerWidth, h = innerHeight, kbm = document.documentElement.dataset.input === 'kbm', bar = kbm && w >= 820 && h >= 480, land = w > h, row = bar && barTable(), T = bar ? row.T : land ? LAND : PORT, R = document.documentElement;
  let k = { small: .9, normal: 1, large: 1.13 }[settings.size] * (bar ? 1 : Math.min(1.25, Math.max(1, Math.min(w, h) / 560))); if (!bar) { const lim = land ? Math.min((h - 116) / 258, w * .5 / 268) : (w * .515) / 200 * (settings.size === 'large' ? 1.13 : 1); k = Math.min(k, Math.max(.8, lim)); }
  if (bar) k = Math.min(1.5, Math.max(.9, h / 780, 1), w / (396 + row.half * 2)); if (bar) R.style.setProperty('--bw', (row.half + 18) + 'px'); R.style.setProperty('--bk', k.toFixed(3));
  C.bar = bar; C.scale = k; C.R = 54 * k; C.aimR = 74 * k; R.classList.toggle('bar', bar); R.classList.toggle('land', land); R.classList.toggle('swap', !!settings.swap && !bar); C.el.style.setProperty('--k', k);
  for (const id in T) { const e = id === 'cancel' ? C.cancel : C.b[id].e, [x, y, d] = T[id]; e.style.setProperty('--x', (x * k).toFixed(1) + 'px'); e.style.setProperty('--y', (y * k).toFixed(1) + 'px'); e.style.setProperty('--d', Math.round(d * k) + 'px'); }
  C.onlayout?.();
}
/** 마지막으로 쓴 입력 장치. 키 안내와 PC용 배치가 여기에 따라 바뀐다 */
export function setDevice(d) { const R = document.documentElement; if (R.dataset.input === d) return; R.dataset.input = d; layout(); }
if (typeof document !== 'undefined') document.documentElement.dataset.input = matchMedia('(hover: hover) and (pointer: fine)').matches ? 'kbm' : 'touch';
