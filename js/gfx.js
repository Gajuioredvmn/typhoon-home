// 畫面引擎（WebGPU）：方塊模型直接畫成面，光照預先算好，手機可以用高解析度＋抗鋸齒
import { SHADOW, MAIN } from './shaders.js';
import { perspective, lookAt, mmul, minv, v3 } from './mathx.js';

let dev, ctx, fmt, lay, lay1, bg, bgS, bg1, pip = {}, uB, qB, iB, xB, camB, gwB, texS, texD, shS, shD, msaa, depth, W = 0, H = 0;
export let A = null;                                         // 素材（assets/game.bin.gz 的內容）
export let gpuName = '';
export let VP = null, IVP = null, eye = [0, 0, 0], fov = 1;
const PL0 = 3, U = new Float32Array(248), MAXD = 6000, FL = 20, MAXG = 256, SS = 2048, SD = 1024, BATCH = 16384;
let nStatic = 0, dyn = new Float32Array(MAXD * FL), glow = new Float32Array(MAXG * 8), nGlow = 0;
const lists = new Map();                                     // 這一格要畫的動態模型
let plantVis = [], plantKey = '', shadowKey = '', mode = 'game', plantBuf = null, order = [];

const u8 = (b, t) => new Promise(async (res, rej) => { try { const r = await fetch(new URL('../assets/' + b, import.meta.url)); if (!r.ok) throw new Error('素材下載失敗：' + b); res(t === 'blob' ? await r.blob() : await r.arrayBuffer()); } catch (e) { rej(e); } });
async function gunzip(buf) { const h = new Uint8Array(buf, 0, 2); if (h[0] !== 0x1f || h[1] !== 0x8b) return buf; return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
const TY = { quads: Uint32Array, plants: Float32Array, tplants: Float32Array };
async function loadLight(name, n) {
  const bl = await u8(name, 'blob'), bmp = await createImageBitmap(bl, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(bl)), [cx, cy, cz] = n, c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); const src = x.getImageData(0, 0, bmp.width, bmp.height).data, dst = new Uint8Array(cx * cz * cy * 5 * 4), row = cx * 4;
  for (let t = 0; t < cy * 5; t++) { const ox = (t % 12) * cx, oz = Math.floor(t / 12) * cz; for (let z = 0; z < cz; z++) { const s = ((oz + z) * bmp.width + ox) * 4; dst.set(src.subarray(s, s + row), (t * cz + z) * row); } }
  bmp.close && bmp.close(); const tx = dev.createTexture({ size: [cx, cz, cy * 5], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); dev.queue.writeTexture({ texture: tx }, dst, { bytesPerRow: row, rowsPerImage: cz }, [cx, cz, cy * 5]); return tx;
}

function nearTex() { const c = A.col, row = Math.ceil(c.nx / 256) * 256, d = new Uint8Array(row * c.nz); for (let k = 0; k < c.nz; k++) d.set(A.b.near.subarray(k * c.nx, (k + 1) * c.nx), k * row); const t = dev.createTexture({ size: [c.nx, c.nz], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); dev.queue.writeTexture({ texture: t }, d, { bytesPerRow: row }, [c.nx, c.nz]); return t; }

export async function init(canvas, onStep = () => {}) {
  if (!navigator.gpu) throw new Error('這支手機的瀏覽器沒有開啟 WebGPU。iPhone 請更新到 iOS 26 並用 Safari 開啟；Android 請用最新版 Chrome。');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw new Error('找不到可用的 GPU。');
  dev = await ad.requestDevice(); const inf = ad.info || {}; gpuName = [inf.vendor, inf.architecture].filter(Boolean).join(' ');
  dev.addEventListener && dev.addEventListener('uncapturederror', e => { console.error(e.error.message); window.__gpuErr = (window.__gpuErr || '') + e.error.message.slice(0, 600) + '\n'; });
  ctx = canvas.getContext('webgpu'); fmt = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format: fmt, alphaMode: 'opaque' });
  onStep(.15); const raw = await gunzip(await u8('game.bin.gz')); onStep(.45);
  const hl = new Uint32Array(raw, 0, 1)[0], hd = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))), base = 4 + hl; A = hd; A.b = {};
  for (const [k, [o, n]] of Object.entries(hd.blobs)) A.b[k] = new (TY[k] || Uint8Array)(raw, base + o, n);
  const L = await Promise.all([0, 1, 2].map(i => loadLight(`light${i}.webp`, hd.light.n))); onStep(.8);
  const mk = async (code, n) => { const m = dev.createShaderModule({ code }); if (m.getCompilationInfo) { const e = (await m.getCompilationInfo()).messages.filter(x => x.type === 'error'); if (e.length) throw new Error(n + ' ' + e.map(x => x.lineNum + ':' + x.message).join(' / ')); } return m; };
  const mS = await mk(SHADOW, 'shadow'), mM = await mk(MAIN, 'main'), S = GPUShaderStage, B = GPUBufferUsage, VF = S.VERTEX | S.FRAGMENT;
  const buf = (size, usage, data) => { const b = dev.createBuffer({ size: Math.max(16, (size + 15) & ~15), usage: usage | B.COPY_DST }); if (data) dev.queue.writeBuffer(b, 0, data); return b; };
  uB = buf(992, B.UNIFORM); qB = buf(A.b.quads.byteLength, B.STORAGE, A.b.quads); camB = buf(64, B.UNIFORM); gwB = buf(glow.byteLength, B.STORAGE);
  const maxPl = Math.max(A.b.plants.length, A.b.tplants ? A.b.tplants.length : 0) / 7; nStatic = PL0 + maxPl; plantBuf = new Float32Array(maxPl * FL); iB = buf((nStatic + MAXD) * FL * 4, B.STORAGE);
  const s = .025, o = A.org; const fr = A.title ? A.title.far : { s, o }, st = (k, ox, oy, oz, m) => [k * m, 0, 0, ox, 0, k, 0, oy, 0, 0, k * m, oz, 1, 1, 1, 0, 0, 0, k, 0];
  dev.queue.writeBuffer(iB, 0, new Float32Array([...st(s, ...o, 1), ...st(fr.s, ...fr.o, 1), ...st(s, 28 - o[0], o[1], 45.6 - o[2], -1)]));   // 自己這塊地、遠景、對面那塊地（轉 180 度）
  const ix = new Uint16Array(BATCH * 6); for (let i = 0; i < BATCH; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); xB = buf(ix.byteLength, B.INDEX, ix);
  const dt = n => dev.createTexture({ size: [n, n], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }); shS = dt(SS); shD = dt(SD);
  const b0 = [{ binding: 0, visibility: VF, buffer: { type: 'uniform' } }, { binding: 1, visibility: S.VERTEX, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: S.VERTEX, buffer: { type: 'read-only-storage' } }];
  const layS = dev.createBindGroupLayout({ entries: b0 }); lay = dev.createBindGroupLayout({ entries: [...b0, { binding: 3, visibility: S.FRAGMENT, sampler: { type: 'filtering' } }, { binding: 4, visibility: S.FRAGMENT, sampler: { type: 'comparison' } }, ...[5, 6, 7].map(i => ({ binding: i, visibility: S.FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } })), ...[8, 9].map(i => ({ binding: i, visibility: S.FRAGMENT, texture: { sampleType: 'depth' } })), { binding: 10, visibility: S.FRAGMENT, texture: { sampleType: 'float' } }] });
  lay1 = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: S.FRAGMENT, buffer: { type: 'uniform' } }, { binding: 1, visibility: S.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const e0 = [{ binding: 0, resource: { buffer: uB } }, { binding: 1, resource: { buffer: qB } }, { binding: 2, resource: { buffer: iB } }];
  bgS = dev.createBindGroup({ layout: layS, entries: e0 });
  bg = dev.createBindGroup({ layout: lay, entries: [...e0, { binding: 3, resource: dev.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }, { binding: 4, resource: dev.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' }) }, ...L.map((t, i) => ({ binding: 5 + i, resource: t.createView() })), { binding: 8, resource: shS.createView() }, { binding: 9, resource: shD.createView() }, { binding: 10, resource: nearTex().createView() }] });
  bg1 = dev.createBindGroup({ layout: lay1, entries: [{ binding: 0, resource: { buffer: camB } }, { binding: 1, resource: { buffer: gwB } }] });
  const pl = dev.createPipelineLayout({ bindGroupLayouts: [lay, lay1] }), AL = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }, AD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
  const P = (vs, fs, blend, write, cmp = 'less') => dev.createRenderPipelineAsync({ layout: pl, vertex: { module: mM, entryPoint: vs }, fragment: { module: mM, entryPoint: fs, targets: [{ format: fmt, blend }] }, primitive: { topology: 'triangle-list' }, multisample: { count: 4 }, depthStencil: { format: 'depth24plus', depthWriteEnabled: write, depthCompare: cmp } });
  const all = await Promise.all([P('vs', 'fs', undefined, true), P('vs', 'fsGlass', AL, false), P('vsSky', 'fsSky', undefined, false, 'less-equal'), P('vsRain', 'fsRain', AL, false), P('vsSplash', 'fsSplash', AL, false), P('vsGlow', 'fsGlow', AD, false), P('vsWater', 'fsWater', AL, false),
    dev.createRenderPipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [layS] }), vertex: { module: mS, entryPoint: 'vsS' }, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.5 } })]);
  ['op', 'glass', 'sky', 'rain', 'splash', 'glow', 'water', 'shadow'].forEach((k, i) => { pip[k] = all[i]; }); onStep(1); return dev;
}
export function resize(canvas, scale) {
  const d = Math.min(window.devicePixelRatio || 1, 3), w = Math.max(16, Math.round(canvas.clientWidth * d * scale)), h = Math.max(16, Math.round(canvas.clientHeight * d * scale)); if (w === W && h === H && msaa) return; W = canvas.width = w; H = canvas.height = h; if (msaa) { msaa.destroy(); depth.destroy(); }
  msaa = dev.createTexture({ size: [w, h], sampleCount: 4, format: fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT }); depth = dev.createTexture({ size: [w, h], sampleCount: 4, format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
}
export const size = () => [W, H];
// cam: { tx, ty, tz, dist, pitch, yaw, fov } 或 { eye, at, fov }
export function setCamera(cam, asp = W / H) {
  const at = cam.at || [cam.tx, cam.ty, cam.tz], y = cam.yaw || 0; eye = cam.eye || [at[0] + Math.sin(y) * Math.cos(cam.pitch) * cam.dist, at[1] + Math.sin(cam.pitch) * cam.dist, at[2] + Math.cos(y) * Math.cos(cam.pitch) * cam.dist];
  const f = asp >= 1 ? cam.fov : 2 * Math.atan(Math.tan(cam.fov / 2) * Math.min(2.2, 1.35 / asp)); fov = f; VP = mmul(perspective(f, asp, .5, 420), lookAt(eye, at, [0, 1, 0])); IVP = minv(VP);
}
export function project(p) { const m = VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; }

// ---------- 每格收集要畫的東西。M: 12 個數（3x4，列優先），o: { t 顏色倍率, e 發亮, sw 搖擺, ph 相位, dry 不受潮 }
let baseE = 0; export const setBaseE = v => { baseE = v; };                         // 太暗時人物和物品稍微亮一點，才看得清楚
export const useAssets = a => { A = a; }, drawn = () => lists;                       // 給工具程式檢查姿勢用
export function begin() { lists.clear(); nGlow = 0; }
export function put(name, M, o) {
  const m = A.models[name]; if (!m) return; let l = lists.get(name); if (!l) lists.set(name, l = []); const s = m.s, c = m.o, t = (o && o.t) || null;
  l.push([M[0] * s, M[1] * s, M[2] * s, M[3] - (M[0] * c[0] + M[1] * c[1] + M[2] * c[2]) * s, M[4] * s, M[5] * s, M[6] * s, M[7] - (M[4] * c[0] + M[5] * c[1] + M[6] * c[2]) * s, M[8] * s, M[9] * s, M[10] * s, M[11] - (M[8] * c[0] + M[9] * c[1] + M[10] * c[2]) * s, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, (o && o.e) || baseE, (o && o.sw) || 0, (o && o.ph) || 0, s * (o && o.sc || 1), 0]);
}
export function addGlow(p, r, c, a = 1) { if (nGlow >= MAXG) return; glow.set([p[0], p[1], p[2], r, c[0], c[1], c[2], a], nGlow * 8); nGlow++; }

let dens = 1; export const setDensity = v => { if (v !== dens) { dens = v; plantKey = ''; } };
function buildPlants(title) {                                // 只留鏡頭看得到的植物
  const src = title ? A.b.tplants : A.b.plants, grp = title ? A.tplants : A.plants; plantVis = []; let n = 0; if (!src) return;
  const m = VP; for (const [name, st, ct] of grp) { const md = A.models[name], s0 = n; const thin = dens < 1 && /^(grass|rice|fl)/.test(name); for (let i = st; i < st + ct; i++) { if (thin && i % 2) continue; const q = i * 7, x = src[q], y = src[q + 1], z = src[q + 2], h = md.h * src[q + 4]; const w = m[3] * x + m[7] * (y + h * .5) + m[11] * z + m[15]; if (w < .2) continue; const px = (m[0] * x + m[4] * (y + h * .5) + m[8] * z + m[12]) / w, py = (m[1] * x + m[5] * (y + h * .5) + m[9] * z + m[13]) / w, r = h * 2.2 / (w * .28); if (Math.abs(px) > 1.02 + r / (W / H) || Math.abs(py) > 1.02 + r) continue;
      const a = src[q + 3], k = src[q + 4] * md.s, c = Math.cos(a) * k, s = Math.sin(a) * k, o = md.o, t = src[q + 6]; plantBuf.set([c, 0, s, x - (c * o[0] + s * o[2]), 0, k, 0, y - k * o[1], -s, 0, c, z - (-s * o[0] + c * o[2]), t, t, t, 0, src[q + 5], (x * 1.7 + z * 2.3) % 6.283, k, 0], n * FL); n++; } if (n > s0) plantVis.push([name, s0, n - s0]); }
  if (n) dev.queue.writeBuffer(iB, PL0 * FL * 4, plantBuf, 0, n * FL);
}
function drawQ(p, first, count, ni = 1, fi = 0) { for (let d = 0; d < count; d += BATCH) p.drawIndexed(Math.min(BATCH, count - d) * 6, ni, 0, (first + d) * 4, fi); }
function ortho(sun, c, r) { const f = v3.norm(sun), e = [c[0] + f[0] * 60, c[1] + f[1] * 60, c[2] + f[2] * 60], v = lookAt(e, c, Math.abs(f[1]) > .95 ? [0, 0, 1] : [0, 1, 0]), n = 1, fr = 130; return mmul([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / (fr - n), 0, 0, 0, -n / (fr - n), 1], v); }

// L: 光線與天氣（見 looks.js）；E: { time, occ, spots, water, wind, title }
export function render(L, E) {
  const title = !!E.title, sun = L.sunDir; mode = title ? 'title' : 'game';
  const pk = (title ? 't' : 'g') + [VP[0], VP[5], VP[8], VP[12], VP[13], VP[14]].map(v => v.toFixed(2)).join(); if (pk !== plantKey) { plantKey = pk; if (E.only) plantVis = []; else buildPlants(title); }
  const SM = ortho(sun, title ? [13, 1, 12] : [14, 0, 8.6], title ? 30 : 23.5);
  U.set(VP, 0); U.set(SM, 16); U.set([...eye, E.time], 32); U.set([...sun, L.direct], 36); U.set([...L.sun, 1.25 / SS * (L.soft || 1)], 40); U.set([...L.sky, E.power === false ? 0 : 1], 44); const lw = E.power === false ? 0 : 1; U.set([L.lamp[0] * lw, L.lamp[1] * lw, L.lamp[2] * lw, E.flicker ?? 1], 48); U.set([...L.bounce, 0], 52); U.set([...L.fog, L.fogD], 56); U.set([...L.hor, L.fogH ?? .02], 60); U.set([...L.zen, L.cloud ?? .5], 64);
  U.set([E.wind[0], E.wind[1], E.wind[2], 0], 68); U.set([E.water || -1, E.water > 0 ? 1 : 0, L.wet, L.rain], 72); U.set([L.exp, L.con, L.sat, 0], 76); U.set([...(L.tint || [1, 1, 1]), 1 / Math.tan(fov / 2)], 80); const lt = A.light; U.set([...lt.o, 1 / lt.cell], 84); U.set([...lt.n, W / H], 88);
  const oc = E.occ || [], sp = E.spots || [], lm = A.lamps; for (let i = 0; i < 16; i++) U.set(oc[i] || [0, -99, 0, .01], 92 + i * 4); for (let i = 0; i < 4; i++) { const s = sp[i]; U.set(s ? [...s.p, s.i ?? 6] : [0, 0, 0, 0], 156 + i * 8); U.set(s ? [...s.d, s.c ?? .86] : [0, -1, 0, 1], 160 + i * 8); } for (let i = 0; i < 12; i++) U.set(lm[i] || [0, -99, 0, 0], 188 + i * 4);
  U.set([Math.min(16, oc.length), Math.min(4, sp.length), Math.min(12, lm.length), H / 2 / Math.tan(fov / 2)], 236); U.set([...(L.mid || L.hor), L.cirrus ?? 0], 240); U.set([E.flash || 0, title ? 1 : 0, 0, 0], 244); dev.queue.writeBuffer(uB, 0, U); dev.queue.writeBuffer(camB, 0, new Float32Array(IVP)); if (nGlow) dev.queue.writeBuffer(gwB, 0, glow, 0, nGlow * 8);
  // 動態模型排進同一個緩衝區
  order.length = 0; let n = 0; for (const [k, l] of lists) { const s = n; for (const e of l) { if (n >= MAXD) break; dyn.set(e, n * FL); n++; } if (n > s) order.push([k, nStatic + s, n - s]); } if (n) dev.queue.writeBuffer(iB, nStatic * FL * 4, dyn, 0, n * FL);
  const enc = dev.createCommandEncoder(), G = A.groups;
  const shPass = (tex, fn) => { const p = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tex.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(pip.shadow); p.setBindGroup(0, bgS); p.setIndexBuffer(xB, 'uint16'); fn(p); p.end(); };
  if (L.direct > 0) {
    const sk = pk.slice(0, 1) + sun.map(v => v.toFixed(3)).join() + plantVis.length + (E.shadowTag || ''); if (sk !== shadowKey) { shadowKey = sk; shPass(shS, p => { for (const g of title ? ['base', 'full'] : ['base', 'cap']) if (G[g]) for (const [f, c] of G[g]) if (c) drawQ(p, f, c); for (const [k, s, c] of plantVis) if (!/^(grass|rice)/.test(k)) { const m = A.models[k]; drawQ(p, m.q[0], m.q[1], c, PL0 + s); } }); }
    shPass(shD, p => { for (const [k, s, c] of order) { const m = A.models[k]; if (m.q[1] && !/^(f[A-Z])/.test(k)) drawQ(p, m.q[0], m.q[1], c, s); } });
  }
  const p = enc.beginRenderPass({ colorAttachments: [{ view: msaa.createView(), resolveTarget: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'discard', clearValue: E.clear ? { r: E.clear, g: E.clear, b: E.clear, a: 1 } : { r: 0, g: 0, b: 0, a: 1 } }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
  p.setBindGroup(0, bg); p.setBindGroup(1, bg1); p.setIndexBuffer(xB, 'uint16'); p.setPipeline(pip.op);
  for (const [k, s, c] of order) { const m = A.models[k]; if (m.q[1]) drawQ(p, m.q[0], m.q[1], c, s); }
  if (!E.only) for (const g of title ? ['base', 'full'] : ['base', 'cap']) if (G[g]) G[g].forEach(([f, c], d) => { if (c && d !== 3 && d !== 5) drawQ(p, f, c); });
  if (!E.only) for (const g of title ? ['far', 'skirt'] : ['skirt']) if (G[g]) G[g].forEach(([f, c], d) => { if (c && d !== 3 && d !== 5) drawQ(p, f, c, 1, 1); });
  if (E.other) for (const g of ['base', 'cap']) G[g].forEach(([f, c], d) => { if (c && d !== 3 && d !== 4) drawQ(p, f, c, 1, 2); });
  for (const [k, s, c] of plantVis) { const m = A.models[k]; drawQ(p, m.q[0], m.q[1], c, PL0 + s); }
  if (title || E.sky) { p.setPipeline(pip.sky); p.draw(3); }
  if (E.water > 0) { p.setPipeline(pip.water); p.draw(6); }
  p.setPipeline(pip.glass); for (const [k, s, c] of order) { const m = A.models[k]; if (m.g[1]) drawQ(p, m.g[0], m.g[1], c, s); }
  if (L.rain > 0) { p.setPipeline(pip.splash); p.draw(6, Math.round(1500 * L.rain)); p.setPipeline(pip.rain); p.draw(6, Math.round(3200 * L.rain)); }
  if (nGlow) { p.setPipeline(pip.glow); p.draw(6, nGlow); }
  p.end(); dev.queue.submit([enc.finish()]); pend++; lastSub = performance.now(); dev.queue.onSubmittedWorkDone().then(() => { pend = Math.max(0, pend - 1); }, () => { pend = 0; });
}
let pend = 0, lastSub = 0; export const busy = () => pend > 2 && performance.now() - lastSub < 700;   // GPU 還沒畫完前面幾格就先等，不要一直塞
export function stats(title) { const G = A.groups, sum = (g, ds) => (G[g] || []).reduce((a, [, c], d) => a + (ds.includes(d) ? c : 0), 0), st = title ? { base: sum('base', [0, 1, 2, 4]), full: sum('full', [0, 1, 2, 4]), far: sum('far', [0, 1, 2, 4]) } : { base: sum('base', [0, 1, 2, 4]), cap: sum('cap', [0, 1, 2, 4]) }; st.plants = plantVis.reduce((a, [k, , c]) => a + A.models[k].q[1] * c, 0); st.plantN = plantVis.reduce((a, [, , c]) => a + c, 0); st.dyn = order.reduce((a, [k, , c]) => a + (A.models[k].q[1] + A.models[k].g[1]) * c, 0); st.dynTop = order.map(([k, , c]) => [k, A.models[k].q[1] * c]).sort((a, b) => b[1] - a[1]).slice(0, 14); return st; }
export const done = () => dev.queue.onSubmittedWorkDone();
