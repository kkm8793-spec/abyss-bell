# 악마를 삼킨 자 — 모듈 규약(이야기와 연출은 STORY.md) (모든 작업자가 먼저 읽을 것)

디아블로풍 3D 핵앤슬래시. **폰(세로 390×844, 가로 844×390) 우선**, PC도 지원. three.js 0.187 (`lib/three.min.js`, importmap `three`만. addons 없음).
빌드 단계 없음: 브라우저가 `index.html` → `js/main.js`를 ES 모듈로 바로 읽는다. GitHub Pages에 그대로 올라간다. 바깥에서 불러오는 것은 Google Fonts와 순위 서버(Supabase)뿐이다. localStorage는 던질 수 있으니 try/catch. alert/confirm 금지. eval 금지.
독창 IP다. 기존 게임의 고유명사·캐릭터·로고를 쓰지 말 것. 화면 글은 전부 한국어(짧고 쉽게, 이모지 금지).

## 절대 규칙
- **자기 담당 파일만 만들고 고친다.** `js/core.js data.js items.js combat.js main.js CONTRACT.md tools/`는 총괄 담당. 바꿔야 하면 최종 보고에 적는다.
- 아래에 적힌 이름·인자·단위를 정확히 지킨다. 더하는 건 자유, 빼거나 바꾸는 건 금지.
- `js/core.js`, `js/data.js`, `js/items.js`, `js/combat.js`를 먼저 읽는다. 공용 상태는 `G`(core.js). 다른 모듈은 `G.fx`, `G.audio`, `G.ui`, `G.level` 등으로만 접근하고 서로 직접 import 하지 않는다(예외: core/data/items/combat, 그리고 model.js·fx.js·level.js는 gfx.js를 import 가능, player.js·foes.js는 model.js를 import 가능).
- 매 프레임 도는 코드에서 `new`를 피한다(모듈 스코프 임시 벡터 재사용). 폰에서 60fps가 목표: 화면 전체 드로콜 150 이하, 파티클은 GPU, 재질·지오메트리 공유.
- `node --check` 통과, 자기 테스트 페이지(`test/<모듈>.html`)로 실제 렌더 스크린샷을 **직접 눈으로 보고** 고친 뒤 끝낸다. 도우미: `tools/shot.py`(맨 위 설명 참고). CPU 2코어를 7명이 나눠 쓰니 스크린샷은 작게(폭 400~700), 꼭 필요한 만큼만. 다른 모듈이 아직 없으면 테스트 페이지 안에서 가짜(stub)로 대신한다. 자기 프로세스 외에는 끄지 않는다. 임시 파일은 /tmp/<모듈>/ 아래.
- git 커밋은 하지 않는다. 하위 에이전트를 또 만들지 않는다.

## 좌표·단위
- 미터, y가 위. 바닥은 XZ. 격자 한 칸 `CELL=2`m. 영웅 키 약 1.85m.
- 방향각 `yaw = atan2(dx, dz)`, 앞 = (sin yaw, 0, cos yaw). 앞을 볼 때 **캐릭터의 왼쪽이 +X**.
- 카메라는 아이소메트릭: yaw 45°(`CAM_YAW`), 내려다보는 각 약 50~54°, 즉 카메라가 +x,+z 쪽에 있고 화면 위쪽 = 월드 (-x,-z). 세로폭 FOV 30°, 거리 약 20~42m.
- `dt`는 게임 시간 초(슬로모션·타격정지 반영됨). `G.time` 누적 게임 시간, `G.real` 실제 시간.
- 색은 '#rrggbb'. HDR 강조는 intensity(1~8)로. 블룸 임계값 약 1.0(선형).

## 미술 방향
어둡고 습한 고딕. 바탕은 차갑고 채도 낮은 돌·안개(청회색·이끼·검붉은 천), 빛은 따뜻한 횃불. **스킬 이펙트만 채도 높고 눈부시게** 해서 어둠과 대비. 실루엣이 폰에서도 한눈에 구별되어야 한다. 혈기사=진홍/불씨, 원소술사=푸른별빛(불 주황·얼음 하늘·번개 보라), 칼잡이=청록 그림자. 적의 위험 예고는 항상 붉은색 계열, 영웅 것은 절대 붉은 원 예고로 헷갈리지 않게.

## gfx.js (담당 1)
```js
export function createGfx(canvas) -> gfx   // renderer, scene, camera 생성. G.gfx/G.scene/G.camera는 main이 대입
gfx.scene, gfx.camera, gfx.renderer
gfx.render(dt)                 // 후처리까지. 블룸, ACES풍 톤매핑, 비네트, 색보정, 피격 붉은 테두리, 충격파 왜곡
gfx.resize()                   // 창 크기 변경 시 main이 호출
gfx.follow(x, z, dt, {zoom=1, snap=false})  // 카메라 추적. 세로 화면에서도 가로 약 11m가 보이게 거리 자동. G.shakeAmt로 흔들고 스스로 감쇠
gfx.hero(x, z)                 // 영웅 위치 유니폼(등불 빛, 어둠 반경, 벽 투시) 갱신
gfx.setMood({ambient:'#..', ambientI, sun:'#..', sunI, fog:'#..', dark:[near,far], lamp:'#..', lampI, bloom, exposure, tint:'#..'})  // 지역 분위기. dark: 영웅에게서 이 거리부터 fog색으로 사라짐
gfx.setLightmap(texture, originX, originZ, sizeX, sizeZ)  // level이 구운 조명. 텍셀 = sqrt(선형광/4), RGB. null 가능
gfx.hurt(0..1), gfx.fade(0..1 검정), gfx.gray(0..1 사망 흑백)
gfx.screen(x,y,z, out) -> {x,y,on}         // CSS px 좌표(UI용)
gfx.ground(px, py, out) -> {x,z}           // 화면 px → 바닥(y=0) 좌표
gfx.quality  // 'low'|'mid'|'high', gfx.setQuality(q|'auto'). auto는 실제 프레임 시간을 보고 해상도(0.6~DPR≤2)·그림자를 조절
gfx.warm()   // 재질 미리 컴파일
export function uber({color, rough=.8, metal=0, emissive, ei=0, flat=false, side, transparent, tiled:null|{alb:Texture, nr:Texture, scale, tint}, grime=true, skinned=false, cut=false}) -> MeshStandardMaterial(패치됨)
   // 정점 속성(있을 때): color(vec3 선형), aMat(vec3: 거칠기, 금속, 발광배율). 발광 = 정점색 × aMat.z
   // material.userData.u: { uFlash:vec4(rgb,세기), uTint:vec4, uDis:float 0..1(노이즈로 타며 사라짐, 테두리 불씨색 uDisCol), uGlow:vec3, uRim:vec4, uGhost } — 개체마다 clone 시 유니폼도 독립되어야 함: gfx.js의 `cloneUber(mat)` 사용
   // tiled: UV 없이 월드 좌표로 투영(바닥 xz, 벽은 수평축+y). nr 텍스처: R,G=노멀 xy, B=거칠기. 저주파 노이즈로 웅덩이(거칠기↓)·이끼 얼룩
   // cut=true(벽·키 큰 소품): 카메라와 영웅 사이를 가리면 점묘(dither)로 뚫린다
export const shared = { uTime, uHero, uLM, ... }   // 셰이더 공용 유니폼 {value}
```
조명 구성: 그림자 있는 방향광 1(영웅 주변 약 24m만), 영웅 등불 PointLight 1, fx용 PointLight 3(gfx.fxLights 배열로 노출). 나머지 횃불빛은 전부 라이트맵. 금속이 살도록 어두운 환경맵을 PMREM으로 하나 만들어 약하게.

## fx.js (담당 1)
```js
export function createFx(gfx) -> fx
fx.update(dt); fx.clear()   // 지역 이동 때
fx.spawn({x,y,z, vx,vy,vz, life, size, size1, color, intensity, sprite, grav, drag, add(0..1), rot, spin, stretch, delay, floor})   // GPU 파티클 1개. sprite: 'glow','flame','smoke','streak','flare','shard','ring','drop','feather','rune'
fx.burst(preset, x, y, z, {color, scale=1, dirX, dirZ, n})
```
프리셋(전부 구현): `hit`(불꽃 튐) `blood` `bone` `dust` `spark` `explosion` `fireImpact` `iceBurst` `iceShatter` `lightHit` `shadowPuff` `smokeCloud`(4초쯤 머무는 연막) `slam`(먼지+돌조각) `shield` `perfect` `levelup` `heal` `pickup` `portal` `embers` `souls` `boneRise`(땅에서 솟음) `supernova` `arcane` `swordHit` `coin` `urn`(항아리 파편) `web` `holy`
```js
fx.decal(type, x, z, {size, w, h, yaw, arc, color, intensity, life, delay, fadeIn, y}) -> d   // d.set({x,z,yaw,size,color,progress}), d.kill()
```
바닥 표시 type: `warn`(원형 위험 예고: life 동안 안쪽이 차오르고 끝에 번쩍) `warnCone`(yaw, arc 반각 라디안) `warnLine`(폭 w, 길이 h, yaw 방향으로 뻗음) `warnRing`(안전한 가운데 r=w, 바깥 size) `ring`(퍼지는 충격 고리) `rune`(회전 마법진) `scorch` `blood` `crack`(붉게 달아오른 균열→식음) `frost` `fire`(타는 바닥, life 유지) `smoke` `aimCircle` `aimLine` `aimCone` `range`(조준 표시, life 없이 유지·set으로 이동) `shadow`(원형 그림자) `target`
```js
fx.slash({x,y=1.1,z,yaw,radius,arc=2.2,tilt=0,color,color2,dur=.22,width=1,reverse=false,intensity}) // 초승달 검기, 애니풍으로 화려하게
fx.trail(fnTip(out), fnBase(out), {color, width, life=.18, intensity}) -> t   // 무기 궤적 리본, t.stop()
fx.lightning(from{x,y,z}, to, {color, width=.12, life=.2, jag=.5, branches=1})
fx.beam(x, z, {color, height=6, width=.5, life}) -> b.kill()   // 전리품 빛기둥
fx.shock(x,y,z,{radius,strength,life})   // 화면 굴절 충격파 (gfx 후처리와 연동)
fx.light(x,y,z,{color,intensity,dist,life}) -> l   // 3개 풀, l.set(x,y,z), l.kill(). life 없으면 유지
fx.prop(kind, {color, scale}) -> p   // p.set(x,y,z, yaw=0, pitch=0, roll=0), p.scale(s), p.alpha(a), p.kill()
```
prop kind: `orb`(빛나는 구+후광) `firebolt` `icebolt` `knife` `arrow` `meteor` `sword`(4m 거대한 핏빛 검, 칼끝이 아래) `skull`(불타는 해골) `icespike` `blackhole`(강착원반) `bell`(떨어지는 2.5m 종) `bomb` `wave`(날아가는 검기 초승달) `gravehand`(땅에서 솟는 뼈손) `chain`. 한 번에 각 24개까지.

## model.js (담당 2)
```js
export function createRig(kind, {scale=1, seed, tint, weaponGlow, elite}) -> rig
```
kind: 영웅 `knight mage rogue`, 적 `zombie skel archer hound cultist bloater wraith brute digger ringer`, NPC `nun smith boy`.
rig 하나 = SkinnedMesh 1~2개(정점색+aMat, 지오메트리는 kind별 공유·캐시, 재질은 cloneUber). 뼈 행렬을 월드로 직접 쓰는 방식 권장(boneInverse 단순화, bindMode 'detached', frustumCulled=false 후 직접 visible 관리).
```js
rig.object                    // scene.add는 createRig가 하지 않는다. 쓰는 쪽이 G.scene.add(rig.object)
rig.update(dt, {x, z, y=0, yaw, vx=0, vz=0, look=null})  // 이동 방향과 몸 방향이 달라도(뒷걸음·옆걸음) 발이 맞게
rig.play(clip, {dur, loop=false, hold=false})   // dur에 맞춰 늘고 줄음. 끝나면 이동 모션으로 자연 복귀
rig.stop(); rig.clip; rig.clipT(0..1)
rig.flash(color, k=1)         // 피격 번쩍, 스스로 감쇠
rig.tint(color|null, k)       // 상태이상 색(얼음 등), rig.freeze(bool) 자세 고정
rig.dissolve(k 0..1, color)   // 타서 사라짐
rig.glow(color|null, k)       // 무기 발광(등급색), rig.aura(color|null) 정예 테두리빛(rim)
rig.alpha(a)                  // 은신·망령 반투명
rig.tip(out), rig.base(out)   // 오른손 무기 날 끝/시작 월드좌표. rig.tip2/base2는 왼손(칼잡이)
rig.hand(out, 'R'|'L'), rig.head(out)
rig.afterimage(color, life)   // 현재 자세 그대로 빛나는 잔상(풀 8개, 스스로 사라짐: rig 모듈의 updateGhosts(dt)를 main이 호출)
rig.die(dirX, dirZ, force)    // 쓰러지는 모션 시작(그 방향으로). rig.deadT 증가
rig.height; rig.dispose()
export function updateGhosts(dt); export function preload(kinds)
```
**성능 약속.** 조각 모델의 메시에는 `lodMesh()`(meshpack.js)가 걸려 있어 화면 크기에 맞는 단계와 그림자 전용 단계를 스스로 고른다. 같은 지오메트리로 새 메시를 만들면 반드시 `lodMesh`를 걸 것(안 그러면 마지막에 그린 단계가 그대로 쓰인다). 싸움 중에 처음 나타나는 재질은 `G.spare.push(() => 메시|null)`로 등록해 두면 구역에 들어갈 때 `gfx.warm()`이 미리 컴파일한다. 텍스처는 `js/tex.js`의 `loadTex`로 읽는다.
**팔·다리는 2본 IK + 관절 한계로 풀어 절대 꺾이거나 뒤집히지 않게.** (참고 구현: /home/claude/anchor/src/rig.ts — 검증된 IK/orient 코드) 공격 모션은 '손 위치 + 칼날 방향 + 몸통 비틀림/숙임 + 골반 + 발 내딛기' 키프레임을 부드럽게 보간해 만든다. 준비→타격(빠르게)→여운의 강약이 뚜렷해야 한다.
클립과 타격 시점(clip 진행률. player/foes가 이 숫자로 판정하니 모션도 정확히 맞출 것):
- knight: `atk1`.38 오른→왼 베기 `atk2`.38 왼→오른 `atk3`.5 머리 위로 들어 내려찍기 `dash`(0~1 내내 칼을 앞으로 뻗은 돌진) `spin`(loop, 1바퀴=1주기, 두 팔로 칼을 수평으로) `leap`.72 도약 후 내려찍기(몸 y는 update의 y로 들어옴) `ult`.45 칼을 땅에 꽂고 외침 `dodge` 구르기 `hurt`
- mage: `atk1`.35 `atk2`.35 `atk3`.42 지팡이 휘둘러 발사 `castUp`.45 지팡이를 하늘로 `castFwd`.38 손을 앞으로 뻗음 `nova`.4 지팡이로 땅을 찍음 `channel`(loop) 떠오르며 두 팔 벌림 `dodge` `hurt`
- rogue: `atk1`.35 `atk2`.35 `atk3`.35 `atk4`.45 좌우 교차, 마지막 X자 `throw`.4 `stab`.3 `toss`.42 `rush`(짧은 돌진베기) `dodge` 공중제비 `hurt`
- 사람형 적 공통: `atk`.5(준비 자세가 길고 또렷) `atk2`.5 `cast`.6 `shoot`.7(archer 활 당김) `rise`(땅에서 기어나옴, 0→1) `hurt` `stun`(loop) `roar`.4
- hound: `atk`.55(웅크렸다 도약 물기) `hurt` `rise`. bloater: `atk`(부풀며 떨다가 끝에 폭발) 추가
- digger: `atk`.55 삽 휩쓸기 `slam`.6 내려찍기 `dig`.5 흙 퍼 던지기 `summon`.5 `roar`.4 `stagger`(loop, 무릎 꿇음)
- ringer: `atk`.55 망치 휩쓸기 `slam`.6 내려찍기 `toll`.55 등에 진 심장이 크게 뜀 `charge`(loop 돌진) `summon`.5 `roar`.4 `stagger`(loop) `rise`
- npc: `talk`(loop), smith `hammer`(loop)

## level.js (담당 3)
```js
export async function buildLevel(areaId, {seed, diff}) -> level   // AREAS[areaId].theme대로. gfx.setMood/setLightmap도 호출
level.group; level.W, level.H, level.ox, level.oz   // 격자 크기와 (0,0)칸의 월드 원점
level.floor(cx, cz) -> bool; level.start {x,z,yaw}; level.exit {x,z}|null
level.packs = [{id, x, z, r, room, kind:'normal'|'elite'|'brute'|'seal'|'boss'|'ambush'}]   // 적을 놓을 자리. 개수는 AREAS의 packs/elites/brutes/seals/boss에 맞게, 시작점에서 13m 이상
level.things = [thing]        // 상호작용 물체
   thing: {type:'chest'|'bigchest'|'urn'|'shrine'|'seal'|'exit'|'gate'|'waystone'|'anvil'|'npc'|'bell', id, x, z, r, y, used:false, npc:'nun'.., label:'한국어 이름'}
   thing.open()/break()/light()/ring()   // 모습 변화만(뚜껑 열림, 깨짐, 불 켜짐, 심장 박동). 보상·진행은 main 담당
   exit는 처음에 잠긴 모습, thing.unlock()으로 문이 열리고 빛남
level.move(ent, dx, dz, r)    // ent.x/z를 벽·소품에 미끄러지게 이동. 빠른 이동도 뚫지 않게 나눠서. 막혔으면 true
level.blocked(x, z, r) -> bool; level.los(x0,z0,x1,z1) -> bool; level.clamp(x,z, fromX,fromZ, r) -> {x,z} 벽 앞까지 자른 지점
level.near(x, z, rMin, rMax) -> {x,z}  // 갈 수 있는 임의 지점
level.updateFlow(x, z); level.flow(x, z, out{x,z})   // 영웅에게 가는 길 방향(정규화). 벽 모서리에 안 끼게
level.update(dt)              // 불꽃 일렁임, 안개, 떠다니는 먼지, 물방울 등 (G.fx 사용, 영웅 근처만)
level.map(ctx, w, h, {x, z, yaw, scale, full})   // 미니맵 그리기(지나온 곳만 드러남, 벽선은 은은한 금빛 선. 아이소 회전 45°). things의 상자·출구·봉인 표시
level.reveal(x, z, r)
level.dispose()
```
구성: 방 7~11개를 폭 2~3칸 통로로 이은 무작위 배치. 시작→중요 지점→끝 방의 뚜렷한 흐름 + 상자가 있는 곁방. 방마다 성격이 다르게(제단, 관 줄지은 방, 무너진 회랑, 감옥, 도서관, 우물…). 방은 전투할 만큼 넓게(5~8칸), 기둥 등 엄폐물은 몇 개만. **화면 위쪽(-x,-z쪽) 벽은 높고(3.4m), 카메라 쪽(+x,+z쪽) 벽은 낮은 난간(약 0.9m)** 으로 해서 시야를 안 가림. belfry는 지름 약 26m 원형 보스 방 하나(가운데 천장에 사슬로 걸린 거대한 종은 벽쪽에, 바닥엔 큰 종 문양)와 짧은 진입로. camp는 작은 야외(모닥불, 천막, 수레, NPC 자리 3곳 `things npc`, 모루 anvil, 출구 북쪽 문 exit, waystone).
충돌: 벽 + 단단한 소품 원. 항아리(urn)는 지역당 25~40개, 충돌 있음, 깨지면 사라짐.
라이트맵: 1칸당 4텍셀, 횃불·화로·촛불·마법불빛마다 벽에 막히는 빛을 CPU로 구움(그림자 지게). 지역마다 빛 색이 다르게. 광원 자리에는 불꽃 파티클(파티클은 영웅 14m 안쪽만).
드로콜: 바닥 1, 벽 종류별 InstancedMesh, 소품 종류별 InstancedMesh.
텍스처: `tex/<theme>_floor_a.jpg`(알베도) `tex/<theme>_floor_nr.jpg`(노멀xy+거칠기) `tex/<theme>_wall_a.jpg` `tex/<theme>_wall_nr.jpg`, theme = grave|abbey|crypt|belfry|camp. 1024², 8m 반복, 이음새 없음(담당 7이 제작. 없을 때는 단색 대체). `tex/noise.png`(RGBA 256² 반복 노이즈), `tex/sprites.png`(담당 1이 직접 제작).

## ui.js + input.js + index.html + style.css (담당 4)
index.html: importmap과 modulepreload는 `tools/preload.py`가 쓴다(손으로 고치지 말 것), `<canvas id="c">`, `<div id="ui">`, `<script type="module" src="js/main.js">`. title, viewport(확대 금지, viewport-fit=cover + safe-area), `<meta name="claude:search">`(2~4문장 설명) 포함. 첫 화면 글자는 three.js 로딩 전에 보이게. 로딩 진행률.
```js
export function createInput(canvas) -> input
input.move {x,z}        // 월드 방향, 길이 0..1 (카메라 45° 변환 끝난 값)
input.attack            // 기본공격 버튼 누르는 중
input.attackAim         // null 또는 yaw(공격 버튼을 끌거나 PC 마우스 방향)
input.queue             // [{type:'skill', slot:1..4, aim:null|{yaw, k:0..1}} | {type:'down', slot} | {type:'up', slot} | {type:'dodge'} | {type:'potion'} | {type:'use'}]  player/main이 매 프레임 비운다
input.aiming            // 스킬 버튼을 끄는 중이면 {slot, yaw, k, cancel:bool} 아니면 null
input.enabled           // false면 전부 0
input.vibrate(ms)
```
터치: 왼쪽 절반 아무데나 = 떠다니는 조이스틱. 오른쪽 아래 = 큰 공격 버튼 + 호 모양 스킬 3 + 궁극기 + 회피 + 물약. **스킬 버튼 탭 = 자동 조준(aim:null), 누른 채 끌기 = 방향·거리 조준 후 떼면 발동, 취소 영역으로 끌면 취소.** hold 스킬은 누르면 down, 떼면 up. 멀티터치 완벽 지원(이동하며 조준). PC: WASD 이동, 마우스 조준, 좌클릭 공격, 1~4(또는 Q/E/R/F) 스킬(마우스 지점 조준), Space 회피, C 물약, G 상호작용, I 가방, M 지도, Esc 메뉴.
```js
export function createUI(root) -> ui
ui.loading(k 0..1, text)
ui.title({hasSave, saveInfo}) -> Promise<'new'|'continue'>
ui.classSelect(onPreview(cls)) -> Promise<cls>    // 뒤의 3D 캔버스에 캐릭터가 보인다. 화면 아래쪽 정보판, 좌우로 직업 전환, 스킬 4개 아이콘과 설명, 난이도 별
ui.showHud(bool); ui.update(dt)   // G.hero를 읽어 체력/자원/경험치/쿨다운/물약/버프/콤보/미니맵/보스바 갱신(DOM은 바뀐 것만)
ui.number(x,y,z,text,kind,color)  // kind: hit crit dot hurt heal gold info. DOM 또는 2D캔버스 오버레이로 40개까지 가볍게. 치명타는 크고 튀게
ui.banner(title, sub); ui.toast(text, color); ui.objective(text)
ui.boss(foe|null)                 // foe.hp/maxHp/name/title, 페이즈 눈금
ui.dialog([[who, text]...]) -> Promise   // 화자 이름은 NPC/FOES에서. 탭으로 넘김, 게임은 main이 멈춤
ui.talents(offer3) -> Promise<talent>    // 레벨업 카드 3장
ui.inventory()                    // 토글. 장비 5칸, 가방 24칸, 비교(초록▲ 빨강▼ 숫자), 착용/판매/한꺼번에 판매(일반·마법), 능력치, 익힌 특성. 동작은 G.emit('equip',item) 'sell',item 'sellAll' 으로 알리고 main이 처리 후 ui.refresh()
ui.smith() ; ui.map() ; ui.settings() ; ui.waystone(areas) -> Promise<areaId|null>
ui.prompt(text|null)              // '문 열기' 같은 상호작용 버튼(누르면 queue에 use)
ui.loot(list)                     // [{x,y,z,name,color}] 바닥 아이템 이름표(가까운 것 10개)
ui.death({by, gold}) -> Promise<'retry'>; ui.ending(lines, stats) -> Promise; ui.refresh(); ui.blocking (메뉴 열림 여부)
```
hero 필드(읽기 전용): cls level xp xpNeed hp stats.maxHp shield res maxRes gold potions potionMax souls{} equip[2] comboT5 comboSlot cds[7] cdMax[7] charges[7](5·6은 흡수한 힘, SOULS.md) dodgeN dodgeMax dodgeCd buff{insight,resonance} combo comboT gear{} bag[] talents{} dead. 스킬 아이콘은 data.js의 icon 이름마다 **직접 그린 인라인 SVG**(15종 + 회피/물약/가방/지도/설정). 아이템 칸 아이콘도 SVG 5종.

## player.js (담당 5)
```js
export function createHero(cls, save) -> hero    // 위 필드 + x z yaw vx vz r:.4 inv(무적 남은초) dodgeAge perfectWin perfectUsed stealth(남은초) dr slowT kills onHurt onDeath rig
hero.update(dt)   // G.input 읽고 이동·공격·스킬·회피·물약·버프·쿨다운·자원·조준 표시·모션·이펙트·소리 전부
hero.place(x,z,yaw); hero.revive(); hero.dispose(); hero.refresh()  // 장비·특성 바뀐 뒤 능력치 재계산, 무기 발광색
```
피해는 반드시 combat.js의 hurtFoe/foesIn*/addStatus를 쓴다. 스킬 수치는 data.js, 특성은 talentRank(h,id).

## foes.js (담당 6)
```js
export function spawnFoe(type, x, z, {level=1, elite=[], pack=null, asleep=true, rise=false}) -> foe  // G.foes에 추가, scene에 rig 추가
export function updateFoes(dt); export function clearFoes()
foe: {type,name,title,x,z,yaw,r,h,mass,hp,maxHp,level,elite,boss,phase,vx,vz,st:{},dead,awake,hidden,invuln,shield,slowK,disabled,pack,rig, onHurt(n,o,crit), kill(o,crit), wake()}
```
combat.tickStatus(foe,dt)를 매 프레임 호출. 영웅 피해는 combat.hurtHero. 보스는 G.emit('bossPhase',foe)로 단계 변화를 알림. 보스가 부하를 부를 때는 spawnFoe(..., {rise:true, asleep:false}).

## audio.js + snd/ + tex/ (담당 7)
```js
export function createAudio() -> audio
audio.unlock()  // 첫 터치에서 main이 호출(그 전에는 조용히 무시)
audio.load(onProgress) ; audio.play(name, {x, z, vol=1, rate=1, vary=.06})  // x,z 있으면 G.hero 기준 거리 감쇠·좌우. 같은 소리 폭주 방지(40ms 내 중복 무시, 동시 24)
audio.music('camp'|'dark'|'battle'|'boss'|'title'|null, fade=1.5) ; audio.loop(name) -> {vol(v), stop()}  // 회오리·불타기 등
audio.set({music:0..1, sfx:0..1}); audio.muffle(bool)  // 간파 슬로모션·사망 때 로우패스
```
효과음 이름(전부): swing swing2 heavy hit hit2 hitHeavy hitBone crit slam dash whirl(loop) leap sword boltFire boltIce boltLight fire(loop) meteorFall boom zap thunder nova shatter freeze blackhole supernova knife shadow stab smoke dodge blink perfect hurt lowhp(loop) die foeDie foeDie2 growl howl skelRise bow arrowHit castDark orbHit bloat burst wail bruteRoar chain clang heart whisper devour ashburn demonRise bossRoar bossDie dig urn chest coin item legend equip potion levelup click open close portal gate seal shrine step questDone hammer

# 추가 직업 3종 (gunner 마탄사수, witch 뼈무녀, lancer 월식창)
수치·스킬·특성은 `js/data.js`에 확정. 모두 여성. 직업마다 **조각+모션 담당**과 **스킬 담당**이 동시에 작업하니 아래 약속을 정확히 지킨다.
- 조각+모션 담당 파일: `sculpt/<kind>.cpp`, `js/model-<kind>.js`(`export const <kind> = { height, reach, glow, glowK, D, cloth, clips, build, ... }`, 형식은 js/model-hero.js의 직업과 같다. 순환 import 금지: model-geo/parts/rig만 import). `build()`는 조각 파일을 못 읽었을 때의 예비이므로 단순해도 된다.
- 스킬 담당 파일: `js/player-<kind>.js`(`export const <kind> = {...}`, 형식은 js/player-rogue.js 끝), `js/ui-icons-<kind>.js`(`export const icons = { 이름: '<path .../>' }`, viewBox 64, 기존 ui-icons.js의 그림체. 스킬 icon 5개 + `weapon_<kind>`).
- 공통: rig.tip = 무기 끝(gunner는 총구, witch는 낫/홀 끝, lancer는 창날 끝), rig.base = 날 시작. 모두 오른손 무기뼈(wR). 두 손 잡기는 g2 채널.
클립(진행률 = 타격/발사 순간):
- gunner: `atk1`.3 `atk2`.3 연발(짧은 반동, 번갈아) `pierce`.45 어깨에 견착해 무겁게 한 발, 큰 반동 `plant`.45 몸을 낮춰 덫을 던져 놓기 `blast`.3 허리 높이에서 쏘며 뒤로 뛰기(하체 공중) `spinfire`(loop, 제자리에서 돌며 난사, 1바퀴=1주기) `ult`.5 석궁을 하늘로 들어 장전 `dodge` 옆/앞 구르기 `hurt`
- witch: `atk1`.35 `atk2`.35 `atk3`.42 `raise`.5 두 팔로 끌어올리기 `spear`.4 앞으로 내던지기 `grasp`.4 목표를 향해 움켜쥐기 `ult`.5 낫/홀로 땅을 찢기 `channel`(loop) 떠오르며 두 팔 벌림 `dodge` 미끄러지듯 흩어지기 `hurt`
- lancer: `atk1`.38 `atk2`.38 `atk3`.38 `atk4`.45(회전 마무리) `thrust1`.35 `thrust2`.35 `thrust3`.4 `parry`(hold 자세, .12부터 자세 완성) `counter`.25 크게 휘둘러 베기 `vault`.7 뛰어올라 내리꽂기(몸 y는 update의 y) `ult`.5 창을 하늘로 `spin`(loop) `dodge` 옆돌기/회전 스텝 `hurt`
- 받아치기: 스킬 담당이 `h.parry`(남은 초)를 두면 combat.hurtHero가 피해 대신 `h.onParry(o)`를 부른다(o.x,o.z 공격 위치). 매 프레임 감소는 kit.tick에서.
- 시체: combat.js의 `corpses`, `corpsesIn(x,z,r)`(쓴 것은 used=true). 적의 눈을 끄는 유인물은 `G.lure = {x, z, until}`.
- 상태 `addStatus(f,'hunted',4)`: 받는 피해 +20%.
