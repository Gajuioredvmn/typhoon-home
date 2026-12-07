// WGSL shaders for the voxel ray-marcher, cubes and rain
export const WGSL = `
struct U {
  invVP: mat4x4f,
  vp: mat4x4f,
  camPos: vec4f,
  dims: vec4f,
  bdims: vec4f,
  sunDir: vec4f,
  sunCol: vec4f,
  skyCol: vec4f,
  fogCol: vec4f,
  water: vec4f,
  flashPos: vec4f,
  flashDir: vec4f,
  misc: vec4f,
  wind: vec4f,
  rainC: vec4f,
  lampPos: array<vec4f, 24>,
  lampCol: array<vec4f, 24>,
  lampMin: array<vec4f, 24>,
  lampMax: array<vec4f, 24>,
};
struct Inst { pos: vec4f, size: vec4f, rot: vec4f, col: vec4f };

@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<uniform> pal: array<vec4f, 96>;
@group(0) @binding(2) var bidxT: texture_3d<u32>;
@group(0) @binding(3) var<storage, read> pool: array<u32>;
@group(0) @binding(4) var<storage, read> hmap: array<f32>;
@group(0) @binding(5) var<storage, read> insts: array<Inst>;

fn hash3(p: vec3i) -> f32 {
  var h = (bitcast<u32>(p.x) * 73856093u) ^ (bitcast<u32>(p.y) * 19349663u) ^ (bitcast<u32>(p.z) * 83492791u);
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return f32(h & 65535u) / 65535.0;
}

fn aces(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

fn flagOf(m: u32) -> f32 { let w = pal[m].w; return w - 16.0 * floor(w / 16.0); }
fn patOf(m: u32) -> f32 { return floor(pal[m].w / 16.0); }

fn hash2(p: vec2f) -> f32 { return hash3(vec3i(i32(floor(p.x)), 7, i32(floor(p.y)))); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), u.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn line(u: f32, size: f32, w: f32) -> f32 {
  let d = abs(fract(u / size + 0.5) - 0.5) * size;
  return 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.004, d);
}
// sub-voxel surface patterns (tiles, grout, wood grain...) so surfaces look detailed without smaller voxels
fn pattern(pat: f32, pw: vec3f, n: vec3f, c: vec3i) -> vec3f {
  var uv = vec2f(pw.x, pw.z);
  let vert = abs(n.y) < 0.5;
  if (abs(n.x) > 0.5) { uv = vec2f(pw.z, pw.y); } else if (abs(n.z) > 0.5) { uv = vec2f(pw.x, pw.y); }
  let pv = 0.97 + 0.06 * hash3(c);
  if (pat == 1.0) {            // 二丁掛 brick-look tiles
    if (!vert) { return vec3f(pv); }
    let row = floor(uv.y / 0.075);
    let uo = uv.x + select(0.0, 0.12, (i32(row) & 1) == 1);
    let g = max(line(uv.y, 0.075, 0.008), line(uo, 0.24, 0.008));
    let t = 0.9 + 0.18 * hash2(vec2f(floor(uo / 0.24), row) * 1.7);
    return mix(vec3f(t), vec3f(0.62), g);
  }
  if (pat == 2.0) {            // mosaic
    if (!vert) { return vec3f(pv); }
    let cell = floor(uv / 0.05);
    let g = max(line(uv.x, 0.05, 0.005), line(uv.y, 0.05, 0.005));
    let r = hash2(cell * 1.3);
    let t = select(select(vec3f(1.0), vec3f(0.86, 0.92, 1.05), r > 0.55), vec3f(1.12, 1.1, 1.06), r > 0.85);
    return mix(t, vec3f(1.15), g);
  }
  if (pat == 3.0 || pat == 4.0) { // floor / wet-area tiles
    let size = select(0.6, 0.3, pat == 4.0);
    if (vert) { return vec3f(pv); }
    let g = max(line(uv.x, size, 0.006), line(uv.y, size, 0.006));
    let t = 0.95 + 0.08 * hash2(floor(uv / size) * 3.1) + 0.03 * vnoise(uv * 6.0);
    return mix(vec3f(t), vec3f(0.72), g);
  }
  if (pat == 5.0) {            // wood grain
    let a = select(uv.x, pw.x + pw.z * 0.15, !vert);
    let gr = sin(a * 55.0 + vnoise(vec2f(a * 3.0, (pw.y + pw.z) * 9.0)) * 5.0);
    return vec3f(0.93 + 0.07 * gr) * pv;
  }
  if (pat == 6.0) {            // concrete with expansion joints
    let g = select(max(line(uv.x, 2.0, 0.012), line(uv.y, 2.0, 0.012)), 0.0, vert);
    let t = 0.92 + 0.12 * vnoise(uv * 2.3) + 0.04 * vnoise(uv * 17.0);
    return vec3f(mix(t, 0.7, g));
  }
  if (pat == 7.0) {            // grass: patchy colour
    let a = vnoise(uv * 0.6); let b = vnoise(uv * 3.7);
    return vec3f(0.82 + 0.3 * a, 0.86 + 0.22 * a, 0.8 + 0.1 * b) * (0.92 + 0.1 * b);
  }
  if (pat == 8.0) {            // asphalt grit
    let g = hash2(floor(uv / 0.03) * 1.1);
    return vec3f(0.88 + 0.22 * g * g + 0.08 * vnoise(uv * 1.3));
  }
  if (pat == 9.0) {            // painted plaster
    return vec3f(0.97 + 0.05 * vnoise(uv * 3.0));
  }
  return vec3f(0.86 + 0.26 * hash3(c));
}

// sparse bricks: bidxT holds pool slot + 1 per 8x8x8 brick, pool packs 4 voxels per u32
fn voxIn(slot: u32, l: vec3i) -> u32 {
  let o = (slot - 1u) * 512u + u32(l.x + 8 * (l.y + 8 * l.z));
  return (pool[o >> 2u] >> ((o & 3u) * 8u)) & 255u;
}
fn vget(c: vec3i) -> u32 {
  let N = vec3i(u.dims.xyz);
  if (any(c < vec3i(0)) || any(c >= N)) { return 0u; }
  let slot = textureLoad(bidxT, c >> vec3u(3u), 0).r;
  if (slot == 0u) { return 0u; }
  return voxIn(slot, c & vec3i(7));
}

fn axisN(a: i32, s: vec3i) -> vec3f {
  if (a == 0) { return vec3f(-f32(s.x), 0.0, 0.0); }
  if (a == 1) { return vec3f(0.0, -f32(s.y), 0.0); }
  return vec3f(0.0, 0.0, -f32(s.z));
}

struct Hit { hit: bool, t: f32, c: vec3i, n: vec3f, m: u32, tint: vec3f };

// Close-up "walls down": hide the upper part of house walls/furniture between the camera and the followed spot.
fn wallCut(c: vec3i) -> bool {
  if (u.camPos.w < 0.5) { return false; }
  let p = (vec3f(c) + vec3f(0.5)) * u.dims.w;
  if (p.x < 5.6 || p.x > 34.4) { return false; }
  let inA = p.z > 33.6 && p.z < 49.4;
  let inB = p.z > 2.6 && p.z < 18.4;
  if (!(inA || inB)) { return false; }
  if (u.camPos.w > 1.5) {
    // whole-house view: everything inside the house above chest height goes, except the far (north) wall and the two side walls
    if (p.y < 2.35 || p.y > 3.95) { return false; }
    let north = select(2.8, 33.8, inA);
    if (p.z < north + 0.3) { return false; }
    if (p.x < 6.25 || p.x > 33.75) { return false; }
    return true;
  }
  if (p.y < 1.9 || p.y > 3.95) { return false; }
  return p.z > u.rainC.y;
}

// Two-level DDA in voxel space: 8x8x8 bricks, then voxels.
fn trace(ro: vec3f, rdIn: vec3f, tmaxIn: f32, cut: bool) -> Hit {
  var h: Hit;
  h.hit = false; h.t = tmaxIn; h.tint = vec3f(1.0); h.m = 0u; h.c = vec3i(0); h.n = vec3f(0.0, 1.0, 0.0);
  let rd = select(rdIn, vec3f(1e-6), abs(rdIn) < vec3f(1e-6));
  let inv = 1.0 / rd;
  let N = u.dims.xyz;
  let NI = vec3i(N);
  let ta = (vec3f(0.0) - ro) * inv;
  let tb = (N - ro) * inv;
  let tmn = min(ta, tb);
  let tmx = max(ta, tb);
  var t = max(max(tmn.x, tmn.y), max(tmn.z, 0.0));
  let tEnd = min(min(tmx.x, tmx.y), min(tmx.z, tmaxIn));
  if (t >= tEnd) { return h; }
  var axis = 0;
  if (tmn.y >= tmn.x && tmn.y >= tmn.z) { axis = 1; } else if (tmn.z >= tmn.x && tmn.z >= tmn.y) { axis = 2; }
  let stp = vec3i(sign(rd));
  let pos = rd > vec3f(0.0);
  let BI = vec3i(u.bdims.xyz);
  let p0 = ro + rd * (t + 1e-3);
  var cc = clamp(vec3i(floor(p0 / 8.0)), vec3i(0), BI - vec3i(1));
  let tdc = abs(8.0 * inv);
  var tmc = ((vec3f(cc) + select(vec3f(0.0), vec3f(1.0), pos)) * 8.0 - ro) * inv;
  let td = abs(inv);
  for (var i = 0; i < 220; i++) {
    let tn = min(min(tmc.x, tmc.y), tmc.z);
    let slot = textureLoad(bidxT, cc, 0).r;
    if (slot != 0u) {
      let tB = min(tn, tEnd);
      let pf = ro + rd * (t + 1e-3);
      let lo = cc * 8;
      let hi = min(lo + vec3i(8), NI) - vec3i(1);
      var c = clamp(vec3i(floor(pf)), lo, hi);
      var tm = (vec3f(c) + select(vec3f(0.0), vec3f(1.0), pos) - ro) * inv;
      var ft = t;
      var fa = axis;
      for (var j = 0; j < 26; j++) {
        let m = voxIn(slot, c - lo);
        if (m != 0u) {
          let f = flagOf(m);
          if (!(cut && (f == 4.0 || wallCut(c)))) {
            if (f == 1.0) {
              h.tint = h.tint * mix(vec3f(1.0), pal[m].rgb, 0.3);
            } else {
              h.hit = true; h.t = ft; h.c = c; h.m = m; h.n = axisN(fa, stp);
              return h;
            }
          }
        }
        if (tm.x < tm.y && tm.x < tm.z) { ft = tm.x; tm.x += td.x; c.x += stp.x; fa = 0; }
        else if (tm.y < tm.z) { ft = tm.y; tm.y += td.y; c.y += stp.y; fa = 1; }
        else { ft = tm.z; tm.z += td.z; c.z += stp.z; fa = 2; }
        if (ft >= tB) { break; }
        if (any(c < lo) || any(c > hi)) { break; }
      }
    }
    if (tn >= tEnd) { break; }
    if (tmc.x < tmc.y && tmc.x < tmc.z) { t = tmc.x; tmc.x += tdc.x; cc.x += stp.x; axis = 0; }
    else if (tmc.y < tmc.z) { t = tmc.y; tmc.y += tdc.y; cc.y += stp.y; axis = 1; }
    else { t = tmc.z; tmc.z += tdc.z; cc.z += stp.z; axis = 2; }
    if (any(cc < vec3i(0)) || any(cc >= BI)) { break; }
  }
  return h;
}

fn occ(c: vec3i) -> f32 {
  let m = vget(c);
  if (m == 0u) { return 0.0; }
  if (flagOf(m) == 1.0) { return 0.0; }
  return 1.0;
}
fn vao(a: f32, b: f32, c: f32) -> f32 {
  if (a + b > 1.5) { return 0.0; }
  return (3.0 - a - b - c) / 3.0;
}
fn aoAt(c: vec3i, n: vec3f, p: vec3f) -> f32 {
  var tu = vec3i(0); var tv = vec3i(0);
  var fu = 0.0; var fv = 0.0;
  let lp = p - floor(p);
  if (abs(n.x) > 0.5) { tu = vec3i(0, 1, 0); tv = vec3i(0, 0, 1); fu = lp.y; fv = lp.z; }
  else if (abs(n.y) > 0.5) { tu = vec3i(1, 0, 0); tv = vec3i(0, 0, 1); fu = lp.x; fv = lp.z; }
  else { tu = vec3i(1, 0, 0); tv = vec3i(0, 1, 0); fu = lp.x; fv = lp.y; }
  let b = c + vec3i(n);
  let u0 = occ(b - tu); let u1 = occ(b + tu); let v0 = occ(b - tv); let v1 = occ(b + tv);
  let a00 = vao(u0, v0, occ(b - tu - tv));
  let a10 = vao(u1, v0, occ(b + tu - tv));
  let a01 = vao(u0, v1, occ(b - tu + tv));
  let a11 = vao(u1, v1, occ(b + tu + tv));
  let a = mix(mix(a00, a10, fu), mix(a01, a11, fu), fv);
  return mix(0.42, 1.0, a);
}

fn shadowT(pv: vec3f, dir: vec3f, maxT: f32) -> vec3f {
  let h = trace(pv, dir, maxT, false);
  if (h.hit) { return vec3f(0.0); }
  return h.tint;
}

// 0 = under a roof/ceiling/canopy, 1 = open sky (uses the rain heightmap; walls look at the column in front of them)
fn skyOpen(pw: vec3f, n: vec3f) -> f32 {
  let q = pw + vec3f(n.x, 0.0, n.z) * 0.6;
  let ci = vec2i(floor(q.xz / u.dims.w));
  if (ci.x < 0 || ci.y < 0 || ci.x >= i32(u.dims.x) || ci.y >= i32(u.dims.z)) { return 1.0; }
  let top = hmap[u32(ci.x) + u32(ci.y) * u32(u.dims.x)];
  return 1.0 - smoothstep(pw.y + 0.2, pw.y + 0.6, top);
}
fn clouds(pw: vec3f) -> f32 {
  let t = u.bdims.w;
  let p = pw.xz * 0.045 + vec2f(t * 0.012, -t * 0.03 - t * u.misc.w * 0.004);
  return smoothstep(0.35, 0.75, vnoise(p) * 0.65 + vnoise(p * 2.7) * 0.35);
}
fn lightAt(pw: vec3f, pv: vec3f, n: vec3f, ao: f32, doShadow: bool) -> vec3f {
  let open = skyOpen(pw, n);
  var L = u.skyCol.rgb * (0.62 + 0.38 * n.y) * ao * mix(0.42, 1.0, open);
  let ndl = dot(n, u.sunDir.xyz);
  if (ndl > 0.0) {
    var s = vec3f(1.0);
    if (u.sunDir.w > 0.5) { s = shadowT(pv, u.sunDir.xyz, 700.0) * (1.0 - 0.55 * clouds(pw)); }
    L += u.sunCol.rgb * ndl * s;
  }
  L += vec3f(0.75, 0.82, 1.0) * u.water.w * (0.35 + 0.65 * max(n.y, 0.0)) * ao * 2.5;
  let nl = i32(u.misc.x);
  for (var i = 0; i < 24; i++) {
    if (i >= nl) { break; }
    if (all(pw >= u.lampMin[i].xyz) && all(pw <= u.lampMax[i].xyz)) {
      let lv = u.lampPos[i].xyz - pw;
      let d = max(length(lv), 0.05);
      let att = pow(clamp(1.0 - d / u.lampPos[i].w, 0.0, 1.0), 2.0);
      L += u.lampCol[i].rgb * max(dot(n, lv / d), 0.0) * att * (0.55 + 0.45 * ao);
    }
  }
  if (u.flashPos.w > 0.5) {
    let lv = u.flashPos.xyz - pw;
    let d = max(length(lv), 0.05);
    let l = lv / d;
    let cs = dot(-l, u.flashDir.xyz);
    if (cs > u.flashDir.w && d < 14.0) {
      let ndl2 = max(dot(n, l), 0.0);
      if (ndl2 > 0.0) {
        let spot = smoothstep(u.flashDir.w, u.flashDir.w + 0.06, cs);
        var s2 = vec3f(1.0);
        if (doShadow) { s2 = shadowT(pv, l, d / u.dims.w - 1.0); }
        L += vec3f(1.0, 0.93, 0.8) * 9.0 * spot * ndl2 * s2 / (1.0 + d * d * 0.18);
      }
    }
  }
  return L;
}

fn finish(c: vec3f) -> vec3f {
  return pow(aces(c * u.misc.y), vec3f(1.0 / 2.2));
}

struct VO { @builtin(position) pos: vec4f, @location(0) ndc: vec2f };
@vertex fn vsFull(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.ndc = p[i];
  return o;
}

struct FO { @location(0) col: vec4f, @builtin(frag_depth) depth: f32 };
@fragment fn fsMain(i: VO) -> FO {
  let a = u.invVP * vec4f(i.ndc, 0.0, 1.0);
  let b = u.invVP * vec4f(i.ndc, 1.0, 1.0);
  let roW = a.xyz / a.w;
  let rdW = normalize(b.xyz / b.w - roW);
  let vs = u.dims.w;
  let rov = roW / vs;
  let cut = u.skyCol.w > 0.5;
  let h = trace(rov, rdW, 5000.0, cut);
  var col = mix(u.fogCol.rgb, u.skyCol.rgb * 1.5 + u.fogCol.rgb * 0.3, clamp(rdW.y * 2.0, 0.0, 1.0)) + u.sunCol.rgb * 0.25 * pow(max(dot(rdW, u.sunDir.xyz), 0.0), 12.0);
  var tW = 1e4;
  var pw = roW + rdW * 300.0;
  var usePlane = !h.hit;
  if (h.hit && rdW.y < -0.0005) {
    let tg0 = (0.6 - roW.y) / rdW.y;
    let g0 = roW + rdW * tg0;
    if (tg0 < h.t * vs && (g0.x < 0.0 || g0.z < 0.0 || g0.x > u.dims.x * vs || g0.z > u.dims.z * vs)) { usePlane = true; }
  }
  if (usePlane && rdW.y < -0.0005) {
    // the ground keeps going past the playable area: lane along x, grass elsewhere
    let tg = (0.6 - roW.y) / rdW.y;
    let gp = roW + rdW * tg;
    let lane = gp.z > 23.0 && gp.z < 29.0;
    var gm = 1u;
    if (lane) { gm = 3u; }
    if ((gp.z > 22.6 && gp.z < 23.0) || (gp.z > 29.0 && gp.z < 29.4)) { gm = 13u; }
    if ((gp.z > 23.3 && gp.z < 23.4) || (gp.z > 28.6 && gp.z < 28.7)) { gm = 60u; }
    if (!lane && ((gp.z > 18.0 && gp.z < 22.6) || (gp.z > 29.4 && gp.z < 34.0))) { gm = 4u; }
    let up = vec3f(0.0, 1.0, 0.0);
    var alb = pal[gm].rgb * pattern(patOf(gm), gp, up, vec3i(floor(gp / vs)));
    if (gm == 1u) { alb *= vec3f(0.5, 0.58, 0.46); }
    alb *= mix(1.0, 0.78, u.water.z);
    col = alb * lightAt(gp, gp / vs + up, up, 1.0, false);
    tW = tg; pw = gp;
  }
  if (h.hit && !usePlane) {
    tW = h.t * vs;
    let pvh = rov + rdW * h.t;
    pw = pvh * vs;
    let m = h.m;
    let f = flagOf(m);
    let pat = patOf(m);
    var alb = pal[m].rgb;
    if (pat > 0.5) {
      alb *= pattern(pat, pw, h.n, h.c);
    } else if (f == 4.0 && m != 31u && m != 44u) {
      let tc = vec3i(vec3f(floor(pw.x / 0.35), floor(pw.y / 0.15), floor(pw.z / 0.3)));
      alb *= 0.84 + 0.3 * hash3(tc);
      alb *= 0.95 + 0.1 * hash3(h.c);
    } else {
      alb *= 0.86 + 0.26 * hash3(h.c);
    }
    alb *= mix(1.0, 0.78, u.water.z * max(h.n.y, 0.0));
    let ao = aoAt(h.c, h.n, pvh);
    let pv = pvh + h.n * 0.02;
    col = alb * lightAt(pw, pv, h.n, ao, true);
    if (f == 2.0) { col += pal[m].rgb * (0.15 + 5.0 * u.sunCol.w); }
    if (f == 3.0) {
      let r = reflect(rdW, h.n);
      col += u.fogCol.rgb * 0.25 * max(r.y, 0.0);
    }
    col *= h.tint;
    // puddles on wet concrete / asphalt: darker, glossy, reflect the houses around them
    if (u.water.z > 0.5 && h.n.y > 0.5 && (m == 3u || m == 4u || m == 13u || m == 34u) && skyOpen(pw, h.n) > 0.5) {
      let pm = smoothstep(0.56, 0.66, vnoise(pw.xz * 0.45) * 0.7 + vnoise(pw.xz * 2.3) * 0.3);
      if (pm > 0.0) {
        let tt = u.bdims.w;
        let rp = sin(pw.x * 23.0 + tt * 9.0) * sin(pw.z * 19.0 - tt * 7.0);
        let nP = normalize(vec3f(rp * 0.04, 1.0, rp * 0.03));
        let r = reflect(rdW, nP);
        let hr = trace(pv, r, 300.0, false);
        var rc = mix(u.fogCol.rgb, u.skyCol.rgb * 1.5, clamp(r.y, 0.0, 1.0));
        if (hr.hit) {
          let rw = (pv + r * hr.t) * vs;
          rc = pal[hr.m].rgb * lightAt(rw, pv + r * hr.t + hr.n * 0.05, hr.n, 1.0, false);
          if (flagOf(hr.m) == 2.0) { rc += pal[hr.m].rgb * 3.0 * u.sunCol.w; }
        }
        let fr = 0.1 + 0.5 * pow(1.0 - max(-rdW.y, 0.0), 3.0);
        col = mix(col, mix(col * 0.5, rc * 0.7, fr), pm * 0.9);
      }
    }
  }
  if (u.water.y > 0.5 && rdW.y < 0.0 && roW.y > u.water.x) {
    let tw = (u.water.x - roW.y) / rdW.y;
    if (tw < tW) {
      let depth = tW - tw;
      let wp = roW + rdW * tw;
      let tt = u.bdims.w;
      let rip = sin(wp.x * 7.0 + tt * 3.1) * sin(wp.z * 6.3 - tt * 2.4) + 0.5 * sin((wp.x + wp.z) * 15.0 + tt * 6.0);
      let nW = normalize(vec3f(rip * 0.07, 1.0, rip * 0.05));
      let Lw = lightAt(wp, wp / vs + vec3f(0.0, 0.3, 0.0), nW, 1.0, false);
      let absorb = exp(-depth * vec3f(2.2, 2.6, 3.2));
      let wcol = vec3f(0.17, 0.14, 0.09) * Lw;
      let fres = 0.03 + 0.97 * pow(1.0 - max(dot(-rdW, nW), 0.0), 5.0);
      col = mix(col * absorb + wcol * (1.0 - absorb), u.fogCol.rgb * 1.1, fres);
      col += vec3f(0.02, 0.022, 0.025) * smoothstep(0.6, 1.4, rip) * (u.skyCol.rgb * 3.0);
      if (u.flashPos.w > 0.5) {
        let lv = normalize(u.flashPos.xyz - wp);
        let hv = normalize(lv - rdW);
        col += vec3f(1.0, 0.95, 0.85) * pow(max(dot(nW, hv), 0.0), 80.0) * 2.0;
      }
      tW = tw; pw = wp;
    }
  }
  // haze lit by the sun: brighter and warmer when looking toward it
  let sunGlow = pow(max(dot(rdW, u.sunDir.xyz), 0.0), 6.0) * u.sunDir.w;
  let fogC = u.fogCol.rgb + u.sunCol.rgb * 0.16 * sunGlow;
  col = mix(col, fogC, 1.0 - exp(-tW * u.fogCol.w));
  var o: FO;
  o.col = vec4f(finish(col), 1.0);
  let clip = u.vp * vec4f(pw, 1.0);
  o.depth = clamp(clip.z / clip.w, 0.0, 1.0);
  return o;
}

fn qrot(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
struct CO { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) col: vec4f };
@vertex fn vsCube(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> CO {
  let inst = insts[ii];
  let face = vi / 6u;
  let k = vi % 6u;
  var NN = array<vec3f, 6>(vec3f(1.0, 0.0, 0.0), vec3f(-1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), vec3f(0.0, -1.0, 0.0), vec3f(0.0, 0.0, 1.0), vec3f(0.0, 0.0, -1.0));
  var UU = array<vec3f, 6>(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0));
  var QQ = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let n = NN[face];
  let uu = UU[face];
  let vv = cross(n, uu);
  let q = QQ[k];
  let lp = (n + uu * q.x + vv * q.y) * 0.5 * inst.size.xyz;
  var wp = inst.pos.xyz + qrot(inst.rot, lp);
  if (inst.col.a > 2.5 && lp.y > 0.0) {
    let sw = sin(u.bdims.w * 2.6 + inst.pos.x * 1.7 + inst.pos.z * 1.3);
    wp.z += (-u.misc.w * 0.004 + 0.02 * sw) * inst.size.y * 2.0;
    wp.x += 0.015 * sw * inst.size.y;
  }
  var o: CO;
  o.pos = u.vp * vec4f(wp, 1.0);
  o.wp = wp;
  o.n = qrot(inst.rot, n);
  o.col = inst.col;
  return o;
}
@fragment fn fsCube(i: CO) -> @location(0) vec4f {
  let n = normalize(i.n);
  let pv = i.wp / u.dims.w + n * 0.6;
  var col = i.col.rgb * lightAt(i.wp, pv, n, 1.0, true);
  if (i.col.a > 1.5 && i.col.a < 2.5) { col += i.col.rgb * 3.0; }
  let d = length(i.wp - u.camPos.xyz);
  col = mix(col, u.fogCol.rgb, 1.0 - exp(-d * u.fogCol.w));
  return vec4f(finish(col), 1.0);
}

struct RO { @builtin(position) pos: vec4f, @location(0) a: f32 };
@vertex fn vsRain(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RO {
  var o: RO;
  let tt = u.bdims.w;
  let fi = f32(ii);
  let h1 = fract(sin(fi * 12.9898) * 43758.5453);
  let h2 = fract(sin(fi * 78.233) * 12345.6789);
  let h3 = fract(sin(fi * 39.425) * 24634.6345);
  let area = u.wind.w;
  let fallH = 10.0;
  let vel = vec3f(u.wind.x * 0.8, -11.0, u.wind.z * 0.8);
  let tf = fract(h3 + tt * 11.0 / fallH) * fallH / 11.0;
  var p = vec3f(u.rainC.x + (h1 * 2.0 - 1.0) * area, fallH, u.rainC.z + (h2 * 2.0 - 1.0) * area) + vel * tf;
  p.x = u.rainC.x - area + fract((p.x - u.rainC.x + area) / (2.0 * area)) * 2.0 * area;
  p.z = u.rainC.z - area + fract((p.z - u.rainC.z + area) / (2.0 * area)) * 2.0 * area;
  let vs = u.dims.w;
  let ci = vec2i(floor(p.xz / vs));
  var top = 0.0;
  if (ci.x >= 0 && ci.y >= 0 && ci.x < i32(u.dims.x) && ci.y < i32(u.dims.z)) {
    top = hmap[u32(ci.x) + u32(ci.y) * u32(u.dims.x)];
  }
  var hidden = p.y < top || u.misc.z < 0.5;
  if (u.water.y > 0.5 && p.y < u.water.x) { hidden = true; }
  let tail = p - vel * 0.05;
  let c0 = u.vp * vec4f(p, 1.0);
  let c1 = u.vp * vec4f(tail, 1.0);
  let s0 = c0.xy / c0.w;
  let s1 = c1.xy / c1.w;
  let dv = s1 - s0;
  let dl = max(length(dv), 1e-5);
  let dir = dv / dl;
  let perp = vec2f(-dir.y, dir.x) * 0.0018;
  var E = array<f32, 6>(0.0, 1.0, 1.0, 0.0, 1.0, 0.0);
  var S = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0);
  let k = vi % 6u;
  let cc = mix(c0, c1, E[k]);
  o.pos = vec4f(cc.xy + perp * S[k] * cc.w, cc.z, cc.w);
  if (hidden) { o.pos = vec4f(3.0, 3.0, 0.5, 1.0); }
  o.a = 0.10 + 0.14 * h1;
  return o;
}
@vertex fn vsSplash(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RO {
  var o: RO;
  let tt = u.bdims.w;
  let fi = f32(ii) + 7.0;
  let h1 = fract(sin(fi * 91.17) * 43758.5453);
  let h2 = fract(sin(fi * 17.31) * 24634.6345);
  let h3 = fract(sin(fi * 53.71) * 12345.6789);
  let life = fract(h3 + tt * 2.2);
  let cyc = floor(h3 + tt * 2.2);
  let area = u.wind.w;
  let jx = fract(h1 + cyc * 0.618);
  let jz = fract(h2 + cyc * 0.381);
  let p0 = vec2f(u.rainC.x + (jx * 2.0 - 1.0) * area, u.rainC.z + (jz * 2.0 - 1.0) * area);
  let vs = u.dims.w;
  let ci = vec2i(floor(p0 / vs));
  var y = 0.6;
  if (ci.x >= 0 && ci.y >= 0 && ci.x < i32(u.dims.x) && ci.y < i32(u.dims.z)) { y = hmap[u32(ci.x) + u32(ci.y) * u32(u.dims.x)]; }
  if (u.water.y > 0.5) { y = max(y, u.water.x); }
  let r = 0.03 + life * 0.09;
  var Q = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let q = Q[vi % 6u];
  let wp = vec3f(p0.x + q.x * r, y + 0.015 + life * 0.03, p0.y + q.y * r);
  o.pos = u.vp * vec4f(wp, 1.0);
  if (u.misc.z < 0.5) { o.pos = vec4f(3.0, 3.0, 0.5, 1.0); }
  o.a = 0.35 * (1.0 - life);
  return o;
}
@fragment fn fsRain(i: RO) -> @location(0) vec4f {
  let c = finish(u.fogCol.rgb * 1.35 + vec3f(u.water.w * 2.0));
  return vec4f(c, i.a);
}
`;
