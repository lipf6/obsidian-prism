// Ch28 Side Stage 受控截图 RPC（严格守 Law 7a Page.* 白名单与 isTrustedHostContext）
import {
  VISUAL_CAPTURE_MAX_PAYLOAD_BYTES,
} from './constants.mjs';
import { formatJsonArgForEval, serializeJsonForEval } from './fs-atomic.mjs';

const isPlainObject = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

function sanitizeClip(rawClip) {
  if (!isPlainObject(rawClip)) return null;
  const x = Math.max(0, Math.round(Number(rawClip.x) || 0));
  const y = Math.max(0, Math.round(Number(rawClip.y) || 0));
  const width = Math.round(Number(rawClip.width) || 0);
  const height = Math.round(Number(rawClip.height) || 0);
  if (!(width >= 1 && width <= 4096 && height >= 1 && height <= 4096)) return null;
  const rawScale = Number(rawClip.scale);
  const scale = Number.isFinite(rawScale) ? Math.min(2, Math.max(1, rawScale)) : 1;
  return { x, y, width, height, scale };
}

export async function handleVisualCaptureRpcBinding(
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
      stopped: Boolean(rpc?.channelOrchestrator?.services?._sideStageStopped),
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;

  if (
    typeof payload !== 'string' ||
    payload.length > VISUAL_CAPTURE_MAX_PAYLOAD_BYTES ||
    Buffer.byteLength(payload, 'utf8') > VISUAL_CAPTURE_MAX_PAYLOAD_BYTES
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
    const expr = `window.__agPrismVisualCaptureResolve?.(${safeId}, ${rExpr})`;
    await sendFireAndForgetEval(entry.session, expr, executionContextId);
  };

  const cdp = typeof rpc?.getCdp === 'function' ? rpc.getCdp() : null;
  const readableCfg = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : null;
  const enabled =
    typeof cdp?.shouldEnableSideStage === 'function'
      ? cdp.shouldEnableSideStage(readableCfg)
      : !readableCfg || (readableCfg.sideStage !== 'off' && readableCfg.sideStage !== false);
  if (!enabled) {
    const disabledRes = { ok: false, error: 'side_stage_disabled' };
    if (checkCtx()) await sendResolve(disabledRes, true);
    return disabledRes;
  }

  const action = typeof parsed.action === 'string' ? parsed.action.trim() : 'capture';
  if (action !== 'capture') {
    const errRes = { ok: false, error: `Unknown visual capture action: ${action || 'empty'}` };
    if (checkCtx()) await sendResolve(errRes, true);
    return errRes;
  }

  const clip = parsed.clip ? sanitizeClip(parsed.clip) : null;
  if (parsed.clip && !clip) {
    const errRes = { ok: false, error: 'invalid_clip' };
    if (checkCtx()) await sendResolve(errRes, true);
    return errRes;
  }

  let result;
  try {
    if (!checkCtx() || !entry?.session || entry.session.closed) return;
    const params = { format: 'png' };
    if (clip) params.clip = clip;
    const shot = await entry.session.send('Page.captureScreenshot', params, 5000);
    if (!shot?.data) {
      result = { ok: false, error: 'empty_screenshot' };
    } else {
      result = {
        ok: true,
        base64: String(shot.data),
        width: clip ? clip.width : 0,
        height: clip ? clip.height : 0,
      };
    }
  } catch (err) {
    result = { ok: false, error: err?.message ? String(err.message) : 'capture_failed' };
  }

  if (checkCtx()) await sendResolve(result);
  return result;
}
