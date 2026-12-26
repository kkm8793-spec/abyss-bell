"""헤드리스 테스트 도우미. 사용:
from shot import open_page
with open_page('test/fx.html', w=390, h=700) as pg:   # pg.errors 에 오류가 쌓인다
    pg.wait_for_function('window.READY'); pg.evaluate('...'); pg.screenshot(path='/tmp/x.png')
GPU가 없어 렌더 1장이 0.3~2초 걸린다. requestAnimationFrame 루프를 멈추고 필요한 프레임만 그릴 것."""
import contextlib, mimetypes, pathlib, re
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
mimetypes.add_type('text/javascript', '.js'); mimetypes.add_type('audio/mpeg', '.mp3'); mimetypes.add_type('image/webp', '.webp'); mimetypes.add_type('font/woff2', '.woff2')
FONTS = R / 'node_modules/@fontsource'
def fontcss(url):
    """구글 글꼴 대신 node_modules의 같은 글꼴. 실제와 같은 폭으로 화면을 볼 수 있다"""
    out = ''
    for fam in re.findall(r'family=([^&]+)', url):
        name, _, w = fam.partition(':wght@'); d = FONTS / name.replace('+', '-').lower()
        for k in (w or '400').split(';'):
            f = d / f'{k}.css'
            if f.is_file(): out += f.read_text().replace('url(./', f'url(http://game/__font/{d.name}/')
    return out
@contextlib.contextmanager
def open_page(path='index.html', w=390, h=844, touch=False, dpr=1, query='', lang='ko'):
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, device_scale_factor=dpr, locale={'ko': 'ko-KR', 'en': 'en-US'}[lang]); pg = c.new_page(); pg.errors = []; pg.set_default_timeout(120000)
        pg.on('pageerror', lambda e: pg.errors.append('PAGE ' + str(e) + '\n' + (getattr(e, 'stack', '') or '')[:600])); pg.on('console', lambda m: m.type in ('error', 'warning') and 'GPU stall' not in m.text and pg.errors.append(m.type + ' ' + m.text[:1500]))
        def route(r):
            u = r.request.url.split('?')[0]
            if 'npm/three@' in u: f = R / 'node_modules/three/build' / u.split('/')[-1]
            elif u.startswith('http://game/__font/'): f = FONTS / u[len('http://game/__font/'):]
            elif 'fonts.googleapis.com/css' in u: return r.fulfill(status=200, body=fontcss(r.request.url), content_type='text/css')
            elif u.startswith('http://game/'): f = R / (u[len('http://game/'):] or 'index.html')
            else: return r.fulfill(status=200, body='', content_type='text/css')
            if not f.is_file(): return r.fulfill(status=404, body='')
            r.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream', headers={'access-control-allow-origin': '*'})
        pg.route('**/*', route); pg.goto('http://game/' + path + query, wait_until='commit')
        try: yield pg
        finally: b.close()
