import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = "ui://replyanchor/app.html";
const APP_HTML_PATH = path.join(__dirname, "app.html");

function resolveDataDir() {
  const flag = process.argv.find((a) => a.startsWith("--data_dir="));
  const raw = flag ? flag.slice("--data_dir=".length) : "";
  const dir =
    raw && !raw.includes("${PLUGIN_DATA}")
      ? raw
      : path.join(__dirname, ".data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function resolveBrainDir(dataDir) {
  const candidates = [
    path.resolve(dataDir, "..", "..", "brain"),
    path.join(os.homedir(), ".gemini", "antigravity", "brain"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const DATA_DIR = resolveDataDir();
const STATE_FILE = path.join(DATA_DIR, "state.json");
const BRAIN_DIR = resolveBrainDir(DATA_DIR);

const DEFAULT_STATE = {
  settings: {
    autoReview: false,
    mode: "rate",
    granularity: "clause",
  },
  activeSession: {
    id: "welcome",
    convId: "",
    stepIndex: -1,
    title: "句读Dou · ReplyAnchor 审阅台",
    prompt: "",
    text: "不必全盘接受，逐句定义你想要的答案。\n\n在上方下拉框中选择任意历史对话（支持全部历史对话，毫秒级秒开），即可对该对话的每一条 AI 回答逐句高亮、1–5 分矿石色标评分或免评分批量直选。",
    annotations: [],
    updatedAt: Date.now(),
  },
  history: [],
};

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      return {
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings ?? {}) },
        activeSession: parsed.activeSession ?? DEFAULT_STATE.activeSession,
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    }
  } catch {
    // Fallback
  }
  return structuredClone(DEFAULT_STATE);
}

function saveState(state) {
  try {
    const tmp = STATE_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmp, STATE_FILE);
  } catch {
    // Non-fatal
  }
}

function upsertHistory(state, session) {
  if (!session?.id || session.id === "welcome" || !session.text?.trim()) return;
  const idx = state.history.findIndex((h) => h.id === session.id);
  const snapshot = {
    id: session.id,
    convId: session.convId || "",
    stepIndex: typeof session.stepIndex === "number" ? session.stepIndex : -1,
    title: session.title || "AI 回答审阅",
    prompt: session.prompt || "",
    text: session.text,
    annotations: session.annotations || [],
    updatedAt: Date.now(),
  };
  if (idx >= 0) state.history[idx] = snapshot;
  else state.history.unshift(snapshot);
  if (state.history.length > 80) state.history.length = 80;
}

function compactSnippet(s, max = 40) {
  const oneLine = (s || "")
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, " ")
    .replace(/<\/?USER_REQUEST>/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return oneLine.length > max ? oneLine.slice(0, max) + "…" : oneLine;
}

function readHeadUtf8(filePath, maxBytes = 24 * 1024) {
  const stat = fs.statSync(filePath);
  const size = Math.min(stat.size, maxBytes);
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(size);
    fs.readSync(fd, buf, 0, size, 0);
    return buf.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
}

function parseJsonlLines(raw) {
  const rows = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed));
    } catch {
      // Skip partial lines
    }
  }
  return rows;
}

// Fetch real sidebar conversation titles from official Antigravity ConversationService (cached 15s)
let titleCache = { at: 0, map: new Map() };

async function fetchConversationTitles(force = false) {
  if (!force && Date.now() - titleCache.at < 15000 && titleCache.map.size > 0) {
    return titleCache.map;
  }
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS || "localhost:5387";
  const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN || "";
  if (!csrf) return titleCache.map;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 700);
  try {
    const resp = await fetch(
      `http://${addr}/product.v1.ConversationService/ListConversations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "x-antigravity-csrf-token": csrf,
        },
        body: JSON.stringify({ pageSize: 100, includeArchived: false }),
        signal: ctrl.signal,
      },
    );
    if (resp.ok) {
      const data = await resp.json();
      const next = new Map();
      for (const c of data.conversations || []) {
        const id = c.id || c.conversationId;
        const title =
          c.annotations?.title || c.state?.summary || c.title || "";
        if (id && title) next.set(id, compactSnippet(title, 46));
      }
      if (next.size > 0) {
        titleCache = { at: Date.now(), map: next };
      }
    }
  } catch {
    // Silent fallback to local transcript head snippet
  } finally {
    clearTimeout(timer);
  }
  return titleCache.map;
}

function getFallbackConvTitle(logPath) {
  try {
    const rows = parseJsonlLines(readHeadUtf8(logPath, 20 * 1024));
    for (const r of rows) {
      if (
        r.type === "USER_INPUT" &&
        typeof r.content === "string" &&
        r.content.trim()
      ) {
        const clean = compactSnippet(r.content, 42);
        if (clean) return clean;
      }
    }
  } catch {
    // Ignore
  }
  return "";
}

async function listAllConversations(forceTitles = false) {
  if (!fs.existsSync(BRAIN_DIR)) return [];
  const titles = await fetchConversationTitles(forceTitles);
  const convs = [];

  try {
    for (const entry of fs.readdirSync(BRAIN_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const logPath = path.join(
        BRAIN_DIR,
        entry.name,
        ".system_generated",
        "logs",
        "transcript.jsonl",
      );
      if (!fs.existsSync(logPath)) continue;
      const stat = fs.statSync(logPath);
      const title =
        titles.get(entry.name) ||
        getFallbackConvTitle(logPath) ||
        `对话 ${entry.name.slice(0, 8)}`;
      convs.push({
        convId: entry.name,
        title,
        updatedAt: stat.mtimeMs,
      });
    }
  } catch {
    return [];
  }

  convs.sort((a, b) => b.updatedAt - a.updatedAt);
  return convs.slice(0, 80);
}

function getFullContentIfTruncated(convDir, stepIndex, compactRow) {
  let text = typeof compactRow.content === "string" ? compactRow.content : "";
  const truncated = Array.isArray(compactRow.truncated_fields)
    ? compactRow.truncated_fields
    : [];
  if (truncated.includes("content")) {
    const fullPath = path.join(
      convDir,
      ".system_generated",
      "logs",
      "transcript_full.jsonl",
    );
    if (fs.existsSync(fullPath)) {
      const fullRows = parseJsonlLines(fs.readFileSync(fullPath, "utf8"));
      const match = fullRows.find(
        (r) => r.step_index === stepIndex && typeof r.content === "string",
      );
      if (match?.content) text = match.content;
    }
  }
  return text.replace(/\r\n/g, "\n").trim();
}

function listRepliesInConversation(convId) {
  if (!convId || !/^[a-zA-Z0-9_-]+$/.test(convId)) return [];
  const logPath = path.join(
    BRAIN_DIR,
    convId,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  if (!fs.existsSync(logPath)) return [];

  const rows = parseJsonlLines(fs.readFileSync(logPath, "utf8"));
  const replies = [];
  let lastUser = "";
  let turnNum = 0;

  for (const r of rows) {
    if (
      r.type === "USER_INPUT" &&
      typeof r.content === "string" &&
      r.content.trim()
    ) {
      lastUser = r.content.trim();
    } else if (
      r.type === "PLANNER_RESPONSE" &&
      typeof r.content === "string" &&
      r.content.trim().length >= 8
    ) {
      turnNum++;
      replies.push({
        convId,
        stepIndex: r.step_index,
        turnNum,
        createdAt: r.created_at ? Date.parse(r.created_at) || Date.now() : Date.now(),
        prompt: compactSnippet(lastUser, 24),
        preview: compactSnippet(r.content, 38),
      });
    }
  }
  return replies.reverse(); // Newest reply first!
}

function loadReplyByKey(convId, stepIndex, convTitle = "") {
  if (!convId || !/^[a-zA-Z0-9_-]+$/.test(convId)) return null;
  const convDir = path.join(BRAIN_DIR, convId);
  const logPath = path.join(
    convDir,
    ".system_generated",
    "logs",
    "transcript.jsonl",
  );
  if (!fs.existsSync(logPath)) return null;

  const rows = parseJsonlLines(fs.readFileSync(logPath, "utf8"));
  let targetRow = null;
  let lastUser = "";
  let promptForTarget = "";

  for (const r of rows) {
    if (
      r.type === "USER_INPUT" &&
      typeof r.content === "string" &&
      r.content.trim()
    ) {
      lastUser = r.content.trim();
    }
    if (r.type === "PLANNER_RESPONSE" && r.step_index === stepIndex) {
      targetRow = r;
      promptForTarget = lastUser;
      break;
    }
  }
  if (!targetRow) return null;

  const text = getFullContentIfTruncated(convDir, stepIndex, targetRow);
  if (!text) return null;
  return {
    id: `${convId}:${stepIndex}`,
    convId,
    stepIndex,
    title: convTitle || compactSnippet(promptForTarget || text, 30) || "AI 回答审阅",
    prompt: compactSnippet(promptForTarget, 120),
    text,
    updatedAt: targetRow.created_at
      ? Date.parse(targetRow.created_at) || Date.now()
      : Date.now(),
  };
}

function extractConvIdFromExtra(extra) {
  const meta = extra?._meta;
  if (meta && typeof meta === "object") {
    for (const [k, v] of Object.entries(meta)) {
      if (
        typeof v === "string" &&
        /^[0-9a-f-]{16,}$/i.test(v) &&
        /conv|cascade|thread|session/i.test(k)
      ) {
        return v;
      }
      if (v && typeof v === "object") {
        for (const [k2, v2] of Object.entries(v)) {
          if (
            typeof v2 === "string" &&
            /^[0-9a-f-]{16,}$/i.test(v2) &&
            /conv|cascade|thread|session/i.test(k2)
          ) {
            return v2;
          }
        }
      }
    }
  }
  return "";
}

function buildPreferenceSummary(state) {
  const likes = [];
  const dislikes = [];
  const all = [state.activeSession, ...state.history];
  const seenLike = new Set();
  const seenDislike = new Set();

  for (const s of all) {
    if (!s?.annotations) continue;
    for (const a of s.annotations) {
      const seg = (a.segment || "").trim();
      if (!seg) continue;
      if (a.kind === "pick" || (a.kind === "rate" && a.score >= 4)) {
        if (!seenLike.has(seg)) {
          seenLike.add(seg);
          likes.push(seg);
        }
      } else if (a.kind === "rate" && a.score <= 2) {
        if (!seenDislike.has(seg)) {
          seenDislike.add(seg);
          dislikes.push(seg);
        }
      }
    }
  }
  return { likes: likes.slice(0, 12), dislikes: dislikes.slice(0, 12) };
}

function buildJsonl(state) {
  const lines = [];
  const all = [state.activeSession, ...state.history];
  const seen = new Set();
  for (const s of all) {
    if (!s?.id || seen.has(s.id)) continue;
    seen.add(s.id);
    const chosen = (s.annotations || [])
      .filter((a) => a.kind === "rate" && a.score >= 4)
      .map((a) => a.segment);
    const rejected = (s.annotations || [])
      .filter((a) => a.kind === "rate" && a.score <= 2)
      .map((a) => a.segment);
    if (chosen.length && rejected.length) {
      lines.push(
        JSON.stringify({
          prompt: s.prompt || s.title || "",
          chosen,
          rejected,
          timestamp: Math.floor((s.updatedAt || Date.now()) / 1000),
        }),
      );
    }
  }
  return lines;
}

const server = new McpServer(
  { name: "replyanchor", version: "2.0.0" },
  { capabilities: { resources: {}, tools: {} } },
);

server.registerResource(
  "replyanchor-ui",
  APP_URI,
  {
    title: "句读Dou · ReplyAnchor Interactive Reviewer",
    description:
      "Interactive clause-level highlighting, 1–5 scoring, and batch-pick UI",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.existsSync(APP_HTML_PATH)
      ? fs.readFileSync(APP_HTML_PATH, "utf8")
      : "<!doctype html><html><body><p>ReplyAnchor UI not built. Run npm run build:ui.</p></body></html>";
    return {
      contents: [
        { uri: APP_URI, mimeType: "text/html;profile=mcp-app", text: html },
      ],
    };
  },
);

server.registerTool(
  "replyanchor_open",
  {
    title: "句读Dou · ReplyAnchor",
    description:
      "Open the interactive ReplyAnchor (句读Dou) clause-highlighting and 1–5 rating panel with an AI response so the user can filter, color-mark, and auto-attach preferences to the next turn. All arguments are optional.",
    inputSchema: {
      text: z.string().optional().describe("Full AI response text to dissect into clauses."),
      title: z.string().optional().describe("Short title for this review session."),
      prompt: z.string().optional().describe("User's original question."),
      mode: z.enum(["rate", "pick"]).optional().describe("'rate' (1-5) or 'pick' (direct select)."),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "句读Dou · ReplyAnchor" },
          { type: "global", title: "句读Dou · ReplyAnchor" },
        ],
      },
    },
  },
  async (args = {}, extra) => {
    const state = loadState();
    if (args.mode === "rate" || args.mode === "pick") {
      state.settings.mode = args.mode;
    }

    const conversations = await listAllConversations(true);
    let replies = [];

    if (args.text && args.text.trim()) {
      const cleanText = args.text.replace(/\r\n/g, "\n").trim();
      const id = crypto
        .createHash("sha256")
        .update(cleanText.slice(0, 600) + "|" + cleanText.length)
        .digest("hex")
        .slice(0, 16);

      const existing =
        state.activeSession?.id === id
          ? state.activeSession
          : state.history.find((h) => h.id === id);

      state.activeSession = {
        id,
        convId: extractConvIdFromExtra(extra) || state.activeSession?.convId || "",
        stepIndex: -1,
        title: args.title?.trim() || existing?.title || "AI 回答审阅",
        prompt: args.prompt?.trim() || existing?.prompt || "",
        text: cleanText,
        annotations: existing?.annotations ?? [],
        updatedAt: Date.now(),
      };
      upsertHistory(state, state.activeSession);
      saveState(state);
      if (state.activeSession.convId) {
        replies = listRepliesInConversation(state.activeSession.convId);
      }
    } else if (conversations.length) {
      // Auto-detect owning conversation if host passed it in extra._meta, otherwise newest conversation
      const hintConv = extractConvIdFromExtra(extra);
      const targetConv =
        conversations.find((c) => c.convId === hintConv) || conversations[0];
      replies = listRepliesInConversation(targetConv.convId);
      if (replies.length) {
        const loaded = loadReplyByKey(
          targetConv.convId,
          replies[0].stepIndex,
          targetConv.title,
        );
        if (loaded) {
          const existing =
            state.activeSession?.id === loaded.id
              ? state.activeSession
              : state.history.find((h) => h.id === loaded.id);
          state.activeSession = {
            ...loaded,
            annotations: existing?.annotations ?? [],
          };
          upsertHistory(state, state.activeSession);
          saveState(state);
        }
      }
    }

    return {
      content: [
        {
          type: "text",
          text: `已打开「句读Dou · ReplyAnchor」审阅面板（已索引 ${conversations.length} 个本地对话，可毫秒切换任意历史回答）。`,
        },
      ],
      structuredContent: {
        session: state.activeSession,
        settings: state.settings,
        conversations,
        replies,
        historyCount: state.history.length,
      },
    };
  },
);

server.registerTool(
  "replyanchor_get_settings",
  {
    title: "Get ReplyAnchor Settings & Preferences",
    description: "Retrieve the user's ReplyAnchor preferences and recent positive/negative clause anchors.",
    inputSchema: {},
  },
  async () => {
    const state = loadState();
    const summary = buildPreferenceSummary(state);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              mode: state.settings.mode,
              granularity: state.settings.granularity,
              recentLikes: summary.likes,
              recentDislikes: summary.dislikes,
              savedSessions: state.history.length,
            },
            null,
            2,
          ),
        },
      ],
      structuredContent: {
        settings: state.settings,
        summary,
        savedSessions: state.history.length,
      },
    };
  },
);

// App-only: list ALL conversations (up to 80) + optionally refresh the active conversation's replies!
server.registerTool(
  "replyanchor_list_conversations",
  {
    title: "List All Local Conversations",
    description: "App-only fast list of all local conversations with real sidebar titles.",
    inputSchema: {
      activeConvId: z.string().optional(),
      reloadLatestInActive: z.boolean().optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (args = {}) => {
    const state = loadState();
    const conversations = await listAllConversations(true);
    const targetConvId =
      args.activeConvId ||
      state.activeSession?.convId ||
      conversations[0]?.convId ||
      "";
    const convMeta = conversations.find((c) => c.convId === targetConvId);
    const replies = targetConvId ? listRepliesInConversation(targetConvId) : [];

    let session = null;
    if (args.reloadLatestInActive && replies.length) {
      const loaded = loadReplyByKey(
        targetConvId,
        replies[0].stepIndex,
        convMeta?.title || "",
      );
      if (loaded) {
        const existing =
          state.activeSession?.id === loaded.id
            ? state.activeSession
            : state.history.find((h) => h.id === loaded.id);
        session = { ...loaded, annotations: existing?.annotations ?? [] };
        state.activeSession = session;
        upsertHistory(state, session);
        saveState(state);
      }
    }

    return {
      content: [{ type: "text", text: "ok" }],
      structuredContent: { conversations, replies, session },
    };
  },
);

// App-only: switch to ANY conversation (old or new) in ~15ms and load its latest reply!
server.registerTool(
  "replyanchor_select_conversation",
  {
    title: "Select Conversation",
    description: "App-only instant switcher to any historical conversation and its latest AI reply.",
    inputSchema: {
      convId: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ convId }) => {
    const state = loadState();
    const conversations = await listAllConversations(false);
    const convMeta = conversations.find((c) => c.convId === convId);
    const replies = listRepliesInConversation(convId);
    if (!replies.length) {
      return {
        content: [{ type: "text", text: "empty" }],
        structuredContent: { ok: false, error: "该对话中暂无 AI 文字回答", replies: [] },
      };
    }
    const loaded = loadReplyByKey(
      convId,
      replies[0].stepIndex,
      convMeta?.title || "",
    );
    if (!loaded) {
      return {
        content: [{ type: "text", text: "not_found" }],
        structuredContent: { ok: false, error: "读取该对话失败", replies },
      };
    }
    const existing =
      state.activeSession?.id === loaded.id
        ? state.activeSession
        : state.history.find((h) => h.id === loaded.id);
    const session = { ...loaded, annotations: existing?.annotations ?? [] };
    state.activeSession = session;
    upsertHistory(state, session);
    saveState(state);

    return {
      content: [{ type: "text", text: "ok" }],
      structuredContent: { ok: true, replies, session },
    };
  },
);

// App-only: load ANY specific earlier reply inside the selected conversation in ~10ms!
server.registerTool(
  "replyanchor_load_reply",
  {
    title: "Load Specific AI Reply",
    description: "App-only instant loader for a specific conversation reply by convId and stepIndex.",
    inputSchema: {
      convId: z.string(),
      stepIndex: z.number(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ convId, stepIndex }) => {
    const state = loadState();
    const conversations = await listAllConversations(false);
    const convMeta = conversations.find((c) => c.convId === convId);
    const loaded = loadReplyByKey(convId, stepIndex, convMeta?.title || "");
    if (!loaded) {
      return {
        content: [{ type: "text", text: "not_found" }],
        structuredContent: { ok: false, error: "未找到该条回答记录" },
      };
    }
    const existing =
      state.activeSession?.id === loaded.id
        ? state.activeSession
        : state.history.find((h) => h.id === loaded.id);
    const session = { ...loaded, annotations: existing?.annotations ?? [] };
    state.activeSession = session;
    upsertHistory(state, session);
    saveState(state);
    return {
      content: [{ type: "text", text: "loaded" }],
      structuredContent: { ok: true, session },
    };
  },
);

server.registerTool(
  "replyanchor_save_state",
  {
    title: "Save ReplyAnchor UI State",
    description: "App-only tool to eagerly persist annotations, settings, or pasted text.",
    inputSchema: {
      settings: z
        .object({
          autoReview: z.boolean().optional(),
          mode: z.enum(["rate", "pick"]).optional(),
          granularity: z.enum(["clause", "sentence"]).optional(),
        })
        .optional(),
      session: z
        .object({
          id: z.string(),
          convId: z.string().optional(),
          stepIndex: z.number().optional(),
          title: z.string().optional(),
          prompt: z.string().optional(),
          text: z.string(),
          annotations: z.array(
            z.object({
              id: z.string(),
              start: z.number(),
              end: z.number(),
              segment: z.string(),
              kind: z.enum(["rate", "pick"]),
              score: z.number().min(1).max(5).optional(),
              timestamp: z.number(),
            }),
          ),
        })
        .optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (args = {}) => {
    const state = loadState();
    if (args.settings) state.settings = { ...state.settings, ...args.settings };
    if (args.session) {
      state.activeSession = {
        ...args.session,
        convId: args.session.convId ?? state.activeSession?.convId ?? "",
        stepIndex: args.session.stepIndex ?? state.activeSession?.stepIndex ?? -1,
        title: args.session.title || state.activeSession?.title || "AI 回答审阅",
        prompt: args.session.prompt ?? state.activeSession?.prompt ?? "",
        updatedAt: Date.now(),
      };
      upsertHistory(state, state.activeSession);
    }
    saveState(state);
    return {
      content: [{ type: "text", text: "saved" }],
      structuredContent: {
        ok: true,
        settings: state.settings,
        historyCount: state.history.length,
      },
    };
  },
);

server.registerTool(
  "replyanchor_export_jsonl",
  {
    title: "Export Preference JSONL",
    description: "App-only tool to generate DPO/RLHF preference JSONL from saved sessions.",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => {
    const state = loadState();
    const lines = buildJsonl(state);
    return {
      content: [{ type: "text", text: lines.join("\n") }],
      structuredContent: { count: lines.length, jsonl: lines.join("\n") },
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
