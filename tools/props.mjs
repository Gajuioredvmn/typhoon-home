// 家具與擺設（2.5 公分方塊雕刻，正面朝 +z，也就是朝鏡頭）
import { Vox, P, CLS, rng, h3, vnoise } from './vox.mjs';
const V = (w, h, d) => new Vox(w, h, d);
export const wood = (c, ax = 0, j = 3) => P(c, { cls: CLS.WOOD, p: ax, j });
const metal = (c, j = 2) => P(c, { cls: CLS.METAL, j });
const cloth = (c, j = 2) => P(c, { cls: CLS.CLOTH, j });
const glow = (c, e = 8) => P(c, { cls: CLS.LAMP, e, j: 0 });

export const C = {
  w1: wood('#96602f'), w1y: wood('#96602f', 1), w1z: wood('#96602f', 2), w2: wood('#6e4120'), w2y: wood('#6e4120', 1), w2z: wood('#6e4120', 2),
  w3: wood('#c48a48'), w3y: wood('#c48a48', 1), w3z: wood('#c48a48', 2), w4: wood('#e0b277'), w4z: wood('#e0b277', 2), wd: wood('#4a2a16'), wdy: wood('#4a2a16', 1),
  lac: wood('#a3241c'), lacd: wood('#7a1713'), lacz: wood('#a3241c', 2), gold: P('#f0b93a', { cls: CLS.METAL, j: 3 }), goldd: P('#b97d1e', { cls: CLS.METAL, j: 2 }),
  steel: metal('#c4ccd0'), steeld: metal('#87929a'), iron: metal('#3c4348'), chrome: metal('#dfe6ea'),
  white: P('#f2f0e8', { j: 1 }), whited: P('#d5d3c9', { j: 1 }), black: P('#23242a', { j: 2 }), dark: P('#34302f', { j: 2 }), grey: P('#8d8f8c', { j: 2 }),
  mint: P('#86c7ae', { j: 1 }), mintd: P('#5a9d86', { j: 1 }), mintl: P('#a9dcc7', { j: 1 }),
  red: P('#d9352b', { j: 2 }), redd: P('#a3211d', { j: 2 }), redl: P('#f0604c', { j: 1 }), blue: P('#2a6fc0', { j: 2 }), blued: P('#1c4b8c', { j: 2 }), bluel: P('#6fb0e4', { j: 1 }),
  yel: P('#f3bf35', { j: 2 }), yeld: P('#c98e1c', { j: 2 }), org: P('#ee7f2b', { j: 2 }), grn: P('#4fa35c', { j: 2 }), grnd: P('#2f7341', { j: 2 }), pink: P('#ef9fa9', { j: 1 }), pur: P('#8f63b5', { j: 2 }),
  cream: P('#f3e6c4', { j: 1 }), creamd: P('#d8c594', { j: 1 }), brown: P('#7b4a2c', { j: 2 }), terra: P('#c4683c', { j: 3 }), terrad: P('#9c4c2a', { j: 3 }), soil: P('#4b3220', { j: 5 }),
  paper: P('#f7f1df', { j: 1 }), ink: P('#2b2523', { j: 0 }), skin: P('#f0c39c', { cls: CLS.SKIN, j: 1 }), water: P('#7fd0dc', { j: 2 }),
  leafA: P('#3f8f3c', { cls: CLS.LEAF, j: 5 }), leafB: P('#5cae44', { cls: CLS.LEAF, j: 5 }), leafC: P('#2c6b38', { cls: CLS.LEAF, j: 5 }), leafD: P('#8cc653', { cls: CLS.LEAF, j: 4 }), leafE: P('#a8b83c', { cls: CLS.LEAF, j: 4 }),
  mag: P('#e0308c', { cls: CLS.LEAF, j: 5 }), magl: P('#f45fae', { cls: CLS.LEAF, j: 4 }), hib: P('#ee3b32', { cls: CLS.LEAF, j: 4 }),
};
const pick = (r, a) => a[Math.floor(r() * a.length)];

// 葉叢：一片片小葉子（不是雜點）
export function foliage(v, cx, cy, cz, rx, ry, rz, cols, n, seed, big = 0) {
  const r = rng(seed);
  for (let k = 0; k < n; k++) {
    const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), m = 0.72 + r() * 0.3;
    const x = Math.round(cx + Math.cos(a) * s * rx * m), y = Math.round(cy + u * ry * m), z = Math.round(cz + Math.sin(a) * s * rz * m), c = pick(r, cols);
    const L = 1 + Math.floor(r() * (2 + big)), t = Math.floor(r() * 3);
    if (t === 0) v.box(x - L, y, z - 1, x + L + 1, y + 1, z + 1, c); else if (t === 1) v.box(x - 1, y, z - L, x + 1, y + 1, z + L + 1, c); else v.box(x - 1, y - L + 1, z - 1, x + 1, y + 1, z + 1, c);
  }
  return v;
}
const leg = (v, x, z, w, h, c) => v.box(x, 0, z, x + w, h, z + w, c);

// ================= 廚房
export function kitchenCounter(word) {
  const W = 232, v = V(W, 72, 36), body = C.mint, top = P('#dcdfdc', { cls: CLS.METAL, j: 2 });
  v.box(1, 0, 1, W, 3, 29, C.dark); v.box(0, 3, 0, W, 31, 30, body);
  for (let x = 1, i = 0; x < W - 8; x += 23, i++) {
    if (i === 6 || i === 7) continue;                                    // 瓦斯爐下方是抽屜
    v.rbox(x, 5, 28, x + 21, 29, 32, 1, C.mintl); v.box(x + 3, 8, 31, x + 18, 26, 32, C.mint);
    v.box(i % 2 ? x + 2 : x + 17, 21, 32, i % 2 ? x + 4 : x + 19, 26, 33, C.steel);
  }
  for (const y of [5, 14, 23]) { v.rbox(140, y, 28, 184, y + 8, 32, 1, C.mintl); v.box(155, y + 4, 32, 169, y + 5, 33, C.steel); }
  v.box(0, 31, 0, W, 34, 33, top); v.box(0, 34, 0, W, 36, 1, top);
  // 水槽（中心 x=104）與水龍頭
  v.box(88, 26, 6, 120, 34, 27, C.steeld); v.box(90, 27, 8, 118, 35, 25, 0); v.box(103, 27, 16, 106, 28, 19, C.iron);
  v.box(86, 34, 4, 122, 35, 29, C.chrome); v.box(90, 34, 8, 118, 36, 25, 0);
  v.box(103, 35, 3, 106, 45, 6, C.chrome); v.box(103, 44, 5, 106, 46, 14, C.chrome); v.box(103, 42, 12, 106, 44, 14, C.chrome); v.box(99, 36, 3, 101, 38, 6, C.red); v.box(108, 36, 3, 110, 38, 6, C.blue);
  // 瀝水架與碗盤
  for (let x = 66; x < 84; x += 3) v.box(x, 35, 8, x + 1, 42, 24, x % 2 ? C.white : C.bluel);
  v.box(64, 34, 6, 85, 35, 26, C.steeld);
  // 瓦斯爐（中心 x=187，兩口在 176 與 198）
  v.rbox(163, 34, 4, 211, 37, 30, 1, C.black); v.box(163, 34, 29, 211, 37, 31, C.steel);
  for (const x of [176, 198]) {
    v.cyl('y', x, 17, 37, 38, 8, C.iron); v.cyl('y', x, 17, 37, 38, 5, glow('#4aa8ff', 7)); v.cyl('y', x, 17, 37, 38, 3, C.iron);
    for (const [a, b] of [[-8, -1], [4, -1]]) { v.box(x + a, 38, 16, x + a + 4, 39, 18, C.iron); v.box(x - 1, 38, 17 + a, x + 1, 39, 17 + a + 4, C.iron); }
    v.cyl('z', x, 35.5, 31, 33, 2, C.red);
  }
  // 炒菜鍋
  v.cyl('y', 176, 17, 39, 44, 7, C.iron, 11); v.cyl('y', 176, 17, 41, 45, 7, 0, 10); v.cyl('y', 176, 17, 41, 42, 8, (x, y, z) => h3(x, 1, z) < 0.35 ? C.leafB : h3(x, 2, z) < 0.3 ? C.org : C.yeld); v.box(175, 43, 28, 178, 45, 33, C.w2z);
  // 電鍋、砧板、醬油油瓶
  v.cyl('y', 140, 16, 34, 47, 8.5, P('#3f9a55', { j: 1 })); v.cyl('y', 140, 16, 47, 49, 9, C.chrome); v.cyl('y', 140, 16, 49, 51, 2, C.black); v.box(130, 40, 14, 132, 44, 18, C.black); v.box(148, 40, 14, 150, 44, 18, C.black); v.box(137, 36, 24, 143, 40, 25, C.white); v.box(139, 37, 25, 141, 39, 26, C.red);
  
  [[219, C.ink, C.red], [224, C.yeld, C.white], [229, C.redd, C.yel]].forEach(([x, a, b], i) => { v.cyl('y', x, 9 + i * 4, 34, 43 - i, 2.4, a); v.cyl('y', x, 9 + i * 4, 43 - i, 47 - i, 1.2, b); v.box(x - 2, 37, 11 + i * 4, x + 2, 41, 12 + i * 4, C.paper); });
  // 一箱泡麵（左邊，x=30 附近）
  noodleCarton(v, 8, 34, 4, word);
  return v;
}
// 泡麵杯（桌上的和手上拿的同一個樣子）：cx cz 中心，y 底部，k 顏色
export function cupShape(v, cx, cz, y, k = 0, open = false) {
  const a = [C.red, P('#2f8f4a', { j: 2 }), P('#e8891c', { j: 2 })][k], w = C.white, ye = C.yel; v.cyl('y', cx, cz, y, y + 17, 6.8, (p, q) => { const h = q - y; return h < 2 ? w : h === 4 || h === 13 ? ye : h > 2 && h < 15 ? a : w; }, 9.2);
  for (let h = 5; h < 13; h++) for (let p = -4; p <= 4; p++) { let q = 11; while (q > 0 && !v.get(Math.floor(cx) + p, y + h, Math.floor(cz) + q)) q--; if (Math.abs(p) + Math.abs(h - 8.5) * .8 < 5.4) v.set(Math.floor(cx) + p, y + h, Math.floor(cz) + q, h > 6 && h < 11 && (h + (Math.abs(p) & 1)) % 2 === 0 ? C.redd : ye); }
  v.cyl('y', cx, cz, y + 17, y + 19, 9.8, w); if (!open) { v.cyl('y', cx, cz, y + 18, y + 20, 9.3, k === 1 ? P('#9fd36a', { j: 2 }) : C.org); v.box(cx - 5, y + 20, cz - 3, cx + 5, y + 21, cz + 4, ye); v.box(cx - 3, y + 20, cz - 1, cx + 3, y + 21, cz + 2, C.redd); v.box(cx - 2, y + 18, cz + 8, cx + 2, y + 19, cz + 12, w); }
}
function noodleCarton(v, x, y, z, word) {                           // 開著的泡麵箱，正面印大字，杯子露在外面
  const kb = P('#c99a5e', { j: 2 }), kd = P('#a4763f', { j: 2 }), W = 44, D = 24; v.box(x, y, z, x + W, y + 16, z + D, kb); v.box(x + 1, y + 2, z + 1, x + W - 1, y + 17, z + D - 1, 0); v.box(x + 2, y + 1, z + D - 1, x + W - 2, y + 15, z + D, C.red); v.box(x + 2, y + 1, z + D - 1, x + W - 2, y + 2, z + D, C.yel); v.box(x + 2, y + 14, z + D - 1, x + W - 2, y + 15, z + D, C.yel);
  if (word) { word(v, '泡', x + 14, y + 13.5, z + D, C.yel); word(v, '麵', x + 30, y + 13.5, z + D, C.yel); } v.box(x - 5, y + 15, z, x, y + 16, z + D, kd); v.box(x + W, y + 15, z, x + W + 5, y + 16, z + D, kd); cupShape(v, x + 11.5, z + 11.5, y + 4, 0); cupShape(v, x + 32.5, z + 11.5, y + 4, 1);
}
export function rangeHood() { const v = V(50, 26, 22); v.box(4, 8, 0, 46, 26, 12, C.steel); for (let k = 0; k < 8; k++) v.box(2 - k / 4, 8 - k, 0, 48 + k / 4, 9 - k, 12 + k * 1.2, C.steel); v.box(0, 0, 0, 50, 2, 22, C.chrome); v.box(6, 0, 4, 44, 1, 18, C.iron); v.box(14, 0, 8, 20, 1, 12, glow('#fff0c0', 9)); v.box(30, 3, 19, 44, 5, 21, C.dark); return v; }
export function fridge() {
  const v = V(42, 74, 36), a = C.mint; v.rbox(0, 2, 0, 42, 74, 34, 4, a); v.box(3, 0, 3, 39, 2, 30, C.dark); v.box(0, 48, 32, 42, 49, 35, C.mintd); v.rbox(1, 50, 30, 41, 73, 35, 3, C.mintl); v.rbox(1, 3, 30, 41, 47, 35, 3, C.mintl);
  v.box(35, 53, 35, 37, 62, 36, C.chrome); v.box(35, 32, 35, 37, 45, 36, C.chrome);
  v.box(7, 60, 35, 15, 69, 36, C.paper); v.box(8, 66, 35, 14, 67, 36, C.ink); v.box(8, 63, 35, 12, 64, 36, C.ink); v.box(10, 69, 35, 12, 70, 36, C.red); v.box(19, 58, 35, 26, 65, 36, C.yel); v.box(21, 64, 35, 23, 66, 36, C.blue); v.box(6, 34, 35, 10, 38, 36, C.org); v.box(13, 38, 35, 17, 41, 36, C.pur); v.box(20, 30, 35, 28, 40, 36, C.white); v.box(21, 34, 35, 27, 39, 36, C.bluel); v.box(22, 31, 35, 26, 34, 36, C.grn); v.box(23, 40, 35, 25, 41, 36, C.red);
  v.rbox(4, 72, 4, 24, 74, 26, 1, C.mintd); return v;
}
export function gasTank() { const v = V(16, 48, 16); v.cyl('y', 8, 8, 0, 3, 7.5, C.iron); v.cyl('y', 8, 8, 3, 33, 8, P('#9aa4a8', { j: 2 })); v.cyl('y', 8, 8, 33, 37, 7, P('#9aa4a8', { j: 2 }), 4); v.cyl('y', 8, 8, 14, 17, 8.2, C.red); for (let a = 0; a < 12; a++) if (a % 6 > 0) v.box(8 + Math.cos(a / 12 * 6.28) * 6 - 1, 36, 8 + Math.sin(a / 12 * 6.28) * 6 - 1, 8 + Math.cos(a / 12 * 6.28) * 6 + 1, 43, 8 + Math.sin(a / 12 * 6.28) * 6 + 1, C.iron); v.box(6, 37, 6, 10, 42, 10, C.goldd); v.box(4, 42, 7, 12, 44, 9, C.red); return v; }
export function kitchenIsland() {
  const W = 96, D = 46, v = V(W, 60, D);
  v.box(3, 0, 3, W - 3, 3, D - 3, C.dark); v.box(2, 3, 2, W - 2, 30, D - 2, C.w3y);
  for (const x of [4, 50]) { v.box(x, 7, D - 12, x + 42, 27, D - 1, 0); v.box(x, 16, D - 12, x + 42, 17, D - 2, C.w3); v.box(x, 7, D - 13, x + 42, 27, D - 12, C.w2); }
  // 層架上的鍋子與米袋
  v.cyl('y', 14, D - 7, 7, 13, 5, C.red); v.cyl('y', 14, D - 7, 13, 14, 5.4, C.chrome); v.cyl('y', 32, D - 7, 7, 14, 5, C.steel); v.cyl('y', 32, D - 7, 14, 15, 1.5, C.black); v.cyl('y', 16, D - 7, 17, 22, 4.5, C.blue); v.cyl('y', 36, D - 7, 17, 21, 4, C.white);
  v.rbox(54, 7, D - 11, 74, 16, D - 3, 3, cloth('#efe6cf')); v.box(59, 9, D - 4, 69, 14, D - 2, C.red); v.rbox(78, 7, D - 10, 90, 15, D - 3, 1, C.yel); v.cyl('y', 60, D - 7, 17, 24, 3.6, P('#c98b3e', { j: 3 })); v.cyl('y', 70, D - 7, 17, 24, 3.6, C.redd); v.cyl('y', 80, D - 7, 17, 24, 3.6, C.leafA);
  v.rbox(0, 30, 0, W, 34, D, 1, C.w4);
  // 水果籃：香蕉、鳳梨、芒果
  v.cyl('y', 20, 20, 34, 40, 9, wood('#b5793c', 0, 5), 12); v.cyl('y', 20, 20, 36, 41, 8, 0, 11); v.ell(16, 42, 17, 5, 4.5, 5, C.org); v.ell(24, 42, 23, 5, 4.5, 5, C.redl); v.ell(16, 42, 25, 4.5, 4, 4.5, C.leafE);
  for (let k = 0; k < 3; k++) v.cap(22 + k * 2, 42, 11 + k, 28 + k, 46, 16 + k * 2, 1.8, C.yel);
  v.ell(40, 40, 26, 5, 7, 5, (x, y, z) => (x + y + z) % 3 ? P('#d99a2b', { j: 4 }) : P('#a8671c', { j: 3 })); for (let k = 0; k < 9; k++) { const a = k * 2.4; v.line(40, 46, 26, 40 + Math.cos(a) * 4, 53 + k % 3, 26 + Math.sin(a) * 4, k % 2 ? C.leafA : C.leafB); }
  // 高麗菜、紅蘿蔔、菜刀
  v.rbox(56, 34, 8, 84, 36, 32, 1, C.w3z); v.ell(65, 41, 19, 7, 6, 7, (x, y, z) => vnoise(x / 3, y / 3, z / 3) > 0.55 ? C.leafD : P('#cfe59b', { cls: CLS.LEAF, j: 2 })); v.cap(74, 37.5, 14, 82, 37.5, 18, 1.6, C.org, 1); v.cap(74, 37.5, 19, 82, 37.5, 22, 1.6, C.org, 1); v.box(72, 37, 13, 74, 39, 15, C.leafB); v.box(72, 37, 18, 74, 39, 20, C.leafB); v.box(75, 36, 26, 85, 37, 29, C.chrome); v.box(70, 36, 26, 75, 37, 28, C.wd);
  return v;
}
export function wallShelf(w = 46, seed = 1) { const v = V(w, 18, 11), r = rng(seed), cs = [C.red, C.yel, C.leafA, C.white, C.org, C.blue, C.brown]; v.box(0, 0, 0, w, 2, 11, C.w2); for (let x = 3; x < w - 5;) { const R = 2 + Math.floor(r() * 2), h = 6 + Math.floor(r() * 7), c = pick(r, cs); v.cyl('y', x + R, 5, 2, 2 + h, R + .4, c); v.cyl('y', x + R, 5, 2 + h, 4 + h, R, C.steeld); v.box(x + 1, 4, 5 + R - .5, x + R * 2, 7, 6 + R, C.paper); x += R * 2 + 2; } return v; }

// ================= 餐廳
export function roundTable() {
  const R = 44, v = V(90, 54, 90), c = 45;
  v.cyl('y', c, c, 0, 3, 18, C.w2, 14); v.cyl('y', c, c, 3, 27, 5, C.w2y); v.cyl('y', c, c, 23, 27, 6, C.w2, 14);
  v.cyl('y', c, c, 27, 30, R, C.w1); v.cyl('y', c, c, 27, 30, R, (x, y, z) => Math.hypot(x + .5 - c, z + .5 - c) > R - 2.5 ? C.chrome : undefined); v.cyl('y', c, c, 29, 30, R - 2.5, wood('#b4603a', 0, 4));
  // 玻璃轉盤
  v.cyl('y', c, c, 30, 31, 22, C.steeld); v.cyl('y', c, c, 31, 32, 24, P('#bfe0dc', { j: 1 }));
  // 菜：魚、青菜、紅燒肉、湯鍋
  const plate = (x, z, r, f) => { v.cyl('y', x, z, 32, 33, r, C.white); v.cyl('y', x, z, 33, 34, r + .6, C.white); v.cyl('y', x, z, 33, 34, r - .8, f); };
  plate(34, 34, 8, C.bluel); v.cap(29, 35, 34, 38, 35, 34, 2.4, P('#c9713d', { j: 4 }), 1); v.box(37, 34, 32, 41, 37, 36, P('#b0562c', { j: 4 })); v.set(30, 36, 35, C.ink); v.box(31, 36, 33, 37, 37, 35, C.leafD);
  plate(56, 33, 7, C.leafA); foliage(v, 56, 35, 33, 5, 2, 5, [C.leafB, C.leafA, C.leafD], 26, 5);
  plate(57, 56, 7, C.redd); for (let k = 0; k < 9; k++) v.box(53 + (k % 3) * 3, 34, 52 + Math.floor(k / 3) * 3, 55 + (k % 3) * 3, 36 + (k & 1), 54 + Math.floor(k / 3) * 3, k % 3 ? P('#8e3d1f', { j: 4 }) : P('#e2b48a', { j: 3 }));
  v.cyl('y', 36, 56, 32, 38, 7, C.steel); v.cyl('y', 36, 56, 37, 38, 6, P('#e8c77a', { j: 4 })); v.box(27, 36, 55, 29, 38, 58, C.black); v.box(43, 36, 55, 45, 38, 58, C.black); v.box(34, 38, 54, 37, 39, 57, C.white); v.box(37, 38, 57, 39, 39, 59, C.leafB);
  // 碗筷
  for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3 + .52, x = c + Math.cos(t) * 34, z = c + Math.sin(t) * 34; if (a === 3) continue; v.cyl('y', x, z, 30, 34, 2.6, a % 2 ? C.white : C.bluel, 4.2); v.cyl('y', x, z, 33, 34, 3.2, C.paper); const q = t + .28; v.line(c + Math.cos(q) * 30, 30, c + Math.sin(q) * 30, c + Math.cos(q) * 39, 30, c + Math.sin(q) * 39, C.redd); }
  return v;
}
export function stool(c = C.red, d = C.redd) { const v = V(16, 19, 16); for (const [x, z] of [[1, 1], [12, 1], [1, 12], [12, 12]]) for (let y = 0; y < 16; y++) { const o = Math.floor((15 - y) / 8); v.box(x + (x < 8 ? 1 - o : o - 1), y, z + (z < 8 ? 1 - o : o - 1), x + 3 + (x < 8 ? 1 - o : o - 1), y + 1, z + 3 + (z < 8 ? 1 - o : o - 1), d); } v.box(3, 7, 2, 13, 9, 3, c); v.box(3, 7, 13, 13, 9, 14, c); v.box(2, 7, 3, 3, 9, 13, c); v.box(13, 7, 3, 14, 9, 13, c); v.rbox(1, 14, 1, 15, 19, 15, 2, c); v.box(6, 18, 7, 10, 19, 9, d); return v; }
export function bowlCabinet() {
  const v = V(62, 70, 22); v.box(0, 3, 0, 62, 66, 20, C.w1y); for (const x of [0, 57]) for (const z of [0, 15]) leg(v, x, z, 5, 4, C.w2y); v.rbox(-1, 65, 0, 63, 69, 22, 1, C.w2);
  for (const x of [3, 32]) { v.box(x, 32, 18, x + 27, 63, 21, C.w3y); v.box(x + 3, 35, 14, x + 24, 60, 21, 0); v.box(x + 3, 47, 6, x + 24, 48, 19, C.w3); v.box(x + 3, 35, 5, x + 24, 60, 6, C.w2);
    for (let k = 0; k < 3; k++) { v.cyl('y', x + 7 + k * 7, 12, 35, 41 + (k % 2) * 2, 3, k % 2 ? C.bluel : C.white, 3.6); v.cyl('y', x + 7 + k * 7, 12, 48, 52 + k, 2.6, k % 2 ? C.white : C.red, 3.2); }
    for (let q = x + 6; q < x + 24; q += 6) v.box(q, 35, 19, q + 1, 60, 20, P('#5a9d86', { j: 1 })); for (let q = 39; q < 60; q += 6) v.box(x + 3, q, 19, x + 24, q + 1, 20, P('#5a9d86', { j: 1 }));
    v.box(x, 7, 18, x + 27, 28, 21, C.w3y); v.box(x + 3, 10, 20, x + 24, 25, 21, C.w1y); v.box(x === 3 ? x + 24 : x + 1, 17, 21, x === 3 ? x + 26 : x + 3, 20, 22, C.goldd); v.box(x === 3 ? x + 24 : x + 1, 46, 21, x === 3 ? x + 26 : x + 3, 49, 22, C.goldd); }
  return v;
}
export function dispenser() { const v = V(18, 58, 18); v.rbox(0, 0, 0, 18, 38, 17, 2, C.white); v.box(3, 18, 15, 15, 30, 18, C.dark); v.box(4, 26, 16, 7, 29, 18, C.red); v.box(11, 26, 16, 14, 29, 18, C.blue); v.box(4, 18, 14, 14, 19, 18, C.steeld); v.cyl('y', 9, 8.5, 38, 41, 3, C.bluel); v.cyl('y', 9, 8.5, 41, 56, 7.4, C.bluel); v.cyl('y', 9, 8.5, 46, 48, 7.8, P('#4d92d0', { j: 1 })); v.cyl('y', 9, 8.5, 56, 58, 5, C.blue); return v; }
export function floorFan() { const v = V(30, 58, 16), c = P('#3f9a8f', { j: 1 }); v.cyl('y', 15, 8, 0, 3, 8, c, 7); v.cyl('y', 15, 8, 3, 34, 1.6, C.chrome); v.box(11, 32, 3, 19, 42, 10, c); for (let a = 0; a < 64; a++) { const t = a / 64 * 6.283; v.set(Math.round(14.5 + Math.cos(t) * 14), Math.round(42 + Math.sin(t) * 14), 11, C.chrome); v.set(Math.round(14.5 + Math.cos(t) * 13), Math.round(42 + Math.sin(t) * 13), 11, C.steeld); v.set(Math.round(14.5 + Math.cos(t) * 8), Math.round(42 + Math.sin(t) * 8), 13, C.chrome); } for (let k = 0; k < 3; k++) { const t = k * 2.094 + .5; v.ell(15 + Math.cos(t) * 6.5, 42 + Math.sin(t) * 6.5, 11, 5, 5, 1, P('#7fd3c6', { j: 1 })); } v.cyl('z', 15, 42, 9, 14, 2.5, c); return v; }
export function wallClock() { const v = V(20, 20, 3); v.cyl('z', 10, 10, 0, 2, 10, C.w2); v.cyl('z', 10, 10, 1, 3, 8.4, C.paper); for (let k = 0; k < 12; k++) v.set(Math.round(9.5 + Math.cos(k * .5236) * 7), Math.round(9.5 + Math.sin(k * .5236) * 7), 2, C.redd); v.box(9, 10, 2, 11, 15, 3, C.ink); v.box(10, 9, 2, 14, 11, 3, C.ink); return v; }
export function calendar() { const v = V(16, 26, 2); v.box(0, 0, 0, 16, 26, 1, C.paper); v.box(0, 20, 0, 16, 26, 2, C.red); v.box(1, 21, 1, 15, 22, 2, C.gold); v.art(['XX..XXX', '.X..X..', '.X..XXX', '.X....X', 'XXX.XXX'], { X: C.redd }, 4, 15, 1); v.box(3, 4, 1, 13, 5, 2, C.ink); v.box(5, 7, 1, 11, 8, 2, C.ink); return v; }
export function photoFrame(w = 22, h = 16, seed = 0) { const v = V(w, h, 2); v.box(0, 0, 0, w, h, 2, C.goldd); v.box(2, 2, 1, w - 2, h - 2, 2, seed % 2 ? P('#7fa8b8') : P('#c9b48a')); for (let k = 0; k < 3; k++) { const x = 4 + k * Math.floor((w - 8) / 3); v.box(x, 2, 1, x + 4, 6, 2, [C.red, C.blued, C.pur][(k + seed) % 3]); v.box(x, 6, 1, x + 4, 9, 2, C.skin); v.box(x, 9, 1, x + 4, 11, 2, C.ink); } return v; }

// ================= 浴室
export function bathtub() { const v = V(78, 24, 38); v.rbox(0, 0, 0, 78, 22, 38, 5, C.white); v.rbox(4, 6, 4, 74, 30, 34, 6, 0); v.rbox(4, 6, 4, 74, 15, 34, 4, C.water); v.box(68, 20, 16, 72, 24, 22, C.chrome); v.box(64, 22, 18, 70, 24, 20, C.chrome); const x = 26, z = 18; v.ell(x, 17, z, 4, 3, 3.4, C.yel); v.ell(x + 3, 20.5, z, 2.4, 2.4, 2.4, C.yel); v.box(x + 5, 20, z - 1, x + 7, 21, z + 1, C.org); v.set(x + 4, 21, z + 1, C.ink); for (let k = 0; k < 14; k++) v.box(40 + h3(k, 1, 1) * 24, 15, 8 + h3(k, 2, 1) * 20, 43 + h3(k, 1, 1) * 24, 16, 11 + h3(k, 2, 1) * 20, C.white); return v; }
export function toilet() { const v = V(20, 34, 30); v.rbox(1, 14, 0, 19, 32, 8, 2, C.white); v.rbox(0, 31, 0, 20, 34, 9, 1, C.whited); v.box(8, 33, 3, 12, 34, 6, C.chrome); v.rbox(4, 0, 6, 16, 12, 24, 3, C.white); v.ell(10, 14, 18, 9.5, 5, 11, C.white); v.ell(10, 17, 18, 9.8, 2, 11.2, C.whited); v.ell(10, 17.6, 18, 6.6, 3, 8, P('#cfe9ec', { j: 1 })); return v; }
export function bathSink() { const v = V(24, 40, 20); v.box(8, 0, 4, 16, 26, 12, C.white); v.rbox(0, 25, 0, 24, 33, 19, 3, C.white); v.rbox(3, 28, 5, 21, 36, 16, 3, 0); v.rbox(3, 28, 5, 21, 30, 16, 1, P('#d7ecee', { j: 1 })); v.box(11, 33, 1, 13, 38, 3, C.chrome); v.box(11, 37, 1, 13, 39, 8, C.chrome); v.cyl('y', 4, 4, 33, 38, 1.8, C.bluel); v.box(3, 38, 4, 4, 42, 5, C.red); v.box(5, 38, 3, 6, 41, 4, C.grn); return v; }
export function washer() { const v = V(28, 42, 28); v.rbox(0, 0, 0, 28, 38, 27, 2, C.white); v.box(0, 33, 24, 28, 38, 28, C.bluel); for (const x of [4, 10]) v.cyl('z', x + 1, 35.5, 27, 28, 1.6, C.white); v.box(17, 34, 27, 25, 37, 28, C.dark); v.cyl('z', 14, 17, 26, 28, 9.5, C.steeld); v.cyl('z', 14, 17, 27, 28, 7.5, P('#5c7f94', { j: 1 })); v.box(10, 13, 27, 17, 16, 28, C.redl); v.box(13, 18, 27, 19, 21, 28, C.yel); v.rbox(3, 38, 4, 22, 43, 20, 2, cloth('#7fb7d9')); v.rbox(6, 40, 6, 18, 42, 16, 1, cloth('#f2f0e8')); return v; }
export function bucket(c = C.blue, d = C.blued) { const v = V(16, 18, 16); v.cyl('y', 8, 8, 0, 14, 5.6, c, 7.4); v.cyl('y', 8, 8, 2, 15, 4.8, 0, 6.4); v.cyl('y', 8, 8, 2, 9, 4.8, C.water, 5.8); v.cyl('y', 8, 8, 12, 14, 7.8, d, 7.8); v.cyl('y', 8, 8, 9, 15, 6.2, 0, 6.4); return v; }
export function mop() { const v = V(10, 52, 10); for (let k = 0; k < 14; k++) v.cap(5, 7, 5, 5 + Math.cos(k * 1.7) * 4, 1, 5 + Math.sin(k * 1.7) * 4, .8, k % 2 ? C.white : C.whited); v.box(3, 6, 3, 7, 9, 7, C.blue); v.box(4, 9, 4, 6, 52, 6, C.w3y); return v; }

// ================= 小孩房
export function kidsBed() {
  const v = V(66, 40, 76), a = P('#3f7fc4', { cls: CLS.CLOTH, j: 2 }); v.rbox(0, 6, 0, 66, 40, 4, 2, C.w4); v.rbox(0, 6, 71, 66, 24, 75, 2, C.w4); for (const x of [0, 61]) for (const z of [0, 70]) leg(v, x, z, 5, 8, C.w4); v.box(1, 6, 3, 65, 13, 72, C.w4); v.rbox(2, 12, 4, 64, 20, 71, 2, C.white);
  v.rbox(1, 16, 26, 65, 23, 72, 2, (x, y, z) => { const i = Math.floor(x / 9), k = Math.floor(z / 9), fx = x % 9, fz = z % 9; if ((i + k) % 2 && ((fx === 4 && fz > 1 && fz < 7) || (fz === 4 && fx > 1 && fx < 7) || (fx > 2 && fx < 6 && fz > 2 && fz < 6))) return C.yel; return a; }); v.box(1, 20, 24, 65, 24, 30, cloth('#dfeefb'));
  v.rbox(8, 19, 7, 34, 26, 20, 3, cloth('#fbf5e6')); v.rbox(38, 19, 8, 58, 25, 19, 3, cloth('#ffd98a'));
  // 恐龍布偶
  v.ell(48, 27, 40, 5, 4.5, 6, C.grn); v.ell(48, 33, 45, 3.4, 3.4, 4, C.grn); v.cap(48, 26, 35, 48, 25, 28, 2.6, C.grn, 1); for (let k = 0; k < 4; k++) v.box(47, 31 - k, 41 - k * 4, 49, 34 - k, 43 - k * 4, C.yel); v.set(46, 34, 48, C.ink); v.set(50, 34, 48, C.ink); return v;
}
export function kidsDesk() { const v = V(74, 56, 28); v.rbox(0, 27, 0, 74, 30, 28, 1, C.w4); for (const [x, z] of [[1, 1], [69, 1], [1, 23], [69, 23]]) leg(v, x, z, 4, 27, C.w3y); v.box(48, 9, 2, 72, 27, 26, C.w4z); for (const y of [10, 18]) { v.box(50, y, 26, 70, y + 7, 27, C.w3); v.box(58, y + 3, 27, 62, y + 4, 28, C.red); } const bk = [C.red, C.blue, C.yel, C.grn, C.pur, C.org]; for (let k = 0; k < 9; k++) v.box(4 + k * 2.4, 30, 3, 6.4 + k * 2.4, 38 + h3(k, 3, 1) * 5, 11, bk[k % 6]); v.rbox(32, 30, 10, 48, 31, 22, 0, C.paper); v.box(34, 31, 12, 40, 32, 13, C.blue); v.box(42, 31, 14, 43, 32, 20, C.red); v.box(36, 31, 16, 41, 32, 19, C.yel); v.cyl('y', 62, 9, 30, 32, 4, C.red); v.line(62, 32, 9, 60, 42, 7, C.steeld); v.line(60, 42, 7, 56, 48, 12, C.steeld); v.cyl('y', 55, 13, 44, 49, 5, C.red, 2.5); v.cyl('y', 55, 13, 44, 45, 3.6, glow('#ffe9a8', 10)); return v; }
export function kidsChair() { const v = V(20, 34, 20); for (const [x, z] of [[2, 2], [15, 2], [2, 15], [15, 15]]) leg(v, x, z, 3, 16, C.steeld); v.rbox(1, 15, 1, 19, 19, 19, 2, C.blue); v.rbox(1, 20, 1, 19, 33, 4, 2, C.blue); return v; }
export function toyShelf() { const v = V(88, 44, 18), r = rng(77), cs = [C.red, C.blue, C.yel, C.grn, C.org, C.pur, C.pink]; v.box(0, 0, 0, 88, 38, 16, C.w4y || C.w4); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = 2 + i * 21.5, y = 3 + j * 18; v.box(x, y, 3, x + 19.5, y + 15, 17, 0); v.box(x, y, 3, x + 19.5, y + 15, 4, C.w3); if ((i + j) % 2) { v.rbox(x + 1, y, 5, x + 18, y + 10, 17, 1, cs[(i * 2 + j) % 7]); v.box(x + 7, y + 5, 16, x + 12, y + 7, 18, C.white); } else for (let k = 0; k < 5; k++) { const s = 3 + Math.floor(r() * 3), bx = x + 1 + r() * 13, bz = 6 + r() * 6; v.rbox(bx, y, bz, bx + s, y + s + r() * 4, bz + s, 0, pick(r, cs)); } } v.rbox(0, 37, 0, 88, 40, 18, 0, C.w4); v.ell(14, 45, 9, 5, 5, 5, (x, y) => y > 46 ? C.red : y > 44 ? C.white : C.blue); return v; }
export function teddy() { const v = V(26, 34, 24), b = P('#b9793f', { cls: CLS.CLOTH, j: 3 }), l = P('#e6bd86', { cls: CLS.CLOTH, j: 2 }); v.ell(13, 9, 11, 8, 9, 7.5, b); v.ell(13, 9, 14, 5.5, 6, 5.5, l); v.ell(13, 22, 11, 8, 7.5, 7, b); v.ell(6, 28, 11, 3.2, 3.2, 2, b); v.ell(20, 28, 11, 3.2, 3.2, 2, b); v.ell(13, 20, 17, 3.6, 2.8, 2.6, l); v.box(12, 20, 19, 14, 22, 20, C.ink); v.box(9, 23, 17, 11, 25, 18, C.ink); v.box(15, 23, 17, 17, 25, 18, C.ink); v.cap(6, 13, 12, 2, 8, 16, 2.8, b); v.cap(20, 13, 12, 24, 8, 16, 2.8, b); v.cap(8, 3, 13, 5, 3, 21, 3, b); v.cap(18, 3, 13, 21, 3, 21, 3, b); v.box(8, 15, 16, 18, 17, 19, C.red); return v; }
export function ball() { const v = V(16, 16, 16); v.ell(8, 8, 8, 8, 8, 8, (x, y, z) => { const a = Math.atan2(z - 8, x - 8); return y > 13 || y < 2 ? C.white : [C.red, C.yel, C.blue][Math.floor((a + 3.1416) / 2.0944) % 3]; }); return v; }
export function trainTrack() { const v = V(74, 14, 62), cx = 37, cz = 31; for (let a = 0; a < 600; a++) { const t = a / 600 * 6.2832; for (const q of [23, 28]) v.set(Math.round(cx + Math.cos(t) * (q + 6)), 1, Math.round(cz + Math.sin(t) * q), C.steeld); if (a % 15 === 0) for (let q = 21; q < 30.5; q += .5) v.set(Math.round(cx + Math.cos(t) * (q + 6)), 0, Math.round(cz + Math.sin(t) * q), C.w2); } const car = (x, z, c, eng) => { v.rbox(x, 3, z, x + 13, 9, z + 8, 1, c); v.box(x + 1, 2, z - .5, x + 5, 4, z + 8.5, C.ink); v.box(x + 8, 2, z - .5, x + 12, 4, z + 8.5, C.ink); if (eng) { v.box(x + 1, 9, z + 1, x + 6, 13, z + 7, c); v.box(x + 2, 10, z + 7, x + 5, 12, z + 8, C.bluel); v.cyl('y', x + 10, z + 4, 9, 13, 1.5, C.ink); } else v.box(x + 2, 9, z + 2, x + 11, 10 + (x % 3), z + 6, C.yel); }; car(15, 50, C.red, 1); car(30, 52, C.blue); car(45, 50, C.grn); v.rbox(28, 0, 22, 46, 12, 36, 1, C.w4); v.box(26, 12, 20, 48, 14, 38, C.red); v.box(34, 0, 35, 40, 8, 37, C.wd); return v; }
export function puzzleMat() { const v = V(112, 2, 112), cs = [P('#ee6b5b', { j: 1 }), P('#f6c74a', { j: 1 }), P('#5aaee0', { j: 1 }), P('#6cc07a', { j: 1 })]; v.box(0, 0, 0, 112, 1, 112, (x, y, z) => { const i = Math.floor(x / 28), k = Math.floor(z / 28); let a = i, b = k; const fx = x % 28, fz = z % 28; if (fx < 3 && i > 0 && (fz % 14) > 3 && (fz % 14) < 10) a--; if (fz < 3 && k > 0 && (fx % 14) > 3 && (fx % 14) < 10) b--; return cs[(a + b * 2 + (b >> 1)) % 4]; }); return v; }
export function schoolBag() { const v = V(20, 22, 14); v.rbox(0, 0, 0, 20, 20, 10, 3, C.yel); v.rbox(2, 2, 9, 18, 11, 13, 2, C.yeld); v.box(8, 10, 12, 12, 13, 14, C.chrome); v.box(6, 20, 4, 14, 22, 6, C.brown); return v; }

// ================= 阿嬤房
export function grannyBed() {
  const v = V(76, 42, 74), q = P('#c7434d', { cls: CLS.CLOTH, j: 2 }); v.rbox(0, 5, 0, 76, 42, 4, 1, C.lacd); for (let x = 6; x < 70; x += 8) v.box(x, 24, 3, x + 4, 36, 5, C.lac); v.box(2, 38, 3, 74, 40, 5, C.gold); v.box(0, 5, 0, 76, 14, 73, C.lacd); for (const x of [0, 71]) for (const z of [0, 68]) leg(v, x, z, 5, 6, C.lacd); v.rbox(0, 5, 69, 76, 22, 73, 1, C.lac);
  v.rbox(2, 13, 4, 74, 19, 70, 2, C.cream);
  v.rbox(1, 15, 28, 75, 23, 71, 3, (x, y, z) => { const i = Math.floor(x / 13), k = Math.floor(z / 13), fx = x % 13 - 6, fz = z % 13 - 6, d = Math.hypot(fx, fz); if ((i + k) % 2 === 0) { if (d < 1.6) return C.yel; if (d < 4.6 && Math.abs(Math.sin(Math.atan2(fz, fx) * 2.5)) > .35) return C.pink; } else if (d < 2 && fx !== 0) return C.leafB; return q; }); v.box(1, 21, 26, 75, 24, 32, cloth('#f6e9d2'));
  v.rbox(10, 18, 7, 38, 25, 21, 3, cloth('#f3e3c0')); v.rbox(42, 18, 7, 68, 25, 21, 3, cloth('#f3e3c0')); v.box(12, 24, 12, 36, 26, 14, C.leafA); return v;
}
export function dresser() { const v = V(66, 72, 24); v.box(0, 3, 0, 66, 30, 22, C.w1); v.box(0, 0, 1, 66, 3, 20, C.wd); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { v.rbox(2 + i * 21, 5 + j * 12, 20, 21 + i * 21, 16 + j * 12, 23, 0, C.w3); v.box(10 + i * 21, 10 + j * 12, 23, 14 + i * 21, 11 + j * 12, 24, C.gold); } v.rbox(-1, 30, 0, 67, 33, 23, 1, C.w2); // 收音機、保溫瓶、照片、藥罐
  v.rbox(6, 33, 5, 30, 46, 14, 2, wood('#a9552e')); v.box(8, 35, 13, 18, 44, 15, P('#d9c08a', { cls: CLS.CLOTH, j: 2 })); v.cyl('z', 25, 41, 13, 15, 2.6, C.cream); v.box(21, 35, 14, 28, 37, 15, C.dark); v.line(28, 46, 8, 34, 60, 8, C.chrome); v.cyl('y', 40, 10, 33, 48, 4.4, P('#d9534a', { j: 1 })); v.cyl('y', 40, 10, 40, 42, 4.7, C.white); v.cyl('y', 40, 10, 48, 51, 3.2, C.white); v.box(44, 38, 9, 47, 45, 11, C.white); v.stamp(photoFrame(16, 14, 1), 48, 33, 4); for (let k = 0; k < 3; k++) { v.cyl('y', 52 + k * 5, 17, 33, 38, 1.8, [C.org, C.white, C.brown][k]); v.cyl('y', 52 + k * 5, 17, 38, 39, 2, C.white); } return v; }
export function rockingChair() { const v = V(32, 46, 40); for (const x of [2, 27]) { for (let k = 0; k < 40; k++) v.box(x, Math.round(((k - 20) / 20) ** 2 * 4), k, x + 3, Math.round(((k - 20) / 20) ** 2 * 4) + 2, k + 1, C.w2z); v.box(x, 2, 8, x + 3, 25, 11, C.w2y); v.box(x, 2, 28, x + 3, 25, 31, C.w2y); v.rbox(x - 1, 24, 6, x + 4, 27, 34, 1, C.w1z); } v.rbox(3, 14, 7, 29, 17, 33, 1, P('#d9ad66', { cls: CLS.CLOTH, j: 4 })); for (let y = 16; y < 46; y++) { const z = 9 - Math.floor((y - 16) / 5); v.box(3, y, z, 29, y + 1, z + 2, y > 42 || y < 19 ? C.w2 : (Math.floor(y / 2)) % 2 ? P('#d9ad66', { cls: CLS.CLOTH, j: 4 }) : P('#c4934a', { cls: CLS.CLOTH, j: 4 })); v.box(2, y, z, 4, y + 1, z + 2, C.w2y); v.box(28, y, z, 30, y + 1, z + 2, C.w2y); } v.rbox(6, 17, 9, 26, 20, 30, 2, cloth('#7d9fc9')); return v; }
export function sewingMachine() { const v = V(50, 46, 24); for (const x of [3, 43]) { v.box(x, 0, 3, x + 4, 2, 21, C.iron); for (let k = 0; k < 24; k++) { v.set(x + 1, 2 + k, 4 + Math.floor(k * .32), C.iron); v.set(x + 2, 2 + k, 4 + Math.floor(k * .32), C.iron); v.set(x + 1, 2 + k, 19 - Math.floor(k * .32), C.iron); v.set(x + 2, 2 + k, 19 - Math.floor(k * .32), C.iron); } } v.box(6, 5, 8, 44, 6, 16, C.iron); v.box(6, 12, 11, 44, 14, 13, C.goldd); v.cyl('x', 13, 12, 36, 38, 8, C.iron); v.cyl('x', 13, 12, 36, 38, 6, 0); v.box(36, 6, 11, 38, 20, 13, C.iron); v.rbox(0, 26, 0, 50, 29, 24, 1, C.w1); v.rbox(12, 29, 8, 42, 31, 17, 0, C.black); v.rbox(33, 31, 9, 40, 42, 16, 1, C.black); v.rbox(13, 38, 9, 40, 43, 16, 1, C.black); v.box(14, 31, 11, 18, 39, 14, C.black); v.box(15, 29, 12, 16, 32, 13, C.chrome); v.cyl('x', 38, 12.5, 40, 43, 5, C.gold); v.box(20, 40, 16, 32, 41, 17, C.gold); v.box(36, 34, 16, 38, 38, 17, C.gold); v.rbox(2, 29, 3, 30, 30, 22, 0, cloth('#e88fa0')); return v; }
export function slippers(c = C.blue) { const v = V(12, 5, 14); for (const x of [0, 7]) { v.rbox(x, 0, 0, x + 5, 2, 14, 1, C.white); v.box(x, 2, 6, x + 5, 4, 10, c); v.box(x + 1, 2, 6, x + 4, 3, 10, 0); } return v; }
export function ovalRug(rx, rz, cs) { const v = V(rx * 2 + 2, 1, rz * 2 + 2); v.box(0, 0, 0, rx * 2 + 2, 1, rz * 2 + 2, (x, y, z) => { const d = Math.hypot((x - rx) / rx, (z - rz) / rz); return d > 1 ? undefined : cs[Math.min(cs.length - 1, Math.floor((1 - d) * cs.length * 1.35)) % cs.length]; }); return v; }

// ================= 客廳
export function altar() {
  const v = V(120, 74, 36), g = C.gold;
  // 頂桌：翹頭、雕花牙板
  v.box(4, 0, 1, 10, 38, 7, C.lacd); v.box(110, 0, 1, 116, 38, 7, C.lacd); v.box(4, 0, 12, 10, 38, 18, C.lacd); v.box(110, 0, 12, 116, 38, 18, C.lacd); v.box(8, 30, 3, 112, 38, 16, C.lac); v.rbox(0, 38, 0, 120, 42, 20, 1, C.lac); v.box(0, 42, 0, 4, 46, 20, C.lac); v.box(116, 42, 0, 120, 46, 20, C.lac); v.box(0, 40, 19, 120, 41, 20, g);
  v.box(10, 30, 16, 110, 37, 18, (x, y) => { const f = x % 20, h = y - 30; return (f === 10 || Math.abs(f - 10) === h || (h === 6) || Math.abs(f - 10) + h === 8) ? g : C.lacd; });
  // 下桌（八仙桌）與繡花桌圍
  const x0 = 28, x1 = 92; for (const x of [x0 + 2, x1 - 7]) leg(v, x, 29, 5, 28, C.lacd); v.rbox(x0, 28, 16, x1, 32, 36, 1, C.lac); v.box(x0, 30, 35, x1, 31, 36, g);
  v.box(x0 + 4, 3, 34, x1 - 4, 28, 35, P('#c8232a', { cls: CLS.CLOTH, j: 1 }));
  v.box(x0 + 4, 3, 35, x1 - 4, 28, 36, (x, y) => { const a = x - 59.5, b = y - 15.5, d = Math.hypot(a, b); if (y < 5) return x % 2 ? g : undefined; if (y > 25) return x % 4 < 2 ? g : C.grn; if (d < 3) return g; if (d < 9 && d > 7.6) return g; if (d < 7 && Math.abs(Math.sin(Math.atan2(b, a) * 3)) > .72) return C.yel; if (Math.abs(a) > 14 && Math.abs(a) < 24 && Math.abs(b - Math.sin(a * .7) * 4) < 1.4) return Math.abs(a) > 21 ? C.pink : g; return undefined; });
  // 神像（金身）與神龕
  v.box(48, 42, 2, 72, 45, 14, C.lacd); v.box(48, 45, 2, 50, 66, 14, C.lacd); v.box(70, 45, 2, 72, 66, 14, C.lacd); v.box(48, 45, 2, 72, 66, 3, C.lacd); for (let k = 0; k < 5; k++) v.box(45 + k, 66 + k, 1, 75 - k, 67 + k, 16 - k, k % 2 ? g : C.lac); v.ell(60, 50, 8, 6, 5.5, 4.5, g); v.ell(60, 57.5, 8, 3.4, 3.6, 3.2, C.goldd); v.box(57, 60, 5, 63, 63, 11, g); v.box(55, 47, 10, 65, 51, 13, C.redd); v.set(58, 58, 11, C.ink); v.set(61, 58, 11, C.ink);
  // 神明燈、花瓶、香爐、水果、紅包
  for (const x of [38, 80]) { v.cyl('y', x + 1, 10, 42, 45, 3, C.gold); v.cyl('y', x + 1, 10, 45, 54, 3.4, glow('#ff3a22', 9), 2.6); v.cyl('y', x + 1, 10, 54, 56, 2, C.gold); }
  for (const x of [20, 98]) { v.cyl('y', x + 1, 9, 42, 50, 2.6, C.white, 3.6); v.cyl('y', x + 1, 9, 46, 47, 4, C.blue); foliage(v, x + 1, 57, 9, 5, 6, 5, [C.leafA, C.leafB], 18, x); for (let k = 0; k < 8; k++) { const a = k * .8; v.box(x + Math.cos(a) * 4, 56 + (k * 5) % 9, 8 + Math.sin(a) * 4, x + 2 + Math.cos(a) * 4, 58 + (k * 5) % 9, 10 + Math.sin(a) * 4, k % 2 ? C.yel : C.hib); } }
  v.cyl('y', 60, 26, 32, 38, 5, g, 7); v.cyl('y', 60, 26, 37, 38, 5.6, C.grey); v.box(52, 36, 25, 54, 41, 28, g); v.box(66, 36, 25, 68, 41, 28, g); for (const [x, h] of [[58, 48], [60, 50], [62, 48]]) { v.box(x, 38, 26, x + 1, h, 27, C.redd); v.box(x, h, 26, x + 1, h + 1, 27, glow('#ff7a2e', 10)); }
  const fr = (x, c) => { v.cyl('y', x, 26, 32, 33, 6, C.white); v.ell(x - 2.6, 35.4, 24, 2.7, 2.7, 2.7, c); v.ell(x + 2.6, 35.4, 24, 2.7, 2.7, 2.7, c); v.ell(x, 35.4, 28.4, 2.7, 2.7, 2.7, c); v.ell(x, 39, 25.6, 2.7, 2.7, 2.7, c); }; fr(40, C.org); fr(80, C.redl);
  return v;
}
export function tvSet() {
  const v = V(52, 60, 26); v.box(0, 4, 0, 52, 20, 24, C.w2); for (const x of [2, 46]) leg(v, x, 18, 4, 4, C.wd); v.box(2, 6, 22, 25, 18, 25, C.w1); v.box(27, 6, 22, 50, 18, 25, C.w1); v.box(23, 11, 25, 24, 14, 26, C.gold); v.box(28, 11, 25, 29, 14, 26, C.gold); v.rbox(-1, 20, 0, 53, 22, 25, 0, C.w1);
  v.rbox(4, 22, 2, 48, 54, 20, 3, C.dark); v.box(7, 26, 19, 38, 51, 21, C.black); v.box(8, 27, 20, 37, 50, 22, P('#3f8fd0', { cls: CLS.SCREEN, e: 9, j: 0 })); v.box(41, 42, 20, 46, 47, 21, C.steel); v.box(41, 35, 20, 46, 40, 21, C.steel); for (let y = 27; y < 33; y += 2) v.box(40, y, 20, 47, y + 1, 21, C.grey); v.line(26, 54, 10, 14, 60, 8, C.chrome); v.line(27, 54, 10, 40, 60, 8, C.chrome); v.rbox(20, 54, 5, 34, 56, 14, 0, cloth('#f6f1e4')); return v;
}
export function woodSofa() {
  const v = V(104, 40, 38), c1 = cloth('#3f7f6e'), c2 = cloth('#e8c678'); for (const x of [0, 98]) { v.rbox(x, 0, 2, x + 6, 26, 8, 1, C.w2y); v.rbox(x, 0, 30, x + 6, 24, 36, 1, C.w2y); v.rbox(x - 1, 23, 1, x + 7, 27, 38, 1, C.w1z); v.box(x + 1, 12, 8, x + 5, 15, 30, C.w2z); }
  v.box(4, 10, 3, 100, 14, 36, C.w2); v.box(4, 14, 1, 100, 38, 5, C.w2); v.rbox(2, 34, 0, 102, 39, 6, 1, C.w1); for (let k = 0; k < 6; k++) { const x = 8 + k * 15.2; v.box(x, 17, 0, x + 12, 32, 6, 0); v.box(x + 1, 24, 2, x + 11, 25, 4, C.w3); v.box(x + 5, 17, 2, x + 7, 32, 4, C.w3); }
  for (let k = 0; k < 3; k++) { v.rbox(6 + k * 31, 14, 6, 36 + k * 31, 20, 36, 2, c1); v.rbox(8 + k * 31, 19, 5, 34 + k * 31, 33, 12, 3, k === 1 ? c2 : c1); } v.rbox(72, 20, 14, 90, 24, 30, 2, cloth('#d8574a')); return v;
}
export function woodArmchair() { const v = V(42, 40, 38), c1 = cloth('#3f7f6e'); for (const x of [0, 36]) { v.rbox(x, 0, 2, x + 6, 26, 8, 1, C.w2y); v.rbox(x, 0, 30, x + 6, 24, 36, 1, C.w2y); v.rbox(x - 1, 23, 1, x + 7, 27, 38, 1, C.w1z); } v.box(4, 10, 3, 38, 14, 36, C.w2); v.box(4, 14, 1, 38, 38, 5, C.w2); v.rbox(2, 34, 0, 40, 39, 6, 1, C.w1); v.box(10, 17, 0, 32, 32, 6, 0); v.box(20, 17, 2, 22, 32, 4, C.w3); v.rbox(6, 14, 6, 36, 20, 36, 2, c1); v.rbox(8, 19, 5, 34, 33, 12, 3, c1); return v; }
export function teaTable() {
  const v = V(60, 34, 32); for (const [x, z] of [[2, 2], [53, 2], [2, 25], [53, 25]]) leg(v, x, z, 5, 15, C.wd); v.box(4, 6, 4, 56, 7, 28, C.w2); v.rbox(0, 14, 0, 60, 18, 32, 1, C.w1); v.box(8, 7, 8, 26, 9, 20, C.paper); v.box(9, 9, 9, 25, 10, 19, C.redl);
  v.rbox(16, 18, 7, 46, 20, 26, 1, C.w3); v.ell(26, 23, 15, 4.4, 3.8, 4.4, C.terrad); v.box(29, 22, 14, 33, 24, 16, C.terrad); v.box(25, 26, 14, 28, 28, 17, C.terrad); v.box(20, 22, 14, 22, 25, 16, C.terrad); for (const [x, z] of [[36, 11], [41, 14], [36, 20], [42, 21]]) { v.cyl('y', x, z, 20, 22, 1.8, C.white); v.set(Math.round(x), 21, Math.round(z), P('#b9721f')); }
  v.cyl('y', 9, 23, 18, 20, 4, C.white); for (let k = 0; k < 7; k++) v.box(6 + k % 3 * 2, 20, 20 + Math.floor(k / 3) * 2, 8 + k % 3 * 2, 21 + (k & 1), 22 + Math.floor(k / 3) * 2, k % 2 ? C.w4 : C.org); v.box(49, 18, 6, 56, 19, 15, C.dark); v.box(50, 19, 7, 55, 20, 14, C.grey); return v;
}
export function shoeRack() { const v = V(44, 26, 16); for (const x of [0, 41]) v.box(x, 0, 0, x + 3, 22, 15, C.w3y); for (const y of [4, 13]) v.box(3, y, 1, 41, y + 1, 15, C.w3); v.box(0, 21, 0, 44, 24, 16, C.w4); const sh = [C.red, C.white, C.ink, C.blue, C.brown, C.pink, C.yel]; for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) { const x = 4 + k * 9.3, y = 5 + j * 9; v.rbox(x, y, 3, x + 3.5, y + 3, 14, 1, sh[(j * 4 + k) % 7]); v.rbox(x + 4, y, 3, x + 7.5, y + 3, 14, 1, sh[(j * 4 + k) % 7]); } v.rbox(6, 24, 4, 14, 26, 12, 0, C.bluel); v.cyl('y', 34, 8, 24, 27, 4, C.terra); foliage(v, 34, 30, 8, 5, 4, 5, [C.leafB, C.leafD], 22, 9); return v; }
export function umbrellas() { const v = V(16, 40, 16); v.cyl('y', 8, 8, 0, 18, 6, P('#5d8fb3', { j: 2 }), 7); v.cyl('y', 8, 8, 2, 19, 5, 0, 6); [[6, 6, C.red], [10, 7, C.blued], [8, 11, C.yel]].forEach(([x, z, c], i) => { v.cap(x, 4, z, x + i - 1, 30, z, 2, c, 1); v.box(x + i - 1, 30, z - 1, x + i, 36, z, C.wd); v.box(x + i - 1, 35, z - 1, x + i + 3, 37, z, C.wd); }); return v; }
export function doorMat() { const v = V(56, 1, 28); v.box(0, 0, 0, 56, 1, 28, (x, y, z) => x < 2 || x > 53 || z < 2 || z > 25 ? P('#7a3b26', { cls: CLS.CLOTH }) : P('#b5683c', { cls: CLS.CLOTH, j: 4 })); v.art(['..XXXXX...XXXXX.', '....X.....X...X.', '..XXXXX...XXXXX.', '....X.....X.....', '..XXXXXX..XXXXXX'], { X: C.cream }, 20, 0, 11, 'y'); return v; }

// ================= 車庫
export function workbench() {
  const v = V(96, 46, 42); for (const [x, z] of [[3, 3], [86, 3], [3, 32], [86, 32]]) v.box(x, 0, z, x + 7, 28, z + 7, C.w2y); v.box(4, 7, 4, 92, 9, 38, C.w3); v.rbox(0, 28, 0, 96, 34, 42, 1, C.w3); v.box(0, 28, 41, 96, 31, 42, C.w2);
  // 下層：油漆桶、工具箱
  [[14, C.blue], [27, C.white], [40, C.org]].forEach(([x, c]) => { v.cyl('y', x, 20, 9, 20, 5.4, C.steel); v.cyl('y', x, 20, 12, 17, 5.6, c); v.cyl('y', x, 20, 20, 21, 5.8, C.steeld); }); v.rbox(56, 9, 12, 84, 21, 28, 1, C.red); v.box(56, 15, 12, 84, 16, 29, C.redd); v.box(67, 21, 18, 73, 24, 21, C.black);
  // 虎鉗、鐵槌、尺、釘子盒
  v.box(2, 34, 30, 14, 37, 41, C.iron); v.box(2, 37, 30, 6, 43, 41, P('#3a78a8', { j: 2 })); v.box(10, 37, 30, 14, 43, 41, P('#3a78a8', { j: 2 })); v.cyl('x', 39.5, 35, 14, 22, 1, C.chrome); v.box(76, 34, 5, 92, 35, 7, C.yel); v.rbox(80, 34, 28, 92, 37, 38, 0, C.w4); v.box(81, 35, 29, 91, 38, 37, 0); for (let k = 0; k < 12; k++) v.box(81 + k % 5 * 2, 35, 29 + (k * 3) % 8, 83 + k % 5 * 2, 36, 30 + (k * 3) % 8, C.steel);
  for (let k = 0; k < 26; k++) v.set(30 + Math.floor(h3(k, 1, 9) * 36), 34, 8 + Math.floor(h3(k, 2, 9) * 26), C.w4);   // 木屑
  return v;
}
export function lumberRack() { const v = V(72, 34, 28), t = [C.w3, C.w4, C.w1]; for (const x of [6, 60]) { v.box(x, 0, 2, x + 6, 5, 26, C.w2z); v.box(x, 0, 2, x + 4, 32, 5, C.w2y); } for (let j = 0; j < 5; j++) for (let k = 0; k < 4; k++) { const o = Math.floor(h3(j, k, 5) * 5) - 2, x0 = 2 + o; if (j === 4 && k > 1) continue; v.box(x0, 5 + j * 4, 5 + k * 5.6, x0 + 68, 8 + j * 4, 10 + k * 5.6, t[(j * 3 + k * 5) % 3]); v.box(x0, 5 + j * 4, 5 + k * 5.6, x0 + 1, 8 + j * 4, 10 + k * 5.6, C.w4z); v.box(x0 + 67, 5 + j * 4, 5 + k * 5.6, x0 + 68, 8 + j * 4, 10 + k * 5.6, C.w4z); } return v; }
export function toolShelf() { const v = V(66, 46, 20), r = rng(31); for (const x of [0, 63]) { v.box(x, 0, 0, x + 3, 42, 3, C.steeld); v.box(x, 0, 16, x + 3, 42, 19, C.steeld); } for (const y of [4, 20, 38]) v.box(0, y, 0, 66, y + 2, 20, C.steel); const cs = [C.blue, C.org, C.grn, C.white, C.yel, C.red]; for (const y of [6, 22]) for (let x = 5; x < 56; x += 13) { if (r() < .55) { v.cyl('y', x + 5, 10, y, y + 10, 4.6, C.steel); v.cyl('y', x + 5, 10, y + 2, y + 8, 4.9, pick(r, cs)); } else { v.rbox(x, y, 4, x + 11, y + 7 + r() * 5, 17, 1, pick(r, cs)); } } v.rbox(6, 40, 4, 26, 44, 16, 1, P('#c99a5e', { j: 2 })); v.cyl('x', 43.5, 10, 34, 54, 3.4, C.w3); v.cyl('x', 43.5, 10, 38, 50, 4.6, C.org); return v; }
export function cartons() { const v = V(46, 46, 34), k = P('#c99a5e', { j: 2 }), d = P('#a4763f', { j: 2 }), t = P('#e4c58d', { j: 1 }); const b = (x, y, z, w, h, l) => { v.box(x, y, z, x + w, y + h, z + l, k); v.box(x, y + h - 1, z + l / 2 - 1.5, x + w, y + h, z + l / 2 + 1.5, t); v.box(x + w / 2 - 1.5, y, z + l - 1, x + w / 2 + 1.5, y + h, z + l, t); v.box(x + 3, y + 3, z + l - 1, x + 9, y + 7, z + l, d); }; b(0, 0, 2, 24, 18, 28); b(25, 0, 6, 20, 15, 24); b(4, 18, 4, 26, 14, 24); return v; }
export function tires() { const v = V(28, 30, 28); for (let k = 0; k < 3; k++) { const o = k === 1 ? 1 : 0; v.cyl('y', 14 + o, 14, k * 9, k * 9 + 8, 12.6, C.ink); v.cyl('y', 14 + o, 14, k * 9 + 2, k * 9 + 6, 13.4, C.dark); } v.cyl('y', 14, 14, 0, 28, 6, 0); return v; }
export function toolbox() { const v = V(30, 22, 16); v.rbox(0, 0, 0, 30, 13, 16, 1, C.red); v.box(0, 8, 0, 30, 9, 16, C.redd); v.box(12, 5, 15, 18, 8, 16, C.chrome); v.box(8, 13, 7, 10, 18, 9, C.dark); v.box(20, 13, 7, 22, 18, 9, C.dark); v.box(8, 17, 7, 22, 19, 9, C.dark); return v; }
export function bicycle() { const v = V(68, 44, 14), f = C.redl, w = (x) => { for (let a = 0; a < 120; a++) { const t = a / 120 * 6.283; for (const R of [12, 13]) v.box(Math.round(x + Math.cos(t) * R), Math.round(13 + Math.sin(t) * R), 6, Math.round(x + Math.cos(t) * R) + 1, Math.round(13 + Math.sin(t) * R) + 1, 8, R > 12 ? C.ink : C.chrome); if (a % 15 === 0) v.line(x, 13, 7, x + Math.cos(t) * 11, 13 + Math.sin(t) * 11, 7, C.steeld); } }; w(14); w(53); v.cap(14, 13, 7, 26, 28, 7, 1.1, f); v.cap(26, 28, 7, 46, 28, 7, 1.2, f); v.cap(26, 28, 7, 30, 13, 7, 1.2, f); v.cap(30, 13, 7, 46, 28, 7, 1.2, f); v.cap(14, 13, 7, 30, 13, 7, 1.1, f); v.cap(46, 30, 7, 53, 13, 7, 1.2, f); v.cap(26, 28, 7, 25, 33, 7, 1, C.chrome); v.rbox(19, 33, 4, 31, 36, 10, 1, C.ink); v.cap(46, 28, 7, 45, 38, 7, 1, C.chrome); v.box(43, 37, 0, 46, 39, 14, C.chrome); v.box(42, 37, 0, 45, 39, 3, C.ink); v.box(42, 37, 11, 45, 39, 14, C.ink); v.cyl('z', 30, 13, 5, 10, 3.4, C.steeld); v.box(50, 27, 2, 62, 36, 12, P('#c49a5a', { cls: CLS.CLOTH, j: 4 })); v.box(51, 28, 3, 61, 37, 11, 0); return v; }
