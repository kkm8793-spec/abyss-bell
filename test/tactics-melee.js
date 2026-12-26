// 근접 직업 셋(혈기사·그림자 칼잡이·월식창)의 싸움법. bot.js가 싸우는 동안 부른다(약속은 bot.js의 window.TACTIC 자리).
// 보통 솜씨의 사람이 기술 설명대로 쓰는 정도: 손가락은 하나, 누를 마음을 먹은 뒤 평균 0.25초 늦고, 예고는 셋 중 둘만 알아보며 받아치는 때도 들쭉날쭉하다.
// 시간은 모두 게임 시간(G.time)이다. 재사용 고리(h.cds)는 충전이 남았거나 찌르기를 이을 수 있을 때도 0보다 크므로, 쓸 수 있는지는 h.charges로 본다.
window.TACTIC = Object.assign(window.TACTIC || {}, (() => {
  const ST = new WeakMap(), rnd = (a, b) => a + Math.random() * (b - a);
  const state = h => { let s = ST.get(h); if (!s) ST.set(h, s = { gap: 0, seen: 0, down: false, downAt: 0, idle: 0, smoke: -9, plan: false, par: null, tele: new WeakMap() }); if (s.gap > G.time + 5) s.gap = 0; s.seen = G.time; return s; };
  const count = (c, r) => { let n = 0; for (const q of c.near) if (q[0] < r) n++; return n; };
  const big = f => !!(f.boss || f.elite?.length || f.type === 'brute');
  const can = (h, i, keep = 0) => (i < 5 ? h.res >= h.C.skills[i].cost + keep : !!h.equip?.[i - 5]) && h.charges[i] > 0;
  /** 한 번 누른다. 누르고 나면 손가락이 0.15~0.35초 묶인다 */
  const tap = (c, s, slot, rate = 4) => { if (s.gap > G.time || Math.random() > c.dt * rate) return false; c.I.queue.push({ type: 'skill', slot, aim: null }); s.gap = G.time + rnd(.15, .35); return true; };
  /** 흡수한 힘은 옛 봇과 같은 때에 쓴다: 조합이 이어지거나, 적이 셋 이상이거나, 보스 */
  const souls = (c, s) => { for (const i of [5, 6]) if (can(c.h, i) && (c.h.comboSlot === i || count(c, 6) > 2 || c.f.boss) && tap(c, s, i)) return true; return false; };
  const ult = (c, s) => can(c.h, 4) && (c.f.boss || c.f.elite?.length || count(c, 7) > 3) && tap(c, s, 4);

  // ── 바닥의 붉은 예고 ── 사람이 보는 것만큼: 내가 그 안에 서 있는가, 얼마나 찼는가
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function within(h, t) {
    const dx = h.x - t.x, dz = h.z - t.z, d = Math.hypot(dx, dz), m = .3; if (t.kind === 'circle') return d < t.r + m; if (t.kind === 'ring') return d > t.w - m && d < t.r + m;
    if (t.kind === 'cone') return d < t.r + m && Math.abs(wrap(Math.atan2(dx, dz) - t.yaw)) < t.arc + .15; const s = Math.sin(t.yaw), c = Math.cos(t.yaw), a = dx * s + dz * c; return a > -m && a < t.h + m && Math.abs(dx * c - dz * s) < t.w / 2 + m;
  }
  const threats = h => { const L = []; for (const f of G.foes) if (!f.dead) for (const t of f.teles || []) if (!t.dead && !t.done && within(h, t)) L.push([f, t]); return L; };
  /** 공통 회피(bot.js)는 돌고 있거나 받아치려는 참에도 구르기를 누른다. 사람은 둘 중 하나만 하므로 그때의 구르기는 거른다 */
  const HOLD = {
    knight: h => h.act?.id === 'whirl' && !threats(h).some(([f]) => big(f) || f.type === 'bloater'),   // 졸개의 잔매는 맞으며 돌고(분노도 찬다), 큰 공격은 구른다
    lancer: h => h.parry > 0 || h.act?.id === 'counter' || !!ST.get(h)?.plan,
  };
  function veto(I) { const Q = I.queue; if (Q.veto) return; Q.veto = true; const push = Q.push; Q.push = function (o) { return o?.type === 'dodge' && HOLD[G.hero?.cls]?.(G.hero) ? this.length : push.call(this, o); }; }

  // ── 혈기사 ── 땅을 찍고 들어가, 분노가 모이면 무리 한복판에서 바닥날 때까지 돈다. 모자라면 베어서 다시 채운다
  const letGo = (I, s) => { if (s.down) { s.down = false; I.queue.push({ type: 'up', slot: 2 }); } };
  /** 싸움이 끝나 bot.js가 부르지 않게 되어도 손을 뗀다 */
  const watch = (I, s) => G.after(.2, () => { if (!s.down) return; if (G.time - s.seen > .3) letGo(I, s); else watch(I, s); });
  function knight(c) {
    const { h, I, f, d, near, ux, uz, dt } = c, s = state(h); veto(I); let x = d > 1.2 ? ux : 0, z = d > 1.2 ? uz : 0;
    if (h.act?.id === 'whirl') {   // 가까운 적들의 가운데로 움직이며 돈다. 벨 적이 없으면 뗀다
      let mx = 0, mz = 0, n = 0; for (const [e, q] of near) if (e < 5.5) { mx += q.x - h.x; mz += q.z - h.z; n++; } const l = Math.hypot(mx, mz) / (n || 1); if (n) { x = l > .6 ? mx : 0; z = l > .6 ? mz : 0; }
      s.idle = near.some(q => q[0] < 3.6) ? 0 : s.idle + dt; if (s.idle > .5) letGo(I, s); return { x, z, attack: false };
    }
    if (s.down) { if (G.time - s.downAt < .4) return { x, z, attack: false }; letGo(I, s); }
    const n4 = count(c, 4), many = count(c, 6) > 1, B = big(f);
    if (d < 7 && !souls(c, s) && !ult(c, s)) {
      if (can(h, 3) && (many || B)) tap(c, s, 3);
      else if (can(h, 1) && (d > 2.4 || h.res > 35)) tap(c, s, 1);   // 돌진은 짧고 무적이라 재는 대로 섞는다
      else if (can(h, 2) && d < 3 && (n4 > 1 && h.res > 45 || B && h.res > 70)) { if (s.gap < G.time && Math.random() < dt * 4) { I.queue.push({ type: 'down', slot: 2 }); s.down = true; s.downAt = G.time; s.idle = 0; watch(I, s); } }
    }
    return { x, z, attack: d < 2.6 };
  }

  // ── 그림자 칼잡이 ── 부채로 표식을 새기고, 그림자 걸음으로 터뜨린다. 연막에 숨으면 첫 공격(3배)을 걸음에 싣는다
  const marks = f => f.st?.mark?.n || 0;
  function rogue(c) {
    const { h, f, d, near, ux, uz } = c, s = state(h); let best = 0; for (const [e, q] of near) if (e < 8) best = Math.max(best, marks(q));
    let x = d > 1 ? ux : 0, z = d > 1 ? uz : 0; const B = big(f), many = count(c, 4.5) > 1, hid = h.stealth > 0;
    if (B && d < 1.8 && count(c, 4) < 2) { const w = wrap(Math.atan2(f.x - h.x, f.z - h.z) - f.yaw); if (Math.abs(w) > 1.1) { const q = w > 0 ? -1 : 1; x = -uz * q; z = ux * q; } }   // 혼자 있는 큰 적은 등 뒤로 돈다(뒤에서 찌르면 치명타)
    if (d < 7 && !souls(c, s) && !ult(c, s)) {
      if (can(h, 2) && (best > 2 || hid && best > 0)) tap(c, s, 2, hid ? 6 : 4);
      else if (can(h, 1) && best < 4 && d < 6) tap(c, s, 1);
      else if (can(h, 3) && d < 4.5 && (many || B || h.hp < h.stats.maxHp * .6)) { if (tap(c, s, 3)) s.smoke = G.time; }
      else if (can(h, 2, 25) && d > 3.5) tap(c, s, 2);   // 표식이 없어도 거리를 좁힌다
    }
    const wait = G.time - s.smoke < .8 && G.time >= s.smoke && can(h, 2) && best > 2; return { x, z, attack: d < 2.2 && !wait };
  }

  // ── 월식창 ── 창끝 거리에서 베고, 예고를 보고 받아치고, 찌르기 셋을 끝까지 잇는다
  function lancer(c) {
    const { h, I, f, d, ux, uz } = c, s = state(h); veto(I); s.plan = false; let x = 0, z = 0;
    if (d > 2.7) { x = ux; z = uz; } else if (d < 1.5 && count(c, 3.5) < 4) { x = -ux; z = -uz; }   // 붙은 적에게서는 반 걸음 물러나 창끝을 맞춘다. 둘러싸이면 그냥 벤다
    if (h.act?.id === 'parry') return { x: 0, z: 0, attack: false };
    // 예고 셋 중 둘을 알아보고, 맞기 0.25초 앞을 노리지만 ±0.65초 안에서 어긋난다. 늦으면 맞은 뒤에 헛친다
    if (!s.par && can(h, 2) && !(h.parry > 0)) for (const [q, t] of threats(h)) {
      if (s.tele.has(t)) continue; s.tele.set(t, 1); if (Math.random() > .65) continue; const left = t.t + (t.proj ? Math.hypot(q.x - h.x, q.z - h.z) / 16 : 0);
      s.par = { t, at: G.time + Math.max(.18, left - .25 + (Math.random() + Math.random() - 1) * .65) }; break;
    }
    if (s.par) { const { t, at } = s.par; s.plan = true; if (t.dead && t.t > .05 || G.time > at + 1 || at > G.time + 3) s.par = null; else if (G.time >= at) { s.par = null; if (can(h, 2)) { I.queue.push({ type: 'skill', slot: 2, aim: null }); s.gap = G.time + rnd(.15, .35); return { x: 0, z: 0, attack: false }; } } }
    if (h.thr?.on && can(h, 1) && d < 6.5) tap(c, s, 1, 8);
    else if (d < 7 && !souls(c, s) && !ult(c, s)) {
      if (can(h, 3) && (count(c, 6) > 1 || big(f))) tap(c, s, 3);
      else if (can(h, 1, 24) && !h.thr?.on && d < 5.5) tap(c, s, 1);
    }
    return { x, z, attack: d < 3.4 };
  }
  return { knight, rogue, lancer };
})());
