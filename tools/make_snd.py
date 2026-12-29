"""「악마를 삼킨 자」 소리 생성기. 녹음 자료 없이 전부 합성한다.
  python3 tools/make_snd.py sfx            효과음 → snd/sfx.mp3 (모노 모음) + snd/sfxw.mp3 (스테레오 큰 소리 모음) + snd/table.json
  python3 tools/make_snd.py wav 이름..       /tmp/audio/wav/<이름>.wav 로만 저장(점검용)
모음 파일 맨 앞에는 0.05초 자리에 동기 신호(짧은 펄스)가 있고, audio.js가 디코드 뒤 그 위치를 찾아 MP3 인코더 지연을 보정한다.
배경음악은 tools/make_bgm.py가 만든다. 반복 소리는 주기적으로 이어지게 만든 뒤 앞뒤에 여유분을 덧대므로, 지연이 얼마든 loopStart/loopEnd 길이만 맞으면 딱 이어진다."""
import os, sys, json, subprocess, time, zlib
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
from scipy import signal as sg, fft as sf, ndimage as nd
SR = 44100; TAU = 2 * np.pi
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'snd')

# ═════════ 도구 ═════════
class R:                                                     # 소리마다 고정된 난수
    g = np.random.default_rng(0)
def seed(s): R.g = np.random.default_rng(zlib.crc32(s.encode()))
def U(a, b=None): return float(R.g.uniform(a, b)) if b is not None else float(R.g.uniform(0, a))
def T(d): return np.arange(int(d * SR)) / SR
def noise(d): return R.g.standard_normal(int(d * SR) if isinstance(d, float) else d)
def seg(t, *pts): return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])
def xseg(t, *pts): return np.exp(np.interp(t, [p[0] for p in pts], [np.log(p[1]) for p in pts]))      # 로그 보간(주파수용)
def ad(t, a, d, p=1.): return np.minimum(t / max(a, 1e-5), 1) ** p * np.exp(-np.maximum(t - a, 0) / d)
def hump(t, c, wl, wr): return np.exp(-((t - c) / np.where(t < c, wl, wr)) ** 2)
def osc(f, d=None, ph=0.):
    f = np.broadcast_to(f, (int(d * SR),)) if d is not None else f; return np.sin(TAU * (np.cumsum(f) / SR + ph))
def saw(f, ph=0.):
    """안티앨리어싱 톱니파(polyBLEP). f: 배열"""
    dt = f / SR; p = (np.cumsum(dt) + ph) % 1; y = 2 * p - 1; a = p < dt; b = p > 1 - dt
    y = y - np.where(a, 2 * p / dt - (p / dt) ** 2 - 1, 0); q = (p - 1) / dt; return y - np.where(b, q * q + 2 * q + 1, 0)
def filt(x, kind, f, o=2): return sg.sosfilt(sg.butter(o, np.array(f) / (SR / 2) if kind != 'band' else [f[0] / (SR / 2), min(f[1] / (SR / 2), .98)], kind, output='sos'), x, axis=-1)
def lp(x, f, o=2): return filt(x, 'low', f, o)
def hp(x, f, o=2): return filt(x, 'high', f, o)
def bp(x, a, b, o=2): return filt(x, 'band', (a, b), o)
def sat(x, k=2.): return np.tanh(x * k) / np.tanh(k)
def norm(x, p=1.): return x * (p / (np.abs(x).max() + 1e-9))
def shape(x, fn, nf=1024, circ=False):
    """시간-주파수 그림 fn(t[:,1], f[1,:]) 대로 소리를 깎는다 (STFT)"""
    h = nf // 4; n = len(x); pad = nf
    if circ: assert n % h == 0; y = np.concatenate([x[-pad:], x, x[:pad]])
    else: y = np.concatenate([np.zeros(pad), x, np.zeros(pad + (-n) % h)])
    w = np.hanning(nf + 1)[:-1]; F = np.lib.stride_tricks.sliding_window_view(y, nf)[::h] * w; m = len(F) // 4 * 4; F = F[:m]
    t = (np.arange(m) * h + nf / 2 - pad) / SR
    t = t % (n / SR) if circ else np.maximum(t, 0)
    f = np.maximum(sf.rfftfreq(nf, 1 / SR), 1)[None, :]; Z = sf.irfft(sf.rfft(F, axis=1) * fn(t[:, None], f), axis=1) * w; o = np.zeros(m * h + nf)
    for k in range(4): s = Z[k::4].reshape(-1); o[k * h:k * h + len(s)] += s
    return o[pad:pad + n] / 1.5
def lobe(f, c, w): return np.exp(-(np.log2(f / c) / w) ** 2)                                                # 옥타브 폭 언덕 모양
def paint(d, fn, nf=1024, circ=False): return shape(noise(d), fn, nf, circ)
def modal(d, f, a, dec, ph=None, jit=0.):
    f, a, dec = (np.atleast_1d(np.asarray(v, float)) for v in (f, a, dec)); n = max(len(f), len(a), len(dec)); f, a, dec = (np.broadcast_to(v, n) for v in (f, a, dec)); t = T(d); y = np.zeros(len(t)); p = R.g.uniform(0, TAU, n) if ph is None else np.full(n, ph)
    for i in range(n):
        if f[i] < SR * .47: y += a[i] * np.exp(-t / dec[i]) * np.sin(TAU * f[i] * t + p[i])
    return y
def put(b, x, t0, g=1.):
    i = int(t0 * SR); n = min(len(x), len(b) - i)
    if n > 0: b[i:i + n] += x[:n] * g
    return b
def grains(d, times, make, gain=lambda t: 1.):
    b = np.zeros(int(d * SR))
    for t in times: put(b, make(t), t, gain(t))
    return b
def poisson(d, dens):
    """dens(t) 개/초 로 흩어진 시각"""
    t = np.arange(0, d, .002); return [float(x + U(.002)) for x in t[R.g.random(len(t)) < dens(t) * .002]]
def click(d=.004, f=6000): t = T(d); return R.g.standard_normal(len(t)) * np.exp(-t / (d * .22))
def thump(d, f0, f1, tau, dec, k=2.): t = T(d); return sat(np.sin(TAU * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau)))) * ad(t, .0012, dec), k)
_ir = {}
def ir(kind, ch=1):
    """돌방 잔향 충격응답: 초기 반사 + 고역이 먼저 죽는 확산 꼬리"""
    if (kind, ch, SR) in _ir: return _ir[kind, ch, SR]
    rt, size, br, pre = dict(room=(.45, .012, 7000, .002), stone=(1.1, .022, 6000, .006), hall=(2.6, .040, 5200, .014), cath=(5.0, .06, 4200, .025), pit=(1.8, .03, 2400, .01))[kind]; keep = R.g; R.g = np.random.default_rng(zlib.crc32(kind.encode())); out = []
    for c in range(ch):
        d = rt * 1.15; t = T(d); x = np.zeros(len(t))
        for lo, hi, k in ((60, 250, 1.12), (250, 900, 1.), (900, 2500, .8), (2500, 6000, .52), (6000, 14000, .28)): x += bp(R.g.standard_normal(len(t)), lo, hi, 2) * np.exp(-6.9 * t / (rt * k)) * (.9 if hi < 900 else .7)
        x = lp(x, br, 1) * np.minimum(t / size, 1); e = np.zeros(len(t))
        for i in range(9): e[int((pre + size * R.g.uniform(.15, 1.6) * (1 + i * .22)) * SR)] += R.g.choice([-1, 1]) * .75 ** i
        x = x / np.sqrt((x ** 2).sum()) + lp(e, 5000, 1) * .5; out.append(np.concatenate([np.zeros(int(pre * SR)), x]))
    R.g = keep; r = np.array(out) if ch > 1 else out[0]; _ir[kind, ch, SR] = r; return r
def verb(x, kind='stone', wet=.25, ext=None, ch=1):
    """잔향 섞기. ch=2면 스테레오로"""
    k = ir(kind, ch); x2 = x if x.ndim == k.ndim else np.stack([x, x]) if ch == 2 else x; L = x.shape[-1] + int((ext if ext is not None else k.shape[-1] / SR) * SR); y = sg.fftconvolve(x2, k, axes=-1)[..., :L]; y = y[..., :L]
    o = np.zeros(y.shape[:-1] + (L,)); o[..., :y.shape[-1]] = y * wet; o[..., :x.shape[-1]] += x2; return o
VOW = dict(ah=((730, 90, 1), (1150, 110, .5), (2600, 160, .22), (3500, 250, .12)), oh=((480, 80, 1), (820, 90, .45), (2500, 160, .10), (3300, 250, .06)), oo=((320, 60, 1), (700, 80, .25), (2400, 200, .04), (3300, 250, .03)), aw=((590, 80, 1), (880, 100, .6), (2500, 160, .14), (3400, 250, .08)), ee=((290, 60, 1), (2200, 160, .35), (3000, 200, .25), (3700, 250, .12)), rr=((420, 140, 1), (1050, 200, .7), (1750, 300, .45), (2900, 500, .25)))
def form(f, v, s=1., floor=.0): return sum(a / np.sqrt(1 + ((f - c * s) / (b * s * .75)) ** 2) for c, b, a in VOW[v]) + floor
def morph(v0, v1, k, s=1., floor=0.):
    """k(t): 0→1 로 모음이 바뀐다"""
    return lambda t, f: form(f, v0, s, floor) * (1 - k(t)) + form(f, v1, s, floor) * k(t)
def slow(n, hz):
    """느린 무작위 흔들림(대역 약 hz). 낮은 속도로 만들어 늘린다"""
    m = int(n / SR * hz * 8) + 12; x = nd.gaussian_filter1d(R.g.standard_normal(m), 2.)[4:-4]; x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x); return x / (x.std() + 1e-9)
def growl(f0, rough=.6, breath=.35, jit=.03, sub=.5):
    """성대: 톱니 + 반음 아래 배음(거친 떨림) + 숨소리"""
    n = len(f0); f = f0 * (1 + jit * slow(n, 35) + jit * .6 * slow(n, 9)); s = saw(f); ph = np.cumsum(f) / SR; am = 1 + rough * (np.sin(TAU * ph / 2) * .7 + np.sin(TAU * ph / 3 + 1) * .5) + rough * .4 * slow(n, 60); nz = R.g.standard_normal(n) * (.4 + .6 * (np.sin(TAU * ph) > 0)); return (s + sub * np.sin(TAU * ph / 2)) * am + nz * breath
def dirt(d, dens, lo=300, hi=2400, dec=(.004, .02), g=lambda t: 1.):
    """흙·잔돌 알갱이"""
    def mk(t): w = U(*dec); f = np.exp(U(np.log(lo), np.log(hi))); u = T(w * 5); return .55 * (np.sin(TAU * f * u * (1 - .15 * u / (w * 5)) + U(6)) + .5 * R.g.standard_normal(len(u))) * np.exp(-u / w) * U(.35, 1) ** 1.6
    return grains(d, poisson(d, dens), mk, g)
def clink(f, d=.2, br=1., n=5):
    """작은 쇳소리"""
    r = np.array([1, 2.32, 4.25, 5.1, 6.63, 8.9])[:n] * R.g.uniform(.97, 1.03, n); return modal(d, f * r, br ** np.arange(n) * R.g.uniform(.4, 1, n), d * .35 / (1 + np.arange(n) * .55))
def lub(f0, f1, dec, wet=1.):
    """심장이 한 번 조이는 소리: 부드럽게 솟는 저음 + 찌그러진 윗배음(폰 스피커용) + 젖은 근육"""
    t = T(.62); tau = .038; ph = TAU * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))); x = np.tanh(3.2 * np.sin(ph) + .7) * ad(t, .007, dec); x -= lp(x, 18, 1)
    x += .55 * np.tanh(2.6 * np.sin(2.31 * ph + .5)) * ad(t, .005, dec * .5) + .22 * np.sin(4.9 * ph) * ad(t, .004, dec * .28)
    n = len(t); x += 1.5 * bp(R.g.standard_normal(n), 170, 820, 1) * ad(t, .006, .034) + 1.5 * wet * squelch(.62, 240, 1500, 42)[:n] * ad(t, .016, .055); return x
def beat(vel=1., gap=.31, wet=1.):
    """두근: 크고 낮은 첫 박 + 조금 높고 짧은 둘째 박"""
    b = np.zeros(int((gap + .62) * SR)); put(b, lub(98, 41, .125, wet), 0, 1.); put(b, lub(122, 52, .085, wet), gap, .70); return lp(sat(b * .62, 1.9), 2300, 1) * vel
WV = dict(a=(820, 1420, 2750, 3900), e=(560, 2050, 2850, 4000), i=(390, 2500, 3250, 4200), o=(580, 1050, 2600, 3700), u=(430, 1250, 2500, 3600))
def whisp(d, n, s=1.):
    """뜻 없는 속삭임: 음절 n개. 숨을 모음 포먼트로 깎고 앞에 ㅅ·ㅎ·ㅋ 같은 마찰을 붙인다"""
    e = np.cumsum(np.concatenate([[0], R.g.uniform(.7, 1.35, n)])); e = .02 + e / e[-1] * (d - .10); V = []; C = []; K = [[], [], [], []]; tk = []; last = ''
    for i in range(n):
        a, b = e[i], e[i + 1]; w = b - a; v = R.g.choice([q for q in WV if q != last]); last = v; c = R.g.choice(['s', 'sh', 'h', 'k', 'th']); g = U(.65, 1.) * (1 - .25 * i / n); cl = w * U(.28, .42)
        V.append((a + cl + w * .20, w * .20, w * .30, g)); C.append((c, a + cl * .55, cl * .42, g)); tk += [a + cl, b - w * .12]; [K[q].extend([WV[v][q] * U(.93, 1.07)] * 2) for q in range(4)]
    def fn(t, f):
        q = t[:, 0]; F = [np.interp(q, tk, k)[:, None] * s for k in K]; av = sum(g * hump(t, c, l, r) for c, l, r, g in V); y = av * sum(A / (1 + ((f - c) / (B * s)) ** 2) for c, A, B in zip(F, (.30, 1., .75, .5), (110, 170, 230, 320)))
        for c, m, w, g in C:
            h = g * hump(t, m, w, w * .8); y = y + h * {'s': 1.0 * lobe(f, 5600, .38), 'sh': 1.1 * lobe(f, 3100, .42), 'h': .55 * lobe(f, 1700, .9), 'th': .55 * lobe(f, 4200, .8), 'k': 1.3 * lobe(f, 2100, .45) * hump(t, m + w * .5, .010, .022)}[c]
        return y
    return norm(paint(d, fn, 512))
def tail(x, s): n = min(int(s * SR), x.shape[-1]); x = x.copy(); x[..., -n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; return x          # 부드러운 끝맺음
def bone(f=None): f = f or np.exp(U(np.log(700), np.log(1900))); d = U(.05, .09); return modal(d, f * np.array([1, 1.62, 2.41, 3.6]) * R.g.uniform(.96, 1.05, 4), [1, .7, .5, .3], [d * .22, d * .16, d * .11, d * .07]) + put(np.zeros(int(d * SR)), click(.003), 0, .7)
def squelch(d, lo=500, hi=2600, rate=70):
    """젖은 살 소리: 톡톡 튀는 진폭의 대역 잡음"""
    n = int(d * SR); a = np.maximum(slow(n, rate), 0) ** 1.6; return bp(R.g.standard_normal(n), lo, hi, 1) * a
def choir(notes, d, vow='ah', v1=None, voices=4, atk=.15, rel=.4, breath=.05):
    t = T(d); y = np.zeros(len(t))
    for f in notes:
        for _ in range(voices): vib = 1 + .006 * np.sin(TAU * U(4.6, 5.8) * t + U(6)) * np.minimum(t / .4, 1) + .0025 * slow(len(t), 6); y += saw(f * 2 ** (U(-9, 9) / 1200) * vib, U(1)) * np.clip((t - U(.05)) / atk, 0, 1)
    y = y / (len(notes) * voices) ** .5 + R.g.standard_normal(len(t)) * breath; return shape(y, morph(vow, v1 or vow, lambda q: np.clip(q / d, 0, 1), 1.05)) * np.clip((d - t) / rel, 0, 1)

# ── 크기 재기 ──
def kfilt(x):
    def bq(kind, fc, Q, G=0):
        A = 10 ** (G / 40); w = TAU * fc / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        if kind == 'hs': b = [A * ((A + 1) + (A - 1) * c + 2 * A ** .5 * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * A ** .5 * al)]; a = [(A + 1) - (A - 1) * c + 2 * A ** .5 * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * A ** .5 * al]
        else: b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
        return np.array(b) / a[0], np.array(a) / a[0]
    for q in (('hs', 1681.97, .7072, 4.), ('hp', 38.135, .5003)): x = sg.lfilter(*bq(*q), x, axis=-1)
    return x
def loud(x, win=.12, phone=.5):
    """귀에 들리는 크기(dB): K가중 120 ms 최대. 폰 스피커(250 Hz 위)만 남긴 값과 절반씩 평균"""
    x = np.atleast_2d(x); n = int(win * SR); x = np.pad(x, ((0, 0), (0, n)))
    def m(y): p = (y ** 2).sum(0); c = np.concatenate([[0], np.cumsum(p)]); return -.69 + 10 * np.log10((c[n:] - c[:-n]).max() / n + 1e-12)
    k = kfilt(x); return (1 - phone) * m(k) + phone * m(hp(k, 250, 2))
def limit(x, ceil=.89, look=.0015, rel=.06):
    """앞을 보는 리미터(피크만 눌러 왜곡 없이)"""
    e = np.abs(np.atleast_2d(x)).max(0); n = int(look * SR) * 2 + 1; g = np.minimum(1, ceil / (nd.maximum_filter1d(e, n) + 1e-9)); a = np.exp(-1 / (rel * SR)); r = 1 - g; k = int(rel * 4 * SR); w = np.exp(-np.arange(k) / (rel * SR))
    if r.max() > 0:                                             # 지수 감쇠 최대값: 블록으로 근사
        b = 32; m = -(-len(r) // b); q = np.pad(r, (0, m * b - len(r))).reshape(m, b).max(1); ab = a ** b
        for i in range(1, m): q[i] = max(q[i], q[i - 1] * ab)
        r = np.maximum(np.interp(np.arange(len(r)), np.arange(m) * b + b / 2, q), r)
    g = nd.uniform_filter1d(1 - r, max(3, n // 2)); return np.clip(x * g, -ceil, ceil)
def balance(x, share):
    """260 Hz 아래 에너지 비율을 share 이하로. 깎은 저음은 배음으로 바꿔 폰 스피커에서도 '무게'가 들리게"""
    so = sg.butter(4, 260 / (SR / 2), output='sos'); lo = sg.sosfiltfilt(so, x, axis=-1); hi = x - lo; a, b = (lo ** 2).sum(), (hi ** 2).sum()
    if a <= share * (a + b): return x
    k = np.sqrt(share / (1 - share) * b / a); p = np.abs(lo).max() + 1e-9; ex = bp(np.tanh(lo / p * 4) + .5 * np.abs(np.tanh(lo / p * 3)), 260, 1000, 1) * p; return hi + lo * k + ex * min(.40, (1 - k) * .5)
def attack(x, amt):
    """타격 첫 순간을 세우고 꼬리를 정리"""
    e = np.abs(np.atleast_2d(x)).max(0); f = nd.gaussian_filter1d(e, .0018 * SR); s = sg.lfilter([1 - np.exp(-1 / (.045 * SR))], [1, -np.exp(-1 / (.045 * SR))], e) + e.max() * .02; return x * np.clip((f + e.max() * .02) / s, .4, 3.2) ** amt
def master(x, L, peak=.89, start=True, share=None, amt=0):
    """앞 무음 자르기 → 목표 크기 → 리미터 → 끝 페이드"""
    if share: x = balance(x, share)
    if amt: x = attack(x, amt)
    e = np.abs(np.atleast_2d(x)).max(0); th = e.max() * .006
    if start: i = max(0, int(np.argmax(e > th)) - 8); x = x[..., i:]; e = e[i:]
    j = len(e) - int(np.argmax(e[::-1] > e.max() * .0016)); x = x[..., :j].copy(); n = min(int(.03 * SR), j // 4); x[..., -n:] *= np.linspace(1, 0, n) ** 1.5; x[..., :12] *= np.linspace(0, 1, 12)
    for _ in range(4): x = limit(x * 10 ** ((L - loud(x)) / 20), peak)
    return x

# ═════════ 효과음 ═════════ 각 함수는 변주 번호 v를 받아 파형을 돌려준다
def whoosh(d, pk, c0, c1, c2, w=.75, wl=.35, wr=.45, air=.25, low=.0, flut=0.):
    """칼바람: 중심 주파수가 c0→c1(최고점)→c2로 휘는 좁은 잡음 + 위쪽 공기 소리"""
    def fn(t, f):
        c = xseg(t[:, 0], (0, c0), (pk, c1), (d, c2))[:, None]; a = hump(t, pk, pk * wl * 1.6, (d - pk) * wr); return a * (lobe(f, c, w) * (f / 1000) ** -.35 + air * lobe(f, c * 3.6, .8) * hump(t, pk * 1.05, pk * .5, (d - pk) * .3) + low * lobe(f, 170, .9))
    y = paint(d, fn); t = T(d)[:len(y)]; return y * (1 + flut * slow(len(y), 45)) if flut else y
def s_swing(v):
    d = .27; y = norm(whoosh(d, .072, 620, [2300, 2700, 2050][v], 900, .62, air=.34)); put(y, modal(.2, np.array([2870, 4310, 5790, 7600]) * [1, 1.06, .95][v], [1, .8, .6, .35], [.07, .05, .04, .03]), .058, .018); return y
def s_swing2(v): d = .32; y = norm(whoosh(d, .088, 420, [1700, 1450, 1900][v], 520, .68, air=.26, low=.25)); put(y, modal(.24, np.array([2110, 3370, 5020, 6900]) * [1, .94, 1.07][v], [1, .8, .5, .3], [.09, .07, .05, .03]), .07, .02); return y
def s_heavy(v):
    d = .50; y = norm(whoosh(d, .135, 170, [820, 700][v], 190, .85, wl=.42, air=.22, low=.9)); y += .35 * norm(paint(d, lambda t, f: hump(t, .15, .07, .12) * lobe(f, 95, .5))); put(y, modal(.4, np.array([920, 1510, 2480, 3650, 5200]) * [1, 1.05][v], [.6, 1, .8, .5, .3], [.16, .13, .1, .07, .05]), .12, .035); return sat(y, 1.4)
def flesh(d, f0, f1, wet, crunch, cut=.6, metal=.0, tail=.05):
    """살 타격: 짧은 충격 + 몸통 울림 + 젖은 찢김 + 뼈 으깨짐"""
    b = np.zeros(int(d * SR)); put(b, click(.006) , 0, 1.); put(b, thump(min(d, .22), f0, f1, .014, tail * .8, 1.6), 0, .85); put(b, thump(.12, f0 * 2.3, f1 * 2.6, .01, .02, 1.5), 0, .5); t = T(d); put(b, bp(noise(d), 200, 1100, 1) * ad(t, .001, .024), 0, 1.5)
    put(b, squelch(d, 500, 2900, 210) * ad(t, .003, .042), .006, wet); put(b, bp(noise(d), 2200, 8200, 1) * ad(t, .0008, .018), 0, cut * 1.25)
    for i in range(crunch): put(b, bone(U(480, 1200)) , .002 + U(.045), .28 * U(.5, 1))
    if metal: put(b, modal(d, np.array([3150, 4720, 6240, 8800]) * U(.95, 1.05), [1, .8, .6, .4], [.05, .04, .03, .02]), 0, metal)
    return sat(b, 1.7)
def s_hit(v): return flesh(.26, [165, 150, 180][v], 74, 1.7, 1, .55, .05)
def s_hit2(v): return flesh(.24, [205, 225, 190][v], 96, 1.25, 0, 1.15, .13, .036)
def s_hitHeavy(v): b = flesh(.42, 150, [50, 46][v], 1.9, 4, .7, .06, .10); put(b, thump(.4, 95, 40, .04, .12, 2), 0, .8); put(b, dirt(.3, lambda t: 160 * np.exp(-t / .06), 300, 1600), .015, .25); return verb(sat(b, 1.5), 'room', .22, .3)
def s_hitBone(v):
    b = np.zeros(int(.34 * SR)); put(b, click(.004), 0, .9); put(b, thump(.1, 260, 130, .012, .028), 0, .7)
    for i in range(7): put(b, bone(U(620, 2100)), 0 if i < 2 else abs(R.g.normal(.02, .045)) + .004 * i, U(.35, 1) * (1 if i < 2 else .7))
    put(b, bp(noise(.05), 1500, 6000) * ad(T(.05), .0006, .009), 0, .5); return sat(b, 1.4)
def s_crit(v):
    b = np.zeros(int(.75 * SR)); put(b, flesh(.32, 230, 62, 1.6, 3, 1.1, 0, .09), 0, 1.); put(b, thump(.4, 170, 38, .05, .13, 2.5), 0, .8); m = np.array([1870, 2690, 3420, 4510, 5630, 7010, 8840, 10900]) * [1, 1.08][v]
    put(b, modal(.7, m, [.5, .9, 1, .9, .8, .6, .5, .3], [.24, .22, .19, .17, .13, .1, .07, .05]), 0, .13); put(b, paint(.25, lambda t, f: lobe(f, xseg(t, (0, 9000), (.2, 2500)), .6) * ad(t, .002, .05)), 0, .8); return verb(sat(b, 1.5), 'room', .3, .3)
def s_slam(v):
    d = 1.25; b = np.zeros(int(d * SR)); put(b, click(.012, 4000), 0, 1.6); put(b, thump(.8, 165, 38, .040, .14, 2.2), 0, 1.); put(b, thump(.35, 340, 130, .02, .05, 2), 0, .8); put(b, bp(noise(.3), 220, 1300, 1) * ad(T(.3), .001, .04), 0, 1.6); put(b, paint(.7, lambda t, f: ad(t, .001, .10) * (1 / (1 + (f / xseg(t, (0, 5200), (.12, 900), (.6, 240))) ** 3)) * (f / 200) ** -.3), 0, 1.7)
    put(b, dirt(1.1, lambda t: 480 * np.exp(-t / .18) + 60 * np.exp(-t / .45), 260, 2600, (.003, .018), lambda t: np.exp(-t / .38)), .03, .55); return verb(sat(b, 1.8), 'stone', .26, .5)
def s_dash(v): d = .48; y = norm(whoosh(d, .085, 240, 1150, 260, .95, wr=.5, air=.4, low=.6, flut=.18)); put(y, thump(.16, 130, 60, .03, .045), .0, .35); put(y, norm(bp(noise(.3), 300, 1400) * np.maximum(slow(int(.3 * SR), 38), 0) * ad(T(.3), .03, .09)), .05, .3); return sat(y, 1.6)
def s_whirl(v):
    """세 번 휘두르면 한 바퀴 도는 1.152초 주기 (circ)"""
    n = 256 * 198; L = n / SR; k = L / 3
    def fn(t, f):
        y = 0
        for i in range(3):
            q = ((t - k * (i + .5) + L / 2) % L) - L / 2; c = 520 * np.exp(-(q / .09) ** 2) * (1 + .12 * (i - 1)) + 230; y = y + np.exp(-(q / .085) ** 2) * (lobe(f, c, .8) + .3 * lobe(f, c * 4.2, .8) + .5 * lobe(f, 120, .7))
        return y + .16 * lobe(f, 340, 1.3)
    return norm(shape(noise(n), fn, 1024, True))
def s_leap(v): d = .55; y = norm(whoosh(d, .16, 210, 1300, 1900, .8, wl=.5, wr=.5, air=.35, low=.5, flut=.3)); put(y, dirt(.2, lambda t: 220 * np.exp(-t / .04), 250, 1300), 0, .5); put(y, thump(.15, 120, 60, .02, .04), 0, .55); return y
def s_sword(v):
    d = 1.5; b = np.zeros(int(d * SR)); put(b, click(.006), 0, 1.); put(b, thump(.6, 175, 42, .04, .15, 3), 0, 1.); m = np.array([233, 391, 612, 874, 1190, 1622, 2170, 2834, 3610, 4720, 6100, 7900]); put(b, modal(1.4, m * U(.98, 1.02), [.5, .7, .9, 1, .9, .8, .7, .6, .5, .35, .25, .15], .62 / (1 + np.arange(12) * .18)), 0, .16)
    put(b, paint(.4, lambda t, f: ad(t, .001, .06) * lobe(f, xseg(t, (0, 5200), (.3, 1100)), .8)), 0, 1.1); put(b, dirt(.8, lambda t: 260 * np.exp(-t / .15), 300, 2200, (.003, .015), lambda t: np.exp(-t / .25)), .03, .4); return verb(sat(b, 1.6), 'stone', .28, .5)
def s_boltFire(v):
    d = .58; t = T(d); y = paint(d, lambda t, f: (ad(t, .012, .13) * lobe(f, xseg(t, (0, 900), (.05, 1500), (d, 260)), 1.05) + .5 * ad(t, .004, .03) * lobe(f, 3200, .9)) * (f / 600) ** -.25); y = norm(y * (1 + .5 * slow(len(t), 55))); put(y, thump(.25, [210, 185][v], 80, .05, .07), 0, .5)
    put(y, grains(d, poisson(d, lambda t: 260 * np.exp(-t / .16)), lambda q: bp(noise(.006), 1500, 7000) * np.exp(-T(.006) / .0012) * U(.2, 1) * np.exp(-q / .2)), 0, .38); return sat(y, 1.7)
def glass(f, d): return modal(d, f * np.array([1, 2.756, 5.404, 8.93]) * R.g.uniform(.985, 1.015, 4), [1, .55, .3, .15], [d * .32, d * .2, d * .12, d * .08])
def s_boltIce(v):
    d = .55; y = norm(paint(d, lambda t, f: ad(t, .006, .07) * (lobe(f, xseg(t, (0, 4200), (d, 7500)), .7) + .5 * lobe(f, 900, .8)))) * .55; k = [1, 1.122][v]
    for i, r in enumerate((1, 1.19, 1.5, 1.89, 2.38)): put(y, glass(1480 * k * r * U(.99, 1.01), .4), .010 * i + U(.006), .22 / (1 + i * .15))
    put(y, click(.004), 0, .5); put(y, thump(.14, 300, 150, .02, .035), 0, .3); return y
def arcs(d, dens, lo=1200, tau=.0016):
    """전기 방전: 불규칙한 짧은 스파크의 다발"""
    return grains(d, poisson(d, dens), lambda t: (lambda u: hp(R.g.standard_normal(len(u)), lo, 1) * np.exp(-u / (tau * U(.4, 1.6))) * U(.15, 1) ** 1.5)(T(.012)))
def s_boltLight(v): d = .36; t = T(d); y = arcs(d, lambda t: 1300 * np.exp(-t / .08) + 40, 900) * np.exp(-t / .16); f = xseg(t, (0, 3800), (.03, 900), (d, [260, 310][v])) * (1 + .2 * slow(len(t), 300)); y = norm(y) + .55 * bp(sat(saw(f), 3), 500, 7000, 1) * ad(t, .001, .05) + .3 * saw(np.full(len(t), 118.)) * ad(t, .002, .07); put(y, click(.006), 0, 1.); return sat(y, 1.5)
def fire_bed(n, circ=True):
    a = 1 + .32 * np.sin(TAU * np.arange(n) / n * 7 + 1) * np.sin(TAU * np.arange(n) / n * 3) ; y = shape(noise(n), lambda t, f: lobe(f, 210, 1.3) + .35 * lobe(f, 900, 1.2) + .06 * lobe(f, 4200, 1.), 1024, circ); g = nd.gaussian_filter1d(R.g.standard_normal(n), SR / 60, mode='wrap'); return norm(y * a * (1 + .4 * g / g.std()))
def s_fire(v):
    n = 256 * 520; b = fire_bed(n); L = n / SR
    for t0 in poisson(L, lambda t: 26 + 0 * t):                                                       # 장작 튀는 소리(고리처럼 감아서)
        u = T(.03); g = bp(R.g.standard_normal(len(u)), U(700, 2000), 7500, 1) * np.exp(-u / U(.0008, .005)) * U(.1, 1) ** 2.4 * 1.5; i = (int(t0 * SR) + np.arange(len(g))) % n; b[i] += g
    return sat(b, 1.4)
def s_meteorFall(v):
    d = .95; t = T(d); y = paint(d, lambda t, f: (.10 + (t / d) ** 2.0) * (lobe(f, xseg(t, (0, 2600), (d, 420)), .7) + .7 * lobe(f, 150, 1.) * (t / d) + .16 * lobe(f, 5000, 1.) * (t / d) ** 2)); y = norm(y * (1 + .45 * slow(len(t), 40))); w = osc(xseg(t, (0, 1750), (d, 330)) * (1 + .01 * slow(len(t), 12))) * (.2 + t / d) * .16; return (y + w) * np.clip((d - t) / .05, 0, 1)
def blast(d, f0, f1, dec, bright=1., deb=1., sub=1.):
    b = np.zeros(int(d * SR)); put(b, click(.014), 0, 1.7 * bright); put(b, bp(noise(.4), 200, 1400, 1) * ad(T(.4), .001, dec * .22), 0, 1.5); put(b, thump(min(d, 1.4), f0, f1, .05, dec * .8, 2.4), 0, 1.05 * sub); put(b, thump(.4, f0 * 2.4, f1 * 3.1, .025, dec * .35, 2), 0, .6)
    put(b, paint(d * .95, lambda t, f: (ad(t, .0015, dec * .55) + .22 * np.exp(-t / (dec * 2.2))) / (1 + (f / xseg(t, (0, 7500 * bright), (dec * .5, 1500), (d, 180))) ** 2.6) * (f / 250) ** -.42), 0, 2.); put(b, dirt(d * .9, lambda t: 460 * np.exp(-t / (dec * 1.2)) * (t > .03), 220, 2300, (.003, .018), lambda t: np.exp(-t / (dec * 1.5))), 0, .4 * deb); return sat(b, 2.1)
def s_boom(v): return verb(blast(1.6, 185, [40, 46][v], .26), 'stone', .25, .5)
def s_zap(v):
    d = .55; t = T(d); y = np.zeros(len(t))
    for k in range(3): u = k * .055 + U(.01) * (k > 0); put(y, norm(arcs(.3, lambda q: 1900 * np.exp(-q / .035) + 120 * np.exp(-q / .12), [900, 700][v], .0018) * np.exp(-T(.3) / .14)), u, 1 - k * .22)
    f = xseg(t, (0, 5200), (.02, 1400), (.16, 420), (d, 180)) * (1 + .35 * slow(len(t), 220)); y += .5 * bp(sat(saw(f), 4), 350, 8000, 1) * ad(t, .0008, .085) * (1 + .6 * np.sign(np.sin(TAU * 97 * t))); put(y, thump(.2, 330, 90, .02, .05), 0, .6); put(y, click(.006), 0, 1.); return verb(sat(y, 1.5), 'room', .2, .25)
def s_thunder(v):
    d = 2.5; t = T(d); y = np.zeros(len(t)); put(y, norm(arcs(.45, lambda q: 2600 * np.exp(-q / .05) + 160 * np.exp(-q / .15), 500, .003)), 0, 1.1); put(y, click(.02), 0, 1.3); r = np.zeros(len(t)); e = 0
    for q in [0, .05, .11, .24, .38, .55, .8, 1.05]: r += np.interp(t - q, [-.012, 0, .09, .5, 1.2], [0, 1, .45, .1, 0]) * U(.5, 1) * np.exp(-q * .9)
    y += norm(shape(noise(d), lambda t, f: 1 / (1 + (f / xseg(t, (0, 2600), (.3, 700), (d, 200))) ** 2.4) * (f / 120) ** -.3)) * r * .9; put(y, thump(.8, 140, 42, .06, .22, 3), 0, .8); return verb(sat(y, 2.2), 'pit', .25, .3)
def s_nova(v):
    d = 1.15; y = norm(paint(d, lambda t, f: ad(t, .012, .16) * lobe(f, xseg(t, (0, 700), (.18, 3800), (d, 6500)), 1.) + .4 * ad(t, .004, .12) * lobe(f, 260, .9))); put(y, thump(.5, 190, 55, .05, .13), 0, .7); put(y, click(.006), 0, .8)
    for q in sorted(R.g.uniform(0, .5, 34) ** 1.4): put(y, glass(np.exp(U(np.log(1500), np.log(6200))), U(.12, .45)), q, .13 * U(.4, 1) * np.exp(-q * 2)); 
    return verb(y, 'stone', .3, .5)
def s_shatter(v):
    y = np.zeros(int(.95 * SR)); put(y, click(.008), 0, 1.3); put(y, bp(noise(.12), 1400, 9000, 1) * ad(T(.12), .0008, .022), 0, 1.1); put(y, thump(.16, 280, 120, .015, .035), 0, .7)
    for i in range(64): q = 0 if i < 7 else abs(R.g.normal(0, .17)); put(y, glass(np.exp(U(np.log(1300), np.log(7800))), U(.05, .26)), q, .22 * U(.2, 1) ** 1.4 * np.exp(-q * 3.2))
    return verb(y, 'room', .22, .3)
def s_freeze(v):
    d = .8; t = T(d); y = np.zeros(len(t)); put(y, grains(d, poisson(d, lambda t: 60 + 260 * np.exp(-((t - .22) / .16) ** 2)), lambda q: bp(noise(.01), 1800, 9000, 1) * np.exp(-T(.01) / U(.0006, .002)) * U(.2, 1) ** 1.5), 0, .8)
    for i in range(14): q = U(0, .32); put(y, glass(np.exp(U(np.log(1900), np.log(5600))) , U(.15, .4)), q, .10 * U(.4, 1))
    y += .5 * norm(paint(d, lambda t, f: ad(t, .02, .18) * lobe(f, xseg(t, (0, 2500), (.4, 6500), (d, 7000)), .55))); f = xseg(t, (0, 260), (.35, 900), (d, 1100)) * (1 + .06 * slow(len(t), 90)); y += .10 * bp(saw(f), 700, 5000, 1) * np.maximum(slow(len(t), 45), 0) * ad(t, .01, .16); put(y, thump(.2, 170, 80, .03, .06), 0, .5); return verb(y, 'room', .25, .3)
def s_blackhole(v):
    d = 2.3; t = T(d); g = np.minimum(t / .10, 1) * np.clip((d - t) / .25, 0, 1); f = xseg(t, (0, 92), (d, 41)); y = sat(np.sin(TAU * np.cumsum(f * (1 + .03 * np.sin(TAU * xseg(t, (0, 3), (d, 9)) * t))) / SR) * 1.4, 2) * .55 + .3 * bp(saw(f * 2.01) + saw(f * 1.497), 90, 900, 1)
    y += .75 * norm(paint(d, lambda t, f: (.4 + t / d) * (lobe(f, 2600 * np.exp(-((t * 2.3) % 1) * 2.2) + 180, .55) + .5 * lobe(f, 420, .8)))) * (1 + .4 * np.sin(TAU * xseg(t, (0, 2.3), (d, 9)) * t)); c = choir([73.4, 77.8, 110], d, 'oo', 'aw', 3, .5, .3); y += .28 * norm(c) * (.4 + .6 * t / d); return y * g * (.62 + .38 * t / d)
def s_supernova(v):
    x = blast(2.4, 230, 34, .42, 1.25, .7, 1.1); b = np.stack([x, x]); s = [norm(paint(2.4, lambda t, f: ad(t, .004, .45) * lobe(f, xseg(t, (0, 1600), (.5, 5200), (2.4, 3200)), .9))) for _ in (0, 1)]; b[:, :len(s[0])] += .42 * np.array(s)
    for i in range(40): q = abs(R.g.normal(0, .5)); g = glass(np.exp(U(np.log(900), np.log(5200))), U(.3, .9)); p = U(1); put(b[0], g, q, .08 * p * np.exp(-q)); put(b[1], g, q, .08 * (1 - p) * np.exp(-q))
    c = np.stack([norm(choir([146.8, 220, 293.7, 349.2], 2.3, 'ah', 'oh', 3, .02, 1.6)) for _ in (0, 1)]); b[:, :c.shape[1]] += .30 * c * np.exp(-T(2.3) / .9); return verb(sat(b, 1.3), 'hall', .28, 1.2, 2)
def s_knife(v): d = .24; y = norm(whoosh(d, .045, 900, [2900, 3300][v], 1500, .62, air=.30)); put(y, modal(.22, np.array([3920, 5480, 7340, 9600]) * [1, 1.09][v], [1, .8, .6, .4], [.06, .05, .035, .02]), .004, .11); return y
def s_shadow(v):
    d = .62; t = T(d); y = norm(paint(d, lambda t, f: (hump(t, .10, .06, .09) * lobe(f, xseg(t, (0, 2600), (.12, 700), (d, 220)), .8) + .45 * hump(t, .16, .06, .2) * lobe(f, 210, .8)))); y += .45 * norm(shape(noise(d), lambda t, f: form(f, 'oo', 1.25) * hump(t, .14, .07, .16))); put(y, thump(.35, 140, 48, .07, .10), .02, .8); put(y, choir([155.6, 220], .5, 'oo', 'ee', 3, .04, .3), .05, .25); return verb(y, 'stone', .3, .4)
def s_stab(v): b = np.zeros(int(.36 * SR)); put(b, bp(noise(.09), 2600, 10500, 1) * ad(T(.09), .0015, .020), 0, 1.); put(b, modal(.3, np.array([3300, 4870, 6420, 8300]) * [1, 1.07][v], [1, .8, .6, .4], [.07, .05, .04, .03]), 0, .16); put(b, flesh(.26, 190, 70, 2., 1, .3, 0, .05), .012, 1.); return sat(b, 1.4)
def s_smoke(v):
    d = 1.1; y = norm(paint(d, lambda t, f: ad(t, .006, .28) * (lobe(f, xseg(t, (0, 1500), (.12, 2600), (d, 1300)), 1.2) + .4 * lobe(f, 400, 1.)))) * .7; put(y, thump(.25, 260, 85, .03, .06, 3), 0, 1.); put(y, click(.006), 0, .8); put(y, clink(1650, .15, .8), .01, .10); put(y, clink(1430, .12, .8), .13, .06); return y
def s_dodge(v): d = .34; y = norm(whoosh(d, .07, 380, [1500, 1250][v], 420, .95, air=.22, low=.3, flut=.28)); put(y, norm(dirt(.2, lambda t: 380 * np.exp(-t / .05), 300, 2200, (.002, .008))), .015, .28); return y
def s_blink(v):
    d = .6; t = T(d); y = norm(paint(d, lambda t, f: hump(t, .05, .035, .13) * lobe(f, xseg(t, (0, 700), (.07, 4300), (d, 1200)), .7))) * .8; f = xseg(t, (0, 320), (.06, 1500), (d, 520)); y += .3 * (osc(f) + .6 * osc(f * 1.5) + .4 * osc(f * 2.02)) * ad(t, .004, .09); put(y, thump(.3, 170, 70, .04, .08), .035, .7)
    for i in range(9): put(y, glass(U(1800, 5200), .25), .03 + U(.2), .07); 
    return verb(y, 'stone', .28, .35)
def spread(f, d, dec, g, wide=.5):
    """스테레오 현 화음: 뜯은 굵은 줄 + 뒤에서 부푸는 활 그은 쇠"""
    b = np.zeros((2, int(d * SR)))
    for i, (fr, t0, a) in enumerate(f): p = .5 + wide * (.5 if i % 2 else -.5) * min(1, i / 2); q = min(d - t0, dec * 1.5); m = 69 + 12 * np.log2(fr / 440); x = 2.6 * norm(harp(m, d - t0, 1., .34)); put(x, norm(bowm(m, q * .74, 1., .22)), 0, .75 * min(1, (520 / fr) ** .8)); put(b[0], x, t0, a * g * np.cos(p * np.pi / 2)); put(b[1], x, t0, a * g * np.sin(p * np.pi / 2))
    return b
def s_perfect(v):
    d = 1.7; b = spread([(587.33, 0, 1), (880, .035, .8), (1318.5, .075, .6), (1760, .12, .35)], d, 1.05, .8); t = T(d); w = norm(paint(d, lambda t, f: ad(t, .006, .10) * lobe(f, xseg(t, (0, 6500), (.3, 900), (d, 300)), .7))); b += .55 * w; [put(b[i % 2], glass(f, 1.), .012 * i, .20) for i, f in enumerate((2349, 3520, 2637, 4699, 5274, 7040))]; s = norm(thump(.7, 120, 45, .12, .2)); put(b[0], s, 0, .55); put(b[1], s, 0, .55); return verb(b, 'hall', .30, .9, 2)
def s_hurt(v):
    d = .48; b = flesh(.4, [150, 135][v], 60, 1., 1, .45, 0, .07); b = np.concatenate([b, np.zeros(int(d * SR) - len(b))])
    for i in range(4): put(b, clink(U(900, 2300), .16, .75, 4), U(.05), .13)
    t = T(.3); g = growl(xseg(t, (0, [172, 158][v]), (.05, 185), (.3, 98)), .4, .7, .02, .3); put(b, norm(shape(g, morph('ah', 'oh', lambda q: np.clip(q / .2, 0, 1)))) * ad(t, .015, .075), .012, .42); return sat(b, 1.5)
def s_lowhp(v):
    n = 256 * 172; b = np.zeros(n); t0 = (.06, .33)                                                     # 약 1초에 한 번 뛰는 심장
    for q, a, f in ((t0[0], 1, 88), (t0[1], .7, 104)): x = thump(.3, f, 46, .03, .07, 2.6) * a + .30 * a * lp(noise(.3), 420, 2) * ad(T(.3), .003, .035) + .4 * a * thump(.3, f * 2.3, 118, .02, .035); i = (int(q * SR) + np.arange(len(x))) % n; b[i] += x
    return b + .035 * norm(shape(noise(n), lambda t, f: lobe(f, 190, .8), 1024, True))
def s_die(v):
    d = 3.2; b = spread([(73.42, .0, 1.), (103.83, .22, .5)], d, 2.4, .8, .7); x = blast(1.4, 120, 36, .22, .35, .5); b[:, :len(x)] += .8 * x; t = T(d); f = xseg(t, (0, 147), (d, 69)); c = np.stack([norm(choir([1.], .1, 'ah', None, 1)) * 0 for _ in (0, 1)]); w = [norm(shape(sum(saw(f * r * (1 + .004 * slow(len(t), 5))) for r in (1, 1.008, 1.189, 1.498)), morph('aw', 'oo', lambda q: q / d))) * np.exp(-t / 1.3) * np.minimum(t / .08, 1) for _ in (0, 1)]; return verb(b + .4 * np.array(w), 'cath', .32, 1.4, 2)
def fall(d, hard=.6): b = np.zeros(int(d * SR)); put(b, thump(.2, 120, 58, .02, .05), 0, .9); put(b, lp(noise(.2), 900, 1) * ad(T(.2), .002, .035), 0, .9); put(b, dirt(.25, lambda t: 260 * np.exp(-t / .06), 250, 1500), .01, hard); return b
def s_foeDie(v):
    d = .85; t = T(.55); f = xseg(t, (0, [150, 128, 172][v]), (.1, [165, 122, 150][v]), (.55, [62, 55, 70][v])); g = norm(shape(growl(f, .9, .8, .05, .8), morph('aw', 'oo', lambda q: np.clip(q / .4, 0, 1), .82, .01))) * ad(t, .012, .2); b = np.zeros(int(d * SR)); put(b, squelch(.3, 350, 2300, 60) * ad(T(.3), .002, .07), 0, 1.4); put(b, thump(.15, 170, 80, .02, .04), 0, .7); put(b, g, .01, .9)
    put(b, fall(.4), .30, .62); return verb(sat(b, 1.6), 'room', .2, .25)
def s_foeDie2(v):
    b = np.zeros(int(.95 * SR)); put(b, click(.004), 0, .7); put(b, thump(.12, 230, 100, .015, .035), 0, .6)
    for i in range(22): q = 0 if i < 3 else U(.02, .5) ** 1.15; put(b, bone(np.exp(U(np.log(480), np.log(2300)))), q, U(.3, 1) * np.exp(-q * 1.6) * .8)
    t = T(.42); f = xseg(t, (0, [310, 270, 350][v]), (.42, 120)); g = norm(shape(growl(f, 1., 1.6, .07, .4), morph('ah', 'oo', lambda q: np.clip(q / .35, 0, 1), 1.05, .02))) * ad(t, .008, .12); put(b, g, .0, .42); return verb(sat(b, 1.3), 'room', .2, .25)
def beast(d, pts, v0, v1, k, s, rough, breath, env, sub=.6, jit=.03, drive=2.2):
    """짐승 울음: 거친 성대 + 벌어지는 입(포먼트) + 한 옥타브 아래 겹"""
    t = T(d); f = xseg(t, *pts); g = shape(growl(f, rough, breath, jit, sub), morph(v0, v1, k, s, .004)); l = shape(growl(f * .5, rough * 1.2, breath * .6, jit, .3), morph(v0, v1, k, s * .8, .003)); return sat(norm(norm(g) + .55 * norm(l)), drive) * env(t)
def s_growl(v): d = [.75, .62, .9][v]; return beast(d, [(0, [92, 118, 78][v]), (d * .35, [118, 104, 96][v]), (d, [70, 84, 60][v])], 'oo', 'rr', lambda q: np.clip(q / d * 1.6, 0, 1), .92, 1., .6, lambda t: ad(t, .05, d * .33) * np.clip((d - t) / .12, 0, 1))
def s_howl(v):
    d = 1.75; t = T(d); f = xseg(t, (0, 255), (.22, 455), (.5, 560), (1.05, 540), (1.45, 430), (d, 300)) * (1 + .010 * np.sin(TAU * 5.2 * t) * np.minimum(t / .6, 1)); g = growl(f, .12, .22, .006, .15); y = norm(shape(g, morph('oo', 'oh', lambda q: hump(q, .7, .5, .5), 1.12))) + .25 * osc(f); y *= np.clip(t / .07, 0, 1) * np.clip((d - t) / .5, 0, 1) ** 1.3; put(y, beast(.25, [(0, 210), (.25, 260)], 'rr', 'oo', lambda q: np.clip(q / .2, 0, 1), 1, 1, .6, lambda t: ad(t, .01, .08)), 0, .7); return verb(y, 'pit', .35, .7)
def s_skelRise(v):
    d = 1.05; b = np.zeros(int(d * SR)); put(b, norm(dirt(d, lambda t: 330 * np.exp(-((t - .12) / .22) ** 2) + 50 * np.exp(-t / .4), 220, 1700, (.003, .016))), 0, .7); put(b, thump(.25, 105, 52, .03, .07), 0, .8); put(b, lp(noise(.5), 700, 1) * ad(T(.5), .01, .12), 0, .8)
    for i in range(20): q = U(.05, .75); put(b, bone(np.exp(U(np.log(600), np.log(2100)))), q, U(.25, .8) * (.5 + q)); 
    return verb(sat(b, 1.4), 'room', .22, .25)
def pluck(f, d, dec=.996, br=.5, pos=.13, ex=None):
    """줄 뜯는 소리: 카플러스-스트롱을 IIR 하나로"""
    P = SR / f; n = int(P - 1); fr = P - 1 - n + .0; a = np.zeros(n + 4); a[0] = 1; c = np.array([br / 2, 1 - br, br / 2]) * dec; a[n:n + 3] -= c * (1 - fr); a[n + 1:n + 4] -= c * fr; x = np.zeros(int(d * SR)); m = int(P); e = R.g.uniform(-1, 1, m) if ex is None else ex; e = e - e.mean(); k = max(1, int(m * pos)); e = e - .85 * np.roll(e, k); x[:m] = e; return sg.lfilter([1], a, x)
def s_bow(v): b = np.zeros(int(.42 * SR)); put(b, norm(pluck([138, 126][v], .3, .965, .55)) * np.exp(-T(.3) / .06), 0, .8); put(b, thump(.1, 330, 150, .015, .022), 0, .5); put(b, bone(620), .002, .3); put(b, norm(whoosh(.34, .05, 1500, 3600, 1500, .5, air=.3)), .02, .5); return b
def s_arrowHit(v):
    b = np.zeros(int(.42 * SR)); put(b, click(.004), 0, 1.); put(b, thump(.12, 270, 125, .012, .028), 0, .9); put(b, modal(.2, np.array([410, 690, 1130, 1780]) * [1, 1.1][v], [1, .8, .6, .3], [.03, .024, .016, .01]), 0, .6); t = T(.36); put(b, bp(noise(.36), 300, 1900, 1) * np.exp(-t / .09) * (.5 + .5 * np.sin(TAU * [46, 53][v] * t)) ** 2, .008, .55); return b
def s_castDark(v):
    d = 1.05; t = T(d); y = norm(paint(d, lambda t, f: hump(t, .28, .16, .24) * (lobe(f, xseg(t, (0, 300), (.3, 1100), (d, 240)), .8) + .5 * lobe(f, 110, .8)))) * .7; y += .7 * norm(choir([98, 103.8, 146.8], d, 'oo', 'ah', 3, .10, .5)) * hump(t, .3, .2, .3); y += .35 * norm(shape(noise(d), lambda t, f: form(f, ['ee', 'ah'][v], 1.1) * (.5 + .5 * np.sin(TAU * 6.5 * t)) ** 3)) * hump(t, .3, .18, .25); put(y, thump(.4, 120, 48, .06, .1), .0, .5); return verb(y, 'stone', .3, .4)
def s_orbHit(v): d = .6; y = norm(paint(d, lambda t, f: ad(t, .002, .07) * lobe(f, xseg(t, (0, 2400), (.15, 420), (d, 160)), 1.))); put(y, thump(.4, [240, 210][v], 60, .035, .09, 3), 0, 1.); put(y, click(.005), 0, .7); put(y, norm(choir([155.6, 164.8], .45, 'aw', 'oo', 2, .005, .3)) * np.exp(-T(.45) / .1), 0, .35); return verb(sat(y, 1.6), 'room', .3, .3)
def bub(f, d=.06): t = T(d); return np.sin(TAU * f * (t + 1.6 * t * t / d * .5)) * np.minimum(t / .004, 1) * np.exp(-t / (d * .3))
def s_bloat(v):
    d = 1.15; t = T(d); y = beast(d, [(0, 62), (d, 128)], 'oo', 'ah', lambda q: q / d, .75, 1.1, .5, lambda t: (.25 + .75 * t / d) * np.clip((d - t) / .06, 0, 1) * np.minimum(t / .03, 1)); put(y, squelch(d, 250, 1700, 30) * (.4 + t / d), 0, 1.4)
    for q in poisson(d, lambda t: 14 + 40 * t / d): put(y, bub(U(220, 700) * (1 + q)), q, .4 * U(.4, 1))
    return sat(y, 1.5)
def s_burst(v):
    d = 1.25; b = np.zeros(int(d * SR)); put(b, blast(.9, 200, 58, .12, .7, .3), 0, .9); put(b, squelch(.6, 300, 3200, 70) * ad(T(.6), .001, .14), 0, 2.6)
    for q in R.g.exponential(.22, 34): put(b, bub(U(260, 1500), U(.03, .08)), .04 + q, .35 * U(.3, 1) * np.exp(-q)); put(b, bp(noise(.02), 600, 4000) * np.exp(-T(.02) / .004), .05 + q * 1.2, .3 * U(.2, 1) * np.exp(-q))
    return verb(sat(b, 1.7), 'room', .25, .3)
def s_wail(v):
    d = 1.7; t = T(d); o = np.zeros(len(t))
    for r, p in ((1, 0), (1.007, .3), (1.189, .6), (.5, .1)): f = xseg(t, (0, 330), (.25, 620), (.7, 540), (1.1, 700), (d, 290)) * r * (1 + .022 * np.sin(TAU * 6.3 * t + p * 6) * np.minimum(t / .3, 1) + .006 * slow(len(t), 20)); o += (saw(f, p) + .5 * R.g.standard_normal(len(t))) * (.6 if r != 1 else 1)
    y = norm(shape(o, morph('oo', 'ah', lambda q: hump(q, .6, .4, .5), 1.18, .003))) * np.minimum(t / .06, 1) * np.clip((d - t) / .6, 0, 1); y += .3 * norm(paint(d, lambda t, f: hump(t, .6, .4, .6) * lobe(f, 3400, .7))); return verb(y, 'hall', .45, .8)
def s_bruteRoar(v): d = 1.45; b = beast(d, [(0, 105), (.18, 158), (.6, 138), (d, 66)], 'oh', 'ah', lambda q: hump(q, .4, .2, .5), .78, .95, .7, lambda t: np.minimum(t / .035, 1) * np.exp(-np.maximum(t - .55, 0) / .32), .8, .035, 3.); put(b, paint(.8, lambda t, f: ad(t, .02, .3) * lobe(f, 110, .7)), 0, .25); return verb(b, 'stone', .3, .45)
def s_chain(v):
    b = np.zeros(int(1.05 * SR))
    for i in range(34): q = i * .004 if i < 4 else U(0, .72); put(b, clink(np.exp(U(np.log(1100), np.log(3100))), U(.08, .22), .85), q, U(.25, 1) * (1 - q * .7))
    put(b, bp(noise(1.), 1800, 7000, 1) * np.maximum(slow(SR, 28), 0) * ad(T(1.), .01, .3), 0, .22); return verb(b, 'stone', .25, .35)
def s_clang(v):
    """칼날이 쇠를 때리는 짧고 단단한 소리. 낮은 울림 없이 촘촘한 윗모드만 빨리 죽인다"""
    d = .60; b = np.zeros(int(d * SR)); m = np.array([1130, 1490, 1870, 2360, 2790, 3340, 3910, 4480, 5230, 6120, 7050, 8230, 9600, 11300]) * [1, 1.14][v] * R.g.uniform(.98, 1.02, 14); a = np.array([.30, .45, .65, .85, 1, 1, .9, .85, .7, .6, .5, .4, .3, .2]); k = np.array([84, 96, 108, 112, 104, 96, 84, 74, 62, 50, 40, 32, 24, 18]) / 1000
    put(b, modal(d, m, a, k), 0, .34); put(b, modal(.3, np.exp(R.g.uniform(6.9, 9.1, 18)), R.g.uniform(.2, .7, 18), R.g.uniform(.010, .036, 18)), 0, .20); put(b, modal(.4, m * 1.035, a, k * .6), [.031, .024][v], .14)                 # 되튀는 두 번째 닿음
    put(b, click(.005), 0, 1.1); put(b, thump(.08, 760, 390, .008, .016), 0, .55); put(b, bp(noise(.06), 2400, 11000, 1) * ad(T(.06), .0006, .010), 0, .9); n = int(.3 * SR); put(b, bp(noise(n), 3000, 9500, 1) * (.4 + np.maximum(slow(n, 70), 0)) * ad(T(.3)[:n], .008, .045), .004, .20); return tail(verb(sat(b, 1.5), 'room', .15, .10), .12)
def s_heart(v): b = beat(1., .33, 1.15); t = T(.5); put(b, norm(paint(.5, lambda t, f: ad(t, .02, .13) * lobe(f, 105, .8))), 0, .30); return tail(verb(np.stack([b, b]), 'pit', .30, .42, 2), .40)
def s_whisper(v):
    d = [.80, .66, .95][v]; n = [4, 3, 5][v]; y = whisp(d, n, [.95, 1.04, .90][v]); put(y, whisp(d - .03, n, .80), .026, .45); t = T(d); g = growl(xseg(t, (0, [60, 74, 54][v]), (d * .45, [72, 66, 68][v]), (d, 48)), .95, .5, .05, .7); g = lp(norm(shape(g, morph('oo', 'rr', lambda q: np.clip(q / d * 1.5, 0, 1), .78, .003))), 1000, 2) * hump(t, d * .45, d * .35, d * .34)
    y += .66 * g; return tail(verb(y * np.clip((d - t) / .06, 0, 1), 'stone', .14, .16), .16)
def s_devour(v):
    d = 2.1; e = 1.10; t = T(d); up = np.clip(t / e, 0, 1) ** 1.7 * np.clip((e + .02 - t) / .04, 0, 1); fl = 1 + .32 * np.sin(TAU * np.cumsum(xseg(t, (0, 5), (e, 21), (d, 21))) / SR); b = np.zeros((2, len(t)))
    tone = sat(osc(xseg(t, (0, 58), (e, 265), (d, 265)) * (1 + .02 * slow(len(t), 20))), 3) * up
    for c in (0, 1): b[c] = 1.0 * norm(paint(d, lambda t, f: lobe(f, xseg(t, (0, 250), (e, 2700), (d, 2700)), .62) + .30 * lobe(f, xseg(t, (0, 1200), (e, 6500), (d, 6500)), .6))[:len(t)] * up * fl) + .75 * norm(shape(noise(d), morph('oo', 'ah', lambda q: np.clip(q / e, 0, 1), 1.0))[:len(t)] * up) + .26 * tone      # 빨아들이는 숨
    g = np.zeros(int(.55 * SR)); u = T(.17)                                                                                      # 꿀꺽
    for q, f0, f1, a in ((0, 560, 150, 1.), (.135, 330, 92, .9)): put(g, (np.sin(TAU * (f1 * u + (f0 - f1) * .03 * (1 - np.exp(-u / .03)))) + .4 * np.sin(TAU * 2.02 * (f1 * u + (f0 - f1) * .03 * (1 - np.exp(-u / .03))))) * ad(u, .006, .045), q, a); put(g, squelch(.22, 380, 3000, 65) * ad(T(.22), .004, .05), q, 1.7 * a)
    put(g, click(.006, 3000), 0, .5); m = np.zeros(int(.7 * SR)); put(m, thump(.7, 112, 37, .055, .19, 2.8), 0, 1.05); put(m, thump(.4, 250, 92, .03, .07, 2.2), 0, .55); put(m, norm(paint(.6, lambda t, f: ad(t, .004, .13) * lobe(f, 190, 1.1))), 0, .7); put(m, norm(choir([55, 58.3], .65, 'oo', 'oh', 3, .04, .4)), 0, .30)
    for c in (0, 1): put(b[c], sat(g, 1.4), e + .05, 1.0); put(b[c], m, e + .38, 1.25)
    return tail(verb(sat(b * np.clip((d - t) / .15, 0, 1), 1.3), 'pit', .22, .20, 2), .25)
def s_ashburn(v):
    d = 2.3; t = T(d); n = len(t); b = np.zeros((2, n)); u = T(1.65); f = xseg(u, (0, 290), (.14, 590), (.55, 640), (1.0, 450), (1.65, 215)) * (1 + .035 * slow(len(u), 28))
    s = sat(norm(shape(growl(f, .85, 1.5, .045, .7), morph('ah', 'oh', lambda q: np.clip((q - .5) / 1.0, 0, 1), 1.12, .004))), 5.) + .6 * beast(1.65, [(0, 120), (.3, 178), (1.65, 70)], 'ah', 'aw', lambda q: q / 1.65, .8, 1.2, .6, lambda t: 1 + 0 * t, .7, .05, 3.)[:len(u)]
    hole = nd.gaussian_filter1d((slow(len(u), 55) > np.interp(u, [0, .45, 1.0, 1.65], [-3, -1.6, .3, 2.2])).astype(float), .0012 * SR); s = s * hole * np.minimum(u / .05, 1) * np.interp(u, [0, .7, 1.65], [1, .85, .25])                    # 비명이 구멍 나며 재로 흩어진다
    hit = np.zeros(n); put(hit, thump(.6, 140, 45, .05, .15, 2.5), 0, .9); put(hit, bp(noise(.25), 220, 1500, 1) * ad(T(.25), .004, .05), 0, 1.2)
    for c in (0, 1):
        fire = norm(paint(d, lambda t, f: (1.2 * ad(t, .035, .22) + .62 * hump(t, .55, .45, .62)) * (lobe(f, xseg(t, (0, 170), (.18, 760), (.9, 430), (d, 260)), 1.15) + .30 * lobe(f, 2700, 1.1)))[:n]) * (1 + .30 * np.clip(slow(n, 24), -2, 2)); b[c] = hit + 1.05 * fire; put(b[c], s, .13, .66 * [1, .92][c])
        cr = grains(d, poisson(d, lambda t: 24 + 300 * hump(t, 1.45, .75, .42)), lambda t: (lambda q: bp(R.g.standard_normal(len(q)), U(900, 2600), 8500, 1) * np.exp(-q / U(.0007, .004)) * U(.12, 1) ** 2.0)(T(.02))); b[c] += .95 * cr[:n] * np.interp(t, [0, .4, 1.3, 2.05, d], [.2, .5, 1, .8, 0]); b[c] += .10 * norm(paint(d, lambda t, f: hump(t, 1.6, .5, .4) * lobe(f, 4600, .8))[:n])
    return tail(verb(sat(b * np.clip((d - t) / .15, 0, 1), 1.4), 'stone', .20, .18, 2), .25)
def s_demonRise(v):
    d = 1.2; t = T(d); b = np.zeros((2, len(t))); g = beast(d, [(0, 47), (.55, 92), (d, 55)], 'oo', 'rr', lambda q: np.clip(q / .55, 0, 1), .70, 1.15, .75, lambda t: hump(t, .60, .34, .36), .95, .045, 3.); x = np.zeros(len(t)); put(x, thump(.55, 118, 42, .06, .15, 2.6), .50, .75)
    for c in (0, 1): b[c] = .85 * g + x + .70 * norm(paint(d, lambda t, f: hump(t, .62, .34, .22) * (lobe(f, xseg(t, (0, 105), (.62, 460), (d, 170)), .8) + .22 * lobe(f, 2300, .8)))[:len(t)]) + .34 * norm(choir([58.3, 61.7, 87.3], d, 'oo', 'ah', 3, .35, .4)) * hump(t, .62, .4, .35)
    return tail(verb(sat(b * np.clip((d - t) / .35, 0, 1), 1.4), 'hall', .24, .34, 2), .40)
def s_bossRoar(v):
    d = 2.3; e = lambda t: np.minimum(t / .05, 1) * np.exp(-np.maximum(t - 1.0, 0) / .5); P = [(0, 74), (.25, 122), (.9, 108), (1.5, 88), (d, 48)]; b = np.stack([beast(d, P, 'oh', 'ah', lambda q: hump(q, .6, .35, .7), .64, 1.05, .75, e, .9, .04, 3.4) for _ in (0, 1)]); m = beast(d, [(p, q * .5) for p, q in P], 'aw', 'ah', lambda q: q / d, .6, 1.2, .5, e, .9, .05, 3); b += .7 * m
    w = norm(paint(d, lambda t, f: hump(t, .5, .3, .7) * (lobe(f, 90, .7) + .4 * lobe(f, 2400, .9)))); return verb(sat(norm(b + .35 * w), 1.6), 'hall', .34, 1., 2)
def s_bossDie(v):
    d = 3.6; b = np.zeros((2, int(d * SR))); r = beast(2.2, [(0, 128), (.3, 142), (1., 90), (2.2, 34)], 'ah', 'oo', lambda q: np.clip(q / 1.8, 0, 1), .66, 1.1, .8, lambda t: np.minimum(t / .02, 1) * np.exp(-np.maximum(t - .7, 0) / .6), .9, .05, 3.2)
    for c in (0, 1): put(b[c], r, 0, .8); put(b[c], blast(2., 170, 34, .36, .6, .8), .0, .5); put(b[c], blast(1.6, 130, 32, .3, .4, 1.2), 1.15, .8); put(b[c], norm(dirt(2.6, lambda t: 200 * np.exp(-((t - .9) / .7) ** 2), 180, 1800, (.004, .03))), .5, .35)
    b += .30 * norm(spread([(73.42, 1.15, 1), (77.78, 1.18, .8), (110, 1.9, .5)], d, 2.6, 1.)); return verb(sat(b, 1.3), 'hall', .32, 1.2, 2)
def s_dig(v): b = np.zeros(int(.75 * SR)); put(b, bp(noise(.16), 900, 6000, 1) * ad(T(.16), .004, .035), 0, .9); put(b, clink([1250, 1420][v], .2, .7, 4), 0, .22); put(b, thump(.15, 150, 75, .02, .04), 0, .8); put(b, norm(dirt(.65, lambda t: 420 * np.exp(-t / .1) + 300 * np.exp(-((t - .3) / .09) ** 2), 220, 1900, (.002, .014))), .02, .7); return sat(b, 1.3)
def s_urn(v):
    b = np.zeros(int(.7 * SR)); put(b, click(.005), 0, 1.1); put(b, thump(.14, 330, 170, .012, .03), 0, .8); put(b, bp(noise(.1), 700, 5000, 1) * ad(T(.1), .0008, .02), 0, 1.)
    for i in range(30): q = 0 if i < 5 else abs(R.g.normal(.03, .15)); f = np.exp(U(np.log(620), np.log(3400))) * [1, .88][v]; put(b, modal(.09, f * np.array([1, 1.71, 2.63]), [1, .6, .35], [U(.006, .024), .008, .005]), q, U(.2, .8) * np.exp(-q * 3))
    return verb(b, 'room', .18, .2)
def s_chest(v):
    d = 1.5; t = T(.62); b = np.zeros((2, int(d * SR))); y = np.zeros(int(d * SR)); put(y, clink(1050, .2, .7, 4), 0, .35); put(y, thump(.12, 210, 110, .015, .03), 0, .8); f = xseg(t, (0, 88), (.25, 150), (.45, 118), (.62, 190)) * (1 + .08 * slow(len(t), 14)); cr = norm(shape(saw(f) * (1 + .7 * slow(len(t), 40)), lambda t, f: lobe(f, 620, .35) + .8 * lobe(f, 1250, .3) + .5 * lobe(f, 2300, .4))) * hump(t, .28, .16, .2); put(y, cr, .06, .4); put(y, thump(.25, 130, 62, .03, .07), .62, .95); put(y, bone(420), .62, .5); b += y
    for i, f in enumerate((587.3, 880, 1174.7, 1760, 2349)): g = glass(f, .8) + .5 * modal(.8, f, 1, .25); put(b[i % 2], g, .66 + i * .045, .12); put(b[1 - i % 2], g, .66 + i * .045, .07)
    return verb(b, 'stone', .25, .5, 2)
def coin1(f): return modal(.3, f * np.array([1, 1.483, 2.756, 3.71, 5.404]) * R.g.uniform(.99, 1.01, 5), [.8, 1, .7, .5, .3], [.075, .06, .045, .03, .02])
def s_coin(v): b = np.zeros(int(.42 * SR)); [put(b, coin1([2950, 2700][v] * U(.94, 1.1)), q, a) for q, a in ((0, 1), (.045, .75), (.105, .5), (.16, .3))]; put(b, click(.002), 0, .4); return b
def s_item(v): d = .42; y = norm(paint(d, lambda t, f: (ad(t, .004, .04) + .5 * hump(t, .12, .03, .05)) * lobe(f, 1300, 1.1))) * .7; put(y, thump(.1, 180, 95, .015, .03), 0, .6); put(y, clink(1750, .2, .7, 4), .015, .16); put(y, glass(1174.7, .35), .06, .16); return y
def s_legend(v):
    d = 3.1; b = spread([(146.83, 0, 1.), (440, .10, .55), (587.33, .22, .6), (739.99, .36, .6), (880, .52, .7), (1174.66, .72, .45)], d, 1.9, .55); c = np.stack([norm(choir([146.83, 220, 293.66, 369.99, 440], 2.6, 'oo', 'ah', 3, .35, 1.5)) for _ in (0, 1)]); b[:, :c.shape[1]] += .34 * c; x = thump(.9, 140, 49, .06, .25, 2.5); b[:, :len(x)] += .7 * x; [put(b[i % 2], glass(1174.66 * k, 1.1), .3 + .09 * i, .12) for i, k in enumerate((1, 1.26, 1.5, 2, 2.52, 3))]; s = np.stack([norm(paint(2., lambda t, f: ad(t, .3, .5) * lobe(f, xseg(t, (0, 3500), (2., 8000)), .5))) for _ in (0, 1)]); b[:, :s.shape[1]] += .20 * s; return verb(b, 'hall', .32, 1.1, 2)
def s_equip(v): b = np.zeros(int(.5 * SR)); put(b, clink(760, .35, .8, 6), 0, .7); put(b, clink(1130, .3, .8, 5), .055, .5); put(b, thump(.12, 190, 90, .02, .035), 0, .8); put(b, squelch(.25, 700, 3500, 50) * ad(T(.25), .01, .06), .03, .5); put(b, click(.004), 0, .7); return verb(b, 'room', .15, .2)
def s_potion(v):
    b = np.zeros(int(1.0 * SR)); put(b, thump(.06, 700, 380, .008, .014), 0, .9); put(b, click(.003), 0, .6)
    for i, q in enumerate((.10, .21, .31, .42)): put(b, bub(300 + 45 * i, .11), q, .9); put(b, bub(470 + 60 * i, .07), q + .03, .5); put(b, lp(noise(.08), 900) * ad(T(.08), .01, .02), q, .25)
    for i, f in enumerate((587.3, 740, 880, 1174.7)): put(b, glass(f, .5), .42 + i * .05, .15)
    return verb(b, 'room', .15, .2)
def s_levelup(v):
    d = 3.; b = spread([(293.66, 0, 1.), (349.23, .13, .7), (440, .26, .8), (587.33, .40, 1.), (739.99, .54, .7), (880, .54, .6)], d, 1.6, .55); c = np.stack([norm(choir([146.83, 220, 293.66, 369.99], 2.5, 'oh', 'ah', 3, .12, 1.4)) for _ in (0, 1)]); q = int(.36 * SR); b[:, q:q + c.shape[1]] += .42 * c[:, :b.shape[1] - q]; x = thump(.9, 150, 55, .05, .22, 2.5); b[:, :len(x)] += .6 * x; put(b[0], x, .40, .6); put(b[1], x, .40, .6); return verb(b, 'hall', .30, 1., 2)
def s_click(v): b = np.zeros(int(.075 * SR)); put(b, modal(.07, [1450, 2320, 3700], [1, .6, .3], [.009, .006, .004]), 0, .7); put(b, thump(.05, 420, 240, .006, .010), 0, .5); put(b, click(.002), 0, .3); return b
def s_open(v): d = .36; y = norm(paint(d, lambda t, f: (hump(t, .05, .04, .05) + .7 * hump(t, .15, .04, .07)) * lobe(f, xseg(t, (0, 1300), (d, 3300)), .9))) * (1 + .6 * slow(int(d * SR), 90)); put(y, thump(.1, 170, 90, .02, .03), .0, .5); put(y, clink(1480, .12, .7, 3), .01, .08); return y
def s_close(v): d = .28; y = norm(paint(d, lambda t, f: hump(t, .05, .04, .06) * lobe(f, xseg(t, (0, 2800), (d, 900)), .9))) * (1 + .6 * slow(int(d * SR), 90)); put(y, thump(.12, 150, 72, .02, .035), .085, .85); put(y, lp(noise(.06), 1300) * ad(T(.06), .001, .012), .085, .5); return y
def s_portal(v):
    d = 2.2; b = np.stack([norm(paint(d, lambda t, f, p=p: hump(t, .55, .35, .7) * (lobe(f, 500 * 2 ** (1.3 * np.sin(TAU * 2.1 * t + p) + t), .5) + .5 * lobe(f, 180, .8)))) for p in (0, 2.)]); t = T(d); b += .30 * norm(sum(osc(fr * (1 + .004 * np.sin(TAU * 5 * t + i))) for i, fr in enumerate((146.8, 220, 293.7, 440, 587.3)))) * hump(t, .6, .35, .6); x = thump(.7, 95, 44, .08, .2); b[:, :len(x)] += .7 * x
    for i in range(14): q = U(.1, 1.2); put(b[i % 2], glass(U(1500, 4700), .5), q, .06)
    return verb(b, 'hall', .3, .8, 2)
def s_gate(v):
    d = 2.3; t = T(d); y = np.zeros(len(t)); put(y, clink(420, .5, .9, 6), 0, .8); put(y, thump(.4, 130, 52, .04, .11, 3), 0, 1.); m = hump(t, .8, .5, .6); y += norm(shape(noise(d) * (1 + .9 * np.maximum(slow(len(t), 30), -1)), lambda t, f: lobe(f, 160, .9) + .5 * lobe(f, 620, .7) + .12 * lobe(f, 2600, .8))) * m * .8; f = 61 * (1 + .05 * slow(len(t), 6)); y += .28 * norm(shape(saw(f) * (1 + .6 * slow(len(t), 50)), lambda t, f: lobe(f, 380, .4) + .7 * lobe(f, 1150, .3) + .35 * lobe(f, 2700, .3))) * m; put(y, thump(.6, 140, 44, .05, .16, 3), 1.62, 1.2); put(y, clink(310, .6, .9, 6), 1.62, .6); put(y, dirt(.5, lambda t: 260 * np.exp(-t / .12), 250, 1800), 1.64, .5); return verb(sat(y, 1.5), 'hall', .26, .8)
def s_seal(v):
    b = np.zeros((2, int(2.1 * SR))); x = s_shatter(0); y = blast(1.1, 210, 46, .18, .7, .7); t = T(1.6); f = xseg(t, (0, 440), (1.6, 147)); c = [norm(shape(sum(saw(f * r * (1 + .004 * slow(len(t), 5)), U(1)) for r in (1, 1.189, 1.414, .5)), morph('ah', 'oo', lambda q: q / 1.6))) * np.exp(-t / .55) * np.minimum(t / .01, 1) for _ in (0, 1)]
    for i in (0, 1): put(b[i], x, 0, .55); put(b[i], y, 0, .8); put(b[i], c[i], 0, .42)
    b += .40 * norm(spread([(220, 0, 1), (311.1, .02, .7)], 2.1, 1.3, 1.)); return verb(sat(b, 1.3), 'hall', .32, 1., 2)
def s_shrine(v):
    d = 2.9; b = spread([(293.66, 0, .9), (440, .09, .7), (587.33, .18, .7), (880, .30, .5)], d, 1.7, .5); c = np.stack([norm(choir([146.83, 220, 293.66, 440, 587.33], 2.6, 'oo', 'ah', 3, .18, 1.5)) for _ in (0, 1)]); b[:, :c.shape[1]] += .5 * c; s = np.stack([norm(paint(1.8, lambda t, f: ad(t, .12, .45) * lobe(f, xseg(t, (0, 2500), (1.8, 7000)), .5))) for _ in (0, 1)]); b[:, :s.shape[1]] += .14 * s; return verb(b, 'hall', .32, 1., 2)
def s_step(v): b = np.zeros(int(.17 * SR)); put(b, thump(.08, [135, 122, 148, 128][v], 72, .012, .020), 0, .8); put(b, lp(noise(.05), 1100, 1) * ad(T(.05), .0015, .010), 0, .8); put(b, dirt(.14, lambda t: 330 * np.exp(-t / .035), 500, 3200, (.001, .006)), .004, .45); put(b, clink(U(1900, 3000), .06, .7, 3), .02, .04); return b
def s_questDone(v):
    d = 3.6; b = spread([(293.66, 0, 1.), (349.23, .30, .85), (329.63, .60, .85), (440, .90, 1.), (587.33, .90, .7)], d, 1.8, .55); u = int(.88 * SR)
    for i, ch in enumerate(([146.83, 220, 293.66], [110, 220, 277.18, 329.63], [146.83, 220, 293.66, 369.99, 440])): c = np.stack([norm(choir(ch, [.5, .5, 2.4][i], 'oo', 'ah', 3, .08, [.2, .2, 1.4][i])) for _ in (0, 1)]); o = [0, int(.45 * SR), u][i]; b[:, o:o + c.shape[1]] += .34 * c[:, :b.shape[1] - o]
    x = thump(.9, 140, 49, .05, .22, 2.5); [put(b[k], x, q, a) for k in (0, 1) for q, a in ((0, .5), (.88, .75))]; return verb(b, 'hall', .30, 1., 2)
def s_hammer(v): f = [1, 1.06][v]; b = np.zeros(int(1.1 * SR)); put(b, click(.004), 0, 1.); put(b, modal(1., np.array([1240, 1985, 2790, 4120, 5480, 7350, 9600]) * f, [.6, 1, .8, .7, .5, .35, .2], [.30, .34, .24, .18, .12, .08, .05]), 0, .32); put(b, thump(.15, 260, 130, .012, .035), 0, .9); return verb(b, 'room', .2, .25)

# 이름: (변주 수, 목표 크기 dB, 스테레오 모음 여부, 반복 여부)
SFX = {k: (n, L, w, o) for k, n, L, w, o in [l.split() for l in '''swing 3 -21 0 0|swing2 3 -20.5 0 0|heavy 2 -17.5 0 0|hit 3 -14.5 0 0|hit2 3 -15 0 0|hitHeavy 2 -11.5 0 0|hitBone 3 -15 0 0|crit 2 -10.5 0 0|slam 1 -10.5 0 0|dash 1 -16.5 0 0|whirl 1 -19 0 1|leap 1 -17.5 0 0|sword 1 -11 0 0
boltFire 2 -16 0 0|boltIce 2 -17 0 0|boltLight 2 -16.5 0 0|fire 1 -23 0 1|meteorFall 1 -16 0 0|boom 2 -10.5 0 0|zap 2 -14 0 0|thunder 1 -10.5 0 0|nova 1 -11.5 0 0|shatter 1 -14 0 0|freeze 1 -16 0 0|blackhole 1 -14 0 0|supernova 1 -9 1 0
knife 2 -19 0 0|shadow 1 -16 0 0|stab 2 -14 0 0|smoke 1 -15.5 0 0|dodge 2 -20 0 0|blink 1 -16.5 0 0|perfect 1 -13 1 0|hurt 2 -13 0 0|lowhp 1 -19 0 1|die 1 -10.5 1 0
foeDie 3 -16 0 0|foeDie2 3 -16.5 0 0|growl 3 -18 0 0|howl 1 -17 0 0|skelRise 2 -17 0 0|bow 2 -18.5 0 0|arrowHit 2 -17 0 0|castDark 2 -17 0 0|orbHit 2 -14.5 0 0|bloat 1 -16.5 0 0|burst 1 -11.5 0 0|wail 1 -17 0 0|bruteRoar 1 -12.5 0 0|chain 1 -18 0 0
clang 2 -14 0 0|heart 1 -9.5 1 0|whisper 3 -19.5 0 0|devour 1 -12 1 0|ashburn 1 -11.5 1 0|demonRise 1 -13.5 1 0|bossRoar 1 -9 1 0|bossDie 1 -8.5 1 0|dig 2 -17 0 0|urn 2 -17 0 0|chest 1 -16 1 0|coin 2 -22 0 0|item 1 -20 0 0|legend 1 -12.5 1 0|equip 1 -18 0 0|potion 1 -17 0 0|levelup 1 -12 1 0
click 1 -24 0 0|open 1 -22 0 0|close 1 -22 0 0|portal 1 -14.5 1 0|gate 1 -12.5 0 0|seal 1 -11 1 0|shrine 1 -13.5 1 0|step 4 -28 0 0|questDone 1 -12.5 1 0|hammer 2 -17 0 0'''.replace('\n', '|').split('|')]}
def make(name, v=0):
    n, L, w, o = (float(q) if i == 1 else int(q) for i, q in enumerate(SFX[name])); seed(f'{name}{v}'); x = globals()['s_' + name](v)
    if o: x = x - x.mean(); x = np.tile(x, 3); k = len(x) // 3; x = balance(x, LOW[name]) if name in LOW else x; x = x * 10 ** ((L - loud(x, .4)) / 20); return limit(x)[k:2 * k]             # 반복음은 이어 붙인 채로 다듬는다
    if x.ndim == 1: x = hp(x, 28, 1)
    return master(x, L, share=LOW.get(name, .45), amt=.5 if name in ('boom', 'slam', 'supernova', 'crit', 'hitHeavy') else .38 if name in HITS else 0)
LOW = dict(lowhp=.5, boom=.62, slam=.55, supernova=.60, thunder=.60, crit=.50, hitHeavy=.52, sword=.52, die=.6, bossDie=.6, bossRoar=.5, bruteRoar=.45, blackhole=.62, gate=.55, heart=.62, whisper=.2, devour=.5, ashburn=.42, demonRise=.5, burst=.52, seal=.55, hit=.40, hit2=.34, stab=.36, step=.40, portal=.55, legend=.6, levelup=.6, questDone=.6, shrine=.6, heavy=.5)
HITS = set('clang hit hit2 hitHeavy hitBone crit slam sword boom zap nova shatter stab smoke hurt foeDie foeDie2 arrowHit orbHit burst dig urn equip step hammer boltFire boltLight click supernova thunder'.split())
def ff(args, data=None): r = subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], input=data, capture_output=True); assert r.returncode == 0, r.stderr.decode(); return r.stdout
def encode(x, path, kbps, sr=None):
    x = np.atleast_2d(x); ff(['-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0', *(['-joint_stereo', '1'] if len(x) > 1 else []), path], x.T.astype('<f4').tobytes())
def decode(path, sr=None): i = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip(); return np.frombuffer(ff(['-i', path, '-f', 'f32le', '-ar', str(sr or SR), '-']), '<f4').reshape(-1, int(i)).T
SYNC, HEAD, GAP, PRE, POST = .05, .30, .09, .08, .12
def load_table():
    try: return json.load(open(os.path.join(OUT, 'table.json')))
    except Exception: return {}
def build_sfx():
    tb = load_table(); tb.update(sync=SYNC, files={'a': 'sfx.mp3', 'w': 'sfxw.mp3'}, sfx={}); tot = {}
    for key, wide in (('a', 0), ('w', 1)):
        parts = []; pos = HEAD; ch = 1 + wide; h = np.zeros((ch, int(HEAD * SR))); i = int(SYNC * SR); h[:, i:i + 24] = np.array([.9] * 12 + [-.9] * 12); parts.append(h)
        for name, (n, L, w, o) in SFX.items():
            if int(w) != wide: continue
            t0 = time.time(); out = []
            for v in range(int(n)):
                x = np.atleast_2d(make(name, v)); x = x if len(x) == ch else np.repeat(x, ch, 0); d = x.shape[1] / SR
                if int(o): x = np.concatenate([x[:, -int(PRE * SR):], x, x[:, :int(POST * SR)]], 1); out.append([round(pos + int(PRE * SR) / SR, 5), round(d, 5)])
                else: out.append([round(pos, 5), round(d, 5)])
                g = int(GAP * SR); parts += [x, np.zeros((ch, g))]; pos += (x.shape[1] + g) / SR
            tb['sfx'][name] = {'f': key, 'v': out, **({'loop': 1} if int(o) else {})}; print(f'{name:11s} x{n} {out[0][1]:.2f}s {time.time() - t0:.1f}s', flush=True)
        y = np.concatenate(parts, 1); f = os.path.join(OUT, tb['files'][key]); encode(y, f, 128 if wide else 88 if False else 96); tot[key] = (round(y.shape[1] / SR, 1), os.path.getsize(f) // 1024)
    json.dump(tb, open(os.path.join(OUT, 'table.json'), 'w'), separators=(',', ':')); print(tot)

if __name__ == '__main__':
    a = sys.argv[1:]; os.makedirs(OUT, exist_ok=True)
    if not a or a[0] == 'sfx': build_sfx()
    if a and a[0] == 'wav':
        os.makedirs('/tmp/audio/wav', exist_ok=True)
        for q in a[1:]: x = np.atleast_2d(make(q)); ff(['-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', f'/tmp/audio/wav/{q}.wav'], x.T.astype('<f4').tobytes())
