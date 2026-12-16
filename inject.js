// Inject Obsidian Prism into Antigravity windows over CDP (--watch for daemon hot-reload).
const fs = require('fs'), path = require('path');
const cdpMod = require('./cdp');
const ensurePartBind = (...a) => (typeof cdpMod.ensurePartitionsBinding === 'function' ? cdpMod.ensurePartitionsBinding(...a) : Promise.resolve(false));
const rmPartBind = (...a) => (typeof cdpMod.removePartitionsBinding === 'function' ? cdpMod.removePartitionsBinding(...a) : Promise.resolve());
const handlePartitionsBindingCall = (...a) => (typeof cdpMod.handlePartitionsBindingCall === 'function' ? cdpMod.handlePartitionsBindingCall(...a) : Promise.resolve(false));
const {
  PORT_FILE,
  PID_FILE,
  CONFIG_FILE,
  SETTING_BINDING,
  LEGACY_SETTING_BINDING,
  OMNI_BINDING,
  SIDEBAR_BINDING,
  INLINE_DIFF_BINDING,
  PARTITIONS_BINDING,
  validateConfigEntry,
  reconcileConfigAliases,
  isEligibleTarget,
  readConfig,
  writeConfig,
  readProjectPartitionsData,
  writeProjectPartitionsData,
  readPidFromLockFile,
  isExpectedDaemonProcess,
  readPort,
  listPages,
  CdpSession,
  buildInjectExpression,
  buildConfigRefreshExpression,
  buildOmniClientExpression,
  buildSidebarStudioExpression,
  shouldEnableHostI18n,
  buildHostI18nExpression,
  HOST_I18N_REMOVE_EXPRESSION,
  ISOLATED_HOST_I18N_PAUSE_EXPRESSION,
  ISOLATED_HOST_I18N_RESUME_EXPRESSION,
  shouldEnableThought,
  buildThoughtExpression,
  THOUGHT_REMOVE_EXPRESSION,
  buildInlineDiffInjectExpression,
  INLINE_DIFF_REMOVE_EXPRESSION,
  shouldEnablePeriodicPicker,
  buildPeriodicPickerExpression,
  PERIODIC_PICKER_REMOVE_EXPRESSION,
  buildSettingsChannelExpression,
  shouldEnableMascot,
  buildMascotChannelExpression,
  MASCOT_REMOVE_EXPRESSION,
} = cdpMod;

const FALLBACK_THOUGHT_REMOVE_EXPRESSION =
  "(() => { try { window.__agPrismThought?.destroy?.(); } catch {} try { document.querySelectorAll('[data-testid=\"prism-thought-ai-config\"],[data-testid=\"prism-thought-general-config\"]').forEach((n) => n.remove()); } catch {} try { delete window.__agPrismThought; } catch {} try { delete globalThis.__agPrismThought; } catch {} try { delete window.__agPrismThoughtSettingsUi; } catch {} try { delete globalThis.__agPrismThoughtSettingsUi; } catch {} return { ok: true, status: 'off' }; })()";
const FALLBACK_INLINE_DIFF_REMOVE_EXPRESSION =
  "(() => { try { window.__agPrismInlineDiff?.destroy?.(); } catch {} try { document.getElementById('ag-prism-inline-diff-css')?.remove(); } catch {} try { document.querySelectorAll('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu').forEach((n) => n.remove()); } catch {} try { delete window.__agPrismInlineDiff; } catch {} try { delete globalThis.__agPrismInlineDiff; } catch {} try { delete window.__agPrismInlineDiffFactory; } catch {} try { delete globalThis.__agPrismInlineDiffFactory; } catch {} try { delete window.__agPrismInlineDiffResolve; } catch {} return { ok: true, status: 'off' }; })()";
const INLINE_DIFF_MAX_PAYLOAD_BYTES = 16384;
const INLINE_DIFF_MAX_URI_LENGTH = 2048;

// 全部运行期下沉通道（Ch13~Ch16）与清理句柄均直接从 cdp.CHANNEL_REGISTRY 唯一真相源派生
function getRuntimeRegistryChannels(mod) {
  return Array.isArray(mod?.CHANNEL_REGISTRY)
    ? mod.CHANNEL_REGISTRY.filter((ch) => ch && (ch.tier === 'runtime' || ch.id === 'projectPartitions' || ch.id === 'visualAccents'))
    : [];
}
function buildRuntimeChannelBundleMap(mod, cfg, cacheOpts = null) {
  return getRuntimeRegistryChannels(mod).map((ch) => {
    const f = ch.fields || {};
    const enabled = typeof ch.shouldEnable === 'function' ? Boolean(ch.shouldEnable(cfg)) : false;
    const expr = enabled && typeof ch.build === 'function' ? (cacheOpts ? ch.build(cfg, cacheOpts) : ch.build(cfg)) : '';
    const mountGlobal = typeof ch.mountGlobal === 'string' ? ch.mountGlobal : '';
    return { id: ch.id, scriptKey: f.scriptField, mountedKey: f.mountedField, mountGlobal, enabled, expr: expr || '', removeExpr: ch.teardown || '' };
  });
}
function buildChannelProbeCheck(id, mg) {
  const c = [];
  if (mg && /^[A-Za-z_$][\w$]*$/.test(mg)) c.push(`w.${mg}||g.${mg}`);
  if (id === 'visualAccents') c.push('w.__agPrismVisualAccentsPending||g.__agPrismVisualAccentsPending||d?.getElementById?.("ag-prism-visual-accents-css")');
  else if (id === 'projectPartitions') c.push('d?.getElementById?.("ag-prism-project-partitions-css")||d?.getElementById?.("ag-prism-partitions-css")');
  else if (id === 'periodicPicker') c.push('w.__agPrismPeriodicStub||g.__agPrismPeriodicStub');
  return c.length ? `Boolean(${c.join('||')})` : 'true';
}
async function evalBatchProbe(session, checks) {
  if (!checks.length) return null;
  const b = checks.map(([i, m]) => `${serializeJsonForEval(i)}:${buildChannelProbeCheck(i, m)}`).join(',');
  const p = await session.evaluate(`(()=>{const w=typeof window!=="undefined"?window:{},g=typeof globalThis!=="undefined"?globalThis:{},d=typeof document!=="undefined"?document:null;return{__probe:true,active:{${b}}};})()`).catch(() => null);
  return p && p.__probe === true && p.active && typeof p.active === 'object' ? p.active : null;
}
async function applyRuntimeChannelsOnce(session, mod, cfg, cacheOpts = null, extraChecks = null) {
  const disabled = [];
  for (const item of buildRuntimeChannelBundleMap(mod, cfg, cacheOpts)) {
    if (item.expr) await session.evaluate(item.expr).catch(() => {});
    else if (!item.enabled && item.removeExpr) disabled.push(item);
  }
  const checks = disabled.map((it) => [it.id, it.mountGlobal]);
  if (Array.isArray(extraChecks)) for (const x of extraChecks) checks.push(x);
  const active = await evalBatchProbe(session, checks);
  for (const item of disabled) if (!active || active[item.id] === true) await session.evaluate(item.removeExpr).catch(() => {});
  return active;
}
async function probeEntryDisabledChannels(entry, items, extras) {
  const g = entry.docGen || 0;
  if (!Number.isInteger(entry.probedDocGen) || entry.probedDocGen === g) return null;
  const checks = [];
  for (const it of items) if (!it.enabled && !entry[it.scriptKey] && !entry[it.mountedKey]) checks.push([it.id, it.mountGlobal]);
  for (const [id, mg, had] of extras) if (!had) checks.push([id, mg]);
  if (!checks.length) { entry.probedDocGen = g; return null; }
  const active = await evalBatchProbe(entry.session, checks);
  if (active) entry.probedDocGen = g;
  return { ok: Boolean(active), active: active || {} };
}
async function evalOptionalOnEntry(entry, enabled, expr, removeExpr, scriptKey, mountedKey, forceRemove = false) {
  if (expr && enabled) {
    const r = await entry.session.evaluate(expr).catch(() => null);
    if (r && r.ok) entry[mountedKey] = true;
    return r;
  }
  if (!enabled && (entry[scriptKey] || entry[mountedKey] || forceRemove)) {
    const rm = removeExpr ? await entry.session.evaluate(removeExpr).catch(() => null) : { ok: true };
    if (rm) entry[mountedKey] = false;
  }
  return null;
}
async function evalRuntimeChannelsOnEntry(entry, items, probe = null) {
  for (const item of items) {
    if (item.expr && item.enabled) {
      const res = await entry.session.evaluate(item.expr).catch(() => null);
      if (res && res.ok) entry[item.mountedKey] = !res.skippedByLiveCfg;
    } else if (!item.enabled && (entry[item.scriptKey] || entry[item.mountedKey] || (probe && (!probe.ok || probe.active[item.id] === true)))) {
      const rm = item.removeExpr ? await entry.session.evaluate(item.removeExpr).catch(() => null) : { ok: true };
      if (rm) entry[item.mountedKey] = false;
    }
  }
}
async function syncEntryNewDocScript(entry, prop, source) {
  if (entry[prop]) {
    const rmOk = await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry[prop] }).then(() => true, () => false);
    if (!rmOk && !source) return entry[prop];
    if (rmOk) entry[prop] = null;
  }
  if (!source) return null;
  const add = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source }).catch(() => null);
  if (add && add.identifier) entry[prop] = add.identifier;
  return entry[prop];
}
async function syncRuntimeChannelScriptsOnEntry(entry, items) {
  for (const item of items) {
    await syncEntryNewDocScript(entry, item.scriptKey, item.expr && item.enabled ? item.expr : '');
  }
}
async function clearAllEntryScripts(entry, mod = cdpMod) {
  const regKeys = Array.isArray(mod?.CHANNEL_REGISTRY)
    ? mod.CHANNEL_REGISTRY.map((c) => c?.fields?.scriptField).filter(Boolean)
    : ['omniScriptId', 'sidebarScriptId', 'hostI18nScriptId', 'thoughtScriptId', 'inlineDiffScriptId', 'periodicPickerScriptId', 'mascotScriptId'];
  for (const key of ['scriptId', ...regKeys]) {
    if (entry[key]) {
      await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry[key] }).catch(() => {});
      entry[key] = null;
    }
  }
  entry.hostI18nMounted = false;
  for (const ch of getRuntimeRegistryChannels(mod)) {
    if (ch.fields?.mountedField) entry[ch.fields.mountedField] = false;
  }
}

function isThoughtEnabledForConfig(cfg, checker = shouldEnableThought) {
  try {
    if (typeof checker === 'function') return Boolean(checker(cfg));
    const m = typeof cfg?.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : 'off';
    return Boolean(m && m !== 'off');
  } catch { return false; }
}
const WATCH = process.argv.includes('--watch'), LOG_FILE = path.join(__dirname, 'watch.log'), NO_REPO_CACHE = !!process?.env?.NODE_TEST_CONTEXT || !!fs?.existsSync?.(path.join(__dirname, '.git')), PERIODIC_PICKER_CACHE_OPTS = Object.freeze(NO_REPO_CACHE ? { noDiskCache: true } : { cachePath: path.join(__dirname, '.bundle-cache.json') });

const SECRET_TOKEN_RE =
  /(sk-[A-Za-z0-9_\-]{6,}|AIza[A-Za-z0-9_\-]{12,}|xai-[A-Za-z0-9_\-]{8,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|Bearer\s+[A-Za-z0-9._\-]{8,})/gi;
const URL_SECRET_QUERY_RE = /([?&](?:token|auth|signature|key|secret)=)[^&\s#"']+/gi;

function sanitizeSecretText(t) {
  let o = String(t || '').replace(/https?:\/\/[^/\s:@]+:[^/\s@]+@/gi, 'https://***@').replace(URL_SECRET_QUERY_RE, '$1<REDACTED>').replace(SECRET_TOKEN_RE, '***REDACTED***');
  const h = String(process.env?.USERPROFILE || process.env?.HOME || '').replace(/[\\/]+$/, '');
  if (h.length > 3) o = o.replace(new RegExp([...new Set([h.replace(/\//g, '\\'), h.replace(/\\/g, '/')])].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), process.platform === 'win32' ? 'gi' : 'g'), '<USER_HOME>');
  return o;
}
function log(...a) {
  const l = sanitizeSecretText(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  console.log(l);
  if (WATCH) try { fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${l}\n`, { encoding: 'utf8', mode: 0o600 }); } catch {}
}

const shortTitle = (p) => { const t = sanitizeSecretText(p.title || p.url || ''); return t.length > 60 ? t.slice(0, 57) + '...' : t; };
const serializeJsonForEval = (v) => String(JSON.stringify(v === undefined ? null : v)).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
// 大载荷（>4 KiB）改走 V8 C++ JSON.parse 快速路径，避免渲染器主线程编译巨型对象字面量
const formatJsonArgForEval = (v) => {
  const safeJson = serializeJsonForEval(v);
  return safeJson.length > 4096 ? `JSON.parse(${serializeJsonForEval(safeJson)})` : safeJson;
};

function updateConfigBatch(entriesObj) {
  if (!entriesObj || typeof entriesObj !== 'object' || Array.isArray(entriesObj)) return false;
  const patch = {};
  let count = 0;
  for (const [k, v] of Object.entries(entriesObj)) {
    if (validateConfigEntry(k, v)) {
      patch[k] = v;
      count += 1;
    }
  }
  if (count === 0) return false;
  const reconciledPatch = typeof reconcileConfigAliases === 'function' ? reconcileConfigAliases(patch) : patch;
  const current = readConfig();
  if (Object.prototype.hasOwnProperty.call(reconciledPatch, 'compatSeeded') && reconciledPatch.compatSeeded === true && current?.compatSeeded !== false) {
    return true;
  }
  const next = { ...current, ...reconciledPatch };
  writeConfig(next);
  return true;
}

function updateConfigSetting(key, value) {
  return updateConfigBatch({ [key]: value });
}

const isLegacyHostI18nOff = (cfg) => cfg?.hostLocalization === 'off' && cfg?.compatSeeded !== true;

async function syncIsolatedHostI18nOnEntry(entry, shouldPause) {
  if (!entry || !entry.session || entry.session.closed) return { pausedAny: false, newlyPaused: false };
  if (!(entry.contextFrames instanceof Map) || !entry.mainFrameId) return { pausedAny: false, newlyPaused: false };
  const expr = shouldPause ? ISOLATED_HOST_I18N_PAUSE_EXPRESSION : ISOLATED_HOST_I18N_RESUME_EXPRESSION;
  if (!expr) return { pausedAny: false, newlyPaused: false };
  if (!shouldPause && !entry.isolatedHostI18nPaused) return { pausedAny: false, newlyPaused: false };
  let pausedAny = false;
  let newlyPaused = false;
  for (const [ctxId, meta] of entry.contextFrames.entries()) {
    if (!meta || meta.frameId !== entry.mainFrameId || meta.isDefault === true || meta.type !== 'isolated') continue;
    const res = await entry.session
      .send('Runtime.evaluate', { contextId: ctxId, expression: expr, returnByValue: true })
      .catch(() => null);
    const val = res && res.result ? res.result.value : null;
    if (shouldPause && val && val.ok && val.paused) {
      pausedAny = true;
      if (!val.alreadyPaused) newlyPaused = true;
    }
  }
  if (shouldPause) {
    if (pausedAny) entry.isolatedHostI18nPaused = true;
  } else {
    entry.isolatedHostI18nPaused = false;
  }
  return { pausedAny, newlyPaused };
}

function createFastConfigRefreshBroadcaster({
  attached,
  readConfig: readCfg = readConfig,
  buildInjectExpression: buildInj = buildInjectExpression,
  buildConfigRefreshExpression: buildRefresh = buildConfigRefreshExpression,
  buildOmniClientExpression: buildOmni = buildOmniClientExpression,
  buildSidebarStudioExpression: buildSidebar = buildSidebarStudioExpression,
  shouldEnableHostI18n: shouldHostI18n = shouldEnableHostI18n,
  buildHostI18nExpression: buildHostI18n = buildHostI18nExpression,
  hostI18nRemoveExpression = HOST_I18N_REMOVE_EXPRESSION,
  getThoughtHooks = () => ({
    shouldEnable: shouldEnableThought,
    buildExpression: buildThoughtExpression,
    removeExpression: THOUGHT_REMOVE_EXPRESSION || FALLBACK_THOUGHT_REMOVE_EXPRESSION,
  }),
  getInlineDiffHooks = () => ({
    buildExpression: buildInlineDiffInjectExpression,
    removeExpression: INLINE_DIFF_REMOVE_EXPRESSION || FALLBACK_INLINE_DIFF_REMOVE_EXPRESSION,
  }),
  shouldEnablePeriodicPicker: shouldPeriodicPicker = shouldEnablePeriodicPicker,
  buildPeriodicPickerExpression: buildPeriodicPicker = (cfg) =>
    buildPeriodicPickerExpression(cfg, PERIODIC_PICKER_CACHE_OPTS),
  periodicPickerRemoveExpression = PERIODIC_PICKER_REMOVE_EXPRESSION,
  shouldEnableMascot: shouldMascot = undefined,
  buildMascotChannelExpression: buildMascot = undefined,
  mascotRemoveExpression = MASCOT_REMOVE_EXPRESSION,
  getOmniServerInfo = () => null,
  getSidebarServiceReady = () => false,
  sidebarBinding = SIDEBAR_BINDING,
  ensureSidebarBinding = async () => false,
  partitionsBinding = PARTITIONS_BINDING,
  ensurePartitionsBinding = async () => false,
  getRuntimeChannelCdp = undefined,
  onExpressionsUpdated = null,
} = {}) {
  const useDefaultMascot = buildInj === buildInjectExpression && shouldMascot === undefined && buildMascot === undefined;
  const resolveRuntimeCdp = typeof getRuntimeChannelCdp === 'function' ? getRuntimeChannelCdp : (buildInj === buildInjectExpression ? () => cdpMod : null);
  const resolveShouldMascot =
    typeof shouldMascot === 'function'
      ? shouldMascot
      : useDefaultMascot || typeof buildMascot === 'function'
        ? shouldEnableMascot
        : null;
  const resolveBuildMascot =
    typeof buildMascot === 'function'
      ? buildMascot
      : useDefaultMascot || typeof shouldMascot === 'function'
        ? (cfg) => buildMascotChannelExpression(cfg, PERIODIC_PICKER_CACHE_OPTS)
        : null;
  return async function broadcastFastConfigRefresh() {
    const perEntryAck = new Map();
    for (const entry of attached.values()) {
      if (!entry || entry.session.closed) continue;
      const ack = Number.isSafeInteger(entry.pendingAckEpoch) && entry.pendingAckEpoch > 0 ? entry.pendingAckEpoch : 0;
      entry.pendingAckEpoch = 0;
      perEntryAck.set(entry, ack);
    }
    const cfgNow = typeof readCfg === 'function' ? readCfg() : {};
    const omniEnabled = cfgNow?.omniModule !== 'off';
    const sidebarEnabled = cfgNow?.sidebarStudio === 'on';
    const expr = buildInj();
    const omniExpr =
      omniEnabled && typeof buildOmni === 'function'
        ? buildOmni(getOmniServerInfo())
        : '';
    const sidebarExpr =
      sidebarEnabled && typeof buildSidebar === 'function'
        ? buildSidebar({ binding: sidebarBinding, serviceReady: Boolean(getSidebarServiceReady()) })
        : '';
    const hostI18nEnabled = typeof shouldHostI18n === 'function' ? shouldHostI18n(cfgNow) : false;
    const hostI18nExpr =
      hostI18nEnabled && typeof buildHostI18n === 'function'
        ? buildHostI18n(cfgNow)
        : '';
    const thoughtHooks = getThoughtHooks() || {};
    const thoughtEnabled = isThoughtEnabledForConfig(cfgNow, thoughtHooks.shouldEnable);
    const thoughtExpr =
      thoughtEnabled && typeof thoughtHooks.buildExpression === 'function'
        ? thoughtHooks.buildExpression(cfgNow)
        : '';
    const thoughtRemoveExpr = thoughtHooks.removeExpression || FALLBACK_THOUGHT_REMOVE_EXPRESSION;
    const inlineDiffHooks = getInlineDiffHooks() || {};
    const inlineDiffExpr =
      typeof inlineDiffHooks.buildExpression === 'function'
        ? inlineDiffHooks.buildExpression(cfgNow)
        : '';
    const inlineDiffHashMatch = inlineDiffExpr ? /const targetHash = "([^"]+)"/.exec(inlineDiffExpr) : null;
    const inlineDiffHash = inlineDiffHashMatch ? inlineDiffHashMatch[1] : inlineDiffExpr;
    const inlineDiffRemoveExpr = inlineDiffHooks.removeExpression || FALLBACK_INLINE_DIFF_REMOVE_EXPRESSION;
    const periodicPickerEnabled = typeof shouldPeriodicPicker === 'function' ? shouldPeriodicPicker(cfgNow) : false;
    const periodicPickerExpr =
      periodicPickerEnabled && typeof buildPeriodicPicker === 'function'
        ? buildPeriodicPicker(cfgNow)
        : '';
    const mascotEnabled = typeof resolveShouldMascot === 'function' ? Boolean(resolveShouldMascot(cfgNow)) : false;
    const mascotExpr =
      mascotEnabled && typeof resolveBuildMascot === 'function'
        ? resolveBuildMascot(cfgNow)
        : '';
    const rtCdp = typeof resolveRuntimeCdp === 'function' ? resolveRuntimeCdp() : null;
    const runtimeChannelItems = rtCdp ? buildRuntimeChannelBundleMap(rtCdp, cfgNow, PERIODIC_PICKER_CACHE_OPTS) : [];
    if (typeof onExpressionsUpdated === 'function') {
      onExpressionsUpdated({ expr, omniExpr, sidebarExpr, hostI18nExpr, thoughtExpr, inlineDiffExpr, periodicPickerExpr, mascotExpr });
    }
    const canFastRefresh = typeof buildRefresh === 'function';
    const baseRefreshExpr = canFastRefresh ? buildRefresh() : null;
    for (const entry of attached.values()) {
      if (!entry || entry.session.closed) continue;
      try {
        await ensureSidebarBinding(entry.session, entry, cfgNow);
        await ensurePartitionsBinding(entry.session, entry, cfgNow);
        const hostI18nOffNow = isLegacyHostI18nOff(cfgNow);
        const isoPauseRes = hostI18nOffNow ? await syncIsolatedHostI18nOnEntry(entry, true) : null;
        const entryAck = perEntryAck.get(entry) || 0;
        const refreshExpr =
          canFastRefresh && entryAck > 0
            ? buildRefresh(null, { __ackEpoch: entryAck })
            : baseRefreshExpr;
        let fast = null;
        if (refreshExpr) {
          fast = await entry.session.evaluate(refreshExpr).catch(() => null);
          const isRef = Boolean(fast && fast.refreshed);
          if (isRef) {
            if (!fast.skippedStale) {
              if (omniEnabled && omniExpr) await entry.session.evaluate(omniExpr).catch(() => {});
              if (sidebarEnabled && sidebarExpr) await entry.session.evaluate(sidebarExpr).catch(() => {});
              const hiRes = await evalOptionalOnEntry(entry, hostI18nEnabled, hostI18nExpr, hostI18nRemoveExpression, 'hostI18nScriptId', 'hostI18nMounted');
              if (hostI18nOffNow && isoPauseRes && isoPauseRes.newlyPaused && (!hiRes || hiRes.reused)) {
                await entry.session.evaluate("(() => { try { window.__agPrismHostI18n?.setMode?.('off', true); (window.__agPrism || window.__agClaudeStyle)?.sync?.(); } catch {} return true; })()").catch(() => {});
              } else if (!hostI18nOffNow && entry.isolatedHostI18nPaused) {
                await syncIsolatedHostI18nOnEntry(entry, false);
              }
            }
          } else {
            const reRes = await entry.session.evaluate(expr).catch(() => null);
            entry.sidebarHostVerified = Boolean(reRes && reRes.status === 'ok');
            if (reRes && reRes.status === 'skipped-non-host') {
              if (entry.sidebarBindingAdded && sidebarBinding) {
                await entry.session.send('Runtime.removeBinding', { name: sidebarBinding }).catch(() => {});
                entry.sidebarBindingAdded = false;
              }
              if (INLINE_DIFF_BINDING) {
                await entry.session.send('Runtime.removeBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
                entry.inlineDiffBindingAdded = false;
              }
              await rmPartBind(entry.session, entry, partitionsBinding);
              entry.inlineDiffMounted = false;
              entry.inlineDiffSkipped = true;
              continue;
            }
            await ensurePartitionsBinding(entry.session, entry, cfgNow);
            if (omniEnabled && omniExpr) await entry.session.evaluate(omniExpr).catch(() => {});
            if (sidebarEnabled && sidebarExpr) await entry.session.evaluate(sidebarExpr).catch(() => {});
            await evalOptionalOnEntry(entry, hostI18nEnabled, hostI18nExpr, hostI18nRemoveExpression, 'hostI18nScriptId', 'hostI18nMounted');
            if (!hostI18nOffNow && entry.isolatedHostI18nPaused) await syncIsolatedHostI18nOnEntry(entry, false);
          }
          if (!isRef || !fast.skippedStale) {
            await evalOptionalOnEntry(entry, thoughtEnabled, thoughtExpr, thoughtRemoveExpr, 'thoughtScriptId', 'thoughtMounted');
            if (inlineDiffExpr) {
              if (!isRef || (!entry.inlineDiffSkipped && (!entry.inlineDiffMounted || !entry.inlineDiffScriptId || entry.lastInlineDiffHash !== inlineDiffHash))) {
                const idRes = await entry.session.evaluate(inlineDiffExpr).catch(() => null);
                const idSkipped = Boolean(idRes && typeof idRes.status === 'string' && idRes.status.startsWith('skipped-'));
                if (idRes && idRes.ok) {
                  entry.inlineDiffMounted = true;
                  entry.inlineDiffSkipped = false;
                  entry.lastInlineDiffHash = inlineDiffHash;
                } else if (idSkipped) {
                  entry.inlineDiffMounted = false;
                  entry.inlineDiffSkipped = true;
                  entry.lastInlineDiffHash = inlineDiffHash;
                  if (idRes.status === 'skipped-non-host' && INLINE_DIFF_BINDING) {
                    await entry.session.send('Runtime.removeBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
                    entry.inlineDiffBindingAdded = false;
                  }
                }
              }
            } else if (entry.inlineDiffScriptId || entry.inlineDiffMounted) {
              if (inlineDiffRemoveExpr) await entry.session.evaluate(inlineDiffRemoveExpr).catch(() => {});
              entry.inlineDiffMounted = false;
              entry.inlineDiffSkipped = false;
              entry.lastInlineDiffHash = '';
            }
            const rtProbe = await probeEntryDisabledChannels(entry, runtimeChannelItems, [['periodicPicker', '__agPrismPeriodicPicker', periodicPickerEnabled || entry.periodicPickerScriptId || entry.periodicPickerMounted], ['mascot', '__agDualMascotRig', mascotEnabled || entry.mascotScriptId || entry.mascotMounted]]);
            await evalOptionalOnEntry(entry, periodicPickerEnabled, periodicPickerExpr, periodicPickerRemoveExpression, 'periodicPickerScriptId', 'periodicPickerMounted', !periodicPickerEnabled && Boolean(rtProbe && (!rtProbe.ok || rtProbe.active.periodicPicker)));
            await evalOptionalOnEntry(entry, mascotEnabled, mascotExpr, mascotRemoveExpression, 'mascotScriptId', 'mascotMounted', !mascotEnabled && Boolean(rtProbe && (!rtProbe.ok || rtProbe.active.mascot)));
            if (runtimeChannelItems.length) await evalRuntimeChannelsOnEntry(entry, runtimeChannelItems, rtProbe);
          }
        }
        if (!(fast && fast.refreshed && fast.skippedStale)) {
          for (const [k, s] of [
            ['scriptId', expr], ['omniScriptId', omniEnabled && omniExpr ? omniExpr : ''],
            ['sidebarScriptId', sidebarEnabled && sidebarExpr ? sidebarExpr : ''], ['hostI18nScriptId', hostI18nExpr && hostI18nEnabled ? hostI18nExpr : ''],
            ['thoughtScriptId', thoughtExpr && thoughtEnabled ? thoughtExpr : ''],
            ['periodicPickerScriptId', periodicPickerExpr && periodicPickerEnabled ? periodicPickerExpr : ''],
            ['mascotScriptId', mascotExpr && mascotEnabled ? mascotExpr : ''],
          ]) await syncEntryNewDocScript(entry, k, s);
          if (await syncEntryNewDocScript(entry, 'inlineDiffScriptId', inlineDiffExpr || '')) entry.lastInlineDiffHash = inlineDiffHash;
          if (runtimeChannelItems.length) await syncRuntimeChannelScriptsOnEntry(entry, runtimeChannelItems);
        }
      } catch {}
    }
  };
}

async function injectOnce() {
  const port = readPort();
  if (!port) {
    throw new Error(`未找到调试端口文件，Antigravity 可能未运行: ${PORT_FILE}`);
  }
  let pages;
  try {
    pages = await listPages(port);
  } catch {
    throw new Error(`端口 ${port} 无响应：请确认 Antigravity 正在运行`);
  }
  const targets = pages.filter(isEligibleTarget);
  if (targets.length === 0) throw new Error('未找到 Antigravity 窗口页面');

  log(`[+] 调试端口 ${port}，发现 ${targets.length} 个窗口`);
  const cfgNow = typeof readConfig === 'function' ? readConfig() : {};
  const omniEnabled = cfgNow?.omniModule !== 'off';
  const sidebarEnabled = cfgNow?.sidebarStudio === 'on';
  const expr = buildInjectExpression();
  const omniExpr = omniEnabled && typeof buildOmniClientExpression === 'function' ? buildOmniClientExpression(null) : '';
  const sidebarExpr =
    sidebarEnabled && typeof buildSidebarStudioExpression === 'function'
      ? buildSidebarStudioExpression({ binding: SIDEBAR_BINDING })
      : '';
  const hostI18nExpr =
    typeof buildHostI18nExpression === 'function'
      ? buildHostI18nExpression()
      : '';
  const thoughtExpr =
    isThoughtEnabledForConfig(cfgNow) && typeof buildThoughtExpression === 'function'
      ? buildThoughtExpression(cfgNow)
      : '';
  const inlineDiffExpr =
    typeof buildInlineDiffInjectExpression === 'function'
      ? buildInlineDiffInjectExpression(cfgNow)
      : '';
  const periodicPickerEnabled =
    typeof shouldEnablePeriodicPicker === 'function' ? shouldEnablePeriodicPicker(cfgNow) : true;
  const periodicPickerExpr =
    periodicPickerEnabled && typeof buildPeriodicPickerExpression === 'function'
      ? buildPeriodicPickerExpression(cfgNow, PERIODIC_PICKER_CACHE_OPTS)
      : '';
  const settingsExpr =
    typeof buildSettingsChannelExpression === 'function'
      ? buildSettingsChannelExpression(cfgNow, PERIODIC_PICKER_CACHE_OPTS)
      : '';
  const mascotEnabled =
    typeof shouldEnableMascot === 'function' ? shouldEnableMascot(cfgNow) : cfgNow?.mascot !== 'off';
  const mascotExpr =
    mascotEnabled && typeof buildMascotChannelExpression === 'function'
      ? buildMascotChannelExpression(cfgNow, PERIODIC_PICKER_CACHE_OPTS)
      : '';
  for (const page of targets) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl);
      const res = await session.evaluate(expr);
      const extraChecks = [];
      if (!mascotExpr && !mascotEnabled && MASCOT_REMOVE_EXPRESSION) extraChecks.push(['mascot', '__agDualMascotRig']);
      if (!periodicPickerExpr && !periodicPickerEnabled && PERIODIC_PICKER_REMOVE_EXPRESSION) extraChecks.push(['periodicPicker', '__agPrismPeriodicPicker']);
      const probedActive = await applyRuntimeChannelsOnce(session, cdpMod, cfgNow, PERIODIC_PICKER_CACHE_OPTS, extraChecks);
      if (settingsExpr) {
        await session.evaluate(settingsExpr).catch(() => {});
      }
      if (mascotExpr) {
        await session.evaluate(mascotExpr).catch(() => {});
      } else if (!mascotEnabled && MASCOT_REMOVE_EXPRESSION && (!probedActive || probedActive.mascot)) {
        await session.evaluate(MASCOT_REMOVE_EXPRESSION).catch(() => {});
      }
      if (omniExpr) {
        await session.evaluate(omniExpr).catch(() => {});
      }
      if (sidebarExpr) {
        await session.evaluate(sidebarExpr).catch(() => {});
      }
      if (hostI18nExpr) {
        await session.evaluate(hostI18nExpr).catch(() => {});
      } else if (HOST_I18N_REMOVE_EXPRESSION) {
        await session.evaluate(HOST_I18N_REMOVE_EXPRESSION).catch(() => {});
      }
      if (thoughtExpr) {
        await session.evaluate(thoughtExpr).catch(() => {});
      } else if (THOUGHT_REMOVE_EXPRESSION) {
        await session.evaluate(THOUGHT_REMOVE_EXPRESSION).catch(() => {});
      }
      if (inlineDiffExpr) {
        await session.evaluate(inlineDiffExpr).catch(() => {});
      }
      if (periodicPickerExpr) {
        await session.evaluate(periodicPickerExpr).catch(() => {});
      } else if (!periodicPickerEnabled && PERIODIC_PICKER_REMOVE_EXPRESSION && (!probedActive || probedActive.periodicPicker)) {
        await session.evaluate(PERIODIC_PICKER_REMOVE_EXPRESSION).catch(() => {});
      }
      log(`[✓] ${shortTitle(page)} (obsidian-prism ${res.version} · 状态: ${res.status})`);
    } catch (err) {
      log(`[!] 跳过异常窗口 ${shortTitle(page)}: ${err.message}`);
    } finally {
      if (session) session.close();
    }
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock() {
  try {
    const pid =
      typeof readPidFromLockFile === 'function'
        ? readPidFromLockFile(PID_FILE)
        : parseInt(fs.readFileSync(PID_FILE, 'utf8'), 10);
    if (pid && pid !== process.pid && isAlive(pid)) {
      const isDaemon = typeof isExpectedDaemonProcess === 'function' ? isExpectedDaemonProcess(pid) : true;
      if (isDaemon) {
        console.error(`[!] 守护进程已在运行 (PID ${pid})。如需重启请先运行 remove.js`);
        process.exit(1);
      }
    }
  } catch {}
  fs.writeFileSync(PID_FILE, String(process.pid));
  const release = () => {
    try {
      if (readPidFromLockFile(PID_FILE) === process.pid) {
        fs.unlinkSync(PID_FILE);
      }
    } catch {}
  };
  process.on('exit', release);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
    process.on(sig, () => process.exit(0));
  }
}

async function watch() {
  acquireLock();
  try {
    fs.writeFileSync(LOG_FILE, '');
  } catch {}
  log(`[*] Obsidian Prism 守护模式启动 (PID ${process.pid})，每 2 秒检查一次窗口`);

  const attached = new Map();
  let omniServer = null;
  try {
    const omniMod = await import('./vendor/omni-viewer/omni-server.mjs');
    if (omniMod && typeof omniMod.OmniServer === 'function') {
      omniServer = new omniMod.OmniServer({ rootDir: __dirname });
      await omniServer.start();
      process.on('exit', () => {
        try {
          void omniServer.stop();
        } catch {}
      });
    }
  } catch (err) {
    log(`[!] Omni 流式网关启动跳过: ${err.message}`);
  }

  let sidebarService = null;
  try {
    const sidebarMod = await import('./vendor/sidebar-studio/sidebar-service.mjs');
    const Ctor = sidebarMod && (sidebarMod.SidebarStudioService || sidebarMod.default);
    if (typeof Ctor === 'function') {
      let hostAdapter = null;
      try {
        const adapterMod = await import('./vendor/sidebar-studio/live-host-adapter.mjs');
        if (typeof adapterMod?.createLiveHostAdapter === 'function') {
          hostAdapter = adapterMod.createLiveHostAdapter({
            logger: (m) => log(m),
            evaluateInHost: async (evalExpr, timeoutMs = 4500) => {
              for (const ent of attached.values()) {
                if (ent && ent.session && !ent.session.closed && ent.sidebarHostVerified === true) {
                  return ent.session.evaluate(evalExpr, true, timeoutMs);
                }
              }
              return { ok: false, error: 'no-verified-host-window' };
            },
          });
        }
      } catch {}
      sidebarService = new Ctor({ logger: (m) => log(m), hostAdapter });
      process.on('exit', () => {
        try {
          if (typeof sidebarService.dispose === 'function') sidebarService.dispose();
        } catch {}
      });
    }
  } catch (err) {
    log(`[!] Sidebar Studio 后端服务启动跳过: ${err.message}`);
  }

  const initCfg = readConfig();
  let activeRuntimeCdp = cdpMod;
  let expr = buildInjectExpression();
  let omniExpr =
    initCfg?.omniModule !== 'off' && typeof buildOmniClientExpression === 'function'
      ? buildOmniClientExpression(omniServer ? omniServer.getServerInfo() : null)
      : '';
  let sidebarExpr =
    initCfg?.sidebarStudio === 'on' && typeof buildSidebarStudioExpression === 'function'
      ? buildSidebarStudioExpression({ binding: SIDEBAR_BINDING, serviceReady: Boolean(sidebarService) })
      : '';
  let hostI18nExpr =
    typeof buildHostI18nExpression === 'function'
      ? buildHostI18nExpression()
      : '';
  let activeShouldEnableThought = shouldEnableThought;
  let activeBuildThoughtExpression = buildThoughtExpression;
  let activeThoughtRemoveExpression = THOUGHT_REMOVE_EXPRESSION || FALLBACK_THOUGHT_REMOVE_EXPRESSION;
  let thoughtExpr = (() => {
    const cfg = readConfig();
    return isThoughtEnabledForConfig(cfg, activeShouldEnableThought) && typeof activeBuildThoughtExpression === 'function'
      ? activeBuildThoughtExpression(cfg)
      : '';
  })();
  let activeBuildInlineDiffExpression = buildInlineDiffInjectExpression;
  let activeInlineDiffRemoveExpression = INLINE_DIFF_REMOVE_EXPRESSION || FALLBACK_INLINE_DIFF_REMOVE_EXPRESSION;
  let inlineDiffExpr =
    typeof activeBuildInlineDiffExpression === 'function'
      ? activeBuildInlineDiffExpression(initCfg)
      : '';
  let periodicPickerExpr =
    typeof buildPeriodicPickerExpression === 'function'
      ? buildPeriodicPickerExpression(initCfg, PERIODIC_PICKER_CACHE_OPTS)
      : '';
  let _lazyReadSafeInlineDiff = null;
  async function loadReadSafeInlineDiff() {
    if (typeof _lazyReadSafeInlineDiff === 'function') return _lazyReadSafeInlineDiff;
    try {
      const daemonMod = await import('./sidecars/daemon/main.mjs');
      if (typeof daemonMod?.readSafeInlineDiff === 'function') {
        _lazyReadSafeInlineDiff = daemonMod.readSafeInlineDiff;
        return _lazyReadSafeInlineDiff;
      }
    } catch {}
    return null;
  }

  let selfConfigWriteUntil = 0;

  function isTrustedMainFrameContext(entry, executionContextId) {
    if (!entry || typeof executionContextId !== 'number') return false;
    if (!entry.hasFrameTree || !entry.mainFrameId || !entry.contextFrames || !entry.contextFrames.has(executionContextId)) {
      return false;
    }
    const meta = entry.contextFrames.get(executionContextId);
    if (!meta || !meta.isDefault || (meta.type && meta.type !== 'default')) return false;
    if (!meta.frameId || meta.frameId !== entry.mainFrameId) return false;
    return true;
  }

  async function ensureSidebarBinding(session, entry, cfg = readConfig()) {
    if (!SIDEBAR_BINDING || !session || session.closed || !entry) return false;
    if (cfg?.sidebarStudio !== 'on') return false;
    if (entry.sidebarBindingAdded) return true;
    if (entry.sidebarBindingPending) return entry.sidebarBindingPending;
    const pending = session
      .send('Runtime.addBinding', { name: SIDEBAR_BINDING })
      .then(() => {
        entry.sidebarBindingAdded = true;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        if (entry.sidebarBindingPending === pending) entry.sidebarBindingPending = null;
      });
    entry.sidebarBindingPending = pending;
    return pending;
  }

  const ensurePartitionsBinding = (session, entry, cfg = readConfig()) => ensurePartBind(session, entry, cfg, PARTITIONS_BINDING);

  const broadcastFastConfigRefresh = createFastConfigRefreshBroadcaster({
    attached,
    readConfig,
    buildInjectExpression,
    buildConfigRefreshExpression,
    buildOmniClientExpression,
    buildSidebarStudioExpression,
    shouldEnableHostI18n,
    buildHostI18nExpression,
    hostI18nRemoveExpression: HOST_I18N_REMOVE_EXPRESSION,
    getThoughtHooks: () => ({
      shouldEnable: activeShouldEnableThought,
      buildExpression: activeBuildThoughtExpression,
      removeExpression: activeThoughtRemoveExpression,
    }),
    getInlineDiffHooks: () => ({
      buildExpression: activeBuildInlineDiffExpression,
      removeExpression: activeInlineDiffRemoveExpression,
    }),
    shouldEnablePeriodicPicker,
    buildPeriodicPickerExpression: (cfg) => buildPeriodicPickerExpression(cfg, PERIODIC_PICKER_CACHE_OPTS),
    periodicPickerRemoveExpression: PERIODIC_PICKER_REMOVE_EXPRESSION,
    shouldEnableMascot,
    buildMascotChannelExpression: (cfg) => buildMascotChannelExpression(cfg, PERIODIC_PICKER_CACHE_OPTS),
    mascotRemoveExpression: MASCOT_REMOVE_EXPRESSION,
    getOmniServerInfo: () => (omniServer ? omniServer.getServerInfo() : null),
    getSidebarServiceReady: () => Boolean(sidebarService),
    sidebarBinding: SIDEBAR_BINDING,
    ensureSidebarBinding,
    partitionsBinding: PARTITIONS_BINDING,
    ensurePartitionsBinding,
    getRuntimeChannelCdp: () => activeRuntimeCdp,
    onExpressionsUpdated: (next) => {
      expr = next.expr;
      omniExpr = next.omniExpr;
      sidebarExpr = next.sidebarExpr;
      hostI18nExpr = next.hostI18nExpr;
      thoughtExpr = next.thoughtExpr;
      inlineDiffExpr = next.inlineDiffExpr;
      periodicPickerExpr = next.periodicPickerExpr;
    },
  });

  async function apply(entry) {
    if (entry.scriptId) {
      await entry.session
        .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId })
        .catch(() => {});
      entry.scriptId = null;
    }
    const { identifier } = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: expr,
    });
    entry.scriptId = identifier;
    const res = await entry.session.evaluate(expr);
    entry.sidebarHostVerified = Boolean(res && res.status === 'ok');
    if (res && res.status === 'skipped-non-host') {
      await clearAllEntryScripts(entry);
      if (entry.sidebarBindingAdded && SIDEBAR_BINDING) {
        await entry.session.send('Runtime.removeBinding', { name: SIDEBAR_BINDING }).catch(() => {});
        entry.sidebarBindingAdded = false;
      }
      if (INLINE_DIFF_BINDING) {
        await entry.session.send('Runtime.removeBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
        entry.inlineDiffBindingAdded = false;
      }
      await rmPartBind(entry.session, entry, PARTITIONS_BINDING);
      entry.thoughtMounted = false;
      entry.inlineDiffMounted = false;
      entry.inlineDiffSkipped = true;
      entry.lastInlineDiffHash = '';
      return res;
    }

    const cfgNow = readConfig();
    const omniEnabled = cfgNow?.omniModule !== 'off';
    const sidebarEnabled = cfgNow?.sidebarStudio === 'on';
    await syncEntryNewDocScript(entry, 'omniScriptId', omniEnabled && omniExpr ? omniExpr : '');
    if (omniEnabled && omniExpr) await entry.session.evaluate(omniExpr).catch(() => {});

    await ensureSidebarBinding(entry.session, entry, cfgNow);
    await syncEntryNewDocScript(entry, 'sidebarScriptId', sidebarEnabled && sidebarExpr ? sidebarExpr : '');
    if (sidebarEnabled && sidebarExpr) await entry.session.evaluate(sidebarExpr).catch(() => {});

    const hostI18nOffNow = isLegacyHostI18nOff(cfgNow);
    if (hostI18nOffNow) await syncIsolatedHostI18nOnEntry(entry, true);
    const hadHostI18n = Boolean(entry.hostI18nScriptId || entry.hostI18nMounted);
    const hostI18nEnabledNow = typeof shouldEnableHostI18n === 'function' ? shouldEnableHostI18n(cfgNow) : Boolean(hostI18nExpr);
    await syncEntryNewDocScript(entry, 'hostI18nScriptId', hostI18nExpr && hostI18nEnabledNow ? hostI18nExpr : '');
    if (hostI18nExpr && hostI18nEnabledNow) {
      const hiRes = await entry.session.evaluate(hostI18nExpr).catch(() => null);
      if (hiRes && hiRes.ok) entry.hostI18nMounted = true;
    } else if (!hostI18nEnabledNow && hadHostI18n) {
      if (HOST_I18N_REMOVE_EXPRESSION) await entry.session.evaluate(HOST_I18N_REMOVE_EXPRESSION).catch(() => {});
      entry.hostI18nMounted = false;
    }
    if (!hostI18nOffNow && entry.isolatedHostI18nPaused) await syncIsolatedHostI18nOnEntry(entry, false);

    const hadThought = Boolean(entry.thoughtScriptId || entry.thoughtMounted);
    const thoughtEnabledNow = isThoughtEnabledForConfig(readConfig(), activeShouldEnableThought);
    await syncEntryNewDocScript(entry, 'thoughtScriptId', thoughtExpr && thoughtEnabledNow ? thoughtExpr : '');
    if (thoughtExpr && thoughtEnabledNow) {
      const thRes = await entry.session.evaluate(thoughtExpr).catch(() => null);
      entry.thoughtMounted = Boolean(thRes && thRes.ok);
    } else {
      if (hadThought && activeThoughtRemoveExpression) await entry.session.evaluate(activeThoughtRemoveExpression).catch(() => {});
      entry.thoughtMounted = false;
    }

    const hadInlineDiff = Boolean(entry.inlineDiffScriptId || entry.inlineDiffMounted);
    await syncEntryNewDocScript(entry, 'inlineDiffScriptId', inlineDiffExpr || '');
    if (inlineDiffExpr) {
      if (INLINE_DIFF_BINDING) {
        await entry.session.send('Runtime.addBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
        entry.inlineDiffBindingAdded = true;
      }
      const idRes = await entry.session.evaluate(inlineDiffExpr).catch(() => null);
      const idHashMatch = /const targetHash = "([^"]+)"/.exec(inlineDiffExpr);
      const idSkipped = Boolean(idRes && typeof idRes.status === 'string' && idRes.status.startsWith('skipped-'));
      if (idRes && idRes.ok) {
        entry.inlineDiffMounted = true;
        entry.inlineDiffSkipped = false;
        entry.lastInlineDiffHash = idHashMatch ? idHashMatch[1] : inlineDiffExpr;
      } else if (idSkipped) {
        entry.inlineDiffMounted = false;
        entry.inlineDiffSkipped = true;
        entry.lastInlineDiffHash = idHashMatch ? idHashMatch[1] : inlineDiffExpr;
        if (idRes.status === 'skipped-non-host' && INLINE_DIFF_BINDING) {
          await entry.session.send('Runtime.removeBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
          entry.inlineDiffBindingAdded = false;
        }
      } else {
        entry.inlineDiffMounted = false;
        entry.inlineDiffSkipped = false;
        entry.lastInlineDiffHash = '';
      }
    } else {
      if (hadInlineDiff && activeInlineDiffRemoveExpression) await entry.session.evaluate(activeInlineDiffRemoveExpression).catch(() => {});
      entry.inlineDiffMounted = false;
      entry.inlineDiffSkipped = false;
      entry.lastInlineDiffHash = '';
    }

    const hadPeriodicPicker = Boolean(entry.periodicPickerScriptId || entry.periodicPickerMounted);
    const ppEnabledNow = typeof shouldEnablePeriodicPicker === 'function' && shouldEnablePeriodicPicker(cfgNow);
    const hadMascot = Boolean(entry.mascotScriptId || entry.mascotMounted);
    const mascotEnabledNow = typeof shouldEnableMascot === 'function' ? shouldEnableMascot(cfgNow) : cfgNow?.mascot !== 'off';
    const mascotExprNow =
      mascotEnabledNow && typeof buildMascotChannelExpression === 'function'
        ? buildMascotChannelExpression(cfgNow, PERIODIC_PICKER_CACHE_OPTS)
        : '';
    await ensurePartitionsBinding(entry.session, entry, cfgNow);
    const rtItems = buildRuntimeChannelBundleMap(activeRuntimeCdp, cfgNow, PERIODIC_PICKER_CACHE_OPTS);
    const rtProbe = await probeEntryDisabledChannels(entry, rtItems, [
      ['periodicPicker', '__agPrismPeriodicPicker', ppEnabledNow || hadPeriodicPicker],
      ['mascot', '__agDualMascotRig', mascotEnabledNow || hadMascot],
    ]);

    await syncEntryNewDocScript(entry, 'periodicPickerScriptId', periodicPickerExpr || '');
    if (periodicPickerExpr) {
      const ppEvalRes = await entry.session.evaluate(periodicPickerExpr).catch(() => null);
      if (ppEvalRes && ppEvalRes.ok) entry.periodicPickerMounted = true;
    } else if (!ppEnabledNow && (hadPeriodicPicker || (rtProbe && (!rtProbe.ok || rtProbe.active.periodicPicker))) && PERIODIC_PICKER_REMOVE_EXPRESSION) {
      const rmPp = await entry.session.evaluate(PERIODIC_PICKER_REMOVE_EXPRESSION).catch(() => null);
      if (rmPp) entry.periodicPickerMounted = false;
    } else if (!periodicPickerExpr && hadPeriodicPicker) {
      entry.periodicPickerMounted = false;
    }

    await syncEntryNewDocScript(entry, 'mascotScriptId', mascotExprNow || '');
    if (mascotExprNow) {
      const mEval = await entry.session.evaluate(mascotExprNow).catch(() => null);
      if (mEval && mEval.ok) entry.mascotMounted = true;
    } else if (!mascotEnabledNow && (hadMascot || (rtProbe && (!rtProbe.ok || rtProbe.active.mascot))) && MASCOT_REMOVE_EXPRESSION) {
      const rmMc = await entry.session.evaluate(MASCOT_REMOVE_EXPRESSION).catch(() => null);
      if (rmMc) entry.mascotMounted = false;
    }
    await syncRuntimeChannelScriptsOnEntry(entry, rtItems);
    await evalRuntimeChannelsOnEntry(entry, rtItems, rtProbe);
    return res;
  }

  async function attach(page) {
    if (!isEligibleTarget(page)) return;
    attached.set(page.id, null);
    try {
      const session = await CdpSession.connect(page.webSocketDebuggerUrl);
      const entry = {
        session,
        scriptId: null,
        omniScriptId: null,
        sidebarScriptId: null,
        sidebarBindingAdded: false,
        sidebarBindingPending: null,
        hostI18nScriptId: null,
        hostI18nMounted: false,
        thoughtScriptId: null,
        thoughtMounted: false,
        inlineDiffScriptId: null,
        inlineDiffBindingAdded: false,
        inlineDiffMounted: false,
        inlineDiffSkipped: false,
        lastInlineDiffHash: '',
        periodicPickerScriptId: null,
        periodicPickerMounted: false,
        mascotScriptId: null,
        mascotMounted: false,
        projectPartitionsScriptId: null,
        projectPartitionsMounted: false,
        projectPartitionsBindingAdded: false,
        projectPartitionsBindingPending: null,
        visualAccentsScriptId: null,
        visualAccentsMounted: false,
        probedDocGen: -1,
        docGen: 0,
        mainFrameId: null,
        hasFrameTree: false,
        sidebarHostVerified: false,
        contextFrames: new Map(),
        pendingAckEpoch: 0,
      };
      attached.set(page.id, entry);
      session.onClose = () => {
        attached.delete(page.id);
        log(`[-] 窗口已关闭: ${shortTitle(page)}`);
      };
      session.on('Runtime.executionContextCreated', (params) => {
        const ctx = params?.context;
        if (!ctx || typeof ctx.id !== 'number') return;
        const aux = ctx.auxData && typeof ctx.auxData === 'object' ? ctx.auxData : {};
        entry.contextFrames.set(ctx.id, {
          frameId: typeof aux.frameId === 'string' ? aux.frameId : '',
          isDefault: aux.isDefault === true,
          type: typeof aux.type === 'string' ? aux.type : 'default',
          docGen: entry.docGen,
        });
      });
      session.on('Runtime.executionContextDestroyed', (params) => {
        if (typeof params?.executionContextId === 'number') entry.contextFrames.delete(params.executionContextId);
      });
      const resetDocEntryState = () => {
        entry.docGen += 1;
        entry.probedDocGen = -1;
        entry.pendingAckEpoch = 0;
        entry.sidebarHostVerified = false;
        entry.inlineDiffSkipped = false;
      };
      session.on('Runtime.executionContextsCleared', () => {
        entry.contextFrames.clear();
        resetDocEntryState();
      });
      session.on('Page.frameNavigated', (params) => {
        const frame = params?.frame;
        if (frame && !frame.parentId && typeof frame.id === 'string' && frame.id) {
          entry.mainFrameId = frame.id;
          entry.hasFrameTree = true;
          resetDocEntryState();
        }
      });
      await session.send('Page.enable');
      const ft = await session.send('Page.getFrameTree', {}, 2000).catch(() => null);
      const topFrameId = ft?.frameTree?.frame?.id;
      if (typeof topFrameId === 'string' && topFrameId) {
        entry.mainFrameId = topFrameId;
        entry.hasFrameTree = true;
      }
      const resolveChannelRpc = (bridgeName, legacyName, reqId, result, executionContextId) => {
        const resolveExpr = `(() => { const r = ${formatJsonArgForEval(result)}; const b = window.${bridgeName}; if (b && typeof b.resolve === 'function') b.resolve(${reqId}, r); if (typeof window.${legacyName} === 'function' && (!b || window.${legacyName} !== b.resolve)) window.${legacyName}(${reqId}, r); })()`;
        const evalParams = { expression: resolveExpr, returnByValue: true };
        if (executionContextId) evalParams.contextId = executionContextId;
        return session.send('Runtime.evaluate', evalParams).catch(() => {});
      };
      session.on('Runtime.bindingCalled', async ({ name, payload, executionContextId }) => {
        if (!isTrustedMainFrameContext(entry, executionContextId)) return;
        if (name === OMNI_BINDING && omniServer) {
          if (typeof payload !== 'string' || payload.length > 65536) return;
          let parsed;
          try {
            parsed = JSON.parse(payload);
          } catch {
            return;
          }
          const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
          if (reqId === null) return;
          const action = typeof parsed.action === 'string' ? parsed.action : '';
          const mergedParams = {
            ...parsed,
            ...(parsed.params && typeof parsed.params === 'object' ? parsed.params : {}),
            ...(parsed.input && typeof parsed.input === 'object' ? parsed.input : {}),
            ...(parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {}),
          };
          let result;
          try {
            result = await omniServer.handleRpcAction(action, mergedParams);
          } catch (err) {
            result = { ok: false, error: sanitizeSecretText(err && err.message ? err.message : err) };
          }
          if (!session.closed) {
            await resolveChannelRpc('__agPrismOmniBridge', '__agPrismOmniResolve', Number(reqId) | 0, result, executionContextId);
          }
          return;
        }
        if (name === SIDEBAR_BINDING) {
          const context = entry.contextFrames?.get(executionContextId);
          const isCurrentHost = () =>
            !session.closed &&
            entry.sidebarHostVerified === true &&
            context?.isDefault === true &&
            context.type === 'default' &&
            Boolean(entry.mainFrameId) &&
            context.frameId === entry.mainFrameId &&
            entry.contextFrames.get(executionContextId) === context;
          const MAX_RPC_BYTES = 131072;
          const MAX_SPARK_IMPORT_BYTES = 12 * 1024 * 1024;
          const payloadBytes = typeof payload === 'string' ? Buffer.byteLength(payload, 'utf8') : Infinity;
          if (!isCurrentHost() || typeof payload !== 'string' || payloadBytes > MAX_SPARK_IMPORT_BYTES) return;
          let parsed;
          try {
            parsed = JSON.parse(payload);
          } catch {
            return;
          }
          const reqId = parsed && Number.isSafeInteger(parsed.id) && parsed.id >= 1 ? parsed.id : null;
          if (reqId === null) return;
          if (parsed.action !== 'import-spark-file' && payloadBytes > MAX_RPC_BYTES) return;
          const { id: _transportId, input: _transportCopy, ...request } = parsed;
          let result;
          if (readConfig()?.sidebarStudio !== 'on') {
            result = { ok: false, error: 'Chat Beta is disabled' };
          } else {
            try {
              if (!sidebarService) {
                result = { ok: false, error: { code: 'CAPABILITY_UNAVAILABLE', message: 'SidebarStudioService unavailable', retryable: true } };
              } else if (typeof sidebarService.handleRpc === 'function') {
                result = await sidebarService.handleRpc(request);
              } else {
                result = { ok: false, error: { code: 'CAPABILITY_UNAVAILABLE', message: 'SidebarStudioService missing v2 handleRpc' } };
              }
            } catch {
              result = { ok: false, error: { code: 'CAPABILITY_UNAVAILABLE', message: 'Sidebar Studio service unavailable', retryable: true } };
            }
          }
          if (isCurrentHost()) {
            await resolveChannelRpc('__agPrismSidebarBridge', '__agPrismSidebarResolve', reqId, result, executionContextId);
          }
          return;
        }
        if (name === INLINE_DIFF_BINDING) {
          const context = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
          const expectedDocGen = entry.docGen;
          const isCurrentContext = () =>
            !session.closed &&
            entry.sidebarHostVerified === true &&
            isTrustedMainFrameContext(entry, executionContextId) &&
            Boolean(context) &&
            entry.contextFrames.get(executionContextId) === context &&
            entry.docGen === expectedDocGen &&
            context.docGen === entry.docGen;
          if (!isCurrentContext()) return;
          if (typeof payload !== 'string') return;
          if (payload.length > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
          if (Buffer.byteLength(payload, 'utf8') > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
          let parsed;
          try {
            parsed = JSON.parse(payload);
          } catch {
            return;
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
          if (!Number.isSafeInteger(parsed.id) || parsed.id < 0) return;
          if (parsed.action !== 'readInlineDiff') return;
          if (typeof parsed.uri !== 'string' || parsed.uri.length > INLINE_DIFF_MAX_URI_LENGTH) return;
          const reqId = serializeJsonForEval(Math.trunc(Number(parsed.id)));
          const hints =
            parsed.hints && typeof parsed.hints === 'object' && !Array.isArray(parsed.hints)
              ? {
                  additions: Number.isSafeInteger(parsed.hints.additions) && parsed.hints.additions >= 0 ? parsed.hints.additions : 0,
                  deletions: Number.isSafeInteger(parsed.hints.deletions) && parsed.hints.deletions >= 0 ? parsed.hints.deletions : 0,
                }
              : undefined;
          let resp;
          try {
            const reader = await loadReadSafeInlineDiff();
            resp = reader ? await reader(parsed.uri, hints ? { hints } : {}) : { ok: false, error: 'unavailable' };
          } catch {
            resp = { ok: false, error: 'internal_error' };
          }
          if (isCurrentContext()) {
            const resolveExpr = `window.__agPrismInlineDiffResolve?.(${reqId}, ${formatJsonArgForEval(resp)})`;
            await session
              .send('Runtime.evaluate', {
                expression: resolveExpr,
                contextId: executionContextId,
                returnByValue: true,
              })
              .catch(() => {});
          }
          return;
        }
        if (PARTITIONS_BINDING && name === PARTITIONS_BINDING) {
          await handlePartitionsBindingCall({ session, entry, payload, executionContextId, attached, isTrustedMainFrameContext, readConfig, readProjectPartitionsData, writeProjectPartitionsData });
          return;
        }
        if (name !== SETTING_BINDING && name !== LEGACY_SETTING_BINDING) return;
        try {
          const parsed = JSON.parse(payload);
          if (parsed && parsed.action === 'request-settings-panel') {
            if (typeof buildSettingsChannelExpression === 'function') {
              const sExpr = buildSettingsChannelExpression(null, PERIODIC_PICKER_CACHE_OPTS);
              if (sExpr) {
                const evalParams = { expression: sExpr, returnByValue: true };
                if (typeof executionContextId === 'number' && executionContextId > 0) evalParams.contextId = executionContextId;
                await entry.session.send('Runtime.evaluate', evalParams).catch(() => {});
              }
            }
            return;
          }
          let changed = false;
          if (parsed && parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object') {
            selfConfigWriteUntil = Date.now() + 650;
            if (updateConfigBatch(parsed.entries)) {
              changed = true;
              log(`[⚙] 批量设置已保存: ${Object.keys(parsed.entries).join(', ')}`);
            }
          } else if (parsed) {
            selfConfigWriteUntil = Date.now() + 650;
            if (updateConfigSetting(parsed.key, parsed.value)) {
              changed = true;
              log(`[⚙] 设置已保存: ${parsed.key} = ${JSON.stringify(parsed.value)}`);
            }
          }
          if (changed) {
            if (parsed && Number.isSafeInteger(parsed.clientEpoch) && parsed.clientEpoch > 0) {
              entry.pendingAckEpoch = parsed.clientEpoch;
            }
            await broadcastFastConfigRefresh();
          }
        } catch {}
      });
      await session.send('Runtime.enable');
      await session.send('Runtime.addBinding', { name: SETTING_BINDING });
      await session.send('Runtime.addBinding', { name: LEGACY_SETTING_BINDING }).catch(() => {});
      if (OMNI_BINDING) {
        await session.send('Runtime.addBinding', { name: OMNI_BINDING }).catch(() => {});
      }
      if (INLINE_DIFF_BINDING) {
        await session.send('Runtime.addBinding', { name: INLINE_DIFF_BINDING }).catch(() => {});
        entry.inlineDiffBindingAdded = true;
      }
      await ensureSidebarBinding(session, entry, readConfig());
      const res = await apply(entry);
      log(`[✓] 已注入 obsidian-prism: ${shortTitle(page)} (${res.status})`);
    } catch (err) {
      const entry = attached.get(page.id);
      if (entry) {
        try { await clearAllEntryScripts(entry); } catch {}
        entry.session.close();
      }
      attached.delete(page.id);
      log(`[!] 注入失败，稍后重试: ${shortTitle(page)} — ${err.message}`);
    }
  }

  let busy = false;
  let lastPort = null;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const port = readPort();
      if (!port) return;
      let pages;
      try {
        pages = await listPages(port);
      } catch {
        return;
      }
      if (port !== lastPort) {
        log(`[+] 连接到调试端口 ${port}`);
        lastPort = port;
      }
      await Promise.all(pages.filter((p) => !attached.has(p.id)).map(attach));
    } finally {
      busy = false;
    }
  }

  let reloadTimer = null;
  fs.watch(__dirname, { recursive: true }, (_, filename) => {
    const base = filename ? path.basename(filename) : '';
    if (!base || !/\.(css|c?js|mjs|json)$/i.test(base) || base.startsWith('.')) return;
    if (base === 'watch.log' || base === 'daemon.log') return;
    if (base === 'config.json' && Date.now() < selfConfigWriteUntil) return;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(async () => {
      try {
        delete require.cache[require.resolve('./cdp')];
        const freshCdp = require('./cdp');
        activeRuntimeCdp = freshCdp;
        const freshCfg = typeof freshCdp.readConfig === 'function' ? freshCdp.readConfig() : readConfig();
        expr = freshCdp.buildInjectExpression();
        omniExpr =
          freshCfg?.omniModule !== 'off' && typeof freshCdp.buildOmniClientExpression === 'function'
            ? freshCdp.buildOmniClientExpression(omniServer ? omniServer.getServerInfo() : null)
            : '';
        sidebarExpr =
          freshCfg?.sidebarStudio === 'on' && typeof freshCdp.buildSidebarStudioExpression === 'function'
            ? freshCdp.buildSidebarStudioExpression({ binding: SIDEBAR_BINDING, serviceReady: Boolean(sidebarService) })
            : '';
        hostI18nExpr =
          typeof freshCdp.buildHostI18nExpression === 'function'
            ? freshCdp.buildHostI18nExpression()
            : '';
        activeShouldEnableThought = freshCdp.shouldEnableThought;
        activeBuildThoughtExpression = freshCdp.buildThoughtExpression;
        activeThoughtRemoveExpression = freshCdp.THOUGHT_REMOVE_EXPRESSION || FALLBACK_THOUGHT_REMOVE_EXPRESSION;
        thoughtExpr =
          isThoughtEnabledForConfig(freshCfg, activeShouldEnableThought) && typeof activeBuildThoughtExpression === 'function'
            ? activeBuildThoughtExpression(freshCfg)
            : '';
        activeBuildInlineDiffExpression = freshCdp.buildInlineDiffInjectExpression;
        activeInlineDiffRemoveExpression = freshCdp.INLINE_DIFF_REMOVE_EXPRESSION || FALLBACK_INLINE_DIFF_REMOVE_EXPRESSION;
        inlineDiffExpr =
          typeof activeBuildInlineDiffExpression === 'function'
            ? activeBuildInlineDiffExpression(freshCfg)
            : '';
        periodicPickerExpr =
          typeof freshCdp.buildPeriodicPickerExpression === 'function'
            ? freshCdp.buildPeriodicPickerExpression(freshCfg, PERIODIC_PICKER_CACHE_OPTS)
            : '';
      } catch (err) {
        log(`[!] 读取文件失败: ${err.message}`);
        return;
      }
      let n = 0;
      for (const entry of attached.values()) {
        if (!entry) continue;
        try {
          await apply(entry);
          n++;
        } catch {}
      }
      log(`[↻] ${filename} 已变更，已热更新 ${n} 个窗口`);
    }, 180);
  });

  if (WATCH) {
    process.on('uncaughtException', (err) => {
      log(`[!] 未捕获异常: ${err && err.stack ? err.stack : err}`);
    });
    process.on('unhandledRejection', (err) => {
      log(`[!] 未处理 Promise 拒绝: ${err && err.stack ? err.stack : err}`);
    });
  }

  await tick();
  setInterval(tick, 2000);
}

module.exports = {
  injectOnce,
  watch,
  updateConfigBatch,
  updateConfigSetting,
  _applyRuntimeChannelsOnce: applyRuntimeChannelsOnce,
  _createFastConfigRefreshBroadcaster: createFastConfigRefreshBroadcaster,
};

if (require.main === module) {
  (WATCH ? watch() : injectOnce()).catch((err) => {
    console.error(`[✗] ${err.message}`);
    process.exit(1);
  });
}
