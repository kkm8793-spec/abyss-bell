// 입력: 떠다니는 조이스틱, 끌어서 조준하는 스킬 버튼, 키보드·마우스. 결과는 전부 월드 방향으로 바꿔 내보낸다.
import { G, clamp } from './core.js';
import { CLASSES } from './data.js';
import { skillOf } from './pact.js';
import { createCursor } from './cursor.js';
import { getControls, layout, setDevice } from './ui-controls.js';
import { settings } from './ui-settings.js';

const S = Math.SQRT1_2, TILT = .79; // 내려다보는 각 때문에 화면 세로가 sin(52°)로 눌려 보인다. 손가락 방향과 바닥 방향이 눈으로 같아지게 편다
const DEAD = 13; // 이만큼 끌기 전까지는 탭
/** 화면 벡터(px, 아래가 +) → 월드 방향(정규화). 화면 위 = (-x,-z), 화면 오른쪽 = (+x,-z) */
export function toWorld(sx, sy, out, flat = false) { if (!flat) sy /= TILT; const x = S * (sx + sy), z = S * (sy - sx), d = Math.hypot(x, z) || 1; out.x = x / d; out.z = z / d; return out; }

export function createInput(canvas) {
  const C = getControls(), host = document.getElementById('ui') || canvas?.parentNode || document.body; if (!C.el.isConnected) host.prepend(C.el);
  const ptr = new Map(), keys = new Set(), aim = { slot: 0, yaw: 0, k: 0, cancel: false }, tmp = { x: 0, z: 0 }, mouse = { x: innerWidth / 2, y: innerHeight / 3, on: false };
  let enabled = true, stick = null, mAttack = false, atk = null, latch = false, latchYaw = null, seen = true, lastTouch = -1e9, wantLand = innerWidth > innerHeight;
  const cls = () => G.hero?.cls || C.cls || 'knight', skill = i => i > 4 ? skillOf(G.hero || {}, i) : CLASSES[cls()].skills[i], live = () => enabled && !G.ui?.blocking;
  const push = o => { if (input.queue.length < 24) input.queue.push(o); };

  const input = {
    move: { x: 0, z: 0 }, queue: [], aiming: null, mouse,
    /** 누르는 중. 한 프레임보다 짧은 탭도 놓치지 않도록, 아직 아무도 읽지 않은 누름은 다음에 읽힐 때까지 남긴다 */
    get attack() { if (!live()) return false; seen = true; if (atk || mAttack) return true; if (latch) { setTimeout(() => { latch = false; latchYaw = null; }, 0); return true; } return false; },
    get attackAim() { if (!live()) return null; if (atk?.yaw !== null && atk?.yaw !== undefined) return atk.yaw; if (mAttack) return mouseAim(99).yaw; return latch ? latchYaw : null; },
    get enabled() { return enabled; }, set enabled(v) { v = !!v; if (enabled === v) return; enabled = v; v ? keyMove() : reset(); C.el.classList.toggle('off', !v); },
    vibrate(ms) { if (!settings.vibration) return; try { navigator.vibrate?.(ms); } catch { /* 막힌 환경 */ } },
    /** 모든 손가락·키를 놓은 것으로 친다. 조준 중이던 스킬은 쓰지 않고, 누르고 있던 스킬은 멈춘다 */
    reset, toWorld,
    /** 마우스로 겨누는 중이면 그 방향, 아니면 null. 발밑 방향 표시가 쓴다 */
    get pointYaw() { return cursor.on ? mouseAim(99).yaw : null; },
  }, cursor = createCursor(host, mouse, live);

  // ── 조이스틱 ──
  const place = (e, x, y) => { e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
  function home() { const w = innerWidth, h = innerHeight, k = C.scale, x = 78 * k + 8, X = settings.swap ? w - x : x, cs = getComputedStyle(C.el), sb = parseFloat(cs.paddingBottom) || 0, sl = parseFloat(settings.swap ? cs.paddingRight : cs.paddingLeft) || 0; place(C.base, X + (settings.swap ? -sl : sl), h - 104 * k - sb); place(C.knob, X + (settings.swap ? -sl : sl), h - 104 * k - sb); C.stick.classList.remove('on'); }
  function stickMove(p, x, y) {
    let dx = x - p.ox, dy = y - p.oy, d = Math.hypot(dx, dy); const R = C.R;
    if (d > R) { p.ox += dx * (1 - R / d); p.oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; d = R; } // 밑판이 엄지를 따라와서 언제든 바로 방향을 꺾을 수 있다
    const k = clamp((d - R * .14) / (R * .56), 0, 1); if (k > 0) { toWorld(dx, dy, tmp); input.move.x = tmp.x * k; input.move.z = tmp.z * k; } else input.move.x = input.move.z = 0;
    place(C.base, p.ox, p.oy); place(C.knob, p.ox + dx, p.oy + dy);
  }
  function stickDown(p, x, y) { stick = p; const m = C.R + 8; p.ox = clamp(x, m, innerWidth - m); p.oy = clamp(y, m, innerHeight - m); C.stick.classList.add('on'); stickMove(p, x, y); }
  function stickUp() { stick = null; input.move.x = input.move.z = 0; home(); keyMove(); }

  // ── 버튼 ──
  const btnOf = r => r === 'use' ? C.use : C.b[r]?.e, slotOf = r => r[0] === 's' && +r[1] || 0;
  function press(p) {
    const r = p.role, i = slotOf(r); btnOf(r)?.classList.add('down');
    if (r === 'attack') { atk = p; p.yaw = null; seen = false; }
    else if (r === 'dodge') { push({ type: 'dodge' }); input.vibrate(8); } else if (r === 'potion') { push({ type: 'potion' }); input.vibrate(12); } else if (r === 'use') { push({ type: 'use' }); input.vibrate(12); }
    else if (i) {
      const s = skill(i); if (!s) { p.fired = true; return; } if (s.hold) { p.hold = true; push({ type: 'down', slot: i }); input.vibrate(10); }
      else if (s.aim === 'self' && !s.ult) { p.fired = true; push({ type: 'skill', slot: i, aim: null }); input.vibrate(10); } // 조준할 것이 없는 스킬은 누르는 순간 나간다
    }
  }
  function drag(p, x, y) {
    p.x = x; p.y = y; const dx = x - p.sx, dy = y - p.sy, d = Math.hypot(dx, dy), i = slotOf(p.role);
    if (p.role === 'attack') { if (d > DEAD + 3) { toWorld(dx, dy, tmp); p.yaw = Math.atan2(tmp.x, tmp.z); showPad(p, dx, dy, d); } else if (p.yaw !== null) { p.yaw = null; hidePad(); } return; }
    if (!i || p.hold || p.fired) return;
    if (d <= DEAD) { if (input.aiming === aim && aim.slot === i) { input.aiming = null; hidePad(); } return; }
    if (input.aiming && aim.slot !== i) return; // 조준은 한 번에 하나
    toWorld(dx, dy, tmp); aim.slot = i; aim.yaw = Math.atan2(tmp.x, tmp.z); aim.k = clamp((d - DEAD) / (C.aimR - DEAD), 0, 1); if (!input.aiming) { input.aiming = aim; aim.cancel = false; C.cancel.classList.add('on'); p.cr = C.cancel.getBoundingClientRect(); }
    const c = p.cr, over = Math.hypot(x - c.left - c.width / 2, y - c.top - c.height / 2) < c.width * .5 + 12; if (over !== aim.cancel) { aim.cancel = over; C.cancel.classList.toggle('hot', over); C.pad.classList.toggle('no', over); input.vibrate(over ? 14 : 6); }
    showPad(p, dx, dy, d);
  }
  function showPad(p, dx, dy, d) {
    if (p.role === 'attack' && input.aiming) return; // 스킬 조준이 우선
    if (!p.pad) { for (const q of ptr.values()) q.pad = null; const r = btnOf(p.role).getBoundingClientRect(); p.pad = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; C.pad.classList.add('on'); C.pad.classList.remove('no'); C.pad.style.setProperty('--r', C.aimR + 'px'); const q = slotOf(p.role), S = q > 4 && skill(q); S ? C.pad.style.setProperty('--ac', S.color) : C.pad.style.removeProperty('--ac'); place(C.pad, p.pad.x, p.pad.y); }
    const k = Math.min(1, C.aimR / d), l = d * k; place(C.dot, dx * k, dy * k); C.needle.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${(l / 100).toFixed(3)})`;
  }
  function hidePad() { for (const p of ptr.values()) p.pad = null; C.pad.classList.remove('on', 'no'); C.cancel.classList.remove('on', 'hot'); }
  /** ok=false면 취소로 끝낸다(시스템 끊김, 메뉴 열림) */
  function release(p, ok) {
    ptr.delete(p.id); try { C.el.releasePointerCapture?.(p.id); } catch { /* 이미 풀림 */ } if (p === stick) return stickUp();
    const i = slotOf(p.role); btnOf(p.role)?.classList.remove('down');
    if (p.role === 'attack') { if (!seen && ok) { latch = true; latchYaw = p.yaw; } atk = null; if (p.pad) hidePad(); return; }
    if (!i) return; if (p.hold) return push({ type: 'up', slot: i }); if (p.fired) return;
    const mine = input.aiming === aim && aim.slot === i, a = mine && !aim.cancel ? { yaw: aim.yaw, k: aim.k } : null, no = mine && aim.cancel; if (mine) { input.aiming = null; hidePad(); }
    if (ok && !no) { push({ type: 'skill', slot: i, aim: a }); input.vibrate(10); }
  }
  function reset() {
    for (const p of [...ptr.values()]) release(p, false); ptr.clear(); for (const k of [...held]) push({ type: 'up', slot: k }); held.clear();
    stick = atk = null; mAttack = latch = false; latchYaw = null; seen = true; input.aiming = null; input.move.x = input.move.z = 0; hidePad(); home(); for (const e of C.el.querySelectorAll('.down')) e.classList.remove('down');
  }

  // ── 포인터 ──
  const inStick = x => settings.swap ? x > innerWidth / 2 : x < innerWidth / 2;
  C.el.addEventListener('pointerdown', e => {
    const t = e.target.closest('[data-b]'); if (!t) return; const role = t.dataset.b, touch = e.pointerType !== 'mouse';
    if (touch) { lastTouch = performance.now(); setDevice('touch'); } else { if (role !== 'pad' && e.button) return; setDevice('kbm'); }
    // 첫 손가락인데 아직 눌린 것이 남아 있다면, 떼는 신호를 잃어버린 것이다. 먼저 정리한다
    if (touch && e.isPrimary) for (const p of [...ptr.values()]) if (p.touch) release(p, false);
    if (!live()) return;
    if (role === 'pad') { if (!touch || stick || !inStick(e.clientX)) return; } else if ([...ptr.values()].some(p => p.role === role)) return;
    const p = { id: e.pointerId, role, touch, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; ptr.set(p.id, p); try { C.el.setPointerCapture(p.id); } catch { /* 창 전체에서 듣고 있으니 괜찮다 */ }
    role === 'pad' ? stickDown(p, p.x, p.y) : press(p);
  });
  addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (p) { if (p === stick) stickMove(p, e.clientX, e.clientY); else drag(p, e.clientX, e.clientY); } else if (e.pointerType === 'mouse') moveMouse(e); });
  addEventListener('pointerup', e => { const p = ptr.get(e.pointerId); if (p) { if (p !== stick) drag(p, e.clientX, e.clientY); release(p, true); } });
  addEventListener('pointercancel', e => { const p = ptr.get(e.pointerId); if (p) release(p, false); });
  C.el.addEventListener('lostpointercapture', e => { const id = e.pointerId; setTimeout(() => { const p = ptr.get(id); if (p && !C.el.hasPointerCapture?.(id)) release(p, false); }, 40); }); // pointerup보다 먼저 올 수도 있어 잠깐 기다린다
  // 화면에서 손가락이 모두 떨어졌는데 남은 것이 있으면 정리(일부 웹뷰에서 pointerup이 빠진다)
  for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (e.touches.length) return; const old = [...ptr.values()].filter(p => p.touch); if (old.length) setTimeout(() => { for (const p of old) if (ptr.get(p.id) === p) release(p, false); }, 60); }, { passive: true });

  // ── 마우스 ──
  function moveMouse(e) { if (performance.now() - lastTouch < 900) return; mouse.x = e.clientX; mouse.y = e.clientY; if (!mouse.on || e.movementX || e.movementY) setDevice('kbm'); mouse.on = true; }
  function mouseAim(range) {
    const h = G.hero; if (h && G.gfx?.ground) { const g = G.gfx.ground(mouse.x, mouse.y, tmp) || tmp, dx = g.x - h.x, dz = g.z - h.z; return { yaw: Math.atan2(dx, dz), k: clamp(Math.hypot(dx, dz) / range, 0, 1) }; }
    const dx = mouse.x - innerWidth / 2, dy = mouse.y - innerHeight / 2; toWorld(dx, dy, tmp); return { yaw: Math.atan2(tmp.x, tmp.z), k: clamp(Math.hypot(dx, dy) / (innerHeight * .4), 0, 1) };
  }
  const cast = i => { const s = skill(i); if (!s) return; if (s.hold) { held.add(i); push({ type: 'down', slot: i }); } else push({ type: 'skill', slot: i, aim: mouse.on ? mouseAim(s.range) : null }); btnOf('s' + i)?.classList.add('down'); };
  const uncast = i => { btnOf('s' + i)?.classList.remove('down'); if (held.delete(i)) push({ type: 'up', slot: i }); }, held = new Set();
  C.el.addEventListener('mousedown', e => { if (e.target.dataset.b !== 'pad' || performance.now() - lastTouch < 900) return; e.preventDefault(); moveMouse(e); mouse.on = true; if (!live()) return; if (e.button === 0) { mAttack = true; seen = false; C.b.attack.e.classList.add('down'); } else if (e.button === 2) cast(1); });
  addEventListener('mouseup', e => { if (e.button === 0 && mAttack) { mAttack = false; if (!seen) { latch = true; latchYaw = mouseAim(99).yaw; } C.b.attack.e.classList.remove('down'); } else if (e.button === 2) uncast(1); });

  // ── 키보드 ──
  const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }, SLOT = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, KeyQ: 1, KeyE: 2, KeyR: 3, KeyF: 4, Digit5: 5, Digit6: 6, KeyZ: 5, KeyX: 6 };
  function keyMove() { if (stick) return; let x = 0, y = 0; for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } x = Math.sign(x); y = Math.sign(y); if ((x || y) && live()) toWorld(x, y, input.move, true); else input.move.x = input.move.z = 0; } // 키는 격자(복도) 방향에 딱 맞게 45°만 돌린다
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const c = e.code;
    if (MOVE[c]) { if (live()) e.preventDefault(); if (e.repeat) return; keys.add(c); if (live()) { setDevice('kbm'); keyMove(); } return; }
    if (e.repeat) { if (c === 'Space' && live()) e.preventDefault(); return; } if (!live()) return;
    if (SLOT[c]) { setDevice('kbm'); cast(SLOT[c]); } else if (c === 'Space') { e.preventDefault(); setDevice('kbm'); push({ type: 'dodge' }); C.b.dodge.e.classList.add('down'); } else if (c === 'KeyC') { push({ type: 'potion' }); C.b.potion.e.classList.add('down'); } else if (c === 'KeyG') push({ type: 'use' });
  });
  addEventListener('keyup', e => { const c = e.code; if (keys.delete(c)) return keyMove(); if (SLOT[c]) uncast(SLOT[c]); else if (c === 'Space') C.b.dodge.e.classList.remove('down'); else if (c === 'KeyC') C.b.potion.e.classList.remove('down'); });

  // ── 끊김·회전·메뉴 ──
  const lost = () => { keys.clear(); reset(); }; addEventListener('blur', lost); addEventListener('pagehide', lost); document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); });
  C.onlayout = () => { const land = innerWidth > innerHeight; if (land !== wantLand) { wantLand = land; reset(); } else if (!stick) home(); }; // 주소창이 접히는 정도의 높이 변화로는 엄지를 놓치지 않는다
  addEventListener('orientationchange', () => { reset(); setTimeout(layout, 250); });
  G.on('blocking', b => { if (b) reset(); else keyMove(); });
  // ── 브라우저 기본 동작 막기: 글자 선택, 길게 누르기, 두 번 눌러 확대, 당겨서 새로고침 ──
  const free = t => t instanceof Element && t.closest('[data-scroll],input'); // 메뉴의 스크롤 영역만 예외
  addEventListener('touchmove', e => { if (e.cancelable && (e.touches.length > 1 || !free(e.target))) e.preventDefault(); }, { passive: false });
  C.el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); canvas?.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  for (const t of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange', 'dblclick']) addEventListener(t, e => { if (e.cancelable && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }, { passive: false });
  addEventListener('wheel', e => { if (e.cancelable && (e.ctrlKey || !free(e.target))) e.preventDefault(); }, { passive: false });
  home(); return input;
}
