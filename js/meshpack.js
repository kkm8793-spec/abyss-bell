// 묶은 모델(mdl/<이름>.mpk) 읽기와 거리별 모양 고르기. 파일은 tools/pack_mesh.mjs가 만든다.
// 파일: 'MPK1', 정점 수, 색인 수, 최소xyz·범위 f32×6, 단계 수, 단계마다 [시작, 개수, 오차 f32], 흐름 수, 흐름마다 [폭, 바이트], 색인 바이트, 이어서 meshopt로 압축한 흐름들과 색인
import * as T from 'three';
import { MeshoptDecoder as D } from '../lib/meshopt.js';
/** → { nv, pos(f32×3), st: [위치 u16×4, 노멀 i8×4, uv u16×2, 뼈 u8×4, 무게 u8×4] 의 ArrayBuffer, ix(u16), lods } */
export async function loadPack(url) {
  const [r] = await Promise.all([fetch(url), D.ready]); if (!r.ok) throw new Error(r.status + ' ' + url); return unpack(await r.arrayBuffer());
}
export function unpack(buf) {
  const dv = new DataView(buf); let o = 0; const U = () => { const v = dv.getUint32(o, true); o += 4; return v; }, F = () => { const v = dv.getFloat32(o, true); o += 4; return v; }; if (U() !== 0x314B504D) throw new Error('모델 형식이 달라요');
  const nv = U(), ni = U(), mn = [F(), F(), F()], sz = [F(), F(), F()], lods = Array.from({ length: U() }, () => ({ s: U(), n: U(), e: F() })), sizes = Array.from({ length: U() }, () => [U(), U()]), nb = U();
  const st = sizes.map(([w, n]) => { const t = new Uint8Array(nv * w); D.decodeVertexBuffer(t, nv, w, new Uint8Array(buf, o, n)); o += n; return t.buffer; }), ix = new Uint16Array(ni); D.decodeIndexBuffer(new Uint8Array(ix.buffer), ni, 2, new Uint8Array(buf, o, nb));
  const q = new Uint16Array(st[0]), pos = new Float32Array(nv * 3), a = sz[0] / 65535, b = sz[1] / 65535, c = sz[2] / 65535; for (let i = 0, j = 0, k = 0; i < nv; i++, j += 4, k += 3) { pos[k] = mn[0] + q[j] * a; pos[k + 1] = mn[1] + q[j + 1] * b; pos[k + 2] = mn[2] + q[j + 2] * c; }
  return { nv, pos, st, ix, lods };
}
/** 스킨드 메시용 지오메트리. userData.lods에 단계가 들어 있고, 고르기 전에는 원본만 그린다 */
export function geometryOf(m) {
  const g = new T.BufferGeometry(), A = (n, C, i, w, norm) => g.setAttribute(n, new T.BufferAttribute(new C(m.st[i]), w, norm)); g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); A('normal', Int8Array, 1, 4, true); A('uv', Uint16Array, 2, 2, true); A('skinIndex', Uint8Array, 3, 4, false); A('skinWeight', Uint8Array, 4, 4, true);
  g.setIndex(new T.BufferAttribute(m.ix, 1)); g.userData.lods = m.lods; g.setDrawRange(0, m.lods[0].n); return g;
}
const use = (g, i) => { const l = g.userData.lods[i]; g.setDrawRange(l.s, l.n); };
/** 1m가 화면에서 몇 픽셀인지(거리 1 기준). gfx.js가 매 프레임 넣는다 */
export const view = { focal: 2200, bias: 1 };
/** 메시가 그려질 때 화면 크기에 맞는 단계를, 그림자에는 마지막 단계를 쓰게 한다. k: 모델 배율, mate: 같은 단계를 써야 하는 원본 메시(몸 위에 겹쳐 그리는 것), low: 늘 이 단계 */
export function lodMesh(mesh, { k = 1, mate = null, low = 0 } = {}) {
  const pick = cam => { const L = mesh.geometry.userData.lods; if (!L) return -1; if (mate) return mate.userData.lod ?? 0; if (low) return Math.min(low, L.length - 2); const c = mesh.boundingSphere.center, e = cam.matrixWorld.elements, px = view.focal / Math.max(.5, Math.hypot(c.x - e[12], c.y - e[13], c.z - e[14])) * k * view.bias; let i = L.length - 2; while (i > 0 && L[i].e * px > TOL[i]) i--; return i; };
  mesh.onBeforeRender = (r, s, cam) => { const i = pick(cam); if (i >= 0) use(mesh.geometry, mesh.userData.lod = i); };
  mesh.onBeforeShadow = () => { const L = mesh.geometry.userData.lods; if (L) use(mesh.geometry, L.length - 1); }; return mesh;
}
/** 단계마다 참아 줄 오차(픽셀). 오차에는 노멀·텍스처가 어긋난 정도도 섞여 있어 눈에 보이는 윤곽 오차보다 크게 잡힌다 */
const TOL = [0, 6.5, 3.6];
