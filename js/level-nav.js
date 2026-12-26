// 이동·충돌·시야·길찾기. three.js 없이 순수 계산만 (node 시험 가능).
// 벽 = 바닥이 아닌 격자칸(2m), 소품 = 캡슐(선분+반지름). 길찾기 격자는 0.5m.
export const CELL = 2, SUB = 4, NODE = CELL / SUB, REACH = 1.7;
/** 길 칸으로 치는 최소 여유(보행자 반지름 .5 + 칸 사이 잘록한 곳 여유) */
export const WALK = .55;
const INF = 1 << 29;
const segPt = (x, z, x0, z0, dx, dz, l2) => { if (l2 < 1e-9) return 0; const t = ((x - x0) * dx + (z - z0) * dz) / l2; return t < 0 ? 0 : t > 1 ? 1 : t; };

export class Nav {
  constructor(W, H, ox, oz, floor) {
    this.W = W; this.H = H; this.ox = ox; this.oz = oz; this.cells = floor;
    this.caps = []; this.bucket = Array.from({ length: W * H }, () => null);
    this.NW = W * SUB; this.NH = H * SUB; const n = this.NW * this.NH;
    this.clr = new Float32Array(n); this.dist = new Int32Array(n).fill(INF); this.par = new Int32Array(n).fill(-1); this.main = new Uint8Array(n);
    this.q = Array.from({ length: 64 }, () => []); this.tx = 0; this.tz = 0; this.tNode = -1; this.seedD = 1; this.dirty = true; this._o = { x: 0, z: 0 }; this._p = new Int32Array(16);
  }
  isFloor(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.W && cz < this.H && this.cells[cz * this.W + cx] === 1; }
  floorAt(x, z) { return this.isFloor(Math.floor((x - this.ox) / CELL), Math.floor((z - this.oz) / CELL)); }
  // ── 소품 충돌체 ──
  add(x0, z0, x1, z1, r, tall = false) {
    const c = { x0, z0, x1, z1, dx: x1 - x0, dz: z1 - z0, l2: (x1 - x0) ** 2 + (z1 - z0) ** 2, r, tall, on: true }; this.caps.push(c);
    this.link(c); return c;
  }
  link(c) { this._cells(c, REACH, i => (this.bucket[i] ??= []).push(c)); this.dirty = true; }
  _cells(c, pad, fn) {
    const m = c.r + pad, a = Math.max(0, Math.floor((Math.min(c.x0, c.x1) - m - this.ox) / CELL)), b = Math.min(this.W - 1, Math.floor((Math.max(c.x0, c.x1) + m - this.ox) / CELL)),
      e = Math.max(0, Math.floor((Math.min(c.z0, c.z1) - m - this.oz) / CELL)), f = Math.min(this.H - 1, Math.floor((Math.max(c.z0, c.z1) + m - this.oz) / CELL));
    for (let z = e; z <= f; z++) for (let x = a; x <= b; x++) fn(z * this.W + x);
  }
  /** 충돌체 켜고 끄기(항아리 깨짐, 철창 닫힘). 근처 여유거리만 다시 계산 */
  toggle(c, on) { if (c.on === on) return; c.on = on; this._cells(c, REACH, i => this._clearCell(i % this.W, (i / this.W) | 0)); this.dirty = true; }
  // ── 거리 ── 벽까지(최대 2m까지 정확)
  wallGap(x, z) {
    const { W, H, ox, oz, cells } = this, gx = (x - ox) / CELL, gz = (z - oz) / CELL, cx = Math.floor(gx), cz = Math.floor(gz); let best = 4;
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (i >= 0 && j >= 0 && i < W && j < H && cells[j * W + i] === 1) continue;
      const qx = gx < i ? i - gx : gx > i + 1 ? gx - i - 1 : 0, qz = gz < j ? j - gz : gz > j + 1 ? gz - j - 1 : 0, d = qx * qx + qz * qz; if (d < best) best = d;
    } return Math.sqrt(best) * CELL;
  }
  /** 멀리까지 정확한 벽 거리(생성용, 최대 4m) */
  wallFar(x, z) { const { W, H, ox, oz, cells } = this, gx = (x - ox) / CELL, gz = (z - oz) / CELL, cx = Math.floor(gx), cz = Math.floor(gz); let best = 4; for (let j = cz - 2; j <= cz + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) { if (i >= 0 && j >= 0 && i < W && j < H && cells[j * W + i] === 1) continue; const qx = gx < i ? i - gx : gx > i + 1 ? gx - i - 1 : 0, qz = gz < j ? j - gz : gz > j + 1 ? gz - j - 1 : 0; best = Math.min(best, qx * qx + qz * qz); } return Math.sqrt(best) * CELL; }
  capGap(x, z, tallOnly) {
    const cx = Math.floor((x - this.ox) / CELL), cz = Math.floor((z - this.oz) / CELL); if (cx < 0 || cz < 0 || cx >= this.W || cz >= this.H) return 9;
    const b = this.bucket[cz * this.W + cx]; let best = 9; if (b) for (let i = 0; i < b.length; i++) { const c = b[i]; if (!c.on || tallOnly && !c.tall && !c.wall) continue; const t = segPt(x, z, c.x0, c.z0, c.dx, c.dz, c.l2), d = Math.hypot(x - c.x0 - c.dx * t, z - c.z0 - c.dz * t) - c.r; if (d < best) best = d; } return best;
  }
  gap(x, z) { const a = this.wallGap(x, z); if (a <= 0) return a; const b = this.capGap(x, z, false); return a < b ? a : b; }
  blocked(x, z, r = .4) { return this.gap(x, z) < r - 1e-3; }
  /** 날아가는 것이 막히나. 시야와 같게 벽과 키 큰 소품에만 막힌다 */
  barred(x, z, r = .1) { return Math.min(this.wallGap(x, z), this.capGap(x, z, true)) < r - 1e-3; }
  // ── 이동 ── 겹친 만큼 밀어내기. 남은 침투가 없으면 true
  _resolve(p, r) {
    const { W, H, ox, oz, cells } = this;
    for (let it = 0; it < 5; it++) {
      let hit = false; const cx = Math.floor((p.x - ox) / CELL), cz = Math.floor((p.z - oz) / CELL);
      for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
        if (i >= 0 && j >= 0 && i < W && j < H && cells[j * W + i] === 1) continue;
        const x0 = ox + i * CELL, z0 = oz + j * CELL, qx = p.x < x0 ? x0 : p.x > x0 + CELL ? x0 + CELL : p.x, qz = p.z < z0 ? z0 : p.z > z0 + CELL ? z0 + CELL : p.z; let dx = p.x - qx, dz = p.z - qz, d = dx * dx + dz * dz;
        if (d >= r * r - 1e-7) continue; if (d < 1e-10) return false; d = Math.sqrt(d); const k = (r - d) / d; p.x += dx * k; p.z += dz * k; hit = true;
      }
      const bx = Math.floor((p.x - ox) / CELL), bz = Math.floor((p.z - oz) / CELL), b = bx >= 0 && bz >= 0 && bx < W && bz < H ? this.bucket[bz * W + bx] : null;
      if (b) for (let i = 0; i < b.length; i++) {
        const c = b[i]; if (!c.on) continue; const t = segPt(p.x, p.z, c.x0, c.z0, c.dx, c.dz, c.l2); let dx = p.x - c.x0 - c.dx * t, dz = p.z - c.z0 - c.dz * t, d = Math.hypot(dx, dz), R = r + c.r;
        if (d >= R - 1e-6) continue; if (d < 1e-5) { dx = c.l2 > 1e-6 ? -c.dz : 1; dz = c.l2 > 1e-6 ? c.dx : 0; d = Math.hypot(dx, dz); p.x += dx / d * R; p.z += dz / d * R; } else { const k = (R - d) / d; p.x += dx * k; p.z += dz * k; } hit = true;
      }
      if (!hit) return true;
    } return this.gap(p.x, p.z) > r - .012;
  }
  /** 벽·소품에 미끄러지는 이동. 진행이 절반 넘게 막혔으면 true */
  move(ent, dx, dz, r = ent.r || .4) {
    const len = Math.hypot(dx, dz), p = this._o; let x = ent.x, z = ent.z;
    if (this.gap(x, z) < r - .03) { // 이미 끼어 있으면 먼저 꺼낸다
      p.x = x; p.z = z; if (!this._resolve(p, r) || !this.floorAt(p.x, p.z)) { const f = this.free(x, z, r); p.x = f.x; p.z = f.z; } x = p.x; z = p.z;
    }
    if (len < 1e-7) { ent.x = x; ent.z = z; return false; }
    const n = Math.ceil(len / Math.min(.22, r * .55)), sx = dx / n, sz = dz / n, x0 = x, z0 = z;
    for (let i = 0; i < n; i++) {
      p.x = x + sx; p.z = z + sz; if (this._resolve(p, r)) { x = p.x; z = p.z; continue; }
      p.x = x + sx; p.z = z; if (this._resolve(p, r)) { x = p.x; z = p.z; continue; }
      p.x = x; p.z = z + sz; if (this._resolve(p, r)) { x = p.x; z = p.z; continue; } break;
    }
    ent.x = x; ent.z = z; return ((x - x0) * dx + (z - z0) * dz) / len < len * .5;
  }
  /** 가장 가까운 빈 자리(주 구역 안) */
  free(x, z, r = .5) {
    const { NW, NH } = this, nx = Math.max(-1, Math.min(NW, Math.floor((x - this.ox) / NODE))), nz = Math.max(-1, Math.min(NH, Math.floor((z - this.oz) / NODE))); let best = -1, bd = 1e9;
    for (let R = 0, M = Math.max(NW, NH) * 2; R < M; R++) { if (best >= 0 && R * R > bd * 1.05 + 2) break; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i += (Math.abs(j) === R ? 1 : 2 * R || 1)) {
      const a = nx + i, b = nz + j; if (a < 0 || b < 0 || a >= NW || b >= NH) continue; const k = b * NW + a; if (!this.main[k] || this.clr[k] < r) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = k; } } }
    return best < 0 ? { x, z } : { x: this.ox + (best % NW + .5) * NODE, z: this.oz + (((best / NW) | 0) + .5) * NODE };
  }
  // ── 시야 ── 벽과 키 큰 소품(tall)만 가린다. 낮은 소품 위로는 보인다
  los(x0, z0, x1, z1) {
    const { W, H, cells } = this; let gx = (x0 - this.ox) / CELL, gz = (z0 - this.oz) / CELL; const ex = (x1 - this.ox) / CELL, ez = (z1 - this.oz) / CELL; let cx = Math.floor(gx), cz = Math.floor(gz); const tx = Math.floor(ex), tz = Math.floor(ez), dx = ex - gx, dz = ez - gz,
      sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = dx ? Math.abs(1 / dx) : 1e9, az = dz ? Math.abs(1 / dz) : 1e9; let mx = dx ? (dx > 0 ? cx + 1 - gx : gx - cx) * ax : 1e9, mz = dz ? (dz > 0 ? cz + 1 - gz : gz - cz) * az : 1e9;
    for (let i = 0; i < 200; i++) {
      if (cx < 0 || cz < 0 || cx >= W || cz >= H || cells[cz * W + cx] !== 1) return false;
      const b = this.bucket[cz * W + cx]; if (b) for (let k = 0; k < b.length; k++) { const c = b[k]; if (c.on && c.tall && this._segHit(x0, z0, x1, z1, c)) return false; }
      if (cx === tx && cz === tz) return true; if (mx < mz) { if (mx > 1.0001) return true; cx += sx; mx += ax; } else { if (mz > 1.0001) return true; cz += sz; mz += az; }
    } return true;
  }
  _segHit(x0, z0, x1, z1, c) { // 시선과 캡슐. 끝점이 소품 바로 옆이면 가린 것으로 보지 않는다
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, r = c.r * .85; if (l2 < 1e-9) return false;
    for (let k = 0; k <= (c.l2 > .01 ? 4 : 0); k++) { const px = c.x0 + c.dx * k / 4, pz = c.z0 + c.dz * k / 4, t = ((px - x0) * dx + (pz - z0) * dz) / l2; if (t <= 0 || t >= 1) continue; if (Math.hypot(px - x0 - dx * t, pz - z0 - dz * t) < r) return true; } return false;
  }
  /** from에서 (x,z)로 갈 때 벽(과 키 큰 소품) 앞까지 자르고, 착지점이 소품 속이면 비켜 준다 */
  clamp(x, z, fx, fz, r = .4) {
    const dx = x - fx, dz = z - fz, len = Math.hypot(dx, dz), solid = (a, b) => Math.min(this.wallGap(a, b), this.capGap(a, b, true)), rr = Math.min(r - .04, solid(fx, fz) - .03), n = Math.max(1, Math.ceil(len / .15)); let last = 0;
    for (let i = 1; i <= n; i++) { const t = i / n; if (solid(fx + dx * t, fz + dz * t) < rr) break; last = i; }
    for (let i = last; i > 0; i--) {
      const a = fx + dx * i / n, b = fz + dz * i / n; if (!this.blocked(a, b, r)) return { x: a, z: b };
      const p = { x: a, z: b }; if (this.floorAt(a, b) && this._resolve(p, r) && this.gap(p.x, p.z) > r - .02 && Math.hypot(p.x - a, p.z - b) < 1 && this.los(fx, fz, p.x, p.z)) return p;
    } return { x: fx, z: fz };
  }
  // ── 길찾기 ──
  _clearCell(cx, cz) { const { NW, clr, ox, oz } = this, fl = this.isFloor(cx, cz); for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) { const nx = cx * SUB + i, nz = cz * SUB + j; clr[nz * NW + nx] = fl ? Math.max(0, this.gap(ox + (nx + .5) * NODE, oz + (nz + .5) * NODE)) : 0; } }
  /** 여유거리장과 시작점에서 닿는 구역(main)을 계산. 소품을 다 놓은 뒤 한 번 */
  bake(sx, sz) { for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) if (this.cells[z * this.W + x] === 1) this._clearCell(x, z); this.flood(sx, sz, WALK, this.main); this.dirty = true; }
  node(x, z) { const a = Math.floor((x - this.ox) / NODE), b = Math.floor((z - this.oz) / NODE); return a < 0 || b < 0 || a >= this.NW || b >= this.NH ? -1 : b * this.NW + a; }
  flood(x, z, r, out) {
    const { NW, clr } = this; out.fill(0); let s = this.node(x, z); if (s < 0 || clr[s] < r) { let b = -1, bd = 1e9; for (let i = 0; i < clr.length; i++) if (clr[i] >= r) { const d = Math.hypot(this.ox + (i % NW + .5) * NODE - x, this.oz + (((i / NW) | 0) + .5) * NODE - z); if (d < bd) { bd = d; b = i; } } s = b; } if (s < 0) return 0;
    const st = [s]; out[s] = 1; let n = 1; while (st.length) { const i = st.pop(); for (const k of [i - 1, i + 1, i - NW, i + NW]) if (!out[k] && clr[k] >= r) { out[k] = 1; n++; st.push(k); } } return n;
  }
  updateFlow(x, z) {
    const n = this.node(x, z); this.tx = x; this.tz = z; if (n === this.tNode && !this.dirty) return; this.tNode = n; this.dirty = false;
    const { NW, NH, clr, dist, par, q } = this; dist.fill(INF); for (const b of q) b.length = 0; const cx = n % NW, cz = (n / NW) | 0; let left = 0;
    // 목표에서 가장 가까운 길 칸들만 도착점으로 삼는다(목표가 소품 속이거나 구석이어도 최대한 붙도록)
    for (let R = 1; R <= 14 && !left; R++) { let m = 1e9; for (let pass = 0; pass < 2; pass++) for (let j = -R - 1; j <= R + 1; j++) for (let i = -R - 1; i <= R + 1; i++) { const a = cx + i, b = cz + j; if (a < 1 || b < 1 || a >= NW - 1 || b >= NH - 1) continue; const k = b * NW + a; if (clr[k] < WALK || !this.main[k] && R < 8) continue; const px = this.ox + (a + .5) * NODE, pz = this.oz + (b + .5) * NODE, d = Math.hypot(px - x, pz - z); if (d > (R + .5) * NODE || R > 1 && this.wallGap((x + px) / 2, (z + pz) / 2) < .05) continue; if (!pass) { if (d < m) m = d; } else if (d <= m + .06) { this.seedD = m; const c = Math.round((d - m) * 20); if (c < dist[k]) { dist[k] = c; par[k] = -1; q[c & 63].push(k); left++; } } } }
    for (let d = 0; left > 0 && d < INF; d++) { const b = q[d & 63]; for (let bi = 0; bi < b.length; bi++) { const i = b[bi]; left--; if (dist[i] !== d) continue;
      const l = clr[i - 1] >= WALK, r = clr[i + 1] >= WALK, u = clr[i - NW] >= WALK, w = clr[i + NW] >= WALK;
      if (l) left += this._relax(i, i - 1, d + 10); if (r) left += this._relax(i, i + 1, d + 10); if (u) left += this._relax(i, i - NW, d + 10); if (w) left += this._relax(i, i + NW, d + 10);
      if (l && u && clr[i - NW - 1] >= WALK) left += this._relax(i, i - NW - 1, d + 14); if (r && u && clr[i - NW + 1] >= WALK) left += this._relax(i, i - NW + 1, d + 14); if (l && w && clr[i + NW - 1] >= WALK) left += this._relax(i, i + NW - 1, d + 14); if (r && w && clr[i + NW + 1] >= WALK) left += this._relax(i, i + NW + 1, d + 14);
    } b.length = 0; }
  }
  _relax(from, to, d) { const c = this.clr[to]; d += c < .7 ? 14 : c < .95 ? 7 : c < 1.3 ? 2 : 0; if (d >= this.dist[to]) return 0; this.dist[to] = d; this.par[to] = from; this.q[d & 63].push(to); return 1; }
  /** 폭 r로 곧장 갈 수 있나 (여유거리장 표본) */
  clear(x0, z0, x1, z1, r) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), n = Math.ceil(len / .3); if (!n) return true; const c0 = this.gap(x0, z0);
    for (let i = 1; i <= n; i++) { const t = i / n, s = len * t, need = Math.min(r, c0 - .02 + s * .5); if (this._clr(x0 + dx * t, z0 + dz * t) < need) return false; } return true;
  }
  _clr(x, z) { // 쌍선형 보간
    const { NW, NH, clr } = this, gx = (x - this.ox) / NODE - .5, gz = (z - this.oz) / NODE - .5, a = Math.floor(gx), b = Math.floor(gz); if (a < 0 || b < 0 || a >= NW - 1 || b >= NH - 1) return 0; const u = gx - a, v = gz - b, i = b * NW + a;
    return (clr[i] * (1 - u) + clr[i + 1] * u) * (1 - v) + (clr[i + NW] * (1 - u) + clr[i + NW + 1] * u) * v;
  }
  /** 목표(updateFlow 지점)로 가는 방향. 길이 있으면 true */
  flow(x, z, out, r = .5) {
    const { tx, tz, NW } = this; let dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); if (d < .02) { out.x = out.z = 0; return true; } const rr = Math.min(r, .9) + .03;
    if (d < 20 && this.los(x, z, tx, tz) && this.clear(x, z, tx, tz, d < 1.6 ? Math.min(rr, Math.max(.2, this.gap(tx, tz))) : rr)) { out.x = dx / d; out.z = dz / d; return true; }
    let n = this.node(x, z); const lost = n < 0 || this.dist[n] >= INF; if (d < 2.3 && (lost ? d < Math.max(.95, this.seedD + .12) : this.dist[n] < 4) && this.los(x, z, tx, tz)) { out.x = dx / d; out.z = dz / d; return true; } // 구석에 붙은 목표에는 끝까지 밀착
    if (lost) { // 좁은 틈에 있으면 가까운 길 칸으로
      const cx = Math.floor((x - this.ox) / NODE), cz = Math.floor((z - this.oz) / NODE); let bs = 1e9; n = -1;
      for (let pass = 0; pass < 2 && n < 0; pass++) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a >= NW || b >= this.NH) continue; const k = b * NW + a; if (this.dist[k] >= INF) continue; const s = Math.hypot(i, j) * 30 + this.dist[k] * .5; if (s >= bs) continue; const px = this.ox + (a + .5) * NODE, pz = this.oz + (b + .5) * NODE; if (pass ? this.los(x, z, px, pz) : this.clear(x, z, px, pz, .42)) { bs = s; n = k; } }
      if (n < 0) { out.x = dx / d; out.z = dz / d; return false; }
      }
    const p = this._p; let c = 0, k = n; while (c < 16 && k >= 0) { p[c++] = k; k = this.par[k]; }
    // 격자가 막힌 것으로 치는 좁은 틈 너머가 보인다고 질러가지 않는다: 한 걸음 뒤 틈이 안 보이면 되돌아와 제자리걸음을 하게 된다(길 값이 곧은 거리보다 터무니없이 크면 틈이다)
    const D0 = this.dist[n], thru = (q, qx, qz) => (D0 - this.dist[q]) * .05 > Math.hypot(qx - x, qz - z) * 2.5 + 1.5;
    for (let pass = 0; pass < 2; pass++) { const w = pass ? .5 : rr; for (let i = c - 1; i > 0; i = i > 10 ? i - 3 : i > 4 ? i - 2 : i - 1) { const q = p[i], qx = this.ox + (q % NW + .5) * NODE, qz = this.oz + (((q / NW) | 0) + .5) * NODE; if (!thru(q, qx, qz) && this.clear(x, z, qx, qz, w)) { this._to(q, x, z, out); return true; } } if (rr < .54) break; }
    this._to(!lost && c > 1 && Math.hypot(this.ox + (n % NW + .5) * NODE - x, this.oz + (((n / NW) | 0) + .5) * NODE - z) < .12 ? p[1] : n, x, z, out); return true;
  }
  _to(q, x, z, out) { const dx = this.ox + (q % this.NW + .5) * NODE - x, dz = this.oz + (((q / this.NW) | 0) + .5) * NODE - z, d = Math.hypot(dx, dz) || 1; out.x = dx / d; out.z = dz / d; }
  pathLen(x, z) { const n = this.node(x, z); return n < 0 || this.dist[n] >= INF ? Infinity : this.dist[n] * .05; }
  /** 갈 수 있는 임의 지점. 되도록 같은 방(시야가 닿는 곳) */
  near(x, z, rMin = 0, rMax = 3, rnd = Math.random) {
    for (let t = 0; t < 40; t++) { const a = rnd() * 6.2832, d = Math.sqrt(rMin * rMin + rnd() * (rMax * rMax - rMin * rMin)), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, n = this.node(px, pz); if (n < 0 || !this.main[n] || this.gap(px, pz) < (t < 25 ? .6 : .45)) continue; if (t < 30 && !this.los(x, z, px, pz)) continue; return { x: px, z: pz }; }
    return this.free(x, z, .5);
  }
}
