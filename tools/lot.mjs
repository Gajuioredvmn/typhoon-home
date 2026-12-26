// 蓋一塊地：房子結構（5 公分方塊）、家具擺設（2.5 公分方塊）、院子、植物位置、碰撞圖
import { Vox, P, CLS, U, Quads, meshVox, paintOf, rng, vnoise, h3 } from './vox.mjs';
import * as I from './props.mjs';
import * as O from './props_out.mjs';
import * as L from '../js/layout.js';
import fs from 'node:fs';
export const GLY = JSON.parse(fs.readFileSync(new URL('./glyphs.json', import.meta.url)));
const { C, wood } = I;
const { HW, HD, FLOOR, GROUND, WALL, PART, FRONT } = L;
export const ORG = [-8, -0.8, -7];                         // 這塊地的原點（公尺）
export const DIM = [880, 88, 660];                         // 5 公分格數
const c2 = 0.05;

// ---------- 顏色設計：每間房一個主色，一眼就分得出來
const pl = (c, o = {}) => P(c, { cls: CLS.PLASTER, j: 1, ...o });
const SK = {
  kitchen: { floor: P('#e6e3d2', { cls: CLS.CHECK, c2: '#66ad9b', p: 8, j: 1 }), dado: P('#f4f4ec', { cls: CLS.MOSAIC, c2: '#9fcfd6', p: 4, j: 1 }), dh: 1.45, up: pl('#f6ead0') },
  dining: { floor: P('#cdbd98', { cls: CLS.TERRAZZO, c2: '#4f7f66', p: 32, j: 1 }), dado: pl('#7fb294'), dh: 0.95, up: pl('#f7e8c2') },
  bath: { floor: P('#ecd0cc', { cls: CLS.MOSAIC, c2: '#df98a0', p: 4, j: 1 }), dado: P('#8ecbd8', { cls: CLS.MOSAIC, c2: '#d8f0f2', p: 4, j: 1 }), dh: 1.7, up: pl('#f3f3ea') },
  kids: { floor: P('#d8a466', { cls: CLS.PLANK, c2: '#b67f44', p: 0, j: 2 }), dado: pl('#4f9ccb'), dh: 0.95, up: pl('#d3eaf2') },
  granny: { floor: P('#a8653a', { cls: CLS.PLANK, c2: '#844824', p: 1, j: 2 }), dado: pl('#c77466'), dh: 0.95, up: pl('#f6d5b8') },
  living: { floor: P('#dcc596', { cls: CLS.TILE, c2: '#c4573c', p: 0, j: 1 }), dado: pl('#6fae97'), dh: 0.95, up: pl('#f8ebc9') },
  garage: { floor: P('#a9a59b', { cls: CLS.CONCRETE, c2: '#8a867c', p: 1, j: 2 }), dado: pl('#8f8d86'), dh: 0.95, up: pl('#c5beae') },
};
const CAP = P('#3a2320', { j: 1 }), RAIL = wood('#7b4527', 0, 2);
const GRASS = P('#4c8a38', { cls: CLS.GROUND, c2: '#6fa843', j: 4 }), CONC = P('#b8b2a3', { cls: CLS.CONCRETE, c2: '#8f8a7d', p: 0, j: 2 }), ASPH = P('#5b5d61', { cls: CLS.ASPHALT, c2: '#46484c', j: 3 }), BASEC = P('#9b968a', { cls: CLS.CONCRETE, c2: '#7d786d', p: 1, j: 2 });
const BRICK = P('#b5553a', { cls: CLS.BRICK, c2: '#d8b79a', j: 3 }), MUD = P('#6e5236', { cls: CLS.GROUND, c2: '#5a4129', j: 4 }), PADDY = P('#5a5233', { cls: CLS.GROUND, c2: '#4b5a34', j: 4 }), WATER = P('#5f7f78', { cls: CLS.WATER, j: 2 }), LINE = P('#ece9dc', { cls: CLS.ASPHALT, c2: '#cfccc0', j: 2 }), FRAME = wood('#5f8f7c', 1, 2);

const roomAt = (x, z) => { for (const [k, r] of Object.entries(L.ROOMS)) if (x > r.r[0] - .001 && x < r.r[1] + .001 && z > r.r[2] - .001 && z < r.r[3] + .001) return k; return null; };

export function buildLot() {
  const g = new Vox(...DIM), ghost = new Uint16Array(DIM[0] * DIM[1] * DIM[2]);
  const X = x => Math.round((x - ORG[0]) / c2), Y = y => Math.round((y - ORG[1]) / c2), Z = z => Math.round((z - ORG[2]) / c2);
  const b = (x0, y0, z0, x1, y1, z1, c) => g.box(X(x0), Y(y0), Z(z0), X(x1), Y(y1), Z(z1), c);
  // ===== 地面
  b(-8, -.8, -7, 36, 0, 26, MUD); b(-8, -.1, -7, 36, 0, 26, GRASS);
  b(-1, -.05, -1, 29, 0, 15, CONC); b(-1.4, -.05, 15, 29.4, 0, 19.6, CONC);                 // 房子四周與前埕
  b(-8, -.05, 19.6, 36, 0, 26, CONC); b(-8, -.05, 20, 36, 0, 25.6, ASPH);
  b(-8, -.05, 20.25, 36, 0, 20.4, LINE); b(-8, -.05, 25.2, 36, 0, 25.35, LINE);
  for (const [a, e] of [[19.6, 20], [25.6, 26]]) {                                            // 水溝：蓋板與格柵
    b(-8, -.4, a, 36, 0, e, 0); b(-8, -.4, a, 36, -.3, e, WATER); b(-8, -.4, a, 36, 0, a + .05, CONC); b(-8, -.4, e - .05, 36, 0, e, CONC);
    for (let x = -8; x < 36; x += 2) { b(x, -.1, a, x + 1.35, 0, e, P('#c2bdb0', { cls: CLS.CONCRETE, c2: '#a29d90', p: 1, j: 2 })); for (let q = x + 1.4; q < x + 2; q += .1) b(q, -.1, a, q + .05, -.05, e, C.iron); }
  }
  // 工作區的地面清出來，地上的東西才看得到：右院水泥地（發電機、油桶）、左院泥土地（停機車）
  b(29, -.05, 1.6, 32, 0, 8.4, CONC); b(29, -.05, 8.4, 31.2, 0, 11, CONC); { const DIRT = P('#b4925f', { cls: CLS.GROUND, c2: '#96774a', j: 4 }); for (let i = X(-4.9); i < X(-1); i++) for (let k = Z(3.9); k < Z(9.4); k++) { const x = ORG[0] + (i + .5) * c2, z = ORG[2] + (k + .5) * c2, d = Math.hypot((x + 2.3) / 2.5, (z - 6.5) / 2.7) + (vnoise(x * 1.7, 2, z * 1.7) - .5) * .35; if (d < 1 && x > ORG[0]) { const q = g.i(i, Y(0) - 1, k); if (g.d[q] === GRASS) g.d[q] = DIRT; } } }
  // 稻田（後院外）與田埂
  b(-8, -.1, -7, 36, 0, -3.2, 0); b(-8, -.2, -7, 36, -.1, -3.2, PADDY); b(-8, -.1, -3.4, 36, .1, -3, MUD); for (const x of [-1.5, 14, 29.5]) b(x, -.1, -7, x + .4, .05, -3.2, MUD);
  // ===== 地基與地板
  b(0, 0, 0, HW, FLOOR, HD, BASEC);
  for (const k in L.ROOMS) { const r = L.ROOMS[k].r; b(r[0] - .2, FLOOR - .05, r[2] - .2, r[1] + .2, FLOOR, r[3] + .2, SK[k].floor); }
  b(19.2, FLOOR - .05, 14.0, 27.6, FLOOR, 14.2, C.yel); for (let x = 19.2; x < 27.6; x += .4) b(x, FLOOR - .05, 14.0, x + .2, FLOOR, 14.2, C.ink);   // 車庫警示線
  // ===== 牆。內側依房間上色（下半截護牆板、上半截粉刷），外側貼磚
  const TRIM = wood('#8a5230', 0, 2);
  const inside = (room, h) => { const s = SK[room]; return h < .1 ? TRIM : h < s.dh ? s.dado : h < s.dh + .05 ? TRIM : s.up; };
  const wall = (x0, z0, x1, z1, hf, ext) => {
    g.each(X(x0), Y(FLOOR), Z(z0), X(x1), Y(FLOOR + 3), Z(z1), (i, j, k) => {
      const x = ORG[0] + (i + .5) * c2, y = ORG[1] + (j + .5) * c2 - FLOOR, z = ORG[2] + (k + .5) * c2; if (y > hf(x, z)) return undefined;
      if (ext && (x < .1 || x > HW - .1 || z < .1 || z > HD - .1)) return y < .25 ? BASEC : BRICK;
      let best = null, bd = 9; for (const [kk, r] of Object.entries(L.ROOMS)) { const q = r.r, dx = Math.max(q[0] - x, x - q[1], 0), dz = Math.max(q[2] - z, z - q[3], 0), d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = kk; } } return inside(best, y);
    });
  };
  const side = (x, z) => z < 14.6 ? WALL : z < 14.8 ? WALL * .62 : FRONT;
  wall(0, 0, HW, .4, () => WALL, 1); wall(0, 0, .4, HD, side, 1); wall(HW - .4, 0, HW, HD, side, 1);
  const underWin = x => L.WINDOWS.some(w => w.w === 'front' && x > w.a - .1 && x < w.a + 2.5);
  wall(0, HD - .4, HW, HD, x => underWin(x) ? .9 : FRONT, 1);
  for (const [x0, z0, x1, z1] of L.PARTITIONS) wall(x0, z0, x1, z1, () => PART, 0);
  // 門洞、窗洞
  const cut = (w, a0, a1, y0, y1) => { if (w === 'front') b(a0, y0, HD - .4, a1, y1, HD, 0); else if (w === 'back') b(a0, y0, 0, a1, y1, .4, 0); else if (w === 'left') b(0, y0, a0, .4, y1, a1, 0); else b(HW - .4, y0, a0, HW, y1, a1, 0); };
  for (const d of L.DOORS) { cut(d.w, d.a[0], d.a[1], FLOOR, d.w === 'front' ? 4 : FLOOR + 2.2); }
  for (const w of L.WINDOWS) { const t = L.WTYPE[w.t]; cut(w.w, w.a, w.a + t.len, FLOOR + t.sill, FLOOR + t.top); }
  // 側門門框
  for (const [w, a0, a1] of [['left', 5, 6.6], ['right', 9, 10.6]]) { const x0 = w === 'left' ? 0 : HW - .4, x1 = x0 + .4; b(x0 - .05, FLOOR, a0 - .1, x1 + .05, FLOOR + 2.3, a0, FRAME); b(x0 - .05, FLOOR, a1, x1 + .05, FLOOR + 2.3, a1 + .1, FRAME); b(x0 - .05, FLOOR + 2.2, a0 - .1, x1 + .05, FLOOR + 2.3, a1 + .1, FRAME); }
  // 台階與車庫斜坡
  b(11.8, 0, 15, 14.4, .15, 15.5, P('#c9c2b0', { cls: CLS.TERRAZZO, c2: '#8c6f5a', p: 40, j: 1 }));
  for (let k = 0; k < 24; k++) b(20.6, 0, 15 + k * .05, 25.4, FLOOR - (k + 1) * .0125 < .05 ? .05 : Math.round((FLOOR - (k + 1) * .0125) / .05) * .05, 15.05 + k * .05, BASEC);
  b(-.9, 0, 5, 0, .15, 6.6, BASEC); b(28, 0, 9, 28.9, .15, 10.6, BASEC);
  // 沙堆
  for (let i = X(4.2); i < X(7.0); i++) for (let k = Z(16.3); k < Z(19.1); k++) { const x = ORG[0] + (i + .5) * c2, z = ORG[2] + (k + .5) * c2, d = 1 - Math.hypot((x - 5.6) / 1.3, (z - 17.7) / 1.2) + (vnoise(x * 3, 0, z * 3) - .5) * .22; if (d > 0) for (let j = 0; j < d * 17; j++) g.set(i, Y(0) + j, k, P('#dcb673', { j: 5 })); }
  // 切面（剖面圖的深色邊），獨立一層，標題畫面不顯示
  const cap = new Vox(DIM[0], DIM[1], DIM[2]);
  for (let k = Z(0); k < Z(HD); k++) for (let i = X(0); i < X(HW); i++) for (let j = Y(FLOOR + .4); j < Y(FLOOR + 3); j++) { const q = g.d[g.i(i, j, k)]; if (!q || g.d[g.i(i, j + 1, k)]) continue; if (q === FRAME || paintOf(q).cls === CLS.WOOD && q !== TRIM) continue; cap.d[cap.i(i, j + 1, k)] = CAP; }

  // ===== 家具與擺設
  const fine = new Quads(), glass = new Quads(), props = [];
  const blocks = [];                                                                      // 額外的障礙（植物樹幹等）
  const hi = new Float32Array(1120 * 600);                                                 // 2.5 公分格的實際檯面高度
  const place = (v, x, z, k = 0, y = FLOOR, o = {}) => {
    v = v.rot(k); const ux = Math.round((x - ORG[0]) / U - v.nx / 2), uy = Math.round((y - ORG[1]) / U), uz = Math.round((z - ORG[2]) / U - v.nz / 2);
    meshVox(v, fine, { base: [ux, uy, uz], ground: !o.hang, glass });
    // 佔位（給陰影、光照、碰撞用）
    const cnt = new Map();
    for (let c = 0; c < v.nz; c++) for (let q = 0; q < v.ny; q++) for (let a = 0; a < v.nx; a++) { const id = v.d[v.i(a, q, c)]; if (!id || paintOf(id).glass) continue; { const hx = ux + a + Math.round(ORG[0] / U), hz = uz + c + Math.round(ORG[2] / U); if (hx >= 0 && hz >= 0 && hx < 1120 && hz < 600) { const t = ORG[1] + (uy + q + 1) * U; if (t < FLOOR + 1.35 && t > hi[hx + 1120 * hz]) hi[hx + 1120 * hz] = t; } } const i = (ux + a) >> 1, j = (uy + q) >> 1, m = (uz + c) >> 1; if (i < 0 || j < 0 || m < 0 || i >= DIM[0] || j >= DIM[1] || m >= DIM[2]) continue; const key = i + DIM[0] * (j + DIM[1] * m), e = cnt.get(key); if (e) e[0]++; else cnt.set(key, [1, id]); }
    for (const [key, e] of cnt) if (e[0] >= 3 && !g.d[key]) ghost[key] = e[1];
    props.push([x, z]); return v;
  };
  const cutY = (v, a, e) => { const w = new Vox(v.nx, v.ny - (e - a), v.nz); for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) { if (y >= a && y < e) continue; const t = y < a ? y : y - (e - a); for (let x = 0; x < v.nx; x++) w.d[w.i(x, t, z)] = v.d[v.i(x, y, z)]; } return w; };
  // 廚房
  place(cutY(I.kitchenCounter(word), 9, 15), 3.3, .85); place(I.rangeHood(), 5.075, .675, 0, FLOOR + 1.68, { hang: 1 }); place(I.wallShelf(44, 5), 1.1, .54, 0, FLOOR + 1.8, { hang: 1 }); place(I.gasTank(), 6.46, .66); place(I.fridge(), 7.3, .87); place(cutY(I.kitchenIsland(), 24, 30), 4.6, 4.4);
  // 餐廳
  place(cutY(I.roundTable(), 9, 14), 13, 3.5); for (const a of [62, 118, 242, 298]) { const t = a * Math.PI / 180; place(cutY(I.stool(), 9, 13), 13 + Math.cos(t) * 1.52, 3.5 + Math.sin(t) * 1.45); }
  place(I.bowlCabinet(), 12.95, .69); place(I.dispenser(), 8.6, .66); place(I.floorFan(), 17.2, .75); place(I.wallClock(), 12.95, .44, 0, FLOOR + 2.05, { hang: 1 }); place(I.calendar(), 8.62, .43, 0, FLOOR + 1.62, { hang: 1 }); place(I.photoFrame(22, 16, 0), 17.15, .43, 0, FLOOR + 1.6, { hang: 1 });
  // 浴室
  place(I.bathtub(), 19.05, .92); place(I.toilet(), 20.8, .8); place(I.bathSink(), 18.27, 2.55, 1); place(I.washer(), 20.83, 2.5, 3); place(I.bucket(), 18.3, 3.55); place(I.mop(), 18.2, 4.15);
  // 小孩房
  place(I.kidsBed(), 26.72, 1.37); place(cutY(I.kidsDesk(), 3, 8), 24.35, .78); place(I.toyShelf(), 21.65, 1.95, 1); place(I.puzzleMat(), 24.2, 4.4); place(I.trainTrack(), 26.45, 6.5); place(I.teddy(), 21.85, 3.65, 1); place(I.ball(), 25.55, 3.05); place(I.schoolBag(), 23.1, .7);
  // 阿嬤房
  place(I.grannyBed(), 1.4, 8.97); place(I.dresser(), 5.98, 8.34); place(I.ovalRug(52, 40, [P('#a33b32', { cls: CLS.CLOTH }), P('#e8cf9a', { cls: CLS.CLOTH }), P('#4f7f66', { cls: CLS.CLOTH })]), 3.8, 11.5); place(I.rockingChair(), 3.9, 11.5); place(I.sewingMachine(), .72, 13.62, 1); place(I.slippers(), 2.65, 9.75);
  // 客廳
  place(I.altar(), 13.1, 8.47); place(I.tvSet(), 18.34, 8.35); place(rug(), 16.4, 11.35); place(I.teaTable(), 16.4, 11.05); place(I.woodSofa(), 16.4, 12.4, 2); place(mahjong(), 9.5, 11.95); for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) place(cutY(I.stool(C.grn, C.grnd), 9, 13), 9.5 + dx * .95, 11.95 + dz * .95);
  place(I.shoeRack(), 11.55, 14.33, 2); place(I.umbrellas(), 14.4, 14.3); place(O.pot(3, 4), 7.68, 14.1); place(O.pot(1, 7), 7.62, 8.45);
  // 車庫
  place(cutY(I.workbench(), 21, 27), 23, 11.3); place(I.lumberRack(), 20.45, 8.42); place(I.toolShelf(), 26.5, 8.28); place(I.cartons(), 19.85, 13.55); place(I.tires(), 27.1, 14.15);
  // 前埕
  place(doorway(), 13.1, 14.93, 0, FLOOR); place(I.doorMat(), 13.1, 15.25, 0, .15);
  for (const x of [2.2, 5.4, 9.6, 16.6]) place(O.planter(Math.round(x * 3), 58), x, 15.3, 0, 0);
  [[.35, 15.45, 4, 3], [7.6, 15.45, 2, 5], [11.25, 15.5, 0, 6], [15.0, 15.5, 5, 8], [19.3, 15.45, 0, 9], [20.1, 15.5, 1, 4], [26.1, 15.5, 2, 12], [27.1, 15.45, 6, 2]].forEach(([x, z, k, s]) => place(O.pot(k, s), x, z, 0, 0));
  place(O.scooter(), -2.4, 6.0, 1, 0); place(O.scooter(C.bluel, C.blue), -2.4, 7.5, 1, 0); place(O.shovel(), 4.35, 18.45, 0, .1); place(O.bagPile(), 3.75, 17.2, 1, 0); place(O.plasticChair(), 17.2, 17.0, 0, 0); place(O.plasticChair(C.redl, C.red), 18.4, 17.15, 0, 0); place(O.bench(), 1.6, 17.2, 0, 0); place(I.bicycle(), 27.2, 17.0, 0, 0);
  place(O.streetLamp(), -3.4, 19.4, 0, 0); place(O.utilityPole(), 34.4, 18.9, 0, 0);
  // 左院
  place(O.waterTower(), -2.7, 1.2, 0, 0); place(O.dogHouse(), -1.2, 3.35, 0, 0); place(O.acUnit(), -.2, 8.9, 3, .75, { hang: 1 });
  // 右院
  place(O.generator(), 30.2, 3.0, 0, 0); place(O.barrel(), 29.2, 13.3, 0, 0); place(O.barrel(C.red, C.redd), 30.0, 13.7, 0, 0); place(O.brickStack(), 31.6, 12.7, 1, 0); place(O.chickenCoop(), 31.9, 8.0, 0, 0); place(O.laundry(4, 2), 31.7, 11.1, 0, 0); place(O.acUnit(), 28.2, 7.0, 1, .75, { hang: 1 });

  // ===== 植物
  const plants = [], r = rng(2026);
  const add = (m, x, z, o = {}) => plants.push({ m, x, y: o.y ?? 0, z, yaw: o.yaw ?? r() * 6.283, s: o.s ?? 1, sw: o.sw ?? 1, t: o.t ?? (.9 + r() * .2) });
  const top = Y(0) - 1, occupied = (x, z) => { const i = X(x), k = Z(z); for (let j = 0; j < 8; j++) if (g.get(i, top + 1 + j, k) || ghost[g.i(i, top + 1 + j, k)]) return true; return false; };
  const grassAt = (x, z) => g.get(X(x), top, Z(z)) === GRASS;
  for (let z = -2.9; z < 19.5; z += .285) for (let x = -7.8; x < 35.8; x += .285) {
    const px = x + (r() - .5) * .28, pz = z + (r() - .5) * .28; if (px < -7.9 || px > 35.8 || !grassAt(px, pz) || occupied(px, pz)) continue;
    const n = vnoise(px * .7 + 9, 3, pz * .7), f = vnoise(px * .42 + 31, 5, pz * .42 + 7);
    if (r() > .5 + n * .5) continue;
    add(r() < .12 + (n < .35 ? .35 : 0) ? 'grassDry' : 'grass' + (1 + Math.floor(r() * 4)), px, pz, { s: .8 + r() * .5 });
    if (f > .55 && r() < (f - .5) * 2.1) add('fl' + ['Red', 'Blue', 'Yel', 'Wht', 'Pnk'][Math.floor(vnoise(px * .3, 8, pz * .3) * 2.4 + r() * 2.6) % 5], px + .06, pz + .05, { s: .85 + r() * .4 });
  }
  // 地界外面再鋪一段草，鏡頭拉近到邊邊也看得到草地
  for (const [a, e] of [[-15.6, -7.95], [35.95, 43.6]]) for (let z = -6.6; z < 19.3; z += .43) for (let x = a; x < e; x += .43) { const px = x + (r() - .5) * .4, pz = z + (r() - .5) * .4, n = vnoise(px * .7 + 9, 3, pz * .7), f = vnoise(px * .42 + 31, 5, pz * .42 + 7); if (r() > .62 + n * .4) continue; add(r() < .14 ? 'grassDry' : 'grass' + (1 + Math.floor(r() * 4)), px, pz, { y: -.05, s: .95 + r() * .6 }); if (f > .55 && r() < (f - .45) * 1.4) add('fl' + ['Red', 'Blue', 'Yel', 'Wht', 'Pnk'][Math.floor(vnoise(px * .3, 8, pz * .3) * 2.4 + r() * 2.6) % 5], px + .06, pz + .05, { y: -.05, s: .9 + r() * .4 }); }
  for (let z = -6.85; z < -3.5; z += .33) for (let x = -7.8; x < 35.8; x += .33) { const px = x + (r() - .5) * .1, pz = z + (r() - .5) * .1; if ([-1.5, 14, 29.5].some(q => px > q - .15 && px < q + .55)) continue; add(r() < .5 ? 'rice1' : 'rice2', px, pz, { y: -.1, s: .9 + r() * .25 }); }
  [[-4.7, -.9, 1.0, 'banana1'], [-5.9, 9.4, 1.1, 'banana2'], [33.9, 7.6, 1.05, 'banana1'], [34.5, -1.4, 1.1, 'banana2'], [-6.3, 3.9, 1, 'palm'], [35.0, 11.2, .95, 'palm'], [33.4, -2.2, 1.05, 'palm'], [-6.8, 16.4, 1, 'tree'], [35.2, 15.6, .9, 'tree']].forEach(([x, z, s, m]) => { add(m, x, z, { s, sw: 1 }); blocks.push([x, z, .28]); });
  [[-1.7, 11.4, 1, 'bushP'], [-4.6, 12.9, 1.1, 'bush'], [32.6, 9.4, .9, 'bush'], [33.4, 5.6, .8, 'bushR'], [-3.9, 16.8, 1.1, 'bushR'], [31.3, 16.4, 1, 'bushP'], [33.4, 14.0, 1.1, 'bush'], [29.2, -1.7, .8, 'bush'], [-1.0, -1.9, .8, 'bush'], [8, -2.2, .7, 'bush'], [20, -2.3, .8, 'bushR']].forEach(([x, z, s, m]) => { add(m, x, z, { s, sw: .6 }); blocks.push([x, z, .5 * s]); });
  add('bougain', 28.75, 15.35, { yaw: 0, s: 1, sw: .5 }); blocks.push([28.6, 15.3, .3]);

  return { hi, g, cap, ghost, fine, glass, plants, blocks, X, Y, Z, SK };

  // ---- 只有這裡用到的小東西
  function rug() { const v = new Vox(150, 1, 96), a = P('#8f2f3a', { cls: CLS.CLOTH }), d = P('#e9c987', { cls: CLS.CLOTH }), e = P('#2f5f6e', { cls: CLS.CLOTH }); v.box(0, 0, 0, 150, 1, 96, (x, y, z) => { const m = Math.min(x, z, 149 - x, 95 - z); if (m < 2) return d; if (m < 7) return (x + z) % 6 < 3 ? a : e; if (m < 9) return d; const u = Math.abs((x + 5) % 28 - 14), w = Math.abs((z + 8) % 28 - 14); return u + w < 5 ? d : u + w < 9 ? e : u + w > 24 ? d : a; }); return v; }
  function mahjong() { const v = new Vox(40, 32, 40); for (const [x, z] of [[1, 1], [35, 1], [1, 35], [35, 35]]) v.box(x, 0, z, x + 4, 22, z + 4, C.w2y); v.rbox(0, 21, 0, 40, 25, 40, 1, C.w1); v.box(2, 24, 2, 38, 25, 38, P('#2f8a5a', { cls: CLS.CLOTH, j: 2 })); const q = rng(8); for (let k = 0; k < 11; k++) { v.box(9 + k * 2, 25, 6, 11 + k * 2, 28, 8, k % 2 ? C.white : C.cream); v.box(9 + k * 2, 25, 32, 11 + k * 2, 28, 34, k % 2 ? C.cream : C.white); v.box(6, 25, 9 + k * 2, 8, 28, 11 + k * 2, k % 2 ? C.white : C.cream); } for (let k = 0; k < 18; k++) { const x = 13 + q() * 14, z = 13 + q() * 14; v.box(x, 25, z, x + 2, 26, z + 3, C.white); if (k % 3 === 0) v.box(x, 26, z + 1, x + 1, 27, z + 2, 0); } v.box(29, 25, 18, 31, 27, 20, C.red); return v; }
  function doorway() {                                                                      // 大門門框、春聯、門楣
    const v = new Vox(104, 106, 16), fr = wood('#7c2f22', 1, 2), red = P('#d8231f', { j: 1 }), ink = P('#ffd36a', { j: 0 }); v.box(2, 0, 3, 16, 86, 13, fr); v.box(88, 0, 3, 102, 86, 13, fr); v.box(2, 84, 2, 102, 99, 14, wood('#7c2f22', 0, 2)); v.box(0, 99, 0, 104, 102, 16, C.lacd); v.box(2, 102, 1, 102, 104, 15, C.w2);
    [['家和萬事興', 88], ['平安即是福', 2]].forEach(([w, x]) => { v.box(x, 15, 13, x + 14, 81, 14, red); [...w].forEach((c, k) => word(v, c, x + 7, 79 - k * 12.9, 14, ink)); }); v.box(23, 85, 14, 81, 98, 15, red); [...'風調雨順'].forEach((c, k) => word(v, c, 31 + k * 14, 97, 15, ink)); return v;
  }
  function word(v, ch, cx, y, z, c) { const g = GLY.px[ch], x0 = Math.round(cx - g.w / 2); g.r.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') v.set(x0 + i, Math.round(y) - 1 - j, z, c); })); }
}

// ===== 碰撞圖：10 公分一格。h 地面高度；near 離矮障礙的距離；tall 離高障礙的距離；top 可以放東西的檯面高度
export function collision(lot) {
  const { g, ghost, blocks, X, Z, Y } = lot, x0 = -6, z0 = -4, nx = 400, nz = 310, st = c2;
  const N = nx * 2, M = nz * 2, solid = (i, j, k) => g.get(i, j, k) || (g.in(i, j, k) && ghost[g.i(i, j, k)]);
  const H = new Float32Array(N * M), lo = new Uint8Array(N * M), hi = new Uint8Array(N * M), T = new Float32Array(N * M);
  for (let c = 0; c < M; c++) for (let a = 0; a < N; a++) {
    const i = X(x0 + (a + .5) * st), k = Z(z0 + (c + .5) * st), q = a + N * c; let h = 0;
    for (let j = Y(.4); j >= Y(-.4); j--) if (solid(i, j, k)) { h = ORG[1] + (j + 1) * c2; break; }
    if (h > .32) h = .3; H[q] = h; let t = 0;
    for (let j = Y(h + .3); j < Y(h + 1.8); j++) if (solid(i, j, k)) { const y = ORG[1] + (j + 1) * c2 - h; lo[q] = 1; if (y > .8) hi[q] = 1; if (y < 1.35) t = y + h; }
    T[q] = lo[q] ? t : h;
  }
  for (const [x, z, r] of blocks) for (let c = 0; c < M; c++) { const pz = z0 + (c + .5) * st; if (Math.abs(pz - z) > r) continue; for (let a = 0; a < N; a++) if (Math.hypot(x0 + (a + .5) * st - x, pz - z) < r) lo[a + N * c] = hi[a + N * c] = 1; }
  // 走不到的地方當成障礙
  const E = L.EDGE; for (let c = 0; c < M; c++) for (let a = 0; a < N; a++) { const x = x0 + (a + .5) * st, z = z0 + (c + .5) * st; if (x < E.x0 || x > E.x1 || z < E.z0) lo[a + N * c] = hi[a + N * c] = 1; }
  const edt = f => { const D = new Float32Array(N * M).fill(1e6); const INF = 1e6; for (let q = 0; q < N * M; q++) if (f[q]) D[q] = 0; const pass = (n, get, set) => { const d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1); for (let i = 0; i < n; i++) d[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { s = ((d[q] + q * q) - (d[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + d[v[k]]); } }; for (let a = 0; a < N; a++) pass(M, i => D[a + N * i], (i, x) => { D[a + N * i] = x; }); for (let c = 0; c < M; c++) pass(N, i => D[i + N * c], (i, x) => { D[i + N * c] = x; }); return D; };
  const sd = f => { const inv = f.map(x => x ? 0 : 1), a = edt(f), b2 = edt(inv); return a.map((x, i) => (Math.sqrt(x) - Math.sqrt(b2[i])) * st); };
  const A = sd(lo), B = sd(hi), out = { x0, z0, nx, nz, cell: .1, h: new Uint8Array(nx * nz), near: new Uint8Array(nx * nz), tall: new Uint8Array(nx * nz), top: new Uint8Array(nx * nz) };
  for (let c = 0; c < nz; c++) for (let a = 0; a < nx; a++) { const q = [0, 1, N, N + 1].map(o => a * 2 + N * c * 2 + o), av = (F) => (F[q[0]] + F[q[1]] + F[q[2]] + F[q[3]]) / 4, e = a + nx * c; out.h[e] = Math.round(Math.max(...q.map(o => H[o])) * 100); out.near[e] = Math.max(0, Math.min(255, Math.round(av(A) * 50 + 100))); out.tall[e] = Math.max(0, Math.min(255, Math.round(av(B) * 50 + 100))); out.top[e] = Math.round(Math.max(...q.map(o => T[o])) * 100); }
  return out;
}
