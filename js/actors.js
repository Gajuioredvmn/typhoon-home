// 人物、家人、手上的東西、窗戶：把模型擺到對的位置和姿勢
// 人物朝 +z 為正面；人的右手在 -x、左手在 +x。手套和手臂是同一個模型，手腕不會折。
import { put, addGlow } from './gfx.js';
const CU = .046, AL = 9.8 * CU, HIP = 9 * CU, NECK = 13.4 * CU, PI = Math.PI, sin = Math.sin, cos = Math.cos;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// 3x4 矩陣（列優先）
export const mul = (a, b) => [a[0] * b[0] + a[1] * b[4] + a[2] * b[8], a[0] * b[1] + a[1] * b[5] + a[2] * b[9], a[0] * b[2] + a[1] * b[6] + a[2] * b[10], a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3], a[4] * b[0] + a[5] * b[4] + a[6] * b[8], a[4] * b[1] + a[5] * b[5] + a[6] * b[9], a[4] * b[2] + a[5] * b[6] + a[6] * b[10], a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7], a[8] * b[0] + a[9] * b[4] + a[10] * b[8], a[8] * b[1] + a[9] * b[5] + a[10] * b[9], a[8] * b[2] + a[9] * b[6] + a[10] * b[10], a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11]];
export const T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], S3 = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export const RX = a => { const c = cos(a), s = sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }, RY = a => { const c = cos(a), s = sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }, RZ = a => { const c = cos(a), s = sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
export const mm = (...m) => m.reduce(mul), pt = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// 用「長軸朝哪、正面朝哪」擺工具
export function aim(p, y, z) { const Y = nrm(y), X = nrm(crs(Y, z)), Z = crs(X, Y); return [X[0], Y[0], Z[0], p[0], X[1], Y[1], Z[1], p[1], X[2], Y[2], Z[2], p[2]]; }
// 一條細長的東西，從 a 拉到 b
export function rod(a, b, w, o) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || .001; put('cube', mul(aim([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], d, Math.abs(d[1] / l) > .9 ? [0, 0, 1] : [0, 1, 0]), S3(w, l, w)), o); }

// ---------- 手上的東西：離身體多遠、怎麼拿。h: 兩手抓的位置（相對物品底部中心，左手；右手左右相反），one: 只用右手
export const HOLD = {
  plank: { y: .77, z: .54, h: [.3, -.1, -.03] },
  board: { y: .76, z: .62, r: 1, h: [.4, -.06, -.08] },
  bag: { y: .66, z: .56, h: [.33, .1, -.04], lean: -.08 },
  fuel: { y: .45, z: .56, h: [.32, .28, -.02], lean: -.06 },
  kettle: { y: .36, z: .68, yaw: -PI / 2, one: [0, .65, 0] },
  cup: { y: .62, z: .62, h: [.27, .2, -.06] },
  noodle: { y: .6, z: .62, h: [.27, .2, -.06] },
  kit: { y: .5, z: .62, h: [.41, .2, -.02] },
};
const HB = .23, ang = (a, b) => Math.atan2(sin(a - b), cos(a - b));
// p: { x,y,z,yaw, k 顏色, sp 速度, ph 步伐相位, t 時間, hold, act, face, id, seed, dist 離工作點多遠, wy 工作點高度 }
export function hero(p) {
  const t = p.t, s = p.seed || 0, run = clamp((p.sp - 4.4) / 2, 0, 1), mv = clamp(p.sp / 2.2, 0, 1), ph = p.ph || 0, H = p.hold ? HOLD[p.hold] : null, act = p.act || '';
  const br = sin(t * 2.3 + s) * .5 + .5; let lean = (run * .24 + mv * .05) * (H ? .3 : 1) + (H && H.lean || 0), bob = Math.abs(sin(ph)) * (.03 + .05 * run) * mv, crouch = 0, twist = sin(ph) * .16 * mv * (H ? .3 : 1), nod = 0, tilt = sin(ph) * .05 * mv, roll = 0, look = 0;
  let L = null, R = null, face = p.face || 'fIdle'; const extra = [];             // L、R：兩手的目標（人物座標）
  const far = clamp((p.dist || .8) - .28, .42, .74), wy = p.wy ?? .7;
  let I = null;                                                                     // 手上物品的擺法（人物座標）
  if (H) { const sw = sin(ph) * .035 * mv, y = H.y + bob * .7 + (H.lean ? sin(ph * 2) * .01 : 0); const z = H.z + Math.max(0, sin(lean)) * .5; I = mm(T(0, y, z), RZ(sw), RY(H.yaw || 0)); if (H.r) I = mm(T(0, y, z), RZ(sw), RX(-PI / 2)); }
  const grip = M => { if (!H) return; if (H.one) { R = pt(M, H.one[0], H.one[1] + .03, H.one[2]); return; } if (H.r) { R = pt(M, -H.h[0], -H.h[2], H.h[1]); L = pt(M, H.h[0], -H.h[2], H.h[1]); return; } L = pt(M, H.h[0], H.h[1], H.h[2]); R = pt(M, -H.h[0], H.h[1], H.h[2]); };
  if (act) { twist = 0; if (face === 'fIdle' && act !== 'wave' && act !== 'sad') face = 'fWork'; }
  switch (act) {
    case 'saw': { const k = sin(t * 9.5); lean = .1; nod = -.05; twist = k * .06; R = [-.28, wy + .27, far + .08 + .09 * k]; L = [.32, wy + .25, far + .12]; extra.push(['saw', aim(R, [.05, -.16, 1], [0, 1, 0])]); break; }
    case 'board': { const c = (t * 2.1) % 1, a = c < .55 ? ease(c / .55) : c < .68 ? 1 - ease((c - .55) / .13) : 0, z = Math.max(.72, Math.min(.92, (p.dist || .8) + .06)); lean = .04; nod = -.2; I = mm(T(.04, 1.4, z), RX(-PI / 2)); L = [.32, 1.03, z - .07]; R = mixv([-.6, 1.1, z - .24], [-.82, 1.12, .1], a); extra.push(['hammer', mm(T(...R), RX(-a * 1.15), RZ(.12 * a))]); twist = -.08 * a; break; }
    case 'fill': { const c = (t * .95) % 1, u = c < .4 ? ease(c / .4) : c < .75 ? 1 - ease((c - .4) / .35) : 0, li = c > .34 && c < .85 ? ease((c - .34) / .16) * (1 - ease((c - .7) / .15)) : 0; lean = .1 + .1 * u; crouch = .05 * u; nod = .12; twist = -.1 + li * .16; R = [-.5, .9 - .08 * u - .06 * li, .2 + .1 * u]; L = [.06, .6 - .1 * u + .18 * li, .58 + .1 * u]; const d = [L[0] - R[0], L[1] - R[1], L[2] - R[2]]; extra.push(['spade', aim(mixv(R, L, .48), d, [0, 1, 0])]); if (li > .1) extra.push(['cube', mul(T(...[0, 1, 2].map(i => L[i] + nrm(d)[i] * .56 + (i === 1 ? .1 : 0))), S3(.2, .12, .2)), { t: [.72, .5, .22] }]); break; }
    case 'start': { const c = (t * 1.25) % 1, u = c < .22 ? ease(c / .22) : 1 - ease((c - .22) / .5), z = Math.max(.62, far); lean = .14 - .16 * u; twist = -.3 * u; nod = .08; const g = [-.16, wy - .04, z + .12]; R = mixv([-.2, wy, z], [-.66, .9, .04], u); L = [.3, wy + .1, z - .02]; extra.push(['pull', mm(T(R[0], R[1], R[2] + .04), RY(.2))]); extra.push(['rod', g, [R[0], R[1], R[2] + .06]]); break; }
    case 'water': { lean = .1; nod = .1; const z = Math.max(.74, far); I = mm(T(0, wy - .06 + sin(t * 9) * .006, z), RY(-PI / 2 + .4)); R = [-.33, wy + .14, z - .12]; L = [.33, wy + .14, z - .12]; break; }
    case 'brew': { const e = ease((p.at || 1) * 3) * (.36 + .04 * sin(t * 6)), z = Math.max(.95, far); lean = 0; nod = -.04; I = T(.05, wy, z); L = [.4, wy + .16, z - .14]; const K = mm(T(-.5, wy + .5, z), RZ(-e)); extra.push(['kettle', K]); R = pt(K, -.27, .06, -.2); extra.push(['stream', pt(K, .37, .32, 0), [.05, wy + .42, z]]); break; }
    case 'bag': { const u = .5 - .5 * cos(t * 5); lean = .14 + .06 * u; crouch = .07; nod = .1; I = T(0, .46 - .1 * u, .66); grip(I); break; }
    case 'refuel': { const z = Math.max(.96, far); lean = .06; nod = .08; I = mm(T(-.2, wy + .34 + sin(t * 7) * .012, z), RZ(-1.0)); R = [-.52, wy + .16, z - .24]; L = [.34, wy + .36, z - .24]; extra.push(['drip', [.42, wy + .3, z]]); break; }
    case 'feed': { const u = sin(t * 5) * .5 + .5; lean = .08; face = 'fHappy'; I = T(0, .72 + .03 * u, .68); grip(I); break; }
    case 'bandage': { const a = t * 6; lean = .1; crouch = .06; nod = .1; I = mm(T(.92, 0, .08), RY(.5)); R = [-.16 + cos(a) * .1, .74 + sin(a) * .1, .62]; L = [.26, .72, .6]; extra.push(['gauze', mm(T(R[0], R[1] + .02, R[2] + .15), RX(a))]); break; }
    case 'comfort': { const u = sin(t * 7); lean = .08; face = 'fHappy'; tilt = u * .05; R = [-.18, .76 + .04 * u, .52]; L = [.34, .84 + .07 * sin(t * 5), .52]; extra.push(['dino', mm(T(R[0] + .04, R[1] + .05, R[2] + .2), RY(PI), RZ(u * .2), S3(1.15, 1.15, 1.15))]); break; }
    case 'wave': { const u = sin(t * 8 + s); face = 'fHappy'; R = [-.8 - .03 * u, 1.06 + .06 * u, .12]; tilt = .03 * u; break; }
    case 'cheer': { const u = Math.abs(sin(t * 6 + s)); face = 'fHappy'; bob = u * .22; R = [-.8, 1.06 + bob, .1]; L = [.8, 1.06 + bob, .1]; break; }
    case 'sad': { face = 'fWorry'; nod = .22; lean = .08; break; }
    case 'hold': { const u = sin(t * 13 + s) * .02; face = 'fWorry'; lean = .16; R = [-.34, 1.02 + u, .5]; L = [.34, 1.02 - u, .5]; break; }
    default: if (H) { grip(I); if (H.one) twist *= .5; }
  }
  if (act && H && !L && !R && I) grip(I);
  if (p.hurt) { roll = sin(t * 30) * .06 * p.hurt; face = 'fHurt'; }
  const root = mm(T(p.x, p.y, p.z), RY(p.yaw)), sq = 1 + (br - .5) * .016 * (1 - mv) - (p.squash || 0) * .12;
  const B = mm(root, T(0, HIP - .055 + bob - crouch, 0), RY(twist), RX(lean), RZ(roll), S3(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)));
  put('torso' + p.k, B); const hd = mm(B, T(0, NECK, 0), RY(look - twist * .6), RX(nod - lean * .62 + sin(ph * 2 + .8) * .035 * mv), RZ(tilt - roll)); put('head' + p.k, hd);
  const bl = ((t + s * 1.7) % 3.7) < .12; if (bl && (face === 'fIdle' || face === 'fWork')) face = 'fBlink'; put(face, mul(hd, T(0, 9.4 * CU, 7.62 * CU)));
  // 腿：腳底貼地，跨步時抬腳
  const amp = (.42 + .17 * run) * mv; for (const q of [-1, 1]) { const w = sin(ph) * q * amp, up = Math.max(0, cos(ph) * q) * (.05 + .07 * run) * mv; put('leg', mm(root, T(q * 3.3 * CU, HIP + bob * .5 + up - crouch * .9, 0), RX(-w + lean * .1), crouch ? S3(1, 1 - crouch * 1.1, 1) : S3(1, 1, 1))); }
  // 手臂
  const rx = [root[0], root[4], root[8]], out = {}; for (const q of [-1, 1]) {
    const tg = q < 0 ? R : L; if (tg) { const w = pt(root, tg[0], tg[1], tg[2]), sh = pt(B, q * 6.2 * CU, 11.5 * CU, .4 * CU), d = [sh[0] - w[0], sh[1] - w[1], sh[2] - w[2]], l = Math.hypot(...d), k = clamp(l / AL, .72, act ? 1.56 : 1.42), Y = nrm(d), dp = dot(rx, Y), X = nrm([rx[0] - Y[0] * dp, rx[1] - Y[1] * dp, rx[2] - Y[2] * dp]), Z = crs(X, Y); const th = 1 / Math.sqrt(Math.max(1, k)); put('arm' + p.k, [X[0] * th, Y[0] * k, Z[0] * th, sh[0], X[1] * th, Y[1] * k, Z[1] * th, sh[1], X[2] * th, Y[2] * k, Z[2] * th, sh[2]]); }
    else { const sw = sin(ph) * q * (.55 + .5 * run) * mv, rl = .44 + .1 * run * mv + (1 - mv) * br * .03; put('arm' + p.k, mm(B, T(q * 6.2 * CU, 11.5 * CU, .2 * CU), RX(sw - lean * .8 - run * .25), RZ(q * rl))); }
  }
  // 物品與工具
  out.item = null; if (H && I) { const M = mul(root, I); put(p.hold, M); out.item = M; }
  for (const e of extra) { if (e[0] === 'rod') rod(pt(root, ...e[1]), pt(root, ...e[2]), .018, { t: [.06, .06, .06] }); else if (e[0] === 'stream') rod(pt(root, ...e[1]), pt(root, ...e[2]), .035, { t: [.75, .9, 1], e: .12 }); else if (e[0] === 'drip') { for (let k = 0; k < 3; k++) { const f = (t * 2 + k / 3) % 1, q = pt(root, e[1][0], e[1][1] - f * .14, e[1][2]); put('cube', mul(T(...q), S3(.03, .04, .03)), { t: [.95, .7, .15] }); } } else put(e[0], mul(root, e[1]), e[2]); }
  if (p.torch) { const m = mm(B, T(-.2, 11.2 * CU, .24), RX(PI / 2 + .1 - lean)); void m; }
  out.head = pt(hd, 0, .95, 0); out.root = root; return out;
}
export const headY = 2.05;

// ---------- 家人
export function granny(p) {
  const t = p.t, mv = clamp(p.sp / .4, 0, 1), ph = p.ph, br = sin(t * 1.9) * .5 + .5, root = mm(T(p.x, p.y, p.z), RY(p.yaw), S3(.94, .94, .94)), sc = p.scared || 0, lean = .14 - sc * .05, B = mm(root, T(sc * sin(t * 40) * .008, HIP - .08, 0), RX(lean), RZ(sin(ph) * .05 * mv)), hd = mm(B, T(0, NECK - .02, 0), RX(-lean * .5 + sin(t * 1.1) * .03), RZ(sin(ph) * .04)); put('grannyTorso', B); put('grannyHead', hd); put(((t + 1) % 4.1) < .14 || p.happy ? 'grannyBlink' : 'grannyFace', mul(hd, T(0, 9.3 * CU, 7.6 * CU)));
  for (const q of [-1, 1]) { put('grannyLeg', mm(root, T(q * 3.2 * CU, HIP + Math.max(0, cos(ph) * q) * .03 * mv, 0), RX(-sin(ph) * q * .26 * mv))); if (p.happy) put('grannyArm', mm(B, T(q * 6 * CU, 11.4 * CU, 0), RX(-1.5 + sin(t * 9 + q) * .25), RZ(q * .3))); else if (sc) put('grannyArm', mm(B, T(q * 6 * CU, 11.4 * CU, 0), RZ(q * (1.9 + .05 * sin(t * 28))))); else put('grannyArm', mm(B, T(q * 6 * CU, 11.4 * CU, 0), RX(.2 + br * .04 + sin(ph) * q * .12 * mv), RZ(q * .42))); }
  return hd;
}
export function kid(p) {
  const t = p.t, mv = clamp(p.sp / 1.2, 0, 1), ph = p.ph, k = .78, root = mm(T(p.x, p.y, p.z), RY(p.yaw), S3(k, k, k)), sc = p.scared || 0, bob = Math.abs(sin(ph)) * .07 * mv, lean = .1 * mv + sc * .25, dn = sc * .05, B = mm(root, T(sc * sin(t * 44) * .012, HIP - .07 + bob - dn, 0), RX(lean), RZ(sin(ph) * .07 * mv)), hd = mm(B, T(0, NECK, 0), RX(-lean * .6 + sc * .2), RZ(sin(ph + .6) * .06 * mv)); put('kidTorso', B); put('kidHead', hd);
  put(sc ? (sin(t * 3) > .7 ? 'fHurt' : 'fWorry') : p.happy ? 'fHappy' : ((t + 2) % 3.3) < .12 ? 'fBlink' : 'fIdle', mul(hd, T(0, 8.6 * CU, 8.2 * CU)));
  for (const q of [-1, 1]) { put('kidLeg', mm(root, T(q * 3.2 * CU, HIP + bob * .5 + Math.max(0, cos(ph) * q) * .08 * mv - dn, 0), RX(-sin(ph) * q * .7 * mv), S3(1, 1 - dn, 1))); if (sc) put('kidArm', mm(B, T(q * 6 * CU, 11.3 * CU, 0), RZ(q * (2.02 + .05 * sin(t * 30))))); else if (p.happy) put('kidArm', mm(B, T(q * 6 * CU, 11.3 * CU, 0), RZ(q * (1.92 + .16 * sin(t * 10))))); else put('kidArm', mm(B, T(q * 6 * CU, 11.3 * CU, 0), RX(sin(ph) * q * .9 * mv), RZ(q * (.46 + .25 * mv)))); }
  return hd;
}
export function dog(p) {
  const t = p.t, mv = clamp(p.sp / 1.2, 0, 1), ph = p.ph, k = .86, root = mm(T(p.x, p.y, p.z), RY(p.yaw), S3(k, k, k)), sc = p.scared || 0, bob = Math.abs(sin(ph)) * .035 * mv, B = mm(root, T(0, 7 * CU + bob - sc * .08, 0), RX(sin(ph * 2) * .03 * mv)); put('dogBody', B); put('dogHead', mm(B, T(0, 8.5 * CU, 7.5 * CU), RX(sin(t * 1.3) * .06 + sc * .3), RY(sin(t * .7) * .25 * (1 - mv)), RZ(p.happy ? sin(t * 8) * .1 : 0))); put('dogTail', mm(B, T(0, 9.8 * CU, -11.2 * CU), RZ(sin(t * (p.happy ? 22 : 11)) * .42 * (1 - sc)), RX(-sc * .5)));
  for (const [x, z, f] of [[-1, 1, 0], [1, 1, PI], [-1, -1, PI], [1, -1, 0]]) put('dogLeg', mm(root, T(x * 3.6 * CU, 8 * CU + Math.max(0, cos(ph + f)) * .05 * mv, z * 7.5 * CU), RX(-sin(ph + f) * .55 * mv)));
}
export function hen(x, y, z, yaw, t, peck) { put('hen', mm(T(x, y, z), RY(yaw), RX(peck ? .5 + .25 * sin(t * 13) : 0))); }

// ---------- 窗戶。st: { broken, boarded, crack 0-1, wind, t, lit }
const CURT = { win: ['curtA', 'curtB', 'curtC'] };
export function windowAt(w, pose, y, st, i) {
  const M = mm(T(pose.x, y, pose.z), RY(pose.yaw)), n = w.t; put(n + 'Frame', M); if (!st.front) put(n + 'Grille', mul(M, T(0, 0, -.16)));
  const sh = st.shake ? sin(st.t * 38 + i) * .008 * st.shake : 0, G2 = sh ? mul(M, T(sh, 0, 0)) : M; put(n + 'Sash', G2); if (st.broken) put(n + 'Broken', G2); else { put(n + 'Glass', G2); if (st.crack) put(n + 'Crack', G2); }
  if (st.boarded) put(n + 'Boards', st.loose ? mm(M, T(.95, .95, .24), RZ(-.2 + .035 * sin(st.t * 21)), RX(-.05 - .04 * sin(st.t * 17)), T(-.95, -1.0, 0)) : mul(M, T(0, -.05, .2)));   // 鬆了的木板只剩一邊釘著，被風拍得一直晃
  // 窗簾：開著掛在兩側，破窗時被風吹得飄起來
  if (n === 'win' && w.w !== 'front' && !st.boarded) { const c = CURT.win[w.room.includes('小孩') ? 2 : w.room.includes('阿嬤') ? 1 : 0]; put('rod', mul(M, T(0, 1.4, .3))); const f = st.broken ? .55 + .3 * sin(st.t * 5 + i) + .12 * sin(st.t * 11) : .02 + .015 * sin(st.t * 1.4 + i); for (const q of [-1, 1]) put(c, mm(M, T(q * 1.22, 1.36, .3), RX(-f), RY(q * f * .5), S3(1, .98, 1)), {}); }
}
// 放在地上或檯面上的東西
export function itemAt(it, t, on) {
  if (it.type === 'board' && !on) { put('board', mm(T(it.x, it.y, it.z), RY(it.yaw))); return; }
  put(it.type, it.flying ? mm(T(it.x, it.y, it.z), RY(it.yaw), RX(t * 9)) : mm(T(it.x, it.y, it.z), RY(it.yaw)));
}
// ---------- 光暈小工具
export const torchGlow = (m, dir) => addGlow([m[0] + dir[0] * .2, m[1], m[2] + dir[1] * .2], .16, [1, .85, .55], .8);
void ang; void HB;
