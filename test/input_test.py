"""입력 시험: 진짜 터치(CDP, 손가락 여러 개)와 키보드·마우스로 js/input.js를 검사한다.
실행: python3 test/input_test.py   (test/ui.html의 가짜 세계를 쓴다)"""
import math, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tools'))
from shot import open_page
S = math.sqrt(.5); ok = bad = 0
def check(name, cond, info=''):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print('  실패', name, info)
near = lambda a, b, e=.03: abs(a - b) < e
def ang(a, b): return abs(math.atan2(math.sin(a - b), math.cos(a - b)))

class Touch:
    """손가락 id → 좌표. 브라우저가 실제 손가락으로 처리한다"""
    def __init__(s, pg): s.c = pg.context.new_cdp_session(pg); s.p = {}; s.pg = pg
    def _send(s, t, pts): s.c.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in pts.items()]}); s.pg.wait_for_timeout(35)
    def down(s, i, x, y): s.p[i] = (x, y); s._send('touchStart', s.p)
    def move(s, i, x, y, n=3):
        x0, y0 = s.p[i]
        for k in range(1, n + 1): s.p[i] = (x0 + (x - x0) * k / n, y0 + (y - y0) * k / n); s._send('touchMove', s.p)
    def up(s, i): s._send('touchEnd', {i: s.p.pop(i)})  # CDP: 적어 준 손가락만 떼어진다
    def cancel(s): s.p.clear(); s._send('touchCancel', {})

def start(pg, cls='mage'):
    pg.wait_for_function('window.READY'); pg.evaluate("c => { show('hud', c); G.input.queue.length = 0; }", cls); pg.wait_for_timeout(120)
mv = lambda pg: pg.evaluate('[G.input.move.x, G.input.move.z]')
aim = lambda pg: pg.evaluate('G.input.aiming && { ...G.input.aiming }')
def q(pg): return pg.evaluate('G.input.queue.splice(0)')
def mid(pg, sel): return pg.evaluate('s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }', sel)
# 화면에서 본 방향과 월드 방향이 같은지: 영웅에서 그 방향 3m 지점을 화면에 비춰 끈 방향과 견준다
SEEN = '''yaw => { const h = G.hero, a = {}, b = {}; G.gfx.screen(h.x, 0, h.z, a); G.gfx.screen(h.x + Math.sin(yaw) * 3, 0, h.z + Math.cos(yaw) * 3, b); return Math.atan2(b.y - a.y, b.x - a.x); }'''

def touch_tests(w, h):
    print(f'터치 {w}x{h}')
    with open_page('test/ui.html', w=w, h=h, touch=True) as pg:
        start(pg); t = Touch(pg); X, Y = w * .22, h * .72
        for name, dx, dy, wx, wz in (('위', 0, -90, -S, -S), ('아래', 0, 90, S, S), ('오른쪽', 90, 0, S, -S), ('왼쪽', -90, 0, -S, S)):
            t.down(0, X, Y); t.move(0, X + dx, Y + dy); m = mv(pg); check('이동 ' + name, near(m[0], wx) and near(m[1], wz), m); t.up(0); check('이동 놓기 ' + name, mv(pg) == [0, 0], mv(pg))
        t.down(0, X, Y); t.move(0, X + 5, Y); check('이동 죽은 구역', mv(pg) == [0, 0], mv(pg)); t.move(0, X + 22, Y); m = math.hypot(*mv(pg)); check('이동 천천히', .1 < m < .95, m)
        t.move(0, X + 200, Y); t.move(0, X + 95, Y); m = mv(pg); check('멀리 밀었다 바로 꺾기', near(m[0], -S, .05) and near(m[1], S, .05), m); t.up(0)
        for a in (30, 75, 200, 310):
            r = math.radians(a); t.down(0, X, Y); t.move(0, X + math.cos(r) * 80, Y + math.sin(r) * 80); m = mv(pg); seen = pg.evaluate(SEEN, math.atan2(m[0], m[1])); check(f'이동 {a}도가 눈에 보이는 방향과 같음', ang(seen, r) < .03, (seen, r)); t.up(0)
        q(pg); x, y = mid(pg, '.b-s1')
        t.down(1, x, y); check('누른 채 가만히: 조준 없음', aim(pg) is None); t.up(1); r = q(pg); check('탭 = 자동 조준', r == [{'type': 'skill', 'slot': 1, 'aim': None}], r)
        t.down(1, x, y); t.move(1, x + 6, y - 5); t.up(1); r = q(pg); check('살짝 흔들린 탭도 탭', r == [{'type': 'skill', 'slot': 1, 'aim': None}], r)
        for a in range(0, 360, 45):
            r = math.radians(a + 10); d = 44; t.down(1, x, y); t.move(1, x + math.cos(r) * d, y + math.sin(r) * d); A = aim(pg); check(f'조준 {a} 표시', A and A['slot'] == 1 and .3 < A['k'] < .75, A); t.up(1); r2 = q(pg)
            if A and A['cancel']: continue
            good = len(r2) == 1 and r2[0]['aim']; check(f'조준 {a} 발동', good, r2)
            if good: seen = pg.evaluate(SEEN, r2[0]['aim']['yaw']); check(f'조준 {a} 월드 각도', ang(seen, r) < .03 and near(r2[0]['aim']['k'], A['k']), (seen, r))
        t.down(1, x, y); t.move(1, x, y - 60); A = aim(pg); check('위로 끌기 = 월드 -135도', A and ang(A['yaw'], math.atan2(-1, -1)) < .02, A); t.move(1, x, y - 3); check('제자리로 돌아오면 자동 조준', aim(pg) is None); t.up(1); r = q(pg); check('제자리 떼기', r and r[0]['aim'] is None, r)
        t.down(1, x, y); t.move(1, x - 40, y - 30); check('취소 표시 나타남', pg.evaluate("document.querySelector('.cancel').classList.contains('on')")); cx, cy = mid(pg, '.cancel'); t.move(1, cx, cy, 5); A = aim(pg); check('취소 구역', A and A['cancel'], A); t.up(1); check('취소하면 안 나감', q(pg) == [] and aim(pg) is None)
        t.down(1, x, y); t.move(1, cx, cy, 5); t.move(1, x - 50, y); A = aim(pg); check('취소에서 되돌아오기', A and not A['cancel'], A); t.up(1); r = q(pg); check('되돌아와 발동', len(r) == 1 and r[0]['aim'], r)
        t.down(1, *mid(pg, '.b-s3')); r = q(pg); check('자기 중심 스킬은 누르는 순간', r == [{'type': 'skill', 'slot': 3, 'aim': None}], r); t.up(1); check('떼도 한 번뿐', q(pg) == [])
        # 두 손가락: 이동하면서 조준
        t.down(0, X, Y); t.move(0, X, Y - 80); t.down(1, x, y); t.move(1, x + 50, y); m, A = mv(pg), aim(pg); check('이동하며 조준', near(m[0], -S) and near(m[1], -S) and A and ang(A['yaw'], math.atan2(S, -S)) < .02, (m, A)); t.move(0, X + 80, Y - 40); check('조준 중 방향 바꿔도 조준 유지', ang(aim(pg)['yaw'], A['yaw']) < .001 and mv(pg)[0] > 0, (aim(pg), mv(pg)))
        t.up(1); r = q(pg); check('이동하며 발동', len(r) == 1 and ang(r[0]['aim']['yaw'], A['yaw']) < .001 and math.hypot(*mv(pg)) > .9, (r, mv(pg))); 
        t.down(1, *mid(pg, '.b-attack')); t.down(2, *mid(pg, '.b-dodge')); r = q(pg); check('세 손가락: 이동+공격+회피', r == [{'type': 'dodge'}] and pg.evaluate('G.input.attack') and math.hypot(*mv(pg)) > .9, r); t.up(2); t.up(1); pg.wait_for_timeout(30); check('공격 놓기', not pg.evaluate('G.input.attack'))
        t.down(1, *mid(pg, '.b-potion')); t.up(1); check('물약', q(pg) == [{'type': 'potion'}]); pg.evaluate("ui.prompt('상자 열기')"); t.down(1, *mid(pg, '.usebtn')); t.up(1); check('상호작용', q(pg) == [{'type': 'use'}]); pg.evaluate('ui.prompt(null)')
        t.down(1, *mid(pg, '.hbtn')); t.up(1); check('이동 중 다른 손가락으로 가방 열기', pg.evaluate('ui.blocking && ui.sheet') == 'bag'); check('메뉴가 열리면 이동 멈춤', mv(pg) == [0, 0], mv(pg)); t.move(0, X, Y - 90); check('메뉴 중 이동 무시', mv(pg) == [0, 0]); t.up(0); t.down(0, X, Y); t.move(0, X, Y - 80); check('메뉴 중 새 손가락 무시', mv(pg) == [0, 0] and q(pg) == []); t.up(0)
        pg.evaluate("document.querySelector('.sh-x').click()"); pg.wait_for_timeout(300); check('메뉴 닫힘', not pg.evaluate('ui.blocking')); t.down(0, X, Y); t.move(0, X, Y - 80); check('닫은 뒤 이동', near(mv(pg)[0], -S), mv(pg)); t.up(0)
        # 공격 버튼
        ax, ay = mid(pg, '.b-attack'); t.down(1, ax, ay); check('공격 누름', pg.evaluate('G.input.attack && G.input.attackAim === null')); t.move(1, ax - 60, ay); a = pg.evaluate('G.input.attackAim'); check('공격 끌어 조준', a is not None and ang(a, math.atan2(-S, S)) < .02, a); t.up(1); pg.wait_for_timeout(30); check('공격 끝', pg.evaluate('!G.input.attack && G.input.attackAim === null'))
        t.down(1, ax, ay); t.up(1); r = pg.evaluate('[G.input.attack, G.input.attack]'); pg.wait_for_timeout(30); check('한 프레임보다 짧은 공격 탭도 한 번은 읽힘', r == [True, True] and not pg.evaluate('G.input.attack'), r)
        # 누르고 있는 스킬
        pg.evaluate("show('hud', 'knight')"); pg.wait_for_timeout(150); q(pg); hx, hy = mid(pg, '.b-s2'); t.down(1, hx, hy); r = q(pg); check('회오리 down', r == [{'type': 'down', 'slot': 2}], r); t.move(1, hx - 50, hy - 50); check('누르는 스킬은 끌어도 유지', q(pg) == [] and aim(pg) is None); t.up(1); r = q(pg); check('회오리 up', r == [{'type': 'up', 'slot': 2}], r)
        # 시스템이 터치를 끊음
        t.down(0, X, Y); t.move(0, X + 80, Y); t.down(1, hx, hy); q(pg); t.cancel(); r = q(pg); check('끊김: 이동 멈춤과 up', mv(pg) == [0, 0] and r == [{'type': 'up', 'slot': 2}], (mv(pg), r)); t.down(0, X, Y); t.move(0, X, Y + 80); check('끊긴 뒤 다시 이동', near(mv(pg)[0], S), mv(pg)); t.up(0)
        x, y = mid(pg, '.b-s1'); t.down(1, x, y); t.move(1, x - 50, y - 20); t.cancel(); check('끊김: 조준 중이던 스킬은 안 나감', q(pg) == [] and aim(pg) is None)
        # 메뉴·비활성·초점 잃음
        t.down(0, X, Y); t.move(0, X + 80, Y); t.down(1, hx, hy); q(pg); pg.evaluate('ui.settings()'); r = q(pg); check('메뉴가 열리면 누르던 스킬 멈춤', r == [{'type': 'up', 'slot': 2}] and mv(pg) == [0, 0], r); pg.evaluate('ui.closeAll()'); t.up(1); t.up(0); check('늦게 뗀 손가락은 무시', q(pg) == [])
        pg.wait_for_timeout(250); pg.evaluate('G.input.enabled = false'); t.down(0, X, Y); t.move(0, X + 80, Y); t.down(1, x, y); t.up(1); check('enabled=false면 전부 0', mv(pg) == [0, 0] and q(pg) == [] and not pg.evaluate('G.input.attack')); t.up(0); pg.evaluate('G.input.enabled = true')
        t.down(0, X, Y); t.move(0, X + 80, Y); pg.evaluate("dispatchEvent(new Event('blur'))"); check('초점을 잃으면 멈춤', mv(pg) == [0, 0]); t.up(0)
        # 떼는 신호가 사라진 손가락: 다음 첫 손가락이 정리한다
        pg.evaluate("([x, y]) => { const f = (t, id, x, y) => document.querySelector('.touch').dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true })); f('pointerdown', 901, x, y); f('pointermove', 901, x + 80, y); }", [X, Y]); check('유령 손가락 준비', math.hypot(*mv(pg)) > .9); t.down(0, X, Y); t.move(0, X, Y - 80); check('유령 손가락 정리', near(mv(pg)[0], -S) and near(mv(pg)[1], -S), mv(pg)); t.up(0); check('유령 정리 뒤 멈춤', mv(pg) == [0, 0])
        # 회전, 좌우 바꾸기
        t.down(0, X, Y); t.move(0, X + 80, Y); pg.set_viewport_size({'width': h, 'height': w}); pg.wait_for_timeout(250); check('회전하면 멈춤', mv(pg) == [0, 0], mv(pg)); t.cancel(); t.down(0, h * .2, w * .7); t.move(0, h * .2, w * .7 - 70); check('회전 뒤 이동', near(mv(pg)[0], -S), mv(pg)); t.up(0); pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(250)
        pg.evaluate("ui.setSetting('swap', true)"); pg.wait_for_timeout(80); q(pg); t.down(0, w - X, Y); t.move(0, w - X, Y - 80); check('좌우 바꿈: 오른쪽이 조이스틱', near(mv(pg)[0], -S), mv(pg)); sx, sy = mid(pg, '.b-s1'); t.down(1, sx, sy); t.up(1); check('좌우 바꿈: 왼쪽 버튼', sx < w / 2 and len(q(pg)) == 1, sx); t.up(0); pg.evaluate("ui.setSetting('swap', false)")
        check('화면이 밀리거나 확대되지 않음', pg.evaluate('scrollX === 0 && scrollY === 0 && (visualViewport?.scale ?? 1) === 1')); check('오류 없음', not pg.errors, pg.errors[:2])

def pc_tests():
    print('키보드·마우스 1280x720')
    with open_page('test/ui.html', w=1280, h=720) as pg:
        start(pg); k, m = pg.keyboard, pg.mouse
        def held(*keys):
            for c in keys: k.down(c)
            pg.wait_for_timeout(20); r = mv(pg)
            for c in keys: k.up(c)
            return r
        for keys, wx, wz in ((['w'], -S, -S), (['s'], S, S), (['a'], -S, S), (['d'], S, -S), (['w', 'd'], 0, -1), (['w', 'a'], -1, 0), (['s', 'd'], 1, 0), (['ArrowUp'], -S, -S)): r = held(*keys); check('키 ' + '+'.join(keys), near(r[0], wx) and near(r[1], wz), r)
        check('키 놓으면 멈춤', mv(pg) == [0, 0]); q(pg); TO = '([x, y]) => { const g = G.gfx.ground(x, y, {}), h = G.hero; return Math.atan2(g.x - h.x, g.z - h.z); }'
        for x, y in ((900, 200), (300, 260), (700, 560), (420, 500)):
            m.move(x, y); k.press('1'); r = q(pg); want = pg.evaluate(TO, [x, y]); check(f'마우스 조준 {x},{y}', len(r) == 1 and r[0]['slot'] == 1 and ang(r[0]['aim']['yaw'], want) < .01 and 0 <= r[0]['aim']['k'] <= 1, (r, want))
        for c, s in (('q', 1), ('e', 2), ('r', 3), ('f', 4), ('2', 2), ('4', 4)): k.press(c); r = q(pg); check('스킬 키 ' + c, len(r) == 1 and r[0]['type'] == 'skill' and r[0]['slot'] == s, r)
        k.press('Space'); k.press('c'); k.press('g'); r = [a['type'] for a in q(pg)]; check('회피·물약·상호작용', r == ['dodge', 'potion', 'use'], r)
        m.move(900, 200); m.down(); r = pg.evaluate('[G.input.attack, G.input.attackAim]'); check('좌클릭 공격과 방향', r[0] and ang(r[1], pg.evaluate(TO, [900, 200])) < .01, r); m.move(300, 500); r = pg.evaluate('G.input.attackAim'); check('누른 채 방향 따라감', ang(r, pg.evaluate(TO, [300, 500])) < .01, r); k.down('w'); check('이동하며 공격', near(mv(pg)[0], -S) and pg.evaluate('G.input.attack')); k.up('w'); m.up(); pg.wait_for_timeout(20); check('공격 끝', pg.evaluate('!G.input.attack && G.input.attackAim === null'))
        m.down(button='right'); m.up(button='right'); r = q(pg); check('우클릭 = 첫 스킬', len(r) == 1 and r[0]['slot'] == 1, r)
        pg.evaluate("show('hud', 'knight')"); pg.wait_for_timeout(120); q(pg); k.down('2'); pg.wait_for_timeout(700); r = q(pg); check('누르는 스킬 down 한 번', r == [{'type': 'down', 'slot': 2}], r); k.up('2'); r = q(pg); check('누르는 스킬 up', r == [{'type': 'up', 'slot': 2}], r)
        k.down('w'); k.down('2'); q(pg); k.press('Escape'); pg.wait_for_timeout(40); r = q(pg); check('Esc = 설정, 입력 멈춤', pg.evaluate('ui.sheet') == 'set' and mv(pg) == [0, 0] and r == [{'type': 'up', 'slot': 2}], (r, mv(pg))); k.press('1'); k.press('Space'); check('메뉴 중 키 무시', q(pg) == []); k.press('Escape'); pg.wait_for_timeout(40); check('Esc로 닫고, 누르고 있던 W로 다시 이동', not pg.evaluate('ui.blocking') and near(mv(pg)[0], -S), mv(pg)); k.up('w'); k.up('2'); q(pg)
        k.press('i'); check('I = 가방', pg.evaluate('ui.sheet') == 'bag'); k.press('i'); check('I로 닫기', not pg.evaluate('ui.blocking')); pg.wait_for_timeout(250); k.press('m'); check('M = 지도', pg.evaluate('ui.sheet') == 'map'); k.press('Escape'); pg.wait_for_timeout(250)
        k.down('d'); pg.evaluate("dispatchEvent(new Event('blur'))"); check('초점을 잃으면 멈춤', mv(pg) == [0, 0]); k.up('d'); q(pg); bx, by = mid(pg, '.b-s1'); m.move(bx, by); m.down(); m.up(); r = q(pg); check('버튼을 마우스로 눌러도 발동', len(r) == 1 and r[0]['slot'] == 1 and r[0]['aim'] is None and not pg.evaluate('G.input.attack'), r); check('키 안내 보임', pg.evaluate("getComputedStyle(document.querySelector('.btn kbd')).display") != 'none'); check('오류 없음', not pg.errors, pg.errors[:2])

touch_tests(390, 844); touch_tests(844, 390); pc_tests(); print(f'통과 {ok}, 실패 {bad}'); sys.exit(bad > 0)
