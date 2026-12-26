// 颱風天守家：開場、大廳、分隊、操控、同步
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as G from './gfx.js'; import * as Sim from './sim.js'; import * as Sc from './scene.js'; import * as Fx from './fx.js'; import * as UI from './ui.js'; import * as Ac from './actors.js';
import { hostRoom, joinRoom } from './net.js';
const { $ } = UI, canvas = $('c'), QS = new URLSearchParams(location.search), PI = Math.PI;
const TEAM = ['紅瓦隊', '灰瓦隊'], AI_NAMES = ['阿明', '小美', '阿華', '小強'];

let role = null, myId = null, hostConn = null, started = false, ended = false, roster = [], lobby = null, ready = false;
const clients = new Map(), players = new Map();             // clients：房主端 peerId → { conn, name }

// ---------- 開場
(function swirl(n) { const c = $('sw'); if (!c || !c.isConnected) return; const g = c.getContext('2d'), t = n / 1000; g.clearRect(0, 0, 44, 44); for (let y = 0; y < 44; y++) for (let x = 0; x < 44; x++) { const dx = x - 21.5, dy = y - 21.5, d = Math.hypot(dx, dy); if (d < 3 || d > 21) continue; const s = Math.sin(Math.atan2(dy, dx) * 2 + Math.log(d) * 3.4 + t * 5); if (s > .1 + d * .025) { g.fillStyle = s > .72 ? '#fff6de' : '#ffd9a0'; g.fillRect(x, y, 1, 1); } } requestAnimationFrame(swirl); })(performance.now());
const setLoad = v => { $('ldB').style.transform = `scaleX(${v})`; };
const showMsg = t => { $('msg').style.display = 'flex'; $('msg').textContent = t; };
const boot = (async () => {
  try { const icons = new Image(); icons.src = new URL('../assets/icons.webp', import.meta.url); await Promise.all([G.init(canvas, v => setLoad(v * .96)), icons.decode().catch(() => {}), document.fonts ? Promise.race([Promise.all([document.fonts.load('700 16px Ui', '家'), document.fonts.load('900 16px Ui', '家')]), new Promise(r => setTimeout(r, 4000))]).catch(() => {}) : 0]); Gd.setMap(G.A); setLoad(1); ready = true; $('load').classList.add('off'); setTimeout(() => $('load').remove(), 700); }
  catch (e) { $('load').remove(); showMsg(e.message || String(e)); console.error(e); }
})();
const err = t => { $('err').textContent = t || ''; };
try { $('name').value = localStorage.getItem('th_name') || ''; } catch (e) { /* 沒有儲存空間也沒關係 */ }
function myName() { const n = $('name').value.trim().slice(0, 8); try { localStorage.setItem('th_name', n); } catch (e) { /* 同上 */ } return n || '玩家'; }
$('name').addEventListener('blur', () => scrollTo(0, 0)); $('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('name').blur(); });
// 手機上進全螢幕並鎖定橫向（iPhone 不支援就照原樣）
function full() { try { const d = document.documentElement; if (matchMedia('(pointer:coarse)').matches && document.fullscreenEnabled && !document.fullscreenElement) d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* 不支援 */ } }
const show = id => { for (const k of ['home', 'join', 'room']) $(k).hidden = k !== id; };
const tiles = c => { $('codeT').innerHTML = [...c].map(d => `<i>${d}</i>`).join(''); };

$('btnHost').onclick = async () => {
  if (role) return; full(); role = 'host'; $('btnHost').disabled = $('btnJoin').disabled = true; err('開房中…');
  try {
    const { code } = await hostRoom({ onJoin: c => { if (started || clients.size >= 3) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; } clients.set(c.peer, { conn: c, name: '玩家' }); }, onData: hostOnData, onLeave: hostOnLeave });
    myId = 'host'; err(''); tiles(code); show('room'); $('rmT').textContent = '房號'; $('btnStart').hidden = false; lobbyNames();
  } catch (e) { role = null; $('btnHost').disabled = $('btnJoin').disabled = false; err(e.message || String(e)); }
};
let code = ''; const drawCode = () => [...$('digits').children].forEach((el, i) => { el.textContent = code[i] || ''; el.classList.toggle('cur', i === code.length); });
$('btnJoin').onclick = () => { full(); code = ''; drawCode(); err(''); show('join'); }; $('btnBack').onclick = () => { err(''); show('home'); };
$('pad').innerHTML = '123456789'.split('').map(d => `<button data-d="${d}">${d}</button>`).join('') + '<button class="bk" data-d="b">刪除</button><button data-d="0">0</button><button class="go" data-d="go">加入</button>';
$('pad').addEventListener('click', e => { const d = e.target.dataset && e.target.dataset.d; if (!d) return; if (d === 'b') code = code.slice(0, -1); else if (d === 'go') { tryJoin(); return; } else if (code.length < 4) code += d; drawCode(); if (code.length === 4 && d !== 'b') tryJoin(); });
async function tryJoin() {
  if (role) return; if (code.length !== 4) { err('房號是 4 個數字'); return; } role = 'client'; err('連線中…');
  try { const { peer, conn } = await joinRoom(code, { onData: clientOnData, onClose: () => { if (!ended && !Sim.S.over) showMsg('和房主的連線斷了。重新整理就能再開一局。'); } }); hostConn = conn; myId = peer.id; conn.send({ t: 'hello', name: myName() }); err(''); tiles(code); show('room'); $('rmT').textContent = '已進入'; $('rmH').textContent = '等房主按開始…'; $('btnStart').hidden = true; }
  catch (e) { role = null; err(e.message || String(e)); }
}
function setLobby(names) { const old = lobby || []; lobby = names.map((n, i) => ({ k: i, name: n, t0: old[i] ? old[i].t0 : clock, landed: old[i] ? old[i].landed : 0 })); UI.buildTags('ltags', lobby.map((p, i) => ({ id: 'l' + i, slot: i, name: p.name }))); }
function lobbyNames() { const names = [myName(), ...[...clients.values()].map(c => c.name)]; setLobby(names); $('rmH').textContent = '朋友輸入房號就能加入，空位由 AI 補上'; $('stS').textContent = names.length < 4 ? `${names.length} 人＋${4 - names.length} 個 AI` : '4 人到齊'; broadcast({ t: 'lobby', names }); }
$('btnStart').onclick = () => hostStart();

// ---------- 房主端
function broadcast(m) { for (const c of clients.values()) { try { if (c.conn.open) c.conn.send(m); } catch (e) { /* 斷線的由 onLeave 處理 */ } } }
function hostOnData(conn, m) {
  const c = clients.get(conn.peer); if (!c) return;
  if (m.t === 'hello') { c.name = String(m.name || '玩家').slice(0, 8); if (!started) lobbyNames(); return; } if (!started) return; const p = players.get(conn.peer); if (!p || p.ai) return;
  if (m.t === 'act') hostAction(p, m.k, txt => { try { conn.send({ t: 'toast', msg: txt }); } catch (e) { /* 斷線 */ } }); else if (m.t === 'st') { p.tx = m.x; p.ty = m.y; p.tz = m.z; p.tyaw = m.yaw; p.mv = m.mv; }
}
function hostOnLeave(conn) {                                 // 有人斷線：由 AI 代打，隊伍人數不變
  if (!clients.delete(conn.peer)) return; if (!started) { lobbyNames(); return; } const p = players.get(conn.peer); if (p) { p.ai = true; p.name += '（AI）'; p.useHeld = false; } const r = roster.find(q => q.id === conn.peer); if (r) { r.ai = true; if (p) r.name = p.name; } broadcast({ t: 'roster', roster });
}
function hostStart() {
  if (started) return; const hs = [{ id: 'host', name: myName() }, ...[...clients.entries()].map(([id, c]) => ({ id, name: c.name }))]; for (let i = hs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [hs[i], hs[j]] = [hs[j], hs[i]]; }
  const order = [0, 2, 1, 3]; roster = hs.map((h, i) => ({ id: h.id, name: h.name, slot: order[i], team: order[i] < 2 ? 0 : 1, ai: false })); for (let i = hs.length; i < 4; i++) roster.push({ id: 'ai' + i, name: 'AI ' + AI_NAMES[i], slot: order[i], team: order[i] < 2 ? 0 : 1, ai: true });
  roster.sort((a, b) => a.slot - b.slot); for (const [id, c] of clients) c.conn.send({ t: 'start', roster, you: id }); startGame(roster);
}
function hostAction(p, k, tell) { if (Sim.S.over) return; if (k === 'grab') Sim.doGrab(p, tell); else if (k === 'throw') Sim.doThrow(p, tell); else if (k === 'useDown') { p.useHeld = true; p.use = null; p._tell = tell; } else if (k === 'useUp') p.useHeld = false; }
function hostEvent(e) { Sim.applyEvent(e); broadcast({ t: 'ev', e }); }
function hostNotify(team, ok, tk) { const m = { t: 'tk', ok, id: tk.id }; if (me.team === team) onTicket(m); for (const [id, c] of clients) { const q = players.get(id); if (q && q.team === team) try { c.conn.send(m); } catch (e) { /* 斷線 */ } } }
function onTicket(m) { UI.result(m.id, m.ok); if (!m.ok) Fx.addShake(.5); }

// ---------- 加入的人
function clientOnData(m) {
  if (m.t === 'lobby') setLobby(m.names); else if (m.t === 'full') showMsg('房間滿了，或是遊戲已經開始。'); else if (m.t === 'start') { myId = m.you; startGame(m.roster); } else if (m.t === 'roster') { roster = m.roster; for (const r of roster) { const p = players.get(r.id); if (p) { p.ai = r.ai; p.name = r.name; } } }
  else if (m.t === 'snap') { Sim.unpackState(m.w); for (const s of m.ps) { const p = players.get(s[0]); if (!p) continue; p.hold = s[6]; p.useProg = s[7]; p.useAct = s[8]; if (!s[7] && p === me && me.useHeld && me.useOn) { me.useHeld = false; me.auto = null; } if (p === me) { me.useOn = s[7] > 0; continue; } p.tx = s[1]; p.ty = s[2]; p.tz = s[3]; p.tyaw = s[4]; p.mv = s[5]; } }
  else if (m.t === 'ev') Sim.applyEvent(m.e); else if (m.t === 'toast') UI.toast(m.msg); else if (m.t === 'tk') onTicket(m);
}

// ---------- 開始
let me = null;
function startGame(r) {
  roster = r; Sim.initSim(); players.clear(); for (const q of roster) { const [x, z] = L.toWorld(q.team, ...L.SPAWN[q.slot % 2]); players.set(q.id, { id: q.id, x, y: L.FLOOR, z, yaw: q.team ? PI : 0, tx: x, ty: L.FLOOR, tz: z, tyaw: q.team ? PI : 0, mv: 0, slot: q.slot, team: q.team, name: q.name, ai: q.ai, dashT: 0, dashCd: 0, stam: 100, hold: null, useHeld: false, use: null, useProg: 0, useAct: '' }); }
  me = players.get(myId); Sc.view.team = me.team; Fx.clearFx(); Sim.hook.fn = e => Sc.onEvent(e, players); $('lobby').style.display = 'none'; $('game').style.display = 'block'; UI.buildTags('tags', roster.filter(q => q.id !== myId)); started = true; Object.assign(Sc.cam, { mode: 'house', k: 1, px: me.x, pz: me.z }); const mate = roster.find(q => q.team === me.team && q.id !== myId); setTimeout(() => UI.news(TEAM[me.team], `${mate ? mate.name : '隊友'}和你守這間家，先把窗戶釘起來`), 700);
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) { /* 不支援就算了 */ }
}

// ---------- 操作：搖桿＋四顆按鈕（電腦可用 WASD、J K L、空白鍵）
const input = { x: 0, z: 0, dash: false, run: false }, joy = { id: null, ox: 0, oy: 0 }, JR = 50, jz = $('joyZone'), jb = $('joy'), jk = $('knob'), keys = new Set();
jz.addEventListener('pointerdown', e => { if (joy.id != null) return; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; jb.classList.add('on'); jb.style.left = e.clientX - 64 + 'px'; jb.style.top = e.clientY - 64 + 'px'; jb.style.bottom = 'auto'; jz.setPointerCapture(e.pointerId); });
jz.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let x = e.clientX - joy.ox, y = e.clientY - joy.oy; const l = Math.hypot(x, y); if (l > JR) { x *= JR / l; y *= JR / l; } input.x = x / JR; input.z = y / JR; jk.style.transform = `translate(${x}px,${y}px)`; });
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; input.x = input.z = 0; jk.style.transform = ''; jb.classList.remove('on'); jb.style.left = jb.style.top = jb.style.bottom = ''; }; jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd);
function sendAct(k) {
  if (!started || !me) return; if (k === 'useDown') { const t = Sim.useTarget(me); me.useHeld = true; me.useOn = false; me.auto = t ? { x: t.stand[0], z: t.stand[1], fx: t.fx, fz: t.fz } : null; } else if (k === 'useUp') { me.useHeld = false; me.auto = null; }
  if (role === 'host') hostAction(me, k, UI.toast); else if (hostConn && hostConn.open) hostConn.send({ t: 'act', k });
}
const press = b => { if (b === 'dash') { input.dash = input.run = true; } else sendAct(b === 'use' ? 'useDown' : b); };
for (const b of ['grab', 'use', 'throw', 'dash']) { const el = $('b_' + b), up = () => { el.classList.remove('down'); if (b === 'use') sendAct('useUp'); if (b === 'dash') input.run = false; }; el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (x) { /* 測試用的假事件 */ } press(b); }); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
addEventListener('keydown', e => { if (e.target === $('name')) return; keys.add(e.code); if (e.repeat) return; if (e.code === 'Space' || e.code === 'ShiftLeft') press('dash'); if (e.code === 'KeyJ') press('grab'); if (e.code === 'KeyK') press('use'); if (e.code === 'KeyL') press('throw'); });
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'ShiftLeft') input.run = false; if (e.code === 'KeyK') sendAct('useUp'); });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) addEventListener(n, e => e.preventDefault());

// ---------- 鏡頭：按鈕在「整間房」和「跟著我」之間切換，雙指可以微調
const zoomTo = m => { Sc.cam.mode = m; $('zoom').classList.toggle('far', m !== 'house'); }; $('zoom').onclick = () => zoomTo(Sc.cam.mode === 'house' ? 'follow' : 'house');
const pts = new Map(); let pin = null; const pd = () => { const p = [...pts.values()]; return Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) pin = { d: pd(), m: Sc.cam.mode, k: Sc.cam.dist }; });
canvas.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pin && pts.size === 2) pinch(pin.d / pd(), pin); });
const ptEnd = e => { pts.delete(e.pointerId); if (pts.size < 2) pin = null; }; canvas.addEventListener('pointerup', ptEnd); canvas.addEventListener('pointercancel', ptEnd);
function pinch(k, p) { if (p.m === 'house') { if (k < .85) { zoomTo('follow'); Sc.cam.dist = Math.max(8, Math.min(20, 24 * k)); } return; } const d = p.k * k; if (d > 23) zoomTo('house'); else { zoomTo('follow'); Sc.cam.dist = Math.max(7, Math.min(20, d)); } }
canvas.addEventListener('wheel', e => { pinch(1 + e.deltaY * .0015, { m: Sc.cam.mode, k: Sc.cam.dist }); e.preventDefault(); }, { passive: false });

// ---------- 移動：走 4.2、跑 6.8、衝刺 10（公尺／秒）；沙包和油桶很重，不能跑
const WALK = 4.2, RUN = 6.8, DASH = 10;
function bump(p, x, z) {                                     // 不和別人、家人、沙包疊在一起
  for (const q of players.values()) { if (q === p) continue; const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = .78; if (d < m) { const k = d > .01 ? (m - d) / d : 0; x += dx * k + (d > .01 ? 0 : m); z += dz * k; } }
  for (const f of Sim.FAMILY) { const q = Sim.famPose(p.team, f.key), dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = .4 + Sim.famR[f.key]; if (d < m && d > .01) { x += dx * (m - d) / d; z += dz * (m - d) / d; } } return [x, z];
}
function moveActor(p, jx, jz2, dash, dt, run) {
  p.dashCd = Math.max(0, p.dashCd - dt); const it = p.hold ? Sim.S.items.get(p.hold) : null, heavy = it && Sim.ITEM[it.type].heavy; if (dash && !heavy && p.dashCd <= 0 && p.stam >= 10) { p.dashT = .22; p.dashCd = .55; p.stam -= 10; const [vx, vz] = Sc.V(p.x, p.z); if (p === me) Fx.dust(vx, p.y, vz, 7, [.8, .74, .62]); }
  const mag = Math.min(1, Math.hypot(jx, jz2)), going = run && !heavy && mag > .3 && p.stam > 0; let sp = (going ? RUN : WALK) * mag * (heavy ? .62 : 1); if (p.dashT > 0) { p.dashT -= dt; sp = DASH; if (mag < .1) { jx = Math.sin(p.yaw); jz2 = Math.cos(p.yaw); } }
  if (going) { p.stam = Math.max(0, p.stam - 14 * dt); p.restT = 0; } else { p.restT = (p.restT || 0) + dt; if (p.restT > .8) p.stam = Math.min(100, p.stam + (heavy ? 4 : 18) * dt); } if (heavy && mag > .3) p.stam = Math.max(0, p.stam - 3 * dt);
  const n = Math.hypot(jx, jz2) || 1; if (mag > .15 || p.dashT > 0) { const w = Math.atan2(jx, jz2), d = Math.atan2(Math.sin(w - p.yaw), Math.cos(w - p.yaw)); p.yaw += d * Math.min(1, dt * 18); }
  const k = Math.max(1, Math.ceil(sp * dt / .08)); let x = p.x, z = p.z; for (let i = 0; i < k; i++) { x += jx / n * sp * dt / k; z += jz2 / n * sp * dt / k;[x, z] = bump(p, x, z);[x, z] = Gd.settle(x, z, it ? p.yaw : null); }
  p.mv = Math.min(12, Math.hypot(x - p.x, z - p.z) / Math.max(dt, .001)); p.x = x; p.z = z; const g = Math.max(Gd.groundAt(x, z), bagTop(p.team, x, z)); p.y += (g - p.y) * Math.min(1, dt * 16); if (Math.abs(g - p.y) < .004) p.y = g;
}
function bagTop(t, x, z) { const n = Sim.S.houses[t].bags; if (!n) return 0; const [a, c] = L.toLocal(t, x, z); return Math.abs(c - 16) < .42 && Math.abs(a - 13.1) < .4 + .31 * Math.min(3, n) ? (n > 3 ? .62 : .31) : 0; }
function stepMe(dt) {
  let x = input.x, z = input.z; if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1; if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } if (me.team) { x = -x; z = -z; }
  if (me.useHeld && me.auto) {                               // 按住使用：自己走到工作的位置並面向它
    if (l > .45) { sendAct('useUp'); } else { const a = me.auto, dx = a.x - me.x, dz = a.z - me.z, d = Math.hypot(dx, dz); if (d > .07 && (a.t = (a.t || 0) + dt) < .8) { const k = Math.min(1, d / (WALK * Math.max(dt, .001))); moveActor(me, dx / d * k, dz / d * k, false, dt, false); } else { me.mv = 0; const w = Math.atan2(a.fx - me.x, a.fz - me.z), q = Math.atan2(Math.sin(w - me.yaw), Math.cos(w - me.yaw)); me.yaw += q * Math.min(1, dt * 16); } input.dash = false; return; }
  }
  if (l < .12 && !me.dashT) { x = z = 0; } moveActor(me, x, z, input.dash, dt, input.run); input.dash = false;
}
function stepAI(p, dt) {                                     // AI：在家裡四處走動看看
  const [a, c] = L.toLocal(p.team, p.x, p.z); p.wait = Math.max(0, (p.wait || 0) - dt); if (!p.path || !p.path.length) { if (p.wait > 0) { moveActor(p, 0, 0, false, dt); return; } const w = L.WANDER[Math.floor(Math.random() * L.WANDER.length)]; p.path = Gd.path(a, c, w[0], w[1]) || []; p.stuck = 0; if (!p.path.length) { p.wait = .5; return; } }
  const q = p.path[0], dx = q[0] - a, dz = q[1] - c, d = Math.hypot(dx, dz); if (d < .25) { p.path.shift(); if (!p.path.length) p.wait = 1 + Math.random() * 2.5; return; } const s = p.team ? -1 : 1, ox = p.x, oz = p.z; moveActor(p, dx / d * .82 * s, dz / d * .82 * s, false, dt); if (Math.hypot(p.x - ox, p.z - oz) < .8 * dt) { p.stuck += dt; if (p.stuck > 1) { p.path = null; p.wait = .3 + Math.random(); } } else p.stuck = 0;
}

// ---------- 主迴圈：解析度自動調整，優先守住 40 fps 以上
let res = Math.min(1, 2.2 / Math.min(window.devicePixelRatio || 1, 3)), lastT = performance.now(), frames = 0, fpsT = 0, cap = 1, capT = 0, sendT = 0, clock = 0, lastFps = 0, good = 0;
function tune(dt) { frames++; fpsT += dt; capT -= dt; if (fpsT < 1) return; const f = lastFps = frames / fpsT; frames = 0; fpsT = 0; if (f < 50) { good = 0; cap = Math.max(.42, res * .95); capT = 30; res = Math.max(.34, res * (f < 30 ? .75 : f < 42 ? .86 : .93)); if (res < .5 && f < 40) G.setDensity(.5); } else if (f > 56 && ++good > 2) { if (capT <= 0) cap = 1; res = Math.min(cap, res * 1.04); } $('fps').textContent = `${f.toFixed(0)} fps・${Math.round(res * 100)}%`; }
function step(dt) {
  clock += dt; if (!started) return; stepMe(dt);
  if (role === 'host') { for (const p of players.values()) { const was = p.use; Sim.useTick(p, dt, p._tell || (() => {}), hostEvent); if (was && !p.use && p === me) me.auto = null; p.useProg = p.use ? Math.max(.01, Math.min(1, p.use.t / p.use.need)) : 0; p.useAct = p.use ? p.use.act : ''; } Sim.hostTick(dt, players); Sim.eventTick(dt, hostEvent, hostNotify); } else Sim.clientTick(dt);
  for (const p of players.values()) { if (p === me) continue; if (role === 'host' && p.ai) { stepAI(p, dt); continue; } const k = Math.min(1, dt * 12); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * k; }
  sendT += dt; if (sendT >= .05) { sendT = 0; const r = v => +v.toFixed(2); if (role === 'host') broadcast({ t: 'snap', w: Sim.packState(), ps: [...players.values()].map(p => [p.id, r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.mv), p.hold, r(p.useProg), p.useAct]) }); else if (hostConn && hostConn.open) hostConn.send({ t: 'st', x: r(me.x), y: r(me.y), z: r(me.z), yaw: r(me.yaw), mv: r(me.mv) }); }
  if (Sim.S.over && !ended) { ended = true; setTimeout(() => UI.showOver(me.team, TEAM), 900); }
}
function measure() { const q = getComputedStyle($('safe')), l = QS.has('notch') ? +QS.get('notch') : parseFloat(q.paddingLeft) || 0, r = QS.has('notch') ? +QS.get('notch') : parseFloat(q.paddingRight) || 0; UI.safe.l = l; UI.safe.r = r; Sc.inset.l = l / innerWidth; Sc.inset.r = r / innerWidth; if (QS.has('notch')) { document.documentElement.style.setProperty('--sl', l + 'px'); document.documentElement.style.setProperty('--sr', r + 'px'); document.documentElement.style.setProperty('--sb', '21px'); } }
addEventListener('resize', () => setTimeout(measure, 60)); measure();
function draw(dt) {
  G.resize(canvas, res); if (!started) { Sc.drawTitle({ dt, t: clock, lobby }); if (lobby) lobby.forEach((p, i) => UI.moveTag('l' + i, [14 + (i - (lobby.length - 1) / 2) * 2.5, 2.35, 18.6])); return; }
  const w = Sc.drawGame({ dt, t: clock, players, me, target: UI.target }); UI.updateHud(dt, clock, me, w.wind[2], players);
  for (const r of roster) { if (r.id === myId) continue; const p = players.get(r.id), [x, z] = Sc.V(p.x, p.z); UI.moveTag(r.id, z < 26 ? [x, p.y + 2.2, z] : null, p.name); }
  jb.style.setProperty('--sp', (7 - 5.4 * Math.min(1, Math.hypot(input.x, input.z))).toFixed(1) + 's');
}
function frame(now) { const raw = (now - lastT) / 1000; if (raw < .0105 || (ready && G.busy())) return; lastT = now; if (!ready || document.hidden) return; tune(Math.min(1, raw)); for (let left = Math.min(.5, raw); left > .001; left -= .05) step(Math.min(.05, left)); draw(Math.min(.1, raw)); }
const loop = n => { requestAnimationFrame(loop); frame(n); };
// 房主切到別的 App 時畫面停住，但比賽要繼續算
setInterval(() => { if (document.hidden && started && role === 'host') { const n = performance.now(), dt = Math.min(1, (n - lastT) / 1000); lastT = n; for (let t = 0; t < dt; t += .05) step(.05); } }, 250);
boot.then(() => { if (!QS.has('still')) requestAnimationFrame(loop); });
window.dbg = { G, Gd, Sim, Sc, UI, Fx, Ac, L, players, input, get me() { return me; }, get role() { return role; }, get ready() { return ready; }, get lobby() { return lobby; }, step, draw, sendAct, stepMe, get fps() { return lastFps; }, setRes: v => { res = v; }, run: (s, h = 1 / 30) => { for (let t = 0; t < s; t += h) step(h); }, shot: (dt = .033, q = .9) => { draw(dt); return canvas.toDataURL('image/jpeg', q); } };
