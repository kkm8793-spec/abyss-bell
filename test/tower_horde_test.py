"""무한의 탑의 정예 떼 층(5, 15, 25 …): 정예와 도살꾼만, 한꺼번에 cap까지, 다 잡으면 층 끝. 다른 층은 그대로. python3 test/tower_horde_test.py [찍을 폴더]"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import open_page
n = bad = 0; OUT = sys.argv[1] if len(sys.argv) > 1 else None
def ok(name, v, info=''):
    global n, bad; n += 1; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info, flush=True)
with open_page('index.html', w=390, h=800, query='?test&lang=ko') as pg:
    J = pg.evaluate
    def wait(js, t=60000):
        try: pg.wait_for_function(js, timeout=t)
        except Exception: print('멈춤:', js, J("JSON.stringify([G.mode,G.area,run&&{f:run.floor,w:run.wave,l:run.list?.length},G.foes.filter(f=>!f.dead).length,zone.spawning,zone.awaiting])"), pg.errors[:3], flush=True); raise
    J('localStorage.clear()'); pg.reload(wait_until='commit'); wait("window.READY&&READY()&&document.querySelector('.title.ready')")
    J("""void(()=>{G.halt=true;const U=G.ui;self.FL=[];const tf=U.towerFloor;U.towerFloor=(a,b)=>{FL.push([a,b]);return tf(a,b)};U.dialog=async()=>{};U.nick=async()=>null;U.absorb=async()=>{};U.talents=async()=>null;U.boon=async L=>L[0];U.boonMany=async()=>({});U.towerEnd=async()=>'camp';
      self.go=1;setInterval(()=>{if(self.go&&G.level&&G.hero&&G.mode!=='title')for(let i=0;i<3;i++){G.hero.inv=9;step(.05,false)}},16);self.SP=[];self.MAX=0;begin('knight')})()""")
    wait("G.area==='camp'&&G.mode==='play'"); J("void(()=>{const pf=G.foes.push;G.foes.push=function(f){const r=pf.call(this,f);if(G.area==='tower'){SP.push(f.elite.length||(f.type==='brute'?'brute':0));MAX=Math.max(MAX,this.filter(q=>!q.dead).length)}return r}})()")
    kill = "(()=>{const f=G.foes.find(f=>!f.dead&&f.rising<=0);if(f){f.hp=0;f.dead=true;G.emit('kill',f);f.kill({dir:{x:0,z:1}})}})()"
    def floor(k):
        J(f"SP.length=0;MAX=0;FL.length=0;self.D=0;self.X0=G.hero.xp+G.hero.level*1e6;void climb({k}).then(()=>D=1)"); wait(f"D&&run?.floor==={k}&&G.mode==='play'"); h = J("[run.horde,FL.at(-1),G.horde]")
        wait("run.wave>0"); pg.wait_for_timeout(500); hz = J('G.horde')
        for _ in range(900):
            if J("!!zone.done"): break
            J(kill); pg.wait_for_timeout(25)
        wait("zone.done"); return h[0], h[1], hz, J('SP'), J('MAX')
    for k in (5, 15, 45):
        H, F, z, sp, mx = floor(k); tot = sum(w['n'] + w['brute'] for w in H['waves']); el = [x for x in sp if x != 'brute']
        ok(f'{k}층: 모두 정예나 도살꾼, 수가 맞다', len(sp) == tot and all(x >= 1 for x in el) and sp.count('brute') == sum(w['brute'] for w in H['waves']), (tot, sp)); ok(f'{k}층: 한꺼번에 {H["cap"]}까지', mx <= H['cap'], mx); ok(f'{k}층: 따로 알리는 글 없이 떼로 덤빈다', F == [k, ''] and z is True, (F, z))
    for k in (4, 6, 14): H, F, z, sp, mx = floor(k); ok(f'{k}층은 그대로', H is None and F[1] == '' and z is False and sp.count(0) >= 10, (F, z, sp))
    H, F, z, sp, mx = floor(20); ok('20층은 그대로 보스', H is None and bool(F[1]), F)
    J("self.D=0;void climb(25).then(()=>D=1)"); wait("D&&run?.wave>0&&G.foes.length>2"); J("void G.emit('travelCamp')"); wait("G.area==='camp'&&G.mode==='play'"); pg.wait_for_timeout(1500); ok('도중에 나가면 떼도 끝난다', J("!G.horde&&!run&&G.foes.every(f=>f.prop)")); err = [e for e in pg.errors if e.startswith(('PAGE', 'error')) and 'ERR_FAILED' not in e]; ok('오류 없음', not err, err[:3])
    if OUT:
        J("self.D=0;void climb(25).then(()=>D=1)"); wait("D&&run?.floor===25&&G.mode==='play'"); pg.wait_for_timeout(250); J("self.go=0;for(let i=0;i<6;i++)step(.03,true)"); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/h1.png'); J("self.go=1"); wait("G.foes.filter(f=>!f.dead).length>=5"); pg.wait_for_timeout(900); J("self.go=0;for(let i=0;i<6;i++)step(.03,true)"); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/h2.png')
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
