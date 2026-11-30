import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  SCORE_SCALE,
  type Score,
  type SpanAnnotation,
} from "../core/model";
import {
  applySpan,
  isFullyCoveredByKind,
  overlappingAnnotations,
  segmentTextMap,
  subtractSpan,
  type TextMap,
  type Unit,
} from "../core/segmenter";
import { setPref, usePrefs } from "../core/store";
import type { HighlightManager } from "../core/highlighter";

export interface ReviewSession {
  answer_id: string;
  prompt_id: string;
  prompt: string;
  container: HTMLElement;
  map: TextMap;
  initialOffset?: number;
}

interface TargetSpan {
  start: number;
  end: number;
  text: string;
  unitIndex: number | null;
  isCustom: boolean;
}

interface PopoverPos {
  left: number;
  top: number;
  placement: "above" | "below";
}

function findUnitIndexAt(units: Unit[], offset: number): number {
  let lo = 0;
  let hi = units.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const u = units[mid];
    if (offset < u.start) hi = mid - 1;
    else if (offset > u.end) lo = mid + 1;
    else return mid;
  }
  return -1;
}

function computePopoverPos(
  map: TextMap,
  start: number,
  end: number,
  cardWidth: number,
  cardHeight: number,
): PopoverPos {
  const range = map.spanToRange(start, end);
  const rects = range
    ? [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
    : [];
  const first = rects[0];
  const last = rects[rects.length - 1];
  if (!first || !last) {
    return {
      left: Math.max(12, Math.round((window.innerWidth - cardWidth) / 2)),
      top: 76,
      placement: "below",
    };
  }
  const margin = 10;
  const centerX = first.left + Math.min(first.width, cardWidth) / 2;
  const left = Math.max(
    margin,
    Math.min(
      Math.round(centerX - cardWidth / 2),
      window.innerWidth - cardWidth - margin,
    ),
  );
  const spaceAbove = first.top - 64;
  if (spaceAbove >= cardHeight + 12) {
    return {
      left,
      top: Math.max(64, Math.round(first.top - cardHeight - 10)),
      placement: "above",
    };
  }
  return {
    left,
    top: Math.min(
      window.innerHeight - cardHeight - margin,
      Math.round(last.bottom + 10),
    ),
    placement: "below",
  };
}

export function SegmentOverlay({
  review,
  annotations,
  highlighter,
  onChangeAnnotations,
  onClearAnswer,
  close,
}: {
  review: ReviewSession;
  annotations: SpanAnnotation[];
  highlighter: HighlightManager;
  onChangeAnnotations: (next: SpanAnnotation[], toast?: string) => void;
  onClearAnswer: () => void;
  close: () => void;
}) {
  const mode = usePrefs((s) => s.mode);
  const granularity = usePrefs((s) => s.granularity);

  const units = useMemo(
    () => segmentTextMap(review.map, granularity),
    [review.map, granularity],
  );

  const [target, setTarget] = useState<TargetSpan | null>(() => {
    if (review.initialOffset === undefined || !units.length) return null;
    if (mode === "pick") return null;
    const idx = findUnitIndexAt(units, review.initialOffset);
    if (idx < 0) return null;
    const u = units[idx];
    return {
      start: u.start,
      end: u.end,
      text: u.text,
      unitIndex: idx,
      isCustom: false,
    };
  });

  const [pos, setPos] = useState<PopoverPos>({
    left: 24,
    top: 84,
    placement: "above",
  });

  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const lastDragAtRef = useRef(0);
  const pointerDownRef = useRef(false);

  // Sync active highlight with target
  useEffect(() => {
    if (target) {
      highlighter.setActive(review.map, target.start, target.end);
    } else {
      highlighter.setActive(null);
    }
    return () => highlighter.setActive(null);
  }, [target, review.map, highlighter]);

  // Clear hover highlight on unmount
  useEffect(() => {
    return () => highlighter.setHover(null);
  }, [highlighter]);

  // Reposition floating card on scroll / resize (rAF-throttled)
  useLayoutEffect(() => {
    if (!target) return;
    const cardW = mode === "pick" ? 236 : 336;
    const cardH = mode === "pick" ? 76 : 158;
    let raf = 0;
    const update = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setPos(
          computePopoverPos(review.map, target.start, target.end, cardW, cardH),
        );
      });
    };
    setPos(
      computePopoverPos(review.map, target.start, target.end, cardW, cardH),
    );
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [target, mode, review.map]);

  // rAF-throttled hover preview + single-click + drag-selection listeners
  useEffect(() => {
    const container = review.container;
    let hoverRaf = 0;
    let pendingX = 0;
    let pendingY = 0;
    let lastHoverKey = "";

    const onPointerDown = () => {
      pointerDownRef.current = true;
    };

    const runHover = () => {
      hoverRaf = 0;
      if (pointerDownRef.current) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const offset = review.map.pointToOffset(pendingX, pendingY);
      if (offset === null) {
        if (lastHoverKey) {
          lastHoverKey = "";
          highlighter.setHover(null);
        }
        return;
      }
      const idx = findUnitIndexAt(unitsRef.current, offset);
      if (idx < 0) {
        if (lastHoverKey) {
          lastHoverKey = "";
          highlighter.setHover(null);
        }
        return;
      }
      const u = unitsRef.current[idx];
      const nextKey = `${u.start}:${u.end}`;
      if (nextKey !== lastHoverKey) {
        lastHoverKey = nextKey;
        highlighter.setHover(review.map, u.start, u.end);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pointerDownRef.current) return;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (!hoverRaf) hoverRaf = requestAnimationFrame(runHover);
    };

    const onPointerLeave = () => {
      if (hoverRaf) {
        cancelAnimationFrame(hoverRaf);
        hoverRaf = 0;
      }
      if (lastHoverKey) {
        lastHoverKey = "";
        highlighter.setHover(null);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      pointerDownRef.current = false;
      const el = e.target as HTMLElement | null;
      if (el?.closest("ca-panel,ca-trigger")) return;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

      const range = sel.getRangeAt(0);
      const span = review.map.rangeToSpan(range);
      if (!span) return;
      const text = review.map.sliceText(span.start, span.end);
      if (!text) return;

      lastDragAtRef.current = Date.now();
      lastHoverKey = "";
      highlighter.setHover(null);

      if (modeRef.current === "pick") {
        const cur = annotationsRef.current;
        const overlaps = overlappingAnnotations(cur, span.start, span.end);
        if (!overlaps.length) {
          const next = applySpan(
            cur,
            span.start,
            span.end,
            { kind: "pick" },
            review.map,
            review.answer_id,
          );
          sel.removeAllRanges();
          setTarget(null);
          onChangeAnnotations(next, "已选中片段并自动写入输入框");
        } else if (isFullyCoveredByKind(cur, span.start, span.end, "pick")) {
          const next = subtractSpan(
            cur,
            span.start,
            span.end,
            review.map,
            review.answer_id,
          );
          sel.removeAllRanges();
          setTarget(null);
          onChangeAnnotations(next, "已取消该部分选中");
        } else {
          setTarget({
            start: span.start,
            end: span.end,
            text,
            unitIndex: null,
            isCustom: true,
          });
        }
      } else {
        setTarget({
          start: span.start,
          end: span.end,
          text,
          unitIndex: null,
          isCustom: true,
        });
      }
    };

    const onClick = (e: MouseEvent) => {
      if (Date.now() - lastDragAtRef.current < 240) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("ca-panel,ca-trigger,button,a,input,textarea")) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;

      const offset = review.map.pointToOffset(e.clientX, e.clientY);
      if (offset === null) return;

      const idx = findUnitIndexAt(unitsRef.current, offset);
      if (idx < 0) return;
      const u = unitsRef.current[idx];

      // Prevent inline editable Canvas cards (e.g. ChatGPT "Ask for changes") from stealing focus on click
      if (el?.closest('[contenteditable="true"]')) {
        e.preventDefault();
        e.stopPropagation();
        (el.closest('[contenteditable="true"]') as HTMLElement | null)?.blur();
      }

      if (modeRef.current === "pick") {
        const cur = annotationsRef.current;
        if (isFullyCoveredByKind(cur, u.start, u.end, "pick")) {
          const next = subtractSpan(
            cur,
            u.start,
            u.end,
            review.map,
            review.answer_id,
          );
          setTarget(null);
          onChangeAnnotations(next, "已取消选中并更新输入框");
        } else {
          const next = applySpan(
            cur,
            u.start,
            u.end,
            { kind: "pick" },
            review.map,
            review.answer_id,
          );
          setTarget(null);
          onChangeAnnotations(next, "已选中并写入输入框（附认可说明）");
        }
      } else {
        setTarget({
          start: u.start,
          end: u.end,
          text: u.text,
          unitIndex: idx,
          isCustom: false,
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Escape") {
        if (target) {
          setTarget(null);
          window.getSelection()?.removeAllRanges();
        } else {
          close();
        }
        return;
      }
      if (!target || modeRef.current !== "rate") return;
      if (e.key >= "1" && e.key <= "5") {
        e.preventDefault();
        handleRate(Number(e.key) as Score);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleRemoveTarget();
      } else if (
        e.key === "ArrowLeft" &&
        target.unitIndex !== null &&
        target.unitIndex > 0
      ) {
        e.preventDefault();
        jumpUnit(target.unitIndex - 1);
      } else if (
        e.key === "ArrowRight" &&
        target.unitIndex !== null &&
        target.unitIndex < unitsRef.current.length - 1
      ) {
        e.preventDefault();
        jumpUnit(target.unitIndex + 1);
      }
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave);
    container.addEventListener("click", onClick);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      container.removeEventListener("click", onClick);
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [review, target, highlighter, close, onChangeAnnotations]);

  function jumpUnit(idx: number) {
    const u = units[idx];
    if (!u) return;
    window.getSelection()?.removeAllRanges();
    setTarget({
      start: u.start,
      end: u.end,
      text: u.text,
      unitIndex: idx,
      isCustom: false,
    });
    const range = review.map.spanToRange(u.start, u.end);
    const node = range?.startContainer;
    (node instanceof Element ? node : node?.parentElement)?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }

  function handleRate(score: Score) {
    if (!target) return;
    const overlaps = overlappingAnnotations(
      annotations,
      target.start,
      target.end,
    );
    const exactSame =
      overlaps.length === 1 &&
      overlaps[0].kind === "rate" &&
      overlaps[0].score === score &&
      overlaps[0].start <= target.start &&
      overlaps[0].end >= target.end;

    const next = exactSame
      ? subtractSpan(
          annotations,
          target.start,
          target.end,
          review.map,
          review.answer_id,
        )
      : applySpan(
          annotations,
          target.start,
          target.end,
          { kind: "rate", score },
          review.map,
          review.answer_id,
        );

    window.getSelection()?.removeAllRanges();
    setTarget(null);
    onChangeAnnotations(
      next,
      exactSame
        ? "已恢复为正常（未评分）"
        : `已标记 ${score}/5 分并自动写入输入框`,
    );
  }

  function handleDirectPick() {
    if (!target) return;
    const next = applySpan(
      annotations,
      target.start,
      target.end,
      { kind: "pick" },
      review.map,
      review.answer_id,
    );
    window.getSelection()?.removeAllRanges();
    setTarget(null);
    onChangeAnnotations(next, "已选中片段并写入输入框");
  }

  function handleRemoveTarget() {
    if (!target) return;
    const next = subtractSpan(
      annotations,
      target.start,
      target.end,
      review.map,
      review.answer_id,
    );
    window.getSelection()?.removeAllRanges();
    setTarget(null);
    onChangeAnnotations(next, "已取消此部分标记");
  }

  const targetOverlaps = target
    ? overlappingAnnotations(annotations, target.start, target.end)
    : [];
  const activeScore: Score | null =
    target &&
    targetOverlaps.length === 1 &&
    targetOverlaps[0].kind === "rate" &&
    targetOverlaps[0].start <= target.start &&
    targetOverlaps[0].end >= target.end
      ? (targetOverlaps[0].score ?? null)
      : null;

  const snippetPreview = target
    ? target.text.length > 26
      ? target.text.slice(0, 26) + "…"
      : target.text
    : "";

  return (
    <>
      <aside
        className="ca-bar"
        aria-label="句读Dou 拆解工具栏"
        onMouseDown={(e) => e.preventDefault()}
      >
        <span className="ca-bar-brand">
          <span className="ca-dot" />
          句读Dou · ReplyAnchor
        </span>

        <div className="ca-seg" role="group" aria-label="交互模式">
          <button
            type="button"
            className={mode === "rate" ? "is-active" : ""}
            onClick={() => {
              setTarget(null);
              setPref("mode", "rate");
            }}
            title="点击分句或划词进行 1–5 分评分与持久填色"
          >
            评分批注
          </button>
          <button
            type="button"
            className={mode === "pick" ? "is-active" : ""}
            onClick={() => {
              setTarget(null);
              setPref("mode", "pick");
            }}
            title="免评分：点哪句直接多选填色并带入下一轮"
          >
            直选带入
          </button>
        </div>

        <div className="ca-seg" role="group" aria-label="拆解粒度">
          <button
            type="button"
            className={granularity === "clause" ? "is-active" : ""}
            onClick={() => {
              setTarget(null);
              setPref("granularity", "clause");
            }}
          >
            按分句
          </button>
          <button
            type="button"
            className={granularity === "sentence" ? "is-active" : ""}
            onClick={() => {
              setTarget(null);
              setPref("granularity", "sentence");
            }}
          >
            按整句
          </button>
        </div>

        <span className="ca-count">
          已标 <b>{annotations.length}</b>
        </span>

        {annotations.length > 0 && (
          <button
            type="button"
            className="ca-ghost"
            onClick={() => {
              setTarget(null);
              onClearAnswer();
            }}
          >
            清空
          </button>
        )}

        <button type="button" className="ca-done" onClick={close}>
          完成
        </button>
      </aside>

      {target && mode === "rate" && (
        <section
          className="ca-popover"
          aria-label="逐句偏好评分"
          style={{ left: pos.left, top: pos.top }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <header className="ca-pop-head">
            {target.unitIndex !== null ? (
              <div className="ca-nav">
                <button
                  type="button"
                  aria-label="上一句"
                  disabled={target.unitIndex <= 0}
                  onClick={() => jumpUnit(target.unitIndex! - 1)}
                >
                  ‹
                </button>
                <span className="ca-pop-title">
                  第 {target.unitIndex + 1} / {units.length} 段
                </span>
                <button
                  type="button"
                  aria-label="下一句"
                  disabled={target.unitIndex >= units.length - 1}
                  onClick={() => jumpUnit(target.unitIndex! + 1)}
                >
                  ›
                </button>
              </div>
            ) : (
              <span className="ca-pop-custom" title={target.text}>
                自选片段 · “{snippetPreview}”
              </span>
            )}
            <button
              type="button"
              className="ca-x"
              aria-label="关闭弹窗"
              onClick={() => {
                setTarget(null);
                window.getSelection()?.removeAllRanges();
              }}
            >
              ×
            </button>
          </header>

          <div className="ca-poles">
            <span className="ca-pole-neg">✕ 错 · 完全不符合</span>
            <span className="ca-pole-pos">✓ 对 · 完全符合/喜欢</span>
          </div>

          <div className="ca-scores">
            {SCORE_SCALE.map((s) => (
              <button
                key={s.score}
                type="button"
                className={`ca-score-btn ca-s${s.score}`}
                aria-pressed={activeScore === s.score}
                title={`${s.score}分：${s.label}`}
                onClick={() => handleRate(s.score)}
              >
                <span className="ca-score-num">{s.score}</span>
                <span className="ca-score-lbl">{s.short}</span>
              </button>
            ))}
          </div>

          <footer className="ca-pop-foot">
            {targetOverlaps.length > 0 ? (
              <button
                type="button"
                className="ca-carve-btn"
                onClick={handleRemoveTarget}
              >
                ✂ {target.isCustom ? "取消此部分标记" : "清除标记（恢复正常）"}
              </button>
            ) : (
              <span className="ca-hint">
                点击即填色并写入输入框 · 拖选可对单个词打分或取消部分
              </span>
            )}
          </footer>
        </section>
      )}

      {target && mode === "pick" && (
        <section
          className="ca-pick-pop"
          aria-label="片段选区操作"
          style={{ left: pos.left, top: pos.top }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            className="ca-pick-add"
            onClick={handleDirectPick}
          >
            ✓ 选中此段
          </button>
          <button
            type="button"
            className="ca-carve-btn"
            onClick={handleRemoveTarget}
          >
            ✂ 取消此部分
          </button>
          <button
            type="button"
            className="ca-x"
            aria-label="取消"
            onClick={() => {
              setTarget(null);
              window.getSelection()?.removeAllRanges();
            }}
          >
            ×
          </button>
        </section>
      )}
    </>
  );
}
