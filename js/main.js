// 颱風天守家：開場、大廳、分隊、操控、同步
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as G from './gfx.js'; import * as Sim from './sim.js'; import * as Sc from './scene.js'; import * as Fx from './fx.js'; import * as UI from './ui.js'; import * as Ac from './actors.js'; import * as Body from './body.js'; import * as Bot from './bot.js'; import * as Plan from './plan.js'; import * as Guide from './guide.js';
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
  if (m.t === 'act') { p.x = p.tx; p.z = p.tz; hostAction(p, m.k, txt => { try { conn.send({ t: 'toast', msg: txt }); } catch (e) { /* 斷線 */ } }, m.q); } else if (m.t === 'st') { p.tx = m.x; p.ty = m.y; p.tz = m.z; p.tyaw = m.yaw; p.mv = m.mv; p.job = m.j || null; }
}
function hostOnLeave(conn) {                                 // 有人斷線：由 AI 代打，隊伍人數不變
  if (!clients.delete(conn.peer)) return; if (!started) { lobbyNames(); return; } const p = players.get(conn.peer); if (p) { p.ai = true; p.name += '（AI）'; p.bot = Bot.brain(.7); } const r = roster.find(q => q.id === conn.peer); if (r) { r.ai = true; if (p) r.name = p.name; } broadcast({ t: 'roster', roster });
}
function hostStart() {
  if (started) return; const hs = [{ id: 'host', name: myName() }, ...[...clients.entries()].map(([id, c]) => ({ id, name: c.name }))]; for (let i = hs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [hs[i], hs[j]] = [hs[j], hs[i]]; }
  const order = [0, 2, 1, 3]; roster = hs.map((h, i) => ({ id: h.id, name: h.name, slot: order[i], team: order[i] < 2 ? 0 : 1, ai: false })); for (let i = hs.length; i < 4; i++) roster.push({ id: 'ai' + i, name: 'AI ' + AI_NAMES[i], slot: order[i], team: order[i] < 2 ? 0 : 1, ai: true });
  roster.sort((a, b) => a.slot - b.slot); for (const [id, c] of clients) c.conn.send({ t: 'start', roster, you: id }); startGame(roster);
}
// k：do 做 q 這件事、stop 停手、drop 放下、throw 丟
function hostAction(p, k, tell, q) { if (Sim.S.over) return; if (k === 'do') { p.yaw = Math.atan2((q.fx ?? p.x) - p.x, (q.fz ?? p.z + 1) - p.z); Sim.perform(p, q, tell); } else if (k === 'stop') Sim.stopUse(p); else if (k === 'drop') { if (!p.use) Sim.drop(p); } else if (k === 'throw') Sim.doThrow(p, tell); }
function hostEvent(e) { Sim.applyEvent(e); broadcast({ t: 'ev', e }); }
function hostNotify(team, ok, tk) { const x = Sim.ticketText(tk), m = { t: 'tk', ok, id: tk.id, hp: x.hp, msg: x.who + x.bad }; if (me.team === team) onTicket(m); for (const [id, c] of clients) { const q = players.get(id); if (q && q.team === team) try { c.conn.send(m); } catch (e) { /* 斷線 */ } } }
function onTicket(m) { UI.result(m); if (!m.ok) { Fx.addShake(.5); vib(70); } }

// ---------- 加入的人
function clientOnData(m) {
  if (m.t === 'lobby') setLobby(m.names); else if (m.t === 'full') showMsg('房間滿了，或是遊戲已經開始。'); else if (m.t === 'start') { myId = m.you; startGame(m.roster); } else if (m.t === 'roster') { roster = m.roster; for (const r of roster) { const p = players.get(r.id); if (p) { p.ai = r.ai; p.name = r.name; } } }
  else if (m.t === 'snap') { Sim.unpackState(m.w); for (const s of m.ps) { const p = players.get(s[0]); if (!p) continue; p.hold = s[6]; p.useProg = s[7]; p.useAct = s[8]; if (p === me) continue; p.job = s[9] || null; p.tx = s[1]; p.ty = s[2]; p.tz = s[3]; p.tyaw = s[4]; p.mv = s[5]; } }
  else if (m.t === 'ev') Sim.applyEvent(m.e); else if (m.t === 'toast') UI.toast(m.msg); else if (m.t === 'tk') onTicket(m);
}

// ---------- 開始
let me = null;
// 對手全是 AI 的時候：贏一場變強一點，輸了就弱一點
const wins = () => { try { return +localStorage.getItem('th_lv') || 0; } catch (e) { return 0; } }, oppLv = () => Math.min(.9, .27 + .07 * wins());
function tallyWin() { if (roster.some(q => q.team !== me.team && !q.ai)) return ''; const n = wins(), w = Sim.S.over.winner === me.team; try { localStorage.setItem('th_lv', Math.max(0, w ? n + 1 : n - .5)); } catch (e) { /* 沒有儲存空間 */ } return w ? '下一場對手會更厲害。' : ''; }
const vib = v => { try { if (navigator.vibrate) navigator.vibrate(v); } catch (e) { /* 不支援 */ } };
function startGame(r) {
  roster = r; Sim.initSim(Math.floor(Math.random() * 1e6)); Sim.crew.all = players; players.clear(); const human = t => roster.some(q => q.team === t && !q.ai); for (const q of roster) { const p = Body.spawn(q); if (q.ai) p.bot = Bot.brain(human(q.team) ? .7 : oppLv()); players.set(q.id, p); }
  me = players.get(myId); Sc.view.team = me.team; Fx.clearFx(); Sim.hook.fn = e => { Sc.onEvent(e, players); if (e.e === 'done' && e.id === myId) vib([14, 40, 14]); }; $('lobby').style.display = 'none'; $('game').style.display = 'block'; UI.buildTags('tags', roster.filter(q => q.id !== myId)); started = true; Guide.reset(); Sc.startCam(me); const mate = roster.find(q => q.team === me.team && q.id !== myId); UI.intro(TEAM[me.team], mate ? mate.name : '隊友');
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) { /* 不支援就算了 */ }
}

// ---------- 操作：搖桿＋一顆大按鈕（按下去做什麼寫在按鈕上）＋跑、放下、丟。電腦可用 WASD、J 做事、空白鍵跑、K 放下、L 丟、I 順手做
const input = { x: 0, z: 0, dash: false, run: false }, joy = { id: null, ox: 0, oy: 0 }, JR = 50, jz = $('joyZone'), jb = $('joy'), jk = $('knob'), keys = new Set();
jz.addEventListener('pointerdown', e => { if (joy.id != null) return; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; jb.classList.add('on'); jb.style.left = e.clientX - 64 + 'px'; jb.style.top = e.clientY - 64 + 'px'; jb.style.bottom = 'auto'; jz.setPointerCapture(e.pointerId); });
jz.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let x = e.clientX - joy.ox, y = e.clientY - joy.oy; const l = Math.hypot(x, y); if (l > JR) { x *= JR / l; y *= JR / l; } input.x = x / JR; input.z = y / JR; jk.style.transform = `translate(${x}px,${y}px)`; });
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; input.x = input.z = 0; jk.style.transform = ''; jb.classList.remove('on'); jb.style.left = jb.style.top = jb.style.bottom = ''; }; jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd);
function sendAct(k, q) { if (!started || !me) return; if (role === 'host') hostAction(me, k, UI.toast, q); else if (hostConn && hostConn.open) { if (k === 'do') sendState(); hostConn.send({ t: 'act', k, q }); } }
// 大按鈕：走過去、站好、做到完。推搖桿就停手
function doIt(alt) {
  if (!started || !me || Sim.S.over || me.useProg || me.lag || (me.task && !me.task.sent)) return; Guide.G.t = 0; Guide.update(0, me, players); const g = Guide.G, a = alt ? g.alt : g.act; if (!a) { if (!alt) lost(); return; }
  vib(9); me.task = { q: { a: a.a, id: a.id, k: a.k, wi: a.wi, fam: a.fam, fx: a.fx, fz: a.fz }, x: a.stand[0], z: a.stand[1], fx: a.fx, fz: a.fz, need: a.need, label: a.label, near: a.need ? .07 : .3, sent: false, t: 0 };
}
// 還沒走到就按：鏡頭帶過去看一眼，告訴他東西在哪
function lost() { const g = Guide.G; if (!g.next) return; const s = g.steps[0]; UI.toast(g.next.wait ? (g.next.a === 'saw' ? '工作台有人在用，等一下' : '水還沒滾，再等一下') : `${s.txt}在箭頭那邊，走過去就能按`); if (!g.next.wait) Sc.peek(g.next.x, g.next.z); UI.nudge(); }
const press = b => { if (b === 'dash') input.dash = input.run = true; else if (b === 'act') doIt(); else if (b === 'alt') doIt(1); else { me.task = null; sendAct(b); } };
for (const b of ['act', 'alt', 'drop', 'throw', 'dash']) { const el = $('b_' + b), up = () => { el.classList.remove('down'); if (b === 'dash') input.run = false; }; el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (x) { /* 測試用的假事件 */ } press(b); }); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
addEventListener('keydown', e => { if (e.target === $('name')) return; keys.add(e.code); if (e.repeat || !started) return; if (e.code === 'Space' || e.code === 'ShiftLeft') press('dash'); if (e.code === 'KeyJ' || e.code === 'Enter') press('act'); if (e.code === 'KeyI') press('alt'); if (e.code === 'KeyK') press('drop'); if (e.code === 'KeyL') press('throw'); });
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'ShiftLeft') input.run = false; });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) addEventListener(n, e => e.preventDefault());

// ---------- 鏡頭：平常自動跟著自己和下一個目標；按鈕切到整間房，雙指可以微調遠近
const zoomTo = m => { Sc.cam.mode = m; $('zoom').classList.toggle('far', m === 'house'); }; $('help').onclick = () => UI.intro(null, null, true); $('zoom').onclick = () => { Sc.cam.zoom = 1; zoomTo(Sc.cam.mode === 'house' ? 'auto' : 'house'); };
const pts = new Map(); let pin = null; const pd = () => { const p = [...pts.values()]; return Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) pin = { d: pd(), m: Sc.cam.mode, k: Sc.cam.zoom }; });
canvas.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pin && pts.size === 2) pinch(pin.d / pd(), pin); });
const ptEnd = e => { pts.delete(e.pointerId); if (pts.size < 2) pin = null; }; canvas.addEventListener('pointerup', ptEnd); canvas.addEventListener('pointercancel', ptEnd);
function pinch(k, p) { if (p.m === 'house') { if (k < .85) { zoomTo('auto'); Sc.cam.zoom = Math.max(.6, Math.min(1.3, 1.5 * k)); } return; } const d = p.k * k; if (d > 1.5) zoomTo('house'); else { zoomTo('auto'); Sc.cam.zoom = Math.max(.6, Math.min(1.45, d)); } }
canvas.addEventListener('wheel', e => { pinch(1 + e.deltaY * .0015, { m: Sc.cam.mode, k: Sc.cam.zoom }); e.preventDefault(); }, { passive: false });

// ---------- 自己的移動。手上有工作時：走到定位 → 開始做 → 做完
function stepMe(dt) {
  let x = input.x, z = input.z; if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1; if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } if (me.team) { x = -x; z = -z; }
  if (me.lag && ((me.lag.t -= dt) <= 0 || me.lag.hold !== me.hold)) me.lag = null; const k = me.task; if (k) {
    if (l < .3) k.free = 1; if ((l > .55 && (k.free || k.t > .5)) || input.dash) { if (k.sent) sendAct('stop'); me.task = null; }   // 按的當下還推著搖桿不算停手
    else { input.dash = false; if (!Body.goStand(me, k, dt, players)) return; if (!k.sent) { k.sent = true; k.wt = 0; sendAct('do', k.q); if (!k.need) { me.task = null; Guide.G.t = 0; if (role !== 'host') me.lag = { hold: me.hold, t: .6 }; } return; } k.wt += dt; if (me.useProg) k.on = 1; if (k.on ? !me.useProg : k.wt > .8) { me.task = null; Guide.G.t = 0; } return; }
  }
  if (l < .12 && !me.dashT) { x = z = 0; } Body.move(me, x, z, input.dash, dt, input.run, players, p => { const [vx, vz] = Sc.V(p.x, p.z); Fx.dust(vx, p.y, vz, 7, [.8, .74, .62]); }); input.dash = false;
}
// ---------- 主迴圈：解析度自動調整，優先守住 40 fps 以上
UI.hooks({ pin: id => { Guide.pinTicket(id); const k = Sim.S.tickets[me.team].find(q => q.id === id); if (k && Guide.G.pin === id) { const j = Plan.jobs(me.team).find(q => q.id === id); if (!j || !Plan.steps(j, me)) { Guide.G.pin = null; UI.toast('東西用完了，這張做不了'); } else UI.toast('好，先處理' + k.who); } } });
let res = Math.min(1, 2.2 / Math.min(window.devicePixelRatio || 1, 3)), lastT = performance.now(), frames = 0, fpsT = 0, cap = 1, capT = 0, sendT = 0, clock = 0, lastFps = 0, good = 0;
function tune(dt) { frames++; fpsT += dt; capT -= dt; if (fpsT < 1) return; const f = lastFps = frames / fpsT; frames = 0; fpsT = 0; if (f < 50) { good = 0; cap = Math.max(.42, res * .95); capT = 30; res = Math.max(.34, res * (f < 30 ? .75 : f < 42 ? .86 : .93)); if (res < .5 && f < 40) G.setDensity(.5); } else if (f > 56 && ++good > 2) { if (capT <= 0) cap = 1; res = Math.min(cap, res * 1.04); } $('fps').textContent = `${f.toFixed(0)} fps・${Math.round(res * 100)}%`; }
const r2 = v => +v.toFixed(2);
function sendState() { if (hostConn && hostConn.open) hostConn.send({ t: 'st', x: r2(me.x), y: r2(me.y), z: r2(me.z), yaw: r2(me.yaw), mv: r2(me.mv), j: me.job || 0 }); }
function step(dt) {
  clock += dt; if (!started || (UI.introOpen() && role === 'host' && !clients.size)) return; stepMe(dt); Guide.update(dt, me, players);   // 只有自己一個真人時，看說明的時候先暫停
  if (role === 'host') { for (const p of players.values()) { if (p.ai) Bot.tick(p, dt, players); Sim.useTick(p, dt, hostEvent); p.useProg = p.use ? Math.max(.01, Math.min(1, p.use.t / p.use.need)) : 0; p.useAct = p.use ? p.use.act : ''; } Sim.hostTick(dt, players); Sim.eventTick(dt, hostEvent, hostNotify); } else Sim.clientTick(dt);
  for (const p of players.values()) { if (p === me || (role === 'host' && p.ai)) continue; const k = Math.min(1, dt * 12); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * k; }
  sendT += dt; if (sendT >= .05) { sendT = 0; if (role === 'host') broadcast({ t: 'snap', w: Sim.packState(), ps: [...players.values()].map(p => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.mv), p.hold, r2(p.useProg), p.useAct, p.job || 0]) }); else sendState(); }
  if (Sim.S.over && !ended) { ended = true; const more = tallyWin(); setTimeout(() => UI.showOver(me, TEAM, [...players.values()].filter(q => q.team === me.team), more), 900); }
}
function measure() { const q = getComputedStyle($('safe')), l = QS.has('notch') ? +QS.get('notch') : parseFloat(q.paddingLeft) || 0, r = QS.has('notch') ? +QS.get('notch') : parseFloat(q.paddingRight) || 0; UI.safe.l = l; UI.safe.r = r; Sc.inset.l = l / innerWidth; Sc.inset.r = r / innerWidth; if (QS.has('notch')) { document.documentElement.style.setProperty('--sl', l + 'px'); document.documentElement.style.setProperty('--sr', r + 'px'); document.documentElement.style.setProperty('--sb', '21px'); } }
addEventListener('resize', () => setTimeout(measure, 60)); measure();
function draw(dt) {
  G.resize(canvas, res); if (!started) { Sc.drawTitle({ dt, t: clock, lobby }); if (lobby) lobby.forEach((p, i) => UI.moveTag('l' + i, [14 + (i - (lobby.length - 1) / 2) * 2.5, 2.35, 18.6])); return; }
  const w = Sc.drawGame({ dt, t: clock, players, me, guide: Guide.G, arrows: Guide.arrows(clock) }); UI.updateHud(dt, clock, me, w.wind[2], players, Guide.G);
  for (const r of roster) { if (r.id === myId) continue; const p = players.get(r.id), [x, z] = Sc.V(p.x, p.z); UI.moveTag(r.id, z < 26 ? [x, p.y + 2.3, z] : null, p.name, p.team === me.team ? p.job : null); }
  jb.style.setProperty('--sp', (7 - 5.4 * Math.min(1, Math.hypot(input.x, input.z))).toFixed(1) + 's');
}
function frame(now) { const raw = (now - lastT) / 1000; if (raw < .0105 || (ready && G.busy())) return; lastT = now; if (!ready || document.hidden) return; tune(Math.min(1, raw)); for (let left = Math.min(.5, raw); left > .001; left -= .05) step(Math.min(.05, left)); draw(Math.min(.1, raw)); }
const loop = n => { requestAnimationFrame(loop); frame(n); };
// 房主切到別的 App 時畫面停住，但比賽要繼續算
setInterval(() => { if (document.hidden && started && role === 'host') { const n = performance.now(), dt = Math.min(1, (n - lastT) / 1000); lastT = n; for (let t = 0; t < dt; t += .05) step(.05); } }, 250);
boot.then(() => { if (!QS.has('still')) requestAnimationFrame(loop); });
window.dbg = { G, Gd, Sim, Sc, UI, Fx, Ac, L, Plan, Bot, Body, Guide, doIt, players, input, get me() { return me; }, get role() { return role; }, get ready() { return ready; }, get lobby() { return lobby; }, step, draw, sendAct, stepMe, get fps() { return lastFps; }, setRes: v => { res = v; }, run: (s, h = 1 / 30) => { for (let t = 0; t < s; t += h) step(h); }, shot: (dt = .033, q = .9) => { draw(dt); return canvas.toDataURL('image/jpeg', q); } };
