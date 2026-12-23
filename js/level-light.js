// CPU 라이트맵. 텍셀마다 높이 지도를 따라가며 벽·소품 그림자를 만든다(three.js 없음).
import { CELL } from './level-nav.js';
import { HT2 } from './level-gen2.js';
export const LM = 4; // 한 칸당 텍셀
/** 그림자를 드리우는 소품 높이 */
const HT = { ...HT2, column: 3.6, columnBroken: 1.4, statue: 2.6, crypt: 3.6, tree: 3, tree2: 2.6, bigTree: 3.4, obelisk: 2, tomb: 1, tombCross: 1.1, tombBroken: .5, bonePillar: 3.4, idol: 2.9, shelf: 2.7, sarc: 1, sarcOpen: 1, pew: 1, altar: 1, table: .8, desk: .8, slab: .85, crate: .9, barrel: .95, coffin: .4, well: .95, cart: 1.1, tent: 2, tentSmall: 1.4, forge: 1.8, boulder: .9, cage: 1.7, lectern: 1.1, gear: 1.5, bars: .8, skullPile: .6, drum: .75, log: .4, lantern: .1, brokenCage: .9, chandelier: .3 };
export class Lightmap {
  constructor(g) { this.g = g; this.W = g.W * LM; this.H = g.H * LM; this.S = CELL / LM; const n = this.W * this.H; this.acc = new Float32Array(n * 3); this.h = new Float32Array(n); this.fl = new Uint8Array(n); this.data = new Uint8Array(n * 4); this.dim = new Float32Array(n); this.near = null; }
  idx(x, z) { return Math.floor((z - this.g.oz) / this.S) * this.W + Math.floor((x - this.g.ox) / this.S); }
  prepare() {
    const { g, W, H, h, fl, dim, S } = this, A = g.arena; for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x, f = g.isF((x / LM) | 0, (z / LM) | 0); fl[i] = f ? 1 : 0; h[i] = f ? 0 : 9; if (f && A) { const px = g.ox + (x + .5) * S, pz = g.oz + (z + .5) * S; if (Math.hypot(px, pz) > A.r + .3 && !(pz > 0 && Math.abs(px) < 3)) { fl[i] = 0; h[i] = 9; } } }
    for (const p of g.props) { const t = HT[p.t]; if (!t || !p.col) continue; const H1 = t * p.s; for (const c of p.col) { const r = c.r + .12, x0 = Math.min(c.x0, c.x1) - r, x1 = Math.max(c.x0, c.x1) + r, z0 = Math.min(c.z0, c.z1) - r, z1 = Math.max(c.z0, c.z1) + r; for (let z = z0; z <= z1; z += S * .5) for (let x = x0; x <= x1; x += S * .5) { const u = c.l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - c.x0) * c.dx + (z - c.z0) * c.dz) / c.l2)) : 0; if (Math.hypot(x - c.x0 - c.dx * u, z - c.z0 - c.dz * u) > r) continue; const i = this.idx(x, z); if (fl[i] && h[i] < H1) h[i] = H1; } } }
    // 벽 밑·소품 밑 어두움
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if (!fl[i]) continue; const px = g.ox + (x + .5) * S, pz = g.oz + (z + .5) * S, d = Math.max(0, Math.min(1.4, g.nav.gap(px, pz))), k = d / 1.4; dim[i] = .5 + .5 * k * (2 - k); }
  }
  /** 광원 하나를 k배로 더한다(음수면 뺀다) */
  add(l, k = 1) {
    const { g, W, H, S, h, fl, acc } = this, lx = (l.x - g.ox) / S, lz = (l.z - g.oz) / S, R = l.r / S, x0 = Math.max(0, Math.floor(lx - R)), x1 = Math.min(W - 1, Math.ceil(lx + R)), z0 = Math.max(0, Math.floor(lz - R)), z1 = Math.min(H - 1, Math.ceil(lz + R)), hy = Math.max(.35, l.h ? l.y : 0), I = l.i * k, [cr, cg, cb] = l.c, fill = !l.h; const soft = l.r * .36;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = z * W + x; if (!fl[i]) continue; const dx = x + .5 - lx, dz = z + .5 - lz, d = Math.hypot(dx, dz) * S; if (d >= l.r) continue; const f = 1 - (d / l.r) ** 2; let e;
      if (fill) e = f * f * I; else { const q = Math.hypot(d, hy + .4); e = I * f * f / (1 + (d / soft) ** 2 * .5) * (.35 + .65 * (hy + .4) / q); let v = 0; for (let s = 0; s < 3; s++) v += this.vis(lx + (s === 1 ? .55 : s === 2 ? -.55 : 0), lz + (s === 2 ? .55 : s === 1 ? -.45 : 0), x + .5, z + .5, hy + .15); e *= v / 3; }
      if (e > 0 || k < 0) { acc[i * 3] += e * cr; acc[i * 3 + 1] += e * cg; acc[i * 3 + 2] += e * cb; }
    }
  }
  vis(x0, z0, x1, z1, hy) { const { h, W } = this, dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * 1.4); for (let i = 1; i < n; i++) { const t = i / n; if (h[((z0 + dz * t) | 0) * W + ((x0 + dx * t) | 0)] > hy * (1 - t) + .02 && t > .06) return i > n - 2 ? .5 : 0; } return 1; }
  /** 스테인드글라스 빛 웅덩이 */
  pool(q, cols) { const { g, S, fl, acc, W } = this; for (let v = 0; v < 3.6; v += S * .5) for (let u = -.75; u <= .75; u += S * .5) { const d = 1.1 + v, w = .55 + v * .06; if (Math.abs(u) > w) continue; const x = q.x + q.nx * d + q.nz * u, z = q.z + q.nz * d + q.nx * u, i = this.idx(x, z); if (i < 0 || i >= W * this.H || !fl[i]) continue; const c = cols[(Math.floor(v * 1.3) + (u > 0 ? 1 : 0) + (Math.abs(u) > .35 ? 2 : 0)) % 4], k = .17 * Math.min(1, (3.6 - v) * 1.2); acc[i * 3] += c[0] * k; acc[i * 3 + 1] += c[1] * k; acc[i * 3 + 2] += c[2] * k; } void g; }
  /** 벽에 막히는 번짐으로 한 번 튕긴 빛 흉내 */
  bounce(k = .5, it = 7) {
    const { W, H, fl, acc } = this, n = W * H; let a = new Float32Array(acc), b = new Float32Array(n * 3); for (let t = 0; t < it; t++) { const s = t < 3 ? 1 : 2; for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) { const i = z * W + x; if (!fl[i]) continue; const j = i * 3; let r = a[j], g = a[j + 1], bl = a[j + 2], c = 1; for (const o of [s, -s, s * W, -s * W]) { const q = i + o; if (!fl[q] || s > 1 && !fl[i + o / 2]) continue; r += a[q * 3]; g += a[q * 3 + 1]; bl += a[q * 3 + 2]; c++; } b[j] = r / c; b[j + 1] = g / c; b[j + 2] = bl / c; } const q = a; a = b; b = q; }
    this.gi = a; for (let i = 0; i < n * 3; i++) acc[i] = acc[i] * (1 - k * .35) + a[i] * k;
  }
  /** 구운 값을 sqrt(선형/4)로 저장. 벽 속은 이웃 밝기로 번지게 */
  encode(x0 = 0, z0 = 0, x1 = this.W - 1, z1 = this.H - 1, base = this.base || [0, 0, 0]) {
    const { W, H, fl, acc, data, dim } = this; this.base = base; x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(W - 1, x1); z1 = Math.min(H - 1, z1); const put = (i, r, g, b) => { const e = v => Math.min(255, Math.sqrt(Math.max(0, v) / 4) * 255 + .5); data[i * 4] = e(r); data[i * 4 + 1] = e(g); data[i * 4 + 2] = e(b); data[i * 4 + 3] = 255; };
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * W + x; if (fl[i]) { const d = dim[i], j = i * 3; put(i, acc[j] * d + base[0], acc[j + 1] * d + base[1], acc[j + 2] * d + base[2]); } }
    let fr = null; if (!this.ring) { // 바닥 밖 텍셀의 번짐 순서를 한 번만 계산
      const seen = new Uint8Array(fl); this.ring = []; const P = this.g.outdoor ? 16 : 6; for (let p = 0; p < P; p++) { fr = []; for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const i = z * W + x; if (!seen[i] && (seen[i - 1] || seen[i + 1] || seen[i - W] || seen[i + W] || seen[i - W - 1] || seen[i + W + 1] || seen[i - W + 1] || seen[i + W - 1])) fr.push(i); } for (const i of fr) seen[i] = 2 + p; this.ring.push(fr); } this.seen = seen; }
    const s = this.seen; this.ring.forEach((list, p) => { for (const i of list) { const x = i % W, z = (i / W) | 0; if (x < x0 - 16 || x > x1 + 16 || z < z0 - 16 || z > z1 + 16) continue; let r = 0, g = 0, b = 0, c = 0; for (const o of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) { const q = i + o, v = s[q]; if (!v || v >= 2 + p) continue; r += data[q * 4]; g += data[q * 4 + 1]; b += data[q * 4 + 2]; c++; } if (c) { const f = p < 2 ? 1 : this.g.outdoor ? .95 : .86; data[i * 4] = r / c * f; data[i * 4 + 1] = g / c * f; data[i * 4 + 2] = b / c * f; } } });
    if (!this.masked) { this.masked = true; const m = new Uint8Array(W * H); this.seen.forEach((v, i) => { m[i] = v === 1 ? 255 : v ? [150, 60, 14, 0, 0, 0][v - 2] ?? 0 : 0; }); for (let i = 0; i < m.length; i++) data[i * 4 + 3] = m[i]; } else for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (fl[z * W + x]) data[(z * W + x) * 4 + 3] = 255; // 알파 = 바닥 여부(안개 경계)
  }
  region(l) { const { g, S } = this; return [Math.floor((l.x - l.r - g.ox) / S), Math.floor((l.z - l.r - g.oz) / S), Math.ceil((l.x + l.r - g.ox) / S), Math.ceil((l.z + l.r - g.oz) / S)]; }
}
