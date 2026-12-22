"""조각 모델 미리보기: python3 sculpt/look.py <kind,kind> <out.png> [views] [배율]
views(쉼표): front back side bust face iso game(실제 게임 거리) 또는 클립@진행률(예: atk1@.38). 기본 front,back,bust,iso"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import open_page
from PIL import Image
kinds = sys.argv[1].split(','); out = sys.argv[2]; views = (sys.argv[3] if len(sys.argv) > 3 else 'front,back,bust,iso').split(','); k_ = float(sys.argv[4]) if len(sys.argv) > 4 else 1; W, H = int(400 * k_), int(600 * k_)
with open_page('index.html', w=W, h=H, query='?test') as pg:
    pg.wait_for_function('window.READY&&READY()'); pg.evaluate("G.halt=true;document.querySelectorAll('#ui').forEach(e=>e.style.display='none');G.gfx.setQuality('high')")
    pg.evaluate("""async ks=>{const M=await import('./js/model.js'),X=await import('./js/gfx.js'),T=await import('three');await M.preload(ks);const f=new T.Mesh(new T.CircleGeometry(16,48).rotateX(-Math.PI/2),X.uber({color:'#3a3c42',rough:.7}));f.receiveShadow=true;G.scene.add(f);G.gfx.setLightmap(null,0,0,1,1);G.gfx.hero(0,0);
      G.gfx.setMood({ambient:'#7484a6',ambientI:1.1,sun:'#ffe2bd',sunI:3,fog:'#1a1c24',dark:[9,26],lamp:'#ffb066',lampI:9,bloom:.6,exposure:1.25,tint:'#ffffff'});let R=null,K=null;
      window.view=(k,v)=>{if(K!==k){if(R){G.scene.remove(R.object);R.dispose()}R=M.createRig(k,{seed:7});K=k;G.scene.add(R.object)}const m=v.match(/^(\\w+)@([\\d.]+)$/),yaw=.785+({front:.3,back:3.4,side:1.7,bust:.25,face:.1,iso:.5,game:.5}[v]??.55);R.stop();for(let i=0;i<40;i++)R.update(1/30,{x:0,z:0,yaw});if(m){R.play(m[1],{dur:1,hold:true});const n=Math.round(+m[2]*60);for(let i=0;i<n;i++)R.update(1/60,{x:0,z:0,yaw})}
        const h=R.height,c=G.camera;c.near=.3;if(v==='iso'||v==='game'||m){const d=v==='game'?26:h*4.6,p=.9;c.fov=v==='game'?12:22;c.position.set(Math.sin(.785)*Math.cos(p)*d,h*.45+Math.sin(p)*d,Math.cos(.785)*Math.cos(p)*d);c.lookAt(0,h*.45,0)}else{const z=v==='bust'?.42:v==='face'?.2:1.22,y=v==='bust'?h*.8:v==='face'?h*.89:h*.5,d=h*3;c.fov=2*Math.atan(h*z/2/d)*57.3;c.position.set(Math.sin(.785)*d,y+h*.14,Math.cos(.785)*d);c.lookAt(0,y,0)}
        c.updateProjectionMatrix();c.updateMatrixWorld();G.fx.update(1/60);G.gfx.render(1/60)}}""", kinds)
    s = Image.new('RGB', (W * len(views), H * len(kinds)))
    for r, k in enumerate(kinds):
        for c, v in enumerate(views): pg.evaluate('a=>view(...a)', [k, v]); pg.screenshot(path=f'/tmp/_look_{k}.png'); s.paste(Image.open(f'/tmp/_look_{k}.png').convert('RGB'), (c * W, r * H))
    s.save(out); print([e for e in pg.errors if '404' not in e and '조각 모델 없음' not in e][:4])
