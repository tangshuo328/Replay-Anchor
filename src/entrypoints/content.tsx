import { createRoot } from "react-dom/client";
import { PLATFORMS } from "../adapters/platforms";
import { HighlightManager } from "../core/highlighter";
import {
  digest,
  request,
  type AnnotationRecord,
  type SpanAnnotation,
} from "../core/model";
import { buildPromptBlock } from "../core/promptBuilder";
import {
  applySpan,
  isFullyCoveredByKind,
  segmentTextMap,
  subtractSpan,
  TextMap,
} from "../core/segmenter";
import { observePrefs, usePrefs } from "../core/store";
import {
  SegmentOverlay,
  type ReviewSession,
} from "../components/SegmentOverlay";
import styles from "../style.css?inline";

const ALL_ADAPTERS = PLATFORMS.map((p) => p.adapter);

const USER_OR_FORM_SELECTOR = [
  '[data-message-author-role="user"]',
  '[data-turn="user"]',
  '[data-testid="user-message"]',
  '[data-role="user"]',
  "user-query",
  "form",
].join(",");

export default defineContentScript({
  matches: [
    "https://chatgpt.com/*",
    "https://chat.openai.com/*",
    "https://claude.ai/*",
    "https://chat.deepseek.com/*",
    "https://gemini.google.com/*",
    "https://kimi.moonshot.cn/*",
    "https://kimi.com/*",
    "https://www.kimi.com/*",
    "https://www.doubao.com/*",
    "https://doubao.com/*",
    "https://chat.qwen.ai/*",
    "https://tongyi.aliyun.com/*",
    "https://qianwen.aliyun.com/*",
    "https://grok.com/*",
    "https://www.perplexity.ai/*",
    "https://perplexity.ai/*",
    "https://yuanbao.tencent.com/*",
  ],
  async main(ctx) {
    const adapter = ALL_ADAPTERS.find((a) => a.match(location.href));
    if (!adapter) return;

    const stopPrefs = await observePrefs();
    const highlighter = new HighlightManager();

    let enabled = true;
    let review: ReviewSession | null = null;
    let revision = 0;
    let scanTimer = 0;
    let toastTimer = 0;
    let picking = false;
    let notice = "";
    let toast = "";
    let manualTarget: HTMLElement | null = null;

    const answerCache = new Map<
      string,
      {
        container: HTMLElement;
        map: TextMap;
        prompt_id: string;
        prompt: string;
        annotations: SpanAnnotation[];
      }
    >();
    const containerToAnswerId = new WeakMap<HTMLElement, string>();
    const restoredContainers = new WeakSet<HTMLElement>();
    const activeSyncOrder: string[] = [];

    const triggers = new Map<
      HTMLElement,
      { host: HTMLElement; button: HTMLButtonElement; remove(): void }
    >();

    const key = "enabled_" + adapter.name;

    const ui = await createShadowRootUi(ctx, {
      name: "ca-panel",
      css: styles,
      position: "inline",
      onMount(container) {
        return createRoot(container);
      },
      onRemove: (r) => r?.unmount(),
    });
    ui.mount();

    function showToast(msg: string) {
      if (!msg) return;
      toast = msg;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast = "";
        render();
      }, 2200);
      render();
    }

    function updateTriggerBadge(container: HTMLElement, count: number) {
      const t = triggers.get(container);
      if (!t) return;
      const isOpen = review?.container === container;
      t.button.textContent = isOpen
        ? "✦ 拆解中"
        : count > 0
          ? `✦ 拆解 · ${count}`
          : "✦ 拆解";
      t.button.style.background = isOpen
        ? "#14171f"
        : count > 0
          ? "#eef2ff"
          : "#f8fafc";
      t.button.style.color = isOpen
        ? "#f8fafc"
        : count > 0
          ? "#2f49c9"
          : "#1e293b";
      t.button.style.borderColor = isOpen
        ? "#14171f"
        : count > 0
          ? "#c7d2fe"
          : "#dbe2ea";
    }

    function syncAllPendingToInput(anchorContainer?: HTMLElement | null): boolean {
      const merged: SpanAnnotation[] = [];
      for (const ansId of activeSyncOrder) {
        const entry = answerCache.get(ansId);
        if (entry && entry.annotations.length) {
          merged.push(...entry.annotations);
        }
      }
      const block = buildPromptBlock(merged);
      return adapter!.syncManagedPrompt(block, anchorContainer ?? review?.container);
    }

    function markSentAndFlushQueue() {
      if (!activeSyncOrder.length) return;
      activeSyncOrder.length = 0;
      adapter!.resetSyncCache();
    }

    /**
     * Resolves the FULL assistant turn container for any clicked element —
     * climbing past tiny .markdown/<p>/card blocks so headings, bullet lists,
     * image grids, storyboards, and split paragraphs are ALL included together!
     */
    function resolveFullAnswerContainer(
      target: HTMLElement,
    ): { container: HTMLElement; known: boolean } | null {
      if (adapter!.isUserContainer(target)) return null;
      if (adapter!.isComposerElement(target)) return null;
      if (target.closest("nav,aside,ca-panel,ca-trigger")) return null;

      const editor = adapter!.findEditor();
      const containsForbidden = (el: HTMLElement) =>
        !!el.querySelector(USER_OR_FORM_SELECTOR) ||
        (!!editor && el.contains(editor));

      const known = adapter!
        .getMessageContainers()
        .find((el) => el.contains(target));

      if (known) {
        // Climb to the outermost turn wrapper if `known` was an inner sub-block
        const outerTurn = known.closest<HTMLElement>(
          'article[data-testid^="conversation-turn-"],section[data-testid^="conversation-turn-"],[data-testid^="conversation-turn-"],[data-turn="assistant"],model-response',
        );
        if (outerTurn && !containsForbidden(outerTurn)) {
          return { container: outerTurn, known: true };
        }
        // Keep climbing past inner markdown / editable Canvas cards to include the WHOLE response!
        let cur: HTMLElement | null = known.parentElement;
        let best: HTMLElement = known;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (cur.matches("form,nav,aside") || containsForbidden(cur)) {
            break;
          }
          best = cur;
          if (cur.matches('article,section[data-testid*="turn"],[data-testid*="turn"],main')) {
            break;
          }
          cur = cur.parentElement;
        }
        return { container: best, known: best === known };
      }

      // Fallback climb for rich visual articles / Canvas / editable cards / custom layouts
      let best: HTMLElement = target;
      let cur: HTMLElement | null = target.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        if (cur.matches("form,nav,aside") || containsForbidden(cur)) {
          break;
        }
        best = cur;
        if (
          cur.matches(
            'article,section[data-testid*="turn"],[data-testid*="turn"],[data-turn="assistant"],model-response,.ds-message',
          )
        ) {
          break;
        }
        if (cur.tagName === "MAIN") break;
        cur = cur.parentElement;
      }

      if (!best.textContent?.trim()) return null;
      return { container: best, known: false };
    }

    async function computeAnswerIdentity(
      container: HTMLElement,
      map: TextMap,
    ) {
      const prompt = adapter!.getLastUserPrompt(container);
      const prompt_id = await digest(adapter!.promptKey(container));
      const fullSample = map.sliceText(0, Math.min(map.length, 4000));
      const answer_id = await digest(
        JSON.stringify([
          prompt_id,
          container.getAttribute("data-message-id") ?? "",
          fullSample.slice(0, 600),
          map.length,
        ]),
      );
      return { prompt, prompt_id, answer_id };
    }

    function updateAnswerAnnotations(
      answerId: string,
      next: SpanAnnotation[],
      toastMsg?: string,
    ) {
      const entry = answerCache.get(answerId);
      if (!entry) return;
      entry.annotations = next;

      highlighter.setAnswerAnnotations(answerId, entry.map, next);
      updateTriggerBadge(entry.container, next.length);

      const idx = activeSyncOrder.indexOf(answerId);
      if (next.length > 0) {
        if (idx < 0) activeSyncOrder.push(answerId);
      } else if (idx >= 0) {
        activeSyncOrder.splice(idx, 1);
      }

      const synced = syncAllPendingToInput(entry.container);
      if (!synced && next.length > 0) {
        showToast("已填色保存（当前页未检测到可编辑输入框）");
      } else if (toastMsg) {
        showToast(toastMsg);
      }

      const records: AnnotationRecord[] = next.map((a) => ({
        ...a,
        prompt_id: entry.prompt_id,
        answer_id: answerId,
        prompt: entry.prompt,
        domain: location.hostname,
      }));
      request({
        type: "save-annotations",
        answer_id: answerId,
        prompt_id: entry.prompt_id,
        records,
      }).catch(() => {});

      render();
    }

    function clearAnswer(answerId: string) {
      updateAnswerAnnotations(answerId, [], "已清空本条回答的所有标记");
    }

    function render() {
      const activeEntry = review ? answerCache.get(review.answer_id) : null;
      ui.mounted?.render(
        enabled ? (
          <>
            {picking && (
              <aside className="ca-pick-banner" role="status">
                <span>{notice || "请点击任意一段 AI 回答，立即全文拆解"}</span>
                <button type="button" onClick={close}>
                  取消
                </button>
              </aside>
            )}
            {review && activeEntry && (
              <SegmentOverlay
                key={revision}
                review={review}
                annotations={activeEntry.annotations}
                highlighter={highlighter}
                onChangeAnnotations={(next, msg) =>
                  updateAnswerAnnotations(review!.answer_id, next, msg)
                }
                onClearAnswer={() => clearAnswer(review!.answer_id)}
                close={close}
              />
            )}
            {toast && (
              <div className="ca-toast" role="status" aria-live="polite">
                {toast}
              </div>
            )}
          </>
        ) : null,
      );
    }

    function close() {
      const prevContainer = review?.container ?? null;
      const prevId = review?.answer_id ?? null;
      revision++;
      review = null;
      manualTarget = null;
      picking = false;
      notice = "";
      highlighter.setHover(null);
      highlighter.setActive(null);
      if (prevContainer && prevId) {
        updateTriggerBadge(
          prevContainer,
          answerCache.get(prevId)?.annotations.length ?? 0,
        );
      }
      render();
    }

    async function open(
      container: HTMLElement,
      manual = false,
      clickPoint?: { x: number; y: number },
    ) {
      const prevContainer = review?.container ?? null;
      const prevId = review?.answer_id ?? null;
      revision++;
      review = null;
      picking = false;
      notice = "";
      if (prevContainer && prevId) {
        updateTriggerBadge(
          prevContainer,
          answerCache.get(prevId)?.annotations.length ?? 0,
        );
      }

      const ticket = revision;
      const map = new TextMap(container);
      if (map.length === 0) {
        throw Error("这条回答暂时没有可拆解的文字。");
      }

      const { prompt, prompt_id, answer_id } = await computeAnswerIdentity(
        container,
        map,
      );

      let annotations: SpanAnnotation[] =
        answerCache.get(answer_id)?.annotations ?? [];
      if (!answerCache.has(answer_id)) {
        try {
          const saved = await request<AnnotationRecord[]>({
            type: "load-annotations",
            answer_id,
          });
          if (Array.isArray(saved) && saved.length) {
            annotations = saved.filter(
              (a) => a.start >= 0 && a.end <= map.length && a.end > a.start,
            );
          }
        } catch {
          // Ignore DB errors
        }
      }

      if (ticket !== revision || !container.isConnected || !enabled) return;

      answerCache.set(answer_id, {
        container,
        map,
        prompt_id,
        prompt,
        annotations,
      });
      containerToAnswerId.set(container, answer_id);
      restoredContainers.add(container);

      highlighter.setAnswerAnnotations(answer_id, map, annotations);

      const initialOffset = clickPoint
        ? (map.pointToOffset(clickPoint.x, clickPoint.y) ?? undefined)
        : undefined;

      manualTarget = manual ? container : null;
      review = {
        answer_id,
        prompt_id,
        prompt,
        container,
        map,
        initialOffset,
      };
      updateTriggerBadge(container, annotations.length);

      // In direct-pick mode, immediately toggle the clicked clause on cross-turn / pick click
      if (initialOffset !== undefined && usePrefs.getState().mode === "pick") {
        const units = segmentTextMap(map, usePrefs.getState().granularity);
        const u = units.find(
          (item) => initialOffset >= item.start && initialOffset <= item.end,
        );
        if (u) {
          const next = isFullyCoveredByKind(annotations, u.start, u.end, "pick")
            ? subtractSpan(annotations, u.start, u.end, map, answer_id)
            : applySpan(annotations, u.start, u.end, { kind: "pick" }, map, answer_id);
          updateAnswerAnnotations(answer_id, next, "已选中并写入输入框（附认可说明）");
          return;
        }
      }

      render();
    }

    async function restoreSavedHighlights(containers: HTMLElement[]) {
      const pending: Array<{
        container: HTMLElement;
        map: TextMap;
        prompt: string;
        prompt_id: string;
        answer_id: string;
      }> = [];

      for (const el of containers) {
        if (restoredContainers.has(el)) continue;
        restoredContainers.add(el);
        const map = new TextMap(el);
        if (!map.length) continue;
        const idInfo = await computeAnswerIdentity(el, map);
        pending.push({ container: el, map, ...idInfo });
      }

      if (!pending.length) return;
      try {
        const batch = await request<Record<string, AnnotationRecord[]>>({
          type: "load-annotations-batch",
          answer_ids: pending.map((p) => p.answer_id),
        });
        for (const p of pending) {
          if (!p.container.isConnected) continue;
          const saved = (batch?.[p.answer_id] ?? []).filter(
            (a) => a.start >= 0 && a.end <= p.map.length && a.end > a.start,
          );
          if (saved.length) {
            answerCache.set(p.answer_id, {
              container: p.container,
              map: p.map,
              prompt_id: p.prompt_id,
              prompt: p.prompt,
              annotations: saved,
            });
            containerToAnswerId.set(p.container, p.answer_id);
            highlighter.setAnswerAnnotations(p.answer_id, p.map, saved);
            updateTriggerBadge(p.container, saved.length);
          }
        }
      } catch {
        // Non-fatal
      }
    }

    function scan() {
      const completed = new Set(
        enabled
          ? adapter!
              .getMessageContainers()
              .filter((el) => !adapter!.isStreaming(el))
          : [],
      );

      for (const [el, t] of triggers) {
        if (!completed.has(el) || !t.host.isConnected) {
          t.remove();
          triggers.delete(el);
        }
      }

      if (
        review &&
        (!review.container.isConnected ||
          (completed.size > 0 &&
            adapter!.isStreaming(review.container) &&
            review.container !== manualTarget))
      ) {
        close();
      }

      const newlyCompleted: HTMLElement[] = [];
      for (const el of completed) {
        if (!restoredContainers.has(el)) newlyCompleted.push(el);
        if (triggers.has(el)) continue;

        const host = document.createElement("ca-trigger");
        host.style.display = "inline-flex";
        host.style.alignItems = "center";
        const shadow = host.attachShadow({ mode: "open" });
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "✦ 拆解";
        b.title = "使用句读Dou (ReplyAnchor) 拆解并批注此回答";
        b.style.cssText =
          'font:500 12px/1.4 "PingFang SC",Inter,system-ui,-apple-system,"Microsoft YaHei",sans-serif;color:#1e293b;background:#f8fafc;border:1px solid #dbe2ea;border-radius:999px;padding:3px 11px;cursor:pointer;transition:all .15s ease;margin-left:4px;';
        b.onclick = (ev) => {
          ev.stopPropagation();
          if (review?.container === el) {
            close();
            return;
          }
          const resolved = resolveFullAnswerContainer(el);
          const targetEl = resolved?.container ?? el;
          open(targetEl, resolved ? !resolved.known : false).catch((e) => {
            showToast(String(e instanceof Error ? e.message : e));
          });
        };
        shadow.append(b);
        adapter!.getToolbar(el).append(host);
        triggers.set(el, { host, button: b, remove: () => host.remove() });

        const cachedId = containerToAnswerId.get(el);
        if (cachedId) {
          updateTriggerBadge(
            el,
            answerCache.get(cachedId)?.annotations.length ?? 0,
          );
        }
      }

      if (newlyCompleted.length) {
        restoreSavedHighlights(newlyCompleted);
      }
    }

    function schedule() {
      if (!scanTimer) {
        scanTimer = window.setTimeout(() => {
          scanTimer = 0;
          scan();
        }, 900);
      }
    }

    // Lightweight observer: childList only (zero attribute-flip churn, zero innerText reflow!)
    const observer = new MutationObserver(() => {
      if (activeSyncOrder.length) {
        const fastText = adapter!.getEditorTextFast();
        if (!fastText.trim()) markSentAndFlushQueue();
      }
      schedule();
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
    });

    ctx.addEventListener(
      document,
      "keydown",
      (e: KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          const editor = adapter!.findEditor();
          if (
            editor &&
            (editor === e.target || editor.contains(e.target as Node))
          ) {
            window.setTimeout(() => {
              if (!adapter!.getEditorTextFast().trim()) markSentAndFlushQueue();
            }, 350);
          }
        }
      },
      { capture: true },
    );

    ctx.addEventListener(
      document,
      "click",
      (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            '[data-testid="send-button"],button[type="submit"],button[aria-label*="Send" i],button[aria-label*="发送"]',
          )
        ) {
          window.setTimeout(() => {
            if (!adapter!.getEditorTextFast().trim()) markSentAndFlushQueue();
          }, 350);
        }
      },
      { capture: true },
    );

    const change = (
      diff: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && diff[key]) {
        enabled = diff[key].newValue !== false;
        if (!enabled) {
          close();
          highlighter.clearAll();
        }
        scan();
      }
    };
    chrome.storage.onChanged.addListener(change);
    enabled = (await chrome.storage.local.get(key))[key] !== false;

    function onMessage(
      message: { type?: string },
      _sender: chrome.runtime.MessageSender,
      reply: (value: unknown) => void,
    ) {
      if (message.type === "pick-answer") {
        if (!enabled) {
          reply({ error: "请先开启当前平台的开关。" });
          return;
        }
        close();
        picking = true;
        render();
        reply({ ok: true });
      } else if (message.type === "clear-active-sync") {
        for (const ansId of [...activeSyncOrder]) {
          clearAnswer(ansId);
        }
        adapter!.syncManagedPrompt("");
        reply({ ok: true });
      }
    }
    chrome.runtime.onMessage.addListener(onMessage);

    ctx.addEventListener(document, "keydown", (e: KeyboardEvent) => {
      if (picking && e.key === "Escape") close();
    });

    // Unified click handler for BOTH `picking` mode AND cross-section seamless clicking while active!
    ctx.addEventListener(
      document,
      "click",
      (event: MouseEvent) => {
        if (!(event.target instanceof HTMLElement)) return;
        const target = event.target;

        // Ignore clicks on our own UI, buttons, links, inputs, nav, and the bottom chat composer
        // (IMPORTANT: do NOT ignore [contenteditable="true"] cards inside AI answers!)
        if (
          adapter!.isComposerElement(target) ||
          target.closest(
            "ca-panel,ca-trigger,button,a,input,textarea,form,nav,aside",
          )
        ) {
          return;
        }

        // Case 1: Popup "点选回答并全文拆解" mode
        if (picking) {
          const resolved = resolveFullAnswerContainer(target);
          if (!resolved) {
            notice = "请点击 AI 回答中的任意文字区域。";
            render();
            return;
          }
          if (resolved.known && adapter!.isStreaming(resolved.container)) {
            notice = "这条回答还在生成中，结束后再点击一次。";
            render();
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          open(resolved.container, !resolved.known, {
            x: event.clientX,
            y: event.clientY,
          }).catch((e) => {
            picking = true;
            notice = String(e instanceof Error ? e.message : e);
            render();
          });
          return;
        }

        // Case 2: Already in disassembly mode, user clicked a paragraph in ANOTHER section/turn!
        // Seamlessly switch to that section AND select the clicked clause in one click!
        if (review && !review.container.contains(target)) {
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed) return;
          const resolved = resolveFullAnswerContainer(target);
          if (!resolved) return;
          if (resolved.known && adapter!.isStreaming(resolved.container)) return;
          event.preventDefault();
          event.stopPropagation();
          open(resolved.container, !resolved.known, {
            x: event.clientX,
            y: event.clientY,
          }).catch(() => {});
        }
      },
      { capture: true },
    );

    render();
    scan();

    ctx.onInvalidated(() => {
      revision++;
      clearTimeout(scanTimer);
      clearTimeout(toastTimer);
      observer.disconnect();
      stopPrefs();
      highlighter.destroy();
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.storage.onChanged.removeListener(change);
      for (const t of triggers.values()) t.remove();
      ui.remove();
    });
  },
});
