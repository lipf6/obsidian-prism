// Obsidian Prism — Static Tool-Step Action Verbs & v2.35 Collapsible Body Resolver
// Pure browser module prepended before thought-client.js by Channel 5 (src/channels/builders-addons.cjs).
(function (root) {
  'use strict';
  const W = root || (typeof window !== 'undefined' ? window : globalThis);
  if (!W) return;

  // Exact standalone Antigravity tool-step action verb prefixes (0 API cost, 0ms replace, full undo tracking)
  const TOOL_STEP_VERB_KEYS = Object.freeze([
    'Analyzed',
    'Searched',
    'Ran',
    'Running',
    'Edited',
    'Viewed',
    'Explored',
    'Created',
    'Updated',
    'Deleted',
    'Listed',
    'Checked',
    'Read',
    'Killed',
    'Posted',
    'Waiting',
    'Asking',
    'Spawned',
    'Spawning',
    'Wrote',
    'Fetched',
    'Stopped',
    'Cancelled',
    'Canceled',
  ]);

  const TOOL_STEP_VERB_LOCALES = Object.freeze({
    'zh-CN': '已分析|已搜索|已运行|正在运行|已编辑|已查看|已探索|已创建|已更新|已删除|已列出|已检查|已读取|已终止|已发布|等待中|正在询问|已派生|正在派生|已写入|已获取|已停止|已取消|已取消',
    'zh-TW': '已分析|已搜尋|已執行|執行中|已編輯|已檢視|已探索|已建立|已更新|已刪除|已列出|已檢查|已讀取|已終止|已發佈|等待中|正在詢問|已派生|正在派生|已寫入|已取得|已停止|已取消|已取消',
    ja: '分析済み|検索済み|実行済み|実行中|編集済み|閲覧済み|探索済み|作成済み|更新済み|削除済み|一覧取得|確認済み|読込済み|終了済み|投稿済み|待機中|質問中|生成済み|生成中|書込済み|取得済み|停止済み|キャンセル済|キャンセル済',
    ko: '분석함|검색함|실행함|실행 중|편집함|조회함|탐색함|생성함|업데이트함|삭제함|목록 조회|확인함|읽음|종료함|게시함|대기 중|질문 중|생성됨|생성 중|작성됨|가져옴|중지됨|취소됨|취소됨',
    es: 'Analizado|Buscado|Ejecutado|Ejecutando|Editado|Visto|Explorado|Creado|Actualizado|Eliminado|Listado|Verificado|Leído|Detenido|Publicado|Esperando|Preguntando|Iniciado|Iniciando|Escrito|Obtenido|Detenido|Cancelado|Cancelado',
    fr: 'Analysé|Recherché|Exécuté|Exécution|Modifié|Consulté|Exploré|Créé|Mis à jour|Supprimé|Listé|Vérifié|Lu|Arrêté|Publié|En attente|Demande|Lancé|Lancement|Écrit|Récupéré|Arrêté|Annulé|Annulé',
    de: 'Analysiert|Gesucht|Ausgeführt|Läuft|Bearbeitet|Angesehen|Erkundet|Erstellt|Aktualisiert|Gelöscht|Aufgelistet|Geprüft|Gelesen|Beendet|Gepostet|Wartet|Fragt|Gestartet|Wird gestartet|Geschrieben|Abgerufen|Gestoppt|Abgebrochen|Abgebrochen',
    tr: 'İncelendi|Arandı|Çalıştırıldı|Çalışıyor|Düzenlendi|Görüntülendi|Keşfedildi|Oluşturuldu|Güncellendi|Silindi|Listelendi|Kontrol edildi|Okundu|Sonlandırıldı|Gönderildi|Bekleniyor|Soruluyor|Başlatıldı|Başlatılıyor|Yazıldı|Alındı|Durduruldu|İptal edildi|İptal edildi',
    vi: 'Đã phân tích|Đã tìm kiếm|Đã chạy|Đang chạy|Đã chỉnh sửa|Đã xem|Đã khám phá|Đã tạo|Đã cập nhật|Đã xóa|Đã liệt kê|Đã kiểm tra|Đã đọc|Đã dừng|Đã đăng|Đang chờ|Đang hỏi|Đã khởi chạy|Đang khởi chạy|Đã ghi|Đã tải|Đã dừng|Đã hủy|Đã hủy',
    'pt-BR': 'Analisado|Pesquisado|Executado|Executando|Editado|Visualizado|Explorado|Criado|Atualizado|Excluído|Listado|Verificado|Lido|Encerrado|Publicado|Aguardando|Perguntando|Iniciado|Iniciando|Gravado|Obtido|Parado|Cancelado|Cancelado',
  });

  const TOOL_STEP_VERB_MAP = Object.create(null);
  for (const lk of Object.keys(TOOL_STEP_VERB_LOCALES)) {
    const vals = TOOL_STEP_VERB_LOCALES[lk].split('|');
    const m = Object.create(null);
    for (let i = 0; i < TOOL_STEP_VERB_KEYS.length; i++) {
      m[TOOL_STEP_VERB_KEYS[i].toLowerCase()] = vals[i];
    }
    TOOL_STEP_VERB_MAP[lk] = m;
  }

  function normalizeVerbLang(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') return '';
    if (s === 'zh-tw' || s === 'zh-hk' || s === 'zh-mo' || s.startsWith('zh-hant')) return 'zh-TW';
    if (s === 'zh-cn' || s === 'zh' || s === 'yue' || s === 'zh-yue' || s.startsWith('zh-hans')) return 'zh-CN';
    if (s === 'ja' || s.startsWith('ja-')) return 'ja';
    if (s === 'ko' || s.startsWith('ko-')) return 'ko';
    if (s === 'es' || s.startsWith('es-')) return 'es';
    if (s === 'fr' || s.startsWith('fr-')) return 'fr';
    if (s === 'de' || s.startsWith('de-')) return 'de';
    if (s === 'tr' || s.startsWith('tr-') || s === 'turkish' || s === 'türkçe' || s === 'turkce') return 'tr';
    if (s === 'vi' || s.startsWith('vi-') || s === 'vietnamese' || s === 'tiếng việt' || s === 'tieng viet') return 'vi';
    if (s === 'pt' || s.startsWith('pt-') || s === 'portuguese' || s === 'português' || s === 'portugues') return 'pt-BR';
    if (s === 'en' || s.startsWith('en-')) return 'en';
    return '';
  }

  function lookupStaticToolVerb(trimmed, targetLang) {
    if (!trimmed || trimmed.length < 3 || trimmed.length > 14 || /\s/.test(trimmed)) return null;
    const tl = normalizeVerbLang(targetLang);
    const map = tl ? TOOL_STEP_VERB_MAP[tl] : null;
    if (!map) return null;
    return map[trimmed.toLowerCase()] || null;
  }

  function ga(el, k) {
    return el && typeof el.getAttribute === 'function' ? el.getAttribute(k) : null;
  }

  function hasAttr(el, k) {
    if (!el) return false;
    return typeof el.hasAttribute === 'function' ? el.hasAttribute(k) : ga(el, k) !== null;
  }

  function nextSib(el) {
    return el ? el.nextElementSibling || null : null;
  }

  function parEl(el) {
    return el ? el.parentElement || null : null;
  }

  function isProseBoundaryEl(el) {
    if (!el || el.nodeType !== 1) return false;
    const tid = ga(el, 'data-testid') || '';
    if (tid === 'planner-response-text' || tid === 'user-message-bubble') return true;
    if (hasAttr(el, 'data-markdown-root')) return true;
    const cls = el.classList;
    if (cls && (cls.contains('prose') || cls.contains('markdown-body') || cls.contains('rendered-markdown'))) return true;
    return false;
  }

  function findToolCollapsibleBody(trig) {
    if (!trig) return null;
    const direct = nextSib(trig);
    if (direct && String(direct.tagName || '').toUpperCase() === 'DIV' && !isProseBoundaryEl(direct)) {
      return direct;
    }
    // Antigravity v2.35 may place [data-testid="step-plan-chip"] alongside worked-for-collapsible inside a flex header wrapper.
    let sib = direct ? nextSib(direct) : null;
    while (sib) {
      if (String(sib.tagName || '').toUpperCase() === 'DIV' && !isProseBoundaryEl(sib)) return sib;
      sib = nextSib(sib);
    }
    const parent = parEl(trig);
    if (parent && String(parent.tagName || '').toUpperCase() === 'DIV' && !isProseBoundaryEl(parent)) {
      const pNext = nextSib(parent);
      if (pNext && String(pNext.tagName || '').toUpperCase() === 'DIV' && !isProseBoundaryEl(pNext) && !hasAttr(pNext, 'data-step-index')) {
        return pNext;
      }
    }
    return null;
  }

  function extractToolTemplate(s, protectFn) {
    const { masked, tokens } = protectFn(s), nums = [];
    const tpl = masked.replace(/__OPID_\d+__|(\b\d+(?:\.\d+)?\b)/g, (m, n) => (n !== undefined ? `__OPNUM_${nums.push(n) - 1}__` : m));
    return { tpl, tokens, nums };
  }
  function lruSet(m, k, v, cap) {
    if (m.has(k)) m.delete(k);
    else if (m.size >= cap) { const o = m.keys().next().value; if (o !== undefined) m.delete(o); }
    m.set(k, v);
  }
  function putShort(m, k, v, cap, tplMap, protectFn) {
    if (!k || typeof v !== 'string') return false;
    const t = v.trim();
    if (!t) return false;
    const ex = m.get(k) === t;
    lruSet(m, k, t, cap || 600);
    if (tplMap) {
      const c1 = k.indexOf(':'), c2 = c1 >= 0 ? k.indexOf(':', c1 + 1) : -1;
      if (c2 > c1) indexToolTemplate(tplMap, k.slice(0, c2 + 1), k.slice(c2 + 1), t, protectFn);
    }
    return !ex;
  }
  function indexToolTemplate(tplMap, prefix, raw, tr, protectFn) {
    if (!tplMap || !prefix || !raw || !tr || raw === tr) return;
    const { tpl, tokens, nums } = extractToolTemplate(raw, protectFn);
    if (!tokens.length && !nums.length) return;
    const slots = [], seen = new Set();
    for (let i = 0; i < tokens.length; i++) slots.push({ v: tokens[i], p: `__OPID_${i}__` });
    for (let i = 0; i < nums.length; i++) slots.push({ v: nums[i], p: `__OPNUM_${i}__` });
    for (let i = 0; i < slots.length; i++) {
      const v = slots[i].v, at = v ? tr.indexOf(v) : -1;
      if (!v || seen.has(v) || at < 0 || tr.indexOf(v, at + 1) >= 0) return;
      seen.add(v);
    }
    slots.sort((a, b) => b.v.length - a.v.length);
    let out = tr;
    for (let i = 0; i < slots.length; i++) out = out.replace(slots[i].v, slots[i].p);
    for (let i = 0; i < slots.length; i++) if (!out.includes(slots[i].p)) return;
    lruSet(tplMap, prefix + tpl, out, 600);
  }
  function lookupToolCached(exactMap, tplMap, prefix, trimmed, protectFn) {
    const ex = exactMap.get(prefix + trimmed);
    if (ex) return ex;
    if (!tplMap || !tplMap.size) return '';
    const { tpl, tokens, nums } = extractToolTemplate(trimmed, protectFn);
    if (!tokens.length && !nums.length) return '';
    const tplOut = tplMap.get(prefix + tpl);
    if (!tplOut) return '';
    const out = tplOut.replace(/__OP(ID|NUM)_(\d+)__/g, (_, k, i) => (k === 'ID' ? tokens : nums)[+i] ?? '');
    return out && out !== trimmed && !/__OP(?:ID|NUM)_/.test(out) ? out : '';
  }
  function packBoundedShortMap(map, lim, maxB, uLen) {
    const arr = Array.from(map.entries()), out = {}, ord = [];
    let bytes = 2, cnt = 0;
    for (let i = arr.length - 1; i >= 0 && cnt < lim; i--) {
      const [k, v] = arr[i];
      if (!k || typeof v !== 'string' || k.length + v.length > 512) continue;
      const cost = uLen(k) + uLen(v) + 8;
      if (bytes + cost > maxB) break;
      bytes += cost; cnt++; out[k] = v; ord.push(k);
    }
    let json = JSON.stringify(out);
    while (uLen(json) > maxB && ord.length) { delete out[ord.pop()]; json = JSON.stringify(out); }
    return json;
  }
  function flushShortMaps(store, tMap, sMap, keys, lims, uLen) {
    store.setItem(keys[0], packBoundedShortMap(tMap, lims[0], lims[1], uLen));
    store.setItem(keys[1], packBoundedShortMap(sMap, lims[0], lims[1], uLen));
    const tE = Array.from(tMap.entries()), sE = Array.from(sMap.entries()), t = {}, s = {}, ord = [];
    let b = 11, cnt = 0;
    for (let i = tE.length - 1, j = sE.length - 1; (i >= 0 || j >= 0) && cnt < lims[2]; ) {
      for (const isT of [1, 0]) {
        const ix = isT ? i-- : j--;
        if (ix < 0 || cnt >= lims[2]) continue;
        const [k, v] = (isT ? tE : sE)[ix];
        if (!k || typeof v !== 'string' || k.length + v.length > 512) continue;
        const cost = uLen(k) + uLen(v) + 8;
        if (b + cost > lims[3]) { i = j = -1; break; }
        b += cost; cnt++; (isT ? t : s)[k] = v; ord.push([isT, k]);
      }
    }
    let out = JSON.stringify({ t, s });
    while (uLen(out) > lims[3] && ord.length) { const [isT, dk] = ord.pop(); delete (isT ? t : s)[dk]; out = JSON.stringify({ t, s }); }
    store.setItem(keys[2], out);
  }
  function runFastBackfill(recs, c) {
    const dl = c.now() + 1.5, seenTi = new Set();
    let n = 0, coldTi = false, syncTi = false;
    const hitTi = (el) => { if (!seenTi.has(el)) { seenTi.add(el); if (c.onTi(el)) coldTi = true; } };
    const hitTl = (el) => { c.onTl(el); if (ga(el, 'aria-expanded') === 'true') { const bd = findToolCollapsibleBody(el) || nextSib(el); if (bd) c.onTl(bd); } };
    const onEl = (el) => {
      if (!el || el.nodeType !== 1 || !c.conn(el) || c.ign(el) || n >= 32 || c.now() >= dl) return;
      n++;
      const tid = ga(el, 'data-testid') || '';
      if (tid === 'thinking-collapsible-trigger') { c.onTh(el); return; }
      if (c.doTi && c.isTi(el)) { hitTi(el); if (!c.hasRoots) syncTi = true; return; }
      if (c.doTl && (tid === 'tool-group-collapsible' || tid === 'worked-for-collapsible' || tid === 'tool-call-row' || ga(el, 'data-ag-tool-row') === '1')) { hitTl(el); return; }
      if (typeof el.querySelectorAll !== 'function') return;
      for (const b of el.querySelectorAll(c.selTh)) { if (c.now() >= dl) break; c.onTh(b); }
      if (c.doTl && c.now() < dl) for (const tc of el.querySelectorAll(c.selTl)) { if (c.now() >= dl) break; hitTl(tc); }
      if (c.doTi && c.now() < dl) for (const e of el.querySelectorAll(c.selTi)) { if (c.now() >= dl) break; hitTi(e); syncTi = true; }
    };
    for (let i = 0; i < recs.length && n < 32 && c.now() < dl; i++) {
      const r = recs[i];
      if (!r || r.type !== 'childList') continue;
      const t = r.target;
      if (t && t.nodeType === 1 && !c.ign(t)) {
        const pv = t.previousElementSibling;
        if (pv && ga(pv, 'data-testid') === 'thinking-collapsible-trigger') c.onTh(pv);
        else if (c.doTi) { const ta = c.ancTi(t); if (ta) hitTi(ta); }
        if (c.doTl && typeof t.closest === 'function') { const ta = t.closest(c.selTl); if (ta) c.onTl(ta); }
      }
      if (r.addedNodes) for (let j = 0; j < r.addedNodes.length && n < 32 && c.now() < dl; j++) onEl(r.addedNodes[j]);
    }
    return { coldTi, syncTi };
  }
  function runTitleMutBackfill(recs, c) {
    const seen = new Set(); let rel = false, cold = false;
    const hit = (el) => { if (!seen.has(el)) { seen.add(el); if (c.onTi(el)) cold = true; } };
    for (const r of recs) {
      if (!c.isRel(r)) continue;
      rel = true;
      const a = c.ancTi(r.target);
      if (a) hit(a);
      if (r.addedNodes) for (const x of r.addedNodes) {
        if (!x || x.nodeType !== 1 || c.ign(x)) continue;
        if (c.isTi(x)) hit(x);
        else if (typeof x.querySelectorAll === 'function') for (const s of x.querySelectorAll(c.selTi)) hit(s);
      }
    }
    return { rel, cold, matched: seen.size > 0 };
  }
  function indexParagraphs(pMap, pf, raw, zh, skelFn) {
    const r = String(raw || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (r.length < 2) return;
    let z = String(zh || '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
    if (z.length !== r.length) z = String(zh || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (z.length !== r.length) return;
    for (let i = 0; i < r.length; i++) lruSet(pMap, pf + skelFn(r[i]), z[i], 500);
  }
  function lookupParagraphCache(pMap, pf, raw, lang, skelFn, isTgtFn) {
    if (!pMap || !pMap.size) return null;
    const r = String(raw || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (r.length < 2) return null;
    const hits = [], pfx = []; let all = true, inP = true;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], v = pMap.get(pf + skelFn(p)) || (isTgtFn(p, lang) ? p : '');
      if (v) { hits.push(v); if (inP) pfx.push(v); } else { all = false; inP = false; }
    }
    return all ? { full: hits.join('\n\n') } : pfx.length ? { prefix: pfx.join('\n\n') } : null;
  }

  const api = Object.freeze({
    TOOL_STEP_VERB_KEYS,
    TOOL_STEP_VERB_LOCALES,
    TOOL_STEP_VERB_MAP,
    normalizeVerbLang,
    lookupStaticToolVerb,
    isProseBoundaryEl,
    findToolCollapsibleBody,
    putShort,
    indexToolTemplate,
    lookupToolCached,
    packBoundedShortMap,
    flushShortMaps,
    runFastBackfill,
    runTitleMutBackfill,
    indexParagraphs,
    lookupParagraphCache,
  });

  W.__agPrismToolStepVerbs = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
