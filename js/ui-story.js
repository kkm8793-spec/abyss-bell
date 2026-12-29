// 흐름 화면: 직업 선택, 대화, 악마의 거래(레벨업), 죽음, 결말. 흡수는 ui-souls.js
import { ro, tr } from './lang.js';
import { G } from './core.js';
import { CLASSES, FOES, MAX_LEVEL } from './data.js';
import { NPC, TAINT } from './story.js';
import { REDUCED, el, tap } from './ui-dom.js';
import { SPEAK, attackIcon, svg } from './ui-icons.js';
import { talentIcon } from './ui-menus.js';
import { setClass } from './ui-controls.js';
import { snd } from './ui-sheets.js';
import { demonOf, say, taintNow, voice } from './ui-voice.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
export function createStory(sheets) {
  // ── 직업 선택 ──
  /** 고르면 직업 id, 뒤로 가면 null */
  function classSelect(onPreview) {
    return new Promise(ok => {
      const ids = Object.keys(CLASSES); let i = 0, sk = 0, done = false; const s = sheets.open('select', { cls: 'select', label: tr('직업 선택'), bare: true, sticky: true, noscroll: true });
      const name = el('h2'), tag = el('p.k-tag'), diff = el('div.k-diff'), desc = el('p.k-desc'), icons = el('div.k-sk'), sd = el('div.k-sd'), marks = el('div.k-marks'), devil = el('div.k-devil'), end = r => { if (done) return; done = true; snd('click'); s.close(true); ok(r); }, go = el('button.plaque.wax.wide', { tap: () => end(ids[i]) }), prev = el('button.sh-prev', { 'aria-label': tr('뒤로'), tap: () => end(null) }, el('span', { svg: svg('left') }));
      const show = d => {
        i = (i + d + ids.length) % ids.length; const id = ids[i], C = CLASSES[id]; setClass(id); const D = demonOf(id); devil.replaceChildren(say(D, D.pick, { name: `${D.name}, ${D.title}` })); if (d) { sk = 0; snd('click'); } name.textContent = C.name; tag.textContent = C.tag.replaceAll(' · ', ', '); desc.textContent = C.desc; go.textContent = tr`${ro(C.name)} 시작`; diff.replaceChildren(el('span', { text: [tr('쉬움'), tr('보통'), tr('어려움')][C.diff - 1] }), ...[1, 2, 3].map(n => el('i' + (n <= C.diff ? '.on' : ''), { svg: svg('flame') }))); diff.setAttribute('aria-label', tr`난이도 3 가운데 ${C.diff}`);
        marks.replaceChildren(el('button.k-ar', { 'aria-label': tr('이전 직업'), tap: () => show(-1) }, el('span', { svg: svg('left') })), ...ids.map((x, n) => el('button.k-m' + (n === i ? '.on' : ''), { 'aria-label': CLASSES[x].name, 'aria-pressed': String(n === i), style: { '--ac': CLASSES[x].color }, tap: () => { if (n !== i) show(n - i); } }, el('span', { svg: svg(attackIcon(x)) }))), el('button.k-ar', { 'aria-label': tr('다음 직업'), tap: () => show(1) }, el('span', { svg: svg('right') }))); skill(); onPreview?.(id);
      };
      const skill = () => { const C = CLASSES[ids[i]]; icons.replaceChildren(...C.skills.map((q, n) => el('button.k-s' + (n === sk ? '.on' : '') + (q.ult ? '.ult' : ''), { 'aria-label': q.name, 'aria-pressed': String(n === sk), tap: () => { sk = n; snd('click'); skill(); } }, el('span', { svg: svg(q.icon) })))); const q = C.skills[sk]; sd.replaceChildren(el('b', { text: q.name }), el('small', { text: sk === 0 ? tr('기본 공격') : q.ult ? tr`궁극기, 대기 ${q.cd}초` : tr`${C.res} ${q.cost}, 대기 ${q.cd}초` }), el('p', { text: q.desc })); };
      s.body.append(prev, el('h1.k-h', { text: tr('누구로 내려갈까') }), devil, el('div.k-swipe'), marks, el('div.k-panel', null, el('div.k-top', null, el('div', null, name, tag), diff), desc, icons, sd, go));
      let sx = null; s.el.addEventListener('pointerdown', e => { sx = e.clientX; }); s.el.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 50) show(e.clientX < sx ? 1 : -1); sx = null; }); s.el.addEventListener('pointercancel', () => { sx = null; });
      s.key = c => { if (c === 'ArrowLeft' || c === 'KeyA') show(-1); else if (c === 'ArrowRight' || c === 'KeyD') show(1); else if (c === 'Enter') go.click(); else if (c === 'Escape') end(null); }; show(0);
    });
  }
  // ── 대화 ──
  function dialog(lines) {
    if (!lines?.length) return Promise.resolve(); return new Promise(ok => {
      const s = sheets.open('talk', { cls: 'talk', label: tr('대화'), bare: true, sticky: true, noscroll: true }), who = el('b'), face = el('span.d-face'), text = el('p.d-text'), more = el('i.d-more'), box = el('div.d-box', null, face, el('div.d-plate', null, who), text, more), skip = el('button.d-skip', { tap: () => end() }, tr('건너뛰기')); s.body.append(box, lines.length > 1 ? skip : ''); let n = -1, k = 0, full = '', timer = 0, over = false, dark = false;
      const end = () => { if (over) return; over = true; clearInterval(timer); s.close(true); ok(); }, me = demonOf();
      // 사람은 양피지에 말하고, 악마와 군주는 어둠 속에서 떨리는 글자로 말한다
      const who_ = w => w === 'demon' ? { name: me.name, icon: me.icon, ac: me.color, kind: 'demon' } : w === 'lord' ? { name: NPC.lord, icon: 'lord', ac: '#ff4a26', kind: 'demon lord' } : { name: NPC[w] || FOES[w]?.name || w, icon: SPEAK[w] || 'skull', ac: null, kind: FOES[w] ? 'foe' : '' };
      const all = () => { clearInterval(timer); timer = 0; if (dark) text.classList.add('now'); else { k = full.length; text.firstChild.textContent = full; text.lastChild.textContent = ''; } more.classList.add('on'); };
      const next = () => {
        if (timer) return all(); if (++n >= lines.length) return end(); const [w, t] = lines[n], v = who_(w); dark = v.kind.startsWith('demon'); who.textContent = v.name; box.className = 'd-box ' + v.kind; s.el.classList.toggle('dark', dark); v.ac ? s.el.style.setProperty('--ac', v.ac) : s.el.style.removeProperty('--ac'); face.innerHTML = svg(v.icon); full = String(t); k = 0; more.classList.remove('on'); text.classList.remove('now'); if (dark) { box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); snd('whisper'); } else if (n) snd('click');
        text.replaceChildren(...(dark ? [voice(full)] : [el('span'), el('span.ghost', { text: full })])); if (REDUCED) return all(); timer = dark ? setInterval(all, 260 + full.length * 34) : setInterval(() => { k += 1; if (k >= full.length) return all(); text.firstChild.textContent = full.slice(0, k); text.lastChild.textContent = full.slice(k); }, 30);
      };
      tap(s.el.firstChild, () => next()); tap(box, () => next()); s.key = c => { if (c === 'Space' || c === 'Enter' || c === 'KeyG') next(); else if (c === 'Escape') end(); }; next();
    });
  }
  // ── 레벨업 ──
  /** 한 번 눌러 고르고, 다시 누르거나 아래 버튼으로 받는다(전투 중에 잘못 눌러 정해지지 않도록) */
  function talents(offer) {
    const h = G.hero, cls = h?.cls || 'knight'; if (!offer?.length) return Promise.resolve(null); snd('open'); return new Promise(ok => {
      const s = sheets.open('talent', { cls: 'talent', label: tr('특성 고르기'), bare: true, sticky: true, noscroll: true }); let sel = null, over = false; const t0 = performance.now(), take = () => { if (!sel || over) return; over = true; cards[offer.indexOf(sel)].classList.add('taken'); setTimeout(() => { s.close(true); ok(sel); }, REDUCED ? 0 : 340); }, btn = el('button.plaque.wax.wide', { disabled: true, tap: take }, tr('하나를 고르세요'));
      const cards = offer.map(t => { const own = h?.talents?.[t.id] || 0, sk = t.skill ? CLASSES[cls].skills[t.skill].name : t.max > 1 ? tr`공통, ${own + 1}단계` : tr('공통'); return el('button.card', { 'aria-label': `${t.name}. ${t.desc}`, tap: () => { if (performance.now() - t0 < 450 || over) return; if (sel === t) return take(); sel = t; snd('click'); cards.forEach((c, i) => { c.classList.toggle('on', offer[i] === t); c.classList.toggle('dimmed', offer[i] !== t); }); btn.disabled = false; btn.textContent = tr`${t.name}, 받아들인다`; } }, el('span.cd-ic' + (t.skill ? '' : '.com'), { svg: svg(talentIcon(cls, t)) }), el('div.cd-t', null, el('b', { text: t.name }), el('small', { text: sk }), el('p', { text: t.desc }))); });
      const D = demonOf(cls), lv = h?.level || 2, line = D.level[Math.max(0, Math.min(D.level.length - 1, Math.floor((lv - 2) * D.level.length / (MAX_LEVEL - 4))))]; s.el.style.setProperty('--ac', D.color); s.body.append(el('div.tl-head', null, el('span.sigil', { svg: svg(D.icon) }), el('small', { text: tr`레벨 ${lv}` }), el('h2', { text: tr`${D.name}의 거래` }), el('p', null, voice(line))), el('div.cards', null, cards), btn); s.key = c => { const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[c]; if (n !== undefined) cards[n]?.click(); else if (c === 'Enter') take(); };
    });
  }
  // ── 죽음 ──
  /** ad(offer, yes, no): 보상 광고를 볼 수 있으면 단추가 하나 더 나온다 → 다 보면 'ad' */
  function death({ by, gold, ad, tip } = {}) {
    return new Promise(ok => { const s = sheets.open('death', { cls: 'death', label: tr('쓰러짐'), bare: true, sticky: true, noscroll: true }), D = demonOf(), more = el('div.dt-ad'); let over = false, busy = false; const go = () => { if (over || busy) return; over = true; snd('click'); s.close(true); ok('retry'); }; s.el.style.setProperty('--ac', D.color); s.body.append(el('h2', { text: tr('쓰러졌다') }), el('p', { text: tr`${by || tr('어둠')}에게 당했다.` }), gold > 0 ? el('p.dt-g', { text: tr`금을 ${Math.round(gold).toLocaleString('ko-KR')} 흘렸다.` }) : '', el('div.dt-say', null, el('span.sigil', { svg: svg(D.icon) }), el('b', { text: D.name }), el('p', null, voice(D.dead[Math.floor(Math.random() * D.dead.length)]))), tip ? el('p.dt-tip', { text: tr('야영지의 대장장이에게 무기 강화를 맡기면 훨씬 수월해요') }) : '', el('button.plaque.wax', { tap: go }, tr('다시 일어선다')), more); s.key = c => { if (c === 'Enter' && performance.now() - s.at > 900) go(); };
      ad?.(show => { if (over) return; more.replaceChildren(el('button.plaque.iron', { tap: () => { if (over || busy) return; busy = true; snd('click'); show(); } }, tr('광고 보고 이 자리에서 일어나기')), el('small', { text: tr('금도 잃지 않아요') })); }, () => { if (over) return; over = true; s.close(true); ok('ad'); }, r => { busy = false; more.replaceChildren(el('small', { text: r ? tr('지금은 볼 광고가 없어요') : tr('광고를 끝까지 봐야 일어날 수 있어요') })); }); });
  }
  // ── 결말 ──
  async function ending(lines, st = {}) {
    const s = sheets.open('ending', { cls: 'ending', label: tr('결말'), bare: true, sticky: true }), box = el('div.en-lines'); s.body.append(box); let fast = false; tap(s.el.firstChild, () => { fast = true; }); tap(box, () => { fast = true; }); const hold = async ms => { const t = performance.now(); while (performance.now() - t < ms && !fast) await wait(40); fast = false; };
    // 새 줄이 화면 아래로 넘어가면 따라 내려간다. 손으로 위를 다시 읽는 중이면 끌어내리지 않는다
    let mine = false; for (const t of ['touchmove', 'wheel']) s.body.addEventListener(t, () => { mine = true; }, { passive: true }); const gap = () => s.body.scrollHeight - s.body.clientHeight - s.body.scrollTop, follow = () => s.body.scrollTo?.({ top: 1e5, behavior: REDUCED ? 'auto' : 'smooth' });
    for (const l of lines || []) { if (gap() < 90) mine = false; box.append(el('p', { text: l })); if (!mine) follow(); await hold(REDUCED ? 700 : 2600); } box.classList.add('done'); const T = st.time || 0, rows = [[tr('직업'), st.cls], [tr('레벨'), st.level], [tr('난이도'), st.diff], [tr('쓰러뜨린 적'), st.kills !== undefined ? Number(st.kills || 0).toLocaleString('ko-KR') : undefined], [tr('타락'), G.hero?.taint === undefined ? undefined : TAINT[taintNow()]], [tr('죽은 횟수'), st.deaths], [tr('걸린 시간'), st.time !== undefined ? (T >= 3600 ? tr`${Math.floor(T / 3600)}시간 ` : '') + tr`${Math.floor(T % 3600 / 60)}분` : undefined]].filter(r => r[1] !== undefined && r[1] !== null);
    return new Promise(ok => { const go = el('button.plaque.wax.wide', { tap: () => { snd('click'); s.close(true); ok(); } }, tr('야영지로 돌아가기')); s.body.append(el('div.en-end', null, el('h2', { text: st.title || tr('여기까지의 이야기') }), el('ul.stats', null, rows.map(([a, b]) => el('li', null, el('span', { text: a }), el('b', { text: String(b) })))), st.next ? el('p.en-next', { text: st.next }) : '', st.nextDiff ? el('p.en-next', { text: tr`${st.nextDiff} 난이도가 열렸다. 적이 강해지고 전리품이 좋아진다.` }) : '', go)); s.key = c => { if (c === 'Enter') go.click(); }; requestAnimationFrame(follow); });
  }
  return { classSelect, dialog, talents, death, ending };
}
