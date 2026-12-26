// 介面：狀況單、颱風路徑、房子耐久、按鈕、氣泡、快訊、結算
import { S, phaseAt, clockText, ticketView, useTarget, grabTarget, ITEM, famPose } from './sim.js';
import * as L from './layout.js'; import * as G from './gfx.js'; import { V, cam } from './scene.js';
const GEN = L.STATIONS.find(q => q.k === 'gen');
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IC = ['plank', 'board', 'bag', 'fuel', 'kettle', 'cup', 'noodle', 'kit', 'saw', 'hammer', 'spade', 'bulb', 'gauze', 'dino', 'hand', 'slip', 'arc', 'wave', 'win', 'g', 'k', 'd', 'h0', 'h1', 'h2', 'h3'];
export const icPos = n => { const i = Math.max(0, IC.indexOf(n)); return `${(i % 6) * 20}% ${Math.floor(i / 6) * 25}%`; };
export const ico = (n, c = '') => `<i class="ic ${c}" style="background-position:${icPos(n)}"></i>`;
export const SLOT_CSS = ['#d8382a', '#e9a81a', '#2f6fdc', '#2f9e4c'];
const setIc = (el, n) => { if (el._ic !== n) { el._ic = n; el.style.backgroundPosition = icPos(n); } }, setTx = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };

// ---------- 狀況單：用曬衣夾夾在鐵線上，跟著風晃
const KIND = { win: ['win', 'hammer', '#2f8f86'], door: ['wave', 'bag', '#2b74c4'], power: ['bulb', 'fuel', '#c98a12'], hunger: [null, 'noodle', '#d9682a'], hurt: [null, 'kit', '#cf3a36'], scared: [null, 'hand', '#8656b5'] };
const tks = new Map();
const results = new Map(); export const result = (id, ok) => { results.set(id, ok); };
function tickets(team, wind) {
  const l = ticketView(team).sort((a, b) => a.left - b.left).slice(0, 6), box = $('tickets'); for (const el of tks.values()) el._seen = 0;
  l.forEach((t, i) => { let el = tks.get(t.id); if (!el) { const [a, b, c] = KIND[t.type]; el = document.createElement('div'); el.className = 'tk in new'; el.style.setProperty('--c', c); el.style.setProperty('--dl', (-Math.random() * 3).toFixed(2) + 's'); el.innerHTML = `<div class="sw"><i class="pin"></i><div class="pp"><u><s></s></u><div class="hd${t.note ? ' n' : ''}">${ico(a || t.fam, 'a')}<i class="ar"></i>${ico(b, 'b')}${t.note ? `<em>${esc(t.note.replace(/[^0-9]/g, ''))}</em>` : ''}</div><b>${esc(t.title)}</b><small>${esc(t.fix)}</small></div></div>`; el._bar = el.querySelector('s'); box.appendChild(el); tks.set(t.id, el); setTimeout(() => el.classList.remove('in'), 500); setTimeout(() => el.classList.remove('new'), 6500); } el._seen = 1; el.style.order = i; const r = t.left / t.dur; el._bar.style.transform = `scaleX(${r.toFixed(3)})`; const hot = r < .32; if (el._hot !== hot) { el._hot = hot; el.classList.toggle('hot', hot); } });
  for (const [id, el] of tks) if (!el._seen) { tks.delete(id); const ok = results.get(id) !== 0; results.delete(id); el.classList.add(ok ? 'ok' : 'ng'); setTimeout(() => el.remove(), 900); }
  $('wire').style.opacity = l.length ? 1 : 0; const w = Math.min(1.4, .25 + wind); if (Math.abs((box._w || 0) - w) > .08) { box._w = w; box.style.setProperty('--w', (w * 5).toFixed(1) + 'deg'); }
}
// ---------- 場景裡的提示氣泡：狀況在哪裡發生
const marks = new Map(); export const safe = { l: 0, r: 0 };
export function screenOf(p) { const q = G.project(p), c = $('c'); return q ? [(q[0] * .5 + .5) * c.clientWidth, (.5 - q[1] * .5) * c.clientHeight] : null; }
function markers(team, t) {
  const l = ticketView(team), box = $('marks'), W = innerWidth, H = innerHeight, seen = new Set(), tw = Math.min(6, l.length) * 46.5 + 14, tc = (safe.l + 190 + W - safe.r - 214) / 2;
  for (const k of l) {
    let p; if (k.type === 'win') { const w = L.WINDOWS[k.wi % L.WINDOWS.length], q = L.windowPose(w); p = [q.x, L.FLOOR + (w.t === 'win' ? 1.5 : 1.75), q.z]; } else if (k.type === 'door') { p = [13.1, 1.1, 16.0]; } else if (k.type === 'power') p = [GEN.x, 1.5, GEN.z]; else { const f = famPose(team, k.fam), [x, z] = V(f.x, f.z); p = [x, L.FLOOR + (k.fam === 'd' ? 1.35 : k.fam === 'k' ? 1.75 : 2.05), z]; }
    const s = screenOf(p); if (!s) continue; seen.add(k.id); let el = marks.get(k.id); if (!el) { el = document.createElement('div'); el.className = 'mk' + (k.type === 'win' ? ' w' : ''); el.style.setProperty('--c', KIND[k.type][2]); el.innerHTML = `<div><i class="rg"></i>${ico(k.type === 'win' ? 'board' : KIND[k.type][1])}</div>`; box.appendChild(el); marks.set(k.id, el); el._rg = el.querySelector('.rg'); }
    const fc = cam.mode !== 'house', bx = W - safe.r - 118; let x = Math.max(30, Math.min(W - 30, s[0])), y = Math.max(fc ? (Math.abs(s[0] - W / 2) < W * .28 ? 132 : 158) : k.type === 'win' ? 24 : 64, Math.min(H - (fc ? 30 : 8), s[1]));
    const hid = y > H - 214 && x > bx, under = !fc && k.type === 'win' && y < 100 && Math.abs(x - tc) < tw; if (hid) x = bx; if (under) y = 104; el.classList.toggle('r', hid); el.classList.toggle('u', under);   // 被按鈕擋住就移到旁邊、被狀況單擋住就移到下面，用箭頭指回去
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const r = k.left / k.dur, d = Math.round(r * 40); if (el._d !== d) { el._d = d; el._rg.style.setProperty('--p', (r * 360).toFixed(0) + 'deg'); el.classList.toggle('hot', r < .32); }
  }
  for (const [id, el] of marks) if (!seen.has(id)) { el.remove(); marks.delete(id); } void t;
}
// ---------- 正在做事的人頭上：工具圖示＋進度圈
const ACT = { saw: 'saw', fill: 'spade', start: 'bulb', water: 'kettle', brew: 'noodle', board: 'hammer', bag: 'bag', refuel: 'fuel', feed: 'noodle', bandage: 'gauze', comfort: 'dino' }, wks = new Map();
export function works(players, team) {
  for (const p of players.values()) { let el = wks.get(p.id); const on = p.team === team && p.useProg > 0; if (!on) { if (el && el._on) { el._on = 0; el.style.display = 'none'; } continue; } if (!el) { el = document.createElement('div'); el.className = 'wk'; el.innerHTML = `<div><i class="rg"></i>${ico('hand')}</div>`; $('marks').appendChild(el); wks.set(p.id, el); el._rg = el.querySelector('.rg'); el._i = el.querySelector('.ic'); } if (!el._on) { el._on = 1; el.style.display = ''; } const [x, z] = V(p.x, p.z), s = screenOf([x, p.y + 2.3, z]); if (!s) continue; setIc(el._i, ACT[p.useAct] || 'hand'); el._rg.style.setProperty('--p', (p.useProg * 360).toFixed(0) + 'deg'); el.style.transform = `translate(${s[0].toFixed(1)}px,${Math.max(58, s[1]).toFixed(1)}px)`; }
}
// ---------- 名牌
const tagEls = new Map();
export function buildTags(box, list) { $(box).innerHTML = ''; tagEls.clear(); for (const r of list) { const el = document.createElement('div'); el.className = 'tag px'; el.style.background = SLOT_CSS[r.slot]; el.textContent = r.name; $(box).appendChild(el); tagEls.set(r.id, el); } }
export function moveTag(id, p, text) { const el = tagEls.get(id); if (!el) return; const s = p && screenOf(p); if (!s) { el.style.display = 'none'; return; } el.style.display = ''; if (text != null) setTx(el, text); el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; }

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
let slow = 0, hint = 0, lastPh = '', kettle = '';
const NEWS = { storm1: ['暴風圈來了！', '強風從後面和左邊灌進來，窗戶要顧好'], eye: ['颱風眼經過', '風停了，只有 30 秒，快出門補沙包'], storm2: ['風向反過來了！', '後半暴風圈從前面和右邊打進來'], sw: ['西南氣流', '颱風走了，水還在漲，撐得越久越好'] };
export const target = { grab: null, use: null };
export function updateHud(dt, t, me, wind, players) {
  hint -= dt; if (hint <= 0) {
    hint = .1; const u = target.use = useTarget(me), g = target.grab = me.useHeld ? null : grabTarget(me), held = me.hold ? S.items.get(me.hold) : null; if (u) u.wy0 = u.act === 'fill' ? .1 : u.act === 'start' || u.act === 'refuel' ? .55 : u.act === 'bag' ? -.2 : .78;
    setIc($('i_use'), u ? ACT[u.act] : 'hand'); setTx($('h_use'), u ? u.label : '使用'); $('b_use').classList.toggle('on', !!u);
    setIc($('i_grab'), held ? held.type : g ? (g.it ? g.it.type : g.st ? g.st.gives || 'hand' : 'hand') : 'hand'); setTx($('h_grab'), g ? g.label : '拿／放'); $('b_grab').classList.toggle('on', !!g); $('n_grab').textContent = g && g.left != null ? g.left : ''; const th = held && !ITEM[held.type].heavy; $('b_throw').classList.toggle('on', !!th);
    const k = held && held.type === 'kettle' ? `水 ${held.water}/3${held.water && held.heat >= 1 ? '・滾了' : held.water ? '・還沒滾' : ''}` : ''; if (k !== kettle) { kettle = k; $('hold').textContent = k; $('hold').style.display = k ? '' : 'none'; }
  }
  $('r_use').style.setProperty('--p', ((me.useProg || 0) * 360).toFixed(0) + 'deg'); const st = me.stam ?? 100; $('r_dash').style.setProperty('--p', (st * 3.6).toFixed(0) + 'deg'); $('b_dash').classList.toggle('low', st < 25); markers(me.team, t); works(players, me.team);
  slow -= dt; if (slow > 0) return; slow = .12; const ph = phaseAt(S.clock), mine = me.team; setTx($('clk'), clockText(S.clock)); setTx($('phn'), ph.name); setTx($('phs'), ph.sub); drawMap(S.clock, t); tickets(mine, wind);
  if (ph.key !== lastPh) { if (lastPh && NEWS[ph.key]) news(...NEWS[ph.key]); lastPh = ph.key; }
  [mine, 1 - mine].forEach((tm, i) => { const H = S.houses[tm], hp = Math.max(0, Math.round(H.hp)), el = $(i ? 'hpB' : 'hpA'); if (el._hp !== hp || el._o !== H.out) { if (el._hp != null && hp < el._hp && !i) { $('hpBoxA').classList.remove('hit'); void $('hpBoxA').offsetWidth; $('hpBoxA').classList.add('hit'); } el._hp = hp; el._o = H.out; drawHouse(el, hp, tm ? ['#5b7fa6', '#4a6b8f'] : ['#d8502f', '#b83e22'], H.out); setTx($(i ? 'hnB' : 'hnA'), hp); $(i ? 'hbB' : 'hbA').style.transform = `scaleX(${hp / 100})`; $(i ? 'hbB' : 'hbA').style.background = hp > 55 ? '#4cc26a' : hp > 28 ? '#f2b32c' : '#ec4b36'; } });
}
let nT = 0; export function news(a, b) { $('nwA').textContent = a; $('nwB').textContent = b; const e = $('news'); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); clearTimeout(nT); nT = setTimeout(() => e.classList.remove('show'), 5200); }
let tT = 0; export function toast(m, bad) { const e = $('toast'); e.textContent = m; e.className = 'px show' + (bad ? ' bad' : ''); clearTimeout(tT); tT = setTimeout(() => { e.className = 'px'; }, 1900); }
export function showOver(team, names) {
  const o = S.over, w = o.winner, win = w === team, lose = S.houses.map((H, i) => H.out ? i : -1).filter(i => i >= 0), at = lose.length ? S.houses[lose[0]].outAt ?? o.at : o.at, h = Math.floor(at / 60), m = Math.floor(at % 60);
  $('over').innerHTML = `<div class="paper"><div class="mast"><span>號外</span><b>颱風日報</b><em>${clockText(at)} 截稿</em></div><h1>${w < 0 ? '兩家同時棄守' : win ? '我們家守住了！' : '我們家先撐不住…'}</h1><p>${w < 0 ? '雙方同時倒下，平手收場。' : `${names[1 - w]}撐了 ${h} 小時 ${m} 分，${names[w]}撐得更久，贏了這場颱風。`}</p><div class="ph">${ico(win ? 'g' : 'k')}${ico('h' + (team * 2))}${ico('h' + (team * 2 + 1))}${ico('d')}</div><button class="btn red px" onclick="location.reload()">再來一場</button></div>`; $('over').style.display = 'flex';
}
