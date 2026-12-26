// 颱風天守家：物品、工作站、工序、狀況單（房主手機負責判定，其他手機照著顯示）
import * as L from './layout.js';
import * as Gd from './ground.js';

export const ITEM = {
  plank: { name: '木板', r: .3 }, board: { name: '鋸好的木板', r: .36 }, bag: { name: '沙包', heavy: true, r: .3 }, fuel: { name: '油桶', heavy: true, r: .24 },
  kettle: { name: '水壺', r: .24 }, cup: { name: '泡麵', r: .17 }, noodle: { name: '泡好的泡麵', r: .17 }, kit: { name: '急救箱', r: .28 },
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
const TK = {
  win: { txt: '窗', fix: '鋸木板釘窗', hp: 10 }, door: { txt: '水淹到門口', fix: '堆沙包', hp: 15 }, power: { txt: '停電了', fix: '加油發電', hp: 8 },
  hunger: { txt: '肚子餓', fix: '端泡麵', hp: 8 }, hurt: { txt: '受傷了', fix: '拿急救箱', hp: 10 }, scared: { txt: '嚇哭了', fix: '空手安撫', hp: 5 },
};
export const rand = seed => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };

export function initSim() {
  Object.assign(S, { nextId: 1, st: [], houses: [], win: [], fam: [], time: 0, clock: 0, tickets: [[], []], over: null, nextEv: 25, evN: 0, rng: rand(9157) }); S.items.clear();
  for (let t = 0; t < 2; t++) {
    S.houses.push({ bags: 0, genFuel: 0, genOn: false, power: true, hp: 100, fed: {}, bandaged: {}, comforted: {}, out: false });
    for (const d of L.STATIONS) { const [x, z] = L.toWorld(t, d.x, d.z); S.st.push({ ...d, h: t, x, z, spots: d.spots && d.spots.map(s => L.toWorld(t, ...s)), stockLeft: d.stock || 0 }); }
    for (const w of L.WINDOWS) S.win.push({ team: t, w: w.w, room: w.room, boarded: false, broken: false });
    S.fam.push(Object.fromEntries(FAMILY.map((f, i) => [f.key, { d: f.len * (.2 + i * .25), dir: 1, mood: 0, moodT: 0, sp: 0 }])));
    for (const i0 of L.ITEM_SPOTS) { let i = i0; if (i.y > .5 && !i.on && Gd.slots.length) { const s = Gd.slots.slice().sort((a, b) => Math.hypot(a[0] - i0.x, a[2] - i0.z) - Math.hypot(b[0] - i0.x, b[2] - i0.z))[0]; i = { ...i0, x: s[0], y: s[1], z: s[2] }; } const [x, z] = L.toWorld(t, i.x, i.z), it = newItem(i.type, x, i.y, z, i.on ? key(t, i.on) : null); it.yaw = t ? Math.PI : 0; it.up = i.y > .5; }
  }
}
const key = (t, k) => t + ':' + k;
export const station = (t, k) => S.st.find(s => s.h === t && s.k === k);
function newItem(type, x, y, z, on) { const it = { id: S.nextId++, type, x, y, z, yaw: 0, holder: null, on, up: false, water: 0, heat: 0, vx: 0, vy: 0, vz: 0, flying: false, thrower: null, flyT: 0 }; S.items.set(it.id, it); return it; }
export function itemOn(t, k) { const q = key(t, k); for (const it of S.items.values()) if (it.on === q) return it; return null; }
export const indoors = Gd.indoors;

// ---------- 家人：沿路線走動；有狀況時停下來等人（正面朝鏡頭）
export function famPose(t, k) {
  const f = FAMILY.find(q => q.key === k), s = S.fam[t][k], u = s.d / f.len, a = f.path[0], b = f.path[1], [x, z] = L.toWorld(t, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u);
  let yaw = s.mood || s.sp < .05 ? 0 : Math.atan2(b[0] - a[0], b[1] - a[1]) + (s.dir < 0 ? Math.PI : 0); if (t) yaw += Math.PI; return { x, z, yaw, sp: s.sp, mood: s.mood, dist: s.d };
}
const MOOD = { hunger: 1, hurt: 2, scared: 3 };
function tickFamily(dt, people) {
  for (let t = 0; t < 2; t++) for (const f of FAMILY) {
    const s = S.fam[t][f.key], tk = S.tickets[t].find(q => q.fam === f.key); s.moodT = Math.max(0, s.moodT - dt); s.mood = tk ? MOOD[tk.type] : s.moodT > 0 ? 4 : 0;
    const cared = people.some(p => p.use && p.use.fam === f.key && p.team === t), p0 = famPose(t, f.key), ax = p0.x + Math.sin(p0.yaw) * .5, az = p0.z + Math.cos(p0.yaw) * .5, block = people.some(p => Math.hypot(p.x - ax, p.z - az) < .75);
    if (s.mood || cared || (block && !s.wait)) { s.sp = 0; if (block && !s.mood) { s.waitT = (s.waitT || 0) + dt; if (s.waitT > 1.4) { s.dir *= -1; s.waitT = 0; } } continue; } s.waitT = 0;
    s.sp = f.speed; s.d += s.dir * f.speed * dt; if (s.d > f.len) { s.d = f.len; s.dir = -1; } if (s.d < 0) { s.d = 0; s.dir = 1; }
  }
}

const fwd = p => [Math.sin(p.yaw), Math.cos(p.yaw)], near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) <= r;
const facing = (p, x, z) => { const f = fwd(p), dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1; return (f[0] * dx + f[1] * dz) / l; }, score = (p, x, z) => Math.hypot(p.x - x, p.z - z) - facing(p, x, z) * .5;
export function windowSpot(gi) { const w = L.WINDOWS[gi % NW], t = Math.floor(gi / NW), q = L.windowPose(w); return { pos: L.toWorld(t, q.x + q.nx * .2, q.z + q.nz * .2), stand: L.toWorld(t, q.x + q.nx * .82, q.z + q.nz * .82) }; }
function windowSpots(t) { const o = []; for (let i = 0; i < NW; i++) { const gi = i + t * NW; if (S.win[gi].boarded) continue; const w = windowSpot(gi); o.push({ i: gi, x: w.stand[0], z: w.stand[1], fx: w.pos[0], fz: w.pos[1] }); } return o; }
function familyNear(p, t) { let b = null, bs = 1e9; for (const f of FAMILY) { const q = famPose(t, f.key); if (!near(p, q.x, q.z, 1.35)) continue; const s = score(p, q.x, q.z); if (s < bs) { bs = s; b = f; } } return b; }
// 工作時站哪裡、面向哪裡
function pose(p, t) {
  let fx = t.fx ?? t.x, fz = t.fz ?? t.z, s; const tm = p.team, side = tm ? -1 : 1;
  if (t.act === 'bag') { const b = L.bagSpot(S.houses[tm].bags);[fx, fz] = L.toWorld(tm, b.x, b.z); s = L.toWorld(tm, b.x - .66, 16.74); }
  else if (t.spots) { s = t.spots.slice().sort((a, b) => Math.hypot(p.x - a[0], p.z - a[1]) - Math.hypot(p.x - b[0], p.z - b[1]))[0]; if (t.act === 'brew') { fx += .28 * side; fz -= .1 * side; } }
  else if (t.fam) { const r = .88 + famR[t.fam], q = p.x < t.x ? -1 : 1; s = [[t.x + q * r, t.z], [t.x - q * r, t.z]].find(c => Gd.clear(...c)); if (!s) { const dx = p.x - t.x, dz = p.z - t.z, l = Math.hypot(dx, dz) || 1; s = [t.x + dx / l * r, t.z + dz / l * r]; } }   // 站在家人旁邊，鏡頭兩個人都看得到
  else if (t.act === 'board') { s = [t.x, t.z]; if (!Gd.clear(...s)) s = Gd.standSpot(fx, fz, ...s); }
  else s = Gd.standSpot(fx, fz, p.x, p.z);
  return { ...t, stand: s, fx, fz };
}

// ---------- 「使用」現在會做什麼（按鈕上的字也是看這裡）
export function useTarget(p) {
  const it = p.hold ? S.items.get(p.hold) : null, t = p.team, H = S.houses[t], sts = S.st.filter(s => s.h === t && near(p, s.x, s.z, s.r || 1.25)), pick = a => a.sort((x, y) => score(p, x.x, x.z) - score(p, y.x, y.z))[0], K = k => sts.find(s => s.kind === k);
  if (!it) {
    const c = []; for (const s of sts) {
      if (s.kind === 'bench') { const on = itemOn(t, 'bench'); if (on && on.type === 'plank') c.push({ ...s, act: 'saw', need: 2, label: '鋸木板' }); }
      if (s.kind === 'sand') c.push({ ...s, act: 'fill', need: 1.5, label: '裝沙包' });
      if (s.kind === 'gen' && H.genFuel > 0 && !H.genOn) c.push({ ...s, act: 'start', need: 1.2, label: '拉繩啟動' });
    }
    const b = pick(c); if (b) return pose(p, b);
    const f = familyNear(p, t); if (f) { const q = famPose(t, f.key); return pose(p, { x: q.x, z: q.z, fam: f.key, famName: f.name, act: 'comfort', need: 1.2, label: '安撫' + f.name }); }
    return null;
  }
  if (it.type === 'kettle') { const s = K('sink'); if (s && it.water < 3) return pose(p, { ...s, act: 'water', need: 1, label: '裝水' }); }
  if (it.type === 'cup') { const s = K('stove'), k = itemOn(t, 'stove'); if (s && k && k.type === 'kettle' && k.heat >= 1 && k.water > 0) return pose(p, { ...s, act: 'brew', need: 1, label: '沖泡麵' }); }
  if (it.type === 'board') { const w = pick(windowSpots(t).filter(w => near(p, w.x, w.z, 1.05))); if (w) return pose(p, { ...w, act: 'board', need: 2.5, label: '釘上窗戶' }); }
  if (it.type === 'bag') { const s = K('door'); if (s && H.bags < L.DOOR_BAGS) return pose(p, { ...s, act: 'bag', need: .8, label: '堆在門口' }); }
  if (it.type === 'fuel') { const s = K('gen'); if (s && H.genFuel < 60) return pose(p, { ...s, act: 'refuel', need: 1.5, label: '加油' }); }
  if (it.type === 'noodle' || it.type === 'kit') { const f = familyNear(p, t); if (f) { const q = famPose(t, f.key), n = it.type === 'noodle'; return pose(p, { x: q.x, z: q.z, fam: f.key, famName: f.name, act: n ? 'feed' : 'bandage', need: n ? .7 : 2, label: (n ? '端給' : '包紮') + f.name }); } }
  return null;
}
// ---------- 「拿／放」現在會做什麼
export function grabTarget(p) {
  const t = p.team;
  if (p.hold) {
    const it = S.items.get(p.hold), sts = S.st.filter(s => s.h === t && near(p, s.x, s.z, s.r || 1.25)), b = sts.find(s => s.kind === 'bench'), v = sts.find(s => s.kind === 'stove');
    if (it.type === 'plank' && b && !itemOn(t, 'bench')) return { kind: 'place', st: b, x: b.x, y: b.y, z: b.z, label: '放上工作台' };
    if (it.type === 'kettle' && v && !itemOn(t, 'stove')) return { kind: 'place', st: v, x: v.x, y: v.y, z: v.z, label: '放上瓦斯爐' };
    const s = dropSpot(p, it); return { kind: 'drop', ...s, label: s.up ? '放到桌上' : '放下' };
  }
  let b = null, bs = 1e9; for (const it of S.items.values()) { if (it.holder || it.flying || !near(p, it.x, it.z, it.up || it.on ? 1.5 : 1.25)) continue; if (Math.hypot(p.x - it.x, p.z - it.z) > .7 && facing(p, it.x, it.z) < .3) continue; const s = score(p, it.x, it.z); if (s < bs) { bs = s; b = it; } }
  if (b) return { kind: 'pick', it: b, x: b.x, y: b.y, z: b.z, label: '拿' + ITEM[b.type].name };
  for (const s of S.st) { if (s.h !== t || s.kind !== 'dispenser' || !near(p, s.x, s.z, s.r || 1.25)) continue; return s.stockLeft <= 0 ? { kind: 'none', x: s.x, y: s.y, z: s.z, label: s.name + '用完了' } : { kind: 'take', st: s, x: s.x, y: s.y, z: s.z, label: '拿' + ITEM[s.gives].name, left: s.stockLeft }; }
  return null;
}
// 放下時放哪裡：面前有桌子的空位就放上去，不然放在腳前的地上
const slotFree = (x, z) => { for (const q of S.items.values()) if (!q.holder && q.up && Math.hypot(q.x - x, q.z - z) < .45) return false; return true; };
function dropSpot(p, it) {
  const f = fwd(p); let b = null, bs = 1e9; for (const s of Gd.slots) for (let t = 0; t < 2; t++) { const [x, z] = L.toWorld(t, s[0], s[2]), d = Math.hypot(p.x - x, p.z - z); if (d > 1.4 || !slotFree(x, z)) continue; const c = facing(p, x, z); if (c < .5) continue; const q = d - c * .6; if (q < bs) { bs = q; b = { x, y: s[1], z, up: true, yaw: t ? Math.PI : 0 }; } } if (b) return b;
  const r = ITEM[it.type].r; for (const d of [.72, .6, .48, .36]) { const x = p.x + f[0] * d, z = p.z + f[1] * d; if (Gd.near(x, z) > r) return { x, y: Gd.groundAt(x, z), z, up: false, yaw: p.yaw }; }
  let x = p.x + f[0] * .4, z = p.z + f[1] * .4; for (let n = 0; n < 24 && Gd.near(x, z) < r; n++) { const e = .08, gx = Gd.near(x + e, z) - Gd.near(x - e, z), gz = Gd.near(x, z + e) - Gd.near(x, z - e), l = Math.hypot(gx, gz) || 1; x += gx / l * .05; z += gz / l * .05; } return { x, y: Gd.groundAt(x, z), z, up: false, yaw: p.yaw };
}

// ---------- 房主端的動作。tell(文字) 只給那個玩家看；ev(e) 廣播給大家
export function doGrab(p, tell) {
  const g = grabTarget(p); if (!g || p.use) return;
  if (g.kind === 'none') { tell(g.label); return; }
  if (g.kind === 'pick') { if (g.it.holder) return; g.it.holder = p.id; g.it.on = null; g.it.up = false; p.hold = g.it.id; return; }
  if (g.kind === 'take') { g.st.stockLeft--; const it = newItem(g.st.gives, p.x, p.y, p.z, null); it.holder = p.id; p.hold = it.id; return; }
  const it = S.items.get(p.hold); it.holder = null; p.hold = null;
  if (g.kind === 'place') { it.on = key(p.team, g.st.k); it.up = true; it.yaw = p.team ? Math.PI : 0; } else { it.up = g.up; it.yaw = g.yaw; } it.x = g.x; it.y = g.y; it.z = g.z;
}
export function doThrow(p, tell) {
  if (!p.hold || p.use) return; const it = S.items.get(p.hold);
  if (ITEM[it.type].heavy) { tell(ITEM[it.type].name + '太重，丟不動'); return; } if (!indoors(p.x, p.z)) { tell('外面風太大，丟不出去'); return; }
  const f = fwd(p); it.holder = null; p.hold = null; it.up = false; Object.assign(it, { x: p.x + f[0] * .5, y: p.y + 1.0, z: p.z + f[1] * .5, yaw: p.yaw, vx: f[0] * 6.4, vy: 2.6, vz: f[1] * 6.4, flying: true, thrower: p.id, flyT: 0 });
}
export function useTick(p, dt, tell, ev) {
  if (!p.useHeld) { p.use = null; return; }
  if (!p.use) { const t = useTarget(p); if (!t) { p.useHeld = false; tell('這裡沒有可以做的事'); return; } p.use = { ...t, t: 0, holdId: p.hold }; }
  const u = p.use; if (!near(p, u.x, u.z, (u.r || 1.35) + .5) || p.hold !== u.holdId) { p.use = null; p.useHeld = false; return; }
  u.t += dt; if (u.t < u.need) return; finish(p, u, tell, ev); p.use = null; p.useHeld = false;
}
function finish(p, u, tell, ev) {
  const t = p.team, H = S.houses[t], it = p.hold ? S.items.get(p.hold) : null, eat = () => { S.items.delete(p.hold); p.hold = null; }, glad = () => { const f = S.fam[t][u.fam]; f.moodT = 2.2; };
  switch (u.act) {
    case 'saw': { const q = itemOn(t, 'bench'); if (q) q.type = 'board'; break; }
    case 'fill': { const b = newItem('bag', p.x, p.y, p.z, null); b.holder = p.id; p.hold = b.id; break; }
    case 'start': H.genOn = true; break;
    case 'water': it.water = 3; it.heat = 0; break;
    case 'brew': { const k = itemOn(t, 'stove'); if (k) k.water--; it.type = 'noodle'; break; }
    case 'board': ev({ e: 'board', wi: u.i }); eat(); break;
    case 'bag': ev({ e: 'bag', h: t, n: H.bags }); H.bags++; eat(); break;
    case 'refuel': H.genFuel = 100; eat(); break;
    case 'feed': H.fed[u.fam] = S.time; glad(); eat(); break;
    case 'bandage': H.bandaged[u.fam] = S.time; glad(); break;
    case 'comfort': H.comforted[u.fam] = S.time; glad(); break;
  }
  ev({ e: 'done', id: p.id, a: u.act });
}
// 每支手機都會套用的世界變化；hook 給畫面做特效
export const hook = { fn: null };
export function applyEvent(e) {
  if (e.e === 'break') { const w = S.win[e.wi]; if (w) w.broken = true; } else if (e.e === 'board') { const w = S.win[e.wi]; if (w) w.boarded = true; }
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
  for (const H of S.houses) if (H.genOn) { H.genFuel -= dt * .5; if (H.genFuel <= 0) { H.genFuel = 0; H.genOn = false; } }
}
function settleItem(it) {                                    // 落地：桌面有空位就停在桌上，不然滾到旁邊的地上
  it.flying = false; it.vx = it.vy = it.vz = 0; if (Gd.near(it.x, it.z) < .12) { let b = null, bd = .8; for (const s of Gd.slots) for (let t = 0; t < 2; t++) { const [x, z] = L.toWorld(t, s[0], s[2]), d = Math.hypot(x - it.x, z - it.z); if (d < bd && slotFree(x, z)) { bd = d; b = [x, s[1], z, t]; } } if (b) { it.x = b[0]; it.y = b[1]; it.z = b[2]; it.yaw = b[3] ? Math.PI : 0; it.up = true; return; } }
  const r = ITEM[it.type].r; for (let n = 0; n < 60 && Gd.near(it.x, it.z) < r; n++) { const e = .08, gx = Gd.near(it.x + e, it.z) - Gd.near(it.x - e, it.z), gz = Gd.near(it.x, it.z + e) - Gd.near(it.x, it.z - e), l = Math.hypot(gx, gz) || 1; it.x += gx / l * .06; it.z += gz / l * .06; } it.y = Gd.groundAt(it.x, it.z); it.up = false;
}

// ---------- 狀況單：兩隊收到同樣的狀況
export function eventTick(dt, ev, notify) {
  if (S.over) return; S.clock += dt; const ph = phaseAt(S.clock), r = S.rng, k = S.clock;
  for (const H of S.houses) if (H.gridDown) H.power = H.genOn;
  if (ph.key !== 'eye' && k >= S.nextEv) {
    let type; if (ph.key === 'prep') type = r() < .5 ? 'hunger' : 'scared'; else { const w = [['win', 5], ['door', ph.key === 'storm1' ? 1.5 : 3], ['power', 1], ['hunger', 2], ['scared', 1.5]]; let x = r() * w.reduce((a, b) => a + b[1], 0); type = w.find(a => (x -= a[1]) < 0)[0]; }
    const sides = ph.key === 'storm2' ? ['front', 'right'] : ['back', 'left'], loc = L.WINDOWS.map((w, i) => i).filter(i => sides.includes(L.WINDOWS[i].w)), wi = loc[Math.floor(r() * loc.length)], fam = FAMILY[Math.floor(r() * FAMILY.length)], need = ph.key === 'storm1' ? 3 : ph.key === 'storm2' ? 6 : 7;
    for (let t = 0; t < 2; t++) {
      const H = S.houses[t], l = S.tickets[t]; if (H.out) continue; let tk = null;
      if (type === 'win') { const gi = wi + t * NW, W = S.win[gi]; if (!W.boarded && !W.broken && !l.some(x => x.type === 'win' && x.wi === gi)) tk = { wi: gi, who: W.room, dur: 45 }; }
      else if (type === 'door') { if (H.bags < need && !l.some(x => x.type === 'door')) tk = { need, who: `要 ${need} 包`, dur: 55 }; }
      else if (type === 'power') { if (!H.gridDown) { H.gridDown = true; H.power = H.genOn; } if (!H.genOn && !l.some(x => x.type === 'power')) tk = { who: '', dur: 50 }; }
      else if (type === 'hunger') { if (!l.some(x => x.fam === fam.key)) tk = { fam: fam.key, who: fam.name, dur: 70 }; }
      else if (!l.some(x => x.fam === 'k')) tk = { fam: 'k', who: '小孩', dur: 30 };
      if (tk) l.push({ id: ++S.evN, type, t0: k, ...tk });
    }
    S.nextEv = k + (ph.key === 'prep' ? 45 : ph.key === 'storm1' ? 22 - Math.min(8, (k - 150) / 30) : ph.key === 'storm2' ? 13 : Math.max(5, 10 - (k - 660) / 60));
  }
  if (ph.key === 'eye') S.nextEv = Math.max(S.nextEv, 425);
  for (let t = 0; t < 2; t++) { const H = S.houses[t]; if (H.gridDown && !H.genOn && !H.out && !S.tickets[t].some(x => x.type === 'power')) S.tickets[t].push({ id: ++S.evN, type: 'power', who: '', dur: 50, t0: k }); }
  for (let t = 0; t < 2; t++) {
    const H = S.houses[t], add = []; S.tickets[t] = S.tickets[t].filter(tk => {
      const done = tk.type === 'win' ? S.win[tk.wi].boarded : tk.type === 'door' ? H.bags >= tk.need : tk.type === 'power' ? H.genOn : tk.type === 'hunger' ? (H.fed[tk.fam] || -1) > tk.t0s : tk.type === 'hurt' ? (H.bandaged[tk.fam] || -1) > tk.t0s : (H.comforted[tk.fam] || -1) > tk.t0s;
      if (tk.t0s == null) tk.t0s = S.time;
      if (done) { notify(t, 1, tk); return false; } if (S.clock - tk.t0 < tk.dur) return true;
      H.hp -= TK[tk.type].hp; notify(t, 0, tk);
      if (tk.type === 'win') { ev({ e: 'break', wi: tk.wi }); if (r() < .6) { const f = FAMILY[Math.floor(r() * 3)]; if (!S.tickets[t].some(x => x.fam === f.key)) add.push({ id: ++S.evN, type: 'hurt', fam: f.key, who: f.name, dur: 50, t0: S.clock }); } }
      if (tk.type === 'door') H.flooded = true; return false;
    }); S.tickets[t].push(...add);
    if (S.clock > 900 && !H.out) H.hp -= dt * .4; if (H.hp <= 0 && !H.out) { H.hp = 0; H.out = true; H.outAt = S.clock; }
  }
  const al = S.houses.map((H, i) => H.out ? -1 : i).filter(i => i >= 0); if (al.length < 2) S.over = { winner: al.length ? al[0] : -1, at: S.clock };
}
export const ticketText = tk => ({ title: (tk.who && !tk.who.startsWith('要') ? tk.who : '') + TK[tk.type].txt, note: tk.type === 'door' ? tk.who : '', fix: TK[tk.type].fix, hp: TK[tk.type].hp });

// ---------- 網路封包
const TT = Object.keys(TK), f2 = v => +v.toFixed(2);
export function packState() {
  return {
    it: [...S.items.values()].map(i => [i.id, TYPES.indexOf(i.type), f2(i.x), f2(i.y), f2(i.z), f2(i.yaw), i.holder, i.on, i.water, f2(i.heat), (i.flying ? 1 : 0) | (i.up ? 2 : 0)]),
    hs: S.houses.map(H => [H.bags, Math.round(H.genFuel), H.genOn ? 1 : 0, Math.round(H.hp), H.power ? 1 : 0, H.out ? 1 : 0, H.outAt || 0, H.flooded ? 1 : 0]), stk: S.st.map(s => s.stockLeft), t: f2(S.time), ck: f2(S.clock),
    fm: S.fam.map(m => FAMILY.map(f => { const s = m[f.key]; return [f2(s.d), s.dir, s.mood, s.sp]; })),
    tk: S.tickets.map(l => l.map(x => [x.id, TT.indexOf(x.type), x.who, x.dur, +(S.clock - x.t0).toFixed(1), x.wi ?? -1, x.fam || ''])), ov: S.over,
  };
}
export function unpackState(m) {
  const old = new Map(S.items); S.items.clear(); for (const a of m.it) { const o = old.get(a[0]); S.items.set(a[0], { id: a[0], type: TYPES[a[1]], x: a[2], y: a[3], z: a[4], yaw: a[5], holder: a[6], on: a[7], water: a[8], heat: a[9], flying: !!(a[10] & 1), up: !!(a[10] & 2), sx: o ? o.sx : undefined, sy: o ? o.sy : undefined, sz: o ? o.sz : undefined }); }
  m.hs.forEach((h, i) => Object.assign(S.houses[i], { bags: h[0], genFuel: h[1], genOn: !!h[2], hp: h[3], power: !!h[4], out: !!h[5], outAt: h[6], flooded: !!h[7] })); m.stk.forEach((v, i) => { if (S.st[i]) S.st[i].stockLeft = v; });
  S.time = m.t; S.clock = m.ck; m.fm.forEach((l, t) => l.forEach((a, i) => { const s = S.fam[t][FAMILY[i].key]; if (Math.abs(s.d - a[0]) > .6) s.d = a[0]; else s.d += (a[0] - s.d) * .35; s.dir = a[1]; s.mood = a[2]; s.sp = a[3]; }));
  S.tickets = m.tk.map(l => l.map(a => ({ id: a[0], type: TT[a[1]], who: a[2], dur: a[3], age: a[4], wi: a[5], fam: a[6] || undefined }))); S.over = m.ov;
}
export const clientTick = dt => { S.time += dt; S.clock += dt; for (let t = 0; t < 2; t++) { for (const f of FAMILY) { const s = S.fam[t][f.key]; s.d = Math.max(0, Math.min(f.len, s.d + s.dir * s.sp * dt)); } for (const x of S.tickets[t]) if (x.age != null) x.age += dt; } };
export function ticketView(t) { return S.tickets[t].map(x => ({ id: x.id, type: x.type, wi: x.wi, fam: x.fam, ...ticketText(x), left: Math.max(0, x.dur - (x.age != null ? x.age : S.clock - x.t0)), dur: x.dur })); }
