// 그림자 칼잡이: 뾰족한 두건과 복면, 비늘 가죽 흉갑, 찢긴 청록 목도리·반망토, 굽은 쌍검
#include "sdf.h"
std::vector<Part> parts;
static Human H;
static const V3 TEAL = hex(0x304955), TEALD = hex(0x13242b), HOODC = hex(0x2b404d), LTH = hex(0x2a2b31), LTHD = hex(0x1d2027), STRAP = hex(0x47382f), BOOT = hex(0x2c2927), PANT = hex(0x272d33), SLEEVE = hex(0x454c58), LINEN = hex(0x645e55), SKIN = hex(0x937a6e), IRON = hex(0x4b505c);
static const uint32_t TORSO = 1u << B_pelvis | 1u << B_waist | 1u << B_chest;
static V3 arm(V3 p) { return inB(B_uaL, absx(p)); }
static V3 leg(V3 p) { return inB(B_thL, absx(p)); }
static V3 hp(V3 p) { return p - V3(0, NECK + .12f, 0); }
static float T(V3 p) { return H.torso(p); }
/** 표면에 붙이는 좌표틀 (Z 바깥, Y 위) */
struct Fr { V3 o, X, Y, Z; V3 loc(V3 p) const { V3 d = p - o; return {dot(d, X), dot(d, Y), dot(d, Z)}; } };
static Fr fr(V3 o, V3 n, V3 up) { Fr f; f.o = o; f.Z = norm(n); f.Y = norm(up - f.Z * dot(up, f.Z)); f.X = cross(f.Y, f.Z); return f; }
/** 밖에서 dir 반대로 다가가 T==off 인 곳 */
static Fr stick(V3 from, V3 dir, float off, V3 up, bool flat = false) { V3 p = from; for (int i = 0; i < 90; i++) { float d = T(p) - off; if (d < .0004f) break; p = p + dir * std::min(d * .7f, .02f); } V3 n = grad(T, p, .004f); if (flat) n.y *= .25f; return fr(p, n, up); }
static std::vector<Fr> KN, PO; static std::vector<V3> POS_; static Fr VIAL, BK1, BK2, BK3;
/** 값 표를 매끈하게 잇기 */
static float lut(const float *X, const float *Y, int n, float x) { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; int i = 0; while (x > X[i + 1]) i++; auto m = [&](int k) { if (k == 0) return (Y[1] - Y[0]) / (X[1] - X[0]); if (k == n - 1) return (Y[n - 1] - Y[n - 2]) / (X[n - 1] - X[n - 2]); return (Y[k + 1] - Y[k - 1]) / (X[k + 1] - X[k - 1]); }; float h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t; return Y[i] * (2 * t3 - 3 * t2 + 1) + h * m(i) * (t3 - 2 * t2 + t) + Y[i + 1] * (3 * t2 - 2 * t3) + h * m(i + 1) * (t3 - t2); }
/** 겹친 비늘: 높이 h, 아래 끝까지 e, 난수 id. u 가로, v 위로 갈수록 큼 */
struct Sc { float h, e, id, lx; };
static Sc scales(float u, float v, float cw, float ch, float lift = .0055f) { float L = ch * 1.75f; int k1 = (int)floorf(-v / ch), k0 = (int)ceilf(-(v + L) / ch); Sc s{0, 1, 0, 0}; for (int k = k1; k >= k0; k--) { float top = -k * ch, U = u / cw + (k & 1) * .5f; int c = (int)floorf(U); float lx = (U - c - .5f) * 2, bot = top - L + .42f * ch * powf(std::fabs(lx), 1.8f), e = v - bot; if (e < 0) continue; float id = hash(c + 50, k + 50, 3), h = lift * (top - v) / L * (.8f + .4f * id) + .0016f * (1 - lx * lx) - .0022f * ss(.86f, .98f, std::fabs(lx)), t = ss(0.f, .0028f, e); s.h = mix(s.h, h, t); if (e > .0004f) { s.e = std::min(e, (1 - std::fabs(lx)) * cw * .5f + .002f); s.id = id; s.lx = lx; } } return s; }
/** 가죽: 얼룩을 줄이고 결은 낮게 */
static void lea(V3 p, V3 n, const Ctx &c, Surf &s, V3 b = STRAP) { leather(p, n, c, s, b); float sh = mix(1.f, .4f, sat(c.cav * 1.3f + (1 - c.ao) * .5f)); s.c = mix(s.c, (b * (1 + .25f * fbm(p * 9)) + V3(.045f, .042f, .04f) * sat(c.edge * .9f)) * sh, .55f); s.h *= .55f; s.r = mix(s.r, .56f, .4f); }
/** 바늘땀: 선까지 거리 d, 선 방향 길이 t */
static void stitch(Surf &s, float d, float t, V3 col, float pitch = .009f) { float g = 1 - ss(.0012f, .0028f, std::fabs(d)); if (g <= 0) return; float k = ss(-.25f, .15f, sinf(t / pitch * 6.283f)); s.c = mix(s.c * (1 - .45f * g), col, g * k * .8f); s.h += g * (k * .0007f - .0005f); }
static void mud(V3 p, Surf &s, float y0, float y1, float k = .7f) { float m = (1 - ss(y0, y1, p.y + .05f * fbm(p * 14))) * k; s.c = mix(s.c, hex(0x2b2219) * (.8f + .4f * fbm(p * 40)), m); s.r = mix(s.r, .96f, m); s.m *= 1 - m; }

// ── 속옷: 누빔 소매, 몸에 붙는 바지 ──
static float quilt(V3 a) { float w = atan2f(a.x, a.z) * 2.5f, y = a.y * 54; return std::min(std::fabs(sinf(w + y)), std::fabs(sinf(w - y))); }
static float under(V3 p) {
  float d = H.all(p) - .0045f; V3 a = arm(p), l = leg(p); bool isArm = std::fabs(p.x) > SHX - .01f && p.y > .92f;
  if (isArm) { d -= .0062f * powf(quilt(a), .6f) * ss(.0f, .05f, a.y) - .0035f + .0045f * gauss(a.y - UA, .05f) * sinf(a.y * 170 + 2.5f * noise(p * 20)); d = smax(d, a.y - (UA + FA - .07f), .008f); }
  else if (p.y < .95f) { float w = gauss(l.y - TH, .075f) * sinf(l.y * 150 + 2.5f * noise(p * 17) + l.x * 40) * .0042f + gauss(l.y - .05f, .09f) * sinf((l.y + std::fabs(l.x) * .7f) * 120 + 2 * noise(p * 14)) * .004f + .0045f * noise(V3(l.x * 26, l.y * 9, l.z * 26)); float dg = l.y * 46 + 2.2f * atan2f(l.x, l.z) + 3.2f * noise(V3(l.x * 9, l.y * 7, l.z * 9)); w += .0042f * powf(std::fabs(sinf(dg)), 3) * ss(.4f, -.2f, noise(p * 7 + V3(3))) * ss(.06f, .16f, l.y); d -= w; }
  d = smax(d, p.y - 1.53f, .008f); return smax(d, l.y - (TH + SN - .02f), .008f);
}
// ── 흉갑: 가죽 조끼 + 배의 겹판 + 가슴 비늘 ──
static float vestReg(V3 p) { V3 q = absx(p); float d = std::max(1.012f - .02f * gauss(p.x, .07f) - p.y, p.y - (1.47f - .06f * gauss(p.x, .07f) * (p.z > 0))); V3 a = q - V3(SHX + .012f, SHY - .012f, 0); return smax(d, .086f - len(a * V3(1, .8f, 1)), .012f); }
static float chestU(V3 p) { return atan2f(p.x, p.z + .01f) * .165f; }
static float scaleReg(V3 p) { float a = chestU(p) / .165f; return std::max(vestReg(p) + .012f, std::max(1.232f - .05f * gauss(a, .55f) + .02f * std::fabs(sinf(chestU(p) / .036f * PI)) - p.y, -1.f)); }
static float lameY(int i, V3 p) { return 1.238f - i * .046f - .03f * gauss(p.x, .075f) * (p.z > 0 ? 1.f : .4f); }
static float cuirass(V3 p) {
  float b = T(p), r = vestReg(p); if (b > .08f) return b - .04f; float d = plate(b, .0085f, .0045f, r, .0042f); Sc s = scales(chestU(p), p.y - 1.44f, .036f, .029f); d = smin(d, plate(b - s.h, .0135f, .0038f, scaleReg(p), .0f) * .8f, .002f);
  for (int i = 3; i >= 0; i--) { float y = lameY(i, p), t = y - p.y; d = std::min(d, plate(b, .0135f + .11f * t, .0035f, std::max(std::max(-t, t - .062f), vestReg(p) + .004f), .0032f)); }
  if (p.z > 0) d = smin(d, plate(b, .024f, .003f, std::max(std::fabs(p.x) - .0115f, std::max(1.2f - p.y, p.y - 1.43f)), .002f), .003f); return d;
}
static void cuirassM(V3 p, V3 n, const Ctx &c, Surf &s) {
  float r = vestReg(p), b = T(p); bool sc = scaleReg(p) < -.001f && b > .0125f; lea(p, n, c, s, LTH);
  if (p.z > 0 && std::fabs(p.x) < .0118f && b > .0205f) { lea(p, n, c, s, STRAP); stitch(s, std::fabs(p.x) - .008f, p.y, LINEN); return; }
  if (sc) { Sc q = scales(chestU(p), p.y - 1.44f, .036f, .029f); lea(p, n, c, s, mix(LTHD, hex(0x33333a), q.id)); float ed = 1 - ss(.0008f, .004f, q.e); s.c = mix(s.c, hex(0x6e6258), ed * (.35f + .3f * noise(p * 60))); s.r -= .06f; }
  else if (r > -.012f) { s.c = mix(s.c, STRAP, .55f); stitch(s, r + .0065f, p.x + p.y, LINEN); }
  else if (b > .0115f && p.y < 1.245f) { int k = 0; for (int i = 0; i < 4; i++) if (lameY(i, p) - p.y > 0) k = i; lea(p, n, c, s, mix(LTH, LTHD, .3f + .5f * hash(k, 3, 1))); float t = lameY(k, p) - p.y; stitch(s, t - .05f, p.x * 1.f + p.z, LINEN * .8f); }
}
// ── 목도리 겸 어깨천 (오른쪽이 길다) ──
static float loop(V3 p, float y, float R, float r, float tilt, float ph) { V3 q = rotZ(rotX(p - V3(0, y, .002f), tilt), ph); float a = atan2f(q.x, q.z), rr = R + .006f * sinf(a * 3 + ph), dx = hyp(q.x, q.z) - rr, phi = atan2f(q.y, dx); return hyp(dx * 1.05f, q.y * .86f) - r * (1 + .22f * sinf(a * 2 + ph)) - .0052f * sinf(phi * 4 + a * 2 + 1.6f * noise(p * 15) + ph) - .003f * noise(p * 30); }
static float scarf(V3 p) {
  V3 q = absx(p); float a = atan2f(p.x, p.z), r = hyp(p.x, p.z), side = ss(-.05f, .1f, p.x); float b = smin(T(p), cone(q, V3(.05f, SHY + .01f, -.01f), V3(SHX + .006f, SHY + .002f, 0), .06f, .06f), .05f); if (b > .1f && r > .2f) return b - .05f;
  float sw = ss(.1f, .19f, q.x), az = atan2f(p.z, q.x - .07f); float fold = (.0085f * sinf((p.y - 1.5f * p.x * p.x + .25f * p.x) * 88 + 2.2f * noise(V3(p.x * 9, p.y * 6, 6))) * (1 - sw) + .0075f * sinf(az * 7 + 2.4f * noise(p * 9) + 1) * sw) * ss(1.51f, 1.45f, p.y - .05f * sw) + .0045f * noise(p * 19);
  side *= 1 - .75f * ss(2.f, 2.6f, std::fabs(a)); float edge = mix(1.345f, 1.425f, side) + mix(.012f, .03f, side) * ss(.1f, .25f, q.x) - .06f * gauss(a + .45f, .45f) + .065f * ss(2.f, 2.6f, std::fabs(a)) + .022f * noise(V3(sinf(a) * 4.5f, cosf(a) * 4.5f, 2)) + .02f * std::fabs(noise(V3(sinf(a) * 12, cosf(a) * 12, 8))) * ss(3.f, 2.2f, std::fabs(a));
  float d = std::fabs(b - .031f - fold) - .0055f; d = smax(d, edge - p.y, .005f); d = smax(d, p.y - 1.5f - .3f * ss(.09f, .13f, r), .012f); d = smin(d, loop(p, 1.487f, .113f, .027f, 9, 4), .016f); return smin(d, loop(p, 1.522f, .101f, .02f, 13, -7), .01f) * .85f;
}
// ── 두건 ──
static float hoodB(V3 h) { V3 e = h - V3(0, .026f, -.018f); if (e.z > 0) e.z *= .6f; float d = ellip(e, V3(.093f, .113f, .118f)); d = smin(d, cone(h, V3(0, .134f, -.045f), V3(0, .124f, .168f), .0145f, .007f), .05f); d = smin(d, tube(h, bez(V3(0, .07f, -.07f), V3(0, .085f, -.185f), V3(0, -.04f, -.238f), 8), taper(.068f, .011f, 8)), .075f); return smin(d, cone(h, V3(0, -.03f, -.024f), V3(0, -.15f, -.032f), .086f, .114f), .07f); }
static float hoodRim(V3 h) { static const float Y[] = {-.16f, -.11f, -.06f, 0, .05f, .095f, .15f}, Z[] = {.10f, .072f, .064f, .074f, .095f, .128f, .19f}; return lut(Y, Z, 7, h.y) - .12f * std::max(0.f, std::fabs(h.x) - .06f) + .004f * noise(V3(h.x * 20, h.y * 24, 3)); }
static float hood(V3 p) {
  V3 h = hp(p); float b = hoodB(h); if (b > .05f) return b - .02f; float bk = ss(.09f, -.04f, h.z), an = atan2f(h.y - .01f, h.z + .30f), az = atan2f(h.x, h.z);
  float f = .0068f * sinf(an * 15 + 3.6f * noise(V3(h.x * 9 + 3, h.y * 10, h.z * 7)) + h.x * 22) * (.5f + .6f * noise(h * 11 + V3(4))) * bk * ss(-.225f, -.13f, h.z) * ss(.0f, .035f, std::fabs(h.x)) + .0035f * sinf(az * 7 + 2 * noise(h * 12)) * ss(-.05f, -.12f, h.y) * bk + .0035f * noise(h * 26);
  float rim = h.z - hoodRim(h), d = plate(b - f, .005f, .0036f, std::max(rim, -.155f - h.y), .0048f); d = smin(d, std::max(std::fabs(h.x) - .0022f, std::max(std::fabs(b - .0095f) - .0025f, std::max(rim, .03f - h.y))), .004f); return d * .85f;
}
// ── 얼굴과 복면 ──
static float lidGap(V3 q, float y) { float x = q.x - .0305f; y -= .0012f + x * .16f; return std::fabs(y + .0004f) - .0056f * (1 - sq(x / .0165f)); }
static float scarD(V3 h) { return std::min(capsule(V3(h.x, h.y, 0), V3(.043f, .055f, 0), V3(.034f, .018f, 0), .0004f), capsule(V3(h.x, h.y, 0), V3(.03f, -.012f, 0), V3(.02f, -.045f, 0), .0004f)); }
static float coif(V3 h) { return h.y > 0 ? hyp(h.x / .067f, (h.y + .10f * h.x) / .046f) : std::fabs(h.x) / .067f; }
static float faceO(V3 h) {
  V3 q = absx(h); float d = face(h, .95f); d = smin(d, cone(q, V3(.011f, .0165f, .0865f), V3(.05f, .029f, .064f), .0085f, .0075f), .009f); d = smin(d, ellip(q - V3(.046f, -.02f, .058f), V3(.018f, .013f, .018f)), .015f);
  V3 e = q - V3(.0305f, .0012f, .0665f); float lid = std::max(ellip(e, V3(.0205f, .0158f, .0178f)), -lidGap(q, h.y)); d = smin(d, lid, .0045f); if (h.x > 0 && h.z > 0) d += .0016f * (1 - ss(.0008f, .0036f, scarD(h))); float k = coif(h); return d - ss(1.f, 1.07f, k) * (.0042f + .0016f * sinf(h.y * 330 + h.x * 90 + 2 * noise(h * 25)));
}
static float headP(V3 p) { V3 h = hp(p); return smax(smax(faceO(h), -.045f - h.y, .004f), -.012f - h.z, .004f); }
static float maskTop(V3 h) { float x = std::fabs(h.x); return -.008f + .0035f * gauss(x, .012f) - .015f * ss(.012f, .046f, x) + .02f * ss(.05f, .082f, x); }
static float maskP(V3 p) {
  V3 h = hp(p), q = absx(h); float b = face(h, .95f); b = smin(b, cone(h, V3(0, -.012f, .088f), V3(0, -.085f, .078f), .012f, .02f), .035f); b = smin(b, cone(h, V3(0, -.09f, .03f), V3(0, -.16f, .0f), .056f, .07f), .04f);
  float f = .0017f * sinf((h.y + .45f * q.x) * 290 + 2 * noise(h * 30)) * ss(.008f, .03f, q.x) + .0036f * sinf((h.y - .3f * q.x) * 170 + 2 * noise(h * 20)) * ss(-.075f, -.11f, h.y); return plate(b - f, .0042f, .0032f, std::max(std::max(h.y - maskTop(h), -.155f - h.y), -.03f - h.z), .0034f) * .9f;
}
static void headM(V3 p, V3 n, const Ctx &c, Surf &s) {
  V3 h = hp(p), q = absx(h); float g = lidGap(q, h.y); V3 e = q - V3(.0305f, .0012f, .0665f);
  if (g < -.0002f && ellip(e, V3(.0205f, .0158f, .0178f)) < -.0006f && h.z > .05f) { float x = q.x - .0295f, y = h.y - .0012f, r = hyp(x, y); s.c = hex(0x9c948c) * (1 - .6f * ss(.008f, .016f, std::fabs(x))); s.r = .18f; if (r < .0056f) { s.c = mix(hex(0x3aa596), hex(0x0b2f30), ss(.0024f, .0056f, r)); s.e = .16f * (1 - ss(.0036f, .0054f, r)); } if (r < .0021f) { s.c = V3(.004f); s.e = 0; } if (y > .0022f) s.c = s.c * .5f; return; }
  if (coif(h) > 1.03f) { fabric(p, n, c, s, hex(0x232c31), -9, -8, 900); return; }
  skin(p, n, c, s, SKIN); s.c = s.c * (1 - .5f * ss(.02f, .002f, hyp((q.x - .031f) * .75f, h.y - .002f))); if (g < .0016f) s.c = s.c * .3f; float cheek = gauss(q.x - .047f, .015f) * gauss(h.y + .022f, .012f); s.c = mix(s.c, s.c * V3(1.25f, .8f, .72f), cheek * .5f);
  float bx = (q.x - .008f) / .046f, by = h.y - (.0225f + .010f * bx - .008f * bx * bx); if (bx > 0 && bx < 1) { float w = .0044f * (1 - .5f * bx), k = 1 - ss(w * .6f, w * 1.3f, std::fabs(by)); k *= .75f + .25f * noise(V3(h.x * 500 - h.y * 500, h.y * 90, 1)); if (h.x > 0 && scarD(h) < .003f) k = 0; s.c = mix(s.c, hex(0x1d130e), k * .92f); s.h += k * .0006f; }
  if (h.x > 0) { float sd = 1 - ss(.0008f, .0034f, scarD(h)); s.c = mix(s.c, hex(0xd9a08c), sd * .7f); s.r = mix(s.r, .35f, sd); }
}
// ── 왼어깨 비늘 견갑 ──
static V3 shl(V3 p) { return inB(B_shL, p) - V3(SHX + .008f, SHY + .004f, 0); }
static Sc shSc(V3 c) { float az = atan2f(c.z, c.x + .02f), el = atan2f(hyp(c.x, c.z), c.y + .02f); return scales(az * .085f, -(el - .1f) * .098f, .031f, .0255f, .008f); }
static float shReg(V3 c) { return std::max(std::max(-c.x * .8f - c.y * .5f - .04f, -.062f - c.y - .012f * sinf(atan2f(c.z, c.x) * 3)), -.07f - c.x); }
static float guard(V3 p) {
  V3 c = shl(p); float dome = ellip(c, V3(.091f, .09f, .099f)); if (dome > .07f) return dome - .04f; float r = shReg(c), d = plate(dome, .004f, .0045f, r, .0045f); Sc s = shSc(c); d = smin(d, plate(dome - s.h, .0085f, .0036f, r + .006f, 0) * .75f, .002f);
  float cap = plate(ellip(c - V3(.0f, .004f, 0), V3(.088f, .091f, .092f)), .017f, .0045f, hyp(c.x + .012f, c.z) - .034f, .0045f); d = smin(d, cap, .002f); d = smin(d, sphere(c - V3(-.004f, .115f, 0), .011f), .004f);
  float col = plate(ellip(c, V3(.09f, .1f, .098f)) - .01f, .012f, .0045f, std::max(std::max(-.058f - c.x, c.x + .018f), .035f - c.y), .0045f); return std::min(d, col);
}
static void guardM(V3 p, V3 n, const Ctx &c, Surf &s) { V3 q = shl(p); float dome = ellip(q, V3(.091f, .09f, .099f)); if (hyp(q.x + .012f, q.z) < .0385f && q.y > .08f) { steel(p, n, c, s, IRON); if (c.edge > .5f) brass(p, n, c, s); return; } if (q.x < -.017f && q.y > .03f) { lea(p, n, c, s, STRAP); return; } if (dome > .0098f && shReg(q) < -.004f) { Sc k = shSc(q); steel(p, n, c, s, IRON * (.65f + .6f * k.id), 1, 1.1f); float ed = 1 - ss(.0006f, .0036f, k.e); s.c = mix(s.c, hex(0x9aa0a8), ed * .55f); s.r = mix(s.r, .34f, ed * .6f); } else lea(p, n, c, s, STRAP); }
// ── 어깨띠와 던지는 칼 ──
static const V3 BD = norm(V3(-.27f, -.44f, 0)), BN = V3(-BD.y, BD.x, 0), BC(-.012f, 1.245f, 0);
static float bandR(V3 p) { return std::fabs(dot(p - BC, BN) + .012f * sinf(p.z * 9)) - .0205f; }
static float knifeH(V3 l) { V3 q = l; float d = smax(cone(q, V3(0, .012f, .001f), V3(0, .05f, .003f), .0062f, .0055f) - .0006f * sinf(q.y * 900), -(q.y - .006f), .002f); d = smin(d, box(q - V3(0, .01f, 0), V3(.0125f, .0032f, .0055f), .002f), .003f); V3 r = q - V3(0, .061f, .003f); return smin(d, hyp(hyp(r.x, r.y) - .0088f, r.z) - .0032f, .002f); }
static float knifeS(V3 l) { return smin(box(l - V3(0, -.026f, -.002f), V3(.0145f - .1f * std::max(0.f, -.02f - l.y), .033f, .0058f), .004f), box(l - V3(0, -.004f, .001f), V3(.0165f, .0068f, .0072f), .003f), .002f); }
static float bando(V3 p) { float b = T(p); if (b > .1f) return b - .06f; float d = plate(b, .0285f, .0034f, bandR(p), .0028f); for (auto &k : KN) { V3 l = k.loc(p); if (len(l) < .11f) d = std::min(d, std::min(knifeH(l), knifeS(l))); } V3 l = BK3.loc(p); d = std::min(d, std::max(box(l, V3(.027f, .019f, .004f), .003f), -box(l, V3(.018f, .0115f, .02f), .002f))); return d; }
// ── 허리띠, 주머니, 약병 ──
static float beltY(V3 p) { return 1.012f + .006f * sinf(atan2f(p.x, p.z) + 1); } static float belt2Y(V3 p) { return .957f + .034f * sinf(atan2f(p.x, p.z) - .5f); }
static float pouch(V3 l, V3 s) { float d = box(l - V3(0, 0, s.z * .8f), s, .010f) + .0018f * noise(l * 60); d = smin(d, box(l - V3(0, s.y * .42f, s.z * .86f), V3(s.x * 1.07f, s.y * .62f, s.z * 1.06f), .009f), .002f); return smin(d, box(l - V3(0, -s.y * .12f, s.z * 1.92f), V3(.0065f, s.y * .42f, .0035f), .002f), .002f); }
static float buckleF(V3 l, float w, float h) { float d = std::max(box(l, V3(w, h, .0045f), .004f), -box(l, V3(w - .009f, h - .009f, .02f), .003f)); return std::min(d, box(l - V3(.002f, 0, .004f), V3(w - .004f, .003f, .003f), .002f)); }
static float belts(V3 p) { float b = T(p); if (b > .12f) return b - .08f; float d = plate(b, .029f, .0042f, std::fabs(p.y - beltY(p)) - .0215f, .003f); d = std::min(d, plate(b, .039f, .0036f, std::fabs(p.y - belt2Y(p)) - .0145f, .0025f)); for (size_t i = 0; i < PO.size(); i++) { V3 l = PO[i].loc(p); if (len(l) < .12f) d = std::min(d, pouch(l, POS_[i])); } V3 v = VIAL.loc(p); d = std::min(d, smin(capsule(v, V3(0, -.026f, .008f), V3(0, .004f, .008f), .0115f), cone(v, V3(0, .008f, .008f), V3(0, .026f, .008f), .006f, .0065f), .003f)); d = std::min(d, buckleF(BK1.loc(p), .029f, .027f)); return std::min(d, buckleF(BK2.loc(p), .022f, .019f)); }
static void beltsM(V3 p, V3 n, const Ctx &c, Surf &s) {
  V3 v = VIAL.loc(p); if (len(v - V3(0, 0, .008f)) < .045f && std::fabs(v.x) < .013f && v.z > -.005f) { if (v.y > .014f) { lea(p, n, c, s, STRAP); return; } if (hyp(v.x, v.z - .008f) < .0135f) { s.c = hex(0x123f38) * (.6f + .8f * ss(-.03f, .01f, v.y)); s.r = .12f; s.e = .03f; return; } }
  if (buckleF(BK1.loc(p), .029f, .027f) < .0012f) { brass(p, n, c, s); return; } if (buckleF(BK2.loc(p), .022f, .019f) < .0012f) { steel(p, n, c, s, IRON); return; }
  for (size_t i = 0; i < PO.size(); i++) { V3 l = PO[i].loc(p); if (pouch(l, POS_[i]) < .0012f) { lea(p, n, c, s, i % 2 ? hex(0x3a3230) : hex(0x2c2a2c)); V3 S = POS_[i]; if (l.y > -S.y * .2f) stitch(s, l.y + S.y * .1f, l.x, LINEN); if (hyp(l.x, l.y + S.y * .34f) < .005f && l.z > S.z) brass(p, n, c, s); return; } }
  if (std::fabs(p.y - beltY(p)) < .024f && T(p) < .0365f) { lea(p, n, c, s, STRAP); stitch(s, std::fabs(p.y - beltY(p)) - .0155f, atan2f(p.x, p.z) * .16f, LINEN); float a = atan2f(p.x, p.z) * 5; if (std::fabs(a - roundf(a)) < .1f && std::fabs(p.y - beltY(p)) < .004f) { s.c = s.c * .15f; s.h -= .001f; } } else { lea(p, n, c, s, hex(0x2b2624)); float a = atan2f(p.x, p.z) * 7; if (hyp((a - roundf(a)) * .024f, p.y - belt2Y(p)) < .0045f) { brass(p, n, c, s); s.h += .0014f; } }
}
// ── 갈라진 외투 자락 (천 격자 2) ──
static void skUV(V3 p, float &a, float &v, float &d) { v = (1.f - p.y) / .42f; float k = cl(v, -.15f, 1.2f), rx = .165f + .075f * k, rz = .13f + .085f * k; a = atan2f(p.x / rx, p.z / rz); d = (hyp(p.x / rx, p.z / rz) - 1) * mix(rz, rx, sq(sinf(a))); }
static float skEdge(float a, float v) { auto w = [&](float c) { float x = a - c; if (x > PI) x -= 2 * PI; if (x < -PI) x += 2 * PI; return std::fabs(x) * .2f; }; float n = .006f * noise(V3(a * 3, v * 9, 4)); float g = std::min(std::min(w(.0f) - .026f - .06f * v, w(1.72f) - .001f - .028f * v), std::min(w(-1.55f) - .001f - .034f * v, w(3.05f) - .03f * v)); float hem = .93f - .14f * std::fabs(sinf(a * 1.5f + .4f)) - .12f * std::fabs(noise(V3(a * 5, 2, 9))) + .12f * gauss(std::fabs(a) - 2.4f, .5f); return std::min(g + n, (hem - v) * .42f); }
static float skirt(V3 p) { float a, v, d; skUV(p, a, v, d); if (std::fabs(d) > .06f) return std::fabs(d) - .03f; float f = (.0085f * sinf(a * 8 + 2 * noise(V3(a * 2, v * 2, 7))) + .004f * sinf(a * 19 + 3 * v)) * ss(.05f, .7f, v) + .003f * noise(p * 26); return smax(smax(std::fabs(d - f) - .0048f, -skEdge(a, v), .003f), p.y - 1.002f, .003f) * .72f; }
// ── 반망토 두 자락 (천 격자 0, 1) ──
static void clothUV(const float (*G)[3], int C, int R, V3 p, float &u, float &v, V3 &s) { int r = 0; while (r < R - 2 && p.y < G[(r + 1) * C][1]) r++; float y0 = G[r * C][1], y1 = G[(r + 1) * C][1], t = cl((p.y - y0) / (y1 - y0), -.2f, 1.3f), x0 = mix(G[r * C][0], G[(r + 1) * C][0], t), x1 = mix(G[r * C + C - 1][0], G[(r + 1) * C + C - 1][0], t); u = (p.x - x0) / (x1 - x0); v = (r + t) / (R - 1); float k = sat(u); auto at = [&](int c, int q) { const float *g = G[q * C + c]; return V3(g[0], g[1], g[2]); }; s = mix(mix(at(0, r), at(1, r), k), mix(at(0, r + 1), at(1, r + 1), k), t); }
static float tail(V3 p, int k, float *U = 0, float *Vv = 0) {
  float u, v; V3 s; if (k) clothUV(CL1, CL1_C, CL1_R, p, u, v, s); else clothUV(CL0, CL0_C, CL0_R, p, u, v, s); float w = k ? .10f + .045f * v : .13f + .05f * v, x = (u - .5f) * w, tp = ss(.02f, .24f, v), cx = k ? mix(.012f, -.035f, tp) : mix(-.012f, .03f, tp), hw = ((k ? .098f : .105f) + .02f * v - .03f * ss(.6f, 1.f, v)) * mix(.62f, 1.f, tp); if (U) { *U = (x - cx) / hw; *Vv = v; }
  float fold = (.011f * sinf(x * 62 + 1.6f * sinf(v * 5 + k) + 1.6f * noise(V3(x * 14, v * 3, 1 + k))) + .005f * sinf(x * 150 + 4 * v)) * ss(-.05f, .35f, v) + .005f * noise(V3(x * 40, v * 14, 5 + k)); float bend = 1.7f * sq(x - cx) * (1 - .4f * v) + (k ? -.004f : -.014f) - .03f * ss(0.f, .07f, v) * ss(.5f, .2f, v); float d = (std::fabs(p.z - s.z - fold - bend) - .005f) * .62f;
  float hem = (k ? .97f : .98f) - .16f * std::fabs(noise(V3(x * 34, 1, 7 + k * 3))) - .09f * std::fabs(noise(V3(x * 90, 3, 7))) - .1f * sq((x - cx) / hw); d = smax(d, (v - hem) * .9f, .004f); d = smax(d, std::fabs(x - cx) - hw - .008f * noise(V3(1 + k, v * 20, 2)), .004f); d = smax(d, p.y - 1.478f, .005f);
  auto rip = [&](float rx, float rv, float ww) { return box(V3(x - rx - .005f * sinf(v * 28), (v - rv) * 1.1f, 0), V3(ww * ss(rv - .3f, rv, v), .3f, 1)); }; if (k) d = smax(d, -rip(-.06f, 1.f, .008f), .002f); else { d = smax(d, -rip(.0f, .98f, .007f), .002f); d = smax(d, -rip(.075f, .92f, .010f), .002f); } V3 vo = voro(V3(x * 55, v * 17, 2 + k)); if (v > .5f && vo.z > .87f) d = smax(d, (.24f - vo.x) * .02f, .001f); return d;
}
static void tailM(V3 p, V3 n, const Ctx &c, Surf &s, int k) { float u, v; tail(p, k, &u, &v); fabric(p, n, c, s, mix(TEAL * (k ? .85f : 1.1f), TEALD, ss(.2f, 1.1f, v + .3f * fbm(p * 6)) * .75f), .35f, .8f, 640); if (n.z > .2f) s.c = s.c * .5f; float e = 1 - std::fabs(u); if (std::fabs(e - .1f) < .035f) s.c = mix(s.c, hex(0x8c8059), .45f + .3f * noise(p * 90)); float st = ss(.4f, .7f, fbm(p * 7 + V3(2 + k))); s.c = mix(s.c, TEALD * .5f, st * .5f); }
// ── 팔: 손목 보호대, 손가락 없는 장갑 ──
static float braceT(V3 a) { return (a.y - UA - .052f) / (FA - .122f); } static float braceB(V3 a) { return hyp(a.x, a.z) - mix(.0475f, .034f, sat(braceT(a))) - .003f * gauss(braceT(a) - .25f, .3f); }
static float bracer(V3 p) {
  V3 a = arm(p); float b = braceB(a), t = braceT(a); if (b > .07f) return b - .04f; float d = plate(b, .004f, .0036f, std::max(-t, t - 1) * .178f, .0038f), az = atan2f(a.z, a.x), n = p.x > 0 ? 4 : 3, L = .165f / n;
  for (int i = 0; i < (int)n; i++) { float y = UA + .058f + i * L, u = a.y - y; d = std::min(d, plate(b, .0085f + .045f * std::max(0.f, L - u), .0034f, std::max(std::max(-u, u - L - .012f), (std::fabs(az - .15f) - 1.15f + .25f * sq(u / L)) * .045f), .003f)); }
  for (int i = 0; i < 3; i++) { float y = UA + .078f + i * .056f; d = std::min(d, plate(b, .0095f, .0026f, std::max(std::fabs(a.y - y - .003f * sinf(az * 2)) - .0068f, .9f * .04f - std::fabs(az - .15f) * .04f), .0018f)); float ca = cosf(-2.0f), sa = sinf(-2.0f); V3 q(a.x * sa - a.z * ca, a.y - y, a.x * ca + a.z * sa); d = std::min(d, buckleF(q - V3(0, 0, .0565f - .006f * i), .010f, .0105f)); } return d;
}
static void bracerM(V3 p, V3 n, const Ctx &c, Surf &s) { V3 a = arm(p); float b = braceB(a), az = atan2f(a.z, a.x), t = braceT(a); bool out = std::fabs(az - .15f) < 1.12f; if (out && b > .0078f) { if (p.x > 0) { steel(p, n, c, s, IRON * .9f); if (c.edge > .7f) brass(p, n, c, s); } else { lea(p, n, c, s, hex(0x3a3230)); s.r -= .08f; } return; } if (b > .0125f) { steel(p, n, c, s, IRON); return; } if (b > .0085f) { lea(p, n, c, s, STRAP); return; } lea(p, n, c, s, BOOT); stitch(s, std::min(t, 1 - t) * .178f - .008f, az * .05f, LINEN); }
static const float HG = .96f;
static float gloveCut(V3 h) { return -.003f - h.x + .3f * std::max(0.f, h.y - .05f); }
static float hand(V3 p) { V3 h = inB(B_hdL, absx(p)); float g = gripHand(h, HG); if (g > .05f) return g - .02f; float d = g, gl = smax(g - .0028f, gloveCut(h), .0015f); d = smin(d, gl, .001f); if (std::fabs(gloveCut(h) + .003f) < .008f) d = std::min(d, std::max(g - .0042f, std::fabs(gloveCut(h) + .003f) - .0022f)); d = smin(d, plate(box(h - V3(.025f, -.014f, 0), V3(.0125f, .032f, .034f), .012f), .0065f, .0026f, std::max(-h.x + .02f, std::max(std::fabs(h.z) - .030f, std::fabs(h.y + .012f) - .026f)), .002f), .002f); d = std::min(d, plate(hyp((h.x - .006f), h.z * .92f) - .0325f, .0045f, .003f, std::fabs(h.y + .074f) - .0145f, .0025f)); return d; }
static void handM(V3 p, V3 n, const Ctx &c, Surf &s) { V3 h = inB(B_hdL, absx(p)); if (gloveCut(h) > .0004f && gripHand(h, HG) < .0022f) { skin(p, n, c, s, SKIN * .85f); s.c = mix(s.c, hex(0x33251c), sat(.25f + .6f * fbm(p * 30))); return; } lea(p, n, c, s, h.y < -.058f ? STRAP : hex(0x232328)); if (h.x > .036f && std::fabs(h.y + .012f) < .026f && std::fabs(h.z) < .03f) { lea(p, n, c, s, hex(0x3a3230)); stitch(s, std::min(.026f - std::fabs(h.y + .012f), .03f - std::fabs(h.z)) - .005f, h.y + h.z, LINEN); } }
// ── 다리 ──
static float thigh(V3 p) {
  V3 l = leg(p); float b = H.leg(l); if (b > .09f) return b - .05f; float az = atan2f(l.x, l.z), d = 1;
  if (p.x > 0) { for (int i = 0; i < 5; i++) { float y = .185f + i * .027f + .013f * sinf(az + i * 1.3f); d = std::min(d, plate(b, .0085f + .0014f * (i % 2) + .0012f * sinf(l.y * 500 + i), .0026f, std::fabs(l.y - y) - .016f, .0016f)); } }
  else { for (int i = 0; i < 2; i++) d = std::min(d, plate(b, .009f, .0032f, std::fabs(l.y - .16f - i * .085f - .008f * sinf(az)) - .0105f, .0024f)); V3 q = rotY(l - V3(-.082f, .2f, .012f), -80); d = std::min(d, box(q - V3(0, .0f, .012f), V3(.034f, .066f, .006f), .006f)); for (int i = -1; i < 2; i++) { V3 k = V3(-(q.x - i * .02f), -(q.y + .03f), q.z - .021f); d = std::min(d, std::min(knifeH(k), knifeS(k))); } }
  return d;
}
static float knee(V3 p) { V3 l = leg(p) - V3(0, TH, .010f); float b = ellip(l, V3(.052f, .066f, .056f)); float d = plate(b, .006f, .0045f, std::max(-l.z + .004f, std::fabs(l.y) - .056f - .01f * gauss(l.x, .02f)), .0042f); d = std::min(d, plate(b, .0105f, .0035f, std::max(-l.z + .012f, hyp(l.x, l.y * .8f) - .031f), .0032f)); V3 m = leg(p); float g = H.leg(m); for (int i = -1; i < 2; i += 2) d = std::min(d, plate(g, .0085f, .003f, std::fabs(l.y - i * .034f) - .0085f, .002f)); return d; }
static float greave(V3 p) {
  V3 l = leg(p); float b = H.leg(l); if (b > .09f) return b - .05f; float t = (l.y - TH - .085f) / (SN - .10f), az = atan2f(l.x, l.z), f = .0035f * sinf(l.y * 130 + 2.4f * noise(p * 20) + az) * (.35f + .65f * ss(.55f, 1.f, t)) * ss(.6f, 1.6f, std::fabs(az)); float d = plate(b - f, .0085f, .0042f, std::max(-t, t - 1) * .34f, .004f);
  d = std::min(d, plate(b, .0135f - .05f * (l.y - TH - .09f), .0045f, std::max(TH + .068f + .012f * sinf(az * 2 + 1) - l.y, l.y - TH - .118f - .01f * noise(V3(az * 3, 1, 1))), .004f)); // 접은 목
  for (int i = 0; i < 4; i++) { float y = TH + .115f + i * .066f, u = l.y - y; d = std::min(d, plate(b - .006f * gauss(l.x, .012f), .0145f + .085f * std::max(0.f, .066f - u), .0036f, std::max(std::max(-u - .0f, u - .078f - .012f * gauss(l.x, .02f)), (std::fabs(az) - .98f) * .045f), .003f)); }
  for (int i = 0; i < 3; i++) { float y = TH + .15f + i * .075f; d = std::min(d, plate(b, .0145f, .0028f, std::max(std::fabs(l.y - y - .004f * sinf(az * 3)) - .0085f, (.85f - std::fabs(az)) * .045f), .002f)); V3 q = rotY(l, 112); d = std::min(d, buckleF(V3(q.x, l.y - y, q.z - (i == 0 ? .0625f : i == 1 ? .056f : .05f)), .011f, .012f)); } return d;
}
static void greaveM(V3 p, V3 n, const Ctx &c, Surf &s) { V3 l = leg(p); float b = H.leg(l), az = atan2f(l.x, l.z); float t = (l.y - TH - .085f) / (SN - .10f); bool plt = std::fabs(az) < .98f && b > .0125f && l.y > TH + .114f; bool str = false; for (int i = 0; i < 3; i++) str |= std::fabs(l.y - TH - .15f - i * .075f) < .0125f; if (plt) { lea(p, n, c, s, hex(0x37302e)); s.r -= .06f; float u = fmodf(l.y - TH - .115f, .066f); stitch(s, (.98f - std::fabs(az)) * .045f - .007f, l.y, LINEN); if (hyp(l.x, u - .045f) < .0052f) { brass(p, n, c, s); s.h += .001f; } } else if (str && b > .0195f && std::fabs(az) > 1.f) steel(p, n, c, s, IRON); else if (str && b > .0118f) lea(p, n, c, s, STRAP); else { lea(p, n, c, s, l.y < TH + .12f ? hex(0x40362f) : hex(0x26242a)); if (t > .5f) s.c = s.c * .9f; } mud(p, s, .06f, .2f, .5f); }
static float bootF(V3 p) {
  V3 f = inB(B_ftL, absx(p)); float g = bootFoot(f, .9f, .186f); if (g > .06f) return g - .03f; float d = g; d = cut(d, box(rotY(f - V3(-.0165f, -.02f, .178f), 6), V3(.003f, .07f, .06f), .002f), .009f); d -= .0022f * sinf((f.y + f.z * .5f) * 190 + 2 * noise(f * 25)) * ss(.09f, .03f, f.z) * ss(-.065f, -.04f, f.y); // 갈라진 발가락, 발목 주름
  d = smin(d, std::max(g - .0035f, f.y + ANK - .013f), .002f); for (int i = 0; i < 2; i++) { float k = (f.z - .045f - i * .038f) * .8f + (f.y + .03f) * .6f * (i ? 1 : 1); d = std::min(d, plate(g, .004f, .0028f, std::max(std::fabs(k) - .0085f, -f.y - .062f), .002f)); } for (int i = 0; i < 3; i++) { float y = .012f - i * .0165f + .005f * sinf(atan2f(f.x, f.z) + i * 2); d = std::min(d, plate(g, .0045f + .001f * (i % 2), .0026f, std::max(std::fabs(f.y + (f.z > 0 ? .3f * f.z : 0) - y) - .0095f, f.z - .05f), .0018f)); } return d;
}
// ── 굽은 쌍검 (날 +y, 볼록한 +z가 베는 날) ──
static const float BY[] = {-.1f, .06f, .15f, .26f, .38f, .48f, .59f}, BZ[] = {0, .002f, .011f, .015f, -.003f, -.037f, -.094f}, BW[] = {.014f, .019f, .026f, .0315f, .0275f, .0185f, .0006f};
static float bE(V3 w) { float k = (lut(BY, BZ, 7, w.y + .004f) - lut(BY, BZ, 7, w.y - .004f)) / .008f; return (w.z - lut(BY, BZ, 7, w.y)) / sqrtf(1 + k * k); }
static float bladeF(V3 w, int side) {
  float e = bE(w), W = lut(BY, BW, 7, w.y), nick = .0042f * ss(.62f, .78f, noise(V3(w.y * 46, side * 5 + 1, 3))) + .0012f * std::fabs(noise(V3(w.y * 120, side, 8))); float We = W - nick * ss(.1f, .16f, w.y), Wb = W; float tb = w.y - .1f; if (tb > 0 && tb < .075f) { float q = fmodf(tb, .015f) / .015f; Wb += .0045f * (q < .75f ? q / .75f : (1 - q) * 4); } // 등날 톱니
  float th = mix(.0052f, .0024f, sat(w.y / .58f)); float prof = std::min(sat((We - e) / .021f), .35f + .65f * sat((e + Wb) / .006f)); float d = smax((std::fabs(w.x) - th * prof) * .94f, std::max(e - We, -e - Wb), .0008f); d = smax(d, .055f - w.y, .002f); return smax(d, w.y - .588f, .001f);
}
static float hilt(V3 w) { float g = cone(w, V3(0, -.085f, .003f), V3(0, .062f, .001f), .0138f, .0148f) - .0011f * sinf(w.y * 420 + atan2f(w.x, w.z)); return g; }
static float fitting(V3 w) { V3 q = w; float d = tube(q, bez(V3(0, .088f, .082f), V3(0, .05f, .035f), V3(0, .066f, -.012f), 8), taper(.0035f, .0115f, 8)); d = smin(d, tube(q, bez(V3(0, .066f, -.008f), V3(0, .066f, -.05f), V3(0, .115f, -.072f), 7), taper(.0115f, .003f, 7)), .008f); d = smax(d, std::fabs(w.x) - .0095f, .004f); d = smin(d, box(w - V3(0, .072f, .003f), V3(.0098f, .017f, .0205f), .005f), .006f); d = std::min(d, cyl(w - V3(0, -.086f, .003f), .006f, .0165f, .003f)); V3 r = w - V3(0, -.113f, .003f); return smin(d, hyp(hyp(r.y, r.z) - .0165f, r.x) - .0052f, .005f); }
static float dagger(V3 w, int side) { return std::min(std::min(bladeF(w, side), hilt(w)), fitting(w)); }
static void daggerM(V3 p, V3 n, const Ctx &c, Surf &s, V3 w, int side) {
  if (w.y > .056f && bladeF(w, side) < .0008f && fitting(w) > .001f) { float e = bE(w), W = lut(BY, BW, 7, w.y); steel(p, n, c, s, hex(0x5b606b), 1.1f, .6f); float ed = ss(.018f, .010f, W - e); s.c = mix(s.c, hex(0xaab0ba), ed * .75f); s.r = mix(s.r, .25f, ed); s.m = mix(s.m, .92f, ed); if (ed > .3f) s.h = .0002f * noise(V3(e * 900, w.y * 60, 0)); float fu = std::fabs(e + .010f); float drip = ss(.0f, .5f, fbm(V3(w.y * 14, e * 60, side * 3.f)) + .55f * ss(.02f, .0f, fu)); s.c = mix(s.c, hex(0x1b4634), drip * .6f * (1 - ed)); if (fu < .0072f && w.y > .09f && w.y < .425f) { s.c = hex(0x0c2620); s.m = .2f; s.r = .4f; s.h = -.0011f * ss(.0072f, .0045f, fu); float k = .0048f * ss(.085f, .12f, w.y) * ss(.425f, .33f, w.y); if (fu < k) { s.c = V3(.02f); s.m = 0; s.e = 1; } } return; }
  if (hilt(w) < .0012f && w.y < .056f && w.y > -.082f) { lea(p, n, c, s, hex(0x241a18)); float k = fmodf(w.y + .2f + atan2f(w.x, w.z) * .0064f, .04f); if (k < .011f) fabric(p, n, c, s, TEAL * .9f, -9, -8, 900); return; } steel(p, n, c, s, hex(0x3e4048)); if (c.edge > .45f) brass(p, n, c, s);
}
static V3 wR(V3 p) { return p - V3(-1.6f, .5f, 0); } static V3 wL(V3 p) { return p - V3(1.6f, .5f, 0); }

void sculpt() {
  H.m = 1.05f; H.w = 1.04f; H.belly = -.006f; H.armR = 1.f; H.legR = .97f; auto add = [&](Part q) { parts.push_back(q); };
  for (int i = 0; i < 5; i++) { V3 o = BC + BD * (-.115f + i * .056f); KN.push_back(stick({o.x, o.y, .35f}, {0, 0, -1}, .036f, norm(V3(-.62f, .78f, 0)))); }
  { V3 o = BC + BD * .02f; BK3 = stick({o.x, o.y, -.35f}, {0, 0, 1}, .034f, BN); }
  auto ring = [&](float a, float y, float off) { V3 d(sinf(a * DEG), 0, cosf(a * DEG)); return stick(V3(0, y, 0) + d * .4f, d * -1.f, off, {0, 1, 0}, true); };
  for (auto &q : std::vector<std::pair<V3, V3>>{{{78, .962f, .036f}, {.036f, .042f, .02f}}, {{112, .955f, .036f}, {.027f, .034f, .018f}}, {{-62, .972f, .036f}, {.026f, .032f, .017f}}, {{-128, .955f, .036f}, {.04f, .036f, .02f}}}) { PO.push_back(ring(q.first.x, q.first.y, q.first.z)); POS_.push_back(q.second); }
  VIAL = ring(-88, .985f, .036f); BK1 = ring(4, 1.012f, .037f); BK2 = ring(34, .957f + .034f * sinf(34 * DEG - .5f), .045f);

  add({"under", AUTO, {-.7f, .04f, -.2f}, {.7f, 1.56f, .2f}, .005f, 2900, .62f, under, [](V3 p, V3 n, const Ctx &c, Surf &s) {
    V3 a = arm(p), l = leg(p); if (std::fabs(p.x) > SHX - .02f && p.y > .92f) { fabric(p, n, c, s, SLEEVE, -9, -8, 700); float q = quilt(a); s.c = s.c * mix(.35f, 1.12f, ss(.02f, .4f, q)); if (q < .07f) s.c = mix(s.c, LINEN * .8f, .35f * ss(-.2f, .2f, sinf(a.y * 700))); }
    else { fabric(p, n, c, s, PANT, -9, -8, 800); s.c = mix(s.c, PANT * 1.9f, .35f * gauss(l.y - TH * .8f, .12f) * ss(.2f, .6f, fbm(p * 20) + .4f)); stitch(s, (std::fabs(atan2f(l.x, l.z) + 1.57f) * .06f), l.y, LINEN * .7f); mud(p, s, .2f, .5f, .4f); } }});
  add({"cuirass", AUTO, {-.29f, .98f, -.21f}, {.29f, 1.5f, .22f}, .0036f, 2500, 1.2f, cuirass, cuirassM, true, true, TORSO});
  add({"scarf", AUTO, {-.34f, 1.25f, -.24f}, {.34f, 1.6f, .24f}, .0042f, 2050, 1, scarf, [](V3 p, V3 n, const Ctx &c, Surf &s) { float k = ss(-.2f, .4f, fbm(p * 7)); fabric(p, n, c, s, mix(TEAL * 1.15f, TEALD, .15f + .5f * k), -9, -8, 640); s.c = mix(s.c, TEALD * .5f, sat(c.cav * 1.3f)); }, true, true, 1u << B_chest | 1u << B_uaL | 1u << B_uaR});
  add({"hood", B_head, {-.15f, 1.45f, -.32f}, {.15f, 1.81f, .215f}, .0033f, 2000, 1.35f, hood, [](V3 p, V3 n, const Ctx &c, Surf &s) { V3 h = hp(p); float b = hoodB(h), e = hoodRim(h) - h.z; fabric(p, n, c, s, mix(HOODC * 1.1f, TEALD, sat(.25f + .8f * fbm(p * 8))), -9, -8, 760); if (b < .003f) { s.c = hex(0x0f1414) * (.7f + .3f * c.ao); return; } if (e < .017f) { lea(p, n, c, s, hex(0x443b32)); stitch(s, e - .012f, h.y + h.x, LINEN); if (std::fabs(e - .0055f) < .0022f) { s.c = mix(s.c, hex(0x8a7348), .6f); s.h += .0006f; } } else stitch(s, std::fabs(h.x) - .009f, h.z, LINEN * .8f); }});
  add({"head", B_head, {-.1f, 1.565f, -.03f}, {.1f, 1.76f, .125f}, .0021f, 1100, 2.6f, headP, headM});
  add({"mask", B_head, {-.1f, 1.45f, -.05f}, {.1f, 1.64f, .13f}, .0027f, 700, 1.5f, maskP, [](V3 p, V3 n, const Ctx &c, Surf &s) { V3 h = hp(p); fabric(p, n, c, s, mix(hex(0x1f3231), hex(0x0e1717), sat(.3f + fbm(p * 14))), -9, -8, 900); float e = maskTop(h) - h.y; if (e < .007f) s.c = mix(s.c, TEAL * 1.3f, .5f); stitch(s, e - .009f, h.x, LINEN * .8f, .007f); }});
  add({"guard", B_shL, {.08f, 1.26f, -.15f}, {.38f, 1.62f, .15f}, .003f, 1500, 1.3f, guard, guardM});
  add({"bandolier", AUTO, {-.23f, .98f, -.2f}, {.2f, 1.5f, .24f}, .0028f, 1700, 1.2f, bando, [](V3 p, V3 n, const Ctx &c, Surf &s) { for (auto &k : KN) { V3 l = k.loc(p); if (len(l) > .11f) continue; if (knifeH(l) < .0008f) { if (l.y > .052f || l.y < .015f) steel(p, n, c, s, hex(0x6a6e78), 1.2f, .7f); else fabric(p, n, c, s, TEAL * .8f, -9, -8, 900); return; } if (knifeS(l) < .0008f) { lea(p, n, c, s, l.y > -.012f ? STRAP : LTHD); if (l.y < -.012f) stitch(s, std::fabs(l.x) - .008f, l.y, LINEN); return; } } if (T(p) > .0335f && p.z < 0) { brass(p, n, c, s); return; } lea(p, n, c, s, STRAP); stitch(s, bandR(p) + .0055f, dot(p, BD) + p.z, LINEN); }, true, true, TORSO});
  add({"belts", B_pelvis, {-.27f, .87f, -.23f}, {.27f, 1.05f, .23f}, .003f, 1500, 1.1f, belts, beltsM});
  add({"skirt", CLOTH + 2, {-.29f, .54f, -.27f}, {.29f, 1.01f, .27f}, .0042f, 1300, .8f, skirt, [](V3 p, V3 n, const Ctx &c, Surf &s) { float a, v, d; skUV(p, a, v, d); float e = skEdge(a, v); lea(p, n, c, s, mix(hex(0x2d2b30), hex(0x1c1b20), sat(v + fbm(p * 9)))); s.r = std::min(.95f, s.r + .12f); if (d < 0) s.c = s.c * .6f; if (e < .012f) s.c = mix(s.c, STRAP * .8f, .45f); stitch(s, e - .012f, v * .42f + a * .2f, LINEN); mud(p, s, .5f, .8f, .5f); }, false});
  add({"cloakL", CLOTH + 0, {-.12f, .3f, -.38f}, {.23f, 1.5f, -.06f}, .0046f, 1150, .8f, [](V3 p) { return tail(p, 0); }, [](V3 p, V3 n, const Ctx &c, Surf &s) { tailM(p, n, c, s, 0); }, false});
  add({"cloakR", CLOTH + 1, {-.3f, .55f, -.37f}, {.07f, 1.5f, -.07f}, .0046f, 950, .85f, [](V3 p) { return tail(p, 1); }, [](V3 p, V3 n, const Ctx &c, Surf &s) { tailM(p, n, c, s, 1); }, false});
  add({"bracer", MIRROR + B_faL, {-.62f, .98f, -.09f}, {.62f, 1.25f, .09f}, .003f, 1150, 1.05f, bracer, bracerM});
  add({"hand", MIRROR + B_hdL, {-.69f, .88f, -.08f}, {.69f, 1.09f, .08f}, .0026f, 1500, 1.1f, hand, handM});
  add({"thigh", MIRROR + B_thL, {-.26f, .53f, -.12f}, {.25f, .83f, .12f}, .0032f, 950, .95f, thigh, [](V3 p, V3 n, const Ctx &c, Surf &s) { if (p.x > 0) { fabric(p, n, c, s, LINEN * .85f, -9, -8, 900); s.c = s.c * (.75f + .3f * noise(p * 30)); return; } V3 l = leg(p), q = rotY(l - V3(-.082f, .2f, .012f), -80); for (int i = -1; i < 2; i++) { V3 k = V3(-(q.x - i * .02f), -(q.y + .03f), q.z - .021f); if (knifeH(k) < .0008f) { steel(p, n, c, s, hex(0x5a5e68)); return; } } lea(p, n, c, s, STRAP); }});
  add({"knee", AUTO, {-.24f, .36f, -.08f}, {.24f, .56f, .1f}, .0032f, 650, .9f, knee, [](V3 p, V3 n, const Ctx &c, Surf &s) { V3 l = leg(p) - V3(0, TH, .010f); float r = hyp(l.x, l.y * .8f); if (l.z > .008f && ellip(l, V3(.052f, .066f, .056f)) > .0085f && r < .034f) { lea(p, n, c, s, LTHD); stitch(s, r - .025f, atan2f(l.x, l.y) * .025f, LINEN); } else { lea(p, n, c, s, l.z > .003f ? hex(0x37302e) : STRAP); if (l.z > .01f) stitch(s, .047f - std::fabs(l.y), l.x, LINEN); } mud(p, s, .3f, .5f, .35f); }, true, true, 1u << B_thL | 1u << B_thR | 1u << B_snL | 1u << B_snR});
  add({"greave", MIRROR + B_snL, {-.26f, .02f, -.1f}, {.26f, .41f, .11f}, .0033f, 1450, 1, greave, greaveM});
  add({"boot", MIRROR + B_ftL, {-.26f, -.09f, -.09f}, {.26f, .07f, .23f}, .0032f, 1100, .82f, bootF, [](V3 p, V3 n, const Ctx &c, Surf &s) { V3 f = inB(B_ftL, absx(p)); float g = bootFoot(f, .9f, .186f); if (f.y < -ANK + .0125f) lea(p, n, c, s, hex(0x17110e)); else if (g > .0045f) fabric(p, n, c, s, f.z > .02f && f.y < -.01f ? STRAP : LINEN * .45f, -9, -8, 900); else lea(p, n, c, s, hex(0x201f25)); stitch(s, f.y + ANK - .019f, f.x + f.z, LINEN * .8f); if (f.z > .04f) stitch(s, std::fabs(f.x - .012f) - .0f, f.z, LINEN * .6f); float m = sat((-.05f - f.y) * 26 + fbm(p * 20)); s.c = mix(s.c, hex(0x1d1916), m * .4f); s.r = mix(s.r, .95f, m * .5f); }});
  add({"bladeR", B_wR, {-1.625f, .36f, -.12f}, {-1.575f, 1.1f, .1f}, .0024f, 900, 1.65f, [](V3 p) { return dagger(wR(p), 0); }, [](V3 p, V3 n, const Ctx &c, Surf &s) { daggerM(p, n, c, s, wR(p), 0); }, true, false});
  add({"bladeL", B_wL, {1.575f, .36f, -.12f}, {1.625f, 1.1f, .1f}, .0024f, 900, 1.65f, [](V3 p) { return dagger(wL(p), 1); }, [](V3 p, V3 n, const Ctx &c, Surf &s) { daggerM(p, n, c, s, wL(p), 1); }, true, false});
}
