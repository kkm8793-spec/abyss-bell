// 광고(Google 애드센스 H5 게임 광고, Ad Placement API). client가 비어 있으면 완전히 꺼져 있다: 스크립트도 받지 않고, 단추도 나오지 않는다.
// 켜기: 애드센스와 H5 게임 광고가 모두 승인된 뒤 client에 'ca-pub-…'를 넣고, 사이트 맨 위(/ads.txt)에 ads.txt를 둔다. 자동 광고는 애드센스에서 꺼 둘 것(게임 화면 위에 뜬다)
// 자리는 둘뿐이다. 싸우는 중에는 나오지 않는다: 장을 마치고 야영지로 갈 때(between), 쓰러졌을 때 보고 일어나기(reward)
import { G } from './core.js';
import { portal } from './box.js';
import { portalAd } from './portal.js';
export const ADS = { client: '' };
const on = () => !!ADS.client && typeof document !== 'undefined' && !/claude|anthropic/.test(location.hostname);
let ready = false, started = false; const push = o => (window.adsbygoogle ||= []).push(o), quiet = v => G.audio?.hold?.(v, 'ad');
/** 첫 화면이 뜬 뒤에 부른다. 광고 차단기가 막으면 ready가 끝까지 false라 게임은 광고 없이 그대로 간다 */
export function startAds(sound = true) {
  if (portal || started || !on()) return; started = true; const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous'; s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADS.client)}`; if (/^(localhost|127\.0\.0\.1|game)$/.test(location.hostname)) s.dataset.adbreakTest = 'on';
  push({ preloadAdBreaks: 'on', sound: sound ? 'on' : 'off', onReady: () => { ready = true; } }); document.head.append(s);
}
/** 전면 광고 한 번. 보여 줄 것이 없거나 3초 안에 시작하지 않으면 바로 지나간다 */
export const between = name => portal ? portal.ads ? portalAd('midgame') : Promise.resolve() : new Promise(done => {
  if (!ready) return done(); let shown = false, over = false; const end = () => { if (over) return; over = true; quiet(false); done(); }; setTimeout(() => { if (!shown) end(); }, 3000);
  try { push({ type: 'next', name, beforeAd: () => { shown = true; quiet(true); }, afterAd: () => quiet(false), adBreakDone: end }); } catch { end(); }
});
/** 보상 광고. 볼 광고가 있을 때만 offer(show)를 부른다. show()를 누르면 광고가 나오고, 끝까지 보면 yes, 중간에 닫으면 no(). 포털에서는 볼 광고가 없을 때도 no(까닭) */
export function reward(name, { offer, yes, no }) {
  if (portal) { if (portal.ads) offer(() => portalAd('rewarded').then(r => r === true ? yes() : no(r))); return; }
  if (!ready) return; let paid = false, seen = false; try { push({ type: 'reward', name, beforeReward: show => offer(show), beforeAd: () => { seen = true; quiet(true); }, afterAd: () => quiet(false), adViewed: () => { paid = true; }, adDismissed: () => {}, adBreakDone: () => { if (seen) quiet(false); if (paid) yes(); else if (seen) no(); } }); } catch { /* 광고 없이 */ }
}
