"""조각 텍스처를 게임용으로 다시 저장한다: python3 tools/pack_tex.py [이름…]
sculpt/out/<이름>/{a,n,m}.raw(굽기 원본)에서 바로 뽑아 두 번 압축되는 손해가 없다. 그늘·거칠기·금속(_m)은 3분의 2 크기로 줄인다(눈에 띄지 않고 폰 메모리가 준다).
색 82, 노멀 86, 그늘 80. 지금 파일과 다른 그림이면(원본이 옛것이면) 건너뛰고 알린다."""
import math, os, pathlib, sys, numpy as np, cv2
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent; os.chdir(R); names = sys.argv[1:] or sorted(p.name[:-7] for p in pathlib.Path('mdl').glob('*_a.webp')); tot = [0, 0]
def shrink(im, fill, n, lin): # 덮인 텍셀만 평균(색은 선형으로)
    v = im.astype(np.float32) / 255; v = v ** 2.2 if lin else v; w = fill.astype(np.float32); q = cv2.resize(w, (n, n), interpolation=cv2.INTER_AREA); r = cv2.resize(v * w[..., None], (n, n), interpolation=cv2.INTER_AREA) / np.maximum(q, 1e-6)[..., None]; r = r ** (1 / 2.2) if lin else r; return np.round(r * 255).clip(0, 255).astype(np.uint8), (q > 1e-4).astype(np.uint8)
def spread(im, m): # 가장자리 번짐 채우기
    _, lab = cv2.distanceTransformWithLabels(1 - m, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(m); lut = np.zeros((lab.max() + 1, 3), np.uint8); lut[lab[ys, xs]] = im[ys, xs]; return lut[lab]
for k in names:
    D = pathlib.Path('sculpt/out') / k; line = []
    if not (D / 'a.raw').exists(): print(k, '원본 없음'); continue
    N = int(math.isqrt((D / 'a.raw').stat().st_size // 4)); fill = (np.fromfile(D / 'a.raw', np.uint8).reshape(N, N, 4)[..., 3] > 0).astype(np.uint8)
    for t, q in (('a', 82), ('n', 86), ('m', 80)):
        p = f'mdl/{k}_{t}.webp'; old = np.asarray(Image.open(p).convert('RGB')); raw = np.fromfile(D / f'{t}.raw', np.uint8).reshape(N, N, 4)[..., :3]; S = old.shape[0]; S0 = S if t == "a" else S0; T = {1536: 1024, 1280: 896, 1024: 768, 768: 512}.get(S0, S) if t == "m" else S
        im = spread(*shrink(raw, fill, S, t == 'a')); d = math.sqrt(((im.astype(np.float32) - old) ** 2).mean())
        if d > 17: line.append(f'{t} 다름({d:.1f})'); continue
        if T != S: im = spread(*shrink(raw, fill, T, False))
        a = os.path.getsize(p); Image.fromarray(im).save(p, 'webp', quality=q, method=6); b = os.path.getsize(p); tot[0] += a; tot[1] += b; line.append(f'{t} {S}→{T} 차이 {d:.1f} {a // 1024}→{b // 1024}KB')
    print(k, ' | '.join(line), flush=True)
print('합계', tot[0] // 1024, '→', tot[1] // 1024, 'KB')
