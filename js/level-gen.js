// 지역 생성(순수 계산). 방 배치 → 벽 → 방 성격별 꾸밈 → 물체·적 자리 → 연결 검사.
import { tr } from './lang.js';
import { AREAS } from './data.js';
import { Nav, CELL, NODE } from './level-nav.js';
import { PROPS2, ROOMS2, FLAME2, EXITN2, SCONCE2, SIZE2, METHODS } from './level-gen2.js';
export { CELL };
function seeded(s) { s = (s | 0) || 1; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PI = Math.PI, H2 = PI / 2, hex = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return [f(n >> 16), f(n >> 8 & 255), f(n & 255)]; };

/** 소품 충돌 모양: [x0,z0,x1,z1,r] 목록(소품 좌표, 앞=+z). tall=시야를 가림. 원형 방의 낮은 벽과 문은 wall: 넘겨다보이지만 투사체는 막는다 */
export const PROPS = {
  urn: { col: [[0, 0, 0, 0, .34]] }, chest: { col: [[-.32, 0, .32, 0, .36]] }, bigchest: { col: [[-.55, 0, .55, 0, .52]] }, shrine: { col: [[0, 0, 0, 0, .62]] }, board: { col: [[-.85, 0, .85, 0, .24]] }, seal: { col: [[0, 0, 0, 0, .55]] }, waystone: { col: [[0, 0, 0, 0, .62]] }, anvil: { col: [[-.2, 0, .2, 0, .36]] }, npc: { col: [[0, 0, 0, 0, .42]] },
  brazier: { col: [[0, 0, 0, 0, .38]] }, brazierBig: { col: [[0, 0, 0, 0, .7]] }, rack: { col: [[-.5, 0, .5, 0, .2]] }, statue: { col: [[0, 0, 0, 0, .55]], tall: 1 }, column: { col: [[0, 0, 0, 0, .58]], tall: 1 }, columnBroken: { col: [[0, 0, 0, 0, .58]] }, drum: { col: [[-.3, 0, .3, 0, .42]] },
  barrel: { col: [[0, 0, 0, 0, .4]] }, crate: { col: [[0, 0, 0, 0, .5]] }, coffin: { col: [[0, -.65, 0, .65, .36]] }, boulder: { col: [[0, 0, 0, 0, .75]] },
  tomb: { col: [[-.28, 0, .28, 0, .2]] }, tombCross: { col: [[-.18, 0, .18, 0, .2]] }, obelisk: { col: [[0, 0, 0, 0, .42]] }, tombBroken: { col: [[-.26, 0, .26, 0, .2]] }, crypt: { col: [[-1.05, -1.05, 1.05, -1.05, .8], [-1.05, 1.05, 1.05, 1.05, .8], [-1.05, 0, 1.05, 0, .9]], tall: 1 },
  tree: { col: [[0, 0, 0, 0, .42]] }, tree2: { col: [[0, 0, 0, 0, .34]] }, bigTree: { col: [[0, 0, 0, 0, 1]], tall: 1 }, fence: { col: [[-.95, 0, .95, 0, .1]] }, openGrave: { col: [[0, -.75, 0, .75, .58]] }, lantern: { col: [[0, 0, 0, 0, .16]] }, pyre: { col: [[0, 0, 0, 0, 1.25]] }, cart: { col: [[-.1, -.5, -.1, .6, .75]] },
  pew: { col: [[-1.15, 0, 1.15, 0, .34]] }, altar: { col: [[-.95, 0, .95, 0, .55]] }, shelf: { col: [[-.67, 0, .67, 0, .3]], tall: 1 }, desk: { col: [[-.55, 0, .55, 0, .42]] }, lectern: { col: [[0, 0, 0, 0, .34]] }, table: { col: [[-1.35, 0, 1.35, 0, .48]] }, bench: { col: [[-1.2, 0, 1.2, 0, .2]] }, chandelier: { col: [[0, 0, 0, 0, 1.05]] }, well: { col: [[0, 0, 0, 0, 1.12]] },
  sarc: { col: [[0, -.7, 0, .7, .56]] }, sarcOpen: { col: [[0, -.7, 0, .7, .56]] }, bonePillar: { col: [[0, 0, 0, 0, .62]], tall: 1 }, skullPile: { col: [[0, 0, 0, 0, .5]] }, cage: { col: [[0, 0, 0, 0, .62]] }, bars: { col: [[-.95, 0, .95, 0, .1]] }, slab: { col: [[-.75, 0, .75, 0, .46]] }, idol: { col: [[0, 0, 0, 0, .7]], tall: 1 },
  tent: { col: [[0, -1, 0, .9, 1.35]] }, tentSmall: { col: [[0, -.7, 0, .6, .95]] }, bonfire: { col: [[0, 0, 0, 0, .85]] }, log: { col: [[-.8, 0, .8, 0, .26]] }, forge: { col: [[-.4, 0, .4, 0, .75]] }, brokenCage: { col: [[0, 0, 0, 0, .5]] }, gear: { col: [[-.6, 0, .6, 0, .3]] },
};
Object.assign(PROPS, PROPS2);
const FLAME = {
  torch: { c: '#ffa75c', i: 3.1, r: 9, fl: .42, fk: 0, h: 1 }, brazier: { c: '#ff9d4e', i: 3.6, r: 10, fl: .62, fk: 0, h: 1.3 }, bigfire: { c: '#ffa250', i: 5.6, r: 15, fl: 1.25, fk: 0, h: 2.2 }, candles: { c: '#ffc07c', i: 1.35, r: 5.4, fl: 0, fk: 0, h: .55 }, lantern: { c: '#ffb468', i: 2.3, r: 8.4, fl: .13, fk: 0, h: .8 },
  green: { c: '#6fe0a6', i: 1.75, r: 9.5, fl: .56, fk: 1, h: 1.2 }, violet: { c: '#9a62e8', i: 2.6, r: 9.5, fl: .56, fk: 2, h: 1.3 }, cold: { c: '#6fc4ff', i: 2.8, r: 9, fl: .4, fk: 3, h: 1.4 }, ember: { c: '#ffa25c', i: 4.6, r: 11.5, fl: .95, fk: 0, h: 1.9 },
  moon: { c: '#7fa6d8', i: .62, r: 9, fl: 0, h: 0 }, wisp: { c: '#4fd8c0', i: .8, r: 4.4, fl: 0, h: .7 }, glow: { c: '#ff6a2a', i: 1.4, r: 5, fl: 0, h: 0 }, ...FLAME2,
};
// 방 종류: 앞쪽일수록 큰 길, side는 곁방 후보
const ROOMS = {
  grave: { path: ['rows', 'crypts', 'opengraves', 'grove', 'pyre', 'rows'], side: ['angel', 'crypts', 'grove', 'opengraves'], start: 'gatehouse', end: 'burial' },
  abbey: { path: ['nave', 'cloister', 'refectory', 'library', 'nave', 'scriptorium'], side: ['chapel', 'library', 'chapel', 'cloister', 'scriptorium'], start: 'narthex', end: 'descent' },
  crypt: { path: ['sarcophagi', 'cages', 'ossuary', 'ritual', 'prison', 'embalm'], side: ['prison', 'ossuary', 'ritual', 'embalm', 'sarcophagi'], start: 'stairs', end: 'gateDown' },
  ...ROOMS2,
};
const NAMES = { chest: tr('낡은 상자'), bigchest: tr('봉인된 궤짝'), urn: tr('항아리'), shrine: tr('시련의 제단'), board: tr('랭킹 게시판'), seal: tr('봉인의 촛대'), waystone: tr('이정표 돌'), anvil: tr('대장간 모루'), gate: tr('쇠창살 문'), bell: tr('군주의 심장'), tower: tr('무한의 탑') };
const EXITN = { camp: tr('묘지로 가는 북문'), grave: tr('수도원 문'), abbey: tr('납골당 문'), crypt: tr('거꾸로 선 탑으로 내려가는 문'), belfry: tr('빛의 문'), ...EXITN2 };
const NPCN = { nun: tr('엘리즈 수녀'), smith: tr('대장장이 브람'), boy: tr('눈먼 소년 이안') };

const OLD = new Set(['camp', 'grave', 'abbey', 'crypt', 'belfry']);
const FLAT = new Set(['candles', 'books', 'plates', 'wrap', 'papers', 'dirtPile', 'shovel', 'skulls', 'bones']);
class Gen {
  constructor(areaId, seed, theme) {
    this.areaId = areaId; this.def = AREAS[areaId]; this.theme = theme || this.def.theme; this.memory = this.def.mood === 'memory'; this.kit = this.memory ? 'mem_' + this.theme : this.theme; this.skin = this.memory && this.theme === 'abbey' ? 'house' : this.theme; this.seed = seed; this.R = seeded(seed * 7919 + areaId.length * 104729 + areaId.charCodeAt(0));
    this.rooms = []; this.links = []; this.props = []; this.things = []; this.packs = []; this.lights = []; this.decals = []; this.glass = []; this.lanes = []; this.paths = []; this.tints = []; this.edges = []; this.posts = []; this.arches = []; this.segs = []; this.keep = [];
    this.outdoor = this.theme === 'camp' || this.theme === 'grave'; this.exit = null;
  }
  r(a = 1, b) { return b === undefined ? this.R() * a : a + this.R() * (b - a); }
  i(a, b) { return a + Math.floor(this.R() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.R() * a.length)]; }
  p(k) { return this.R() < k; }
  shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  alloc(W, H) { this.W = W; this.H = H; this.ox = -W; this.oz = -H; this.floor = new Uint8Array(W * H); this.room = new Int8Array(W * H).fill(-1); }
  set(x, z, id) { const i = z * this.W + x; this.floor[i] = 1; if (id >= 0 || this.room[i] < 0) this.room[i] = id; }
  isF(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H && this.floor[z * this.W + x] === 1; }
  wx(c) { return this.ox + c * CELL; } wz(c) { return this.oz + c * CELL; }

  // ── 배치 ── 왼쪽 위(-x,-z)로 나아가는 방 격자
  layout() {
    const { theme } = this, T = ROOMS[this.kit]; const [C, Rw] = theme === 'crypt' ? this.pick([[4, 3], [3, 4], [4, 4]]) : this.pick([[4, 3], [3, 4]]);
    let c = C - 1, r = Rw - 1; const path = [[c, r]]; while (c > 0 || r > 0) { if (c > 0 && (r === 0 || this.p(c / (c + r)))) c--; else r--; path.push([c, r]); }
    const slot = {}, key = (a, b) => a + ',' + b, kinds = this.shuffle(T.path.slice(0, 5)), sides = this.shuffle(T.side); path.forEach(([a, b], i) => { const last = i === path.length - 1; slot[key(a, b)] = { id: i, c: a, r: b, role: i === 0 ? 'start' : last ? 'end' : 'main', type: i === 0 ? T.start : last ? T.end : kinds[(i - 1) % kinds.length], links: [] }; });
    const list = Object.values(slot), link = (a, b, extra) => { a.links.push(b.id); b.links.push(a.id); this.links.push([a, b, extra]); }; for (let i = 1; i < path.length; i++) link(list[i - 1], list[i]);
    const nSide = Math.min(11, path.length + this.i(3, 4)) - path.length, adj = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let n = 0; n < nSide; n++) {
      const cand = []; for (const s of list) { if (s.role === 'end' || s.role === 'start' && list.length > 9) continue; for (const [dx, dz] of adj) { const a = s.c + dx, b = s.r + dz; if (a >= 0 && b >= 0 && a < C && b < Rw && !slot[key(a, b)]) cand.push([s, a, b]); } }
      if (!cand.length) break; const [s, a, b] = this.pick(cand), nr = { id: list.length, c: a, r: b, role: 'side', type: sides[n % sides.length], links: [], depth: s.id }; slot[key(a, b)] = nr; list.push(nr); link(s, nr);
    }
    { const cand = []; for (const s of list) for (const [dx, dz] of [[1, 0], [0, 1]]) { const o = slot[key(s.c + dx, s.r + dz)]; if (o && !s.links.includes(o.id) && s.role !== 'end' && o.role !== 'end') cand.push([s, o]); } if (cand.length) { const [a, b] = this.pick(cand); link(a, b, true); } }
    // 크기
    for (const s of list) {
      let w = this.i(6, 8), h = this.i(6, 8); if (s.role === 'start') { w = this.i(6, 7); h = this.i(6, 7); } if (s.role === 'side') { w = this.i(5, 7); h = this.i(5, 7); } if (s.role === 'end') { w = h = 8; } if (s.type === 'burial') { w = this.i(11, 12); h = this.i(10, 11); }
      if (s.type === 'nave') { if (this.p(.5)) { w = 8; h = this.i(9, 10); } else { w = this.i(9, 10); h = 8; } } if (s.type === 'sarcophagi' || s.type === 'library') { w = Math.max(w, 7); h = Math.max(h, 6); } if (s.type === 'cloister' || s.type === 'ritual' || s.type === 'grove' || s.type === 'pyre') { w = Math.max(w, 7); h = Math.max(h, 7); } if (s.type === 'crypts') { w = Math.max(w, 7); h = Math.max(h, 7); } const m2 = SIZE2[s.type]; if (m2) { w = Math.max(w, m2[0]); h = Math.max(h, m2[1]); } s.w = w; s.h = h;
    }
    const cw = [], rh = [], gx = [], gz = []; for (let a = 0; a < C; a++) { cw[a] = Math.max(...list.filter(s => s.c === a).map(s => s.w), 0); gx[a] = this.i(4, 5); } for (let b = 0; b < Rw; b++) { rh[b] = Math.max(...list.filter(s => s.r === b).map(s => s.h), 0); gz[b] = this.i(4, 5); }
    const cx = [], cz = []; let X = 4, Z = 4; for (let a = 0; a < C; a++) { cx[a] = X; X += cw[a] ? cw[a] + gx[a] : 0; } for (let b = 0; b < Rw; b++) { cz[b] = Z; Z += rh[b] ? rh[b] + gz[b] : 0; } this.alloc(X + 2, Z + 2);
    for (const s of list) { s.x = cx[s.c] + this.i(0, cw[s.c] - s.w); s.z = cz[s.r] + this.i(0, rh[s.r] - s.h); }
    // 이어진 방끼리 3칸 이상 겹치도록 맞춘다
    for (let t = 0; t < 40; t++) { let bad = 0; for (const [a, b] of this.links) { if (a.c !== b.c) { const o = Math.min(a.z + a.h, b.z + b.h) - Math.max(a.z, b.z); if (o < 3) { bad++; const m = this.p(.5) ? a : b; m.z = cz[m.r] + ((rh[m.r] - m.h) >> 1); } } else { const o = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); if (o < 3) { bad++; const m = this.p(.5) ? a : b; m.x = cx[m.c] + ((cw[m.c] - m.w) >> 1); } } } if (!bad) break; }
    for (const s of list) this.carve(s); this.rooms = list; for (const [a, b, ex] of this.links) this.corridor(a, b, ex);
    for (const s of list) { s.X0 = this.wx(s.x); s.Z0 = this.wz(s.z); s.X1 = this.wx(s.x + s.w); s.Z1 = this.wz(s.z + s.h); s.cx = (s.X0 + s.X1) / 2; s.cz = (s.Z0 + s.Z1) / 2; }
  }
  carve(s) {
    const { w, h } = s, cut = new Set(), k = (a, b) => a + ',' + b, corners = [[0, 0, 1, 1], [w - 1, 0, -1, 1], [0, h - 1, 1, -1], [w - 1, h - 1, -1, -1]]; s.cutN = 0;
    if (s.type === 'cloister' || s.type === 'ritual' || s.type === 'pyre') corners.forEach(([a, b]) => cut.add(k(a, b)));
    else if (this.outdoor) for (const [a, b, dx, dz] of corners) { if (this.p(.6)) { cut.add(k(a, b)); if (this.p(.5) && w > 6) cut.add(k(a + dx, b)); if (this.p(.5) && h > 6) cut.add(k(a, b + dz)); } }
    else for (const [a, b] of corners) if (s.role !== 'start' && s.role !== 'end' && this.p(.28)) cut.add(k(a, b));
    if (s.role === 'end') cut.clear(); if (s.type === 'burial') { cut.add(k(w - 1, h - 1)); cut.add(k(0, h - 1)); cut.add(k(w - 1, 0)); cut.add(k(w - 2, h - 1)); cut.add(k(w - 1, h - 2)); }
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (!cut.has(k(a, b))) this.set(s.x + a, s.z + b, s.id);
    // 벽감(제단·상자 자리): 높은 벽 쪽으로 한 칸 들어간다
    if (!this.outdoor && s.role !== 'end' && (s.role === 'side' || this.p(.5))) { const n = this.p(.5), L = n ? w : h, m = L % 2 ? 3 : 2, at = (L - m) >> 1; s.apse = { n, at, m }; for (let q = 0; q < m; q++) n ? this.set(s.x + at + q, s.z - 1, s.id) : this.set(s.x - 1, s.z + at + q, s.id); }
  }
  corridor(a, b, extra) {
    const horiz = a.c !== b.c, w = extra ? 2 : this.i(2, 3), free = (x, z) => !this.isF(x, z); let L = horiz ? (a.x < b.x ? a : b) : (a.z < b.z ? a : b), U = L === a ? b : a; // L = 왼쪽/위 방
    const lo = horiz ? Math.max(L.z, U.z) : Math.max(L.x, U.x), hi = horiz ? Math.min(L.z + L.h, U.z + U.h) : Math.min(L.x + L.w, U.x + U.w), from = horiz ? L.x + L.w : L.z + L.h, to = horiz ? U.x : U.z; let ww = Math.min(w, hi - lo - 1), best = null;
    // 벽감·모서리 깎임과 겹치지 않는 자리 고르기
    const okAt = s => { for (let q = 0; q < ww; q++) { const A = horiz ? this.isF(from - 1, s + q) : this.isF(s + q, from - 1), B = horiz ? this.isF(to, s + q) : this.isF(s + q, to); if (!A || !B) return false; } return true; };
    while (ww >= 2 && !best) { const c = []; for (let s = lo; s + ww <= hi; s++) if (okAt(s)) c.push(s); if (c.length) { const inner = c.filter(s => s > lo && s + ww < hi); best = [this.pick(inner.length ? inner : c), ww]; } else ww--; } if (!best) { best = [Math.max(lo, Math.min(hi - 2, ((lo + hi) >> 1) - 1)), 2]; }
    const [s, W] = best, apU = U.apse && (horiz ? !U.apse.n : U.apse.n); let end = to; for (let t = from; t < end; t++) for (let q = 0; q < W; q++) { const x = horiz ? t : s + q, z = horiz ? s + q : t; if (free(x, z)) this.set(x, z, -2); }
    // 벽감과 통로가 스치면(대각 접촉 포함) 벽감 옆을 막아 벽이 얇아지지 않게 통로 칸으로 합친다
    if (apU) for (let q = -1; q <= W; q++) { const x = horiz ? to - 1 : s + q, z = horiz ? s + q : to - 1; if (this.isF(x, z)) continue; }
    // 문: L쪽은 +방향 벽(낮은 쪽), U쪽은 -방향 벽(높은 쪽, 아치)
    const mid = s + W / 2, dA = { room: L, w: W * CELL, x: horiz ? this.wx(from) : this.wx(mid), z: horiz ? this.wz(mid) : this.wz(from), dx: horiz ? -1 : 0, dz: horiz ? 0 : -1, to: U.id }, dB = { room: U, w: W * CELL, x: horiz ? this.wx(to) : this.wx(mid), z: horiz ? this.wz(mid) : this.wz(to), dx: horiz ? 1 : 0, dz: horiz ? 0 : 1, to: L.id };
    (L.doors ??= []).push(dA); (U.doors ??= []).push(dB); (this.corrs ??= []).push({ horiz, s, w: W, from, to, a: L, b: U }); this.paths.push({ x0: L.x + L.w / 2, z0: L.z + L.h / 2, x1: horiz ? from : mid, z1: horiz ? mid : from }, { x0: horiz ? from : mid, z0: horiz ? mid : from, x1: horiz ? to : mid, z1: horiz ? mid : to }, { x0: horiz ? to : mid, z0: horiz ? mid : to, x1: U.x + U.w / 2, z1: U.z + U.h / 2 });
  }
  /** 대각으로만 맞닿은 칸 없애기 + 1칸짜리 틈벽 정리 */
  tidy() { for (let t = 0; t < 4; t++) { let n = 0; for (let z = 1; z < this.H - 1; z++) for (let x = 1; x < this.W - 1; x++) { const a = this.isF(x, z), b = this.isF(x + 1, z), c = this.isF(x, z + 1), d = this.isF(x + 1, z + 1); if (a && d && !b && !c) { this.set(x + 1, z, this.room[z * this.W + x]); n++; } else if (b && c && !a && !d) { this.set(x, z, this.room[z * this.W + x + 1]); n++; } } if (!n) break; } }

  // ── 벽 ──
  walls(skip) {
    const { W, H } = this, E = this.edges, add = (x, z, side) => { const id = this.room[z * W + x]; const px = this.wx(x), pz = this.wz(z), e = { side, cx: x, cz: z, room: id, tall: side === 'N' || side === 'W', mod: null, used: false }; if (side === 'N') { e.x = px + 1; e.z = pz; e.yaw = 0; e.nx = 0; e.nz = 1; } else if (side === 'S') { e.x = px + 1; e.z = pz + 2; e.yaw = PI; e.nx = 0; e.nz = -1; } else if (side === 'W') { e.x = px; e.z = pz + 1; e.yaw = H2; e.nx = 1; e.nz = 0; } else { e.x = px + 2; e.z = pz + 1; e.yaw = -H2; e.nx = -1; e.nz = 0; } E.push(e); };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { if (!this.isF(x, z) || skip && skip(x, z)) continue; if (!this.isF(x, z - 1)) add(x, z, 'N'); if (!this.isF(x, z + 1)) add(x, z, 'S'); if (!this.isF(x - 1, z)) add(x, z, 'W'); if (!this.isF(x + 1, z)) add(x, z, 'E'); }
    // 이어진 벽 묶음(run)
    const map = new Map(); for (const e of E) map.set(e.side + e.cx + ',' + e.cz, e); this.runs = [];
    for (const e of E) { if (e.run) continue; const h = e.side === 'N' || e.side === 'S', dx = h ? 1 : 0, dz = h ? 0 : 1; let s = e, q; while ((q = map.get(s.side + (s.cx - dx) + ',' + (s.cz - dz)))) s = q; const run = []; for (let c = s; c; c = map.get(c.side + (c.cx + dx) + ',' + (c.cz + dz))) { c.run = run; c.at = run.length; run.push(c); } run.side = e.side; run.tall = e.tall; this.runs.push(run); }
    // 모서리 기둥
    for (let z = 1; z < H; z++) for (let x = 1; x < W; x++) {
      if (skip && (skip(x, z) || skip(x - 1, z) || skip(x, z - 1) || skip(x - 1, z - 1))) continue; const a = this.isF(x - 1, z - 1), b = this.isF(x, z - 1), c = this.isF(x - 1, z), d = this.isF(x, z), n = a + b + c + d; if (n === 0 || n === 4 || n === 2 && (a === b || a === c)) continue;
      // 높은 벽 끝이 닿으면 높은 기둥
      const tall = (!b && d) || (!a && c) || (!c && d) || (!a && b); let ox = 0, oz = 0; if (!a) { ox--; oz--; } if (!b) { ox++; oz--; } if (!c) { ox--; oz++; } if (!d) { ox++; oz++; } this.posts.push({ x: this.wx(x) + Math.sign(ox) * .3, z: this.wz(z) + Math.sign(oz) * .3, tall, seed: this.r(), out: n === 3 });
    }
  }
  /** 문 틀(높은 쪽 벽에 난 통로 입구) */
  frames() { for (const s of this.rooms) for (const d of s.doors || []) if (d.dx + d.dz > 0) this.arches.push({ x: d.x - d.dx * .34, z: d.z - d.dz * .34, yaw: d.dx ? H2 : 0, w: d.w }); else this.arches.push({ x: d.x, z: d.z, yaw: d.dx ? H2 : 0, w: d.w, low: true }); }

  // ── 놓기 도우미 ──
  caps(type, x, z, yaw, s = 1) { const c = Math.cos(yaw), n = Math.sin(yaw); return (PROPS[type]?.col || []).map(([a, b, d, e, r]) => [x + (a * c + b * n) * s, z + (-a * n + b * c) * s, x + (d * c + e * n) * s, z + (-d * n + e * c) * s, r * s]); }
  can(caps, loose, wallLoose) {
    for (const [x0, z0, x1, z1, r] of caps) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / .4);
      for (let i = 0; i <= n; i++) {
        const t = n ? i / n : 0, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (!this.nav.floorAt(x, z)) return false; const g = this.nav.wallFar(x, z) - r; if (g < -.06 || g > .72 && g < 2.1 && !loose && !wallLoose && !(this.arena && Math.hypot(x, z) < 13.4)) return false;
        for (const k of this.keep) { const q = k.l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - k.x0) * k.dx + (z - k.z0) * k.dz) / k.l2)) : 0; if (Math.hypot(x - k.x0 - k.dx * q, z - k.z0 - k.dz * q) < k.r + r) return false; }
        for (const c of this.nav.caps) { if (Math.abs(x - c.x0) > 7 || Math.abs(z - c.z0) > 7) continue; const q = c.l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - c.x0) * c.dx + (z - c.z0) * c.dz) / c.l2)) : 0, d = Math.hypot(x - c.x0 - c.dx * q, z - c.z0 - c.dz * q) - c.r - r; if (d < 0 || d > .72 && d < 2.1 && !loose && !(this.grp && c.grp === this.grp)) return false; }
      }
    } return true;
  }
  /** 소품 놓기. 충돌이 있는 소품은 통로 규칙(틈은 0.7m 이하이거나 2.1m 이상)을 지킬 때만 놓인다 */
  put(t, x, z, yaw = 0, o = {}) {
    const s = o.s ?? 1, d = PROPS[t]; if (d && !o.ghost) { const c = this.caps(t, x, z, yaw, s); if (!o.force && !this.can(c, o.loose, o.wl)) return null; const p = { t, x, z, y: o.y || 0, yaw, s, sy: o.sy, tint: o.tint, c: o.c, col: c.map(q => { const n = this.nav.add(...q, !!d.tall); n.grp = this.grp || 0; return n; }) }; this.props.push(p); return p; }
    const p = { t, x, z, y: o.y || 0, yaw, s, sy: o.sy, tint: o.tint, c: o.c, bob: o.bob, pitch: o.pitch, roll: o.roll }; this.props.push(p); return p;
  }
  /** fn 안에서 놓는 소품들은 한 덩어리로 본다(서로 간격 규칙 면제) */
  group(fn) { this.grp = this.gid = (this.gid || 0) + 1; const r = fn(); this.grp = 0; return r; }
  /** 반폭 hw·hd짜리 소품을 통로 규칙에 맞게 고르게 놓을 자리들. n0: 위쪽 벽에서 더 띄울 거리 */
  grid(R, hw, hd, n0 = 0, max = 9) { const axis = (a, b, h, lim) => { const lo = a + 2.16 + h, hi = b - 2.16 - h, L = hi - lo; if (L < 0) return L > -1.4 ? [(a + b) / 2] : []; const n = Math.min(lim, 1 + Math.floor(L / (2 * h + 2.16))); return Array.from({ length: n }, (_, i) => n > 1 ? lo + L * i / (n - 1) : (a + b) / 2); }, o = []; for (const z of axis(R.Z0 + n0, R.Z1, hd, max)) for (const x of axis(R.X0, R.X1, hw, max)) o.push([x, z]); return o; }
  /** 벽 구석에 몰린 잡동사니 */
  clutter(R, kinds, n) { const c = [...this.corners(R).filter(q => q.hi < 2).map(q => [q.x, q.z, q.dx, q.dz]), ...this.edges.filter(e => e.room === R.id && !e.used).map(e => [e.x + e.nx * .7, e.z + e.nz * .7, e.nz, e.nx])]; for (const [x, z, dx, dz] of this.shuffle(c).slice(0, n * 2)) { if (n <= 0) break; if (this.group(() => { const a = this.put(this.pick(kinds), x, z, this.r(6), { wl: true }); if (!a) return false; if (this.p(.75)) this.put(this.pick(kinds), x + dx * .95, z + dz * .2, this.r(6), { wl: true }); if (this.p(.4)) this.put(this.pick(kinds), x + dx * 1.9, z + dz * .1, this.r(6), { wl: true }); return true; })) n--; } }
  /** n개가 놓일 때까지 아무 데나 시도 */
  many(R, n, fn, k = 26) { let c = 0; for (let i = 0; i < n * k && c < n; i++) if (fn(this.r(R.X0 + .6, R.X1 - .6), this.r(R.Z0 + .6, R.Z1 - .6))) c++; return c; }
  /** 원하는 자리에서 가장 가까운, 통로 규칙을 지키는 자리에 놓기 */
  putNear(t, x, z, yaw, o = {}, max = 2.2) { for (let d = 0; d <= max; d += .2) for (let k = 0, n = d ? 14 : 1; k < n; k++) { const a = k / n * 6.283 + d * 3, p = this.put(t, x + Math.sin(a) * d, z + Math.cos(a) * d, yaw, o); if (p) return p; } return null; }
  block(x0, z0, x1, z1, r) { const dx = x1 - x0, dz = z1 - z0; this.keep.push({ x0, z0, dx, dz, l2: dx * dx + dz * dz, r }); }
  lamp(kind, x, y, z, o = {}) { if (this.memory && this.outdoor && (kind === 'torch' || kind === 'brazier')) { o = { c: '#c4d2ea', ...o }; o.fk = 3; } const f = FLAME[kind]; const l = { x, y, z, c: o.c ? hex(o.c) : f.c3 ??= hex(f.c), i: (o.i ?? 1) * f.i, r: (o.r ?? 1) * f.r, fl: o.fl ?? f.fl, fk: o.fk ?? f.fk ?? 0, h: (o.h ?? 1) * f.h, seed: this.r() * 10 }; this.lights.push(l); return l; }
  decal(k, x, z, s, o = {}) { this.decals.push({ k, x, z, s, yaw: o.yaw ?? this.r(6.28), a: o.a ?? 1, sx: o.sx ?? 1 }); }
  thing(type, x, z, yaw, o = {}) {
    const d = PROPS[o.col || type]; let col = []; if (d && !o.nocol) { const c = this.caps(o.col || type, x, z, yaw); if (!o.force && !this.can(c, o.loose)) return null; col = c.map(q => this.nav.add(...q, false)); }
    const t = { type, id: type + this.things.length, x, z, y: 0, yaw, r: o.r ?? { urn: .34, chest: .6, bigchest: .9, shrine: .62, board: .9, seal: .55, exit: 1.2, gate: 1, waystone: .62, anvil: .5, npc: .42, bell: 1.6, tower: 1.35 }[type], used: false, label: o.label ?? (type === 'exit' ? EXITN[this.areaId] : NAMES[type] || ''), col, seed: this.r(), room: o.room ?? -1, v: o.v ?? this.i(0, 2) }; if (o.npc) { t.npc = o.npc; t.label = NPCN[o.npc]; } this.things.push(t); return t;
  }
  brazier(x, z, kind = 'brazier', o = {}) { const p = this.put('brazier', x, z, this.r(6.28), o); if (p) this.lamp(kind, x, 1.18, z, o); return p; }
  candles(x, z, s = 1) { this.put('candles', x, z, this.r(6.28), { s: this.r(.85, 1.15) * s }); this.lamp('candles', x, .35, z); }
  lantern(x, z, yaw = this.r(6.28)) { const p = this.put('lantern', x, z, yaw); if (p) this.lamp('lantern', x + Math.sin(yaw) * .42, 1.72, z + Math.cos(yaw) * .42); return p; }
  scatter(R, t, n, o = {}) { for (let k = 0, m = 0; k < n * 4 && m < n; k++) { const x = this.r(R.X0 + .4, R.X1 - .4), z = this.r(R.Z0 + .4, R.Z1 - .4); if (this.nav.gap(x, z) < (o.gap ?? .25)) continue; if (o.edge && this.nav.wallGap(x, z) > o.edge) continue; this.put(t, x, z, this.r(6.28), { ghost: true, s: this.r(o.s0 ?? .8, o.s1 ?? 1.25) }); m++; } }
  splat(R, k, n, s0, s1, a = 1) { for (let q = 0; q < n; q++) { const x = this.r(R.X0 + 1, R.X1 - 1), z = this.r(R.Z0 + 1, R.Z1 - 1); if (this.nav.wallGap(x, z) > .4) this.decal(k, x, z, this.r(s0, s1), { a }); } }
  /** 방의 벽면 칸들(문과 1칸 이상 떨어진 것) */
  spots(R, side, free = true) { return this.edges.filter(e => e.room === R.id && e.side === side && (!free || !e.used) && !(R.doors || []).some(d => Math.hypot(d.x - e.x, d.z - e.z) < d.w / 2 + 1.2)); }
  tallSpots(R, free = true) { return [...this.spots(R, 'N', free), ...this.spots(R, 'W', free)]; }
  /** 벽에 등을 대고 놓기 */
  wallPut(t, e, off, o = {}) { const p = this.put(t, e.x + e.nx * off + (o.dx || 0) * e.nz, e.z + e.nz * off + (o.dx || 0) * e.nx, e.yaw + (o.yaw || 0), o); if (p && !o.keepWall) e.used = true; return p; }
  /** 방의 초점: 벽감이 있으면 그 안, 없으면 높은 벽 가운데 */
  focus(R) {
    if (R.apse && !R.apseUsed) { const { n, at, m } = R.apse, x = n ? this.wx(R.x + at + m / 2) : this.wx(R.x - 1), z = n ? this.wz(R.z - 1) : this.wz(R.z + at + m / 2); return { x, z, yaw: n ? 0 : H2, nx: n ? 0 : 1, nz: n ? 1 : 0, apse: true, w: m * CELL }; }
    const pref = this.p(.5) ? ['N', 'W'] : ['W', 'N']; let b = null, bd = 1e9; for (const s of pref) { for (const e of this.spots(R, s)) { const d = Math.abs(s === 'N' ? e.x - R.cx : e.z - R.cz) + (s === pref[0] ? 0 : 1.5); if (d < bd) { bd = d; b = e; } } } if (!b) return { x: R.cx, z: R.cz - 2, yaw: 0, nx: 0, nz: 1, w: 4 }; return { x: b.x, z: b.z, yaw: b.yaw, nx: b.nx, nz: b.nz, w: 4, e: b };
  }
  /** 높은 벽에 횃불. 이미 꾸민 칸은 피하고 고르게 */
  sconces(R, n, kind = 'torch') { const s = this.tallSpots(R), done = []; for (let k = 0; k < n && s.length; k++) { let b = null, bd = -1; for (const e of s) { if (e.used) continue; const mid = e.run.length / 2 - .5, d = Math.min(14, ...done.map(q => Math.hypot(q.x - e.x, q.z - e.z))) - Math.abs(e.at - mid) * .15 + this.r(.6); if (d > bd) { bd = d; b = e; } } if (!b || done.length && bd < 3.4) break; this.sconce(b, kind); done.push(b); } }
  sconce(e, kind = 'torch') { e.used = true; e.torch = true; const q = SCONCE2[this.skin]; if (q) { this.put(q[0], e.x, e.z, e.yaw, { ghost: true }); this.lamp(q[1], e.x + e.nx * q[3], q[2], e.z + e.nz * q[3]); return; } const t = kind === 'torch' ? 'sconce' : 'sconceCold'; this.put(t, e.x, e.z, e.yaw); this.lamp(kind, e.x + e.nx * .42, 2.32, e.z + e.nz * .42, { fl: .36 }); }
  banner(e, tint) { e.used = true; this.put('banner', e.x, e.z, e.yaw, { tint, s: this.r(.94, 1.06) }); }
  urns(x, z, n, spread = 1.1) { let c = 0; for (let k = 0; k < n * 18 && c < n; k++) { const a = this.r(6.28), d = Math.sqrt(this.r()) * spread; if (this.urnN >= this.urnMax) return c; if (this.thing('urn', x + Math.sin(a) * d, z + Math.cos(a) * d, this.r(6.28))) { c++; this.urnN++; } } return c; }
  /** 방에서 가장 어두운 곳을 찾아 불을 놓는다 */
  fillDark(R, n = 3) { const K = this.theme, lit = (x, z) => { let v = 0; for (const l of this.lights) { const d = Math.hypot(l.x - x, l.z - z); if (d < l.r) v += l.i * (1 - (d / l.r) ** 2) ** 2 / (1 + (d / 3) ** 2); } return v; };
    for (let k = 0; k < n; k++) { let b = null, bv = 1e9; for (let z = R.Z0 + 1; z < R.Z1; z += 1.5) for (let x = R.X0 + 1; x < R.X1; x += 1.5) { if (!this.nav.floorAt(x, z)) continue; const v = lit(x, z) + this.r(.05); if (v < bv) { bv = v; b = [x, z]; } } if (!b || bv > .3) return; const [x, z] = b; if (SCONCE2[this.skin]) { this.darkLamp(x, z); continue; } const side = (x - R.cx) + (z - R.cz) > 0;
      if (K === 'grave') { if (this.p(.6) && this.putNear('lantern', x, z, this.r(6), {}, 1.8)) { const p = this.props[this.props.length - 1]; this.lamp('lantern', p.x + Math.sin(p.yaw) * .42, 1.72, p.z + Math.cos(p.yaw) * .42); } else { this.candles(x, z); this.put('skulls', x + .35, z - .1, this.r(6), { ghost: true }); this.lights[this.lights.length - 1].i *= 1.4; } }
      else { const p = (side || this.p(.6)) && this.putNear('brazier', x, z, 0, {}, 1.8); if (p) this.lamp(K === 'crypt' && this.p(.7) ? 'green' : 'brazier', p.x, 1.18, p.z, { i: .8 }); else { this.candles(x, z); this.candles(x + this.r(-.5, .5), z + this.r(.3, .6), .8); this.lights[this.lights.length - 1].i *= 1.5; } } } }
  /** 구석(두 벽이 만나는 곳) */
  corners(R) { const o = []; for (const [a, b, dx, dz] of [[R.X0, R.Z0, 1, 1], [R.X1, R.Z0, -1, 1], [R.X0, R.Z1, 1, -1], [R.X1, R.Z1, -1, -1]]) { let x = a + dx * .9, z = b + dz * .9; for (let k = 0; k < 4 && !this.nav.floorAt(x, z); k++) { x += dx * 1; z += dz * 1; } o.push({ x, z, dx, dz, hi: dx + dz > 0 ? 2 : dx + dz === 0 ? 1 : 0 }); } return o; }
  rubble(R, n) { for (let k = 0; k < n; k++) { const e = this.pick(this.edges.filter(q => q.room === R.id)); if (!e) return; const t = this.r(-.9, .9), o = this.r(.15, .5); this.put(this.pick(['rubble1', 'rubble2', 'rubble1']), e.x + e.nx * o + e.nz * t, e.z + e.nz * o + e.nx * t, this.r(6.28), { ghost: true, s: this.r(.7, 1.25) }); } }

  // ── 물체 ──
  chestAt(R, big) {
    const type = big ? 'bigchest' : 'chest', list = this.shuffle(this.tallSpots(R)); for (const e of list) { const off = big ? .68 : .52, t = this.thing(type, e.x + e.nx * off, e.z + e.nz * off, e.yaw, { room: R.id }); if (t) { e.used = true; return t; } }
    for (const c of this.shuffle(this.corners(R))) { const t = this.thing(type, c.x, c.z, c.dx > 0 ? H2 : 0, { room: R.id, loose: true }); if (t) return t; }
    for (let k = 0; k < 60; k++) { const t = this.thing(type, this.r(R.X0 + 1.5, R.X1 - 1.5), this.r(R.Z0 + 1.5, R.Z1 - 1.5), 0, { room: R.id }); if (t) return t; } return null;
  }
  setup() { this.nav = new Nav(this.W, this.H, this.ox, this.oz, this.floor); this.urnN = 0; this.urnMax = this.i(27, 39); for (const s of this.rooms) for (const d of s.doors || []) { this.block(d.x - d.dx * 1.2, d.z - d.dz * 1.2, d.x + d.dx * 2.2, d.z + d.dz * 2.2, d.w / 2 - .45); } }
  /** 끝 방의 큰 문. 높은 벽 두 칸을 차지한다 */
  portal(R, side) {
    const sides = side ? [side] : this.p(.5) ? ['N', 'W'] : ['W', 'N']; for (const s of sides) { const run = this.runs.filter(q => q.side === s && q[0].room === R.id).sort((a, b) => b.length - a.length)[0]; if (!run || run.length < 4) continue; const k = (run.length >> 1) - 1, a = run[k], b = run[k + 1]; a.mod = b.mod = 'none'; a.used = b.used = true; if (run[k - 1]) run[k - 1].by = 1; if (run[k + 2]) run[k + 2].by = 1;
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, t = this.thing('exit', x + a.nx * .7, z + a.nz * .7, a.yaw, { nocol: true, room: R.id }); t.wx = x; t.wz = z; t.nx = a.nx; t.nz = a.nz; this.exit = { x: x + a.nx * 1.3, z: z + a.nz * 1.3 }; this.block(x, z, x + a.nx * 3.4, z + a.nz * 3.4, 1.9); R.portal = t; return t; } return null;
  }

  // ── 묘지 방들 ──
  tomb(x, z, yaw, o = {}) { const t = this.pick(['tomb', 'tomb', 'tombCross', 'tombCross', 'tomb', 'tombBroken', 'obelisk']), p = this.put(o.t || t, x, z, yaw + this.r(-.1, .1), { s: this.r(.94, 1.12), ...o }); if (p && !o.bare) { p.roll = this.r(-.09, .09); p.pitch = this.r(-.1, .04); const fx = Math.sin(yaw), fz = Math.cos(yaw); if (this.p(.62)) this.put('mound', x + fx * 1.15, z + fz * 1.15, yaw, { ghost: true, s: this.r(.8, 1) }); if (this.p(.2)) this.candles(x + fx * .45 + this.r(-.2, .2), z + fz * .45, .8); for (let k = 0; k < 2; k++) if (this.p(.7)) this.put('grass', x + this.r(-.6, .6), z + this.r(-.3, .3), this.r(6), { ghost: true, s: this.r(.9, 1.5) }); } return p; }
  tombs(R, n) { return this.many(R, n, (x, z) => this.tomb(x, z, this.p(.6) ? 0 : H2)); }
  /** 파헤친 무덤 한 벌: 구덩이 + 흙더미 + 비석 + 삽 */
  digSite(x, z, o = {}) { return this.group(() => { if (!this.put('openGrave', x, z, this.r(-.08, .08), o)) return null; this.put('tomb', x + this.r(-.1, .1), z - 1.62, this.r(-.1, .1), { force: true }); this.put('dirtPile', x + 1.12, z + .1, this.r(-.2, .2), { ghost: true }); if (this.p(.6)) this.put('shovel', x + 1.1, z - .3, this.r(-.6, .6), { ghost: true, y: .3 }); this.decal('mud', x + .3, z, 4.6, { a: .9 }); if (this.p(.4)) this.lamp('wisp', x, .3, z); return true; }); }
  cornerTrees(R, k = .7) { for (const c of this.corners(R)) if (this.p(k)) this.putNear(this.pick(['tree', 'tree2']), c.x, c.z, this.r(6), { s: this.r(.9, 1.2) }, .8); }
  gatehouse(R) {
    for (const c of this.corners(R)) { if (c.hi === 1) this.lantern(c.x, c.z, Math.atan2(c.dx, c.dz)); else this.putNear(this.pick(['tree', 'tree2']), c.x, c.z, this.r(6), {}, .8); } this.sconces(R, 2); this.putNear('cart', R.X1 - 2.6, R.Z0 + 2.4, 2.5, {}, 1.6); this.group(() => { if (this.put('coffin', R.X0 + 1.1, R.cz + 1.4, .15, { wl: true })) { this.put('coffin', R.X0 + 2.1, R.cz + 1.6, .3, { wl: true }); this.put('crate', R.X0 + .8, R.cz - .3, .4, { wl: true }); } }); const e = this.tallSpots(R); if (e[1]) this.wallPut('statue', e[1], .75); this.tombs(R, 5); this.scatter(R, 'grass', 34); this.splat(R, 'mud', 4, 2, 4, .7); this.splat(R, 'leaves', 5, 2, 3); this.rubble(R, 4); this.lamp('moon', R.cx, 7, R.cz);
  }
  rows(R) {
    const A = this.p(.6), L = A ? R.X1 - R.X0 : R.Z1 - R.Z0, D = A ? R.Z1 - R.Z0 : R.X1 - R.X0, at = (u, v) => A ? [R.X0 + u, R.Z0 + v] : [R.X0 + v, R.Z0 + u], gap = L / 2 + this.r(-1.5, 1.5); let row = 0;
    for (let v = .82; v < D - 1.2; v += 3.3, row++) for (let u = .72; u < L - .5; u += 1.6) { if (Math.abs(u - gap) < 1.75 || this.p(.1)) continue; const [x, z] = at(u, v); this.tomb(x, z, A ? 0 : H2, { s: 1 }); }
    this.cornerTrees(R, .5); for (const c of this.corners(R)) if (c.hi === 1 && this.p(.7)) this.lantern(c.x, c.z); this.many(R, 2, (x, z) => this.lantern(x, z)); this.sconces(R, 2); this.scatter(R, 'grass', 44); this.splat(R, 'mud', 4, 2, 4, .6); this.splat(R, 'leaves', 6, 1.5, 3); if (this.p(.6)) this.splat(R, 'blood', 1, 1.6, 2.4); this.scatter(R, 'bones', 2); this.rubble(R, 4); this.lamp('moon', R.cx - 2, 7, R.cz - 2, { i: 1.3 });
  }
  pre_crypts(R) {
    const place = s => { const m = s[s.length >> 1]; if (!m) return false; const p = this.put('crypt', m.x + m.nx * 1.95, m.z + m.nz * 1.95, m.yaw); if (!p) return false; for (const q of s) if (Math.hypot(q.x - m.x, q.z - m.z) < 2.6) q.used = true; for (const k of [1, -1]) this.brazier(p.x + m.nx * 2.3 + m.nz * 1.75 * k, p.z + m.nz * 2.3 + m.nx * 1.75 * k, 'brazier', { i: .8, s: .9, loose: true }); this.block(p.x + m.nx * 2.2, p.z + m.nz * 2.2, p.x + m.nx * 4, p.z + m.nz * 4, .9); this.lamp('glow', p.x + m.nx * 1.9, 1.2, p.z + m.nz * 1.9, { c: '#5fd8b0', i: .8 }); return true; };
    const e = this.spots(R, 'N'), w = this.spots(R, 'W'), f = this.p(.5); place(f ? e : w) || place(f ? w : e); if (R.w + R.h > 14) place(f ? w : e);
  }
  crypts(R) { this.tombs(R, 9); this.sconces(R, 1); this.cornerTrees(R, .5); this.many(R, 1, (x, z) => this.put('statue', x, z, this.p(.5) ? 0 : H2)); this.many(R, 2, (x, z) => this.lantern(x, z)); this.scatter(R, 'grass', 36); this.scatter(R, 'bones', 3); this.splat(R, 'crack', 2, 1.6, 2.6); this.splat(R, 'leaves', 5, 2, 3); this.splat(R, 'mud', 3, 2, 4, .7); this.rubble(R, 4); this.lamp('moon', R.cx, 7, R.cz, { i: 1.1 }); }
  pre_opengraves(R) { const W = R.X1 - R.X0, D = R.Z1 - R.Z0, nx = Math.max(1, Math.floor((W - 5.4) / 3.4) + 1), sx = nx > 1 ? (W - 5.6) / (nx - 1) : 0; for (let i = 0; i < nx; i++) { const x = nx > 1 ? R.X0 + 2.8 + sx * i : R.cx; if (this.p(.85)) this.digSite(x, R.Z0 + 2.5, { wl: true }); } if (D > 12.4) for (let i = 0; i < nx; i++) if (this.p(.7)) this.digSite(nx > 1 ? R.X0 + 2.8 + sx * i : R.cx, R.Z0 + 8.4); }
  opengraves(R) { for (const c of this.corners(R)) this.p(.6) ? this.lantern(c.x, c.z, Math.atan2(c.dx, c.dz)) : this.putNear('tree2', c.x, c.z, this.r(6), {}, .6); this.many(R, 2, (x, z) => this.put('coffin', x, z, this.r(6.28))); this.tombs(R, 4); this.sconces(R, 2); this.scatter(R, 'grass', 22); this.scatter(R, 'bones', 7); this.rubble(R, 4); this.splat(R, 'mud', 4, 2.5, 4.5, .9); this.splat(R, 'blood', 1, 1.6, 2.4); this.lamp('moon', R.cx, 7, R.cz); }
  pre_grove(R) {
    const x = R.cx - .8 + this.r(-.4, .4), z = R.cz - .8 + this.r(-.4, .4); if (!this.put('bigTree', x, z, this.r(6))) return; for (const [dx, dz, y, i] of [[1.75, 1.2, 2.2, 1.2], [-.3, 2.1, 2.5, .9], [2.2, -.5, 2.6, .8]]) { this.lamp('lantern', x + dx, y - .05, z + dz, { i, r: 1.1 }); this.put('hangLantern', x + dx, z + dz, this.r(6), { ghost: true, y }); } for (const [dx, dz] of [[1.35, .5], [.4, 1.4], [1.1, 1.1]]) this.candles(x + dx, z + dz, .9); this.decal('leaves', x, z, 7);
  }
  grove(R) { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + this.r(.5), d = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - .9; this.putNear(this.pick(['tree', 'tree2', 'tree', 'boulder', 'tombBroken']), R.cx + Math.sin(a) * d, R.cz + Math.cos(a) * d, this.r(6), { s: this.r(.9, 1.15) }, .8); } this.sconces(R, 1); this.scatter(R, 'grass', 56, { s1: 1.6 }); this.scatter(R, 'shroom', 14, { s0: .7, s1: 1.4 }); for (let i = 0; i < 4; i++) this.lamp('wisp', this.r(R.X0 + 2, R.X1 - 2), .4, this.r(R.Z0 + 2, R.Z1 - 2)); this.splat(R, 'leaves', 11, 2, 3.6); this.scatter(R, 'bones', 4); this.rubble(R, 3); this.lamp('moon', R.cx + 2, 7, R.cz + 2, { i: 1.1 }); }
  pre_angel(R) { const x = R.cx - .4, z = R.cz - .4; if (!this.put('statue', x, z, PI / 4, { s: 1.5 })) return; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + .3; this.candles(x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, .9); } this.decal('ringstone', x, z, 6, { yaw: 0, a: .85 }); this.lamp('moon', x, 6, z, { i: 2.4, r: .75, c: '#a9c6ff' }); }
  angel(R) { const n = 14, d = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - .75; for (let i = 0; i < n; i++) { const a = i / n * 6.28; this.tomb(R.cx + Math.sin(a) * d, R.cz + Math.cos(a) * d, Math.abs(Math.sin(a)) > .72 ? (Math.sin(a) < 0 ? H2 : -H2) : Math.cos(a) < 0 ? 0 : PI); } this.tombs(R, 3); this.cornerTrees(R, .6); this.sconces(R, 2); this.scatter(R, 'grass', 36); this.splat(R, 'leaves', 5, 2, 3); }
  pre_pyre(R) { const x = R.cx - .8, z = R.cz - .8; if (this.put('pyre', x, z, this.r(6))) { this.lamp('bigfire', x, .9, z); this.decal('soot', x, z, 7); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + this.r(.5), d = this.r(2.3, 3.3); this.put('wrap', x + Math.sin(a) * d, z + Math.cos(a) * d, this.r(6.28), { ghost: true }); } } }
  pyre(R) { this.putNear('cart', R.X1 - 2.8, R.Z0 + 2.8, .9, {}, 1.4); this.tombs(R, 7); this.cornerTrees(R, .7); this.group(() => { const e = this.pick(this.spots(R, 'N')); if (e && this.put('crate', e.x, e.z + .62, .2, { wl: true })) this.put('crate', e.x + 1.1, e.z + .7, .5, { wl: true }); }); this.scatter(R, 'bones', 9); this.scatter(R, 'grass', 24); this.splat(R, 'blood', 3, 1.8, 3.2); this.rubble(R, 5); this.sconces(R, 1); }
  burial(R) {
    this.block(R.cx, R.cz, R.cx, R.cz, 6.4); const W = R.X1 - R.X0, D = R.Z1 - R.Z0, tx = R.X0 + 2.2, tz = R.Z0 + 2.2;
    if (this.put('bigTree', tx, tz, .4, { s: 1.15, loose: true })) for (const [dx, dz, y] of [[1.8, 1.3, 2.4], [.3, 2.3, 2.7]]) { this.lamp('lantern', tx + dx, y, tz + dz, { i: 1.3, r: 1.2 }); this.put('hangLantern', tx + dx, tz + dz, 1, { ghost: true, y: y + .05 }); }
    const t = R.portal; if (t) for (const k of [1, -1]) this.brazier(t.wx + t.nx * .95 + t.nz * 2.75 * k, t.wz + t.nz * .95 + t.nx * 2.75 * k, 'brazier', { s: 1.15, loose: true }); this.chestAt(R, true); this.sconces(R, 4);
    for (let x = R.X0 + 6.5; x < R.X1 - 2.4; x += 3.5) this.digSite(x, R.Z0 + 2.5, { wl: true }); for (let z = R.Z0 + 7; z < R.Z1 - 2; z += 3.4) this.group(() => this.put('openGrave', R.X1 - 1.35, z, H2, { wl: true }) && this.put('dirtPile', R.X1 - 1.4, z + 1.1, H2, { ghost: true })); for (let u = 1.2; u < W - 1; u += 1.6) if (this.p(.8)) this.tomb(R.X0 + u, R.Z1 - .75, PI); for (let u = 6; u < D - 1; u += 1.6) if (this.p(.75)) this.tomb(R.X0 + .75, R.Z0 + u, H2); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .35; this.lantern(R.cx + Math.sin(a) * 7.7, R.cz + Math.cos(a) * 7.2, a + PI); }
    this.tombs(R, 5); this.scatter(R, 'grass', 80, { s1: 1.5 }); this.scatter(R, 'bones', 12); this.splat(R, 'mud', 11, 3, 6, .8); this.splat(R, 'blood', 4, 2, 3.4); this.splat(R, 'leaves', 8, 2, 4); this.splat(R, 'drag', 2, 3, 4); this.lamp('moon', R.cx, 9, R.cz, { i: 2, r: 1.5, c: '#9ab8e8' }); this.decal('ringstone', R.cx, R.cz, 9, { yaw: 0, a: .75 }); const d = R.doors?.[0]; if (d) this.gate(d, R);
  }
  pre_burial(R) { this.portal(R); }
  gate(d, R) { const t = this.thing('gate', d.x - d.dx * .4, d.z - d.dz * .4, d.dx ? H2 : 0, { nocol: true, room: R.id }); t.w = d.w; const hx = Math.abs(d.dz) * d.w / 2, hz = Math.abs(d.dx) * d.w / 2, c = this.nav.add(t.x - hx, t.z - hz, t.x + hx, t.z + hz, .22, false); c.on = false; c.wall = true; t.col = [c]; return t; }

  // ── 수도원 방들 ──
  windows(R, n, cols) { const s = this.tallSpots(R).filter(e => !e.by), runs = [...new Set(s.map(e => e.run))].sort((a, b) => b.length - a.length); let c = 0; for (const run of runs) { const f = run.filter(e => s.includes(e)); if (f.length < 3) continue; for (let k = 1; k < f.length - 1 && c < n; k += 3) { const e = f[k]; if (e.used) continue; e.mod = 'window'; e.used = true; const v = this.i(0, 2); this.glass.push({ x: e.x, z: e.z, nx: e.nx, nz: e.nz, yaw: e.yaw, v: cols ?? v }); c++; } if (c >= n) break; } }
  dressWalls(R, tint = 0) { const s = this.tallSpots(R); for (const e of s) { if (e.used || e.by) continue; const k = this.r(); if (k < .16) this.banner(e, tint); else if (k < .24) { this.put('chainWall', e.x, e.z, e.yaw, { ghost: true }); e.used = true; } } }
  floorAge(R, k = 1) { this.splat(R, 'crack', Math.round(4 * k), 1.6, 3); this.splat(R, 'stain', Math.round(4 * k), 2, 4.5, .7); this.splat(R, 'moss', Math.round(3 * k), 2, 4, .8); this.rubble(R, Math.round(7 * k)); this.scatter(R, 'dust', Math.round(5 * k), { edge: 1.2 }); }
  /** 의식의 초점을 물체보다 먼저 잡아 둔다 */
  sanctum(R, f) { R.f0 = f; const a = this.altarAt(R, f); if (a && f.apse) R.apseUsed = true; return a; }
  altarAt(R, f, o = {}) { const off = f.apse ? 1.05 : 1; const a = this.put('altar', f.x + f.nx * off, f.z + f.nz * off, f.yaw, { loose: true }); if (a) { this.lamp('candles', a.x, 1.25, a.z, { i: 1.5, r: 1.2 }); for (const k of [1, -1]) { this.put('rack', a.x + f.nz * 2.1 * k + f.nx * .1, a.z + f.nx * 2.1 * k + f.nz * .1, f.yaw, { loose: true }) && this.lamp('candles', a.x + f.nz * 2.1 * k, 1.35, a.z + f.nx * 2.1 * k, { i: 1.3 }); } if (f.e) { f.e.used = true; f.e.mod = 'window'; this.glass.push({ x: f.e.x, z: f.e.z, nx: f.e.nx, nz: f.e.nz, yaw: f.e.yaw, v: 0 }); } } return a; }
  columns(R, inset, step) { inset = Math.max(inset, 2.74); const A = R.X1 - R.X0 >= R.Z1 - R.Z0, L = A ? R.X1 - R.X0 : R.Z1 - R.Z0, D = A ? R.Z1 - R.Z0 : R.X1 - R.X0, n = Math.max(2, Math.round((L - 4) / step) + 1), s = (L - 5.5) / (n - 1); for (let i = 0; i < n; i++) for (const v of [inset, D - inset]) { const u = 2.75 + i * s, x = A ? R.X0 + u : R.X0 + v, z = A ? R.Z0 + v : R.Z0 + u; if (this.p(.14)) { if (this.put('columnBroken', x, z, this.r(6))) { this.put('drum', x + 1.4, z + this.r(-.5, .9), this.r(6)); } } else this.put('column', x, z, 0); } }
  narthex(R) { this.clutter(R, ['barrel', 'crate'], 1); this.columns(R, 2.75, 5); this.windows(R, 2); this.sconces(R, 2); const d = R.doors?.[0]; this.put('rugLong', R.cx, R.cz, d && d.dx ? H2 : 0, { ghost: true }); this.decalRug(R.cx, R.cz); for (const c of this.corners(R)) { if (c.hi === 2) this.put('statue', c.x + .1, c.z + .1, PI / 4); else if (c.hi === 1) this.brazier(c.x, c.z); } this.dressWalls(R); this.floorAge(R); }
  decalRug(x, z) { if (this.p(.5)) this.decal('stain', x, z, 2.4, { a: .6 }); }
  pre_nave(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0, e = this.spots(R, A ? 'W' : 'N').sort((p, q) => Math.abs(A ? p.z - R.cz : p.x - R.cx) - Math.abs(A ? q.z - R.cz : q.x - R.cx))[0], f = R.apse && R.apse.n !== A ? this.focus(R) : e ? { x: e.x, z: e.z, yaw: e.yaw, nx: e.nx, nz: e.nz, e } : null; if (f && Math.abs(A ? f.z - R.cz : f.x - R.cx) < 2.2) this.sanctum(R, f); }
  nave(R) {
    const A = R.X1 - R.X0 >= R.Z1 - R.Z0, L = A ? R.X1 - R.X0 : R.Z1 - R.Z0, yaw = A ? H2 : 0, at = (u, v) => A ? [R.X0 + u, R.cz + v] : [R.cx + v, R.Z0 + u]; // u: 제단에서 멀어지는 방향
    this.put('rugLong', ...at(L * .5, 0), yaw, { ghost: true, s: 1, sy: 1 }); for (let i = 0; i < 6; i++) { const u = 4.7 + i * 1.36; if (u > L - 3.4) break; for (const s of [-1, 1]) { const [x, z] = at(u + this.r(-.04, .04), s * 2.72); if (this.p(.16)) this.put('pewBroken', x, z, yaw + this.r(-.5, .5) + PI, { ghost: true }); else this.put('pew', x, z, yaw + PI + this.r(-.05, .05)); } }
    this.columnsAt(R, A, L); this.windows(R, 4); this.sconces(R, 2); for (const c of this.corners(R)) if (c.hi < 2 && this.p(.7)) this.brazier(c.x, c.z, 'brazier', { i: .85 }); this.dressWalls(R); this.floorAge(R); this.scatter(R, 'books', 3);
  }
  columnsAt(R, A, L) { const D = (A ? R.Z1 - R.Z0 : R.X1 - R.X0) / 2; for (let u = 3; u < L - 2; u += 5) for (const s of [-1, 1]) { const v = s * (D - .62), x = A ? R.X0 + u : R.cx + v, z = A ? R.cz + v : R.Z0 + u; this.put('column', x, z, 0); } }
  pre_cloister(R) { if (this.put('well', R.cx, R.cz, this.r(6))) { this.lamp('moon', R.cx, 5, R.cz, { i: 2.6, r: .8, c: '#a5cdf0' }); this.lamp('wisp', R.cx, .9, R.cz, { c: '#4aa8ff', i: 1.4 }); } }
  cloister(R) {
    const q = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - 2.74; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { this.p(.2) ? this.put('columnBroken', R.cx + a * q, R.cz + b * q, 0) : this.put('column', R.cx + a * q, R.cz + b * q, 0); }
    this.decal('ringstone', R.cx, R.cz, 7.5, { yaw: 0, a: .9 }); this.sconces(R, 3); this.windows(R, 1); this.scatter(R, 'grass', 14, { s0: .6, s1: 1 }); this.splat(R, 'moss', 7, 2, 4.4); this.splat(R, 'leaves', 5, 2, 3); for (const c of this.corners(R)) if (this.p(.5)) this.put('statue', c.x, c.z, Math.atan2(c.dx, c.dz)); this.dressWalls(R, 1); this.floorAge(R, .7);
  }
  pre_refectory(R) { if (this.put('chandelier', R.cx + this.r(-.5, .5), R.cz + this.r(-.5, .5), this.r(6))) { this.decal('crack', R.cx, R.cz, 4.5); this.candles(R.cx + 1.3, R.cz + .6); this.candles(R.cx - .8, R.cz + 1.2); } }
  refectory(R) {
    const A = R.X1 - R.X0 >= R.Z1 - R.Z0, yaw = A ? 0 : H2, D = A ? R.Z1 - R.Z0 : R.X1 - R.X0; for (const s of [-1, 1]) this.group(() => { for (const u of [-1.86, 1.86]) { const v = s * (D / 2 - 1.12), x = A ? R.cx + u : R.cx + v, z = A ? R.cz + v : R.cz + u; if (this.put('table', x, z, yaw, { wl: true })) { if (this.p(.8)) { this.lamp('candles', x, 1.15, z); this.put('candles', x, z, 0, { ghost: true, y: .8, s: .8 }); } if (this.p(.85)) this.put('bench', x - (A ? 0 : s * .95), z - (A ? s * .95 : 0), yaw + this.r(-.07, .07), { wl: true }); } } });
    this.clutter(R, ['barrel', 'crate', 'barrel'], 2);
    this.sconces(R, 3); this.windows(R, 2); this.dressWalls(R); this.floorAge(R); this.scatter(R, 'plates', 7); this.splat(R, 'blood', 2, 1.6, 2.8);
  }
  library(R) {
    const T = this.tallSpots(R); T.forEach((e, i) => { if (i % 4 === 3) return; this.wallPut('shelf', e, .36, {}); }); this.sconces(R, 2, 'torch'); if (R.w >= 7 && R.h >= 7 && this.p(.55)) this.group(() => { const y = this.p(.5) ? 0 : H2, X = Math.cos(y), Z = Math.sin(y); for (const k of [-1, 1]) for (const f of [0, 1]) this.put('shelf', R.cx + k * X * 1 + (f ? 1 : -1) * Z * .3, R.cz + k * Z * 1 + (f ? 1 : -1) * X * .3, y + (f ? 0 : PI), { force: true }); });
    else for (const [x, z] of this.grid(R, .97, .5, .5, 2)) this.scribe(x, z);
    this.put('rug', R.cx, R.cz, this.p(.5) ? 0 : H2, { ghost: true }); this.scatter(R, 'books', 12); this.scatter(R, 'papers', 8); for (const c of this.corners(R)) if (c.hi < 2 && this.p(.7)) this.p(.5) ? this.put('lectern', c.x, c.z, Math.atan2(c.dx, c.dz)) : this.brazier(c.x, c.z, 'brazier', { i: .7 }); this.windows(R, 1); this.floorAge(R, .7); this.lamp('moon', R.cx, 5, R.cz, { c: '#ffb36a', i: .5 });
  }
  scribe(x, z) { if (!this.put('desk', x, z, this.pick([0, 0, .12, -.1]))) return; this.lamp('candles', x + .3, 1.1, z); this.put('candles', x + .33, z, 0, { ghost: true, y: .82, s: .6 }); if (this.p(.6)) this.put('books', x - .55, z - .2, this.r(6), { ghost: true, y: .82, s: .7 }); this.scatter({ X0: x - 1.6, X1: x + 1.6, Z0: z - 1.4, Z1: z + 1.8 }, 'papers', 1); }
  scriptorium(R) { for (const [x, z] of this.grid(R, .97, .5)) this.scribe(x, z); this.windows(R, 3); this.sconces(R, 2); const T = this.tallSpots(R); for (const e of T.slice(0, 3)) this.wallPut('shelf', e, .36); this.scatter(R, 'papers', 14); this.scatter(R, 'books', 6); this.dressWalls(R, 1); this.floorAge(R); for (const c of this.corners(R)) if (this.p(.5)) this.put('statue', c.x, c.z, Math.atan2(c.dx, c.dz)); }
  pre_chapel(R) { this.sanctum(R, this.focus(R)); }
  chapel(R) { const f = R.f0; this.put('rug', f.x + f.nx * 3.6, f.z + f.nz * 3.6, f.yaw, { ghost: true }); for (const c of this.corners(R)) c.hi === 2 ? this.put('statue', c.x, c.z, PI / 4) : this.p(.6) && this.brazier(c.x, c.z, 'brazier', { i: .8 }); for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const u = 5.6 + i * 1.4; this.put('pew', f.x + f.nx * u + f.nz * s * 2.6, f.z + f.nz * u + f.nx * s * 2.6, f.yaw + PI + this.r(-.1, .1)); } this.windows(R, 3); this.sconces(R, 1); this.dressWalls(R); this.floorAge(R, .8); this.splat(R, 'blood', 1, 2, 3); }
  pre_descent(R) { this.portal(R); }
  descent(R) {
    const t = R.portal; if (t) { for (const k of [1, -1]) { this.brazier(t.wx + t.nx * 1.15 + t.nz * 2.75 * k, t.wz + t.nz * 1.15 + t.nx * 2.75 * k, 'brazier', { loose: true }); this.put('statue', t.wx + t.nx * .8 + t.nz * 5.2 * k, t.wz + t.nz * .8 + t.nx * 5.2 * k, t.yaw, { s: 1.15, loose: true }); this.put('column', t.wx + t.nx * 6.2 + t.nz * 3.6 * k, t.wz + t.nz * 6.2 + t.nx * 3.6 * k, 0); this.put('column', t.wx + t.nx * 11.4 + t.nz * 3.6 * k, t.wz + t.nz * 11.4 + t.nx * 3.6 * k, 0); } this.put('rugLong', t.wx + t.nx * 5, t.wz + t.nz * 5, t.yaw, { ghost: true }); this.decal('rune', t.wx + t.nx * 8, t.wz + t.nz * 8, 6, { a: .9 }); this.lamp('moon', t.wx + t.nx * 8, 5, t.wz + t.nz * 8, { c: '#6fb4ff', i: 1.4 }); }
    this.windows(R, 2); this.sconces(R, 2); this.dressWalls(R); this.floorAge(R);
  }

  // ── 납골당 방들 ──
  niches(R, k = .45) { for (const e of this.tallSpots(R)) if (!e.used && !e.by && this.p(k)) { e.mod = 'niche'; e.used = true; } }
  gloom(R, c) { this.lamp('moon', R.cx, 5, R.cz, { c: c ?? '#3f7f78', i: .9 }); }
  chains(R, n) { for (let i = 0; i < n; i++) { const x = this.r(R.X0 + 1.5, R.X1 - 1.5), z = this.r(R.Z0 + 1.2, R.cz); if (this.nav.wallGap(x, z) < .8) continue; this.put('chainHang', x, z, this.r(6), { ghost: true, y: this.r(2.6, 3.3) }); } }
  stairs(R) { this.clutter(R, ['barrel', 'crate', 'coffin'], 2); this.columns(R, 2.75, 5); this.sconces(R, 2, 'torch'); this.niches(R); for (const c of this.corners(R)) c.hi === 1 ? this.brazier(c.x, c.z, 'green') : c.hi === 2 && this.put('statue', c.x, c.z, PI / 4); this.scatter(R, 'bones', 5); this.many(R, 1, (x, z) => this.put('sarc', x, z, this.pick([0, H2]))); this.floorAge(R); this.chains(R, 2); this.gloom(R); }
  /** 관은 벽에 머리를 대고 두 줄로, 넓은 방은 가운데에도 */
  pre_sarcophagi(R) {
    const A = R.X1 - R.X0 >= R.Z1 - R.Z0, L = A ? R.X1 - R.X0 : R.Z1 - R.Z0, D = A ? R.Z1 - R.Z0 : R.X1 - R.X0, n = 1 + Math.floor((L - 2.3) / 3.3), s = (L - 2.3) / (n - 1), one = (u, v, k) => { const x = A ? R.X0 + u : R.cx + v, z = A ? R.cz + v : R.Z0 + u, open = this.p(.32); if (!this.put(open ? 'sarcOpen' : 'sarc', x, z, (A ? (k < 0 ? 0 : PI) : (k < 0 ? H2 : -H2)) + this.r(-.03, .03), { wl: true })) return; if (this.p(.55)) this.candles(x + (A ? .8 : 0), z + (A ? 0 : .8), .9); if (open && this.p(.7)) this.lamp('wisp', x, .9, z, { c: '#7be0ae' }); };
    for (let i = 0; i < n; i++) for (const k of [-1, 1]) if (this.p(.9)) one(1.15 + s * i, k * (D / 2 - 1.62), k); if (D > 13.5) this.group(() => { one(L / 2, 0, -1); this.decal('ringstone', R.cx, R.cz, 6, { yaw: 0, a: .8 }); });
  }
  sarcophagi(R) { this.niches(R, .6); this.sconces(R, 2, this.p(.5) ? 'green' : 'torch'); for (const c of this.corners(R)) if (this.p(.5)) this.brazier(c.x, c.z, 'green', { i: .8 }); this.many(R, 2, (x, z) => this.brazier(x, z, 'green', { i: .9 })); this.scatter(R, 'bones', 7); this.floorAge(R); this.chains(R, 2); this.gloom(R); }
  ossuary(R) { for (const [x, z] of this.shuffle(this.grid(R, 1.26, .56)).slice(0, 1)) this.put('sarcOpen', x, z, H2, {});
    this.niches(R, .85); const q = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - 2.78; for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) if (this.p(.8)) this.put('bonePillar', R.cx + a * q, R.cz + b * q, this.r(6)); for (const c of this.corners(R)) this.put('skullPile', c.x, c.z, Math.atan2(c.dx, c.dz)) && this.candles(c.x + c.dx * .6, c.z + c.dz * .5); for (let i = 0; i < 5; i++) { const e = this.pick(this.tallSpots(R, false)); e && this.wallPut('skullPile', e, .45, { s: this.r(.7, 1), dx: this.r(-.5, .5), keepWall: 1 }); }
    if (this.brazier(R.cx, R.cz, 'green', { i: 1.25, s: 1.3 })) this.decal('soot', R.cx, R.cz, 3); this.sconces(R, 2, 'green'); this.scatter(R, 'bones', 16); this.scatter(R, 'skulls', 12); this.floorAge(R, .8); this.gloom(R, '#4f9a6a');
  }
  cages(R) { this.clutter(R, ['barrel', 'crate'], 1);
    for (let i = 0; i < 5; i++) { const x = this.r(R.X0 + 2, R.X1 - 2), z = this.r(R.Z0 + 1.2, R.cz - .4); if (this.nav.gap(x, z) > .8 && !this.props.some(p => p.t === 'cageHang' && Math.hypot(p.x - x, p.z - z) < 2.6)) { this.put('cageHang', x, z, this.r(6), { ghost: true, y: this.r(2.3, 2.9) }); this.decal('blood', x, z, this.r(1.6, 2.6)); } } for (let i = 0; i < 3; i++) this.put('cage', this.r(R.X0 + 1.5, R.X1 - 1.5), this.r(R.Z0 + 1.5, R.Z1 - 1.5), this.r(6)); this.chains(R, 6);
    this.put('slab', R.cx + 1, R.cz + .6, this.r(-.2, .2)) && this.decal('blood', R.cx + 1, R.cz + 1.2, 4); this.sconces(R, 2, 'torch'); for (const c of this.corners(R)) this.p(.6) && this.brazier(c.x, c.z, this.pick(['green', 'brazier']), { i: .85 }); this.niches(R, .3); this.splat(R, 'blood', 5, 1.6, 3.4); this.splat(R, 'drag', 2, 3, 4.5); this.scatter(R, 'bones', 8); this.floorAge(R, .8); this.gloom(R, '#7a3a30');
  }
  prison(R) { this.many(R, 1, (x, z) => this.put('slab', x, z, this.pick([0, H2])));
    const s = this.pick(['N', 'W']), e = this.spots(R, s, false); for (const q of e) { if (q.used) continue; const d = 2.1, bx = q.x + q.nx * d, bz = q.z + q.nz * d; if (q.at % 3 === 1 && this.p(.75)) continue; q.mod = 'niche'; q.used = true; const b = this.put('bars', bx, bz, q.yaw, { loose: true }); if (b && q.at % 3 === 0) this.put('bars', q.x + q.nx * 1.1 - q.nz * .98, q.z + q.nz * 1.1 - q.nx * .98, q.yaw + H2, { loose: true }); this.put('bones', q.x + q.nx * .8, q.z + q.nz * .8, this.r(6), { ghost: true }); }
    this.sconces(R, 2, 'torch'); this.put('cage', R.cx + 2.4, R.cz + 1, 0); for (const c of this.corners(R)) this.p(.6) && this.brazier(c.x, c.z, this.pick(['green', 'brazier']), { i: .85 }); this.niches(R, .2); this.chains(R, 4); this.splat(R, 'drag', 2, 3, 4.5); this.splat(R, 'blood', 3, 1.5, 3); this.scatter(R, 'bones', 8); this.floorAge(R); this.gloom(R);
  }
  ritual(R) {
    this.decal('rune', R.cx, R.cz, 8.6, { yaw: PI / 4 }); this.runeGlow = [...(this.runeGlow || []), { x: R.cx, z: R.cz, s: 8.6, c: '#8a3dff' }]; this.lamp('wisp', R.cx, .6, R.cz, { c: '#9a62e8', i: 1.3, r: 1.5 }); const n = 6, d = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - 1.9; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .26; this.brazier(R.cx + Math.sin(a) * d, R.cz + Math.cos(a) * d, 'violet', { i: .72, loose: true }); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; this.put('candles', R.cx + Math.sin(a) * 4.15, R.cz + Math.cos(a) * 4.15, 0, { ghost: true, s: .8 }); } for (const k of [0, 3, 6]) { const a = k / 9 * 6.283; this.lamp('candles', R.cx + Math.sin(a) * 4.15, .4, R.cz + Math.cos(a) * 4.15, { i: .8 }); } this.niches(R, .5); this.sconces(R, 1, 'violet'); this.splat(R, 'blood', 3, 2, 3.6); this.scatter(R, 'bones', 8); this.scatter(R, 'skulls', 6); this.floorAge(R, .6); this.chains(R, 3); this.gloom(R, '#5a3f9a');
  }
  embalm(R) { for (const [x, z] of this.grid(R, 1.21, .5)) { if (this.put('slab', x, z, this.r(-.1, .1))) { this.decal('blood', x, z + .5, 2.8); if (this.p(.5)) this.put('wrap', x, z, H2, { ghost: true, y: .86, s: .95 }); else { this.put('candles', x + .5, z, 0, { ghost: true, y: .86, s: .6 }); this.lamp('candles', x + .5, 1.1, z); } } } const T = this.tallSpots(R); for (const e of T.filter((_, i) => i % 3 === 0)) this.wallPut('shelf', e, .36, { tint: 1 }); this.sconces(R, 2, 'torch'); this.niches(R, .4); for (const c of this.corners(R)) this.p(.6) && this.brazier(c.x, c.z, 'green', { i: .8 }); this.splat(R, 'blood', 4, 1.6, 3); this.scatter(R, 'bones', 6); this.floorAge(R); this.chains(R, 3); this.gloom(R); }
  pre_gateDown(R) { this.portal(R); }
  gateDown(R) {
    const t = R.portal; if (t) for (const k of [1, -1]) { this.brazier(t.wx + t.nx * 1.15 + t.nz * 2.75 * k, t.wz + t.nz * 1.15 + t.nx * 2.75 * k, 'violet', { loose: true, s: 1.1 }); this.put('idol', t.wx + t.nx * 1 + t.nz * 5 * k, t.wz + t.nz * 1 + t.nx * 5 * k, t.yaw, { loose: true }); this.put('bonePillar', t.wx + t.nx * 7.4 + t.nz * 4.2 * k, t.wz + t.nz * 7.4 + t.nx * 4.2 * k, 0); this.put('sarc', t.wx + t.nx * 11.6 + t.nz * 4.4 * k, t.wz + t.nz * 11.6 + t.nx * 4.4 * k, t.yaw); }
    this.niches(R, .7); this.sconces(R, 2, 'green'); this.scatter(R, 'bones', 12); this.scatter(R, 'skulls', 10); this.splat(R, 'blood', 3, 2, 3.6); this.floorAge(R); this.chains(R, 5); this.gloom(R, '#54469a');
  }

  // ── 통로 ──
  passages() {
    if (this.skin === 'house') for (const c of this.corrs || []) for (let u = c.from + 1; u < c.to - .4; u += 1.1) this.arches.push({ x: this.wx(c.horiz ? u : c.s + c.w / 2), z: this.wz(c.horiz ? c.s + c.w / 2 : u), yaw: c.horiz ? H2 : 0, w: c.w * CELL });
    for (const c of this.corrs || []) {
      const es = this.edges.filter(e => e.room === -2 && (c.horiz ? e.cx >= c.from && e.cx < c.to && e.cz >= c.s && e.cz < c.s + c.w : e.cz >= c.from && e.cz < c.to && e.cx >= c.s && e.cx < c.s + c.w)), hi = es.filter(e => e.tall && !e.used), lo = es.filter(e => !e.tall); if (hi.length) { const e = hi[hi.length >> 1]; this.sconce(e, this.theme === 'crypt' && this.p(.55) ? 'green' : 'torch'); }
      const R = { X0: Math.min(...es.map(e => this.wx(e.cx))), X1: Math.max(...es.map(e => this.wx(e.cx + 1))), Z0: Math.min(...es.map(e => this.wz(e.cz))), Z1: Math.max(...es.map(e => this.wz(e.cz + 1))) }; if (!es.length) continue;
      this.scatter(R, this.outdoor ? 'grass' : 'dust', this.outdoor ? 8 : 3); if (this.theme === 'crypt') this.scatter(R, 'bones', 2); for (let k = 0; k < 4; k++) { const e = this.pick(es), t = this.r(-.8, .8); this.put(this.pick(['rubble1', 'rubble2']), e.x + e.nx * .3 + e.nz * t, e.z + e.nz * .3 + e.nx * t, this.r(6), { ghost: true, s: this.r(.7, 1.1) }); } if (this.p(.3)) this.decal(SCONCE2[this.skin] ? 'stain' : this.pick(['blood', 'drag']), (R.X0 + R.X1) / 2, (R.Z0 + R.Z1) / 2, 2.6, { yaw: c.horiz ? H2 : 0 }); this.decal(this.outdoor ? 'mud' : 'crack', (R.X0 + R.X1) / 2, (R.Z0 + R.Z1) / 2, 3); if (lo.length && this.p(.3)) { const e = this.pick(lo); this.urns(e.x + e.nx * .5, e.z + e.nz * .5, 2, .5); }
    }
  }
  /** 바깥 땅(야외): 못 가는 곳에 나무와 묘비를 심어 깊이감을 준다 */
  outside(kinds, step = 2.1) {
    const { W, H } = this, d = new Uint8Array(W * H).fill(99); for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (this.isF(x, z)) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const a = x + i, b = z + j; if (a >= 0 && b >= 0 && a < W && b < H) d[b * W + a] = Math.min(d[b * W + a], Math.max(Math.abs(i), Math.abs(j))); } this.outD = d;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const q = d[z * W + x]; if (q < 1 || q > 3) continue; const n = this.isF(x, z - 1) || this.isF(x - 1, z), px = this.wx(x) + 1 + this.r(-.6, .6), pz = this.wz(z) + 1 + this.r(-.6, .6); // n: 위쪽에 바닥이 있다 = 낮은 벽 바깥, 화면 앞을 가리지 않게 낮은 것만
      const front = (() => { for (let k = 1; k <= 3; k++) if (this.isF(x - k, z) || this.isF(x, z - k) || this.isF(x - k, z - k)) return true; return false; })(); if (front) { if (this.p(.5)) this.put(this.pick(['grass', 'grass', 'tombBroken', 'rubble2', 'tombCross', 'grass']), px + (n ? .4 : 0), pz + (n ? .4 : 0), this.r(6), { ghost: true, s: this.r(.8, 1.3), y: -.1 }); } else if (this.p(q === 1 ? .3 : .42)) this.put(this.pick(kinds), px - .4, pz - .4, this.r(6), { ghost: true, s: this.r(.9, 1.5) }); }
  }

  /** 실내: 난간 너머 심연에 부서진 기둥과 아치 */
  abyssal() { const { W, H } = this, far = (x, z, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.isF(x + i, z + j)) return false; return true; }, got = []; for (let k = 0; k < 900 && got.length < 34; k++) { const x = this.i(1, W - 2), z = this.i(1, H - 2); if (!far(x, z, 1) || far(x, z, 5) || got.some(q => Math.hypot(q[0] - x, q[1] - z) < 3)) continue; got.push([x, z]); if (this.p(.82)) this.put('voidPillar', this.wx(x) + 1, this.wz(z) + 1, this.r(6), { ghost: true, y: -this.r(1.6, 6.5), s: this.r(.7, 1.25) }); else if (far(x, z, 2)) this.put('voidArch', this.wx(x) + 1, this.wz(z) + 1, this.p(.5) ? 0 : H2, { ghost: true, y: -this.r(2.6, 5) }); } }
  /** 영웅(0.4m)만 비집고 들어갈 수 있는 틈을 막는다. 적이 못 닿는 안전지대 방지 */
  plug() { return OLD.has(this.areaId) ? this.plug0() : this.plugFine(); }
  plugFine() { const n = this.nav, S = .25, W = this.W * 8, H = this.H * 8, seen = new Uint8Array(W * H); let c = 0;
    for (let t = 0; t < 5; t++) { n.bake(this.start.x, this.start.z); seen.fill(0); const s = Math.floor((this.start.z - this.oz) / S) * W + Math.floor((this.start.x - this.ox) / S), q = [s], bad = []; seen[s] = 1; // 0.25m 격자로 영웅이 비집고 들어갈 자리를 모두 훑고, 적의 길에서 1.1m 넘게 떨어진 구석을 메운다
      while (q.length) { const i = q.pop(), x = this.ox + (i % W + .5) * S, z = this.oz + (((i / W) | 0) + .5) * S; for (const k of [i - 1, i + 1, i - W, i + W]) { if (seen[k]) continue; seen[k] = 1; const px = this.ox + (k % W + .5) * S, pz = this.oz + (((k / W) | 0) + .5) * S; if (n.floorAt(px, pz) && n.gap(px, pz) > .28) q.push(k); }
        const a = Math.floor((x - this.ox) / NODE), b = Math.floor((z - this.oz) / NODE); let ok = n.main[b * n.NW + a] === 1; for (let j = -2; j <= 2 && !ok; j++) for (let u = -2; u <= 2; u++) { const p = (b + j) * n.NW + a + u; if (!n.main[p]) continue; const mx = this.ox + (a + u + .5) * NODE, mz = this.oz + (b + j + .5) * NODE; if (Math.hypot(mx - x, mz - z) < 1.1 && n.wallGap((mx + x) / 2, (mz + z) / 2) > .06 && (!this.arena || n.gap((mx + x) / 2, (mz + z) / 2) > .38)) { ok = true; break; } } if (!ok) bad.push([x, z]); }
      let k = 0; for (const [x, z] of bad) { if (n.gap(x, z) < .15) continue; n.add(x, z, x, z, .24, false); k++; } c += k; if (!k) break; } this.plugs = c; }
  plug0() { const n = this.nav, m = new Uint8Array(n.clr.length); let c = 0; for (let t = 0; t < 3; t++) { n.bake(this.start.x, this.start.z); n.flood(this.start.x, this.start.z, .38, m); let k = 0; for (let i = 0; i < m.length; i++) { if (!m[i] || n.main[i]) continue; let ok = false; for (let j = -2; j <= 2 && !ok; j++) for (let q = -2; q <= 2; q++) if (n.main[i + j * n.NW + q] && j * j + q * q < 5) { ok = true; break; } if (ok) continue; n.add(this.ox + (i % n.NW + .5) * NODE, this.oz + (((i / n.NW) | 0) + .5) * NODE, this.ox + (i % n.NW + .5) * NODE, this.oz + (((i / n.NW) | 0) + .5) * NODE, .2, false); k++; } c += k; if (!k) break; } this.plugs = c; }
  // ── 물체·적 배치 ──
  populate() {
    const { def, rooms } = this, start = rooms.find(r => r.role === 'start'), end = rooms.find(r => r.role === 'end'), mains = rooms.filter(r => r.role === 'main'), sides = rooms.filter(r => r.role === 'side');
    const sp = this.nav.free(start.cx + 1.2, start.cz + 1.2, .9); this.start = { x: sp.x, z: sp.z, yaw: -PI * .75 };
    return { start, end, mains, sides };
  }
  features({ start, end, mains, sides }) { // 꾸미기 전에 자리부터 잡는 중요한 물체
    const { def } = this; this.block(start.cx + 1.2, start.cz + 1.2, start.cx + 1.2, start.cz + 1.2, 2.2);
    const wf = [[start.cx - 1.8, start.cz + 2.9], [start.cx + 3.2, start.cz - 1.6], [start.cx - 2.4, start.cz - 1], [start.cx, start.cz - 3]]; let ws = null; for (const [x, z] of wf) if ((ws = this.thing('waystone', x, z, PI / 4, { room: start.id }))) break; // 시작점 옆 이정표
    if (!ws) { const keep = this.R; this.R = seeded(this.seed * 17 + 5); for (let d = 2.6; d < 6 && !ws; d += .4) for (let k = 0; k < 16 && !ws; k++) { const x = start.cx + Math.sin(k * .393) * d, z = start.cz + Math.cos(k * .393) * d; ws = this.thing('waystone', x, z, PI / 4, { room: start.id }); } this.R = keep; if (!ws) return this.fail('waystone'); } // 네 자리가 다 막힌 지도: 둘레를 훑어 놓는다
    if (def.seals) { const c = [...this.shuffle(sides), ...this.shuffle(mains)].filter(r => r.type !== 'narthex'), use = []; for (const r of c) { if (use.length >= def.seals) break; use.push(r); }
      for (const R of use) { let t = null; const f = R.f0 || this.focus(R); R.f = f; if (R.type === 'cloister') { for (const [dx, dz] of [[-2.9, -2.9], [-3.3, 0], [0, -3.3]]) if ((t = this.thing('seal', R.cx + dx, R.cz + dz, PI / 4, { room: R.id }))) break; } else for (const off of [f.apse ? 4.3 : 4.1, 4.8, 5.4, 3.6]) if ((t = this.thing('seal', f.x + f.nx * off, f.z + f.nz * off, f.yaw, { room: R.id }))) break; for (let k = 0; k < 80 && !t; k++) t = this.thing('seal', this.r(R.X0 + 2.5, R.X1 - 2.5), this.r(R.Z0 + 2.5, R.Z1 - 2.5), 0, { room: R.id }); if (!t) return this.fail('seal'); R.seal = t; this.lamp('cold', t.x, 2.35, t.z, { fl: 0 }); t.lampI = this.lights.length - 1; this.decal('rune', t.x, t.z, 4.2); this.block(t.x, t.z, t.x, t.z, 1.6); } }
    // 시련의 제단 1곳: 되도록 길에서 벗어난 방. 중간 보스가 설 방은 마지막에 본다
    const boss = def.mid && this.midPick(mains, { x: start.cx, z: start.cz }), away = [...this.shuffle(sides), ...this.shuffle(mains.slice(1))]; let n = 0; for (const R of [...away.filter(q => q !== boss), ...away.filter(q => q === boss)]) { if (n) break; if (R.seal || R.shrine) continue; const f = this.focus(R); let t = null; for (const off of f.apse ? [1.1, 1.4] : [.72]) if ((t = this.thing('shrine', f.x + f.nx * off, f.z + f.nz * off, f.yaw, { room: R.id, loose: true }))) break; if (!t) continue; if (f.e) f.e.used = true; R.shrine = t; R.f = f; this.lamp('wisp', t.x + f.nx * .3, 1.5, t.z + f.nz * .3, { c: '#ffd27a', i: 2, r: 1.5 }); t.lampI = this.lights.length - 1; this.block(t.x, t.z, t.x + f.nx * 2, t.z + f.nz * 2, .9); n++; }
    // 봉인된 궤짝(정예 방)·상자
    this.eliteRooms = []; for (const R of [...this.shuffle(sides.filter(r => !r.seal && !r.shrine)), ...this.shuffle(sides.filter(r => r.seal || r.shrine)), ...mains.slice().reverse()]) { if (this.eliteRooms.length >= (def.elites || 0)) break; this.eliteRooms.push(R); }
    this.eliteRooms.slice(0, 2).forEach(R => { if (this.chestAt(R, true)) R.chest = 1; }); let c = 0; const want = this.i(4, 5); for (const R of [...sides, ...this.shuffle(mains)]) { if (c >= want) break; if (R.chest) continue; if (this.chestAt(R)) { R.chest = 1; c++; } } for (const R of this.shuffle([...sides, ...mains])) { if (c >= 3) break; if (this.chestAt(R)) { R.chest = 1; c++; } } if (n < 1 || c < 3) return this.fail('chest'); return true;
  }
  scatterUrns() { const spots = []; for (const R of this.rooms) { if (R.role === 'end' && this.theme === 'grave') { for (const c of this.corners(R)) spots.push([c.x, c.z]); continue; } for (const c of this.corners(R)) spots.push([c.x + c.dx * .4, c.z + c.dz * .4]); for (const e of this.shuffle(this.edges.filter(q => q.room === R.id)).slice(0, 4)) spots.push([e.x + e.nx * .6, e.z + e.nz * .6]); } for (let t = 0; t < 4 && this.urnN < 26 || t < 1; t++) for (const [x, z] of this.shuffle(spots)) { if (this.urnN >= this.urnMax) break; this.urns(x, z, this.i(1, 4), .95); } return this.urnN >= 25; }
  spawns({ start, end, mains, sides }) {
    const { def, nav } = this, P = this.packs, st = this.start; nav.bake(st.x, st.z); nav.updateFlow(st.x, st.z); // 시작점까지의 길이로 거리 판정
    const cand = new Map(), area = R => R.w * R.h, put = (kind, R, o = {}) => {
      let list = cand.get(R); if (!list) { list = []; for (let z = R.Z0 + .75; z < R.Z1; z += 1) for (let x = R.X0 + .75; x < R.X1; x += 1) { const n = nav.node(x, z); if (n >= 0 && nav.main[n] && nav.gap(x, z) > 1.15 && Math.hypot(x - st.x, z - st.z) > 14 && nav.pathLen(x, z) > 15 && !(R.doors || []).some(d => Math.hypot(d.x - x, d.z - z) < d.w / 2 + .9)) list.push([x, z]); } cand.set(R, list); }
      let b = null, bs = -1e9; for (const [x, z] of list) { let s = this.r(2.2), dm = 99; for (const p of P) dm = Math.min(dm, Math.hypot(p.x - x, p.z - z)); if (dm < (o.min ?? 5.2)) continue; s += Math.min(dm, 9); if (o.at) s -= Math.abs(Math.hypot(o.at.x - x, o.at.z - z) - (o.d ?? 2.6)) * 4; if (s > bs) { bs = s; b = [x, z]; } } if (!b) return null;
      const p = { id: kind + P.length, x: b[0], z: b[1], r: o.r ?? 2.2, room: R.id, kind }; P.push(p); R.n = (R.n || 0) + 1; return p;
    };
    this.place = put; if (def.boss) { const f = nav.free(end.cx - 1, end.cz - 1, 1.6); P.push({ id: 'boss', x: f.x, z: f.z, r: 1, room: end.id, kind: 'boss' }); }
    for (const R of this.rooms) if (R.seal) if (!put('seal', R, { at: R.seal, d: 2.4, min: 3 })) return false;
    for (const R of this.eliteRooms) if (!put('elite', R, { r: 2.6, min: 4.6 })) return false;
    const pool = this.rooms.filter(R => R !== start && !(R === end && def.boss)); const by = m => pool.slice().sort((a, b) => (a.n || 0) / area(a) * 50 - (b.n || 0) / area(b) * 50 + this.r(-.25, .25));
    for (let k = 0; k < (def.brutes || 0); k++) { let ok = null; for (const R of by()) if ((ok = put('brute', R, { r: 1.6 }))) break; if (!ok) return false; }
    let amb = this.theme === 'abbey' ? 1 : 2; for (let k = 0; k < (def.packs || 0); k++) { let ok = null; for (const min of [5.2, 4.2, 3.4]) { for (const R of by()) if ((ok = put('normal', R, { min }))) break; if (ok) break; } if (!ok) return false; const R = this.rooms[ok.room]; if (amb > 0 && (R.chest || R.type === 'opengraves' || R.type === 'sarcophagi') && k > 1) { ok.kind = 'ambush'; amb--; } } return true;
  }

  /** 중간 보스 방: 끝 방 바로 앞 방 가운데를 지름 9m 넘게 비운다. 다른 방의 배치가 흔들리지 않도록 다 놓은 뒤에 치우고, 난수도 따로 쓴다 */
  midPick(mains, st) { return mains.slice().reverse().find(r => !r.seal && Math.min(r.w, r.h) >= 6 && Math.hypot(r.cx - st.x, r.cz - st.z) > 16); }
  midRoom({ start, end, mains }) {
    const { nav } = this, P = this.packs, st = this.start, R = this.midPick(mains, st); if (!R) return this.fail('mid'); const { cx, cz } = R, D = 4.75;
    const near = c => { const q = c.l2 > 1e-6 ? Math.max(0, Math.min(1, ((cx - c.x0) * c.dx + (cz - c.z0) * c.dz) / c.l2)) : 0; return Math.hypot(cx - c.x0 - c.dx * q, cz - c.z0 - c.dz * q) - c.r; }, own = new Set(this.things.map(t => t.lampI).filter(i => i !== undefined)), gone = [], drop = new Set();
    for (const t of this.things) if (t.col.length && t.type !== 'gate' && t.col.some(c => near(c) < D)) { if (t.type !== 'urn') return this.fail('mid thing'); t.dead = true; t.col.forEach(c => drop.add(c)); this.urnN--; }
    this.things = this.things.filter(t => !t.dead); this.props = this.props.filter(p => { if (!p.col?.length || !p.col.some(c => near(c) < D)) return true; p.col.forEach(c => drop.add(c)); gone.push(p); return false; });
    this.props = this.props.filter(p => p.col?.length || (p.y || 0) > 2 || !gone.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.5 && (p.y > .25 || FLAT.has(p.t)))); this.lights.forEach((l, i) => { if (l.h && !own.has(i) && l.y < 3 && gone.some(q => Math.hypot(q.x - l.x, q.z - l.z) < 2.3)) l.i = l.h = l.fl = 0; });
    nav.caps = nav.caps.filter(c => !drop.has(c) && !(c.r <= .25 && !c.l2 && near(c) < D)); nav.bucket.length = 0; const old = nav.caps; nav.caps = []; for (let i = 0; i < this.W * this.H; i++) nav.bucket[i] = null; for (const c of old) { nav.caps.push(c); nav.link(c); }
    const keep = this.R; this.R = seeded(this.seed * 13 + 77); if (this.waters) this.waters = this.waters.filter(w => w.y < .1 || Math.hypot(w.x - cx, w.z - cz) > 3); if (this.steam) this.steam = this.steam.filter(q => q.y < .2 || Math.hypot(q.x - cx, q.z - cz) > 3); this.decal('ringstone', cx, cz, 9.4, { yaw: 0, a: .8 }); this.lamp('moon', cx, 6, cz, { c: this.midGlow, i: 1.7, r: 1.05 }); this.plugFine(); nav.bake(st.x, st.z); nav.updateFlow(st.x, st.z); R.mid = true;
    const move = P.filter(p => p.room === R.id && p.kind !== 'boss'), pool = this.rooms.filter(q => q !== start && q !== R && !(q === end && this.def.boss)); this.packs = P; for (const p of move) P.splice(P.indexOf(p), 1); let ok = true;
    for (const p of move) { let n = null; for (const min of [5.2, 4.2, 3.4, 2.8]) { for (const q of pool.slice().sort((a, b) => P.filter(e => e.room === a.id).length / (a.w * a.h) - P.filter(e => e.room === b.id).length / (b.w * b.h))) if ((n = this.place(p.kind, q, { min, r: p.r }))) break; if (n) break; } if (!n) { ok = false; break; } n.id = p.id; }
    P.push({ id: 'mid', x: cx, z: cz, r: 1, room: R.id, kind: 'mid' }); this.R = keep; return ok || this.fail('mid packs');
  }

  // ── 벽 모양 고르기 ──
  modules() {
    if (this.modules2()) return;
    const by = { grave: ['plain', 'plain', 'ivy', 'butt', 'niche'], abbey: ['plain', 'butt', 'plain', 'niche', 'plain'], crypt: ['plain', 'niche', 'butt', 'plain', 'niche'], belfry: ['plain', 'butt', 'niche'], camp: ['plain', 'plain', 'ivy'] }[this.theme] || ['plain', 'butt', 'niche'];
    for (const run of this.runs) { let broke = false; const L = run.length; run.forEach((e, i) => { if (e.mod) return; if (!e.tall) { e.mod = this.p(.16) && L > 3 && i > 0 && i < L - 1 ? 'lowBroken' : 'low'; return; } if (e.torch) { e.mod = 'plain'; return; } if (!broke && L > 4 && i > 0 && i < L - 1 && !e.used && !e.by && this.p(.13)) { e.mod = 'broken'; broke = true; const t = this.r(-.4, .4); this.put('rubble3', e.x + e.nx * .55 + e.nz * t, e.z + e.nz * .55 + e.nx * t, this.r(6), { ghost: true }); return; } const m = Math.abs(i - (L - 1) / 2) | 0; e.mod = e.used ? (this.p(.7) ? 'plain' : 'ivy') : by[(m + (run.v ??= this.i(0, 4))) % by.length]; }); }
  }

  // ── 지역별 ──
  dungeon() {
    const { def } = this; this.layout(); this.tidy(); this.walls(); this.frames(); this.setup(); const z = this.populate(); if (this.theme !== 'grave' && z.end.type) { /* 끝 방 문은 방 꾸밈에서 */ }
    for (const R of this.rooms) this['pre_' + R.type]?.(R); if (!this.features(z)) return false; for (const R of this.rooms) { this[R.type](R); this.fillDark(R, R.type === 'burial' ? 4 : 3); this.tints.push({ x: R.cx, z: R.cz, r: Math.max(R.w, R.h), k: R.type }); } if (!this.exit) return false; this.passages(); if (!this.scatterUrns()) return false; if (this.outdoor) this.outside(this.memory ? ['tree2', 'tree'] : ['tree', 'tree2', 'tree', 'crypt', 'obelisk', 'tombCross', 'tree2']);
    if (this.memory) this.memorySky(); else if (this.outdoor) ; else if (this.theme === 'city') this.rooftops(); else this.abyssal(); const sp = this.nav; this.plug(); sp.bake(this.start.x, this.start.z); const f = sp.free(this.start.x, this.start.z, .9); this.start.x = f.x; this.start.z = f.z; if (!this.spawns(z) || def.mid && !this.midRoom(z)) return false; this.modules(); return this.verify();
  }
  camp() {
    this.alloc(30, 24); const c = 11; for (let z = 0; z < 23; z++) for (let x = 0; x < 23; x++) { const dx = x - c, dz = z - c; if (Math.abs(dx) <= 5 && Math.abs(dz) <= 5 && Math.abs(dx) + Math.abs(dz) <= 8) this.set(x, z, 0); }
    for (let x = c - 2; x <= c + 1; x++) this.set(x, c - 6, 0); this.set(c + 5, c + 4, 0);
    for (let z = c - 2; z <= c + 5; z++) for (let x = c + 6; x <= c + 11; x++) if (x < c + 11 || z > c - 2 && z < c + 5) this.set(x, z, 1); this.set(c + 5, c + 5, 1); this.set(c + 4, c + 5, 0); // 동쪽 빈터: 허수아비가 서 있는 연습장
    this.tidy(); const Y = { id: 1, role: 'yard', type: 'camp', x: c + 6, z: c - 2, w: 6, h: 8, X0: this.wx(c + 6), Z0: this.wz(c - 2), X1: this.wx(c + 12), Z1: this.wz(c + 6), cx: this.wx(c + 9), cz: this.wz(c + 2), doors: [] }, R = { id: 0, role: 'start', type: 'camp', x: c - 5, z: c - 5, w: 11, h: 11, X0: this.wx(c - 5), Z0: this.wz(c - 5), X1: this.wx(c + 6), Z1: this.wz(c + 6), cx: 0, cz: 0, doors: [] }; R.cx = (R.X0 + R.X1) / 2; R.cz = (R.Z0 + R.Z1) / 2; this.rooms = [R, Y]; this.walls(); this.setup(); this.urnMax = 11; const { cx, cz } = R;
    this.portal(R, 'N') || (() => { throw new Error('camp gate'); })(); const t = R.portal; t.label = EXITN.camp; this.start = { x: cx + .9, z: cz + 5.4, yaw: -PI * .85 }; this.block(this.start.x, this.start.z, this.start.x, this.start.z, 1.4); this.block(cx - .2, cz - 2, t.wx, t.wz, 1.35); this.block(cx + .9, cz + 5.4, cx + .2, cz + 2.2, .7);
    // 연습장: 서는 자리(x, z)와 허수아비 셋
    this.yard = { x: cx + 15, z: cz + 4, spots: [[17.6, 1.5], [18.7, 4.7], [14.8, -.9]].map(([x, z]) => ({ x: cx + x, z: cz + z })) }; this.block(cx + .9, cz + 5.4, this.yard.x, this.yard.z, 1.35); this.block(this.yard.x, this.yard.z, this.yard.x, this.yard.z, 3.2); for (const s of this.yard.spots) this.block(s.x, s.z, s.x, s.z, 1.9);
    this.put('bonfire', cx, cz, 0, { force: true }); this.lamp('bigfire', cx, .8, cz, { fl: 1.3 }); this.decal('soot', cx, cz, 5, { a: .8 }); this.put('pot', cx, cz, .3, { ghost: true });
    const N = (id, x, z, y) => this.thing('npc', cx + x, cz + z, y, { npc: id, force: true, room: 0 }); N('nun', -2.7, -3.5, .55); N('smith', 5.1, -3.7, -.9); N('boy', -2.8, 1.5, 2.1); // 수녀는 문 옆 기도석, 대장장이는 화덕, 소년은 모닥불 곁
    this.thing('anvil', cx + 4.2, cz - 2.7, -.7, { force: true, room: 0 }); this.put('forge', cx + 7.2, cz - 4.9, -.75, { force: true }); this.lamp('brazier', cx + 6.7, 1.05, cz - 4.4, { fl: .4, i: .75 }); this.thing('waystone', cx - 4.4, cz + 5.7, 1.4, { force: true, room: 0 }); this.lamp('wisp', cx - 4.1, 1.5, cz + 5.9, { c: '#6ec8ff', i: 1.8, r: 1.4 });
    this.thing('board', cx - 1.7, cz + 6.6, .72, { force: true, room: 0 }); this.lamp('lantern', cx - 1.25, 2.3, cz + 7.1, { fl: 0, i: 1.1, r: 1.1 }); // 처음 서는 자리 바로 곁의 랭킹 게시판
    this.put('shrineSmall', cx - 4.9, cz - 5.2, .7, { ghost: true }); this.nav.add(cx - 4.9, cz - 5.2, cx - 4.9, cz - 5.2, .7); this.lamp('candles', cx - 4.6, .9, cz - 4.7, { i: 1.4, r: 1.3 }); this.put('rug', cx - 2.9, cz - 3.4, .7, { ghost: true, s: .62 });
    const P = (a, x, z, y, o) => o?.ghost ? this.put(a, cx + x, cz + z, y, o) : this.putNear(a, cx + x, cz + z, y, { wl: true, ...o }, 3);
    P('tent', -7.9, -1.4, 1.35); P('tent', -8.1, 3.4, 1.8, { tint: 1 }); P('tent', 4.3, -8.6, -.3, { tint: 1 }); P('tentSmall', 21, 8.6, -2.3, { tint: 1 }); P('tentSmall', 6.6, 9.1, -2.6); P('cart', -4.8, 9.2, 2.6); this.group(() => { if (P('table', 5.4, 1.6, .3, { wl: true })) { const q = this.props[this.props.length - 1]; this.put('bench', q.x + .52, q.z + .84, .55, { wl: true }); this.put('bench', q.x - .5, q.z - .82, .6, { wl: true }); this.put('candles', q.x, q.z, 0, { ghost: true, y: .8, s: .8 }); this.lamp('candles', q.x, 1.2, q.z, { i: 1.3 }); } });
    P('log', -1.7, 2.1, 2.4); P('log', 2.5, -.6, 1.4); for (const [x, z, y] of [[-5.3, .9, 1.2], [6.2, .9, -1.3], [-4.9, -1.9, 1.5]]) P('bedroll', x, z, y, { ghost: true }); this.clutter(R, ['barrel', 'crate', 'barrel'], 5); P('weapons', 2.6, -6.2, .1, { ghost: true }); for (const [x, z] of [[7.9, -2.9], [-8.6, .9], [21.4, -2.4], [12.6, 9.6], [-6.3, 7.6]]) P('sacks', x, z, this.r(6), { ghost: true });
    for (const [x, z, y] of [[-1.6, -6.4, .15], [8.8, 7.9, 2.9], [-6.3, 5.1, 1.35 + H2 * 2], [18, -3.6, .1]]) { P('stringLight', x, z, y, { ghost: true }); for (const k of [-1.4, 1.4]) this.lamp('lantern', cx + x + Math.cos(y) * k, 2.35, cz + z - Math.sin(y) * k, { fl: 0, i: .75, r: .9 }); }
    for (const k of [1, -1]) this.brazier(t.wx + 2.9 * k, t.wz + 1.1, 'brazier', { loose: true, i: .8 }); for (const [x, z, y] of [[-7.8, -6, .8], [10.2, -5.6, -1.2], [2.4, 9.8, 3], [22.2, 6.4, -1.6], [15.6, 10, 3]]) P('lantern', x, z, y) && (q => this.lamp('lantern', q.x + Math.sin(y) * .42, 1.72, q.z + Math.cos(y) * .42))(this.props[this.props.length - 1]); this.sconces(R, 2); this.sconces(Y, 2); P('weapons', 12.6, -4.4, .1, { ghost: true }); P('rack', 15.2, -4.2, 0); this.clutter(Y, ['barrel', 'crate', 'crate'], 3); for (const [x, z] of [[11.8, -3.3], [21.6, .6]]) this.brazier(cx + x, cz + z, 'brazier', { loose: true, i: .95 }); this.lamp('moon', this.yard.x + 1.5, 9, this.yard.z - .5, { i: 1.7, r: 1.7 }); this.lamp('moon', cx + 9.5, 9, cz + 3.5, { i: 1.1, r: 1.3 });
    this.scatter(R, 'grass', 60, { s1: 1.4 }); this.scatter(Y, 'grass', 22, { s1: 1.3 }); this.splat(Y, 'mud', 5, 2.5, 4.5, .7); this.rubble(Y, 3); this.splat(R, 'mud', 7, 2.5, 5, .6); this.splat(R, 'leaves', 9, 2, 3.6); this.rubble(R, 7); this.lamp('moon', cx, 9, cz, { i: .9, r: 2 }); this.urns(cx + 9.4, cz - 5, 3); this.urns(cx - 9.2, cz + 1, 3); this.urns(cx + 3.4, cz + 9.6, 3); this.urns(cx + 21, cz - 3.4, 3); this.paths.push({ x0: c + 1.4, z0: c + 3.2, x1: c + 8, z1: c + 2.4 }, { x0: c + .5, z0: c + .5, x1: c, z1: c - 6 }, { x0: c + .5, z0: c + .5, x1: c + 1, z1: c + 4 }, { x0: c + .5, z0: c + .5, x1: c - 2, z1: c + 3 }, { x0: c + .5, z0: c + .5, x1: c + 3.5, z1: c - 1.6 });
    this.outside(['tree', 'tree2', 'boulder', 'tree', 'tree2']); this.towerAt(cx - 5.1, cz - 2.5); this.plug(); this.nav.bake(this.start.x, this.start.z); this.modules(); return this.verify();
  }
  belfry() {
    const W = 27, H = 29, c = 13, zc = 12, RR = 13; this.alloc(W, H); this.ox = -(c * 2 + 1); this.oz = -(zc * 2 + 1); this.arena = { x: 0, z: 0, r: RR }; const inA = (x, z) => { const px = this.wx(x), pz = this.wz(z), qx = Math.max(px, Math.min(0, px + 2)), qz = Math.max(pz, Math.min(0, pz + 2)); return Math.hypot(qx, qz) < RR; };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (inA(x, z)) this.set(x, z, 0); for (let z = zc + 6; z < H - 2; z++) for (let x = c - 1; x <= c + 1; x++) { this.set(x, z, inA(x, z) ? 0 : 1); }
    const zE = this.wz(H - 2), A = { id: 0, role: 'end', type: 'arena', x: 0, z: 0, w: 13, h: 13, X0: -9, Z0: -9, X1: 9, Z1: 9, cx: 0, cz: 0, doors: [{ x: 0, z: 13, dx: 0, dz: -1, w: 6, to: 1 }] }, B = { id: 1, role: 'start', type: 'approach', x: c - 1, z: zc + 7, w: 3, h: H - 9 - zc, X0: -3, X1: 3, Z0: 14, Z1: zE, cx: 0, cz: (14 + zE) / 2, doors: [] }; this.rooms = [A, B]; this.walls((x, z) => inA(x, z)); this.nav = null; this.setup(); this.keep.length = 0; this.urnMax = 36;
    // 원형 벽: 28각형. 뒤쪽 절반은 높고 앞쪽은 낮다
    const N = 28, ha = PI / N, ap = RR + .02, len = 2 * ap * Math.tan(ha); for (let i = 0; i < N; i++) { const a = (i + .5) / N * 2 * PI, x = Math.sin(a) * ap, z = Math.cos(a) * ap; if (z > 0 && Math.abs(x) < 3.4) continue; const f = Math.cos(a - PI / 4), tall = f < -.05; this.segs.push({ x, z, yaw: a + PI, w: len, tall, i, a, mod: tall ? ((this.theme === 'mirror' ? ['plain', 'butt', 'niche', 'door'] : ['plain', 'butt', 'niche', 'butt'])[i % 4]) : 'low' }); const b0 = a - ha, b1 = a + ha, q = (RR + .45) / Math.cos(ha); this.nav.add(Math.sin(b0) * q, Math.cos(b0) * q, Math.sin(b1) * q, Math.cos(b1) * q, .45, tall).wall = true; this.posts.push({ x: Math.sin(b1) * (ap / Math.cos(ha) + .22), z: Math.cos(b1) * (ap / Math.cos(ha) + .22), tall: Math.cos(b1 - PI / 4) < .06, yaw: b1, seed: this.r() }); }
    for (const s of [-1, 1]) { this.nav.add(s * 3.5, 12, s * 3.5, 14.2, .5, false).wall = true; this.posts.push({ x: s * 3.35, z: 12.9, tall: s < 0, seed: this.r(), big: 1 }); this.segs.push({ x: s * 3, z: 13.6, yaw: s < 0 ? H2 : -H2, w: 1.6, tall: s < 0, mod: s < 0 ? 'plain' : 'low', a: 0 }); }
    const tower = !!this.def.tower; this.start = { x: 0, z: zE - 2.6, yaw: PI }; if (!tower) this.thing('waystone', -1.9, zE - 1.4, .8, { force: true, room: 1 }); this.lamp('wisp', -1.7, 1.5, zE - 1.2, { c: '#6ec8ff', i: 1.8, r: 1.4 }); if (!tower) this.gate({ x: 0, z: 13.2, dx: 0, dz: -1, w: 6 }, A);
    const back = -PI * .75, at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r]; if (!tower && this.theme === 'belfry') { const [x, z] = at(back, 8.5), t = this.thing('bell', x, z, PI / 4, { nocol: true, room: 0, r: 1.7 }); t.y = 1.9; this.lamp('moon', x + 1, 5, z + 1, { c: '#ff6a3c', i: 1.9, r: .95 }); this.decal('ringstone', x, z, 6, { yaw: 0, a: .7 }); }
    // 출구: 뒤쪽 벽, 심장 왼편. 보스를 쓰러뜨리면 열린다
    { const k = this.segs.filter(s => s.tall && s.w > 2).sort((p, q) => Math.abs(Math.atan2(Math.sin(p.a - back - .62), Math.cos(p.a - back - .62))) - Math.abs(Math.atan2(Math.sin(q.a - back - .62), Math.cos(q.a - back - .62))))[0]; k.mod = 'none'; const nx = -Math.sin(k.a), nz = -Math.cos(k.a), t = this.thing('exit', k.x + nx * .7, k.z + nz * .7, k.yaw, { nocol: true, room: 0 }); t.wx = k.x; t.wz = k.z; t.nx = nx; t.nz = nz; t.narrow = k.w / 4; this.exit = { x: k.x + nx * 1.4, z: k.z + nz * 1.4 }; this.block(k.x, k.z, k.x + nx * 3, k.z + nz * 3, 1.5); A.portal = t; }
    if (this.theme !== 'belfry') this['arena_' + this.theme](at, back); else {
    this.block(0, 13.5, 0, 8.6, 2.6); this.block(0, 0, 0, 0, 9.2); for (let i = 0; i < 8; i++) { const a = back + PI + (i + .5) / 8 * 2 * PI, [x, z] = at(a, 11.75); if (this.put('brazierBig', x, z, a, { loose: true })) this.lamp('ember', x, 1.5, z, { i: Math.cos(a - back) > 0 ? 1 : .8 }); }
    for (const s of this.segs) if (s.mod === 'plain' && s.w > 2) { const nx = -Math.sin(s.a), nz = -Math.cos(s.a); this.put('banner', s.x, s.z, s.yaw, { ghost: true, tint: 2, s: 1.15 }); void nx; void nz; } for (let i = 0; i < 9; i++) { const a = back + this.r(-1.5, 1.5), [x, z] = at(a, this.r(7.5, 12)); this.put(i % 2 ? 'chainHang' : 'hookBig', x, z, this.r(6), { ghost: true, y: this.r(2.8, 4.2), s: 1.2 }); }
    for (let i = 0; i < 26; i++) { const a = this.r(6.283), [x, z] = at(a, this.r(11, 12.5)); if (this.nav.gap(x, z) > .15) this.put(this.pick(['rubble1', 'rubble2', 'bones', 'skulls', 'rubble1']), x, z, this.r(6), { ghost: true, s: this.r(.7, 1.3) }); } for (let i = 0; i < 9; i++) { const a = this.r(6.283), [x, z] = at(a, this.r(3, 11)); this.decal(this.pick(['crack', 'stain', 'blood', 'crack']), x, z, this.r(2, 4)); }
    this.put('gear', ...at(back + 1.15, 11.9), back + 1.15 + PI, { loose: true }); this.put('brokenCage', ...at(back - 1.25, 12), 1, { loose: true }); for (let i = 0; i < 8; i++) { const a = back + PI + (i + 1) / 8 * 2 * PI; if (Math.cos(a) > .85) continue; for (const [u, v] of [[0, 0], [.75, 0], [-.75, 0], [-.38, .72], [.38, .72], [1.5, 0], [-1.5, 0]].slice(0, this.i(4, 7))) { const [x, z] = at(a + (u + this.r(-.03, .03)) / 12.4, 12.4 - v); if (this.urnN < this.urnMax && this.thing('urn', x, z, this.r(6.28), { loose: true })) this.urnN++; } } // 화로 사이마다 항아리 무리
    for (let k = 0; k < 80 && this.urnN < 27; k++) this.urns(this.p(.5) ? 2.55 : -2.55, this.r(15, zE - 5), this.i(1, 3), .5);
    for (const e of this.edges.filter(q => q.side === 'W' && q.room === 1)) if (e.at % 3 === 1) this.sconce(e); this.put('rugLong', 0, 20, 0, { ghost: true, tint: 2 }); const S = this.rooms[1]; this.rubble(S, 8); this.scatter(S, 'dust', 6); this.splat(S, 'crack', 3, 2, 3); for (const z of [16.6, 22.2]) this.put('statue', 2.35, z, -H2, { loose: true }); this.lamp('moon', 0, 11, 0, { i: 1.1, r: 1.9, c: '#7ea6ff' });
    }
    if (this.theme !== 'mirror') this.abyssal(); this.plug(); this.nav.bake(this.start.x, this.start.z); if (this.def.boss) { const f = this.nav.free(-2, -2, 1.6); this.packs.push({ id: 'boss', x: f.x, z: f.z, r: 1, room: 0, kind: 'boss' }); } this.modules(); return this.urnN >= 25 && this.verify();
  }
  /** 모든 자리가 시작점에서 닿는지 */
  verify() {
    const n = this.nav, st = this.start; n.bake(st.x, st.z); if (n.blocked(st.x, st.z, .6)) return this.fail('start'); const big = new Uint8Array(n.clr.length); n.flood(st.x, st.z, .85, big); this.big = big;
    const touch = (m, x, z, r) => { const k = Math.ceil(r / NODE), a = Math.floor((x - this.ox) / NODE), b = Math.floor((z - this.oz) / NODE); for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const p = a + i, q = b + j; if (p < 0 || q < 0 || p >= n.NW || q >= n.NH || !m[q * n.NW + p]) continue; if (Math.hypot(this.ox + (p + .5) * NODE - x, this.oz + (q + .5) * NODE - z) <= r) return true; } return false; };
    for (const p of this.packs) if (n.blocked(p.x, p.z, 1) || !touch(big, p.x, p.z, .8)) return this.fail('pack'); if (!touch(big, this.exit.x, this.exit.z, .8)) return this.fail('exit'); for (const t of this.things) { if (t.type === 'gate' || t.type === 'bell') continue; if (!touch(n.main, t.x, t.z, t.r + 1.1)) { if (t.type === 'urn') { if (OLD.has(this.areaId)) t.col.forEach(c => n.toggle(c, false)); /* 새 지역은 자리를 막아 둔다: 비우면 항아리 틈에 못 나오는 구멍이 생긴다 */ t.dead = true; this.urnN--; continue; } return this.fail(t.type); } }
    this.things = this.things.filter(t => !t.dead); for (const R of this.rooms) for (const d of R.doors || []) if (!touch(big, d.x, d.z, 1.2)) return this.fail('door'); const u = this.things.filter(t => t.type === 'urn').length, cnt = k => this.things.filter(t => t.type === k).length; if (this.def.packs && (cnt('chest') < 3 || cnt('bigchest') < 1 || cnt('shrine') < 1 || cnt('seal') !== (this.def.seals || 0))) return this.fail('count');
    for (const t of this.things) if (t.type !== 'gate' && t.type !== 'bell' && t.type !== 'exit') { for (const c of t.col) c.on = false; const q = n.gap(t.x, t.z), bad = t.col.length && q < Math.max(.24, t.col[0].r * .6); for (const c of t.col) c.on = true; if (bad) return this.fail('overlap ' + t.type); }
    // 덩치 큰 적이 길을 따라 정말로 걸어 나오는지(좁은 틈으로 이끌려 서 버리는 드문 지도를 거른다)
    n.updateFlow(st.x, st.z); for (const p of this.packs) if (p.kind === 'brute' || p.kind === 'boss' || p.kind === 'mid') { const r = p.kind === 'brute' ? .85 : 1, e = { x: p.x, z: p.z }, o = { x: 0, z: 0 }; let k = Math.min(400, n.pathLen(e.x, e.z)) * 7 + 90; while (k-- > 0 && Math.hypot(e.x - st.x, e.z - st.z) > 1.2) { n.flow(e.x, e.z, o, r); n.move(e, o.x * .2, o.z * .2, r); } if (k <= 0) return this.fail('big walk'); }
    return this.areaId === 'camp' || u >= 25 && u <= 40 || this.fail('urn');
  }
  /** 다 지은 뒤에 얹는 눈요기: 그릇·사슬. 부딪히지 않고, 배치에 쓰는 난수도 건드리지 않는다 */
  vessels(seed) {
    const r = seeded(seed * 7 + 3), P = (t, x, z, yaw, s = 1) => this.props.push({ t, x, z, y: 0, yaw, s }), clear = (x, z, d) => !this.things.some(t => Math.hypot(t.x - x, t.z - z) < d) && !this.props.some(p => p.col?.length && Math.hypot(p.x - x, p.z - z) < d + .25);
    if (this.arena && this.theme !== 'belfry') return; if (this.arena) { const back = -PI * .75; for (const [a, d, t, s] of [[.42, 12.2, 'vesselBroken', 1.1], [-.2, 12.35, 'vessel1', 1.15], [.13, 12.3, 'vessel0', 1.2], [-.62, 12.1, 'vesselBroken', 1], [.95, 12.3, 'vessel0', 1.1], [-.95, 12.25, 'vessel1', 1.1], [1.75, 12.3, 'vesselBroken', 1.1], [-1.75, 12.3, 'vessel0', 1.1], [2.5, 12.3, 'vessel1', 1], [-2.5, 12.2, 'vesselBroken', 1.1]]) { const q = back + a, x = Math.sin(q) * d, z = Math.cos(q) * d; if (clear(x, z, .7) && Math.hypot(x - this.exit.x, z - this.exit.z) > 2) P(t, x, z, q + PI + (r() - .5) * .6, s); } let n = 2; for (const a of [1.1, -1.35, .75, -.8, 2.05, -2.05, 1.5, -1.55, 2.3, -2.7]) { if (!n) break; const q = back + a, x = Math.sin(q) * 11.95, z = Math.cos(q) * 11.95; if (!clear(x, z, .85) || Math.hypot(x - this.exit.x, z - this.exit.z) < 2.4) continue; P('brokenCage', x, z, r() * 6.28, 1.05); n--; } return; }
    if (this.theme === 'crypt') { let k = seed % 3; for (const p of [...this.props]) if (p.t === 'sarc' || p.t === 'sarcOpen') P('plate' + k++ % 3, p.x, p.z, p.yaw, p.s); }
    if (this.memory || this.theme !== 'abbey' && this.theme !== 'crypt') return; for (const R of this.rooms) { let n = this.theme === 'crypt' ? ({ embalm: 4, ritual: 3, sarcophagi: 2, prison: 2 }[R.type] || 0) : R.seal ? 3 : 0; if (!n) continue; const S = [...this.spots(R, 'N'), ...this.spots(R, 'W')].filter(e => !e.by && e.mod !== 'none' && e.mod !== 'butt' && e.mod !== 'niche').map(e => [r(), e]).sort((a, b) => a[0] - b[0]); for (const [k, e] of S) { if (n <= 0) break; const x = e.x + e.nx * .36, z = e.z + e.nz * .36; if (!clear(x, z, .75)) continue; if (R.seal && n === 3) P('chainWall', e.x + e.nx * .02, e.z + e.nz * .02, e.yaw); P(k < .3 ? 'vesselBroken' : k < .62 ? 'vessel1' : 'vessel0', x, z, e.yaw + (r() - .5) * .3, .92); n--; } }
  }
  fail(w) { this.why = w; return false; }
}
/** 조건을 만족할 때까지 씨앗을 조금씩 바꿔 다시 만든다 */
Object.assign(Gen.prototype, METHODS);
export function generate(areaId, seed = 1, { theme } = {}) {
  for (let t = 0; t < 60; t++) { const g = new Gen(areaId, seed + t * 100003, theme); const ok = areaId === 'camp' ? g.camp() : g.def.arena ? g.belfry() : g.dungeon(); if (ok) { g.tries = t + 1; g.vessels(seed); return g; } } throw new Error('지역 생성 실패 ' + areaId + ' ' + seed);
}
