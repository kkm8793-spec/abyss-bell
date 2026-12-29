"""소리: 첫 화면 → 야영지 → 묘지 → 보스를 돌며 받은 파일, 울리는 곡, 풀어 둔 곡을 확인한다. python3 test/audio_test.py"""
import pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools')); from shot import R, open_page
n = bad = 0
def ok(name, v, info=''):
    global n, bad; n += 1; bad += not v; print('  ok ' if v else 'FAIL ', name, '' if v else info)
S = 'G.audio.state'
with open_page('index.html', w=390, h=700, query='?test') as pg:
    got = []; held = {}; hold = set(); drop = set()
    def snd(r):
        f = r.request.url.split('/')[-1].split('?')[0]; got.append(f)
        if f in drop: drop.discard(f); return r.abort()
        if f in hold: held[f] = r; return
        r.fulfill(path=str(R / 'snd' / f), content_type='audio/mpeg')
    pg.route('**/snd/*', snd); pg.evaluate("localStorage.clear()"); hold |= {'sfx.mp3', 'sfxw.mp3'}; pg.reload(wait_until='commit')
    st = lambda: pg.evaluate(S); tr = lambda: sorted(st()['tracks']); wait = lambda js, t=30000: pg.wait_for_function(js, timeout=t); has = lambda *a: f"JSON.stringify(Object.keys({S}.tracks).sort())==='{str(sorted(a)).replace(' ', '').replace(chr(39), chr(34))}'"
    mus = lambda: [f for f in got if f.startswith('bgm_')]; free = lambda f: held.pop(f).fulfill(path=str(R / 'snd' / f), content_type='audio/mpeg')
    # ── 첫 화면 ──
    wait("window.READY&&READY()&&document.querySelector('.title.ready')"); pg.evaluate('G.halt=true')
    for _ in range(50):
        if len(held) == 2: break
        pg.wait_for_timeout(100)
    ok('효과음을 기다리지 않고 첫 화면이 열린다', set(held) == {'sfx.mp3', 'sfxw.mp3'} and not mus(), (held, got))
    pg.mouse.click(5, 5); wait("G.audio.ctx?.state==='running'"); pg.evaluate("G.audio.play('click')"); lp = pg.evaluate("(self.L=G.audio.loop('fire',{vol:.5}),G.audio.state.loops)"); ok('파일이 오기 전 소리는 조용히 넘어간다', st()['voices'] == 0 and lp == 1)
    ok('손을 대면 첫 화면 곡부터 받는다', (wait(has('title')), mus()[0] == 'bgm_title.mp3')[1], mus())
    hold.clear(); free('sfx.mp3'); pg.wait_for_function('G.audio.nodes.bufs.a'); pg.evaluate("G.audio.play('click')"); ok('먼저 온 모음의 소리부터 난다', st()['voices'] == 1 and not pg.evaluate("'w' in G.audio.nodes.bufs")); pg.evaluate('L.stop()'); free('sfxw.mp3'); wait('G.audio.ready'); pg.wait_for_timeout(3500)
    ok('첫 화면에서는 title과 다음 곡 camp만', set(mus()) == {'bgm_title.mp3', 'bgm_camp.mp3'}, mus()); ok('푼 곡은 title뿐', st()['decoded'] == ['title'], st()['decoded'])
    pg.evaluate("(()=>{const {musBus}=G.audio.nodes,c=G.audio.ctx,a=self.AN=c.createAnalyser();a.fftSize=2048;musBus.connect(a);self.rms=()=>{const d=new Float32Array(2048);a.getFloatTimeDomainData(d);return Math.hypot(...d)/45}})()")
    loud = lambda: (pg.wait_for_function('rms()>.002', timeout=8000), True)[1]; ok('곡이 실제로 울린다', loud())
    # ── 야영지, 묘지 ──
    pg.evaluate("void(G.ui.dialog=async()=>{},G.ui.nick=async()=>null,begin('knight'))"); wait("G.mode==='play'&&G.area==='camp'", 120000); wait(has('camp')); ok('야영지 곡', loud()); pg.wait_for_timeout(5000)
    ok('야영지에서 1장 곡을 미리 받고 보스는 아직', set(mus()) == {'bgm_title.mp3', 'bgm_camp.mp3', 'bgm_ch1.mp3'}, mus()); ok('첫 화면 곡은 버린다', st()['decoded'] == ['camp'], st()['decoded'])
    pg.evaluate("void travel('grave')"); wait("G.mode==='play'&&G.area==='grave'", 180000); wait(has('ch1')); ok('묘지 곡', loud()); pg.wait_for_timeout(4500)
    ok('묘지에서 보스 곡을 미리 받는다', 'bgm_boss.mp3' in mus()); ok('곡마다 한 번만 받는다', len(mus()) == len(set(mus())) == 4, mus()); ok('1장 곡만 풀려 있다', st()['decoded'] == ['ch1'], st()['decoded'])
    # ── 빠른 전환 ──
    t0 = st()['tracks']; pg.evaluate("(async()=>{for(let i=0;i<60;i++){G.audio.music(i%2?'ch1':'ch1fight',i%3?1:3);await new Promise(r=>setTimeout(r,i%5*12))}})()"); a = st(); ok('싸움↔고요를 60번 바꿔도 같은 재생이 이어진다', {k: v['t0'] for k, v in a['tracks'].items()} == {k: v['t0'] for k, v in t0.items()} and a['tracks']['ch1']['lv'] == .68, a)
    pg.evaluate("(async()=>{const L=['camp','ch1','boss','ch2fight','title','tower2',null,'final','clear1','ch3'];for(let i=0;i<30;i++){G.audio.music(L[i%10],.3);await new Promise(r=>setTimeout(r,i*7%50))}G.audio.music('ch1',.3)})()"); wait(has('ch1')); pg.wait_for_timeout(1500); ok('아무렇게나 바꿔도 마지막 곡만 남는다', tr() == ['ch1'] and sorted(st()['decoded']) == ['ch1'] and loud(), st())
    # ── 보스 ──
    pg.evaluate("G.audio.music(null,.5,'boss')"); pg.wait_for_timeout(3000); ok('고요한 동안 보스 곡을 풀어 두고 나머지는 버린다', tr() == [] and st()['decoded'] == ['boss'], st())
    dt = pg.evaluate("(async()=>{const t=performance.now();G.audio.music('boss',.3);while(!G.audio.state.tracks.boss)await 0;return performance.now()-t})()"); ok('보스 곡은 바로 울린다', dt < 60 and loud(), dt)
    pg.evaluate("G.audio.music(null,.3,'boss')"); pg.evaluate("G.audio.music('ch1',.3)"); wait(has('ch1')); pg.wait_for_timeout(1200); ok('쓰지 않은 예고는 버린다', sorted(st()['decoded']) == ['ch1'], st())
    # ── 자리마다 다른 곡 ── 게임이 실제로 부르는 곡을 지역을 옮겨 다니며 본다
    want = lambda: st()['want']; L = {}
    for a in ('abbey', 'crypt', 'belfry', 'city', 'bath', 'bed', 'regrave', 'rehouse', 'mirror', 'camp'): pg.evaluate(f"void travel('{a}')"); wait(f"G.mode==='play'&&G.area==='{a}'", 180000); L[a] = want().replace('fight', '')
    ok('지역마다 그 장의 곡', L == dict(abbey='ch1', crypt='ch1', belfry='ch1', city='ch2', bath='ch2', bed='ch2', regrave='ch3', rehouse='ch3', mirror='ch3', camp='camp'), L)
    # ── 한 번만 트는 곡 ── 끝나면 스스로 다음 곡으로
    pg.evaluate("G.audio.music('clear1',.1)"); wait(has('clear1')); ok('챕터 끝 곡', loud() and st()['next'] == 'camp', st()); wait(has('camp'), 45000); ok('다 울리면 야영지 곡으로 넘어간다', want() == 'camp' and loud(), st()); pg.evaluate("G.audio.music('ch1',.3)"); wait(has('ch1')); pg.wait_for_timeout(1000)
    # ── 창 숨기기, 끄기 ──
    hide = lambda v: pg.evaluate(f"(Object.defineProperty(document,'hidden',{{configurable:true,get:()=>{v}}}),document.dispatchEvent(new Event('visibilitychange')))")
    hide('true'); wait("G.audio.ctx.state==='suspended'"); pg.evaluate("G.audio.music('camp',.3)"); hide('false'); wait("G.audio.ctx.state==='running'"); wait(has('camp')); ok('숨겼다 돌아오면 그사이 바뀐 곡으로 이어진다', loud())
    pg.evaluate("G.emit('setting',{key:'music',value:0})"); pg.wait_for_timeout(400); ok('음악 끄기', pg.evaluate('rms()') < 1e-4 and pg.evaluate('G.audio.nodes.musBus.gain.value') == 0); pg.evaluate("G.audio.music('ch1',.3)"); pg.wait_for_timeout(1500); ok('꺼 둔 동안은 새 곡을 풀지 않는다', tr() == [] and st()['decoded'] == [], st())
    pg.evaluate("G.emit('setting',{key:'music',value:.7})"); wait(has('ch1')); ok('다시 켜면 지금 곡이 울린다', loud()); pg.evaluate("G.emit('setting',{key:'sfx',value:0})"); pg.wait_for_timeout(200); ok('효과음 끄기', pg.evaluate('G.audio.nodes.sfxBus.gain.value') == 0)
    # ── 늦거나 끊긴 망 ── 소리만 새로 만들어 본다
    new = "(async()=>{const {createAudio}=await import('/js/audio.js');self.A2=createAudio();A2.unlock();A2.load();A2.music('title',.3)})()"; S2 = 'A2.state'; keys = lambda: sorted(pg.evaluate(S2)['tracks'])
    hold |= {'bgm_camp.mp3'}; pg.evaluate(new); wait('A2.state.tracks.title'); wait('A2.ready'); pg.evaluate("A2.music('camp',.3)"); pg.wait_for_timeout(1200); k1 = keys(); pg.wait_for_timeout(2200); k2 = keys(); ok('새 곡이 늦으면 앞 곡이 잠시 이어지다 꺼진다', k1 == ['title'] and k2 == [], (k1, k2)); hold.clear(); free('bgm_camp.mp3'); wait('A2.state.tracks.camp'); ok('늦게 온 곡은 오는 대로 울린다', keys() == ['camp'])
    drop |= {'bgm_title.mp3'}; pg.evaluate(new); wait('A2.state.tracks.title', 20000); ok('받다 끊긴 곡은 다시 받아 울린다', keys() == ['title']); pg.wait_for_timeout(300)
    err = [e for e in pg.errors if 'ERR_FAILED' not in e]; ok('오류 없음', not err, err[:3])
print(f'{n - bad} 통과, {bad} 실패'); sys.exit(bool(bad))
