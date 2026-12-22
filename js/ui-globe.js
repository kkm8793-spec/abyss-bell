// 유리구 안에서 출렁이는 액체. 값이 바뀌면 기울고 튄다. 초당 24번만 그린다.
import { clamp } from './core.js';
import { REDUCED } from './ui-dom.js';
const TAU = Math.PI * 2, hex = (c, t, to = 255) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
export const RING = big => `<svg class="g-ring" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="gr${big}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9b5"/><stop offset=".3" stop-color="#b98845"/><stop offset=".62" stop-color="#5d3d1c"/><stop offset="1" stop-color="#a5763a"/></linearGradient></defs><circle cx="60" cy="60" r="51" fill="none" stroke="#070504" stroke-width="13"/><circle cx="60" cy="60" r="51" fill="none" stroke="url(#gr${big})" stroke-width="8"/><circle cx="60" cy="60" r="46.6" fill="none" stroke="#070504" stroke-width="1.8"/><circle cx="60" cy="60" r="51" fill="none" stroke="#1a1009" stroke-width="2.4" stroke-dasharray="1.6 9.08" opacity=".7"/>
<g fill="url(#gr${big})" stroke="#070504" stroke-width="1.6" stroke-linejoin="round">${big ? '<path d="M60 -1C67 0 68 6 69 11L74 16V19H46V16L51 11C52 6 53 0 60 -1Z"/>' : '<path d="M60 3L67 11L60 19L53 11Z"/>'}<path d="M9 74C1 88 12 107 30 112C24 106 21 100 22 94C13 90 9 83 9 74Z"/><path d="M111 74C119 88 108 107 90 112C96 106 99 100 98 94C107 90 111 83 111 74Z"/><path d="M42 109Q60 119 78 109L72 117Q60 122 48 117Z"/></g></svg>`;
export function createGlobe(color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.className = 'g-liq'; let S = 0, base = null, over = null, col = color, lv = 1, v = 0, tilt = 0, tv = 0, hot = 0, t = Math.random() * 9, acc = 1, light, deep; const bub = Array.from({ length: 5 }, () => ({ x: Math.random(), y: Math.random(), v: .1 + Math.random() * .25 }));
  function setup(px) {
    S = px; c.width = c.height = S; light = hex(col, .45); deep = hex(col, .72, 0); const mk = f => { const o = document.createElement('canvas'); o.width = o.height = S; f(o.getContext('2d')); return o; }, r = S / 2;
    base = mk(k => { const q = k.createRadialGradient(r, r * .8, r * .1, r, r, r); q.addColorStop(0, hex(col, .84, 0)); q.addColorStop(.75, '#0d0a09'); q.addColorStop(1, '#040303'); k.fillStyle = q; k.beginPath(); k.arc(r, r, r, 0, TAU); k.fill(); });
    over = mk(k => { k.beginPath(); k.arc(r, r, r, 0, TAU); k.clip(); let q = k.createRadialGradient(r, r * .9, r * .5, r, r, r); q.addColorStop(0, '#00000000'); q.addColorStop(.7, '#00000040'); q.addColorStop(1, '#000000cc'); k.fillStyle = q; k.fillRect(0, 0, S, S); q = k.createLinearGradient(r * .5, r * .1, r * .9, r * .9); q.addColorStop(0, '#ffffffb8'); q.addColorStop(1, '#ffffff00'); k.fillStyle = q; k.beginPath(); k.ellipse(r * .68, r * .45, r * .42, r * .23, -.62, 0, TAU); k.fill(); k.fillStyle = '#ffffffd0'; k.beginPath(); k.ellipse(r * .47, r * .5, r * .07, r * .045, -.8, 0, TAU); k.fill(); k.strokeStyle = light; k.globalAlpha = .5; k.lineWidth = r * .05; k.beginPath(); k.arc(r, r, r * .9, .5, 1.5); k.stroke(); });
  }
  const wave = (amp, ph, off, y) => { const r = S / 2; g.beginPath(); g.moveTo(0, S); for (let i = 0; i <= 12; i++) { const x = i / 12; g.lineTo(x * S, y + off + Math.sin(x * 6.2 + ph) * amp + (x - .5) * tilt * r); } g.lineTo(S, S); g.closePath(); };
  return {
    el: c, set color(x) { if (x !== col) { col = x; S = 0; } }, bump(k) { tv += (Math.random() < .5 ? -1 : 1) * k; hot = Math.max(hot, k * .8); },
    /** k 0..1 목표 높이 */
    draw(dt, k, px, still) {
      if (px !== S || !base) setup(px); acc += dt; if (acc < .041) return; const d = Math.min(.08, acc); acc = 0; const want = clamp(k, 0, 1), far = want - lv; if (still && Math.abs(far) < .001) return; if (Math.abs(far) > .05) tv += far * d * 9;
      v += (far * 60 - v * 11) * d; lv = clamp(lv + v * d, 0, 1); tv += (-tilt * 46 - tv * 3.4) * d; tilt = clamp(tilt + tv * d, -.6, .6); hot = Math.max(0, hot - d * 2.4); if (!REDUCED) t += d;
      const r = S / 2, y = S * (1 - lv * .94 - .03), amp = lv < .01 || lv > .995 ? 0 : r * (.035 + Math.min(.08, Math.abs(tv) * .05)); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(r, r, r - .5, 0, TAU); g.clip(); g.drawImage(base, 0, 0);
      if (lv > .004) {
        wave(amp * 1.3, t * 1.7 + 2, -r * .05, y); g.fillStyle = hex(col, .4, 0); g.fill(); wave(amp, t * 2.3, 0, y); const q = g.createLinearGradient(0, y, 0, S); q.addColorStop(0, light); q.addColorStop(.16, col); q.addColorStop(1, deep); g.fillStyle = q; g.fill(); g.save(); g.clip();
        g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const a = t * (.35 + i * .13) + i * 2.1, bx = r + Math.cos(a) * r * .5, by = r * 1.25 + Math.sin(a * 1.3) * r * .5, R = r * .55, m = g.createRadialGradient(bx, by, 0, bx, by, R); m.addColorStop(0, light + '50'); m.addColorStop(1, light + '00'); g.fillStyle = m; g.fillRect(bx - R, by - R, R * 2, R * 2); }
        g.fillStyle = light; for (const b of bub) { b.y -= b.v * d; if (b.y < 0) { b.y = 1; b.x = .2 + Math.random() * .6; } g.globalAlpha = .5; g.beginPath(); g.arc(b.x * S + Math.sin(t * 3 + b.v * 40) * r * .05, y + b.y * (S - y), Math.max(.8, r * .025), 0, TAU); g.fill(); } g.restore(); g.globalAlpha = .9; g.strokeStyle = hex(col, .72); g.lineWidth = Math.max(1, r * .035); g.beginPath(); for (let i = 0; i <= 12; i++) { const x = i / 12; g.lineTo(x * S, y + Math.sin(x * 6.2 + t * 2.3) * amp + (x - .5) * tilt * r); } g.stroke(); g.globalAlpha = 1;
      }
      if (hot > .01) { g.globalAlpha = Math.min(.7, hot); g.fillStyle = '#fff2dd'; g.fillRect(0, 0, S, S); g.globalAlpha = 1; } g.restore(); g.drawImage(over, 0, 0);
    },
  };
}
