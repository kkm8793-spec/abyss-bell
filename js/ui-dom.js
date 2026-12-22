// UI 공용 도구: DOM 만들기, 누르기 처리, 금속·양피지 질감. three.js에 의존하지 않는다(첫 화면이 먼저 떠야 하므로).
export const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** el('div.cls.cls2', {속성}, 자식...) 글은 항상 텍스트 노드로 들어간다 */
export function el(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props) for (const k in props) { const v = props[k]; if (v === undefined || v === null || v === false) continue; if (k === 'style') for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : e.style[s] = v[s]; else if (k === 'tap') tap(e, v); else if (k === 'text') e.textContent = v; else if (k === 'svg') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c); if (tag === 'button') e.type = 'button'; return e;
}
/** 여러 손가락이 닿아 있어도 확실히 눌리는 버튼. 브라우저의 click은 두 번째 손가락에서는 오지 않으므로 포인터로 직접 판정한다.
 *  메뉴가 손가락 밑에서 열려도 뒤늦게 온 유령 click은 무시한다(키보드·스크립트 click만 받는다). */
export function tap(e, fn) {
  let id = null, x = 0, y = 0; const off = () => { id = null; e.classList.remove('down'); };
  e.addEventListener('pointerdown', v => { if (e.disabled || (v.pointerType === 'mouse' && v.button)) return; id = v.pointerId; x = v.clientX; y = v.clientY; e.classList.add('down'); });
  e.addEventListener('pointermove', v => { if (v.pointerId === id && Math.hypot(v.clientX - x, v.clientY - y) > 24) off(); });
  e.addEventListener('pointerup', v => { if (v.pointerId !== id) return; off(); if (!e.disabled) fn(v); });
  for (const t of ['pointercancel', 'pointerleave', 'lostpointercapture']) e.addEventListener(t, v => { if (v.pointerId === id && v.pointerType !== 'mouse' && t === 'pointerleave' && e.contains(document.elementFromPoint(v.clientX, v.clientY))) return; if (v.pointerId === id && t !== 'lostpointercapture') off(); });
  e.addEventListener('click', v => { if (v.detail === 0 && !e.disabled) fn(v); }); return e;
}
const uri = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
/** 두드려 만든 청동 테두리(9조각). m: [어두운, 중간, 밝은] 금속색 */
function frame(m, { boss = true, thin = false } = {}) {
  const [d, c, l] = m, S = 96, w = thin ? 5 : 8, i = thin ? 3 : 4;
  // 변은 늘어나므로 길이 방향으로 균일하게, 모서리에만 장식
  const side = (r) => `<g transform="rotate(${r} 48 48)"><rect x="0" y="${i}" width="96" height="${w}" fill="${c}"/><rect x="0" y="${i}" width="96" height="1.2" fill="${l}"/><rect x="0" y="${i + w - 2}" width="96" height="2" fill="${d}"/><rect x="0" y="${i + w}" width="96" height="1.4" fill="#070504" opacity=".75"/><rect x="0" y="${i + w + 3.4}" width="96" height=".9" fill="${c}" opacity=".45"/></g>`;
  const corner = (r) => `<g transform="rotate(${r} 48 48)"><path d="M1 1H24Q21 7 16 8.5Q13 9.5 11.5 11.5Q9.5 13 8.5 16Q7 21 1 24Z" fill="${d}"/><path d="M2.4 2.4H21Q18.5 6 14.6 7.2Q11.6 8.2 9.8 9.8Q8.2 11.6 7.2 14.6Q6 18.5 2.4 21Z" fill="${c}"/><path d="M2.4 2.4H21L19.6 3.6H3.6V19.6L2.4 21Z" fill="${l}"/><path d="M13 13Q21 12 27 16.5Q21.5 15.8 18.6 18.6Q15.8 21.5 16.5 27Q12 21 13 13Z" fill="${c}"/><path d="M13 13Q21 12 27 16.5Q20 14.4 13 13Z" fill="${l}"/>${boss ? `<circle cx="7.6" cy="7.6" r="3.5" fill="${d}"/><circle cx="7.3" cy="7.2" r="2.7" fill="${c}"/><circle cx="6.5" cy="6.3" r="1.1" fill="${l}"/>` : ''}</g>`;
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${[0, 90, 180, 270].map(side).join('')}${[0, 90, 180, 270].map(corner).join('')}</svg>`);
}
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) return 'none'; draw(g, w, h); try { return `url(${c.toDataURL('image/png')})`; } catch { return 'none'; } }
let done = false;
/** 질감과 테두리를 CSS 변수로 올린다. 한 번만 */
export function skin() {
  if (done) return; done = true; const R = document.documentElement.style; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const speck = (g, n, size, col, a0, a1) => { for (let i = 0; i < n; i++) { g.globalAlpha = a0 + rnd() * (a1 - a0); g.fillStyle = col[Math.floor(rnd() * col.length)]; const r = rnd() * size + .4; g.fillRect(rnd() * g.canvas.width, rnd() * g.canvas.height, r, r * (.5 + rnd())); } g.globalAlpha = 1; };
  R.setProperty('--grain', canvas(160, 160, g => { speck(g, 2600, 1.3, ['#fff', '#000', '#000'], .02, .09); g.strokeStyle = '#fff'; g.lineWidth = .6; for (let i = 0; i < 26; i++) { g.globalAlpha = .03 + rnd() * .05; const x = rnd() * 160, y = rnd() * 160, a = rnd() * .5 - .25 + (rnd() < .5 ? 0 : 1.5), l = 8 + rnd() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }));
  R.setProperty('--parch', canvas(320, 320, g => {
    g.fillStyle = '#cdb98c'; g.fillRect(0, 0, 320, 320);
    const blot = (x, y, r, c, a) => { for (const ox of [-320, 0, 320]) for (const oy of [-320, 0, 320]) { if (x + ox + r < 0 || x + ox - r > 320 || y + oy + r < 0 || y + oy - r > 320) continue; const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, c); q.addColorStop(1, c.slice(0, 7) + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(0, 0, 320, 320); } };
    for (let i = 0; i < 26; i++) blot(rnd() * 320, rnd() * 320, 40 + rnd() * 90, i % 3 ? '#a98c58' : '#e6d6ae', .1 + rnd() * .16); for (let i = 0; i < 5; i++) blot(rnd() * 320, rnd() * 320, 14 + rnd() * 26, '#7a5a32', .1);
    speck(g, 2600, 1.4, ['#6b4d28', '#f3e7c6', '#8c6c3e'], .05, .16); g.lineWidth = .7; for (let i = 0; i < 150; i++) { g.strokeStyle = i % 2 ? '#7f6238' : '#efe0b8'; g.globalAlpha = .08 + rnd() * .13; const x = rnd() * 320, y = rnd() * 320, l = 5 + rnd() * 20, a = rnd() * 6.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + rnd() * 6, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }));
  R.setProperty('--iron', canvas(240, 240, g => {
    g.fillStyle = '#1d1b18'; g.fillRect(0, 0, 240, 240);
    for (let i = 0; i < 60; i++) { const x = rnd() * 240, y = rnd() * 240, r = 14 + rnd() * 40; for (const ox of [-240, 0, 240]) for (const oy of [-240, 0, 240]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, i % 3 ? '#0c0b0a' : '#37322a'); q.addColorStop(1, i % 3 ? '#0c0b0a00' : '#37322a00'); g.globalAlpha = .16; g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
    speck(g, 3000, 1.3, ['#000', '#5b5040', '#3f5a50'], .05, .2);
  }));
  R.setProperty('--frame', frame(['#3b2712', '#8a6535', '#dcb673'])); R.setProperty('--frame-iron', frame(['#0f0d0b', '#3d3830', '#7d7363'])); R.setProperty('--frame-thin', frame(['#2c1d0e', '#73542d', '#c39b5b'], { thin: true, boss: false })); R.setProperty('--frame-lit', frame(['#5a3514', '#c08a3c', '#ffe3a4']));
}
