// 탑 순위의 계산과 온라인 연결. 화면은 ui-rank.js, 서버 쪽은 server/rank.sql
// key는 공개용 열쇠라 코드에 있어도 된다. 표에는 직접 닿을 수 없고 함수 셋만 부를 수 있다
import { box } from './portal.js';
import { tr } from './lang.js';
export const NET = { url: 'https://keuumdrslbnaiacrrfgj.supabase.co', key: 'sb_publishable_33zHOuZkv4ZBTcD6Pup6Bw_c90WlehB' }, NICK = 10;
/** Claude 안에서 열면 바깥 서버로 가는 길이 막혀 있다. 그때는 온라인 순위를 보이지 않는다 */
export const canNet = () => !!NET.url && typeof location !== 'undefined' && !/claude|anthropic/.test(location.hostname);

/** 층을 깬 시간. 소수 한 자리까지 줄을 세우므로 보이는 것도 같다: 28.4초, 2분 5.3초 */
export const lap = t => { const d = Math.round(t * 10); return !(d > 0) ? '' : d < 600 ? tr`${(d / 10).toFixed(1)}초` : tr`${Math.floor(d / 600)}분 ${(d % 600 / 10).toFixed(1)}초`; };
/** 순위: [{ rank, ...캐릭터 }]. 층과 시간이 모두 같으면 같은 순위다. 아직 오르지 않은 캐릭터는 rank 0으로 맨 뒤 */
export function ranking(slots) {
  const T = s => s.towerT > 0 ? s.towerT : Infinity, L = [...slots].sort((a, b) => (b.tower || 0) - (a.tower || 0) || (T(a) === T(b) ? 0 : T(a) - T(b)) || (b.level || 0) - (a.level || 0)); let r = 0;
  return L.map((s, i) => { if (!(s.tower > 0)) return { ...s, rank: 0 }; const p = L[i - 1]; if (!i || p.tower !== s.tower || T(p) !== T(s)) r = i + 1; return { ...s, rank: r }; });
}

// ── 닉네임과 온라인 ── 이 기기의 이름표: { id, secret, nick, on, sent }. nick은 이 기기에서 쓰는 닉네임, on은 기록을 온라인에 올리기로 했는가.
// secret을 아는 기기만 자기 기록을 고친다
const KEY = 'abyss-bell-rank'; let me = null, busy = null;
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const uuid = () => { const h = hex(16); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) & 3]}${h.slice(17, 20)}-${h.slice(20)}`; };
const good = m => m && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(m.id) && typeof m.secret === 'string' && m.secret.length >= 24 && m.secret.length <= 200;
/** 닉네임 다듬기: 보이지 않는 글자를 빼고 빈칸을 하나로. 쓸 수 없으면 ''. 서버도 같은 규칙으로 다시 본다 */
export const tidy = v => { const t = String(v ?? '').replace(/[\p{Cc}\p{Cf}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2028\u2029\u2800\u3164\ufe00-\ufe0f\uffa0]/gu, '').replace(/\s+/g, ' ').trim(); return [...t].length > NICK ? '' : t; };
export function whoami() { if (me) return me; try { const m = JSON.parse(box.getItem(KEY)); if (good(m)) me = { id: m.id, secret: m.secret, nick: tidy(m.nick), on: m.on === true, sent: String(m.sent || '') }; } catch { /* 못 읽으면 새로 */ } return me ||= { id: uuid(), secret: hex(24), nick: '', on: false, sent: '' }; }
function keep(o) { Object.assign(whoami(), o); try { box.setItem(KEY, JSON.stringify(me)); } catch { /* 저장 불가 환경 */ } }
/** 닉네임을 이 기기에 적는다. 온라인에 올리고 있으면 submit으로 서버에도 바꾼다 */
export function setNick(v) { const t = tidy(v); if (t) keep({ nick: t }); return t; }
/** 다른 기기에서 옮겨 온 이름표. 이 기기에서 이미 온라인에 올리고 있으면 그대로 두고, 닉네임은 이 기기의 것이 먼저다 */
export function adopt(m) { if (!good(m) || whoami().on || !(tidy(m.nick) || m.on)) return false; me = { id: m.id, secret: m.secret, nick: whoami().nick || tidy(m.nick), on: m.on === true, sent: '' }; keep({}); return true; }

/** 서버 함수 부르기. 실패하면 code가 달린 오류: net(연결), nick, slow, secret, full, rows, gone(이미 지움), 그 밖에는 bad */
async function call(fn, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try {
    const r = await fetch(`${NET.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: NET.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }), d = await r.json().catch(() => null);
    if (r.ok) return d; throw Object.assign(new Error(d?.message || r.status), { code: ['nick', 'slow', 'secret', 'full', 'rows', 'gone'].includes(d?.message) ? d.message : r.status >= 500 || r.status === 429 ? 'net' : 'bad' });
  } catch (e) { throw e.code && typeof e.code === 'string' ? e : Object.assign(new Error(e.message), { code: 'net' }); } finally { clearTimeout(t); }
}
/** 직업마다 가장 좋은 기록 하나씩 */
export function records(slots) { const seen = new Set(), out = []; for (const s of ranking(slots)) { if (!s.rank || seen.has(s.cls)) continue; seen.add(s.cls); const ms = Math.round(s.towerT * 1000); out.push({ cls: s.cls, level: Math.min(200, Math.max(1, Math.round(s.level) || 1)), floor: Math.min(9999, Math.round(s.tower)), ms: ms >= 100 && ms <= 35999000 ? ms : null }); } return out; }
const int = v => Number.isFinite(+v) ? Math.round(+v) : 0;
/** 서버에서 온 줄은 남이 쓴 글이다: 모양을 맞추고, 화면에는 글자로만 넣는다 */
const row = r => ({ rank: int(r?.rank), nick: String(r?.nick ?? '').slice(0, 20), cls: String(r?.cls ?? ''), level: int(r?.level), tower: int(r?.floor), towerT: int(r?.ms) / 1000, me: r?.me === true });
export async function top() { const d = await call('tower_top', { p_player: whoami().on ? whoami().id : null }); return { total: int(d?.total), rows: (Array.isArray(d?.rows) ? d.rows : []).map(row), mine: (Array.isArray(d?.mine) ? d.mine : []).map(row) }; }
/** 올리기와 지우기는 하나씩 차례로. 겹치면 지운 기록이 되살아날 수 있다 */
let line = Promise.resolve(); const queue = fn => { const p = line.then(fn, fn); line = p.catch(() => {}); return p; }, nap = t => new Promise(r => setTimeout(r, t));
/** nick이 null이면 서버에 있는 이름을 그대로 둔다. 그동안 이름표가 바뀌었으면 아무것도 적지 않는다 */
export const submit = (nick, slots) => queue(async () => {
  const L = records(slots), m = whoami(), body = { p_player: m.id, p_secret: m.secret, p_nick: nick, p_rows: L }; let d; if (nick === null && !m.on) return null;
  try { d = await call('tower_submit', body); } catch (e) { if (e.code === 'gone' && me === m) keep({ on: false, sent: '' }); if (e.code !== 'slow') throw e; await nap(1300); d = await call('tower_submit', body); }
  if (typeof d?.nick !== 'string') throw Object.assign(new Error('empty'), { code: 'bad' }); if (me === m) keep({ nick: tidy(d.nick) || m.nick, on: true, sent: JSON.stringify(L) }); return d;
});
/** 온라인에 올리기로 한 뒤로는 새 기록이 저절로 올라간다. 달라진 것이 없으면 아무것도 하지 않고, 실패하면 다음에 다시 한다 */
export function sync(slots) { if (busy) return busy; if (!canNet() || !whoami().on || JSON.stringify(records(slots)) === me.sent) return Promise.resolve(false); return busy = submit(null, slots).then(Boolean, () => false).finally(() => { busy = null; }); }
/** 서버에서 내 기록을 모두 지운다. 닉네임은 이 기기에 남고, 다시 올리기 전에는 올라가지 않는다 */
export const forget = () => queue(async () => {
  const m = whoami(), ok = await call('tower_forget', { p_player: m.id, p_secret: m.secret }); if (ok !== true && (await top()).mine.length) throw Object.assign(new Error('left'), { code: 'secret' }); /* false라도 이미 없으면 지운 것 */
  me = { id: uuid(), secret: hex(24), nick: m.nick, on: false, sent: '' }; keep({});
});
