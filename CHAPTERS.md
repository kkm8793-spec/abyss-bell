# 2·3장, 중간 보스, 캐릭터 칸, 무한의 탑 규약

수치와 이름은 `js/data.js`(FOES, AREAS, CHAPTERS, SOULS, COMBOS, TOWER, BOONS)가 정본. 예전 규약: CONTRACT.md(모듈·클립·이펙트), SOULS.md(흡수), sculpt/GUIDE.md(조각).

## 공통 규칙
- **자기 담당 파일만** 고친다. 남의 파일에 필요한 것은 최종 보고에 적는다. git 커밋은 총괄만 한다. 새 의존성·외부 파일·유명 캐릭터 흉내 금지.
- 코어 2개, GPU 없음, 여럿이 함께 쓴다. **조각 빌드와 화면 촬영은 반드시 `flock /tmp/heavy.lock <명령>`** 으로 감싼다. 빌드는 작업 중 512, 마지막에만 `1024 final`(일반 적은 512~768). 오래 걸리는 명령은 포그라운드로 timeout을 넉넉히.
- 사용자에게 보이는 글: 짧고 사람 같은 한국어. '삼키다', '그릇', 종, 밥상·기도 비유, 겁주는 상투어 금지.
- 완성 기준은 게임에서 보이는 것: 스크린샷을 눈으로 보고 고친다. 콘솔 오류 0.

## 이야기 뼈대
- 1장: 묘지기 그롬 → 수도원장 베른(사람들에게 악마를 받아들이게 한 원장, 신도들을 사슬로 묶어 버티게 했다) → 염습사 오스카(실패한 스물세 명을 썩지 않게 해 놓은 사람) → 거인 모르반.
- 2장 「모두가 잠든 도시」: 탑 바닥이 꺼지고 나온 계단 아래, 백 년 전에 가라앉은 지하 도시. 바르낙의 형제인 잠의 군주 누메아가 온 도시를 재웠다. 사람들은 걸어 다니면서도 자고 있다. 야경꾼 도로테(사람들이 깨지 않게 등불을 끄고 다닌다), 때밀이 구스타프(물을 백 년째 갈지 않고 손님을 씻긴다), 군주 누메아(깨우면 안 된다고 믿는, 다정하고 거대한 침모 같은 존재. 이불과 침대 커튼이 몸).
- 3장 「내 얼굴을 한 것」: 누메아를 흡수한 날 밤, 잠든 내 머릿속. 지나온 묘지와 수도원이 뒤틀려 나온다. 문지기(내가 잊으려고 잠근 문을 지키는, 열쇠와 자물쇠와 문짝으로 된 거한), 기억 속의 모르반(문을 고치러 엘리즈의 집 앞에 온, 아직 사람이던 거인), 마지막은 **나**: 몸속 악마가 내 얼굴과 내 스킬로 싸운다.

## 파일 담당
| 담당 | 파일 |
|---|---|
| 1장 중간 보스 | `js/bosses-ch1.js`(CH1: prior, embalm) `js/model-ch1.js`(RIG1) `sculpt/prior.cpp` `sculpt/embalm.cpp` |
| 2장 중간 보스 | `js/bosses-ch2.js`의 CH2: lamp, bather / `js/model-ch2.js`(RIG2) `sculpt/lamp.cpp` `sculpt/bather.cpp` |
| 2장 군주·적 | `js/bosses-ch2lord.js`(CH2L: sleep) `js/model-ch2foe.js`(RIG2F: sleep, sleeper, lampman) `js/foes-ch2.js`(AI2) `sculpt/sleep.cpp` `sleeper.cpp` `lampman.cpp` |
| 3장 보스 | `js/bosses-ch3.js`(CH3: warden, echo, self) `js/model-ch3.js`(RIG3) `sculpt/warden.cpp` `sculpt/echo.cpp` |
| 맵 | `js/level*.js`, `tools/make_tex.py`, `tex/` |
| 화면 | `js/ui*.js`, `style.css`, `test/ui.html` |
| 대본 | `js/story.js` |
| 총괄 | 나머지(main, data, pact, player, items, loot, combat, foes, foes-boss, foes-kit, registry, 저장, 탑 진행) |

## 보스 규칙
- BOSS 항목 모양은 foes-boss.js의 digger/ringer와 같다: `{ phases, poise, near, init?, wake, hurt: bossHurt, tick: bossTick, change, moves: { 이름: { w, go, cd?, phase?, ok? } }, fall?(f,dx,dz) 죽는 연출 제너레이터(2.6초 안) }`. 틀 함수는 foes-boss.js에서, 예고·판정은 foes-kit.js에서 가져다 쓴다. `hud: [.5]`처럼 phases와 같은 값은 화면이 `f.phases`에서 읽는다.
- **모든 공격은 예고 → 판정 → 숨 고르기.** 피할 수 있고 읽을 수 있어야 한다. 보스마다 서로 다른 '푸는 재미'가 하나씩 있어야 한다(그롬·모르반과도 겹치지 않게). 중간 보스는 2단계(기술 4~5개), 군주·나는 3단계(6~7개). 일반 스킬 회전으로 중간 보스 40~70초, 군주 90~150초.
- 중간 보스는 문이 없는 넓은 방(원래 맵의 방)에서 싸운다. 벽 가까이서도 멀쩡해야 하고, `G.level.near/clamp/los`로 자리를 고른다. 군주와 self는 지름 26m 원형 방(가운데 0,0).
- 부하를 부르면 `K.spawn(type,x,z,{level:f.level,pack:f.pack,asleep:false,summoned:true})`, 동시에 6마리까지. 부르는 적은 그 지역에서 미리 읽는 종류만: prior skel·cultist, embalm zombie·bloater, lamp·bather·sleep sleeper·lampman, warden skel·archer, echo·self 없음.
- 소리는 snd/table.json에 있는 이름만.
- 시험은 test/foes_test.mjs 방식(가짜 이펙트, 그림 없이 봇과 싸움)을 참고해 자기 시험 파일을 test/에 만든다. 예외·NaN·남는 예고 표시 0, 영웅이 가만히 있으면 맞고 피하면 안 맞는지.
- self: 형체는 `createRig(G.hero.cls)`라 조각이 필요 없다(foes.js가 처리). 여섯 직업 각각의 클립 이름(model-hero/gunner/witch/lancer)을 써서 그 직업의 스킬을 닮은 기술을 쓴다. 공통 뼈대(베기/사격, 돌진·이동, 범위기, 궁극기)에 직업별 색·클립·모양을 끼우는 식. 테두리빛과 색조로 진짜 나와 구별되게(rig.tint/aura), 2단계부터 뒤에 `G.demon.rise(mode,{host:f})`가 되는지 demon.js를 읽고 가능하면 쓴다. 영웅이 가진 흡수 스킬도 흉내 내면 더 좋다.

## 맵 규칙
- 새 테마 `city`(지하 도시 거리: 포석, 집 정면 벽, 꺼진 가로등, 덧문, 우물, 수레, 빨래줄, 침대째 길에 나와 자는 사람들), `bath`(타일 목욕탕: 물 고인 바닥, 탕, 기둥, 들통, 수건, 김), 원형 방 `bed`(거대한 침대 커튼과 이불 더미, 매달린 요람과 자장가 같은 달빛), `mirror`(1장의 야영지·방·문짝이 조각나 떠 있는 어두운 원형 방, 바닥은 깨진 거울 같은 광택). 방 종류(room type)도 테마마다 5개 이상 새로. 텍스처는 tools/make_tex.py로(`tex/<theme>_floor_a/nr`, `_wall_a/nr`).
- `AREAS[id].mood === 'memory'`: grave·abbey를 다시 쓰되 다른 곳처럼: 색(빛바랜 청회+한 줄기 금빛), 공중에 뜬 비석·문짝, 거꾸로 매달린 나무, 끝없이 열린 문틀 등 눈요기.
- `def.mid`가 있으면 packs에 `kind:'mid'`(id 'mid')를 하나 넣는다: 시작에서 멀고 끝 방은 아닌(되도록 끝 방 바로 앞) 넓은 방의 한가운데. 그 방에는 다른 무리를 놓지 않고 기둥·소품은 줄여 지름 9m 이상 빈 바닥을 준다.
- `def.arena`면 원형 방 생성기(지금 belfry())를 쓴다. `buildLevel(id, { seed, diff, theme })`: tower는 theme 인자로 무대가 바뀐다(belfry, bed, mirror). tower에서는 가운데 심장(bell 물체)·보스 문(gate)이 없고, waystone 대신 입구에 아무것도 없으며, exit는 항상 있고 처음에 잠겨 있다. packs는 비워도 된다(적은 총괄이 부른다).
- city·bath의 출구 이름 등 EXITN, 미니맵, 안내 문구도 채운다. 야영지에는 탑 입구 물체 `{type:'tower', label:'무한의 탑'}`를 하나 놓는다(지도석과 모닥불에서 가까운, 지나가다 보이는 곳. 위로 끝없이 뻗은 작은 탑 모양 문).
- test/level_test.mjs를 새 지역까지 돌린다.

## 화면 규칙 (G.ui)
- `title({ slots, last })` → `{ go:'continue', slot }` | `{ go:'chars' }` | `{ go:'new' }`. slots는 아래 요약 배열. 저장이 있으면 [이어하기(마지막 캐릭터)] [캐릭터] [무한의 탑], 없으면 [모험 시작하기]. 무한의 탑은 `{ go:'tower' }`.
- `chars({ slots, last, mode:'play'|'tower', max:6 })` → `{ act:'play', slot }` | `{ act:'new' }` | `{ act:'back' }`. 캐릭터 카드(직업 문장·색, 이름=직업, 레벨, 장과 지역, 난이도, 탑 최고 층, 플레이 시간), 빈 칸은 「새 캐릭터」(mode 'tower'에서는 안 보임). 카드마다 지우기: 누르면 그 카드 안에서 「정말 지울까요? 되돌릴 수 없어요」와 지우기/그만두기. 지우기는 `await del(slot)`(인자로 받는 콜백)을 부르고 목록을 새로 받는다(`del`은 새 slots 배열을 돌려준다). mode 'tower'에서는 시작할 층(1, 11, 21 … 체크포인트까지)도 고르게 하고 `{ act:'play', slot, floor }`로 돌려준다.
- 요약: `{ slot, cls, level, area, ch, diff, tower: 최고 층, check: 이어서 시작할 수 있는 층, time, at, souls:[id…] }`
- `classSelect(cb)`: 지금 그대로, 뒤로 가기 버튼을 더해 뒤로면 null.
- 설정 메뉴에 「캐릭터 선택으로」 → `G.emit('quit')`.
- `towerHud({ floor, best, left, wave, waves } | null)`: 전투 화면 위쪽에 층수, 최고 층, 남은 적. null이면 숨김. `towerFloor(n, sub)`: 새 층 배너. `boon(list)` → 고른 BOONS 항목(레벨업 특성 화면처럼 두 번 눌러 확정). `boonMany(list, 수, { floor, last })` → `{ id: 수 }`(중간 층에서 시작할 때 건너뛴 층의 은총을 한 화면에서 모두 고른다. 수는 `boonsAt(층)`, 지난 선택은 시작 층마다 `P.boons[층]`). `towerEnd({ floor, best, isBest, kills, time, loot, boons })` → `'again' | 'camp' | 'title'`.
- `waystone(list)`: 장별로 묶어 보여 준다(CHAPTERS). 스크롤. `ending(lines, st)`: st.title(‘제2장을 마쳤다’ 같은 머리글), st.next(다음에 열린 것 안내 문구) 추가.
- 아이콘: `soul_<id>` 7개(prior embalm lamp bather sleep warden echo), 말하는 이 아이콘 SPEAK와 보스 아이콘(prior embalm lamp bather sleep warden echo self), AREA_ICON 6개와 탑. 보스 체력바의 단계 눈금은 `f.phases`에서 읽는다. 조합 목록·힘 목록은 이미 늘어날 것을 가정했으니 9개로 확인.
- 레벨 상한 24, 챕터 이름은 CHAPTERS에서.

## 대본 규칙 (story.js)
- 지금 말투와 품질 그대로 잇는다. `DEMONS[cls]`: `area`에 city bath bed regrave rehouse mirror, `boss`와 `absorb`에 prior embalm lamp bather sleep warden echo(boss에는 self도: 나와 마주 선 순간의 한마디, 가장 중요한 줄), `level`은 5줄 → 9줄(뒤 4줄은 2·3장에서 더 가까워진/경계가 흐려진 말), `tower` 한 줄(탑에 들어설 때). `took`은 배열 3줄로(지금 줄 포함, 총괄이 돌려 쓴다).
- `TALK` 추가: `<보스>In`/`<보스>Out`(priorIn, priorOut … selfIn, selfOut; 말하는 이 id = 보스 id), 수녀: `nunMid`(없으면 생략 가능), 1장 끝난 뒤 2장으로 보내는 `nunCity`, `nunBath`, `nunBed`, 2장 끝 `nunEnd2`, 3장 `nunRegrave`, `nunRehouse`, `nunMirror`, 3장 끝 `nunEnd3`. 기존 `nunEnd`는 1장 끝 직후. 수녀·대장장이·소년의 2·3장용 잡담 `smith2 smith3 boy2 boy3`.
- `ENDINGS = [null, 1장 배열, 2장 배열, 3장 배열]`(기존 ENDING은 ENDINGS[1]로, `ENDING` export도 남긴다). 3장 결말은 이야기 전체의 끝. 직업별로 달라지는 한두 줄은 `ENDINGS3[cls]`(배열)로.
- `NPC`에 새 보스 이름은 필요 없다(총괄이 FOES에서 읽는다).

- 탑 재시작은 5층 단위(1, 6, 11 …: `startOf(최고 층)`). 은총은 1층부터 오른 것과 같은 수를 준다.

- 탑 순위표: js/ui-rank.js `ranking(slots)`(최고 층, 같으면 `towerT` 그 층을 깬 가장 빠른 초). `P.towerT`는 층의 첫 무리가 나온 때부터 비울 때까지의 게임 시간. 순위는 숫자로만 보인다.

## 온라인 순위와 저장 옮기기

- `js/rank.js`: 순위 계산과 Supabase 연결. 화면은 `js/ui-rank.js`, 서버는 `server/rank.sql`(표는 `tower` 스키마에 숨기고 함수 셋만 연다). Claude 아티팩트 안에서는 바깥 연결이 막혀 온라인 탭이 숨는다(`canNet`).
- 닉네임: `js/ui-nick.js`(첫 화면의 「닉네임」, 처음 직업을 고른 뒤, 순위표). 이 기기에만 적히고, 온라인 탭에서 「기록 올리기」를 눌러야(`on`) 서버로 간다. 그 뒤에는 최고 층이나 시간이 나아질 때마다 `sync`가 올린다. 직업마다 하나씩.
- 남이 쓴 이름은 글자로만 넣는다(`text`).
- `js/pack.js` + `js/ui-move.js`: 저장 옮기기 코드(ABYSS1.). 가져오기는 빈 칸에 더하기만 하고 지우지 않는다. 순위 이름표도 함께 옮긴다.
