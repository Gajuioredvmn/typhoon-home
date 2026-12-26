// 介面：狀況單、颱風路徑、房子耐久、按鈕、氣泡、快訊、結算
import { S, phaseAt, clockText, ticketView, ITEM, famPose, itemOn, station, indoors } from './sim.js';
import * as L from './layout.js'; import * as G from './gfx.js'; import { V, cam } from './scene.js';
const GEN = L.STATIONS.find(q => q.k === 'gen'), F = L.FLOOR;
let cb = {}; export const hooks = o => { cb = o; };
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IC = ['plank', 'board', 'bag', 'fuel', 'kettle', 'cup', 'noodle', 'kit', 'saw', 'hammer', 'spade', 'bulb', 'gauze', 'dino', 'hand', 'slip', 'arc', 'wave', 'win', 'g', 'k', 'd', 'h0', 'h1', 'h2', 'h3'];
export const icPos = n => { const i = Math.max(0, IC.indexOf(n)); return `${(i % 6) * 20}% ${Math.floor(i / 6) * 25}%`; };
export const ico = (n, c = '') => `<i class="ic ${c}" style="background-position:${icPos(n)}"></i>`;
export const SLOT_CSS = ['#d8382a', '#e9a81a', '#2f6fdc', '#2f9e4c'];
const setIc = (el, n) => { if (el._ic !== n) { el._ic = n; el.style.backgroundPosition = icPos(n); } }, setTx = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };

// ---------- 狀況單：用曬衣夾夾在鐵線上，跟著風晃。點一張就先做那張
const KIND = { win: ['win', 'hammer', '#2f8f86'], loose: ['board', 'hammer', '#2f8f86'], door: ['wave', 'bag', '#2b74c4'], power: ['bulb', 'fuel', '#c98a12'], hunger: [null, 'noodle', '#d9682a'], hurt: [null, 'kit', '#cf3a36'], scared: [null, 'dino', '#8656b5'], pwin: ['win', 'hammer', '#4a7d3c'], hole: ['win', 'hammer', '#b5452e'], pbag: ['wave', 'bag', '#4a7d3c'], pwater: ['kettle', 'kettle', '#4a7d3c'], fuel: ['bulb', 'fuel', '#c98a12'] };
const tks = new Map(), results = new Map(); export const result = m => { results.set(m.id, m.ok); if (!m.ok) { toast(m.msg + '，房子 −' + m.hp, true); } };
function tickets(me, wind, players, g) {
  const team = me.team, l = ticketView(team).sort((a, b) => a.left - b.left), box = $('tickets'), mine = g.job && g.job.id; if (l.length > 6) { const i = l.findIndex(t => t.id === mine); if (i > 5) l.splice(5, 0, l.splice(i, 1)[0]); l.length = 6; } for (const el of tks.values()) el._seen = 0;
  l.forEach((t, i) => {
    let el = tks.get(t.id); if (!el) { const [a, b, c] = KIND[t.type]; el = document.createElement('div'); el.className = 'tk in'; el.style.setProperty('--c', c); el.style.setProperty('--dl', (-Math.random() * 3).toFixed(2) + 's'); el.innerHTML = `<div class="sw"><i class="pin"></i><div class="pp"><u><s></s></u><div class="hd">${ico(a || t.fam, 'a')}<i class="ar"></i>${ico(b, 'b')}</div><b>${esc(t.who)}</b><small>${esc(t.txt)}</small></div><div class="wh"></div></div>`; el._bar = el.querySelector('s'); el._wh = el.querySelector('.wh'); el.addEventListener('pointerdown', e => { e.preventDefault(); if (cb.pin) cb.pin(t.id); }); box.appendChild(el); tks.set(t.id, el); setTimeout(() => el.classList.remove('in'), 500); }
    el._seen = 1; el.style.order = i; const r = t.left / t.dur; el._bar.style.transform = `scaleX(${r.toFixed(3)})`; const hot = r < .32; if (el._hot !== hot) { el._hot = hot; el.classList.toggle('hot', hot); }
    const my = t.id === mine; if (el._my !== my) { el._my = my; el.classList.toggle('my', my); } let w = my ? ico('h' + me.slot) : ''; for (const p of players.values()) if (p !== me && p.team === team && p.job === 't' + t.id) w += ico('h' + p.slot); if (el._w !== w) { el._w = w; el._wh.innerHTML = w; }   // 誰正在處理這張
  });
  for (const [id, el] of tks) if (!el._seen) { tks.delete(id); const ok = results.get(id) !== 0; results.delete(id); el.classList.add(ok ? 'ok' : 'ng'); setTimeout(() => el.remove(), 900); }
  $('wire').style.opacity = l.length ? 1 : 0; const w = Math.min(1.4, .25 + wind); if (Math.abs((box._w || 0) - w) > .08) { box._w = w; box.style.setProperty('--w', (w * 5).toFixed(1) + 'deg'); }
}

// ---------- 現在做什麼：下面中間的步驟列，做完的打勾、正在做的放大
const jobEl = () => $('job'); let jobKey = '';
function jobBar(g, me) {
  const j = g.job, el = jobEl(); if (!j) { if (S.over) { el.classList.remove('on'); return; } if (jobKey !== 'rest') { jobKey = 'rest'; el.style.setProperty('--c', '#4a7d3c'); el.innerHTML = '<div class="jt"><b>都顧好了</b><span>等下一張單子</span></div>'; el.classList.add('on'); } return; }
  const H = S.houses[me.team], cnt = j.need ? `${Math.min(j.need, H.bags)}/${j.need}` : '', k = [j.key, j.who, g.done, cnt, ...g.full.map(s => s.txt)].join('|'); if (k === jobKey) return; const fresh = jobKey.split('|')[0] !== j.key; jobKey = k;
  let a = 0, n = g.full.length; if (n > 4) { a = Math.max(0, Math.min(n - 4, g.done - 1)); n = a + 4; }
  el.style.setProperty('--c', KIND[j.type][2]); el.innerHTML = `<div class="jt"><b>${esc(j.who)}</b><span>${esc(j.txt)}${cnt ? ' ' + cnt : ''}</span></div>` + (a ? '<i class="jm">⋯</i>' : '') + g.full.slice(a, n).map((s, i) => { const q = a + i; return `<div class="js ${q < g.done ? 'ok' : q === g.done ? 'now' : ''}">${ico(s.ico)}<em>${esc(s.txt)}</em></div>`; }).join('<i class="jr"></i>') + (n < g.full.length ? '<i class="jm">⋯</i>' : ''); el.classList.add('on'); if (fresh) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
export function nudge() { const e = jobEl(); e.classList.remove('nd'); void e.offsetWidth; e.classList.add('nd'); }

// ---------- 場景裡的名字和提示氣泡
export const safe = { l: 0, r: 0 };
export function screenOf(p) { const q = G.project(p), c = $('c'); return q ? [(q[0] * .5 + .5) * c.clientWidth, (.5 - q[1] * .5) * c.clientHeight] : null; }
// 每樣東西的名字：位置（自己家的座標）、名字、要不要顯示剩多少
const NAMES = [['cups', 1.15, F + 1.62, .7, () => '泡麵'], ['stove', 5.35, F + 1.7, .7, t => { const k = itemOn(t, 'stove'); return !k ? '瓦斯爐' : k.water < 1 ? '水壺空了' : k.heat >= 1 ? '熱水 ' + k.water + ' 杯' : '燒水中…'; }], ['sink', 3.0, F + 1.5, .7, () => '水槽'], ['planks', 20.45, F + 1.6, 8.4, () => '木板'], ['bench', 23, F + 1.35, 11.3, () => '工作台'], ['sand', 5.6, 1.25, 17.7, () => '沙堆'], ['gen', GEN.x, 1.5, GEN.z, t => { const H = S.houses[t]; return '發電機' + (H.genOn || H.genFuel > 0 ? ' 油' + Math.round(H.genFuel) + '%' : ' 沒油'); }], ['door', 13.1, .95, 16.3, t => S.houses[t].bags ? `沙包 ${S.houses[t].bags}` : '大門口'], ['kit', 0, 0, 0, () => '急救箱'], ['fuel', 0, 0, 0, () => '油桶']];
const SHOW = { take: q => q.k, saw: () => 'bench', fill: () => 'sand', gen: () => 'gen', sink: () => 'sink', heat: () => 'stove', brew: () => 'stove', wait: () => 'stove', bag: () => 'door' }, lbl = new Map();
const itemAt = (t, type) => { for (const i of S.items.values()) if (i.type === type && !i.holder && !i.flying) { const [x, z] = V(i.x, i.z); if (z < L.MID) return [x, i.y + (type === 'kit' ? .75 : .95), z]; } return null; };
function box(id, cls) { let el = lbl.get(id); if (!el) { el = document.createElement('div'); el.className = 'nm ' + (cls || ''); el.innerHTML = '<div><s></s><i class="ic"></i><b></b></div>'; el._i = el.querySelector('i'); el._b = el.querySelector('b'); $('names').appendChild(el); lbl.set(id, el); } return el; }
// 這個位置有沒有被介面蓋住：1 上排（狀況單、時間、血量），2 下排（按鈕、步驟列）
const inUi = (x, y, W, H) => (y < 112 && Math.abs(x - (safe.l + W - safe.r + 22) / 2) < Math.min(6, tks.size) * 46 + 26) || (y < 86 && (x > W - safe.r - 164 || x < safe.l + 156)) || (y < 132 && x < safe.l + 106) ? 1 : (x > W - safe.r - 134 && y > H - 144) || (x > W - safe.r - 212 && y > H - 92) || (y > H - 90 && Math.abs(x - W / 2 + 42) < 190) ? 2 : 0;
function names(me, g) {
  const t = me.team, W = innerWidth, H = innerHeight, n = g.next, s0 = g.steps[0], far = cam.mode === 'house'; let tgt = null, hide = null; if (n && s0 && !me.useProg) { const f = SHOW[s0.q.a]; hide = f ? f(s0.q) : n.id && S.items.get(n.id) ? S.items.get(n.id).type : null; const [x, z] = V(n.x, n.z), nm = hide && NAMES.find(q => q[0] === hide), up = n.fam ? (n.fam === 'd' ? 1.5 : n.fam === 'k' ? 1.95 : 2.2) - .9 : n.wi != null ? .75 : 0; tgt = [x, nm && nm[1] ? nm[2] + .12 : n.y + (up || .85), z]; }
  // 目標：大名牌，畫面外就貼在邊邊指方向
  const T = box('_t', 'go'), put = []; if (!tgt) T.style.display = 'none'; else {
    const s = screenOf(tgt) || [W / 2, 0], sm = g.near && !n.wait, x0 = safe.l + 74, x1 = W - safe.r - 74, y1 = H - 126, x2 = Math.max(x0, Math.min(x1, s[0])), tw = Math.min(6, S.tickets[t].length) * 47 + 60, tc = (safe.l + W - safe.r + 22) / 2; let x = x2, y = Math.max(Math.abs(x - tc) < tw ? sm ? 150 : 162 : x < safe.l + 180 ? 178 : x < safe.l + 230 || x > W - safe.r - 210 ? 132 : 60, Math.min(y1, s[1]));   // 上面有狀況單、右下有按鈕，名牌要閃開
    if (x > W - safe.r - 250 && y > H - 214) { if (s[0] > W - safe.r - 60 || s[1] < H - 214) y = H - 214; else x = W - safe.r - 250; } let out = !sm && Math.hypot(x - s[0], y - s[1]) > 48; if (out) { const [mx, mz] = V(me.x, me.z), h = screenOf([mx, me.y + 1.9, mz]), f = screenOf([mx, me.y, mz]); if (h && f && Math.abs(x - h[0]) < 112 && y + 20 > h[1] && y - 26 < f[1]) { const k = x < h[0] ? -1 : 1, nx = h[0] + k * 124; x = nx < x0 || nx > W - safe.r - 190 ? h[0] - k * 124 : nx; } } T.style.display = ''; T.classList.toggle('out', out); T.classList.toggle('sm', sm); T.style.setProperty('--a', Math.atan2(s[1] - y, s[0] - x).toFixed(2) + 'rad'); setIc(T._i, s0.ico); setTx(T._b, n.label || s0.txt); T.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; put.push([x - 34, y - 14], [x + 34, y - 14]); }
  for (const [k, x, y, z, f] of NAMES) { const el = box(k), p = x || y ? [x, y, z] : itemAt(t, k), s = p && k !== hide && screenOf(p), bad = !s || s[0] < safe.l + 26 || s[0] > W - safe.r - 26 || s[1] < 16 || s[1] > H - 6 || inUi(s[0], s[1], W, H) || (far && (k === 'fuel' || k === 'kit')) || put.some(q => Math.abs(q[0] - s[0]) < 74 && Math.abs(q[1] - s[1]) < 26); if (bad) { el.style.display = 'none'; continue; } put.push(s); el.style.display = ''; setTx(el._b, f(t)); el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px)`; }
}
const marks = new Map();
function markers(me, g) {                                    // 狀況在哪裡發生：畫面裡看得到的才放
  const team = me.team, l = ticketView(team), W = innerWidth, H = innerHeight, seen = new Set(), mine = g.job && g.job.id;
  for (const k of l) {
    if (k.id === mine && !(g.next && g.next.fam !== k.fam && k.fam) && !(k.wi != null && g.next && g.next.wi == null)) continue; let p; if (k.wi != null) { const w = L.WINDOWS[k.wi % L.WINDOWS.length], q = L.windowPose(w); p = [q.x, F + (w.t === 'win' ? 1.5 : 1.75), q.z]; } else if (k.type === 'door') p = [13.1, 1.1, 16.0]; else if (k.type === 'power') p = [GEN.x, 1.7, GEN.z]; else { const f = famPose(team, k.fam), [x, z] = V(f.x, f.z); p = [x, F + (k.fam === 'd' ? 1.35 : k.fam === 'k' ? 1.75 : 2.05), z]; }
    const s = screenOf(p); if (!s || s[0] < safe.l + 20 || s[0] > W - safe.r - 20 || s[1] < 30 || s[1] > H - 10 || inUi(s[0], s[1] - 46, W, H)) continue; seen.add(k.id);
    let el = marks.get(k.id); if (!el) { el = document.createElement('div'); el.className = 'mk' + (k.wi != null ? ' w' : ''); el.style.setProperty('--c', KIND[k.type][2]); el.innerHTML = `<div><i class="rg"></i>${ico(KIND[k.type][1])}</div>`; $('marks').appendChild(el); marks.set(k.id, el); el._rg = el.querySelector('.rg'); }
    el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px)`; const r = k.left / k.dur, d = Math.round(r * 40); if (el._d !== d) { el._d = d; el._rg.style.setProperty('--p', (r * 360).toFixed(0) + 'deg'); el.classList.toggle('hot', r < .32); }
  }
  for (const [id, el] of marks) if (!seen.has(id)) { el.remove(); marks.delete(id); }
}
// ---------- 正在做事的人頭上：工具圖示＋進度圈
const ACT = { saw: 'saw', fill: 'spade', start: 'bulb', water: 'kettle', brew: 'noodle', board: 'hammer', bag: 'bag', refuel: 'fuel', feed: 'noodle', bandage: 'gauze', comfort: 'dino' }, wks = new Map();
export function works(players, team) {
  for (const p of players.values()) { let el = wks.get(p.id); const on = p.team === team && p.useProg > 0; if (!on) { if (el && el._on) { el._on = 0; el.style.display = 'none'; } continue; } if (!el) { el = document.createElement('div'); el.className = 'wk'; el.innerHTML = `<div><i class="rg"></i>${ico('hand')}</div>`; $('marks').appendChild(el); wks.set(p.id, el); el._rg = el.querySelector('.rg'); el._i = el.querySelector('.ic'); } if (!el._on) { el._on = 1; el.style.display = ''; } const [x, z] = V(p.x, p.z), s = screenOf([x, p.y + 2.3, z]); if (!s) continue; if (inUi(s[0], s[1] - 26, innerWidth, innerHeight) === 1) { el.style.display = 'none'; el._on = 0; continue; } setIc(el._i, ACT[p.useAct] || 'hand'); el._rg.style.setProperty('--p', (p.useProg * 360).toFixed(0) + 'deg'); el.style.transform = `translate(${s[0].toFixed(1)}px,${Math.max(58, s[1]).toFixed(1)}px)`; }
}
// ---------- 名牌
const tagEls = new Map();
export function buildTags(box, list) { $(box).innerHTML = ''; tagEls.clear(); for (const r of list) { const el = document.createElement('div'); el.className = 'tag px'; el.style.background = SLOT_CSS[r.slot]; el.innerHTML = '<i class="ic"></i><span></span>'; el._i = el.querySelector('i'); el._s = el.querySelector('span'); el._s.textContent = r.name; $(box).appendChild(el); tagEls.set(r.id, el); } }
export function moveTag(id, p, text, job) { const el = tagEls.get(id); if (!el) return; const s = p && screenOf(p); if (!s || (tks.size && inUi(s[0], s[1] - 8, innerWidth, innerHeight) === 1)) { el.style.display = 'none'; return; } el.style.display = ''; if (text != null) setTx(el._s, text); const t = job && (job[0] === 't' ? (S.tickets.flat().find(k => 't' + k.id === job) || {}).type : { w: 'pwin', b: 'pbag', k: 'pwater', f: 'fuel' }[job[0]]), ic = t ? KIND[t][1] : ''; if (el._j !== ic) { el._j = ic; el._i.style.display = ic ? '' : 'none'; if (ic) setIc(el._i, ic); } el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; }

// ---------- 颱風路徑圖
const TW = [[121.54, 25.3], [121.99, 25.01], [121.86, 24.6], [121.62, 23.98], [121.4, 23.1], [121.0, 22.6], [120.87, 21.92], [120.7, 21.95], [120.7, 22.35], [120.28, 22.6], [120.05, 23.07], [120.15, 23.7], [120.55, 24.4], [121.0, 24.99], [121.4, 25.17]], HOME = [120.42, 22.78];
const PATH = [[0, 124.1, 20.9], [150, 122.05, 22.05], [390, 120.55, 22.75], [420, 120.35, 22.85], [660, 118.95, 23.9], [900, 118.1, 25.2]];
let mapC = null, mapBg = null;
function pathAt(c) { let i = 0; while (i + 2 < PATH.length && c > PATH[i + 1][0]) i++; const a = PATH[i], b = PATH[i + 1], u = Math.min(1, (c - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
function drawMap(c, t) {
  const N = 60, s = 12.4, X = l => (l - 119.0) * s, Y = b => (25.75 - b) * s; if (!mapC) { mapC = $('map').getContext('2d'); $('map').width = $('map').height = N; mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = N; const g = mapBg.getContext('2d'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let inn = false; const px = x / s + 119.0, py = 25.75 - y / s; for (let i = 0, j = TW.length - 1; i < TW.length; j = i++) { const [xi, yi] = TW[i], [xj, yj] = TW[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inn = !inn; } const mt = inn && px > 120.75 && py > 22.5 && py < 24.7; g.fillStyle = inn ? ((x + y) % 2 ? (mt ? '#3f8a45' : '#69b45a') : (mt ? '#367c3e' : '#5fa951')) : ((x * 7 + y * 13) % 11 === 0 ? '#2d78b8' : '#266ba8'); g.fillRect(x, y, 1, 1); } }
  const g = mapC, [lo, la] = pathAt(c), cx = X(lo), cy = Y(la); g.drawImage(mapBg, 0, 0); g.fillStyle = 'rgba(255,255,255,.75)'; for (let k = 0; k < 900; k += 26) { const [a, b] = pathAt(k); if (k > c && (k / 26 | 0) % 2) g.fillRect(X(a) | 0, Y(b) | 0, 1, 1); }
  if (c > 640) { g.fillStyle = '#bfe3ff'; for (let k = 0; k < 6; k++) { const u = (t * .4 + k / 6) % 1, x = u * 24, y = 58 - u * 24 + (k % 3) * 6 - 6; g.fillRect(x | 0, y | 0, 3, 1); g.fillRect((x + 2) | 0, (y - 1) | 0, 1, 1); } }
  const R = 17.5; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x + .5 - cx, dy = y + .5 - cy, d = Math.hypot(dx, dy); if (d > R + .6) continue; if (d > R - .7) { g.fillStyle = '#ff5b45'; g.fillRect(x, y, 1, 1); } else if (d > 1.7) { const sp = Math.sin(Math.atan2(dy, dx) * 2 + Math.log(d) * 3.1 - t * -2.6); if (sp > .25 && d < R * .8 * (.55 + .45 * sp)) { g.fillStyle = d < 6 ? '#ffffff' : 'rgba(255,255,255,.8)'; g.fillRect(x, y, 1, 1); } else if ((x + y) % 2 === 0) { g.fillStyle = 'rgba(255,91,69,.3)'; g.fillRect(x, y, 1, 1); } } }
  const hx = X(HOME[0]) | 0, hy = Y(HOME[1]) | 0; g.fillStyle = '#fff'; g.fillRect(hx - 2, hy - 1, 5, 4); g.fillStyle = Math.sin(t * 5) > 0 ? '#ffd23c' : '#e0372a'; g.fillRect(hx - 1, hy - 2, 3, 1); g.fillRect(hx - 2, hy - 1, 5, 1); g.fillStyle = '#e0372a'; g.fillRect(hx, hy + 1, 1, 2);
}
// ---------- 兩家的耐久：小房子會越來越破
function drawHouse(cv, hp, col, out) {
  const g = cv.getContext('2d'), W = 30, H = 24; if (cv.width !== W) { cv.width = W; cv.height = H; } g.clearRect(0, 0, W, H); const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, d = 100 - hp;
  px(4, 11, 22, 11, '#3a1d14'); px(5, 11, 20, 10, '#f6e3bd'); px(5, 18, 20, 3, '#c4583c'); for (let k = 0; k < 7; k++) { px(2 + k * 1.5 | 0, 10 - k, 26 - (k * 1.5 | 0) * 2, 1, k === 0 ? '#3a1d14' : k % 2 ? col[0] : col[1]); } px(11, 3, 8, 1, '#fff2d6');
  px(12, 14, 6, 7, '#7c2f22'); px(13, 15, 4, 6, out ? '#1b2430' : '#ffd98a'); for (const x of [6, 20]) { px(x, 13, 4, 4, '#fff'); px(x + 1, 14, 2, 2, d > 45 && x === 6 ? '#1b2430' : '#8fd0e8'); }
  if (d > 20) { px(7, 7, 3, 2, '#5a2417'); px(8, 6, 2, 1, '#5a2417'); } if (d > 45) { px(5, 13, 6, 1, '#a8682e'); px(6, 16, 5, 1, '#a8682e'); px(19, 4, 2, 3, '#5a2417'); } if (d > 60) { for (const [x, y] of [[22, 11], [21, 12], [22, 13], [21, 14], [20, 15], [21, 16]]) px(x, y, 1, 1, '#3a1d14'); px(13, 7, 4, 2, '#5a2417'); } if (d > 78 || out) { px(0, 21, 30, 3, '#3b8fe0'); for (let x = 0; x < 30; x += 4) px(x, 20, 2, 1, '#cfeaff'); }
}
// ---------- 每格更新（節流）
let slow = 0, hint = 0, lastPh = '';
const NEWS = { storm1: ['暴風圈來了！', '強風從後面和左邊灌進來'], eye: ['颱風眼經過', '風停 30 秒，快出門補沙包'], storm2: ['風向反過來了！', '現在從前面和右邊打進來'], sw: ['西南氣流', '水越淹越高，房子一直掉血，撐下去'] };
// ---------- 開場說明：三張圖講完
let intro = false; export const introOpen = () => intro;
export function intro_(team, mate, force) { let seen = false; try { seen = localStorage.getItem('th_intro') === '2'; } catch (e) { /* 沒有儲存空間 */ } if (seen && !force) { if (team) setTimeout(() => news(team, `${mate}和你守這間家，跟著地上的箭頭走`), 900); return; } intro = true; const e = $('intro'); e.style.display = 'flex'; e.classList.add('on'); $('inGo').onclick = () => { intro = false; e.style.display = 'none'; try { localStorage.setItem('th_intro', '2'); } catch (x) { /* 同上 */ } if (team) news(team, `${mate}和你守這間家`); }; }
export { intro_ as intro };
export function updateHud(dt, t, me, wind, players, g) {
  hint -= dt; if (hint <= 0) {
    hint = .08; const busy = me.useProg > 0 || !!(me.task && me.task.need), a = busy ? null : g.act, n = g.next, s0 = g.steps[0], held = me.hold ? S.items.get(me.hold) : null, B = $('b_act');
    if (busy) { if (ACT[me.useAct]) setIc($('i_act'), ACT[me.useAct]); if (me.task && me.task.label) setTx($('h_act'), me.task.label); } else if (a) { setIc($('i_act'), a.ico); setTx($('h_act'), a.label); } else if (n && s0) { setIc($('i_act'), s0.ico); setTx($('h_act'), n.wait ? n.label : '去' + (s0.txt[0] === '去' ? s0.txt.slice(1) : s0.txt)); } else { setIc($('i_act'), 'hand'); setTx($('h_act'), '等一下'); }
    const m = busy ? 'busy' : a ? 'on' : 'way'; if (B._m !== m) { B._m = m; B.className = 'ab ' + m + (B.classList.contains('down') ? ' down' : ''); }
    if (m === 'way' && g.path.length > 1) { const p = g.path[1], [mx, mz] = V(me.x, me.z); B.style.setProperty('--a', Math.atan2(p[1] - mz, p[0] - mx).toFixed(2) + 'rad'); }
    const heavy = held && ITEM[held.type].heavy; $('b_drop').classList.toggle('no', !held || busy); const alt = busy ? null : g.alt; $('b_throw').classList.toggle('no', !held || busy || heavy || !!alt || !indoors(me.x, me.z)); $('b_alt').classList.toggle('no', !alt); $('b_alt').classList.toggle('up', !!held); if (alt) { setIc($('i_alt'), alt.ico); setTx($('h_alt'), alt.label); } if (held) setIc($('i_drop'), held.type); names(me, g); markers(me, g); jobBar(g, me);
  } else { names(me, g); markers(me, g); }
  $('r_act').style.setProperty('--p', ((me.useProg || 0) * 360).toFixed(0) + 'deg'); const st = me.stam ?? 100; $('r_dash').style.setProperty('--p', (st * 3.6).toFixed(0) + 'deg'); $('b_dash').classList.toggle('low', st < 25); works(players, me.team);
  slow -= dt; if (slow > 0) return; slow = .12; const ph = phaseAt(S.clock), mine = me.team; setTx($('clk'), clockText(S.clock)); setTx($('phn'), ph.name); setTx($('phs'), ph.sub); drawMap(S.clock, t); tickets(me, wind, players, g);
  if (ph.key !== lastPh) { if (lastPh && NEWS[ph.key]) news(...NEWS[ph.key]); lastPh = ph.key; }
  [mine, 1 - mine].forEach((tm, i) => { const H = S.houses[tm], hp = Math.max(0, Math.round(H.hp)), el = $(i ? 'hpB' : 'hpA'); if (el._hp !== hp || el._o !== H.out) { if (el._hp != null && hp < el._hp && !i) { $('hpBoxA').classList.remove('hit'); void $('hpBoxA').offsetWidth; $('hpBoxA').classList.add('hit'); } el._hp = hp; el._o = H.out; drawHouse(el, hp, tm ? ['#5b7fa6', '#4a6b8f'] : ['#d8502f', '#b83e22'], H.out); setTx($(i ? 'hnB' : 'hnA'), hp); $(i ? 'hbB' : 'hbA').style.transform = `scaleX(${hp / 100})`; $(i ? 'hbB' : 'hbA').style.background = hp > 55 ? '#4cc26a' : hp > 28 ? '#f2b32c' : '#ec4b36'; } });
}
let nT = 0; export function news(a, b) { $('nwA').textContent = a; $('nwB').textContent = b; const e = $('news'); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); clearTimeout(nT); nT = setTimeout(() => e.classList.remove('show'), 5200); }
let tT = 0; export function toast(m, bad) { const e = $('toast'); e.textContent = m; e.className = 'px show' + (bad ? ' bad' : ''); clearTimeout(tT); tT = setTimeout(() => { e.className = 'px'; }, 1900); }
export function showOver(me, names, mates, more) {
  const team = me.team, o = S.over, w = o.winner, win = w === team, lose = S.houses.map((H, i) => H.out ? i : -1).filter(i => i >= 0), at = lose.length ? S.houses[lose[0]].outAt ?? o.at : o.at, h = Math.floor(at / 60), m = Math.floor(at % 60), n = o.n || {};
  $('over').innerHTML = `<div class="paper"><div class="mast"><span>號外</span><b>颱風日報</b><em>${clockText(at)} 截稿</em></div><h1>${w < 0 ? '兩家同時棄守' : win ? '我們家守住了！' : '我們家先撐不住…'}</h1><p>${w < 0 ? '雙方同時倒下，平手收場。' : o.close ? `兩家撐了 ${h} 小時 ${m} 分同時倒下，${names[w]}多撐了一口氣，險勝！` : `${names[1 - w]}撐了 ${h} 小時 ${m} 分，${names[w]}撐得更久，贏了這場颱風。`}${more ? '<br>' + more : ''}</p><div class="ph">${mates.map(p => `<div>${ico('h' + p.slot)}<b>${esc(p === me ? '你' : p.name)}</b><span>做完 ${n[p.id] || 0} 件</span></div>`).join('')}${ico(win ? 'g' : 'k')}${ico('d')}</div><button class="btn red px" onclick="location.reload()">再來一場</button></div>`; $('over').style.display = 'flex';
}
