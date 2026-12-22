// 전개도 조각 포장기: 조각의 실제 모양(비트맵)대로 빈틈에 끼워 넣는다.
// 입력(파일): S pad nChart, 조각마다 nv nt / uv(f32×2×nv) / tri(i32×3×nt). 출력: 배율 f32, 조각마다 회전 i32, x i32, y i32, h/w(회전 뒤 크기 f32×2)
#include <cstdio>
#include <vector>
#include <cmath>
#include <algorithm>
#include <cstdint>
#include <cstring>
using namespace std; typedef uint64_t u64;
struct Ch { vector<float> uv; vector<int> t; float w, h; double area; };
struct Mask { int w, h, n; vector<u64> b; void init(int W, int H) { w = W; h = H; n = (W + 63) / 64; b.assign(size_t(n) * H, 0); } void set(int x, int y) { b[size_t(y) * n + (x >> 6)] |= 1ull << (x & 63); } };
static void raster(const Ch& c, float s, int rot, float r, int m, Mask& M) { // m: 여백 칸
  float cw = c.w * s, ch = c.h * s, W = rot & 1 ? ch : cw, H = rot & 1 ? cw : ch; M.init((int)ceilf(W) + 2 * m + 1, (int)ceilf(H) + 2 * m + 1);
  auto P = [&](int i, float& x, float& y) { float u = c.uv[i * 2] * s, v = c.uv[i * 2 + 1] * s; if (rot == 0) x = u, y = v; else if (rot == 1) x = ch - v, y = u; else if (rot == 2) x = cw - u, y = ch - v; else x = v, y = cw - u; };
  for (size_t k = 0; k < c.t.size(); k += 3) { float x[3], y[3]; for (int i = 0; i < 3; i++) P(c.t[k + i], x[i], y[i]); float d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (d < 0) swap(x[1], x[2]), swap(y[1], y[2]);
    float e[3][3]; for (int i = 0; i < 3; i++) { int j = (i + 1) % 3; float ex = x[j] - x[i], ey = y[j] - y[i], l = max(1e-6f, sqrtf(ex * ex + ey * ey)); e[i][0] = -ey / l; e[i][1] = ex / l; e[i][2] = -(e[i][0] * x[i] + e[i][1] * y[i]); }
    int x0 = max(0, (int)floorf(min({x[0], x[1], x[2]}) - r) + m), x1 = min(M.w - 1, (int)ceilf(max({x[0], x[1], x[2]}) + r) + m), y0 = max(0, (int)floorf(min({y[0], y[1], y[2]}) - r) + m), y1 = min(M.h - 1, (int)ceilf(max({y[0], y[1], y[2]}) + r) + m);
    for (int Y = y0; Y <= y1; Y++) for (int X = x0; X <= x1; X++) { float px = X - m + .5f, py = Y - m + .5f; if (e[0][0] * px + e[0][1] * py + e[0][2] >= -r && e[1][0] * px + e[1][1] * py + e[1][2] >= -r && e[2][0] * px + e[2][1] * py + e[2][2] >= -r) M.set(X, Y); } } }
int main(int a, char** v) {
  FILE* f = fopen(v[1], "rb"); int hd[3]; fread(hd, 4, 3, f); int S = hd[0], pad = hd[1], n = hd[2]; vector<Ch> C(n); double tot = 0;
  for (auto& c : C) { int q[2]; fread(q, 4, 2, f); c.uv.resize(q[0] * 2); c.t.resize(q[1] * 3); fread(c.uv.data(), 4, c.uv.size(), f); fread(c.t.data(), 4, c.t.size(), f); c.w = c.h = 0; for (int i = 0; i < q[0]; i++) c.w = max(c.w, c.uv[i * 2]), c.h = max(c.h, c.uv[i * 2 + 1]); c.area = 0; for (int k = 0; k < q[1]; k++) { int A = c.t[k * 3], B = c.t[k * 3 + 1], D = c.t[k * 3 + 2]; c.area += fabs((c.uv[B * 2] - c.uv[A * 2]) * (c.uv[D * 2 + 1] - c.uv[A * 2 + 1]) - (c.uv[D * 2] - c.uv[A * 2]) * (c.uv[B * 2 + 1] - c.uv[A * 2 + 1])) / 2; } tot += c.area; }
  fclose(f); vector<int> O(n); for (int i = 0; i < n; i++) O[i] = i; sort(O.begin(), O.end(), [&](int p, int q) { return max(C[p].w, C[p].h) * 1.0 + sqrt(C[p].area) > max(C[q].w, C[q].h) * 1.0 + sqrt(C[q].area); });
  int B = 1, W = (S + 63) / 64; float s = sqrtf(.80 * S * S / tot); vector<int> R(n), X(n), Y(n);
  for (int tr = 0; tr < 80; tr++, s *= .98f) {
    vector<u64> at(size_t(W + 1) * S, 0); bool ok = true; double used = 0; int hint[64]; memset(hint, 0, sizeof hint); double need = 0; for (auto& c : C) need += c.area * s * s; if (need > S * S * .86) continue;
    for (int oi = 0; oi < n && ok; oi++) { const Ch& c = C[O[oi]]; int by = 1 << 30, bx = 0, br = -1; Mask mk[4]; int cls = min(63, (int)(6 * log2f(1 + sqrtf(c.area) * s) + 0)), y00 = max(0, hint[cls] - 24);
#pragma omp parallel for schedule(dynamic)
      for (int r = 0; r < 4; r++) { raster(c, s, r, .75f, 1, mk[r]); Mask& M = mk[r]; if (M.w > S - 2 * B || M.h > S - 2 * B) continue; vector<int> ord(M.h); for (int i = 0; i < M.h; i++) ord[i] = i; sort(ord.begin(), ord.end(), [&](int p, int q) { int A = 0, D = 0; for (int k = 0; k < M.n; k++) A += __builtin_popcountll(M.b[p * M.n + k]), D += __builtin_popcountll(M.b[q * M.n + k]); return A > D; });
        for (int y = max(B, y00); y <= S - B - M.h; y++) { int lim; 
#pragma omp atomic read
          lim = by; if (y + M.h > lim) break; bool hit = false;
          for (int x = B; x <= S - B - M.w; x++) { int wx = x >> 6, sh = x & 63; bool bad = false; for (int i = 0; i < M.h && !bad; i++) { const u64* m = &M.b[size_t(ord[i]) * M.n]; const u64* q = &at[size_t(y + ord[i]) * (W + 1) + wx]; for (int k = 0; k < M.n; k++) { u64 z = q[k] >> sh; if (sh && wx + k + 1 <= W) z |= q[k + 1] << (64 - sh); if (z & m[k]) { bad = true; break; } } }
            if (!bad) {
#pragma omp critical
              if (y + M.h < by || (y + M.h == by && r < br)) by = y + M.h, bx = x, br = r;
              hit = true; break; } }
          if (hit) break; } }
      if (br < 0) { if (y00 > 0) { memset(hint, 0, sizeof hint); hint[cls] = 0; oi--; static int again = 0; if (++again > 4000) ok = false; continue; } ok = false; break; }
      int py = by - mk[br].h; hint[cls] = max(hint[cls], py); R[O[oi]] = br; X[O[oi]] = bx + 1; Y[O[oi]] = py + 1; Mask D; raster(c, s, br, .75f + pad, pad + 1, D);
      for (int i = 0; i < D.h; i++) for (int j = 0; j < D.w; j++) if (D.b[size_t(i) * D.n + (j >> 6)] >> (j & 63) & 1) { int q = bx + 1 - (pad + 1) + j, p = py + 1 - (pad + 1) + i; if (q >= 0 && p >= 0 && q < S && p < S) at[size_t(p) * (W + 1) + (q >> 6)] |= 1ull << (q & 63); } }
    if (ok) { FILE* o = fopen(v[2], "wb"); fwrite(&s, 4, 1, o); for (int i = 0; i < n; i++) { int q[3] = {R[i], X[i], Y[i]}; fwrite(q, 4, 3, o); } fclose(o); printf("포장 %d조각 덮음 %.0f%% %.2fmm/텍셀\n", n, 100 * tot * s * s / S / S, 1000 / s); return 0; } }
  puts("포장 실패"); return 1; }
