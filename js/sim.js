// 颱風天守家：物品、工作站、工序（房主手機負責判定，其他手機鏡像顯示）
import * as Wd from './world.js';

const L = c => c.map(Wd.S2L);
export const ITEM = {
  plank:  { name: '木板', size: [0.16, 0.05, 1.2], col: L([0.62, 0.45, 0.27]) },
  board:  { name: '鋸好的木板', size: [0.34, 0.1, 0.72], col: L([0.72, 0.54, 0.33]) },
  bag:    { name: '沙包', size: [0.42, 0.2, 0.3], col: L([0.74, 0.66, 0.47]), heavy: true },
  fuel:   { name: '油桶', size: [0.24, 0.34, 0.16], col: L([0.72, 0.1, 0.08]), heavy: true },
  kettle: { name: '水壺', size: [0.22, 0.2, 0.22], col: L([0.78, 0.8, 0.82]) },
  cup:    { name: '泡麵', size: [0.12, 0.12, 0.12], col: L([0.95, 0.82, 0.32]) },
  noodle: { name: '泡好的泡麵', size: [0.13, 0.14, 0.13], col: L([0.96, 0.56, 0.2]) },
  kit:    { name: '急救箱', size: [0.32, 0.14, 0.22], col: L([0.95, 0.95, 0.95]) },
};
export const TYPES = Object.keys(ITEM);

// stations, house-local coords (lx along the street, lz inward from the front wall)
const F = Wd.FLOOR, G = Wd.GROUND;
const ST_DEF = [
  { k: 'planks', name: '木板堆', lx: 27.45, lz: 4.4, y: F + 0.35, kind: 'dispenser', gives: 'plank', stock: 10 },
  { k: 'bench', name: '工作台', lx: 26.4, lz: 6.6, y: F + 0.82, kind: 'bench' },
  { k: 'stove', name: '瓦斯爐', lx: 3.6, lz: 14.5, y: F + 0.93, kind: 'stove' },
  { k: 'sink', name: '水槽', lx: 1.0, lz: 14.45, y: F + 0.86, kind: 'sink' },
  { k: 'cups', name: '泡麵', lx: 2.8, lz: 14.45, y: F + 0.87, kind: 'dispenser', gives: 'cup', stock: 8 },
  { k: 'gen', name: '發電機', lx: 29.25, lz: 3.3, y: G + 0.56, kind: 'gen', outdoor: true },
  { k: 'sand', name: '沙堆', lx: -1.8, lz: 7.5, y: G + 0.3, kind: 'sand', outdoor: true, r: 1.6 },
  { k: 'door', name: '大門', lx: 12.3, lz: -0.9, y: G, kind: 'door', outdoor: true },
];

// family members (same in both houses); placeholder walking loops until the family system arrives
export const FAMILY = [
  { key: 'g', name: '阿嬤', path: [[10.5, 4.2], [14.0, 4.2]], speed: 0.45 },
  { key: 'k', name: '小孩', path: [[9.0, 9.2], [16.0, 9.2]], speed: 1.6 },
  { key: 'd', name: '狗', path: [[1.5, 9.0], [5.5, 9.0]], speed: 1.8 },
].map(f => ({ ...f, len: Math.hypot(f.path[1][0] - f.path[0][0], f.path[1][1] - f.path[0][1]) }));
export function familyPose(h, f, t) {
  let d = (t * f.speed) % (f.len * 2); const back = d > f.len; if (back) d = 2 * f.len - d;
  const u = d / f.len;
  const [x, z] = Wd.toWorld(h, f.path[0][0] + (f.path[1][0] - f.path[0][0]) * u, f.path[0][1] + (f.path[1][1] - f.path[0][1]) * u);
  const [a, b] = Wd.toWorld(h, ...f.path[0]), [c, e] = Wd.toWorld(h, ...f.path[1]);
  let yaw = Math.atan2(c - a, e - b); if (back) yaw += Math.PI;
  return { x, z, yaw };
}

export const S = { items: new Map(), nextId: 1, st: [], houses: [], time: 0, clock: 0, tickets: [[], []], over: null, nextEv: 30, evN: 0 };

// ---------- typhoon timeline (seconds). One game hour = one real minute, starting at 18:00.
export const TIMELINE = [
  { key: 'prep', name: '外圍環流：快準備', until: 150, look: 0 },
  { key: 'storm1', name: '暴風圈', until: 390, look: 2 },
  { key: 'eye', name: '颱風眼：趁現在出門', until: 420, look: 1 },
  { key: 'storm2', name: '後半暴風圈：風向反轉', until: 660, look: 2 },
  { key: 'sw', name: '西南氣流：水越淹越高', until: 1e9, look: 2 },
];
export function phaseAt(t) { return TIMELINE.find(p => t < p.until); }
export function clockText(t) { const m = 18 * 60 + Math.floor(t); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
const TICKET_TXT = { win: '窗戶快破了', door: '水淹到門口', power: '停電了', hunger: '肚子餓了', hurt: '受傷了', scared: '被雷嚇哭了' };
const TICKET_FIX = { win: '鋸木板釘窗', door: '堆沙包', power: '加油啟動發電機', hunger: '泡麵端過去', hurt: '拿急救箱包紮', scared: '空手過去安撫' };
const TICKET_HP = { win: 10, door: 15, power: 8, hunger: 8, hurt: 10, scared: 5 };

export function initSim() {
  S.items.clear(); S.nextId = 1; S.st = []; S.houses = [];
  S.clock = 0; S.tickets = [[], []]; S.over = null; S.nextEv = 25; S.evN = 0; S.rng = Wd.rand(9157);
  for (const h of Wd.houses) {
    S.houses.push({ bags: 0, genFuel: 0, genOn: false, power: true, hp: 100, fed: {}, bandaged: {}, comforted: {}, out: false });
    for (const d of ST_DEF) {
      const [x, z] = Wd.toWorld(h, d.lx, d.lz);
      S.st.push({ ...d, h: h.id, x, z, stockLeft: d.stock || 0 });
    }
    const add = (type, lx, lz, y, on) => { const [x, z] = Wd.toWorld(h, lx, lz); newItem(type, x, y, z, on ? stKey(h.id, on) : null); };
    add('kettle', 3.6, 14.5, F + 0.93, 'stove');
    add('kit', 12.5, 11.0, F + 0.78);
    add('fuel', 29.0, 4.3, G);
    add('fuel', 29.4, 4.3, G);
  }
}
const stKey = (h, k) => h + ':' + k;
export function station(h, k) { return S.st.find(s => s.h === h && s.k === k); }
function newItem(type, x, y, z, on) {
  const it = { id: S.nextId++, type, x, y, z, yaw: 0, holder: null, on, water: 0, heat: 0, vx: 0, vy: 0, vz: 0, flying: false, thrower: null, flyT: 0 };
  S.items.set(it.id, it);
  return it;
}
function itemOn(h, k) { const key = stKey(h, k); for (const it of S.items.values()) if (it.on === key) return it; return null; }

// is a point inside one of the houses (throwing only works indoors)
export function indoors(x, z) {
  for (const h of Wd.houses) {
    const a = Wd.toWorld(h, 0.2, 0.2), b = Wd.toWorld(h, Wd.HW - 0.2, Wd.HD - 0.2);
    if (x > Math.min(a[0], b[0]) && x < Math.max(a[0], b[0]) && z > Math.min(a[1], b[1]) && z < Math.max(a[1], b[1])) return true;
  }
  return false;
}
function fwd(p) { return [Math.sin(p.yaw), Math.cos(p.yaw)]; }
function near(p, x, z, r) { return Math.hypot(p.x - x, p.z - z) <= r; }
function facing(p, x, z) { const f = fwd(p), dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1; return (f[0] * dx + f[1] * dz) / l; }
function score(p, x, z) { return Math.hypot(p.x - x, p.z - z) - facing(p, x, z) * 0.5; }

function windowSpots(team) {
  const out = [];
  Wd.windows.forEach((w, i) => {
    if (w.house !== team || w.boarded) return;
    const h = Wd.houses[w.house];
    const am = (w.a0 + w.a1) / 2;
    const m = w.wall === 'front' ? [am, 0.6] : w.wall === 'back' ? [am, Wd.HD - 0.6] : w.wall === 'left' ? [0.6, am] : [Wd.HW - 0.6, am];
    const [x, z] = Wd.toWorld(h, m[0], m[1]);
    out.push({ i, x, z });
  });
  return out;
}
function familyNear(p, team) {
  const h = Wd.houses[team];
  let best = null, bs = 1e9;
  for (const f of FAMILY) {
    const q = familyPose(h, f, S.time);
    if (!near(p, q.x, q.z, 1.1)) continue;
    const s = score(p, q.x, q.z); if (s < bs) { bs = s; best = f; }
  }
  return best;
}

// --- what "使用" would do right now (also used for the button label on every phone)
export function useTarget(p) {
  const it = p.hold ? S.items.get(p.hold) : null;
  const team = p.team;
  const sts = S.st.filter(s => s.h === team && near(p, s.x, s.z, s.r || 1.2));
  const pick = arr => arr.sort((a, b) => score(p, a.x, a.z) - score(p, b.x, b.z))[0];
  if (!it) {
    const c = [];
    for (const s of sts) {
      if (s.kind === 'bench') { const on = itemOn(team, 'bench'); if (on && on.type === 'plank') c.push({ ...s, act: 'saw', need: 2.0, label: '鋸木板' }); }
      if (s.kind === 'sand') c.push({ ...s, act: 'fill', need: 1.5, label: '裝沙包' });
      if (s.kind === 'gen' && S.houses[team].genFuel > 0 && !S.houses[team].genOn) c.push({ ...s, act: 'start', need: 1.0, label: '拉繩啟動發電機' });
    }
    const best = pick(c);
    if (best) return best;
    const f = familyNear(p, team);
    if (f) { const q = familyPose(Wd.houses[team], f, S.time); return { x: q.x, z: q.z, fam: f.key, famName: f.name, act: 'comfort', need: 1.2, label: '安撫' + f.name }; }
    return null;
  }
  if (it.type === 'kettle') { const s = sts.find(s => s.kind === 'sink'); if (s && it.water < 3) return { ...s, act: 'water', need: 1.0, label: '裝水' }; }
  if (it.type === 'cup') {
    const s = sts.find(s => s.kind === 'stove'); const k = itemOn(team, 'stove');
    if (s && k && k.type === 'kettle' && k.heat >= 1 && k.water > 0) return { ...s, act: 'brew', need: 0.8, label: '沖泡麵' };
  }
  if (it.type === 'board') { const w = windowSpots(team).filter(w => near(p, w.x, w.z, 1.0)); const t = pick(w); if (t) return { ...t, act: 'board', need: 2.5, label: '釘上窗戶' }; }
  if (it.type === 'bag') { const s = sts.find(s => s.kind === 'door'); if (s && S.houses[team].bags < Wd.DOOR_BAGS) return { ...s, act: 'bag', need: 0.8, label: '堆在門口' }; }
  if (it.type === 'fuel') { const s = sts.find(s => s.kind === 'gen'); if (s && S.houses[team].genFuel < 60) return { ...s, act: 'refuel', need: 1.5, label: '加油' }; }
  if (it.type === 'noodle' || it.type === 'kit') {
    const f = familyNear(p, team);
    if (f) { const q = familyPose(Wd.houses[team], f, S.time); return { x: q.x, z: q.z, fam: f.key, famName: f.name, act: it.type === 'noodle' ? 'feed' : 'bandage', need: it.type === 'noodle' ? 0.5 : 2.0, label: (it.type === 'noodle' ? '端給' : '幫忙包紮：') + f.name }; }
  }
  return null;
}

// --- what "拿／放" would do right now
export function grabTarget(p) {
  const team = p.team;
  if (p.hold) {
    const it = S.items.get(p.hold);
    const sts = S.st.filter(s => s.h === team && near(p, s.x, s.z, 1.2));
    const bench = sts.find(s => s.kind === 'bench'), stove = sts.find(s => s.kind === 'stove');
    if (it.type === 'plank' && bench && !itemOn(team, 'bench')) return { kind: 'place', st: bench, label: '放上工作台' };
    if (it.type === 'kettle' && stove && !itemOn(team, 'stove')) return { kind: 'place', st: stove, label: '放上瓦斯爐' };
    return { kind: 'drop', label: (surfaceInFront(p).raised ? '放到檯面上：' : '放下') + ITEM[it.type].name };
  }
  let best = null, bs = 1e9;
  for (const it of S.items.values()) {
    if (it.holder || it.flying) continue;
    if (!near(p, it.x, it.z, 1.0)) continue;
    const s = score(p, it.x, it.z); if (s < bs) { bs = s; best = it; }
  }
  if (best) return { kind: 'pick', it: best, label: '拿起' + ITEM[best.type].name };
  for (const s of S.st) {
    if (s.h !== team || s.kind !== 'dispenser' || !near(p, s.x, s.z, 1.1)) continue;
    if (s.stockLeft <= 0) return { kind: 'none', label: s.name + '用完了' };
    return { kind: 'take', st: s, label: '拿' + ITEM[s.gives].name + `（剩 ${s.stockLeft}）` };
  }
  return null;
}

// ---------- host-side actions. tell(pid, msg) shows a short message on that player's phone; ev(e) broadcasts a world edit
export function doGrab(p, tell) {
  const g = grabTarget(p);
  if (!g) return;
  if (g.kind === 'none') { tell(g.label); return; }
  if (g.kind === 'pick') { g.it.holder = p.id; g.it.on = null; p.hold = g.it.id; return; }
  if (g.kind === 'take') { g.st.stockLeft--; const it = newItem(g.st.gives, p.x, p.y, p.z, null); it.holder = p.id; p.hold = it.id; return; }
  const it = S.items.get(p.hold);
  if (g.kind === 'place') { it.holder = null; it.on = stKey(team(p), g.st.k); it.x = g.st.x; it.y = g.st.y; it.z = g.st.z; it.yaw = 0; p.hold = null; return; }
  const sp = surfaceInFront(p);
  it.holder = null; it.x = sp.x; it.z = sp.z; it.y = sp.y; it.yaw = p.yaw; p.hold = null;
}
// where a dropped item ends up: on top of a table/counter/bed/cabinet in front of you, otherwise on the floor
function solidAt(x, y, z) {
  const m = Wd.vget(Math.floor(x / Wd.vs), Math.floor(y / Wd.vs), Math.floor(z / Wd.vs));
  const fl = m ? Wd.PAL[m][3] % 16 : 0;
  return m && fl !== 4 && fl !== 5;
}
function topBelow(x, z, maxY) {
  for (let y = maxY; y > 0; y -= Wd.vs) if (solidAt(x, y, z)) return Math.floor(y / Wd.vs + 1) * Wd.vs;
  return 0;
}
export function surfaceInFront(p) {
  const f = fwd(p);
  for (const d of [0.55, 0.4, 0.25]) {
    const x = p.x + f[0] * d, z = p.z + f[1] * d;
    const top = topBelow(x, z, p.y + 1.3);
    // a wall or something too tall right in front: try closer
    if (solidAt(x, p.y + 1.35, z)) continue;
    if (top > p.y + 0.15 && top <= p.y + 1.3) return { x, y: top, z, raised: true };
    return { x, y: Math.max(top, Wd.groundAt(x, z, p.y + 0.3)), z, raised: false };
  }
  return { x: p.x, y: p.y, z: p.z, raised: false };
}
const team = p => p.team;
export function doThrow(p, tell) {
  if (!p.hold) return;
  const it = S.items.get(p.hold);
  if (ITEM[it.type].heavy) { tell(ITEM[it.type].name + '太重了，丟不動，只能扛'); return; }
  if (!indoors(p.x, p.z)) { tell('外面風太大，丟不出去'); return; }
  const f = fwd(p);
  it.holder = null; p.hold = null;
  it.x = p.x + f[0] * 0.4; it.y = p.y + 1.1; it.z = p.z + f[1] * 0.4; it.yaw = p.yaw;
  it.vx = f[0] * 6; it.vy = 2.2; it.vz = f[1] * 6; it.flying = true; it.thrower = p.id; it.flyT = 0;
}
// hold-to-use: called every host tick while the button is held
export function useTick(p, dt, tell, ev) {
  if (!p.useHeld) { p.use = null; return; }
  if (!p.use) {
    const t = useTarget(p);
    if (!t) { p.useHeld = false; tell('這裡沒有可以做的事'); return; }
    p.use = { ...t, t: 0, holdId: p.hold };
  }
  const u = p.use;
  if (!near(p, u.x, u.z, (u.r || 1.2) + 0.3) || p.hold !== u.holdId) { p.use = null; p.useHeld = false; return; }
  u.t += dt;
  if (u.t < u.need) return;
  finishUse(p, u, tell, ev);
  p.use = null; p.useHeld = false;
}
function finishUse(p, u, tell, ev) {
  const tm = p.team, H = S.houses[tm];
  const it = p.hold ? S.items.get(p.hold) : null;
  const consume = () => { S.items.delete(p.hold); p.hold = null; };
  switch (u.act) {
    case 'saw': { const pl = itemOn(tm, 'bench'); if (pl) { pl.type = 'board'; } tell('鋸好了，拿去釘窗戶'); break; }
    case 'fill': { const b = newItem('bag', p.x, p.y, p.z, null); b.holder = p.id; p.hold = b.id; break; }
    case 'start': H.genOn = true; tell('發電機啟動了'); break;
    case 'water': it.water = 3; it.heat = 0; tell('水裝好了，放上瓦斯爐燒開'); break;
    case 'brew': { const k = itemOn(tm, 'stove'); k.water--; it.type = 'noodle'; tell('泡好了，端給家人'); break; }
    case 'board': ev({ e: 'board', wi: u.i }); consume(); break;
    case 'bag': ev({ e: 'bag', h: tm, n: H.bags }); H.bags++; consume(); break;
    case 'refuel': H.genFuel = 100; consume(); tell('加滿油了'); break;
    case 'feed': H.fed[u.fam] = S.time; consume(); tell(u.famName + '吃飽了'); break;
    case 'bandage': H.bandaged[u.fam] = S.time; tell(u.famName + '包紮好了'); break;
    case 'comfort': H.comforted[u.fam] = S.time; tell(u.famName + '不怕了'); break;
  }
}
// apply a broadcast world edit (on every phone)
export function applyEvent(e) {
  if (e.e === 'break') { const w = Wd.windows[e.wi]; if (w && !w.broken) { w.broken = true; for (const b of w.cells) Wd.setL(b, 0); } }
  else if (e.e === 'board') Wd.boardWindow(e.wi);
  else if (e.e === 'bag') Wd.placeSandbag(e.h, e.n);
}

// ---------- per-tick world update on the host: thrown items, kettles, generators
export function hostTick(dt, players) {
  S.time += dt;
  for (const it of S.items.values()) {
    if (it.on && it.type === 'kettle' && it.on.endsWith(':stove') && it.water > 0) it.heat = Math.min(1.5, it.heat + dt / 8);
    if (!it.flying) continue;
    it.flyT += dt;
    it.vy -= 9.8 * dt;
    const nx = it.x + it.vx * dt, ny = it.y + it.vy * dt, nz = it.z + it.vz * dt;
    // a teammate with empty hands catches it
    for (const q of players.values()) {
      if (q.hold || (q.id === it.thrower && it.flyT < 0.35)) continue;
      if (Math.hypot(q.x - nx, q.z - nz) < 0.7 && ny > q.y + 0.4 && ny < q.y + 1.9) { it.flying = false; it.holder = q.id; q.hold = it.id; break; }
    }
    if (!it.flying) continue;
    const m = Wd.vget(Math.floor(nx / Wd.vs), Math.floor(ny / Wd.vs), Math.floor(nz / Wd.vs));
    if (m && (Wd.PAL[m][3] % 16) !== 4 && (Wd.PAL[m][3] % 16) !== 1) {
      it.flying = false; it.vx = it.vy = it.vz = 0;
      it.y = Wd.groundAt(it.x, it.z, it.y + 0.2);
    } else { it.x = nx; it.y = ny; it.z = nz; }
    if (it.y < 0) { it.flying = false; it.y = Wd.groundAt(it.x, it.z, 2); }
  }
  for (const H of S.houses) {
    if (H.genOn) { H.genFuel -= dt * 0.5; if (H.genFuel <= 0) { H.genFuel = 0; H.genOn = false; } }
  }
}

// ---------- 狀況單: the same schedule for both teams; ev(e) broadcasts world edits
const perHouse = 13;   // windows per house, same order in both houses
export function eventTick(dt, ev, notify) {
  if (S.over) return;
  S.clock += dt;
  const ph = phaseAt(S.clock);
  // power follows the generator once the grid is down
  for (const H of S.houses) if (H.gridDown) H.power = H.genOn;
  // spawn
  if (ph.key !== 'eye' && S.clock >= S.nextEv) {
    const r = S.rng;
    const k = S.clock;
    let type;
    if (ph.key === 'prep') type = r() < 0.5 ? 'hunger' : 'scared';
    else {
      const w = [['win', 5], ['door', ph.key === 'storm1' ? 1.5 : 3], ['power', 1], ['hunger', 2], ['scared', 1.5]];
      let sum = w.reduce((a, b) => a + b[1], 0), x = r() * sum;
      type = w.find(a => (x -= a[1]) < 0)[0];
    }
    const sides = ph.key === 'storm2' ? ['front', 'right'] : ['back', 'left'];
    const local = Wd.windows.slice(0, perHouse).map((w, i) => i).filter(i => sides.includes(Wd.windows[i].wall));
    const wi = local[Math.floor(r() * local.length)];
    const fam = FAMILY[Math.floor(r() * FAMILY.length)];
    const need = ph.key === 'storm1' ? 3 : ph.key === 'storm2' ? 6 : 7;   // during 西南氣流 the water beats any sandbag wall
    for (let t = 0; t < 2; t++) {
      const H = S.houses[t]; if (H.out) continue;
      const list = S.tickets[t];
      let tk = null;
      if (type === 'win') { const gi = wi + t * perHouse; const W = Wd.windows[gi]; if (!W.boarded && !W.broken && !list.some(x => x.type === 'win' && x.wi === gi)) tk = { type, wi: gi, label: W.room + TICKET_TXT.win, dur: 45 }; }
      else if (type === 'door') { if (H.bags < need && !list.some(x => x.type === 'door')) tk = { type, need, label: TICKET_TXT.door + `（要 ${need} 包）`, dur: 55 }; }
      else if (type === 'power') { if (!H.gridDown) { H.gridDown = true; H.power = H.genOn; } if (!H.genOn && !list.some(x => x.type === 'power')) tk = { type, label: TICKET_TXT.power, dur: 50 }; }
      else if (type === 'hunger') { if (!list.some(x => x.type === 'hunger' && x.fam === fam.key)) tk = { type, fam: fam.key, label: fam.name + TICKET_TXT.hunger, dur: 70 }; }
      else if (type === 'scared') { const kid = FAMILY.find(f => f.key === 'k'); if (!list.some(x => x.type === 'scared')) tk = { type, fam: kid.key, label: kid.name + TICKET_TXT.scared, dur: 30 }; }
      if (tk) { tk.id = ++S.evN; tk.t0 = k; tk.fix = TICKET_FIX[type]; list.push(tk); }
    }
    // events come faster as the storm goes on
    const gap = ph.key === 'prep' ? 45 : ph.key === 'storm1' ? 22 - Math.min(8, (k - 150) / 30) : ph.key === 'storm2' ? 13 : Math.max(5, 10 - (k - 660) / 60);
    S.nextEv = k + gap;
  }
  if (ph.key === 'eye') S.nextEv = Math.max(S.nextEv, 425);
  // a generator that runs dry during an outage puts the lights out again
  for (let t = 0; t < 2; t++) { const H = S.houses[t]; if (H.gridDown && !H.genOn && !H.out && !S.tickets[t].some(x => x.type === 'power')) S.tickets[t].push({ id: ++S.evN, type: 'power', label: TICKET_TXT.power, fix: TICKET_FIX.power, dur: 50, t0: S.clock }); }
  // resolve / fail
  for (let t = 0; t < 2; t++) {
    const H = S.houses[t];
    S.tickets[t] = S.tickets[t].filter(tk => {
      let done = false;
      if (tk.type === 'win') done = Wd.windows[tk.wi].boarded;
      else if (tk.type === 'door') done = H.bags >= tk.need;
      else if (tk.type === 'power') done = H.genOn;
      else if (tk.type === 'hunger') done = (H.fed[tk.fam] || -1) > tk.t0;
      else if (tk.type === 'hurt') done = (H.bandaged[tk.fam] || -1) > tk.t0;
      else if (tk.type === 'scared') done = (H.comforted[tk.fam] || -1) > tk.t0;
      if (done) { notify(t, '✔ ' + tk.label + '：解決了'); return false; }
      if (S.clock - tk.t0 < tk.dur) return true;
      H.hp -= TICKET_HP[tk.type];
      notify(t, '✘ ' + tk.label + `（耐久 -${TICKET_HP[tk.type]}）`);
      if (tk.type === 'win') {
        ev({ e: 'break', wi: tk.wi });
        if (S.rng() < 0.6) { const f = FAMILY[Math.floor(S.rng() * FAMILY.length)]; S.tickets[t].push({ id: ++S.evN, type: 'hurt', fam: f.key, label: f.name + '被碎玻璃' + TICKET_TXT.hurt, fix: TICKET_FIX.hurt, dur: 50, t0: S.clock }); }
      }
      if (tk.type === 'door') H.flooded = true;
      return false;
    });
    // late in the 西南氣流 the water just keeps coming in
    if (S.clock > 900 && !H.out) H.hp -= dt * 0.4;
    if (H.hp <= 0 && !H.out) { H.hp = 0; H.out = true; H.outAt = S.clock; }
  }
  const alive = S.houses.map((H, i) => H.out ? -1 : i).filter(i => i >= 0);
  if (alive.length < 2) S.over = { winner: alive.length ? alive[0] : -1, at: S.clock };
}

// ---------- compact snapshot for the network
export function packState() {
  return {
    it: [...S.items.values()].map(i => [i.id, TYPES.indexOf(i.type), +i.x.toFixed(2), +i.y.toFixed(2), +i.z.toFixed(2), +i.yaw.toFixed(2), i.holder, i.on, i.water, +i.heat.toFixed(2)]),
    hs: S.houses.map(H => [H.bags, Math.round(H.genFuel), H.genOn ? 1 : 0]),
    stk: S.st.map(s => s.stockLeft),
    t: +S.time.toFixed(2),
    ck: +S.clock.toFixed(2),
    hp: S.houses.map(H => [Math.round(H.hp), H.power ? 1 : 0, H.out ? 1 : 0, H.outAt || 0]),
    tk: S.tickets.map(l => l.map(x => [x.id, x.label, x.fix, x.dur, +(S.clock - x.t0).toFixed(1)])),
    ov: S.over,
  };
}
export function unpackState(m) {
  S.items.clear();
  for (const a of m.it) S.items.set(a[0], { id: a[0], type: TYPES[a[1]], x: a[2], y: a[3], z: a[4], yaw: a[5], holder: a[6], on: a[7], water: a[8], heat: a[9], flying: false });
  m.hs.forEach((h, i) => { const H = S.houses[i]; H.bags = h[0]; H.genFuel = h[1]; H.genOn = !!h[2]; });
  m.stk.forEach((v, i) => { if (S.st[i]) S.st[i].stockLeft = v; });
  S.time = m.t;
  S.clock = m.ck;
  m.hp.forEach((h, i) => { const H = S.houses[i]; H.hp = h[0]; H.power = !!h[1]; H.out = !!h[2]; H.outAt = h[3]; });
  S.tickets = m.tk.map(l => l.map(a => ({ id: a[0], label: a[1], fix: a[2], dur: a[3], age: a[4] })));
  S.over = m.ov;
}
export function ticketView(team) { return S.tickets[team].map(x => ({ id: x.id, label: x.label, fix: x.fix, left: Math.max(0, x.dur - (x.age != null ? x.age : S.clock - x.t0)), dur: x.dur })); }
