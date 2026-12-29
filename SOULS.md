# 흡수 규약 (STORY.md의 삼킴/태움을 대신한다)

보스를 쓰러뜨리면 그 악마를 **흡수**한다. 고르는 화면은 없다(태우기 삭제). 흡수한 힘은 영구히 모이고, 그중 **두 개**를 전투 버튼(s5, s6)에 끼운다. 갈아 끼우기는 야영지에서만. 안 낀 힘은 작은 상시 보너스를 준다. 챕터가 늘어도 SOULS에 항목만 더하면 된다.

## 말
- '삼키다/삼킨/삼켰다' → '흡수하다/흡수한' 계열로. 단 게임 제목(임시) 「악마를 삼킨 자」는 그대로.
- '그릇'이라는 비유는 전부 뺀다(보스 이름 '첫 그릇 모르반', 타락 단계, 부적 이름 포함). '태우다' 선택과 그 글도 전부 삭제.
- 종·기도·밥상 비유 금지. 설정을 설명하는 말투, 겁주려는 상투어 금지. 짧고 사람 같은 말. 한국어로 유치하지 않게.

## 데이터 (js/data.js)
`SOULS[id] = { name, from(보스 악마 이름), icon, color, aim:'point'|'self', range, radius, cd, mul, taint, desc, passive(글) }`, id는 `digger`, `ringer`. `COMBOS = [{ need:['digger','ringer'], name, desc }]`

## 상태 (js/pact.js, js/player.js)
- `h.souls = { digger: 0~3, ringer: 0~3 }` 흡수한 횟수(난이도를 올려 다시 잡으면 강해진다), `h.equip = [id|null, id|null]` → 버튼 s5, s6
- `h.cds / cdMax / charges / chargeMax`는 길이 7. 5·6이 흡수 스킬
- `skillOf(h, i)`(pact.js): 1~4는 직업 스킬, 5·6은 끼운 SOULS 항목 또는 null
- `equipSoul(h, slot(0|1), id|null)`(pact.js): 끼우기. 이미 다른 칸에 있으면 두 칸을 맞바꾼다. 끝나면 `G.emit('souls')`
- `h.comboT5 > 0`: 조합을 터뜨릴 수 있는 남은 초(버튼 s6 또는 s5 중 심장 쪽이 빛나야 한다), `h.comboSlot`: 빛날 버튼 번호(5|6|0)

## 화면 (G.ui)
- `absorb({ key, cls })` → Promise<void>: devour를 대신한다. 얻은 스킬 한 장(이름, 설명, 대기시간), 악마의 한마디 `DEMONS[cls].absorb[key]`, 버튼 하나 「흡수한다」. 이미 가진 힘이면 '지금 1단계 → 2단계'
- `souls()`: 장착 화면. 위에 버튼 두 칸, 아래에 모은 힘 목록. 칸을 고르고 힘을 누르면 끼운다. 야영지가 아니면(`G.area !== 'camp'`) 보기만 하고 '야영지에서 바꿀 수 있어요'. 조합도 보여 준다
- `ending(lines, st)`: 그대로

## 대본 (js/story.js)
- `PACTS` 삭제. `DEMONS[cls].devour` → `absorb: { digger, ringer }`, `eat` → `took`, `burn` 삭제
- `TALK`: `boyBurn`, `nunEndBurn` 삭제, `boyEat` → `boyTook`, `nunEndEat` → `nunEnd`. 나머지 키는 그대로
- `ENDING`은 문자열 배열 하나. `TAINT` 4단계 이름은 '그릇' 없이
- `lines()`는 그대로

## 직업마다 달라지는 점

- 글: `js/data.js`의 `TWISTS[힘][직업]`. 흡수 화면과 「흡수한 힘」 목록에 직업 색으로 나온다.
- 효과: `js/pact-twist.js`의 `TWIST[힘][직업]`. `pact.js`가 정해진 자리(held, beat, hit, tick, dry, shot, left, back, slam 등)에서 부른다.
- 직업의 고유 장치만 쓴다: 광전사 분노·체력, 마법사 공명·원소, 암살자 표식·은신·분신, 사냥꾼 덫·탄환, 강령술사 시체·해골, 창기사 스킬 준비·받아치기.
- 새 힘을 넣으면 여섯 직업의 글과 효과를 모두 채워야 `test/player_test.mjs`를 통과한다.
