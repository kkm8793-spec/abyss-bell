// 공용 상태, 타이머, 이벤트, 수학. 모든 모듈이 이 G 하나를 공유한다.
import * as T from 'three';
export const CELL = 2, CAM_YAW = Math.PI / 4;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const yawTo = (x0, z0, x1, z1) => Math.atan2(x1 - x0, z1 - z0);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const chance = p => Math.random() < p;
export function seeded(s) { s = (s | 0) || 1; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const timers = new Set(), subs = {};
export const G = { /** 나중에야 나타나는 것(잔상, 전리품, 보스 소품)을 구역에 들어갈 때 미리 컴파일하도록 메시를 돌려주는 함수들. 이미 만들었으면 null */ spare: [], /** 구역에 들어갈 때 미리 올릴 캐릭터 텍스처 묶음 */ uploads: [],
  scene: null, camera: null, gfx: null, fx: null, audio: null, ui: null, input: null, level: null, hero: null,
  foes: [], time: 0, real: 0, mode: 'boot', area: null, diff: 0,
  shakeAmt: 0, stopT: 0, slowT: 0, slowK: 1,
  /** 화면 흔들림 0..1.5 */ shake(a) { G.shakeAmt = Math.max(G.shakeAmt, a); },
  /** 타격 정지(실시간 초) */ hitstop(s) { G.stopT = Math.max(G.stopT, s); },
  /** 슬로모션: 배율, 실시간 초 */ slowmo(k, s) { G.slowK = k; G.slowT = Math.max(G.slowT, s); },
  /** 게임 시간 기준 예약. 지역 이동 때 모두 취소. 반환값.cancel() */
  after(s, fn) { const t = { at: G.time + s, fn, cancel() { timers.delete(t); } }; timers.add(t); return t; },
  /** dur 동안 매 프레임 fn(k:0..1, dt). 끝나면 done() */
  tween(dur, fn, done) { const t = { t0: G.time, dur, tw: fn, fn: done, cancel() { timers.delete(t); } }; timers.add(t); return t; },
  runTimers(dt) { for (const t of [...timers]) { if (!timers.has(t)) continue; if (t.tw) { const k = Math.min(1, (G.time - t.t0) / t.dur); t.tw(k, dt); if (k >= 1) { timers.delete(t); t.fn?.(); } } else if (G.time >= t.at) { timers.delete(t); t.fn(); } } },
  clearTimers() { timers.clear(); },
  on(ev, fn) { (subs[ev] ??= new Set()).add(fn); return () => subs[ev].delete(fn); },
  emit(ev, d) { subs[ev]?.forEach(f => f(d)); },
};
