"""「악마를 삼킨 자」 소리 생성기. 녹음 자료 없이 전부 합성한다.
  python3 tools/make_snd.py sfx            효과음 → snd/sfx.mp3 (모노 모음) + snd/sfxw.mp3 (스테레오 큰 소리 모음) + snd/table.json
  python3 tools/make_snd.py music [이름..]   음악 → snd/m_<이름>.mp3 (table.json의 music 항목 갱신)
  python3 tools/make_snd.py wav 이름..       /tmp/audio/wav/<이름>.wav 로만 저장(점검용)
모음 파일 맨 앞에는 0.05초 자리에 동기 신호(짧은 펄스)가 있고, audio.js가 디코드 뒤 그 위치를 찾아 MP3 인코더 지연을 보정한다.
반복 소리·음악은 주기적으로 이어지게 만든 뒤 앞뒤에 여유분을 덧대므로, 지연이 얼마든 loopStart/loopEnd 길이만 맞으면 딱 이어진다."""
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
# ═════════ 음악 ═════════ 조성은 모두 D(단조·프리지안), 동기 D–F–E♭–A 를 곡마다 바꿔 쓴다
MSR = 32000
def hz(m): return 440 * 2 ** ((m - 69) / 12)
class Mix:
    """고리 모양 버스: 꼬리가 끝을 넘으면 처음으로 감기므로 이음매가 없다"""
    def __init__(s, sec): s.n = int(round(sec * SR)); s.dry = np.zeros((2, s.n)); s.wet = {k: np.zeros((2, s.n)) for k in ('room', 'hall', 'cath')}; s.cache = {}
    def add(s, x, t, g=1., pan=0., hall=.25, kind='hall'):
        x = np.atleast_2d(x); n = min(x.shape[1], s.n); i = int(round(t * SR)) % s.n; a = (pan + 1) * np.pi / 4; G = np.array([np.cos(a), np.sin(a)]) * 1.414 if len(x) == 1 else np.array([min(1, 1 - pan), min(1, 1 + pan)])
        k = min(n, s.n - i)
        for b, w in ((s.dry, 1.), (s.wet[kind], hall)):
            if not w: continue
            for c in (0, 1): y = x[0 if len(x) == 1 else c, :n] * G[c] * g * w; b[c, i:i + k] += y[:k]; b[c, :n - k] += y[k:]
    def rr(s, key, n, fn):
        """같은 음의 변주 몇 개를 만들어 두고 돌려 쓴다"""
        q = s.cache.setdefault(key, []); 
        if len(q) < n: q.append(fn()); return q[-1]
        return q[int(R.g.integers(n))]
    def out(s):
        y = s.dry.copy()
        for k, w in s.wet.items():
            if not np.any(w): continue
            h = ir(k, 2); H = np.zeros((2, s.n)); m = min(h.shape[1], s.n); H[:, :m] = h[:, :m]; y += sf.irfft(sf.rfft(w, axis=1) * sf.rfft(H, axis=1), s.n, axis=1)
        return y
def hum(ms=9): return float(np.clip(R.g.normal(0, ms / 2), -ms, ms)) / 1000
def envl(t, d, atk, rel): return np.sin(np.clip(t / atk, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.maximum(t - d, 0) / (rel * .33))
def strn(m, d, vel=.7, atk=.22, rel=.5, voices=5, bright=1., vib=.0038):
    """현악 합주 한 음"""
    f = hz(m); t = T(d + rel); y = np.zeros(len(t))
    for _ in range(voices): y += saw(f * 2 ** (R.g.normal(0, 6) / 1200) * (1 + vib * np.sin(TAU * U(4.8, 5.9) * t + U(6)) * np.clip(t / .6, 0, 1) + .0012 * slow(len(t), 4)), U(1)) * np.clip((t - U(.03)) / .03, 0, 1)
    y = y / voices ** .5 + noise(len(t)) * .10; y = lp(y, min((650 + f * 3.4) * bright * (.55 + .75 * vel), SR * .4), 2); y = y + .55 * bp(y, 210, 430, 1) + .35 * bp(y, 900, 1500, 1); return y * envl(t, d, atk, rel) * (.84 + .16 * np.sin(np.pi * np.clip(t / d, 0, 1))) * vel * .45
def spic(m, vel=.8, bright=1., d=.34):
    """짧게 끊는 저음 현"""
    f = hz(m); t = T(d); y = sum(saw(np.full(len(t), f * 2 ** (R.g.normal(0, 7) / 1200)), U(1)) for _ in range(5)) / 2.2; n = noise(len(t)); y = y * ad(t, .006, .085) + n * .35 * ad(t, .003, .014); fc = (900 + f * 5) * bright * (.5 + .7 * vel); y = lp(y, min(fc, 9000), 2); return (y + .7 * bp(y, 170, 420, 1) + .3 * bp(y, 1000, 2200, 1)) * vel * .8
def brass(m, d, vel=.8, voices=4, atk=.05):
    f = hz(m); t = T(d + .45); e = np.clip(t / atk, 0, 1) ** .7 * (.72 + .28 * np.exp(-t / .22)) * np.exp(-np.maximum(t - d, 0) / .12); y = sum(saw(f * 2 ** (R.g.normal(0, 6) / 1200) * (1 - .018 * np.exp(-t / .03)) * (1 + .002 * slow(len(t), 5)), U(1)) for _ in range(voices)) / voices ** .5
    ek = lambda q: np.interp(q, t, e); y = shape(y, lambda q, g: 1 / (1 + (g / (180 + (900 + 5.5 * f) * ek(q) ** 1.6 * (.4 + vel))) ** 3.2), 1024); return sat(y * e, 1.4) * vel * .6
def vox(m, d, vel=.7, v0='oo', v1='ah', atk=.3, rel=.7, voices=5):
    """합창 한 성부"""
    f = hz(m); t = T(d + rel); y = np.zeros(len(t))
    for _ in range(voices): y += saw(f * 2 ** (R.g.normal(0, 8) / 1200) * (1 + .0065 * np.sin(TAU * U(4.5, 5.9) * t + U(6)) * np.clip(t / .7, 0, 1) + .003 * slow(len(t), 6) - .012 * np.exp(-t / .06)), U(1))
    y = y / voices ** .5 + noise(len(t)) * .09; s = 1.12 if m >= 60 else .96; return norm(shape(y, morph(v0, v1, lambda q: np.sin(np.clip(q / d, 0, 1) * np.pi) ** 1.2, s, .0015)), .5) * envl(t, d, atk, rel) * vel
def glow(m, d, vel=.6, atk=1.2, rel=1.8, dark=1.5, wid=.004):
    """흐릿한 배음 구름(무작위 위상 스펙트럼) — 스테레오"""
    f = hz(m); n = int((d + rel) * SR); fr = sf.rfftfreq(n, 1 / SR); H = sum(k ** -dark * np.exp(-((fr - f * k) / (f * k * wid + .35)) ** 2) for k in range(1, 13) if f * k < 7000); o = [norm(sf.irfft(H * np.exp(1j * R.g.uniform(0, TAU, len(fr))), n), .4) for _ in (0, 1)]; return np.array(o) * envl(T(n / SR + 1)[:n], d, atk, rel) * vel
def legato(notes, kind='viol', vel=.6, glide=.045, vibd=.007):
    """이어 부르는 독주선: notes=[(시작초, 길이, 음)] → 활 긋는 비올 / 피리"""
    t0 = notes[0][0]; end = max(a + b for a, b, _ in notes) - t0; t = T(end + .9); f = np.zeros(len(t)); a = np.zeros(len(t)); v = np.zeros(len(t))
    for q, d, m in notes: i = int((q - t0) * SR); f[i:] = np.log2(hz(m)); u = t[i:] - (q - t0); k = u < d; a[i:][k] = (np.clip(u / .09, 0, 1) * (.72 + .28 * np.sin(np.pi * np.clip(u / d, 0, 1))) * np.clip((d - u) / .05, .35, 1))[k]; a[i:][~k] = 0; v[i:] = np.clip((u - .22) / .5, 0, 1)
    f = 2 ** nd.gaussian_filter1d(f, glide * SR / 2, mode='nearest'); a = sg.lfilter([1 - np.exp(-1 / (.035 * SR))], [1, -np.exp(-1 / (.035 * SR))], a); f = f * (1 + vibd * v * np.sin(TAU * np.cumsum(5.3 + .4 * slow(len(t), 1.5)) / SR) + .0015 * slow(len(t), 5)); n = noise(len(t))
    if kind == 'viol': y = saw(f) + .4 * saw(f * 1.0018, .4) + n * .16; y = lp(y, 3600, 2); y = .5 * y + .9 * bp(y, 260, 460, 1) + .7 * bp(y, 480, 760, 1) + .5 * bp(y, 1700, 2700, 1); y = y * (.5 + .5 * a)
    else: ph = TAU * np.cumsum(f) / SR; y = np.sin(ph) + .28 * a * np.sin(2 * ph + .4) + .10 * a * np.sin(3 * ph) + .035 * np.sin(4 * ph); y += shape(n, lambda q, g: lobe(g, np.interp(q, t, f), .18) + .25 * lobe(g, np.interp(q, t, f) * 2.6, .5)) * .55
    return y * a * vel * .42
def harp(m, d=3., vel=.7, br=.42):
    """류트·하프: 뜯은 줄 + 나무통 울림"""
    f = hz(m); y = pluck(f, d, .9985 - .0012 * (f / 440), br + .12 * (1 - vel), U(.13, .2)); y = lp(y, 2200 + 4200 * vel + f, 1); y = y + .6 * bp(y, 170, 300, 1) + .35 * bp(y, 480, 720, 1); k = T(.05); put(y, bp(noise(len(k)), 600, 3000, 1) * np.exp(-k / .005), 0, .10 * vel); return y * vel * .8
def taiko(vel=.8, f=56, dec=.42, slap=1.):
    t = T(1.5); y = np.zeros(len(t)); r = np.array([1, 1.59, 2.14, 2.30, 2.65, 2.92, 3.5]); a = np.array([1, .75, .5, .4, .35, .25, .2])
    for q, g in zip(r, a): y += g * np.sin(TAU * f * q * (t + .34 * vel * .035 * (1 - np.exp(-t / .035))) + U(1)) * np.exp(-t / (dec / q ** 1.1))
    s = T(.09); put(y, lp(noise(len(s)), 900 + 2600 * vel, 1) * np.exp(-s / .011), 0, 1.7 * vel * slap); put(y, bp(noise(len(s)), 180, 520, 1) * np.exp(-s / .028), 0, 1.6 * slap); y *= 1 - np.exp(-t / .0008); return sat(y * .7, 1.2 + 1.2 * vel) * vel * .8
def rim(vel=.6): b = np.zeros(int(.12 * SR)); put(b, bone(U(820, 1050)), 0, 1.); put(b, click(.003), 0, .6); return b * vel * .5
def shaker(vel=.5): t = T(.09); return bp(noise(len(t)), 4500, 12500, 1) * ad(t, .008, .018) * vel * .5
def chains(vel=.5): b = np.zeros(int(.3 * SR)); [put(b, clink(np.exp(U(7.2, 8.1)), .18, .85, 4), U(.03), U(.4, 1)) for _ in range(5)]; return b * vel * .28
def crash(vel=.6, d=2.6): t = T(d); return (bp(noise(len(t)), 2500, 13000, 1) * np.exp(-t / .55) * .6 + modal(d, np.exp(R.g.uniform(6.2, 9.2, 46)), R.g.uniform(.2, 1, 46) * .08, R.g.uniform(.2, .9, 46))) * (1 - np.exp(-t / .002)) * vel * .55
def swell(d, vel=.5, c=3800): t = T(d); return paint(d, lambda q, f: (q / d) ** 2.6 * lobe(f, c * (.35 + .65 * q / d), 1.1)) * np.clip((d - t) / .03, 0, 1)[:int(d * SR)] * vel * .5
def subboom(vel=.8): return put(thump(1.8, 92, 34, .09, .42, 2.), thump(.5, 210, 88, .03, .07, 2), 0, .35) * vel
def lufs(x):
    k = kfilt(np.concatenate([x[:, -SR:], x], 1))[:, SR:]; p = (k ** 2).sum(0); n, h = int(.4 * SR), int(.1 * SR); c = np.concatenate([[0], np.cumsum(p)]); q = (c[n::h] - c[:-n:h][:len(c[n::h])]) / n; L = -.691 + 10 * np.log10(q + 1e-12); q = q[L > -70]; L = L[L > -70]; g = -.691 + 10 * np.log10(q.mean()) - 10; return -.691 + 10 * np.log10(q[L > g].mean())
def eqc(x, *pts):
    """고리형 EQ: (Hz, dB) 점들을 로그 보간"""
    f = np.maximum(sf.rfftfreq(x.shape[1], 1 / SR), 5); g = np.interp(np.log(f), [np.log(p[0]) for p in pts], [p[1] for p in pts]); return sf.irfft(sf.rfft(x, axis=1) * 10 ** (g / 20), x.shape[1], axis=1)
def finalise(x, L, glue=2., eq=None, wide=1.):
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2; s = s - nd.gaussian_filter1d(s, SR / 150 / 4, mode='wrap'); x = np.stack([m + s * wide, m - s * wide])                           # 저음은 가운데로
    x = eqc(x, (20, -14), (32, -2), (60, 0), (220, 0), (330, -1.5), (600, 0), (2500, .8), (6000, 1.8), (12000, 2.2), (15800, 0)); x = eqc(x, *eq) if eq else x; x = x * 10 ** ((L - lufs(x)) / 20)
    e = np.sqrt(nd.uniform_filter1d((x ** 2).mean(0), int(.09 * SR), mode='wrap')) + 1e-6; th = np.sqrt((x ** 2).mean()) * 1.25; g = np.minimum(1, (th / e) ** (1 - 1 / glue)); x = x * nd.gaussian_filter1d(g, .02 * SR, mode='wrap')
    a, b = SR, SR // 4
    for _ in range(3): y = np.concatenate([x[:, -a:], x, x[:, :b]], 1) * 10 ** ((L - lufs(x)) / 20); x = limit(y, .84, .002, .09)[:, a:-b]
    return x

def bowm(m, d, vel=.6, atk=.4):
    """활로 그은 쇠: 때리는 순간 없이 천천히 부풀었다 스러지는, 배음이 어긋난 긴 울음"""
    f = hz(m); n = int(d * 1.35 * SR); t = np.arange(n) / SR; s = saw(f * (1 + .0022 * slow(n, 5) + .0012 * slow(n, 28)), U(1)) + noise(n) * .5; pk = [(f * r, a) for r, a in ((1, 1), (2, .7), (2.76, .45), (4.1, .34), (5.4, .22), (8.9, .08)) if f * r < SR * .45]
    y = norm(shape(s, lambda q, g: sum(a / (1 + ((g - p) / (p * .012 + 14)) ** 2) for p, a in pk), 2048)) * (1 + .26 * np.clip(slow(n, 9), -2, 2)); return y * np.sin(np.clip(t / (d * atk), 0, 1) * np.pi / 2) ** 2 * np.exp(-np.maximum(t - d * .72, 0) / (d * .16)) * np.clip((n / SR - t) / .05, 0, 1) * vel * .55
def omen(m, d, vel=.7): x = bowm(m, max(d, 1.2), vel * .6, .45); h = harp(m, 3.2, vel, .46); y = np.zeros(max(len(x), len(h))); y[:len(x)] += x; y[:len(h)] += h; return y                     # 동기를 부르는 소리: 굵은 줄을 뜯고 쇠가 뒤따라 운다

WHI = .055
def m_title():
    """♩=60, 16마디 64초. 2초에 한 번 뛰는 심장, 속삭이는 목소리, 합창, 낮은 현, 비올 독주"""
    B = 4.; X = Mix(16 * B); bass = [38, 38, 38, 38, 38, 39, 33, 33, 34, 33, 31, 29, 39, 33, 38, 38]
    ch = [(57, 62, 65), (57, 62, 64), (58, 62, 65), (58, 62, 67), (57, 62, 69), (58, 63, 67), (57, 62, 67), (57, 61, 64), (58, 62, 65), (57, 60, 65), (58, 62, 67), (57, 62, 69), (58, 62, 67), (55, 61, 64), (57, 62, 65), (57, 64, 65)]
    dyn = [.35, .4, .45, .55, .6, .75, .7, .6, .7, .8, .9, .85, .8, .65, .5, .38]
    for i, (b, c, v) in enumerate(zip(bass, ch, dyn)):
        t = i * B
        for j, m in enumerate(c): X.add(vox(m, B * 1.02, v * (.9 if j < 2 else 1.), 'oo', ['oh', 'ah'][v > .6], 1.1, 1.6), t + hum(20), .52, (j - 1) * .55, .8, 'cath')
        X.add(strn(b, B, .55 + v * .4, .7, 1.2), t + hum(), .44, .12, .35); X.add(strn(b + 12, B, .3 + v * .4, .8, 1.2), t + hum(), .40, -.25, .4); X.add(strn(c[0] - (12 if c[0] - 12 > b + 9 else 0), B, .25 + v * .35, 1., 1.3), t + hum(), .26, .35, .4)
        if i in (0, 4, 8, 12): X.add(subboom(.6), t, .55, 0, .5, 'cath'); X.add(vox(38, 6.5, .9, 'oo', 'aw', 2.2, 2.4, 6), t, .40, -.1, .8, 'cath'); X.add(bowm(38, 8., .8, .35), t, .42, .15, .7, 'cath')
        for q in (0, 2): X.add(X.rr('hb', 4, lambda: beat(1., .34, .8)), t + q + hum(8), .58 * (.62 + .38 * v) * [1, .9][q // 2], 0, .30)                      # 느린 심장
    X.add(glow(26, 60, .5, 6, 4, 1.1), 0, .55, 0, .2); X.add(glow(38, 60, .35, 6, 4, 1.2), 0, .4, 0, .2)
    mot = lambda t, ms, g, st=1., up=0, pan=.2: [X.add(lp(omen(m + up, st * 1.5, .8), 1900, 2), t + k * st + hum(14), 2.1 * g * [1, .85, .9, 1][k % 4], pan + [-.3, .1, -.1, .3][k % 4], .75, 'cath') or X.add(vox(m - 12, st * 1.1, .8, 'oo', 'aw', .4 * st, 1.3, 5), t + k * st, 1.5 * g, -pan, .9, 'cath') for k, m in enumerate(ms)]
    mot(0, (62, 65, 63, 57), .30, 1.); mot(4 * B, (69, 62), .17, 2., 0, -.3); mot(6 * B, (74, 77, 75, 69), .13, 1., 0, -.2); mot(8 * B + 2, (74,), .13); mot(10 * B, (70, 69, 67), .15, 1.); mot(12 * B, (62, 65, 63, 57), .27, 1.); mot(14 * B, (69, 74), .13, 2.)
    ln = [(4, 0, 2, 57), (4, 2, 1, 62), (4, 3, 1, 64), (5, 0, 3, 67), (5, 3, 1, 65), (6, 0, 2, 64), (6, 2, 2, 62), (7, 0, 2.6, 61), (8, 0, 2, 62), (8, 2, 1, 65), (8, 3, 1, 70), (9, 0, 3, 69), (9, 3, 1, 67), (10, 0, 1, 70), (10, 1, 1, 69), (10, 2, 2, 67), (11, 0, 3, 65), (11, 3, 1, 64), (12, 0, 2, 63), (12, 2, 2, 62), (13, 0, 3.6, 61), (14, 0, 3.4, 62)]
    for a, b, v in ((0, 8, .62), (8, 18, .8), (18, 22, .6)): p = [(q[0] * B + q[1] + .02, q[2], q[3]) for q in ln[a:b]]; X.add(legato(p, 'viol', v), p[0][0], .40, .22, .45)
    for t, d, k, p, g in ((2.6, 1.5, 7, -.8, 1.), (6.9, 1.1, 5, .85, .8), (9.4, 1.9, 9, -.3, .9), (13.2, 1.3, 6, .6, 1.), (18.7, 1.6, 7, -.9, .9), (22.5, 1.2, 5, .4, .8), (29., 1.8, 8, .9, 1.), (35.4, 1.3, 6, -.7, .8), (39.1, 1.7, 8, .2, .9), (45.6, 1.4, 6, -.5, 1.), (49.8, 2.0, 9, .8, 1.), (53.7, 1.2, 5, -.9, .9), (56.6, 1.8, 8, .3, 1.), (60.3, 1.5, 7, -.4, .9)): X.add(whisp(d, k, U(.82, 1.05)), t, WHI * g, p, 1.1, 'cath'); X.add(whisp(d * 1.1, k, U(.72, .85)), t + U(.1, .5), WHI * .6 * g, -p, 1.4, 'cath')      # 속삭이는 목소리들
    n = X.n - X.n % 256; w = [shape(noise(n), lambda t, f: lobe(f, 420 * 2 ** (.7 * np.sin(TAU * t / 32 + p) + .4 * np.sin(TAU * t * 3 / 64)), .5) * (.5 + .5 * np.sin(TAU * t / 21.333 + p)) ** 2, 1024, True) for p in (0, 1.3)]; X.add(np.array(w), 0, .12, 0, .3)
    return X.out(), -16., 1.8, ((30, -5), (90, -3), (200, -1), (450, 0), (1000, 3), (2500, 8), (6000, 12), (14000, 13))

def m_camp():
    """3/4, ♩=84, 32마디. 류트 아르페지오와 피리, 부드러운 현"""
    b = 60 / 84; B = 3 * b; X = Mix(32 * B); D = dict(Dm=(38, 57, 62, 65), DmF=(41, 57, 62, 65), Bb=(34, 58, 62, 65), FA=(33, 57, 60, 65), F=(41, 57, 60, 65), Gm=(31, 58, 62, 67), GmB=(34, 58, 62, 67), Asus=(33, 57, 62, 64), A=(33, 57, 61, 64), A7=(33, 55, 61, 64), CE=(40, 55, 60, 67), C=(36, 55, 60, 64), Am=(36, 57, 60, 64), Dm9=(38, 57, 64, 65))
    prog = 'Dm Dm9 Bb FA Gm DmF Asus A Dm CE F Bb Gm GmB A7 Dm F CE Dm Am Bb FA Gm A Dm C Bb FA Gm A7 Dm Dm9'.split(); pat = [(0, 0, .95), (.5, 1, .55), (1, 2, .65), (1.5, 3, .6), (2, 2, .55), (2.5, 1, .5)]
    for i, c in enumerate(prog):
        v = D[c]; t = i * B; bv = .78 if 16 <= i < 24 else .7
        for q, k, g in pat:
            if i in (7, 31) and q > 1.6: continue
            X.add(harp(v[k] + (0 if k else 12), 3.4 if k == 0 else 2.6, g * bv * U(.88, 1.1), .42), t + q * b + hum(16) + (.03 * q if i in (7, 15, 23, 31) else 0), .50, -.32 + .12 * k, .28, 'hall')
        X.add(harp(v[0], 3.8, .6 * bv), t + hum(), .42, -.15, .2)
        for j, m in enumerate(v[1:]): X.add(vox(m, B, .5, 'oo', 'oh', .8, 1.2, 4), t + hum(30), .21 if i < 8 else .28, (j - 1) * .6, .6)
        X.add(strn(v[0] + (12 if v[0] < 36 else 0), B, .45, .5, .9), t, .24, .2, .4); X.add(strn(v[2], B, .35, .7, 1.), t, .22, -.4, .5)
    mel = [(0, 0, 1, 74), (0, 1, 1, 77), (0, 2, 1, 76), (1, 0, 2.6, 69), (2, 0, 1, 70), (2, 1, 1, 74), (2, 2, 1, 77), (3, 0, 2, 76), (3, 2, 1, 72), (4, 0, 1.5, 74), (4, 1.5, .5, 72), (4, 2, 1, 70), (5, 0, 2.6, 69), (6, 0, 1, 67), (6, 1, 1, 69), (6, 2, 1, 64), (7, 0, 2.6, 61),
           (8, 0, 1, 74), (8, 1, 1, 77), (8, 2, 1, 76), (9, 0, 2, 79), (9, 2, 1, 76), (10, 0, 1.5, 81), (10, 1.5, .5, 79), (10, 2, 1, 77), (11, 0, 2.6, 74), (12, 0, 1, 70), (12, 1, 1, 74), (12, 2, 1, 79), (13, 0, 1.5, 77), (13, 1.5, .5, 76), (13, 2, 1, 74), (14, 0, 1, 73), (14, 1, 1, 76), (14, 2, 1, 69), (15, 0, 2.8, 74),
           (24, 0, 1, 74), (24, 1, 1, 77), (24, 2, 1, 76), (25, 0, 2, 72), (25, 2, 1, 67), (26, 0, 1, 70), (26, 1, 1, 74), (26, 2, 1, 77), (27, 0, 2.6, 76), (28, 0, 1, 74), (28, 1, 1, 70), (28, 2, 1, 67), (29, 0, 1.5, 69), (29, 1.5, .5, 67), (29, 2, 1, 64), (30, 0, 2.8, 62), (31, 0, 2.8, 69)]
    for i, q, d, m in mel: X.add(harp(m, 2.8, U(.6, .78), .34), i * B + q * b + hum(14), .88, .30, .42)
    fl = [(16, 0, 2, 72), (16, 2, 1, 74), (17, 0, 1.5, 76), (17, 1.5, .5, 74), (17, 2, 1, 72), (18, 0, 2, 74), (18, 2, 1, 69), (19, 0, 2.8, 72), (20, 0, 1, 70), (20, 1, 1, 72), (20, 2, 1, 74), (21, 0, 2, 77), (21, 2, 1, 76), (22, 0, 1.5, 74), (22, 1.5, .5, 72), (22, 2, 1, 70), (23, 0, 2.7, 73)]
    for a, z in ((0, 8), (8, 17)): p = [(i * B + q * b + .02, d * b, m) for i, q, d, m in fl[a:z]]; X.add(legato(p, 'flute', .72, .04, .006), p[0][0], .34, .10, .55)
    p = [(i * B + q * b, d * b, m - 12) for i, q, d, m in ((8, 0, 6, 69), (10, 0, 3, 72), (11, 0, 3, 70), (12, 0, 3, 70), (13, 0, 3, 67), (14, 0, 3, 64), (15, 0, 2.8, 65))]; X.add(legato(p, 'viol', .45), p[0][0], .42, -.35, .5)
    for i, m, g in ((0, 62, .16), (8, 74, .09), (16, 65, .12), (24, 62, .13), (31, 57, .10)): X.add(vox(m - 12, B * 1.5, .8, 'oo', 'oh', 1.0, 1.8, 5), i * B, 3.0 * g, .45, .8, 'cath'); X.add(harp(m - 12, 4., .7, .5), i * B, 2.6 * g, -.3, .6, 'cath')
    return X.out(), -16., 1.6

DP = [('D', 38, (50, 57, 65))] * 4 + [('E', 39, (51, 58, 67))] * 2 + [('D', 38, (50, 57, 65))] * 2 + [('B', 34, (50, 58, 65))] * 2 + [('G', 31, (50, 58, 67))] * 2 + [('E', 39, (51, 58, 63))] * 2 + [('A', 33, (52, 58, 61))] * 2      # dark·battle 공통 화성 16마디
def m_dark():
    """♩=100, 32마디 76.8초. 배회하는 던전: 울림 구름, 멀리서 우는 쇠와 낮은 합창, 희미한 맥박, 불안한 선율 조각"""
    b = .6; B = 2.4; X = Mix(32 * B)
    for r in (0, 16):
        i = 0
        while i < 16:
            k, bs, c = DP[i]; n = 1
            while i + n < 16 and DP[i + n][0] == k: n += 1
            t = (r + i) * B; d = n * B; X.add(glow(bs, d, .8, 1.6, 2.4, 1.0), t, .62, 0, .15); X.add(glow(bs - 12 if bs > 36 else bs, d, .7, 1.6, 2.4, .9), t, .42, 0, .1)
            for j, m in enumerate(c): X.add(glow(m, d, .5, 2., 2.6, 1.35), t, .28 + (.06 if r else 0), 0, .5, 'cath')
            if r or i >= 8: [X.add(vox(m, d * .8, .55, 'oo', 'oh', d * .35, d * .3 + .6, 5), t + .1, .30, (j - 1) * .7, .9, 'cath') for j, m in enumerate(c)]
            if i in (4, 12, 14): X.add(strn(c[2] + 12, d, .32, d * .5, 1.2, 4, .8), t, .34, .5, .8, 'cath'); X.add(strn(c[1] + 12, d, .30, d * .5, 1.2, 4, .8), t, .30, -.5, .8, 'cath')
            i += n
    for i in range(32):                                                                                                # 심장처럼 희미한 맥박
        for q, g in ((0, 1.), (1.5, .55)) if i % 4 != 3 else ((0, 1.), (1.5, .5), (3, .4)): X.add(X.rr('tk', 3, lambda: lp(taiko(.5, 46.2, .34, .7), 420, 1)), i * B + q * b + hum(), .36 * g, 0, .35)
    bl = lambda t, m, g, pan, d=6.: X.add(bowm(m, 2.7, 1., .40), t - .35 + hum(25), 1.9 * g, pan, 1.1, 'cath') or X.add(vox(m - 12, 1.5, .8, 'oo', 'oh', .5, 1.4, 4), t + hum(25), 3.0 * g, -pan, 1.1, 'cath')
    for t, ms, g, p in ((0, (62, 65, 63, 57), .115, -.5), (7 * B, (57, 56), .075, .6), (12 * B, (63, 62), .08, .5), (16 * B, (62, 65, 63), .11, .5), (20 * B, (67, 66), .07, -.6), (25 * B, (74, 77, 75, 69), .055, -.3), (30 * B, (61, 58), .08, .4)): [bl(t + k * 2 * b, m, g, p + .12 * k) for k, m in enumerate(ms)]
    for t in (0, 16 * B): X.add(vox(38, 7., .9, 'oo', 'aw', 2.6, 2.6, 6), t, .36, 0, .9, 'cath'); X.add(bowm(38, 8., .8, .35), t, .34, 0, .8, 'cath')
    fr = [(2, 0, 3, 69), (2, 3, 1, 70), (3, 0, 2, 69), (3, 2, 2.5, 64)], [(10, 0, 1.5, 65), (10, 1.5, 1.5, 63), (10, 3, 1, 62), (11, 0, 4, 61)], [(18, 2, 2, 69), (19, 0, 1, 70), (19, 1, 2.5, 76)], [(22, 0, 3, 74), (22, 3, 1, 73), (23, 0, 3.5, 74)], [(27, 0, 1.5, 70), (27, 1.5, 1.5, 67), (27, 3, 1, 66), (28, 0, 2, 67), (28, 2, 3, 63)]
    for j, p in enumerate(fr): q = [(i * B + a * b, d * b, m) for i, a, d, m in p]; X.add(legato(q, ['flute', 'viol'][j % 2], .5, .12, .010), q[0][0], .27, [-.4, .35, .5, -.3, .2][j], .95, 'cath')
    for _ in range(26): t = U(0, 32 * B); f = np.exp(U(6.6, 7.6)); X.add(bub(f, .05) * .5, t, .30 * U(.3, 1), U(-.8, .8), 1.4, 'cath')                      # 물방울
    for t in (5.5 * B, 14.6 * B, 21.2 * B, 29.4 * B): d = 3.4; f = U(300, 420); X.add(modal(d, f * np.array([1, 1.41, 2.09, 2.73, 3.9, 5.2]), [1, .8, .7, .5, .3, .2], [1.5, 1.2, 1, .8, .5, .3]) * np.sin(np.pi * np.clip(T(d) / d, 0, 1)) ** 2 * (1 + .5 * slow(int(d * SR), 9)), t, .066, U(-.7, .7), 1.2, 'cath')      # 멀리서 쇠 긁는 소리
    for t, d in ((3 * B, 2.4), (15 * B, 2.4), (23 * B, 2.4), (31 * B, 2.4)): X.add(swell(d, .5, 1500), t, .32, U(-.4, .4), .8, 'cath')
    n = X.n; w = [shape(noise(n), lambda t, f: lobe(f, 330 * 2 ** (.8 * np.sin(TAU * t / 38.4 + p) + .4 * np.sin(TAU * t / 15.36)), .45) * (.45 + .55 * np.sin(TAU * t / 25.6 + p)) ** 2 + .25 * lobe(f, 95, .6), 1024, True) for p in (0, 1.7)]; X.add(np.array(w), 0, .25, 0, .3)
    return X.out(), -18., 1.5, ((30, -5), (90, -1), (250, 0), (900, 1), (2500, 4), (6000, 8), (14000, 10))

def m_battle():
    """dark 위에 겹치는 전투 층: 같은 빠르기·화성 16마디 38.4초"""
    b = .6; B = 2.4; s = b / 4; X = Mix(16 * B)
    big = [(0, 1), (3, .6), (6, .8), (8, .95), (11, .6), (14, .75)], [(0, 1), (3, .6), (6, .8), (10, .9), (12, .7), (14, .8)], [(0, 1), (4, .55), (6, .85), (8, .9), (11, .65), (12, .8), (14, .7), (15, .6)]
    for i in range(16):
        k, bs, c = DP[i]; t = i * B; fill = i in (7, 15); r = bs if bs >= 36 else bs + 12
        for q, v in big[2 if fill else i % 2]: X.add(X.rr(('T', v), 2, lambda: taiko(v, 46.2, .30, 1.35)), t + q * s + hum(6), .40 * v, -.12, .22)
        for q in range(16):
            if q % 4 == 2 or (q % 8 == 7) or (fill and q >= 8): v = U(.4, .62) * (1 + .5 * (fill and q >= 8) * (q - 8) / 8); X.add(X.rr('t2', 4, lambda: taiko(.7, 110, .13, 1.3)), t + q * s + hum(7), .46 * v, .45, .25)
            if q % 2 or q % 4 == 0: X.add(X.rr('sh', 4, lambda: shaker(.6)), t + q * s + hum(6), .33 * (1 if q % 4 == 0 else .6), .55, .15)
            if q in (4, 12): X.add(X.rr('rm', 4, lambda: rim(.9)), t + q * s + hum(5), .48, -.5, .35); X.add(X.rr('ch', 3, lambda: chains(.8)), t + q * s, .32, .6, .3)
        os = [r, r, r + 12, r, r + 1 if k == 'D' else r + 7, r, r + 12, r - 1 if k in 'DE' else r + 3]
        for q in range(16): m = os[(q // 2) % 8] if q % 2 == 0 else r; v = [.95, .5, .65, .5][q % 4] * (1.08 if q % 8 == 0 else 1); X.add(X.rr(('sp', m, round(v, 1)), 2, lambda: spic(m, v)), t + q * s + hum(6), .60 * v, -.34, .18); q % 4 == 0 and X.add(X.rr(('sp', m - 12, 1), 2, lambda: spic(m - 12, .9, 1.3)), t + q * s + hum(6), .44, .3, .1)
        if i % 4 == 0: X.add(subboom(.9), t, .32, 0, .3); X.add(crash(.6), t, .36, .3, .5)
        if i in (0, 4, 8, 10, 12, 14):
            for j, m in enumerate(c): X.add(vox(m, .28, .9, 'ah', 'aw', .012, .5, 5), t + hum(8), .50, (j - 1) * .7, .6); X.add(brass(m - 12, .5, .8), t + hum(8), .26, (j - 1) * .6, .35)
            X.add(brass(r - 12, 1.4, .9), t, .40, 0, .25)
        if fill: X.add(swell(B / 2, .8), t + B / 2, .42, .2, .3)
        if 8 <= i < 16: [X.add(strn(m + 12, B, .55, .15, .4, 4), t, .27, (j - 1) * .8, .5) for j, m in enumerate(c)]
    return X.out(), -17., 2.2, ((30, -7), (60, -3), (130, -1), (300, 1), (900, 3), (3000, 4), (8000, 4), (14000, 4))

def m_boss():
    """♩=132, 52마디 94.5초: 도입4 질주8 외침8 전개8 숨4 재건8 절정8 되돌이4. 처음부터 끝까지 심장이 박자를 끌고, 뛸 때마다 나머지가 움찔 눌린다"""
    b = 60 / 132; B = 4 * b; s = b / 4; X = Mix(52 * B); Hb = Mix(52 * B); pump = np.zeros(X.n); Dm, Bb, Gm, Eb, F, A, Dd = (38, (57, 62, 65)), (34, (58, 62, 65)), (31, (58, 62, 67)), (39, (58, 63, 67)), (41, (57, 60, 65)), (33, (57, 61, 64)), (38, (56, 62, 65))
    H = [Dm] * 4 + [Dm, Dm, Eb, Dm, Dm, Bb, Eb, A] + [Dm, Dm, Bb, Bb, Gm, Eb, A, A] + [Dm, Bb, Gm, Eb, Dm, F, Eb, A] + [Dd, Dm, Eb, A] + [Dm, Dm, Bb, F, Gm, Dm, Eb, A] + [Dm, Bb, F, A, Dm, Gm, Eb, A] + [Dm, Eb, Dm, A]
    E = [.45, .55, .65, .8] + [.8] * 7 + [.92] + [.9] * 8 + [.85] * 7 + [.95] + [.3, .3, .38, .55] + [.7, .72, .76, .8, .84, .88, .92, 1.] + [1.] * 8 + [.85, .8, .7, .6]
    G1 = [(0, 1), (3, .7), (6, .85), (8, .95), (10, .6), (12, .9), (14, .7)], [(0, 1), (2, .5), (3, .75), (6, .85), (8, .9), (11, .75), (12, .9), (14, .8), (15, .6)]; T3 = [0, 8 / 3, 16 / 3, 8, 32 / 3, 40 / 3]
    for i, ((bs, c), e) in enumerate(zip(H, E)):
        t = i * B; brk = 28 <= i < 32; r = bs if bs >= 36 else bs + 12; sec = 0 if i < 4 else 1 if i < 12 else 2 if i < 20 else 3 if i < 28 else 4 if i < 32 else 5 if i < 40 else 6 if i < 48 else 7; fill = i in (3, 11, 19, 27, 31, 35, 39, 43, 47, 51)
        for q, v in ((0, 1.),) if i < 2 else ((0, 1.), (8, .9)):                                                             # 두근: 첫 박과 16분음표 셋 뒤
            Hb.add(Hb.rr('hb', 5, lambda: beat(1., 3 * s, .8)), t + q * s, .78 * v * (.82 + .18 * e), 0, .30 if brk or sec in (0, 7) else .12)
            for u, k in ((0, .36), (3 * s, .22)): z = np.arange(int(.42 * SR)); j = (int((t + q * s + u) * SR) + z) % X.n; pump[j] = np.maximum(pump[j], k * np.minimum(z / (.010 * SR), 1) * np.exp(-z / (.10 * SR)) * np.clip((len(z) - z) / (.05 * SR), 0, 1))
        if not brk:
            for q, v in (G1[0] if sec in (0, 7) else [(q, [1, .7, .75][j % 3]) for j, q in enumerate(T3)] if sec == 5 and i % 2 else G1[i % 2]): X.add(X.rr(('T', round(v, 1)), 3, lambda: taiko(v, 46.2, .30, 1.35)), t + q * s + hum(6), (.20 if q in (0, 3, 8) else .36) * v * (.5 + .5 * e), -.1, .2)
            for q in range(16):
                f = fill and q >= 8; v = (.75 + .04 * (q - 8) if f else [.0, .34, .5, .34][q % 4] if sec not in (0, 7) else [0, 0, .4, 0][q % 4]) * e
                if v: X.add(X.rr('t2', 5, lambda: taiko(.75, 110, .13, 1.3)), t + q * s + hum(6), .42 * v, .42 if q % 2 else -.42, .22)
                if f and q % 2 == 0: X.add(X.rr('T', 3, lambda: taiko(.9, 73.4, .22, 1.2)), t + q * s, .26 * v, .1, .25)
                if sec in (1, 2, 3, 6): X.add(X.rr('sh', 5, lambda: shaker(.6)), t + q * s + hum(5), .33 * [1, .5, .75, .5][q % 4], .5, .12)
            for q in (4, 12): X.add(X.rr('rm', 4, lambda: rim(1.)), t + q * s, .52 * e, -.45, .35); sec in (2, 6) and X.add(X.rr('an', 3, lambda: clink(1180, .5, .85, 6) * .5), t + q * s, .18, .6, .5)
        if not brk and i >= 2:                                                                                          # 낮은 현 질주
            os = [[r, r, r + 12, r, r + 1, r, r + 3, r], [r, r + 12, r, r + 1, r, r + 7, r + 6, r + 3]][i % 2] if bs in (38, 39) else [r, r, r + 12, r, r + 7, r, r + 3 if bs == 31 else r + 4, r]
            for q in range(16): m = os[q // 2] if q % 2 == 0 else r; v = [1., .5, .7, .52][q % 4] * (.55 + .45 * e); X.add(X.rr(('sp', m, round(v, 1)), 2, lambda: spic(m, v, 1.1)), t + q * s + hum(5), .60 * v, -.36, .16); q % 2 == 0 and X.add(X.rr(('sp', m - 12, round(v, 1)), 2, lambda: spic(m - 12, v, 1.4)), t + q * s + hum(5), .46 * v, .32, .1)
        if i in (0, 4, 12, 16, 20, 28, 32, 40, 44, 48): X.add(subboom(1.), t, .34, 0, .3); X.add(crash(.8 if i != 28 else .4), t, .40, .35, .5)
        if fill and i != 27: X.add(swell(B * .75, .9), t + B * .25, .42, -.2, .3)
        st = {2: ((0, .5), (6, .3), (12, .5)), 6: ((0, 1.2), (6, .4), (8, 1.), (14, .3))}.get(sec, ((0, .6),) if sec in (1, 5) and i % 2 == 0 else ())
        for q, d in st: [X.add(X.rr(('st', m, d), 1, lambda: vox(m, d * b * 1.6, .95, 'ah', 'aw', .012, .4, 6)), t + q * s + hum(7), .44 * e, (j - 1) * .7, .5) or X.add(X.rr(('br', m, d), 1, lambda: brass(m - 12, d * b * 1.4, .85)), t + q * s + hum(7), .23 * e, (1 - j) * .6, .3) for j, m in enumerate(c)]
        if sec in (3, 5, 6): [X.add(strn(m, B, .5 + .3 * e, .12, .4, 5, 1.1), t, .23, (j - 1) * .8, .4) for j, m in enumerate(c)]
        if sec in (2, 3, 6) or i in (4, 8): X.add(brass(r - 12, B * .9, .9 * e, 5, .04), t, .42, 0, .22)
        if brk: [X.add(vox(m, B, .7, 'oo', 'ah', .5, 1., 6), t, .42, (j - 1) * .7, .9, 'cath') for j, m in enumerate(c)]; X.add(strn(bs, B, .7, .4, .8), t, .5, 0, .4)
    line = lambda ps, kind, g, pan, up=0, k=.5: [X.add(legato(p, kind, .85, .03, .006), p[0][0], g, pan, k) for p in [[(i * B + q * b, d * b * .97, m + up) for i, q, d, m in ps]]]
    th = lambda i0: [(i0, 0, 2, 62), (i0, 2, 1, 65), (i0, 3, 1, 63), (i0 + 1, 0, 3, 57), (i0 + 1, 3, 1, 58), (i0 + 2, 0, 2, 62), (i0 + 2, 2, 2, 65), (i0 + 3, 0, 4, 62), (i0 + 4, 0, 2, 67), (i0 + 4, 2, 1, 65), (i0 + 4, 3, 1, 62), (i0 + 5, 0, 3, 63), (i0 + 5, 3, 1, 62), (i0 + 6, 0, 4, 61), (i0 + 7, 0, 3.6, 64)]
    for i, q, d, m in th(12): X.add(brass(m - 12, d * b * .95, .95, 5, .05), i * B + q * b, .44, -.2, .35); X.add(brass(m, d * b * .95, .7, 3, .05), i * B + q * b, .38, .25, .4)
    m3 = [(20, 0, 3, 74), (20, 3, 1, 77), (21, 0, 2, 77), (21, 2, 2, 74), (22, 0, 3, 70), (22, 3, 1, 74), (23, 0, 4, 75), (24, 0, 2, 74), (24, 2, 2, 69), (25, 0, 3, 72), (25, 3, 1, 69), (26, 0, 2, 70), (26, 2, 2, 67), (27, 0, 3.8, 73)]
    for i, q, d, m in m3: X.add(strn(m, d * b, .85, .07, .3, 6, 1.2), i * B + q * b, .44, .2, .45); X.add(strn(m - 12, d * b, .8, .07, .3, 5, 1.1), i * B + q * b, .34, -.25, .4)
    m5 = [(32, 0, 4, 69), (33, 0, 2, 70), (33, 2, 2, 69), (34, 0, 4, 74), (35, 0, 4, 72), (36, 0, 2, 74), (36, 2, 2, 70), (37, 0, 4, 77), (38, 0, 2, 75), (38, 2, 2, 79), (39, 0, 3.8, 76)]
    for i, q, d, m in m5: X.add(strn(m, d * b, .6 + .035 * (i - 32), .10, .3, 6, 1.1), i * B + q * b, .46, .25, .5); i >= 36 and X.add(strn(m + 12, d * b, .7, .1, .3, 5, 1.1), i * B + q * b, .27, -.3, .5)
    m6 = [(40, 0, 2, 74), (40, 2, 1, 77), (40, 3, 1, 76), (41, 0, 4, 74), (42, 0, 2, 72), (42, 2, 2, 69), (43, 0, 4, 73), (44, 0, 2, 74), (44, 2, 1, 77), (44, 3, 1, 81), (45, 0, 3, 79), (45, 3, 1, 74), (46, 0, 2, 75), (46, 2, 2, 79), (47, 0, 3.8, 76)]
    for i, q, d, m in m6: X.add(vox(m, d * b, 1., 'ah', 'ah', .05, .4, 7), i * B + q * b, .78, .1, .6); X.add(vox(m - 12, d * b, .9, 'ah', 'oh', .05, .4, 6), i * B + q * b, .56, -.3, .5); X.add(strn(m, d * b, .9, .06, .3, 6, 1.3), i * B + q * b, .37, .3, .4)
    for i0, g in ((0, .34), (28, .34), (48, .30)):                                                                      # 동기 D–F–E♭–A: 낮은 합창과 호른, 뜯은 줄
        for k, m in enumerate((62, 65, 63, 57)): t = (i0 + k // 2) * B + (k % 2) * 2 * b; p = [-.3, .3, -.15, .15][k]; X.add(vox(m - 12, 2 * b, .9, 'oh', 'aw', .10, .8, 6), t, 1.25 * g, p, .8, 'cath'); X.add(brass(m - 12, 2 * b * .92, .75, 4, .09), t, .85 * g, -p, .5); X.add(omen(m, 1.3, .8), t, 1.2 * g, p, .6, 'cath')
        for k, a in ((0, .42), (2, .34)): X.add(vox(38, 1.8 * B, .9, 'oo', 'aw', .5, 1.4, 6), (i0 + k) * B, 1.1 * a, 0, .7, 'cath'); X.add(bowm(38, 2 * B, .9, .25), (i0 + k) * B, a, 0, .6, 'cath')
    for i in range(40, 48):                                                                                              # 절정: 뜯은 줄과 끊는 현의 네 음 고리
        for k, m in enumerate({38: (74, 77, 75, 69), 34: (74, 77, 74, 70), 41: (72, 77, 72, 69), 33: (73, 76, 73, 69), 31: (74, 79, 74, 70), 39: (75, 79, 75, 70)}[H[i][0]]): x = 1.0 * harp(m, 1.5, .9, .36); put(x, spic(m, .8, 1.4), 0, .7); X.add(x, i * B + k * b + hum(8), .30, [-.5, .5, -.3, .3][k], .5)
    for i in (12, 16, 20, 24, 32, 36): X.add(bowm(50, 1.5 * B, .9, .12), i * B, .34, .1, .6, 'cath')
    pump = nd.gaussian_filter1d(pump, .003 * SR, mode='wrap'); return X.out() * (1 - pump) + Hb.out(), -15.5, 2.2, ((30, -6), (60, -3), (130, -1), (300, 1), (900, 2), (3000, 3), (8000, 3), (14000, 4))
MUS = dict(title=('m_title', 112), camp=('m_camp', 112), dark=('m_dark', 112), battle=('m_battle', 112), boss=('m_boss', 128)); MPRE, MPOST = .15, .30
def render(name):
    global SR
    keep = SR; SR = MSR; seed('music ' + name); x, *p = globals()[MUS[name][0]](); x = finalise(x, *p); SR = keep; return x
def build_music(names):
    global SR
    for n in names or MUS:
        t0 = time.time(); x = render(n); keep = SR; SR = MSR; a, b = int(MPRE * SR), int(MPOST * SR); f = os.path.join(OUT, f'm_{n}.mp3'); encode(np.concatenate([x[:, -a:], x, x[:, :b]], 1), f, MUS[n][1]); tb = load_table(); tb.setdefault('music', {})[n] = {'f': f'm_{n}.mp3', 'pre': MPRE, 'len': x.shape[1] / SR}
        json.dump(tb, open(os.path.join(OUT, 'table.json'), 'w'), separators=(',', ':')); print(f'{n}: {x.shape[1] / SR:.3f}s {lufs(x):.1f} LUFS 피크 {np.abs(x).max():.2f} {os.path.getsize(f) // 1024}KB  {time.time() - t0:.0f}s', flush=True); SR = keep

if __name__ == '__main__':
    a = sys.argv[1:]; os.makedirs(OUT, exist_ok=True)
    if not a or a[0] == 'sfx': build_sfx()
    if not a or a[0] == 'music': build_music(a[1:])
    if a and a[0] == 'wav':
        os.makedirs('/tmp/audio/wav', exist_ok=True)
        for q in a[1:]: x = np.atleast_2d(make(q)); ff(['-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', f'/tmp/audio/wav/{q}.wav'], x.T.astype('<f4').tobytes())
