// 게임 데이터(수치와 글). 로직은 여기에 두지 않는다.
export const TITLE = tr('악마를 삼킨 자');
export const MAX_LEVEL = 24;
/** 직업 순서(선택 화면) */
export const CLASS_ORDER = ['knight', 'mage', 'rogue', 'gunner', 'witch', 'lancer'];
/** aim: self 자기중심 / dir 방향 / point 지점 / foe 적 지정. hold: 누르는 동안 유지, tip: 조작 연습에서 이름 밑에 뜨는 쉬운 한 줄 */
export const CLASSES = {
  knight: {
    name: tr('광전사'), tag: tr('대검 · 근접 · 묵직함'), color: '#ff3b2f', res: tr('분노'), resColor: '#d8322a', resMax: 100, resStart: 0, resRegen: -1.5,
    hp: 165, armor: 16, speed: 5.3, desc: tr('맞을수록, 때릴수록 분노가 찬다. 적진 한복판에서 대검을 휘두르는 전사.'), diff: 1,
    skills: [
      { id: 'cleave', name: tr('대검 연격'), icon: 'sword', aim: 'dir', range: 2.7, cd: 0, cost: 0, mul: 1.2, desc: tr('3연속 베기. 마지막 일격은 땅을 울리며 크게 때린다. 맞힐 때마다 분노 획득.') },
      { id: 'dash', name: tr('돌진 베기'), tip: tr('달려가며 모두 베어요. 달리는 동안은 안 맞아요'), icon: 'dash', aim: 'dir', range: 7, cd: 5, cost: 15, mul: 2.3, desc: tr('조준한 방향으로 돌진하며 경로의 적을 모두 벤다. 돌진 중 무적.') },
      { id: 'whirl', name: tr('피의 회오리'), tip: tr('돌면서 움직일 수 있어요. 누르는 동안 분노를 써요'), icon: 'whirl', aim: 'self', hold: true, range: 3.1, cd: 1.5, cost: 8, drain: 20, mul: .88, desc: tr('누르는 동안 회전하며 이동. 초당 분노 20을 쓰고 주변 적을 계속 벤다. 도는 동안 받는 피해가 25%, 날아오는 공격은 70% 줄어든다.') },
      { id: 'leap', name: tr('대지 파쇄'), tip: tr('뛰어올라 내려찍고 적을 기절시켜요'), icon: 'leap', aim: 'point', range: 8.5, radius: 3.6, cd: 9, cost: 25, mul: 3.6, desc: tr('조준한 곳으로 뛰어올라 내려찍는다. 넓은 범위 피해와 기절.') },
      { id: 'judge', name: tr('심판의 검비'), tip: tr('주변에 검이 쏟아져요. 적이 많을 때 쓰세요'), icon: 'judge', aim: 'self', range: 8, cd: 38, cost: 0, mul: 2.7, ult: true, desc: tr('거대한 핏빛 검이 주변에 쏟아지고, 마지막 대검이 모든 것을 가른다.') },
    ],
    talents: [
      { id: 'dash2', name: tr('핏빛 잔상'), skill: 1, desc: tr('돌진 베기를 2회까지 연속으로 쓸 수 있다.') },
      { id: 'dashBleed', name: tr('벌어진 상처'), skill: 1, desc: tr('돌진에 맞은 적이 4초간 출혈 피해를 입는다.') },
      { id: 'dashWave', name: tr('검풍'), skill: 1, desc: tr('돌진이 끝날 때 앞으로 뻗는 검기를 날린다.') },
      { id: 'whirlPull', name: tr('소용돌이'), skill: 2, desc: tr('회오리가 주변 적을 끌어당긴다.') },
      { id: 'whirlFire', name: tr('불타는 회오리'), skill: 2, desc: tr('회오리가 불길을 두르고 화상을 입힌다.') },
      { id: 'whirlHeal', name: tr('피의 갈증'), skill: 2, desc: tr('회오리로 준 피해의 6%만큼 회복한다. 1초에 최대 체력의 5%까지, 둘러싸이면 10%까지.') },
      { id: 'leapQuake', name: tr('여진'), skill: 3, desc: tr('착지 후 0.5초 간격으로 여진이 2번 더 퍼진다.') },
      { id: 'leapArmor', name: tr('강철 의지'), skill: 3, desc: tr('착지하면 4초간 받는 피해가 40% 줄어든다.') },
      { id: 'leapReset', name: tr('연속 강하'), skill: 3, desc: tr('대지 파쇄로 적을 처치하면 재사용 대기시간이 70% 줄어든다.') },
    ],
  },
  mage: {
    name: tr('마법사'), tag: tr('불·얼음·번개 · 원거리'), color: '#5aa8ff', res: tr('마나'), resColor: '#3f74ff', resMax: 100, resStart: 100, resRegen: 9,
    hp: 100, armor: 4, speed: 5.4, desc: tr('원소를 번갈아 쓰면 공명이 쌓여 더 강해진다. 멀리서 화면을 터뜨리는 마법사.'), diff: 2,
    skills: [
      { id: 'bolt', name: tr('원소 화살'), icon: 'bolt', aim: 'dir', range: 11, cd: 0, cost: 0, mul: .8, desc: tr('적을 살짝 쫓아가는 화살. 세 번째는 세 갈래로 나간다. 맞히면 마나 회복.') },
      { id: 'meteor', name: tr('유성'), tip: tr('유성이 떨어지고 그 자리가 불타요'), icon: 'meteor', aim: 'point', range: 11, radius: 3.2, cd: 6, cost: 28, mul: 3.6, desc: tr('조준한 곳에 유성을 떨어뜨린다. 화상을 입히고 불타는 땅을 남긴다.') },
      { id: 'chain', name: tr('연쇄 번개'), tip: tr('번개가 적 여섯까지 옮겨 가요. 얼어붙은 적에게는 더 세요'), icon: 'chain', aim: 'dir', range: 10, cd: 3.5, cost: 18, mul: 1.7, desc: tr('적 6명까지 튀는 번개. 얼어붙은 적에게는 피해가 1.5배.') },
      { id: 'nova', name: tr('서릿발'), tip: tr('주변 적을 얼려요. 둘러싸였을 때 쓰세요'), icon: 'nova', aim: 'self', range: 5, cd: 10, cost: 25, mul: 1.5, desc: tr('주변을 얼려 2초간 움직이지 못하게 한다. 포위됐을 때의 생명줄.') },
      { id: 'star', name: tr('별의 종말'), tip: tr('적을 한곳으로 빨아들인 뒤 터뜨려요'), icon: 'star', aim: 'point', range: 10, radius: 6.5, cd: 42, cost: 0, mul: 11, ult: true, desc: tr('적을 빨아들이는 검은 별을 띄운 뒤 초신성으로 터뜨린다.') },
    ],
    talents: [
      { id: 'meteor3', name: tr('유성우'), skill: 1, desc: tr('작은 유성 2개가 근처에 함께 떨어진다.') },
      { id: 'meteorFast', name: tr('낙하 가속'), skill: 1, desc: tr('유성이 훨씬 빨리 떨어지고 마나 소모가 10 줄어든다.') },
      { id: 'meteorBurn', name: tr('용암 지대'), skill: 1, desc: tr('불타는 땅이 2배 넓어지고 2배 오래간다.') },
      { id: 'chain12', name: tr('과충전'), skill: 2, desc: tr('연쇄 번개가 12명까지 튄다.') },
      { id: 'chainStun', name: tr('감전'), skill: 2, desc: tr('번개에 맞은 적이 0.7초 기절한다.') },
      { id: 'chainEcho', name: tr('메아리 번개'), skill: 2, desc: tr('0.4초 뒤 같은 방향으로 한 번 더 나간다.') },
      { id: 'novaSpike', name: tr('얼음 가시'), skill: 3, desc: tr('서릿발 뒤 사방으로 얼음 가시 12개가 날아간다.') },
      { id: 'novaShatter', name: tr('산산조각'), skill: 3, desc: tr('얼어붙은 적이 죽으면 터지며 주변에 피해를 준다.') },
      { id: 'novaShield', name: tr('빙결 갑옷'), skill: 3, desc: tr('서릿발을 쓰면 8초 동안 최대 체력 25%의 보호막을 얻는다.') },
    ],
  },
  rogue: {
    name: tr('암살자'), tag: tr('쌍단검 · 기동 · 처형'), color: '#28e0b8', res: tr('기력'), resColor: '#e8c33a', resMax: 100, resStart: 100, resRegen: 16,
    hp: 118, armor: 7, speed: 5.9, desc: tr('표식을 새기고 그림자로 파고들어 터뜨린다. 손이 바쁜 만큼 강한 암살자.'), diff: 3,
    skills: [
      { id: 'flurry', name: tr('쌍검 난격'), icon: 'daggers', aim: 'dir', range: 2.2, cd: 0, cost: 0, mul: .62, desc: tr('4연속 빠른 베기. 뒤에서 찌르면 반드시 치명타.') },
      { id: 'fan', name: tr('칼날 부채'), tip: tr('맞은 적에게 표식이 쌓여요. 표식은 다음 스킬로 터뜨려요'), icon: 'fan', aim: 'dir', range: 8, cd: 4, cost: 25, mul: .85, desc: tr('단검 7개를 부채꼴로 던지고 되돌아온다. 맞을 때마다 표식 1개(최대 5개).') },
      { id: 'step', name: tr('그림자 걸음'), tip: tr('적의 등 뒤로 가서 찌르고, 쌓인 표식을 터뜨려요'), icon: 'step', aim: 'foe', range: 9, cd: 6, cost: 15, mul: 1.8, desc: tr('적의 등 뒤로 순간이동해 찌르고 표식을 모두 터뜨린다. 처치하면 즉시 다시 사용 가능.') },
      { id: 'smoke', name: tr('연막탄'), tip: tr('연막 안에서는 적이 나를 못 봐요. 숨어서 하는 첫 공격은 세 배예요'), icon: 'smoke', aim: 'point', range: 7, radius: 3.4, cd: 12, cost: 20, mul: .6, desc: tr('연막 안에서는 은신하고 적은 느려진다. 은신 중 첫 공격은 3배 피해.') },
      { id: 'dance', name: tr('무영난무'), tip: tr('주변 적 사이를 오가며 베어요. 그동안은 안 맞아요'), icon: 'dance', aim: 'self', range: 9, cd: 36, cost: 0, mul: 1.5, ult: true, desc: tr('그림자가 되어 주변 적 사이를 14번 베고, 칼을 거두면 둘레의 적이 한꺼번에 베인다. 사용 중 무적.') },
    ],
    talents: [
      { id: 'fan12', name: tr('칼날 폭풍'), skill: 1, desc: tr('단검을 12개 던진다.') },
      { id: 'fanVenom', name: tr('맹독'), skill: 1, desc: tr('단검이 4초간 독 피해를 입힌다.') },
      { id: 'fanFree', name: tr('손재주'), skill: 1, desc: tr('되돌아온 단검을 받을 때마다 칼날 부채의 재사용 대기시간이 0.2초 줄어든다.') },
      { id: 'stepNova', name: tr('그림자 파열'), skill: 2, desc: tr('그림자 걸음이 주변 적에게도 60% 피해를 준다.') },
      { id: 'stepClone', name: tr('잔영'), skill: 2, desc: tr('떠난 자리에 2초간 적을 끌어들이고 폭발하는 분신을 남긴다.') },
      { id: 'step2', name: tr('이중 도약'), skill: 2, desc: tr('그림자 걸음을 2회까지 쓸 수 있다.') },
      { id: 'smokeBlast', name: tr('화약 연막'), skill: 3, desc: tr('연막탄이 떨어질 때 크게 폭발한다.') },
      { id: 'smokeHeal', name: tr('숨 고르기'), skill: 3, desc: tr('연막 안에서 초당 체력 4%를 회복한다.') },
      { id: 'smokeLong', name: tr('짙은 안개'), skill: 3, desc: tr('연막이 2배 오래가고 재사용 대기시간이 3초 줄어든다.') },
    ],
  },
  gunner: {
    name: tr('사냥꾼'), tag: tr('연발 석궁 · 저격 · 덫'), color: '#ffb43a', res: tr('화약'), resColor: '#d98a1e', resMax: 100, resStart: 100, resRegen: 13,
    hp: 108, armor: 6, speed: 5.5, desc: tr('멀리 있는 적일수록 아프게 때린다. 덫을 깔고 물러서며 전장을 설계하는 사냥꾼.'), diff: 1,
    skills: [
      { id: 'shot', name: tr('연발 사격'), icon: 'crossbow', aim: 'dir', range: 11.5, cd: 0, cost: 0, mul: .72, desc: tr('누르고 있으면 점점 빨라진다. 6m보다 먼 적에게는 피해 25% 증가. 회피 직후 첫 발은 3갈래로 나간다.') },
      { id: 'pierce', name: tr('관통탄'), tip: tr('줄지어 선 적을 모두 뚫어요. 멀리 맞힐수록 세요'), icon: 'pierce', aim: 'dir', range: 14, cd: 5, cost: 24, mul: 3.6, desc: tr('모든 적을 꿰뚫는 무거운 한 발. 반동으로 뒤로 밀려난다. 멀리 맞힐수록 강하다.') },
      { id: 'trap', name: tr('폭렬 덫'), tip: tr('적이 밟으면 터지고 기절해요. 미리 깔아 두세요'), icon: 'trap', aim: 'point', range: 8, radius: 2.9, cd: 8, cost: 18, mul: 2.8, desc: tr('덫을 던져 놓는다. 적이 밟으면 폭발하며 1초간 기절시킨다. 2개까지 모아 둘 수 있다.') },
      { id: 'blast', name: tr('산탄 도약'), tip: tr('앞을 쏘고 뒤로 물러나요. 적이 붙었을 때 쓰세요'), icon: 'blast', aim: 'dir', range: 5.2, cd: 7, cost: 20, mul: 3.4, desc: tr('앞을 산탄으로 날려 버리고 뒤로 크게 물러난다. 뛰는 동안 무적.') },
      { id: 'seventh', name: tr('일곱 번째 마탄'), tip: tr('마탄 일곱 발이 알아서 적을 쫓아가요'), icon: 'seventh', aim: 'self', range: 12, cd: 38, cost: 0, mul: 1.15, ult: true, desc: tr('스스로 적을 쫓는 마탄 일곱 발. 적 사이를 튕겨 다니다 가장 강한 적에게 한꺼번에 꽂힌다.') },
    ],
    talents: [
      { id: 'pierceFire', name: tr('소이탄'), skill: 1, desc: tr('관통탄이 지나간 길이 3초간 불탄다.') },
      { id: 'pierceMark', name: tr('사냥 표식'), skill: 1, desc: tr('관통탄에 맞은 적은 4초간 받는 피해가 20% 늘어난다.') },
      { id: 'pierce2', name: tr('쌍발 장전'), skill: 1, desc: tr('관통탄을 2회까지 연속으로 쓸 수 있다.') },
      { id: 'trapPull', name: tr('갈고리 덫'), skill: 2, desc: tr('덫이 터지기 직전 주변 적을 끌어당긴다.') },
      { id: 'trapFrost', name: tr('서리 화약'), skill: 2, desc: tr('덫이 적을 1.5초간 얼린다.') },
      { id: 'trap3', name: tr('덫 가방'), skill: 2, desc: tr('덫을 3개까지 모아 두고, 재사용 대기시간이 25% 줄어든다.') },
      { id: 'blastTrap', name: tr('떠나며 남긴 것'), skill: 3, desc: tr('산탄 도약으로 떠난 자리에 덫을 하나 남긴다.') },
      { id: 'blastReload', name: tr('재장전'), skill: 3, desc: tr('산탄 도약 후 3초간 연발 사격이 최고 속도가 된다.') },
      { id: 'blastWide', name: tr('쇠못 산탄'), skill: 3, desc: tr('산탄 범위가 40% 넓어지고 적을 밀어낸다.') },
    ],
  },
  witch: {
    name: tr('강령술사'), tag: tr('망자 소환 · 시체 폭발'), color: '#c77dff', res: tr('영혼'), resColor: '#9a52e0', resMax: 100, resStart: 50, resRegen: 3,
    hp: 104, armor: 5, speed: 5.2, desc: tr('쓰러진 적이 많을수록 강해진다. 해골을 앞세우고 시체를 터뜨리며 죽은 자를 부린다.'), diff: 2,
    skills: [
      { id: 'soul', name: tr('원혼 화살'), icon: 'soul', aim: 'dir', range: 10.5, cd: 0, cost: 0, mul: .74, desc: tr('적을 쫓는 원혼을 날린다. 맞히면 영혼을 얻고, 세 번째는 큰 원혼이 관통한다.') },
      { id: 'raise', name: tr('망자 소환'), tip: tr('해골 전사 둘이 함께 싸워요. 시체 곁에서 부르면 더 강해요'), icon: 'raise', aim: 'self', range: 6, cd: 7, cost: 28, mul: .55, desc: tr('해골 전사 2명을 일으킨다(최대 4명, 22초). 근처에 시체가 있으면 그 자리에서 더 강하게 일어난다.') },
      { id: 'spear', name: tr('뼈창'), tip: tr('줄지어 선 적을 모두 꿰뚫어요'), icon: 'spear', aim: 'dir', range: 12, cd: 4, cost: 20, mul: 3, desc: tr('적을 꿰뚫는 거대한 뼈창. 끝에서 부서지며 파편이 튄다.') },
      { id: 'corpse', name: tr('시체 폭발'), tip: tr('쓰러진 적의 시체를 터뜨려요. 시체가 없으면 내 해골이 대신 터져요'), icon: 'corpse', aim: 'point', range: 10.5, radius: 3.4, cd: 2.2, cost: 16, mul: 2.4, desc: tr('조준한 곳의 시체를 최대 4구까지 터뜨린다. 시체가 없으면 해골 전사 하나를 터뜨린다. 보스는 체력이 깎이면서 시체로 쓸 뼛조각을 흘린다.') },
      { id: 'giant', name: tr('백골 거인'), tip: tr('거인이 14초 동안 앞장서서 싸워요'), icon: 'giant', aim: 'point', range: 8, radius: 4.2, cd: 45, cost: 0, mul: 3.4, ult: true, desc: tr('땅을 찢고 백골 거인을 부른다. 14초 동안 앞장서서 적을 내려찍는다.') },
    ],
    talents: [
      { id: 'raise3', name: tr('늘어나는 무리'), skill: 1, desc: tr('한 번에 3명을 일으키고 최대 6명까지 거느린다.') },
      { id: 'raiseBurst', name: tr('마지막 충성'), skill: 1, desc: tr('해골 전사가 사라질 때 폭발해 피해를 준다.') },
      { id: 'raiseMage', name: tr('해골 술사'), skill: 1, desc: tr('일어난 해골 중 하나는 멀리서 뼈 화살을 쏜다.') },
      { id: 'spearThree', name: tr('세 갈래 뼈창'), skill: 2, desc: tr('뼈창이 세 갈래로 나간다. 양옆 창은 피해가 절반.') },
      { id: 'spearWall', name: tr('뼈의 벽'), skill: 2, desc: tr('뼈창에 맞은 적이 1초간 뼈에 묶여 움직이지 못한다.') },
      { id: 'spearSoul', name: tr('영혼 갈취'), skill: 2, desc: tr('뼈창으로 맞힌 적마다 영혼 7을 얻는다.') },
      { id: 'corpseChain', name: tr('연쇄 폭발'), skill: 3, desc: tr('시체 폭발로 죽은 적도 곧바로 터진다.') },
      { id: 'corpseHeal', name: tr('피의 성찬'), skill: 3, desc: tr('터진 시체마다 체력 4%를 회복한다.') },
      { id: 'corpseCurse', name: tr('썩은 숨결'), skill: 3, desc: tr('터진 자리에 독기가 남아 4초간 피해를 준다.') },
    ],
  },
  lancer: {
    name: tr('창기사'), tag: tr('언월도 · 연계 · 받아치기'), color: '#dfe8ff', res: tr('월광'), resColor: '#8fa6e8', resMax: 100, resStart: 60, resRegen: 7,
    hp: 124, armor: 8, speed: 5.7, desc: tr('긴 창끝의 거리를 지배한다. 받아치고, 찌르고, 달처럼 내리꽂힌다.'), diff: 3,
    skills: [
      { id: 'glaive', name: tr('언월무'), icon: 'glaive', aim: 'dir', range: 3.4, cd: 0, cost: 0, mul: .87, desc: tr('4연속 넓은 베기. 창끝(먼 거리)으로 맞히면 피해 30% 증가.') },
      { id: 'thrust', name: tr('월광 찌르기'), tip: tr('2초 안에 또 누르면 세 번까지 이어져요. 갈수록 세요'), icon: 'thrust', aim: 'dir', range: 6, cd: 5.5, cost: 12, mul: 1.6, desc: tr('앞으로 파고들며 찌른다. 2초 안에 다시 누르면 3단까지 이어지고 점점 강해진다.') },
      { id: 'parry', name: tr('달그림자'), tip: tr('적의 공격이 닿기 직전에 누르세요. 막아 내고 크게 되받아쳐요'), icon: 'parry', aim: 'self', range: 4.2, cd: 5, cost: 8, mul: 3.6, desc: tr('적의 공격이 닿기 직전에 누르는 받아치기. 누르고 0.5초 안에 맞으면 피해를 받지 않고 주변을 크게 되벤다. 성공하면 바로 다시 쓸 수 있고, 아무 공격도 안 맞으면 대기시간만 든다. 화살과 보스 공격에도 통한다.') },
      { id: 'vault', name: tr('초승달 낙하'), tip: tr('뛰어올라 내리꽂혀요. 떠 있는 동안은 안 맞아요'), icon: 'vault', aim: 'point', range: 8.5, radius: 3.4, cd: 8, cost: 22, mul: 3.5, desc: tr('달까지 뛰어올라 조준한 곳에 내리꽂힌다. 공중에서는 무적.') },
      { id: 'eclipse', name: tr('개기월식'), tip: tr('달빛이 주변을 모두 베어요. 적이 많을 때 쓰세요'), icon: 'eclipse', aim: 'self', range: 9.5, cd: 40, cost: 0, mul: 1.7, ult: true, desc: tr('하늘에 검은 달이 뜬다. 달빛 초승달이 사방을 가르고, 마지막에 달이 떨어진다.') },
    ],
    talents: [
      { id: 'thrustWave', name: tr('창기'), skill: 1, desc: tr('마지막 찌르기가 앞으로 뻗는 창기를 날린다.') },
      { id: 'thrustBleed', name: tr('깊은 상처'), skill: 1, desc: tr('찌르기에 맞은 적이 4초간 출혈 피해를 입는다.') },
      { id: 'thrustReset', name: tr('끝없는 연격'), skill: 1, desc: tr('찌르기로 적을 처치하면 처음부터 다시 이을 수 있다.') },
      { id: 'parryLong', name: tr('고요한 달'), skill: 2, desc: tr('받아치기 자세가 0.35초 길어진다.') },
      { id: 'parryMoon', name: tr('되비친 달빛'), skill: 2, desc: tr('받아치면 달빛 칼날 6개가 적을 쫓아간다.') },
      { id: 'parryHeal', name: tr('만월의 숨'), skill: 2, desc: tr('받아치면 체력 12%를 회복한다.') },
      { id: 'vaultTwice', name: tr('물수제비'), skill: 3, desc: tr('착지 후 한 번 더 튀어 올라 가까운 적을 찍는다.') },
      { id: 'vaultFrost', name: tr('서리 달'), skill: 3, desc: tr('착지한 곳의 적을 1.5초 얼린다.') },
      { id: 'vaultGrav', name: tr('달의 인력'), skill: 3, desc: tr('떨어지기 직전 주변 적을 착지점으로 끌어당긴다.') },
    ],
  },
};
export const COMMON_TALENTS = [
  { id: 'vigor', name: tr('강인함'), max: 3, desc: tr('최대 체력 +15%.') },
  { id: 'might', name: tr('살기'), max: 3, desc: tr('모든 피해 +10%.') },
  { id: 'precision', name: tr('급소 간파'), max: 3, desc: tr('치명타 확률 +6%, 치명타 피해 +15%.') },
  { id: 'haste', name: tr('기민함'), max: 2, desc: tr('이동 속도 +7%, 재사용 대기시간 -8%.') },
  { id: 'dodge3', name: tr('물 흐르듯'), max: 1, desc: tr('회피를 3번까지 연속으로 쓸 수 있다.') },
  { id: 'insight', name: tr('악마의 눈'), max: 1, desc: tr('간파에 성공하면 다음 3초간 피해 +50%, 스킬 대기시간 2초 감소.') },
];
export const DODGE = { charges: 2, recharge: 2.4, dur: .38, iframe: .3, perfect: .2, dist: { knight: 3.6, mage: 5, rogue: 4.4, gunner: 4.2, witch: 4.6, lancer: 4.4 } };

// ── 아이템 ──
export const SLOTS = { weapon: tr('무기'), helm: tr('투구'), armor: tr('갑옷'), boots: tr('장화'), charm: tr('부적') };
export const RARITY = [
  { name: tr('일반'), color: '#c9c3b8', affix: 0, k: 1 }, { name: tr('마법'), color: '#6f9dff', affix: 1, k: 1.08 },
  { name: tr('희귀'), color: '#ffd84a', affix: 3, k: 1.18 }, { name: tr('전설'), color: '#ff8a1f', affix: 3, k: 1.32 },
];
/** pct면 % 표시. roll: [최소,최대] (아이템 레벨 1 기준, grow만큼 레벨당 증가) */
export const AFFIX = {
  dmg: { name: tr('피해'), pct: 1, roll: [4, 8], grow: .5 }, crit: { name: tr('치명타 확률'), pct: 1, roll: [2, 4], grow: .2 }, critDmg: { name: tr('치명타 피해'), pct: 1, roll: [8, 15], grow: 1 },
  hp: { name: tr('최대 체력'), roll: [10, 18], grow: 4 }, armor: { name: tr('방어력'), roll: [3, 6], grow: 1.2 }, speed: { name: tr('이동 속도'), pct: 1, roll: [2, 4], grow: .15 },
  cdr: { name: tr('재사용 대기시간 감소'), pct: 1, roll: [2, 4], grow: .2 }, loh: { name: tr('적중 시 회복'), roll: [1, 2], grow: .3 }, elem: { name: tr('스킬 피해'), pct: 1, roll: [5, 9], grow: .6 }, gold: { name: tr('골드 획득'), pct: 1, roll: [8, 15], grow: 1 },
};
export const BASES = {
  weapon: { knight: [tr('녹슨 대검'), tr('사형집행인의 검'), tr('핏빛 도끼검'), tr('왕릉 파수검')], mage: [tr('비틀린 지팡이'), tr('등대지기의 지팡이'), tr('별무리 홀'), tr('심연의 촛대')], rogue: [tr('이 빠진 단검'), tr('까마귀 발톱'), tr('독니 한 쌍'), tr('달그림자 비수')], gunner: [tr('사냥꾼의 석궁'), tr('쇠테 석궁'), tr('묘지 파수 쇠뇌'), tr('일곱 별 쇠뇌')], witch: [tr('갈비뼈 낫'), tr('사슴뼈 홀'), tr('무당의 뼈지팡이'), tr('우는 해골 홀')], lancer: [tr('수비대 언월도'), tr('은날 언월도'), tr('서리달 창'), tr('월식의 날')] },
  helm: [tr('낡은 두건'), tr('철 투구'), tr('순교자의 관'), tr('까마귀 가면')], armor: [tr('해진 외투'), tr('사슬 갑옷'), tr('묘지기 갑주'), tr('검은 미늘 갑옷')], boots: [tr('진흙 장화'), tr('철판 장화'), tr('순례자의 신'), tr('그림자 신')], charm: [tr('뼈 부적'), tr('금 간 유골 조각'), tr('눈물 유리'), tr('이름 없는 반지')],
};
export const PREFIX = { dmg: tr('잔혹한'), crit: tr('날카로운'), critDmg: tr('치명적인'), hp: tr('굳건한'), armor: tr('단단한'), speed: tr('재빠른'), cdr: tr('영민한'), loh: tr('굶주린'), elem: tr('울려 퍼지는'), gold: tr('탐욕스러운') };
export const LEGENDS = [
  { id: 'thunder', slot: 'weapon', name: tr('천둥의 유언'), desc: tr('치명타가 나면 25% 확률로 벼락이 떨어져 180% 피해를 준다.') },
  { id: 'ember', slot: 'armor', name: tr('잿불 심장'), desc: tr('처치한 적이 폭발해 주변에 120% 화염 피해를 준다.') },
  { id: 'frost', slot: 'helm', name: tr('서리 어금니'), desc: tr('공격이 적을 차갑게 하고, 5번 맞히면 얼린다.') },
  { id: 'skulls', slot: 'charm', name: tr('망자의 합창'), desc: tr('전투 중 6초마다 추적하는 해골 3개를 날린다.') },
  { id: 'oath', slot: 'weapon', name: tr('피의 서약'), desc: tr('피해의 4%를 회복한다(1초에 최대 체력의 5%까지, 둘러싸이면 10%까지). 체력이 40% 아래면 피해 +40%.') },
  { id: 'bell', slot: 'charm', name: tr('멎은 심장'), desc: tr('간파에 성공하면 주변 적의 심장이 멎어 1.5초 얼어붙는다.') },
  { id: 'twin', slot: 'helm', name: tr('쌍둥이 그림자'), desc: tr('첫 번째 스킬이 30% 확률로 대기시간 없이 다시 준비된다.') },
  { id: 'comet', slot: 'boots', name: tr('혜성 발자국'), desc: tr('회피한 자리가 폭발해 150% 피해를 준다.') },
  // 직업 전용(cls): 그 직업에게만 떨어진다. 효과는 player-*.js에서 h.leg('id')로 읽는다
  { id: 'redtide', slot: 'weapon', cls: 'knight', name: tr('붉은 파도'), desc: tr('피의 회오리를 멈추면 붉은 충격파가 터진다. 오래 돌수록 세진다(150~600%).') },
  { id: 'spindash', slot: 'boots', cls: 'knight', name: tr('멈추지 않는 발'), desc: tr('돌진 베기가 끝나면 분노를 쓰지 않는 회오리가 1초 동안 돈다.') },
  { id: 'quakeult', slot: 'armor', cls: 'knight', name: tr('심판을 부르는 갑옷'), desc: tr('대지 파쇄로 맞힌 적마다 심판의 검비 대기시간이 2초 줄어든다(한 번에 10초까지).') },
  { id: 'stormcloud', slot: 'weapon', cls: 'mage', name: tr('먹구름 지팡이'), desc: tr('유성이 떨어진 자리에 번개 구름이 3초 동안 남아 적을 친다.') },
  { id: 'icestrike', slot: 'armor', cls: 'mage', name: tr('얼음에 내린 벼락'), desc: tr('서릿발에 맞은 적마다 벼락이 떨어져 350% 피해를 준다.') },
  { id: 'secondstar', slot: 'charm', cls: 'mage', name: tr('두 번째 별'), desc: tr('별의 종말이 끝나면 작은 별이 하나 더 터진다.') },
  { id: 'fifthmark', slot: 'weapon', cls: 'rogue', name: tr('다섯 번째 상처'), desc: tr('표식이 5개 모이면 저절로 터진다. 직접 터뜨릴 때의 절반 피해를 준다.') },
  { id: 'mistcloak', slot: 'armor', cls: 'rogue', name: tr('안개 외투'), desc: tr('연막이 나를 따라다닌다. 대신 연막의 회복은 절반이고, 5초 동안 숨어 있으면 2초쯤 모습이 드러난다.') },
  { id: 'killfan', slot: 'boots', cls: 'rogue', name: tr('뒤따르는 칼날'), desc: tr('그림자 걸음으로 적을 처치하면 칼날 부채가 저절로 나간다.') },
  { id: 'ricochet', slot: 'weapon', cls: 'gunner', name: tr('두 번째 총성'), desc: tr('관통탄이 벽에 맞으면 한 번 튕겨 더 날아간다.') },
  { id: 'sentry', slot: 'armor', cls: 'gunner', name: tr('잠들지 않는 덫'), desc: tr('덫이 터지기 전까지 가까이 깨어 있는 적을 스스로 쏜다.') },
  { id: 'partingshot', slot: 'boots', cls: 'gunner', name: tr('물러서며 한 발'), desc: tr('산탄 도약을 쓴 뒤 3초 안의 다음 관통탄은 기다림과 화약 없이 나간다.') },
  { id: 'returnspear', slot: 'weapon', cls: 'witch', name: tr('돌아오는 뼈'), desc: tr('뼈창이 끝까지 날아갔다가 되돌아오며 한 번 더 꿰뚫는다.') },
  { id: 'boneknight', slot: 'armor', cls: 'witch', name: tr('혼자 걷는 기사'), desc: tr('망자 소환이 해골 여럿 대신 커다란 해골 기사 하나를 일으킨다.') },
  { id: 'riseagain', slot: 'charm', cls: 'witch', name: tr('다시 일어난 것들'), desc: tr('시체 폭발로 시체를 터뜨리면 그 자리에서 해골 전사 하나가 일어난다.') },
  { id: 'moonfall', slot: 'weapon', cls: 'lancer', name: tr('떨어지는 초승달'), desc: tr('받아치면 때린 적에게 초승달이 떨어져 그 주변에 450% 피해를 준다.') },
  { id: 'fourthstep', slot: 'boots', cls: 'lancer', name: tr('네 번째 걸음'), desc: tr('월광 찌르기를 4단까지 잇는다. 마지막 찌르기는 두 배 멀리 뻗는다.') },
  { id: 'moonreturn', slot: 'armor', cls: 'lancer', name: tr('달로 돌아가는 길'), desc: tr('초승달 낙하 뒤 3초 안에 다시 누르면 뛰어오른 자리로 돌아간다. 떠날 때와 돌아올 때 주변에 250% 피해를 준다.') },
];
/** hp: 투구·갑옷·장화를 한 단계 강화할 때마다 늘어나는 최대 체력. 방어력만으로는 강화한 티가 거의 안 난다 */
/** 강화: 5번까지는 처음 수치의 12%씩. 최고 레벨(top) 장비는 그 뒤로도 끝없이, 한 번에 6%씩 곱해 오르고 값은 10%씩 비싸진다.
 *  무한의 탑은 한 층에 적 체력이 12%씩 늘어난다: 무기 강화 두 번이 한 층쯤 된다 */
export const UPGRADE = { max: 5, top: 66, perLevel: .12, over: .06, hp: .03, maxOf: it => it.ilvl >= 66 ? 999 : 5, mul: up => (1 + Math.min(up, 5) * .12) * 1.06 ** Math.max(0, up - 5), cost: (ilvl, up) => Math.round((25 + ilvl * 14) * (1 + Math.min(up, 5) * .9) * 1.1 ** Math.max(0, up - 5)) };
/** 옵션 다시 뽑기: 고른 옵션 하나 대신 새 옵션 둘이 나오고, 셋 가운데 하나를 고른다. 같은 장비를 바꿀수록 비싸진다. n: 이 장비에서 이미 바꾼 횟수 */
export const REROLL = { cost: (ilvl, n) => Math.round((40 + ilvl * 22) * (1 + n * .5)) };

// ── 적 ── (hp·dmg는 레벨 1 기준)
export const FOES = {
  zombie: { name: tr('썩은 순례자'), hp: 46, dmg: 12, speed: 1.7, r: .45, mass: 1, xp: 9 },
  skel: { name: tr('해골 파수병'), hp: 38, dmg: 13, speed: 3, r: .42, mass: .8, xp: 10 },
  archer: { name: tr('해골 궁수'), hp: 28, dmg: 12, speed: 2.7, r: .4, mass: .7, xp: 11 },
  hound: { name: tr('굶주린 사냥개'), hp: 30, dmg: 10, speed: 5.4, r: .5, mass: .7, xp: 9 },
  cultist: { name: tr('침묵의 사제'), hp: 36, dmg: 15, speed: 2.3, r: .42, mass: .8, xp: 14 },
  bloater: { name: tr('부푼 시체'), hp: 62, dmg: 26, speed: 1.9, r: .62, mass: 1.5, xp: 13 },
  wraith: { name: tr('흐느끼는 망령'), hp: 42, dmg: 16, speed: 3.3, r: .42, mass: .6, xp: 14 },
  brute: { name: tr('도살꾼'), hp: 190, dmg: 27, speed: 2.3, r: .85, mass: 4, xp: 40 },
  digger: { name: tr('묘지기 그롬'), title: tr('무덤에 먹힌 자'), hp: 760, dmg: 18, speed: 2.6, r: 1, mass: 12, xp: 220, boss: true },
  ringer: { name: tr('거인 모르반'), title: tr('군주에게 먹힌 자'), hp: 2150, dmg: 16, speed: 2.5, r: 1.4, mass: 30, xp: 900, boss: true },
  // 1장 중간 보스
  prior: { name: tr('수도원장 베른'), title: tr('사슬을 놓지 않는 자'), hp: 820, dmg: 17, speed: 2.5, r: .9, mass: 12, xp: 260, boss: true, mid: true },
  embalm: { name: tr('염습사 오스카'), title: tr('썩지 않게 하는 자'), hp: 900, dmg: 17, speed: 2.7, r: .95, mass: 12, xp: 320, boss: true, mid: true },
  // 2장
  sleeper: { name: tr('몽유병자'), hp: 50, dmg: 14, speed: 2.1, r: .45, mass: 1, xp: 11 },
  lampman: { name: tr('등불지기'), hp: 38, dmg: 14, speed: 2.4, r: .42, mass: .8, xp: 14 },
  lamp: { name: tr('야경꾼 도로테'), title: tr('불을 끄러 다니는 자'), hp: 980, dmg: 18, speed: 2.8, r: .95, mass: 12, xp: 380, boss: true, mid: true },
  bather: { name: tr('때밀이 구스타프'), title: tr('물을 갈지 않은 자'), hp: 1150, dmg: 20, speed: 2.2, r: 1.2, mass: 18, xp: 430, boss: true, mid: true },
  sleep: { name: tr('잠의 군주 누메아'), title: tr('아무도 깨우지 않는 자'), hp: 2300, dmg: 18, speed: 2.4, r: 1.3, mass: 30, xp: 1100, boss: true, lord: true },
  // 3장
  warden: { name: tr('문지기'), title: tr('내가 잠근 문'), hp: 1200, dmg: 19, speed: 2.5, r: 1.05, mass: 16, xp: 500, boss: true, mid: true },
  echo: { name: tr('기억 속의 모르반'), title: tr('끝내 고치지 못한 문 앞에서'), hp: 1500, dmg: 19, speed: 2.7, r: 1.3, mass: 24, xp: 600, boss: true, mid: true },
  self: { name: tr('나'), title: tr('내 얼굴을 한 것'), hp: 2600, dmg: 18, speed: 4.6, r: .5, mass: 8, xp: 1400, boss: true, lord: true },
};
export const AFFIXES = {
  fire: { name: tr('불길'), color: '#ff6a1f', desc: tr('지나간 자리에 불을 남긴다') }, frost: { name: tr('서리'), color: '#7fd4ff', desc: tr('서리를 터뜨려 느리게 한다') }, storm: { name: tr('뇌전'), color: '#c9a0ff', desc: tr('번개를 튀긴다') },
  swift: { name: tr('신속'), color: '#ffe27a', desc: tr('빠르다') }, ward: { name: tr('수호'), color: '#9dffb0', desc: tr('보호막을 두른다') }, vamp: { name: tr('흡혈'), color: '#ff4468', desc: tr('때리면 회복한다') },
};
/** 레벨에 따른 배수. 11까지(1장) · 24까지(2·3장) · 그 뒤(악몽·지옥·탑)로 갈수록 완만하다. 장비가 자라는 만큼에 맞췄다 */
const grow = (a, b, c = b) => l => a ** Math.min(l - 1, 10) * b ** clampL(l - 11, 13) * c ** Math.max(0, l - 24), clampL = (v, m) => Math.max(0, Math.min(m, v));
export const SCALE = { hp: l => 1.75 * grow(1.19, 1.16, 1.075)(l), dmg: l => 1.6 * grow(1.115, 1.08, 1.025)(l), xp: grow(1.16, 1.1), need: l => Math.round(85 * grow(1.3, 1.2)(l)) };
/** 구역마다 적이 거세지는 정도(AREAS의 up). up이 없으면(1장·탑) 이 기준 그대로다. 영웅은 레벨·장비·특성·흡수한 힘이 한꺼번에 쌓여, 적 레벨만으로는 갈수록 쉬워졌다.
 * 2장은 장비 강화 2단계, 3장은 3단계를 한 영웅에 맞췄다. 줍기만 한 장비로는 2장이 빠듯하고 3장 보스에서 막힌다(test/balance.py area force=0, force=3)
 * hp·dmg 일반 적, bhp·bdmg 보스, cd 공격 사이 쉬는 시간, tk 예고 시간, grit 연속으로 맞을 때 움찔하는 한도, gang·shots 한꺼번에 덤비는 근접·원거리 적, see 알아채는 거리, crowd 이만큼 깨어 있으면 더는 스스로 깨지 않는다(폰) */
const PLAIN = { hp: 1, dmg: 1, bhp: 1, bdmg: 1, cd: 1, tk: 1, grit: 1, gang: 3, shots: 2, see: 9.5, crowd: 99 };
/** 악몽·지옥은 1장도 보통 3장만큼 거세게 시작한다. 안 그러면 다음 난이도의 1장이 보통 3장보다 쉽다. more: 장이 깊어질 때마다 더해지는 비율 */
const DEEP = { hp: 2.9, dmg: 4.5, bhp: 2.2, bdmg: 3.5, cd: .6, tk: .9, grit: .5, gang: 4, shots: 3, see: 11, crowd: 15, more: .03 };
export const riseOf = (id, diff = 0) => {
  const A = AREAS[id]; if (!A?.ch) return PLAIN; if (!diff) return A.up ? { ...PLAIN, ...A.up } : PLAIN; const u = { ...PLAIN, ...DEEP }, k = 1 + DEEP.more * (A.ch - 1); for (const q of ['hp', 'dmg', 'bhp', 'bdmg']) u[q] *= k; return u;
};
/** 난이도(0 보통, 1 악몽, 2 지옥): 적 레벨 +20씩 */
export const DIFFS = [{ name: tr('보통'), lv: 0, loot: 1 }, { name: tr('악몽'), lv: 20, loot: 1.6 }, { name: tr('지옥'), lv: 40, loot: 2.4 }];

// ── 지역 ── ch 장, mid 중간 보스(잡아야 문이 열린다), boss 끝 방의 보스, arena 원형 보스 방 하나짜리
export const AREAS = {
  camp: { name: tr('순례자 야영지'), theme: 'camp', music: 'camp', lv: 0, next: 'grave' },
  grave: { ch: 1, name: tr('안개 묘지'), theme: 'grave', music: 'ch1', lv: 1, foes: ['zombie', 'zombie', 'skel', 'hound'], packs: 9, elites: 2, next: 'abbey', boss: 'digger', goal: tr('묘지기 그롬에게서 수도원 열쇠를 빼앗기') },
  abbey: { ch: 1, name: tr('가라앉은 수도원'), theme: 'abbey', music: 'ch1', lv: 4, foes: ['skel', 'skel', 'archer', 'cultist', 'zombie'], packs: 10, elites: 1, seals: 3, mid: 'prior', next: 'crypt', goal: tr('봉인의 촛대 3개를 부수기') },
  crypt: { ch: 1, name: tr('숨죽인 납골당'), theme: 'crypt', music: 'ch1', lv: 7, foes: ['wraith', 'bloater', 'skel', 'cultist', 'hound', 'archer'], brutes: 3, packs: 10, elites: 3, mid: 'embalm', next: 'belfry', goal: tr('염습사 오스카를 찾아 쓰러뜨리기') },
  belfry: { ch: 1, name: tr('거꾸로 선 탑'), theme: 'belfry', music: 'ch1', lv: 10, arena: true, boss: 'ringer', next: 'camp', goal: tr('거인 모르반을 쓰러뜨리기') },
  city: { ch: 2, name: tr('불 꺼진 거리'), up: { hp: 2.3, dmg: 2.9, bhp: 2.3, bdmg: 2.8, cd: .66, tk: .95, grit: .6, gang: 4, shots: 3, see: 10.5, crowd: 15 }, theme: 'city', music: 'ch2', lv: 12, foes: ['sleeper', 'sleeper', 'lampman', 'hound', 'hound', 'zombie'], brutes: 2, packs: 10, elites: 3, mid: 'lamp', next: 'bath', goal: tr('야경꾼 도로테를 찾아 쓰러뜨리기') },
  bath: { ch: 2, name: tr('물 고인 목욕탕'), up: { hp: 2.3, dmg: 2.7, bhp: 2.2, bdmg: 2.5, cd: .66, tk: .95, grit: .6, gang: 4, shots: 3, see: 10.5, crowd: 15 }, theme: 'bath', music: 'ch2', lv: 14, foes: ['sleeper', 'bloater', 'lampman', 'wraith', 'cultist'], brutes: 2, packs: 10, elites: 4, mid: 'bather', next: 'bed', goal: tr('때밀이 구스타프를 찾아 쓰러뜨리기') },
  bed: { ch: 2, name: tr('군주의 침실'), up: { hp: 2.3, dmg: 2.6, bhp: 2.05, bdmg: 2.2, cd: .7, tk: .95, grit: .6, gang: 4 }, theme: 'bed', music: 'ch2', lv: 16, arena: true, boss: 'sleep', next: 'camp', goal: tr('잠의 군주 누메아를 깨우기') },
  regrave: { ch: 3, name: tr('기억하는 묘지'), up: { hp: 2.9, dmg: 3.7, bhp: 2.3, bdmg: 3.2, cd: .6, tk: .9, grit: .5, gang: 5, shots: 3, see: 11, crowd: 15 }, theme: 'grave', mood: 'memory', music: 'ch3', lv: 18, foes: ['skel', 'archer', 'hound', 'zombie', 'wraith'], brutes: 3, packs: 10, elites: 4, mid: 'warden', next: 'rehouse', goal: tr('문지기를 찾아 쓰러뜨리기') },
  rehouse: { ch: 3, name: tr('엘리즈의 집'), up: { hp: 2.9, dmg: 3.8, bhp: 2.4, bdmg: 3.6, cd: .56, tk: .9, grit: .45, gang: 5, shots: 3, see: 11, crowd: 15 }, theme: 'abbey', mood: 'memory', music: 'ch3', lv: 20, foes: ['cultist', 'wraith', 'skel', 'lampman', 'sleeper', 'bloater'], brutes: 3, packs: 10, elites: 5, mid: 'echo', next: 'mirror', goal: tr('기억 속의 모르반을 찾아 쓰러뜨리기') },
  mirror: { ch: 3, name: tr('내 방'), up: { hp: 2.9, dmg: 3.8, bhp: 2.3, bdmg: 3.7, cd: .6, tk: .9, grit: .45 }, theme: 'mirror', music: 'ch3', lv: 22, arena: true, boss: 'self', next: 'camp', goal: tr('나를 쓰러뜨리기') },
  /** 무한의 탑. 층마다 다시 지어진다. 이야기 순서(ORDER)에 들지 않는다 */
  tower: { name: tr('무한의 탑'), theme: 'belfry', music: 'tower1', lv: 1, arena: true, tower: true, next: 'tower', goal: tr('모두 쓰러뜨리기') },
};
export const ORDER = ['camp', 'grave', 'abbey', 'crypt', 'belfry', 'city', 'bath', 'bed', 'regrave', 'rehouse', 'mirror'];
export const CHAPTERS = [null, { name: tr('제1장'), title: tr('가라앉은 수도원'), areas: ['grave', 'abbey', 'crypt', 'belfry'] }, { name: tr('제2장'), title: tr('모두가 잠든 도시'), areas: ['city', 'bath', 'bed'] }, { name: tr('제3장'), title: tr('내 얼굴을 한 것'), areas: ['regrave', 'rehouse', 'mirror'] }];

// ── 무한의 탑 ──
/** 층 n: 5층마다 정예, 10층마다 보스, 10층마다 무대가 바뀐다. 죽거나 나가면 끝나고 최고 층이 남는다. 5층 단위로 이어서 시작할 수 있다(startOf) */
export const TOWER = {
  lv: n => 2 + Math.min(n, 28) * .8 + Math.max(0, n - 28) * 1.6, themes: ['belfry', 'bed', 'mirror'], bosses: ['digger', 'prior', 'embalm', 'ringer', 'lamp', 'bather', 'sleep', 'warden', 'echo', 'self'], waves: n => n % 10 === 0 ? 1 : 2 + (n > 12 ? 1 : 0),
  /** 5, 15, 25 …층은 정예 떼가 몰려온다(잡몹 없음). cap: 한꺼번에 서 있는 수, hp·dmg: 그 층 정예보다 몇 배 질기고 아픈가, waves: 무리마다 { n: 정예 수, aff: 성질 수, brute: 도살꾼 수 } */
  horde: n => { if (n % 10 !== 5) return null; const k = Math.min(4, Math.floor(n / 10)), f = Math.min(3, 1 + Math.floor(n / 15)), g = Math.max(1, f - 1), [cap, ...N] = [[7, 5, 7], [9, 7, 8, 9], [11, 9, 10, 11], [13, 11, 12, 13], [14, 12, 14, 16]][k];
    return { cap, hp: n > 50 ? .85 : 1, dmg: n > 50 ? 1 : k ? 1.3 : 1.1 /* 높은 층은 층 자체가 세서 더 얹지 않는다 */, waves: N.map((m, i) => i === N.length - 1 ? { n: m, aff: f, brute: k > 1 ? k > 3 ? 2 : 1 : 0 } : { n: m, aff: g, brute: 0 }) }; },
  foes: [['zombie', 'skel', 'hound'], ['skel', 'archer', 'cultist', 'zombie'], ['wraith', 'bloater', 'hound', 'archer'], ['sleeper', 'lampman', 'hound', 'wraith'], ['sleeper', 'cultist', 'bloater', 'skel', 'lampman']],
};
/** 탑에서 5층마다 셋 중 하나를 고른다. 이번 도전 동안만. fx는 player/items가 읽는다. 하나를 네 번까지 겹칠 수 있다.
 *  중간 층에서 시작하면 건너뛴 층의 몫(boonsAt)을 들어가기 전에 한꺼번에 고른다: 1층부터 오른 것과 수가 같다 */
export const BOON_MAX = 4, boonsAt = floor => Math.min(BOONS.length * BOON_MAX, Math.floor((floor - 1) / 5));
/** 최고 층이 best일 때 이어서 시작할 수 있는 가장 높은 층: 1, 6, 11, 16 … */
export const STEP = 5, startOf = best => Math.floor((best || 0) / STEP) * STEP + 1;
export const BOONS = [
  { id: 'might', name: tr('날 선 손'), icon: 'sword', desc: tr('피해 +20%'), fx: { dmg: .2 } }, { id: 'life', name: tr('두꺼운 피'), icon: 'potion', desc: tr('최대 체력 +25%'), fx: { hp: .25 } }, { id: 'swift', name: tr('가벼운 발'), icon: 'dodge', desc: tr('이동 속도 +8%, 대기시간 -10%'), fx: { speed: .08, cdr: .1 } },
  { id: 'crit', name: tr('벌어진 틈'), icon: 'insight', desc: tr('치명타 확률 +10%'), fx: { crit: .1 } }, { id: 'leech', name: tr('마른 목'), icon: 'whirl', desc: tr('적을 쓰러뜨릴 때마다 체력 2% 회복'), fx: { leech: .02 } }, { id: 'soul', name: tr('열린 가슴'), icon: 'soul_ringer', desc: tr('흡수 스킬 피해 +10%, 대기시간 -20%(절반까지)'), fx: { soul: .1, soulCd: .2 } },
];

// ── 시련의 제단 ── 구역마다 하나(보스 방과 탑에는 없다)
/** 그 구역의 시련: 정예만 떼로 몰려온다(제단 둘레가 좁고 폰이 버벅이지 않게 잡몹은 없다). cap: 한꺼번에 서 있는 수. hp·dmg: 그 구역 정예보다 몇 배 질기고 아픈가(도살꾼은 이미 한 방이 커서 dmg를 곱하지 않는다). waves: 무리마다 { n: 정예 수, aff: 성질 수, up: 더할 레벨, brute: 도살꾼 수 }. 뒤 구역일수록 많고 세다 */
export const TRIALS = ORDER.filter(a => AREAS[a].packs), trialOf = area => {
  const i = Math.max(0, TRIALS.indexOf(area)), A = AREAS[area], n = [3, 5, 6, 6, 6, 7, 7][i], deep = A.ch > 1, L = [{ n, aff: 1, up: 0 }, { n: n + 1, aff: deep ? 2 : 1, up: 0 }];
  if (i) L.push({ n: n + 1, aff: 2, up: 1, brute: A.brutes ? deep ? 2 : 1 : 0 }); return { cap: [4, 6, 7, 7, 7, 8, 8][i], hp: [1, 1.4, 1.5, 1.2, 1.15, 1.25, 1.15][i], dmg: [1, 1.8, 2, 1.4, 1.25, 1.55, 1.3][i], waves: L };
};

// ── 이야기 ── who: nun 엘리즈 수녀, smith 대장장이 브람, boy 눈먼 소년 이안
export { NPC, TALK } from './story.js';

/** 보스에게서 흡수한 힘. 두 개를 골라 s5·s6 버튼에 끼운다. 안 낀 것은 passive만 준다. 챕터가 늘면 여기에 더한다 */
export const SOULS = {
  digger: { name: tr('무덤의 손아귀'), from: tr('묘지기 그롬'), icon: 'soul_digger', color: '#d79a62', aim: 'point', range: 9, radius: 4.2, cd: 11, mul: 1.8, taint: 1, desc: tr('조준한 곳의 땅에서 손들이 솟아 넓은 범위의 적을 한가운데로 끌어모으고 1.2초 동안 붙잡는다.'), passive: tr('최대 체력 +8%') },
  ringer: { name: tr('굶주린 심장'), from: tr('거인 모르반'), icon: 'soul_ringer', color: '#ff5a2a', aim: 'self', range: 5.5, radius: 5.5, cd: 16, mul: 1.15, taint: 2, desc: tr('심장이 세 번 뛰며 주변을 터뜨린다. 맞힌 적이 있으면 박동마다 체력을 6% 회복한다.'), passive: tr('피해 +8%') },
  prior: { name: tr('원장의 사슬'), from: tr('수도원장 베른'), icon: 'soul_prior', color: '#a9b8d8', aim: 'self', range: 3.2, radius: 3.2, cd: 14, mul: .7, taint: 0, desc: tr('쇠고리 셋이 5초 동안 몸 둘레를 돌며 닿는 적을 때린다. 도는 동안 받는 피해가 25% 줄어든다.'), passive: tr('받는 피해 -5%') },
  embalm: { name: tr('검은 방부액'), from: tr('염습사 오스카'), icon: 'soul_embalm', color: '#8fd06a', aim: 'point', range: 10, radius: 3.4, cd: 12, mul: .24, taint: 0, desc: tr('조준한 곳에 항아리를 던져 5초 동안 독 웅덩이를 만든다. 안에 있는 적은 받는 피해가 20% 커진다.'), passive: tr('치명타 확률 +4%') },
  lamp: { name: tr('꺼지지 않는 등불'), from: tr('야경꾼 도로테'), icon: 'soul_lamp', color: '#ffc45a', aim: 'point', range: 7, radius: 1.2, cd: 16, mul: .36, taint: 0, desc: tr('조준한 곳에 등불을 세운다. 7초 동안 가까운 적에게 불덩이를 쏜다.'), passive: tr('스킬 피해 +6%') },
  bather: { name: tr('끓는 물결'), from: tr('때밀이 구스타프'), icon: 'soul_bather', color: '#7fd8e8', aim: 'dir', range: 10, radius: 2, cd: 10, mul: 1.9, taint: 0, desc: tr('조준한 쪽으로 끓는 물결이 밀려가 적을 밀어내고 화상을 입힌다.'), passive: tr('이동 속도 +4%') },
  sleep: { name: tr('깊은 잠'), from: tr('잠의 군주 누메아'), icon: 'soul_sleep', color: '#9a8cff', aim: 'self', range: 7.5, radius: 7.5, cd: 20, mul: 1, taint: 0, desc: tr('주변의 적을 3초 동안 재운다. 잠든 적이 처음 맞는 공격은 피해가 250%(보스는 100%) 더 들어간다. 약한 타격으로는 깨지 않는다.'), passive: tr('재사용 대기시간 -4%') },
  warden: { name: tr('되돌린 문'), from: tr('문지기'), icon: 'soul_warden', color: '#e6dcc0', aim: 'self', range: 4, radius: 4, cd: 18, mul: 2.2, taint: 0, desc: tr('3초 전에 있던 자리로 돌아간다. 그때 체력이 더 많았다면 되찾는다. 떠난 자리와 돌아온 자리가 함께 터진다.'), passive: tr('최대 체력 +6%') },
  echo: { name: tr('거인의 걸음'), from: tr('기억 속의 모르반'), icon: 'soul_echo', color: '#ff9a5a', aim: 'dir', range: 11, radius: 2.4, cd: 13, mul: 1.7, taint: 0, desc: tr('거인의 망치가 조준한 쪽으로 세 번 내려찍으며 나아간다. 맞은 적은 잠깐 기절한다.'), passive: tr('피해 +6%') },
};
/** 같은 힘도 직업마다 다르게 변한다. 효과는 pact-twist.js */
export const TWISTS = {
  digger: { knight: tr('붙잡은 적 하나마다 분노가 10 찬다.'), mage: tr('붙잡힌 적이 얼어붙는다.'), rogue: tr('붙잡힌 적마다 표식이 2개씩 새겨진다.'), gunner: tr('손아귀 한가운데에 폭렬 덫이 함께 깔린다.'), witch: tr('손이 들어간 자리에 시체 2구가 남는다.'), lancer: tr('적을 붙잡으면 월광 찌르기가 바로 준비된다.') },
  ringer: { knight: tr('적을 맞힌 박동마다 분노가 15 찬다.'), mage: tr('박동이 불, 얼음, 번개로 바뀌고 공명이 쌓인다.'), rogue: tr('처음 두 박동이 표식을 새기고, 마지막 박동이 모두 터뜨린다.'), gunner: tr('박동마다 사방으로 탄환 8발이 튀어 나간다.'), witch: tr('박동마다 시체가 하나씩 솟는다.'), lancer: tr('박동이 30% 멀리 닿고, 바깥쪽 적은 50% 더 아프다.') },
  prior: { knight: tr('사슬이 7초 동안 돌고, 때릴 때마다 분노가 3 찬다.'), mage: tr('사슬에 맞은 적에게서 다른 적 둘까지 번개가 튄다.'), rogue: tr('사슬에 맞은 적마다 표식이 새겨진다.'), gunner: tr('사슬이 더 넓게 돌며 적을 멀리 밀어낸다.'), witch: tr('사슬이 때릴 때마다 영혼이 4 찬다.'), lancer: tr('사슬이 도는 동안 처음 맞는 공격을 받아친다.') },
  embalm: { knight: tr('웅덩이에 서 있으면 1초마다 체력이 4% 찬다.'), mage: tr('웅덩이에 불이 붙어 적이 함께 타오른다.'), rogue: tr('웅덩이 안에서는 은신한다.'), gunner: tr('웅덩이가 마를 때 크게 폭발한다.'), witch: tr('웅덩이에서 시체가 하나씩 떠오른다.'), lancer: tr('웅덩이가 30% 넓어지고 안의 적이 느려진다.') },
  lamp: { knight: tr('등불 곁에서는 받는 피해가 25% 줄어든다.'), mage: tr('등불이 불, 얼음, 번개를 번갈아 쏜다.'), rogue: tr('등불이 표식을 새기고, 표식이 많은 적일수록 아프게 쏜다.'), gunner: tr('등불이 두 적을 한꺼번에 쏜다.'), witch: tr('등불 곁에서 해골 전사 하나가 함께 일어선다.'), lancer: tr('등불을 세우면 초승달 낙하가 바로 준비된다.') },
  bather: { knight: tr('물결을 타고 함께 돌진한다. 그동안 무적이다.'), mage: tr('물결이 얼음으로 바뀌어 적을 얼린다.'), rogue: tr('물결이 끝까지 갔다가 되돌아온다. 돌아올 때 피해는 70%다.'), gunner: tr('물결이 세 갈래로 퍼진다. 한 갈래의 피해는 62%다.'), witch: tr('물결이 멎은 자리에 시체 3구가 떠밀려 온다.'), lancer: tr('물결이 멀리 갈수록 아프다. 끝에서는 두 배가 된다.') },
  sleep: { knight: tr('재운 적 하나마다 체력이 3% 찬다. 최대 30%까지.'), mage: tr('재우는 순간 공명이 끝까지 쌓인다.'), rogue: tr('재우는 순간 3초 동안 은신한다.'), gunner: tr('적이 5초 동안 잔다.'), witch: tr('재운 자리에서 해골 전사 2명이 일어선다.'), lancer: tr('적을 재우면 스킬 3개가 모두 준비된다.') },
  warden: { knight: tr('돌아오면 분노가 가득 찬다.'), mage: tr('떠난 자리와 돌아온 자리의 적이 얼어붙는다.'), rogue: tr('떠난 자리에 적을 끌어모으는 분신이 남는다.'), gunner: tr('떠난 자리에 폭렬 덫이 남는다.'), witch: tr('떠난 자리에 시체 3구가 남는다.'), lancer: tr('돌아온 뒤 1초 안에 맞으면 받아친다.') },
  echo: { knight: tr('망치가 네 번 내려찍는다.'), mage: tr('망치마다 불, 얼음, 번개가 번갈아 터진다.'), rogue: tr('망치 자리마다 그림자가 한 번 더 벤다.'), gunner: tr('망치 셋이 멀리 부채꼴로 한꺼번에 떨어진다.'), witch: tr('망치 자리마다 시체가 하나씩 나온다.'), lancer: tr('마지막 망치와 함께 그 자리로 뛰어내린다.') },
};
/** 이어 쓰면 터지는 조합. need의 앞 스킬을 쓴 뒤 4초 안에 뒤 스킬 */
export const COMBOS = [
  { need: ['digger', 'ringer'], name: tr('생매장'), desc: tr('손아귀로 붙잡은 자리에서 심장이 뛰고, 심장의 피해가 50% 커진다.') },
  { need: ['digger', 'embalm'], name: tr('합장'), desc: tr('손아귀로 모은 적 위에 부으면 방부액의 피해가 50% 커진다.') },
  { need: ['embalm', 'lamp'], name: tr('발화'), desc: tr('방부액 위에 등불을 세우면 웅덩이가 폭발하고 등불의 피해가 50% 커진다.') },
  { need: ['bather', 'lamp'], name: tr('김 서린 등'), desc: tr('물결에 맞은 적이 있으면 등불의 피해가 50% 커진다.') },
  { need: ['sleep', 'ringer'], name: tr('가위눌림'), desc: tr('잠든 적 앞에서 심장을 뛰게 하면 심장의 피해가 50% 커진다.') },
  { need: ['sleep', 'echo'], name: tr('깨우는 소리'), desc: tr('잠든 적을 내려찍으면 망치의 피해가 50% 커진다.') },
  { need: ['prior', 'echo'], name: tr('쇠사슬 망치'), desc: tr('사슬이 적을 때리는 동안 내려찍으면 망치의 피해가 50% 커진다.') },
  { need: ['warden', 'bather'], name: tr('두 번째 물결'), desc: tr('되돌아온 직후의 물결은 피해가 50% 커진다.') },
];
import { tr } from './lang.js';
import { NPC as WHO } from './story.js';
for (const k in FOES) if (FOES[k].boss) WHO[k] ??= FOES[k].name; // 말하는 이 이름
