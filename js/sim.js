// 颱風天守家：物品、工作站、動作、狀況單（房主手機負責判定，其他手機照著顯示）
import * as L from './layout.js';
import * as Gd from './ground.js';

export const ITEM = {
  plank: { name: '木板', r: .3 }, board: { name: '鋸好的木板', r: .36 }, bag: { name: '沙包', heavy: true, r: .3 }, fuel: { name: '油桶', heavy: true, r: .29 },
  kettle: { name: '水壺', r: .3 }, cup: { name: '泡麵', r: .25 }, noodle: { name: '泡好的麵', r: .25 }, kit: { name: '急救箱', r: .34 },
};
export const TYPES = Object.keys(ITEM);
export const FAMILY = L.FAMILY.map(f => ({ ...f, len: Math.hypot(f.path[1][0] - f.path[0][0], f.path[1][1] - f.path[0][1]) }));
export const famR = { g: .36, k: .3, d: .42 };
const NW = L.WINDOWS.length, F = L.FLOOR;

export const S = { items: new Map(), nextId: 1, st: [], houses: [], win: [], fam: [], time: 0, clock: 0, tickets: [[], []], over: null, nextEv: 30, evN: 0 };

// ---------- 颱風時間軸（秒）。遊戲 1 小時 = 真實 1 分鐘，18:00 開始
export const TIMELINE = [
  { key: 'prep', name: '外圍環流', sub: '快準備', until: 150 },
  { key: 'storm1', name: '暴風圈', sub: '風雨最強', until: 390 },
  { key: 'eye', name: '颱風眼', sub: '趁現在出門', until: 420 },
  { key: 'storm2', name: '後半暴風圈', sub: '風向反轉', until: 660 },
  { key: 'sw', name: '西南氣流', sub: '水越淹越高', until: 1e9 },
];
export function phaseAt(t) { return TIMELINE.find(p => t < p.until); }
export function clockText(t) { const m = 18 * 60 + Math.floor(t); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
// hp：沒處理好扣多少；bad：扣血時說明原因
export const TK = {
  win: { txt: '快破了', fix: '釘上木板', hp: 9, bad: '破了' }, loose: { txt: '木板鬆了', fix: '敲緊', hp: 5, bad: '木板被吹走' }, door: { txt: '淹水了', fix: '堆沙包', hp: 14, bad: '擋不住，水沖進來了' }, power: { txt: '停電了', fix: '發動發電機', hp: 8, bad: '一直沒電' },
  hunger: { txt: '肚子餓', fix: '煮泡麵', hp: 8, bad: '餓昏了' }, hurt: { txt: '受傷了', fix: '包紮', hp: 9, bad: '傷口惡化' }, scared: { txt: '嚇哭了', fix: '抱抱', hp: 5, bad: '哭到不行' },
};
export const rand = seed => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };

export function initSim(seed = 9157) {
  Object.assign(S, { nextId: 1, st: [], houses: [], win: [], fam: [], time: 0, clock: 0, tickets: [[], []], over: null, nextEv: 156, evN: 0, script: 0, tally: {}, rng: rand(seed) }); S.items.clear();
  for (let t = 0; t < 2; t++) {
    S.houses.push({ done: 0, raw: 0, bags: 0, genFuel: 45, genOn: false, power: true, hp: 100, fed: {}, bandaged: {}, comforted: {}, out: false });
    for (const d of L.STATIONS) { const [x, z] = L.toWorld(t, d.x, d.z); S.st.push({ ...d, h: t, x, z, spots: d.spots && d.spots.map(s => L.toWorld(t, ...s)), stockLeft: d.stock || 0 }); }
    for (const w of L.WINDOWS) S.win.push({ team: t, w: w.w, room: w.room, boarded: false, broken: false, nailT: -1 });
    S.fam.push(Object.fromEntries(FAMILY.map((f, i) => { const u = .2 + i * .25, [a, b] = f.path; return [f.key, { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, yaw: 0, dir: 1, mood: 0, moodT: 0, sp: 0, way: null, wt: 0 }]; })));
    for (const i0 of L.ITEM_SPOTS) { let i = i0; if (i.y > .5 && !i.on && Gd.slots.length) { const s = Gd.slots.slice().sort((a, b) => Math.hypot(a[0] - i0.x, a[2] - i0.z) - Math.hypot(b[0] - i0.x, b[2] - i0.z))[0]; i = { ...i0, x: s[0], y: s[1], z: s[2] }; } const [x, z] = L.toWorld(t, i.x, i.z), it = newItem(i.type, x, i.y, z, i.on ? key(t, i.on) : null); it.yaw = t ? Math.PI : 0; it.up = i.y > .5; if (i.type === 'kettle') { it.water = 3; it.heat = 1.2; } }
  }
}
const key = (t, k) => t + ':' + k;
export const station = (t, k) => S.st.find(s => s.h === t && s.k === k);
function newItem(type, x, y, z, on) { const it = { id: S.nextId++, type, x, y, z, yaw: 0, holder: null, on, up: false, water: 0, heat: 0, vx: 0, vy: 0, vz: 0, flying: false, thrower: null, flyT: 0 }; S.items.set(it.id, it); return it; }
export function itemOn(t, k) { const q = key(t, k); for (const it of S.items.values()) if (it.on === q) return it; return null; }
export const indoors = Gd.indoors;

// ---------- 家人：平常來回走動，被人碰到會讓開；有狀況時停下來等人（正面朝鏡頭）。位置用自己家的座標
export function famPose(t, k) { const s = S.fam[t][k], [x, z] = L.toWorld(t, s.x, s.z); return { x, z, yaw: s.yaw + (t ? Math.PI : 0), sp: s.sp, mood: s.mood }; }
const MOOD = { hunger: 1, hurt: 2, scared: 3 };
function tickFamily(dt, people) {
  for (let t = 0; t < 2; t++) { const ps = people.map(p => L.toLocal(t, p.x, p.z)); for (const f of FAMILY) {
    const s = S.fam[t][f.key], tk = S.tickets[t].find(q => q.fam === f.key), r = famR[f.key]; s.moodT = Math.max(0, s.moodT - dt); s.mood = tk ? MOOD[tk.type] : s.moodT > 0 ? 4 : 0; const cared = people.some(p => p.team === t && ((p.use && p.use.fam === f.key))); s.sp = 0; let yaw = 0;
    if (!s.mood && !cared) {
      const g = f.path[s.dir > 0 ? 1 : 0]; s.wt -= dt; if (Math.hypot(g[0] - s.x, g[1] - s.z) < .2) { s.dir *= -1; s.way = null; s.wt = 0; }
      if (!s.way || s.wt <= 0) { const e = f.path[s.dir > 0 ? 1 : 0]; s.way = Gd.path(s.x, s.z, e[0], e[1]) || []; s.way.shift(); if (s.way.length) s.way[s.way.length - 1] = e; else s.way = [e]; s.wt = 1.6; }
      while (s.way.length > 1 && Math.hypot(s.way[0][0] - s.x, s.way[0][1] - s.z) < .22) s.way.shift(); const dx = s.way[0][0] - s.x, dz = s.way[0][1] - s.z, l = Math.hypot(dx, dz) || 1, ax = s.x + dx / l * .55, az = s.z + dz / l * .55; yaw = Math.atan2(dx, dz);
      if (ps.some(p => Math.hypot(p[0] - ax, p[1] - az) < .6)) { s.stop = (s.stop || 0) + dt; if (s.stop > .9) { s.dir *= -1; s.way = null; s.stop = 0; } } else { s.stop = 0; s.sp = f.speed; const m = Math.min(l, f.speed * dt); s.x += dx / l * m; s.z += dz / l * m; }
    }
    if (!cared) for (const p of ps) { const dx = s.x - p[0], dz = s.z - p[1], d = Math.hypot(dx, dz), m = .43 + r; if (d < m) { const k = Math.min(m - d, 3.4 * dt) / (d || 1); s.x += d > .01 ? dx * k : .05; s.z += dz * k; } }
    [s.x, s.z] = Gd.fit(s.x, s.z, r + .04); s.yaw = yaw;
  } }
}

const fwd = p => [Math.sin(p.yaw), Math.cos(p.yaw)], near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) <= r;
const facing = (p, x, z) => { const f = fwd(p), dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1; return (f[0] * dx + f[1] * dz) / l; };
export function windowSpot(gi) { const w = L.WINDOWS[gi % NW], t = Math.floor(gi / NW), q = L.windowPose(w); return { pos: L.toWorld(t, q.x + q.nx * .2, q.z + q.nz * .2), stand: L.toWorld(t, q.x + q.nx * .82, q.z + q.nz * .82) }; }
const held = p => p.hold ? S.items.get(p.hold) : null;
const ticketOf = (t, f) => S.tickets[t].find(f);

// ================= 動作：畫面上只有一顆大按鈕，按下去會做什麼都由這裡決定
// q：{ a 動作, id 物品, k 工作站, wi 窗戶, fam 家人 }
// 回傳 { label 按鈕上的字, ico, need 要做幾秒（0 = 馬上）, stand 站哪裡, fx fz 面向哪裡, x y z 東西的位置 }；現在做不到就回傳 null
export const crew = { all: null };                             // 場上所有人；站的位置有人佔著就換旁邊
const taken = (p, a) => { if (crew.all) for (const q of crew.all.values()) if (q !== p && Math.hypot(q.x - a[0], q.z - a[1]) < .62) return 3; return 0; }, byDist = (p, l) => l.length < 2 ? l[0] : l.map(a => [Math.hypot(p.x - a[0], p.z - a[1]) + taken(p, a), a]).sort((a, b) => a[0] - b[0])[0][1];
export function resolve(p, q) {
  const t = p.team, H = S.houses[t], it = held(p), h = it ? it.type : null, st = k => station(t, k), R = (o, s, label, ico, need = 0) => ({ ...q, x: o.x, y: o.y, z: o.z, fx: o.x, fz: o.z, stand: s, label, ico, need, act: q.a }), side = t ? -1 : 1;
  const spot = s => s.spots ? byDist(p, s.spots) : Gd.reachSpot(s.x, s.z, p.x, p.z) || Gd.standSpot(s.x, s.z, p.x, p.z), swap = h ? '改拿' : '拿';
  switch (q.a) {
    case 'pick': { const i = S.items.get(q.id); if (!i || i.holder || i.flying) return null; const on = i.on && st(i.on.split(':')[1]), s = on && on.spots ? spot(on) : Gd.reachSpot(i.x, i.z, p.x, p.z); return s ? R(i, s, swap + ITEM[i.type].name, i.type) : null; }
    case 'take': { const s = st(q.k); return s.stockLeft > 0 ? R(s, spot(s), swap + ITEM[s.gives].name, s.gives) : null; }
    case 'saw': { const b = itemOn(t, 'bench'), s = st('bench'); if (b && b.busy && b.busy !== p.id && h === 'plank') return { ...R(s, spot(s), '等工作台', 'saw'), wait: 1 }; if (b ? b.type !== 'plank' || b.busy && b.busy !== p.id : h !== 'plank') return null; return R(s, spot(s), '鋸木板', 'saw', 1.8); }
    case 'fill': { const s = st('sand'); return R(s, spot(s), '裝沙包', 'spade', 1.3); }
    case 'gen': { const s = st('gen'); if (h === 'fuel' && H.genFuel < 60) return { ...R(s, spot(s), H.genOn ? '加油' : '加油發動', 'fuel', 1.3), act: 'refuel' }; return H.genFuel > 0 && !H.genOn ? { ...R(s, spot(s), '拉繩發動', 'bulb', 1.1), act: 'start' } : null; }
    case 'sink': { const s = st('sink'); return h === 'kettle' && it.water < 3 ? { ...R(s, spot(s), '裝水', 'kettle', 1), act: 'water' } : null; }
    case 'heat': { const s = st('stove'); return h === 'kettle' && !itemOn(t, 'stove') ? R(s, spot(s), '放爐上煮', 'kettle') : null; }
    case 'brew': { const s = st('stove'), k = itemOn(t, 'stove'); if (h !== 'cup' || !k || k.type !== 'kettle' || k.heat < 1 || k.water < 1) return null; return R(s, spot(s), '沖熱水', 'noodle', 1); }
    case 'wait': { const s = st('stove'), [x, z] = L.toWorld(t, 4.3, 2.1); return { ...R(s, [x, z], '等水滾', 'kettle'), wait: 1 }; }
    case 'board': case 'nail': { const W = S.win[q.wi]; if (!W || Math.floor(q.wi / NW) !== t || (q.a === 'board' ? h !== 'board' || W.boarded : !W.boarded || !ticketOf(t, k => k.type === 'loose' && k.wi === q.wi))) return null; const w = windowSpot(q.wi); let s = w.stand; if (!Gd.clear(...s)) s = Gd.standSpot(...w.pos, ...s); return R({ x: w.pos[0], y: F + 1.5, z: w.pos[1] }, s, q.a === 'board' ? '釘窗戶' : '敲緊木板', 'hammer', q.a === 'board' ? 2 : 1.2); }
    case 'bag': { if (h !== 'bag' || H.bags >= L.DOOR_BAGS) return null; const b = L.bagSpot(H.bags), [x, z] = L.toWorld(t, b.x, b.z); return R({ x, y: .4, z }, byDist(p, [L.toWorld(t, b.x - .66, 16.74), L.toWorld(t, b.x + .66, 16.74)]), '堆沙包', 'bag', .7); }
    case 'feed': case 'bandage': case 'comfort': {
      const k = { feed: 'hunger', bandage: 'hurt', comfort: 'scared' }[q.a]; if (!ticketOf(t, x => x.type === k && x.fam === q.fam) || (q.a === 'feed' && h !== 'noodle') || (q.a === 'bandage' && h !== 'kit')) return null;
      const f = famPose(t, q.fam), r = .88 + famR[q.fam], c = [[1, 0], [-1, 0], [0, 1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7], [0, -1]].map(([a, b]) => [f.x + a * r * side, f.z + b * r * side, b < 0 ? 1.2 : 0]).filter(s => Gd.clear(s[0], s[1]) && !Gd.walled(s[0], s[1], f.x, f.z)).sort((a, b) => Math.hypot(p.x - a[0], p.z - a[1]) + a[2] - Math.hypot(p.x - b[0], p.z - b[1]) - b[2])[0], n = FAMILY.find(x => x.key === q.fam).name;   // 站在家人旁邊，鏡頭兩個人都看得到
      return R({ x: f.x, y: F + .9, z: f.z }, c ? [c[0], c[1]] : [f.x + r * side, f.z], { feed: '端給', bandage: '包紮', comfort: '抱抱' }[q.a] + n, { feed: 'noodle', bandage: 'gauze', comfort: 'dino' }[q.a], { feed: .7, bandage: 1.6, comfort: 1.2 }[q.a]);
    }
  } return null;
}
// 站的位置離自己多遠；隔著牆不算
export const REACH = 2.3;
export const inReach = (p, r, d = REACH) => !!r && near(p, r.stand[0], r.stand[1], d) && !Gd.walled(p.x, p.z, r.stand[0], r.stand[1]);
// 附近做得到的事裡最順手的一件（沒有照著指引走的時候用）
export function around(p) {
  const t = p.team, it = held(p), h = it ? it.type : null, c = [], add = (q, w = 0) => { const r = resolve(p, q); if (r && inReach(p, r, 1.7)) c.push([Math.hypot(p.x - r.x, p.z - r.z) - facing(p, r.x, r.z) * .7 + w, r]); };
  for (const k of S.tickets[t]) if (k.type === 'loose') add({ a: 'nail', wi: k.wi }, h ? 1 : 0); else if (k.type === 'scared') add({ a: 'comfort', fam: k.fam }, h ? 1 : 0); else if (k.type === 'hunger') add({ a: 'feed', fam: k.fam }, -1); else if (k.type === 'hurt') add({ a: 'bandage', fam: k.fam }, -1);
  if (!h) { for (const i of S.items.values()) if (!i.holder && !i.flying && near(p, i.x, i.z, 1.7) && !(i.type === 'kettle' && i.on && i.water > 0) && !(i.type === 'plank' && i.on)) add({ a: 'pick', id: i.id }); for (const s of S.st) if (s.h === t && s.kind === 'dispenser' && near(p, s.x, s.z, 2.4)) add({ a: 'take', k: s.k }); if (itemOn(t, 'bench')) add({ a: 'saw' }); add({ a: 'fill' }); add({ a: 'gen' }); }
  else { add({ a: 'saw' }); if (h === 'fuel') add({ a: 'gen' }); add({ a: 'sink' }); if (h === 'kettle' && it.water > 0) add({ a: 'heat' }); add({ a: 'brew' }); add({ a: 'bag' }); if (h === 'board') for (let i = 0; i < NW; i++) add({ a: 'board', wi: i + t * NW }); }
  return c.length ? c.sort((a, b) => a[0] - b[0])[0][1] : null;
}

// 放下時放哪裡：面前有桌子的空位就放上去，不然放在腳前的地上
const slotFree = (x, z) => { for (const q of S.items.values()) if (!q.holder && q.up && Math.hypot(q.x - x, q.z - z) < .55) return false; return true; };
export function dropSpot(p, it) {
  const f = fwd(p); let b = null, bs = 1e9; if (!ITEM[it.type].heavy) for (const s of Gd.slots) for (let t = 0; t < 2; t++) { const [x, z] = L.toWorld(t, s[0], s[2]), d = Math.hypot(p.x - x, p.z - z); if (d > 1.4 || !slotFree(x, z)) continue; const c = facing(p, x, z); if (c < .5) continue; const q = d - c * .6; if (q < bs) { bs = q; b = { x, y: s[1], z, up: true, yaw: t ? Math.PI : 0 }; } } if (b) return b;
  const r = ITEM[it.type].r; for (const d of [.82, .7, .58, .46]) { const x = p.x + f[0] * d, z = p.z + f[1] * d; if (Gd.near(x, z) > r && !Gd.walled(p.x, p.z, x, z)) return { x, y: Gd.groundAt(x, z), z, up: false, yaw: p.yaw }; }
  let x = p.x + f[0] * .4, z = p.z + f[1] * .4; for (let n = 0; n < 24 && Gd.near(x, z) < r; n++) { const e = .08, gx = Gd.near(x + e, z) - Gd.near(x - e, z), gz = Gd.near(x, z + e) - Gd.near(x, z - e), l = Math.hypot(gx, gz) || 1; x += gx / l * .05; z += gz / l * .05; } return { x, y: Gd.groundAt(x, z), z, up: false, yaw: p.yaw };
}

// ---------- 房主端執行。tell(文字) 只給那個玩家看；ev(e) 廣播給大家
const give = (p, it) => { it.holder = p.id; it.on = null; it.up = false; p.hold = it.id; };
export function drop(p) { const it = held(p); if (!it) return; Object.assign(it, dropSpot(p, it)); it.holder = null; it.on = null; p.hold = null; }
export function doThrow(p, tell) {
  if (!p.hold || p.use) return; const it = held(p);
  if (ITEM[it.type].heavy) { tell(ITEM[it.type].name + '太重，丟不動'); return; } if (!indoors(p.x, p.z)) { tell('外面風太大，丟不出去'); return; }
  const f = fwd(p); it.holder = null; p.hold = null; it.up = false; Object.assign(it, { x: p.x + f[0] * .5, y: p.y + 1.0, z: p.z + f[1] * .5, yaw: p.yaw, vx: f[0] * 6.4, vy: 2.6, vz: f[1] * 6.4, flying: true, thrower: p.id, flyT: 0 });
}
// 開始做一件事；q 是手機按鈕上顯示的那件事
export function perform(p, q, tell = () => {}) {
  if (S.over || p.use || !q) return false; const r = resolve(p, q); if (!r || r.wait || !near(p, r.stand[0], r.stand[1], REACH + .7)) return false; p.goT = 0;
  const h0 = held(p); if (h0 && ((r.a === 'pick' && S.items.get(q.id).type === h0.type) || (r.a === 'take' && station(p.team, q.k).gives === h0.type))) return false;   // 手上已經有一樣的（連線延遲時按了兩次）
  if (r.a === 'pick') { const i = S.items.get(q.id); if (p.hold) drop(p); give(p, i); return true; }
  if (r.a === 'take') { const s = station(p.team, q.k); if (p.hold) drop(p); s.stockLeft--; give(p, newItem(s.gives, p.x, p.y, p.z, null)); return true; }
  if (r.a === 'heat') { const s = station(p.team, 'stove'), it = held(p); Object.assign(it, { holder: null, on: key(p.team, 'stove'), up: true, x: s.x, y: s.y, z: s.z, yaw: p.team ? Math.PI : 0 }); p.hold = null; return true; }
  if (r.a === 'saw') { let b = itemOn(p.team, 'bench'); if (!b) { b = held(p); const s = station(p.team, 'bench'); Object.assign(b, { holder: null, on: key(p.team, 'bench'), up: true, x: s.x, y: s.y, z: s.z, yaw: p.team ? Math.PI : 0 }); p.hold = null; } else if (p.hold) drop(p); b.busy = p.id; }
  if (/^(fill|nail|comfort)$/.test(r.a) || r.act === 'start') if (p.hold) drop(p);
  p.use = { ...r, t: 0, holdId: p.hold, ox: r.stand[0], oz: r.stand[1] }; void tell; return true;
}
export function stopUse(p) { if (p.use && p.use.a === 'saw') { const b = itemOn(p.team, 'bench'); if (b && b.busy === p.id) b.busy = null; } p.use = null; }
export function useTick(p, dt, ev) {
  const u = p.use; if (!u) return; if (!near(p, u.stand[0], u.stand[1], 1.5) || p.hold !== u.holdId || (u.fam && !ticketOf(p.team, k => k.fam === u.fam)) || (u.a === 'nail' && !ticketOf(p.team, k => k.type === 'loose' && k.wi === u.wi))) { stopUse(p); return; }
  u.t += dt; if (u.t < u.need) return; stopUse(p); finish(p, u, ev);
}
function finish(p, u, ev) {
  const t = p.team, H = S.houses[t], it = held(p), eat = () => { S.items.delete(p.hold); p.hold = null; }, glad = () => { S.fam[t][u.fam].moodT = 2.2; };
  switch (u.act) {
    case 'saw': { const q = itemOn(t, 'bench'); if (q) { q.type = 'board'; q.busy = null; if (!p.hold) give(p, q); } break; }
    case 'fill': give(p, newItem('bag', p.x, p.y, p.z, null)); break;
    case 'start': H.genOn = true; break;
    case 'water': it.water = 3; it.heat = 0; break;
    case 'brew': { const k = itemOn(t, 'stove'); if (k) k.water--; it.type = 'noodle'; break; }
    case 'board': if (S.win[u.wi].boarded) break; ev({ e: 'board', wi: u.wi }); eat(); break;
    case 'nail': S.win[u.wi].nailT = S.time; ev({ e: 'nail', wi: u.wi }); break;
    case 'bag': ev({ e: 'bag', h: t, n: H.bags }); H.bags++; eat(); break;
    case 'refuel': H.genFuel = 100; eat(); break;
    case 'feed': H.fed[u.fam] = S.time; glad(); eat(); break;
    case 'bandage': H.bandaged[u.fam] = S.time; glad(); break;
    case 'comfort': H.comforted[u.fam] = S.time; glad(); break;
  }
  if (/^(start|board|nail|bag|feed|bandage|comfort)$/.test(u.act)) S.tally[p.id] = (S.tally[p.id] || 0) + 1; ev({ e: 'done', id: p.id, a: u.act }); if (u.act === 'refuel' && !H.genOn) perform(p, { a: 'gen' });   // 加完油直接拉繩發動
}
// 每支手機都會套用的世界變化；hook 給畫面做特效
export const hook = { fn: null };
export function applyEvent(e) {
  if (e.e === 'break') { const w = S.win[e.wi]; if (w) w.broken = true; } else if (e.e === 'board') { const w = S.win[e.wi]; if (w) w.boarded = true; } else if (e.e === 'blow') { const w = S.win[e.wi]; if (w) w.boarded = false; }
  if (hook.fn) hook.fn(e);
}

// ---------- 每格更新：丟出去的東西、地上的東西被踢開、水壺、發電機、家人
export function hostTick(dt, players) {
  S.time += dt; const ps = [...players.values()]; tickFamily(dt, ps);
  const bodies = ps.map(p => [p.x, p.z, .3]); for (let t = 0; t < 2; t++) for (const f of FAMILY) { const q = famPose(t, f.key); bodies.push([q.x, q.z, famR[f.key] - .06]); }
  for (const it of S.items.values()) {
    if (it.type === 'kettle' && it.on && it.on.endsWith(':stove') && it.water > 0) it.heat = Math.min(1.5, it.heat + dt / 8);
    if (!it.flying) {
      if (it.holder || it.up) continue; const r = ITEM[it.type].r; let mv = false;
      for (const b of bodies) { const dx = it.x - b[0], dz = it.z - b[1], d = Math.hypot(dx, dz), m = r + b[2]; if (d < m) { const k = d > .01 ? (m - d) / d : 1; it.x += dx * k + (d > .01 ? 0 : m); it.z += dz * k; mv = true; } }
      for (const o of S.items.values()) { if (o === it || o.holder || o.up || o.flying) continue; const dx = it.x - o.x, dz = it.z - o.z, d = Math.hypot(dx, dz), m = r + ITEM[o.type].r - .05; if (d < m) { const k = d > .01 ? (m - d) / d * .5 : .5; it.x += dx * k + (d > .01 ? 0 : .2); it.z += dz * k; mv = true; } }
      if (mv) { for (let n = 0; n < 6; n++) { const d = Gd.near(it.x, it.z), w = r * .9; if (d >= w) break; const e = .08, gx = Gd.near(it.x + e, it.z) - Gd.near(it.x - e, it.z), gz = Gd.near(it.x, it.z + e) - Gd.near(it.x, it.z - e), l = Math.hypot(gx, gz) || 1; it.x += gx / l * (w - d); it.z += gz / l * (w - d); } it.y = Gd.groundAt(it.x, it.z); }
      continue;
    }
    it.flyT += dt; it.vy -= 9.8 * dt; let nx = it.x + it.vx * dt, nz = it.z + it.vz * dt; const ny = it.y + it.vy * dt;
    for (const q of ps) { if (q.hold || (q.id === it.thrower && it.flyT < .35)) continue; if (Math.hypot(q.x - nx, q.z - nz) < .75 && ny > q.y + .3 && ny < q.y + 2) { it.flying = false; it.holder = q.id; q.hold = it.id; break; } } if (!it.flying) continue;
    // 撞到外牆就彈回來
    const [lx, lz, sd] = Gd.local(nx, nz), sg = sd ? -1 : 1; let cx = lx, cz = lz; if (lx < .7 || lx > L.HW - .7) { it.vx *= -.3; cx = Math.max(.7, Math.min(L.HW - .7, lx)); } if (lz < .7 || lz > L.HD - .7) { it.vz *= -.3; cz = Math.max(.7, Math.min(L.HD - .7, lz)); } if (cx !== lx || cz !== lz) [nx, nz] = L.toWorld(sd, cx, cz); void sg;
    it.x = nx; it.z = nz; it.y = ny; const land = (Gd.near(nx, nz) < .12 ? F + .75 : Gd.groundAt(nx, nz)); if (it.vy < 0 && ny <= land) settleItem(it);
  }
  for (const H of S.houses) if (H.genOn) { H.genFuel -= dt * .4; if (H.genFuel <= 0) { H.genFuel = 0; H.genOn = false; } }
}
function settleItem(it) {                                    // 落地：桌面有空位就停在桌上，不然滾到旁邊的地上
  it.flying = false; it.vx = it.vy = it.vz = 0; if (Gd.near(it.x, it.z) < .12) { let b = null, bd = .8; for (const s of Gd.slots) for (let t = 0; t < 2; t++) { const [x, z] = L.toWorld(t, s[0], s[2]), d = Math.hypot(x - it.x, z - it.z); if (d < bd && slotFree(x, z)) { bd = d; b = [x, s[1], z, t]; } } if (b) { it.x = b[0]; it.y = b[1]; it.z = b[2]; it.yaw = b[3] ? Math.PI : 0; it.up = true; return; } }
  const r = ITEM[it.type].r; for (let n = 0; n < 60 && Gd.near(it.x, it.z) < r; n++) { const e = .08, gx = Gd.near(it.x + e, it.z) - Gd.near(it.x - e, it.z), gz = Gd.near(it.x, it.z + e) - Gd.near(it.x, it.z - e), l = Math.hypot(gx, gz) || 1; it.x += gx / l * .06; it.z += gz / l * .06; } it.y = Gd.groundAt(it.x, it.z); it.up = false;
}

// ---------- 狀況單：兩隊收到同樣的狀況。開場照順序一種一種來，之後才隨機
const SCRIPT = [[8, 'hunger', 'g', 95], [46, 'scared', 'k', 50], [92, 'hunger', 'k', 85], [128, 'scared', 'd', 45], [166, 'power', '', 75]];
export const needBags = c => c < 390 ? 3 : 6;
export const windSides = c => c < 390 ? ['back', 'left'] : ['front', 'right'];
export const holes = t => S.win.filter(w => w.team === t && w.broken && !w.boarded).length;
function raise(t, type, wi, fam, dur, ev, rip = false, wash = 2) {
  const H = S.houses[t], l = S.tickets[t], k = S.clock, add = o => { l.push({ id: ++S.evN, type, t0: k, t0s: S.time, ...o, dur: dur || o.dur }); }; if (H.out) return;
  if (type === 'win') { const gi = wi + t * NW, W = S.win[gi]; if (l.some(x => x.wi === gi)) return; if (W.boarded && rip) { ev({ e: 'blow', wi: gi }); if (!W.broken) add({ wi: gi, who: W.room + '窗', dur: 48 }); } else if (W.boarded) { type = 'loose'; add({ wi: gi, who: W.room + '窗', dur: 34 }); } else if (!W.broken) add({ wi: gi, who: W.room + '窗', dur: 48 }); }
  else if (type === 'door') { const need = needBags(k); if (l.some(x => x.type === 'door')) return; if (H.bags >= need) { H.bags -= Math.min(wash, H.bags); ev({ e: 'wash', h: t }); } add({ need, who: '大門', dur: need > 3 ? 100 : 85 }); }
  else if (type === 'power') { H.gridDown = true; H.power = H.genOn; if (!H.genOn && !l.some(x => x.type === 'power')) add({ who: '家裡', dur: 55 }); }
  else if (!l.some(x => x.fam === fam)) add({ fam, who: FAMILY.find(f => f.key === fam).name, dur: { hunger: 70, scared: 36, hurt: 52 }[type] });
}
// 事件多久來一件：看兩家平均還有幾張單子沒處理，手腳快就來得快、忙不過來就緩一點；兩家收到的永遠一樣
// WANT：希望同時有幾張單子；GAP：最快、最慢隔幾秒。RIP：釘好的木板直接被整片吹走的機率；WASH：大水一次沖走幾包沙包
const WANT = (ph, k) => ph === 'storm1' ? 2 + (k - 150) / 100 : ph === 'storm2' ? 5 + (k - 420) / 90 : 7 + (k - 660) / 50;
const GAP = { storm1: [4, 16], storm2: [2.4, 11], sw: [1.6, 8] };
const RIP = { storm1: .3, storm2: .5, sw: .4 }, WASH = { storm1: 1, storm2: 2, sw: 3 };
const MIX = { storm1: [['win', 6], ['door', 1.5], ['hunger', 1.8], ['scared', 1.5]], storm2: [['win', 6], ['door', 2.2], ['hunger', 2.2], ['scared', 1.6], ['hurt', .8]], sw: [['win', 2.6], ['door', 3.2], ['hunger', 3], ['scared', 1.6], ['hurt', 1.8]] };
export function eventTick(dt, ev, notify) {
  if (S.over) return; S.clock += dt; const ph = phaseAt(S.clock), r = S.rng, k = S.clock, one = l => l[Math.floor(r() * l.length)];
  for (const H of S.houses) if (H.gridDown) H.power = H.genOn;
  while (S.script < SCRIPT.length && k >= SCRIPT[S.script][0]) { const [, type, fam, dur] = SCRIPT[S.script++]; for (let t = 0; t < 2; t++) raise(t, type, 0, fam, dur, ev); }
  const open = S.houses.filter(H => !H.out).length ? S.tickets.reduce((a, l) => a + l.length, 0) / S.houses.filter(H => !H.out).length : 9; if (GAP[ph.key] && k >= S.nextEv && (open < WANT(ph.key, k) || k > S.nextEv - GAP[ph.key][0] + GAP[ph.key][1])) {
    const st = MIX[ph.key]; let x = r() * st.reduce((a, b) => a + b[1], 0); const type = st.find(a => (x -= a[1]) < 0)[0];
    const sides = windSides(k), wi = one(L.WINDOWS.map((w, i) => i).filter(i => ph.key === 'sw' || sides.includes(L.WINDOWS[i].w))), fam = one(type === 'hunger' ? ['g', 'k'] : type === 'hurt' ? ['g', 'k', 'd'] : ['k', 'd']), rip = r() < RIP[ph.key]; for (let t = 0; t < 2; t++) raise(t, type, wi, fam, 0, ev, rip, WASH[ph.key]);
    S.nextEv = k + GAP[ph.key][0];
  }
  if (ph.key === 'eye') S.nextEv = Math.max(S.nextEv, 424);
  for (let t = 0; t < 2; t++) {
    const H = S.houses[t], add = []; if (H.gridDown && !H.genOn && !S.tickets[t].some(x => x.type === 'power')) raise(t, 'power', 0, '', 0, ev);
    S.tickets[t] = S.tickets[t].filter(tk => {
      const W = S.win[tk.wi], done = tk.type === 'win' ? W.boarded : tk.type === 'loose' ? W.nailT > tk.t0s : tk.type === 'door' ? H.bags >= tk.need : tk.type === 'power' ? H.genOn : (tk.type === 'hunger' ? H.fed : tk.type === 'hurt' ? H.bandaged : H.comforted)[tk.fam] > tk.t0s;
      if (done) { H.done++; if (tk.type === 'door') H.flooded = false; notify(t, 1, tk); return false; } if (S.clock - tk.t0 < tk.dur) return true;
      H.hp -= TK[tk.type].hp; notify(t, 0, tk);
      if (tk.type === 'win') { ev({ e: 'break', wi: tk.wi }); if (r() < .5) add.push(one(['g', 'k', 'd'])); } if (tk.type === 'loose') ev({ e: 'blow', wi: tk.wi });
      if (tk.type === 'door') H.flooded = true; return false;
    }); for (const f of add) raise(t, 'hurt', 0, f, 0, ev);
    if (!H.out) H.hp -= dt * (holes(t) * .03 + (H.flooded ? .05 : 0) + (S.clock > 720 ? .1 + (S.clock - 720) / 260 : 0)); if (H.hp <= 0 && !H.out) { H.raw = Math.round(H.hp * 100) / 100; H.hp = 0; H.out = true; H.outAt = S.clock; S.tickets[t] = []; }
  }
  const al = S.houses.map((H, i) => H.out ? -1 : i).filter(i => i >= 0); if (al.length < 2) { const [a, b] = S.houses, d = a.raw - b.raw || a.done - b.done; S.over = { winner: al.length ? al[0] : Math.abs(d) < 1e-6 ? -1 : d > 0 ? 0 : 1, at: S.clock, n: S.tally, close: al.length ? 0 : 1 }; }   // 同一刻倒下：比誰傷得輕，再比誰做完的狀況單多
}
export const ticketText = tk => ({ who: tk.who, txt: TK[tk.type].txt, fix: TK[tk.type].fix, hp: TK[tk.type].hp, bad: TK[tk.type].bad });

// ---------- 網路封包
const TT = Object.keys(TK), f2 = v => +v.toFixed(2);
export function packState() {
  return {
    it: [...S.items.values()].map(i => [i.id, TYPES.indexOf(i.type), f2(i.x), f2(i.y), f2(i.z), f2(i.yaw), i.holder, i.on, i.water, f2(i.heat), (i.flying ? 1 : 0) | (i.up ? 2 : 0)]),
    hs: S.houses.map(H => [H.bags, Math.round(H.genFuel), H.genOn ? 1 : 0, Math.round(H.hp), H.power ? 1 : 0, H.out ? 1 : 0, H.outAt || 0, H.flooded ? 1 : 0]), stk: S.st.map(s => s.stockLeft), t: f2(S.time), ck: f2(S.clock),
    fm: S.fam.map(m => FAMILY.map(f => { const s = m[f.key]; return [f2(s.x), f2(s.z), f2(s.yaw), s.mood, s.sp]; })),
    tk: S.tickets.map(l => l.map(x => [x.id, TT.indexOf(x.type), x.who, x.dur, +(S.clock - x.t0).toFixed(1), x.wi ?? -1, x.fam || '', x.need || 0])), ov: S.over, wn: S.win.map(w => (w.boarded ? 1 : 0) | (w.broken ? 2 : 0)).join(''),
  };
}
export function unpackState(m) {
  const old = new Map(S.items); S.items.clear(); for (const a of m.it) { const o = old.get(a[0]); S.items.set(a[0], { id: a[0], type: TYPES[a[1]], x: a[2], y: a[3], z: a[4], yaw: a[5], holder: a[6], on: a[7], water: a[8], heat: a[9], flying: !!(a[10] & 1), up: !!(a[10] & 2), sx: o ? o.sx : undefined, sy: o ? o.sy : undefined, sz: o ? o.sz : undefined }); }
  m.hs.forEach((h, i) => Object.assign(S.houses[i], { bags: h[0], genFuel: h[1], genOn: !!h[2], hp: h[3], power: !!h[4], out: !!h[5], outAt: h[6], flooded: !!h[7] })); m.stk.forEach((v, i) => { if (S.st[i]) S.st[i].stockLeft = v; });
  S.time = m.t; S.clock = m.ck; m.fm.forEach((l, t) => l.forEach((a, i) => { const s = S.fam[t][FAMILY[i].key], k = Math.hypot(s.x - a[0], s.z - a[1]) > .8 ? 1 : .35; s.x += (a[0] - s.x) * k; s.z += (a[1] - s.z) * k; s.yaw = a[2]; s.mood = a[3]; s.sp = a[4]; }));
  S.tickets = m.tk.map(l => l.map(a => ({ id: a[0], type: TT[a[1]], who: a[2], dur: a[3], age: a[4], wi: a[5] < 0 ? undefined : a[5], fam: a[6] || undefined, need: a[7] || undefined }))); S.over = m.ov; if (m.wn) S.win.forEach((w, i) => { w.boarded = !!(+m.wn[i] & 1); w.broken = !!(+m.wn[i] & 2); });
}
export const clientTick = dt => { S.time += dt; S.clock += dt; for (let t = 0; t < 2; t++) { for (const f of FAMILY) { const s = S.fam[t][f.key]; s.x += Math.sin(s.yaw) * s.sp * dt; s.z += Math.cos(s.yaw) * s.sp * dt; } for (const x of S.tickets[t]) if (x.age != null) x.age += dt; } };
export const ticketLeft = x => Math.max(0, x.dur - (x.age != null ? x.age : S.clock - x.t0));
export const ticketView = t => S.tickets[t].map(x => ({ id: x.id, type: x.type, wi: x.wi, fam: x.fam, need: x.need, ...ticketText(x), left: ticketLeft(x), dur: x.dur }));
