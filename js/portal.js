// 게임 포털(크레이지게임즈)에 올리는 판. tools/portal.py가 만든 묶음의 index.html만 ABYSS_PORTAL을 켠다. 우리 주소에서는 전부 없는 셈이다.
// 그 index.html이 SDK 준비를 기다린 뒤에 모듈을 부르므로, 여기서는 SDK를 바로 써도 된다.
import { G } from './core.js';
/** { ads: 광고를 켠 판인지 } 또는 null */
export const portal = globalThis.ABYSS_PORTAL || null;
const sdk = () => portal && window.CrazyGames?.SDK, quiet = f => { try { return f(sdk()); } catch { return undefined; /* SDK가 막힌 곳에서도 게임은 된다 */ } };
/** 12세 기준: 피 대신 재와 먼지 */ export const SOFT = !!portal;
/** 저장소. 포털에서는 로그인한 사람의 계정에 저장된다(글자만, 모두 합쳐 1MB). 그 밖에는 이 브라우저 */
export const box = globalThis.ABYSS_STORE || { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) };
/** 포털 저장소는 1초쯤 모았다가 계정에 올린다. 페이지를 새로 열기 전에 그만큼 기다린다 */
export const settled = f => { portal ? setTimeout(f, 1800) : f(); };
/** 전면·보상 광고 하나 → Promise<true 끝까지 봄 | 못 본 까닭> */
export const portalAd = kind => new Promise(ok => { const go = quiet(s => { s.ad.requestAd(kind, { adStarted: () => G.audio?.hold?.(true, 'ad'), adFinished: () => { G.audio?.hold?.(false, 'ad'); ok(true); }, adError: e => { G.audio?.hold?.(false, 'ad'); ok(e?.code || 'other'); } }); return true; }); if (!go) ok('other'); });
/** 큰일을 해냈을 때 */ export const cheer = () => quiet(s => s?.game.happytime());
/** 싸우는 동안만 '놀이 중'으로 알리고, 포털의 음소거 단추를 따른다 */
export function watchPlay() {
  if (!sdk()) return; let on = false; const mute = s => G.audio?.hold?.(!!s?.muteAudio, 'portal'); quiet(s => { mute(s.game.settings); s.game.addSettingsChangeListener(mute); });
  setInterval(() => { const now = G.mode === 'play' && !!G.hero && !G.hero.dead && !G.ui?.blocking; if (now !== on) { on = now; quiet(s => on ? s.game.gameplayStart() : s.game.gameplayStop()); } }, 200);
}
