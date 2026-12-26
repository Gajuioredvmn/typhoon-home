// 穿模檢查：把每個動作的模型擺出來，逐顆方塊檢查有沒有插進不該插進的地方。node tools/clip.mjs
import { MODELS } from './models.mjs'; import { paintOf } from './vox.mjs'; import * as G from '../js/gfx.js'; import * as Ac from '../js/actors.js';
const A = { models: {} }; for (const [n, m] of Object.entries(MODELS)) A.models[n] = { s: m.s, o: m.o, h: m.v.ny * m.s, q: [0, 1], g: [0, 0] }; G.useAssets(A);
// 每個模型的表面方塊（只取外殼）
const shell = {}; const shellOf = n => { if (shell[n]) return shell[n]; const v = MODELS[n].v, r = []; for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) for (let x = 0; x < v.nx; x++) { const c = v.get(x, y, z); if (!c || paintOf(c).glass) continue; if (v.get(x + 1, y, z) && v.get(x - 1, y, z) && v.get(x, y + 1, z) && v.get(x, y - 1, z) && v.get(x, y, z + 1) && v.get(x, y, z - 1)) continue; r.push([x + .5, y + .5, z + .5]); } return shell[n] = r; };
const inv = m => { const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), r = [(e * i - f * h) / D, (c * h - b * i) / D, (b * f - c * e) / D, 0, (f * g - d * i) / D, (a * i - c * g) / D, (c * d - a * f) / D, 0, (d * h - e * g) / D, (b * g - a * h) / D, (a * e - b * d) / D, 0]; for (let k = 0; k < 3; k++) r[k * 4 + 3] = -(r[k * 4] * m[3] + r[k * 4 + 1] * m[7] + r[k * 4 + 2] * m[11]); return r; };
const kind = n => /^head/.test(n) || /Head$/.test(n) ? 'head' : /^torso|Torso$|^dogBody/.test(n) ? 'torso' : /^arm|Arm$/.test(n) ? 'arm' : /^leg$|Leg$/.test(n) ? 'leg' : /^f[A-Z]|Face$|Blink$/.test(n) ? 'face' : 'thing';
const deep = (v, x, y, z) => { for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (!v.get(x + a, y + b, z + c)) return false; return true; };
export function check(draw, label, out) {
  G.begin(); draw(); const L = []; for (const [n, l] of G.drawn()) for (const m of l) L.push({ n, k: kind(n), m }); let bad = 0;
  for (const a of L) for (const b of L) {
    if (a === b || a.n === 'cube' || b.n === 'cube' || a.k === 'face' || b.k === 'face') continue; const p = a.k + '-' + b.k; if (/Tail/.test(a.n + b.n)) continue; if (['head-torso', 'torso-head', 'leg-leg', 'torso-arm', 'torso-leg', 'head-arm'].includes(p)) continue; const v = MODELS[b.n].v, iv = inv(b.m); let n = 0, dp = 0;
    for (const q of shellOf(a.n)) { if (a.k === 'arm' && b.k === 'torso' && q[1] > 6.5) continue; if (a.k === 'arm' && b.k === 'head' && q[1] > 9) continue; if (a.k === 'leg' && b.k === 'torso' && q[1] > 5) continue; const w = [0, 1, 2].map(i => a.m[i * 4] * q[0] + a.m[i * 4 + 1] * q[1] + a.m[i * 4 + 2] * q[2] + a.m[i * 4 + 3]), u = [0, 1, 2].map(i => Math.floor(iv[i * 4] * w[0] + iv[i * 4 + 1] * w[1] + iv[i * 4 + 2] * w[2] + iv[i * 4 + 3])); const c = v.get(...u); if (!c || paintOf(c).glass) continue; n++; if (deep(v, ...u)) dp++; }
    const lim = p === 'arm-thing' || p === 'thing-arm' ? 9e9 : p === 'arm-torso' ? 14 : p === 'leg-torso' ? 6 : 3; if (n > lim) { bad++; out.push([label, `${a.n} 插進 ${b.n}`, n, dp]); }
  } return bad;
}
if (process.argv[1].endsWith('clip.mjs')) {
  const out = [], hold = { board: 'board', water: 'kettle', brew: 'cup', bag: 'bag', refuel: 'fuel', feed: 'noodle', bandage: 'kit' }; let n = 0;
  for (let k = 0; k < 4; k++) {
    for (const act of ['saw', 'board', 'fill', 'start', 'water', 'brew', 'bag', 'refuel', 'feed', 'bandage', 'comfort', 'wave', 'cheer', 'sad']) for (let i = 0; i < 12; i++) { n++; check(() => Ac.hero({ k, x: 0, y: 0, z: 0, yaw: 0, t: i * .137, sp: 0, ph: 0, seed: 0, act, hold: hold[act] || null, dist: .85, wy: act === 'fill' ? .3 : .7, at: i / 11 }), `${act} 角色${k}`, out); }
    for (const h of [null, ...Object.keys(Ac.HOLD)]) for (const sp of [0, 4.2, 6.8]) for (let i = 0; i < 8; i++) { n++; check(() => Ac.hero({ k, x: 0, y: 0, z: 0, yaw: 0, t: i * .3, sp, ph: i * .785, seed: 0, hold: h }), `${h || '空手'} 速度${sp} 角色${k}`, out); }
  }
  for (const f of ['granny', 'kid', 'dog']) for (const o of [{}, { scared: 1 }, { happy: 1 }]) for (let i = 0; i < 10; i++) { n++; check(() => Ac[f]({ x: 0, y: 0, z: 0, yaw: 0, t: i * .21, sp: i % 2 ? 1.5 : 0, ph: i * .7, ...o }), `${f} ${JSON.stringify(o)}`, out); }
  const g = new Map(); for (const [l, w, c, d] of out) { const k = l.replace(/ 角色\d/, '') + '｜' + w.replace(/(head|torso|arm)\d/g, '$1'), e = g.get(k) || [0, 0, 0]; e[0]++; e[1] = Math.max(e[1], c); e[2] = Math.max(e[2], d); g.set(k, e); }
  console.log(`檢查 ${n} 個姿勢，有問題的組合 ${g.size} 種`); for (const [k, e] of [...g].sort((a, b) => b[1][1] - a[1][1])) console.log(k, `次數 ${e[0]}，最多 ${e[1]} 顆，深入 ${e[2]} 顆`);
}
