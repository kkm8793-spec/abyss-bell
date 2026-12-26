// 저장 옮기기: 이 기기의 캐릭터를 코드로 내보내고, 다른 곳의 코드를 붙여 넣어 가져온다
import { tr } from './lang.js';
import { el } from './ui-dom.js';
import { snd } from './ui-sheets.js';

export function createMove(sheets) {
  /** out() → 코드, take(code) → { added, left, same } | null. 가져온 것이 있으면 true로 끝난다 */
  function move({ out, take, count = 0 }) {
    snd('open'); return new Promise(ok => {
      let changed = false, busy = false; const s = sheets.open('move', { title: tr('저장 옮기기'), cls: 'move', onClose: () => ok(changed) }), box = el('div.mv'), say = el('p.mv-m', { role: 'status' }); s.body.append(say, box); const tell = (t, bad) => { say.textContent = t; say.classList.toggle('bad', !!bad); };
      const area = (o = {}) => el('textarea.in', { rows: '4', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', 'data-scroll': '', ...o });
      const step = (h, p, ...k) => el('section', null, el('h3', { text: h }), el('p', { text: p }), ...k), inn = area({ 'aria-label': tr('가져올 코드'), placeholder: tr('여기에 코드를 붙여 넣으세요') });
      const copy = el('button.plaque.iron.wide', { tap: async () => { if (busy) return; busy = true; try { const code = await out(), t = area({ readonly: true, 'aria-label': tr('옮기기 코드') }); t.value = code; copy.nextElementSibling?.remove(); copy.after(t); try { await navigator.clipboard.writeText(code); tell(tr('코드를 복사했어요. 새 주소에서 붙여 넣으세요.')); } catch { t.focus(); t.select(); tell(tr('코드 칸의 글을 모두 복사하세요.')); } snd('click'); } catch (e) { console.warn(e); tell(tr('코드를 만들지 못했어요. 다시 눌러 주세요.'), true); } busy = false; } }, tr('코드 복사하기'));
      const load = el('button.plaque.wax.wide', { tap: async () => { if (busy) return; if (!inn.value.trim()) return tell(tr('먼저 코드를 붙여 넣으세요.'), true); busy = true; const r = await take(inn.value).catch(e => (console.warn(e), null)); busy = false; if (r === 'full') { snd('close'); return tell(tr('이 브라우저에 저장할 자리가 없어 가져오지 못했어요.'), true); } if (!r) { snd('close'); return tell(tr('코드가 잘못됐거나 일부가 빠졌어요. 다시 복사해 보세요.'), true); } if (r.added) { changed = true; inn.value = ''; snd('equip'); } tell(r.added ? tr`캐릭터 ${r.added}명을 가져왔어요.${r.left ? tr` 빈 칸이 없어 ${r.left}명은 남았어요.` : ''}` : r.left ? tr`빈 칸이 없어요. 캐릭터를 ${r.left}명 지운 뒤 다시 해 보세요.` : tr('모두 이미 있는 캐릭터예요.'), !r.added); } }, tr('가져오기'));
      box.append(count ? step(tr('여기서 내보내기'), tr`캐릭터 ${count}명을 코드 하나로 만듭니다. 여기 있는 캐릭터는 그대로 남습니다. 코드에는 닉네임과 온라인 순위 이름표도 들어 있으니 다른 사람에게 주지 마세요.`, copy) : '', step(tr('다른 곳에서 가져오기'), tr('빈 칸에 더해집니다. 지금 있는 캐릭터는 지워지지 않습니다.'), inn, load));
    });
  }
  return move;
}
