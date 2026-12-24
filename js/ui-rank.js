// 무한의 탑 순위표: 저장된 캐릭터를 최고 층으로 줄 세운다. 같은 층이면 그 층을 더 빨리 깬 쪽이 위
import { CLASSES } from './data.js';
import { el } from './ui-dom.js';
import { svg } from './ui-icons.js';
import { snd } from './ui-sheets.js';

/** 층을 깬 시간. 소수 한 자리까지 줄을 세우므로 보이는 것도 같다: 28.4초, 2분 5.3초 */
export const lap = t => { const d = Math.round(t * 10); return !(d > 0) ? '' : d < 600 ? `${(d / 10).toFixed(1)}초` : `${Math.floor(d / 600)}분 ${(d % 600 / 10).toFixed(1)}초`; };
/** 순위: [{ rank, ...캐릭터 }]. 층과 시간이 모두 같으면 같은 순위다. 아직 오르지 않은 캐릭터는 rank 0으로 맨 뒤 */
export function ranking(slots) {
  const T = s => s.towerT > 0 ? s.towerT : Infinity, L = [...slots].sort((a, b) => (b.tower || 0) - (a.tower || 0) || (T(a) === T(b) ? 0 : T(a) - T(b)) || (b.level || 0) - (a.level || 0)); let r = 0;
  return L.map((s, i) => { if (!(s.tower > 0)) return { ...s, rank: 0 }; const p = L[i - 1]; if (!i || p.tower !== s.tower || T(p) !== T(s)) r = i + 1; return { ...s, rank: r }; });
}

export function createRank(sheets) {
  /** mine: 지금 하고 있는(또는 고른) 캐릭터의 칸 */
  function rank(slots = [], mine) {
    const o = sheets.find('rank'); if (o) return o.close(); snd('open'); const s = sheets.open('rank', { title: '탑 순위', cls: 'rank' }), L = ranking(slots.filter(x => CLASSES[x.cls])), done = L.some(x => x.rank);
    s.body.append(el('p.note.rk-n', { text: done ? '같은 층이면 그 층을 더 빨리 깬 쪽이 위예요.' : '아직 탑에 오른 캐릭터가 없어요. 한 층을 넘으면 여기에 올라와요.' }), el('ol.rk', null, L.map(x => { const K = CLASSES[x.cls], t = lap(x.towerT); return el('li' + (x.rank ? '' : '.no') + (x.slot === mine ? '.me' : ''), { style: { '--ac': K.color }, 'aria-label': x.rank ? `${x.rank}위, ${K.name}, ${x.tower}층${t ? `, ${t}` : ''}` : `${K.name}, 아직 기록 없음` }, el('b.rk-r', { text: x.rank || '' }), el('span.rk-i', { svg: svg('demon_' + x.cls) }), el('span.rk-t', null, el('b', { text: K.name }), el('small', { text: `레벨 ${x.level}` })), el('span.rk-f', null, el('b', { text: x.rank ? `${x.tower}층` : '아직' }), t && x.rank ? el('small', { text: t }) : '')); })));
  }
  return rank;
}
