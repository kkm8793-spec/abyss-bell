// 게임 데이터(수치와 글). 로직은 여기에 두지 않는다.
export const TITLE = '심연의 종';
export const MAX_LEVEL = 12;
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
};
export const COMMON_TALENTS = [
  { id: 'vigor', name: '강인함', max: 3, desc: '최대 체력 +15%.' },
  { id: 'might', name: '살기', max: 3, desc: '모든 피해 +10%.' },
  { id: 'precision', name: '급소 간파', max: 3, desc: '치명타 확률 +6%, 치명타 피해 +15%.' },
  { id: 'haste', name: '기민함', max: 2, desc: '이동 속도 +7%, 재사용 대기시간 -8%.' },
  { id: 'dodge3', name: '물 흐르듯', max: 1, desc: '회피를 3번까지 연속으로 쓸 수 있다.' },
  { id: 'insight', name: '종소리의 박자', max: 1, desc: '간파에 성공하면 다음 3초간 피해 +50%, 스킬 대기시간 2초 감소.' },
];
export const DODGE = { charges: 2, recharge: 2.4, dur: .38, iframe: .3, perfect: .2, dist: { knight: 3.6, mage: 5, rogue: 4.4 } };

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
  weapon: { knight: ['녹슨 대검', '사형집행인의 검', '핏빛 도끼검', '왕릉 파수검'], mage: ['비틀린 지팡이', '등대지기의 지팡이', '별무리 홀', '심연의 촛대'], rogue: ['이 빠진 단검', '까마귀 발톱', '독니 한 쌍', '달그림자 비수'] },
  helm: ['낡은 두건', '철 투구', '순교자의 관', '까마귀 가면'], armor: ['해진 외투', '사슬 갑옷', '묘지기 갑주', '검은 미늘 갑옷'], boots: ['진흙 장화', '철판 장화', '순례자의 신', '그림자 신'], charm: ['뼈 부적', '깨진 종 조각', '눈물 유리', '이름 없는 반지'],
};
export const PREFIX = { dmg: '잔혹한', crit: '날카로운', critDmg: '치명적인', hp: '굳건한', armor: '단단한', speed: '재빠른', cdr: '영민한', loh: '굶주린', elem: '울려 퍼지는', gold: '탐욕스러운' };
export const LEGENDS = [
  { id: 'thunder', slot: 'weapon', name: '천둥의 유언', desc: '치명타가 나면 25% 확률로 벼락이 떨어져 180% 피해를 준다.' },
  { id: 'ember', slot: 'armor', name: '잿불 심장', desc: '처치한 적이 폭발해 주변에 120% 화염 피해를 준다.' },
  { id: 'frost', slot: 'helm', name: '서리 어금니', desc: '공격이 적을 차갑게 하고, 5번 맞히면 얼린다.' },
  { id: 'skulls', slot: 'charm', name: '망자의 합창', desc: '전투 중 6초마다 추적하는 해골 3개를 날린다.' },
  { id: 'oath', slot: 'weapon', name: '피의 서약', desc: '피해의 4%를 회복한다. 체력이 40% 아래면 피해 +40%.' },
  { id: 'bell', slot: 'charm', name: '시간의 깨진 종', desc: '간파에 성공하면 종소리가 퍼져 주변 적을 1.5초 얼린다.' },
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
  digger: { name: '묘지기 그롬', title: '흙을 덮는 자', hp: 760, dmg: 18, speed: 2.6, r: 1, mass: 12, xp: 220, boss: true },
  ringer: { name: '종지기 모르반', title: '마지막 종을 멈춘 자', hp: 2150, dmg: 18, speed: 2.5, r: 1.4, mass: 30, xp: 900, boss: true },
};
export const AFFIXES = {
  fire: { name: '불길', color: '#ff6a1f', desc: '지나간 자리에 불을 남긴다' }, frost: { name: '서리', color: '#7fd4ff', desc: '맞으면 느려진다' }, storm: { name: '뇌전', color: '#c9a0ff', desc: '번개를 튀긴다' },
  swift: { name: '신속', color: '#ffe27a', desc: '빠르다' }, ward: { name: '수호', color: '#9dffb0', desc: '보호막을 두른다' }, vamp: { name: '흡혈', color: '#ff4468', desc: '때리면 회복한다' },
};
export const SCALE = { hp: l => 1.75 * 1.19 ** (l - 1), dmg: l => 1.6 * 1.115 ** (l - 1), xp: l => 1.16 ** (l - 1), need: l => Math.round(85 * 1.3 ** (l - 1)) };
/** 난이도(0 보통, 1 악몽, 2 지옥): 적 레벨 +10씩 */
export const DIFFS = [{ name: '보통', lv: 0, loot: 1 }, { name: '악몽', lv: 9, loot: 1.6 }, { name: '지옥', lv: 18, loot: 2.4 }];

// ── 지역 ──
export const AREAS = {
  camp: { name: '순례자 야영지', theme: 'camp', music: 'camp', lv: 0, next: 'grave' },
  grave: { name: '안개 묘지', theme: 'grave', music: 'dark', lv: 1, foes: ['zombie', 'zombie', 'skel', 'hound'], packs: 9, elites: 2, next: 'abbey', boss: 'digger', goal: '묘지기 그롬에게서 수도원 열쇠를 빼앗기' },
  abbey: { name: '가라앉은 수도원', theme: 'abbey', music: 'dark', lv: 4, foes: ['skel', 'skel', 'archer', 'cultist', 'zombie'], packs: 10, elites: 1, seals: 3, next: 'crypt', goal: '봉인의 촛대 3개를 부수기' },
  crypt: { name: '숨죽인 납골당', theme: 'crypt', music: 'dark', lv: 7, foes: ['wraith', 'bloater', 'skel', 'cultist', 'hound', 'archer'], brutes: 3, packs: 10, elites: 3, next: 'belfry', goal: '종탑으로 내려가는 문을 찾기' },
  belfry: { name: '거꾸로 선 종탑', theme: 'belfry', music: 'boss', lv: 10, boss: 'ringer', next: 'camp', goal: '종지기 모르반을 쓰러뜨리기' },
};
export const ORDER = ['camp', 'grave', 'abbey', 'crypt', 'belfry'];

// ── 이야기 ── who: nun 엘리즈 수녀, smith 대장장이 브람, boy 눈먼 소년 이안
export const NPC = { nun: '엘리즈 수녀', smith: '대장장이 브람', boy: '눈먼 소년 이안' };
export const TALK = {
  intro: [['nun', '왔군요. 산 아래 종이 울리지 않은 지 서른 밤이 지났어요.'], ['nun', '그날부터 묻힌 자들이 잠들지 않아요. 수도원으로 내려간 사람은 아무도 돌아오지 않았고요.'], ['nun', '안개 묘지를 지나야 해요. 묘지기 그롬이 수도원 열쇠를 갖고 있어요. 예전엔 착한 사람이었는데.']],
  nunGrave: [['nun', '묘지는 북쪽 문 너머예요. 그롬을 만나거든 편히 쉬게 해 주세요.']],
  nunAbbey: [['nun', '열쇠를 찾았군요. 수도원은 물에 잠긴 게 아니에요. 땅이 삼킨 거죠.'], ['nun', '봉인의 촛대 세 개가 아래로 가는 길을 막고 있어요. 촛불을 지키는 자들을 조심해요.']],
  nunCrypt: [['nun', '납골당에 닿았다고요? 그 아래엔 거꾸로 선 종탑이 있어요. 종지기 모르반이 거기 있을 거예요.']],
  nunBoss: [['nun', '모르반은 사십 년 동안 하루도 빠짐없이 종을 쳤어요. 그가 왜 멈췄는지, 그게 제일 두려워요.']],
  nunEnd: [['nun', '종이 다시 울리지 않는군요. 모르반이 옳았다면, 우리가 깨운 건 뭘까요.'], ['nun', '좀 쉬어요. 곧 더 깊은 곳으로 가야 할 거예요.']],
  smith: [['smith', '무기를 내놔 봐. 금만 있으면 이 망치가 알아서 하지.']],
  boy: [['boy', '아래에서 누가 숨을 쉬어요. 종소리가 들리면 숨을 참았거든요. 지금은 안 참아요.']],
  diggerIn: [['digger', '…아직… 묻을 자리가… 남았다…']], diggerOut: [['digger', '열쇠… 가져가라… 종을… 울리지… 마…']],
  ringerIn: [['ringer', '돌아가라. 나는 종을 멈춘 게 아니다.'], ['ringer', '종을 치면 그것이 깬다. 치지 않으면 죽은 자가 깬다. 나는 골랐다.']],
  ringerOut: [['ringer', '바보 같으니… 네가… 마지막 종을… 울렸구나…']],
  ending: ['모르반이 쓰러지자, 서른 밤 동안 멈춰 있던 종이 저절로 울렸다.', '한 번. 두 번. 세 번.', '그리고 아주 깊은 곳에서, 무언가가 대답했다.'],
};
