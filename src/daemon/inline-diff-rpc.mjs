// Ch6 Inline Diff RPC 处理器（含 checkPath 隐私硬门禁与 readInlineDiff 分发，防 rpc-dispatcher.mjs 膨胀）
import fs from 'node:fs';
import path from 'node:path';
import { canonicalRealpathSync } from './fs-atomic.mjs';
import { formatJsonArgForEval, serializeJsonForEval } from './fs-atomic.mjs';
import {
  INLINE_DIFF_MAX_PAYLOAD_BYTES,
  INLINE_DIFF_MAX_URI_LENGTH,
  hasBlockedInlineDiffUnc,
  hasDotDotPathSegment,
  isSensitiveInlineDiffPath,
  resolveInlineDiffCandidatePath,
} from './inline-diff-filter.mjs';
import { readSafeInlineDiff } from './inline-diff-service.mjs';
import { readProjectGitStatus } from './project-git-service.mjs'; // Ch30 侧栏项目 Git 角标，复用本绑定的可信上下文校验

export function checkInlineDiffPath({ path: rawPath = '', uri: rawUri = '', workspaceRoot = '', fallbackWorkspaceRoot = '' } = {}) {
  const uriStr = typeof rawUri === 'string' ? rawUri.trim() : '';
  const pathStr = typeof rawPath === 'string' ? rawPath.trim() : '';
  const explicitWs = typeof workspaceRoot === 'string' ? workspaceRoot.trim() : '';
  const fallbackWs = typeof fallbackWorkspaceRoot === 'string' ? fallbackWorkspaceRoot.trim() : '';
  const wsStr = explicitWs || fallbackWs;
  const primary = uriStr || pathStr;

  if (!primary || primary.length > INLINE_DIFF_MAX_URI_LENGTH) {
    return { ok: true, allowed: false, sensitive: false, code: 'invalid_uri' };
  }
  if (wsStr && (wsStr.length > INLINE_DIFF_MAX_URI_LENGTH || hasBlockedInlineDiffUnc(wsStr) || hasDotDotPathSegment(wsStr) || isSensitiveInlineDiffPath(wsStr))) {
    return { ok: true, allowed: false, sensitive: true, code: 'blocked_sensitive' };
  }
  for (const cand of [uriStr, pathStr].filter(Boolean)) {
    if (cand.length > INLINE_DIFF_MAX_URI_LENGTH) {
      return { ok: true, allowed: false, sensitive: false, code: 'invalid_uri' };
    }
    if (hasBlockedInlineDiffUnc(cand)) {
      return { ok: true, allowed: false, sensitive: false, code: 'blocked_unc' };
    }
    if (hasDotDotPathSegment(cand)) {
      return { ok: true, allowed: false, sensitive: false, code: 'blocked_traversal' };
    }
    if (isSensitiveInlineDiffPath(cand)) {
      return { ok: true, allowed: false, sensitive: true, code: 'blocked_sensitive' };
    }
  }

  const wsResolved = wsStr
    ? (/^file:/i.test(wsStr) ? resolveInlineDiffCandidatePath(wsStr).candidatePath || wsStr : wsStr)
    : '';
  let targetForResolve = primary;
  const isAbsOrFileUri = /^file:/i.test(primary) || /^[A-Za-z]:[\\/]/.test(primary) || primary.startsWith('/');
  if (!isAbsOrFileUri) {
    if (!wsResolved) {
      return { ok: true, allowed: false, sensitive: false, code: 'invalid_uri' };
    }
    targetForResolve = path.resolve(wsResolved, primary);
    if (isSensitiveInlineDiffPath(targetForResolve)) {
      return { ok: true, allowed: false, sensitive: true, code: 'blocked_sensitive' };
    }
  }

  const resolved = resolveInlineDiffCandidatePath(targetForResolve);
  if (!resolved.ok) {
    const sens = resolved.error === 'blocked_sensitive' || isSensitiveInlineDiffPath(targetForResolve);
    return { ok: true, allowed: false, sensitive: Boolean(sens), code: resolved.error || 'blocked' };
  }

  if (pathStr && pathStr !== targetForResolve) {
    const absPathCand = /^[A-Za-z]:[\\/]/.test(pathStr) || pathStr.startsWith('/') || /^file:/i.test(pathStr)
      ? pathStr
      : (wsResolved ? path.resolve(wsResolved, pathStr) : '');
    if (absPathCand) {
      const altRes = resolveInlineDiffCandidatePath(absPathCand);
      if (!altRes.ok) {
        const sens = altRes.error === 'blocked_sensitive' || isSensitiveInlineDiffPath(absPathCand);
        return { ok: true, allowed: false, sensitive: Boolean(sens), code: altRes.error || 'blocked' };
      }
    }
  }

  try {
    const lst = fs.lstatSync(resolved.candidatePath);
    if (lst.isSymbolicLink()) {
      const real = canonicalRealpathSync(resolved.candidatePath);
      if (hasBlockedInlineDiffUnc(real) || isSensitiveInlineDiffPath(real)) {
        return { ok: true, allowed: false, sensitive: true, code: 'blocked_sensitive' };
      }
      return { ok: true, allowed: false, sensitive: false, code: 'symlink_blocked' };
    }
    const real = canonicalRealpathSync(resolved.candidatePath);
    if (hasBlockedInlineDiffUnc(real) || isSensitiveInlineDiffPath(real)) {
      return { ok: true, allowed: false, sensitive: true, code: 'blocked_sensitive' };
    }
  } catch {
    // Missing files on disk (e.g. deleted or virtual pre-write step) pass when lexical & parent checks succeed
  }

  return { ok: true, allowed: true, sensitive: false };
}

export async function handleInlineDiffRpcBinding(
  _rpc,
  entry,
  payload,
  executionContextId,
  { isTrustedHostContext, sendFireAndForgetEval } = {}
) {
  if (typeof isTrustedHostContext !== 'function' || typeof sendFireAndForgetEval !== 'function') return;
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const expectedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const checkCtx = () =>
    isTrustedHostContext(entry, executionContextId, expectedDocGen, {
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;
  if (typeof payload !== 'string' || payload.length > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  if (Buffer.byteLength(payload, 'utf8') > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const rawId = parsed.id !== undefined ? parsed.id : parsed.reqId;
  if (!Number.isSafeInteger(rawId) || rawId < 0) return;

  const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
  const reqId = serializeJsonForEval(Math.trunc(Number(rawId)));
  if (action === 'readProjectGitStatus') {
    const gitResp = await readProjectGitStatus(parsed.projects).catch(() => ({ ok: false, error: 'internal_error' }));
    if (checkCtx()) {
      await sendFireAndForgetEval(
        entry.session,
        `window.__agPrismProjectGitResolve?.(${reqId}, ${formatJsonArgForEval(gitResp)})`,
        executionContextId
      );
    }
    return gitResp;
  }
  if (action !== 'readInlineDiff' && action !== 'checkPath') return;
  let resp;
  try {
    if (action === 'checkPath') {
      resp = checkInlineDiffPath({
        path: parsed.path,
        uri: parsed.uri,
        workspaceRoot: parsed.workspaceRoot,
        fallbackWorkspaceRoot: typeof entry?.workspaceRoot === 'string' ? entry.workspaceRoot : '',
      });
    } else {
      if (typeof parsed.uri !== 'string' || parsed.uri.length > INLINE_DIFF_MAX_URI_LENGTH) return;
      const hints =
        parsed.hints && typeof parsed.hints === 'object' && !Array.isArray(parsed.hints)
          ? {
              additions: Number.isSafeInteger(parsed.hints.additions) && parsed.hints.additions >= 0 ? parsed.hints.additions : 0,
              deletions: Number.isSafeInteger(parsed.hints.deletions) && parsed.hints.deletions >= 0 ? parsed.hints.deletions : 0,
              ...(parsed.hints.isCreated === true ? { isCreated: true } : {}),
            }
          : undefined;
      const rpcOpts = {};
      if (hints) rpcOpts.hints = hints;
      if (parsed.expand === true) rpcOpts.expand = true;
      resp = await readSafeInlineDiff(parsed.uri, rpcOpts);
    }
  } catch {
    resp = { ok: false, error: 'internal_error' };
  }
  if (checkCtx()) {
    const resolveExpr = `window.__agPrismInlineDiffResolve?.(${reqId}, ${formatJsonArgForEval(resp)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return resp;
}
