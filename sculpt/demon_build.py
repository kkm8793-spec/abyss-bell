"""삼켜진 악마 만들기: python3 sculpt/demon_build.py [이름,이름|all] [텍스처 512]
이름: body knight mage rogue gunner witch lancer lord → mdl/demon_<이름>.mpk + mdl/demon_<이름>.webp(왼쪽 반 = 모델 좌표 노멀, 오른쪽 반 = 그늘·불씨·타는 곳)
뼈 표는 여기 한 곳에만 있다(js/demon.js의 SH·EL·WR·손틀과 같아야 한다)."""
import base64, json, os, pathlib, struct, subprocess, sys, time
import numpy as np, cv2, xatlas, fast_simplification as fs
R = pathlib.Path(__file__).resolve().parent.parent; os.chdir(R); O = R / 'sculpt/out/demon'; O.mkdir(parents=True, exist_ok=True); ALL = 'body knight mage rogue gunner witch lancer lord'.split()
want = ALL if len(sys.argv) < 2 or sys.argv[1] == 'all' else sys.argv[1].split(','); S = int(sys.argv[2]) if len(sys.argv) > 2 else 512; t0 = time.time(); say = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)
BN = 'root chest neck head jaw uaL uaR faL faR hdL hdR fiL fiR ftL ftR thL thR x'.split(); B = {b: i for i, b in enumerate(BN)}
J = {'uaL': (.5, 2.02, -.02), 'faL': (1.02, 1.52, -.16), 'hdL': (1.34, .98, .10)}; n = lambda v: np.array(v, float) / np.linalg.norm(v)
HY = n((.25, -.92, .30)); hx = np.array((.9, .25, 0)); HX = n(hx - HY * (hx @ HY)); HZ = np.cross(HX, HY)
f = lambda v: '{' + ','.join(f'{x:.6f}f' for x in v) + '}'
h = '// 자동 생성(demon_build.py)\n#pragma once\nconst float ' + ','.join(f'{k}={v}f' for k, v in dict(HIP=1.0, WAIST=1.1, CHEST=1.3, NECK=1.6, SHX=.2, SHY=1.5, UA=.3, FA=.3, TH=.4, SN=.4, ANK=.08, HIPW=.1).items()) + ';\nconst int B_uaL=0,B_thL=0;static const float BM[1][16]={{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}};\n' + ''.join(f'static const float J_{k}[3]={f(v)};' for k, v in J.items()) + f'static const float HX[3]={f(HX)},HY[3]={f(HY)},HZ[3]={f(HZ)};\n'
(O / 'bind.h').write_text(h); exe = str(O / 'tool'); subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-std=c++17', '-w', f'-I{O}', '-Isculpt', 'sculpt/demon.cpp', '-o', exe]); say('컴파일')
SHv, ELv, WRv = (np.array(J[k]) for k in ('uaL', 'faL', 'hdL')); sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def seg(Q, a, b, rad=0.): a, b = np.array(a, float), np.array(b, float); t = np.clip(((Q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); return np.linalg.norm(Q - a - t[:, None] * (b - a), axis=1) - rad
def weights(P, bind): # 센 뼈 둘만
    W = np.zeros((len(P), len(BN))); q = P * 1.; L = P[:, 0] >= 0; q[:, 0] = abs(q[:, 0]); side = lambda k: np.where(L, B[k + 'L'], B[k + 'R']); r = np.arange(len(P))
    if 0 <= bind < 50: W[:, bind] = 1
    elif bind == 51: k = sm(2.16, 2.36, P[:, 1]); W[:, B['head']] = k; W[:, B['chest']] = 1 - k # 면사포
    elif bind == 50: # 손: 손바닥, 첫마디, 끝마디, 엄지
        d = q - WRv; h = np.stack([d @ HX, d @ HY, d @ HZ], 1) / 1.3; x, y, z = h.T; a, b = sm(.12, .19, y), sm(.28, .35, y); T = [(-.005, .05, -.09), (-.03, .13, -.16), (-.06, .22, -.185), (-.075, .3, -.195), (-.13, .36, -.17)]; I = [(.004, .15, -.076), (.05, .31, -.114), (0, .46, -.148), (-.1, .67, -.16)]
        dt, di = (np.min([seg(h, p[i], p[i + 1], .03) for i in range(len(p) - 1)], 0) for p in (T, I)); pm = np.maximum.reduce([abs(x) - .035, abs(z) - .085, abs(y - .06) - .11]); t = sm(.0, .025, np.minimum(di, np.maximum(pm, 0)) - dt)
        W[r, side('th')] = t; W[r, side('ft')] = (1 - t) * b; W[r, side('fi')] = (1 - t) * a * (1 - b); W[r, side('hd')] = (1 - t) * (1 - a)
    else:
        D = np.stack([seg(q, (0, .1, -.03), (0, 1.16, -.03), .17), np.minimum(seg(q, (0, 1.42, -.03), (0, 1.95, -.04), .29), seg(q, (0, 2.02, -.05), (.42, 2.03, -.04), .15)), seg(q, (0, 2.2, .02), (0, 2.4, .14), .11), seg(q, SHv + (ELv - SHv) * .1, ELv, .1), seg(q, ELv, WRv, .07)], 1); K = np.exp(-(D - D.min(1, keepdims=True)) / .05); W[:, 0], W[:, 1], W[:, 2] = K[:, 0], K[:, 1], K[:, 2]; W[r, side('ua')] = K[:, 3]; W[r, side('fa')] = K[:, 4]
    ix = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, ix, 1); return ix, w / w.sum(1, keepdims=True)
for kind in want:
    D = O / kind; D.mkdir(exist_ok=True); run = lambda *a: subprocess.check_call([exe, kind, *a]); plist = [l.split() for l in subprocess.check_output([exe, kind, 'list'], text=True).splitlines()]; run('mesh', str(D)); raws = []
    for i, (name, bm, tr, tx, mask) in enumerate(plist):
        raw = open(D / f'p{i}.bin', 'rb').read(); nv, nt = struct.unpack('ii', raw[:8]); V = np.frombuffer(raw, np.float32, nv * 3, 8).reshape(-1, 3); F = np.frombuffer(raw, np.int32, nt * 3, 8 + nv * 12).reshape(-1, 3)
        if nt < 8: say('빈 부품!', name); continue
        used = np.unique(F); mp = np.full(nv, -1); mp[used] = np.arange(len(used)); V = V[used]; F = mp[F]
        V0, F0 = V.astype(np.float32), F.astype(np.int32)
        for agg in (3, 5, 7, 8, 9): # 얇은 가닥이 많으면 잘 안 줄어서 점점 세게
            if len(F) > int(tr) * 1.12: V, F = fs.simplify(V0, F0, target_count=int(tr), agg=agg)
        raws.append((i, name, int(bm), float(tx), np.asarray(V, np.float32), np.asarray(F, np.int64)))
    ids = np.concatenate([np.full(len(r[4]), r[0], np.int32) for r in raws]); allv = np.concatenate([r[4] for r in raws]); open(D / 'snap.bin', 'wb').write(struct.pack('i', len(ids)) + ids.tobytes() + allv.tobytes()); run('snap', str(D)); sn = np.frombuffer(open(D / 'snapped.bin', 'rb').read(), np.float32).reshape(2, -1, 3); at = 0; atlas = xatlas.Atlas(); low = []
    for i, name, bm, tx, V, F in raws:
        V0 = V.astype(np.float64); V = sn[0][at:at + len(V0)].astype(np.float64); G = sn[1][at:at + len(V0)].astype(np.float64); at += len(V0); cr = lambda V: np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fa, fb = cr(V0), cr(V); bad = np.unique(F[(fa * fb).sum(1) <= .2 * np.linalg.norm(fa, axis=1) * np.linalg.norm(fb, axis=1)]); V[bad] = V0[bad]; fn = cr(V); ok = np.linalg.norm(fn, axis=1) > 1e-12; F = F[ok]; fn = fn[ok]
        N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; N = np.where((np.linalg.norm(N, axis=1) < .5)[:, None], G, N); atlas.add_mesh((V * tx).astype(np.float32), F.astype(np.uint32), N.astype(np.float32)); low.append((i, name, bm, V, F, N))
    co = xatlas.ChartOptions(); co.max_cost = 6; co.normal_deviation_weight = .8; co.max_iterations = 2; po = xatlas.PackOptions(); po.resolution = S; po.padding = 3; po.bilinear = True; po.create_image = False; atlas.generate(co, po); tpu = atlas.texels_per_unit
    for _ in range(60):
        if atlas.atlas_count <= 1 and max(atlas.width, atlas.height) <= S: break
        tpu *= .95; po.texels_per_unit = tpu; atlas.generate(co, po)
    A = max(atlas.width, atlas.height); P_, N_, UV, BB, IX, PT = [], [], [], [], [], []; base = 0
    for j, (i, name, bm, V, F, N) in enumerate(low):
        vm, ix, uv = atlas[j]; b, w = weights(V[vm], bm); fl = 1 if name.startswith('crown') else 2 if name == 'tail' else 0; P_.append(V[vm]); N_.append(N[vm]); UV.append(uv * [atlas.width / A, atlas.height / A]); a = np.zeros((len(vm), 4), np.uint8); a[:, :2] = b; a[:, 2] = np.round(w[:, 0] * 255); a[:, 3] = fl; BB.append(a); IX.append(ix.astype(np.int64) + base); PT.append(np.full(len(ix), i)); base += len(vm)
    P_, N_, UV, BB, IX, PT = map(np.concatenate, (P_, N_, UV, BB, IX, PT)); rec = np.zeros(len(IX), np.dtype([('p', '<i4'), ('v', '<f4', (3, 8))])); rec['p'] = PT; rec['v'][:, :, :3] = P_[IX]; rec['v'][:, :, 3:6] = N_[IX]; rec['v'][:, :, 6:] = UV[IX]; open(D / 'low.bin', 'wb').write(struct.pack('ii', len(IX), S) + rec.tobytes()); run('bake', str(D))
    def spread(nm):
        im = np.frombuffer(open(D / f'{nm}.raw', 'rb').read(), np.uint8).reshape(S, S, 4); m = (im[..., 3] > 0).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1 - m, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(m); lut = np.zeros((lab.max() + 1, 3), np.uint8); lut[lab[ys, xs]] = im[ys, xs, :3]; return lut[lab]
    cv2.imwrite(f'mdl/demon_{kind}.webp', np.concatenate([spread('nor'), spread('msk')], 1)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 86])
    mn = P_.min(0); sz = np.maximum(P_.max(0) - mn, 1e-6); q = np.round((P_ - mn) / sz * 65535).astype(np.uint16); q = np.concatenate([q, np.zeros((len(q), 1), np.uint16)], 1); n8 = np.zeros((len(P_), 4), np.int8); n8[:, :3] = np.round(np.clip(N_, -1, 1) * 127)
    raw = b'DMN1' + struct.pack('<II6f', len(P_), IX.size, *mn, *sz) + q.tobytes() + n8.tobytes() + np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes() + BB.tobytes() + IX.ravel().astype(np.uint16).tobytes(); open(f'mdl/demon_{kind}.bin', 'wb').write(raw); subprocess.check_call(['node', 'tools/pack_mesh.mjs', f'demon_{kind}'])  # 게임이 읽는 .mpk
    say(kind, '정점', len(P_), '삼각형', len(IX), {l[1]: len(l[4]) for l in low}, '장', atlas.atlas_count, atlas.width, atlas.height, os.path.getsize(f'mdl/demon_{kind}.mpk') // 1024, '+', os.path.getsize(f'mdl/demon_{kind}.webp') // 1024, 'KB')
