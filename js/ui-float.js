// 화면 위에 뜨는 것들(2D 캔버스 한 장): 피해 숫자, 적 체력줄, 바닥 아이템 이름표. 글자는 미리 그려 둔 조각을 옮기기만 한다.
import { KO } from './lang.js';
import { G, clamp } from './core.js';
import { AFFIXES } from './data.js';
import { getControls } from './ui-controls.js';
const NUM = '"IBM Plex Sans KR","Apple SD Gothic Neo","Noto Sans KR",sans-serif', KOR = (KO ? '' : 'Grenze,') + '"Song Myung","Noto Serif KR","Apple SD Gothic Neo",serif';
/** size(px), 굵기, 테두리, 수명, 처음 속도(px/s), 중력, 튀는 배율 */
const KIND = {
  hit: { s: 19, w: 700, o: 4, life: .72, vx: 34, vy: -92, g: 190, pop: 1.35 }, crit: { s: 36, w: 700, o: 6, life: 1.05, vx: 16, vy: -60, g: 46, pop: 2.3 }, dot: { s: 14, w: 700, o: 3, life: .6, vx: 14, vy: -46, g: 0, pop: 1 },
  hurt: { s: 25, w: 700, o: 5, life: .9, vx: -46, vy: -70, g: 210, pop: 1.7, c: '#ff4a38' }, heal: { s: 20, w: 700, o: 4, life: 1, vx: 0, vy: -48, g: 0, pop: 1.25, c: '#8ff08a' }, gold: { s: 17, w: 700, o: 4, life: .95, vx: 0, vy: -44, g: 0, pop: 1.2, c: '#ffd84a' }, info: { s: 23, w: 400, o: 5, life: 1.15, vx: 0, vy: -34, g: 0, pop: 1.5, c: '#fff0c9', f: KOR },
};
const MAX = 40, P = { x: 0, y: 0, on: false };
export function createFloat() {
  const cv = document.createElement('canvas'); cv.className = 'float'; cv.setAttribute('aria-hidden', 'true'); const g = cv.getContext('2d'); let D = 1, U = 1, W = 0, H = 0, dirty = false, loot = [];
  const size = () => { const C = getControls(); D = Math.min(2, devicePixelRatio || 1); U = C.bar ? C.scale : 1; W = innerWidth; H = innerHeight; cv.width = Math.round(W * D); cv.height = Math.round(H * D); names.clear(); }; const names = new Map(), foeTag = new WeakMap();
  const pool = Array.from({ length: MAX }, () => ({ on: false, c: document.createElement('canvas'), w: 0, h: 0 })); let seq = 0;
  const lighter = (c, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('');
  function render(c, text, font, px, o, col, plate) {
    px *= U; o *= U;
    const k = c.getContext('2d'); k.font = `${font[0]} ${px * D}px ${font[1]}`; const pad = plate ? 7 * D : (o + 2) * D, w = Math.ceil(k.measureText(text).width + pad * 2), h = Math.ceil(px * D * (plate ? 1.5 : 1.35) + (plate ? 0 : o * D)); c.width = w; c.height = h; k.font = `${font[0]} ${px * D}px ${font[1]}`; k.textBaseline = 'middle'; k.textAlign = 'center'; k.lineJoin = 'round';
    if (plate) { k.fillStyle = '#0b0908d8'; k.fillRect(0, 0, w, h); k.fillStyle = col; k.globalAlpha = .75; k.fillRect(0, 0, 2 * D, h); k.fillRect(w - 2 * D, 0, 2 * D, h); k.globalAlpha = 1; k.fillText(text, w / 2, h * .53); return; }
    k.strokeStyle = '#0a0503'; k.lineWidth = o * D; k.strokeText(text, w / 2, h / 2); const q = k.createLinearGradient(0, h * .2, 0, h * .85); q.addColorStop(0, lighter(col, .75)); q.addColorStop(.55, col); q.addColorStop(1, col); k.fillStyle = q; k.fillText(text, w / 2, h / 2);
  }
  const fmt = t => typeof t !== 'number' ? String(t) : t >= 1e4 ? KO ? (t / 1e4).toFixed(t >= 1e5 ? 0 : 1) + '만' : t >= 1e6 ? (t / 1e6).toFixed(t >= 1e7 ? 0 : 1) + 'M' : (t / 1e3).toFixed(t >= 1e5 ? 0 : 1) + 'K' : String(Math.round(t));
  const names2 = (text, col) => { const id = text + col; let c = names.get(id); if (!c) { if (names.size > 60) names.clear(); c = document.createElement('canvas'); render(c, text, [500, NUM], 13, 0, col, true); names.set(id, c); } return c; };

  /** ui.number: 월드 좌표에 숫자를 띄운다 */
  function number(x, y, z, text, kind = 'hit', color) {
    const K = KIND[kind] || KIND.hit; let s = pool.find(p => !p.on); if (!s) { for (const p of pool) if (p.kind !== 'crit' && (!s || p.id < s.id)) s = p; s ||= pool[0]; }
    const px = typeof text === 'number' && kind === 'crit' ? K.s + clamp(Math.log10(Math.max(1, text)) - 1.4, 0, 2) * 5 : K.s; render(s.c, kind === 'heal' && typeof text === 'number' ? '+' + fmt(text) : fmt(text), [K.w, K.f || NUM], px, K.o, K.c || (/^#[0-9a-f]{6}$/i.test(color) ? color : '#ffe9c9'));
    s.on = true; s.id = ++seq; s.kind = kind; s.K = K; s.x = x; s.y = y; s.z = z; s.t = 0; s.dx = 0; s.dy = 0; s.vx = K.vx > 0 ? (Math.random() * 2 - 1) * K.vx : K.vx; s.vy = K.vy * (.85 + Math.random() * .3); s.rot = kind === 'crit' ? (Math.random() - .5) * .16 : 0; dirty = true;
  }
  const screen = (x, y, z) => { const q = G.gfx?.screen?.(x, y, z, P) || P; P.x = q.x; P.y = q.y; P.on = q.on; return P.on !== false && P.x > -60 && P.x < W + 60 && P.y > -60 && P.y < H + 60; };

  function bars() {
    const h = G.hero; if (!h) return; let n = 0;
    for (const f of G.foes) {
      if (f.dead || f.hidden || f.boss || f.prop || n > 17) continue; const el = f.elite?.length, hurt = f.hp < f.maxHp && G.time - (f.lastHit ?? -9) < 4; if (!hurt && !(el && f.awake !== false)) continue; const dx = f.x - h.x, dz = f.z - h.z; if (dx * dx + dz * dz > 260 || !screen(f.x, (f.h || 1.8) + .45, f.z)) continue;
      n++; dirty = true; const w = (el ? 64 : f.type === 'brute' ? 56 : 36) * D * U, t = (el ? 6 : 4) * D * U, x = Math.round(P.x * D - w / 2), y = Math.round(P.y * D), k = clamp(f.hp / f.maxHp, 0, 1); f.uiHp = Math.max(k, (f.uiHp ?? k) - .012);
      g.fillStyle = '#070504'; g.fillRect(x - D, y - D, w + 2 * D, t + 2 * D); g.fillStyle = '#e9d9b2'; g.fillRect(x, y, w * f.uiHp, t); g.fillStyle = el ? '#e8862a' : '#c42a1f'; g.fillRect(x, y, w * k, t); g.fillStyle = '#ffffff30'; g.fillRect(x, y, w * k, t * .4); if (f.shield > 0) { g.fillStyle = '#c4ffd0'; g.fillRect(x, y - 2 * D, w * clamp(f.shield / (f.shieldMax || f.maxHp * .4), 0, 1), 2 * D); }
      if (el && !f.horde /* 제단의 시련: 정예가 여럿이라 이름은 적지 않는다 */) { let c = foeTag.get(f); if (!c) { c = document.createElement('canvas'); const a = AFFIXES[f.elite[0]]; render(c, f.name, [500, NUM], 13, 4, a?.color || '#ffd84a'); foeTag.set(f, c); } g.drawImage(c, Math.round(P.x * D - c.width / 2), y - c.height - 1 * D); }
    }
  }
  const boxes = [];
  function labels() {
    const h = G.hero; if (!loot.length || !h) return; boxes.length = 0; const near = loot.length > 10 ? [...loot].sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).slice(0, 10) : loot;
    for (const l of near) { if (!screen(l.x, (l.y || 0) + .55, l.z)) continue; const c = names2(l.name, l.color || '#ffffff'), w = c.width, t = c.height; const x = Math.round(clamp(P.x * D - w / 2, 2 * D, cv.width - w - 2 * D)); let y = Math.round(P.y * D - t); for (let i = 0; i < 10; i++) { const b = boxes.find(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + t + D && y + t + D > b[1]); if (!b) break; y = b[1] - t - 2 * D; } boxes.push([x, y, w]); g.drawImage(c, x, y); dirty = true; }
  }
  function draw(dt) {
    if (!W) size(); if (dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, cv.width, cv.height); dirty = false; }
    bars(); labels();
    for (const s of pool) {
      if (!s.on) continue; s.t += dt; const K = s.K, k = s.t / K.life; if (k >= 1) { s.on = false; dirty = true; continue; } s.vy += K.g * dt; s.dx += s.vx * dt; s.dy += s.vy * dt; if (!screen(s.x, s.y, s.z)) continue; dirty = true;
      const a = s.t / .13, z = a < 1 ? K.pop + (1 - K.pop) * (1 - (1 - a) ** 3) : s.kind === 'crit' ? 1 + .06 * Math.sin(Math.min(1, (a - 1) * .5) * Math.PI) : 1; g.globalAlpha = k > .65 ? (1 - k) / .35 : 1; g.setTransform(z, s.rot * z, -s.rot * z, z, (P.x + s.dx) * D, (P.y + s.dy) * D); g.drawImage(s.c, -s.c.width / 2, -s.c.height / 2);
    }
    if (dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
  }
  addEventListener('resize', size); document.fonts?.load?.(`700 20px "IBM Plex Sans KR"`, '0123456789+만').catch(() => {}); document.fonts?.load?.(KO ? '400 20px "Song Myung"' : '400 20px Grenze', '간파무적!').catch(() => {});
  return { el: cv, number, draw, loot: l => { loot = l || []; }, clear() { for (const s of pool) s.on = false; loot = []; dirty = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); } };
}
