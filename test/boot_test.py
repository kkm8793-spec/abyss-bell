"""첫 화면이 받는 파일: 모듈마다 ?v= 주소로 딱 한 번, preload 목록과 같게, 빠진 파일 없이. python3 test/boot_test.py (목록이 낡았는지는 test/preload_test.mjs)"""
import collections, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import R, open_page
bad = 0
def ok(name, v, info=''):
    global bad; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info)
with open_page('index.html', w=390, h=700, query='?test') as pg:
    # 앞서 열린 첫 화면의 요청이 섞이지 않게 빈 쪽으로 나갔다가 새로 연다
    pg.wait_for_function('window.READY&&READY()'); pg.goto('about:blank'); pg.wait_for_timeout(500); got = []; miss = []; pg.on('request', lambda r: got.append(r.url.replace('http://game/', ''))); pg.on('response', lambda r: r.status >= 400 and miss.append(r.url)); pg.goto('http://game/index.html?test', wait_until='commit')
    pg.wait_for_function("window.READY&&READY()&&document.querySelector('.title.ready')"); pg.evaluate('G.halt=true')
    js = [u for u in got if re.search(r'\.js(\?|$)', u)]; L = re.findall(r'<link rel="modulepreload" href="([^"]+)"', (R / 'index.html').read_text('utf8')); n = collections.Counter(js)
    ok(f'모듈 {len(js)}개 모두 ?v= 주소', all(re.search(r'\?v=[0-9a-f]{8}$', u) for u in js), [u for u in js if '?v=' not in u]); ok('두 번 받은 모듈 없음', max(n.values()) == 1 and len({u.split('?')[0] for u in js}) == len(js), n.most_common(3)); ok('preload 목록과 같다', set(js) == set(L), set(js) ^ set(L)); ok('밖에서 받는 스크립트 없음', not any(u.startswith('http') for u in js))
    ok('core.js는 하나뿐', pg.evaluate("Promise.all([import('/js/core.js'),import('./js/main.js')]).then(([c])=>c.G===self.G)") and len([u for u in got if 'js/core.js' in u or 'js/main.js' in u]) == 2, [u for u in got if 'core.js' in u or 'main.js' in u])
    pg.evaluate("void(G.ui.dialog=async()=>{},G.ui.nick=async()=>null,begin('knight'))"); pg.wait_for_function("G.mode==='play'&&G.area==='camp'"); by = collections.Counter(u.split('/')[0] for u in got if '/' in u)
    ok('모델·그림·소리 경로가 맞는다', by['mdl'] > 4 and by['tex'] > 0 and by['snd'] >= 3 and not miss, (by, miss)); ok('오류 없음', not pg.errors, pg.errors[:3])
sys.exit(bool(bad))
