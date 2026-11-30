import fs from "node:fs";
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
  const dir = raw && !raw.includes("${PLUGIN_DATA}") ? raw : path.join(__dirname, ".data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const DATA_DIR = resolveDataDir();
const STATE_FILE = path.join(DATA_DIR, "state.json");
const BRAIN_DIR = path.resolve(DATA_DIR, "..", "..", "brain");

const DEFAULT_STATE = {
  settings: {
    autoReview: false,
    mode: "rate",
    granularity: "clause",
  },
  activeSession: {
    id: "welcome",
    title: "句读Dou · ReplyAnchor 审阅台",
    prompt: "",
    text: "不必全盘接受，逐句定义你想要的答案。\n\n你可以点上方「选择回答」下拉菜单或「↻ 同步最新」瞬间载入任意对话的 AI 回答（毫秒级、零等待），也可以按 Ctrl+V 粘贴任意文本开始逐句拆解与 1–5 分矿石色标标注。",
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
    title: session.title || "AI 回答审阅",
    prompt: session.prompt || "",
    text: session.text,
    annotations: session.annotations || [],
    updatedAt: Date.now(),
  };
  if (idx >= 0) state.history[idx] = snapshot;
  else state.history.unshift(snapshot);
  if (state.history.length > 60) state.history.length = 60;
}

/**
 * Reads the last N bytes of a file quickly so scanning even large transcripts takes < 2ms.
 */
function readTailUtf8(filePath, maxBytes = 256 * 1024) {
  const stat = fs.statSync(filePath);
  if (stat.size <= maxBytes) {
    return fs.readFileSync(filePath, "utf8");
  }
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes);
    fs.readSync(fd, buf, 0, maxBytes, stat.size - maxBytes);
    const text = buf.toString("utf8");
    const firstNl = text.indexOf("\n");
    return firstNl >= 0 ? text.slice(firstNl + 1) : text;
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
      // Skip partial/malformed lines
    }
  }
  return rows;
}

function getFullContentIfTruncated(convDir, stepIndex, compactRow) {
  let text = typeof compactRow.content === "string" ? compactRow.content : "";
  const truncated = Array.isArray(compactRow.truncated_fields)
    ? compactRow.truncated_fields
    : [];
  if (truncated.includes("content")) {
    const fullPath = path.join(convDir, ".system_generated", "logs", "transcript_full.jsonl");
    if (fs.existsSync(fullPath)) {
      const fullRows = parseJsonlLines(fs.readFileSync(fullPath, "utf8"));
      const match = fullRows.find((r) => r.step_index === stepIndex && typeof r.content === "string");
      if (match?.content) text = match.content;
    }
  }
  return text.replace(/\r\n/g, "\n").trim();
}

function compactSnippet(s, max = 38) {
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

/**
 * Instant (<15ms) local scan of recent Antigravity conversation transcripts.
 * Zero LLM round-trip, zero token cost, zero manual refresh!
 */
function scanRecentReplies(limit = 14) {
  if (!fs.existsSync(BRAIN_DIR)) return [];
  let dirs = [];
  try {
    for (const entry of fs.readdirSync(BRAIN_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const logPath = path.join(BRAIN_DIR, entry.name, ".system_generated", "logs", "transcript.jsonl");
      if (!fs.existsSync(logPath)) continue;
      const stat = fs.statSync(logPath);
      dirs.push({ convId: entry.name, convDir: path.join(BRAIN_DIR, entry.name), logPath, mtimeMs: stat.mtimeMs });
    }
  } catch {
    return [];
  }

  dirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
  dirs = dirs.slice(0, 12);

  const items = [];
  for (const d of dirs) {
    try {
      const rows = parseJsonlLines(readTailUtf8(d.logPath, 260 * 1024));
      let lastUser = "";
      const convReplies = [];
      for (const r of rows) {
        if (r.type === "USER_INPUT" && typeof r.content === "string" && r.content.trim()) {
          lastUser = r.content.trim();
        } else if (
          r.type === "PLANNER_RESPONSE" &&
          typeof r.content === "string" &&
          r.content.trim().length >= 12
        ) {
          convReplies.push({
            convId: d.convId,
            stepIndex: r.step_index,
            createdAt: r.created_at ? Date.parse(r.created_at) || d.mtimeMs : d.mtimeMs,
            prompt: compactSnippet(lastUser, 26),
            preview: compactSnippet(r.content, 44),
            hasTruncated: Array.isArray(r.truncated_fields) && r.truncated_fields.includes("content"),
          });
        }
      }
      // Keep up to the 2 most recent replies per conversation
      for (const rep of convReplies.slice(-2).reverse()) {
        items.push(rep);
      }
    } catch {
      // Skip unreadable transcript
    }
  }

  items.sort((a, b) => b.createdAt - a.createdAt);
  return items.slice(0, limit);
}

function loadReplyByKey(convId, stepIndex) {
  if (!convId || !/^[a-zA-Z0-9_-]+$/.test(convId)) return null;
  const convDir = path.join(BRAIN_DIR, convId);
  const logPath = path.join(convDir, ".system_generated", "logs", "transcript.jsonl");
  if (!fs.existsSync(logPath)) return null;

  const rows = parseJsonlLines(readTailUtf8(logPath, 512 * 1024));
  let targetRow = null;
  let lastUser = "";
  let promptForTarget = "";

  for (const r of rows) {
    if (r.type === "USER_INPUT" && typeof r.content === "string" && r.content.trim()) {
      lastUser = r.content.trim();
    }
    if (r.type === "PLANNER_RESPONSE" && r.step_index === stepIndex) {
      targetRow = r;
      promptForTarget = lastUser;
      break;
    }
  }
  if (!targetRow) {
    // Fallback to scanning full file if stepIndex was older than tail window
    const allRows = parseJsonlLines(fs.readFileSync(logPath, "utf8"));
    for (const r of allRows) {
      if (r.type === "USER_INPUT" && typeof r.content === "string" && r.content.trim()) {
        lastUser = r.content.trim();
      }
      if (r.type === "PLANNER_RESPONSE" && r.step_index === stepIndex) {
        targetRow = r;
        promptForTarget = lastUser;
        break;
      }
    }
  }
  if (!targetRow) return null;

  const text = getFullContentIfTruncated(convDir, stepIndex, targetRow);
  if (!text) return null;
  return {
    id: `${convId}:${stepIndex}`,
    title: compactSnippet(promptForTarget || text, 30) || "AI 回答审阅",
    prompt: promptForTarget,
    text,
    updatedAt: targetRow.created_at ? Date.parse(targetRow.created_at) || Date.now() : Date.now(),
  };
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
    description: "Interactive clause-level highlighting, 1–5 scoring, and batch-pick UI",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.existsSync(APP_HTML_PATH)
      ? fs.readFileSync(APP_HTML_PATH, "utf8")
      : "<!doctype html><html><body><p>ReplyAnchor UI not built. Run npm run build:ui.</p></body></html>";
    return {
      contents: [{ uri: APP_URI, mimeType: "text/html;profile=mcp-app", text: html }],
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
  async (args = {}) => {
    const state = loadState();
    if (args.mode === "rate" || args.mode === "pick") {
      state.settings.mode = args.mode;
    }

    const recentReplies = scanRecentReplies(14);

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
        title: args.title?.trim() || existing?.title || "AI 回答审阅",
        prompt: args.prompt?.trim() || existing?.prompt || "",
        text: cleanText,
        annotations: existing?.annotations ?? [],
        updatedAt: Date.now(),
      };
      upsertHistory(state, state.activeSession);
      saveState(state);
    } else if (recentReplies.length) {
      // Launched directly from side pane "+" menu with {}: auto-load the newest AI reply instantly!
      const newest = recentReplies[0];
      const loaded = loadReplyByKey(newest.convId, newest.stepIndex);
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

    return {
      content: [
        {
          type: "text",
          text: `已打开「句读Dou · ReplyAnchor」审阅面板（当前模式：${state.settings.mode === "rate" ? "1–5分评分批注" : "直选带入"}）。`,
        },
      ],
      structuredContent: {
        session: state.activeSession,
        settings: state.settings,
        recentReplies,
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
      structuredContent: { settings: state.settings, summary, savedSessions: state.history.length },
    };
  },
);

// App-only: instant (<15ms) list of recent replies across all conversations
server.registerTool(
  "replyanchor_list_recent",
  {
    title: "List Recent AI Replies",
    description: "App-only instant local scan of recent AI replies across conversations.",
    inputSchema: {
      loadNewest: z.boolean().optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (args = {}) => {
    const state = loadState();
    const recentReplies = scanRecentReplies(14);
    let session = null;
    if (args.loadNewest && recentReplies.length) {
      const loaded = loadReplyByKey(recentReplies[0].convId, recentReplies[0].stepIndex);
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
      structuredContent: { recentReplies, session },
    };
  },
);

// App-only: instant (<10ms) load of any selected conversation reply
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
    const loaded = loadReplyByKey(convId, stepIndex);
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
        title: args.session.title || state.activeSession?.title || "AI 回答审阅",
        prompt: args.session.prompt ?? state.activeSession?.prompt ?? "",
        updatedAt: Date.now(),
      };
      upsertHistory(state, state.activeSession);
    }
    saveState(state);
    return {
      content: [{ type: "text", text: "saved" }],
      structuredContent: { ok: true, settings: state.settings, historyCount: state.history.length },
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
