// Obsidian Prism — Channel 7 v5 Procedural Optical Worlds & Atmosphere Engine
// Exposes Golden Trio (obsidian-caustics, daylight-blinds, liquid-mica) + full legacy alias compatibility.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const masterMod =
    G.__agPrismWpMasterShaders ||
    (typeof window !== 'undefined' && window.__agPrismWpMasterShaders) ||
    (typeof require === 'function' ? (() => { try { return require('./master-shaders.js'); } catch { return null; } })() : null);

  const BUILTIN_WORLDS = [
    { id: 'obsidian-caustics', kind: 'webgl-shader', polarity: 'dark', defaultTone: [91, 137, 214] },
    { id: 'daylight-blinds', kind: 'master-depth-avif', polarity: 'light', defaultTone: [204, 162, 108], assets: { beauty: '/masters/daylight-blinds.avif', depth: '/masters/daylight-blinds-depth.png' } },
    { id: 'liquid-mica', kind: 'webgl-shader', polarity: 'dual', defaultTone: [122, 167, 248] },
  ];
  const LEGACY_WORLD_ALIASES = Object.freeze({ 'obsidian-facets': 'obsidian-caustics', 'monolith-meridian': 'liquid-mica' });

  function resolveBuiltinWorldId(id) {
    const raw = String(id || '').trim().toLowerCase();
    if (raw === 'obsidian-caustics' || raw === 'daylight-blinds' || raw === 'liquid-mica') return raw;
    return LEGACY_WORLD_ALIASES[raw] || 'obsidian-caustics';
  }

  const ra = (s, a) => (a === undefined ? `rgba(${s})` : `rgba(${s},${a})`);
  const PR = {
    'obsidian-dark': [0, '#090a0f', [11, 11, 14], [9, 9, 11], [236, 236, 239], [91, 137, 214], ['28,32,46,.88', '9,10,14,.94'], ['#07080d', '#0c0f18', '#131018']],
    'warm-dark': [0, '#11100f', [20, 20, 19], [16, 16, 15], [238, 236, 230], [217, 119, 87], ['38,34,30,.88', '16,15,14,.94'], ['#0d0c0b', '#151311', '#1a1513']],
    'crystal-light': [1, '#edf2f8', [244, 247, 251], [232, 238, 246], [15, 23, 42], [37, 99, 235], ['255,255,255,.88', '202,216,236,.6'], ['#eef3fa', '#e4ecf7', '#f2eee7']],
    'alabaster-light': [1, '#f3efe6', [246, 244, 238], [235, 230, 220], [30, 27, 24], [201, 100, 66], ['255,253,248,.9', '225,216,202,.62'], ['#f5f1e8', '#ede7da', '#e6ded0']],
  };
  const THEME_PROFILES = Object.fromEntries(Object.entries(PR).map(([k, v]) => [k, { isLight: !!v[0], baseBg: v[1], scrimRgb: v[2], sidebarRgb: v[3], fgRgb: v[4], accentRgb: v[5], slab: v[6].map((x) => ra(x)), stops: v[7] }]));
  const ACC = { blue: [76, 141, 246], violet: [155, 114, 203], amber: [217, 119, 87], emerald: [80, 163, 123], rose: [217, 101, 112], gold: [242, 184, 75] };

  const M = Math, cl = (v, a, b) => (v < a ? a : v > b ? b : v), lr = (a, b, t) => a + (b - a) * t;
  const st = (g, s) => { for (let i = 0; i < s.length; i += 2) g.addColorStop(s[i], s[i + 1]); return g; };
  const lg = (c, a, b, d, e, s) => st(c.createLinearGradient(a, b, d, e), s);
  const rg = (c, x, y, r0, r1, s) => st(c.createRadialGradient(x, y, r0, x, y, r1), s);
  const fr = (c, g, x, y, w, h) => { c.fillStyle = g; c.fillRect(x, y, w, h); };

  function resolveThemeProfile(th, pal, lp, ak) {
    const k = th === 'light' ? (lp === 'alabaster' || pal === 'warm' ? 'alabaster-light' : 'crystal-light') : (pal === 'warm' ? 'warm-dark' : 'obsidian-dark');
    const b = THEME_PROFILES[k] || THEME_PROFILES['obsidian-dark'], a = ACC[ak] || b.accentRgb;
    return { key: k, isLight: b.isLight, baseBg: b.baseBg, scrimRgb: b.scrimRgb.slice(), sidebarRgb: b.sidebarRgb.slice(), fgRgb: b.fgRgb.slice(), accentRgb: a.slice(), slab: b.slab, stops: b.stops };
  }

  const COLS = 11, ROWS = 7;
  const PTS = Array.from({ length: ROWS + 1 }, (_, r) => Array.from({ length: COLS + 1 }, (_, c) => [(c + (c && c < COLS ? M.sin(r * 13.7 + c * 7.3) * 0.34 : 0)) / COLS, (r + (r && r < ROWS ? M.cos(r * 5.9 + c * 17.1) * 0.34 : 0)) / ROWS]));
  const DUST = Array.from({ length: 40 }, (_, i) => ({ x: (((M.sin(i * 19.1) * 43758.5) % 1) + 1) % 1, y: (((M.cos(i * 37.7) * 29183.3) % 1) + 1) % 1, vx: M.sin(i * 5.3) * 0.007, vy: -0.0035 - (i % 5) * 0.002, r: 0.85 + (i % 4) * 0.5, ph: i * 1.17 }));

  function renderObsidianFacets(c, w, h, t, p, pr) {
    const L = pr.isLight, a = pr.accentRgb, lx = 0.34 + p.x * 0.2, ly = 0.28 + p.y * 0.18;
    const wm = pr.key === 'alabaster-light' ? 6 : pr.key === 'warm-dark' ? 4 : 0, mx = L ? [0.16, 0.14, 0.18, 188, 254] : [0.34, 0.3, 0.4, 8, 194];
    fr(c, pr.baseBg, 0, 0, w, h);
    let i = 0;
    for (let r = 0; r < ROWS; r++) for (let x = 0; x < COLS; x++) {
      const q = PTS[r][x], q1 = PTS[r][x + 1], q2 = PTS[r + 1][x], q3 = PTS[r + 1][x + 1];
      for (const tr of (r + x) % 2 ? [[q, q1, q2], [q1, q3, q2]] : [[q, q1, q3], [q, q3, q2]]) {
        const sh = 0.5 + 0.5 * M.sin(t * 0.82 + (++i) * 1.618) * M.cos(t * 1.16 + i * 0.71);
        const sp = M.max(0, 1 - M.hypot((tr[0][0] + tr[1][0] + tr[2][0]) / 3 - lx, (tr[0][1] + tr[1][1] + tr[2][1]) / 3 - ly) * 1.46);
        const gl = sp * sp * (0.55 + 0.45 * sh), b = L ? 224 + M.round((sh - 0.5) * 12 + gl * 22) : 12 + M.round(sh * 10 + gl * 26);
        const ch = (v, k) => cl(M.round(lr(v, a[k], gl * mx[k])), mx[3], mx[4]);
        c.beginPath(); c.moveTo(tr[0][0] * w, tr[0][1] * h); c.lineTo(tr[1][0] * w, tr[1][1] * h); c.lineTo(tr[2][0] * w, tr[2][1] * h); c.closePath();
        c.fillStyle = `rgb(${ch(b + wm, 0)},${ch(b + 1, 1)},${ch(b + 5 - wm, 2)})`; c.fill();
        c.strokeStyle = ra('255,255,255', ((L ? 0.34 : 0.03) + gl * (L ? 0.38 : 0.13)).toFixed(2)); c.lineWidth = 0.7; c.stroke();
      }
    }
    fr(c, lg(c, 0, 0, w, h, [0, ra(a, L ? 0.1 : 0.12), 0.5, ra('155,114,203,.06'), 1, ra(L ? '217,119,87,.08' : '242,184,75,.07')]), 0, 0, w, h);
  }

  function renderMonolithMeridian(c, w, h, t, p, pr) {
    const L = pr.isLight, a = pr.accentRgb, s = pr.stops || ['#07080d', '#0c0f18', '#131018'], ink = L ? '15,23,42' : '235,240,255';
    fr(c, lg(c, 0, 0, w, h, [0, s[0], 0.55, s[1], 1, s[2]]), 0, 0, w, h);
    const cx = w * (0.5 + p.x * 0.045), cy = h * (0.46 + p.y * 0.035);
    c.save(); c.translate(cx, cy); c.rotate(-0.27 + M.sin(t * 0.32) * 0.05 + p.x * 0.1);
    fr(c, lg(c, -w * 0.36, 0, w * 0.36, 0, [0, ra('76,141,246,0'), 0.32, ra(L ? '37,99,235,.14' : '76,141,246,.22'), 0.5, ra(a, L ? 0.24 : 0.34), 0.68, ra(L ? '155,114,203,.12' : '217,101,112,.18'), 1, ra('242,184,75,0')]), -w * 0.4, -h * 0.85, w * 0.8, h * 1.7);
    c.restore();
    const sw = M.min(w * 0.13, 144), sh = h * 0.58, sx = cx - sw / 2, sy = cy - sh / 2, md = M.min(w, h);
    fr(c, lg(c, sx, sy, sx + sw, sy + sh, [0, pr.slab[0], 1, pr.slab[1]]), sx, sy, sw, sh);
    c.strokeStyle = ra(ink, L ? 0.14 : 0.16); c.lineWidth = 1; c.strokeRect(sx, sy, sw, sh);
    const arc = (r, a0, a1, sc, lw) => { c.strokeStyle = sc; c.lineWidth = lw; c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke(); };
    [0.21, 0.33, 0.45].forEach((f, i) => { const r = md * f, a0 = t * (0.2 - i * 0.055) + i * 1.85; arc(r, 0, M.PI * 2, ra(ink, (0.13 - i * 0.03).toFixed(2)), i ? 0.75 : 1.1); arc(r, a0, a0 + 0.68, ra(a, (0.6 - i * 0.15).toFixed(2)), 1.8); });
    c.strokeStyle = ra(ink, 0.1); c.lineWidth = 1; c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, h); c.moveTo(0, cy); c.lineTo(w, cy);
    for (let i = -7; i <= 7; i++) if (i) { const l = i % 2 ? 4 : 9, ty = cy + i * 28; c.moveTo(cx - l, ty); c.lineTo(cx + l, ty); }
    c.stroke();
  }

  function renderBuiltinWorld(c, id, w, h, t, p, pr, ripple) {
    if (!c || w <= 0 || h <= 0) return;
    const ptr = p || { x: 0, y: 0 }, prof = pr || THEME_PROFILES['obsidian-dark'];
    if (masterMod && typeof masterMod.renderMasterWorld2D === 'function') {
      masterMod.renderMasterWorld2D(c, resolveBuiltinWorldId(id), w, h, t || 0, ptr, prof, ripple || 0);
      return;
    }
    if (id === 'monolith-meridian' || id === 'liquid-mica') renderMonolithMeridian(c, w, h, t || 0, ptr, prof);
    else renderObsidianFacets(c, w, h, t || 0, ptr, prof);
  }

  function renderAtmosphereLayer(c, w, h, dt, t, o) {
    if (!c || w <= 0 || h <= 0) return;
    c.clearRect(0, 0, w, h);
    const vb = o.vibe || 'ambient', mt = o.motion || 'standard';
    if (vb === 'static' || mt === 'off' || o.disableParticles) return;
    const L = !!o.isLight, tn = o.tintRgb || [91, 137, 214], mm = mt === 'ultra' ? 1 : mt === 'standard' ? 0.72 : 0.25, rx = vb === 'reactive';
    const ag = o.agent || {}, ph = ag.phase || 'idle', vf = +ag.vialFill || 0;
    if (rx) {
      if (ag.streaming || /^(?:start|streaming|thinking)$/.test(ph)) { const sx = (((t * 0.16) % 1.4) - 0.2) * w; fr(c, lg(c, sx - 180, 0, sx + 180, h * 0.56, [0, ra('76,141,246,0'), 0.5, ra(tn, L ? 0.14 : 0.22), 1, ra('155,114,203,0')]), 0, 0, w, h * 0.68); }
      if (vf >= 0.78) fr(c, rg(c, w * 0.94, h * 0.36, 10, w * 0.3, [0, ra('242,162,75', (0.24 * cl((vf - 0.78) / 0.22, 0.2, 1) * (0.72 + 0.28 * M.sin(t * 2.8))).toFixed(2)), 1, ra('242,162,75,0')]), 0, 0, w, h * 0.68);
      if (ph === 'approval' || ph === 'error') { const k = ph === 'error' ? '229,83,75' : '242,184,75'; fr(c, lg(c, 0, 0, 0, h * 0.16, [0, ra(k, (0.2 * (0.5 + 0.5 * M.sin(t * 3))).toFixed(2)), 1, ra(k, 0)]), 0, 0, w, h * 0.18); }
      else if (ph === 'long-task-complete' || ph === 'done') fr(c, lg(c, 0, 0, w, h * 0.42, [0, ra('80,163,123,0'), 0.5, ra('80,163,123,.18'), 1, ra('80,163,123,0')]), 0, 0, w, h * 0.52);
    }
    const n = mt === 'subtle' ? 14 : rx ? 36 : 24, maxY = h * 0.68;
    for (let i = 0; i < n; i++) {
      const p = DUST[i];
      if (dt > 0 && mt !== 'subtle') { p.x = (p.x + p.vx * dt * mm + 1) % 1; p.y = (p.y + p.vy * dt * mm + 1) % 1; }
      const al = (L ? 0.22 : 0.36) * (0.45 + 0.55 * M.sin(t * 1.3 + p.ph));
      c.fillStyle = i % 3 ? ra(L ? '255,255,255' : '232,238,255', (L ? al * 1.1 : al).toFixed(2)) : ra(tn, al.toFixed(2));
      c.beginPath(); c.arc(p.x * w, p.y * maxY, p.r, 0, M.PI * 2); c.fill();
    }
    const ch = M.max(110, M.round(h * 0.32)), cy = M.max(0, h - ch);
    c.save(); c.globalCompositeOperation = 'destination-out';
    fr(c, lg(c, 0, cy, 0, h, [0, ra('0,0,0,0'), 0.45, ra('0,0,0,.75'), 1, ra('0,0,0,1')]), 0, cy, w, ch);
    c.restore();
  }

  const rel = (cv) => { if (cv) try { cv.width = cv.height = 0; } catch {} };

  function createProceduralEngine(o) {
    const W = (o && o.window) || G;
    const D = (o && o.document) || W.document || null;
    const onBgSwap = (o && typeof o.onCanvasSwap === 'function') ? o.onCanvasSwap : null;
    const raf = W.requestAnimationFrame ? W.requestAnimationFrame.bind(W) : null;
    const caf = W.cancelAnimationFrame ? W.cancelAnimationFrame.bind(W) : null;
    let bg = null, fx = null, bC = null, fC = null, glRend = null;
    let bgCtxKind = '', glFailed = false, painted = false, paintedKey = '';
    let rid = 0, last = 0, lastD = 0, tS = 0, wTo = 0, rStart = 0, rDur = 0, run = false, dead = false;
    let reducedMotion = Boolean(o && o.reducedMotion);
    const pT = { x: 0, y: 0 }, pC = { x: 0, y: 0 };
    const cfg = {
      useBuiltin: false, builtinId: 'obsidian-caustics', theme: 'dark', palette: 'obsidian', lightPreset: 'crystal',
      accentKey: '', motion: 'standard', vibe: 'ambient', disableParticles: false, maxDpr: 1.25,
      tintRgb: [91, 137, 214], paused: true, hitlGlow: 0, agent: {},
    };
    const now = () => (W.performance && typeof W.performance.now === 'function' ? W.performance.now() : Date.now());
    const frz = () => reducedMotion || cfg.motion === 'off' || cfg.motion === 'subtle' || (cfg.vibe === 'static' && !cfg.useBuiltin) || (cfg.disableParticles && !cfg.useBuiltin);
    const worldKey = () => `${cfg.useBuiltin ? 1 : 0}|${resolveBuiltinWorldId(cfg.builtinId)}|${cfg.theme}|${cfg.palette}|${cfg.lightPreset}|${cfg.accentKey}`;
    const sz = (cv) => {
      const d = M.min(cfg.maxDpr || 1.25, +W.devicePixelRatio || 1);
      const w = cl(M.round((+W.innerWidth || 1280) * d * 0.75), 320, 1920), h = cl(M.round((+W.innerHeight || 720) * d * 0.75), 200, 1080);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      return { w, h };
    };
    const disposeGl = () => { if (glRend) { try { glRend.destroy(); } catch {} glRend = null; } };
    const swapBgCanvas = () => {
      if (!bg) return null;
      const old = bg, parent = old.parentNode || old.parentElement, doc = old.ownerDocument || D;
      disposeGl(); bC = null; bgCtxKind = ''; painted = false; paintedKey = '';
      if (!parent || !doc || typeof doc.createElement !== 'function') { rel(old); return old; }
      const nx = doc.createElement('canvas');
      if (old.id) nx.id = old.id;
      if (old.className) nx.className = old.className;
      if (old.style && nx.style && typeof old.style.cssText === 'string' && old.style.cssText) nx.style.cssText = old.style.cssText;
      if (typeof old.getAttribute === 'function' && typeof nx.setAttribute === 'function') {
        for (const a of ['aria-hidden', 'translate', 'data-no-translate', 'data-ag-localization-skip', 'data-agy-no-translate', 'data-antigravity-zh-skip', 'data-ag-no-i18n', 'data-agi18n-ignore', 'data-ag-owned']) {
          const v = old.getAttribute(a);
          if (v !== null) nx.setAttribute(a, v);
        }
      }
      if (old.style && nx.style && typeof old.style.getPropertyValue === 'function' && typeof nx.style.setProperty === 'function') {
        for (const p of ['--ag-prism-wp-opacity', '--ag-prism-wp-blur', '--ag-prism-wp-filter', '--ag-prism-wp-fit']) {
          const pv = old.style.getPropertyValue(p);
          if (pv) nx.style.setProperty(p, pv);
        }
      }
      rel(old);
      if (typeof parent.replaceChild === 'function') parent.replaceChild(nx, old);
      else if (typeof parent.insertBefore === 'function' && typeof parent.removeChild === 'function') { parent.insertBefore(nx, old); parent.removeChild(old); }
      else if (typeof old.replaceWith === 'function') old.replaceWith(nx);
      else return old;
      bg = nx;
      if (onBgSwap) try { onBgSwap(nx, old); } catch {}
      return nx;
    };
    const ensureBgContext = (canon) => {
      if (!bg) return;
      const wantGl = Boolean((canon === 'obsidian-caustics' || canon === 'liquid-mica') && !glFailed && masterMod && typeof masterMod.createMasterShaderRenderer === 'function');
      if (wantGl) {
        if (bgCtxKind === '2d') swapBgCanvas();
        if (!glRend && bg) {
          const r = masterMod.createMasterShaderRenderer(bg, { window: W, maxDpr: cfg.maxDpr, reducedMotion });
          if (r && r.mode === 'webgl2') { glRend = r; bgCtxKind = 'webgl2'; return; }
          if (r) try { r.destroy(); } catch {}
          glFailed = true;
        } else if (glRend) return;
      } else if (glRend || bgCtxKind === 'webgl2') {
        swapBgCanvas();
      }
      if (!bC && bg && typeof bg.getContext === 'function') {
        try { bC = bg.getContext('2d'); } catch { bC = null; }
        if (!bC) {
          swapBgCanvas();
          if (bg && typeof bg.getContext === 'function') { try { bC = bg.getContext('2d'); } catch { bC = null; } }
        }
        if (bC) bgCtxKind = '2d';
      }
    };
    const stop = (v) => {
      if (rid && caf) try { caf(rid); } catch {}
      rid = 0; run = false;
      if (v) { painted = false; paintedKey = ''; if (glRend) try { glRend.releaseBackingStore(); } catch {} else rel(bg); rel(fx); }
    };
    const getRipple = (ms) => {
      if (reducedMotion || rDur <= 0) return 0;
      const el = ms - rStart;
      if (el >= rDur) { rDur = rStart = 0; return 0; }
      return el > 0 ? cl(el / rDur, 0, 1) : 0;
    };
    const draw = (dt, ms) => {
      if (dead) return;
      const pr = resolveThemeProfile(cfg.theme, cfg.palette, cfg.lightPreset, cfg.accentKey);
      const rp = getRipple(Number.isFinite(ms) ? ms : now());
      if (cfg.useBuiltin && bg) {
        const canon = resolveBuiltinWorldId(cfg.builtinId);
        ensureBgContext(canon);
        if (glRend && (canon === 'obsidian-caustics' || canon === 'liquid-mica')) {
          glRend.setReducedMotion(reducedMotion || cfg.motion === 'off');
          glRend.setMaxDpr(cfg.maxDpr);
          const ok = glRend.render({ worldId: canon, profile: pr, width: +W.innerWidth || 1280, height: +W.innerHeight || 720, dpr: +W.devicePixelRatio || 1, timeSec: tS, pointer: pC, ripple: rp, hitlGlow: cfg.hitlGlow || 0 });
          if (ok) { painted = true; paintedKey = worldKey(); }
        } else if (bC && bg) {
          const s = sz(bg); renderBuiltinWorld(bC, canon, s.w, s.h, tS, pC, pr, rp);
          painted = true; paintedKey = worldKey();
        }
      }
      if (fx) {
        if (reducedMotion || cfg.vibe === 'static' || cfg.motion === 'off' || cfg.disableParticles) { if (fx.width || fx.height) rel(fx); }
        else {
          if (!fC && typeof fx.getContext === 'function') { try { fC = fx.getContext('2d'); } catch { fC = null; } }
          if (fC) { const s = sz(fx); renderAtmosphereLayer(fC, s.w, s.h, dt, tS, { ...cfg, isLight: pr.isLight, tintRgb: cfg.tintRgb || pr.accentRgb }); }
        }
      }
    };
    const tick = (ms) => {
      rid = 0;
      const hasR = !reducedMotion && rDur > 0 && ms < rStart + rDur;
      if (dead || cfg.paused || (frz() && !hasR)) return void (run = false);
      if (lastD && ms - lastD < (hasR ? 16 : cfg.motion === 'ultra' ? 33 : 42)) return void (raf && (rid = raf(tick)));
      const dt = last ? cl((ms - last) / 1000, 0.001, 0.1) : 0.016;
      last = lastD = ms;
      if (!reducedMotion) tS += dt;
      pC.x += (pT.x - pC.x) * M.min(1, dt * 6); pC.y += (pT.y - pC.y) * M.min(1, dt * 6);
      draw(dt, ms);
      const a = cfg.agent || {}, aw = cfg.vibe === 'reactive' && !!(a.streaming || (a.phase && a.phase !== 'idle' && a.phase !== 'focus-fade'));
      const more = (!reducedMotion && rDur > 0) || (!frz() && (ms < wTo || (cfg.motion === 'ultra' && aw) || M.abs(pT.x - pC.x) > 0.003 || M.abs(pT.y - pC.y) > 0.003));
      if (more && raf) rid = raf(tick);
      else run = false;
    };
    const wake = (d) => {
      if (dead || cfg.paused) return;
      wTo = M.max(wTo, now() + (Number.isFinite(d) ? d : 1200));
      if (frz() && rDur <= 0) return draw(0);
      if (!run && raf) { run = true; last = 0; rid = raf(tick); }
      else if (!raf) draw(0);
    };

    return {
      attach(b, f) {
        if (b !== bg) { disposeGl(); bg = b || null; bC = null; bgCtxKind = ''; glFailed = false; painted = false; paintedKey = ''; }
        if (f !== fx) { fx = f || null; fC = null; }
      },
      configure(n) {
        if (dead || !n || typeof n !== 'object') return;
        const wp = cfg.paused;
        Object.assign(cfg, n);
        if (n.reducedMotion !== undefined) reducedMotion = Boolean(n.reducedMotion);
        const wk = worldKey();
        if (cfg.paused) {
          if (n.releaseVram) return stop(true);
          stop(false);
          const uninit = Boolean(bg && ((bg.width <= 300 && bg.height <= 150) || bg.width === 0 || bg.height === 0));
          if (cfg.useBuiltin && bg && (n.forceRedraw || !painted || paintedKey !== wk || uninit)) draw(0);
          return;
        }
        if (reducedMotion || cfg.motion === 'off' || cfg.motion === 'subtle' || (cfg.disableParticles && !cfg.useBuiltin)) { stop(false); return draw(0); }
        if (wp || n.forceRedraw || (cfg.useBuiltin && (!painted || paintedKey !== wk))) draw(0);
        if ((cfg.vibe !== 'static' && !cfg.disableParticles) || cfg.useBuiltin) wake(1200);
      },
      setPointer(x, y) { pT.x = cl(+x || 0, -1, 1); pT.y = cl(+y || 0, -1, 1); if (!cfg.paused && !frz()) wake(1200); },
      setReducedMotion(flag) {
        reducedMotion = Boolean(flag);
        if (glRend) glRend.setReducedMotion(reducedMotion);
        if (reducedMotion) { rDur = 0; stop(false); if (!dead && !cfg.paused) draw(0); }
      },
      triggerRipple(ms) {
        if (dead || cfg.paused || reducedMotion) return;
        rStart = now(); rDur = cl(Number(ms) || 600, 180, 900);
        if (!run && raf) { run = true; last = 0; rid = raf(tick); }
        else if (!raf) { draw(0, rStart + rDur * 0.5); rDur = 0; }
      },
      renderStaticFrame: () => { if (!dead) draw(0); },
      wake,
      pause: (v) => { cfg.paused = true; rDur = 0; stop(Boolean(v)); },
      isRunning: () => run,
      getMode: () => (glRend ? glRend.mode : (bgCtxKind || '2d')),
      getBgCanvas: () => bg,
      destroy: () => { dead = true; rDur = 0; stop(true); disposeGl(); bg = fx = bC = fC = null; bgCtxKind = ''; },
    };
  }

  const E = {
    BUILTIN_WORLDS, LEGACY_WORLD_ALIASES, THEME_PROFILES, resolveBuiltinWorldId, resolveThemeProfile,
    renderObsidianFacets, renderMonolithMeridian, renderBuiltinWorld, renderAtmosphereLayer, createProceduralEngine,
  };
  G.__agPrismWallpaperProcedural = E;
  if (typeof window !== 'undefined') window.__agPrismWallpaperProcedural = E;
  if (typeof module === 'object' && module.exports) module.exports = E;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
