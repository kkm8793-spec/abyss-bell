// 첫 화면이 받는 파일: preload 목록이 소스와 맞는지, 묶은 three.js가 원본과 같은지. node test/preload_test.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('..', import.meta.url)); let bad = 0;
const run = (name, cmd, args) => { try { console.log('  ok ', name, '-', execFileSync(cmd, args, { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()); } catch (e) { bad++; console.log('FAIL ', name, '\n', (e.stderr || e.message).trim()); } };
run('preload 목록', 'python3', ['tools/preload.py', '--check']); run('three.js 묶음', process.execPath, ['tools/build_three.mjs', '--check']);
const cdn = ['index.html', ...readdirSync(R + 'test').filter(f => f.endsWith('.html')).map(f => 'test/' + f)].filter(f => { const s = readFileSync(R + f, 'utf8'); return /cdn\.jsdelivr/.test(s) || /importmap/.test(s) && !/lib\/three\.min\.js/.test(s); });
if (cdn.length) { bad++; console.log('FAIL  importmap이 lib/three.min.js를 가리키지 않음', cdn); } else console.log('  ok  importmap');
process.exit(bad ? 1 : 0);
