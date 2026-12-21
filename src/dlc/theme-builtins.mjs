export const BOREALIS_THEME_MANIFEST = Object.freeze({
  id: 'borealis',
  name: 'Borealis',
  kind: 'theme',
  builtin: true,
  installed: true,
  verified: true,
  enabled: true,
  capabilities: Object.freeze({
    palette: false,
    lightPreset: false,
    darkAura: false,
    accentTone: false,
    cornerStyle: false,
    logoInk: true,
    supportsWallpaper: false,
    supportsMascot: false,
  }),
});

export function cloneBorealisThemeManifest() {
  return { ...BOREALIS_THEME_MANIFEST, capabilities: { ...BOREALIS_THEME_MANIFEST.capabilities } };
}
