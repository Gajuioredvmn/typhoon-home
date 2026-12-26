// 光照預先計算：對每個 20 公分的小格，往四面八方射線，算出六個方向各收到多少光（含反彈與漏光）。
// 三層分開存：天光、燈光、夕陽反彈。遊戲中依天氣和停電與否調整各層強度。
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
typedef struct { float x, y, z; } V3;
static int nx, ny, nz, bx, by, bz, cx, cy, cz, npal, nl, NR, IT;
static float ox, oy, oz, vs, qx, qy, qz, cs;
static uint16_t *G; static uint8_t *B; static float *pal;
typedef struct { V3 p; float r; V3 c; V3 n; float spot; } Light; static Light *LT; static V3 sun;
static float *E[3], *Eo[3]; static uint8_t *valid;
#define NT 2
static inline uint32_t rnd(uint32_t *s) { uint32_t x = *s; x ^= x << 13; x ^= x >> 17; x ^= x << 5; return *s = x; }
static inline float rf(uint32_t *s) { return (rnd(s) >> 8) * (1.f / 16777216.f); }
static inline V3 add(V3 a, V3 b, float t) { return (V3){ a.x + b.x * t, a.y + b.y * t, a.z + b.z * t }; }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
// 兩層格子快速走訪；回傳材質（0 = 沒撞到），t 距離（公尺），ax 法向軸
static int trace(V3 o, V3 d, float tmax, float *tout, int *ax) {
  float px = (o.x - ox) / vs, py = (o.y - oy) / vs, pz = (o.z - oz) / vs; tmax /= vs;
  float ix = 1.f / (fabsf(d.x) < 1e-7f ? 1e-7f : d.x), iy = 1.f / (fabsf(d.y) < 1e-7f ? 1e-7f : d.y), iz = 1.f / (fabsf(d.z) < 1e-7f ? 1e-7f : d.z);
  int sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1; float t = 0; int a = 1;
  int x = (int)floorf(px), y = (int)floorf(py), z = (int)floorf(pz);
  float tx = ((x + (sx > 0)) - px) * ix, ty = ((y + (sy > 0)) - py) * iy, tz = ((z + (sz > 0)) - pz) * iz; float dx = fabsf(ix), dy = fabsf(iy), dz = fabsf(iz);
  for (int it = 0; it < 4000; it++) {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return 0;
    if (!B[(x >> 3) + bx * ((y >> 3) + by * (z >> 3))]) {            // 空的大格：一次跳過
      float ex = (((x >> 3) + (sx > 0)) * 8 - px) * ix, ey = (((y >> 3) + (sy > 0)) * 8 - py) * iy, ez = (((z >> 3) + (sz > 0)) * 8 - pz) * iz;
      if (ex < ey && ex < ez) { t = ex; a = 0; } else if (ey < ez) { t = ey; a = 1; } else { t = ez; a = 2; }
      if (t > tmax) return 0; float e = t + 1e-3f; int X = (int)floorf(px + d.x * e), Y = (int)floorf(py + d.y * e), Z = (int)floorf(pz + d.z * e);
      if (a == 0) X = sx > 0 ? ((x >> 3) + 1) * 8 : (x >> 3) * 8 - 1; else if (a == 1) Y = sy > 0 ? ((y >> 3) + 1) * 8 : (y >> 3) * 8 - 1; else Z = sz > 0 ? ((z >> 3) + 1) * 8 : (z >> 3) * 8 - 1;
      x = X; y = Y; z = Z; tx = ((x + (sx > 0)) - px) * ix; ty = ((y + (sy > 0)) - py) * iy; tz = ((z + (sz > 0)) - pz) * iz; continue;
    }
    int m = G[x + (size_t)nx * (y + (size_t)ny * z)]; if (m && t > 0.02f) { *tout = t * vs; *ax = a; return m; }
    if (tx < ty && tx < tz) { t = tx; tx += dx; x += sx; a = 0; } else if (ty < tz) { t = ty; ty += dy; y += sy; a = 1; } else { t = tz; tz += dz; z += sz; a = 2; }
    if (t > tmax) return 0;
  }
  return 0;
}
static inline int cellOf(V3 p) { int a = (int)floorf((p.x - qx) / cs), b = (int)floorf((p.y - qy) / cs), c = (int)floorf((p.z - qz) / cs); if (a < 0) a = 0; if (b < 0) b = 0; if (c < 0) c = 0; if (a >= cx) a = cx - 1; if (b >= cy) b = cy - 1; if (c >= cz) c = cz - 1; return a + cx * (c + cz * b); }
static inline V3 lampAt(const Light *l, V3 p, V3 n, uint32_t *s, float *w) {   // 燈到 p 點的直接光
  V3 q = { l->p.x + (rf(s) * 2 - 1) * l->r, l->p.y + (rf(s) * 2 - 1) * l->r * .3f, l->p.z + (rf(s) * 2 - 1) * l->r }; V3 d = { q.x - p.x, q.y - p.y, q.z - p.z }; float D2 = dot(d, d), D = sqrtf(D2) + 1e-4f; d = (V3){ d.x / D, d.y / D, d.z / D };
  float c = n.x || n.y || n.z ? dot(d, n) : 1; if (c <= 0) { *w = 0; return d; } float f = 1.f / (D2 + .35f); if (l->spot > 0) { float k = -dot(d, l->n); if (k < l->spot) { *w = 0; return d; } f *= (k - l->spot) / (1 - l->spot); }
  float t; int a; if (trace(p, d, D - .12f, &t, &a)) { *w = 0; return d; } *w = f; return d;
}
static int curIt;
static void *work(void *arg) {
  int id = (int)(intptr_t)arg; int N = curIt == IT - 1 ? NR : NR / 4;
  for (int b = 0; b < cy; b++) for (int c = 0; c < cz; c++) { if ((b * cz + c) % NT != id) continue; for (int a = 0; a < cx; a++) {
    size_t q = a + (size_t)cx * (c + (size_t)cz * b); if (!valid[q]) continue; uint32_t s = (uint32_t)(q * 2654435761u) ^ (curIt * 7919u) | 1; for (int k = 0; k < 6; k++) rnd(&s);
    V3 o = { qx + (a + .5f) * cs, qy + (b + .5f) * cs, qz + (c + .5f) * cs }; float e[3][6][3]; memset(e, 0, sizeof e); float ro = rf(&s) * 6.2831853f, jy = rf(&s);
    for (int r = 0; r < N; r++) {
      float y = 1 - 2 * (r + jy) / N, f = ro + r * 2.39996323f, h = sqrtf(fmaxf(0, 1 - y * y)); V3 d = { cosf(f) * h, y, sinf(f) * h }; V3 o2 = { o.x + (rf(&s) - .5f) * cs * .5f, o.y + (rf(&s) - .5f) * cs * .5f, o.z + (rf(&s) - .5f) * cs * .5f };
      float L[3][3] = { { 0 } }; float t; int ax; int m = trace(o2, d, 60, &t, &ax);
      if (!m) { if (d.y > 0) { float k = .72f + .28f * d.y; L[0][0] = L[0][1] = L[0][2] = k; } else { L[0][0] = .11f; L[0][1] = .15f; L[0][2] = .07f; L[2][0] = .12f; L[2][1] = .13f; L[2][2] = .05f; } }
      else {
        const float *A = pal + m * 4; V3 n = { 0, 0, 0 }; int dir; if (ax == 0) { n.x = d.x > 0 ? -1 : 1; dir = n.x > 0 ? 0 : 1; } else if (ax == 1) { n.y = d.y > 0 ? -1 : 1; dir = n.y > 0 ? 2 : 3; } else { n.z = d.z > 0 ? -1 : 1; dir = n.z > 0 ? 4 : 5; }
        V3 p = add(o2, d, t); V3 pc = add(p, n, cs * .5f); size_t cc = cellOf(pc); V3 ps = add(p, n, .01f);
        for (int k = 0; k < 3; k++) for (int w = 0; w < 3; w++) L[k][w] = A[w] * Eo[k][(cc * 6 + dir) * 3 + w];
        // 燈光直射：挑一盞（依強度與距離加權）
        float ws[16], sum = 0; for (int l = 0; l < nl; l++) { V3 g = { LT[l].p.x - p.x, LT[l].p.y - p.y, LT[l].p.z - p.z }; float D2 = dot(g, g); ws[l] = dot(g, n) > 0 && D2 < 400 ? (LT[l].c.x + LT[l].c.y + LT[l].c.z) / (D2 + .35f) : 0; sum += ws[l]; }
        if (sum > 1e-5f) { float u = rf(&s) * sum; int l = 0; while (l < nl - 1 && (u -= ws[l]) > 0) l++; if (ws[l] > 0) { float w; V3 ld = lampAt(LT + l, ps, n, &s, &w); if (w > 0) { float g = w * dot(ld, n) * sum / ws[l] / 3.14159f; L[1][0] += A[0] * LT[l].c.x * g; L[1][1] += A[1] * LT[l].c.y * g; L[1][2] += A[2] * LT[l].c.z * g; } } }
        float ns = dot(n, sun); if (ns > 0) { float tt; int aa; if (!trace(ps, sun, 60, &tt, &aa)) for (int w = 0; w < 3; w++) L[2][w] += A[w] * ns; }
      }
      const float D[6] = { d.x, -d.x, d.y, -d.y, d.z, -d.z }; for (int g = 0; g < 6; g++) if (D[g] > 0) for (int k = 0; k < 3; k++) for (int w = 0; w < 3; w++) e[k][g][w] += L[k][w] * D[g];
    }
    float K = 4.f / N;                                     // ∫ L cosθ dω / π
    // 燈光直射到這格（面光源，柔和影子）
    int S = curIt == IT - 1 ? 28 : 6; for (int l = 0; l < nl; l++) { V3 g = { LT[l].p.x - o.x, LT[l].p.y - o.y, LT[l].p.z - o.z }; if (dot(g, g) > 500) continue; for (int r = 0; r < S; r++) { float w; V3 z0 = { 0, 0, 0 }; V3 o2 = { o.x + (rf(&s) - .5f) * cs * .8f, o.y + (rf(&s) - .5f) * cs * .5f, o.z + (rf(&s) - .5f) * cs * .8f }; V3 d = lampAt(LT + l, o2, z0, &s, &w); if (w <= 0) continue; const float D[6] = { d.x, -d.x, d.y, -d.y, d.z, -d.z }; for (int h = 0; h < 6; h++) if (D[h] > 0) { float k = w * D[h] / S / 3.14159f / K; e[1][h][0] += LT[l].c.x * k; e[1][h][1] += LT[l].c.y * k; e[1][h][2] += LT[l].c.z * k; } } }
    for (int k = 0; k < 3; k++) for (int g = 0; g < 6; g++) for (int w = 0; w < 3; w++) E[k][(q * 6 + g) * 3 + w] = e[k][g][w] * K;
  } }
  return 0;
}
static void smooth(void) {                                  // 去雜訊：只跟同一側的空格子平均，不會隔著牆混到
  size_t n = (size_t)cx * cy * cz; float *T = malloc(n * 72);
  for (int l = 0; l < 3; l++) { for (int b = 0; b < cy; b++) for (int c = 0; c < cz; c++) for (int a = 0; a < cx; a++) { size_t q = a + (size_t)cx * (c + (size_t)cz * b); if (!valid[q]) continue; float w = 0, s[18] = { 0 }; for (int k = -1; k < 2; k++) for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { int A = a + i, Bb = b + k, C = c + j; if (A < 0 || Bb < 0 || C < 0 || A >= cx || Bb >= cy || C >= cz) continue; size_t p = A + (size_t)cx * (C + (size_t)cz * Bb); if (!valid[p]) continue; if (i && !valid[a + i + (size_t)cx * (c + (size_t)cz * b)] && j) continue; float g = (i ? .5f : 1) * (j ? .5f : 1) * (k ? .3f : 1); w += g; for (int h = 0; h < 18; h++) s[h] += E[l][p * 18 + h] * g; } for (int h = 0; h < 18; h++) T[q * 18 + h] = s[h] / w; } for (size_t q = 0; q < n; q++) if (valid[q]) memcpy(E[l] + q * 18, T + q * 18, 72); }
  free(T);
}
static void dilate(void) {                                  // 牆裡面的格子用旁邊較暗的那側補值，避免漏光
  size_t n = (size_t)cx * cy * cz; uint8_t *v = malloc(n), *v2 = malloc(n); memcpy(v, valid, n);
  for (int pass = 0; pass < 4; pass++) { memcpy(v2, v, n); for (int b = 0; b < cy; b++) for (int c = 0; c < cz; c++) for (int a = 0; a < cx; a++) { size_t q = a + (size_t)cx * (c + (size_t)cz * b); if (v[q]) continue; int nb[6][3] = { { 1, 0, 0 }, { -1, 0, 0 }, { 0, 1, 0 }, { 0, -1, 0 }, { 0, 0, 1 }, { 0, 0, -1 } }; int got = 0; float acc[3][18]; for (int k = 0; k < 6; k++) { int A = a + nb[k][0], Bb = b + nb[k][1], C = c + nb[k][2]; if (A < 0 || Bb < 0 || C < 0 || A >= cx || Bb >= cy || C >= cz) continue; size_t p = A + (size_t)cx * (C + (size_t)cz * Bb); if (!v[p]) continue; for (int l = 0; l < 3; l++) for (int w = 0; w < 18; w++) { float x = E[l][p * 18 + w]; acc[l][w] = got ? fminf(acc[l][w], x) : x; } got++; } if (got) { for (int l = 0; l < 3; l++) for (int w = 0; w < 18; w++) E[l][q * 18 + w] = acc[l][w]; v2[q] = 1; } } memcpy(v, v2, n); }
  free(v); free(v2);
}
int main(int argc, char **argv) {
  FILE *f = fopen(argv[1], "rb"); int h[4]; if (!f || fread(h, 4, 4, f) != 4) return 1; nx = h[0]; ny = h[1]; nz = h[2]; npal = h[3]; float g[4]; if (fread(g, 4, 4, f) != 4) return 1; ox = g[0]; oy = g[1]; oz = g[2]; vs = g[3];
  pal = malloc(npal * 16); if (fread(pal, 16, npal, f) != (size_t)npal) return 1; size_t n = (size_t)nx * ny * nz; G = malloc(n * 2); if (fread(G, 2, n, f) != n) return 1; int c[6]; if (fread(c, 4, 6, f) != 6) return 1; cx = c[0]; cy = c[1]; cz = c[2]; nl = c[3]; NR = c[4]; IT = c[5]; float q[7]; if (fread(q, 4, 7, f) != 7) return 1; qx = q[0]; qy = q[1]; qz = q[2]; cs = q[3]; sun = (V3){ q[4], q[5], q[6] }; LT = malloc(sizeof(Light) * nl); if (fread(LT, sizeof(Light), nl, f) != (size_t)nl) return 1; fclose(f);
  bx = (nx + 7) / 8; by = (ny + 7) / 8; bz = (nz + 7) / 8; B = calloc((size_t)bx * by * bz, 1); for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) if (G[x + (size_t)nx * (y + (size_t)ny * z)]) B[(x >> 3) + bx * ((y >> 3) + by * (z >> 3))] = 1;
  size_t N = (size_t)cx * cy * cz; valid = calloc(N, 1); size_t nv = 0;
  for (int b = 0; b < cy; b++) for (int k = 0; k < cz; k++) for (int a = 0; a < cx; a++) { int x = (int)((qx + (a + .5f) * cs - ox) / vs), y = (int)((qy + (b + .5f) * cs - oy) / vs), z = (int)((qz + (k + .5f) * cs - oz) / vs); int free_ = 0, tot = 0; for (int i = -1; i < 1; i++) for (int j = -1; j < 1; j++) for (int l = -1; l < 1; l++) { int X = x + i, Y = y + j, Z = z + l; tot++; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz || !G[X + (size_t)nx * (Y + (size_t)ny * Z)]) free_++; } if (free_ * 2 > tot) { valid[a + (size_t)cx * (k + (size_t)cz * b)] = 1; nv++; } }
  for (int k = 0; k < 3; k++) { E[k] = calloc(N * 18, 4); Eo[k] = calloc(N * 18, 4); }
  for (curIt = 0; curIt < IT; curIt++) { pthread_t th[NT]; for (int i = 0; i < NT; i++) pthread_create(th + i, 0, work, (void *)(intptr_t)i); for (int i = 0; i < NT; i++) pthread_join(th[i], 0); smooth(); dilate(); for (int k = 0; k < 3; k++) memcpy(Eo[k], E[k], N * 72); fprintf(stderr, "round %d/%d done (%zu cells)\n", curIt + 1, IT, nv); }
  f = fopen(argv[2], "wb"); for (int k = 0; k < 3; k++) fwrite(E[k], 4, N * 18, f); fclose(f); return 0;
}
