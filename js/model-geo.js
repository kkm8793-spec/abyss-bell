// 절차적 메시 제작기: 부품(Part)을 만들어 하나의 스킨드 지오메트리로 합친다. 정점색, 재질값, 뼈 가중치, 구운 그늘(AO) 포함.
import * as T from 'three';
export const TAU = Math.PI * 2, D2R = Math.PI / 180;
const _c = new T.Color(), cache = new Map();
/** 색 → 선형 rgb 배열 */
export function rgb(h) { if (Array.isArray(h)) return h; let v = cache.get(h); if (!v) { _c.set(h); cache.set(h, v = [_c.r, _c.g, _c.b]); } return v; }
export const mix = (a, b, t) => { a = rgb(a); b = rgb(b); t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const mul = (a, k) => { a = rgb(a); return [a[0] * k, a[1] * k, a[2] * k]; };
export const ss = (a, b, v) => { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
const h3 = (x, y, z) => { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
export function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), w = f(z - zi), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), L(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v), L(L(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), L(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w);
}
const _m = new T.Matrix4(), _e = new T.Euler(), _v = new T.Vector3();

export class Part {
  constructor() { this.p = []; this.f = []; this.uv = []; }
  v(x, y, z, u = 0, w = 0) { this.p.push(x, y, z); this.uv.push(u, w); return this.p.length / 3 - 1; }
  tri(a, b, c, tag = 0) { this.f.push(a, b, c, tag); }
  quad(a, b, c, d, tag = 0) { this.f.push(a, b, c, tag, a, c, d, tag); }
  mat(m) { const p = this.p; for (let i = 0; i < p.length; i += 3) { _v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m); p[i] = _v.x; p[i + 1] = _v.y; p[i + 2] = _v.z; } if (m.determinant() < 0) this.flip(); return this; }
  at(x = 0, y = 0, z = 0) { const p = this.p; for (let i = 0; i < p.length; i += 3) { p[i] += x; p[i + 1] += y; p[i + 2] += z; } return this; }
  /** 도 단위 회전 */ rot(x = 0, y = 0, z = 0, o = 'YXZ') { return this.mat(_m.makeRotationFromEuler(_e.set(x * D2R, y * D2R, z * D2R, o))); }
  scl(x, y = x, z = x) { return this.mat(_m.makeScale(x, y, z)); }
  flip() { const f = this.f; for (let i = 0; i < f.length; i += 4) { const t = f[i]; f[i] = f[i + 1]; f[i + 1] = t; } return this; }
  /** x 부호로 좌우 대칭 */ mx(s) { return s < 0 ? this.scl(-1, 1, 1) : this; }
  map(fn) { const p = this.p, q = this.uv; for (let i = 0, j = 0; i < p.length; i += 3, j += 2) { const r = fn(p[i], p[i + 1], p[i + 2], q[j], q[j + 1]); p[i] = r[0]; p[i + 1] = r[1]; p[i + 2] = r[2]; } return this; }
  join(o) { const b = this.p.length / 3; this.p.push(...o.p); this.uv.push(...o.uv); for (let i = 0; i < o.f.length; i += 4) this.f.push(o.f[i] + b, o.f[i + 1] + b, o.f[i + 2] + b, o.f[i + 3]); return this; }
  clone() { const q = new Part(); q.p = this.p.slice(); q.f = this.f.slice(); q.uv = this.uv.slice(); return q; }
}
/** 고리들을 이어 붙인 몸체. ring: [y, rx, rz, ox, oz, pw(각짐: 2 원, 4 네모)] , o.f(x,y,z,각도)→[x,y,z] 변형 */
export function loft(rings, n = 12, o = {}) {
  const p = new Part(), R = rings.length;
  rings.forEach(([y, rx, rz = rx, ox = 0, oz = 0, pw = 2], i) => { for (let j = 0; j < n; j++) { const a = TAU * j / n + (o.rot || 0), s = Math.sin(a), c = Math.cos(a), k = pw === 2 ? 1 : (Math.abs(s) ** pw + Math.abs(c) ** pw) ** (-1 / pw); let q = [s * k * rx + ox, y, c * k * rz + oz]; if (o.f) q = o.f(...q, a, i); p.v(q[0], q[1], q[2], j / n, i / (R - 1)); } });
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, tg = o.tag ? o.tag(i, j) : 0; if (tg < 0) continue; p.quad(i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j, tg); }
  const cap = (i, up) => { let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { const b = (i * n + j) * 3; x += p.p[b]; y += p.p[b + 1]; z += p.p[b + 2]; } const c = p.v(x / n, y / n + (up ? o.dome || 0 : -(o.dome0 || 0)), z / n, .5, up ? 1 : 0); for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; up ? p.tri(a, b, c) : p.tri(b, a, c); } };
  if (o.cap0 !== false) cap(0, false); if (o.cap1 !== false) cap(R - 1, true); return p;
}
export const ball = (r, n = 10, m = 7, sx = 1, sy = 1, sz = 1) => { const R = []; for (let i = 1; i < m; i++) { const a = Math.PI * i / m; R.push([-Math.cos(a) * r * sy, Math.sin(a) * r * sx, Math.sin(a) * r * sz]); } return loft(R, n, { dome: r * sy * (1 - Math.cos(Math.PI / m)), dome0: r * sy * (1 - Math.cos(Math.PI / m)) }); };
/** 곡선을 따라가는 관. pts:[[x,y,z]], r: 수/배열/함수(t)→반지름 또는 [rx,rz] */
export function tube(pts, r, n = 6, o = {}) {
  const p = new Part(), N = pts.length, P = pts.map(a => new T.Vector3(...a)), X = new T.Vector3(...(o.x || [1, 0, 0])), Y = new T.Vector3(), Z = new T.Vector3();
  for (let i = 0; i < N; i++) {
    Y.subVectors(P[o.closed ? (i + 1) % N : Math.min(N - 1, i + 1)], P[o.closed ? (i + N - 1) % N : Math.max(0, i - 1)]).normalize(); X.addScaledVector(Y, -X.dot(Y)); if (X.lengthSq() < 1e-4) X.set(Y.y, Y.z, Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y + Y.x * Y.z)); X.normalize(); Z.crossVectors(X, Y);
    const t = i / (N - 1); let q = typeof r === 'function' ? r(t) : Array.isArray(r) ? r[i] : r; const a0 = Array.isArray(q) ? q[0] : q, b0 = Array.isArray(q) ? q[1] : q;
    for (let j = 0; j < n; j++) { const a = TAU * j / n + (o.rot || 0), s = Math.sin(a) * a0, c = Math.cos(a) * b0; p.v(P[i].x + X.x * s + Z.x * c, P[i].y + X.y * s + Z.y * c, P[i].z + X.z * s + Z.z * c, j / n, t); }
  }
  const E = o.closed ? N : N - 1; for (let i = 0; i < E; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, i2 = (i + 1) % N; p.quad(i * n + j, i * n + k, i2 * n + k, i2 * n + j, o.tag ? o.tag(i, j) : 0); }
  if (!o.closed) for (let j = 1; j < n - 1; j++) { if (!o.open) p.tri(0, j + 1, j); p.tri((N - 1) * n, (N - 1) * n + j, (N - 1) * n + j + 1); } return p;
}
/** 베지어 점 목록 */
export function curve(P, n = 8) { const c = P.length === 3 ? new T.QuadraticBezierCurve3(...P.map(a => new T.Vector3(...a))) : P.length === 4 ? new T.CubicBezierCurve3(...P.map(a => new T.Vector3(...a))) : new T.CatmullRomCurve3(P.map(a => new T.Vector3(...a))); return c.getPoints(n - 1).map(v => [v.x, v.y, v.z]); }
export const horn = (P, r, n = 6, k = 8, tip = .06) => tube(curve(P, k), t => r * (1 - t) ** .75 + r * tip, n);
export const ring = (r, t, n = 14, m = 6, rz = r, sy = 1) => { const P = []; for (let i = 0; i < n; i++) { const a = TAU * i / n; P.push([Math.sin(a) * r, 0, Math.cos(a) * rz]); } return tube(P, () => [t, t * sy], m, { closed: true, x: [0, 1, 0] }); };
/** 모서리를 깎은 상자. tx,tz: 윗면 비율 */
export function box(w, h, d, b = .01, tx = 1, tz = 1) {
  const p = new Part(), I = {}; w /= 2; h /= 2; d /= 2;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const kx = y > 0 ? tx : 1, kz = y > 0 ? tz : 1; I[[x, y, z, 0]] = p.v(x * w * kx, y * (h - b), z * (d * kz - b)); I[[x, y, z, 1]] = p.v(x * (w * kx - b), y * h, z * (d * kz - b)); I[[x, y, z, 2]] = p.v(x * (w * kx - b), y * (h - b), z * d * kz); }
  const quad = (ks, tag) => { const i = ks.map(k => I[k]), g = j => new T.Vector3(p.p[i[j] * 3], p.p[i[j] * 3 + 1], p.p[i[j] * 3 + 2]), a = g(0), n = g(1).sub(a).cross(g(2).sub(a)), c = new T.Vector3(); i.forEach((_, j) => c.add(g(j))); const ok = n.dot(c) > 0; if (i.length === 3) ok ? p.tri(i[0], i[1], i[2], tag) : p.tri(i[0], i[2], i[1], tag); else ok ? p.quad(...i, tag) : p.quad(i[0], i[3], i[2], i[1], tag); };
  for (const s of [-1, 1]) { quad([[s, -1, -1, 0], [s, 1, -1, 0], [s, 1, 1, 0], [s, -1, 1, 0]], 0); quad([[-1, s, -1, 1], [1, s, -1, 1], [1, s, 1, 1], [-1, s, 1, 1]], 0); quad([[-1, -1, s, 2], [1, -1, s, 2], [1, 1, s, 2], [-1, 1, s, 2]], 0); }
  for (const a of [-1, 1]) for (const c of [-1, 1]) { quad([[a, c, -1, 0], [a, c, 1, 0], [a, c, 1, 1], [a, c, -1, 1]], 1); quad([[a, -1, c, 0], [a, 1, c, 0], [a, 1, c, 2], [a, -1, c, 2]], 1); quad([[-1, a, c, 1], [1, a, c, 1], [1, a, c, 2], [-1, a, c, 2]], 1); for (const e of [-1, 1]) quad([[a, c, e, 0], [a, c, e, 1], [a, c, e, 2]], 1); }
  return p;
}
/** 두께 있는 곡면. fn(u,v)→[x,y,z], 바깥 = du×dv 쪽. 가장자리 면은 tag 1 */
export function shell(fn, nu, nv, th = .012, o = {}) {
  const p = new Part(), P = [], W = nu + 1, H = nv + 1, a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) P.push(new T.Vector3(...fn(i / nu, j / nv)));
  const at = (i, j) => P[(o.closed ? (i + nu) % nu : Math.max(0, Math.min(nu, i))) + Math.max(0, Math.min(nv, j)) * W], N = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { a.subVectors(at(i + 1, j), at(i - 1, j)); b.subVectors(at(i, j + 1), at(i, j - 1)); n.crossVectors(a, b); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); N.push(n.normalize().clone()); const q = P[i + j * W]; p.v(q.x, q.y, q.z, i / nu, j / nv); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = P[i + j * W], m = N[i + j * W], t = typeof th === 'function' ? th(i / nu, j / nv) : th; p.v(q.x - m.x * t, q.y - m.y * t, q.z - m.z * t, i / nu, j / nv); }
  const O = W * H, id = (i, j) => i + j * W; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.hole && o.hole((i + .5) / nu, (j + .5) / nv)) continue; p.quad(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1), 0); p.quad(O + id(i, j), O + id(i, j + 1), O + id(i + 1, j + 1), O + id(i + 1, j), 2); }
  for (let i = 0; i < nu; i++) { p.quad(id(i + 1, 0), id(i, 0), O + id(i, 0), O + id(i + 1, 0), 1); p.quad(id(i, nv), id(i + 1, nv), O + id(i + 1, nv), O + id(i, nv), 1); }
  if (!o.closed) for (let j = 0; j < nv; j++) { p.quad(id(0, j), id(0, j + 1), O + id(0, j + 1), O + id(0, j), 1); p.quad(id(nu, j + 1), id(nu, j), O + id(nu, j), O + id(nu, j + 1), 1); }
  return p;
}
/** 칼날: +Y로 뻗고 너비는 Z(날 방향 +Z), 두께는 X. secs:[y, 앞너비, 뒷너비, 두께, z이동, x이동] */
export function blade(secs, o = {}) {
  const p = new Part(), k = o.k ?? .55, N = 6; for (const [y, w, wb = w, t = .01, oz = 0, ox = 0] of secs) { p.v(ox, y, w + oz); p.v(t + ox, y, w * k + oz); p.v(t + ox, y, -wb * k + oz); p.v(ox, y, -wb + oz); p.v(-t + ox, y, -wb * k + oz); p.v(-t + ox, y, w * k + oz); }
  const tg = [1, 0, 1, 1, 0, 1]; for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < N; j++) p.quad(i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j, tg[j]);
  for (let j = 1; j < N - 1; j++) { p.tri(0, j + 1, j); const b = (secs.length - 1) * N; p.tri(b, b + j, b + j + 1); } return p;
}
/** 평면 도형(xy)을 두께 d로 밀고 모서리를 깎음 */
export function extrude(pts, d, b = .008) {
  const p = new Part(), n = pts.length; let cx = 0, cy = 0, ar = 0; pts.forEach(([x, y], i) => { cx += x / n; cy += y / n; const q = pts[(i + 1) % n]; ar += x * q[1] - q[0] * y; }); if (ar < 0) pts = pts.slice().reverse();
  const ins = pts.map(([x, y], i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], e1 = [x - a[0], y - a[1]], e2 = [c[0] - x, c[1] - y], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1, nx = -(e1[1] / l1 + e2[1] / l2), ny = e1[0] / l1 + e2[0] / l2, l = Math.hypot(nx, ny) || 1; return [x + nx / l * b, y + ny / l * b]; });
  const add = (arr, z) => arr.map(([x, y]) => p.v(x, y, z)), F = add(ins, d / 2), A = add(pts, d / 2 - b), B = add(pts, -d / 2 + b), K = add(ins, -d / 2), tr = T.ShapeUtils.triangulateShape(ins.map(q => new T.Vector2(...q)), []);
  for (const [a, b2, c] of tr) { p.tri(F[a], F[b2], F[c]); p.tri(K[a], K[c], K[b2]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; p.quad(A[i], A[j], F[j], F[i], 1); p.quad(B[i], B[j], A[j], A[i], 0); p.quad(K[i], K[j], B[j], B[i], 1); } return p;
}
/** 사슬: 점 a→b 처짐 sag */
export function chain(a, b, sag = .1, link = .045, t = .009) { const L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + sag * 1.4, n = Math.max(2, Math.round(L / (link * 1.35))), p = new Part(), P = []; for (let i = 0; i <= n; i++) { const k = i / n; P.push(new T.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k)); }
  const q = new T.Quaternion(), up = new T.Vector3(0, 0, 1); for (let i = 0; i < n; i++) { const d = P[i + 1].clone().sub(P[i]), l = ring(link * .42, t, 6, 4, link * .8).rot(0, 0, i % 2 ? 90 : 0); q.setFromUnitVectors(up, d.normalize()); l.mat(_m.makeRotationFromQuaternion(q)); const m = P[i].clone().add(P[i + 1]).multiplyScalar(.5); p.join(l.at(m.x, m.y, m.z)); } return p; }

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.am = []; this.si = []; this.sw = []; this.idx = []; this.ao = []; this.gloss = null; }
  /** o: c 색(문자열|[아래,위]|함수(x,y,z,u,v,tag)), edge 모서리 밝기배율|색, in 안쪽(tag2) 색, r 거칠기, m 금속, e 발광배율, b 뼈번호, w(x,y,z,u,v)→[뼈,무게,...], crease 각, nz 얼룩, ao 그늘세기 */
  add(part, o) {
    const { edge = 1.4, r = .8, m = 0, e = 0, b = 0, w = null, crease = 40, nz = .16, ao = 1 } = o, P = part.p, F = part.f, U = part.uv, nv = P.length / 3, id = new Int32Array(nv), map = new Map(); let ids = 0, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < nv; i++) { const k = (Math.round(P[i * 3] * 2e4) + 65536) + (Math.round(P[i * 3 + 1] * 2e4) + 65536) * 131072 + (Math.round(P[i * 3 + 2] * 2e4) + 65536) * 17179869184; let q = map.get(k); if (q === undefined) map.set(k, q = ids++); id[i] = q; y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); }
    const nf = F.length / 4, FN = new Float32Array(nf * 4), adj = Array.from({ length: ids }, () => []);
    for (let f = 0; f < nf; f++) { const a = F[f * 4] * 3, c = F[f * 4 + 1] * 3, d = F[f * 4 + 2] * 3, ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); FN[f * 4 + 3] = l; if (l < 1e-12) continue; FN[f * 4] = x / l; FN[f * 4 + 1] = y / l; FN[f * 4 + 2] = z / l; for (let k = 0; k < 3; k++) adj[id[F[f * 4 + k]]].push(f); }
    const cos = Math.cos(crease * D2R), out = new Map(), c0 = typeof o.c === 'function' ? null : typeof o.c === 'string' ? [rgb(o.c), rgb(o.c)] : typeof o.c[0] === 'number' ? [o.c, o.c] : [rgb(o.c[0]), rgb(o.c[1])], ed = typeof edge === 'number' ? null : rgb(edge), inn = o.in ? rgb(o.in) : null;
    for (let f = 0; f < nf; f++) {
      if (FN[f * 4 + 3] < 1e-12) continue; const tg = F[f * 4 + 3], tri = [];
      for (let k = 0; k < 3; k++) {
        const i = F[f * 4 + k]; let x = 0, y = 0, z = 0; for (const g of adj[id[i]]) { const d = FN[g * 4] * FN[f * 4] + FN[g * 4 + 1] * FN[f * 4 + 1] + FN[g * 4 + 2] * FN[f * 4 + 2]; if (d > cos) { const a = FN[g * 4 + 3]; x += FN[g * 4] * a; y += FN[g * 4 + 1] * a; z += FN[g * 4 + 2] * a; } }
        const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const key = ((w ? i : id[i]) * 3 + tg) * 531441 + (Math.round(x * 40) + 40) + (Math.round(y * 40) + 40) * 81 + (Math.round(z * 40) + 40) * 6561; let q = out.get(key);
        if (q === undefined) {
          q = this.pos.length / 3; out.set(key, q); const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2], u = U[i * 2], v = U[i * 2 + 1]; this.pos.push(px, py, pz); this.nor.push(x, y, z);
          let c = c0 ? mix(c0[0], c0[1], (py - y0) / (y1 - y0 || 1)) : rgb(o.c(px, py, pz, u, v, tg)); if (tg === 1) c = ed || mul(c, edge); else if (tg === 2 && inn) c = inn;
          const n = 1 - nz + 2 * nz * noise(px * 13 + 5, py * 13, pz * 13 + 9) * (.6 + .8 * noise(px * 47, py * 47 + 3, pz * 47)); this.col.push(c[0] * n, c[1] * n, c[2] * n);
          const rr = typeof r === 'function' ? r(px, py, pz) : r; this.am.push(rr, m, e); this.ao.push(e > 0 ? 0 : ao); const s = w ? w(px, py, pz, u, v) : [b, 1], I = [0, 0, 0, 0], W = [0, 0, 0, 0]; let sum = 0; for (let a = 0; a < Math.min(4, s.length / 2); a++) { I[a] = s[a * 2]; W[a] = Math.max(0, s[a * 2 + 1]); sum += W[a]; } if (!(sum > 0)) { W[0] = 1; sum = 1; } this.si.push(...I); this.sw.push(...W.map(a => a / sum));
        } tri.push(q);
      } this.idx.push(...tri);
    } return this;
  }
  /** 쉬는 자세 행렬(뼈마다 Float32 16개)로 펼쳐 그늘을 굽는다. post(x,y,z,nx,ny,nz,c,bone)→c 추가 채색 */
  bake(M, scale, { cell = .036, post = null, ground = .55, strength = 1 } = {}) {
    const n = this.pos.length / 3, S = new Float32Array(n * 3), N = new Float32Array(n * 3), P = this.pos, Q = this.nor; let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; if (!n) return;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const w = this.sw[i * 4 + k]; if (!w) continue; const o = this.si[i * 4 + k] * 16, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = Q[i * 3], b = Q[i * 3 + 1], c = Q[i * 3 + 2]; for (let r = 0; r < 3; r++) { S[i * 3 + r] += w * (M[o + r] * x + M[o + 4 + r] * y + M[o + 8 + r] * z + M[o + 12 + r]) / scale; N[i * 3 + r] += w * (M[o + r] * a + M[o + 4 + r] * b + M[o + 8 + r] * c); } }
    for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let r = 0; r < 3; r++) { N[i * 3 + r] /= l; mn[r] = Math.min(mn[r], S[i * 3 + r]); mx[r] = Math.max(mx[r], S[i * 3 + r]); } }
    const G = mn.map((a, i) => Math.ceil((mx[i] - a) / cell) + 3), vox = new Uint8Array(Math.min(4e6, G[0] * G[1] * G[2])), at = (x, y, z) => { const i = Math.floor((x - mn[0]) / cell) + 1, j = Math.floor((y - mn[1]) / cell) + 1, k = Math.floor((z - mn[2]) / cell) + 1; return i < 0 || j < 0 || k < 0 || i >= G[0] || j >= G[1] || k >= G[2] ? -1 : i + G[0] * (j + G[1] * k); };
    for (let t = 0; t < this.idx.length; t += 3) { const [a, b, c] = [this.idx[t] * 3, this.idx[t + 1] * 3, this.idx[t + 2] * 3], L = Math.max(Math.hypot(S[a] - S[b], S[a + 1] - S[b + 1], S[a + 2] - S[b + 2]), Math.hypot(S[a] - S[c], S[a + 1] - S[c + 1], S[a + 2] - S[c + 2])), q = Math.min(24, Math.ceil(L / cell)); for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const u = i / q || 0, v = j / q || 0, w = 1 - u - v, h = at(S[a] * w + S[b] * u + S[c] * v, S[a + 1] * w + S[b + 1] * u + S[c + 1] * v, S[a + 2] * w + S[b + 2] * u + S[c + 2] * v); if (h >= 0) vox[h] = 1; } }
    const D = []; for (let i = 0; i < 22; i++) { const y = 1 - 2 * (i + .5) / 22, r = Math.sqrt(1 - y * y), a = i * 2.39996; D.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    const H = mx[1] - mn[1]; for (let i = 0; i < n; i++) {
      const x = S[i * 3], y = S[i * 3 + 1], z = S[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2]; let occ = 0, tot = 0; const A = this.ao[i];
      if (A > 0) { for (const [dx, dy, dz] of D) { const d = dx * a + dy * b + dz * c; if (d < .15) continue; tot += d; const ox = x + a * cell * 1.5, oy = y + b * cell * 1.5, oz = z + c * cell * 1.5; for (let s = 1; s < 8; s++) { const h = at(ox + dx * cell * s, oy + dy * cell * s, oz + dz * cell * s); if (h < 0) break; if (vox[h]) { occ += d * (1 - s / 9); break; } } } const k = Math.max(.1, 1 - A * strength * 1.25 * occ / (tot || 1)), g = 1 - (1 - ground) * (1 - ss(0, .62, (y - mn[1]) / H)); for (let r = 0; r < 3; r++) this.col[i * 3 + r] *= k * g; }
      if (post) { const q = post(x, y, z, a, b, c, [this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]], this.si[i * 4], this.am[i * 3 + 2]); if (q) { this.col[i * 3] = q[0]; this.col[i * 3 + 1] = q[1]; this.col[i * 3 + 2] = q[2]; } }
    }
  }
  geometry() {
    const g = new T.BufferGeometry(), n = this.pos.length / 3, F = (a, s) => new T.BufferAttribute(new Float32Array(a), s); g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('color', F(this.col, 3)); g.setAttribute('aMat', F(this.am, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(this.si), 4)); g.setAttribute('skinWeight', F(this.sw, 4)); g.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); return g;
  }
}
