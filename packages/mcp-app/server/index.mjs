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
    text: "不必全盘接受，逐句定义你想要的答案。\n\n你可以点击任意分句进行 1–5 分矿石色标评分，也可以切换为「直选带入」免评分批量多选；拖选任意单个词语还可以独立打分或局部取消。\n\n每次筛选高亮都会自动附带到下一轮上下文，也可以点底部按钮一键发回对话，让 AI 按你的偏好直接输出下一轮。",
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
    // Fallback to default state if corrupted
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
    title: session.title || "未命名回答",
    prompt: session.prompt || "",
    text: session.text,
    annotations: session.annotations || [],
    updatedAt: Date.now(),
  };
  if (idx >= 0) state.history[idx] = snapshot;
  else state.history.unshift(snapshot);
  if (state.history.length > 50) state.history.length = 50;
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
  return {
    likes: likes.slice(0, 12),
    dislikes: dislikes.slice(0, 12),
  };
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
  {
    name: "replyanchor",
    version: "2.0.0",
  },
  {
    capabilities: {
      resources: {},
      tools: {},
    },
  },
);

// 1. Register the self-contained MCP App UI resource
server.registerResource(
  "replyanchor-ui",
  APP_URI,
  {
    title: "句读Dou · ReplyAnchor Interactive Reviewer",
    description: "Interactive clause-level highlighting, 1–5 scoring, and batch-pick UI",
    mimeType: "text/html;profile=mcp-app",
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const html = fs.existsSync(APP_HTML_PATH)
      ? fs.readFileSync(APP_HTML_PATH, "utf8")
      : "<!doctype html><html><body><p>ReplyAnchor UI not built. Run npm run build:ui.</p></body></html>";
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: "text/html;profile=mcp-app",
          text: html,
        },
      ],
    };
  },
);

// 2. Main tool (inline + side pane + global sidebar entrypoints)
server.registerTool(
  "replyanchor_open",
  {
    title: "句读Dou · ReplyAnchor",
    description:
      "Open the interactive ReplyAnchor (句读Dou) clause-highlighting and 1–5 rating panel with an AI response so the user can filter, color-mark, and auto-attach preferences to the next turn. All arguments are optional.",
    inputSchema: {
      text: z
        .string()
        .optional()
        .describe("The full AI response text to dissect into clauses for user review."),
      title: z
        .string()
        .optional()
        .describe("Short title for this review session."),
      prompt: z
        .string()
        .optional()
        .describe("The user's original question or task prompt."),
      mode: z
        .enum(["rate", "pick"])
        .optional()
        .describe("Optional initial mode: 'rate' (1-5 scoring) or 'pick' (direct batch select)."),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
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
    }

    return {
      content: [
        {
          type: "text",
          text: `已打开「句读Dou · ReplyAnchor」审阅面板（当前模式：${state.settings.mode === "rate" ? "1–5分评分批注" : "直选带入"}）。请直接在面板中点选或划词高亮，筛选结果会自动附带到下一轮上下文。`,
        },
      ],
      structuredContent: {
        session: state.activeSession,
        settings: state.settings,
        historyCount: state.history.length,
      },
    };
  },
);

// 3. Settings & preference reader tool (lets the AI check the Auto-Review switch!)
server.registerTool(
  "replyanchor_get_settings",
  {
    title: "Get ReplyAnchor Settings & Preferences",
    description:
      "Check whether the user's ReplyAnchor Auto-Review switch is enabled and retrieve their recent positive/negative clause preferences.",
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
              autoReview: state.settings.autoReview,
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

// 4. App-only persistence tool (called eagerly by the UI on every click/toggle)
server.registerTool(
  "replyanchor_save_state",
  {
    title: "Save ReplyAnchor UI State",
    description: "App-only tool to eagerly persist annotations, settings, or custom pasted text.",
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
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  async (args = {}) => {
    const state = loadState();
    if (args.settings) {
      state.settings = { ...state.settings, ...args.settings };
    }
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
      structuredContent: {
        ok: true,
        settings: state.settings,
        historyCount: state.history.length,
      },
    };
  },
);

// 5. App-only JSONL export tool
server.registerTool(
  "replyanchor_export_jsonl",
  {
    title: "Export Preference JSONL",
    description: "App-only tool to generate DPO/RLHF preference JSONL from saved sessions.",
    inputSchema: {},
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  async () => {
    const state = loadState();
    const lines = buildJsonl(state);
    return {
      content: [{ type: "text", text: lines.join("\n") }],
      structuredContent: {
        count: lines.length,
        jsonl: lines.join("\n"),
      },
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
