// 2·3장 지역의 방 꾸밈(순수 계산). level-gen의 Gen에 얹는다: this = Gen.
const PI = Math.PI, H2 = PI / 2;
export const PROPS2 = { towerGate: { col: [[0, 0, 0, 0, 1.2]], tall: 1 } };
export const FLAME2 = {};
const T0 = { path: ['nave', 'cloister', 'refectory', 'library', 'nave', 'scriptorium'], side: ['chapel', 'library', 'chapel', 'cloister', 'scriptorium'], start: 'narthex', end: 'descent' };
export const ROOMS2 = { city: T0, bath: T0, mem_abbey: T0, mem_grave: { path: ['rows', 'crypts', 'opengraves', 'grove', 'pyre', 'rows'], side: ['angel', 'crypts', 'grove', 'opengraves'], start: 'gatehouse', end: 'burial' } };
export const EXITN2 = { city: '목욕탕으로 내려가는 문', bath: '군주의 침실 문', bed: '깨어나는 문', regrave: '엘리즈의 집 현관', rehouse: '내 방의 문', mirror: '눈을 뜨는 문', tower: '다음 층으로 가는 문' };
export const METHODS = {
  /** 야영지의 무한의 탑 입구 */
  towerAt(x, z) {
    this.props = this.props.filter(p => !(!p.col?.length && p.t !== 'stringLight' && Math.hypot(p.x - x, p.z - z) < 1.9)); const yaw = PI / 4, k = Math.SQRT1_2; this.thing('tower', x, z, yaw, { col: 'towerGate', force: true, room: 0 });
    this.lamp('cold', x + k * 1.25, 1.5, z + k * 1.25, { fl: 0, i: .9, c: '#8fb8ff' }); this.decal('ringstone', x, z, 5, { yaw: 0, a: .8 }); this.decal('stain', x + k, z + k, 3.4, { a: .7 });
  },
};
void H2;
