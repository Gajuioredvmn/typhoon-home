// Static surroundings drawn as instanced boxes: grass blades, flowers, the neighbourhood around the
// playable area (rows of 透天厝 along the lane and behind the houses) and hills in the distance.
import * as Wd from './world.js';
import { quatAxisAngle, quatMul } from './mathx.js';

const L = c => c.map(Wd.S2L);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function buildEnv() {
  const out = [];
  const box = (p, s, q, c, flag = 1) => out.push(p[0], p[1], p[2], 0, s[0], s[1], s[2], 0, q[0], q[1], q[2], q[3], c[0], c[1], c[2], flag);
  const r = rng(20261207);
  const Q0 = [0, 0, 0, 1];

  // ---- grass blades and wild flowers on open grass (not under anything)
  const greens = [L([0.33, 0.55, 0.2]), L([0.42, 0.62, 0.24]), L([0.28, 0.48, 0.18]), L([0.5, 0.6, 0.26])];
  const flowers = [L([0.9, 0.2, 0.2]), L([0.95, 0.85, 0.25]), L([0.95, 0.95, 0.95]), L([0.6, 0.35, 0.8])];
  const top = Math.round(Wd.GROUND / Wd.vs) - 1;
  const step = 0.3;
  for (let z = 0.2; z < Wd.D - 0.2; z += step) for (let x = 0.2; x < Wd.W - 0.2; x += step) {
    const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step;
    const i = Math.floor(px / Wd.vs), k = Math.floor(pz / Wd.vs);
    if (Wd.vget(i, top, k) !== 1) continue;
    if (Math.abs(Wd.hmap[i + Wd.NX * k] - Wd.GROUND) > 0.01) continue;
    const h = 0.12 + r() * 0.2;
    const q = quatMul(quatAxisAngle([0, 1, 0], r() * Math.PI), quatAxisAngle([1, 0, 0], (r() - 0.5) * 0.5));
    box([px, Wd.GROUND + h / 2, pz], [0.03, h, 0.012], q, greens[Math.floor(r() * 4)], 3);
    if (r() < 0.035) box([px, Wd.GROUND + h + 0.02, pz], [0.06, 0.04, 0.06], Q0, flowers[Math.floor(r() * 4)], 3);
  }
  const grassCount = out.length / 16;

  // ---- neighbourhood: rows of 透天厝 facing the lane, beyond the playable area
  const facades = [L([0.88, 0.87, 0.83]), L([0.82, 0.74, 0.62]), L([0.74, 0.76, 0.78]), L([0.86, 0.78, 0.74]), L([0.72, 0.8, 0.74]), L([0.9, 0.86, 0.74])];
  const dark = L([0.12, 0.13, 0.15]), grille = L([0.2, 0.21, 0.22]), sheet = L([0.5, 0.56, 0.62]), tank = L([0.78, 0.8, 0.82]), roofRed = L([0.6, 0.26, 0.18]);
  const townhouse = (x0, w, zFront, dir, floors) => {
    // dir = +1: front faces +z (house extends toward -z); -1: front faces -z
    const d = 11 + r() * 3, h = floors * 3.2;
    const zc = zFront - dir * d / 2;
    const col = facades[Math.floor(r() * facades.length)];
    box([x0 + w / 2, Wd.GROUND + h / 2, zc], [w - 0.1, h, d], Q0, col);
    // ground-floor rolling shutter / door and window bands per floor on the front face
    box([x0 + w / 2, Wd.GROUND + 1.4, zFront + dir * 0.03], [w * 0.7, 2.6, 0.06], Q0, r() < 0.5 ? sheet : dark);
    for (let f = 1; f < floors; f++) {
      box([x0 + w / 2, Wd.GROUND + f * 3.2 + 1.5, zFront + dir * 0.03], [w * 0.62, 1.2, 0.06], Q0, dark);
      box([x0 + w / 2, Wd.GROUND + f * 3.2 + 1.5, zFront + dir * 0.12], [w * 0.68, 1.3, 0.05], Q0, grille);
      box([x0 + w / 2, Wd.GROUND + f * 3.2 + 0.05, zFront + dir * 0.4], [w - 0.2, 0.12, 0.8], Q0, col);   // small balcony slab
    }
    // rooftop: water tank, sometimes a sheet-metal 頂樓加蓋
    box([x0 + 1.2, Wd.GROUND + h + 0.9, zc + dir * 2], [1.0, 1.2, 1.0], Q0, tank);
    if (r() < 0.45) box([x0 + w / 2, Wd.GROUND + h + 1.3, zc - dir * 1.5], [w - 0.4, 2.6, d * 0.5], Q0, r() < 0.5 ? sheet : L([0.35, 0.48, 0.62]));
  };
  const row = (xa, xb, zFront, dir) => { for (let x = xa; x < xb;) { const w = 4.5 + r() * 2; townhouse(x, w, zFront, dir, 2 + Math.floor(r() * 3)); x += w + (r() < 0.15 ? 1.5 : 0); } };
  // along the lane, both sides, left and right of the playable area
  row(-60, -1.5, Wd.STREET[0] - 3.5, 1); row(Wd.W + 1.5, Wd.W + 60, Wd.STREET[0] - 3.5, 1);
  row(-60, -1.5, Wd.STREET[1] + 3.5, -1); row(Wd.W + 1.5, Wd.W + 60, Wd.STREET[1] + 3.5, -1);
  // rows behind both houses (facing the next lanes)
  row(-40, Wd.W + 40, -9, 1); row(-40, Wd.W + 40, Wd.D + 9, -1);
  // a few old 平房 with tile roofs mixed in behind
  for (let n = 0; n < 6; n++) {
    const x = -30 + n * 17 + r() * 4, z = -26 - r() * 6;
    box([x, Wd.GROUND + 1.7, z], [12, 3.4, 8], Q0, facades[n % facades.length]);
    box([x, Wd.GROUND + 3.9, z - 2], [12.6, 0.25, 4.6], quatAxisAngle([1, 0, 0], -0.38), roofRed);
    box([x, Wd.GROUND + 3.9, z + 2], [12.6, 0.25, 4.6], quatAxisAngle([1, 0, 0], 0.38), roofRed);
  }
  // ---- hills far away (mostly hidden by haze; they close off the horizon)
  const hill = L([0.22, 0.34, 0.24]);
  for (let n = 0; n < 9; n++) {
    const x = -140 + n * 38 + r() * 20, z = -150 - r() * 60, h = 30 + r() * 45, w = 70 + r() * 50;
    box([x, h / 2 - 4, z], [w, h, 60], quatAxisAngle([0, 1, 0], (r() - 0.5) * 0.6), hill);
  }
  for (let n = 0; n < 7; n++) {
    const x = -120 + n * 40 + r() * 20, z = Wd.D + 140 + r() * 50, h = 25 + r() * 35;
    box([x, h / 2 - 4, z], [70, h, 60], quatAxisAngle([0, 1, 0], (r() - 0.5) * 0.6), hill);
  }
  return { data: new Float32Array(out), count: out.length / 16, grassCount };
}
