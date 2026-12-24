// 게임 데이터(수치와 글). 로직은 여기에 두지 않는다.
export const TITLE = '악마를 삼킨 자';
export const MAX_LEVEL = 24;
/** 직업 순서(선택 화면) */
export const CLASS_ORDER = ['knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer'];
/** aim: self 자기중심 / dir 방향 / point 지점 / foe 적 지정. hold: 누르는 동안 유지 */
export const CLASSES = {
  knight: {
    name: '혈기사', tag: '대검 · 근접 · 묵직함', color: '#ff3b2f', res: '분노', resColor: '#d8322a', resMax: 100, resStart: 0, resRegen: -1.5,
    hp: 150, armor: 12, speed: 5.3, desc: '맞을수록, 때릴수록 분노가 찬다. 적진 한복판에서 대검을 휘두르는 전사.', diff: 1,
    skills: [
      { id: 'cleave', name: '대검 연격', icon: 'sword', aim: 'dir', range: 2.7, cd: 0, cost: 0, mul: 1, desc: '3연속 베기. 마지막 일격은 땅을 울리며 크게 때린다. 맞힐 때마다 분노 획득.' },
      { id: 'dash', name: '돌진 베기', icon: 'dash', aim: 'dir', range: 7, cd: 5, cost: 15, mul: 1.9, desc: '조준한 방향으로 돌진하며 경로의 적을 모두 벤다. 돌진 중 무적.' },
      { id: 'whirl', name: '피의 회오리', icon: 'whirl', aim: 'self', hold: true, range: 3.1, cd: 1.5, cost: 8, drain: 20, mul: .62, desc: '누르는 동안 회전하며 이동. 초당 분노 20을 쓰고 주변 적을 계속 벤다.' },
      { id: 'leap', name: '대지 파쇄', icon: 'leap', aim: 'point', range: 8.5, radius: 3.6, cd: 9, cost: 25, mul: 3.2, desc: '조준한 곳으로 뛰어올라 내려찍는다. 넓은 범위 피해와 기절.' },
      { id: 'judge', name: '심판의 검비', icon: 'judge', aim: 'self', range: 8, cd: 38, cost: 0, mul: 2.2, ult: true, desc: '거대한 핏빛 검이 주변에 쏟아지고, 마지막 대검이 모든 것을 가른다.' },
    ],
    talents: [
      { id: 'dash2', name: '핏빛 잔상', skill: 1, desc: '돌진 베기를 2회까지 연속으로 쓸 수 있다.' },
      { id: 'dashBleed', name: '벌어진 상처', skill: 1, desc: '돌진에 맞은 적이 4초간 출혈 피해를 입는다.' },
      { id: 'dashWave', name: '검풍', skill: 1, desc: '돌진이 끝날 때 앞으로 뻗는 검기를 날린다.' },
      { id: 'whirlPull', name: '소용돌이', skill: 2, desc: '회오리가 주변 적을 끌어당긴다.' },
      { id: 'whirlFire', name: '불타는 회오리', skill: 2, desc: '회오리가 불길을 두르고 화상을 입힌다.' },
      { id: 'whirlHeal', name: '피의 갈증', skill: 2, desc: '회오리로 준 피해의 6%만큼 회복한다.' },
      { id: 'leapQuake', name: '여진', skill: 3, desc: '착지 후 0.5초 간격으로 여진이 2번 더 퍼진다.' },
      { id: 'leapArmor', name: '강철 의지', skill: 3, desc: '착지하면 4초간 받는 피해가 40% 줄어든다.' },
      { id: 'leapReset', name: '연속 강하', skill: 3, desc: '대지 파쇄로 적을 처치하면 재사용 대기시간이 70% 줄어든다.' },
    ],
  },
  mage: {
    name: '원소술사', tag: '불·얼음·번개 · 원거리', color: '#5aa8ff', res: '마나', resColor: '#3f74ff', resMax: 100, resStart: 100, resRegen: 9,
    hp: 100, armor: 4, speed: 5.4, desc: '원소를 번갈아 쓰면 공명이 쌓여 더 강해진다. 멀리서 화면을 터뜨리는 마법사.', diff: 2,
    skills: [
      { id: 'bolt', name: '원소 화살', icon: 'bolt', aim: 'dir', range: 11, cd: 0, cost: 0, mul: .8, desc: '적을 살짝 쫓아가는 화살. 세 번째는 세 갈래로 나간다. 맞히면 마나 회복.' },
      { id: 'meteor', name: '유성', icon: 'meteor', aim: 'point', range: 11, radius: 3.2, cd: 6, cost: 28, mul: 3.6, desc: '조준한 곳에 유성을 떨어뜨린다. 화상을 입히고 불타는 땅을 남긴다.' },
      { id: 'chain', name: '연쇄 번개', icon: 'chain', aim: 'dir', range: 10, cd: 3.5, cost: 18, mul: 1.7, desc: '적 6명까지 튀는 번개. 얼어붙은 적에게는 피해가 1.5배.' },
      { id: 'nova', name: '서릿발', icon: 'nova', aim: 'self', range: 5, cd: 10, cost: 25, mul: 1.5, desc: '주변을 얼려 2초간 움직이지 못하게 한다. 포위됐을 때의 생명줄.' },
      { id: 'star', name: '별의 종말', icon: 'star', aim: 'point', range: 10, radius: 6.5, cd: 42, cost: 0, mul: 9, ult: true, desc: '적을 빨아들이는 검은 별을 띄운 뒤 초신성으로 터뜨린다.' },
    ],
    talents: [
      { id: 'meteor3', name: '유성우', skill: 1, desc: '작은 유성 2개가 근처에 함께 떨어진다.' },
      { id: 'meteorFast', name: '낙하 가속', skill: 1, desc: '유성이 훨씬 빨리 떨어지고 마나 소모가 10 줄어든다.' },
      { id: 'meteorBurn', name: '용암 지대', skill: 1, desc: '불타는 땅이 2배 넓어지고 2배 오래간다.' },
      { id: 'chain12', name: '과충전', skill: 2, desc: '연쇄 번개가 12명까지 튄다.' },
      { id: 'chainStun', name: '감전', skill: 2, desc: '번개에 맞은 적이 0.7초 기절한다.' },
      { id: 'chainEcho', name: '메아리 번개', skill: 2, desc: '0.4초 뒤 같은 방향으로 한 번 더 나간다.' },
      { id: 'novaSpike', name: '얼음 가시', skill: 3, desc: '서릿발 뒤 사방으로 얼음 가시 12개가 날아간다.' },
      { id: 'novaShatter', name: '산산조각', skill: 3, desc: '얼어붙은 적이 죽으면 터지며 주변에 피해를 준다.' },
      { id: 'novaShield', name: '빙결 갑옷', skill: 3, desc: '서릿발을 쓰면 최대 체력 25%의 보호막을 얻는다.' },
    ],
  },
  rogue: {
    name: '그림자 칼잡이', tag: '쌍단검 · 기동 · 처형', color: '#28e0b8', res: '기력', resColor: '#e8c33a', resMax: 100, resStart: 100, resRegen: 16,
    hp: 118, armor: 7, speed: 5.9, desc: '표식을 새기고 그림자로 파고들어 터뜨린다. 손이 바쁜 만큼 강한 암살자.', diff: 3,
    skills: [
      { id: 'flurry', name: '쌍검 난격', icon: 'daggers', aim: 'dir', range: 2.2, cd: 0, cost: 0, mul: .62, desc: '4연속 빠른 베기. 뒤에서 찌르면 반드시 치명타.' },
      { id: 'fan', name: '칼날 부채', icon: 'fan', aim: 'dir', range: 8, cd: 4, cost: 25, mul: .85, desc: '단검 7개를 부채꼴로 던지고 되돌아온다. 맞을 때마다 표식 1개(최대 5개).' },
      { id: 'step', name: '그림자 걸음', icon: 'step', aim: 'foe', range: 9, cd: 6, cost: 15, mul: 1.8, desc: '적의 등 뒤로 순간이동해 찌르고 표식을 모두 터뜨린다. 처치하면 즉시 다시 사용 가능.' },
      { id: 'smoke', name: '연막탄', icon: 'smoke', aim: 'point', range: 7, radius: 3.4, cd: 12, cost: 20, mul: .6, desc: '연막 안에서는 은신하고 적은 느려진다. 은신 중 첫 공격은 3배 피해.' },
      { id: 'dance', name: '무영난무', icon: 'dance', aim: 'self', range: 9, cd: 36, cost: 0, mul: 1.5, ult: true, desc: '그림자가 되어 주변 적 사이를 14번 베고 지나간다. 사용 중 무적.' },
    ],
    talents: [
      { id: 'fan12', name: '칼날 폭풍', skill: 1, desc: '단검을 12개 던진다.' },
      { id: 'fanVenom', name: '맹독', skill: 1, desc: '단검이 4초간 독 피해를 입힌다.' },
      { id: 'fanFree', name: '손재주', skill: 1, desc: '되돌아온 단검을 받을 때마다 기력 4를 얻는다.' },
      { id: 'stepNova', name: '그림자 파열', skill: 2, desc: '그림자 걸음이 주변 적에게도 60% 피해를 준다.' },
      { id: 'stepClone', name: '잔영', skill: 2, desc: '떠난 자리에 2초간 적을 끌어들이고 폭발하는 분신을 남긴다.' },
      { id: 'step2', name: '이중 도약', skill: 2, desc: '그림자 걸음을 2회까지 쓸 수 있다.' },
      { id: 'smokeBlast', name: '화약 연막', skill: 3, desc: '연막탄이 떨어질 때 크게 폭발한다.' },
      { id: 'smokeHeal', name: '숨 고르기', skill: 3, desc: '연막 안에서 초당 체력 4%를 회복한다.' },
      { id: 'smokeLong', name: '짙은 안개', skill: 3, desc: '연막이 2배 오래가고 재사용 대기시간이 3초 줄어든다.' },
    ],
  },
  gunner: {
    name: '마탄사수', tag: '연발 석궁 · 저격 · 덫', color: '#ffb43a', res: '화약', resColor: '#d98a1e', resMax: 100, resStart: 100, resRegen: 13,
    hp: 108, armor: 6, speed: 5.5, desc: '멀리 있는 적일수록 아프게 때린다. 덫을 깔고 물러서며 전장을 설계하는 사냥꾼.', diff: 1,
    skills: [
      { id: 'shot', name: '연발 사격', icon: 'crossbow', aim: 'dir', range: 11.5, cd: 0, cost: 0, mul: .72, desc: '누르고 있으면 점점 빨라진다. 6m보다 먼 적에게는 피해 25% 증가. 회피 직후 첫 발은 3갈래로 나간다.' },
      { id: 'pierce', name: '관통탄', icon: 'pierce', aim: 'dir', range: 14, cd: 5, cost: 24, mul: 3.6, desc: '모든 적을 꿰뚫는 무거운 한 발. 반동으로 뒤로 밀려난다. 멀리 맞힐수록 강하다.' },
      { id: 'trap', name: '폭렬 덫', icon: 'trap', aim: 'point', range: 8, radius: 2.9, cd: 8, cost: 18, mul: 2.8, desc: '덫을 던져 놓는다. 적이 밟으면 폭발하며 1초간 기절시킨다. 2개까지 모아 둘 수 있다.' },
      { id: 'blast', name: '산탄 도약', icon: 'blast', aim: 'dir', range: 5.2, cd: 7, cost: 20, mul: 3.4, desc: '앞을 산탄으로 날려 버리고 뒤로 크게 물러난다. 뛰는 동안 무적.' },
      { id: 'seventh', name: '일곱 번째 마탄', icon: 'seventh', aim: 'self', range: 12, cd: 38, cost: 0, mul: 1.15, ult: true, desc: '스스로 적을 쫓는 마탄 일곱 발. 적 사이를 튕겨 다니다 가장 강한 적에게 한꺼번에 꽂힌다.' },
    ],
    talents: [
      { id: 'pierceFire', name: '소이탄', skill: 1, desc: '관통탄이 지나간 길이 3초간 불탄다.' },
      { id: 'pierceMark', name: '사냥 표식', skill: 1, desc: '관통탄에 맞은 적은 4초간 받는 피해가 20% 늘어난다.' },
      { id: 'pierce2', name: '쌍발 장전', skill: 1, desc: '관통탄을 2회까지 연속으로 쓸 수 있다.' },
      { id: 'trapPull', name: '갈고리 덫', skill: 2, desc: '덫이 터지기 직전 주변 적을 끌어당긴다.' },
      { id: 'trapFrost', name: '서리 화약', skill: 2, desc: '덫이 적을 1.5초간 얼린다.' },
      { id: 'trap3', name: '덫 가방', skill: 2, desc: '덫을 3개까지 모아 두고, 재사용 대기시간이 25% 줄어든다.' },
      { id: 'blastTrap', name: '떠나며 남긴 것', skill: 3, desc: '산탄 도약으로 떠난 자리에 덫을 하나 남긴다.' },
      { id: 'blastReload', name: '재장전', skill: 3, desc: '산탄 도약 후 3초간 연발 사격이 최고 속도가 된다.' },
      { id: 'blastWide', name: '쇠못 산탄', skill: 3, desc: '산탄 범위가 40% 넓어지고 적을 밀어낸다.' },
    ],
  },
  witch: {
    name: '뼈무녀', tag: '망자 소환 · 시체 폭발', color: '#c77dff', res: '영혼', resColor: '#9a52e0', resMax: 100, resStart: 50, resRegen: 3,
    hp: 104, armor: 5, speed: 5.2, desc: '쓰러진 적이 많을수록 강해진다. 해골을 앞세우고 시체를 터뜨리는 망자의 무녀.', diff: 2,
    skills: [
      { id: 'soul', name: '원혼 화살', icon: 'soul', aim: 'dir', range: 10.5, cd: 0, cost: 0, mul: .74, desc: '적을 쫓는 원혼을 날린다. 맞히면 영혼을 얻고, 세 번째는 큰 원혼이 관통한다.' },
      { id: 'raise', name: '망자 소환', icon: 'raise', aim: 'self', range: 6, cd: 7, cost: 28, mul: .55, desc: '해골 전사 2명을 일으킨다(최대 4명, 22초). 근처에 시체가 있으면 그 자리에서 더 강하게 일어난다.' },
      { id: 'spear', name: '뼈창', icon: 'spear', aim: 'dir', range: 12, cd: 4, cost: 20, mul: 3, desc: '적을 꿰뚫는 거대한 뼈창. 끝에서 부서지며 파편이 튄다.' },
      { id: 'corpse', name: '시체 폭발', icon: 'corpse', aim: 'point', range: 10.5, radius: 3.4, cd: 2.2, cost: 16, mul: 2.4, desc: '조준한 곳의 시체를 최대 4구까지 터뜨린다. 시체가 없으면 해골 전사 하나를 터뜨린다. 보스는 맞을 때마다 시체로 쓸 뼛조각을 흘린다.' },
      { id: 'giant', name: '백골 거인', icon: 'giant', aim: 'point', range: 8, radius: 4.2, cd: 45, cost: 0, mul: 3.4, ult: true, desc: '땅을 찢고 백골 거인을 부른다. 14초 동안 앞장서서 적을 내려찍는다.' },
    ],
    talents: [
      { id: 'raise3', name: '늘어나는 무리', skill: 1, desc: '한 번에 3명을 일으키고 최대 6명까지 거느린다.' },
      { id: 'raiseBurst', name: '마지막 충성', skill: 1, desc: '해골 전사가 사라질 때 폭발해 피해를 준다.' },
      { id: 'raiseMage', name: '해골 술사', skill: 1, desc: '일어난 해골 중 하나는 멀리서 뼈 화살을 쏜다.' },
      { id: 'spearThree', name: '세 갈래 뼈창', skill: 2, desc: '뼈창이 세 갈래로 나간다. 양옆 창은 피해가 절반.' },
      { id: 'spearWall', name: '뼈의 벽', skill: 2, desc: '뼈창에 맞은 적이 1초간 뼈에 묶여 움직이지 못한다.' },
      { id: 'spearSoul', name: '영혼 갈취', skill: 2, desc: '뼈창으로 맞힌 적마다 영혼 7을 얻는다.' },
      { id: 'corpseChain', name: '연쇄 폭발', skill: 3, desc: '시체 폭발로 죽은 적도 곧바로 터진다.' },
      { id: 'corpseHeal', name: '피의 성찬', skill: 3, desc: '터진 시체마다 체력 4%를 회복한다.' },
      { id: 'corpseCurse', name: '썩은 숨결', skill: 3, desc: '터진 자리에 독기가 남아 4초간 피해를 준다.' },
    ],
  },
  lancer: {
    name: '월식창', tag: '언월도 · 연계 · 받아치기', color: '#dfe8ff', res: '월광', resColor: '#8fa6e8', resMax: 100, resStart: 60, resRegen: 7,
    hp: 124, armor: 8, speed: 5.7, desc: '긴 창끝의 거리를 지배한다. 받아치고, 찌르고, 달처럼 떨어지는 무희.', diff: 3,
    skills: [
      { id: 'glaive', name: '언월무', icon: 'glaive', aim: 'dir', range: 3.4, cd: 0, cost: 0, mul: .82, desc: '4연속 넓은 베기. 창끝(먼 거리)으로 맞히면 피해 30% 증가.' },
      { id: 'thrust', name: '월광 찌르기', icon: 'thrust', aim: 'dir', range: 6, cd: 5.5, cost: 12, mul: 1.5, desc: '앞으로 파고들며 찌른다. 2초 안에 다시 누르면 3단까지 이어지고 점점 강해진다.' },
      { id: 'parry', name: '달그림자', icon: 'parry', aim: 'self', range: 4.2, cd: 5, cost: 8, mul: 3.6, desc: '0.5초간 받아치기 자세. 이때 맞으면 피해를 무효로 하고 주변을 크게 벤다. 성공하면 바로 다시 쓸 수 있다.' },
      { id: 'vault', name: '초승달 낙하', icon: 'vault', aim: 'point', range: 8.5, radius: 3.4, cd: 8, cost: 22, mul: 3, desc: '달까지 뛰어올라 조준한 곳에 내리꽂힌다. 공중에서는 무적.' },
      { id: 'eclipse', name: '개기월식', icon: 'eclipse', aim: 'self', range: 9.5, cd: 40, cost: 0, mul: 1.7, ult: true, desc: '하늘에 검은 달이 뜬다. 달빛 초승달이 사방을 가르고, 마지막에 달이 떨어진다.' },
    ],
    talents: [
      { id: 'thrustWave', name: '창기', skill: 1, desc: '마지막 찌르기가 앞으로 뻗는 창기를 날린다.' },
      { id: 'thrustBleed', name: '깊은 상처', skill: 1, desc: '찌르기에 맞은 적이 4초간 출혈 피해를 입는다.' },
      { id: 'thrustReset', name: '끝없는 연격', skill: 1, desc: '찌르기로 적을 처치하면 처음부터 다시 이을 수 있다.' },
      { id: 'parryLong', name: '고요한 달', skill: 2, desc: '받아치기 자세가 0.35초 길어진다.' },
      { id: 'parryMoon', name: '되비친 달빛', skill: 2, desc: '받아치면 달빛 칼날 6개가 적을 쫓아간다.' },
      { id: 'parryHeal', name: '만월의 숨', skill: 2, desc: '받아치면 체력 12%를 회복한다.' },
      { id: 'vaultTwice', name: '물수제비', skill: 3, desc: '착지 후 한 번 더 튀어 올라 가까운 적을 찍는다.' },
      { id: 'vaultFrost', name: '서리 달', skill: 3, desc: '착지한 곳의 적을 1.5초 얼린다.' },
      { id: 'vaultGrav', name: '달의 인력', skill: 3, desc: '떨어지기 직전 주변 적을 착지점으로 끌어당긴다.' },
    ],
  },
};
export const COMMON_TALENTS = [
  { id: 'vigor', name: '강인함', max: 3, desc: '최대 체력 +15%.' },
  { id: 'might', name: '살기', max: 3, desc: '모든 피해 +10%.' },
  { id: 'precision', name: '급소 간파', max: 3, desc: '치명타 확률 +6%, 치명타 피해 +15%.' },
  { id: 'haste', name: '기민함', max: 2, desc: '이동 속도 +7%, 재사용 대기시간 -8%.' },
  { id: 'dodge3', name: '물 흐르듯', max: 1, desc: '회피를 3번까지 연속으로 쓸 수 있다.' },
  { id: 'insight', name: '악마의 눈', max: 1, desc: '간파에 성공하면 다음 3초간 피해 +50%, 스킬 대기시간 2초 감소.' },
];
export const DODGE = { charges: 2, recharge: 2.4, dur: .38, iframe: .3, perfect: .2, dist: { knight: 3.6, mage: 5, rogue: 4.4, gunner: 4.2, witch: 4.6, lancer: 4.4 } };

// ── 아이템 ──
export const SLOTS = { weapon: '무기', helm: '투구', armor: '갑옷', boots: '장화', charm: '부적' };
export const RARITY = [
  { name: '일반', color: '#c9c3b8', affix: 0, k: 1 }, { name: '마법', color: '#6f9dff', affix: 1, k: 1.08 },
  { name: '희귀', color: '#ffd84a', affix: 3, k: 1.18 }, { name: '전설', color: '#ff8a1f', affix: 3, k: 1.32 },
];
/** pct면 % 표시. roll: [최소,최대] (아이템 레벨 1 기준, grow만큼 레벨당 증가) */
export const AFFIX = {
  dmg: { name: '피해', pct: 1, roll: [4, 8], grow: .5 }, crit: { name: '치명타 확률', pct: 1, roll: [2, 4], grow: .2 }, critDmg: { name: '치명타 피해', pct: 1, roll: [8, 15], grow: 1 },
  hp: { name: '최대 체력', roll: [10, 18], grow: 4 }, armor: { name: '방어력', roll: [3, 6], grow: 1.2 }, speed: { name: '이동 속도', pct: 1, roll: [2, 4], grow: .15 },
  cdr: { name: '재사용 대기시간 감소', pct: 1, roll: [2, 4], grow: .2 }, loh: { name: '적중 시 회복', roll: [1, 2], grow: .3 }, elem: { name: '스킬 피해', pct: 1, roll: [5, 9], grow: .6 }, gold: { name: '골드 획득', pct: 1, roll: [8, 15], grow: 1 },
};
export const BASES = {
  weapon: { knight: ['녹슨 대검', '사형집행인의 검', '핏빛 도끼검', '왕릉 파수검'], mage: ['비틀린 지팡이', '등대지기의 지팡이', '별무리 홀', '심연의 촛대'], rogue: ['이 빠진 단검', '까마귀 발톱', '독니 한 쌍', '달그림자 비수'], gunner: ['사냥꾼의 석궁', '쇠테 석궁', '묘지 파수 쇠뇌', '일곱 별 쇠뇌'], witch: ['갈비뼈 낫', '사슴뼈 홀', '무당의 뼈지팡이', '우는 해골 홀'], lancer: ['수비대 언월도', '은날 언월도', '서리달 창', '월식의 날'] },
  helm: ['낡은 두건', '철 투구', '순교자의 관', '까마귀 가면'], armor: ['해진 외투', '사슬 갑옷', '묘지기 갑주', '검은 미늘 갑옷'], boots: ['진흙 장화', '철판 장화', '순례자의 신', '그림자 신'], charm: ['뼈 부적', '금 간 유골 조각', '눈물 유리', '이름 없는 반지'],
};
export const PREFIX = { dmg: '잔혹한', crit: '날카로운', critDmg: '치명적인', hp: '굳건한', armor: '단단한', speed: '재빠른', cdr: '영민한', loh: '굶주린', elem: '울려 퍼지는', gold: '탐욕스러운' };
export const LEGENDS = [
  { id: 'thunder', slot: 'weapon', name: '천둥의 유언', desc: '치명타가 나면 25% 확률로 벼락이 떨어져 180% 피해를 준다.' },
  { id: 'ember', slot: 'armor', name: '잿불 심장', desc: '처치한 적이 폭발해 주변에 120% 화염 피해를 준다.' },
  { id: 'frost', slot: 'helm', name: '서리 어금니', desc: '공격이 적을 차갑게 하고, 5번 맞히면 얼린다.' },
  { id: 'skulls', slot: 'charm', name: '망자의 합창', desc: '전투 중 6초마다 추적하는 해골 3개를 날린다.' },
  { id: 'oath', slot: 'weapon', name: '피의 서약', desc: '피해의 4%를 회복한다. 체력이 40% 아래면 피해 +40%.' },
  { id: 'bell', slot: 'charm', name: '멎은 심장', desc: '간파에 성공하면 주변 적의 심장이 멎어 1.5초 얼어붙는다.' },
  { id: 'twin', slot: 'helm', name: '쌍둥이 그림자', desc: '첫 번째 스킬이 30% 확률로 대기시간 없이 다시 준비된다.' },
  { id: 'comet', slot: 'boots', name: '혜성 발자국', desc: '회피한 자리가 폭발해 150% 피해를 준다.' },
];
export const UPGRADE = { max: 5, perLevel: .12, cost: (ilvl, up) => Math.round((25 + ilvl * 14) * (1 + up * .9)) };

// ── 적 ── (hp·dmg는 레벨 1 기준)
export const FOES = {
  zombie: { name: '썩은 순례자', hp: 46, dmg: 12, speed: 1.7, r: .45, mass: 1, xp: 9 },
  skel: { name: '해골 파수병', hp: 38, dmg: 13, speed: 3, r: .42, mass: .8, xp: 10 },
  archer: { name: '해골 궁수', hp: 28, dmg: 12, speed: 2.7, r: .4, mass: .7, xp: 11 },
  hound: { name: '굶주린 사냥개', hp: 30, dmg: 10, speed: 5.4, r: .5, mass: .7, xp: 9 },
  cultist: { name: '침묵의 사제', hp: 36, dmg: 15, speed: 2.3, r: .42, mass: .8, xp: 14 },
  bloater: { name: '부푼 시체', hp: 62, dmg: 26, speed: 1.9, r: .62, mass: 1.5, xp: 13 },
  wraith: { name: '흐느끼는 망령', hp: 42, dmg: 16, speed: 3.3, r: .42, mass: .6, xp: 14 },
  brute: { name: '도살꾼', hp: 190, dmg: 27, speed: 2.3, r: .85, mass: 4, xp: 40 },
  digger: { name: '묘지기 그롬', title: '무덤에 먹힌 자', hp: 760, dmg: 18, speed: 2.6, r: 1, mass: 12, xp: 220, boss: true },
  ringer: { name: '거인 모르반', title: '군주에게 먹힌 자', hp: 2150, dmg: 16, speed: 2.5, r: 1.4, mass: 30, xp: 900, boss: true },
  // 1장 중간 보스
  prior: { name: '수도원장 베른', title: '사슬을 놓지 않는 자', hp: 820, dmg: 17, speed: 2.5, r: .9, mass: 12, xp: 260, boss: true, mid: true },
  embalm: { name: '염습사 오스카', title: '썩지 않게 하는 자', hp: 900, dmg: 17, speed: 2.7, r: .95, mass: 12, xp: 320, boss: true, mid: true },
  // 2장
  sleeper: { name: '몽유병자', hp: 50, dmg: 14, speed: 2.1, r: .45, mass: 1, xp: 11 },
  lampman: { name: '등불지기', hp: 38, dmg: 14, speed: 2.4, r: .42, mass: .8, xp: 14 },
  lamp: { name: '야경꾼 도로테', title: '불을 끄러 다니는 자', hp: 980, dmg: 18, speed: 2.8, r: .95, mass: 12, xp: 380, boss: true, mid: true },
  bather: { name: '때밀이 구스타프', title: '물을 갈지 않은 자', hp: 1150, dmg: 20, speed: 2.2, r: 1.2, mass: 18, xp: 430, boss: true, mid: true },
  sleep: { name: '잠의 군주 누메아', title: '아무도 깨우지 않는 자', hp: 2300, dmg: 18, speed: 2.4, r: 1.3, mass: 30, xp: 1100, boss: true, lord: true },
  // 3장
  warden: { name: '문지기', title: '내가 잠근 문', hp: 1200, dmg: 19, speed: 2.5, r: 1.05, mass: 16, xp: 500, boss: true, mid: true },
  echo: { name: '기억 속의 모르반', title: '끝내 고치지 못한 문 앞에서', hp: 1500, dmg: 19, speed: 2.7, r: 1.3, mass: 24, xp: 600, boss: true, mid: true },
  self: { name: '나', title: '내 얼굴을 한 것', hp: 2600, dmg: 18, speed: 4.6, r: .5, mass: 8, xp: 1400, boss: true, lord: true },
};
export const AFFIXES = {
  fire: { name: '불길', color: '#ff6a1f', desc: '지나간 자리에 불을 남긴다' }, frost: { name: '서리', color: '#7fd4ff', desc: '맞으면 느려진다' }, storm: { name: '뇌전', color: '#c9a0ff', desc: '번개를 튀긴다' },
  swift: { name: '신속', color: '#ffe27a', desc: '빠르다' }, ward: { name: '수호', color: '#9dffb0', desc: '보호막을 두른다' }, vamp: { name: '흡혈', color: '#ff4468', desc: '때리면 회복한다' },
};
/** 레벨에 따른 배수. 11까지(1장) · 24까지(2·3장) · 그 뒤(악몽·지옥·탑)로 갈수록 완만하다. 장비가 자라는 만큼에 맞췄다 */
const grow = (a, b, c = b) => l => a ** Math.min(l - 1, 10) * b ** clampL(l - 11, 13) * c ** Math.max(0, l - 24), clampL = (v, m) => Math.max(0, Math.min(m, v));
export const SCALE = { hp: l => 1.75 * grow(1.19, 1.16, 1.075)(l), dmg: l => 1.6 * grow(1.115, 1.08, 1.025)(l), xp: grow(1.16, 1.1), need: l => Math.round(85 * grow(1.3, 1.2)(l)) };
/** 난이도(0 보통, 1 악몽, 2 지옥): 적 레벨 +20씩 */
export const DIFFS = [{ name: '보통', lv: 0, loot: 1 }, { name: '악몽', lv: 20, loot: 1.6 }, { name: '지옥', lv: 40, loot: 2.4 }];

// ── 지역 ── ch 장, mid 중간 보스(잡아야 문이 열린다), boss 끝 방의 보스, arena 원형 보스 방 하나짜리
export const AREAS = {
  camp: { name: '순례자 야영지', theme: 'camp', music: 'camp', lv: 0, next: 'grave' },
  grave: { ch: 1, name: '안개 묘지', theme: 'grave', music: 'dark', lv: 1, foes: ['zombie', 'zombie', 'skel', 'hound'], packs: 9, elites: 2, next: 'abbey', boss: 'digger', goal: '묘지기 그롬에게서 수도원 열쇠를 빼앗기' },
  abbey: { ch: 1, name: '가라앉은 수도원', theme: 'abbey', music: 'dark', lv: 4, foes: ['skel', 'skel', 'archer', 'cultist', 'zombie'], packs: 10, elites: 1, seals: 3, mid: 'prior', next: 'crypt', goal: '봉인의 촛대 3개를 부수기' },
  crypt: { ch: 1, name: '숨죽인 납골당', theme: 'crypt', music: 'dark', lv: 7, foes: ['wraith', 'bloater', 'skel', 'cultist', 'hound', 'archer'], brutes: 3, packs: 10, elites: 3, mid: 'embalm', next: 'belfry', goal: '염습사 오스카를 찾아 쓰러뜨리기' },
  belfry: { ch: 1, name: '거꾸로 선 탑', theme: 'belfry', music: 'boss', lv: 10, arena: true, boss: 'ringer', next: 'camp', goal: '거인 모르반을 쓰러뜨리기' },
  city: { ch: 2, name: '불 꺼진 거리', theme: 'city', music: 'dark', lv: 12, foes: ['sleeper', 'sleeper', 'lampman', 'hound', 'zombie'], brutes: 1, packs: 11, elites: 2, mid: 'lamp', next: 'bath', goal: '야경꾼 도로테를 찾아 쓰러뜨리기' },
  bath: { ch: 2, name: '물 고인 목욕탕', theme: 'bath', music: 'dark', lv: 14, foes: ['sleeper', 'bloater', 'lampman', 'wraith', 'cultist'], brutes: 2, packs: 11, elites: 3, mid: 'bather', next: 'bed', goal: '때밀이 구스타프를 찾아 쓰러뜨리기' },
  bed: { ch: 2, name: '군주의 침실', theme: 'bed', music: 'boss', lv: 16, arena: true, boss: 'sleep', next: 'camp', goal: '잠의 군주 누메아를 깨우기' },
  regrave: { ch: 3, name: '기억하는 묘지', theme: 'grave', mood: 'memory', music: 'dark', lv: 18, foes: ['skel', 'archer', 'hound', 'zombie', 'wraith'], brutes: 2, packs: 11, elites: 3, mid: 'warden', next: 'rehouse', goal: '문지기를 찾아 쓰러뜨리기' },
  rehouse: { ch: 3, name: '엘리즈의 집', theme: 'abbey', mood: 'memory', music: 'dark', lv: 20, foes: ['cultist', 'wraith', 'skel', 'lampman', 'sleeper', 'bloater'], brutes: 2, packs: 11, elites: 4, mid: 'echo', next: 'mirror', goal: '기억 속의 모르반을 찾아 쓰러뜨리기' },
  mirror: { ch: 3, name: '내 방', theme: 'mirror', music: 'boss', lv: 22, arena: true, boss: 'self', next: 'camp', goal: '나를 쓰러뜨리기' },
  /** 무한의 탑. 층마다 다시 지어진다. 이야기 순서(ORDER)에 들지 않는다 */
  tower: { name: '무한의 탑', theme: 'belfry', music: 'battle', lv: 1, arena: true, tower: true, next: 'tower', goal: '모두 쓰러뜨리기' },
};
export const ORDER = ['camp', 'grave', 'abbey', 'crypt', 'belfry', 'city', 'bath', 'bed', 'regrave', 'rehouse', 'mirror'];
export const CHAPTERS = [null, { name: '제1장', title: '가라앉은 수도원', areas: ['grave', 'abbey', 'crypt', 'belfry'] }, { name: '제2장', title: '모두가 잠든 도시', areas: ['city', 'bath', 'bed'] }, { name: '제3장', title: '내 얼굴을 한 것', areas: ['regrave', 'rehouse', 'mirror'] }];

// ── 무한의 탑 ──
/** 층 n: 5층마다 정예, 10층마다 보스, 10층마다 무대가 바뀐다. 죽거나 나가면 끝나고 최고 층이 남는다. 5층 단위로 이어서 시작할 수 있다(startOf) */
export const TOWER = {
  lv: n => 2 + Math.min(n, 28) * .8 + Math.max(0, n - 28) * 1.6, themes: ['belfry', 'bed', 'mirror'], bosses: ['digger', 'prior', 'embalm', 'ringer', 'lamp', 'bather', 'sleep', 'warden', 'echo', 'self'], waves: n => n % 10 === 0 ? 1 : 2 + (n > 12 ? 1 : 0),
  foes: [['zombie', 'skel', 'hound'], ['skel', 'archer', 'cultist', 'zombie'], ['wraith', 'bloater', 'hound', 'archer'], ['sleeper', 'lampman', 'hound', 'wraith'], ['sleeper', 'cultist', 'bloater', 'skel', 'lampman']],
};
/** 탑에서 5층마다 셋 중 하나를 고른다. 이번 도전 동안만. fx는 player/items가 읽는다. 하나를 네 번까지 겹칠 수 있다.
 *  중간 층에서 시작하면 건너뛴 층의 몫(boonsAt)을 들어가기 전에 한꺼번에 고른다: 1층부터 오른 것과 수가 같다 */
export const BOON_MAX = 4, boonsAt = floor => Math.min(BOONS.length * BOON_MAX, Math.floor((floor - 1) / 5));
/** 최고 층이 best일 때 이어서 시작할 수 있는 가장 높은 층: 1, 6, 11, 16 … */
export const STEP = 5, startOf = best => Math.floor((best || 0) / STEP) * STEP + 1;
export const BOONS = [
  { id: 'might', name: '날 선 손', icon: 'sword', desc: '피해 +20%', fx: { dmg: .2 } }, { id: 'life', name: '두꺼운 피', icon: 'potion', desc: '최대 체력 +25%', fx: { hp: .25 } }, { id: 'swift', name: '가벼운 발', icon: 'dodge', desc: '이동 속도 +8%, 대기시간 -10%', fx: { speed: .08, cdr: .1 } },
  { id: 'crit', name: '벌어진 틈', icon: 'insight', desc: '치명타 확률 +10%', fx: { crit: .1 } }, { id: 'leech', name: '마른 목', icon: 'whirl', desc: '적을 쓰러뜨릴 때마다 체력 2% 회복', fx: { leech: .02 } }, { id: 'soul', name: '열린 가슴', icon: 'soul_ringer', desc: '흡수 스킬 피해 +40%, 대기시간 -20%', fx: { soul: .4, soulCd: .2 } },
];

// ── 이야기 ── who: nun 엘리즈 수녀, smith 대장장이 브람, boy 눈먼 소년 이안
export { NPC, TALK } from './story.js';

/** 보스에게서 흡수한 힘. 두 개를 골라 s5·s6 버튼에 끼운다. 안 낀 것은 passive만 준다. 챕터가 늘면 여기에 더한다 */
export const SOULS = {
  digger: { name: '무덤의 손아귀', from: '묘지기 그롬', icon: 'soul_digger', color: '#d79a62', aim: 'point', range: 9, radius: 4.2, cd: 11, mul: 1.8, taint: 1, desc: '조준한 곳의 땅에서 손들이 솟아 넓은 범위의 적을 한가운데로 끌어모으고 1.2초 동안 붙잡는다.', passive: '최대 체력 +8%' },
  ringer: { name: '굶주린 심장', from: '거인 모르반', icon: 'soul_ringer', color: '#ff5a2a', aim: 'self', range: 5.5, radius: 5.5, cd: 16, mul: 2, taint: 2, desc: '심장이 세 번 뛰며 주변을 터뜨린다. 맞힌 적이 있으면 박동마다 체력을 6% 회복한다.', passive: '피해 +8%' },
  prior: { name: '원장의 사슬', from: '수도원장 베른', icon: 'soul_prior', color: '#a9b8d8', aim: 'self', range: 3.2, radius: 3.2, cd: 14, mul: .7, taint: 0, desc: '쇠고리 셋이 5초 동안 몸 둘레를 돌며 닿는 적을 때린다. 도는 동안 받는 피해가 25% 줄어든다.', passive: '받는 피해 -5%' },
  embalm: { name: '검은 방부액', from: '염습사 오스카', icon: 'soul_embalm', color: '#8fd06a', aim: 'point', range: 10, radius: 3.4, cd: 12, mul: .5, taint: 0, desc: '조준한 곳에 항아리를 던져 5초 동안 독 웅덩이를 만든다. 안에 있는 적은 받는 피해가 20% 커진다.', passive: '치명타 확률 +4%' },
  lamp: { name: '꺼지지 않는 등불', from: '야경꾼 도로테', icon: 'soul_lamp', color: '#ffc45a', aim: 'point', range: 7, radius: 1.2, cd: 16, mul: .9, taint: 0, desc: '조준한 곳에 등불을 세운다. 7초 동안 가까운 적에게 불덩이를 쏜다.', passive: '스킬 피해 +6%' },
  bather: { name: '끓는 물결', from: '때밀이 구스타프', icon: 'soul_bather', color: '#7fd8e8', aim: 'dir', range: 10, radius: 2, cd: 10, mul: 2.6, taint: 0, desc: '조준한 쪽으로 끓는 물결이 밀려가 적을 밀어내고 화상을 입힌다.', passive: '이동 속도 +4%' },
  sleep: { name: '깊은 잠', from: '잠의 군주 누메아', icon: 'soul_sleep', color: '#9a8cff', aim: 'self', range: 7.5, radius: 7.5, cd: 20, mul: 1, taint: 0, desc: '주변의 적을 3초 동안 재운다. 잠든 적이 처음 맞는 공격은 피해가 250% 더 들어간다.', passive: '재사용 대기시간 -4%' },
  warden: { name: '되돌린 문', from: '문지기', icon: 'soul_warden', color: '#e6dcc0', aim: 'self', range: 4, radius: 4, cd: 18, mul: 3, taint: 0, desc: '3초 전에 있던 자리로 돌아간다. 그때 체력이 더 많았다면 되찾는다. 떠난 자리와 돌아온 자리가 함께 터진다.', passive: '최대 체력 +6%' },
  echo: { name: '거인의 걸음', from: '기억 속의 모르반', icon: 'soul_echo', color: '#ff9a5a', aim: 'dir', range: 11, radius: 2.4, cd: 13, mul: 1.9, taint: 0, desc: '거인의 망치가 조준한 쪽으로 세 번 내려찍으며 나아간다. 맞은 적은 잠깐 기절한다.', passive: '피해 +6%' },
};
/** 같은 힘도 직업마다 다르게 변한다. 효과는 pact-twist.js */
export const TWISTS = {
  digger: { knight: '붙잡은 적 하나마다 분노가 10 찬다.', mage: '붙잡힌 적이 얼어붙는다.', rogue: '붙잡힌 적마다 표식이 2개씩 새겨진다.', gunner: '손아귀 한가운데에 폭렬 덫이 함께 깔린다.', witch: '손이 들어간 자리에 시체 2구가 남는다.', lancer: '적을 붙잡으면 월광 찌르기가 바로 준비된다.' },
  ringer: { knight: '적을 맞힌 박동마다 분노가 15 찬다.', mage: '박동이 불, 얼음, 번개로 바뀌고 공명이 쌓인다.', rogue: '박동마다 표식을 새기고, 마지막 박동이 모두 터뜨린다.', gunner: '박동마다 사방으로 탄환 8발이 튀어 나간다.', witch: '박동마다 시체가 하나씩 솟는다.', lancer: '박동이 30% 멀리 닿고, 바깥쪽 적은 50% 더 아프다.' },
  prior: { knight: '사슬이 7초 동안 돌고, 때릴 때마다 분노가 3 찬다.', mage: '사슬에 맞은 적에게서 번개가 한 번 더 튄다.', rogue: '사슬에 맞은 적마다 표식이 새겨진다.', gunner: '사슬이 더 넓게 돌며 적을 멀리 밀어낸다.', witch: '사슬이 때릴 때마다 영혼이 4 찬다.', lancer: '사슬이 도는 동안 처음 맞는 공격을 받아친다.' },
  embalm: { knight: '웅덩이에 서 있으면 1초마다 체력이 4% 찬다.', mage: '웅덩이에 불이 붙어 적이 함께 타오른다.', rogue: '웅덩이 안에서는 은신한다.', gunner: '웅덩이가 마를 때 크게 폭발한다.', witch: '웅덩이에서 시체가 하나씩 떠오른다.', lancer: '웅덩이가 30% 넓어지고 안의 적이 느려진다.' },
  lamp: { knight: '등불 곁에서는 받는 피해가 25% 줄어든다.', mage: '등불이 불, 얼음, 번개를 번갈아 쏜다.', rogue: '등불이 표식을 새기고, 표식이 많은 적일수록 아프게 쏜다.', gunner: '등불이 두 적을 한꺼번에 쏜다.', witch: '등불 곁에서 해골 전사 하나가 함께 일어선다.', lancer: '등불을 세우면 초승달 낙하가 바로 준비된다.' },
  bather: { knight: '물결을 타고 함께 돌진한다. 그동안 무적이다.', mage: '물결이 얼음으로 바뀌어 적을 얼린다.', rogue: '물결이 끝까지 갔다가 되돌아온다.', gunner: '물결이 세 갈래로 퍼진다.', witch: '물결이 멎은 자리에 시체 3구가 떠밀려 온다.', lancer: '물결이 멀리 갈수록 아프다. 끝에서는 두 배가 된다.' },
  sleep: { knight: '재운 적 하나마다 체력이 3% 찬다.', mage: '재우는 순간 공명이 끝까지 쌓인다.', rogue: '재우는 순간 3초 동안 은신한다.', gunner: '적이 5초 동안 잔다.', witch: '재운 자리에서 해골 전사 2명이 일어선다.', lancer: '적을 재우면 스킬 3개가 모두 준비된다.' },
  warden: { knight: '돌아오면 분노가 가득 찬다.', mage: '떠난 자리와 돌아온 자리의 적이 얼어붙는다.', rogue: '떠난 자리에 적을 끌어모으는 분신이 남는다.', gunner: '떠난 자리에 폭렬 덫이 남는다.', witch: '떠난 자리에 시체 3구가 남는다.', lancer: '돌아온 뒤 1초 안에 맞으면 받아친다.' },
  echo: { knight: '망치가 네 번 내려찍는다.', mage: '망치마다 불, 얼음, 번개가 번갈아 터진다.', rogue: '망치 자리마다 그림자가 한 번 더 벤다.', gunner: '망치 셋이 멀리 부채꼴로 한꺼번에 떨어진다.', witch: '망치 자리마다 시체가 하나씩 나온다.', lancer: '마지막 망치와 함께 그 자리로 뛰어내린다.' },
};
/** 이어 쓰면 터지는 조합. need의 앞 스킬을 쓴 뒤 4초 안에 뒤 스킬 */
export const COMBOS = [
  { need: ['digger', 'ringer'], name: '생매장', desc: '손아귀로 붙잡은 자리에서 심장이 뛰고, 심장의 피해가 80% 커진다.' },
  { need: ['digger', 'embalm'], name: '합장', desc: '손아귀로 모은 적 위에 부으면 방부액의 피해가 80% 커진다.' },
  { need: ['embalm', 'lamp'], name: '발화', desc: '방부액 위에 등불을 세우면 웅덩이가 폭발하고 등불의 피해가 80% 커진다.' },
  { need: ['bather', 'lamp'], name: '김 서린 등', desc: '물결에 맞은 적이 있으면 등불의 피해가 80% 커진다.' },
  { need: ['sleep', 'ringer'], name: '가위눌림', desc: '잠든 적 앞에서 심장을 뛰게 하면 심장의 피해가 80% 커진다.' },
  { need: ['sleep', 'echo'], name: '깨우는 소리', desc: '잠든 적을 내려찍으면 망치의 피해가 80% 커진다.' },
  { need: ['prior', 'echo'], name: '쇠사슬 망치', desc: '사슬이 적을 때리는 동안 내려찍으면 망치의 피해가 80% 커진다.' },
  { need: ['warden', 'bather'], name: '두 번째 물결', desc: '되돌아온 직후의 물결은 피해가 80% 커진다.' },
];
import { NPC as WHO } from './story.js';
for (const k in FOES) if (FOES[k].boss) WHO[k] ??= FOES[k].name; // 말하는 이 이름
