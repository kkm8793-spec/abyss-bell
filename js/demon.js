// 몸속의 악마: 영웅 뒤에서 솟는 거대한 형상, 보스의 악마를 삼키거나 태우는 연출, 몸에 남는 타락의 흔적.
// 조각은 sculpt/demon.cpp(몸 하나 + 머리 일곱)에서 나온다. 몸과 고른 머리만 읽어 한 메시로 합친다.
// 그리기: 악마 하나 = 2번(깊이 → 색), 타락 = 최대 2번. 보이지 않을 때는 0번이고, 매 프레임 새로 만드는 것은 없다.
import * as T from 'three';
import { G, CAM_YAW, clamp, smooth, wrap } from './core.js';
import { shared, sharedU } from './gfx.js';
import { DEMONS } from './story.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), base = new URL('../mdl/demon_', import.meta.url).href;
/** 직업별 색: 몸속 어둠, 가장 뜨거운 곳, 눈 위치(영웅 머리 기준 앞·위) */
const LOOK = {
  knight: { deep: '#4a0d0e', hot: '#ffc777', eye: [.034, .012, .112] }, mage: { deep: '#0d2258', hot: '#e6f6ff', eye: [.031, .0, .1] }, rogue: { deep: '#053a36', hot: '#dcfff2', eye: [.031, .0, .1] },
  gunner: { deep: '#472306', hot: '#fff0b8', eye: [.031, .0, .1] }, witch: { deep: '#301050', hot: '#ffdcff', eye: [.031, .0, .1] }, lancer: { deep: '#1c2550', hot: '#ffffff', eye: [.031, .0, .1] },
  lord: { deep: '#431508', hot: '#ffd890', color: '#ff5a2a' },
};
const colorOf = k => DEMONS[k]?.color || LOOK[k]?.color || '#ff5a2a';

// ───────────────────────── 뼈대 ───────────────────────── (자리는 sculpt/demon_build.py와 같다)
const ROOT = 0, CHEST = 1, NECK = 2, HEAD = 3, JAW = 4, UA = 5, FA = 7, HD = 9, FI = 11, FT = 13, TH = 15, XB = 17, NB = 18;
const SH = [.5, 2.02, -.02], EL = [1.02, 1.52, -.16], WR = [1.34, .98, .10], HYr = [.25, -.92, .30], HXr = [.9, .25, 0], HC = [0, 2.5, .27], MOUTH = [0, 2.36, .5];
const LA = Math.hypot(EL[0] - SH[0], EL[1] - SH[1], EL[2] - SH[2]), LB = Math.hypot(WR[0] - EL[0], WR[1] - EL[1], WR[2] - EL[2]);
/** o = a × b (4x4 열우선, 아래 줄은 0 0 0 1) */
function mul(o, i, a, j, b, k) { for (let c = 0; c < 4; c++) { const x = b[k + c * 4], y = b[k + c * 4 + 1], z = b[k + c * 4 + 2], w = c === 3 ? 1 : 0; for (let r = 0; r < 3; r++) o[i + c * 4 + r] = a[j + r] * x + a[j + 4 + r] * y + a[j + 8 + r] * z + (w ? a[j + 12 + r] : 0); o[i + c * 4 + 3] = w; } }
/** 자리 p를 축으로 오일러(x 숙임, y 돌림, z 기울임) 회전 + 크기 s */
function rot(o, px, py, pz, ax, ay, az, s = 1) { const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az); // Ry·Rx·Rz
  o[0] = (cy * cz + sy * sx * sz) * s; o[1] = cx * sz * s; o[2] = (-sy * cz + cy * sx * sz) * s; o[3] = 0; o[4] = (-cy * sz + sy * sx * cz) * s; o[5] = cx * cz * s; o[6] = (sy * sz + cy * sx * cz) * s; o[7] = 0; o[8] = sy * cx * s; o[9] = -sx * s; o[10] = cy * cx * s; o[11] = 0;
  o[12] = px - (o[0] * px + o[4] * py + o[8] * pz); o[13] = py - (o[1] * px + o[5] * py + o[9] * pz); o[14] = pz - (o[2] * px + o[6] * py + o[10] * pz); o[15] = 1; }
/** 원점 p, y축 = (yx,yy,yz), hint 쪽을 z축(useX면 x축)으로 하는 틀 */
function frame(o, px, py, pz, yx, yy, yz, hx, hy, hz, useX) { let l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; const d = hx * yx + hy * yy + hz * yz; hx -= yx * d; hy -= yy * d; hz -= yz * d; l = Math.hypot(hx, hy, hz); if (l < 1e-5) { hx = yy; hy = -yx; hz = 0; l = Math.hypot(hx, hy) || 1; } hx /= l; hy /= l; hz /= l;
  if (useX) { o[0] = hx; o[1] = hy; o[2] = hz; o[8] = hy * yz - hz * yy; o[9] = hz * yx - hx * yz; o[10] = hx * yy - hy * yx; } else { o[8] = hx; o[9] = hy; o[10] = hz; o[0] = yy * hz - yz * hy; o[1] = yz * hx - yx * hz; o[2] = yx * hy - yy * hx; }
  o[4] = yx; o[5] = yy; o[6] = yz; o[3] = o[7] = o[11] = 0; o[12] = px; o[13] = py; o[14] = pz; o[15] = 1; return o; }
const inv = m => { const o = new Float32Array(16); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c]; for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]); o[15] = 1; return o; };
const F16 = () => new Float32Array(16), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const uaI = (() => { const d = sub(EL, SH), w = sub(WR, SH), k = (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / (w[0] ** 2 + w[1] ** 2 + w[2] ** 2); return [d[0] - w[0] * k, d[1] - w[1] * k, d[2] - w[2] * k]; })();
const IU = inv(frame(F16(), ...SH, ...sub(EL, SH), ...uaI)), IF = inv(frame(F16(), ...EL, ...sub(WR, EL), ...uaI)), IH = inv(frame(F16(), ...WR, ...HYr, ...HXr, true));
const mA = F16(), mB = F16(), mC = F16(), mD = F16(), mE = F16();

// ───────────────────────── 자세 ─────────────────────────
// 몸 14칸 + 팔 14칸×2. 팔: 손목 자리(3) 팔꿈치 쪽(3) 손가락 방향(3) 손바닥 방향(3) 굽힘 끝굽힘. 오른팔은 거울
const NP = 42, BODY = ['y', 'z', 'pitch', 'roll', 'cp', 'cw', 'cr', 'np', 'nw', 'hp', 'hw', 'hr', 'jaw', 'spin'];
const pose = o => { const p = new Float32Array(NP); BODY.forEach((k, i) => { p[i] = o[k] || 0; }); for (const [j, a] of [[14, o.L], [28, o.R || o.L]]) p.set([...a.w, ...a.e, ...a.f, ...a.n, ...a.c], j); return p; };
const P = {
  coil: pose({ y: -.5, pitch: .3, cp: .55, np: .4, hp: .45, L: { w: [.5, 1.45, .55], e: [1, -.1, -.5], f: [-.6, .35, .6], n: [-.5, -.3, -.6], c: [1.1, .9] } }),
  loom: pose({ cp: -.16, cw: .08, np: -.1, hp: -.02, jaw: .62, L: { w: [1.22, 2.36, .62], e: [.8, -1, -.35], f: [.12, .8, .5], n: [-.35, -.4, .85], c: [.25, .6] }, R: { w: [1.34, 2.05, .66], e: [.7, -1, -.4], f: [.2, .62, .75], n: [-.4, -.5, .75], c: [.3, .6] } }),
  loom2: pose({ y: .06, cp: -.06, cr: .05, np: -.05, hp: .1, hr: .07, jaw: .82, L: { w: [1.4, 2.62, .6], e: [.8, -1, -.35], f: [.3, .72, .6], n: [-.35, -.5, .8], c: [.05, .8] }, R: { w: [1.5, 2.2, .72], e: [.7, -1, -.35], f: [.4, .55, .75], n: [-.4, -.5, .75], c: [.08, .75] } }),
  strike: pose({ y: -.05, z: .1, pitch: .1, cp: .42, np: -.3, hp: -.16, jaw: .85, L: { w: [1.2, 1.42, .92], e: [1, .5, -.3], f: [.05, -.45, .85], n: [-.35, -.85, -.35], c: [.1, .6] } }),
  settle: pose({ cp: .16, np: -.1, hp: .05, jaw: .1, L: { w: [1.2, 1.3, .5], e: [.8, 0, -.7], f: [.1, -.75, .5], n: [-.75, -.2, -.45], c: [.45, .5] } }),
  speak: pose({ cp: .2, cr: -.06, cw: .12, np: .05, hp: .06, hr: .16, nw: -.1, jaw: .14, L: { w: [.98, 1.72, .72], e: [1, -.6, -.2], f: [.0, .55, .75], n: [-.4, .65, -.4], c: [.35, .5] }, R: { w: [1.02, 1.95, .62], e: [1, -.5, -.3], f: [-.3, -.25, .9], n: [-.25, -.95, -.1], c: [.35, .7] } }),
  speak2: pose({ y: .05, cp: .1, cr: .07, cw: -.14, np: .02, hp: .02, hr: -.14, nw: .14, jaw: .3, L: { w: [1.2, 2.15, .6], e: [.8, -.8, -.3], f: [.2, .75, .55], n: [-.45, -.1, .85], c: [.25, .6] }, R: { w: [.95, 1.7, .74], e: [1, -.5, -.2], f: [0, .2, .95], n: [-.5, -.7, .2], c: [.55, .8] } }),
  reach: pose({ z: .05, pitch: .04, cp: .3, np: -.34, hp: -.22, jaw: 1.1, L: { w: [.95, 1.75, 1.05], e: [1, .2, -.2], f: [-.35, -.15, .9], n: [-.85, -.2, -.25], c: [.05, .45] } }),
  gulp: pose({ z: .1, pitch: .06, cp: .42, np: -.12, hp: -.1, jaw: .0, L: { w: [.52, 1.62, .95], e: [1, .1, -.1], f: [-.7, -.1, .6], n: [-.6, -.2, -.65], c: [.9, 1] } }),
  sated: pose({ y: .05, cp: -.22, np: -.35, hp: -.32, jaw: .2, L: { w: [1.25, 1.65, .55], e: [.8, -.4, -.6], f: [.35, -.2, .8], n: [-.3, .85, .2], c: [.25, .5] } }),
  scream: pose({ cp: -.3, np: -.3, hp: -.25, jaw: 1, L: { w: [1.3, 2.75, .0], e: [.6, -.5, -.8], f: [.4, .85, .1], n: [-.4, .1, .9], c: [.1, .7] }, R: { w: [1.5, 2.3, .4], e: [.5, -.9, -.4], f: [.6, .5, .5], n: [-.3, -.5, .8], c: [.2, .8] } }),
  scream2: pose({ cp: -.1, cw: .5, cr: .25, np: -.1, hp: -.35, hr: -.3, jaw: 1.1, L: { w: [1.5, 1.95, .5], e: [.5, -.8, -.5], f: [.5, .1, .8], n: [-.3, -.8, .3], c: [.0, .8] }, R: { w: [1.2, 2.8, .1], e: [.6, -.5, -.8], f: [.2, .9, .2], n: [-.4, -.1, .9], c: [.1, .7] } }),
  claw: pose({ pitch: -.35, cp: -.45, np: .35, hp: .1, jaw: 1.05, L: { w: [.85, 2.55, -.95], e: [1, .1, .1], f: [.15, .5, -.85], n: [-.2, -.85, -.4], c: [.3, .9] }, R: { w: [1.15, 2.1, -1.0], e: [1, .2, .2], f: [.2, -.05, -.95], n: [-.2, -.95, .05], c: [.25, .9] } }),
  nailed: pose({ cp: -.12, np: -.35, hp: -.3, hr: .12, jaw: .95, L: { w: [1.8, 2.3, .06], e: [0, -1, -.2], f: [.9, .35, .15], n: [0, -.15, 1], c: [.7, .9] } }),
  nailed2: pose({ cp: .1, cr: .1, np: .25, hp: .2, hr: -.25, jaw: .8, L: { w: [1.8, 2.25, .06], e: [0, -1, -.2], f: [.85, -.4, .25], n: [-.1, .15, 1], c: [1.1, 1] } }),
};
// 연출표. keys: [때, 자세], env: [때, 형체, 짙기, 크기, 높이, 불씨]
const MODES = {
  ult: { dur: 1.8, back: .85, keys: [[0, P.coil], [.24, P.loom], [.52, P.loom2], [.74, P.strike], [1.2, P.strike], [1.8, P.settle]], env: [[0, 0, .8, .4, -.9, 3], [.2, 1, .92, 1.3, .1, 2.6], [.34, 1, .88, 1.2, 0, 1.6], [.8, 1, .72, 1.2, 0, 1.5], [1.2, .95, .46, 1.22, 0, 1.2], [1.8, 0, .2, 1.3, .35, 2.2]] },
  level: { dur: 1.6, back: .8, keys: [[0, P.coil], [.3, P.loom], [.95, P.loom2], [1.6, P.settle]], env: [[0, 0, .8, .4, -.9, 3], [.26, 1, .92, 1.18, .06, 2.4], [.42, 1, .88, 1.1, 0, 1.5], [1.1, 1, .8, 1.1, 0, 1.5], [1.6, 0, .25, 1.18, .3, 2.4]] },
  speak: { dur: 2, back: .7, keys: [[0, P.coil], [.5, P.speak], [1.2, P.speak2], [2, P.speak]], env: [[0, 0, .3, .5, -.5, 1], [.5, .86, .5, .66, 0, 1], [1.45, .86, .5, .67, 0, 1.1], [2, 0, .2, .7, .15, 1.2]] },
  show: { dur: 4, back: .75, keys: [[0, P.coil], [.55, P.loom], [1.25, P.speak], [2.3, P.speak2], [3.3, P.speak], [4, P.settle]], env: [[0, 0, .9, .55, -.5, 2.6], [.5, 1, .9, 1.02, .03, 2.1], [.9, 1, .9, 1, 0, 1.35], [3.35, 1, .88, 1, 0, 1.35], [4, 0, .3, 1.05, .12, 2]] },
  devour: { dur: 2.2, back: .8, keys: [[0, P.coil], [.34, P.loom], [.62, P.reach], [.98, P.reach], [1.08, P.gulp], [1.3, P.gulp], [1.62, P.sated], [2.2, P.settle]], env: [[0, 0, .85, .45, -.8, 2.4], [.3, 1, .88, 1.08, .05, 2], [.95, 1, .88, 1.1, 0, 1.8], [1.1, 1, .92, 1.16, 0, 3.6], [1.6, 1, .8, 1.1, 0, 2.2], [2.2, 0, .3, 1.15, .3, 2.6]] },
  tear: { dur: 99, back: 0, keys: [[0, P.coil], [.3, P.scream], [.6, P.scream2], [.9, P.scream], [1.2, P.claw], [1.6, P.claw], [2.4, P.scream2]], env: [[0, 0, .85, .5, -1.5, 3], [.4, 1, .9, 1.05, .15, 2.2], [.9, 1, .9, 1, .3, 1.7], [99, 1, .9, 1, .3, 1.8]] },
  nail: { dur: 99, back: 0, keys: [[0, P.coil], [.3, P.scream], [.62, P.scream2], [.86, P.nailed], [1.35, P.nailed2], [1.8, P.nailed], [2.3, P.nailed2], [2.9, P.nailed]], env: [[0, 0, .85, .5, -1.5, 3], [.4, 1, .92, 1.05, .1, 2.2], [.9, 1, .92, 1, .2, 1.8], [99, 1, .92, 1, .2, 2]] },
};

// ───────────────────────── 셰이더 ─────────────────────────
const VS = `attribute vec4 aB;uniform mat4 uB[${NB}];uniform vec4 uSuck;uniform float uT,uBias;varying vec2 vUv;varying vec3 vR,vW,vX,vY,vZ,vG;varying vec2 vF;
void main(){float hd=step(9.5,aB.w),w=aB.z/255.;mat4 m=uB[int(aB.x+.5)]*w+uB[int(aB.y+.5)]*(1.-w);vec3 r=position;float lo=(1.-hd)*smoothstep(1.3,.1,r.y);r.x+=sin(uT*4.6+r.y*6.)*.09*lo;r.z+=cos(uT*3.9+r.y*5.)*.08*lo;vec3 p=(m*vec4(r,1.)).xyz;
if(uSuck.w>0.){vec3 d=p-uSuck.xyz;float L=length(d),k=clamp(uSuck.w*2.15-L/3.1,0.,1.);k=k*k*(3.-2.*k);float a=k*(1.-k)*5.;d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz;p=uSuck.xyz+d*(1.-k*.985);}
vR=position;vW=p;vG=mat3(m)*normal;vX=m[0].xyz;vY=m[1].xyz;vZ=m[2].xyz;vUv=uv;vF=vec2(aB.w-hd*10.,hd);vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vec4 q=projectionMatrix*vec4(mv.xy,mv.z+uBias,1.);gl_Position.z=q.z/q.w*gl_Position.w;}`;
const FS = `uniform sampler2D tB,tH,uNoise;uniform vec3 uCol,uDeep,uHot;uniform float uT,uA,uForm,uBurn,uPre,uEmb,uEye;varying vec2 vUv;varying vec3 vR,vW,vX,vY,vZ,vG;varying vec2 vF;
void main(){float n1=texture2D(uNoise,vR.xy*.40+vec2(vR.z*.31,-uT*.20)).r,n2=texture2D(uNoise,vec2(vR.x+vR.z*.7,vR.y)*.85+vec2(uT*.05,-uT*.34)).g;
float low=vF.y>.5?1.:smoothstep(.55,1.32,vR.y+(n1-.5)*1.15),q=uForm*1.3-n1*.75-.25*clamp(1.-vR.y/3.,0.,1.)*(1.-uForm),vis=low*smoothstep(0.,.2,q),ed=smoothstep(.34,.02,q)*step(uForm,.995);
float b=uBurn*1.62-n2*.55-clamp(vR.y/3.3,0.,1.)*.95;if(uBurn>0.){if(b>0.)discard;ed=max(ed,smoothstep(-.17,0.,b)*1.6);}
if(vis<.03)discard;if(uPre>.5){if(vis<.4)discard;gl_FragColor=vec4(0.);return;}
vec2 u=vec2(vUv.x*.5,vUv.y);vec3 nt,mk;if(vF.y>.5){nt=texture2D(tH,u).rgb;mk=texture2D(tH,u+vec2(.5,0.)).rgb;}else{nt=texture2D(tB,u).rgb;mk=texture2D(tB,u+vec2(.5,0.)).rgb;}
nt=nt*2.-1.;vec3 N=normalize(vX*nt.x+vY*nt.y+vZ*nt.z),V=normalize(cameraPosition-vW);float ng=1.-clamp(abs(dot(normalize(vG),V)),0.,1.),fr=pow(ng,2.6)+.22*pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);vec3 L=normalize(V*.55+vec3(-.25,1.,.1));float df=max(dot(N,L),0.),sp=pow(max(dot(N,normalize(L+V)),0.),18.),hn=step(.5,vF.x)*step(vF.x,1.5);
float char_=uBurn>0.?smoothstep(-.6,-.1,b):0.,up=smoothstep(.4,1.7,vR.y),pu=.72+.28*sin(uT*5.5+vR.y*4.);
vec3 body=(uDeep*(.10+mk.r*(.45+2.8*df*df))+mix(uDeep,uCol,.5)*mk.r*mk.r*(df*df*.20+sp*(.30+.5*hn)))*(1.-.8*char_);
vec3 em=uCol*fr*(.35+.85*mk.r)*(.5+.9*n2)*1.5*(1.-.6*char_)+mix(uCol,uHot,mk.g*.35)*mk.g*mk.g*uEmb*pu*1.15+mix(uCol,uHot,vF.y>.5?.7:.35*mk.b)*mk.b*uEye*(vF.y>.5?4.2:1.5)+uDeep*n1*n1*.5;
em+=mix(uCol,uHot,.5)*ed*2.4;em+=vec3(1.,.42,.1)*char_*(mk.g*2.+n2*.5);
float a=min(1.,uA*vis*mix(.45,1.,up)*(.95+.15*fr));gl_FragColor=vec4(body*a+em*vis*mix(.35,1.,up)*(.35+.65*uA),a);}`;
const BLEND = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, toneMapped: false };

// ───────────────────────── 파일 ─────────────────────────
const raws = new Map(), skins = new Map();
function parse(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x314E4D44) throw new Error('악마 모델 형식이 달라요'); const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true), f = i => dv.getFloat32(12 + i * 4, true); let o = 36;
  const q = new Uint16Array(buf, o, nv * 4); o += nv * 8; const nor = new Int8Array(buf, o, nv * 4); o += nv * 4; const uv = new Uint16Array(buf, o, nv * 2); o += nv * 4; const b = new Uint8Array(buf, o, nv * 4); o += nv * 4; const ix = new Uint16Array(buf, o, ni), pos = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = f(k) + q[i * 4 + k] / 65535 * f(3 + k); return { nv, pos, nor, uv, b, ix };
}
const loadTex = url => new Promise((ok, no) => new T.TextureLoader().load(url, t => { t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = 2; t.minFilter = T.LinearMipmapLinearFilter; ok(t); }, undefined, no));
function raw(name) { if (!raws.has(name)) raws.set(name, Promise.all([fetch(base + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }).then(s => { const a = atob(s), u = new Uint8Array(a.length); for (let i = 0; i < u.length; i++) u[i] = a.charCodeAt(i); return parse(u.buffer); }), loadTex(base + name + '.webp')]).then(([m, tex]) => ({ ...m, tex })).catch(e => { raws.delete(name); throw e; })); return raws.get(name); }
/** 몸 + 머리를 한 메시로 */
async function skin(k) {
  if (skins.has(k)) return skins.get(k); const [a, h] = await Promise.all([raw('body'), raw(k)]); if (skins.has(k)) return skins.get(k);
  const cat = (C, x, y) => { const o = new C(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, g = new T.BufferGeometry(), b = cat(Uint8Array, a.b, h.b), ix = cat(Uint16Array, a.ix, h.ix); for (let i = a.nv; i < a.nv + h.nv; i++) b[i * 4 + 3] += 10; for (let i = a.ix.length; i < ix.length; i++) ix[i] += a.nv;
  g.setAttribute('position', new T.BufferAttribute(cat(Float32Array, a.pos, h.pos), 3)); g.setAttribute('normal', new T.BufferAttribute(cat(Int8Array, a.nor, h.nor), 4, true)); g.setAttribute('uv', new T.BufferAttribute(cat(Uint16Array, a.uv, h.uv), 2, true)); g.setAttribute('aB', new T.BufferAttribute(b, 4)); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
  const s = { k, geo: g, tb: a.tex, th: h.tex, crown: crownOf(h) }; skins.set(k, s); return s;
}
/** 머리는 셋까지만 들고 있는다(지금 쓰는 것은 남긴다) */
function trim(used) { for (const k of [...skins.keys()]) { if (skins.size <= 3) return; if (!used(k)) dropSkin(k); } }
function dropSkin(k) { const s = skins.get(k); if (!s) return; s.geo.dispose(); s.crown.dispose(); s.th.dispose(); skins.delete(k); raws.delete(k); }

// ── 타락: 눈빛, 머리에 돋는 뿔(그 악마의 것), 어깨의 연기 날개를 한 메시로 ── aK: 0 눈 1 뿔 2 날개, 진행 0..1, 좌우
function crownOf(h) {
  const pos = [], nor = [], k = [], ix = [], map = new Map(); for (let i = 0; i < h.ix.length; i += 3) if (h.b[h.ix[i] * 4 + 3] === 1) for (let j = 0; j < 3; j++) { const v = h.ix[i + j]; if (!map.has(v)) { map.set(v, pos.length / 3); const x = h.pos[v * 3] - HC[0], y = h.pos[v * 3 + 1] - HC[1], z = h.pos[v * 3 + 2] - HC[2]; pos.push(x, y, z); nor.push(h.nor[v * 4] / 127, h.nor[v * 4 + 1] / 127, h.nor[v * 4 + 2] / 127); k.push(1, clamp((Math.hypot(x, y) - .12) / .8, 0, 1), 0); } ix.push(map.get(v)); }
  for (const s of [1, -1]) { const b = pos.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(s, 0, 0); nor.push(u, v, 0); k.push(0, 0, s); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  for (const s of [1, -1]) for (let f = 0; f < 5; f++) { const a = 1.18 - f * .42, L = [1.05, 1.12, .95, .76, .55][f], n = 7, b = pos.length / 3; for (let i = 0; i < n; i++) { const t = i / (n - 1), c = a - t * t * (.75 - f * .06), x = .1 + Math.cos(a) * L * t * .85 + Math.cos(c) * L * t * .25, y = .12 - f * .05 + Math.sin(a) * L * t * .95 - t * t * .34, z = -.16 - .32 * t, w = .1 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + t * .88)), .7) + .004, px = -Math.sin(c), py = Math.cos(c); for (const e of [-1, 1]) { pos.push(s * (x + px * w * e), y + py * w * e, z); nor.push(e, f, 0); k.push(2, t, s); } if (i) { const q = b + i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(k, 3)); g.setIndex(ix); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); return g;
}
const TVS = `attribute vec3 aK;uniform mat4 uH,uC;uniform vec3 uEyeP;uniform vec4 uL;uniform float uT,uHk;varying vec3 vN,vV,vP,vK;varying vec2 vQ;
void main(){vK=aK;vQ=normal.xy;vec3 p;if(aK.x<.5){vec4 c=uH*vec4(uEyeP*vec3(aK.z,1.,1.),1.);vec4 mv=viewMatrix*c;mv.xy+=normal.xy*vec2(.044,.025)*(1.+.25*sin(uT*7.+aK.z))*step(.01,uL.x);mv.z+=.05;vP=c.xyz;vN=vec3(0.,0.,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;return;}
mat4 m=aK.x<1.5?uH:uC;p=position;if(aK.x<1.5){p*=uHk;p.y+=.02;}else{float s=sin(uT*1.7+aK.y*2.2+normal.y*.5);p.x*=1.+.07*s;p.z-=.10*s*aK.y;p.y+=.06*aK.y*sin(uT*1.7+.8);p*=step(.01,uL.w);}
vec4 w=m*vec4(p,1.);vP=position;vN=mat3(m)*normal;vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const TFS = `uniform sampler2D uNoise;uniform vec3 uCol,uHot,uDeep;uniform vec4 uL;uniform float uT,uK2;varying vec3 vN,vV,vP,vK;varying vec2 vQ;
void main(){if(vK.x<.5){float d=length(vQ),s=smoothstep(1.,0.,d),e=smoothstep(.5,.1,length(vQ*vec2(1.,1.9)));gl_FragColor=vec4((uCol*s*s*1.1+uHot*e*2.6)*uL.x*uK2,0.);return;}
float n=texture2D(uNoise,vP.xy*.9+vec2(0.,-uT*.25)).r;if(vK.x<1.5){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.5);float a=smoothstep(.0,.10,vK.y)*uL.z*uK2;gl_FragColor=vec4((uCol*(f*1.1+.08+n*.18)+uHot*smoothstep(.75,1.,vK.y)*.5)*a,(.30+.3*f)*a);return;}
float e=1.-abs(vQ.x),r=smoothstep(.0,.55,e+n*.9-.35-vK.y*.35),a=r*smoothstep(0.,.2,vK.y+.08)*smoothstep(1.,.55,vK.y)*uL.w*uK2;float v=smoothstep(.35,.0,abs(vQ.x));gl_FragColor=vec4(uCol*(.10+.5*v*(1.-vK.y)+.35*r*(1.-r)*4.*n)*a,.42*a);}`;
// 몸에 난 금: 영웅의 메시와 뼈대를 그대로 빌려 한 겹 더 그린다
const CVS = `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vP;varying vec3 vN;varying vec3 vV;\nvoid main(){\n#include <skinbase_vertex>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvP=position;vec4 mv=modelViewMatrix*vec4(transformed,1.);vN=normalMatrix*objectNormal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
const CFS = `uniform sampler2D uNoise;uniform vec3 uCol,uHot;uniform vec4 uL;uniform float uT,uK2,uRef;varying vec3 vP,vN,vV;
float cr(vec2 p){vec2 w=vec2(texture2D(uNoise,p*.37).a,texture2D(uNoise,p*.41+.3).a)-.5;float c=texture2D(uNoise,p+w*.16).b;return smoothstep(.115,.012,c);}
void main(){vec3 p=vP/uRef;float ax=abs(p.x);if(ax>.62)discard;float arm=smoothstep(.09,.2,ax)*smoothstep(.3,.62,p.y),chest=smoothstep(.02,.1,uL.z)*smoothstep(.52,.72,p.y),m=max(arm,chest*.9)*smoothstep(1.02,.9,p.y);if(m<.02)discard;
float a=texture2D(uNoise,p.xy*.8+p.z*.6).r,c=cr(vec2(p.x+p.z*.8,p.y)*1.25)*smoothstep(.34,.6,a*.8+m*.3),pu=.6+.4*sin(uT*3.2-p.y*9.+a*4.);float f=.35+.65*max(dot(normalize(vN),normalize(vV)),0.);gl_FragColor=vec4(mix(uCol,uHot,c*c*.35)*c*m*pu*f*uL.y*uK2*1.9+uCol*m*.05*uL.y*uK2*pu,0.);}`;

// ───────────────────────── 형상 하나 ─────────────────────────
const S = {}, v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3();
const EMIT = [[CHEST, .3, 2.05, -.1], [CHEST, -.3, 2.05, -.1], [UA, .6, 2.1, 0], [UA + 1, -.6, 2.1, 0], [FA, 1.1, 1.4, -.1], [FA + 1, -1.1, 1.4, -.1], [ROOT, .15, 1, 0], [ROOT, -.15, .9, 0], [ROOT, 0, .7, .1], [HEAD, .1, 2.7, .1], [HEAD, -.1, 2.7, .1], [HD, 1.45, .7, .2], [HD + 1, -1.45, .7, .2]];
class Actor {
  constructor() {
    this.on = false; this.M = new Float32Array(NB * 16); for (let i = 0; i < NB; i++) this.M[i * 16] = this.M[i * 16 + 5] = this.M[i * 16 + 10] = this.M[i * 16 + 15] = 1; this.p = new Float32Array(NP); this.k = null; this.host = null; this.t = 0; this.e = new Float32Array(5); this.x = this.y = this.z = this.yaw = 0; this.boost = 1; this.acc = 0; this.wob = 0;
    const u = this.u = { uB: { value: this.M }, uSuck: { value: new T.Vector4() }, uT: { value: 0 }, uBias: { value: 0 }, tB: { value: null }, tH: { value: null }, uNoise: shared.uNoise, uCol: { value: new T.Color() }, uDeep: { value: new T.Color() }, uHot: { value: new T.Color() }, uA: { value: 1 }, uForm: { value: 0 }, uBurn: { value: 0 }, uEmb: { value: 1 }, uEye: { value: 1 } };
    const mk = pre => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...u, uPre: { value: pre } }, side: T.DoubleSide, forceSinglePass: true, ...BLEND, depthWrite: !!pre, colorWrite: !pre });
    this.pre = new T.Mesh(new T.BufferGeometry(), mk(1)); this.mesh = new T.Mesh(this.pre.geometry, mk(0)); this.pre.renderOrder = 6; this.mesh.renderOrder = 7; for (const m of [this.pre, this.mesh]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.name = 'demon'; }
  }
  wear(s, color) { this.k = s.k; this.pre.geometry = this.mesh.geometry = s.geo; const u = this.u, L = LOOK[s.k]; u.tB.value = s.tb; u.tH.value = s.th; u.uCol.value.set(color || colorOf(s.k)); u.uDeep.value.set(L.deep); if (color && s.k === 'lord') u.uDeep.value.copy(u.uCol.value).multiplyScalar(.09); u.uHot.value.set(L.hot); }
  start(mode, s, color, scale = 1) { this.wear(s, color); this.seq = MODES[mode]; this.mode = mode; this.t = 0; this.scale = scale; this.on = true; this.boost = 1; this.wob = 0; this.u.uSuck.value.w = 0; this.u.uBurn.value = 0; this.side = 0; this.fit = 1; this.lift = 0; this.hold = false; const sc = G.scene; if (this.mesh.parent !== sc) sc.add(this.pre, this.mesh); }
  stop() { this.on = false; this.host = null; if (this.pre.visible) this.pre.visible = this.mesh.visible = false; }
  /** 카메라에서 볼 때 (x,z)의 뒤·위에 선다. 얼굴은 카메라 쪽, 영웅이 보는 쪽으로 조금 돈다 */
  stand(x, y, z, yaw, back, turn = .55) {
    const c = G.camera.position, dx = c.x - x, dz = c.z - z, far = Math.hypot(dx, dz), ca = far > .5 ? Math.atan2(dx, dz) : CAM_YAW, el = Math.atan2(c.y - y - 1.5, far); let d = wrap(yaw - ca); if (Math.abs(d) > 2.2 && this.side) d = Math.abs(d) * this.side; const tw = clamp(d, -1, 1) * turn; if (!this.side) { this.side = d < 0 ? -1 : 1; this.tw = tw; } this.tw += (tw - this.tw) * .12;
    this.x = x - Math.sin(ca) * back; this.z = z - Math.cos(ca) * back; this.y = y; this.yaw = ca + this.tw; this.tilt = clamp((el - .3) * .66, 0, .42); this.u.uBias.value = el > .5 ? .7 : 0; this.el = el; this.far = far + back;
  }
  step(dt) {
    this.t += dt; const q = this.seq, t = this.hold ? Math.min(this.t, q.dur * .55) : this.t, u = this.u; u.uT.value = (u.uT.value + dt) % 1e3; if (t >= q.dur) { this.stop(); return; }
    const K = q.keys; let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const A = K[i][1], B = K[i + 1][1]; let k = smooth(K[i][0], K[i + 1][0], t); const p = this.p; for (let j = 0; j < NP; j++) p[j] = A[j] + (B[j] - A[j]) * k;
    const E = q.env; i = 0; while (i < E.length - 2 && t >= E[i + 1][0]) i++; k = clamp((t - E[i][0]) / (E[i + 1][0] - E[i][0]), 0, 1); k = 1 - (1 - k) ** 1.6; for (let j = 0; j < 5; j++) this.e[j] = E[i][j + 1] + (E[i + 1][j + 1] - E[i][j + 1]) * k;
    // 살아 있는 떨림: 숨, 고개, 손가락, 울부짖을 때의 진동
    const T_ = u.uT.value, jaw = p[12], sh = (jaw > .5 ? jaw : 0) * .035 + this.wob; p[4] += Math.sin(T_ * 2.1) * .025; p[7] += Math.sin(T_ * 1.7 + 1) * .03; p[9] += Math.sin(T_ * 41) * sh; p[10] += Math.sin(T_ * 1.3) * .05 + Math.sin(T_ * 37) * sh; p[12] += Math.sin(T_ * 29) * sh * 1.6 + (this.mode === 'speak' || this.mode === 'show' ? Math.max(0, Math.sin(T_ * 9) * Math.sin(T_ * 3.1)) * .16 : 0); for (const a of [14, 28]) { p[a + 1] += Math.sin(T_ * 1.9 + a) * .03; p[a + 12] += Math.sin(T_ * 2.7 + a) * .07; p[a + 13] += Math.sin(T_ * 3.3 + a) * .08; }
    this.solve(p); u.uForm.value = this.e[0]; u.uA.value = this.e[1]; u.uEmb.value = this.e[4] * this.boost; u.uEye.value = .85 + .15 * Math.sin(T_ * 23) + (this.boost - 1) * .5; const vis = this.e[0] > .01; if (this.mesh.visible !== vis) this.pre.visible = this.mesh.visible = vis; if (vis) this.smoke(dt);
  }
  solve(p) {
    const M = this.M, s = this.scale * this.e[2] * this.fit; rot(mA, 0, 0, 0, p[2] - this.tilt, 0, p[3], s); rot(mB, 0, 0, 0, 0, this.yaw, 0, 1); mul(mC, 0, mB, 0, mA, 0); mC[12] = this.x; mC[13] = this.y + (this.e[3] + this.lift) * this.scale; mC[14] = this.z; mA.fill(0); mA[0] = mA[5] = mA[10] = mA[15] = 1; mA[13] = p[0]; mA[14] = p[1]; mul(M, 0, mC, 0, mA, 0);
    rot(mA, 0, 1.22, -.03, p[4], p[5], p[6]); mul(M, 16, M, 0, mA, 0); rot(mA, 0, 2.12, -.03, p[7], p[8], 0); mul(M, 32, M, 16, mA, 0); rot(mA, 0, 2.4, .1, p[9], p[10], p[11], 1.2); mul(M, 48, M, 32, mA, 0); rot(mA, 0, 2.47, .24, Math.max(0, p[12]), 0, 0); mul(M, 64, M, 48, mA, 0);
    const lan = this.k === 'lancer', cy = HC[1] + (lan ? .6 : .1), cz = HC[2] - (lan ? .12 : .2); rot(mA, 0, cy, cz, 0, 0, this.u.uT.value * (lan ? .5 : .22), lan ? 1 + .05 * Math.sin(this.u.uT.value * 6) : 1); mul(M, XB * 16, M, 48, mA, 0);
    for (let i = 0; i < 2; i++) this.arm(p, 14 + i * 14, i);
  }
  /** 손목 자리로 팔을 굽힌다. 왼팔 좌표로 풀고 오른쪽은 x를 뒤집는다 */
  arm(p, a, i) {
    let dx = p[a] - SH[0], dy = p[a + 1] - SH[1], dz = p[a + 2] - SH[2], d = Math.hypot(dx, dy, dz) || 1; const D = clamp(d, .25, LA + LB - .01); dx /= d; dy /= d; dz /= d; let ex = p[a + 3], ey = p[a + 4], ez = p[a + 5]; const q = ex * dx + ey * dy + ez * dz; ex -= dx * q; ey -= dy * q; ez -= dz * q; const l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
    const c = (LA * LA + D * D - LB * LB) / (2 * D), h = Math.sqrt(Math.max(1e-4, LA * LA - c * c)), Ex = SH[0] + dx * c + ex * h, Ey = SH[1] + dy * c + ey * h, Ez = SH[2] + dz * c + ez * h, Wx = SH[0] + dx * D, Wy = SH[1] + dy * D, Wz = SH[2] + dz * D;
    frame(mA, SH[0], SH[1], SH[2], Ex - SH[0], Ey - SH[1], Ez - SH[2], ex, ey, ez); mul(mB, 0, mA, 0, IU, 0); this.put(UA + i, i); frame(mA, Ex, Ey, Ez, Wx - Ex, Wy - Ey, Wz - Ez, ex, ey, ez); mul(mB, 0, mA, 0, IF, 0); this.put(FA + i, i);
    frame(mD, Wx, Wy, Wz, p[a + 6], p[a + 7], p[a + 8], -p[a + 9], -p[a + 10], -p[a + 11], true); mul(mB, 0, mD, 0, IH, 0); this.put(HD + i, i); rot(mA, 0, .195, 0, 0, 0, p[a + 12]); mul(mE, 0, mD, 0, mA, 0); mul(mB, 0, mE, 0, IH, 0); this.put(FI + i, i); rot(mA, .052, .403, 0, 0, 0, p[a + 13]); mul(mC, 0, mE, 0, mA, 0); mul(mB, 0, mC, 0, IH, 0); this.put(FT + i, i); rot(mA, 0, .052, -.104, p[a + 12] * -.25, 0, p[a + 12] * .5 + .1); mul(mC, 0, mD, 0, mA, 0); mul(mB, 0, mC, 0, IH, 0); this.put(TH + i, i);
  }
  put(b, i) { if (i) { mB[1] = -mB[1]; mB[2] = -mB[2]; mB[4] = -mB[4]; mB[8] = -mB[8]; mB[12] = -mB[12]; } mul(this.M, b * 16, this.M, 16, mB, 0); }
  /** 뼈 b에 붙은 점(모델 좌표)의 월드 자리 */
  at(o, b, x, y, z) { const M = this.M, i = b * 16; o.x = M[i] * x + M[i + 4] * y + M[i + 8] * z + M[i + 12]; o.y = M[i + 1] * x + M[i + 5] * y + M[i + 9] * z + M[i + 13]; o.z = M[i + 2] * x + M[i + 6] * y + M[i + 10] * z + M[i + 14]; return o; }
  smoke(dt) {
    if (!G.fx) return; this.acc += dt * (this.mode === 'speak' ? 12 : 34) * this.e[0]; let n = 0; while (this.acc > 1 && n++ < 5) { this.acc -= 1; const e = EMIT[(R() * EMIT.length) | 0]; this.at(v1, e[0], e[1] + rr(-.12, .12), e[2] + rr(-.15, .15), e[3] + rr(-.1, .1)); if (this.u.uSuck.value.w > .02) { v2.set(this.u.uSuck.value.x, this.u.uSuck.value.y, this.u.uSuck.value.z); v1.lerp(v2, R() * this.u.uSuck.value.w); }
      S.x = v1.x; S.y = v1.y; S.z = v1.z; S.vx = rr(-.25, .25); S.vz = rr(-.25, .25); S.floor = undefined; if (R() < .55) { S.sprite = 'smoke'; S.color = LOOK[this.k].deep; S.vy = rr(.3, .9); S.life = rr(.5, 1); S.size = .3 * this.scale; S.size1 = .85 * this.scale; S.intensity = 1.1 * this.e[1]; S.add = .85; S.grav = 0; S.drag = 1; S.spin = rr(-1, 1); S.stretch = 0; } else { S.sprite = 'glow'; S.color = this.hex; S.vy = rr(.6, 1.9); S.life = rr(.45, .95); S.size = rr(.035, .075); S.size1 = 0; S.intensity = 4.5; S.add = 1; S.grav = 0; S.drag = .6; S.spin = 0; S.stretch = 0; } G.fx.spawn(S); }
    if (n >= 5) this.acc = 0;
  }
  setHex(h) { this.hex = h; }
}
/** 뿔·귀까지의 키(머리 1.2배 포함). 선택 화면 구도를 맞출 때 쓴다 */
const TALL = { knight: 3.4, mage: 3.75, rogue: 3.6, gunner: 3.35, witch: 3.8, lancer: 3.85 };

// ───────────────────────── 본체 ─────────────────────────
export function createDemon() {
  let mine = null, prey = null, req = 0, sw = null, lastT = 0; const fx = () => G.fx, snd = (n, o) => { try { G.audio?.play?.(n, o); } catch { /* 소리가 없어도 그만 */ } };
  const actor = w => w ? (prey ??= new Actor()) : (mine ??= new Actor()), okHost = h => !!(h && h.cls && LOOK[h.cls] && Number.isFinite(h.x) && Number.isFinite(h.z));
  const gone = h => !h || h.dead && h === G.hero || h.rig?.object && !h.rig.object.parent;
  const heroTop = h => (h.y || 0) + (h.rig?.height || 1.8);

  // ── 미리 읽기 ──
  /** 고른 직업의 악마를 읽어 둔다. lord: 보스의 악마(swallow에 쓴다)도. 나머지는 내려놓는다 */
  async function preload(cls, { lord = false, keep = [] } = {}) {
    const want = [LOOK[cls] ? cls : null, lord ? 'lord' : null, ...keep].filter(Boolean); try { const list = await Promise.all(want.map(skin)); for (const a of [mine, prey]) if (a && !a.on) a.k = null; if (!ta.on) ta.k = null; for (const k of [...skins.keys()]) if (!want.includes(k) && !used(k)) dropSkin(k);
      warm(list); return true; } catch (e) { console.warn('악마 모델 없음:', String(e).slice(0, 80)); return false; }
  }
  const used = k => k === 'lord' && !!sw || mine?.k === k || prey?.k === k || ta.k === k || k === G.hero?.cls;
  /** 첫 등장 때 멈칫하지 않게 셰이더와 텍스처를 미리 올린다 */
  function warm(list) { const g = G.gfx, r = g?.renderer; if (!r || g.lost) return; try { for (const s of list) { r.initTexture(s.tb); r.initTexture(s.th); } if (warm.done || mine?.on) return; const a = actor(0); a.wear(list[0]); const t = r.getRenderTarget(); r.setRenderTarget(g.rt); G.scene.add(a.pre, a.mesh); a.pre.visible = a.mesh.visible = true; r.compile(a.pre, G.camera, G.scene); r.compile(a.mesh, G.camera, G.scene); a.pre.visible = a.mesh.visible = a.on; r.setRenderTarget(t); warm.done = true; } catch { /* 처음 그릴 때 컴파일된다 */ } }

  // ── 솟아오르기 ──
  /** 영웅 뒤에서 악마가 솟는다. opt: host{cls,rig,x,y,z,yaw}(없으면 G.hero), scale, color, quiet(소리 없이), hold(clear까지 머문다) */
  function rise(mode = 'level', opt = {}) {
    const h = opt.host || G.hero, my = ++req; if (mine?.on && mine.host !== h) mine.stop(); if (!okHost(h) || h.dead || !G.scene || !G.camera) return false; if (sw && mode !== 'devour') return false; const s = skins.get(h.cls), t0 = performance.now();
    if (!s) { skin(h.cls).then(() => { trim(k => k === h.cls || used(k)); if (my === req && !gone(h) && performance.now() - t0 < (opt.host ? 9000 : 350)) rise(mode, opt); }).catch(() => {}); if (!opt.host) flare(mode, h, opt); return true; }
    const m = mode === 'speak' && opt.host ? 'show' : MODES[mode] ? mode : 'level', a = actor(0), col = opt.color || colorOf(h.cls); a.setHex(col); a.start(m, s, col, opt.scale || 1); a.host = h; a.own = !opt.host; a.hold = !!opt.hold; follow(a); flare(m, h, opt); return true;
  }
  /** 바닥과 빛, 소리 */
  function flare(m, h, opt) {
    const f = fx(), c = opt.color || colorOf(h.cls), y = h.y || 0; if (!opt.quiet) snd(m === 'speak' || m === 'show' ? 'whisper' : 'demonRise', m === 'speak' ? { vol: .7 } : undefined); if (!f || m === 'speak') return; const big = m !== 'show';
    f.decal('crack', h.x, h.z, { size: big ? 2.1 : 1.5, color: c, life: big ? 1.7 : 3.4, y: y + .03 }); f.light(h.x - Math.sin(CAM_YAW) * .6, y + 2.4, h.z - Math.cos(CAM_YAW) * .6, { color: c, intensity: big ? 46 : 22, dist: 9, life: big ? 1.1 : 2.6 }); if (!big) return;
    f.decal('ring', h.x, h.z, { size: m === 'ult' ? 4.6 : 3.4, color: c, life: .5 }); f.shock(h.x, y + 1.6, h.z, { radius: m === 'ult' ? 6 : 4, strength: m === 'ult' ? .75 : .45, life: .5 }); f.burst('embers', h.x, y + .4, h.z, { color: c });
  }
  function follow(a) {
    const h = a.host, q = a.seq; if (!h) return; a.stand(h.x, h.y || 0, h.z, h.yaw || 0, q.back, a.mode === 'show' ? .25 : .55);
    if (a.mode === 'show') { const c = G.camera, H = Math.tan(c.fov * Math.PI / 360), pit = Math.asin(clamp(-c.matrixWorld.elements[9], -1, 1)), top = c.position.y + a.far * Math.tan(pit + Math.atan(H)), w = H * c.aspect * a.far, room = top - heroTop(h), tall = TALL[h.cls] || 3.5; a.fit = clamp(Math.min((top - (h.y || 0) + .42) / tall, w / 1.45), .5, 1.05); a.lift = Math.min(.6, top - .06 - (h.y || 0) - tall * a.fit); const sd = .62 * a.fit * clamp(1.35 - room, 0, 1), ca = Math.atan2(c.position.x - h.x, c.position.z - h.z); a.x += Math.cos(ca) * sd; a.z -= Math.sin(ca) * sd; } else if (a.mode === 'speak') a.lift = .35;
  }

  // ── 삼키기 / 태우기 ──
  /** 쓰러진 보스의 악마를 삼키거나(eat) 태운다(burn). opt: color, lord. 끝나면 풀리는 약속 */
  async function swallow(x, z, kind = 'eat', opt = {}) {
    if (sw) sw.end(); const h = opt.host || G.hero; if (!okHost(h) || !G.scene) return; let load = false; await Promise.race([Promise.all([skin('lord'), skin(h.cls)]).then(() => { load = true; }, () => {}), new Promise(r => setTimeout(r, 4000))]); if (!load || h.dead && h === G.hero) return; if (sw) sw.end();
    return new Promise(ok => {
      const lord = !!opt.lord, eat = kind !== 'burn', a = actor(1), c = opt.color || (lord ? colorOf('lord') : '#9ed06a'), k = lord ? 1.22 : .95; mine?.stop(); req++; a.setHex(c); a.start(eat ? 'tear' : 'nail', skins.get('lord'), c, k); a.host = h;
      sw = { t: 0, x, z, y: opt.y || 0, h, eat, lord, c, own: !opt.host, hc: colorOf(h.cls), dur: eat ? 3.35 : 3.15, st: 0, zap: 0, id: 0, end() { if (!sw) return; clearInterval(this.id); sw = null; prey?.stop(); ok(); } };
      const me = sw; lastT = performance.now(); me.id = setInterval(() => { if (performance.now() - lastT > 5000) me.end(); }, 1000); /* 게임이 멈춰도 약속은 풀린다 */
      const f = fx(); snd(eat ? 'devour' : 'ashburn', { x, z }); if (f) { f.decal('crack', x, z, { size: 2.6 * k, color: c, life: 3 }); f.decal('ring', x, z, { size: 5 * k, color: c, life: .7 }); f.shock(x, 1, z, { radius: 7, strength: .9, life: .6 }); f.burst('slam', x, .1, z, { scale: .8 }); f.light(x, 2, z, { color: c, intensity: 50, dist: 10, life: 1.6 }); } G.shake?.(.8);
    });
  }
  const chest = (o, h) => { o.set(h.x, (h.y || 0) + (h.rig?.height || 1.8) * .68, h.z); return o; };
  function swStep(dt) {
    const s = sw, h = s.h, a = prey, f = fx(); s.t += dt; const t = s.t; if (gone(h) || s.own && h !== G.hero) { s.end(); mine?.stop(); return; } const u = a.u, dx = h.x - s.x, dz = h.z - s.z, D = Math.hypot(dx, dz) || 1, face = Math.atan2(dx, dz);
    if (s.eat) {
      const drag = smooth(.95, 2.2, t), near = Math.max(0, 1 - 1.25 / D), k = drag * near; a.stand(s.x + dx * k, s.y, s.z + dz * k, face, 0, .8); chest(v3, h); if (mine?.on) { mine.at(v2, HEAD, MOUTH[0], MOUTH[1], MOUTH[2]); v3.lerp(v2, smooth(1.5, 1.95, t) * .9); } const w = smooth(.75, 2.36, t); u.uSuck.value.set(v3.x, v3.y, v3.z, D > 4 ? w * w * 1.1 : w * w); a.wob = .02 + .05 * smooth(.6, 1.6, t); a.step(dt);
      // 가슴에서 뻗은 사슬 같은 번개가 악마를 끌어당긴다
      s.zap -= dt; if (f && t > .55 && t < 2.35 && s.zap <= 0) { s.zap = .085; const e = EMIT[(R() * EMIT.length) | 0]; a.at(v1, e[0], e[1], e[2], e[3]); v1.lerp(v3, w * .8); if (R() < .72) f.lightning(v3, v1, { color: s.hc, width: .10, life: .16, jag: .35, branches: 0, intensity: 2.6 }); for (let i = 0; i < 3; i++) { const q = R(); S.sprite = 'streak'; S.x = v1.x + rr(-.4, .4); S.y = v1.y + rr(-.4, .4); S.z = v1.z + rr(-.4, .4); const L = rr(.22, .4); S.vx = (v3.x - S.x) / L; S.vy = (v3.y - S.y) / L; S.vz = (v3.z - S.z) / L; S.life = L; S.size = .07; S.size1 = .03; S.color = q < .6 ? s.c : s.hc; S.intensity = 4; S.grav = S.drag = 0; S.stretch = 2.4; S.add = 1; S.spin = 0; S.floor = undefined; f.spawn(S); } }
      if (s.st < 1 && t > 1.28) { s.st = 1; const m = actor(0), sk = skins.get(h.cls); if (sk) { m.setHex(s.hc); m.start('devour', sk, s.hc, 1.08); m.host = h; m.own = s.own; follow(m); snd('demonRise', { vol: .8 }); f?.decal('crack', h.x, h.z, { size: 2.2, color: s.hc, life: 2.4 }); f?.light(h.x, 2.4, h.z, { color: s.hc, intensity: 40, dist: 9, life: 1.2 }); } }
      if (s.st < 2 && t > 2.36) { s.st = 2; a.stop(); G.shake?.(1.1); if (mine?.on) mine.boost = 1.35; if (f) { f.shock(v3.x, v3.y, v3.z, { radius: 6, strength: 1.1, life: .5 }); S.sprite = 'flare'; S.x = v3.x; S.y = v3.y; S.z = v3.z; S.vx = S.vy = S.vz = 0; S.life = .34; S.size = 2.6; S.size1 = .5; S.color = s.hc; S.intensity = 3; S.grav = S.drag = S.stretch = S.spin = 0; S.add = 1; S.floor = undefined; f.spawn(S); S.sprite = 'ring'; S.size = .4; S.size1 = 3.4; S.life = .4; S.intensity = 1.6; f.spawn(S); f.burst('embers', v3.x, v3.y, v3.z, { color: s.hc }); f.decal('ring', h.x, h.z, { size: 5.5, color: s.hc, life: .6 }); f.light(v3.x, v3.y + .6, v3.z, { color: s.hc, intensity: 42, dist: 10, life: .8 }); f.burst('souls', v3.x, v3.y, v3.z, { color: s.c }); } }
    } else {
      a.stand(s.x, s.y, s.z, face, 0, .4); a.wob = .015 + .05 * smooth(.8, 1.4, t); a.step(dt); const b = smooth(1.15, 2.85, t); u.uBurn.value = b * 1.02;
      if (s.st < 1 && t > .84) { s.st = 1; G.shake?.(.9); if (f) { const L = '#ffe3a0'; for (let i = 0; i < 5; i++) { const n = NAIL[i]; a.at(v1, n[0], n[1], n[2], n[3]); v2.set(v1.x + rr(-.5, .5) - .6, v1.y + 7, v1.z + rr(-.5, .5) - .6); f.lightning(v2, v1, { color: L, width: i ? .10 : .17, life: 1.5 + i * .06, jag: 0, branches: 0, intensity: 2.2, delay: i * .045 }); f.spawn({ sprite: 'flare', x: v1.x, y: v1.y, z: v1.z, size: .9, size1: .4, life: .5, color: L, intensity: 2.6, delay: i * .045 }); } f.beam(s.x, s.z, { color: L, height: 9, width: .8 * a.scale, life: 2 }); f.burst('holy', s.x, .3, s.z, { color: L, scale: .7 }); f.decal('rune', s.x, s.z, { size: 2.4 * a.scale, color: L, life: 2.2, intensity: .8 }); f.shock(s.x, 1.6, s.z, { radius: 7, strength: 1, life: .5 }); f.light(s.x, 3, s.z, { color: L, intensity: 22, dist: 10, life: 2.4 }); } }
      s.zap -= dt; if (f && t > 1.1 && t < 2.95 && s.zap <= 0) { s.zap = .022; for (let i = 0; i < 2; i++) { const e = EMIT[(R() * EMIT.length) | 0], y = b * 3 + rr(-.5, .4); a.at(v1, e[0], e[1] + rr(-.2, .2), clamp(y, .3, 2.9), e[3]); S.x = v1.x; S.y = v1.y; S.z = v1.z; S.vx = rr(-.5, .5); S.vz = rr(-.5, .5); S.floor = undefined; S.stretch = 0; if (R() < .5) { S.sprite = 'smoke'; S.color = '#4a4642'; S.vy = rr(.7, 1.8); S.life = rr(.8, 1.6); S.size = .16; S.size1 = .7; S.intensity = .8; S.add = 0; S.grav = 0; S.drag = .7; S.spin = 1; } else { S.sprite = R() < .5 ? 'flame' : 'glow'; S.color = '#ff8a3a'; S.vy = rr(1, 2.8); S.life = rr(.35, .9); S.size = S.sprite === 'flame' ? .34 : .06; S.size1 = 0; S.intensity = S.sprite === 'flame' ? 1.4 : 5; S.add = 1; S.grav = 0; S.drag = .4; S.spin = 0; } f.spawn(S); } }
      if (s.st < 2 && t > 2.82) { s.st = 2; a.stop(); if (f) { f.decal('scorch', s.x, s.z, { size: 2, life: 9, color: '#ff8a4a', intensity: .5 }); for (let i = 0; i < 34; i++) { S.sprite = i % 3 ? 'feather' : 'glow'; S.x = s.x + rr(-1, 1); S.y = rr(1.2, 3.4); S.z = s.z + rr(-1, 1); S.vx = rr(-.5, .5); S.vy = rr(-.1, .8); S.vz = rr(-.5, .5); S.life = rr(1.1, 2.4); S.size = i % 3 ? rr(.06, .12) : .05; S.size1 = i % 3 ? S.size * .7 : 0; S.color = i % 3 ? '#6b6560' : '#ff9a4a'; S.intensity = i % 3 ? .9 : 4; S.grav = -.55; S.drag = 1.2; S.add = i % 3 ? 0 : 1; S.spin = rr(-3, 3); S.stretch = 0; S.floor = .04; f.spawn(S); } } }
    }
    if (sw === s && t >= s.dur) s.end();
  }

  // ── 타락 ──
  const ta = { n: 0, host: null, k: null, on: false, L: new T.Vector4(), foot: 0, fx: 0, fz: 0, pool: 0, ember: 0 }; let tm = null, cm = null;
  function taint(n = 0, opt = {}) { ta.n = clamp(Math.round(n) || 0, 0, 3); const h = opt.host || null; if (h !== ta.host || !ta.n) hideTaint(); ta.host = h; }
  function hideTaint() { ta.on = false; if (tm) tm.visible = false; if (cm) { cm.visible = false; cm.parent?.remove(cm); cm.rig = null; } ta.L.set(0, 0, 0, 0); }
  function build() {
    const u = ta.u = { uH: { value: new T.Matrix4() }, uC: { value: new T.Matrix4() }, uEyeP: { value: new T.Vector3() }, uL: { value: ta.L }, uT: shared.uTime, uHk: { value: .5 }, uNoise: shared.uNoise, uCol: { value: new T.Color() }, uHot: { value: new T.Color() }, uDeep: { value: new T.Color() }, uK2: { value: 1 }, uRef: { value: 1.8 } };
    tm = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ vertexShader: TVS, fragmentShader: TFS, uniforms: u, side: T.DoubleSide, forceSinglePass: true, ...BLEND, depthWrite: false })); tm.frustumCulled = false; tm.matrixAutoUpdate = false; tm.renderOrder = 9; tm.visible = false; tm.name = 'taint';
    ta.cmat = new T.ShaderMaterial({ vertexShader: CVS, fragmentShader: CFS, uniforms: u, ...BLEND, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  }
  /** 영웅의 메시·뼈대를 빌린 겹. 영웅이 바뀌면 다시 만든다 */
  function shell(rig) { if (cm && cm.rig === rig) return; if (cm) cm.parent?.remove(cm); cm = new T.SkinnedMesh(rig.mesh.geometry, ta.cmat); cm.bindMode = 'detached'; cm.bind(rig.mesh.skeleton, IDM); cm.bindMatrixInverse.identity(); cm.boundingSphere = BIG; cm.boundingBox = BOX; cm.frustumCulled = false; cm.matrixAutoUpdate = false; cm.renderOrder = 8; cm.name = 'taint'; cm.rig = rig; }
  function boneTo(o, M, b, c, k) { const e = o.elements, i = b * 16; for (let a = 0; a < 3; a++) { const l = Math.hypot(M[i + a * 4], M[i + a * 4 + 1], M[i + a * 4 + 2]) || 1; for (let r = 0; r < 3; r++) e[a * 4 + r] = M[i + a * 4 + r] / l * k; } e[12] = c ? c.x : M[i + 12]; e[13] = c ? c.y : M[i + 13]; e[14] = c ? c.z : M[i + 14]; e[3] = e[7] = e[11] = 0; e[15] = 1; }
  function taStep(dt) {
    const h = ta.host || G.hero; if (!ta.n || !okHost(h) || gone(h) || !h.rig?.core?.M || !h.rig.head) { if (ta.on) hideTaint(); return; } const s = skins.get(h.cls); if (!s) { if (ta.want !== h.cls) { ta.want = h.cls; skin(h.cls).catch(() => {}); } return; }
    if (!tm) build(); const u = ta.u, L = ta.L, n = ta.n, busy = mine?.on && mine.mode !== 'speak' ? 0 : 1, e = Math.min(1, dt * 4), rig = h.rig; if (ta.k !== h.cls || !ta.on) { ta.k = h.cls; ta.on = true; tm.geometry = s.crown; const q = LOOK[h.cls]; u.uCol.value.set(colorOf(h.cls)); u.uHot.value.set(q.hot); u.uDeep.value.set(q.deep); u.uEyeP.value.fromArray(q.eye); u.uHk.value = HK[h.cls] || .4; }
    L.x += ((n > 2 ? 1.5 : n > 1 ? 1.2 : 1) - L.x) * e; L.y += ((n > 2 ? 1.25 : n > 1 ? .8 : 0) - L.y) * e; L.z += ((n > 2 ? .8 : 0) * busy - L.z) * e; L.w += ((n > 2 ? .75 : 0) * busy - L.w) * e;
    const see = rig.mesh.visible && !rig.dead, k = (rig.height || 1.8) / 1.8; u.uK2.value = (rig.a ?? 1) < 1 ? .45 : 1; u.uRef.value = 1.8; if (tm.parent !== G.scene) G.scene.add(tm); tm.visible = see && !(mine?.on && mine.u.uBias.value > 0 && mine.mode !== 'speak' && L.w < .06); rig.head(v1); boneTo(u.uH.value, rig.core.M, 3, v1, k); const q = rig.core.che, ds = rig.D.s; v2.set(q.x * ds, q.y * ds, q.z * ds); boneTo(u.uC.value, rig.core.M, 2, v2, k);
    if (n > 1 && rig.mesh.isSkinnedMesh) { shell(rig); if (cm.parent !== G.scene) G.scene.add(cm); cm.visible = see; } else if (cm) cm.visible = false;
    if (!fx() || !see || dt <= 0) return; const f = fx(), dx = h.x - ta.fx, dz = h.z - ta.fz, d = Math.hypot(dx, dz), y = h.y || 0;
    if (d > .62) { ta.fx = h.x; ta.fz = h.z; ta.pool = .5; ta.foot ^= 1; if (d < 3) { const a = Math.atan2(dx, dz), o = ta.foot ? .14 : -.14; f.decal('scorch', h.x + Math.cos(a) * o, h.z - Math.sin(a) * o, { size: .24 + n * .05, life: 1.6 + n * .5, intensity: .8, color: colorOf(ta.k), y: y + .022 }); if (n > 1) spark(h.x, y + .08, h.z, .5); } }
    ta.pool -= dt; if (ta.pool <= 0) { ta.pool = 3.2; f.decal('scorch', h.x, h.z, { size: .5 + n * .16, life: 4.2, fadeIn: .6, intensity: .8, color: colorOf(ta.k), y: y + .021 }); }
    if (n > 1) { ta.ember += dt * (n > 2 ? 7 : 4); if (ta.ember > 1) { ta.ember = 0; const M = rig.core.M, i = (R() < .5 ? 6 : 7) * 16; spark(M[i + 12] + rr(-.08, .08), M[i + 13] + .06, M[i + 14] + rr(-.08, .08), 1); } }
  }
  function spark(x, y, z, k) { S.sprite = 'glow'; S.x = x; S.y = y; S.z = z; S.vx = rr(-.2, .2); S.vy = rr(.35, .9) * k; S.vz = rr(-.2, .2); S.life = rr(.5, 1); S.size = rr(.03, .055); S.size1 = 0; S.color = colorOf(ta.k); S.intensity = 4; S.add = 1; S.grav = 0; S.drag = .5; S.spin = S.stretch = 0; S.floor = undefined; G.fx.spawn(S); }

  return {
    rise, swallow, taint, preload,
    /** 지금 솟아 있는 연출('ult' …) 또는 null */ get busy() { return sw ? 'swallow' : mine?.on ? mine.mode : null; },
    update(dt) { lastT = performance.now(); if (!(dt >= 0)) return; dt = Math.min(dt, .06); if (sw) swStep(dt); if (mine?.on) { const h = mine.host; if (gone(h) || mine.own && h !== G.hero) mine.stop(); else { follow(mine); mine.step(dt); } } taStep(dt); },
    /** 지역 이동·죽음·직업 바꾸기: 솟은 형상과 삼키기 연출을 바로 거둔다. 타락 단계는 남는다 */
    clear() { req++; if (sw) sw.end(); mine?.stop(); prey?.stop(); if (ta.host) { ta.host = null; ta.n = 0; } hideTaint(); ta.pool = 0; },
  };
}
const NAIL = [[CHEST, 0, 1.75, .2], [HD, 1.4, .85, .12], [HD + 1, -1.4, .85, .12], [CHEST, .3, 2.05, .1], [CHEST, -.3, 2.05, .1]], HK = { knight: .34, mage: .4, rogue: .36, gunner: .4, witch: .4, lancer: .42 };
const IDM = new T.Matrix4(), BIG = new T.Sphere(new T.Vector3(), 1e4), BOX = new T.Box3(new T.Vector3(-1e3, -1e3, -1e3), new T.Vector3(1e3, 1e3, 1e3));
