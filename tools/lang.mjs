// 번역 표. 코드의 tr('글'), tr`글 ${값}`을 모아 lang/<언어>/*.json과 견주고 js/text-<언어>.js를 만든다.
//   node tools/lang.mjs            만들기(빠진 글이 있으면 알리고 1로 끝난다)
//   node tools/lang.mjs --check    표가 낡았는지만 본다(test/lang_test.mjs가 부른다)
//   node tools/lang.mjs keys       글 목록을 파일·줄과 함께 보여 준다
//   node tools/lang.mjs left en    아직 번역하지 않은 글만
// 번역 안에서 쓰는 표시는 js/lang.js의 fill 참고: {0} 값, {0#} 1st, {0|enemy|enemies} 수에 맞는 말
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import * as acorn from 'acorn'; import { fullAncestor } from 'acorn-walk';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), H = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
/** Map(글 → ['파일:줄', …]). bare에는 tr로 감싸지 않은 한글이 모인다 */
export function keys() {
  const out = new Map(), bare = [], put = (k, at) => out.has(k) ? out.get(k).push(at) : out.set(k, [at]);
  for (const f of fs.readdirSync(R + '/js').filter(f => f.endsWith('.js') && !/^(lang|text-)/.test(f)).sort()) {
    const s = fs.readFileSync(R + '/js/' + f, 'utf8'); if (!H.test(s)) continue;
    fullAncestor(acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'module', locations: true }), (n, a) => {
      const p = a[a.length - 2], at = `${f}:${n.loc.start.line}`, isTr = p?.type === 'CallExpression' && p.callee.name === 'tr' && p.arguments[0] === n;
      if (n.type === 'Literal' && typeof n.value === 'string' && H.test(n.value)) { if (isTr) put(n.value, at); else if (n.value !== '만' && !a.some(x => x.type === 'CallExpression' && /^console\.|fonts/.test(s.slice(x.callee.start, x.callee.end)) || x.type === 'NewExpression' && /Error$/.test(x.callee.name || ''))) bare.push(at + ' ' + n.value.slice(0, 40)); }
      if (n.type === 'TemplateLiteral' && n.quasis.some(q => H.test(q.value.cooked))) { if (p?.type === 'TaggedTemplateExpression' && p.tag.name === 'tr') put(n.quasis.map(q => q.value.cooked).reduce((x, y, i) => `${x}{${i - 1}}${y}`), at); else if (!/void main|gl_FragCoord|smoothstep|uniform |varying /.test(n.quasis[0].value.cooked) && !a.some(x => x.type === 'CallExpression' && /^console\./.test(s.slice(x.callee.start, x.callee.end)))) bare.push(at + ' ' + n.quasis[0].value.cooked.slice(0, 40)); }
    });
  }
  return { keys: out, bare: bare.filter(b => !/^(model|meshpack|tex|fx|gfx)/.test(b)) };
}
export const LANGS = () => fs.readdirSync(R + '/lang').filter(d => fs.statSync(R + '/lang/' + d).isDirectory());
export function table(l) { const o = {}, twice = []; for (const f of fs.readdirSync(`${R}/lang/${l}`).filter(f => f.endsWith('.json')).sort()) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(`${R}/lang/${l}/${f}`, 'utf8')))) { if (k in o && o[k] !== v) twice.push(`${f}: ${k}`); o[k] = v; } return { o, twice }; }
const slots = s => new Set([...s.matchAll(/\{(\d+)[^}]*\}/g)].map(m => +m[1]));
/** 틀린 곳 목록 */
export function audit(l) {
  const { keys: K, bare } = keys(), { o, twice } = table(l), bad = [...bare.map(b => 'tr로 감싸지 않은 글 ' + b), ...twice.map(t => '두 번 다르게 번역 ' + t)];
  for (const [k, at] of K) { const v = o[k]; if (v === undefined) { bad.push(`빠짐 ${at[0]} ${k}`); continue; } if (H.test(v)) bad.push(`한글이 남음 ${at[0]} ${v}`); if (v === '' && k.trim()) bad.push(`비었음 ${at[0]} ${k}`); const a = slots(k); for (const i of slots(v)) if (!a.has(i)) bad.push(`없는 자리 {${i}} ${at[0]} ${v}`); if (/\{\d+[^#|}]/.test(v)) bad.push(`표시가 이상함 ${at[0]} ${v}`); }
  return { bad, extra: Object.keys(o).filter(k => !K.has(k)), text: () => `// tools/lang.mjs가 lang/${l}/*.json에서 만든다. 손으로 고치지 말 것. 모듈이 아니라 보통 스크립트다(모듈보다 먼저 돈다)\nglobalThis.ABYSS_TEXT = {\n${[...K.keys()].filter(k => o[k] !== undefined).map(k => JSON.stringify(k) + ': ' + JSON.stringify(o[k])).join(',\n')}\n};\n` };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , cmd, l = 'en'] = process.argv;
  if (cmd === 'keys' || cmd === 'left') { const { keys: K } = keys(), o = cmd === 'left' ? table(l).o : {}; for (const [k, at] of K) if (!(k in o)) console.log(at[0] + '\t' + JSON.stringify(k)); }
  else for (const g of LANGS()) {
    const a = audit(g), f = `${R}/js/text-${g}.js`, t = a.text(), old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; if (cmd !== '--check') fs.writeFileSync(f, t); else if (old !== t) a.bad.push(`js/text-${g}.js가 낡았다. node tools/lang.mjs를 돌릴 것`);
    if (a.extra.length) console.log(`${g}: 안 쓰는 번역 ${a.extra.length}개`, a.extra.slice(0, 5)); if (a.bad.length) { console.log(a.bad.slice(0, 40).join('\n')); console.log(`${g}: 문제 ${a.bad.length}개`); process.exitCode = 1; } else console.log(`${g}: 글 ${t.split('\n').length - 4}개, ${Math.round(t.length / 1024)}KB, 문제 없음`);
  }
}
