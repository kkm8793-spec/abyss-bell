// 2·3장 지역의 방 꾸밈(순수 계산). level-gen의 Gen에 얹는다: this = Gen.
const PI = Math.PI, H2 = PI / 2, Q = Math.SQRT1_2;
export const PROPS2 = {
  towerGate: { col: [[0, 0, 0, 0, 1.2]], tall: 1 },
  bedSleep: { col: [[0, -.55, 0, .55, .55]] }, bedEmpty: { col: [[0, -.55, 0, .55, .55]] }, matSleep: { col: [[0, -.6, 0, .6, .36]] }, dozer: { col: [[0, 0, 0, .5, .32]] }, lampPost: { col: [[0, 0, 0, 0, .18]] }, lampLit: { col: [[0, 0, 0, 0, .18]] }, lampHeap: { col: [[0, 0, 0, 0, .78]] }, stall: { col: [[-.75, 0, .75, 0, .6]] }, basket: { col: [[0, 0, 0, 0, .3]] }, washTub: { col: [[0, 0, 0, 0, .58]] },
  laundry: { col: [[-2.3, 0, -2.3, 0, .1], [2.3, 0, 2.3, 0, .1]] }, pumpWell: { col: [[0, 0, 0, 0, 1.12]] }, sleepLady: { col: [[-.8, 0, .8, 0, .95]] }, cradle: { col: [[0, -.2, 0, .2, .38]] }, handcart: { col: [[0, -.4, 0, .6, .7]] }, dozeTable: { col: [[0, 0, 0, 0, 1.05]] },
  bathCol: { col: [[0, 0, 0, 0, .52]], tall: 1 }, washSet: { col: [[-.1, 0, .2, .1, .32]] }, pails: { col: [[0, 0, 0, 0, .42]] }, towelRack: { col: [[-.75, 0, .75, 0, .16]] }, slabSleep: { col: [[-.75, 0, .75, 0, .48]] }, tubSleep: { col: [[0, 0, 0, 0, .95]] }, boiler: { col: [[0, 0, 0, 0, 1]], tall: 1 }, hotStones: { col: [[0, 0, 0, 0, .52]] }, tierBench: { col: [[-.55, 0, .55, 0, .62]] }, screen: { col: [[-1, 0, 1, 0, .16]] }, poolRim: { col: [[0, 0, 0, 0, 2.15]] },
  greatBed: { col: [[-3, -.3, 3, -.3, 1]] }, heap: { col: [[0, 0, 0, 0, .9]] }, pillowPile: { col: [[0, 0, 0, 0, .7]] }, nightLamp: { col: [[0, 0, 0, 0, .28]] }, oldDoor: { col: [[-.6, 0, .6, 0, .14]] }, doorRow: { col: [[0, -1.4, 0, 1.4, .78]] }, hearth: { col: [[-.7, 0, .7, 0, .62]] }, teaTable: { col: [[0, 0, 0, 0, 1.1]] }, clockTall: { col: [[-.12, 0, .12, 0, .28]] }, greatMirror: { col: [[-1.2, 0, 1.2, 0, .55]] }, shardPile: { col: [[0, 0, 0, 0, .55]] }, isleTomb: { col: [[0, 0, 0, 0, .66]] }, isleTree: { col: [[0, 0, 0, 0, .8]] },
};
/** 그림자를 드리우는 높이(라이트맵) */
export const HT2 = { towerGate: 9, bedSleep: .8, bedEmpty: .7, matSleep: .3, dozer: .8, lampHeap: .5, stall: .8, washTub: .5, pumpWell: 1, sleepLady: 1.4, cradle: .6, handcart: 1, dozeTable: .8, bathCol: 3.4, slabSleep: .8, tubSleep: .8, boiler: 2.6, hotStones: .3, tierBench: .7, screen: 1.7, poolRim: .5, towelRack: .3, greatBed: 1.5, heap: .7, pillowPile: .5, oldDoor: 2.2, doorRow: 2.2, hearth: 1.4, teaTable: .7, clockTall: 2.4, greatMirror: 2, shardPile: .4 };
export const FLAME2 = {
  oil: { c: '#ffb25e', i: 2.7, r: 8.8, fl: .12, fk: 0, h: 1 }, globe: { c: '#ffcf96', i: 2.5, r: 8.8, fl: 0, fk: 0, h: 1 }, dream: { c: '#8f7cff', i: .95, r: 5, fl: 0, h: .6 }, furnace: { c: '#ff7a34', i: 3.4, r: 9.5, fl: .3, fk: 0, h: .8 },
};
export const ROOMS2 = {
  city: { path: ['wellsq', 'market', 'dormstreet', 'lampyard', 'cartyard', 'wellsq'], side: ['tavern', 'washlane', 'ladycourt', 'nursery', 'market'], start: 'stairfoot', end: 'canalgate' },
  bath: { path: ['washhall', 'plunge', 'steamroom', 'boilers', 'scrub', 'washhall'], side: ['towels', 'tubs', 'cistern', 'scrub', 'steamroom'], start: 'cloakroom', end: 'overflow' },
  mem_grave: { path: ['floatrows', 'doorgrove', 'hangtree', 'coldcamp', 'angel'], side: ['coldcamp', 'crypts', 'floatrows', 'doorgrove'], start: 'gatehouse', end: 'doorfield' },
  mem_abbey: { path: ['parlor', 'doorhall', 'reading', 'cribs', 'dining'], side: ['kitchen', 'sickroom', 'reading', 'cribs'], start: 'porch', end: 'elisedoor' },
};
export const EXITN2 = { city: '목욕탕으로 내려가는 문', bath: '군주의 침실 문', bed: '깨어나는 문', regrave: '엘리즈의 집 현관', rehouse: '내 방의 문', mirror: '눈을 뜨는 문', tower: '다음 층으로 가는 문' };
/** 벽등: 소품, 빛, 높이, 벽에서 나온 거리 */
export const SCONCE2 = { city: ['wallLamp', 'oil', 2.02, .44], bath: ['globeLamp', 'globe', 2.16, .42], house: ['globeLamp', 'globe', 2.16, .42] };
/** 큰 방으로 잡을 방 [폭, 깊이] 최소 칸 */
export const SIZE2 = { dormstreet: [7, 7], wellsq: [7, 7], plunge: [8, 7], ladycourt: [7, 7], cistern: [7, 6], market: [7, 7], tubs: [6, 6], doorfield: [10, 10], doorgrove: [7, 7], hangtree: [7, 7], floatrows: [7, 7], doorhall: [8, 6], elisedoor: [8, 8] };
// 집 색(회칠에 곱하는 색)과 이불 색
const HOUSE = [[1.1, .92, .74], [.74, .88, .98], [1.08, .8, .76], [1.02, 1, .9], [.8, .92, .8], [.92, .82, 1]], QUILT = [[1, 1, 1], [1.2, .92, .84], [.86, 1.05, 1.02], [1.15, 1.05, .82], [.95, .85, 1.15]];

export const METHODS = {
  /** 야영지의 무한의 탑 입구 */
  towerAt(x, z) {
    const keep = this.R; let s = this.seed % 97 / 97 + .013; this.R = () => (s = (s * 9301.7 + .317) % 1); // 야영지의 다른 자리들이 흔들리지 않게 난수를 따로 쓴다
    this.props = this.props.filter(p => !(!p.col?.length && p.t !== 'stringLight' && Math.hypot(p.x - x, p.z - z) < 1.9)); const yaw = PI / 4; this.thing('tower', x, z, yaw, { col: 'towerGate', force: true, room: 0 });
    this.lamp('cold', x + Q * 1.25, 1.5, z + Q * 1.25, { fl: 0, i: .9, c: '#8fb8ff' }); this.decal('ringstone', x, z, 5, { yaw: 0, a: .8 }); this.decal('stain', x + Q, z + Q, 3.4, { a: .7 }); this.R = keep;
  },
  // ── 공통 ──
  /** 얕은 물. round면 w가 지름 */
  water(x, z, w, d, o = {}) { (this.waters ??= []).push({ x, z, w, d: d || w, round: !!o.round, y: o.y ?? .025, rim: o.rim ?? 1, k: o.k ?? 1 }); },
  steamAt(x, z, y = .3, k = 1) { (this.steam ??= []).push({ x, z, y, k }); },
  quiltC() { return this.pick(QUILT); },
  shaft(R, c, i = 1, r = 1) { this.lamp('moon', R.cx - 1 + this.r(-1, 1), 6, R.cz - 1 + this.r(-1, 1), { c, i, r }); },
  /** 어두운 곳에 놓는 불(fillDark가 부른다) */
  darkLamp(x, z) {
    if (this.skin === 'house') { const p = this.p(.6) && this.putNear('nightLamp', x, z, 0, {}, 1.8); if (p) this.lamp('globe', p.x, 1.6, p.z, { i: .9 }); else { this.candles(x, z); this.candles(x + this.r(-.5, .5), z + .5, .8); this.lights[this.lights.length - 1].i *= 1.6; } }
    else if (this.theme === 'city') { const p = this.p(.5) && this.putNear('lampLit', x, z, this.pick([0, H2, PI, -H2]), {}, 1.8); if (p) this.lamp('oil', p.x + Math.cos(p.yaw) * .52, 2.35, p.z - Math.sin(p.yaw) * .52, { i: .95 }); else { this.candles(x, z); this.candles(x + this.r(-.6, .6), z + .5, .8); this.lights[this.lights.length - 1].i *= 1.6; } }
    else { const p = this.p(.45) && this.putNear('hotStones', x, z, this.r(6), {}, 1.8); if (p) { this.lamp('ember', p.x, .95, p.z, { i: .55, fl: 0, r: .85 }); this.steamAt(p.x, p.z, .6); } else { this.candles(x, z); this.candles(x + this.r(-.5, .5), z + .5, .8); this.lights[this.lights.length - 1].i *= 1.6; } }
  },
  /** 출구 앞 양옆에 같은 것을 놓는다 */
  flank(R, fn) { const t = R.portal; if (t) for (const k of [1, -1]) fn((a, b) => [t.wx + t.nx * a + t.nz * b * k, t.wz + t.nz * a + t.nx * b * k], t.yaw, k); },

  // ── 지하 도시 ──
  /** 벽을 등지고 앉아 자는 사람들 */
  dozers(R, n) { for (const e of this.shuffle(this.tallSpots(R, false)).slice(0, n + 3)) { if (n <= 0) break; if (e.torch) continue; if (this.put('dozer', e.x + e.nx * .4 + e.nz * this.r(-.4, .4), e.z + e.nz * .4 + e.nx * this.r(-.4, .4), e.yaw + this.r(-.2, .2), { wl: true, c: this.quiltC() })) n--; } },
  sleepers(R, n) { this.many(R, n, (x, z) => { const p = this.put('matSleep', x, z, this.r(6), { c: this.quiltC() }); if (p && this.p(.45)) this.lamp('dream', x, .5, z); return p; }); },
  street(R, k = 1) { this.splat(R, 'crack', 2, 1.6, 2.6); this.splat(R, 'stain', Math.round(6 * k), 2, 4.5, .7); this.rubble(R, Math.round(3 * k)); this.scatter(R, 'pillow', Math.round(k)); this.scatter(R, 'clogs', Math.round(2 * k)); this.splat(R, 'moss', 2, 2, 3.4, .6); this.shaft(R, '#7f9cff', 1.05, .95); },
  /** 꺼진 가로등을 구석에 */
  deadLamps(R, k = .8) { for (const c of this.corners(R)) if (c.hi < 2 && this.p(k)) this.put('lampPost', c.x, c.z, Math.atan2(c.dx, c.dz) - H2, { wl: true }); },
  stairfoot(R) {
    this.group(() => { for (let i = 0; i < 5; i++) this.put('boulder', R.X0 + 1 + i * .5 * this.r(.8, 1.2), R.Z0 + 1.1 + (i % 2) * .9, this.r(6), { force: i > 0, wl: true, s: this.r(.7, 1.1) }); }); for (let i = 0; i < 7; i++) this.put('rubble3', this.r(R.X0 + .6, R.X0 + 4), this.r(R.Z0 + .6, R.Z0 + 3), this.r(6), { ghost: true }); // 탑 바닥이 꺼지며 쏟아진 돌 더미
    this.lamp('moon', R.X0 + 2.4, 7, R.Z0 + 2, { c: '#ffb48a', i: 1.5, r: .8 }); const t = this.putNear('lampLit', R.cx + 2.6, R.cz - 2.4, PI, {}, 1.6); if (t) this.lamp('oil', t.x - .52, 2.35, t.z); this.sconces(R, 1); this.deadLamps(R); this.dozers(R, 2); this.clutter(R, ['crate', 'basket', 'barrel'], 2); this.street(R);
  },
  pre_wellsq(R) { if (this.put('pumpWell', R.cx, R.cz, this.pick([0, H2]))) { this.decal('ringstone', R.cx, R.cz, 7.6, { yaw: 0, a: .9 }); this.lamp('moon', R.cx, 6, R.cz, { c: '#9db6ff', i: 2.2, r: .85 }); this.candles(R.cx + 1.5, R.cz + .7, .9); } },
  wellsq(R) { for (const c of this.corners(R)) { if (c.hi === 2) this.put('handcart', c.x + .7, c.z + .7, PI / 4, { wl: true, loose: true }); else if (c.hi === 1) { const p = this.put('lampLit', c.x, c.z, Math.atan2(c.dx, c.dz) - H2, { wl: true }); if (p) this.lamp('oil', p.x + Math.cos(p.yaw) * .52, 2.35, p.z - Math.sin(p.yaw) * .52, { i: .85 }); } else this.put('lampPost', c.x, c.z, Math.atan2(c.dx, c.dz) - H2, { wl: true }); } this.dozers(R, 3); this.sleepers(R, 2); this.sconces(R, 1); this.clutter(R, ['basket', 'barrel', 'washTub'], 2); this.street(R); },
  pre_market(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0; for (const [x, z] of this.grid(R, A ? 1.35 : .6, A ? .6 : 1.35, .4, 3)) if (this.p(.82) && this.put('stall', x, z, A ? this.pick([0, PI]) : this.pick([H2, -H2]))) { this.p(.5) && this.lamp('candles', x, 1.1, z, { i: 1.2 }); } },
  market(R) { this.sleepers(R, 1); this.dozers(R, 3); this.clutter(R, ['basket', 'crate', 'basket', 'barrel'], 4); this.sconces(R, 2); this.deadLamps(R, .7); this.scatter(R, 'plates', 3); this.street(R); },
  /** 침대째 길에 나와 자는 거리 */
  pre_dormstreet(R) {
    const A = R.X1 - R.X0 >= R.Z1 - R.Z0, L = A ? R.X1 - R.X0 : R.Z1 - R.Z0, D = A ? R.Z1 - R.Z0 : R.X1 - R.X0, n = Math.floor((L - 1.6) / 2.05), s = (L - 2) / Math.max(1, n - 1), one = (u, v, k) => { const x = A ? R.X0 + u : R.cx + v, z = A ? R.cz + v : R.Z0 + u; if (!this.put(this.p(.78) ? 'bedSleep' : 'bedEmpty', x, z, (A ? (k < 0 ? 0 : PI) : (k < 0 ? H2 : -H2)) + this.r(-.05, .05), { wl: true, loose: true, c: this.quiltC() })) return; if (this.p(.4)) this.lamp('dream', x, 1, z); if (this.p(.3)) this.candles(x + (A ? .85 : 0), z + (A ? 0 : .85), .8); };
    for (const k of [-1, 1]) this.group(() => { for (let i = 0; i < n; i++) if (this.p(.86)) one(1 + s * i, k * (D / 2 - 1.24), k); });
  },
  dormstreet(R) { this.many(R, 2, (x, z) => { const p = this.put('bedSleep', x, z, this.r(6), { c: this.quiltC() }); p && this.lamp('dream', x, 1, z); return p; }); this.sconces(R, 1); this.scatter(R, 'pillow', 3); this.scatter(R, 'clogs', 4); this.street(R); this.lamp('moon', R.cx, 6, R.cz, { c: '#a99cff', i: 1.3 }); },
  /** 거둬 온 등불을 쌓아 둔 마당 */
  pre_lampyard(R) { this.group(() => { if (this.put('lampHeap', R.cx - .4, R.cz - .4, this.r(6), { s: 1.25 })) { this.put('lampHeap', R.cx + .95, R.cz - .9, this.r(6), { force: true }); this.put('lampHeap', R.cx - 1.1, R.cz + .7, this.r(6), { force: true, s: .9 }); } }); this.decal('soot', R.cx, R.cz, 6, { a: .35 }); this.lamp('moon', R.cx, 6, R.cz, { c: '#a8c0ff', i: 2.3, r: .9 }); this.candles(R.cx + 1.7, R.cz + 1.3, .9); const e = this.tallSpots(R)[1]; if (e) { this.put('ladder', e.x + e.nx * .1, e.z + e.nz * .1, e.yaw, { ghost: true }); e.used = true; } },
  lampyard(R) { const q = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - 2.6; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const lit = a < b, p = this.putNear(lit ? 'lampLit' : 'lampPost', R.cx + a * q, R.cz + b * q, this.pick([0, H2, PI, -H2]), {}, .6); if (p && lit) this.lamp('oil', p.x + Math.cos(p.yaw) * .52, 2.35, p.z - Math.sin(p.yaw) * .52, { i: .9 }); } this.many(R, 1, (x, z) => this.put('lampHeap', x, z, this.r(6), { s: .8 })); this.dozers(R, 2); this.clutter(R, ['crate', 'barrel'], 2); this.sconces(R, 1); this.street(R); },
  cartyard(R) { this.many(R, 2, (x, z) => this.put('handcart', x, z, this.r(6))); this.sleepers(R, 2); this.dozers(R, 2); this.clutter(R, ['barrel', 'crate', 'crate', 'basket'], 5); this.sconces(R, 2); this.deadLamps(R); this.scatter(R, 'books', 2); this.street(R); },
  pre_tavern(R) { for (const [x, z] of this.grid(R, 1.06, 1.06, .3, 2)) if (this.put('dozeTable', x, z, this.r(6), { c: this.quiltC() })) { this.put('candles', x, z, 0, { ghost: true, y: .77, s: .6 }); this.lamp('candles', x, 1.15, z, { i: 1.3 }); } },
  tavern(R) { this.clutter(R, ['barrel', 'barrel', 'crate'], 4); this.dozers(R, 2); this.sconces(R, 2); this.scatter(R, 'plates', 6); this.street(R); },
  pre_washlane(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0, L = A ? R.X1 - R.X0 : R.Z1 - R.Z0; for (let u = 2.6; u < L - 1.8; u += 2.7) this.put('laundry', A ? R.X0 + u : R.cx, A ? R.cz : R.Z0 + u, (A ? H2 : 0) + this.r(-.12, .12), { loose: true, c: this.quiltC() }); },
  washlane(R) { this.clutter(R, ['washTub', 'basket', 'washTub', 'basket'], 4); this.dozers(R, 1); for (let i = 0; i < 2; i++) this.water(this.r(R.X0 + 2, R.X1 - 2), this.r(R.Z0 + 2, R.Z1 - 2), this.r(1.6, 2.6), 0, { round: true, rim: 0, k: .7 }); this.sconces(R, 2); this.street(R); },
  /** 모로 누운 여인의 샘 */
  pre_ladycourt(R) { if (this.put('sleepLady', R.cx - .6, R.cz - .6, PI / 4)) { this.decal('ringstone', R.cx - .4, R.cz - .4, 8, { yaw: 0, a: .8 }); this.lamp('moon', R.cx - .6, 6, R.cz - .6, { c: '#b0a4ff', i: 2.6, r: .85 }); for (const [a, b] of [[1.9, .3], [.3, 1.9], [1.6, 1.5]]) this.candles(R.cx + a, R.cz + b, .9); } },
  ladycourt(R) { for (const c of this.corners(R)) if (this.p(.7)) this.put('cradle', c.x, c.z, Math.atan2(c.dx, c.dz), { wl: true }); this.sleepers(R, 3); this.sconces(R, 1); this.scatter(R, 'pillow', 2); this.street(R); },
  /** 요람을 내놓은 골목 */
  pre_nursery(R) { for (const [x, z] of this.grid(R, .5, .6, .4, 3)) if (this.p(.8) && this.put('cradle', x, z, this.r(-.4, .4), { c: this.quiltC() }) && this.p(.6)) this.lamp('dream', x, .9, z); },
  nursery(R) { this.dozers(R, 3); this.clutter(R, ['basket', 'washTub'], 2); this.sconces(R, 2); this.scatter(R, 'pillow', 4); this.street(R); this.lamp('moon', R.cx, 6, R.cz, { c: '#a99cff', i: 1.3 }); },
  pre_canalgate(R) { this.portal(R); },
  canalgate(R) {
    this.flank(R, (at, yaw, k) => { let p = this.put('lampLit', ...at(1.3, 2.7), yaw + (k > 0 ? PI : 0), { loose: true }); if (p) this.lamp('oil', p.x + Math.cos(p.yaw) * .52, 2.35, p.z - Math.sin(p.yaw) * .52); this.put('bathCol', ...at(6, 4.2), 0); this.put('bathCol', ...at(11, 4.2), 0); const [x, z] = at(6.6, 5.9), A = Math.abs(R.portal.nx) > .5; this.water(x, z, A ? 9 : 1.9, A ? 1.9 : 9); this.steamAt(x, z, .1); this.steamAt(...at(9, 5.9), .1); });
    const t = R.portal; if (t) { this.lamp('moon', t.wx + t.nx * 7, 6, t.wz + t.nz * 7, { c: '#6fe0d8', i: 1.7 }); this.steamAt(t.wx + t.nx, t.wz + t.nz, .1, 1.4); } this.sleepers(R, 2); this.sconces(R, 2); this.clutter(R, ['washTub', 'basket'], 1); this.street(R);
  },

  // ── 목욕탕 ──
  wet(R, k = 1) { this.splat(R, 'crack', Math.round(3 * k), 1.6, 2.6, .8); this.splat(R, 'stain', Math.round(4 * k), 2, 4, .6); this.splat(R, 'moss', Math.round(3 * k), 2, 4, .7); this.rubble(R, Math.round(3 * k)); this.scatter(R, 'clogs', 2); for (let i = 0; i < 2; i++) this.water(this.r(R.X0 + 1.5, R.X1 - 1.5), this.r(R.Z0 + 1.5, R.Z1 - 1.5), this.r(1.4, 3), 0, { round: true, rim: 0, k: .6 }); this.steamAt(R.cx + this.r(-3, 3), R.cz + this.r(-3, 3), .1, .7); this.shaft(R, '#7fd8cc', .95, .95); },
  /** 김 서린 창에서 드는 빛 */
  portholes(R, n) { for (const e of this.shuffle(this.tallSpots(R)).slice(0, n * 2)) { if (n <= 0) break; if (e.used || e.by || e.at === 0 || e.at === e.run.length - 1) continue; e.mod = 'window'; e.used = true; this.lamp('moon', e.x + e.nx * 1.8, 3, e.z + e.nz * 1.8, { c: '#a4ece4', i: 1.1, r: .5 }); n--; } },
  spouts(R, n) { for (const e of this.shuffle(this.tallSpots(R))) { if (n <= 0) break; if (e.used || e.by) continue; e.mod = 'niche'; e.used = true; this.nav.add(e.x + e.nx * .15, e.z + e.nz * .15, e.x + e.nx * .15, e.z + e.nz * .15, .5); this.lamp('dream', e.x + e.nx * .7, .8, e.z + e.nz * .7, { c: '#5fd8d0', i: .9, r: .8 }); this.water(e.x + e.nx * 1.2, e.z + e.nz * 1.2, 1.9, 0, { round: true, rim: 0, k: .8 }); n--; } },
  cubbies(R, k) { for (const e of this.tallSpots(R)) if (!e.used && !e.by && this.p(k)) { e.mod = 'cubby'; e.used = true; } },
  cloakroom(R) { this.cubbies(R, .55); for (const [x, z] of this.grid(R, 1.25, .25, .6, 2)) this.put('bench', x, z, 0); this.group(() => { const c = this.corners(R).find(q => q.hi === 1); c && this.put('screen', c.x + c.dx * .6, c.z + c.dz * .3, .3, { wl: true, loose: true }); }); this.sconces(R, 2); this.scatter(R, 'clogs', 7); this.clutter(R, ['basket', 'pails', 'basket'], 3); this.portholes(R, 1); this.dozers(R, 1); this.wet(R, .7); },
  washhall(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0; this.spouts(R, 4); for (const [x, z] of this.grid(R, A ? .9 : .4, A ? .4 : .9, .8, 4)) this.p(.85) && this.group(() => { this.put('washSet', x, z, (A ? 0 : H2) + this.r(-.3, .3), {}) && this.p(.6) && this.put('washSet', x + (A ? .95 : 0), z + (A ? 0 : .95), this.r(6), {}); }); this.sconces(R, 2); this.clutter(R, ['pails', 'pails', 'basket'], 2); this.many(R, 1, (x, z) => this.put('towelRack', x, z, this.pick([0, H2]))); this.wet(R); },
  /** 가운데 큰 탕과 그 둘레 얕은 물 */
  pre_plunge(R) { const x = R.cx, z = R.cz; if (this.put('poolRim', x, z, this.r(6), { wl: true })) { this.water(x, z, 3.7, 0, { round: true, y: .5, rim: 0, k: 1.5 }); this.lamp('dream', x, 1.3, z, { c: '#6fe4dc', i: 2, r: 1.5 }); this.steamAt(x, z, .7, 2.4); this.lamp('moon', x, 6, z, { c: '#a0f0e4', i: 1.5, r: .9 }); } },
  plunge(R) { const q = [(R.X1 - R.X0) / 2 - .62, (R.Z1 - R.Z0) / 2 - .62], w = 1.5; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.put('bathCol', R.cx + a * q[0], R.cz + b * q[1], 0, { wl: true, loose: true }); this.water(R.cx, R.cz, Math.min(R.X1 - R.X0, R.Z1 - R.Z0) - 3.6, 0, { round: true, y: .02, k: .55, rim: 1 }); void w; this.portholes(R, 2); this.sconces(R, 2); this.clutter(R, ['pails', 'basket'], 1); this.wet(R, .7); },
  pre_steamroom(R) { if (this.put('hotStones', R.cx, R.cz, 0, { s: 1.5 })) { this.lamp('ember', R.cx, 1.1, R.cz, { i: .8, fl: 0 }); this.decal('soot', R.cx, R.cz, 4, { a: .7 }); this.steamAt(R.cx, R.cz, .9, 3); } const T = this.tallSpots(R); for (const e of T) { if (e.used || this.p(.2)) continue; const p = this.group(() => this.put('tierBench', e.x + e.nx * .66, e.z + e.nz * .66, e.yaw, { wl: true, loose: true })); if (p) e.used = true; } },
  steamroom(R) { this.many(R, 1, (x, z) => { const p = this.put('hotStones', x, z, 0); p && (this.lamp('ember', x, .95, z, { i: .5, fl: 0, r: .8 }), this.steamAt(x, z, .6)); return p; }); this.clutter(R, ['pails', 'pails'], 2); for (const c of this.corners(R)) if (c.hi === 1) this.put('bathCol', c.x - .1, c.z, 0, { wl: true, loose: true }); this.dozers(R, 1); this.wet(R); for (let i = 0; i < 3; i++) this.steamAt(this.r(R.X0 + 2, R.X1 - 2), this.r(R.Z0 + 2, R.Z1 - 2), .1); },
  /** 가마실: 구리 가마와 벽을 타는 관 */
  pre_boilers(R) { const T = this.shuffle(this.tallSpots(R)); let n = 0; for (const e of T) { if (n >= 3) break; const p = this.group(() => this.put('boiler', e.x + e.nx * 1.06, e.z + e.nz * 1.06, e.yaw, { wl: true })); if (!p) continue; n++; e.used = true; this.lamp('furnace', p.x + e.nx * 1.3, .5, p.z + e.nz * 1.3); this.steamAt(p.x, p.z, 2.4, .8); this.decal('soot', p.x + e.nx * 1.4, p.z + e.nz * 1.4, 3.4); } },
  boilers(R) { for (const e of this.tallSpots(R)) if (!e.used && !e.by) { e.mod = 'pipe'; if (this.p(.7)) e.used = true; } this.clutter(R, ['barrel', 'crate', 'pails'], 4); this.sconces(R, 1); this.many(R, 1, (x, z) => this.put('washTub', x, z, 0)); this.splat(R, 'soot', 3, 2, 4, .7); this.wet(R, .8); this.lamp('moon', R.cx, 5, R.cz, { c: '#ff9a5a', i: .8 }); },
  /** 때 미는 돌상 */
  pre_scrub(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0; for (const [x, z] of this.grid(R, A ? .55 : 1.25, A ? 1.25 : .55, .4, 3)) if (this.p(.85) && this.put('slabSleep', x, z, A ? H2 : 0, { c: this.quiltC() })) { this.p(.35) && this.lamp('dream', x, 1.1, z, { c: '#8fd0ff' }); this.put('pails', x + (A ? .95 : 0), z + (A ? 0 : .85), this.r(6), { ghost: true, s: .8 }); } },
  scrub(R) { this.sconces(R, 3); this.cubbies(R, .25); this.many(R, 1, (x, z) => this.put('towelRack', x, z, this.pick([0, H2]))); this.clutter(R, ['pails', 'basket'], 2); this.portholes(R, 1); this.wet(R); },
  towels(R) { this.cubbies(R, .8); for (const [x, z] of this.grid(R, .95, .25, .3, 2)) this.put('towelRack', x, z, this.r(-.1, .1), { c: this.quiltC() }); this.many(R, 1, (x, z) => this.put('screen', x, z, this.pick([0, H2]))); this.clutter(R, ['basket', 'basket', 'washTub'], 3); this.sconces(R, 2); this.dozers(R, 2); this.wet(R, .7); },
  /** 나무 욕조마다 잠든 손님 */
  pre_tubs(R) { for (const [x, z] of this.grid(R, .98, .98, .2, 3)) if (this.p(.85) && this.put('tubSleep', x, z, this.r(-.6, .6))) { this.steamAt(x, z, .8); this.p(.5) && this.lamp('dream', x, 1.2, z, { c: '#6fd8d0' }); } },
  tubs(R) { this.sconces(R, 2); this.portholes(R, 2); this.clutter(R, ['pails', 'basket'], 3); this.scatter(R, 'clogs', 4); this.wet(R, .8); },
  /** 물에 잠긴 방: 바닥이 온통 얕은 물, 기둥이 비친다 */
  cistern(R) { this.water(R.cx, R.cz, R.X1 - R.X0 - .7, R.Z1 - R.Z0 - .7, { y: .05, k: 1.25 }); const q = Math.min(R.X1 - R.X0, R.Z1 - R.Z0) / 2 - 2.74; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.put('bathCol', R.cx + a * q, R.cz + b * q, 0); this.spouts(R, 3); this.lamp('moon', R.cx, 6, R.cz, { c: '#6fd8e8', i: 2 }); for (const c of this.corners(R)) if (c.hi === 0) this.lamp('dream', c.x, .5, c.z, { c: '#4fc8d8', i: 1.2 }); this.scatter(R, 'pails', 2); this.sconces(R, 1); this.steamAt(R.cx, R.cz, .1, 1.5); this.splat(R, 'moss', 3, 2, 4, .7); },
  pre_overflow(R) { this.portal(R); },
  overflow(R) {
    this.flank(R, (at, yaw) => { const [x, z] = at(6.4, 5.4), A = Math.abs(R.portal.nx) > .5; this.water(x, z, A ? 10 : 2.6, A ? 2.6 : 10, { k: 1.3 }); this.put('bathCol', ...at(5, 3.3), 0); this.put('bathCol', ...at(10.2, 3.3), 0); if (this.put('hotStones', ...at(1.3, 2.8), 0, { loose: true })) this.lamp('ember', ...(([a, b]) => [a, .95, b])(at(1.3, 2.8)), { i: .7, fl: 0 }); this.steamAt(x, z, .1, 1.6); });
    const t = R.portal; if (t) { this.lamp('moon', t.wx + t.nx * 5, 6, t.wz + t.nz * 5, { c: '#a996ff', i: 2.1 }); this.scatter({ X0: t.wx + t.nx * 3 - 2, X1: t.wx + t.nx * 3 + 2, Z0: t.wz + t.nz * 3 - 2, Z1: t.wz + t.nz * 3 + 2 }, 'pillow', 5); } this.spouts(R, 2); this.sconces(R, 2); this.clutter(R, ['pails', 'basket'], 1); this.wet(R, .8);
  },

  // ── 벽 모양: 집은 몇 칸씩 묶어 한 채로 읽히게 ──
  modules2() {
    if (this.theme === 'city') { let last = -1; for (const run of this.runs) { const L = run.length; if (!run.tall) { run.forEach((e, i) => { e.mod = this.p(.12) && L > 3 && i > 0 && i < L - 1 ? 'lowBroken' : 'low'; }); continue; }
      let i = 0; while (i < L) { let n = Math.min(L - i, this.i(2, 4)); if (L - i - n === 1) n++; let h; do h = this.i(0, HOUSE.length - 1); while (h === last); last = h; const door = this.i(0, n - 1), hy = this.pick([.94, 1, 1.08]), shop = this.p(.22); for (let k = 0; k < n; k++, i++) { const e = run[i]; e.c = HOUSE[h]; e.sy = hy; if (e.mod) continue; if (e.torch) { e.mod = 'plain'; continue; } if (e.used || e.by) { e.mod = this.pick(['plain', 'plain', 'shutter']); continue; } e.mod = k === door ? 'door' : shop ? 'shop' : this.pick(['shutter', 'window', 'shutter', 'plain', 'shop']); if (L > 5 && i > 1 && i < L - 2 && this.p(.05)) { e.mod = 'broken'; e.sy = 1; this.put('rubble3', e.x + e.nx * .5, e.z + e.nz * .5, this.r(6), { ghost: true }); } } } } return true; }
    if (this.theme === 'bath') { for (const run of this.runs) { const L = run.length; run.forEach((e, i) => { if (e.mod) return; if (!run.tall) { e.mod = this.p(.12) && L > 3 && i > 0 && i < L - 1 ? 'lowBroken' : 'low'; return; } if (e.torch || e.used || e.by) { e.mod = 'plain'; return; } if (L > 4 && i > 0 && i < L - 1 && this.p(.07)) { e.mod = 'broken'; this.put('rubble3', e.x + e.nx * .5, e.z + e.nz * .5, this.r(6), { ghost: true }); return; } e.mod = (i + (run.v ??= this.i(0, 2))) % 3 === 0 ? 'butt' : this.pick(['plain', 'plain', 'pipe', 'plain']); }); } return true; }
    if (this.skin === 'house') { for (const run of this.runs) { const L = run.length, v = this.i(0, 3); run.forEach((e, i) => { if (e.mod) return; if (!run.tall) { e.mod = this.p(.1) && L > 3 && i > 0 && i < L - 1 ? 'lowBroken' : 'low'; return; } if (e.torch || e.used || e.by) { e.mod = 'plain'; return; } if (L > 4 && i > 0 && i < L - 1 && this.p(.12)) { e.mod = 'broken'; return; } e.mod = ['picture', 'plain', 'door', 'butt'][(i + v) % 4]; }); } return true; }
    if (this.theme === 'bed' || this.theme === 'mirror') { for (const run of this.runs) run.forEach((e, i) => { e.mod ??= run.tall ? ['plain', 'butt', 'niche'][i % 3] : 'low'; }); return true; }
    return false;
  },
  /** 도시의 난간 너머: 아래로 층층이 잠긴 지붕들 */
  rooftops() { const { W, H } = this, far = (x, z, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.isF(x + i, z + j)) return false; return true; }, got = []; for (let k = 0; k < 1200 && got.length < 36; k++) { const x = this.i(1, W - 2), z = this.i(1, H - 2); if (!far(x, z, 1) || far(x, z, 5) || got.some(q => Math.max(Math.abs(q[0] - x), Math.abs(q[1] - z)) < 2)) continue; got.push([x, z]); const near = !far(x, z, 2); this.put('voidHouse', this.wx(x) + 1, this.wz(z) + 1, this.pick([0, H2, PI, -H2]) + this.r(-.08, .08), { ghost: true, y: -this.r(near ? 3.6 : 2.6, 6.2), s: near ? this.r(.6, .7) : this.r(.75, 1.05) }); } },

  // ── 군주의 침실 ── at(각, 거리), back: 화면 위쪽 각
  arena_bed(at, back) {
    this.emblem = 'moon'; { const [x, z] = at(back, 11.5); this.put('greatBed', x, z, PI / 4, { force: true }); this.put('moonHang', x - .9, z - .9, PI / 4, { ghost: true, y: 5.6 }); this.lamp('moon', ...(([a, b]) => [a, 7, b])(at(back, 8)), { c: '#b8b4ff', i: 2.6, r: 1.1 }); this.lamp('dream', ...(([a, b]) => [a, 1.6, b])(at(back, 9.6)), { c: '#c8c0ff', i: 1.6, r: 1.5 }); }
    this.block(0, 13.5, 0, 8.6, 2.6); this.block(0, 0, 0, 0, 9.2); for (let i = 0; i < 9; i++) { const a = back + (i + 1) / 10 * 2 * PI, [x, z] = at(a, 11.85); if (Math.hypot(x - this.exit.x, z - this.exit.z) < 2.6) continue; if (i % 2 === 0) { if (this.put('nightLamp', x, z, a, { loose: true })) this.lamp('globe', x, 1.6, z, { r: 1.2, i: 1.15 }); } else if (this.put(i % 4 === 1 ? 'heap' : 'pillowPile', x, z, a, { loose: true, s: 1.1 })) this.lamp('dream', x, .9, z, { i: .8 }); }
    for (let i = 0; i < 7; i++) { const a = back + (i - 3) * .52 + this.r(-.1, .1), [x, z] = at(a, this.r(8.2, 11)); if (Math.abs(i - 3) < 1) continue; this.put(i % 2 ? 'cradleHang' : 'starString', x, z, this.r(6), { ghost: true, y: this.r(2.9, 3.7), bob: .12 }); } for (const a of [-1.9, 1.9, 2.5, -2.5]) this.put('starString', ...at(back + a, this.r(10.5, 12)), this.r(6), { ghost: true, y: this.r(3.2, 4), bob: .08 });
    for (let i = 0; i < 12; i++) { const a = this.r(6.283), [x, z] = at(a, this.r(10.4, 12.4)); if (this.nav.gap(x, z) > .2) this.put('pillow', x, z, this.r(6), { ghost: true, s: this.r(.9, 1.3), c: this.pick([[.8, .75, 1], [.6, .6, .95], [.95, .7, .85]]) }); } this.lamp('moon', 0, 11, 0, { i: 1.5, r: 1.9, c: '#9a94ff' });
    this.ringUrns(at, back); const S = this.rooms[1]; for (const z of [16.6, 22.2]) if (this.put('nightLamp', 2.4, z, 0, { loose: true })) this.lamp('globe', 2.4, 1.6, z); this.scatter(S, 'pillow', 5); this.put('starString', -1.6, 18.5, 0, { ghost: true, y: 3 });
  },
  /** 내 방: 1장의 조각들이 어둠 속에 떠 있다 */
  arena_mirror(at, back) {
    this.emblem = 'mirror'; { const [x, z] = at(back, 11.9); this.put('greatMirror', x, z, PI / 4, { force: true }); this.lamp('dream', ...(([a, b]) => [a, 2, b])(at(back, 10.4)), { c: '#bcd4ff', i: 2, r: 1.6 }); this.lamp('moon', ...(([a, b]) => [a, 7, b])(at(back, 9)), { c: '#d8e4ff', i: 2.2 }); }
    this.block(0, 13.5, 0, 8.6, 2.6); this.block(0, 0, 0, 0, 9.2); const E = this.exit, far = (x, z) => Math.hypot(x - E.x, z - E.z) > 2.6; let k = 0; for (const [da, t, o] of [[-.75, 'bedEmpty', { r: 11.6 }], [1.35, 'oldDoor', { r: 12.45 }], [-1.45, 'shardPile', {}], [2.05, 'shardPile', {}], [-2.15, 'oldDoor', { r: 12.45 }], [2.7, 'shardPile', {}]]) { const a = back + da, [x, z] = at(a, o.r || 11.9); if (far(x, z)) this.put(t, x, z, a + PI, { loose: true, s: 1.1 }); }
    for (let i = 0; i < 9; i++) { const a = back + (i + .5) / 9 * 2 * PI, [x, z] = at(a, 12); if (!far(x, z) || Math.cos(a) > .93 || this.nav.gap(x, z) < .35) continue; this.candles(x, z, 1.25); this.lights[this.lights.length - 1].i *= 1.7; this.lights[this.lights.length - 1].r *= 1.3; this.candles(x + this.r(-.6, .6), z + this.r(-.6, .6), .8); k++; } void k;
    // 어둠 속에 떠 있는 조각들: 야영지 천막, 내 침대, 문짝, 벽
    const F = ['wallChunk', 'oldDoor', 'tentSmall', 'bedEmpty', 'wallChunk', 'oldDoor', 'tomb', 'wallChunk', 'chandelier', 'oldDoor', 'tomb', 'bedEmpty']; for (let i = 0; i < 15; i++) { const a = back + (i - 7) / 7 * 1.75 + this.r(-.07, .07), d = 16.2 + (i % 3) * 2.1 + this.r(-.4, .4), [x, z] = at(a, d); this.put(F[i % F.length], x, z, a + PI + this.r(-.5, .5), { ghost: true, y: this.r(-1.6, 1.9), s: this.r(1, 1.35), pitch: this.r(-.3, .3), roll: this.r(-.35, .35), bob: this.r(.12, .3) }); }
    for (let i = 0; i < 7; i++) { const a = back + PI + (i - 3) * .33, [x, z] = at(a, 17 + this.r(2)); if (Math.abs(x) < 5 && z > 0) continue; this.put(F[(i * 5) % F.length], x, z, this.r(6), { ghost: true, y: -this.r(3, 5), pitch: this.r(-.4, .4), roll: this.r(-.4, .4), bob: .2 }); }
    this.lamp('moon', 0, 11, 0, { i: 1.3, r: 1.9, c: '#a8b8e8' }); this.ringUrns(at, back); for (const z of [16.6, 20, 23]) { this.candles(z % 2 ? 2.3 : -2.3, z); this.lights[this.lights.length - 1].i *= 1.5; }
  },
  /** 원형 방 둘레의 항아리 무리와 진입로 항아리 */
  ringUrns(at, back) { this.urnMax = 37; const zE = this.wz(this.H - 2); for (let i = 0; i < 9; i++) { const a = back + PI + (i + .5) / 9 * 2 * PI + .12; if (Math.cos(a) > .85) continue; for (const [u, v] of [[0, 0], [.75, 0], [-.75, 0], [-.38, .72], [.38, .72]].slice(0, this.i(3, 5))) { const [x, z] = at(a + (u + this.r(-.03, .03)) / 12.4, 12.4 - v); if (this.urnN < this.urnMax && Math.hypot(x - this.exit.x, z - this.exit.z) > 2 && this.thing('urn', x, z, this.r(6.28), { loose: true })) this.urnN++; } } for (let k = 0; k < 260 && this.urnN < 32; k++) this.urns(this.p(.5) ? 2.55 : -2.55, this.r(15, zE - 5), this.i(1, 3), .5); },

  // ── 기억 ──
  /** 벽 위나 난간 너머에 뜬 것들과 한 줄기 금빛 */
  adrift(R, kinds, n = 4) {
    for (const e of this.shuffle(this.edges.filter(q => q.room === R.id && !q.by && !q.torch)).slice(0, n)) { const o = e.tall ? -this.r(.9, 2.2) : -this.r(1.3, 3); this.put(this.pick(kinds), e.x + e.nx * o, e.z + e.nz * o, e.yaw + this.r(-.6, .6), { ghost: true, y: e.tall ? this.r(2.6, 3.7) : this.r(-1.9, -.7), pitch: this.r(-.35, .35), roll: this.r(-.4, .4), s: this.r(.95, 1.25), bob: this.r(.1, .25) }); }
    this.lamp('moon', R.cx + this.r(-2.5, 2.5), 6, R.cz + this.r(-2.5, 2.5), { c: '#ffcf78', i: 2.3, r: .5 }); // 금빛은 방마다 딱 한 줄기
  },
  graveAir(R, n = 4) { this.adrift(R, ['isleTomb', 'isleTree', 'oldDoor', 'isleTomb'], n); this.many(R, 2, (x, z) => this.isle(x, z, this.p(.3) ? 'isleTree' : 'isleTomb', { wl: false })); this.scatter(R, 'grass', 20); this.splat(R, 'leaves', 3, 2, 3); this.splat(R, 'mud', 2, 2, 4, .6); this.rubble(R, 3); this.lamp('moon', R.cx, 7, R.cz, { c: '#b4c4d8' }); },
  /** 줄 맞춘 비석들이 뒤로 갈수록 떠오른다 */
  floatrows(R) { let k = 0; for (let v = .82; v < R.Z1 - R.Z0 - 1.2; v += 3.3, k++) for (let u = .72; u < R.X1 - R.X0 - .5; u += 1.6) { const x = R.X0 + u, z = R.Z0 + v; if (Math.abs(x - R.cx) < 1.8 || this.p(.15)) continue; if (k % 2 === 0) this.tomb(x, z, 0, { s: 1 }); else if (u % 3.2 < 1.6) this.isle(x, z); } this.sconces(R, 2); this.many(R, 2, (x, z) => this.lantern(x, z)); this.graveAir(R, 3); },
  /** 흙덩이째 떠오른 비석(작은 나무) */
  isle(x, z, t = 'isleTomb', o = {}) { const p = this.put(t, x, z, this.r(-.35, .35), { y: this.r(.75, 1.15), s: this.r(.95, 1.2), wl: true, ...o }); if (!p) return null; p.bob = this.r(.08, .16); p.roll = this.r(-.14, .14); p.pitch = this.r(-.12, .12); this.decal('soot', x, z, 2.3, { a: .85 }); return p; },
  /** 문만 서 있는 숲 */
  pre_doorgrove(R) { if (this.put('doorRow', R.cx - .6, R.cz - 1, PI / 4)) this.lamp('globe', R.cx - 1.4, 1.2, R.cz - 1.8, { c: '#ffd890', i: 1.2 }); this.block(R.cx + .8, R.cz + .4, R.cx + 2, R.cz + 1.6, .8); },
  doorgrove(R) { this.many(R, 4, (x, z) => { const p = this.put('oldDoor', x, z, this.pick([0, H2, PI / 4, this.r(-.4, 1.9)])); if (p) this.lamp('glow', x + Math.sin(p.yaw) * .6, .6, z + Math.cos(p.yaw) * .6, { c: '#ffd080', i: .7, r: .8 }); return p; }); this.cornerTrees(R, .6); this.tombs(R, 3); this.sconces(R, 1); this.graveAir(R, 4); },
  /** 불이 꺼진 야영지 */
  pre_coldcamp(R) { if (this.put('bonfire', R.cx, R.cz, 0)) { this.decal('soot', R.cx, R.cz, 5, { a: .8 }); this.lamp('cold', R.cx, .9, R.cz, { i: .9, c: '#a8c8ff' }); this.put('pot', R.cx, R.cz, .3, { ghost: true }); } this.putNear('tentSmall', R.X0 + 2, R.cz - 1, 1.2, { wl: true }, 1.6); this.putNear('tentSmall', R.cx + 1, R.Z0 + 2, .3, { wl: true }, 1.6); },
  coldcamp(R) { for (const [a, d] of [[.6, 2.4], [2.5, 2.5], [4.2, 2.6]]) this.put('log', R.cx + Math.sin(a) * d, R.cz + Math.cos(a) * d, a, { loose: true }); for (let i = 0; i < 3; i++) this.put('bedroll', R.cx + this.r(-4, 4), R.cz + this.r(2.6, 4.5), this.r(6), { ghost: true }); this.clutter(R, ['crate', 'barrel'], 2); this.sconces(R, 1); this.cornerTrees(R, .5); this.graveAir(R, 4); },
  /** 거꾸로 매달린 큰 나무 아래 */
  pre_hangtree(R) { this.put('bigTree', R.cx - 1.2, R.cz - 1.2, .4, { ghost: true, y: 7.4, roll: PI, s: 1.05 }); this.decal('leaves', R.cx, R.cz, 7); this.decal('stain', R.cx, R.cz, 7, { a: .9 }); for (const [dx, dz, y] of [[1.6, .8, 2.6], [-1, 2, 2.9], [1, -2, 3]]) { this.put('hangLantern', R.cx + dx, R.cz + dz, 1, { ghost: true, y }); this.lamp('lantern', R.cx + dx, y - .05, R.cz + dz, { i: 1.1, r: 1.1 }); } },
  hangtree(R) { this.tombs(R, 6); this.cornerTrees(R, .6); this.sconces(R, 1); this.scatter(R, 'shroom', 9); this.graveAir(R, 5); },
  /** 끝: 줄지어 선 문들 사이로 집 현관이 보인다 */
  pre_doorfield(R) { this.portal(R); },
  doorfield(R) { this.flank(R, (at, yaw, k) => { for (const [d, b] of [[4.4, 3.3], [8.2, 4], [12, 4.7]]) { const [x, z] = at(d, b); if (this.put('oldDoor', x, z, yaw + k * .3, { loose: true, s: 1.1 })) this.lamp('glow', x + Math.sin(yaw) * .6, .6, z + Math.cos(yaw) * .6, { c: '#ffd080', i: .7 }); } const [x, z] = at(6.3, 6.4); this.put('doorRow', x, z, yaw, { loose: true }) && this.lamp('globe', x, 1.4, z, { c: '#ffd890', i: 1.1 }); }); const t = R.portal; if (t) this.lamp('moon', t.wx + t.nx * 6, 6, t.wz + t.nz * 6, { c: '#ffd890', i: 2 }); this.sconces(R, 2); this.tombs(R, 5); this.cornerTrees(R, .7); this.graveAir(R, 6); this.scatter(R, 'grass', 30); },
  // 엘리즈의 집
  houseAir(R, n = 3) { this.adrift(R, ['wallChunk', 'oldDoor', 'bedEmpty', 'wallChunk'], n); this.scatter(R, 'books', 3); this.scatter(R, 'papers', 4); this.splat(R, 'crack', 3, 1.6, 3, .7); this.splat(R, 'stain', 3, 2, 4, .6); this.rubble(R, 3); this.lamp('moon', R.cx, 5, R.cz, { c: '#a8bcd8', i: 1.2 }); },
  paneLight(R, n) { for (const e of this.shuffle(this.tallSpots(R)).slice(0, n * 2)) { if (n <= 0) break; if (e.used || e.by || e.at === 0 || e.at === e.run.length - 1) continue; e.mod = 'window'; e.used = true; this.lamp('moon', e.x + e.nx * 1.6, 3, e.z + e.nz * 1.6, { c: '#ffd48a', i: .9, r: .45 }); n--; } },
  hearthAt(R) { for (const e of this.shuffle(this.tallSpots(R))) { if (e.used || e.by) continue; const p = this.group(() => this.put('hearth', e.x + e.nx * .45, e.z + e.nz * .45, e.yaw, { wl: true, loose: true })); if (!p) continue; e.used = true; this.lamp('brazier', p.x + e.nx * .5, .7, p.z + e.nz * .5, { fl: .35, i: 1.05 }); this.block(p.x, p.z, p.x + e.nx * 1.8, p.z + e.nz * 1.8, .7); return p; } return null; },
  clocks(R, n) { for (const e of this.shuffle(this.tallSpots(R))) { if (n <= 0) break; if (e.used || e.by) continue; if (this.wallPut('clockTall', e, .3)) n--; } },
  porch(R) { this.paneLight(R, 1); this.sconces(R, 2); this.clocks(R, 1); this.clutter(R, ['crate', 'basket', 'barrel'], 2); this.put('rug', R.cx, R.cz, 0, { ghost: true, c: [.55, .62, .8] }); this.scatter(R, 'clogs', 2); this.houseAir(R, 3); },
  pre_parlor(R) { this.hearthAt(R); this.put('rug', R.cx, R.cz, this.pick([0, H2]), { ghost: true, c: [.55, .62, .8] }); if (this.put('teaTable', R.cx + this.r(-1, 1), R.cz + this.r(-1, 1), this.r(6))) this.lamp('candles', R.cx, 1.2, R.cz, { i: 1.1 }); },
  parlor(R) { this.paneLight(R, 1); this.clocks(R, 1); this.sconces(R, 1); for (const e of this.tallSpots(R).slice(0, 2)) if (!e.used) this.wallPut('shelf', e, .36); this.clutter(R, ['basket', 'crate'], 1); this.houseAir(R, 3); },
  /** 문틀이 끝없이 이어지는 복도 방 */
  pre_doorhall(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0; for (const s of [-1, 1]) { const x = R.cx + (A ? s * 2.7 : -.4), z = R.cz + (A ? -.4 : s * 2.7); if (this.put('doorRow', x, z, A ? 0 : H2)) this.lamp('globe', x, 1.3, z, { c: '#ffd890', i: .9 }); } },
  doorhall(R) { this.many(R, 2, (x, z) => this.put('oldDoor', x, z, this.pick([0, H2]))); this.sconces(R, 1); this.houseAir(R, 5); },
  reading(R) { this.tallSpots(R).forEach((e, i) => { if (i % 4 !== 3 && !e.used) this.wallPut('shelf', e, .36); }); for (const [x, z] of this.grid(R, .97, .5, .5, 2)) this.p(.7) && this.scribe(x, z); this.sconces(R, 2); this.paneLight(R, 1); this.scatter(R, 'books', 9); this.scatter(R, 'papers', 7); this.houseAir(R, 3); },
  pre_cribs(R) { for (const [x, z] of this.grid(R, .5, .6, .4, 2)) if (this.put('cradle', x, z, this.r(-.4, .4))) this.p(.6) && this.lamp('dream', x, .9, z, { c: '#ffd890', i: .8 }); },
  cribs(R) { this.put('rug', R.cx, R.cz, 0, { ghost: true, c: [.5, .6, .8] }); this.clocks(R, 1); this.paneLight(R, 2); this.sconces(R, 1); this.scatter(R, 'pillow', 3); this.many(R, 1, (x, z) => this.put('bedEmpty', x, z, this.pick([0, H2]))); this.houseAir(R, 3); },
  pre_dining(R) { const A = R.X1 - R.X0 >= R.Z1 - R.Z0, y = A ? 0 : H2; this.group(() => { if (this.put('table', R.cx, R.cz, y)) { for (const s of [-1, 1]) this.put('bench', R.cx + (A ? 0 : s * .98), R.cz + (A ? s * .98 : 0), y, {}); this.put('candles', R.cx, R.cz, 0, { ghost: true, y: .8, s: .8 }); this.lamp('candles', R.cx, 1.2, R.cz, { i: 1.4 }); } }); this.hearthAt(R); },
  dining(R) { this.sconces(R, 2); this.paneLight(R, 1); this.clocks(R, 1); this.clutter(R, ['barrel', 'crate'], 2); this.scatter(R, 'plates', 5); this.houseAir(R, 3); },
  pre_kitchen(R) { this.hearthAt(R); }, kitchen(R) { this.clutter(R, ['barrel', 'washTub', 'basket', 'crate'], 5); this.many(R, 1, (x, z) => this.put('table', x, z, this.pick([0, H2]))); this.sconces(R, 1); this.scatter(R, 'plates', 6); this.houseAir(R, 2); },
  pre_sickroom(R) { const f = this.tallSpots(R).filter(e => !e.used); for (const e of f.filter((_, i) => i % 2 === 0).slice(0, 3)) if (this.group(() => this.put('bedEmpty', e.x + e.nx * 1.24, e.z + e.nz * 1.24, e.yaw, { wl: true, loose: true }))) { e.used = true; this.p(.7) && this.lamp('dream', e.x + e.nx * 1.3, 1, e.z + e.nz * 1.3, { c: '#ffd890' }); } },
  sickroom(R) { this.many(R, 1, (x, z) => this.put('screen', x, z, this.pick([0, H2]))); this.paneLight(R, 1); this.sconces(R, 1); this.clutter(R, ['basket', 'pails'], 2); this.houseAir(R, 3); },
  pre_elisedoor(R) { this.portal(R); },
  elisedoor(R) { this.flank(R, (at, yaw, k) => { if (this.put('nightLamp', ...at(1.2, 2.7), 0, { loose: true })) { const [x, z] = at(1.2, 2.7); this.lamp('globe', x, 1.6, z); } for (const d of [5, 9]) { const [x, z] = at(d, 3.6); if (this.put('oldDoor', x, z, yaw + k * .35, { loose: true })) this.lamp('glow', x, .6, z, { c: '#ffd080', i: .7 }); } }); const t = R.portal; if (t) { this.put('rugLong', t.wx + t.nx * 5, t.wz + t.nz * 5, t.yaw, { ghost: true, c: [.55, .62, .8] }); this.lamp('moon', t.wx + t.nx * 6, 6, t.wz + t.nz * 6, { c: '#e4e8ff', i: 1.9 }); } this.clocks(R, 2); this.sconces(R, 2); this.houseAir(R, 5); },
  /** 못 가는 곳: 거꾸로 매달린 나무와 떠다니는 조각들 */
  memorySky() {
    const { W, H } = this, far = (x, z, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.isF(x + i, z + j)) return false; return true; }, behind = (x, z) => { for (let k = 1; k <= 3; k++) if (this.isF(x + k, z) || this.isF(x, z + k)) return true; return false; }, G = this.outdoor, got = [];
    for (let k = 0; k < 1500 && got.length < (G ? 40 : 34); k++) { const x = this.i(1, W - 2), z = this.i(1, H - 2); if (!far(x, z, 0) || far(x, z, 4) || got.some(q => Math.hypot(q[0] - x, q[1] - z) < (G ? 2.2 : 3))) continue; const b = behind(x, z), px = this.wx(x) + 1, pz = this.wz(z) + 1; if (!b && !far(x, z, 1)) continue; got.push([x, z]);
      if (G && b && this.p(.62)) this.put(this.pick(['tree', 'tree2']), px - .5, pz - .5, this.r(6), { ghost: true, y: this.r(4.9, 5.6), roll: PI + this.r(-.12, .12), s: this.r(1, 1.3) }); else this.put(this.pick(G ? ['isleTomb', 'isleTree', 'oldDoor', 'isleTomb'] : ['wallChunk', 'oldDoor', 'wallChunk', 'doorRow', 'bedEmpty']), px, pz, this.r(6), { ghost: true, y: b ? this.r(2, 3.6) : -this.r(1.6, 5), pitch: this.r(-.4, .4), roll: this.r(-.45, .45), s: this.r(1, 1.4), bob: this.r(.1, .3) }); }
  },
};
