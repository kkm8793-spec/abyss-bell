"""조각 → 게임 모델. python3 sculpt/build.py <kind> [텍스처크기] [삼각형배율] [final]
final: 2배 크기로 굽고 줄여서 선명하고 깨끗하게(3~4배 느림). 작업 중에는 빼고, 마지막에만 붙인다.
결과: mdl/<kind>.mpk(중간 파일 .bin), _a.webp(색) _n.webp(노멀xy+발광) _m.webp(그늘,거칠기,금속)"""
import json, os, struct, subprocess, sys, time, pathlib
import numpy as np, cv2, xatlas, fast_simplification as fs
from scipy.spatial import cKDTree
R = pathlib.Path(__file__).resolve().parent.parent; os.chdir(R); kind = sys.argv[1]; FINAL = 'final' in sys.argv; sys.argv = [a for a in sys.argv if a != 'final']; sys.path.insert(0, 'sculpt'); SS = 2 if FINAL else 1; os.environ['SC_AO'] = '11' if FINAL else '12'; S = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
O = R / 'sculpt/out' / kind; t0 = time.time(); say = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)
subprocess.check_call(['node', 'sculpt/bind.mjs', kind]); exe = str(O / 'tool'); subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-std=c++17', '-w', f'-I{O}', '-Isculpt', f'sculpt/{kind}.cpp', '-o', exe]); say('컴파일')
bind = json.load(open(O / 'bind.json')); B = bind['bones']; BM = np.array(bind['B'], np.float64).reshape(-1, 4, 4).transpose(0, 2, 1); plist = [l.split() for l in subprocess.check_output([exe, 'list'], text=True).splitlines()]
subprocess.check_call([exe, 'mesh', str(O)]); say('표면 추출', len(plist), '부품')
# 뼈 선분(자동 가중치용): (뼈, 시작, 끝, 반지름)
pos = lambda b: BM[b][:3, 3]; seg = []
hdr = open(O / 'bind.h').read(); val = lambda n: float(hdr.split(f'const float {n}=')[1].split('f;')[0]); Y = lambda y: np.array([0, y, 0.])
beast = bind.get('beast'); mir = bind.get('mirror', 1); soft = .015 if beast else .016
if not beast: seg += [(B['pelvis'], Y(val('HIP') - .06), Y(val('WAIST')), .12), (B['waist'], Y(val('WAIST')), Y(val('CHEST')), .12), (B['chest'], Y(val('CHEST')), Y(val('NECK') - .06), .15), (B['head'], Y(val('NECK') + .02), Y(val('NECK') + .2), .08)]
for s in 'LR':
    u, f, h, t, n, ft = (B[k + s] for k in ('ua', 'fa', 'hd', 'th', 'sn', 'ft')); a, y = pos(u), BM[u][:3, 1]; seg += [(u, a + y * .035, a + y * val('UA'), .05), (f, a + y * val('UA'), a + y * (val('UA') + val('FA') - .07), .04), (h, pos(h) - y * .05, pos(h) + y * .06, .035)]
    a, y = pos(t), BM[t][:3, 1]; seg += [(t, a + y * .05, a + y * val('TH'), .08), (n, a + y * val('TH'), a + y * (val('TH') + val('SN') - .03), .05), (ft, pos(ft), pos(ft) + [0, -.04, .1], .04)]
if beast: # 네발짐승 척추. 다리는 위 선분을 그대로 쓰되 앞다리를 가늘게
    pe, sp, ch, ne, he = (np.array(beast[k], np.float64) for k in ('pel', 'spi', 'che', 'nek', 'hed')); z = lambda d: np.array([0, 0, d]); seg = [(b, a, c, {0: .018, 1: .02, 2: .03}[(b - B['uaL']) % 3] + (.022 if b >= B['thL'] and (b - B['uaL']) % 3 == 0 else 0)) for b, a, c, r in seg if b >= B['uaL']]
    seg += [(B['pelvis'], pe - z(.12), pe + z(.14), .1), (B['spine'], sp - z(.13), sp + z(.11), .085), (B['chest'], ch - z(.15), ch + z(.1), .13), (B['chest'], ch - [0, .12, .16], ch + [0, -.12, .06], .1), (B['neck'], ne + z(.02), ne * .3 + he * .7, .08), (B['head'], he + z(.03), he + z(.26), .06)]
belly = bind.get('belly')
def auto(P, mask):
    if belly and mask >> belly['bone'] & 1: # 부푸는 배: 가운데는 배 뼈, 가장자리로 갈수록 몸통 뼈
        b, w = auto(P, mask & ~(1 << belly['bone'])); d = np.linalg.norm((P - belly['c']) / belly['r'], axis=1); k0, k1 = belly['k']; t = np.clip((d - k0) / (k1 - k0), 0, 1); k = 1 - t * t * (3 - 2 * t); b = b.copy(); w = w.copy(); b[:, 3] = belly['bone']; w[:, 3] = 0; w /= np.maximum(w.sum(1, keepdims=True), 1e-9); w *= (1 - k)[:, None]; w[:, 3] = k; return b, w
    use = [q for i, q in enumerate(seg) if not mask or mask >> q[0] & 1]; D = []
    for b, a, c, r in use: ba = c - a; h = np.clip(((P - a) @ ba) / (ba @ ba), 0, 1); D.append(np.linalg.norm(P - a - h[:, None] * ba, axis=1) - r)
    D = np.array(D).T; W = np.exp(-(D - D.min(1, keepdims=True)) / soft); ix = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, ix, 1); w[w < .03] = 0; w /= w.sum(1, keepdims=True); b = np.array([q[0] for q in use])[ix]
    if b.shape[1] < 4: b = np.pad(b, ((0, 0), (0, 4 - b.shape[1]))); w = np.pad(w, ((0, 0), (0, 4 - w.shape[1])))
    return b, w
def cloth(P, c):
    n, m, cl = c['cols'], c['rows'], c['closed']; r = np.array(c['rest']).reshape(m, n, 3); r2 = np.concatenate([r, r[:, :1]], 1) if cl else r; nc = r2.shape[1]; q = 24; U = np.linspace(0, nc - 1, (nc - 1) * q + 1); V = np.linspace(0, m - 1, (m - 1) * q + 1); uu, vv = np.meshgrid(U, V); c0 = np.minimum(uu.astype(int), nc - 2); r0 = np.minimum(vv.astype(int), m - 2); s = (uu - c0)[..., None]; t = (vv - r0)[..., None]
    G = (r2[r0, c0] * (1 - s) + r2[r0, c0 + 1] * s) * (1 - t) + (r2[r0 + 1, c0] * (1 - s) + r2[r0 + 1, c0 + 1] * s) * t; k = cKDTree(G.reshape(-1, 3)).query(P)[1]; u, v = uu.ravel()[k], vv.ravel()[k]; c0 = np.minimum(u.astype(int), nc - 2); r0 = np.minimum(v.astype(int), m - 2); s = u - c0; t = v - r0; c1 = (c0 + 1) % n; b0 = c['bone0']
    return np.stack([b0 + r0 * n + c0, b0 + r0 * n + c1, b0 + (r0 + 1) * n + c0, b0 + (r0 + 1) * n + c1], 1), np.stack([(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t], 1)
atlas = xatlas.Atlas(); low = []; tot = 0; raws = []
for i, (name, bm, tr, tx, mask) in enumerate(plist):
    raw = open(O / f'p{i}.bin', 'rb').read(); nv, nt = struct.unpack('ii', raw[:8]); V = np.frombuffer(raw, np.float32, nv * 3, 8).reshape(-1, 3); F = np.frombuffer(raw, np.int32, nt * 3, 8 + nv * 12).reshape(-1, 3)
    if nt < 8: say('빈 부품!', name); continue
    used = np.unique(F); mp = np.full(nv, -1); mp[used] = np.arange(len(used)); V = V[used]; F = mp[F]; want = int(int(tr) * K)
    if len(F) > want: V, F = fs.simplify(V.astype(np.float32), F.astype(np.int32), target_count=want, agg=4)
    raws.append((i, bm, tx, mask, np.asarray(V, np.float32), np.asarray(F, np.int64)))
ids = np.concatenate([np.full(len(r[4]), r[0], np.int32) for r in raws]); allv = np.concatenate([r[4] for r in raws]); open(O / 'snap.bin', 'wb').write(struct.pack('i', len(ids)) + ids.tobytes() + allv.astype(np.float32).tobytes()); subprocess.check_call([exe, 'snap', str(O)]); sn = np.frombuffer(open(O / 'snapped.bin', 'rb').read(), np.float32).reshape(2, -1, 3); at = 0
for i, bm, tx, mask, V, F in raws:
    V0 = V.astype(np.float64); V = sn[0][at:at + len(V0)].astype(np.float64); G = sn[1][at:at + len(V0)].astype(np.float64); at += len(V0)
    # 투영하다 뒤집힌 삼각형의 꼭짓점은 원래 자리로
    fa = np.cross(V0[F[:, 1]] - V0[F[:, 0]], V0[F[:, 2]] - V0[F[:, 0]]); fb = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); badv = np.unique(F[(fa * fb).sum(1) <= .2 * np.linalg.norm(fa, axis=1) * np.linalg.norm(fb, axis=1)]); V[badv] = V0[badv]
    V = np.asarray(V, np.float64); F = np.asarray(F, np.int64); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-12; F = F[ok]; fn = fn[ok]; N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; k = np.clip((N * G).sum(1) * 2.5 - 1, 0, 1)[:, None] * .75; N = N * (1 - k) + G * k; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; bm = int(bm)
    z = np.nonzero(np.linalg.norm(N, axis=1) < .5)[0] # 앞뒤가 맞붙은 얇은 끝은 노멀이 상쇄돼 0이 된다: 조각의 기울기, 그것도 없으면 붙은 면의 방향
    if len(z): f0 = np.zeros(len(V), int); f0[F.ravel()] = np.repeat(np.arange(len(F)), 3); g = G[z]; h = fn[f0[z]] / (np.linalg.norm(fn[f0[z]], axis=1, keepdims=True) + 1e-20); N[z] = np.where(np.linalg.norm(g, axis=1, keepdims=True) > .5, g, h)
    if bm == -1: b, w = auto(V, int(mask))
    elif bm >= 2000: b = np.zeros((len(V), 4), int); b[:, 0] = np.where(V[:, 0] >= 0, bm - 2000, bm - 2000 + mir); w = np.zeros((len(V), 4)); w[:, 0] = 1
    elif bm >= 1000: b, w = cloth(V, bind['cloth'][bm - 1000])
    else: b = np.zeros((len(V), 4), int); b[:, 0] = bm; w = np.zeros((len(V), 4)); w[:, 0] = 1
    k = float(tx); atlas.add_mesh((V * k).astype(np.float32), F.astype(np.uint32), N.astype(np.float32)); low.append((i, V, F, N, b, w)); tot += len(F)
say('줄이기 → 삼각형', tot); co = xatlas.ChartOptions(); co.max_cost = 6; co.normal_deviation_weight = .8; co.max_iterations = 2; po = xatlas.PackOptions(); po.resolution = S; po.padding = 4 if S > 600 else 3; po.bilinear = True; po.create_image = False
P_, N_, UV, SI, SW, IX, PT = [], [], [], [], [], [], []; base = 0
if FINAL: # 조각을 다시 꿰매고 빈틈없이 포장한다(unwrap.py). 같은 크기에서 1.4배 촘촘하다
    import unwrap; atlas.generate(co); CH = []; before = atlas.chart_count
    for j, (i, V, F, N, b, w) in enumerate(low):
        vm, ix, uv = atlas[j]
        for c in unwrap.merge(V, F, ix.astype(np.int64), uv): CH.append((j, c))
    k = [float(plist[low[j][0]][3]) for j, _ in CH]; say('꿰매기', before, '→', len(CH)); uvs = unwrap.pack([(c.uv * q, c.T) for (j, c), q in zip(CH, k)], S, 4 if S > 600 else 3, O); say('포장')
    for (j, c), uv in zip(CH, uvs):
        i, V, F, N, b, w = low[j]; P_.append(V[c.g]); N_.append(N[c.g]); UV.append(uv); SI.append(b[c.g]); SW.append(w[c.g]); IX.append(c.T.astype(np.int64) + base); PT.append(np.full(len(c.T), i)); base += len(c.g)
else:
    atlas.generate(co, po); tpu = atlas.texels_per_unit
    for _ in range(40): # 한 장에 들어갈 때까지 밀도를 낮춘다
        if atlas.atlas_count <= 1 and max(atlas.width, atlas.height) <= S: break
        tpu *= .93; po.texels_per_unit = tpu; atlas.generate(co, po)
    assert atlas.atlas_count <= 1, '텍스처 한 장에 다 들어가지 않는다'
    W = max(atlas.width, atlas.height); say('펼치기', atlas.width, atlas.height, '차트', atlas.chart_count, '채움', round(atlas.utilization, 2) if not hasattr(atlas.utilization, '__len__') else atlas.utilization)
    for j, (i, V, F, N, b, w) in enumerate(low):
        vm, ix, uv = atlas[j]; P_.append(V[vm]); N_.append(N[vm]); UV.append(uv * [atlas.width / W, atlas.height / W]); SI.append(b[vm]); SW.append(w[vm]); IX.append(ix.astype(np.int64) + base); PT.append(np.full(len(ix), i)); base += len(vm)
P_, N_, UV, SI, SW, IX, PT = map(np.concatenate, (P_, N_, UV, SI, SW, IX, PT)); assert len(P_) < 65536, len(P_)
rec = np.zeros(len(IX), np.dtype([('p', '<i4'), ('v', '<f4', (3, 8))])); rec['p'] = PT; rec['v'][:, :, :3] = P_[IX]; rec['v'][:, :, 3:6] = N_[IX]; rec['v'][:, :, 6:] = UV[IX]; open(O / 'low.bin', 'wb').write(struct.pack('ii', len(IX), S * SS) + rec.tobytes())
subprocess.check_call([exe, 'bake', str(O)]); say('굽기')
def img(n, order): return np.frombuffer(open(O / f'{n}.raw', 'rb').read(), np.uint8).reshape(S * SS, S * SS, 4)
A = img('a', 0); fill = (A[..., 3] > 0).astype(np.uint8)
def shrink(im, lin=False): # 덮인 텍셀만 평균(색은 선형으로)
    if SS == 1: return im[..., :3], fill
    w = fill.reshape(S, SS, S, SS).astype(np.float32); v = im[..., :3].reshape(S, SS, S, SS, 3).astype(np.float32) / 255; v = v ** 2.2 if lin else v; q = w.sum((1, 3)); r = (v * w[..., None]).sum((1, 3)) / np.maximum(q, 1)[..., None]; r = r ** (1 / 2.2) if lin else r; return np.round(r * 255).astype(np.uint8), (q > 0).astype(np.uint8)
def spread(im, lin=False): # 가장자리 번짐 채우기
    im, m = shrink(im, lin); im = im.copy(); _, lab = cv2.distanceTransformWithLabels(1 - m, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(m); lut = np.zeros((lab.max() + 1, 3), np.uint8); lut[lab[ys, xs]] = im[ys, xs]; return lut[lab]
pathlib.Path('mdl').mkdir(exist_ok=True)
for n, q in (('a', 88), ('n', 92), ('m', 86)): cv2.imwrite(f'mdl/{kind}_{n}.webp', spread(img(n, 0), n == 'a')[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, q])  # 임시. 맨 끝의 pack_tex.py가 원본에서 다시 저장한다
mn = P_.min(0); sz = np.maximum(P_.max(0) - mn, 1e-6); q = np.zeros((len(P_), 4), np.uint16); q[:, :3] = np.round((P_ - mn) / sz * 65535); n8 = np.zeros((len(P_), 4), np.int8); n8[:, :3] = np.round(np.clip(N_, -1, 1) * 127); w8 = np.floor(SW * 255 + .5).astype(int); w8[np.arange(len(w8)), SW.argmax(1)] += 255 - w8.sum(1)
open(f'mdl/{kind}.bin', 'wb').write(b'SCP1' + struct.pack('<II6f', len(P_), IX.size, *mn, *sz) + q.tobytes() + n8.tobytes() + np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes() + SI.astype(np.uint8).tobytes() + w8.clip(0, 255).astype(np.uint8).tobytes() + IX.ravel().astype(np.uint16).tobytes())
say('완료: 정점', len(P_), '삼각형', len(IX), {f: os.path.getsize(f'mdl/{kind}{f}') // 1024 for f in ('.bin', '_a.webp', '_n.webp', '_m.webp')}, 'KB')

post = R / 'sculpt' / f'{kind}_post.py'
if post.exists(): subprocess.check_call([sys.executable, str(post)]); say('후처리')

# 게임이 읽는 파일: mdl/<kind>.mpk(거리별 모양까지 묶어 압축)와 가벼운 텍스처. meshoptimizer가 필요하다(npm i --no-save meshoptimizer three)
subprocess.check_call(['node', 'tools/pack_mesh.mjs', kind]); subprocess.check_call([sys.executable, 'tools/pack_tex.py', kind]); say('묶기')
