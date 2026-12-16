// 后端服务、Daemon、Sidecar 与 CLI 共享语言解析与模板格式化引擎（L0 纯 CJS，零内部依赖）
'use strict';

const SUPPORTED_SERVICE_LOCALES = Object.freeze([
  'zh-CN',
  'zh-TW',
  'en',
  'ja',
  'ko',
  'es',
  'fr',
  'de',
  'tr',
  'vi',
  'pt-BR',
]);

const NON_CJK_SERVICE_LOCALES = Object.freeze(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);

function normalizeServiceLocale(raw, fallback = 'en') {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
    .split(/[.@]/)[0];
  if (!s || s === 'auto') return fallback;
  if (s === 'en' || s.startsWith('en-')) return 'en';
  if (s === 'ja' || s.startsWith('ja-')) return 'ja';
  if (s === 'ko' || s.startsWith('ko-')) return 'ko';
  if (s === 'es' || s.startsWith('es-')) return 'es';
  if (s === 'fr' || s.startsWith('fr-')) return 'fr';
  if (s === 'de' || s.startsWith('de-')) return 'de';
  if (s === 'tr' || s.startsWith('tr-') || s === 'turkish' || s === 'türkçe' || s === 'turkce') return 'tr';
  if (s === 'vi' || s.startsWith('vi-') || s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
  if (s === 'pt' || s.startsWith('pt-') || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
  if (s === 'yue' || s.startsWith('yue-') || s === 'zh-yue') return 'zh-CN';
  if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(s)) return 'zh-TW';
  if (s === 'zh' || s.startsWith('zh-')) return 'zh-CN';
  return fallback;
}

function detectSystemServiceLocale(opts = {}) {
  const normalize = typeof opts?.normalizeFn === 'function' ? opts.normalizeFn : normalizeServiceLocale;
  const env = opts && opts.env && typeof opts.env === 'object' ? opts.env : process.env;
  if (typeof opts?.systemLocale === 'string' && opts.systemLocale.trim()) {
    return normalize(opts.systemLocale, opts.fallback ?? 'en');
  }
  const envKeys = ['AG_PRISM_LANG', 'AG_PRISM_UI_LANG', 'LC_ALL', 'LC_MESSAGES', 'LANG'];
  for (let i = 0; i < envKeys.length; i += 1) {
    const val = String((env && env[envKeys[i]]) || '').trim();
    if (!val || /^(?:c|posix)(?:[.@]|$)/i.test(val)) continue;
    const norm = normalize(val, '');
    if (norm) return norm;
  }
  if (opts?.skipIntl !== true) {
    try {
      const intlLoc = Intl.DateTimeFormat().resolvedOptions().locale || '';
      if (intlLoc) {
        const norm = normalize(intlLoc, '');
        if (norm) return norm;
      }
    } catch {}
  }
  return normalize(opts?.fallback || 'en', 'en');
}

function readCandidateString(val) {
  if (typeof val === 'function') {
    try {
      const r = val();
      return typeof r === 'string' ? r.trim() : '';
    } catch {
      return '';
    }
  }
  return typeof val === 'string' ? val.trim() : '';
}

function resolveServiceLocale(input = null, fallback = 'en') {
  const safeFallback = normalizeServiceLocale(fallback, 'en');
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return safeFallback;
    if (trimmed.toLowerCase() === 'auto') return detectSystemServiceLocale({ fallback: safeFallback });
    return normalizeServiceLocale(trimmed, safeFallback);
  }
  if (!input || typeof input !== 'object') {
    return safeFallback;
  }

  let sawAuto = Boolean(input.detectSystem);
  const directCandidates = [input.lang, input.locale, input.targetLang];
  for (let i = 0; i < directCandidates.length; i += 1) {
    const cand = readCandidateString(directCandidates[i]);
    if (!cand) continue;
    if (cand.toLowerCase() === 'auto') {
      sawAuto = true;
      continue;
    }
    const norm = normalizeServiceLocale(cand, '');
    if (norm) return norm;
  }

  let cfg = input.config && typeof input.config === 'object' ? input.config : null;
  if (!cfg && typeof input.getConfig === 'function') {
    try {
      const res = input.getConfig();
      if (res && typeof res === 'object') cfg = res;
    } catch {}
  }

  const configCandidates = [
    input.configLanguage,
    input.getLanguage,
    cfg && (cfg.language || cfg.lang),
  ];
  for (let i = 0; i < configCandidates.length; i += 1) {
    const cand = readCandidateString(configCandidates[i]);
    if (!cand) continue;
    if (cand.toLowerCase() === 'auto') {
      sawAuto = true;
      continue;
    }
    const norm = normalizeServiceLocale(cand, '');
    if (norm) return norm;
  }

  if (sawAuto) {
    return detectSystemServiceLocale({
      env: input.env,
      systemLocale: input.systemLocale,
      skipIntl: input.skipIntl,
      fallback: safeFallback,
    });
  }
  return safeFallback;
}

function formatTemplate(template, params = null) {
  const text = String(template == null ? '' : template);
  if (!params || typeof params !== 'object') return text;
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(params, key) && params[key] !== undefined && params[key] !== null) {
      return String(params[key]);
    }
    return match;
  });
}

function pickServiceMessage(catalog, key, langOrOpts = 'en', params = null) {
  const loc = resolveServiceLocale(langOrOpts, 'en');
  const dict = (catalog && catalog[loc]) || (catalog && catalog.en) || {};
  const fallbackDict = (catalog && catalog.en) || {};
  const raw =
    typeof dict[key] === 'string'
      ? dict[key]
      : typeof fallbackDict[key] === 'string'
        ? fallbackDict[key]
        : String(key || '');
  return formatTemplate(raw, params);
}

function createMessageResolver(catalog) {
  return (key, langOrOpts = 'en', params = null) => pickServiceMessage(catalog, key, langOrOpts, params);
}

module.exports = {
  SUPPORTED_SERVICE_LOCALES,
  NON_CJK_SERVICE_LOCALES,
  normalizeServiceLocale,
  detectSystemServiceLocale,
  resolveServiceLocale,
  formatTemplate,
  pickServiceMessage,
  createMessageResolver,
};
