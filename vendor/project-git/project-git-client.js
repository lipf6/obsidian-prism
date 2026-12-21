// Obsidian Prism - Ch31 Project Git Badge (侧栏项目行「+增 -删 · N 待提交」角标；数据经 Ch6 Inline Diff 绑定向守护进程只读拉取)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-project-git-css';
  const BADGE_ATTR = 'data-ag-prism-pgit';
  const POLL_MS = 4000;
  const DOM_DEBOUNCE_MS = 200;
  const RPC_TIMEOUT_MS = 8000;
  const MAX_PAYLOAD_CHARS = 15000;
  // @host-compat 侧栏项目行锚点（2026-12 agy 2.39 实测，与 project-partitions 通道一致）
  const SEL_LIST = '[data-testid="conversation-list-sidebar"]';
  const SEL_ROW = '[data-sidebar-section-drop-id]';
  const SEL_HEADER = '[data-testid="project-header"]';
  const SEL_LABEL = '[data-testid="project-header-label"]';

  // Pure ASCII CSS, zero :has(, zero backdrop-filter
  const CSS = [
    '.ag-prism-pgit{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;margin-left:6px;font-family:var(--ag-cs-mono-stack,ui-monospace,monospace);font-size:11px;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:auto;}',
    '.ag-prism-pgit-add{color:#5CE68B;}',
    '.ag-prism-pgit-del{color:#FF857D;}',
    '.ag-prism-pgit-n{padding:2px 5px;border-radius:5px;background:rgba(250,199,117,.16);color:#FAC775;}',
    'html[data-ag-cs-theme="light"] .ag-prism-pgit-add{color:#15803D;}',
    'html[data-ag-cs-theme="light"] .ag-prism-pgit-del{color:#B91C1C;}',
    'html[data-ag-cs-theme="light"] .ag-prism-pgit-n{background:rgba(186,117,23,.14);color:#854F0B;}',
  ].join('\n');

  const I18N = {
    'zh-CN': { files: '{n} 个文件待提交', untracked: '其中 {n} 个未跟踪', more: '… 另 {n} 个' },
    'zh-TW': { files: '{n} 個檔案待提交', untracked: '其中 {n} 個未追蹤', more: '… 另 {n} 個' },
    en: { files: '{n} files to commit', untracked: '{n} untracked', more: '... {n} more' },
    ja: { files: '未コミットのファイル {n} 件', untracked: 'うち未追跡 {n} 件', more: '... 他 {n} 件' },
    ko: { files: '커밋 대기 파일 {n}개', untracked: '추적되지 않음 {n}개', more: '... 외 {n}개' },
    es: { files: '{n} archivos por confirmar', untracked: '{n} sin seguimiento', more: '... {n} mas' },
    fr: { files: '{n} fichiers a valider', untracked: '{n} non suivis', more: '... {n} de plus' },
    de: { files: '{n} Dateien zum Committen', untracked: '{n} nicht verfolgt', more: '... {n} weitere' },
    tr: { files: 'Commit bekleyen {n} dosya', untracked: '{n} izlenmeyen', more: '... {n} tane daha' },
  };

  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const isFn = (v) => typeof v === 'function';

  /**
   * 解析界面语言：Prism 配置显式指定时优先，`auto` 时跟随浏览器语言，未覆盖的语种回退英文。
   *
   * @param {Window} win 宿主窗口
   * @returns {string} I18N 字典键
   */
  function resolveLang(win) {
    const cfgLang = safe(() => win.__agPrism?.getState?.()?.cfg?.language);
    const raw = String(cfgLang && cfgLang !== 'auto' ? cfgLang : (win.navigator?.language || 'en'));
    if (/^zh[-_](tw|hk|mo|hant)/i.test(raw)) return 'zh-TW';
    if (/^zh/i.test(raw)) return 'zh-CN';
    const base = raw.slice(0, 2).toLowerCase();
    return I18N[base] ? base : 'en';
  }

  /**
   * 生成角标悬停提示：分支、待提交文件数，以及截断后的文件清单。
   *
   * @param {object} s 守护进程返回的单仓库汇总
   * @param {object} dict 当前语种词条
   * @returns {string} 多行纯文本提示
   */
  function buildTooltip(s, dict) {
    const lines = [];
    const head = dict.files.replace('{n}', String(s.files));
    lines.push(s.branch ? `${s.branch} · ${head}` : head);
    if (s.untracked > 0) lines.push(dict.untracked.replace('{n}', String(s.untracked)));
    lines.push('');
    for (const f of Array.isArray(s.list) ? s.list : []) {
      const stat = f.s === 'U' ? '' : `  +${f.a} -${f.d}`;
      lines.push(`${f.s}  ${f.p}${stat}`);
    }
    if (s.more > 0) lines.push(dict.more.replace('{n}', String(s.more)));
    return lines.join('\n');
  }

  function createProjectGitBadge({ win, doc, hostServices = null }) {
    let dead = false;
    let services = hostServices;
    let pollTimer = 0;
    let domTimer = 0;
    let observer = null;
    let observedList = null;
    let reqSeq = 0;
    let inflight = null;
    let summaries = Object.create(null);
    let styleEl = null;

    /** 在 React fiber 树里找到宿主服务容器（含 projectManagementService），找到后缓存 */
    function probeServices() {
      if (services) return services;
      const rootEl = doc.getElementById('root') || doc.body?.firstElementChild;
      const key = rootEl && Object.keys(rootEl).find((k) => k.startsWith('__reactContainer$'));
      const rf = key ? rootEl[key] : null;
      const start = rf?.current || rf?.stateNode?.current || rf;
      const q = start ? [start] : [];
      for (let i = 0; i < q.length && i < 9000; i++) {
        const f = q[i];
        if (!f || typeof f !== 'object') continue;
        const v = f.memoizedProps?.value;
        if (v?.core?.projectManagementService) {
          services = v;
          break;
        }
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
      return services;
    }

    /** 读取宿主项目目录：每个项目的 `folderUri` 资源，按侧栏出现的项目过滤 */
    function readProjects(visibleIds) {
      const list = safe(() => probeServices()?.core?.projectManagementService?.projectsStateProvider?.getState?.()) || [];
      const out = [];
      for (const entry of Array.isArray(list) ? list : []) {
        const proj = entry?.project && typeof entry.project === 'object' ? entry.project : entry;
        const id = typeof proj?.id === 'string' ? proj.id : '';
        if (!id || !visibleIds.has(id)) continue;
        const folders = [];
        for (const res of Array.isArray(proj.projectResources?.resources) ? proj.projectResources.resources : []) {
          const v = res?.type?.value;
          const uri = typeof v === 'string' ? v : v?.folderUri || v?.uri || '';
          if (typeof uri === 'string' && /^file:\/\//i.test(uri)) folders.push(uri);
        }
        if (folders.length) out.push({ id, folders: folders.slice(0, 4) });
      }
      return out;
    }

    function listRows() {
      const list = doc.querySelector(SEL_LIST);
      if (!list) return [];
      const rows = [];
      for (const r of list.querySelectorAll(SEL_ROW)) {
        const id = r.getAttribute('data-sidebar-section-drop-id');
        if (id && r.querySelector(SEL_HEADER)) rows.push({ id, row: r });
      }
      return rows;
    }

    function ensureStyle() {
      if (styleEl && styleEl.isConnected) return;
      styleEl = doc.getElementById(STYLE_ID);
      if (styleEl) return;
      styleEl = doc.createElement('style');
      styleEl.id = STYLE_ID;
      styleEl.textContent = CSS;
      (doc.head || doc.documentElement).appendChild(styleEl);
    }

    /** 把缓存的汇总渲染到项目行；内容未变化时不触碰 DOM，避免自身触发观察回调形成循环 */
    function renderAll() {
      if (dead) return;
      ensureStyle();
      bindObserver();
      const dict = I18N[resolveLang(win)] || I18N.en;
      for (const { id, row } of listRows()) {
        const label = row.querySelector(SEL_LABEL);
        if (!label) continue;
        let badge = label.querySelector(`[${BADGE_ATTR}]`);
        const s = summaries[id];
        if (!s || s.state !== 'ok' || !(s.files > 0)) {
          if (badge) badge.remove();
          continue;
        }
        const sig = `${s.added}|${s.deleted}|${s.files}`;
        const tip = buildTooltip(s, dict);
        if (!badge) {
          badge = doc.createElement('span');
          badge.className = 'ag-prism-pgit';
          badge.setAttribute(BADGE_ATTR, '1');
          for (const k of ['add', 'del', 'n']) {
            const part = doc.createElement('span');
            part.className = `ag-prism-pgit-${k}`;
            badge.appendChild(part);
          }
          label.appendChild(badge);
        }
        if (badge.getAttribute('data-sig') !== sig) {
          badge.setAttribute('data-sig', sig);
          badge.children[0].textContent = `+${s.added}`;
          badge.children[1].textContent = `-${s.deleted}`;
          badge.children[2].textContent = String(s.files);
        }
        if (badge.getAttribute('title') !== tip) badge.setAttribute('title', tip);
      }
    }

    /** 观察侧栏列表增删节点（React 重绘项目行会丢掉角标），防抖后用缓存数据补渲染，不发 RPC */
    function bindObserver() {
      const list = doc.querySelector(SEL_LIST);
      if (!list || list === observedList || !isFn(win.MutationObserver)) return;
      safe(() => observer?.disconnect());
      observedList = list;
      observer = new win.MutationObserver(() => {
        if (dead || domTimer) return;
        domTimer = setTimeout(() => {
          domTimer = 0;
          renderAll();
        }, DOM_DEBOUNCE_MS);
        domTimer?.unref?.();
      });
      observer.observe(list, { childList: true, subtree: true });
    }

    function onResolve(id, resp) {
      if (!inflight || inflight.id !== id) return;
      clearTimeout(inflight.timer);
      inflight = null;
      if (resp && resp.ok && resp.projects && typeof resp.projects === 'object') {
        summaries = resp.projects;
        renderAll();
      }
    }

    /** 拉取一次全部可见项目的汇总；上一次请求未返回时跳过，窗口隐藏时不拉取 */
    function refresh() {
      if (dead || inflight || doc.hidden) return;
      const call = win.__agPrismInlineDiffCall;
      if (!isFn(call)) return;
      const rows = listRows();
      if (!rows.length) return;
      const projects = readProjects(new Set(rows.map((r) => r.id)));
      if (!projects.length) return;
      let payload = JSON.stringify({ id: ++reqSeq, action: 'readProjectGitStatus', projects });
      while (payload.length > MAX_PAYLOAD_CHARS && projects.length > 1) {
        projects.pop();
        payload = JSON.stringify({ id: reqSeq, action: 'readProjectGitStatus', projects });
      }
      const id = reqSeq;
      inflight = { id, timer: setTimeout(() => { if (inflight && inflight.id === id) inflight = null; }, RPC_TIMEOUT_MS) };
      inflight.timer?.unref?.();
      if (safe(() => { call(payload); return true; }) !== true) {
        clearTimeout(inflight.timer);
        inflight = null;
      }
    }

    function schedule() {
      if (dead) return;
      pollTimer = setTimeout(() => {
        pollTimer = 0;
        refresh();
        schedule();
      }, POLL_MS);
      pollTimer?.unref?.();
    }

    const onVisibility = () => { if (!doc.hidden) refresh(); };

    function sync() {
      if (dead) return;
      renderAll();
      refresh();
    }

    function destroy() {
      if (dead) return;
      dead = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (domTimer) clearTimeout(domTimer);
      if (inflight) clearTimeout(inflight.timer);
      safe(() => observer?.disconnect());
      safe(() => doc.removeEventListener('visibilitychange', onVisibility));
      if (win.__agPrismProjectGitResolve === onResolve) safe(() => { delete win.__agPrismProjectGitResolve; });
      safe(() => doc.querySelectorAll(`[${BADGE_ATTR}]`).forEach((n) => n.remove()));
      safe(() => doc.getElementById(STYLE_ID)?.remove());
      if (win.__agPrismProjectGit === api) safe(() => { delete win.__agPrismProjectGit; });
    }

    win.__agPrismProjectGitResolve = onResolve;
    doc.addEventListener('visibilitychange', onVisibility);
    schedule();
    const api = {
      sync,
      destroy,
      getState: () => ({ destroyed: dead, hasServices: Boolean(services), projects: Object.keys(summaries).length }),
    };
    return api;
  }

  const W = typeof window !== 'undefined' ? window : G;
  const D = typeof document !== 'undefined' ? document : W?.document || null;
  if (W && D && isFn(D.createElement)) {
    safe(() => W.__agPrismProjectGit?.destroy?.());
    const inst = safe(() => createProjectGitBadge({ win: W, doc: D }));
    if (inst) {
      W.__agPrismProjectGit = inst;
      safe(() => inst.sync());
    }
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { STYLE_ID, BADGE_ATTR, CSS, I18N, resolveLang, buildTooltip, createProjectGitBadge };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
