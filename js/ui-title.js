// 첫 화면: 그림·제목·로딩. three.js 없이 바로 뜬다. index.html과 ui.js가 같은 모듈을 함께 쓴다.
// 그림은 전부 캔버스로 그린다. 높이 그림(밝을수록 앞)을 칠한 뒤 그 기울기에 빛을 비춰 연기와 뼈, 글자의 부피를 만든다.
import { KO, LANGS, lang, setLang, tr } from './lang.js';
import { REDUCED, el, skin, tap } from './ui-dom.js';
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, floor, round, exp } = Math;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); return [c, c.getContext('2d', { willReadFrequently: true })]; };
const glow = (g, x, y, r, c, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(.35, c + '66'); q.addColorStop(1, c + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
const smooth = (a, b, v) => { v = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return v * v * (3 - 2 * v); };
// ── 연기 무늬: 이어 붙여도 티가 안 나는 256칸 잡음 하나를 여러 배율로 읽는다 ──
let NZ = null;
function noise() {
  if (NZ) return; NZ = new Float32Array(65536); seed = 23;
  for (let o = 0, a = .5; o < 6; o++, a *= .56) { const p = 4 << o, m = p - 1, s = 256 / p, L = Float32Array.from({ length: p * p }, rnd); for (let y = 0; y < 256; y++) { const v = y / s, y0 = floor(v), fy = smooth(0, 1, v - y0), r0 = (y0 & m) * p, r1 = ((y0 + 1) & m) * p; for (let x = 0; x < 256; x++) { const u = x / s, x0 = floor(u), fx = smooth(0, 1, u - x0), a0 = x0 & m, a1 = (x0 + 1) & m, t = L[r0 + a0] + (L[r0 + a1] - L[r0 + a0]) * fx, b = L[r1 + a0] + (L[r1 + a1] - L[r1 + a0]) * fx; NZ[y * 256 + x] += (t + (b - t) * fy - .5) * a; } } }
  for (let i = 0; i < 65536; i++) NZ[i] = min(1, max(0, .5 + NZ[i] * 1.35));
}
const nz = (x, y) => { const X = floor(x), Y = floor(y), fx = x - X, fy = y - Y, a = X & 255, b = (X + 1) & 255, c = (Y & 255) << 8, d = ((Y + 1) & 255) << 8, t = NZ[c + a] + (NZ[c + b] - NZ[c + a]) * fx, u = NZ[d + a] + (NZ[d + b] - NZ[d + a]) * fx; return t + (u - t) * fy; };
/** 상자 흐림 두 번(ctx.filter는 사파리에 없다) */
function blur(src, w, h, r) {
  r = max(1, round(r)); let a = Float32Array.from(src), b = new Float32Array(a.length); const k = 1 / (r * 2 + 1);
  const pass = (s, d, n, m, st, ln) => { for (let j = 0; j < m; j++) { const o = j * ln; let q = s[o] * (r + 1); for (let i = 0; i < r; i++) q += s[o + min(n - 1, i) * st]; for (let i = 0; i < n; i++) { q += s[o + min(n - 1, i + r) * st]; d[o + i * st] = q * k; q -= s[o + max(0, i - r) * st]; } } };
  for (let i = 0; i < 2; i++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); } return a;
}
/** 높이 그림에 빛 비추기. paint: 빨강=높이, 초록=단단함(연기처럼 일그러지지 않음). emit: 스스로 빛나는 곳 */
function relief(x0, y0, w, h, R, paint, emit, o) {
  const W = round(w * R), H = round(h * R), n = W * H, [, hg] = mk(W, H), [, eg] = mk(W, H); for (const q of [hg, eg]) q.setTransform(R, 0, 0, R, -x0 * R, -y0 * R); paint(hg); emit(eg);
  const D = hg.getImageData(0, 0, W, H).data, E = eg.getImageData(0, 0, W, H).data, A = new Float32Array(n), Z = new Float32Array(n), K0 = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { const a = D[j + 3] / 255; A[i] = a; Z[i] = D[j] / 255 * a; K0[i] = D[j + 1] / 255 * a; }
  const S = blur(Z, W, H, R * (o.soft || .014)), F = blur(Z, W, H, max(1, R * .0022)), K = blur(K0, W, H, R * .006), B = (o.deep || .2) * R / 2, [c, g] = mk(W, H), img = g.createImageData(W, H), O = img.data, [mx, my] = o.at, wa = (o.warp || 0) * R * 2, reach = o.reach || .4;
  for (let y = 1, i = W + 1; y < H - 1; y++, i += 2) for (let x = 1; x < W - 1; x++, i++) {
    const ux = x / R + x0, uy = y / R + y0, k = min(1, K[i] * 2.8), f = 1 - k, n1 = nz(ux * 95 + 7, uy * 95 + 31), n2 = nz(ux * 95 + 131, uy * 95 + 77); let j = i;
    if (wa && f > .02) { const X = min(W - 2, max(1, round(x + (n1 - .5) * wa * f))), Y = min(H - 2, max(1, round(y + (n2 - .5) * wa * f * 1.3))); if (K[Y * W + X] < .12) j = Y * W + X; }
    const p = i * 4, e = E[p + 3] / 255; let a = A[j]; if (a < .01 && e < .01) continue; const tex = nz(ux * 420 + 50, uy * 300 + n1 * 60); if (f > .02) { const lick = Y => A[min(H - 2, Y) * W + x] * max(0, 1 - K[min(H - 2, Y) * W + x] * 3) * smooth(.5, .74, nz(ux * 150 + n1 * 30, uy * 62 + 11)); a = a * (1 - f) + max(smooth(.12, .85, a + (tex - .55) * 1.05), wa ? max(lick(y + round(R * .05)) * .75, lick(y + round(R * .1)) * .5) : 0) * f; if (wa) a *= smooth(0, .09, min(x, W - x) / R); }
    let fw = .48 * k, sw = 1 - fw, gx = (S[j + 1] - S[j - 1]) * sw + (F[j + 1] - F[j - 1]) * fw, gy = (S[j + W] - S[j - W]) * sw + (F[j + W] - F[j - W]) * fw; gx = gx * B + (n1 - .5) * .5 * f; gy = gy * B + (n2 - .5) * .5 * f; const q = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    const dx = mx - ux, dy = my - uy, d = hypot(dx, dy) + .001, l1 = max(0, (-gx * dx / d - gy * dy / d + .22) * q) / (1 + d * d / reach / reach), ao = min(1.35, max(.12, .62 + (Z[j] - S[j]) * 2.6)), l2 = max(0, (gx * .5 + gy * .84 + .16) * q), al = (.45 + .85 * tex) * ao, vein = o.vein ? max(0, 1 - abs(nz(ux * 230 + n2 * 40, uy * 150 + 9) - .5) * 15) * f * max(0, 1 - d / .52) * o.vein : 0;
    const I = l1 * (o.fire || 2.4), C = l2 * (o.cold || .5), b = o.base || 1; O[p] = (9 * b + al * (I * 235 + C * 128) + vein * 255) * (1 - e) + E[p] * e; O[p + 1] = (8 * b + al * (I * 74 + I * I * 26 + C * 136) + vein * 92) * (1 - e) + E[p + 1] * e; O[p + 2] = (9 * b + al * (I * 22 + I * I * 12 + C * 146) + vein * 22) * (1 - e) + E[p + 2] * e; O[p + 3] = max(a, e) * 255;
  }
  g.putImageData(img, 0, 0); return { c, x: x0, y: y0, w, h };
}
// ── 높이 그림용 붓 ──
const ht = (h, k = 1) => `rgb(${round(h * 255)},${round(k * 255)},0)`, htA = (h, k, a) => `rgba(${round(h * 255)},${round(k * 255)},0,${a})`;
/** 둥근 덩어리 */
const lump = (g, x, y, rx, ry, h, k = 1, rot = 0, core = .55) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, htA(h, k, 1)); q.addColorStop(core, htA(h * .82, k, .96)); q.addColorStop(1, htA(h * .4, k, 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
const bez = (p, t) => { const u = 1 - t; return [0, 1].map(i => p.length === 3 ? u * u * p[0][i] + 2 * u * t * p[1][i] + t * t * p[2][i] : u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]); };
/** 굽은 관: 뿔, 팔, 다리. 넓은 띠부터 좁은 띠까지 겹쳐 가운데가 도톰하다. bend는 굵기가 줄어드는 곡선 */
const spine = (p, r0, r1, o = {}) => Array.from({ length: (o.n || 24) + 1 }, (_, i) => { const t = i / (o.n || 24), a = bez(p, max(0, t - .02)), b = bez(p, min(1, t + .02)), [x, y] = bez(p, t), d = hypot(b[0] - a[0], b[1] - a[1]) || 1, bu = o.belly ? 1 + o.belly * sin(t * Math.PI) : 1; return [x, y, -(b[1] - a[1]) / d, (b[0] - a[0]) / d, (r0 + (r1 - r0) * (o.pow ? t ** o.pow : t)) * bu]; });
const tube = (g, p, r0, r1, h, k = 1, o = {}) => { const S = spine(p, r0, r1, o), e = S[S.length - 1], a0 = Math.atan2(S[0][3], S[0][2]), a1 = Math.atan2(e[3], e[2]); const N = k > .5 ? 8 : 14; for (let l = 0; l < N; l++) { const f = 1 - l / (N + .5); g.fillStyle = htA(h * (.36 + .64 * Math.sqrt(1 - f * f)), k, k > .5 ? 1 : .24); g.beginPath(); for (const q of S) g.lineTo(q[0] + q[2] * q[4] * f, q[1] + q[3] * q[4] * f); g.arc(e[0], e[1], e[4] * f, a1, a1 - Math.PI, true); for (let i = S.length - 1; i >= 0; i--) { const q = S[i]; g.lineTo(q[0] - q[2] * q[4] * f, q[1] - q[3] * q[4] * f); } g.arc(S[0][0], S[0][1], r0 * f, a0 + Math.PI, a0, true); g.fill(); } };
/** 뿔의 마디 */
const rings = (g, p, r0, r1, m, o) => { const S = spine(p, r0, r1, { ...o, n: m }); S.forEach(([x, y, a, b, r], i) => { if (!i || i > m * .86) return; const q = S[i + 1] || S[i], ux = q[0] - x, uy = q[1] - y; for (const [d, h, al, w] of [[0, .06, .6, .3], [.34, 1, .32, .2]]) { g.strokeStyle = htA(h, 1, al * (1 - i / m)); g.lineWidth = hypot(ux, uy) * w; g.beginPath(); g.moveTo(x + a * r * .93 + ux * d, y + b * r * .93 + uy * d); g.quadraticCurveTo(x + ux * (d + .9), y + uy * (d + .9), x - a * r * .93 + ux * d, y - b * r * .93 + uy * d); g.stroke(); } }); };
const poly = (g, pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.fill(); };
/** 삐져나온 가시·이빨 */
const fang = (g, x, y, w, l, a, h) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(-w, 0, w, 0); q.addColorStop(0, ht(h * .55)); q.addColorStop(.45, ht(h)); q.addColorStop(1, ht(h * .5)); g.fillStyle = q; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * .55, l * .6, w * .15, l); g.quadraticCurveTo(w * .85, l * .5, w, 0); g.closePath(); g.fill(); g.restore(); };

// ── 악마: 빨려 들지 않으려고 버티는 연기 ── 좌표는 그림 너비를 1로 본다. 입은 M
const M = [.0, .72];
function demonHeight(g) {
  for (const s of [-1, 1]) {
    // 연기로 뭉친 어깨와 팔
    lump(g, s * .2, .43, .27, .19, .24, 0); lump(g, s * .33, .47, .19, .14, .34, 0, s * .5); tube(g, [[s * .2, .44], [s * .5, .38], [s * .545, .57]], .1, .07, .42, 0, { belly: .2 }); tube(g, [[s * .545, .54], [s * .55, .68], [s * .375, .7]], .072, .036, .52, .3, { belly: .25 });
    // 허공을 긁는 손
    lump(g, s * .35, .705, .06, .046, .72, 1, s * -.4, .7); for (const [a, l, w, o] of [[1.15, .1, .016, -.02], [.62, .135, .017, 0], [.2, .142, .017, .022], [-.2, .118, .015, .042]]) { const x = s * (.33 + o * .9), y = .715, k = [x - s * sin(a) * l * .62, y + cos(a) * l * .42], e = [x - s * sin(a * .5) * l * .72, y + cos(a * .5) * l * 1.05]; tube(g, [[x, y], k, e], w, .0025, .94, 1, { n: 14, belly: .25 }); lump(g, (x + k[0]) / 2, (y + k[1]) / 2 + .006, .012, .01, 1, 1); }
  }
  lump(g, 0, .47, .24, .17, .3, 0); tube(g, [[0, .44], [0, .6], M], .17, .012, .4, 0, { pow: .75 }); for (let i = 0; i < 5; i++) tube(g, [[(i - 2) * .08, .46], [(i - 2) * .075 + (i % 2 ? .02 : -.02), .6], [M[0] + (i - 2) * .003, M[1]]], .026, .004, .6, .15);
  // 뿔
  for (const s of [-1, 1]) { const p = [[s * .07, .165], [s * .25, .2], [s * .5, .13], [s * .4, -.062]], o = { n: 44, pow: .8 }; tube(g, p, .058, .008, .8, 1, o); rings(g, p, .058, .008, 19, o); }
  for (const s of [-1, 1]) { tube(g, [[s * .04, .13], [s * .052, .085], [s * .03, .035]], .02, .002, .7); tube(g, [[s * .082, .145], [s * .13, .1], [s * .118, .045]], .018, .002, .6); tube(g, [[s * .125, .32], [s * .2, .35], [s * .235, .43]], .026, .002, .52); tube(g, [[s * .11, .4], [s * .17, .44], [s * .185, .51]], .022, .002, .48); }
  // 해골 같은 얼굴
  lump(g, 0, .225, .15, .165, .6, 1, 0, .82); lump(g, 0, .36, .108, .13, .48, 1, 0, .78); for (const s of [-1, 1]) tube(g, [[s * .108, .3], [s * .116, .45], [s * .035, .535]], .028, .021, .55); tube(g, [[-.055, .528], [0, .568], [.055, .528]], .024, .024, .66);
  poly(g, [[-.074, .352], [-.03, .342], [.03, .342], [.074, .352], [.084, .42], [.06, .5], [0, .532], [-.06, .5], [-.084, .42]], ht(.03));
  for (const s of [-1, 1]) { lump(g, s * .066, .25, .058, .036, .08, 1, s * .42, .6); tube(g, [[0, .24], [s * .07, .222], [s * .155, .15]], .032, .014, .94, 1, { belly: .15 }); tube(g, [[s * .145, .235], [s * .122, .315], [s * .03, .338]], .027, .015, .84, 1, { belly: .15 }); lump(g, s * .108, .35, .018, .05, .2, 1, s * -.3); }
  tube(g, [[0, .125], [0, .2], [0, .32]], .014, .027, .86); for (const s of [-1, 1]) lump(g, s * .016, .328, .01, .015, .04, 1, s * .5); g.lineCap = 'round'; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) for (const [d, h, a] of [[0, .1, .5], [.006, 1, .25]]) { g.strokeStyle = htA(h, 1, a); g.lineWidth = .005; g.beginPath(); g.moveTo(s * .012, .152 + i * .019 + d); g.quadraticCurveTo(s * .05, .145 + i * .018 + d, s * (.1 + i * .01), .112 + i * .017 + d); g.stroke(); }
  for (const s of [-1, 1]) { fang(g, s * .058, .345, .0125, .084, s * .08, 1); fang(g, s * .036, .342, .0095, .046, s * .05, .97); fang(g, s * .015, .34, .0085, .036, 0, .94); fang(g, s * .054, .512, .011, -.066, s * -.12, .97); fang(g, s * .032, .528, .0085, -.038, s * -.06, .92); fang(g, s * .011, .536, .0075, -.03, 0, .9); }
}
function demonLight(g) {
  g.save(); g.beginPath(); for (const p of [[-.062, .37], [.062, .37], [.07, .43], [.05, .5], [0, .524], [-.05, .5], [-.07, .43]]) g.lineTo(...p); g.closePath(); g.clip(); let q = g.createRadialGradient(0, .515, .004, 0, .5, .125); q.addColorStop(0, '#fff0c8'); q.addColorStop(.22, '#ffa050f0'); q.addColorStop(.55, '#e8431ab0'); q.addColorStop(1, '#a01c0800'); g.fillStyle = q; g.fillRect(-.1, .36, .2, .2); g.restore();
  for (const s of [-1, 1]) { g.save(); g.translate(s * .064, .25); g.rotate(s * -.42); g.fillStyle = '#ff5a20'; g.beginPath(); g.moveTo(-.036, 0); g.quadraticCurveTo(0, -.021, .036, 0); g.quadraticCurveTo(0, .017, -.036, 0); g.fill(); g.fillStyle = '#ffd9a0'; g.beginPath(); g.ellipse(0, 0, .021, .0072, 0, 0, TAU); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(0, 0, .011, .0045, 0, 0, TAU); g.fill(); g.restore(); }
  // 입으로 빨려 드는 불길
  g.lineCap = 'round'; for (const [r0, c, w] of [[.075, '#ff4a1a30', 1], [.045, '#ff6a2a50', 1.4], [.02, '#ffb070a0', 2]]) { g.fillStyle = c; g.beginPath(); for (let k = -20; k <= 20; k++) { const t = 1 - abs(k) / 20, z = r0 * (1 - t) ** w + .003; g.lineTo(M[0] + (k < 0 ? -z : z) + sin(t * 7) * .012 * (1 - t), .52 + (M[1] - .52) * t); } g.fill(); }
  for (let i = 0; i < 7; i++) { g.beginPath(); for (let k = 0; k <= 20; k++) { const t = k / 20; g.lineTo(M[0] + sin(i * 2.4 + t * 3.4) * (1 - t) ** 1.3 * .085, .5 + i % 3 * .02 + (M[1] - .5 - i % 3 * .02) * t); } g.lineWidth = .0035 - i % 3 * .001; g.strokeStyle = i % 2 ? '#ff8a4a80' : '#ffd9a8b0'; g.stroke(); }
}
// ── 사람: 사슬에 묶여 무릎 꿇은 사람. 원점은 입, 1은 입에서 땅까지 ──
const FS = .43;
function manHeight(g) {
  g.save(); g.translate(...M); g.scale(FS, FS); const T = (p, r0, r1, h, o) => tube(g, p, r0, r1, h, 1, o);
  // 뒤로 끌리는 망토. 자락은 찢겨 있다
  poly(g, [[-.1, .2], [-.22, .3], [-.27, .5], [-.36, .72], [-.52, .9], [-.74, 1.03], [.1, 1.03], [.02, .6], [.0, .3]], ht(.26)); for (const [p, r, h, b] of [[[[-.17, .28], [-.24, .66], [-.64, 1.02]], .035, .42, .9], [[[-.13, .3], [-.18, .66], [-.44, 1.03]], .03, .5, .8], [[[-.08, .34], [-.1, .7], [-.25, 1.03]], .03, .46, .9], [[[-.02, .4], [.0, .75], [-.09, 1.03]], .03, .4, .8]]) T(p, r, r * 1.2, h, { belly: b });
  // 먼 팔: 앞으로 뻗어 허공을 움켜쥔다
  T([[.05, .3], [.19, .37], [.3, .27]], .052, .034, .4); T([[.3, .275], [.37, .2], [.395, .1]], .036, .02, .5, { belly: .2 }); for (const a of [-.7, -.25, .2, .75]) T([[.4, .1], [.4 + sin(a) * .075, .1 - cos(a) * .06], [.4 + sin(a + .45) * .125, .1 - cos(a + .45) * .115]], .012, .003, .55, { n: 10 });
  // 다리
  T([[.02, .62], [.15, .74], [.2, .95]], .1, .066, .52, { belly: .12 }); T([[.2, .97], [-.02, 1], [-.34, .985]], .05, .03, .46); T([[-.02, .62], [.03, .8], [.07, .97]], .1, .066, .64, { belly: .12 });
  // 뒤로 젖혀 활처럼 휜 몸통
  T([[-.01, .24], [.1, .42], [.0, .66]], .11, .096, .66); lump(g, .07, .3, .1, .1, .82, 1, -.3); lump(g, .09, .33, .055, .05, .96, 1, -.2); for (let i = 0; i < 4; i++) T([[.02, .41 + i * .04], [.08, .395 + i * .04], [.135 - i * .01, .42 + i * .04]], .012, .006, .86, { n: 10 }); T([[-.1, .61], [.02, .65], [.12, .59]], .02, .02, .85, { n: 14 });
  // 목과 머리: 얼굴은 하늘을 보고 입을 한껏 벌렸다. 턱은 오른쪽, 정수리는 왼쪽
  T([[.0, .28], [.03, .19], [-.02, .1]], .064, .052, .62); for (const x of [.0, .036]) T([[x + .03, .26], [x + .014, .19], [x - .004, .12]], .012, .008, .84, { n: 10 });
  T([[-.06, .2], [-.17, .24], [-.24, .15]], .075, .05, .5, { belly: .2 }); lump(g, -.135, .085, .115, .083, .72, 1, .12, .92); lump(g, -.04, .085, .075, .06, .68, 1, .1, .9); poly(g, [[-.044, .04], [-.05, -.016], [-.07, -.02], [-.092, -.062], [-.112, -.014], [-.135, -.006], [-.15, -.018], [-.21, .02], [-.12, .08]], ht(.76)); T([[-.02, .115], [.07, .12], [.105, .058]], .034, .027, .78, { n: 14 }); poly(g, [[.066, .09], [.13, .066], [.124, .03], [.094, .006], [.07, .02]], ht(.8));
  g.globalCompositeOperation = 'destination-out'; poly(g, [[-.047, -.03], [-.036, .016], [.0, .086], [.055, .05], [.09, .0], [.02, -.08]], '#000'); g.globalCompositeOperation = 'source-over';
  // 벗겨진 두건은 어깨에 주름져 얹힌다
  T([[-.2, .22], [-.12, .33], [.03, .29]], .036, .03, .78, { belly: .3 }); T([[-.24, .2], [-.2, .35], [-.04, .37]], .03, .026, .6, { belly: .4 });
  // 가까운 팔: 사슬에 뒤로 당겨진다
  T([[-.05, .32], [-.17, .42], [-.27, .54]], .07, .045, .84); T([[-.265, .535], [-.37, .6], [-.46, .52]], .043, .022, .9, { belly: .22 }); for (const a of [-1.35, -.9, -.4, .15]) T([[-.465, .515], [-.465 + sin(a) * .075, .515 - cos(a) * .055], [-.465 + sin(a - .5) * .125, .515 - cos(a - .5) * .105]], .0125, .003, .95, { n: 10 }); T([[-.405, .6], [-.42, .575], [-.44, .55]], .036, .034, 1, { n: 6 }); T([[.345, .225], [.36, .2], [.372, .175]], .032, .03, .7, { n: 6 });
  g.restore();
}
function manLight(g) {
  g.save(); g.translate(...M); g.scale(FS, FS); g.lineCap = 'round'; g.lineJoin = 'round';
  // 목을 타고 내려가 가슴에서 갈라지는 불빛
  const L = [[[.012, .075], [.018, .11], [.008, .14], [.03, .18], [.028, .22], [.055, .26], [.075, .31]], [[.075, .31], [.1, .29], [.115, .26], [.15, .245]], [[.075, .31], [.07, .35], [.095, .39], [.08, .43], [.1, .48], [.075, .54]], [[.075, .31], [.03, .315], [.0, .29], [-.04, .3]], [[.075, .31], [.11, .33], [.13, .37], [.165, .385]], [[.095, .39], [.05, .4], [.02, .44]], [[.08, .43], [.12, .45], [.13, .49]]];
  glow(g, .075, .31, .11, '#ff5a22', .7); for (const [w, c] of [[.022, '#ff4a1838'], [.0095, '#ff7a34c0'], [.0038, '#ffe9c4']]) { g.strokeStyle = c; L.forEach((l, i) => { g.lineWidth = w * (i ? .72 : 1); g.beginPath(); l.forEach(p => g.lineTo(...p)); g.stroke(); }); } glow(g, .075, .31, .034, '#fff0d0', .9); g.restore();
}
/** 뒤 배경: 재구름과 불빛, 멀리 무너진 첨탑 */
function paintBack(W, H, P) {
  const k = min(1, 260 / min(W, H * 1.1)), w = round(W * k), h = round(H * k), [s0, sg] = mk(w, h), im = sg.createImageData(w, h), O = im.data, { cx, oy, s } = P;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const u = (x / k - cx) / s, v = (y / k - oy) / s, a = nz(u * 60 + 9, v * 74 + 40), n = nz(u * 92 + a * 58, v * 120 + a * 46), dx = u / .66, dy = (v - .3) / .5, d = dx * dx + dy * dy, G = exp(-d * 1.55), du = u - M[0], dv = v - M[1], r = hypot(du, dv), ray = nz(Math.atan2(du, -dv) * 34 + 80, 3 + r * 6), J = exp(-r * r * 9), lit = G * (.42 + n * 1.15) * (.6 + ray * .7), hi = n * n * exp(-max(0, v - .1) * 1.1) * .5; O[i] = 8 + hi * 74 + lit * 196 + J * 96 * ray; O[i + 1] = 8 + hi * 78 + lit * 80 + J * 34 * ray; O[i + 2] = 10 + hi * 86 + lit * 44 + J * 12 * ray; O[i + 3] = 255; }
  sg.putImageData(im, 0, 0); const [c, g] = mk(W, H); g.imageSmoothingQuality = 'high'; g.drawImage(s0, 0, 0, W, H); g.setTransform(s, 0, 0, s, cx, oy); const gy = M[1] + FS; seed = 5;
  // 무너진 수도원의 그림자
  for (const [col, sc, y0, N] of [['#3a211b', .8, gy - .03, 15], ['#22130f', 1.1, gy, 11]]) { g.globalAlpha = .6; g.fillStyle = col; for (let i = 0; i < N; i++) { const side = i % 2 ? 1 : -1, x = side * rr(.3, 1.9), w1 = rr(.02, .05) * sc, h1 = rr(.05, .2) * sc, t = rnd(); g.beginPath(); g.moveTo(x - w1, y0 + .05); g.lineTo(x - w1, y0 - h1); if (t < .45) { g.lineTo(x, y0 - h1 - w1 * rr(2.6, 4.4)); } else { g.lineTo(x - w1 * .3, y0 - h1 - w1 * .7); g.lineTo(x + w1 * .1, y0 - h1 - w1 * .2); g.lineTo(x + w1 * .5, y0 - h1 - w1 * .9); } g.lineTo(x + w1, y0 - h1 + w1 * .4); g.lineTo(x + w1, y0 + .05); g.fill(); if (t > .3) { g.beginPath(); g.moveTo(x, y0 + .02); g.lineTo(x, y0 - h1 * .55); g.quadraticCurveTo(x + side * w1 * 4, y0 - h1 * .9, x + side * w1 * 6, y0 - h1 * .2); g.lineTo(x + side * w1 * 6, y0 + .03); g.lineTo(x + side * w1 * 5, y0 + .03); g.quadraticCurveTo(x + side * w1 * 4, y0 - h1 * .55, x + side * w1, y0 - h1 * .2); g.fill(); } } }
  g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); return c;
}
/** 늘어진 사슬 */
function chain(g, a, m, b, r) { const n = 40; let last = null, k = 0; for (let i = 0; i <= n * 4; i++) { const p = bez([a, m, b], i / n / 4); if (last && hypot(p[0] - last[0], p[1] - last[1]) < r * 1.55) continue; if (last) { g.save(); g.translate((p[0] + last[0]) / 2, (p[1] + last[1]) / 2); g.rotate(Math.atan2(p[1] - last[1], p[0] - last[0])); const f = k++ % 2 ? .32 : .62; g.lineWidth = r * .5; g.strokeStyle = '#060404'; g.beginPath(); g.ellipse(0, 0, r, r * f, 0, 0, TAU); g.stroke(); g.lineWidth = r * .26; g.strokeStyle = k % 2 ? '#7a4630' : '#a86a48'; g.stroke(); g.restore(); } last = p; } }
/** 앞: 재로 덮인 땅, 사슬, 가장자리 어둠 */
function paintGround(W, H, P) {
  const [c, g] = mk(W, H), { cx, oy, s, wide } = P, gy = M[1] + FS; seed = 9; g.save(); g.setTransform(s, 0, 0, s, cx, oy);
  const X = 2.4; g.beginPath(); g.moveTo(-X, gy + 1); for (let i = 0; i <= 60; i++) { const x = -X + X * 2 * i / 60; g.lineTo(x, gy - .012 - abs(x) * .02 + (nz(x * 60 + 200, 8) - .5) * .05); } g.lineTo(X, gy + 1); g.closePath(); let q = g.createRadialGradient(M[0], gy - .1, .02, M[0], gy + .02, .75); q.addColorStop(0, '#8a3a1c'); q.addColorStop(.3, '#43201540'.slice(0, 7)); q.addColorStop(.7, '#1a100e'); q.addColorStop(1, '#0b0808'); g.fillStyle = q; g.fill();
  for (let i = 0; i < 90; i++) { const x = rr(-1, 1) * 1.1, y = gy + rnd() ** 1.6 * .2, r = rr(.004, .02) * (1 + (y - gy) * 6), near = max(0, 1 - abs(x) * 1.7); g.fillStyle = '#0b0807'; g.globalAlpha = .75; g.beginPath(); g.ellipse(x, y, r, r * .5, 0, 0, TAU); g.fill(); g.globalAlpha = near * .8; g.strokeStyle = '#e07a40'; g.lineWidth = .0016; g.beginPath(); g.ellipse(x, y, r, r * .5, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } g.globalAlpha = 1; g.restore(); return c;
}
function paintFront(W, H, P) {
  const [c, g] = mk(W, H), { cx, oy, s, wide } = P, gy = M[1] + FS, at = (x, y) => [cx + (M[0] + x * FS) * s, oy + (M[1] + y * FS) * s], r = s * .0085;
  chain(g, at(-.435, .56), at(-.62, .98), at(-1.5, .92), r); chain(g, at(.36, .2), at(.62, 1.02), at(1.55, .84), r);
  for (const [x, y] of [[-1.5, .92], [1.55, .84]]) { const [a, b] = at(x, y); g.fillStyle = '#0a0707'; g.beginPath(); g.moveTo(a - s * .03, b + s * .06); g.lineTo(a - s * .016, b - s * .035); g.lineTo(a + s * .018, b - s * .028); g.lineTo(a + s * .034, b + s * .06); g.fill(); g.strokeStyle = '#9a5a3c'; g.lineWidth = s * .003; g.beginPath(); g.moveTo(a - s * .016, b - s * .035); g.lineTo(a + s * .018, b - s * .028); g.stroke(); }
  let q = g.createRadialGradient(cx, oy + s * .5, s * .45, cx, oy + s * .52, s * (wide ? 1.35 : 1.08)); q.addColorStop(0, '#06050500'); q.addColorStop(1, '#060505e6'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  if (wide) { q = g.createLinearGradient(W * .4, 0, W * .72, 0); q.addColorStop(0, '#07060600'); q.addColorStop(1, '#070606d0'); g.fillStyle = q; g.fillRect(0, 0, W, H); } else { const a = oy + (gy - .16) * s; q = g.createLinearGradient(0, a, 0, a + s * .36); q.addColorStop(0, '#07050500'); q.addColorStop(.55, '#070505c0'); q.addColorStop(1, '#070505f8'); g.fillStyle = q; g.fillRect(0, a, W, H - a); } return c;
}

// ── 제목 글자: 칼로 깎은 획. 한 글자가 1000칸 네모 ──
const ST = 148, BR = 84;
/** 세로획: 위는 도끼로 찍은 듯, 아래는 송곳니처럼 */
const stem = (g, x, y0, y1, w = ST) => { g.beginPath(); g.moveTo(x + w * .52, y0 - w * .12); g.lineTo(x - w * .4, y0 + w * .3); g.lineTo(x - w * 1.02, y0 + w * .56); g.quadraticCurveTo(x - w * .5, y0 + w * .74, x - w * .42, y0 + w * 1.25); g.quadraticCurveTo(x - w * .3, (y0 + y1) / 2, x - w * .46, y1 - w * 1.1); g.lineTo(x - w * .3, y1 + w * .1); g.quadraticCurveTo(x + w * .34, y1 - w * .5, x + w * .5, y1 - w * 1.5); g.quadraticCurveTo(x + w * .36, (y0 + y1) / 2, x + w * .52, y0 - w * .12); g.fill(); };
/** 가로획: 왼쪽은 뾰족하게 들어가 오른쪽 끝에서 삼각으로 솟는다 */
const bar = (g, x0, x1, y, w = BR, up = .035) => { const z = y - (x1 - x0) * up; g.beginPath(); g.moveTo(x0, y + w * .42); g.quadraticCurveTo(x0 + w * .9, y - w * .5, x0 + w * 1.7, y - w * .42); g.lineTo(x1 - w * 1.5, z - w * .42); g.lineTo(x1 - w * .4, z - w * 1.2); g.quadraticCurveTo(x1 - w * .05, z - w * .3, x1 + w * .42, z + w * .12); g.lineTo(x1 - w * .5, z + w * .56); g.lineTo(x0 + w * 1.3, y + w * .56); g.closePath(); g.fill(); };
/** 휘두른 획. ws: 처음·가운데·끝 굵기 */
const slash = (g, p, ws) => { const A = [], B = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = bez(p, max(0, t - .02)), b = bez(p, min(1, t + .02)), c = bez(p, t), d = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = ((1 - t) * (1 - t) * ws[0] + 2 * t * (1 - t) * ws[1] * 1.3 + t * t * ws[2]) / 2, nx = -(b[1] - a[1]) / d * w, ny = (b[0] - a[0]) / d * w; A.push([c[0] + nx, c[1] + ny]); B.unshift([c[0] - nx, c[1] - ny]); } g.beginPath(); [...A, ...B].forEach(q => g.lineTo(...q)); g.closePath(); g.fill(); };
const LINE = 1160;
function letters(g) {
  const at = (x, y, f) => { g.save(); g.translate(x, y); f(); g.restore(); }, cut = f => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; };
  // 악: 동그라미에 뿔이 났다
  at(150, 130, () => { g.beginPath(); g.ellipse(292, 330, 236, 212, -.12, 0, TAU); g.fill(); cut(() => { g.beginPath(); g.ellipse(292, 334, 96, 140, .2, 0, TAU); g.fill(); }); slash(g, [[150, 210], [70, 120], [100, -90]], [130, 80, 0]); slash(g, [[420, 190], [540, 110], [500, -110]], [130, 80, 0]); stem(g, 745, -20, 640); bar(g, 780, 1010, 330, 78); bar(g, 130, 810, 740); stem(g, 742, 660, 1070, 132); });
  // 마
  at(1200, 130, () => { stem(g, 170, 120, 860, 132); stem(g, 500, 110, 850, 132); bar(g, 130, 540, 215, 78); bar(g, 160, 520, 745, 78); stem(g, 790, -20, 1050); bar(g, 830, 1050, 470, 80); });
  // 를
  at(2270, 130, () => { const L = y => { bar(g, 130, 800, y, 72); slash(g, [[770, y - 40], [775, y + 60], [745, y + 165]], [104, 92, 70]); bar(g, 170, 790, y + 160, 68); slash(g, [[232, y + 130], [214, y + 240], [235, y + 330]], [96, 92, 80]); bar(g, 170, 880, y + 325, 74); }; L(40); bar(g, -20, 1010, 540, 80); L(690); });
  // 삼: 받침이 송곳니 난 입이다
  at(0, 130 + LINE, () => { slash(g, [[360, -30], [350, 330], [30, 560]], [150, 118, 0]); slash(g, [[330, 220], [420, 440], [640, 545]], [40, 128, 60]); stem(g, 770, -20, 610); bar(g, 805, 1030, 310, 78); stem(g, 190, 640, 1060, 120); stem(g, 792, 625, 1060, 128); bar(g, 150, 830, 725, 84); bar(g, 170, 830, 1010, 88); });
  // 킨
  at(1080, 130 + LINE, () => { bar(g, 90, 600, 130, 82); slash(g, [[560, 70], [560, 400], [180, 660]], [128, 118, 0]); bar(g, 80, 560, 370, 74); stem(g, 800, -20, 720); stem(g, 250, 650, 1010, 128); bar(g, 200, 900, 985, 92); });
  // 자
  at(2290, 130 + LINE, () => { bar(g, 70, 650, 170, 84); slash(g, [[400, 130], [390, 560], [20, 880]], [122, 122, 0]); slash(g, [[350, 420], [440, 690], [690, 850]], [50, 140, 66]); stem(g, 820, -20, 1050); bar(g, 860, 1080, 480, 80); });
}
/** 입 속 이빨은 글자와 따로 두어 획을 흐리지 않는다 */
function mawTeeth(g) { g.save(); g.translate(0, 130 + LINE); for (const [x, l, w] of [[300, 118, 40], [392, 74, 34], [490, 66, 32], [588, 74, 34], [676, 118, 40]]) { g.beginPath(); g.moveTo(x - w, 735); g.quadraticCurveTo(x - w * .3, 735 + l * .5, x + 4, 735 + l); g.quadraticCurveTo(x + w * .5, 735 + l * .5, x + w, 735); g.fill(); } for (const [x, l, w] of [[345, 74, 34], [440, 58, 30], [540, 58, 30], [636, 74, 34]]) { g.beginPath(); g.moveTo(x - w, 990); g.lineTo(x, 990 - l); g.lineTo(x + w, 990); g.fill(); } g.restore(); }
// 영어 제목 Devour the Devil: Almendra Bold(OFL)의 윤곽선을 그대로 쓰고, 첫 D에 뿔을, D와 o의 뱃속에 송곳니를 넣는다. 1000칸 = 글자 크기 하나
const EN = { devour: 'M21 -649 341 -658Q486 -658 558 -592Q631 -526 631 -382Q631 -237 541 -124Q451 -12 307 15Q228 15 114 -25Q100 -8 89 23L64 17Q92 -116 92 -317Q92 -518 79 -606Q53 -619 21 -622ZM302 -609Q281 -609 266 -604Q257 -503 257 -358Q257 -213 264 -96Q302 -69 345 -69Q388 -69 415 -86Q452 -176 452 -320Q452 -609 302 -609Z M955 -92Q993 -92 1030 -112Q1067 -133 1094 -166L1107 -155Q1045 -44 916 15Q810 15 748 -43Q685 -101 685 -198Q685 -296 756 -381Q827 -466 921 -505Q1103 -505 1103 -379Q1103 -347 1094 -311Q1121 -298 1144 -297L1143 -275Q1136 -275 1129 -275Q1001 -275 845 -241Q845 -167 868 -130Q892 -92 955 -92ZM897 -432Q878 -432 862 -424Q847 -349 845 -268Q895 -289 945 -300Q945 -378 936 -405Q927 -432 897 -432Z M1646 -403Q1646 -311 1584 -200Q1521 -89 1433 -13Q1387 5 1315 15Q1270 -4 1252 -60Q1235 -116 1201 -328Q1197 -350 1178 -450Q1154 -461 1122 -463V-485Q1248 -485 1360 -505L1364 -498Q1349 -474 1349 -438Q1349 -401 1358 -316Q1368 -231 1380 -166Q1393 -102 1402 -82Q1412 -63 1425 -63Q1454 -116 1470 -196Q1485 -277 1485 -346Q1485 -416 1464 -449Q1446 -457 1400 -459L1401 -482Q1563 -484 1674 -515L1678 -497Q1662 -485 1627 -469Q1646 -442 1646 -403Z M1930 -505Q2040 -505 2096 -450Q2151 -396 2151 -295Q2151 -194 2084 -110Q2018 -26 1919 15Q1813 15 1750 -42Q1687 -100 1687 -198Q1687 -295 1758 -379Q1829 -463 1930 -505ZM1909 -432Q1886 -432 1869 -424Q1851 -348 1851 -254Q1851 -159 1867 -108Q1883 -58 1929 -58Q1956 -58 1969 -66Q1987 -142 1987 -236Q1987 -331 1971 -382Q1955 -432 1909 -432Z M2404 -231Q2404 -161 2410 -131Q2416 -101 2433 -101Q2457 -101 2484 -136Q2512 -171 2531 -227Q2531 -412 2522 -455Q2487 -465 2456 -479L2459 -499Q2527 -490 2616 -490Q2706 -490 2757 -497L2760 -477Q2744 -468 2698 -452Q2684 -382 2684 -168Q2686 -90 2692 -40Q2716 -29 2748 -27V-5Q2639 -5 2527 15L2520 8Q2539 -74 2539 -159L2529 -160Q2509 -109 2474 -60Q2439 -11 2399 15Q2308 15 2277 -36Q2246 -86 2246 -183Q2246 -189 2246 -195L2249 -322Q2249 -335 2249 -368Q2249 -400 2243 -450Q2219 -461 2187 -463V-485Q2305 -485 2418 -505L2425 -498Q2404 -408 2404 -231Z M2799 -485Q2907 -485 3020 -505L3027 -498Q3008 -416 3008 -331L3018 -330Q3071 -463 3134 -505Q3179 -505 3220 -487V-471Q3160 -389 3154 -268H3130Q3127 -308 3120 -333Q3102 -342 3083 -342Q3035 -342 3016 -263Q3016 -78 3025 -35Q3071 -27 3111 -11L3108 10Q3040 0 2940 0Q2841 0 2790 7L2787 -13Q2803 -22 2849 -38Q2863 -108 2863 -322Q2861 -400 2855 -450Q2831 -461 2799 -463Z',
  the: 'M72 -173Q72 -184 72 -195L77 -322Q80 -382 80 -439H16L14 -441Q14 -462 17 -468Q85 -501 128 -535Q170 -569 213 -626Q230 -632 258 -632L262 -629Q242 -533 241 -492L367 -497L372 -492Q361 -457 358 -429Q293 -436 237 -437L230 -228Q230 -214 230 -201Q230 -98 259 -98Q307 -98 350 -165L366 -156Q334 -90 304 -49Q273 -8 225 15Q134 15 103 -34Q72 -84 72 -173Z M436 -38Q451 -113 451 -316Q451 -520 448 -593Q444 -666 426 -733L450 -740Q460 -703 481 -678Q565 -684 660 -711L665 -692Q653 -682 616 -659Q607 -622 601 -506Q595 -389 595 -331L605 -330Q625 -381 660 -430Q695 -479 735 -505Q824 -505 857 -453Q890 -401 890 -311Q890 -303 890 -295L882 -38Q916 -26 941 -12L938 7Q882 0 814 0Q747 0 710 3V-18Q730 -110 730 -220Q730 -329 724 -359Q718 -389 701 -389Q677 -389 650 -354Q622 -319 603 -263Q603 -78 612 -35Q647 -25 678 -11L675 9Q607 0 518 0Q428 0 377 7L374 -13Q390 -22 436 -38Z M1250 -92Q1288 -92 1325 -112Q1362 -133 1389 -166L1402 -155Q1340 -44 1211 15Q1105 15 1042 -43Q980 -101 980 -198Q980 -296 1051 -381Q1122 -466 1216 -505Q1398 -505 1398 -379Q1398 -347 1389 -311Q1416 -298 1439 -297L1438 -275Q1431 -275 1424 -275Q1296 -275 1140 -241Q1140 -167 1164 -130Q1187 -92 1250 -92ZM1192 -432Q1173 -432 1157 -424Q1142 -349 1140 -268Q1190 -289 1240 -300Q1240 -378 1231 -405Q1222 -432 1192 -432Z',
  devil: 'M21 -649 341 -658Q486 -658 558 -592Q631 -526 631 -382Q631 -237 541 -124Q451 -12 307 15Q228 15 114 -25Q100 -8 89 23L64 17Q92 -116 92 -317Q92 -518 79 -606Q53 -619 21 -622ZM302 -609Q281 -609 266 -604Q257 -503 257 -358Q257 -213 264 -96Q302 -69 345 -69Q388 -69 415 -86Q452 -176 452 -320Q452 -609 302 -609Z M955 -92Q993 -92 1030 -112Q1067 -133 1094 -166L1107 -155Q1045 -44 916 15Q810 15 748 -43Q685 -101 685 -198Q685 -296 756 -381Q827 -466 921 -505Q1103 -505 1103 -379Q1103 -347 1094 -311Q1121 -298 1144 -297L1143 -275Q1136 -275 1129 -275Q1001 -275 845 -241Q845 -167 868 -130Q892 -92 955 -92ZM897 -432Q878 -432 862 -424Q847 -349 845 -268Q895 -289 945 -300Q945 -378 936 -405Q927 -432 897 -432Z M1646 -403Q1646 -311 1584 -200Q1521 -89 1433 -13Q1387 5 1315 15Q1270 -4 1252 -60Q1235 -116 1201 -328Q1197 -350 1178 -450Q1154 -461 1122 -463V-485Q1248 -485 1360 -505L1364 -498Q1349 -474 1349 -438Q1349 -401 1358 -316Q1368 -231 1380 -166Q1393 -102 1402 -82Q1412 -63 1425 -63Q1454 -116 1470 -196Q1485 -277 1485 -346Q1485 -416 1464 -449Q1446 -457 1400 -459L1401 -482Q1563 -484 1674 -515L1678 -497Q1662 -485 1627 -469Q1646 -442 1646 -403Z M1927 -641Q1916 -619 1886 -588Q1856 -557 1833 -541Q1810 -556 1780 -588Q1750 -619 1738 -641Q1751 -662 1778 -686Q1806 -710 1833 -722Q1857 -709 1885 -686Q1913 -662 1927 -641ZM1756 -322Q1756 -384 1748 -450Q1724 -461 1692 -463V-485Q1811 -485 1923 -505L1930 -498Q1909 -408 1909 -243Q1909 -78 1918 -35Q1953 -25 1984 -11L1981 9Q1913 0 1824 0Q1734 0 1683 7L1680 -13Q1696 -22 1742 -38Q1756 -108 1756 -322Z M2247 -659Q2229 -576 2229 -328Q2229 -79 2238 -35Q2273 -25 2304 -11L2301 9Q2234 0 2144 0Q2054 0 2003 7L2000 -13Q2016 -22 2062 -38Q2078 -118 2078 -343Q2078 -568 2066 -641Q2039 -656 2009 -656V-678Q2194 -678 2291 -712L2297 -693Q2277 -676 2247 -659Z' };
const E1 = 1120, E2 = 2110, ES = 1.06;
function lettersEn(g) {
  const put = (p, x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); g.fill(new Path2D(p)); g.restore(); };
  put(EN.devour, 0, E1, ES); put(EN.the, 20, E2 - 210, .5); put(EN.devil, 735, E2, 1.16);
  slash(g, [[190, E1 - 600], [-10, E1 - 760], [90, E1 - 1080]], [150, 86, 0]); slash(g, [[500, E1 - 615], [715, E1 - 760], [625, E1 - 1090]], [150, 86, 0]);
}
/** D와 o의 뱃속이 입이다. [가운데, 뿌리 높이, 길이(위로 나면 음수), 반폭] */
function teethEn(g) { g.save(); g.translate(0, E1); g.scale(ES, ES); for (const [x, y, l, w] of [[299, -612, 156, 35], [371, -616, 90, 27], [435, -609, 146, 34], [320, -48, -119, 30], [401, -54, -102, 29], [1868, -468, 104, 27], [1948, -470, 118, 28], [1905, -14, -92, 25]]) { g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * .3, y + l * .5, x + 3, y + l); g.quadraticCurveTo(x + w * .5, y + l * .5, x + w, y); g.fill(); } g.restore(); }
/** 언어마다 다른 제목. line: 둘째 줄이 시작하는 높이(색이 줄마다 위에서 아래로 뜨거워진다) */
const LOGO = KO ? { w: 3420, h: 2370, line: LINE, ink: letters, teeth: mawTeeth } : { w: 3420, h: 2160, line: 1140, ink: lettersEn, teeth: teethEn };
function paintLogo(cv, cssW) {
  const W = round(cssW), k = W / LOGO.w, H = round(LOGO.h * k), pad = round(W * .035), w = W + pad * 2, h = H + pad * 2, [, m] = mk(w, h), n = w * h, DI = new Float32Array(n), DO = new Float32Array(n); m.setTransform(k, 0, 0, k, pad, pad); m.fillStyle = '#fff'; LOGO.ink(m); LOGO.teeth(m); const D = m.getImageData(0, 0, w, h).data, big = 1e4;
  for (let i = 0; i < n; i++) { const a = D[i * 4 + 3] / 255; DI[i] = a > .5 ? big : 0; DO[i] = a > .5 ? 0 : big; }
  for (const F of [DI, DO]) { for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; F[i] = min(F[i], F[i - 1] + 1, F[i - w] + 1, F[i - w - 1] + 1.41, F[i - w + 1] + 1.41); } for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; F[i] = min(F[i], F[i + 1] + 1, F[i + w] + 1, F[i + w + 1] + 1.41, F[i + w - 1] + 1.41); } }
  const bv = max(3, 62 * k), Z = new Float32Array(n); for (let i = 0; i < n; i++) { const t = min(1, DI[i] / bv); Z[i] = Math.sqrt(t * (2 - t)); } const S = blur(Z, w, h, max(1, 5 * k)), c = cv, g = (c.width = w, c.height = h, c.getContext('2d')), im = g.createImageData(w, h), O = im.data, sh = 95 * k, line = LOGO.line * k;
  for (let y = 1, i = w + 1; y < h - 1; y++, i += 2) for (let x = 1; x < w - 1; x++, i++) {
    const a = D[i * 4 + 3] / 255, p = i * 4, so = max(0, 1 - DO[i] / sh); if (!a && !so) continue; const ux = x / k, uy = y / k, gx = (S[i + 1] - S[i - 1]) * bv * .62, gy = (S[i + w] - S[i - w]) * bv * .62, q = 1 / Math.sqrt(gx * gx + gy * gy + 1), t = nz(ux * .16, uy * .16 + 60), fl = nz(ux * .034 + 9, uy * .11), sc = max(0, 1 - abs(nz(ux * .05 + 33, uy * .012 + ux * .02) - .5) * 26), v = min(1, max(0, (y - pad - (y - pad > line ? line : 0)) / (H - line)));
    const key = max(0, (gx * .5 + gy * .78 + .5) * q), low = max(0, (-gy * .95 - gx * .15 + .05) * q), dirt = (.72 + t * .5) * (1 - sc * .34) * (.86 + fl * .28), hot = low * (.5 + v * 1.1) + max(0, v - .55) * .34; let r = (40 + key * 226) * dirt, gg = (36 + key * 208) * dirt, b = (34 + key * 178) * dirt; r = r * (1 - v * .18) + hot * 235; gg = gg * (1 - v * .3) + hot * 82; b = b * (1 - v * .4) + hot * 26; const o = so * so * .92; const al = a + o * (1 - a); O[p] = (r * a + 5 * o * (1 - a)) / al; O[p + 1] = (gg * a + 4 * o * (1 - a)) / al; O[p + 2] = (b * a + 4 * o * (1 - a)) / al; O[p + 3] = al * 255;
  }
  g.putImageData(im, 0, 0); return { k, pad, w, h };
}
let art = null;
function startArt(cv, lg) {
  const g = cv.getContext('2d'); let L = null, W = 0, H = 0, raf = 0, last = 0, t = 0, stop = false, lw = 0; const E = Array.from({ length: 40 }, () => ({ k: 1e9 })), F = Array.from({ length: 26 }, (_, i) => ({ k: i / 26, a: i * 2.4 })); const [spark, sg] = mk(32, 32); glow(sg, 16, 16, 16, '#ff7a35'); glow(sg, 16, 16, 7, '#fff0d0'); const [heat, hg] = mk(64, 64); glow(hg, 32, 32, 32, '#ff5a2a');
  const drawLogo = d => { const w = lg.clientWidth; if (!w || round(w * d) === lw) return; lw = round(w * d); paintLogo(lg, lw / 1.07); };
  /** 한 장씩 나눠 그려 게임 준비를 오래 막지 않는다 */
  let turn = 0; const nap = () => new Promise(ok => setTimeout(ok, 0)), layout = async () => {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight; if (!w || !h || stop) return; const d = min(1.75, devicePixelRatio || 1), my = ++turn; noise(); drawLogo(min(2, devicePixelRatio || 1)); const nw = round(w * d), nh = round(h * d); if (nw === W && nh === H && L) return;
    const wide = w > h * 1.05, s = wide ? min(nw * .46, nh / 1.255) : min(nw * .97, nh * .455), P = { wide, s, cx: wide ? nw * .27 : nw * .5, oy: wide ? (nh - s * 1.24) / 2 + s * .082 : nh * .03 + s * .045 }, N = { P }, step = [() => { N.back = paintBack(nw, nh, P); }, () => { N.demon = relief(-.64, -.075, 1.28, .96, min(430, s * .66), demonHeight, demonLight, { at: M, warp: .085, vein: .85, reach: .3, fire: 2.7, cold: .62, deep: .24 }); }, () => { N.man = relief(M[0] - .36, M[1] - .06, .72, .54, min(640, s * .95), manHeight, manLight, { at: [M[0] + .01, M[1] - .1], reach: .34, fire: 3, cold: .16, deep: .1, soft: .008, base: .8 }); }, () => { N.ground = paintGround(nw, nh, P); N.front = paintFront(nw, nh, P); }];
    for (const f of step) { f(); await nap(); if (stop || my !== turn) return; }
    L = N; W = nw; H = nh; cv.width = W; cv.height = H; draw(0); cv.classList.add('on');
  };
  /** 심장 박동: 두근, 쉼 */
  const beat = t => { const p = t / 1.7 % 1; return exp(-((p - .08) ** 2) / .0016) + .62 * exp(-((p - .27) ** 2) / .0026); };
  const draw = dt => {
    if (!L) return; t += dt; const { P } = L, { s, cx, oy } = P, X = x => cx + x * s, Y = y => oy + y * s, b = beat(t), spr = (i, x, y, r, a) => { g.globalAlpha = a; g.drawImage(i, x - r, y - r, r * 2, r * 2); }; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(L.back, 0, 0);
    g.globalCompositeOperation = 'lighter'; spr(heat, X(0), Y(.34), s * .62, .1 + b * .1); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // 악마: 가로로 잘게 썰어 조금씩 밀면 연기가 일렁인다. 얼굴은 덜 흔들린다
    const D = L.demon, ch = D.c.height, br = 1 + sin(t * .9) * .012 + b * .008, yT = Y(M[1] + (D.y - M[1]) * br), hh = D.h * br * s, n = 90; let y1 = round(yT); for (let i = 0; i < n; i++) { const y0 = y1, y = D.y + D.h * i / n, off = max(0, hypot(0, y - .28) - .14), am = REDUCED ? 0 : min(.008, off * off * .1), dx = sin(y * 17 - t * 1.6) * am + sin(y * 31 + t * 2.3) * am * .4; y1 = round(yT + hh * (i + 1) / n); g.drawImage(D.c, 0, (y0 - yT) / hh * ch, D.c.width, (y1 - y0) / hh * ch, X(D.x * br + dx), y0, D.w * br * s, y1 - y0); }
    g.globalCompositeOperation = 'lighter'; const ey = M[1] + (.25 - M[1]) * br; for (const q of [-1, 1]) spr(heat, X(q * .064 * br), Y(ey), s * (.085 + b * .02), .5 + b * .4); spr(heat, X(0), Y(M[1] + (.47 - M[1]) * br), s * .13, .3 + b * .25);
    for (const f of F) { f.k += dt * .42; if (f.k > 1) f.k -= 1; const k = f.k, z = (1 - k) ** 1.4, x = M[0] + sin(k * 8 + f.a + t * .6) * .15 * z, y = .43 + (M[1] - .43) * k ** 1.25; spr(spark, X(x), Y(y), s * (.006 + .012 * z), min(1, k * 5) * .85); }
    spr(heat, X(M[0]), Y(M[1]), s * (.15 + b * .05), .75 + b * .25); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(L.ground, 0, 0); const V = L.man; g.drawImage(V.c, X(V.x), Y(V.y), V.w * s, V.h * s);
    g.globalCompositeOperation = 'lighter'; spr(heat, X(M[0] + .032), Y(M[1] + .13), s * (.1 + b * .04), .3 + b * .55); spr(spark, X(M[0] + .002), Y(M[1] - .004), s * .03, .7 + b * .3); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(L.front, 0, 0);
    g.globalCompositeOperation = 'lighter'; for (const e of E) { e.k += dt / (e.life || 1); if (e.k >= 1) Object.assign(e, { k: e.life ? 0 : Math.random(), life: 4 + Math.random() * 6, x: cx + (Math.random() - .5) * s * (P.wide ? 2.2 : 1.25), w: Math.random() * 6, s: (.5 + Math.random() * 1.3) * s / 390, v: .5 + Math.random() * .6 }); const y = H * (1 - e.k * e.v), x = e.x + sin(e.k * 7 + e.w) * s * .05, z = e.s * (1 - e.k * .5) * 4; spr(spark, x, y, z, min(1, e.k * 6) * (1 - e.k) * (.5 + .5 * sin(t * 8 + e.w * 9))); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  };
  const loop = n => { if (stop) return; raf = requestAnimationFrame(loop); if (idle || n - last < 30) return; const dt = min(.1, (n - last) / 1000 || 0); last = n; draw(dt); };
  let rt = 0, idle = false; const rs = () => { clearTimeout(rt); if (!idle) rt = setTimeout(layout, 120); }; addEventListener('resize', rs);
  // 글자와 로딩 줄이 먼저 보이고 그림은 바로 다음 장면에 밝아진다
  raf = requestAnimationFrame(() => { if (stop) return; noise(); drawLogo(min(2, devicePixelRatio || 1)); lg.classList.add('on'); setTimeout(async () => { await layout(); if (!REDUCED && !stop) raf = requestAnimationFrame(loop); }, 0); });
  return { stop() { stop = true; cancelAnimationFrame(raf); removeEventListener('resize', rs); L = null; cv.width = cv.height = 1; }, /** 다른 화면이 덮은 동안 그림을 쉬게 한다 */ rest(on) { if (idle === on) return; idle = on; if (!on) layout(); }, draw, layout };
}

// ── 첫 화면 DOM ──
let box = null, parts = null;
/** 첫 화면을 만든다(이미 있으면 그대로). index.html이 three.js보다 먼저 부른다 */
export function mountTitle(root = document.getElementById('ui')) {
  if (box) { if (root && box.parentNode !== root) root.append(box); return parts; }
  const other = Object.keys(LANGS).find(l => l !== lang); skin(); fonts(); root.querySelector('.boot')?.remove(); const cv = el('canvas.t-art'), lg = el('canvas.logo', { 'aria-hidden': 'true' }), menu = el('div.t-menu'), bar = el('i'), text = el('p.t-text', { text: tr('불러오는 중') }), load = el('div.t-load', { role: 'progressbar', 'aria-label': tr('불러오는 중') }, el('div.t-bar', null, bar), text);
  box = el('div.title', null, cv, el('div.t-stack', null, el('h1.t-logo', { 'aria-label': tr('악마를 삼킨 자') }, lg), el('p.t-sub', { text: tr('베어도 죽지 않는다. 흡수해야 끝난다.') }), load, menu), el('nav.t-links', { 'aria-label': tr('안내') }, el('button', { lang: other, tap: () => setLang(other) }, LANGS[other]), globalThis.ABYSS_PORTAL ? null : el('a', { href: KO ? 'about.html' : 'about-en.html' }, tr('게임 소개')), globalThis.ABYSS_PORTAL ? null : el('a', { href: KO ? 'privacy.html' : 'privacy-en.html' }, tr('개인정보처리방침')))); try { if (Object.keys(localStorage).some(k => /^abyss-bell/.test(k) && !/setting/.test(k))) box.classList.add('has-save'); } catch { /* 저장소 없음 */ } root.append(box);
  parts = { box, menu, load, bar, text, k: 0 }; art = startArt(cv, lg);
  // 본 게임 파일을 못 받으면 멈춘 화면 대신 이유와 할 일을 보여 준다
  const main = document.querySelector('script[data-main]'); main?.addEventListener('error', () => fail()); return parts;
}
export function fail(msg = tr('게임 파일을 받지 못했어요. 연결을 확인하고 다시 불러오세요')) { if (!parts) return; parts.load.classList.add('bad'); parts.text.textContent = msg; if (!parts.load.querySelector('button')) parts.load.append(el('button.plaque', { tap: () => location.reload() }, tr('다시 불러오기'))); }
export function setLoading(k, text) { const p = mountTitle(); if (p.load.classList.contains('bad')) return; p.k = Math.max(p.k, k || 0); p.bar.style.transform = `scaleX(${p.k})`; if (text) p.text.textContent = text; p.load.setAttribute('aria-valuenow', Math.round(p.k * 100)); }
/** 캐릭터 화면이 덮은 동안: 그림을 버리지 않고 쉬게 했다가 뒤로 오면 바로 다시 보인다 */
export function restTitle(on) { if (!box) return; box.classList.toggle('rest', on); art?.rest(on); }
export function dropTitle() { if (!box) return; art?.stop(); art = null; box.remove(); box = null; parts = null; }
/** 글꼴은 그림을 막지 않게 뒤에서 받는다 */
function fonts() { if (document.querySelector('link[data-font]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.font = '1'; l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700' + (KO ? '&family=Song+Myung' : '&family=Grenze:wght@400;500') + '&display=swap'; document.head.append(l); }
if (document.getElementById('ui')?.querySelector('.boot')) mountTitle();
