// 2·3장 지역과 탑 무대의 빛·색. level.js가 합쳐 쓴다. 열쇠는 테마 이름, 기억 속 지역은 mem_<테마>
export const MOOD2 = {
  city: { gfx: { ambient: '#5e6c98', ambientI: 1.25, sun: '#9aaee4', sunI: 1.6, fog: '#03040a', dark: [11.5, 20.5], lamp: '#ffbe84', lampI: 7.5, bloom: 1, exposure: 1.32, tint: '#f6f7ff' }, mist: ['#8b98cc', .34, 1], lm: .95, base: [.010, .014, .030] },
  bath: { gfx: { ambient: '#5e868e', ambientI: 1.2, sun: '#a8dcd8', sunI: 1.4, fog: '#02070a', dark: [11.5, 20.5], lamp: '#ffc490', lampI: 7, bloom: 1.05, exposure: 1.32, tint: '#f4fffc' }, mist: ['#b4dcd8', .5, 1.15], lm: .95, base: [.008, .020, .022] },
  bed: { gfx: { ambient: '#6d66ac', ambientI: 1.15, sun: '#b6c0ff', sunI: 1.8, fog: '#05030c', dark: [17, 29], lamp: '#ffc898', lampI: 5.5, bloom: 1.05, exposure: 1.32, tint: '#f8f4ff' }, mist: ['#a79ce0', .26, 1], lm: .85, base: [.016, .014, .034] },
  mirror: { gfx: { ambient: '#5c6684', ambientI: .95, sun: '#c8d4f0', sunI: 1.6, fog: '#020206', dark: [17, 29], lamp: '#ffd2a0', lampI: 5.5, bloom: 1.1, exposure: 1.32, tint: '#f6f8ff' }, mist: ['#8f9cc0', .14, .85], lm: .85, base: [.010, .012, .022] },
  mem_grave: { gfx: { ambient: '#8a98a8', ambientI: 1.35, sun: '#c4ced8', sunI: 1.75, fog: '#0a0d12', dark: [12, 21], lamp: '#ffc987', lampI: 6.5, bloom: 1.05, exposure: 1.32, tint: '#f4f4f0' }, mist: ['#c2ccd6', .5, 1.12], lm: .9, base: [.016, .019, .024] },
  mem_abbey: { gfx: { ambient: '#8390a4', ambientI: 1.3, sun: '#c0c8d6', sunI: 1.4, fog: '#070910', dark: [12, 21], lamp: '#ffcb8c', lampI: 6.5, bloom: 1.05, exposure: 1.32, tint: '#f6f3ee' }, mist: ['#bcc6d4', .3, 1], lm: .95, base: [.015, .017, .023] },
};
export const WARM2 = { city: '#8fe0d8', bath: '#a996ff', bed: '#ffe6b8', regrave: '#ffd98a', rehouse: '#e8e4ff', mirror: '#fff0c8' };
export const DUST2 = { city: '#a8b6ff', bath: '#c8f4ee', bed: '#c8b8ff', mirror: '#dce6ff', mem_grave: '#ffe0a0', mem_abbey: '#ffe0a0' };
export const TINT2 = { dormstreet: [.94, .92, 1.12], ladycourt: [.94, .94, 1.12], tavern: [1.1, .98, .86], lampyard: [.92, .92, .98], boilers: [1.1, .9, .78], steamroom: [1.06, .96, .88], cistern: [.8, 1, 1.04], plunge: [.92, 1.04, 1.02] };
/** 물빛: 깊은 곳, 번득임 */
export const WATER2 = { city: ['#0a2436', '#6f9cc8'], bath: ['#08383c', '#7fe4d8'] };
/** 어느 벽 조각·텍스처를 쓰나 */
export const TEX2 = { mem_abbey: { floor_a: 'house', floor_nr: 'house', wall_a: 'mirror', wall_nr: 'mirror' }, mem_grave: { floor_a: 'fade', wall_a: 'fade' } };
export const WTINT2 = { city: '#f0f0f2', bath: '#f4f6f6', bed: '#f0eef6', mirror: '#eef0f6', mem_grave: '#e6eaee', mem_abbey: '#cdd3da' };
export const FTINT2 = { city: '#eeeef0', bath: '#f2f4f4', bed: '#c2bfcc', mirror: '#eef0f6', mem_grave: '#dfe4ea', mem_abbey: '#c6cdd4' };
