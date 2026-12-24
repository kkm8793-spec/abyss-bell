// 저장 옮기기 코드: 저장을 줄여서 한 줄 글자로 만든다. ABYSS1.은 압축, ABYSS0.은 압축을 못 하는 브라우저
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** 푼 크기가 MAX를 넘으면 그만둔다(일부러 만든 코드가 폰의 메모리를 다 쓰지 못하게) */
const MAX = 3e6, pipe = async (u, T) => { const r = new Blob([u]).stream().pipeThrough(T).getReader(), L = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > MAX) { r.cancel().catch(() => {}); throw new Error('too big'); } L.push(value); } const o = new Uint8Array(n); n = 0; for (const x of L) { o.set(x, n); n += x.length; } return o; };
export async function encode(o) { const u = new TextEncoder().encode(JSON.stringify(o)); return typeof CompressionStream === 'function' ? 'ABYSS1.' + b64(await pipe(u, new CompressionStream('deflate'))) + '~' : 'ABYSS0.' + b64(u) + '~'; }
/** 잘못됐거나 일부가 빠진 코드는 null */
export async function decode(code) {
  if (String(code).length > MAX) return null; const m = /ABYSS([01])\.([A-Za-z0-9_-]+)/.exec(String(code).replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]+/g, '')); if (!m) return null; /* 끝은 ~: 뒤에 다른 글이 붙어도 거기까지만 읽는다 */
  try { let u = raw(m[2]); if (m[1] === '1') u = await pipe(u, new DecompressionStream('deflate')); const o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u)); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
