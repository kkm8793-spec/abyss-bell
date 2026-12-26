# English localization guide

The Korean text in the code is the source. Translations live in `lang/en/*.json` as `{ "Korean source": "English" }`. Keys must match the source exactly (spaces included). `node tools/lang.mjs left en` lists what is still missing; `node tools/lang.mjs` builds `js/text-en.js` and reports errors.

Placeholders: `{0}` value. `{0#}` ordinal (1st, 2nd). `{0|enemy|enemies}` picks the word by count and does not print the number: `"{0} {0|enemy|enemies} left"`. Placeholders may be reordered or dropped.

## What the game is
Title: **Devour the Devil**. Demons get up again the morning after you kill them. They only stay down if a living person takes them into their own body. Six heroes each carry one demon, and all their skills are that demon's power. The demon talks to them, and after each chapter it is a little harder to tell who is speaking.

The Korean is plain, dry and specific: short sentences, domestic details (shoes, doors, tea, blankets), menace and tenderness said sideways. The English must read as if written in English by a good novelist: concrete nouns, short sentences, dry humour, no fantasy bombast, no exclamation marks unless the speaker would really shout. Do not explain a joke or an implication the Korean leaves unsaid. Do not translate word for word; keep the meaning, the beat and the length. US spelling.

Audience is 13+ (PEGI 12): no swearing, no gore wording. "Blood" is fine.

Never use in the text (the title is the one exception, chosen by the owner): vessel, bell, swallow, devour, chosen one, darkness consumes, destiny.
The central verb is **absorb** in rules and buttons. In dialogue "take in / take him in" is welcome, because the demons talk like lodgers in a shared house.

## Voices
- Karmuk (knight): blunt old fighter. Clipped. Talks only about fighting. Never praises directly.
- Belzora (mage): courteous scholar, complete sentences, passive-aggressive helpfulness ("I've corrected it for you").
- Niska (rogue): playful petty thief. Casual, quick, teasing.
- Zamiel (gunner): smooth broker. Contracts, deposits, receipts. Warm and untrustworthy.
- Urna (witch): grandmotherly, tender, unsettling. "dear", "child" sparingly.
- Selkar (lancer): cold master giving orders. Very short.
- Barnak (lord): sleepy lodger looking over a room.
- Sister Elise: tired, kind, practical. Morvan: huge, gentle, embarrassed. Bram: measures everything. Ian: blind boy, listens.

## Names
Classes: 혈기사 Blood Knight · 원소술사 Elementalist · 그림자 칼잡이 Shadowblade · 마탄사수 Hexshot · 뼈무녀 Bone Witch · 월식창 Eclipse Lancer
Resources: 분노 Rage · 마나 Mana · 기력 Energy · 화약 Powder · 영혼 Souls · 월광 Moonlight
Demons: 카르무크 Karmuk · 벨조라 Belzora · 니스카 Niska · 자미엘 Zamiel · 우르나 Urna · 셀카르 Selkar · 바르낙 Barnak · 누메아 Numea
People: 엘리즈 (수녀) (Sister) Elise · 브람 Bram · 이안 Ian · 모르반 Morvan · 그롬 Grom · 베른 Abbot Verne · 오스카 Oskar · 도로테 Dorothea · 구스타프 Gustav
Boss names: 묘지기 그롬 Grom the Gravedigger · 거인 모르반 Morvan the Giant · 수도원장 베른 Abbot Verne · 염습사 오스카 Oskar the Embalmer · 야경꾼 도로테 Dorothea the Night Watch · 때밀이 구스타프 Gustav the Bathman · 잠의 군주 누메아 Numea, Lord of Sleep · 문지기 The Doorkeeper · 기억 속의 모르반 Morvan, Remembered · 나 Me
Places: 순례자 야영지 Pilgrims' Camp · 안개 묘지 The Misty Graveyard · 가라앉은 수도원 The Sunken Abbey · 숨죽인 납골당 The Hushed Crypt · 거꾸로 선 탑 The Inverted Tower · 불 꺼진 거리 The Unlit Street · 물 고인 목욕탕 The Flooded Baths · 군주의 침실 The Lord's Bedchamber · 기억하는 묘지 The Graveyard Remembers · 엘리즈의 집 Elise's House · 내 방 My Room · 무한의 탑 The Endless Tower
Chapters: 제1장 Chapter 1, The Sunken Abbey · 제2장 Chapter 2, The City Asleep · 제3장 Chapter 3, The Thing With My Face
Rarity: 일반 Common · 마법 Magic · 희귀 Rare · 전설 Legendary. Difficulty: 보통 Normal · 악몽 Nightmare · 지옥 Hell
Terms: 흡수한 힘 absorbed powers · 단계 rank (of a power) · 은총 blessing (tower) · 특성 talent · 타락 corruption · 골드/금 gold · 물약 potion · 회피 dodge · 재사용 대기시간 cooldown · 치명타 critical hit · 정예 elite · 봉인의 촛대 Seal Candles · 지도석 Mapstone · 무리 pack · 층 floor

## Length
It is played on phones 320–430 px wide. Buttons up to about 20 characters, skill and item names up to 20, floating combat words up to 16, tabs up to 9, toasts and hints up to 70, skill descriptions no longer than the Korean looks (aim for 90–140 characters, two short sentences). Numbers and rules in descriptions must be exact: same values, same conditions.
Sentence case everywhere except names. No ALL CAPS. No em dashes; use a period or comma. No "·" chains: write "Greatsword, melee, heavy".
