// 身體：走路、跑步、衝刺、不和別人疊在一起（不碰畫面，電腦上也能單獨測）
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as Sim from './sim.js';
export const WALK = 4.2, RUN = 6.8, DASH = 10;
export const spawn = q => { const [x, z] = L.toWorld(q.team, ...L.SPAWN[q.slot % 2]), yaw = q.team ? Math.PI : 0; return { id: q.id, x, y: L.FLOOR, z, yaw, tx: x, ty: L.FLOOR, tz: z, tyaw: yaw, mv: 0, slot: q.slot, team: q.team, name: q.name, ai: q.ai, dashT: 0, dashCd: 0, stam: 100, hold: null, useHeld: false, use: null, useProg: 0, useAct: '', goal: null }; };
function bump(p, x, z, players) {
  for (const q of players.values()) { if (q === p) continue; const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = .78; if (d < m) { const k = d > .01 ? (m - d) / d : 0; x += dx * k + (d > .01 ? -dz * .12 : m); z += dz * k + (d > .01 ? dx * .12 : 0); } }
  for (const f of Sim.FAMILY) { const q = Sim.famPose(p.team, f.key), dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = .32 + Sim.famR[f.key]; if (d < m && d > .01) { x += dx * (m - d) / d - dz * .1; z += dz * (m - d) / d + dx * .1; } } return [x, z];   // 家人會讓路，真的擠在一起才擋住
}
export const bagTop = (t, x, z) => { const n = Sim.S.houses[t].bags; if (!n) return 0; const [a, c] = L.toLocal(t, x, z); return Math.abs(c - 16) < .42 && Math.abs(a - 13.1) < .4 + .31 * Math.min(3, n) ? (n > 3 ? .62 : .31) : 0; };
export function move(p, jx, jz, dash, dt, run, players, onDash, boost = 1) {
  p.dashCd = Math.max(0, p.dashCd - dt); const it = p.hold ? Sim.S.items.get(p.hold) : null, heavy = it && Sim.ITEM[it.type].heavy; if (dash && !heavy && p.dashCd <= 0 && p.stam >= 10) { p.dashT = .22; p.dashCd = .55; p.stam -= 10; if (onDash) onDash(p); }
  const mag = Math.min(1, Math.hypot(jx, jz)), going = run && !heavy && mag > .3 && p.stam > 0; let sp = (going ? RUN : WALK * boost) * mag * (heavy ? .72 : 1); if (p.dashT > 0) { p.dashT -= dt; sp = DASH; if (mag < .1) { jx = Math.sin(p.yaw); jz = Math.cos(p.yaw); } }
  if (going) { p.stam = Math.max(0, p.stam - 14 * dt); p.restT = 0; } else { p.restT = (p.restT || 0) + dt; if (p.restT > .8) p.stam = Math.min(100, p.stam + (heavy ? 4 : 18) * dt); } if (heavy && mag > .3) p.stam = Math.max(0, p.stam - 3 * dt);
  const n = Math.hypot(jx, jz) || 1; if (mag > .15 || p.dashT > 0) { const w = Math.atan2(jx, jz), d = Math.atan2(Math.sin(w - p.yaw), Math.cos(w - p.yaw)); p.yaw += d * Math.min(1, dt * 18); }
  const k = Math.max(1, Math.ceil(sp * dt / .08)); let x = p.x, z = p.z; for (let i = 0; i < k; i++) { x += jx / n * sp * dt / k; z += jz / n * sp * dt / k;[x, z] = bump(p, x, z, players);[x, z] = Gd.settle(x, z, it ? p.yaw : null); }
  p.mv = Math.min(12, Math.hypot(x - p.x, z - p.z) / Math.max(dt, .001)); p.x = x; p.z = z; const g = Math.max(Gd.groundAt(x, z), bagTop(p.team, x, z)); p.y += (g - p.y) * Math.min(1, dt * 16); if (Math.abs(g - p.y) < .004) p.y = g;
}
export const turnTo = (p, x, z, dt, k = 16) => { const w = Math.atan2(x - p.x, z - p.z); p.yaw += Math.atan2(Math.sin(w - p.yaw), Math.cos(w - p.yaw)) * Math.min(1, dt * k); };
// 走到工作的位置再面向它；到了回傳 true。k：{ x, z 站的位置, fx, fz 面向, near 離多近就算到 }
export function goStand(p, k, dt, players) {
  const d = Math.hypot(k.x - p.x, k.z - p.z), ok = k.near || .07; k.t = (k.t || 0) + dt; if (d <= ok || k.t > 1.7) { p.mv = 0; turnTo(p, k.fx, k.fz, dt, 20); return true; }
  if (!k.path) { const a = L.toLocal(p.team, p.x, p.z), b = L.toLocal(p.team, k.x, k.z); k.path = Gd.path(a[0], a[1], b[0], b[1], crowd(p, players)) || []; k.path.shift(); if (k.path.length) k.path[k.path.length - 1] = b; else k.path = [b]; }
  let [wx, wz] = L.toWorld(p.team, ...k.path[0]); while (k.path.length > 1 && Math.hypot(wx - p.x, wz - p.z) < .2) { k.path.shift();[wx, wz] = L.toWorld(p.team, ...k.path[0]); }
  const dx = wx - p.x, dz = wz - p.z, l = Math.hypot(dx, dz) || 1, v = k.path.length > 1 ? 1 : Math.min(1, l / (WALK * 1.25 * Math.max(dt, .001))); move(p, dx / l * v, dz / l * v, false, dt, false, players, null, 1.25); return false;
}
// 找路時要繞開的家人和隊友（自己家的座標）
export const crowd = (p, players) => { const o = Sim.FAMILY.map(f => { const q = Sim.famPose(p.team, f.key); return [...L.toLocal(p.team, q.x, q.z), .5 + Sim.famR[f.key]]; }); if (players) for (const q of players.values()) if (q !== p && q.team === p.team && (q.mv || 0) < 1 && (q.useProg > 0 || q.use || !q.ai)) o.push([...L.toLocal(p.team, q.x, q.z), .86]); return o; };
