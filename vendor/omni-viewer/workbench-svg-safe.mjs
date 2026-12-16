// Obsidian Prism — Zero-innerHTML Safe SVG Sanitizer, Serializer & PNG Rasterizer
export function createWorkbenchSvgTools({ triggerBlobDownload, showToast, tr }) {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const SAFE_SVG_TAG_KEYS = [
    'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
    'text', 'tspan', 'defs', 'marker', 'clippath', 'mask', 'pattern',
    'lineargradient', 'radialgradient', 'stop', 'style', 'title', 'desc',
    'use', 'image', 'symbol', 'switch', 'a', 'filter',
    'fegaussianblur', 'feoffset', 'feblend', 'fecolormatrix', 'femerge', 'femergenode', 'fedropshadow',
  ];

  const SAFE_SVG_TAG_NAMES = [
    'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
    'text', 'tspan', 'defs', 'marker', 'clipPath', 'mask', 'pattern',
    'linearGradient', 'radialGradient', 'stop', 'style', 'title', 'desc',
    'use', 'image', 'symbol', 'switch', 'a', 'filter',
    'feGaussianBlur', 'feOffset', 'feBlend', 'feColorMatrix', 'feMerge', 'feMergeNode', 'feDropShadow',
  ];

  const SAFE_SVG_PRESENTATION_KEYS = [
    'version', 'id', 'class', 'viewbox', 'preserveaspectratio',
    'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
    'd', 'points', 'transform', 'transform-origin',
    'fill', 'fill-opacity', 'fill-rule',
    'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity',
    'opacity', 'color', 'stop-color', 'stop-opacity', 'offset',
    'gradientunits', 'gradienttransform', 'spreadmethod',
    'patternunits', 'patterncontentunits', 'patterntransform',
    'clippathunits', 'clip-path', 'clip-rule',
    'mask', 'maskunits', 'filter', 'filterunits',
    'stddeviation', 'dx', 'dy', 'in', 'in2', 'result', 'mode', 'type', 'values', 'flood-color', 'flood-opacity',
    'marker-start', 'marker-mid', 'marker-end', 'markerwidth', 'markerheight', 'markerunits', 'refx', 'refy', 'orient',
    'font-family', 'font-size', 'font-weight', 'font-style',
    'text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift', 'letter-spacing', 'word-spacing', 'text-decoration',
    'xml:space', 'direction', 'unicode-bidi',
    'display', 'visibility', 'overflow', 'vector-effect', 'shape-rendering', 'text-rendering', 'image-rendering', 'paint-order',
    'aria-label', 'aria-hidden', 'role',
  ];

  const SAFE_SVG_PRESENTATION_ATTRS = [
    'version', 'id', 'class', 'viewBox', 'preserveAspectRatio',
    'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
    'd', 'points', 'transform', 'transform-origin',
    'fill', 'fill-opacity', 'fill-rule',
    'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity',
    'opacity', 'color', 'stop-color', 'stop-opacity', 'offset',
    'gradientUnits', 'gradientTransform', 'spreadMethod',
    'patternUnits', 'patternContentUnits', 'patternTransform',
    'clipPathUnits', 'clip-path', 'clip-rule',
    'mask', 'maskUnits', 'filter', 'filterUnits',
    'stdDeviation', 'dx', 'dy', 'in', 'in2', 'result', 'mode', 'type', 'values', 'flood-color', 'flood-opacity',
    'marker-start', 'marker-mid', 'marker-end', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'orient',
    'font-family', 'font-size', 'font-weight', 'font-style',
    'text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift', 'letter-spacing', 'word-spacing', 'text-decoration',
    'xml:space', 'direction', 'unicode-bidi',
    'display', 'visibility', 'overflow', 'vector-effect', 'shape-rendering', 'text-rendering', 'image-rendering', 'paint-order',
    'aria-label', 'aria-hidden', 'role',
  ];

  function resolveSafeSvgTag(lowerName) {
    const idx = SAFE_SVG_TAG_KEYS.indexOf(lowerName);
    return idx >= 0 ? SAFE_SVG_TAG_NAMES[idx] : null;
  }

  function resolveSafeSvgPresentationAttr(lowerAttr) {
    const idx = SAFE_SVG_PRESENTATION_KEYS.indexOf(lowerAttr);
    return idx >= 0 ? SAFE_SVG_PRESENTATION_ATTRS[idx] : null;
  }

  const HTML_VOID_SKIP_TAGS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);

  function decodeBasicXmlEntities(raw) {
    const str = String(raw || '');
    if (str.indexOf('&') < 0) return str;
    let out = '';
    let i = 0;
    const n = str.length;
    while (i < n) {
      const amp = str.indexOf('&', i);
      if (amp < 0) {
        out += str.slice(i);
        break;
      }
      out += str.slice(i, amp);
      const semi = str.indexOf(';', amp + 1);
      if (semi < 0 || semi - amp > 12) {
        out += '&';
        i = amp + 1;
        continue;
      }
      const ent = str.slice(amp + 1, semi);
      let decoded = null;
      if (ent === 'lt') decoded = '<';
      else if (ent === 'gt') decoded = '>';
      else if (ent === 'amp') decoded = '&';
      else if (ent === 'quot') decoded = '"';
      else if (ent === 'apos') decoded = "'";
      else if (ent === 'nbsp') decoded = '\u00A0';
      else if (ent.startsWith('#x') || ent.startsWith('#X')) {
        const code = Number.parseInt(ent.slice(2), 16);
        if (Number.isInteger(code) && code >= 0x20 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
          decoded = String.fromCodePoint(code);
        }
      } else if (ent.startsWith('#')) {
        const code = Number.parseInt(ent.slice(1), 10);
        if (Number.isInteger(code) && code >= 0x20 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
          decoded = String.fromCodePoint(code);
        }
      }
      if (decoded !== null) {
        out += decoded;
        i = semi + 1;
      } else {
        out += '&';
        i = amp + 1;
      }
    }
    return out;
  }

  function escapeXmlText(raw) {
    let out = '';
    const s = String(raw || '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '&') out += '&amp;';
      else if (ch === '<') out += '&lt;';
      else if (ch === '>') out += '&gt;';
      else out += ch;
    }
    return out;
  }

  function escapeXmlAttr(raw) {
    let out = '';
    const s = String(raw || '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '&') out += '&amp;';
      else if (ch === '<') out += '&lt;';
      else if (ch === '>') out += '&gt;';
      else if (ch === '"') out += '&quot;';
      else out += ch;
    }
    return out;
  }

  function stripCssCommentsLinear(cssText) {
    const src = String(cssText || '');
    let out = '';
    let pos = 0;
    while (pos < src.length) {
      const open = src.indexOf('/*', pos);
      if (open < 0) {
        out += src.slice(pos);
        break;
      }
      out += src.slice(pos, open);
      const close = src.indexOf('*/', open + 2);
      if (close < 0) break;
      pos = close + 2;
    }
    return out;
  }

  function hasOnlySafeCssUrls(valStr) {
    const lower = valStr.toLowerCase();
    if (lower.includes('image-set(') || lower.includes('-webkit-image-set(')) return false;
    let pos = 0;
    while (pos < lower.length) {
      const idx = lower.indexOf('url(', pos);
      if (idx < 0) return true;
      const close = valStr.indexOf(')', idx + 4);
      if (close < 0) return false;
      let inner = valStr.slice(idx + 4, close).trim();
      if (
        (inner.startsWith('"') && inner.endsWith('"') && inner.length >= 2) ||
        (inner.startsWith("'") && inner.endsWith("'") && inner.length >= 2)
      ) {
        inner = inner.slice(1, -1).trim();
      }
      if (!/^#[A-Za-z0-9_.:-]+$/.test(inner)) return false;
      pos = close + 1;
    }
    return true;
  }

  function sanitizeSvgStyleDeclarations(rawStyle) {
    const cleanInput = stripCssCommentsLinear(rawStyle);
    if (!cleanInput) return '';
    const parts = cleanInput.split(';');
    const safeDecls = [];
    for (let i = 0; i < parts.length; i++) {
      const decl = parts[i].trim();
      if (!decl) continue;
      const colon = decl.indexOf(':');
      if (colon <= 0) continue;
      const prop = decl.slice(0, colon).trim();
      const val = decl.slice(colon + 1).trim();
      if (!prop || !val) continue;
      if (!/^(?:--[A-Za-z0-9_-]+|[A-Za-z][A-Za-z0-9-]*)$/.test(prop)) continue;
      if (val.indexOf('\\') >= 0 || val.indexOf('<') >= 0 || val.indexOf('>') >= 0) continue;
      const lowVal = val.toLowerCase();
      if (
        lowVal.includes('@import') ||
        lowVal.includes('@charset') ||
        lowVal.includes('expression') ||
        lowVal.includes('javascript') ||
        lowVal.includes('vbscript') ||
        lowVal.includes('behavior') ||
        lowVal.includes('-moz-binding')
      ) {
        continue;
      }
      if (!hasOnlySafeCssUrls(val)) continue;
      safeDecls.push(`${prop}: ${val}`);
    }
    return safeDecls.join('; ');
  }

  function sanitizeSvgStyleSheet(rawCss) {
    const stripped = stripCssCommentsLinear(rawCss);
    if (!stripped) return '';
    const safeRules = [];
    let pos = 0;
    const len = stripped.length;
    while (pos < len) {
      const braceOpen = stripped.indexOf('{', pos);
      if (braceOpen < 0) break;
      const rawSel = stripped.slice(pos, braceOpen).trim();
      let depth = 1;
      let cursor = braceOpen + 1;
      while (cursor < len && depth > 0) {
        const ch = stripped[cursor];
        if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        cursor += 1;
      }
      const rawBody = stripped.slice(braceOpen + 1, Math.max(braceOpen + 1, cursor - 1));
      pos = cursor;
      const selStart = rawSel.lastIndexOf(';');
      const cleanSel = (selStart >= 0 ? rawSel.slice(selStart + 1) : rawSel).trim();
      if (
        !cleanSel ||
        cleanSel.startsWith('@') ||
        cleanSel.indexOf('\\') >= 0 ||
        cleanSel.indexOf('<') >= 0 ||
        cleanSel.indexOf('>') >= 0
      ) {
        continue;
      }
      const cleanBody = sanitizeSvgStyleDeclarations(rawBody);
      if (cleanBody) {
        safeRules.push(`${cleanSel} { ${cleanBody}; }`);
      }
    }
    return safeRules.join('\n');
  }

  function isAsciiWhitespace(code) {
    return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
  }

  function isTagNameChar(code) {
    return (
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 48 && code <= 57) ||
      code === 45 ||
      code === 95 ||
      code === 58 ||
      code === 46
    );
  }

  function findRawScriptEnd(src, fromIdx) {
    const n = src.length;
    let p = fromIdx;
    while (p < n) {
      const lt = src.indexOf('</', p);
      if (lt < 0) return n;
      if (src.slice(lt + 2, lt + 8).toLowerCase() === 'script') {
        const nextCode = src.charCodeAt(lt + 8);
        if (Number.isNaN(nextCode) || isAsciiWhitespace(nextCode) || nextCode === 62 || nextCode === 47) {
          const gt = src.indexOf('>', lt + 8);
          return gt < 0 ? n : gt + 1;
        }
      }
      p = lt + 2;
    }
    return n;
  }

  function skipDeclarationOrPi(src, fromIdx) {
    const n = src.length;
    let i = fromIdx;
    let quote = 0;
    let bracketDepth = 0;
    while (i < n) {
      const code = src.charCodeAt(i);
      if (quote !== 0) {
        if (code === quote) quote = 0;
      } else if (code === 34 || code === 39) {
        quote = code;
      } else if (code === 91) {
        bracketDepth += 1;
      } else if (code === 93 && bracketDepth > 0) {
        bracketDepth -= 1;
      } else if (code === 62 && bracketDepth === 0) {
        return i + 1;
      }
      i += 1;
    }
    return n;
  }

  function findSvgStartIndex(src) {
    const lower = src.toLowerCase();
    let pos = 0;
    while (pos < lower.length) {
      const idx = lower.indexOf('<svg', pos);
      if (idx < 0) return -1;
      const next = lower.charCodeAt(idx + 4);
      if (Number.isNaN(next) || isAsciiWhitespace(next) || next === 62 || next === 47) {
        return idx;
      }
      pos = idx + 4;
    }
    return -1;
  }

  const SAFE_FRAGMENT_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.:-';
  const SAFE_BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

  function resolveSafeRasterDataPrefix(subMime) {
    if (subMime === 'png') return 'data:image/png;base64,';
    if (subMime === 'jpeg' || subMime === 'jpg') return 'data:image/jpeg;base64,';
    if (subMime === 'webp') return 'data:image/webp;base64,';
    if (subMime === 'gif') return 'data:image/gif;base64,';
    return null;
  }

  function rebuildSafeChars(str, alphabet) {
    if (!str) return null;
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const idx = alphabet.indexOf(str[i]);
      if (idx < 0) return null;
      out += alphabet[idx];
    }
    return out;
  }

  function sanitizeSvgHrefConstantPool(rawVal, allowRasterDataUri) {
    const trimmed = String(rawVal || '').trim();
    if (!trimmed) return null;
    if (trimmed[0] === '#' && trimmed.length > 1 && trimmed.length <= 256) {
      const cleanId = rebuildSafeChars(trimmed.slice(1), SAFE_FRAGMENT_CHARS);
      return cleanId ? `#${cleanId}` : null;
    }
    if (allowRasterDataUri && trimmed.slice(0, 11).toLowerCase() === 'data:image/') {
      const semi = trimmed.indexOf(';', 11);
      if (semi > 11 && semi <= 20 && trimmed.slice(semi, semi + 8).toLowerCase() === ';base64,') {
        const subMime = trimmed.slice(11, semi).toLowerCase();
        const safePrefix = resolveSafeRasterDataPrefix(subMime);
        if (safePrefix) {
          const cleanB64 = rebuildSafeChars(trimmed.slice(semi + 8), SAFE_BASE64_CHARS);
          if (cleanB64) return safePrefix + cleanB64;
        }
      }
    }
    return null;
  }

  function applySafeSvgAttribute(elNode, canonicalTag, rawAttrName, rawAttrValue) {
    const attrLower = rawAttrName.toLowerCase();
    const decodedVal = decodeBasicXmlEntities(rawAttrValue);
    if (attrLower === 'href' || attrLower === 'xlink:href') {
      const safeRef = sanitizeSvgHrefConstantPool(decodedVal, canonicalTag === 'image');
      if (
        safeRef &&
        (safeRef.startsWith('#') ||
          safeRef.startsWith('data:image/png;base64,') ||
          safeRef.startsWith('data:image/jpeg;base64,') ||
          safeRef.startsWith('data:image/webp;base64,') ||
          safeRef.startsWith('data:image/gif;base64,'))
      ) {
        elNode.setAttribute('href', safeRef);
      }
      return;
    }
    if (attrLower === 'style') {
      const safeStyle = sanitizeSvgStyleDeclarations(decodedVal);
      if (safeStyle) elNode.setAttribute('style', safeStyle);
      return;
    }
    if (attrLower === 'xmlns') {
      elNode.setAttribute('xmlns', SVG_NS);
      return;
    }
    const canonicalAttr = resolveSafeSvgPresentationAttr(attrLower);
    if (!canonicalAttr) return;
    if (
      canonicalAttr === 'clip-path' ||
      canonicalAttr === 'fill' ||
      canonicalAttr === 'stroke' ||
      canonicalAttr === 'filter' ||
      canonicalAttr === 'mask' ||
      canonicalAttr === 'marker-start' ||
      canonicalAttr === 'marker-mid' ||
      canonicalAttr === 'marker-end'
    ) {
      if (!hasOnlySafeCssUrls(decodedVal)) return;
    }
    elNode.setAttribute(canonicalAttr, decodedVal);
  }

  function mountSafeSvgDom(doc, rawSvg) {
    if (typeof rawSvg !== 'string' || rawSvg.length === 0 || rawSvg.length > 8 * 1024 * 1024) {
      return null;
    }
    const startIdx = findSvgStartIndex(rawSvg);
    if (startIdx < 0) return null;

    const createSvgEl = (canonicalTag) =>
      typeof doc.createElementNS === 'function'
        ? doc.createElementNS(SVG_NS, canonicalTag)
        : doc.createElement(canonicalTag);
    const appendSafeText = (parent, parentTag, rawText, decodeEntities) => {
      if (!rawText) return;
      const textVal = decodeEntities ? decodeBasicXmlEntities(rawText) : rawText;
      if (!textVal) return;
      if (parentTag === 'style') {
        const prevCss = parent.textContent || '';
        const mergedCss = sanitizeSvgStyleSheet(prevCss ? `${prevCss}\n${textVal}` : textVal);
        parent.textContent = mergedCss;
        return;
      }
      if (typeof doc.createTextNode === 'function') {
        parent.appendChild(doc.createTextNode(textVal));
      } else {
        parent.textContent = (parent.textContent || '') + textVal;
      }
    };

    const len = rawSvg.length;
    let i = startIdx;
    let rootSvg = null;
    const elStack = [];
    const tagStack = [];
    const skipStack = [];

    while (i < len) {
      const lt = rawSvg.indexOf('<', i);
      if (lt < 0) {
        if (skipStack.length === 0 && elStack.length > 0) {
          appendSafeText(elStack[elStack.length - 1], tagStack[tagStack.length - 1], rawSvg.slice(i), true);
        }
        break;
      }
      if (lt > i && skipStack.length === 0 && elStack.length > 0) {
        appendSafeText(elStack[elStack.length - 1], tagStack[tagStack.length - 1], rawSvg.slice(i, lt), true);
      }
      if (lt + 1 >= len) break;

      if (rawSvg.startsWith('<!--', lt)) {
        const endComment = rawSvg.indexOf('-->', lt + 4);
        i = endComment < 0 ? len : endComment + 3;
        continue;
      }
      if (rawSvg.startsWith('<![CDATA[', lt)) {
        const endCdata = rawSvg.indexOf(']]>', lt + 9);
        const cdataBody = endCdata < 0 ? rawSvg.slice(lt + 9) : rawSvg.slice(lt + 9, endCdata);
        if (skipStack.length === 0 && elStack.length > 0) {
          appendSafeText(elStack[elStack.length - 1], tagStack[tagStack.length - 1], cdataBody, false);
        }
        i = endCdata < 0 ? len : endCdata + 3;
        continue;
      }
      const secondChar = rawSvg.charCodeAt(lt + 1);
      if (secondChar === 33 || secondChar === 63) {
        i = skipDeclarationOrPi(rawSvg, lt + 2);
        continue;
      }

      // Closing tag </name>
      if (secondChar === 47) {
        let p = lt + 2;
        while (p < len && isAsciiWhitespace(rawSvg.charCodeAt(p))) p += 1;
        const nameStart = p;
        while (p < len && isTagNameChar(rawSvg.charCodeAt(p))) p += 1;
        const closeLower = rawSvg.slice(nameStart, p).toLowerCase();
        const gt = rawSvg.indexOf('>', p);
        i = gt < 0 ? len : gt + 1;
        if (!closeLower) continue;

        if (skipStack.length > 0) {
          const matchIdx = skipStack.lastIndexOf(closeLower);
          if (matchIdx >= 0) {
            skipStack.length = matchIdx;
          }
          continue;
        }
        const canonicalClose = resolveSafeSvgTag(closeLower);
        if (canonicalClose) {
          const matchIdx = tagStack.lastIndexOf(canonicalClose);
          if (matchIdx >= 0) {
            elStack.length = matchIdx;
            tagStack.length = matchIdx;
            if (matchIdx === 0 && rootSvg) {
              break;
            }
          }
        }
        continue;
      }

      // Opening tag <name attr="val" ...>
      let p = lt + 1;
      if (!isTagNameChar(rawSvg.charCodeAt(p))) {
        if (skipStack.length === 0 && elStack.length > 0) {
          appendSafeText(elStack[elStack.length - 1], tagStack[tagStack.length - 1], '<', false);
        }
        i = lt + 1;
        continue;
      }
      while (p < len && isTagNameChar(rawSvg.charCodeAt(p))) p += 1;
      const rawTagLower = rawSvg.slice(lt + 1, p).toLowerCase();

      const parsedAttrs = [];
      let selfClosing = false;
      let malformed = false;
      while (p < len) {
        while (p < len && isAsciiWhitespace(rawSvg.charCodeAt(p))) p += 1;
        if (p >= len) {
          malformed = true;
          break;
        }
        const ch = rawSvg.charCodeAt(p);
        if (ch === 62) {
          p += 1;
          break;
        }
        if (ch === 47 && p + 1 < len && rawSvg.charCodeAt(p + 1) === 62) {
          selfClosing = true;
          p += 2;
          break;
        }
        if (!isTagNameChar(ch)) {
          p += 1;
          continue;
        }
        const attrStart = p;
        while (p < len && isTagNameChar(rawSvg.charCodeAt(p))) p += 1;
        const attrName = rawSvg.slice(attrStart, p);
        while (p < len && isAsciiWhitespace(rawSvg.charCodeAt(p))) p += 1;
        let attrVal = '';
        if (p < len && rawSvg.charCodeAt(p) === 61) {
          p += 1;
          while (p < len && isAsciiWhitespace(rawSvg.charCodeAt(p))) p += 1;
          if (p < len) {
            const q = rawSvg.charCodeAt(p);
            if (q === 34 || q === 39) {
              p += 1;
              const valStart = p;
              const endQ = rawSvg.indexOf(q === 34 ? '"' : "'", p);
              if (endQ < 0) {
                attrVal = rawSvg.slice(valStart);
                p = len;
              } else {
                attrVal = rawSvg.slice(valStart, endQ);
                p = endQ + 1;
              }
            } else {
              const valStart = p;
              while (
                p < len &&
                !isAsciiWhitespace(rawSvg.charCodeAt(p)) &&
                rawSvg.charCodeAt(p) !== 62 &&
                !(rawSvg.charCodeAt(p) === 47 && p + 1 < len && rawSvg.charCodeAt(p + 1) === 62)
              ) {
                p += 1;
              }
              attrVal = rawSvg.slice(valStart, p);
            }
          }
        }
        parsedAttrs.push([attrName, attrVal]);
      }
      i = p;
      if (malformed) break;

      if (rawTagLower === 'script') {
        if (!selfClosing) {
          i = findRawScriptEnd(rawSvg, i);
        }
        continue;
      }

      if (skipStack.length > 0) {
        if (!selfClosing && !HTML_VOID_SKIP_TAGS.has(rawTagLower)) {
          skipStack.push(rawTagLower);
        }
        continue;
      }

      const canonicalTag = resolveSafeSvgTag(rawTagLower);
      if (!canonicalTag) {
        if (!rootSvg) return null;
        if (!selfClosing && !HTML_VOID_SKIP_TAGS.has(rawTagLower)) {
          skipStack.push(rawTagLower);
        }
        continue;
      }
      if (!rootSvg && canonicalTag !== 'svg') {
        return null;
      }

      const node = createSvgEl(canonicalTag);
      for (let a = 0; a < parsedAttrs.length; a++) {
        applySafeSvgAttribute(node, canonicalTag, parsedAttrs[a][0], parsedAttrs[a][1]);
      }
      if (canonicalTag === 'svg' && !node.getAttribute('xmlns')) {
        node.setAttribute('xmlns', SVG_NS);
      }

      if (!rootSvg) {
        rootSvg = node;
      } else if (elStack.length > 0) {
        elStack[elStack.length - 1].appendChild(node);
      }

      if (!selfClosing) {
        elStack.push(node);
        tagStack.push(canonicalTag);
      } else if (node === rootSvg) {
        break;
      }
    }

    return rootSvg;
  }

  function resolveSerializableSvgAttr(lowerAttr) {
    if (lowerAttr === 'xmlns') return 'xmlns';
    if (lowerAttr === 'style') return 'style';
    if (lowerAttr === 'href') return 'href';
    return resolveSafeSvgPresentationAttr(lowerAttr);
  }

  function serializeSafeSvgNode(node) {
    if (!node) return '';
    if (node.nodeType === 3 || node._isText) {
      return escapeXmlText(node.nodeValue ?? node.textContent ?? '');
    }
    const rawName = String(node.localName || node.tagName || '').toLowerCase();
    const canonicalTag = resolveSafeSvgTag(rawName);
    if (!canonicalTag) return '';
    let out = `<${canonicalTag}`;
    if (node.attributes && typeof node.attributes.length === 'number') {
      for (let i = 0; i < node.attributes.length; i++) {
        const attr = node.attributes[i];
        const cAttr = resolveSerializableSvgAttr(String(attr.name || '').toLowerCase());
        if (cAttr) {
          out += ` ${cAttr}="${escapeXmlAttr(attr.value)}"`;
        }
      }
    } else if (node._attrs instanceof Map) {
      for (const [k, v] of node._attrs.entries()) {
        const cAttr = resolveSerializableSvgAttr(String(k || '').toLowerCase());
        if (cAttr) {
          out += ` ${cAttr}="${escapeXmlAttr(v)}"`;
        }
      }
    }
    const kids = node.childNodes || node.children || [];
    if (kids.length === 0) {
      const leafText = canonicalTag === 'style' ? (node.textContent || '') : '';
      if (!leafText) return `${out}/>`;
      return `${out}>${escapeXmlText(leafText)}</${canonicalTag}>`;
    }
    out += '>';
    for (let i = 0; i < kids.length; i++) {
      out += serializeSafeSvgNode(kids[i]);
    }
    out += `</${canonicalTag}>`;
    return out;
  }

  function readSvgDimensionsFromElement(svgEl) {
    let w = 0;
    let h = 0;
    let viewBox = '';
    const rawVb = (svgEl && svgEl.getAttribute('viewBox')) || '';
    if (rawVb) {
      viewBox = rawVb.trim();
      const parts = viewBox.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        w = parts[2];
        h = parts[3];
      }
    }
    const parseLen = (val) => {
      if (!val) return 0;
      const m = String(val).trim().match(/^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i);
      return m ? Number(m[1]) : 0;
    };
    const explicitW = parseLen(svgEl && svgEl.getAttribute('width'));
    const explicitH = parseLen(svgEl && svgEl.getAttribute('height'));
    if (explicitW > 0) w = explicitW;
    if (explicitH > 0) h = explicitH;
    if (w <= 0 || h <= 0) {
      w = 800;
      h = 600;
    }
    return { width: Math.round(w * 100) / 100, height: Math.round(h * 100) / 100, viewBox };
  }

  function rasterizeSvgToPng(svgMarkup, scaleMul, baseName) {
    const svgEl = mountSafeSvgDom(document, svgMarkup);
    if (!svgEl) return;
    const dims = readSvgDimensionsFromElement(svgEl);
    const MAX_DIM = 8192;
    const MAX_PIXELS = 33554432;
    let outW = Math.max(1, Math.round(dims.width * scaleMul));
    let outH = Math.max(1, Math.round(dims.height * scaleMul));
    if (outW > MAX_DIM || outH > MAX_DIM) {
      const k = MAX_DIM / Math.max(outW, outH);
      outW = Math.max(1, Math.floor(outW * k));
      outH = Math.max(1, Math.floor(outH * k));
    }
    if (outW * outH > MAX_PIXELS) {
      const k = Math.sqrt(MAX_PIXELS / (outW * outH));
      outW = Math.max(1, Math.floor(outW * k));
      outH = Math.max(1, Math.floor(outH * k));
    }
    const cleanXml = serializeSafeSvgNode(svgEl);
    if (!cleanXml) return;
    const blob = new Blob([cleanXml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = outW;
      cv.height = outH;
      const ctx = cv.getContext('2d');
      if (ctx) {
        try {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, outW, outH);
          cv.toBlob((pngBlob) => {
            if (pngBlob) {
              const stem = (baseName || 'vector').replace(/\.[^.]+$/, '');
              triggerBlobDownload(pngBlob, `${stem}-${scaleMul}x.png`);
              showToast(`${tr('savedPng')} (${outW}×${outH})`);
            }
          }, 'image/png');
        } catch {
          showToast(tr('loadError'));
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }
  return { mountSafeSvgDom, serializeSafeSvgNode, readSvgDimensionsFromElement, rasterizeSvgToPng };
}
