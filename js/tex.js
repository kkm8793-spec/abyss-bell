// 그림 불러오기. 디코딩을 화면 스레드 밖에서 끝내(createImageBitmap) 불러오는 동안 끊기지 않게 하고, 그래픽 메모리에 올린 뒤에는 풀어 둔 그림을 바로 버린다.
// 화면 컨텍스트를 잃었다 되찾으면 버린 그림을 다시 받아 올린다(대개 브라우저 캐시에서 나온다). 못 하는 브라우저는 예전 방식(TextureLoader)으로
import * as T from 'three';
let probe = null; const spent = new Map(); // 올리고 버린 텍스처 → 다시 받는 함수
/** 옵션을 받는 척만 하는 브라우저가 있다: 위아래가 다른 두 점짜리 그림으로 뒤집기가 되는지 한 번 확인한다 */
const works = () => probe ??= (async () => {
  if (typeof createImageBitmap !== 'function') return false; try {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = 1; c.height = 2; x.fillStyle = '#f00'; x.fillRect(0, 0, 1, 1); x.fillStyle = '#00f'; x.fillRect(0, 1, 1, 1);
    const png = await new Promise(r => c.toBlob(r)), b = await createImageBitmap(png, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); x.clearRect(0, 0, 1, 2); x.drawImage(b, 0, 0); b.close(); const p = x.getImageData(0, 0, 1, 2).data; return p[2] > 200 && p[0] < 60 && p[4] > 200;
  } catch { return false; }
})();
async function bitmap(url, flipY) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return createImageBitmap(await r.blob(), { imageOrientation: flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
/** url → Texture. o: { srgb, aniso, wrap(반복), flipY } */
export async function loadTex(url, { srgb = false, aniso = 4, wrap = false, flipY = false } = {}) {
  let t = null; if (await works()) {
    const again = () => bitmap(url, flipY); t = new T.Texture(await again()); t.flipY = false; t.needsUpdate = true;
    t.onUpdate = () => { const b = t.image; if (!b?.close) return; b.close(); t.source.data = null; spent.set(t, again); }; t.addEventListener('dispose', () => { spent.delete(t); t.image?.close?.(); t.source.data = null; });
  } else { t = await new Promise((y, n) => new T.TextureLoader().load(url, y, undefined, n)); t.flipY = flipY; }
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
/** 컨텍스트를 되찾았다: 버린 그림을 모두 다시 받아 올린다 */
export async function reviveTextures() { await Promise.all([...spent].map(async ([t, again]) => { try { const b = await again(); if (!spent.has(t)) return b.close(); spent.delete(t); t.source.data = b; t.needsUpdate = true; } catch (e) { console.warn('그림을 다시 받지 못함', e); } })); }
