// 렌더러, 카메라, 조명, 후처리, 공용 재질(uber). 담당 1
//
// ── 빛 세기 기준(다른 모듈이 숫자를 고를 때) ──
//   setMood의 ambientI·sunI는 three.js 조명 세기 그대로(3.14가 '흰 물체가 완전히 밝음'), lampI는 점광원 칸델라.
//   라이트맵의 '선형광'은 1 = 흰 물체가 완전히 밝게 보이는 정도(0~4). shared.uLMk.value로 전체 배율 조절.
//   어두운 던전 권장값: ambientI .7~1.5, sunI 1~2.6, lampI 6~14, 횃불 바로 옆 라이트맵 1.5~3.5
// ── uber 재질의 정점 속성 aMat ──
//   x 거칠기, y 금속, z 발광배율. z가 음수면 '무기 발광 칸'으로, 정점색 대신 uGlow 색으로 -z배 빛난다.
//   uGlow는 기본으로 재질 전체에 약한 테두리빛으로도 걸린다(무기가 따로 떨어진 메시일 때). 몸과 무기가 한 메시면 u.uGlowAll.value=0 으로 끈다.
import * as T from 'three';
import { G, CAM_YAW, clamp, damp } from './core.js';
import { view } from './meshpack.js';
import { reviveTextures } from './tex.js';

const PITCH = 52 * Math.PI / 180, FOV = 30, TAN = Math.tan(FOV * Math.PI / 360);
const V4 = (...a) => new T.Vector4(...a), black1 = (() => { const t = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();

// ───────────────────────── 이어지는 노이즈 텍스처(R 넓은 구름, G 다른 구름, B 세포 무늬, A 고운 구름) ─────────────────────────
function makeNoise(N = 256) {
  let s = 1234567; const rnd = () => { s = Math.imul(s ^ s >>> 15, 1 | s); s = s + Math.imul(s ^ s >>> 7, 61 | s) ^ s; return ((s ^ s >>> 14) >>> 0) / 4294967296; };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = P => { const g = new Float32Array(P * P * 2); for (let i = 0; i < P * P; i++) { const a = rnd() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
    const out = new Float32Array(N * N), K = P / N; for (let y = 0; y < N; y++) { const fy = y * K, y0 = Math.floor(fy), ty = fy - y0, y1 = (y0 + 1) % P, v = fade(ty); for (let x = 0; x < N; x++) { const fx = x * K, x0 = Math.floor(fx), tx = fx - x0, x1 = (x0 + 1) % P, u = fade(tx);
      const a = (y0 * P + x0) * 2, b = (y0 * P + x1) * 2, c = (y1 * P + x0) * 2, d = (y1 * P + x1) * 2;
      const n0 = g[a] * tx + g[a + 1] * ty, n1 = g[b] * (tx - 1) + g[b + 1] * ty, n2 = g[c] * tx + g[c + 1] * (ty - 1), n3 = g[d] * (tx - 1) + g[d + 1] * (ty - 1);
      out[y * N + x] = (n0 + (n1 - n0) * u) * (1 - v) + (n2 + (n3 - n2) * u) * v; } } return out; };
  const fbm = (P, oct) => { const o = new Float32Array(N * N); let a = 1; for (let i = 0; i < oct; i++) { const p = perlin(P << i); for (let j = 0; j < o.length; j++) o[j] += p[j] * a; a *= .52; } return o; };
  const cell = P => { const px = new Float32Array(P * P), py = new Float32Array(P * P); for (let i = 0; i < P * P; i++) { px[i] = rnd(); py[i] = rnd(); } const o = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x * P / N, fy = y * P / N, cx = Math.floor(fx), cy = Math.floor(fy); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((cy + j + P) % P) * P + (cx + i + P) % P, dx = cx + i + px[k] - fx, dy = cy + j + py[k] - fy, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } o[y * N + x] = Math.sqrt(b) - Math.sqrt(a); } return o; };
  const ch = [fbm(4, 5), fbm(4, 5), cell(9), fbm(16, 4)], data = new Uint8Array(N * N * 4);
  ch.forEach((c, k) => { let lo = 1e9, hi = -1e9; for (const v of c) { if (v < lo) lo = v; if (v > hi) hi = v; } const m = (hi + lo) / 2, r = (hi - lo) / 2 * (k === 2 ? 1 : .82); for (let i = 0; i < c.length; i++) data[i * 4 + k] = clamp(((c[i] - m) / r * .5 + .5) * 255, 0, 255); });
  const t = new T.DataTexture(data, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** 셰이더 공용 유니폼 */
export const shared = {
  uTime: { value: 0 }, uHero: { value: new T.Vector3() }, uHeroV: { value: new T.Vector3() }, uLM: { value: black1 }, uLMR: { value: V4(0, 0, 1e-6, 1e-6) }, uLMk: { value: 1 },
  uDark: { value: new T.Vector2(10, 19) }, uFogC: { value: new T.Color('#0a0e14') }, uNoise: { value: null }, uQ: { value: 1 }, uAmb: { value: new T.Color() }, uLamp: { value: V4(1, .8, .6, 1) },
  uFxL: { value: [V4(0, -99, 0, 1), V4(0, -99, 0, 1), V4(0, -99, 0, 1)] }, uFxC: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] },
};
/** 셰이더 조각: 라이트맵, 장면 빛 근사(파티클·데칼용), 거리 어둠 */
export const GLSL = {
  uniforms: `uniform float uTime;uniform vec3 uHero;uniform sampler2D uLM;uniform vec4 uLMR;uniform float uLMk;uniform vec2 uDark;uniform vec3 uFogC;uniform sampler2D uNoise;uniform float uQ;uniform vec3 uAmb;uniform vec4 uLamp;uniform vec4 uFxL[3];uniform vec3 uFxC[3];`,
  fn: `vec3 lmAt(vec2 p){vec3 t=textureLod(uLM,(p-uLMR.xy)*uLMR.zw,0.).rgb;return t*t*4.*uLMk;}
float farDark(vec3 p){return smoothstep(uDark.x,uDark.y,distance(p.xz,uHero.xz));}
vec3 sceneLight(vec3 p){vec3 c=uAmb+lmAt(p.xz)*.85;float d=distance(p,uHero+vec3(.3,2.2,.3));c+=uLamp.rgb*uLamp.w*pow(clamp(1.-d/11.,0.,1.),2.)*.8;for(int i=0;i<3;i++){float e=distance(p,uFxL[i].xyz)/uFxL[i].w;c+=uFxC[i]*pow(clamp(1.-e,0.,1.),2.)*.12;}return c;}`,
};
const sharedKeys = ['uTime', 'uHero', 'uLM', 'uLMR', 'uLMk', 'uDark', 'uFogC', 'uNoise', 'uQ', 'uAmb', 'uLamp', 'uFxL', 'uFxC'];
export const sharedU = (o = {}) => { for (const k of sharedKeys) o[k] = shared[k]; return o; };

// ───────────────────────── uber 재질 ─────────────────────────
const optsOf = new WeakMap(), patched = new Map(), white1 = (() => { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(), flat1 = (() => { const t = new T.DataTexture(new Uint8Array([128, 128, 210, 255]), 1, 1); t.needsUpdate = true; return t; })();
const VS_HEAD = `
attribute vec3 aMat; attribute float aFade;
varying vec3 vWP; varying vec3 vRest; varying vec4 vMat;
`;
const FS_HEAD = `
varying vec3 vWP; varying vec3 vRest; varying vec4 vMat;
${GLSL.uniforms}
uniform vec3 uHeroV; uniform vec4 uFlash; uniform vec4 uTint; uniform float uDis; uniform vec3 uDisCol; uniform vec3 uGlow; uniform float uGlowAll; uniform vec4 uRim; uniform float uGhost;
#ifdef UB_TILED
uniform sampler2D uAlb; uniform sampler2D uNr; uniform float uTileS; uniform vec3 uTileTint;
#endif
vec3 lmAt(vec2 p){vec3 t=texture2D(uLM,(p-uLMR.xy)*uLMR.zw).rgb;return t*t*4.*uLMk;}
float ubIGN(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float ubLum(vec3 c){return dot(c,vec3(.3,.55,.15));}
`;
// 맨 앞: 투시 구멍, 디졸브, 점묘 투명
const FS_CUT = `
float ubDisEdge=0.; float ubIgn=ubIGN(gl_FragCoord.xy);
#ifdef UB_CUT
{ vec3 vp=-vViewPosition; float hl=length(uHeroV); vec3 hd=uHeroV/hl; float t=dot(vp,hd); float perp=length((vp-hd*t)*vec3(1.,.8,1.))*hl/max(t,.1);
  float m=(1.-smoothstep(1.25,2.5,perp))*smoothstep(.9,1.7,hl-t)*smoothstep(.12,.7,vWP.y); if(m*1.04>ubIgn+.02) discard; }
#endif
// 바닥·벽 재질에는 discard를 넣지 않는다(폰 GPU의 가려진 면 건너뛰기를 살리려고)
#ifndef UB_TILED
if(uDis>.001){ vec3 q=vRest*.55; float n=texture2D(uNoise,q.xy+q.z*.37).a*.55+texture2D(uNoise,q.zy*1.7+.31).r*.45; n=clamp((n-.2)*1.6,0.,1.)*.92+.04; float k=uDis*1.12-.06; if(n<k) discard; ubDisEdge=1.-smoothstep(0.,.13,n-k); ubDisEdge*=smoothstep(0.,.06,uDis); }
if(vMat.w<.999 && vMat.w<=ubIgn) discard;
#endif
`;
// 법선이 정해진 뒤, 조명 전: 월드 투영 텍스처, 웅덩이, 때
const FS_SURF = `
vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 wG=wN; float ubWet=0.;
#ifdef UB_TILED
{ vec3 an=abs(wN),tp=vWP*uTileS,dx=dFdx(vWP)*uTileS,dy=dFdy(vWP)*uTileS; vec2 uv,gx,gy; vec3 TT,BB; bool up=an.y>.6;
  if(up){uv=tp.xz;gx=dx.xz;gy=dy.xz;TT=vec3(1.,0.,0.);BB=vec3(0.,0.,1.);} else if(an.x>an.z){uv=tp.zy;gx=dx.zy;gy=dy.zy;TT=vec3(0.,0.,1.);BB=vec3(0.,1.,0.);} else {uv=tp.xy;gx=dx.xy;gy=dy.xy;TT=vec3(1.,0.,0.);BB=vec3(0.,1.,0.);}
  vec3 alb=textureGrad(uAlb,uv,gx,gy).rgb; vec3 nr=textureGrad(uNr,uv,gx,gy).rgb; vec4 lo=texture2D(uNoise,(up?vWP.xz:vec2(vWP.x+vWP.z,vWP.y*.8))*.027);
  float v=lo.r*.65+lo.g*.35; diffuseColor.rgb*=alb*uTileTint*mix(.62,1.32,smoothstep(.15,.85,v)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.78,1.02,.74),smoothstep(.56,.8,lo.g)*.55);
  roughnessFactor=nr.b*mix(1.08,.86,v); vec2 nx=(nr.xy*2.-1.)*1.25;
  #ifdef UB_GRIME
  if(up&&vWP.y<.4){ float h=ubLum(alb); ubWet=smoothstep(.56,.68,lo.r+(.42-h)*.16+(lo.a-.5)*.10); vec2 rp=vec2(texture2D(uNoise,vWP.xz*.35+uTime*.012).a,texture2D(uNoise,vWP.zx*.35-uTime*.015).a)-.5; nx=mix(nx,rp*.10,ubWet); roughnessFactor=mix(roughnessFactor,.15,ubWet); diffuseColor.rgb*=mix(1.,.42,ubWet); }
  else if(!up){ diffuseColor.rgb*=mix(.45,1.,smoothstep(-.1,.9+lo.a*.6,vWP.y)); }
  #endif
  wN=normalize(wN+TT*nx.x+BB*nx.y); normal=normalize((viewMatrix*vec4(wN,0.)).xyz); }
#else
  #ifdef UB_GRIME
  { vec3 q=
    #ifdef USE_SKINNING
    vRest*.6;
    #else
    vWP*.31;
    #endif
    float g=texture2D(uNoise,q.xz+q.y*.43).a*.6+texture2D(uNoise,q.xy*.7+q.z*.3).r*.4; diffuseColor.rgb*=mix(.7,1.2,g); roughnessFactor=clamp(roughnessFactor+(g-.5)*.28,.05,1.);
    #ifndef USE_SKINNING
    diffuseColor.rgb*=mix(.55,1.,smoothstep(-.05,.55,vWP.y));
    #endif
  }
  #endif
#endif
diffuseColor.rgb=mix(diffuseColor.rgb,uTint.rgb*(ubLum(diffuseColor.rgb)*1.5+.12),uTint.a);
`;
// 조명 누적 직전: 라이트맵 확산광 + 횃불 하이라이트 흉내
const FS_LM = `
{ vec3 lm=lmAt(vWP.xz+wG.xz*
  #ifdef USE_SKINNING
  .8
  #else
  .55
  #endif
  ); lm*=1.-.45*smoothstep(2.2,4.6,vWP.y); irradiance+=lm*PI*(.78+.22*wN.y);
  #ifdef USE_SKINNING
  irradiance+=uAmb*PI*(.30+.75*clamp(dot(normal,geometryViewDir),0.,1.)); // 인물은 카메라 쪽 면이 묻히지 않게
  #endif
  #ifdef USE_ENVMAP
  radiance+=lm*.22*(1.-.5*material.roughness);
  if(uQ>.5&&material.roughness<.85){ const float E=.7; float l0=ubLum(lmAt(vWP.xz)); vec2 gr=vec2(ubLum(lmAt(vWP.xz+vec2(E,0.))),ubLum(lmAt(vWP.xz+vec2(0.,E))))-l0; float gl=length(gr)/(l0+.03); vec3 L=normalize(vec3(gr/(length(gr)+1e-4)*min(gl*2.6,1.6),.75)).xzy;
    vec3 V=normalize(cameraPosition-vWP); float gls=1.-material.roughness; float sp=pow(max(dot(wN,normalize(L+V)),0.),4.+220.*gls*gls*gls); radiance+=lm*sp*gls*gls*(3.5+9.*ubWet); }
  #endif
}
`;
const FS_OUT = `
{ float fres=pow(1.-clamp(abs(dot(normal,geometryViewDir)),0.,1.),2.4);
  vec3 vc=
  #ifdef USE_COLOR
  vColor.rgb;
  #else
  vec3(1.);
  #endif
  #ifdef UB_MAPS
  { float fk=.55+.45*wN.y; outgoingLight+=diffuseColor.rgb*texture2D(aoMap,vAoMapUv).r*(vec3(.46,.43,.42)*fk+vec3(.16)+uAmb*.25); }
  outgoingLight+=diffuseColor.rgb*(scT.z<.52?scT.z*2.:0.)*3.2+uGlow*max(0.,scT.z-.52)*4.2;
  #else
  outgoingLight+=vc*max(vMat.z,0.)+uGlow*(vMat.z<0.?-vMat.z:uGlowAll*(.12+.88*fres));
  #endif
  outgoingLight+=uRim.rgb*uRim.a*fres*(1.15+.85*wN.y);
  #ifdef USE_SKINNING
  #ifdef UB_MAPS
  outgoingLight+=uAmb*fres*(.5+.5*wN.y)*.12;
  #else
  outgoingLight+=uAmb*fres*(.5+.5*wN.y)*.55;
  #endif
  #endif
  outgoingLight=mix(outgoingLight,uFlash.rgb*(.55+1.5*fres),min(uFlash.a,1.)*.85);
  float fd=farDark2(vWP);
  #if defined(UB_CUT)||defined(UB_TILED)
  fd=max(fd,smoothstep(2.3,4.8,vWP.y)*.8);
  #endif
  outgoingLight=mix(outgoingLight,uFogC,fd);
  outgoingLight+=uDisCol*ubDisEdge*6.;
  #ifndef UB_TILED
  if(uGhost>.001){ float ga=mix(1.,clamp(.10+fres*1.05,0.,1.),uGhost);
  #ifdef OPAQUE
    if(ga<ubIgn) discard;
  #else
    diffuseColor.a*=ga;
  #endif
    outgoingLight+=uRim.rgb*fres*uGhost*.5; }
  #endif
  if(!(outgoingLight.r+outgoingLight.g+outgoingLight.b<1e5)) outgoingLight=vec3(0.); outgoingLight=clamp(outgoingLight,0.,40.); }
#include <opaque_fragment>
`;
function patch(shader, key, cut, tiled, grime, maps) {
  const ck = key + shader.vertexShader.length + '|' + shader.fragmentShader.length; let p = patched.get(ck);
  if (!p) {
    const def = (tiled ? '#define UB_TILED\n' : '') + (cut ? '#define UB_CUT\n' : '') + (grime ? '#define UB_GRIME\n' : '') + (maps ? '#define UB_MAPS\n' : '');
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = def + v.replace('#include <clipping_planes_pars_vertex>', '#include <clipping_planes_pars_vertex>' + VS_HEAD)
      .replace('#include <color_vertex>', `#include <color_vertex>\n#ifdef USE_COLOR\nif(dot(color.rgb,vec3(1.))+dot(abs(aMat),vec3(1.))==0.){vColor=vec4(1.);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb*=instanceColor.rgb;\n#endif\n}\n#endif\nvMat=vec4(aMat,1.-aFade);vRest=position;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWP=(modelMatrix*q).xyz;}`);
    f = def + f.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>' + FS_HEAD + 'float farDark2(vec3 p){return smoothstep(uDark.x,uDark.y,distance(p.xz,uHero.xz));}\n')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FS_CUT)
      .replace('#include <roughnessmap_fragment>', maps ? '#include <roughnessmap_fragment>' : 'float roughnessFactor=vMat.x>0.?vMat.x:roughness;')
      .replace('#include <metalnessmap_fragment>', maps ? '#include <metalnessmap_fragment>' : 'float metalnessFactor=vMat.x>0.?vMat.y:metalness;')
      .replace('#include <normal_fragment_maps>', (maps ? T.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/g, 'vec3 scT=texture2D(normalMap,vNormalMapUv).xyz;vec3 mapN;mapN.xy=scT.xy*2.-1.;mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));') : '#include <normal_fragment_maps>') + FS_SURF)
      // 꺼진 점광원은 건너뛴다(폰에서 큰 차이)
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight/g, 'if(directLight.visible) RE_Direct( directLight'))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + FS_LM)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular*mix(1.,.55,ubWet),vec3(1.));')
      .replace('#include <opaque_fragment>', FS_OUT);
    patched.set(ck, p = [v, f]);
  }
  shader.vertexShader = p[0]; shader.fragmentShader = p[1];
}
const toCol = c => c === undefined || c === null ? new T.Color(1, 1, 1) : c.isColor ? c.clone() : new T.Color(c);
export function uber(o = {}) {
  const { color, rough = .8, metal = 0, emissive, ei = 0, flat = false, side = T.FrontSide, transparent = false, tiled = null, skinned = false, cut = false, maps = null } = o, grime = maps ? false : o.grime ?? true;
  const m = new T.MeshStandardMaterial({ color: toCol(color), roughness: rough, metalness: metal, emissive: emissive ? toCol(emissive) : new T.Color(0, 0, 0), emissiveIntensity: ei, flatShading: flat, side, transparent, vertexColors: !maps });
  if (maps) { m.map = maps.alb; m.normalMap = maps.nor; m.roughnessMap = m.metalnessMap = m.aoMap = maps.orm; m.roughness = m.metalness = 1; m.normalScale.set(1, 1); m.aoMapIntensity = .9; }
  const u = m.userData.u = { uFlash: { value: V4(1, 1, 1, 0) }, uTint: { value: V4(1, 1, 1, 0) }, uDis: { value: 0 }, uDisCol: { value: new T.Color('#ff6a1f') }, uGlow: { value: new T.Vector3() }, uGlowAll: { value: 1 }, uRim: { value: V4(1, 1, 1, 0) }, uGhost: { value: 0 } };
  if (tiled) Object.assign(u, { uAlb: { value: tiled.alb || white1 }, uNr: { value: tiled.nr || flat1 }, uTileS: { value: tiled.scale ?? .125 }, uTileTint: { value: toCol(tiled.tint) } });
  const key = `uber|${+!!tiled}${+!!cut}${+!!grime}${+!!maps}`; optsOf.set(m, o); m.userData.toJSON = () => ({});
  m.onBeforeCompile = sh => { sharedU(sh.uniforms); sh.uniforms.uHeroV = shared.uHeroV; for (const k in u) sh.uniforms[k] = u[k]; patch(sh, key, cut, tiled, grime, maps); };
  m.customProgramCacheKey = () => key;
  m.clone = () => cloneUber(m);
  return m;
}
/** 같은 셰이더 프로그램을 쓰면서 유니폼만 따로 가진 재질 */
export function cloneUber(m) {
  const c = uber(optsOf.get(m) || {}), a = m.userData.u, b = c.userData.u; c.color.copy(m.color); c.emissive.copy(m.emissive); c.emissiveIntensity = m.emissiveIntensity; c.roughness = m.roughness; c.metalness = m.metalness; c.opacity = m.opacity; c.depthWrite = m.depthWrite; c.envMapIntensity = m.envMapIntensity; c.name = m.name;
  for (const k in b) if (a?.[k]) { const v = a[k].value; if (v?.isTexture || typeof v === 'number') b[k].value = v; else b[k].value.copy(v); } return c;
}

// ───────────────────────── 후처리 ─────────────────────────
const VS_FS = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const fsq = (fragmentShader, uniforms, extra = {}) => new T.ShaderMaterial({ vertexShader: VS_FS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const DOWN0 = `varying vec2 vUv;uniform sampler2D tS;uniform vec2 uPx;uniform float uTh;
vec4 s(vec2 o){vec3 c=textureLod(tS,vUv+o*uPx,0.).rgb;if(!(c.r+c.g+c.b<1e5))c=vec3(0.);c=min(max(c,0.),24.);float b=max(c.r,max(c.g,c.b));float k=clamp(b-uTh+.35,0.,.7);k=k*k*.714;c*=max(k,b-uTh)/max(b,1e-3);return vec4(c,1.)/(1.+b*.35);}
void main(){vec4 c=s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.))+s(vec2(0.))*1.5;gl_FragColor=vec4(c.rgb/c.a,1.);}`;
const DOWN = `varying vec2 vUv;uniform sampler2D tS;uniform vec2 uPx;void main(){vec3 c=textureLod(tS,vUv,0.).rgb*4.;c+=textureLod(tS,vUv+uPx*vec2(-1.,-1.),0.).rgb+textureLod(tS,vUv+uPx*vec2(1.,-1.),0.).rgb+textureLod(tS,vUv+uPx*vec2(-1.,1.),0.).rgb+textureLod(tS,vUv+uPx*vec2(1.,1.),0.).rgb;gl_FragColor=vec4(c*.125,1.);}`;
const UP = `varying vec2 vUv;uniform sampler2D tS;uniform vec2 uPx;uniform vec3 uK;void main(){vec2 p=uPx;vec3 c=textureLod(tS,vUv+vec2(-p.x*2.,0.),0.).rgb+textureLod(tS,vUv+vec2(p.x*2.,0.),0.).rgb+textureLod(tS,vUv+vec2(0.,p.y*2.),0.).rgb+textureLod(tS,vUv-vec2(0.,p.y*2.),0.).rgb;
c+=2.*(textureLod(tS,vUv+p,0.).rgb+textureLod(tS,vUv-p,0.).rgb+textureLod(tS,vUv+vec2(p.x,-p.y),0.).rgb+textureLod(tS,vUv+vec2(-p.x,p.y),0.).rgb);gl_FragColor=vec4(c/12.*uK,1.);}`;
const COMP = `varying vec2 vUv;uniform sampler2D tS;uniform sampler2D tB;uniform sampler2D uNoise;uniform vec2 uRes;uniform vec4 uSh[4];uniform vec4 uShK[4];uniform vec4 uLens;uniform float uBloom,uExp,uHurt,uGray,uFade,uT,uVig;uniform vec3 uGrade;
vec3 aces(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(B*c,0.,1.);}
void main(){
 vec2 uv=vUv,asp=vec2(uRes.x/uRes.y,1.),off=vec2(0.);float ca=0.;
 for(int i=0;i<4;i++){if(uSh[i].w!=0.){vec2 d=(uv-uSh[i].xy)*asp*vec2(1.,1.24);float L=length(d)+1e-5;float x=(L-uSh[i].z)/uShK[i].x;float k=(x>0.?exp(-x*x*3.):exp(-x*x*1.1))*uSh[i].w*smoothstep(.15,.75,L/uSh[i].z)*smoothstep(0.,.10,uSh[i].z);off-=d/L*k/asp;ca+=abs(k);}}
 if(uLens.w!=0.){vec2 d=(uv-uLens.xy)*asp*vec2(1.,1.12);float L=length(d)+1e-5,q=uLens.z/L;float k=uLens.w*q*q*uLens.z*.55*smoothstep(3.4,1.,1./q)*smoothstep(.35,1.,1./q);off+=d/L*k/asp;}
 uv+=off;vec3 c;
 if(ca>.0004){vec2 e=off*.42+vec2(.0001);c=vec3(textureLod(tS,uv+e,0.).r,textureLod(tS,uv,0.).g,textureLod(tS,uv-e,0.).b);}else c=textureLod(tS,uv,0.).rgb;
 if(!(c.r+c.g+c.b<1e5))c=vec3(0.);c=max(c,0.);vec3 b=max(textureLod(tB,uv,0.).rgb,0.);c+=b*uBloom;
 c*=uExp*uGrade;vec2 q=(vUv-.5)*vec2(1.,.92);float vg=dot(q,q);c*=1.-uVig*smoothstep(.10,.62,vg);
 c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);c=mix(c,c*c*(3.-2.*c),.32);c+=vec3(.0022,.0040,.0075)*(1.-l)*(1.-l);
 if(uHurt>.002){vec2 hu=vUv*asp/max(asp.x,1.);float n1=textureLod(uNoise,hu*.55+uT*.03,0.).r,n2=textureLod(uNoise,hu*1.3-uT*.02,1.).a;float e=smoothstep(.13,.50,vg+(n1-.5)*.20);float h=clamp(e*(.7+.7*n2)*uHurt*.7,0.,.48);c=mix(c,vec3(.30,.004,.008)*(.35+1.2*n2*n1),h);}
 c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(.92,.96,1.04)*.86,uGray);c*=1.-uFade;
 c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
 float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.7,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*mix(.030,.010,l)*(1.-uFade);
 gl_FragColor=vec4(c,1.);}`;

// ───────────────────────── 본체 ─────────────────────────
// 화면 버퍼는 11·11·10비트 실수(R11F_G11F_B10F)로 잡는다: 16비트 RGBA의 절반이라 폰의 타일 메모리와 대역폭이 크게 준다. 알파는 쓰지 않는다
const TIERS = { low: { max: 1, msaa: 0, bloom: 4, shadow: 768, every: 2, q: 0, dens: .55 }, mid: { max: 1.5, msaa: 4, bloom: 5, shadow: 1024, every: 1, q: 1, dens: .8 }, high: { max: 2, msaa: 4, bloom: 5, shadow: 1536, every: 1, q: 1, dens: 1 } };
const MOOD = { ambient: '#5a6c86', ambientI: 1.1, sun: '#8fa8cf', sunI: 1.9, fog: '#070a10', dark: [10, 19], lamp: '#ffb066', lampI: 10, bloom: 1, exposure: 1, tint: '#ffffff' };

export function createGfx(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = /^(game|localhost)$/.test(location.hostname); /* 셰이더 오류 읽기는 컴파일을 기다리게 만든다. 시험할 때만 */ renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false; renderer.setClearColor(0, 1);
  shared.uNoise.value ??= makeNoise();
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 4, 110); camera.rotation.order = 'YXZ';
  // ── 조명 ──
  const hemi = new T.HemisphereLight(0xffffff, 0x222222, 1), sun = new T.DirectionalLight(0xffffff, 1), lamp = new T.PointLight(0xffffff, 1, 11, 1.25), fxLights = [0, 1, 2].map(() => new T.PointLight(0xffffff, 0, 9, 1.6));
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 46 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .035; sun.shadow.radius = 2.2; sun.shadow.intensity = .86; scene.add(hemi, sun, sun.target, lamp, ...fxLights);
  fxLights.forEach(l => l.position.set(0, -50, 0));
  const SD = new T.Vector3(-.08, 1, .66).normalize(), SX = new T.Vector3(0, 1, 0).cross(SD).normalize(), SY = SD.clone().cross(SX);
  // ── 어두운 환경맵(금속·젖은 바닥용) ──
  let env = null;
  function buildEnv() {
    const s = new T.Scene(), g = new T.SphereGeometry(20, 24, 16), m = new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;float b(vec3 d,vec3 c,float k){return pow(max(dot(d,normalize(c)),0.),k);}
void main(){vec3 d=normalize(p);vec3 c=mix(vec3(.018,.022,.030),vec3(.05,.065,.09),smoothstep(0.,1.,d.y));c=mix(c,mix(vec3(.34,.29,.25),vec3(.20,.23,.30),.5+.5*sin(d.x*3.-d.z*2.)),smoothstep(-.18,-.62,d.y));c+=vec3(.9,.95,1.1)*b(d,vec3(.55,-.62,.55),16.)*.55;c+=vec3(.55,.75,1.1)*b(d,vec3(-.5,.9,.4),14.)*1.3+vec3(1.4,.62,.22)*b(d,vec3(.9,.25,.3),18.)*1.5+vec3(1.2,.5,.2)*b(d,vec3(-.3,.2,-1.),26.)*1.2+vec3(.25,.45,.7)*b(d,vec3(.3,.5,1.),30.)*1.4;c+=vec3(1.,.8,.6)*smoothstep(.985,.995,dot(d,normalize(vec3(-.8,.45,.2))))*3.;gl_FragColor=vec4(c,1.);}` });
    s.add(new T.Mesh(g, m)); const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(s, 0, .1, 100, { size: 64 }); pm.dispose(); g.dispose(); m.dispose(); env?.dispose(); env = rt; scene.environment = rt.texture; scene.environmentIntensity = .55;
  }
  // ── 렌더 타깃 ──
  const half = T.HalfFloatType, mk = (w, h, o = {}) => { const r = new T.WebGLRenderTarget(w, h, { type: half, format: T.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o }); return r; };
  
  const tri = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), ocam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); tri.frustumCulled = false;
  const pass = (mat, target) => { tri.material = mat; renderer.setRenderTarget(target); renderer.render(tri, ocam); };
  /** 다 그린 뒤 다중표본 색·깊이 버퍼는 버려도 된다고 알린다(타일 메모리에서 끝나고 바깥으로 쓰지 않는다) */
  // 사파리(iOS의 모든 브라우저)는 이 호출 뒤 화면이 까매진 사례가 있어 부르지 않는다
  const ua = navigator.userAgent, webkit = /iP(hone|ad|od)/.test(ua) || /Mac OS X/.test(ua) && !/Chrome\//.test(ua) && !/Firefox\//.test(ua), gl = renderer.getContext(), spent = t => { const f = !webkit && t.samples > 0 && renderer.properties.get(t).__webglMultisampledFramebuffer; if (!f) return; renderer.state.bindFramebuffer(gl.FRAMEBUFFER, f); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null); };
  const slim = { type: T.UnsignedInt101111Type, format: T.RGBFormat }, FAST = { depthBuffer: true, samples: 4, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false };
  /** 이 기기가 가벼운 버퍼를 제대로 그리는지 작은 그림으로 확인한다. 하나라도 어긋나면 예전 방식(16비트 RGBA, 버리기 없음) */
  function tryFast() {
    const a = mk(8, 8, { ...FAST, ...slim }), b = mk(8, 8, { type: T.UnsignedByteType }), m1 = fsq('void main(){gl_FragColor=vec4(1.5,.25,.0625,1.);}', {}, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation }), m2 = fsq('varying vec2 vUv;uniform sampler2D tS;void main(){gl_FragColor=vec4(texture2D(tS,vUv).rgb*.25,1.);}', { tS: { value: a.texture } }), px = new Uint8Array(4); let ok = false;
    try { while (gl.getError()) if (gl.isContextLost()) return false; renderer.setRenderTarget(a); renderer.setClearColor(0, 1); renderer.clear(); pass(m1, a); pass(m1, a); spent(a); pass(m2, b); renderer.readRenderTargetPixels(b, 3, 3, 1, 1, px); ok = !gl.getError() && Math.abs(px[0] - 191) < 6 && Math.abs(px[1] - 32) < 4 && Math.abs(px[2] - 8) < 4; } catch { /* 예전 방식 */ }
    renderer.setRenderTarget(null); for (const q of [a, b, m1, m2]) q.dispose(); return ok;
  }
  const fast = tryFast(), rt = mk(4, 4, fast ? { ...FAST, ...slim } : { depthBuffer: true, samples: 4 }), chain = [0, 1, 2, 3, 4].map(() => mk(4, 4, fast ? slim : {}));
  const mD0 = fsq(DOWN0, { tS: { value: null }, uPx: { value: new T.Vector2() }, uTh: { value: .85 } }), mD = fsq(DOWN, { tS: { value: null }, uPx: { value: new T.Vector2() } }), mU = fsq(UP, { tS: { value: null }, uPx: { value: new T.Vector2() }, uK: { value: new T.Vector3(1, 1, 1) } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation });
  const cu = { tS: { value: rt.texture }, tB: { value: chain[0].texture }, uNoise: shared.uNoise, uRes: { value: new T.Vector2(1, 1) }, uSh: { value: [V4(), V4(), V4(), V4()] }, uShK: { value: [V4(1), V4(1), V4(1), V4(1)] }, uLens: { value: V4() }, uBloom: { value: .2 }, uExp: { value: 1 }, uHurt: { value: 0 }, uGray: { value: 0 }, uFade: { value: 0 }, uT: { value: 0 }, uVig: { value: .62 }, uGrade: { value: new T.Color(1, 1, 1) } }, mC = fsq(COMP, cu);

  let floor = .6, W = 1, H = 1, scale = 1, tier = 'mid', auto = true, lost = false, frame = 0, last = 0, ema = 16, since = 0, ceil = 9, good = 0, distance = 30, hurtV = 0, shT = 0, camInit = false, realT = 0, slow = 21, drop = null, warming = false, aa = 4, noAA = false, retry = 45000, risky = false, kept = '', calm = 0, noHigh = false, spikes = 0;
  const cam = new T.Vector3(), look = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3(), ray = new T.Vector3(), mood = { ...MOOD }, dpr = () => Math.min(2, globalThis.devicePixelRatio || 1), limit = () => Math.min(dpr(), TIERS[tier].max);
  const shocks = Array.from({ length: 4 }, () => ({ t: 1, life: 0, p: new T.Vector3(), radius: 1, strength: 0 }));

  function sizeRT() {
    const t = TIERS[tier], w = Math.max(16, Math.round(W * scale)), h = Math.max(16, Math.round(H * scale)); const ms = Math.min(t.msaa, aa); if (rt.samples !== ms) { rt.samples = ms; rt.dispose(); }
    if (rt.width !== w || rt.height !== h) { rt.setSize(w, h); let a = w, b = h; for (const c of chain) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); c.setSize(a, b); } }
  }
  function applyTier() {
    const t = TIERS[tier]; shared.uQ.value = t.q; if (sun.shadow.mapSize.x !== t.shadow) { sun.shadow.mapSize.set(t.shadow, t.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } renderer.shadowMap.autoUpdate = t.every === 1; renderer.shadowMap.needsUpdate = true;
    gfx.quality = tier; gfx.density = t.dens;
  }
  // 실제 프레임 간격을 보고 해상도 → 화질 단계 순으로 조절. 기기가 30fps로 묶인 경우(절전 모드)는 낮춰도 소용없으니 원래대로 되돌린다
  function autoTune(now) {
    const ms = now - last; last = now; if (!auto || ms > 400 || ms <= 0) { good = 0; return; } if (ms > ema * 3 + 8 && ++spikes < 6) return; spikes = 0; ema += (ms - ema) * .06; since += ms; if (since < 1600) return; const lim = limit();
    if (ema > slow) {
      good = 0; since = 0; if (!drop) drop = { scale, tier, aa, ema, n: 0 }; else if (++drop.n >= 2 && ema > drop.ema * .93 && ema > 30 && ema < 37) { slow = 40; scale = drop.scale; tier = drop.tier; aa = drop.aa; drop = null; applyTier(); sizeRT(); return; }
      ceil = scale; if (risky) { retry = Math.min(1e6, retry * 3); risky = false; } /* 올렸다가 또 느려졌다: 다음 시도는 훨씬 뒤에 */ if (tier === 'high') noHigh = true; if (aa > 2 && tier !== 'low') { aa = 2; if (ema > 30 && scale > floor + .02) scale = Math.max(floor, scale * .8); sizeRT(); } else if (scale > floor + .02) { scale = Math.max(floor, scale * (ema > 30 ? .75 : .87)); sizeRT(); } else if (tier !== 'low') { tier = tier === 'high' ? 'mid' : 'low'; applyTier(); sizeRT(); } ema = Math.min(ema, 20);
    } else if (ema < slow * .84) {
      good += since; since = 0; if (good > 4000) drop = null;
      if (good > 5000 && scale < lim - .01) { const n = Math.min(lim, scale * 1.14), known = n >= ceil * .985; if (!known || good > retry) { risky = known; if (known) ceil = 9; scale = n; sizeRT(); good = 1; } }
      else if (good > 14000 && aa < 4 && !noAA) { noAA = true; aa = 4; sizeRT(); good = 1; }
      else if (good > 14000 && tier === 'mid' && !noHigh && dpr() > 1) { tier = 'high'; applyTier(); sizeRT(); good = 1; }
    } else since = 800;
    remember();
  }
  // 이 기기에 맞춰진 화질을 기억해 두었다가 다음에 켤 때 거기서 시작한다. 처음 몇 초의 버벅임이 없어진다
  const KEEP = 'abyss-gfx', recall = () => { try { const m = JSON.parse(localStorage.getItem(KEEP)); return m && m.d === dpr() && m.s >= .6 && m.s <= 2 && (m.a === 2 || m.a === 4) ? m : null; } catch { return null; } };
  function remember() { if (slow > 21 || floor > .6) return; const v = JSON.stringify({ d: dpr(), s: Math.round(Math.max(.75, scale) * 100) / 100, a: aa, h: tier === 'high' }); if (v === kept) { if (calm >= 0 && ++calm === 4) { calm = -1; try { localStorage.setItem(KEEP, v); } catch { /* 저장 불가 환경 */ } } } else { kept = v; calm = 0; } }

  /** 그림자 카메라: 텍셀 단위로 맞춰 움직여 가장자리가 떨리지 않게 */
  function aimSun() {
    const h = shared.uHero.value, tx = 24 / sun.shadow.mapSize.x, a = Math.round((h.x * SX.x + h.z * SX.z) / tx) * tx, b = Math.round((h.x * SY.x + h.z * SY.z) / tx) * tx, c = Math.round(h.x * SD.x + h.z * SD.z); tmp.set(0, 0, 0).addScaledVector(SX, a).addScaledVector(SY, b).addScaledVector(SD, c); sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(SD, 24);
  }
  const gfx = {
    scene, camera, renderer, fxLights, sun, lamp, hemi, quality: 'mid', density: 1, mood, rt, /** 렌더 직전에 부르는 함수들(fx가 버퍼를 올림) */ pre: [], /** 화면에서 영웅을 얼마나 위로 올려 둘지(m) */ lookOff: 1,
    /** 해상도 하한. 직업 선택처럼 캐릭터를 크게 보는 화면은 1 이상으로 올린다 */ setFloor(f) { floor = f; view.bias = f > .6 ? 4 : 1; /* 크게 보는 화면에서는 원본 모양 */ const n = Math.min(Math.max(f, .6), limit()); if (scale < n) { scale = n; sizeRT(); } },
    get scale() { return scale; }, get lost() { return lost; }, get distance() { return distance; }, /** 자동 화질을 끄고 해상도 고정(테스트용) */ setScale(s) { auto = false; scale = s; sizeRT(); },
    resize() {
      W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; const d = dpr(); renderer.setPixelRatio(d); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); scale = clamp(scale, .6, Math.max(.6, limit())); sizeRT(); camInit = false;
    },
    setQuality(q) { auto = q === 'auto'; const m = auto && recall(); if (auto) q = m ? m.h ? 'high' : 'mid' : matchMedia?.('(pointer:coarse)').matches ? 'mid' : 'high'; tier = TIERS[q] ? q : 'mid'; ceil = 9; good = since = 0; slow = 21; drop = null; noHigh = risky = false; retry = 45000; aa = m ? m.a : 4; noAA = !!m; if (m) ceil = m.s < limit() - .02 ? m.s * 1.14 : 9; scale = clamp(m ? Math.min(m.s, limit()) : auto ? Math.min(1.4, limit()) : limit(), .6, 2); applyTier(); sizeRT(); },
    setMood(m = {}) {
      Object.assign(mood, m); hemi.color.set(mood.ambient); shared.uAmb.value.copy(hemi.color).multiplyScalar(mood.ambientI / Math.PI); hemi.groundColor.copy(hemi.color).multiplyScalar(.32); hemi.intensity = mood.ambientI; sun.color.set(mood.sun); sun.intensity = mood.sunI;
      lamp.color.set(mood.lamp); lamp.intensity = mood.lampI; shared.uLamp.value.set(lamp.color.r, lamp.color.g, lamp.color.b, mood.lampI * .075); shared.uFogC.value.set(mood.fog); shared.uDark.value.set(mood.dark[0], mood.dark[1]); cu.uExp.value = mood.exposure * 1.5; cu.uGrade.value.set(mood.tint); renderer.setClearColor(shared.uFogC.value, 1);
    },
    setLightmap(tex, ox = 0, oz = 0, sx = 1, sz = 1) { if (!tex) { shared.uLM.value = black1; shared.uLMR.value.set(0, 0, 1e-6, 1e-6); return; } shared.uLM.value = tex; shared.uLMR.value.set(ox, oz, 1 / sx, 1 / sz); },
    hero(x, z) { shared.uHero.value.set(x, 0, z); lamp.position.set(x + 1, 2.7, z + 1.25); },
    follow(x, z, dt, { zoom = 1, snap = false } = {}) {
      const asp = W / H, want = clamp((asp < 1 ? 7.7 : 10) / (2 * TAN * asp), 17, 46) / zoom, o = asp < 1 ? gfx.lookOff * 1.5 : gfx.lookOff * .35, k = snap || !camInit ? 1 : damp(9, dt), kz = snap || !camInit ? 1 : damp(4, dt); camInit = true;
      distance += (want - distance) * kz; look.x += (x + o - look.x) * k; look.z += (z + o - look.z) * k; look.y = .9;
      const now = performance.now() / 1e3, rd = Math.min(.05, Math.max(0, now - shT)); shT = now; realT += rd; G.shakeAmt = Math.max(0, G.shakeAmt - rd * (1.5 + G.shakeAmt * 3.2)); const a = Math.min(1.5, G.shakeAmt), s = a * a * .34 + a * .05, t = realT * 31;
      const sx = (Math.sin(t * 1.13) + Math.sin(t * 2.31 + 1.7)) * .5 * s, sy = (Math.sin(t * 1.37 + 4) + Math.sin(t * 2.73 + .6)) * .5 * s, roll = Math.sin(t * 1.71 + 2) * s * .012, ch = Math.cos(PITCH) * distance;
      cam.set(look.x + Math.sin(CAM_YAW) * ch, look.y + Math.sin(PITCH) * distance, look.z + Math.cos(CAM_YAW) * ch); camera.position.copy(cam); camera.rotation.set(-PITCH, CAM_YAW, roll); camera.translateX(sx); camera.translateY(sy); camera.updateMatrixWorld(true);
    },
    hurt(k) { hurtV = k <= 0 ? 0 : Math.max(hurtV, Math.min(1, k)); }, fade(k) { cu.uFade.value = clamp(k, 0, 1); }, gray(k) { cu.uGray.value = clamp(k, 0, 1); },
    /** 화면 굴절 충격파. 가장 오래된 자리를 재사용 */
    addShock(x, y, z, radius, strength, life) { let s = shocks[0]; for (const q of shocks) if (q.t / (q.life || 1e-6) > s.t / (s.life || 1e-6) || !q.life) s = q; s.p.set(x, y, z); s.t = 0; s.life = life; s.radius = radius; s.strength = strength; },
    /** 충격파 시간 진행(fx.update가 부른다) */ tick(dt) { for (const s of shocks) if (s.life > 0) s.t += dt; },
    lens: { on: false, p: new T.Vector3(), r: 1, k: 0 },
    clearShocks() { for (const s of shocks) s.life = 0; gfx.lens.on = false; },
    screen(x, y, z, out = {}) { tmp.set(x, y, z).project(camera); out.x = (tmp.x * .5 + .5) * W; out.y = (.5 - tmp.y * .5) * H; out.on = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05; return out; },
    ground(px, py, out = {}) { ray.set(px / W * 2 - 1, 1 - py / H * 2, .5).unproject(camera).sub(camera.position); const t = ray.y < -1e-4 ? -camera.position.y / ray.y : 60; out.x = camera.position.x + ray.x * t; out.z = camera.position.z + ray.z * t; return out; },
    /** 구역에 들어가기 직전: 텍스처를 올리고 셰이더를 모두 컴파일한다. 싸우다가 처음 나온 것 때문에 멈칫하지 않게 */
    async warm() {
      if (lost || warming) return; warming = true; const extra = []; // 준비가 끝날 때까지는 그리지 않는다. 그리면 셰이더 컴파일을 그 자리에서 기다리게 된다
      try {
        for (let t0 = performance.now(); G.uploads.length;) { const s = G.uploads.pop(); if (s.gone) continue; for (const t of [s.alb, s.nor, s.orm]) if (t.image) renderer.initTexture(t); if (performance.now() - t0 > 12) { await new Promise(q => setTimeout(q)); if (lost) return; t0 = performance.now(); } }
        for (const f of G.spare) { const m = f(); if (m) { extra.push(m); scene.add(m); } } aimSun(); for (const f of gfx.pre) f(true); renderer.setRenderTarget(rt);
        if (renderer.extensions.has('KHR_parallel_shader_compile')) await Promise.race([renderer.compileAsync(scene, camera), new Promise(q => setTimeout(q, 5000))]); else renderer.compile(scene, camera);
      } catch (e) { console.warn('미리 준비하지 못함', e); /* 처음 그릴 때 컴파일된다 */ } finally { warming = false; for (const m of extra) m.parent?.remove(m); }
      gfx.render(0);
    },
    render(dt = 0) {
      if (lost || warming) return; const now = performance.now(), rd = clamp((now - last) / 1e3, 0, .1); autoTune(now); frame++; shared.uTime.value += dt; cu.uT.value = (cu.uT.value + (rd || .016)) % 97; renderer.info.reset();
      if (hurtV > 0) hurtV = Math.max(0, hurtV - rd * (.9 + hurtV)); cu.uHurt.value = hurtV;
      const h = shared.uHero.value; aimSun();
      if (!renderer.shadowMap.autoUpdate && frame % TIERS[tier].every === 0) renderer.shadowMap.needsUpdate = true;
      shared.uHeroV.value.set(h.x, 1, h.z).applyMatrix4(camera.matrixWorldInverse);
      for (let i = 0; i < 3; i++) { const l = fxLights[i]; shared.uFxL.value[i].set(l.position.x, l.position.y, l.position.z, Math.max(.1, l.distance)); shared.uFxC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); }
      for (const f of gfx.pre) f(false);
      // 충격파 → 화면 좌표
      const pr = H / (2 * TAN); for (let i = 0; i < 4; i++) { const s = shocks[i], q = cu.uSh.value[i]; if (s.life <= 0) { q.w = 0; continue; } const k = s.t / s.life; if (k >= 1) { s.life = 0; q.w = 0; continue; } tmp.copy(s.p).project(camera); const vd = -tmp2.copy(s.p).applyMatrix4(camera.matrixWorldInverse).z, e = 1 - (1 - k) ** 3; q.set(tmp.x * .5 + .5, tmp.y * .5 + .5, s.radius * e * pr / vd / H, s.strength * (1 - k) ** 1.6 * .05); cu.uShK.value[i].x = Math.max(.012, s.radius * (.10 + .22 * e) * pr / vd / H); }
      const L = gfx.lens; if (L.on) { tmp.copy(L.p).project(camera); const vd = -tmp2.copy(L.p).applyMatrix4(camera.matrixWorldInverse).z; cu.uLens.value.set(tmp.x * .5 + .5, tmp.y * .5 + .5, L.r * pr / vd / H, L.k); } else cu.uLens.value.w = 0;
      view.focal = rt.height / (2 * TAN); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); if (fast) spent(rt);
      gfx.stats.calls = renderer.info.render.calls; gfx.stats.tris = renderer.info.render.triangles;
      const n = TIERS[tier].bloom; mD0.uniforms.tS.value = rt.texture; mD0.uniforms.uPx.value.set(1 / rt.width, 1 / rt.height); pass(mD0, chain[0]);
      for (let i = 1; i < n; i++) { mD.uniforms.tS.value = chain[i - 1].texture; mD.uniforms.uPx.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); pass(mD, chain[i]); }
      for (let i = n - 1; i > 0; i--) { mU.uniforms.tS.value = chain[i].texture; mU.uniforms.uPx.value.set(.75 / chain[i].width, .75 / chain[i].height); const k = i === n - 1 ? .85 : .95; mU.uniforms.uK.value.set(k, k, k); pass(mU, chain[i - 1]); }
      cu.uRes.value.set(rt.width, rt.height); cu.uBloom.value = mood.bloom * (n === 4 ? .20 : .17); pass(mC, null);
    },
    stats: { calls: 0, tris: 0 },
  };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; G.emit('gfxLost'); });
  canvas.addEventListener('webglcontextrestored', () => setTimeout(async () => { try { await Promise.race([reviveTextures(), new Promise(q => setTimeout(q, 4000))]); if (renderer.getContext().isContextLost()) return; sun.shadow.map = null; env = null; /* 옛 컨텍스트의 자원은 이미 사라졌으니 버리기만 한다 */ buildEnv(); renderer.shadowMap.needsUpdate = true; lost = false; last = performance.now(); G.emit('gfxRestored'); } catch (err) { console.warn('화면 복구 실패', err); } }, 60));
  // 보스 소품(사슬, 단지, 등불…)이 쓰는 민무늬 재질들을 싸움 전에 컴파일해 둔다
  let plain = false; G.spare.push(() => { if (plain) return null; plain = true; const g = new T.BoxGeometry(.01, .01, .01), q = new T.Group(), S = new T.MeshStandardMaterial(), Sc = new T.MeshStandardMaterial({ vertexColors: true }), M = (o = {}) => new T.MeshBasicMaterial(o); q.add(new T.Mesh(g, S), new T.InstancedMesh(g, S, 1), new T.Mesh(g, Sc), new T.Mesh(g, M()), new T.InstancedMesh(g, M(), 1), new T.InstancedMesh(g, M({ side: T.DoubleSide }), 1)); for (const m of [new T.InstancedMesh(g, M({ side: T.DoubleSide }), 1), new T.InstancedMesh(g, Sc, 1)]) { if (m.material !== Sc) m.setColorAt(0, new T.Color()); q.add(m); } q.visible = false; return q; });
  buildEnv(); gfx.setMood(); gfx.setQuality('auto'); gfx.resize(); gfx.hero(0, 0); gfx.follow(0, 0, 0, { snap: true });
  return gfx;
}
