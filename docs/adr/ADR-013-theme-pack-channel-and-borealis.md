# ADR-013: Ch30 Theme Pack and Borealis

Status: Accepted

Date: 2026-12-16

## Decision

1. `Ch30 themePack` is an on-demand top-level channel with a `1,920 KiB` (`1,966,080 B`) expression budget.
2. `themeId: classic` is the default and compiles, injects, and retains zero theme-pack bytes.
3. Official `theme-borealis` lives in the dedicated repository `RMvdesi/prism-borealis-console` (`prism-dlc/`, GPL-3.0-only) and ships dynamically via an Ed25519 V2-signed DLC package (`sigVersion: 2` covering full canonical metadata + file hashes, self-describing `manifest.entry`, and `covers/borealis-{dark,light}.webp`). Its four maintainer-approved deterministic prebuilt engine bundles (`engines/borealis-orb-v7.bundle.js`, `engines/borealis-props-3d.bundle.js`, `engines/borealis-kit-status.bundle.js`, and `engines/borealis-fluid-stage.bundle.js`) bypass `minifySingleSource`, while the host repository keeps only the generic `src/runtime/theme-asset-bridge.js` and hand-written source modules strictly retain the `<= 800 lines / 40 KiB` cap.
4. External `kind: theme` DLCs provide declarative CSS and integrity-declared static files.
5. External themes cannot execute scripts, native binaries, or other executable pack content.
6. CSS and each declared file are checked before the channel injects a theme.
7. Relative CSS assets resolve through the theme asset bridge; fragment URLs such as `url(#shape)` remain CSS-local.
8. `__agPrismThemeAssetCall` serves verified `.webp`, `.png`, `.woff2`, and `.glsl` files.
9. Each asset RPC request is capped at 8 KiB and each returned file is capped at 8 MiB.
10. Asset requests require a tracked, trusted main-frame context and reject traversal, symlinks, and undeclared DLC files.
11. Channel teardown cancels deferred mounting, revokes object URLs, removes owned styles and markers, and clears globals.
12. The offline Workbench uses the same channel builder and a loopback-only static asset route.

## Consequences

- Theme code remains local to the renderer and local daemon; no public backend is introduced.
- Theme packs stay removable without changing the host application or protected user data.
- Ch30’s reserved byte budget remains independently visible in the channel registry.
