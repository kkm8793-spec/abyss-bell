"""직업을 같은 조건에서 재기(렌더링 없음). 영웅은 직업만 다르고 레벨·장비·특성 수·흡수한 힘·지도·적 무리가 같다. 결과는 한 판에 한 줄씩 JSON으로 쌓인다.
python3 test/classbench.py run [old] [skilled] [cls=knight,mage] [area=abbey,city,t30] [n=2] [seed=1] [out=/tmp/cb/bench/x.jsonl]
python3 test/classbench.py table a.jsonl [b.jsonl …]     직업×(1장, 2장, 3장, 보스, 탑): 여섯 직업 평균을 1로 둔 깨는 시간·받은 피해 비율 ± 표준오차, 사망
python3 test/classbench.py raw a.jsonl …                  구역×직업의 날 수치
python3 test/classbench.py skills a.jsonl …               기술별 분당 사용 횟수와 준 피해 몫
구역: grave abbey crypt belfry city bath bed regrave rehouse mirror, 탑은 t층(t10 t30 t50, 그 층부터 floors=3층). area를 빼면 abbey,belfry,city,bath,bed,regrave,rehouse,mirror,t10,t30,t50
old: 직업별 싸움법(test/tactics-*.js)을 넣지 않는다   from=3: 판 번호를 3부터   dodge=1.2: 예고를 보고 구를 초당 확률(balance.py와 같음)   hold=0.5: 누르고 있는 기술을 누르는 게임 시간(초, 옛 봇만)
set='{"lancer":{"hp":140,"skills.1.mul":2}}': js를 고치지 않고 CLASSES 수치를 바꿔 잰다(여러 개 가능)
lv=t50:50,abbey:6  up=2(강화 단계)  gear=-4(장비 레벨을 영웅보다 낮게)  souls=digger,ringer  cap=3(죽으면 다시 하는 횟수까지)  floors=3   leg=own(직업 전설 셋 모두)·own1·own2·own3·redtide+thunder   표준 영웅과 판의 조건 바꾸기
limit=270: 이 초가 지나면 새 판을 시작하지 않는다. 같은 out으로 다시 부르면 끝난 판은 건너뛰고 이어서 잰다(js나 싸움법이 바뀌었으면 다시 잰다. 그때는 out을 새로 정할 것). 남은 판이 있으면 끝 코드가 3이다:
  until flock /tmp/heavy.lock timeout 500 python3 test/classbench.py run … out=x.jsonl; do [ $? = 3 ] || break; done
같은 명령은 컴퓨터가 바빠도 똑같은 결과를 낸다. 판의 차례가 바뀌면 지도와 적 무리는 같지만 싸움의 난수는 달라진다(모형을 처음 만들 때 쓰는 난수 때문).
두 프로세스로 나눌 때는 cls=이나 area=로 나누고 같은 out에 써도 된다."""
import sys, json, time, pathlib, re, hashlib, statistics as st
H = pathlib.Path(__file__).parent; sys.path.insert(0, str(H.parent / 'tools'))
A = sys.argv[1:]; opt = dict(a.split('=', 1) for a in A if '=' in a); A = [a for a in A if '=' not in a]; mode = A[0] if A else ''
CLS = 'knight mage rogue gunner witch lancer'.split(); KO = dict(zip(CLS, '광전사 마법사 암살자 사냥꾼 강령술사 창기사'.split()))
ORDER = 'grave abbey crypt belfry city bath bed regrave rehouse mirror'.split(); MAIN = 'abbey,belfry,city,bath,bed,regrave,rehouse,mirror,t10,t30,t50'
# 구역에 처음 들어설 때의 보통 레벨: 봇 여섯 직업의 완주 기록(/tmp/bal/fin.jsonl)의 가운데 값. 탑은 적 레벨(TOWER.lv: 10층 10, 30층 28, 50층 60)과 난이도마다 레벨 끝(보통 24, 악몽 44)을 보고 정했다
LV = dict(grave=1, abbey=5, crypt=9, belfry=11, city=14, bath=16, bed=18, regrave=20, rehouse=21, mirror=24, t10=11, t30=24, t50=44)
GROUP = lambda a: '탑' if a[0] == 't' else '보스' if a in ('belfry', 'bed', 'mirror') else f'{1 if ORDER.index(a) < 4 else 2 if ORDER.index(a) < 7 else 3}장'
GROUPS = ['1장', '2장', '3장', '보스', '탑']; mean = lambda a: sum(a) / len(a) if a else 0
def se(a): return st.stdev(a) / len(a) ** .5 if len(a) > 1 else float('nan')
def load(files):
    R = {}
    for f in files:
        for l in open(f):
            r = json.loads(l); R[r['key']] = r   # 같은 판을 다시 쟀으면 나중 것
    mix = {}
    for r in R.values(): mix.setdefault((r['cls'], r['area'], r['run']), []).append(r)
    if any(len(v) > 1 for v in mix.values()): print('주의: 같은 판을 다른 조건(코드·싸움법·set·dodge·lv 따위)으로 잰 줄이 섞여 있다. out을 나눠 따로 볼 것')
    return list(R.values())
def ratios(rows, val):
    """직업 → 구역 묶음 → 비율들. 같은 구역·같은 판(같은 지도)에서 여섯 직업 평균을 1로 둔다. 그 판을 못 깬 직업이 있으면 그 구역 전체의 직업 평균으로 나눈다"""
    by = {}; out = {c: {g: [] for g in GROUPS} for c in CLS}; have = {r['cls'] for r in rows}
    for r in rows:
        v = val(r)
        if v is not None: by.setdefault(r['area'], {}).setdefault(r['run'], {})[r['cls']] = v
    for a, runs in by.items():
        whole = [mean([q[c] for q in runs.values() if c in q]) for c in have if any(c in q for q in runs.values())]
        for q in runs.values():
            m = mean(list(q.values())) if set(q) == have else mean(whole)
            for c, v in q.items(): out[c][GROUP(a)].append(v / m if m else 1)
    return out
def table(rows):
    G_ = [g for g in GROUPS if any(GROUP(r['area']) == g for r in rows)]
    for title, val in (('깨는 시간(낮을수록 빠르다)', lambda r: r['t'] if r['done'] else None), ('받은 피해(최대 체력의 배수로 재서 비율로)', lambda r: r['took'] if r['done'] else None)):
        R = ratios(rows, val); print(f'\n{title}, 여섯 직업 평균 = 1 ± 표준오차'); print(f"{'':6}" + ''.join(f'{g:>12}' for g in G_) + f"{'모두':>12}")
        for c in CLS:
            if any(R[c][g] for g in G_): print(f'{KO[c]:<6}' + ''.join(f'{mean(x):8.2f}±{se(x):.2f}' if x else f"{'-':>13}" for x in [R[c][g] for g in G_] + [[mean(R[c][g]) for g in G_ if R[c][g]]]))
    print('\n사망(못 깬 판)'); print(f"{'':6}" + ''.join(f'{g:>12}' for g in G_) + f"{'모두':>12}")
    for c in CLS:
        X = [[r for r in rows if r['cls'] == c and GROUP(r['area']) == g] for g in G_]; X.append(sum(X, []))
        if X[-1]: print(f'{KO[c]:<6}' + ''.join(f"{sum(r['deaths'] for r in x)}/{len(x)}판({sum(1 for r in x if not r['done'])})".rjust(12) for x in X))
    n = {}
    for r in rows: n[r['area']] = n.get(r['area'], 0) + 1
    print('\n판 수:', n); bad = [r for r in rows if r.get('bad')]
    for r in bad[:8]: print('끝나지 않은 판:', r['cls'], r['area'], r['run'], r['bad'][:300])
def raw(rows):
    print('구역    직업     판 레벨 공격력 체력 | 깨는초 | 보통TTK 정예TTK 보스전 | 받은피해 30%아래 물약 | 사망 못깸 | 간파 구르기'); num = lambda x: f'{mean(x):6.1f}' if x else '     -'
    for a in sorted({r['area'] for r in rows}, key=lambda a: (list(LV).index(a) if a in LV else 99, a)):
        for c in CLS:
            R = [r for r in rows if r['area'] == a and r['cls'] == c]; D = [r for r in R if r['done']]
            if R: print(f"{a:7} {KO[c]:<6} {len(R):3} {mean([r['lv'] for r in R]):4.0f} {mean([r['atk'] for r in R]):6.0f} {mean([r['maxHp'] for r in R]):5.0f} | {num([r['t'] for r in D])} | {num([x for r in R for x in r['ttk']['n']])} {num([x for r in R for x in r['ttk']['e']])} {num([x for r in R for x in r['boss']])} | {num([r['took'] for r in D])} {num([r['low'] for r in D])} {num([r['pot'] for r in D])} | {sum(r['deaths'] for r in R):3} {len(R) - len(D):3} | {num([r['perfect'] for r in R])} {num([r['dodge'] for r in R])}")
def skills(rows):
    S = ['0', '1', '2', '3', '4', '5', '6', 'etc']; print('쓴 횟수/분, (준 피해 몫 %). 0 기본 공격, 4 궁극기, 5·6 흡수한 힘, etc 어디서 왔는지 모르는 것(제단·장비 따위). 지속 피해는 건 기술에 넣었다')
    for g in ['모두'] + GROUPS:
        X = [r for r in rows if g == '모두' or GROUP(r['area']) == g]
        if not X: continue
        print(f'\n{g:6}' + ''.join(f'{s:>14}' for s in S))
        for c in CLS:
            R = [r for r in X if r['cls'] == c]; T = sum(r['T'] for r in R) / 60; n = len(R)
            if R: print(f'{KO[c]:<6}' + ''.join(f"{sum(r['use'].get(s, 0) for r in R) / T:7.1f}({100 * mean([r['dmg'].get(s, 0) / (sum(r['dmg'].values()) or 1) for r in R]):4.1f}%)" for s in S))
if mode in ('table', 'raw', 'skills'): dict(table=table, raw=raw, skills=skills)[mode](load(A[1:])); sys.exit()
if mode != 'run': print(__doc__); sys.exit(1)

# ── 페이지에 넣는 것 ──
# 시계: 게임 안의 setTimeout을 한 걸음(1/30초)에 맞춰 흐르게 한다. 컴퓨터가 바빠도 봇의 솜씨와 판의 흐름이 같다. 불러오는 동안만 실제 시간으로 흐른다
# 난수: Math.random을 씨앗 난수로. B.q에 넣은 값은 다음 한 번에 나온다(지도 씨앗을 정하는 데 쓴다)
PRE = r"""()=>{const rs=window.setTimeout.bind(window),rc=window.clearTimeout.bind(window),V={t:0,id:1e9,q:[]};
 window.setTimeout=(f,ms,...a)=>{const id=++V.id;V.q.push({id,at:V.t+(+ms>0?Math.round(ms*30):0),f,a});return id};window.clearTimeout=id=>{if(id>1e9)V.q=V.q.filter(x=>x.id!==id);else rc(id)};
 const adv=ms=>{V.t+=Math.round(ms*30);const L=V.q.filter(x=>x.at<=V.t);if(!L.length)return;V.q=V.q.filter(x=>x.at>V.t);L.sort((a,b)=>a.at-b.at||a.id-b.id);for(const x of L)try{x.f(...x.a)}catch(e){console.error(e)}};
 const ch=new MessageChannel(),W=[];ch.port1.onmessage=()=>W.shift()();const breath=()=>new Promise(r=>{W.push(r);ch.port2.postMessage(0)}),rest=()=>new Promise(r=>rs(r,1));
 const B=window.B={q:[],adv,breath,rest,c:null,over:true};let s=1;
 const hash=(...p)=>{let h=2166136261;for(const c of p.join('|'))h=Math.imul(h^c.charCodeAt(0),16777619);return h|0};B.hash=hash;B.seed=(...p)=>{s=hash(...p)};
 const gen=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Math.random=()=>B.q.length?B.q.shift():gen();
 // 아무렇게나 섞기(sort(() => Math.random() - .5))는 엔진이 최적화한 뒤에 비교 횟수가 달라져 난수의 차례가 어긋난다. 늘 같은 방식으로 섞는다
 const sort=Array.prototype.sort;Array.prototype.sort=function(f){if(typeof f!=='function'||f.length)return sort.call(this,f);for(let i=this.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=this[i];this[i]=this[j];this[j]=t}return this};
 B.use=(seed,f)=>{const o=s,q=B.q;s=hash(seed);B.q=[];try{return f()}finally{s=o;B.q=q}};}"""
BENCH = r"""async ([set,bot])=>{const I=await import('./js/items.js'),D=await import('./js/data.js'),PL=await import('./js/player.js'),M=await import('./js/model.js'),B=window.B,BN=new Set(Object.values(D.FOES).filter(f=>f.boss).map(f=>f.name)),avg=r=>(r[0]+r[1])/2;
 for(const c in set)for(const p in set[c]){const k=p.split('.'),l=k.pop();let o=D.CLASSES[c];for(const x of k)o=o?.[x];if(!o||!(l in o))throw Error(`set: ${c}.${p} 이(가) CLASSES에 없다`);o[l]=set[c][p]}
 // 그리지 않으니 셰이더 준비, 소리, 화면 글자는 건너뛴다(한 판이 1.5배쯤 빨라진다)
 G.gfx.warm=async()=>{};for(const k of ['play','music','muffle'])G.audio[k]=()=>{};G.shake=()=>{}; /* 화면 흔들림은 실제 시간으로 흘러 자동 조준(화면 안인지 보기)을 흔든다 */
 for(const k of ['update','number','loot','toast','banner','whisper','refresh','objective','boss','prompt'])if(typeof G.ui[k]==='function')G.ui[k]=()=>{};document.getElementById('ui').style.display='none';window.POWER=()=>0; /* 주운 장비로 갈아입지 않는다 */
 let warn=0;Object.defineProperty(window,'warned',{configurable:true,get:()=>G.time<warn,set(v){if(v)warn=G.time+.6}}); /* 예고를 본 뒤 피할지 정하는 틈: 게임 시간 0.6초(balance.py와 같다) */
 // ── 피해가 어느 기술에서 왔는지: 기술을 쓰는 동안 cur에 번호를 두고, 그때 만든 투사체·예약·동작·상태가 그 번호를 물려받는다 ──
 let cur=null;const inn=(s,f,me,a)=>{const p=cur;cur=s;try{return f.apply(me,a)}finally{cur=p}},tag=(o,k,s)=>{const f=o[k];if(typeof f==='function')o[k]=function(...a){return inn(s,f,this,a)}},carry=f=>{const s=cur;return s===null||typeof f!=='function'?f:(...a)=>inn(s,f,null,a)};
 const after=G.after,tween=G.tween;G.after=(s,fn)=>after.call(G,s,carry(fn));G.tween=(d,fn,done)=>tween.call(G,d,carry(fn),carry(done));
 function wrap(h){if(h.__w)return;h.__w=true;const add=h.add,start=h.start,cd=h.startCd;
  h.add=e=>{if(cur!==null){const s=cur;tag(e,'up',s);tag(e,'end',s)}return add(e)};h.startCd=i=>{if(i>4)cur=i;return cd(i)};
  h.start=a=>{const s=a.slot??(a.id==='atk'?0:a.id==='dodge'?null:cur);if(a.id==='atk')hit('use',0);if(s!==null){tag(a,'up',s);tag(a,'end',s);if(a.ev)a.ev=a.ev.map(([t,f])=>[t,(...x)=>inn(s,f,null,x)])}return start(a)};
  let f=null,s=null;Object.defineProperty(h,'onParry',{configurable:true,get:()=>f&&(o=>inn(s,f,null,[o])),set(v){f=v;s=cur}});
  const S=h.kit.skills;if(!S.__w){S.__w=true;for(const i of [1,2,3,4]){const f=S[i];S[i]=(...a)=>inn(i,f,S,a)}}}
 const hit=(k,s,n=1)=>{const c=B.c;if(c)c[k][s]=(c[k][s]||0)+n};
 function mark(f){if(f.__w)return;f.__w=true;let v=f.hp;f.st=new Proxy(f.st,{set(t,k,o){if(o?.dps)o.src=cur??t[k]?.src??null;t[k]=o;return true}});
  Object.defineProperty(f,'hp',{configurable:true,enumerable:true,get:()=>v,set(n){if(n<v&&n!==0){ /* 0을 바로 넣는 것은 보스가 죽을 때 부하를 치우는 것 */ let s=cur;if(s===null)for(const k in f.st)if(f.st[k].dps&&f.st[k].tick===.5)s=f.st[k].src;hit('dmg',s??'etc',v-Math.max(0,n));f.t0??=G.time}v=n}})}
 G.on('cast',i=>{hit('use',i);if(i>4)cur=null});G.on('perfect',()=>{if(B.c)B.c.perfect++});
 // ── 표준 영웅 ── 옵션 열다섯 자리는 무작위로 뽑을 때의 평균(열 가지가 1.5개씩)에 가깝게
 B.gear=(cls,lv,up)=>{const v=a=>[a,Math.round(avg(D.AFFIX[a].roll)+D.AFFIX[a].grow*(lv-1))],SET={weapon:['dmg','crit','loh'],helm:['hp','cdr','gold'],armor:['hp','armor','elem'],boots:['speed','critDmg','gold'],charm:['dmg','crit','cdr']},g={};let id=1;
  for(const slot in D.SLOTS){let m=0;B.use('main'+slot+lv,()=>{for(let i=0;i<400;i++)m+=I.makeItem(lv,{rar:2,slot,cls}).main});g[slot]={id:id++,slot,name:D.SLOTS[slot],rar:2,ilvl:lv,main:Math.round(m/400),aff:SET[slot].map(v),up,fresh:false}}return g};
 /** 이 판에서 배울 특성의 차례. 직업이 달라도 고르는 모양(공용 특성은 같은 것, 직업 특성은 같은 자리)이 같다. 판 안에서 레벨이 오르면 이어서 배운다 */
 B.plan=(cls,key)=>B.use('tal'+key,()=>{const h={cls,talents:{}},L=[];for(;;){const o=I.talentOffer(h);if(!o.length)return L;const t=o[Math.floor(Math.random()*o.length)];h.talents[t.id]=(h.talents[t.id]||0)+1;L.push(t)}});
 const SRC={digger:'grave',prior:'abbey',embalm:'crypt',ringer:'belfry',lamp:'city',bather:'bath',sleep:'bed',warden:'regrave',echo:'rehouse'},pool=()=>D.BOONS;
 let nb=0;const boon=()=>pool()[nb++%pool().length];
 G.ui.talents=async()=>B.L[B.nt++]||null;G.ui.boon=async()=>boon();G.ui.boonMany=async(l,n)=>{nb=0;const r={};for(let i=0;i<n;i++){const b=boon();r[b.id]=(r[b.id]||0)+1}return r};
 const again=()=>{const c=B.c;if(!c||c.tries>=B.o.cap){if(c)c.fin=true;return false}return true};
 G.ui.death=async()=>{B.map();return 'retry'};G.ui.towerEnd=async()=>{if(!B.c||B.c.fin)return 'camp';B.map(B.o.floor);return 'again'};G.ui.ending=async()=>{};
 const seedOf=f=>Math.abs(B.hash('map',B.o.seed,B.o.run,B.o.area,f||0))%1e9;B.map=f=>{B.q=[(seedOf(f)+.5)/1e9]};
 /** 판을 시작한다. 영웅과 봇을 새로 만들어 앞 판의 흔적이 남지 않게 한다 */
 B.load=async o=>{B.o=o;await M.preload([o.cls]);const was=G.hero;was.dispose();G.scene.remove(was.rig.object);B.seed('hero',o.seed,o.run);const h=G.hero=PL.createHero(o.cls,{level:o.lv});h.potionMax=4;(0,eval)(bot);const own={},tower=!!o.floor,i=D.ORDER.indexOf(o.area),L=B.L=B.plan(o.cls,o.seed+'.'+o.run),n=Math.min(o.lv-1,L.length);wrap(h);B.nt=n;
  for(const k in D.SOULS)own[k]=tower&&o.lv>24?2:tower&&o.lv<24?+(D.ORDER.indexOf(SRC[k])<4):+(tower||D.ORDER.indexOf(SRC[k])<i);const tal={};for(const t of L.slice(0,n))tal[t.id]=(tal[t.id]||0)+1;const eq=o.souls.filter(k=>own[k]);
  Object.assign(h,{level:o.lv,xp:0,gold:0,bag:[],talents:tal,gear:B.gear(o.cls,Math.max(1,o.lv+o.gear),o.up),souls:own,equip:[eq[0]||null,eq[1]||null],owed:0,boons:null,potions:4,kills:0,xpNeed:0});{const L=D.LEGENDS.filter(l=>l.cls===o.cls),w=o.leg||'',ids=w==='own'?L.map(l=>l.id):/^own\d$/.test(w)?[L[+w[3]-1].id]:w.split('+').filter(Boolean);for(const id of ids){const l=D.LEGENDS.find(q=>q.id===id);if(l&&(!l.cls||l.cls===o.cls))h.gear[l.slot].leg=id}}h.xpNeed=D.SCALE.need(h.level);h.refresh();h.hp=h.stats.maxHp;
  Object.assign(P,{diff:0,maxDiff:0,done:{},flags:{intro:true,seen:{},gift:Date.now()},open:Math.max(1,i),time:0,deaths:0,tower:0,towerT:0,boons:{}});for(const a of D.ORDER.slice(1,tower?99:i))P.done[a]=true;
  B.last=null;B.over=false;B.bad=null;B.c={cls:o.cls,area:o.area,run:o.run,lv:o.lv,atk:Math.round(h.stats.atk),maxHp:h.stats.maxHp,armor:Math.round(h.stats.armor),done:false,tries:0,deaths:0,why:[],T:0,A:[],ttk:{n:[],e:[],b:[]},boss:[],hit:[],bhit:[],by:{},use:{},dmg:{},perfect:0,dodge:Bot.stat.dodges,floors:0,kills:0};
  B.seed('go',o.seed,o.run,o.area);if(tower){B.map(o.floor);climb(o.floor)}else travel(o.area,seedOf())};
 /** 새 구역·새 층에 들어섰다(첫 걸음 전) */
 B.enter=()=>{const o=B.o,z=zone,c=B.c;B.last=z;if(!c||!B.c||z.id!==(o.floor?'tower':o.area))return;B.seed('in',o.seed,o.run,o.area,window.run?.floor);
  if(!o.floor||run.floor===o.floor){c.tries++;c.A.push({t:0,took:0,low:0,pot:0})}B.lowOn=false;B.pot=G.hero.potions;B.bt=0;B.hp=G.hero.hp;B.idle=0;B.sig='';
  // 무리마다, 제단마다, 탑의 물결마다 난수를 다시 심는다: 어느 직업이든 같은 적, 같은 축복이 나온다
  const add=z.seen.add;z.seen.add=function(id){B.pk=id;B.pn=0;B.seed('pack',o.seed,o.run,o.area,id,0);return add.call(this,id)};
  G.level.things.forEach((t,i)=>{if(t.type!=='shrine')return;const f=t.open;t.open=function(...a){B.seed('shrine',o.seed,o.run,o.area,i);return f?.apply(this,a)}});
  if(c.tries===1&&!c.go){c.go=true;B.sync=true}
  if(o.floor&&!run.__w){const r=run;let w=r.wave;r.__w=true;Object.defineProperty(r,'wave',{configurable:true,enumerable:true,get:()=>w,set(v){w=v;if(v)B.seed('wave',o.seed,o.run,r.floor,v);else B.map(r.floor)}})}
  // 시계를 같은 값에서 시작하고, 크게 한 걸음 디뎌 main.js 안의 주기(길 찾기·무리 깨우기 0.22초)와 카메라를 맞춘다. 앞에 한 판의 흔적을 줄이려는 것이다
  if(B.sync){B.sync=false;warn=0;G.time=1000;G.real=1e4;const I=G.input;I.move.x=I.move.z=0;I.attack=false;I.queue.length=0;step(1,false);B.seed('on',o.seed,o.run,o.area)}};
 /* 적 하나를 세울 때마다 다시 심는다: 모형을 처음 만드는 판과 아닌 판은 그 사이에 쓰는 난수의 수가 다르다 */ const push=G.foes.push;G.foes.push=function(f){const r=push.call(this,f);if(B.pk)B.seed('pack',B.o.seed,B.o.run,B.o.area,B.pk,++B.pn);return r};
 const end=(done,bad)=>{const c=B.c;c.done=done;if(bad)c.bad=bad;B.over=true};
 const why=()=>{const h=G.hero,g=Bot.goal;return JSON.stringify({area:G.area,mode:G.mode,ui:!!G.ui.blocking,at:[+h.x.toFixed(1),+h.z.toFixed(1)],goal:g&&{x:g.x,z:g.z,k:g.kind||g.type,id:g.id},exit:zone.exitOpen,bossState:zone.bossState,floor:run?.floor,wave:run?.wave,foes:G.foes.filter(f=>!f.dead).map(f=>[f.type,f.awake,+f.x.toFixed(1),+f.z.toFixed(1),!!f.hidden,Math.round(f.hp)]).slice(0,8)})};
 /** 한 걸음마다 */
 B.tick=()=>{B.pk=null;const c=B.c,h=G.hero;if(!c||B.over||!h||!zone||zone!==B.last)return;for(const f of G.foes)mark(f);
  for(let i=G.drops.length-1;i>=0;i--){const d=G.drops[i];if(d.kind!=='item')continue;d.gone=true;d.beam?.kill();G.scene.remove(d.m);G.drops.splice(i,1)} // 장비는 떨어지는 대로 치운다. 구슬과 금화는 남는다
  const a=c.A[c.A.length-1];if(!a)return;if(G.mode==='play'){a.t+=1/30;c.T+=1/30;B.idle+=1/30;if(zone.bossState===2)B.bt+=1/30}
  if(h.potions<B.pot)a.pot++;B.pot=h.potions;const q=h.hp/h.stats.maxHp;if(!h.dead){B.hp=h.hp;if(q<.3&&!B.lowOn){B.lowOn=true;a.low++}else if(q>.55)B.lowOn=false}
  let hp=0;for(const f of G.foes)if(!f.dead&&f.awake)hp+=f.hp;const sig=[h.kills,zone.seen.size,zone.seals,run?.floor,run?.wave,hp|0].join();if(sig!==B.sig){B.sig=sig;B.idle=0;B.nudge=false}
  if(B.idle>20&&!B.nudge){B.nudge=true;Bot.goal&&(Bot.goal.skip=true)}if(B.idle>75)return end(false,'멈춤 '+why());if(c.T>B.o.tmax)return end(false,'시간 '+why());
  if(c.fin)return end(false);if(B.o.floor){if(zone.done&&!zone.__c){zone.__c=true;c.floors++;if(run.floor>=B.o.floor+B.o.floors-1&&!h.dead)end(true)}}else if(!h.dead&&(P.done[B.o.area]||D.AREAS[B.o.area].arena&&zone.bossState===3))end(true)};
 G.on('kill',f=>{const c=B.c;if(!c||B.over)return;c.kills++;if(f.boss)c.boss.push(+B.bt.toFixed(1));else if(!f.summoned)c.ttk[f.elite.length?'e':f.type==='brute'?'b':'n'].push(+(f.t0===undefined?0:G.time-f.t0).toFixed(2))});
 const took=(k,by)=>{const c=B.c,a=c?.A[c.A.length-1];if(!a||B.over||!(k>0))return;a.took+=k;c.by[by]=+((c.by[by]||0)+k).toFixed(3);(BN.has(by)?c.bhit:c.hit).push(+k.toFixed(3))};
 G.on('heroHurt',k=>took(k,G.hero.hurtBy||'?'));G.on('heroDead',o=>{const c=B.c;if(!c||B.over)return;took(B.hp/G.hero.stats.maxHp,o.name||'?');c.deaths++;c.why.push(o.name);again()});
 B.row=()=>{const c=B.c,a=c.A[c.A.length-1]||{t:0,took:0,low:0,pot:0},r=x=>+x.toFixed(2);B.c=null;const {A,fin,...o}=c;for(const k in o.dmg)o.dmg[k]=Math.round(o.dmg[k]);return {...o,dodge:Bot.stat.dodges-c.dodge,t:r(a.t),took:r(a.took),low:a.low,pot:a.pot,T:r(c.T),all:A.map(x=>[r(x.t),r(x.took),x.low,x.pot]),lv1:G.hero.level}};}"""
# 정한 실제 시간(ms)만큼 돌린다. what: 'go' 판이 끝날 때까지, 'camp' 야영지에 설 때까지(탑이면 나가서)
RUN = r"""async ([ms,what])=>{const B=window.B,t0=performance.now();let t=t0;const loaded=()=>G.hero&&typeof zone!=='undefined'&&zone&&G.level&&G.mode!=='load',there=()=>loaded()&&!run&&zone.id==='camp'&&G.mode==='play'&&P.flags.intro;
 while(performance.now()-t0<ms){if(what==='go'?B.over:there())return true;if(!loaded()){await B.rest();const q=performance.now();B.adv(q-t);t=q;continue}t=performance.now();
  if(what==='go'){if(zone!==B.last){B.enter();if(!loaded())continue}Bot.tick(1/30)}else if(run&&!G.hero.dead&&G.mode==='play')G.emit('travelCamp');
  step(1/30,false);B.tick();B.adv(1000/30);await B.breath() /* 걸음마다 약속(Promise)을 끝까지 흘려보낸다 */}return false}"""
from shot import open_page
SETUP = re.search(r'SETUP = """(.*?)"""', (H / 'autoplay.py').read_text(), re.S).group(1)
old = 'old' in A; sk = 'skilled' in A; seed = int(opt.get('seed', 1)); SET = json.loads(opt.get('set', '{}')); lvs = {}
for p in filter(None, opt.get('lv', '').split(',')): k, _, v = p.rpartition(':'); lvs[k] = int(v)
def lv(a): return lvs.get(a) or lvs.get('') or LV.get(a) or (44 if int(a[1:]) > 40 else 24 if int(a[1:]) > 15 else 11)
def spec(cls, a, i): L = lv(a); return dict(cls=cls, area=a, run=i, seed=seed, lv=L, up=int(opt.get('up', min(5, L // 12))), gear=int(opt.get('gear', 0)), souls=opt.get('souls', 'digger,prior').split(','), cap=int(opt.get('cap', 3)), floor=int(a[1:]) if a[0] == 't' else 0, floors=int(opt.get('floors', 3)), tmax=float(opt.get('tmax', 1200)), **({'leg': opt['leg']} if opt.get('leg') else {}))
tac = [] if old else [p for p in (H / 'tactics-melee.js', H / 'tactics-ranged.js') if p.is_file()]
VER = hashlib.sha1(b''.join(f.read_bytes() for f in [*sorted((H.parent / 'js').glob('*.js')), H / 'bot.js', *tac])).hexdigest()[:8]   # 게임이나 싸움법이 바뀌면 이미 잰 판도 다시 잰다
def key(o): return json.dumps([VER, o, 'old' if old else 'new', sk, opt.get('dodge'), opt.get('hold') if old else None, SET.get(o['cls'], {})], sort_keys=True)
OUT = pathlib.Path(opt.get('out', '/tmp/cb/bench/last.jsonl')); OUT.parent.mkdir(parents=True, exist_ok=True); done = {json.loads(l)['key'] for l in open(OUT)} if OUT.is_file() else set()
jobs = [spec(c, a, i) for i in range(int(opt.get('from', 0)), int(opt.get('from', 0)) + int(opt.get('n', 1))) for c in opt.get('cls', ','.join(CLS)).split(',') for a in opt.get('area', MAIN).split(',')]
jobs = [o for o in jobs if key(o) not in done]; T0 = time.time(); limit = float(opt.get('limit', 270)); longest = 20; left = len(jobs)
def bot():
    s = 'window.NOALTAR = 1; /* 시련의 적은 난수를 맞출 수 없어 지나친다 */\n' + (H / 'bot.js').read_text(); a, b = 'window.SKILLED ? 9 : 2.5', "setTimeout(() => I.queue.push({ type: 'up', slot: q }), 60)"
    if a not in s or b not in s: sys.exit('bot.js가 바뀌어 dodge·hold를 끼울 자리를 못 찾는다: classbench.py의 bot()을 고칠 것')
    return (s.replace(a, str(float(opt['dodge']))) if 'dodge' in opt else s).replace(b, f"G.after({float(opt.get('hold', .5))}, () => I.queue.push({{ type: 'up', slot: q }}))")
def until(pg, what, wall=120):
    t = time.time()
    while time.time() - t < wall:
        if pg.evaluate(RUN, [2500, what]): return True
    return False
if jobs:
    with open_page('index.html', w=200, h=300, query='?test') as pg:
        pg.wait_for_function('window.READY&&READY()'); pg.evaluate(PRE); pg.add_script_tag(content=bot()); [pg.add_script_tag(content=p.read_text()) for p in tac]
        pg.evaluate(SETUP, [jobs[0]['cls'], sk]); pg.evaluate(BENCH, [SET, bot()])
        if not until(pg, 'camp'): sys.exit('야영지에 서지 못함 ' + str(pg.errors[:2]))
        for o in jobs:
            if time.time() - T0 + longest > limit: break
            t = time.time()
            if pg.evaluate('!!run') and not until(pg, 'camp'): print('탑에서 나오지 못함', o, pg.errors[:2], flush=True); break
            pg.evaluate('o=>B.load(o).then(()=>0)', o); ok = until(pg, 'go', wall=240); r = pg.evaluate('B.over=true,B.row()')
            if not ok: r['bad'] = '실제 시간 240초를 넘김'
            r.update(key=key(o), ver=VER, old=old, sk=sk, seed=seed, wall=round(time.time() - t, 1), set=SET.get(o['cls']) or None, dodge_=opt.get('dodge')); left -= 1; longest = max(longest, r['wall'] * 1.3)
            with open(OUT, 'a') as f: f.write(json.dumps(r, ensure_ascii=False) + '\n')
            if 'q' not in A: print(f"{o['cls']:7} {o['area']:8} {o['run']} {'깸' if r['done'] else '못깸'} {r['t']:6.1f}초 받은 피해 {r['took']:5.2f} 사망 {r['deaths']} 실제 {r['wall']}초 {r.get('bad', '')[:400]}", flush=True)
            if len(pg.errors) > 12: print('오류', pg.errors[:3], flush=True); break
        if pg.errors: print('오류', len(pg.errors), pg.errors[:2], flush=True)
print('남은 판', left, f'{time.time() - T0:.0f}초', flush=True); sys.exit(3 if left else 0)
