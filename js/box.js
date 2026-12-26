// 어디서 도는 판인지와 저장소. 다른 모듈에 기대지 않는다(개인정보처리방침 페이지가 rank.js와 함께 이것만 부른다)
/** 게임 포털(크레이지게임즈)에 올리는 판이면 { ads: 광고를 켠 판인지 }, 우리 주소에서는 null. tools/portal.py가 만든 index.html만 켠다 */
export const portal = globalThis.ABYSS_PORTAL || null;
/** 12세 기준: 피 대신 재와 먼지 */ export const SOFT = !!portal;
/** 저장소. 포털에서는 로그인한 사람의 계정에 저장된다(글자만, 모두 합쳐 1MB). 그 밖에는 이 브라우저 */
export const box = globalThis.ABYSS_STORE || { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) };
/** 포털 저장소는 1초쯤 모았다가 계정에 올린다. 페이지를 새로 열기 전에 그만큼 기다린다 */
export const settled = f => { portal ? setTimeout(f, 1800) : f(); };
