// Obsidian Prism — Omni Workbench Stylesheet (extracted from workbench-page.mjs)
export const WORKBENCH_CSS = `
:root {
  color-scheme: dark;
  --wb-r-sm: 4px; --wb-r-md: 6px; --wb-r-lg: 10px;
  --wb-bg: #0B0B0E; --wb-surface: #121318; --wb-panel: #171820; --wb-elevated: #1D1E28;
  --wb-border: rgba(255,255,255,0.08); --wb-border-strong: rgba(255,255,255,0.14);
  --wb-fg: #F2F2F5; --wb-fg-sec: #C4C4CE; --wb-muted: #8A8A98;
  --wb-accent: #669DF6; --wb-accent-ink: #8AB4F8; --wb-accent-fg: #0B0D13; --wb-accent-soft: rgba(102,157,246,0.15);
  --wb-checker-a: #161820; --wb-checker-b: #1F222D;
  --wb-font-sans: "Google Sans", "Google Sans Text", Inter, "Segoe UI Variable", "PingFang SC", "Noto Sans SC", "Microsoft YaHei UI", system-ui, sans-serif;
  --wb-font-mono: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
html[data-wb-palette="warm"]:not([data-wb-theme="light"]),
html[data-wb-palette="claude"]:not([data-wb-theme="light"]) {
  --wb-bg: #141413; --wb-surface: #1B1A18; --wb-panel: #22201D; --wb-elevated: #292623;
  --wb-border: rgba(245,240,230,0.09); --wb-border-strong: rgba(245,240,230,0.16);
  --wb-fg: #F2EFE9; --wb-fg-sec: #CEC8BC; --wb-muted: #A39E93;
  --wb-accent: #D97757; --wb-accent-ink: #EE9B7E; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(217,119,87,0.16);
  --wb-checker-a: #1A1917; --wb-checker-b: #24221F;
}
html[data-wb-theme="light"] {
  color-scheme: light;
  --wb-bg: #F4F7FB; --wb-surface: #FFFFFF; --wb-panel: #EEF3FA; --wb-elevated: #E5ECF6;
  --wb-border: rgba(15,23,42,0.11); --wb-border-strong: rgba(15,23,42,0.18);
  --wb-fg: #0F172A; --wb-fg-sec: #334155; --wb-muted: #516076;
  --wb-accent: #2563EB; --wb-accent-ink: #1D4ED8; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(37,99,235,0.11);
  --wb-checker-a: #E8EEF6; --wb-checker-b: #F8FAFC;
}
html[data-wb-theme="light"][data-wb-light-preset="alabaster"],
html[data-wb-theme="light"][data-wb-palette="warm"],
html[data-wb-theme="light"][data-wb-palette="claude"] {
  --wb-bg: #F6F4EE; --wb-surface: #FFFFFF; --wb-panel: #EFECE3; --wb-elevated: #E6E1D5;
  --wb-border: rgba(42,32,20,0.12); --wb-border-strong: rgba(42,32,20,0.20);
  --wb-fg: #1C1814; --wb-fg-sec: #3F3830; --wb-muted: #5F564B;
  --wb-accent: #C25934; --wb-accent-ink: #9A3412; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(194,89,52,0.12);
  --wb-checker-a: #EAE5DA; --wb-checker-b: #FAF8F3;
}
html[data-wb-accent="cobalt"] { --wb-accent: #669DF6; --wb-accent-ink: #8AB4F8; --wb-accent-fg: #0B0D13; --wb-accent-soft: rgba(102,157,246,0.16); }
html[data-wb-theme="light"][data-wb-accent="cobalt"] { --wb-accent: #2563EB; --wb-accent-ink: #1D4ED8; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(37,99,235,0.12); }
html[data-wb-accent="iris"] { --wb-accent: #A58AF8; --wb-accent-ink: #BBA6FF; --wb-accent-fg: #120E1F; --wb-accent-soft: rgba(165,138,248,0.16); }
html[data-wb-theme="light"][data-wb-accent="iris"] { --wb-accent: #7C3AED; --wb-accent-ink: #6D28D9; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(124,58,237,0.12); }
html[data-wb-accent="amber"] { --wb-accent: #F2B84B; --wb-accent-ink: #F6CB75; --wb-accent-fg: #14120E; --wb-accent-soft: rgba(242,184,75,0.16); }
html[data-wb-theme="light"][data-wb-accent="amber"] { --wb-accent: #D97706; --wb-accent-ink: #92400E; --wb-accent-fg: #FFFFFF; --wb-accent-soft: rgba(217,119,6,0.12); }
html[data-wb-accent="mono"] { --wb-accent: #D4D7E0; --wb-accent-ink: #E2E5EE; --wb-accent-fg: #0E0F14; --wb-accent-soft: rgba(212,215,224,0.14); }
html[data-wb-theme="light"][data-wb-accent="mono"] { --wb-accent: #334155; --wb-accent-ink: #1E293B; --wb-accent-fg: #F8FAFC; --wb-accent-soft: rgba(51,65,85,0.11); }
html[data-wb-corners="sharp"] { --wb-r-sm: 2px; --wb-r-md: 4px; --wb-r-lg: 6px; }
html[data-wb-corners="soft"] { --wb-r-sm: 6px; --wb-r-md: 10px; --wb-r-lg: 14px; }

* { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; width: 100%; height: 100%; min-height: 100vh; overflow: hidden;
  background: var(--wb-bg); color: var(--wb-fg);
  font-family: var(--wb-font-sans); font-size: 12.5px; line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
#wb-app { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 100vh; }
#wb-topbar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  height: 38px; min-height: 38px; padding: 0 12px; background: transparent;
  border-bottom: 1px solid rgba(255,255,255,0.06); flex-shrink: 0; flex-wrap: nowrap;
}
html[data-wb-theme="light"] #wb-topbar { border-bottom-color: rgba(15,23,42,0.06); }
.wb-top-left, .wb-top-right { display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: nowrap; }
.wb-top-left { flex: 1 1 auto; overflow: hidden; }
.wb-ext-tag {
  font-size: 11px; font-weight: 500; color: var(--wb-muted); opacity: 0.72;
  letter-spacing: 0.03em; flex-shrink: 0; user-select: none;
}
.wb-filename {
  font-weight: 550; font-size: 12.5px; color: var(--wb-fg);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(280px, 46vw);
}
.wb-pill {
  display: inline-flex; align-items: center; height: 20px; padding: 0 6px;
  color: var(--wb-muted); font-family: var(--wb-font-mono); font-size: 10.5px;
  font-variant-numeric: tabular-nums; white-space: nowrap; opacity: 0.75;
}
.wb-seg {
  display: inline-flex; align-items: center; gap: 2px; padding: 2px; height: 28px;
  background: rgba(255,255,255,0.04); border: 0; border-radius: 7px; flex-shrink: 0;
}
html[data-wb-theme="light"] .wb-seg { background: rgba(15,23,42,0.05); }
.wb-btn, .wb-seg-btn, .wb-select, .wb-input {
  height: 26px; padding: 0 8px; border-radius: 6px;
  border: 1px solid var(--wb-border); background: transparent; color: var(--wb-fg-sec);
  font-family: inherit; font-size: 11.5px; font-weight: 500; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease; white-space: nowrap;
}
.wb-seg-btn { height: 24px; border: 0; background: transparent; padding: 0 9px; border-radius: 5px; font-size: 11.5px; color: var(--wb-muted); }
.wb-btn:hover:not(:disabled), .wb-seg-btn:hover:not(:disabled) { background: rgba(255,255,255,0.07); color: var(--wb-fg); }
html[data-wb-theme="light"] .wb-btn:hover:not(:disabled),
html[data-wb-theme="light"] .wb-seg-btn:hover:not(:disabled) { background: rgba(15,23,42,0.06); }
.wb-btn:disabled, .wb-seg-btn:disabled { opacity: 0.42; cursor: not-allowed; pointer-events: none; }
.wb-btn[data-active="1"], .wb-seg-btn[data-active="1"] {
  background: rgba(255,255,255,0.09); color: var(--wb-fg); border-color: transparent; font-weight: 600;
}
html[data-wb-theme="light"] .wb-btn[data-active="1"],
html[data-wb-theme="light"] .wb-seg-btn[data-active="1"] { background: rgba(15,23,42,0.08); color: var(--wb-fg); }
.wb-icon-btn {
  width: 28px; min-width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px;
  background: transparent; color: var(--secondary-foreground, #c4c4ce); opacity: 1; flex-shrink: 0;
  transition: background 140ms ease, color 140ms ease, transform 120ms ease;
}
.wb-icon-btn:hover:not(:disabled) { background: var(--secondary, rgba(255,255,255,0.08)); color: var(--foreground, #fff); }
.wb-icon-btn[data-active="1"] { background: transparent; color: var(--wb-accent); border: 0; }
.wb-icon-btn svg { width: 16px; height: 16px; display: block; flex: none; }
.wb-drop-wrap { position: relative; display: inline-flex; flex-shrink: 0; }
.wb-drop-menu {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 80; min-width: 148px;
  padding: 4px; border-radius: 9px; background: var(--wb-panel); border: 1px solid var(--wb-border-strong);
  box-shadow: 0 12px 28px rgba(0,0,0,0.42); display: flex; flex-direction: column; gap: 2px;
}
.wb-drop-menu[hidden] { display: none !important; }
.wb-drop-item {
  width: 100%; border: 0; border-radius: 6px; background: transparent; color: var(--wb-fg-sec);
  text-align: left; font: 500 11.5px/1.3 inherit; padding: 6px 9px; cursor: pointer; white-space: nowrap;
}
.wb-drop-item:hover { background: rgba(255,255,255,0.08); color: var(--wb-fg); }
.wb-err-badge {
  height: 22px; padding: 0 8px; border-radius: 999px; border: 1px solid rgba(248,113,113,0.35);
  background: rgba(248,113,113,0.14); color: #FCA5A5; font: 600 11px/1 var(--wb-font-mono);
  display: inline-flex; align-items: center; gap: 4px; cursor: pointer; flex-shrink: 0;
}
.wb-err-badge[hidden] { display: none !important; }
.wb-err-pop {
  position: absolute; right: 12px; top: 42px; z-index: 85; width: min(420px, calc(100% - 24px));
  max-height: 240px; overflow: auto; padding: 8px; border-radius: 10px;
  background: var(--wb-panel); border: 1px solid rgba(248,113,113,0.32);
  box-shadow: 0 14px 32px rgba(0,0,0,0.46); display: flex; flex-direction: column; gap: 6px;
}
.wb-err-pop[hidden] { display: none !important; }
.wb-err-row { font: 11px/1.45 var(--wb-font-mono); color: #FCA5A5; padding: 5px 7px; border-radius: 6px; background: rgba(248,113,113,0.07); word-break: break-word; }
.wb-select option { background: var(--wb-surface); color: var(--wb-fg); }
.wb-input { cursor: text; outline: none; background: var(--wb-panel); color: var(--wb-fg); }
.wb-input:focus { border-color: var(--wb-accent); }
.wb-mono-readout {
  font-family: var(--wb-font-mono); font-size: 11px; font-variant-numeric: tabular-nums;
  color: var(--wb-fg-sec); padding: 0 4px;
}

#wb-stage { position: relative; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
#wb-toast {
  position: fixed; right: 12px; bottom: 12px; z-index: 99; padding: 5px 10px;
  border-radius: var(--wb-r-md); background: var(--wb-fg); color: var(--wb-bg);
  font-size: 11.5px; font-weight: 500; opacity: 0; pointer-events: none;
  transform: translateY(6px); transition: opacity 150ms ease, transform 150ms ease;
}
#wb-toast[data-open="1"] { opacity: 0.96; transform: translateY(0); }

/* Media (Video & Audio) */
.wb-media-wrap { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; }
.wb-video-viewport {
  flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center;
  background: #050507; padding: 8px; overflow: hidden;
}
.wb-video { max-width: 100%; max-height: 100%; border-radius: var(--wb-r-md); outline: none; background: #000; }
.wb-audio-viewport {
  flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 14px; padding: 20px;
}
.wb-wave-card {
  width: min(100%, 760px); background: var(--wb-surface); border: 1px solid var(--wb-border);
  border-radius: var(--wb-r-lg); padding: 16px; display: flex; flex-direction: column; gap: 12px;
}
.wb-wave-canvas { width: 100%; height: 112px; display: block; cursor: ew-resize; border-radius: var(--wb-r-sm); background: var(--wb-panel); }
.wb-audio-el { width: 100%; height: 34px; }
.wb-media-deck {
  flex-shrink: 0; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px;
  background: var(--wb-surface); border-top: 1px solid var(--wb-border);
}
.wb-toolbar-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.wb-markers { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-height: 22px; }
.wb-marker-chip {
  display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px;
  border-radius: 999px; background: var(--wb-panel); border: 1px solid var(--wb-border);
  color: var(--wb-fg); font-family: var(--wb-font-mono); font-size: 10.5px; cursor: pointer;
}
.wb-marker-chip:hover { border-color: var(--wb-accent); color: var(--wb-accent); }

/* SVG / Image / Mermaid Pan-Zoom Canvas */
.wb-panzoom-viewport {
  position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden;
  cursor: grab; user-select: none; touch-action: none;
}
.wb-panzoom-viewport:active { cursor: grabbing; }
.wb-panzoom-viewport[data-backdrop="checker"],
.wb-panzoom-viewport[data-backdrop="checker-light"],
.wb-panzoom-viewport[data-backdrop="checker-dark"] {
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}
.wb-panzoom-viewport[data-backdrop="checker"] {
  background-color: var(--wb-checker-a);
  background-image:
    linear-gradient(45deg, var(--wb-checker-b) 25%, transparent 25%),
    linear-gradient(-45deg, var(--wb-checker-b) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--wb-checker-b) 75%),
    linear-gradient(-45deg, transparent 75%, var(--wb-checker-b) 75%);
}
.wb-panzoom-viewport[data-backdrop="checker-light"] {
  background-color: #E2E8F0;
  background-image:
    linear-gradient(45deg, #F8FAFC 25%, transparent 25%),
    linear-gradient(-45deg, #F8FAFC 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #F8FAFC 75%),
    linear-gradient(-45deg, transparent 75%, #F8FAFC 75%);
}
.wb-panzoom-viewport[data-backdrop="checker-dark"] {
  background-color: #14161E;
  background-image:
    linear-gradient(45deg, #212531 25%, transparent 25%),
    linear-gradient(-45deg, #212531 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #212531 75%),
    linear-gradient(-45deg, transparent 75%, #212531 75%);
}
.wb-panzoom-viewport[data-backdrop="dark"] { background: #090A0F; }
.wb-panzoom-viewport[data-backdrop="light"] { background: #F8FAFC; }
.wb-panzoom-layer {
  position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform;
  display: inline-flex; align-items: center; justify-content: center;
}
.wb-panzoom-layer > img, .wb-panzoom-layer > svg { display: block; max-width: none; max-height: none; }

/* HTML Responsive Sandbox & PDF */
.wb-sandbox-shell {
  flex: 1 1 auto; min-height: 0; display: flex; width: 100%; height: 100%; overflow: hidden;
  background: var(--wb-bg);
}
.wb-sandbox-preview-pane {
  flex: 1 1 auto; min-width: 0; height: 100%; display: flex; justify-content: center;
  align-items: stretch; padding: 0; overflow: auto; background: transparent;
}
.wb-sandbox-preview-pane[hidden] { display: none !important; }
.wb-sandbox-frame-wrap {
  width: 100%; height: 100%; background: transparent; border: 0;
  border-radius: 0; overflow: hidden; transition: width 240ms cubic-bezier(0.16, 1, 0.3, 1); flex-shrink: 0;
}
.wb-sandbox-frame-wrap[data-vp="tablet"],
.wb-sandbox-frame-wrap[data-vp="mobile"] {
  margin: 8px 0; height: calc(100% - 16px);
  border: 1px solid rgba(255,255,255,0.10); border-radius: 10px;
}
.wb-sandbox-frame, .wb-pdf-frame { width: 100%; height: 100%; border: 0; display: block; background: transparent; }
.wb-source-pane {
  flex: 1 1 50%; min-width: 0; height: 100%; overflow: auto; background: var(--wb-surface);
  border-left: 1px solid var(--wb-border); padding: 10px 12px;
  font-family: var(--wb-font-mono); font-size: 12px; line-height: 1.55; white-space: pre; tab-size: 2;
}
.wb-source-pane[hidden] { display: none !important; }
.wb-source-pane[data-wrap="1"] { white-space: pre-wrap; word-break: break-word; }

/* Table (CSV / TSV / JSONL) */
.wb-table-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 10px; background: var(--wb-surface); border-bottom: 1px solid var(--wb-border); flex-wrap: wrap;
}
.wb-table-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; background: var(--wb-bg); }
.wb-table { width: max-content; min-width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12px; }
.wb-table th, .wb-table td {
  padding: 5px 10px; border-bottom: 1px solid var(--wb-border); border-right: 1px solid var(--wb-border);
  text-align: left; max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wb-table th {
  position: sticky; top: 0; z-index: 2; background: var(--wb-panel); color: var(--wb-fg);
  font-weight: 600; cursor: pointer; user-select: none;
}
.wb-table th:hover { background: var(--wb-elevated); }
.wb-table th.wb-col-idx, .wb-table td.wb-col-idx {
  position: sticky; left: 0; z-index: 1; background: var(--wb-surface); color: var(--wb-muted);
  font-family: var(--wb-font-mono); font-size: 11px; text-align: right; width: 48px; min-width: 48px;
}
.wb-table th.wb-col-idx { z-index: 3; background: var(--wb-panel); cursor: default; }
.wb-table tbody tr:hover td { background: var(--wb-accent-soft); }

/* Font Specimen Waterfall */
.wb-font-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.wb-font-row {
  padding: 10px 12px; border-radius: var(--wb-r-md); background: var(--wb-surface);
  border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 4px;
}
.wb-font-size-tag { font-family: var(--wb-font-mono); font-size: 10.5px; color: var(--wb-muted); }
.wb-font-sample { color: var(--wb-fg); word-break: break-word; line-height: 1.35; }
.wb-glyph-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 4px;
}
.wb-glyph-cell {
  height: 38px; display: flex; align-items: center; justify-content: center;
  background: var(--wb-surface); border: 1px solid var(--wb-border); border-radius: var(--wb-r-sm);
  font-size: 18px; color: var(--wb-fg);
}
.wb-empty {
  flex: 1 1 auto; display: flex; align-items: center; justify-content: center;
  color: var(--wb-muted); font-size: 12.5px; padding: 24px; text-align: center;
}

/* Compact Single-Row Topbar */
html[data-wb-embed="aux"] #wb-topbar {
  height: 38px; min-height: 38px; padding: 0 12px; flex-wrap: nowrap;
}
.wb-top-hide-embed { display: none; }
html[data-wb-embed="aux"] .wb-filename { max-width: min(190px, 34vw); }

/* M5 SVG Artboard & Centered Floating HUD */
.wb-svg-viewport { background: var(--wb-bg); }
.wb-svg-viewport[data-backdrop] { background: var(--wb-bg); background-image: none; }
.wb-panzoom-viewport[data-fullscreen="1"] {
  position: fixed; inset: 0; z-index: 999; width: 100vw; height: 100vh;
}
.wb-svg-artboard {
  position: relative; display: block; border-radius: var(--wb-r-sm);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28), 0 0 0 1px var(--wb-border-strong);
  overflow: hidden;
}
.wb-svg-artboard[data-backdrop="checker"],
.wb-svg-artboard[data-backdrop="checker-light"] {
  background-color: #EDF2F7;
  background-size: 10px 10px;
  background-position: 0 0, 0 5px, 5px -5px, -5px 0;
  background-image:
    linear-gradient(45deg, #FFFFFF 25%, transparent 25%),
    linear-gradient(-45deg, #FFFFFF 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #FFFFFF 75%),
    linear-gradient(-45deg, transparent 75%, #FFFFFF 75%);
}
.wb-svg-artboard[data-backdrop="checker-dark"] {
  background-color: #14161E;
  background-size: 10px 10px;
  background-position: 0 0, 0 5px, 5px -5px, -5px 0;
  background-image:
    linear-gradient(45deg, #212531 25%, transparent 25%),
    linear-gradient(-45deg, #212531 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #212531 75%),
    linear-gradient(-45deg, transparent 75%, #212531 75%);
}
.wb-svg-artboard[data-backdrop="light"] { background: #F8FAFC; }
.wb-svg-artboard[data-backdrop="dark"] { background: #0B0D12; }
.wb-svg-artboard > svg { display: block; width: 100%; height: 100%; }

.wb-float-hud {
  position: absolute; left: 50%; bottom: calc(var(--ag-floating-composer-inset, 0px) + 14px);
  transform: translateX(-50%); z-index: 12;
  transition: bottom 200ms cubic-bezier(0.16, 1, 0.3, 1);
  display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; height: 32px;
  border-radius: 10px; background: rgba(20, 21, 26, 0.78);
  border: 1px solid rgba(255,255,255,0.08); backdrop-filter: blur(12px);
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.34); max-width: calc(100% - 24px); overflow: hidden; white-space: nowrap; flex-wrap: nowrap;
}
html[data-wb-theme="light"] .wb-float-hud { background: rgba(255, 255, 255, 0.88); box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14); }
.wb-hud-group { display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0; }
.wb-hud-dot {
  width: 14px; height: 14px; padding: 0; border-radius: 999px; border: 1px solid var(--wb-border-strong);
  cursor: pointer; background: #F8FAFC;
}
.wb-hud-dot[data-hud-bg="light"] { background: #FFFFFF; }
.wb-hud-dot[data-hud-bg="checker-light"],
.wb-hud-dot[data-hud-bg="checker"] {
  background-color: #CBD5E1;
  background-image: linear-gradient(45deg, #FFFFFF 50%, #CBD5E1 50%);
}
.wb-hud-dot[data-hud-bg="checker-dark"] {
  background-color: #1E2430;
  background-image: linear-gradient(45deg, #334155 50%, #1E2430 50%);
}
.wb-hud-dot[data-hud-bg="dark"] { background: #0B0D12; }
.wb-hud-dot[data-active="1"] { box-shadow: 0 0 0 2px var(--wb-accent); }
.wb-hud-btn {
  height: 21px; padding: 0 7px; border-radius: 999px; border: 1px solid var(--wb-border);
  background: var(--wb-panel); color: var(--wb-fg-sec); font-size: 11px; font-weight: 500;
  cursor: pointer; white-space: nowrap;
}
.wb-hud-btn:hover { background: var(--wb-elevated); color: var(--wb-fg); }
.wb-hud-btn[data-active="1"] { background: var(--wb-accent-soft); color: var(--wb-accent-ink); border-color: transparent; }
.wb-hud-meta {
  font-family: var(--wb-font-mono); font-size: 10.5px; color: var(--wb-muted);
  white-space: nowrap; padding: 0 4px;
}

/* M5 Editorial Markdown Stage */
.wb-md-shell { position: relative; flex: 1 1 auto; min-height: 0; display: flex; overflow: hidden; background: var(--wb-bg); }
.wb-md-shell[hidden] { display: none !important; }
.wb-md-scroll { flex: 1 1 auto; min-width: 0; overflow: auto; padding: 22px 24px 36px; }
.wb-md-canvas {
  max-width: 74ch; width: 100%; margin: 0 auto; display: flex; flex-direction: column; gap: 14px;
  transition: max-width 240ms cubic-bezier(0.16, 1, 0.3, 1); contain: layout style;
}
.wb-md-canvas[data-width="full"] { max-width: 100%; }
.wb-md-img { max-width: 100%; height: auto; display: block; margin: 8px 0; border-radius: var(--wb-r-md); border: 1px solid var(--wb-border); }
.wb-md-fm {
  border: 1px solid var(--wb-border); border-radius: var(--wb-r-md); background: var(--wb-surface);
  padding: 6px 10px; font-size: 11.5px;
}
.wb-md-fm-summary {
  appearance: none; border: 0; background: transparent; padding: 0; width: 100%; text-align: left; font: inherit;
  cursor: pointer; color: var(--wb-muted); font-family: var(--wb-font-mono); user-select: none;
}
.wb-md-fm-wrap {
  display: grid; grid-template-rows: 0fr; opacity: 0;
  transition: grid-template-rows 200ms ease-out, opacity 200ms ease-out;
}
.wb-md-fm[data-open="1"] .wb-md-fm-wrap { grid-template-rows: 1fr; opacity: 1; }
.wb-md-fm-inner { overflow: hidden; min-height: 0; }
.wb-md-fm-grid { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--wb-border); }
.wb-md-fm-row { display: flex; gap: 10px; }
.wb-md-fm-k { min-width: 96px; color: var(--wb-accent-ink); font-family: var(--wb-font-mono); }
.wb-md-fm-v { color: var(--wb-fg-sec); word-break: break-word; }
.wb-md-article { display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; line-height: 1.72; color: var(--wb-fg); }
.wb-md-h { margin: 14px 0 4px; font-weight: 700; line-height: 1.3; color: var(--wb-fg); letter-spacing: -0.01em; }
.wb-md-h1 { font-size: 22px; padding-bottom: 6px; border-bottom: 1px solid var(--wb-border); }
.wb-md-h2 { font-size: 18px; padding-bottom: 4px; border-bottom: 1px solid var(--wb-border); }
.wb-md-h3 { font-size: 15.5px; }
.wb-md-h4, .wb-md-h5, .wb-md-h6 { font-size: 13.5px; color: var(--wb-fg-sec); }
.wb-md-p { margin: 0; color: var(--wb-fg-sec); }
.wb-md-inline-code {
  font-family: var(--wb-font-mono); font-size: 0.88em; padding: 1px 5px; border-radius: var(--wb-r-sm);
  background: var(--wb-panel); border: 1px solid var(--wb-border); color: var(--wb-accent-ink);
}
.wb-md-link { color: var(--wb-accent-ink); text-decoration: underline; text-underline-offset: 2px; }
.wb-md-hr { border: 0; border-top: 1px solid var(--wb-border); margin: 8px 0; }
.wb-md-quote {
  margin: 4px 0; padding: 8px 14px; border-left: 3px solid var(--wb-accent);
  background: var(--wb-surface); border-radius: 0 var(--wb-r-md) var(--wb-r-md) 0;
}
.wb-md-alert {
  padding: 10px 14px; border-radius: var(--wb-r-md); border: 1px solid var(--wb-border-strong);
  border-left: 3px solid var(--wb-accent); background: var(--wb-surface);
}
.wb-md-alert[data-alert="tip"] { border-left-color: #22C55E; }
.wb-md-alert[data-alert="important"] { border-left-color: #A855F7; }
.wb-md-alert[data-alert="warning"] { border-left-color: #F59E0B; }
.wb-md-alert[data-alert="caution"] { border-left-color: #EF4444; }
.wb-md-alert-title { font-family: var(--wb-font-mono); font-size: 11px; font-weight: 700; margin-bottom: 4px; color: var(--wb-fg); }
.wb-md-list { margin: 2px 0; padding-left: 20px; display: flex; flex-direction: column; gap: 4px; color: var(--wb-fg-sec); }
.wb-md-task { list-style: none; display: flex; align-items: flex-start; gap: 7px; margin-left: -16px; }
@keyframes wb-cb-pop { 0% { transform: scale(0.8); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
.wb-md-checkbox {
  display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; margin-top: 4px;
  border-radius: 4px; border: 1.5px solid rgba(255,255,255,0.44); background: var(--wb-panel);
  font-size: 10px; font-weight: 700; flex-shrink: 0;
  transition: background-color 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
html[data-wb-theme="light"] .wb-md-checkbox { border-color: rgba(15,23,42,0.38); background: var(--wb-surface); }
.wb-md-checkbox[data-checked="1"] { background: #10B981; color: #FFFFFF; border-color: #10B981; animation: wb-cb-pop 160ms cubic-bezier(0.16, 1, 0.3, 1); }
.wb-md-code-wrap { border: 1px solid var(--wb-border); border-radius: var(--wb-r-md); overflow: hidden; background: var(--wb-surface); }
.wb-md-code-head {
  display: flex; align-items: center; justify-content: space-between; padding: 4px 10px;
  background: var(--wb-panel); border-bottom: 1px solid var(--wb-border);
}
.wb-md-code-lang { font-family: var(--wb-font-mono); font-size: 10.5px; color: var(--wb-muted); text-transform: uppercase; }
.wb-md-code-actions { display: inline-flex; gap: 4px; }
.wb-md-mini-btn { height: 20px; padding: 0 6px; font-size: 10.5px; }
.wb-md-code-pre { margin: 0; padding: 10px 12px; overflow: auto; font-family: var(--wb-font-mono); font-size: 12px; line-height: 1.55; white-space: pre; }
.wb-md-code-pre[data-wrap="1"] { white-space: pre-wrap; word-break: break-word; }
.wb-md-table-scroll { overflow-x: auto; border: 1px solid var(--wb-border); border-radius: var(--wb-r-md); }
.wb-md-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.wb-md-table th, .wb-md-table td {
  min-width: 72px; white-space: normal; word-break: normal; overflow-wrap: break-word;
  padding: 7px 10px; border-bottom: 1px solid var(--wb-border); border-right: 1px solid var(--wb-border);
}
.wb-md-table th { background: var(--wb-panel); font-weight: 600; color: var(--wb-fg); }
.wb-md-toc-btn { max-width: 190px; overflow: hidden; text-overflow: ellipsis; }
.wb-md-toc-pop {
  position: absolute; top: 8px; right: 14px; z-index: 40;
  width: min(276px, calc(100% - 28px)); max-height: min(62vh, 420px); overflow: auto;
  padding: 6px; border-radius: var(--wb-r-lg); background: var(--wb-surface);
  border: 1px solid var(--wb-border-strong); box-shadow: 0 14px 34px rgba(0,0,0,0.45);
  display: flex; flex-direction: column; gap: 2px;
  opacity: 0; visibility: hidden; pointer-events: none;
  transform: translate3d(0, -4px, 0) scale(0.97); transform-origin: top right; will-change: opacity, transform;
  transition: opacity 110ms cubic-bezier(0.4, 0, 1, 1), transform 110ms cubic-bezier(0.4, 0, 1, 1), visibility 0s linear 110ms;
}
.wb-md-toc-pop[data-open="1"] {
  opacity: 1; visibility: visible; pointer-events: auto;
  transform: translate3d(0, 0, 0) scale(1);
  transition: opacity 170ms cubic-bezier(0.16, 1, 0.3, 1), transform 170ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0s;
}
.wb-md-toc-item, .wb-md-mm-item {
  border: 0; background: transparent; color: var(--wb-muted); text-align: left; font-size: 11.5px;
  padding: 5px 8px; border-radius: var(--wb-r-sm); cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.wb-md-toc-item:hover, .wb-md-toc-item[data-active="1"], .wb-md-mm-item:hover, .wb-md-mm-item[data-active="1"] { background: var(--wb-accent-soft); color: var(--wb-accent-ink); }
.wb-md-toc-lv2 { padding-left: 16px; }
.wb-md-toc-lv3, .wb-md-toc-lv4 { padding-left: 26px; font-size: 11px; }
.wb-md-minimap {
  position: absolute; right: 14px; top: 50%; transform: translateY(-50%); z-index: 30;
  display: flex; flex-direction: column; align-items: flex-end; gap: 8px; padding: 10px 4px;
  opacity: 1; visibility: visible; pointer-events: auto;
  transition: opacity 140ms ease, visibility 0s linear 0s;
}
.wb-md-minimap[hidden] {
  display: flex; opacity: 0; visibility: hidden; pointer-events: none;
  transition: opacity 120ms ease, visibility 0s linear 120ms;
}
.wb-md-mm-tick {
  height: 2.5px; width: 16px; border: 0; padding: 0; border-radius: 2px;
  background: var(--wb-muted); opacity: 0.42; cursor: pointer;
  transition: width 140ms ease, opacity 140ms ease, background 140ms ease;
}
.wb-md-mm-tick.lv2 { width: 11px; }
.wb-md-mm-tick.lv3, .wb-md-mm-tick.lv4 { width: 8px; }
.wb-md-mm-tick[data-active="1"] { width: 22px; opacity: 1; background: var(--wb-accent); }
.wb-md-minimap-pop {
  position: absolute; right: 100%; top: 50%; margin-right: 8px;
  width: 248px; max-height: min(62vh, 380px); overflow: auto; padding: 6px;
  border-radius: var(--wb-r-lg); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);
  box-shadow: 0 14px 34px rgba(0,0,0,0.45); display: flex; flex-direction: column; gap: 2px;
  opacity: 0; visibility: hidden; pointer-events: none;
  transform: translate3d(8px, -50%, 0); will-change: opacity, transform;
  transition: opacity 120ms cubic-bezier(0.4, 0, 1, 1) 140ms, transform 120ms cubic-bezier(0.4, 0, 1, 1) 140ms, visibility 0s linear 260ms;
}
.wb-md-minimap:hover .wb-md-minimap-pop, .wb-md-minimap:focus-within .wb-md-minimap-pop {
  opacity: 1; visibility: visible; pointer-events: auto;
  transform: translate3d(0, -50%, 0);
  transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1) 150ms, transform 180ms cubic-bezier(0.16, 1, 0.3, 1) 150ms, visibility 0s linear 150ms;
}
@media (prefers-reduced-motion: reduce) {
  .wb-md-toc-pop, .wb-md-minimap, .wb-md-minimap-pop, .wb-md-canvas, .wb-md-fm-wrap, .wb-md-checkbox { transition: none !important; animation: none !important; }
}
.wb-md-src-wrap { flex: 1 1 auto; min-height: 0; display: flex; overflow: auto; background: var(--wb-bg); }
.wb-md-src-wrap[hidden] { display: none !important; }
.wb-md-src-gutter {
  flex: 0 0 44px; width: 44px; min-width: 44px; padding: 14px 10px 24px 8px; text-align: right;
  font-family: var(--wb-font-mono); font-size: 12px; line-height: 1.55; color: var(--wb-muted);
  white-space: pre; user-select: none; border-right: 1px solid var(--wb-border); background: var(--wb-surface);
}
.wb-md-src-wrap .wb-source-pane { flex: 1 1 auto; overflow: visible; padding: 14px 18px 24px; }
.wb-md-src-h { color: var(--wb-accent-ink); font-weight: 700; }
.wb-md-src-fence { color: #86EFAC; }
.wb-md-src-q { color: var(--wb-muted); font-style: italic; }
.wb-md-src-li { color: #FCD34D; }
html[data-wb-theme="light"] .wb-md-src-fence { color: #15803D; }
html[data-wb-theme="light"] .wb-md-src-li { color: #B45309; }

/* M5 Structured Data Stage */
.wb-data-wrap { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; background: var(--wb-bg); }
.wb-data-wrap[hidden] { display: none !important; }
.wb-data-filter { width: 152px; max-width: 26vw; height: 26px; border-radius: 6px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); }
.wb-data-warn { padding: 6px 10px; background: rgba(239, 68, 68, 0.14); color: #FCA5A5; font-size: 11.5px; border-bottom: 1px solid var(--wb-border); }
.wb-data-tree { flex: 1 1 auto; overflow: auto; padding: 10px 12px; font-family: var(--wb-font-mono); font-size: 12px; }
.wb-dt-row { display: flex; align-items: center; gap: 6px; min-height: 24px; padding: 1px 6px; border-radius: var(--wb-r-sm); }
.wb-dt-row:hover { background: var(--wb-accent-soft); }
.wb-dt-toggle { border: 0; background: transparent; color: var(--wb-muted); cursor: pointer; width: 16px; flex-shrink: 0; padding: 0; font-size: 11px; }
.wb-dt-leaf-dot { width: 16px; flex-shrink: 0; text-align: center; color: var(--wb-muted); }
.wb-dt-key { color: var(--wb-accent-ink); font-weight: 600; flex-shrink: 0; }
.wb-dt-badge { font-size: 10.5px; color: var(--wb-muted); flex-shrink: 0; }
.wb-dt-val { min-width: 0; word-break: break-word; }
.wb-dt-string { color: #86EFAC; }
.wb-dt-number { color: #93C5FD; }
.wb-dt-boolean { color: #FCD34D; }
.wb-dt-null { color: var(--wb-muted); font-style: italic; }
html[data-wb-theme="light"] .wb-dt-string { color: #15803D; }
html[data-wb-theme="light"] .wb-dt-number { color: #1D4ED8; }
html[data-wb-theme="light"] .wb-dt-boolean { color: #B45309; }
.wb-dt-copy {
  margin-left: auto; flex-shrink: 0; width: 22px; height: 22px; padding: 0; border: 0;
  border-radius: 5px; background: transparent; color: var(--wb-muted); cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  opacity: 0; pointer-events: none; transition: opacity 100ms ease, background 120ms ease, color 120ms ease;
}
.wb-dt-row:hover .wb-dt-copy,
.wb-dt-row:focus-within .wb-dt-copy,
.wb-dt-copy:focus-visible { opacity: 0.85; pointer-events: auto; }
.wb-dt-copy:hover { opacity: 1; background: rgba(255,255,255,0.08); color: var(--wb-fg); }
html[data-ag-theme-id="borealis"] {
  --wb-bg: var(--ag-borealis-canvas, #1a1a1d);
  --wb-surface: var(--ag-borealis-surface, #222328);
  --wb-panel: var(--ag-borealis-well, #17181c);
  --wb-elevated: var(--ag-borealis-surface-high, #2c2e36);
  --wb-fg: var(--ag-borealis-ink-1, #eef0f4);
  --wb-muted: var(--ag-borealis-ink-2, #a9b0bc);
  --wb-border: var(--ag-borealis-border-soft, rgba(255,255,255,0.08));
  --wb-border-strong: var(--ag-borealis-border-soft, rgba(255,255,255,0.12));
  --wb-font-sans: var(--ag-borealis-sans, "Google Sans Flex", sans-serif);
  --wb-font-mono: var(--ag-borealis-mono, "JetBrains Mono", ui-monospace, monospace);
}
html[data-ag-theme-id="borealis"][data-wb-theme="light"] {
  --wb-bg: var(--ag-borealis-canvas, #faf8f5);
  --wb-surface: var(--ag-borealis-surface, #ffffff);
  --wb-panel: var(--ag-borealis-well, #f1ede7);
  --wb-elevated: var(--ag-borealis-surface-high, #f7f4ef);
  --wb-fg: var(--ag-borealis-ink-1, #1e1d1b);
  --wb-muted: var(--ag-borealis-ink-2, #5f5b55);
  --wb-border: var(--ag-borealis-border-soft, rgba(30,29,27,0.08));
}
html[data-ag-theme-id="borealis"] .wb-float-hud {
  background: var(--wb-surface) !important;
  border: 0 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 999px !important;
  box-shadow: var(--ag-borealis-shadow-e2, 0 8px 24px rgba(0,0,0,0.28)) !important;
}
html[data-ag-theme-id="borealis"] :is(.wb-md-code-wrap,.wb-md-table-scroll,.wb-md-toc-pop,.wb-data-filter) {
  background: var(--wb-surface);
  border-color: var(--wb-border);
  border-radius: 14px;
}
html[data-ag-theme-id="borealis"] .wb-md-toc-pop { border: 0 !important; box-shadow: var(--ag-borealis-shadow-e3, 0 14px 34px rgba(0,0,0,0.34)); }
html[data-ag-theme-id="borealis"] .wb-md-code-head,
html[data-ag-theme-id="borealis"] .wb-md-table th { background: var(--wb-panel); border-color: var(--wb-border); }
html[data-ag-theme-id="borealis"] .wb-md-table th,
html[data-ag-theme-id="borealis"] .wb-md-table td { border-color: var(--wb-border); }
html[data-ag-theme-id="borealis"] ::-webkit-scrollbar { width: 5px; height: 5px; }
html[data-ag-theme-id="borealis"] ::-webkit-scrollbar-track { background: transparent; }
html[data-ag-theme-id="borealis"] ::-webkit-scrollbar-thumb { background: var(--ag-borealis-scroll-thumb, rgba(160,165,175,0.28)); border-radius: 999px; }
`;
