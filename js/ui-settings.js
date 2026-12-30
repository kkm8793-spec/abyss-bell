// 설정 값. 이 기기에만 저장하고, 바뀔 때마다 G.emit('setting', {key, value})로 알린다.
import { G } from './core.js';
import { box } from './box.js';
const KEY = 'abyss-bell-settings';
export const DEFAULTS = { music: .7, sfx: .9, quality: 'auto', vibration: true, shake: true, size: 'normal', swap: false, zones: 'all', /** 이 기기에서 조작 연습을 0 아직, 1 해 봤다, 2 건너뛰었다(한 줄 안내도 끈다) */ tut: 0, /** 한 번씩만 띄우는 안내 중 이미 본 것 */ tips: '' };
const OK = { music: v => typeof v === 'number' && v >= 0 && v <= 1, quality: v => ['auto', 'low', 'mid', 'high'].includes(v), size: v => ['small', 'normal', 'large'].includes(v), zones: v => ['big', 'all'].includes(v), tut: v => [0, 1, 2].includes(v), tips: v => typeof v === 'string' && v.length < 200 }; OK.sfx = OK.music; OK.vibration = OK.shake = OK.swap = v => typeof v === 'boolean';
export const settings = { ...DEFAULTS };
try { const s = JSON.parse(box.getItem(KEY)); if (s) for (const k in DEFAULTS) if (OK[k](s[k])) settings[k] = s[k]; } catch { /* 저장소를 못 쓰면 기본값 */ }
export function setSetting(key, value) {
  if (key in DEFAULTS) { if (!OK[key](value) || settings[key] === value) return; settings[key] = value; try { box.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장 불가 환경 */ } }
  G.emit('setting', { key, value });
}
/** 소리·화질 모듈이 준비된 뒤 현재 값을 한 번에 알린다 */
export const emitSettings = () => { for (const k in DEFAULTS) G.emit('setting', { key: k, value: settings[k] }); };
