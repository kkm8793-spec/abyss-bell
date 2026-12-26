// 마우스 포인터. 그림은 CSS cursor가 맡아서, 화면이 버벅여도 손을 그대로 따라온다(style.css의 '포인터').
// 키를 누르면 포인터를 숨기는 컴퓨터가 있다. 그래서 마우스가 멈춰 있으면 같은 그림을 같은 자리에 하나 더 그려 둔다.
import { G } from './core.js';

export function createCursor(host, mouse, enabled) {
  const R = document.documentElement, e = document.createElement('div'); e.className = 'cur'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<i></i><b></b><b class="foe"></b>'; host.append(e);
  let over = false, last = 0, on = false; const A = {}, B = {};
  const away = () => { over = false; tick(); };
  addEventListener('pointermove', v => {
    if (v.pointerType !== 'mouse') return; over = v.target?.dataset?.b === 'pad'; if (v.clientX === mouse.px && v.clientY === mouse.py) return; mouse.px = v.clientX; mouse.py = v.clientY; last = performance.now();
    e.classList.remove('still'); e.style.transform = `translate3d(${v.clientX}px,${v.clientY}px,0)`; if (over && !on) tick();
  });
  document.addEventListener('mouseleave', away); addEventListener('blur', away);
  /** 포인터가 적의 몸에 닿았나. 발끝에서 머리까지 이은 선과 견준다 */
  function onFoe() {
    const s = G.gfx?.screen; if (!s) return false; const h = G.hero, x = mouse.px, y = mouse.py;
    for (const f of G.foes) {
      if (f.dead || f.hidden || Math.abs(f.x - h.x) > 16 || Math.abs(f.z - h.z) > 16) continue; s(f.x, 0, f.z, A); if (!A.on) continue; s(f.x, f.h || 1.8, f.z, B);
      const top = Math.min(A.y, B.y), len = Math.max(8, A.y - top), r = len / (f.h || 1.8) * ((f.r || .5) + .25), ny = Math.max(top, Math.min(A.y, y)); if (Math.hypot(x - A.x, y - ny) < r) return true;
    }
    return false;
  }
  function tick() {
    const was = on; on = over && mouse.on && enabled() && G.mode === 'play' && !!G.hero && !G.hero.dead && R.dataset.input === 'kbm'; if (!on && !was) return;
    R.classList.toggle('aim', on); R.classList.toggle('foe', on && onFoe()); e.classList.toggle('still', on && performance.now() - last > 110);
  }
  setInterval(tick, 70); return { get on() { return on; } };
}
