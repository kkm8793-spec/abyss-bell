"""심연의 종 타일 텍스처 생성기 (담당 7). 외부 자료 없음, 전부 수식으로 만든다.
  python3 tools/make_tex.py                  전부 다시 만들기 (약 3~5분)
  python3 tools/make_tex.py grave_floor noise   일부만
  python3 tools/make_tex.py --preview abbey_floor  /tmp/audio/pv_<이름>.png 에 2x2 조명 미리보기도 저장
작업 해상도 2048², 결과 1024² (8 m x 8 m). 높이장 H(미터) 하나에서 노멀·틈새 어둠·모서리 닳음을 모두 뽑는다."""
import os, sys, time
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np, cv2
from scipy import fft as sf
from scipy.spatial import cKDTree
from scipy.signal import lfilter
cv2.setNumThreads(1)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex')
N, M = 2048, 8.0
PX = N / M                                   # 픽셀/미터
f4 = np.float32
YY, XX = np.mgrid[0:N, 0:N].astype(np.int32)
_kx = (sf.rfftfreq(N) * N).astype(f4)[None, :]; _ky = (sf.fftfreq(N) * N).astype(f4)[:, None]

# ───────── 기본 도구 ─────────
def spec(seed, lo, hi, beta=1.5, ax=1.0, ay=1.0):
    """주기적 가우시안 잡음(평균0 표준편차1). lo,hi: 8 m당 주파수. ax,ay 는 그 방향 주파수 배율(ay 가 작으면 세로로 길쭉)"""
    w = sf.rfft2(np.random.default_rng(seed).standard_normal((N, N), f4))
    k = np.sqrt((_kx / ax) ** 2 + (_ky / ay) ** 2) + 1e-3
    w *= k ** (-beta) * (1 - np.exp(-(k / lo) ** 4)) * np.exp(-(k / hi) ** 4)
    w[0, 0] = 0
    r = sf.irfft2(w, s=(N, N)).astype(f4)
    return r / r.std()
def cdf(n): return 1 / (1 + np.exp(-1.7 * n))
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def blur(a, m):
    """주기 경계 가우시안 흐림, m = 미터"""
    s = m * PX
    if s > 24:
        k = 8; b = cv2.resize(a, (N // k, N // k), interpolation=cv2.INTER_AREA); p = N // k // 2
        b = cv2.copyMakeBorder(b, p, p, p, p, cv2.BORDER_WRAP); b = cv2.GaussianBlur(b, (0, 0), s / k)
        b = cv2.resize(b, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR); q = p * k
        return b[q:q + N, q:q + N]
    p = int(s * 3.2) + 2
    b = cv2.GaussianBlur(cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_WRAP), (0, 0), max(s, .3))
    return b[p:p + N, p:p + N]
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], f4) / 255
def ramp(t, *stops):
    p = [s[0] for s in stops]; c = np.stack([hexc(s[1]) for s in stops]); q = np.linspace(0, 1, 1024)
    lut = np.stack([np.interp(q, p, c[:, i]) for i in range(3)], 1).astype(f4)
    return lut[(np.clip(t, 0, 1) * 1023).astype(np.int32)]
def tint(col, hx, m): m = m[..., None]; col += (hexc(hx) - col) * m; return col
def mul(col, k): col *= k[..., None]; return col
def pick(noise, ids, rng, n):
    """타일마다 잡음을 다른 자리에서 읽어 결이 이어지지 않게"""
    ox = rng.integers(0, N, n)[ids]; oy = rng.integers(0, N, n)[ids]
    return noise[(YY + oy) & (N - 1), (XX + ox) & (N - 1)]
def patch(cx, cy, r):
    """중심(px)·반경의 정사각 조각: 감긴 인덱스와 지역 좌표(px)"""
    x0, y0, k = int(cx - r), int(cy - r), int(2 * r) + 2
    ix, iy = np.arange(x0, x0 + k), np.arange(y0, y0 + k)
    return np.ix_(iy & (N - 1), ix & (N - 1)), (ix - cx).astype(f4)[None, :], (iy - cy).astype(f4)[:, None]
def wrap_draw(fn, x0, y0, x1, y1):
    """경계를 넘는 도형을 감아서 여러 번 그린다. fn(dx,dy)"""
    for dx in (-N, 0, N):
        for dy in (-N, 0, N):
            if x1 + dx >= 0 and x0 + dx < N and y1 + dy >= 0 and y0 + dy < N: fn(dx, dy)

# ───────── 배치 ─────────
def ashlar(n, sizes, weights, rng):
    """토러스 격자에 크기 섞인 직사각형을 빈틈없이 채운다"""
    g = -np.ones((n, n), int); out = []; big = sorted(range(len(sizes)), key=lambda s: -sizes[s][0] * sizes[s][1])[:4]
    for y, x, first in [(*rng.integers(0, n, 2), 1) for _ in range(26)] + [(y, x, 0) for y in range(n) for x in range(n)]:      # 먼저 몇 장을 흩어 놓아 긴 일직선 줄눈을 막는다
            if g[y, x] >= 0: continue
            for s in (rng.permutation(big) if first else rng.choice(len(sizes), len(sizes), replace=False, p=weights)):
                w, h = sizes[s]; yy, xx = np.ix_((np.arange(h) + y) % n, (np.arange(w) + x) % n)
                if (g[yy, xx] < 0).all(): break
            else:
                if first: continue
                w = h = 1; yy, xx = np.ix_([y], [x])
            g[yy, xx] = len(out); out.append((x, y, x + w, y + h))
    u = M / n
    return [(a * u, b * u, c * u, d * u) for a, b, c, d in out]
def courses(heights, wlo, whi, rng, minoff=.18):
    """벽 단쌓기: 단 높이 목록(합 8 m), 폭은 임의. 위아래 줄눈이 겹치지 않게"""
    out = []; y = 0; prev = np.array([])
    for h in heights:
        for _ in range(60):
            k = int(round(M / rng.uniform(wlo, whi))); w = rng.uniform(wlo, whi, k); w *= M / w.sum(); x = np.cumsum(w) + rng.uniform(0, M)
            if not len(prev): break
            d = np.abs((x[:, None] - prev[None] + M / 2) % M - M / 2).min(1)
            if (d > minoff).mean() > .8: break
        prev = x % M
        for i in range(k): out.append((x[i] - w[i], y, x[i], y + h))
        y += h
    return out
def slabs(rects, rng, wob=.007, joint=.022, corner=.03, rot=.006, jit=.006, seed=5, breaks=0.0):
    """직사각형들 → 가장자리까지 거리 D(미터, 음수=줄눈), ID, 지역좌표 U,V"""
    D = np.full((N, N), -1, f4); ID = np.zeros((N, N), np.int32); U = np.zeros((N, N), f4); V = np.zeros((N, N), f4)
    wx = spec(seed, 10, 90, 1.2) * wob; wy = spec(seed + 1, 10, 90, 1.2) * wob
    for i, (x0, y0, x1, y1) in enumerate(rects):
        hw, hh = (x1 - x0) / 2, (y1 - y0) / 2; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ix = np.arange(int((x0 - .05) * PX), int((x1 + .05) * PX) + 1); iy = np.arange(int((y0 - .05) * PX), int((y1 + .05) * PX) + 1)
        I = np.ix_(iy & (N - 1), ix & (N - 1))
        u = (ix / PX - cx).astype(f4)[None, :] + wx[I]; v = (iy / PX - cy).astype(f4)[:, None] + wy[I]
        a = rng.normal(0, rot); u, v = u + a * v, v - a * u
        qx = np.minimum(hw - rng.uniform(0, jit) - u, hw - rng.uniform(0, jit) + u); qy = np.minimum(hh - rng.uniform(0, jit) - v, hh - rng.uniform(0, jit) + v)
        c = corner * rng.uniform(.5, 1.6)
        d = np.where((qx < c) & (qy < c), c - np.hypot(c - qx, c - qy), np.minimum(qx, qy))
        if rng.random() < breaks:                                   # 깨져 나간 모서리
            sx, sy = rng.choice([-1, 1], 2); an = rng.uniform(.5, 1.07); s = rng.uniform(.08, .26)
            d = np.minimum(d, (hw - sx * u) * np.cos(an) + (hh - sy * v) * np.sin(an) - s + wx[I] * 3)
        m = d > D[I]
        for A, B in ((D, d), (U, u), (V, v)): A[I] = np.where(m, B, A[I])
        ID[I] = np.where(m, i, ID[I])
    return D - joint / 2, ID, U, V
def relaxed(n, rng, it=6, ay=1.0):
    """고르게 퍼진 토러스 점 (Lloyd)"""
    p = rng.uniform(0, M, (n, 2)); g = (np.mgrid[0:220, 0:220].reshape(2, -1).T + .5) * M / 220
    for _ in range(it):
        i = cKDTree(p * [1, ay], boxsize=[M, M * ay]).query(g * [1, ay])[1]; d = (g - p[i] + M / 2) % M - M / 2
        c = np.bincount(i, minlength=n)[:, None] + 1e-9; p = (p + np.stack([np.bincount(i, d[:, k], n) for k in (0, 1)], 1) / c) % M
    return p
def voro(p, wob=.02, ay=1.0, seed=9, k=4, wlo=6, whi=60, soft=0):
    """보로노이: 경계까지 거리 D(미터), ID, 지역좌표"""
    n = len(p); q = np.stack([(XX / PX + spec(seed, wlo, whi, 1.3) * wob).ravel(), (YY / PX + spec(seed + 1, wlo, whi, 1.3) * wob).ravel()], 1) % M
    s = np.array([1, ay]); d, i = cKDTree(p * s, boxsize=[M, M * ay]).query((q * s) % [M, M * ay], k=k)
    D = np.full(N * N, 9, f4); acc = 0; a = p[i[:, 0]] * s; box = np.array([M, M * ay])
    for j in range(1, k):
        e = (p[i[:, j]] * s - a + box / 2) % box - box / 2; h = (d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.hypot(e[:, 0], e[:, 1]) + 1e-6); D = np.minimum(D, h); acc = acc + np.exp(-h / soft) if soft else 0
    if soft: D = -np.log(acc) * soft
    l = (q - p[i[:, 0]] + M / 2) % M - M / 2
    return D.reshape(N, N).astype(f4), i[:, 0].reshape(N, N), l[:, 0].reshape(N, N).astype(f4), l[:, 1].reshape(N, N).astype(f4)

# ───────── 덧그리기 ─────────
def walk(x, y, a, L, step, wig, rng, mem=.80):
    n = max(3, int(L / step)); da = lfilter([1], [1, -mem], rng.normal(0, wig, n))
    return np.stack([x + np.cumsum(np.cos(a + da) * step), y + np.cumsum(np.sin(a + da) * step)], 1)
def cracks(D, ID, rects, rng, prob, wig=.35, wide=(2, 5)):
    """타일 안쪽을 가로지르는 금. 반환: 깊이 0..1, 금으로 나뉜 조각의 어긋남(-1..1)"""
    m = np.zeros((N, N), np.uint8); side = np.zeros((N, N), f4)
    for i, (x0, y0, x1, y1) in enumerate(rects):
        if rng.random() > prob: continue
        w, h = (x1 - x0) * PX, (y1 - y0) * PX; r = np.hypot(w, h) / 2 + 6; cx, cy = (x0 + x1) / 2 * PX, (y0 + y1) / 2 * PX
        a = rng.uniform(0, np.pi); L = 2 * r; s0 = [cx - np.cos(a) * r + rng.normal(0, .12) * w, cy - np.sin(a) * r + rng.normal(0, .12) * h]
        p = walk(*s0, a, L, 9, wig, rng); P = [(p, rng.uniform(*wide))]
        for _ in range(rng.integers(0, 3)):
            j = rng.integers(len(p) // 4, 3 * len(p) // 4 + 1); P.append((walk(*p[j], a + rng.choice([-1, 1]) * rng.uniform(.6, 1.3), L * rng.uniform(.2, .5), 8, wig, rng), rng.uniform(1, 3)))
        k = int(r) + 40; loc = np.zeros((2 * k, 2 * k), np.uint8)
        for q, t in P: cv2.polylines(loc, [np.round((q - [cx - k, cy - k]) * 8).astype(np.int32)], False, 255, max(1, int(round(t))), cv2.LINE_AA, 3)
        I, _, _ = patch(cx, cy, k - 1); q = ID[I] == i; m[I] = np.where(q, np.maximum(m[I], loc[:I[0].shape[0], :I[1].shape[1]]), m[I])
        reg = np.zeros((2 * k, 2 * k), np.uint8); e = np.concatenate([p - [cx - k, cy - k], [[k + np.cos(a + 1.57) * 3 * k + np.cos(a) * 3 * k, k + np.sin(a + 1.57) * 3 * k + np.sin(a) * 3 * k], [k + np.cos(a + 1.57) * 3 * k - np.cos(a) * 3 * k, k + np.sin(a + 1.57) * 3 * k - np.sin(a) * 3 * k]]])
        cv2.fillPoly(reg, [np.round(e).astype(np.int32)], 1); side[I] = np.where(q, (reg[:I[0].shape[0], :I[1].shape[1]] * 2. - 1) * rng.uniform(.3, 1) , side[I])
    return blur(m.astype(f4) / 255, .0035), side
class Layer:
    """겹쳐 그리는 물체 층: 높이, 톤, 색종류, 마스크"""
    def __init__(s): s.a = np.zeros((N, N, 4), f4)
    def blade(s, x, y, a, L, w, bend, h, tone, hue):
        n = 7; t = np.linspace(0, 1, n); an = a + bend * t ** 1.3; px = x + np.cumsum(np.cos(an)) * L / n; py = y + np.cumsum(np.sin(an)) * L / n
        k = w * (1 - t ** 1.7) * .5 + .35; nx, ny = -np.sin(an) * k, np.cos(an) * k
        P = np.concatenate([np.stack([px + nx, py + ny], 1), np.stack([px - nx, py - ny], 1)[::-1]])
        lo, hi = P.min(0), P.max(0)
        wrap_draw(lambda dx, dy: cv2.fillPoly(s.a, [np.round((P + [dx, dy]) * 16).astype(np.int32)], (h, tone, hue, 1.), cv2.LINE_8, 4), lo[0], lo[1], hi[0], hi[1])
def tufts(n, rng, field, blades=(14, 34), L=(18, 46), w=(3, 6.5), spread=16, hue=(0, 1)):
    """풀포기: field(0..1)가 높은 곳에 무리 지어 자란다"""
    l = Layer(); done = 0
    while done < n:
        x, y = rng.uniform(0, N, 2)
        if rng.random() > field[int(y), int(x)]: continue
        done += 1; k = rng.uniform(.55, 1.25); lean = rng.uniform(0, 6.28); hu = rng.uniform(*hue)
        for b in range(int(rng.integers(*blades) * k)):
            a = rng.uniform(0, 6.28); d = abs(rng.normal(0, spread * k)); ln = rng.uniform(*L) * k * (1 + .35 * np.cos(a - lean))
            l.blade(x + np.cos(a) * d * .5, y + np.sin(a) * d * .5, a + rng.normal(0, .3), ln, rng.uniform(*w), rng.normal(0, .8), .012 + .03 * k * rng.random(), rng.random(), np.clip(hu + rng.normal(0, .18), 0, 1))
    return l
def leaves(n, rng, l, size=(9, 17)):
    for _ in range(n):
        x, y = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28); s = rng.uniform(*size); w = s * rng.uniform(.38, .6); t = np.linspace(0, 1, 9)
        u = (t * 2 - 1) * s; v = np.sin(t ** .8 * np.pi) * w; c, q = np.cos(a), np.sin(a); bend = rng.normal(0, .25) * s * (t * 2 - 1) ** 2
        P = np.concatenate([np.stack([u, v + bend], 1), np.stack([u, -v + bend], 1)[::-1]]) @ np.array([[c, q], [-q, c]]) + [x, y]; tone, h = rng.random(), rng.uniform(.006, .014); hue = rng.random()
        def f(dx, dy):
            cv2.fillPoly(l.a, [np.round((P + [dx, dy]) * 16).astype(np.int32)], (h, tone, hue, 1.), cv2.LINE_8, 4)
            cv2.line(l.a, tuple(int(k) for k in P[0] + [dx, dy]), tuple(int(k) for k in P[8] + [dx, dy]), (h * .5, tone * .6, hue, 1.), 1)
        wrap_draw(f, x - s, y - s, x + s, y + s)
def stones(n, rng, H, rlo, rhi, flat=.5, seed=77, field=None, power=2.2):
    """흩어진 돌: H에 반쯤 묻힘. 반환 마스크, 톤"""
    m = np.zeros((N, N), f4); tone = np.zeros((N, N), f4); w = spec(seed, 30, 260, 1.4)
    for _ in range(n):
        x, y = rng.uniform(0, N, 2)
        if field is not None and rng.random() > field[int(y), int(x)]: continue
        r = (rlo + (rhi - rlo) * rng.random() ** power) * PX; I, u, v = patch(x, y, r * 1.5); a = rng.uniform(0, 3.14); e = rng.uniform(1, 1.55)
        c, q = np.cos(a), np.sin(a); p = rng.uniform(2, 3.4)
        d = 1 - (np.abs((c * u + q * v) / r) ** p + np.abs((c * v - q * u) * e / r) ** p) ** (1 / p) + w[I] * .09
        g = np.clip(d, 0, 1); h = r / PX * flat * np.sqrt(np.clip(1 - (1 - np.minimum(g * 1.7, 1)) ** 2, 0, 1)); k = ss(0, .1, d)
        base = H[int(y) & (N - 1), int(x) & (N - 1)] - r / PX * flat * .35
        nh = base + h * 1.1 + (np.tan(rng.normal(0, .12)) * u + np.tan(rng.normal(0, .12)) * v) / PX; k = k * (nh > H[I]); H[I] = np.where(k > 0, mix(H[I], nh, k), H[I])
        m[I] = np.maximum(m[I] * (1 - k), k); tone[I] = np.where(k > .3, rng.random(), tone[I])
    return m, tone
def roots(n, rng, H, r=(4, 11), L=(300, 900)):
    m = np.zeros((N, N), f4)
    for _ in range(n):
        x, y = rng.uniform(0, N, 2); P = [(walk(x, y, rng.uniform(0, 6.28), rng.uniform(*L), 3, .07, rng, .985), rng.uniform(*r))]
        for _ in range(3): q, rr = P[0]; j = rng.integers(len(q) // 5, len(q) - 2); P.append((walk(*q[j], np.arctan2(*(q[j + 1] - q[j])[::-1]) + rng.choice([-1, 1]) * rng.uniform(.4, .9), rng.uniform(*L) * .45, 3, .09, rng, .97), rr * .6 * (1 - j / len(q)) + 1.5))
        for q, rr in P:
            for j, (px, py) in enumerate(q):
                t = j / len(q); R = rr * (1 - t) ** .6 + 1; I, u, v = patch(px, py, R + 1); d = 1 - (u * u + v * v) / (R * R); b = H[int(py) & (N - 1), int(px) & (N - 1)] if j % 6 == 0 or j == 0 else b
                h = np.sqrt(np.clip(d, 0, 1)) * R / PX * (.9 + .4 * np.sin(j * .02 + rr)) ; k = d > 0; H[I] = np.where(k, np.maximum(H[I], LOW[I] + h * .9), H[I]); m[I] = np.maximum(m[I], np.clip(d * 2, 0, 1))
    return m
LOW = None

# ───────── 마무리 ─────────
def cavity(H, s=((.012, 1.), (.05, .8), (.2, .5)), k=60):
    c = np.zeros((N, N), f4)
    for m, w in s: c += (blur(H, m) - H) * w * k * (.02 / (m + .008)) ** .5
    return c                                                       # +면 틈, -면 튀어나온 곳
def finish(name, col, H, R, nk=1.0, cav=(.55, .22), q=(80, 84), micro=None, ex=1.0):
    c = cavity(H); col = col * (1 - np.clip(c, 0, 1) * cav[0])[..., None]; col += np.clip(-c, 0, .8)[..., None] * cav[1] * (col * .9 + .03)
    R = np.clip(R + np.clip(c, 0, 1) * .1 - np.clip(-c, 0, 1) * .12, .12, 1)
    if micro is not None: H = H + micro
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * (PX / 2) * nk; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * (PX / 2) * nk
    g = np.hypot(gx, gy); lim = 1 / np.maximum(1, g / 1.7); gx *= lim; gy *= lim; iz = 1 / np.sqrt(1 + gx * gx + gy * gy)      # 기울기 상한(약 60도)
    d = lambda a: cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA)
    col = d(np.clip(col * ex, 0, 1)); nr = np.stack([d(-gx * iz) * .5 + .5, d(gy * iz) * .5 + .5, d(R)], -1)
    def enc(im, f, ql, qc, sub): cv2.imwrite(os.path.join(OUT, f), np.clip(im[..., ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_LUMA_QUALITY, ql, cv2.IMWRITE_JPEG_CHROMA_QUALITY, qc, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, sub])
    enc(col, name + '_a.jpg', q[0], q[0], 0x221111); enc(nr, name + '_nr.jpg', q[1] - 24, q[1] + 1, 0x111111)      # 노멀은 색차 화질이 더 중요하다(측정함): 4:4:4 + 색차 우선
    lum = (col ** 2.2 @ np.array([.2126, .7152, .0722], f4)).mean(); print(f'{name}: 평균색 {[round(float(v) * 255) for v in col.mean((0, 1))]} 선형휘도 {lum:.3f} 거칠기 {R.mean():.2f}±{R.std():.2f} H {H.min():.3f}~{H.max():.3f}  a {os.path.getsize(os.path.join(OUT, name + "_a.jpg")) // 1024}KB nr {os.path.getsize(os.path.join(OUT, name + "_nr.jpg")) // 1024}KB')
def preview(name, path=None, size=1000, mode='tile'):
    """저장된 jpg를 읽어 2x2로 깔고 비스듬한 달빛 + 따뜻한 등불로 비춘다"""
    rd = lambda s: cv2.imread(os.path.join(OUT, f'{name}_{s}.jpg'))[..., ::-1].astype(f4) / 255
    a, nr = rd('a') ** 2.2, rd('nr')
    if mode == 'tile': a, nr = np.tile(a, (2, 2, 1)), np.tile(nr, (2, 2, 1)); a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA); nr = cv2.resize(nr, (size, size), interpolation=cv2.INTER_AREA); ppm = size / 16
    else: a, nr = (np.roll(t, (512, 512), (0, 1))[312:312 + 400, 312:312 + 400] for t in (a, nr)); a, nr = (cv2.resize(t, (size, size), interpolation=cv2.INTER_CUBIC) for t in (a, nr)); a = np.clip(a, 0, 1); ppm = size / (400 / 128)
    n = np.stack([nr[..., 0] * 2 - 1, nr[..., 1] * 2 - 1], -1); nz = np.sqrt(np.clip(1 - (n ** 2).sum(-1), .02, 1)); n = np.dstack([n, nz]); n /= np.linalg.norm(n, axis=-1, keepdims=True); ro = nr[..., 2]
    y, x = np.mgrid[0:size, 0:size].astype(f4) / ppm; c = size / ppm; v = np.array([0, -.62, .78], f4)
    def lit(L, col, att):
        h = L + v; h /= np.linalg.norm(h, axis=-1, keepdims=True); nl = np.clip((n * L).sum(-1), 0, 1); nh = np.clip((n * h).sum(-1), 0, 1); al = ro ** 4
        return (a / np.pi + (.04 * al / (np.pi * (nh * nh * (al - 1) + 1) ** 2) * .5)[..., None]) * (nl * att)[..., None] * np.array(col, f4)
    d = np.broadcast_to(np.array([-.5, .45, .74], f4), n.shape); o = lit(d, (.8, 1., 1.35), 2.6) + a * np.array([.16, .2, .27], f4) * .9
    P = np.dstack([c * .45 - x, y - c * .55, np.full_like(x, c * .13)]); r = np.linalg.norm(P, axis=-1, keepdims=True); o += lit(P / r, (1.7, 1., .5), 26 * (c / 16) ** 2 / (r[..., 0] ** 2 + .5))
    o = np.clip(o * (2.51 * o + .03) / (o * (2.43 * o + .59) + .14), 0, 1) ** (1 / 2.2)
    path = path or f'/tmp/audio/pv_{name}{"" if mode == "tile" else "_zoom"}.png'; cv2.imwrite(path, (o[..., ::-1] * 255).astype(np.uint8)); return path

# ───────── 바닥 ─────────
def grave_floor():
    global LOW
    rng = np.random.default_rng(11); mac = spec(1, 1, 7, 1.2); mid = spec(2, 8, 40, 1.4); fin = spec(3, 40, 220, 1.3); gr = spec(4, 150, 600, .6)
    crumb = spec(6, 60, 200, .4)
    H = mac * .012 + mid * .009 + fin * .0032 + np.maximum(crumb, 0) * .002
    trod = ss(.35, .75, cdf(mac + mid * .35)); H = mix(H, H * .45 - .006, trod)          # 밟혀 다져진 자리
    LOW = H.copy(); rt = roots(13, rng, H)
    st, stt = stones(520, rng, H, .018, .085, .6, 71); st2, stt2 = stones(2600, rng, H, .006, .018, .7, 72)
    gf = np.clip(cdf(-mac * 1.2 + spec(8, 2, 10, 1.) * .7) * 1.5 - .45, 0.02, 1)
    lf = Layer(); leaves(460, rng, lf); L = lf.a; m = L[..., 3] * (1 - st * .6); H += L[..., 0] * m
    g = tufts(330, rng, gf, (18, 44), (15, 40), (2.2, 4.6), 17).a; gm = g[..., 3]; H = np.maximum(H, H * .6 + g[..., 0] * gm)
    t = .42 + mid * .10 + fin * .075 + gr * .03 + mac * .05
    col = ramp(t, (0, '#1c1a19'), (.35, '#3a3531'), (.6, '#534a42'), (1, '#756a5e'))
    tint(col, '#3a423f', .45 * cdf(spec(9, 2, 9, 1.2) * 1.5))
    tint(col, '#2f3a26', ss(.55, .9, cdf(-mac + mid * .6 + fin * .3)) * .6)                       # 이끼 낀 흙
    col = mix(col, ramp(.35 + rt * .35 + fin * .07, (0, '#231c17'), (.5, '#4d4036'), (1, '#7a6857')), ss(.15, .5, rt)[..., None])
    s = np.maximum(st, st2); s_t = np.where(st > st2, stt, stt2); sc = ramp(.25 + s_t * .5 + fin * .06 + gr * .04, (0, '#33383a'), (.5, '#5d6466'), (1, '#8d9290')); col = mix(col, sc, s[..., None])
    lc = mix(ramp(L[..., 1], (0, '#241b15'), (.6, '#4b3824'), (1, '#6d5130')), ramp(L[..., 1], (0, '#241818'), (1, '#54302a')), ss(.62, .7, L[..., 2])[..., None]); col = mix(col, lc * (1 + gr[..., None] * .06), (m * .95)[..., None])
    root = 1 - ss(0, .03, g[..., 0]); gc = mix(ramp(g[..., 1], (0, '#262c1e'), (.6, '#4b5537'), (1, '#6d754c')), ramp(g[..., 1], (0, '#332d20'), (1, '#7c6e4a')), ss(.45, .8, g[..., 2])[..., None]); gc *= (1 - root * .45)[..., None]; col = mix(col, gc, gm[..., None])
    sh = blur(gm, .03) * (1 - gm); mul(col, 1 - sh * .5)                                       # 풀 밑 그늘
    R = .86 + mid * .03 - trod * .16 - ss(.75, 1, cdf(-H * 60)) * .12; R = mix(R, .62 + fin * .04, s); R = mix(R, .7, gm); R = mix(R, .6, m * (1 - gm))
    finish('grave_floor', col, H, R, 1.15, q=(76, 75), ex=1.06)

def motifs(I, kind, u, v, hs, rng, wear):
    """새김 무늬의 깊이(0..1). u,v: 타일 중심 기준 미터, hs: 반폭"""
    r = np.hypot(u, v) / hs; a = np.arctan2(v, u); ln = lambda d, w: np.exp(-(d / w) ** 2); x, y = u / hs, v / hs; w = .035; q = np.maximum(np.abs(x), np.abs(y)); o = 0
    if kind == 0: o = np.maximum.reduce([ln(r - .8, w), ln(r - .7, w), ln(r - .16, w), ln(r - (.2 + .44 * np.abs(np.cos(a * 4)) ** .7), w * 1.3) * (r < .7)])                     # 여덟 꽃잎 장미창
    elif kind == 1:                                                                                                                            # 원 안의 갈래 십자
        arm = np.minimum(np.abs(x), np.abs(y)) - (.07 + .2 * np.clip(q - .1, 0, 1) ** 1.6); o = np.maximum.reduce([ln(r - .82, w), ln(arm, w) * (r < .72), ln(r - .72, w) * (np.minimum(np.abs(x), np.abs(y)) < .24)])
    elif kind == 2: k = np.minimum.reduce([np.hypot(x - sx * .34 * (sy == 0), y - sy * .34) for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1))]); o = np.maximum.reduce([ln(k - .36, w), ln(q - .84, w), ln(r - .13, w), ln(k - .24, w * .8)])   # 네잎 무늬
    elif kind == 3: o = np.maximum.reduce([ln(np.sin(a + np.log(r + .02) * 2.2) * r * .3, w * .8) * (r < .74) * (r > .1), ln(r - .78, w), ln(q - .88, w)])                       # 소용돌이
    else: o = np.maximum(ln(q - .84, w), ln(q - .74, w * .8))                                                                                       # 테두리만
    return o * wear
def abbey_floor():
    rng = np.random.default_rng(21); rects = ashlar(20, [(3, 3), (3, 2), (2, 3), (2, 2), (4, 2), (2, 4), (1, 2), (2, 1)], [.2, .2, .2, .2, .05, .05, .05, .05], rng); n = len(rects)
    mac = spec(31, 1, 6, 1.2); mid = spec(32, 8, 50, 1.4); fin = spec(33, 40, 260, 1.2); gr = spec(34, 160, 700, .5); chip = spec(35, 9, 90, 1.25)
    D, ID, U, V = slabs(rects, rng, .005, .026, .035, .010, .009, 36, .12); ch = np.maximum(chip - .25, 0); De = D - ch * .011 - .002                  # 가장자리 이 빠짐
    crk, side = cracks(D, ID, rects, rng, .42)
    pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]
    edge = 1 - np.exp(-np.clip(De, 0, 1) / .014); top = A(.0045) + A(.010) * U + A(.010) * V + pm * .0016 + pf * .0009 + gr * .0003 + side * .0022
    dish = -np.exp(-(U * U + V * V) / .10) * np.abs(A(.004)); pits = np.maximum(pick(spec(40, 40, 160, .8), ID, rng, n) - 1.7, 0) * -.0022 - np.maximum(pick(chip, ID, rng, n) - 1.6, 0) * .006
    H = np.where(De > 0, .026 * edge + top + dish + pits, -.004 + mid * .0018 + fin * .0016 + gr * .0005); inside = ss(0, .004, De)
    carve = np.zeros((N, N), f4); wearN = ss(.25, .6, cdf(mid * .5 + fin * .25 + mac * .6 + .5)); last = None
    order = rng.permutation(n); k = 0
    for i in order:
        x0, y0, x1, y1 = rects[i]; hs = min(x1 - x0, y1 - y0) / 2 - .05
        if abs((x1 - x0) - (y1 - y0)) > .01 or hs < .3 or k >= 13: continue
        I, _, _ = patch((x0 + x1) / 2 * PX, (y0 + y1) / 2 * PX, (hs + .06) * PX); q = ID[I] == i; carve[I] = np.where(q, motifs(I, [0, 4, 1, 2, 4, 3][k % 6], U[I], V[I], hs, rng, wearN[I] * rng.uniform(.65, 1)), carve[I]); k += 1
    carve *= inside; H -= carve * .006; H -= crk * .012 * inside
    st, stt = stones(420, rng, H, .006, .026, .6, 78, field=np.clip(1.1 - inside + .12, 0, 1))
    tn = .47 + A(.085) + pm * .05 + pf * .05 + gr * .025 + mac * .03
    col = ramp(tn, (0, '#23272b'), (.3, '#41484d'), (.55, '#5e6568'), (.8, '#7d827f'), (1, '#9a9b93'))
    warm = ss(.55, .8, rng.random(n))[ID].astype(f4); tint(col, '#6a5f52', warm * .38); tint(col, '#4a5a5c', ss(.6, .9, rng.random(n))[ID].astype(f4) * .35)
    stain = ss(.62, .9, cdf(spec(37, 3, 16, 1.3) + pm * .3)); mul(col, 1 - stain * .32); tint(col, '#3d3a2f', ss(.7, .95, cdf(spec(38, 3, 22, 1.2))) * .4)
    tint(col, '#8b8f8a', np.exp(-np.clip(De, 0, 1) / .012) * inside * .35 * cdf(mid + .3))                                 # 닳아 밝아진 모서리
    gc = ramp(.4 + fin * .12 + gr * .06, (0, '#15161a'), (.5, '#2c2b29'), (1, '#4a463d')); tint(gc, '#2f3d25', ss(.5, .85, cdf(mac * -1 + mid * .7)) * .75); col = mix(gc, col, inside[..., None])
    mul(col, 1 - np.clip(crk * 1.3, 0, 1) * .62 * inside); mul(col, 1 - carve * .38); col = mix(col, ramp(.3 + stt * .5, (0, '#2c3034'), (1, '#858780')), st[..., None])
    tint(col, '#33402a', ss(.72, .95, cdf(spec(39, 2, 12, 1.2) + pf * .4)) * np.exp(-np.clip(De, 0, 1) / .09) * .6)               # 줄눈에서 번진 이끼
    R = .66 + A(.06) + pm * .05 + pf * .045 - (pm > 0) * .02 - stain * .1 + crk * .2 + carve * .12; R = mix(.9, R, inside); R = np.where(st > .5, .75, R); R -= ss(.6, .9, cdf(-mac + pm * .3)) * .14 * inside
    finish('abbey_floor', col, H, R, 1.15, cav=(.6, .25), q=(80, 79), ex=1.0)

def bones(n, rng, H, col, R, field, lo=.10, hi=.24):
    """뼛조각: 긴뼈(양 끝 두 갈래)와 갈비"""
    nn = spec(401, 60, 260, 1.)
    for _ in range(n):
        for _ in range(40):
            x, y = rng.uniform(0, N, 2)
            if rng.random() < field[int(y), int(x)]: break
        L = rng.uniform(lo, hi) * PX / 2; w = L * rng.uniform(.10, .15) + 1.8; I, u, v = patch(x, y, L * 1.35); a = rng.uniform(0, 6.28); c, q = np.cos(a), np.sin(a); p, o = c * u + q * v, c * v - q * u; h = None
        if rng.random() < .62:
            brk = rng.random() < .45; t = np.clip(p, -L, L * (.35 if brk else 1)); s = w * (.75 + .35 * (np.abs(t) / L) ** 2); d = 1 - np.hypot(p - t, o) / s
            for e in ((-1,) if brk else (-1, 1)):
                for k in (-1, 1): d = np.maximum(d, 1 - np.hypot(p - e * L, o - k * w * .75) / (w * 1.15))
        else:
            RR = L * 1.25; d = 1 - np.abs(np.hypot(p, o + RR * .8) - RR) / (w * .75); d = np.where(np.abs(np.arctan2(p, o + RR * .8)) < .95, d, -1)
        d = d + nn[I] * .06; h = np.sqrt(np.clip(1 - (1 - np.clip(d, 0, 1)) ** 2, 0, 1)) * w / PX * .8; k = ss(0, .18, d); base = blur_at(H, x, y); H[I] = mix(H[I], np.maximum(H[I], base + h), k)
        tone = rng.uniform(.35, .8); bc = ramp(np.clip(tone + nn[I] * .10 - (1 - np.clip(d * 1.5, 0, 1)) * .3, 0, 1), (0, '#3a3226'), (.5, '#86795f'), (1, '#b9ad91')); col[I] = mix(col[I], bc, (k * .92)[..., None]); R[I] = mix(R[I], .55, k)
def blur_at(H, x, y): I, _, _ = patch(x, y, 6); return float(H[I].mean())
def crypt_floor():
    rng = np.random.default_rng(41); p = relaxed(600, rng, 3); n = len(p); mac = spec(51, 1, 6, 1.2); mid = spec(52, 8, 50, 1.4); fin = spec(53, 40, 260, 1.2); gr = spec(54, 160, 700, .5)
    D, ID, U, V = voro(p, .016, 1.0, 55, 6, 6, 30, .013); jo = (.004 + rng.random(n) * .012)[ID].astype(f4); De = D - jo - np.maximum(mid, 0) * .004
    A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n)
    q = np.clip(De / .105, 0, 1); dome = np.sqrt(np.clip(1 - (1 - q) ** 2.6, 0, 1)); sunk = np.minimum(A(.009), .010); H = np.where(De > 0, dome * .046 + sunk + (A(.05) * U + A(.05) * V) + pm * .0022 + pf * .0016 + gr * .0004, 0) + mac * .006; inside = ss(0, .008, De)
    mudl = .010 + mac * .006 + mid * .0035 + fin * .0015; k = ss(-.004, .004, H - mudl); H = np.where(H > mudl, H, mudl); inside *= k                              # 진흙이 틈을 메움
    st, stt = stones(700, rng, H, .008, .03, .7, 79, field=np.clip(1.05 - inside, 0.05, 1))
    tn = .42 + np.clip(A(.10), -.17, .14) + pm * .055 + pf * .045 + gr * .025 + (dome - .7) * .12
    col = ramp(tn, (0, '#1b1d1e'), (.3, '#383c3b'), (.55, '#565a55'), (.8, '#77786d'), (1, '#96937f')); tint(col, '#5d4c3f', (rng.random(n) > .8)[ID] * .35)
    tint(col, '#38432f', ss(.6, .95, cdf(spec(56, 2, 14, 1.2) + pf * .3)) * .5); mud = ramp(.4 + fin * .12 + mid * .08, (0, '#100f0e'), (.5, '#2a2620'), (1, '#453d31')); col = mix(mud, col, inside[..., None]); col = mix(col, ramp(.25 + stt * .5, (0, '#292b2a'), (1, '#77766a')), st[..., None])
    grime = ss(.6, .92, cdf(spec(57, 2, 11, 1.2) + mid * .3)); mul(col, 1 - grime * .35); tint(col, '#3b2220', ss(.8, .97, cdf(spec(58, 3, 12, 1.))) * .4)
    R = mix(.55 + mid * .08, .64 + A(.05) - (dome - .6) * .24 + pf * .05 + pm * .03, inside); R -= grime * .12
    bones(74, rng, H, col, R, np.clip(cdf(spec(59, 2, 8, 1.) * 1.4) * 1.3 - .25, .03, 1), .16, .40); bones(150, rng, H, col, R, np.clip(1.1 - inside, 0, 1), .05, .11)
    finish('crypt_floor', col, H, R, 1.05, cav=(.62, .25), q=(78, 77), ex=1.04)

def belfry_floor():
    rng = np.random.default_rng(61); u = 1.6; b = .30; rects = []; typ = []
    for j in range(5):
        for i in range(5):
            x, y = i * u, j * u; rects += [(x + b, y + b, x + u, y + u), (x + b, y, x + u, y + b), (x, y + b, x + b, y + u), (x, y, x + b, y + b)]; typ += [0, 1, 2, 3]
    n = len(rects); typ = np.array(typ); mac = spec(62, 1, 6, 1.2); mid = spec(63, 8, 50, 1.4); fin = spec(64, 40, 260, 1.2); gr = spec(65, 160, 700, .5); vein = spec(66, 5, 40, 1.4); chip = spec(67, 24, 110, 1.)
    D, ID, U, V = slabs(rects, rng, .0022, .011, .012, .0025, .003, 68, .05); De = D - np.maximum(chip - .75, 0) * .013; crk, side = cracks(D, ID, rects, rng, .17, .3, (2, 4))
    A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); pv = pick(vein, ID, rng, n); inside = ss(0, .003, De)
    H = np.where(De > 0, .012 * (1 - np.exp(-np.clip(De, 0, 1) / .009)) + A(.0022) + A(.0035) * U + A(.0035) * V + pm * .0007 + side * .0016, -.001 + fin * .001); T = typ[ID]
    ln = lambda d, w: np.clip(1.5 - np.abs(d) / w, 0, 1); hs = (u - b) / 2; r = np.hypot(U, V); a = np.arctan2(V, U); qd = np.maximum(np.abs(U), np.abs(V)); w = .0085
    g = [np.maximum.reduce([ln(r - .52, w), ln(r - .47, w * .7), ln(r - .30, w), ln(r - .26, w * .7), ln(r - .08, w)] + [ln(np.sin(a * 12) * r / 12, w * .7) * (r > .3) * (r < .47)]),
         np.maximum.reduce([ln(np.abs(U) + np.abs(V) - .60, w * 1.3), ln(np.abs(U) + np.abs(V) - .52, w), ln(r - .27, w), ln(r - .33, w * .7), ln(U, w * .7) * (np.abs(V) < .52) * (r > .33), ln(V, w * .7) * (np.abs(U) < .52) * (r > .33)]),
         np.maximum.reduce([ln(r - .50, w), ln(np.sin(a * 8) * r / 8, w * .7) * (r > .12) * (r < .5), ln(r - .12, w), ln(r - .36, w * .7)]),
         np.maximum.reduce([ln(qd - .52, w), ln(qd - .47, w * .7), ln(np.hypot(np.abs(U) - .47, np.abs(V) - .47) - .2, w * .8) * (qd < .47)]),
         np.maximum.reduce([ln(r - q, w * .8) for q in (.14, .22, .30, .38, .46, .54)])]
    pat = np.array([0, 3, 1, 4, 2, 1, 2, 3, 0, 3, 3, 4, 2, 1, 0, 2, 0, 3, 3, 1, 4, 1, 0, 2, 3]); PT = np.repeat(pat, 4)[ID]; eng = np.zeros((N, N), f4)
    for k in range(5): eng = np.where((T == 0) & (PT == k), g[k], eng)
    s1 = np.maximum(ln(np.abs(V) - .085, w * .8), ln(np.abs(np.abs((U / .163 + 100.5) % 1 - .5) * .163 + np.abs(V) * .9 - .0815), w * .7) * (np.abs(V) < .085)); s2 = np.maximum(ln(np.abs(U) - .085, w * .8), ln(np.abs(np.abs((V / .163 + 100.5) % 1 - .5) * .163 + np.abs(U) * .9 - .0815), w * .7) * (np.abs(U) < .085))
    eng = np.where(T == 1, s1, np.where(T == 2, s2, eng)); eng = np.where(T == 3, np.maximum(ln(r - .10, w), ln(np.sin(a * 2) * r / 2, w * .7) * (r < .1)), eng) * inside
    wear = ss(.30, .62, cdf(mac * .5 + mid * .5 + fin * .2 + .35)); eng *= .35 + .65 * wear; gold = eng * ss(.50, .72, cdf(spec(69, 3, 22, 1.1) + fin * .35)) * ss(.2, .5, eng)
    H -= eng * (1 - gold * .75) * .006 + crk * .009 * inside
    tn = .40 + A(.06) + pm * .04 + pf * .02 + gr * .015; col = ramp(tn, (0, '#15171d'), (.35, '#2b2f38'), (.6, '#424853'), (1, '#656b75')); vm = np.exp(-(pv / .05) ** 2) * cdf(pm * 1.5) * inside; tint(col, '#6e7580', vm * .42)
    tint(col, '#3a2e36', (np.isin(T, (1, 2)) * .55 + (T == 3) * .2) * inside); tint(col, '#6d7178', np.exp(-np.clip(De, 0, 1) / .007) * inside * .4)
    mul(col, 1 - ss(.65, .92, cdf(spec(70, 3, 16, 1.2))) * .28); col = mix(ramp(.4 + fin * .12, (0, '#0d0e11'), (1, '#35332f')), col, inside[..., None]); mul(col, 1 - np.clip(crk * 1.3, 0, 1) * .6); mul(col, 1 - eng * (1 - gold) * .55)
    col = mix(col, ramp(.5 + fin * .16 + gr * .08, (0, '#5a4018'), (.5, '#a87d33'), (1, '#dcb562')), (gold * .92)[..., None])
    R = .33 + A(.03) + pm * .045 + pf * .025 + eng * .25 + crk * .3; R += ss(.5, .85, cdf(-mac + mid * .4)) * .20; R = mix(.85, R, inside); R = mix(R, .30, gold)
    finish('belfry_floor', col, H, R, 1.1, cav=(.5, .3), q=(80, 80), ex=1.04)

def camp_floor():
    global LOW
    rng = np.random.default_rng(81); mac = spec(82, 1, 6, 1.2); mid = spec(83, 8, 36, 1.4); fin = spec(84, 40, 220, 1.3); gr = spec(85, 150, 600, .6); crumb = spec(86, 60, 200, .4)
    path = ss(.40, .62, cdf(mac + mid * .25)); H = mac * -.010 + mid * .006 + fin * .0026 + np.maximum(crumb, 0) * .0016
    for _ in range(150):                                                                         # 발자국 눌림
        x, y = rng.uniform(0, N, 2)
        if rng.random() > path[int(y), int(x)]: continue
        a = rng.uniform(0, 6.28); I, u, v = patch(x, y, 46); c, q = np.cos(a), np.sin(a); d = np.hypot((c * u + q * v) / 34, (c * v - q * u) / 14); H[I] -= .009 * (1 - ss(.7, 1.05, d)) - .004 * np.exp(-((d - 1.15) / .16) ** 2)
    st, stt = stones(330, rng, H, .014, .06, .6, 87, power=3); st2, stt2 = stones(2400, rng, H, .005, .016, .7, 88)
    s = Layer()
    for _ in range(1500):                                                                         # 짓밟힌 지푸라기
        x, y = rng.uniform(0, N, 2)
        if rng.random() < .25 + .75 * path[int(y), int(x)]: s.blade(x, y, rng.uniform(0, 6.28), rng.uniform(14, 44), rng.uniform(1.8, 3.4), rng.normal(0, .3), rng.uniform(.002, .006), rng.random(), .9)
    S = s.a; H += S[..., 0] * S[..., 3]; g = tufts(330, rng, np.clip(1.06 - path, 0.01, 1) ** 1.5, (18, 40), (13, 32), (2.2, 4.4), 17, (0, .75)).a; gm = g[..., 3]; H += g[..., 0] * gm * .75
    t = .46 + mid * .09 + fin * .07 + gr * .03 - mac * .03; col = ramp(t, (0, '#231d18'), (.35, '#463b30'), (.6, '#655544'), (1, '#8a7760')); tint(col, '#3a4029', (1 - path) * .55); mul(col, 1 - ss(.6, .95, cdf(-H * 90)) * .22)
    k = np.maximum(st, st2); kt = np.where(st > st2, stt, stt2); col = mix(col, ramp(.25 + kt * .5 + fin * .05 + gr * .04, (0, '#3b3b39'), (.5, '#686660'), (1, '#98948a')), k[..., None]); m = S[..., 3]; col = mix(col, ramp(S[..., 1], (0, '#54452c'), (1, '#a08a5b')), (m * .85)[..., None])
    root = 1 - ss(0, .026, g[..., 0]); gc = mix(ramp(g[..., 1], (0, '#2a301d'), (.6, '#525a35'), (1, '#747a4b')), ramp(g[..., 1], (0, '#3c3422'), (1, '#8f7d50')), ss(.4, .8, g[..., 2])[..., None]) * (1 - root * .4)[..., None]; col = mix(col, gc, gm[..., None]); mul(col, 1 - blur(gm, .03) * (1 - gm) * .42)
    R = .88 + mid * .03 - path * .08 - ss(.7, 1, cdf(-H * 80)) * .12; R = mix(R, .66, k); R = mix(R, .74, gm)
    finish('camp_floor', col, H, R, 1.15, q=(75, 74), ex=1.0)
# ───────── 벽 ───────── (가로 = 벽을 따라, 이미지 아래 = 바닥 y=0)
def up_edge(H, m=.006): g = (np.roll(H, -int(m * PX), 0) - np.roll(H, int(m * PX), 0)) * PX / 2 / (m * PX); return np.clip(g, -2, 2)          # +면 위를 보는 면
def runs(seed, hi=70): return spec(seed, 2, hi, 1.0, 1.0, .12)                                                                          # 세로로 흘러내린 자국
def grave_wall():
    rng = np.random.default_rng(111); p = relaxed(150, rng, 5, 1.5); n = len(p); mac = spec(112, 1, 6, 1.2); mid = spec(113, 8, 50, 1.4); fin = spec(114, 40, 260, 1.2); gr = spec(115, 160, 700, .5); chop = spec(116, 6, 26, 1.)
    D, ID, U, V = voro(p, .05, 1.5, 117, 5, 6, 40); De = D - (.012 + rng.random(n) * .014)[ID].astype(f4); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]
    pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); pc = pick(chop, ID, rng, n); q = np.clip(De / .10, 0, 1); dome = np.sqrt(np.clip(1 - (1 - q) ** 2.2, 0, 1)); facet = np.abs(pc) * -.010
    H = np.where(De > 0, dome * .055 + A(.012) + A(.05) * U + A(.05) * V + facet + pm * .0042 + pf * .0013, -.004 + mid * .003 + fin * .0022); inside = ss(0, .008, De)
    st, stt = stones(240, rng, H, .015, .045, .6, 118, field=np.clip(1.02 - inside, 0, 1)); up = blur(up_edge(H), .01)
    tn = .44 + A(.09) + pm * .06 + pf * .05 + gr * .028 + (dome - .7) * .14; col = ramp(tn, (0, '#1d2123'), (.3, '#3b4244'), (.55, '#596163'), (.8, '#7b8280'), (1, '#9fa19a')); tint(col, '#5f574b', (rng.random(n) > .72)[ID] * .35)
    col = mix(ramp(.4 + fin * .12 + mid * .07, (0, '#121211'), (.5, '#2b2924'), (1, '#4b4438')), col, inside[..., None]); col = mix(col, ramp(.3 + stt * .4, (0, '#2f3433'), (1, '#83857d')), st[..., None])
    ms = cdf(up * 1.3 + (1 - q) * 1.5 + mac * .55 + mid * .55 - 1.1); mm = ss(.45, .72, ms) * (.75 + .25 * cdf(fin)); mc = ramp(.45 + fin * .16 + gr * .08 + mid * .06, (0, '#1b2414'), (.5, '#3c4b28'), (1, '#6d7840')); col = mix(col, mc, (mm * .9)[..., None]); H += mm * (.007 + np.maximum(gr, 0) * .0022 + fin * .0014)
    lich = ss(.72, .97, cdf(spec(119, 10, 90, 1.) + fin * .3)) * (1 - mm) * inside; tint(col, '#8f968a', lich * .42); wet = ss(.55, .9, cdf(runs(120) + mac * .4)); mul(col, 1 - wet * .34)
    R = .72 + A(.05) + pf * .04 - wet * .24; R = mix(.9, R, inside); R = mix(R, .92, mm); finish('grave_wall', col, H, R, 1.0, cav=(.62, .24), q=(77, 76), ex=1.0)

def block_wall(name, seed, heights, wr, o):
    """다듬은 돌 단쌓기 공통부"""
    rng = np.random.default_rng(seed); rects = courses(heights, *wr, rng); n = len(rects); s = seed + 1; mac, mid, fin, gr, chip = spec(s, 1, 6, 1.2), spec(s + 1, 8, 50, 1.4), spec(s + 2, 40, 260, 1.2), spec(s + 3, 160, 700, .5), spec(s + 4, 16, 90, 1.1)
    D, ID, U, V = slabs(rects, rng, *o['slab'], s + 5, o.get('breaks', .1)); De = D - np.maximum(chip - o.get('chipth', .5), 0) * o.get('chip', .018); return rng, rects, n, mac, mid, fin, gr, chip, De, ID, U, V
def abbey_wall():
    hs = np.array([.52, .46, .55, .48, .50, .56, .44, .5, .52, .46, .55, .48, .50, .52, .46, .5]); hs *= 8 / hs.sum()
    rng, rects, n, mac, mid, fin, gr, chip, De, ID, U, V = block_wall('abbey', 131, hs, (.75, 1.35), dict(slab=(.006, .020, .024, .004, .008), breaks=.13, chip=.013, chipth=.7)); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]
    crk, side = cracks(De, ID, rects, rng, .24); pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); inside = ss(0, .004, De); tool = np.sin((U * .8 + V * rng.choice([-1, 1], n)[ID]) * 210 + pm * 2.) * cdf(pf + pm)            # 정 자국
    H = np.where(De > 0, .030 * (1 - np.exp(-np.clip(De, 0, 1) / .010)) + A(.008) + A(.016) * U + A(.016) * V + pm * .0026 + pf * .0009 + tool * .0004 + gr * .0003 + side * .002 - np.maximum(pick(chip, ID, rng, n) - 1.5, 0) * .010, -.004 + mid * .002 + fin * .0016)
    H -= crk * .012 * inside; tn = .47 + A(.075) + pm * .05 + pf * .045 + gr * .025 + mac * .03; col = ramp(tn, (0, '#22262b'), (.3, '#3f464c'), (.55, '#5c6367'), (.8, '#7c817f'), (1, '#9b9c94')); tint(col, '#6b6053', (rng.random(n) > .68)[ID] * .36)
    tint(col, '#8d918c', np.exp(-np.clip(De, 0, 1) / .013) * inside * .35 * cdf(mid + .3)); gc = ramp(.42 + fin * .12 + gr * .05, (0, '#17181b'), (.5, '#302f2c'), (1, '#524e45')); col = mix(gc, col, inside[..., None]); mul(col, 1 - np.clip(crk * 1.3, 0, 1) * .6 * inside)
    r1 = ss(.58, .92, cdf(runs(151, 60) + mac * .3)); r2 = ss(.80, .97, cdf(runs(152, 90) + mid * .1)); mul(col, 1 - r1 * .36); tint(col, '#8e8f84', r2 * .28); up = blur(up_edge(H), .008)
    mm = ss(.70, .93, cdf(up * .9 + mac * .9 + mid * .4 + np.exp(-np.clip(De, 0, 1) / .05) * .8 - .5)) * .8; tint(col, '#35432a', mm); H += mm * np.maximum(fin, 0) * .002
    R = .68 + A(.04) + pf * .04 - r1 * .26 + crk * .15; R = mix(.9, R, inside); finish('abbey_wall', col, H, R, 1.05, cav=(.6, .25), q=(78, 77), ex=.98)

def skull(H, col, R, cx, cy, s, rng, dep):
    """벽감 속 해골 부조. s=반폭(px)"""
    I, u, v = patch(cx, cy, s * 1.7); t = rng.normal(0, .10); u, v = (u + t * v) / s, (v - t * u) / s; n = spec_sk[I] * .012
    cr = 1 - np.hypot(u / .98, (v + .28) / .98) + n; jaw = 1 - (np.abs(u / .60) ** 3 + np.abs((v - .62) / .52) ** 3) ** (1 / 3) + n; ck = 1 - np.hypot((np.abs(u) - .60) / .34, (v - .22) / .24) + n
    h = np.sqrt(np.clip(1 - (1 - np.clip(cr, 0, 1)) ** 2, 0, 1)) * .95; h = np.maximum(h, np.sqrt(np.clip(jaw * 1.6, 0, 1)) * .62); h = np.maximum(h, np.sqrt(np.clip(ck, 0, 1)) * .66); k = ss(0, .1, np.maximum(np.maximum(cr, jaw), ck))
    eye = 1 - np.hypot((np.abs(u) - .40) / .30, (v - .02 - .1 * np.abs(u)) / .27); nose = 1 - (np.abs(u) / (.05 + .17 * np.clip((v - .15) / .32, 0, 1)) + np.clip(np.abs(v - .32) / .18 - .55, 0, 9)); hole = np.maximum(ss(0, .35, eye), ss(0, .4, nose) * .8)
    teeth = (np.abs(np.sin(u * 15)) < .28) * (v > .58) * (v < .92) * (np.abs(u) < .5); mouth = np.exp(-((v - .75) / .035) ** 2) * (np.abs(u) < .46); h = h - hole * .55 - teeth * .10 - mouth * .16
    sc = s / PX * .75; H[I] = mix(H[I], dep + h * sc, k); tone = .62 + n * 4 - (1 - np.clip(h, 0, 1)) * .3 + rng.normal(0, .06); c = ramp(np.clip(tone, 0, 1), (0, '#2b251c'), (.5, '#796e58'), (1, '#b7ac92')) * (1 - hole * .82)[..., None] * (1 - np.clip(mouth + teeth * .6, 0, 1) * .55)[..., None]; col[I] = mix(col[I], c, k[..., None]); R[I] = mix(R[I], .6, k)
spec_sk = None
def crypt_wall():
    global spec_sk
    rng = np.random.default_rng(161); k = 44; hs = np.full(k, 8 / k); rects = courses(hs, .34, .48, rng, .06); n = len(rects); s = 162; mac, mid, fin, gr, chip = spec(s, 1, 6, 1.2), spec(s + 1, 8, 50, 1.4), spec(s + 2, 40, 260, 1.2), spec(s + 3, 160, 700, .5), spec(s + 4, 18, 90, 1.1); spec_sk = fin
    D, ID, U, V = slabs(rects, rng, .007, .018, .022, .012, .010, s + 5, .12); De = D - np.maximum(chip - .5, 0) * .013; A = lambda q, m=0: (rng.normal(m, q, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); inside = ss(0, .004, De)
    gone = (rng.random(n) < .022)[ID]; H = np.where(De > 0, .024 * (1 - np.exp(-np.clip(De, 0, 1) / .009)) + A(.0065) + A(.03) * U + A(.05) * V + pm * .0026 + pf * .0012, mid * .0025 + fin * .0018); H = np.where(gone & (De > 0), H - .06, H)
    tn = .42 + A(.10) + pm * .06 + pf * .05 + gr * .03; col = ramp(tn, (0, '#1f1b1a'), (.3, '#423a35'), (.55, '#61564e'), (.8, '#81766a'), (1, '#a0968a')); tint(col, '#5b3f35', (rng.random(n) > .62)[ID] * .4); tint(col, '#4b5250', (rng.random(n) > .7)[ID] * .5); mul(col, 1 - gone * .7)
    mort = ramp(.45 + fin * .12 + gr * .06 + mac * .05, (0, '#191817'), (.5, '#38342f'), (1, '#5e574c')); col = mix(mort, col, inside[..., None]); R = mix(.92, .74 + A(.05) + pf * .04, inside)
    pl = ss(.70, .80, cdf(spec(170, 2, 12, 1.1) + mid * .22 + fin * .12)); hp = .036 + mid * .002 + fin * .001; H = np.where(pl > 0, mix(H, np.maximum(H, hp), pl), H); pc = ramp(.50 + mid * .08 + fin * .07 + gr * .03, (0, '#2a2927'), (.5, '#5b5850'), (1, '#8a867a')); col = mix(col, pc, (pl * .92)[..., None]); R = mix(R, .82, pl)       # 남은 회벽
    for row, m in ((1.62, 5), (4.30, 5), (6.85, 5)):                                                  # 벽감: 아치 + 돌테 + 해골
        x0 = rng.uniform(0, 8)
        for j in range(m):
            cx, cy = (x0 + j * 8 / m + rng.normal(0, .12)) * PX, (8 - row + rng.normal(0, .02)) * PX; hw, hh = .235, .29; I, u, v = patch(cx, cy, .5 * PX); u, v = u / PX + mid[I] * .003, v / PX + fin[I] * .0015
            d = np.where(v < -.05, hw - np.hypot(u, (v + .05)), np.minimum(hw - np.abs(u), hh - v)); fr = .085; an = np.where(v < -.05, np.arctan2(u, -(v + .05)) * hw, np.sign(u) * (hw * 1.57 + v + .05)); an = np.where((v > hh - .001) & (np.abs(u) < hw), u * .9, an); jt = np.exp(-((((an / .115 + 50.5) % 1) - .5) * .115 / .006) ** 2) * (d < 0) * (d > -fr)
            ring = ss(-fr - .003, -fr + .008, d) * (1 - ss(-.006, .004, d)); H[I] = mix(H[I], .046 - jt * .016 + pm[I] * .002 - np.exp(-np.abs(d + fr) / .012) * .01, ring); c = ramp(np.clip(.52 + mid[I] * .07 + fin[I] * .06 + .12 * np.sin(np.floor(an / .115 + .5) * 12.9 + j), 0, 1), (0, '#2c2d2d'), (.5, '#5f605a'), (1, '#93918a')) * (1 - jt * .6)[..., None]; col[I] = mix(col[I], c, ring[..., None])
            hole = ss(-.002, .012, d); H[I] = mix(H[I], -.075 + mid[I] * .003, hole); col[I] = mix(col[I], ramp(.35 + fin[I] * .1, (0, '#070606'), (1, '#2a241f')) * (.55 + .9 * np.clip(v / hh, 0, 1))[..., None], hole[..., None]); R[I] = mix(R[I], .9, hole)
            if rng.random() < .8: skull(H, col, R, cx + rng.normal(0, .02) * PX, cy + (.085 + rng.normal(0, .01)) * PX, rng.uniform(.142, .162) * PX, rng, -.05)
            else:
                for q in range(9): x = cx + ((q - 1.5) * .098 if q < 4 else (q - 5) * .098 if q < 7 else (q - 7.5) * .098) * PX; J, a, b = patch(x, cy + (.235 - .082 * (0 if q < 4 else 1 if q < 7 else 2)) * PX, .07 * PX); e = 1 - np.hypot(a, b) / (.054 * PX) + fin[J] * .03; z = ss(0, .2, e); H[J] = mix(H[J], -.05 + np.sqrt(np.clip(e, 0, 1)) * .04, z); col[J] = mix(col[J], ramp(.5 + fin[J] * .1 - (1 - np.clip(e * 2, 0, 1)) * .3 + (e > .55) * -.3, (0, '#2b251c'), (1, '#a79c82')), z[..., None])       # 쌓인 뼈 끝
    wet = ss(.58, .92, cdf(runs(171, 60) + mac * .35)); mul(col, 1 - wet * .36); R -= wet * .24; tint(col, '#36402c', ss(.72, .95, cdf(-mac + mid * .5 + fin * .2)) * .5); soot = ss(.8, .98, cdf(runs(172, 30))); mul(col, 1 - soot * .3)
    finish('crypt_wall', col, H, R, 1.0, cav=(.62, .24), q=(77, 75), ex=1.05)

def belfry_wall():
    base = [.70, .66, .72, .30, .66, .70, .66]; hs = np.array((base + base)[:14]); hs = hs * 8 / hs.sum(); y = np.concatenate([[0], np.cumsum(hs)])
    rng, rects, n, mac, mid, fin, gr, chip, De, ID, U, V = block_wall('belfry', 181, hs, (1.15, 1.9), dict(slab=(.003, .012, .014, .002, .003), breaks=.07, chip=.013, chipth=.85)); band = np.array([abs((r[3] - r[1]) - hs[3]) < 1e-6 for r in rects])[ID]
    A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; crk, side = cracks(De, ID, rects, rng, .16, .3, (2, 4)); pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); pv = pick(spec(190, 5, 40, 1.4), ID, rng, n); inside = ss(0, .003, De)
    H = np.where(De > 0, .020 * (1 - np.exp(-np.clip(De, 0, 1) / .008)) + A(.004) + A(.006) * U + pm * .0012 + pf * .0004 + side * .0016 + band * .012, -.002 + fin * .001); ln = lambda d, w: np.clip(1.5 - np.abs(d) / w, 0, 1); w = .008; x = XX / PX; yb = np.where(YY / PX < 4, y[3] + hs[3] / 2, y[10] + hs[10] / 2).astype(f4); v = YY / PX - yb; h = hs[3] / 2
    P = 8 / 20; ux = ((x / P) % 1 - .5) * P; ci = np.hypot(ux, v); arc = np.hypot(np.abs(ux) - P / 2, v); eng = np.maximum.reduce([ln(np.abs(v) - h * .78, w), ln(ci - .085, w * .9), ln(ci - .045, w * .7), ln(arc - .16, w * .8) * (ci > .09), ln(np.sin(np.arctan2(v, ux) * 4) * ci / 4, w * .6) * (ci < .045)]) * band                # 종 테두리 같은 고리 띠
    big = np.array([(r[2] - r[0]) for r in rects], f4)[ID]; hh = np.array([(r[3] - r[1]) for r in rects], f4)[ID]; e = np.minimum(big / 2 - np.abs(U), hh / 2 - np.abs(V)); sel = (rng.random(n) < .42)[ID] & ~band; rr = np.hypot(U, V); eng = np.maximum(eng, sel * np.maximum.reduce([ln(e - .075, w), ln(e - .10, w * .7), ln(np.hypot(big / 2 - np.abs(U) - .075, hh / 2 - np.abs(V) - .075) - .10, w * .8) * (e > .075)]))
    s2 = (rng.random(n) < .28)[ID] & sel; eng = np.maximum(eng, s2 * np.maximum.reduce([ln(rr - .17, w), ln(rr - .12, w * .8), ln(rr - .03, w), ln(np.sin(np.arctan2(V, U) * 6) * rr / 6, w * .7) * (rr < .17) * (rr > .12)])) * inside
    wear = ss(.28, .62, cdf(mac * .5 + mid * .5 + fin * .2 + .4)); eng *= .35 + .65 * wear; gold = eng * ss(.50, .72, cdf(spec(191, 3, 22, 1.1) + fin * .35 + band * .5)) * ss(.2, .5, eng); H -= eng * (1 - gold * .75) * .007 + crk * .010 * inside
    tn = .42 + A(.065) + pm * .045 + pf * .025 + gr * .015; col = ramp(tn, (0, '#15171d'), (.35, '#2c3039'), (.6, '#444a55'), (1, '#686e78')); tint(col, '#6e7580', np.exp(-(pv / .05) ** 2) * cdf(pm * 1.5) * inside * .4); tint(col, '#3b2f37', band * .5)
    tint(col, '#737880', np.exp(-np.clip(De, 0, 1) / .009) * inside * .4); col = mix(ramp(.4 + fin * .12, (0, '#0d0e11'), (1, '#35332f')), col, inside[..., None]); mul(col, 1 - np.clip(crk * 1.3, 0, 1) * .6); mul(col, 1 - eng * (1 - gold) * .55)
    wet = ss(.58, .92, cdf(runs(192, 60) + mac * .3)); mul(col, 1 - wet * .3); ver = ss(.80, .97, cdf(runs(193, 80))); tint(col, '#3f6358', ver * .32)                          # 청동 녹물
    col = mix(col, ramp(.5 + fin * .16 + gr * .08, (0, '#5a4018'), (.5, '#a87d33'), (1, '#dcb562')), (gold * .92)[..., None]); R = .42 + A(.03) + pm * .045 + pf * .03 + eng * .2 + crk * .3 - wet * .10 + ver * .2; R = mix(.85, R, inside); R = mix(R, .32, gold)
    finish('belfry_wall', col, H, R, 1.05, cav=(.55, .3), q=(80, 79), ex=1.06)

def camp_wall():
    """통나무 울짱"""
    rng = np.random.default_rng(201); w = rng.uniform(.27, .40, 24); w *= 8 / w.sum(); n = 24; xe = np.concatenate([[0], np.cumsum(w)]); mac = spec(202, 1, 6, 1.2); mid = spec(203, 8, 50, 1.4); fin = spec(204, 40, 260, 1.2); gr = spec(205, 160, 700, .5)
    grain = spec(206, 24, 420, .7, 1., .05); g2 = spec(207, 10, 90, .9, 1., .07); wob = spec(208, 1, 9, 1.4, 1, 1); x = (XX / PX + wob * .012) % 8; ID = np.clip(np.searchsorted(xe, x) - 1, 0, n - 1); cx = (xe[:-1] + w / 2)[ID]; hw = (w / 2)[ID].astype(f4); U = (x - cx).astype(f4)
    q = U / hw; D = hw - np.abs(U) - .006; A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; oy = rng.integers(0, N, n)[ID]; bow = rng.normal(0, 1, n)[ID]; G = grain[(YY + oy) & (N - 1), XX]; G2 = g2[(YY + oy) & (N - 1), XX]
    H = np.sqrt(np.clip(1 - q * q, 0, 1)) * hw * .62 + A(.012); H = np.where(D > 0, H, -.05); kn = np.zeros((N, N), f4)
    for _ in range(46):                                                                             # 옹이
        i = rng.integers(n); x0 = (xe[i] + w[i] * rng.uniform(.3, .7)) * PX; I, u, v = patch(x0, rng.uniform(0, N), .11 * PX); r = np.hypot(u / rng.uniform(.8, 1.1), v / rng.uniform(1.2, 1.7)) / PX; kn[I] = np.maximum(kn[I], 1 - ss(.018, .034, r)); H[I] += np.exp(-((r - .036) / .012) ** 2) * .007 - np.exp(-(r / .018) ** 2) * .012; G[I] = mix(G[I], np.sin(r * 420) * 1.2, 1 - ss(.02, .085, r))
    bark = ss(.60, .70, cdf(spec(209, 2, 18, 1.2, 1, .45) + A(.5) + mid * .15)) * (D > 0); H += G * .0016 + G2 * .0034; split = np.zeros((N, N), f4); H += bark * (.010 + np.abs(fin) * .004 + np.maximum(mid, 0) * .003)
    for i in range(n):                                                                              # 세로로 갈라진 틈
        for _ in range(rng.integers(1, 4)):
            q0 = walk((xe[i] + w[i] * rng.uniform(.25, .75)) * PX, rng.uniform(0, N), 1.57, rng.uniform(150, 620), 6, .05, rng, .6); m = len(q0)
            for j, (a, b) in enumerate(q0): r = 5.5 * np.sin(np.pi * (j + .5) / m) + .6; I, u, v = patch(a, b, 10); split[I] = np.maximum(split[I], np.clip(1.2 - np.hypot(u, v * .5) / r, 0, 1))
    H -= split * .020; t = .46 + A(.09) + G * .055 + G2 * .05 + mac * .03 + fin * .02 - q * q * .10
    col = ramp(t, (0, '#1e1a17'), (.3, '#423931'), (.55, '#65594c'), (.8, '#857868'), (1, '#a5998a')); tint(col, '#6d6e6b', (rng.random(n) > .6)[ID] * .4); bc = ramp(.42 + fin * .10 + mid * .08 + gr * .05, (0, '#17130f'), (.5, '#3b2f25'), (1, '#66543f')); col = mix(col, bc, (bark * .9)[..., None]); mul(col, 1 - np.clip(split * 1.2, 0, 1) * .75); mul(col, 1 - kn * .5)
    col = np.where((D > 0)[..., None], col, hexc('#0b0a09')); R = .84 + G * .03 + bark * .05 - kn * .1
    for yy in (.62, 2.45, 4.62, 6.45):                                                                # 가로대 + 밧줄
        v = YY / PX - (8 - yy) + wob * .010; d = .062 - np.abs(v); k = ss(0, .006, d); gx = spec(210 + int(yy * 10), 24, 420, .7, .05, 1.); hp = np.sqrt(np.clip(1 - (v / .062) ** 2, 0, 1)) * .055 + .115 + gx * .0016; H = mix(H, hp, k); c = ramp(.42 + gx * .07 + fin * .03 - (np.abs(v) / .062) ** 2 * .12, (0, '#1c1713'), (.5, '#54463a'), (1, '#8a7a66')); col = mix(col, c, k[..., None]); R = mix(R, .8, k)
        mul(col, 1 - np.exp(-np.clip(v - .06, 0, 9) / .03) * (v > .06) * .5)
        for i in range(1, n, 2):
            c0 = (xe[i] + w[i] / 2) * PX; I, u, vv = patch(c0, (8 - yy) * PX, .15 * PX); vv = v[I]; u = u / PX; rope = (np.abs(u) < .05) * (np.abs(vv) < .088); s = np.abs(((u + vv * .25 + 1) / .0235) % 1 - .5) * 2; h = .175 + np.sqrt(np.clip(1 - s * s, 0, 1)) * .011 - (np.abs(vv) / .088) ** 2 * .035; tw = np.sin((vv + s * .008) * 420); H[I] = np.where(rope, h + tw * .0012, H[I]); col[I] = np.where(rope[..., None], ramp(np.clip(.62 - s * .4 + tw * .06 + fin[I] * .05, 0, 1), (0, '#241c12'), (.5, '#6b5636'), (1, '#a88e5f')), col[I]); R[I] = np.where(rope, .92, R[I])
    low = ss(.9, 0, np.minimum(8 - YY / PX, YY / PX) + mid * .1); tint(col, '#2f2a21', low * .6); mm = ss(.70, .93, cdf(mac * .9 + mid * .5 + low * 1.1 - .5)); tint(col, '#39422c', mm * (.28 + .3 * cdf(fin + G))); mul(col, 1 - ss(.6, .95, cdf(runs(220))) * .25)
    finish('camp_wall', col, H, R, .9, cav=(.5, .22), q=(76, 72), ex=1.0)

# ───────── 2·3장 ─────────
def city_floor():
    """가라앉은 도시의 포석: 맞물린 네모 돌 띠와, 수레가 다니던 길쭉한 판석 두 줄"""
    rng = np.random.default_rng(411); rects = []; typ = []; prev = 0
    for y0, h, k, lo, hi in ((0, .46, 1, .8, 1.35), (.46, 3.54, 13, .22, .36), (4., .46, 1, .8, 1.35), (4.46, 3.54, 13, .22, .36)):
        for r in range(k):
            m = int(round(M / rng.uniform(lo, hi))); w = rng.uniform(lo, hi, m); w *= M / w.sum(); x = np.cumsum(w) + prev + rng.uniform(.08, .2); prev = x[0] % M
            for i in range(m): rects.append((x[i] - w[i], y0 + r * h / k, x[i], y0 + (r + 1) * h / k)); typ.append(k == 1)
    n = len(rects); big = np.array(typ)
    mac = spec(412, 1, 6, 1.2); mid = spec(413, 8, 50, 1.4); fin = spec(414, 40, 260, 1.2); gr = spec(415, 160, 700, .5); chip = spec(416, 14, 90, 1.2)
    D, ID, U, V = slabs(rects, rng, .008, .026, .045, .03, .014, 417, .06); De = D - np.maximum(chip - .4, 0) * .012; B = big[ID]; crk, side = cracks(D, ID, rects, rng, .16)
    A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); inside = ss(0, .005, De)
    q = np.clip(De / .09, 0, 1); dome = np.sqrt(np.clip(1 - (1 - q) ** 2.4, 0, 1)); H = np.where(De > 0, np.where(B, .030 * (1 - np.exp(-np.clip(De, 0, 1) / .016)), dome * .034) + np.minimum(A(.006), .008) + A(.03) * U + A(.03) * V + pm * .0022 + pf * .0012 + gr * .0003, -.004 + mid * .002 + fin * .0014)
    rut = sum(np.exp(-((((YY / PX) - c + 4) % 8 - 4) / .13) ** 2) for c in (1.45, 2.95)); H -= rut * .010 * cdf(mac + 1.2); H += mac * .005 - crk * .010 * inside
    silt = ss(.002, -.004, H - (.006 + mac * .006 + mid * .003)); H = mix(H, np.maximum(H, .004 + mac * .005 + fin * .001), silt)
    st, stt = stones(420, rng, H, .006, .02, .6, 418, field=np.clip(1.05 - inside, .03, 1))
    tn = .44 + np.clip(A(.10), -.2, .2) + pm * .05 + pf * .045 + gr * .025 + (dome - .7) * .1 + B * .07
    col = ramp(tn, (0, '#171b26'), (.3, '#323949'), (.55, '#515a6a'), (.8, '#747c88'), (1, '#989ea4')); tint(col, '#6a5648', (rng.random(n) > .84)[ID] * .4); tint(col, '#3d5560', (rng.random(n) > .8)[ID] * .4)
    gc = ramp(.42 + fin * .12 + mid * .08, (0, '#0c0e13'), (.5, '#23262b'), (1, '#3f3f3c')); col = mix(gc, col, (inside * (1 - silt * .8))[..., None]); mul(col, 1 - np.clip(crk * 1.3, 0, 1) * .6 * inside); col = mix(col, ramp(.25 + stt * .5, (0, '#262a31'), (1, '#777d84')), st[..., None])
    mul(col, 1 - rut * .22); wax = ss(.86, .97, cdf(spec(419, 6, 40, 1.) + fin * .2)) * inside; tint(col, '#b5a98a', wax * .38)                  # 백 년 동안 떨어진 촛농
    low = ss(.62, .9, cdf(-mac + mid * .35)); mul(col, 1 - low * .3); R = mix(.62, .56 + A(.05) + pf * .05 - (dome - .6) * .16, inside) - low * .26 - rut * .08; R = mix(R, .45, wax)
    finish('city_floor', col, H, R, 1.1, cav=(.62, .26), q=(79, 78), ex=1.02)

def bath_floor():
    """욕탕 바닥: 모서리 딴 흰 타일과 청록 마름모, 깨져 나간 자리의 줄눈 바닥, 물때"""
    rng = np.random.default_rng(431); u = .4; k = 20; mac = spec(432, 1, 6, 1.2); mid = spec(433, 8, 50, 1.4); fin = spec(434, 40, 260, 1.2); gr = spec(435, 160, 700, .5); chip = spec(436, 10, 80, 1.2)
    wx = spec(437, 6, 60, 1.2) * .0022; wy = spec(438, 6, 60, 1.2) * .0022; X = XX / PX + wx; Y = YY / PX + wy; ix, iy = np.floor(X / u).astype(int) % k, np.floor(Y / u).astype(int) % k; fx, fy = (X / u) % 1 - .5, (Y / u) % 1 - .5
    c = .23; dx, dy = .5 - np.abs(fx), .5 - np.abs(fy); oct_ = np.minimum(np.minimum(dx, dy), (dx + dy - c) * .7071) * u; dia = (c - dx - dy) * .7071 * u; isd = dia > oct_
    jx, jy = np.round(X / u).astype(int) % k, np.round(Y / u).astype(int) % k; ID = np.where(isd, k * k + jy * k + jx, iy * k + ix); n = 2 * k * k; D = np.maximum(oct_, dia) - .007 - np.maximum(chip - .9, 0) * .010
    fr = np.isin(iy, (0, 10)) | np.isin(ix, (0, 10)); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n)
    fld = cdf(spec(439, 1, 7, 1.) * 1.1)[(np.arange(n) % k * PX * u + 60).astype(int) % N, ((np.arange(n) // k) % k * PX * u + 60).astype(int) % N]; gone = (rng.random(n) < .015 + .20 * ss(.62, .95, fld))[ID]; ins = ss(0, .003, D) * ~gone
    lu, lv = np.where(isd, fx - np.sign(fx) * .5, fx) * u, np.where(isd, fy - np.sign(fy) * .5, fy) * u; sp = (rng.random(n) < .13)[ID] & ~isd; an = rng.uniform(0, 3.14, n)[ID]; o = rng.normal(0, .05, n)[ID]; cl = np.abs(np.cos(an) * lu + np.sin(an) * lv - o + mid * .004); crk = sp * np.exp(-(cl / .0022) ** 2) * ins
    H = np.where(ins > .5, .013 * (1 - np.exp(-np.clip(D, 0, 1) / .004)) + A(.0014) + A(.010) * lu + A(.010) * lv + pm * .0003, -.003 + mid * .0022 + fin * .0018 + gr * .0005) - crk * .004 + mac * .003
    st, stt = stones(260, rng, H, .006, .024, .5, 440, field=np.clip(gone * 1. + .02, 0, 1))
    tn = .62 + A(.06) + pm * .035 + pf * .02; col = ramp(tn, (0, '#4d5450'), (.4, '#8d938a'), (.65, '#b9b9a8'), (1, '#dcd8c4')); teal = ramp(.45 + A(.10) + pm * .06, (0, '#0c2a30'), (.5, '#1f5a60'), (1, '#4c9490')); col = np.where((isd | (fr & ~isd))[..., None], teal, col)
    rust = ramp(.5 + A(.1) + pm * .06, (0, '#4a2018'), (1, '#96503a')); col = np.where((fr & isd)[..., None], rust, col)
    gc = ramp(.42 + fin * .12 + mid * .09, (0, '#141a18'), (.5, '#34403a'), (1, '#5a6258')); col = mix(gc, col, ins[..., None]); mul(col, 1 - np.clip(crk, 0, 1) * .7); col = mix(col, ramp(.3 + stt * .5, (0, '#3a4240'), (1, '#b0b0a0')), st[..., None])
    grime = ss(.45, .9, cdf(-mac * .8 + spec(441, 3, 18, 1.2) * .8 + fin * .15)); mul(col, 1 - grime * .42); tint(col, '#3e4a2c', ss(.62, .95, cdf(spec(442, 2, 14, 1.2) + pf * .3 + (1 - ins) * .8)) * .5); lime = ss(.78, .96, cdf(spec(443, 3, 26, 1.))); tint(col, '#a9ada0', lime * .3)
    R = mix(.72, .24 + A(.03) + pm * .02, ins) + grime * .16 + lime * .2 + crk * .3; R = np.where(st > .5, .7, R); finish('bath_floor', col, H, R, 1.1, cav=(.6, .22), q=(80, 79), ex=.92)

def bed_floor():
    """군주의 이불: 백 년 동안 기워 이은 조각보. 조각마다 다른 천, 폭신한 부풂, 굵은 땀"""
    rng = np.random.default_rng(451); rects = ashlar(10, [(1, 1), (2, 1), (1, 2), (2, 2)], [.5, .18, .18, .14], rng); n = len(rects); mac = spec(452, 1, 6, 1.2); mid = spec(453, 6, 40, 1.4); fin = spec(454, 40, 260, 1.2); gr = spec(455, 200, 800, .5); wr = spec(456, 5, 30, 1.3, 1, 1)
    D, ID, U, V = slabs(rects, rng, .010, .010, .02, .012, .006, 457); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; W = np.array([min(r[2] - r[0], r[3] - r[1]) for r in rects], f4)[ID]; q = np.clip(D / (W * .42), 0, 1); puff = np.sin(q * 1.5708) ** .75
    weave = np.sin(XX * 2 * np.pi / 4) * np.sin(YY * 2 * np.pi / 4); pucker = np.exp(-np.clip(D, 0, 1) / .05) * np.sin((U + V * .3) * 62 + mid * 2) * np.where(np.abs(U) * 1. > np.abs(V), 0, 1) + np.exp(-np.clip(D, 0, 1) / .05) * np.sin((V + U * .3) * 62 + mid * 2) * np.where(np.abs(U) > np.abs(V), 1, 0)
    H = puff * .055 + np.abs(wr) * -.008 * q + pucker * .006 + weave * .0006 + A(.004) - ss(.006, -.004, D) * .012
    pal = [('#161a38', '#3a4378'), ('#241a3c', '#54407e'), ('#3a1c34', '#7c4a68'), ('#5a5468', '#a8a2b0'), ('#1a2c40', '#44688a'), ('#2a2438', '#6a5a86'), ('#5a3a3c', '#a87a72')]; pk = rng.choice(len(pal), n, p=[.24, .2, .14, .1, .14, .12, .06]); col = np.zeros((N, N, 3), f4); t = np.clip(.5 + mid * .06 + fin * .04 + gr * .03 + (puff - .6) * .3, 0, 1)
    for i, (a, b) in enumerate(pal): m = (pk == i)[ID]; col[m] = ramp(t[m], (0, a), (1, b))
    kind = rng.integers(0, 7, n)[ID]; an = (rng.integers(0, 4, n) * np.pi / 4)[ID]; a = np.cos(an) * U + np.sin(an) * V; b = np.cos(an) * V - np.sin(an) * U; r = np.hypot(U, V); ln = lambda d, w: np.clip(1.5 - np.abs(d) / w, 0, 1); per = lambda x, p: np.abs((x / p + 100.5) % 1 - .5) * p
    pat = np.zeros((N, N), f4); pat = np.where(kind == 1, (per(a, .11) < .018) * 1., pat); pat = np.where(kind == 2, (np.hypot(per(a, .13), per(b, .13)) < .02) * 1., pat); pat = np.where(kind == 3, ((per(a, .2) < .05) * .5 + (per(b, .2) < .05) * .5), pat)
    moon = (r < .19) & (np.hypot(U - .075, V + .03) > .165); star = np.abs(np.sin(np.arctan2(V, U) * 2.5)) * .10 + r < .15; pat = np.where(kind == 4, moon * 1., pat); pat = np.where(kind == 5, star * 1., pat); pat = np.where(kind == 6, ln(np.minimum(per(a + b, .16), per(a - b, .16)), .006), pat)
    thr = ss(.12, .5, cdf(mid * .6 + fin * .4 + .5)); lt = np.where((kind == 4) | (kind == 5), 1, .5); tint(col, '#c9bd98', pat * thr * lt * .72); H += pat * .0022
    s = np.where(np.abs(D - .032) < .0042, 1, 0) * ((((np.where(np.abs(U) > 0, U, 0) + V) / .052) % 1) < .62); tint(col, '#d8ceb4', s * .8 * thr); H += s * .004; mul(col, 1 - np.exp(-np.clip(D, 0, 1) / .016) * .45); worn = ss(.72, .95, cdf(spec(458, 2, 16, 1.2))); tint(col, '#7d768a', worn * .3); mul(col, 1 - ss(.7, .95, cdf(spec(459, 2, 9, 1.2))) * .25)
    finish('bed_floor', col, H, np.clip(.86 + gr * .03 - s * .1, 0, 1), 1.0, cav=(.55, .2), q=(77, 74), ex=.95)

def mirror_floor():
    """깨진 거울: 큰 조각과 잔금, 뒷면의 은칠이 벗겨진 얼룩"""
    rng = np.random.default_rng(471); p = relaxed(30, rng, 1); m0 = len(p); hub = rng.uniform(0, M, (4, 2)); p = np.concatenate([p] + [(h + np.stack([np.cos(a), np.sin(a)], 1) * r[:, None]) % M for h in hub for a, r in [(rng.uniform(0, 6.28, 22), rng.uniform(.05, 1.0, 22) ** 1.6)]]); n = len(p)
    mac = spec(472, 1, 6, 1.2); mid = spec(473, 8, 50, 1.4); fin = spec(474, 40, 260, 1.2); gr = spec(475, 160, 700, .5); D, ID, U, V = voro(p, .004, 1., 476, 5, 6, 24); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; De = D - .004; ins = ss(0, .003, De)
    H = np.where(De > 0, .006 * (1 - np.exp(-np.clip(De, 0, 1) / .004)) + np.clip(A(.004), -.006, .006) + A(.004) * U + A(.004) * V, -.008 + fin * .001)
    hair = np.exp(-(pick(spec(477, 3, 26, 1.5), ID, rng, n) / .012) ** 2) * (rng.random(n) > .45)[ID] * ins; rot = ss(.80, .97, cdf(spec(478, 2, 20, 1.2) + pick(mid, ID, rng, n) * .4)) * ins
    tn = .40 + A(.13) + mac * .04 + (U * A(.25) + V * A(.25)); col = ramp(tn, (0, '#07090f'), (.35, '#161c28'), (.65, '#303a4c'), (1, '#5c6880')); bev = np.exp(-np.clip(De, 0, 1) / .010) * ins; tint(col, '#a9b8cc', bev * .75 * cdf(A(1.) + mid * .5)); tint(col, '#8896ac', hair * .55)
    tint(col, '#2e261e', rot * .7); tint(col, '#6d5636', rot * ss(.5, .8, cdf(fin + mid * .4)) * .4); col = mix(ramp(.3 + fin * .1, (0, '#020204'), (1, '#1a1c22')), col, ins[..., None]); H -= hair * .0014
    R = .13 + np.abs(A(.03)) + rot * .4 + hair * .15 + ss(.6, .95, cdf(spec(479, 3, 30, 1.2))) * .12; R = mix(.8, R, ins); finish('mirror_floor', col, H, R, 1.1, cav=(.45, .5), q=(80, 82), ex=1.0)

def house_floor():
    """엘리즈의 집 마루: 닳은 널, 못, 벌어진 틈, 깔개가 있던 자리"""
    rng = np.random.default_rng(521); rects = courses(np.full(32, .25), 1.5, 3.2, rng, .3); n = len(rects); mac = spec(522, 1, 6, 1.2); mid = spec(523, 8, 50, 1.4); fin = spec(524, 40, 260, 1.2); gr = spec(525, 160, 700, .5); g1 = spec(526, 24, 420, .7, .05, 1.); g2 = spec(527, 8, 80, .9, .06, 1.)
    D, ID, U, V = slabs(rects, rng, .0018, .010, .006, .0015, .002, 528, .05); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; G = pick(g1, ID, rng, n); G2 = pick(g2, ID, rng, n); ins = ss(0, .003, D); hw = np.array([(r[2] - r[0]) / 2 for r in rects], f4)[ID]
    H = np.where(D > 0, .012 * (1 - np.exp(-np.clip(D, 0, 1) / .006)) - (V / .125) ** 2 * .004 + A(.0025) + A(.012) * V + G * .0008 + G2 * .0016, -.006); nail = ss(.011, .008, np.hypot(np.abs(U) - hw + .07, np.abs(V) - .07)) * ins; H -= nail * .002; crk = np.exp(-(np.abs(G2 - 1.6) / .05) ** 2) * ins * (rng.random(n) > .5)[ID]; H -= crk * .004
    t = .47 + A(.08) + G * .055 + G2 * .06 + mac * .03; col = ramp(t, (0, '#1d1a1a'), (.35, '#443b38'), (.6, '#6a5d55'), (1, '#9a8c7e')); tint(col, '#7e8188', (.25 + .3 * cdf(mac + mid * .4))); mul(col, .25 + .75 * ins); mul(col, 1 - crk * .5); col = mix(col, hexc('#1e1c1e')[None, None], (nail * .85)[..., None]); dustm = ss(.6, .92, cdf(spec(529, 2, 14, 1.2) + fin * .1)); tint(col, '#9a968e', dustm * .3); mul(col, 1 - ss(.72, .95, cdf(spec(530, 2, 12, 1.2))) * .35)
    finish('house_floor', col, H, np.clip(mix(.9, .56 + G * .04 + A(.04) + dustm * .2, ins), 0, 1), 1.05, cav=(.55, .24), q=(78, 76), ex=1.0)

def faded(src, name, tone, seed):
    """기억 속의 색: 이미 만든 색 그림을 바랜 청회로 빼고 재처럼 희끗하게(노멀은 원래 것을 그대로 쓴다)"""
    a = cv2.imread(os.path.join(OUT, src + '_a.jpg'))[..., ::-1].astype(f4) / 255; l = (a @ np.array([.3, .55, .15], f4)); ash = cv2.resize(ss(.55, .9, cdf(spec(seed, 2, 26, 1.2))), (1024, 1024), interpolation=cv2.INTER_AREA); w = hexc(tone); g = np.clip(l * 1.18 + .03, 0, 1)[..., None] * (w / w.mean())
    c = mix(g, a, .16); c = mix(c, np.array([.60, .63, .68], f4) * (l * .9 + .45)[..., None], (ash * .42)[..., None]); cv2.imwrite(os.path.join(OUT, name + '_a.jpg'), np.clip(c[..., ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 80, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_PROGRESSIVE, 1]); print(name, '바랜 색')
def fade_floor(): faded('grave_floor', 'fade_floor', '#8e98a8', 531)
def fade_wall(): faded('grave_wall', 'fade_wall', '#98a0ac', 532)

def city_wall():
    """집 벽: 아래는 다듬은 돌 굽, 위는 회칠. 떨어진 자리에 벽돌이 드러난다. 색은 집마다 곱하도록 바랜 흰빛"""
    rng = np.random.default_rng(421); yb = 8 - YY / PX; mac, mid, fin, gr = spec(422, 1, 6, 1.2), spec(423, 8, 50, 1.4), spec(424, 40, 260, 1.2), spec(425, 160, 700, .5); br = courses(np.full(64, .125), .24, .29, rng, .07); nb = len(br); D, ID, U, V = slabs(br, rng, .004, .014, .012, .008, .006, 426, .1); A = lambda s, m=0: (rng.normal(m, s, nb).astype(f4))[ID]; pm = pick(mid, ID, rng, nb); ib = ss(0, .003, D)
    Hb = np.where(D > 0, .010 * (1 - np.exp(-np.clip(D, 0, 1) / .006)) + A(.003) + pm * .0014, fin * .001); cb = ramp(.45 + A(.13) + pm * .07 + gr * .03, (0, '#2c1a18'), (.4, '#5e3830'), (.75, '#8a5a48'), (1, '#a67e66')); cb = mix(ramp(.45 + fin * .1, (0, '#2a2826'), (1, '#6a655c')), cb, ib[..., None])
    bare = cdf(spec(427, 1.5, 16, 1.25) + mid * .22 + fin * .08 - .75 + ss(1.6, .6, yb) * .7); pl = 1 - ss(.60, .635, bare); ed = np.exp(-((bare - .60) / .035) ** 2); Hp = .034 + spec(428, 2, 14, 1.4) * .0045 + mid * .0018 + fin * .0009; H = mix(Hb, Hp, pl)
    rects = [(r[0], 8 - .62 + r[1] * .62 / 8, r[2], 8 - .62 + r[3] * .62 / 8) for r in courses(np.array([4., 4.]), .55, .95, rng)] + [(0, 0, .001, .001)]; Ds, IS, us, vs = slabs(rects, rng, .005, .018, .025, .004, .006, 429, .1); ns = len(rects); As = lambda s: (rng.normal(0, s, ns).astype(f4))[IS]; base = (yb < .62) & (Ds > -.5); si = ss(0, .004, Ds)
    crk = np.exp(-(np.abs(spec(430, 2, 24, 1.6)) / .016) ** 2) * ss(.55, .8, cdf(spec(431, 1, 6, 1.))) * pl; H -= crk * .006
    c = ramp(.62 + mid * .05 + fin * .045 + gr * .03 + mac * .04, (0, '#54504a'), (.45, '#8c867a'), (.75, '#b4ac9c'), (1, '#d2cab8')); tint(c, '#d8d0be', ed * .4 * pl); col = mix(cb, c, pl[..., None]); mul(col, 1 - crk * .6); mul(col, 1 - np.exp(-((bare - .625) / .02) ** 2) * .4)
    r1 = ss(.55, .92, cdf(runs(432, 60) + mac * .3)); r2 = ss(.8, .97, cdf(runs(433, 90))); mul(col, 1 - r1 * .34); tint(col, '#5a5e4a', r2 * .25); damp_ = ss(1.7, .5, yb + mid * .16 + mac * .2); mul(col, 1 - damp_ * .36); tint(col, '#39483a', damp_ * ss(.45, .85, cdf(mid + fin * .5)) * .5)
    Hs = np.where(Ds > 0, .055 + .018 * (1 - np.exp(-np.clip(Ds, 0, 1) / .010)) + As(.004) + mid * .002 + fin * .0008, .03 + fin * .001); cs = mix(ramp(.4 + fin * .1, (0, '#15171b'), (1, '#4a4843')), ramp(.45 + As(.08) + mid * .06 + fin * .05 + gr * .02, (0, '#23272f'), (.5, '#565c66'), (1, '#8c9096')), si[..., None]); H = np.where(base, Hs, H); col = np.where(base[..., None], cs, col)
    R = mix(.85, .8 + fin * .03, pl) - r1 * .2 - damp_ * .1; R = np.where(base, .62, R); finish('city_wall', col, H, R, 1.05, cav=(.55, .22), q=(78, 77), ex=1.0)

def bath_wall():
    """욕탕 벽: 청록 유약 타일 아랫단, 물결 띠, 위는 상아색 작은 타일. 깨진 자리와 물때"""
    rng = np.random.default_rng(481); yb = 8 - YY / PX; mac, mid, fin, gr = spec(482, 1, 6, 1.2), spec(483, 8, 50, 1.4), spec(484, 40, 260, 1.2), spec(485, 160, 700, .5); hs = [.2] * 8 + [.06, .24, .06] + [.16] * 37; hs[-1] += 8 - sum(hs); yy = 8.; rects = []; typ = []
    for j, h in enumerate(hs):
        low = j < 8; w = .2 if low else .08 if j in (8, 10) else .4 if j == 9 else .32; m = int(round(M / w)); off = (j % 2) * w / 2 if j > 10 else 0
        for i in range(m): rects.append((i * w + off, yy - h, (i + 1) * w + off, yy)); typ.append(0 if low else 1 if j in (8, 10) else 2 if j == 9 else 3)
        yy -= h
    n = len(rects); T = np.array(typ); D, ID, U, V = slabs(rects, rng, .0014, .010, .006, .006, .002, 486, .04); K = T[ID]; A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; pm = pick(mid, ID, rng, n); pf = pick(fin, ID, rng, n); chip = pick(spec(487, 14, 90, 1.2), ID, rng, n); De = D - np.maximum(chip - 1.1, 0) * .010
    cx = np.array([(r[0] + r[2]) / 2 for r in rects]); cy = np.array([(r[1] + r[3]) / 2 for r in rects]); f = cdf(spec(488, 1, 8, 1.) * 1.1)[(cy * PX).astype(int) % N, (cx * PX).astype(int) % N]; gone = (rng.random(n) < .01 + .55 * ss(.80, .97, f))[ID]; ins = ss(0, .003, De) * ~gone
    H = np.where(ins > .5, .016 * (1 - np.exp(-np.clip(De, 0, 1) / .005)) + A(.0016) + A(.012) * U + A(.012) * V, mid * .0016 + fin * .0016); wave = np.clip(1.5 - np.abs(V - .055 * np.sin(U * 2 * np.pi / .2)) / .012, 0, 1) * (K == 2) * ins; H += wave * .004
    teal = ramp(.45 + A(.13) + pm * .07 + pf * .03, (0, '#0a242a'), (.45, '#1c5358'), (.8, '#3c8482'), (1, '#74b0a4')); iv = ramp(.62 + A(.08) + pm * .05 + pf * .03, (0, '#5a5c50'), (.5, '#a5a390'), (1, '#dcd6be')); rus = ramp(.5 + A(.12), (0, '#48201a'), (1, '#94523c')); col = np.where((K == 0)[..., None], teal, np.where((K == 1)[..., None], rus, iv)); tint(col, '#1f5a60', wave * .85)
    gc = ramp(.45 + fin * .12 + mid * .07, (0, '#1a211f'), (.5, '#474f47'), (1, '#767868')); col = mix(gc, col, ins[..., None]); r1 = ss(.5, .92, cdf(runs(489, 60) + mac * .4)); r2 = ss(.74, .96, cdf(runs(490, 100))); mul(col, 1 - r1 * .4); tint(col, '#6e4a2c', r2 * .4); mo = ss(.6, .92, cdf(mac * .8 + mid * .5 + (1 - ins) * .9 + ss(.9, 0, yb) * 1.2 - .6)); tint(col, '#27331f', mo * .6)
    R = mix(.85, np.where(K == 0, .20, .30) + A(.03), ins) + r1 * .12 + mo * .3 + r2 * .1; finish('bath_wall', col, H, R, 1.05, cav=(.55, .25), q=(79, 78), ex=.98)

def bed_wall():
    """침대 틀 나무: 세로 널과 돋을새김 칸, 달과 별 무늬에 남은 금칠"""
    rng = np.random.default_rng(461); mac, mid, fin, gr = spec(462, 1, 6, 1.2), spec(463, 8, 50, 1.4), spec(464, 40, 260, 1.2), spec(465, 160, 700, .5); g1 = spec(466, 24, 420, .7, 1., .05); g2 = spec(467, 8, 80, .9, 1., .07); rects = [(i * .8, j * 1.6, (i + 1) * .8, (j + 1) * 1.6) for j in range(5) for i in range(10)]; n = 50
    D, ID, U, V = slabs(rects, rng, .0012, .008, .004, .001, .001, 468); A = lambda s, m=0: (rng.normal(m, s, n).astype(f4))[ID]; oy = rng.integers(0, N, n)[ID]; G = g1[(YY + oy) & (N - 1), XX]; G2 = g2[(YY + oy) & (N - 1), XX]; ln = lambda d, w: np.clip(1.5 - np.abs(d) / w, 0, 1); ins = ss(0, .003, D)
    pan = ss(.10, .125, D); raise_ = ss(.15, .21, D); H = np.where(D > 0, .030 - pan * .022 + raise_ * .018, 0) + G * .0007 + G2 * .0016; r = np.hypot(U, V); odd = (np.arange(n) % 10 + np.arange(n) // 10) % 2; o = odd[ID]; moon = (r < .17) & (np.hypot(U - .07, V + .02) > .145); ray = ln(np.sin(np.arctan2(V, U) * 8) * r / 8, .005) * (r > .20) * (r < .25)
    st = np.abs(np.sin(np.arctan2(V, U) * 2.5)) * .11 + r < .15; e = np.where(o == 1, np.maximum(moon, ray), np.maximum(st, ln(r - .2, .006))); e = np.maximum(e, ln(np.hypot(U, np.abs(V) - .47) - .06, .005) + ln(np.abs(np.abs(V) - .47) + np.abs(U) - .03, .006)) * raise_; e = np.clip(np.maximum(e, ln(D - .06, .005)), 0, 1); H += e * .006
    t = .44 + A(.05) + G * .06 + G2 * .07 + mac * .03; col = ramp(t, (0, '#140c12'), (.35, '#2e1c26'), (.65, '#4c323a'), (1, '#7a5a58')); mul(col, 1 - (pan * (1 - raise_)) * .3); mul(col, .5 + .5 * ins); gold = e * ss(.34, .6, cdf(spec(469, 3, 24, 1.1) + fin * .3 + .3)); col = mix(col, ramp(.5 + fin * .15 + gr * .06, (0, '#4e3c1c'), (.5, '#a5874a'), (1, '#e0c888')), (gold * .9)[..., None]); tint(col, '#6a6276', ss(.7, .95, cdf(mac + mid * .4)) * .22)
    finish('bed_wall', col, H, np.clip(.48 + G * .04 + A(.03) - gold * .14, 0, 1), 1.0, cav=(.55, .3), q=(78, 76), ex=1.05)

def mirror_wall():
    """내 방의 벽지: 바랜 줄무늬와 작은 꽃, 뜯겨 나간 자리의 널빤지"""
    rng = np.random.default_rng(491); mac, mid, fin, gr = spec(492, 1, 6, 1.2), spec(493, 8, 50, 1.4), spec(494, 40, 260, 1.2), spec(495, 160, 700, .5); x, y = XX / PX, YY / PX; tear = cdf(spec(496, 1.4, 22, 1.3) + mid * .15 - .55); pap = 1 - ss(.60, .615, tear); lift = np.exp(-((tear - .585) / .03) ** 2) * pap
    bx = (x / .32) % 1 - .5; bi = np.floor(x / .32).astype(int); wood = spec(497, 24, 420, .7, 1., .05); bd = (.5 - np.abs(bx)) * .32; Hw = np.where(bd > .004, .008, 0) + wood * .001; cw = ramp(.42 + wood * .07 + rng.normal(0, .08, 25)[bi % 25] + fin * .03, (0, '#120f10'), (.5, '#3a302e'), (1, '#66564e')); mul(cw, ss(0, .01, bd) * .6 + .4)
    sx = (x / .4) % 1; band = ((sx < .5) * 1.); ln = lambda d, w: np.clip(1.5 - np.abs(d) / w, 0, 1); u = ((x / .4) % 1 - .25) * .4; v = (((y + .2 * (np.floor(x / .4).astype(int) % 2)) / .4) % 1 - .5) * .4; r = np.hypot(u, v); a = np.arctan2(v, u); fl = (r < .035 + .022 * np.abs(np.cos(a * 2.5))) * 1.; stem = ln(u - .012 * np.sin(v * 30), .004) * (v > .03) * (v < .13); lf = (np.hypot((np.abs(u) - .03) / .026, (v - .09) / .012) < 1) * 1.
    c = ramp(.5 + mid * .05 + fin * .04 + gr * .03, (0, '#3a4456'), (.5, '#6d7a8e'), (1, '#9aa6b4')); tint(c, '#525e76', band * .5); tint(c, '#c8b27a', np.maximum(ln(((x / .4) % .5 - .25) * .4 + .1, .004), 0) * .5); fade = ss(.3, .7, cdf(mac + mid * .5)); tint(c, '#c9a86a', np.maximum(stem, lf) * .55 * fade); tint(c, '#d8cfc0', fl * .7 * fade)
    H = mix(Hw, .014 + lift * .02 + mid * .0012 + fin * .0004, pap); col = mix(cw, c, pap[..., None]); tint(col, '#d6d0c0', lift * .5); mul(col, 1 - np.exp(-((tear - .625) / .02) ** 2) * .5); mul(col, 1 - ss(.55, .92, cdf(runs(498, 60) + mac * .3)) * .3); tint(col, '#6b5a40', ss(.7, .95, cdf(spec(499, 2, 12, 1.2))) * .4)
    finish('mirror_wall', col, H, mix(.7, .82 + fin * .03, pap), 1.0, cav=(.5, .22), q=(78, 76), ex=1.0)

def noise():
    """noise.png: R fbm, G 다른 주파수 fbm, B 세포, A 능선"""
    global N, PX, YY, XX, _kx, _ky
    o = (N, PX, YY, XX, _kx, _ky); N = 256; PX = N / M; YY, XX = np.mgrid[0:N, 0:N].astype(np.int32); _kx = (sf.rfftfreq(N) * N).astype(f4)[None, :]; _ky = (sf.fftfreq(N) * N).astype(f4)[:, None]
    eq = lambda a: (np.argsort(np.argsort(a.ravel())).reshape(N, N) / (N * N - 1.)).astype(f4)                     # 히스토그램 평탄화: 임계값=넓이비율
    soft = lambda a: np.clip(.5 + (a - a.mean()) / a.std() * .19, 0, 1)
    r = soft(spec(301, 2, 90, 1.75)); g = soft(spec(302, 7, 120, 1.35)); D, *_ = voro(relaxed(90, np.random.default_rng(303), 3), .03, 1, 304, 3, 3, 20); b = np.clip(D / np.percentile(D, 99.5), 0, 1); a = np.zeros((N, N), f4); amp = 1; w = 1
    for i, f in enumerate((3, 6, 12, 24, 48)): t = (1 - np.abs(np.tanh(spec(305 + i, f * .6, f * 1.3, .5) * .9))) ** 2; a += t * amp * w; w = np.clip(t * 1.6, 0, 1); amp *= .5
    a = eq(a) ** 1.3; im = np.stack([b, g, r, np.clip(a, 0, 1)], -1); cv2.imwrite(os.path.join(OUT, 'noise.png'), (im * 255 + .5).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print('noise.png', [(round(float(c.mean()), 2), round(float(c.std()), 2)) for c in (r, g, b, a)], os.path.getsize(os.path.join(OUT, 'noise.png')) // 1024, 'KB'); N, PX, YY, XX, _kx, _ky = o

if __name__ == '__main__':
    av = sys.argv[1:]; pv = '--preview' in av; av = [a for a in av if a[0] != '-']; os.makedirs(OUT, exist_ok=True); g = globals()
    for nm in av or [t + '_' + s for s in ('floor', 'wall') for t in ('grave', 'abbey', 'crypt', 'belfry', 'camp', 'city', 'bath', 'bed', 'mirror')] + ['house_floor', 'fade_floor', 'fade_wall', 'noise']:
        t0 = time.time(); g[nm](); print(f'  {nm} {time.time() - t0:.1f}s', flush=True)
        if pv and nm != 'noise' and nm[:4] != 'fade': preview(nm); preview(nm, mode='zoom')
