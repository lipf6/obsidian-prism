// Obsidian Prism - Ch7 v5 Vision Director Engine (0 deps, IIFE + CJS)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const cm = G.__agPrismWpOpticsColor || (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) || (typeof require === 'function' ? require('./optics-color.js') : null);
  const {
    APCA_VERSION, PRISM_PERSONAS, SRGB_LUT, clampNum: cl, parseRgb, rgbToHex, rgbTuple,
    rgbBytesToOklabLch, srgbToOklch, oklchToSrgb, maxSrgbC, normHue: normH, hueDistance: hueGap,
    lerpHue, fixDislikedOklch, oklabDeltaE, solveGlowHero, pickGlowWing, computeHueDistributionStats,
    computeSwatchCircularStats, classifyWallpaperPersona, resolveDualPaletteTokens, computeApcaLc, solveApcaSafeReaderAlpha,
  } = cm;
  const { min, max, abs, floor, ceil, round, sqrt, pow, cbrt, hypot } = Math;
  const F32 = Float32Array, F64 = Float64Array, I32 = Int32Array, U8 = Uint8Array;
  const ZONES = ['top', 'left', 'center', 'bottom'], fin = Number.isFinite, isArr = Array.isArray;
  const r2 = (v) => Number(v.toFixed(2)), r3 = (v) => Number(v.toFixed(3)), r4 = (v) => Number(v.toFixed(4));
  const isObj = (x) => x && typeof x === 'object', pk = (c) => ({ rgb: c.slice(), hex: rgbToHex(c), tuple: rgbTuple(c) });

  function clampDims(rgba, w, h) {
    const rw = max(1, floor(Number(w) || 0)), rh = max(1, floor(Number(h) || 0));
    if (!rgba || rgba.length < 16 || rw < 2 || rh < 2) return null;
    const av = rgba.length >> 2, ew = min(rw, av), eh = max(1, min(rh, (av / ew) | 0));
    return ew < 2 || eh < 2 ? null : { ew, eh };
  }

  function computeSmartSubjectYield(focal, lmIn, dockOpen) {
    const f = isObj(focal) ? focal : {}, lm = isObj(lmIn) ? lmIn : {};
    const rFx = fin(Number(f.focalX)) ? Number(f.focalX) : (fin(Number(f.fx)) ? Number(f.fx) : 0.5);
    const rFy = fin(Number(f.focalY)) ? Number(f.focalY) : (fin(Number(f.fy)) ? Number(f.fy) : 0.42);
    const fx = cl(rFx > 1.01 ? rFx / 100 : rFx, 0, 1, 0.5), fy = cl(rFy > 1.01 ? rFy / 100 : rFy, 0, 1, 0.42);
    const vw = max(360, Number(lm.viewportW) || ((Number(lm.seatLeft) || 257) + (Number(lm.seatWidth) || 1183)) || 1440);
    const sbR = cl(cl(Number(lm.sidebarWidth ?? lm.seatLeft), 0, vw * 0.42, vw * 0.2) / vw, 0, 0.35, 0.2);
    const isD = dockOpen !== undefined ? Boolean(dockOpen) : Boolean(lm.dockOpen);
    const focalX = r2(fx < 0.54 ? cl(fx * 100 + cl((0.54 - fx) * sbR * 96, 0, 14, 0), 0, 100, 50) : cl(fx * 100, 0, 100, 50));
    const focalY = r2(cl(fy * 100 < 16 ? 16 + fy * 25 : fy * 100, 0, 100, 42));
    const yieldShiftX = isD ? r2(-(6 + cl((fx - 0.28) / 0.38, 0, 1, 0.5) * 3)) : 0;
    return { focalX, focalY, focalXCss: `${focalX}%`, focalYCss: `${focalY}%`, yieldShiftX, yieldShiftCss: `${yieldShiftX}%`, dockOpen: isD };
  }

  function solveSpatialZoneAlphas(rawZones, isLight) {
    const light = Boolean(isLight), rz = isObj(rawZones) ? rawZones : {}, caps = { top: 0.44, left: 0.38, center: 0.42, bottom: 0.44 }, out = {};
    for (const k of ZONES) {
      const z = isObj(rz[k]) ? rz[k] : { luma: light ? 0.82 : 0.16, clutter: 0.08 };
      const luma = cl(z.luma, 0, 1, light ? 0.82 : 0.16), clutter = cl(z.clutter, 0, 1, 0.08), cap = caps[k];
      const risk = light ? cl((0.72 - luma) / 0.62, 0, 1, 0) : cl((luma - 0.26) / 0.62, 0, 1, 0), busy = cl((clutter - 0.2) / 0.65, 0, 1, 0);
      const need = max(risk * 0.92, busy * (light ? 0.48 : 0.52), risk * 0.68 + busy * 0.34);
      out[k] = { luma: r4(luma), clutter: r4(clutter), alpha: r3(need <= 0.02 ? 0 : cl(need * cap, 0, cap, 0)) };
    }
    return out;
  }

  function analyzeSpatialLuminanceField(rgba, width, height, opts) {
    const light = Boolean(opts?.isLight), d = clampDims(rgba, width, height);
    if (!d) return solveSpatialZoneAlphas(null, light);
    const { ew, eh } = d, st = ew >= 96 && eh >= 54 ? 2 : 1, sw = ceil(ew / st), sh = ceil(eh / st), n = sw * sh;
    const pL = new F32(n), vd = new U8(n);
    for (let sy = 0; sy < sh; sy++) {
      const sR = sy * st * ew, dR = sy * sw;
      for (let sx = 0; sx < sw; sx++) {
        const o = (sR + sx * st) << 2; if (rgba[o + 3] < 20) continue;
        vd[dR + sx] = 1; pL[dR + sx] = 0.2126 * SRGB_LUT[rgba[o]] + 0.7152 * SRGB_LUT[rgba[o + 1]] + 0.0722 * SRGB_LUT[rgba[o + 2]];
      }
    }
    const mk = () => ({ sL: 0, s2: 0, sG: 0, hi: 0, lo: 1, n: 0 });
    const acc = { top: mk(), left: mk(), center: mk(), bottom: mk() };
    const tLim = max(1, ceil(sh * 0.1)), bSt = min(sh - 1, floor(sh * 0.82)), lLim = max(1, ceil(sw * 0.22)), rLim = max(lLim + 1, floor(sw * 0.84));
    const push = (b, lv, g) => { b.sL += lv; b.s2 += lv * lv; b.sG += g; b.n++; if (lv > b.hi) b.hi = lv; if (lv < b.lo) b.lo = lv; };
    for (let y = 0; y < sh; y++) {
      const r0 = y * sw, r1 = y + 1 < sh ? r0 + sw : r0;
      for (let x = 0; x < sw; x++) {
        const i = r0 + x; if (!vd[i]) continue;
        const lv = pL[i], g = abs(pL[x + 1 < sw ? i + 1 : i] - lv) + abs(pL[r1 + x] - lv);
        if (y < tLim) push(acc.top, lv, g);
        if (x < lLim) push(acc.left, lv, g);
        if (y >= bSt) push(acc.bottom, lv, g);
        if (x >= lLim && x < rLim && y >= tLim && y < bSt) push(acc.center, lv, g);
      }
    }
    const raw = {};
    for (const k of ZONES) {
      const b = acc[k];
      if (!b.n) { raw[k] = { luma: light ? 0.82 : 0.16, clutter: 0.06 }; continue; }
      const m = b.sL / b.n, sd = sqrt(max(0, b.s2 / b.n - m * m));
      raw[k] = { luma: r4(light ? m * 0.72 + b.lo * 0.28 : m * 0.72 + b.hi * 0.28), clutter: r4(cl((b.sG / b.n) * 2.4 + sd * 1.35, 0, 1, 0)) };
    }
    return solveSpatialZoneAlphas(raw, light);
  }

  function estimateSpatialZonesFromDna(dna, isLight) {
    const light = Boolean(isLight), d = isObj(dna) ? dna : {};
    const mL = cl(d.meanLuma, 0, 1, light ? 0.8 : 0.16), ed = cl((Number(d.edgeDensity) || 0.04) * 2.5, 0, 1, 0.1);
    const g = isArr(d.gridLuma) ? d.gridLuma : null, c = (r, k) => (g && isArr(g[r]) ? cl(g[r][k], 0, 1, mL) : mL);
    return solveSpatialZoneAlphas({
      top: { luma: cl(d.topRowGlare, 0, 1, (c(0, 0) + c(0, 1) + c(0, 2) + c(0, 3)) * 0.25), clutter: ed },
      left: { luma: (c(0, 0) + c(1, 0) + c(2, 0)) / 3, clutter: ed },
      center: { luma: (c(0, 1) + c(0, 2) + c(1, 1) + c(1, 2) + c(2, 1) + c(2, 2)) / 6, clutter: ed },
      bottom: { luma: (c(2, 0) + c(2, 1) + c(2, 2) + c(2, 3)) * 0.25, clutter: ed },
    }, light);
  }

  function extractDualPaletteFromRgba(rgba, width, height) {
    const fb = { effectiveChroma: 0.01, meanChroma: 0.01, p95Chroma: 0.01, hueConcentration: 0, top2HueCoverage: 0, activeHueCount: 0, achromaticRatio: 1, highSatRatio: 0, vividRatio: 0, persona: 'achromatic-silver', isMonochrome: true, vibrantSeed: [154, 161, 173], mutedSeed: [26, 29, 36] };
    const d = clampDims(rgba, width, height);
    if (!d) return fb;
    const { ew, eh } = d, st = ew >= 96 && eh >= 54 ? 2 : 1, ch = new F32(ceil(ew / st) * ceil(eh / st)), okO = new F64(5);
    const hR = new F64(12), hG = new F64(12), hB = new F64(12), hW = new F64(12), hC = new I32(12), hB24 = new F64(24);
    let vc = 0, cS = 0, mR = 0, mG = 0, mB = 0, mW = 0, hCos = 0, hSin = 0, hWS = 0, achC = 0, hsC = 0, vvC = 0;
    for (let y = 0; y < eh; y += st) {
      const rO = y * ew;
      for (let x = 0; x < ew; x += st) {
        const o = (rO + x) << 2; if (rgba[o + 3] < 20) continue;
        const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
        rgbBytesToOklabLch(r, g, b, okO);
        const oL = okO[0], oA = okO[1], oB = okO[2], oC = min(0.4, okO[3]), h = okO[4];
        const sat = ((r > g ? (r > b ? r : b) : (g > b ? g : b)) - (r < g ? (r < b ? r : b) : (g < b ? g : b))) / 255;
        ch[vc++] = oC; cS += oC;
        if (oC < 0.032) achC++;
        if (oC >= 0.1 || sat >= 0.42) hsC++;
        if (oC >= 0.14 || sat >= 0.58) vvC++;
        const mw = oL >= 0.14 && oL <= 0.9 ? 1.2 : 0.6;
        mR += r * mw; mG += g * mw; mB += b * mw; mW += mw;
        if (oC >= 0.025) {
          hCos += oA; hSin += oB; hWS += oC; hB24[min(23, (h / 15) | 0)] += oC;
          const bn = min(11, (h / 30) | 0), vw = (0.2 + oC * 16) * (oL >= 0.24 && oL <= 0.84 ? 1.35 : 0.65);
          hR[bn] += r * vw; hG[bn] += g * vw; hB[bn] += b * vw; hW[bn] += vw; hC[bn]++;
        }
      }
    }
    if (!vc) return fb;
    const sc = ch.subarray(0, vc); sc.sort();
    const meanChroma = r4(cS / vc), p95Chroma = r4(sc[min(vc - 1, (vc * 0.95) | 0)]);
    const effectiveChroma = r4(meanChroma * 0.55 + sc[min(vc - 1, (vc * 0.88) | 0)] * 0.45);
    const hueConcentration = r4(hWS > 1e-6 ? cl(hypot(hCos, hSin) / hWS, 0, 1, 0) : 0);
    const { top2HueCoverage, activeHueCount } = computeHueDistributionStats(hB24, hWS);
    const achromaticRatio = r4(achC / vc), highSatRatio = r4(hsC / vc), vividRatio = r4(vvC / vc);
    const persona = classifyWallpaperPersona({ meanChroma, p95Chroma, hueConcentration, top2HueCoverage, activeHueCount, achromaticRatio, highSatRatio, vividRatio });
    const isMonochrome = persona === 'achromatic-silver';
    let bB = -1, bS = 0;
    for (let b = 0; b < 12; b++) if (hC[b] && hW[b] > 0) { const s = pow(hC[b], 0.62) * (hW[b] / hC[b]); if (s > bS) { bS = s; bB = b; } }
    const mutedSeed = mW > 0 ? [round(mR / mW), round(mG / mW), round(mB / mW)] : [26, 29, 36];
    const vibrantSeed = bB >= 0 && !isMonochrome ? [round(hR[bB] / hW[bB]), round(hG[bB] / hW[bB]), round(hB[bB] / hW[bB])] : (isMonochrome ? [154, 161, 173] : mutedSeed.slice());
    return { effectiveChroma, meanChroma, p95Chroma, hueConcentration, top2HueCoverage, activeHueCount, achromaticRatio, highSatRatio, vividRatio, persona, isMonochrome, vibrantSeed, mutedSeed };
  }

  const isRed = (h) => { const n = normH(h); return n >= 348 || n <= 26; };
  const isGrn = (h) => { const n = normH(h); return n >= 118 && n <= 165; };
  const isRG = (a, b) => (isRed(a) && isGrn(b)) || (isGrn(a) && isRed(b));
  const clnH = (h, c) => fixDislikedOklch(0.74, c || 0.17, h, { strict: true }).H;

  function expandJewelHues(anchorH) {
    const h = clnH(anchorH, 0.175);
    const raw = (h >= 348 || h < 24) ? [h, normH(h + 26), normH(h - 26), normH(h + 52)]
      : h < 76 ? [h, normH(h - 24), min(70, h + 18), normH(h + 184)] : h < 92 ? [h, 48, 212, 326]
      : h < 185 ? [h, normH(h + 26), normH(h + 56), 62] : h < 264 ? [h, normH(h - 28), normH(h + 36), 54]
      : h < 312 ? [h, normH(h + 32), normH(h - 34), 44] : [h, normH(h + 28), normH(h - 32), 60];
    const out = [h], ok = (c) => out.every((p) => hueGap(c, p) >= 22 && !isRG(c, p));
    for (let k = 1; k < raw.length; k++) {
      const sd = raw[k], dir = k % 2 ? 1 : -1; let x = clnH(sd, 0.17);
      if (!ok(x)) {
        let f = null;
        for (let s = 1; s <= 12 && f === null; s++) { const c = clnH(normH(sd + dir * s * 28), 0.17); if (ok(c)) f = c; }
        for (let d = 24; d < 360 && f === null; d += 24) { const c = clnH(normH(h + dir * d), 0.17); if (ok(c)) f = c; }
        if (f !== null) x = f;
      }
      out.push(x);
    }
    return out;
  }

  function orderHuesCyclically(h0, rest) {
    if (rest.length <= 1) return [h0, ...rest];
    const [a, b, c] = rest, ps = rest.length === 2 ? [[a, b], [b, a]] : [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
    let best = ps[0], bC = Infinity;
    for (let i = 0; i < ps.length; i++) {
      let p = h0, cost = 0;
      for (let j = 0; j < ps[i].length; j++) { const q = ps[i][j]; cost += hueGap(p, q) + (isRG(p, q) ? 240 : 0); p = q; }
      if (cost < bC) { bC = cost; best = ps[i]; }
    }
    return [h0, ...best];
  }

  function solvePrismCh(H, tL, tC, ach, isLight) {
    let h = normH(H), tl = tL, tc = tC;
    if (!ach) { const fx = fixDislikedOklch(tl, tc, h, { strict: true }); h = fx.H; tl = fx.L; tc = fx.C; }
    const lLo = isLight ? (ach ? 0.46 : 0.505) : (ach ? 0.764 : 0.724);
    const lHi = isLight ? (ach ? 0.57 : 0.585) : (ach ? 0.856 : 0.836);
    if (isLight) tc = cl(tc, ach ? 0.055 : 0.13, ach ? 0.095 : 0.19, ach ? 0.075 : 0.155);
    let bL = cl(tl, lLo, lHi, (lLo + lHi) * 0.5), bC = maxSrgbC(bL, h);
    if (bC < tc) {
      let oL = bL, oS = -1, oC = bC;
      for (let k = 0; k <= 16; k++) { const cL = lLo + (lHi - lLo) * (k / 16), mc = maxSrgbC(cL, h), sc = min(mc, tc) - abs(cL - tl) * 0.035; if (sc > oS) { oS = sc; oL = cL; oC = mc; } }
      bL = oL; bC = oC;
    }
    return oklchToSrgb(bL, min(tc, bC), h);
  }

  function derivePrismSpectrumTokens(swatches, activeRimRgb, isLight, isMono, archOrDna) {
    const light = Boolean(isLight);
    const raw = (activeRimRgb ? [activeRimRgb] : []).concat(isArr(swatches) ? swatches.map((s) => (s && s.rgb) || s) : []), oks = [];
    for (let i = 0; i < raw.length; i++) { const rgb = raw[i] ? parseRgb(raw[i], null) : null; if (rgb) oks.push(srgbToOklch(rgb)); }
    const bOk = oks[0] || srgbToOklch([91, 137, 214]), swS = computeSwatchCircularStats(oks), dO = isObj(archOrDna) ? archOrDna : null;
    const persona = classifyWallpaperPersona(dO ? { ...swS, ...dO, ...(dO.chromaProfile || {}) } : swS, light, isMono === true ? true : undefined);
    const anc = bOk.C >= 0.025 ? bOk : (oks.find((o) => o.C >= 0.025) || bOk);
    if (persona === 'achromatic-silver') {
      const w = anc.C >= 0.008 && anc.H >= 25 && anc.H <= 85;
      const ls = light ? (w ? [0.50, 0.53, 0.48, 0.55] : [0.48, 0.52, 0.50, 0.55]) : (w ? [0.84, 0.8, 0.78, 0.8] : [0.8, 0.78, 0.8, 0.84]);
      const cs = light ? [0.065, 0.072, 0.078, 0.068] : (w ? [0.106, 0.114, 0.122, 0.116] : [0.116, 0.122, 0.114, 0.106]);
      const o = (w ? [68, 344, 286, 222] : [222, 286, 344, 68]).map((h, i) => solvePrismCh(h, ls[i], cs[i], true, light));
      return { sp0: pk(o[0]), sp1: pk(o[1]), sp2: pk(o[2]), sp3: pk(o[3]), isMonochrome: true, persona, glow0: pk(o[0]), glow1: pk(o[1]), glow2: pk(o[2]), glow3: pk(o[3]), glowMeta: { mode: 'achromatic-opal', template: 'opal', groundHue: null, deltaH: 180, deltaE: 0.45 } };
    }
    const H0 = clnH(anc.C >= 0.015 ? anc.H : 240, max(anc.C, 0.16)), dH = [H0], mR = dO?.chromaProfile?.realSwatchCount;
    const lim = fin(mR) && mR > 0 ? min(oks.length, mR + 1) : oks.length;
    for (let i = 1; i < lim && dH.length < 4; i++) if (oks[i].C >= 0.026) { const ch = clnH(oks[i].H, max(oks[i].C, 0.15)); if (dH.every((e) => hueGap(e, ch) >= 22)) dH.push(ch); }
    const exp = expandJewelHues(H0); let hues;
    if (dH.length === 1) hues = exp;
    else if (dH.length === 2 && isRG(H0, dH[1])) hues = isRed(H0) ? [H0, 56, 218, dH[1]] : [H0, 218, 56, dH[1]];
    else {
      const u = dH.slice(0, 4), add = (c, g) => { if (u.every((e) => hueGap(e, c) >= g && !isRG(e, c))) u.push(c); };
      for (let k = 1; k < exp.length && u.length < 4; k++) add(exp[k], 22);
      for (const [inc, hi] of [[42, 320], [22, 359]]) for (let s = inc; u.length < 4 && s <= hi; s += inc) add(clnH(normH(H0 + s), 0.16), 20);
      while (u.length < 4) u.push(exp[u.length % exp.length]);
      hues = orderHuesCyclically(u[0], u.slice(1));
    }
    const isM = persona === 'muted-pastel';
    const lVec = light ? (isM ? [0.52, 0.55, 0.51, 0.57] : [0.515, 0.545, 0.51, 0.565]) : (isM ? [0.78, 0.74, 0.8, 0.83] : [0.76, 0.73, 0.78, 0.82]);
    const cVec = light ? (isM ? [0.145, 0.138, 0.142, 0.134] : [0.168, 0.158, 0.162, 0.148]) : (isM ? [0.162, 0.154, 0.158, 0.148] : [0.188, 0.178, 0.182, 0.164]);
    const o = hues.map((h, i) => solvePrismCh(h, lVec[i], cVec[i], false, light));
    const base = { sp0: pk(o[0]), sp1: pk(o[1]), sp2: pk(o[2]), sp3: pk(o[3]), isMonochrome: false, persona };
    if (light) {
      const g = hues.map((h, i) => solvePrismCh(h, [0.51, 0.54, 0.505, 0.56][i], [0.178, 0.164, 0.168, 0.152][i], false, true));
      return { ...base, glow0: pk(g[0]), glow1: pk(g[1]), glow2: pk(g[2]), glow3: pk(g[3]), glowMeta: { mode: 'light-jewel-ink', template: 'jewel', groundHue: r2(H0), deltaH: 0, deltaE: 0.35 } };
    }
    return { ...base, ...deriveBreakoutGlowTokens(dO || swatches, activeRimRgb, base, false) };
  }

  function deriveBreakoutGlowTokens(dnaOrSw, activeRimRgb, prismSpec, isMono) {
    const d = !isArr(dnaOrSw) && isObj(dnaOrSw) ? dnaOrSw : null;
    const sws = isArr(dnaOrSw) ? dnaOrSw : (isArr(d?.swatches) ? d.swatches : []);
    const sp = prismSpec?.sp0 ? prismSpec : derivePrismSpectrumTokens(sws, activeRimRgb, false, isMono, d);
    const gOk = d?.groundOklch && fin(d.groundOklch.L) ? d.groundOklch : srgbToOklch(isArr(d?.groundRgb) ? d.groundRgb : parseRgb(activeRimRgb || sp.sp0.rgb, [91, 137, 214]));
    if (isMono === true || sp.isMonochrome || sp.persona === 'achromatic-silver' || d?.persona === 'achromatic-silver') {
      return { glow0: pk(sp.sp0.rgb), glow1: pk(sp.sp1.rgb), glow2: pk(sp.sp2.rgb), glow3: pk(sp.sp3.rgb), glowMeta: { mode: 'achromatic-opal', template: 'opal', groundHue: null, deltaH: 180, deltaE: oklabDeltaE(sp.sp0.rgb, gOk) } };
    }
    const gCh = gOk.C >= 0.025, gH = gCh ? normH(gOk.H) : normH(srgbToOklch(sp.sp0.rgb).H), gRef = gCh ? gH : null, clG = clnH(gH, max(gOk.C, 0.16));
    const fa = isArr(d?.figureAccents) ? d.figureAccents : (sws.length > 1 && !(d?.chromaProfile?.realSwatchCount < 2) ? sws.slice(1).map((s) => ({ oklch: s.oklch || srgbToOklch(s.rgb || s), areaRatio: 0.08 })) : []);
    const { g0, mode, tpl } = solveGlowHero(gH, gOk, gRef, fa), h0 = g0.ok.H, br0 = lerpHue(clG, h0, 0.16);
    const rot = (b, a) => a.map((x) => normH(b + x));
    const g3 = pickGlowWing(rot(br0, [0, 14, -14, 26, -26, 38, -38, 52]), [g0], gOk, gRef, 0.8, 0.168, clG, 12, h0);
    const g1 = pickGlowWing(rot(h0, [38, -38, 56, -56, 76, -76, 98, -98, 122, -122, 148, -148]), [g0, g3], gOk, gRef, 0.74, 0.188, h0, 46, h0);
    const g2 = pickGlowWing(rot(h0, [-42, 42, -64, 64, -88, 88, -114, 114, -140, 140, 166, -166]), [g0, g1, g3], gOk, gRef, 0.78, 0.184, h0, 72, h0);
    return { glow0: pk(g0.rgb), glow1: pk(g1.rgb), glow2: pk(g2.rgb), glow3: pk(g3.rgb), glowMeta: { mode, template: tpl, groundHue: r2(gH), deltaH: r2(hueGap(h0, gH)), deltaE: g0.dE } };
  }

  const labF = (v) => (v > 216 / 24389 ? cbrt(v) : ((24389 / 27) * (v > 0 ? v : 0) + 16) / 116);
  function extractLab(rgba, width, height, maxW, maxH) {
    const d = clampDims(rgba, width, height); if (!d) return null;
    const { ew: sW, eh: sH } = d, sc = min(1, maxW / sW, maxH / sH), w = max(2, round(sW * sc)), h = max(2, round(sH * sc)), n = w * h;
    const L = new F32(n), A = new F32(n), B = new F32(n), skin = new F32(n), valid = new U8(n), sx = sW / w, sy = sH / h;
    let sL = 0, sA = 0, sB = 0, cnt = 0;
    for (let y = 0; y < h; y++) {
      const sR = min(sH - 1, floor((y + 0.5) * sy)) * sW, dR = y * w;
      for (let x = 0; x < w; x++) {
        const o = (sR + min(sW - 1, floor((x + 0.5) * sx))) * 4; if (rgba[o + 3] < 20) continue;
        const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2], rl = SRGB_LUT[r], gl = SRGB_LUT[g], bl = SRGB_LUT[b];
        const fx = labF(0.4339499 * rl + 0.3762098 * gl + 0.1898403 * bl), fy = labF(0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl), fz = labF(0.0177566 * rl + 0.1094680 * gl + 0.8727755 * bl);
        const dst = dR + x, lv = 116 * fy - 16, av = 500 * (fx - fy), bv = 200 * (fy - fz);
        L[dst] = lv; A[dst] = av; B[dst] = bv; valid[dst] = 1; sL += lv; sA += av; sB += bv; cnt++;
        const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
        skin[dst] = cb >= 77 && cb <= 127 && cr >= 131 && cr <= 175 && r > g && g >= b * 0.75 ? 1.42 : 1;
      }
    }
    return cnt < 4 ? null : { w, h, L, A, B, skin, valid, cnt, mL: sL / cnt, mA: sA / cnt, mB: sB / cnt };
  }

  function blur3x3(src, w, h, tmp, out) {
    for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) tmp[r + x] = (src[r + (x > 0 ? x - 1 : 0)] + src[r + x] * 2 + src[r + (x + 1 < w ? x + 1 : w - 1)]) * 0.25; }
    for (let y = 0; y < h; y++) { const ym = (y > 0 ? y - 1 : 0) * w, yc = y * w, yp = (y + 1 < h ? y + 1 : h - 1) * w; for (let x = 0; x < w; x++) out[yc + x] = (tmp[ym + x] + tmp[yc + x] * 2 + tmp[yp + x]) * 0.25; }
  }

  function analyzeSmartComposition(rgba, w, h, lmIn) {
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? () => performance.now() : () => Date.now(), t0 = now();
    const fb = { focalX: 0.5, focalY: 0.42, saliencyBox: { x: 0.25, y: 0.18, w: 0.5, h: 0.56 }, confidence: 0, objectPositionX: 50, objectPositionY: 42, objectPositionCss: '50% 42%', avoidanceMode: 'center-balanced', elapsedMs: 0 };
    const buf = extractLab(rgba, w, h, 80, 45); if (!buf) return fb;
    const { w: bw, h: bh, L, A, B, skin, valid, mL, mA, mB } = buf, n = bw * bh;
    const tmp = new F32(n), sL = new F32(n), sA = new F32(n), sB = new F32(n), ftM = new F32(n), detM = new F32(n), satM = new F32(n), salM = new F32(n);
    blur3x3(L, bw, bh, tmp, sL); blur3x3(A, bw, bh, tmp, sA); blur3x3(B, bw, bh, tmp, sB);
    let mFt = 1e-4, mDet = 1e-4, mSat = 1e-4;
    for (let y = 0; y < bh; y++) {
      const ym = (y > 0 ? y - 1 : 0) * bw, yc = y * bw, yp = (y + 1 < bh ? y + 1 : bh - 1) * bw;
      for (let x = 0; x < bw; x++) {
        const i = yc + x; if (!valid[i]) continue;
        const dL = sL[i] - mL, dA = sA[i] - mA, dB = sB[i] - mB, ft = dL * dL + dA * dA + dB * dB;
        ftM[i] = ft; if (ft > mFt) mFt = ft;
        const xm = x > 0 ? x - 1 : 0, xp = x + 1 < bw ? x + 1 : bw - 1;
        const det = abs((L[ym + xp] + 2 * L[yc + xp] + L[yp + xp]) - (L[ym + xm] + 2 * L[yc + xm] + L[yp + xm])) + abs((L[yp + xm] + 2 * L[yp + x] + L[yp + xp]) - (L[ym + xm] + 2 * L[ym + x] + L[ym + xp]));
        detM[i] = det; if (det > mDet) mDet = det;
        const sat = hypot(A[i], B[i]); satM[i] = sat; if (sat > mSat) mSat = sat;
      }
    }
    const iFt = 1 / max(mFt, 160), iDet = 1 / max(mDet, 40), iSat = 1 / max(mSat, 28);
    let maxS = 0, sumS = 0, sumS2 = 0, sW = 0, sWX = 0, sWY = 0;
    for (let y = 0; y < bh; y++) {
      const ny = (y + 0.5) / bh, eY = min(ny, 1 - ny), yP = eY < 0.08 ? 0.68 + (eY / 0.08) * 0.32 : 1, uB = ny >= 0.14 && ny <= 0.56 ? 1.24 : (ny > 0.86 ? 0.78 : 1), row = y * bw;
      for (let x = 0; x < bw; x++) {
        const i = row + x; if (!valid[i]) continue;
        const nx = (x + 0.5) / bw, eX = min(nx, 1 - nx), xP = eX < 0.06 ? 0.68 + (eX / 0.06) * 0.32 : 1;
        const s = (0.48 * min(1, ftM[i] * iFt) + 0.3 * min(1, detM[i] * iDet) + 0.22 * min(1, satM[i] * iSat)) * skin[i] * xP * yP * uB;
        salM[i] = s; if (s > maxS) maxS = s; sumS += s; sumS2 += s * s;
        if (s >= 0.12) { const wt = s * s; sW += wt; sWX += wt * nx; sWY += wt * ny; }
      }
    }
    const meanS = sumS / max(1, buf.cnt), stdS = sqrt(max(0, sumS2 / max(1, buf.cnt) - meanS * meanS));
    const focalX = sW > 1e-5 ? cl(sWX / sW, 0.12, 0.88, 0.5) : 0.5, focalY = sW > 1e-5 ? cl(sWY / sW, 0.15, 0.85, 0.42) : 0.42;
    const bTh = max(meanS + stdS * 0.65, maxS * 0.38, 0.14);
    let x0 = bw, x1 = -1, y0 = bh, y1 = -1, act = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (salM[y * bw + x] >= bTh) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; act++; }
    const saliencyBox = act >= 2 && x1 >= x0 && y1 >= y0 ? { x: r4(x0 / bw), y: r4(y0 / bh), w: r4((x1 - x0 + 1) / bw), h: r4((y1 - y0 + 1) / bh) } : fb.saliencyBox;
    const peakC = maxS > 0.04 ? cl((maxS - meanS) / max(0.18, maxS), 0, 1, 0) : 0, frac = act / max(1, buf.cnt);
    const comp = frac > 0.01 && frac < 0.72 ? cl(1 - abs(frac - 0.24) * 1.4, 0.25, 1, 0.5) : 0.2;
    const confidence = r3(cl(cl((maxS - 0.08) / 0.32, 0, 1, 0) * (peakC * 0.62 + comp * 0.38), 0, 1, 0));
    const lm = isObj(lmIn) ? lmIn : {};
    const vw = max(360, Number(lm.viewportW) || (Number(lm.seatLeft) || 257) + (Number(lm.seatWidth) || 1183) || 1440);
    const vh = max(320, Number(lm.viewportH) || (Number(lm.seatTop) || 70) + (Number(lm.seatHeight) || 830) || 900);
    const sbW = cl(Number(lm.sidebarWidth ?? lm.seatLeft), 0, vw * 0.45, 257), topH = cl(Number(lm.topBarHeight ?? lm.seatTop), 0, vh * 0.25, 70);
    const narrow = Boolean(lm.narrow || vw - sbW < 920), seatW = max(320, Number(lm.seatWidth) || vw - sbW);
    const colR = cl(Number(lm.colRight), 240, seatW, min(seatW, 882)), rFree = cl((seatW - colR) / vw, 0, 0.55, 0.22);
    let tgtX = (sbW + vw) * 0.5 / vw, mode = 'sidebar-clear';
    if (lm.scene !== 'home' && !narrow && rFree >= 0.14) { tgtX = cl((sbW + colR + (seatW - colR) * 0.48) / vw, 0.56, 0.84, 0.72); mode = 'right-gallery'; }
    else if (narrow) { tgtX = 0.52; mode = 'center-balanced'; }
    const tgtY = cl((topH / vh + 0.92) * 0.5, 0.44, 0.56, 0.5);
    const sX = focalX >= 0.58 ? cl(focalX * 100 - (tgtX - 0.62) * 26, 56, 86, 70) : (focalX <= 0.38 ? cl(focalX * 100 - (sbW / vw) * 22, 14, 42, 26) : cl(focalX * 100 - (tgtX - 0.5) * (mode === 'right-gallery' ? 88 : 56), 18, 82, 38));
    const sY = cl(focalY * 92 - (tgtY - 0.48) * 32, 18, 72, 42), k = cl((confidence - 0.1) / 0.35, 0, 1, 0), dX = mode === 'right-gallery' ? 38 : 48;
    const objX = round(dX + (sX - dX) * k), objY = round(42 + (sY - 42) * k), isL = Boolean(lm.isLight);
    const subjectYield = computeSmartSubjectYield({ focalX, focalY }, lm, Boolean(lm.dockOpen));
    const zones = analyzeSpatialLuminanceField(rgba, w, h, { isLight: isL }), rawZones = {};
    for (const z of ZONES) rawZones[z] = { luma: zones[z].luma, clutter: zones[z].clutter };
    const dualPaletteRaw = extractDualPaletteFromRgba(rgba, w, h), dualPalette = resolveDualPaletteTokens(dualPaletteRaw, isL);
    return {
      focalX: r4(focalX), focalY: r4(focalY), saliencyBox, confidence, objectPositionX: objX, objectPositionY: objY, objectPositionCss: `${objX}% ${objY}%`,
      avoidanceMode: k < 0.2 ? 'center-balanced' : mode, subjectYield, balancedFocalX: subjectYield.focalX, balancedFocalY: subjectYield.focalY, yieldShiftX: subjectYield.yieldShiftX,
      zones, rawZones, dualPaletteRaw, dualPalette, elapsedMs: r2(max(0, now() - t0)),
    };
  }

  function detectCrossPolarityPressure(dna, isDarkHost) {
    const dk = Boolean(isDarkHost), d = isObj(dna) ? dna : {};
    const mL = cl(d.meanLuma, 0, 1, dk ? 0.14 : 0.78), p85 = cl(d.p85Luma, 0, 1, mL), p15 = cl(d.p15Luma, 0, 1, mL), tG = cl(d.topRowGlare, 0, 1, mL);
    const sig = dk ? (mL * 0.52 + p85 * 0.36 + tG * 0.12) : (mL * 0.6 + p15 * 0.4);
    const r = r3(dk ? cl((sig - 0.26) / 0.68, 0, 1, 0) : cl((0.6 - sig) / 0.58, 0, 1, 0)), n = r > 0.35;
    return { shouldNudge: n, requiredDimRatio: r, recommendedPolarity: dk ? 'light' : 'dark', toneContrastGap: r3(dk ? cl(sig - 0.16, 0, 1, 0) : cl(0.84 - sig, 0, 1, 0)), reason: n ? (dk ? 'bright-artwork-on-dark-host' : 'dark-artwork-on-light-host') : 'polarity-aligned' };
  }

  function morph3x3(src, dst, w, h, er) {
    for (let y = 0; y < h; y++) {
      const y0 = y > 0 ? y - 1 : 0, y1 = y + 1 < h ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const x0 = x > 0 ? x - 1 : 0, x1 = x + 1 < w ? x + 1 : w - 1;
        let acc = er ? 1 : 0;
        for (let yy = y0; yy <= y1 && (er ? acc : !acc); yy++) {
          const row = yy * w;
          for (let xx = x0; xx <= x1; xx++) if (er ? !src[row + xx] : src[row + xx]) { acc = er ? 0 : 1; break; }
        }
        dst[y * w + x] = acc;
      }
    }
  }

  function extractForegroundDepthMask(rgba, w, h, salRes, prIn) {
    const rej = (reason, m) => ({ eligible: false, reason, metrics: m || {} });
    const buf = extractLab(rgba, w, h, 160, 96);
    if (!buf || buf.w < 12 || buf.h < 12) return rej('invalid-input');
    const { w: bw, h: bh, L, A, B, valid } = buf, n = bw * bh, band = max(2, round(min(bw, bh) * 0.05)), bIdx = [];
    for (let y = 0; y < bh; y++) { const yE = y < band || y >= bh - band, r = y * bw; for (let x = 0; x < bw; x++) if ((yE || x < band || x >= bw - band) && valid[r + x]) bIdx.push(r + x); }
    if (bIdx.length < 16) return rej('gate1-insufficient-border');
    const bins = new Map(); let bK = '', bC = 0;
    for (let i = 0; i < bIdx.length; i++) {
      const p = bIdx[i], k = `${round(L[p] / 14)}:${round((A[p] + 128) / 14)}:${round((B[p] + 128) / 14)}`;
      let e = bins.get(k); if (!e) { e = [0, 0, 0, 0]; bins.set(k, e); }
      e[0]++; e[1] += L[p]; e[2] += A[p]; e[3] += B[p]; if (e[0] > bC) { bC = e[0]; bK = k; }
    }
    const sb = bins.get(bK); let bgL = sb[1] / sb[0], bgA = sb[2] / sb[0], bgB = sb[3] / sb[0], inC = 0, rL = 0, rA = 0, rB = 0, dS = 0;
    for (let i = 0; i < bIdx.length; i++) { const p = bIdx[i], d = hypot(L[p] - bgL, A[p] - bgA, B[p] - bgB); if (d <= 20) { inC++; rL += L[p]; rA += A[p]; rB += B[p]; dS += d; } }
    if (inC > 0) { bgL = rL / inC; bgA = rA / inC; bgB = rB / inC; }
    const inR = inC / bIdx.length, bgSp = inC > 0 ? dS / inC : 99, borderPurity = r4(cl(inR * cl(1 - bgSp / 42, 0.35, 1, 0.5), 0, 1, 0));
    if (borderPurity < 0.6) return rej('gate1-border-impurity', { borderPurity, inlierRatio: r4(inR), bgSpread: r2(bgSp) });

    const thSq = pow(cl(16 + bgSp * 1.6, 18, 34, 20), 2), rawM = new U8(n), tmpM = new U8(n), clnM = new U8(n);
    for (let i = 0; i < n; i++) if (valid[i]) { const dL = L[i] - bgL, dA = A[i] - bgA, dB = B[i] - bgB; if (dL * dL + dA * dA + dB * dB >= thSq) rawM[i] = 1; }
    morph3x3(rawM, tmpM, bw, bh, true); morph3x3(tmpM, clnM, bw, bh, false); morph3x3(clnM, tmpM, bw, bh, false); morph3x3(tmpM, clnM, bw, bh, true);

    let fgC = 0, bgC = 0, fL = 0, fA = 0, fB = 0, bL = 0, bA = 0, bB = 0;
    for (let i = 0; i < n; i++) if (valid[i]) { if (clnM[i]) { fgC++; fL += L[i]; fA += A[i]; fB += B[i]; } else { bgC++; bL += L[i]; bA += A[i]; bB += B[i]; } }
    const fgAreaRatio = r4(fgC / max(1, buf.cnt));
    if (fgC < 16 || bgC < 16 || fgAreaRatio < 0.12 || fgAreaRatio > 0.55) return rej('gate2-area-out-of-range', { borderPurity, fgAreaRatio });
    const labSeparation = r2(hypot(fL / fgC - bL / bgC, fA / fgC - bA / bgC, fB / fgC - bB / bgC));
    if (labSeparation < 22) return rej('gate2-low-lab-separation', { borderPurity, fgAreaRatio, labSeparation });

    const lbl = new I32(n), q = new I32(n); let nxt = 0, bL2 = 0, bA2 = 0;
    for (let i = 0; i < n; i++) {
      if (!clnM[i] || lbl[i]) continue;
      nxt++; let hd = 0, tl = 0; lbl[i] = nxt; q[tl++] = i;
      const enq = (j) => { if (clnM[j] && !lbl[j]) { lbl[j] = nxt; q[tl++] = j; } };
      while (hd < tl) {
        const cur = q[hd++], cx = cur % bw, cy = (cur - cx) / bw;
        if (cx > 0) enq(cur - 1); if (cx + 1 < bw) enq(cur + 1);
        if (cy > 0) enq(cur - bw); if (cy + 1 < bh) enq(cur + bw);
      }
      if (tl > bA2) { bA2 = tl; bL2 = nxt; }
    }
    const largestCcRatio = r4(bA2 / fgC), m = { borderPurity, fgAreaRatio, labSeparation, largestCcRatio };
    if (largestCcRatio < 0.8) return rej('gate3-fragmented-foreground', m);
    const mainM = new U8(n); for (let i = 0; i < n; i++) if (lbl[i] === bL2) mainM[i] = 1;

    const pr = isObj(prIn) ? prIn : { x: 0.24, y: 0.64, w: 0.34, h: 0.22 }, px = pr.x > 1.01 || pr.y > 1.01 || pr.w > 1.01 || pr.h > 1.01;
    const x0 = max(0, floor((px ? pr.x / max(1, w) : cl(pr.x, 0, 1, 0.24)) * bw)), y0 = max(0, floor((px ? pr.y / max(1, h) : cl(pr.y, 0, 1, 0.64)) * bh));
    const x1 = min(bw, ceil((px ? (pr.x + pr.w) / max(1, w) : cl(pr.x + pr.w, 0, 1, 0.58)) * bw)), y1 = min(bh, ceil((px ? (pr.y + pr.h) / max(1, h) : cl(pr.y + pr.h, 0, 1, 0.86)) * bh));
    let pPx = 0, oPx = 0;
    for (let y = y0; y < y1; y++) { const r = y * bw; for (let x = x0; x < x1; x++) { pPx++; if (mainM[r + x]) oPx++; } }
    const ovR = r4(oPx / max(1, pPx));
    if (ovR < 0.1 || ovR > 0.38) return rej(ovR < 0.1 ? 'gate4-overlap-too-low' : 'gate4-overlap-too-high', { ...m, overlapRatio: ovR });
    const s0 = new F32(n), s1 = new F32(n), s2 = new F32(n), alphaMask = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) s0[i] = mainM[i] ? 1 : 0;
    blur3x3(s0, bw, bh, s1, s2); blur3x3(s2, bw, bh, s1, s0);
    for (let i = 0; i < n; i++) alphaMask[i] = round(cl((mainM[i] ? max(s0[i], s2[i]) : s0[i] * 0.72) * 255, 0, 255, 0));
    const salB = salRes && fin(salRes.confidence) ? salRes.confidence * 0.12 : 0.06;
    const confidence = r3(cl(borderPurity * 0.38 + largestCcRatio * 0.32 + cl((labSeparation - 22) / 45, 0, 1, 0.5) * 0.24 + salB, 0, 1, 0.75));
    return { eligible: true, width: bw, height: bh, alphaMask, overlapRatio: ovR, ...m, confidence };
  }

  const M_KEYS = 'id targetApcaLc auxApcaLc minWcagRatio exposureBias readingAlphaBias edgeOpenness lightFieldGain agxKnee agxShoulder bokehStrength saturationScale depthSandwichAllowed homePlaqueEmphasis compositionBias'.split(' ');
  const mkMood = (...a) => Object.freeze(Object.fromEntries(M_KEYS.map((k, i) => [k, a[i]])));
  const DIRECTOR_MOOD_IDS = Object.freeze(['auto', 'editorial', 'focus', 'immersive']);
  const DIRECTOR_MOODS = Object.freeze({
    auto: mkMood('auto', 85, 64, 7, 0, 0, 1, 1, 0.82, 0.28, 0.28, 1, true, 1, 0.88),
    editorial: mkMood('editorial', 84, 64, 6.8, 0.06, -0.02, 1.18, 0.92, 0.84, 0.32, 0.46, 1.03, true, 1.25, 1),
    focus: mkMood('focus', 90, 68, 7.8, -0.1, 0.05, 0.72, 1.32, 0.72, 0.22, 0.16, 0.88, false, 0.75, 0.65),
    immersive: mkMood('immersive', 72, 62, 5.2, 0.12, -0.07, 1.38, 0.72, 0.88, 0.34, 0.64, 1.05, true, 1.1, 0.96),
  });
  const normalizeDirectorMood = (m) => { const k = typeof m === 'string' ? m.trim().toLowerCase() : 'auto'; return DIRECTOR_MOODS[k] ? k : 'auto'; };
  function resolveDirectorMoodProfile(mood, dna, isDarkHost) {
    const id = normalizeDirectorMood(mood), base = DIRECTOR_MOODS[id], d = isObj(dna) ? dna : {}, dk = Boolean(isDarkHost);
    const arch = typeof d.archetype === 'string' ? d.archetype : (dk ? 'dark-neon' : 'minimal-editorial');
    const pressure = detectCrossPolarityPressure(d, dk), topG = cl(d.topRowGlare, 0, 1, dk ? 0.2 : 0.75);
    let expB = base.exposureBias, lfG = base.lightFieldGain, knee = base.agxKnee, bokeh = base.bokehStrength, hint = id;
    if (id === 'auto') {
      const ov = arch === 'bright-scenic' && dk ? [-0.06, 1.24, 0.74, 0.34, 'focus']
        : arch === 'minimal-editorial' ? [0.04, 0.86, 0.86, 0.36, 'editorial']
        : arch === 'dark-neon' && dk ? [0.05, 0.9, 0.86, 0.42, 'immersive']
        : arch === 'anime-vibrant' ? [0, 1.08, 0.79, 0.38, 'editorial'] : null;
      if (ov) { expB += ov[0]; lfG = ov[1]; knee = ov[2]; bokeh = ov[3]; hint = ov[4]; }
    }
    if (pressure.shouldNudge && dk) { knee = min(knee, cl(0.82 - pressure.requiredDimRatio * 0.2, 0.66, 0.82, 0.72)); lfG = cl(lfG + pressure.requiredDimRatio * 0.25, 0.7, 1.55, lfG); }
    else if (!dk && topG < 0.25) lfG = cl(lfG + 0.12, 0.7, 1.45, lfG);
    return { ...base, mood: id, resolvedHint: hint, exposureBias: r3(expB), lightFieldGain: r3(lfG), agxKnee: r3(knee), bokehStrength: r3(bokeh), polarityPressure: pressure };
  }

  const exported = {
    APCA_VERSION, PRISM_PERSONAS, DIRECTOR_MOOD_IDS, DIRECTOR_MOODS, computeApcaLc, solveApcaSafeReaderAlpha,
    srgbToOklch, oklchToSrgb, rgbToHex, fixDislikedOklch, computeSmartSubjectYield, solveSpatialZoneAlphas, analyzeSpatialLuminanceField,
    estimateSpatialZonesFromDna, extractDualPaletteFromRgba, resolveDualPaletteTokens, expandJewelHues, derivePrismSpectrumTokens, deriveBreakoutGlowTokens,
    classifyWallpaperPersona, analyzeSmartComposition, detectCrossPolarityPressure, extractForegroundDepthMask,
    normalizeDirectorMood, resolveDirectorMoodProfile,
  };
  G.__agPrismWpOpticsVision = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsVision = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
