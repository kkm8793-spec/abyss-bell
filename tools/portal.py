"""크레이지게임즈에 올릴 묶음 만들기. 우리 주소의 게임과 같은 파일에 index.html만 다르다.
    python3 tools/portal.py          광고 없는 판(시험 공개용)   → dist/devour-the-devil.zip
    python3 tools/portal.py --ads    광고를 켠 판(정식 공개용)
다른 점: SDK를 먼저 준비하고(계정 저장, 언어, 놀이 시작·끝 알림), 우리 사이트로 가는 링크와 저장 옮기기를 빼고, 피 대신 재(js/portal.js의 SOFT)."""
import json, pathlib, re, shutil, subprocess, sys, zipfile
R = pathlib.Path(__file__).resolve().parent.parent; ADS = '--ads' in sys.argv; OUT = R / 'dist/crazy'
subprocess.run([sys.executable, 'tools/preload.py', '--check'], cwd=R, check=True)
shutil.rmtree(OUT, ignore_errors=True); OUT.mkdir(parents=True)
files = [f for f in subprocess.run(['git', 'ls-files', '-co', '--exclude-standard'], cwd=R, capture_output=True, text=True).stdout.split('\n') if re.match(r'(art|js|lib|mdl|snd|tex)/|style\.css$', f) and (R / f).is_file()]
for f in files: (OUT / f).parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(R / f, OUT / f)
s = (R / 'index.html').read_text('utf8'); text = json.dumps(dict(re.findall(r"(\w+): '(js/text-\w+\.js\?v=\w+)'", s))); mods = re.findall(r'<script type="module" src="([^"]+)"( data-main)?></script>', s); assert len(mods) == 2 and text != '{}'
def cut(rx, new=''):
    global s; s, n = re.subn(rx, lambda m: new, s, flags=re.S); assert n >= 1, rx
cut(r'<script>\n// 언어:.*?</script>', f'''<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
<script>
window.ABYSS_PORTAL = {{ ads: {'true' if ADS else 'false'} }};
(async function () {{
  var L = {text}, ok = function (l) {{ l = String(l || '').slice(0, 2).toLowerCase(); return l === 'ko' || L[l] ? l : null; }}, l = null, S = null;
  try {{ S = window.CrazyGames.SDK; await S.init(); if (S.environment === 'disabled') S = null; }} catch (e) {{ S = null; }}
  // 저장은 SDK의 저장소로. 로그인한 사람은 계정에, 아니면 이 브라우저에 남는다. 못 쓰면 브라우저 저장소
  try {{ if (S) {{ S.data.getItem('abyss-bell-saves'); window.ABYSS_STORE = {{ getItem: function (k) {{ return S.data.getItem(k); }}, setItem: function (k, v) {{ S.data.setItem(k, v); }}, removeItem: function (k) {{ S.data.removeItem(k); }} }}; }} }} catch (e) {{}}
  try {{ l = ok(new URLSearchParams(location.search).get('lang')) || ok(localStorage.getItem('abyss-lang')); }} catch (e) {{}}
  try {{ l = l || ok(S && S.user.systemInfo.locale); }} catch (e) {{}}
  l = l || ok(navigator.language) || 'en'; window.ABYSS_LANG = l; document.documentElement.lang = l;
  if (l !== 'ko') await new Promise(function (go) {{ var t = document.createElement('script'); t.src = L[l]; t.onload = t.onerror = go; document.head.append(t); }});
  if (document.readyState === 'loading') await new Promise(function (go) {{ addEventListener('DOMContentLoaded', go); }});
  try {{ if (S) S.game.loadingStart(); }} catch (e) {{}}
  {json.dumps([m[0] for m in mods])}.forEach(function (u, i) {{ var t = document.createElement('script'); t.type = 'module'; t.src = u; t.async = false; if (i) t.dataset.main = ''; document.body.append(t); }});
}})();
</script>''')
cut(r'<script type="module" src="[^"]+"( data-main)?></script>\n?'); cut(r'<noscript>.*?</noscript>\n?'); cut(r'<meta name="claude:search"[^>]*>\n?')
(OUT / 'index.html').write_text(s, 'utf8')
z = R / f"dist/devour-the-devil{'-ads' if ADS else ''}.zip"; z.unlink(missing_ok=True)
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as q:
    for f in sorted(OUT.rglob('*')):
        if f.is_file(): q.write(f, f.relative_to(OUT).as_posix())
n = [f for f in OUT.rglob('*') if f.is_file()]; mb = sum(f.stat().st_size for f in n) / 1e6; print(f'파일 {len(n)}개, 풀면 {mb:.1f}MB, zip {z.stat().st_size / 1e6:.1f}MB → {z.relative_to(R)}'); assert len(n) <= 1500 and mb <= 250
