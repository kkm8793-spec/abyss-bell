"""python3 test/autoplay.py knight [분 한도] [skilled]  — 세 직업 챕터 완주 테스트(렌더링 없이 빠르게)"""
import sys, json, time, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'tools')); from shot import open_page
cls = sys.argv[1]; START = None
for a in list(sys.argv):
    if a.startswith('@'): sys.argv.remove(a); START = [a[1:].split(':')[0], int(a.split(':')[1])]
limit = float(sys.argv[2]) if len(sys.argv) > 2 else 30; skilled = len(sys.argv) > 3
SETUP = """async (a)=>{const [cls,sk]=a;const D=await import('./js/data.js'),I=await import('./js/items.js');window.SK={};for(const c in D.CLASSES)SK[c]=D.CLASSES[c].skills;window.POWER=I.power;window.SKILLED=sk;G.halt=true;Object.defineProperty(G.input,'attack',{value:false,writable:true,configurable:true});Object.defineProperty(G.input,'attackAim',{value:null,writable:true,configurable:true});
 // UI 대화·선택은 즉시 넘긴다
 G.ui.dialog=async()=>{};G.ui.absorb=async()=>{};G.ui.souls=()=>{};G.ui.talents=async o=>o[Math.floor(Math.random()*o.length)];G.ui.death=async()=>'retry';G.ui.ending=async(l,s)=>{(window.ENDS??=[]).push([s.title,s.level,s.time,s.deaths]);if(/3/.test(s.title))window.ENDED=s};G.ui.boon=async l=>l[0];G.ui.boonMany=async(l,n)=>{const r={};for(let i=0;i<n;i++){const b=l[i%l.length];r[b.id]=(r[b.id]||0)+1}return r};G.ui.towerHud=()=>{};G.ui.towerFloor=()=>{};G.ui.towerEnd=async s=>{window.ENDED=s;return 'camp'};G.ui.waystone=async()=>null;
 G.on('kill',f=>{const s=Bot.stat.areas[G.area]??={kills:0};s.kills++;});G.on('perfect',()=>Bot.stat.perfect++);G.on('heroDead',o=>{(Bot.stat.deathBy??=[]).push(G.area+':'+(G.hero.hurtBy||'?')+' Lv'+G.hero.level)});
 const d0=G.fx.decal.bind(G.fx);G.fx.decal=(t,...r)=>{if(/^warn/.test(t)){window.warned=true;clearTimeout(window.wt);window.wt=setTimeout(()=>window.warned=false,40)}return d0(t,...r)};
 window.HURTLOG={};const hh=G.on('heroHurt',k=>{const n=G.hero.hurtBy||'?';HURTLOG[n]=(HURTLOG[n]||0)+k});
 document.querySelectorAll('#ui > *').forEach(e=>{});begin(cls);}"""
RUN = """async (n)=>{const t0=performance.now();for(let i=0;i<n;i++){Bot.tick(1/30);step(1/30,false);if(i%4==0)await new Promise(r=>setTimeout(r));if(window.ENDED||performance.now()-t0>20000)break}
 const h=G.hero;return {area:G.area,mode:G.mode,t:Math.round(P?.time||0),real:Math.round(G.real),lv:h?.level,hp:h&&Math.round(h.hp)+'/'+h.stats.maxHp,atk:h&&Math.round(h.stats.atk),gold:h?.gold,kills:h?.kills,deaths:P?.deaths,foes:G.foes.length,awake:G.foes.filter(f=>f.awake&&!f.dead).length,seen:zone?.seen.size+'/'+G.level?.packs.length,seals:zone?.seals,exit:zone?.exitOpen,goal:Bot.goal&&(Bot.goal.type||Bot.goal.kind),pos:h&&[+h.x.toFixed(1),+h.z.toFixed(1)],boss:zone?.foe&&Math.round(zone.foe.hp),ended:window.ENDED||null}}"""
with open_page('index.html', w=200, h=300, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()'); pg.add_script_tag(path=str(pathlib.Path(__file__).parent / 'bot.js')); pg.evaluate(SETUP, [cls, skilled]);
    if START: pg.wait_for_timeout(500); [pg.evaluate(RUN, 300) for _ in range(2)]; pg.evaluate('a=>{G.hero.level=a[1];G.hero.refresh();travel(a[0])}', START)
    t0 = time.time(); last = None; same = 0; area = None; marks = []
    while time.time() - t0 < limit * 60:
        r = pg.evaluate(RUN, 900)
        if r['area'] != area: marks.append((r['area'], r['t'], r['lv'], r['atk'], r['deaths'])); area = r['area']
        print(json.dumps(r, ensure_ascii=False), flush=True)
        if len(pg.errors) > 12: break
        if r['ended']: break
        same = same + 1 if last == (r['kills'], r['area'], r['deaths'], r['seen'], r['seals'], r['boss']) else 0; last = (r['kills'], r['area'], r['deaths'], r['seen'], r['seals'], r['boss'])
        if same >= 5:
            print('멈춤 진단', json.dumps(pg.evaluate('''()=>{const h=G.hero,I=G.input;Bot.tick(1/30);return {mv:[I.move.x,I.move.z],en:I.enabled,blocking:G.ui.blocking,q:I.queue.length,vx:h.vx,vz:h.vz,x:h.x,z:h.z,act:String(h.act&&JSON.stringify(h.act,(k,v)=>typeof v==='function'?'f':v)||h.action||'').slice(0,300),stop:G.stopT,slow:G.slowT,sf:h.speedK,inv:h.inv,blocked:G.level.blocked(h.x,h.z,.4),goal:Bot.goal&&{x:Bot.goal.x,z:Bot.goal.z,k:Bot.goal.kind||Bot.goal.type,id:Bot.goal.id,r:Bot.goal.r,packId:Bot.goal.packId,hits:Bot.goal.hits},att:I.attack,foes:G.foes.map(f=>[f.type,+f.x.toFixed(1),+f.z.toFixed(1),f.awake,f.pack]),stuck:Bot.stuck,keys:Object.keys(h).filter(k=>/act|state|lock|root|busy|stun/i.test(k)).map(k=>k+'='+String(h[k]))}}'''), ensure_ascii=False)[:1800]); break
    print('구역별(이름, 진입 시각초, 레벨, 공격력, 누적사망):', marks); print('받은 피해(최대체력 배수):', pg.evaluate('HURTLOG')); print('기록:', json.dumps(pg.evaluate('Bot.stat'), ensure_ascii=False)); print('오류:', len(pg.errors)); [print(e) for e in pg.errors[:12]]
