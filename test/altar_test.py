"""시련의 제단: 시작 → 물결 → 희귀 장비 → 광고 상자 → 전설, 멀리 떠나기, 중간 보스 상자와 함께, 광고 없는 판. python3 test/altar_test.py [찍을 폴더]"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import R, open_page
n = bad = 0; OUT = sys.argv[1] if len(sys.argv) > 1 else None
def ok(name, v, info=''):
    global n, bad; n += 1; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info, flush=True)
MOCK = """window.ADQ=[];window.WATCH=true;window.adsbygoogle={push(o){if(o.onReady)setTimeout(o.onReady,0);if(o.type==='reward'){ADQ.push(o.name);const id=window.SEQ=(window.SEQ||0)+1;setTimeout(()=>o.beforeReward(()=>{if(id!==SEQ)return;o.beforeAd?.();o.afterAd?.();WATCH?o.adViewed():o.adDismissed();o.adBreakDone({})}),0)}else if(o.type==='next')setTimeout(()=>o.adBreakDone?.(),0)}}"""
def run(ads):
    with open_page('index.html', w=390, h=800, query='?test') as pg:
        if ads:
            src = (R / 'js/ads.js').read_text().replace("client: ''", "client: 'ca-pub-test'"); assert "ca-pub-test" in src; pg.route('**/js/ads.js*', lambda r: r.fulfill(body=src, content_type='text/javascript')); pg.add_init_script(MOCK)
        pg.evaluate('localStorage.clear()'); pg.reload(wait_until='commit'); pg.wait_for_function("window.READY&&READY()&&document.querySelector('.title.ready')")
        pg.evaluate("""void(()=>{G.halt=true;const U=G.ui;self.TOAST=[];const t0=U.toast;U.toast=(t,c)=>{TOAST.push(t);return t0(t,c)};U.dialog=async()=>{};U.nick=async()=>null;U.absorb=async()=>{};U.ending=async()=>{};U.talents=async()=>null;
          self.go=1;setInterval(()=>{if(self.go&&G.level&&G.hero&&G.mode!=='title')for(let i=0;i<3;i++){G.hero.inv=9;step(.05,false)}},16);begin('knight')})()""")
        def wait(js, t=60000):
            try: pg.wait_for_function(js, timeout=t)
            except Exception: print('멈춤:', js, pg.evaluate("JSON.stringify([G.mode,G.area,G.ui.blocking,zone.trial&&{w:zone.trial.wave,list:zone.trial.list.length,left:zone.trial.left,quiet:zone.trial.quiet},G.foes.filter(f=>!f.dead).length,TOAST.slice(-4)])"), pg.errors[:3], flush=True); raise
        J = lambda js: pg.evaluate(js); go = lambda a: (J(f"self.D=0;void travel('{a}').then(()=>D=1)"), wait(f"D&&G.mode==='play'&&G.area==='{a}'"))
        J("self.SH=()=>G.level.things.find(t=>t.type==='shrine');self.AD=()=>G.level.things.filter(t=>t.type==='adchest');self.LO=[];self.LOOT=()=>LO;const ps=G.drops.push;G.drops.push=function(d){if(d.item)LO.push(d.item.rar);return ps.call(this,d)};self.SP=[];self.MAX=0;const pf=G.foes.push;G.foes.push=function(f){const r=pf.call(this,f);if(f.pack==='trial'){SP.push(f.elite.length||f.type);MAX=Math.max(MAX,this.filter(q=>q.pack==='trial'&&!q.dead).length)}return r};0")
        begin = "(()=>{const t=SH();const p=G.level.near(t.x,t.z,1,2.5);G.hero.place(p.x,p.z,0);use(t);return zone.trial?.waves})()"
        sweep = "(()=>{const T=zone.trial;if(!T||T.done)return;for(const f of T.foes)if(!f.dead&&f.rising<=0){f.hp=0;f.dead=true;G.emit('kill',f);f.kill({dir:{x:0,z:1}})}})()"
        def trial(a):
            go(a); J("LO.length=0;SP.length=0;MAX=0;G.hero.hp=1;G.hero.potions=0"); w = J(begin); seen = []
            for _ in range(400):
                s = J("zone.trial?[zone.trial.wave,zone.trial.foes.length]:null")
                if s is None: break
                if not seen or seen[-1][0] != s[0]: seen.append(s)
                else: seen[-1] = s
                J(sweep); pg.wait_for_timeout(60)
            wait("!zone.trial&&G.mode==='play'"); return w, seen
        wait("G.area==='camp'&&G.mode==='play'"); pg.wait_for_timeout(800);
        go('grave'); ok('구역에 제단 하나', J("G.level.things.filter(t=>t.type==='shrine').length") == 1); ok('이름', J("SH().label") == '시련의 제단'); ok('상자 자리', J('AD().length') == (2 if ads else 0), J('AD().length'))
        w, seen = trial('grave'); sp = J('[SP,MAX]'); ok('첫 구역은 두 무리, 모두 정예', len(w) == 2 and seen[-1][0] == 2 and len(sp[0]) == sum(x['n'] for x in w) and all(x == 1 for x in sp[0]) and sp[1] <= 4, (w, sp)); ok('체력과 물약이 가득 찬다', J("G.hero.hp===G.hero.stats.maxHp&&G.hero.potions===G.hero.potionMax")); pg.wait_for_timeout(900)
        L = J('LOOT()'); ok('희귀 장비 하나가 떨어진다', L == [2], L)
        if ads:
            c = J("AD().filter(t=>!t.used).map(t=>[Math.hypot(t.x-SH().x,t.z-SH().z)])"); ok('제단 옆에 광고 상자', len(c) == 1 and c[0][0] < 7, c); ok('광고 이름', J('ADQ') == ['altarchest'], J('ADQ'))
            J("WATCH=false;use(AD().find(t=>!t.used))"); pg.wait_for_timeout(600); ok('광고를 중간에 닫으면 안 열린다', J("AD().filter(t=>!t.used&&!t.opened).length===1&&G.mode==='play'") and '끝까지' in J('TOAST.at(-1)'), J('TOAST.slice(-2)')); ok('그동안 전설은 없다', 3 not in J('LOOT()'))
            J("WATCH=true;use(AD().find(t=>!t.used))"); wait("AD().some(t=>t.opened)"); pg.wait_for_timeout(1200); ok('끝까지 보면 전설 하나', J('LOOT()').count(3) == 1 and len(J('LOOT()')) == 2, J('LOOT()'))
            J("(()=>{const p=G.level.packs.find(p=>p.kind==='boss'||p.kind==='mid');G.hero.place(p.x+2,p.z+2,0)})()"); wait("zone.foe&&zone.bossState===2"); J("(()=>{const f=zone.foe;f.hp=0;f.dead=true;G.emit('kill',f)})()"); wait("ADQ.includes('bosschest')&&AD().filter(t=>!t.used).length===1"); ok('중간 보스 상자도 따로 나온다', True); J("use(AD().find(t=>!t.used))"); wait("AD().filter(t=>t.opened).length===2"); ok('둘 다 열린다', True)
            # 두 상자를 다 남겨 둔 채 먼저 나온 것부터 연다. 애드센스는 새로 청하면 먼저 것이 죽는다
            step = lambda k: J(f"(()=>{{const t={k},p=G.level.near(t.x,t.z,.9,1.3);G.hero.place(p.x,p.z,0)}})()"); trial('regrave'); wait("AD().filter(t=>!t.used).length===1"); J("self.C1=AD().find(t=>!t.used);ADQ.length=0"); J("(()=>{const p=G.level.packs.find(p=>p.kind==='boss'||p.kind==='mid');G.hero.place(p.x+2,p.z+2,0)})()"); wait("zone.foe&&zone.bossState===2"); J("(()=>{const f=zone.foe;f.hp=0;f.dead=true;G.emit('kill',f)})()"); wait("ADQ.includes('bosschest')&&AD().filter(t=>!t.used).length===2"); J("self.C2=AD().find(t=>!t.used&&t!==C1)")
            step('C1'); pg.wait_for_timeout(500); J("use(C1)"); pg.wait_for_timeout(700); a1 = J("!!C1.opened"); step('C2'); pg.wait_for_timeout(500); J("use(C2)"); pg.wait_for_timeout(700); ok('둘을 남겨 두어도 처음 눌렀을 때 바로 열린다', a1 and J("!!C2.opened"), (a1, J('TOAST.slice(-4)')))
        else: ok('광고가 없으면 상자는 안 나온다', J('AD().length') == 0)
        w, seen = trial('bath'); sp = J('[SP,MAX]'); ok('2장은 세 무리, 정예와 도살꾼만, 한꺼번에 일곱까지', len(w) == 3 and len(sp[0]) == sum(x['n'] + x.get('brute', 0) for x in w) and sp[0].count('brute') == 2 and all(x == 'brute' or x >= 1 for x in sp[0]) and 4 <= sp[1] <= 7, (w, sp))
        go('abbey'); J(begin); wait("zone.trial.wave===1&&zone.trial.foes.length>2"); J("(()=>{const t=zone.trial.t;let b=null,d=0;for(const q of G.level.packs){const k=Math.hypot(q.x-t.x,q.z-t.z);if(k>d){d=k;b=q}}G.hero.place(b.x,b.z,0)})()"); wait("!zone.trial"); ok('멀리 떠나면 적이 사라지고 제단은 다시 쓸 수 있다', J("!SH().used&&!G.foes.some(f=>!f.dead&&String(f.pack).startsWith('trial'))")); ok('다시 시작된다', bool(J(begin)))
        # ── 되풀이 막기 ── 이기면 꺼지고, 나갔다 와도 꺼져 있고, 그 구역을 깨면 다시 켜진다
        slain = "(()=>{const f=zone.foe;f.hp=0;f.dead=true;G.emit('kill',f)})()"; near = "(()=>{const p=G.level.packs.find(p=>p.kind==='boss'||p.kind==='mid');G.hero.place(p.x+2,p.z+2,0)})()"
        trial('rehouse'); ok('이기면 저장에 꺼짐으로 남는다', J("P.flags.spent.rehouse===1")); go('rehouse'); J('TOAST.length=0'); r0 = J(begin); ok('다시 들어와도 꺼져 있다', r0 is None and J("SH().spent&&SH().dark&&!SH().used") and any('다시 켜져요' in t for t in J('TOAST')), (r0, J('TOAST')))
        J(near); wait("zone.bossState===2"); J(slain); wait("P.done.rehouse&&!SH().spent"); wait("TOAST.some(t=>t.includes('다시 켜졌어요'))"); ok('구역을 깨면 그 자리에서 다시 켜진다', J("!SH().dark&&!P.flags.spent.rehouse&&SH().known")); pg.wait_for_timeout(600); w = J(begin); ok('켜진 제단은 다시 쓸 수 있다', len(w or []) == 3, w)
        for _ in range(400):
            if J("!zone.trial"): break
            J(sweep); pg.wait_for_timeout(50)
        go('rehouse'); ok('다시 이기면 또 꺼진다', J("SH().spent===true"))
        trial('city'); J(near); wait("zone.bossState===2"); J(slain); wait("P.done.city"); pg.wait_for_timeout(300); ok('먼저 이기고 구역을 깨면 이번에는 꺼진 채, 다음에 올 때 켜져 있다', J("SH().used&&!P.flags.spent.city")); go('city'); ok('다음에 오면 켜져 있다', J("!SH().spent&&!SH().dark"))
        go('crypt'); J("(()=>{const p=G.level.packs.find(p=>p.kind==='mid');G.hero.place(p.x+2,p.z+2,0)})()"); wait("zone.bossState===2"); J("use(SH())"); ok('보스와 싸우는 중에는 못 연다', J("!zone.trial&&!SH().used")); J("(()=>{const f=zone.foe;f.hp=0;f.dead=true;G.emit('kill',f)})()"); wait("P.done.crypt"); wait("TOAST.some(t=>t.includes('아직 시련의 제단'))"); ok('할 일을 마쳤는데 제단이 남았으면 지도에 알린다', J('SH().known===true'))
        err = [e for e in pg.errors if e.startswith(('PAGE', 'error'))]; ok('오류 없음', not err, err[:3])
        if OUT and ads:
            go('regrave'); J(begin); wait("zone.trial.wave>=1&&!zone.trial.list.length"); pg.wait_for_timeout(700); J("self.go=0;for(let i=0;i<4;i++)step(.03,true)"); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/a1.png'); J("self.go=1")
            for _ in range(400):
                if J("!zone.trial"): break
                J(sweep); pg.wait_for_timeout(50)
            pg.wait_for_timeout(900); J("(()=>{const t=AD().find(t=>!t.used),p=G.level.near(t.x,t.z,.9,1.3);G.hero.place(p.x,p.z,0)})()"); pg.wait_for_timeout(1500); J("self.go=0;for(let i=0;i<6;i++)step(.03,true)"); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/a2.png'); J("self.go=1;use(AD().find(t=>!t.used))"); pg.wait_for_timeout(1300); J("self.go=0;for(let i=0;i<6;i++)step(.03,true)"); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/a3.png')
for a in (True, False): print('광고 있는 판' if a else '광고 없는 판'); run(a)
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
