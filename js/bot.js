// AI 隊友和對手：自己看狀況單、挑事情做、走過去做完
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as Sim from './sim.js'; import * as Plan from './plan.js'; import * as Body from './body.js';
const { S } = Sim, R = Math.random;
// lv：1 = 隊友，數字越小反應越慢
export const brain = (lv = 1) => ({ lv, seen: new Map(), think: 1 + R() * 1.5, plan: 0, job: null, path: null, tx: 0, tz: 0, pt: 0, stuck: 0 });
export function tick(p, dt, players, ev) {
  const b = p.bot || (p.bot = brain()), still = () => Body.move(p, 0, 0, false, dt, false, players); if (p.use) { p.mv = 0; Body.turnTo(p, p.use.fx, p.use.fz, dt); return; }
  for (const k of S.tickets[p.team]) if (!b.seen.has(k.id)) b.seen.set(k.id, S.time + (1 + R() * 1.6) / b.lv);
  b.think -= dt; b.plan -= dt; if (b.think > 0) { still(); return; }
  if (b.plan <= 0 || !b.job) {
    b.plan = .5; const others = []; for (const q of players.values()) if (q !== p && q.team === p.team && q.job) others.push(q.job); const j = Plan.choose(p, others, { cur: b.job && b.job.key, known: id => S.time >= b.seen.get(id) });
    if (j && b.job && j.key !== b.job.key) { b.think = (.25 + R() * .4) / b.lv; b.path = null; } b.job = j; p.job = j ? j.key : null; if (b.think > 0) return;
  }
  const j = b.job, st = j && Plan.steps(j, p), s = st && st[0], r = s && Sim.resolve(p, s.q); if (!r) { b.job = null; if (!j) rest(p, b, dt, players); else { still(); b.think = .3; } return; }
  const [sx, sz] = r.stand, d = Math.hypot(sx - p.x, sz - p.z);
  if (d < 1.3) b.hang = (b.hang || 0) + dt; else b.hang = 0;                                     // 被擠得站不到定位：夠近就直接做
  if (d < .14 || (b.hang > 1.3 && !r.wait)) { p.mv = 0; Body.turnTo(p, r.fx, r.fz, dt, 12); if (r.wait) { b.plan = Math.min(b.plan, .3); return; } if (Math.abs(Math.atan2(Math.sin(Math.atan2(r.fx - p.x, r.fz - p.z) - p.yaw), Math.cos(Math.atan2(r.fx - p.x, r.fz - p.z) - p.yaw))) > .5) return; Sim.perform(p, s.q); b.hang = 0; b.path = null; b.plan = .05; b.think = p.use ? 0 : (.2 + R() * .35) / b.lv; return; }
  walk(p, b, sx, sz, dt, players, j.left != null && j.left - j.cost < 12 || d > 7, d);
}
function walk(p, b, sx, sz, dt, players, hurry, d) {
  const s = p.team ? -1 : 1; b.pt -= dt; if (!b.path || Math.hypot(b.tx - sx, b.tz - sz) > .25 || b.pt <= 0) { const [a, c] = L.toLocal(p.team, p.x, p.z), e = L.toLocal(p.team, sx, sz); b.path = Gd.path(a, c, e[0], e[1], Body.crowd(p, players)) || []; if (b.path.length) { b.path.shift(); b.path[Math.max(0, b.path.length - 1)] = e; } else b.path = [e]; b.tx = sx; b.tz = sz; b.pt = 1.6; }
  const [a, c] = L.toLocal(p.team, p.x, p.z); while (b.path.length > 1 && Math.hypot(b.path[0][0] - a, b.path[0][1] - c) < .28) b.path.shift(); let dx = b.path[0][0] - a, dz = b.path[0][1] - c; const l = Math.hypot(dx, dz) || 1, k = b.path.length === 1 ? Math.min(1, l / (Body.WALK * dt)) : 1; dx /= l; dz /= l;
  if (b.side > 0) { b.side -= dt; const q = b.sg; [dx, dz] = [dx * .35 - dz * q, dz * .35 + dx * q]; }                                      // 被人擋住就往旁邊繞
  const ox = p.x, oz = p.z, run = hurry && b.lv > .75 && p.stam > 25 && d > 2; Body.move(p, dx * s * k * (.78 + .2 * Math.min(1, b.lv)), dz * s * k * (.78 + .2 * Math.min(1, b.lv)), false, dt, run, players);
  if (Math.hypot(p.x - ox, p.z - oz) < 1.1 * dt && l > .2) { b.stuck += dt; if (b.stuck > .35) { b.stuck = 0; b.side = .35; b.sg = R() < .5 ? 1 : -1; b.path = null; } } else b.stuck = Math.max(0, b.stuck - dt * 2);
}
function rest(p, b, dt, players) {                                    // 沒事做：在客廳附近待命
  b.idle = (b.idle || 0) - dt; if (b.idle < 0) { b.idle = 2.5 + R() * 3; const w = L.WANDER[Math.floor(R() * 5)]; b.go = L.toWorld(p.team, ...w); } const g = b.go; if (!g || Math.hypot(g[0] - p.x, g[1] - p.z) < .3) { Body.move(p, 0, 0, false, dt, false, players); return; } walk(p, b, g[0], g[1], dt, players, false, 0);
}
