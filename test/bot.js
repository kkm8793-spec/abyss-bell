// 자동 플레이어: 실제 입력(이동/버튼)만으로 챕터를 진행한다. autoplay.py가 주입한다.
let AREAS_ = {}; import('./js/data.js').then(m => { AREAS_ = m.AREAS; });
window.Bot = (() => {
  let path = [], goal = null, repath = 0, dodgeCd = 0, stuck = 0, lx = 0, lz = 0, fk = 0; const fl = { x: 0, z: 0 };
  const C = 2, log = [], stat = { hurt: {}, areas: {}, dodges: 0, perfect: 0, deaths: 0, maxFoes: 0, errors: [] };
  function route(x0, z0, x1, z1) {
    const L = G.level, W = L.W, H = L.H, cx = x => Math.floor((x - L.ox) / C), cz = z => Math.floor((z - L.oz) / C), s = cx(x0) + cz(z0) * W, e = cx(x1) + cz(z1) * W;
    const prev = new Int32Array(W * H).fill(-1), q = [s]; prev[s] = s; let best = s, bd = 1e9; const ex = cx(x1), ez = cz(z1);
    for (let i = 0; i < q.length; i++) { const c = q[i], x = c % W, z = (c / W) | 0, d = Math.hypot(x - ex, z - ez); if (d < bd) { bd = d; best = c; } if (c === e) break; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = x + dx, nz = z + dz, n = nx + nz * W; if (nx < 0 || nz < 0 || nx >= W || nz >= H || prev[n] >= 0 || !L.floor(nx, nz)) continue; if (dx && dz && (!L.floor(x, nz) || !L.floor(nx, z))) continue; prev[n] = c; q.push(n); } }
    const out = []; let c = prev[e] >= 0 ? e : best; while (c !== s) { out.unshift([L.ox + (c % W + .5) * C, L.oz + (((c / W) | 0) + .5) * C]); c = prev[c]; } return out;
  }
  const seen = new Set();
  function pickGoal() {
    const L = G.level, h = G.hero, A = G.area, th = L.things;
    const it = (G.drops || []).filter(d => d.kind === 'item' && Math.hypot(d.x - h.x, d.z - h.z) < 16 && h.bag.length < 20).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]; if (it) return { x: it.x, z: it.z, r: .3 };
    if (zone.trial) return { x: zone.trial.t.x + 1.5, z: zone.trial.t.z + 1.5, r: 2.5 }; /* 시련 중에는 제단 곁을 지킨다 */ const ad = window.WATCH && th.find(t => t.type === 'adchest' && !t.used && !t.skip); if (ad) return ad; /* 광고 상자(balance.py의 ads) */
    const altar = th.find(t => t.type === 'shrine' && !t.used && !t.spent && !t.skip); if (zone.exitOpen && altar && !window.NOALTAR) return altar; if (zone.exitOpen) { const e = th.find(t => t.type === 'exit'); if (e) return e; }
    const loot = th.filter(t => !t.used && ['chest', 'bigchest', 'shrine'].includes(t.type) && !((window.NOALTAR || t.spent) && t.type === 'shrine') && Math.hypot(t.x - h.x, t.z - h.z) < 14)[0]; if (loot && !loot.skip) return loot;
    const seal = th.filter(t => t.type === 'seal' && !t.used).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]; if (seal) return seal;
    if (zone.id === 'tower') return zone.exitOpen ? th.find(t => t.type === 'exit') : { x: 0, z: 0, r: 3 };
    if (AREAS_[zone.id]?.mid && !zone.midDown && zone.foe && !L.packs.some(q => q.kind !== 'mid' && !zone.seen.has(q.id))) return zone.foe;
    const packs = L.packs.filter(p => !zone.seen.has(p.id) || p.kind === 'boss').filter(p => p.kind !== 'boss' || !L.packs.some(q => q.kind !== 'boss' && !zone.seen.has(q.id))).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    if (goal && packs.includes(goal)) return goal; /* 정한 무리는 만날 때까지 바꾸지 않는다. 직선 거리로 매번 고르면 두 무리 사이를 오간다 */
    if (packs[0]) return packs[0]; return th.find(t => t.type === 'exit') || L.packs[0];
  }
  function tick(dt) {
    const h = G.hero, I = G.input; if (G.mode !== 'play' || h.dead) { I.move.x = I.move.z = 0; I.attack = false; return; }
    dodgeCd -= dt; repath -= dt; const foes = G.foes.filter(f => !f.dead && !f.hidden && !f.prop && (f.awake || Math.hypot(f.x - h.x, f.z - h.z) < 9 && !f.boss)), near = foes.map(f => [Math.hypot(f.x - h.x, f.z - h.z) - f.r, f]).sort((a, b) => a[0] - b[0]); stat.maxFoes = Math.max(stat.maxFoes, foes.length);
    const ranged = ['mage', 'gunner', 'witch'].includes(h.cls), want = ranged ? 6 : 1.4; I.attack = false; let mx = 0, mz = 0;
    const [d, f] = near[0] || [99];
    if (f && d < 13 && G.level.los(h.x, h.z, f.x, f.z)) {
      const ux = (f.x - h.x) / (d + f.r || 1), uz = (f.z - h.z) / (d + f.r || 1); if (d > want) { mx = ux; mz = uz; } else if (ranged && d < 3.5) { mx = -ux; mz = -uz; } if (d < (ranged ? 10 : 2.4)) I.attack = true;
      // 직업별 싸움법(test/tactics-*.js)이 있으면 움직임, 공격, 기술을 거기에 맡긴다. 피하기와 물약은 아래에서 모두 같다
      const T = window.TACTIC?.[h.cls]; if (T) { const o = T({ h, I, f, d, near, foes, ux, uz, dt, warned: !!window.warned, skilled: !!window.SKILLED }); mx = o.x; mz = o.z; I.attack = !!o.attack; } else {
      if (d < 7) for (const s of [4, 3, 1, 2]) { if (h.cds[s] > 0) { continue; } if (s === 4 && !(f.boss || f.elite?.length || near.filter(n => n[0] < 7).length > 3)) continue; if (Math.random() < dt * 4) { const C2 = window.SK?.[h.cls]?.[s]; if (C2?.hold) { I.queue.push({ type: 'down', slot: s }); const q = s; setTimeout(() => I.queue.push({ type: 'up', slot: q }), 60); } else I.queue.push({ type: 'skill', slot: s, aim: null }); break; } }
      if (d < 7 && h.equip) for (const s of [5, 6]) if (h.equip[s - 5] && h.cds[s] <= 0 && (h.comboSlot === s || near.filter(n => n[0] < 6).length > 2 || f.boss) && Math.random() < dt * 4) { I.queue.push({ type: 'skill', slot: s, aim: null }); break; }
      if (h.cls === 'lancer' && window.warned && h.cds[2] <= 0 && d < 5 && Math.random() < dt * 5) I.queue.push({ type: 'skill', slot: 2, aim: null });
      }
      // 예고를 보고 절반쯤은 피한다
      if (dodgeCd < 0 && window.warned && Math.random() < dt * (window.SKILLED ? 9 : 2.5)) { I.queue.push({ type: 'dodge' }); const s = Math.random() < .5 ? 1 : -1; mx = -uz * s; mz = ux * s; dodgeCd = .8; stat.dodges++; }
    } else {
      if (!goal || goal.used || repath < 0) { goal = pickGoal(); repath = 1.2; } if (goal && (fk = (fk + 1) % 3) === 0) { G.level.updateFlow(goal.x, goal.z); G.level.flow(h.x, h.z, fl, .42); G.level.updateFlow(h.x, h.z); }
      if (goal) { mx = fl.x; mz = fl.z; if (Math.hypot(goal.x - h.x, goal.z - h.z) < 2) { mx = goal.x - h.x; mz = goal.z - h.z; } }
      if (goal && Math.hypot(goal.x - h.x, goal.z - h.z) < (goal.r || .6) + 1.4) { if (goal.type === 'seal') { I.attack = true; mx = goal.x - h.x; mz = goal.z - h.z; } else if (goal.type) I.queue.push({ type: 'use' }); }
      stuck = Math.hypot(h.x - lx, h.z - lz) < .02 ? stuck + dt : 0; if (stuck > 1.2) { const a = Math.random() * 6.28; mx = Math.sin(a); mz = Math.cos(a); I.attack = true; if (stuck > 1.8) { stuck = 0; repath = -1; } if (Math.random() < .1) I.queue.push({ type: 'dodge' }); if (goal?.type && goal.type !== 'exit') goal.tries = (goal.tries || 0) + 1, goal.tries > 6 && (goal.skip = true); }
    }
    lx = h.x; lz = h.z; const l = Math.hypot(mx, mz); I.move.x = l ? mx / l : 0; I.move.z = l ? mz / l : 0; if (h.hp < h.stats.maxHp * .45 && h.potions > 0 && Math.random() < dt * 3) I.queue.push({ type: 'potion' });
    // 장비: 더 센 것으로 갈아입기
    for (const it of [...h.bag]) if (window.POWER(it) > window.POWER(h.gear[it.slot])) G.emit('equip', it); if (h.bag.length > 18) G.emit('sellAll'); if (h.bag.length > 21) for (const it of h.bag.slice(0, 6)) G.emit('sell', it);
  }
  return { tick, stat, log, pickGoal, get goal() { return goal; } };
})();
