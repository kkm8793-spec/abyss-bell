// 소리: 효과음(모음 파일에서 잘라 재생), 반복음, 음악(싸우면 커지고 조용하면 작아진다), 거리·좌우, 먹먹함, 음악 눌림.
// WebAudio가 없거나 막혀 있어도 모든 함수가 조용히 넘어간다.
import { G, CAM_YAW, clamp } from './core.js';

const RATE_SFX = 44100, RATE_MUSIC = 44100;          // 디코드 표본율
const MAX_VOICES = 24, SAME = .04, FAR = 27;          // 동시 발음, 같은 소리 최소 간격(초), 들리는 한계(m)
const MUSIC_VOL = .62, SFX_VOL = 1;
const RX = Math.cos(CAM_YAW), RZ = -Math.sin(CAM_YAW); // 화면 오른쪽의 월드 방향
/** 큰 소리가 음악을 누르는 정도 [남는 크기, 유지 초] */
const DUCK = { boom: [.55, .35], slam: [.6, .3], sword: [.65, .25], thunder: [.5, .5], supernova: [.25, 1.1], nova: [.7, .3], burst: [.7, .25], crit: [.8, .12], perfect: [.45, .8], die: [.15, 2.4], heart: [.4, .9], devour: [.32, 1.9], ashburn: [.35, 2], demonRise: [.55, 1.1], whisper: [.62, .9], bossRoar: [.35, 1.6], bossDie: [.2, 3], bruteRoar: [.6, .7], legend: [.4, 1.8], levelup: [.45, 1.6], questDone: [.3, 2.4], seal: [.5, 1], shrine: [.55, 1.2], gate: [.7, 1] };
/** 한 번에 겹칠 수 있는 같은 이름 수(없으면 6) */
const MAX_SAME = { step: 2, coin: 3, swing: 3, swing2: 3, whoosh: 2, foeDie: 4, foeDie2: 4, growl: 2, howl: 2, hurt: 2, boom: 3, bossRoar: 1, heart: 2, clang: 3, whisper: 1, devour: 1, ashburn: 1, demonRise: 1, supernova: 1, legend: 2, levelup: 1, perfect: 1, click: 2, wail: 2, bruteRoar: 2, blackhole: 1 };
/** 자리가 없을 때 끝까지 지킬 소리 */
const KEEP = new Set(['supernova', 'perfect', 'die', 'heart', 'devour', 'ashburn', 'demonRise', 'whisper', 'bossRoar', 'bossDie', 'legend', 'levelup', 'questDone', 'hurt', 'crit', 'seal']);
/** 음악 이름 → 울릴 트랙과 크기 */
const LAYERS = { title: { title: 1 }, camp: { camp: 1 }, boss: { boss: 1 }, final: { final: 1 } }; for (const i of [1, 2, 3]) { LAYERS['ch' + i] = { ['ch' + i]: .68 }; LAYERS[`ch${i}fight`] = { ['ch' + i]: 1 }; LAYERS['tower' + i] = { ['tower' + i]: 1 }; LAYERS['clear' + i] = { ['clear' + i]: 1 }; }
/** 지금 음악 → 다음에 올 법한 음악. music()의 next로 바꿀 수 있다 */
const NEXT = { title: 'camp', camp: 'ch1', ch1: 'boss', ch1fight: 'boss', ch2: 'boss', ch2fight: 'boss', ch3: 'boss', ch3fight: 'boss', tower1: 'boss', tower2: 'boss', tower3: 'boss', boss: 'camp', final: 'camp', clear1: 'camp', clear2: 'camp', clear3: 'camp' };
const LATE = 2500;                                     // 새 곡이 이만큼(ms) 늦으면 앞 곡을 먼저 끈다
const NOOP = { vol() { return NOOP; }, rate() { return NOOP; }, pos() { return NOOP; }, stop() {} };

export function createAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const base = new URL('../snd/', import.meta.url);
  let ctx = null, sfxBus, musBus, duckG, sfxLP, musLP, table = null, ready = false, want = null, wantFade = 1.5, token = 0, muffled = false, duckUntil = 0, unlocked = false, loading = null, after = null, next = null, soon = false, missed = false, turn = 0;
  const vol = { music: 1, sfx: 1 }, bufs = {}, raw = {}, dec = {}, voices = [], loops = new Set(), tracks = {}, last = {}, lastVar = {};
  const now = () => ctx.currentTime, live = () => ctx && table && ctx.state === 'running';

  // ── 받기·풀기 ──
  const grab = (file, onK) => new Promise((ok, no) => {                    // XHR: 진행률이 나오고 file 응답에도 안전
    const x = new XMLHttpRequest(); x.open('GET', new URL(file, base).href); x.responseType = 'arraybuffer'; x.timeout = 60000;
    x.onprogress = e => onK?.(e.total ? e.loaded / e.total : .5); x.onload = () => x.status < 400 && x.response?.byteLength ? (onK?.(1), ok(x.response)) : no(new Error(file + ' ' + x.status)); x.onerror = x.ontimeout = () => no(new Error(file)); x.send();
  });
  const decode = (ab, rate) => new Promise((ok, no) => {
    let c = ctx; try { if (OAC) c = new OAC(1, 1, rate); } catch { /* 이 표본율을 못 쓰는 브라우저 */ try { c = new OAC(1, 1, 44100); } catch { c = ctx; } }
    if (!c) return no(new Error('no context')); const p = c.decodeAudioData(ab, ok, e => no(e || new Error('decode'))); p?.then?.(ok, no);
  });
  /** 모음 파일 앞의 동기 펄스를 찾아 디코더마다 다른 앞 여백(0~50 ms)을 잰다 */
  const offset = b => { const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * .25)); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); if (m < .2) return 0; let i = 0; while (Math.abs(d[i]) < m * .5) i++; return i / b.sampleRate - table.sync; };

  /** 효과음을 받는다. 먼저 온 파일의 소리부터 난다. first: 음악은 이 약속이 끝난 뒤에 받는다(더 급한 파일) */
  async function load(onProgress, first) {
    return loading ??= (async () => {
      if (!AC) { onProgress?.(1); return; } after = first;
      try {
        const k = {}, tell = () => onProgress?.(Math.min(.99, ((k.t || 0) * .02 + (k.a || 0) * .5 + (k.w || 0) * .4)));
        table = JSON.parse(new TextDecoder().decode(await grab('table.json?2' /* 목록이 크게 바뀌면 수를 올린다: 예전 목록이 브라우저에 남아 있을 수 있다 */, v => { k.t = v; tell(); }))); wake();
        await Promise.all(Object.entries(table.files).map(async ([id, f]) => { const b = await decode(await grab(f, v => { k[id] = v; tell(); }), RATE_SFX); bufs[id] = { b, off: offset(b) }; if (live()) for (const l of loops) l.begin(); }));
        ready = true;
      } catch (e) { console.info('소리를 불러오지 못함:', e?.message || e); }
      onProgress?.(1); prefetch();
    })();
  }
  // 음악은 지금 곡과 다음 곡만 받는다. 받은 파일(raw)은 두고, 푼 소리(dec, 곡마다 10~24 MB)는 지금 곡과 바로 다음 곡만 남긴다
  const rawMusic = n => raw[n] ??= grab(table.music[n].f).catch(e => { delete raw[n]; throw e; });
  const music4 = n => { const p = dec[n] ??= rawMusic(n).then(ab => decode(ab.slice(0), RATE_MUSIC)).catch(e => { if (dec[n] === p) delete dec[n]; throw e; }); return p; };
  const parts = n => Object.keys(LAYERS[n] || {}).filter(t => table?.music?.[t]);
  const trim = () => { const L = vol.music ? [...parts(want), ...(soon ? parts(next) : [])] : []; for (const n in dec) if (!tracks[n] && !L.includes(n)) delete dec[n]; };
  const idle = () => new Promise(ok => globalThis.requestIdleCallback ? requestIdleCallback(() => ok(), { timeout: 2000 }) : setTimeout(ok, 400));
  let played = false; const begun = () => played ||= G.mode === 'play' && !G.ui?.blocking;
  /** 지금 곡, 다음 곡 차례로 하나씩 뒤에서 받아 둔다. 음악을 꺼 두었으면 받지 않는다 */
  async function prefetch() {
    const my = ++turn; await loading; try { await after; } catch { /* 무시 */ }
    for (const n of [...parts(want), ...parts(next)]) {
      if (want === 'camp' && !parts(want).includes(n)) while (!begun()) { await new Promise(ok => setTimeout(ok, 500)); if (my !== turn) return; }   // 처음 켰을 때는 놀이가 시작된 뒤에 다음 곡을 받는다(포털은 그때까지 받은 양을 잰다)
      for (let i = 0; i < 4; i++) { if (!raw[n]) await idle(); if (my !== turn || !vol.music) return; try { await rawMusic(n); break; } catch { await new Promise(ok => setTimeout(ok, 3000 << i)); } } if (my !== turn) return;
      if (missed && live() && want) { missed = false; applyMusic(want, wantFade); }                                    // 받다가 끊겼던 곡을 이제 튼다
    }
  }

  // ── 회로 ──
  function build() {
    ctx = new AC({ latencyHint: 'interactive' });
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; }, lp = () => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = .5; return f; };
    sfxBus = g(vol.sfx ** 1.6 * SFX_VOL); musBus = g(vol.music ** 1.6 * MUSIC_VOL); duckG = g(1); sfxLP = lp(); musLP = lp();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = .002; comp.release.value = .16;
    const out = g(.66), clip = ctx.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.6, a = Math.abs(x); c[i] = Math.sign(x) * (a < .7 ? a : .7 + .28 * Math.tanh((a - .7) / .28)); } clip.curve = c; const pre = g(1 / 1.6);
    sfxBus.connect(sfxLP).connect(comp); musBus.connect(duckG).connect(musLP).connect(comp); comp.connect(out).connect(pre).connect(clip).connect(ctx.destination);
    ctx.onstatechange = () => { if (ctx.state === 'running') wake(); };
  }
  /** 첫 손길에서 부른다. 여러 번 불러도 된다 */
  function unlock() {
    if (!AC) return; try {
      if (!ctx) { build(); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); }
      unlocked = true; if (held) return; if (ctx.state !== 'running') ctx.resume()?.then(wake, () => {}); else wake();
    } catch (e) { console.info('소리 장치를 열지 못함:', e?.message || e); }
  }
  /** 광고가 나오는 동안 모든 소리를 멈춘다 */
  /** 광고나 포털 음소거 때 소리를 모두 멈춘다. 까닭이 하나라도 남아 있으면 멈춘 채다 */ const why = new Set(); let held = false; function hold(v, by = 'ad') { v ? why.add(by) : why.delete(by); if (held === !!why.size) return; held = !!why.size; if (!ctx || !unlocked) return; try { if (held) ctx.suspend(); else if (!document.hidden) ctx.resume()?.then(wake, () => {}); } catch { /* 무시 */ } }
  function wake() { if (!live()) return; for (const l of loops) l.begin(); if (want) applyMusic(want, wantFade); }
  if (globalThis.document) {
    document.addEventListener('visibilitychange', () => { if (!ctx || !unlocked) return; try { document.hidden || held ? ctx.suspend() : ctx.resume()?.catch?.(() => {}); } catch { /* 무시 */ } });
    for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, () => { if (unlocked && ctx.state !== 'running' && !document.hidden && !held) ctx.resume()?.catch?.(() => {}); }, { capture: true, passive: true });   // iOS 전화·알림 뒤 되살리기
  }
  const ramp = (p, v, s, t = now()) => { const c = p.value; p.cancelScheduledValues(t); p.setValueAtTime(c, t); p.linearRampToValueAtTime(v, t + Math.max(.01, s)); };

  // ── 효과음 ──
  function place(x, z, v) {                                                     // 영웅 기준 [크기, 좌우, 거리]
    if (x == null || !G.hero) return [v, 0, 0];
    const dx = x - G.hero.x, dz = (z ?? G.hero.z) - G.hero.z, d = Math.hypot(dx, dz); return [v / (1 + (Math.max(0, d - 3.5) / 7.5) ** 1.7), clamp((dx * RX + dz * RZ) / 8.5, -.8, .8) * Math.min(1, d / 1.5), d];
  }
  function chain(v, pan, d, dest) {
    const g = ctx.createGain(); g.gain.value = v; let n = g;
    if (d > 9) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 15000 * Math.exp(-(d - 9) / 8); n.connect(f); n = f; }
    let p = null; if (ctx.createStereoPanner && (pan || dest === 'move')) { p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; } n.connect(sfxBus); return { g, p };
  }
  const drop = v => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); };
  function cut(v, s = .02) { drop(v); try { ramp(v.g.gain, 0, s); v.src.stop(now() + s + .01); } catch { /* 이미 끝남 */ } }
  function play(name, o) {
    if (!live()) return; const e = table.sfx[name]; if (!bufs[e?.f]) return;       // 없는 이름, 아직 못 받은 파일은 조용히 넘어간다
    const { x, z, vol: v0 = 1, rate = 1, vary = .06, delay = 0 } = o || {}, t = now(); if (t + delay - (last[name] ?? -9) < SAME) return;
    const [v, pan, d] = place(x, z, v0); if (d > FAR || v < .012) return;
    let same = 0, old = null; for (const q of voices) if (q.name === name) { same++; old ??= q; } if (same >= (MAX_SAME[name] || 6)) cut(old, .04);
    if (voices.length >= MAX_VOICES) { let w = null, ws = 1e9; for (const q of voices) { const s = q.v * (KEEP.has(q.name) ? 9 : 1) * clamp((q.end - t) / q.dur, .05, 1); if (s < ws) { ws = s; w = q; } } if (ws > v * (KEEP.has(name) ? 9 : 1)) return; cut(w); }
    last[name] = t + delay; const n = e.v.length; let i = Math.floor(Math.random() * n); if (n > 1 && i === lastVar[name]) i = (i + 1) % n; lastVar[name] = i;
    try {
      const { b, off } = bufs[e.f], [s0, dur] = e.v[i], r = clamp(rate * (1 + (Math.random() * 2 - 1) * vary), .25, 4), src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = r; const { g } = chain(v, pan, d);
      src.connect(g); src.start(t + delay, Math.max(0, s0 + off), dur + .02); const vc = { name, src, g, v, dur: dur / r, end: t + delay + dur / r }; src.onended = () => { drop(vc); try { g.disconnect(); } catch { /* 무시 */ } }; voices.push(vc);
      const k = DUCK[name]; if (k && v > .25) duck(1 - (1 - k[0]) * Math.min(1, v), k[1] + delay);
      return { stop: (s = .06) => cut(vc, s) };
    } catch { /* 한 소리의 실패가 게임을 멈추지 않게 */ }
  }
  /** 음악을 잠깐 누른다: 남는 크기 k, 유지 s초 */
  function duck(k, s = .3) { if (!live()) return; const t = now(), p = duckG.gain; if (t < duckUntil && p.value < k) return; duckUntil = t + s; p.cancelScheduledValues(t); p.setTargetAtTime(k, t, .018); p.setTargetAtTime(1, t + s, .28); }

  // ── 반복음 ──
  function loop(name, o = {}) {
    if (!AC) return NOOP; let g = null, p = null, src = null, dead = false, v = o.vol ?? 1, r = o.rate ?? 1, pan = 0, k = 1; const at = (x, z) => { [k, pan] = place(x, z, 1); }; if (o.x != null) at(o.x, o.z);
    const h = {
      begin() {
        if (src || dead || !live()) return; const e = table.sfx[name]; if (!bufs[e?.f]) return; const { b, off } = bufs[e.f], [s0, d] = e.v[0]; ({ g, p } = chain(0, pan, 0, 'move')); src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = s0 + off; src.loopEnd = s0 + off + d; src.playbackRate.value = r; src.connect(g); src.start(0, s0 + off); ramp(g.gain, v * k, .06);
      },
      vol(x) { v = Math.max(0, x); if (g) g.gain.setTargetAtTime(v * k, now(), .04); return h; }, rate(x) { r = x; if (src) src.playbackRate.setTargetAtTime(x, now(), .05); return h; },
      pos(x, z) { at(x, z); if (g) { g.gain.setTargetAtTime(v * k, now(), .06); p?.pan.setTargetAtTime(pan, now(), .06); } return h; },
      stop(s = .16) { if (dead) return; dead = true; loops.delete(h); if (src) try { ramp(g.gain, 0, s); src.stop(now() + s + .02); src.onended = () => g.disconnect(); } catch { /* 무시 */ } },
    }; loops.add(h); h.begin(); return h;
  }

  // ── 음악 ──
  /** 음악을 바꾼다. to: 그다음에 올 음악. 이름이 null이면(보스 등장 전의 고요) to를 바로 풀어 둔다 */
  function music(name, fade = 1.5, to) {
    if (name && !LAYERS[name]) return; want = name || null; wantFade = fade; next = to === undefined ? NEXT[want] || next : to; soon = !want && !!to; missed = false; trim();
    if (live()) applyMusic(want, fade); if (soon && table && vol.music) for (const n of parts(next)) music4(n).then(trim, () => {}); else prefetch();
  }
  async function applyMusic(name, fade) {
    const my = ++token, L = LAYERS[name] || {}, need = vol.music ? parts(name).filter(n => !tracks[n]) : [];
    const leave = () => { for (const n in tracks) if (!(n in L)) { const k = tracks[n]; delete tracks[n]; ramp(k.g.gain, 0, fade); try { k.src.stop(now() + fade + .05); } catch { /* 무시 */ } setTimeout(trim, fade * 1000 + 300); } };   // 안 쓰는 트랙의 풀린 소리는 버린다
    for (const n in L) if (tracks[n]) ramp(tracks[n].g.gain, L[n], L[n] > tracks[n].lv ? Math.min(fade, .7) : fade), tracks[n].lv = L[n];
    if (!need.length) return leave(); const late = setTimeout(() => { if (my === token) leave(); }, LATE); for (const n of need) rawMusic(n).catch(() => {});
    for (const n of need) {                                                     // 새 곡이 준비되는 순간 앞 곡과 엇갈린다
      let b; try { b = await music4(n); } catch { missed = true; continue; } if (my !== token) return trim(); leave();
      const m = table.music[n], g = ctx.createGain(), src = ctx.createBufferSource(); g.gain.value = 0; src.buffer = b; src.loop = !m.once; src.loopStart = m.pre; src.loopEnd = m.pre + m.len; src.connect(g).connect(musBus);
      const t = now() + .04, k = tracks[n] = { src, g, t0: t, lv: L[n] }; src.start(t, m.pre); if (m.once) src.onended = () => { if (tracks[n] !== k) return; delete tracks[n]; if (want === n) music(next, 2.5); };                                  // 한 번만 트는 곡(챕터 끝)은 다 울리면 다음 곡으로 넘어간다
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(L[n], t + Math.max(.03, fade));
    }
    clearTimeout(late); leave();
  }

  const api = {
    unlock, load, play, music, loop, duck,
    set(o) { const off = !vol.music; for (const k of ['music', 'sfx']) if (o?.[k] != null) vol[k] = clamp(+o[k] || 0, 0, 1); if (ctx) { ramp(sfxBus.gain, vol.sfx ** 1.6 * SFX_VOL, .05); ramp(musBus.gain, vol.music ** 1.6 * MUSIC_VOL, .05); } if (off && vol.music) { if (live() && want) applyMusic(want, .5); prefetch(); } },
    muffle(on) { muffled = !!on; if (!ctx) return; const t = now(); for (const [f, lo] of [[sfxLP, 850], [musLP, 420]]) { f.frequency.cancelScheduledValues(t); f.frequency.setTargetAtTime(on ? lo : 20000, t, on ? .035 : .12); } },
    /** 모든 효과음을 끈다(지역 이동) */ hush(s = .15) { for (const v of [...voices]) cut(v, s); for (const l of [...loops]) l.stop(s); },
    hold, get ctx() { return ctx; }, get ready() { return ready; }, get state() { return { voices: voices.length, loops: loops.size, tracks: Object.fromEntries(Object.entries(tracks).map(([n, k]) => [n, { lv: k.lv, t0: k.t0 }])), fetched: Object.keys(raw), decoded: Object.keys(dec), want, next, muffled, names: table ? Object.keys(table.sfx) : [], off: Object.fromEntries(Object.entries(bufs).map(([k, b]) => [k, b.off])) }; }, get nodes() { return { sfxBus, musBus, duckG, bufs, table }; },
  };
  return api;
}
