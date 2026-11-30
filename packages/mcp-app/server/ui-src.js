import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const SCORE_SCALE = [
  { score: 1, short: "错误", label: "完全不符合 / 错误" },
  { score: 2, short: "偏弱", label: "不太符合 / 偏弱" },
  { score: 3, short: "一般", label: "一般 / 尚可" },
  { score: 4, short: "认可", label: "符合 / 认可" },
  { score: 5, short: "很喜欢", label: "完全符合 / 很喜欢" },
];
const SCORE_MAP = Object.fromEntries(SCORE_SCALE.map((s) => [s.score, s]));

const CLOSING_TRAIL = new Set(["”", "’", '"', "'", "）", ")", "》", "】", "」", "』", "]"]);
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/;

function splitSlices(text, granularity) {
  const slices = [];
  const len = text.length;
  let segStart = 0;

  const push = (a, b) => {
    let s = a;
    let e = b;
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e <= s) return;
    const piece = text.slice(s, e);
    if (/^[。！？!?;；，,：:、”’"'）)》】\]]+$/.test(piece) && slices.length) {
      slices[slices.length - 1].end = e;
      return;
    }
    slices.push({ start: s, end: e });
  };

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (ch === "\n") {
      push(segStart, i);
      segStart = i + 1;
      continue;
    }
    let brk = false;
    if ("。！？!?".includes(ch)) {
      brk = true;
    } else if (ch === ".") {
      const prev = i > 0 ? text[i - 1] : "";
      const next = i + 1 < len ? text[i + 1] : "";
      const before = text.slice(segStart, i);
      const isNumList = /^\s*\d{1,3}$/.test(before) && /\s/.test(next);
      if (prev !== "." && next !== "." && !(/[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) && !isNumList) {
        brk = true;
      }
    }
    if (!brk && granularity === "clause") {
      if (ch === "，" || ch === "；") brk = true;
      else if (ch === "：") {
        if (text.slice(segStart, i).trim().length >= 5) brk = true;
      } else if (ch === ",") {
        const prev = i > 0 ? text[i - 1] : "";
        const next = i + 1 < len ? text[i + 1] : "";
        if (!(/\d/.test(prev) && /\d/.test(next)) && (!next || /\s/.test(next) || CJK_RE.test(next))) brk = true;
      } else if (ch === ";") brk = true;
    }
    if (brk) {
      let endIdx = i + 1;
      while (endIdx < len && (CLOSING_TRAIL.has(text[endIdx]) || "!?！？。".includes(text[endIdx]))) endIdx++;
      push(segStart, endIdx);
      segStart = endIdx;
      i = endIdx - 1;
    }
  }
  if (segStart < len) push(segStart, len);
  return slices;
}

function trimSpan(text, start, end) {
  let s = Math.max(0, Math.min(start, text.length));
  let e = Math.max(0, Math.min(end, text.length));
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return e > s ? { start: s, end: e } : null;
}

function subtractSpan(list, cutStart, cutEnd, text) {
  const next = [];
  for (const item of list) {
    if (item.end <= cutStart || item.start >= cutEnd) {
      next.push(item);
      continue;
    }
    if (item.start < cutStart) {
      const l = trimSpan(text, item.start, cutStart);
      if (l) next.push({ ...item, id: `${l.start}-${l.end}`, start: l.start, end: l.end, segment: text.slice(l.start, l.end) });
    }
    if (item.end > cutEnd) {
      const r = trimSpan(text, cutEnd, item.end);
      if (r) next.push({ ...item, id: `${r.start}-${r.end}`, start: r.start, end: r.end, segment: text.slice(r.start, r.end) });
    }
  }
  return next.sort((a, b) => a.start - b.start);
}

function applySpan(list, start, end, payload, text) {
  const tr = trimSpan(text, start, end);
  if (!tr) return list;
  const carved = subtractSpan(list, tr.start, tr.end, text);
  carved.push({
    id: `${tr.start}-${tr.end}`,
    start: tr.start,
    end: tr.end,
    segment: text.slice(tr.start, tr.end),
    kind: payload.kind,
    score: payload.kind === "rate" ? payload.score : undefined,
    timestamp: Date.now(),
  });
  return carved.sort((a, b) => a.start - b.start);
}

function buildPromptBlock(items) {
  if (!items.length) return "";
  const rated = items.filter((i) => i.kind === "rate" && i.score);
  const picked = items.filter((i) => i.kind === "pick");
  const q = (s) => s.replace(/\s*\n\s*/g, " / ").trim();

  if (picked.length && !rated.length) {
    return [
      "以下是我通过「句读Dou · ReplyAnchor」从上一轮回答中选中的重点内容：",
      ...picked.map((i, idx) => `${idx + 1}. "${q(i.segment)}"`),
      "以上引用的内容我都非常认可、觉得很好，请保留并基于这些认可的方向，继续输出下一轮内容：",
    ].join("\n");
  }
  if (rated.length && !picked.length) {
    return [
      "以下是我通过「句读Dou · ReplyAnchor」对你上一轮回答的逐句反馈（评分规则：1分=完全不符合/错误，2分=偏弱，3分=一般，4分=认可，5分=完全符合/很喜欢；未提及部分视为正常）：",
      ...rated.map((i, idx) => `${idx + 1}. "${q(i.segment)}" —— 【${i.score}/5分 · ${SCORE_MAP[i.score].label}】`),
      "请结合以上评分反馈（延续高分4–5分的方向与做法，修正或避开低分1–2分的问题），继续输出下一轮内容：",
    ].join("\n");
  }
  return [
    "以下是我通过「句读Dou · ReplyAnchor」对你上一轮回答的逐句反馈（评分规则：1分=完全不符合/错误，2分=偏弱，3分=一般，4分=认可，5分=完全符合/很喜欢；未提及部分视为正常）：",
    ...items.map((i, idx) =>
      i.kind === "rate" && i.score
        ? `${idx + 1}. "${q(i.segment)}" —— 【${i.score}/5分 · ${SCORE_MAP[i.score].label}】`
        : `${idx + 1}. "${q(i.segment)}" —— 【认可 · 觉得很好】`,
    ),
    "请结合以上反馈（延续高分与认可内容的方向，修正或避开低分1–2分的问题），继续输出下一轮内容：",
  ].join("\n");
}

function formatAge(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return "刚刚";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}分前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}时前`;
  return `${Math.floor(hr / 24)}天前`;
}

let settings = { autoReview: false, mode: "rate", granularity: "clause" };
let session = { id: "welcome", convId: "", stepIndex: -1, title: "句读Dou · ReplyAnchor", prompt: "", text: "", annotations: [] };
let conversations = [];
let replies = [];
let target = null;
let editingSource = false;
let toastMsg = "";
let toastTimer = 0;
let caps = { message: false, updateModelContext: false, serverTools: false };
let lastDragAt = 0;

const app = new App({ name: "ReplyAnchor", version: "2.0.0" }, {});

function showToast(msg) {
  toastMsg = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg = "";
    renderToast();
  }, 2000);
  renderToast();
}

function renderToast() {
  const el = document.getElementById("ra-toast");
  if (!el) return;
  el.textContent = toastMsg;
  el.style.opacity = toastMsg ? "1" : "0";
}

async function persistEagerly() {
  if (!caps.serverTools) return;
  try {
    await app.callServerTool({
      name: "replyanchor_save_state",
      arguments: {
        settings,
        session: {
          id: session.id,
          convId: session.convId || "",
          stepIndex: typeof session.stepIndex === "number" ? session.stepIndex : -1,
          title: session.title,
          prompt: session.prompt,
          text: session.text,
          annotations: session.annotations,
        },
      },
    });
  } catch {
    // Non-fatal
  }
}

async function syncModelContext() {
  if (!caps.updateModelContext) return;
  const block = buildPromptBlock(session.annotations);
  try {
    await app.updateModelContext({
      content: block ? [{ type: "text", text: block }] : [],
    });
  } catch {
    // Non-fatal
  }
}

async function refreshConversations(reloadLatestInActive = false) {
  if (!caps.serverTools) return;
  try {
    const res = await app.callServerTool({
      name: "replyanchor_list_conversations",
      arguments: {
        activeConvId: session.convId || undefined,
        reloadLatestInActive,
      },
    });
    const sc = res?.structuredContent;
    if (Array.isArray(sc?.conversations)) conversations = sc.conversations;
    if (Array.isArray(sc?.replies)) replies = sc.replies;
    if (reloadLatestInActive && sc?.session) {
      session = sc.session;
      target = null;
      editingSource = false;
      syncModelContext();
      showToast("已同步当前对话最新回答");
    }
    renderAll();
  } catch {
    // Non-fatal
  }
}

async function selectConversation(convId) {
  if (!caps.serverTools || !convId) return;
  try {
    const res = await app.callServerTool({
      name: "replyanchor_select_conversation",
      arguments: { convId },
    });
    const sc = res?.structuredContent;
    if (Array.isArray(sc?.replies)) replies = sc.replies;
    if (sc?.ok && sc?.session) {
      session = sc.session;
      target = null;
      editingSource = false;
      syncModelContext();
      renderAll();
      showToast(`已切换到「${session.title}」最新回答`);
    } else if (sc?.error) {
      showToast(sc.error);
      renderAll();
    }
  } catch {
    showToast("切换对话失败");
  }
}

async function loadSpecificReply(convId, stepIndex) {
  if (!caps.serverTools) return;
  try {
    const res = await app.callServerTool({
      name: "replyanchor_load_reply",
      arguments: { convId, stepIndex },
    });
    const sc = res?.structuredContent;
    if (sc?.ok && sc?.session) {
      session = sc.session;
      target = null;
      editingSource = false;
      syncModelContext();
      renderAll();
      showToast("已切换回答并完成全文拆解");
    }
  } catch {
    showToast("加载该条回答失败");
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function renderPickers() {
  const convSel = document.getElementById("ra-conv-picker");
  const replySel = document.getElementById("ra-reply-picker");

  if (convSel) {
    if (!conversations.length) {
      convSel.innerHTML = `<option value="">暂无本地对话</option>`;
    } else {
      const curConv = session.convId || "";
      const opts = conversations.map((c) => {
        const label = `[${formatAge(c.updatedAt)}] ${c.title}`;
        return `<option value="${escapeHtml(c.convId)}" ${c.convId === curConv ? "selected" : ""}>${escapeHtml(label)}</option>`;
      });
      if (!conversations.some((c) => c.convId === curConv)) {
        opts.unshift(`<option value="" selected>选择任意历史对话（共 ${conversations.length} 个）…</option>`);
      }
      convSel.innerHTML = opts.join("");
    }
  }

  if (replySel) {
    if (!replies.length) {
      replySel.innerHTML = `<option value="">最新回答</option>`;
      replySel.disabled = true;
    } else {
      replySel.disabled = false;
      const curStep = session.stepIndex;
      replySel.innerHTML = replies
        .map((r, i) => {
          const tag = i === 0 ? "最新" : `第${r.turnNum}轮`;
          const label = `${tag} · ${r.preview}`;
          return `<option value="${r.stepIndex}" ${r.stepIndex === curStep ? "selected" : ""}>${escapeHtml(label)}</option>`;
        })
        .join("");
    }
  }
}

function renderStage() {
  const stage = document.getElementById("ra-stage");
  if (!stage) return;

  if (editingSource) {
    stage.innerHTML = `
      <div class="ra-editor-box">
        <textarea id="ra-src-input" placeholder="直接按 Ctrl+V 粘贴任意回答文本，粘贴后立即自动全文拆解…"></textarea>
        <div class="ra-editor-actions">
          <span class="ra-hint" style="margin-right:auto">也可不点按钮，在面板任意空白处直接 Ctrl+V</span>
          <button class="ra-btn-ghost" id="ra-cancel-edit">取消</button>
          <button class="ra-btn-primary" id="ra-apply-edit">✦ 开始全文拆解</button>
        </div>
      </div>`;
    const ta = document.getElementById("ra-src-input");
    const commitText = (val) => {
      const clean = (val || "").replace(/\r\n/g, "\n").trim();
      if (!clean) return;
      session = {
        id: "pasted-" + Date.now(),
        convId: session.convId || "",
        stepIndex: -1,
        title: "粘贴文本审阅",
        prompt: "",
        text: clean,
        annotations: [],
      };
      target = null;
      editingSource = false;
      onAnnotationsUpdated("已导入并完成全文拆解");
    };
    ta.focus();
    ta.addEventListener("paste", (ev) => {
      const pasted = ev.clipboardData?.getData("text/plain") || "";
      if (pasted.trim()) {
        ev.preventDefault();
        commitText(pasted);
      }
    });
    document.getElementById("ra-cancel-edit").onclick = () => {
      editingSource = false;
      renderAll();
    };
    document.getElementById("ra-apply-edit").onclick = () => commitText(ta.value);
    return;
  }

  const text = session.text || "";
  if (!text.trim()) {
    stage.innerHTML = `<div class="ra-empty">在上方选择任意历史对话，或直接按 Ctrl+V 粘贴左侧回答。</div>`;
    return;
  }

  const units = splitSlices(text, settings.granularity);
  const boundaries = new Set([0, text.length]);
  for (const u of units) {
    boundaries.add(u.start);
    boundaries.add(u.end);
  }
  for (const a of session.annotations) {
    boundaries.add(Math.max(0, Math.min(a.start, text.length)));
    boundaries.add(Math.max(0, Math.min(a.end, text.length)));
  }
  if (target) {
    boundaries.add(Math.max(0, Math.min(target.start, text.length)));
    boundaries.add(Math.max(0, Math.min(target.end, text.length)));
  }
  const pts = [...boundaries].sort((a, b) => a - b);

  let html = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const s = pts[i];
    const e = pts[i + 1];
    if (e <= s) continue;
    const raw = text.slice(s, e);
    if (!raw.trim()) {
      html += raw.replace(/\n/g, "<br/>");
      continue;
    }
    const unit = units.find((u) => s >= u.start && e <= u.end);
    const ann = session.annotations.find((a) => s >= a.start && e <= a.end);
    const isAct = target && s >= target.start && e <= target.end;
    const classes = ["ra-tok"];
    if (unit) classes.push("ra-clause");
    if (ann) classes.push(ann.kind === "rate" ? `ra-s${ann.score}` : "ra-pick");
    if (isAct) classes.push("ra-active");
    const uStart = unit ? unit.start : s;
    const uEnd = unit ? unit.end : e;
    html += `<span class="${classes.join(" ")}" data-s="${s}" data-e="${e}" data-us="${uStart}" data-ue="${uEnd}">${escapeHtml(raw).replace(/\n/g, "<br/>")}</span>`;
  }

  stage.innerHTML = `<div class="ra-prose" id="ra-prose">${html}</div>`;
}

function renderPopover() {
  const box = document.getElementById("ra-pop-slot");
  if (!box) return;
  if (!target) {
    box.innerHTML = "";
    return;
  }
  const overlaps = session.annotations.filter((a) => a.start < target.end && a.end > target.start);
  const exactScore =
    overlaps.length === 1 &&
    overlaps[0].kind === "rate" &&
    overlaps[0].start <= target.start &&
    overlaps[0].end >= target.end
      ? overlaps[0].score
      : null;

  const snippet = target.text.length > 28 ? target.text.slice(0, 28) + "…" : target.text;

  if (settings.mode === "pick") {
    box.innerHTML = `
      <div class="ra-pop-inline">
        <span class="ra-pop-snip">“${escapeHtml(snippet)}”</span>
        <div class="ra-pop-btns">
          <button class="ra-pick-add" id="ra-do-pick">✓ 选中此段</button>
          <button class="ra-carve" id="ra-do-carve">✂ 取消此部分</button>
          <button class="ra-x" id="ra-close-pop">×</button>
        </div>
      </div>`;
    document.getElementById("ra-do-pick").onclick = () => {
      session.annotations = applySpan(session.annotations, target.start, target.end, { kind: "pick" }, session.text);
      target = null;
      onAnnotationsUpdated("已选中并同步到下一轮上下文");
    };
    document.getElementById("ra-do-carve").onclick = () => {
      session.annotations = subtractSpan(session.annotations, target.start, target.end, session.text);
      target = null;
      onAnnotationsUpdated("已取消此部分标记");
    };
    document.getElementById("ra-close-pop").onclick = () => {
      target = null;
      renderAll();
    };
    return;
  }

  box.innerHTML = `
    <div class="ra-pop-card">
      <div class="ra-pop-head">
        <span class="ra-pop-snip">${target.isCustom ? "自选片段" : "当前分句"} · “${escapeHtml(snippet)}”</span>
        <button class="ra-x" id="ra-close-pop">×</button>
      </div>
      <div class="ra-poles">
        <span class="ra-neg">✕ 错 · 完全不符合</span>
        <span class="ra-pos">✓ 对 · 完全符合/喜欢</span>
      </div>
      <div class="ra-scores">
        ${SCORE_SCALE.map(
          (s) => `
          <button class="ra-score-btn ra-s${s.score} ${exactScore === s.score ? "is-selected" : ""}" data-score="${s.score}">
            <b>${s.score}</b><span>${s.short}</span>
          </button>`,
        ).join("")}
      </div>
      <div class="ra-pop-foot">
        ${
          overlaps.length
            ? `<button class="ra-carve" id="ra-do-carve">✂ ${target.isCustom ? "取消此部分标记" : "清除标记（恢复正常）"}</button>`
            : `<span class="ra-hint">点击分值立即填色并自动附加到下一轮 · 拖选可对单个词打分或取消</span>`
        }
      </div>
    </div>`;

  document.getElementById("ra-close-pop").onclick = () => {
    target = null;
    renderAll();
  };
  box.querySelectorAll(".ra-score-btn").forEach((btn) => {
    btn.onclick = () => {
      const sc = Number(btn.dataset.score);
      if (exactScore === sc) {
        session.annotations = subtractSpan(session.annotations, target.start, target.end, session.text);
        target = null;
        onAnnotationsUpdated("已恢复为正常（未评分）");
      } else {
        session.annotations = applySpan(session.annotations, target.start, target.end, { kind: "rate", score: sc }, session.text);
        target = null;
        onAnnotationsUpdated(`已标记 ${sc}/5 分并自动附加到下一轮`);
      }
    };
  });
  const carveBtn = document.getElementById("ra-do-carve");
  if (carveBtn) {
    carveBtn.onclick = () => {
      session.annotations = subtractSpan(session.annotations, target.start, target.end, session.text);
      target = null;
      onAnnotationsUpdated("已取消此部分标记");
    };
  }
}

function renderFooter() {
  const countEl = document.getElementById("ra-count");
  if (countEl) countEl.textContent = String(session.annotations.length);

  const clearBtn = document.getElementById("ra-clear");
  if (clearBtn) clearBtn.style.display = session.annotations.length ? "inline-flex" : "none";

  const preview = document.getElementById("ra-preview");
  const syncBadge = document.getElementById("ra-sync-badge");
  const sendBtn = document.getElementById("ra-send-btn");
  const followInput = document.getElementById("ra-followup");
  const block = buildPromptBlock(session.annotations);

  if (preview) {
    preview.textContent = block || "点击上方任意分句（或拖选单个词）进行评分/直选，偏好指令会实时生成并自动附带到下一轮。";
    preview.classList.toggle("is-empty", !block);
  }
  if (syncBadge) {
    if (block && caps.updateModelContext) {
      syncBadge.textContent = "✓ 已自动附带到下一轮上下文";
      syncBadge.className = "ra-badge is-live";
    } else if (block) {
      syncBadge.textContent = `已生成 ${session.annotations.length} 条筛选反馈`;
      syncBadge.className = "ra-badge";
    } else {
      syncBadge.textContent = "待筛选";
      syncBadge.className = "ra-badge";
    }
  }
  if (sendBtn) {
    sendBtn.style.display = caps.message ? "inline-flex" : "none";
    sendBtn.disabled = !block;
  }
  if (followInput) {
    followInput.style.display = caps.message ? "block" : "none";
  }
}

function renderHeaderState() {
  document.getElementById("ra-mode-rate")?.classList.toggle("is-active", settings.mode === "rate");
  document.getElementById("ra-mode-pick")?.classList.toggle("is-active", settings.mode === "pick");
  document.getElementById("ra-gran-clause")?.classList.toggle("is-active", settings.granularity === "clause");
  document.getElementById("ra-gran-sentence")?.classList.toggle("is-active", settings.granularity === "sentence");
}

function renderAll() {
  renderHeaderState();
  renderPickers();
  renderStage();
  renderPopover();
  renderFooter();
}

function onAnnotationsUpdated(msg) {
  renderAll();
  persistEagerly();
  syncModelContext();
  if (msg) showToast(msg);
}

function getOffsetFromNode(node, offset) {
  const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  const tok = el?.closest?.(".ra-tok");
  if (!tok) return null;
  const base = Number(tok.dataset.s);
  return base + (node.nodeType === Node.TEXT_NODE ? offset : 0);
}

function bindEvents() {
  document.getElementById("ra-mode-rate").onclick = () => {
    settings.mode = "rate";
    target = null;
    persistEagerly();
    renderAll();
  };
  document.getElementById("ra-mode-pick").onclick = () => {
    settings.mode = "pick";
    target = null;
    persistEagerly();
    renderAll();
  };
  document.getElementById("ra-gran-clause").onclick = () => {
    settings.granularity = "clause";
    target = null;
    persistEagerly();
    renderAll();
  };
  document.getElementById("ra-gran-sentence").onclick = () => {
    settings.granularity = "sentence";
    target = null;
    persistEagerly();
    renderAll();
  };

  // Pick ANY historical conversation (all 45+ conversations with exact sidebar titles!)
  document.getElementById("ra-conv-picker").onchange = (e) => {
    const convId = e.target.value;
    if (convId) selectConversation(convId);
  };

  // Pick ANY historical reply within the selected conversation
  document.getElementById("ra-reply-picker").onchange = (e) => {
    const step = Number(e.target.value);
    if (session.convId && !Number.isNaN(step)) {
      loadSpecificReply(session.convId, step);
    }
  };

  // Sync latest reply inside the CURRENTLY selected conversation (never jumps to another chat!)
  document.getElementById("ra-sync-latest").onclick = () =>
    refreshConversations(true);

  document.getElementById("ra-paste-btn").onclick = async () => {
    if (editingSource) {
      editingSource = false;
      renderAll();
      return;
    }
    try {
      const clip = (await navigator.clipboard.readText()).replace(/\r\n/g, "\n").trim();
      if (clip) {
        session = {
          id: "pasted-" + Date.now(),
          convId: session.convId || "",
          stepIndex: -1,
          title: "剪贴板导入审阅",
          prompt: "",
          text: clip,
          annotations: [],
        };
        target = null;
        editingSource = false;
        onAnnotationsUpdated("已从剪贴板导入并完成全文拆解");
        return;
      }
    } catch {
      // Fallback to instant Ctrl+V box
    }
    editingSource = true;
    target = null;
    renderAll();
  };

  document.addEventListener("paste", (ev) => {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
    const pasted = (ev.clipboardData?.getData("text/plain") || "").replace(/\r\n/g, "\n").trim();
    if (!pasted) return;
    ev.preventDefault();
    session = {
      id: "pasted-" + Date.now(),
      convId: session.convId || "",
      stepIndex: -1,
      title: "粘贴文本审阅",
      prompt: "",
      text: pasted,
      annotations: [],
    };
    target = null;
    editingSource = false;
    onAnnotationsUpdated("已粘贴并完成全文拆解");
  });

  window.addEventListener("focus", () => refreshConversations(false));

  document.getElementById("ra-clear").onclick = () => {
    session.annotations = [];
    target = null;
    onAnnotationsUpdated("已清空全部标记");
  };

  document.getElementById("ra-copy-btn").onclick = async () => {
    const block = buildPromptBlock(session.annotations);
    if (!block) return;
    try {
      await navigator.clipboard.writeText(block);
      showToast("已复制偏好提示词");
    } catch {
      showToast("复制失败，请手动选中预览框复制");
    }
  };

  document.getElementById("ra-send-btn").onclick = async () => {
    const block = buildPromptBlock(session.annotations);
    if (!block || !caps.message) return;
    const follow = document.getElementById("ra-followup").value.trim();
    const fullMessage = follow ? `${block}\n${follow}` : block;
    try {
      await app.sendMessage({
        role: "user",
        content: [{ type: "text", text: fullMessage }],
      });
      document.getElementById("ra-followup").value = "";
      if (caps.updateModelContext) {
        await app.updateModelContext({ content: [] });
      }
      showToast("已发送筛选结果，AI 正在按你的偏好生成下一轮");
    } catch (e) {
      showToast("发送失败：" + String(e));
    }
  };

  document.addEventListener("mouseup", () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const prose = document.getElementById("ra-prose");
    if (!prose) return;
    const r = sel.getRangeAt(0);
    if (!prose.contains(r.startContainer) || !prose.contains(r.endContainer)) return;

    const s0 = getOffsetFromNode(r.startContainer, r.startOffset);
    const e0 = getOffsetFromNode(r.endContainer, r.endOffset);
    if (s0 === null || e0 === null) return;
    const tr = trimSpan(session.text, Math.min(s0, e0), Math.max(s0, e0));
    if (!tr) return;

    lastDragAt = Date.now();
    sel.removeAllRanges();
    const overlaps = session.annotations.filter((a) => a.start < tr.end && a.end > tr.start);
    if (settings.mode === "pick" && !overlaps.length) {
      session.annotations = applySpan(session.annotations, tr.start, tr.end, { kind: "pick" }, session.text);
      target = null;
      onAnnotationsUpdated("已选中自选片段并自动附加");
      return;
    }
    target = { start: tr.start, end: tr.end, text: session.text.slice(tr.start, tr.end), isCustom: true };
    renderAll();
  });

  document.getElementById("ra-stage").addEventListener("click", (e) => {
    if (Date.now() - lastDragAt < 220) return;
    const tok = e.target.closest?.(".ra-tok");
    if (!tok) return;
    const us = Number(tok.dataset.us);
    const ue = Number(tok.dataset.ue);
    const tr = trimSpan(session.text, us, ue);
    if (!tr) return;

    if (settings.mode === "pick") {
      const covered = session.annotations.some((a) => a.kind === "pick" && a.start <= tr.start && a.end >= tr.end);
      if (covered) {
        session.annotations = subtractSpan(session.annotations, tr.start, tr.end, session.text);
        onAnnotationsUpdated("已取消选中并更新上下文");
      } else {
        session.annotations = applySpan(session.annotations, tr.start, tr.end, { kind: "pick" }, session.text);
        onAnnotationsUpdated("已选中并自动附加到下一轮");
      }
    } else {
      target = { start: tr.start, end: tr.end, text: session.text.slice(tr.start, tr.end), isCustom: false };
      renderAll();
    }
  });
}

app.ontoolinput = ({ arguments: args }) => {
  if (args?.text) {
    session = {
      id: "pending-" + Date.now(),
      convId: session.convId || "",
      stepIndex: -1,
      title: args.title || "AI 回答审阅",
      prompt: args.prompt || "",
      text: args.text,
      annotations: [],
    };
    target = null;
    editingSource = false;
    renderAll();
  }
};

app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc?.settings) settings = { ...settings, ...sc.settings };
  if (Array.isArray(sc?.conversations)) conversations = sc.conversations;
  if (Array.isArray(sc?.replies)) replies = sc.replies;
  if (sc?.session) {
    session = sc.session;
    target = null;
    editingSource = false;
  }
  renderAll();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

bindEvents();
renderAll();

await app.connect();
const hostCtx = app.getHostContext();
if (hostCtx?.theme) applyDocumentTheme(hostCtx.theme);
if (hostCtx?.styles?.variables) applyHostStyleVariables(hostCtx.styles.variables);

const hostCaps = app.getHostCapabilities() || {};
caps = {
  message: !!hostCaps.message,
  updateModelContext: !!hostCaps.updateModelContext,
  serverTools: !!hostCaps.serverTools,
};
renderFooter();
if (caps.serverTools && !conversations.length) {
  refreshConversations(false);
}
