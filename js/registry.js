// 장마다 더해진 적과 보스를 기존 표에 얹는다. 아직 안 만든 것은 비슷한 것으로 대신한다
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
