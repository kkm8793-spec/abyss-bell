# 악마를 삼킨 자

폰과 PC에서 바로 하는 3D 고딕 핵앤슬래시. 직업 6개, 챕터 3개, 보스 10명, 흡수 스킬 9개, 무한의 탑, 캐릭터 칸 6개.

바로 하기: https://kkm8793-spec.github.io/abyss-bell/ (main에 올리면 1~2분 뒤 반영된다)

빌드 단계가 없다. 정적 서버로 폴더를 열면 된다: `npx serve .` (three.js는 `lib/three.min.js`에 묶어 두었다: `node tools/build_three.mjs`)

**올리기 전에 꼭:** `python3 tools/preload.py`. js나 css를 고쳤으면 `index.html`의 주소표(파일마다 `?v=해시`)를 새로 써야 옛 파일과 새 파일이 섞이지 않는다. 잊으면 `node test/preload_test.mjs`가 실패한다

- `js/data.js`: 직업·스킬·적·아이템·대사 수치와 글. 밸런스는 여기서
- `js/main.js` 진행·저장, `js/combat.js` 피해 계산, `js/loot.js` 전리품
- `js/player*.js` 직업별 스킬, `js/foes*.js` 몬스터·보스 AI
- `js/model*.js` 캐릭터와 모션(IK), `js/level*.js` 맵 생성, `js/gfx.js` `js/fx.js` 렌더링·이펙트
- `js/ui*.js` `js/input.js` 화면과 조작, `js/audio.js` 소리
- `tools/make_tex.py` `tools/make_snd.py`: 텍스처와 효과음 생성 스크립트
- `tools/make_bgm.py`: 받은 배경음악 13곡을 게임용 mp3로 바꾸는 스크립트
- `js/pact.js` 흡수 스킬과 조합, `js/story.js` 대본
- `js/bosses-ch*.js` 장별 보스, `sculpt/` 캐릭터 조각(C++ SDF → 메시·텍스처, `mdl/`). 모델 파일 `.mpk`는 거리별 단순 모양까지 담아 압축한 것(`tools/pack_mesh.mjs`로 만들고 `js/meshpack.js`로 읽는다)
- 모듈 사이 약속은 `CONTRACT.md`, `SOULS.md`, `CHAPTERS.md`

테스트: `node test/level_test.mjs`, `node test/foes_test.mjs`, `node test/player_test.mjs`, `python3 test/input_test.py`, `python3 test/autoplay.py knight`(챕터 자동 완주)
