// three.js를 한 파일로 묶고 줄인다 → lib/three.min.js (npm 0.187.0에는 줄인 빌드가 없다)
//   node tools/build_three.mjs          다시 만들기 (npx로 esbuild를 받는다)
//   node tools/build_three.mjs --check  지금 파일이 원본과 같은 것을 내보내는지만 확인
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ESBUILD = 'esbuild@0.28.2', R = fileURLToPath(new URL('..', import.meta.url)), SRC = R + 'node_modules/three/build/three.module.js', OUT = R + 'lib/three.min.js';
const V = JSON.parse(readFileSync(R + 'node_modules/three/package.json', 'utf8')).version;
const banner = `/**\n * @license\n * three.js ${V} (한 파일로 묶어 줄임: tools/build_three.mjs)\n * Copyright 2010-2026 Three.js Authors\n * SPDX-License-Identifier: MIT\n */`;
if (!process.argv.includes('--check')) execFileSync('npx', ['--yes', ESBUILD, SRC, '--bundle', '--minify', '--format=esm', '--target=es2022', '--charset=utf8', '--legal-comments=none', '--banner:js=' + banner, '--outfile=' + OUT], { stdio: 'inherit', cwd: R });

const [a, b] = await Promise.all([import(SRC), import(OUT)]), A = Object.keys(a), B = new Set(Object.keys(b)), miss = A.filter(k => !B.has(k)), kind = A.filter(k => typeof a[k] !== typeof b[k]);
if (miss.length || kind.length || A.length !== B.size || a.REVISION !== b.REVISION || !readFileSync(OUT, 'utf8').startsWith(banner)) { console.error('lib/three.min.js가 원본과 다르다', { miss, kind, 원본: A.length, 묶음: B.size, r: [a.REVISION, b.REVISION] }); process.exit(1); }
console.log(`lib/three.min.js r${b.REVISION} 내보내기 ${B.size}개 일치, ${(statSync(OUT).size / 1e3).toFixed(0)} kB (gzip ${(gzipSync(readFileSync(OUT)).length / 1e3).toFixed(0)} kB)`);
