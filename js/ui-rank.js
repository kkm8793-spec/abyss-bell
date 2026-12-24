// 무한의 탑 순위표 화면. 내 캐릭터끼리, 그리고 온라인. 계산과 연결은 rank.js
import { CLASSES } from './data.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { snd } from './ui-sheets.js';
import { NICK, canNet, forget, lap, ranking, submit, sync, top, whoami } from './rank.js';

const WHY = { net: '연결하지 못했어요. 인터넷을 확인하고 다시 해 보세요.', nick: `이름은 1자부터 ${NICK}자까지 쓸 수 있어요.`, slow: '너무 빨라요. 잠시 뒤에 다시 눌러 주세요.', secret: '이 기기의 이름표가 서버와 맞지 않아요.', full: '순위표가 가득 찼어요.' }, why = e => WHY[e?.code] || '기록을 올리지 못했어요. 잠시 뒤에 다시 해 보세요.';
/** 한 줄. name이 있으면 온라인(사람 이름), 없으면 직업 이름 */
const line = (x, mine) => { const K = CLASSES[x.cls]; if (!K) return ''; const t = lap(x.towerT), n = x.nick || K.name; return el('li' + (x.rank ? '' : '.no') + (mine ? '.me' : ''), { style: { '--ac': K.color }, 'aria-label': x.rank ? `${x.rank}위, ${n}, ${x.tower}층${t ? `, ${t}` : ''}` : `${n}, 아직 기록 없음` }, el('b.rk-r' + (x.rank > 99 ? '.far' : ''), { text: x.rank || '' }), el('span.rk-i', { svg: svg('demon_' + x.cls) }), el('span.rk-t', null, el('b', { text: n }), el('small', { text: x.nick ? `${K.name}, 레벨 ${x.level}` : `레벨 ${x.level}` })), el('span.rk-f', null, el('b', { text: x.rank ? `${x.tower}층` : '아직' }), t && x.rank ? el('small', { text: t }) : '')); };

export function createRank(sheets) {
  /** mine: 지금 하고 있는(또는 고른) 캐릭터의 칸 */
  function rank(slots = [], mine) {
    const o = sheets.find('rank'); if (o) return o.close(); snd('open'); const s = sheets.open('rank', { title: '탑 순위', cls: 'rank' }), L = ranking(slots.filter(x => CLASSES[x.cls])), done = L.some(x => x.rank), box = el('div.rk-x'); let tab = 0, turn = 0, view = ''; const nap = t => new Promise(r => setTimeout(r, t));
    const note = t => el('p.note.rk-n', { text: t }), local = () => box.replaceChildren(note(done ? '같은 층이면 그 층을 더 빨리 깬 쪽이 위예요.' : '아직 탑에 오른 캐릭터가 없어요. 한 층을 넘으면 여기에 올라와요.'), el('ol.rk', null, L.map(x => line(x, x.slot === mine))));
    if (canNet()) { const T = ['내 캐릭터', '온라인'].map((t, i) => el('button', { role: 'tab', tap: () => { if (tab !== i) { tab = i; snd('click'); show(); } } }, t)), show = () => { turn++; T.forEach((b, i) => { b.classList.toggle('on', i === tab); b.setAttribute('aria-selected', String(i === tab)); }); tab ? online() : local(); }; s.body.append(el('div.rk-tabs', { role: 'tablist' }, T), box); show(); } else { s.body.append(box); local(); }

    /** 온라인: 먼저 올리지 못한 내 기록을 올리고, 위에서 100명을 받아 온다 */
    async function online() {
      const my = ++turn, live = () => my === turn && !s.closed; view = 'list'; box.replaceChildren(note('불러오는 중')); let late = false; await Promise.race([sync(slots).then(ok => { if (ok && late && live()) online(); }), nap(2500)]); late = true; if (!live()) return; let d; try { d = await top(); } catch { if (live()) box.replaceChildren(note('순위를 불러오지 못했어요. 인터넷을 확인해 주세요.'), el('button.plaque.iron.wide', { tap: () => { snd('click'); online(); } }, '다시 불러오기')); return; } if (!live()) return;
      const M = whoami(), best = d.mine[0], out = best && !d.rows.some(x => x.me && x.rank === best.rank);
      box.replaceChildren(el('div.rk-me', null, el('p', null, M.nick ? el('b', { text: M.nick }) : '', M.nick ? best ? `기록 ${d.total.toLocaleString('ko-KR')}개 가운데 ${best.rank}위` : '아직 올린 기록이 없어요' : done ? '이름을 정하면 내 기록도 올라가요.' : '탑을 한 층 넘으면 기록을 올릴 수 있어요.'), done || M.nick ? el('button.plaque.iron.small', { tap: () => { snd('click'); form(); } }, M.nick ? '이름 바꾸기' : '이름 정하기') : ''), d.rows.length ? el('ol.rk.net', null, d.rows.map(x => line(x, x.me)), out ? el('li.gap', { 'aria-hidden': 'true' }, '⋯') : '', out ? line(best, true) : '') : note('아직 아무도 없어요. 첫 기록을 남겨 보세요.'));
    }
    function form() {
      turn++; view = 'form'; const M = whoami(); let busy = false, sure = false; const inp = el('input.in', { type: 'text', maxlength: String(NICK), 'aria-label': '순위표에 쓸 이름', placeholder: `이름 (${NICK}자까지)`, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' }), say = el('p.mv-m', { role: 'status' }), tell = t => { say.textContent = t; say.classList.add('bad'); }; inp.value = M.nick;
      const go = async () => { if (busy) return; const v = inp.value.trim().replace(/\s+/g, ' '), my = turn; if (!v || [...v].length > NICK) { snd('close'); return tell(WHY.nick); } busy = true; ok.disabled = true; say.classList.remove('bad'); say.textContent = '올리는 중이에요'; try { await submit(v, slots); snd('equip'); if (!s.closed && tab && (my === turn || view === 'list')) online(); } catch (e) { if (my !== turn) return; busy = false; ok.disabled = false; snd('close'); tell(why(e)); } }, ok = el('button.plaque.wax.wide', { tap: go }, M.nick ? '바꾸기' : '올리기');
      const del = M.nick ? el('button.rk-del', { tap: async () => { if (busy) return; if (!sure) { sure = performance.now(); snd('click'); del.textContent = '정말 지울까요? 한 번 더 누르면 지워져요'; return; } if (performance.now() - sure < 500) return; const my = turn; busy = true; ok.disabled = true; say.classList.remove('bad'); say.textContent = '지우는 중이에요'; try { await forget(); if (my === turn && !s.closed) online(); } catch (e) { busy = false; ok.disabled = false; tell(e?.code === 'secret' ? WHY.secret : '지우지 못했어요. 인터넷을 확인하고 다시 해 보세요.'); } } }, '온라인에서 내 기록 지우기') : '';
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); else if (e.key === 'Escape') online(); }); box.replaceChildren(el('div.rk-form', null, el('p', { text: '이름과 직업, 레벨, 층, 시간이 누구에게나 보입니다. 본명이나 전화번호는 쓰지 마세요.' }), inp, say, ok, el('button.plaque.iron.wide', { tap: () => { snd('click'); online(); } }, '돌아가기'), del)); if (matchMedia('(pointer: fine)').matches) inp.focus();
    }
  }
  return rank;
}
