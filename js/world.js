// 颱風天守家：微方塊世界（場景生成、方塊編輯、碰撞）
// ---------- palette: [r,g,b (sRGB), flag]  flags: 0 normal 1 glass 2 emissive 3 metal 4 roof(cutaway) 6 tiled floor
export const PAL = [];
function P(i, r, g, b, f = 0) { PAL[i] = [r, g, b, f]; }
P(0, 0, 0, 0);
P(1, .36, .55, .22, 16 * 7);      // grass
P(2, .45, .33, .22);      // dirt
P(3, .25, .25, .26, 16 * 8);      // asphalt
P(4, .63, .61, .57, 16 * 6);      // forecourt concrete
P(5, .91, .87, .78, 16 * 9);      // interior plaster A
P(6, .86, .88, .86, 16 * 9);      // interior plaster B
P(7, .74, .31, .21, 4);   // roof tile A
P(8, .56, .22, .15, 4);   // roof tile A overlap line
P(9, .72, .86, .92, 1);   // glass
P(10, .17, .18, .19, 3);  // iron window grille (鐵窗)
P(11, .56, .39, .23, 16 * 5);     // wood furniture
P(12, .86, .83, .77, 16 * 3);  // 60 cm floor tiles
P(13, .52, .52, .50);     // gutter concrete
P(14, .26, .26, .27, 3);  // gutter grate
P(15, .34, .42, .62);     // sofa
P(16, .93, .91, .86);     // bed sheet
P(17, .92, .93, .94);     // white appliance
P(18, .76, .76, .73);     // counter top
P(19, .26, .46, .18);     // leaves
P(20, .71, .41, .26);     // terracotta pot
P(21, .76, .12, .10);     // scooter red
P(22, .46, .56, .63, 3);  // metal sheet (鐵皮)
P(23, .86, .76, .51);     // sand
P(24, .09, .09, .10);     // black (TV, tyres, seat)
P(25, 1.0, .92, .74, 4);  // ceiling light fixture (hidden in cutaway)
P(26, .36, .26, .17);     // tree trunk
P(27, .76, .78, .79, 3);  // aluminium frame
P(28, .36, .26, .19);     // front door
P(29, .36, .38, .41, 4);  // roof tile B
P(30, .27, .28, .31, 4);  // roof tile B overlap line
P(31, .50, .36, .22, 4);  // roof battens / rafters
P(32, .91, .86, .73, 4);  // gable wall A
P(33, .70, .80, .86, 4);  // gable wall B
P(34, .60, .58, .55, 16 * 6);     // concrete
P(35, .88, .67, .10);     // generator frame
P(36, .72, .10, .08);     // gas can
P(37, .69, .69, .67);     // utility pole
P(38, .52, .21, .14, 4);  // ridge cap A
P(39, .25, .26, .29, 4);  // ridge cap B
P(40, .82, .88, .90, 16 * 4);  // 30 cm wet-area tiles
P(41, .40, .27, .16, 16 * 5);     // dark wood headboard
P(42, .87, .89, .91, 1);  // frosted glass
P(43, .30, .31, .33);     // generator engine
P(44, .90, .89, .86, 4);  // ceiling boards
P(45, .74, .66, .47);     // sandbag cloth
P(46, .62, .46, .28);     // board planks over windows
P(47, .55, .14, .10, 16 * 5);     // 神明桌 red lacquered wood
P(48, 1.0, .18, .12, 2);  // 神明燈 red light
P(49, .80, .82, .84, 3);  // stainless steel (incense burner, water tank)
P(50, .52, .55, .57, 3);  // galvanised metal (shutter box, shelf, mailbox)
P(51, .62, .66, .70, 4);  // sheet-metal canopy (hidden in cutaway, like the roof)
P(52, .42, .44, .46, 3);  // steel posts
P(53, .86, .85, .80);     // air-conditioner outdoor unit
P(54, .86, .68, .22);     // gilded figure
P(55, .92, .30, .26);     // calendar
P(56, .78, .60, .45, 16 * 1);  // house A outside: 二丁掛 brick-look tiles
P(57, .55, .72, .84, 16 * 2);  // house B outside: mosaic tiles
P(58, .80, .08, .06);     // 春聯 red paper
P(59, .10, .28, .62);     // house-number plate
P(60, .90, .90, .86);     // white road edge line
P(61, .30, .52, .78);     // laundry: blue cloth
P(62, .92, .80, .30);     // laundry: yellow cloth
// plants (flag 5): drawn as voxels, but people walk through them
P(63, .34, .57, .20, 5);  // grass blade
P(64, .52, .60, .24, 5);  // dry grass blade
P(65, .58, .60, .24, 5);  // rice stalk
P(66, .88, .68, .22, 5);  // ripe rice ear
P(67, .30, .24, .16);     // paddy mud
P(69, .86, .16, .14, 5);  // flower red
P(70, .95, .82, .20, 5);  // flower yellow
P(71, .95, .95, .92, 5);  // flower white
P(72, .62, .36, .80, 5);  // flower purple
export const S2L = x => Math.pow(x, 2.2);
export const palData = new Float32Array(96 * 4);
PAL.forEach((p, i) => { palData[i * 4] = S2L(p[0]); palData[i * 4 + 1] = S2L(p[1]); palData[i * 4 + 2] = S2L(p[2]); palData[i * 4 + 3] = p[3]; });
export const ROOFISH = new Set([7, 8, 25, 29, 30, 31, 32, 33, 38, 39, 44, 51]);

// ---------- world
export const W = 62, H = 9, D = 53, GROUND = 0.6, FLOOR = 0.9, EAVE = 3.9;
// street runs along x; house B (team 1) north of it, house A (team 0) south of it, fronts facing the street
export const STREET = [23.0, 29.0];
const HOUSES = [
  { id: 0, ox: 6, oz: 34.0, flip: false, wall: 5, ext: 56, gable: 32, tile: 7, tileEdge: 8, ridge: 38 },
  { id: 1, ox: 6, oz: 18.0, flip: true, wall: 6, ext: 57, gable: 33, tile: 29, tileEdge: 30, ridge: 39 },
];
// ---- sparse voxel storage: the world is split into 8x8x8 bricks; only bricks that contain something are stored.
// bidx[brick] = 0 (empty) or pool slot + 1; pool holds 512 bytes per stored brick.
export let vs = 0.05, NX, NY, NZ, BX, BY, BZ, bidx, pool, poolCount = 0, hmap;
export let tiles = [], peelOrder = [], windows = [], lamps = [];
export let houses = [];
let building = false;
const dirtyBricks = new Set();
export function takeDirty() { if (!dirtyBricks.size) return null; const d = [...dirtyBricks]; dirtyBricks.clear(); return d; }

export const idx = (i, j, k) => i + NX * (j + NY * k);
const unIdx = b => { const i = b % NX, r = (b - i) / NX, j = r % NY; return [i, j, (r - j) / NY]; };
function alloc() {
  if ((poolCount + 1) * 512 > pool.length) { const np = new Uint8Array(pool.length * 2); np.set(pool); pool = np; }
  return ++poolCount;
}
export function vget(i, j, k) {
  if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return 0;
  const s = bidx[(i >> 3) + BX * ((j >> 3) + BY * (k >> 3))];
  return s ? pool[(s - 1) * 512 + (i & 7) + 8 * ((j & 7) + 8 * (k & 7))] : 0;
}
export function vset(i, j, k, m) {
  if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return;
  const bi = (i >> 3) + BX * ((j >> 3) + BY * (k >> 3));
  let s = bidx[bi];
  if (!s) { if (!m) return; s = alloc(); bidx[bi] = s; }
  pool[(s - 1) * 512 + (i & 7) + 8 * ((j & 7) + 8 * (k & 7))] = m;
  if (!building) dirtyBricks.add(bi);
}
export const getL = b => { const [i, j, k] = unIdx(b); return vget(i, j, k); };
export const setL = (b, m) => { const [i, j, k] = unIdx(b); vset(i, j, k, m); };
export function fillBox(x0, y0, z0, x1, y1, z1, m, list) {
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (y0 > y1) [y0, y1] = [y1, y0];
  if (z0 > z1) [z0, z1] = [z1, z0];
  let i0 = Math.round(x0 / vs), j0 = Math.round(y0 / vs), k0 = Math.round(z0 / vs);
  let i1 = Math.max(i0 + 1, Math.round(x1 / vs)), j1 = Math.max(j0 + 1, Math.round(y1 / vs)), k1 = Math.max(k0 + 1, Math.round(z1 / vs));
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); k0 = Math.max(0, k0);
  i1 = Math.min(NX, i1); j1 = Math.min(NY, j1); k1 = Math.min(NZ, k1);
  for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    vset(i, j, k, m);
    if (list) list.push(i + NX * (j + NY * k));
  }
}
function sphere(cx, cy, cz, r, m, holes) {
  const i0 = Math.floor((cx - r) / vs), i1 = Math.ceil((cx + r) / vs);
  const j0 = Math.floor((cy - r) / vs), j1 = Math.ceil((cy + r) / vs);
  const k0 = Math.floor((cz - r) / vs), k1 = Math.ceil((cz + r) / vs);
  for (let k = Math.max(0, k0); k < Math.min(NZ, k1); k++)
    for (let j = Math.max(0, j0); j < Math.min(NY, j1); j++)
      for (let i = Math.max(0, i0); i < Math.min(NX, i1); i++) {
        const dx = (i + .5) * vs - cx, dy = (j + .5) * vs - cy, dz = (k + .5) * vs - cz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / r;
        if (d > 1) continue;
        if (holes && d > 0.7 && hashJS(i, j, k) < holes) continue;
        vset(i, j, k, m);
      }
}
export function rand(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
export function hashJS(i, j, k) {
  let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) & 65535) / 65535;
}

// House builder. Local coords: lx 0..HW along the street, lz 0 (front wall, street side) .. HD (back wall).
// A large rural Taiwanese 平房 (28 x 15 m):
//   front row: 主臥 | 客廳（神明桌對著大門）| 臥室2 | 車庫兼工具間（鐵捲門）
//   back row : 廚房 | 餐廳 | 浴室 / 臥室3 | 洗衣間（後門通後院）
export const HW = 28, HD = 15;
export const ROOMS = {
  master: [0.2, 6.4, 0.2, 6.9], living: [6.6, 17.9, 0.2, 6.9], bed2: [18.1, 22.9, 0.2, 6.9], garage: [23.1, 27.8, 0.2, 6.9],
  kitchen: [0.2, 6.9, 7.1, 14.8], dining: [7.1, 17.9, 7.1, 14.8], bath: [18.1, 22.9, 7.1, 10.9], bed3: [18.1, 22.9, 11.1, 14.8], laundry: [23.1, 27.8, 7.1, 14.8],
};
function buildHouse(o) {
  const tw = (lx, lz) => [o.ox + lx, o.flip ? o.oz - lz : o.oz + lz];
  const hb = (lx0, y0, lz0, lx1, y1, lz1, m, list) => {
    const a = tw(lx0, lz0), b = tw(lx1, lz1);
    fillBox(a[0], y0, a[1], b[0], y1, b[1], m, list);
  };
  const wmap = (w, a, d) => w === 'front' ? [a, d] : w === 'back' ? [a, HD - d] : w === 'left' ? [d, a] : [HW - d, a];
  const wb = (w, a0, a1, y0, y1, d0, d1, m, list) => {
    const p = wmap(w, a0, d0), q = wmap(w, a1, d1);
    hb(p[0], y0, p[1], q[0], y1, q[1], m, list);
  };
  const f = Math.max(vs, 0.05), mid0 = 0.1 - vs / 2, mid1 = 0.1 + vs / 2;
  // foundation + floors
  hb(-0.05, GROUND - 0.1, -0.05, HW + 0.05, FLOOR, HD + 0.05, 34);
  hb(0.2, FLOOR - 0.1, 0.2, HW - 0.2, FLOOR, HD - 0.2, 12);
  hb(18.1, FLOOR - 0.1, 7.1, 22.9, FLOOR, 10.9, 40);           // bathroom tiles
  hb(23.1, FLOOR - 0.1, 0.2, 27.8, FLOOR, 6.9, 34);            // garage: plain concrete
  hb(23.1, FLOOR - 0.1, 7.1, 27.8, FLOOR, 14.8, 40);           // laundry: wet-area tiles
  // outer walls
  hb(0, FLOOR, 0, HW, EAVE, 0.2, o.wall);
  hb(0, FLOOR, HD - 0.2, HW, EAVE, HD, o.wall);
  hb(0, FLOOR, 0, 0.2, EAVE, HD, o.wall);
  hb(HW - 0.2, FLOOR, 0, HW, EAVE, HD, o.wall);
  // outside skin of the outer walls (and the exposed foundation)
  hb(0, GROUND, 0, HW, EAVE, vs, o.ext); hb(0, GROUND, HD - vs, HW, EAVE, HD, o.ext);
  hb(0, GROUND, 0, vs, EAVE, HD, o.ext); hb(HW - vs, GROUND, 0, HW, EAVE, HD, o.ext);
  // partitions
  hb(0, FLOOR, 6.9, HW, EAVE, 7.1, o.wall);          // front row | back row
  hb(6.4, FLOOR, 0, 6.6, EAVE, 7.0, o.wall);         // master | living
  hb(6.9, FLOOR, 7.0, 7.1, EAVE, HD, o.wall);        // kitchen | dining
  hb(17.9, FLOOR, 0, 18.1, EAVE, HD, o.wall);        // living/dining | bedrooms
  hb(22.9, FLOOR, 0, 23.1, EAVE, HD, o.wall);        // bedrooms | garage/laundry
  hb(18.0, FLOOR, 10.9, 23.0, EAVE, 11.1, o.wall);   // bath | bed3
  // interior doorways
  hb(6.4, FLOOR, 4.6, 6.6, 3.0, 5.5, 0);     // living -> master
  hb(6.6, FLOOR, 6.9, 10.6, 3.0, 7.1, 0);    // living -> dining: two wide openings, wall kept behind the 神明桌
  hb(14.0, FLOOR, 6.9, 17.9, 3.0, 7.1, 0);
  hb(17.9, FLOOR, 4.6, 18.1, 3.0, 5.5, 0);   // living -> bed2
  hb(6.9, FLOOR, 9.2, 7.1, 3.0, 10.9, 0);    // dining -> kitchen (wide)
  hb(17.9, FLOOR, 8.0, 18.1, 3.0, 8.8, 0);   // dining -> bath
  hb(17.9, FLOOR, 12.6, 18.1, 3.0, 13.5, 0); // dining -> bed3
  hb(23.9, FLOOR, 6.9, 25.4, 3.0, 7.1, 0);   // garage -> laundry
  // main door (open, swung inward; hinge on the right when facing it from outside) + step
  wb('front', 11.6, 13.0, FLOOR, 3.0, 0, 0.2, 0);
  { const hx = o.flip ? 13.0 - vs : 11.6; hb(hx, FLOOR, 0.2, hx + vs, FLOOR + 2.1, 1.5, 28); }
  wb('front', 11.55, 13.05, 3.0, 3.0 + f, mid0, mid1, 27);
  hb(11.3, GROUND, -0.45, 13.3, FLOOR - 0.15, 0, 34);
  // garage: rolling shutter opening (rolled up) with the shutter box above, and a concrete ramp
  wb('front', 23.6, 27.4, FLOOR, 3.2, 0, 0.2, 0);
  wb('front', 23.5, 27.5, 3.2, 3.6, -0.25, 0.2, 50);
  for (let n = 0; n < 4; n++) hb(23.6, GROUND + n * 0.075, -1.2 + n * 0.3, 27.4, GROUND + (n + 1) * 0.075, 0, 34);
  // laundry back door to the back yard (rural houses have one), swung inward and open
  wb('back', 25.0, 25.9, FLOOR, 3.0, 0, 0.2, 0);
  { const hx = 25.0; const a = wmap('back', hx, 0.2), b2 = wmap('back', hx + vs, 1.1); hb(a[0], FLOOR, a[1], b2[0], FLOOR + 2.1, b2[1], 28); }
  { const a = wmap('back', 24.8, -0.4), b2 = wmap('back', 26.1, 0); hb(a[0], GROUND, a[1], b2[0], FLOOR - 0.15, b2[1], 34); }

  // windows: aluminium frame, glass, iron grille (鐵窗) one voxel outside
  const win = (w, a0, a1, sillRel, topRel, glassMat, room) => {
    const y0 = FLOOR + sillRel, y1 = FLOOR + topRel;
    wb(w, a0, a1, y0, y1, 0, 0.2, 0);
    wb(w, a0, a1, y0, y0 + f, mid0, mid1, 27);
    wb(w, a0, a1, y1 - f, y1, mid0, mid1, 27);
    wb(w, a0, a0 + f, y0, y1, mid0, mid1, 27);
    wb(w, a1 - f, a1, y0, y1, mid0, mid1, 27);
    const am = (a0 + a1) / 2;
    wb(w, am - f / 2, am + f / 2, y0, y1, mid0, mid1, 27);
    const cells = [];
    wb(w, a0 + f, am - f / 2, y0 + f, y1 - f, mid0, mid1, glassMat, cells);
    wb(w, am + f / 2, a1 - f, y0 + f, y1 - f, mid0, mid1, glassMat, cells);
    const g0 = -vs, g1 = 0, e = 0.05;
    wb(w, a0 - e, a1 + e, y0 - e, y0 - e + vs, g0, g1, 10);
    wb(w, a0 - e, a1 + e, y1 + e - vs, y1 + e, g0, g1, 10);
    wb(w, a0 - e, a0 - e + vs, y0 - e, y1 + e, g0, g1, 10);
    wb(w, a1 + e - vs, a1 + e, y0 - e, y1 + e, g0, g1, 10);
    const sp = Math.max(0.15, vs * 2);
    for (let a = a0 + sp; a < a1 - vs; a += sp) wb(w, a, a + vs, y0, y1, g0, g1, 10);
    const mid = wmap(w, am, 0.1), out = wmap(w, am, -1);
    const c = tw(mid[0], mid[1]), c2 = tw(out[0], out[1]);
    windows.push({ house: o.id, wall: w, a0, a1, y0, y1, boarded: false, cells, mat: glassMat, center: [c[0], (y0 + y1) / 2, c[1]], out: [c2[0] - c[0], 0, c2[1] - c[1]], broken: false, room });
  };
  win('front', 2.0, 4.5, 0.9, 2.1, 9, '主臥');
  win('front', 8.0, 10.5, 0.9, 2.1, 9, '客廳');
  win('front', 14.5, 17.0, 0.9, 2.1, 9, '客廳');
  win('front', 19.5, 21.5, 0.9, 2.1, 9, '臥室');
  win('left', 2.0, 4.0, 0.9, 2.1, 9, '主臥');
  win('left', 10.0, 12.0, 0.9, 2.1, 9, '廚房');
  win('back', 1.5, 4.0, 1.1, 2.1, 9, '廚房');
  win('back', 9.0, 11.5, 0.9, 2.1, 9, '餐廳');
  win('back', 14.0, 16.5, 0.9, 2.1, 9, '餐廳');
  win('back', 19.5, 21.5, 0.9, 2.1, 9, '臥室');
  win('back', 26.4, 27.5, 1.2, 2.1, 42, '洗衣間');
  win('right', 2.5, 4.0, 1.4, 2.1, 42, '車庫');
  win('right', 8.5, 10.0, 1.2, 2.1, 9, '洗衣間');

  // ---- furniture (kept clear of windows and doorways)
  // 主臥: double bed against the back partition, wardrobe beside it, desk by the front corner
  hb(1.5, FLOOR, 4.8, 3.4, FLOOR + 0.45, 6.9, 11);
  hb(1.55, FLOOR + 0.45, 4.85, 3.35, FLOOR + 0.56, 6.75, 16);
  hb(1.55, FLOOR + 0.56, 6.25, 3.35, FLOOR + 0.66, 6.7, 17);           // pillows
  hb(1.5, FLOOR, 6.75, 3.4, FLOOR + 1.05, 6.9, 41);
  hb(0.2, FLOOR, 4.6, 0.8, FLOOR + 2.1, 6.8, 11);
  hb(4.8, FLOOR + 0.72, 0.2, 6.3, FLOOR + 0.78, 0.8, 11);
  hb(4.85, FLOOR, 0.25, 4.95, FLOOR + 0.72, 0.75, 11); hb(6.15, FLOOR, 0.25, 6.25, FLOOR + 0.72, 0.75, 11);
  // 客廳: 神明桌 against the back wall facing the main door, wooden sofa set, tea table, TV, shoe cabinet
  hb(11.2, FLOOR, 6.3, 13.4, FLOOR + 1.1, 6.88, 47);                    // 頂桌
  hb(11.4, FLOOR, 5.85, 13.2, FLOOR + 0.8, 6.3, 47);                    // 下桌
  hb(12.15, FLOOR + 1.1, 6.5, 12.45, FLOOR + 1.45, 6.75, 54);            // 神像 (small gilded figure)
  hb(11.6, FLOOR + 1.1, 6.45, 11.75, FLOOR + 1.35, 6.6, 48);            // 神明燈 (red)
  hb(12.85, FLOOR + 1.1, 6.45, 13.0, FLOOR + 1.35, 6.6, 48);
  hb(12.2, FLOOR + 0.8, 5.95, 12.4, FLOOR + 0.92, 6.15, 49);            // 香爐
  hb(6.6, FLOOR, 1.0, 7.4, FLOOR + 0.45, 3.6, 11);                      // wooden sofa seat
  hb(6.6, FLOOR + 0.45, 1.0, 6.8, FLOOR + 0.95, 3.6, 11);               // back
  hb(6.6, FLOOR + 0.45, 1.0, 7.4, FLOOR + 0.65, 1.15, 11); hb(6.6, FLOOR + 0.45, 3.45, 7.4, FLOOR + 0.65, 3.6, 11);
  hb(6.75, FLOOR + 0.45, 1.2, 7.35, FLOOR + 0.52, 3.4, 15);             // cushions
  hb(8.3, FLOOR, 1.6, 9.5, FLOOR + 0.42, 2.9, 11);                      // tea table
  hb(17.3, FLOOR, 1.3, 17.9, FLOOR + 0.5, 3.4, 11);                     // TV cabinet
  hb(17.75, FLOOR + 0.5, 1.6, 17.85, FLOOR + 1.25, 3.1, 24);             // TV
  hb(10.6, FLOOR, 0.2, 11.5, FLOOR + 1.0, 0.55, 11);                    // shoe cabinet by the door
  hb(14.0, FLOOR + 1.7, 6.88, 14.4, FLOOR + 2.2, 6.9, 55);              // wall calendar
  hb(9.6, FLOOR + 2.2, 6.88, 9.9, FLOOR + 2.5, 6.9, 17);                // wall clock
  // 臥室2
  hb(19.5, FLOOR, 4.9, 21.2, FLOOR + 0.45, 6.9, 11);
  hb(19.55, FLOOR + 0.45, 4.95, 21.15, FLOOR + 0.55, 6.8, 16);
  hb(19.5, FLOOR, 6.75, 21.2, FLOOR + 1.0, 6.9, 41);
  hb(22.3, FLOOR, 4.8, 22.9, FLOOR + 2.0, 6.8, 11);
  // 車庫兼工具間: scooter, workbench on the back wall, plank stack along the side wall, tool shelf
  hb(24.2, FLOOR + 0.25, 1.2, 24.6, FLOOR + 0.6, 2.6, 21);
  hb(24.25, FLOOR + 0.15, 1.5, 24.55, FLOOR + 0.25, 2.2, 24);
  hb(24.22, FLOOR + 0.6, 1.9, 24.58, FLOOR + 0.72, 2.6, 24);
  hb(24.2, FLOOR + 0.6, 1.2, 24.6, FLOOR + 0.95, 1.42, 21);
  hb(24.0, FLOOR + 0.95, 1.2, 24.8, FLOOR + 1.02, 1.35, 24);
  hb(24.3, FLOOR, 1.1, 24.5, FLOOR + 0.35, 1.5, 24); hb(24.3, FLOOR, 2.3, 24.5, FLOOR + 0.35, 2.7, 24);
  hb(25.2, FLOOR, 6.3, 27.6, FLOOR + 0.82, 6.88, 11);                   // workbench
  for (let n = 0; n < 5; n++) hb(27.2 + (n % 2) * 0.04, FLOOR + n * 0.07, 3.2, 27.75, FLOOR + n * 0.07 + 0.06, 5.6, 11);
  hb(23.2, FLOOR, 4.6, 23.6, FLOOR + 1.8, 6.6, 50);                     // metal tool shelf
  hb(23.25, FLOOR + 0.9, 4.7, 23.55, FLOOR + 1.0, 5.2, 36);
  // 廚房: counter under the window with sink and stove, fridge, rice cooker
  hb(0.2, FLOOR, 14.2, 4.6, FLOOR + 0.8, HD - 0.2, 11);
  hb(0.2, FLOOR + 0.8, 14.15, 4.6, FLOOR + 0.86, HD - 0.2, 18);
  hb(0.6, FLOOR + 0.62, 14.25, 1.4, FLOOR + 0.86, 14.7, 27);
  hb(0.7, FLOOR + 0.66, 14.35, 1.3, FLOOR + 0.86, 14.6, 0);
  hb(0.95, FLOOR + 0.86, 14.65, 1.05, FLOOR + 1.12, 14.75, 27);
  hb(3.2, FLOOR + 0.86, 14.3, 4.0, FLOOR + 0.92, 14.7, 24);             // gas stove
  hb(4.8, FLOOR, 14.1, 5.5, FLOOR + 1.75, 14.8, 17);                    // fridge
  hb(2.2, FLOOR + 0.86, 14.4, 2.5, FLOOR + 1.1, 14.7, 17);              // rice cooker
  // 餐廳: round table with stools, bowl cabinet, water dispenser
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = (i + .5) * vs, z = (k + .5) * vs;
    const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
    const d = Math.hypot(lx - 12.5, lz - 11.0);
    if (d < 0.9) fillBox(x - vs / 2, FLOOR + 0.72, z - vs / 2, x + vs / 2, FLOOR + 0.78, z + vs / 2, 11);
    if (d < 0.15) fillBox(x - vs / 2, FLOOR, z - vs / 2, x + vs / 2, FLOOR + 0.72, z + vs / 2, 11);
  }
  for (let a = 0; a < 6; a++) { const sx = 12.5 + Math.cos(a * Math.PI / 3) * 1.25, sz = 11.0 + Math.sin(a * Math.PI / 3) * 1.25; hb(sx - 0.15, FLOOR, sz - 0.15, sx + 0.15, FLOOR + 0.45, sz + 0.15, 20); }
  hb(7.1, FLOOR, 12.0, 7.6, FLOOR + 1.8, 14.0, 11);                     // bowl cabinet
  hb(17.4, FLOOR, 13.9, 17.85, FLOOR + 1.1, 14.6, 17);                  // water dispenser
  // 浴室 (interior room with exhaust fan): bathtub, toilet, sink
  hb(19.0, FLOOR, 10.2, 22.85, FLOOR + 0.55, 10.85, 17);
  hb(19.1, FLOOR + 0.2, 10.3, 22.75, FLOOR + 0.55, 10.75, 0);
  hb(22.2, FLOOR, 7.2, 22.8, FLOOR + 0.42, 7.8, 17);
  hb(22.25, FLOOR + 0.42, 7.15, 22.75, FLOOR + 0.8, 7.35, 17);
  hb(18.3, FLOOR + 0.7, 9.4, 18.75, FLOOR + 0.85, 9.9, 17); hb(18.45, FLOOR, 9.55, 18.6, FLOOR + 0.7, 9.75, 17);
  // 臥室3
  hb(20.6, FLOOR, 11.1, 22.85, FLOOR + 0.45, 12.1, 11);
  hb(20.65, FLOOR + 0.45, 11.15, 22.8, FLOOR + 0.55, 12.05, 16);
  hb(18.2, FLOOR + 0.72, 14.1, 19.3, FLOOR + 0.78, 14.8, 11);
  hb(18.25, FLOOR, 14.15, 18.35, FLOOR + 0.72, 14.75, 11); hb(19.15, FLOOR, 14.15, 19.25, FLOOR + 0.72, 14.75, 11);
  // 洗衣間: washing machine, laundry sink, shelves
  hb(23.3, FLOOR, 14.1, 24.0, FLOOR + 0.9, 14.8, 17);
  hb(24.2, FLOOR + 0.6, 14.2, 24.9, FLOOR + 0.85, 14.8, 40); hb(24.3, FLOOR + 0.65, 14.3, 24.8, FLOOR + 0.85, 14.7, 0);
  hb(27.3, FLOOR, 7.3, 27.8, FLOOR + 1.8, 8.3, 50);
  // ceiling lights, one per room
  for (const r of Object.values(ROOMS)) {
    const cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2;
    hb(cx - 0.2, EAVE - 0.1 - vs, cz - 0.2, cx + 0.2, EAVE - 0.1, cz + 0.2, 25);
    const a = tw(r[0], r[2]), b = tw(r[1], r[3]), c = tw(cx, cz);
    lamps.push({ house: o.id, pos: [c[0], EAVE - 0.3, c[1]], min: [Math.min(a[0], b[0]) - 0.05, FLOOR - 0.15, Math.min(a[1], b[1]) - 0.05], max: [Math.max(a[0], b[0]) + 0.05, EAVE, Math.max(a[1], b[1]) + 0.05] });
  }
  // ceiling, hidden together with the roof in cutaway view
  hb(0.2, EAVE - 0.1, 0.2, HW - 0.2, EAVE, HD - 0.2, 44);

  // ---- roof: tiles over battens/rafters, gable walls at both ends
  const half = HD / 2, ov = 0.5, slope = 0.4;
  const A = tw(-0.4, -ov), B = tw(HW + 0.4, HD + ov);
  const i0 = Math.round(Math.min(A[0], B[0]) / vs), i1 = Math.round(Math.max(A[0], B[0]) / vs);
  const k0 = Math.round(Math.min(A[1], B[1]) / vs), k1 = Math.round(Math.max(A[1], B[1]) / vs);
  const tmap = new Map();
  for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
    const x = (i + .5) * vs, z = (k + .5) * vs;
    const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
    const side = lz <= half ? 0 : 1;
    const e = side === 0 ? lz + ov : HD + ov - lz;
    const rb = EAVE - ov * slope + e * slope;
    const j0 = Math.floor(rb / vs);
    let j1 = Math.floor((rb + 0.12) / vs); if (j1 < j0 + 1) j1 = j0 + 1;
    const ridge = e > half + ov - 0.2;
    const ty = Math.floor(e / 0.3), tx = Math.floor((lx + 0.4) / 0.35);
    const edge = (e / 0.3 - ty) < Math.max(vs / 0.3, 0.2);
    const key = side * 100000 + ty * 1000 + tx;
    let t = null;
    if (!ridge) {
      t = tmap.get(key);
      if (!t) { t = { side, ty, tx, cells: [], min: [1e9, 1e9, 1e9], max: [-1, -1, -1], gone: false }; tmap.set(key, t); }
    }
    for (let j = j0; j <= j1 + (ridge ? 1 : 0); j++) {
      const b = idx(i, j, k);
      vset(i, j, k, ridge ? o.ridge : (edge ? o.tileEdge : o.tile));
      if (t) {
        t.cells.push(b);
        t.min[0] = Math.min(t.min[0], i); t.min[1] = Math.min(t.min[1], j); t.min[2] = Math.min(t.min[2], k);
        t.max[0] = Math.max(t.max[0], i); t.max[1] = Math.max(t.max[1], j); t.max[2] = Math.max(t.max[2], k);
      }
    }
    const batten = (e / 0.6 - Math.floor(e / 0.6)) < Math.max(vs / 0.6, 0.17);
    const rafter = ((lx + 0.4) / 0.9 - Math.floor((lx + 0.4) / 0.9)) < Math.max(vs / 0.9, 0.12);
    if (batten || rafter) {
      vset(i, j0 - 1, k, 31);
      if (rafter) vset(i, j0 - 2, k, 31);
    }
    if ((lx >= 0 && lx < 0.2) || (lx >= HW - 0.2 && lx < HW)) {
      if (lz >= 0 && lz < HD) for (let j = Math.round(EAVE / vs); j < j0 - 1; j++) vset(i, j, k, o.gable);
    }
  }
  o.tiles = [...tmap.values()];
  tiles = tiles.concat(o.tiles);
  const s1 = o.tiles.filter(t => t.side === 1).sort((a, b) => a.ty - b.ty || Math.random() - 0.5);
  const s0 = o.tiles.filter(t => t.side === 0).sort((a, b) => b.ty - a.ty || Math.random() - 0.5);
  o.peelOrder = s1.concat(s0);

  // ---- outside
  // forecourt (前埕) with a sheet-metal rain canopy over the front of the house
  hb(-3, GROUND - 0.1, -4.5, HW + 3, GROUND, 0, 4);
  hb(6.4, 3.15, -2.6, 23.0, 3.2, 0, 51);
  for (let x = 6.6; x <= 22.9; x += 4.1) hb(x, GROUND, -2.55, x + vs, 3.15, -2.45, 52);
  // potted plants either side of the main door, a row along the canopy edge
  for (const px of [10.9, 13.7, 6.9, 17.5]) {
    hb(px - 0.2, GROUND, -0.75, px + 0.2, GROUND + 0.35, -0.35, 20);
    const c = tw(px, -0.55);
    sphere(c[0], GROUND + 0.62, c[1], 0.34, 19, 0.4);
  }
  // scooter parked in the forecourt
  hb(3.2, GROUND + 0.25, -2.35, 4.6, GROUND + 0.6, -1.95, 21);
  hb(3.5, GROUND + 0.15, -2.3, 4.2, GROUND + 0.25, -2.0, 24);
  hb(3.9, GROUND + 0.6, -2.32, 4.6, GROUND + 0.72, -1.98, 24);
  hb(3.2, GROUND + 0.6, -2.35, 3.42, GROUND + 0.95, -1.95, 21);
  hb(3.2, GROUND + 0.95, -2.55, 3.35, GROUND + 1.02, -1.75, 24);
  hb(3.1, GROUND, -2.25, 3.5, GROUND + 0.35, -2.05, 24);
  hb(4.4, GROUND, -2.25, 4.8, GROUND + 0.35, -2.05, 24);
  // 春聯 either side of the main door, 橫批 above it, blue house-number plate
  wb('front', 11.15, 11.45, FLOOR + 0.8, FLOOR + 2.2, -vs, 0, 58);
  wb('front', 13.15, 13.45, FLOOR + 0.8, FLOOR + 2.2, -vs, 0, 58);
  wb('front', 11.6, 13.0, 3.05 + f, 3.35, -vs, 0, 58);
  wb('front', 10.7, 11.0, FLOOR + 1.8, FLOOR + 1.98, -vs, 0, 59);
  // mailbox and electricity meter beside the door
  hb(10.3, GROUND + 1.1, -0.15, 10.65, GROUND + 1.5, 0, 50);
  hb(14.0, GROUND + 1.5, -0.12, 14.35, GROUND + 1.95, 0, 17);
  // air-conditioner outdoor units on brackets (on side and back walls, under the eaves)
  for (const [w, a] of [['left', 5.0], ['back', 22.3], ['back', 6.0]]) {
    wb(w, a, a + 0.8, FLOOR + 1.0, FLOOR + 1.55, -0.32, 0, 53);
    wb(w, a + 0.25, a + 0.55, FLOOR + 1.15, FLOOR + 1.4, -0.33 - vs, -0.32, 24);
  }
  // generator stays outdoors (exhaust), right side yard beside the garage
  hb(28.8, GROUND, 3.0, 29.7, GROUND + 0.55, 3.6, 35);
  hb(28.9, GROUND + 0.08, 3.08, 29.6, GROUND + 0.45, 3.52, 43);
  // sand pile and a loose metal sheet in the left side yard
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = (i + .5) * vs, z = (k + .5) * vs;
    const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
    const q = 1 - (((lx + 1.8) / 0.8) ** 2 + ((lz - 7.5) / 1.1) ** 2);
    if (q > 0) fillBox(x - vs / 2, GROUND, z - vs / 2, x + vs / 2, GROUND + 0.6 * q + vs * 0.5, z + vs / 2, 23);
  }
  hb(-2.8, GROUND, 10.0, -1.0, GROUND + vs, 10.9, 22);
  // back yard: water tank on a steel stand, laundry poles
  hb(1.0, GROUND, 15.9, 1.1, GROUND + 2.0, 16.0, 52); hb(2.1, GROUND, 15.9, 2.2, GROUND + 2.0, 16.0, 52);
  hb(1.0, GROUND, 16.9, 1.1, GROUND + 2.0, 17.0, 52); hb(2.1, GROUND, 16.9, 2.2, GROUND + 2.0, 17.0, 52);
  hb(0.95, GROUND + 2.0, 15.85, 2.25, GROUND + 2.1, 17.05, 52);
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = (i + .5) * vs, z = (k + .5) * vs;
    const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
    if (Math.hypot(lx - 1.6, lz - 16.45) < 0.55) fillBox(x - vs / 2, GROUND + 2.1, z - vs / 2, x + vs / 2, GROUND + 3.3, z + vs / 2, 49);
  }
  for (const a of [24.0, 27.6]) hb(a, GROUND, 16.3, a + vs, GROUND + 1.8, 16.3 + vs, 52);
  hb(24.0, GROUND + 1.7, 16.3, 27.7, GROUND + 1.75, 16.3 + vs, 52);
  for (const [c0, c1, m] of [[24.3, 24.8, 61], [25.0, 25.4, 16], [25.6, 26.2, 62], [26.5, 27.0, 61], [27.1, 27.4, 16]]) hb(c0, GROUND + 1.05, 16.3, c1, GROUND + 1.7, 16.3 + vs, m);
}

export function buildWorld(newVs) {
  vs = newVs;
  NX = Math.round(W / vs); NY = Math.round(H / vs); NZ = Math.round(D / vs);
  BX = Math.ceil(NX / 8); BY = Math.ceil(NY / 8); BZ = Math.ceil(NZ / 8);
  bidx = new Int32Array(BX * BY * BZ); pool = new Uint8Array(512 * 16384); poolCount = 0;
  building = true; dirtyBricks.clear();
  tiles = []; peelOrder = []; windows = []; lamps = []; houses = [];
  // ground
  fillBox(0, 0, 0, W, GROUND - 0.1, D, 2);
  fillBox(0, GROUND - 0.1, 0, W, GROUND, D, 1);
  // street + covered gutters on both sides (grates every 4 m)
  fillBox(0, GROUND - 0.1, STREET[0], W, GROUND, STREET[1], 3);
  for (const [g0, g1] of [[STREET[0] - 0.4, STREET[0]], [STREET[1], STREET[1] + 0.4]]) {
    fillBox(0, 0.1, g0 - 0.1, W, GROUND, g1 + 0.1, 13);
    fillBox(0, 0.2, g0, W, GROUND, g1, 0);
    fillBox(0, GROUND - Math.max(vs, 0.08), g0, W, GROUND, g1, 13);
    for (let x = 1; x < W; x += 4) {
      const i0 = Math.round(x / vs), i1 = Math.round((x + 0.6) / vs);
      const k0 = Math.round(g0 / vs), k1 = Math.round(g1 / vs), j = Math.round(GROUND / vs) - 1;
      for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) vset(i, j, k, ((i + k) % 2 === 0) ? 14 : 0);
    }
  }
  fillBox(0, GROUND - 0.1, STREET[0] + 0.3, W, GROUND, STREET[0] + 0.3 + Math.max(vs, 0.1), 60);
  fillBox(0, GROUND - 0.1, STREET[1] - 0.3 - Math.max(vs, 0.1), W, GROUND, STREET[1] - 0.3, 60);
  for (const h of HOUSES) { const o = { ...h }; houses.push(o); buildHouse(o); }
  // street trees and utility poles
  for (const [px, pz] of [[1.2, STREET[0] - 1.2], [W - 1.5, STREET[1] + 1.2]]) {
    fillBox(px, GROUND, pz, px + 0.3, 8.6, pz + 0.3, 37);
    fillBox(px - 0.6, 8.0, pz + 0.1, px + 0.9, 8.12, pz + 0.2, 10);
  }
  for (const [px, pz] of [[2.0, 40.5], [37.0, 10.5]]) {
    fillBox(px, GROUND, pz, px + 0.4, 3.2, pz + 0.4, 26);
    sphere(px + 0.2, 4.2, pz + 0.2, 1.6, 19, 0.5); sphere(px - 0.4, 3.6, pz - 0.4, 1.0, 19, 0.5);
  }
  // rice paddies east of the houses, split into plots by raised 田埂 (dikes)
  const PX0 = 41.0, PX1 = W - 0.5;
  for (const [z0, z1] of [[0.5, STREET[0] - 1.2], [STREET[1] + 1.2, D - 0.5]]) {
    fillBox(PX0, GROUND - 0.15, z0, PX1, GROUND, z1, 0);
    fillBox(PX0, GROUND - 0.25, z0, PX1, GROUND - 0.15, z1, 67);
    for (let x = PX0; x <= PX1 + 0.01; x += (PX1 - PX0) / 2) fillBox(x - 0.18, GROUND - 0.25, z0, x + 0.18, GROUND + 0.05, z1, 2);
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 2) fillBox(PX0, GROUND - 0.25, z - 0.18, PX1, GROUND + 0.05, z + 0.18, 2);
    const rr = rand(4242 + z0 * 10);
    for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.22) for (let x = PX0 + 0.3; x < PX1 - 0.2; x += 0.2) {
      // skip the dikes
      const fx = (x - PX0) / ((PX1 - PX0) / 2), fz = (z - z0) / ((z1 - z0) / 2);
      if (Math.abs(fx - Math.round(fx)) * (PX1 - PX0) / 2 < 0.3 || Math.abs(fz - Math.round(fz)) * (z1 - z0) / 2 < 0.3) continue;
      const i = Math.floor(x / vs), k = Math.floor(z / vs);
      const hgt = Math.round((0.72 + rr() * 0.22) / vs);
      const j0 = Math.round((GROUND - 0.15) / vs);
      const lean = rr() < 0.5 ? 1 : -1;
      for (let j = 0; j < hgt; j++) vset(i, j0 + j, k, 65);
      // heavy ears bend over at the top
      for (let j = hgt - 3; j < hgt + 1; j++) vset(i + (j >= hgt - 1 ? lean : 0), j0 + j, k + (j >= hgt ? lean : 0), 66);
      if (rr() < 0.5) { for (let j = 0; j < hgt - 2; j++) vset(i + 1, j0 + j, k, 65); vset(i + 1, j0 + hgt - 2, k + lean, 66); }
    }
  }
  // grass grows as little voxel blades, with a few wild flowers
  {
    const rg = rand(777);
    const jt = Math.round(GROUND / vs) - 1;
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      if (vget(i, jt, k) !== 1 || vget(i, jt + 1, k)) continue;
      const r = rg();
      if (r > 0.42) continue;
      const hgt = 1 + Math.floor(rg() * rg() * 6);
      const mat = rg() < 0.18 ? 64 : 63;
      for (let j = 1; j <= hgt; j++) vset(i, jt + j, k, mat);
      if (r < 0.012) vset(i, jt + hgt + 1, k, 69 + Math.floor(rg() * 4));
    }
  }
  // rain heightmap
  hmap = new Float32Array(NX * NZ);
  rebuildHmap(0, 0, NX - 1, NZ - 1);
  building = false;
}

// top of the highest voxel in each column (rain stops there); skips empty bricks quickly
export function rebuildHmap(i0, k0, i1, k1) {
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    let top = 0;
    const bx = i >> 3, bz = k >> 3;
    for (let by = BY - 1; by >= 0 && !top; by--) {
      const s = bidx[bx + BX * (by + BY * bz)];
      if (!s) continue;
      const base = (s - 1) * 512 + (i & 7) + 64 * (k & 7);
      for (let jj = 7; jj >= 0; jj--) if (pool[base + 8 * jj]) { top = (by * 8 + jj + 1) * vs; break; }
    }
    hmap[i + NX * k] = top;
  }
}
// heightmap columns covered by a list of bricks
export function hmapForBricks(list) {
  for (const bi of list) {
    const bx = bi % BX, bz = Math.floor(bi / (BX * BY));
    rebuildHmap(bx * 8, bz * 8, Math.min(NX - 1, bx * 8 + 7), Math.min(NZ - 1, bz * 8 + 7));
  }
}

// house-local (lx along the street, lz from the front wall inward) to world x/z
export function toWorld(h, lx, lz) { return [h.ox + lx, h.flip ? h.oz - lz : h.oz + lz]; }

// ---- character collision against the voxel grid
const R = 0.22, STEP = 0.38, HEAD = 1.6;
function solidCol(x, z, y0, y1) {
  const i = Math.floor(x / vs), k = Math.floor(z / vs);
  const j0 = Math.floor(y0 / vs), j1 = Math.floor(y1 / vs);
  for (let j = j0; j <= j1; j++) { const m = vget(i, j, k); if (m && (PAL[m][3] % 16) !== 4 && (PAL[m][3] % 16) !== 5) return true; }
  return false;
}
function blocked(x, z, feet) {
  for (let a = 0; a < 8; a++) {
    const px = x + Math.cos(a * Math.PI / 4) * R, pz = z + Math.sin(a * Math.PI / 4) * R;
    if (solidCol(px, pz, feet + STEP, feet + HEAD)) return true;
  }
  return false;
}
export function groundAt(x, z, from) {
  // highest walkable top at or below from+STEP
  const i = Math.floor(x / vs), k = Math.floor(z / vs);
  for (let j = Math.floor((from + STEP) / vs); j >= 0; j--) { const m = vget(i, j, k); if (m && (PAL[m][3] % 16) !== 4 && (PAL[m][3] % 16) !== 5) return (j + 1) * vs; }
  return 0;
}
// move a character with wall sliding; returns new [x, y, z]
export function moveChar(x, y, z, dx, dz) {
  let nx = x + dx, nz = z;
  if (blocked(nx, nz, y)) nx = x;
  nz = z + dz;
  if (blocked(nx, nz, y)) nz = z;
  nx = Math.min(W - 0.3, Math.max(0.3, nx)); nz = Math.min(D - 0.3, Math.max(0.3, nz));
  const g = groundAt(nx, nz, y);
  const ny = g > y ? g : Math.max(g, y - 0.25);
  return [nx, ny, nz];
}

// ---- edits made during play (all peers apply the same edit)
function fillTracked(x0, y0, z0, x1, y1, z1, m) { fillBox(x0, y0, z0, x1, y1, z1, m); }
function wallBoxW(h, w, a0, a1, y0, y1, d0, d1, m) {
  const map = (a, d) => w === 'front' ? [a, d] : w === 'back' ? [a, HD - d] : w === 'left' ? [d, a] : [HW - d, a];
  const p = toWorld(h, ...map(a0, d0)), q = toWorld(h, ...map(a1, d1));
  fillTracked(p[0], y0, p[1], q[0], y1, q[1], m);
}
// nail boards across the inside face of a window
export function boardWindow(wi) {
  const win = windows[wi]; if (!win || win.boarded) return;
  win.boarded = true;
  const h = houses[win.house];
  for (let y = win.y0 - 0.05; y < win.y1 + 0.05; y += 0.22) wallBoxW(h, win.wall, win.a0 - 0.08, win.a1 + 0.08, y, y + 0.16, 0.2, 0.2 + Math.max(vs, 0.05), 46);
  wallBoxW(h, win.wall, win.a0 + 0.05, win.a0 + 0.05 + vs, win.y0 - 0.05, win.y1 + 0.05, 0.2 + vs, 0.2 + 2 * vs, 46);
  wallBoxW(h, win.wall, win.a1 - 0.05 - vs, win.a1 - 0.05, win.y0 - 0.05, win.y1 + 0.05, 0.2 + vs, 0.2 + 2 * vs, 46);
}
// sandbags outside the front door: 3 across, 2 layers (low enough to step over)
export const DOOR_BAGS = 6;
export function placeSandbag(hi, n) {
  const h = houses[hi];
  const col = n % 3, layer = Math.floor(n / 3);
  const a0 = 11.68 + col * 0.42;
  const y0 = GROUND + layer * 0.18;
  wallBoxW(h, 'front', a0, a0 + 0.34, y0, y0 + 0.17, -0.9, -0.5, 45);
  // tied end of the bag, a little darker
  wallBoxW(h, 'front', a0 + 0.12, a0 + 0.22, y0 + 0.05, y0 + 0.17, -0.9 - Math.max(vs, 0.05), -0.9, 46);
}
