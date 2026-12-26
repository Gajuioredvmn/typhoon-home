// 著色器：方塊表面、材質圖樣、預先算好的光照、影子、天氣
const COMMON = /* wgsl */`
struct Gl {
  vp: mat4x4f, sm: mat4x4f,
  cam: vec4f,      // 鏡頭位置, 時間
  sun: vec4f,      // 往太陽（或閃電）的方向, 有沒有直射光
  sunC: vec4f,     // 直射光顏色, 影子柔和度
  skyC: vec4f,     // 天光顏色, 家裡有沒有電
  lampC: vec4f,    // 燈光強度, 燈光閃爍
  bncC: vec4f,     // 夕陽反彈光, -
  fog: vec4f,      // 霧色, 濃度
  hor: vec4f,      // 地平線顏色, 霧的高度衰減
  zen: vec4f,      // 天頂顏色, 雲量
  wind: vec4f,     // 風向 xz, 強度, 陣風
  wat: vec4f,      // 水位, 有沒有淹水, 濕潤度, 雨量
  grade: vec4f,    // 曝光, 對比, 飽和, 暗角
  tint: vec4f,     // 整體色調, 模式（0 剖面、1 標題）
  lo: vec4f,       // 光照格原點, 1/格子大小
  ln: vec4f,       // 光照格數 x y z, -
  occ: array<vec4f, 16>,   // 會動的東西：位置與半徑（腳下的影子）
  spot: array<vec4f, 8>,   // 手電筒：位置+強度、方向+角度
  lamp: array<vec4f, 12>,  // 燈的位置（地板反光用）
  misc: vec4f,     // occ 數, 手電筒數, 燈數, 像素焦距
  mid: vec4f,      // 天空中段顏色, 卷雲量
  flash: vec4f,    // 閃電亮度, 標題模式, -, -
};
struct Inst { a: vec4f, b: vec4f, c: vec4f, t: vec4f, d: vec4f };   // 3x4 矩陣, 顏色倍率+自發光, 搖擺/相位/每格公尺/-
@group(0) @binding(0) var<uniform> g: Gl;
@group(0) @binding(1) var<storage, read> Q: array<vec4u>;
@group(0) @binding(2) var<storage, read> IN: array<Inst>;

struct Face { p: vec3f, n: vec3f, uv: vec2f, s: f32, d: u32 };
fn face(vi: u32) -> Face {
  let q = Q[vi >> 2u]; let c = vi & 3u; var f: Face;
  f.s = select(1.0, 2.0, (q.x >> 31u) == 1u);
  f.uv = vec2f(f32(c & 1u), f32(c >> 1u));
  let a = f.uv.x * f32((q.y & 255u) + 1u) * f.s + (f.uv.x - 0.5) * 0.03; let b = f.uv.y * f32(((q.y >> 8u) & 255u) + 1u) * f.s + (f.uv.y - 0.5) * 0.03;
  var p = vec3f(f32(q.x & 2047u), f32((q.x >> 22u) & 511u), f32((q.x >> 11u) & 2047u)); f.d = (q.y >> 16u) & 7u;
  switch f.d {
    case 0u: { p += vec3f(f.s, b, a); f.n = vec3f(1.0, 0.0, 0.0); }
    case 1u: { p += vec3f(0.0, b, a); f.n = vec3f(-1.0, 0.0, 0.0); }
    case 2u: { p += vec3f(a, f.s, b); f.n = vec3f(0.0, 1.0, 0.0); }
    case 3u: { p += vec3f(a, 0.0, b); f.n = vec3f(0.0, -1.0, 0.0); }
    case 4u: { p += vec3f(a, b, f.s); f.n = vec3f(0.0, 0.0, 1.0); }
    default: { p += vec3f(a, b, 0.0); f.n = vec3f(0.0, 0.0, -1.0); }
  }
  f.p = p; return f;
}
fn sway(wp0: vec3f, base: vec3f, i: Inst) -> vec3f {
  var wp = wp0; let h = max(wp.y - base.y, 0.0); if (i.d.x <= 0.0 || h <= 0.0) { return wp; }
  let t = g.cam.w; let along = dot(base.xz, g.wind.xy);
  let gust = 0.5 + 0.5 * sin(t * 1.7 - along * 0.55 + sin(t * 0.6 + base.x * 0.21) * 1.6);
  let st = g.wind.z * (0.35 + 0.65 * gust) * i.d.x;
  let k = st * h * (0.1 + 0.16 * min(h, 2.6)); let fl = sin(t * (6.0 + st * 5.0) + i.d.y + wp.y * 3.0 + wp.x * 2.0) * (0.012 + 0.03 * st) * min(h, 1.5) * i.d.x;
  wp.x += g.wind.x * k + fl; wp.z += g.wind.y * k + fl * 0.6; wp.y -= k * k / max(2.0 * h, 0.2); return wp;
}
`;
export const SHADOW = COMMON + /* wgsl */`
@vertex fn vsS(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> @builtin(position) vec4f {
  let f = face(vi); let i = IN[ii]; let p = vec4f(f.p, 1.0);
  let wp = vec3f(dot(i.a, p), dot(i.b, p), dot(i.c, p)); return g.sm * vec4f(wp, 1.0);
}
`;
export const MAIN = COMMON + /* wgsl */`
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var cmp: sampler_comparison;
@group(0) @binding(5) var vSky: texture_3d<f32>;
@group(0) @binding(6) var vLamp: texture_3d<f32>;
@group(0) @binding(7) var vBnc: texture_3d<f32>;
@group(0) @binding(8) var shS: texture_depth_2d;
@group(0) @binding(9) var shD: texture_depth_2d;
@group(0) @binding(10) var nearT: texture_2d<f32>;                 // 離障礙物多遠（水邊的泡沫用）

struct VO {
  @builtin(position) pos: vec4f,
  @location(0) wp: vec3f, @location(1) vp: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) q: vec4u, @location(4) @interpolate(flat) n: vec3f, @location(5) @interpolate(flat) nl: vec4f,
  @location(6) @interpolate(flat) tn: vec4f, @location(7) hh: f32,
};
fn vert(vi: u32, ii: u32) -> VO {
  var o: VO; let f = face(vi); let i = IN[ii]; let p = vec4f(f.p, 1.0);
  let base = vec3f(i.a.w, i.b.w, i.c.w);
  var wp = vec3f(dot(i.a, p), dot(i.b, p), dot(i.c, p));
  let n = normalize(vec3f(dot(i.a.xyz, f.n), dot(i.b.xyz, f.n), dot(i.c.xyz, f.n)));
  o.hh = 1.0; if (i.d.x > 0.0) { o.hh = clamp((wp.y - base.y) / 0.42, 0.0, 1.0); wp = sway(wp, base, i); }
  o.pos = g.vp * vec4f(wp, 1.0);
  if (dot(n, g.cam.xyz - wp) < 0.0) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); }
  o.wp = wp; o.vp = f.p / f.s; o.uv = f.uv; let q = Q[vi >> 2u]; o.q = q; o.n = n; o.nl = vec4f(f.n, i.d.z * f.s); o.tn = i.t; return o;
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO { return vert(vi, ii); }

fn h2(p: vec2f) -> f32 { var a = fract(p * vec2f(0.1031, 0.1030)); a += dot(a, a.yx + 33.33); return fract((a.x + a.y) * a.x * 7.13); }
fn h3(p: vec3f) -> f32 { var a = fract(p * 0.1031); a += dot(a, a.zyx + 31.32); return fract((a.x + a.y) * a.z); }
fn n2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2f(1.0, 0.0)), u.x), mix(h2(i + vec2f(0.0, 1.0)), h2(i + vec2f(1.0, 1.0)), u.x), u.y); }
fn lin(c: vec3f) -> vec3f { return pow(c, vec3f(2.2)); }
fn rgb(u: u32) -> vec3f { return lin(vec3f(f32(u & 255u), f32((u >> 8u) & 255u), f32((u >> 16u) & 255u)) / 255.0); }

// ---- 預先算好的光照
fn cellv(t: texture_3d<f32>, p: vec3f, dir: f32) -> vec3f {
  let c = (p - g.lo.xyz) * g.lo.w; let y = clamp(c.y, 0.5, g.ln.y - 0.5);
  let s = textureSampleLevel(t, smp, vec3f(c.x / g.ln.x, c.z / g.ln.z, (dir * g.ln.y + y) / (g.ln.y * 5.0)), 0.0).rgb; return s * s;
}
fn ambDir(p: vec3f, dir: f32, open: vec3f) -> vec3f {
  let e = (p - g.lo.xyz) * g.lo.w; let m = min(min(e.x, g.ln.x - e.x), min(e.z, g.ln.z - e.z)); let k = clamp(m * 0.2, 0.0, 1.0) * clamp((g.ln.y - e.y) * 0.4 + 1.0, 0.0, 1.0);
  var sk = mix(open, cellv(vSky, p, dir), k); if (g.flash.y > 0.5 && p.x > 0.1 && p.x < 27.9 && p.z > 0.0 && p.z < 14.7 && p.y < 6.0) { sk *= 0.12; }
  var r = g.skyC.rgb * sk;
  if (g.lampC.x > 0.001) { r += g.lampC.rgb * cellv(vLamp, p, dir) * 4.0 * k; }
  if (g.bncC.x > 0.001) { r += g.bncC.rgb * mix(open * 0.12, cellv(vBnc, p, dir), k); }
  return r;
}
fn amb(p0: vec3f, n0: vec3f) -> vec3f {
  var p = p0; var n = n0; if (p.z > 22.8 && g.flash.y < 0.5) { p = vec3f(28.0 - p.x, p.y, 45.6 - p.z); n = vec3f(-n.x, n.y, -n.z); }
  let a = abs(n); let q = p + n * 0.1; let sideO = vec3f(0.5, 0.52, 0.5); let upO = vec3f(0.92);
  if (a.y > 0.98) { if (n.y > 0.0) { return ambDir(q, 2.0, upO); } return ambDir(q, 2.0, upO) * 0.35; }
  if (a.x > 0.98) { return ambDir(q, select(1.0, 0.0, n.x > 0.0), sideO); }
  if (a.z > 0.98) { return ambDir(q, select(4.0, 3.0, n.z > 0.0), sideO); }
  let w = n * n; var r = vec3f(0.0);
  if (w.y > 0.01) { r += w.y * ambDir(q, 2.0, upO) * select(0.35, 1.0, n.y > 0.0); }
  if (w.x > 0.01) { r += w.x * ambDir(q, select(1.0, 0.0, n.x > 0.0), sideO); }
  if (w.z > 0.01) { r += w.z * ambDir(q, select(4.0, 3.0, n.z > 0.0), sideO); }
  return r;
}
fn shadow(wp: vec3f, n: vec3f) -> f32 {
  let s = g.sm * vec4f(wp + n * 0.05, 1.0); let uv = s.xy * vec2f(0.5, -0.5) + 0.5; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return 1.0; }
  let z = s.z - 0.0009; let t = g.sunC.w; var a = 0.0;
  a += textureSampleCompareLevel(shS, cmp, uv + vec2f(-0.94, -0.34) * t, z); a += textureSampleCompareLevel(shS, cmp, uv + vec2f(0.34, -0.94) * t, z);
  a += textureSampleCompareLevel(shS, cmp, uv + vec2f(0.94, 0.34) * t, z); a += textureSampleCompareLevel(shS, cmp, uv + vec2f(-0.34, 0.94) * t, z);
  a += textureSampleCompareLevel(shS, cmp, uv, z); a *= 0.2;
  let b = (textureSampleCompareLevel(shD, cmp, uv + vec2f(0.6, 0.3) * t, z) + textureSampleCompareLevel(shD, cmp, uv - vec2f(0.6, 0.3) * t, z)) * 0.5; return min(a, b);
}
fn occl(wp: vec3f, n: vec3f) -> f32 {
  var r = 1.0; let k = i32(g.misc.x);
  for (var i = 0; i < 16; i++) { if (i >= k) { break; } let o = g.occ[i]; let v = o.xyz - wp; let d2 = dot(v, v); let R = o.w; if (d2 < R * R * 16.0) { let d = sqrt(d2) + 1e-4; let c = max(dot(n, v) / d, 0.0) * R * R / (d2 + R * R * 0.4); r *= 1.0 - clamp(c * 0.95, 0.0, 0.78) * smoothstep(R * 4.0, R * 2.0, d); } }
  return r;
}
fn spots(wp: vec3f, n: vec3f) -> vec3f {
  var r = vec3f(0.0); let k = i32(g.misc.y); let pin = wp.x > 0.0 && wp.x < 28.0 && wp.z > 0.0 && wp.z < 15.0;
  for (var i = 0; i < 4; i++) { if (i >= k) { break; } let a = g.spot[i * 2]; let b = g.spot[i * 2 + 1]; let lin = a.x > 0.2 && a.x < 27.8 && a.z > 0.2 && a.z < 14.8; if (lin != pin) { continue; } let v = a.xyz - wp; let d = length(v) + 1e-3; let l = v / d; let c = dot(-l, b.xyz); if (c > b.w && d < 14.0) { let e = smoothstep(b.w, b.w + 0.1, c); r += vec3f(1.0, 0.92, 0.76) * a.w * e * (0.25 + 0.75 * max(dot(n, l), 0.0)) / (1.0 + d * d * 0.16); } }
  return r;
}
// ---- 材質圖樣（以小方塊為單位上色）
fn ln(u: f32, per: f32, w: f32, fw: f32) -> f32 { let d = abs(fract(u / per + 0.5) - 0.5) * per; return (1.0 - smoothstep(w, w + max(fw, 0.02), d)) * clamp(w * 2.6 / max(fw, 0.001), 0.0, 1.0); }
struct Mat { a: vec3f, gloss: f32 };
fn material(cls: u32, a0: vec3f, cc: vec3f, prm: u32, cell: vec3f, uv: vec2f, sub: vec2f, d: u32, fw: f32, wp: vec3f) -> Mat {
  var m: Mat; m.a = a0; m.gloss = 0.0; let up = d == 2u;
  switch cls {
    case 1u: { var pr = cell.yz; var al = cell.x; if ((prm & 3u) == 1u) { pr = cell.xz; al = cell.y; } if ((prm & 3u) == 2u) { pr = cell.xy; al = cell.z; }
      let t = h2(pr + 3.7); let g1 = n2(vec2f(al * 0.16 + t * 41.0, pr.x * 1.7 + pr.y * 2.3)); m.a = a0 * (0.8 + 0.2 * t + 0.24 * g1); m.gloss = 0.16; }
    case 2u: { var u = sub.x; var v = sub.y; if (prm == 1u) { u = sub.y; v = sub.x; } let row = floor(v / 8.0); let off = floor(h2(vec2f(row, 7.0)) * 60.0); let col = floor((u + off) / 66.0); let t = h2(vec2f(row * 3.1, col * 5.7));
      m.a = mix(a0, cc, t * 0.85) * (0.9 + 0.2 * h2(vec2f(floor(v), floor(u / 14.0 + t * 9.0)))); m.a *= 1.0 - 0.42 * max(ln(v, 8.0, 0.22, fw * 1.0), ln(u + off, 66.0, 0.22, fw)); m.gloss = 0.3; }
    case 3u: { let s = floor(sub); let h = h2(s * 1.37 + 5.0); m.a = a0 * (0.95 + 0.1 * h2(floor(s / 3.0))); let nr = 1.0 - smoothstep(0.45, 1.1, fw); let b0 = m.a; if (h < 0.1) { m.a = mix(b0, cc, 0.5); } else if (h < 0.17) { m.a = mix(b0, vec3f(0.9, 0.87, 0.78), 0.7); } else if (h < 0.2) { m.a = mix(b0, vec3f(0.2, 0.16, 0.13), 0.42); } else if (h < 0.235) { m.a = mix(b0, vec3f(0.55, 0.2, 0.12), 0.5); } m.a = mix(b0 * 0.95, m.a, 0.35 + 0.65 * nr);
      if (prm > 0u) { let k = max(ln(sub.x, f32(prm) * 2.0, 0.3, fw), ln(sub.y, f32(prm) * 2.0, 0.3, fw)); m.a = mix(m.a, vec3f(0.62, 0.42, 0.13), k * 0.85); } m.gloss = 0.5; }
    case 4u: { let tid = floor(sub / 16.0); let q = floor(sub) - tid * 16.0 - 7.5; let aq = abs(q); let dc = length(vec2f(7.5) - aq); let e = aq.x + aq.y; let teal = mix(a0, vec3f(0.12, 0.3, 0.28), 0.62); let ochre = mix(a0, vec3f(0.66, 0.4, 0.12), 0.62); let rd = mix(a0, cc, 0.5);
      if (dc < 1.8) { m.a = ochre; } else if (dc < 3.6) { m.a = teal; } else if (dc > 5.2 && dc < 6.8) { m.a = rd; } if (e < 1.6) { m.a = ochre; } else if (e < 3.4) { m.a = rd; } else if (e > 4.4 && e < 5.6) { m.a = teal; }
      m.a *= 0.9 + 0.18 * h2(tid * 2.3 + 1.0); m.a *= 1.0 - 0.3 * max(ln(sub.x, 16.0, 0.16, fw), ln(sub.y, 16.0, 0.16, fw)); m.gloss = 0.42; }
    case 5u: { let sz = f32(prm); let t = floor(sub / sz); let k = (i32(t.x) + i32(t.y)) & 1; if (k == 1) { m.a = cc; } m.a *= 0.92 + 0.14 * h2(t * 1.9); m.a = mix(m.a, vec3f(0.75, 0.73, 0.66), 0.55 * max(ln(sub.x, sz, 0.16, fw), ln(sub.y, sz, 0.16, fw))); m.gloss = 0.55; }
    case 6u: { if (!up) { let row = floor(sub.y / 3.0); let u = sub.x + select(0.0, 5.0, (i32(row) & 1) == 1); let t = h2(vec2f(floor(u / 10.0), row) * 1.3); m.a = a0 * (0.74 + 0.46 * t); m.a = mix(m.a, cc, 0.8 * max(ln(sub.y, 3.0, 0.2, fw), ln(u, 10.0, 0.2, fw))); m.gloss = 0.12; } }
    case 7u: { let w = sub * 0.025; let n = n2(w * 0.8) * 0.6 + n2(w * 3.1) * 0.4; m.a = mix(a0, cc, smoothstep(0.42, 0.85, n) * 0.75) * (0.93 + 0.12 * h2(floor(sub) + 9.0)); if (prm == 0u && up) { let k = max(ln(w.x, 2.0, 0.012, fw * 0.025), ln(w.y, 2.0, 0.012, fw * 0.025)); m.a *= 1.0 - 0.45 * k; let moss = smoothstep(0.62, 0.8, n2(w * 1.7 + 20.0)) * max(k, smoothstep(0.75, 0.9, n2(w * 6.0))); m.a = mix(m.a, vec3f(0.09, 0.17, 0.05), moss * 0.7); } m.gloss = 0.06; }
    case 8u: { let w = sub * 0.025; m.a = mix(a0, cc, n2(w * 0.5)) * (0.78 + 0.4 * h2(floor(sub) * 1.13)); m.gloss = 0.05; }
    case 9u: { let n = n2(cell.xz * 0.035 + 3.0) * 0.6 + n2(cell.xz * 0.16) * 0.4; m.a = mix(a0, cc, n) * (0.72 + 0.5 * h3(cell)); }
    case 10u: { let w = sub * 0.025; m.a = a0 * (0.95 + 0.07 * n2(w * 1.6) + 0.035 * h2(floor(sub))); m.gloss = 0.05; }
    case 11u: { m.a = a0 * (0.88 + 0.2 * h2(vec2f(floor(sub.y), 3.0)) + 0.06 * h2(floor(sub))); m.gloss = 0.75; }
    case 12u: { m.a = a0 * (0.94 + 0.1 * f32((i32(cell.x) + i32(cell.y) + i32(cell.z)) & 1)) * (0.95 + 0.08 * h3(cell)); }
    case 13u: { let s = floor(uv * vec2f(29.0, 23.0)) / vec2f(29.0, 23.0) + 0.02; let p = (s - vec2f(0.56, 0.45)) * vec2f(1.3, 1.0); let tt = g.cam.w; let ce = vec2f(0.24 - fract(tt * 0.02) * 0.2, -0.16); let q = p - ce; let r = length(q); let an = atan2(q.y, q.x) + r * 11.0 + tt * 2.2;
      m.a = mix(vec3f(0.02, 0.1, 0.32), vec3f(0.04, 0.2, 0.45), s.y); let isl = length((p - vec2f(-0.13, 0.04)) * vec2f(2.7, 1.0) + vec2f((p.y - 0.04) * -0.8, 0.0)); if (isl < 0.22) { m.a = vec3f(0.1, 0.5, 0.13); } let cl = smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(an * 2.0)) * smoothstep(0.34, 0.06, r); m.a = mix(m.a, vec3f(0.95), cl); if (r < 0.03) { m.a = vec3f(0.6, 0.03, 0.03); } if (s.y < 0.14) { m.a = select(vec3f(0.7, 0.04, 0.03), vec3f(0.95), h2(vec2f(floor((s.x + tt * 0.12) * 30.0), floor(s.y * 23.0))) > 0.62); } }
    case 14u: { m.a = a0 * (0.8 + 0.36 * h2(floor(sub / vec2f(12.0, 12.0)))); m.gloss = 0.1; }
    case 16u: { let t = h3(cell * 1.7); m.a = a0 * mix(vec3f(0.82, 0.9, 0.8), vec3f(1.16, 1.1, 0.92), t); }
    case 20u: { let sz = f32(prm); let t = floor(sub / sz); let h = h2(t * 1.61 + 2.0); if (h < 0.34) { m.a = cc; } m.a *= 0.93 + 0.12 * h2(t + 17.0); m.a = mix(m.a, vec3f(0.8, 0.79, 0.74), 0.5 * max(ln(sub.x, sz, 0.13, fw), ln(sub.y, sz, 0.13, fw))); m.gloss = 0.5; }
    default: {}
  }
  return m;
}
fn aces(x: vec3f) -> vec3f { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); }
fn finish(c0: vec3f, fp: vec4f) -> vec3f {
  var c = c0 * g.grade.x * g.tint.rgb; c = aces(c); let l = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c = mix(vec3f(l), c, g.grade.z); c = pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.2)); c = mix(vec3f(0.5), c, g.grade.y);
  let dn = (h2(fp.xy) - 0.5) / 255.0; return clamp(c + dn, vec3f(0.0), vec3f(1.0));
}
fn fogged(c: vec3f, wp: vec3f) -> vec3f { let v = wp - g.cam.xyz; let d = length(v); let r = v / d; let gl = pow(max(dot(r, g.sun.xyz), 0.0), 5.0) * g.sun.w; let f = 1.0 - exp(-d * g.fog.w * exp(-max(wp.y, 0.0) * g.hor.w)); return mix(c, g.fog.rgb + g.sunC.rgb * 0.1 * gl, clamp(f, 0.0, 0.94)); }

@fragment fn fs(i: VO) -> @location(0) vec4f {
  let cls = (i.q.z >> 24u) & 31u; let jl = f32(i.q.z >> 29u); let em = f32((i.q.y >> 27u) & 15u); let d = (i.q.y >> 16u) & 7u; let nl = i.nl.xyz; let n = i.n; var vs = i.nl.w; var vpp = i.vp; if (vs > 0.2 && vs < 0.3) { vs = 0.05; vpp = i.wp / 0.05; }   // 遠景的大方塊：近看時改用 5 公分的顆粒
  let cell = floor(vpp - nl * 0.5); var uvp = vpp.xy; if (d < 2u) { uvp = vpp.zy; } else if (d < 4u) { uvp = vpp.xz; }
  let dist = length(g.cam.xyz - i.wp); let vpx = vs * g.misc.w / dist; let cr = max(abs(dot(n, normalize(g.cam.xyz - i.wp))), 0.25); let subs = vs / 0.025; let fw = 1.0 / max(vpx / max(subs, 1.0) * sqrt(cr), 0.01);
  let m = material(cls, rgb(i.q.z), rgb(i.q.w), i.q.w >> 24u, cell, i.uv, uvp * subs, d, fw, i.wp);
  var a = m.a * i.tn.rgb;
  // 每顆小方塊的色差與邊縫（夠大才看得到）
  let jt = h3(cell + 11.0) - 0.5; a *= 1.0 + jt * jl * 0.052 * smoothstep(0.5, 1.9, vpx);
  let fe = fract(uvp); let e = min(min(fe.x, 1.0 - fe.x), min(fe.y, 1.0 - fe.y)); let sm = smoothstep(4.5, 10.0, vpx); a *= 1.0 - sm * 0.26 * (1.0 - smoothstep(0.03, 0.03 + 1.3 / vpx, e)); a *= 1.0 + sm * 0.09 * smoothstep(0.62, 0.9, fe.y);
  // 角落陰影
  let ao4 = vec4f(f32((i.q.y >> 19u) & 3u), f32((i.q.y >> 21u) & 3u), f32((i.q.y >> 23u) & 3u), f32((i.q.y >> 25u) & 3u)) / 3.0; var ao = mix(mix(ao4.x, ao4.y, i.uv.x), mix(ao4.z, ao4.w, i.uv.x), i.uv.y); ao = 0.4 + 0.6 * ao; ao *= 0.42 + 0.58 * i.hh;
  let oc = occl(i.wp, n); var amL = amb(i.wp, n);
  var L = amL * ao * oc;
  let isLeaf = cls == 16u; let ndl = dot(n, g.sun.xyz);
  if (g.sun.w > 0.0 && (ndl > 0.0 || isLeaf)) { let sh = shadow(i.wp, n); var k = max(ndl, 0.0); if (isLeaf) { k = max((ndl + 0.45) / 1.45, 0.0) * 0.8 + 0.42 * max(-ndl, 0.0); } L += g.sunC.rgb * k * sh * mix(1.0, ao, 0.45); }
  L += spots(i.wp, n) * ao;
  var c = a * L;
  let V = normalize(g.cam.xyz - i.wp);
  // 濕地面：變深、反光、水窪
  let outside = !(i.wp.x > 0.0 && i.wp.x < 28.0 && i.wp.z > 0.0 && i.wp.z < 15.0); var gl = m.gloss;
  if (g.wat.z > 0.0 && d == 2u && outside && i.wp.y < 0.32 && i.tn.a < 0.5 && (cls == 7u || cls == 8u)) {
    let pn = n2(i.wp.xz * 0.55) * 0.65 + n2(i.wp.xz * 2.1 + 4.0) * 0.35; let pud = smoothstep(0.55, 0.6, pn) * g.wat.z; c *= 1.0 - 0.38 * g.wat.z; let rp = vec2f(sin(i.wp.x * 31.0 + g.cam.w * 11.0) + sin(i.wp.z * 23.0 - g.cam.w * 9.0), sin(i.wp.z * 29.0 + g.cam.w * 10.0) + sin(i.wp.x * 19.0 + g.cam.w * 7.0)) * 0.03 * g.wat.w;
    let nw = normalize(vec3f(rp.x, 1.0, rp.y)); let r = reflect(-V, nw); let fr = 0.05 + 0.95 * pow(1.0 - max(dot(V, nw), 0.0), 4.0); let env = mix(g.hor.rgb, g.zen.rgb, clamp(r.y, 0.0, 1.0)) * 0.9 + amL * 0.12; c = mix(c, mix(c * 0.55, env, clamp(fr * 2.6, 0.0, 0.62)), pud); gl = max(gl, 0.35 * g.wat.z + pud * 0.6);
  }
  // 光澤：天空與燈的倒影
  if (gl > 0.01) {
    let r = reflect(-V, n); let fr = 0.035 + 0.5 * pow(1.0 - max(dot(V, n), 0.0), 4.0); var s = amL * 0.55; let k = i32(g.misc.z);
    if (d == 2u && g.lampC.x > 0.001) { for (var q = 0; q < 12; q++) { if (q >= k) { break; } let lv = g.lamp[q].xyz - i.wp; let dd = length(lv); if (dd < 9.0) { let hl = max(dot(normalize(lv / dd + V), n), 0.0); s += g.lampC.rgb * g.lamp[q].w * (pow(hl, 220.0) * 7.0 + pow(hl, 34.0) * 0.7) / (1.0 + dd * dd * 0.08); } } }
    if (cls == 11u) { s += mix(g.hor.rgb, g.zen.rgb, clamp(r.y * 0.5 + 0.5, 0.0, 1.0)) * 0.6 * ao + amL * 0.8 * smoothstep(0.1, 0.8, r.y); c = mix(c, s * a * 1.7, 0.42); } else { c += s * fr * gl * ao * 1.6; }
    if (g.sun.w > 0.0) { c += g.sunC.rgb * pow(max(dot(normalize(g.sun.xyz + V), n), 0.0), 90.0) * gl * 0.35 * step(0.0, ndl); }
  }
  if (em > 0.0) { var on = 1.0; if ((cls == 18u || cls == 13u) && (i.q.w >> 24u) == 0u) { on = g.skyC.w; } let fl = select(1.0, g.lampC.w, cls == 18u); if (cls == 18u || cls == 13u) { c = mix(c, a * em * 0.34 * fl, on); } else { c += a * em * 0.16; } if (cls == 13u && on < 0.5) { c = vec3f(0.012, 0.014, 0.018) + amL * 0.05; } }
  c += i.tn.rgb * a * i.tn.a * 0.9 * step(0.001, i.tn.a) * step(i.tn.a, 0.49) ;
  c = fogged(c, i.wp); return vec4f(finish(c, i.pos), 1.0);
}
// ---- 玻璃
@fragment fn fsGlass(i: VO) -> @location(0) vec4f {
  let V = normalize(g.cam.xyz - i.wp); let n = i.n; let fr = 0.1 + 0.75 * pow(1.0 - abs(dot(V, n)), 3.0); let am = amb(i.wp, n); let st = smoothstep(0.42, 0.5, abs(fract((i.wp.x + i.wp.y * 1.1 + i.wp.z) * 0.9) - 0.5)); var c = mix(g.hor.rgb, g.zen.rgb, 0.5) * 0.55 + am * 0.35 + vec3f(0.12) * st * am; c = fogged(c, i.wp); return vec4f(finish(c, i.pos), clamp(0.13 + fr * 0.4 + st * 0.1, 0.0, 0.7));
}

// ---- 天空（整個畫面）
struct SO { @builtin(position) pos: vec4f, @location(0) nd: vec2f };
@vertex fn vsSky(@builtin(vertex_index) i: u32) -> SO { var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0)); var o: SO; o.pos = vec4f(p[i], 0.99999, 1.0); o.nd = p[i]; return o; }
struct Cam { inv: mat4x4f }; @group(1) @binding(0) var<uniform> cm: Cam;
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = 0.5; var r = 0.0; for (var i = 0; i < 5; i++) { r += a * n2(p); p = p * 2.07 + 7.1; a *= 0.5; } return r; }
fn cloud(p: vec2f) -> f32 { let w = vec2f(n2(p * 0.7 + 3.0), n2(p * 0.7 + 17.0)) - 0.5; return fbm(p * vec2f(0.8, 1.15) + w * 1.2); }
fn skyCol(r: vec3f) -> vec3f {
  let y = max(r.y, 0.0); var c = mix(g.hor.rgb, g.mid.rgb, smoothstep(0.0, 0.17, y)); c = mix(c, g.zen.rgb, smoothstep(0.1, 0.6, y)); let s = max(dot(r, g.sun.xyz), 0.0);
  c += g.sunC.rgb * g.sun.w * (0.05 * pow(s, 3.0) + 0.16 * pow(s, 18.0) + 2.2 * smoothstep(0.9988, 0.9993, s));
  if (r.y > 0.004) {
    // 方塊雲：以固定視角大小的小格子取樣
    let b = 0.0042; let az = (floor(atan2(r.x, -r.z) / b) + 0.5) * b; let el = (floor(asin(r.y) / b) + 0.5) * b; let q = vec3f(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); let p = q.xz / (q.y + 0.085); let mv = g.wind.xy * g.cam.w * 0.012 * (0.4 + g.wind.z); let sd = normalize(g.sun.xz + vec2f(1e-4)) * 0.22;
    let ci = smoothstep(0.42, 0.8, n2(vec2f(p.x * 2.3 + p.y * 0.35, p.y * 0.22 + 4.0) + mv) * 0.62 + n2(vec2f(p.x * 6.1 + p.y * 0.9, p.y * 0.4) + mv) * 0.38) * g.mid.w * smoothstep(0.03, 0.2, r.y); c = mix(c, c * 0.6 + (g.hor.rgb * 0.7 + g.sunC.rgb * g.sun.w * 0.14), ci * 0.7);
    let d0 = cloud(p * 0.62 + mv); let d1 = cloud(p * 0.62 + mv - sd); let th = 0.72 - g.zen.w * 0.36; let cov = smoothstep(th, th + 0.07, d0) * smoothstep(0.004, 0.06, r.y); let up = smoothstep(th, th + 0.3, d0);
    let lt = clamp(0.5 + (d0 - d1) * 4.2, 0.0, 1.0) * (1.0 - up * 0.55); let br = g.hor.rgb * 0.85 + g.sunC.rgb * g.sun.w * (0.16 + 0.2 * pow(s, 4.0)) + g.flash.x * vec3f(0.5, 0.6, 0.8) * (0.4 + up); let dk = mix(g.mid.rgb, g.zen.rgb, 0.55) * (0.85 - 0.3 * up); c = mix(c, mix(dk, br, lt), cov * 0.94);
  }
  return c;
}
@fragment fn fsSky(i: SO) -> @location(0) vec4f {
  let q = cm.inv * vec4f(i.nd, 1.0, 1.0); let r = normalize(q.xyz / q.w - g.cam.xyz); var c = skyCol(r); if (r.y < 0.0) { c = mix(g.hor.rgb, g.fog.rgb, clamp(-r.y * 6.0, 0.0, 1.0)); } return vec4f(finish(c, i.pos), 1.0);
}
// ---- 雨、水花
struct RO { @builtin(position) pos: vec4f, @location(0) a: f32, @location(1) q: vec2f };
fn hh(f: f32, k: f32) -> f32 { return fract(sin(f * k) * 43758.5453); }
@vertex fn vsRain(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RO {
  var o: RO; let fi = f32(ii) + 1.0; let a = hh(fi, 12.9898); let b = hh(fi, 78.233); let c = hh(fi, 39.425); let H = 13.0; let sp = 17.0 + 5.0 * c; let vel = vec3f(g.wind.x * g.wind.z * 7.5, -sp, g.wind.y * g.wind.z * 7.5);
  let t = fract(c + g.cam.w * sp / H) ; let gx = -9.0 + a * 46.0; let gz = -9.0 + b * 38.0; let p1 = vec3f(gx, 0.0, gz); let p = p1 - vel / sp * H * (1.0 - t); let tail = p - vel * 0.034;
  let inH = gx > -0.3 && gx < 28.3 && gz > -0.3 && gz < 15.3; var al = 0.34 + 0.3 * a; if (inH) { al *= 0.34; }
  var E = array<f32, 6>(0.0, 1.0, 1.0, 0.0, 1.0, 0.0); var S = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0); let k = vi % 6u; let c0 = g.vp * vec4f(p, 1.0); let c1 = g.vp * vec4f(tail, 1.0); let dv = normalize((c1.xy / c1.w - c0.xy / c0.w) * vec2f(g.ln.w, 1.0) + 1e-6); let cc = mix(c0, c1, E[k]); let w = 0.011 * g.misc.w / 700.0;
  o.pos = vec4f(cc.xy + vec2f(-dv.y / g.ln.w, dv.x) * S[k] * w, cc.z, cc.w); if ((inH && p.y < 4.4) || g.wat.w <= 0.0 || p.y < 0.0) { o.pos = vec4f(3.0, 3.0, 0.5, 1.0); } o.a = al * (1.0 - E[k]) ; o.q = vec2f(S[k], 0.0); return o;
}
@fragment fn fsRain(i: RO) -> @location(0) vec4f { let c = mix(g.hor.rgb, g.zen.rgb, 0.4) * 2.4 + vec3f(0.05) + g.sunC.rgb * g.sun.w * 0.4; return vec4f(finish(c, i.pos), i.a * (1.0 - abs(i.q.x) * 0.5) * g.wat.w); }
@vertex fn vsSplash(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RO {
  var o: RO; let fi = f32(ii) + 9.0; let t = g.cam.w * 2.6 + hh(fi, 53.71); let life = fract(t); let cy = floor(t); let a = fract(hh(fi, 91.17) + cy * 0.618); let b = fract(hh(fi, 17.31) + cy * 0.381); let x = -5.0 + a * 38.0; let z = -3.0 + b * 26.0; let inH = x > -0.2 && x < 28.2 && z > -0.2 && z < 15.2; let r = 0.035 + life * 0.12; var Qd = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0)); let q = Qd[vi % 6u]; let y = max(0.02, g.wat.x * g.wat.y + 0.01); o.pos = g.vp * vec4f(x + q.x * r, y, z + q.y * r, 1.0); if (inH || g.wat.w <= 0.0) { o.pos = vec4f(3.0, 3.0, 0.5, 1.0); } o.a = 0.6 * (1.0 - life); o.q = q; return o;
}
@fragment fn fsSplash(i: RO) -> @location(0) vec4f { let r = max(abs(i.q.x), abs(i.q.y)); if (r < 0.55) { discard; } let c = mix(g.hor.rgb, g.zen.rgb, 0.3) * 2.2 + vec3f(0.06); return vec4f(finish(c, i.pos), i.a * g.wat.w); }
// ---- 光暈（燈、火、手電筒）
struct Gw { p: vec4f, c: vec4f }; @group(1) @binding(1) var<storage, read> GW: array<Gw>;
struct WO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) c: vec4f };
@vertex fn vsGlow(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> WO { var o: WO; var Qd = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0)); let q = Qd[vi % 6u]; let w = GW[ii]; let c = g.vp * vec4f(w.p.xyz, 1.0); o.pos = vec4f(c.xy + q * vec2f(1.0 / g.ln.w, 1.0) * w.p.w * g.tint.w, c.z - 0.0005 * c.w, c.w); o.q = q; o.c = w.c; return o; }
@fragment fn fsGlow(i: WO) -> @location(0) vec4f { let r = length(i.q); if (r > 1.0) { discard; } let f = pow(1.0 - r, 2.2) * 0.75 + pow(1.0 - r, 7.0) * 0.9; return vec4f(i.c.rgb * f * i.c.a, 0.0); }
// ---- 淹水
@vertex fn vsWater(@builtin(vertex_index) vi: u32) -> RO { var o: RO; var Qd = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0)); let q = Qd[vi]; let w = vec3f(mix(-30.0, 58.0, q.x), g.wat.x, mix(-20.0, 40.0, q.y)); o.pos = g.vp * vec4f(w, 1.0); o.q = w.xz; o.a = 1.0; return o; }
@fragment fn fsWater(i: RO) -> @location(0) vec4f {
  let wp = vec3f(i.q.x, g.wat.x, i.q.y); let V = normalize(g.cam.xyz - wp); let t = g.cam.w; let cl = (floor(i.q / 0.05) + 0.5) * 0.05; let w = g.wind.xy * t * (0.22 + g.wind.z * 0.4);
  let a = n2((cl - w) * vec2f(1.05, 1.6)) * 0.65 + n2((cl - w * 1.6) * 3.1 + 5.0) * 0.35; let b = n2((cl + w.yx * 0.5) * vec2f(1.5, 1.1) + 9.0) * 0.65 + n2((cl + w * 0.4) * 2.7 + 21.0) * 0.35;
  let am = amb(wp, vec3f(0.0, 1.0, 0.0)); let nw = normalize(vec3f((a - 0.5) * 0.3, 1.0, (b - 0.5) * 0.3)); let fr = 0.05 + 0.95 * pow(1.0 - max(dot(V, nw), 0.0), 4.0); let r = reflect(-V, nw);
  var c = mix(vec3f(0.035, 0.1, 0.1), vec3f(0.09, 0.125, 0.085), smoothstep(0.3, 0.7, a)) * (am * 1.1 + 0.02); c = mix(c, mix(g.mid.rgb, g.zen.rgb, clamp(r.y * 0.6, 0.0, 1.0)) * 0.95 + am * 0.05, clamp(fr * 2.4, 0.0, 0.8));
  let ln1 = smoothstep(0.045, 0.012, abs(a - b)) * smoothstep(0.35, 0.65, n2(cl * 0.5 + w * 0.3)); c += ln1 * (g.hor.rgb * 0.16 + am * 0.09);
  if (g.sun.w > 0.0) { c += g.sunC.rgb * (0.05 + 0.9 * pow(max(dot(normalize(g.sun.xyz + V), nw), 0.0), 60.0)) * shadow(wp, vec3f(0.0, 1.0, 0.0)); }
  // 牆邊、東西旁邊的一圈水沫
  var lp = i.q; if (lp.y > 22.8) { lp = vec2f(28.0 - lp.x, 45.6 - lp.y); } let nd = (textureSampleLevel(nearT, smp, vec2f((lp.x + 6.0) / 40.0, (lp.y + 4.0) / 31.0), 0.0).r * 255.0 - 100.0) / 50.0; let fo = 0.09 + 0.05 * sin(t * 1.7 + cl.x * 2.3 + cl.y * 1.9) + (n2(cl * 6.0 + t * 0.7) - 0.5) * 0.1; let foam = smoothstep(fo + 0.05, fo - 0.02, nd) * step(-0.2, nd); c = mix(c, am * 0.62 + g.hor.rgb * 0.12, foam * 0.75);
  let kk = i32(g.misc.z); if (g.lampC.x > 0.001) { for (var q = 0; q < 12; q++) { if (q >= kk) { break; } let lv = g.lamp[q].xyz - wp; let dd = length(lv); if (dd < 14.0) { c += g.lampC.rgb * g.lamp[q].w * pow(max(dot(normalize(lv / dd + V), nw), 0.0), 60.0) * 0.9 / (1.0 + dd * 0.3); } } } c += spots(wp, nw) * 0.06;
  c = fogged(c, wp); return vec4f(finish(c, i.pos), mix(0.8, 0.92, foam));
}
`;
