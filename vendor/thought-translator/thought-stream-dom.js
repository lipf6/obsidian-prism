// Obsidian Prism — Thought Incremental Stream DOM & Safe Markdown Block Renderer (Ch5)
((G)=>{const f=(K_CN,K_NV,CHUNK_FADE_TTL_MS,MAX_LIVE_CHUNKS,C_EB,C_CK,panelStreamStates,ce,ctn,ap,stc,tc,ga,sa,ra,hasAttr,clearEl,getTnStr,setTn,appendTn,findChildByClass,docOf,isOverlayOrIgnoredElement,getCssHlBuckets,pushHlSlice,clearPanelHlItems,ensurePanelFileMap,_refs)=>{
  function quickStructureSig(panel) {
    const nodes = panel && panel[K_CN];
    if (!nodes) return null;
    let c = 0;
    let f = null;
    let l = null;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.nodeType === 1 && isOverlayOrIgnoredElement(n)) continue;
      c++;
      if (c === 1) f = n;
      l = n;
    }
    return { c, f, l };
  }

  const leafStr = (n) => {
    if (!n) return '';
    if (n.nodeType === 3) return n[K_NV] || '';
    const cns = n[K_CN];
    return cns && cns.length === 1 && cns[0].nodeType === 3 ? cns[0][K_NV] || '' : tc(n) || '';
  };

  function hashSampleStr(h, s) {
    const len = s.length;
    h ^= len;
    h = Math.imul(h, 16777619);
    if (len <= 64) {
      for (let i = 0; i < len; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h;
    }
    for (let i = 0; i < 24; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const q1 = len >> 2;
    const mid = len >> 1;
    const q3 = (len * 3) >> 2;
    for (const off of [q1, mid, q3]) {
      for (let j = 0; j < 8 && off + j < len; j++) {
        h ^= s.charCodeAt(off + j);
        h = Math.imul(h, 16777619);
      }
    }
    for (let i = len - 24; i < len; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h;
  }

  function quickPanelStamp(panel) {
    const nodes = panel && panel[K_CN];
    if (!nodes || !nodes.length) return '';
    let c = 0;
    let totalLen = 0;
    let h = 2166136261;
    const nLen = nodes.length;
    for (let i = 0; i < nLen; i++) {
      const n = nodes[i];
      if (n.nodeType === 1 && isOverlayOrIgnoredElement(n)) continue;
      c++;
      const s = leafStr(n);
      totalLen += s.length;
      if (c <= 16 || i >= nLen - 4) {
        h = hashSampleStr(h, s);
      } else {
        h ^= s.length;
        h = Math.imul(h, 16777619);
      }
    }
    if (!c) return '';
    return `${c}:${totalLen}:${(h >>> 0).toString(36)}`;
  }

  function splitMarkdownBlocks(markdownText, isStreaming = false, metaOut = null) {
    const src = String(markdownText || '');
    const lines = src.split('\n');
    const lastLineIdx = lines.length - 1;
    const blocks = [];
    let inFence = false;
    let fenceLines = [];
    let cursor = 0;
    let safeEnd = 0;
    let safeCount = 0;
    for (let i = 0; i <= lastLineIdx; i++) {
      const origLine = lines[i];
      const nextCursor = cursor + origLine.length + (i < lastLineIdx ? 1 : 0);
      const rawLine = origLine.endsWith('\r') ? origLine.slice(0, -1) : origLine;
      const trimmed = rawLine.trim();
      const isTailLine = isStreaming && i === lastLineIdx;
      let commitSafe = false;
      if (!inFence && trimmed.startsWith('```')) {
        inFence = true;
        fenceLines = [];
      } else if (inFence && /^`{3,}\s*$/.test(trimmed)) {
        blocks.push({ k: 'pre', x: fenceLines.join('\n') });
        inFence = false;
        fenceLines = [];
        commitSafe = true;
      } else if (inFence) {
        if (!isTailLine || !/^`{1,2}$/.test(trimmed)) fenceLines.push(rawLine);
      } else if (!trimmed) {
        commitSafe = true;
      } else if (!(isTailLine && (/^`{1,2}$/.test(trimmed) || /^[-*•]$/.test(trimmed) || /^\d{1,3}[.)]?$/.test(trimmed) || /^#{1,4}$/.test(trimmed)))) {
        const ulMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
        const olMatch = !ulMatch && /^\d+[.)]\s+(.+)$/.exec(trimmed);
        blocks.push(ulMatch ? { k: 'ul', x: ulMatch[1] } : olMatch ? { k: 'ol', x: olMatch[1] } : { k: 'p', x: trimmed.replace(/^#{1,4}\s+/, '') });
        commitSafe = true;
      }
      if (commitSafe && !isTailLine) {
        safeEnd = nextCursor;
        safeCount = blocks.length;
      }
      cursor = nextCursor;
    }
    if (inFence && fenceLines.length) blocks.push({ k: 'pre', x: fenceLines.join('\n') });
    if (metaOut) {
      metaOut.se = safeEnd;
      metaOut.sc = safeCount;
    }
    return blocks;
  }

  function advanceSafeChunkEnd(str, fromIdx, rawTake) {
    const len = str.length;
    let end = Math.min(len, fromIdx + Math.max(1, rawTake));
    if (end >= len) return len;
    const prevCode = str.charCodeAt(end - 1);
    if (prevCode >= 0xd800 && prevCode <= 0xdbff && end < len) end++;
    const curCh = str.charCodeAt(end - 1);
    const isAsciiWord = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95;
    if (isAsciiWord(curCh)) {
      let look = end;
      while (look < len && look - end < 18 && isAsciiWord(str.charCodeAt(look))) look++;
      if (look >= len || !isAsciiWord(str.charCodeAt(look))) end = look;
    }
    if (end < len && /[,.;:!?，。、；：！？）》」\]`]/.test(str[end])) end++;
    return end;
  }

  function compactLiveChunks(st, now, flushAll) {
    if (!st || !st.cks.length) return;
    while (st.cks.length > 0 && (flushAll || now - st.cks[0].at >= CHUNK_FADE_TTL_MS || st.cks.length >= MAX_LIVE_CHUNKS)) {
      const old = st.cks.shift();
      if (old.tn) appendTn(old.tn, old.tx);
      old.sp.remove();
    }
  }

  function mountStreamBlockContainer(st, blockType, doc, body) {
    if (blockType === 'ul' || blockType === 'ol') {
      if (!st.le || st.lt !== blockType) {
        st.le = ce(doc, blockType, blockType === 'ul' ? 'ag-prism-thought-ul' : 'ag-prism-thought-ol');
        st.lt = blockType;
        ap(body, st.le);
      }
      return ap(st.le, ce(doc, 'li', 'ag-prism-thought-li'));
    }
    st.le = null;
    st.lt = '';
    return ap(body, ce(doc, blockType === 'pre' ? 'pre' : 'p', blockType === 'pre' ? 'ag-prism-thought-pre' : 'ag-prism-thought-p'));
  }

  const INLINE_MD_HINT_RE = /[`*\[]|file:\/\/|[A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8}/;

  function upgradeBlockInlineInPlace(el, blk, doc, panel) {
    if (!el || !blk || blk.k === 'pre') return;
    if (!INLINE_MD_HINT_RE.test(blk.x)) return;
    clearEl(el);
    _refs[1](el, blk.x, doc, ensurePanelFileMap(panel), panel, 0);
  }

  function renderIncrementalStreamDom(panel, body, visibleText, now, animateChunks) {
    const doc = docOf(panel);
    const hlBks = animateChunks ? getCssHlBuckets() : null;
    sa(body, 'data-streaming-live', '1');
    ra(body, 'data-raw-zh');

    let st = panelStreamStates.get(panel);
    const splitMeta = { se: 0, sc: 0, cr: false };
    let baseCount = 0;
    let baseEnd = 0;
    let tailBlocks = null;
    const canFastTail = Boolean(
      st &&
        st.bd === body &&
        st.lEnd > 0 &&
        st.lCnt > 0 &&
        st.lCnt < st.bs.length &&
        typeof st.lSrc === 'string' &&
        visibleText.length >= st.lEnd &&
        visibleText.startsWith(st.lSrc)
    );
    if (canFastTail) {
      baseCount = st.lCnt;
      baseEnd = st.lEnd;
      tailBlocks = splitMarkdownBlocks(visibleText.slice(baseEnd), true, splitMeta);
    } else {
      tailBlocks = splitMarkdownBlocks(visibleText, true, splitMeta);
    }
    const totalLen = baseCount + tailBlocks.length;
    if (!totalLen) return;
    const blockAt = (idx) => (idx < baseCount ? st.bs[idx] : tailBlocks[idx - baseCount]);

    let diverged = !st || st.bd !== body || totalLen < st.bs.length;
    if (!diverged) {
      const checkLen = Math.min(st.bs.length - 1, totalLen - 1);
      for (let i = baseCount; i < checkLen; i++) {
        const blk = blockAt(i);
        if (st.bs[i].k !== blk.k || st.bs[i].x !== blk.x) {
          diverged = true;
          break;
        }
      }
    }

    if (diverged) {
      if (canFastTail) {
        baseCount = 0;
        baseEnd = 0;
        tailBlocks = splitMarkdownBlocks(visibleText, true, splitMeta);
        if (!tailBlocks.length) return;
      }
      clearPanelHlItems(panel);
      clearEl(body);
      st = { bd: body, bs: [], el: null, tn: null, raw: '', tp: '', le: null, lt: '', cks: [], lEnd: 0, lCnt: 0, lSrc: '' };
      panelStreamStates.set(panel, st);
    }

    const lastIdx = baseCount + tailBlocks.length - 1;

    if (st.bs.length > 0 && st.bs.length - 1 < lastIdx) {
      const prevIdx = st.bs.length - 1;
      const targetPrev = blockAt(prevIdx);
      if (st.el && st.tn) {
        const needsFmt = targetPrev.k !== 'pre' && INLINE_MD_HINT_RE.test(targetPrev.x);
        if (needsFmt) {
          const prevTn = st.tn;
          st.cks = st.cks.filter((c) => (c.tn === prevTn ? (c.sp.remove(), false) : true));
          clearPanelHlItems(panel);
          upgradeBlockInlineInPlace(st.el, targetPrev, doc, panel);
        } else if (targetPrev.x.startsWith(st.raw) && targetPrev.x.length > st.raw.length) {
          const tail = targetPrev.x.slice(st.raw.length);
          if (animateChunks && targetPrev.k !== 'pre' && !hlBks) {
            compactLiveChunks(st, now, false);
            const sp = ce(doc, 'span', C_CK);
            stc(sp, tail);
            ap(st.el, sp);
            st.cks.push({ sp, tn: st.tn, tx: tail, at: now });
          } else {
            compactLiveChunks(st, now, true);
            const prevLen = getTnStr(st.tn).length;
            appendTn(st.tn, tail);
            if (hlBks && targetPrev.k !== 'pre') pushHlSlice(panel, doc, st.tn, prevLen, prevLen + tail.length, now, hlBks);
          }
        } else if (targetPrev.x !== st.raw) {
          clearPanelHlItems(panel);
          compactLiveChunks(st, now, true);
          setTn(st.tn, targetPrev.x);
        }
        st.bs[prevIdx] = { k: targetPrev.k, x: targetPrev.x, el: st.el };
      }
      st.el = null;
      st.tn = null;
      st.raw = '';
      st.tp = '';
    }

    while (st.bs.length < lastIdx) {
      const blk = blockAt(st.bs.length);
      const el = mountStreamBlockContainer(st, blk.k, doc, body);
      if (blk.k === 'pre') stc(el, blk.x);
      else _refs[1](el, blk.x, doc, ensurePanelFileMap(panel), panel, 0);
      st.bs.push({ k: blk.k, x: blk.x, el });
    }

    const curBlk = blockAt(lastIdx);
    if (!st.el || st.tp !== curBlk.k) {
      if (st.el && st.bs.length > lastIdx) {
        const staleTn = st.tn;
        st.cks = st.cks.filter((c) => (c.tn === staleTn ? (c.sp.remove(), false) : true));
        clearPanelHlItems(panel);
        st.el.remove();
      }
      const el = mountStreamBlockContainer(st, curBlk.k, doc, body);
      const tn = ap(el, ctn(doc, ''));
      st.el = el;
      st.tn = tn;
      st.raw = '';
      st.tp = curBlk.k;
      st.bs[lastIdx] = { k: curBlk.k, x: '', el };
 }

 if (!animateChunks || curBlk.k === 'pre' || hlBks) compactLiveChunks(st, now, true);
 if (curBlk.x === st.raw) {
 if (!hlBks) compactLiveChunks(st, now, false);
 } else if (curBlk.x.startsWith(st.raw)) {
 const delta = curBlk.x.slice(st.raw.length);
 if (!animateChunks || curBlk.k === 'pre' || hlBks) {
 const prevLen = getTnStr(st.tn).length;
 appendTn(st.tn, delta);
 if (hlBks && curBlk.k !== 'pre') pushHlSlice(panel, doc, st.tn, prevLen, prevLen + delta.length, now, hlBks);
 } else {
 compactLiveChunks(st, now, false);
 const sp = ce(doc, 'span', C_CK);
 stc(sp, delta);
 ap(st.el, sp);
 st.cks.push({ sp, tn: st.tn, tx: delta, at: now });
 }
 st.raw = curBlk.x;
 st.bs[lastIdx].x = curBlk.x;
 st.bs[lastIdx].el = st.el;
 } else {
 clearPanelHlItems(panel);
 const activeTn = st.tn;
 st.cks = st.cks.filter((c) => (c.tn === activeTn ? (c.sp.remove(), false) : true));
 setTn(activeTn, curBlk.x);
 st.raw = curBlk.x;
 st.bs[lastIdx].x = curBlk.x;
 st.bs[lastIdx].el = st.el;
 }

 // Advance O(1) incremental checkpoint past fully closed pre-tail blocks (works identically for LF and CRLF)
 if (splitMeta.se > 0 && splitMeta.sc > 0) {
 const nextSafeCnt = baseCount + splitMeta.sc;
 const nextSafeEnd = baseEnd + splitMeta.se;
 if (nextSafeCnt < st.bs.length && nextSafeEnd > (st.lEnd || 0) && nextSafeEnd < visibleText.length) {
 st.lCnt = nextSafeCnt;
 st.lEnd = nextSafeEnd;
 st.lSrc = visibleText.slice(0, nextSafeEnd);
 }
 }
 }

 function renderSafeMarkdownDom(container, markdownText, fm, panel, prevStreamState = null) {
 if (!hasAttr(container, 'data-streaming-live') && !findChildByClass(container, C_EB) && ga(container, 'data-raw-zh') === markdownText) {
 return;
 }
 ra(container, 'data-streaming-live');
 const doc = docOf(container);
 sa(container, 'data-raw-zh', markdownText);

 const blocks = splitMarkdownBlocks(markdownText, false);
 if (
 prevStreamState &&
 prevStreamState.bd === container &&
 blocks.length > 0 &&
 prevStreamState.bs.length === blocks.length &&
 prevStreamState.el &&
 prevStreamState.tp === blocks[blocks.length - 1].k
 ) {
 let reusable = true;
 for (let i = 0; i < blocks.length - 1; i++) {
 if (prevStreamState.bs[i].k !== blocks[i].k || prevStreamState.bs[i].x !== blocks[i].x) {
 reusable = false;
 break;
 }
 }
 if (reusable) {
 compactLiveChunks(prevStreamState, 0, true);
 const tailBlk = blocks[blocks.length - 1];
 if (tailBlk.k === 'pre') stc(prevStreamState.el, tailBlk.x);
 else if (INLINE_MD_HINT_RE.test(tailBlk.x)) {
 clearEl(prevStreamState.el);
 _refs[1](prevStreamState.el, tailBlk.x, doc, fm, panel, 0);
 } else if (prevStreamState.tn && getTnStr(prevStreamState.tn) !== tailBlk.x) {
 setTn(prevStreamState.tn, tailBlk.x);
 }
 return;
 }
 }

 clearEl(container);
 const listCtx = { le: null, lt: '' };
 for (let i = 0; i < blocks.length; i++) {
 const blk = blocks[i];
 const el = mountStreamBlockContainer(listCtx, blk.k, doc, container);
 if (blk.k === 'pre') stc(el, blk.x);
 else _refs[1](el, blk.x, doc, fm, panel, 0);
 }
 }
_refs[0]=quickPanelStamp;
return [quickStructureSig,quickPanelStamp,splitMarkdownBlocks,advanceSafeChunkEnd,renderIncrementalStreamDom,renderSafeMarkdownDom];
};G.__agThStream=f;if(typeof module==="object"&&module.exports)module.exports=f;})(typeof globalThis!=="undefined"?globalThis:typeof window!=="undefined"?window:this);
