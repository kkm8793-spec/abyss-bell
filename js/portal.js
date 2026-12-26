// 게임 포털(크레이지게임즈)의 SDK와 말하는 곳. 우리 주소에서는 전부 없는 셈이다(js/box.js의 portal이 null).
// 포털 판의 index.html이 SDK 준비를 기다린 뒤에 모듈을 부르므로, 여기서는 SDK를 바로 써도 된다.
import { portal } from './box.js';
import { G } from './core.js';
const sdk = () => portal && window.CrazyGames?.SDK, quiet = f => { try { return f(sdk()); } catch { return undefined; /* SDK가 막힌 곳에서도 게임은 된다 */ } };
/** 전면·보상 광고 하나 → Promise<true 끝까지 봄 | 못 본 까닭> */
export const portalAd = kind => new Promise(ok => { const go = quiet(s => { s.ad.requestAd(kind, { adStarted: () => G.audio?.hold?.(true, 'ad'), adFinished: () => { G.audio?.hold?.(false, 'ad'); ok(true); }, adError: e => { G.audio?.hold?.(false, 'ad'); ok(e?.code || 'other'); } }); return true; }); if (!go) ok('other'); });
/** 큰일을 해냈을 때 */ export const cheer = () => quiet(s => s?.game.happytime());
/** 싸우는 동안만 '놀이 중'으로 알리고, 포털의 음소거 단추를 따른다 */
export function watchPlay() {
  if (!sdk()) return; let on = false; const mute = s => G.audio?.hold?.(!!s?.muteAudio, 'portal'); quiet(s => { mute(s.game.settings); s.game.addSettingsChangeListener(mute); });
  setInterval(() => { const now = G.mode === 'play' && !!G.hero && !G.hero.dead && !G.ui?.blocking; if (now !== on) { on = now; quiet(s => on ? s.game.gameplayStart() : s.game.gameplayStop()); } }, 200);
}
