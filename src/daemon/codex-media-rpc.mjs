// Ch27 Codex Flow 媒体流 RPC 处理器（上下文守卫与 eval 辅助由 rpc-dispatcher.mjs 注入）
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import {
  CODEX_MEDIA_MAX_PAYLOAD_BYTES,
  CODEX_MEDIA_ALLOWED_ACTIONS,
} from './constants.mjs';
import { formatJsonArgForEval, serializeJsonForEval } from './fs-atomic.mjs';

const isPlainObject = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

export async function handleCodexMediaBinding(
  rpc,
  entry,
  payload,
  executionContextId,
  { isTrustedHostContext, sendFireAndForgetEval } = {}
) {
  if (typeof isTrustedHostContext !== 'function' || typeof sendFireAndForgetEval !== 'function') {
    return;
  }

  const initialCtx =
    typeof executionContextId === 'number' ? entry?.contextFrames?.get?.(executionContextId) : undefined;
  const expectedDocGen = typeof entry?.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const checkCtx = () =>
    isTrustedHostContext(entry, executionContextId, expectedDocGen, {
      stopped: Boolean(rpc?.channelOrchestrator?.services?._codexMediaStopped),
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;

  if (
    typeof payload !== 'string' ||
    payload.length > CODEX_MEDIA_MAX_PAYLOAD_BYTES ||
    Buffer.byteLength(payload, 'utf8') > CODEX_MEDIA_MAX_PAYLOAD_BYTES
  ) {
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return;
  }
  if (!isPlainObject(parsed)) return;

  const rawReqId = parsed.reqId !== undefined ? parsed.reqId : parsed.id;
  const reqId = Number.isSafeInteger(rawReqId) && rawReqId >= 0 ? rawReqId : null;
  if (reqId === null) return;

  const sendResolve = async (res, raw = false) => {
    const safeId = Number(reqId) | 0;
    const rExpr = raw ? serializeJsonForEval(res) : formatJsonArgForEval(res);
    const expr = `window.__agPrismCodexMediaResolve?.(${safeId}, ${rExpr})`;
    await sendFireAndForgetEval(entry.session, expr, executionContextId);
  };

  const cdp = typeof rpc?.getCdp === 'function' ? rpc.getCdp() : null;
  const readableCfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
  const enabled =
    typeof cdp?.shouldEnableCodexFlow === 'function'
      ? cdp.shouldEnableCodexFlow(readableCfg)
      : !readableCfg || (readableCfg.codexFlow !== 'off' && readableCfg.codexFlow !== false);
  if (!enabled) {
    const disabledRes = { ok: false, error: 'codex_flow_disabled' };
    if (checkCtx()) await sendResolve(disabledRes, true);
    return disabledRes;
  }

  const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
  if (!CODEX_MEDIA_ALLOWED_ACTIONS.has(action)) {
    const errRes = { ok: false, error: `Unknown codex media action: ${action || 'empty'}` };
    if (checkCtx()) await sendResolve(errRes, true);
    return errRes;
  }

  let result;
  try {
    if (!checkCtx()) return;
    const svc = await rpc?.channelOrchestrator?.ensureCodexMediaService?.();
    if (!svc) {
      result = { ok: false, error: 'codex_media_service_unavailable' };
    } else if (action === 'register') {
      const paths = Array.isArray(parsed.paths) ? parsed.paths : [];
      const cascadeId = typeof parsed.cascadeId === 'string' ? parsed.cascadeId : '';
      const workspaceRoot = (typeof parsed.workspaceRoot === 'string' && parsed.workspaceRoot.trim())
        ? parsed.workspaceRoot
        : (typeof entry?.workspaceRoot === 'string' ? entry.workspaceRoot : '');
      const extraRoots = Array.isArray(readableCfg?.codexMediaWorkspaceRoots)
        ? readableCfg.codexMediaWorkspaceRoots
        : (Array.isArray(readableCfg?.workspaceRoots) ? readableCfg.workspaceRoots : []);
      result = await svc.registerPaths({ paths, cascadeId, workspaceRoot, workspaceRoots: extraRoots });
    } else {
      const mediaIds = Array.isArray(parsed.mediaIds) ? parsed.mediaIds : [];
      result = svc.revokeMediaIds(mediaIds);
    }
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }

  if (checkCtx()) {
    await sendResolve(result);
  }
  return result;
}
