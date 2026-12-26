// 地形與碰撞：讀預先算好的距離場（每 10 公分一格）。兩隊的地是同一張圖，對面那塊轉 180 度
import * as L from './layout.js';
let C = null, B = null; export let slots = [];
export function setMap(A) { C = A.col; B = A.b; slots = A.slots || []; }
export const local = (x, z) => z > L.MID ? [L.HW - x, 2 * L.MID - z, 1] : [x, z, 0];
function smp(f, x, z, out) {                                 // 雙線性取樣
  const a = (x - C.x0) / C.cell - .5, c = (z - C.z0) / C.cell - .5, i = Math.floor(a), k = Math.floor(c); if (i < 0 || k < 0 || i + 1 >= C.nx || k + 1 >= C.nz) return out;
  const u = a - i, v = c - k, q = i + C.nx * k; return (f[q] * (1 - u) + f[q + 1] * u) * (1 - v) + (f[q + C.nx] * (1 - u) + f[q + C.nx + 1] * u) * v;
}
const field = (f, x, z) => { const [a, c] = local(x, z); return (smp(f, a, c, 50) - 100) / 50; };
export const near = (x, z) => field(B.near, x, z), tall = (x, z) => field(B.tall, x, z);     // 離矮的／高的障礙多遠（公尺，負的是在裡面）
export function groundAt(x, z) { const [a, c] = local(x, z); return smp(B.h, a, c, 0) / 100; }
const push = (f, x, z, r) => { const d = f(x, z); if (d >= r) return null; const e = .08, gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = Math.hypot(gx, gz); return l < 1e-4 ? null : [gx / l * (r - d), gz / l * (r - d)]; };
export const R_LOW = .4, R_TALL = .46;
export function clear(x, z) { return near(x, z) >= R_LOW - .02 && tall(x, z) >= R_TALL - .02; }
// 把人推到不會碰到東西的地方；yaw 有值時（手上有東西）連前面也要留空間
export function settle(x, z, yaw = null) {
  for (let n = 0; n < 4; n++) {
    let m = push(near, x, z, R_LOW); if (m) { x += m[0]; z += m[1]; } m = push(tall, x, z, R_TALL); if (m) { x += m[0]; z += m[1]; }
    if (yaw != null) { m = push(tall, x + Math.sin(yaw) * .42, z + Math.cos(yaw) * .42, .24); if (m) { x += m[0]; z += m[1]; } }
  }
  return [x, z];
}
// 半徑 r 的東西從障礙物旁邊推開
export function fit(x, z, r) { for (let n = 0; n < 3; n++) { const m = push(near, x, z, r); if (!m) break; x += m[0]; z += m[1]; } return [x, z]; }
export const indoors = (x, z) => { const [a, c] = local(x, z); return a > .2 && a < L.HW - .2 && c > .2 && c < L.HD - .2; };
// 站在 (x,z) 面前、離目標最近的空位（工作時走到那裡）
export function standSpot(tx, tz, px, pz) { const dx = px - tx, dz = pz - tz, l = Math.hypot(dx, dz) || 1; for (let r = .3; r < 2.6; r += .04) { const x = tx + dx / l * r, z = tz + dz / l * r; if (clear(x, z)) return [x, z]; } return [px, pz]; }

// 兩點之間有沒有牆（隔間、外牆）：不能隔著牆拿東西
const WALLS = [...L.PARTITIONS]; { const D = w => L.DOORS.filter(d => d.w === w).map(d => d.a).sort((a, b) => a[0] - b[0]), run = (w, e, f) => { let s = 0; for (const [a, b] of D(w)) { if (a > s) WALLS.push(f(s, a)); s = b; } if (s < e) WALLS.push(f(s, e)); }; run('back', L.HW, (a, b) => [a, 0, b, .4]); run('front', L.HW, (a, b) => [a, L.HD - .4, b, L.HD]); run('left', L.HD, (a, b) => [0, a, .4, b]); run('right', L.HD, (a, b) => [L.HW - .4, a, L.HW, b]); }
export function walled(ax, az, bx, bz) {
  const [x0, z0] = local(ax, az), [x1, z1] = local(bx, bz), dx = x1 - x0, dz = z1 - z0;
  for (const w of WALLS) { let a = 0, b = 1; for (const [o, d, lo, hi] of [[x0, dx, w[0] + .06, w[2] - .06], [z0, dz, w[1] + .06, w[3] - .06]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { a = 2; break; } } else { let t = (lo - o) / d, u = (hi - o) / d; if (t > u) [t, u] = [u, t]; a = Math.max(a, t); b = Math.min(b, u); } } if (a <= b && a < .98) return true; } return false;
}
// 去拿 (x,z) 的東西時站哪裡：周圍走得到、中間沒有牆、離自己最近的空地
export function reachSpot(x, z, px, pz) { let b = null, bs = 1e9; for (const r of [.62, .78, .94, 1.1, 1.28]) { for (let i = 0; i < 16; i++) { const a = i * .3927, sx = x + Math.sin(a) * r, sz = z + Math.cos(a) * r; if (!clear(sx, sz) || walled(sx, sz, x, z)) continue; const c = Math.hypot(sx - px, sz - pz) + (walled(px, pz, sx, sz) ? 7 : 0) + r * .5; if (c < bs) { bs = c; b = [sx, sz]; } } if (b && r > .7) break; } return b; }

// ---------- 找路（AI 和地上的箭頭用）：30 公分格的 A*。avoid：要繞開的人 [x, z, 半徑]
const N = { x0: -4.5, z0: -1.4, c: .3, nx: 124, nz: 70 }; let ok = null;
function grid() { if (ok) return ok; ok = new Uint8Array(N.nx * N.nz); for (let k = 0; k < N.nz; k++) for (let i = 0; i < N.nx; i++) { const x = N.x0 + (i + .5) * N.c, z = N.z0 + (k + .5) * N.c; ok[i + N.nx * k] = near(x, z) >= .43 && tall(x, z) >= .5 ? 1 : 0; } return ok; }
export function path(ax, az, bx, bz, avoid = []) {           // 自己家的座標，回傳一串點
  const g = grid(), id = (x, z) => { let i = Math.max(0, Math.min(N.nx - 1, Math.floor((x - N.x0) / N.c))), k = Math.max(0, Math.min(N.nz - 1, Math.floor((z - N.z0) / N.c))); if (!g[i + N.nx * k]) { let b = null, bd = 99; for (let r = 1; r < 5 && !b; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const a = i + p, c = k + q; if (a < 0 || c < 0 || a >= N.nx || c >= N.nz || !g[a + N.nx * c]) continue; const d = p * p + q * q; if (d < bd) { bd = d; b = [a, c]; } } if (b) [i, k] = b; } return i + N.nx * k; };
  const av = avoid.filter(q => Math.hypot(q[0] - bx, q[1] - bz) > q[2] - .1), hit = n => { const x = N.x0 + (n % N.nx + .5) * N.c, z = N.z0 + (Math.floor(n / N.nx) + .5) * N.c; let c = 0; for (const q of av) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < q[2]) c += 3 + 22 * (1 - d / q[2]); } return c; }, s = id(ax, az), t = id(bx, bz), G = new Float32Array(N.nx * N.nz).fill(1e9), from = new Int32Array(N.nx * N.nz).fill(-1), done = new Uint8Array(N.nx * N.nz), open = [], F = new Float32Array(N.nx * N.nz), push = q => { let i = open.length; open.push(q); while (i) { const p = (i - 1) >> 1; if (F[open[p]] <= F[q]) break; open[i] = open[p]; i = p; } open[i] = q; }, pop = () => { const r = open[0], q = open.pop(), n = open.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && F[open[c + 1]] < F[open[c]]) c++; if (F[open[c]] >= F[q]) break; open[i] = open[c]; i = c; } open[i] = q; } return r; }, tx = t % N.nx, tz = Math.floor(t / N.nx); G[s] = 0; push(s);
  while (open.length) { const q = pop(); if (q === t) break; if (done[q]) continue; done[q] = 1; const i = q % N.nx, k = Math.floor(q / N.nx); for (let c = -1; c < 2; c++) for (let a = -1; a < 2; a++) { if (!a && !c) continue; const x = i + a, z = k + c; if (x < 0 || z < 0 || x >= N.nx || z >= N.nz) continue; const n = x + N.nx * z; if (!g[n] || done[n] || (a && c && (!g[i + a + N.nx * k] || !g[i + N.nx * (k + c)]))) continue; const d = G[q] + (a && c ? 1.414 : 1) + (av.length ? hit(n) : 0); if (d < G[n]) { G[n] = d; from[n] = q; F[n] = d + Math.hypot(x - tx, z - tz); push(n); } } }
  if (from[t] < 0 && s !== t) return null; const r = []; for (let q = t; q >= 0; q = from[q]) r.push([N.x0 + (q % N.nx + .5) * N.c, N.z0 + (Math.floor(q / N.nx) + .5) * N.c]); r.reverse();
  // 拉直
  const see = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / .12); for (const q of av) { const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (d * d || 1))); if (Math.hypot(a[0] + (b[0] - a[0]) * u - q[0], a[1] + (b[1] - a[1]) * u - q[1]) < Math.min(q[2], Math.hypot(a[0] - q[0], a[1] - q[1]), Math.hypot(b[0] - q[0], b[1] - q[1])) - .03) return false; } for (let i = 1; i < n; i++) if (near(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < .42 || tall(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < .48) return false; return true; }, o = [r[0]]; let i = 0; while (i < r.length - 1) { let j = Math.min(r.length - 1, i + 40); while (j > i + 1 && !see(r[i], r[j])) j--; o.push(r[j]); i = j; } return o;
}
