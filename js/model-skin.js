// 조각한 모델(mdl/<kind>.mpk + 텍스처) 불러오기와 바인드 자세. sculpt/ 도구와 같은 바인드 자세를 쓴다.
import { loadTex } from './tex.js';
import { geometryOf, loadPack } from './meshpack.js';
import * as T from 'three';
import { G } from './core.js';
import { B, NB, Biped, Cloth, NC } from './model-rig.js';
import { Beast } from './model-beast.js';

/** 조각용 바인드 자세(A자로 벌린 팔, 곧은 다리)의 뼈 행렬. 크기 1 기준 28개 + 천 뼈는 단위행렬 */
/** 몸속에 있는 보조 뼈(부푼 배 x0, 고름집 x1): 떠다니는 소품이 아니라 제자리가 바인드(단위행렬) */
const ONBODY = { bloater: ['x0', 'x1'] };
/** 네발짐승: 고개·허리 각도 0으로 가만히 선 자세. 다리는 IK로 굽은 채가 바인드. 뼈 18개 */
function beastBind(K) { const n = Beast.NB, M = new Float32Array(n * 16), c = new Beast({ ...K.D, s: 1, idle: new Float32Array(NC) }, M); c.cloth = []; c.nb = n; c.seed = 0; c.update(0, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }); return Array.from({ length: n }, (_, i) => new T.Matrix4().fromArray(M, i * 16)); }
export function bindMatrices(K, kind) {
  if (K.beast) return beastBind(K);
  const D = { ...K.D, s: 1, extra: null }, M = new Float32Array(NB * 16), c = new Biped(D, M); c.P = new Float32Array(NC); c.loose = true; c.grip2 = 0; c.first = true; c.yaw = 0;
  c.pel.set(0, D.hip, 0); c.wai.set(0, D.waist, 0); c.che.set(0, D.chest, 0); c.shc.set(0, D.sh[1], D.shZ || 0); c.hea.set(0, D.neck, D.neckZ || 0); for (const q of [c.qB, c.qP, c.qW, c.qC, c.qH]) q.identity();
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, set = (l, x, y, z, dx, dy, bz) => { const n = Math.hypot(dx, dy); dx /= n; dy /= n; l.root.set(x, y, z); l.mid.set(x + dx * l.a, y + dy * l.a, z); l.end.set(x + dx * (l.a + l.b), y + dy * (l.a + l.b), z); l.Ya.set(dx, dy, 0); l.Yb.copy(l.Ya); l.Za.set(0, 0, bz); l.Zb.copy(l.Za); l.X.crossVectors(l.Ya, l.Za); l.bend.copy(l.Za); };
    set(c.arms[i], s * D.sh[0], D.sh[1] + (i ? 0 : D.shL || 0), D.shZ || 0, s * .68, -.733, -1); set(c.legs[i], s * D.hipW, D.hip - .04, 0, s * .09, -.996, 1); c.feet[i].yaw = 0; c.feet[i].pitch = 0; c.wS[i].set(0, 1, 0); c.wE[i].set(0, 0, 1); c.wp[i].set(s * 1.6, .5, 0);
  }
  c.flush(0); const out = []; for (let i = 0; i < NB; i++) out.push(new T.Matrix4().fromArray(M, i * 16)); for (let i = 0; i < 5; i++) out[B.x0 + i].makeTranslation(2.6, .4 + i * .55, 0); for (const k of ONBODY[kind] || []) out[B[k]].identity(); return out;
}
export const bindInverse = (K, kind) => bindMatrices(K, kind).map(m => m.clone().invert());

/** 출력행렬 = 뼈행렬 × 바인드 역행렬 (천 뼈는 그대로) */
export function applyBind(src, inv, out, nb) {
  const n = inv.length; for (let i = 0; i < n; i++) { const o = i * 16, b = inv[i].elements; for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3]; for (let r = 0; r < 4; r++) out[o + c * 4 + r] = src[o + r] * x + src[o + 4 + r] * y + src[o + 8 + r] * z + src[o + 12 + r] * w; } }
  for (let i = n * 16; i < nb * 16; i++) out[i] = src[i];
}

const store = new Map(), base = new URL('../mdl/', import.meta.url).href;
export const sculpted = kind => store.get(kind);
const tex = (url, srgb) => loadTex(url, { srgb });
const jobs = new Map();
/** 모델 하나를 읽는다. 실패하면 null(기존 절차 모델로 그린다) */
export function loadSculpt(kind) {
  if (!jobs.has(kind)) jobs.set(kind, (async () => { try { const [m, alb, nor, orm] = await Promise.all([loadPack(base + kind + '.mpk'), tex(base + kind + '_a.webp', true), tex(base + kind + '_n.webp'), tex(base + kind + '_m.webp')]); const s = { geo: geometryOf(m), alb, nor, orm }; store.set(kind, s); return s; } catch (e) { console.warn('조각 모델 없음:', kind, String(e).slice(0, 80)); jobs.delete(kind); return null; } })());
  return jobs.get(kind);
}
export function dropSculpts(keep) { for (const [k, s] of store) if (!keep.includes(k)) { s.gone = true; { const i = G.uploads.indexOf(s); if (i >= 0) G.uploads.splice(i, 1); } s.geo.dispose(); s.alb.dispose(); s.nor.dispose(); s.orm.dispose(); s.mat?.dispose(); store.delete(k); jobs.delete(k); } }
void Cloth;
