"""2장 군주·일반 적 실제 게임 화면: python3 test/ch2lord_shot.py <bed|city|rehouse…> <이름> [w h] [장면,장면]
장면(bed): idle, pat, quilt, pillows, hug, lull(번짐), lullin(줄어듦), spill, gaze, tuck, fall / 일반 지역: foes"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'tools')); from shot import open_page
A, name = sys.argv[1:3]; w, h = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (390, 844); SC = sys.argv[5].split(',') if len(sys.argv) > 5 else ['idle']; FACE = 'face' in sys.argv  # face: 화면 글을 숨기고 군주를 가운데로
with open_page('index.html', w=w, h=h, touch=True, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()')
    pg.evaluate("""async()=>{G.halt=true;G.ui.dialog=async()=>{};G.ui.absorb=async()=>{};G.ui.souls=()=>{};G.ui.talents=async o=>o[0];document.querySelectorAll('#ui .title,#title').forEach(e=>e.remove());G.gfx.setQuality('high');begin('knight')}""")
    pg.wait_for_function("G.mode==='play'||(step(1/30,false),false)", polling=20)
    pg.evaluate("a=>{G.hero.level=16;G.hero.refresh();travel(a)}", A); pg.wait_for_function(f"G.area==='{A}'&&G.mode==='play'", polling=50)
    pg.evaluate("""async()=>{window.KIT=await import('./js/foes-kit.js');window.CH=(await import('./js/bosses-ch2lord.js')).CH2L.sleep;window.FO=await import('./js/foes.js');await (await import('./js/model.js')).preload(['sleep','sleeper','lampman']);
      window.go=async(s,fn)=>{for(let i=0;i<s*30;i++){G.hero.hp=G.hero.stats.maxHp;fn&&fn();step(1/30,false);if(i%6==0)await new Promise(r=>setTimeout(r))}};
      window.boss=async()=>{let f;G.hero.place?.(0,9,Math.PI);for(let i=0;i<60&&!(f=G.foes.find(q=>q.type==='sleep'));i++)await go(.1);return f};
      window.scene=async s=>{const f=await boss();if(!f.awake){f.wake()}await go(window.once?.1:7);window.once=1;const back=window.FACE;f.invuln=f.unstop=false;f.cd=99;f.script=[];for(let i=0;i<40&&f.act;i++)await go(.4,()=>{});KIT.stopAct(f);(await import('./js/foes-boss.js')).sweepHaz(f);if(f.S){f.S.zones.length=0;f.S.d=0}for(const q of G.foes)if(q.summoned)q.hidden=true;f.phase=s==='gaze'||s==='hug'?3:2;f.x=f.home.x;f.z=f.home.z;G.hero.place?.(f.x+(s==='idle'?2.6:3.3),f.z+(s==='idle'?-.6:.8),0);G.hero.yaw=-1.8;if(back){G.hero.place?.(f.x+2.1,f.z+1.7,0);f.yaw=.785;document.querySelectorAll('#ui').forEach(e=>e.style.visibility='hidden')};await go(.5);
        const T={idle:0,pat:1.75,quilt:1.35,pillows:1.6,hug:1.2,lull:3.9,lullin:1.6,spill:3.6,gaze:1.5,tuck:1.08,fall:1.9}[s];if(s==='fall'){f.phase=3;f.hp=1;const C=await import('./js/combat.js');C.hurtFoe(f,{flat:1e8,noProc:true,sure:true})}else if(s!=='idle'){KIT.run(f,CH.moves[s==='lullin'||s==='spill'?'lull':s].go(f));if(s==='spill')f.crib=1e9}await go(T,s==='spill'?()=>{f.crib=1e9}:null);G.ui.closeAll?.();step(1/60)}}""")
    pg.evaluate('v=>{window.FACE=v}', FACE)
    for s in SC:
        if s == 'foes': pg.evaluate("""async()=>{for(const q of G.foes)q.hidden=true;const h=G.hero;for(const [t,a,b] of [['sleeper',-1.5,-3],['sleeper',2.2,-2.2],['lampman',-3.2,-.4],['sleeper',-2.6,2.2],['lampman',1.4,-5]]){const p=G.level.clamp(h.x+a,h.z+b,h.x,h.z,.5);FO.spawnFoe(t,p.x,p.z,{level:12,pack:99,asleep:false})}await go(3.1);step(1/60)}""")
        else: pg.evaluate("s=>scene(s)", s)
        pg.screenshot(path=f'/tmp/ch_b2l_{name}_{s}.png')
    print(name, pg.evaluate("({calls:G.gfx.renderer.info.render.calls,tris:G.gfx.renderer.info.render.triangles})"), [e for e in pg.errors if '404' not in e][:6])
