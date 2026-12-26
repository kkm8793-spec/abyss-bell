// 닉네임 정하기. 첫 화면, 처음 시작할 때, 순위표에서 연다. 온라인에 올리고 있으면 서버에도 바꾼다
import { tr } from './lang.js';
import { el } from './ui-dom.js';
import { snd } from './ui-sheets.js';
import { NICK, canNet, setNick, submit, tidy, whoami } from './rank.js';

export const WHY = { net: tr('연결하지 못했어요. 인터넷을 확인하고 다시 해 보세요.'), nick: tr`닉네임은 1자부터 ${NICK}자까지 쓸 수 있어요.`, slow: tr('너무 빨라요. 잠시 뒤에 다시 눌러 주세요.'), secret: tr('이 기기의 이름표가 서버와 맞지 않아요.'), full: tr('순위표가 가득 찼어요.') }, why = e => WHY[e?.code] || tr('올리지 못했어요. 잠시 뒤에 다시 해 보세요.');
export function createNick(sheets) {
  /** slots: 온라인에 함께 올릴 캐릭터. first: 처음 시작할 때(건너뛸 수 있다) → 정한 닉네임, 그만두면 null */
  function nick({ slots = [], first = false } = {}) {
    const o = sheets.find('nick'); if (o) return Promise.resolve(null); snd('open'); return new Promise(done => {
      let got = null, busy = false; const M = whoami(), s = sheets.open('nick', { title: M.nick ? tr('닉네임 바꾸기') : tr('닉네임 정하기'), cls: 'nick', onClose: () => done(got) }), say = el('p.mv-m', { role: 'status' }), tell = (t, bad) => { say.textContent = t; say.classList.toggle('bad', !!bad); };
      const inp = el('input.in', { type: 'text', maxlength: String(NICK * 2), 'aria-label': tr('닉네임'), placeholder: tr`닉네임 (${NICK}자까지)`, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' }); inp.value = M.nick;
      const go = async () => { if (busy || s.closed) return; const v = tidy(inp.value); if (!v) { snd('close'); return tell(WHY.nick, true); } if (whoami().on && canNet() && v !== whoami().nick) { busy = true; ok.disabled = true; tell(tr('바꾸는 중이에요')); try { await submit(v, slots); } catch (e) { busy = false; ok.disabled = false; snd('close'); return tell(why(e), true); } } else setNick(v); got = v; snd('equip'); if (!s.closed) s.close(true); }, ok = el('button.plaque.wax.wide', { tap: go }, M.nick ? tr('바꾸기') : tr('정하기'));
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); else if (e.key === 'Escape') s.close(); });
      s.body.append(el('div.rk-form', null, el('p', { text: tr('첫 화면과 가방의 능력치, 탑 순위에 나옵니다. 나중에 언제든 바꿀 수 있습니다.') }), inp, say, ok, first ? el('button.plaque.iron.wide', { tap: () => s.close() }, tr('나중에 정하기')) : '')); if (matchMedia('(pointer: fine)').matches) inp.focus();
    });
  }
  return nick;
}
