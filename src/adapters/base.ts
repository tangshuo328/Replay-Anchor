import { upsertManagedPrompt } from "../core/promptBuilder";

export interface SiteAdapter {
  name: string;
  hosts: string[];
  match(url: string): boolean;
  getMessageContainers(): HTMLElement[];
  isUserContainer(el: HTMLElement): boolean;
  isComposerElement(el: Node | null): boolean;
  isStreaming(container: HTMLElement): boolean;
  getLastUserPrompt(container: HTMLElement): string;
  findEditor(): HTMLElement | null;
  getEditorTextFast(el?: HTMLElement | null): string;
  syncManagedPrompt(
    block: string,
    anchorContainer?: HTMLElement | null,
  ): boolean;
  resetSyncCache(): void;
  getToolbar(container: HTMLElement): HTMLElement;
  promptKey(container: HTMLElement): string;
}

type Selectors = {
  hosts: string[];
  name: string;
  answer: string;
  user: string;
  /** Ordered from highest priority to lowest priority (evaluated sequentially, NOT DOM order!) */
  editors: string[];
  stop: string;
  turn: string;
};

const MESSAGE_ANCESTOR_SELECTOR = [
  'article[data-testid^="conversation-turn-"]',
  'section[data-testid^="conversation-turn-"]',
  '[data-testid^="conversation-turn-"]',
  "[data-message-author-role]",
  "[data-message-id]",
  '[data-turn="assistant"]',
  '[data-turn="user"]',
  ".font-claude-response",
  ".ds-message",
  "model-response",
].join(",");

function isInsideMessage(el: HTMLElement): boolean {
  return !!el.closest(MESSAGE_ANCESTOR_SELECTOR);
}

function isVisibleEditable(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.closest("ca-panel,ca-trigger")) return false;
  if (
    el.matches(
      ':disabled,[readonly],[contenteditable="false"],[aria-hidden="true"]',
    )
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 14) return false;
  const style = getComputedStyle(el);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.opacity === "0"
  ) {
    return false;
  }
  return true;
}

function readEditorText(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el.value.replace(/\r\n/g, "\n");
  }
  const blocks = [...el.children].filter((c) =>
    c.matches("p,div,li,pre,blockquote,h1,h2,h3,h4,h5,h6"),
  );
  let raw: string;
  if (blocks.length > 0 && blocks.length === el.children.length) {
    raw = blocks
      .map((b) => (b.textContent ?? "").replace(/\u200B/g, ""))
      .join("\n");
  } else {
    raw = (el.innerText ?? el.textContent ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/\u200B/g, "");
  }
  return raw.trim() ? raw.replace(/\n{3,}/g, "\n\n") : "";
}

function readEditorTextFast(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el.value;
  }
  return (el.textContent ?? "").replace(/\u200B/g, "");
}

function captureAllScrollPositions(
  editor: HTMLElement,
  anchorContainer?: HTMLElement | null,
) {
  const snapshots: Array<{ el: Element; top: number; left: number }> = [];
  const seen = new Set<Element>();

  const add = (el: Element | null) => {
    if (!el || seen.has(el)) return;
    seen.add(el);
    snapshots.push({ el, top: el.scrollTop, left: el.scrollLeft });
  };

  add(document.scrollingElement);
  add(document.documentElement);
  add(document.body);

  for (const startEl of [anchorContainer, editor]) {
    let cur: Element | null = startEl ?? null;
    while (cur) {
      if (cur.scrollHeight > cur.clientHeight + 2 || cur.scrollTop > 0) {
        add(cur);
      }
      cur = cur.parentElement;
    }
  }

  const scrollers = document.querySelectorAll(
    'main, [data-scroll-root], [class*="overflow"], [class*="scroll"]',
  );
  for (const sc of scrollers) {
    if (sc.scrollTop > 0 || sc.scrollHeight > sc.clientHeight + 10) {
      add(sc);
    }
  }

  return () => {
    for (const s of snapshots) {
      if (s.el.scrollTop !== s.top) s.el.scrollTop = s.top;
      if (s.el.scrollLeft !== s.left) s.el.scrollLeft = s.left;
    }
  };
}

let cancelPendingScrollLock: (() => void) | null = null;

function writeEditorText(
  el: HTMLElement,
  nextText: string,
  anchorContainer?: HTMLElement | null,
): boolean {
  cancelPendingScrollLock?.();
  const wasEditorFocused =
    document.activeElement === el || el.contains(document.activeElement);
  const restoreScroll = captureAllScrollPositions(el, anchorContainer);

  const lockScroll = () => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const cleanup = () => {
      cancelled = true;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      window.removeEventListener("wheel", cleanup);
      window.removeEventListener("touchstart", cleanup);
      window.removeEventListener("pointerdown", cleanup);
      if (cancelPendingScrollLock === cleanup) cancelPendingScrollLock = null;
    };
    cancelPendingScrollLock = cleanup;
    window.addEventListener("wheel", cleanup, { passive: true, once: true });
    window.addEventListener("touchstart", cleanup, { passive: true, once: true });
    window.addEventListener("pointerdown", cleanup, {
      passive: true,
      once: true,
    });

    restoreScroll();
    raf1 = requestAnimationFrame(() => {
      if (cancelled) return;
      restoreScroll();
      raf2 = requestAnimationFrame(() => {
        if (!cancelled) restoreScroll();
        cleanup();
      });
    });
  };

  // 1. Native <textarea>
  if (el instanceof HTMLTextAreaElement) {
    const previous = el.value;
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(el, nextText);
    (
      el as HTMLTextAreaElement & {
        _valueTracker?: { setValue(v: string): void };
      }
    )._valueTracker?.setValue(previous);
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    lockScroll();
    return true;
  }

  // 2. ContentEditable / ProseMirror / Quill
  el.focus({ preventScroll: true });
  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  let applied = false;
  const verifyWritten = () => {
    const now = readEditorText(el).trim();
    if (!nextText.trim()) return now.length === 0;
    const probe = nextText.trim().slice(0, 18);
    return now.includes(probe);
  };

  // Strategy A: Native ClipboardEvent("paste") (ProseMirror / Quill first-class handler)
  if (nextText) {
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", nextText);
      const pasteEvt = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      el.dispatchEvent(pasteEvt);
      if (pasteEvt.defaultPrevented && verifyWritten()) {
        applied = true;
      }
    } catch {
      applied = false;
    }
  }

  // Strategy B: execCommand("insertText" / "delete")
  if (!applied) {
    try {
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(el);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      if (!nextText) {
        document.execCommand("delete", false);
      } else {
        document.execCommand("insertText", false, nextText);
      }
      if (verifyWritten()) applied = true;
    } catch {
      applied = false;
    }
  }

  // Strategy C: Direct <p> construction + InputEvent fallback
  if (!applied) {
    el.replaceChildren();
    if (nextText) {
      for (const line of nextText.split("\n")) {
        const p = document.createElement("p");
        if (line) p.textContent = line;
        else p.appendChild(document.createElement("br"));
        el.appendChild(p);
      }
    } else {
      const p = document.createElement("p");
      p.appendChild(document.createElement("br"));
      el.appendChild(p);
    }
    el.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        composed: true,
        inputType: nextText ? "insertReplacementText" : "deleteContentBackward",
        data: nextText || null,
      }),
    );
    applied = verifyWritten();
  }

  if (!wasEditorFocused) {
    selection?.removeAllRanges();
    el.blur();
  } else if (selection) {
    const endRange = document.createRange();
    endRange.selectNodeContents(el);
    endRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(endRange);
  }

  lockScroll();
  return applied;
}

export function createAdapter(s: Selectors): SiteAdapter {
  let lastSyncedBlock = "";

  const answers = () =>
    [...document.querySelectorAll<HTMLElement>(s.answer)].filter(
      (el) => !el.parentElement?.closest(s.answer),
    );
  const users = () => [...document.querySelectorAll<HTMLElement>(s.user)];

  function previous(el: HTMLElement) {
    return users()
      .filter(
        (u) => u.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
      )
      .at(-1);
  }

  /**
   * Finds the TRUE chat composer at the bottom of the page:
   * 1. Evaluates selectors in strict priority order (NOT DOM document order!),
   *    so an inline editable Canvas/ProseMirror card inside a message can NEVER
   *    beat the bottom #prompt-textarea composer!
   * 2. Always excludes any editable element inside a conversation message/turn.
   * 3. Among multiple matches for a selector, picks the bottom-most element.
   */
  function findEditor(): HTMLElement | null {
    const pickBottomMost = (list: HTMLElement[]) => {
      if (!list.length) return null;
      list.sort(
        (a, b) =>
          b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom,
      );
      return list[0];
    };

    for (const sel of s.editors) {
      const matches = [...document.querySelectorAll<HTMLElement>(sel)].filter(
        (el) => isVisibleEditable(el) && !isInsideMessage(el),
      );
      const best = pickBottomMost(matches);
      if (best) return best;
    }

    // Universal fallback: bottom-most visible editable element OUTSIDE any message turn
    const fallbackSelectors = [
      'form [contenteditable="true"]',
      "form textarea",
      '[role="textbox"][contenteditable="true"]',
      '[contenteditable="true"]',
      "textarea",
    ];
    for (const sel of fallbackSelectors) {
      const matches = [...document.querySelectorAll<HTMLElement>(sel)].filter(
        (el) => isVisibleEditable(el) && !isInsideMessage(el),
      );
      const best = pickBottomMost(matches);
      if (best) return best;
    }
    return null;
  }

  return {
    name: s.name,
    hosts: s.hosts,
    match: (url) => {
      try {
        const h = new URL(url).hostname;
        return s.hosts.includes(h);
      } catch {
        return false;
      }
    },
    getMessageContainers: answers,
    isUserContainer: (el) => el.matches(s.user) || !!el.closest(s.user),
    isComposerElement(node) {
      if (!node) return false;
      const el =
        node instanceof HTMLElement ? node : node.parentElement;
      if (!el) return false;
      if (el.closest("form")) return true;
      const editor = findEditor();
      return !!editor && (editor === el || editor.contains(el));
    },
    getLastUserPrompt: (el) => previous(el)?.textContent?.trim() ?? "",
    promptKey(el) {
      const user = previous(el);
      return [
        location.origin,
        location.pathname,
        user?.getAttribute("data-message-id") || users().indexOf(user!),
        user?.textContent?.slice(0, 500),
      ].join("|");
    },
    isStreaming(el) {
      return (
        !!el.closest('[data-is-streaming="true"],[aria-busy="true"]') ||
        (!!document.querySelector(s.stop) && answers().at(-1) === el)
      );
    },
    getToolbar(el) {
      const turn = el.closest(s.turn) ?? el;
      return (
        turn.querySelector<HTMLElement>('[role="toolbar"]') ??
        turn.querySelector<HTMLElement>(
          '[data-testid="copy-turn-action-button"]',
        )?.parentElement ??
        el.parentElement ??
        el
      );
    },
    findEditor,
    getEditorTextFast(el) {
      const target = el ?? findEditor();
      return target ? readEditorTextFast(target) : "";
    },
    resetSyncCache() {
      lastSyncedBlock = "";
    },
    syncManagedPrompt(
      block: string,
      anchorContainer?: HTMLElement | null,
    ): boolean {
      const editor = findEditor();
      if (!editor) return false;
      const current = readEditorText(editor);
      const next = upsertManagedPrompt(current, block, lastSyncedBlock);
      lastSyncedBlock = block;
      if (next === current) return true;
      return writeEditorText(editor, next, anchorContainer);
    },
  };
}
