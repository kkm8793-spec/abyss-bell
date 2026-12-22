// 미니맵. 지나온 칸만 오프스크린 캔버스에 한 번씩 그려 두고, 매 프레임은 회전해서 붙이기만 한다.
import { CELL } from './level-nav.js';
const K = 5, PAD = 3; // 캔버스 1m = 5px
const EDGE = 'rgba(226,190,120,.62)', GLOW = 'rgba(226,170,90,.13)', FILL = 'rgba(196,176,140,.085)';
export class MiniMap {
  constructor(g, things) { this.g = g; this.things = things; this.seen = new Uint8Array(g.W * g.H); this.n = 0; this.lx = 1e9; this.lz = 1e9; const c = this.cv = document.createElement('canvas'); c.width = g.W * CELL * K + PAD * 2; c.height = g.H * CELL * K + PAD * 2; this.c = c.getContext('2d'); this.b = [1e9, 1e9, -1e9, -1e9]; this.t = 0; }
  at(x, z) { const { g } = this, a = Math.floor((x - g.ox) / CELL), b = Math.floor((z - g.oz) / CELL); return a >= 0 && b >= 0 && a < g.W && b < g.H && this.seen[b * g.W + a] === 1; }
  reveal(x, z, r) { if (Math.hypot(x - this.lx, z - this.lz) < .6) return; this.lx = x; this.lz = z; const { g, seen } = this, cx = Math.floor((x - g.ox) / CELL), cz = Math.floor((z - g.oz) / CELL), n = Math.ceil(r / CELL), fresh = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = cx + i, b = cz + j; if (!g.isF(a, b) || seen[b * g.W + a]) continue; const px = g.ox + (a + .5) * CELL, pz = g.oz + (b + .5) * CELL; if (Math.hypot(px - x, pz - z) > r || !this.sight(x, z, px, pz)) continue; seen[b * g.W + a] = 1; fresh.push([a, b]); this.b = [Math.min(this.b[0], px), Math.min(this.b[1], pz), Math.max(this.b[2], px), Math.max(this.b[3], pz)]; } if (fresh.length) { this.n += fresh.length; this.draw(fresh); } }
  /** 벽만 보는 시야(기둥은 무시) */
  sight(x0, z0, x1, z1) { const { g } = this, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .5); for (let i = 1; i < n; i++) { const t = i / n; if (!g.nav.floorAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; }
  draw(cells) {
    const { g, c } = this, s = CELL * K, A = g.arena, X = a => a * s + PAD, inA = (a, b) => A && g.room[b * g.W + a] === 0; c.fillStyle = FILL; for (const [a, b] of cells) if (!inA(a, b)) c.fillRect(X(a), X(b), s, s);
    if (A && cells.some(([a, b]) => inA(a, b)) && !this.arc) { this.arc = 1; const cx = (0 - g.ox) * K + PAD, cz = (0 - g.oz) * K + PAD; c.fillStyle = FILL; c.beginPath(); c.arc(cx, cz, A.r * K, 0, 7); c.fill(); const gap = Math.asin(3 / A.r); for (const [w, st] of [[5, GLOW], [1.5, EDGE]]) { c.lineWidth = w; c.strokeStyle = st; c.beginPath(); c.arc(cx, cz, A.r * K, Math.PI / 2 + gap, Math.PI * 2.5 - gap); c.stroke(); } c.lineWidth = 1; c.strokeStyle = 'rgba(226,190,120,.2)'; c.beginPath(); c.arc(cx, cz, A.r * K * .55, 0, 7); c.stroke(); }
    const seg = []; for (const [a, b] of cells) { if (inA(a, b)) continue; if (!g.isF(a, b - 1)) seg.push([X(a), X(b), X(a + 1), X(b)]); if (!g.isF(a, b + 1)) seg.push([X(a), X(b + 1), X(a + 1), X(b + 1)]); if (!g.isF(a - 1, b)) seg.push([X(a), X(b), X(a), X(b + 1)]); if (!g.isF(a + 1, b)) seg.push([X(a + 1), X(b), X(a + 1), X(b + 1)]); }
    c.lineCap = 'round'; for (const [w, st] of [[5, GLOW], [1.5, EDGE]]) { c.lineWidth = w; c.strokeStyle = st; c.beginPath(); for (const q of seg) { c.moveTo(q[0], q[1]); c.lineTo(q[2], q[3]); } c.stroke(); }
  }
  /** ctx 좌표계(w×h) 안에 영웅 중심으로 그린다. scale: 1m당 px. full이면 드러난 전체가 들어오게 맞춘다 */
  paint(ctx, w, h, { x = 0, z = 0, yaw = 0, scale = 3, full = false } = {}) {
    const { g } = this, q = Math.SQRT1_2; let cx = x, cz = z, k = scale; if (full && this.n) { const [a, b, c, d] = this.b, W = c - a + 6, H = d - b + 6, ext = (W + H) * q; cx = (a + c) / 2; cz = (b + d) / 2; k = Math.min(w, h * 1.0) / ext * .98; k = Math.min(k, Math.min(w / ext, h / ext) * 1.0, 9); }
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.save(); ctx.transform(q * k, q * k, -q * k, q * k, 0, 0); ctx.scale(1 / K, 1 / K); ctx.imageSmoothingEnabled = true; ctx.drawImage(this.cv, (g.ox - cx) * K - PAD, (g.oz - cz) * K - PAD); ctx.restore();
    const P = (px, pz) => { const dx = px - cx, dz = pz - cz; return [(dx - dz) * q * k, (dx + dz) * q * k]; }, s = Math.max(.75, Math.min(1.5, k / 4)) * (full ? 1.25 : 1), pulse = .75 + .25 * Math.sin((this.t += .05)); ctx.lineJoin = 'round';
    for (const t of this.things) { if (t.type === 'urn' || t.type === 'bell' || t.type === 'gate' || t.used && t.type !== 'shrine' || !this.at(t.x, t.z)) continue; const [a, b] = P(t.x, t.z); if (Math.abs(a) > w / 2 + 8 || Math.abs(b) > h / 2 + 8) continue; ctx.save(); ctx.translate(a, b); ctx.scale(s, s); ICON[t.type]?.(ctx, t, pulse); ctx.restore(); }
    const [a, b] = P(x, z); ctx.translate(a, b); const ax = (Math.sin(yaw) - Math.cos(yaw)) * q, az = (Math.sin(yaw) + Math.cos(yaw)) * q; ctx.rotate(Math.atan2(ax, -az)); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(4.4, 4.6); ctx.lineTo(0, 2.2); ctx.lineTo(-4.4, 4.6); ctx.closePath(); ctx.fillStyle = '#fff4d8'; ctx.shadowColor = 'rgba(255,214,130,.9)'; ctx.shadowBlur = 5; ctx.fill(); ctx.shadowBlur = 0; ctx.lineWidth = .9; ctx.strokeStyle = 'rgba(40,20,6,.9)'; ctx.stroke(); ctx.restore();
  }
}
const poly = (c, p, f, st = 'rgba(12,8,4,.85)') => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = .8; c.strokeStyle = st; c.stroke(); };
const chest = (c, f) => { poly(c, [[-4, -2.6], [4, -2.6], [4, 3], [-4, 3]], f); c.beginPath(); c.moveTo(-4, -.4); c.lineTo(4, -.4); c.stroke(); };
const ICON = {
  chest: c => chest(c, '#c99a4a'), bigchest: c => { c.scale(1.25, 1.25); chest(c, '#ffb93c'); }, npc: c => { c.beginPath(); c.arc(0, 0, 2.7, 0, 7); c.fillStyle = '#9fe0a0'; c.fill(); c.lineWidth = .8; c.strokeStyle = 'rgba(8,20,8,.9)'; c.stroke(); },
  exit: (c, t, p) => { c.globalAlpha = t.open ? p : .75; c.beginPath(); c.moveTo(-3.6, 4); c.lineTo(-3.6, -1); c.quadraticCurveTo(-3.4, -4.4, 0, -5.6); c.quadraticCurveTo(3.4, -4.4, 3.6, -1); c.lineTo(3.6, 4); c.closePath(); c.fillStyle = t.open ? '#ffe6a0' : 'rgba(120,96,60,.5)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#e8c27a'; c.stroke(); },
  seal: (c, t, p) => { c.globalAlpha = p; poly(c, [[0, -5.4], [3.4, 0], [0, 5.4], [-3.4, 0]], '#7fd4ff'); }, shrine: (c, t) => { c.globalAlpha = t.used ? .35 : .95; poly(c, [[-1, -4.4], [1, -4.4], [1, -1.6], [3, -1.6], [3, .4], [1, .4], [1, 4.4], [-1, 4.4], [-1, .4], [-3, .4], [-3, -1.6], [-1, -1.6]], '#ffe08a'); },
  waystone: c => { c.beginPath(); c.arc(0, 0, 3.6, 0, 7); c.lineWidth = 1.4; c.strokeStyle = '#6ec8ff'; c.stroke(); c.beginPath(); c.arc(0, 0, 1.3, 0, 7); c.fillStyle = '#bfe6ff'; c.fill(); }, anvil: c => poly(c, [[-4, -2], [4, -2], [2, 0], [1, 1], [1.6, 3], [-1.6, 3], [-1, 1], [-2, 0]], '#c9c3b8'),
};
