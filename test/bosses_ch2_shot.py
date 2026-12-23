"""2장 중간 보스를 실제 게임 화면으로 찍는다: python3 test/bosses_ch2_shot.py <lamp|bather> <이름> <기술@초,...> [단계] → /tmp/ch_b2_<이름>.png"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'tools')); from shot import open_page
from PIL import Image
type_, name, shots = sys.argv[1], sys.argv[2], [s.split('@') for s in sys.argv[3].split(',')]; ph = int(sys.argv[4]) if len(sys.argv) > 4 else 1; A, L = {'lamp': ('city', 13), 'bather': ('bath', 15)}[type_]; w, h = 420, 700
with open_page('index.html', w=w, h=h, touch=True, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()')
    pg.evaluate("""()=>{G.halt=true;G.ui.dialog=async()=>{};G.ui.absorb=async()=>{};G.ui.souls=()=>{};G.ui.talents=async o=>o[0];document.querySelectorAll('#ui .title,#title').forEach(e=>e.remove());G.gfx.setQuality('high');begin('knight')}""")
    pg.wait_for_function("G.mode==='play'||(step(1/30,false),false)", polling=20)
    pg.evaluate("a=>{G.hero.level=a[1];G.hero.refresh();travel(a[0])}", [A, L]); pg.wait_for_function(f"G.area==='{A}'&&G.mode==='play'", polling=50)
    print(pg.evaluate("""async t=>{const K=await import('./js/foes-kit.js');window.go=async(s,fn)=>{for(let i=0;i<s*30;i++){step(1/30,false);G.hero.hp=G.hero.stats.maxHp;G.gfx.hurt?.(0);fn?.();if(i%6==0)await new Promise(r=>setTimeout(r))}};const M=(G.level.packs||[]).find(p=>p.kind==='mid');if(M){const q=G.level.near(M.x,M.z,3,5)||M;G.hero.place(q.x,q.z,0)}await go(1);window.B=G.foes.find(f=>f.type===t);if(!B){const F=await import('./js/foes.js');let b=null,m=0;for(const p of G.level.packs||[]){let q=99;for(let i=0;i<8;i++)q=Math.min(q,K.reach(p.x,p.z,i*.785,9,.5));if(q>m){m=q;b=p}}window.B=F.spawnFoe(t,b.x,b.z,{level:G.hero.level,pack:99});zone.foe=B;}for(const f of [...G.foes])if(f!==B){f.dead=true;f.hidden=true;f.rig.object.visible=false}const p=G.level.near(B.x,B.z,3.6,4.6)||B;G.hero.place(p.x,p.z,0);await go(1);B.wake();await go(4);return [B.type,B.x,B.z,B.awake,G.foes.length,B.lamps?.length]}""", type_))
    if ph > 1: pg.evaluate("async()=>{B.hp=1;B.force=true;await go(3.4)}")
    im = Image.new('RGB', (w * len(shots), h))
    for i, (m, t) in enumerate(shots):
        pg.evaluate("""async a=>{for(let k=0;k<200&&B.act&&!B.invuln;k++)await go(.1);const p=G.level.near(B.x,B.z,a[0]==='slide'||a[0]==='embers'||a[0]==='fling'?5.5:3.4,a[0]==='slide'?7:4.6);if(p&&a[0]!=='idle')G.hero.place(p.x,p.z,Math.atan2(B.x-p.x,B.z-p.z));if(a[0]==='step')B.lamps[0]?.off?.();B.act=null;B.wait=0;B.script=a[0]==='idle'?[]:[a[0]];B.busy=0;B.cd=a[0]==='idle'?9:0;for(let k=0;k<60&&a[0]!=='idle'&&B.last!==a[0];k++){B.cd=0;await go(.034)}await go(+a[1]);const u=document.getElementById('ui');u.style.visibility='hidden';step(1/60)}""", [m, t]); pg.screenshot(path='/tmp/_b2g.png'); im.paste(Image.open('/tmp/_b2g.png').convert('RGB'), (i * w, 0))
    im.save(f'/tmp/ch_b2_{type_}_{name}.png'); print(pg.evaluate("({hero:[G.hero.rig.object.visible,!!G.hero.rig.object.parent,G.hero.dead,G.hero.x,G.hero.z,B.x,B.z],calls:G.gfx.renderer.info.render.calls,tris:G.gfx.renderer.info.render.triangles})"), pg.errors[:6])
