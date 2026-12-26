// 전투 화면: 체력·자원 구슬, 스킬 상태, 미니맵, 목표, 보스 줄, 연속 타격, 알림. DOM은 값이 바뀔 때만 건드린다.
import { tr } from './lang.js';
import { G, clamp } from './core.js';
import { CLASSES, DODGE } from './data.js';
import { talentRank } from './items.js';
import { skillOf } from './pact.js';
import { el, tap } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { RING, createGlobe } from './ui-globe.js';
import { bearSouls, getControls, setClass } from './ui-controls.js';

const BUFFS = [['shield', tr('보호막'), 'armor', '#ffe2a0'], ['insight', tr('피해 증가'), 'insight', '#ffb04a'], ['resonance', tr('원소 공명'), 'nova', '#8fdcff'], ['stealth', tr('은신'), 'step', '#3df0c4'], ['dr', tr('받는 피해 감소'), 'helm', '#c9d6dc'], ['slow', tr('느려짐'), 'haste', '#7fd4ff']];
/** 분노는 체력과 색이 겹쳐 구슬 두 개가 헷갈린다. 화면에서만 불씨색으로 바꿔 보여 준다 */
const resColor = cls => cls === 'knight' ? '#e0791c' : CLASSES[cls].resColor;
const ORN = '<svg class="orn" viewBox="0 0 300 20" aria-hidden="true"><path d="M150 2L157 10L150 18L143 10Z"/><path d="M137 10L20 9L0 10L20 11L137 10ZM163 10L280 9L300 10L280 11L163 10Z"/><path d="M132 5Q122 5 118 10Q122 15 132 15Q126 10 132 5ZM168 5Q178 5 182 10Q178 15 168 15Q174 10 168 5Z"/></svg>';

export function createHud(act) {
  const C = getControls(), hp = createGlobe('#c0221b'), res = createGlobe('#3f74ff');
  const hpT = el('b'), hpM = el('i'), resT = el('b'), lvT = el('span.lv'), xpB = el('i');
  const hpBox = el('div.globe.hp', { 'aria-label': tr('체력') }, hp.el), resBox = el('div.globe.res', null, res.el); hpBox.insertAdjacentHTML('beforeend', RING(1) + '<svg class="g-shield" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="43" pathLength="100" stroke-dasharray="0 200" transform="rotate(-90 60 60)"/></svg>'); resBox.insertAdjacentHTML('beforeend', RING(0)); hpBox.append(el('div.g-num', null, hpT, hpM)); resBox.append(el('div.g-num', null, resT)); const shC = hpBox.querySelector('.g-shield circle');
  const xp = el('div.xp', { role: 'progressbar', 'aria-label': tr('경험치') }, lvT, el('span.xp-b', null, xpB)), vit = el('div.vitals', null, hpBox, resBox, xp), buffs = el('div.buffs');
  const mini = el('canvas'), mg = mini.getContext('2d'), mapB = el('button.minimap', { 'aria-label': tr('지도 열기'), tap: () => act.map() }, mini); mapB.insertAdjacentHTML('beforeend', '<svg class="mm-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="none" stroke="#070504" stroke-width="9"/><circle cx="60" cy="60" r="55" fill="none" stroke="#8a6535" stroke-width="5"/><circle cx="60" cy="60" r="57" fill="none" stroke="#dcb673" stroke-width="1"/><g fill="#dcb673" stroke="#070504" stroke-width="1.6"><path d="M60 -1L66 8L60 15L54 8Z"/><path d="M60 -1L66 8L60 15L54 8Z" transform="rotate(90 60 60)"/><path d="M60 -1L66 8L60 15L54 8Z" transform="rotate(180 60 60)"/><path d="M60 -1L66 8L60 15L54 8Z" transform="rotate(270 60 60)"/></g></svg>'); mapB.append(el('kbd', { text: 'M' }));
  const dot = el('span.new'), bag = el('button.hbtn', { 'aria-label': tr('가방'), tap: () => act.bag() }, el('span', { svg: svg('bag') }), dot, el('kbd', { text: 'I' })), set = el('button.hbtn', { 'aria-label': tr('설정'), tap: () => act.set() }, el('span', { svg: svg('settings') }), el('kbd', { text: 'Esc' })), side = el('div.side', null, bag, set);
  const obj = el('div.objective'), bn = el('b'), bt = el('span'), bf = el('i.bb-f'), bg = el('i.bb-g'), ticks = el('div.bb-t'), bp = el('span.bb-p'), boss = el('div.boss', null, el('div.bb-n', null, bn, bt), el('div.bb', null, bg, bf, ticks, bp));
  const cn = el('b'), cb = el('i'), combo = el('div.combo', null, cn, el('span', { text: tr('연속') }), el('div.cb', null, cb)), toasts = el('div.toasts', { 'aria-live': 'polite' }), banner = el('div.banner', { 'aria-live': 'polite' });
  const root = el('div.hud', null, vit, buffs, side, mapB, obj, boss, combo, toasts, banner);

  // ── 값이 바뀔 때만 쓰기 ──
  const last = new Map(), put = (n, k, v, f) => { const id = n + k; if (last.get(id) === v) return false; last.set(id, v); f(v); return true; };
  const text = (e, id, v) => put(id, 't', v, x => { e.textContent = x; }), cls = (e, id, c, on) => put(id, c, !!on, x => e.classList.toggle(c, x));
  let hero = null, sizeH = 0, sizeR = 0, sizeM = 0, mapT = 0, bossF = null, ghost = 1, low = false, cur = null, pcMax = 0, calm = 0, surgeMax = 4;
  const measure = () => { const d = Math.min(2, devicePixelRatio || 1); sizeH = Math.round(hp.el.clientWidth * d); sizeR = Math.round(res.el.clientWidth * d); sizeM = mini.clientWidth; if (sizeM && mini.width !== Math.round(sizeM * d)) { mini.width = mini.height = Math.round(sizeM * d); mapT = 0; } };
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(measure); ro.observe(hp.el); ro.observe(res.el); ro.observe(mini); } else addEventListener('resize', measure);
  const flash = (B, c = 'flash') => { B.e.classList.remove(c); void B.e.offsetWidth; B.e.classList.add(c); }; for (const B of Object.values(C.b)) B.e.addEventListener('animationend', v => { if (v.animationName === 'ready') B.e.classList.remove('flash'); if (v.animationName === 'nope') B.e.classList.remove('nope'); if (v.animationName === 'soulborn') B.e.classList.remove('born'); });
  for (const B of Object.values(C.b)) B.e.addEventListener('pointerdown', () => { if (/\b(wait|poor|none)\b/.test(B.e.className)) flash(B, 'nope'); }); // 아직 못 쓰는 스킬을 누르면 고개를 젓는다
  const cdOf = v => v >= 1 ? String(Math.ceil(v)) : v > 0 ? v.toFixed(1) : '';
  function pips(B, id, n, max) { put(id, 'pm', max, m => { B.pips.replaceChildren(...Array.from({ length: m > 1 ? m : 0 }, () => el('i'))); last.delete(id + 'pn'); }); if (max > 1) put(id, 'pn', n, v => [...B.pips.children].forEach((p, i) => p.classList.toggle('on', i < v))); }

  function skills(h) {
    setClass(h.cls);
    for (let i = 1; i <= 6; i++) {
      const B = C.b['s' + i], s = skillOf(h, i), id = 's' + i; if (i > 4 && last.get(id + 'k') !== B.soul) { for (const k of ['p', 't', 'wait', 'surge']) last.delete(id + k); last.set(id + 'k', B.soul); } if (!s) continue; const cd = Math.max(0, h.cds?.[i] || 0), mx = h.cdMax?.[i] || s.cd || 1, max = h.chargeMax?.[i] || ((i === 1 && talentRank(h, 'dash2')) || (i === 2 && talentRank(h, 'step2')) ? 2 : 1), n = max > 1 ? clamp(h.charges?.[i] ?? (cd > 0 ? 1 : 2), 0, max) : 0, wait = cd > 0 && !(max > 1 && n > 0), cost = (s.cost || 0) - (s.id === 'meteor' && talentRank(h, 'meteorFast') ? 10 : 0);
      put(id, 'p', cd > 0 ? Math.max(1, Math.round(clamp(cd / mx, 0, 1) * 90)) : 0, v => B.cd.style.setProperty('--p', v / 90)); text(B.num, id, wait ? cdOf(cd) : ''); pips(B, id, n, max); cls(B.e, id, 'soft', cd > 0 && !wait); if (s.hold) cls(B.e, id, 'held', !!h.held?.[i] && !wait && h.res > 0); cls(B.e, id, 'poor', !wait && cost > 0 && h.res < cost); if (last.get(id + 'wait') && !wait && !h.dead) flash(B); cls(B.e, id, 'wait', wait);
      if (i > 4) { const t = h.comboSlot === i && !wait && !h.dead ? Math.max(0, h.comboT5 || 0) : 0; if (t > surgeMax) surgeMax = t; cls(B.e, id, 'surge', t > 0); if (t) put(id, 'c', Math.round(t / surgeMax * 100), v => B.e.style.setProperty('--c', v)); }
    }
    const d = C.b.dodge, dn = h.dodgeN ?? 0, dm = h.dodgeMax || DODGE.charges, dc = dn < dm ? Math.max(0, h.dodgeCd || 0) : 0; put('dg', 'p', Math.round(clamp(dc / DODGE.recharge, 0, 1) * 60), v => d.cd.style.setProperty('--p', v / 60)); pips(d, 'dg', dn, dm); cls(d.e, 'dg', 'soft', dn > 0 && dn < dm); if (last.get('dgwait') && dn > 0) flash(d); cls(d.e, 'dg', 'wait', dn <= 0); text(d.num, 'dg', dn <= 0 && dc > 0 ? cdOf(dc) : '');
    const p = C.b.potion; text(p.num, 'pt', String(h.potions ?? 0)); cls(p.e, 'pt', 'none', !(h.potions > 0)); const pc = Math.max(0, h.potionCd || 0); if (pc > pcMax || !pc) pcMax = pc; cls(p.e, 'pt', 'soft', pc > 0); put('pt', 'p', Math.round(clamp(pc / (pcMax || 1), 0, 1) * 40), v => p.cd.style.setProperty('--p', v / 40)); cls(p.e, 'pt', 'want', low && h.potions > 0 && !h.dead);
  }
  /** 새로 얻은 힘은 메뉴·대화·연출이 다 걷히고 싸움터가 보일 때 나타난다 */
  function births(dt) { if (!C.due) { calm = 0; return; } calm = G.mode === 'play' && !document.documentElement.classList.contains('menu') ? calm + dt : 0; if (calm > .35) { bearSouls(); try { G.audio?.play('demonRise', { vol: .45, rate: 1.3 }); } catch { /* 소리 준비 전 */ } } }
  function buffRow(h) {
    const v = { shield: h.shield > 0 ? Math.round(h.shield) : 0, insight: h.buff?.insight > 0 ? Math.ceil(h.buff.insight) : 0, resonance: h.buff?.resonance > 0 ? '×' + h.buff.resonance : 0, stealth: h.stealth > 0 ? Math.ceil(h.stealth) : 0, dr: h.buff?.iron > 0 ? Math.ceil(h.buff.iron) : h.dr > 0 ? Math.round(h.dr * 100) + '%' : 0, slow: h.slowT > 0 ? Math.ceil(h.slowT) : 0 };
    for (const [id, name, icon, color] of BUFFS) put('b_' + id, 'on', v[id] ? 1 : 0, on => { let e = buffs.querySelector(`[data-id=${id}]`); if (on && !e) { e = el('div.buff', { 'data-id': id, 'aria-label': name, style: { '--ac': color } }, el('span', { svg: svg(icon) }), el('b')); buffs.append(e); last.delete('b_' + id + 't'); } else if (!on) e?.remove(); }) , v[id] && put('b_' + id, 't', v[id], x => { buffs.querySelector(`[data-id=${id}] b`).textContent = x; });
  }
  function drawMap(h) {
    if (!G.level?.map || !sizeM) return; const d = mini.width / sizeM; mg.setTransform(d, 0, 0, d, 0, 0); mg.clearRect(0, 0, sizeM, sizeM); try { G.level.map(mg, sizeM, sizeM, { x: h.x, z: h.z, yaw: h.yaw, scale: sizeM / 44, full: false }); } catch { /* 지도 준비 전 */ }
    mg.setTransform(d, 0, 0, d, 0, 0); mg.globalAlpha = 1; const s = sizeM / 44, c = sizeM / 2; for (const f of G.foes) { if (f.dead || f.hidden || f.awake === false) continue; const dx = f.x - h.x, dz = f.z - h.z, x = (dx - dz) * Math.SQRT1_2 * s, y = (dx + dz) * Math.SQRT1_2 * s; if (x * x + y * y > c * c * .8) continue; const r = f.boss ? 4 : f.elite?.length ? 2.8 : 1.9; mg.fillStyle = f.elite?.length || f.boss ? '#ffb03a' : '#ff5a44'; mg.beginPath(); mg.arc(c + x, c + y, r, 0, 7); mg.fill(); }
  }
  function update(dt) {
    const h = G.hero; if (!h || !h.stats || root.hidden) return; if (h !== hero) { hero = h; last.clear(); buffs.replaceChildren(); res.color = resColor(h.cls); document.documentElement.style.setProperty('--rc', resColor(h.cls)); resBox.setAttribute('aria-label', CLASSES[h.cls].res); }
    if (!sizeH) measure(); const mx = h.stats.maxHp, k = clamp(h.hp / mx, 0, 1); if (last.get('hpt') !== undefined && +last.get('hpt') - h.hp > mx * .04) hp.bump(clamp((+last.get('hpt') - h.hp) / mx * 3, .25, 1));
    if (sizeH) hp.draw(dt, k, sizeH); if (sizeR) res.draw(dt, h.res / (h.maxRes || 100), sizeR); text(hpT, 'hp', String(Math.ceil(h.hp))); text(hpM, 'hpm', '/ ' + mx); text(resT, 'rs', String(Math.floor(h.res))); low = k < .32 && !h.dead; cls(hpBox, 'hp', 'low', low); put('sh', 'v', Math.round(clamp((h.shield || 0) / mx, 0, 1) * 100), v => shC.setAttribute('stroke-dasharray', `${v} 200`));
    text(lvT, 'lv', tr`레벨 ${h.level}`); put('xp', 'v', Math.round(clamp(h.xp / (h.xpNeed || 1), 0, 1) * 200), v => { xpB.style.transform = `scaleX(${v / 200})`; }); skills(h); births(dt); buffRow(h);
    put('bag', 'n', (h.bag || []).some(i => i.fresh) ? 1 : 0, v => dot.classList.toggle('on', !!v));
    const n = h.comboT > 0 && h.combo >= 5 ? h.combo : 0; put('cb', 'n', n, v => { combo.classList.toggle('on', v > 0); if (v) { cn.textContent = v; combo.classList.toggle('big', v >= 30); cn.classList.remove('hit'); void cn.offsetWidth; cn.classList.add('hit'); } }); if (n) put('cb', 't', Math.round(clamp(h.comboT / 2.5, 0, 1) * 30), v => { cb.style.transform = `scaleX(${v / 30})`; });
    if (bossF) { const b = clamp(bossF.hp / bossF.maxHp, 0, 1); ghost = b > ghost ? b : ghost + (b - ghost) * (1 - Math.exp(-dt * (ghost - b > .002 ? 2.2 : 9))); put('bs', 'h', Math.round(b * 500), v => { bf.style.transform = `scaleX(${v / 500})`; }); put('bs', 'g', Math.round(ghost * 500), v => { bg.style.transform = `scaleX(${v / 500})`; }); text(bp, 'bs', Math.ceil(b * 100) + '%'); cls(boss, 'bs', 'inv', !!bossF.invuln); put('bs', 'ph', bossF.phase ?? 1, v => { if (v > 1) { boss.classList.remove('rage'); void boss.offsetWidth; boss.classList.add('rage'); } }); }
    if ((mapT -= dt) <= 0) { mapT = .1; drawMap(h); }
  }
  // ── 알림 ──
  const seen = new Map();
  const later = []; // 큰 이름이 떠 있는 동안의 긴 안내는 이름이 사라진 뒤에 띄운다
  function toast(t, color) { if (!t) return; if (t.length > 16 && banner.classList.contains('on')) { if (later.length < 3 && !later.some(q => q[0] === t)) later.push([t, color]); return; } const old = seen.get(t); if (old?.isConnected) { old._n = (old._n || 1) + 1; old.lastChild.textContent = ' ×' + old._n; clearTimeout(old._t); old._t = setTimeout(() => gone(old, t), 2600); return; } const e = el('div.toast', { style: { '--c': color || '#ebdfc4' } }, el('span', { text: t }), el('b')); toasts.append(e); seen.set(t, e); while (toasts.children.length > 4) toasts.firstChild.remove(); e._t = setTimeout(() => gone(e, t), 2800); }
  const gone = (e, t) => { e.classList.add('out'); if (seen.get(t) === e) seen.delete(t); setTimeout(() => e.remove(), 420); }; let bT = 0;
  return {
    el: root, update, toast, measure,
    show(on) { root.hidden = !on; C.el.hidden = !on; if (on) { last.clear(); requestAnimationFrame(measure); } },
    banner(t, s) { clearTimeout(bT); banner.className = 'banner'; void banner.offsetWidth; banner.replaceChildren(el('div', { svg: ORN }), el('h2', { text: t || '' }), s ? el('p', { text: s }) : ''); banner.classList.add('on'); bT = setTimeout(() => { banner.classList.remove('on'); for (const q of later.splice(0)) toast(...q); }, 3200); },
    objective(t) { if (cur === t) return; cur = t; obj.replaceChildren(...(t ? [el('i'), el('span', { text: t })] : [])); obj.classList.toggle('on', !!t); obj.classList.remove('new'); void obj.offsetWidth; obj.classList.add('new'); },
    boss(f) { bossF = f; ghost = 1; for (const k of ['bsh', 'bsg', 'bst', 'bsinv', 'bsph']) last.delete(k); boss.classList.toggle('on', !!f); root.classList.toggle('fight', !!f); boss.classList.remove('rage'); if (!f) return; bn.textContent = f.name || ''; bt.textContent = f.title || ''; ticks.replaceChildren(...(f.phases || []).map(p => el('i', { style: { left: p * 100 + '%' } }))); },
    prompt(t) { put('pr', 't', t || '', v => { C.use.classList.toggle('on', !!v); if (v) C.useText.textContent = v; }); }, deny: i => flash(C.b['s' + i], 'nope'),
  };
}
