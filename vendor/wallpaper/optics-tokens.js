// Obsidian Prism — Channel 7 v4 Scrim Gradients, Lightfield Cloud, Cross-Theme Protection & Blue Noise
// 13-stop cubic-bezier melt scrim, dual-segment y=0..70 top guardrail, 12-grid glare cloud & static 0fps Blue Noise.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const colorMod =
    G.__agPrismWpOpticsColor ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) ||
    (typeof require === 'function' ? require('./optics-color.js') : null);

  const { clampNum, rgbTuple, linearToSrgb255, solveApcaSafeReaderAlpha } = colorMod;

  let _cachedVisionMod = null;
  function getVisionMod() {
    if (_cachedVisionMod) return _cachedVisionMod;
    const mod =
      G.__agPrismWpOpticsVision ||
      (typeof window !== 'undefined' && window.__agPrismWpOpticsVision) ||
      null;
    if (mod) {
      _cachedVisionMod = mod;
      return mod;
    }
    if (typeof require === 'function') {
      try {
        const reqMod = require('./optics-vision.js');
        if (reqMod) {
          _cachedVisionMod = reqMod;
          return reqMod;
        }
      } catch {}
    }
    return null;
  }

  const FALLBACK_MOOD_PROFILES = {
    auto: { id: 'auto', targetApcaLc: 85, auxApcaLc: 64, exposureBias: 0, readingAlphaBias: 0, edgeOpenness: 1, lightFieldGain: 1, agxKnee: 0.82, agxShoulder: 0.28, bokehStrength: 0.28, saturationScale: 1, depthSandwichAllowed: true, homePlaqueEmphasis: 1, compositionBias: 0.88 },
    editorial: { id: 'editorial', targetApcaLc: 84, auxApcaLc: 64, exposureBias: 0.06, readingAlphaBias: -0.02, edgeOpenness: 1.18, lightFieldGain: 0.92, agxKnee: 0.84, agxShoulder: 0.32, bokehStrength: 0.46, saturationScale: 1.03, depthSandwichAllowed: true, homePlaqueEmphasis: 1.25, compositionBias: 1.0 },
    focus: { id: 'focus', targetApcaLc: 90, auxApcaLc: 68, exposureBias: -0.1, readingAlphaBias: 0.05, edgeOpenness: 0.72, lightFieldGain: 1.32, agxKnee: 0.72, agxShoulder: 0.22, bokehStrength: 0.16, saturationScale: 0.88, depthSandwichAllowed: false, homePlaqueEmphasis: 0.75, compositionBias: 0.65 },
    immersive: { id: 'immersive', targetApcaLc: 72, auxApcaLc: 62, exposureBias: 0.12, readingAlphaBias: -0.07, edgeOpenness: 1.38, lightFieldGain: 0.72, agxKnee: 0.88, agxShoulder: 0.34, bokehStrength: 0.64, saturationScale: 1.05, depthSandwichAllowed: true, homePlaqueEmphasis: 1.1, compositionBias: 0.96 },
  };

  function getDirectorMoodProfile(directorMood, dna, isLight) {
    const vm = getVisionMod();
    if (vm && typeof vm.resolveDirectorMoodProfile === 'function') {
      return vm.resolveDirectorMoodProfile(directorMood, dna, !isLight);
    }
    const key = typeof directorMood === 'string' && FALLBACK_MOOD_PROFILES[directorMood.trim().toLowerCase()]
      ? directorMood.trim().toLowerCase()
      : 'auto';
    return { ...FALLBACK_MOOD_PROFILES[key], mood: key };
  }

  // Andreas Larsen 13-stop cubic-bezier scrim decay curve (eliminates Mach banding)
  const EASING_SCRIM_STOPS = [
    [0.0, 1.0],
    [0.19, 0.738],
    [0.34, 0.541],
    [0.47, 0.382],
    [0.565, 0.278],
    [0.65, 0.194],
    [0.73, 0.126],
    [0.802, 0.075],
    [0.861, 0.042],
    [0.91, 0.021],
    [0.952, 0.008],
    [0.982, 0.002],
    [1.0, 0.0],
  ];

  let cachedBlueNoiseUri = '';

  // Generate 128x128 seamless tileable Blue Noise PNG Data URI once (0fps, zero live SVG feTurbulence)
  function getStaticBlueNoiseUri(doc) {
    if (cachedBlueNoiseUri) return cachedBlueNoiseUri;
    if (!doc || typeof doc.createElement !== 'function') return '';
    try {
      const size = 128;
      const cv = doc.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const ctx = typeof cv.getContext === 'function' ? cv.getContext('2d') : null;
      if (!ctx || typeof ctx.createImageData !== 'function' || typeof cv.toDataURL !== 'function') return '';
      const img = ctx.createImageData(size, size);
      if (!img || !img.data || img.data.length < size * size * 4) return '';

      const white = new Float32Array(size * size);
      let seed = 0x51a7f3c9;
      for (let i = 0; i < white.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        white[i] = seed / 4294967296 - 0.5;
      }
      const mask = size - 1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let avg = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ry = ((y + dy) & mask) * size;
            for (let dx = -1; dx <= 1; dx++) {
              avg += white[ry + ((x + dx) & mask)];
            }
          }
          avg /= 9;
          const hp = white[y * size + x] - avg;
          const bw = hp >= 0 ? 255 : 0;
          const alpha = Math.max(0, Math.min(12, Math.round(Math.abs(hp) * 28)));
          const off = (y * size + x) * 4;
          img.data[off] = bw;
          img.data[off + 1] = bw;
          img.data[off + 2] = bw;
          img.data[off + 3] = alpha;
        }
      }
      ctx.putImageData(img, 0, 0);
      const uri = cv.toDataURL('image/png');
      cv.width = 0;
      cv.height = 0;
      if (typeof uri === 'string' && uri.startsWith('data:image/png')) {
        cachedBlueNoiseUri = uri;
      }
    } catch {}
    return cachedBlueNoiseUri;
  }

  // Build Andreas Larsen 13-stop cubic-bezier asymmetric horizontal scrim melt gradient
  function buildMeltScrimGradient(
    rgb,
    readingAlpha,
    rightEdgeAlpha,
    colLeftPx,
    colRightPx,
    seatWidth,
    narrow,
    focalX,
    leftEdgeAlpha,
    narrowEdgeAlpha
  ) {
    const rgbStr = rgbTuple(rgb);
    if (narrow || seatWidth < 920) {
      const coreA = clampNum(readingAlpha, 0.42, 0.96, 0.86);
      const rawEdgeA = narrowEdgeAlpha !== undefined ? narrowEdgeAlpha : Math.max(0.24, coreA - 0.24);
      const edgeA = clampNum(Math.min(coreA, rawEdgeA), 0.24, 0.78, Math.min(coreA, 0.50));
      const midA = edgeA + (coreA - edgeA) * 0.48;
      return `radial-gradient(124% 92% at 46% 42%,rgba(${rgbStr},${coreA.toFixed(3)}) 0%,rgba(${rgbStr},${coreA.toFixed(3)}) 52%,rgba(${rgbStr},${midA.toFixed(3)}) 78%,rgba(${rgbStr},${edgeA.toFixed(3)}) 100%)`;
    }

    const W = Math.max(920, seatWidth);
    const platL = clampNum(colLeftPx - 20, 0, W * 0.45, 72);
    const platR = clampNum(colRightPx + 24, platL + 360, W - 40, Math.min(W - 120, platL + 812));
    const coreA = clampNum(readingAlpha, 0.42, 0.96, 0.88);
    const rEdgeA = clampNum(rightEdgeAlpha, 0.0, 0.58, 0.16);
    const baseLeftA =
      leftEdgeAlpha !== undefined
        ? clampNum(leftEdgeAlpha, 0.14, 0.76, 0.44)
        : clampNum(coreA * 0.56, 0.14, 0.76, 0.44);
    const lEdgeA = clampNum(focalX < 0.36 ? Math.max(0.14, baseLeftA * 0.74) : baseLeftA, 0.14, 0.76, 0.44);

    const stops = [];
    if (platL > 18) {
      const lSteps = [0, 0.22, 0.45, 0.70, 0.88, 1.0];
      const lCurve = [0, 0.18, 0.46, 0.76, 0.93, 1.0];
      for (let i = 0; i < lSteps.length; i++) {
        const px = platL * lSteps[i];
        const a = lEdgeA + (coreA - lEdgeA) * lCurve[i];
        stops.push(`rgba(${rgbStr},${a.toFixed(3)}) ${((px / W) * 100).toFixed(2)}%`);
      }
    } else {
      stops.push(`rgba(${rgbStr},${coreA.toFixed(3)}) 0%`);
    }

    const rightRemain = Math.max(0, W - platR);
    const rightFadeSpan = Math.min(rightRemain, Math.max(120, rightRemain * (focalX > 0.58 ? 0.72 : 0.84)));
    for (let i = 0; i < EASING_SCRIM_STOPS.length; i++) {
      const t = EASING_SCRIM_STOPS[i][0];
      const k = EASING_SCRIM_STOPS[i][1];
      const px = platR + rightFadeSpan * t;
      const a = rEdgeA + (coreA - rEdgeA) * k;
      stops.push(`rgba(${rgbStr},${a.toFixed(3)}) ${((px / W) * 100).toFixed(2)}%`);
    }
    if (platR + rightFadeSpan < W - 2) {
      stops.push(`rgba(${rgbStr},${rEdgeA.toFixed(3)}) 100%`);
    }
    return `linear-gradient(90deg,${stops.join(',')})`;
  }

  // 广域无边界羽化云雾渐变（默认全幅清晰态专用：水平与纵向平滑衰减至 0% 透明，绝不切出矩形边界）
  function buildClearFeatherCloudGradient(rgb, readingAlpha, colLeftPx, colRightPx, seatWidth, narrow) {
    const rgbStr = rgbTuple(rgb);
    const coreA = clampNum(readingAlpha, 0.10, 0.72, 0.34);
    const W = Math.max(360, Number(seatWidth) || 1180);
    const colL = Number.isFinite(colLeftPx) ? colLeftPx : 96;
    const colR = Number.isFinite(colRightPx) ? colRightPx : Math.min(W - 96, colL + 768);
    const isNarrow = Boolean(narrow || W < 920);
    const cx = isNarrow ? 50 : clampNum((((colL + colR) * 0.5) / W) * 100, 32, 62, 48);
    const rx = isNarrow ? 78 : 66;
    const ry = isNarrow ? 64 : 58;
    const a1 = (coreA * 0.72).toFixed(3);
    const a2 = (coreA * 0.32).toFixed(3);
    const a3 = (coreA * 0.09).toFixed(3);
    return `radial-gradient(${rx}% ${ry}% at ${cx.toFixed(1)}% 46%,rgba(${rgbStr},${coreA.toFixed(3)}) 0%,rgba(${rgbStr},${a1}) 34%,rgba(${rgbStr},${a2}) 62%,rgba(${rgbStr},${a3}) 82%,transparent 100%)`;
  }

  // 彻底废除底部 -0.16 透明度跳崖：整条左栏上下均匀护字，杜绝左下角亮壁纸穿底糊字
  function buildSidebarMeltGradient(rgb, sidebarAlpha) {
    const rgbStr = rgbTuple(rgb);
    const baseA = clampNum(sidebarAlpha, 0.40, 0.88, 0.54);
    const topA = clampNum(baseA + 0.02, 0.42, 0.90, 0.56);
    const midA = baseA;
    const botA = clampNum(baseA + 0.02, 0.42, 0.90, 0.56);
    return `linear-gradient(180deg,rgba(${rgbStr},${topA.toFixed(3)}) 0%,rgba(${rgbStr},${midA.toFixed(3)}) 52%,rgba(${rgbStr},${botA.toFixed(3)}) 100%)`;
  }

  // Dual-segment y=0..70 top bar soft refraction guardrail (lightweight veil, never 99% pitch black)
  function buildTopGuardGradient(rgb, topRowGlare, recommendedSpanPx, isLight) {
    const rgbStr = rgbTuple(rgb);
    const glare = clampNum(topRowGlare, 0, 1, 0.35);
    const t = isLight
      ? clampNum((0.45 - glare) / 0.45, 0, 1, 0.35)
      : clampNum((glare - 0.12) / 0.62, 0, 1, 0.35);
    const baseSpan = Math.round(74 + t * 44);
    const spanPx = Math.round(clampNum(
      Number.isFinite(recommendedSpanPx) ? baseSpan * 0.72 + recommendedSpanPx * 0.28 : baseSpan,
      74,
      120,
      92
    ));
    const a0 = clampNum(0.34 + t * 0.18, 0.30, 0.56, 0.40).toFixed(3);
    const a40 = clampNum(0.22 + t * 0.16, 0.18, 0.42, 0.28).toFixed(3);
    const a70 = clampNum(0.06 + t * 0.10, 0.04, 0.20, 0.10).toFixed(3);
    return `linear-gradient(180deg,rgba(${rgbStr},${a0}) 0px,rgba(${rgbStr},${a40}) 40px,rgba(${rgbStr},${a70}) 70px,transparent ${spanPx}px)`;
  }

  // 双形态分区光学透明度与景深求解引擎（默认 clear 全幅清晰通透舞台 + focus/island smoked 烟熏磨砂浮层；左列左下角独立 APCA 护字）
  function computeZonalSmokedGlassAlphas(dna, directorMood, exposure, isLight, wcagLock, surfaceMode) {
    const light = Boolean(isLight);
    const d = dna && typeof dna === 'object' ? dna : {};
    const moodProf = getDirectorMoodProfile(directorMood, d, light);
    const moodId = moodProf.id || 'auto';
    const isSmoked = surfaceMode === 'smoked' || (surfaceMode !== 'clear' && moodId === 'focus');
    const resolvedSurface = isSmoked ? 'smoked' : 'clear';
    const exp = clampNum(exposure, 0.05, 0.95, 0.40);
    const expT = clampNum((exp - 0.05) / 0.90, 0, 1, 0.389);
    const locked = wcagLock !== false;
    const r3 = (v) => Number(v.toFixed(3));

    const meanL = clampNum(d.meanLuma, 0, 1, light ? 0.78 : 0.16);
    const p85L = clampNum(d.p85Luma, 0, 1, light ? 0.88 : 0.28);
    const p15L = clampNum(d.p15Luma, 0, 1, light ? 0.62 : 0.06);
    const topGlare = clampNum(d.topRowGlare, 0, 1, meanL);

    const grid = Array.isArray(d.gridLuma) ? d.gridLuma : null;
    const readCell = (r, c, fb) => {
      if (!grid) return fb;
      if (Array.isArray(grid[r])) return clampNum(grid[r][c], 0, 1, fb);
      if (grid.length >= 12) return clampNum(grid[r * 4 + c], 0, 1, fb);
      return fb;
    };

    // 景深磨砂与饱和度：clear 态下中栏 0px（CSS 控制）、左栏 0/6px、轻浮层 10px；smoked 态下统一 12..18px 烟熏磨砂；饱和度严格 <= 125%
    const smokedBlurMap = { immersive: 12, editorial: 14, auto: 14, focus: 18 };
    const satDarkMap = { immersive: 112, editorial: 110, auto: 108, focus: 106 };
    const satLightMap = { immersive: 122, editorial: 120, auto: 118, focus: 114 };
    const glassBlurPx = isSmoked ? (smokedBlurMap[moodId] || 14) : 10;
    const glassSaturatePct = light ? (satLightMap[moodId] || 118) : (satDarkMap[moodId] || 108);
    const toGray255 = (luma) => (typeof linearToSrgb255 === 'function' ? linearToSrgb255(luma) : Math.round(clampNum(luma, 0, 1, 0.5) * 255));
    const solveApca = (panelRgb, wallLuma, fgRgb, goalLc) => {
      if (typeof solveApcaSafeReaderAlpha !== 'function') return 0;
      const g = toGray255(wallLuma);
      return solveApcaSafeReaderAlpha(panelRgb, [g, g, g], fgRgb, goalLc);
    };

    // 1) 中栏 readingAlpha：clear 态为广域羽化云雾中心峰值（极通透展示完整高清壁纸）；smoked 态为 0.64..0.80 统一磨砂浮层
    let cSum = 0;
    let cMax = 0;
    let cMin = 1;
    for (let r = 0; r < 3; r++) {
      for (let c = 1; c <= 2; c++) {
        const v = readCell(r, c, meanL);
        cSum += v;
        if (v > cMax) cMax = v;
        if (v < cMin) cMin = v;
      }
    }
    const cAvg = cSum / 6;
    const centerLuma = light ? (cAvg * 0.58 + Math.min(cMin, p15L) * 0.42) : (cAvg * 0.56 + Math.max(cMax, p85L) * 0.44);

    let readingAlpha;
    if (!light) {
      const clearRanges = {
        immersive: [0.12, 0.34, 0.52, 54],
        editorial: [0.18, 0.42, 0.58, 60],
        auto: [0.22, 0.48, 0.64, 65],
        focus: [0.30, 0.56, 0.68, 70],
      };
      const smokedRanges = {
        immersive: [0.56, 0.78, 0.80, 68],
        editorial: [0.59, 0.80, 0.81, 72],
        auto: [0.62, 0.81, 0.82, 76],
        focus: [0.64, 0.83, 0.84, 80],
      };
      const table = isSmoked ? smokedRanges : clearRanges;
      const [loA, hiA, snowCap, moodLc] = table[moodId] || table.auto;
      const baseRead = hiA - (hiA - loA) * expT;
      const brightPivot = isSmoked ? 0.34 : 0.45;
      const brightSpan = isSmoked ? 0.56 : 0.48;
      const brightExcess = clampNum((centerLuma - brightPivot) / brightSpan, 0, 1, 0);
      const liftScale = locked ? 1.0 : 0.45;
      let lifted = baseRead + brightExcess * (snowCap - baseRead) * (isSmoked ? 0.82 : 0.88) * liftScale;
      if (isSmoked && locked && brightExcess > 0.45) {
        const apcaRaw = solveApca([22, 26, 36], centerLuma, [236, 236, 239], moodLc);
        const blurRelief = clampNum(glassBlurPx / 24, 0.4, 0.9, 0.58) * 0.085;
        const apcaRead = clampNum(apcaRaw - blurRelief, loA, snowCap, lifted);
        if (apcaRead > lifted) lifted = apcaRead;
      }
      readingAlpha = clampNum(lifted, loA, snowCap, baseRead);
    } else {
      const clearRangesL = {
        immersive: [0.50, 0.60, 0.70],
        editorial: [0.52, 0.63, 0.72],
        auto: [0.54, 0.65, 0.74],
        focus: [0.58, 0.68, 0.76],
      };
      const smokedRangesL = {
        immersive: [0.64, 0.74, 0.80],
        editorial: [0.66, 0.76, 0.82],
        auto: [0.68, 0.78, 0.83],
        focus: [0.72, 0.80, 0.84],
      };
      const tableL = isSmoked ? smokedRangesL : clearRangesL;
      const [loA, hiA, darkCap] = tableL[moodId] || tableL.auto;
      const baseRead = hiA - (hiA - loA) * expT;
      const darkPivot = isSmoked ? 0.44 : 0.42;
      const darkExcess = clampNum((darkPivot - centerLuma) / darkPivot, 0, 1, 0);
      const liftScale = locked ? 1.0 : 0.45;
      let lifted = baseRead + darkExcess * (darkCap - baseRead) * 0.88 * liftScale;
      if (locked && darkExcess > 0.25) {
        const apcaRaw = solveApca([248, 250, 254], centerLuma, [15, 23, 42], isSmoked ? 78 : 74);
        const blurRelief = clampNum(glassBlurPx / 24, 0.35, 0.9, 0.52) * 0.06;
        const apcaRead = clampNum(apcaRaw - blurRelief, loA, darkCap, lifted);
        if (apcaRead > lifted) lifted = apcaRead;
      }
      readingAlpha = clampNum(lifted, loA, isSmoked ? 0.84 : darkCap, baseRead);
    }

    // 2) 左栏 sidebarAlpha：clear 态轻盈 0.44..0.62，同时独立扫描左列/左下角 gridLuma[2][0] 防高光翅膀穿底（auto 守住 |Lc|>=72）
    const l00 = readCell(0, 0, meanL);
    const l10 = readCell(1, 0, meanL);
    const l20 = readCell(2, 0, meanL);
    const leftWeighted = l00 * 0.20 + l10 * 0.30 + l20 * 0.50;
    let sidebarAlpha;
    if (!light) {
      const leftWorstL = clampNum(Math.max(leftWeighted, l20 * 0.98, l10 * 0.88, l00 * 0.82), 0, 1, meanL);
      if (!isSmoked) {
        const clearSideShift = moodId === 'immersive' ? -0.05 : (moodId === 'editorial' ? -0.025 : 0);
        const sideBase = clampNum(0.51 + clearSideShift - (expT - 0.389) * 0.16 + leftWorstL * 0.13, 0.36, 0.68, 0.52);
        const goalLc = moodId === 'immersive' ? 69 : (moodId === 'editorial' ? 72 : 75);
        const rawSideApca = solveApca([22, 26, 36], leftWorstL, [236, 236, 239], goalLc);
        const sideFloor = clampNum(rawSideApca, 0.36, 0.79, 0.52);
        sidebarAlpha = clampNum(locked ? Math.max(sideBase, sideFloor) : Math.max(sideBase, sideFloor - 0.06), 0.36, 0.79, sideBase);
      } else {
        const smokedSideShift = moodId === 'focus' ? 0.04 : (moodId === 'immersive' ? -0.03 : (moodId === 'editorial' ? -0.015 : 0));
        const sideBase = 0.70 + smokedSideShift - (expT - 0.389) * 0.14 + leftWorstL * 0.09;
        const goalLc = moodId === 'focus' ? 79 : (moodId === 'immersive' ? 70 : (moodId === 'editorial' ? 72 : 75));
        const rawSideApca = solveApca([22, 26, 36], leftWorstL, [236, 236, 239], goalLc);
        const sideBlurRelief = clampNum((glassBlurPx - 10) / 40, 0, 0.25, 0.10) * 0.10;
        const sideFloor = clampNum(rawSideApca - sideBlurRelief, 0.58, 0.83, 0.70);
        sidebarAlpha = clampNum(locked ? Math.max(sideBase, sideFloor) : Math.max(sideBase, sideFloor - 0.05), 0.58, 0.83, 0.72);
      }
    } else {
      const leftWorstL = clampNum(Math.min(leftWeighted, l20 * 1.04, l10 * 1.12, l00 * 1.16), 0, 1, meanL);
      if (!isSmoked) {
        const clearSideShift = moodId === 'immersive' ? -0.025 : (moodId === 'editorial' ? -0.012 : 0);
        const sideBase = clampNum(0.68 + clearSideShift - (expT - 0.389) * 0.05 + (1 - leftWorstL) * 0.09, 0.66, 0.78, 0.70);
        const darkWallBoost = locked && leftWorstL < 0.35 ? clampNum((0.35 - leftWorstL) * 0.14, 0, 0.04, 0) : 0;
        sidebarAlpha = clampNum(sideBase + darkWallBoost, 0.66, 0.80, sideBase);
      } else {
        const smokedSideShift = moodId === 'focus' ? 0.03 : (moodId === 'immersive' ? -0.025 : (moodId === 'editorial' ? -0.01 : 0));
        const sideBase = 0.76 + smokedSideShift - (expT - 0.389) * 0.05 + (1 - leftWorstL) * 0.08;
        const rawSideApca = solveApca([248, 250, 254], leftWorstL, [15, 23, 42], 76);
        const sideBlurRelief = clampNum((glassBlurPx - 10) / 40, 0, 0.25, 0.10) * 0.08;
        const sideFloor = clampNum(rawSideApca - sideBlurRelief, 0.72, 0.84, 0.76);
        sidebarAlpha = clampNum(locked ? Math.max(sideBase, sideFloor) : Math.max(sideBase, sideFloor - 0.04), 0.72, 0.84, 0.78);
      }
    }

    // 3) 顶栏 topbarAlpha：暗色态深度稳锚（严禁浅于侧栏与会话标题栏），浅色态轻盈护字
    const clearShift = moodId === 'immersive' ? -0.045 : (moodId === 'editorial' ? -0.02 : 0);
    const smokedShift = moodId === 'focus' ? 0.05 : (moodId === 'immersive' ? -0.04 : (moodId === 'editorial' ? -0.02 : 0));
    const topbarAlpha = !light
      ? (!isSmoked
        ? clampNum(Math.max(sidebarAlpha + 0.02, 0.62 + topGlare * 0.12 + clearShift - (expT - 0.389) * 0.05), 0.56, 0.82, 0.66)
        : clampNum(Math.max(sidebarAlpha + 0.02, 0.72 + topGlare * 0.10 + smokedShift - (expT - 0.389) * 0.05), 0.66, 0.85, 0.76))
      : (!isSmoked
        ? clampNum(0.64 + (1 - topGlare) * 0.10 + clearShift * 0.5 - (expT - 0.389) * 0.04, 0.62, 0.74, 0.66)
        : clampNum(0.72 + (1 - topGlare) * 0.10 + smokedShift * 0.6 - (expT - 0.389) * 0.04, 0.70, 0.82, 0.74));

    // 4) 右辅助栏 / Overview auxAlpha：clear 态轻盈（浅色 0.48..0.60），smoked 态 0.62..0.78
    const r03 = readCell(0, 3, meanL);
    const r13 = readCell(1, 3, meanL);
    const r23 = readCell(2, 3, meanL);
    const rightAvg = (r03 + r13 + r23) / 3;
    const rightWorstD = Math.max(rightAvg, Math.max(r03, r13, r23) * 0.88);
    const rightWorstL = Math.min(rightAvg, Math.min(r03, r13, r23) * 1.15);
    const auxAlpha = !light
      ? (!isSmoked
        ? clampNum(0.54 + rightWorstD * 0.14 + clearShift - (expT - 0.389) * 0.06, 0.48, 0.70, 0.56)
        : clampNum(0.65 + rightWorstD * 0.12 + smokedShift * 0.8 - (expT - 0.389) * 0.06, 0.62, 0.78, 0.70))
      : (!isSmoked
        ? clampNum(0.66 + (1 - rightWorstL) * 0.09 + clearShift * 0.5 - (expT - 0.389) * 0.04, 0.64, 0.76, 0.68)
        : clampNum(0.74 + (1 - rightWorstL) * 0.10 + smokedShift * 0.6 - (expT - 0.389) * 0.04, 0.72, 0.84, 0.78));

    // 5) 底部输入舱 inputAlpha：clear 态轻盈（浅色 0.50..0.60），smoked 态 0.68..0.82
    const b1 = readCell(2, 1, meanL);
    const b2 = readCell(2, 2, meanL);
    const botAvg = (b1 + b2) * 0.5;
    const botWorstD = Math.max(botAvg, Math.max(b1, b2) * 0.88);
    const botWorstL = Math.min(botAvg, Math.min(b1, b2) * 1.12);
    const inputAlpha = !light
      ? (!isSmoked
        ? clampNum(0.63 + botWorstD * 0.12 + clearShift * 0.9 - (expT - 0.389) * 0.06, 0.58, 0.76, 0.65)
        : clampNum(0.71 + botWorstD * 0.10 + smokedShift * 0.7 - (expT - 0.389) * 0.06, 0.68, 0.82, 0.74))
      : (!isSmoked
        ? clampNum(0.79 + (1 - botWorstL) * 0.07 + clearShift * 0.4 - (expT - 0.389) * 0.03, 0.78, 0.86, 0.80)
        : clampNum(0.82 + (1 - botWorstL) * 0.06 + smokedShift * 0.5 - (expT - 0.389) * 0.03, 0.80, 0.88, 0.84));

    // 6) 浅色 Luminous Veil 柔光薄纱（亮图 0.18~0.26、中调 0.30~0.44、暗图自适应抬至 0.52~0.64 稳保深墨 AA）
    const p85LightL = clampNum(d.p85Luma, 0, 1, 0.85);
    const effLightL = clampNum(meanL * 0.72 + p85LightL * 0.14 + p15L * 0.14, 0, 1, 0.72);
    const darkBoostL = effLightL < 0.35 ? clampNum((0.35 - effLightL) / 0.35, 0, 1, 0) * 0.18 : 0;
    const lightVeilAlpha = clampNum(0.20 + clampNum((0.86 - effLightL) / 0.68, 0, 1, 0.40) * 0.24 + darkBoostL, 0.18, 0.64, 0.34);

    // 7) 底层全局轻幕 scrimDimAlpha：暗色压轻 0.04..0.22，浅色联动 Luminous Veil 与明透度滑块
    let scrimDimAlpha;
    if (!light) {
      if (!isSmoked) {
        const baseDim = moodId === 'immersive' ? 0.055 : (moodId === 'editorial' ? 0.080 : 0.105);
        const glareDim = clampNum((meanL - 0.32) * 0.08, 0, 0.05, 0);
        scrimDimAlpha = clampNum(baseDim + glareDim - (expT - 0.389) * 0.18, 0.02, 0.24, 0.10);
      } else {
        const baseDim = moodId === 'focus' ? 0.165 : (moodId === 'immersive' ? 0.08 : (moodId === 'editorial' ? 0.11 : 0.13));
        const glareDim = clampNum((meanL - 0.28) * 0.08, 0, 0.055, 0);
        scrimDimAlpha = clampNum(baseDim + glareDim - (expT - 0.389) * 0.18, 0.04, 0.30, 0.13);
      }
    } else {
      const moodShiftL = moodId === 'immersive' ? -0.04 : (moodId === 'focus' ? 0.04 : 0);
      scrimDimAlpha = clampNum(lightVeilAlpha + moodShiftL - (expT - 0.389) * 0.14, 0.16, 0.64, lightVeilAlpha);
    }

    return {
      readingAlpha: r3(readingAlpha),
      sidebarAlpha: r3(sidebarAlpha),
      topbarAlpha: r3(topbarAlpha),
      auxAlpha: r3(auxAlpha),
      inputAlpha: r3(inputAlpha),
      scrimDimAlpha: r3(scrimDimAlpha),
      lightVeilAlpha: r3(lightVeilAlpha),
      glassBlurPx,
      glassSaturatePct,
      surfaceMode: resolvedSurface,
    };
  }

  // 12-grid localized eye-care cloud overlay behind reading column (tuned by directorMood)
  function buildLocalLightFieldCloud(rgb, dna, metrics, viewportW, isLight, curtainActive, directorMood) {
    if (!dna || !Array.isArray(dna.gridLuma) || dna.gridLuma.length < 3) {
      return 'linear-gradient(transparent,transparent)';
    }
    const moodProf = getDirectorMoodProfile(directorMood, dna, isLight);
    const lfGain = clampNum(moodProf.lightFieldGain, 0.55, 1.65, 1.0);
    const m = metrics || {};
    const vw = Math.max(320, Number(viewportW) || 1440);
    const seatL = Number.isFinite(m.seatLeft) ? m.seatLeft : 257;
    const seatW = Math.max(320, Number(m.seatWidth) || 1200);
    const colL = clampNum(m.colLeft, 0, seatW, 96);
    const colR = clampNum(m.colRight, colL + 240, seatW, Math.min(seatW, colL + 768));
    const xStartFrac = clampNum((seatL + colL) / vw, 0, 0.95, 0.22);
    const xEndFrac = clampNum((seatL + colR) / vw, xStartFrac + 0.1, 1.0, 0.72);
    const colStart = Math.max(0, Math.min(3, Math.floor(xStartFrac * 4)));
    const colEnd = Math.max(colStart, Math.min(3, Math.floor((xEndFrac - 0.001) * 4)));

    // 专注档收紧眩光阈值以守住 APCA |Lc|>=90，沉浸档适当放松提升边缘呼吸感
    const darkPivot = moodProf.id === 'focus' ? 0.30 : (moodProf.id === 'immersive' ? 0.42 : 0.36);
    const lightPivot = moodProf.id === 'focus' ? 0.36 : (moodProf.id === 'immersive' ? 0.24 : 0.30);
    let worstScore = 0;
    let worstRow = 1;
    let worstCol = colStart;
    for (let r = 0; r < 3; r++) {
      for (let c = colStart; c <= colEnd; c++) {
        const cellL = clampNum(dna.gridLuma[r] && dna.gridLuma[r][c], 0, 1, 0.2);
        const excess = isLight ? Math.max(0, lightPivot - cellL) : Math.max(0, cellL - darkPivot);
        if (excess > worstScore) {
          worstScore = excess;
          worstRow = r;
          worstCol = c;
        }
      }
    }
    const triggerFloor = moodProf.id === 'focus' ? 0.04 : 0.06;
    if (worstScore < triggerFloor) {
      return 'linear-gradient(transparent,transparent)';
    }
    const cellVpX = ((worstCol + 0.5) / 4) * vw;
    const seatX = clampNum(cellVpX - seatL, colL + 36, Math.max(colL + 36, colR - 36), (colL + colR) * 0.5);
    const cxPct = clampNum((seatX / seatW) * 100, 14, 72, 38).toFixed(1);
    const cyPct = (worstRow === 0 ? 22 : worstRow === 1 ? 48 : 76).toFixed(1);
    const baseAlpha = clampNum(0.08 + worstScore * 0.34, 0.08, 0.28, 0.14);
    const tunedAlpha = clampNum(baseAlpha * lfGain, 0.06, 0.36, baseAlpha);
    const cloudA = tunedAlpha;
    const rgbStr = rgbTuple(rgb);
    return `radial-gradient(46% 36% at ${cxPct}% ${cyPct}%,rgba(${rgbStr},${cloudA.toFixed(3)}) 0%,rgba(${rgbStr},${(cloudA * 0.42).toFixed(3)}) 52%,transparent 100%)`;
  }

  // Bidirectional cross-theme highlight rolloff (dark + bright art) & rice-paper veil (light + dark art) + AgX/Bokeh tuning
  function computeCrossThemeProtection(dna, isLight, directorMood) {
    const meanLuma = clampNum(dna && dna.meanLuma, 0, 1, isLight ? 0.78 : 0.12);
    const p85Luma = clampNum(dna && dna.p85Luma, 0, 1, isLight ? 0.88 : 0.22);
    const isDarkBrightCross = !isLight && (meanLuma > 0.48 || p85Luma > 0.72);
    const isLightDarkCross = Boolean(isLight && meanLuma < 0.26);
    const moodProf = getDirectorMoodProfile(directorMood, dna, isLight);
    let highlightRolloff = 0;
    let glareExcess = 0;
    if (isDarkBrightCross) {
      glareExcess = clampNum(
        Math.max((meanLuma - 0.48) / 0.42, (p85Luma - 0.72) / 0.28),
        0,
        1,
        0
      );
      const moodShift = moodProf.id === 'focus' ? -0.03 : (moodProf.id === 'immersive' ? 0.02 : 0);
      highlightRolloff = Number(clampNum(0.90 - glareExcess * 0.12 + moodShift, 0.74, 0.92, 0.84).toFixed(3));
    }
    const agxKnee = Number(clampNum(
      moodProf.agxKnee - (isDarkBrightCross ? glareExcess * 0.12 : 0),
      0.64,
      0.92,
      moodProf.agxKnee
    ).toFixed(3));
    const bokehStrength = Number(clampNum(
      moodProf.bokehStrength + (isLightDarkCross ? 0.06 : 0),
      0,
      0.85,
      moodProf.bokehStrength
    ).toFixed(3));
    return {
      isDarkBrightCross,
      isLightDarkCross,
      highlightRolloff,
      paperVeilMeltFloor: isLightDarkCross ? 0.90 : 0,
      paperVeilIslandFloor: isLightDarkCross ? 0.96 : 0,
      directorMood: moodProf.id,
      agxKnee,
      agxShoulder: moodProf.agxShoulder,
      bokehStrength,
      polarityPressure: moodProf.polarityPressure || (dna && dna.polarityPressure) || null,
    };
  }

  // 一站式导出 4 档导演气质对光学舞台（AgX / 散景 / 局部光场 / APCA 地板）的完整调谐包
  function resolveDirectorMoodTokens(directorMood, dna, isLight) {
    const profile = getDirectorMoodProfile(directorMood, dna, isLight);
    const cross = computeCrossThemeProtection(dna, isLight, profile.id);
    return {
      mood: profile.id,
      profile,
      targetApcaLc: profile.targetApcaLc,
      auxApcaLc: profile.auxApcaLc,
      exposureBias: profile.exposureBias,
      readingAlphaBias: profile.readingAlphaBias,
      edgeOpenness: profile.edgeOpenness,
      lightFieldGain: profile.lightFieldGain,
      saturationScale: profile.saturationScale,
      depthSandwichAllowed: profile.depthSandwichAllowed,
      homePlaqueEmphasis: profile.homePlaqueEmphasis,
      compositionBias: profile.compositionBias,
      agxKnee: cross.agxKnee,
      agxShoulder: cross.agxShoulder,
      bokehStrength: cross.bokehStrength,
      highlightRolloff: cross.highlightRolloff,
      polarityPressure: cross.polarityPressure,
    };
  }

  function resolveFocalAndObjectPos(adv, focalPoint, smartComposition, layoutMetrics) {
    const mode = (adv && adv.focalMode) || 'auto';
    if (mode === 'left') return { objPos: '20% 45%', fx: 0.24, fy: 0.45, objectPositionX: 20, objectPositionY: 45, avoidanceMode: 'manual-left' };
    if (mode === 'center') return { objPos: '50% 45%', fx: 0.50, fy: 0.45, objectPositionX: 50, objectPositionY: 45, avoidanceMode: 'manual-center' };
    if (mode === 'right') return { objPos: '80% 45%', fx: 0.78, fy: 0.45, objectPositionX: 80, objectPositionY: 45, avoidanceMode: 'manual-right' };

    const sc = smartComposition
      || (focalPoint && focalPoint.smartComposition)
      || (adv && adv.smartComposition)
      || (focalPoint && typeof focalPoint.objectPositionX === 'number' ? focalPoint : null);

    if (sc && Number.isFinite(sc.objectPositionX) && Number.isFinite(sc.objectPositionY) && clampNum(sc.confidence, 0, 1, 0) >= 0.15) {
      const moodProf = getDirectorMoodProfile(adv && adv.directorMood, null, false);
      const bias = clampNum(moodProf.compositionBias, 0.4, 1.0, 0.88);
      const baseCenterX = layoutMetrics && layoutMetrics.narrow ? 50 : 46;
      const objX = Math.round(clampNum(baseCenterX + (sc.objectPositionX - baseCenterX) * bias, 14, 86, sc.objectPositionX));
      const objY = Math.round(clampNum(42 + (sc.objectPositionY - 42) * bias, 18, 72, sc.objectPositionY));
      const fx = clampNum(sc.focalX, 0.12, 0.88, 0.5);
      const fy = clampNum(sc.focalY, 0.15, 0.85, 0.42);
      return {
        objPos: `${objX}% ${objY}%`,
        fx,
        fy,
        objectPositionX: objX,
        objectPositionY: objY,
        avoidanceMode: sc.avoidanceMode || 'smart-avoidance',
      };
    }

    const fp = focalPoint || { fx: 0.5, fy: 0.42 };
    const fx = clampNum(fp.fx, 0.12, 0.88, 0.5);
    const fy = clampNum(fp.fy, 0.15, 0.85, 0.42);
    let objX;
    let guideFx;
    if (fx > 0.60) {
      objX = Math.round(clampNum(fx * 100, 60, 84, 72));
      guideFx = fx;
    } else if (fx < 0.38) {
      objX = Math.round(clampNum(fx * 100, 16, 40, 26));
      guideFx = fx;
    } else {
      objX = 32;
      guideFx = 0.74;
    }
    const objY = Math.round(clampNum(fy * 88, 22, 66, 40));
    return { objPos: `${objX}% ${objY}%`, fx: guideFx, fy, objectPositionX: objX, objectPositionY: objY, avoidanceMode: 'legacy-focal' };
  }

  const exported = {
    EASING_SCRIM_STOPS,
    getStaticBlueNoiseUri,
    buildMeltScrimGradient,
    buildClearFeatherCloudGradient,
    buildSidebarMeltGradient,
    buildTopGuardGradient,
    buildAdaptiveTopGuardGradient: buildTopGuardGradient,
    buildLocalLightFieldCloud,
    buildLocalGlareCloudGradient: buildLocalLightFieldCloud,
    computeCrossThemeProtection,
    computeZonalSmokedGlassAlphas,
    resolveDirectorMoodTokens,
    resolveFocalAndObjectPos,
  };

  G.__agPrismWpOpticsTokens = exported;
  if (typeof window !== 'undefined') {
    window.__agPrismWpOpticsTokens = exported;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
