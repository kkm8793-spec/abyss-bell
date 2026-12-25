// 그림 불러오기. 디코딩을 화면 스레드 밖에서 끝내(createImageBitmap) 불러오는 동안 끊기지 않게 한다. 못 하는 브라우저는 예전 방식으로
import * as T from 'three';
let ok = typeof createImageBitmap === 'function';
/** url → Texture. o: { srgb, aniso, wrap(반복), flipY, setup(t) } */
export async function loadTex(url, { srgb = false, aniso = 4, wrap = false, flipY = false, setup } = {}) {
  let t; if (ok) try {
    const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const b = await createImageBitmap(await r.blob(), { imageOrientation: flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t = new T.Texture(b); t.flipY = false; t.needsUpdate = true;
  } catch (e) { if (/^\d{3} /.test(e?.message)) throw e; if (e?.name !== 'TypeError' || !/fetch/i.test(e.message)) ok = false; /* 이 브라우저는 옵션을 모른다 */ }
  if (!t) { t = await new Promise((y, n) => new T.TextureLoader().load(url, y, undefined, n)); t.flipY = flipY; }
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; setup?.(t); return t;
}
