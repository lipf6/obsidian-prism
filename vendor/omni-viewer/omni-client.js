// Obsidian Prism — Omni Native Browser Router, Context Menu & Streaming Workbench Client (Ch2)

(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  const W = root || (typeof window !== 'undefined' ? window : globalThis);
  if (W && W.document && !W.__agPrismOmniDisableAutoBoot) {
    try {
      W.__agPrismOmni?.destroy?.();
    } catch (_) {}
    const instance = api.createOmniClient({ window: W, document: W.document });
    W.__agPrismOmni = instance;
    if (typeof globalThis !== 'undefined') {
      globalThis.__agPrismOmni = instance;
    }
    const initCfg = W.__agPrism?.getState?.()?.cfg || W.__agPrismOmniBootCfg || null;
    const initMeta = W.__agPrismOmniServerMeta || null;
    instance.sync(initCfg, initMeta);
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
  const _urlPathMod = G.__agPrismOmniUrlPath || (typeof module === 'object' && typeof require === 'function' ? require('./omni-url-path.js') : null);
  const _auxOverlayMod = G.__agPrismOmniAuxOverlay || (typeof module === 'object' && typeof require === 'function' ? require('./omni-aux-overlay.js') : null);
  const VERSION = '1.1.1';
  const STYLE_EL_ID = 'ag-prism-omni-css';
  const HL_URL_NAME = 'ag-omni-url';
  const HL_PATH_NAME = 'ag-omni-path';
  const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const REMOTE_AUTH_RE = /^(?:ssh-remote|wsl|dev-container|attached-container|tunnel|codespaces|remote)(?:\+|$|:)/i;
  const REMOTE_URL_RE = /(?:^|[?&#])(?:remoteAuthority|vscodeRemoteAuthority)=([^&#]+)|(?:vscode-remote:|ssh-remote\+|dev-container\+)/i;
  const REMOTE_TITLE_RE = /\[(?:SSH|WSL|Dev Container|Tunnel|Codespaces)(?::|\]|\s)/i;
  function detectRemoteAuthority(win, doc) {
    const w = win || (typeof window !== 'undefined' ? window : null);
    const d = doc || w?.document || null;
    const direct = String(w?.__agPrismRemoteAuthority || '').trim();
    if (direct) return direct;
    const scopeAttr = String(d?.documentElement?.getAttribute?.('data-ag-prism-scope') || '').trim();
    if (/^(?:ssh|remote|wsl|dev-container):/i.test(scopeAttr)) return scopeAttr;
    try {
      const loc = w?.location;
      const href = decodeURIComponent(String((loc?.href || '') + (loc?.search || '')));
      const m = href.match(REMOTE_URL_RE);
      if (m) return m[1] || m[0];
      if (REMOTE_AUTH_RE.test(String(loc?.host || loc?.hostname || ''))) return loc.host || loc.hostname;
    } catch (_) {
      const m = String((w?.location?.href || '') + (w?.location?.search || '')).match(REMOTE_URL_RE);
      if (m) return m[1] || m[0];
    }
    const tm = String(d?.title || '').match(REMOTE_TITLE_RE);
    return tm ? tm[0].replace(/^\[|[\]:\s]+$/g, '') : '';
  }
  const isRemoteWindow = (win, doc) => Boolean(detectRemoteAuthority(win, doc));

  const LANG_INDEX = { 'zh-CN': 0, 'zh-TW': 1, en: 2, ja: 3, ko: 4, es: 5, fr: 6, de: 7, tr: 8, vi: 9, 'pt-BR': 10 };
  const FALLBACK_ROWS = {
    omniOpenBuiltin: ['在右侧面板打开', '在右側面板開啟', 'Open in Side Pane', '右パネルで開く', '오른쪽 패널에서 열기', 'Abrir en panel lateral', 'Ouvrir dans le panneau latéral', 'Im Seitenbereich öffnen', 'Yan panelde aç', 'Mở ở khung bên', 'Abrir no painel lateral'],
    omniOpenPreview: ['在右侧检视台预览', '在右側檢視台預覽', 'Preview in Workbench', 'ワークベンチでプレビュー', '워크벤치에서 미리보기', 'Previsualizar en Workbench', 'Aperçu dans Workbench', 'In Workbench vorschauen', 'Çalışma alanında önizle', 'Xem trong Workbench', 'Visualizar no Workbench'],
    omniOpenExternal: ['使用系统默认程序打开', '使用系統預設程式開啟', 'Open in Default App', '既定のアプリで開く', '기본 앱으로 열기', 'Abrir en app predeterminada', 'Ouvrir avec l’app par défaut', 'In Standard-App öffnen', 'Varsayılan uygulamada aç', 'Mở bằng app mặc định', 'Abrir no app padrão'],
    omniOpenBrowser: ['在系统浏览器中打开', '在系統瀏覽器中開啟', 'Open in System Browser', '標準ブラウザで開く', '시스템 브라우저에서 열기', 'Abrir en el navegador', 'Ouvrir dans le navigateur', 'Im Systembrowser öffnen', 'Sistem tarayıcısında aç', 'Mở bằng trình duyệt', 'Abrir no navegador'],
    omniRevealFolder: ['在文件夹中显示', '在資料夾中顯示', 'Reveal in Folder', 'フォルダに表示', '폴더에서 보기', 'Mostrar en carpeta', 'Afficher dans le dossier', 'Im Ordner anzeigen', 'Klasörde göster', 'Mở trong thư mục', 'Mostrar na pasta'],
    omniInsertMention: ['作为 @引用 填入输入框', '作為 @引用 填入輸入框', 'Insert as @Mention', '@参照として入力欄へ挿入', '@멘션으로 입력창에 삽입', 'Insertar como @mención', 'Insérer comme @mention', 'Als @Erwähnung einfügen', '@Bahsetme olarak ekle', 'Chèn dạng @Mention', 'Inserir como @Menção'],
    omniCopyLink: ['复制链接地址', '複製連結位址', 'Copy Link URL', 'リンクURLをコピー', '링크 URL 복사', 'Copiar enlace', 'Copier le lien', 'Link-URL kopieren', 'Bağlantı adresini kopyala', 'Sao chép URL', 'Copiar link'],
    omniCopyAbsPath: ['复制绝对路径', '複製絕對路徑', 'Copy Absolute Path', '絶対パスをコピー', '절대 경로 복사', 'Copiar ruta absoluta', 'Copier le chemin absolu', 'Absoluten Pfad kopieren', 'Mutlak yolu kopyala', 'Chép đường dẫn tuyệt đối', 'Copiar caminho absoluto'],
    omniCopyRelPath: ['复制相对路径', '複製相對路徑', 'Copy Relative Path', '相対パスをコピー', '상대 경로 복사', 'Copiar ruta relativa', 'Copier le chemin relatif', 'Relativen Pfad kopieren', 'Göreli yolu kopyala', 'Chép đường dẫn tương đối', 'Copiar caminho relativo'],
    omniCopyText: ['复制文本', '複製文字', 'Copy Text', 'テキストをコピー', '텍스트 복사', 'Copiar texto', 'Copier le texte', 'Text kopieren', 'Metni kopyala', 'Sao chép văn bản', 'Copiar texto'],
    omniZoomDiagram: ['放大查看图表', '放大檢視圖表', 'Zoom Diagram', '図を拡大表示', '다이어그램 확대', 'Ampliar diagrama', 'Agrandir le diagramme', 'Diagramm vergrößern', 'Diyagramı yakınlaştır', 'Phóng to sơ đồ', 'Ampliar diagrama'],
    omniViewWorkbench: ['检视台视图', '檢視台檢視', 'Workbench View', 'プレビュー表示', '워크벤치 보기', 'Vista Workbench', 'Vue Workbench', 'Workbench-Ansicht', 'Çalışma alanı görünümü', 'Chế độ Workbench', 'Visão Workbench'],
    omniViewRaw: ['原始视图', '原始檢視', 'Raw View', 'ソース表示', '원본 보기', 'Vista sin formato', 'Vue brute', 'Rohansicht', 'Ham görünüm', 'Xem mã gốc', 'Visão bruta'],
    omniViewPreview: ['预览', '預覽', 'Preview', 'プレビュー', '미리보기', 'Vista previa', 'Aperçu', 'Vorschau', 'Önizleme', 'Xem trước', 'Prévia'],
    omniViewSource: ['源码', '原始碼', 'Source', 'ソース', '소스', 'Código fuente', 'Code source', 'Quelltext', 'Kaynak', 'Mã nguồn', 'Código'],
    omniSandboxIsolated: ['沙盒隔离', '沙盒隔離', 'Sandbox Isolated', 'サンドボックス隔離', '샌드박스 격리', 'Aislado en sandbox', 'Isolé en sandbox', 'Sandbox-isoliert', 'Yalıtılmış sandbox', 'Cách ly sandbox', 'Sandbox isolado'],
    omniCopied: ['已复制', '已複製', 'Copied', 'コピー済', '복사됨', 'Copiado', 'Copié', 'Kopiert', 'Kopyalandı', 'Đã chép', 'Copiado'],
    omniMermaidDiagram: ['Mermaid 图表', 'Mermaid 圖表', 'Mermaid Diagram', 'Mermaid 図', 'Mermaid 다이어그램', 'Diagrama Mermaid', 'Diagramme Mermaid', 'Mermaid-Diagramm', 'Mermaid Diyagramı', 'Sơ đồ Mermaid', 'Diagrama Mermaid'],
    omniMermaidSvg: ['Mermaid SVG 图表', 'Mermaid SVG 圖表', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG', 'Mermaid SVG'],
    omniHintClick: ['单击', '單擊', 'Click', 'クリック', '클릭', 'Clic', 'Clic', 'Klick', 'Tıkla', 'Nhấp', 'Clique'],
    omniHintCtrlClick: ['Ctrl+单击', 'Ctrl+單擊', 'Ctrl+Click', 'Ctrl+クリック', 'Ctrl+클릭', 'Ctrl+Clic', 'Ctrl+Clic', 'Strg+Klick', 'Ctrl+Tıkla', 'Ctrl+Nhấp', 'Ctrl+Clique'],
    omniLargeAutoPreviewSkipped: [
      '文件较大 (>128KB)，已跳过自动预览',
      '檔案較大 (>128KB)，已略過自動預覽',
      'Large file (>128KB), auto-preview skipped',
      '大きなファイル (>128KB) のため自動プレビューを省略',
      '대용량 파일 (>128KB), 자동 미리보기 건너뜀',
      'Archivo grande (>128KB), vista previa omitida',
      'Fichier volumineux (>128KB), aperçu auto ignoré',
      'Große Datei (>128KB), Auto-Vorschau übersprungen',
      'Büyük dosya (>128KB), otomatik önizleme atlandı',
      'Tệp lớn (>128KB), đã bỏ qua xem trước tự động',
      'Arquivo grande (>128KB), prévia automática ignorada',
    ],
  };

  const AUTO_PREVIEW_MAX_BYTES = 128 * 1024;
  const SHALLOW_SKIP_TAGS = new Set(['PRE', 'CODE', 'TEXTAREA', 'SCRIPT', 'STYLE']);

  const PREVIEW_KIND_BY_EXT = {
    mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', mkv: 'video', ogv: 'video',
    mp3: 'audio', wav: 'audio', ogg: 'audio', flac: 'audio', m4a: 'audio', aac: 'audio', opus: 'audio',
    svg: 'svg', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', avif: 'image', bmp: 'image', ico: 'image',
    html: 'html', htm: 'html', xhtml: 'html', pdf: 'pdf',
    csv: 'table', tsv: 'table', jsonl: 'table', ndjson: 'table',
    ttf: 'font', otf: 'font', woff: 'font', woff2: 'font',
    mmd: 'mermaid', mermaid: 'mermaid',
    md: 'markdown', mdx: 'markdown',
    json: 'data', jsonc: 'data', yaml: 'data', yml: 'data',
  };
  const AUX_PANE_ANCHOR_SEL = '[data-testid="aux-pane-split"], [data-side-panel-body], [data-side-panel-maximized]';

  const AUX_SWITCHABLE_EXTS = new Set(Object.keys(PREVIEW_KIND_BY_EXT));
  const AUTO_PREVIEW_EXTS = new Set(['html', 'htm', 'xhtml', 'svg']);

  const KNOWN_FILE_EXTS = new Set([
    ...AUX_SWITCHABLE_EXTS,
    'js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx',
    'json', 'jsonc', 'yaml', 'yml', 'toml', 'ini', 'env', 'conf',
    'md', 'mdx', 'txt', 'log', 'rst', 'css', 'scss', 'less', 'vue', 'svelte',
    'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'lua',
    'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'graphql', 'proto', 'xml', 'lock', 'dockerfile',
  ]);

  const SKIP_WALK_TAGS = new Set([
    'PRE', 'CODE', 'A', 'BUTTON', 'SCRIPT', 'STYLE', 'TEXTAREA',
    'INPUT', 'SELECT', 'OPTION', 'SVG', 'NOSCRIPT', 'IFRAME', 'CANVAS',
  ]);

  const SCAN_CONTAINER_SELECTOR = [
    '[data-testid="planner-response-text"]',
    '[data-testid="agent-response"]',
    '[data-testid="artifact-view"]',
    '[data-testid="background-task-command"]',
    '[data-testid="terminal-output"]',
    '.markdown-body',
    '[data-omni-scan="true"]',
  ].join(', ');

  const STATIC_EXCLUDED_SELECTOR = [
    'pre', 'code', 'a', 'button', 'svg',
    '[contenteditable="true"]',
    '[data-testid="agent-input-box"]',
    '[data-testid="entity-pill"]',
    '.inline-pill',
    '.code-block',
    '.ag-prism-thought-overlay',
    '.ag-prism-thought-chunk',
  '.ag-omni-autolink','.ag-omni-menu','.ag-omni-aux-bar','[data-agy-hans-ui]','#agy-theme-switcher','#agy-theme-menu','#antigravity-quota-widget','#antigravity-translation-audit','#ag-usage-monitor-capsule','#ag-usage-monitor-portal','#ag-office-container-v6','#ag-office-container-v5',
  ].join(', ');
  const STREAMING_EXCLUDED_SELECTOR = '[data-ag-cs-spark-streaming="1"], [data-ag-cs-thought-streaming="1"]';
  const EXCLUDED_ANCESTOR_SELECTOR = `${STATIC_EXCLUDED_SELECTOR}, ${STREAMING_EXCLUDED_SELECTOR}`;

  const FILE_PILL_SELECTOR = [
    '[data-testid="entity-pill"]',
    '.inline-pill',
    '.ag-prism-thought-file-pill',
    'a[href^="file:"]',
    'a[href^="vscode-file:"]',
    'a[href^="antigravity-ide://file"]',
    '[data-testid="attached-context-pill"]',
    '[data-testid="user-message-document-chip"]',
    '[data-testid="artifact-card"]',
    '[data-testid="bubble-artifact-card"]',
    '[data-testid="artifact-row"]',
  ].join(', ');

  const AUX_FILE_VIEW_SELECTOR = [
    '[data-testid="binary-file-no-preview"]',
    '[data-testid="artifact-pdf-no-preview"]',
    '[data-omni-aux-error]',
    '[data-omni-aux-file]',
  ].join(', ');

  const HOST_AUX_ERROR_RE =
    /exceeds the \d+\s*MB display limit|Failed to read file content|Preview is not available for this file type|Unable to display/i;

  const BARE_TOKEN_RE = new RegExp(
    [
      '(https?:\\/\\/[^\\s<>"\'`\\]]+)',
      '\\b(localhost:\\d{2,5}(?:\\/[^\\s<>"\'`\\]]*)?)',
      '\\b([A-Za-z]:[\\\\/](?:[^\\\\/\\s<>"\'|?*:\\r\\n]+[\\\\/])*[^\\\\/\\s<>"\'|?*:\\r\\n]+\\.[A-Za-z0-9]{1,8}(?:#L\\d+(?:-L?\\d+)?|:\\d+(?::\\d+)?)?)',
      '(?<![A-Za-z0-9_@:/.-])((?:\\.{1,2}\\/|~\\/|\\/(?![\\/\\s])|[A-Za-z0-9_.-]+\\/)(?:[A-Za-z0-9_.-]+\\/)*[A-Za-z0-9_.-]+\\.[A-Za-z0-9]{1,8}(?:#L\\d+(?:-L?\\d+)?|:\\d+(?::\\d+)?)?)',
    ].join('|'),
    'g'
  );

  const TRAILING_PUNCT_RE = /[.,;:!?。，；：！？、）】》"'`]+$/;

  function mayContainBareToken(raw) {
    if (!raw || raw.length < 4 || raw.length > 32000) return false;
    const hasSlash = raw.indexOf('/') >= 0;
    const hasDot = raw.indexOf('.') >= 0;
    if (!hasSlash && !hasDot && raw.indexOf('\\') < 0 && raw.indexOf('localhost:') < 0) return false;
    if (hasSlash && (raw.indexOf('http://') >= 0 || raw.indexOf('https://') >= 0)) return true;
    if (raw.indexOf('localhost:') >= 0) return true;
    if (!hasDot || (!hasSlash && raw.indexOf('\\') < 0)) return false;
    for (let i = raw.indexOf('.'); i >= 0; i = raw.indexOf('.', i + 1)) {
      const next = i + 1 < raw.length ? raw.charCodeAt(i + 1) : 0;
      if ((next >= 65 && next <= 90) || (next >= 97 && next <= 122) || (next >= 48 && next <= 57)) return true;
    }
    return false;
  }

  const {
    shortStableHash, normalizeLangCode, splitPathAndLineRange, parseFileUriToPath,
    getFileExt, getBaseName, detectPreviewKind, normalizeSlashes, computeRelativePath,
    isHttpUrl, toFileUri, tokenizeBareText, isPathLike, firstAttr, parseByteSize,
    readFiberFileHint, readFiberSizeHint, matchesShallowHostError, findClosest,
    isMermaidContainer, findMermaidTarget, extractTargetMeta,
  } = _urlPathMod.createOmniUrlPathHelpers({
    SHALLOW_SKIP_TAGS, PREVIEW_KIND_BY_EXT, KNOWN_FILE_EXTS, FILE_PILL_SELECTOR, HOST_AUX_ERROR_RE, BARE_TOKEN_RE, mayContainBareToken, TRAILING_PUNCT_RE,
  });

  const ACC = 'var(--ag-cs-accent,var(--primary,#669DF6))';
  const MONO = 'var(--ag-cs-mono-stack,var(--font-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace))';
  const OMNI_CSS = [
    `:root::highlight(ag-omni-url){color:var(--link,${ACC});text-decoration:underline;text-decoration-color:color-mix(in srgb,${ACC} 46%,transparent)}`,
    `:root::highlight(ag-omni-path){color:${ACC};background-color:color-mix(in srgb,${ACC} 12%,transparent);text-decoration:underline;text-decoration-color:color-mix(in srgb,${ACC} 36%,transparent)}`,
    '[data-ag-omni-hover-token="1"]{cursor:pointer}',
    `.ag-omni-autolink{cursor:pointer;color:var(--link,${ACC});text-decoration:underline;text-decoration-color:color-mix(in srgb,${ACC} 44%,transparent);text-underline-offset:3px;border-radius:var(--ag-cs-r-sm,4px);transition:color .12s ease,background-color .12s ease,text-decoration-color .12s ease}`,
    `.ag-omni-autolink[data-omni-path]{font-family:${MONO};font-size:.92em;padding:0 3px;background:color-mix(in srgb,${ACC} 9%,transparent);text-decoration:none;border:1px solid color-mix(in srgb,${ACC} 22%,transparent)}`,
    `.ag-omni-autolink:hover{background:color-mix(in srgb,${ACC} 16%,transparent);text-decoration-color:${ACC}}`,
    'html[data-ag-cs-motion="off"] .ag-omni-autolink,html[data-ag-cs-motion="off"] .ag-omni-menu,html[data-ag-cs-motion="off"] .ag-omni-mermaid-zoom-btn{transition:none!important;animation:none!important}',
    '.ag-omni-menu{position:fixed;z-index:2147483640;min-width:208px;max-width:300px;padding:5px;border-radius:var(--ag-cs-r-lg,10px);background:var(--ag-cs-popover-bg,var(--card,rgba(23,24,30,.95)));color:var(--foreground,#F2F2F5);border:1px solid var(--ag-cs-border-2,var(--card-border,rgba(255,255,255,.12)));box-shadow:var(--ag-cs-surface-sh,0 14px 36px rgba(0,0,0,.38));backdrop-filter:blur(16px) saturate(140%);-webkit-backdrop-filter:blur(16px) saturate(140%);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:12.5px;line-height:1.35;user-select:none;outline:none}',
    'html[data-ag-cs-style]:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"]) :is(.ag-omni-menu,.ag-prism-omni-menu){backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
    `.ag-omni-menu-header{padding:4px 8px 5px;font-size:11px;color:var(--muted-foreground,rgba(148,163,184,.85));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid var(--ag-cs-border-1,var(--border,rgba(148,163,184,.14)));margin-bottom:4px;font-family:${MONO}}`,
    '.ag-omni-menu-sep{height:1px;margin:4px;background:var(--ag-cs-border-1,var(--border,rgba(148,163,184,.15)))}',
    '.ag-omni-menu-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:6px 9px;border:0;border-radius:var(--ag-cs-r-sm,4px);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
    `.ag-omni-menu-item:hover,.ag-omni-menu-item[data-active="1"]{background:color-mix(in srgb,${ACC} 16%,transparent);color:var(--foreground,inherit)}`,
    `.ag-omni-menu-kbd{font-size:10.5px;color:var(--muted-foreground,inherit);opacity:.78;font-family:${MONO};flex-shrink:0}`,
    '.ag-omni-btn{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 6px;border:1px solid transparent;border-radius:var(--ag-cs-r-sm,4px);background:transparent;color:inherit;font-size:12px;line-height:1;cursor:pointer;opacity:.82}',
    '.ag-omni-btn:hover:not(:disabled){opacity:1;background:var(--ag-cs-hover-wash,color-mix(in srgb,var(--ag-cs-accent,#669DF6) 14%,transparent))}',
    '.ag-omni-btn:disabled{opacity:.32;cursor:default}',
    `.ag-omni-btn[data-active="1"]{opacity:1;background:color-mix(in srgb,${ACC} 18%,transparent);border-color:color-mix(in srgb,${ACC} 38%,transparent)}`,
    '.ag-omni-mermaid-zoom-btn{position:absolute;top:6px;right:6px;z-index:3;height:24px;padding:0 7px;border-radius:var(--ag-cs-r-sm,4px);border:1px solid var(--ag-cs-border-2,rgba(148,163,184,.22));background:var(--ag-cs-popover-bg,var(--card,rgba(20,23,30,.88)));color:var(--foreground,#e2e8f0);font-size:11px;cursor:pointer;opacity:0;transition:opacity .14s ease,background-color .14s ease}',
    '[data-omni-mermaid-box]:hover>.ag-omni-mermaid-zoom-btn,.ag-omni-mermaid-zoom-btn:focus-visible{opacity:.92}',
    `.ag-omni-mermaid-zoom-btn:hover{opacity:1!important;background:color-mix(in srgb,${ACC} 18%,var(--card,#1e293b))}`,
    '.ag-omni-aux-layer{position:fixed;display:flex;flex-direction:column;pointer-events:none;overflow:hidden;z-index:20}',
    '.ag-omni-aux-layer[data-active-mode="workbench"]{background:var(--ag-cs-tonal-0,var(--background,#0B0B0E))}',
    '.ag-omni-hdr-toggle{appearance:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--secondary-foreground,#c4c4ce);opacity:1;cursor:pointer;flex:none;transition:background-color .11s ease,color .11s ease,transform .11s ease}',
    '.ag-omni-hdr-toggle:hover{background:var(--secondary,rgba(255,255,255,.08));color:var(--foreground,#fff)}',
    '.ag-omni-hdr-toggle[data-active="1"]{background:transparent;color:var(--ag-cs-accent,var(--primary,#669DF6))}',
    '.ag-omni-hdr-toggle:active{transform:scale(.95)}',
    '.ag-omni-hdr-toggle svg{width:18px;height:18px;display:block;flex:none}',
    '.ag-omni-aux-overlay{width:100%;flex:1 1 0%;min-height:0;border:0;display:block;pointer-events:auto;background:var(--ag-cs-tonal-0,var(--background,#0B0B0E));opacity:0;transition:opacity 140ms ease}',
    '.ag-omni-aux-overlay[data-wb-ready="1"]{opacity:1}',
    '.ag-omni-aux-overlay[hidden]{display:none!important;pointer-events:none!important}',
  ].join('');

  function createOmniClient(env = {}) {
    const W = env.window || (typeof window !== 'undefined' ? window : globalThis);
    const D = env.document || W?.document || null;

    let enabled = true;
    let linkTarget = 'builtin';
    let serverMeta = null;
    let cachedWorkspaceRoot = '';
    let mounted = false;
    let destroyed = false;

    let rpcSeq = 0;
    let tabSeq = 0;
    const pendingRpc = new Map();
    const processedTextNodes = new WeakSet();
    const createdAutolinks = new Set();
    const decoratedMermaidBoxes = new Set();
    const mountedAuxSwitches = new Set();
    const auxSwitchByHost = new WeakMap();
    const auxSwitchByView = new WeakMap();

    const textNodeTokenMap = new WeakMap();
    const excludedElCache = new WeakMap();
    const highlightedParentCount = new WeakMap();
    const trackedHighlightNodes = new Set();
    let urlHighlight = null;
    let pathHighlight = null;
    let hoverTokenActive = false;
    let hoverTokenEl = null;
    let pointerMoveRaf = null, pendingPointerTarget = null, pendingPointerX = 0, pendingPointerY = 0;
    let pointerMoveBound = false, windowBlurred = false;
    let lastPtrEvalX = -9999, lastPtrEvalY = -9999, lastPtrEvalTarget = null, lastHitCache = null;
    let domObserver = null, rootAttrObserver = null, scanTimer = null, textScanTimer = null, scanSliceTimer = null;
    const pendingScanRoots = new Set(), pendingTextNodes = new Set(), scanWorkQueue = [], scanWorkSet = new Set();
    let scanWorkHead = 0;

    let activeMenuEl = null;
    let activeMenuItems = [];
    let activeMenuIndex = -1;

    let lastOpenedTab = null;
    const openedNativeTabs = [];
    const logicalTabIdMap = new Map();

    function supportsHighlightApi() {
      return Boolean(
        W?.CSS?.highlights &&
          typeof W.CSS.highlights.set === 'function' &&
          typeof W.Highlight === 'function' &&
          typeof D?.createRange === 'function' &&
          (typeof D?.caretRangeFromPoint === 'function' || typeof D?.caretPositionFromPoint === 'function')
      );
    }

    function resolveLang() {
      const attrLang = normalizeLangCode(D?.documentElement?.getAttribute?.('data-ag-cs-lang'));
      if (attrLang) return attrLang;
      const cfgLang = normalizeLangCode(W?.__agPrism?.getState?.()?.cfg?.language);
      if (cfgLang) return cfgLang;
      const navObj = W && 'navigator' in W ? W.navigator : (typeof navigator !== 'undefined' ? navigator : null);
      const navLang = normalizeLangCode(navObj?.language || '');
      return navLang || 'en';
    }

    function getStrings() {
      const lang = resolveLang();
      const idx = LANG_INDEX[lang] ?? 2;
      const base = {};
      for (const k of Object.keys(FALLBACK_ROWS)) {
        base[k] = FALLBACK_ROWS[k][idx] ?? FALLBACK_ROWS[k][2];
      }
      try {
        const shared = W?.__agCsLocales?.getUiStrings?.(lang);
        if (shared && typeof shared === 'object') return { ...base, ...shared };
      } catch (_) {}
      return base;
    }

    function resolveEffectiveLinkMode(ev) {
      const invert = Boolean(ev && (ev.ctrlKey || ev.metaKey));
      const baseMode = linkTarget === 'external' ? 'external' : 'builtin';
      return invert ? (baseMode === 'builtin' ? 'external' : 'builtin') : baseMode;
    }

    function readVisualState() {
      const rootEl = D?.documentElement;
      const getAttr = (name, fallback) => {
        const v = rootEl?.getAttribute?.(name);
        return v ? String(v) : fallback;
      };
      const rawPalette = getAttr('data-ag-cs-palette', 'obsidian');
      return {
        themeId: getAttr('data-ag-theme-id', ''),
        borealisPreset: getAttr('data-ag-borealis-preset', ''),
        theme: getAttr('data-ag-cs-theme', 'dark') === 'light' ? 'light' : 'dark',
        palette: rawPalette === 'claude' ? 'warm' : rawPalette,
        lightPreset: getAttr('data-ag-cs-light-preset', 'crystal'),
        accent: getAttr('data-ag-cs-accent', 'follow'),
        corners: getAttr('data-ag-cs-corners', 'balanced'),
        motion: getAttr('data-ag-cs-motion', 'standard'),
        lang: resolveLang(),
      };
    }

    function purgeLegacyOmniDock() {
      if (!D || typeof D.querySelectorAll !== 'function') return;
      try {
        const staleDocks = D.querySelectorAll('.ag-omni-dock, [data-testid="ag-omni-dock"]');
        for (const node of staleDocks) {
          try { node.remove?.(); } catch (_) {}
        }
        const auxSplit = D.querySelector?.('[data-testid="aux-pane-split"]');
        const mainPane = auxSplit?.firstElementChild;
        if (mainPane && mainPane.style) {
          if (mainPane.style.flex === '1 1 0%' || mainPane.style.minWidth === '320px') {
            mainPane.style.flex = '';
            mainPane.style.flexGrow = '1';
            mainPane.style.minWidth = '300px';
          }
        }
      } catch (_) {}
      try {
        W?.electronNative?.wcvBrowser?.hide?.('ag-prism-omni-browser');
        W?.electronNative?.wcvBrowser?.dispose?.('ag-prism-omni-browser');
      } catch (_) {}
    }

    function installRpcResolver() {
      if (!W) return;
      const prevResolve = typeof W.__agPrismOmniResolve === 'function' ? W.__agPrismOmniResolve : null;
      W.__agPrismOmniResolve = (id, res) => {
        const entry = pendingRpc.get(id);
        if (entry) {
          clearTimeout(entry.timer);
          pendingRpc.delete(id);
          entry.resolve(res);
          return;
        }
        if (prevResolve && prevResolve !== W.__agPrismOmniResolve) {
          try { prevResolve(id, res); } catch (_) {}
        }
      };
    }

    function callOmniRpc(action, params = {}, timeoutMs = 6000) {
      if (!W) return Promise.resolve({ ok: false, offline: true });
      try {
        if (typeof W.__agPrismOmniBridge?.call === 'function') {
          return Promise.resolve(W.__agPrismOmniBridge.call({ action, ...params }, timeoutMs));
        }
        if (typeof W.__agPrismOmniCall === 'function') {
          installRpcResolver();
          const id = ++rpcSeq;
          return new Promise((resolve) => {
            const timer = setTimeout(() => { pendingRpc.delete(id); resolve({ ok: false, timeout: true }); }, timeoutMs);
            pendingRpc.set(id, { resolve, timer });
            try {
              const directRet = W.__agPrismOmniCall(JSON.stringify({ id, action, ...params }));
              if (directRet !== undefined) {
                clearTimeout(timer); pendingRpc.delete(id);
                Promise.resolve(directRet)
                  .then((val) => {
                    if (typeof val === 'string') { try { resolve(JSON.parse(val)); return; } catch (_) {} }
                    resolve(val);
                  })
                  .catch((err) => resolve({ ok: false, error: String(err?.message || err) }));
              }
            } catch (err) {
              clearTimeout(timer); pendingRpc.delete(id);
              resolve({ ok: false, error: String(err?.message || err) });
            }
          });
        }
      } catch (_) {}
      return Promise.resolve({ ok: false, offline: true });
    }

    function applyServerMeta(src) {
      if (!src?.baseUrl || !src?.token || isRemote()) return null;
      return (serverMeta = { baseUrl: String(src.baseUrl).replace(/\/+$/, ''), token: String(src.token), port: src.port || null });
    }
    const isRemote = () => Boolean(env.remoteAuthority || isRemoteWindow(W, D));

    async function ensureServerMeta() {
      if (isRemote()) return null;
      if (serverMeta?.baseUrl && serverMeta?.token) return serverMeta;
      return applyServerMeta(W?.__agPrismOmniServerMeta) || applyServerMeta(await callOmniRpc('getServerInfo', {}));
    }

    function discoverHostBridge() {
      let browserCtx = null, reduxStore = null;
      if (!D) return { browserCtx, reduxStore };
      try {
        const queue = [];
        for (const hostNode of [D.getElementById?.('root'), D.body].filter(Boolean)) {
          for (const k of Object.keys(hostNode)) {
            if ((k.startsWith('__reactContainer') || k.startsWith('__reactFiber')) && hostNode[k]) queue.push(hostNode[k]);
          }
        }
        const seen = new Set();
        let steps = 0;
        while (queue.length && steps++ < 2000 && (!browserCtx || !reduxStore)) {
          const n = queue.shift();
          if (!n || seen.has(n)) continue;
          seen.add(n);
          const mp = n.memoizedProps;
          if (mp && typeof mp === 'object') {
            if (!reduxStore && typeof mp.store?.getState === 'function' && typeof mp.store?.dispatch === 'function') {
              reduxStore = mp.store;
            }
            const ctxVal = typeof mp.openUrlInBrowserPane === 'function'
              ? mp
              : typeof mp.value?.openUrlInBrowserPane === 'function' ? mp.value : null;
            if (!browserCtx && ctxVal && ctxVal.isBrowserPaneAvailable !== false) browserCtx = ctxVal;
          }
          if (n.child) queue.push(n.child);
          if (n.sibling) queue.push(n.sibling);
        }
      } catch (_) {}
      return { browserCtx, reduxStore };
    }

    function findFocusedCascadeIdFromLayout(layoutState) {
      if (!layoutState?.rootNode) return '';
      const panes = [];
      const walk = (node) => {
        if (!node) return;
        if (node.type === 'pane') panes.push(node);
        else if (Array.isArray(node.children)) node.children.forEach(walk);
      };
      walk(layoutState.rootNode);
      const hit = panes.find((p) => p.id === layoutState.focusedPaneId || p.cascadeId === layoutState.focusedPaneId) || panes[0];
      return typeof hit?.cascadeId === 'string' ? hit.cascadeId : '';
    }

    function resolveHostTreeId(reduxStore, browserCtx) {
      if (typeof browserCtx?.getTargetTreeId === 'function') {
        try {
          const tid = browserCtx.getTargetTreeId();
          if (tid && typeof tid === 'object' && typeof tid.kind === 'string') return tid;
        } catch (_) {}
      }
      const pathname = String(W?.location?.pathname || '');
      const search = String(W?.location?.search || '');
      const cMatch = pathname.match(/\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (cMatch?.[1]) return { kind: 'cascadeId', cascadeId: cMatch[1] };
      try {
        const layoutCid = findFocusedCascadeIdFromLayout(reduxStore?.getState?.()?.multiConvoLayout);
        if (layoutCid && GUID_RE.test(layoutCid)) return { kind: 'cascadeId', cascadeId: layoutCid };
      } catch (_) {}
      if (search) {
        try {
          const projId = new URLSearchParams(search).get('project');
          if (projId) return { kind: 'newConversation', projectId: projId };
        } catch (_) {}
      }
      const domCid = D?.querySelector?.('[data-cascade-id]')?.getAttribute?.('data-cascade-id') || '';
      if (domCid && GUID_RE.test(domCid)) return { kind: 'cascadeId', cascadeId: domCid };
      return { kind: 'home' };
    }

    function getSidePanelPaneSlice(sliceObj, treeId) {
      if (!sliceObj || !treeId) return null;
      if (treeId.kind === 'cascadeId') return sliceObj.conversationPanes?.[treeId.cascadeId] || null;
      if (treeId.kind === 'newConversation') return sliceObj.newConversationPanes?.[treeId.projectId] || null;
      if (treeId.kind === 'customView') return sliceObj.customViewPanes?.[treeId.viewId] || null;
      return sliceObj.homePane || null;
    }

    function recordNativeTabOpen(entry) {
      lastOpenedTab = entry;
      openedNativeTabs.push(entry);
      if (openedNativeTabs.length > 32) openedNativeTabs.shift();
    }

    function dispatchBrowserContent(reduxStore, hasV2, treeId, tabId, serializedInputs) {
      reduxStore.dispatch({
        type: hasV2 ? 'sidePanelV2/setContent' : 'sidePanel/setContent',
        payload: {
          ...(hasV2 ? { panelScope: treeId } : {}),
          treeId,
          tabId,
          keepOpen: true,
          background: false,
          content: { type: 'customView', customView: { customPaneKey: 'browser', serializedInputs } },
        },
      });
    }

    function openHostSidePanel(reduxStore, hasV2, st, treeId) {
      reduxStore.dispatch({
        type: 'sidePanel/setSidePanelOpen',
        payload: { ...(hasV2 ? { panelScope: treeId } : {}), treeId, isOpen: true },
      });
      if (hasV2 && treeId?.kind === 'cascadeId' && st.sidePanelV2?.overviewPanelOpen?.[treeId.cascadeId]) {
        reduxStore.dispatch({ type: 'sidePanelV2/setOverviewPanelOpen', payload: { cascadeId: treeId.cascadeId, open: false } });
      }
    }

    function scheduleHostTabActivate(reduxStore, treeId, tabId, wantName) {
      if (!D?.querySelectorAll || !W?.setTimeout) return;
      const syncTab = (triesLeft) => {
        if (destroyed) return;
        try {
          const curUrlTab = new URLSearchParams(W.location?.search || '').get('tab') || '';
          const curSt = reduxStore.getState?.() || {};
          const curPane = getSidePanelPaneSlice(curSt.sidePanelV2, treeId);
          if (curUrlTab === tabId && curPane?.activeTabId === tabId) return;
          const split = D.querySelector('[data-testid="aux-pane-split"]') || D;
          const byId = Array.from(split.querySelectorAll('button[data-tab-id], [data-tab-id]')).find(
            (el) => el.getAttribute?.('data-tab-id') === tabId
          );
          const tabBtn = byId || (() => {
            if (!wantName) return null;
            const leaf = Array.from(split.querySelectorAll('span, div, button')).find(
              (el) => el.children.length === 0 && String(el.textContent || '').trim() === wantName
            );
            return leaf && (findClosest(leaf, '[role="tab"], [draggable="true"], button') || leaf);
          })();
          if (tabBtn?.click) { tabBtn.click(); return; }
        } catch (_) {}
        if (triesLeft > 0) W.setTimeout(() => syncTab(triesLeft - 1), 60);
      };
      W.setTimeout(() => syncTab(6), 40);
    }

    function openInHostNativeBrowserTab(rawUrl, opts = {}) {
      const url = String(rawUrl || '').trim();
      if (!url) return false;
      try { W?.__agPrismSideStage?.setMainTabActive?.(false); } catch (_) {}

      const title = String(opts.title || '').trim();
      const preferredTabId = String(opts.preferredTabId || '').trim();
      const { browserCtx, reduxStore } = discoverHostBridge();
      const treeId = resolveHostTreeId(reduxStore, browserCtx);

      if (browserCtx && typeof browserCtx.openUrlInBrowserPane === 'function') {
        try {
          let mappedHostTabId = preferredTabId ? logicalTabIdMap.get(preferredTabId) || preferredTabId : '';
          if (reduxStore && preferredTabId && logicalTabIdMap.has(preferredTabId)) {
            const preSt = reduxStore.getState?.() || {};
            const preHasV2 = Boolean(preSt.sidePanelV2);
            const prePane = getSidePanelPaneSlice(preHasV2 ? preSt.sidePanelV2 : preSt.sidePanel, treeId);
            const stillOpen = prePane?.tabs?.find((t) => t.id === mappedHostTabId);
            if (!stillOpen) {
              logicalTabIdMap.delete(preferredTabId);
              mappedHostTabId = preferredTabId;
            } else if (stillOpen.content?.customView?.customPaneKey === 'browser') {
              let curInp = {};
              try { curInp = JSON.parse(stillOpen.content.customView.serializedInputs || '{}'); } catch (_) {}
              if (curInp.initialUrl !== url) {
                const updatedInputs = JSON.stringify({
                  ...curInp, tabId: stillOpen.id, initialUrl: url, entryUrl: url, ...(title ? { pageTitle: title } : {}),
                });
                dispatchBrowserContent(reduxStore, preHasV2, treeId, stillOpen.id, updatedInputs);
              }
            }
          }

          const ctxOpts = {};
          if (mappedHostTabId) ctxOpts.preferredTabId = mappedHostTabId;
          if (treeId) ctxOpts.targetTreeId = treeId;
          const opened = browserCtx.openUrlInBrowserPane(url, ctxOpts);
          if (opened !== false) {
            let activeTabId = mappedHostTabId || preferredTabId;
            if (reduxStore) {
              try {
                const st = reduxStore.getState?.() || {};
                const hasV2 = Boolean(st.sidePanelV2);
                const pane = getSidePanelPaneSlice(hasV2 ? st.sidePanelV2 : st.sidePanel, treeId);
                const matchedTab =
                  (mappedHostTabId && pane?.tabs?.find((t) => t.id === mappedHostTabId)) ||
                  (pane?.activeTabId && pane?.tabs?.find((t) => t.id === pane.activeTabId && t.content?.customView?.customPaneKey === 'browser')) ||
                  pane?.tabs?.find((t) => {
                    if (t.content?.type !== 'customView' || t.content.customView?.customPaneKey !== 'browser') return false;
                    try {
                      const inp = JSON.parse(t.content.customView.serializedInputs || '{}');
                      return inp.initialUrl === url || inp.entryUrl === url;
                    } catch (_) { return false; }
                  });
                if (matchedTab) {
                  activeTabId = matchedTab.id;
                  if (preferredTabId) logicalTabIdMap.set(preferredTabId, matchedTab.id);
                }
                openHostSidePanel(reduxStore, hasV2, st, treeId);
                if (title && matchedTab) {
                  let prevInputs = {};
                  try { prevInputs = JSON.parse(matchedTab.content?.customView?.serializedInputs || '{}'); } catch (_) {}
                  if (prevInputs.pageTitle !== title) {
                    const nextInputs = JSON.stringify({
                      ...prevInputs,
                      tabId: matchedTab.id,
                      initialUrl: prevInputs.initialUrl || url,
                      entryUrl: prevInputs.entryUrl || url,
                      pageTitle: title,
                    });
                    dispatchBrowserContent(reduxStore, hasV2, treeId, matchedTab.id, nextInputs);
                  }
                }
              } catch (_) {}
            }
            recordNativeTabOpen({ method: 'context', url, tabId: activeTabId || 'host-browser-tab', title, treeId });
            return true;
          }
        } catch (_) {}
      }

      if (reduxStore && typeof reduxStore.dispatch === 'function') {
        try {
          const st = reduxStore.getState?.() || {};
          const hasV2 = Boolean(st.sidePanelV2);
          const pane = getSidePanelPaneSlice(hasV2 ? st.sidePanelV2 : st.sidePanel, treeId);

          let tabId = preferredTabId;
          let existingInputs = null;
          if (pane && Array.isArray(pane.tabs)) {
            const existing = pane.tabs.find((t) => {
              if (t.content?.type !== 'customView' || t.content.customView?.customPaneKey !== 'browser') return false;
              if (tabId && t.id === tabId) return true;
              if (!tabId) {
                try { return JSON.parse(t.content.customView.serializedInputs || '{}').initialUrl === url; } catch (_) {}
              }
              return false;
            });
            if (existing) {
              tabId = existing.id;
              try { existingInputs = JSON.parse(existing.content.customView.serializedInputs || '{}'); } catch (_) {}
            }
          }
          if (!tabId) tabId = `browser__${Date.now()}_${(++tabSeq).toString(36)}`;

          const serializedInputs = JSON.stringify({
            ...(existingInputs || {}), tabId, initialUrl: url, entryUrl: url, ...(title ? { pageTitle: title } : {}),
          });
          openHostSidePanel(reduxStore, hasV2, st, treeId);
          dispatchBrowserContent(reduxStore, hasV2, treeId, tabId, serializedInputs);
          reduxStore.dispatch({
            type: hasV2 ? 'sidePanelV2/setActiveTab' : 'sidePanel/setActiveTab',
            payload: hasV2 ? { panelScope: treeId, treeId, tabId } : { treeId, tabId },
          });
          if (hasV2) scheduleHostTabActivate(reduxStore, treeId, tabId, title);
          recordNativeTabOpen({ method: 'redux', url, tabId, title, treeId });
          return true;
        } catch (_) {}
      }

      const fallbackTabId = preferredTabId || `browser__fallback_${++tabSeq}`;
      const fallbackEntry = { method: 'fallback', url, tabId: fallbackTabId, title, treeId: null };
      recordNativeTabOpen(fallbackEntry);
      if (typeof env.onNativeTabOpen === 'function') {
        try { env.onNativeTabOpen(fallbackEntry); } catch (_) {}
        return true;
      }
      const isLocalGateway = Boolean(serverMeta?.baseUrl && url.startsWith(serverMeta.baseUrl + '/'));
      if (!isLocalGateway && env.fallbackToExternal !== false) void openExternalTarget(url);
      return true;
    }

    function discoverWorkspaceRoot() {
      if (cachedWorkspaceRoot || !D) return cachedWorkspaceRoot;
      try {
        const composer = D.querySelector('[data-testid="agent-input-box"]');
        if (composer) {
          const fk = Object.keys(composer).find((k) => k.startsWith('__reactFiber'));
          for (let i = 0, cur = fk ? composer[fk] : null; i < 6 && cur; i++, cur = cur.return) {
            const wsScripts = cur.memoizedProps?.agentScripts?.workspaceScriptsDir;
            if (typeof wsScripts === 'string' && wsScripts.startsWith('file://')) {
              const decoded = parseFileUriToPath(wsScripts).filePath;
              const trimmed = decoded.replace(/[\\/]\.(?:agents|gemini)(?:[\\/]agents)?$/i, '');
              if (trimmed && trimmed !== decoded) return (cachedWorkspaceRoot = trimmed);
            }
          }
        }
        const st = discoverHostBridge().reduxStore?.getState?.();
        const firstUri = st?.vcsWorkspaceState?.byWorkspaceUri && Object.keys(st.vcsWorkspaceState.byWorkspaceUri)[0];
        if (firstUri && (cachedWorkspaceRoot = parseFileUriToPath(firstUri).filePath)) return cachedWorkspaceRoot;
        const selUri = st?.settingsScreen?.selectedWorkspaceUri;
        if (typeof selUri === 'string' && selUri && (cachedWorkspaceRoot = parseFileUriToPath(selUri).filePath)) return cachedWorkspaceRoot;
      } catch (_) {}
      return cachedWorkspaceRoot;
    }

    async function copyTextToClipboard(text) {
      const str = String(text ?? '');
      if (!str) return false;
      try { if (W?.navigator?.clipboard?.writeText) { await W.navigator.clipboard.writeText(str); return true; } } catch (_) {}
      try {
        if (D && typeof D.createElement === 'function') {
          const ta = D.createElement('textarea');
          ta.value = str;
          if (ta.style) ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
          (getOverlayPortal() || D.body)?.appendChild?.(ta);
          ta.select?.();
          const ok = Boolean(D.execCommand?.('copy'));
          ta.remove?.();
          return ok;
        }
      } catch (_) {}
      return false;
    }

    async function openExternalTarget(targetUrlOrPath) {
      const raw = String(targetUrlOrPath || '').trim();
      if (!raw) return false;
      const openExt = W?.electronNative?.openExternal;
      if (isHttpUrl(raw) && typeof openExt === 'function') {
        try { await openExt(raw); return true; } catch (_) {}
      }
      if ((await callOmniRpc('openExternal', { target: raw }))?.ok) return true;
      if (typeof openExt === 'function') {
        try { await openExt(isHttpUrl(raw) ? raw : toFileUri(raw) || raw); return true; } catch (_) {}
      }
      if (isHttpUrl(raw) && typeof W?.open === 'function') {
        try { W.open(raw, '_blank', 'noopener,noreferrer'); return true; } catch (_) {}
      }
      return false;
    }

    async function revealFileInFolder(filePath, rawUri) {
      const cleanPath = splitPathAndLineRange(filePath).pathPart;
      if (!cleanPath) return false;
      if (typeof W?.electronNative?.revealInFilePicker === 'function') {
        try {
          await W.electronNative.revealInFilePicker(rawUri && /^file:\/\//i.test(rawUri) ? rawUri : toFileUri(cleanPath) || cleanPath);
          return true;
        } catch (_) {}
      }
      return Boolean((await callOmniRpc('revealInFolder', { path: cleanPath }))?.ok);
    }

    function insertFileMentionIntoComposer(filePath) {
      if (!D) return false;
      const ce = D.querySelector('[data-testid="agent-input-box"] [contenteditable="true"]') || D.querySelector('#antigravity\\.agentSidePanelInputBox [contenteditable="true"]');
      if (!ce) return false;
      const clean = splitPathAndLineRange(filePath).pathPart;
      const rel = computeRelativePath(clean, discoverWorkspaceRoot());
      const tokenPath = rel && !rel.startsWith('..') ? rel : normalizeSlashes(clean);
      const existing = String(ce.textContent || '');
      const mentionStr = `${existing.length > 0 && !/\s$/.test(existing) ? ' ' : ''}@${tokenPath} `;
      try { ce.focus?.(); } catch (_) {}
      let inserted = false;
      try {
        if (typeof D.execCommand === 'function') {
          const before = ce.textContent;
          if (D.execCommand('insertText', false, mentionStr) && ce.textContent !== before) inserted = true;
        }
      } catch (_) {}
      if (!inserted) {
        ce.textContent = existing + mentionStr;
        try {
          const EvCtor = W?.InputEvent || W?.Event;
          if (typeof EvCtor === 'function') ce.dispatchEvent(new EvCtor('input', { bubbles: true, cancelable: false, data: mentionStr, inputType: 'insertText' }));
        } catch (_) {}
      }
      return true;
    }

    function buildViewerUrl(meta, opts = {}) {
      const vs = readVisualState();
      const pairs = [
        ['token', meta.token], ['path', opts.filePath || ''], ['kind', opts.kind || 'auto'],
        ['theme', vs.theme], ['palette', vs.palette], ['lightPreset', vs.lightPreset],
        ['accent', vs.accent], ['corners', vs.corners], ['lang', vs.lang],
      ];
      if (vs.themeId) pairs.push(['themeId', vs.themeId]);
      if (vs.borealisPreset) pairs.push(['borealisPreset', vs.borealisPreset]);
      if (opts.embed) pairs.push(['embed', String(opts.embed)]);
      if (W?.location?.origin && W.location.origin !== 'null') pairs.push(['parentOrigin', String(W.location.origin)]);
      if (opts.name) pairs.push(['name', String(opts.name)]);
      if (opts.lineStart) pairs.push(['lineStart', String(opts.lineStart)]);
      if (opts.lineEnd) pairs.push(['lineEnd', String(opts.lineEnd)]);
      const qs = pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      const hash = opts.rawContent
        ? `#raw=${encodeURIComponent(String(opts.rawContent))}${opts.name ? `&title=${encodeURIComponent(String(opts.name))}` : ''}`
        : '';
      return `${meta.baseUrl}/viewer?${qs}${hash}`;
    }

    function readHostCssVariables() {
      const out = {};
      try {
        const cs = D?.documentElement && typeof W?.getComputedStyle === 'function' ? W.getComputedStyle(D.documentElement) : null;
        if (!cs) return out;
        for (const k of [
          '--ag-cs-tonal-0', '--ag-cs-tonal-1', '--ag-cs-tonal-2', '--ag-cs-tonal-3', '--font-sans',
          '--ag-prism-bg-popover', '--ag-prism-border-default', '--ag-prism-text-primary',
          '--ag-borealis-shell', '--ag-borealis-canvas', '--ag-borealis-surface', '--ag-borealis-surface-high',
          '--ag-borealis-well', '--ag-borealis-hover', '--ag-borealis-ink-1', '--ag-borealis-ink-2', '--ag-borealis-ink-3',
          '--ag-borealis-border-soft', '--ag-borealis-shadow-e2', '--ag-borealis-shadow-e3',
          '--ag-borealis-sans', '--ag-borealis-mono', '--ag-borealis-scroll-thumb', '--ag-borealis-scroll-hover',
        ]) {
          const v = String(cs.getPropertyValue(k) || '').trim();
          if (v) out[k] = v;
        }
      } catch (_) {}
      return out;
    }

    function buildSyncPayload(sessionOverride) {
      const { theme, palette, lightPreset, accent, corners, lang, themeId, borealisPreset } = readVisualState();
      return {
        type: 'ag-prism-workbench-sync',
        theme, palette, lightPreset, accent, corners, lang, themeId, borealisPreset,
        cssVariables: readHostCssVariables(),
        path: sessionOverride?.filePath || '',
        ...(typeof sessionOverride?.floatingComposerInset === 'number' ? { floatingComposerInset: sessionOverride.floatingComposerInset } : {}),
        ...(sessionOverride?.lineStart ? { lineStart: sessionOverride.lineStart } : {}),
        ...(sessionOverride?.lineEnd ? { lineEnd: sessionOverride.lineEnd } : {}),
        ...(sessionOverride?.rawContent ? { rawContent: sessionOverride.rawContent } : {}),
      };
    }

    function pushWorkbenchSyncToIframe(iframeEl, sessionOverride) {
      if (!iframeEl || !iframeEl.contentWindow || !serverMeta?.baseUrl) return;
      try {
        iframeEl.contentWindow.postMessage(buildSyncPayload(sessionOverride), serverMeta.baseUrl);
      } catch (_) {}
    }

    let artifactPolishCtl = null;
    function syncArtifactPolish(scopeEl) {
      const mod = W?.__agPrismOmniArtifactPolish || G.__agPrismOmniArtifactPolish;
      if (!mod?.createArtifactPolishController) return;
      if (!artifactPolishCtl) artifactPolishCtl = mod.createArtifactPolishController({ win: W, doc: D });
      try { artifactPolishCtl.sync(scopeEl); } catch (_) {}
    }

    function broadcastThemeAndLocaleSync() {
      syncArtifactPolish(D);
      const s = getStrings();
      for (const rec of mountedAuxSwitches) {
        if (rec.iframe && rec.iframe.isConnected && rec.iframe.contentWindow) {
          pushWorkbenchSyncToIframe(rec.iframe, { filePath: rec.filePath });
        }
        syncAuxBarUi(rec, s);
      }
      for (const box of decoratedMermaidBoxes) {
        const btn = box.querySelector?.('.ag-omni-mermaid-zoom-btn');
        if (btn) {
          btn.textContent = `⤢ ${s.omniZoomDiagram}`;
          btn.title = s.omniZoomDiagram;
        }
      }
    }

    async function openUrl(rawUrl, mode = 'auto') {
      const url = String(rawUrl || '').trim();
      if (!url) return false;
      const effectiveMode = mode === 'builtin' || mode === 'external' ? mode : (linkTarget === 'external' ? 'external' : 'builtin');
      if (effectiveMode === 'external' || !enabled) return openExternalTarget(url);
      return openInHostNativeBrowserTab(url);
    }

    function openLocalFileInHostPanel(absPath, opts = {}) {
      const clean = String(absPath || '').trim();
      if (!clean) return false;
      const fileUri = toFileUri(clean);
      if (!fileUri) return false;
      const { reduxStore } = discoverHostBridge();
      if (reduxStore && typeof reduxStore.dispatch === 'function') {
        try {
          const st = reduxStore.getState?.() || {};
          const hasV2 = Boolean(st.sidePanelV2);
          const treeId = resolveHostTreeId(reduxStore, null);
          const cascadeId = treeId?.kind === 'cascadeId' ? treeId.cascadeId : undefined;
          const baseUri = fileUri.split('#')[0];
          const tabId = `file__${baseUri}`;
          openHostSidePanel(reduxStore, hasV2, st, treeId);
          reduxStore.dispatch({
            type: hasV2 ? 'sidePanelV2/setContent' : 'sidePanel/setContent',
            payload: {
              ...(hasV2 ? { panelScope: treeId } : {}),
              treeId,
              tabId,
              keepOpen: true,
              background: false,
              content: { type: 'fileView', fileView: { fileUri: baseUri, ...(cascadeId ? { cascadeId } : {}) } },
            },
          });
          reduxStore.dispatch({
            type: hasV2 ? 'sidePanelV2/setActiveTab' : 'sidePanel/setActiveTab',
            payload: hasV2 ? { panelScope: treeId, treeId, tabId } : { treeId, tabId },
          });
          if (hasV2) scheduleHostTabActivate(reduxStore, treeId, tabId, opts.title || getBaseName(clean));
          recordNativeTabOpen({ method: 'fileView', url: baseUri, tabId, title: opts.title || getBaseName(clean), treeId });
          return true;
        } catch (_) {}
      }
      return false;
    }

    async function openFile(rawFilePath, opts = {}) {
      const parsed = parseFileUriToPath(rawFilePath);
      const cleanPath = parsed.filePath;
      const lineStart = opts.lineStart ?? parsed.lineStart ?? null;
      const lineEnd = opts.lineEnd ?? parsed.lineEnd ?? null;
      const mode = opts.mode || 'workbench';
      if (mode === 'reveal') return revealFileInFolder(cleanPath, opts.rawUri);
      if (isRemote()) return mode === 'external' ? openExternalTarget(cleanPath) : false;
      if (mode === 'external' || !enabled) return openExternalTarget(cleanPath);

      let finalPath = cleanPath;
      const isInlineMermaid = opts.kind === 'mermaid' && !finalPath;
      if (finalPath && !isInlineMermaid && !/^[A-Za-z]:[\\/]/.test(finalPath) && !finalPath.startsWith('/')) {
        const wsHint = discoverWorkspaceRoot();
        const res = await callOmniRpc('resolvePath', { rawPath: finalPath, workspaceHint: wsHint });
        if (res?.ok && res.absPath) finalPath = res.absPath;
        else if (wsHint) finalPath = normalizeSlashes(wsHint).replace(/\/$/, '') + '/' + finalPath.replace(/^\.\//, '');
      }

      const baseTitle = opts.title || (finalPath ? getBaseName(finalPath) : getStrings().omniZoomDiagram);
      const resolvedKind = isInlineMermaid ? 'mermaid' : detectPreviewKind(finalPath, opts.kind);

      if (!isInlineMermaid && finalPath) {
        if (openLocalFileInHostPanel(finalPath, { lineStart, lineEnd, title: baseTitle, kind: resolvedKind })) {
          try { W?.__agPrismSideStage?.setMainTabActive?.(false); } catch (_) {}
          return true;
        }
        if (typeof env.onNativeTabOpen === 'function') {
          const fallbackEntry = { method: 'fallback', url: toFileUri(finalPath) || finalPath, tabId: `file__${finalPath}`, title: baseTitle, treeId: null };
          recordNativeTabOpen(fallbackEntry);
          try { env.onNativeTabOpen(fallbackEntry); } catch (_) {}
          return true;
        }
        return openExternalTarget(finalPath);
      }

      const meta = await ensureServerMeta();
      if (!meta) return finalPath ? openExternalTarget(finalPath) : false;
      const rangeSuffix = lineStart ? (lineEnd ? ` #L${lineStart}-L${lineEnd}` : ` #L${lineStart}`) : '';
      const preferredTabId = 'prism-omni__mermaid';
      const viewerUrl = buildViewerUrl(meta, {
        filePath: finalPath, kind: resolvedKind, name: baseTitle, lineStart, lineEnd, rawContent: opts.rawContent || '',
      });
      return openInHostNativeBrowserTab(viewerUrl, { title: `${baseTitle}${rangeSuffix}`, preferredTabId });
    }

    function closeContextMenu() {
      if (activeMenuEl) { try { activeMenuEl.remove(); } catch (_) {} activeMenuEl = null; }
      activeMenuItems = []; activeMenuIndex = -1;
    }

    function highlightMenuIndex(idx) {
      if (!activeMenuItems.length) return;
      activeMenuIndex = ((idx % activeMenuItems.length) + activeMenuItems.length) % activeMenuItems.length;
      activeMenuItems.forEach((btn, i) => {
        if (i === activeMenuIndex) { btn.setAttribute('data-active', '1'); btn.focus?.(); }
        else btn.removeAttribute('data-active');
      });
    }

    const NO_TRANSLATE_ATTRS = [
      ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
      ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true'],
    ];
    function markNoTranslate(el) {
      if (!el || typeof el.setAttribute !== 'function') return el;
      for (let i = 0; i < NO_TRANSLATE_ATTRS.length; i++) el.setAttribute(NO_TRANSLATE_ATTRS[i][0], NO_TRANSLATE_ATTRS[i][1]);
      return el;
    }

    function getOverlayPortal() {
      const b = D?.body || D?.documentElement;
      if (!b) return null;
      let p = D.getElementById?.('ag-prism-overlay-portal') || b.querySelector?.('#ag-prism-overlay-portal');
      if (!p && D.body && typeof D.createElement === 'function') {
        p = markNoTranslate(D.createElement('div'));
        p.id = 'ag-prism-overlay-portal';
        p.setAttribute('data-ag-owned', '1');
        if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';
        D.body.appendChild(p);
      }
      return p || b;
    }

    function getAuxPortal(hostEl) {
      const focusScope = hostEl && typeof findClosest === 'function' ? findClosest(hostEl, '[data-side-panel-focus-scope="true"]') : null;
      if (focusScope && D && typeof D.createElement === 'function') {
        try {
          if (W?.getComputedStyle?.(focusScope)?.position === 'static' && focusScope.style) focusScope.style.position = 'relative';
        } catch (_) {}
        let sp = focusScope.querySelector?.('[data-ag-prism-aux-portal="1"]') || null;
        if (!sp) {
          sp = markNoTranslate(D.createElement('div'));
          sp.setAttribute('data-ag-prism-aux-portal', '1');
          sp.setAttribute('data-ag-owned', '1');
          sp.setAttribute('data-ag-prism-omni-owned', '1');
          if (sp.style) sp.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;contain:layout style';
          focusScope.appendChild(sp);
        }
        return sp;
      }
      const b = D?.body || D?.documentElement;
      if (!b) return null;
      let p = D.getElementById?.('ag-prism-aux-portal') || b.querySelector?.('#ag-prism-aux-portal');
      if (!p && D.body && typeof D.createElement === 'function') {
        p = markNoTranslate(D.createElement('div'));
        p.id = 'ag-prism-aux-portal';
        p.setAttribute('data-ag-owned', '1');
        p.setAttribute('data-ag-prism-omni-owned', '1');
        if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;contain:layout style';
        D.body.appendChild(p);
      }
      return p || b;
    }

    function openContextMenuAt(clientX, clientY, headerLabel, entries) {
      if (!D || W?.__agPrismContextMenu?.isActive?.()) return;
      closeContextMenu();

      const menu = markNoTranslate(D.createElement('div'));
      menu.className = 'ag-omni-menu ag-prism-omni-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-testid', 'ag-omni-context-menu');
      menu.setAttribute('data-ag-prism-omni-owned', '1');
      menu.tabIndex = -1;

      if (headerLabel) {
        const hdr = D.createElement('div');
        hdr.className = 'ag-omni-menu-header';
        hdr.textContent = headerLabel;
        menu.appendChild(hdr);
      }

      const itemButtons = [];
      for (const entry of entries) {
        if (!entry) continue;
        if (entry.separator) {
          const sep = D.createElement('div');
          sep.className = 'ag-omni-menu-sep';
          sep.setAttribute('role', 'separator');
          menu.appendChild(sep);
          continue;
        }
        const btn = D.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-omni-menu-item';
        btn.setAttribute('role', 'menuitem');
        btn.setAttribute('data-omni-action', entry.id);

        const lbl = D.createElement('span');
        lbl.textContent = entry.label;
        btn.appendChild(lbl);

        if (entry.hint) {
          const kbd = D.createElement('span');
          kbd.className = 'ag-omni-menu-kbd';
          kbd.textContent = entry.hint;
          btn.appendChild(kbd);
        }

        const idx = itemButtons.length;
        btn.addEventListener('mouseenter', () => highlightMenuIndex(idx));
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          closeContextMenu();
          void entry.run();
        });

        itemButtons.push(btn);
        menu.appendChild(btn);
      }

      activeMenuEl = menu;
      activeMenuItems = itemButtons;
      if (menu.style) { menu.style.pointerEvents = 'auto'; menu.style.contain = 'layout style'; }
      (getOverlayPortal() || D.body || D.documentElement).appendChild(menu);

      const vw = W?.innerWidth || 1280;
      const vh = W?.innerHeight || 800;
      const rect = menu.getBoundingClientRect?.() || { width: 230, height: 220 };
      const left = Math.max(8, Math.min(clientX, vw - (rect.width || 230) - 8));
      const top = Math.max(8, Math.min(clientY, vh - (rect.height || 220) - 8));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;

      if (itemButtons.length > 0) highlightMenuIndex(0);
    }

    function buildMenuForTarget(meta, selectedText) {
      const s = getStrings();
      const entries = [];
      const add = (id, label, run, hint) => entries.push(hint ? { id, label, hint, run } : { id, label, run });
      const sep = () => entries.push({ separator: true });

      if (meta.kind === 'url') {
        add('open-builtin', s.omniOpenBuiltin, () => openUrl(meta.url, 'builtin'), linkTarget === 'builtin' ? s.omniHintClick : s.omniHintCtrlClick);
        add('open-browser', s.omniOpenBrowser, () => openUrl(meta.url, 'external'), linkTarget === 'external' ? s.omniHintClick : s.omniHintCtrlClick);
        sep();
        add('copy-link', s.omniCopyLink, () => copyTextToClipboard(meta.url));
        const copyTxt = selectedText || (meta.text && meta.text !== meta.url ? meta.text : '');
        if (copyTxt) add('copy-text', s.omniCopyText, () => copyTextToClipboard(copyTxt));
        return { header: meta.url, entries };
      }

      if (meta.kind === 'file') {
        const wsRoot = discoverWorkspaceRoot();
        const absBase = meta.filePath;
        const range = meta.lineStart ? (meta.lineEnd ? `#L${meta.lineStart}-L${meta.lineEnd}` : `#L${meta.lineStart}`) : '';
        const relWithRange = computeRelativePath(absBase + range, wsRoot);
        add('open-preview', s.omniOpenPreview, () => openFile(absBase, { mode: 'workbench', rawUri: meta.rawUri, lineStart: meta.lineStart, lineEnd: meta.lineEnd }));
        add('reveal-folder', s.omniRevealFolder, () => revealFileInFolder(absBase, meta.rawUri));
        add('open-external', s.omniOpenExternal, () => openFile(absBase, { mode: 'external', rawUri: meta.rawUri }));
        sep();
        add('insert-mention', s.omniInsertMention, () => insertFileMentionIntoComposer(absBase), '@');
        sep();
        add('copy-abs-path', s.omniCopyAbsPath, async () => {
          let finalAbs = absBase;
          if (!/^[A-Za-z]:[\\/]/.test(absBase) && !absBase.startsWith('/')) {
            const res = await callOmniRpc('resolvePath', { rawPath: absBase, workspaceHint: wsRoot });
            if (res?.ok && res.absPath) finalAbs = res.absPath;
          }
          return copyTextToClipboard(finalAbs);
        });
        add('copy-rel-path', s.omniCopyRelPath, async () => {
          let finalRel = relWithRange;
          if (!wsRoot) {
            const res = await callOmniRpc('resolvePath', { rawPath: absBase, workspaceHint: '' });
            if (res?.ok && res.relPath) finalRel = res.relPath;
          }
          return copyTextToClipboard(finalRel);
        });
        if (selectedText) add('copy-text', s.omniCopyText, () => copyTextToClipboard(selectedText));
        return { header: getBaseName(absBase), entries };
      }

      if (meta.kind === 'mermaid') {
        add('zoom-diagram', s.omniZoomDiagram, () => openFile('', { kind: 'mermaid', mode: 'workbench', rawContent: meta.rawContent, title: meta.text || s.omniZoomDiagram }));
        add('copy-text', s.omniCopyText, () => copyTextToClipboard(meta.rawContent));
        return { header: meta.text || s.omniMermaidSvg || 'Mermaid SVG', entries };
      }
      return null;
    }

    function resolveCaretPoint(clientX, clientY) {
      if (!D || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
      try {
        if (typeof D.caretRangeFromPoint === 'function') {
          const r = D.caretRangeFromPoint(clientX, clientY);
          if (r && r.startContainer) return { node: r.startContainer, offset: r.startOffset };
        }
        if (typeof D.caretPositionFromPoint === 'function') {
          const p = D.caretPositionFromPoint(clientX, clientY);
          if (p && p.offsetNode) return { node: p.offsetNode, offset: p.offset };
        }
      } catch (_) {}
      return null;
    }

    function findHitRangeRect(range, clientX, clientY) {
      if (!range || typeof range.getClientRects !== 'function') return { hit: true, rect: null };
      const rects = range.getClientRects();
      if (!rects || rects.length === 0) return { hit: true, rect: null };
      for (let i = 0; i < rects.length; i++) {
        const rc = rects[i];
        if (clientX >= rc.left - 2 && clientX <= rc.right + 2 && clientY >= rc.top - 2 && clientY <= rc.bottom + 2) return { hit: true, rect: rc };
      }
      return { hit: false, rect: null };
    }
    function hitTestHighlightedToken(clientX, clientY) {
      const pt = resolveCaretPoint(clientX, clientY);
      if (!pt || pt.node.nodeType !== 3) return null;
      const rec = textNodeTokenMap.get(pt.node);
      if (!rec || !rec.spans.length) return null;
      for (let i = 0; i < rec.spans.length; i++) {
        const sp = rec.spans[i];
        if (pt.offset >= sp.start && pt.offset <= sp.end) {
          const rHit = findHitRangeRect(sp.range, clientX, clientY);
          if (rHit.hit) return { kind: sp.type, url: sp.url || '', filePath: sp.filePath || '', lineStart: sp.lineStart, lineEnd: sp.lineEnd, text: sp.display, element: pt.node.parentElement, _node: pt.node, _rect: rHit.rect };
        }
      }
      return null;
    }

    function setHoverTokenCursor(active, targetEl) {
      const nextEl = active && targetEl && targetEl.nodeType === 1 && targetEl !== D?.documentElement ? targetEl : null;
      if (hoverTokenEl === nextEl) return;
      if (hoverTokenEl) {
        try { hoverTokenEl.removeAttribute?.('data-ag-omni-hover-token'); } catch (_) {}
      }
      hoverTokenEl = nextEl;
      hoverTokenActive = Boolean(nextEl);
      if (nextEl) {
        try { nextEl.setAttribute?.('data-ag-omni-hover-token', '1'); } catch (_) {}
      }
    }

    function evalPointerHoverAt(rawTarget, x, y) {
      if (!enabled || !urlHighlight || (!urlHighlight.size && !pathHighlight?.size)) { lastHitCache = null; if (hoverTokenActive) setHoverTokenCursor(false); return; }
      const el = rawTarget && rawTarget.nodeType === 1 ? rawTarget : rawTarget?.parentElement;
      if (!el || !el.isConnected || !highlightedParentCount.get(el) || !findClosest(el, SCAN_CONTAINER_SELECTOR) || isExcludedElement(el)) { lastHitCache = null; if (hoverTokenActive) setHoverTokenCursor(false); return; }
      lastPtrEvalTarget = el; lastPtrEvalX = x; lastPtrEvalY = y;
      if (lastHitCache && lastHitCache.el === el && lastHitCache.node?.isConnected && lastHitCache.rect) {
        const rc = lastHitCache.rect;
        if (x >= rc.left - 2 && x <= rc.right + 2 && y >= rc.top - 2 && y <= rc.bottom + 2) { setHoverTokenCursor(true, lastHitCache.hitEl || el); return; }
      }
      const hit = hitTestHighlightedToken(x, y);
      lastHitCache = hit && hit._rect ? { el, node: hit._node, rect: hit._rect, hitEl: hit.element || el } : null;
      setHoverTokenCursor(Boolean(hit), hit ? (hit.element || el) : null);
    }
    function flushPointerMove() { pointerMoveRaf = null; const target = pendingPointerTarget; pendingPointerTarget = null; evalPointerHoverAt(target, pendingPointerX, pendingPointerY); }
    function onDocPointerMove(ev) {
      if (!enabled || !urlHighlight || (!urlHighlight.size && !pathHighlight?.size)) { if (hoverTokenActive) setHoverTokenCursor(false); return; }
      const rawTarget = ev?.target || null, targetEl = rawTarget && rawTarget.nodeType === 1 ? rawTarget : rawTarget?.parentElement;
      if (!targetEl || !targetEl.isConnected || !highlightedParentCount.get(targetEl)) {
        if (pointerMoveRaf !== null) cancelPendingPointerRaf();
        lastHitCache = null; lastPtrEvalTarget = null;
        if (hoverTokenActive) setHoverTokenCursor(false);
        return;
      }
      if (targetEl === lastPtrEvalTarget && Math.abs(ev.clientX - lastPtrEvalX) < 3 && Math.abs(ev.clientY - lastPtrEvalY) < 3) return;
      if (typeof W?.requestAnimationFrame === 'function') {
        pendingPointerTarget = targetEl; pendingPointerX = ev.clientX; pendingPointerY = ev.clientY;
        if (pointerMoveRaf === null) pointerMoveRaf = W.requestAnimationFrame(flushPointerMove);
        return;
      }
      evalPointerHoverAt(targetEl, ev.clientX, ev.clientY);
    }

function onDocClickCapture(ev) {
if (!enabled) return;
if (activeMenuEl && !findClosest(ev.target, '.ag-omni-menu')) closeContextMenu();
if (ev.button !== 0 || ev.defaultPrevented || ev.altKey || ev.shiftKey) return;
const el = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
if (!el || findClosest(el, '[data-testid="agent-input-box"], [contenteditable="true"], .ag-omni-menu, [data-omni-ignore]')) return;
const autoSpan = findClosest(el, '.ag-omni-autolink');
if (autoSpan) {
const autoUrl = autoSpan.getAttribute('data-omni-url'), autoPath = autoSpan.getAttribute('data-omni-path');
if (autoUrl) { ev.preventDefault(); ev.stopPropagation(); void openUrl(autoUrl, resolveEffectiveLinkMode(ev)); return; }
if (autoPath) {
if (isRemote() && !(ev.ctrlKey || ev.metaKey)) return;
ev.preventDefault(); ev.stopPropagation();
const ls = parseInt(autoSpan.getAttribute('data-omni-line-start') || '', 10), le = parseInt(autoSpan.getAttribute('data-omni-line-end') || '', 10);
void openFile(autoPath, { mode: ev.ctrlKey || ev.metaKey ? 'external' : 'workbench', lineStart: Number.isFinite(ls) ? ls : null, lineEnd: Number.isFinite(le) ? le : null });
return;
}
}
const anchor = findClosest(el, 'a[href]');
if (anchor) {
if (anchor.hasAttribute('download') || anchor.getAttribute('data-testid') === 'entity-pill') return;
const href = String(anchor.getAttribute('href') || '').trim();
if (!isHttpUrl(href) || !findClosest(anchor, '.ag-prism-thought-overlay')) return;
ev.preventDefault(); ev.stopPropagation(); void openUrl(href, resolveEffectiveLinkMode(ev));
return;
}
if ((urlHighlight?.size || pathHighlight?.size) && highlightedParentCount.get(el)) {
let sel = '';
try { sel = String(W?.getSelection?.()?.toString?.() || '').trim(); } catch (_) {}
if (!sel) {
const hit = hitTestHighlightedToken(ev.clientX, ev.clientY);
if (hit) {
if (hit.kind === 'file' && isRemote() && !(ev.ctrlKey || ev.metaKey)) return;
ev.preventDefault();
ev.stopPropagation();
if (hit.kind === 'url') {
void openUrl(hit.url, resolveEffectiveLinkMode(ev));
} else if (hit.kind === 'file') {
void openFile(hit.filePath, {
mode: ev.ctrlKey || ev.metaKey ? 'external' : 'workbench',
lineStart: hit.lineStart,
lineEnd: hit.lineEnd,
});
}
}
}
}
}
function onDocContextMenu(ev) {
if (!enabled) return;
const el = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
if (!el) return;
if (findClosest(el, '[data-testid="agent-input-box"] [contenteditable="true"]')) { closeContextMenu(); return; }
const nativeAnchor = findClosest(el, 'a[href]');
if (nativeAnchor && !findClosest(nativeAnchor, '.ag-prism-thought-overlay') && isHttpUrl(String(nativeAnchor.getAttribute('href') || '').trim())) {
closeContextMenu(); return;
}
let selectedText = '';
try { selectedText = String(W?.getSelection?.()?.toString?.() || '').trim(); } catch (_) {}
const canHit = Boolean((urlHighlight?.size || pathHighlight?.size) && highlightedParentCount.get(el));
const meta = extractTargetMeta(el, getStrings().omniMermaidDiagram) || (canHit ? hitTestHighlightedToken(ev.clientX, ev.clientY) : null);
if (!meta) { closeContextMenu(); return; }
const built = buildMenuForTarget(meta, selectedText);
if (!built?.entries.length) return;
ev.preventDefault(); ev.stopPropagation();
openContextMenuAt(ev.clientX || 0, ev.clientY || 0, built.header, built.entries);
}

    function onDocKeyDown(ev) {
      if (!enabled || !activeMenuEl) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeContextMenu(); }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); highlightMenuIndex(activeMenuIndex + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); highlightMenuIndex(activeMenuIndex - 1); }
      else if (ev.key === 'Enter' && activeMenuIndex >= 0 && activeMenuItems[activeMenuIndex]) { ev.preventDefault(); activeMenuItems[activeMenuIndex].click(); }
    }

    function cancelPendingPointerRaf() {
      if (pointerMoveRaf !== null) { try { W?.cancelAnimationFrame?.(pointerMoveRaf); } catch (_) {} pointerMoveRaf = null; }
      pendingPointerTarget = null; lastHitCache = null; lastPtrEvalTarget = null; lastPtrEvalX = lastPtrEvalY = -9999;
    }

    function shouldBindPointerMove() {
      if (!mounted || !enabled || !D || windowBlurred || D.hidden) return false;
      if (typeof D.hasFocus === 'function' && D.hasFocus() === false) return false;
      return ((urlHighlight?.size || 0) + (pathHighlight?.size || 0)) > 0;
    }

    function syncPointerMoveBinding() {
      const want = shouldBindPointerMove();
      if (want === pointerMoveBound) return;
      if (!D) { pointerMoveBound = false; return; }
      if (want) {
        D.addEventListener('mousemove', onDocPointerMove, { passive: true });
        pointerMoveBound = true;
      } else {
        D.removeEventListener('mousemove', onDocPointerMove, { passive: true });
        pointerMoveBound = false;
        cancelPendingPointerRaf();
        if (hoverTokenActive) setHoverTokenCursor(false);
      }
    }

    function onWindowFocus() {
      windowBlurred = false;
      syncPointerMoveBinding();
    }

    function onWindowBlurOrScroll(ev) {
      if (activeMenuEl) { if (ev?.type === 'scroll' && findClosest(ev.target, '.ag-omni-menu')) return; closeContextMenu(); }
      cancelPendingPointerRaf(); if (hoverTokenActive) setHoverTokenCursor(false);
      if (ev?.type === 'blur') { windowBlurred = true; syncPointerMoveBinding(); }
      else if (ev?.type === 'visibilitychange') syncPointerMoveBinding();
      if (mountedAuxSwitches.size > 0) {
        if (ev?.type === 'resize') scheduleAuxLayoutSync(false);
        else if (ev?.type === 'scroll') scheduleAuxLayoutSync(true);
      }
    }
    function findMountedAuxRec(ctx) {
      for (const rec of mountedAuxSwitches) {
        if (ctx?.target && rec.iframe === ctx.target) return rec;
        if (ctx?.filePath && rec.filePath === ctx.filePath) return rec;
      }
      return Array.from(mountedAuxSwitches).find((r) => r.activeMode === 'workbench' && r.iframe?.isConnected) || null;
    }

    function listStripNativeTabs(ctx) {
      const strip = ctx?.stripEl?.isConnected ? ctx.stripEl : D?.querySelector?.('[data-side-panel-strip]');
      if (!strip || typeof strip.querySelectorAll !== 'function') return { strip: null, tabs: [], targetTab: null, targetIdx: -1 };
      const tabs = Array.from(strip.querySelectorAll('[data-tab-id], [role="tab"]')).filter(
        (el) => el && el.getAttribute?.('data-ag-ss-main-tab-btn') !== '1'
      );
      let targetTab = ctx?.tabEl && tabs.includes(ctx.tabEl) ? ctx.tabEl : null;
      if (!targetTab && ctx?.tabId) targetTab = tabs.find((el) => el.getAttribute?.('data-tab-id') === ctx.tabId) || null;
      if (!targetTab) {
        const aid = strip.getAttribute?.('data-active-tab-id');
        if (aid) targetTab = tabs.find((el) => el.getAttribute?.('data-tab-id') === aid) || null;
      }
      return { strip, tabs, targetTab, targetIdx: targetTab ? tabs.indexOf(targetTab) : -1 };
    }

    function readTabFiberHandlers(tabEl) {
      if (!tabEl || typeof Object.keys !== 'function') return null;
      try {
        const fk = Object.keys(tabEl).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactProps$'));
        let f = fk ? tabEl[fk] : null;
        for (let d = 0; f && d < 8; d++, f = f.return) {
          const p = f.memoizedProps || f.pendingProps;
          if (p && (typeof p.onClose === 'function' || typeof p.onCloseOtherTabs === 'function')) return p;
        }
      } catch (_) {}
      return null;
    }

    function closeSingleStripTab(tabEl) {
      if (!tabEl) return false;
      const fp = readTabFiberHandlers(tabEl);
      if (typeof fp?.onClose === 'function') {
        try { fp.onClose(); return true; } catch (_) {}
      }
      const innerBtn = tabEl.querySelector?.('button[aria-label*="Close" i], button[aria-label*="关闭"], [data-testid*="close"]');
      if (innerBtn?.click) { innerBtn.click(); return true; }
      const sibBtns = Array.from(tabEl.parentElement?.querySelectorAll?.('button') || []);
      const sibClose = sibBtns.find((b) => b !== tabEl && /close|关闭/i.test(String(b.getAttribute?.('aria-label') || b.getAttribute?.('title') || '')));
      if (sibClose?.click) { sibClose.click(); return true; }
      return false;
    }

    function handleAuxAction(action, ctx) {
      if (action === 'close' || action === 'close-others' || action === 'close-right') {
        const { tabs, targetTab, targetIdx } = listStripNativeTabs(ctx);
        if (!targetTab || targetIdx < 0) return false;
        if (action === 'close') return closeSingleStripTab(targetTab);
        if (action === 'close-others') {
          const others = tabs.filter((_, i) => i !== targetIdx);
          if (!others.length) return false;
          const fp = readTabFiberHandlers(targetTab);
          if (typeof fp?.onCloseOtherTabs === 'function') {
            try { fp.onCloseOtherTabs(); return true; } catch (_) {}
          }
          let closed = 0;
          for (let i = others.length - 1; i >= 0; i--) { if (closeSingleStripTab(others[i])) closed++; }
          return closed > 0;
        }
        const rightTabs = tabs.slice(targetIdx + 1);
        if (!rightTabs.length) return false;
        let closed = 0;
        for (let i = rightTabs.length - 1; i >= 0; i--) { if (closeSingleStripTab(rightTabs[i])) closed++; }
        return closed > 0;
      }
      if (action === 'toggle-fullscreen') {
        D?.querySelector?.('[data-testid="toggle-maximize-pane"]')?.click?.();
        return true;
      }
      if (action === 'open-link' && ctx?.href) {
        void openUrl(ctx.href, 'auto');
        return true;
      }
      if (ctx?.isArtifact) {
        const artApi = W?.__agPrismArtifactPolish || G.__agPrismArtifactPolish;
        if (action === 'toggle-toc') { artApi?.toggleToc?.(); return true; }
        if (action === 'toggle-width') { artApi?.toggleWidth?.(); return true; }
        return false;
      }
      const rec = findMountedAuxRec(ctx);
      if (action === 'open-editor') {
        if (rec?.switchMode) { void rec.switchMode(false); return true; }
        const fp = ctx?.filePath || rec?.filePath || '';
        if (fp) { void openExternalTarget(fp); return true; }
        return false;
      }
      if (action === 'open-external') {
        const fp = ctx?.filePath || rec?.filePath || '';
        if (fp) { void openExternalTarget(fp); return true; }
        return false;
      }
      if (action === 'toggle-source' || action === 'toggle-toc' || action === 'toggle-width' || action === 'reload') {
        if (rec?.iframe?.contentWindow && serverMeta?.baseUrl) {
          try {
            rec.iframe.contentWindow.postMessage({ type: 'ag-prism-workbench-command', action }, serverMeta.baseUrl);
            return true;
          } catch (_) {}
        }
        if (action === 'toggle-source' && rec?.switchMode) {
          void rec.switchMode(rec.activeMode !== 'workbench');
          return true;
        }
      }
      return false;
    }

    function onWindowMessage(ev) {
      if (!enabled || !ev || !ev.data || typeof ev.data !== 'object' || !serverMeta?.baseUrl || ev.origin !== serverMeta.baseUrl) return;
      let matchedRec = null;
      for (const rec of mountedAuxSwitches) {
        if (rec.iframe && rec.iframe.isConnected && ev.source === rec.iframe.contentWindow) {
          matchedRec = rec;
          break;
        }
      }
      if (!matchedRec) return;
      if (ev.data.type === 'ag-prism-workbench-dismiss') {
        try { (W?.__agPrismContextMenu || G.__agPrismContextMenu)?.close?.(true); } catch (_) {}
        return;
      }
      if (ev.data.type === 'ag-prism-workbench-ready') {
        matchedRec.iframe.setAttribute('data-wb-ready', '1');
        matchedRec.annotatable = Boolean(ev.data.canAnnotate);
        if (matchedRec.layer) {
          if (matchedRec.annotatable) matchedRec.layer.setAttribute('data-wb-annotatable', '1');
          else matchedRec.layer.removeAttribute('data-wb-annotatable');
        }
        try { (W?.__agPrismSideStage || G.__agPrismSideStage)?.syncStageNow?.(); } catch (_) {}
        pushWorkbenchSyncToIframe(matchedRec.iframe, { filePath: matchedRec.filePath, floatingComposerInset: matchedRec.floatingComposerInset || 0 });
        return;
      }
      if (ev.data.type === 'ag-prism-workbench-state') {
        matchedRec.annotatable = Boolean(ev.data.canAnnotate);
        if (matchedRec.layer) {
          if (matchedRec.annotatable) matchedRec.layer.setAttribute('data-wb-annotatable', '1');
          else matchedRec.layer.removeAttribute('data-wb-annotatable');
        }
        try { (W?.__agPrismSideStage || G.__agPrismSideStage)?.syncStageNow?.(); } catch (_) {}
        return;
      }
      if (ev.data.type === 'ag-prism-workbench-start-capture') {
        (W?.__agPrismSideStage || G.__agPrismSideStage)?.startCapture?.();
        return;
      }
      if (ev.data.type === 'ag-prism-workbench-aux-action') {
        handleAuxAction(ev.data.action, { filePath: ev.data.path || matchedRec.filePath, target: matchedRec.iframe });
        return;
      }
      if (ev.data.type === 'ag-prism-workbench-contextmenu') {
        const cm = W?.__agPrismContextMenu || G.__agPrismContextMenu;
        if (!cm?.openAt) return;
        const ir = matchedRec.iframe.getBoundingClientRect?.() || { left: 0, top: 0 };
        const hostX = Math.round((ir.left || 0) + (Number(ev.data.clientX) || 0));
        const hostY = Math.round((ir.top || 0) + (Number(ev.data.clientY) || 0));
        const wbKind = String(ev.data.workbenchKind || detectPreviewKind(matchedRec.filePath) || '');
        const rawHref = String(ev.data.href || '').trim();
        let safeHref = '';
        if (/^https?:\/\//i.test(rawHref)) {
          try { const u = new URL(rawHref); if (u.protocol === 'http:' || u.protocol === 'https:') safeHref = u.href; } catch (_) {}
        }
        const kind = ev.data.contextKind === 'code-block'
          ? 'aux-code'
          : (ev.data.contextKind === 'link' && safeHref)
            ? 'aux-link'
            : (wbKind === 'image' && ev.data.contextKind === 'image')
              ? 'aux-image'
              : 'aux-preview';
        const ctx = {
          zone: 'aux',
          kind,
          workbenchKind: wbKind,
          isCanvasMode: Boolean(ev.data.isCanvasMode),
          canAnnotate: Boolean(ev.data.canAnnotate),
          isWorkbenchMd: wbKind === 'markdown',
          isWorkspaceFile: Boolean(matchedRec.filePath),
          filePath: matchedRec.filePath,
          tabTitle: ev.data.title || getBaseName(matchedRec.filePath),
          selectedText: String(ev.data.selectedText || ''),
          codeText: String(ev.data.codeText || ''),
          codeLang: String(ev.data.codeLang || ''),
          href: safeHref,
          markdownText: String(ev.data.markdownText || ''),
          isSourceMode: Boolean(ev.data.isSourceMode),
          canToggleWidth: Boolean(ev.data.canToggleWidth),
          widthMode: ev.data.widthMode || 'centered',
          target: matchedRec.iframe,
          bodyEl: matchedRec.hostEl,
        };
        cm.openAt(hostX, hostY, { ctx, target: matchedRec.iframe, selectedText: ctx.selectedText });
      }
    }

    function isExcludedElement(el) {
      if (!el || el.nodeType !== 1) return true;
      if (SKIP_WALK_TAGS.has(el.tagName)) return true;
      let staticExcluded = excludedElCache.get(el);
      if (staticExcluded === undefined) {
        staticExcluded = Boolean(findClosest(el, STATIC_EXCLUDED_SELECTOR));
        excludedElCache.set(el, staticExcluded);
      }
      if (staticExcluded) return true;
      return Boolean(findClosest(el, STREAMING_EXCLUDED_SELECTOR));
    }

    function isExcludedFromLinkify(node) {
      return isExcludedElement(node?.parentElement);
    }

    function ensureHighlightRegistries() {
      if (!supportsHighlightApi()) return false;
      if (!urlHighlight) {
        urlHighlight = new W.Highlight();
        W.CSS.highlights.set(HL_URL_NAME, urlHighlight);
      }
      if (!pathHighlight) {
        pathHighlight = new W.Highlight();
        W.CSS.highlights.set(HL_PATH_NAME, pathHighlight);
      }
      return true;
    }

    function collectHighlightAncestors(parentEl) {
      const list = [];
      let cur = parentEl;
      for (let depth = 0; cur && cur.nodeType === 1 && depth < 4; depth++) {
        list.push(cur);
        if (typeof cur.matches === 'function' && cur.matches(SCAN_CONTAINER_SELECTOR)) break;
        cur = cur.parentElement;
      }
      return list;
    }

    function adjustHighlightedAncestors(ancestors, delta) {
      if (!ancestors || !ancestors.length) return;
      for (let i = 0; i < ancestors.length; i++) {
        const el = ancestors[i];
        const next = (highlightedParentCount.get(el) || 0) + delta;
        if (next > 0) highlightedParentCount.set(el, next);
        else highlightedParentCount.delete(el);
      }
    }

    function clearHighlightEntryForNode(textNode) {
      const prev = textNodeTokenMap.get(textNode);
      if (prev && prev.spans) {
        for (const sp of prev.spans) {
          if (sp.range) {
            urlHighlight?.delete?.(sp.range);
            pathHighlight?.delete?.(sp.range);
          }
        }
      }
      if (prev && prev.ancestors) {
        adjustHighlightedAncestors(prev.ancestors, -1);
      }
      textNodeTokenMap.delete(textNode);
      trackedHighlightNodes.delete(textNode);
      syncPointerMoveBinding();
    }

    let lastPruneAt = 0;
    function pruneDisconnectedHighlights(force = false) {
      const now = Date.now();
      if (!force && now - lastPruneAt < (trackedHighlightNodes.size >= 256 ? 1200 : 3000)) return;
      lastPruneAt = now;
      if (trackedHighlightNodes.size) {
        for (const tn of Array.from(trackedHighlightNodes)) {
          const prev = textNodeTokenMap.get(tn);
          const curParent = tn.parentElement || null;
          if (!tn.isConnected || !curParent) {
            clearHighlightEntryForNode(tn);
            continue;
          }
          if (prev && prev.parentEl !== curParent) {
            excludedElCache.delete(curParent);
            if (isExcludedElement(curParent)) {
              clearHighlightEntryForNode(tn);
              continue;
            }
            adjustHighlightedAncestors(prev.ancestors, -1);
            prev.parentEl = curParent;
            prev.ancestors = collectHighlightAncestors(curParent);
            adjustHighlightedAncestors(prev.ancestors, 1);
          } else if (isExcludedElement(curParent)) {
            clearHighlightEntryForNode(tn);
          }
        }
      }
      if (createdAutolinks.size > 0) {
        for (const el of createdAutolinks) {
          if (!el || el.isConnected === false) createdAutolinks.delete(el);
        }
      }
      if (decoratedMermaidBoxes.size > 0) {
        for (const el of decoratedMermaidBoxes) {
          if (!el || el.isConnected === false) decoratedMermaidBoxes.delete(el);
        }
      }
      if (openedNativeTabs.length > 128) {
        openedNativeTabs.splice(0, openedNativeTabs.length - 128);
      }
      if (mountedAuxSwitches.size > 0) {
        for (const rec of Array.from(mountedAuxSwitches)) {
          if (!rec?.hostEl?.isConnected) unmountSingleAuxSwitch(rec);
        }
      }
    }

    function registerHighlightOnTextNode(textNode) {
      const raw = textNode.nodeValue || '';
      const existing = textNodeTokenMap.get(textNode);
      if (!existing && !mayContainBareToken(raw)) return;
      const curParent = textNode.parentElement || null;
      if (existing && existing.parentEl !== curParent && curParent) {
        excludedElCache.delete(curParent);
      }
      if (isExcludedFromLinkify(textNode)) {
        if (existing) clearHighlightEntryForNode(textNode);
        return;
      }
      if (existing && existing.rawValue === raw) {
        if (existing.parentEl !== curParent) {
          adjustHighlightedAncestors(existing.ancestors, -1);
          existing.parentEl = curParent;
          existing.ancestors = collectHighlightAncestors(curParent);
          adjustHighlightedAncestors(existing.ancestors, 1);
        }
        return;
      }

      const tokens = tokenizeBareText(raw);
      if (!tokens) {
        if (existing) clearHighlightEntryForNode(textNode);
        return;
      }

      ensureHighlightRegistries();
      const oldSpans = existing?.spans || [];
      const reusedOld = oldSpans.length ? new Uint8Array(oldSpans.length) : null;
      const spans = [];
      for (const tok of tokens) {
        if (tok.type === 'text') continue;
        let reusedRange = null;
        for (let k = 0; k < oldSpans.length; k++) {
          if (reusedOld[k]) continue;
          const prev = oldSpans[k];
          if (prev.range && prev.type === tok.type && prev.start === tok.start && prev.end === tok.end) {
            reusedOld[k] = 1;
            reusedRange = prev.range;
            break;
          }
        }
        if (reusedRange) {
          spans.push({ ...tok, range: reusedRange });
          continue;
        }
        try {
          const range = D.createRange();
          range.setStart(textNode, tok.start);
          range.setEnd(textNode, tok.end);
          if (tok.type === 'url') urlHighlight.add(range);
          else pathHighlight.add(range);
          spans.push({ ...tok, range });
        } catch (_) {}
      }
      for (let k = 0; k < oldSpans.length; k++) {
        if (!reusedOld[k] && oldSpans[k].range) {
          urlHighlight?.delete?.(oldSpans[k].range);
          pathHighlight?.delete?.(oldSpans[k].range);
        }
      }
      if (spans.length > 0) {
        const ancestors = existing && existing.parentEl === curParent ? existing.ancestors : collectHighlightAncestors(curParent);
        if (!existing || existing.parentEl !== curParent) {
          if (existing?.ancestors) adjustHighlightedAncestors(existing.ancestors, -1);
          adjustHighlightedAncestors(ancestors, 1);
        }
        textNodeTokenMap.set(textNode, { rawValue: raw, spans, parentEl: curParent, ancestors });
        trackedHighlightNodes.add(textNode);
        syncPointerMoveBinding();
      } else if (existing) {
        clearHighlightEntryForNode(textNode);
      } else {
        syncPointerMoveBinding();
      }
    }

    function linkifyTextNodeFallback(textNode) {
      if (!D || !textNode || processedTextNodes.has(textNode)) return;
      processedTextNodes.add(textNode);
      const raw = textNode.nodeValue || '';
      if (!mayContainBareToken(raw) || isExcludedFromLinkify(textNode)) return;

      const tokens = tokenizeBareText(raw);
      if (!tokens) return;
      const parent = textNode.parentNode;
      if (!parent) return;

      const frag = D.createDocumentFragment();
      for (const tok of tokens) {
        if (tok.type === 'text') {
          const tn = D.createTextNode(tok.value);
          processedTextNodes.add(tn);
          frag.appendChild(tn);
        } else {
          const span = markNoTranslate(D.createElement('span'));
          span.className = 'ag-omni-autolink';
          span.setAttribute('role', 'link');
          span.tabIndex = 0;
          span.textContent = tok.display;
          if (tok.type === 'url') {
            span.setAttribute('data-omni-url', tok.url);
          } else {
            span.setAttribute('data-omni-path', tok.filePath);
            if (tok.lineStart) span.setAttribute('data-omni-line-start', String(tok.lineStart));
            if (tok.lineEnd) span.setAttribute('data-omni-line-end', String(tok.lineEnd));
          }
          createdAutolinks.add(span);
          frag.appendChild(span);
        }
      }
      parent.replaceChild(frag, textNode);
    }

    function scanContainerForBareTokens(container) {
      if (!D || !container || container.nodeType !== 1) return;
      if (isExcludedElement(container)) return;

      const useHighlights = supportsHighlightApi();
      const handleNode = useHighlights ? registerHighlightOnTextNode : linkifyTextNodeFallback;

      if (typeof D.createTreeWalker === 'function') {
        const walker = D.createTreeWalker(container, 4 /* SHOW_TEXT */, {
          acceptNode(node) {
            if (!useHighlights && processedTextNodes.has(node)) return 2;
            const raw = node.nodeValue || '';
            if (!mayContainBareToken(raw) && (!useHighlights || !textNodeTokenMap.has(node))) return 2;
            if (isExcludedFromLinkify(node)) return 2;
            return 1;
          },
        });
        const batch = [];
        let cur;
        while ((cur = walker.nextNode()) && batch.length < 400) batch.push(cur);
        for (let i = 0; i < batch.length; i++) handleNode(batch[i]);
      } else {
        const walk = (el, budget) => {
          if (!el || budget.n <= 0) return;
          if (el.nodeType === 3) {
            budget.n--;
            handleNode(el);
            return;
          }
          if (el.nodeType !== 1) return;
          if (isExcludedElement(el)) return;
          for (const k of Array.from(el.childNodes || [])) walk(k, budget);
        };
        walk(container, { n: 400 });
      }
    }

    function decorateMermaidContainers(scopeEl) {
      if (!D || !scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;
      if (scopeEl.nodeType === 1 && !scopeEl.firstElementChild && !isMermaidContainer(scopeEl)) return;
      const candidates = scopeEl.querySelectorAll('[data-testid*="mermaid"], .mermaid, svg[id^="mermaid"], svg[aria-roledescription]');
      for (const node of candidates) {
        if (!isMermaidContainer(node)) continue;
        const box = node.tagName === 'SVG' && node.parentElement ? node.parentElement : node;
        if (!box || box.hasAttribute('data-omni-mermaid-box')) continue;
        const prevPos = box.style?.position || '';
        box.setAttribute('data-omni-mermaid-box', '1');
        if (prevPos) box.setAttribute('data-omni-orig-pos', prevPos);
        if (box.style && (!prevPos || prevPos === 'static')) box.style.position = 'relative';
        const btn = markNoTranslate(D.createElement('button'));
        btn.type = 'button';
        btn.className = 'ag-omni-mermaid-zoom-btn';
        btn.setAttribute('data-testid', 'ag-omni-mermaid-zoom');
        btn.setAttribute('data-ag-prism-omni-owned', '1');
        const label = getStrings().omniZoomDiagram;
        btn.textContent = `⤢ ${label}`;
        btn.title = label;
        btn.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const svgEl = box.tagName === 'SVG' ? box : box.querySelector?.('svg');
          if (svgEl) void openFile('', { kind: 'mermaid', mode: 'workbench', rawContent: svgEl.outerHTML, title: getStrings().omniZoomDiagram });
        });
        box.appendChild(btn);
        decoratedMermaidBoxes.add(box);
      }
    }
    const {
      syncAllAuxLayerRects, cancelAuxLayoutSync, scheduleAuxLayoutSync,
      syncAuxBarUi, unmountSingleAuxSwitch, decorateAuxUnsupportedViews, disconnectAuxObserver,
    } = _auxOverlayMod.createOmniAuxOverlay({
      W, D, isEnabled: () => enabled, isDestroyed: () => destroyed, getServerMeta: () => serverMeta,
      isRemote, getStrings, markNoTranslate, getAuxPortal, ensureServerMeta, openFile, buildViewerUrl,
      detectPreviewKind, pushWorkbenchSyncToIframe, mountedAuxSwitches, auxSwitchByHost, auxSwitchByView,
      callOmniRpc, firstAttr, parseByteSize, readFiberFileHint, readFiberSizeHint, findClosest,
      matchesShallowHostError, parseFileUriToPath, getFileExt,
      AUTO_PREVIEW_MAX_BYTES, AUX_SWITCHABLE_EXTS, AUTO_PREVIEW_EXTS, AUX_FILE_VIEW_SELECTOR,
    });
function runScanNow(targetRoot) {
if (!enabled || !D) return;
const root = targetRoot || D.body || D.documentElement;
if (!root || root.nodeType !== 1) return;
pruneDisconnectedHighlights();
if (typeof root.matches === 'function' && root.matches(SCAN_CONTAINER_SELECTOR)) scanContainerForBareTokens(root);
else if (typeof root.querySelectorAll === 'function') for (const c of root.querySelectorAll(SCAN_CONTAINER_SELECTOR)) scanContainerForBareTokens(c);
decorateMermaidContainers(root);
decorateAuxUnsupportedViews(root);
}
function isIgnoredMutationTarget(node, batchCache) {
let cur = node && node.nodeType === 1 ? node : node?.parentElement, sawExplicitScan = false, trail = null;
const finish = (val) => { if (batchCache && !sawExplicitScan && trail) for (let i = 0; i < trail.length; i++) batchCache.set(trail[i], val); return val; };
for (let d = 0; cur && d < 24; d++, cur = cur.parentElement) {
if (batchCache && !sawExplicitScan) {
const cached = batchCache.get(cur);
if (cached !== undefined) return finish(cached);
(trail || (trail = [])).push(cur);
}
const scanAttr = cur.getAttribute?.('data-omni-scan');
if (scanAttr !== null && scanAttr !== undefined && scanAttr !== 'false' && scanAttr !== '0') sawExplicitScan = true;
if (!sawExplicitScan && cur.hasAttribute?.('data-ag-owned')) return finish(true);
const id = cur.id;
if (id === 'ag-prism-pulse-bar' || id === 'ag-pulse-status-bar' || id === 'ag-cs-settings-sec' || id === 'agy-theme-switcher' || id === 'agy-theme-menu' || id === 'antigravity-quota-widget' || id === 'antigravity-translation-audit' || id === 'ag-usage-monitor-capsule' || id === 'ag-usage-monitor-portal' || id === 'ag-office-container-v6' || id === 'ag-office-container-v5') return finish(true);
if (cur.hasAttribute?.('data-agy-hans-ui')) return finish(true);
if (!sawExplicitScan && cur.getAttribute?.('role') === 'dialog') return finish(true);
if (cur.hasAttribute?.('data-hover-card-popup') || cur.tagName === 'ASIDE') return finish(true);
if (d === 0) {
const f = cur.firstElementChild;
if (f?.hasAttribute?.('data-hover-card-popup') || f?.firstElementChild?.hasAttribute?.('data-hover-card-popup')) return finish(true);
if (cur.hasAttribute?.('data-base-ui-portal') && cur.querySelector?.('[data-hover-card-popup]')) return finish(true);
}
const tid = cur.getAttribute?.('data-testid');
if (tid === 'agent-input-box' || tid === 'conversation-row-sidebar' || tid === 'conversation-list-sidebar' || tid === 'project-header') return finish(true);
if (cur.parentElement?.getAttribute?.('data-testid') === 'sidebar-split' && cur === cur.parentElement.firstElementChild) return finish(true);
const cls = typeof cur.className === 'string' ? cur.className : '';
if (cls && (cls.indexOf('ag-prism-thought-') !== -1 || cls.indexOf('ag-omni-') !== -1 || cls.indexOf('ces-root') !== -1 || cls.indexOf('ag-cs-stream-chunk') !== -1 || cls.indexOf('ag-cs-code-scan') !== -1 || cls.indexOf('ag-cs-crab') !== -1 || cls.indexOf('ag-cs-conv-aura-host') !== -1 || cls.indexOf('ag-cs-ripple-host') !== -1 || cls.indexOf('ag-anim-icon') !== -1 || cls.indexOf('ag-cs-thinking-spark') !== -1 || cls.indexOf('ag-cs-prism-rim-cv') !== -1 || cls.indexOf('ag-cs-smooth-caret') !== -1 || cls.indexOf('ag-v2-mascot-') !== -1 || cls.indexOf('ag-v2-chroma-fx') !== -1)) return finish(true);
}
return finish(false);
}
function scheduleTextNodeHighlight(textNode) {
if (!enabled || !textNode || textNode.nodeType !== 3) return;
const raw = textNode.nodeValue || '';
const tracked = textNodeTokenMap.has(textNode);
if (!mayContainBareToken(raw) && !tracked) return;
if (!tracked && (!textNode.parentElement || !findClosest(textNode.parentElement, SCAN_CONTAINER_SELECTOR))) {
return;
}
pendingTextNodes.add(textNode);
if (textScanTimer) return;
const delay = D?.documentElement?.hasAttribute?.('data-ag-cs-stream-active') ? 480 : 120;
textScanTimer = setTimeout(() => {
textScanTimer = null;
if (!enabled) {
pendingTextNodes.clear();
return;
}
const batch = Array.from(pendingTextNodes);
pendingTextNodes.clear();
for (let i = 0; i < batch.length; i++) {
const tn = batch[i];
if (!tn.isConnected) clearHighlightEntryForNode(tn);
else registerHighlightOnTextNode(tn);
}
}, delay);
}
function hasPendingAncestor(el, set) {
let cur = el?.parentElement;
while (cur) {
if (set.has(cur)) return true;
cur = cur.parentElement;
}
return false;
}
function drainScanWorkQueue() {
scanSliceTimer = null;
if (!enabled) { scanWorkQueue.length = 0; scanWorkSet.clear(); scanWorkHead = 0; return; }
const nowFn = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const t0 = nowFn();
let scannedAuxSplit = false, processed = 0;
while (scanWorkHead < scanWorkQueue.length) {
const r = scanWorkQueue[scanWorkHead];
scanWorkQueue[scanWorkHead++] = null;
scanWorkSet.delete(r);
if (!r || !r.isConnected) continue;
if (findClosest(r, SCAN_CONTAINER_SELECTOR)) scanContainerForBareTokens(r);
else if (typeof r.querySelectorAll === 'function') for (const c of r.querySelectorAll(SCAN_CONTAINER_SELECTOR)) scanContainerForBareTokens(c);
decorateMermaidContainers(r);
if (!findClosest(r, '[data-testid="conversation-view"]')) {
const auxRoot = !scannedAuxSplit && (findClosest(r, AUX_PANE_ANCHOR_SEL) || r.querySelector?.(AUX_PANE_ANCHOR_SEL));
if (auxRoot) { scannedAuxSplit = true; decorateAuxUnsupportedViews(auxRoot); syncArtifactPolish(auxRoot); }
else if ((typeof r.matches === 'function' && r.matches(AUX_FILE_VIEW_SELECTOR)) || r.querySelector?.(AUX_FILE_VIEW_SELECTOR)) decorateAuxUnsupportedViews(r);
else if ((typeof r.matches === 'function' && r.matches('[data-testid="artifact-view"]')) || r.querySelector?.('[data-testid="artifact-view"]')) syncArtifactPolish(r);
}
processed += 1;
if (scanWorkHead < scanWorkQueue.length && nowFn() - t0 >= 6) {
if (scanWorkHead > 64) { scanWorkQueue.splice(0, scanWorkHead); scanWorkHead = 0; }
scanSliceTimer = setTimeout(drainScanWorkQueue, 0);
return;
}
}
scanWorkQueue.length = 0;
scanWorkHead = 0;
}
function scheduleIncrementalScan(node) {
if (!enabled || !D) return;
const el = node && node.nodeType === 1 ? node : node?.parentElement;
if (el) pendingScanRoots.add(el);
if (scanTimer) return;
const delay = D.documentElement?.hasAttribute?.('data-ag-cs-stream-active') ? 280 : 60;
scanTimer = setTimeout(() => {
scanTimer = null;
if (!enabled) { pendingScanRoots.clear(); return; }
pruneDisconnectedHighlights();
const rootSet = new Set(pendingScanRoots);
pendingScanRoots.clear();
for (const r of rootSet) {
if (!r || !r.isConnected || (rootSet.size > 1 && hasPendingAncestor(r, rootSet))) continue;
if (!scanWorkSet.has(r)) { scanWorkSet.add(r); scanWorkQueue.push(r); }
}
if (scanWorkHead < scanWorkQueue.length && !scanSliceTimer) drainScanWorkQueue();
}, delay);
}
function ensureStyleInjected() {
if (!D) return;
let styleEl = D.getElementById?.(STYLE_EL_ID);
if (!styleEl) {
styleEl = D.createElement('style');
styleEl.id = STYLE_EL_ID;
styleEl.textContent = OMNI_CSS;
(D.head || D.documentElement)?.appendChild?.(styleEl);
}
}
function unwrapAllModifications() {
if (textScanTimer) { clearTimeout(textScanTimer); textScanTimer = null; }
pendingTextNodes.clear(); lastHitCache = null; lastPtrEvalTarget = null; lastPtrEvalX = lastPtrEvalY = -9999;
for (const tn of Array.from(trackedHighlightNodes)) clearHighlightEntryForNode(tn);
trackedHighlightNodes.clear();
if (urlHighlight) { try { urlHighlight.clear(); } catch (_) {} urlHighlight = null; }
if (pathHighlight) { try { pathHighlight.clear(); } catch (_) {} pathHighlight = null; }
syncPointerMoveBinding();
try { W?.CSS?.highlights?.delete?.(HL_URL_NAME); W?.CSS?.highlights?.delete?.(HL_PATH_NAME); } catch (_) {}
setHoverTokenCursor(false);
const parentsToNormalize = new Set();
for (const span of Array.from(createdAutolinks)) {
const p = span.parentNode;
if (p && D) { p.replaceChild(D.createTextNode(span.textContent || ''), span); parentsToNormalize.add(p); }
else try { span.remove?.(); } catch (_) {}
}
createdAutolinks.clear();
for (const p of parentsToNormalize) try { p.normalize?.(); } catch (_) {}
for (const box of Array.from(decoratedMermaidBoxes)) {
box.querySelectorAll?.('.ag-omni-mermaid-zoom-btn').forEach((b) => b.remove());
if (box.style) box.style.position = box.getAttribute?.('data-omni-orig-pos') || '';
box.removeAttribute?.('data-omni-orig-pos'); box.removeAttribute?.('data-omni-mermaid-box');
}
decoratedMermaidBoxes.clear();
for (const rec of Array.from(mountedAuxSwitches)) unmountSingleAuxSwitch(rec);
mountedAuxSwitches.clear();
if (artifactPolishCtl) { try { artifactPolishCtl.destroy(); } catch (_) {} artifactPolishCtl = null; }
}
function getDomBus() { return (W && (W.__agDomBus || W.__agPrismDomBus)) || null; }
function ensureRootAttrObserver() {
if (!D?.documentElement || !W || rootAttrObserver) return;
const rootAttrFilter = ['data-ag-theme-id', 'data-ag-borealis-polarity', 'data-ag-borealis-preset', 'data-ag-cs-theme', 'data-ag-cs-palette', 'data-ag-cs-light-preset', 'data-ag-cs-accent', 'data-ag-cs-corners', 'data-ag-cs-motion', 'data-ag-cs-lang', 'data-ag-prism-omni', 'data-ag-prism-link-target'];
const onRootAttrs = (mutations) => {
let needSync = false;
for (const m of mutations) {
const attr = m.attributeName;
if (attr === 'data-ag-prism-omni') {
const v = D.documentElement.getAttribute('data-ag-prism-omni');
if (v === 'off' && enabled) { sync({ omniModule: 'off' }); return; }
if (v === 'on' && !enabled) { sync({ omniModule: 'on' }); return; }
} else if (attr === 'data-ag-prism-link-target') {
const lt = D.documentElement.getAttribute('data-ag-prism-link-target');
if (lt === 'builtin' || lt === 'external') linkTarget = lt;
} else needSync = true;
}
if (needSync && enabled) broadcastThemeAndLocaleSync();
};
const bus = getDomBus();
if (bus && typeof bus.subscribe === 'function') {
rootAttrObserver = { disconnect: bus.subscribe('omni-root-attr', onRootAttrs, { doc: D, win: W, priority: 'high', observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: rootAttrFilter } }) };
return;
}
if (typeof W.MutationObserver !== 'function') return;
rootAttrObserver = new W.MutationObserver(onRootAttrs);
rootAttrObserver.observe(D.documentElement, { attributes: true, attributeFilter: rootAttrFilter });
}
function attachRuntime() {
if (mounted || !D || !W) return;
mounted = true; windowBlurred = false; installRpcResolver(); ensureStyleInjected(); ensureRootAttrObserver();
D.addEventListener('click', onDocClickCapture, true); D.addEventListener('contextmenu', onDocContextMenu, true);
D.addEventListener('keydown', onDocKeyDown, true);
D.addEventListener('visibilitychange', onWindowBlurOrScroll); D.addEventListener('scroll', onWindowBlurOrScroll, { capture: true, passive: true });
W.addEventListener?.('blur', onWindowBlurOrScroll); W.addEventListener?.('focus', onWindowFocus); W.addEventListener?.('resize', onWindowBlurOrScroll); W.addEventListener?.('message', onWindowMessage);
const domAttrFilter = ['data-ag-cs-spark-streaming', 'data-ag-cs-thought-streaming', 'data-active-file-uri', 'data-file-uri', 'data-uri', 'data-file-path', 'data-split-transition', 'data-side-panel-maximized'];
const onDomMutations = (mutations) => {
const batchIgnored = typeof WeakMap === 'function' ? new WeakMap() : null;
const auxCache = mountedAuxSwitches.size > 0 ? new Map() : null;
const inAuxSplit = (el) => {
if (!el) return false;
if (auxCache) { const h = auxCache.get(el); if (h !== undefined) return h; }
const v = Boolean(findClosest(el, AUX_PANE_ANCHOR_SEL));
if (auxCache) auxCache.set(el, v);
return v;
};
for (let i = 0; i < mutations.length; i++) {
const m = mutations[i];
if (isIgnoredMutationTarget(m.target, batchIgnored)) continue;
if (m.type === 'childList') {
const useHl = supportsHighlightApi(); let qAux = false;
for (let j = 0; j < m.addedNodes.length; j++) {
const n = m.addedNodes[j];
if ((n.nodeType !== 1 && n.nodeType !== 3) || isIgnoredMutationTarget(n, batchIgnored)) continue;
if (useHl && n.nodeType === 3) {
scheduleTextNodeHighlight(n);
if (!qAux && mountedAuxSwitches.size > 0 && inAuxSplit(m.target)) { qAux = true; scheduleIncrementalScan(m.target); }
} else scheduleIncrementalScan(n);
}
if (!qAux && m.removedNodes.length > 0 && mountedAuxSwitches.size > 0 && inAuxSplit(m.target)) scheduleIncrementalScan(m.target);
} else if (m.type === 'characterData' && m.target) {
if (supportsHighlightApi() && m.target.nodeType === 3) {
scheduleTextNodeHighlight(m.target);
if (mountedAuxSwitches.size > 0 && inAuxSplit(m.target)) scheduleIncrementalScan(m.target);
} else scheduleIncrementalScan(m.target);
} else if (m.type === 'attributes') {
const a = m.attributeName;
if (a === 'data-split-transition' || a === 'data-side-panel-maximized') { if (mountedAuxSwitches.size > 0) scheduleAuxLayoutSync(false, a === 'data-split-transition'); }
else if ((a === 'data-ag-cs-spark-streaming' || a === 'data-ag-cs-thought-streaming') && m.target && !m.target.hasAttribute?.(a)) scheduleIncrementalScan(m.target);
else if ((a === 'data-active-file-uri' || a === 'data-file-uri' || a === 'data-uri' || a === 'data-file-path') && m.target && inAuxSplit(m.target)) scheduleIncrementalScan(m.target);
}
}
};
const bus = getDomBus();
if (bus && typeof bus.subscribe === 'function') {
domObserver = { disconnect: bus.subscribe('omni-dom', onDomMutations, { doc: D, win: W, priority: 'low', observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: domAttrFilter } }) };
} else if (typeof W.MutationObserver === 'function') {
domObserver = new W.MutationObserver(onDomMutations);
const obsRoot = D.body || D.documentElement;
if (obsRoot) domObserver.observe(obsRoot, { childList: true, subtree: true, attributes: true, attributeFilter: domAttrFilter });
}
runScanNow(D.body || D.documentElement);
syncPointerMoveBinding();
}
function detachRuntime(removeRootAttrs = false) {
if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
if (scanSliceTimer) { clearTimeout(scanSliceTimer); scanSliceTimer = null; }
if (textScanTimer) { clearTimeout(textScanTimer); textScanTimer = null; }
cancelPendingPointerRaf(); cancelAuxLayoutSync(); disconnectAuxObserver();
pendingScanRoots.clear(); scanWorkQueue.length = 0; scanWorkSet.clear(); scanWorkHead = 0; pendingTextNodes.clear();
if (domObserver) { try { domObserver.disconnect(); } catch (_) {} domObserver = null; }
if (removeRootAttrs && rootAttrObserver) { try { rootAttrObserver.disconnect(); } catch (_) {} rootAttrObserver = null; }
closeContextMenu(); purgeLegacyOmniDock(); unwrapAllModifications();
if (D) {
D.removeEventListener('click', onDocClickCapture, true); D.removeEventListener('contextmenu', onDocContextMenu, true);
D.removeEventListener('keydown', onDocKeyDown, true);
if (pointerMoveBound) { D.removeEventListener('mousemove', onDocPointerMove, { passive: true }); pointerMoveBound = false; }
D.removeEventListener('visibilitychange', onWindowBlurOrScroll); D.removeEventListener('scroll', onWindowBlurOrScroll, { capture: true, passive: true });
try { D.getElementById?.(STYLE_EL_ID)?.remove?.(); } catch (_) {}
for (const ap of Array.from(D.querySelectorAll?.('#ag-prism-aux-portal, [data-ag-prism-aux-portal="1"]') || [])) {
  if (!ap.children?.length) try { ap.remove(); } catch (_) {}
}
if (removeRootAttrs) { const pr = D.getElementById?.('ag-prism-overlay-portal'); if (pr && !pr.children?.length) try { pr.remove(); } catch (_) {} }
if (D.documentElement) {
D.documentElement.removeAttribute?.('data-ag-omni-hover-token');
if (removeRootAttrs) { D.documentElement.removeAttribute?.('data-ag-prism-omni'); D.documentElement.removeAttribute?.('data-ag-prism-link-target'); }
}
}
if (W) { W.removeEventListener?.('blur', onWindowBlurOrScroll); W.removeEventListener?.('focus', onWindowFocus); W.removeEventListener?.('resize', onWindowBlurOrScroll); W.removeEventListener?.('message', onWindowMessage); }
windowBlurred = false; mounted = false;
}
function sync(cfg = null, incomingServerMeta = null) {
purgeLegacyOmniDock();
if (isRemote()) serverMeta = null;
else if (incomingServerMeta && typeof incomingServerMeta === 'object' && incomingServerMeta.baseUrl) {
serverMeta = {
baseUrl: String(incomingServerMeta.baseUrl).replace(/\/+$/, ''),
token: String(incomingServerMeta.token || ''),
port: incomingServerMeta.port || null,
};
}
const rootEl = D?.documentElement;
const rawOmni =
cfg && cfg.omniModule !== undefined
? cfg.omniModule
: rootEl?.getAttribute?.('data-ag-prism-omni') || 'on';
const nextEnabled = rawOmni !== 'off' && rawOmni !== false;
if (destroyed && !nextEnabled) return getState();
destroyed = false;
const rawTarget =
cfg && cfg.linkTarget !== undefined
? cfg.linkTarget
: rootEl?.getAttribute?.('data-ag-prism-link-target') || linkTarget || 'builtin';
linkTarget = rawTarget === 'external' ? 'external' : 'builtin';
enabled = nextEnabled;
if (!enabled) {
detachRuntime(true);
return getState();
}
ensureRootAttrObserver();
if (rootEl?.setAttribute) {
if (rootEl.getAttribute('data-ag-prism-omni') !== 'on') {
rootEl.setAttribute('data-ag-prism-omni', 'on');
}
if (rootEl.getAttribute('data-ag-prism-link-target') !== linkTarget) {
rootEl.setAttribute('data-ag-prism-link-target', linkTarget);
}
}
attachRuntime();
broadcastThemeAndLocaleSync();
      return getState();
    }

    function destroy() {
      destroyed = true;
      enabled = false;
      if (rootAttrObserver) {
        try { rootAttrObserver.disconnect(); } catch (_) {}
        rootAttrObserver = null;
      }
      for (const item of pendingRpc.values()) {
        clearTimeout(item.timer);
        item.resolve({ ok: false, disposed: true });
      }
      pendingRpc.clear();
      logicalTabIdMap.clear();
      detachRuntime(true);
    }

    function getState() {
      return {
        version: VERSION,
        enabled,
        mounted,
        isRemote: isRemote(),
        highlightMode: supportsHighlightApi() ? 'css-highlights' : 'span-fallback',
        linkTarget,
        hasServerMeta: Boolean(serverMeta?.baseUrl && serverMeta?.token),
        serverMeta: serverMeta ? { ...serverMeta } : null,
        workspaceRoot: cachedWorkspaceRoot || discoverWorkspaceRoot() || '',
        dockOpen: false,
        lastOpenedTab: lastOpenedTab ? { ...lastOpenedTab } : null,
        openedTabsCount: openedNativeTabs.length,
        menuOpen: Boolean(activeMenuEl && activeMenuEl.isConnected),
      };
    }

    function hitTestAtPoint(x, y) {
      if (!enabled) return null;
      const hit = hitTestHighlightedToken(x, y);
      if (!hit) return null;
      return {
        kind: hit.kind === 'url' ? 'url' : 'file',
        filePath: hit.filePath || '',
        lineStart: hit.lineStart || null,
        lineEnd: hit.lineEnd || null,
        url: hit.url || '',
        rawText: hit.text || '',
      };
    }

    return {
      version: VERSION,
      sync,
      openUrl,
      openFile,
      hitTestAtPoint,
      openInHostNativeBrowserTab,
      openInBuiltinBrowser: openInHostNativeBrowserTab,
      openExternal: openExternalTarget,
      revealInFolder: revealFileInFolder,
      insertFileMention: insertFileMentionIntoComposer,
      toRelativePath: (p) => computeRelativePath(splitPathAndLineRange(p).pathPart, discoverWorkspaceRoot()),
      resolvePath: (raw) => callOmniRpc('resolvePath', { rawPath: raw, workspaceHint: discoverWorkspaceRoot() }),
      handleAuxAction,
      destroy,
      getState,
      _getOpenedTabs: () => openedNativeTabs.map((x) => ({ ...x })),
      _scanRoot: runScanNow,
    };
  }

  return {
    VERSION,
    PREVIEW_KIND_BY_EXT,
    AUTO_PREVIEW_EXTS,
    AUTO_PREVIEW_MAX_BYTES,
    matchesShallowHostError,
    detectRemoteAuthority,
    isRemoteWindow,
    createOmniClient,
    shortStableHash,
    normalizeLangCode,
    splitPathAndLineRange,
    parseFileUriToPath,
    detectPreviewKind,
    computeRelativePath,
    tokenizeBareText,
    extractTargetMeta,
  };
});
