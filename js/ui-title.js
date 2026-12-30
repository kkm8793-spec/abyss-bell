// 첫 화면: 그림·제목·랭킹 자리·로딩. three.js 없이 바로 뜬다. index.html과 ui.js가 같은 모듈을 함께 쓴다.
// 그림은 art/의 사진 두 장(세로·가로) 가운데 화면에 맞는 것만 받는다. 캔버스에서 천천히 숨 쉬게 하고 불꽃과 불티를 얹는다.
import { KO, LANGS, lang, setLang, tr } from './lang.js';
import { REDUCED, el, skin, tap } from './ui-dom.js';
const { sin, min, max, round, exp } = Math, NAME = 'Devour the Devil';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const glow = (g, x, y, r, c, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(.35, c + '66'); q.addColorStop(1, c + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
/** 두 그림. w·h 크기, 나머지는 그림 너비·높이를 1로 본 자리: maw 악마의 입, eyes 두 눈, blade 불타는 칼의 두 끝, end 그림 아래의 남는 색 */
const ART = {
  tall: { src: 'art/title-tall.webp', w: 1024, h: 1536, maw: [.5, .178], eyes: [[.463, .135], [.537, .135]], blade: [[.42, .385], [1, .545]], end: '#011a4b' },
  wide: { src: 'art/title-wide.webp', w: 1920, h: 1080, maw: [.667, .255], eyes: [[.647, .172], [.69, .172]], blade: [[.6, .59], [1, .985]], end: '#04142f' },
};
const load = src => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
let art = null;
function startArt(cv) {
  const g = cv.getContext('2d'), pic = {}; let L = null, W = 0, H = 0, raf = 0, last = 0, t = 0, stop = false, idle = false, turn = 0, rt = 0; const E = Array.from({ length: 34 }, () => ({ k: 1e9 })), [spark, sg] = mk(32, 32), [heat, hg] = mk(64, 64); glow(sg, 16, 16, 16, '#ff8a35'); glow(sg, 16, 16, 7, '#fff3d6'); glow(hg, 32, 32, 32, '#ff6a2a');
  const layout = async () => {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight; if (!w || !h || stop) return; const d = min(1.75, devicePixelRatio || 1), nw = round(w * d), nh = round(h * d); if (nw === W && nh === H && L) return;
    const my = ++turn, wide = w > h * 1.05, A = ART[wide ? 'wide' : 'tall']; let im; try { im = pic[A.src] ||= await load(A.src); } catch { return; } if (stop || my !== turn) return;
    // 세로: 위에 붙이고 아래는 그림 끝의 남색으로 잇는다. 가로: 오른쪽에 붙여 왼쪽 밤하늘에 제목을 놓는다
    const iw = wide ? max(nw, nh * A.w / A.h) : max(nw, min(nw * 1.16, nh * .58)), ih = iw * A.h / A.w, [s, q] = mk(nw, nh), y0 = nh * (wide ? 0 : .4); let k = wide ? q.createLinearGradient(0, 0, nw * .62, 0) : q.createLinearGradient(0, y0, 0, nh);
    if (wide) { k.addColorStop(0, '#020a1cd0'); k.addColorStop(.55, '#020a1c80'); k.addColorStop(1, '#020a1c00'); } else { k.addColorStop(0, '#020a1c00'); k.addColorStop(.35, '#020a1ca0'); k.addColorStop(1, '#020815e0'); } q.fillStyle = k; q.fillRect(0, 0, nw, nh);
    L = { A, im, wide, iw, ih, x: wide ? nw - iw : (nw - iw) / 2, y: wide ? (nh - ih) * .3 : 0, shade: s }; W = nw; H = nh; cv.width = W; cv.height = H; draw(0); cv.classList.add('on');
  };
  /** 심장 박동: 두근, 쉼 */
  const beat = t => { const p = t / 1.7 % 1; return exp(-((p - .08) ** 2) / .0016) + .62 * exp(-((p - .27) ** 2) / .0026); };
  const draw = dt => {
    if (!L) return; t += dt; const { A, im, iw, ih } = L, b = beat(t), z = REDUCED ? 1 : 1.012 + .012 * sin(t * .5), cx = L.x + A.maw[0] * iw, cy = L.y + A.maw[1] * ih, X = u => cx + (u - A.maw[0]) * iw * z, Y = v => cy + (v - A.maw[1]) * ih * z, spr = (i, x, y, r, a) => { g.globalAlpha = a; g.drawImage(i, x - r, y - r, r * 2, r * 2); }, s = iw * (L.wide ? .5 : 1);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = A.end; g.fillRect(0, 0, W, H); const x0 = min(0, X(0)), y0 = min(0, Y(0)); g.drawImage(im, x0, y0, max(iw * z, X(1) - x0), ih * z);
    g.globalCompositeOperation = 'lighter'; spr(heat, X(A.maw[0]), Y(A.maw[1]), s * (.17 + b * .03), .22 + b * .3); for (const [u, v] of A.eyes) spr(heat, X(u), Y(v), s * .05, .3 + b * .5);
    const [p, q] = A.blade, k = t * .38 % 1.6; if (k < 1) spr(spark, X(p[0] + (q[0] - p[0]) * k), Y(p[1] + (q[1] - p[1]) * k), s * .13, sin(k * Math.PI) * .5); // 칼날을 훑는 빛
    for (const e of E) { e.k += dt / (e.life || 1); if (e.k >= 1) { const m = Math.random(), low = Math.random() < .4; Object.assign(e, { k: e.life ? 0 : Math.random(), life: 2.6 + Math.random() * 4, x: low ? Math.random() * W : X(p[0] + (q[0] - p[0]) * m), y: low ? H : Y(p[1] + (q[1] - p[1]) * m), w: Math.random() * 6, s: (.6 + Math.random() * 1.5) * s / 400, v: (.2 + Math.random() * .4) * H }); } spr(spark, e.x + sin(e.k * 6 + e.w) * s * .05, e.y - e.k * e.v, e.s * (1 - e.k * .5) * 4, min(1, e.k * 6) * (1 - e.k) * (.55 + .45 * sin(t * 8 + e.w * 9))); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(L.shade, 0, 0);
  };
  const loop = n => { if (stop) return; raf = requestAnimationFrame(loop); if (idle || n - last < 30) return; const dt = min(.1, (n - last) / 1000 || 0); last = n; draw(dt); };
  const rs = () => { clearTimeout(rt); if (!idle) rt = setTimeout(layout, 120); }; addEventListener('resize', rs); layout().then(() => { if (!REDUCED && !stop) raf = requestAnimationFrame(loop); });
  return { stop() { stop = true; cancelAnimationFrame(raf); removeEventListener('resize', rs); L = null; cv.width = cv.height = 1; }, /** 다른 화면이 덮은 동안 그림을 쉬게 한다 */ rest(on) { if (idle === on) return; idle = on; if (!on) layout(); }, draw, layout };
}

// ── 첫 화면 DOM ──
let box = null, parts = null;
/** 첫 화면을 만든다(이미 있으면 그대로). index.html이 three.js보다 먼저 부른다 */
export function mountTitle(root = document.getElementById('ui')) {
  if (box) { if (root && box.parentNode !== root) root.append(box); return parts; }
  const other = Object.keys(LANGS).find(l => l !== lang); skin(); fonts(); root.querySelector('.boot')?.remove(); const cv = el('canvas.t-art'), lg = el('img.logo', { src: 'art/logo.webp', alt: NAME, width: 983, height: 645, decoding: 'async' }), rank = el('div.t-rank'), menu = el('div.t-menu'), bar = el('i'), text = el('p.t-text', { text: tr('불러오는 중') }), wait = el('div.t-load', { role: 'progressbar', 'aria-label': tr('불러오는 중') }, el('div.t-bar', null, bar), text);
  box = el('div.title', null, cv, el('div.t-stack', null, el('h1.t-logo', null, lg), el('p.t-sub', { text: tr('베어도 죽지 않는다. 흡수해야 끝난다.') }), rank, wait, menu), el('nav.t-links', { 'aria-label': tr('안내') }, el('button', { lang: other, tap: () => setLang(other) }, LANGS[other]), globalThis.ABYSS_PORTAL ? null : el('a', { href: KO ? 'about.html' : 'about-en.html' }, tr('게임 소개')), globalThis.ABYSS_PORTAL ? null : el('a', { href: KO ? 'privacy.html' : 'privacy-en.html' }, tr('개인정보처리방침')))); try { if (Object.keys(localStorage).some(k => /^abyss-bell/.test(k) && !/setting/.test(k))) box.classList.add('has-save'); } catch { /* 저장소 없음 */ } root.append(box);
  parts = { box, menu, rank, load: wait, bar, text, k: 0 }; art = startArt(cv);
  // 본 게임 파일을 못 받으면 멈춘 화면 대신 이유와 할 일을 보여 준다
  const main = document.querySelector('script[data-main]'); main?.addEventListener('error', () => fail()); return parts;
}
export function fail(msg = tr('게임 파일을 받지 못했어요. 연결을 확인하고 다시 불러오세요')) { if (!parts) return; parts.load.classList.add('bad'); parts.text.textContent = msg; if (!parts.load.querySelector('button')) parts.load.append(el('button.plaque', { tap: () => location.reload() }, tr('다시 불러오기'))); }
export function setLoading(k, text) { const p = mountTitle(); if (p.load.classList.contains('bad')) return; p.k = Math.max(p.k, k || 0); p.bar.style.transform = `scaleX(${p.k})`; if (text) p.text.textContent = text; p.load.setAttribute('aria-valuenow', Math.round(p.k * 100)); }
/** 캐릭터 화면이 덮은 동안: 그림을 버리지 않고 쉬게 했다가 뒤로 오면 바로 다시 보인다 */
export function restTitle(on) { if (!box) return; box.classList.toggle('rest', on); art?.rest(on); }
export function dropTitle() { if (!box) return; art?.stop(); art = null; box.remove(); box = null; parts = null; }
/** 글꼴은 그림을 막지 않게 뒤에서 받는다 */
function fonts() { if (document.querySelector('link[data-font]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.font = '1'; l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700' + (KO ? '&family=Song+Myung' : '&family=Grenze:wght@400;500') + '&display=swap'; document.head.append(l); }
if (document.getElementById('ui')?.querySelector('.boot')) mountTitle();
