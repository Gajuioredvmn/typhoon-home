// 颱風天守家：微方塊世界（場景生成、方塊編輯、碰撞）
// ---------- palette: [r,g,b (sRGB), flag]  flags: 0 normal 1 glass 2 emissive 3 metal 4 roof(cutaway) 6 tiled floor
export const PAL = [];
function P(i, r, g, b, f = 0) { PAL[i] = [r, g, b, f]; }
P(0, 0, 0, 0);
P(1, .36, .55, .22);      // grass
P(2, .45, .33, .22);      // dirt
P(3, .23, .23, .24);      // asphalt
P(4, .63, .61, .57);      // forecourt concrete
P(5, .91, .86, .73);      // wall A cream plaster
P(6, .70, .80, .86);      // wall B light blue plaster
P(7, .74, .31, .21, 4);   // roof tile A
P(8, .56, .22, .15, 4);   // roof tile A overlap line
P(9, .72, .86, .92, 1);   // glass
P(10, .17, .18, .19, 3);  // iron window grille (鐵窗)
P(11, .56, .39, .23);     // wood furniture
P(12, .86, .83, .77, 6);  // floor tile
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
P(34, .60, .58, .55);     // foundation concrete
P(35, .88, .67, .10);     // generator frame
P(36, .72, .10, .08);     // gas can
P(37, .69, .69, .67);     // utility pole
P(38, .52, .21, .14, 4);  // ridge cap A
P(39, .25, .26, .29, 4);  // ridge cap B
P(40, .82, .88, .90, 6);  // bathroom tile
P(41, .40, .27, .16);     // dark wood headboard
P(42, .87, .89, .91, 1);  // frosted glass
P(43, .30, .31, .33);     // generator engine
P(44, .90, .89, .86, 4);  // ceiling boards
P(45, .74, .66, .47);     // sandbag cloth
P(46, .62, .46, .28);     // board planks over windows
export const S2L = x => Math.pow(x, 2.2);
export const palData = new Float32Array(48 * 4);
PAL.forEach((p, i) => { palData[i * 4] = S2L(p[0]); palData[i * 4 + 1] = S2L(p[1]); palData[i * 4 + 2] = S2L(p[2]); palData[i * 4 + 3] = p[3]; });
export const ROOFISH = new Set([7, 8, 25, 29, 30, 31, 32, 33, 38, 39, 44]);

// ---------- world
export const W = 32, H = 8, D = 30, GROUND = 0.6, FLOOR = 0.9, EAVE = 3.9;
export let vs = 0.1, NX, NY, NZ, BX, BY, BZ, grid, bricks, hmap;
export let tiles = [], peelOrder = [], windows = [], lamps = [];
export let houses = [];
let dirty = null;
export function takeDirty() { const d = dirty; dirty = null; return d; }

export const idx = (i, j, k) => i + NX * (j + NY * k);
export function vget(i, j, k) { if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return 0; return grid[idx(i, j, k)]; }
export function fillBox(x0, y0, z0, x1, y1, z1, m, list) {
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (y0 > y1) [y0, y1] = [y1, y0];
  if (z0 > z1) [z0, z1] = [z1, z0];
  let i0 = Math.round(x0 / vs), j0 = Math.round(y0 / vs), k0 = Math.round(z0 / vs);
  let i1 = Math.max(i0 + 1, Math.round(x1 / vs)), j1 = Math.max(j0 + 1, Math.round(y1 / vs)), k1 = Math.max(k0 + 1, Math.round(z1 / vs));
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); k0 = Math.max(0, k0);
  i1 = Math.min(NX, i1); j1 = Math.min(NY, j1); k1 = Math.min(NZ, k1);
  for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
    let b = idx(i0, j, k);
    for (let i = i0; i < i1; i++, b++) { grid[b] = m; if (list) list.push(b); }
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
        grid[idx(i, j, k)] = m;
      }
}
export function hashJS(i, j, k) {
  let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) & 65535) / 65535;
}

// House builder. Local coords: lx 0..14 along street, lz 0 (front, street side) .. 7.5 (back).
function buildHouse(o) {
  const tw = (lx, lz) => [o.ox + lx, o.flip ? o.oz - lz : o.oz + lz];
  const hb = (lx0, y0, lz0, lx1, y1, lz1, m, list) => {
    const a = tw(lx0, lz0), b = tw(lx1, lz1);
    fillBox(a[0], y0, a[1], b[0], y1, b[1], m, list);
  };
  // wall-local: a along wall, d depth from outer face (negative = outside)
  const wmap = (w, a, d) => w === 'front' ? [a, d] : w === 'back' ? [a, 7.5 - d] : w === 'left' ? [d, a] : [14 - d, a];
  const wb = (w, a0, a1, y0, y1, d0, d1, m, list) => {
    const p = wmap(w, a0, d0), q = wmap(w, a1, d1);
    hb(p[0], y0, p[1], q[0], y1, q[1], m, list);
  };
  const f = Math.max(vs, 0.05), mid0 = 0.1 - vs / 2, mid1 = 0.1 + vs / 2;
  // foundation + floor
  hb(-0.05, GROUND - 0.1, -0.05, 14.05, FLOOR, 7.55, 34);
  hb(0.2, FLOOR - 0.1, 0.2, 13.8, FLOOR, 7.3, 12);
  hb(4.6, FLOOR - 0.1, 5.1, 6.9, FLOOR, 7.3, 40);
  // outer walls
  hb(0, FLOOR, 0, 14, EAVE, 0.2, o.wall);
  hb(0, FLOOR, 7.3, 14, EAVE, 7.5, o.wall);
  hb(0, FLOOR, 0, 0.2, EAVE, 7.5, o.wall);
  hb(13.8, FLOOR, 0, 14, EAVE, 7.5, o.wall);
  // partitions
  hb(0, FLOOR, 3.4, 14, EAVE, 3.6, o.wall);       // front/back rooms
  hb(6.9, FLOOR, 0, 7.1, EAVE, 7.5, o.wall);      // living | bedrooms
  hb(4.4, FLOOR, 3.5, 4.6, EAVE, 7.5, o.wall);    // kitchen | storage+bath
  hb(4.5, FLOOR, 4.9, 7.0, EAVE, 5.1, o.wall);    // storage | bath
  // interior doorways
  hb(1.0, FLOOR, 3.4, 1.9, 3.0, 3.6, 0);   // living -> kitchen
  hb(4.6, FLOOR, 3.4, 6.9, 3.0, 3.6, 0);   // living -> storage (open)
  hb(5.1, FLOOR, 4.9, 5.9, 3.0, 5.1, 0);   // storage -> bath
  hb(6.9, FLOOR, 1.5, 7.1, 3.0, 2.3, 0);   // living -> bedroom 1
  hb(6.9, FLOOR, 3.9, 7.1, 3.0, 4.7, 0);   // storage -> bedroom 2
  // front door (closed) + step
  wb('front', 1.5, 2.5, FLOOR, 3.0, 0, 0.2, 0);
  {
    // door stands open, swung inward; hinge on the right when facing the door from outside
    const hx = o.flip ? 2.5 - vs : 1.5;
    hb(hx, FLOOR, 0.2, hx + vs, FLOOR + 2.1, 1.1, 28);
  }
  wb('front', 1.45, 2.55, 3.0, 3.0 + f, mid0, mid1, 27);
  hb(1.3, GROUND, -0.45, 2.7, FLOOR - 0.15, 0, 34);
  // windows with aluminium frame, glass and outside iron grille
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
    // grille sits one voxel outside the wall face
    const g0 = -vs, g1 = 0, e = 0.05;
    wb(w, a0 - e, a1 + e, y0 - e, y0 - e + vs, g0, g1, 10);
    wb(w, a0 - e, a1 + e, y1 + e - vs, y1 + e, g0, g1, 10);
    wb(w, a0 - e, a0 - e + vs, y0 - e, y1 + e, g0, g1, 10);
    wb(w, a1 + e - vs, a1 + e, y0 - e, y1 + e, g0, g1, 10);
    const sp = Math.max(0.15, vs * 2);
    for (let a = a0 + sp; a < a1 - vs; a += sp) wb(w, a, a + vs, y0, y1, g0, g1, 10);
    {
      const mid = wmap(w, am, 0.1);
      const out = wmap(w, am, -1);
      const c = tw(mid[0], mid[1]), c2 = tw(out[0], out[1]);
      windows.push({ house: o.id, wall: w, a0, a1, y0, y1, boarded: false, cells, mat: glassMat, center: [c[0], (y0 + y1) / 2, c[1]], out: [c2[0] - c[0], 0, c2[1] - c[1]], broken: false, room });
    }
  };
  win('front', 4.5, 6.5, 0.9, 2.1, 9, '客廳');
  win('front', 9.5, 11.5, 0.9, 2.1, 9, '臥室');
  win('left', 1.0, 2.5, 0.9, 2.1, 9, '客廳');
  win('back', 1.0, 3.0, 1.1, 2.1, 9, '廚房');
  win('back', 5.3, 6.2, 1.6, 2.1, 42, '浴室');
  win('back', 9.5, 11.5, 0.9, 2.1, 9, '臥室');
  win('right', 1.0, 2.5, 0.9, 2.1, 9, '臥室');
  win('right', 5.0, 6.5, 0.9, 2.1, 9, '臥室');

  // ---- furniture (kept clear of windows and doorways)
  // living room: TV cabinet between front door and window, sofa against back partition
  hb(2.8, FLOOR, 0.2, 4.3, FLOOR + 0.5, 0.6, 11);
  hb(3.0, FLOOR + 0.5, 0.3, 4.1, FLOOR + 1.15, 0.38, 24);
  hb(2.2, FLOOR, 2.55, 4.5, FLOOR + 0.42, 3.38, 15);
  hb(2.2, FLOOR + 0.42, 3.1, 4.5, FLOOR + 0.85, 3.38, 15);
  hb(2.2, FLOOR + 0.42, 2.55, 2.4, FLOOR + 0.62, 3.1, 15);
  hb(4.3, FLOOR + 0.42, 2.55, 4.5, FLOOR + 0.62, 3.1, 15);
  hb(2.9, FLOOR, 1.4, 3.9, FLOOR + 0.4, 2.0, 11);
  // kitchen: counter under window, stove, fridge in corner, small table
  hb(0.2, FLOOR, 6.7, 3.6, FLOOR + 0.8, 7.3, 11);
  hb(0.2, FLOOR + 0.8, 6.65, 3.6, FLOOR + 0.86, 7.3, 18);
  hb(2.4, FLOOR + 0.86, 6.8, 3.2, FLOOR + 0.92, 7.2, 24);
  hb(0.45, FLOOR + 0.62, 6.75, 1.25, FLOOR + 0.86, 7.2, 27);   // stainless sink
  hb(0.55, FLOOR + 0.66, 6.85, 1.15, FLOOR + 0.86, 7.1, 0);
  hb(0.8, FLOOR + 0.86, 7.15, 0.9, FLOOR + 1.12, 7.25, 27);    // faucet
  hb(3.7, FLOOR, 6.6, 4.4, FLOOR + 1.75, 7.3, 17);
  hb(1.0, FLOOR + 0.68, 4.4, 2.2, FLOOR + 0.75, 5.2, 11);
  hb(1.05, FLOOR, 4.45, 1.15, FLOOR + 0.68, 4.55, 11); hb(2.05, FLOOR, 4.45, 2.15, FLOOR + 0.68, 4.55, 11);
  hb(1.05, FLOOR, 5.05, 1.15, FLOOR + 0.68, 5.15, 11); hb(2.05, FLOOR, 5.05, 2.15, FLOOR + 0.68, 5.15, 11);
  // storage: workbench against bath wall, plank stack
  hb(4.7, FLOOR, 4.3, 6.2, FLOOR + 0.8, 4.85, 11);
  for (let n = 0; n < 4; n++) hb(4.7 + (n % 2) * 0.05, FLOOR + n * 0.08, 3.7, 5.5 + (n % 2) * 0.05, FLOOR + n * 0.08 + 0.06, 4.15, 11);
  // bathroom: toilet + sink
  hb(6.2, FLOOR, 6.6, 6.7, FLOOR + 0.42, 7.25, 17);
  hb(6.25, FLOOR + 0.42, 7.05, 6.65, FLOOR + 0.8, 7.28, 17);
  hb(4.8, FLOOR + 0.7, 6.8, 5.35, FLOOR + 0.85, 7.28, 17);
  hb(4.98, FLOOR, 7.0, 5.15, FLOOR + 0.7, 7.25, 17);
  // bedroom 1: bed with headboard on back partition, wardrobe
  hb(9.4, FLOOR, 1.4, 11.0, FLOOR + 0.45, 3.4, 11);
  hb(9.45, FLOOR + 0.45, 1.45, 10.95, FLOOR + 0.55, 3.25, 16);
  hb(9.4, FLOOR, 3.25, 11.0, FLOOR + 1.0, 3.4, 41);
  hb(7.1, FLOOR, 2.5, 7.7, FLOOR + 2.0, 3.4, 11);
  // bedroom 2: bed, desk
  hb(9.4, FLOOR, 3.6, 11.0, FLOOR + 0.45, 5.6, 11);
  hb(9.45, FLOOR + 0.45, 3.75, 10.95, FLOOR + 0.55, 5.55, 16);
  hb(9.4, FLOOR, 3.6, 11.0, FLOOR + 1.0, 3.75, 41);
  hb(12.6, FLOOR + 0.7, 3.7, 13.75, FLOOR + 0.76, 4.5, 11);
  hb(12.65, FLOOR, 3.75, 12.75, FLOOR + 0.7, 4.45, 11); hb(13.6, FLOOR, 3.75, 13.7, FLOOR + 0.7, 4.45, 11);
  // hanging lamps (one per room)
  const rooms = [[0.2, 6.9, 0.2, 3.4], [0.2, 4.4, 3.6, 7.3], [4.6, 6.9, 3.6, 4.9], [4.6, 6.9, 5.1, 7.3], [7.1, 13.8, 0.2, 3.4], [7.1, 13.8, 3.6, 7.3]];
  for (const r of rooms) {
    const cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2;
    hb(cx - 0.2, EAVE - 0.1 - vs, cz - 0.2, cx + 0.2, EAVE - 0.1, cz + 0.2, 25);   // ceiling light (hidden with ceiling in cutaway)
    const a = tw(r[0], r[2]), b = tw(r[1], r[3]), c = tw(cx, cz);
    lamps.push({ pos: [c[0], EAVE - 0.3, c[1]], min: [Math.min(a[0], b[0]) - 0.05, FLOOR - 0.15, Math.min(a[1], b[1]) - 0.05], max: [Math.max(a[0], b[0]) + 0.05, EAVE, Math.max(a[1], b[1]) + 0.05] });
  }
  // ceiling (天花板) under the roof space; hidden together with the roof in cutaway view
  hb(0.2, EAVE - 0.1, 0.2, 13.8, EAVE, 7.3, 44);
  // ---- roof: tiles over battens/rafters, gable walls at both ends
  const lx0 = -0.4, lx1 = 14.4, lz0 = -0.5, lz1 = 8.0;
  const A = tw(lx0, lz0), B = tw(lx1, lz1);
  const i0 = Math.round(Math.min(A[0], B[0]) / vs), i1 = Math.round(Math.max(A[0], B[0]) / vs);
  const k0 = Math.round(Math.min(A[1], B[1]) / vs), k1 = Math.round(Math.max(A[1], B[1]) / vs);
  const tmap = new Map();
  for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
    const x = (i + .5) * vs, z = (k + .5) * vs;
    const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
    const side = lz <= 3.75 ? 0 : 1;
    const e = side === 0 ? lz + 0.5 : 8.0 - lz;
    const rb = 3.65 + e * 0.5;
    const j0 = Math.floor(rb / vs);
    let j1 = Math.floor((rb + 0.12) / vs); if (j1 < j0 + 1) j1 = j0 + 1;
    const ridge = e > 4.05;
    const ty = Math.floor(e / 0.3), tx = Math.floor((lx + 0.4) / 0.35);
    const edge = (e / 0.3 - ty) < Math.max(vs / 0.3, 0.2);
    const key = ridge ? -1 : side * 100000 + ty * 1000 + tx;
    let t = null;
    if (!ridge) {
      t = tmap.get(key);
      if (!t) { t = { side, ty, tx, cells: [], min: [1e9, 1e9, 1e9], max: [-1, -1, -1], gone: false }; tmap.set(key, t); }
    }
    for (let j = j0; j <= j1 + (ridge ? 1 : 0); j++) {
      const b = idx(i, j, k);
      grid[b] = ridge ? o.ridge : (edge ? o.tileEdge : o.tile);
      if (t) {
        t.cells.push(b);
        t.min[0] = Math.min(t.min[0], i); t.min[1] = Math.min(t.min[1], j); t.min[2] = Math.min(t.min[2], k);
        t.max[0] = Math.max(t.max[0], i); t.max[1] = Math.max(t.max[1], j); t.max[2] = Math.max(t.max[2], k);
      }
    }
    // battens every 0.6 m along the slope, rafters every 0.9 m along the ridge
    const batten = (e / 0.6 - Math.floor(e / 0.6)) < Math.max(vs / 0.6, 0.17);
    const rafter = ((lx + 0.4) / 0.9 - Math.floor((lx + 0.4) / 0.9)) < Math.max(vs / 0.9, 0.12);
    if (batten || rafter) {
      grid[idx(i, j0 - 1, k)] = 31;
      if (rafter) grid[idx(i, j0 - 2, k)] = 31;
    }
    // gable triangles above the eave line
    if ((lx >= 0 && lx < 0.2) || (lx >= 13.8 && lx < 14)) {
      if (lz >= 0 && lz < 7.5) for (let j = Math.round(EAVE / vs); j < j0 - 1; j++) grid[idx(i, j, k)] = o.gable;
    }
  }
  {
    o.tiles = [...tmap.values()];
    tiles = tiles.concat(o.tiles);
    const s1 = o.tiles.filter(t => t.side === 1).sort((a, b) => a.ty - b.ty || Math.random() - 0.5);
    const s0 = o.tiles.filter(t => t.side === 0).sort((a, b) => b.ty - a.ty || Math.random() - 0.5);
    o.peelOrder = s1.concat(s0);
  }

  // ---- yard (front = street side)
  hb(-3, GROUND - 0.1, o.flip ? -4.6 : -2.6, 17, GROUND, 0, 4);
  // scooter parked in the forecourt
  hb(8.2, GROUND + 0.25, -1.35, 9.6, GROUND + 0.6, -0.95, 21);
  hb(8.5, GROUND + 0.15, -1.3, 9.2, GROUND + 0.25, -1.0, 24);
  hb(8.9, GROUND + 0.6, -1.32, 9.6, GROUND + 0.72, -0.98, 24);
  hb(8.2, GROUND + 0.6, -1.35, 8.42, GROUND + 0.95, -0.95, 21);
  hb(8.2, GROUND + 0.95, -1.55, 8.35, GROUND + 1.02, -0.75, 24);
  hb(8.1, GROUND, -1.25, 8.5, GROUND + 0.35, -1.05, 24);
  hb(9.4, GROUND, -1.25, 9.8, GROUND + 0.35, -1.05, 24);
  // potted plants either side of the forecourt
  for (const px of [0.45, 13.55]) {
    hb(px - 0.2, GROUND, -0.62, px + 0.2, GROUND + 0.35, -0.22, 20);
    const c = tw(px, -0.42);
    sphere(c[0], GROUND + 0.62, c[1], 0.34, 19, 0.4);
  }
  {
    // generator must stay outdoors (exhaust), on the west side yard, with a fuel can
    hb(-1.6, GROUND, 3.0, -0.7, GROUND + 0.55, 3.6, 35);
    hb(-1.5, GROUND + 0.08, 3.08, -0.8, GROUND + 0.45, 3.52, 43);
    // sand pile and a loose metal sheet in the east side yard
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      const x = (i + .5) * vs, z = (k + .5) * vs;
      const lx = x - o.ox, lz = o.flip ? o.oz - z : z - o.oz;
      const q = 1 - (((lx - 15.8) / 0.8) ** 2 + ((lz - 3.0) / 1.0) ** 2);
      if (q > 0) fillBox(x - vs / 2, GROUND, z - vs / 2, x + vs / 2, GROUND + 0.6 * q + vs * 0.5, z + vs / 2, 23);
    }
    hb(15.0, GROUND, 5.0, 16.8, GROUND + vs, 5.9, 22);
  }
}

export function buildWorld(newVs) {
  vs = newVs;
  NX = Math.round(W / vs); NY = Math.round(H / vs); NZ = Math.round(D / vs);
  BX = Math.ceil(NX / 8); BY = Math.ceil(NY / 8); BZ = Math.ceil(NZ / 8);
  grid = new Uint8Array(NX * NY * NZ);
  tiles = []; peelOrder = []; windows = []; lamps = []; houses = [];
  // ground
  fillBox(0, 0, 0, W, GROUND - 0.1, D, 2);
  fillBox(0, GROUND - 0.1, 0, W, GROUND, D, 1);
  // street + covered gutters on both sides (grates every 4 m)
  fillBox(0, GROUND - 0.1, 13.0, W, GROUND, 19.0, 3);
  for (const [g0, g1] of [[12.6, 13.0], [19.0, 19.4]]) {
    fillBox(0, 0.1, g0 - 0.1, W, GROUND, g1 + 0.1, 13);
    fillBox(0, 0.2, g0, W, GROUND, g1, 0);
    fillBox(0, GROUND - Math.max(vs, 0.08), g0, W, GROUND, g1, 13);
    for (let x = 1; x < W; x += 4) {
      const i0 = Math.round(x / vs), i1 = Math.round((x + 0.6) / vs);
      const k0 = Math.round(g0 / vs), k1 = Math.round(g1 / vs), j = Math.round(GROUND / vs) - 1;
      for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) grid[idx(i, j, k)] = ((i + k) % 2 === 0) ? 14 : 0;
    }
  }
  for (const h of [{ id: 0, ox: 9, oz: 22, flip: false, wall: 5, gable: 32, tile: 7, tileEdge: 8, ridge: 38 }, { id: 1, ox: 9, oz: 8, flip: true, wall: 6, gable: 33, tile: 29, tileEdge: 30, ridge: 39 }]) { houses.push(h); buildHouse(h); }
  // trees and utility poles
  fillBox(4.0, GROUND, 25.0, 4.4, 3.2, 25.4, 26);
  sphere(4.2, 4.2, 25.2, 1.6, 19, 0.5); sphere(3.6, 3.6, 24.6, 1.0, 19, 0.5);
  fillBox(28.0, GROUND, 4.0, 28.4, 3.0, 4.4, 26);
  sphere(28.2, 3.9, 4.2, 1.5, 19, 0.5);
  for (const [px, pz] of [[2.2, 12.2], [29.6, 19.6]]) {
    fillBox(px, GROUND, pz, px + 0.3, 7.6, pz + 0.3, 37);
    fillBox(px - 0.6, 7.0, pz + 0.1, px + 0.9, 7.12, pz + 0.2, 10);
  }
  // acceleration bricks + rain heightmap
  bricks = new Uint8Array(BX * BY * BZ);
  hmap = new Float32Array(NX * NZ);
  rebuildBricks(0, 0, 0, BX - 1, BY - 1, BZ - 1);
  rebuildHmap(0, 0, NX - 1, NZ - 1);
}

export function rebuildBricks(a0, b0, c0, a1, b1, c1) {
  for (let c = c0; c <= c1; c++) for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
    let any = 0;
    const i0 = a * 8, j0 = b * 8, k0 = c * 8, i1 = Math.min(NX, i0 + 8), j1 = Math.min(NY, j0 + 8), k1 = Math.min(NZ, k0 + 8);
    outer: for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
      let p = idx(i0, j, k);
      for (let i = i0; i < i1; i++, p++) if (grid[p]) { any = 1; break outer; }
    }
    bricks[a + BX * (b + BY * c)] = any;
  }
}
export function rebuildHmap(i0, k0, i1, k1) {
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    let top = 0;
    for (let j = NY - 1; j >= 0; j--) if (grid[idx(i, j, k)]) { top = (j + 1) * vs; break; }
    hmap[i + NX * k] = top;
  }
}
export function markDirty(i0, j0, k0, i1, j1, k1) {
  if (!dirty) dirty = [i0, j0, k0, i1, j1, k1];
  else {
    dirty[0] = Math.min(dirty[0], i0); dirty[1] = Math.min(dirty[1], j0); dirty[2] = Math.min(dirty[2], k0);
    dirty[3] = Math.max(dirty[3], i1); dirty[4] = Math.max(dirty[4], j1); dirty[5] = Math.max(dirty[5], k1);
  }
}


// house-local (lx along the street, lz from the front wall inward) to world x/z
export function toWorld(h, lx, lz) { return [h.ox + lx, h.flip ? h.oz - lz : h.oz + lz]; }

// ---- character collision against the voxel grid
const R = 0.22, STEP = 0.38, HEAD = 1.6;
function solidCol(x, z, y0, y1) {
  const i = Math.floor(x / vs), k = Math.floor(z / vs);
  const j0 = Math.floor(y0 / vs), j1 = Math.floor(y1 / vs);
  for (let j = j0; j <= j1; j++) { const m = vget(i, j, k); if (m && PAL[m][3] !== 4) return true; }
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
  for (let j = Math.floor((from + STEP) / vs); j >= 0; j--) { const m = vget(i, j, k); if (m && PAL[m][3] !== 4) return (j + 1) * vs; }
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
function fillTracked(x0, y0, z0, x1, y1, z1, m) {
  const cells = [];
  fillBox(x0, y0, z0, x1, y1, z1, m, cells);
  if (!cells.length) return;
  let i0 = 1e9, j0 = 1e9, k0 = 1e9, i1 = -1, j1 = -1, k1 = -1;
  for (const b of cells) {
    const i = b % NX, j = Math.floor(b / NX) % NY, k = Math.floor(b / (NX * NY));
    i0 = Math.min(i0, i); j0 = Math.min(j0, j); k0 = Math.min(k0, k); i1 = Math.max(i1, i); j1 = Math.max(j1, j); k1 = Math.max(k1, k);
  }
  markDirty(i0, j0, k0, i1, j1, k1);
}
function wallBoxW(h, w, a0, a1, y0, y1, d0, d1, m) {
  const map = (a, d) => w === 'front' ? [a, d] : w === 'back' ? [a, 7.5 - d] : w === 'left' ? [d, a] : [14 - d, a];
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
  const a0 = 1.38 + col * 0.42;
  const y0 = GROUND + layer * 0.18;
  wallBoxW(h, 'front', a0, a0 + 0.34, y0, y0 + 0.17, -0.9, -0.5, 45);
  // tied end of the bag, a little darker
  wallBoxW(h, 'front', a0 + 0.12, a0 + 0.22, y0 + 0.05, y0 + 0.17, -0.9 - Math.max(vs, 0.05), -0.9, 46);
}
