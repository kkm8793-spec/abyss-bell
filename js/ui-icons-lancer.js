// 창기사 아이콘. 그림체는 ui-icons.js와 같다: 뼈색(currentColor) 덩어리 + 직업색(--ac) + 어두운 칼집 선(--ink)
const I = 'var(--ink,#120e0a)', A = 'var(--ac,#dfe8ff)', C = 'currentColor';
/** 언월도. 원점은 자루 가운데, 날이 위(-y) */
const gl = (x, y, r, s, f = C) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-1.9-6H1.9V31L0 34L-1.9 31Z" fill="${f}"/><path d="M-4-5C-14-15-12-31 7-38C1-30 3-21 6-15L13-17C11-11 8-7 4.5-5Z" fill="${f}"/><path d="M-3-9C-8-16-7-26 1-32" stroke="${I}" stroke-width="1.6" fill="none"/><path d="M-5-6H5.5V-2H-5Z" fill="${A}"/><path d="M-2 14H2M-2 18H2" stroke="${I}" stroke-width="1.3"/></g>`;
export const icons = {
  glaive: `<path d="M3 47C1 20 21 2 50 5C62 7 63 18 57 25C55 14 43 10 32 14C19 19 11 31 13 50Z" fill="${A}"/><path d="M8 42C9 26 20 13 36 9" stroke="${I}" stroke-width="1.7" fill="none"/><path d="M14 56C26 62 44 60 54 48C46 54 30 57 19 51Z" fill="${A}" opacity=".7"/>${gl(33, 37, 38, .94)}`,
  thrust: `<path d="M1 15L36 25L4 23ZM1 49L36 39L4 41Z" fill="${A}"/><path d="M0 32L20 29V35Z" fill="${A}"/><path d="M34 8C44 14 49 22 50 32C49 42 44 50 34 56C39 48 41 40 41 32C41 24 39 16 34 8Z" fill="${A}" opacity=".55"/><path d="M4 30H40L38 24L63 32L38 40L40 34H4Z" fill="${C}"/><path d="M42 32H57M14 30V34M19 30V34" stroke="${I}" stroke-width="1.7"/>`,
  parry: `<path d="M32 3A29 29 0 1 1 31.9 3ZM32 9A23 23 0 1 0 32.1 9Z" fill="${A}" fill-rule="evenodd"/><path d="M40 14A19 19 0 1 0 48 42A16 16 0 1 1 40 14Z" fill="${A}" opacity=".55"/>${gl(29, 37, 40, .8)}<path d="M50 6L53 14L61 17L53 20L50 28L47 20L39 17L47 14Z" fill="${C}" stroke="${I}" stroke-width="1.6"/>`,
  vault: `<path d="M41 2A19 19 0 1 0 60 26A15 15 0 0 1 41 2Z" fill="${A}"/><path d="M14 4L19 26L9 9ZM30 3L31 16L25 6Z" fill="${A}" opacity=".7"/>${gl(27, 21, 192, .76)}<path d="M2 57L14 52L20 56L28 50L35 56L43 51L50 55L62 53L52 62H12Z" fill="${C}"/><path d="M11 46L7 38M44 45L49 38" stroke="${A}" stroke-width="2.6"/>`,
  eclipse: `${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 32 32)" d="M32 ${i % 3 ? 5 : 0}L34.2 16H29.8Z" fill="${A}"/>`).join('')}<circle cx="32" cy="32" r="19" fill="${C}"/><circle cx="32.8" cy="32.6" r="16" fill="${I}"/><path d="M21 41A15 15 0 0 0 45 41" stroke="${A}" stroke-width="1.8" fill="none"/><path d="M45 15L47 20L52 22L47 24L45 29L43 24L38 22L43 20Z" fill="${C}"/>`,
  weapon_lancer: gl(27, 38, 40, 1.12),
};
