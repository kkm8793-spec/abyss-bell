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
    def walk(): J("(()=>{for(let i=0;i<200&&tutorial.step==='move'&&!document.querySelector('.coach.good');i++){const h=G.hero,Y=G.level.yard,x=Y.x-h.x,z=Y.z-h.z,d=Math.hypot(x,z)||1;G.input.move.x=x/d;G.input.move.z=z/d;step(.05,false)}G.input.move.x=G.input.move.z=0})()"); S(18)
    def hit(): J("self.ATK=true;Object.defineProperty(G.input,'attack',{get:()=>self.ATK,configurable:true})"); [S(10) for _ in range(12) if J("tutorial.step") == 'hit']; J("self.ATK=false"); S(20)
    def red(t): J("t=>{for(let i=0;i<170&&!(tutorial.red>t);i++)step(.05,false)}", t)
    def cast(i):
        if J("G.hero.cls==='lancer'") and i == 2: red(1.45)   # 받아치기는 터지기 직전에
        J("i=>G.input.queue.push({type:G.hero.C.skills[i].hold?'down':'skill',slot:i,aim:null})", i); S(16); J("i=>{G.hero.held[i]=false;G.input.queue.push({type:'up',slot:i})}", i); [S(8) for _ in range(24) if J("tutorial.step") == f's{i}']
    def roll():
        for _ in range(9):
            J("(()=>{for(let i=0;i<90&&!(tutorial.red>.5);i++)step(.05,false)})()"); J("G.input.move.x=-.7;G.input.queue.push({type:'dodge'})"); S(12); J("G.input.move.x=0"); S(22)
            if J("tutorial.step") != 'dodge': break
    def skills(): [cast(i) for i in (1, 2, 3, 4)]
    boot()
    for i, c in enumerate(('knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer')):
        fresh(c); S(3); on = J("tutorial.on&&tutorial.step") == 'move'; ok(f'{c}: 연습장에 허수아비 셋, 화살표가 그쪽을 가리킨다', J("G.foes.length===3&&G.foes.every(f=>f.prop)&&document.querySelector('.co-arrow').classList.contains('on')")); t0 = said(); walk(); a = J("tutorial.step"); r1 = ring(); hit(); got, rings, names = [], [], []
        for k in (1, 2, 3, 4): got.append(J("tutorial.step")); rings.append(f'b-s{k}' in ring()); names.append(J("k=>document.querySelector('.coach p').textContent.includes(G.hero.C.skills[k].name)&&document.querySelector('.co-s').textContent.length>8", k)); cast(k)
        d = J("tutorial.step"); r3 = ring(); roll(); f = J("tutorial.step"); hp = J("G.hero.hp>0"); S(110)
        ok(f'{c}: 이동, 공격, 스킬 넷, 회피를 차례로 마친다', on and '끌어서' in t0 and a == 'hit' and got == ['s1', 's2', 's3', 's4'] and d == 'dodge' and f in ('end', None) and hp and not J("tutorial.on"), (on, t0, a, got, d, f)); ok(f'{c}: 스킬 이름을 부르고 그 버튼에 고리가 있다', 'b-attack' in r1 and all(rings) and all(names) and 'b-dodge' in r3, (r1, rings, names, r3))
        ok(f'{c}: 끝나도 허수아비는 남고 화살표가 문을 가리킨다', J("G.foes.length===3&&settings.tut===1&&!P.flags.tut&&document.querySelector('.co-arrow').classList.contains('on')&&!document.querySelector('.coach.on')&&!document.querySelector('.teach')"), J("[G.foes.length,settings.tut,P.flags,document.querySelector('.co-arrow').className]"))
    ok('경험치, 킬 수, 돈은 그대로', J("G.hero.xp===0&&G.hero.kills===0&&G.hero.gold===30&&G.hero.level===1"), J("[G.hero.xp,G.hero.kills,G.hero.gold]"))
    J("(()=>{const Y=G.level.yard;G.hero.place(Y.x,Y.z,0);G.ui.talents=async()=>{self.PICK=1;return null};G.hero.owed=1})()"); S(60); ok('허수아비 곁에서도 레벨업 고르기가 열린다', J("self.PICK===1")); J("G.hero.owed=0;G.ui.talents=async()=>null")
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
    # 새 캐릭터는 매번 연습한다. 해 본 사람이 다음 캐릭터에서 건너뛰어도 한 줄 안내는 그대로
    J("G.ui.closeAll();setSlot(1)"); J("settings.tut=1"); fresh('witch', clear=False); S(3); ok('두 번째 캐릭터도 연습한다', J("tutorial.on&&tutorial.step") == 'move' and J("briefs().length") >= 1, J("[tutorial.on,briefs().length]")); J("step(.01,true)"); pg.wait_for_timeout(400); pg.locator('.co-skip').tap(); S(3); ok('두 번째에서 건너뛰어도 안내 설정은 그대로', J("settings.tut===1&&!tutorial.on&&!P.flags.tut"))
    # 연습하다 닫았다가 이어하기
    fresh('rogue'); walk(); J("save()"); had = J("P.flags.tut"); pg.reload(wait_until='commit'); boot(); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'"); pg.wait_for_timeout(1500); S(3); ok('연습하다 닫으면 이어할 때 다시 시작한다', had and J("tutorial.on&&tutorial.step") == 'move' and '끌어서' in said(), (had, said(), J("[tutorial.on,tutorial.step,P.flags,G.mode,G.area,document.querySelector('.coach').className]")))
    # 첫 대화 중에 닫아도 연습은 남는다. 탑으로 떠난 캐릭터에게는 뒤늦게 뜨지 않는다
    J("localStorage.clear()"); pg.reload(wait_until='commit'); boot(); J("(()=>{self.TALK=0;G.ui.dialog=()=>{self.TALK=1;return new Promise(()=>{})};self.TUT=1;self.DONE=0;begin('mage')})()"); W("self.TALK&&G.mode==='talk'"); pg.reload(wait_until='commit'); boot(); J("(()=>{const o=G.ui.dialog;self.TALK=0;G.ui.dialog=async()=>{self.TALK++}})()"); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'&&tutorial.on"); ok('첫 대화 중에 닫으면 대화부터 다시 하고 연습한다', J("self.TALK===1&&P.flags.intro===true"), J("[self.TALK,P.flags]"))
    J("save()"); pg.reload(wait_until='commit'); boot(); W("document.querySelector('.title.ready')"); J("(()=>{const s=JSON.parse(localStorage.getItem('abyss-bell-saves'));self.HAD=Object.values(s.slots)[0].P.flags.tut})()"); W("document.querySelector('.title.ready .t-menu .wax')"); pg.locator('.t-menu .wax').tap(); W("G.mode==='play'&&G.area==='camp'"); J("travel('grave')"); W("G.mode==='play'&&G.area==='grave'"); J("save()"); ok('떠나면 표시가 지워진다', J("self.HAD===true&&!P.flags.tut&&settings.tut===1"), J("[self.HAD,P.flags,settings.tut]"))
    # 연습 중에 문으로 나가기
    walk(); hit(); J("travel('grave')"); W("G.mode==='play'&&G.area==='grave'"); S(5); ok('연습 중에 떠나면 조용히 끝난다', not J("tutorial.on") and J("settings.tut") == 1 and not J("P.flags.tut") and said() == '' and not J("document.querySelector('.teach,.coaching')")); J("travel('camp')"); W("G.mode==='play'&&G.area==='camp'"); S(5); ok('돌아와도 다시 뜨지 않고 허수아비는 다시 서 있다', not J("tutorial.on") and J("G.foes.length===3"))
    fresh('knight'); walk(); J("(()=>{const s=G.level.start;G.hero.place(s.x,s.z,0)})()"); S(3); ok('연습장에서 멀어지면 화살표가 알려 준다', J("tutorial.step==='hit'&&document.querySelector('.co-arrow').classList.contains('on')")); J("(()=>{const Y=G.level.yard;G.hero.place(Y.x,Y.z,0)})()"); S(3); ok('돌아가면 사라진다', not J("document.querySelector('.co-arrow').classList.contains('on')"))
    J("(()=>{const f=G.foes[0];G.hero.inv=0;G.hero.place(f.x,f.z,0)})()"); S(40); ok('허수아비 안에 끼지 않는다', J("Math.hypot(G.hero.x-G.foes[0].x,G.hero.z-G.foes[0].z)") > .6)
    # 받아치기: 빨리 누르면, 안 누르면, 제때 누르면
    fresh('lancer'); walk(); hit(); cast(1); st = lambda: J("[...document.querySelectorAll('.coach p')].map(e=>e.textContent).join('|')"); gone = lambda: J("(()=>{for(let i=0;i<60&&tutorial.red>=0;i++)step(.05,false)})()"); press = lambda: J("G.input.queue.push({type:'skill',slot:2,aim:null})")
    ok('받아치기가 무엇이고 언제 누르는지 알려 준다', J("tutorial.step") == 's2' and '받아치기' in st() and '직전에' in st(), st()); press(); S(6); ok('빨간 바닥이 없을 때 누르면 넘어가지 않는다', J("tutorial.step") == 's2' and '받아쳤' not in st()); red(.5); press(); gone(); S(2); ok('너무 빠르면 빨랐다고 알려 준다', '빨랐' in st() and J("tutorial.step") == 's2', st())
    red(1.25); ok('누를 때가 되면 「지금!」', '지금!' in st() and J("!!document.querySelector('.coach.now')"), st()); gone(); S(2); ok('안 누르면 늦었다고 알려 준다', '늦었' in st() and J("tutorial.step") == 's2', st()); h1 = J("G.hero.hp"); red(1.5); press(); gone(); S(2); ok('제때 누르면 받아친다', '받아쳤' in st() and J("G.hero.hp") == h1, (st(), h1, J("G.hero.hp"))); [S(8) for _ in range(24) if J("tutorial.step") == 's2']; ok('다음 스킬로 넘어간다', J("tutorial.step") == 's3', J("tutorial.step"))
    fresh('lancer'); walk(); hit(); cast(1); [(red(.1), gone(), S(2)) for _ in range(5)]; ok('다섯 번 놓치면 그냥 넘어간다', '괜찮아요' in st(), st()); ok('여섯 직업 스킬 24개에 쉬운 설명이 있다', J("import('./js/data.js').then(m=>Object.values(m.CLASSES).every(c=>c.skills.slice(1).every(s=>s.tip?.length>8)))"))
    # 메뉴가 열려 있는 동안은 숨고, 회피하지 않으면 넘어가지 않는다
    fresh('mage'); walk(); hit(); skills(); h0 = J("G.hero.hp"); S(130); ok('가만히 있으면 회피 단계에 머물고 조금만 다친다', J("tutorial.step") == 'dodge' and 0 < h0 - J("G.hero.hp") < 12, (J("tutorial.step"), h0, J("G.hero.hp"))); pg.locator('.hbtn').first.tap(); W("G.ui.blocking"); S(3); ok('가방을 열면 글상자가 숨는다', said() == ''); J("G.ui.closeAll()"); S(3); ok('닫으면 다시 보인다', '회피' in said(), said())
    er = [e for e in pg.errors if 'ERR_FAILED' not in e]; ok('오류 없음', not er, er[:3])
with open_page('index.html', w=1280, h=720, query='?test&lang=en', lang='en') as pg:
    J = pg.evaluate; W = lambda js, t=90000: pg.wait_for_function(js, timeout=t); S = lambda k=10: J("n=>{for(let i=0;i<n;i++)step(.05,false)}", k); W("window.READY&&READY()"); J("(()=>{%s G.halt=true;setInterval(()=>{if(self.DONE===0||G.mode==='load'||G.mode==='talk')step(.05,false)},15);self.TUT=1;self.DONE=0;begin('knight').then(()=>{self.DONE=1})})()" % STUB); W("self.DONE&&G.mode==='play'"); S(3)
    ok('PC에서는 키로 알려 준다', J("[...document.querySelectorAll('.coach kbd')].map(e=>e.textContent).join('')") == 'WASD'); pg.keyboard.down('d'); S(38); pg.keyboard.up('d'); J("(()=>{const Y=G.level.yard;G.hero.place(Y.x,Y.z,0)})()") if J("tutorial.step") == 'move' and J("Math.hypot(G.hero.x-G.level.start.x,G.hero.z-G.level.start.z)>4") else None; S(20); ok('키보드로 움직이면 넘어간다', J("tutorial.step") == 'hit', J("tutorial.step")); ok('영어 글', 'left mouse button' in J("document.querySelector('.coach p').textContent"))
    q = J("(()=>{const h=G.hero,d=G.foes.reduce((a,b)=>Math.hypot(a.x-h.x,a.z-h.z)<Math.hypot(b.x-h.x,b.z-h.z)?a:b),q=G.gfx.screen(d.x,.6,d.z);return[q.x,q.y]})()"); pg.mouse.move(*q); pg.mouse.move(q[0] + 2, q[1]); pg.mouse.down(); [S(10) for _ in range(12) if J("tutorial.step") == 'hit']; pg.mouse.up(); S(20); T = []
    for k in '1234': T.append(J("[...document.querySelectorAll('.coach kbd')].map(e=>e.textContent).join()")); pg.keyboard.down(k); S(16); pg.keyboard.up(k); [S(8) for _ in range(24) if J("tutorial.step") == 's' + k]
    ok('마우스로 공격, 숫자 키로 스킬 넷', J("tutorial.step") == 'dodge' and T == ['1', '2', '3', '4'], (J("tutorial.step"), T)); J("(()=>{const Y=G.level.yard;G.hero.place(Y.x,Y.z,0)})()"); J("(()=>{for(let i=0;i<90&&!(tutorial.red>.5);i++)step(.05,false)})()"); pg.keyboard.down('d'); pg.keyboard.press('Space'); S(12); pg.keyboard.up('d'); S(28); ok('스페이스로 회피', J("tutorial.step") == 'end', J("tutorial.step")); er = [e for e in pg.errors if 'ERR_FAILED' not in e]; ok('오류 없음(PC)', not er, er[:3])
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
