// 원거리 직업 셋(원소술사·마탄사수·뼈무녀)의 싸움법. 보통 솜씨의 사람이 직업 설명대로 쓰는 만큼만 한다.
// bot.js가 싸우는 동안 부른다. 피하기·물약·장비는 bot.js가 모든 직업에 똑같이 한다. 자리 잡기, 누르는 늦기, 흡수한 힘 쓰기는 셋이 같은 함수를 쓴다.
// 셋 중에 누르고 있는(hold) 기술은 없다. 조준은 모두 aim:null(폰에서 톡 눌렀을 때의 자동 조준).
(() => {
  /** 이보다 멀면 다가가고, 이보다 가까우면 물러난다(적 반지름을 뺀 거리). 세 직업이 같다 */
  const FAR = 7, BACK = 4.5, SHOOT = 10, RICH = 70;
  /** 제자리에서 터지는 힘과 그 반지름. 나머지는 조준하는 힘 */
  const SELF = { ringer: 5.5, sleep: 7.5, prior: 3.2, warden: 4 };
  let bodies = []; import('./js/combat.js').then(m => { bodies = m.corpses; });
  const big = f => !!(f.boss || f.elite?.length || f.type === 'brute'), lord = f => !!(f.boss || f.elite?.length);
  const count = (c, r) => { let n = 0; for (const [d] of c.near) if (d < r) n++; return n; };
  /** 한 적 둘레 r 안에 모인 적 수의 최댓값 */
  const crowd = (c, r, far) => { let best = 0; for (const [d, a] of c.near) { if (d > far) break; let n = 0; for (const [, b] of c.near) if (Math.hypot(a.x - b.x, a.z - b.z) < r + b.r) n++; if (n > best) best = n; } return best; };
  /** 한 줄로 꿰이는 적 수의 최댓값 */
  const row = (c, far, w) => { let best = 0; const { h, near } = c; for (const [d, a] of near) { if (d > far) break; const l = Math.hypot(a.x - h.x, a.z - h.z) || 1, s = (a.x - h.x) / l, k = (a.z - h.z) / l; let n = 0; for (const [e, b] of near) { if (e > far) break; const x = b.x - h.x, z = b.z - h.z; if (x * s + z * k > 0 && Math.abs(x * k - z * s) < w + b.r) n++; } if (n > best) best = n; } return best; };

  /** 2초 넘게 쏘는데 안 맞으면(낮은 소품이 투사체를 막는 자리) 맞을 때까지 다가선다 */
  let foe = null, since = 0; const dud = ({ f, d }) => { if (f !== foe || d >= SHOOT) { foe = f; since = G.time; } return G.time - Math.max(since, f.lastHit || 0) > 2; };
  /** 멀면 다가가고 가까우면 물러난다. 등 뒤가 벽이면 옆으로 돈다 */
  function stand(c) {
    const { h, near, d, ux, uz } = c, L = G.level; if (dud(c) && d > 1.5) return { x: ux, z: uz }; if (d > FAR) return { x: ux, z: uz }; if (d >= BACK) return { x: 0, z: 0 };
    let x = 0, z = 0; for (const [e, f] of near) { if (e > BACK) break; const l = Math.hypot(h.x - f.x, h.z - f.z) || 1, w = BACK - e + .5; x += (h.x - f.x) / l * w; z += (h.z - f.z) / l * w; }
    let l = Math.hypot(x, z); if (l < .3) { x = -ux; z = -uz; l = 1; } x /= l; z /= l;
    if (L.blocked(h.x + x * 1.3, h.z + z * 1.3, h.r)) for (const q of [.7, -.7, 1.3, -1.3, 1.9, -1.9]) { const s = Math.sin(q), k = Math.cos(q), nx = x * k + z * s, nz = z * k - x * s; if (!L.blocked(h.x + nx * 1.3, h.z + nz * 1.3, h.r)) return { x: nx, z: nz }; }
    return { x, z };
  }
  /** 앞에 적은 것부터: 쓸 수 있고 쓸 만한 첫 기술을 평균 0.25초쯤 늦게 누른다 */
  function cast(c, list) {
    const { h, I, dt } = c; for (const [slot, want] of list) { if (!want || !(h.charges[slot] > 0) || slot < 5 && h.res < h.kit.costOf(h, slot)) continue; if (Math.random() < dt * 4) I.queue.push({ type: 'skill', slot, aim: null }); return; }
  }
  /** 흡수한 힘. 이어 쓰는 버튼이 켜지면 먼저 누른다 */
  const linked = c => { const s = c.h.comboSlot; return [s, s > 4 && c.d < 9]; };
  const souls = c => [5, 6].map(s => { const id = c.h.equip?.[s - 5]; if (!id) return [s, false]; const R = SELF[id]; return [s, R ? count(c, R * .9) >= (id === 'prior' ? 1 : 2) || lord(c.f) && c.d < R * .9 : c.d < 8 && (count(c, 8) >= 3 || big(c.f))]; });
  const act = (c, list) => { cast(c, [linked(c), ...list, ...souls(c)]); return { ...stand(c), attack: c.d < SHOOT }; };
  const rich = c => c.h.res >= RICH, hurt = c => c.h.hp < c.h.stats.maxHp * .5;
  /** 궁극기는 우두머리나 큰 무리에게 */
  const ult = c => c.d < 8.5 && (lord(c.f) || count(c, 8.5) >= 5);

  window.TACTIC = Object.assign(window.TACTIC || {}, {
    /** 둘러싸이면 서릿발, 언 적에게 번개, 모여 있으면 유성. 남은 때는 원소를 번갈아 던져 공명을 잇는다 */
    mage(c) {
      const close = count(c, 4.4), cold = c.near.some(n => n[0] < 9 && n[1].st?.freeze), n = count(c, 9);
      return act(c, [
        [3, close >= 3 || close >= 1 && (hurt(c) || big(c.f))],
        [2, cold],
        [4, ult(c)],
        [1, c.d < 9 && (crowd(c, 3.2, 10) >= 2 || big(c.f) || rich(c))],
        [2, c.d < 9 && (n >= 2 || big(c.f) || rich(c))],
      ]);
    },
    /** 다가오는 길에 덫, 줄지어 서면 관통탄, 붙으면 산탄으로 떨어진다. 나머지는 계속 쏜다 */
    gunner(c) {
      const h = c.h, close = count(c, 4), traps = (h.traps || []).filter(t => Math.hypot(t.x - h.x, t.z - h.z) < 9).length, coming = c.near.filter(n => n[0] < 8 && n[1].awake && n[1].type !== 'archer' && n[1].type !== 'cultist' && n[1].type !== 'lampman').length;
      return act(c, [
        [3, close >= 2 || close >= 1 && (c.d < 2.5 || hurt(c) || big(c.f))],
        [4, ult(c)],
        [2, traps < 2 && (coming >= 2 || c.d < 8 && big(c.f))],
        [1, c.d < 11 && (row(c, 13, .6) >= 2 || big(c.f) || rich(c))],
      ]);
    },
    /** 해골이 모자라면 부르고, 적 곁에 시체가 모이면 터뜨린다. 줄지어 서면 뼈창 */
    witch(c) {
      const h = c.h, w = h.necro, A = w?.allies.length || 0, three = h.tal('raise3'), room = (three ? 6 : 4) - A >= (three ? 3 : 2);
      const B = bodies.filter(q => !q.used && G.time - q.t > .3 && G.time - q.t < 8.5 && Math.hypot(q.x - h.x, q.z - h.z) < 10), beside = B.some(q => Math.hypot(q.x - h.x, q.z - h.z) < 6);
      let ripe = false; for (const q of B) { let n = 0; for (const [, f] of c.near) if (Math.hypot(f.x - q.x, f.z - q.z) < 2.9 + f.r) n += big(f) ? 2 : 1; if (n >= 2 || n && B.filter(p => Math.hypot(p.x - q.x, p.z - q.z) < 3.4).length >= 2) { ripe = true; break; } }
      return act(c, [
        [1, c.d < 10 && room && (A < 2 || beside || rich(c))],
        [4, ult(c)],
        [3, ripe],
        [2, c.d < 10 && (row(c, 12, .6) >= 2 || big(c.f) || rich(c))],
      ]);
    },
  });
})();
