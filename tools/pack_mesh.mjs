// 조각 모델 묶기: SCP1(.bin)이나 DMN1을 거리별 단순 모양(LOD)과 함께 압축해 mdl/<이름>.mpk로 쓴다. 게임은 js/meshpack.js로 읽는다.
// 준비: npm i --no-save meshoptimizer three   쓰기: node tools/pack_mesh.mjs [이름…]  (없으면 mdl/*.bin 전부. .bin은 sculpt/build.py와 demon_build.py가 만드는 중간 파일이라 저장소에는 없다)
// 모양 단계: 0 원본 · 1 절반 이하(게임 화면의 영웅·보스) · 2 다섯에 하나(게임 화면의 적, 잔상) · 마지막 그림자 전용(자리만 맞으면 된다)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '../mdl/'); await Promise.all([S.ready, E.ready]);
const u8 = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), kb = n => (n / 1024).toFixed(0) + 'KB';
function read(name) {
  const b = fs.readFileSync(D + name + '.bin');
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), dv = new DataView(buf), magic = b.toString('latin1', 0, 4), nv = dv.getUint32(4, true), ni = dv.getUint32(8, true), box = Array.from({ length: 6 }, (_, i) => dv.getFloat32(12 + i * 4, true)); if (magic !== 'SCP1' && magic !== 'DMN1') throw new Error(name + ': 모르는 형식 ' + magic);
  let o = 36; const take = n => { const a = new Uint8Array(buf.slice(o, o + nv * n)); o += nv * n; return a; }, st = [8, 4, 4, 4, ...(magic === 'SCP1' ? [4] : [])].map(n => ({ n, a: take(n) })); return { nv, box, st, ix: new Uint32Array(new Uint16Array(buf.slice(o, o + ni * 2))), size: b.length };
}
function pack(name) {
  const m = read(name), { nv, box, st, ix } = m, q = new Uint16Array(st[0].a.buffer), n = new Int8Array(st[1].a.buffer), uv = new Uint16Array(st[2].a.buffer), p = new Float32Array(nv * 3), at = new Float32Array(nv * 5), tri = ix.length / 3;
  for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = box[k] + q[i * 4 + k] / 65535 * box[3 + k]; at[i * 5 + k] = n[i * 4 + k] / 127; } at[i * 5 + 3] = uv[i * 2] / 65535; at[i * 5 + 4] = uv[i * 2 + 1] / 65535; }
  const cut = (r, w, f) => S.simplifyWithAttributes(ix, p, 3, at, 5, w, null, Math.floor(tri * r) * 3, 1, ['ErrorAbsolute', ...f]), look = [.35, .35, .35, .6, .6], demon = st.length === 4, lods = [[ix, 0]];
  if (!demon) { lods.push(cut(.44, look, []), cut(.2, look, ['Permissive'])); lods.push(cut(Math.max(.06, Math.min(.5, 750 / tri)), [1e-4, 1e-4, 1e-4, 0, 0], ['Permissive'])); }
  // 정점 순서를 원본 모양 기준으로 다시 매기고(압축·캐시), 단계마다 삼각형 순서를 다듬는다
  const all = lods.map(([a]) => a.slice()), [remap, uniq] = E.reorderMesh(all[0], true, true); for (let i = 1; i < all.length; i++) { const a = all[i].map(v => remap[v]), [r2] = E.reorderMesh(a, true, true), inv = new Uint32Array(nv).fill(0); for (let v = 0; v < nv; v++) if (r2[v] < nv) inv[r2[v]] = v; all[i] = a.map(v => inv[v]); }
  const out = st.map(({ n: w, a }) => { const b = new Uint8Array(uniq * w); for (let v = 0; v < nv; v++) if (remap[v] < uniq) b.set(a.subarray(v * w, v * w + w), remap[v] * w); return E.encodeVertexBufferLevel(b, uniq, w, 3); });
  const total = all.reduce((s, a) => s + a.length, 0), I = new Uint16Array(total); let at2 = 0; const tab = all.map((a, i) => { I.set(a, at2); const r = [at2, a.length, lods[i][1]]; at2 += a.length; return r; }), ei = E.encodeIndexBuffer(u8(I), total, 2);
  const head = Buffer.alloc(4 + 8 + 24 + 4 + tab.length * 12 + 4 + out.length * 8 + 4); let o = head.write('MPK1', 0, 'latin1'); const U = v => { o = head.writeUInt32LE(v, o); }, F = v => { o = head.writeFloatLE(v, o); };
  U(uniq); U(total); box.forEach(F); U(tab.length); for (const [s, c, e] of tab) { U(s); U(c); F(e); } U(out.length); out.forEach((b, i) => { U(st[i].n); U(b.length); }); U(ei.length); const f = Buffer.concat([head, ...out, ei]); fs.writeFileSync(D + name + '.mpk', f);
  console.log(name.padEnd(13), `정점 ${nv}→${uniq}`, '삼각형', tab.map(([, c, e]) => `${c / 3}(${(e * 1000).toFixed(0)}mm)`).join(' '), kb(m.size), '→', kb(f.length)); return [m.size, f.length];
}
const want = process.argv.slice(2), names = want.length ? want : [...new Set(fs.readdirSync(D).filter(f => /\.bin$/.test(f)).map(f => f.replace(/\.\w+$/, '')))]; let a = 0, b = 0; for (const n of names) { const [x, y] = pack(n); a += x; b += y; } console.log('합계', kb(a), '→', kb(b));
