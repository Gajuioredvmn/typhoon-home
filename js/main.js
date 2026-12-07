// 颱風天守家：大廳、分隊、操控、同步
import * as Wd from './world.js';
import * as R from './render.js';
import { hostRoom, joinRoom } from './net.js';
import * as Sim from './sim.js';
import { buildEnv } from './env.js';
import { v3, quatAxisAngle, quatMul, qrotJS } from './mathx.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const S2L = Wd.S2L;

// ---------- roster / teams
const TEAM_NAME = ['紅隊', '藍隊'];
const SLOT_COLOR = [[0.82, 0.16, 0.12], [0.95, 0.72, 0.1], [0.16, 0.36, 0.82], [0.18, 0.62, 0.3]].map(c => c.map(S2L));
const SLOT_CSS = ['#d23a2a', '#e6b21a', '#2e5ed6', '#2f9e4c'];
const AI_NAMES = ['AI 阿明', 'AI 小美', 'AI 阿華', 'AI 小強'];
// spawn spots in each house (local coords: lx along the street, lz from the front wall)
const SPAWN = [[11.0, 2.2], [13.6, 2.2]];
// spots AI teammates wander between (inside the house, clear of furniture)
const WANDER = [[11.0, 1.5], [14.0, 2.5], [9.5, 4.5], [16.5, 4.5], [9.0, 8.5], [15.5, 8.5], [10.0, 13.5], [15.0, 13.5], [3.5, 9.0], [3.5, 12.5], [4.0, 3.0], [5.0, 1.0], [20.0, 3.0], [21.0, 1.0], [25.5, 4.0], [25.0, 10.5], [20.5, 13.5], [-1.0, 2.0], [29.5, 1.5]];

let role = null;          // 'host' | 'client'
let myId = null;
let peerObj = null, hostConn = null;
const clients = new Map(); // host: peerId -> {conn, name}
let roster = [];           // [{id, name, team, slot, ai}]
let started = false;

// ---------- player state (positions are client-authoritative for each human; host runs the AIs)
const players = new Map(); // id -> {x,y,z,yaw,mv, tx,ty,tz,tyaw, slot, team, name, ai, dashT, dashCd, target}
let gameTime = 0;

function teamHouse(team) { return Wd.houses[team]; }
function spawnPlayer(p) {
  const h = teamHouse(p.team);
  const s = SPAWN[p.slot % 2];
  const [x, z] = Wd.toWorld(h, s[0], s[1]);
  const st = { id: p.id, x, y: Wd.FLOOR, z, yaw: h.flip ? 0 : Math.PI, mv: 0, slot: p.slot, team: p.team, name: p.name, ai: p.ai, dashT: 0, dashCd: 0, target: null, stuck: 0, hold: null, useHeld: false, use: null, useProg: 0 };
  st.tx = st.x; st.ty = st.y; st.tz = st.z; st.tyaw = st.yaw;
  players.set(p.id, st);
}

// ---------- lobby UI
function showLobby(html) { $('lobby').style.display = 'flex'; $('lobbyBody').innerHTML = html; }
function lobbyError(e) { $('err').textContent = e.message || String(e); }
let cachedName = null;
function myName() {
  if (cachedName) return cachedName;
  const n = (($('name') && $('name').value) || '').trim().slice(0, 8);
  try { localStorage.setItem('th_name', n); } catch (e) {}
  cachedName = n || '玩家';
  return cachedName;
}
try { $('name').value = localStorage.getItem('th_name') || ''; } catch (e) {}

$('btnHost').onclick = async () => {
  myName();
  $('err').textContent = '開房中…';
  try {
    const { peer, code } = await hostRoom({
      onJoin: conn => { if (started || clients.size >= 3) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; } clients.set(conn.peer, { conn, name: '玩家' }); },
      onData: (conn, m) => hostOnData(conn, m),
      onLeave: conn => hostOnLeave(conn),
    });
    peerObj = peer; role = 'host'; myId = 'host';
    $('err').textContent = '';
    renderHostLobby(code);
  } catch (e) { lobbyError(e); }
};
$('btnJoin').onclick = async () => {
  myName();
  const code = ($('code').value || '').trim();
  if (!/^\d{4}$/.test(code)) { lobbyError(new Error('請輸入 4 位數房間代碼')); return; }
  $('err').textContent = '連線中…';
  try {
    const { peer, conn } = await joinRoom(code, { onData: m => clientOnData(m), onClose: () => { if (!ended) showMsg('和房主的連線中斷了。'); } });
    peerObj = peer; hostConn = conn; role = 'client'; myId = peer.id;
    conn.send({ t: 'hello', name: myName() });
    $('err').textContent = '';
    showLobby(`<div class="big">已加入房間 ${code}</div><div id="plist"></div><p class="dim">等待房主開始遊戲…</p>`);
  } catch (e) { lobbyError(e); }
};
let hostCode = '';
function renderHostLobby(code) {
  hostCode = code || hostCode;
  const names = [myName() + '（房主）', ...[...clients.values()].map(c => c.name)];
  showLobby(`<div class="big">房間代碼 <b>${hostCode}</b></div>
    <p class="dim">請其他人在首頁輸入這組代碼加入。最多 4 人（2v2），空位由 AI 補上；開始時系統會隨機分隊。</p>
    <div id="plist">${names.map(n => `<div class="pl">${esc(n)}</div>`).join('')}</div>
    <button id="btnStart" class="primary">開始遊戲</button>`);
  $('btnStart').onclick = hostStart;
  broadcast({ t: 'lobby', names });
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- host side
function broadcast(m) { for (const c of clients.values()) { try { c.conn.open && c.conn.send(m); } catch (e) {} } }
function hostOnData(conn, m) {
  const c = clients.get(conn.peer); if (!c) return;
  if (m.t === 'hello') { c.name = String(m.name || '玩家').slice(0, 8); if (!started) renderHostLobby(); }
  else if (m.t === 'act' && started) {
    const p = players.get(conn.peer); if (!p || p.ai) return;
    hostAction(p, m.k, txt => { try { conn.send({ t: 'toast', msg: txt }); } catch (e) {} });
  }
  else if (m.t === 'st' && started) {
    const p = players.get(conn.peer); if (!p || p.ai) return;
    p.tx = m.x; p.ty = m.y; p.tz = m.z; p.tyaw = m.yaw; p.mv = m.mv;
  }
}
function hostOnLeave(conn) {
  const c = clients.get(conn.peer); if (!c) return;
  clients.delete(conn.peer);
  if (!started) { renderHostLobby(); return; }
  // a player who drops out is taken over by an AI so the team keeps its numbers
  const p = players.get(conn.peer);
  if (p) { p.ai = true; p.name = p.name + '（AI 代打）'; }
  const r = roster.find(r => r.id === conn.peer); if (r) { r.ai = true; r.name = p ? p.name : r.name; }
  broadcast({ t: 'roster', roster });
}
function hostStart() {
  const humans = [{ id: 'host', name: myName() }, ...[...clients.entries()].map(([id, c]) => ({ id, name: c.name }))];
  // random team assignment; AIs fill the empty slots, spread so both teams get the same number of AIs
  for (let i = humans.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [humans[i], humans[j]] = [humans[j], humans[i]]; }
  const slotOrder = [0, 2, 1, 3];
  roster = [];
  humans.forEach((h, i) => roster.push({ id: h.id, name: h.name, slot: slotOrder[i], team: slotOrder[i] < 2 ? 0 : 1, ai: false }));
  for (let i = humans.length; i < 4; i++) roster.push({ id: 'ai' + i, name: AI_NAMES[i], slot: slotOrder[i], team: slotOrder[i] < 2 ? 0 : 1, ai: true });
  roster.sort((a, b) => a.slot - b.slot);
  for (const c of clients.keys()) clients.get(c).conn.send({ t: 'start', roster, you: c });
  startGame(roster);
}

// ---------- client side
let ended = false;
function clientOnData(m) {
  if (m.t === 'lobby') { const el = $('plist'); if (el) el.innerHTML = m.names.map(n => `<div class="pl">${esc(n)}</div>`).join(''); }
  else if (m.t === 'full') { showMsg('房間已滿或遊戲已經開始。'); }
  else if (m.t === 'start') { myId = m.you; startGame(m.roster); }
  else if (m.t === 'roster') { roster = m.roster; for (const r of roster) { const p = players.get(r.id); if (p) { p.ai = r.ai; p.name = r.name; } } }
  else if (m.t === 'snap') {
    gameTime = m.time + 0.05;
    Sim.unpackState(m.w);
    for (const s of m.ps) {
      const p = players.get(s[0]); if (!p) continue;
      p.hold = s[6]; p.useProg = s[7]; p.useAct = s[8];
      if (s[0] === myId) continue;
      p.tx = s[1]; p.ty = s[2]; p.tz = s[3]; p.tyaw = s[4]; p.mv = s[5];
    }
  }
  else if (m.t === 'ev') Sim.applyEvent(m.e);
  else if (m.t === 'toast') toast(m.msg);
}
function showMsg(t) { $('msg').style.display = 'flex'; $('msg').textContent = t; }

// ---------- game start
let me = null;
function startGame(r) {
  roster = r; started = true;
  $('lobby').style.display = 'none';
  $('game').style.display = 'block';
  players.clear();
  for (const p of roster) spawnPlayer(p);
  Sim.initSim();
  me = players.get(myId);
  const mine = roster.find(x => x.id === myId);
  $('teamTag').textContent = `${TEAM_NAME[mine.team]}・${mine.team === 0 ? '南邊紅瓦屋' : '北邊灰瓦屋'}`;
  $('teamTag').style.background = SLOT_CSS[mine.slot];
  cam.tx = me.x; cam.tz = me.z; cam.ty = me.y + 0.8;
  buildTags();
}

// ---------- input: joystick + 4 buttons (keyboard for desktop testing)
const input = { jx: 0, jz: 0, dash: false, run: false };
const joy = { id: null, ox: 0, oy: 0 };
const JR = 60;
$('joyZone').addEventListener('pointerdown', e => {
  joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY;
  $('joyBase').style.display = 'block';
  $('joyBase').style.left = (e.clientX - JR) + 'px'; $('joyBase').style.top = (e.clientY - JR) + 'px';
  $('joyKnob').style.transform = 'translate(0px,0px)';
  e.currentTarget.setPointerCapture(e.pointerId);
});
$('joyZone').addEventListener('pointermove', e => {
  if (e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
  const l = Math.hypot(dx, dy); if (l > JR) { dx *= JR / l; dy *= JR / l; }
  input.jx = dx / JR; input.jz = dy / JR;
  $('joyKnob').style.transform = `translate(${dx}px,${dy}px)`;
});
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; input.jx = input.jz = 0; $('joyBase').style.display = 'none'; };
$('joyZone').addEventListener('pointerup', joyEnd);
$('joyZone').addEventListener('pointercancel', joyEnd);
const keys = new Set();
addEventListener('keydown', e => { keys.add(e.code); if ((e.code === 'Space' || e.code === 'ShiftLeft') && !e.repeat) { input.dash = true; input.run = true; } if (e.code === 'KeyJ' && !e.repeat) press('grab'); if (e.code === 'KeyK' && !e.repeat) press('use'); if (e.code === 'KeyL' && !e.repeat) press('throw'); });
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'ShiftLeft') input.run = false; });
// grab / throw / use go to the host, which judges them for everyone
function sendAct(k) {
  if (!started) return;
  if (role === 'host') hostAction(me, k, toast);
  else if (hostConn && hostConn.open) hostConn.send({ t: 'act', k });
  if (k === 'useDown') me.useHeld = true; else if (k === 'useUp') me.useHeld = false;
}
function press(b) {
  if (b === 'dash') { input.dash = true; input.run = true; return; }
  sendAct(b === 'use' ? 'useDown' : b);
}
for (const b of ['grab', 'use', 'throw', 'dash']) {
  const el = $('b_' + b);
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('down'); el.setPointerCapture(e.pointerId); press(b); });
  const up = () => { el.classList.remove('down'); if (b === 'use') sendAct('useUp'); if (b === 'dash') input.run = false; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
addEventListener('keyup', e => { if (e.code === 'KeyK') sendAct('useUp'); });
function hostAction(p, k, tell) {
  if (k === 'grab') Sim.doGrab(p, tell);
  else if (k === 'throw') Sim.doThrow(p, tell);
  else if (k === 'useDown') { p.useHeld = true; p.use = null; p._tell = tell; }
  else if (k === 'useUp') p.useHeld = false;
}
function hostEvent(e) { Sim.applyEvent(e); broadcast({ t: 'ev', e }); }
let toastT = 0;
function toast(t) { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = 2; }

// ---------- camera (follows you; pinch or buttons to zoom)
const cam = { tx: 16, ty: 1, tz: 20, dist: 9, pitch: 0.9, mode: 'house' };
const ZMIN = 3, ZMAX = 30;
const setZoom = d => { cam.dist = Math.min(ZMAX, Math.max(ZMIN, d)); };
// whole-house camera (like Overcooked): frame your own house and its yards
let houseView = null;
function fitHouse() {
  const h = Wd.houses[me.team];
  const a = Wd.toWorld(h, -3.6, -5.0), b = Wd.toWorld(h, Wd.HW + 3.6, Wd.HD + 2.6);
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
  const pitch = 60 * Math.PI / 180;
  const test = (d, cz) => {
    R.setCamera(canvas, { tx: (x0 + x1) / 2, ty: 0.6, tz: cz, dist: d, pitch });
    let ok = true, minY = 9, maxY = -9;
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0.6, 3.0]) {
      const pr = R.project([x, y, z]);
      if (!pr || Math.abs(pr[0]) > 0.97) ok = false;
      if (pr) { minY = Math.min(minY, pr[1]); maxY = Math.max(maxY, pr[1]); }
    }
    return { ok: ok && maxY - minY < 1.9, mid: (minY + maxY) / 2 };
  };
  let cz = (z0 + z1) / 2, d = 10;
  while (d < 90 && !test(d, cz).ok) d += 0.5;
  // centre it vertically on screen (screen up = north = -z), then back off if needed
  for (let n = 0; n < 8; n++) cz -= test(d, cz).mid * d * 0.3;
  while (d < 90 && !test(d, cz).ok) d += 0.5;
  houseView = { tx: (x0 + x1) / 2, ty: 0.6, tz: cz, dist: d, pitch, aspect: canvas.width / canvas.height };
}
$('zin').onclick = () => { if (cam.mode === 'house') { cam.mode = 'follow'; setZoom(7); } else setZoom(cam.dist * 0.75); };
$('zout').onclick = () => { if (cam.mode === 'follow' && cam.dist < 12) setZoom(cam.dist / 0.75); else cam.mode = 'house'; };
// temporary: cycle the look until the typhoon timeline drives it
let manualWx = false;
const pts = new Map(); let pinch0 = null;
canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const p = [...pts.values()]; pinch0 = { d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]), dist: cam.dist }; } });
canvas.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch0 && pts.size === 2) { const p = [...pts.values()]; setZoom(pinch0.dist * pinch0.d / Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])); } });
const ptEnd = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; };
canvas.addEventListener('pointerup', ptEnd); canvas.addEventListener('pointercancel', ptEnd);
canvas.addEventListener('wheel', e => { setZoom(cam.dist * (1 + e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });

// ---------- movement
// walk 3.6 m/s; tap = short dash, hold = run. Both use stamina (體力); heavy loads can't run.
const SPEED = 3.6, RUN = 6.0, DASH = 10.0;
function stepMe(dt) {
  let jx = input.jx, jz = input.jz;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) jx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) jx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) jz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) jz += 1;
  const l = Math.hypot(jx, jz); if (l > 1) { jx /= l; jz /= l; }
  moveActor(me, jx, jz, input.dash, dt, input.run);
  input.dash = false;
}
function moveActor(p, jx, jz, dash, dt, run) {
  if (p.stam == null) p.stam = 100;
  p.dashCd = Math.max(0, p.dashCd - dt);
  const held = p.hold ? Sim.S.items.get(p.hold) : null;
  const heavy = held && Sim.ITEM[held.type].heavy;
  if (dash && !heavy && p.dashCd <= 0 && p.stam >= 10) { p.dashT = 0.25; p.dashCd = 0.6; p.stam -= 10; }
  const mag = Math.hypot(jx, jz);
  const running = run && !heavy && mag > 0.3 && p.stam > 0;
  let sp = (running ? RUN : SPEED) * Math.min(1, mag) * (heavy ? 0.6 : 1);
  if (p.dashT > 0) { p.dashT -= dt; sp = DASH; if (mag < 0.1) { jx = Math.sin(p.yaw); jz = Math.cos(p.yaw); } }
  if (running) { p.stam = Math.max(0, p.stam - 14 * dt); p.restT = 0; }
  else { p.restT = (p.restT || 0) + dt; if (p.restT > 0.8) p.stam = Math.min(100, p.stam + (heavy ? 4 : 18) * dt); }
  if (heavy && mag > 0.3) p.stam = Math.max(0, p.stam - 3 * dt);
  const n = Math.hypot(jx, jz) || 1;
  // camera looks north (-z), so the stick maps straight onto world x/z; sub-steps keep collisions solid at low fps
  const steps = Math.ceil(dt / 0.03);
  let x = p.x, y = p.y, z = p.z;
  for (let s = 0; s < steps; s++) [x, y, z] = Wd.moveChar(x, y, z, jx / n * sp * dt / steps, jz / n * sp * dt / steps);
  const moved = Math.hypot(x - p.x, z - p.z);
  if (mag > 0.15 || p.dashT > 0) p.yaw = Math.atan2(jx, jz);
  p.x = x; p.y = y; p.z = z; p.mv = moved / dt;
}
function stepAI(p, dt) {
  const h = teamHouse(p.team);
  if (!p.target || Math.hypot(p.target[0] - p.x, p.target[1] - p.z) < 0.3 || p.stuck > 1.2) {
    const w = WANDER[Math.floor(Math.random() * WANDER.length)];
    p.target = Wd.toWorld(h, w[0], w[1]); p.stuck = 0;
  }
  const dx = p.target[0] - p.x, dz = p.target[1] - p.z, l = Math.hypot(dx, dz);
  const ox = p.x, oz = p.z;
  moveActor(p, dx / l * 0.8, dz / l * 0.8, false, dt);
  if (Math.hypot(p.x - ox, p.z - oz) < 0.4 * dt) p.stuck += dt; else p.stuck = 0;
}

// ---------- drawing characters (temporary block people)
const SKIN = [0.9, 0.72, 0.58].map(S2L), PANTS = [0.12, 0.13, 0.18].map(S2L), HAIR = [0.03, 0.03, 0.03];
// Block characters: face, hands, hooded raincoat, rain boots, and poses for walking, running, carrying and each job.
// o: { col, scale, phase, speed (m/s), carry, act, t, kind: 'player'|'grandma'|'kid', hair }
const EYE = [0.03, 0.03, 0.04], MOUTH = [0.35, 0.06, 0.06].map(S2L), BOOT = [0.12, 0.16, 0.3].map(S2L), SHIRT_K = [0.95, 0.5, 0.12].map(S2L);
function drawPerson(x, y, z, yaw, o) {
  const sc = (o.scale || 1) * 0.74, t = o.t;
  const q = quatAxisAngle([0, 1, 0], yaw);
  const running = o.speed > 4.2, moving = o.speed > 0.3;
  const amp = running ? 0.85 : moving ? 0.5 : 0;
  const sw = Math.sin(o.phase) * amp;
  let lean = running ? 0.18 : 0;
  let armL = -sw, armR = sw, legL = sw, legR = -sw;
  // job poses
  const k = t * 12;
  switch (o.act) {
    case 'saw': armR = -1.3 + Math.sin(k * 1.3) * 0.45; armL = -1.0; break;
    case 'board': armR = -2.3 + Math.abs(Math.sin(k)) * 1.1; armL = -1.5; break;
    case 'fill': lean = 0.45; armR = armL = -0.7 + Math.sin(k * 0.8) * 0.35; break;
    case 'start': armR = -0.4 - Math.max(0, Math.sin(k * 0.6)) * 1.3; armL = -0.6; lean = 0.15; break;
    case 'bag': case 'refuel': case 'water': case 'brew': armR = armL = -1.1 + Math.sin(k * 0.5) * 0.1; lean = 0.12; break;
    case 'feed': case 'bandage': armR = armL = -1.0 + Math.sin(k * 0.4) * 0.15; lean = 0.2; break;
  }
  if (o.carry && !o.act) { armL = armR = -1.35; }
  const qb = quatMul(q, quatAxisAngle([1, 0, 0], lean));
  const at = (qq, a, b, c) => { const r = qrotJS(qq, [a * sc, b * sc, c * sc]); return [x + r[0], y + r[1], z + r[2]]; };
  const B = (qq, a, b, c, sx, sy, sz, cl) => R.pushBox(at(qq, a, b, c), [sx * sc, sy * sc, sz * sc], qq, cl);
  // limb hanging from a pivot, swung around the local x axis
  const limb = (base, px, py, pz, ang, len, w, d, cl, endCl, endLen) => {
    const ql = quatMul(base, quatAxisAngle([1, 0, 0], ang));
    const pv = qrotJS(base, [px * sc, py * sc, pz * sc]);
    const c = qrotJS(ql, [0, -len / 2 * sc, 0]);
    R.pushBox([x + pv[0] + c[0], y + pv[1] + c[1], z + pv[2] + c[2]], [w * sc, len * sc, d * sc], ql, cl);
    if (endCl) { const e = qrotJS(ql, [0, -(len + endLen / 2) * sc, 0]); R.pushBox([x + pv[0] + e[0], y + pv[1] + e[1], z + pv[2] + e[2]], [w * 0.95 * sc, endLen * sc, d * 1.05 * sc], ql, endCl); }
  };
  const isP = o.kind === 'player', isK = o.kind === 'kid', isG = o.kind === 'grandma';
  const coat = o.col, legCol = isP ? PANTS : isG ? [0.25, 0.22, 0.2].map(S2L) : [0.2, 0.3, 0.55].map(S2L);
  // legs (+ rain boots for players)
  limb(q, -0.09, 0.82, 0, legL, isP ? 0.56 : 0.7, 0.13, 0.15, legCol, isP ? BOOT : [0.15, 0.15, 0.15], isP ? 0.26 : 0.12);
  limb(q, 0.09, 0.82, 0, legR, isP ? 0.56 : 0.7, 0.13, 0.15, legCol, isP ? BOOT : [0.15, 0.15, 0.15], isP ? 0.26 : 0.12);
  // torso (players: raincoat down to the thighs)
  B(qb, 0, isP ? 1.05 : 1.12, 0, 0.38, isP ? 0.72 : 0.6, 0.24, coat);
  if (isP) B(qb, 0, 1.05, 0.121, 0.03, 0.6, 0.01, [coat[0] * 0.6, coat[1] * 0.6, coat[2] * 0.6]);   // zip
  // arms with hands
  limb(qb, -0.25, 1.36, 0, armL, 0.48, 0.1, 0.12, coat, SKIN, 0.1);
  limb(qb, 0.25, 1.36, 0, armR, 0.48, 0.1, 0.12, coat, SKIN, 0.1);
  // head and face
  const hs = isK ? 1.55 : 1.38;
  const hy = (isP ? 1.58 : 1.56) + 0.13 * (hs - 1);
  B(qb, 0, hy, 0.01, 0.27 * hs, 0.28 * hs, 0.26 * hs, SKIN);
  const fz = 0.01 + 0.13 * hs + 0.006;
  B(qb, -0.06 * hs, hy + 0.02 * hs, fz, EYE[0] * hs, EYE[1] * 1.4 * hs, 0.012, [0.02, 0.02, 0.02]);
  B(qb, 0.06 * hs, hy + 0.02 * hs, fz, EYE[0] * hs, EYE[1] * 1.4 * hs, 0.012, [0.02, 0.02, 0.02]);
  B(qb, 0, hy - 0.07 * hs, fz, 0.07 * hs, 0.018, 0.012, MOUTH);
  if (isP) {
    // hood around the head (top, back and sides), face left open
    B(qb, 0, hy + 0.16 * hs, -0.01, 0.31 * hs, 0.06, 0.3 * hs, coat);
    B(qb, 0, hy, -0.13 * hs - 0.02, 0.31 * hs, 0.32 * hs, 0.05, coat);
    B(qb, -0.15 * hs, hy, -0.01, 0.03, 0.3 * hs, 0.28 * hs, coat);
    B(qb, 0.15 * hs, hy, -0.01, 0.03, 0.3 * hs, 0.28 * hs, coat);
  } else {
    const hair = o.hair || HAIR;
    B(qb, 0, hy + 0.15 * hs, -0.01, 0.29 * hs, 0.07, 0.28 * hs, hair);
    B(qb, 0, hy + 0.02, -0.12 * hs - 0.02, 0.29 * hs, 0.26 * hs, 0.05, hair);
    if (isG) B(qb, 0, hy + 0.1, -0.2, 0.12, 0.12, 0.1, hair);   // grandma's bun
  }
}
function drawDog(x, y, z, yaw, col, phase) {
  const q = quatAxisAngle([0, 1, 0], yaw);
  const sw = Math.sin(phase);
  const at = (a, b, c) => { const r = qrotJS(q, [a, b, c]); return [x + r[0], y + r[1], z + r[2]]; };
  R.pushBox(at(0, 0.32, 0), [0.22, 0.2, 0.55], q, col);
  R.pushBox(at(0, 0.42, 0.32), [0.18, 0.18, 0.2], q, col);
  R.pushBox(at(0, 0.38, 0.44), [0.1, 0.08, 0.08], q, [0.02, 0.02, 0.02]);
  for (const [lx, lz, ph] of [[-0.07, 0.18, 1], [0.07, 0.18, -1], [-0.07, -0.18, -1], [0.07, -0.18, 1]]) R.pushBox(at(lx, 0.12, lz + sw * 0.05 * ph), [0.06, 0.24, 0.06], q, col);
  R.pushBox(at(0, 0.45, -0.32), [0.05, 0.05, 0.16], quatMul(q, quatAxisAngle([1, 0, 0], -0.6 + sw * 0.3)), col);
}
// family (same members in both houses); placeholders until the family system arrives
const FAM_COL = { g: [0.52, 0.3, 0.56].map(S2L), k: [0.95, 0.5, 0.12].map(S2L), d: [0.55, 0.36, 0.2].map(S2L) };
function drawFamily(t) {
  for (const h of Wd.houses) for (const f of Sim.FAMILY) {
    const q = Sim.familyPose(h, f, t);
    if (f.key === 'd') drawDog(q.x, Wd.FLOOR, q.z, q.yaw, FAM_COL.d, t * 12);
    else drawPerson(q.x, Wd.FLOOR, q.z, q.yaw, { col: f.key === 'k' ? SHIRT_K : FAM_COL[f.key], scale: f.key === 'k' ? 0.66 : 0.92, phase: t * f.speed * 6, speed: f.speed, t, kind: f.key === 'k' ? 'kid' : 'grandma', hair: f.key === 'g' ? [0.78, 0.78, 0.78].map(S2L) : null });
  }
}

// items: lying around, on stations, or carried in front of the holder
const STEAM = [0.85, 0.85, 0.85].map(S2L), BAR_BG = [0.05, 0.05, 0.05], BAR_FG = [0.95, 0.6, 0.15].map(S2L);
function drawItems(t) {
  for (const it of Sim.S.items.values()) {
    const def = Sim.ITEM[it.type];
    let x = it.x, y = it.y, z = it.z, yaw = it.yaw;
    if (it.holder) {
      const p = players.get(it.holder); if (!p) continue;
      x = p.x + Math.sin(p.yaw) * 0.34; z = p.z + Math.cos(p.yaw) * 0.34; y = p.y + (def.heavy ? 1.08 : 0.72); yaw = p.yaw;
    }
    const q = quatAxisAngle([0, 1, 0], yaw);
    R.pushBox([x, y + def.size[1] / 2, z], def.size, q, def.col);
    if (it.type === 'board') R.pushBox([x, y + def.size[1] * 1.2, z], [def.size[0] * 0.9, def.size[1] * 0.4, def.size[2] * 0.95], q, def.col);
    if (it.type === 'kit') R.pushBox([x, y + def.size[1] + 0.005, z], [0.1, 0.01, 0.03], q, [0.8, 0.02, 0.02]), R.pushBox([x, y + def.size[1] + 0.005, z], [0.03, 0.01, 0.1], q, [0.8, 0.02, 0.02]);
    if (it.type === 'kettle' && it.heat >= 1 && it.water > 0) for (let k = 0; k < 3; k++) { const f = (t * 0.7 + k / 3) % 1; R.pushBox([x + Math.sin(t * 3 + k) * 0.05, y + 0.25 + f * 0.5, z], [0.06 * (1 - f) + 0.02, 0.06 * (1 - f) + 0.02, 0.06 * (1 - f) + 0.02], q, STEAM); }
  }
  // progress bars over players who are holding "使用"
  for (const p of players.values()) {
    if (!p.useProg) continue;
    const qq = [0, 0, 0, 1];
    R.pushBox([p.x, p.y + 2.0, p.z], [0.72, 0.09, 0.04], qq, BAR_BG);
    R.pushBox([p.x - 0.35 + 0.35 * p.useProg, p.y + 2.0, p.z + 0.01], [0.7 * p.useProg, 0.07, 0.04], qq, BAR_FG, true);
  }
}

// button labels show what will happen
let hintT = 0;
function updateHints(dt) {
  hintT -= dt; if (hintT > 0) return; hintT = 0.15;
  const u = Sim.useTarget(me), g = Sim.grabTarget(me);
  $('h_use').textContent = u ? u.label : '';
  $('h_grab').textContent = g ? g.label : '';
  const held = me.hold ? Sim.S.items.get(me.hold) : null;
  const st = me.stam == null ? 100 : me.stam;
  $('stamFill').style.width = st + '%';
  $('stamFill').style.background = st < 25 ? '#e5533d' : '#5fd17a';
  $('holding').textContent = held ? '手上：' + Sim.ITEM[held.type].name + (held.type === 'kettle' ? `（水 ${held.water}/3${held.heat >= 1 ? '，滾了' : ''}）` : '') : '';
}

// ---------- name tags
const tagEls = new Map();
function buildTags() {
  $('tags').innerHTML = '';
  tagEls.clear();
  for (const r of roster) {
    const el = document.createElement('div');
    el.className = 'tag'; el.style.background = SLOT_CSS[r.slot];
    el.textContent = r.id === myId ? '你' : r.name;
    $('tags').appendChild(el); tagEls.set(r.id, el);
  }
}
function updateTags() {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  for (const r of roster) {
    const p = players.get(r.id), el = tagEls.get(r.id); if (!p || !el) continue;
    el.textContent = r.id === myId ? '你' : p.name;
    const s = R.project([p.x, p.y + 1.85, p.z]);
    if (!s) { el.style.display = 'none'; continue; }
    el.style.display = 'block';
    el.style.transform = `translate(${(s[0] * 0.5 + 0.5) * W}px, ${(0.5 - s[1] * 0.5) * H}px) translate(-50%,-100%)`;
  }
}

// ---------- top of the screen: time, phase, both houses' durability, your team's 狀況單
let topT = 0, overShown = false;
function updateTop() {
  topT -= 1 / 60; if (topT > 0) return; topT = 0.1;
  const S = Sim.S, ph = Sim.phaseAt(S.clock);
  $('clock').textContent = Sim.clockText(S.clock) + '・' + ph.name;
  const mine = me.team, other = 1 - mine;
  const bar = (t, who) => `<div class="hp"><span>${who}</span><i><b style="width:${Math.max(0, S.houses[t].hp)}%;background:${t === mine ? '#5fd17a' : '#e0a040'}"></b></i><em>${Math.max(0, Math.round(S.houses[t].hp))}</em></div>`;
  $('hps').innerHTML = bar(mine, '我們家') + bar(other, '對手家');
  const tks = Sim.ticketView(mine).sort((a, b) => a.left - b.left).slice(0, 4);
  $('tickets').innerHTML = tks.map(t => `<div class="tk${t.left / t.dur < 0.3 ? ' hot' : ''}"><b>${esc(t.label)}</b><small>${esc(t.fix)}</small><i><u style="width:${(t.left / t.dur) * 100}%"></u></i></div>`).join('');
  if (S.over && !overShown) {
    overShown = true;
    const w = S.over.winner;
    const lose = S.houses.map((H, i) => H.out ? i : -1).filter(i => i >= 0);
    const loserTxt = lose.map(i => `${TEAM_NAME[i]}撐到 ${Sim.clockText(S.houses[i].outAt != null ? S.houses[i].outAt : S.over.at)}`).join('，');
    $('over').innerHTML = `<div class="card"><h1>${w < 0 ? '平手' : (w === mine ? '我們贏了！' : '我們輸了')}</h1><p>${loserTxt}${w >= 0 ? `，${TEAM_NAME[w]}撐得比較久。` : ''}</p><button class="primary" onclick="location.reload()">回大廳</button></div>`;
    $('over').style.display = 'flex';
  }
}

// ---------- main loop
let resScale = 0.6, lastT = performance.now(), frames = 0, fpsT = 0, sendT = 0, phase = 0, lightning = 0, nextLightning = 4;
function frame(now) {
  const dt = Math.min(0.12, (now - lastT) / 1000); lastT = now;
  frames++; fpsT += dt;
  if (fpsT >= 1) {
    const fps = frames / fpsT; frames = 0; fpsT = 0;
    if (fps < 40) resScale = Math.max(0.25, resScale * (fps < 30 ? 0.8 : 0.9)); else if (fps > 52) resScale = Math.min(1, resScale * 1.06);
    $('fps').textContent = `${fps.toFixed(0)} fps・${Math.round(resScale * 100)}%`;
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  if (started && !manualWx) phase = Sim.phaseAt(Sim.S.clock).look;
  const ph = R.PHASES[phase];
  nextLightning -= dt; if (nextLightning <= 0) { if (ph.rain) lightning = 1.2; nextLightning = 4 + Math.random() * 7; }
  lightning = Math.max(0, lightning - dt * 5);

  if (started) {
    if (role === 'host') gameTime += dt;
    else gameTime += dt;
    stepMe(dt);
    if (role === 'host') {
      for (const p of players.values()) {
        Sim.useTick(p, dt, p._tell || (() => {}), hostEvent);
        p.useProg = p.use ? Math.min(1, p.use.t / p.use.need) : 0;
        p.useAct = p.use ? p.use.act : '';
      }
      Sim.hostTick(dt, players);
      Sim.eventTick(dt, hostEvent, (team, msg) => {
        if (me.team === team) toast(msg);
        for (const [id, c] of clients) { const q = players.get(id); if (q && q.team === team) try { c.conn.send({ t: 'toast', msg }); } catch (e) {} }
      });
      gameTime = Sim.S.time;
    }
    // remote / AI players
    for (const [id, p] of players) {
      if (id === myId) continue;
      if (role === 'host' && p.ai) { stepAI(p, dt); continue; }
      const k = Math.min(1, dt * 12);
      p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k;
      let dy = p.tyaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * k;
    }
    sendT += dt;
    if (sendT >= 0.05) {
      sendT = 0;
      if (role === 'host') broadcast({ t: 'snap', time: gameTime, w: Sim.packState(), ps: [...players.entries()].map(([id, p]) => [id, +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), +p.yaw.toFixed(3), +p.mv.toFixed(2), p.hold, +p.useProg.toFixed(2), p.useAct || '']) });
      else if (hostConn && hostConn.open) hostConn.send({ t: 'st', x: me.x, y: me.y, z: me.z, yaw: me.yaw, mv: me.mv });
    }
  }
  R.resize(canvas, resScale);
  if (started) {
    const k = Math.min(1, dt * 5);
    if (cam.mode === 'house') {
      if (!houseView || Math.abs(houseView.aspect - canvas.width / canvas.height) > 0.01) fitHouse();
      for (const key of ['tx', 'ty', 'tz', 'dist', 'pitch']) cam[key] += (houseView[key] - cam[key]) * k;
    } else {
      cam.tx += (me.x - cam.tx) * k; cam.tz += (me.z - cam.tz) * k; cam.ty += (me.y + 0.7 - cam.ty) * k;
      const zf = Math.min(1, Math.max(0, (cam.dist - ZMIN) / (22 - ZMIN)));
      cam.pitch += ((46 + 12 * zf) * Math.PI / 180 - cam.pitch) * k;
    }
  }
  R.setCamera(canvas, cam);
  R.clearBoxes();
  for (const [id, p] of players) {
    p.walkPh = (p.walkPh || 0) + dt * (p.mv > 4.2 ? 13 : 9);
    drawPerson(p.x, p.y, p.z, p.yaw, { col: SLOT_COLOR[p.slot], phase: p.walkPh, speed: p.mv, carry: !!p.hold, act: p.useProg > 0 ? p.useAct : '', t: gameTime, kind: 'player' });
  }
  drawFamily(gameTime);
  if (started) { drawItems(gameTime); updateHints(dt); }
  R.flushEdits();
  let flash = null;
  if (started && !Sim.S.houses[me.team].power) flash = { pos: [me.x + Math.sin(me.yaw) * 0.2, me.y + 1.0, me.z + Math.cos(me.yaw) * 0.2], dir: v3.norm([Math.sin(me.yaw), -0.35, Math.cos(me.yaw)]) };
  if (started) updateTop();
  if (!NORENDER) R.draw({ ph, time: gameTime, lightning, waterCm: 0, cutaway: true, housePower: started ? Sim.S.houses.map(H => H.power) : [true, true], flash, cutMode: !started ? 0 : cam.mode === 'house' ? 2 : (cam.dist < 10 ? 1 : 0), cutZ: cam.tz + 0.45, rainCx: cam.tx, rainCz: cam.tz });
  if (started) updateTags();
  if (!STILL) requestAnimationFrame(frame);
}
const STILL = new URLSearchParams(location.search).has('still');
const NORENDER = new URLSearchParams(location.search).has('norender');

// debug hooks for automated tests
window.dbg = { get houseView() { return houseView; }, setPhase: n => { phase = n; manualWx = true; }, Sim, Wd, act: k => sendAct(k), toastText: () => $('toast').textContent, players, get roster() { return roster; }, get me() { return me; }, input, cam, frame: () => frame(performance.now()), canvas };

(async () => {
  try {
    await R.initGPU(canvas);
    Wd.buildWorld(0.05);
    R.uploadWorld();
    const env = buildEnv();
    R.setStaticBoxes(env.data, env.count);
    window.envInfo = { boxes: env.count, grass: env.grassCount };
    requestAnimationFrame(frame);
  } catch (e) { showMsg(e.message); }
})();
