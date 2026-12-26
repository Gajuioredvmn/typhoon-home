// 小特效：灰塵、水花、火花、木屑、沙、蒸氣、愛心、碎玻璃、被風吹著跑的樹葉
import { put } from './gfx.js';
import { mul, T, S3, RX, RY, RZ, mm } from './actors.js';
const P = [], MAX = 420, R = Math.random, r2 = a => (R() - .5) * 2 * a;
export let shake = 0; export const addShake = v => { shake = Math.min(1, Math.max(shake, v)); };
function add(o) { if (P.length >= MAX) P.shift(); P.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: .6, s: .07, c: [1, 1, 1], g: 0, e: 0, grow: 0, drag: 0, spin: 0, a: R() * 6, b: R() * 6, m: 'cube', fl: 0, ...o }); }
export const clearFx = () => { P.length = 0; };
export function dust(x, y, z, n = 2, c = [.62, .55, .44]) { for (let i = 0; i < n; i++) add({ x: x + r2(.12), y: y + .05, z: z + r2(.12), vx: r2(.5), vy: .5 + R() * .5, vz: r2(.5), life: .34 + R() * .2, s: .07 + R() * .06, c, drag: 3, grow: .1 }); }
export function drops(x, y, z, n = 5) { for (let i = 0; i < n; i++) add({ x, y: y + .03, z, vx: r2(1.5), vy: 1.4 + R() * 1.4, vz: r2(1.5), life: .4, s: .04 + R() * .03, c: [.62, .76, .86], g: 9 }); }
export function sparks(x, y, z, n = 6, c = [1, .78, .3]) { for (let i = 0; i < n; i++) add({ x, y, z, vx: r2(2.6), vy: 1 + R() * 2.2, vz: r2(2.6), life: .25 + R() * .2, s: .035 + R() * .025, c, e: .4, g: 9 }); }
export function chips(x, y, z, n = 3, c = [.86, .66, .38]) { for (let i = 0; i < n; i++) add({ x: x + r2(.1), y, z: z + r2(.1), vx: r2(1.1), vy: .8 + R() * 1.3, vz: r2(1.1), life: .45 + R() * .25, s: .035 + R() * .03, c, g: 9, spin: 9 }); }
export function puff(x, y, z, c = [.95, .96, .97], s = .1, v = .6) { add({ x: x + r2(.05), y, z: z + r2(.05), vx: r2(.12), vy: v, vz: r2(.12), life: .9 + R() * .5, s, c, grow: .12, drag: .4 }); }
const HEART = [[-1, 1], [1, 1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, -1], [0, -1], [1, -1], [0, -2]];
export function heart(x, y, z) { add({ x: x + r2(.35), y, z: z + r2(.12), vy: .75 + R() * .3, vx: r2(.2), life: 1.25, s: .055, c: [1, .24, .34], e: .22, m: 'heart', b: R() * 6 }); }
export function burst(x, y, z, n = 14) { const cs = [[1, .82, .22], [1, .42, .28], [.32, .8, .5], [.35, .64, 1], [1, 1, 1]]; for (let i = 0; i < n; i++) add({ x, y, z, vx: r2(2.6), vy: 2.2 + R() * 2.4, vz: r2(2.6), life: .7 + R() * .35, s: .05 + R() * .04, c: cs[i % 5], g: 8, spin: 10, e: .15 }); }
export function glassBreak(x, y, z, nx, nz) { for (let i = 0; i < 34; i++) add({ m: 'shard', x: x + r2(.9) * Math.abs(nz), y: y + r2(.45), z: z + r2(.9) * Math.abs(nx), vx: nx * (1.5 + R() * 3.4) + r2(1.2), vy: R() * 2.6, vz: nz * (1.5 + R() * 3.4) + r2(1.2), life: 1.1 + R() * .5, s: .8 + R() * 1.4, c: [1, 1, 1], g: 9, spin: 12, fl: 1, e: .1 }); }
export function step(dt, floorAt) {
  shake = Math.max(0, shake - dt * 2.2);
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; } p.vy -= p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.g) { const f = (p.fl || p.g) && floorAt ? floorAt(p.x, p.z) : 0; if (p.y < f + .02 && p.vy < 0) { p.y = f + .02; p.vy *= -.3; p.vx *= .5; p.vz *= .5; p.spin *= .3; } } p.a += p.spin * dt; }
}
export function draw(t) {
  for (const p of P) { const k = p.t / p.life, f = k > .7 ? 1 - (k - .7) / .3 : 1, s = (p.s + p.grow * k) * f; if (p.m === 'heart') { for (const [x, y] of HEART) put('cube', mul(T(p.x + x * p.s * f + Math.sin(p.t * 5 + p.b) * .06, p.y + y * p.s * f, p.z), S3(p.s * f, p.s * f, p.s * f)), { t: p.c, e: p.e }); } else put(p.m, mm(T(p.x, p.y, p.z), RY(p.a), RX(p.spin ? p.a * .7 : 0), S3(s, s, s)), { t: p.c, e: p.e }); } void t;
}
// ---------- 風裡的雜物：沿著風向橫掃過院子
const D = [], KIND = ['fLeaf', 'fLeaf2', 'fLeaf', 'fPaper', 'fLeaf2', 'fBag', 'fTwig', 'fLeaf', 'fTile'];
export function debris(dt, wind, dir, strength, lanes) {
  const want = Math.round(strength * 22); while (D.length < want) D.push({ dead: 1 }); if (D.length > want) D.length = Math.max(want, D.length - 1);
  for (const d of D) {
    if (d.dead) { const L = lanes[Math.floor(R() * lanes.length)]; Object.assign(d, { dead: 0, m: KIND[Math.floor(R() * (strength > .8 ? 9 : 5))], L, u: -R() * .6, y: .2 + R() * 2.2, w: L.w[0] + R() * (L.w[1] - L.w[0]), sp: (3 + R() * 5) * (.35 + strength), ph: R() * 9, sc: 1 + R() * .7 }); }
    const L = d.L, sgn = L.ax === 'x' ? Math.sign(dir[0]) || 1 : Math.sign(dir[1]) || 1; d.u += d.sp * dt / (L.r[1] - L.r[0]); if (d.u > 1) { d.dead = 1; continue; } if (d.u < 0) continue; d.ph += dt * d.sp * .8; const a = sgn > 0 ? L.r[0] + (L.r[1] - L.r[0]) * d.u : L.r[1] - (L.r[1] - L.r[0]) * d.u, w = d.w + Math.sin(d.ph * .7) * .3, y = Math.max(.08, d.y + Math.sin(d.ph) * .45), x = L.ax === 'x' ? a : w, z = L.ax === 'x' ? w : a;
    put(d.m, mm(T(x, y, z), RY(d.ph * .9), RX(d.ph * 1.7), RZ(d.ph * .6), S3(d.sc, d.sc, d.sc)));
  }
}
void wrap; function wrap() {}
