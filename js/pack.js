// 저장 옮기기 코드: 저장을 줄여서 한 줄 글자로 만든다. ABYSS1.은 압축, ABYSS0.은 압축을 못 하는 브라우저
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
export async function encode(o) { const u = new TextEncoder().encode(JSON.stringify(o)); return typeof CompressionStream === 'function' ? 'ABYSS1.' + b64(await pipe(u, new CompressionStream('deflate'))) : 'ABYSS0.' + b64(u); }
/** 잘못됐거나 일부가 빠진 코드는 null */
export async function decode(code) {
  const m = /ABYSS([01])\.([A-Za-z0-9_-]+)/.exec(String(code).replace(/\s+/g, '')); if (!m || m[2].length > 4e6) return null;
  try { let u = raw(m[2]); if (m[1] === '1') u = await pipe(u, new DecompressionStream('deflate')); const o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u)); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
