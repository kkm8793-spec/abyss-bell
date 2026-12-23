// 절차적 지오메트리 조립기. 정점마다 색(선형)과 aMat(거칠기·금속·발광배율)을 기록한다.
import * as T from 'three';
const _v = new T.Vector3(), _n = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), cache = new Map();
export const lin = h => { if (Array.isArray(h)) return h; let c = cache.get(h); if (!c) { const k = new T.Color(h); cache.set(h, c = [k.r, k.g, k.b]); } return c; };
export function rng(s) { s = (s | 0) || 1; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export class Geo {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.M = new T.Matrix4(); this.N = new T.Matrix3(); this.st = []; this.R = rng(seed * 977 + 13); this.col = [.3, .3, .3]; this.rm = [.85, 0, 0]; this.vary = .1; }
  r(a = 1, b) { return b === undefined ? this.R() * a : a + this.R() * (b - a); }
  /** 현재 재질: 색, 거칠기, 금속, 발광배율 */
  use(col, rough = .85, metal = 0, emit = 0) { this.col = lin(col); this.rm = [rough, metal, emit]; return this; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.st.push(this.M.clone()); const m = new T.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s)); this.M.multiply(m); this.N.getNormalMatrix(this.M); return this; }
  pop() { this.M = this.st.pop(); this.N.getNormalMatrix(this.M); return this; }
  /** 잠깐 옮겨서 그리기 */
  at(x, y, z, fn, rx = 0, ry = 0, rz = 0, s = 1) { this.push(x, y, z, rx, ry, rz, s); fn(this); return this.pop(); }
  v(x, y, z, nx, ny, nz, k = 1, col = this.col, rm = this.rm) { _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).applyMatrix3(this.N).normalize(); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(col[0] * k, col[1] * k, col[2] * k); this.m.push(rm[0], rm[1], rm[2]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quadI(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  shade() { return 1 + (this.R() - .5) * 2 * this.vary; }
  /** 모서리가 부드럽게 깎인 상자. 바닥 중심 기준. taper: 위쪽 비율, jit: 손으로 깎은 듯한 흔들림 */
  box(w, h, d, { b = .03, taper = 1, taperZ = taper, jit = 0, k = 1, top = 1.12, bottom = false } = {}) {
    b = Math.min(b, w * .45, h * .45, d * .45); const s = this.shade() * k, J = Array.from({ length: 8 }, () => [(this.R() - .5) * jit, (this.R() - .5) * jit, (this.R() - .5) * jit]), id = {};
    for (let c = 0; c < 8; c++) { const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1, sz = c & 4 ? 1 : -1, tx = sy > 0 ? taper : 1, tz = sy > 0 ? taperZ : 1, X = sx * w / 2 * tx, Y = sy > 0 ? h : 0, Z = sz * d / 2 * tz, [a, q, e] = J[c];
      id[c + 'x'] = this.v(X + a, Y - sy * b + q, Z - sz * b + e, sx, 0, 0, s * (sy > 0 ? 1.04 : .88)); id[c + 'y'] = this.v(X - sx * b + a, Y + q, Z - sz * b + e, 0, sy, 0, s * (sy > 0 ? top : .6)); id[c + 'z'] = this.v(X - sx * b + a, Y - sy * b + q, Z + e, 0, 0, sz, s * (sy > 0 ? 1.04 : .88)); }
    const Q = (a, b, c, d) => this.quadI(id[a], id[b], id[c], id[d]);
    Q('1x', '3x', '7x', '5x'); Q('0x', '4x', '6x', '2x'); Q('2y', '6y', '7y', '3y'); if (bottom) Q('0y', '1y', '5y', '4y'); Q('4z', '5z', '7z', '6z'); Q('0z', '2z', '3z', '1z');
    if (b > .001) { // 모서리와 꼭짓점
      Q('3x', '3y', '7y', '7x'); Q('2y', '2x', '6x', '6y'); Q('6z', '7z', '7y', '6y'); Q('3z', '2z', '2y', '3y'); Q('5z', '5x', '7x', '7z'); Q('4x', '4z', '6z', '6x'); Q('1x', '1z', '3z', '3x'); Q('0z', '0x', '2x', '2z');
      this.tri(id['7x'], id['7y'], id['7z']); this.tri(id['6y'], id['6x'], id['6z']); this.tri(id['3y'], id['3x'], id['3z']); this.tri(id['2x'], id['2y'], id['2z']);
    } return this;
  }
  /** 회전체. prof: [[반지름, 높이, (밝기)]...] 아래→위. 같은 점을 두 번 쓰면 각진 모서리 */
  lathe(prof, seg = 12, { flat = false, k = 1, sq = 1, wob = 0, open = 1 } = {}) {
    const s = this.shade() * k, n = prof.length, rows = [], W = Array.from({ length: seg }, () => 1 + (this.R() - .5) * wob);
    const nr = []; for (let i = 0; i < n; i++) { let ax = 0, ay = 0; for (const [a, b] of [[i - 1, i], [i, i + 1]]) { if (a < 0 || b >= n) continue; const dr = prof[b][0] - prof[a][0], dy = prof[b][1] - prof[a][1], l = Math.hypot(dr, dy); if (l < 1e-5) continue; ax += dy / l; ay -= dr / l; } nr.push([ax, ay]); }
    for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j <= seg; j++) { const a = j / seg * 6.28318 * open, w = W[j % seg], sx = Math.sin(a), cz = Math.cos(a); row.push(this.v(sx * prof[i][0] * w, prof[i][1], cz * prof[i][0] * w * sq, sx * nr[i][0], nr[i][1], cz * nr[i][0], s * (prof[i][2] ?? 1))); } rows.push(row); }
    for (let i = 0; i < n - 1; i++) { if (Math.hypot(prof[i][0] - prof[i + 1][0], prof[i][1] - prof[i + 1][1]) < 1e-5) continue; for (let j = 0; j < seg; j++) this.quadI(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]); } void flat; return this;
  }
  cyl(r0, r1, h, seg = 10, { k = 1, cap = true, bev = .02, wob = 0, sq = 1 } = {}) { const p = [[r0, 0, .85], [r1, h - bev, 1]]; if (cap) { p.push([r1, h - bev, 1.05], [r1 - bev, h, 1.15], [r1 - bev, h, 1.12], [0, h, 1.12]); } return this.lathe(p, seg, { k, wob, sq }); }
  /** 울퉁불퉁한 돌덩이 */
  rock(r, { sx = 1, sy = .75, sz = 1, d = 1, j = .28, k = 1, smooth = false } = {}) {
    const g = d ? new T.IcosahedronGeometry(1, d) : new T.IcosahedronGeometry(1, 0), a = g.attributes.position, map = new Map(), s = this.shade() * k; const f = (x, y, z) => { const q = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; let w = map.get(q); if (!w) map.set(q, w = 1 + (this.R() - .5) * 2 * j); return w; };
    const P = []; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), w = f(x, y, z) * r; P.push(new T.Vector3(x * w * sx, y * w * sy, z * w * sz)); }
    for (let i = 0; i < P.length; i += 3) { const n = P[i + 1].clone().sub(P[i]).cross(P[i + 2].clone().sub(P[i])).normalize(), t = s * (1 + (this.R() - .5) * .12); const id = [0, 1, 2].map(q => { const m = smooth ? P[i + q].clone().normalize() : n; return this.v(P[i + q].x, P[i + q].y, P[i + q].z, m.x, m.y, m.z, t * (.82 + .3 * Math.max(0, n.y))); }); this.tri(...id); } g.dispose(); return this;
  }
  ball(r, seg = 10, { sx = 1, sy = 1, sz = 1, y = 0, k = 1, rows = 6 } = {}) { const p = []; for (let i = 0; i <= rows; i++) { const a = -Math.PI / 2 + Math.PI * i / rows; p.push([Math.cos(a) * r, Math.sin(a) * r]); } this.push(0, y, 0, 0, 0, 0, [sx, sy, sz]); this.lathe(p, seg, { k }); return this.pop(); }
  /** 점들을 잇는 관(가지, 쇠막대, 사슬 고리) */
  tube(pts, rad, seg = 6, { k = 1, cap = true, closed = false } = {}) {
    const P = pts.map(p => new T.Vector3(...p)), n = P.length, s = this.shade() * k, rows = []; let up = new T.Vector3(0, 1, 0); const R = i => typeof rad === 'number' ? rad : rad[i];
    for (let i = 0; i < n; i++) { const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize(); if (Math.abs(t.dot(up)) > .95) up = Math.abs(t.x) < .7 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1); const u = up.clone().sub(t.clone().multiplyScalar(up.dot(t))).normalize(), w = t.clone().cross(u); up = u; const row = []; for (let j = 0; j <= seg; j++) { const q = j / seg * 6.28318, cx = Math.cos(q), sy = Math.sin(q), nx = u.x * cx + w.x * sy, ny = u.y * cx + w.y * sy, nz = u.z * cx + w.z * sy; row.push(this.v(P[i].x + nx * R(i), P[i].y + ny * R(i), P[i].z + nz * R(i), nx, ny, nz, s * (.92 + .16 * ny))); } rows.push(row); }
    const m = closed ? n : n - 1; for (let i = 0; i < m; i++) { const A = rows[i], B = rows[(i + 1) % n]; for (let j = 0; j < seg; j++) this.quadI(A[j], A[j + 1], B[j + 1], B[j]); }
    if (cap && !closed) for (const e of [0, n - 1]) { if (R(e) < .008) continue; const t = P[e].clone().sub(P[e ? n - 2 : 1]).normalize(), c = this.v(P[e].x + t.x * R(e) * .3, P[e].y + t.y * R(e) * .3, P[e].z + t.z * R(e) * .3, t.x, t.y, t.z, s), id = rows[e].map((_, j) => { const q = rows[e][j]; return q; }); for (let j = 0; j < seg; j++) e ? this.tri(c, id[j], id[j + 1]) : this.tri(c, id[j + 1], id[j]); } return this;
  }
  /** 2D 윤곽(반시계)을 z로 두께 d만큼 밀어내기. 앞면 모서리를 b만큼 깎는다 */
  slab(pts, d, { b = .03, k = 1, back = true, z = 0 } = {}) {
    const s = this.shade() * k, V = pts.map(p => new T.Vector2(p[0], p[1])), F = T.ShapeUtils.triangulateShape(V, []), n = V.length, cx = V.reduce((a, p) => a + p.x, 0) / n, cy = V.reduce((a, p) => a + p.y, 0) / n, inn = V.map((p, i) => { const a = V[(i + n - 1) % n], c = V[(i + 1) % n], e1 = p.clone().sub(a).normalize(), e2 = c.clone().sub(p).normalize(), m = new T.Vector2(-(e1.y + e2.y), e1.x + e2.x); if (m.lengthSq() < 1e-6) return p.clone(); m.normalize(); return p.clone().add(m.multiplyScalar(b)); });
    const face = (Z, nz, flip) => { const id = inn.map(p => this.v(p.x, p.y, Z, 0, 0, nz, s * (1 + .1 * (p.y - cy)))); for (const [a, q, c] of F) flip ? this.tri(id[a], id[c], id[q]) : this.tri(id[a], id[q], id[c]); }; face(z + d / 2, 1, false); if (back) face(z - d / 2, -1, true); void cx;
    for (let i = 0; i < n; i++) { const p = V[i], q = V[(i + 1) % n], pi = inn[i], qi = inn[(i + 1) % n], e = q.clone().sub(p).normalize(), nx = e.y, ny = -e.x, up = s * (1 + .12 * ny); const side = [this.v(p.x, p.y, z + d / 2 - b, nx, ny, 0, up), this.v(q.x, q.y, z + d / 2 - b, nx, ny, 0, up), this.v(q.x, q.y, z - d / 2 + b, nx, ny, 0, up), this.v(p.x, p.y, z - d / 2 + b, nx, ny, 0, up)]; this.quadI(side[1], side[0], side[3], side[2]); if (b > .001) { const f0 = this.v(pi.x, pi.y, z + d / 2, 0, 0, 1, up), f1 = this.v(qi.x, qi.y, z + d / 2, 0, 0, 1, up); this.quadI(side[0], side[1], f1, f0); if (back) { const g0 = this.v(pi.x, pi.y, z - d / 2, 0, 0, -1, up), g1 = this.v(qi.x, qi.y, z - d / 2, 0, 0, -1, up); this.quadI(side[2], side[3], g0, g1); } } } return this;
  }
  /** 천·풀잎 같은 얇은 면. fn(u,v) → [x,y,z, 밝기] */
  sheet(nx, ny, fn, { colFn = null } = {}) { const s = this.shade(), id = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, p = fn(u, v), e = .02, a = fn(u + e, v), b = fn(u, v + e), ux = a[0] - p[0], uy = a[1] - p[1], uz = a[2] - p[2], vx = b[0] - p[0], vy = b[1] - p[1], vz = b[2] - p[2]; const c = colFn ? lin(colFn(u, v)) : this.col; id.push(this.v(p[0], p[1], p[2], uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, s * (p[3] ?? 1), c)); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; this.quadI(id[a], id[a + 1], id[a + nx + 2], id[a + nx + 1]); } return this; }
  /** 평평한 삼각·사각 조각(발광 유리 등) */
  poly(pts, n = [0, 0, 1], k = 1) { const id = pts.map(p => this.v(p[0], p[1], p[2], n[0], n[1], n[2], k)); for (let i = 1; i < id.length - 1; i++) this.tri(id[0], id[i], id[i + 1]); return this; }
  // ── 자주 쓰는 모양 ──
  skull(x, y, z, s = 1, ry = 0, rx = 0, col = '#9f9276') { const o = [this.col, this.rm]; this.at(x, y, z, g => { g.use(col, .7); g.push(0, .1, 0, 0, 0, 0, [.92, 1, 1.08]); g.lathe([[.06, -.085], [.108, 0], [.088, .075], [0, .112]], 6); g.pop(); g.at(0, .0, .055, q => q.box(.115, .075, .09, { b: 0, taper: 1.1 })); g.use('#0c0a09', 1); for (const k of [-1, 1]) g.poly([[k * .043 - .026, .072, .118], [k * .043 + .026, .072, .118], [k * .043 + .022, .112, .112], [k * .043 - .022, .112, .112]]); g.poly([[-.013, .05, .116], [.013, .05, .116], [0, .072, .12]]); }, rx, ry, 0, s); [this.col, this.rm] = o; return this; }
  bone(x, y, z, l, ry, rx = 0, col = '#968a6d') { const o = [this.col, this.rm]; this.at(x, y, z, g => { g.use(col, .72); g.tube([[-l / 2, 0, 0], [-l * .38, 0, 0], [l * .38, 0, 0], [l / 2, 0, 0]], [.032, .017, .017, .032], 4); }, rx, ry); [this.col, this.rm] = o; return this; }
  chain(x, y0, y1, z, s = 1) { const n = Math.max(1, Math.round((y1 - y0) / (.13 * s))), h = (y1 - y0) / n; for (let i = 0; i < n; i++) this.at(x, y0 + h * (i + .5), z, g => { const a = .032 * s, c = h * .62, p = []; for (let k = 0; k < 6; k++) { const q = k / 6 * 6.283; p.push([Math.cos(q) * a, Math.sin(q) * c, 0]); } g.tube(p, .012 * s, 3, { closed: true }); }, 0, i % 2 ? 1.57 : 0); return this; }
  candle(x, y, z, h, r = .03, lit = true) { const o = [this.col, this.rm]; this.at(x, y, z, g => { g.use('#cbbb93', .55); g.lathe([[r * 1.7, 0, .8], [r * 1.15, .012], [r, h * .5], [r * .95, h], [r * .6, h - .004], [0, h - .01]], 6); if (lit) { g.use('#ffb648', .5, 0, 9); g.lathe([[0, h + .005], [r * .5, h + .035], [r * .34, h + .075], [0, h + .13]], 5); } }); [this.col, this.rm] = o; return this; }
  /** 뿔 달린 그릇(벌린 입) 문장: 평면 조각. 가운데가 원점, 폭 약 1.1·s, 높이 약 1.4·s */
  maw(z = 0, s = 1, nz = 1) {
    const P = p => this.poly(p.map(([x, y]) => [x * s, y * s, z]), [0, 0, nz]), bz = (a, b, c, d, t) => { const u = 1 - t; return [0, 1].map(i => a[i] * u * u * u + 3 * b[i] * u * u * t + 3 * c[i] * u * t * t + d[i] * t * t * t); };
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const o = t => bz([.32, .1], [.58, .14], [.6, .5], [.3, .8], t), n = t => bz([.17, .1], [.36, .2], [.42, .46], [.3, .8], t), q = [n(i / 6), o(i / 6), o((i + 1) / 6), n((i + 1) / 6)].map(([x, y]) => [x * k, y]); P(i === 5 ? q.slice(0, 3) : q); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI, b = (i + 1) / 8 * Math.PI, p = (t, r, h) => [Math.cos(t) * r, .06 - Math.sin(t) * h]; P([p(a, .37, .5), p(b, .37, .5), p(b, .27, .38), p(a, .27, .38)]); }
    P([[-.41, .02], [.41, .02], [.41, .1], [-.41, .1]]); for (const x of [-.17, 0, .17]) P([[x - .065, .02], [x + .065, .02], [x, x ? -.13 : -.2]]); P([[-.05, -.42], [.05, -.42], [.06, -.58], [-.06, -.58]]); P([[-.2, -.58], [.2, -.58], [.26, -.66], [-.26, -.66]]); return P([[0, .16], [.075, .38], [0, .64], [-.075, .38]]);
  }
  /** 봉인한 그릇 단지. num: 뼈 이름표의 로마 숫자, lit: 금으로 새는 불빛 */
  jar(num = '', s = 1, lit = 0) { const o = [this.col, this.rm], n = s < .7 ? 7 : 9; this.at(0, 0, 0, g => { g.use('#5a4a42', .55); g.lathe([[.17, 0, .6], [.21, .03, .8], [.31, .28, .95], [.32, .46, 1.1], [.25, .66, 1.05], [.16, .75, .85], [.18, .79, 1.1], [.18, .84, 1.1]].filter((_, i) => n > 7 || i % 6 !== 1), n); g.use('#34343a', .5, .8); for (const [r, y] of n > 7 ? [[.292, .2], [.285, .59]] : [[.285, .59]]) g.lathe([[r, y - .03], [r + .025, y], [r - .004, y + .03]], n); g.use('#4c100d', .4); g.lathe([[.2, .78], [.215, .85], [.13, .92], [0, .94]], n - 1); if (s > .6) for (const a of [.4, 5.7]) g.at(Math.sin(a) * .2, .74, Math.cos(a) * .2, q => q.ball(.035, 5, { sy: 2, rows: 3 })); if (num) { g.use('#8a7c60', .75); g.at(0, .33, .315, q => q.box(.3, .19, .03, { b: .01 })); g.num(num, 0, .425, .333, .12); } if (lit) { g.use('#ff5a1e', .5, 0, 2.4 * lit); const p = [[-.2, .62, .19], [-.13, .52, .27], [-.17, .42, .275], [-.09, .3, .3], [-.12, .16, .25]]; for (let i = 0; i < 4; i++) { const [a, b, c] = p[i], [d, e, f] = p[i + 1], w = .02; g.poly([[a - w, b, c], [a + w, b, c + .01], [d + w * .7, e, f + .01], [d - w * .7, e, f]]); } } }, 0, 0, 0, s); [this.col, this.rm] = o; return this; }
  /** 새긴 로마 숫자(+z를 본다) */
  num(t, x, y, z, h) { const o = [this.col, this.rm], w = { I: .3, V: .72, X: .72 }, L = [...t].reduce((a, c) => a + w[c] * h, 0); let u = x - L / 2; this.use('#1a100c', .9); for (const c of t) { const q = w[c] * h, m = u + q / 2, d = h * .1, S = (a, b) => this.poly([[a - d, y - h / 2, z], [a + d, y - h / 2, z], [b + d, y + h / 2, z], [b - d, y + h / 2, z]]); if (c === 'I') S(m, m); else { S(c === 'V' ? m : m - q * .32, c === 'V' ? m - q * .34 : m + q * .32); S(c === 'V' ? m : m + q * .32, c === 'V' ? m + q * .34 : m - q * .32); } u += q; } [this.col, this.rm] = o; return this; }
  /** 두 점 사이에 늘어진 사슬. l: 고리 길이, sag: 처짐 */
  links(a, b, l = .4, sag = 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / (l * .72))), P = t => new T.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t), y = new T.Vector3(0, 1, 0), q = new T.Quaternion(), r = new T.Quaternion(); for (let i = 0; i < n; i++) { const c = P((i + .5) / n), d = P((i + 1) / n).sub(P(i / n)).normalize(); q.setFromUnitVectors(y, d).multiply(r.setFromAxisAngle(y, i % 2 ? 1.57 : 0)); const p = []; for (let k = 0; k < 6; k++) { const t = k / 6 * 6.283, v = new T.Vector3(Math.cos(t) * l * .29, Math.sin(t) * l * .47, 0).applyQuaternion(q).add(c); p.push([v.x, v.y, v.z]); } this.tube(p, l * .1, 3, { closed: true }); } return this; }
  build() {
    const { p, n: N, i: I } = this; for (let t = 0; t < I.length; t += 3) { // 면 방향을 정점 법선에 맞춘다
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; }
    }
    const g = new T.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('aMat', new T.BufferAttribute(new Float32Array(this.m), 3)); g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}
