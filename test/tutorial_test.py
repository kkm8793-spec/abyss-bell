"""조작 연습과 첫 안내: 여섯 직업이 끝까지, 건너뛰기, 중간에 나갔다 오기, 문으로 나가기, 다시 하기, 물약·가방·흡수한 힘 안내. python3 test/tutorial_test.py [찍을 폴더]"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import open_page
n = bad = 0; OUT = sys.argv[1] if len(sys.argv) > 1 else None
def ok(name, v, info=''):
    global n, bad; n += 1; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info, flush=True)
STUB = "const U=G.ui;U.dialog=async()=>{};U.nick=async()=>null;U.talents=async()=>null;U.absorb=async()=>{};"
with open_page('index.html', w=390, h=844, touch=True, query='?test&lang=ko') as pg:
    J = pg.evaluate; W = lambda js, t=90000: pg.wait_for_function(js, timeout=t)
    S = lambda k=10: J("n=>{for(let i=0;i<n;i++)step(.05,false)}", k)
    said = lambda: J("document.querySelector('.coach.on:not(.veil) p')?.textContent||''"); ring = lambda: J("document.querySelector('.co-ring')?.parentNode?.className||''")
    def boot(): W("window.READY&&READY()"); J("(()=>{%s G.halt=true;self.KEEP||=setInterval(()=>{if(self.DONE===0||G.mode==='load'||G.mode==='talk')step(.05,false)},15)})()" % STUB)
    def fresh(cls, clear=True, tut=1):
        if clear: J("localStorage.clear()"); pg.reload(wait_until='commit'); boot()
        J("([c,t])=>{self.TUT=t;self.DONE=0;begin(c).then(()=>{self.DONE=1})}", [cls, tut]); W("self.DONE&&G.mode==='play'&&G.area==='camp'")
    def walk(): J("G.input.move.x=-.7;G.input.move.z=-.3"); S(26); J("G.input.move.x=G.input.move.z=0"); S(18)
    def hit(): J("self.ATK=true;Object.defineProperty(G.input,'attack',{get:()=>self.ATK,configurable:true})"); [S(10) for _ in range(12) if J("tutorial.step") == 'hit']; J("self.ATK=false"); S(20)
    boot()
    for i, c in enumerate(('knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer')):
        fresh(c); S(3); on = J("tutorial.on&&tutorial.step") == 'move'; t0 = said(); walk(); a = J("tutorial.step"); r1 = ring(); d = J("tutorial.dummy&&Math.hypot(tutorial.dummy.x-G.hero.x,tutorial.dummy.z-G.hero.z)"); hit(); b = J("tutorial.step"); r2 = ring()
        J("G.input.queue.push({type:'skill',slot:1,aim:null})"); S(45); e = J("tutorial.step"); r3 = ring()
        for _ in range(4):
            S(19); J("G.input.move.x=.7;G.input.queue.push({type:'dodge'})"); S(12); J("G.input.move.x=0"); S(28)
            if J("tutorial.step") != 'dodge': break
        f = J("tutorial.step"); hp = J("G.hero.hp>0"); S(110)
        ok(f'{c}: 이동, 공격, 스킬, 회피를 차례로 마친다', on and '끌어서' in t0 and (a, b, e, f) == ('hit', 'skill', 'dodge', 'end') and hp and not J("tutorial.on"), (on, t0, a, d, b, e, f)); ok(f'{c}: 눌러야 할 버튼에 고리가 있다', 'b-attack' in r1 and 'b-s1' in r2 and 'b-dodge' in r3, (r1, r2, r3))
        ok(f'{c}: 끝나면 허수아비가 사라지고 문 쪽 화살표가 뜬다', J("G.foes.length===0&&settings.tut===1&&!P.flags.tut&&document.querySelector('.co-arrow').classList.contains('on')&&!document.querySelector('.coach.on')&&!document.querySelector('.teach')"), J("[G.foes.length,settings.tut,P.flags,document.querySelector('.co-arrow').className]"))
    ok('경험치, 킬 수, 돈은 그대로', J("G.hero.xp===0&&G.hero.kills===0&&G.hero.gold===30&&G.hero.level===1"), J("[G.hero.xp,G.hero.kills,G.hero.gold]"))
    # 처음 필요할 때 한 번
    J("G.hero.hp=G.hero.stats.maxHp*.3;G.ui.banner('이름')"); S(20); ok('큰 이름이 떠 있는 동안은 기다린다', said() == ''); W("!document.querySelector('.banner.on')"); S(12); ok('체력이 줄면 물약을 알려 준다', '물약' in said() and 'b-potion' in ring(), (said(), ring())); J("G.input.queue.push({type:'potion'})"); S(4); ok('마시면 사라진다', said() == ''); J("G.hero.hp=G.hero.stats.maxHp*.3;G.hero.potionCd=0"); S(20); ok('두 번 알려 주지 않는다', said() == ''); J("G.hero.hp=G.hero.stats.maxHp")
    J("G.pickup(makeItem(20,{slot:'weapon',rar:2,cls:G.hero.cls}))"); S(40); ok('더 강한 장비를 주우면 가방을 알려 준다', '가방' in said() and 'hbtn' in ring(), (said(), ring())); OUT and (J("step(.01,true)"), pg.wait_for_timeout(500), pg.screenshot(path=f'{OUT}/t_bag.png')); S(200); ok('조금 지나면 스스로 사라진다', said() == '' and J("settings.tips.split(',').sort().join()") == 'bag,potion', J("settings.tips"))
    J("G.hero.souls.digger=1;G.hero.equip=['digger',null];G.hero.refresh();G.emit('souls')"); S(12); pg.wait_for_timeout(300); S(40); ok('첫 힘을 끼우면 쓰는 법을 알려 준다', '흡수한 힘' in said() and 'b-s5' in ring(), (said(), ring(), J("document.querySelector('.b-s5').className"))); J("G.input.queue.push({type:'skill',slot:5,aim:null})"); S(6); ok('써 보면 사라진다', said() == '')
    # 문으로 나가면 화살표도 사라진다
    J("travel('grave')"); W("G.mode==='play'&&G.area==='grave'"); S(3); ok('묘지에서는 화살표가 없다', not J("document.querySelector('.co-arrow').classList.contains('on')"))
    # 건너뛰기(진짜 손가락)
    fresh('knight'); S(3); J("step(.01,true)"); pg.wait_for_timeout(400); pg.locator('.co-skip').tap(); S(4); ok('건너뛰기', not J("tutorial.on") and J("settings.tut") == 2 and not said() and not J("P.flags.tut")); J("G.hero.hp=20"); S(20); ok('건너뛰면 뒤의 안내도 없다', said() == ''); J("G.hero.hp=G.hero.stats.maxHp")
    ok('목표 줄이 돌아온다', '북쪽 문' in J("document.querySelector('.objective').textContent") and not J("document.querySelector('.hud').classList.contains('coaching')"))
    # 설정에서 다시 하기
    J("G.ui.closeAll?.()"); pg.locator('.hbtn').nth(1).tap(); pg.wait_for_selector('.sheet .practice'); OUT and pg.screenshot(path=f'{OUT}/t_set.png'); pg.locator('.practice').tap(); pg.wait_for_function("!G.ui.blocking"); S(3); ok('설정에서 다시 해 볼 수 있다', J("tutorial.on&&tutorial.step") == 'move'); pg.locator('.co-skip').tap(); S(2); ok('다시 하다 그만두어도 된다', not J("tutorial.on") and J("settings.tut") == 2)
    # 연습하다 닫았다가 이어하기
    fresh('rogue'); walk(); J("save()"); had = J("P.flags.tut"); pg.reload(wait_until='commit'); boot(); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'"); pg.wait_for_timeout(1500); S(3); ok('연습하다 닫으면 이어할 때 다시 시작한다', had and J("tutorial.on&&tutorial.step") == 'move' and '끌어서' in said(), (had, said(), J("[tutorial.on,tutorial.step,P.flags,G.mode,G.area,document.querySelector('.coach').className]")))
    # 첫 대화 중에 닫아도 연습은 남는다. 탑으로 떠난 캐릭터에게는 뒤늦게 뜨지 않는다
    J("localStorage.clear()"); pg.reload(wait_until='commit'); boot(); J("(()=>{self.TALK=0;G.ui.dialog=()=>{self.TALK=1;return new Promise(()=>{})};self.TUT=1;self.DONE=0;begin('mage')})()"); W("self.TALK&&G.mode==='talk'"); pg.reload(wait_until='commit'); boot(); J("(()=>{const o=G.ui.dialog;self.TALK=0;G.ui.dialog=async()=>{self.TALK++}})()"); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'&&tutorial.on"); ok('첫 대화 중에 닫으면 대화부터 다시 하고 연습한다', J("self.TALK===1&&P.flags.intro===true"), J("[self.TALK,P.flags]"))
    J("save()"); pg.reload(wait_until='commit'); boot(); W("document.querySelector('.title.ready')"); J("(()=>{const s=JSON.parse(localStorage.getItem('abyss-bell-saves'));self.HAD=Object.values(s.slots)[0].P.flags.tut})()"); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'"); J("travel('grave')"); W("G.mode==='play'&&G.area==='grave'"); J("save()"); ok('떠나면 표시가 지워진다', J("self.HAD===true&&!P.flags.tut&&settings.tut===1"), J("[self.HAD,P.flags,settings.tut]"))
    # 연습 중에 문으로 나가기
    walk(); hit(); J("travel('grave')"); W("G.mode==='play'&&G.area==='grave'"); S(5); ok('연습 중에 떠나면 조용히 끝난다', not J("tutorial.on") and J("settings.tut") == 1 and not J("P.flags.tut") and said() == '' and not J("document.querySelector('.teach,.coaching')")); J("travel('camp')"); W("G.mode==='play'&&G.area==='camp'"); S(5); ok('돌아와도 다시 뜨지 않는다', not J("tutorial.on") and not J("G.foes.length"))
    fresh('knight'); walk(); J("(()=>{const h=G.hero,d=tutorial.dummy;let b=null,m=0;for(let x=-9;x<9;x++)for(let z=-9;z<11;z++){const q=G.level.near(d.x+x,d.z+z,0,.6);if(q&&!G.level.blocked(q.x,q.z,.6)){const e=Math.hypot(q.x-d.x,q.z-d.z);if(e>m&&e<9){m=e;b=q}}}h.place(b.x,b.z,0)})()"); S(3); ok('허수아비에서 멀어지면 화살표가 알려 준다', J("document.querySelector('.co-arrow').classList.contains('on')")); J("G.hero.place(tutorial.dummy.x+1.5,tutorial.dummy.z,0)"); S(3); ok('가까이 가면 사라진다', not J("document.querySelector('.co-arrow').classList.contains('on')"))
    # 메뉴가 열려 있는 동안은 숨고, 회피하지 않으면 넘어가지 않는다
    fresh('mage'); walk(); hit(); J("G.input.queue.push({type:'skill',slot:1,aim:null})"); S(45); h0 = J("G.hero.hp"); S(130); ok('가만히 있으면 회피 단계에 머물고 조금만 다친다', J("tutorial.step") == 'dodge' and 0 < h0 - J("G.hero.hp") < 12, (J("tutorial.step"), h0, J("G.hero.hp"))); pg.locator('.hbtn').first.tap(); W("G.ui.blocking"); S(3); ok('가방을 열면 글상자가 숨는다', said() == ''); J("G.ui.closeAll()"); S(3); ok('닫으면 다시 보인다', '회피' in said(), said())
    er = [e for e in pg.errors if 'ERR_FAILED' not in e]; ok('오류 없음', not er, er[:3])
with open_page('index.html', w=1280, h=720, query='?test&lang=en', lang='en') as pg:
    J = pg.evaluate; W = lambda js, t=90000: pg.wait_for_function(js, timeout=t); S = lambda k=10: J("n=>{for(let i=0;i<n;i++)step(.05,false)}", k); W("window.READY&&READY()"); J("(()=>{%s G.halt=true;setInterval(()=>{if(self.DONE===0||G.mode==='load'||G.mode==='talk')step(.05,false)},15);self.TUT=1;self.DONE=0;begin('knight').then(()=>{self.DONE=1})})()" % STUB); W("self.DONE&&G.mode==='play'"); S(3)
    ok('PC에서는 키로 알려 준다', J("[...document.querySelectorAll('.coach kbd')].map(e=>e.textContent).join('')") == 'WASD'); pg.keyboard.down('w'); S(30); pg.keyboard.up('w'); S(20); ok('키보드로 움직이면 넘어간다', J("tutorial.step") == 'hit', J("tutorial.step")); ok('영어 글', 'left mouse button' in J("document.querySelector('.coach p').textContent"))
    q = J("(()=>{const d=tutorial.dummy,q=G.gfx.screen(d.x,.6,d.z);return[q.x,q.y]})()"); pg.mouse.move(*q); pg.mouse.move(q[0] + 2, q[1]); pg.mouse.down(); [S(10) for _ in range(12) if J("tutorial.step") == 'hit']; pg.mouse.up(); S(20); pg.keyboard.press('1'); S(45); ok('마우스와 1번 키로 공격과 스킬', J("tutorial.step") == 'dodge', J("tutorial.step")); S(19); pg.keyboard.down('d'); pg.keyboard.press('Space'); S(12); pg.keyboard.up('d'); S(28); ok('스페이스로 회피', J("tutorial.step") == 'end', J("tutorial.step")); er = [e for e in pg.errors if 'ERR_FAILED' not in e]; ok('오류 없음(PC)', not er, er[:3])
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
