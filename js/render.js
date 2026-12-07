// WebGPU renderer: ray-marched voxel world + raster boxes (characters, debris) + rain
import { WGSL } from './shader.wgsl.js';
import * as Wd from './world.js';
import { v3, perspective, lookAt, mmul, minv } from './mathx.js';

let device, ctx, format, idxTex, poolBuf, poolCap = 0, hmapBuf, instBuf, uBuf, palBuf, bindGroup, depthTex, bgl;
let staticBuf = null, staticCount = 0, bindStatic = null;
let pipeFull, pipeCube, pipeRain, pipeSplash;
export const MAX_INST = 4096;
const uData = new Float32Array(468);
export const instData = new Float32Array(MAX_INST * 16);
export let instCount = 0;
export let gpuName = '';
export let VP = null, invVP = null, camPos = [0, 0, 0];

export function pushBox(p, s, q, col, glow) {
  if (instCount >= MAX_INST) return;
  instData.set([p[0], p[1], p[2], 0, s[0], s[1], s[2], 0, q[0], q[1], q[2], q[3], col[0], col[1], col[2], glow ? 2 : 1], instCount * 16);
  instCount++;
}
export function clearBoxes() { instCount = 0; }

export async function initGPU(canvas) {
  if (!navigator.gpu) throw new Error('這支手機的瀏覽器沒有開啟 WebGPU。iPhone 請更新到 iOS 26 並用 Safari 開啟；Android 請用最新版 Chrome。');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('找不到可用的 GPU。');
  device = await adapter.requestDevice();
  const info = adapter.info || {};
  gpuName = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ');
  ctx = canvas.getContext('webgpu');
  format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'opaque' });
  const mod = device.createShaderModule({ code: WGSL });
  if (mod.getCompilationInfo) {
    const ci = await mod.getCompilationInfo();
    const errs = ci.messages.filter(m => m.type === 'error');
    if (errs.length) throw new Error('Shader 錯誤：' + errs.map(e => e.lineNum + ':' + e.message).join(' / '));
  }
  const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  bgl = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: VF, buffer: { type: 'uniform' } },
    { binding: 1, visibility: VF, buffer: { type: 'uniform' } },
    { binding: 2, visibility: VF, texture: { sampleType: 'uint', viewDimension: '3d' } },
    { binding: 3, visibility: VF, buffer: { type: 'read-only-storage' } },
    { binding: 4, visibility: VF, buffer: { type: 'read-only-storage' } },
    { binding: 5, visibility: VF, buffer: { type: 'read-only-storage' } },
  ] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
  const ds = (write, cmp) => ({ format: 'depth24plus', depthWriteEnabled: write, depthCompare: cmp });
  pipeFull = device.createRenderPipeline({ layout, vertex: { module: mod, entryPoint: 'vsFull' }, fragment: { module: mod, entryPoint: 'fsMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' }, depthStencil: ds(true, 'always') });
  pipeCube = device.createRenderPipeline({ layout, vertex: { module: mod, entryPoint: 'vsCube' }, fragment: { module: mod, entryPoint: 'fsCube', targets: [{ format }] }, primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: ds(true, 'less') });
  pipeRain = device.createRenderPipeline({ layout, vertex: { module: mod, entryPoint: 'vsRain' }, fragment: { module: mod, entryPoint: 'fsRain', targets: [{ format, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }] }, primitive: { topology: 'triangle-list' }, depthStencil: ds(false, 'less') });
  pipeSplash = device.createRenderPipeline({ layout, vertex: { module: mod, entryPoint: 'vsSplash' }, fragment: { module: mod, entryPoint: 'fsRain', targets: [{ format, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }] }, primitive: { topology: 'triangle-list' }, depthStencil: ds(false, 'less') });
  uBuf = device.createBuffer({ size: uData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  palBuf = device.createBuffer({ size: Wd.palData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(palBuf, 0, Wd.palData);
  instBuf = device.createBuffer({ size: instData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  return device;
}

export function uploadWorld() {
  if (idxTex) { idxTex.destroy(); poolBuf.destroy(); hmapBuf.destroy(); }
  const { BX, BY, BZ } = Wd;
  idxTex = device.createTexture({ size: [BX, BY, BZ], dimension: '3d', format: 'r32uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: idxTex }, new Uint32Array(Wd.bidx.buffer), { bytesPerRow: BX * 4, rowsPerImage: BY }, [BX, BY, BZ]);
  makePool(Wd.poolCount + 2048);
  device.queue.writeBuffer(poolBuf, 0, Wd.pool, 0, Wd.poolCount * 512);
  hmapBuf = device.createBuffer({ size: Wd.hmap.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(hmapBuf, 0, Wd.hmap);
  rebind();
}
function makePool(bricks) {
  poolCap = bricks;
  poolBuf = device.createBuffer({ size: poolCap * 512, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
}
function rebind() {
  bindGroup = makeBind(instBuf);
  if (staticBuf) bindStatic = makeBind(staticBuf);
}
function makeBind(boxes) {
  return device.createBindGroup({ layout: bgl, entries: [
    { binding: 0, resource: { buffer: uBuf } },
    { binding: 1, resource: { buffer: palBuf } },
    { binding: 2, resource: idxTex.createView() },
    { binding: 3, resource: { buffer: poolBuf } },
    { binding: 4, resource: { buffer: hmapBuf } },
    { binding: 5, resource: { buffer: boxes } },
  ] });
}
// grass, neighbourhood and hills: uploaded once
export function setStaticBoxes(data, count) {
  if (staticBuf) staticBuf.destroy();
  staticBuf = device.createBuffer({ size: Math.max(64, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(staticBuf, 0, data);
  staticCount = count;
  if (idxTex) bindStatic = makeBind(staticBuf);
}

// upload the bricks that changed this frame (and their heightmap columns)
export function flushEdits() {
  const list = Wd.takeDirty();
  if (!list) return;
  if (Wd.poolCount > poolCap) {
    // pool grew past the GPU buffer: make a bigger one and upload everything
    poolBuf.destroy(); makePool(Wd.poolCount + 2048);
    device.queue.writeBuffer(poolBuf, 0, Wd.pool, 0, Wd.poolCount * 512);
    rebind();
  }
  const { BX, BY } = Wd;
  const idx32 = new Uint32Array(Wd.bidx.buffer);
  for (const bi of list) {
    const slot = Wd.bidx[bi];
    if (slot) device.queue.writeBuffer(poolBuf, (slot - 1) * 512, Wd.pool, (slot - 1) * 512, 512);
    const a = bi % BX, b = Math.floor(bi / BX) % BY, c = Math.floor(bi / (BX * BY));
    device.queue.writeTexture({ texture: idxTex, origin: [a, b, c] }, idx32, { offset: bi * 4, bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, 1]);
  }
  Wd.hmapForBricks(list);
  const { NX } = Wd;
  for (const bi of list) {
    const a = bi % BX, c = Math.floor(bi / (BX * BY));
    for (let k = c * 8; k < Math.min(Wd.NZ, c * 8 + 8); k++) device.queue.writeBuffer(hmapBuf, (a * 8 + NX * k) * 4, Wd.hmap, a * 8 + NX * k, Math.min(8, NX - a * 8));
  }
}

export function resize(canvas, scale) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr * scale));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr * scale));
  if (canvas.width !== w || canvas.height !== h || !depthTex) {
    canvas.width = w; canvas.height = h;
    if (depthTex) depthTex.destroy();
    depthTex = device.createTexture({ size: [w, h], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
  }
}

// cam: {tx, ty, tz, dist, pitch}
export function setCamera(canvas, cam) {
  const aspect = canvas.width / canvas.height;
  const eye = [cam.tx, cam.ty + Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.pitch) * cam.dist];
  const fovy = aspect >= 1 ? 40 * Math.PI / 180 : 2 * Math.atan(Math.tan(28 * Math.PI / 180) / aspect);
  VP = mmul(perspective(fovy, aspect, 0.3, 600), lookAt(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]));
  invVP = minv(VP); camPos = eye;
}
export function project(p) {
  const m = VP;
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  if (w <= 0) return null;
  return [x / w, y / w];
}

// env: {phase params, time, lightning, waterCm, cutaway, closeCut, cutZ, flash}
export function draw(env) {
  const ph = env.ph;
  uData.set(invVP, 0); uData.set(VP, 16);
  uData.set([camPos[0], camPos[1], camPos[2], env.cutMode || 0], 32);
  uData.set([Wd.NX, Wd.NY, Wd.NZ, Wd.vs], 36);
  uData.set([Wd.BX, Wd.BY, Wd.BZ, env.time], 40);
  uData.set([ph.sunDir[0], ph.sunDir[1], ph.sunDir[2], ph.shadow], 44);
  uData.set([ph.sun[0], ph.sun[1], ph.sun[2], ph.power], 48);
  uData.set([ph.sky[0], ph.sky[1], ph.sky[2], env.cutaway ? 1 : 0], 52);
  uData.set([ph.fog[0], ph.fog[1], ph.fog[2], ph.fogD], 56);
  uData.set([Wd.GROUND + env.waterCm / 100, env.waterCm > 0 ? 1 : 0, ph.wet, env.lightning], 60);
  if (env.flash) {
    uData.set([env.flash.pos[0], env.flash.pos[1], env.flash.pos[2], 1], 64);
    uData.set([env.flash.dir[0], env.flash.dir[1], env.flash.dir[2], Math.cos(0.42)], 68);
  } else uData.set([0, 0, 0, 0], 64);
  const lamps = Wd.lamps;
  uData.set([ph.power ? lamps.length : 0, ph.exp, ph.rain, ph.wind], 72);
  uData.set([0, 0, -ph.wind, 18], 76);
  uData.set([env.rainCx, env.cutZ, env.rainCz, 6000], 80);
  for (let i = 0; i < 24; i++) {
    const L = lamps[i]; if (!L) continue;
    uData.set([L.pos[0], L.pos[1], L.pos[2], 7.0], 84 + i * 4);
    const on = !env.housePower || env.housePower[L.house] !== false;
    uData.set(on ? [3.2, 2.5, 1.6, 0] : [0, 0, 0, 0], 180 + i * 4);
    uData.set([L.min[0], L.min[1], L.min[2], 0], 276 + i * 4);
    uData.set([L.max[0], L.max[1], L.max[2], 0], 372 + i * 4);
  }
  device.queue.writeBuffer(uBuf, 0, uData);
  if (instCount) device.queue.writeBuffer(instBuf, 0, instData, 0, instCount * 16);
  const enc = device.createCommandEncoder();
  const pass = enc.beginRenderPass({
    colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    depthStencilAttachment: { view: depthTex.createView(), depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' },
  });
  pass.setBindGroup(0, bindGroup);
  pass.setPipeline(pipeFull); pass.draw(3);
  if (instCount) { pass.setPipeline(pipeCube); pass.draw(36, instCount); }
  if (staticCount && bindStatic) { pass.setPipeline(pipeCube); pass.setBindGroup(0, bindStatic); pass.draw(36, staticCount); pass.setBindGroup(0, bindGroup); }
  if (ph.rain) { pass.setPipeline(pipeRain); pass.draw(6, 4000); pass.setPipeline(pipeSplash); pass.draw(6, 1800); }
  pass.end();
  device.queue.submit([enc.finish()]);
}

export const PHASES = [
  { name: '颱風前火燒雲', sunDir: v3.norm([-0.45, 0.32, -0.83]), sun: [6.2, 3.7, 1.6], shadow: 1, sky: [0.24, 0.22, 0.34], fog: [0.92, 0.58, 0.4], fogD: 0.0032, rain: 0, wind: 4, power: 1, exp: 0.95, wet: 0 },
  { name: '晴天', sunDir: v3.norm([-0.45, 0.8, 0.5]), sun: [2.6, 2.35, 2.0], shadow: 1, sky: [0.42, 0.52, 0.72], fog: [0.62, 0.74, 0.9], fogD: 0.004, rain: 0, wind: 2, power: 1, exp: 1.0, wet: 0 },
  { name: '暴風雨', sunDir: v3.norm([-0.2, 0.9, 0.4]), sun: [0.35, 0.37, 0.4], shadow: 0, sky: [0.38, 0.42, 0.48], fog: [0.30, 0.33, 0.37], fogD: 0.007, rain: 1, wind: 16, power: 1, exp: 1.2, wet: 1 },
  { name: '停電夜', sunDir: v3.norm([-0.2, 0.9, 0.4]), sun: [0, 0, 0], shadow: 0, sky: [0.07, 0.08, 0.115], fog: [0.04, 0.045, 0.065], fogD: 0.012, rain: 1, wind: 18, power: 0, exp: 1.9, wet: 1 },
];
