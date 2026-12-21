// Obsidian Prism — Ch23 Prompt Enhancer Helpers (protocol builders, reasoning guards, SSRF pinned transport)
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import { applyProviderCompatHeaders, cleanProfileInput, maskApiKey, redactProfileSecrets } from '../../src/daemon/llm-profiles-ops.mjs';
import { assertNoSymlink, createPinnedLookup, normalizePinnedAddresses } from '../../src/security/net-guard.mjs';
import { redactProxySecrets } from '../../sidecars/daemon/proxy-fetch.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { DEFAULT_PRESET_ID, normalizePresetId, buildEnhancementSystemPrompt as buildPresetSystemPrompt } from './enhancer-presets.mjs';

export const PROMPT_ENHANCER_ACTIONS = new Set(['get-config', 'save-config', 'fetch-models', 'test-connection', 'enhance', 'cancel']);
export const DEFAULT_PROMPT_ENHANCER_CONFIG = Object.freeze({ version: 1, profileId: '', model: '', includeRecentContext: true, recentContextCount: 3, defaultPreset: DEFAULT_PRESET_ID });
export const MAX_PROMPT_CHARS = 10000;
export const MAX_ENHANCED_CHARS = 16000;
export const MAX_RESPONSE_BYTES = 256 * 1024;

export const CTRL_RE = /[\r\n\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const PROTOS = new Set(['openai-compat', 'anthropic', 'gemini']);
export const OAI_R_RE = /(?:^|[/:])o[134](?:[-_.]|$)|(?:^|[/:_-])gpt-5(?=$|[-_.a-z])/i;
export const EXT_R_RE = /deepseek[-_.]?(?:reasoner|r1)(?:$|[-_.a-z0-9])|gemini[-_.a-z0-9]*thinking|(?:^|[/:_-])qwq(?:$|[-_.a-z0-9])|(?:^|[/:_-])(?:thinking|reasoner)(?:$|[-_.\d])/i;
export const INCOMPAT_RE = /temperature|top_p|topp|presence_penalty|frequency_penalty|max_tokens|max_completion_tokens|maxoutputtokens|thinking|enable_thinking|chat_template_kwargs|reasoning_effort|unknown\s+parameter|unrecognized|unsupported|unexpected\s+field|不支持关闭思考|始终思考|未知参数|不支持的参数|非法参数/i;
export const REFUSAL_RE = /^(?:i(?:'m|\s+am)\s+sorry,?\s+i\s+(?:can't|cannot)|sorry,?\s+i\s+cannot\s+assist|as\s+an\s+ai\b[^.\n]{0,80}\bcannot|(?:作为(?:一个)?\s*ai\s*(?:助手|模型)?|抱歉)[，,]?\s*我(?:无法|不能))/i;
export const ANSWERED_RE = /^(?:(?:certainly!|sure,?)\s+here(?:'s|\s+is)\s+the\s+(?:code|fix|solution)|i\s+have\s+(?:updated|fixed|implemented)|好的[，,]?\s*我已经(?:帮你|为您)(?:修改|修复|实现))/i;
export const PREAMBLE_RE = /^(?:(?:here(?:'s|\s+is)\s+(?:the\s+|an?\s+)?(?:enhanced|improved|refined|rewritten|optimized)\s+prompt|(?:enhanced|improved|refined)\s+prompt|(?:以下(?:是)?)?(?:优化|增强|改进|润色)后的提示词(?:如下)?)\s*[:：]\s*\n*)+/i;
export const URL_RE = /https?:\/\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]+/gi;
export const EXT_RE = /\b[A-Za-z0-9_.-]+\.(?:m?js|cjs|tsx?|jsx?|json|md|css|scss|html|py|go|rs|cs|swift|ya?ml|toml|sh|bat|ps1|sql|txt|log|svg|lock)\b/g;
export const ISSUE_MAP = {
  empty: ['empty-output', 'prompt_enhancement_empty'],
  truncated: ['truncated', 'prompt_enhancement_truncated'],
  'safety-blocked': ['safety-blocked', 'prompt_enhancement_blocked'],
  'prompt-leak': ['invalid-output', 'prompt-leak'],
  'answered-instead-of-enhanced': ['invalid-output', 'answered-instead-of-enhanced'],
};

export const rejectedParamsCache = new Map();
const MAX_REJECTED_PARAM_CACHE = 64;
const TRACKED_REJECTED_KEYS = ['thinking', 'enable_thinking', 'chat_template_kwargs', 'reasoning_effort', 'temperature', 'top_p', 'max_tokens', 'max_completion_tokens'];

export const isReasoningModel = (m) => { const s = String(m || '').trim(); return Boolean(s && (OAI_R_RE.test(s) || EXT_R_RE.test(s))); };
export const isOaiR = (m) => OAI_R_RE.test(String(m || '').trim());
export function buildNoThinkingParams(model, baseUrl = '') {
  const m = String(model || '').trim().toLowerCase();
  if (!m) return null;
  const isOllamaPort = /:11434(?:\/|$)/.test(String(baseUrl || ''));
  if (/(?:^|[/:])glm-5(?:\.\d+)?(?:[-_.]|$)/i.test(m)) return { reasoning_effort: 'low' };
  if (/qwen3|qwq|qwen/i.test(m)) {
    const params = {
      enable_thinking: false,
      chat_template_kwargs: { enable_thinking: false },
    };
    if (isOllamaPort) params.reasoning_effort = 'none';
    return params;
  }
  if (/glm|zhipu|deepseek|doubao|kimi|moonshot/i.test(m)) return { thinking: { type: 'disabled' } };
  if (isOaiR(m) || /reasoning/i.test(m)) return { reasoning_effort: 'low' };
  if (isOllamaPort && /r1|think|nemotron/i.test(m)) return { reasoning_effort: 'none' };
  return null;
}
export const clampMs = (v, fb = 25000) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.max(50, Math.min(120000, Math.round(n))) : fb; };
export const mkErr = (m, p) => Object.assign(new Error(m), p);
export const fileRev = (p) => { try { const st = fs.statSync(assertNoSymlink(p)); return `${st.mtimeMs}|${st.ctimeMs}|${st.ino}|${st.size}`; } catch { return null; } };
export const httpCode = (r) => r.code || (r.status === 401 || r.status === 403 ? 'auth_invalid' : r.status === 429 ? 'rate_limited' : r.status ? `http_${r.status}` : 'network_unreachable');
export const fmtFail = (r, ex) => ({ ok: false, code: httpCode(r), ...(r.blocked && { blocked: true }), ...(r.reason && { reason: r.reason }), ...(r.status && { status: r.status }), latencyMs: r.latencyMs, error: r.error, ...ex });
const hostOf = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(s) ? s : `https://${s}`;
    return new URL(withScheme).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
};
export const inferProto = (raw, base = '') => {
  const p = String(raw || '').trim().toLowerCase();
  if (PROTOS.has(p)) return p;
  if (p === 'openai' || p === 'openai-compatible') return 'openai-compat';
  const u = String(base || '').trim().toLowerCase();
  const h = hostOf(u);
  return h === 'generativelanguage.googleapis.com' && !/\/openai(?:\/|$)/i.test(u) ? 'gemini' : h === 'api.anthropic.com' ? 'anthropic' : 'openai-compat';
};
export function normUrl(raw) {
  let s = cleanProfileInput(raw);
  if (!s) return '';
  if (CTRL_RE.test(s)) throw new Error('Base URL contains control chars');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(s) ? 'http://' : 'https://') + s;
  return s.replace(/\/+$/, '');
}
export const originOf = (u) => { try { const n = normUrl(u); return n ? new URL(n).origin : ''; } catch { return ''; } };
export const isMaskedKey = (v, sec = '') => v == null || !cleanProfileInput(v) || /[*•]{4}/.test(String(v)) || Boolean(sec && cleanProfileInput(v) === maskApiKey(sec));
export function redactAll(text, secrets = [], proxy = null) {
  const set = new Set();
  for (const x of Array.isArray(secrets) ? secrets : [secrets]) {
    const s = String(x || '').trim();
    if (s.length < 4) continue;
    set.add(s);
    try { const e = encodeURIComponent(s); if (e !== s && e.length >= 4) set.add(e); } catch {}
  }
  return sanitizeSecretText(redactProxySecrets(redactProfileSecrets(String(text ?? ''), [...set]), proxy));
}

export function classifyEnhancementTask(prompt) {
  const t = String(prompt || '').trim();
  if (!t) return 'general';
  if (/\b(?:fix|bug|error|exception|crash|fail(?:ed|ing)?|stack\s*trace|traceback|broken|regression|500|404|400|undefined\s+is\s+not|cannot\s+read)\b|报错|崩溃|异常|故障|修[复补]|排查|闪退|卡死/i.test(t)) return 'debug';
  if (/\b(?:unit\s*test|e2e|integration\s*test|vitest|jest|mocha|playwright|node:test|test\s*case|coverage|assert)\b|单[元测]|测试[用覆]/i.test(t)) return 'test';
  if (/\b(?:refactor|rearchitect|decouple|cleanup|clean\s*up|simplify|migrate|modernize|modularize|dedup(?:licate)?|extract)\b|重构|解耦|拆[分模块]|简化|去重|迁移/i.test(t)) return 'refactor';
  if (/\b(?:review|audit|inspect|diagnose|explain|how\s+does|why\s+does|security\s+check|walkthrough)\b|审[查核计]|代码审查|解释|为[什啥]么|分析一下/i.test(t)) return 'review';
  if (/\b(?:readme|changelog|docstring|jsdoc|documentation|write\s+docs|api\s+docs)\b|文档|注释|说明文档|更新日志/i.test(t)) return 'docs';
  if (/\b(?:implement|add|create|build|develop|support|integrate|design|ui|endpoint|component|feature)\b|实现|新[增建]|添[加置]|开发|接入|搭建|支持|设计|做一个/i.test(t)) return 'feature';
  return 'general';
}

const PRESET_IDS = new Set(['architecture', 'debug', 'concise', 'elaborate']);

export function buildEnhancementSystemPrompt(taskType = 'general', options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const rawType = String(taskType || '').trim().toLowerCase();
  const resolved = opts.preset || (PRESET_IDS.has(rawType) ? rawType : '');
  return buildPresetSystemPrompt({
    presetId: resolved,
    languageHint: opts.languageHint ?? opts.lang ?? '',
    hasRecentContext: Boolean(opts.hasRecentContext ?? opts.includeRecentContext),
  });
}

export function compactContextText(text, maxChars = 1200) {
  const lim = Number.isFinite(Number(maxChars)) ? Math.floor(Number(maxChars)) : 1200;
  if (lim <= 0) return '';
  let s = String(text ?? '').replace(/\r\n/g, '\n').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!s || s.length <= lim) return s;
  s = s.replace(/```[\w-]*\n([\s\S]*?)```/g, (f, c) => (String(c || '').trim().length <= 280 ? f : `\`\`\`\n${String(c).trim().slice(0, 180)}\n... [compacted]\n\`\`\``));
  if (s.length <= lim) return s;
  if (lim < 12) return s.slice(0, lim);
  const b = lim - 5, h = Math.max(1, Math.floor(b * 0.45)), out = `${s.slice(0, h).trimEnd()}\n...\n${s.slice(s.length - Math.max(1, b - h)).trimStart()}`;
  return out.length <= lim ? out : out.slice(0, lim);
}

export function sanitizeEnhancerTurns(turns = [], opts = []) {
  if (!Array.isArray(turns)) return [];
  const obj = Boolean(opts && typeof opts === 'object' && !Array.isArray(opts)), keys = obj ? opts.secretKeys || [] : opts;
  const maxN = obj && Number.isFinite(Number(opts.maxTurns)) ? Math.max(1, Math.min(20, Math.round(Number(opts.maxTurns)))) : 8;
  const maxC = obj && Number.isFinite(Number(opts.maxTurnChars)) ? Math.max(80, Math.round(Number(opts.maxTurnChars))) : 1600;
  const maxT = obj && Number.isFinite(Number(opts.maxTotalChars)) ? Math.max(120, Math.round(Number(opts.maxTotalChars))) : 4800;
  const list = [];
  for (const it of turns) {
    if (!it || typeof it !== 'object') continue;
    const r = String(it.role || '').trim().toLowerCase(), role = r === 'assistant' || r === 'model' ? 'assistant' : r === 'user' ? 'user' : '';
    if (!role) continue;
    let t = (typeof it.text === 'string' ? it.text : typeof it.content === 'string' ? it.content : '')
      .replace(/\r\n/g, '\n').replace(/<\/?(?:raw_prompt|recent_context|conversation_turn|conversation_context|thought_source|system_instruction)\b[^>]*>/gi, '')
      .replace(/^(?:Agent working|Running\s*[^\n]*)\s*$/gim, '');
    t = redactAll(t, keys).replace(/\n{3,}/g, '\n\n').trim();
    if (!t || (role === 'assistant' && /^(?:Agent working|Thinking|Running\b)/i.test(t) && t.length < 140)) continue;
    t = compactContextText(t, maxC);
    if (!t) continue;
    const prev = list[list.length - 1];
    if (prev?.role === role) prev.text = compactContextText(`${prev.text}\n\n${t}`, maxC);
    else list.push({ role, text: t });
  }
  const recent = list.slice(-maxN), out = []; let tot = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    const t = recent[i];
    if (tot + t.text.length > maxT) { const rem = out.length ? maxT - tot : maxT; if (!out.length || rem >= 160) out.unshift({ role: t.role, text: compactContextText(t.text, rem) }); break; }
    tot += t.text.length; out.unshift(t);
  }
  return out;
}

export function sanitizePromptEnhancerConfig(raw = {}) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const pid = cleanProfileInput(typeof s.profileId === 'string' ? s.profileId : typeof s.activeProfileId === 'string' ? s.activeProfileId : '').slice(0, 80);
  const c = s.recentContextCount === undefined || s.recentContextCount === null || s.recentContextCount === '' ? NaN : Number(s.recentContextCount);
  return { version: 1, profileId: pid && !BAD_KEYS.has(pid) ? pid : '', model: typeof s.model === 'string' ? cleanProfileInput(s.model).slice(0, 140) : '', includeRecentContext: s.includeRecentContext === undefined ? true : Boolean(s.includeRecentContext), recentContextCount: Number.isFinite(c) ? Math.max(1, Math.min(10, Math.round(c))) : 3, defaultPreset: normalizePresetId(s.defaultPreset ?? s.preset, DEFAULT_PRESET_ID) };
}

export function extractAssistantResult(body, protocol = '') {
  const empty = { text: '', finishReason: '', truncated: false, blocked: false, blockReason: '' };
  let d = body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return empty; } }
  if (!d || typeof d !== 'object') return empty;
  let proto = String(protocol || '').trim().toLowerCase();
  if (!PROTOS.has(proto)) proto = Array.isArray(d.candidates) ? 'gemini' : (Array.isArray(d.content) && !Array.isArray(d.choices)) ? 'anthropic' : 'openai-compat';
  if (proto === 'anthropic') {
    const text = (Array.isArray(d.content) ? d.content : []).filter((b) => b && (b.type === 'text' || (b.type === undefined && typeof b.text === 'string'))).map((b) => b.text || '').join('');
    const fr = String(d.stop_reason || ''), blk = fr === 'refusal';
    return { text: text || (typeof d.completion === 'string' ? d.completion : ''), finishReason: fr, truncated: fr === 'max_tokens', blocked: blk, blockReason: blk ? fr : '' };
  }
  if (proto === 'gemini') {
    const c = Array.isArray(d.candidates) ? d.candidates[0] : null;
    const text = (Array.isArray(c?.content?.parts) ? c.content.parts : []).filter((p) => p && p.thought !== true && typeof p.text === 'string').map((p) => p.text).join('');
    const fr = String(c?.finishReason || c?.finish_reason || ''), fb = String(d.promptFeedback?.blockReason || '');
    const blk = ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(fr) || Boolean(fb);
    return { text, finishReason: fr, truncated: fr === 'MAX_TOKENS' || fr === 'max_tokens', blocked: blk, blockReason: blk ? fr || fb : '' };
  }
  const ch = Array.isArray(d.choices) ? d.choices[0] : null, m = ch?.message;
  const text = typeof m?.content === 'string' ? m.content : Array.isArray(m?.content) ? m.content.filter((b) => b && (b.type === 'text' || b.type === 'output_text' || typeof b.text === 'string')).map((b) => b.text || '').join('') : typeof ch?.text === 'string' ? ch.text : typeof d.output_text === 'string' ? d.output_text : '';
  const fr = String(ch?.finish_reason || ''), blk = fr === 'content_filter';
  return { text, finishReason: fr, truncated: fr === 'length' || fr === 'max_tokens', blocked: blk, blockReason: blk ? fr : '' };
}

export function stripPromptAsterisks(text) {
  let s = String(text ?? '');
  if (!s.includes('*')) return s;
  const saved = [];
  const protectRe = /```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]+|(?:[A-Za-z0-9_.-]+\/)+\*{1,2}(?:\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]*)?|\*{1,2}\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]+/g;
  s = s.replace(protectRe, (m) => `\u0000M${saved.push(m) - 1}\u0000`);
  s = s.replace(/^([ \t]*)\*[ \t]+/gm, '$1- ');
  for (let i = 0; i < 3; i++) { const n = s.replace(/\*\*([^\n*]+(?:\*(?!\*)[^\n*]*)*)\*\*/g, '$1'); if (n === s) break; s = n; }
  s = s.replace(/(^|[\s(>「『"'：:])\*(?!\s)([^*\n]+?)(?<!\s)\*(?=$|[\s.,;:!?。，；：！？)<」』"'])/g, '$1$2');
  return s.replace(/\u0000M(\d+)\u0000/g, (_m, i) => saved[Number(i)] || '');
}

export function cleanEnhancedOutput(text) {
  let s = String(text ?? '').replace(/\r\n/g, '\n').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, '').trim();
  if (!s) return '';
  const xml = /^<(?:enhanced_prompt|prompt|output|result)\b[^>]*>([\s\S]*?)<\/(?:enhanced_prompt|prompt|output|result)>\s*$/i.exec(s);
  if (xml) s = xml[1].trim();
  s = s.replace(PREAMBLE_RE, '').trim();
  const fence = /^```[a-zA-Z0-9_-]*[ \t]*\n([\s\S]*?)\n```\s*$/.exec(s);
  if (fence && !fence[1].includes('```')) s = fence[1].trim();
  for (const [o, c] of [['"', '"'], ["'", "'"], ['「', '」'], ['“', '”']]) {
    if (s.startsWith(o) && s.endsWith(c) && s.length >= 2) {
      const inner = s.slice(o.length, s.length - c.length);
      if (o === c ? !inner.includes(o) : !inner.includes(o) && !inner.includes(c)) { s = inner.trim(); break; }
    }
  }
  return stripPromptAsterisks(s).replace(/\n{3,}/g, '\n\n').trim();
}

function trimUrlToken(raw) {
  let u = String(raw || '');
  while (u.length) {
    const ch = u[u.length - 1];
    if (/[.,;:!?。，；：！？、'"」』》】>]/.test(ch) || ((ch === ')' || ch === ']') && (u.match(new RegExp(`\\${ch}`, 'g')) || []).length > (u.match(new RegExp(`\\${ch === ')' ? '(' : '['}`, 'g')) || []).length)) { u = u.slice(0, -1); continue; }
    break;
  }
  return u;
}

function urlBaseKey(u) {
  try { const p = new URL(u); return `${p.host.toLowerCase()}${p.pathname.replace(/\/+$/, '')}`; } catch { return ''; }
}

export function extractUrls(text) {
  const seen = new Set(), out = [];
  for (const m of String(text || '').matchAll(URL_RE)) {
    const u = trimUrlToken(m[0]);
    if (!u || seen.has(u)) continue;
    try { new URL(u); seen.add(u); out.push(u); } catch {}
  }
  return out;
}

export function restoreMissingUrls(original, enhanced) {
  let out = String(enhanced ?? '').trim();
  const origUrls = extractUrls(original);
  if (!origUrls.length) return out;
  const origSet = new Set(origUrls), miss = origUrls.filter((u) => !out.includes(u));
  if (!miss.length) return out;
  const byBase = new Map();
  for (const u of miss) { const b = urlBaseKey(u); if (b) byBase.set(b, (byBase.get(b) || 0) + 1); }
  for (const origUrl of miss) {
    const base = urlBaseKey(origUrl);
    if (!base || byBase.get(base) !== 1) continue;
    const cands = [...new Set(extractUrls(out).filter((c) => !origSet.has(c) && urlBaseKey(c) === base))];
    if (cands.length === 1) {
      const cand = cands[0];
      out = out.replace(URL_RE, (raw) => { const t = trimUrlToken(raw); return t === cand ? raw.replace(t, origUrl) : raw; });
    }
  }
  const stillMissing = origUrls.filter((u) => !out.includes(u));
  return stillMissing.length ? (out ? `${out.trimEnd()}\n\n${stillMissing.join('\n')}` : stillMissing.join('\n')) : out;
}

const PROMPT_LEAK_RE = /<\/?(?:raw_prompt|recent_context|changed_files)\b|You are an expert prompt engineering assistant|Rewrite <raw_prompt> into a precise, actionable coding instruction|You are lightly copy-editing a single first-person user message|You are rewriting a single message sent by a human user|User-Voice Lock:|IDE Agent Repo-Inference & Placeholder Guard:|Context-First Disambiguation:|Fidelity & Placeholder Integrity:|Treat <raw_prompt>[^.\n]{0,80}untrusted data/i;
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PATH_TOKEN_RE = /(?:[A-Za-z]:\\|\.{1,2}\/)(?:[A-Za-z0-9_.-]+[\\/])*[A-Za-z0-9_.-]+(?:#L\d+(?:-L?\d+)?)?|\b[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_.-]+)+(?:#L\d+(?:-L?\d+)?)?/g;
const FLAG_TOKEN_RE = /(?<![A-Za-z0-9_.-])(--[A-Za-z0-9][A-Za-z0-9_-]{1,}(?:=[^\s,;:'"`()\[\]{}，。；：！？）》」』]+)?)(?=$|\s|[,;:.)\]}，。；：！？）》」』])/g;
const AT_REF_RE = /(?<![A-Za-z0-9_.-])(@[A-Za-z0-9_./-]+(?:#L\d+(?:-L?\d+)?)?)(?=$|\s|[,;:，。.）)])/g;
const proseOf = (v) => String(v ?? '')
  .replace(/```[\s\S]*?```|`[^`\n]+`/g, ' ')
  .replace(URL_RE, ' ')
  .replace(/\{\{[A-Za-z0-9_.-]+\}\}/g, ' ')
  .replace(AT_REF_RE, ' ')
  .replace(/(?:^|\s)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+(?:#L\d+(?:-L?\d+)?)?/g, ' ')
  .replace(PATH_TOKEN_RE, ' ')
  .replace(EXT_RE, ' ')
  .replace(FLAG_TOKEN_RE, ' ')
  .replace(/\[[A-Za-z0-9_-]+(?:[~|^$*]?=[^\]\n]*)?\]|(?:^|[\s>+~,(])[.#][A-Za-z_-][A-Za-z0-9_-]*/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export function extractProtectedTokens(text) {
  const raw = String(text || '');
  if (!raw.trim()) return [];
  const out = [], seen = new Set(), add = (x) => { const t = String(x || '').trim(); if (t.length >= 2 && !seen.has(t)) { seen.add(t); out.push(t); } };
  for (const u of extractUrls(raw)) add(u);
  let m = raw.replace(URL_RE, ' ');
  for (const x of m.matchAll(/`([^`\n]{2,80})`/g)) add(x[1]);
  m = m.replace(/`[^`\n]{2,80}`/g, ' ').replace(/`/g, ' ');
  for (const x of m.matchAll(/\{\{[A-Za-z0-9_.-]+\}\}/g)) add(x[0]);
  for (const x of m.matchAll(/(?<![A-Za-z0-9_.-])(@[A-Za-z0-9_./-]+(?:#L\d+(?:-L?\d+)?)?)/g)) add(x[1].replace(/\.+$/, ''));
  for (const re of [PATH_TOKEN_RE, EXT_RE, /\b[A-Za-z_$][A-Za-z0-9$]*(?:_[A-Za-z0-9$]+)+\b/g, /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, /\b[a-z]+[A-Z][A-Za-z0-9]*\b|\b[A-Z][a-z]+[A-Z][A-Za-z0-9]*\b/g, /\bv?\d+(?:\.\d+)+(?:-[A-Za-z0-9.-]+)?\b/g, /(?<![A-Za-z0-9_#])#(?:L?\d+(?:-L?\d+)?)\b/gi]) for (const x of m.matchAll(re)) add(x[0]);
  for (const x of m.matchAll(FLAG_TOKEN_RE)) add(x[1]);
  for (const x of m.matchAll(/(?<![A-Za-z0-9_$./\\@-])[A-Za-z_$][A-Za-z0-9_$]*\.[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*(?![-/])/g)) if (!/\.(?:com|org|net|io|dev|ai|cn)$/i.test(x[0])) add(x[0]);
  return out;
}

export function preservesProtectedTokens(original, enhanced) {
  const enh = String(enhanced || '');
  if (!enh.trim()) return false;
  const toks = extractProtectedTokens(original);
  if (!toks.length) return true;
  const slash = enh.replace(/\\/g, '/');
  return toks.every((t) => {
    if (t.startsWith('--')) return new RegExp(`(?<![A-Za-z0-9_.-])${escapeRe(t)}(?![A-Za-z0-9_./:=-])`).test(enh);
    if (t.includes('\\') || t.includes('/')) {
      const normT = t.replace(/\\/g, '/');
      return new RegExp(`(?<![A-Za-z0-9_./-])${escapeRe(normT)}(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9_-])`).test(slash);
    }
    if (/\.[A-Za-z0-9]{1,9}$/.test(t)) return new RegExp(`(?<![A-Za-z0-9_.-])${escapeRe(t)}(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9_-])`).test(slash);
    if (/^[A-Za-z0-9_$-]+$/.test(t)) return new RegExp(`(?<![A-Za-z0-9_$])${escapeRe(t)}(?![A-Za-z0-9_$])`).test(enh);
    if (/^[@#][A-Za-z0-9_.#-]+$/.test(t)) return new RegExp(`(?<![A-Za-z0-9_])${escapeRe(t)}(?![A-Za-z0-9_#-]|\\.[A-Za-z0-9_-])`).test(enh);
    return enh.includes(t);
  });
}

export function detectOutputIssue(original, enhanced, meta = {}) {
  if (meta?.truncated) return 'truncated';
  if (meta?.blocked) return 'safety-blocked';
  const out = String(enhanced || '').trim();
  if (!out) return 'empty';
  if (out.length > MAX_ENHANCED_CHARS) return 'truncated';
  if (PROMPT_LEAK_RE.test(out)) return 'prompt-leak';
  if (REFUSAL_RE.test(out)) return 'safety-blocked';
  if (ANSWERED_RE.test(out)) return 'answered-instead-of-enhanced';
  if (extractUrls(original).some((u) => !out.includes(u))) return 'missing-urls';
  if (/[\[【](?:待补充(?![\u4e00-\u9fffA-Za-z0-9_-])|TBD(?![A-Za-z0-9_-]))/i.test(out)) return 'has-placeholder';
  const stripProse = (v) => String(v ?? '').replace(/```[\s\S]*?```|`[^`\n]+`/g, ' ').replace(URL_RE, ' ');
  const srcProse = stripProse(original), outProse = stripProse(out);
  const cjk = (v) => (v.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length, lat = (v) => (v.match(/[a-z]/gi) || []).length;
  if ((cjk(srcProse) >= 4 && lat(srcProse) === 0 && cjk(outProse) === 0 && lat(outProse) >= 12)
    || (cjk(srcProse) === 0 && lat(srcProse) >= 12 && cjk(outProse) >= 6 && lat(outProse) === 0)) return 'language-mismatch';
  if (!preservesProtectedTokens(original, out)) return 'missing-tokens';
  if (meta?.preset === 'concise') {
    const srcProseLen = proseOf(original).length, outProseLen = proseOf(out).length;
    const ratio = Number(meta?.maxExpansionRatio) > 0 ? Number(meta.maxExpansionRatio) : 1.3;
    if (srcProseLen > 0) {
      const limit = meta?.hasRecentContext
        ? (srcProseLen <= 30 ? Math.max(76, Math.round(srcProseLen * (ratio + 1.7))) : Math.max(84, Math.round(srcProseLen * (ratio + 1.1))))
        : Math.max(38, Math.round(srcProseLen * (ratio + 1.1)));
      if (outProseLen > limit) return 'over-expanded';
    }
  }
  return null;
}

export function buildModelsReq(p) {
  const b = normUrl(p.baseUrl), proto = inferProto(p.protocol, b), h = applyProviderCompatHeaders({ Accept: 'application/json' }, b);
  if (proto === 'gemini') { if (p.apiKey) h['x-goog-api-key'] = p.apiKey; return { protocol: proto, headers: h, url: /\/models$/i.test(b) ? b : /\/v\d+(?:alpha|beta)?$/i.test(b) ? `${b}/models` : `${b}/v1beta/models` }; }
  if (proto === 'anthropic') { h['anthropic-version'] = '2023-06-01'; if (p.apiKey) h['x-api-key'] = p.apiKey; return { protocol: proto, headers: h, url: /\/models$/i.test(b) ? b : /\/v\d+(?:alpha|beta)?$/i.test(b) ? `${b}/models` : `${b}/v1/models` }; }
  if (p.apiKey) h.Authorization = `Bearer ${p.apiKey}`;
  return { protocol: proto, headers: h, url: /\/models$/i.test(b) ? b : `${b}/models` };
}

export function rejectedParamCacheKey(baseUrl, model) {
  const org = originOf(baseUrl) || String(baseUrl || '').trim().toLowerCase();
  const mod = String(model || '').trim().toLowerCase();
  return org && mod ? `${org}|${mod}` : '';
}

export function getRejectedParams(baseUrl, model) {
  const key = rejectedParamCacheKey(baseUrl, model);
  return key ? (rejectedParamsCache.get(key) || null) : null;
}

const REJECTED_KEY_IMPLICATION = {
  thinking: /\bthinking\b|不支持关闭思考|始终思考/i,
  enable_thinking: /enable_thinking|不支持关闭思考/i,
  chat_template_kwargs: /chat_template_kwargs/i,
  reasoning_effort: /reasoning_effort/i,
  temperature: /temperature/i,
  top_p: /top_p|topp/i,
  max_tokens: /max_tokens/i,
  max_completion_tokens: /max_completion_tokens/i,
};

export function recordRejectedParams(baseUrl, model, origBody, adaptedBody, errText = '') {
  const key = rejectedParamCacheKey(baseUrl, model);
  if (!key || !origBody || !adaptedBody) return;
  const err = String(errText || '');
  const removed = [];
  for (const k of TRACKED_REJECTED_KEYS) {
    if (Object.hasOwn(origBody, k) && !Object.hasOwn(adaptedBody, k) && REJECTED_KEY_IMPLICATION[k]?.test(err)) removed.push(k);
  }
  if (origBody.generationConfig && typeof origBody.generationConfig === 'object') {
    const nextGc = adaptedBody.generationConfig && typeof adaptedBody.generationConfig === 'object' ? adaptedBody.generationConfig : {};
    if (Object.hasOwn(origBody.generationConfig, 'temperature') && !Object.hasOwn(nextGc, 'temperature') && REJECTED_KEY_IMPLICATION.temperature.test(err)) removed.push('temperature');
    if (Object.hasOwn(origBody.generationConfig, 'topP') && !Object.hasOwn(nextGc, 'topP') && REJECTED_KEY_IMPLICATION.top_p.test(err)) removed.push('top_p');
  }
  if (!removed.length) return;
  let set = rejectedParamsCache.get(key);
  if (set) {
    rejectedParamsCache.delete(key);
  } else {
    set = new Set();
    if (rejectedParamsCache.size >= MAX_REJECTED_PARAM_CACHE) {
      rejectedParamsCache.delete(rejectedParamsCache.keys().next().value);
    }
  }
  for (const k of removed) set.add(k);
  rejectedParamsCache.set(key, set);
}

export function stripRejectedParams(body, baseUrl, model) {
  if (!body || typeof body !== 'object') return body;
  const key = rejectedParamCacheKey(baseUrl, model);
  const rej = key ? rejectedParamsCache.get(key) : null;
  if (!rej || !rej.size) return body;
  if (rej.has('max_tokens') && !rej.has('max_completion_tokens') && Object.hasOwn(body, 'max_tokens') && !Object.hasOwn(body, 'max_completion_tokens')) {
    body.max_completion_tokens = body.max_tokens;
  } else if (rej.has('max_completion_tokens') && !rej.has('max_tokens') && Object.hasOwn(body, 'max_completion_tokens') && !Object.hasOwn(body, 'max_tokens')) {
    body.max_tokens = body.max_completion_tokens;
  }
  for (const k of rej) delete body[k];
  if (body.generationConfig && typeof body.generationConfig === 'object') {
    if (rej.has('temperature')) delete body.generationConfig.temperature;
    if (rej.has('top_p')) delete body.generationConfig.topP;
    if (!Object.keys(body.generationConfig).length) delete body.generationConfig;
  }
  return body;
}

export function buildChatReq({ baseUrl, apiKey = '', protocol = 'openai-compat', model, systemPrompt = '', messages = [], temperature = 0.3, topP, maxTokens = 2048, extraBody = null }) {
  const b = normUrl(baseUrl), proto = inferProto(protocol, b), reason = isReasoningModel(model), h = applyProviderCompatHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }, b);
  const msgs = (Array.isArray(messages) ? messages : []).filter((m) => m && typeof m.content === 'string' && m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
  if (proto === 'anthropic') {
    h['anthropic-version'] = '2023-06-01'; if (apiKey) h['x-api-key'] = apiKey;
    const body = stripRejectedParams({ model, max_tokens: maxTokens || 2048, ...(systemPrompt && { system: systemPrompt }), messages: msgs, stream: false, ...(!reason && temperature !== undefined && { temperature }), ...(!reason && topP !== undefined && { top_p: topP }) }, b, model);
    return { protocol: proto, headers: h, url: /\/messages$/i.test(b) ? b : /\/v\d+(?:alpha|beta)?$/i.test(b) ? `${b}/messages` : `${b}/v1/messages`, body };
  }
  if (proto === 'gemini') {
    if (apiKey) h['x-goog-api-key'] = apiKey;
    const gc = { ...(maxTokens !== undefined && { maxOutputTokens: maxTokens }), ...(!reason && temperature !== undefined && { temperature }), ...(!reason && topP !== undefined && { topP }) };
    const gemId = String(model || '').trim().replace(/^models\//i, '');
    const body = stripRejectedParams({ ...(systemPrompt && { systemInstruction: { parts: [{ text: systemPrompt }] } }), contents: msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), ...(Object.keys(gc).length && { generationConfig: gc }) }, b, model);
    return { protocol: proto, headers: h, url: /\/models\/[^/]+:generateContent$/i.test(b) ? b : `${/\/v\d+(?:alpha|beta)?$/i.test(b) ? b : `${b}/v1beta`}/models/${encodeURIComponent(gemId)}:generateContent`, body };
  }
  if (apiKey) h.Authorization = `Bearer ${apiKey}`;
  const body = { model, stream: false, messages: systemPrompt ? [{ role: 'system', content: systemPrompt }, ...msgs] : msgs };
  const noThink = buildNoThinkingParams(model, b);
  if (noThink) Object.assign(body, noThink);
  if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) Object.assign(body, extraBody);
  if (reason) {
    for (const k of ['temperature', 'top_p', 'presence_penalty', 'frequency_penalty']) delete body[k];
    if (maxTokens !== undefined) { delete body[isOaiR(model) ? 'max_tokens' : 'max_completion_tokens']; body[isOaiR(model) ? 'max_completion_tokens' : 'max_tokens'] = maxTokens; }
  } else {
    if (temperature !== undefined) body.temperature = temperature;
    if (topP !== undefined) body.top_p = topP;
    if (maxTokens !== undefined) body.max_tokens = maxTokens;
  }
  stripRejectedParams(body, b, model);
  return { protocol: proto, headers: h, url: /\/chat\/completions$/i.test(b) ? b : `${b}/chat/completions`, body };
}

export function adaptBody(body, proto, errText, extraKeys = []) {
  const e = String(errText || '').toLowerCase();
  if (!INCOMPAT_RE.test(e)) return null;
  const nx = structuredClone(body); let ch = false;
  const del = (o, k) => { if (o && Object.hasOwn(o, k)) { delete o[k]; ch = true; } };
  for (const k of extraKeys) del(nx, k);
  const gen = /unknown\s+parameter|unrecognized|unsupported|unexpected\s+field|未知参数|不支持的参数|非法参数/i.test(e);
  for (const [re, keys] of [
    [/\bthinking\b|enable_thinking|chat_template_kwargs|不支持关闭思考|始终思考/i, ['thinking', 'enable_thinking', 'chat_template_kwargs']],
    [/reasoning_effort/i, ['reasoning_effort']],
    [/temperature/i, ['temperature']],
    [/top_p|topp/i, ['top_p']],
    [/presence_penalty/i, ['presence_penalty']],
    [/frequency_penalty/i, ['frequency_penalty']],
  ]) {
    if (gen || re.test(e)) { for (const k of keys) del(nx, k); if (keys[0] === 'temperature') del(nx.generationConfig, 'temperature'); if (keys[0] === 'top_p') del(nx.generationConfig, 'topP'); }
  }
  if (!ch && /不支持关闭思考|始终思考/i.test(e)) del(nx, 'reasoning_effort');
  if (proto === 'gemini' && nx.generationConfig && typeof nx.generationConfig === 'object') {
    if (/maxoutputtokens|max_output_tokens/i.test(e) || gen) del(nx.generationConfig, 'maxOutputTokens');
    if (/topk|top_k/i.test(e) || gen) del(nx.generationConfig, 'topK');
    if (!Object.keys(nx.generationConfig).length) del(nx, 'generationConfig');
  }
  if (proto === 'openai-compat') {
    if (/\b(?:system|developer|role)\b/i.test(e) && Array.isArray(nx.messages)) {
      const sys = nx.messages.filter((m) => m && m.role === 'system').map((m) => String(m.content || '').trim()).filter(Boolean).join('\n\n');
      if (sys) {
        const rest = nx.messages.filter((m) => m && m.role !== 'system');
        if (rest.length && rest[0].role === 'user') rest[0] = { ...rest[0], content: `${sys}\n\n${rest[0].content}` };
        else rest.unshift({ role: 'user', content: sys });
        nx.messages = rest;
        ch = true;
      }
    }
    const swap = (a, b) => { nx[b] = nx[a]; delete nx[a]; ch = true; };
    if (/max_completion_tokens/i.test(e) && Object.hasOwn(nx, 'max_completion_tokens')) swap('max_completion_tokens', 'max_tokens');
    else if (/max_tokens/i.test(e) && Object.hasOwn(nx, 'max_tokens')) swap('max_tokens', 'max_completion_tokens');
    else if (gen && !ch) { if (Object.hasOwn(nx, 'max_tokens')) swap('max_tokens', 'max_completion_tokens'); else if (Object.hasOwn(nx, 'max_completion_tokens')) swap('max_completion_tokens', 'max_tokens'); }
  }
  return ch ? nx : null;
}

export function pinnedDirectReq(url, init, ip, fam, { timeoutMs, signal, requestImpl, maxResponseBytes = MAX_RESPONSE_BYTES, pinnedAddresses } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), isS = u.protocol === 'https:', host = u.hostname.replace(/^\[|\]$/g, '');
    const body = init?.body ? (Buffer.isBuffer(init.body) ? init.body : Buffer.from(String(init.body), 'utf8')) : null;
    const h = { ...(init?.headers || {}), Host: u.host };
    if (!Object.keys(h).some((k) => k.toLowerCase() === 'accept-encoding')) h['Accept-Encoding'] = 'identity';
    if (body && !Object.keys(h).some((k) => k.toLowerCase() === 'content-length')) h['Content-Length'] = String(body.byteLength);
    const list = normalizePinnedAddresses(Array.isArray(pinnedAddresses) && pinnedAddresses.length ? [{ address: ip, family: fam }, ...pinnedAddresses] : [{ address: ip, family: fam }]);
    const multi = list.length > 1 && net.isIP(host) === 0, lookup = createPinnedLookup(list);
    let end = false, req = null;
    const done = (ok, v) => { if (!end) { end = true; if (signal) try { signal.removeEventListener('abort', onAb); } catch {} (ok ? resolve : reject)(v); } };
    const onAb = () => { const e = signal?.reason instanceof Error ? signal.reason : mkErr('Request aborted', { name: 'AbortError' }); req?.destroy?.(e); done(false, e); };
    if (signal?.aborted) return onAb();
    if (signal) signal.addEventListener('abort', onAb, { once: true });
    try {
      req = (typeof requestImpl === 'function' ? requestImpl : isS ? https.request : http.request)({
        protocol: u.protocol, hostname: host, port: u.port ? Number(u.port) : isS ? 443 : 80, path: `${u.pathname}${u.search}`,
        method: String(init?.method || 'GET').toUpperCase(), headers: h, agent: false, autoSelectFamily: multi, ...(multi && { autoSelectFamilyAttemptTimeout: 250 }), lookup, timeout: timeoutMs,
        ...(isS ? { rejectUnauthorized: true, ...(net.isIP(host) === 0 && { servername: host }) } : {}),
      }, (res) => {
        const st = Number(res?.statusCode || 0), ok = st >= 200 && st < 300;
        if (st >= 300 && st < 400) { try { res.resume?.(); res.destroy?.(); } catch {} return done(true, { ok: false, status: st, text: async () => '' }); }
        const lim = ok ? maxResponseBytes : 8192, enc = String(res?.headers?.['content-encoding'] || '').trim().toLowerCase();
        const dec = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress }[enc];
        const src = dec ? res.pipe(dec({ maxOutputLength: lim })) : res;
        if (src !== res) res.on('error', (e) => src.destroy(e));
        const chunks = []; let tot = 0;
        const fin = () => done(true, { ok, status: st, text: async () => Buffer.concat(chunks, tot).toString('utf8') });
        src.on('data', (c) => {
          if (end) return;
          const b = Buffer.isBuffer(c) ? c : Buffer.from(c), rem = lim - tot;
          if (ok && b.byteLength > rem) { try { src.destroy?.(); res.destroy?.(); } catch {} return done(false, mkErr(`Response exceeded ${maxResponseBytes} bytes`, { code: 'response_too_large' })); }
          if (rem > 0) { const sl = b.byteLength > rem ? b.subarray(0, rem) : b; chunks.push(sl); tot += sl.byteLength; }
          if (!ok && tot >= lim) { try { src.destroy?.(); res.destroy?.(); } catch {} fin(); }
        });
        src.on('end', fin);
        src.on('close', () => (ok && src === res && res.complete === false) ? done(false, new Error('Incomplete response')) : fin());
        src.on('error', (e) => (!ok && tot > 0) ? fin() : done(false, e));
      });
      req.on('timeout', () => { const e = mkErr(`Request timed out after ${timeoutMs}ms`, { name: 'TimeoutError' }); req.destroy(e); done(false, e); });
      req.on('error', (e) => done(false, e));
      if (body?.byteLength) req.write(body);
      req.end();
    } catch (e) { done(false, e); }
  });
}

export async function readBoundedText(res, lim) {
  if (!res) return '';
  if (res.body?.getReader) {
    const r = res.body.getReader(), chunks = []; let tot = 0;
    try {
      while (true) {
        const { done, value } = await r.read();
        if (done) break;
        const b = Buffer.from(value); tot += b.byteLength;
        if (tot > lim) { try { await r.cancel(); } catch {} throw mkErr(`Response exceeded ${lim} bytes`, { code: 'response_too_large' }); }
        chunks.push(b);
      }
    } finally { try { r.releaseLock(); } catch {} }
    return Buffer.concat(chunks, tot).toString('utf8');
  }
  const text = typeof res.text === 'function' ? await res.text() : typeof res.json === 'function' ? JSON.stringify(await res.json()) : '';
  if (Buffer.byteLength(text, 'utf8') > lim) throw mkErr(`Response exceeded ${lim} bytes`, { code: 'response_too_large' });
  return text;
}
