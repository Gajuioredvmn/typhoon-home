// 指引玩家：現在做哪件事、下一步去哪裡、大按鈕按下去會做什麼
import * as L from './layout.js'; import * as Gd from './ground.js'; import * as Sim from './sim.js'; import * as Plan from './plan.js'; import * as Body from './body.js';
const { S } = Sim;
// job 現在的工作；steps 剩下的步驟；full 從頭到尾的步驟；done 做完幾步；next 下一步；near 走到了沒；act 大按鈕按下去會做的事；alt 旁邊順手能做的別件事（小按鈕）；path 地上箭頭的路線（自己家的座標）；pin 玩家自己點的狀況單
export const G = { job: null, steps: [], full: [], done: 0, next: null, near: false, act: null, alt: null, path: [], len: 0, pin: null, t: 0, pt: 0, key: '' };
export const reset = () => Object.assign(G, { job: null, steps: [], full: [], done: 0, next: null, near: false, act: null, alt: null, path: [], len: 0, pin: null, t: 0, pt: 0, key: '' });
const same = (a, b) => a && b && a.txt === b.txt;
export function update(dt, me, players) {
  G.t -= dt; G.pt -= dt; if (G.t > 0) return; G.t = .1; if (S.over || S.houses[me.team].out) { reset(); return; }
  const others = []; for (const q of players.values()) if (q !== me && q.team === me.team && q.job) others.push(q.job); if (G.pin && !S.tickets[me.team].some(k => k.id === G.pin)) G.pin = null;
  const j = Plan.choose(me, others, { cur: G.job && G.job.key, stick: 3.4, pin: G.pin });
  if (!j) { G.job = G.next = null; G.steps = G.full = G.path = []; me.job = null; G.act = me.use || me.useProg ? null : Sim.around(me); G.alt = null; G.near = false; return; }
  const st = j.steps, fresh = !G.job || G.job.key !== j.key; G.job = j; me.job = j.key; G.steps = st;
  // 步驟列：做完的打勾留著；步驟變多（例如水壺空了）就重新排
  if (fresh || st.length > G.full.length || !same(st[st.length - 1], G.full[G.full.length - 1])) G.full = st.slice(); else if (G.full[G.full.length - st.length] && !same(G.full[G.full.length - st.length], st[0])) G.full = G.full.slice(0, G.full.length - st.length).concat(st); G.done = G.full.length - st.length;
  const r = Sim.resolve(me, st[0].q); G.next = r; const ok = Sim.inReach(me, r); G.near = ok; G.act = me.useProg || !ok || r.wait ? null : r;
  // 旁邊剛好還有別的事能做：放在小按鈕，大按鈕永遠只做指引說的那件，才不會搞混
  const x = me.useProg ? null : Sim.around(me), eq = x && r && (x.a === r.a && x.wi === r.wi && x.fam === r.fam && x.k === r.k || x.ico === r.ico && /pick|take/.test(x.a) && /pick|take/.test(r.a)); if (eq && !r.wait && !G.act) G.act = x; G.alt = eq ? null : x;
  if (!r) { G.path = []; return; }
  // 地上的箭頭
  const [ax, az] = L.toLocal(me.team, me.x, me.z), [bx, bz] = L.toLocal(me.team, ...r.stand), k = j.key + st[0].txt; if (G.pt <= 0 || k !== G.key) { G.key = k; G.pt = .35; const q = Gd.path(ax, az, bx, bz, Body.crowd(me, players)) || []; if (q.length) { q[0] = [ax, az]; if (q.length > 1) q[q.length - 1] = [bx, bz]; else q.push([bx, bz]); } G.path = q; } else if (G.path.length) G.path[0] = [ax, az];
  G.len = 0; for (let i = 1; i < G.path.length; i++) G.len += Math.hypot(G.path[i][0] - G.path[i - 1][0], G.path[i][1] - G.path[i - 1][1]);
}
// 沿著路線每隔一段放一個箭頭：[x, z, 方向, 離人多遠]
export function arrows(t, gap = 1.0) {
  const o = [], p = G.path; if (p.length < 2 || G.len < 1.3) return o; let d = 1.0 + (t * 1.4 % 1) * gap, acc = 0;
  for (let i = 1; i < p.length && o.length < 26; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dz); if (l < .001) continue; while (d <= acc + l && o.length < 26) { const u = (d - acc) / l; if (G.len - d > .55) o.push([p[i - 1][0] + dx * u, p[i - 1][1] + dz * u, Math.atan2(dx, dz), d]); d += gap; } acc += l; } return o;
}
export const pinTicket = id => { G.pin = G.pin === id ? null : id; G.t = 0; };
