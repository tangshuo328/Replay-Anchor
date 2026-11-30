import type { Score, SpanAnnotation } from "./model";
import type { TextMap } from "./segmenter";

const STYLE_ID = "cm-highlight-styles";

// Quiet-Luxury Editorial Mineral Palette
const HIGHLIGHT_CSS = `
::highlight(ca-hover) {
  background-color: rgba(15, 23, 42, 0.08);
  text-decoration: underline rgba(59, 91, 219, 0.48) 1.5px;
  text-underline-offset: 3px;
}
::highlight(ca-active) {
  background-color: rgba(59, 91, 219, 0.16);
  text-decoration: underline rgba(59, 91, 219, 0.92) 2px;
  text-underline-offset: 3px;
}
/* 1: Cinnabar Rose (朱砂绯) */
::highlight(ca-score-1) {
  background-color: rgba(225, 29, 72, 0.19);
  text-decoration: underline rgba(190, 18, 60, 0.80) 2px;
  text-underline-offset: 3px;
}
/* 2: Terracotta Amber (赭石暖橘) */
::highlight(ca-score-2) {
  background-color: rgba(234, 88, 12, 0.19);
  text-decoration: underline rgba(194, 65, 12, 0.76) 2px;
  text-underline-offset: 3px;
}
/* 3: Ochre Champagne (香槟琥珀) */
::highlight(ca-score-3) {
  background-color: rgba(202, 138, 4, 0.22);
  text-decoration: underline rgba(161, 98, 7, 0.74) 2px;
  text-underline-offset: 3px;
}
/* 4: Celadon Sage (天青雅绿) */
::highlight(ca-score-4) {
  background-color: rgba(13, 148, 136, 0.20);
  text-decoration: underline rgba(15, 118, 110, 0.78) 2px;
  text-underline-offset: 3px;
}
/* 5: Malachite Emerald (石青翠碧) */
::highlight(ca-score-5) {
  background-color: rgba(5, 150, 105, 0.30);
  text-decoration: underline rgba(4, 120, 87, 0.92) 2px;
  text-underline-offset: 3px;
}
/* Direct Pick: Prussian Sapphire (普鲁士蓝) */
::highlight(ca-pick) {
  background-color: rgba(59, 91, 219, 0.20);
  text-decoration: underline rgba(59, 91, 219, 0.86) 2px;
  text-underline-offset: 3px;
}
`;

const SCORE_KEYS: Record<Score, string> = {
  1: "ca-score-1",
  2: "ca-score-2",
  3: "ca-score-3",
  4: "ca-score-4",
  5: "ca-score-5",
};

const ALL_KEYS = [
  "ca-hover",
  "ca-score-1",
  "ca-score-2",
  "ca-score-3",
  "ca-score-4",
  "ca-score-5",
  "ca-pick",
  "ca-active",
];

type AnswerEntry = {
  map: TextMap;
  annotations: SpanAnnotation[];
};

export class HighlightManager {
  private answers = new Map<string, AnswerEntry>();
  private hoverRanges: Range[] = [];
  private activeRanges: Range[] = [];
  private styleEl: HTMLStyleElement | null = null;

  constructor() {
    this.ensureStyle();
  }

  private ensureStyle() {
    if (typeof document === "undefined") return;
    const existing = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (existing) {
      this.styleEl = existing;
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = HIGHLIGHT_CSS;
    (document.head ?? document.documentElement).appendChild(style);
    this.styleEl = style;
  }

  private isSupported(): boolean {
    return (
      typeof CSS !== "undefined" &&
      "highlights" in CSS &&
      typeof Highlight !== "undefined"
    );
  }

  setAnswerAnnotations(
    answerId: string,
    map: TextMap,
    annotations: SpanAnnotation[],
  ) {
    if (!annotations.length) {
      this.answers.delete(answerId);
    } else {
      this.answers.set(answerId, { map, annotations });
    }
    this.paintPersistent();
  }

  setHover(map: TextMap | null, start?: number, end?: number) {
    if (!map || start === undefined || end === undefined) {
      this.hoverRanges = [];
    } else {
      this.hoverRanges = map.spanToHighlightRanges(start, end);
    }
    this.paintKey("ca-hover", this.hoverRanges, 1);
  }

  setActive(map: TextMap | null, start?: number, end?: number) {
    if (!map || start === undefined || end === undefined) {
      this.activeRanges = [];
    } else {
      this.activeRanges = map.spanToHighlightRanges(start, end);
    }
    this.paintKey("ca-active", this.activeRanges, 3);
  }

  private paintKey(key: string, ranges: Range[], priority: number) {
    if (!this.isSupported()) return;
    if (!ranges.length) {
      CSS.highlights.delete(key);
      return;
    }
    const hl = new Highlight(...ranges);
    hl.priority = priority;
    CSS.highlights.set(key, hl);
  }

  paintPersistent() {
    if (!this.isSupported()) return;
    const buckets: Record<string, Range[]> = {
      "ca-score-1": [],
      "ca-score-2": [],
      "ca-score-3": [],
      "ca-score-4": [],
      "ca-score-5": [],
      "ca-pick": [],
    };

    for (const [id, entry] of this.answers) {
      if (!entry.map.root.isConnected) {
        this.answers.delete(id);
        continue;
      }
      for (const ann of entry.annotations) {
        const key =
          ann.kind === "rate" && ann.score ? SCORE_KEYS[ann.score] : "ca-pick";
        const ranges = entry.map.spanToHighlightRanges(ann.start, ann.end);
        for (const r of ranges) buckets[key].push(r);
      }
    }

    for (const [key, ranges] of Object.entries(buckets)) {
      this.paintKey(key, ranges, 2);
    }
  }

  clearAll() {
    this.answers.clear();
    this.hoverRanges = [];
    this.activeRanges = [];
    if (this.isSupported()) {
      for (const key of ALL_KEYS) CSS.highlights.delete(key);
    }
  }

  destroy() {
    this.clearAll();
    this.styleEl?.remove();
    this.styleEl = null;
  }
}
