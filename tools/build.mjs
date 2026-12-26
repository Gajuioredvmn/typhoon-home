// 產生遊戲素材：node tools/build.mjs [--nobake] [--fast]
// 輸出 assets/game.bin.gz（模型、碰撞、植物位置）與 assets/light*.webp（預先算好的光照）
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Quads, meshVox, allPaints, paintCount, U, CLS } from './vox.mjs';
import { buildLot, collision, ORG, DIM } from './lot.mjs';
import { MODELS } from './models.mjs';
import * as L from '../js/layout.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'assets'), args = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

const lot = buildLot(); log('蓋好房子', lot.plants.length, '株植物');
const coarse = new Quads(), cap = new Quads();
meshVox(lot.g, coarse, { coarse: 1, ghost: lot.ghost, ground: 1, dirs: [0, 1, 2, 4, 5] }); meshVox(lot.cap, cap, { coarse: 1, dirs: [0, 1, 2, 4, 5] });
// 依朝向分組，看不到的方向整組不畫
const all = new Quads(), groups = {};
const addGroup = (name, list) => { const start = all.n, by = [[], [], [], [], [], []]; for (const q of list) { const a = q.data(); for (let i = 0; i < q.n; i++) by[a[i * 4 + 1] >>> 16 & 7].push(a.subarray(i * 4, i * 4 + 4)); } const r = []; for (let d = 0; d < 6; d++) { r.push([all.n, by[d].length]); for (const e of by[d]) all.push(e[0], e[1], e[2], e[3]); } groups[name] = r; log(name, all.n - start, '面', r.map(x => x[1]).join('/')); };
addGroup('base', [coarse, lot.fine]); addGroup('cap', [cap]);
let full = null; try { full = await import('./full.mjs'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
let F = null; if (full) { F = full.buildFull(lot); addGroup('full', F.quads); addGroup('skirt', F.skirt); addGroup('far', F.far); }
const models = {};
for (const [n, m] of Object.entries(MODELS)) { const q = new Quads(), gq = new Quads(); meshVox(m.v, q, { flat: m.flat, glass: gq, dirs: m.flat ? [0, 1, 2, 4, 5] : undefined }); const s = all.n; for (const w of [q, gq]) { const a = w.data(); for (let i = 0; i < w.n; i++) all.push(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]); } models[n] = { q: [s, q.n], g: [s + q.n, gq.n], s: m.s, o: m.o, h: m.v.ny * m.s }; }
log('模型', Object.keys(models).length, '個，總面數', all.n);
const col = collision(lot);

// 桌面與檯面上可以放東西的空位（平的、上面沒東西、走得到）
const slots = []; { const { g, ghost, X, Y, Z } = lot, sol = (i, j, k) => g.d[g.i(i, j, k)] || ghost[g.i(i, j, k)], cand = [], y0 = Y(L.FLOOR + .35), y1 = Y(L.FLOOR + 1.0), nearAt = (x, z) => { const a = Math.floor((x - col.x0) / col.cell), c = Math.floor((z - col.z0) / col.cell); return (col.near[a + col.nx * c] - 100) / 50; };
  const no = [[11.3, 8, 14.9, 9.1], [18, .4, 21.2, 7.8], [17.6, 8, 19, 9.1], [4.75, .4, 6.0, 1.2], [2.55, .4, 3.45, 1.2], [.4, .4, 1.95, 1.2], [19.4, 8, 21.6, 9.1], [19.2, 13, 20.6, 14.6], [26.6, 13.6, 27.6, 14.6], [22.2, 10.95, 23.8, 11.65], [8.8, 11.2, 10.2, 12.7], [15.2, 11.8, 17.6, 13]];
  for (let z = .5; z < 14.6; z += .05) for (let x = .5; x < 27.6; x += .05) { if (no.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3])) continue; const i = X(x), k = Z(z); let j = y1; while (j > y0 && !sol(i, j, k)) j--; if (j <= y0 || j >= y1) continue; let ok = true; for (let c = -4; c < 4 && ok; c++) for (let a = -5; a < 5 && ok; a++) { if (!sol(i + a, j, k + c)) ok = false; for (let q = 1; q < 13 && ok; q++) if (sol(i + a, j + q, k + c)) ok = false; } if (!ok) continue; let d = 9; for (let t = 0; t < 24; t++) for (const R of [.5, .62, .74, .86]) if (nearAt(x + Math.cos(t * .2618) * R, z + Math.sin(t * .2618) * R) > .4) d = Math.min(d, R); if (d < 1) cand.push([x, ORG[1] + (j + 1) * .05, z, d]); }
  cand.sort((a, b) => a[3] - b[3] || a[2] - b[2] || a[0] - b[0]); for (const c of cand) { const hs = []; for (let a = -9; a <= 9; a++) for (let b = -7; b <= 7; b++) hs.push(lot.hi[Math.round(c[0] / .025) + a + 1120 * (Math.round(c[2] / .025) + b)]); hs.sort((a, b) => a - b); const md = hs[hs.length >> 1]; if (hs[hs.length - 2] - md > .03 || md - hs[4] > .06) continue; c[1] = md; if (!slots.some(s => Math.abs(s[0] - c[0]) < .62 && Math.abs(s[2] - c[2]) < .5)) slots.push(c.map(q => +q.toFixed(3))); } log('桌面空位', slots.length, slots.map(s => s.slice(0, 3).map(v => v.toFixed(2)).join(',')).join(' ')); }

// 植物：依模型分組
const names = [...new Set(lot.plants.map(p => p.m))], pl = new Float32Array(lot.plants.length * 7), pg = []; let k = 0;
for (const n of names) { const s = k; for (const p of lot.plants) if (p.m === n) { pl.set([p.x, p.y, p.z, p.yaw, p.s, p.sw, p.t], k * 7); k++; } pg.push([n, s, k - s]); }

// ===== 光照
const CELL = .2, LO = [-4, -.2, -3], LN = [180, 21, 130];
const lin = v => Math.pow(v / 255, 2.2), avg = p => { const a = p.rgb.map(lin), b = p.c2.map(lin), w = { [CLS.CHECK]: .5, [CLS.TILE]: .4, [CLS.MOSAIC]: .34, [CLS.PLANK]: .4, [CLS.GROUND]: .5, [CLS.CONCRETE]: .35, [CLS.TERRAZZO]: .15 }[p.cls] || 0; return a.map((x, i) => Math.min(.82, x * (1 - w) + b[i] * w)); };
export const LIGHTS = [...L.LAMPS.map(l => ({ p: [l.x, L.FLOOR + 2.45, l.z], r: .35, c: l.c.map(v => v * l.i * 15) })),
  { p: [13.1, L.FLOOR + 1.45, 8.75], r: .4, c: [2.6, .5, .22] }, { p: [18.05, L.FLOOR + .95, 8.95], r: .3, c: [.55, 1.0, 1.9], n: [0, -.1, .995], spot: -.1 },
  { p: [13.1, L.FLOOR + 2.3, 15.35], r: .2, c: [6.5, 4.4, 2.3] }, { p: [-3.4, 5.2, 20.8], r: .3, c: [34, 24, 13], n: [0, -1, 0], spot: .1 }, { p: [24.3, L.FLOOR + 1.1, .75], r: .1, c: [1.6, 1.2, .7] }];
const SUN = (() => { const v = [-.62, .56, -.55], l = Math.hypot(...v); return v.map(x => x / l); })();
if (!args.includes('--nobake')) {
  const grid = new Uint16Array(lot.g.d.length); for (let i = 0; i < grid.length; i++) grid[i] = lot.g.d[i] || lot.cap.d[i] || lot.ghost[i];
  const pal = new Float32Array(paintCount() * 4); allPaints().forEach((p, i) => { if (p) pal.set([...avg(p), 0], i * 4); });
  const N = args.includes('--fast') ? 64 : 320, IT = args.includes('--fast') ? 2 : 4;
  const LB = new Float32Array(LIGHTS.length * 11); LIGHTS.forEach((l, i) => LB.set([...l.p, l.r, ...l.c, ...(l.n || [0, -1, 0]), l.n ? l.spot || 1e-6 : 0], i * 11));
  const w = fs.openSync('/tmp/bake.in', 'w'); for (const b of [new Int32Array([...DIM, paintCount()]), new Float32Array([...ORG, .05]), pal, grid, new Int32Array([...LN, LIGHTS.length, N, IT]), new Float32Array([...LO, CELL, ...SUN]), LB]) fs.writeSync(w, Buffer.from(b.buffer, b.byteOffset, b.byteLength)); fs.closeSync(w);
  execFileSync('gcc', ['-O3', '-march=native', '-ffast-math', '-o', '/tmp/bake', path.join(root, 'tools/bake.c'), '-lpthread', '-lm']); execFileSync('/tmp/bake', ['/tmp/bake.in', '/tmp/bake.out'], { stdio: 'inherit' }); log('光照算完');
  const raw = fs.readFileSync('/tmp/bake.out'), E = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), [cx, cy, cz] = LN, NC = cx * cy * cz, dirs = [0, 1, 2, 4, 5], scale = [1, 4, 1];
  // 每個方向、每個高度一張小圖，排成 12 x 9 的大圖
  for (let l = 0; l < 3; l++) { const W = cx * 12, H = cz * 9, img = Buffer.alloc(W * H * 3); dirs.forEach((d, di) => { for (let y = 0; y < cy; y++) { const t = di * cy + y, ox = (t % 12) * cx, oz = Math.floor(t / 12) * cz; for (let z = 0; z < cz; z++) for (let x = 0; x < cx; x++) for (let c = 0; c < 3; c++) { const v = E[(l * NC * 18) + ((x + cx * (z + cz * y)) * 6 + d) * 3 + c]; img[((oz + z) * W + ox + x) * 3 + c] = Math.round(Math.sqrt(Math.min(1, Math.max(0, v / scale[l]))) * 255); } } }); fs.writeFileSync(`/tmp/light${l}.rgb`, img); }
  execFileSync('python3', ['-c', `from PIL import Image\nfor l in range(3):\n  im=Image.frombytes('RGB',(${cx * 12},${cz * 9}),open(f'/tmp/light{l}.rgb','rb').read()); im.save('${out}/light%d.webp'%l,quality=93,method=6)`]); log('光照圖', [0, 1, 2].map(l => (fs.statSync(`${out}/light${l}.webp`).size / 1024 | 0) + 'KB').join(' '));
}
if (F && !args.includes('--nobake') && full.bakeFull) await full.bakeFull({ lot, F, LIGHTS, SUN, avg, out, log, fast: args.includes('--fast') });

// ===== 打包
const blobs = [], head = { org: ORG, groups, models, plants: pg, light: { o: LO, n: LN, cell: CELL }, col: { x0: col.x0, z0: col.z0, nx: col.nx, nz: col.nz, cell: col.cell }, sun: SUN, slots, lamps: LIGHTS.map(l => [...l.p, l.c.reduce((a, b) => a + b) / 45]), title: F ? F.meta : null, blobs: {} }; let off = 0;
const blob = (n, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); head.blobs[n] = [off, a.length]; blobs.push(b); off += b.length; if (off % 4) { const p = 4 - off % 4; blobs.push(Buffer.alloc(p)); off += p; } };
blob('quads', all.data()); blob('plants', pl); for (const n of ['h', 'near', 'tall', 'top']) blob(n, col[n]); if (F) { blob('tplants', F.plants.data); head.tplants = F.plants.groups; }
let hj = Buffer.from(JSON.stringify(head)); if (hj.length % 4) hj = Buffer.concat([hj, Buffer.from(' '.repeat(4 - hj.length % 4))]);
const bin = Buffer.concat([Buffer.from(new Uint32Array([hj.length]).buffer), hj, ...blobs]); fs.writeFileSync(path.join(out, 'game.bin.gz'), zlib.gzipSync(bin, { level: 9 })); log('game.bin', (bin.length / 1048576).toFixed(1) + 'MB →', (fs.statSync(path.join(out, 'game.bin.gz')).size / 1048576).toFixed(2) + 'MB');
