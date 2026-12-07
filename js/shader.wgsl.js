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
  lampPos: array<vec4f, 12>,
  lampCol: array<vec4f, 12>,
  lampMin: array<vec4f, 12>,
  lampMax: array<vec4f, 12>,
};
struct Inst { pos: vec4f, size: vec4f, rot: vec4f, col: vec4f };

@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<uniform> pal: array<vec4f, 48>;
@group(0) @binding(2) var vox: texture_3d<u32>;
@group(0) @binding(3) var brk: texture_3d<u32>;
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

fn vget(c: vec3i) -> u32 {
  let N = vec3i(u.dims.xyz);
  if (any(c < vec3i(0)) || any(c >= N)) { return 0u; }
  return textureLoad(vox, c, 0).r;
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
  if (p.y < 1.9 || p.y > 3.95) { return false; }
  if (p.x < 8.5 || p.x > 23.5) { return false; }
  if (!((p.z > 21.5 && p.z < 30.0) || p.z < 8.5)) { return false; }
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
    if (textureLoad(brk, cc, 0).r != 0u) {
      let tB = min(tn, tEnd);
      let pf = ro + rd * (t + 1e-3);
      let lo = cc * 8;
      let hi = min(lo + vec3i(8), NI) - vec3i(1);
      var c = clamp(vec3i(floor(pf)), lo, hi);
      var tm = (vec3f(c) + select(vec3f(0.0), vec3f(1.0), pos) - ro) * inv;
      var ft = t;
      var fa = axis;
      for (var j = 0; j < 26; j++) {
        let m = textureLoad(vox, c, 0).r;
        if (m != 0u) {
          let f = pal[m].w;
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
  if (pal[m].w == 1.0) { return 0.0; }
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

fn lightAt(pw: vec3f, pv: vec3f, n: vec3f, ao: f32, doShadow: bool) -> vec3f {
  var L = u.skyCol.rgb * (0.62 + 0.38 * n.y) * ao;
  let ndl = dot(n, u.sunDir.xyz);
  if (ndl > 0.0) {
    var s = vec3f(1.0);
    if (u.sunDir.w > 0.5) { s = shadowT(pv, u.sunDir.xyz, 700.0); }
    L += u.sunCol.rgb * ndl * s;
  }
  L += vec3f(0.75, 0.82, 1.0) * u.water.w * (0.35 + 0.65 * max(n.y, 0.0)) * ao * 2.5;
  let nl = i32(u.misc.x);
  for (var i = 0; i < 12; i++) {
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
  var col = u.fogCol.rgb;
  var tW = 1e4;
  var pw = roW + rdW * 300.0;
  if (h.hit) {
    tW = h.t * vs;
    let pvh = rov + rdW * h.t;
    pw = pvh * vs;
    let m = h.m;
    let f = pal[m].w;
    var alb = pal[m].rgb;
    if (f == 6.0) {
      let tc = vec3i(vec3f(floor(pw.x / 0.3), floor(pw.y / 0.3), floor(pw.z / 0.3)));
      alb *= 0.92 + 0.12 * hash3(tc);
      alb *= 0.97 + 0.06 * hash3(h.c);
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
  col = mix(col, u.fogCol.rgb, 1.0 - exp(-tW * u.fogCol.w));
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
  let wp = inst.pos.xyz + qrot(inst.rot, lp);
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
  if (i.col.a > 1.5) { col += i.col.rgb * 3.0; }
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
@fragment fn fsRain(i: RO) -> @location(0) vec4f {
  let c = finish(u.fogCol.rgb * 1.35 + vec3f(u.water.w * 2.0));
  return vec4f(c, i.a);
}
`;
