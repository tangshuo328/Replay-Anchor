import type { AnnotationKind, Granularity, Score, SpanAnnotation } from "./model";

export interface TextEntry {
  node: Text;
  start: number;
  end: number;
  blockId: number;
}

export interface Unit {
  start: number;
  end: number;
  text: string;
}

const SKIP_SELECTOR = [
  "script",
  "style",
  "noscript",
  "svg",
  "canvas",
  "img",
  "video",
  "audio",
  "iframe",
  "input",
  "textarea",
  "select",
  "button",
  "form",
  "nav",
  "[hidden]",
  '[aria-hidden="true"]',
  ".sr-only",
  '[role="toolbar"]',
  '[role="menu"]',
  '[data-testid="copy-turn-action-button"]',
  '[data-testid*="action-button"]',
  '[data-message-author-role="user"]',
  '[data-turn="user"]',
  '[data-testid="user-message"]',
  '[data-role="user"]',
  "user-query",
  "ca-trigger",
  "ca-panel",
].join(",");

const BLOCK_SELECTOR = [
  "p",
  "li",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "ul",
  "ol",
  "br",
  "section",
  "article",
  "tr",
  "td",
  "th",
  "dt",
  "dd",
  "pre",
  "table",
  "figcaption",
  "header",
  "footer",
  "hr",
].join(",");

function isIgnoredElement(el: HTMLElement): boolean {
  if (el.matches(SKIP_SELECTOR)) return true;
  if (el.style?.display === "none" || el.style?.visibility === "hidden") {
    return true;
  }
  return false;
}

export class TextMap {
  readonly entries: TextEntry[];
  private byNode = new WeakMap<Node,TextEntry>();
  readonly length: number;
  readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    const entries: TextEntry[] = [];
    let offset = 0;
    let blockId = 0;

    function visit(node: Node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const textNode = node as Text;
        const len = textNode.data.length;
        if (len > 0) {
          entries.push({
            node: textNode,
            start: offset,
            end: offset + len,
            blockId,
          });
          offset += len;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      if (isIgnoredElement(el)) return;
      const isBlock = el.matches(BLOCK_SELECTOR);
      if (isBlock) blockId++;
      for (let child = el.firstChild; child; child = child.nextSibling) {
        visit(child);
      }
      if (isBlock) blockId++;
    }

    visit(root);
    for (const entry of entries) this.byNode.set(entry.node,entry);
    this.entries = entries;
    this.length = offset;
  }

  /** Trim leading and trailing whitespace inside [start, end). */
  trimSpan(start: number, end: number): { start: number; end: number } | null {
    const s0 = Math.max(0, Math.min(start, this.length));
    const e0 = Math.max(0, Math.min(end, this.length));
    if (e0 <= s0) return null;

    let s = s0;
    let e = e0;

    // Advance start over whitespace
    let idx = this.entryIndexAt(s);
    while (idx < this.entries.length && s < e) {
      const entry = this.entries[idx];
      if (entry.end <= s) {
        idx++;
        continue;
      }
      const localStart = Math.max(0, s - entry.start);
      const localEnd = Math.min(entry.node.data.length, e - entry.start);
      let pos = localStart;
      while (pos < localEnd && /\s/.test(entry.node.data[pos])) pos++;
      s = entry.start + pos;
      if (pos < localEnd) break;
      idx++;
    }

    // Retreat end over whitespace
    idx = this.entryIndexAt(Math.max(0, e - 1));
    while (idx >= 0 && e > s) {
      const entry = this.entries[idx];
      if (entry.start >= e) {
        idx--;
        continue;
      }
      const localStart = Math.max(0, s - entry.start);
      const localEnd = Math.min(entry.node.data.length, e - entry.start);
      let pos = localEnd;
      while (pos > localStart && /\s/.test(entry.node.data[pos - 1])) pos--;
      e = entry.start + pos;
      if (pos > localStart) break;
      idx--;
    }

    return e > s ? { start: s, end: e } : null;
  }

  private entryIndexAt(offset: number): number {
    let lo = 0;
    let hi = this.entries.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const e = this.entries[mid];
      if (offset < e.start) hi = mid - 1;
      else if (offset >= e.end) lo = mid + 1;
      else return mid;
    }
    return Math.max(0, Math.min(lo, this.entries.length - 1));
  }

  private pointAt(offset: number, biasEnd = false): [Text, number] | null {
    if (!this.entries.length) return null;
    if (offset <= 0) return [this.entries[0].node, 0];
    if (offset >= this.length) {
      const last = this.entries[this.entries.length - 1];
      return [last.node, last.node.data.length];
    }
    const idx = this.entryIndexAt(biasEnd ? offset - 1 : offset);
    const entry = this.entries[idx];
    const local = Math.max(0, Math.min(entry.node.data.length, offset - entry.start));
    return [entry.node, local];
  }

  spanToRange(start: number, end: number): Range | null {
    const trimmed = this.trimSpan(start, end);
    if (!trimmed) return null;
    const p1 = this.pointAt(trimmed.start, false);
    const p2 = this.pointAt(trimmed.end, true);
    if (!p1 || !p2) return null;
    if (!p1[0].isConnected || !p2[0].isConnected) return null;
    const range = document.createRange();
    range.setStart(p1[0], p1[1]);
    range.setEnd(p2[0], p2[1]);
    return range;
  }

  /** Split a span into per-entry ranges when needed or return a single range. */
  spanToHighlightRanges(start: number, end: number): Range[] {
    const trimmed = this.trimSpan(start, end);
    if (!trimmed) return [];
    const ranges: Range[] = [];
    let idx = this.entryIndexAt(trimmed.start);
    while (idx < this.entries.length) {
      const e = this.entries[idx];
      if (e.start >= trimmed.end) break;
      if (e.end > trimmed.start && e.node.isConnected) {
        const s = Math.max(0, trimmed.start - e.start);
        const en = Math.min(e.node.data.length, trimmed.end - e.start);
        if (en > s && e.node.data.slice(s, en).trim().length > 0) {
          const r = document.createRange();
          r.setStart(e.node, s);
          r.setEnd(e.node, en);
          ranges.push(r);
        }
      }
      idx++;
    }
    return ranges;
  }

  sliceText(start: number, end: number): string {
    const trimmed = this.trimSpan(start, end);
    if (!trimmed) return "";
    const parts: string[] = [];
    let prevBlock: number | null = null;
    let idx = this.entryIndexAt(trimmed.start);
    while (idx < this.entries.length) {
      const e = this.entries[idx];
      if (e.start >= trimmed.end) break;
      if (e.end > trimmed.start) {
        const s = Math.max(0, trimmed.start - e.start);
        const en = Math.min(e.node.data.length, trimmed.end - e.start);
        const chunk = e.node.data.slice(s, en);
        if (chunk) {
          if (prevBlock !== null && prevBlock !== e.blockId) {
            parts.push("\n");
          }
          parts.push(chunk);
          prevBlock = e.blockId;
        }
      }
      idx++;
    }
    return parts
      .join("")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  private resolveBoundary(container: Node, offset: number): number | null {
    if (container.nodeType === Node.TEXT_NODE) {
      const entry = this.byNode.get(container);
      if (entry) {
        return entry.start + Math.max(0, Math.min(offset, entry.node.data.length));
      }
      return null;
    }
    // Container is an element: map child boundary to the nearest entry inside root
    if (!this.root.contains(container) && container !== this.root) return null;
    const probe = document.createRange();
    try {
      probe.setStart(container, Math.min(offset, container.childNodes.length));
      probe.collapse(true);
    } catch {
      return null;
    }
    for (const e of this.entries) {
      const cmpStart = probe.comparePoint(e.node, 0);
      if (cmpStart >= 0) return e.start;
      const cmpEnd = probe.comparePoint(e.node, e.node.data.length);
      if (cmpEnd >= 0) return e.end;
    }
    return this.length;
  }

  rangeToSpan(range: Range): { start: number; end: number } | null {
    if (!this.entries.length) return null;
    // Check intersection with root:
    // START_TO_END compares range.end vs rootRange.start (<= 0 means range is completely before root)
    // END_TO_START compares range.start vs rootRange.end (>= 0 means range is completely after root)
    const rootRange = document.createRange();
    rootRange.selectNodeContents(this.root);
    if (
      range.compareBoundaryPoints(Range.START_TO_END, rootRange) <= 0 ||
      range.compareBoundaryPoints(Range.END_TO_START, rootRange) >= 0
    ) {
      return null;
    }

    let start = this.resolveBoundary(range.startContainer, range.startOffset);
    let end = this.resolveBoundary(range.endContainer, range.endOffset);

    if (start === null) {
      start = range.compareBoundaryPoints(Range.START_TO_START, rootRange) <= 0 ? 0 : this.length;
    }
    if (end === null) {
      end = range.compareBoundaryPoints(Range.END_TO_END, rootRange) >= 0 ? this.length : 0;
    }

    if (end < start) [start, end] = [end, start];
    return this.trimSpan(start, end);
  }

  hasTextAt(x:number,y:number):boolean {
    const doc = document as Document & {caretRangeFromPoint(x:number,y:number):Range|null};
    const hit = doc.caretRangeFromPoint(x,y);
    return !!hit && this.byNode.has(hit.startContainer);
  }

  pointToOffset(clientX: number, clientY: number): number | null {
    const doc = document as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
    };
    let node: Node | null = null;
    let offset = 0;

    if (typeof doc.caretRangeFromPoint === "function") {
      const r = doc.caretRangeFromPoint(clientX, clientY);
      if (r) {
        node = r.startContainer;
        offset = r.startOffset;
      }
    } else if (typeof doc.caretPositionFromPoint === "function") {
      const p = doc.caretPositionFromPoint(clientX, clientY);
      if (p) {
        node = p.offsetNode;
        offset = p.offset;
      }
    }

    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const entry = this.byNode.get(node);
    if (!entry) return null;

    // Verify pointer is actually near this text node's visual box (prevents margin false hits)
    const testRange = document.createRange();
    const charIdx = Math.max(0, Math.min(offset, Math.max(0, entry.node.data.length - 1)));
    testRange.setStart(entry.node, charIdx);
    testRange.setEnd(entry.node, Math.min(entry.node.data.length, charIdx + 1));
    const rects = [...testRange.getClientRects()];
    const near = rects.some(
      (r) =>
        clientX >= r.left - 12 &&
        clientX <= r.right + 12 &&
        clientY >= r.top - 8 &&
        clientY <= r.bottom + 8,
    );
    if (!near) return null;

    return entry.start + charIdx;
  }
}

const CLOSING_TRAIL = new Set(['”', '’', '"', "'", "）", ")", "》", "】", "」", "』", "]"]);
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/;

function isDecimalOrDomainDot(text: string, i: number): boolean {
  const prev = i > 0 ? text[i - 1] : "";
  const next = i + 1 < text.length ? text[i + 1] : "";
  // e.g. 1.5, v2.0, chatgpt.com, Node.js, ...
  if (prev === "." || next === ".") return true;
  if (/[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) return true;
  // Numbered list item prefix at start of line, e.g. "1. " or "12. "
  const before = text.slice(0, i);
  if (/^\s*\d{1,3}$/.test(before) && /\s/.test(next)) return true;
  return false;
}

function isUrlOrTimeColon(text: string, i: number): boolean {
  const prev = i > 0 ? text[i - 1] : "";
  const next = i + 1 < text.length ? text[i + 1] : "";
  if (next === "/" && text[i + 2] === "/") return true; // http://
  if (/\d/.test(prev) && /\d/.test(next)) return true; // 12:30
  return false;
}

function isNumberComma(text: string, i: number): boolean {
  const prev = i > 0 ? text[i - 1] : "";
  const next = i + 1 < text.length ? text[i + 1] : "";
  return /\d/.test(prev) && /\d/.test(next);
}

/**
 * Splits a single block's text into relative [start, end) slices.
 * Supports fine-grained clause splitting (commas, semicolons, colons, periods, newlines)
 * or whole-sentence splitting (periods, !, ?, newlines).
 */
export function splitTextSlices(
  text: string,
  granularity: Granularity,
): Array<{ start: number; end: number }> {
  const slices: Array<{ start: number; end: number }> = [];
  const len = text.length;
  let segStart = 0;

  function pushSlice(rawStart: number, rawEnd: number) {
    let s = rawStart;
    let e = rawEnd;
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e <= s) return;
    const piece = text.slice(s, e);
    // Avoid standalone pure punctuation slivers by merging into previous slice
    if (/^[。！？!?;；，,：:、”’"'）)》】\]]+$/.test(piece) && slices.length > 0) {
      slices[slices.length - 1].end = e;
      return;
    }
    slices.push({ start: s, end: e });
  }

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    let isBreak = false;

    if (ch === "\n") {
      pushSlice(segStart, i);
      segStart = i + 1;
      continue;
    }

    // Sentence terminators (both modes)
    if (ch === "。" || ch === "！" || ch === "？" || ch === "!" || ch === "?") {
      isBreak = true;
    } else if (ch === "." && !isDecimalOrDomainDot(text, i)) {
      isBreak = true;
    }

    // Clause delimiters (clause mode)
    if (!isBreak && granularity === "clause") {
      if (ch === "，" || ch === "；") {
        isBreak = true;
      } else if (ch === "：" && !isUrlOrTimeColon(text, i)) {
        // Keep short label prefixes like "第一步：" together if the text so far is tiny (< 5 chars)
        const currentLen = text.slice(segStart, i).trim().length;
        if (currentLen >= 5) isBreak = true;
      } else if (ch === "," && !isNumberComma(text, i)) {
        const next = text[i + 1] ?? "";
        if (!next || /\s/.test(next) || CJK_RE.test(next)) isBreak = true;
      } else if (ch === ";") {
        isBreak = true;
      } else if (ch === ":" && !isUrlOrTimeColon(text, i)) {
        const next = text[i + 1] ?? "";
        const currentLen = text.slice(segStart, i).trim().length;
        if (currentLen >= 5 && (!next || /\s/.test(next) || CJK_RE.test(next))) {
          isBreak = true;
        }
      }
    }

    if (isBreak) {
      // Absorb consecutive terminators (e.g. "？！") and closing quotes/brackets
      let endIdx = i + 1;
      while (
        endIdx < len &&
        (CLOSING_TRAIL.has(text[endIdx]) ||
          text[endIdx] === "!" ||
          text[endIdx] === "?" ||
          text[endIdx] === "！" ||
          text[endIdx] === "？" ||
          text[endIdx] === "。")
      ) {
        endIdx++;
      }
      pushSlice(segStart, endIdx);
      segStart = endIdx;
      i = endIdx - 1;
    }
  }

  if (segStart < len) {
    pushSlice(segStart, len);
  }

  return slices;
}

export function segmentTextMap(
  map: TextMap,
  granularity: Granularity = "clause",
): Unit[] {
  const units: Unit[] = [];
  const entries = map.entries;
  let i = 0;

  while (i < entries.length) {
    const blockId = entries[i].blockId;
    const blockStart = entries[i].start;
    let blockText = "";
    while (i < entries.length && entries[i].blockId === blockId) {
      blockText += entries[i].node.data;
      i++;
    }
    const relSlices = splitTextSlices(blockText, granularity);
    for (const sl of relSlices) {
      const start = blockStart + sl.start;
      const end = blockStart + sl.end;
      const text = blockText.slice(sl.start, sl.end).trim();
      if (text) {
        units.push({ start, end, text });
      }
    }
  }

  return units;
}

/**
 * Pure interval algebra for non-overlapping annotations.
 * Allows rating/selecting any clause or arbitrary word range,
 * overriding a sub-range inside an existing annotation,
 * and carving out (partially deselecting) any sub-range!
 */
export function subtractSpan(
  list: SpanAnnotation[],
  cutStart: number,
  cutEnd: number,
  map: TextMap,
  answerId: string,
): SpanAnnotation[] {
  const next: SpanAnnotation[] = [];
  for (const item of list) {
    if (item.end <= cutStart || item.start >= cutEnd) {
      next.push(item);
      continue;
    }
    if (item.start < cutStart) {
      const left = map.trimSpan(item.start, cutStart);
      if (left) {
        const seg = map.sliceText(left.start, left.end);
        if (seg) {
          next.push({
            ...item,
            id: `${answerId}:${left.start}-${left.end}`,
            start: left.start,
            end: left.end,
            segment: seg,
          });
        }
      }
    }
    if (item.end > cutEnd) {
      const right = map.trimSpan(cutEnd, item.end);
      if (right) {
        const seg = map.sliceText(right.start, right.end);
        if (seg) {
          next.push({
            ...item,
            id: `${answerId}:${right.start}-${right.end}`,
            start: right.start,
            end: right.end,
            segment: seg,
          });
        }
      }
    }
  }
  return next.sort((a, b) => a.start - b.start);
}

export function applySpan(
  list: SpanAnnotation[],
  spanStart: number,
  spanEnd: number,
  payload: { kind: AnnotationKind; score?: Score },
  map: TextMap,
  answerId: string,
): SpanAnnotation[] {
  const trimmed = map.trimSpan(spanStart, spanEnd);
  if (!trimmed) return list;
  const seg = map.sliceText(trimmed.start, trimmed.end);
  if (!seg) return list;

  const carved = subtractSpan(list, trimmed.start, trimmed.end, map, answerId);
  carved.push({
    id: `${answerId}:${trimmed.start}-${trimmed.end}`,
    start: trimmed.start,
    end: trimmed.end,
    segment: seg,
    kind: payload.kind,
    score: payload.kind === "rate" ? payload.score : undefined,
    timestamp: Date.now(),
  });
  return carved.sort((a, b) => a.start - b.start);
}

export function overlappingAnnotations(
  list: SpanAnnotation[],
  start: number,
  end: number,
): SpanAnnotation[] {
  return list.filter((a) => a.start < end && a.end > start);
}

export function isFullyCoveredByKind(
  list: SpanAnnotation[],
  start: number,
  end: number,
  kind: AnnotationKind,
): boolean {
  const hits = list
    .filter((a) => a.kind === kind && a.start < end && a.end > start)
    .sort((a, b) => a.start - b.start);
  if (!hits.length) return false;
  let covered = start;
  for (const h of hits) {
    if (h.start > covered + 1) return false;
    covered = Math.max(covered, h.end);
    if (covered >= end) return true;
  }
  return covered >= end;
}
