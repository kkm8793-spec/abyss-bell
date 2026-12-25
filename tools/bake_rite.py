"""거꾸로 선 탑 바닥의 의식 원을 미리 그려 tex/rite.webp로 굽는다: python3 tools/bake_rite.py
js/level-fxmat.js의 ritualTex()가 원본이다. 번지는 선이 많아 폰에서 그 자리에서 그리면 몇 초가 걸리므로, 고쳤으면 다시 굽는다."""
import base64, io, os, pathlib, sys
from PIL import Image, ImageChops
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from shot import R, open_page
with open_page('index.html', w=200, h=300, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()'); u = pg.evaluate("import('./js/level-fxmat.js').then(F=>F.ritualTex().image.toDataURL('image/png'))")
im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); p = R / 'tex/rite.webp'; im.save(p, 'webp', lossless=True, quality=100, method=6)
assert ImageChops.difference(im, Image.open(p).convert('RGB')).getbbox() is None; print(im.size, os.path.getsize(p) // 1024, 'KB')
