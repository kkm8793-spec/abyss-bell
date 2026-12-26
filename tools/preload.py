"""index.html의 importmap, modulepreload 목록, ?v= 내용 해시를 소스에서 뽑아 다시 쓴다. js·lib·style.css를 고쳤으면 커밋 직전에 돌린다.
    python3 tools/preload.py           다시 쓰기
    python3 tools/preload.py --check   낡았으면 이유를 알리고 1로 끝난다(test/preload_test.mjs가 부른다)
?v=: GitHub Pages는 모든 파일을 10분 캐시하므로, 올린 직후 옛 모듈과 새 모듈이 섞이지 않게 주소에 내용 해시를 붙인다.
importmap은 상대 경로 import에도 듣는다. js/main.js 안의 './core.js'도, import(`./${n}.js`)도 같은 ?v= 주소가 되어 모듈마다 하나만 생긴다.
첫 화면에 쓰는 것만 미리 받는다: index.html의 script, 거기서 정적으로 이어지는 것, 부팅 때 한꺼번에 받는 `[이름들].map(n => import(`./${n}.js`))`.
import('./x.js')처럼 따로 적은 것은 나중에 쓰는 것으로 보고 목록에서는 빼되 해시는 붙인다."""
import hashlib, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
A, B = '<!-- preload 시작: tools/preload.py가 쓴다. 손으로 고치지 말 것 -->', '<!-- preload 끝 -->'
STATIC = re.compile(r'''(?:^|;)[ \t]*(?:import|export)\b[^;'"`()]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|;)[ \t]*import\s*['"]([^'"]+)['"]''', re.M)
LIST = re.compile(r'''\[([^\[\]]*)\]\.map\(\(?(\w+)[^=]*=>\s*(?:\{\s*return\s*)?import\(`\./\$\{(\w+)\}\.js`\)''')
LAZY = re.compile(r'''\bimport\(\s*['"](\.[^'"]+)['"]\s*\)''')
MAP = re.compile(r'(<script type="importmap">)(.*?)(</script>)', re.S)
SRC = re.compile(r'(<script type="module" src=")([^"?]+)(?:\?v=\w+)?(")')
TEXT = re.compile(r"()(js/text-\w+\.js)(?:\?v=\w+)?(')")                                                      # 번역 표(index.html 맨 앞 스크립트)
CSS = re.compile(r'(<link rel="stylesheet" href=")([^"?:]+)(?:\?v=\w+)?(")')

def scan(f, bare):
    """(정적 import, 부팅 때 목록으로 받는 것, 나중에 받는 것)"""
    s = f.read_text('utf8'); hit = lambda p: bare[p] if p in bare else (f.parent / p).resolve() if p.startswith('.') else sys.exit(f'{f.name}: importmap에 없는 이름 {p}')
    boot = [(f.parent / f'{n}.js').resolve() for names, a, b in LIST.findall(s) if a == b for n in re.findall(r'''['"]([^'"]+)['"]''', names)]
    if len(re.findall(r'\bimport\(\s*`', s)) != len(LIST.findall(s)): sys.exit(f'{f.name}: 알아볼 수 없는 import(`…`)가 있다. tools/preload.py의 LIST를 맞출 것')
    return [hit(a or b) for a, b in STATIC.findall(s)], boot, [hit(p) for p in LAZY.findall(s)]

def order(roots, bare):
    """(미리 받을 모듈, 나중에 받는 모듈)"""
    out, boot, lazy = [], [], []
    def walk(f, to):                                                         # 너비 먼저: 넓게 쓰이는 것이 앞에 온다
        q = [f]
        while q:
            f = q.pop(0)
            if f in out or f in to: continue
            if not f.is_file(): sys.exit(f'없는 모듈: {f}')
            to.append(f); now, late, later = scan(f, bare); q += now; boot.extend(late); lazy.extend(later)
    walk(roots[0], out); out.extend(f for f in bare.values() if f not in out)                # 첫 그림(ui-title)이 맨 앞, 그다음 가장 큰 three.js
    for f in roots[1:]: walk(f, out)
    while boot: walk(boot.pop(0), out)
    rest = []
    while lazy or boot: walk((lazy or boot).pop(0), rest)
    return out, rest

def build(html):
    ver = {}; url = lambda f: f.relative_to(R).as_posix()
    def v(f):
        if f not in ver: ver[f] = url(f) + '?v=' + hashlib.sha1(f.read_bytes()).hexdigest()[:8]
        return ver[f]
    bare = {k: (R / u.split('?')[0]).resolve() for k, u in json.loads(MAP.search(html)[2])['imports'].items() if not k.startswith('.')}
    now, late = order([(R / m[1]).resolve() for m in SRC.findall(html)], bare)
    maps = {k: './' + v(f) for k, f in bare.items()} | {'./' + url(f): './' + v(f) for f in now + late}
    html = MAP.sub(lambda m: m[1] + json.dumps({'imports': maps}, separators=(',', ':')) + m[3], html, count=1)
    for rx in (SRC, CSS, TEXT): html = rx.sub(lambda m: m[1] + v((R / m[2]).resolve()) + m[3], html)
    i, j = html.find(A), html.find(B)
    if i < 0 or j < i or html.find('type="importmap"') > i: sys.exit('index.html에 preload 표시가 없거나 importmap보다 앞에 있다')
    return html[:i] + A + '\n' + ''.join(f'<link rel="modulepreload" href="{v(f)}">\n' for f in now) + html[j:], len(now)

def main():
    p = R / 'index.html'; html = p.read_text('utf8'); new, n = build(html)
    if '--check' in sys.argv:
        if new == html: return print(f'index.html 최신 (모듈 {n}개)')
        used = lambda s: set(re.findall(r'"(?:\./)?([^":]+\?v=\w+)"', s)); a, b = used(html), used(new)
        print('index.html이 낡았다. python3 tools/preload.py 를 돌릴 것. 새로', sorted(b - a), '옛것', sorted(a - b), file=sys.stderr); sys.exit(1)
    if new != html: p.write_text(new, 'utf8')
    print(f'모듈 {n}개', '다시 씀' if new != html else '그대로')
if __name__ == '__main__': main()
