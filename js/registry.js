// 장마다 더해진 적과 보스를 기존 표에 얹는다. 아직 안 만든 것은 비슷한 것으로 대신한다
import { tr } from './lang.js';
import { BOSS } from './foes-boss.js';
import { AI } from './foes-ai.js';
import { CH1 } from './bosses-ch1.js';
import { CH2 } from './bosses-ch2.js';
import { CH2L } from './bosses-ch2lord.js';
import { CH3 } from './bosses-ch3.js';
import { AI2 } from './foes-ch2.js';
Object.assign(BOSS, CH1, CH2, CH2L, CH3); Object.assign(AI, AI2);
for (const [k, v] of Object.entries({ prior: 'digger', embalm: 'digger', lamp: 'digger', bather: 'digger', sleep: 'digger', warden: 'digger', echo: 'digger', self: 'digger' })) BOSS[k] ??= BOSS[v];
AI.sleeper ??= AI.zombie; AI.lampman ??= AI.cultist;
// 단계가 바뀔 때 화면에 뜨는 한 줄
const SAY = { prior: ['', '', tr('묶여 있던 사람들이 일어선다')], embalm: ['', '', tr('등에 진 통이 끓기 시작한다')], lamp: ['', '', tr('도로테가 등을 더 빨리 끈다')], bather: ['', '', tr('물이 끓어 넘친다')], warden: ['', '', tr('잠가 둔 문이 하나 열렸다')], echo: ['', '', tr('망치질이 빨라진다')], self: ['', '', tr('저쪽이 먼저 움직이기 시작한다'), tr('누가 누구를 따라 하는지 알 수 없다')] };
for (const k in SAY) if (BOSS[k]) BOSS[k].say ??= SAY[k];
