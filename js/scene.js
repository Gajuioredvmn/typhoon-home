// 把遊戲狀態畫成畫面：人物、家人、物品、窗戶、天氣、鏡頭
import * as G from './gfx.js'; import * as Ac from './actors.js'; import * as L from './layout.js'; import * as Gd from './ground.js'; import * as Fx from './fx.js';
import { S, FAMILY, famPose, itemOn, station, windowSpot, phaseAt, ITEM } from './sim.js';
import { LOOKS, blend } from './looks.js';
import { v3 } from './mathx.js';
const GEN = L.STATIONS.find(q => q.k === 'gen'), PI = Math.PI, NW = L.WINDOWS.length, { T, RX, RY, RZ, S3, mm, mul, clamp, lerp, ease } = Ac;
export const SLOT_RGB = [[.9, .16, .1], [1, .72, .1], [.16, .42, .95], [.2, .72, .32]];

// ---------- 視角：不管哪一隊，自己家都在畫面正中、大門朝下
export const view = { team: 0 };
export const V = (x, z) => view.team ? [L.HW - x, 2 * L.MID - z] : [x, z], VY = a => view.team ? a + PI : a;

// ---------- 鏡頭：平常（auto）由電腦決定遠近，把自己和下一個要去的地方框在一起；house 是看整間房子
export const cam = { mode: 'auto', zoom: 1, k: 1, mx: 14, mz: 8, ox: 0, oz: 0, d: 15, pt: 0, px: 0, pz: 0 };
const FOV = .49, NEAR = 14.2, PITCH = .77;
export const inset = { l: 0, r: 0 };                           // 瀏海佔掉的左右寬度（畫面寬的比例），房子和院子要落在中間
export function startCam(me) { const [x, z] = V(me.x, me.z); Object.assign(cam, { mode: 'auto', zoom: 1, k: 0, mx: x, mz: z, ox: 0, oz: 0, d: NEAR, pt: 0 }); }
export function peek(x, z) { [cam.px, cam.pz] = V(x, z); cam.pt = 1.5; }   // 帶過去看一眼
function houseFrame(asp) {                                   // 左邊要看到沙堆、右邊要看到發電機
  const X0 = -4.4, X1 = 31.9, u = 1 - inset.l - inset.r, d = Math.max(35.6, (X1 - X0) / u / (2 * Math.tan(FOV / 2) * Math.max(.7, asp))), w = 2 * Math.tan(FOV / 2) * d * asp, slack = Math.max(0, w * u - (X1 - X0)); return { x: X0 - slack / 2 + w * (.5 - inset.l), y: .4, z: 7.05 + Math.min(1.2, (d - 35.6) * .05), d, pitch: .835 };
}
export function updateCam(dt, asp, me, t, g) {
  const h = houseFrame(asp), [mx, mz] = me ? V(me.x, me.z) : [14, 8], E = r => 1 - Math.exp(-dt * r), n = g && g.next, busy = me && (me.useProg > 0 || (me.task && me.task.sent)); cam.k += ((cam.mode === 'house' ? 0 : 1) - cam.k) * E(3.4); cam.mx += (mx - cam.mx) * E(9); cam.mz += (mz - cam.mz) * E(9); cam.pt = Math.max(0, cam.pt - dt);
  let ox = 0, oz = 0, d = NEAR, hx = Math.min(4.5, 2.4 * asp), hz = 3.0;                                     // 半個畫面裡不會被按鈕和單子擋住的範圍（公尺）
  if (cam.pt > 0) { ox = cam.px - mx; oz = cam.pz - mz; d = 15; } else if (busy) { const f = me.vyaw ?? 0; ox = Math.sin(f) * .5; oz = Math.cos(f) * .5; d = 11; }
  else if (n) { const [tx, tz] = V(n.x, n.z), dx = tx - mx, dz = tz - mz, l = Math.hypot(dx, dz) || 1, q = Math.max(1, Math.abs(dx) / (hx * 2), Math.abs(dz) / (hz * 2)), w = 1 - ease((q - 1.18) / .3), p = g.path[1] || [tx, tz], pl = Math.hypot(p[0] - mx, p[1] - mz) || 1, a = Math.min(2.6, l * .5); d = NEAR * lerp(1.1, Math.min(1.45, q), w); ox = lerp((p[0] - mx) / pl * a, dx * .5, w); oz = lerp((p[1] - mz) / pl * a * .8, dz * .5, w); }
  d *= cam.zoom; const far = cam.pt > 0; if (!far) { const mxo = hx * d / NEAR, vh = innerHeight, pm = vh / (2 * Math.tan(FOV / 2) * d) * Math.sin(PITCH); ox = clamp(ox, -mxo, mxo); oz = clamp(oz, .55 - (vh / 2 - 118) / (pm * 1.3), Math.max(-.4, .55 - (112 + 1.36 * vh / (.5 * d) - vh / 2) / pm)); }   // 人不能躲到上面的單子後面，也不能被下面的步驟列擋住 const r = E(far ? 5 : 2.1); cam.ox += (ox - cam.ox) * r; cam.oz += (oz - cam.oz) * r; cam.d += (d - cam.d) * E(busy ? 3 : 2);
  const k = ease(cam.k), sh = Fx.shake * Fx.shake * .32, a = Math.sin(t * 47) * sh, b = Math.sin(t * 61 + 1) * sh, sf = (inset.r - inset.l) * .5 * 2 * Math.tan(FOV / 2) * cam.d * asp;
  if (window.dbg && dbg.VIEW) { const w = dbg.VIEW; G.setCamera({ tx: w.at[0], ty: w.at[1], tz: w.at[2], dist: w.dist, pitch: w.pitch, yaw: w.yaw, fov: FOV }, asp); return; }   // 測試用：從別的角度看
  G.setCamera({ tx: lerp(h.x, cam.mx + cam.ox + sf, k) + a, ty: lerp(h.y, .9, k) + b, tz: lerp(h.z, cam.mz + cam.oz - .55, k), dist: lerp(h.d, cam.d, k), pitch: lerp(h.pitch, PITCH, k), yaw: 0, fov: FOV }, asp);
}

// ---------- 天氣：依時間慢慢變；閃電時間由時鐘決定，所有手機看到的一樣
const STAGE = [[0, 'sunset'], [150, 'storm'], [390, 'eye'], [420, 'storm2'], [660, 'dawn']], hash = n => { const x = Math.sin(n * 127.1 + 3.3) * 43758.5453; return x - Math.floor(x); };
const WIND = { prep: [.93, .37, .3], storm1: [.8, .6, 1], eye: [.8, .6, .06], storm2: [-.82, -.57, 1.3], sw: [.95, -.3, .6] };
export function weather(c) {
  let i = 0; while (i + 1 < STAGE.length && c >= STAGE[i + 1][0]) i++; const f = i ? ease((c - STAGE[i][0]) / 7) : 1; let lk = f < 1 ? blend(LOOKS[STAGE[i - 1][1]], LOOKS[STAGE[i][1]], f) : { ...LOOKS[STAGE[i][1]] };
  if (i === 0 && c > 60) { const u = clamp((c - 60) / 90, 0, 1); lk.sun = lk.sun.map((v, q) => v * (1 - u * [.45, .6, .7][q])); lk.bounce = lk.bounce.map((v, q) => v * (1 - u * [.45, .6, .7][q])); lk.sky = lk.sky.map(v => v * (1 - u * .25)); lk.lamp = lk.lamp.map((v, q) => lerp(v, [.95, .72, .46][q], u)); lk.wind = lerp(lk.wind, .62, u); lk.cloud = lerp(lk.cloud, .8, u); }
  const ph = phaseAt(c).key, w = WIND[ph], stormy = ph === 'storm1' || ph === 'storm2'; let flash = 0;
  if (stormy) { const n = Math.floor(c / 9), at = hash(n) * 6 + 1, u = c - n * 9 - at; if (hash(n + 77) < .72 && u > 0 && u < .7) flash = Math.max(0, 1 - u * 9) + (u > .16 ? Math.max(0, 1 - (u - .16) * 4.2) * .85 : 0); if (flash > .02) { const an = hash(n + 5) * 6.28; lk = { ...lk, direct: 1, sunDir: v3.norm([Math.cos(an) * .7, .75, -.35 - hash(n + 9) * .3]), sun: [1.0 * flash, 1.35 * flash, 2.2 * flash], soft: .8, sky: lk.sky.map((v, q) => v + flash * [.1, .14, .22][q]) }; } }
  const water = c < 150 ? 0 : c < 390 ? .05 * clamp((c - 240) / 120, 0, 1) : c < 660 ? .05 + .09 * clamp((c - 430) / 200, 0, 1) : .14 + .13 * clamp((c - 660) / 240, 0, 1);
  return { lk, flash, wind: [w[0], w[1], lk.wind], water, phase: ph, stormy };
}
const LANES = [{ ax: 'x', r: [-9, 38], w: [15.9, 19.4] }, { ax: 'x', r: [-9, 38], w: [16.2, 19.2] }, { ax: 'z', r: [-3, 20], w: [-6.5, -1.2] }, { ax: 'z', r: [-3, 20], w: [29.2, 34.5] }], TLANES = [{ ax: 'x', r: [-10, 40], w: [15.9, 19.5] }, { ax: 'x', r: [-10, 40], w: [18, 25.5] }, { ax: 'x', r: [-10, 40], w: [20, 26] }];

// ---------- 工作時離工作點多遠、多高
export function actGeom(p, act) {
  const t = p.team, st = k => { const s = station(t, k); return [s.x, s.z, s.y]; }; let q = null;
  if (act === 'saw') q = st('bench'); else if (act === 'fill') q = st('sand'); else if (act === 'start' || act === 'refuel') q = st('gen'); else if (act === 'water') q = [...st('sink').slice(0, 2), L.FLOOR + .7]; else if (act === 'brew') q = [...st('stove').slice(0, 2), L.FLOOR + .7]; else if (act === 'bag') q = [...st('door').slice(0, 2), 0];
  else if (act === 'board') { let b = 9; for (let i = 0; i < NW; i++) { const w = windowSpot(i + t * NW), d = Math.hypot(w.pos[0] - p.x, w.pos[1] - p.z); if (d < b) { b = d; q = [w.pos[0], w.pos[1], L.FLOOR + 1.4]; } } }
  else { let b = 9; for (const f of FAMILY) { const w = famPose(t, f.key), d = Math.hypot(w.x - p.x, w.z - p.z); if (d < b) { b = d; q = [w.x, w.z, L.FLOOR]; } } }
  return { dist: Math.hypot(q[0] - p.x, q[1] - p.z), wy: q[2] - p.y };
}
const occ = [], spots = [];
const shadowBlob = (x, y, z, r = .3) => { if (occ.length < 16) occ.push([x, y + .3, z, r]); };
function steps(p, x, z, dt, wet) {                           // 跑步揚塵、踩水
  if (p.sp > 2.2) { const s = Math.sign(Math.sin(p.ph)); if (s !== p.stepS) { p.stepS = s; if (wet) Fx.drops(x, p.y + .02, z, p.sp > 5 ? 5 : 2); else if (p.sp > 5) Fx.dust(x - Math.sin(p.vyaw) * .25, p.y, z - Math.cos(p.vyaw) * .25, 2, Gd.indoors(p.x, p.z) ? [.78, .72, .62] : [.6, .55, .44]); } }
}
function anim(p, dt) { p.sp = p.sp == null ? 0 : p.sp + ((p.mv || 0) - p.sp) * Math.min(1, dt * 12); if (p.sp < .15) { p.sp = 0; } p.ph = (p.ph || 0) + dt * (p.sp > 4.6 ? 13.5 : 4.2 + p.sp * 1.7) * (p.sp > 0 ? 1 : 0); if (!p.sp) p.ph = p.ph % (2 * PI) > .2 ? p.ph + (2 * PI - p.ph % (2 * PI)) * Math.min(1, dt * 14) : 0; }

const bracket = (x, y, z, r, h, c, t) => { const k = r + .05 + Math.sin(t * 6) * .035, w = .055, l = .17; for (const a of [-1, 1]) for (const b of [-1, 1]) { G.put('cube', mul(T(x + a * (k - l / 2), y, z + b * k), S3(l, w, w)), { t: c, e: .45 }); G.put('cube', mul(T(x + a * k, y, z + b * (k - l / 2)), S3(w, w, l)), { t: c, e: .45 }); if (h) G.put('cube', mul(T(x + a * k, y + l / 2, z + b * k), S3(w, l, w)), { t: c, e: .45 }); } };
function marker(x, y, z, c, t) { const b = Math.sin(t * 5) * .07 + y; for (const [w, h] of [[.36, .21], [.24, .13], [.12, .05]]) G.put('cube', mm(T(x, b + h, z), S3(w, .08, .1)), { t: c, e: .4 }); }
function ring(x, y, z, c, t, st) { for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI + t * .8, on = i / 12 < st; G.put('cube', mm(T(x + Math.sin(a) * .56, y + .03, z + Math.cos(a) * .56), RY(a), S3(.17, .025, .07)), { t: on ? c : [.25, .25, .25], e: on ? .32 : 0 }); } }

let lastBreak = 0; const doneFx = [];
// 世界事件的特效（窗戶破掉、釘好、堆好沙包、完成動作）
export function onEvent(e, players) {
  if (e.e === 'break' || e.e === 'board' || e.e === 'nail' || e.e === 'blow') { const tm = Math.floor(e.wi / NW); if (tm !== view.team) return; const w = L.WINDOWS[e.wi % NW], p = L.windowPose(w); if (e.e === 'break') { Fx.glassBreak(p.x, L.FLOOR + 1.5, p.z, p.nx, p.nz); Fx.addShake(.9); lastBreak = e.wi; } else if (e.e === 'blow') { Fx.chips(p.x + p.nx * .3, L.FLOOR + 1.6, p.z + p.nz * .3, 16); Fx.addShake(.4); } else { Fx.burst(p.x + p.nx * .4, L.FLOOR + 1.8, p.z + p.nz * .4, 12); } }
  else if (e.e === 'bag') { if (e.h === view.team) { const b = L.bagSpot(e.n); Fx.dust(b.x, b.y, b.z, 7, [.82, .74, .55]); Fx.addShake(.25); } }
  else if (e.e === 'wash') { if (e.h === view.team) { for (let i = 0; i < 4; i++) Fx.drops(12.4 + Math.random() * 1.4, .3, 16, 9); Fx.addShake(.3); } }
  else if (e.e === 'done') { const p = players && players.get(e.id); if (!p) return; const [x, z] = V(p.x, p.z), f = VY(p.yaw), X = x + Math.sin(f) * .7, Z = z + Math.cos(f) * .7; if (e.a === 'saw') Fx.chips(X, L.FLOOR + 1, Z, 10); if (e.a === 'feed' || e.a === 'comfort' || e.a === 'bandage') for (let i = 0; i < 4; i++) Fx.heart(X, L.FLOOR + 1.6, Z); if (e.a !== 'fill') Fx.burst(x, p.y + 2, z, 8); p.gladT = 1.1; }
}

// 地上的箭頭：深色底、亮黃面，一個接一個往目標跑
const YEL = [1, .78, .1], DARK = [.13, .05, .02];
let wet = 0; const floorY = (x, z) => Math.max(Gd.groundAt(x, z), wet);        // 淹水時箭頭浮在水面上
function chevron(x, z, a, s) { const y = floorY(x, z); for (const [c, w, up, l] of [[DARK, .27, .012, .62], [YEL, .165, .035, .53]]) for (const q of [-1, 1]) G.put('cube', mm(T(x, y + up, z), RY(a), S3(s, 1, s), T(q * .17, 0, -.02), RY(q * .82), S3(l, .03, w)), { t: c, e: c === YEL ? .6 : 0 }); }
function guideFx(g, arrows, t) {
  const n = g.next; for (const [x, z, a, d] of arrows) chevron(x, z, a, (.8 + .3 * clamp(1 - Math.abs(d - 2.2) / 5, 0, 1)) * clamp((d - .9) * 3, 0, 1) * clamp((g.len - d - .4) * 3, 0, 1));
  if (n && !n.wait) { const [x, z] = V(n.stand[0], n.stand[1]), r = .62 + .07 * Math.sin(t * 6), y = floorY(x, z); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI + t * .9; for (const [c, w, up] of [[DARK, .15, .012], [YEL, .085, .035]]) G.put('cube', mm(T(x + Math.sin(a) * r, y + up, z + Math.cos(a) * r), RY(a), S3(c === YEL ? .27 : .33, .03, w)), { t: c, e: c === YEL ? .5 : 0 }); } }
  for (const q of [n, g.act && (!n || g.act.x !== n.x || g.act.z !== n.z) ? g.act : null]) { if (!q || q.fam) continue; const [x, z] = V(q.x, q.z), c = q === n ? YEL : [1, 1, 1]; if (q.wi != null) { const w = L.WINDOWS[q.wi % NW], P = L.windowPose(w), sx = Math.abs(P.nz), b = Math.abs(Math.sin(t * 5)) * .06, hl = L.WTYPE[w.t].len / 2; for (const k of [-1, 1]) for (const h of [L.WTYPE[w.t].sill - .06, L.WTYPE[w.t].top + .06]) G.put('cube', mul(T(P.x + P.nx * .3 + k * hl * sx, L.FLOOR + h + (h > 1.8 ? b : -b), P.z + P.nz * .3 + k * hl * (1 - sx)), S3(sx ? .42 : .09, .09, sx ? .09 : .42)), { t: c, e: .5 }); } else { const [r, y] = MARK[q.k || q.a] || [.36, (q.y || 0) + .05]; bracket(x, y, z, r, 1, c, t); } }
}
// 工作站的提示框多大、多高
const MARK = { cups: [.62, L.FLOOR + .74], planks: [.95, L.FLOOR + .2], saw: [.85, L.FLOOR + .72], fill: [1.15, .3], gen: [.85, .1], sink: [.55, L.FLOOR + .74], heat: [.5, L.FLOOR + .84], brew: [.5, L.FLOOR + .84], wait: [.5, L.FLOOR + .84], bag: [.5, .06] };

export function drawGame({ dt, t, players, me, guide, arrows }) {
  const w = weather(S.clock), H = S.houses[view.team], tk = S.tickets[view.team], water = H.flooded ? Math.max(w.water, .41) : w.water; occ.length = 0; spots.length = 0; G.begin(); G.setBaseE(H.power ? 0 : .07 * (1 - w.lk.direct * (w.phase === 'prep' ? 1 : .3)));
  const asp = G.size()[0] / G.size()[1]; updateCam(dt, asp, me, t, guide); const all = [...players.values()], seeZ = 27;
  // 窗戶
  L.WINDOWS.forEach((q, i) => { const s = S.win[i + view.team * NW], hot = tk.find(x => x.type === 'win' && x.wi === i + view.team * NW), p = L.windowPose(q); Ac.windowAt(q, p, L.FLOOR + L.WTYPE[q.t].sill, { broken: s.broken, boarded: s.boarded, loose: tk.some(x => x.type === 'loose' && x.wi === i + view.team * NW), crack: !!hot, shake: hot ? 1 : w.stormy ? .35 : 0, t, front: q.w === 'front' }, i); if (s.broken && !s.boarded && w.lk.rain > .3 && Math.random() < dt * 14) Fx.drops(p.x + p.nx * (.5 + Math.random()) + (Math.random() - .5) * 1.6 * Math.abs(p.nz), L.FLOOR, p.z + p.nz * (.5 + Math.random()) + (Math.random() - .5) * 1.6 * Math.abs(p.nx), 1); });
  // 沙包牆
  for (let n = 0; n < H.bags; n++) { const b = L.bagSpot(n); G.put('bag', mm(T(b.x, b.y, b.z), RY(b.yaw))); }
  // 瓦斯爐、發電機
  const kt = itemOn(view.team, 'stove'), brewing = all.some(p => p.team === view.team && p.useAct === 'brew'); if (kt && kt.water > 0) { G.addGlow([5.35, L.FLOOR + .84, 1.05], .34, [.25, .5, 1], .7); if (kt.heat >= 1 && Math.random() < dt * 16) Fx.puff(5.62, L.FLOOR + 1.22, .86); else if (kt.heat > .5 && Math.random() < dt * 4) Fx.puff(5.62, L.FLOOR + 1.22, .86, [.95, .96, .97], .05); }
  if (H.genOn) { if (Math.random() < dt * 9) Fx.puff(GEN.x + .5 + (Math.random() - .5) * .1, .95, GEN.z - .3, [.5, .5, .52], .07, .8); G.addGlow([GEN.x, .9, GEN.z + .45], .5, [1, .75, .35], .5); }
  // 物品
  for (const it of S.items.values()) { if (it.holder) { it.sx = undefined; continue; } if (it.on && it === kt && brewing) continue; if (it.sx === undefined || Math.hypot(it.sx - it.x, it.sz - it.z) > 3) { it.sx = it.x; it.sy = it.y; it.sz = it.z; } const q = Math.min(1, dt * 18); it.sx += (it.x - it.sx) * q; it.sy += (it.y - it.sy) * q; it.sz += (it.z - it.sz) * q; const [x, z] = V(it.sx, it.sz); if (z > seeZ) continue; Ac.itemAt({ type: it.type, x, y: it.sy, z, yaw: VY(it.yaw), flying: it.flying }, t, it.on); if (!it.up && !it.flying) shadowBlob(x, it.y - .12, z, ITEM[it.type].r * .8); }
  // 家人
  for (const f of FAMILY) { const q = famPose(view.team, f.key), [x, z] = V(q.x, q.z), s = famSt[f.key]; s.ph += dt * (q.sp > .05 ? (f.key === 'g' ? 6.5 : 11) : 0); s.sp += ((q.sp || 0) - s.sp) * Math.min(1, dt * 10); const care = all.find(p => p.team === view.team && p.useProg > 0 && /feed|bandage|comfort/.test(p.useAct) && Math.hypot(p.x - q.x, p.z - q.z) < 1.7); let ty = VY(q.yaw); if (care) { const [cx, cz] = V(care.x, care.z); ty = Math.atan2(cx - x, cz - z) * .72; } let dy = ty - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * Math.min(1, dt * 9); s.sc += ((q.mood === 3 || (w.flash > .4 && f.key !== 'g') ? 1 : 0) - s.sc) * Math.min(1, dt * 10); const P = { x, y: L.FLOOR, z, yaw: s.yaw, t, sp: s.sp, ph: s.ph, scared: s.sc, happy: q.mood === 4 }; shadowBlob(x, L.FLOOR, z, f.key === 'd' ? .34 : .27); if (f.key === 'g') Ac.granny(P); else if (f.key === 'k') Ac.kid(P); else Ac.dog(P); if (q.mood === 4 && Math.random() < dt * 5) Fx.heart(x, L.FLOOR + (f.key === 'd' ? 1.1 : 1.9), z); }
  if (w.phase === 'prep') for (let i = 0; i < 3; i++) { const u = t * .16 + i * 2.1, st = Math.sin(t * .5 + i * 2) > .2; Ac.hen(29.6 + i * 1.45 + Math.sin(u) * .35, 0, 3.55 + Math.cos(u * 1.3) * .35, u * 1.3 + i, t + i, st); }
  // 玩家
  for (const p of all) {
    const [x, z] = V(p.x, p.z); if (z > seeZ + 1) continue; anim(p, dt); p.vyaw = p.vyaw == null ? VY(p.yaw) : p.vyaw + Math.atan2(Math.sin(VY(p.yaw) - p.vyaw), Math.cos(VY(p.yaw) - p.vyaw)) * Math.min(1, dt * 16); const it = p.hold ? S.items.get(p.hold) : null, act = p.useProg > 0 ? p.useAct : '', g = act ? actGeom(p, act) : null; p.gladT = Math.max(0, (p.gladT || 0) - dt); p.vy = p.vy == null ? p.y : p.vy + (p.y - p.vy) * Math.min(1, dt * 14);
    const o = Ac.hero({ x, y: p.vy, z, yaw: p.vyaw, k: p.slot, t, sp: act ? 0 : p.sp, ph: p.ph, seed: p.slot * 2.3, hold: it ? it.type : null, act, dist: g && g.dist, wy: g && g.wy, at: p.useProg * 1, face: p.gladT > 0 ? 'fHappy' : tk.some(q => q.age > q.dur * .7 || (q.t0 != null && S.clock - q.t0 > q.dur * .7)) && !act ? 'fWorry' : 'fIdle' });
    shadowBlob(x, p.vy, z, .3); steps(p, x, z, dt, water > .02 && !Gd.indoors(p.x, p.z) || H.flooded);
    if (act) workFx(act, o, t, dt, p, g);
    if (p === me) { if (!act) marker(x, p.vy + 2.42, z, SLOT_RGB[p.slot], t); ring(x, p.vy, z, SLOT_RGB[p.slot], t, 1); }
    if ((!S.houses[p.team].power || !Gd.indoors(p.x, p.z) && w.phase !== 'prep') && spots.length < 4) { const a = p.vyaw, q = [x + Math.sin(a) * .36, p.vy + .84, z + Math.cos(a) * .36]; spots.push({ p: q, d: v3.norm([Math.sin(a), -.24, Math.cos(a)]), i: Gd.indoors(p.x, p.z) ? 5.5 : 3.6, c: .84 }); G.addGlow([x + Math.sin(a) * .42, p.vy + .84, z + Math.cos(a) * .42], .16, [1, .86, .55], .7); }
  }
  wet = water > .015 ? water + .02 : 0; if (guide && !me.useProg) guideFx(guide, arrows || [], t);
  // 風中的雜物、燈的光暈
  Fx.debris(dt, w.wind, w.wind, clamp(w.wind[2] - .1, 0, 1.2), LANES); Fx.step(dt, (x, z) => { const [a, c] = view.team ? [L.HW - x, 2 * L.MID - z] : [x, z]; return Gd.groundAt(a, c); }); Fx.draw(t);
  const blink = H.power && w.stormy ? (Math.sin(t * 31) > .93 || w.flash > .3 ? .55 : 1) : 1; if (w.phase !== 'prep') { G.addGlow([13.1, L.FLOOR + 2.25, 15.4], .7, [1, .7, .36], H.power ? .55 : 0); G.addGlow([-3.4, 5.15, 20.4], 1.2, [1, .72, .4], .8); }
  if (w.flash > .7) Fx.addShake(.3);
  const bz = cam.k > .3 && cam.mz + cam.oz > 14.2; G.render(w.lk, { time: t, power: H.power, flicker: blink, wind: w.wind, water: water > .015 ? water : 0, occ, spots, flash: w.flash, other: bz, sky: false });
  return w;
}
const famSt = Object.fromEntries(FAMILY.map(f => [f.key, { ph: 0, sp: 0, yaw: 0, sc: 0 }]));
function workFx(act, o, t, dt, p) {
  const R = o.root, at = (x, y, z) => Ac.pt(R, x, y, z), hit = (f, off = 0) => { const a = Math.floor(t * f + off), k = p.hitN !== a; p.hitN = a; return k; };
  if (act === 'saw' && Math.random() < dt * 30) Fx.chips(...at(-.2, .95, .85), 1); if (act === 'board' && hit(2.1, .33)) { Fx.sparks(...at(-.32, 1.46, .7), 6); Fx.addShake(.12); } if (act === 'fill' && Math.random() < dt * 22) Fx.chips(...at(.3, .45, .95), 1, [.86, .7, .42]); if (act === 'start' && hit(1.25)) Fx.puff(...at(.3, .9, .9), [.55, .55, .56], .1, .9); if (act === 'water' && Math.random() < dt * 20) Fx.drops(...at(0, .95, .7), 1); if (act === 'brew' && Math.random() < dt * 14) Fx.puff(...at(.2, 1.1, .66), [.95, .96, .97], .06); if (act === 'comfort' && Math.random() < dt * 3) Fx.heart(...at(0, 1.5, .8)); if (act === 'bag' && Math.random() < dt * 14) Fx.dust(...at(0, .1, .7), 1, [.82, .74, .55]);
}

// ---------- 標題與大廳：站在家門口，招牌字在屋頂上被風吹得搖
let lobK = 0;
export function drawTitle({ dt, t, lobby }) {
  const lk = LOOKS.title, gust = .5 + .5 * Math.sin(t * .7) * Math.sin(t * 1.9 + 1), wd = [.94, .34, .4 + gust * .5]; occ.length = 0; G.begin(); G.setBaseE(0); const asp = G.size()[0] / G.size()[1], f = Math.max(1, 1.95 / asp);
  lobK += ((lobby ? 1 : 0) - lobK) * (1 - Math.exp(-dt * 2.6)); const k0 = ease(lobK), sw = Math.sin(t * .13);
  G.setCamera({ eye: [lerp(13.6 + sw * 1.3, 14 + sw * .5, k0), lerp(2.7, 2.35, k0) + Math.sin(t * .17) * .15, lerp(41, 28.8, k0)], at: [14, lerp(3.0, 1.62, k0), lerp(7.5, 15, k0)], fov: 2 * Math.atan(Math.tan(.25) * f) }, asp);
  const F = L.FLOOR, ry = G.A.title.ridge + .12; L.WINDOWS.forEach((w, i) => { if (w.w === 'front') Ac.windowAt(w, L.windowPose(w), F + L.WTYPE[w.t].sill, { t, boarded: i === 9, front: false }, i); });
  // 屋頂的字：「風」字鬆了，阿黃抱著它敲釘子
  for (let i = 0; i < 5; i++) { const w1 = i === 1 ? .05 + .09 * gust + .025 * Math.sin(t * 7) : .012 * Math.sin(t * 2 + i) * gust, x = 14 + (i - 2) * 4.2; G.put('T' + i, mm(T(x + 1.4 * (i === 1 ? 1 : 0), ry, 7.5), RZ(-w1), T(-1.4 * (i === 1 ? 1 : 0), 0, 0), S3(1.42, 1.42, 1.42))); }
  const h = (k, x, z, yaw, o = {}) => { const y = o.y ?? 0; Ac.hero({ k, x, y, z, yaw, t, sp: 0, ph: 0, seed: k * 2.3, ...o }); if (!y) shadowBlob(x, y, z); };
  if (!lobby) {
    h(3, 7.72, 8.5, PI, { y: ry - .12, act: 'board', dist: .7 }); if (Math.floor(t * 2.1 + .33) !== h.n) { h.n = Math.floor(t * 2.1 + .33); Fx.sparks(8.02, ry + 1.4, 7.8, 5); }
    h(0, 9.6, 16.3, PI, { act: 'board', hold: 'board', dist: .8 }); const u = (t * 2.2) % 19, back = (t * 2.2) % 38 > 19, x2 = back ? 17.6 - u * .52 : 7.72 + u * .52; for (const [bx, by, bz] of [[18.9, 0, 18.05], [18.95, 0, 18.55], [18.9, .31, 18.3]]) G.put('bag', mm(T(bx, by, bz), RY(.06))); h(2, x2, 18.4, back ? -PI / 2 : PI / 2, { hold: back ? null : 'bag', sp: 2.4, ph: t * 7.8 }); h(1, 20.4, 18.7, -.25, { act: 'wave' });
  } else lobby.forEach((p, i) => { const x = 14 + (i - (lobby.length - 1) / 2) * 2.5, a = clamp((t - (p.t0 ?? t - 9)) * 2.2, 0, 1), y = (1 - ease(a)) * 5; h(p.k, x, 18.6, (14 - x) * .03, { y: y > .02 ? y : 0, act: p.ai ? '' : 'wave', face: p.ai ? 'fBlink' : 'fHappy' }); if (a >= 1 && !p.landed) { p.landed = 1; Fx.dust(x, 0, 18.6, 9); } });
  Ac.granny({ x: 13.1, y: F, z: 14.35, yaw: .05, t, sp: 0, ph: 0, happy: Math.sin(t * .8) > -.2 }); shadowBlob(13.1, F, 14.35);
  if (!lobby) { const run = (u, f) => { const a = t * .95 - u, x = 24.0 + Math.cos(a) * 2.0, z = 18.25 + Math.sin(a) * .72; f({ x, y: 0, z, yaw: Math.atan2(-Math.sin(a) * 2.2, Math.cos(a) * .72), t, sp: 2.2, ph: t * 11.5, happy: u > 0 }); shadowBlob(x, 0, z, .28); }; run(0, Ac.kid); run(1.5, Ac.dog); } else { Ac.kid({ x: 9.3, y: 0, z: 17.4, yaw: .35, t, sp: 0, ph: 0, happy: 1 }); Ac.dog({ x: 19.0, y: 0, z: 18.0, yaw: -.6, t, sp: 0, ph: 0, happy: 1 }); shadowBlob(9.3, 0, 17.4, .25); shadowBlob(19.0, 0, 18.0, .3); }
  for (let i = 0; i < 3; i++) { const u = t * .14 + i * 2.1; Ac.hen(.2 + i * 1.4 + Math.sin(u) * .35, 0, 18.6 + Math.cos(u * 1.3) * .3, u * 1.3 + i, t + i, Math.sin(t * .5 + i * 2) > .1); }
  Fx.debris(dt, wd, wd, .35 + gust * .5, TLANES); Fx.step(dt, () => 0); Fx.draw(t);
  G.render(lk, { time: t, title: true, wind: wd, occ, spots: [], flicker: 1 });
}
void RX;
