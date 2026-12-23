"""실제 게임 화면 점검: python3 test/shots.py <직업> <지역:레벨> <이름> [w h]"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'tools')); from shot import open_page
cls, area, name = sys.argv[1:4]; w, h = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (390, 844); A, L = area.split(':')
with open_page('index.html', w=w, h=h, touch=True, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()'); pg.add_script_tag(path=str(pathlib.Path(__file__).parent / 'bot.js'))
    if A == 'title': pg.wait_for_timeout(2500); pg.screenshot(path=f'/tmp/s_{name}.png'); print(pg.errors[:5]); sys.exit()
    pg.evaluate("""async c=>{const D=await import('./js/data.js'),I=await import('./js/items.js');window.SK={};for(const k in D.CLASSES)SK[k]=D.CLASSES[k].skills;window.POWER=I.power;G.halt=true;G.D=G.ui.dialog;G.ui.dialog=async()=>{};G.ui.devour=async()=>Math.random()<.5?"eat":"burn";G.ui.talents=async o=>o[0];Object.defineProperty(G.input,'attack',{value:false,writable:true,configurable:true});document.querySelectorAll('#ui .title,#title').forEach(e=>e.remove());G.gfx.setQuality('high');begin(c)}""", cls)
    pg.wait_for_function("G.mode==='play'||(step(1/30,false),false)", polling=20)
    if A != 'camp': pg.evaluate("a=>{G.hero.level=a[1];G.hero.refresh();travel(a[0])}", [A, int(L)]); pg.wait_for_function(f"G.area==='{A}'&&G.mode==='play'", polling=50)
    pg.evaluate("window.go=async(n,bot)=>{for(let i=0;i<n;i++){if(bot)Bot.tick(1/30);step(1/30,false);if(i%5==0)await new Promise(r=>setTimeout(r))}}")
    pg.evaluate("go(20,false)"); pg.evaluate("step(1/60)"); pg.screenshot(path=f'/tmp/s_{name}_0.png')
    if A != 'camp':
        for k in range(1, 4):
            pg.evaluate("""async()=>{for(let k=0;k<900;k++){await go(2,true);const h=G.hero;if(G.foes.filter(f=>!f.dead&&f.awake&&Math.hypot(f.x-h.x,f.z-h.z)<7).length>=3&&k>25)break}await go(8,true)}"""); pg.evaluate("step(1/60)"); pg.screenshot(path=f'/tmp/s_{name}_{k}.png'); pg.evaluate("go(120,true)")
    print(name, pg.evaluate("({calls:G.gfx.renderer.info.render.calls,tris:G.gfx.renderer.info.render.triangles,geo:G.gfx.renderer.info.memory})"), pg.errors[:5])
