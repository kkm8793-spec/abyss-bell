"""전개도 합치기: xatlas가 잘게 쪼갠 조각(차트)을 이웃끼리 다시 꿰매 여백 낭비를 줄인다.
두 조각을 가장 긴 공유 모서리 하나로만 꿰매므로 늘 원판 모양이 유지되고, 원통은 저절로 솔기 하나인 띠가 된다."""
import heapq
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu

def flat(P, T):
    """LSCM으로 펼치기. P: 꼭짓점(n,3), T: 삼각형(m,3) → uv(실제 넓이에 맞춘 크기) 또는 None"""
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; e1, e2 = b - a, c - a; l = np.linalg.norm(e1, axis=1); n = np.cross(e1, e2); A2 = np.linalg.norm(n, axis=1)
    x = e1 / np.maximum(l, 1e-12)[:, None]; y = np.cross(n / np.maximum(A2, 1e-14)[:, None], x); z = np.stack([np.zeros(len(T), complex), l + 0j, (e2 * x).sum(1) + 1j * (e2 * y).sum(1)], 1)
    w = np.stack([z[:, 2] - z[:, 1], z[:, 0] - z[:, 2], z[:, 1] - z[:, 0]], 1) / np.sqrt(np.maximum(A2, 1e-12))[:, None]; N = len(P); H = (w.conj()[:, :, None] * w[:, None, :]).ravel(); I = np.repeat(T, 3, 1).ravel(); J = np.tile(T, (1, 3)).ravel()
    p = int(np.argmax(((P - P.mean(0)) ** 2).sum(1))); q = int(np.argmax(((P - P[p]) ** 2).sum(1))); d = np.linalg.norm(P[p] - P[q]); fr = np.ones(N, bool); fr[[p, q]] = False; k = np.cumsum(fr) - 1; u = np.zeros(N, complex); u[q] = d
    if N > 2:
        try:
            if N < 220:
                M = np.zeros((N, N), complex); np.add.at(M, (I, J), H); u[fr] = np.linalg.solve(M[np.ix_(fr, fr)] + 1e-9 * np.eye(N - 2), -M[fr, q] * d)
            else:
                M = coo_matrix((H, (I, J)), (N, N)).tocsc(); u[fr] = splu(M[fr][:, fr] + 1e-9 * coo_matrix((np.ones(N - 2), (range(N - 2),) * 2)).tocsc()).solve(np.asarray(-M[fr][:, [q]].todense()).ravel() * d)
        except Exception: return None
    # 늘어남 검사
    U = u[T]; du1, du2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; det = (du1.conj() * du2).imag; s = det.sum()
    if not np.isfinite(s) or s <= 0: return None
    k = np.sqrt(A2.sum() / s); big = A2 > A2.sum() * 2e-5
    if (det[big] <= 0).any() or (det <= 0).mean() > .02: return None
    ar = det * k * k / np.maximum(A2, 1e-14); x3, y3 = z[:, 2].real, np.maximum(z[:, 2].imag, 1e-9); L = np.maximum(l, 1e-9); f1 = du1 * k / L; f2 = (du2 * k - f1 * x3) / y3; t = abs(f1) ** 2 + abs(f2) ** 2; r = np.sqrt(np.maximum(t * t / 4 - ar * ar, 0)); s1 = np.sqrt(t / 2 + r); s2 = np.sqrt(np.maximum(t / 2 - r, 0)); bad = (s1 > 1.75) | (s2 < .57) | (s1 > 2.2 * np.maximum(s2, 1e-6))
    if (A2 * bad).sum() > .012 * A2.sum(): return None
    u = u * k; return np.stack([u.real, u.imag], 1)

def border(T, n):
    """한쪽에만 붙은 모서리(방향 있는) 목록"""
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); k = E[:, 0].astype(np.int64) * n + E[:, 1]; r = E[:, 1].astype(np.int64) * n + E[:, 0]; return E[~np.isin(k, r)]

def simple(uv, E):
    """테두리가 스스로 겹치지 않는가"""
    a, b = uv[E[:, 0]], uv[E[:, 1]]; m = len(E); lo, hi = np.minimum(a, b), np.maximum(a, b); o = np.argsort(lo[:, 0]); a, b, lo, hi, E = a[o], b[o], lo[o], hi[o], E[o]; end = np.searchsorted(lo[:, 0], hi[:, 0], 'right'); cnt = np.maximum(end - np.arange(m) - 1, 0); I = np.repeat(np.arange(m), cnt)
    if not len(I): return True
    J = np.arange(len(I)) - np.repeat(np.cumsum(cnt) - cnt, cnt) + I + 1; q = (lo[I, 1] <= hi[J, 1]) & (lo[J, 1] <= hi[I, 1]) & (E[I, 0] != E[J, 0]) & (E[I, 0] != E[J, 1]) & (E[I, 1] != E[J, 0]) & (E[I, 1] != E[J, 1]); I, J = I[q], J[q]
    cr = lambda p, q, r: (q[:, 0] - p[:, 0]) * (r[:, 1] - p[:, 1]) - (q[:, 1] - p[:, 1]) * (r[:, 0] - p[:, 0]); return not ((cr(a[I], b[I], a[J]) * cr(a[I], b[I], b[J]) < 0) & (cr(a[J], b[J], a[I]) * cr(a[J], b[J], b[I]) < 0)).any()

def fit(P, T, uv):
    """uv 크기를 실제 넓이에 맞춘다"""
    a = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1).sum(); d, e = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; return uv * np.sqrt(a / max(abs(d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0]).sum(), 1e-12))

class Chart:
    __slots__ = ('f', 'T', 'g', 'uv', 'E', 'per', 'fail', 'nb')
def make(V, f, T, g, uv=None):
    c = Chart(); c.f, c.T, c.g = f, T, g; c.uv = flat(V[g], T) if uv is None else fit(V[g], T, uv)
    if c.uv is None: return None
    c.E = border(T, len(g))
    if not simple(c.uv, c.E): return None
    c.per = np.linalg.norm(V[g[c.E[:, 0]]] - V[g[c.E[:, 1]]], axis=1).sum(); c.fail = set(); c.nb = set(); return c

def paths(V, EA, gA, EB, gB):
    """두 조각이 맞닿은 이어진 길들: [(길이, [(A점, B점)...])]"""
    n = 1 << 32; ka = gA[EA[:, 0]].astype(np.int64) * n + gA[EA[:, 1]]; kb = gB[EB[:, 1]].astype(np.int64) * n + gB[EB[:, 0]]; _, ia, ib = np.intersect1d(ka, kb, return_indices=True)
    if not len(ia): return []
    m = 1 << 20; x = EA[ia, 0].astype(np.int64) * m + EB[ib, 1]; y = EA[ia, 1].astype(np.int64) * m + EB[ib, 0]; u, inv = np.unique(np.concatenate([x, y]), return_inverse=True); k = len(ia); _, lab = connected_components(coo_matrix((np.ones(k), (inv[:k], inv[k:])), (len(u), len(u))), directed=False); L = np.bincount(lab[inv[:k]], np.linalg.norm(V[gA[EA[ia, 0]]] - V[gA[EA[ia, 1]]], axis=1)); return [(L[i], u[lab == i] // m, u[lab == i] % m) for i in np.argsort(-L)]

def sew(V, A, B, pa, pb):
    """B를 A에 길 하나로 꿰맨다"""
    if len(np.unique(pa)) < len(pa) or len(np.unique(pb)) < len(pb): return None
    mp = np.full(len(B.g), -1); mp[pb] = pa; new = mp < 0; mp[new] = len(A.g) + np.arange(new.sum()); return make(V, np.concatenate([A.f, B.f]), np.concatenate([A.T, mp[B.T]]), np.concatenate([A.g, B.g[new]]))

def zipup(V, A):
    """조각 안에 남은 칼집을 닫아 본다"""
    for _ in range(12):
        n = 1 << 32; k = A.g[A.E[:, 0]].astype(np.int64) * n + A.g[A.E[:, 1]]; r = A.g[A.E[:, 1]].astype(np.int64) * n + A.g[A.E[:, 0]]; _, i, j = np.intersect1d(k, r, return_indices=True)
        if not len(i): return A
        a, b, c, d = A.E[i, 0], A.E[i, 1], A.E[j, 0], A.E[j, 1]; pairs = {(int(p), int(q)) for p, q in zip(b, c) if p != q} | {(int(p), int(q)) for p, q in zip(a, d) if p != q}; done = False; touch = {int(p) for p, q in zip(b, c) if p == q} | {int(p) for p, q in zip(a, d) if p == q}
        if not touch: return A
        mp = np.arange(len(A.g)); [mp.__setitem__(max(p, q), min(p, q)) for p, q in pairs]; mp = mp[mp]; u, inv = np.unique(mp, return_inverse=True); T = inv[A.T]
        if ((T[:, 0] == T[:, 1]) | (T[:, 1] == T[:, 2]) | (T[:, 0] == T[:, 2])).any(): return A
        e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); 
        if len(np.unique(e, axis=0)) < len(e) or len(u) - len(np.unique(np.sort(e, 1), axis=0)) + len(T) != 1: return A
        C = make(V, A.f, T, A.g[u]); 
        if C is None: return A
        A = C
    return A

def merge(V, F, ix, uv=None, maxf=2600):
    """V: 꼭짓점, F: 삼각형, ix: xatlas가 나눈 삼각형 색인(조각마다 점이 따로) → 조각 목록"""
    V = np.asarray(V, float); _, lab = connected_components(coo_matrix((np.ones(len(ix) * 2), (np.concatenate([ix[:, 0], ix[:, 1]]), np.concatenate([ix[:, 1], ix[:, 2]]))), (ix.max() + 1,) * 2), directed=False); fl = lab[ix[:, 0]]; CH = {}; nid = 0
    for i in np.unique(fl):
        f = np.nonzero(fl == i)[0]; g0, T = np.unique(ix[f], return_inverse=True); T = T.reshape(-1, 3); g = np.zeros(len(g0), np.int64); g[T.ravel()] = F[f].ravel(); c = make(V, f, T, g)
        if c is None: c = make(V, f, T, g, uv[g0].astype(float)) or make(V, f, T, g, uv[g0].astype(float) * [1, -1])
        if c is None: # 그래도 안 되면 원래 전개를 그대로
            c = Chart(); c.f, c.T, c.g, c.uv, c.E = f, T, g, fit(V[g], T, uv[g0].astype(float)), border(T, len(g)); c.per = 1; c.fail = set(); c.nb = set()
        CH[nid] = c; nid += 1
    own = {}
    for k, c in CH.items():
        for a, b in c.g[c.E]: own[(int(a), int(b))] = k
    for (a, b), k in own.items():
        j = own.get((b, a))
        if j is not None and j != k: CH[k].nb.add(j)
    Q = []; par = {}
    def push(i, j):
        A, B = CH[i], CH[j]; P = paths(V, A.E, A.g, B.E, B.g)
        if P: heapq.heappush(Q, (-P[0][0] / min(A.per, B.per), i, j))
    for i in list(CH):
        for j in CH[i].nb:
            if i < j: push(i, j)
    while Q:
        _, i, j = heapq.heappop(Q)
        if i not in CH or j not in CH: continue
        A, B = CH[i], CH[j]
        if len(A.f) < len(B.f): A, B = B, A
        if len(A.f) + len(B.f) > maxf or j in CH[i].fail: continue
        C = None
        for L, pa, pb in paths(V, A.E, A.g, B.E, B.g)[:1]: C = sew(V, A, B, pa, pb)
        if C is None: CH[i].fail.add(j); CH[j].fail.add(i); continue
        C.nb = (A.nb | B.nb) - {i, j}; C.fail = (A.fail | B.fail) - {i, j}; k = nid; nid += 1; del CH[i], CH[j]; CH[k] = C
        C.nb = {x for x in C.nb if x in CH}; C.fail = {x for x in C.fail if x in CH}
        for x in C.nb: CH[x].nb -= {i, j}; CH[x].nb.add(k)
        for x in C.fail: CH[x].fail -= {i, j}; CH[x].fail.add(k)
        for x in C.nb - C.fail: push(k, x) if k < x else push(x, k)
    return [zipup(V, c) for c in CH.values()]

def pack(charts, S, pad, work):
    """조각 목록 → 조각마다 0..1 uv. 돌려서 넣기까지 pack.cpp가 정한다"""
    import subprocess, struct, pathlib, cv2
    here = pathlib.Path(__file__).resolve().parent; exe = pathlib.Path(work) / 'pack'; src = here / 'pack.cpp'
    if not exe.exists() or exe.stat().st_mtime < src.stat().st_mtime: subprocess.check_call(['g++', '-O3', '-march=native', '-fopenmp', '-w', str(src), '-o', str(exe)])
    Q = []
    with open(pathlib.Path(work) / 'pack.in', 'wb') as f:
        f.write(struct.pack('iii', S, pad, len(charts)))
        for uv, T in charts:
            a = np.radians(cv2.minAreaRect(uv.astype(np.float32))[2]); c, s = np.cos(a), np.sin(a); q = uv @ np.array([[c, -s], [s, c]]); q = q - q.min(0); Q.append(q); f.write(struct.pack('ii', len(q), len(T)) + q.astype(np.float32).tobytes() + T.astype(np.int32).tobytes())
    subprocess.check_call([str(exe), str(pathlib.Path(work) / 'pack.in'), str(pathlib.Path(work) / 'pack.out')]); raw = open(pathlib.Path(work) / 'pack.out', 'rb').read(); s = struct.unpack('f', raw[:4])[0]; pl = np.frombuffer(raw, np.int32, len(Q) * 3, 4).reshape(-1, 3); out = []
    for q, (r, x, y) in zip(Q, pl):
        w, h = q.max(0) * s; u, v = q[:, 0] * s, q[:, 1] * s; p = [(u, v), (h - v, u), (w - u, h - v), (v, w - u)][r]; out.append(np.stack([p[0] + x, p[1] + y], 1) / S)
    return out
