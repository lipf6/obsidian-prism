(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.__agCrystalPrismCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';
  const M = Math;

  const PROXIMITY_RADIUS_PX = 105, PROXIMITY_ATTACK_SEC = 0.045, PROXIMITY_RELEASE_SEC = 0.28, WAKE_DURATION_SEC = 0.7;

  const clamp = (v, lo, hi) => M.min(hi, M.max(lo, v));

  const ACCENT_MAP = { mono: 5, monochrome: 5, amber: 4, iris: 3, cobalt: 2, warm: 1, claude: 1, alabaster: 1 };
  function resolveCrystalAccentCode(raw) {
    return ACCENT_MAP[String(raw || '').trim().toLowerCase()] || 0;
  }

  const FALLBACK_SPECTRA = {
    0: ['#4c8df6', '#9b72cb', '#d96570', '#f2b84b'],
    1: ['#c25934', '#d97757', '#e59377', '#f6bd60'],
    2: ['#1d4ed8', '#3186ff', '#5cc6fc', '#8ce0ff'],
    3: ['#6d28d9', '#8b5cf6', '#a58af8', '#ddd6fe'],
    4: ['#b45309', '#d97706', '#f2b84b', '#fde68a'],
    5: ['#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc'],
  };
  const GL_SPECTRA = [
    [[0.298, 0.553, 0.965], [0.608, 0.447, 0.796], [0.851, 0.396, 0.439], [0.949, 0.722, 0.294]],
    [[0.761, 0.349, 0.204], [0.851, 0.467, 0.341], [0.898, 0.576, 0.467], [0.965, 0.741, 0.376]],
    [[0.114, 0.306, 0.847], [0.192, 0.525, 1.0], [0.361, 0.776, 0.988], [0.549, 0.878, 1.0]],
    [[0.427, 0.157, 0.851], [0.545, 0.361, 0.965], [0.647, 0.541, 0.973], [0.867, 0.839, 0.996]],
    [[0.706, 0.325, 0.035], [0.851, 0.467, 0.024], [0.949, 0.722, 0.294], [0.992, 0.902, 0.541]],
    [[0.76, 0.8, 0.865], [0.8317, 0.8617, 0.9133], [0.9033, 0.9233, 0.9617], [0.975, 0.985, 1.01]],
  ];

  // 计算鼠标局部坐标到圆角胶囊轨道的近场权重 (0..1)
  function computeProximityFactor(localX, localY, width, height, radius = PROXIMITY_RADIUS_PX) {
    if (!Number.isFinite(localX) || !Number.isFinite(localY) || localX < -2000 || localY < -2000) return 0;
    const w = M.max(2, Number(width) || 0), h = M.max(2, Number(height) || 0), r = M.max(1, Number(radius) || PROXIMITY_RADIUS_PX);
    const capR = M.min(w, h) * 0.5, cx = localX - w * 0.5, cy = localY - h * 0.5;
    const dx = M.max(0, M.abs(cx) - M.max(0, w * 0.5 - capR)), dist = M.hypot(dx, M.abs(cy)) - capR;
    if (dist <= 0) return 1;
    if (dist >= r) return 0;
    const u = 1 - dist / r;
    return u * u * (3 - 2 * u);
  }

  // 4 路异步星芒锚点（着色器与 2D 降级共用）
  const GLINT_ANCHORS = [
    { u: 0.17, v: 0.30, freq: 0.2718282, phase: 0.15, wobFreq: 0.0713, wobAmp: 0.55, wobPhase: 0.4, scale: 1.0 },
    { u: 0.41, v: 0.64, freq: 0.3819660, phase: 1.72, wobFreq: 0.0527, wobAmp: 0.62, wobPhase: 2.1, scale: 0.92 },
    { u: 0.63, v: 0.32, freq: 0.2236068, phase: 3.29, wobFreq: 0.0891, wobAmp: 0.48, wobPhase: 4.3, scale: 1.05 },
    { u: 0.83, v: 0.62, freq: 0.3141593, phase: 4.86, wobFreq: 0.0618, wobAmp: 0.58, wobPhase: 5.6, scale: 0.88 },
  ];
  const REDUCED_GLINT_INTENSITY = [0, 0.42, 0.24, 0], TWO_PI = M.PI * 2;

  // 单路星芒强度（纯函数、零分配）
  function glintIntensityAt(a, t) {
    const wob = a.wobAmp * M.sin(t * TWO_PI * a.wobFreq + a.wobPhase);
    const wave = M.sin(t * TWO_PI * a.freq + a.phase + wob);
    return wave > 0 ? M.pow(wave, 16) : 0;
  }

  function fillGlintIntensities(timeSec, reduceMotion, out) {
    if (reduceMotion) { for (let i = 0; i < 4; i++) out[i] = REDUCED_GLINT_INTENSITY[i]; return out; }
    const t = M.max(0, Number(timeSec) || 0);
    for (let i = 0; i < 4; i++) out[i] = glintIntensityAt(GLINT_ANCHORS[i], t);
    return out;
  }

  function evaluateDeterministicGlints(timeSec, reduceMotion = false) {
    const t = M.max(0, Number(timeSec) || 0);
    return GLINT_ANCHORS.map((a, idx) => ({ u: a.u, v: a.v, scale: a.scale, intensity: reduceMotion ? REDUCED_GLINT_INTENSITY[idx] : glintIntensityAt(a, t) }));
  }

  function createShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(sh) || 'shader compile error';
      gl.deleteShader(sh);
      throw new Error(err);
    }
    return sh;
  }

  const VS_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const FS_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_dpr;
uniform float u_time;
uniform float u_dark;
uniform vec2 u_pointer;
uniform float u_proximity;
uniform float u_reduce;
uniform vec4 u_glints;
uniform vec4 u_glintU;
uniform vec4 u_glintV;
uniform vec2 u_wake;
uniform float u_accent;
uniform float u_ambient;
uniform vec3 u_sp0;
uniform vec3 u_sp1;
uniform vec3 u_sp2;
uniform vec3 u_sp3;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 网格空间 Voronoi：3x3 邻域 + inversesqrt 无分支提速
void fVor(vec2 p, out vec2 cId, out vec2 nbId, out vec2 eN, out float eD) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.12 + 0.76 * hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; }
    }
  }
  cId = n + mg;
  nbId = cId;
  eN = vec2(1.0, 0.0);
  eD = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = 0.12 + 0.76 * hash22(n + g);
      vec2 r = g + o - f;
      vec2 dr = r - mr;
      float d2 = dot(dr, dr);
      if (d2 > 0.00001) {
        vec2 nn = dr * inversesqrt(d2);
        float d = dot(0.5 * (mr + r), nn);
        if (d < eD) { eD = d; eN = nn; nbId = n + g; }
      }
    }
  }
}

float sdCap(vec2 p, vec2 hs, float r) {
  vec2 q = abs(p) - (hs - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float etchedLockMask(vec2 q, float halfStroke, float aa) {
  float dBody = abs(sdCap(q - vec2(0.0, -2.65), vec2(3.6, 2.45), 1.2)) - halfStroke;
  vec2 qs = q - vec2(0.0, 1.5);
  float dSh = (qs.y >= 0.0 ? abs(length(qs) - 2.25) : length(vec2(abs(qs.x) - 2.25, max(0.0, -0.2 - q.y)))) - halfStroke;
  float dKey = length(q - vec2(0.0, -2.55)) - 0.75;
  return 1.0 - smoothstep(-aa, aa, min(min(dBody, dSh), dKey));
}

// CPU 预传四色停点无分支插值
vec3 cSp(float t) {
  float s = clamp(t, 0.0, 1.0) * 3.0;
  vec3 a = mix(u_sp0, u_sp1, clamp(s, 0.0, 1.0));
  vec3 b = mix(a, u_sp2, clamp(s - 1.0, 0.0, 1.0));
  return mix(b, u_sp3, clamp(s - 2.0, 0.0, 1.0));
}

// 冰透明度梯度色带：TIR 暗渊 -> 冷钢灰 -> 冰透银白 -> 刀锋纯白
vec3 iRmp(float l, float dk) {
  vec3 a = dk > 0.5 ? vec3(0.036, 0.036, 0.044) : vec3(0.25, 0.28, 0.34);
  vec3 st = dk > 0.5 ? vec3(0.38, 0.43, 0.53) : vec3(0.63, 0.69, 0.78);
  vec3 ic = dk > 0.5 ? vec3(0.84, 0.88, 0.95) : vec3(0.90, 0.93, 0.975);
  vec3 wh = vec3(1.02, 1.03, 1.05);
  l = clamp(l, 0.0, 1.2);
  if (l < 0.42) return mix(a, st, smoothstep(0.0, 0.42, l));
  if (l < 0.85) return mix(st, ic, smoothstep(0.42, 0.85, l));
  return mix(ic, wh, clamp((l - 0.85) / 0.35, 0.0, 1.0));
}

void main() {
  vec2 cr = max(u_res, vec2(4.0));
  vec2 px = (vUv - 0.5) * cr;
  vec2 hs = cr * 0.5;
  float capR = min(hs.x, hs.y);
  float dpr = max(1.0, u_dpr);
  float dk = u_dark;

  float sdf = sdCap(px, hs, capR);
  float edgeAa = max(0.65, 0.95 / dpr);
  float alphaMask = 1.0 - smoothstep(-edgeAa, edgeAa, sdf + 0.35 / dpr);
  if (alphaMask < 0.002) {
    fragColor = vec4(0.0);
    return;
  }
  float rimD = max(0.0, -sdf);

  // ── 1. 各向异性 Voronoi 大切面 ──
  float ch = cr.y * 0.66;
  float cw = ch * 2.2;
  float sh = 0.38;
  vec2 gp = vec2(px.x / cw + (px.y / ch) * sh, px.y / ch) + vec2(3.17, 1.41);
  vec2 cId; vec2 nbId; vec2 eNg; float eDg;
  fVor(gp, cId, nbId, eNg, eDg);
  vec2 eNp = vec2(eNg.x / cw, eNg.x * sh / ch + eNg.y / ch);
  float eSc = max(length(eNp), 1e-5);
  float pxD = eDg / eSc;
  vec2 nE = eNp / eSc;

  float h1 = hash21(cId);
  float h2 = hash21(cId + vec2(17.3, 9.1));
  float h3 = hash21(cId + vec2(5.7, 31.4));

  // ── 2. 宏观主光 ──
  float yN = clamp(px.y / max(1.0, hs.y), -1.0, 1.0);
  float cEn = clamp((abs(px.x) - (hs.x - capR)) / max(1.0, capR), 0.0, 1.0);
  vec3 Nr = vec3(sign(px.x) * cEn * 0.55, yN * 0.62, 1.0);
  vec3 N = normalize(Nr + vec3((h1 - 0.5) * 1.10, (h2 - 0.5) * 0.70, 0.0));
  const vec3 V = vec3(0.0, 0.0, 1.0);
  const vec3 Lk = vec3(-0.382012, 0.623283, 0.683601);
  const vec3 Hk = vec3(-0.207807, 0.339053, 0.915843);
  const vec2 LkXY = vec2(-0.522670, 0.852535);
  vec3 rD = refract(-V, N, 1.0 / 1.54);

  float crn = smoothstep(-0.20, 0.80, yN);
  float pav = smoothstep(-0.15, -0.95, yN);
  float lit = clamp((dot(N, Lk) - 0.62) * 2.6, -1.0, 1.0);
  float inr = sin((px.x + rD.x * 42.0) * 0.040 + (px.y + rD.y * 30.0) * 0.11 + 1.3);
  float lum = 0.48 + 0.34 * crn + 0.30 * lit + 0.09 * inr - 0.10 * pav;
  float dyC = (yN - 0.58) * 5.0;
  lum += exp(-dyC * dyC) * (0.20 + 0.12 * lit);

  float tSl = smoothstep(0.50, 0.85, h3) * smoothstep(0.15, -0.35, lit + 0.2 * crn);
  float tir = clamp(pav * (0.30 + 0.75 * tSl), 0.0, 1.0);
  lum = mix(lum, lum * 0.10, tir * (dk > 0.5 ? 0.92 : 0.70));

  vec3 col = iRmp(lum, dk);
  float cZ = (1.0 - crn) * (1.0 - pav) * smoothstep(0.30, 0.70, lum);
  vec3 cT = u_accent > 4.5
    ? vec3(0.84, 0.87, 0.92)
    : (u_accent > 0.5 ? mix(vec3(0.82, 0.85, 0.90), cSp(0.55), 0.55) : vec3(0.72, 0.82, 0.97));
  col = mix(col, cT * (0.55 + 0.5 * lum), cZ * (dk > 0.5 ? 0.22 : 0.16) * (0.35 + 0.65 * u_ambient));
  float hk1 = max(dot(N, Hk), 0.0), hk2 = hk1 * hk1, hk4 = hk2 * hk2, hk8 = hk4 * hk4, hk16 = hk8 * hk8;
  col += vec3(0.92, 0.95, 1.0) * (hk16 * hk16 * hk4 * hk2) * (dk > 0.5 ? 0.42 : 0.28);

  // ── 3. 内部斜棱带 ──
  if (u_ambient > 0.01) {
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float cx = (k == 0 ? 0.27 : (k == 1 ? 0.555 : 0.775)) - 0.5;
      float st = (k == 0 ? 1.0 : (k == 1 ? 0.78 : 0.56)) * u_ambient;
      float d = (px.x + rD.x * 16.0) - cx * cr.x - px.y * (0.80 + 0.12 * fk);
      float vf = 1.0 - smoothstep(0.55, 0.95, abs(yN));
      vec3 tn = u_accent > 4.5
        ? vec3(0.86, 0.89, 0.94)
        : (u_accent > 0.5
          ? cSp(d < 0.0 ? 0.28 : 0.72)
          : (d < 0.0 ? vec3(0.50, 0.68, 1.00) : vec3(0.68, 0.58, 0.98)));
      col = mix(col, tn * (0.62 + 0.40 * clamp(lum, 0.0, 1.0)), 0.15 * exp(-d * d / 4.5) * vf * st);
      col += vec3(0.86, 0.90, 0.98) * exp(-d * d / 1.2) * vf * st * 0.08;
    }
  }

  // ── 4. 刀锋菲涅尔棱线 ──
  vec3 Nb = normalize(vec3(nE * 0.45, 0.89) + vec3(Nr.xy * 0.12, 0.0));
  float rs1 = max(dot(Nb, Hk), 0.0), rs2 = rs1 * rs1, rs4 = rs2 * rs2;
  float rSp = rs4 * rs4 * rs4;
  float fM = 0.55 + 0.45 * yN * yN;
  float eG = mix(0.18, 1.0, step(0.32, hash21(cId + nbId)));
  float aaPx = max(0.75, 1.15 / dpr);
  float bld = 1.0 - smoothstep(max(0.0, 0.85 - aaPx), 0.85 + aaPx, pxD);
  float hr = 1.0 - smoothstep(0.0, 0.55 + aaPx, pxD);
  col += vec3(0.96, 0.98, 1.0) * bld * rSp * eG * fM * (dk > 0.5 ? 0.92 : 0.68);
  col *= 1.0 - hr * (1.0 - rSp) * eG * (dk > 0.5 ? 0.20 : 0.12);

  // ── 5. 近场追光 + 柯西色散 ──
  if (u_proximity > 0.004) {
    vec2 dp = px - u_pointer;
    float sp0 = 1.0 - smoothstep(0.0, max(cr.y * 3.0, 84.0), length(dp * vec2(0.85, 1.2)));
    float sp = sp0 * sqrt(sp0);
    float rc = u_proximity * (0.22 + 0.78 * sp);
    vec3 Lp = normalize(vec3(-dp, capR * 2.6));
    vec3 Hp = normalize(Lp + V);
    float hp1 = max(dot(N, Hp), 0.0), hp2 = hp1 * hp1, hp4 = hp2 * hp2, hp8 = hp4 * hp4;
    col += vec3(0.94, 0.97, 1.0) * ((hp8 * hp8 * hp8 * hp2) * 0.42 + sp * 0.10) * rc;
    float fiM = smoothstep(0.60, 0.95, dot(N, Lp)) * (0.30 + 0.70 * h2);
    vec3 fi = cSp(fract(h1 * 1.7 + dot(N.xy, Lp.xy) * 1.4 + 0.2));
    col = mix(col, col * mix(vec3(1.0), fi * 1.55, 0.40), fiM * rc * (u_accent > 4.5 ? 0.18 : 0.38));
    float el1 = max(dot(Nb, Hp), 0.0), el2 = el1 * el1, el4 = el2 * el2;
    float eL = el4 * el4 * el1 * eG;
    float fT = (pxD - 0.55) / 2.2;
    float fMk = smoothstep(0.0, 0.12, fT) * (1.0 - smoothstep(0.82, 1.0, fT));
    col += cSp(fT) * fMk * eL * rc * (u_accent > 4.5 ? 0.25 : 1.0) * (0.6 + 0.8 * sp) * (dk > 0.5 ? 1.70 : 1.25);
    col += vec3(1.0) * bld * eL * rc * 0.55;
  }

  // ── 6. 4 路异步冷白十字星芒 ──
  for (int i = 0; i < 4; i++) {
    float gi = u_glints[i] * u_ambient;
    if (gi > 0.01) {
      vec2 g = px - vec2((u_glintU[i] - 0.5) * cr.x, (0.5 - u_glintV[i]) * cr.y);
      vec2 rg = vec2(g.x * 0.956 - g.y * 0.292, g.x * 0.292 + g.y * 0.956);
      float sx = abs(rg.x);
      float sy = abs(rg.y);
      float spX = exp(-rg.y * rg.y * 2.4) * exp(-sx * 0.24);
      float spY = exp(-rg.x * rg.x * 2.4) * exp(-sy * 0.40);
      float co = exp(-dot(g, g) * 0.42) + exp(-length(g) * 0.55) * 0.30;
      float tM = u_accent > 4.5 ? 0.0 : 0.70;
      vec3 tX = mix(vec3(1.0), cSp(fract(sx * 0.085 + float(i) * 0.23)) * 1.25, smoothstep(2.5, 7.0, sx) * tM);
      vec3 tY = mix(vec3(1.0), cSp(fract(sy * 0.120 + float(i) * 0.31)) * 1.25, smoothstep(2.0, 5.0, sy) * tM);
      col += (vec3(0.96, 0.98, 1.0) * co * 1.20 + tX * spX * 0.78 + tY * spY * 0.62) * gi * (dk > 0.5 ? 1.15 : 0.80);
    }
  }

  // ── 7. 光学唤醒 ──
  if (u_wake.y > 0.001) {
    float d = px.x - (u_wake.x - 0.5) * cr.x - px.y * 0.55;
    col += vec3(0.90, 0.95, 1.0) * (exp(-d * d / 60.0) * 0.55 + exp(-d * d / 1.6) * 0.80) * u_wake.y;
  }

  // ── 8. 胶囊外缘：厚玻璃侧壁暗化 + 内移菲涅尔亮缘（避开 rimD<1px 半透明抗锯齿带防白毛边） ──
  vec2 rN = normalize(vec2(sign(px.x) * max(0.0, abs(px.x) - (hs.x - capR)), px.y) + vec2(0.0001));
  float rL = 0.20 + 0.80 * smoothstep(-0.3, 0.85, dot(rN, LkXY));
  float wS = 1.0 - smoothstep(0.0, 3.2, rimD);
  float rimLine = smoothstep(1.0, 1.8, rimD) * (1.0 - smoothstep(1.8, 3.0, rimD));
  if (dk > 0.5) {
    col *= 1.0 - wS * 0.42;
    col += vec3(0.88, 0.93, 1.0) * rimLine * rL * 0.34;
  } else {
    col *= 1.0 - wS * 0.20;
    col += vec3(1.0) * rimLine * rL * 0.28;
    float tL = smoothstep(0.3, 0.9, rimD) * (1.0 - smoothstep(1.1, 1.1 + aaPx, rimD));
    col = mix(col, vec3(0.47, 0.52, 0.59), tL * 0.72);
  }

  // ── 9. 可调滑块模式 ──
  if (u_reduce > 1.5) {
    float fU = clamp(u_reduce > 3.5 ? (u_reduce - 4.0) : (u_reduce - 2.0), 0.0, 1.0);
    float aM = 1.0 - smoothstep(fU - 0.012, fU + 0.012, vUv.x);
    vec3 sT = u_accent > 4.5 ? vec3(0.90, 0.95, 1.0) : cSp(clamp(vUv.x * 0.82 + 0.08, 0.0, 1.0));

    float tSh = smoothstep(0.14, 0.96, yN);
    float wSh = 1.0 - smoothstep(0.0, 5.2, rimD);
    float dBv = (yN + 0.86) / 0.14;
    float bBv = exp(-dBv * dBv);
    float dCs = max(0.0, vUv.x - fU) / 0.065;
    float kCs = exp(-dCs * dCs);
    float bW = (1.0 - smoothstep(0.0, 1.15 + aaPx, pxD)) * (0.30 + 0.50 * eG);
    float tLq = u_reduce > 3.5 ? 0.0 : u_time * 0.65;
    float w1 = sin(px.x * 0.056 - tLq * 1.15 + sin(px.y * 0.16 + tLq * 0.72) * 1.35);
    float w2 = sin(px.x * 0.094 + px.y * 0.13 + tLq * 0.84 + h1 * 1.5);
    float lFl = 0.5 + 0.5 * (w1 * 0.58 + w2 * 0.42);
    float lCs = pow(clamp(lFl, 0.0, 1.0), 2.8);
    float dBd = (yN + 0.10 - 0.16 * sin(px.x * 0.044 - tLq)) / 0.48;
    float lBd = exp(-dBd * dBd);
    float lAm = 0.32 + 0.68 * u_ambient;
    vec3 lTn = mix(vec3(0.36, 0.52, 0.82), sT, u_accent > 4.5 ? 0.15 : 0.42);
    vec3 gC;
    if (dk > 0.5) {
      gC = mix(vec3(0.092, 0.108, 0.152), vec3(0.040, 0.048, 0.072), tSh * 0.86);
      gC += vec3(0.030, 0.036, 0.054) * (h1 - 0.5);
      gC += vec3(0.28, 0.36, 0.52) * bW * (0.20 + 0.24 * lFl) * (1.0 - tSh * 0.45);
      gC += lTn * (lCs * 0.22 + lFl * 0.07) * lBd * lAm;
      gC *= 1.0 - wSh * 0.48;
      gC *= 1.0 - kCs * 0.52;
      gC += vec3(0.28, 0.35, 0.48) * bBv * 0.24 * (1.0 - kCs * 0.68);
    } else {
      gC = mix(vec3(0.75, 0.79, 0.87), vec3(0.58, 0.64, 0.74), tSh * 0.78);
      gC += vec3(0.035) * (h1 - 0.5);
      gC -= vec3(0.10, 0.12, 0.16) * bW * 0.24;
      gC += mix(vec3(0.88, 0.94, 1.0), lTn, 0.35) * lCs * lBd * 0.18 * lAm;
      gC *= 1.0 - wSh * 0.20;
      gC *= 1.0 - kCs * 0.24;
      gC += vec3(1.0) * bBv * 0.28;
    }

    float eB = 0.25 + 0.75 * fU;
    float gM = dk > 0.5 ? 1.0 : 0.72;
    vec3 aC = pow(max(col, vec3(0.0)), vec3(1.06)) * (dk > 0.5 ? 1.08 : 1.02);
    float dTr = (yN - 0.52 - N.x * 0.14) / 0.16, tBr = exp(-dTr * dTr);
    float dKn = (yN - 0.62 - N.x * 0.07) / 0.085, tKn = exp(-dKn * dKn);
    float dBn = (yN + 0.72 - N.x * 0.06) / 0.10, bBn = exp(-dBn * dBn);
    aC += vec3(0.95, 0.98, 1.0) * (tBr * 0.12 + tKn * 0.22) * gM;
    aC += mix(vec3(0.72, 0.86, 1.0), sT, 0.50) * bBn * 0.22 * eB * gM;
    aC += vec3(0.96, 0.98, 1.0) * bld * rSp * eG * (dk > 0.5 ? 0.36 : 0.24);
    aC += sT * (0.10 + 0.16 * eB) * (0.40 + 0.60 * crn) * (0.35 + 0.65 * u_ambient) * gM;
    float dEg = max(0.0, fU - vUv.x) / 0.07;
    aC += mix(vec3(0.90, 0.96, 1.0), sT, 0.42) * exp(-dEg * dEg) * aM * (dk > 0.5 ? 0.26 : 0.16);
    col = mix(gC, aC, aM);
  }

  col = max(col, vec3(0.0));
  col = col / (1.0 + col * 0.12);

  vec2 lC = vec2(hs.x - 15.5, 0.0);
  if (u_reduce < 1.5 && abs(px.x - lC.x) < 6.5 && abs(px.y) < 7.2) {
    float lAa = max(0.35, 0.68 / dpr);
    float sM = etchedLockMask(px - (lC + vec2(0.6, -0.8)), 0.625, lAa);
    col = mix(col, dk > 0.5 ? vec3(0.024, 0.031, 0.063) : vec3(0.094, 0.133, 0.227), sM * (dk > 0.5 ? 0.56 : 0.20));
    float eM = etchedLockMask(px - lC, 0.525, lAa);
    col = mix(col, dk > 0.5 ? vec3(0.933, 0.961, 1.0) : vec3(0.149, 0.188, 0.282), clamp(eM * (dk > 0.5 ? (0.54 + u_proximity * 0.28) : (0.50 + u_proximity * 0.224)), 0.0, 1.0));
  }

  col += (hash21(gl_FragCoord.xy + vec2(17.0, 59.0)) - 0.5) * (2.0 / 255.0);
  fragColor = vec4(clamp(col, 0.0, 1.0) * alphaMask, alphaMask);
}`;

  /**
   * 胶囊内壁激光微蚀刻锁印记（磨砂半透明，无任何背景圆球，直接镂刻于右侧晶体内）
   */
  function drawLaserEtchedLock(ctx, cssW, cssH, isDark, proximityFactor) {
    const cx = cssW - 15.5;
    const cy = cssH * 0.5;
    const boost = proximityFactor * 0.28;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawLockPath = (ox, oy) => {
      ctx.beginPath();
      // 锁环拱门
      ctx.arc(cx + ox, cy - 1.5 + oy, 2.25, M.PI, 0, false);
      ctx.lineTo(cx + 2.25 + ox, cy + 0.2 + oy);
      ctx.moveTo(cx - 2.25 + ox, cy - 1.5 + oy);
      ctx.lineTo(cx - 2.25 + ox, cy + 0.2 + oy);
      // 锁体细框
      ctx.roundRect(cx - 3.6 + ox, cy + 0.2 + oy, 7.2, 4.9, 1.2);
      ctx.stroke();
      // 微缩锁芯刻痕
      ctx.beginPath();
      ctx.arc(cx + ox, cy + 2.55 + oy, 0.75, 0, M.PI * 2);
      ctx.fill();
    };

    // 内壁微暗折射投影层
    ctx.strokeStyle = isDark ? 'rgba(6, 8, 16, 0.56)' : 'rgba(24, 34, 58, 0.20)';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 1.25;
    drawLockPath(0.6, 0.8);

    // 激光磨砂银白刻蚀主线
    ctx.strokeStyle = isDark
      ? `rgba(238, 245, 255, ${(0.54 + boost).toFixed(3)})`
      : `rgba(38, 48, 72, ${(0.50 + boost * 0.8).toFixed(3)})`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 1.05;
    drawLockPath(0, 0);

    ctx.restore();
  }

  const GC = new WeakMap();
  const addSt = (g, s) => { for (let i = 0; i < s.length; i += 2) g.addColorStop(s[i], s[i + 1]); return g; };
  const cGrad = (ctx, slot, k, fn) => {
    let c = GC.get(ctx);
    if (!c) GC.set(ctx, (c = Object.create(null)));
    const h = c[slot];
    return h && h.k === k ? h.g : (c[slot] = { k, g: fn() }).g;
  };

  function drawFallback2D(ctx, cssW, cssH, isDark, pointerLocal, proximityFactor, glintIntensities, wakeU, wakeAmp, accentCode = 0, ambientScale = 1, sliderFillRatio = -1) {
    const r = cssH * 0.5, dKey = `${cssH}|${isDark ? 1 : 0}`;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, cssW, cssH, r);
    ctx.clip();

    // 全局明暗梯度（按高度与主题缓存）
    ctx.fillStyle = cGrad(ctx, 'b', dKey, () => addSt(ctx.createLinearGradient(0, 0, 0, cssH), isDark ? [0, '#c4ccd8', 0.22, '#dfe5ee', 0.55, '#8d97a8', 0.85, '#2a2e37', 1, '#0b0b0e'] : [0, '#e9eef5', 0.22, '#f7f9fc', 0.55, '#c9d1dd', 1, '#5d6778']));
    ctx.fillRect(0, 0, cssW, cssH);

    // 确定性斜切长切面：每列一条斜分割线，约 10~12 块
    const cols = M.max(4, M.round(cssW / 52));
    const xs = [];
    for (let i = 0; i <= cols; i++) {
      const jitter = i === 0 || i === cols ? 0 : M.sin(i * 4.7) * 0.18;
      xs.push(((i + jitter) / cols) * cssW);
    }
    const spectrum = FALLBACK_SPECTRA[accentCode] || FALLBACK_SPECTRA[0];
    const lightDirX = -0.53;
    const lightDirY = -0.85;
    const edges = [];

    const facetPoly = (pts, idx, lowerHalf) => {
      const shade = 0.5 + 0.5 * M.sin(idx * 2.37 + 0.8);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath();
      if (shade > 0.55) {
        ctx.fillStyle = `rgba(255, 255, 255, ${((shade - 0.55) * (isDark ? 0.42 : 0.5)).toFixed(3)})`;
      } else {
        const a = (0.55 - shade) * (lowerHalf ? (isDark ? 0.9 : 0.42) : isDark ? 0.32 : 0.16);
        ctx.fillStyle = isDark ? `rgba(9, 9, 11, ${a.toFixed(3)})` : `rgba(40, 50, 70, ${a.toFixed(3)})`;
      }
      ctx.fill();

      if (pointerLocal.x > -2000 && proximityFactor > 0.02) {
        let cx = 0;
        let cy = 0;
        for (const p of pts) {
          cx += p[0];
          cy += p[1];
        }
        cx /= pts.length;
        cy /= pts.length;
        const spot = proximityFactor * M.max(0, 1 - M.hypot(cx - pointerLocal.x, cy - pointerLocal.y) / 95);
        if (spot > 0.05) {
          ctx.save();
          ctx.globalAlpha = spot * 0.22;
          ctx.fillStyle = spectrum[idx % spectrum.length];
          ctx.fill();
          ctx.restore();
        }
      }
    };

    let fIdx = 0;
    for (let i = 0; i < cols; i++) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const midA = cssH * (0.38 + 0.24 * (0.5 + 0.5 * M.sin(i * 3.1 + 1.2)));
      const midB = cssH * (0.38 + 0.24 * (0.5 + 0.5 * M.sin((i + 1) * 3.1 + 1.2)));
      const slant = cssH * 0.35;
      facetPoly([[x0 + slant, 0], [x1 + slant, 0], [x1, midB], [x0, midA]], fIdx++, false);
      facetPoly([[x0, midA], [x1, midB], [x1 - slant, cssH], [x0 - slant, cssH]], fIdx++, true);
      edges.push([x0, midA, x1, midB]);
      edges.push([x0 + slant, 0, x0, midA]);
      edges.push([x0, midA, x0 - slant, cssH]);
    }

    // 棱线：仅朝向主光的棱亮出 ~0.9px 刀锋，其余为几乎不可见的暗细缝
    for (let e = 0; e < edges.length; e++) {
      const [ax, ay, bx, by] = edges[e];
      const len = M.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      const facingLight = M.abs(nx * lightDirX + ny * lightDirY);
      const sel = 0.5 + 0.5 * M.sin(e * 5.13 + 0.7);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      if (facingLight * sel > 0.42) {
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = `rgba(250, 252, 255, ${(0.22 + 0.34 * facingLight * sel).toFixed(3)})`;
      } else {
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = isDark ? 'rgba(9, 9, 11, 0.16)' : 'rgba(60, 70, 90, 0.10)';
      }
      ctx.stroke();
    }

    // 2 条内部斜棱带（随 accentCode 与 ambientScale 联动）
    if (ambientScale > 0.01) {
      ctx.lineWidth = 1.6;
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = 0.14 * ambientScale;
      [0.27, 0.555].forEach((u, k) => {
        const x = u * cssW;
        ctx.strokeStyle = accentCode === 5 ? '#e2e8f0' : spectrum[k === 0 ? 0 : 1];
        ctx.beginPath();
        ctx.moveTo(x + cssH * 0.4, 2);
        ctx.lineTo(x - cssH * 0.4, cssH - 2);
        ctx.stroke();
      });
      ctx.globalAlpha = prevAlpha;
    }

    // 近场追光与唤醒扫光（支持 translate 时复用原点缓存渐变）
    const hasTr = typeof ctx.translate === 'function';
    if (pointerLocal.x > -2000 && proximityFactor > 0.02) {
      const a = 0.28 * proximityFactor;
      if (hasTr) { ctx.save(); ctx.globalAlpha = a; ctx.translate(pointerLocal.x, pointerLocal.y); }
      ctx.fillStyle = hasTr
        ? cGrad(ctx, 'p', '70', () => addSt(ctx.createRadialGradient(0, 0, 0, 0, 0, 70), [0, 'rgba(240,246,255,1)', 1, 'rgba(240,246,255,0)']))
        : addSt(ctx.createRadialGradient(pointerLocal.x, pointerLocal.y, 0, pointerLocal.x, pointerLocal.y, 70), [0, `rgba(240,246,255,${a.toFixed(3)})`, 1, 'rgba(240,246,255,0)']);
      ctx.fillRect(hasTr ? -pointerLocal.x : 0, hasTr ? -pointerLocal.y : 0, cssW, cssH);
      if (hasTr) ctx.restore();
    }
    if (wakeAmp > 0.001) {
      const sx = wakeU * cssW, a = 0.55 * wakeAmp;
      if (hasTr) { ctx.save(); ctx.globalAlpha = a; ctx.translate(sx, 0); }
      ctx.fillStyle = hasTr
        ? cGrad(ctx, 'w', '32', () => addSt(ctx.createLinearGradient(-16, 0, 16, 0), [0, 'rgba(235,244,255,0)', 0.5, 'rgba(235,244,255,1)', 1, 'rgba(235,244,255,0)']))
        : addSt(ctx.createLinearGradient(sx - 16, 0, sx + 16, 0), [0, 'rgba(235,244,255,0)', 0.5, `rgba(235,244,255,${a.toFixed(3)})`, 1, 'rgba(235,244,255,0)']);
      ctx.fillRect(hasTr ? -sx : 0, 0, cssW, cssH);
      if (hasTr) ctx.restore();
    }

    // 异步星芒（尖端微分光，受 ambientScale 调制）
    for (let i = 0; i < 4; i++) {
      const inten = glintIntensities[i] * ambientScale;
      if (inten <= 0.05) continue;
      const a = GLINT_ANCHORS[i];
      const gx = a.u * cssW;
      const gy = a.v * cssH;
      ctx.save();
      ctx.globalAlpha = inten * (isDark ? 0.9 : 0.75);
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(gx - 4.5, gy - 1.2);
      ctx.lineTo(gx + 4.5, gy + 1.2);
      ctx.moveTo(gx - 1.2, gy + 4.5);
      ctx.lineTo(gx + 1.2, gy - 4.5);
      ctx.stroke();
      if (accentCode !== 5) {
        ctx.globalAlpha = inten * 0.5;
        ctx.fillStyle = spectrum[0];
        ctx.fillRect(gx - 7, gy - 2.1, 1, 1);
        ctx.fillStyle = spectrum[3];
        ctx.fillRect(gx + 6, gy + 1.1, 1, 1);
      }
      ctx.restore();
    }

    // 2D 降级滑块分区（按高度与主题缓存空槽与高光渐变）
    if (sliderFillRatio >= 0) {
      const splitX = clamp(sliderFillRatio, 0, 1) * cssW;
      if (splitX < cssW) {
        ctx.fillStyle = cGrad(ctx, 's', dKey, () => addSt(ctx.createLinearGradient(0, 0, 0, cssH), isDark ? [0, '#07090f', 0.45, '#10141f', 0.92, '#141a28', 1, '#263046'] : [0, '#96a2b6', 0.55, '#bcc6d6', 1, '#e4eaf4']));
        ctx.fillRect(splitX, 0, cssW - splitX, cssH);
      }
      if (splitX > 1) {
        ctx.fillStyle = cGrad(ctx, 'g', dKey, () => addSt(ctx.createLinearGradient(0, 0, 0, cssH), [0, 'rgba(255,255,255,.08)', 0.22, isDark ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.24)', 0.42, 'rgba(255,255,255,.02)', 1, 'rgba(255,255,255,0)']));
        ctx.fillRect(0, 0, splitX, cssH);
      }
    }

    // 外缘内缩避开 clip 抗锯齿毛边带
    ctx.beginPath();
    ctx.roundRect(1.25, 1.25, cssW - 2.5, cssH - 2.5, M.max(1, r - 1.25));
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = isDark ? 'rgba(225, 235, 250, 0.20)' : 'rgba(112, 122, 138, 0.65)';
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 挂载 Orchestrator 写实切割白水晶棱镜条。
   * 支持 WebGL2 实时光学着色与 2D 降级；尺寸由 ResizeObserver 缓存，支持 display:none -> visible 的懒尺寸自愈。
   */
  function mountCrystalPrismBar(canvas, options = {}) {
    if (!canvas || !canvas.getContext) return null;

    const getState = typeof options.getState === 'function' ? options.getState : () => ({ isDark: true, prismStrength: 1 });
    let reduceMotion = Boolean(options.reduceMotion);
    const force2D = Boolean(options.force2D);

    let pointerClientX = -9999, pointerClientY = -9999, pointerLocalX = -9999, pointerLocalY = -9999;
    let rectAge = 0, currentProximity = 0, targetProximity = 0, elapsedTime = 0.25, lastCssW = 0, lastCssH = 0, wakeT = -1;
    let hasDrawnFrame = false, lastDrawW = -1, lastDrawH = -1, lastDrawDpr = -1, lastDrawDark = null;
    let lastDrawStrength = -1, lastDrawAccent = -1, lastDrawAmbient = -1, lastDrawReduce = null, lastDrawHideLock = null;
    let lastDrawFillRatio = -1, fillSettleSec = 0, liquidAccumSec = 0, wasLiquidFlow = false, wasProximityActive = false;
    let wasGlintActive = false, wasWaking = false, glintAccumSec = 0, drawCount = 0, skippedCount = 0;
    const glintBuf = new Float32Array(4), lastDrawnGlint = new Float32Array(4);

    let cachedW = 0, cachedH = 0, cachedL = 0, cachedT = 0, hasRect = false, resizeObserver = null;
    const seedSizeFromRect = () => {
      const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
      cachedW = rect ? rect.width : canvas.width || 0;
      cachedH = rect ? rect.height : canvas.height || 0;
      if (rect && rect.width >= 10) { cachedL = rect.left; cachedT = rect.top; hasRect = true; rectAge = 0; }
      return rect;
    };
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (!entry.target || entry.target === canvas) {
            const box = entry.contentRect;
            cachedW = box.width;
            cachedH = box.height;
          }
        }
        hasRect = false;
        rectAge = 999; // 布局变化后下一帧校准指针局部坐标
      });
      const obs = new Set([canvas]);
      const addObs = (el) => { if (el) obs.add(el); };
      addObs(canvas.parentElement);
      try {
        if (typeof canvas.closest === 'function') {
          addObs(canvas.closest('[data-tiling-pane]'));
          addObs(canvas.closest('[data-testid="conversation-view"]'));
        }
        if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
          document.querySelectorAll('[data-testid="sidebar-split"]>div:first-child,[data-testid="aux-pane-split"],.agy-sheet').forEach(addObs);
        }
      } catch {}
      for (const el of obs) {
        try { resizeObserver.observe(el); } catch {}
      }
    }
    seedSizeFromRect();

    let rendererMode = '2d';
    let glState = null;
    let ctx2d = null;

    const initWebGL2 = (gl) => {
      const vs = createShader(gl, gl.VERTEX_SHADER, VS_SRC);
      const fs = createShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog) || 'program link error';
        gl.deleteProgram(prog);
        throw new Error(info);
      }
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const ul = (name) => gl.getUniformLocation(prog, name);
      return {
        gl, prog, buf,
        u: {
          res: ul('u_res'), dpr: ul('u_dpr'), time: ul('u_time'), dark: ul('u_dark'),
          pointer: ul('u_pointer'), proximity: ul('u_proximity'), reduce: ul('u_reduce'),
          glints: ul('u_glints'), glintU: ul('u_glintU'), glintV: ul('u_glintV'),
          wake: ul('u_wake'), accent: ul('u_accent'), ambient: ul('u_ambient'),
          sp: [ul('u_sp0'), ul('u_sp1'), ul('u_sp2'), ul('u_sp3')],
        },
      };
    };

    const readPerfMode = () => {
      const rw = typeof globalThis !== 'undefined' && globalThis.__agPrismRippleWorker;
      if (rw && typeof rw.getPerfMode === 'function') return rw.getPerfMode();
      const h = typeof document !== 'undefined' && document.documentElement;
      const raw = (h && ((h.dataset && h.dataset.agCsPerfMode) || (h.getAttribute && h.getAttribute('data-ag-cs-perf-mode')))) || '';
      const v = String(raw).trim().toLowerCase();
      return v === 'performance' || v === 'quality' || v === 'balanced' ? v : 'balanced';
    };
    if (!force2D) {
      try {
        const pm = readPerfMode();
        const gl = canvas.getContext('webgl2', {
          alpha: true, antialias: pm === 'quality', premultipliedAlpha: true, preserveDrawingBuffer: false,
          powerPreference: pm === 'performance' ? 'low-power' : 'default',
        });
        if (gl) { glState = initWebGL2(gl); rendererMode = 'webgl2'; }
      } catch { glState = null; }
    }

    if (!glState) {
      ctx2d = canvas.getContext('2d');
      if (!ctx2d) return null;
      rendererMode = '2d';
    }

    let contextLost = false;
    const onContextLost = (e) => {
      contextLost = true;
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
    };
    const onContextRestored = () => {
      contextLost = false;
      if (glState && glState.gl) {
        try {
          glState = initWebGL2(glState.gl);
          hasDrawnFrame = false;
        } catch {}
      }
    };
    if (rendererMode === 'webgl2' && typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
    }

    const readPrismStrength = (st) => clamp(Number(st.prismStrength ?? 1), 0, 1);

    // 指针事件时优先复用缓存 rect，避免高频 pointermove 反复触发同步回流
    const syncPointerFromRect = (force = false) => {
      if (pointerClientX < -2000 || pointerClientY < -2000) { pointerLocalX = pointerLocalY = -9999; return; }
      if (!force && hasRect && rectAge < 0.35) { pointerLocalX = pointerClientX - cachedL; pointerLocalY = pointerClientY - cachedT; return; }
      rectAge = 0;
      const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
      if (!rect || rect.width < 10) { hasRect = false; pointerLocalX = pointerLocalY = -9999; return; }
      if (!resizeObserver) { cachedW = rect.width; cachedH = rect.height; }
      cachedL = rect.left; cachedT = rect.top; hasRect = true;
      pointerLocalX = pointerClientX - cachedL; pointerLocalY = pointerClientY - cachedT;
    };

    const invalidateGeometry = () => { hasRect = false; rectAge = 999; syncPointerFromRect(true); hasDrawnFrame = false; };
    const geomWin = typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null;
    if (geomWin) try { geomWin.addEventListener('ag-prism-composer-geom-dirty', invalidateGeometry); } catch {}

    const step = (dtSec = 0.016) => {
      if (rendererMode === 'webgl2' && (contextLost || Boolean(glState?.gl?.isContextLost?.()))) return false;
      const dt = clamp(Number(dtSec) || 0.016, 0.001, 0.08);
      if (!reduceMotion) elapsedTime += dt;

      // 无 ResizeObserver 环境才逐帧读取 rect
      if (!resizeObserver) seedSizeFromRect();
      if (cachedW < 12 || cachedH < 10) return false;

      // 指针静止但页面滚动 / 重排时，低频校准局部坐标
      if (pointerClientX > -2000) {
        rectAge += dt;
        if (rectAge > 0.35) syncPointerFromRect(true);
      }

      const st = getState() || {};
      if (st.reduceMotion !== undefined) reduceMotion = Boolean(st.reduceMotion);
      const isDark = st.isDark !== false;
      const hideLock = Boolean(st.hideLock);
      const fillRatio = hideLock ? clamp(Number(st.fillRatio ?? 1), 0, 1) : -1;
      const fillChanged = M.abs(fillRatio - lastDrawFillRatio) > 0.0008;
      if (fillChanged && hasDrawnFrame) fillSettleSec = 0.24;
      else if (fillSettleSec > 0) fillSettleSec = M.max(0, fillSettleSec - dt);
      const ambientVal = clamp(Number(st.ambientIntensity ?? 1), 0, 1);
      const prismStrengthVal = clamp(readPrismStrength(st) * ambientVal, 0, 1);
      const accentCode = resolveCrystalAccentCode(st.accentTone ?? st.spectrum ?? 'default');
      const cssW = M.round(cachedW * 10) / 10;
      const cssH = M.round(cachedH * 10) / 10;
      lastCssW = cssW;
      lastCssH = cssH;

      targetProximity =
        !reduceMotion && ambientVal > 0.001 && pointerLocalX > -2000
          ? computeProximityFactor(pointerLocalX, pointerLocalY, cssW, cssH, PROXIMITY_RADIUS_PX) * prismStrengthVal
          : 0;
      // 非对称指数平滑：attack ≈45ms / release ≈280ms（按真实 dt；禁动效或关闭氛围光时立即收敛）
      if (reduceMotion || ambientVal <= 0.001) {
        currentProximity = 0;
      } else {
        const tau = targetProximity > currentProximity ? PROXIMITY_ATTACK_SEC : PROXIMITY_RELEASE_SEC;
        currentProximity += (targetProximity - currentProximity) * (1 - M.exp(-dt / tau));
        if (M.abs(targetProximity - currentProximity) < 0.001) currentProximity = targetProximity;
      }

      const maxDpr = readPerfMode() === 'performance' ? 1.0 : 1.5;
      const dpr = M.min(maxDpr, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      const targetW = M.max(4, M.round(cssW * dpr));
      const targetH = M.max(4, M.round(cssH * dpr));

      const glintMotionOff = reduceMotion || ambientVal <= 0.001;
      fillGlintIntensities(elapsedTime, glintMotionOff, glintBuf);
      if (ambientVal <= 0.001) glintBuf.fill(0);

      // 光学唤醒：扫光位置（u 空间）与包络，星芒随扫光依次点亮
      let wakeU = 0;
      let wakeAmp = 0;
      if (wakeT >= 0) {
        if (glintMotionOff) {
          wakeT = -1;
        } else {
          wakeT += dt;
          const p = wakeT / WAKE_DURATION_SEC;
          if (p >= 1) {
            wakeT = -1;
          } else {
            const eased = p < 0.5 ? 2 * p * p : 1 - M.pow(-2 * p + 2, 2) / 2;
            wakeU = -0.1 + 1.2 * eased;
            wakeAmp = M.pow(M.sin(M.PI * p), 0.6) * ambientVal;
            for (let i = 0; i < 4; i++) {
              const d = wakeU - GLINT_ANCHORS[i].u;
              const boost = M.exp(-(d * d) / 0.006) * 0.95;
              if (boost > glintBuf[i]) glintBuf[i] = boost;
            }
          }
        }
      }

      const maxGlint = M.max(glintBuf[0], glintBuf[1], glintBuf[2], glintBuf[3]);
      let maxGlintDelta = 0;
      for (let i = 0; i < 4; i++) {
        const gd = M.abs(glintBuf[i] - lastDrawnGlint[i]);
        if (gd > maxGlintDelta) maxGlintDelta = gd;
      }
      glintAccumSec += dt;
      liquidAccumSec += dt;
      const proximityActive = currentProximity > 0.001;
      const liquidFlowActive = hideLock && !reduceMotion && ambientVal > 0.001 && fillRatio >= 0 && fillRatio < 0.985;
      const liquidDirty = liquidFlowActive && liquidAccumSec >= 0.036;
      const glintVisible = !glintMotionOff && maxGlint > 0.015;
      const glintDirty =
        !glintMotionOff &&
        ((glintVisible && maxGlintDelta > 0.012 && glintAccumSec >= 0.030) || (!glintVisible && wasGlintActive));
      const wakingNow = wakeT >= 0 && wakeAmp > 0.001;
      const paramsChanged = !hasDrawnFrame || canvas.width !== targetW || canvas.height !== targetH || cssW !== lastDrawW || cssH !== lastDrawH || dpr !== lastDrawDpr || isDark !== lastDrawDark || accentCode !== lastDrawAccent || reduceMotion !== lastDrawReduce || hideLock !== lastDrawHideLock || fillChanged || M.abs(ambientVal - lastDrawAmbient) > 0.002 || M.abs(prismStrengthVal - lastDrawStrength) > 0.002;
      const needsRender = paramsChanged || proximityActive || wasProximityActive || glintDirty || liquidDirty || wakingNow || wasWaking;
      if (!needsRender) { skippedCount += 1; return false; }
      if (canvas.width !== targetW || canvas.height !== targetH) { canvas.width = targetW; canvas.height = targetH; }

      if (glState) {
        const { gl, prog, u } = glState;
        gl.viewport(0, 0, targetW, targetH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog);

        gl.uniform2f(u.res, cssW, cssH);
        gl.uniform1f(u.dpr, dpr);
        gl.uniform1f(u.time, elapsedTime);
        gl.uniform1f(u.dark, isDark ? 1.0 : 0.0);
        // 着色器坐标系 y 轴朝上，这里翻转指针 y
        if (pointerLocalX > -2000) {
          gl.uniform2f(u.pointer, pointerLocalX - cssW * 0.5, cssH * 0.5 - pointerLocalY);
        } else {
          gl.uniform2f(u.pointer, -9999, -9999);
        }
        gl.uniform1f(u.proximity, currentProximity);
        gl.uniform1f(u.reduce, hideLock ? (reduceMotion ? 4.0 : 2.0) + fillRatio : (reduceMotion ? 1.0 : 0.0));
        gl.uniform4f(u.glints, glintBuf[0], glintBuf[1], glintBuf[2], glintBuf[3]);
        gl.uniform4f(u.glintU, GLINT_ANCHORS[0].u, GLINT_ANCHORS[1].u, GLINT_ANCHORS[2].u, GLINT_ANCHORS[3].u);
        gl.uniform4f(u.glintV, GLINT_ANCHORS[0].v, GLINT_ANCHORS[1].v, GLINT_ANCHORS[2].v, GLINT_ANCHORS[3].v);
        gl.uniform2f(u.wake, wakeU, wakeAmp);
        gl.uniform1f(u.accent, accentCode);
        gl.uniform1f(u.ambient, ambientVal);
        const spBank = GL_SPECTRA[accentCode] || GL_SPECTRA[0];
        if (typeof gl.uniform3f === 'function') for (let i = 0; i < 4; i++) gl.uniform3f(u.sp[i], spBank[i][0], spBank[i][1], spBank[i][2]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx2d.clearRect(0, 0, cssW, cssH);
        const localCorner =
          pointerLocalX > -2000 ? { x: pointerLocalX, y: pointerLocalY } : { x: -9999, y: -9999 };
        drawFallback2D(ctx2d, cssW, cssH, isDark, localCorner, currentProximity, glintBuf, wakeU, wakeAmp, accentCode, ambientVal, fillRatio);
        if (!hideLock) drawLaserEtchedLock(ctx2d, cssW, cssH, isDark, currentProximity);
      }

      hasDrawnFrame = true; lastDrawW = cssW; lastDrawH = cssH; lastDrawDpr = dpr; lastDrawDark = isDark;
      lastDrawStrength = prismStrengthVal; lastDrawAccent = accentCode; lastDrawAmbient = ambientVal;
      lastDrawReduce = reduceMotion; lastDrawHideLock = hideLock; lastDrawFillRatio = fillRatio;
      wasProximityActive = proximityActive; wasGlintActive = glintVisible; wasLiquidFlow = liquidFlowActive;
      wasWaking = wakingNow; glintAccumSec = 0; liquidAccumSec = 0;
      for (let i = 0; i < 4; i++) lastDrawnGlint[i] = glintBuf[i];
      drawCount += 1;
      return true;
    };

    const isIdle = () => {
      if (!hasDrawnFrame || wakeT >= 0 || fillSettleSec > 0 || currentProximity > 0.001 || targetProximity > 0.001) return false;
      if (reduceMotion || lastDrawAmbient === 0) return true;
      if (wasLiquidFlow) return false;
      fillGlintIntensities(elapsedTime, false, glintBuf);
      return M.max(glintBuf[0], glintBuf[1], glintBuf[2], glintBuf[3]) <= 0.015;
    };

    return {
      step, isIdle,
      isContextLost: () => contextLost || Boolean(glState?.gl?.isContextLost?.()),
      isMotionHot: () => wakeT >= 0 || fillSettleSec > 0 || currentProximity > 0.001 || targetProximity > 0.001 || wasProximityActive || wasWaking || wasLiquidFlow,
      setReduceMotion(flag) {
        const next = Boolean(flag);
        if (reduceMotion !== next) {
          reduceMotion = next;
          if (next) { wakeT = -1; currentProximity = 0; targetProximity = 0; }
          hasDrawnFrame = false;
        }
      },
      invalidate() { hasDrawnFrame = false; },
      invalidateGeometry,
      setPointerClient(clientX, clientY) {
        pointerClientX = Number.isFinite(clientX) ? clientX : -9999;
        pointerClientY = Number.isFinite(clientY) ? clientY : -9999;
        // 仅更新目标位置；近场光强由 step 中的非对称指数平滑逼近，不再瞬时覆盖
        syncPointerFromRect();
      },
      /** 光学唤醒：播放一次约 700ms 自左向右的冷白扫光，星芒依次点亮；reduceMotion 时为空操作 */
      wake() { if (!reduceMotion) wakeT = 0; },
      getDebugState() {
        fillGlintIntensities(elapsedTime, reduceMotion, glintBuf);
        let active = 0;
        for (let i = 0; i < 4; i++) if (glintBuf[i] > 0.05) active++;
        return {
          rendererMode,
          zeroCopy: rendererMode === 'webgl2',
          width: lastCssW,
          height: lastCssH,
          proximityFactor: M.round(currentProximity * 1000) / 1000,
          dispersionActive: currentProximity > 0.05 && lastDrawAccent !== 5,
          accentCode: lastDrawAccent >= 0 ? lastDrawAccent : 0,
          ambientIntensity: lastDrawAmbient >= 0 ? lastDrawAmbient : 1,
          reduceMotion,
          activeGlints: active,
          waking: wakeT >= 0,
          idle: isIdle(),
          drawCount,
          skippedCount,
        };
      },
      dispose() {
        if (geomWin) { try { geomWin.removeEventListener('ag-prism-composer-geom-dirty', invalidateGeometry); } catch {} }
        if (resizeObserver) { try { resizeObserver.disconnect(); } catch {} resizeObserver = null; }
        if (typeof canvas.removeEventListener === 'function') {
          canvas.removeEventListener('webglcontextlost', onContextLost);
          canvas.removeEventListener('webglcontextrestored', onContextRestored);
        }
        if (glState) {
          const { gl, prog, buf } = glState;
          try {
            gl.deleteProgram(prog); gl.deleteBuffer(buf);
            const ext = gl.getExtension('WEBGL_lose_context');
            if (ext) ext.loseContext();
          } catch {}
          glState = null;
        }
        ctx2d = null;
      },
    };
  }

  return {
    PROXIMITY_RADIUS_PX,
    resolveCrystalAccentCode,
    computeProximityFactor,
    evaluateDeterministicGlints,
    mountCrystalPrismBar,
  };
});
