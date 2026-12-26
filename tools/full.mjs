// 標題畫面才看得到的東西：屋頂、完整的前牆、鐵捲門、遮雨棚，以及遠方的田、山、鄰居和樹
import { Vox, P, CLS, U, Quads, meshVox, packQuad, rng, h3, vnoise } from './vox.mjs';
import * as I from './props.mjs';
import * as L from '../js/layout.js';
import { ORG, GLY } from './lot.mjs';
const { C, wood } = I, { FLOOR, HW, HD, WALL } = L, c2 = .05;
export const FAR = { s: .25, o: [-110, -.55, -150] };      // 遠景：每格 25 公分

// 高低起伏的地面：H 高度（格）、K 顏料，只輸出頂面和看得到的側面
function heightMesh(H, K, nx, nz, out, base = [0, 0, 0], skip = null) {
  const at = (x, z) => x < 0 || z < 0 || x >= nx || z >= nz ? 0 : H[x + nx * z], key = new Int32Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) key[i] = skip && skip[i] ? 0 : (H[i] << 14 | K[i]);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const k = key[x + nx * z]; if (!k) continue; let w = 1, h = 1; while (x + w < nx && w < 256 && key[x + w + nx * z] === k) w++; o: while (z + h < nz && h < 256) { for (let t = 0; t < w; t++) if (key[x + t + nx * (z + h)] !== k) break o; h++; } for (let q = 0; q < h; q++) for (let t = 0; t < w; t++) key[x + t + nx * (z + q)] = 0; packQuad(out, base[0] + x, base[1] + H[x + nx * z] - 1, base[2] + z, false, w, h, 2, 255, K[x + nx * z]); }
  // 面向 +z 與左右的側面
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const a = H[x + nx * z], b = at(x, z + 1); if (a <= b || (skip && skip[x + nx * z])) continue; const id = K[x + nx * z]; let w = 1; while (x + w < nx && w < 256 && H[x + w + nx * z] === a && at(x + w, z + 1) === b && K[x + w + nx * z] === id && !(skip && skip[x + w + nx * z])) w++; for (let y = b; y < a; y += 255) packQuad(out, base[0] + x, base[1] + y, base[2] + z, false, w, Math.min(255, a - y), 4, 255, id); x += w - 1; }
  for (const [dx, dir] of [[1, 0], [-1, 1]]) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) { const a = H[x + nx * z], b = at(x + dx, z); if (a <= b || (skip && skip[x + nx * z])) continue; const id = K[x + nx * z]; let w = 1; while (z + w < nz && w < 256 && H[x + nx * (z + w)] === a && at(x + dx, z + w) === b && K[x + nx * (z + w)] === id && !(skip && skip[x + nx * (z + w)])) w++; packQuad(out, base[0] + x, base[1] + b, base[2] + z, false, w, Math.min(255, a - b), dir, 255, id); z += w - 1; }
}

export function buildFull(lot) {
  const up = new Quads(), far = new Quads(), skirt = new Quads();
  // ===== 房子上半部（5 公分方塊）
  const o = [-1.6, 0, -1.6], v = new Vox(624, 190, 392), X = x => Math.round((x - o[0]) / c2), Y = y => Math.round((y - o[1]) / c2), Z = z => Math.round((z - o[2]) / c2), b = (x0, y0, z0, x1, y1, z1, c) => v.box(X(x0), Y(y0), Z(z0), X(x1), Y(y1), Z(z1), c);
  const BR = P('#b5553a', { cls: CLS.BRICK, c2: '#d8b79a', j: 3 }), PLA = P('#f3dfb8', { cls: CLS.PLASTER, j: 1 }), TEAL = P('#3f8f84', { cls: CLS.PLASTER, j: 1 }), TR = wood('#5f8f7c', 0, 2), top = FLOOR + WALL;
  // 前牆：先補滿，再開窗開門
  v.each(X(0), Y(FLOOR), Z(HD - .4), X(HW), Y(top), Z(HD), (i, j, k) => { const x = o[0] + (i + .5) * c2, y = o[1] + (j + .5) * c2 - FLOOR; if (y < .55) return undefined; if (y < .9 && L.WINDOWS.some(w => w.w === 'front' && x > w.a - .1 && x < w.a + 2.5)) return undefined; return y < .9 ? BR : y < 1.0 ? TEAL : y > WALL - .15 ? TEAL : PLA; });
  for (const [x0, x1] of [[0, .5], [27.5, 28], [19.0, 19.5], [7.0, 7.5]]) v.each(X(x0), Y(FLOOR), Z(HD - .4), X(x1), Y(top), Z(HD + .08), (i, j) => (o[1] + (j + .5) * c2 - FLOOR < .55 ? undefined : BR));
  for (const w of L.WINDOWS) if (w.w === 'front') { const t = L.WTYPE[w.t]; b(w.a, FLOOR + t.sill, HD - .4, w.a + t.len, FLOOR + t.top, HD, 0); b(w.a - .15, FLOOR + t.top, HD, w.a + t.len + .15, FLOOR + t.top + .15, HD + .35, TEAL); b(w.a - .15, FLOOR + t.top + .15, HD, w.a + t.len + .15, FLOOR + t.top + .2, HD + .4, C.whited); }
  b(11.75, FLOOR, HD - .4, 14.45, FLOOR + 2.65, HD, 0); b(20.6, FLOOR, HD - .4, 25.4, FLOOR + 2.4, HD, 0);
  // 鐵捲門
  const SH = [P('#9fb8c4', { cls: CLS.METAL, j: 1 }), P('#7f99a7', { cls: CLS.METAL, j: 1 })]; b(20.6, FLOOR, HD - .3, 25.4, FLOOR + 2.4, HD - .2, (i, j) => SH[j % 4 === 0 ? 1 : 0]); b(20.4, FLOOR + 2.4, HD - .4, 25.6, FLOOR + 2.65, HD + .15, P('#6f8996', { cls: CLS.METAL, j: 1 }));
  [...'車庫前請勿停車'].forEach((ch, n) => { const g = GLY.px[ch], x0 = X(20.98 + n * .62), y0 = Y(FLOOR + 1.72); g.r.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') v.set(x0 + i, y0 - j, Z(HD - .2) - 1, P('#c8281f', { j: 1 })); })); });
  // 山牆（兩側三角形）
  const RZ = 7.5, SL = .38, eave = 1.05, ry = z => top + (RZ + eave - Math.abs(z - RZ)) * SL - eave * SL;
  for (const [x0, x1] of [[0, .4], [27.6, 28]]) v.each(X(x0), Y(top), 0, X(x1), v.ny, v.nz, (i, j, k) => { const z = o[2] + (k + .5) * c2, y = o[1] + (j + .5) * c2; return z > 0 && z < HD && y < ry(z) ? BR : undefined; });
  // 屋瓦：一壟一壟的紅瓦，每片都有一點色差
  const RT = ['#c4502f', '#b54426', '#d06440', '#a83c22'].map(c => P(c, { cls: CLS.ROOF, j: 3 })), x0 = X(-.85), x1 = X(28.85);
  const rf = new Vox(624, 190, 392), RL = ['#8f3a21', '#84321b', '#9a4529', '#7a2c17'].map(c => P(c, { cls: CLS.ROOF, j: 2 }));   // 屋瓦另外轉面：不算角落陰影，凹槽直接用深色，面數少很多
  for (let k = Z(RZ); k < Z(HD + eave); k++) { const z = o[2] + (k + .5) * c2, s = Math.floor((k - Z(RZ)) / 7), lap = Math.floor(((k - Z(RZ)) % 7) / 3.5); for (let i = x0; i < x1; i++) { const m = ((i - x0) % 6 + 6) % 6, tile = Math.floor((i - x0) / 6), pk = Math.floor(h3(tile, s, 5) * 3.6) % 4, id = m < 4 ? RT[pk] : RL[pk], y = Math.round((ry(o[2] + (k - (k - Z(RZ)) % 7 + 3.5) * c2) - o[1]) / c2) + (m < 4 ? 1 : 0) - (lap ? 1 : 0); for (let j = y - 3; j <= y; j++) rf.set(i, j, k, j === y - 3 ? C.w2 : id); } }
  for (let i = x0; i < x1; i++) v.box(i, Y(ry(HD + eave)) - 5, Z(HD + eave) - 1, i + 1, Y(ry(HD + eave)) - 2, Z(HD + eave), C.w1);
  // 屋脊：白灰脊，兩端翹起來
  const rt = Y(ry(RZ)); for (let i = x0 - 4; i < x1 + 4; i++) { const e = Math.max(0, 1 - Math.min(i - x0 + 4, x1 + 4 - i) / 46), h = 5 + Math.round(e * e * 15); v.box(i, rt - 2, Z(RZ) - 4, i + 1, rt + h, Z(RZ) + 4, P('#efe6d2', { cls: CLS.PLASTER, j: 1 })); v.box(i, rt + h, Z(RZ) - 5, i + 1, rt + h + 2, Z(RZ) + 5, RT[1]); if (i % 12 < 6) v.box(i, rt + 1, Z(RZ) + 4, i + 1, rt + 3, Z(RZ) + 5, C.mintd); }
  // 遮雨棚
  const A1 = P('#2f9a78', { cls: CLS.CLOTH, j: 1 }), A2 = P('#f6efdc', { cls: CLS.CLOTH, j: 1 }); for (let k = Z(HD); k < Z(17.0); k++) { const y = Y(2.98 - (o[2] + k * c2 - HD) * .16); for (let i = X(10.5); i < X(15.7); i++) { const c = Math.floor((i - X(10.5)) / 8) % 2 ? A2 : A1; v.set(i, y, k, c); if (k === Z(17.0) - 1) { const q = (i - X(10.5)) % 8, d = q === 0 || q === 7 ? 3 : 5; for (let j = 1; j < d; j++) v.set(i, y - j, k, c); } } } for (const x of [10.7, 15.4]) b(x, 0, 16.8, x + .1, 2.7, 16.9, C.steel);
  const st = v.bounds(); void st; const base = [0, 1, 2].map(i => Math.round((o[i] - ORG[i]) / U)); meshVox(v, up, { coarse: 1, base, dirs: [0, 1, 2, 4], ground: 0 }); meshVox(rf, up, { coarse: 1, base, dirs: [0, 1, 2, 4], flat: true });

  // ===== 遠景（25 公分方塊）
  const nx = 1000, nz = 640, H = new Uint16Array(nx * nz), K = new Uint16Array(nx * nz), skip = new Uint8Array(nx * nz), wx = i => FAR.o[0] + (i + .5) * FAR.s, wz = k => FAR.o[2] + (k + .5) * FAR.s;
  const gold = ['#d9a834', '#cf9a2a', '#e2b645'].map(c => P(c, { cls: CLS.LEAF, j: 4 })), green = ['#6fa23c', '#5f9335', '#7fb046'].map(c => P(c, { cls: CLS.LEAF, j: 4 })), mud = P('#7a5a38', { cls: CLS.GROUND, c2: '#5f4529', j: 4 }), stub = P('#a3834f', { cls: CLS.GROUND, c2: '#8a6b3c', j: 4 }), pond = P('#8fa7b8', { cls: CLS.METAL, j: 1 }), grs = P('#5a8f3a', { cls: CLS.GROUND, c2: '#74a845', j: 4 }), road = P('#8c8779', { cls: CLS.CONCRETE, c2: '#77726a', p: 1, j: 2 });
  const hillC = ['#4f7f4a', '#46744a', '#3d6a4c', '#4a7857'].map(c => P(c, { cls: CLS.LEAF, j: 5 })), rock = P('#6d6a58', { cls: CLS.GROUND, c2: '#5c5848', j: 4 });
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = wx(i), z = wz(k), q = i + nx * k; let h = 2, id = grs; if (x > -8 && x < 36 && z > -7 && z < 26) { skip[q] = 1; H[q] = 2; K[q] = grs; continue; }
    const d = Math.hypot(Math.max(-8 - x, 0, x - 36), Math.max(-7 - z, 0, z - 26));
    if (z > 26) { id = grs; } else if (z > 19.6 && z < 26) { id = road; }
    else {
      const px = Math.floor((x + 200) / 15.2), pz = Math.floor((z + 300) / 9.6), fx = (x + 200) - px * 15.2, fz = (z + 300) - pz * 9.6, t = h3(px, 7, pz);
      if (fx < .8 || fz < .6) id = mud; else { const near = d < 34 && z < 19; if (t < .56) { id = gold[Math.floor(h3(i >> 2, 1, k) * 3)]; h = near ? 5 + (h3(Math.floor((i + (h3(3, k, 1) * 9 | 0)) / 5), 2, k) > .55 ? 1 : 0) : 5; if (!near) id = gold[0]; } else if (t < .8) { id = near ? green[Math.floor(h3(i >> 2, 1, k) * 3)] : green[0]; h = near ? 4 + (h3(i >> 2, 2, k) > .5 ? 1 : 0) : 4; } else if (t < .9) { id = pond; h = 2; } else { id = stub; h = k % 3 === 0 && near ? 3 : 2; } }
    }
    // 山
    const dz = -62 - z; if (dz > 0) { const n = vnoise(x * .021 + 3, 1, z * .021) * .62 + vnoise(x * .055, 9, z * .055) * .28 + vnoise(x * .16, 4, z * .16) * .1, e = Math.min(1, dz / 46), a = Math.max(0, n - .2) * 46 * e * (1 - .35 * Math.exp(-((x - 14) ** 2) / 900)); if (a > .8) { const s = 3; const Hq = Math.floor(a / FAR.s / s) * s + 2; if (Hq > h) { h = Hq; id = vnoise(x * .3, 2, z * .3) > .9 ? rock : hillC[Math.floor(vnoise(x * .11, 7, z * .11) * 3.99)]; } } }
    H[q] = h; K[q] = id;
  }
  // 山用 1 公尺大格，面數少
  for (let k = 0; k + 4 <= nz; k += 4) for (let i = 0; i + 4 <= nx; i += 4) { if (wz(k) > -62) continue; const q = i + nx * k; for (let c = 0; c < 4; c++) for (let a = 0; a < 4; a++) { H[q + a + nx * c] = H[q]; K[q + a + nx * c] = K[q]; } }
  heightMesh(H, K, nx, nz, far, [0, 0, 0], skip);
  // 遊戲畫面四個角落只需要平的地
  const S = new Uint16Array(nx * nz).fill(2); heightMesh(S, K, nx, nz, new Quads(), [0, 0, 0], skip);
  { const put = (ax, az, bx, bz, id, y = 1) => { const i0 = Math.round((ax - FAR.o[0]) / FAR.s), i1 = Math.round((bx - FAR.o[0]) / FAR.s), k0 = Math.round((az - FAR.o[2]) / FAR.s), k1 = Math.round((bz - FAR.o[2]) / FAR.s); for (let k = k0; k < k1; k += 256) for (let i = i0; i < i1; i += 256) packQuad(skirt, i, y, k, false, Math.min(256, i1 - i), Math.min(256, k1 - k), 2, 255, id); }; { const g2 = P('#b88c30', { cls: CLS.LEAF, j: 7 }); put(-60, -50, 88, -7, g2, 4); const k = Math.round((-7 - FAR.o[2]) / FAR.s) - 1; for (let i = Math.round((-60 - FAR.o[0]) / FAR.s), e = Math.round((88 - FAR.o[0]) / FAR.s); i < e; i += 256) packQuad(skirt, i, 1, k, false, Math.min(256, e - i), 4, 4, 255, g2); } put(-60, -7, -8, 19.5, grs); put(36, -7, 88, 19.5, grs); put(-60, 19.5, -8, 26, road); put(36, 19.5, 88, 26, road); put(-60, 26, 88, 60, grs); }
  // 樹、鄰居房子、電線桿
  const r = rng(77), tc = [C.leafA, C.leafB, C.leafC], obj = (m, x, z, y = 2) => meshVox(m, far, { base: [Math.round((x - FAR.o[0]) / FAR.s - m.nx / 2), y, Math.round((z - FAR.o[2]) / FAR.s - m.nz / 2)], flat: true, dirs: [0, 1, 2, 4] });
  const tree = s => { const m = new Vox(22, 30, 22), q = rng(s), h = 8 + q() * 5; m.box(10, 0, 10, 12, h, 12, C.brown); for (let n = 0; n < 6; n++) m.ell(11 + (q() - .5) * 9, h + q() * 8, 11 + (q() - .5) * 9, 4 + q() * 3, 3.4 + q() * 2, 4 + q() * 3, tc[Math.floor(q() * 3)]); return m; }, trees = [1, 2, 3, 4].map(tree);
  for (let n = 0; n < 70; n++) { const x = -100 + r() * 228, z = -58 + r() * 74; if (x > -13 && x < 41 && z > -14) continue; obj(trees[n % 4], x, z); }
  const house = s => { const q = rng(s), w = 30 + Math.floor(q() * 16), d = 20, h = q() < .5 ? 13 : 24, m = new Vox(w + 4, h + 14, d + 4), wl = P(['#efe2c6', '#e6d3b5', '#d9dcd2', '#e9c9ae'][Math.floor(q() * 4)], { cls: CLS.PLASTER, j: 1 }), rf = P(['#b9502f', '#3f6f8f', '#a8482a'][Math.floor(q() * 3)], { cls: CLS.ROOF, j: 3 }), win = P('#4a5a66', { cls: CLS.METAL, j: 1 }), lit = P('#ffd98a', { cls: CLS.LAMP, e: 6, p: 1, j: 0 }); m.box(2, 0, 2, w + 2, h, d + 2, wl); for (let f = 0; f * 11 + 4 < h; f++) for (let x = 5; x < w - 3; x += 8) m.box(x, f * 11 + 4, d + 1, x + 4, f * 11 + 9, d + 2, q() < .35 ? lit : win); m.box(Math.floor(w / 2), 0, d + 1, Math.floor(w / 2) + 4, 8, d + 2, C.w2); for (let j = 0; j < 11; j++) m.box(1, h + Math.floor(j * .5), 1 + j, w + 3, h + 1 + Math.floor(j * .5), d + 3 - j, rf); return m; };
  [[-34, -20, 1], [-52, -34, 2], [-30, 8, 3], [56, -16, 4], [74, -30, 5], [60, 9, 6], [30, -44, 7], [4, -50, 8], [-72, -6, 9], [92, -8, 10], [-14, -36, 11], [48, -52, 12]].forEach(([x, z, s]) => obj(house(s), x, z));
  { const m = new Vox(17, 36, 3); m.box(8, 0, 1, 9, 36, 2, C.grey); m.box(2, 31, 1, 15, 32, 2, C.w2); m.box(4, 27, 1, 13, 28, 2, C.w2); for (const x of [2, 14, 8]) m.set(x, 32, 1, C.white); for (let n = 0; n < 7; n++) obj(m, -84 + n * 32, -24); }

  // ===== 標題畫面的植物：兩側院子、前景花田、遠一點的樹
  const g = {}, add = p => (g[p.m] ||= []).push([p.x, p.y, p.z, p.yaw, p.s, p.sw, p.t]);
  for (const p of lot.plants) { const big = /^(banana|palm|tree|bush|bougain|sunfl)/.test(p.m); if (!big && (p.z < 3 || /^rice/.test(p.m))) continue; add(p); }
  const q = rng(909), FL = ['Red', 'Blue', 'Yel', 'Wht', 'Pnk']; for (let z = 26.3; z < 37; z += .34) for (let x = -11; x < 39; x += .34) { const px = x + (q() - .5) * .34, pz = z + (q() - .5) * .34, f = vnoise(px * .33 + 3, 2, pz * .33); if (q() > .86) continue; add({ m: q() < .1 ? 'grassDry' : 'grass' + (1 + Math.floor(q() * 4)), x: px, y: -.05, z: pz, yaw: q() * 6.28, s: .85 + q() * .55, sw: 1, t: .92 + q() * .18 }); if (q() < f * 1.15 - .22) add({ m: 'fl' + FL[Math.floor(vnoise(px * .24, 8, pz * .24) * 2.6 + q() * 2.4) % 5], x: px + .07, y: -.05, z: pz + .05, yaw: q() * 6.28, s: .95 + q() * .5, sw: 1, t: 1 }); }
  [[-9.5, 27.5, 'banana1', 1.1], [36.5, 28, 'sunfl', 1.1], [35.4, 28.6, 'sunfl', 1], [37.4, 28.8, 'sunfl', 1.2], [-8.4, 28.6, 'sunfl', 1], [40, 21, 'palm', 1.1], [-13, 18.6, 'palm', 1.15], [-11, 6, 'tree', 1.2], [40, 3, 'tree', 1.25]].forEach(([x, z, m, s]) => add({ m, x, y: 0, z, yaw: q() * 6.28, s, sw: 1, t: 1 }));
  const groups = []; let n = 0; for (const [m, l] of Object.entries(g)) { groups.push([m, n, l.length]); n += l.length; } const data = new Float32Array(n * 7); n = 0; for (const l of Object.values(g)) for (const e of l) { data.set(e, n * 7); n++; }
  return { quads: [up], far: [far], skirt: [skirt], meta: { ridge: ry(RZ) + .3, far: FAR }, plants: { data, groups } };
}
