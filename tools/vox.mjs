// 方塊雕塑工具：用圓角方塊、橢球、膠囊等形狀雕出模型，再轉成遊戲用的面（含角落陰影）
export const U = 0.025;            // 一個最小單位 = 2.5 公分

// ---------- 顏料：顏色 + 材質圖樣
export const CLS = { PLAIN: 0, WOOD: 1, PLANK: 2, TERRAZZO: 3, TILE: 4, CHECK: 5, BRICK: 6, CONCRETE: 7, ASPHALT: 8, GROUND: 9, PLASTER: 10, METAL: 11, CLOTH: 12, SCREEN: 13, ROOF: 14, GLASS: 15, LEAF: 16, SKIN: 17, LAMP: 18, STRIPE: 19, MOSAIC: 20, WATER: 21 };
const paints = [null];
const pmap = new Map();
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
// o: cls 材質, j 色差強度 0-7, e 發光 0-15, c2 第二色, p 圖樣參數 0-255
export function P(col, o = {}) {
  const k = col + '|' + (o.cls || 0) + '|' + (o.j ?? 3) + '|' + (o.e || 0) + '|' + (o.c2 || '') + '|' + (o.p || 0);
  let id = pmap.get(k);
  if (!id) {
    id = paints.length; pmap.set(k, id);
    paints.push({ rgb: hex(col), cls: o.cls || 0, j: o.j ?? 3, e: o.e || 0, c2: hex(o.c2 || col), p: o.p || 0, glass: o.cls === CLS.GLASS });
  }
  return id;
}
export const paintOf = id => paints[id];
export const paintCount = () => paints.length;
export const allPaints = () => paints;

// ---------- 亂數與雜訊（固定種子，每次產生的世界都一樣）
export function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
export function h3(i, j, k) { let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 65535) / 65535; }
export function vnoise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k;
  const s = t => t * t * (3 - 2 * t), u = s(f), v = s(g), w = s(h), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}

const cf = c => typeof c === 'function' ? c : () => c;
export class Vox {
  constructor(nx, ny, nz) { this.nx = nx; this.ny = ny; this.nz = nz; this.d = new Uint16Array(nx * ny * nz); }
  i(x, y, z) { return x + this.nx * (y + this.ny * z); }
  in(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.nx && y < this.ny && z < this.nz; }
  get(x, y, z) { return this.in(x, y, z) ? this.d[this.i(x, y, z)] : 0; }
  set(x, y, z, c) { if (this.in(x, y, z)) this.d[this.i(x, y, z)] = c; return this; }
  // 範圍內每格呼叫 f，回傳顏料編號（undefined 表示不動，0 表示挖空）
  each(x0, y0, z0, x1, y1, z1, f) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); z0 = Math.max(0, Math.floor(z0));
    x1 = Math.min(this.nx, Math.ceil(x1)); y1 = Math.min(this.ny, Math.ceil(y1)); z1 = Math.min(this.nz, Math.ceil(z1));
    for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = f(x, y, z); if (c !== undefined) this.d[this.i(x, y, z)] = c; }
    return this;
  }
  box(x0, y0, z0, x1, y1, z1, c) { const g = cf(c); return this.each(x0, y0, z0, x1, y1, z1, g); }
  // 圓角方塊
  rbox(x0, y0, z0, x1, y1, z1, r, c) {
    const g = cf(c), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r, hz = (z1 - z0) / 2 - r;
    return this.each(x0, y0, z0, x1, y1, z1, (x, y, z) => {
      const a = Math.max(0, Math.abs(x + .5 - cx) - hx), b = Math.max(0, Math.abs(y + .5 - cy) - hy), d = Math.max(0, Math.abs(z + .5 - cz) - hz);
      return a * a + b * b + d * d <= r * r + 0.01 ? g(x, y, z) : undefined;
    });
  }
  ell(cx, cy, cz, rx, ry, rz, c) {
    const g = cf(c);
    return this.each(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz, (x, y, z) => {
      const a = (x + .5 - cx) / rx, b = (y + .5 - cy) / ry, d = (z + .5 - cz) / rz;
      return a * a + b * b + d * d <= 1 ? g(x, y, z) : undefined;
    });
  }
  // 圓柱／圓錐台：沿 axis（'x','y','z'），中心 (a,b)，從 t0 到 t1，半徑 r0 → r1
  cyl(axis, a, b, t0, t1, r0, c, r1 = r0) {
    const g = cf(c), R = Math.max(r0, r1);
    const f = (t, p, q) => { const r = r0 + (r1 - r0) * ((t + .5 - t0) / (t1 - t0)); const u = p + .5 - a, v = q + .5 - b; return u * u + v * v <= r * r; };
    if (axis === 'y') return this.each(a - R, t0, b - R, a + R, t1, b + R, (x, y, z) => f(y, x, z) ? g(x, y, z) : undefined);
    if (axis === 'x') return this.each(t0, a - R, b - R, t1, a + R, b + R, (x, y, z) => f(x, y, z) ? g(x, y, z) : undefined);
    return this.each(a - R, b - R, t0, a + R, b + R, t1, (x, y, z) => f(z, x, y) ? g(x, y, z) : undefined);
  }
  // 膠囊：兩端可不同粗細
  cap(ax, ay, az, bx, by, bz, r, c, r2 = r) {
    const g = cf(c), R = Math.max(r, r2), dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz || 1;
    return this.each(Math.min(ax, bx) - R, Math.min(ay, by) - R, Math.min(az, bz) - R, Math.max(ax, bx) + R, Math.max(ay, by) + R, Math.max(az, bz) + R, (x, y, z) => {
      const px = x + .5 - ax, py = y + .5 - ay, pz = z + .5 - az;
      const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / L));
      const u = px - dx * t, v = py - dy * t, w = pz - dz * t, rr = r + (r2 - r) * t;
      return u * u + v * v + w * w <= rr * rr ? g(x, y, z) : undefined;
    });
  }
  // 一條一格粗的線
  line(ax, ay, az, bx, by, bz, c) {
    const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay), Math.abs(bz - az))) || 1;
    for (let k = 0; k <= n; k++) this.set(Math.round(ax + (bx - ax) * k / n), Math.round(ay + (by - ay) * k / n), Math.round(az + (bz - az) * k / n), c);
    return this;
  }
  // 只改已經有方塊的地方
  tint(x0, y0, z0, x1, y1, z1, c) { const g = cf(c); return this.each(x0, y0, z0, x1, y1, z1, (x, y, z) => this.d[this.i(x, y, z)] ? g(x, y, z, this.d[this.i(x, y, z)]) : undefined); }
  // 用文字畫圖案：rows 由上到下，字元對應顏料；貼在 z = zf 的面上（face '+z'），或 x = xf 的面
  art(rows, map, x0, yTop, zf, axis = 'z') {
    rows.forEach((r, j) => [...r].forEach((ch, i) => { const c = map[ch]; if (c === undefined) return; if (axis === 'z') this.set(x0 + i, yTop - j, zf, c); else if (axis === 'x') this.set(zf, yTop - j, x0 + i, c); else this.set(x0 + i, zf, yTop + j, c); }));
    return this;
  }
  mirrorX() { const v = new Vox(this.nx, this.ny, this.nz); for (let z = 0; z < this.nz; z++) for (let y = 0; y < this.ny; y++) for (let x = 0; x < this.nx; x++) v.d[v.i(this.nx - 1 - x, y, z)] = this.d[this.i(x, y, z)]; return v; }
  // 繞垂直軸轉 90 度 k 次（由上往下看逆時針）
  rot(k) {
    k = ((k % 4) + 4) % 4; if (!k) return this;
    const v = k === 2 ? new Vox(this.nx, this.ny, this.nz) : new Vox(this.nz, this.ny, this.nx);
    for (let z = 0; z < this.nz; z++) for (let y = 0; y < this.ny; y++) for (let x = 0; x < this.nx; x++) {
      const c = this.d[this.i(x, y, z)]; if (!c) continue;
      if (k === 1) v.d[v.i(z, y, this.nx - 1 - x)] = c; else if (k === 2) v.d[v.i(this.nx - 1 - x, y, this.nz - 1 - z)] = c; else v.d[v.i(this.nz - 1 - z, y, x)] = c;
    }
    return v;
  }
  stamp(o, x0, y0, z0) { for (let z = 0; z < o.nz; z++) for (let y = 0; y < o.ny; y++) for (let x = 0; x < o.nx; x++) { const c = o.d[o.i(x, y, z)]; if (c) this.set(x + x0, y + y0, z + z0, c); } return this; }
  bounds() {
    let a = [1e9, 1e9, 1e9], b = [-1, -1, -1];
    for (let z = 0; z < this.nz; z++) for (let y = 0; y < this.ny; y++) for (let x = 0; x < this.nx; x++) if (this.d[this.i(x, y, z)]) { a = [Math.min(a[0], x), Math.min(a[1], y), Math.min(a[2], z)]; b = [Math.max(b[0], x + 1), Math.max(b[1], y + 1), Math.max(b[2], z + 1)]; }
    return { a, b };
  }
}

// ---------- 轉成面。每個面 4 個 u32：
//  q0: x11 | z11 | y9 | 粗細1（0 = 2.5cm 方塊，1 = 5cm 方塊）  位置單位 2.5cm
//  q1: 寬8 | 高8 | 方向3 | 角落陰影8（四角各 2 bit）| 發光4
//  q2: rgb24 | 材質5 | 色差3
//  q3: 第二色 rgb24 | 圖樣參數8
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const AXU = [2, 2, 0, 0, 0, 0], AXV = [1, 1, 2, 2, 1, 1];   // 每個方向的面內座標軸
export class Quads {
  constructor() { this.a = new Uint32Array(1 << 16); this.n = 0; }
  push(q0, q1, q2, q3) { if ((this.n + 1) * 4 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a.set([q0, q1, q2, q3], this.n * 4); this.n++; }
  data() { return this.a.slice(0, this.n * 4); }
}
export function packQuad(out, x, y, z, coarse, w, h, dir, ao, id) {
  const p = paints[id];
  if (x < 0 || y < 0 || z < 0 || x > 2047 || y > 511 || z > 2047) throw new Error(`quad out of range ${x},${y},${z}`);
  out.push((x | z << 11 | y << 22 | (coarse ? 1 : 0) << 31) >>> 0,
    ((w - 1) | (h - 1) << 8 | dir << 16 | ao << 19 | p.e << 27) >>> 0,
    (p.rgb[0] | p.rgb[1] << 8 | p.rgb[2] << 16 | p.cls << 24 | p.j << 29) >>> 0,
    (p.c2[0] | p.c2[1] << 8 | p.c2[2] << 16 | p.p << 24) >>> 0);
}
// v: Vox；o.flat 不算角落陰影（植物用，面數少很多）；o.base 位置偏移（單位 2.5cm）；o.coarse 5cm 方塊；o.ghost 只用來算角落陰影的佔位；o.ground 底下視為實心；o.dirs 要輸出哪些方向
export function meshVox(v, out, o = {}) {
  const { nx, ny, nz, d } = v, N = [nx, ny, nz], st = [1, nx, nx * ny];
  const [bx, by, bz] = o.base || [0, 0, 0], s = o.coarse ? 2 : 1, ghost = o.ghost, glassOut = o.glass;
  const isGlass = id => paints[id].glass;
  const solidAt = (x, y, z) => {
    if (y < 0) return !!o.ground;
    if (x < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return false;
    const i = x + nx * (y + ny * z), c = d[i];
    if (c) return !isGlass(c);
    return ghost ? ghost[i] > 0 : false;
  };
  const CH = 64;
  for (const dir of o.dirs || [0, 1, 2, 3, 4, 5]) {
    const n = DIRS[dir], ua = AXU[dir], va = AXV[dir], na = dir >> 1, step = n[0] * st[0] + n[1] * st[1] + n[2] * st[2];
    for (let c0 = 0; c0 < N[na]; c0++) for (let v0 = 0; v0 < N[va]; v0 += CH) for (let u0 = 0; u0 < N[ua]; u0 += CH) {
      const W = Math.min(CH, N[ua] - u0), H = Math.min(CH, N[va] - v0);
      const key = new Int32Array(W * H); let any = false;
      const p = [0, 0, 0]; p[na] = c0;
      const edge = c0 + n[na] < 0 || c0 + n[na] >= N[na];
      for (let b = 0; b < H; b++) {
        p[va] = v0 + b; p[ua] = u0;
        let i = p[0] + nx * (p[1] + ny * p[2]);
        for (let a = 0; a < W; a++, i += st[ua]) {
          const id = d[i]; if (!id) continue;
          if (!edge) { const q = d[i + step]; if (q && (!isGlass(q) || isGlass(id))) continue; }
          else if (o.ground && dir === 3) continue;
          // 角落陰影
          p[ua] = u0 + a; p[va] = v0 + b;
          const f = (du, dv) => { const q = [p[0] + n[0], p[1] + n[1], p[2] + n[2]]; q[ua] += du; q[va] += dv; return solidAt(q[0], q[1], q[2]) ? 1 : 0; };
          let ao = 255;
          if (!o.flat && !isGlass(id) && paints[id].cls !== CLS.LAMP) {
            const l = f(-1, 0), r = f(1, 0), dn = f(0, -1), up = f(0, 1);
            const k = (s1, s2, c) => (s1 && s2) ? 0 : 3 - s1 - s2 - c;
            ao = k(l, dn, f(-1, -1)) | k(r, dn, f(1, -1)) << 2 | k(l, up, f(-1, 1)) << 4 | k(r, up, f(1, 1)) << 6;
          }
          key[a + W * b] = id << 8 | ao; any = true;
        }
      }
      if (!any) continue;
      for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
        const k = key[a + W * b]; if (!k) continue;
        const a0 = k & 3, a1 = k >> 2 & 3, a2 = k >> 4 & 3, a3 = k >> 6 & 3;
        let w = 1, h = 1;
        if (a0 === a1 && a2 === a3) while (a + w < W && key[a + w + W * b] === k) w++;
        if (a0 === a2 && a1 === a3) { outer: while (b + h < H) { for (let t = 0; t < w; t++) if (key[a + t + W * (b + h)] !== k) break outer; h++; } }
        for (let q = 0; q < h; q++) for (let t = 0; t < w; t++) key[a + t + W * (b + q)] = 0;
        const o3 = [0, 0, 0]; o3[na] = c0; o3[ua] = u0 + a; o3[va] = v0 + b;
        const id = k >> 8;
        packQuad(glassOut && isGlass(id) ? glassOut : out, bx + o3[0] * s, by + o3[1] * s, bz + o3[2] * s, !!o.coarse, w, h, dir, k & 255, id);
      }
    }
  }
  return out;
}
