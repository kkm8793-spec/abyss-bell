// 무한의 탑 순위표 화면. 내 캐릭터끼리, 그리고 온라인. 계산과 연결은 rank.js
import { tr } from './lang.js';
import { CLASSES } from './data.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { snd } from './ui-sheets.js';
import { WHY, why } from './ui-nick.js';
import { canNet, forget, lap, ranking, submit, sync, top, whoami } from './rank.js';

/** 한 줄. name이 있으면 온라인(사람 이름), 없으면 직업 이름 */
const line = (x, mine) => { const K = CLASSES[x.cls]; if (!K) return ''; const t = lap(x.towerT), n = x.nick || K.name; return el('li' + (x.rank ? '' : '.no') + (mine ? '.me' : ''), { style: { '--ac': K.color }, 'aria-label': x.rank ? tr`${x.rank}위, ${n}, ${x.tower}층${t ? `, ${t}` : ''}` : tr`${n}, 아직 기록 없음` }, el('b.rk-r' + (x.rank > 99 ? '.far' : ''), { text: x.rank || '' }), el('span.rk-i', { svg: svg('demon_' + x.cls) }), el('span.rk-t', null, el('b', { text: n }), el('small', { text: x.nick ? tr`${K.name}, 레벨 ${x.level}` : tr`레벨 ${x.level}` })), el('span.rk-f', null, el('b', { text: x.rank ? tr`${x.tower}층` : tr('아직') }), t && x.rank ? el('small', { text: t }) : '')); };

// ── 첫 화면의 랭킹 ── 위에서 다섯까지(폰에서는 셋). 지난번에 본 것을 먼저 보이고 새로 받아 바꾼다
const SEEN = 'abyss-top', seen = () => { try { const d = JSON.parse(localStorage.getItem(SEEN)); return Array.isArray(d?.rows) ? d : null; } catch { return null; } };
/** open: 눌렀을 때. 전체 랭킹을 연다 */
export function titleRank(slots, open) {
  const more = el('span.tr-m', { text: tr('모두 보기') }), list = el('span.tr-l'), b = el('button.tr-box', { 'aria-label': tr('무한의 탑 랭킹, 모두 보기'), tap: open }, el('span.tr-h', null, el('span.tr-c', { svg: svg('tower') }), el('b', { text: tr('무한의 탑 랭킹') }), more), list);
  const fill = rows => { const L = rows.filter(x => CLASSES[x.cls] && x.rank > 0).slice(0, 5); list.replaceChildren(...(L.length ? L.map(x => el('span.tr-r' + (x.me ? '.me' : '') + (x.rank < 4 ? '.r' + x.rank : ''), { style: { '--ac': CLASSES[x.cls].color } }, el('b', { text: x.rank }), el('span.tr-i', { svg: svg('demon_' + x.cls) }), el('span.tr-n', { text: x.nick || CLASSES[x.cls].name }), el('span.tr-t', { text: lap(x.towerT) }), el('span.tr-f', { text: tr`${x.tower}층` }))) : [el('span.tr-0', { text: tr('아직 기록이 없어요. 첫 1위에 도전해 보세요') })])); };
  const mine = () => fill(ranking(slots)); if (!canNet()) { mine(); return b; } const old = seen(); old ? fill(old.rows) : list.append(el('span.tr-0', { text: tr('불러오는 중') }));
  (async () => { await Promise.race([sync(slots), new Promise(ok => setTimeout(ok, 2500))]); const d = await top(); fill(d.rows); if (d.mine[0]) more.textContent = tr`내 순위 ${d.mine[0].rank}위`; try { localStorage.setItem(SEEN, JSON.stringify({ rows: d.rows.slice(0, 5) })); } catch { /* 저장 불가 */ } })().catch(() => { if (!old) mine(); }); return b;
}

export function createRank(sheets, nick) {
  /** mine: 지금 하고 있는(또는 고른) 캐릭터의 칸. net: 온라인부터 보인다. done: 닫힌 뒤 */
  function rank(slots = [], mine, { net, done: shut } = {}) {
    const o = sheets.find('rank'); if (o) return o.close(); snd('open'); const s = sheets.open('rank', { title: tr('무한의 탑 랭킹'), cls: 'rank', onClose: shut }), L = ranking(slots.filter(x => CLASSES[x.cls])), done = L.some(x => x.rank), box = el('div.rk-x'); let tab = net && canNet() ? 1 : 0, turn = 0; const nap = t => new Promise(r => setTimeout(r, t));
    const note = t => el('p.note.rk-n', { text: t }), /** 맨 위 띠: 닉네임, 한 줄 글, 단추 */
      bar = (t, b, f) => el('div.rk-me', null, el('p', null, whoami().nick ? el('b', { text: whoami().nick }) : '', t), b ? el('button.plaque.iron.small', { tap: () => { snd('click'); f(); } }, b) : ''), rename = async () => { const at = turn; await nick({ slots }); if (!s.closed && at === turn) tab ? online() : local(); }, nickT = () => whoami().nick ? tr('닉네임 바꾸기') : tr('닉네임 정하기'),
      local = () => box.replaceChildren(bar(whoami().nick ? tr`내 캐릭터 ${L.length}명` : tr('아직 닉네임이 없어요'), nickT(), rename), note(done ? tr('같은 층이면 그 층을 더 빨리 깬 쪽이 위예요.') : tr('아직 탑에 오른 캐릭터가 없어요. 한 층을 넘으면 여기에 올라와요.')), el('ol.rk', null, L.map(x => line(x, x.slot === mine))));
    if (canNet()) { const T = [tr('내 캐릭터'), tr('온라인')].map((t, i) => el('button', { role: 'tab', tap: () => { if (tab !== i) { tab = i; snd('click'); show(); } } }, t)), show = () => { turn++; T.forEach((b, i) => { b.classList.toggle('on', i === tab); b.setAttribute('aria-selected', String(i === tab)); }); tab ? online() : local(); }; s.body.append(el('div.rk-tabs', { role: 'tablist' }, T), box); show(); } else { s.body.append(box); local(); }

    /** 온라인: 먼저 올리지 못한 내 기록을 올리고, 위에서 100명을 받아 온다 */
    async function online() {
      const my = ++turn, live = () => my === turn && !s.closed; box.replaceChildren(note(tr('불러오는 중'))); let late = false; await Promise.race([sync(slots).then(ok => { if (ok && late && live()) online(); }), nap(2500)]); late = true; if (!live()) return; let d; try { d = await top(); } catch { if (live()) box.replaceChildren(note(tr('순위를 불러오지 못했어요. 인터넷을 확인해 주세요.')), el('button.plaque.iron.wide', { tap: () => { snd('click'); online(); } }, tr('다시 불러오기'))); return; } if (!live()) return;
      const M = whoami(), best = d.mine[0], out = best && !d.rows.some(x => x.me && x.rank === best.rank);
      const head = M.on ? bar(best ? tr`기록 ${d.total.toLocaleString('ko-KR')}개 가운데 ${best.rank}위` : tr('아직 올린 기록이 없어요'), nickT(), rename) : !done ? bar(tr('탑을 한 층 넘으면 기록을 올릴 수 있어요.')) : !M.nick ? bar(tr('닉네임을 정하면 내 기록도 올릴 수 있어요.'), nickT(), rename) : bar(tr('올리면 닉네임과 직업, 레벨, 층, 시간이 누구에게나 보여요.'), tr('기록 올리기'), send);
      box.replaceChildren(head, say, d.rows.length ? el('ol.rk.net', null, d.rows.map(x => line(x, x.me)), out ? el('li.gap', { 'aria-hidden': 'true' }, '⋯') : '', out ? line(best, true) : '') : note(tr('아직 아무도 없어요. 첫 기록을 남겨 보세요.')), M.on ? eraser() : '');
    }
    const say = el('p.mv-m', { role: 'status' }), tell = (t, bad) => { say.textContent = t; say.classList.toggle('bad', !!bad); }; let busy = false;
    /** 처음 온라인에 올린다. 그 뒤로는 새 기록이 저절로 올라간다 */
    async function send() { if (busy) return; busy = true; tell(tr('올리는 중이에요')); try { await submit(whoami().nick, slots); snd('equip'); tell(''); if (!s.closed && tab) online(); } catch (e) { snd('close'); tell(why(e), true); } busy = false; }
    function eraser() {
      let sure = 0; const b = el('button.rk-del', { tap: async () => { if (busy) return; if (!sure) { sure = performance.now(); snd('click'); b.textContent = tr('정말 지울까요? 한 번 더 누르면 지워져요'); return; } if (performance.now() - sure < 500) return; busy = true; b.textContent = tr('지우는 중이에요'); try { await forget(); tell(''); if (!s.closed && tab) online(); } catch (e) { sure = 0; b.textContent = e?.code === 'secret' ? WHY.secret : tr('지우지 못했어요. 눌러서 다시 해 보세요.'); } busy = false; } }, tr('온라인에서 내 기록 지우기')); return b;
    }
  }
  return rank;
}
