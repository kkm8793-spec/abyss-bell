"""배경음악 자리: 실제 게임 흐름(보스 등장 → 처치 → 챕터 끝, 탑 오르기, 싸움)이 부르는 곡의 차례를 본다. python3 test/music_flow_test.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import open_page
n = bad = 0
def ok(name, v, info=''):
    global n, bad; n += 1; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info, flush=True)
with open_page('index.html', w=390, h=700, query='?test') as pg:
    pg.evaluate('localStorage.clear()'); pg.reload(wait_until='commit'); pg.wait_for_function("window.READY&&READY()&&document.querySelector('.title.ready')")
    pg.evaluate("""void(()=>{G.halt=true;self.LOG=[];const m=G.audio.music;G.audio.music=(a,...r)=>{if(LOG.at(-1)!==a)LOG.push(a);return m(a,...r)};const U=G.ui;
      U.dialog=async()=>{};U.nick=async()=>null;U.absorb=async()=>{};U.ending=async()=>{LOG.push('(결말)')};U.talents=async()=>null;U.boon=async()=>null;U.boonMany=async()=>({});U.towerEnd=async()=>'camp';
      setInterval(()=>{if(G.level&&G.hero&&G.mode!=='title')for(let i=0;i<3;i++){G.hero.inv=9;step(.05,false)}},16);begin('knight')})()""")
    def wait(js, t=60000):
        try: pg.wait_for_function(js, timeout=t)
        except Exception: print('멈춤:', js, pg.evaluate("JSON.stringify([LOG,G.mode,G.area,G.ui.blocking,zone.bossState,zone.settling,G.foes.map(f=>[f.type,f.x|0,f.z|0]),G.hero.x|0,G.hero.z|0,G.hero.dead,document.querySelector('.sheet')?.className])"), pg.errors[:3], flush=True); raise
    go = lambda a: (pg.evaluate(f"LOG.length=0;void travel('{a}')"), wait(f"LOG.length&&G.mode==='play'&&G.area==='{a}'")); log = lambda: pg.evaluate('LOG')
    wait("LOG.at(-1)==='camp'&&G.mode==='play'")
    kill = "(()=>{const f=G.foes.find(f=>f.boss&&!f.dead);f.hp=0;f.dead=true;G.emit('kill',f)})()"
    def boss(a, t, last):
        go(a); pg.evaluate("(()=>{const p=G.level.packs.find(p=>p.kind==='boss'||p.kind==='mid');G.hero.place(p.x+2,p.z+2,0)})()"); wait("LOG.includes('boss')||LOG.includes('final')"); wait("G.mode==='play'"); a0 = log(); pg.evaluate(kill); wait(last); pg.wait_for_timeout(500); return a0, log()[len(a0):]
    for a, t, c, b in (('belfry', 'ringer', 'ch1', 'boss'), ('bed', 'sleep', 'ch2', 'boss'), ('mirror', 'self', 'ch3', 'final')):
        x, y = boss(a, t, "LOG.at(-1)==='camp'&&G.mode==='play'"); ok(f'{c} 보스: 지역 곡 → 고요 → {b}', x == [c, None, b], x); ok(f'{c} 끝: 고요 → 클리어 곡 → 결말 → 야영지', y == [None, 'clear' + c[2], '(결말)', 'camp'], y)
    x, y = boss('grave', 'digger', "LOG.at(-1)?.startsWith?.('ch1')"); ok('중간 보스: 보스 곡 뒤에 다시 1장 곡', 'boss' in x and y[:2] == [None, 'ch1'], (x, y))
    # ── 싸움 ── 여럿이 붙으면 커지고 조용해지면 작아진다
    go('city'); pg.evaluate("(()=>{const p=G.level.packs.find(p=>!['boss','mid','ambush','seal'].includes(p.kind));G.hero.place(p.x+3,p.z,0)})()"); wait('G.foes.length>2'); pg.evaluate("(()=>{const f=G.foes.filter(f=>!f.boss&&!f.dead).slice(0,4);f.forEach((q,i)=>{q.x=G.hero.x+2+i*.3;q.z=G.hero.z+1;q.wake?.()})})()"); wait("LOG.includes('ch2fight')"); pg.evaluate("G.foes.forEach(f=>{f.dead=true});G.foes.length=0"); wait("LOG.at(-1)==='ch2'"); ok('싸우면 커지고 끝나면 작아진다', log()[:3] == ['ch2', 'ch2fight', 'ch2'], log())
    # ── 탑 ── 열 층마다 곡이 바뀌고 열째 층은 보스 곡
    go('camp'); pg.evaluate("LOG.length=0"); T = {}
    for f in (1, 2, 10, 11, 20, 21, 30, 31, 100, 101): pg.evaluate(f"LOG.length=0;self.D=0;void climb({f}).then(()=>D=1)"); wait("D&&G.mode==='play'&&G.area==='tower'"); T[f] = pg.evaluate('[LOG.at(-1),G.audio.state.next]')
    ok('탑의 곡', {k: v[0] for k, v in T.items()} == {1: 'tower1', 2: 'tower1', 10: 'boss', 11: 'tower2', 20: 'boss', 21: 'tower3', 30: 'boss', 31: 'tower1', 100: 'final', 101: 'tower2'}, T)
    ok('탑의 다음 곡 미리 받기', T[10][1] == 'tower2' and T[30][1] == 'tower1', T); err = [e for e in pg.errors if e.startswith('PAGE') or e.startswith('error')]; ok('오류 없음', not err, err[:3])
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
