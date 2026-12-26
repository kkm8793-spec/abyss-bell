// 이펙트 전부: GPU 파티클, 바닥 표시, 검기, 궤적, 번개, 빛기둥, 소품, 프리셋. 담당 1
//
// ── 쓰는 쪽이 알아 둘 것 ──
//   spawn의 size는 '눈에 보이는 지름(m)', grav는 y축 가속도(음수면 떨어진다, 예: -12), stretch는 움직이는 방향으로 늘어나는 배수.
//   color '#rrggbb', intensity는 HDR 배율. add 1은 빛(더하기), 0은 물질(장면 빛을 받아 어두운 곳에서 어둡다).
//   decal의 size는 원이면 반지름, 선이면 w 폭·h 길이. set({x,z,y,yaw,size,w,h,arc,color,intensity,progress})
//   prop: yaw 0이면 +z를 향한다. pitch가 양수면 코가 아래로. sword의 원점은 칼끝, bell(쇠우리 속 심장)·gravehand·icespike의 원점은 바닥.
//   prop('chain')은 1m짜리 사슬 토막. p.span(ax,ay,az, bx,by,bz)를 부르면 a(던진 쪽)에서 b(갈고리)까지 이어진다(최대 9m).
import { SOFT } from './portal.js';
import * as T from 'three';
import { loadTex } from './tex.js';
import { G, clamp } from './core.js';
import { GLSL, shared, sharedU, uber } from './gfx.js';

const PI = Math.PI, TAU = PI * 2, R = Math.random, rr = (a, b) => a + R() * (b - a), V3 = () => new T.Vector3();
const cc = new Map(), tc = new T.Color(), WHITE = [1, 1, 1];
/** '#hex' → 선형 [r,g,b] (캐시) */
function rgb(c) { if (Array.isArray(c)) return c; if (c === undefined || c === null) return WHITE; if (c.isColor) return [c.r, c.g, c.b]; let v = cc.get(c); if (!v) { tc.set(c); cc.set(c, v = [tc.r, tc.g, tc.b]); } return v; }
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// ───────────────────────── 인스턴스 버퍼(바뀐 구간만 올림) ─────────────────────────
class Inst {
  constructor(cap, layout, base) {
    let st = 0; for (const k in layout) st += layout[k]; this.cap = cap; this.st = st; this.a = new Float32Array(cap * st); this.buf = new T.InstancedInterleavedBuffer(this.a, st, 1); this.buf.setUsage(T.DynamicDrawUsage); this.head = 0; this.hi = -1; this.lo = 1e9; this.used = 0; this.until = 0;
    this.buf.onUpload(() => { this.lo = 1e9; this.hi = -1; }); const g = this.geo = new T.InstancedBufferGeometry(); g.setIndex(base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); let o = 0; for (const k in layout) { g.setAttribute(k, new T.InterleavedBufferAttribute(this.buf, layout[k], o)); o += layout[k]; } g.instanceCount = 1; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
  }
  next() { const i = this.head; this.head = (i + 1) % this.cap; this.touch(i); return i * this.st; }
  touch(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; if (i >= this.used) this.used = i + 1; }
  flush() { if (this.hi < 0) return; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * this.st, (this.hi - this.lo + 1) * this.st); this.buf.needsUpdate = true; this.geo.instanceCount = Math.max(1, this.used); }
  reset() { this.a.fill(0); this.head = 0; this.used = 0; this.until = 0; this.touch(0); this.touch(this.cap - 1); this.used = 0; }
}
const quad = (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; })();
const strip = (n) => { const g = new T.BufferGeometry(), p = new Float32Array((n + 1) * 6), ix = []; for (let i = 0; i <= n; i++) { p.set([i / n, 0, 0, i / n, 1, 0], i * 6); if (i < n) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(ix); return g; };
const PREMUL = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };

// ───────────────────────── 셰이더 ─────────────────────────
const HEAD = GLSL.uniforms + '\nuniform float uT;uniform sampler2D uAtlas;\n#define TAU 6.2831853\n' + GLSL.fn + `
float h1(float n){return fract(sin(n*91.345)*47453.545);}
float mx(vec3 c){return max(c.r,max(c.g,c.b));}
vec3 sat(vec3 c,float g){float m=mx(c)+1e-4;return pow(c/m,vec3(g))*m;}
vec3 hot(vec3 c,float k){k=clamp(k,0.,1.);float m=mx(c)+1e-4;return m*mix(pow(max(c/m,vec3(1e-3)),vec3(1.-.80*k)),vec3(1.,.97,.93),k*k*.6);}
`;
const OUT = 'if(!(o.r+o.g+o.b+al<1e5)){o=vec3(0.);al=0.;}gl_FragColor=vec4(clamp(o*.72,0.,30.),clamp(al,0.,1.));';

const P_VS = HEAD + `
attribute vec4 a0,a1,a2,a3,a4,a5;varying vec2 vC;varying vec4 vCol;varying vec4 vK;varying vec4 vM;varying float vF;
void main(){
 float age=uT-a0.w,k=age/a1.w;vec4 dead=vec4(2.,2.,2.,1.);
 if(age<0.||k>=1.||a1.w<=0.){gl_Position=dead;return;}
 float dr=a4.z,dc=exp(-dr*age),e=dr>.01?(1.-dc)/dr:age,g=dr>.01?(age-e)/dr:.5*age*age;
 vec3 p=a0.xyz+a1.xyz*e;p.y+=a4.y*g;vec3 v=a1.xyz*dc;v.y+=a4.y*e;float sp=a4.x,land=0.;
 if(p.y<a5.x){p.y=a5.x;v*=.02;land=1.;if(sp==14.){gl_Position=dead;return;}}
 float cls=sp<4.?0.:sp<8.?1.:sp<12.?2.:sp<31.?3.:0.;
 float q=1.-(1.-k)*(1.-k);float s=mix(a2.x,a2.y,cls==2.?q:k);
 float f=cls==0.?1.9:cls==1.?1.55:cls==2.?1.32:sp==13.?1.15:1.9;if(sp==2.)f=2.6;else if(sp==1.)f=1.45;else if(sp==3.)f=1.28;else if(sp>=100.)f=1.5;else if(sp==14.)f=1.5;
 float hs=s*.5*f;vec4 mv=viewMatrix*vec4(p,1.);float px=-mv.z*.00075;float thin=1.;if(hs<px*1.6){thin=max(hs/(px*1.6),.0);hs=px*1.6;}
 vec2 c=position.xy,ax=vec2(0.,1.);float len=1.;vec3 vv=(viewMatrix*vec4(v,0.)).xyz;float sl=length(vv.xy),s0=length(a1.xyz)+.01;
 if(a4.w>0.&&sl>.001){ax=vv.xy/sl;len=1.+a4.w*1.25*min(1.,sl/(s0*.55+.2));}
 else if(cls==1.){float r=(a2.z-3.1416)*.16+a2.w*age*.1;vec2 i0=(viewMatrix*vec4(a1.xyz,0.)).xy;ax=normalize(i0/(length(i0)+1.2)*1.5+vec2(sin(r),cos(r))*.8+vec2(1e-4));len=1.2;}
 else {float r=a2.z+a2.w*(dr>.01?e:age);ax=vec2(sin(r),cos(r));}
 vec2 off=vec2(ax.y,-ax.x)*c.x*hs+ax*c.y*hs*len;if(a4.w>0.)off-=ax*hs*(len-1.)*.8;
 mv.xy+=off;gl_Position=projectionMatrix*mv;vec4 b=projectionMatrix*(mv+vec4(0.,0.,.12+hs*(cls==3.?.2:.8),0.));gl_Position.z=b.z/b.w*gl_Position.w;
 float wy=p.y+off.y*.62;vF=cls==1.||cls==2.?smoothstep(-.42*hs,.35*hs,wy):1.;
 // 그림 칸
 vec2 cu=c*vec2(.5,-.5)*.96+.5;float id=sp>=100.?sp-100.:sp;
 if(sp>=100.)vC=vec2(.75,.5)+(vec2(mod(id,4.),floor(id/4.))+cu)*vec2(.0625,.125);else vC=(vec2(mod(id,8.),floor(id/8.))+cu)*vec2(.125,.25);
 float fd=farDark(p);vec3 L=a5.z>.98||cls==1.?vec3(1.):vec3(1.);if(a5.z<=.98&&cls!=1.){L=sceneLight(p+vec3(0.,.4,0.))*1.8+vec3(.085,.095,.11);L=mix(vec3(dot(L,vec3(.33))),L,.55);L=mix(L,vec3(1.),a5.z);}
 vCol=vec4(a3.rgb*a3.w*L*(1.-fd*(.45+.5*(1.-a5.z)))*thin,a5.z);vK=vec4(k,cls,a5.y,sp);vM=vec4(land,age,len,fd);
}`;
const P_FS = HEAD + `
varying vec2 vC;varying vec4 vCol;varying vec4 vK;varying vec4 vM;varying float vF;
void main(){
 vec3 t=texture2D(uAtlas,vC).rgb;float k=vK.x;vec3 c=vCol.rgb,o;float al,add=vCol.a;
 if(vK.y<.5){float f=smoothstep(0.,.04,k)*pow(1.-k,1.35);float m=vK.w>=100.?smoothstep(.42,.58,t.r)+t.r*.35:t.r;o=hot(sat(c,1.+k*.6)*m,t.g*.75*(1.-k*.7))+c*t.g*.6*m;o*=f;al=m*f;}
 else if(vK.y<1.5){float e=k*k*.75+k*.2;float n=t.r*(.50+.85*t.b);float m=smoothstep(e,e+.30,n)*vF;float h=clamp(t.g*1.25*(1.-k*.8)+(n-e)*.55,0.,1.);
  o=hot(sat(c,mix(1.9,.95,h)),h*h*.42*(1.-k))*(.14+1.55*h*h+.45*h);float f=smoothstep(0.,.05,k)*(1.-k*k);o*=m*f;al=m*f*.75;}
 else if(vK.y<2.5){float e=k*k*.62;float n=t.r*(.55+.75*t.b);float m=smoothstep(e*.9,e*.9+.42,n)*vF;float f=smoothstep(0.,.10,k)*pow(1.-k,.8);al=m*f*.66;o=c*mix(.42,1.45,t.g)*al;}
 else {float a=smoothstep(.35,.62,t.r)*smoothstep(1.,.78,k);if(a<.02)discard;float g=t.g;o=c*(.28+1.35*g*g+.25*g)*a+vCol.rgb*pow(g,6.)*add*1.5*a;al=a;}
 al*=1.-add;${OUT}
}`;

const D_VS = HEAD + `
attribute vec4 d0,d1,d2,d3,d4;varying vec2 vL;varying vec2 vW;flat varying vec4 vS;flat varying vec4 vCol;flat varying vec4 vA;flat varying vec4 vX;
void main(){
 float age=uT-d3.x,life=d3.y,ty=d1.z;bool tele=ty<4.;float tot=life>0.?life+(tele?.22:0.):1e9;
 if(d1.x<=0.||age<0.||age>tot||(d4.y>0.&&uT>d4.y+.2)){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 c=position.xy,l;float pad=ty<4.?.7:.35;bool lin=ty==2.||ty==13.;float ex=ty==4.?d1.x*.12+.3:ty==21.?0.:pad;
 if(lin){l=vec2(c.x*(d1.x*.5+pad),mix(-pad,d1.y+pad,c.y*.5+.5));}else l=c*(d1.x+ex);
 float s=sin(d0.w),co=cos(d0.w);vec3 p=d0.xyz+vec3(co*l.x+s*l.y,0.,-s*l.x+co*l.y);vL=l;vW=p.xz;vS=d1;vCol=d2;
 float fin=d3.z>0.?clamp(age/d3.z,0.,1.):1.;float k=life>0.?clamp(age/life,0.,1.):0.;if(d4.y>0.)fin*=clamp(1.-(uT-d4.y)/.18,0.,1.);
 vA=vec4(k,age,fin,d3.w>=0.?d3.w:k);vX=vec4(d4.x,life,life>0.?clamp((age-life)/.2,0.,1.):0.,d4.z);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const D_FS = HEAD + `
varying vec2 vL;varying vec2 vW;flat varying vec4 vS;flat varying vec4 vCol;flat varying vec4 vA;flat varying vec4 vX;
vec4 N(vec2 p){return textureLod(uNoise,p,0.);}
vec4 Nm(vec2 p){return texture2D(uNoise,p);}
vec2 rot(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float line(float d,float w){return exp(-d*d/(w*w));}
float glow(float d,float w){return exp(-abs(d)/w);}
vec3 big(float i,vec2 q){vec2 e=clamp(q*.5+.5,.004,.996);return texture2D(uAtlas,vec2((i+e.x)*.25,.5+e.y*.5)).rgb;}
float glyph(float i,vec2 q){if(max(abs(q.x),abs(q.y))>1.)return 0.;vec2 e=q*vec2(.5,-.5)+.5;i=mod(i,8.);return textureLod(uAtlas,vec2(.75,.5)+(vec2(mod(i,4.),floor(i/4.))+e)*vec2(.0625,.125),0.).r;}
// 위험 예고 공통: d 경계까지 거리(안쪽 음수, m), f 채움 좌표 0~1
void tele(float d,float f,out vec3 o,out float al){
 float k=vA.x,pg=vA.w,post=vX.z;vec3 c=vCol.rgb*vCol.a;float in_=smoothstep(.015,-.015,d);
 float hz=smoothstep(.36,.44,abs(fract(vW.x*1.5-uT*.8)-.5));vec4 n=Nm(vW*.16+uT*.02);float dp=exp(min(d,0.)/.9);
 float puls=.78+.22*sin(uT*(7.+16.*pg*pg));
 float edge=line(d,.055)*1.9*puls+(d<0.?glow(d,.34)*.62:glow(d,.10)*.55*smoothstep(.7,.3,d));
 float full=smoothstep(pg+.012,pg-.012,f)*in_,front=line((f-pg)*(1.+2.*pg),.022)*in_*step(.01,pg)*step(pg,.995);
 float body=in_*(.035+.07*hz*(.35+dp)+.10*dp+.05*n.r)+full*(.10+.13*hz+.30*n.a*n.a+.10*smoothstep(pg-.25,pg,f));
 float fl=smoothstep(.93,1.,k)*(1.-post);float br=.25+1.5*n.a*n.a;
 o=c*(edge+body)+hot(c,.45)*front*.85+hot(c,.42)*in_*fl*br*(.30+.75*dp)+hot(c,.8)*(line(d,.075)*1.3+glow(d,.20)*.5*smoothstep(.7,.25,d))*fl;
 al=in_*(.24+.14*full);float fd=vA.z*(1.-post*post);o*=fd;al*=fd;}
void main(){
 float ty=vS.z,k=vA.x,age=vA.y,fin=vA.z,pg=vA.w,sd=vX.x,R=vS.x,life=vX.y;vec2 p=vL;float r=length(p),q=r/R,an=atan(p.x,p.y);vec3 c=vCol.rgb*vCol.a,o=vec3(0.);float al=0.;
 float late=life>0.?smoothstep(1.,.62,k):1.;float fdk=smoothstep(uDark.x,uDark.y,distance(vW,uHero.xz));
 if(ty<.5){tele(r-R,q,o,al);if(r<R){float tk=smoothstep(.93,1.,q)*0.+line(q-.80,.012)*step(.5,fract(an*12./TAU+uT*.12));o+=c*tk*.55*fin*(1.-vX.z);}}
 else if(ty<1.5){float a=abs(an)-vS.w;float d=max(r-R,a>1.5708?r:sin(clamp(a,-1.57,1.57))*r);tele(d,q,o,al);}
 else if(ty<2.5){vec2 e=vec2(abs(p.x)-vS.x*.5,abs(p.y-vS.y*.5)-vS.y*.5);float d=length(max(e,0.))+min(max(e.x,e.y),0.);tele(d,p.y/vS.y,o,al);if(d<0.){float ch=fract((p.y-abs(p.x)*.9)*.55-uT*1.5);o+=c*smoothstep(.80,.92,ch)*smoothstep(1.,.95,ch)*.42*fin*(1.-vX.z);}}
 else if(ty<3.5){float ir=vS.y;float d=max(r-R,ir-r);tele(d,(R-r)/max(.1,R-ir),o,al);if(r<ir){float g=line(r-ir+.16,.05)*.55*step(.45,fract(an*10./TAU-uT*.1));o+=vec3(.25,.75,1.)*g*fin*(1.-vX.z);}}
 else if(ty<4.5){ // 퍼지는 충격 고리
  float e=1.-pow(1.-k,2.6),rf=R*mix(.12,1.,e),w=R*mix(.26,.075,e)+.08,d=r-rf;float n1=N(vec2(an/TAU*3.,r*.10/R*2.-k*.35+sd)).r,n2=N(vec2(an/TAU*13.,k*.10+sd*3.)).r;
  d+=(n1-.5)*w*.20;float b=smoothstep(.05+.02*R,-.01,d)*exp(min(d,0.)/(w*(.35+1.2*n2)));float lead=line(d,.032+.010*R);float f=pow(1.-k,1.5);
  float ray=smoothstep(.45,.95,n2)*exp(min(d,0.)/(w*2.6))*step(d,.0);o=(sat(c,1.35)*b*(.25+.75*n1)+hot(c,.55)*lead*(.55+.9*n1)+sat(c,1.2)*ray*.16)*f;al=b*f*.18;}
 else if(ty<5.5){ // 마법진
  float gi=smoothstep(0.,1.,fin),w=.022+.008*R,s1=uT*.35,s2=-uT*.22;float dr=smoothstep(gi*1.02-.02,gi*1.02-.10,fract(an/TAU+.5)*(1.-step(.999,gi))-.0001);if(gi>=.999)dr=1.;
  float L=line(r-R*.985,w)*1.2+line(r-R*.93,w*.6)*.8+line(r-R*.70,w*.75)+line(r-R*.665,w*.45)*.6+line(r-R*.30,w*.7)*.9;
  float cnt=12.,ga=(an+s1)/TAU*cnt,gid=floor(ga);vec2 gp=vec2((fract(ga)-.5)*TAU/cnt*r,(r-R*.815))/(R*.085);float gl=glyph(gid*3.+floor(sd*8.),gp);L+=smoothstep(.40,.60,gl)*1.05+gl*.25;
  vec2 h=rot(p,s2);float hx=1e9,hy=1e9;for(int i=0;i<3;i++){float a=TAU/3.*float(i);hx=min(hx,R*.333-dot(h,vec2(sin(a),cos(a))));hy=min(hy,R*.333-dot(h,vec2(sin(a+3.14159),cos(a+3.14159))));}
  float ins=step(r,R*.67);L+=(line(hx,w*.8)*step(-w*2.,hy+R)+line(hy,w*.8))*ins*.95;
  float ka=floor((atan(h.x,h.y)/TAU)*6.+.5)/6.*TAU;vec2 kp=h-vec2(sin(ka),cos(ka))*R*.67;float kr=length(kp);L*=mix(1.,smoothstep(R*.06,R*.075,kr),1.);L+=line(kr-R*.075,w*.8)+exp(-kr*kr/(R*R*.0012))*1.2;
  float cg=glyph(floor(sd*8.)+3.,p/(R*.19));L+=smoothstep(.40,.60,cg)*1.1+cg*.3;
  float n=Nm(vW*.22+uT*.03).a;float halo_=glow(r-R*.96,.10*R)*.30+.10*smoothstep(1.,.2,q)*(.4+1.2*n)+.10*step(q,1.)*smoothstep(.5,1.,q);float sw=pow(.5+.5*cos(an-uT*2.2),10.)*step(q,.985)*smoothstep(.1,1.,q)*.30;
  float f=(life>0.?smoothstep(1.,.70,k):1.)*(.88+.12*sin(uT*9.+sd*9.));o=(hot(c,.35)*L*(.55+.75*n)+c*(halo_+sw))*dr*f*min(1.,fin*1.6);al=(halo_*.35+min(L,1.)*.25)*f*dr;}
 else if(ty<6.5){ // 그을음
  vec4 n=Nm(p*.16/max(1.,R*.4)+sd),m=Nm(p*.55+sd*2.);float e=q+(n.r-.5)*.75+(m.a-.5)*.28;float a=smoothstep(1.0,.28,e);float ap=min(1.,age/.08);vec3 L=sceneLight(vec3(vW.x,.1,vW.y));
  al=a*.88*late*ap;o=vec3(.020,.015,.012)*L*al*(1.+m.a);float ck=smoothstep(.11,.0,Nm(p*.42+sd*3.+(m.rg-.5)*.10).b)*smoothstep(.95,.30,e)*smoothstep(.35,.75,m.g+.25*exp(-age*2.));float em=exp(-age*1.15);float fl=N(p*.5+uT*.12).a;o+=sat(c,1.2+.9*(1.-em))*ck*em*(1.2+3.*fl)*1.3+sat(c,1.5)*a*exp(-age*4.)*1.1;}
 else if(ty<7.5){ // 피
  vec3 t=big(1.,p/R*.97);float g=1.-exp(-age*13.);vec4 m=Nm(p*.5+sd);float h=t.r+(m.a-.5)*.13;float th=mix(.78,.5,g);float a=smoothstep(th-.05,th+.05,h);if(q>1.)a=0.;
  vec2 e=vec2(.012*R,0.);float hx=big(1.,(p+e.xy)/R*.97).r-t.r,hy=big(1.,(p+e.yx)/R*.97).r-t.r;vec3 nn=normalize(vec3(-(hx)*2.2+(m.r-.5)*.5,.55,-(hy)*2.2+(m.g-.5)*.5));vec3 L=sceneLight(vec3(vW.x,.2,vW.y));float sp=pow(max(dot(nn,normalize(vec3(.35,1.05,.55))),0.),46.);
  al=a*.93*late;vec3 bc=vCol.rgb*min(vCol.a,1.5);o=(bc*(.36+.70*t.g)*(L*1.25+.03)+L*sp*.75*(.4+bc))*al;}
 else if(ty<8.5){ // 달아오른 균열
  vec3 t=big(0.,p/R*.98);float g=1.-exp(-age*16.);float rv=smoothstep(g*1.15,g*1.15-.18,q)*smoothstep(1.02,.80,q);vec4 m=Nm(p*.7+sd);float cool=life>0.?pow(max(0.,1.-k),1.7):1.;
  float D=(1.-t.r)*.12*R*(1.+.7*(m.a-.5))+(m.g-.5)*.012*R;float w=(.022+.0115*R)*(1.-.72*q)*(.75+.55*cool)*(.55+.9*m.r);float core=smoothstep(w,w*.35,D)*rv;float lip=smoothstep(w*2.4,w,D)*rv*(1.-core);vec3 L=sceneLight(vec3(vW.x,.1,vW.y));
  float heat=cool*cool*(1.15-.75*q)*(.35+1.2*N(p*.35+uT*.10+sd).a);float dirt=smoothstep(1.,.2,q+(m.r-.5)*.5)*.40*rv;
  al=max(max(core*.96,lip*.35),dirt)*late;o=vec3(.012)*L*al+L*lip*.05*late;o+=(hot(sat(c,mix(2.2,.95,min(1.,heat*1.2))),min(1.,heat*.85))*core*heat*1.55+sat(c,1.5)*exp(-D/(w*3.4))*rv*heat*.42)*late+c*exp(-age*9.)*rv*smoothstep(1.,.0,q)*.5;}
 else if(ty<9.5){ // 서리
  float g=1.-exp(-age*9.);vec2 u=p/R*.98;vec3 t=big(2.,u),t2=big(2.,rot(u,2.4)*1.35);vec4 m=Nm(p*.45+sd);float rv=smoothstep(g*1.12,g*1.12-.22,q+(m.r-.5)*.25);float f=max(smoothstep(.42,.86,t.r),smoothstep(.45,.9,t2.r)*.55*smoothstep(.75,.5,q));
  float sheet=smoothstep(1.,.25,q+(m.r-.5)*.8)*rv;vec3 L=sceneLight(vec3(vW.x,.2,vW.y));float gli=pow(max(0.,Nm(vW*.55).a*1.5-.62),4.)*22.*(.5+.5*sin(uT*2.+vW.x*9.+vW.y*7.));
  al=(sheet*.30+f*rv*.34)*late;o=(mix(vec3(.26,.46,.62),vCol.rgb,.5)*(L*.62+.03)*(.30+.5*m.a))*al+(hot(c,.25)*f*rv*(.07+1.1*exp(-age*3.6))+c*sheet*(.035+.45*exp(-age*5.))+vec3(.8,.95,1.)*gli*sheet*.55)*late*vCol.a*.62;}
 else if(ty<10.5){ // 타는 바닥
  vec2 up=normalize(vec2(-1.,-1.));vec2 w=vW;float a0=N(w*.17+sd).r;vec2 dst=vec2(N(w*.33-up*uT*.13).a,N(w*.33-up*uT*.16+.5).g)-.5;float n=Nm(w*.30+dst*.16-up*uT*.30).a*.6+Nm(w*.62+dst*.2-up*uT*.52+.3).g*.5;
  float edge=smoothstep(1.02,.55,q+(a0-.5)*.55+(dst.x)*.25);float gr=min(1.,age*5.);float d=n*1.15+edge*.62-1.04+.0;float fl=smoothstep(.0,.42,d*gr)*edge;float hh=smoothstep(.12,.70,d);
  float ck=smoothstep(.10,.0,Nm(w*.27+dst*.12+sd).b)*edge*smoothstep(.35,.7,a0);float lt=life>0.?smoothstep(1.,.86,k):1.;vec3 L=sceneLight(vec3(vW.x,.1,vW.y));al=(edge*.62+fl*.25)*lt;o=vec3(.015,.01,.008)*L*al+(hot(sat(c,mix(1.8,1.,hh)),hh*.75)*fl*(.35+1.5*hh*hh)+sat(c,1.4)*ck*.8+sat(c,1.5)*edge*(.10+.16*n))*lt;}
 else if(ty<11.5){ // 연기 깔림
  float a=uT*.10;vec2 u=rot(p,a*.6/(.5+q));float n=Nm(u*.13+sd+uT*.008).r*.65+Nm(u*.31-uT*.014+sd).a*.45;float e=smoothstep(1.,.35,q+(n-.55)*.9);float gr=min(1.,age*2.5);al=min(1.,e*(.45+.75*n))*late*gr*.88;vec3 L=sceneLight(vec3(vW.x,.6,vW.y))*1.7+.09;L=mix(vec3(dot(L,vec3(.33))),L,.55);o=vCol.rgb*vCol.a*L*al*(.35+1.3*n);}
 else if(ty<12.5){ // 조준 원
  float w=.030+.006*R;float sg=smoothstep(.02,.05,abs(fract(an/TAU*4.+uT*.12)-.5));o=c*(line(r-R,w)*1.25+line(r-R*.90,w*.6)*sg*.7+glow(r-R,.16)*.28*step(r,R)+.07*step(r,R)*(.5+q*q*1.2)+line(r-R*(1.-fract(uT*.7)),w*1.4)*.30*(1.-fract(uT*.7))*step(r,R));float cr=min(abs(p.x),abs(p.y));o+=c*line(cr,.022)*step(r,.30)*1.0;al=step(r,R)*.08;}
 else if(ty<13.5){ // 조준 선
  float hw=vS.x*.5,H=vS.y,t=p.y/H;float tip=smoothstep(H,H-hw*1.4,p.y+abs(p.x)*1.1);float in_=smoothstep(.02,-.02,abs(p.x)-hw)*step(0.,p.y)*tip;float ch=fract((p.y+abs(p.x)*1.0)*.50-uT*1.3);float cv=smoothstep(.62,.95,ch)*step(ch,.97);
  float de=min(hw-abs(p.x),(H-p.y-abs(p.x)*1.1)*.66);float fd=smoothstep(0.,.18,t);o=c*((line(de,.045)*1.15+glow(de,.14)*.24*step(0.,de))*step(0.,p.y)*step(-.12,de)*fd+in_*(.06+.20*cv*(.4+t)+.10*t)*fd);al=in_*.08;}
 else if(ty<14.5){ // 조준 부채꼴
  float a=vS.w-abs(an);float in_=smoothstep(-.02,.02,a*r)*smoothstep(.02,-.02,r-R);float ch=fract(q*3.-uT*1.1);o=c*(line(r-R,.045)*step(0.,a)*1.2+line(a*r,.040)*step(r,R)*smoothstep(.05,.4,q)*.9+in_*(.05+.16*q*q+.13*smoothstep(.7,.97,ch)*q));al=in_*.08;}
 else if(ty<15.5){float ds=smoothstep(.18,.24,abs(fract(an/TAU*floor(R*5.)+uT*.05)-.5));o=c*(line(r-R,.028)*ds*.75+glow(r-R,.35)*.07*step(r,R));al=0.;}
 else if(ty<16.5){float a=exp(-q*q*1.7)*smoothstep(1.,.6,q);al=a*.80*min(1.,vCol.a)*late;o=vCol.rgb*al*.0;}
 else if(ty<17.5){ // 표적
  float z=life>0.?mix(1.7,1.,1.-pow(1.-k,3.)):1.+.05*sin(uT*5.);float rr=R*.78*z;vec2 u=rot(p,uT*.9+(1.-k)*(life>0.?1.6:0.));float aa=atan(u.x,u.y);float sg=smoothstep(.20,.25,abs(fract(aa/TAU*4.)-.5));float w=.034+.006*R;
  float tri=0.;vec2 f=vec2(abs(u.x),abs(u.y));vec2 m=f.x>f.y?f:f.yx;float td=max(m.y-(m.x-rr*.62)*.55,m.x-rr*.88);tri=smoothstep(.03,-.03,td)*step(rr*.62,m.x);
  float f2=life>0.?smoothstep(0.,.12,k)*(1.-smoothstep(.94,1.,k)):1.;o=c*(line(r-rr,w)*sg*1.4+glow(r-rr,.09)*sg*.35+tri*1.1+line(r-R*.10,.03)*.8+exp(-q*q*3.)*.10)*f2;al=exp(-q*q*3.)*.12*f2;}
 else if(ty<18.5){ // 바닥 빛무리
  float rays=pow(N(vec2(an/TAU*5.+uT*.02,sd)).a,2.)*1.5+pow(N(vec2(an/TAU*8.-uT*.03,sd+.4)).r,2.);float f=smoothstep(1.,0.,q);o=c*(f*f*.55+f*rays*.55+exp(-q*q*26.)*.7)*late;al=0.;}
 else if(ty<19.5){ // 거미줄
  float a=an/TAU*11.;float id=floor(a);float ap=age*7.;float rv=smoothstep(ap,ap-.25,q);float sp=abs(fract(a)-.5);float ang=(.5-sp)*TAU/11.*r;float ln=line(ang,.018+.006*R);float sag=q*(1.+.10*cos((fract(a)-.5)*TAU));float cn=abs(fract(sag*6.5+N(vec2(id*.137,sd)).r*.8)-.5)/6.5*R;ln=max(ln,line(cn,.016+.004*R)*.8*step(.10,q));float br=smoothstep(.25,.5,Nm(p*.23+sd).r+.25*(1.-q));vec3 L=sceneLight(vec3(vW.x,.2,vW.y));al=ln*br*rv*smoothstep(1.,.86,q)*.8*late;o=vCol.rgb*vCol.a*(L+.12)*al;}
 fin=ty<3.5||(ty>4.5&&ty<5.5)?1.:fin;float dk=ty<3.5?1.:1.-fdk*(ty>5.5&&ty<11.5&&ty!=10.?1.:.6);o*=fin*dk;al*=fin;${OUT}
}`;

const S_VS = HEAD + `
attribute vec4 s0,s1,s2,s3,s4;varying vec2 vU;varying vec4 vA;varying vec4 vB;varying vec3 vC1;varying vec3 vC2;
vec3 rollYaw(vec3 q){float t=s1.z,c=cos(t),s=sin(t);q=vec3(q.x*c+q.y*s,-q.x*s+q.y*c,q.z);float y=s0.w,cy=cos(y),sy=sin(y);return vec3(cy*q.x+sy*q.z,q.y,-sy*q.x+cy*q.z);}
void main(){
 float age=uT-s4.x,k=age/s4.y,u=position.x,v=position.y;bool st=s4.w>.5;if((!st&&(age<0.||k>=1.))||s4.y<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float R=s1.x,arc=s1.y,dir=s1.w,sw=.44,hd=st?1.:1.-pow(1.-min(1.,k/sw),2.6);float tp=st?0.:sw*(1.-pow(1.-min(u,.999),.3846));float la=st?0.:clamp((k-tp)/(1.-tp),0.,1.);
 float th=dir*(u-.5)*arc;float W=s3.w*R*.40*(st?pow(sin(3.14159*u),.62):pow(u,.62)*(1.-.35*u)*1.18);float tpr=st?1.:smoothstep(hd+.004,hd-.20,u);W*=tpr;W*=1.-.35*la;
 float Ro=R*(.95+.07*sin(3.14159*u))+R*.05*la;vec3 rd=vec3(sin(th),0.,cos(th)),tg=vec3(cos(th),0.,-sin(th))*dir;rd=rollYaw(rd);tg=rollYaw(tg);
 vec3 ct=s0.xyz,po=ct+rd*Ro;vec3 e=normalize(cameraPosition-po),cr=normalize(cross(tg,e));if(dot(cr,rd)<0.)cr=-cr;vec3 wd=normalize(mix(rd,cr,.38));vec3 p=po-wd*W*(1.-v);p.y=max(p.y,.05);
 vU=vec2(u,v);vA=vec4(la,hd,k,s4.z);vB=vec4(arc*R,st?1.:0.,s2.w,W);vC1=s2.rgb;vC2=s3.rgb;
 vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vec4 b=projectionMatrix*(mv+vec4(0.,0.,.7,0.));gl_Position.z=b.z/b.w*gl_Position.w;
}`;
const S_FS = HEAD + `
varying vec2 vU;varying vec4 vA;varying vec4 vB;varying vec3 vC1;varying vec3 vC2;
void main(){
 float u=vU.x,v=vU.y,la=vA.x,hd=vA.y,sd=vA.w,I=vB.z;vec3 o;float al;if(u>hd+.004)discard;float L=vB.x;
 float n=texture2D(uNoise,vec2(u*L*.075-uT*.9*(vB.y>.5?1.:.35)+sd,v*.42+sd*2.)).a;float n2=texture2D(uNoise,vec2(u*L*.045+sd*3.,v*1.15-la*.12)).r;float n3=texture2D(uNoise,vec2(u*L*.16+sd,v*2.6+sd)).a;
 float o1=smoothstep(1.,.965,v);float ln=texture2D(uNoise,vec2(u*L*.022+sd*2.,v*2.1+sd)).r;float st=n*.40+n2*.22+smoothstep(.25,.75,ln)*.38;float er=la*1.32-.10;float field=st*.70+v*.40;float bd=o1*smoothstep(er,er+.20,field)*smoothstep(0.,.42+.25*n2,v);
 float lines=mix(.22,1.35,smoothstep(.32,.70,ln*.7+n3*.3));float core=smoothstep(.70,.93,v+(n-.5)*.10)*o1*smoothstep(er-.12,er+.10,field);float hd1=vB.y>.5?1.:exp(-(hd-u)*3.2)*(1.-vA.z*.8);
 float f=pow(1.-la,1.25);vec3 c1=vC1*I,c2=vC2*I;o=(sat(c1,1.35)*bd*lines*(.20+.95*v*v)*1.05+c1*core*.55+hot(c2,.45+.4*hd1)*core*core*(.55+1.15*hd1))*f;
 o+=c1*o1*smoothstep(.86,.99,v)*(.35+.6*hd1)*f;al=(bd*(.18+.30*v)+core*.30)*f;o*=smoothstep(0.,.06,u);al*=smoothstep(0.,.06,u);${OUT}
}`;

const T_VS = HEAD + `attribute vec4 tA;attribute vec4 tC;varying vec4 vA;varying vec4 vC4;void main(){vA=tA;vC4=tC;vec4 mv=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;vec4 b=projectionMatrix*(mv+vec4(0.,0.,.35,0.));gl_Position.z=b.z/b.w*gl_Position.w;}`;
const T_FS = HEAD + `varying vec4 vA;varying vec4 vC4;void main(){
 float a=vA.x,v=vA.y,s=vA.z;vec3 c=vC4.rgb,o;float al;float n=texture2D(uNoise,vec2(s*.16,v*.55+vA.w)).a,n2=texture2D(uNoise,vec2(s*.07+.3,v*1.6+vA.w)).r;
 float o1=smoothstep(1.,.94,v);float er=a*1.2-.12,fl=n*.42+n2*.25+v*.48;float bd=smoothstep(er,er+.24,fl)*smoothstep(0.,.5,v)*o1;float core=smoothstep(.76,.97,v+(n-.5)*.08)*o1*smoothstep(er-.05,er+.15,fl);float f=pow(max(0.,1.-a),1.9)*vC4.a;
 o=(sat(c,1.3)*bd*(.16+.85*v*n2*smoothstep(.15,.75,n))+hot(c,.2+.6*(1.-a)*(1.-a))*core*(.6+1.3*(1.-a)))*f;al=bd*f*.22/max(1.,1.);${OUT}}`;

const L_VS = HEAD + `
attribute vec4 l0,l1,l2,l3,l4,l5,l6;varying vec4 vA;varying vec4 vB;varying vec3 vC;
vec3 jit(vec3 p,float a){float q=floor(uT*30.)+l5.y*17.;vec3 s=fract(p*vec3(7.13,5.71,6.37))*31.+q;return p+(vec3(h1(s.x+s.y*1.7),h1(s.y+s.z*2.3+3.),h1(s.z+s.x*1.3+7.))-.5)*a;}
void main(){
 float age=uT-l2.w,k=age/l3.w;if(age<0.||k>=1.||l3.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e=position.x*.5+.5,side=position.y;vec3 A=jit(l1.xyz,l6.y),B=jit(l2.xyz,l6.z),Z=jit(l0.xyz,l6.x),W=jit(l3.xyz,l6.w);
 vec4 a=viewMatrix*vec4(A,1.),b=viewMatrix*vec4(B,1.),z=viewMatrix*vec4(Z,1.),w=viewMatrix*vec4(W,1.);vec2 d=b.xy-a.xy,d0=a.xy-z.xy,d1=w.xy-b.xy;float ld=length(d)+1e-5;d/=ld;d0=length(d0)>1e-4?normalize(d0):d;d1=length(d1)>1e-4?normalize(d1):d;
 vec2 t=e<.5?normalize(d0+d+1e-5):normalize(d+d1+1e-5);vec2 nm=vec2(-t.y,t.x);float mt=1./max(.55,dot(nm,vec2(-d.y,d.x)));float u=mix(l0.w,l5.x,e);
 float wd=(l1.w<.14?l1.w:.14+(l1.w-.14)*.45)*.5,H=wd*7.+.05;float cap=l5.w>.5?1.:0.;vec4 mv=mix(a,b,e);mv.xy+=nm*side*H*mt;gl_Position=projectionMatrix*mv;vec4 bb=projectionMatrix*(mv+vec4(0.,0.,.9,0.));gl_Position.z=bb.z/bb.w*gl_Position.w;
 vA=vec4(side*H/wd,u,k,cap);vB=vec4(l5.y,l5.z,l4.w,ld*e+l0.w*3.);vC=l4.rgb;}`;
const L_FS = HEAD + `
varying vec4 vA;varying vec4 vB;varying vec3 vC;
void main(){
 float x=abs(vA.x),u=vA.y,k=vA.z;vec3 c=vC*vB.z,o;float al=0.;
 if(vA.w>.5){float tp=pow(max(0.,sin(3.14159*clamp(u,0.,1.))),.7)*smoothstep(0.,.05,u)*smoothstep(1.,.95,u);if(tp<.004)discard;float w=tp*(1.-k*k)*(1.+1.2*exp(-k*14.));float co=smoothstep(w,w*.35,x);float hl=exp(-x/(.9*w+.05))*step(.001,w);float f=pow(1.-k,1.1);o=(hot(c,.8)*co*1.5+c*hl*.62)*f*smoothstep(7.,5.,x);al=co*f*.3;}
 else{float tb=vB.y;float w=mix(1.,.25,u*tb);float q=floor(uT*30.);float fk=.55+.75*h1(q+vB.x*9.);float re=k<.18?1.4:k<.30?.45:k<.55?1.1:.7;float f=pow(1.-k,.9)*fk*re;float th=(1.-k*.55)*w;
  float co=smoothstep(th,th*.3,x),hl=exp(-x*1.25/w)*.46+exp(-x*.55/w)*.085;float n=texture2D(uNoise,vec2(vB.w*.35+vB.x,vA.x*.05+q*.137)).a;float st=smoothstep(.10,.0,abs(vA.x*.16-(n-.5)*1.5))*smoothstep(6.5,3.,x)*.38;
  o=(hot(c,.9)*co*1.35+sat(c,1.25)*(hl+st*.8))*f*smoothstep(7.,5.,x);al=co*f*.25;}
 ${OUT}}`;

const B_VS = HEAD + `attribute vec4 b0,b1,b2;varying vec2 vU;varying vec4 vC;varying vec4 vA;void main(){
 float age=uT-b2.x,life=b2.z;if(b0.w<=0.||age<0.||(life>0.&&age>life)||(b2.y>0.&&uT>b2.y+.3)){gl_Position=vec4(2.,2.,2.,1.);return;}
 float g=1.-pow(1.-min(1.,age/.32),3.);float f=b2.y>0.?1.-(uT-b2.y)/.3:1.;if(life>0.)f*=smoothstep(1.,.45,age/life);float x=position.x,y=position.y*.5+.5;vec3 p=b0.xyz;vec2 vd=normalize(cameraPosition.xz-p.xz);vec3 rt=vec3(vd.y,0.,-vd.x);p+=rt*x*b1.w*1.6;p.y+=y*b0.w*g;
 vU=vec2(x*1.6,y);vC=vec4(b1.rgb,f*(1.-.55*farDark(b0.xyz)));vA=vec4(b2.w,b0.w,age,b1.w);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const B_FS = HEAD + `varying vec2 vU;varying vec4 vC;varying vec4 vA;void main(){
 float x=vU.x,y=vU.y;vec3 c=vC.rgb,o;float al=0.;float n=texture2D(uNoise,vec2(x*.22+vA.x,y*vA.y*.055-uT*.32)).a,n2=texture2D(uNoise,vec2(x*.55+vA.x*3.,y*vA.y*.03-uT*.55)).r;float w=.30+.10*(n-.5);
 float body=exp(-x*x/(w*w*1.9)),core=exp(-x*x/(.0075+.004*n));float top=pow(1.-y,1.25),bot=smoothstep(0.,.035,y);float strk=smoothstep(.42,.8,n2);float flash=1.+2.5*exp(-vA.z*6.);
 o=(sat(c,1.15)*body*(.22+.75*n*n+.55*strk)*.62+hot(c,.6)*core*(.65+.6*n))*top*bot*vC.a*flash*smoothstep(1.6,1.1,abs(x));o+=c*exp(-y*vA.y*2.2)*body*.7*vC.a*bot;al=body*top*.10*vC.a;${OUT}}`;

const PR_VS = HEAD + `
attribute vec3 aP;attribute vec4 iC;attribute vec4 iV;uniform float uKind;varying vec3 vN;varying vec3 vP;varying vec3 vWp;varying vec4 vC;varying vec3 vE;varying float vSd;
void main(){
 vec3 p=position,n=normal;float sd=iV.w;vP=p;vE=aP;vC=iC;vSd=sd;
 if(uKind==1.){float tl=clamp((.32-p.z)/1.3,0.,1.);vec4 w=textureLod(uNoise,vec2(p.z*.35+uT*1.5,sd),0.);float b=textureLod(uNoise,vec2(atan(p.y,p.x)/TAU*2.,p.z*.42+uT*1.35+sd),0.).a;p.xy*=.72+.62*b;p.xy+=(vec2(w.r,w.g)-.5)*tl*.62;}
 vec4 w=instanceMatrix*vec4(p,1.);vec3 N=normalize(mat3(instanceMatrix)*n);float sc=length(instanceMatrix[1].xyz);
 if(aP.x==1.&&(uKind==3.||uKind==5.)){vec3 vd=iV.xyz;float sp=min(1.,length(vd));vec3 back=sp>.05?-vd/length(vd):vec3(0.,1.,0.);back=normalize(mix(vec3(0.,1.,0.),back,max(sp,.25)));float t=max(0.,dot(N,back));float b=textureLod(uNoise,vec2(p.x*.8+p.z*.6+sd,p.y*.5-uT*1.6),0.).a;w.xyz+=back*pow(t,1.6)*sc*(uKind==3.?2.6:1.15)*(.45+.95*b)*(.55+.45*sp);w.xyz+=N*(b-.4)*.18*sc;vE.y=pow(t,1.3);}
 vWp=w.xyz;vN=N;gl_Position=projectionMatrix*viewMatrix*w;
}`;
const PR_FS = HEAD + `
uniform float uKind;varying vec3 vN;varying vec3 vP;varying vec3 vWp;varying vec4 vC;varying vec3 vE;varying float vSd;
vec4 N3(vec3 p){vec3 n=abs(vN);return texture2D(uNoise,n.y>max(n.x,n.z)?p.xz:n.x>n.z?p.zy:p.xy);}
void flame(float h,float n,vec3 c,inout vec3 o,inout float al){float e=h*1.05-.08;float m=smoothstep(e,e+.32,n);float ht=clamp(1.-h*1.1+(n-.5)*.7,0.,1.);o=hot(sat(c,mix(2.,.95,ht)),ht*ht*.5)*(.25+1.9*ht*ht)*m;al=m*.45;}
void main(){
 vec3 V=normalize(cameraPosition-vWp),N=normalize(vN),c=vC.rgb,o=vec3(0.);float al=1.,nv=clamp(abs(dot(N,V)),0.,1.),fr=pow(1.-nv,2.);vec3 L=normalize(vec3(-.08,1.,.66)),H=normalize(L+V);float nl=max(0.,dot(N,L)),sp=pow(max(0.,dot(N,H)),50.);vec3 q=vP+vSd;
 if(uKind==0.){float n=texture2D(uNoise,q.xy*1.1+uT*.22).a,n2=texture2D(uNoise,q.zy*1.5-uT*.27).r,ce=texture2D(uNoise,q.xy*.9+q.z*.5-uT*.10).b;
  if(vE.x<.5){o=hot(c,.95*nv*nv)*(.7+1.5*nv*nv+.7*n)+c*smoothstep(.16,.02,ce)*1.4+c*fr*.9;al=1.;}else{float s=smoothstep(.40,.72,n*.6+n2*.5);o=c*(fr*fr*.9+s*fr*1.6);al=s*fr*.25;}}
 else if(uKind==1.){float t=clamp((.34-vP.z)/1.32,0.,1.);float n=texture2D(uNoise,vec2(atan(vP.y,vP.x)/TAU*2.+vSd,vP.z*.5+uT*1.7)).a*.6+texture2D(uNoise,vec2(vP.z*1.1+uT*2.4,vP.x*1.6+vSd)).r*.4;if(vE.x<.5){flame(t*.95+(1.-nv)*.32,n+.20,c,o,al);o+=hot(c,.8)*pow(nv,2.)*pow(1.-t,3.)*1.6;}else{flame(t*.8+(1.-nv)*.75+.10,n,c,o,al);o*=.8;al*=.5;}}
 else if(uKind==2.||uKind==6.){float n=N3(q*.7).a,ce=N3(q*.55).b;float g=uKind==6.?smoothstep(.0,1.,vE.y):.6+.4*vE.y;vec3 deep=sat(c,2.2)*.20;o=mix(deep,c*.62,smoothstep(-.3,.9,N.y+.4*N.x))*(.40+.75*nl)*(.7+.6*n);o+=hot(c,.5)*pow(fr,1.3)*1.15+vec3(1.)*sp*2.2+hot(c,.4)*smoothstep(.10,.0,ce)*.45+c*g*.42;o+=hot(c,.6)*vE.z*1.4;al=.93;if(uKind==6.){float bs=smoothstep(.0,.16,vP.y);o*=mix(.35,1.,bs);}}
 else if(uKind==3.||uKind==5.){if(vE.x<.5){if(uKind==3.){float ce=N3(q*.62).b,n=N3(q*.5+uT*.03).a;float ck=smoothstep(.24,.03,ce);o=vec3(.10,.07,.055)*(.25+1.*nl)*(.6+.8*n)+hot(sat(c,1.3),ck*.6)*ck*(1.6+2.2*n)+c*fr*.9+sat(c,1.5)*.18;}
   else{float n=N3(q*1.1).a;o=vec3(.70,.62,.46)*(.16+.85*nl)*(.5+.8*n)*vE.z*vE.z+c*fr*1.25+c*.10*vE.z+vec3(1.)*sp*.25;}}
  else if(vE.x<1.5){float h=vE.y;float n=N3(vWp*.42*vec3(1.,.8,1.)+vec3(0.,-uT*1.25,uT*.2)).a*.62+N3(vWp*.9+vec3(uT*.3,-uT*2.1,0.)).r*.42;flame(h*.85+(1.-nv)*.30+(uKind==5.?.16:.04),n+.06,c,o,al);o*=uKind==3.?1.05:.8;al*=.8;if(uKind==5.){float fm=smoothstep(.02,.30,h)*.92+.08;o*=fm;al*=fm;}else if(h<.03){o*=.55;}}
  else{o=hot(c,.55)*(2.6+.8*sin(uT*23.+vSd*9.));}}
 else if(uKind==4.){float n=texture2D(uNoise,vec2(vP.x*.55+vSd,vP.y*.20-uT*.42)).a,n2=texture2D(uNoise,vec2(vP.x*.9+vP.y*.13+vSd,vP.y*.34+uT*.25)).r,ce=texture2D(uNoise,vec2(vP.x*.7,vP.y*.35)+vSd).b;
  if(vE.x<.5){float e=vE.y;o=sat(c,1.7)*(.05+1.25*pow(n*n2*1.7,2.))*(.35+.9*nl)+c*smoothstep(.07,.0,ce)*(.3+1.1*n)*.9+vec3(.03,.012,.014)*(1.+3.*nl);o+=hot(c,.62)*smoothstep(.80,1.,e)*1.9+c*smoothstep(.45,1.,e)*.32;float fu=smoothstep(.20,.13,e)*smoothstep(.16,.28,vE.z)*smoothstep(.98,.9,vE.z);float gy=fract(vP.y*1.55);float gi=floor(vP.y*1.55);vec2 gq=vec2(vP.x/.26,(gy-.5)*2.4);float gg=max(abs(gq.x),abs(gq.y))<1.?textureLod(uAtlas,vec2(.75,.5)+(vec2(mod(gi,4.),floor(mod(gi,8.)/4.))+gq*vec2(.5,-.5)+.5)*vec2(.0625,.125),0.).r:0.;o=mix(o,sat(c,2.)*.03,fu*.85)+hot(c,.55)*smoothstep(.42,.58,gg)*(1.5+1.4*sin(uT*7.-vP.y*2.))*step(.2,vE.z);o+=vec3(1.)*sp*1.1+c*fr*.8;al=.96;}
  else{o=vec3(.09,.05,.055)*(.3+1.4*nl)+vec3(1.,.8,.7)*sp*1.3+c*fr*1.1+c*vE.y*2.2;al=1.;}}
 else {float r=length(vP.xz);if(vE.x<.5){o=hot(c,.7)*pow(1.-nv,5.)*3.2;al=1.;}
  else if(vE.x<1.5){float rr=vE.y,an=atan(vP.x,vP.z);float sw=an/TAU+log(r+.2)*.95+uT*.55;float n=texture2D(uNoise,vec2(sw*3.,r*.35-uT*.10+vSd)).a,n2=texture2D(uNoise,vec2(sw*7.,r*.9+uT*.05)).r;float bd=smoothstep(.0,.07,rr)*pow(1.-rr,1.35);float m=smoothstep(.30,.78,n*.62+n2*.42+.22*(1.-rr));float dop=1.+.55*sin(an+.8);
   o=(hot(c,(1.-rr)*.9)*pow(1.-rr,2.)*2.6+c*.9*m+sat(c,1.6)*.35)*m*bd*dop*1.7;al=bd*m*.6;}
  else{o=c*pow(fr,2.2)*.8;al=0.;o*=smoothstep(0.,.25,nv);}}
 float a=vC.a;o*=a;al*=a;${OUT}
}`;

// ───────────────────────── 소품 지오메트리 ─────────────────────────
const M = new T.Matrix4(), QU = new T.Quaternion(), EU = new T.Euler(0, 0, 0, 'YXZ'), VA = V3(), VB = V3(), VC = V3(), VD = V3();
/** 조각들을 하나로 합친다. 조각: [지오메트리, {p,r,s, flat, col, mat, ap:[a,b,c]|fn(pos)->[a,b,c], warp(v)}] */
function merge(parts) {
  const P = [], N = [], C = [], A = [], X = [];
  for (const [g0, o = {}] of parts) {
    let g = g0.index ? g0.toNonIndexed() : g0.clone(); if (o.warp) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { VA.fromBufferAttribute(a, i); o.warp(VA); a.setXYZ(i, VA.x, VA.y, VA.z); } } const loc = g.attributes.position.clone();
    EU.set(...(o.r || [0, 0, 0])); M.compose(VA.set(...(o.p || [0, 0, 0])), QU.setFromEuler(EU), VB.set(...(o.s || [1, 1, 1]))); g.applyMatrix4(M); if (o.flat || o.warp) g.computeVertexNormals(); const a = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < a.count; i++) { P.push(a.getX(i), a.getY(i), a.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); const c = typeof o.col === 'function' ? o.col(VA.fromBufferAttribute(a, i)) : o.col || WHITE; C.push(...c); A.push(...(o.mat || [.8, 0, 0])); X.push(...(typeof o.ap === 'function' ? o.ap(VA.fromBufferAttribute(loc, i), VB.fromBufferAttribute(a, i)) : o.ap || [0, 0, 0])); }
  }
  const g = new T.BufferGeometry(), f = (k, v, s = 3) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), s)); f('position', P); f('normal', N); f('color', C); f('aMat', A); f('aP', X); return g;
}
const nz3 = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * .5 + Math.sin(y * 4.3 - z * 2.9 + 1.3) * .35 + Math.sin(z * 5.7 + x * 2.2 + 4.1) * .3;
const cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), box = (x, y, z) => new T.BoxGeometry(x, y, z), ball = (r, d = 1) => new T.IcosahedronGeometry(r, d);
/** 두 점을 잇는 뼈대(원기둥) */
function bone(a, b, r0, r1, o) { VA.set(...a); VB.set(...b); VC.copy(VB).sub(VA); const L = VC.length(); QU.setFromUnitVectors(VD.set(0, 1, 0), VC.normalize()); const g = new T.CylinderGeometry(r1, r0, L, 6, 1); g.applyMatrix4(new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), QU, new T.Vector3(1, 1, 1))); return [g, o]; }
function crystal(h, r, n = 6, tip = .32) { const g = new T.CylinderGeometry(0, r, h * tip, n, 1).translate(0, h * (1 - tip / 2), 0), b = new T.CylinderGeometry(r, r * .62, h * (1 - tip), n, 1).translate(0, h * (1 - tip) / 2, 0); return [g, b]; }
const GEO = {
  orb: () => ({ solid: merge([[ball(.2, 3), {}]]), shell: merge([[ball(.33, 3), { ap: [1, 0, 0] }]]) }),
  firebolt: () => { const prof = [[0, .36], [.10, .33], [.17, .24], [.205, .10], [.19, -.10], [.14, -.36], [.085, -.62], [.035, -.84], [0, -.98]].map(p => new T.Vector2(p[0], p[1])).reverse(), g = new T.LatheGeometry(prof, 14).rotateX(PI / 2); return { shell: merge([[g, {}], [g, { s: [1.75, 1.75, 1.12], ap: [1, 0, 0] }]]) }; },
  icebolt: () => { const [a, b] = crystal(.62, .105, 6, .5), P = []; for (const g of [a, b]) P.push([g, { r: [PI / 2, 0, 0], p: [0, 0, -.16], flat: true, ap: l => [0, l.y / .62, l.y > .5 ? .6 : 0] }]); for (let i = 0; i < 5; i++) { const t = i / 5 * TAU, [c, d] = crystal(.30 + (i % 2) * .12, .05, 5, .6); for (const g of [c, d]) P.push([g, { r: [PI / 2 + Math.cos(t) * .42, Math.sin(t) * .42, 0], p: [Math.sin(t) * .07, Math.cos(t) * .07, -.30], flat: true, ap: l => [0, l.y / .4, 0] }]); } return { solid: merge(P) }; },
  meteor: () => { const w = v => { const k = .74 + nz3(v.x * 1.1, v.y * 1.1, v.z * 1.1) * .15; v.multiplyScalar(k); }; return { solid: merge([[ball(1, 3), { warp: w, flat: true }]]), shell: merge([[ball(.98, 3), { ap: [1, 0, 0] }]]) }; },
  sword: () => {
    const P = [], BL = 3.05, W = .30, TH = .085, pts = [[0, 0], [W * .62, .42], [W * .86, .9], [W * .80, 1.8], [W * 1.0, 2.75], [W * .82, BL]];
    const v = []; for (let s = -1; s < 2; s += 2) for (let f = -1; f < 2; f += 2) for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], q = [[0, y0, i ? TH * f : 0], [0, y1, TH * f], [x1 * s, y1, 0], [x0 * s, y0, 0]]; const o = s * f > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; for (const k of o) v.push(q[k]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v.flat()), 3)); g.computeVertexNormals(); const wAt = y => { for (let i = 0; i < pts.length - 1; i++) if (y <= pts[i + 1][1] + 1e-4) { const k = (y - pts[i][1]) / (pts[i + 1][1] - pts[i][1]); return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k; } return W; };
    P.push([g, { ap: l => [0, Math.min(1, Math.abs(l.x) / Math.max(.001, wAt(l.y))), l.y / BL] }]);
    P.push([box(1.25, .13, .20), { p: [0, BL + .05, 0], flat: true, ap: [2, 0, 0], warp: q => { const k = Math.abs(q.x) / .62; q.y += -k * k * .20; q.z *= 1 - k * .5; q.y *= 1; } }], [cyl(.055, .062, .72, 8), { p: [0, BL + .47, 0], ap: [2, 0, 0] }], [new T.OctahedronGeometry(.13), { p: [0, BL + .90, 0], flat: true, ap: [2, .8, 0] }], [new T.OctahedronGeometry(.115), { p: [0, BL + .04, .09], s: [1, 1.2, .5], flat: true, ap: [2, 1, 0] }], [new T.OctahedronGeometry(.115), { p: [0, BL + .04, -.09], s: [1, 1.2, .5], flat: true, ap: [2, 1, 0] }]);
    for (const s of [-1, 1]) P.push([new T.ConeGeometry(.075, .34, 5), { p: [s * .64, BL - .22, 0], r: [0, 0, PI + s * .35], flat: true, ap: [2, .25, 0] }]);
    return { solid: merge(P) };
  },
  skull: () => {
    const P = [], cr = v => { const k = 1 - .10 * Math.max(0, -v.y / .2) + (v.z > .05 && v.y < .02 ? -.10 : 0); v.x *= k * (v.y < -.05 ? .84 : 1); v.z *= 1.14; if (v.z > .12 && Math.abs(v.y) < .07 && Math.abs(Math.abs(v.x) - .075) < .055) v.z -= .06; };
    P.push([ball(.20, 3), { warp: cr, p: [0, .05, -.02], ap: [0, 0, 1] }], [box(.17, .10, .13), { p: [0, -.115, .10], flat: true, ap: [0, 0, .85] }], [box(.15, .055, .17), { p: [0, -.215, .075], r: [.22, 0, 0], flat: true, ap: [0, 0, .8] }], [box(.30, .035, .06), { p: [0, .075, .165], r: [-.2, 0, 0], ap: [0, 0, 1.1] }]);
    for (let i = -2; i < 3; i++) P.push([box(.022, .042, .02), { p: [i * .031, -.168, .162], ap: [0, 0, 1.35] }], [box(.022, .036, .02), { p: [i * .030, -.193, .150], r: [.2, 0, 0], ap: [0, 0, 1.2] }]);
    for (const s of [-1, 1]) P.push([ball(.05, 1), { p: [s * .075, .02, .175], s: [1.05, .9, .45], ap: [2, 0, 0] }], [box(.05, .05, .10), { p: [s * .145, -.03, .10], ap: [0, 0, .9] }]); P.push([new T.ConeGeometry(.024, .05, 3), { p: [0, -.045, .185], r: [-.15, 0, 0], ap: [2, 0, 0] }]);
    return { solid: merge(P), shell: merge([[ball(.29, 3), { p: [0, .02, -.03], ap: [1, 0, 0] }]]) };
  },
  icespike: () => { const P = [], L = [[0, 0, 2.05, .235, 0, 0], [.27, .12, 1.35, .165, .30, -.08], [-.25, .10, 1.5, .175, -.24, -.10], [.06, -.28, 1.15, .15, .05, .32], [-.12, .30, .95, .14, -.10, -.36], [.34, -.22, .75, .11, .44, .30], [-.36, -.2, .7, .11, -.5, .26]]; for (const [x, z, h, r, tx, tz] of L) for (const g of crystal(h, r, 6, .42)) P.push([g, { r: [-tz, 0, -tx], p: [x, -.12, z], flat: true, ap: l => [0, l.y / h, 0] }]); return { solid: merge(P) }; },
  blackhole: () => { const v = [], ix = [], n = 72, m = 5; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const r = .52 + (1.75 - .52) * j / m, a = i / n * TAU; v.push(Math.sin(a) * r, 0, Math.cos(a) * r); if (i < n && j < m) { const k = j * (n + 1) + i; ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.setIndex(ix); g.computeVertexNormals(); return { solid: merge([[ball(.46, 4), {}]]), shell: merge([[g, { ap: l => [1, (Math.hypot(l.x, l.z) - .52) / 1.23, 0] }], [ball(1.05, 3), { ap: [2, 0, 0] }]]) }; },
  // ── 장면 빛을 받는 소품(uber) ──
  knife: () => { const st = [.62, .68, .74], b = new T.OctahedronGeometry(1), P = [[b, { s: [.062, .016, .34], p: [0, 0, .22], flat: true, col: st, mat: [.22, 1, .55] }], [box(.17, .03, .035), { p: [0, 0, -.06], col: [.20, .17, .12], mat: [.4, 1, 0] }], [cyl(.021, .024, .20, 6), { r: [PI / 2, 0, 0], p: [0, 0, -.17], col: [.05, .035, .03], mat: [.8, 0, 0] }], [ball(.034, 1), { p: [0, 0, -.285], col: [.3, .24, .14], mat: [.35, 1, .3] }]]; return { uber: merge(P) }; },
  arrow: () => { const P = [[cyl(.014, .014, .95, 5), { r: [PI / 2, 0, 0], col: [.22, .14, .08], mat: [.85, 0, 0] }], [new T.ConeGeometry(.045, .16, 4), { r: [PI / 2, 0, 0], p: [0, 0, .54], flat: true, col: [.55, .55, .58], mat: [.3, 1, .7] }]]; for (let i = 0; i < 3; i++) P.push([box(.004, .085, .20), { p: [Math.sin(i * TAU / 3) * .045, Math.cos(i * TAU / 3) * .045, -.38], r: [0, 0, -i * TAU / 3], col: [.42, .38, .34], mat: [.9, 0, .15] }]); return { uber: merge(P) }; },
  bomb: () => ({ uber: merge([[ball(.19, 2), { col: [.05, .052, .06], mat: [.34, .8, 0] }], [new T.TorusGeometry(.193, .018, 6, 20), { r: [PI / 2, 0, 0], col: [.30, .22, .10], mat: [.4, 1, 0] }], [new T.TorusGeometry(.193, .018, 6, 20), { col: [.30, .22, .10], mat: [.4, 1, 0] }], [cyl(.05, .06, .07, 8), { p: [0, .205, 0], col: [.3, .22, .1], mat: [.4, 1, 0] }], bone([0, .23, 0], [.05, .33, .02], .013, .012, { col: [.35, .28, .18], mat: [.9, 0, 0] }), [ball(.022, 1), { p: [.055, .345, .02], col: [1, .55, .15], mat: [.8, 0, 5] }]]) }),
  /** 하늘에서 떨어지는 쇠우리 속 심장(이름만 옛 그대로 bell). 원점은 바닥. aP.x=1인 조각(심장)은 셰이더에서 두근거린다 */
  bell: () => {
    const P = [], iron = { col: v => mix3([.085, .078, .074], [.24, .095, .04], clamp(nz3(v.x * 2.3, v.y * 2.1, v.z * 2.3) * 1.3 - .1, 0, 1) * .75), mat: [.5, .85, 0] }, dark = { ...iron, col: [.045, .04, .04] }, H = { ap: [1, 0, 0] }, hc = 1.1, pr = [[1.0, .05], [1.09, .38], [1.08, .9], [.98, 1.42], [.72, 1.86], [.36, 2.12], [.1, 2.2]];
    for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU, sn = Math.sin(a), cs = Math.cos(a), b = i % 3 === 1 ? .1 : 0; for (let j = 0; j < (i % 2 ? 4 : 6); j++) { const q = [pr[j], pr[j + 1]].map(([r, y], n) => { const k = r + b * Math.sin(Math.min(1, (j + n) / 4) * PI); return [sn * k, y, cs * k]; }); P.push(bone(...q, .046, .046, iron)); } P.push([new T.ConeGeometry(.055, .26, 5), { ...iron, p: [Math.sin(a + .35) * 1.13, .13, Math.cos(a + .35) * 1.13], r: [PI / 2 - .25, a + .35, 0] }]); }
    for (const [y, r, t, z] of [[.1, 1.02, .085, 1.4], [.9, 1.1, .045, 1.5], [1.43, 1.0, .05, 1.5]]) P.push([new T.TorusGeometry(r, t, 5, 30), { ...iron, r: [PI / 2, 0, 0], s: [1, 1, z], p: [0, y, 0] }]); P.push([cyl(1.0, 1.0, .05, 18), { ...dark, p: [0, .05, 0] }], [cyl(.12, .2, .12, 9), { ...iron, p: [0, 2.17, 0] }], [new T.TorusGeometry(.17, .05, 6, 14), { ...iron, p: [0, 2.36, 0] }]);
    // 심장: 겉껍질은 금을 따라 꺼지고, 그 틈으로 안쪽 불씨가 비친다
    const form = (g, k, crack) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { VA.fromBufferAttribute(a, i); const { x, y, z } = VA, lo = Math.max(0, -y), up = clamp((y - .1) / .6, 0, 1); let r = k * (1 - .2 * Math.exp(-x * x * 22) * up - .3 * lo * lo + .035 * Math.sin(x * 9 + y * 13 + z * 5)); if (crack) { const w = Math.min(Math.abs(nz3(x * 1.25 + .4, y * 1.35, z * 1.25)), Math.abs(nz3(z * 1.5 - .7, x * 1.2 + 1.9, y * 1.4))); r *= 1 - .17 * Math.exp(-w * w * 110); } a.setXYZ(i, x * r * .66 - lo * .16, y * r * .76, z * r * .6 + lo * .05); } g.computeVertexNormals(); return g; };
    P.push([form(new T.SphereGeometry(1, 28, 20), 1, true), { ...H, p: [0, hc, 0], col: v => mix3([.2, .022, .018], [.045, .006, .008], clamp(.5 + nz3(v.x * 3, v.y * 3.4, v.z * 3) * .8, 0, 1)), mat: [.34, 0, .12] }], [form(new T.SphereGeometry(1, 14, 10), .9, false), { ...H, p: [0, hc, 0], col: [1, .2, .035], mat: [.8, 0, 2.1] }]);
    const fl = { ...H, col: v => mix3([.17, .02, .017], [.07, .008, .012], clamp(.5 + nz3(v.x * 5, v.y * 6, v.z * 5), 0, 1)), mat: [.36, 0, .1] }; for (const L of [[[-.06, 1.6, 0], [-.1, 1.86, .04], [.08, 1.98, .14], [.24, 1.86, .28], .17], [[.26, 1.55, -.05], [.46, 1.78, -.12], [.5, 1.98, -.2], null, .12], [[-.34, 1.5, .05], [-.58, 1.64, .02], [-.78, 1.5, -.08], [-.9, 1.24, -.12], .1], [[.5, 1.1, .1], [.78, 1.02, .22], [.96, .72, .26], [.9, .4, .3], .085], [[-.2, .52, 0], [-.42, .24, .2], [-.72, .12, .34], null, .09]]) { const r = L[4], q = L.slice(0, 4).filter(Boolean); q.forEach((a, i) => { if (i) P.push(bone(q[i - 1], a, r * (1 - .2 * (i - 1)), r * (1 - .2 * i), fl)); if (i < q.length - 1 && i) P.push([ball(r * (1 - .2 * i), 1), { ...fl, p: a }]); }); }
    P.push([ball(.13, 2), { ...H, p: [.1, 1.36, .5], s: [1.15, .72, .6], r: [-.45, .2, 0], col: [1, .42, .07], mat: [.3, 0, 3] }], [box(.028, .13, .05), { ...H, p: [.107, 1.38, .575], r: [-.45, .2, 0], col: [.01, 0, 0], mat: [.3, 0, 0] }]); // 불타는 눈
    for (const [x, y, z] of [[.8, .5, .6], [-.7, .2, .75], [-.6, .7, -.6], [.7, -.1, -.75], [.1, -.5, -.9]]) { const L = Math.hypot(x, y, z), d = [x / L, y / L, z / L], q = k => [d[0] * k, hc + d[1] * k * 1.1, d[2] * k]; P.push(bone(q(.45), q(.86), .022, .036, dark)); P.push([box(.13, .13, .05), { ...dark, p: q(.87), r: [-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0] }]); }
    return { uber: merge(P), shadow: true };
  },
  gravehand: () => {
    const B = { col: v => { const k = clamp(.55 + .45 * v.y + .2 * nz3(v.x * 5, v.y * 5, v.z * 5), .25, 1.05); return [.86 * k, .78 * k, .58 * k]; }, mat: [.6, 0, .10] }, P = [], J = (p, r) => P.push([ball(r, 1), { ...B, p }]); P.push(bone([-.05, -.25, 0], [-.05, .52, .02], .042, .035, B), bone([.055, -.25, .01], [.045, .52, .03], .036, .034, B)); J([0, .56, .02], .075); J([-.05, .52, .02], .05); J([.05, .52, .03], .046);
    const fs = [[-.13, .60, .10, -.38, .30], [-.075, .66, .17, -.12, .36], [-.01, .67, .18, .02, .39], [.055, .66, .17, .14, .36], [.11, .63, .15, .30, .29]];
    fs.forEach(([bx, by, l, sp, fl], i) => { const s = Math.sin(sp), c = Math.cos(sp), a = [bx, by, .02], b = [bx + s * l, by + c * l, .05], c1 = [b[0] + s * fl * .5, b[1] + c * fl * .46, b[2] + fl * .22], d = [c1[0] + s * fl * .12, c1[1] + c * fl * .16, c1[2] + fl * .42], e = [d[0] - s * fl * .04, d[1] - fl * .16, d[2] + fl * .24]; P.push(bone(a, b, .026, .021, B), bone(b, c1, .024, .019, B), bone(c1, d, .021, .016, B), bone(d, e, .018, .003, B)); J(b, .031); J(c1, .027); J(d, .022); if (!i) J(a, .03); });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3 * (i % 2), r = .20 + .07 * (i % 3); P.push([ball(.085 + .03 * (i % 3), 0), { p: [Math.sin(a) * r, .015, Math.cos(a) * r], r: [i, i * 2, 0], flat: true, col: [.13, .105, .08], mat: [.95, 0, 0] }]); } const g = merge(P); g.scale(1.25, 1.25, 1.25); return { uber: g, shadow: true };
  },
  chain: () => { const P = []; for (let i = 0; i < 6; i++) P.push([new T.TorusGeometry(.072, .025, 6, 12), { s: [1, 1.62, 1], r: [PI / 2, 0, i % 2 ? PI / 2 : 0], p: [0, 0, -.5 + (i + .5) / 6], col: [.46, .44, .45], mat: [.34, .85, .07] }]); return { uber: merge(P) }; },
  hook: () => { const P = [], o = { col: [.55, .53, .55], mat: [.28, .85, .12] }; let a = null; for (let i = 0; i <= 9; i++) { const t = -PI * .5 + i / 9 * PI * 1.25, p = [Math.cos(t) * .16 - .0, 0, Math.sin(t) * .16 + .16]; if (a) P.push(bone(a, p, .034 * (1 - i / 12) + .006, .034 * (1 - (i + 1) / 12) + .004, o)); a = p; } P.push([new T.TorusGeometry(.055, .02, 6, 12), { p: [0, 0, -.05], ...o }]); return { uber: merge(P) }; },
};
/** 심장 박동 0..1: 두-근, 쉬고 */
const beatK = u => { const f = x => x < 0 ? 0 : Math.min(1, x * 22) * Math.exp(-x * 9); u -= Math.floor(u); return Math.min(1, 1.5 * (f(u) + .7 * f(u - .22))); };
/** 우리 속 심장만 부풀고 밝아지게. 그리기 호출을 늘리지 않으려고 정점 셰이더에서 한다 */
function beating(m) { const f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); sh.uniforms.uBt = shared.uTime; sh.vertexShader = `attribute vec3 aP;uniform float uBt;float btF(float x){return step(0.,x)*min(1.,x*22.)*exp(-x*9.);}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float u=fract(uBt*1.15+instanceMatrix[3].x*.37),b=min(1.,1.5*(btF(u)+.7*btF(u-.22)))*aP.x;transformed=vec3(0.,1.1,0.)+(transformed-vec3(0.,1.1,0.))*(1.+.13*b);vMat.z*=1.+1.3*b;}\n#endif`); }; m.customProgramCacheKey = () => 'uber|beat'; }
const EMBER = rgb('#ff4a1c');
const KID = { orb: 0, firebolt: 1, icebolt: 2, meteor: 3, sword: 4, skull: 5, icespike: 6, blackhole: 7 };
const PDEF = { orb: '#8f7bff', firebolt: '#ff7a22', icebolt: '#8fdcff', meteor: '#ff6a1f', sword: '#ff2436', skull: '#7dffb0', icespike: '#8fdcff', blackhole: '#7a6bff', knife: '#9ff6e2', arrow: '#ffd9a0', bomb: '#ffb04a', bell: '#ffffff', gravehand: '#ffffff', chain: '#ffffff', wave: '#ff3b2f', hook: '#ffffff' };
/** 소품 뒤 후광: [그림, 지름, 세기, 회전속도, y옮김, 늘임] */
const HALO = { orb: [['glow', 1.5, .8], ['flare', 1.15, .9, 1.3]], firebolt: [['glow', 2, .75], ['flare', 1, .8, 2]], icebolt: [['glow', 1.25, .55], ['flare', 1.1, 1, .8]], meteor: [['glow', 5.4, .62]], sword: [['glow', 4.2, .16, 0, 1.7], ['glow', 1.5, .5, 0, .2]], skull: [['glow', 1.9, .34]], blackhole: [['ring', 1.24, 1.3, .4], ['ring', 1.9, .35, -.3], ['ring', 3.6, .10, .2]], knife: [['streak', .17, .9, 0, 0, 5, .55], ['glow', .5, .5]], arrow: [['streak', .10, .8, 0, 0, 6, .5]], bomb: [['flare', .55, 2.2, 5, .37], ['glow', .7, .8, 0, .34]], wave: [['glow', 2.6, .3]], bell: [['glow', 2.7, .2, 0, 1.1]] };

// ───────────────────────── 이름표 ─────────────────────────
const SPR = { glow: 0, flare: 1, streak: 2, ring: 3, flame: 4, smoke: 8, shard: 12, rock: 13, drop: 14, feather: 15, bone: 30, wisp: 31, rune: 100 }, VARY = { flame: 4, smoke: 4, rune: 8 }, SOLID = { smoke: 1, shard: 1, rock: 1, drop: 1, feather: 1, bone: 1 };
const DT = ['warn', 'warnCone', 'warnLine', 'warnRing', 'ring', 'rune', 'scorch', 'blood', 'crack', 'frost', 'fire', 'smoke', 'aimCircle', 'aimLine', 'aimCone', 'range', 'shadow', 'target', 'aura', 'web'], DID = Object.fromEntries(DT.map((t, i) => [t, i])), UNDER = new Set(['scorch', 'blood', 'crack', 'frost', 'fire', 'smoke', 'shadow', 'web']);
const DCOL = { warn: '#ff2a18', warnCone: '#ff2a18', warnLine: '#ff2a18', warnRing: '#ff2a18', ring: '#ffd9a0', rune: '#8f9bff', scorch: '#ff6a1f', blood: SOFT ? '#1c1714' : '#a00c12', crack: '#ff5a1c', frost: '#8fdcff', fire: '#ff6a1f', smoke: '#5d6b74', aimCircle: '#a8e4ff', aimLine: '#a8e4ff', aimCone: '#a8e4ff', range: '#a8c8dd', shadow: '#000000', target: '#ffe3a8', aura: '#ffe08a', web: '#cfd6d2' };
const EMPTY = {}, OV = { x: 0, y: 0, z: 0 };

export function createFx(gfx) {
  const scene = gfx.scene, atlas = new T.DataTexture(new Uint8Array(4), 1, 1); atlas.needsUpdate = true;
  const U = sharedU({ uT: { value: 0 }, uAtlas: { value: atlas } }), ready = loadTex(new URL('../tex/sprites.webp', import.meta.url).href, { aniso: 2 }).then(t => { U.uAtlas.value = t; atlas.dispose(); }, () => {}); let t = 0; const root = new T.Group(); root.name = 'fx'; scene.add(root);
  const mat = (vertexShader, fragmentShader, o = {}, u) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u ? { ...U, ...u } : U, toneMapped: false, ...PREMUL, ...o });
  const mesh = (geo, m, order) => { const q = new T.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = order; q.matrixAutoUpdate = false; q.visible = false; root.add(q); return q; };
  const alive = []; // [mesh, inst]  살아 있는 동안만 그린다
  const mkInst = (cap, layout, base, m, order) => { const I = new Inst(cap, layout, base); I.mesh = mesh(I.geo, m, order); alive.push(I); return I; };
  const stripG = strip(44), PL = { a0: 4, a1: 4, a2: 4, a3: 4, a4: 4, a5: 4 }, DL = { d0: 4, d1: 4, d2: 4, d3: 4, d4: 4 }, SL = { s0: 4, s1: 4, s2: 4, s3: 4, s4: 4 };
  const pm = mat(P_VS, P_FS), dm = mat(D_VS, D_FS, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), sm = mat(S_VS, S_FS);
  const cap = gfx.quality === 'high' ? 2500 : 1500, PT = mkInst(cap, PL, quad, pm, 20), HL = mkInst(128, PL, quad, pm, 14), DU = mkInst(110, DL, quad, dm, 2), DO = mkInst(100, DL, quad, dm, 4), SLI = mkInst(28, SL, stripG, sm, 16), WV = mkInst(24, SL, stripG, sm, 15);
  const LI = mkInst(640, { l0: 4, l1: 4, l2: 4, l3: 4, l4: 4, l5: 4, l6: 4 }, quad, mat(L_VS, L_FS), 18), BM = mkInst(48, { b0: 4, b1: 4, b2: 4 }, quad, mat(B_VS, B_FS), 12);

  // ── 파티클 ──
  let lastP = null;
  function spawn(o) {
    const I = PT, i = I.next(), a = I.a, s = o.sprite || 'glow', c = rgb(o.color), life = o.life || .5, size = o.size ?? .2, del = o.delay || 0; let id = SPR[s] ?? 0; if (VARY[s]) id += (R() * VARY[s]) | 0;
    a[i] = o.x || 0; a[i + 1] = o.y || 0; a[i + 2] = o.z || 0; a[i + 3] = t + del; a[i + 4] = o.vx || 0; a[i + 5] = o.vy || 0; a[i + 6] = o.vz || 0; a[i + 7] = life; a[i + 8] = size; a[i + 9] = o.size1 ?? size; a[i + 10] = o.rot ?? (s === 'flare' ? .12 : R() * TAU); a[i + 11] = o.spin || 0;
    a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = o.intensity ?? 1; a[i + 16] = id; a[i + 17] = o.grav || 0; a[i + 18] = o.drag || 0; a[i + 19] = o.stretch || 0; a[i + 20] = o.floor ?? -1e3; a[i + 21] = R(); a[i + 22] = s === 'flame' ? Math.min(.35, o.add ?? 1) : o.add ?? (SOLID[s] ? 0 : 1); a[i + 23] = 0; const e = t + del + life; if (e > I.until) I.until = e;
  }
  // 프리셋용 빠른 방출기. o: r 시작반경, up 위로 [a,b], sp 옆 속도 [a,b], dir [x,z] + cone 퍼짐, ball 구형, ry 높이폭 …
  const S = {}; const dens = () => gfx.density ?? 1;
  function em(n, sprite, x, y, z, o) {
    n = n > 3 ? Math.max(2, Math.round(n * dens())) : n; const cs = Array.isArray(o.c) && typeof o.c[0] === 'string' ? o.c : null, a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      let a = o.even ? a0 + i / n * TAU + rr(-.15, .15) : R() * TAU; if (o.dir) a = Math.atan2(o.dir[0], o.dir[1]) + rr(-1, 1) * (o.cone ?? .6); const sx = Math.sin(a), sz = Math.cos(a), sp = o.sp ? rr(o.sp[0], o.sp[1]) : 0, r = o.r ? (o.even ? o.r * rr(.9, 1.1) : o.r * Math.sqrt(R())) : 0; let vy = o.up ? rr(o.up[0], o.up[1]) : 0, h = 1; if (o.ball) { const v = rr(-.35, 1); vy += v * sp; h = Math.sqrt(Math.max(.05, 1 - v * v)); }
      const tw = o.swirl || 0; S.sprite = sprite; S.x = x + sx * r; S.y = y + (o.ry ? rr(-o.ry, o.ry) : 0); S.z = z + sz * r; S.vx = sx * sp * h + sz * tw; S.vy = vy; S.vz = sz * sp * h - sx * tw; S.life = rr(o.life[0], o.life[1]); const k = rr(.72, 1.3); S.size = o.size * k; S.size1 = (o.size1 ?? 0) * k; S.color = cs ? cs[i % cs.length] : o.c; S.intensity = (o.i ?? 1) * rr(.8, 1.2);
      S.grav = o.g || 0; S.drag = o.d || 0; S.add = o.add; S.stretch = o.st || 0; S.spin = o.spin ? rr(-o.spin, o.spin) : 0; S.rot = o.rot; S.delay = (o.delay || 0) + (o.jit ? R() * o.jit : 0); S.floor = o.floor; spawn(S);
    }
  }
  const pop = (sprite, x, y, z, size, size1, life, c, i, delay = 0, rot) => { S.sprite = sprite; S.x = x; S.y = y; S.z = z; S.vx = S.vy = S.vz = 0; S.life = life; S.size = size; S.size1 = size1; S.color = c; S.intensity = i; S.grav = S.drag = S.stretch = 0; S.spin = 0; S.rot = rot; S.add = undefined; S.delay = delay; S.floor = undefined; spawn(S); };

  // ── 바닥 표시 ──
  class Decal {
    constructor(I, slot, type) { this.I = I; this.i = slot; this.type = type; this.dead = false; }
    get o() { return this.i * this.I.st; }
    set(p) {
      if (this.dead || this.I.owner[this.i] !== this) return this; const a = this.I.a, o = this.o; if (p.x !== undefined) a[o] = p.x; if (p.y !== undefined) a[o + 1] = p.y; if (p.z !== undefined) a[o + 2] = p.z; if (p.yaw !== undefined) a[o + 3] = p.yaw;
      if (p.size !== undefined && !this.lin) a[o + 4] = p.size; if (p.w !== undefined) a[o + (this.lin ? 4 : 5)] = p.w; if (p.h !== undefined) a[o + 5] = p.h; if (p.arc !== undefined) a[o + 7] = p.arc; if (p.color !== undefined) { const c = rgb(p.color); a[o + 8] = c[0]; a[o + 9] = c[1]; a[o + 10] = c[2]; } if (p.intensity !== undefined) a[o + 11] = p.intensity; if (p.progress !== undefined) a[o + 15] = p.progress; this.I.touch(this.i); return this;
    }
    kill() { if (this.dead) return; this.dead = true; if (this.I.owner[this.i] !== this) return; this.I.a[this.o + 17] = t || 1e-4; this.I.end[this.i] = t + .2; this.I.touch(this.i); let m = 0; for (const e of this.I.end) if (e > m) m = e; this.I.until = m; }
  }
  for (const I of [DU, DO]) { I.owner = new Array(I.cap).fill(null); I.end = new Float64Array(I.cap); }
  const fires = [];
  function decal(type, x, z, o = EMPTY) {
    const id = DID[type] ?? 4, I = UNDER.has(type) ? DU : DO; let s = -1, best = 1e18; for (let i = 0; i < I.cap; i++) { if (I.end[i] <= t) { s = i; break; } const e = I.end[i] === Infinity ? 1e17 : I.end[i]; if (e < best) { best = e; s = i; } }
    const prev = I.owner[s]; if (prev) prev.dead = true; const d = new Decal(I, s, type), a = I.a, b = s * I.st, c = rgb(o.color ?? DCOL[type]), life = o.life || 0, size = o.size ?? 1, tele = id < 4, del = o.delay || 0; d.lin = id === 2 || id === 13;
    a[b] = x; a[b + 1] = o.y ?? (UNDER.has(type) ? .02 : .035); a[b + 2] = z; a[b + 3] = o.yaw ?? (id >= 6 && id <= 9 ? R() * TAU : 0); a[b + 4] = d.lin ? o.w ?? size : size; a[b + 5] = d.lin ? o.h ?? size : o.w ?? size * .4; a[b + 6] = id; a[b + 7] = o.arc ?? .6; a[b + 8] = c[0]; a[b + 9] = c[1]; a[b + 10] = c[2]; a[b + 11] = o.intensity ?? (id === 6 || id === 7 ? 1 : id === 8 ? 2.2 : id === 11 ? 1 : 1.5);
    a[b + 12] = t + del; a[b + 13] = life; a[b + 14] = o.fadeIn ?? (id === 5 ? .22 : id >= 12 && id < 16 ? .06 : 0); a[b + 15] = o.progress ?? -1; a[b + 16] = R(); a[b + 17] = 0; I.owner[s] = d; I.end[s] = life ? t + del + life + (tele ? .24 : .02) : Infinity; I.touch(s); if (I.end[s] > I.until) I.until = I.end[s];
    if (type === 'fire') { d.fire = 0; fires.push(d); } return d;
  }

  // ── 검기 ──
  function writeSlash(I, i, o, col, col2, st, life) { const a = I.a, inten = o.intensity ?? 2.4; a[i] = o.x; a[i + 1] = o.y ?? 1.1; a[i + 2] = o.z; a[i + 3] = o.yaw || 0; a[i + 4] = o.radius ?? 2.4; a[i + 5] = o.arc ?? 2.2; a[i + 6] = o.tilt || 0; a[i + 7] = o.reverse ? -1 : 1; a[i + 8] = col[0]; a[i + 9] = col[1]; a[i + 10] = col[2]; a[i + 11] = inten; a[i + 12] = col2[0]; a[i + 13] = col2[1]; a[i + 14] = col2[2]; a[i + 15] = o.width ?? 1; a[i + 16] = t; a[i + 17] = life; a[i + 18] = o.seed ?? R(); a[i + 19] = st; }
  function slash(o) {
    const c = rgb(o.color ?? '#ffd9a0'), c2 = o.color2 ? rgb(o.color2) : mix3(c, WHITE, .55), dur = o.dur ?? .22, life = dur * 1.45, i = SLI.next(); writeSlash(SLI, i, o, c, c2, 0, life); SLI.until = Math.max(SLI.until, t + life);
    // 칼끝에서 튀는 불똥: 칼이 지나가는 순간에 맞춰 늦게 태어난다
    const Rd = o.radius ?? 2.4, arc = o.arc ?? 2.2, dir = o.reverse ? -1 : 1, tilt = o.tilt || 0, ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0), n = Math.round((o.sparks ?? 7) * dens());
    for (let k = 0; k < n; k++) { const u = rr(.25, 1), th = dir * (u - .5) * arc, lx = Math.sin(th), lz = Math.cos(th), tx = Math.cos(th) * dir, tz = -Math.sin(th) * dir, w = (px, pz) => { OV.x = cy * px * ct + sy * pz; OV.y = -px * st; OV.z = -sy * px * ct + cy * pz; return OV; }; const rad = Rd * rr(.82, 1); w(lx, lz); S.x = o.x + OV.x * rad; S.y = Math.max(.08, (o.y ?? 1.1) + OV.y * rad); S.z = o.z + OV.z * rad; w(tx, tz); const v = rr(3, 8), vo = rr(0, 2.5); S.vx = OV.x * v + lx * vo * cy; S.vy = OV.y * v + rr(-.3, 1.6); S.vz = OV.z * v + lz * vo; S.sprite = 'streak'; S.life = rr(.14, .32); S.size = rr(.05, .11); S.size1 = 0; S.color = R() < .5 ? o.color2 ?? c2 : c; S.intensity = (o.intensity ?? 2.4) * 1.3; S.grav = -5; S.drag = 4; S.add = 1; S.stretch = 3; S.spin = 0; S.delay = dur * 1.45 * .44 * (1 - (1 - Math.min(.99, u)) ** .3846); S.floor = undefined; spawn(S); }
  }

  // ── 무기 궤적 ──
  const TN = 10, TP = 48, tpos = new Float32Array(TN * TP * 6), tA = new Float32Array(TN * TP * 8), tC = new Float32Array(TN * TP * 8), tgeo = new T.BufferGeometry(), trails = [];
  { const ix = []; for (let k = 0; k < TN; k++) for (let i = 0; i < TP - 1; i++) { const a = (k * TP + i) * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } tgeo.setIndex(ix); for (const [n, a, s] of [['position', tpos, 3], ['tA', tA, 4], ['tC', tC, 4]]) { const b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); tgeo.setAttribute(n, b); } }
  const tmesh = mesh(tgeo, mat(T_VS, T_FS), 17); tgeo.boundingSphere = new T.Sphere(V3(), 1e6);
  function trail(tip, base, o = EMPTY) { const tr = { tip, base, c: rgb(o.color ?? '#ffd9a0'), w: o.width ?? 1, life: o.life ?? .18, k: o.intensity ?? 2, on: true, s: [], len: 0, seed: R(), stop() { this.on = false; }, set(p) { if (p.color) this.c = rgb(p.color); if (p.intensity !== undefined) this.k = p.intensity; } }; if (trails.length >= TN) trails.shift(); trails.push(tr); return tr; }
  const crom = (a, b, c, d, k) => .5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);
  function updTrails(dt) {
    for (let i = trails.length - 1; i >= 0; i--) { const q = trails[i], s = q.s; if (q.on && dt > 0) { VA.set(0, 0, 0); VB.set(0, 0, 0); const A = q.tip(VA) || VA; if (q.base) { const B = q.base(VB) || VB; VC.copy(A).sub(B).multiplyScalar(1 - Math.min(1, q.w)); VB.copy(B).add(VC); } else { VC.subVectors(gfx.camera.position, A).normalize(); const l = s[s.length - 1]; if (l) VD.set(A.x - l[0], A.y - l[1], A.z - l[2]); else VD.set(1, 0, 0); VD.cross(VC).normalize().multiplyScalar(-q.w * .5); VB.copy(A).sub(VD); } const l = s[s.length - 1], d = l ? Math.hypot(A.x - l[0], A.y - l[1], A.z - l[2]) : 0; q.len += d; s.push([A.x, A.y, A.z, VB.x, VB.y, VB.z, t, q.len, clamp((d / dt - 2.5) / 7, 0, 1)]); } while (s.length && t - s[0][6] > q.life) s.shift(); if (!q.on && s.length < 2) trails.splice(i, 1); }
    let any = false; for (let k = 0; k < TN; k++) {
      const q = trails[k], s = q?.s, n = s?.length || 0, b0 = k * TP; let m = 0;
      if (n > 1) { any = true; const sub = clamp(Math.floor((TP - 1) / (n - 1)), 1, 4), off = Math.max(0, n - 1 - Math.floor((TP - 1) / sub)); for (let i = off; i < n - 1; i++) { const p0 = s[Math.max(0, i - 1)], p1 = s[i], p2 = s[i + 1], p3 = s[Math.min(n - 1, i + 2)]; for (let j = 0; j < sub + (i === n - 2 ? 1 : 0); j++) { if (m >= TP) break; const f = j / sub, v = (b0 + m) * 6; for (let c = 0; c < 6; c++) tpos[v + (c < 3 ? c + 3 : c - 3)] = crom(p0[c], p1[c], p2[c], p3[c], f); const age = (t - (p1[6] + (p2[6] - p1[6]) * f)) / q.life, len = p1[7] + (p2[7] - p1[7]) * f, sp = p1[8] + (p2[8] - p1[8]) * f, w = (b0 + m) * 8, fi = Math.min(1, m / 3) * sp * q.k; for (let e = 0; e < 2; e++) { const z = w + e * 4; tA[z] = age; tA[z + 1] = e; tA[z + 2] = len; tA[z + 3] = q.seed; tC[z] = q.c[0]; tC[z + 1] = q.c[1]; tC[z + 2] = q.c[2]; tC[z + 3] = fi; } m++; } } }
      const lv = (b0 + Math.max(0, m - 1)) * 6; for (let i = m; i < TP; i++) { const v = (b0 + i) * 6; for (let c = 0; c < 6; c++) tpos[v + c] = m ? tpos[lv + 3 + c % 3] : 0; const w = (b0 + i) * 8; tC[w + 3] = tC[w + 7] = 0; }
    }
    tmesh.visible = any; if (any) for (const n of ['position', 'tA', 'tC']) tgeo.attributes[n].needsUpdate = true;
  }

  // ── 번개 ──
  function seg(z, a, b, w, u0, u1, amp, width, c, inten, life, seed, taper, line, del) { const i = LI.next(), A = LI.a; A[i] = z.x; A[i + 1] = z.y; A[i + 2] = z.z; A[i + 3] = u0; A[i + 4] = a.x; A[i + 5] = a.y; A[i + 6] = a.z; A[i + 7] = width; A[i + 8] = b.x; A[i + 9] = b.y; A[i + 10] = b.z; A[i + 11] = t + del; A[i + 12] = w.x; A[i + 13] = w.y; A[i + 14] = w.z; A[i + 15] = life; A[i + 16] = c[0]; A[i + 17] = c[1]; A[i + 18] = c[2]; A[i + 19] = inten; A[i + 20] = u1; A[i + 21] = seed; A[i + 22] = taper; A[i + 23] = line; A[i + 24] = amp[0]; A[i + 25] = amp[1]; A[i + 26] = amp[2]; A[i + 27] = amp[3]; const e = t + del + life; if (e > LI.until) LI.until = e; }
  const LP = Array.from({ length: 33 }, V3), Z4 = [0, 0, 0, 0], am = [0, 0, 0, 0];
  function boltPath(ax, ay, az, bx, by, bz, jag, width, c, inten, life, taper, branches, del, depth) {
    const L = Math.hypot(bx - ax, by - ay, bz - az) || .01, lv = L > 7 ? 5 : L > 2.5 ? 4 : L > 1 ? 3 : 2, n = 1 << lv, P = LP, amp = jag * Math.min(1.5, .16 * L + .1); P[0].set(ax, ay, az); P[n].set(bx, by, bz);
    for (let s = n, d = amp * 1.5; s > 1; s >>= 1, d *= .56) for (let i = 0; i < n; i += s) { const m = P[i + s / 2]; m.copy(P[i]).add(P[i + s]).multiplyScalar(.5); m.x += rr(-d, d); m.y += rr(-d, d) * .8; m.z += rr(-d, d); if (m.y < .04 && ay > .04) m.y = .04; }
    const seed = R(), j = amp * .22, out = []; for (let i = 0; i < n; i++) { am[0] = i > 1 ? j : 0; am[1] = i > 0 ? j : 0; am[2] = i < n - 1 ? j : 0; am[3] = i < n - 2 ? j : 0; seg(P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(n, i + 2)], i / n, (i + 1) / n, am, width, c, inten, life, seed, taper, 0, del); }
    for (let b = 0; b < branches; b++) { const i = 1 + ((R() * (n - 2)) | 0), p = P[i]; const f = rr(.22, .5) * L; let dx = (bx - ax) / L + rr(-.9, .9), dy = (by - ay) / L + rr(-.7, .7), dz = (bz - az) / L + rr(-.9, .9); const dl = Math.hypot(dx, dy, dz) || 1; out.push([p.x, p.y, p.z, p.x + dx / dl * f, Math.max(.05, p.y + dy / dl * f), p.z + dz / dl * f]); }
    if (depth < 2) for (const q of out) boltPath(...q, jag * 1.15, width * .5, c, inten * .75, life * .8, 1, depth ? 0 : R() < .4 ? 1 : 0, del, depth + 1);
  }
  function lightning(a, b, o = EMPTY) { const c = rgb(o.color ?? '#b9a2ff'), w = o.width ?? .12, life = o.life ?? .2, jag = o.jag ?? .5, i = o.intensity ?? 2.6; if (jag <= 0) { seg(a, a, b, b, 0, 1, Z4, w, c, i * .85, life, R(), 0, 1, o.delay || 0); return; } boltPath(a.x, a.y, a.z, b.x, b.y, b.z, jag, w, c, i, life, 0, o.branches ?? 1, o.delay || 0, 0); }

  // ── 전리품 빛기둥 ──
  const beamEnd = new Float64Array(BM.cap);
  function beam(x, z, o = EMPTY) { let s = 0, best = 1e18; for (let i = 0; i < BM.cap; i++) { if (beamEnd[i] <= t) { s = i; break; } if (beamEnd[i] < best) { best = beamEnd[i]; s = i; } } const c = rgb(o.color ?? '#ffe08a'), a = BM.a, b = s * BM.st, life = o.life || 0, w = o.width ?? .5, H = o.height ?? 6, id = Math.fround(R()); a[b] = x; a[b + 1] = o.y ?? 0; a[b + 2] = z; a[b + 3] = H; a[b + 4] = c[0]; a[b + 5] = c[1]; a[b + 6] = c[2]; const k = o.intensity ?? 1.5; a[b + 4] *= k; a[b + 5] *= k; a[b + 6] *= k; a[b + 7] = w; a[b + 8] = t; a[b + 9] = 0; a[b + 10] = life; a[b + 11] = id; beamEnd[s] = life ? t + life : Infinity; BM.until = Math.max(BM.until, beamEnd[s]); BM.touch(s); const au = decal('aura', x, z, { size: .55 + w * 1.5, color: o.color ?? '#ffe08a', intensity: k * .8, life, fadeIn: .3 }); return { dead: false, kill() { if (this.dead) return; this.dead = true; au.kill(); if (a[b + 11] !== id) return; a[b + 9] = t || 1e-4; beamEnd[s] = t + .3; BM.touch(s); let m = 0; for (const e of beamEnd) if (e > m) m = e; BM.until = m; } }; }

  // ── 빛(가상 24개 중 센 것 3개를 실제 점광원에) ──
  const lights = [];
  function light(x, y, z, o = EMPTY) { const l = { x, y, z, c: rgb(o.color ?? '#ffffff'), i: o.intensity ?? 12, d: o.dist ?? 8, life: o.life || 0, t0: t, dead: false, w: 0, sd: R() * 9, set(a, b, c, i) { this.x = a; this.y = b; this.z = c; if (i !== undefined) this.i = i; }, kill() { if (!this.dead) { if (!this.life) { this.life = .18; this.t0 = t; } else this.dead = true; } } }; if (lights.length > 23) { let m = 0; for (let k = 1; k < lights.length; k++) if (lights[k].w < lights[m].w) m = k; lights[m].dead = true; lights.splice(m, 1); } lights.push(l); return l; }
  function updLights() {
    const h = shared.uHero.value; for (let i = lights.length - 1; i >= 0; i--) { const l = lights[i], k = l.life ? (t - l.t0) / l.life : 0; if (l.dead || k >= 1) { l.dead = true; lights.splice(i, 1); continue; } l.now = l.i * (l.life ? (1 - k) ** 1.8 : .93 + .07 * Math.sin(t * 17 + l.sd * 5)); l.w = l.now * l.d / (9 + Math.max(0, Math.hypot(l.x - h.x, l.z - h.z) - 8) * 6); }
    lights.sort((a, b) => b.w - a.w); for (let i = 0; i < 3; i++) { const p = gfx.fxLights[i], l = lights[i]; if (!l) { p.intensity = 0; continue; } p.position.set(l.x, Math.max(.5, l.y), l.z); p.color.setRGB(l.c[0], l.c[1], l.c[2]); p.intensity = l.now * 1.15; p.distance = l.d; }
  }

  // ── 소품 ──
  const kinds = {}, live = [];
  function kindOf(k) {
    let K = kinds[k]; if (K) return K; const g = GEO[k]?.(); if (!g) return null; const n = k === 'chain' ? 120 : 24; K = kinds[k] = { list: [], meshes: [], n, wave: false };
    if (g.uber) { const m = uber({ rough: .5, metal: 0 }); if (k === 'bell') beating(m); const q = new T.InstancedMesh(g.uber, m, n); q.setColorAt(0, tc.set('#ffffff')); K.fade = new T.InstancedBufferAttribute(new Float32Array(n), 1); g.uber.setAttribute('aFade', K.fade); q.castShadow = !!g.shadow; q.receiveShadow = true; K.meshes.push(q); }
    else { K.c = new Float32Array(n * 4); K.v = new Float32Array(n * 4); for (const part of ['solid', 'shell']) if (g[part]) { const q = new T.InstancedMesh(g[part], mat(PR_VS, PR_FS, part === 'solid' ? { depthWrite: true, side: T.FrontSide } : { side: k === 'blackhole' ? T.DoubleSide : T.FrontSide }, { uKind: { value: KID[k] } }), n); if (part === 'solid') { if (K.c) { K.ac = new T.InstancedBufferAttribute(K.c, 4); K.av = new T.InstancedBufferAttribute(K.v, 4); } } K.ac ??= new T.InstancedBufferAttribute(K.c, 4); K.av ??= new T.InstancedBufferAttribute(K.v, 4); q.geometry.setAttribute('iC', K.ac); q.geometry.setAttribute('iV', K.av); q.renderOrder = part === 'solid' ? 8 : 9; K.meshes.push(q); } }
    for (const q of K.meshes) { q.frustumCulled = false; q.visible = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.count = 1; root.add(q); } return K;
  }
  class Prop {
    constructor(kind, o) { this.kind = kind; this.c = rgb(o.color ?? PDEF[kind]); this.col = o.color ?? PDEF[kind]; this.i = o.intensity ?? 1; this.s = o.scale ?? 1; this.a = 1; this.x = this.z = 0; this.y = -50; this.yaw = this.pitch = this.roll = 0; this.vx = this.vy = this.vz = 0; this.t0 = t; this.sd = R(); this.acc = 0; this.dead = false; this.trail = o.trail ?? true; this.fresh = true; this.o = o; this.ln = null; }
    set(x, y, z, yaw = 0, pitch = 0, roll = 0) { if (this.fresh) { this.lx = x; this.ly = y; this.lz = z; this.fresh = false; this.born = true; } this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = pitch; this.roll = roll; return this; }
    scale(s) { this.s = s; return this; } alpha(a) { this.a = a; return this; } color(c) { this.c = rgb(c); this.col = c; return this; }
    /** 사슬 전용: a에서 b까지 잇고 b에 갈고리를 단다 */
    span(ax, ay, az, bx, by, bz) { if (this.dead) return this; this.ln = [ax, ay, az, bx, by, bz]; this.fresh = false; if (!this.hook) this.hook = prop('hook', {}); VA.set(bx - ax, by - ay, bz - az); const L = VA.length() || 1; this.hook?.set(bx, by, bz, Math.atan2(VA.x, VA.z), -Math.asin(clamp(VA.y / L, -1, 1))); return this; }
    kill() { if (this.dead) return; this.dead = true; this.hook?.kill(); const L = this.kind === 'wave' ? waves : kinds[this.kind]?.list, i = L ? L.indexOf(this) : -1; if (i >= 0) L.splice(i, 1); const j = live.indexOf(this); if (j >= 0) live.splice(j, 1); }
  }
  const waves = [];
  function prop(kind, o = EMPTY) { const L = kind === 'wave' ? waves : kindOf(kind)?.list; if (!L) return null; if (L.length >= (kind === 'chain' ? 16 : 24)) L[0].kill(); const p = new Prop(kind, o); L.push(p); live.push(p); return p; }
  function emitTrail(p, dt) {
    const s = p.s, k = p.kind, c = p.col, d = Math.hypot(p.x - p.lx, p.y - p.ly, p.z - p.lz); if (dt > 0) { const f = Math.min(1, dt * 18); p.vx += ((p.x - p.lx) / dt - p.vx) * f; p.vy += ((p.y - p.ly) / dt - p.vy) * f; p.vz += ((p.z - p.lz) / dt - p.vz) * f; if (p.born) { p.born = false; p.vx = p.vy = p.vz = 0; } } if (!p.trail || dt <= 0 || p.a < .2) { p.lx = p.x; p.ly = p.y; p.lz = p.z; return; }
    const step = { orb: .22, firebolt: .24, icebolt: .26, meteor: .42, skull: .26, wave: .5, arrow: .7 }[k]; const px = p.lx, py = p.ly, pz = p.lz; p.lx = p.x; p.ly = p.y; p.lz = p.z;
    if (step) { p.acc += Math.min(d, 6); const st = step / dens(); let n = 0; while (p.acc > st && n++ < 8) { p.acc -= st; const f = clamp(1 - p.acc / (d || 1), 0, 1), x = px + (p.x - px) * f, y = py + (p.y - py) * f, z = pz + (p.z - pz) * f;
      if (k === 'orb') { em(1, 'glow', x, y, z, { r: .08 * s, ry: .08 * s, sp: [0, .4], life: [.25, .5], size: .22 * s, c, i: 1.7, up: [-.2, .4] }); if (R() < .3) em(1, 'flare', x, y, z, { sp: [.2, .8], up: [-.3, .6], life: [.3, .55], size: .26 * s, c, i: 2, rot: 0 }); }
      else if (k === 'firebolt') { em(1, 'flame', x, y, z, { r: .06, ry: .06, sp: [0, .5], up: [.2, .9], life: [.22, .42], size: .42 * s, size1: .12, c, i: 1.7 }); if (R() < .4) em(1, 'streak', x, y, z, { sp: [.5, 2], up: [0, 2], life: [.25, .5], size: .06, c, i: 4, g: -5, st: 1.5 }); }
      else if (k === 'icebolt') { em(1, 'smoke', x, y, z, { r: .05, sp: [0, .3], life: [.35, .6], size: .22 * s, size1: .5 * s, c, i: .5, add: .7 }); if (R() < .6) em(1, 'flare', x, y, z, { r: .12, ry: .12, sp: [0, .5], up: [-.8, 0], life: [.3, .6], size: .22, c: '#e6f8ff', i: 2.2 }); }
      else if (k === 'meteor') { em(1, 'flame', x, y + .2, z, { r: .5 * s, ry: .3, sp: [0, 1], up: [.5, 2], life: [.3, .55], size: 1.5 * s, size1: .5 * s, c, i: 1.5 }); if (R() < .5) em(1, 'smoke', x, y + .6, z, { r: .4 * s, sp: [0, .6], up: [.4, 1.2], life: [.7, 1.1], size: 1 * s, size1: 2.4 * s, c: '#2b2220', i: 1 }); if (R() < .8) em(1, 'streak', x, y, z, { r: .5 * s, sp: [.5, 3], up: [1, 4], life: [.3, .6], size: .10, c: ['#ffd27a', c], i: 5, st: 2, g: -4 }); }
      else if (k === 'skull') { const v = Math.hypot(p.vx, p.vz) || 1; em(1, 'flame', x - p.vx / v * .32 * s, y + .12, z - p.vz / v * .32 * s, { r: .06, ry: .06, sp: [0, .3], up: [.4, 1], life: [.25, .45], size: .42 * s, size1: .1, c, i: 1.2 }); }
      else if (k === 'wave') em(1, 'streak', x, y, z, { r: 1.1 * s, ry: .1, dir: [-p.vx, -p.vz], cone: .5, sp: [.5, 3], up: [0, 1.4], life: [.2, .4], size: .08, c, i: 4, st: 2 });
      else em(1, 'glow', x, y, z, { life: [.15, .25], size: .10, c, i: .8 }); } }
    if (k === 'blackhole') { p.acc += dt * 46 * dens(); while (p.acc > 1) { p.acc -= 1; const a = R() * TAU, r = rr(1.8, 3.1) * s, sn = Math.sin(a), cs = Math.cos(a), L = rr(.35, .55), v = r / L * .92; S.sprite = 'streak'; S.x = p.x + sn * r; S.y = p.y + rr(-.35, .35) * s; S.z = p.z + cs * r; S.vx = -sn * v + cs * v * .45; S.vy = (p.y - S.y) / L; S.vz = -cs * v - sn * v * .45; S.life = L; S.size = rr(.05, .11); S.size1 = .03; S.color = R() < .35 ? '#ffffff' : c; S.intensity = 3.2; S.grav = 0; S.drag = 0; S.add = 1; S.stretch = 3.5; S.spin = 0; S.delay = 0; S.floor = undefined; spawn(S); } }
    if (k === 'bomb') { p.acc += dt * 34; while (p.acc > 1) { p.acc -= 1; em(1, 'streak', p.x + .05 * s, p.y + .35 * s, p.z, { sp: [.4, 1.8], up: [.6, 2.4], life: [.15, .32], size: .045, c: '#ffcf7a', i: 5, g: -7, st: 1.5 }); } }
    if (k === 'sword' && p.a > .6) { p.acc += dt * 9; while (p.acc > 1) { p.acc -= 1; em(1, 'glow', p.x, p.y + rr(.3, 2.8) * s, p.z, { r: .25 * s, sp: [0, .4], up: [.3, 1.1], life: [.4, .8], size: .07, c, i: 4 }); } }
  }
  function writeProps(dt) {
    for (const p of live) if (!p.ln) emitTrail(p, dt);
    // 후광
    let h = 0; const A = HL.a, cam = gfx.camera; for (const p of live) { const H = HALO[p.kind]; if (!H || p.fresh || p.a < .02) continue; for (const [spr, size, k, spin = 0, dy = 0, st = 0, bk = 0] of H) { if (h >= HL.cap) break; const i = h++ * HL.st, bt = p.kind === 'bell', c = bt ? EMBER : p.c; A[i] = p.x; A[i + 1] = p.y + dy * p.s; A[i + 2] = p.z; A[i + 3] = t - .06; const cp = Math.cos(p.pitch); A[i + 4] = st ? Math.sin(p.yaw) * cp : 0; A[i + 5] = st ? -Math.sin(p.pitch) : 0; A[i + 6] = st ? Math.cos(p.yaw) * cp : 0; if (bk) { A[i] -= A[i + 4] * bk * p.s; A[i + 1] -= A[i + 5] * bk * p.s; A[i + 2] -= A[i + 6] * bk * p.s; } A[i + 7] = 1; A[i + 8] = A[i + 9] = size * p.s * (spr === 'flare' ? .9 + .14 * Math.sin(t * 21 + p.sd * 9) : 1 + .05 * Math.sin(t * 9 + p.sd * 7)); A[i + 10] = spr === 'flare' ? .12 + spin * t * .4 : p.sd * 6; A[i + 11] = 0; A[i + 12] = c[0]; A[i + 13] = c[1]; A[i + 14] = c[2]; A[i + 15] = k * p.i * p.a * (spr === 'flare' ? 2 : 1) * (bt ? .45 + beatK(shared.uTime.value * 1.15 + p.x * .37) : 1); A[i + 16] = SPR[spr]; A[i + 17] = A[i + 18] = 0; A[i + 19] = st; A[i + 20] = -1e3; A[i + 21] = 0; A[i + 22] = 1; HL.touch(h - 1); } }
    HL.used = h; HL.mesh.visible = h > 0; HL.until = h ? t + 1 : 0;
    for (const k in kinds) {
      const K = kinds[k], L = K.list; let n = 0; for (const p of L) {
        if (p.fresh || p.a <= .01) continue; let up = 1, sy = 1, y = p.y; const age = t - p.t0; if (k === 'icespike' || k === 'gravehand') { const q = Math.min(1, age / .16); up = 1 - (1 - q) ** 3; sy = up * (1 + .22 * Math.sin(q * PI)); if (k === 'gravehand') y += -.9 * (1 - up) * p.s; if (!p.dust && !p.o.quiet) { p.dust = true; if (k === 'gravehand') { em(7, 'rock', p.x, .08, p.z, { r: .22, sp: [.6, 2.2], up: [2, 4.5], life: [.5, .8], size: .10, size1: .08, c: '#4a3f33', i: 1.2, g: -13, spin: 9, floor: .03 }); em(4, 'smoke', p.x, .15, p.z, { r: .2, sp: [.5, 1.3], up: [.3, .9], life: [.5, .9], size: .45, size1: 1.1, c: '#6a6156', d: 2 }); } else { em(6, 'shard', p.x, .15, p.z, { r: .3, sp: [1, 3], up: [2, 5], life: [.35, .6], size: .12, c: p.col, i: 1.6, add: .5, g: -12, spin: 10, floor: .02 }); em(3, 'smoke', p.x, .2, p.z, { r: .3, sp: [.4, 1], up: [.2, .8], life: [.5, .9], size: .5, size1: 1.2, c: p.col, i: .5, add: .5, d: 2 }); } } }
        if (p.ln) { const [ax, ay, az, bx, by, bz] = p.ln, len = Math.hypot(bx - ax, by - ay, bz - az), m = Math.max(1, Math.min(9, Math.ceil(len))), sl = len / m; VC.set((bx - ax) / (len || 1), (by - ay) / (len || 1), (bz - az) / (len || 1)); EU.set(-Math.asin(clamp(VC.y, -1, 1)), Math.atan2(VC.x, VC.z), 0); QU.setFromEuler(EU); for (let i = 0; i < m && n < K.n; i++) { const f = (i + .5) / m; M.compose(VA.set(ax + (bx - ax) * f, ay + (by - ay) * f - Math.sin(f * PI) * len * .035, az + (bz - az) * f), QU, VB.set(1, 1, sl)); K.meshes[0].setMatrixAt(n, M); K.meshes[0].setColorAt(n, tc.setRGB(1, 1, 1)); K.fade.setX(n, 1 - p.a); n++; } continue; }
        EU.set(p.pitch, p.yaw + (k === 'blackhole' ? 0 : 0), p.roll); QU.setFromEuler(EU); M.compose(VA.set(p.x, y, p.z), QU, VB.set(p.s, p.s * (k === 'icespike' ? sy : 1), p.s)); if (n >= K.n) break; for (const q of K.meshes) q.setMatrixAt(n, M);
        if (K.fade) { const c = k === 'bell' || k === 'gravehand' || k === 'chain' || k === 'hook' ? p.c : k === 'bomb' ? WHITE : mix3(WHITE, p.c, .45); K.meshes[0].setColorAt(n, tc.setRGB(c[0], c[1], c[2])); K.fade.setX(n, 1 - p.a); } else { const j = n * 4, sp = Math.hypot(p.vx, p.vy, p.vz), f = sp > .01 ? Math.min(1, sp / 8) / sp : 0; K.c[j] = p.c[0] * p.i; K.c[j + 1] = p.c[1] * p.i; K.c[j + 2] = p.c[2] * p.i; K.c[j + 3] = p.a; K.v[j] = p.vx * f; K.v[j + 1] = p.vy * f; K.v[j + 2] = p.vz * f; K.v[j + 3] = p.sd; } n++;
      }
      for (const q of K.meshes) { q.visible = n > 0; if (n) { q.count = n; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; } } if (n) { if (K.fade) K.fade.needsUpdate = true; if (K.ac) { K.ac.needsUpdate = true; K.av.needsUpdate = true; } }
    }
    let w = 0; for (const p of waves) { if (p.fresh) continue; const i = w * WV.st, s = p.s; WO.x = p.x - Math.sin(p.yaw) * 1.05 * s; WO.y = p.y; WO.z = p.z - Math.cos(p.yaw) * 1.05 * s; WO.yaw = p.yaw; WO.radius = 1.55 * s; WO.tilt = p.roll; WO.intensity = 2.6 * p.i * p.a; WO.seed = p.sd; writeSlash(WV, i, WO, p.c, mix3(p.c, WHITE, .6), 1, 1e6); WV.touch(w++); } WV.used = w; WV.mesh.visible = w > 0; WV.until = w ? t + 1 : 0;
    const bh = kinds.blackhole?.list[0]; if (bh && !bh.fresh && bh.a > .05) { const L = gfx.lens; L.on = lensOn = true; L.p.set(bh.x, bh.y, bh.z); L.r = 1.15 * bh.s; L.k = .62 * bh.a; } else if (lensOn) { gfx.lens.on = lensOn = false; }
  }
  const WO = { arc: 2.5, width: 1.25, x: 0, y: 0, z: 0, yaw: 0, radius: 1, tilt: 0, intensity: 1, seed: 0 }; let lensOn = false;

  const shock = (x, y, z, o = EMPTY) => gfx.addShock(x, y, z, o.radius ?? 4, o.strength ?? .8, o.life ?? .45);
  // ───────────────────────── 프리셋 ─────────────────────────
  // 공통 순서: 1) 아주 짧고 밝은 섬광 2) 빠른 불똥 3) 모양이 남는 덩어리 4) 천천히 사라지는 연기·바닥 자국
  const flash = (x, y, z, s, c, i, life = .11) => { pop('flare', x, y, z, s * 1.5, s * .35, life, c, i); pop('glow', x, y, z, s * 1.6, s * .8, life * 1.7, c, i * .42); };
  const DUST = '#83786a';
  const B = {
    hit(x, y, z, o) { const { s, c = '#ffcf9a', dir } = o; em(3, 'smoke', x, y, z, { dir, sp: [.6, 1.8], up: [.1, .7], life: [.32, .55], size: .22 * s, size1: .85 * s, c: DUST, i: .8, d: 3, delay: .04 }); flash(x, y, z, 1.15 * s, c, 3.6, .12); em(13, 'streak', x, y, z, { dir, cone: dir ? .85 : 0, sp: [4, 11], up: [0, 5], life: [.2, .48], size: .10 * s, c: ['#fff1d8', c], i: 5, g: -15, d: 2.2, st: 3.6, floor: .03 }); em(4, 'glow', x, y, z, { dir, cone: 1.2, sp: [.5, 2.2], up: [.3, 2], life: [.35, .6], size: .06 * s, c, i: 5, g: -4, d: 1.5 }); },
    spark(x, y, z, o) { const { s, c = '#ffd58a', dir } = o; pop('flare', x, y, z, .8 * s, .1, .09, c, 4); em(11, 'streak', x, y, z, { dir, cone: .9, sp: [3, 9], up: [.5, 5], life: [.2, .5], size: .065 * s, c: ['#ffffff', c], i: 5.5, g: -15, d: 1.2, st: 2.6, floor: .03 }); },
    swordHit(x, y, z, o) {
      const { s, c = '#ff5a4a', dir } = o, a = R() * PI, L = 1.5 * s, ca = Math.cos(a), sa = Math.sin(a), cam = Math.SQRT1_2; VA.set(x + ca * cam * L, y + sa * L, z - ca * cam * L); VB.set(x - ca * cam * L, Math.max(.1, y - sa * L), z + ca * cam * L); lightning(VA, VB, { color: c, width: .15 * s, life: .17, jag: 0, branches: 0, intensity: 5 });
      const a2 = a + rr(1.1, 1.9), c2 = Math.cos(a2) * .55, s2 = Math.sin(a2) * .55; VA.set(x + c2 * cam * L, y + s2 * L, z - c2 * cam * L); VB.set(x - c2 * cam * L, Math.max(.1, y - s2 * L), z + c2 * cam * L); lightning(VA, VB, { color: c, width: .08 * s, life: .15, jag: 0, branches: 0, intensity: 4, delay: .025 });
      flash(x, y, z, .95 * s, c, 4.5, .1); em(10, 'streak', x, y, z, { dir, cone: .55, sp: [6, 13], up: [-.5, 4], life: [.18, .42], size: .11 * s, c: ['#fff0e2', c], i: 5, g: -14, d: 3, st: 4 }); em(4, 'glow', x, y, z, { sp: [.5, 2.5], up: [.2, 1.6], life: [.3, .55], size: .06 * s, c, i: 5, d: 2 });
    },
    blood(x, y, z, o) {
      const { s, c = SOFT ? '#3a302b' : '#b8141a', dir } = o; em(15, SOFT ? 'smoke' : 'drop', x, y, z, { dir, cone: .8, sp: [1.5, 6], up: [.6, 4.4], life: [.35, .7], size: .15 * s, size1: .06, c, i: 1.7, g: -15, d: .8, st: 1.3, floor: .02 }); em(3, 'smoke', x, y, z, { dir, cone: .7, sp: [.8, 2.4], up: [0, .8], life: [.22, .4], size: .34 * s, size1: 1.05 * s, c, i: 1.5, d: 3 });
      if (t - bloodT > .07) { bloodT = t; const f = rr(.4, 1.2) * s; decal('blood', x + (dir ? dir[0] * f : rr(-.4, .4)), z + (dir ? dir[1] * f : rr(-.4, .4)), { size: rr(.7, 1.2) * s, color: c === '#b8141a' || SOFT ? undefined : c, life: rr(7, 11), delay: .16 }); }
    },
    bone(x, y, z, o) { const { s, c = '#cfc3a2', dir } = o; em(5, 'bone', x, y, z, { dir, cone: 1.2, sp: [1.5, 4.5], up: [1.5, 5], life: [.7, 1.1], size: .30 * s, size1: .26 * s, c, i: 1.5, g: -14, spin: 13, floor: .05, d: .5 }); em(8, 'shard', x, y, z, { dir, cone: 1.3, sp: [2, 6], up: [.5, 5], life: [.4, .8], size: .11 * s, size1: .07 * s, c, i: 1.5, g: -15, spin: 16, floor: .03, d: .6 }); em(4, 'smoke', x, y, z, { sp: [.4, 1.3], up: [.1, .7], life: [.4, .7], size: .35 * s, size1: 1 * s, c: '#a59b85', i: .85, d: 2.5 }); },
    dust(x, y, z, o) { const { s, c = DUST } = o; em(8, 'smoke', x, Math.max(.12, y), z, { r: .15 * s, sp: [.8, 2.4], up: [.15, .8], life: [.5, .95], size: .38 * s, size1: 1.25 * s, c, i: 1, d: 3, spin: 1, even: 1 }); em(4, 'rock', x, .1, z, { sp: [.6, 2], up: [1, 2.6], life: [.35, .55], size: .06 * s, size1: .05 * s, c, i: .8, g: -12, spin: 8, floor: .02 }); },
    explosion(x, y, z, o) {
      const { s, c = '#ff7a22' } = o, hotc = mix3(rgb(c), [1, .82, .45], .5); flash(x, y, z, 2.2 * s, c, 4, .12); pop('ring', x, y, z, .8 * s, 4.6 * s, .2, c, 1.6);
      em(16, 'flame', x, y, z, { r: .35 * s, sp: [1.5, 6.5], ball: 1, up: [.3, 1.6], life: [.30, .62], size: 1.05 * s, size1: 2.1 * s, c, i: 1.9, d: 5 }); em(6, 'flame', x, y, z, { r: .3 * s, sp: [.4, 2], up: [1, 3], life: [.4, .75], size: .9 * s, size1: 1.6 * s, c: hotc, i: 1.7, d: 3 });
      em(22, 'streak', x, y, z, { sp: [6, 16], ball: 1, up: [0, 3], life: [.28, .65], size: .12 * s, c: ['#ffe9b8', '#ffb04a'], i: 6, g: -13, d: 2, st: 3.4, floor: .03 }); em(9, 'rock', x, y, z, { sp: [2, 6], up: [3, 7.5], life: [.6, 1], size: .13 * s, size1: .10 * s, c: '#4a3d34', i: 1.2, g: -16, spin: 12, floor: .04 });
      em(8, 'smoke', x, y + .1, z, { r: .4 * s, sp: [.6, 2.2], up: [.7, 1.9], life: [.8, 1.5], size: 1 * s, size1: 2.7 * s, c: '#4a3c36', i: 1.05, d: 1.6, jit: .16, delay: .10, spin: .6 }); em(9, 'glow', x, y, z, { r: .5 * s, sp: [.4, 2], up: [.8, 3], life: [.8, 1.6], size: .06, c, i: 5, d: 1, delay: .1 });
      decal('ring', x, z, { size: 2.5 * s, color: c, intensity: 2.2, life: .36 }); decal('scorch', x, z, { size: 1.35 * s, color: c, life: 5.5 }); light(x, y + .6, z, { color: c, intensity: 42 * s, dist: 9 + 2 * s, life: .42 }); shock(x, y, z, { radius: 3 * s, strength: .7 * Math.min(1.5, s), life: .38 });
    },
    fireImpact(x, y, z, o) { const { s, c = '#ff7a22', dir } = o; flash(x, y, z, 1.5 * s, c, 5); em(9, 'flame', x, y, z, { dir, cone: 1.4, sp: [.8, 4], up: [.2, 2.2], life: [.24, .5], size: .62 * s, size1: 1.15 * s, c, i: 1.9, d: 4.5 }); em(10, 'streak', x, y, z, { dir, cone: 1.5, sp: [3, 9], up: [.5, 4.5], life: [.2, .45], size: .075 * s, c: ['#ffe2a0', c], i: 5.5, g: -12, d: 2, st: 2.6, floor: .03 }); em(3, 'smoke', x, y + .1, z, { sp: [.2, .8], up: [.6, 1.4], life: [.45, .8], size: .5 * s, size1: 1.3 * s, c: '#2c2523', d: 1.5, delay: .07 }); pop('ring', x, y, z, .3 * s, 1.8 * s, .17, c, 1.5); decal('scorch', x, z, { size: .6 * s, color: c, life: 3.2 }); light(x, y + .3, z, { color: c, intensity: 17 * s, dist: 6.5, life: .26 }); },
    iceBurst(x, y, z, o) {
      const { s, c = '#8fdcff' } = o; flash(x, y, z, 1.9 * s, c, 5); pop('ring', x, y, z, .4 * s, 3 * s, .22, c, 1.5); em(14, 'shard', x, y, z, { even: 1, r: .2 * s, sp: [4, 9], up: [.6, 4], life: [.35, .7], size: .34 * s, size1: .10, c: ['#e8f9ff', c], i: 1.8, add: .5, g: -9, d: 2.2, st: .5 }); em(9, 'smoke', x, Math.max(.25, y * .7), z, { even: 1, r: .3 * s, sp: [1.6, 4.2], up: [.05, .7], life: [.5, 1], size: .6 * s, size1: 1.7 * s, c: '#a9dcf5', i: .55, add: .45, d: 3.4 });
      em(12, 'flare', x, y, z, { r: .6 * s, ry: .4 * s, sp: [.3, 2], up: [.1, 1.5], life: [.35, .9], size: .20, c: '#dff6ff', i: 3, d: 2, jit: .22 }); decal('frost', x, z, { size: 1.5 * s, color: c, life: 3.4 }); decal('ring', x, z, { size: 2 * s, color: c, intensity: 1.8, life: .36 }); light(x, y + .4, z, { color: c, intensity: 22 * s, dist: 7.5, life: .34 }); shock(x, y, z, { radius: 2.2 * s, strength: .4, life: .3 });
    },
    iceShatter(x, y, z, o) { const { s, c = '#8fdcff' } = o; flash(x, y, z, 1.25 * s, '#dff6ff', 4.5, .09); em(20, 'shard', x, y, z, { r: .25 * s, ry: .5 * s, sp: [2, 7], ball: 1, up: [1, 4], life: [.5, 1], size: .24 * s, size1: .12 * s, c: ['#f0fbff', c, '#5fb4e6'], i: 1.9, add: .5, g: -15, d: .7, spin: 14, floor: .04 }); em(6, 'smoke', x, y, z, { sp: [.5, 2], up: [.1, .9], life: [.4, .8], size: .5 * s, size1: 1.4 * s, c: '#bfe6f7', i: .5, add: .5, d: 3 }); em(12, 'flare', x, y * .8, z, { r: .9 * s, ry: .5, sp: [.2, 1.2], up: [-1.2, .5], life: [.3, .7], size: .19, c: '#ffffff', i: 3.4, jit: .5 }); pop('ring', x, y, z, .3 * s, 2.2 * s, .16, c, 1.4); light(x, y, z, { color: c, intensity: 16 * s, dist: 6, life: .24 }); },
    lightHit(x, y, z, o) { const { s, c = '#b9a2ff' } = o; flash(x, y, z, 1.45 * s, c, 6, .1); for (let i = 0; i < 4; i++) { const a = R() * TAU, r = rr(.7, 1.35) * s; VC.set(x, y, z); VD.set(x + Math.sin(a) * r, Math.max(.06, y + rr(-.9, .8) * s), z + Math.cos(a) * r); lightning({ x: VC.x, y: VC.y, z: VC.z }, { x: VD.x, y: VD.y, z: VD.z }, { color: c, width: .05 * s, life: rr(.14, .26), jag: .7, branches: 1, delay: i * .045 }); } em(10, 'streak', x, y, z, { sp: [3, 10], ball: 1, up: [0, 3], life: [.18, .55], size: .075 * s, c: ['#ffffff', c], i: 6, g: -11, d: 2.5, st: 3 }); em(5, 'glow', x, y, z, { r: .3, sp: [.2, 1.4], up: [0, 1], life: [.25, .5], size: .08, c, i: 5 }); light(x, y + .3, z, { color: c, intensity: 22 * s, dist: 7, life: .18 }); },
    shadowPuff(x, y, z, o) { const { s, c = '#3df0c4' } = o; em(11, 'smoke', x, y, z, { r: .3 * s, ry: .5 * s, sp: [.8, 2.6], up: [.1, 1], life: [.6, 1.15], size: .7 * s, size1: 1.8 * s, c: '#1c4448', i: .8, d: 3, spin: 1.5 }); em(10, 'wisp', x, y, z, { even: 1, r: .35 * s, ry: .5 * s, sp: [1.2, 3.4], up: [.2, 1.8], swirl: 3.2, life: [.4, .8], size: .20 * s, c, i: 2.6, d: 2.6, st: 2.4 }); em(5, 'feather', x, y + .3, z, { r: .3, sp: [.6, 2], up: [.8, 2.2], life: [.8, 1.4], size: .24 * s, size1: .2 * s, c: '#12262a', i: 2.2, g: -2.4, d: 2, spin: 3, floor: .04 }); pop('glow', x, y, z, 2 * s, .6 * s, .22, c, 1.4); em(6, 'glow', x, y, z, { r: .5 * s, ry: .6, sp: [.2, 1], up: [.3, 1.4], life: [.5, 1], size: .055, c, i: 5 }); light(x, y, z, { color: c, intensity: 10 * s, dist: 6, life: .3 }); },
    smokeCloud(x, y, z, o) {
      const { s, c = '#5f7a80' } = o, r = 3 * s; pop('flare', x, .5, z, 2 * s, .3, .1, '#dffcf4', 3); em(12, 'smoke', x, .5, z, { even: 1, r: .4, sp: [4.5, 8.5], up: [.1, .7], life: [3, 4.2], size: 1.3 * s, size1: 3.1 * s, c, i: 1.15, d: 2.6, spin: .5 }); em(14, 'smoke', x, .7, z, { r: r * .8, ry: .35, sp: [.1, .5], up: [.05, .32], life: [2.8, 4.3], size: 1.6 * s, size1: 3.2 * s, c: [c, '#3d5458'], i: 1.1, d: .5, jit: .7, spin: .35 });
      em(9, 'wisp', x, .6, z, { r: r * .8, ry: .3, swirl: 1.5, up: [.1, .5], life: [1.2, 2.4], size: .14, c: '#3df0c4', i: 1.8, jit: 1.8, st: 2.4, d: .3 }); decal('smoke', x, z, { size: r * 1.2, color: c, life: 4.2 }); light(x, 1, z, { color: '#bffff0', intensity: 12, dist: 7, life: .2 });
    },
    slam(x, y, z, o) {
      const { s, c = DUST } = o; em(20, 'smoke', x, .22, z, { even: 1, r: .5 * s, sp: [4, 8], up: [.15, 1.1], life: [.7, 1.4], size: .6 * s, size1: 2 * s, c, i: 1.15, d: 3.6, spin: 1.2 }); em(6, 'smoke', x, .3, z, { r: .5 * s, sp: [.3, 1], up: [1.6, 4], life: [.6, 1.1], size: .7 * s, size1: 1.8 * s, c, i: .95, d: 2.6 });
      em(16, 'rock', x, .15, z, { r: .7 * s, sp: [1.5, 5.5], up: [3.5, 8.5], life: [.6, 1.05], size: .17 * s, size1: .14 * s, c: '#6b6258', i: 1.15, g: -18, spin: 12, floor: .05, d: .3 }); em(12, 'streak', x, .15, z, { even: 1, r: .5 * s, sp: [5, 11], up: [.8, 4], life: [.18, .4], size: .08, c: '#ffd9a0', i: 4, g: -14, d: 2.5, st: 3 });
      pop('glow', x, .4, z, 3 * s, 1.4 * s, .14, '#ffdcae', 1.1); decal('ring', x, z, { size: 3.1 * s, color: '#d9c3a0', intensity: .6, life: .4 }); shock(x, .3, z, { radius: 3.2 * s, strength: .7, life: .4 });
    },
    shield(x, y, z, o) { const { s, c = '#9dd6ff' } = o; pop('ring', x, y, z, 1.4 * s, 2.7 * s, .32, c, 2.6); pop('ring', x, y, z, 1.1 * s, 2.0 * s, .22, '#ffffff', 1.6, .04); flash(x, y, z, 1.3 * s, c, 3.2); em(12, 'shard', x, y, z, { even: 1, r: .8 * s, ry: .5 * s, sp: [2, 5], up: [.4, 2.6], life: [.35, .7], size: .20 * s, size1: .04, c, i: 2.4, add: .8, g: -7, d: 1.6, spin: 9 }); em(8, 'glow', x, y, z, { r: .8 * s, ry: .6, up: [.4, 1.4], life: [.4, .8], size: .07, c, i: 5 }); light(x, y, z, { color: c, intensity: 14 * s, dist: 6, life: .3 }); },
    perfect(x, y, z, o) {
      const { s, c = '#ffe6a0' } = o; pop('flare', x, y, z, 6.4 * s, 1.2, .26, c, 6.5, 0, 0); pop('glow', x, y, z, 4.2 * s, 1.5, .34, c, 1.5); pop('ring', x, y, z, .6 * s, 6.4 * s, .36, c, 2.4); pop('ring', x, y, z, .4 * s, 4 * s, .5, '#9ff3ff', 1.6, .07); em(26, 'streak', x, y, z, { even: 1, r: .5, sp: [7, 15], up: [-.4, 1.4], life: [.22, .5], size: .085, c: ['#ffffff', c, '#9ff3ff'], i: 6, d: 5.5, st: 4 });
      em(14, 'flare', x, y, z, { r: 1.7 * s, ry: .9, sp: [.1, .5], up: [.05, .5], life: [.5, 1.1], size: .26, c: ['#ffffff', c], i: 3.6, jit: .25 }); decal('ring', x, z, { size: 3.8 * s, color: c, intensity: 2.6, life: .5 }); decal('rune', x, z, { size: 1.9 * s, color: c, intensity: 1.9, life: .75, fadeIn: .1 }); light(x, y + .5, z, { color: c, intensity: 36, dist: 10, life: .5 });
    },
    levelup(x, y, z, o) {
      const { s, c = '#ffd76a' } = o; decal('rune', x, z, { size: 2.3 * s, color: c, intensity: 2.2, life: 1.9, fadeIn: .28 }); beam(x, z, { color: c, height: 8, width: 1.5 * s, life: 1.35, intensity: 1.5 }); decal('ring', x, z, { size: 4 * s, color: c, intensity: 2.6, life: .6 }); decal('ring', x, z, { size: 5.4 * s, color: '#fff2c4', intensity: 1.6, life: .9, delay: .12 }); pop('flare', x, 1.2, z, 4.4 * s, 1, .34, c, 6, 0, 0); pop('ring', x, 1.1, z, .5, 5 * s, .42, c, 2);
      em(34, 'streak', x, .1, z, { even: 1, r: 1.15 * s, sp: [0, .4], up: [3.5, 9], life: [.45, .95], size: .085, c: ['#fff6d8', c], i: 5, d: .9, st: 3.2, jit: .5 }); em(20, 'glow', x, .3, z, { r: 1.5 * s, sp: [.1, .6], up: [.8, 2.6], swirl: 1, life: [1, 2], size: .085, c, i: 6, d: .5, jit: .6 }); em(4, 'rune', x, 1.2, z, { even: 1, r: 1.1, up: [.7, 1.3], life: [.9, 1.4], size: .34, size1: .26, c, i: 2.6, rot: 0, delay: .12 }); light(x, 2, z, { color: c, intensity: 36, dist: 11, life: 1.3 }); shock(x, 1, z, { radius: 5, strength: .7, life: .5 });
    },
    heal(x, y, z, o) { const { s, c = '#7dffb0' } = o; pop('glow', x, y, z, 2.2 * s, 1.4 * s, .4, c, 1.1); decal('aura', x, z, { size: 1.3 * s, color: c, intensity: 1.4, life: .9 }); decal('ring', x, z, { size: 1.6 * s, color: c, intensity: 1.5, life: .5 }); em(16, 'glow', x, .2, z, { even: 1, r: .7 * s, sp: [0, .25], up: [1.2, 3], swirl: .9, life: [.6, 1.2], size: .10, c: ['#e8fff0', c], i: 4.5, d: .7, jit: .3 }); em(7, 'streak', x, .1, z, { even: 1, r: .55 * s, up: [2, 4.4], life: [.4, .7], size: .06, c, i: 3.4, d: 1, st: 3.4, jit: .25 }); em(4, 'flare', x, y, z, { r: .5, ry: .5, up: [.3, 1], life: [.4, .8], size: .3, c: '#ffffff', i: 2, rot: 0, jit: .3 }); light(x, y, z, { color: c, intensity: 10, dist: 5.5, life: .6 }); },
    pickup(x, y, z, o) { const { s, c = '#ffe08a' } = o; pop('flare', x, y + .2, z, 1.3 * s, .3, .2, c, 4, 0, 0); pop('ring', x, y, z, .2, 1.4 * s, .24, c, 1.6); em(9, 'streak', x, y, z, { even: 1, r: .2, sp: [.2, .9], up: [2.2, 5], life: [.25, .55], size: .065, c: ['#ffffff', c], i: 5, d: 2, st: 2.6 }); em(6, 'glow', x, y, z, { r: .3, sp: [.2, .8], up: [.7, 2], life: [.4, .8], size: .075, c, i: 5 }); },
    portal(x, y, z, o) {
      const { s, c = '#7ab8ff' } = o; decal('rune', x, z, { size: 1.8 * s, color: c, intensity: 2, life: 1.5, fadeIn: .25 }); decal('ring', x, z, { size: 2.6 * s, color: c, intensity: 2, life: .55 }); beam(x, z, { color: c, height: 4.5, width: 1.3 * s, life: .9 }); pop('flare', x, 1.1, z, 3 * s, .5, .26, c, 5, 0, 0);
      for (let k = 0; k < 2; k++) em(17, 'wisp', x, .2 + k * .5, z, { even: 1, r: (1.5 - k * .5) * s, sp: [-1.4, -.5], up: [1.4, 3.6], swirl: 4.4 - k, life: [.5, 1], size: .19, c: k ? '#ffffff' : c, i: 3, d: 1.2, st: 3, jit: .35 }); em(16, 'glow', x, .2, z, { r: 1.2 * s, up: [.8, 3], swirl: 1.5, life: [.7, 1.4], size: .07, c, i: 5, jit: .4 }); light(x, 1.5, z, { color: c, intensity: 24, dist: 9, life: .9 }); shock(x, 1, z, { radius: 2.6 * s, strength: -.7, life: .5 });
    },
    embers(x, y, z, o) { const { s, c = '#ff7a2a' } = o; em(20, 'glow', x, y, z, { r: .7 * s, ry: .3 * s, sp: [.2, 1.3], up: [.8, 3], life: [.8, 1.9], size: .062, c: [c, '#ffc46a'], i: 6, d: .7, swirl: .4, jit: .2 }); em(6, 'flame', x, y, z, { r: .4 * s, sp: [.3, 1.2], up: [.8, 2], life: [.3, .55], size: .5 * s, size1: .9 * s, c, i: 1.6, d: 2 }); em(6, 'streak', x, y, z, { r: .4, sp: [1, 3], up: [2, 5], life: [.3, .6], size: .06, c, i: 5, g: -5, d: 1, st: 2 }); pop('glow', x, y, z, 1.8 * s, 1.2 * s, .3, c, 1); },
    souls(x, y, z, o) { const { s, c = '#8affd2' } = o; em(7, 'wisp', x, y, z, { even: 1, r: .35 * s, sp: [.3, 1], up: [1.3, 3.2], swirl: 1.6, life: [.8, 1.5], size: .34 * s, size1: .12, c, i: 2.6, d: .8, st: 2.4, jit: .25 }); em(5, 'smoke', x, y, z, { r: .3 * s, sp: [.2, .7], up: [.5, 1.3], life: [.7, 1.2], size: .45 * s, size1: 1.2 * s, c, i: .4, add: .85, d: 1 }); em(9, 'glow', x, y, z, { r: .5 * s, ry: .3, sp: [.1, .6], up: [.7, 2.2], life: [.8, 1.6], size: .06, c: ['#ffffff', c], i: 5 }); pop('glow', x, y, z, 1.8 * s, .8 * s, .3, c, 1.2); light(x, y + .4, z, { color: c, intensity: 8, dist: 5, life: .7 }); },
    boneRise(x, y, z, o) { const { s, c = '#79e8b4' } = o; decal('crack', x, z, { size: 1.05 * s, color: c, intensity: 1.7, life: 1.7 }); em(12, 'rock', x, .08, z, { r: .4 * s, sp: [.6, 2.6], up: [2.2, 5.6], life: [.55, .95], size: .12 * s, size1: .10 * s, c: '#4e4234', i: 1.2, g: -14, spin: 10, floor: .04 }); em(8, 'smoke', x, .15, z, { even: 1, r: .4 * s, sp: [.6, 1.7], up: [.3, 1.7], life: [.6, 1.1], size: .5 * s, size1: 1.4 * s, c: '#6b5f50', i: 1, d: 2.2 }); em(4, 'bone', x, .15, z, { r: .35 * s, sp: [.5, 1.8], up: [3, 5.4], life: [.7, 1], size: .28 * s, size1: .24 * s, c: '#cfc3a2', i: 1.4, g: -13, spin: 9, floor: .05 }); em(8, 'wisp', x, .1, z, { r: .5 * s, up: [1.2, 3], life: [.4, .8], size: .17, c, i: 2.6, st: 2.4, jit: .2 }); light(x, .6, z, { color: c, intensity: 9, dist: 5, life: .5 }); },
    supernova(x, y, z, o) {
      const { s, c = '#8f86ff' } = o, w = '#ffffff', k = '#66d9ff', h = '#ffb45a'; pop('flare', x, y, z, 15 * s, 3, .42, c, 9, 0, 0); pop('glow', x, y, z, 11 * s, 5 * s, .5, c, 2); for (let i = 0; i < 3; i++) pop('ring', x, y, z, 1, (15 - i * 3.5) * s, .5 + i * .14, [w, k, c][i], 2.2 - i * .3, i * .06);
      em(70, 'streak', x, y, z, { sp: [12, 30], ball: 1, up: [-1, 3], life: [.35, .9], size: .17 * s, c: [w, k, c, h], i: 7, d: 3, st: 5 }); em(24, 'flame', x, y, z, { even: 1, r: .8 * s, sp: [4, 13], up: [-.5, 3], life: [.45, .95], size: 1.7 * s, size1: 3.4 * s, c: [c, k, '#ff8a4a'], i: 1.9, d: 4 }); em(12, 'smoke', x, .6, z, { even: 1, r: 1.5, sp: [5, 10], up: [.2, 1.4], life: [.9, 1.7], size: 1.4 * s, size1: 3.6 * s, c: '#6a6fae', i: .5, add: .4, d: 3 });
      em(34, 'flare', x, y, z, { r: 4.5 * s, ry: 1.6, sp: [.2, 1.6], up: [-.3, .8], life: [.7, 1.9], size: .34, c: [w, k, c], i: 4, jit: .7, delay: .1 }); em(26, 'glow', x, y, z, { sp: [2, 9], ball: 1, up: [.4, 3], life: [.9, 2.1], size: .10, c: [w, h, c], i: 7, d: 1.8 }); [[9, w, 3, .5, 0], [7.4, k, 2.4, .7, .07], [5.6, c, 2.2, .9, .16]].forEach(([r, q, i, l, d]) => decal('ring', x, z, { size: r * s, color: q, intensity: i, life: l, delay: d })); decal('scorch', x, z, { size: 4.2 * s, color: c, life: 6 }); light(x, y + 1, z, { color: '#c8c4ff', intensity: 130, dist: 20, life: .9 }); shock(x, y, z, { radius: 13 * s, strength: 1.8, life: .85 });
    },
    arcane(x, y, z, o) { const { s, c = '#8f8bff' } = o; flash(x, y, z, 1.5 * s, c, 4.5); pop('ring', x, y, z, .3 * s, 2.1 * s, .24, c, 1.9); em(11, 'wisp', x, y, z, { even: 1, r: .25 * s, sp: [1.5, 3.8], up: [-.4, 1.6], swirl: 3.4, life: [.28, .6], size: .20 * s, c: ['#ffffff', c], i: 3, d: 2.6, st: 2.4 }); em(3, 'rune', x, y, z, { even: 1, r: .5 * s, sp: [.4, 1], up: [.4, 1], life: [.45, .8], size: .32 * s, size1: .22 * s, c, i: 2.8, rot: 0, d: 1.5 }); em(8, 'glow', x, y, z, { sp: [.5, 3], ball: 1, life: [.35, .8], size: .075, c, i: 5.5, d: 2 }); light(x, y, z, { color: c, intensity: 14 * s, dist: 6, life: .3 }); },
    coin(x, y, z, o) { const { s, c = '#ffcf4a' } = o; em(8, 'shard', x, y + .1, z, { sp: [.6, 2.2], up: [2.4, 4.6], life: [.45, .75], size: .10 * s, size1: .09 * s, c, i: 2.6, add: .45, g: -13, spin: 18, floor: .04 }); em(7, 'flare', x, y + .3, z, { r: .4 * s, ry: .25, sp: [.1, .7], up: [.3, 1.5], life: [.25, .6], size: .28, c: ['#fff6d0', c], i: 3.4, jit: .25, rot: 0 }); pop('glow', x, y + .2, z, .9 * s, .4, .2, c, 1.6); },
    urn(x, y, z, o) { const { s, c = '#9a6a48' } = o; em(16, 'rock', x, y, z, { r: .25 * s, ry: .3, sp: [1.2, 4.2], up: [1.5, 5], life: [.6, 1.1], size: .17 * s, size1: .15 * s, c: [c, '#6d4a34', '#b98a62'], i: 1.35, g: -15, spin: 14, floor: .05, d: .4 }); em(6, 'shard', x, y, z, { sp: [2, 5], up: [1.5, 4.5], life: [.4, .7], size: .13 * s, size1: .1 * s, c, i: 1.4, g: -15, spin: 15, floor: .04 }); em(7, 'smoke', x, y * .7 + .1, z, { r: .2 * s, sp: [.6, 1.9], up: [.2, 1.1], life: [.45, .9], size: .4 * s, size1: 1.2 * s, c: '#9b8d7b', i: .95, d: 2.6 }); pop('flare', x, y, z, .8 * s, .1, .08, '#ffe9c9', 2.4); },
    web(x, y, z, o) { const { s, c = '#d6ded8' } = o; decal('web', x, z, { size: 1.9 * s, color: c, intensity: 1.1, life: 3.4 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rr(-.2, .2), r = rr(.9, 1.8) * s; lightning({ x, y: y + .1, z }, { x: x + Math.sin(a) * r, y: .06, z: z + Math.cos(a) * r }, { color: c, width: .022, life: rr(.5, .9), jag: .10, branches: 1, intensity: .5 }); } em(6, 'smoke', x, y, z, { sp: [.6, 1.8], up: [0, .6], life: [.35, .7], size: .4 * s, size1: 1.1 * s, c, i: .7, d: 3 }); em(6, 'glow', x, y, z, { sp: [.5, 2], up: [.2, 1.4], life: [.4, .8], size: .05, c, i: 2, g: -3 }); },
    holy(x, y, z, o) { const { s, c = '#ffe08a' } = o; pop('flare', x, y + .3, z, 3.6 * s, .8, .32, c, 5.5, 0, 0); pop('glow', x, y + .2, z, 3 * s, 1.6 * s, .45, c, 1.3); beam(x, z, { color: c, height: 5.5 * s, width: 1.05 * s, life: 1 }); decal('aura', x, z, { size: 2.2 * s, color: c, intensity: 1.7, life: 1.3 }); decal('ring', x, z, { size: 2.5 * s, color: c, intensity: 2, life: .55 }); em(18, 'glow', x, y, z, { r: .8 * s, ry: .4, sp: [.1, .7], up: [.7, 2.6], life: [.8, 1.7], size: .085, c: ['#ffffff', c], i: 5.5, d: .5, jit: .3 }); em(12, 'streak', x, y, z, { even: 1, r: .3, sp: [3, 8], up: [.5, 3.5], life: [.25, .5], size: .075, c: ['#fffbe8', c], i: 5, d: 3, st: 3.2 }); em(4, 'feather', x, y + 1, z, { r: .7 * s, sp: [.3, 1], up: [.5, 1.5], life: [1.3, 2.1], size: .28, size1: .24, c, i: 1.6, add: .6, g: -1.8, d: 1.6, spin: 2, floor: .05 }); light(x, y + .8, z, { color: c, intensity: 22 * s, dist: 8, life: .8 }); },
  };
  const BO = { s: 1, c: undefined, dir: null }, DV = [0, 0];
  function burst(name, x, y, z, o = EMPTY) { const f = B[name]; if (!f) return; BO.s = o.scale ?? 1; BO.c = o.color; const dx = o.dirX || 0, dz = o.dirZ || 0, l = Math.hypot(dx, dz); if (l > .01) { DV[0] = dx / l; DV[1] = dz / l; BO.dir = DV; } else BO.dir = null; const n = Math.max(1, Math.min(6, o.n | 0)); for (let i = 0; i < n; i++) f(x, y, z, { ...BO }); }
  // ── 매 프레임 ──
  let bloodT = -1;
  const flush = warm => {
    for (const I of alive) { if (I !== HL && I !== WV) I.mesh.visible = I.until > t && I.used > 0; if (warm) I.mesh.visible = true; if (I.mesh.visible) I.flush(); } if (warm) { tmesh.visible = true; for (const k in GEO) { const K = kindOf(k); for (const q of K.meshes) q.visible = true; } }
  };
  gfx.pre.push(flush);
  function update(dt) {
    t += dt; U.uT.value = t; gfx.tick(dt); updTrails(dt); updLights(); writeProps(dt);
    for (let i = fires.length - 1; i >= 0; i--) { const d = fires[i]; if (d.dead || d.I.owner[d.i] !== d || d.I.end[d.i] <= t + .35) { fires.splice(i, 1); continue; } const o = d.o, a = d.I.a, r = a[o + 4]; if (t < a[o + 12]) continue; d.fire += dt * Math.min(46, 9 + r * r * 4) * dens(); while (d.fire > 1) { d.fire -= 1; const q = rgb([a[o + 8], a[o + 9], a[o + 10]]); em(1, 'flame', a[o], .12, a[o + 2], { r: r * .86, sp: [0, .2], up: [.7, 1.9], life: [.35, .75], size: rr(.45, .85), size1: .16, c: q, i: 1.5 }); if (R() < .3) em(1, 'glow', a[o], .2, a[o + 2], { r: r * .8, sp: [0, .5], up: [1, 2.6], life: [.6, 1.3], size: .055, c: q, i: 5, d: .5 }); } }
  }
  function clear() { t = 0; U.uT.value = 0; for (const p of [...live]) p.kill(); for (const I of alive) I.reset(); for (const I of [DU, DO]) { for (const d of I.owner) if (d) d.dead = true; I.owner.fill(null); I.end.fill(0); } beamEnd.fill(0); trails.length = 0; lights.length = 0; fires.length = 0; bloodT = -1; gfx.clearShocks(); updLights(); updTrails(0); writeProps(0); }

  const fx = { ready, update, clear, spawn, burst, decal, slash, trail, lightning, beam, shock, light, prop, get time() { return t; }, root, sprites: SPR, presets: Object.keys(B), decals: DT, props: Object.keys(PDEF).filter(k => k !== 'hook'), /** 지금 살아 있는 소품·빛 수(디버그) */ get count() { return { props: live.length, lights: lights.length, trails: trails.length }; } };
  return fx;
}
