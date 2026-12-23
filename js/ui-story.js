// 흐름 화면: 직업 선택, 대화, 악마의 거래(레벨업), 삼킴의 선택, 죽음, 결말
import { G } from './core.js';
import { CLASSES, FOES, MAX_LEVEL } from './data.js';
import { ENDING, NPC, PACTS, TAINT } from './story.js';
import { REDUCED, el, tap } from './ui-dom.js';
import { SPEAK, attackIcon, svg } from './ui-icons.js';
import { talentIcon } from './ui-menus.js';
import { setClass } from './ui-controls.js';
import { snd } from './ui-sheets.js';
import { demonOf, say, taintMeter, taintNow, voice } from './ui-voice.js';
import { DEMON_SOUL } from './ui-icons-demon.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
export function createStory(sheets) {
  // ── 직업 선택 ──
  function classSelect(onPreview) {
    return new Promise(ok => {
      const ids = Object.keys(CLASSES); let i = 0, sk = 0, done = false; const s = sheets.open('select', { cls: 'select', label: '직업 선택', bare: true, sticky: true, noscroll: true });
      const name = el('h2'), tag = el('p.k-tag'), diff = el('div.k-diff'), desc = el('p.k-desc'), icons = el('div.k-sk'), sd = el('div.k-sd'), marks = el('div.k-marks'), devil = el('div.k-devil'), go = el('button.plaque.wax.wide', { tap: () => { if (done) return; done = true; snd('click'); s.close(true); ok(ids[i]); } });
      const show = d => {
        i = (i + d + ids.length) % ids.length; const id = ids[i], C = CLASSES[id]; setClass(id); const D = demonOf(id); devil.replaceChildren(say(D, D.pick, { name: `${D.name}, ${D.title}` })); if (d) { sk = 0; snd('click'); } name.textContent = C.name; tag.textContent = C.tag.replaceAll(' · ', ', '); desc.textContent = C.desc; go.textContent = `${C.name}로 시작`; diff.replaceChildren(el('span', { text: '난이도' }), ...[1, 2, 3].map(n => el('i' + (n <= C.diff ? '.on' : ''), { svg: svg('flame') }))); diff.setAttribute('aria-label', `난이도 3 가운데 ${C.diff}`);
        marks.replaceChildren(el('button.k-ar', { 'aria-label': '이전 직업', tap: () => show(-1) }, el('span', { svg: svg('left') })), ...ids.map((x, n) => el('button.k-m' + (n === i ? '.on' : ''), { 'aria-label': CLASSES[x].name, 'aria-pressed': String(n === i), style: { '--ac': CLASSES[x].color }, tap: () => { if (n !== i) show(n - i); } }, el('span', { svg: svg(attackIcon(x)) }))), el('button.k-ar', { 'aria-label': '다음 직업', tap: () => show(1) }, el('span', { svg: svg('right') }))); skill(); onPreview?.(id);
      };
      const skill = () => { const C = CLASSES[ids[i]]; icons.replaceChildren(...C.skills.map((q, n) => el('button.k-s' + (n === sk ? '.on' : '') + (q.ult ? '.ult' : ''), { 'aria-label': q.name, 'aria-pressed': String(n === sk), tap: () => { sk = n; snd('click'); skill(); } }, el('span', { svg: svg(q.icon) })))); const q = C.skills[sk]; sd.replaceChildren(el('b', { text: q.name }), el('small', { text: sk === 0 ? '기본 공격' : q.ult ? `궁극기, 대기 ${q.cd}초` : `${C.res} ${q.cost}, 대기 ${q.cd}초` }), el('p', { text: q.desc })); };
      s.body.append(el('h1.k-h', { text: '누가 삼켰는가' }), devil, el('div.k-swipe'), marks, el('div.k-panel', null, el('div.k-top', null, el('div', null, name, tag), diff), desc, icons, sd, go));
      let sx = null; s.el.addEventListener('pointerdown', e => { sx = e.clientX; }); s.el.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 50) show(e.clientX < sx ? 1 : -1); sx = null; }); s.el.addEventListener('pointercancel', () => { sx = null; });
      s.key = c => { if (c === 'ArrowLeft' || c === 'KeyA') show(-1); else if (c === 'ArrowRight' || c === 'KeyD') show(1); else if (c === 'Enter') go.click(); }; show(0);
    });
  }
  // ── 대화 ──
  function dialog(lines) {
    if (!lines?.length) return Promise.resolve(); return new Promise(ok => {
      const s = sheets.open('talk', { cls: 'talk', label: '대화', bare: true, sticky: true, noscroll: true }), who = el('b'), face = el('span.d-face'), text = el('p.d-text'), more = el('i.d-more'), box = el('div.d-box', null, face, el('div.d-plate', null, who), text, more), skip = el('button.d-skip', { tap: () => end() }, '건너뛰기'); s.body.append(box, lines.length > 1 ? skip : ''); let n = -1, k = 0, full = '', timer = 0, over = false, dark = false;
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
      const s = sheets.open('talent', { cls: 'talent', label: '특성 고르기', bare: true, sticky: true, noscroll: true }); let sel = null, over = false; const t0 = performance.now(), take = () => { if (!sel || over) return; over = true; cards[offer.indexOf(sel)].classList.add('taken'); setTimeout(() => { s.close(true); ok(sel); }, REDUCED ? 0 : 340); }, btn = el('button.plaque.wax.wide', { disabled: true, tap: take }, '하나를 고르세요');
      const cards = offer.map(t => { const own = h?.talents?.[t.id] || 0, sk = t.skill ? CLASSES[cls].skills[t.skill].name : t.max > 1 ? `공통, ${own + 1}단계` : '공통'; return el('button.card', { 'aria-label': `${t.name}. ${t.desc}`, tap: () => { if (performance.now() - t0 < 450 || over) return; if (sel === t) return take(); sel = t; snd('click'); cards.forEach((c, i) => { c.classList.toggle('on', offer[i] === t); c.classList.toggle('dimmed', offer[i] !== t); }); btn.disabled = false; btn.textContent = `${t.name}, 받아들인다`; } }, el('span.cd-ic' + (t.skill ? '' : '.com'), { svg: svg(talentIcon(cls, t)) }), el('div.cd-t', null, el('b', { text: t.name }), el('small', { text: sk }), el('p', { text: t.desc }))); });
      const D = demonOf(cls), lv = h?.level || 2, line = D.level[Math.max(0, Math.min(D.level.length - 1, Math.floor((lv - 2) * D.level.length / (MAX_LEVEL - 1))))]; s.el.style.setProperty('--ac', D.color); s.body.append(el('div.tl-head', null, el('span.sigil', { svg: svg(D.icon) }), el('small', { text: `레벨 ${lv}` }), el('h2', { text: `${D.name}의 거래` }), el('p', null, voice(line))), el('div.cards', null, cards), btn); s.key = c => { const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[c]; if (n !== undefined) cards[n]?.click(); else if (c === 'Enter') take(); };
    });
  }
  // ── 삼킬 것인가, 태울 것인가 ──
  /** 쓰러진 보스 속 악마를 어떻게 끝낼지 고른다. 한 번 눌러 고르고 다시 눌러 정한다 → 'eat' | 'burn' */
  function devour({ key, cls } = {}) {
    const P = PACTS[key]; if (!P) return Promise.resolve('burn'); const D = demonOf(cls), own = G.hero?.pacts?.[key] || {}, now = taintNow(), to = own.eat ? now : Math.min(3, now + P.eat.taint); /* 같은 악마를 다시 삼키면 타락은 더 쌓이지 않는다(pact.js의 taintOf) */ snd('heart');
    return new Promise(ok => {
      const s = sheets.open('devour', { cls: 'devour', label: `${P.what}, 삼킬지 태울지 고르기`, bare: true, sticky: true, noscroll: true }), t0 = performance.now(); s.el.style.setProperty('--ac', D.color); let sel = null, over = false;
      const go = () => { if (!sel || over) return; over = true; snd('heart'); s.el.classList.add('done'); setTimeout(() => { s.close(true); ok(sel); }, REDUCED ? 0 : 760); };
      const pick = k => { if (over || performance.now() - t0 < 500) return; if (sel === k) return go(); sel = k; snd('click'); s.el.dataset.sel = k; for (const x of ['eat', 'burn']) { path[x].classList.toggle('on', x === k); path[x].classList.toggle('dimmed', x !== k); path[x].setAttribute('aria-pressed', String(x === k)); } btn.disabled = false; btn.classList.toggle('wax', k === 'eat'); btn.textContent = k === 'eat' ? '삼킨다' : '태운다'; };
      const stack = n => n >= 3 ? el('small', { text: '이미 세 겹이다' }) : n ? el('small', { text: `지금 ${n}겹, 고르면 ${n + 1}겹` }) : '';
      const side = (k, verb, cost, meter) => el('button.dv-p.' + k, { 'aria-pressed': 'false', 'aria-label': `${verb}. ${P[k].name}. ${P[k].desc} ${cost}`, tap: () => pick(k) }, el('span.dv-v', null, el('span', { svg: svg(k) }), el('b', { text: verb })), el('span.dv-t', null, el('strong', { text: P[k].name }), stack(own[k] || 0), el('span', { text: P[k].desc }), el('span.dv-c', null, el('em', { text: '대가' }), cost), meter));
      const path = { eat: side('eat', '삼킨다', to > now ? '타락이 쌓인다. 모습이 악마를 닮아 간다.' : now >= 3 ? '타락은 이미 끝까지 찼다.' : '타락은 전에 삼킨 만큼 그대로다.', taintMeter(now, to)), burn: side('burn', '태운다', '악마의 힘은 포기한다. 타락은 쌓이지 않는다.', taintMeter(now)) }, btn = el('button.plaque.wax.wide', { disabled: true, tap: go }, '하나를 고르세요');
      s.body.append(el('div.dv-head', null, el('h2', { text: P.what }), el('p', { text: '아직 죽지 않았다. 어떻게 끝낼까.' })), say(D, D.devour[key]), el('div.dv-w', null, path.eat, el('span.dv-soul', { svg: svg(DEMON_SOUL[key] || 'demon_soul') }), path.burn), btn);
      s.key = c => { if (['ArrowUp', 'ArrowLeft', 'KeyA', 'KeyW', 'Digit1'].includes(c)) { if (sel !== 'eat') pick('eat'); } else if (['ArrowDown', 'ArrowRight', 'KeyD', 'KeyS', 'Digit2'].includes(c)) { if (sel !== 'burn') pick('burn'); } else if (c === 'Enter' || c === 'Space') go(); };
    });
  }
  // ── 죽음 ──
  function death({ by, gold } = {}) {
    return new Promise(ok => { const s = sheets.open('death', { cls: 'death', label: '쓰러짐', bare: true, sticky: true, noscroll: true }), D = demonOf(); let over = false; const go = () => { if (over) return; over = true; snd('click'); s.close(true); ok('retry'); }; s.el.style.setProperty('--ac', D.color); s.body.append(el('h2', { text: '쓰러졌다' }), el('p', { text: `${by || '어둠'}에게 당했다.` }), gold > 0 ? el('p.dt-g', { text: `금 ${Math.round(gold).toLocaleString('ko-KR')}을 흘렸다.` }) : '', el('div.dt-say', null, el('span.sigil', { svg: svg(D.icon) }), el('b', { text: D.name }), el('p', null, voice(D.dead[Math.floor(Math.random() * D.dead.length)]))), el('button.plaque.wax', { tap: go }, '다시 일어선다')); s.key = c => { if (c === 'Enter' && performance.now() - s.at > 900) go(); }; });
  }
  // ── 결말 ──
  async function ending(lines, st = {}) {
    const s = sheets.open('ending', { cls: 'ending' + (lines?.includes(ENDING.burn[0]) ? ' ash' : ''), label: '결말', bare: true, sticky: true }), box = el('div.en-lines'); s.body.append(box); let fast = false; tap(s.el.firstChild, () => { fast = true; }); tap(box, () => { fast = true; }); const hold = async ms => { const t = performance.now(); while (performance.now() - t < ms && !fast) await wait(40); fast = false; };
    for (const l of lines || []) { box.append(el('p', { text: l })); await hold(REDUCED ? 700 : 2600); } const T = st.time || 0, rows = [['직업', st.cls], ['레벨', st.level], ['난이도', st.diff], ['쓰러뜨린 적', st.kills !== undefined ? Number(st.kills || 0).toLocaleString('ko-KR') : undefined], ['타락', G.hero?.taint === undefined ? undefined : TAINT[taintNow()]], ['죽은 횟수', st.deaths], ['걸린 시간', st.time !== undefined ? (T >= 3600 ? Math.floor(T / 3600) + '시간 ' : '') + Math.floor(T % 3600 / 60) + '분' : undefined]].filter(r => r[1] !== undefined && r[1] !== null);
    return new Promise(ok => { const go = el('button.plaque.wax.wide', { tap: () => { snd('click'); s.close(true); ok(); } }, '야영지로 돌아가기'); s.body.append(el('div.en-end', null, el('h2', { text: '제1장을 마쳤다' }), el('ul.stats', null, rows.map(([a, b]) => el('li', null, el('span', { text: a }), el('b', { text: String(b) })))), st.nextDiff ? el('p.en-next', { text: `${st.nextDiff} 난이도가 열렸다. 적이 강해지고 전리품이 좋아진다.` }) : '', go)); s.key = c => { if (c === 'Enter') go.click(); }; requestAnimationFrame(() => s.body.scrollTo?.({ top: 1e5, behavior: 'smooth' })); });
  }
  return { classSelect, dialog, talents, devour, death, ending };
}
