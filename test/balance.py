"""밸런스 재기(렌더링 없음). 결과는 한 줄에 구역 하나씩 JSON으로 쌓인다.
python3 test/balance.py run knight [skilled] [up] [night] [n=1] [out=/tmp/bal/x.jsonl]   처음부터 끝까지. 구역에 들어설 때의 영웅을 그 줄(snap)에 함께 남긴다. night: 이어서 악몽까지(limit=1450)
python3 test/balance.py area x.jsonl city,bed [skilled] [n=3] [diff=0] [out=…]          남겨 둔 영웅으로 그 구역만 다시(죽으면 다시 하되 여섯 번까지)
python3 test/balance.py table a.jsonl b.jsonl … [diff=1]                                        표로 보기
dodge=0.7: 예고를 보고 구를 초당 확률(서툰 봇 2.5, 능숙한 봇 9). 봇은 조준이 완벽해서 1장에서도 안 죽는다. 사람에 가깝게 보려면 낮춘다
ads: 광고 상자(중간 보스, 시련의 제단)를 모두 광고를 보고 연다   noaltar: 시련의 제단을 지나친다
up: 골드가 되는 대로 장비를 강화한다(사람은 강화한다. autoplay의 봇은 안 한다)   upto=1,2,3: 1장, 2장, 3장에서 이 단계까지만(기본 5,5,5)"""
import sys, json, time, pathlib, statistics as st
H = pathlib.Path(__file__).parent; sys.path.insert(0, str(H.parent / 'tools')); sys.path.insert(0, str(H))
A = sys.argv[1:]; opt = dict(a.split('=', 1) for a in A if '=' in a); A = [a for a in A if '=' not in a]; mode = A[0]; ORDER = 'grave abbey crypt belfry city bath bed regrave rehouse mirror'.split()
def table(files):
    rows = [r for f in files for r in map(json.loads, open(f)) if r.get('diff', 0) == int(opt.get('diff', 0))]; key = lambda r: (r['area'],); mean = lambda a: sum(a) / len(a) if a else 0; pc = lambda a, q: sorted(a)[min(len(a) - 1, int(len(a) * q))] if a else 0
    print(f"{'구역':8} 판 레벨 공격력 체력 | 보통TTK 정예TTK 도살TTK 체력/공 | 한대% (p90,최대) 보스한대%(최대) | 받은피해 물약 30%아래 | 보스전 | 사망 (까닭) 동시 막힘")
    for a in ORDER:
        R = [r for r in rows if r['area'] == a and r.get('ok', 1) is not None]
        if not R: continue
        cat = lambda k: [x for r in R for x in r[k]]; ttk = lambda k: mean([x for r in R for x in r['ttk'].get(k, [])]); why = {}
        for w in cat('why'): why[w] = why.get(w, 0) + 1
        print(f"{a:8} {len(R):2} {mean([r['lv'] for r in R]):4.1f} {mean([r['atk'] for r in R]):5.0f} {mean([r['maxHp'] for r in R]):5.0f} | {ttk('n'):5.2f} {ttk('e'):6.2f} {ttk('b'):6.2f} {mean([x for r in R for x in r['need']]):5.1f} | {100*mean(cat('hit')):4.1f} ({100*pc(cat('hit'),.9):4.1f},{100*max(cat('hit') or [0]):4.0f}) {100*mean(cat('bhit')):4.1f} ({100*max(cat('bhit') or [0]):3.0f}) | {mean([r['took']/max(1,r['tries']) for r in R]):4.1f} {mean([r['pot']/max(1,r['tries']) for r in R]):3.1f} {mean([r['low']/max(1,r['tries']) for r in R]):4.2f} | {mean(cat('boss')):5.1f} | {mean([r['deaths'] for r in R]):4.2f} {dict(sorted(why.items(), key=lambda x: -x[1])[:3])} {max(r['awake'] for r in R)} {sum(1 for r in R if not r['done'])}")
    big = {}
    for r in rows:
        for w, k in r.get('big', []): big.setdefault(w, []).append(k)
    if big: print('40% 넘는 한 방:', {w: f'{len(v)}번 최대 {max(v):.2f}' for w, v in sorted(big.items(), key=lambda x: -max(x[1]))})
    for k, n in (('1장', ORDER[:4]), ('2장', ORDER[4:7]), ('3장', ORDER[7:])): R = [r for r in rows if r['area'] in n]; print(k, '판당 사망', round(sum(r['deaths'] for r in R) / max(1, max((sum(1 for r in R if r['area'] == a) for a in n), default=1)), 2), '시간(분)', round(sum(r['time'] for r in R) / 60 / max(1, max((sum(1 for r in R if r['area'] == a) for a in n), default=1)), 1))
if mode == 'table': table(A[1:]); sys.exit()
from shot import open_page
import re
src = (H / 'autoplay.py').read_text(); SETUP = re.search(r'SETUP = """(.*?)"""', src, re.S).group(1)
PROBE = """async ([up,diff])=>{const I=await import('./js/items.js'),D=await import('./js/data.js'),BN=new Set(Object.values(D.FOES).filter(f=>f.boss).map(f=>f.name));const mk=()=>({area:G.area,diff:P.diff,lv:G.hero.level,atk:Math.round(G.hero.stats.atk),maxHp:G.hero.stats.maxHp,armor:Math.round(G.hero.stats.armor),ttk:{n:[],e:[],b:[]},need:[],hit:[],bhit:[],took:0,pot:0,low:0,boss:[],deaths:0,why:[],big:[],awake:0,time:0,tries:1,done:false,snap:null});
 const X=window.X={rows:[],cur:null,last:null,lowOn:false,pot:0,bt:0};const snap=()=>{const s=JSON.parse(localStorage.getItem('abyss-bell-saves'));return s?.slots?.[s.last]};
 X.hero=()=>{const h=G.hero;return JSON.parse(JSON.stringify({P,hero:{cls:h.cls,level:h.level,xp:h.xp,gold:h.gold,gear:h.gear,bag:h.bag,talents:h.talents,potions:h.potions,kills:h.kills,souls:h.souls,equip:h.equip,owed:h.owed||0}}))};
 X.load=(s,area,diff)=>{const h=G.hero,c=JSON.parse(JSON.stringify(s));Object.assign(h,c.hero);h.xpNeed=D.SCALE.need(h.level);h.refresh();h.hp=h.stats.maxHp;Object.assign(P,c.P,{done:c.P.done,flags:c.P.flags});P.flags.owe=null;if(diff!=null)P.diff=diff;delete P.done[area];X.last=null;X.cur=null;G.travel(area)};
 G.on('kill',f=>{const c=X.cur;if(!c||f.summoned)return;const t=f.t0===undefined?0:G.time-f.t0;if(f.boss)c.boss.push(+X.bt.toFixed(1));else{c.ttk[f.elite.length?'e':f.type==='brute'?'b':'n'].push(+t.toFixed(2));if(!f.elite.length&&f.type!=='brute')c.need.push(+(f.maxHp/G.hero.stats.atk).toFixed(2))}});
 G.on('heroHurt',k=>{const c=X.cur;if(!c||!k)return;c.took+=k;if(zone?.trial){c.trHurt=(c.trHurt||0)+k;c.trMax=Math.max(c.trMax||0,+k.toFixed(2))}if(k>.012)(BN.has(G.hero.hurtBy)?c.bhit:c.hit).push(+k.toFixed(3));if(k>.4)c.big.push([G.hero.hurtBy,+k.toFixed(2)])});
 G.on('heroDead',o=>{const c=X.cur;if(!c)return;const s=G.hero.stats,r=s.armor/(s.armor+45+13*(o.level??1)),k=o.dmg*(1-r)*(1-(G.hero.dr||0))*(1-(s.guard||0))/s.maxHp;c.took+=k;(BN.has(o.name)?c.bhit:c.hit).push(+k.toFixed(3));c.deaths++;c.why.push(o.name);if(zone?.trial)c.trDie=(c.trDie||0)+1;if(k>.4)c.big.push([o.name,+k.toFixed(2)])});
 X.tick=()=>{const h=G.hero;if(!h||!zone||G.mode==='load')return;if(zone!==X.last){X.last=zone;X.tr=false;if(zone.id==='camp'){if(X.cur){X.cur.done=true;X.rows.push(X.cur);X.cur=null}X.camp=true}else if(!X.cur||X.cur.area!==zone.id){if(X.cur){X.cur.done=true;X.rows.push(X.cur)}X.cur=mk();X.cur.snap=X.hero()}else X.cur.tries++;X.bt=0;X.pot=h.potions}
  const c=X.cur;if(!c||G.mode!=='play')return;c.time+=1/30;if(zone.trial){c.trT=(c.trT||0)+1/30;X.tr=true}else if(X.tr){X.tr=false;c.trWin=(c.trWin||0)+(P.flags.spent?.[zone.id]?1:0)}if(zone.bossState===2)X.bt+=1/30;if(h.potions<X.pot)c.pot++;X.pot=h.potions;const q=h.hp/h.stats.maxHp;if(!h.dead&&q<.3&&!X.lowOn){X.lowOn=true;c.low++}else if(q>.55)X.lowOn=false;let n=0;for(const f of G.foes){if(f.dead)continue;if(f.awake)n++;if(f.t0===undefined&&f.hp<f.maxHp)f.t0=G.time}c.awake=Math.max(c.awake,n);
  if(up&&!(X.ut=(X.ut||0)-1>0?X.ut-1:0)){X.ut=60;for(const s of ['weapon','armor','weapon','helm','charm','boots']){const it=h.gear[s];if(it&&it.up<UPTO[(D.AREAS[G.area].ch||1)-1]&&h.gold>D.UPGRADE.cost(it.ilvl,it.up)*(s==='weapon'?1:1.6)&&it.ilvl>=h.level-6){G.emit('upgrade',it);break}}}}}"""
RUN = """async (n)=>{const t0=performance.now();for(let i=0;i<n;i++){Bot.tick(1/30);step(1/30,false);X.tick();if(i%4==0)await new Promise(r=>setTimeout(r));if(window.ENDED||performance.now()-t0>20000)break}const h=G.hero;return {area:G.area,mode:G.mode,t:Math.round(P?.time||0),lv:h?.level,hp:h&&Math.round(h.hp)+'/'+h.stats.maxHp,atk:h&&Math.round(h.stats.atk),deaths:P?.deaths,kills:h?.kills,seen:zone?.seen.size,boss:zone?.foe&&Math.round(zone.foe.hp),ended:!!window.ENDED,rows:X.rows.splice(0),tries:X.cur?.tries||0}}"""
sk = 'skilled' in A; up = 'up' in A; n = int(opt.get('n', 1)); diff = int(opt.get('diff', 0)); OUT = pathlib.Path(opt.get('out', '/tmp/bal/last.jsonl')); OUT.parent.mkdir(parents=True, exist_ok=True); out = open(OUT, 'a'); T0 = time.time(); limit = float(opt.get('limit', 560)); got = []
def put(rows, **k):
    for r in rows: r.update({**k, 'diff': r.get('diff', k.get('diff'))}); got.append(r); out.write(json.dumps(r, ensure_ascii=False) + '\n')
    out.flush()
def camp(pg):   # 야영지에 들어서기를 기다린다
    for _ in range(300):
        if pg.evaluate("!!G.hero&&G.area==='camp'&&G.mode==='play'"): return
        pg.evaluate(RUN, 6); pg.wait_for_timeout(30)
def play(pg, stop):
    last = None; same = 0
    while time.time() - T0 < limit:
        r = pg.evaluate(RUN, 600); key = (r['kills'], r['area'], r['deaths'], r['seen'], r['boss'], r['hp']); same = same + 1 if key == last else 0; last = key
        if 'v' in A: print({k: v for k, v in r.items() if k != 'rows'}, flush=True)
        if stop(r): return r['rows'], None
        if r['rows']: put(r['rows'], **tag)
        if same == 4: pg.evaluate('Bot.goal&&(Bot.goal.skip=true);(G.drops||[]).forEach(d=>d.mag=true)')   # 봇이 못 여는 상자나 못 줍는 물건 앞에서 맴돌면 건너뛰게 한다
        if same > 9: return [], '멈춤 ' + pg.evaluate("(()=>{const h=G.hero,g=Bot.goal;return JSON.stringify({area:G.area,mode:G.mode,ui:G.ui.blocking,at:[h.x,h.z],bag:h.bag.length,goal:g&&{x:g.x,z:g.z,k:g.kind||g.type,id:g.id,r:g.r,item:!(g.kind||g.type)},exit:zone.exitOpen,seed:G.level.seed,act:h.act&&[h.act.id,+h.act.t.toFixed(2),h.act.dur],on:G.input.enabled,mv:[G.input.move.x,G.input.move.z],q:G.input.queue.length,stop:G.stopT,slow:G.slowT,dead:h.dead,blk:G.level.blocked(h.x,h.z,h.r-.02),gear:Object.values(h.gear).map(i=>i&&i.leg).filter(Boolean),foes:G.foes.filter(f=>!f.dead).map(f=>[f.type,f.awake,+f.x.toFixed(1),+f.z.toFixed(1),f.hidden]).slice(0,8)})})()")
        if len(pg.errors) > 12: return [], '오류'
    return [], '시간'
# 예고를 본 뒤 피할지 정하는 틈을 게임 시간 0.6초로 묶는다(autoplay는 실제 시간 40ms라 컴퓨터가 바쁘면 봇이 서툴러진다)
WARN = "()=>{let u=0;Object.defineProperty(window,'warned',{configurable:true,get:()=>G.time<u,set(v){if(v)u=G.time+.6}})}"
SET = json.loads(opt.get('set', '{}'))   # 고치지 않고 수치만 바꿔 재기: set='{"city":{"hp":2}}'
MOCK = """window.WATCH=true;window.adsbygoogle={push(o){if(o.onReady)setTimeout(o.onReady,0);if(o.type==='reward')(window.ADN||=[]).push(o.name),setTimeout(()=>o.beforeReward(()=>{o.beforeAd?.();o.afterAd?.();o.adViewed();o.adBreakDone({})}),0);else if(o.type==='next')setTimeout(()=>o.adBreakDone?.(),0)}}"""
def ads(pg): src = (H.parent / 'js/ads.js').read_text().replace("client: ''", "client: 'ca-pub-test'"); pg.route('**/js/ads.js*', lambda r: r.fulfill(body=src, content_type='text/javascript')); pg.add_init_script(MOCK); pg.reload(wait_until='commit')
def start(pg, cls): 'ads' in A and ads(pg); 'noaltar' in A and pg.add_init_script('window.NOALTAR=1'); pg.wait_for_function('window.READY&&READY()'); 'noaltar' in A and pg.evaluate('window.NOALTAR=1'); pg.evaluate(WARN); pg.add_script_tag(content=(H / 'bot.js').read_text().replace('window.SKILLED ? 9 : 2.5', str(float(opt['dodge'])) if 'dodge' in opt else 'window.SKILLED ? 9 : 2.5')); pg.evaluate(SETUP, [cls, sk]); pg.evaluate('u=>{window.UPTO=u}', [int(x) for x in opt.get('upto', '5,5,5').split(',')]); pg.evaluate(PROBE, [up, diff]); pg.evaluate("async s=>{const D=await import('./js/data.js');for(const k in s)D.AREAS[k].up={...D.AREAS[k].up,...s[k]}}", SET)
if mode == 'run':
    for i in range(n):
        for cls in A[1].split(','):
            if time.time() - T0 > limit: break
            tag = dict(cls=cls, sk=sk, up=up, run=i, diff=diff)
            with open_page('index.html', w=200, h=300, query='?test') as pg:
                start(pg, cls); t = time.time(); rows, bad = play(pg, lambda r: r['ended'] if 'night' not in A else pg.evaluate('(()=>{const e=(window.ENDS||[]).length;window.ENDED=null;return e>=6})()')); rows += pg.evaluate('X.cur?[Object.assign(X.cur,{done:!!window.ENDED||zone?.bossState===3})]:[]'); put(rows, **tag); print(cls, 'sk' if sk else '--', 'up' if up else '--', bad or '완주', f'{time.time()-t:.0f}초', {r['area']: r['deaths'] for r in got[-10:]}, '오류', len(pg.errors), pg.errors[:2], *(['광고', pg.evaluate("(window.ADN||[]).reduce((o,k)=>(o[k]=(o[k]||0)+1,o),{})")] if 'ads' in A else []), flush=True)
else:
    snaps = {}
    for l in open(A[1]):
        r = json.loads(l)
        if r.get('snap') and ('cls' not in opt or r['cls'] in opt['cls'].split(',')): snaps.setdefault(r['area'], []).append(r)
    cap = int(opt.get('cap', 6))
    with open_page('index.html', w=200, h=300, query='?test') as pg:
        first = next(iter(snaps.values()))[0]; start(pg, first['cls']); camp(pg)
        for a in A[2].split(','):
            for s in snaps.get(a, []):
                for i in range(n):
                    if time.time() - T0 > limit: break
                    tag = dict(cls=s['cls'], sk=sk, up=s.get('up'), run=i, diff=diff)
                    if pg.evaluate('G.hero.cls') != s['cls']: pg.evaluate('c=>{G.hero.cls===c||begin(c);0}', s['cls']); pg.wait_for_function('c=>G.hero&&G.hero.cls===c', arg=s['cls'], polling=50); camp(pg)
                    [g.update(up=int(opt['force'])) for g in s['snap']['hero']['gear'].values() if g and 'force' in opt]; pg.evaluate('([s,a,d])=>{window.ENDED=null;X.rows=[];X.load(s,a,d);0}', [s['snap'], a, diff]); pg.evaluate(RUN, 6)
                    rows, bad = play(pg, lambda r: any(x['area'] == a for x in r['rows']) or r['ended'] or r['tries'] > cap); rows = [x for x in rows if x['area'] == a] or pg.evaluate('X.cur?[Object.assign(X.cur,{done:!!window.ENDED})]:[]'); [x.pop('snap', 0) for x in rows]; put(rows, **tag)
                    if bad: print(a, s['cls'], bad, flush=True)
        print('오류', len(pg.errors), pg.errors[:2])
out.close(); table([out.name]) if 't' in A else None
