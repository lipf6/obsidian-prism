// Wave O Track 2: Full-polychrome dark prism (Moonlight Opal + 12-sector cine harmonies), bright-wallpaper obsidian scrim, 0 orange border & conv-aura/rim tests
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');

const color = require(path.join(WP_DIR, 'optics-color.js'));
const vision = require(path.join(WP_DIR, 'optics-vision.js'));
const dnaMod = require(path.join(WP_DIR, 'optics-dna.js'));
const theaterCss = require(path.join(WP_DIR, 'optics-css-theater.js'));
const stageBridge = require(path.join(WP_DIR, 'stage-bridge.js'));
const { WALLPAPER_CSS, WALLPAPER_CSS_DARK } = require(path.join(WP_DIR, 'optics-css.js'));
const { createPrismRimCanvasController } = require(path.join(ROOT, 'prism-rim-canvas.js'));

const VALID_PERSONAS = new Set([
  'achromatic-silver',
  'muted-pastel',
  'monochrome-jewel',
  'duotone-contrast',
  'polychrome-prism',
]);

const normH = (h) => (((Number(h) || 0) % 360) + 360) % 360;
const hueDiff = (a, b) => {
  const d = Math.abs(normH(a) - normH(b));
  return d > 180 ? 360 - d : d;
};
const maxHueSpread = (hs) => {
  let best = 0;
  for (let i = 0; i < hs.length; i++) {
    for (let j = i + 1; j < hs.length; j++) best = Math.max(best, hueDiff(hs[i], hs[j]));
  }
  return best;
};
const isMudZone = (o) => o.H >= 92 && o.H <= 122 && o.C > 0.045;
const isToxicGreen = (o) => o.H >= 125 && o.H <= 150 && o.C > 0.175;
const isPureRed = (h) => { const x = normH(h); return x >= 348 || x <= 26; };
const isPureGreen = (h) => { const x = normH(h); return x >= 118 && x <= 165; };
function makeFrame(painter, w = 64, h = 36) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = painter(x, y, w, h);
      const off = (y * w + x) * 4;
      buf[off] = r;
      buf[off + 1] = g;
      buf[off + 2] = b;
      buf[off + 3] = a;
    }
  }
  return buf;
}
function checkBrandWcag(brand) {
  const fgRgb = brand.fg === '#ffffff' ? [255, 255, 255] : [14, 16, 21];
  const ratio = color.contrastRatioFromLuma(color.relativeLuminance(brand.rgb), color.relativeLuminance(fgRgb));
  assert.ok(ratio >= 4.5, `Brand accent ${brand.hex} vs ${brand.fg} contrast must be >= 4.5 (got ${ratio.toFixed(2)})`);
}

test('5-persona taxonomy: achromatic-silver B&W/ink emits bright Moonlight Opal Prism (C 0.095..0.135, L 0.76..0.86, 0 fluorescent green)', () => {
  const bwStarPx = makeFrame((x, y) => ((x + y) % 19 === 0 ? [242, 244, 248] : [18, 19, 22]));
  const bwInkPx = makeFrame((_x, y) => (y > 26 ? [36, 37, 40] : [220, 221, 224]));

  const dnaDark = dnaMod.analyzeArtworkDna(bwStarPx, 64, 36, { isLight: false });
  const dnaLight = dnaMod.analyzeArtworkDna(bwInkPx, 64, 36, { isLight: false });
  assert.equal(dnaDark.persona, 'achromatic-silver');
  assert.equal(dnaLight.persona, 'achromatic-silver');
  assert.ok(dnaDark.p95Chroma < 0.035 && dnaDark.meanChroma < 0.028);

  const spD = vision.derivePrismSpectrumTokens(dnaDark.swatches, dnaDark.swatches[0].rgb, false, false, dnaDark);
  const spL = vision.derivePrismSpectrumTokens(dnaLight.swatches, dnaLight.swatches[0].rgb, true, false, dnaLight);
  for (const [label, sp, isLight] of [['bw-star', spD, false], ['bw-ink', spL, true]]) {
    assert.equal(sp.persona, 'achromatic-silver');
    assert.equal(sp.isMonochrome, true);
    const oks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(sp[k].rgb));
    for (let i = 0; i < 4; i++) {
      if (!isLight) {
        assert.ok(oks[i].L >= 0.76 && oks[i].L <= 0.86, `${label} sp${i} Moonlight Opal L must stay in [0.76, 0.86] (got ${oks[i].L})`);
        assert.ok(oks[i].C >= 0.095 && oks[i].C <= 0.135, `${label} sp${i} Moonlight Opal C must stay in [0.095, 0.135] (got ${oks[i].C}, hex=${sp['sp' + i].hex})`);
      } else {
        assert.ok(oks[i].L >= 0.45 && oks[i].L <= 0.58, `${label} sp${i} light jewel-ink L must stay in [0.45, 0.58] (got ${oks[i].L})`);
        assert.ok(oks[i].C >= 0.05 && oks[i].C <= 0.11, `${label} sp${i} light achromatic C must stay restrained (got ${oks[i].C})`);
      }
      assert.equal(oks[i].H >= 100 && oks[i].H <= 185 && oks[i].C > 0.03, false, `${label} sp${i} must never emit fluorescent green/cyan (H=${oks[i].H}, C=${oks[i].C})`);
    }
    // Ice-moon cyan-blue (~222 deg) -> star-mist lilac (~286 deg) -> whisper rose-pearl (~344 deg) -> warm champagne gold (~68 deg)
    assert.ok(maxHueSpread(oks.map((o) => o.H)) >= 120, `${label} Moonlight Opal must span >= 120 deg instead of flat gray`);
    assert.ok(oks.some((o) => hueDiff(o.H, 222) <= 16), `${label} Moonlight Opal must include ice-moon cyan-blue (~222 deg)`);
    assert.ok(oks.some((o) => hueDiff(o.H, 286) <= 16), `${label} Moonlight Opal must include star-mist lilac (~286 deg)`);
    assert.ok(oks.some((o) => hueDiff(o.H, 344) <= 16), `${label} Moonlight Opal must include whisper rose-pearl (~344 deg)`);
    assert.ok(oks.some((o) => hueDiff(o.H, 68) <= 16), `${label} Moonlight Opal must include warm champagne gold (~68 deg)`);
  }

  // Brand accent on B&W: calm moonlight opal silver with WCAG >= 4.5
  const brD = color.deriveBrandAccentTokens(dnaDark.swatches[0].rgb, false, { archetype: dnaDark.archetype, persona: spD.persona, sp0Rgb: spD.sp0.rgb });
  assert.ok(brD.oklch.C <= 0.032, `dark B&W brand must be calm moonlight silver (got ${brD.hex}, C=${brD.oklch.C})`);
  checkBrandWcag(brD);
});

test('5-persona taxonomy: muted-pastel extracts genuine artwork secondary hues (0 pink-purple hijack) with vivid jewel readability', () => {
  const beigePx = makeFrame(() => [168, 138, 108]);
  const sagePx = makeFrame(() => [138, 162, 138]);
  const blueGreyPx = makeFrame(() => [48, 62, 82]);

  for (const [label, px] of [
    ['morandi-beige', beigePx],
    ['morandi-sage', sagePx],
    ['blue-grey', blueGreyPx],
  ]) {
    const dna = dnaMod.analyzeArtworkDna(px, 64, 36, { isLight: false });
    assert.equal(dna.persona, 'muted-pastel', `${label} must classify as muted-pastel (got ${dna.persona})`);
    assert.ok(dna.meanChroma < 0.075 && dna.p95Chroma < 0.115);
    const seedRgb = dna.swatches[0].rgb;
    const seedOk = vision.srgbToOklch(seedRgb);
    const sp = vision.derivePrismSpectrumTokens(dna.swatches, seedRgb, false, false, dna);
    assert.equal(sp.persona, 'muted-pastel');
    const oks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(sp[k].rgb));
    for (let i = 0; i < 4; i++) {
      assert.ok(oks[i].C >= 0.135 && oks[i].C <= 0.195, `${label} sp${i} must deliver vibrant jewel C in [0.135, 0.195] (got ${oks[i].C})`);
      assert.ok(oks[i].L >= 0.72 && oks[i].L <= 0.84, `${label} sp${i} dark L must stay in [0.72, 0.84] (got ${oks[i].L})`);
      assert.equal(isMudZone(oks[i]), false, `${label} sp${i} must avoid muddy olive zone (H=${oks[i].H}, C=${oks[i].C})`);
    }
    assert.ok(hueDiff(oks[0].H, seedOk.H) <= 18, `${label} sp0 must anchor to wallpaper hue (sp0=${oks[0].H}, seed=${seedOk.H})`);

    const br = color.deriveBrandAccentTokens(seedRgb, false, { archetype: dna.archetype, persona: sp.persona, sp0Rgb: sp.sp0.rgb });
    assert.ok(hueDiff(br.oklch.H, oks[0].H) <= 14, `${label} brand accent must resonate with sp0 hue (brH=${br.oklch.H}, sp0H=${oks[0].H})`);
    checkBrandWcag(br);
  }

  // Two-tone soft Morandi artwork (sage + peach) must preserve BOTH real artwork hues rather than hijacking into fixed blue-purple
  const softDualDna = dnaMod.analyzeArtworkDna(makeFrame((x) => (x < 32 ? [142, 166, 148] : [188, 150, 134])), 64, 36, { isLight: false });
  assert.equal(softDualDna.persona, 'muted-pastel');
  const softDualSp = vision.derivePrismSpectrumTokens(softDualDna.swatches, softDualDna.swatches[0].rgb, false, false, softDualDna);
  const softOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(softDualSp[k].rgb));
  assert.ok(softOks.some((o) => hueDiff(o.H, 44) <= 20), 'soft dual artwork must preserve genuine peach hue');
  assert.ok(softOks.some((o) => hueDiff(o.H, 150) <= 22), 'soft dual artwork must preserve genuine sage-jade hue');
});

test('5-persona taxonomy: vivid jewel prism 360-deg sweep & 5 distinct hero artworks (zero curated pink-purple washout)', () => {
  // 1) Exhaustive 360-deg sweep (step 3 deg): L in [0.72,0.84], vivid jewel C, 0 mud, 0 toxic neon green, 0 adjacent pure red-green clash, WCAG >= 4.5
  for (let deg = 0; deg < 360; deg += 3) {
    const rgb = color.oklchToRgbGamutSafe(0.58, 0.16, deg);
    const dna = { swatches: [{ rgb }], meanChroma: 0.16, p95Chroma: 0.16, hueConcentration: 0.92, persona: 'monochrome-jewel', archetype: 'anime-vibrant', chromaProfile: { realSwatchCount: 1 } };
    const sp = vision.derivePrismSpectrumTokens(dna.swatches, rgb, false, false, dna);
    const oks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(sp[k].rgb));
    assert.ok(maxHueSpread(oks.map((o) => o.H)) >= 68, `H=${deg} must preserve expressive jewel spread >= 68 deg`);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        assert.ok(hueDiff(oks[i].H, oks[j].H) >= 18, `H=${deg} sp${i}/sp${j} must keep distinct jewel hues >= 18 deg (got ${oks[i].H.toFixed(1)} vs ${oks[j].H.toFixed(1)})`);
      }
      assert.ok(oks[i].L >= 0.72 && oks[i].L <= 0.84, `H=${deg} sp${i} L=${oks[i].L} out of [0.72, 0.84]`);
      assert.ok(oks[i].C >= 0.135 && oks[i].C <= 0.195, `H=${deg} sp${i} C=${oks[i].C} must stay in vivid jewel band`);
      assert.equal(isMudZone(oks[i]), false, `H=${deg} sp${i} hit muddy olive zone (H=${oks[i].H}, C=${oks[i].C})`);
      assert.equal(isToxicGreen(oks[i]), false, `H=${deg} sp${i} hit toxic neon green (H=${oks[i].H}, C=${oks[i].C})`);
      if (i < 3) {
        assert.equal(isPureRed(oks[i].H) && isPureGreen(oks[i + 1].H), false, `H=${deg} must not directly collide red (${oks[i].H}) -> green (${oks[i + 1].H})`);
        assert.equal(isPureGreen(oks[i].H) && isPureRed(oks[i + 1].H), false, `H=${deg} must not directly collide green (${oks[i].H}) -> red (${oks[i + 1].H})`);
      }
    }
    const br = color.deriveBrandAccentTokens(rgb, false, { archetype: dna.archetype, persona: sp.persona, sp0Rgb: sp.sp0.rgb });
    checkBrandWcag(br);
  }

  // 2) Distinct hero artworks: Sakura Pink, Emerald Jade, Crimson Gold Sunset, Deep Ocean Blue, Carlotta Multi-Hue
  const pinkDna = dnaMod.analyzeArtworkDna(makeFrame(() => [214, 96, 146]), 64, 36, { isLight: false });
  const pinkOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(vision.derivePrismSpectrumTokens(pinkDna.swatches, pinkDna.swatches[0].rgb, false, false, pinkDna)[k].rgb));
  assert.ok(pinkOks.every((o) => !isPureGreen(o.H)), `sakura pink must NEVER clash with green (H=${pinkOks.map((o) => o.H.toFixed(0))})`);
  assert.ok(pinkOks[0].H >= 325 || pinkOks[0].H <= 12, 'sakura pink sp0 must stay true sakura rose');

  const emeraldDna = dnaMod.analyzeArtworkDna(makeFrame(() => [34, 152, 108]), 64, 36, { isLight: false });
  const emeraldOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(vision.derivePrismSpectrumTokens(emeraldDna.swatches, emeraldDna.swatches[0].rgb, false, false, emeraldDna)[k].rgb));
  assert.ok(emeraldOks.every((o) => !isPureRed(o.H)), `emerald jade must NEVER clash with red (H=${emeraldOks.map((o) => o.H.toFixed(0))})`);
  assert.ok(emeraldOks[0].H >= 150 && emeraldOks[0].H <= 178, 'emerald jade sp0 must remain crisp emerald');
  assert.ok(emeraldOks.some((o) => o.H >= 48 && o.H <= 78), 'emerald jade harmony must accent warm gold');

  const sunsetDna = dnaMod.analyzeArtworkDna(makeFrame((_x, y) => (y < 18 ? [232, 114, 42] : [245, 174, 58])), 64, 36, { isLight: false });
  const sunsetOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(vision.derivePrismSpectrumTokens(sunsetDna.swatches, sunsetDna.swatches[0].rgb, false, false, sunsetDna)[k].rgb));
  assert.ok(sunsetOks[0].H >= 32 && sunsetOks[0].H <= 64, 'crimson gold sunset sp0 must stay fiery orange-gold');
  assert.ok(sunsetOks.every((o) => !isMudZone(o)), 'crimson gold sunset must avoid mud canyon');

  const oceanDna = dnaMod.analyzeArtworkDna(makeFrame(() => [24, 82, 172]), 64, 36, { isLight: false });
  const oceanOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(vision.derivePrismSpectrumTokens(oceanDna.swatches, oceanDna.swatches[0].rgb, false, false, oceanDna)[k].rgb));
  assert.ok(oceanOks[0].H >= 235 && oceanOks[0].H <= 270, 'deep ocean blue sp0 must stay rich sapphire');
  assert.ok(oceanOks.some((o) => o.H >= 195 && o.H <= 235), 'deep ocean blue must shimmer with electric ice-cyan');
  assert.ok(oceanOks.some((o) => o.H >= 40 && o.H <= 72), 'deep ocean blue must contrast with warm amber gold');

  // High differentiation across the 4 distinct single-family artworks (no homogenized lavender/blue copy-paste)
  assert.ok(hueDiff(pinkOks[0].H, oceanOks[0].H) >= 75);
  assert.ok(hueDiff(emeraldOks[0].H, sunsetOks[0].H) >= 85);
  assert.ok(hueDiff(sunsetOks[0].H, oceanOks[0].H) >= 120);

  // Carlotta multi-hue artwork (silver hair + crimson dress + sapphire backdrop + gold trim): extracts all 3 chromatic accents faithfully
  const carlottaDna = dnaMod.analyzeArtworkDna(makeFrame((x, y) => {
    if (y < 12 && x >= 22 && x <= 42) return [232, 234, 244];
    if (x >= 24 && x <= 40 && y >= 12 && y < 28) return [214, 44, 82];
    if (y >= 26 && x >= 18 && x <= 46) return [228, 180, 74];
    return [26, 48, 108];
  }), 64, 36, { isLight: false });
  const carlottaOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(vision.derivePrismSpectrumTokens(carlottaDna.swatches, carlottaDna.swatches[0].rgb, false, false, carlottaDna)[k].rgb));
  assert.ok(carlottaOks.some((o) => o.H >= 240 && o.H <= 278), 'Carlotta prism must preserve deep sapphire backdrop');
  assert.ok(carlottaOks.some((o) => o.H <= 28 || o.H >= 340), 'Carlotta prism must preserve crimson accent');
  assert.ok(carlottaOks.some((o) => o.H >= 60 && o.H <= 90), 'Carlotta prism must preserve gold trim');
});

test('5-persona taxonomy: duotone-contrast R+G jewel bridge & polychrome-prism genuine artwork extraction', () => {
  // 1) Teal & Orange duotone
  const tealOrangePx = makeFrame((x) => (x < 32 ? [24, 152, 168] : [232, 126, 48]));
  const dnaDuo = dnaMod.analyzeArtworkDna(tealOrangePx, 64, 36, { isLight: false });
  assert.equal(dnaDuo.persona, 'duotone-contrast');
  assert.equal(dnaDuo.activeHueCount, 2);
  const spDuo = vision.derivePrismSpectrumTokens(dnaDuo.swatches, dnaDuo.swatches[0].rgb, false, false, dnaDuo);
  const duoOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(spDuo[k].rgb));
  assert.ok(duoOks.some((o) => hueDiff(o.H, 52) <= 22), 'duotone must retain warm orange peak');
  assert.ok(duoOks.some((o) => hueDiff(o.H, 208) <= 22), 'duotone must retain cool teal peak');
  assert.ok(duoOks.every((o) => !isMudZone(o) && o.L >= 0.72 && o.L <= 0.84));

  // 2) Red + Emerald Green clash duotone bridges through gold & sapphire (zero adjacent red-green collision)
  const redGreenPx = makeFrame((x) => (x < 32 ? [216, 54, 72] : [44, 168, 96]));
  const dnaRG = dnaMod.analyzeArtworkDna(redGreenPx, 64, 36, { isLight: false });
  const spRG = vision.derivePrismSpectrumTokens(dnaRG.swatches, dnaRG.swatches[0].rgb, false, false, dnaRG);
  const rgOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(spRG[k].rgb));
  assert.ok(rgOks.every((o) => !isMudZone(o)), 'red+green duotone bridge must never produce muddy yellow-green');
  assert.ok(rgOks.some((o) => o.H >= 195 && o.H <= 240), 'red+green duotone must insert sapphire-ice jewel bridge');
  for (let i = 0; i < 3; i++) {
    assert.equal(isPureRed(rgOks[i].H) && isPureGreen(rgOks[i + 1].H), false);
    assert.equal(isPureGreen(rgOks[i].H) && isPureRed(rgOks[i + 1].H), false);
  }

  // 3) Dark-neon cyan/magenta never misclassifies as achromatic-silver
  const darkNeonPx = makeFrame((x, y) =>
    x >= 26 && x <= 38 && y >= 10 && y <= 20 ? (x % 2 === 0 ? [0, 240, 255] : [255, 28, 178]) : [8, 10, 18]
  );
  const dnaNeon = dnaMod.analyzeArtworkDna(darkNeonPx, 64, 36, { isLight: false });
  assert.equal(dnaNeon.persona, 'duotone-contrast');

  // 4) Polychrome 4-color artwork: genuine cyclic refraction with vivid jewel tension
  const animePx = makeFrame((x, y) =>
    y < 18 ? (x < 32 ? [240, 82, 138] : [66, 152, 245]) : (x < 32 ? [245, 178, 66] : [72, 202, 158])
  );
  const dnaPoly = dnaMod.analyzeArtworkDna(animePx, 64, 36, { isLight: false });
  assert.equal(dnaPoly.persona, 'polychrome-prism');
  assert.ok(dnaPoly.activeHueCount >= 3);
  const spPoly = vision.derivePrismSpectrumTokens(dnaPoly.swatches, dnaPoly.swatches[0].rgb, false, false, dnaPoly);
  const polyOks = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(spPoly[k].rgb));
  for (const o of polyOks) {
    assert.ok(o.C >= 0.135 && o.C <= 0.195, `polychrome dark must hold vivid jewel chroma [0.135, 0.195] (got ${o.C})`);
    assert.ok(o.L >= 0.72 && o.L <= 0.84, `polychrome dark L must stay in [0.72, 0.84] (got ${o.L})`);
    assert.equal(isMudZone(o), false);
  }
  const realSwatchHues = dnaPoly.swatches.map((s) => vision.srgbToOklch(s.rgb).H);
  for (let i = 0; i < realSwatchHues.length; i++) {
    for (let j = i + 1; j < realSwatchHues.length; j++) {
      assert.ok(hueDiff(realSwatchHues[i], realSwatchHues[j]) >= 22, 'chromatic swatch deduplication must enforce >= 24 deg spacing');
    }
    assert.ok(polyOks.some((o) => hueDiff(o.H, realSwatchHues[i]) <= 24), `polychrome prism must reuse genuine swatch hue ${realSwatchHues[i]}`);
  }
});

test('Narrow 3-point dirty-color scalpel: muddy olive & toxic neon green corrected idempotently; luminous gold/emerald & B&W opal preserved', () => {
  const fixed113 = color.fixDislikedOklch(0.61, 0.10, 113);
  const fixed98 = color.fixDislikedOklch(0.55, 0.09, 98);
  const fixedDarkOchre = color.fixDislikedOklch(0.54, 0.10, 82);
  const fixedToxic = color.fixDislikedOklch(0.78, 0.24, 138);
  assert.equal(fixed113.fixed, true);
  assert.equal(fixed98.fixed, true);
  assert.equal(fixedDarkOchre.fixed, true);
  assert.equal(fixedToxic.fixed, true);
  assert.equal(fixed113.H >= 92 && fixed113.H <= 122, false);
  assert.equal(fixed98.H >= 92 && fixed98.H <= 122, false);
  assert.ok(fixedToxic.H >= 152 && fixedToxic.C <= 0.168, 'Oversaturated fluorescent lime green must nudge to cool emerald');
  assert.equal(color.fixDislikedOklch(fixed113.L, 0.188, fixed113.H, { strict: true }).fixed, false, 'Scalpel must be strictly idempotent');
  assert.equal(color.fixDislikedOklch(0.60, 0.10, 150).fixed, false, 'True calm emerald H=150 C=0.10 must stay untouched');
  assert.equal(color.fixDislikedOklch(0.76, 0.16, 76).fixed, false, 'Bright luminous gold L=0.76 H=76 must stay untouched');
  assert.equal(color.fixDislikedOklch(0.60, 0.02, 110).fixed, false, 'Neutral gray C<=0.045 must stay untouched');

  const olivePx = makeFrame(() => [132, 138, 62]);
  const dna = dnaMod.analyzeArtworkDna(olivePx, 64, 36, { isLight: false });
  const sp = vision.derivePrismSpectrumTokens(dna.swatches, dna.swatches[0].rgb, false, false, dna);
  const dp = vision.resolveDualPaletteTokens({ vibrantSeed: [132, 138, 62], mutedSeed: [132, 138, 62], meanChroma: 0.10, p95Chroma: 0.10, hueConcentration: 1 }, false);
  const br = color.deriveBrandAccentTokens(dna.swatches[0].rgb, false, { archetype: dna.archetype, persona: sp.persona, sp0Rgb: sp.sp0.rgb });
  for (const [tag, rgb] of [
    ['sp0', sp.sp0.rgb], ['sp1', sp.sp1.rgb], ['sp2', sp.sp2.rgb], ['sp3', sp.sp3.rgb],
    ['dual-vibrant', dp.vibrantRgb], ['brand', br.rgb],
  ]) {
    const o = vision.srgbToOklch(rgb);
    assert.equal(isMudZone(o), false, `olive dark ${tag} must avoid muddy zone (H=${o.H}, C=${o.C})`);
  }
  checkBrandWcag(br);

  // Toxic neon green wallpaper [72, 245, 58] nudges cleanly into cool emerald
  const toxicDna = dnaMod.analyzeArtworkDna(makeFrame(() => [72, 245, 58]), 64, 36, { isLight: false });
  const toxicSp = vision.derivePrismSpectrumTokens(toxicDna.swatches, toxicDna.swatches[0].rgb, false, false, toxicDna);
  for (const k of ['sp0', 'sp1', 'sp2', 'sp3']) {
    assert.equal(isToxicGreen(vision.srgbToOklch(toxicSp[k].rgb)), false, `toxic green ${k} must be nudged out of piercing neon green`);
  }

  // Neutral gray edge sample with slight greenish noise stays bright Moonlight Opal, never fluorescent green
  assert.equal(color.fixDislikedOklch(0.60, 0.10, 118, { achromatic: true }).fixed, false);
  const edgeNeutralSp = vision.derivePrismSpectrumTokens([[120, 128, 118]], [120, 128, 118], false, false, null);
  assert.equal(edgeNeutralSp.persona, 'achromatic-silver');
  for (const k of ['sp0', 'sp1', 'sp2', 'sp3']) {
    const o = vision.srgbToOklch(edgeNeutralSp[k].rgb);
    assert.ok(o.C >= 0.095 && o.C <= 0.135, `Moonlight Opal edge sample ${k} C must stay in [0.095, 0.135] (got ${o.C})`);
    assert.ok(o.L >= 0.76 && o.L <= 0.86, `Moonlight Opal edge sample ${k} L must stay in [0.76, 0.86] (got ${o.L})`);
    assert.equal(o.H >= 100 && o.H <= 185 && o.C > 0.03, false, `Moonlight Opal edge sample ${k} must never emit fluorescent green`);
  }
});

test('runtime-dom unified dark stage: restores cb8027b bright-wallpaper clear transparency (0 bright-veil, scrimDimAlpha<=0.16, rolloff>=0.74)', () => {
  // 1) computeBrightObsidianScrim completely removed & spatial zones restore cb8027b caps (top<=0.44, left<=0.38)
  assert.equal(vision.computeBrightObsidianScrim, undefined, 'computeBrightObsidianScrim must be removed in Wave P');
  const snowDna = { meanLuma: 0.92, p85Luma: 0.98, centerLuma: 0.90, topRowGlare: 0.95, gridLuma: [[0.94, 0.95, 0.94, 0.93], [0.90, 0.91, 0.90, 0.89], [0.86, 0.88, 0.87, 0.86]] };
  const snowZones = vision.solveSpatialZoneAlphas(vision.estimateSpatialZonesFromDna(snowDna), false);
  assert.ok(snowZones.top.alpha <= 0.44, `snow dark top zone must restore cb8027b cap <= 0.44 (got ${snowZones.top.alpha})`);
  assert.ok(snowZones.left.alpha <= 0.38, `snow dark left zone must restore cb8027b cap <= 0.38 (got ${snowZones.left.alpha})`);

  // 2) Full runtime-dom integration: data-ag-wp-live="dark", 0 bright-veil (even strips legacy attr), clear scrimDimAlpha<=0.16 & rolloff>=0.74
  const makeStyle = () => {
    const styles = new Map();
    return {
      setProperty(k, v) { styles.set(String(k), String(v)); },
      getPropertyValue: (k) => styles.get(String(k)) || '',
      removeProperty(k) { styles.delete(String(k)); },
    };
  };
  const makeNode = (tag) => {
    const attrs = new Map();
    return {
      tagName: tag.toUpperCase(),
      style: makeStyle(),
      children: [],
      classList: { contains: () => false },
      setAttribute(k, v) { attrs.set(String(k), String(v)); },
      getAttribute: (k) => (attrs.has(String(k)) ? attrs.get(String(k)) : null),
      hasAttribute: (k) => attrs.has(String(k)),
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) { this.children.push(c); return c; },
      insertBefore(c) { this.children.unshift(c); return c; },
      remove() {},
      querySelector: () => null,
      querySelectorAll: () => [],
    };
  };
  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body');
  const convSeat = makeNode('div');
  convSeat.setAttribute('data-ag-cs-conv-seat', '1');
  const styleNodes = new Map();
  const doc = {
    hidden: false, documentElement: html, head, body,
    createElement: (t) => {
      const n = makeNode(t);
      let _id = '';
      Object.defineProperty(n, 'id', { get: () => _id, set: (v) => { _id = v; styleNodes.set(v, n); } });
      return n;
    },
    getElementById: (id) => styleNodes.get(id) || null,
    querySelector: (sel) => (String(sel).includes('conv-seat') ? convSeat : null),
    querySelectorAll: () => [],
  };
  const win = { innerWidth: 1440, innerHeight: 900, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  const sandbox = {
    window: win, globalThis: null, document: doc,
    Float32Array, Float64Array, Int32Array, Uint8Array, Uint8ClampedArray,
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, WeakMap,
  };
  sandbox.globalThis = sandbox;
  for (const rel of [
    'optics-color.js', 'optics-vision.js', 'optics-dna.js', 'optics-tokens.js',
    'optics-css-stages.js', 'optics-css-theater.js', 'optics-css-surfaces.js',
    'optics-css-secondary.js', 'optics-css.js', 'living-stage.js', 'runtime-curator.js', 'runtime-dom.js',
  ]) {
    vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, rel), 'utf8'), sandbox, { filename: rel });
  }

  let activeSlot = { stage: 'melt', directorMood: 'auto', exposure: 0.4, blurPx: 0, vibe: 'static', advanced: {} };
  const bwDna = dnaMod.analyzeArtworkDna(makeFrame(() => [20, 21, 24]), 64, 36, { isLight: false });
  const rootEl = makeNode('div');
  const rt = {
    destroyed: false, peekActive: false, splitPct: 50, focalPoint: { fx: 0.5, fy: 0.42 },
    rootEl,
    state: { enabled: true, _hasV2: true, adaptiveTint: true },
    dnaData: bwDna, paletteData: bwDna,
    layoutMetrics: { scene: 'conv', narrow: false, colLeft: 100, colRight: 900, colWidth: 800, seatWidth: 1180, apL: 0, apT: 0, apR: 0, apB: 0, apW: 0, apH: 0, sbApT: 0, sbApB: 0, sbApH: 0, plaqueLeft: 272 },
    curator: {
      getThemeProfile: () => color.DEFAULT_THEME_PROFILES['obsidian-light'],
      getActiveSlot: () => activeSlot,
      detectHostThemeMeta: () => ({ theme: 'light', motion: 'standard' }),
      getCurrentMediaKey: () => 'local:bw',
      isMediaCustomized: () => false,
    },
    homePlaque: { sync() {}, unmount() {}, syncVisibilityOnly() {} },
    livingStage: { syncTheaterAct() {}, syncMicaLoop() {}, stopMica() {}, teardownAll() {} },
  };
  const dom = sandbox.__agPrismWpRuntimeDom.createRuntimeDomHelpers({
    win, doc, bridge: {}, rt, notify() {}, getProceduralMod: () => null,
    isBrowserHoleActive: () => false, shouldPauseDynamic: () => false,
  });

  // Light host theme sets data-ag-wp-live="light", achromatic-silver, bottom-aura="1", bright-veil absent
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.getAttribute('data-ag-wp-live'), 'light', 'Wallpaper live stage must reflect light host theme dynamically');
  assert.equal(html.getAttribute('data-ag-wp-persona'), 'achromatic-silver');
  assert.ok(VALID_PERSONAS.has(html.getAttribute('data-ag-wp-persona')));
  assert.equal(html.getAttribute('data-ag-wp-mono'), '1');
  assert.equal(html.getAttribute('data-ag-wp-bottom-aura'), '1');
  assert.equal(html.getAttribute('data-ag-wp-bright-veil'), null, 'Dark wallpaper must not set bright-veil');

  // Switch to pure-white snow wallpaper in default clear stage (even with stale bright-veil attr pre-set) -> clears bright-veil, scrimDimAlpha<=0.16, rolloff>=0.74!
  html.setAttribute('data-ag-wp-bright-veil', '1');
  const pureSnowDna = dnaMod.analyzeArtworkDna(makeFrame(() => [248, 250, 255]), 64, 36, { isLight: false });
  rt.dnaData = rt.paletteData = pureSnowDna;
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.getAttribute('data-ag-wp-live'), 'light');
  assert.equal(html.getAttribute('data-ag-wp-bright-veil'), null, 'Wave P: bright snow wallpaper in clear stage must NEVER set data-ag-wp-bright-veil and must strip stale attr');
  assert.equal(html.style.getPropertyValue('--ag-wp-dim-alpha'), '', '--ag-wp-dim-alpha must sit on rootEl, not html.style');
  assert.equal(html.style.getPropertyValue('--ag-prism-wp-melt-bg'), '', '--ag-prism-wp-melt-bg must sit on conv-seat, not html.style');
  const dimA = Number(rootEl.style.getPropertyValue('--ag-wp-dim-alpha'));
  assert.ok(dimA >= 0.04 && dimA <= 0.16, `Wave P: snow wallpaper clear --ag-wp-dim-alpha must stay <= 0.16 (got ${dimA})`);
  const flt = rootEl.style.getPropertyValue('--ag-prism-wp-filter');
  const bm = /brightness\(([0-9.]+)\)/.exec(flt);
  assert.ok(bm && Number(bm[1]) >= 0.74 && Number(bm[1]) <= 0.92, `Wave P: snow wallpaper filter brightness must stay >= 0.74 (got ${flt})`);
  assert.ok(convSeat.style.getPropertyValue('--ag-prism-wp-melt-bg').startsWith('radial-gradient('), 'Clear stage must keep borderless radial feather cloud');

  // Switch to smoked focus mood -> keeps dark stage; explicit bottomAura=false -> "0"
  activeSlot = { stage: 'melt', directorMood: 'focus', exposure: 0.4, blurPx: 0, vibe: 'static', advanced: { bottomAura: false } };
  const pinkDna = dnaMod.analyzeArtworkDna(makeFrame(() => [196, 108, 146]), 64, 36, { isLight: false });
  rt.dnaData = rt.paletteData = pinkDna;
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.getAttribute('data-ag-wp-bright-veil'), null);
  assert.equal(html.getAttribute('data-ag-wp-persona'), 'monochrome-jewel');
  assert.equal(html.getAttribute('data-ag-wp-mono'), null);
  assert.equal(html.getAttribute('data-ag-wp-bottom-aura'), '0');

  // adaptiveTint=false clears data-ag-wp-persona
  rt.state.adaptiveTint = false;
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.getAttribute('data-ag-wp-persona'), null);

  // Teardown clears all attributes with 0 residue
  dom.clearCssVarsAndAttrs();
  for (const attr of ['data-ag-wp-live', 'data-ag-wp-persona', 'data-ag-wp-bottom-aura', 'data-ag-wp-mono', 'data-ag-wp-bright-veil']) {
    assert.equal(html.getAttribute(attr), null, `clearCssVarsAndAttrs must remove ${attr} with 0 residue`);
  }
});

test('Zero full-screen orange/amber HITL border across optics-css-theater, webgl-stage, master-shaders & stage-bridge', () => {
  const thCss = String(theaterCss.THEATER_CSS_RULES || '');
  assert.equal(thCss.includes('#ag-prism-wp-hitl-rim'), false, 'optics-css-theater.js must not emit #ag-prism-wp-hitl-rim border CSS');
  assert.equal(thCss.includes('ag-prism-wp-hitl-breathe'), false, 'optics-css-theater.js must not emit hitl-breathe keyframes');
  assert.equal(thCss.includes('agentic-hitl'), false, 'optics-css-theater.js must not emit full-screen agentic-hitl amber inset borders');
  assert.equal(thCss.includes('data-ag-wp-live="light"'), false, 'optics-css-theater.js must retire legacy light-wallpaper rules');

  const webglSrc = fs.readFileSync(path.join(WP_DIR, 'webgl-stage.js'), 'utf8');
  const masterSrc = fs.readFileSync(path.join(WP_DIR, 'master-shaders.js'), 'utf8');
  assert.equal(webglSrc.includes('uHitlGlow'), false, 'webgl-stage.js must eliminate uHitlGlow amber border uniform');
  assert.equal(masterSrc.includes('uHitlGlow'), false, 'master-shaders.js must eliminate uHitlGlow amber border uniform');

  // stage-bridge: agentic-hitl always forwards hitlGlow: 0, isLight: false & bright-wallpaper rolloff 0.58..0.68
  const captured = [];
  const stageEl = {
    children: [],
    appendChild(c) { c.parentElement = stageEl; this.children.push(c); return c; },
    insertBefore(c) { c.parentElement = stageEl; this.children.unshift(c); return c; },
    querySelector: () => null,
  };
  const mockWin = {
    innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
    __agPrismWpWebglStage: {
      createWebglStageRenderer: () => ({
        supported: true,
        setImage: () => true,
        setParams: (p) => captured.push(p),
        resize() {}, setPointer() {}, triggerCompletionRipple() {}, renderOnce() {}, destroy() {},
      }),
    },
  };
  const mockDoc = {
    documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
    body: stageEl,
    createElement: (t) => ({ tagName: t.toUpperCase(), style: { setProperty() {} }, setAttribute() {}, remove() {}, parentElement: null }),
    getElementById: () => null,
  };
  const bridge = stageBridge.createStageBridgeController({
    doc: mockDoc, win: mockWin,
    markNoTrOwned() {}, isBrowserHoleActive: () => false, isDestroyed: () => false,
    isEnabled: () => true, shouldPauseDynamic: () => false,
    getStateRef: () => ({ enabled: true }),
    getActiveSlot: () => ({ stage: 'melt', directorMood: 'auto', exposure: 0.4, blurPx: 6, vibe: 'static' }),
    getLayoutMetrics: () => ({ scene: 'conv', colLeft: 260, colRight: 1180, colWidth: 920 }),
    getDnaData: () => null,
    getStageEl: () => stageEl,
    getHomePlaque: () => null,
  });
  bridge.attachStaticImage({ naturalWidth: 1280, naturalHeight: 720, style: {} }, {});
  bridge.setTheaterAct('agentic-hitl');
  bridge.syncVisualState({ stage: 'melt', blurPx: 6, exposure: 0.4, highlightRolloff: 0.50, vibe: 'static' });
  assert.ok(captured.length >= 1, 'stage-bridge must forward params to WebGL stage');
  const lastP = captured[captured.length - 1];
  assert.equal(lastP.hitlGlow, 0, 'stage-bridge must always pass hitlGlow: 0 even in agentic-hitl');
  assert.equal(lastP.isLight, false, 'stage-bridge must lock unified dark polarity');
  assert.ok(lastP.exposure >= 0.62, `Wave P: stage-bridge must restore cb8027b glExposure floor >= 0.62 (got ${lastP.exposure})`);
  bridge.teardownAll();
});

test('conv-aura & ripple-core: unlock achromatic-silver for Moonlight Opal 4-stop horizon + 0.72/0.85 aura recovery + bottomAura 0-residue', () => {
  const winListeners = new Map();
  const makeStyle = () => {
    const m = new Map();
    return { setProperty(k, v) { m.set(k, String(v)); }, getPropertyValue: (k) => m.get(k) || '', removeProperty(k) { m.delete(k); } };
  };
  const makeNode = (tag, attrs = {}) => {
    const am = new Map(Object.entries(attrs)), kids = [];
    const node = {
      tagName: tag.toUpperCase(), nodeType: 1, isConnected: true, className: '',
      clientWidth: 900, clientHeight: 700, width: 0, height: 0, style: makeStyle(),
      children: kids, parentElement: null,
      get firstChild() { return kids[0] || null; },
      setAttribute(k, v) { am.set(k, String(v)); },
      getAttribute: (k) => (am.has(k) ? am.get(k) : null),
      hasAttribute: (k) => am.has(k),
      removeAttribute(k) { am.delete(k); },
      appendChild(c) { c.parentElement = node; kids.push(c); return c; },
      insertBefore(c) { c.parentElement = node; kids.unshift(c); return c; },
      remove() { node.isConnected = false; },
      contains(x) { return x === node || kids.includes(x); },
      closest: () => null, matches: () => false, querySelector: () => null, querySelectorAll: () => [],
    };
    return node;
  };
  const html = makeNode('html', { 'data-ag-wp-live': 'dark', 'data-ag-wp-bottom-aura': '1', 'data-ag-wp-persona': 'achromatic-silver' });
  const seat = makeNode('div', {});
  const conv = makeNode('div', { 'data-testid': 'conversation-view' });
  seat.appendChild(conv);
  const doc = {
    hidden: false, documentElement: html,
    createElement: (t) => makeNode(t),
    querySelector: (s) => (s.includes('conversation-view') ? conv : null),
    querySelectorAll: (s) => (s.includes('conversation-view') ? [conv] : []),
    hasFocus: () => true,
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: doc,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(e) { for (const fn of winListeners.get(e.type) || []) fn(e); },
  };
  let now = 1000, rafSeq = 0;
  const rafs = new Map();
  const drawCalls = [];
  let clearCalls = 0;
  const mockRipple = {
    mountBrandHorizonGlow: (cv) => ({
      mode: 'webgl2',
      resize(w, h, dpr = 1) { cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr)); },
      invalidate() {}, clear() { clearCalls++; }, dispose() {},
      draw(t, dark, str, extra) { drawCalls.push({ dark, str, ambient: extra.ambientIntensity, spectrum: extra.spectrum, wpPalette: extra.wpPalette }); },
      drawStaticSnapshot(t, dark, str, extra) { drawCalls.push({ dark, str, ambient: extra.ambientIntensity, spectrum: extra.spectrum, wpPalette: extra.wpPalette }); },
    }),
  };
  const wpVars = {
    '--ag-wp-prism-0': '#e2e6ee', '--ag-wp-prism-1': '#b6cde2',
    '--ag-wp-prism-2': '#cbbce0', '--ag-wp-prism-3': '#e4dcca',
  };
  const sb = {
    window: win, document: doc, Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, WeakSet,
    performance: { now: () => now }, Date: { now: () => now },
    setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: (fn) => { const id = ++rafSeq; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafs.delete(id); },
    getComputedStyle: () => ({ getPropertyValue: (k) => wpVars[k] || '' }),
    __agCsRippleCore: mockRipple,
  };
  sb.globalThis = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8'), sb);
  const stepRaf = (dt = 20) => { now += dt; const batch = [...rafs.entries()]; rafs.clear(); for (const [, fn] of batch) fn(now); };

  const ctl = sb.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false, isHomeRippleEnabled: () => true, isDarkTheme: () => true,
    isMotionStandardOrUltra: () => true, isReducedMotion: () => false, rippleCore: mockRipple,
    setAttrIfChanged: (el, k, v) => el?.setAttribute?.(k, v), runGuardedMut: (fn) => fn(),
  });
  ctl.sync();
  ctl.triggerStart(conv);
  stepRaf(20);

  // 1) achromatic-silver now unlocks bright Moonlight Opal 4-color iridescence at 0.72x!
  const opalDraw = drawCalls[drawCalls.length - 1];
  assert.ok(opalDraw && Math.abs(opalDraw.ambient - 0.72) < 0.01, `achromatic-silver Moonlight Opal must scale to 0.72x (got ${opalDraw?.ambient})`);
  assert.deepEqual(Array.from(opalDraw.wpPalette?.colors || []), ['#e2e6ee', '#b6cde2', '#cbbce0', '#e4dcca'], 'achromatic-silver must forward Moonlight Opal 4-color stops instead of gray lock');
  assert.equal(Boolean(opalDraw.wpPalette?.mono), false);

  // 2) Colored wallpaper restores vibrant 0.85x with 4-color jewel prism
  html.setAttribute('data-ag-wp-persona', 'monochrome-jewel');
  ctl.refreshTheme();
  stepRaf(20);
  const jewelDraw = drawCalls[drawCalls.length - 1];
  assert.ok(Math.abs(jewelDraw.ambient - 0.85) < 0.01, `monochrome-jewel must scale to 0.85x (got ${jewelDraw.ambient})`);
  assert.equal(jewelDraw.wpPalette?.colors?.length, 4);

  // 3) Explicit bottomAura="0" enters strict 0fps wp-off sleep & clears buffer
  const clearsBefore = clearCalls;
  html.setAttribute('data-ag-wp-bottom-aura', '0');
  ctl.refreshTheme();
  stepRaf(20);
  assert.equal(ctl.getInstance().sleepReason, 'wp-off');
  assert.ok(clearCalls > clearsBefore);
  assert.equal(rafs.size, 0);
  ctl.unmount();

  // 4) ripple-core.js: WebGL horizon lifts prism floor >= 0.36 for 4-stop breathing + 2D fallback blends all 4 stops
  const rcSb = { window: {}, document: {}, Math, Number, String, Boolean, Array, Object, Float32Array, Uint8Array, performance: { now: () => 100 } };
  rcSb.globalThis = rcSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'ripple-core.js'), 'utf8'), rcSb);
  const rc = rcSb.__agCsRippleCore;
  const u = rc.computeHorizonUniforms(true, 0.5, 0.14, 0, 0.72, 5, 0, { colors: ['#e2e6ee', '#b6cde2', '#cbbce0', '#e4dcca'] });
  assert.ok(u.pre1[2] >= 0.36, `Wallpaper 4-stop horizon must lift prism breathing floor >= 0.36 even in mono/idle (got ${u.pre1[2]})`);
  assert.ok(u.baseA && u.baseB && u.prismA && u.prismB, 'computeHorizonUniforms must emit all 4 distinct RGB stops');
});

test('prism-rim-canvas: unified dark 4-color jewel prism + 120fps ceiling + non-wallpaper light theme Nacreous Pearl compatibility', () => {
  const ops = [];
  const makeStyle = () => {
    const m = new Map();
    return { setProperty(k, v) { m.set(k, String(v)); }, getPropertyValue: (k) => m.get(k) || '', removeProperty(k) { m.delete(k); } };
  };
  const makeCtx = () => ({
    globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, strokeStyle: '', fillStyle: '',
    clearRect() {}, beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {}, arcTo() {}, closePath() {},
    save() {}, restore() {}, clip() {}, translate() {}, scale() {}, fill() {}, fillRect() {},
    stroke() { ops.push(['stroke', this.lineWidth, this.globalAlpha]); },
    createRadialGradient(...args) {
      const st = []; ops.push(['radial', args[5], st]);
      return { addColorStop(o, c) { st.push([o, c]); } };
    },
    createLinearGradient() { return { addColorStop() {} }; },
  });
  const boxes = [];
  const makeEl = (tag, attrs = {}, rect = { left: 100, top: 200, width: 420, height: 120, right: 520, bottom: 320 }) => {
    const am = new Map(Object.entries(attrs)), kids = [], ctx = tag === 'canvas' ? makeCtx() : null;
    const cls = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
    const el = {
      tagName: tag.toUpperCase(), nodeType: 1, isConnected: true, width: 0, height: 0, style: makeStyle(),
      children: kids, parentElement: null,
      classList: { contains: (c) => cls.has(c), add: (...a) => a.forEach((c) => cls.add(c)), remove: (...a) => a.forEach((c) => cls.delete(c)) },
      getAttribute: (k) => (am.has(k) ? am.get(k) : null),
      setAttribute: (k, v) => { am.set(k, String(v)); },
      removeAttribute: (k) => am.delete(k),
      hasAttribute: (k) => am.has(k),
      get firstElementChild() { return kids[0] || null; },
      get nextElementSibling() { const p = el.parentElement; if (!p) return null; const i = p.children.indexOf(el); return i >= 0 ? p.children[i + 1] || null : null; },
      appendChild(c) { c.parentElement = el; kids.push(c); return c; },
      remove() { el.isConnected = false; },
      querySelector: (s) => (s === '.ag-cs-prism-rim-cv' ? kids.find((k) => k.className === 'ag-cs-prism-rim-cv') || null : null),
      getBoundingClientRect: () => rect,
      getContext: () => ctx,
    };
    Object.defineProperty(el, 'className', { get: () => [...cls].join(' '), set: (v) => { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); } });
    return el;
  };
  const html = makeEl('html', {
    'data-ag-cs-ambient': '1', 'data-ag-cs-motion': 'ultra', 'data-ag-cs-theme': 'dark',
    'data-ag-prism-wallpaper': 'on', 'data-ag-wp-tint': '1',
  });
  const wpVars = {
    '--ag-wp-prism-0': '#a8d8ff', '--ag-wp-prism-1': '#c7b8ff',
    '--ag-wp-prism-2': '#f5c6e0', '--ag-wp-prism-3': '#f0d8a8',
  };
  const doc = {
    hidden: false, documentElement: html, createElement: (t) => makeEl(t), getElementById: () => null,
    querySelectorAll: (sel) => (sel.includes('data-ag-cs-prism-box="1"') ? boxes : []),
    addEventListener() {}, removeEventListener() {},
  };
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevGcs = globalThis.getComputedStyle;
  const prevRaf = globalThis.requestAnimationFrame, prevCaf = globalThis.cancelAnimationFrame, prevPerf = globalThis.performance;
  const prevSetT = globalThis.setTimeout, prevClrT = globalThis.clearTimeout;
  const rafs = []; let now = 500; const timers = [];
  const mockGcs = (el) => (el === html ? { getPropertyValue: (k) => wpVars[k] || '' } : { borderTopLeftRadius: '12px', getPropertyValue: () => '' });
  const mockWin = { document: doc, devicePixelRatio: 1, getComputedStyle: mockGcs, addEventListener() {}, removeEventListener() {} };
  doc.defaultView = mockWin;
  globalThis.document = doc; globalThis.window = mockWin; globalThis.getComputedStyle = mockGcs;
  globalThis.requestAnimationFrame = (cb) => { rafs.push(cb); return rafs.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  globalThis.clearTimeout = () => {};
  globalThis.performance = { now: () => now };

  const compCard = makeEl('div', { class: 'surface-composer-card', 'data-ag-cs-prism-box': '1' }, { left: 100, top: 100, width: 420, height: 120, right: 520, bottom: 220 });
  const reflCard = makeEl('div', { 'data-ag-cs-prism-box': '1', 'data-ag-cs-prism-reflect': 'bottom' }, { left: 100, top: 640, width: 420, height: 120, right: 520, bottom: 760 });
  boxes.push(compCard, reflCard);

  let dark = true;
  const ctl = createPrismRimCanvasController({
    isDestroyed: () => false, isDarkTheme: () => dark, motionReduced: () => false,
    getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1, getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });
  try {
    ctl.mountNewBoxes();
    // 1) Dark wallpaper: 4-color jewel prism (.98 specular -> .10/.34/.60/.85 stops) + 0.52 reflection alpha
    ctl.onPointerMove({ clientX: 260, clientY: 750, target: reflCard });
    while (rafs.length) rafs.shift()(now += 16);
    const darkReflStroke = ops.find((o) => o[0] === 'stroke');
    assert.ok(darkReflStroke && Math.abs(darkReflStroke[2] - 0.52) < 0.002, `Dark reflect alpha must stay restrained at 0.52 (got ${darkReflStroke?.[2]})`);
    const darkRad = ops.find((o) => o[0] === 'radial');
    assert.ok(darkRad && darkRad[2][0][1] === 'rgba(255,255,255,.98)', 'Dark jewel prism must open with crisp rgba(255,255,255,.98) glint');
    assert.deepEqual(
      darkRad[2].slice(1, 5).map(([o, c]) => [o, c]),
      [[0.1, '#a8d8ff'], [0.34, '#c7b8ff'], [0.6, '#f5c6e0'], [0.85, '#f0d8a8']],
      'Dark jewel prism must span all 4 wallpaper spectrum stops clearly'
    );

    // 2) Native 300Hz zero-setTimeout pacing: when getMinFrameGapMs()===0 under wallpaper, 3.3ms frames paint 1:1 with 0 setTimeout double-hop
    timers.length = 0;
    const strokesBefore300 = ops.filter((o) => o[0] === 'stroke').length;
    ctl.onPointerMove({ clientX: 280, clientY: 750, target: reflCard });
    while (rafs.length) rafs.shift()(now += 3.33);
    assert.equal(timers.length, 0, 'Native 300Hz wallpaper mode must NOT arm setTimeout double-hop timer');
    assert.ok(ops.filter((o) => o[0] === 'stroke').length > strokesBefore300, 'Native 300Hz wallpaper mode must paint 1:1 on 3.3ms frame');

    // 3) Non-wallpaper light theme uses crisp Daytime Optical Crystal Prism (0 pure white, 0.86 alpha, 220px radius)
    html.removeAttribute('data-ag-prism-wallpaper');
    dark = false; ops.length = 0; timers.length = 0; now += 50;
    ctl.markDirty();
    ctl.onPointerMove({ clientX: 260, clientY: 120, target: compCard });
    while (rafs.length) rafs.shift()(now += 16);
    const lightStroke = ops.find((o) => o[0] === 'stroke');
    assert.ok(lightStroke && lightStroke[2] >= 0.78 && lightStroke[2] <= 0.92, `Non-wallpaper light theme alpha must stay crisp 0.78..0.92 (got ${lightStroke?.[2]})`);
    const lightRad = ops.find((o) => o[0] === 'radial' && o[2][0]?.[1] === '#0EA5E9');
    assert.ok(lightRad && lightRad[1] >= 200 && lightRad[1] <= 240, `Non-wallpaper light theme radius must stay 200..240px (got ${lightRad?.[1]})`);
    assert.deepEqual(lightRad[2][1], [0.24, '#2563EB']);
    assert.equal(lightRad[2].some(([, c]) => String(c).includes('255,255,255')), false, 'Non-wallpaper light prism must not paint invisible white');
    assert.equal(lightRad[2][5][0], 1);
  } finally {
    ctl.teardown();
    globalThis.document = prevDoc; globalThis.window = prevWin; globalThis.getComputedStyle = prevGcs;
    globalThis.requestAnimationFrame = prevRaf; globalThis.cancelAnimationFrame = prevCaf; globalThis.performance = prevPerf;
    globalThis.setTimeout = prevSetT; globalThis.clearTimeout = prevClrT;
  }
});

test('Wave O Track 2 hygiene: modular files <= 40,960 B / <= 800 lines, 0 innerHTML, 0 :has(, 100% ASCII CSS & dark polarity isolation', () => {
  const modularFiles = [
    path.join(WP_DIR, 'optics-dna.js'),
    path.join(WP_DIR, 'optics-vision.js'),
    path.join(WP_DIR, 'optics-color.js'),
    path.join(WP_DIR, 'runtime-dom.js'),
    path.join(WP_DIR, 'wallpaper-runtime.js'),
    path.join(WP_DIR, 'optics-css-theater.js'),
    path.join(WP_DIR, 'webgl-stage.js'),
    path.join(WP_DIR, 'master-shaders.js'),
    path.join(WP_DIR, 'stage-bridge.js'),
    path.join(ROOT, 'prism-rim-canvas.js'),
  ];
  assertFileHygiene([...modularFiles, path.join(ROOT, 'conv-aura.js'), path.join(ROOT, 'ripple-core.js')]);
  for (const abs of modularFiles) {
    const buf = fs.readFileSync(abs);
    const txt = buf.toString('utf8');
    assert.ok(buf.length <= 40960, `${path.basename(abs)} (${buf.length} B) must stay <= 40,960 B`);
    assert.ok(txt.split('\n').length <= 800, `${path.basename(abs)} must stay <= 800 lines`);
    const codeOnly = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codeOnly), false, `${path.basename(abs)} must have 0 HTML sink usage`);
    assert.equal(txt.includes(':has('), false, `${path.basename(abs)} must have 0 :has(`);
  }
  const thCss = String(theaterCss.THEATER_CSS_RULES || '');
  assertCssHygiene(thCss, 'THEATER_CSS_RULES');
  assert.equal(/[^\x00-\x7F]/.test(thCss), false, 'THEATER_CSS_RULES must remain 100% ASCII');
  assertCssHygiene(WALLPAPER_CSS, 'WALLPAPER_CSS');
  assert.equal(/[^\x00-\x7F]/.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must remain 100% ASCII');
  assert.equal(WALLPAPER_CSS_DARK.includes('data-ag-wp-live="light"'), false);
});

test('Codex P2 regressions: L0 data-ag-wp-live, nested sidebar scroll re-sync & rebind, and onWpVars 120fps ceiling', () => {
  // 1) wallpaper-client L0 writes data-ag-wp-live="dark" when enabled and !hole, and cleans up on disable
  const clientMod = require(path.join(WP_DIR, 'wallpaper-client.js'));
  const { createSettingsMiniDom } = require('./helpers/mini-dom.mjs');
  const { doc } = createSettingsMiniDom();
  const win = { document: doc, location: { href: 'http://127.0.0.1/' } };
  const client = clientMod.createWallpaperClient({ window: win, document: doc });
  client.applyConfig({
    enabled: true,
    slots: { dark: { source: { kind: 'local', path: 'x.jpg' }, mediaType: 'image', blurPx: 0, exposure: 0.4 } },
    slotMediaUrls: { dark: 'http://127.0.0.1:9/wp.jpg' },
    slotMediaTypes: { dark: 'image' },
  });
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on');
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-live'), 'dark');
  client.applyConfig({ enabled: false });
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-live'), null);
  client.destroy();

  // 2) living-stage preserves nested sidebar scroll across syncTheaterAct and rebinds doc scroll after teardownAll
  const { createLivingStageController } = require(path.join(WP_DIR, 'living-stage.js'));
  const { doc: d2 } = createSettingsMiniDom();
  const listeners = new Map();
  const origAdd = d2.addEventListener?.bind(d2);
  d2.addEventListener = (t, fn, opt) => { listeners.set(t, fn); origAdd?.(t, fn, opt); };
  d2.removeEventListener = (t, fn) => { if (listeners.get(t) === fn) listeners.delete(t); };
  const outer = d2.createElement('div');
  outer.setAttribute('data-testid', 'conversation-list-sidebar');
  outer.scrollTop = 0;
  const inner = d2.createElement('div');
  inner.scrollTop = 24;
  inner.closest = (sel) => (String(sel || '').includes('conversation-list-sidebar') ? outer : null);
  outer.appendChild(inner);
  d2.body.appendChild(outer);
  let wpEnabled = true;
  const stage = createLivingStageController({
    win: { document: d2, setTimeout: () => 1, clearTimeout: () => {} },
    doc: d2,
    isDestroyed: () => false,
    isEnabled: () => wpEnabled,
    shouldPauseDynamic: () => false,
    onCuratorSync: () => {},
    getActiveSlot: () => ({ vibe: 'reactive', advanced: {} }),
    readAgentSignals: () => ({ phase: 'idle' }),
    getLayoutMetrics: () => ({ scene: 'chat' }),
  });
  listeners.get('scroll')?.({ target: inner });
  assert.equal(d2.documentElement.getAttribute('data-ag-wp-sb-scrolled'), '1');
  stage.syncTheaterAct();
  assert.equal(d2.documentElement.getAttribute('data-ag-wp-sb-scrolled'), '1', 'nested sidebar scroll must survive syncTheaterAct');
  wpEnabled = false;
  stage.teardownAll(true);
  assert.equal(listeners.has('scroll'), false);
  wpEnabled = true;
  stage.syncTheaterAct();
  assert.equal(listeners.has('scroll'), true, 're-enabling after teardownAll must rebind scroll listener');
  stage.teardownAll(true);
});

test('Wave P: Claude effort slider paintDither fuses wallpaper 4-color jewel prism (0 per-frame getComputedStyle) & restores purple off-wallpaper', () => {
  const upSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8');
  const attrs = new Map();
  const inlineStyles = new Map();
  let now = 1000, gcsCalls = 0, gradCalls = 0;
  let csVars = {};
  const html = {
    hasAttribute: (k) => attrs.has(k),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
    style: {
      getPropertyValue: (k) => inlineStyles.get(k) || '',
      setProperty: (k, v) => inlineStyles.set(k, String(v)),
      removeProperty: (k) => inlineStyles.delete(k),
    },
  };
  const doc = { documentElement: html };
  const win = {
    document: doc,
    __agCodexEffortSliderDisableAutoBoot: true,
    getComputedStyle: () => { gcsCalls++; return { getPropertyValue: (k) => csVars[k] || '' }; },
  };
  const sb = {
    window: win, document: doc, __agCodexEffortSliderDisableAutoBoot: true,
    performance: { now: () => now }, Date: { now: () => now },
    Math, Number, String, Boolean, Array, Object, Map, Set, WeakMap, JSON, RegExp,
  };
  sb.globalThis = sb;
  vm.runInNewContext(upSrc, sb);
  const { paintDither } = sb.AntigravityCodexEffortSlider;

  const makeCtx = () => {
    const fills = new Set();
    const stops = [];
    return {
      fills, stops, globalAlpha: 1, fillStyle: '',
      clearRect() {},
      createLinearGradient() {
        gradCalls++;
        const s = [];
        stops.push(s);
        return { addColorStop(o, c) { s.push([o, c]); } };
      },
      fillRect() { if (typeof this.fillStyle === 'string') fills.add(this.fillStyle); },
    };
  };

  // 1) Wallpaper OFF -> classic Claude purple dither & 0 getComputedStyle
  const offCtx = makeCtx();
  paintDither(offCtx, 240, 28, true, 1, 0.5, 1);
  assert.equal(gcsCalls, 0, 'Off-wallpaper paintDither must never call getComputedStyle');
  assert.ok(offCtx.fills.has('rgb(208,192,246)'), 'Off-wallpaper dark paintDither must retain classic Claude purple');
  assert.ok(offCtx.stops[0].some(([, c]) => c.includes('116,84,170')), 'Off-wallpaper wash must retain classic Claude purple gradient');

  // 2) Wallpaper ON with inline --ag-wp-prism-0..3-rgb -> 0 getComputedStyle, multi-color jewel dots, cached wash across 15 frames
  attrs.set('data-ag-wp-live', 'dark');
  inlineStyles.set('--ag-wp-prism-0-rgb', '255,120,28');
  inlineStyles.set('--ag-wp-prism-1-rgb', '253,172,0');
  inlineStyles.set('--ag-wp-prism-2-rgb', '255,113,110');
  inlineStyles.set('--ag-wp-prism-3-rgb', '95,167,255');
  const wpCtx = makeCtx();
  gradCalls = 0;
  for (let i = 0; i < 15; i++) {
    now += 16;
    paintDither(wpCtx, 240, 28, true, 1, 0.4 + i * 0.05, 1);
  }
  assert.equal(gcsCalls, 0, 'Inline --ag-wp-prism-*-rgb must incur 0 getComputedStyle calls');
  assert.equal(gradCalls, 1, 'Wallpaper wash gradient must cache across 15 steady frames');
  assert.equal(wpCtx.fills.has('rgb(208,192,246)'), false, 'Wallpaper-live paintDither must replace hardcoded Claude purple');
  assert.ok(wpCtx.fills.size >= 8, `Wallpaper-live 6-row dither must interpolate multiple jewel colors across track (got ${wpCtx.fills.size})`);
  assert.ok(wpCtx.stops[0].length === 5 && wpCtx.stops[0].some(([, c]) => c.includes('122,57,13')), 'Wallpaper wash must use darkened jewel prism-0/2/3 stops');

  // 3) Wallpaper ON via getComputedStyle fallback -> strictly throttled (>=320ms, 1 call across 15 frames = 0 per-frame reflow)
  inlineStyles.clear();
  csVars = {
    '--ag-wp-prism-0-rgb': '0,238,165',
    '--ag-wp-prism-1-rgb': '0,232,220',
    '--ag-wp-prism-2-rgb': '0,214,255',
    '--ag-wp-prism-3-rgb': '254,154,44',
  };
  const csCtx = makeCtx();
  gcsCalls = 0;
  for (let i = 0; i < 15; i++) {
    now += 16;
    paintDither(csCtx, 240, 28, true, 1, 0.8 + i * 0.05, 1);
  }
  assert.equal(gcsCalls, 1, `getComputedStyle fallback must throttle >=320ms (expected 1 call across 15x16ms frames, got ${gcsCalls})`);
  assert.ok(csCtx.fills.size >= 8, 'Emerald wallpaper dither must emit multi-stop jade-cyan pixels');

  // 4) adaptiveTint=0 -> strictly 0 getComputedStyle calls even when inline vars are absent
  attrs.set('data-ag-wp-tint', '0');
  gcsCalls = 0;
  const noTintCtx = makeCtx();
  paintDither(noTintCtx, 240, 28, true, 1, 1.0, 1);
  assert.equal(gcsCalls, 0, 'data-ag-wp-tint="0" must incur 0 getComputedStyle calls');
  assert.ok(noTintCtx.fills.has('rgb(208,192,246)'), 'data-ag-wp-tint="0" must paint classic Claude purple');
  attrs.delete('data-ag-wp-tint');

  // 5) Wallpaper turned OFF -> immediately restores classic Claude purple dither
  attrs.delete('data-ag-wp-live');
  const restoredCtx = makeCtx();
  paintDither(restoredCtx, 240, 28, true, 1, 1.2, 1);
  assert.ok(restoredCtx.fills.has('rgb(208,192,246)'), 'Disabling wallpaper must immediately restore classic Claude purple');
});

test('Wave Q Track 1: Figure-ground dual-path extraction, 5% rare accent promotion & 360-deg OKLCH breakout glow solver (0 dead-zones)', () => {
  // 1) 95% Midnight Indigo + 5% Ruby-Rose Lantern: Ground Canopy separates from Figure Saliency and promotes 5% ruby to glow0
  const rareFrame = makeFrame((x, y) => (x >= 26 && x < 34 && y >= 10 && y < 24 ? [232, 46, 102] : [18, 34, 82]));
  const rareDna = dnaMod.analyzeArtworkDna(rareFrame, 64, 36, { isLight: false });
  assert.ok(rareDna.groundOklch && rareDna.groundCoverage >= 0.90, `Expected groundCoverage >= 0.90, got ${rareDna.groundCoverage}`);
  assert.ok(Array.isArray(rareDna.figureAccents) && rareDna.figureAccents.length >= 1, 'Figure saliency must detect ~5% high-contrast accent');
  assert.ok(rareDna.figureAccents[0].areaRatio > 0.01 && rareDna.figureAccents[0].areaRatio < 0.12, 'Detected figure accent areaRatio should sit in 1%..12% band');
  assert.ok(rareDna.figureAccents[0].deltaH >= 45 && rareDna.figureAccents[0].deltaE >= 0.24, 'Detected figure accent must exceed contrast floor');

  const rareSp = vision.derivePrismSpectrumTokens(rareDna.swatches, rareDna.swatches[0].rgb, false, false, rareDna);
  assert.equal(rareSp.glowMeta.mode, 'figure-accent', 'Genuine 5% ruby accent must be promoted to glow-0');
  assert.ok(color.hueDistance(color.srgbToOklch(rareSp.sp0.rgb).H, rareDna.groundHue) < 30, 'Interface bloodline sp0 must stay faithful to blue ground');
  const rareG0 = color.srgbToOklch(rareSp.glow0.rgb);
  assert.ok(color.hueDistance(rareG0.H, rareDna.groundHue) >= 45 && color.oklabDeltaE(rareG0, rareDna.groundOklch) >= 0.24, 'Promoted glow0 must break out cleanly from blue ground');

  // 2) Full 360-deg x 4-regime sweep (dark, mid, bright, pastel): dH >= 55, dE >= 0.28, 0 ugly zones, 0 red-green / blue+dirty-yellow clash, 0 bunching
  const regimes = [
    { name: 'dark', L: 0.35, C: 0.12, persona: 'monochrome-jewel' },
    { name: 'mid', L: 0.56, C: 0.15, persona: 'monochrome-jewel' },
    { name: 'bright', L: 0.76, C: 0.12, persona: 'monochrome-jewel' },
    { name: 'pastel', L: 0.78, C: 0.055, persona: 'muted-pastel' },
  ];
  for (const rg of regimes) {
    for (let H = 0; H < 360; H += 5) {
      const rgb = color.oklchToRgbGamutSafe(rg.L, rg.C, H);
      const gOk = color.srgbToOklch(rgb);
      if (gOk.C < 0.025) continue;
      const dna = { groundRgb: rgb, groundOklch: gOk, groundHue: gOk.H, figureAccents: [], swatches: [{ rgb, oklch: gOk }], persona: rg.persona };
      const sp = vision.derivePrismSpectrumTokens(dna.swatches, rgb, false, false, dna);
      const stops = [sp.glow0, sp.glow1, sp.glow2, sp.glow3].map((x) => color.srgbToOklch(x.rgb));
      const dH = color.hueDistance(stops[0].H, gOk.H);
      const dE = color.oklabDeltaE(stops[0], gOk);
      const ugly0 = color.evaluateUglyColorPenalty(stops[0].L, stops[0].C, stops[0].H, gOk.H);
      assert.ok(dH >= 55, `${rg.name} H=${H}: glow0 dH=${dH} must be >= 55`);
      assert.ok(dE >= 0.28, `${rg.name} H=${H}: glow0 dE=${dE} must be >= 0.28`);
      assert.ok(ugly0 < 0.45, `${rg.name} H=${H}: glow0 uglyPenalty=${ugly0} must be < 0.45`);
      if (gOk.H >= 195 && gOk.H <= 275) {
        assert.equal(stops[0].H >= 135 && stops[0].H <= 200, false, `${rg.name} cool-blue H=${H}: glow0 must never pick cyan-green (${stops[0].H})`);
        assert.equal(stops[1].H >= 135 && stops[1].H <= 200, false, `${rg.name} cool-blue H=${H}: glow1 must never pick cyan-green (${stops[1].H})`);
      }
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          assert.ok(color.hueDistance(stops[i].H, stops[j].H) >= 24, `${rg.name} H=${H}: stops ${i}&${j} bunched`);
          assert.equal(color.isGlowPairBad(stops[i].H, stops[j].H), false, `${rg.name} H=${H}: stops ${i}&${j} clashing`);
        }
      }
    }
  }

  // 2b) Cool-blue ground with bright cyan sky / forest-green figureAccents rejects cool-green & emits cinematic warm-gold/coral/violet breakout
  const azureFrame = makeFrame((x, y) => (y < 4 ? [153, 246, 252] : (y >= 33 && x < 24 ? [46, 178, 112] : [70, 122, 188])));
  const azureDna = dnaMod.analyzeArtworkDna(azureFrame, 64, 36, { isLight: false });
  const azureSp = vision.derivePrismSpectrumTokens(azureDna.swatches, azureDna.swatches[0].rgb, false, false, azureDna);
  const azureGlowOks = [azureSp.glow0, azureSp.glow1, azureSp.glow2, azureSp.glow3].map((x) => color.srgbToOklch(x.rgb));
  assert.equal(azureGlowOks[0].H >= 135 && azureGlowOks[0].H <= 215, false, `Azure wallpaper glow0 must reject cool cyan/green (got ${azureSp.glow0.hex} H=${azureGlowOks[0].H})`);
  assert.equal(azureGlowOks[1].H >= 135 && azureGlowOks[1].H <= 200, false, `Azure wallpaper glow1 must reject cyan-green (got ${azureSp.glow1.hex} H=${azureGlowOks[1].H})`);
  assert.ok(
    (azureGlowOks[0].H >= 332 || azureGlowOks[0].H <= 76) || (azureGlowOks[0].H >= 282 && azureGlowOks[0].H <= 315),
    `Azure wallpaper glow0 must land in cinematic warm-gold/coral/violet band (got ${azureSp.glow0.hex} H=${azureGlowOks[0].H})`
  );

  // Crimson-rose Carlotta ground preserves electric ice-cyan / sapphire / violet breakout
  const roseGround = [178, 110, 123];
  const roseOk = color.srgbToOklch(roseGround);
  const roseSp = vision.derivePrismSpectrumTokens([{ rgb: roseGround }], roseGround, false, false, { groundRgb: roseGround, groundOklch: roseOk, groundHue: roseOk.H, figureAccents: [], swatches: [{ rgb: roseGround, oklch: roseOk }], persona: 'monochrome-jewel' });
  const roseG0 = color.srgbToOklch(roseSp.glow0.rgb);
  assert.ok(roseG0.H >= 195 && roseG0.H <= 260, `Crimson-rose ground must preserve electric ice-cyan/blue breakout (got ${roseSp.glow0.hex} H=${roseG0.H})`);

  // 3) Achromatic B&W ink preserves Moonlight Opal Starlight Prism across glow0..3 == sp0..3
  const inkDna = dnaMod.analyzeArtworkDna(makeFrame((x, y) => { const v = 32 + ((x * 3 + y * 5) % 160); return [v, v, v]; }), 64, 36, { isLight: false });
  const inkSp = vision.derivePrismSpectrumTokens(inkDna.swatches, inkDna.swatches[0].rgb, false, true, inkDna);
  assert.equal(inkSp.glowMeta.mode, 'achromatic-opal');
  for (let i = 0; i < 4; i++) assert.equal(inkSp[`glow${i}`].hex, inkSp[`sp${i}`].hex, `B&W ink glow${i} must match Moonlight Opal sp${i}`);
});

test('Wave Q Track 1: runtime-dom writes/clears --ag-wp-glow-0..3 symmetrically & Claude effort slider prioritizes --ag-wp-glow-*-rgb', () => {
  // Part A: runtime-dom.js writes --ag-wp-glow-0..3(-rgb), emits glow0, clears on tint=false & teardown
  const runtimeDom = require(path.join(WP_DIR, 'runtime-dom.js'));
  const events = [];
  const byId = new Map();
  const makeStyle = () => {
    const m = new Map();
    return { setProperty(k, v) { m.set(k, String(v)); }, getPropertyValue: (k) => m.get(k) || '', getPropertyPriority: () => '', removeProperty(k) { m.delete(k); } };
  };
  const makeNode = (tag) => {
    const am = new Map(), kids = [];
    const n = {
      tagName: tag.toUpperCase(), id: '', textContent: '', style: makeStyle(), children: kids, parentElement: null,
      setAttribute(k, v) { am.set(k, String(v)); }, getAttribute: (k) => (am.has(k) ? am.get(k) : null),
      hasAttribute: (k) => am.has(k), removeAttribute(k) { am.delete(k); },
      appendChild(c) { c.parentElement = n; kids.push(c); if (c.id) byId.set(c.id, c); return c; },
      remove() {
        if (n.id) byId.delete(n.id);
        if (n.parentElement?.children) {
          const i = n.parentElement.children.indexOf(n);
          if (i >= 0) n.parentElement.children.splice(i, 1);
        }
        n.parentElement = null;
      },
      querySelector: () => null, querySelectorAll: () => [],
    };
    return n;
  };
  const html = makeNode('html'), head = makeNode('head'), body = makeNode('body');
  const doc = {
    documentElement: html, head, body, hidden: false,
    createElement: (t) => makeNode(t),
    getElementById: (id) => byId.get(id) || head.children.find((c) => c.id === id) || null,
    querySelector: () => null, querySelectorAll: () => [],
  };
  const win = { innerWidth: 1440, innerHeight: 900, dispatchEvent: (e) => events.push(e) };
  const blueDna = dnaMod.analyzeArtworkDna(makeFrame(() => [18, 48, 118]), 64, 36, { isLight: false });
  const rt = {
    destroyed: false, state: { enabled: true, _hasV2: true, adaptiveTint: true, opacity: 0.4, blurPx: 0 },
    dnaData: blueDna, paletteData: blueDna, activeRimRgb: blueDna.swatches[0].rgb.slice(),
    layoutMetrics: { scene: 'conv', colLeft: 260, colRight: 1180, colWidth: 920, seatWidth: 1180, narrow: false, apL: 0, apT: 0, apR: 0, apB: 0, apW: 0, apH: 0, sbApT: 0, sbApB: 0, sbApH: 0, plaqueLeft: 272 },
    focalPoint: { fx: 0.5, fy: 0.42 }, splitPct: 50, highlightRolloff: 0,
    rootEl: doc.createElement('div'), stageEl: doc.createElement('div'), mediaEl: doc.createElement('img'),
    dimEl: doc.createElement('div'), grainEl: doc.createElement('div'), mediaTag: 'IMG',
    curator: {
      getThemeProfile: () => color.DEFAULT_THEME_PROFILES['obsidian-dark'],
      getActiveSlot: () => ({ stage: 'melt', directorMood: 'auto', exposure: 0.4, blurPx: 0, vibe: 'static', advanced: {} }),
      detectHostThemeMeta: () => ({ palette: 'obsidian', motion: 'standard', accentKey: 'follow', lightPreset: 'default' }),
      isMediaCustomized: () => false, getCurrentMediaKey: () => 'local:test-blue',
      readAgentSignals: () => ({ phase: 'idle' }),
    },
    homePlaque: { sync() {}, syncVisibilityOnly() {}, unmount() {} },
    livingStage: { syncTheaterAct() {}, syncMicaLoop() {}, stopMica() {}, clearGalleryCurtain() {}, stopAmbilight() {}, syncAgentBreathing() {}, syncAmbilightLoop() {}, teardownAll() {} },
  };
  const dom = runtimeDom.createRuntimeDomHelpers({
    win, doc, bridge: {}, rt, notify() {}, getProceduralMod: () => null,
    isBrowserHoleActive: () => false, shouldPauseDynamic: () => false,
  });
  dom.applyCssVars({ forceSync: true });
  const varsTag = doc.getElementById('ag-prism-wp-vars-css');
  const readTagVar = (name) => {
    const css = doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
    const m = new RegExp(`${name.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}:([^;}\\n]+)`).exec(css);
    return m ? m[1].trim() : '';
  };
  for (let i = 0; i < 4; i++) {
    assert.match(readTagVar(`--ag-wp-glow-${i}`), /^#[0-9a-f]{6}$/i, `#ag-prism-wp-vars-css must set --ag-wp-glow-${i}`);
    assert.match(readTagVar(`--ag-wp-glow-${i}-rgb`), /^\d+,\d+,\d+$/, `#ag-prism-wp-vars-css must set --ag-wp-glow-${i}-rgb`);
    assert.equal(html.style.getPropertyValue(`--ag-wp-glow-${i}`), '', `html.style must not double-write --ag-wp-glow-${i}`);
  }
  assert.notEqual(readTagVar('--ag-wp-glow-0'), readTagVar('--ag-wp-prism-0'), 'Blue wallpaper breakout glow-0 must diverge from prism-0');
  assert.ok(varsTag && varsTag.textContent.includes('--ag-wp-glow-0:') && varsTag.textContent.includes('--ag-wp-glow-3-rgb:'), 'vars style tag must contain --ag-wp-glow-0..3(-rgb)');
  assert.ok(events.some((e) => e.type === 'ag-prism-wp-vars-updated' && /^#[0-9a-f]{6}$/i.test(e.detail?.glow0 || '')), 'ag-prism-wp-vars-updated event must carry detail.glow0');

  rt.state.adaptiveTint = false;
  dom.applyCssVars({ forceSync: true });
  for (let i = 0; i < 4; i++) {
    assert.equal(readTagVar(`--ag-wp-glow-${i}`), '', `adaptiveTint=false must clear --ag-wp-glow-${i} from vars tag`);
    assert.equal(readTagVar(`--ag-wp-glow-${i}-rgb`), '', `adaptiveTint=false must clear --ag-wp-glow-${i}-rgb from vars tag`);
    assert.equal(html.style.getPropertyValue(`--ag-wp-glow-${i}`), '', `adaptiveTint=false must clear --ag-wp-glow-${i}`);
    assert.equal(html.style.getPropertyValue(`--ag-wp-glow-${i}-rgb`), '', `adaptiveTint=false must clear --ag-wp-glow-${i}-rgb`);
  }

  rt.state.adaptiveTint = true;
  dom.applyCssVars({ forceSync: true });
  // Changing secondary prism/glow stops while sp0 & glow0 stay fixed must still dispatch ag-prism-wp-vars-updated
  const evBeforeWing = events.length;
  const origSw = rt.dnaData.swatches.slice();
  rt.dnaData = {
    ...rt.dnaData,
    swatches: [origSw[0], { rgb: [24, 210, 195], hex: '#18d2c3', oklch: color.srgbToOklch([24, 210, 195]) }, origSw[2], origSw[3]],
    figureAccents: [{ rgb: [255, 110, 40], oklch: color.srgbToOklch([255, 110, 40]), areaRatio: 0.08 }],
  };
  dom.applyCssVars({ forceSync: true });
  assert.ok(events.length > evBeforeWing, 'Secondary stop changes (sp1..3/glow1..3) must not be swallowed by emitVars sig dedup');

  dom.clearCssVarsAndAttrs();
  assert.equal(doc.getElementById('ag-prism-wp-vars-css'), null, 'clearCssVarsAndAttrs must remove #ag-prism-wp-vars-css');
  for (let i = 0; i < 4; i++) {
    assert.equal(html.style.getPropertyValue(`--ag-wp-glow-${i}`), '', `clearCssVarsAndAttrs must clear --ag-wp-glow-${i}`);
    assert.equal(html.style.getPropertyValue(`--ag-wp-glow-${i}-rgb`), '', `clearCssVarsAndAttrs must clear --ag-wp-glow-${i}-rgb`);
  }

  // Part B: Claude effort slider paintDither prioritizes --ag-wp-glow-*-rgb over --ag-wp-prism-*-rgb (0 per-frame getComputedStyle)
  const upSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8');
  const attrs = new Map([['data-ag-wp-live', 'dark']]);
  const inline = new Map([
    ['--ag-wp-prism-0-rgb', '40,80,220'], ['--ag-wp-prism-1-rgb', '60,120,240'],
    ['--ag-wp-prism-2-rgb', '80,140,250'], ['--ag-wp-prism-3-rgb', '100,160,255'],
    ['--ag-wp-glow-0-rgb', '255,88,32'], ['--ag-wp-glow-1-rgb', '254,106,162'],
    ['--ag-wp-glow-2-rgb', '202,131,255'], ['--ag-wp-glow-3-rgb', '35,165,255'],
  ]);
  let gcs = 0;
  const sHtml = {
    hasAttribute: (k) => attrs.has(k), getAttribute: (k) => attrs.get(k) ?? null,
    style: { getPropertyValue: (k) => inline.get(k) || '' },
  };
  const sb = {
    window: { document: { documentElement: sHtml }, __agCodexEffortSliderDisableAutoBoot: true, getComputedStyle: () => { gcs++; return { getPropertyValue: () => '' }; } },
    document: { documentElement: sHtml }, __agCodexEffortSliderDisableAutoBoot: true,
    performance: { now: () => 2000 }, Date: { now: () => 2000 },
    Math, Number, String, Boolean, Array, Object, Map, Set, WeakMap, JSON, RegExp,
  };
  sb.globalThis = sb;
  vm.runInNewContext(upSrc, sb);
  const stops = [];
  const ctx = {
    globalAlpha: 1, fillStyle: '', clearRect() {}, fillRect() {},
    createLinearGradient() { const s = []; stops.push(s); return { addColorStop(o, c) { s.push([o, c]); } }; },
  };
  sb.AntigravityCodexEffortSlider.paintDither(ctx, 240, 28, true, 1, 0.5, 1);
  assert.equal(gcs, 0, 'Inline --ag-wp-glow-*-rgb must incur 0 getComputedStyle calls');
  assert.ok(stops[0].some(([, c]) => c.includes('122,42,15')), 'Claude slider wash must prioritize --ag-wp-glow-0-rgb (255,88,32 -> 122,42,15) over --ag-wp-prism-0-rgb');
});

test('Wave R Track 4: WEDNESDAY dark-night near-B&W classifies as achromatic-silver (Moonlight Opal, 0 magenta breakout) while preserving ocean blue & Carlotta', () => {
  // 1) WEDNESDAY dark-night starry scene: 82% dark/silver + 14% faint cool-blue mist + 4% pale cool starlight
  const wedFrame = makeFrame((x, y, w, h) => {
    const idx = y * w + x;
    const p = idx / (w * h);
    if (p < 0.72) return [10, 12, 16];
    if (p < 0.82) return [224, 228, 236];
    if (p < 0.96) return [28, 38, 58];
    return [140, 175, 235];
  });
  const wedDna = dnaMod.analyzeArtworkDna(wedFrame, 64, 36, { isLight: false });
  assert.equal(wedDna.persona, 'achromatic-silver', `WEDNESDAY scene must classify as achromatic-silver (got ${wedDna.persona})`);
  assert.ok(wedDna.achromaticRatio >= 0.70, `Expected achromaticRatio >= 0.70 (got ${wedDna.achromaticRatio})`);
  assert.ok(wedDna.highSatRatio < 0.035 && wedDna.vividRatio < 0.010);
  const wedSp = vision.derivePrismSpectrumTokens(wedDna.swatches, wedDna.swatches[0].rgb, false, false, wedDna);
  assert.equal(wedSp.persona, 'achromatic-silver');
  assert.equal(wedSp.glowMeta.mode, 'achromatic-opal');
  assert.equal(wedSp.glow0.hex, wedSp.sp0.hex);
  assert.notEqual(wedSp.glow0.hex.toLowerCase(), '#fd004e', 'WEDNESDAY must NEVER trigger magenta breakout glow');
  const wedDp = vision.extractDualPaletteFromRgba(wedFrame, 64, 36);
  assert.equal(wedDp.persona, 'achromatic-silver', `extractDualPaletteFromRgba WEDNESDAY must classify as achromatic-silver (got ${wedDp.persona})`);
  assert.equal(wedDp.isMonochrome, true);
  assert.ok(wedDp.achromaticRatio >= 0.70);

  // 1b) High-p95C dark-night mist variant (7% pale blue starlight pushes p95Chroma >= 0.085, previously slipping into monochrome-jewel)
  const wedStarFrame = makeFrame((x, y, w, h) => {
    const p = (y * w + x) / (w * h);
    if (p < 0.74) return [10, 12, 16];
    if (p < 0.82) return [224, 228, 236];
    if (p < 0.93) return [28, 38, 58];
    return [140, 175, 235];
  });
  const wedStarDna = dnaMod.analyzeArtworkDna(wedStarFrame, 64, 36, { isLight: false });
  assert.ok(wedStarDna.p95Chroma >= 0.085, `Expected starlight p95Chroma >= 0.085 (got ${wedStarDna.p95Chroma})`);
  assert.equal(wedStarDna.persona, 'achromatic-silver', `High-p95C WEDNESDAY variant must still classify as achromatic-silver (got ${wedStarDna.persona})`);
  const wedStarSp = vision.derivePrismSpectrumTokens(wedStarDna.swatches, wedStarDna.swatches[0].rgb, false, false, wedStarDna);
  assert.equal(wedStarSp.glowMeta.mode, 'achromatic-opal');
  assert.equal(wedStarSp.glow0.hex, wedStarSp.sp0.hex);
  assert.equal(vision.extractDualPaletteFromRgba(wedStarFrame, 64, 36).persona, 'achromatic-silver');

  // 2) Vivid deep ocean blue (2077624697 style) stays monochrome-jewel with warm-gold/coral breakout (NEVER achromatic-silver)
  for (const [label, rgb] of [['deep-ocean-1', [18, 64, 156]], ['deep-ocean-2', [24, 82, 172]]]) {
    const oceanPx = makeFrame(() => rgb);
    const oceanDna = dnaMod.analyzeArtworkDna(oceanPx, 64, 36, { isLight: false });
    assert.equal(oceanDna.persona, 'monochrome-jewel', `${label} must stay monochrome-jewel (got ${oceanDna.persona})`);
    const oceanSp = vision.derivePrismSpectrumTokens(oceanDna.swatches, oceanDna.swatches[0].rgb, false, false, oceanDna);
    assert.equal(oceanSp.persona, 'monochrome-jewel');
    assert.notEqual(oceanSp.glowMeta.mode, 'achromatic-opal');
    const g0H = color.srgbToOklch(oceanSp.glow0.rgb).H;
    assert.ok(g0H >= 332 || g0H <= 76, `${label} must emit warm-gold/coral breakout (got ${oceanSp.glow0.hex}, H=${g0H})`);
    assert.equal(vision.extractDualPaletteFromRgba(oceanPx, 64, 36).persona, 'monochrome-jewel');
  }

  // 3) Carlotta multi-hue stays chromatic (NEVER achromatic-silver)
  const carlottaPx = makeFrame((x, y) => {
    if (y < 12 && x >= 22 && x <= 42) return [232, 234, 244];
    if (x >= 24 && x <= 40 && y >= 12 && y < 28) return [214, 44, 82];
    if (y >= 26 && x >= 18 && x <= 46) return [228, 180, 74];
    return [26, 48, 108];
  });
  const carlottaDna = dnaMod.analyzeArtworkDna(carlottaPx, 64, 36, { isLight: false });
  assert.notEqual(carlottaDna.persona, 'achromatic-silver', 'Carlotta multi-hue must never classify as achromatic-silver');
  assert.notEqual(vision.extractDualPaletteFromRgba(carlottaPx, 64, 36).persona, 'achromatic-silver');
});

test('Wave U3: mediaRecipes anti-rollback sync, 0.95 opacity/exposure ceiling unification & non-stale reconcile', async (t) => {
  const os = await import('node:os');
  const { createWallpaperService } = await import('../vendor/wallpaper/wallpaper-service.mjs');
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'prism-u3-recipe-')));
  const imgFile = path.join(tmp, 'hero.jpg');
  fs.writeFileSync(imgFile, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  const svc = createWallpaperService({ baseDir: tmp, configPath: path.join(tmp, 'wallpaper.json') });
  t.after(async () => {
    await svc.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  // 1) Mount image and seed an older customized mediaRecipe
  const mounted = await svc.handleRpc('save-config', { enabled: true, mediaPath: imgFile });
  assert.equal(mounted.ok, true);
  const mk = `path:${imgFile.toLowerCase()}`;
  const seeded = await svc.handleRpc('save-config', {
    mediaRecipes: {
      [mk]: { stage: 'melt', directorMood: 'auto', exposure: 0.36, blurPx: 0, customized: true, updatedAt: 1000 },
    },
  });
  assert.equal(seeded.ok, true);

  // 2) Dock saves new 6 golden controls -> backend MUST sync mediaRecipes[mk] (customized:true) & preserve 0.92 ceiling (no 0.85 clamp)
  const tuned = await svc.handleRpc('save-config', {
    slot: 'dark',
    directorMood: 'immersive',
    stage: 'aperture',
    exposure: 0.92,
    blurPx: 10,
    fit: 'contain',
    bottomAura: false,
  });
  assert.equal(tuned.ok, true);
  assert.equal(tuned.config.slots.dark.exposure, 0.92);
  assert.equal(tuned.config.opacity, 0.92, 'Top-level opacity must share [0.05, 0.95] ceiling with slot.exposure');
  assert.equal(tuned.config.slots.dark.blurPx, 10);
  assert.equal(tuned.config.slots.dark.fit, 'contain');
  assert.equal(tuned.config.slots.dark.stage, 'aperture');
  assert.equal(tuned.config.slots.dark.directorMood, 'immersive');
  assert.equal(tuned.config.slots.dark.advanced.bottomAura, false);
  assert.ok(tuned.config.mediaRecipes[mk], 'Backend must sync mediaRecipes[activeMediaKey]');
  assert.equal(tuned.config.mediaRecipes[mk].customized, true);
  assert.equal(tuned.config.mediaRecipes[mk].exposure, 0.92);
  assert.equal(tuned.config.mediaRecipes[mk].blurPx, 10);
  assert.equal(tuned.config.mediaRecipes[mk].stage, 'aperture');
  assert.equal(tuned.config.mediaRecipes[mk].directorMood, 'immersive');

  // 3) Re-applying config or stale unchanged recipe in runtime-curator must NEVER roll back slot values
  const clientMod = require(path.join(WP_DIR, 'wallpaper-client.js'));
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const { doc } = createSettingsMiniDom();
  const win = { document: doc, innerWidth: 1440, innerHeight: 900, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  const client = clientMod.createWallpaperClient({ window: win, document: doc });
  client.applyConfig(tuned.config);
  assert.equal(client.getState().activeSlot.exposure, 0.92);
  assert.equal(client.getState().activeSlot.blurPx, 10);
  assert.equal(client.getState().activeSlot.stage, 'aperture');
  assert.equal(client.getState().activeSlot.directorMood, 'immersive');
  assert.equal(client.getState().activeSlot.fit, 'contain');

  // Stale identical updatedAt recipe must NOT revert fresh slot patch on same mediaKey
  const staleCfg = {
    ...tuned.config,
    slots: { ...tuned.config.slots, dark: { ...tuned.config.slots.dark, exposure: 0.78, blurPx: 5 } },
  };
  client.applyConfig(staleCfg);
  assert.equal(client.getState().activeSlot.exposure, 0.78, 'Same-media unchanged mediaRecipes must not roll back newer slot.exposure');
  assert.equal(client.getState().activeSlot.blurPx, 5, 'Same-media unchanged mediaRecipes must not roll back newer slot.blurPx');
  client.destroy();
});

test('Wave U3: 6 golden controls live wiring (exposure/mediaOp, blur>0.2, Eco custom blur, live-wgc onCanvasSwap, WebGL & adaptiveTint reset)', async () => {
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const runtimeDom = require(path.join(WP_DIR, 'runtime-dom.js'));
  const wpRuntime = require(path.join(WP_DIR, 'wallpaper-runtime.js'));
  const clientMod = require(path.join(WP_DIR, 'wallpaper-client.js'));

  // 1) Theater CSS must consume --ag-prism-wp-media-opacity in both home-editorial and focus-coding
  const thCss = String(theaterCss.THEATER_CSS_RULES || '');
  assert.ok(thCss.includes('home-editorial"] #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-webgl){opacity:var(--ag-prism-wp-media-opacity,1)'), 'home-editorial must consume --ag-prism-wp-media-opacity');
  assert.ok(thCss.includes('focus-coding"] #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-webgl){opacity:var(--ag-prism-wp-focus-media-opacity,var(--ag-prism-wp-media-opacity,0.92))'), 'focus-coding must consume --ag-prism-wp-focus-media-opacity / --ag-prism-wp-media-opacity');

  // 2) optics-vars-applier: exposure drives media-opacity + readingAlpha + scrimDim, blur>0.2 enables video/live blur, Eco honors customized blur, adaptiveTint=false restores brand vars
  const patchStyle = (el) => {
    const m = new Map();
    el.style = {
      opacity: '',
      setProperty(k, v) { m.set(String(k), String(v)); },
      getPropertyValue: (k) => m.get(String(k)) || '',
      getPropertyPriority: () => '',
      removeProperty(k) { m.delete(String(k)); },
    };
    return el;
  };
  const { doc } = createSettingsMiniDom();
  const html = patchStyle(doc.documentElement);
  patchStyle(doc.body);
  const win = { document: doc, innerWidth: 1440, innerHeight: 900, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  const blueDna = dnaMod.analyzeArtworkDna(makeFrame(() => [28, 76, 168]), 64, 36, { isLight: false });
  const rootEl = patchStyle(doc.createElement('div'));
  const stageEl = patchStyle(doc.createElement('div'));
  const liveCanvas = patchStyle(doc.createElement('canvas'));
  liveCanvas.style.opacity = '1';
  const dimEl = patchStyle(doc.createElement('div'));
  let activeSlot = { stage: 'melt', directorMood: 'auto', exposure: 0.10, blurPx: 0, fit: 'cover', vibe: 'static', advanced: { bottomAura: true } };
  let isCustomized = false;
  let hasFirstFrame = true;
  let geomInvalidated = 0;
  const sbCalls = [];
  const rt = {
    destroyed: false, state: { enabled: true, _hasV2: true, adaptiveTint: true, opacity: 0.10, blurPx: 0, fit: 'cover' },
    dnaData: blueDna, paletteData: blueDna, activeRimRgb: blueDna.swatches[0].rgb.slice(),
    layoutMetrics: { scene: 'conv', colLeft: 260, colRight: 1180, colWidth: 920, seatWidth: 1180, narrow: false, apL: 0, apT: 0, apR: 0, apB: 0, apW: 0, apH: 0, sbApT: 0, sbApB: 0, sbApH: 0, plaqueLeft: 272 },
    focalPoint: { fx: 0.5, fy: 0.42 }, splitPct: 50, highlightRolloff: 0,
    rootEl, stageEl, mediaEl: liveCanvas, dimEl, mediaTag: 'LIVE_SCENE',
    liveSceneCtl: { hasFirstFrame: () => hasFirstFrame, getCoverEl: () => null, invalidateGeometry: () => { geomInvalidated += 1; } },
    stageBridge: { syncVisualState: (o) => sbCalls.push(o) },
    curator: {
      getThemeProfile: () => color.DEFAULT_THEME_PROFILES['obsidian-dark'],
      getActiveSlot: () => activeSlot,
      detectHostThemeMeta: () => ({ palette: 'obsidian', motion: 'standard', accentKey: 'follow', lightPreset: 'default' }),
      isMediaCustomized: () => isCustomized,
      getCurrentMediaKey: () => 'steam:999',
      readAgentSignals: () => ({ phase: 'idle' }),
    },
    homePlaque: { sync() {}, syncVisibilityOnly() {}, unmount() {} },
    livingStage: { syncTheaterAct() {}, syncMicaLoop() {}, stopMica() {}, teardownAll() {} },
  };
  const dom = runtimeDom.createRuntimeDomHelpers({
    win, doc, bridge: {}, rt, notify() {}, getProceduralMod: () => null,
    isBrowserHoleActive: () => false, shouldPauseDynamic: () => false,
  });

  // Low exposure = 0.10
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.style.getPropertyValue('--ag-prism-wp-media-opacity'), '');
  assert.equal(html.style.getPropertyValue('--ag-wp-dim-alpha'), '');
  const lowOp = Number(rootEl.style.getPropertyValue('--ag-prism-wp-media-opacity'));
  const lowDim = Number(dimEl.style.getPropertyValue('--ag-wp-dim-alpha'));
  assert.ok(lowOp >= 0.28 && lowOp <= 0.45, `Low exposure=0.10 media-opacity must be restrained (got ${lowOp})`);
  assert.equal(liveCanvas.style.opacity, String(lowOp), 'Live scene canvas inline opacity must sync with media-opacity');

  // High exposure = 0.95 + fit=contain + blurPx=1 (live-wgc > 0.2 threshold)
  activeSlot = { ...activeSlot, exposure: 0.95, blurPx: 1, fit: 'contain' };
  dom.applyCssVars({ forceSync: true });
  const highOp = Number(rootEl.style.getPropertyValue('--ag-prism-wp-media-opacity'));
  const highDim = Number(dimEl.style.getPropertyValue('--ag-wp-dim-alpha'));
  assert.ok(highOp >= 0.99, `High exposure=0.95 media-opacity must reach ~1.0 (got ${highOp})`);
  assert.ok(highOp - lowOp >= 0.55, `Exposure sweep 0.10..0.95 must create clear visual delta >= 0.55 (got ${highOp - lowOp})`);
  assert.ok(highDim < lowDim, `High exposure must lower scrim dim alpha (${highDim} < ${lowDim})`);
  assert.equal(html.getAttribute('data-ag-wp-video-blur'), '1', 'live-wgc blurPx=1 (> 0.2) must enable data-ag-wp-video-blur="1"');
  assert.equal(liveCanvas.style.getPropertyValue('--ag-prism-wp-blur'), '1px');
  assert.equal(liveCanvas.style.getPropertyValue('--ag-prism-wp-fit'), 'contain');
  assert.ok(geomInvalidated >= 1, 'Live scene geometry cache must invalidate on fit/vars sync');

  // Eco mode: uncustomized blur -> 0; customized blur -> honored
  html.setAttribute('data-ag-cs-perf-mode', 'performance');
  activeSlot = { ...activeSlot, blurPx: 8 };
  isCustomized = false;
  dom.applyCssVars({ forceSync: true });
  assert.equal(liveCanvas.style.getPropertyValue('--ag-prism-wp-blur'), '0px', 'Eco uncustomized blur should stay 0px');
  isCustomized = true;
  dom.applyCssVars({ forceSync: true });
  assert.equal(liveCanvas.style.getPropertyValue('--ag-prism-wp-blur'), '8px', 'Eco user-customized blur must be honored');
  assert.equal(html.getAttribute('data-ag-wp-video-blur'), '1');
  html.removeAttribute('data-ag-cs-perf-mode');

  // adaptiveTint=false immediately clears data-ag-prism-wp-brand & restores obsidian default primary
  assert.equal(html.getAttribute('data-ag-prism-wp-brand'), '1');
  rt.state.adaptiveTint = false;
  dom.applyCssVars({ forceSync: true });
  assert.equal(html.getAttribute('data-ag-prism-wp-brand'), null, 'adaptiveTint=false must clear data-ag-prism-wp-brand');
  assert.equal(html.style.getPropertyValue('--primary'), '', 'adaptiveTint=false must restore default --primary');

  // 3) stage-bridge WebGL: exposure drives glExposure & customized/zero blurPx respected (no forced bokeh)
  const webglParams = [];
  const wgStage = { children: [], appendChild(c) { c.parentElement = wgStage; this.children.push(c); return c; }, insertBefore(c) { c.parentElement = wgStage; this.children.unshift(c); return c; } };
  const sbCtl = stageBridge.createStageBridgeController({
    doc: { documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} }, body: wgStage, createElement: (t) => ({ tagName: t.toUpperCase(), style: { setProperty() {} }, setAttribute() {}, remove() {}, parentElement: null }), getElementById: () => null },
    win: { innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, __agPrismWpWebglStage: { createWebglStageRenderer: () => ({ supported: true, setImage: () => true, setParams: (p) => webglParams.push(p), resize() {}, setPointer() {}, triggerCompletionRipple() {}, renderOnce() {}, destroy() {} }) } },
    markNoTrOwned() {}, isBrowserHoleActive: () => false, isDestroyed: () => false, isEnabled: () => true, shouldPauseDynamic: () => false,
    getStateRef: () => ({ enabled: true }), getActiveSlot: () => activeSlot, getLayoutMetrics: () => ({ scene: 'conv', colLeft: 260, colRight: 1180, colWidth: 920 }),
    getDnaData: () => null, getStageEl: () => wgStage, getHomePlaque: () => null,
  });
  sbCtl.attachStaticImage({ naturalWidth: 1280, naturalHeight: 720, style: {} }, {});
  sbCtl.syncVisualState({ exposure: 0.10, blurPx: 0, customized: true, moodTokens: { bokehStrength: 0.64 }, vibe: 'static' });
  const pLow = webglParams[webglParams.length - 1];
  sbCtl.syncVisualState({ exposure: 0.95, blurPx: 9, customized: true, moodTokens: { bokehStrength: 0.64 }, vibe: 'static' });
  const pHigh = webglParams[webglParams.length - 1];
  assert.equal(pLow.blurStrength, 0, 'WebGL stage-bridge must respect blurPx=0 with zero forced bokeh');
  assert.ok(pHigh.blurStrength >= 0.49 && pHigh.blurStrength <= 0.51, `WebGL stage-bridge must map customized blurPx=9 to ~0.50 (got ${pHigh.blurStrength})`);
  assert.ok(pHigh.exposure > pLow.exposure + 0.35, `WebGL glExposure must visibly respond to slot.exposure (${pLow.exposure} -> ${pHigh.exposure})`);
  sbCtl.teardownAll();

  // 4) wallpaper-runtime: live-wgc onCanvasSwap re-syncs blur/fit/opacity onto swapped canvas immediately
  const { doc: dSwap } = createSettingsMiniDom();
  patchStyle(dSwap.documentElement);
  patchStyle(dSwap.body);
  const origCe = dSwap.createElement.bind(dSwap);
  dSwap.createElement = (t) => patchStyle(origCe(t));
  let capturedLiveOpts = null;
  const firstCv = dSwap.createElement('canvas');
  const swappedCv = dSwap.createElement('canvas');
  const prevLiveMod = globalThis.__agPrismWpLiveSceneStage;
  const mockLiveMod = {
    createLiveSceneController: (o) => {
      capturedLiveOpts = o;
      o.stageEl.appendChild(firstCv);
      return {
        get canvas() { return firstCv; },
        hasFirstFrame: () => true, getCoverEl: () => null, isPaused: () => false, isWorkerMode: () => false,
        isDestroyed: () => false, matchesConnection: () => false, invalidateGeometry() {}, setPaused() {}, syncThrottle() {}, destroy() {},
      };
    },
  };
  globalThis.__agPrismWpLiveSceneStage = mockLiveMod;
  const wSwap = {
    document: dSwap, innerWidth: 1440, innerHeight: 900,
    dispatchEvent() {}, addEventListener() {}, removeEventListener() {},
    __agPrismWpLiveSceneStage: mockLiveMod,
  };
  const rtInst = wpRuntime.createWallpaperRuntime({
    window: wSwap, document: dSwap,
    bridge: { isOnline: () => false, call: () => Promise.resolve({ ok: false }) },
    normalizeWallpaperConfig: clientMod.normalizeWallpaperConfig,
  });
  try {
    rtInst.applyConfig({
      schemaVersion: 2, enabled: true,
      slots: { dark: { source: { kind: 'steam', steamId: '12345' }, mediaType: 'live-scene', exposure: 0.80, blurPx: 6, fit: 'contain' } },
      slotMediaMeta: { dark: { mediaType: 'live-scene', liveScene: { port: 59001, token: 'tok', width: 1280, height: 720, fps: 30, workshopId: '12345' } } },
    });
    assert.ok(capturedLiveOpts && typeof capturedLiveOpts.onCanvasSwap === 'function');
    capturedLiveOpts.onCanvasSwap(swappedCv);
    assert.equal(swappedCv.style.getPropertyValue('--ag-prism-wp-blur'), '6px', 'onCanvasSwap must immediately reapply --ag-prism-wp-blur');
    assert.equal(swappedCv.style.getPropertyValue('--ag-prism-wp-fit'), 'contain', 'onCanvasSwap must immediately reapply --ag-prism-wp-fit');
    assert.ok(Number(swappedCv.style.opacity) > 0.8, `onCanvasSwap must immediately sync canvas inline opacity (got ${swappedCv.style.opacity})`);
  } finally {
    rtInst.destroy();
    if (prevLiveMod === undefined) delete globalThis.__agPrismWpLiveSceneStage;
    else globalThis.__agPrismWpLiveSceneStage = prevLiveMod;
  }
});

test('Hot-enable L0 guard: online client waits for L1 without premature L0 flash, and L0 fallback emits neutral --ag-wp-glow-0..3 + __agWpSheet', async () => {
  const { createSettingsMiniDom } = require('./helpers/mini-dom.mjs');
  const { doc } = createSettingsMiniDom();
  const hMap = new Map();
  doc.documentElement.style = {
    setProperty(k, v) { hMap.set(k, String(v)); },
    getPropertyValue(k) { return hMap.get(k) || ''; },
    removeProperty(k) { hMap.delete(k); },
  };
  doc.adoptedStyleSheets = [];
  const sb = {
    document: doc,
    location: { href: 'http://127.0.0.1/' },
    setTimeout, clearTimeout,
    CSSStyleSheet: class CSSStyleSheet { replaceSync(t) { this.css = t; } },
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    dispatchEvent() {}, addEventListener() {}, removeEventListener() {},
    __agPrismWallpaperCall: (raw) => {
      const req = JSON.parse(raw);
      setTimeout(() => sb.__agPrismWallpaperResolve(req.id, { ok: true, status: 'deferred' }), 0);
    },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp,
  };
  sb.window = sb;
  sb.globalThis = sb;
  for (const rel of ['optics-css.js', 'optics-color.js', 'wallpaper-client.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, rel), 'utf8'), sb);
  }
  const client = sb.__agPrismWallpaperFactory({ window: sb, document: doc });
  try {
    client.applyConfig({
      enabled: true,
      slots: { dark: { source: { kind: 'local', path: 'x.jpg' }, mediaType: 'image', blurPx: 0, exposure: 0.4 } },
      slotMediaUrls: { dark: 'http://127.0.0.1:9/wp.jpg' },
      slotMediaTypes: { dark: 'image' },
    });
    // Online pending L1: must NOT mount L0 rainbow/live layer prematurely
    assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), null);
    assert.equal(doc.getElementById('ag-prism-wallpaper-root'), null);

    // Wait for deferred L1 fallback -> mounts L0 with neutral glow vars + data-ag-wp-tint="1"
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on');
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-tint'), '1');
    for (let i = 0; i < 4; i++) {
      assert.ok(doc.documentElement.style.getPropertyValue(`--ag-wp-glow-${i}`), `Missing neutral --ag-wp-glow-${i}`);
    }
    const styleEl = doc.adoptedStyleSheets[0];
    assert.equal(styleEl?.__agWpSheet, 1, 'L0 CSSStyleSheet must carry __agWpSheet marker');

    // Disabling must clean L0 neutral vars and tint attr
    client.applyConfig({ enabled: false });
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-tint'), null);
    assert.equal(doc.documentElement.style.getPropertyValue('--ag-wp-glow-0'), '');
  } finally {
    client.destroy();
  }
});
