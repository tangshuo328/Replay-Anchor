import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const bundled = await esbuild.build({
  entryPoints: [path.join(__dirname, "ui-src.js")],
  bundle: true,
  format: "esm",
  minify: true,
  write: false,
  target: ["chrome115"],
});

const jsCode = bundled.outputFiles[0].text.replace(/<\/script>/gi, "<\\/script>");

const css = `
:root {
  --ra-bg: var(--color-background-primary, #f7f7f9);
  --ra-card: var(--color-background-secondary, #ffffff);
  --ra-subtle: var(--color-background-tertiary, #f1f5f9);
  --ra-fg: var(--color-text-primary, #0f172a);
  --ra-muted: var(--color-text-secondary, #64748b);
  --ra-border: var(--color-border-primary, rgba(15, 23, 42, 0.1));
  --ra-accent: #3b5bdb;
  --ra-obsidian: #14171f;
}
[data-theme="dark"] {
  --ra-bg: var(--color-background-primary, #111319);
  --ra-card: var(--color-background-secondary, #181c26);
  --ra-subtle: var(--color-background-tertiary, #222736);
  --ra-fg: var(--color-text-primary, #f1f5f9);
  --ra-muted: var(--color-text-secondary, #94a3b8);
  --ra-border: var(--color-border-primary, rgba(255, 255, 255, 0.1));
  --ra-obsidian: #3b5bdb;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--ra-bg);
  color: var(--ra-fg);
  font: 13.5px/1.6 var(--font-sans, "PingFang SC", "Inter", "Microsoft YaHei", system-ui, sans-serif);
}
button { font: inherit; cursor: pointer; border: none; background: transparent; color: inherit; }
button:disabled { opacity: 0.4; cursor: not-allowed; }
.ra-wrap { display: flex; flex-direction: column; height: 100vh; max-width: 960px; margin: 0 auto; padding: 12px 14px 14px; gap: 10px; overflow: hidden; }
.ra-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; border-radius: 13px; background: var(--ra-card); border: 1px solid var(--ra-border); }
.ra-brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
.ra-logo { width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(145deg,#1e2230,#0b0d13); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ra-en { font-size: 10.5px; font-weight: 650; color: #3b5bdb; background: rgba(59,91,219,0.12); padding: 1px 7px; border-radius: 999px; }
.ra-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.ra-seg { display: inline-flex; padding: 2px; border-radius: 999px; background: var(--ra-subtle); }
.ra-seg button { padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 550; color: var(--ra-muted); }
.ra-seg button.is-active { background: var(--ra-card); color: var(--ra-fg); font-weight: 650; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
.ra-auto-btn { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--ra-border); font-size: 11.5px; font-weight: 550; color: var(--ra-muted); background: var(--ra-card); }
.ra-auto-btn .dot { width: 7px; height: 7px; border-radius: 999px; background: #94a3b8; }
.ra-auto-btn.is-on { border-color: #3b5bdb; color: #3b5bdb; background: rgba(59,91,219,0.08); }
.ra-auto-btn.is-on .dot { background: #3b5bdb; box-shadow: 0 0 0 3px rgba(59,91,219,0.2); }
.ra-btn-pull { padding: 4px 10px; border-radius: 8px; background: var(--ra-obsidian); color: #f8fafc; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
.ra-btn-pull:hover:not(:disabled) { filter: brightness(1.15); }
.ra-source-bar { display: flex; align-items: center; gap: 7px; padding: 7px 10px; border-radius: 11px; background: var(--ra-card); border: 1px solid var(--ra-border); }
.ra-select { flex: 1; min-width: 0; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--ra-border); background: var(--ra-bg); color: var(--ra-fg); font: inherit; font-size: 12px; outline: none; cursor: pointer; }
.ra-select:focus { border-color: #3b5bdb; }
.ra-btn-mini { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--ra-border); font-size: 11.5px; color: var(--ra-muted); }
.ra-btn-mini:hover { color: var(--ra-fg); border-color: var(--ra-muted); }
.ra-btn-clear { padding: 3px 9px; border-radius: 999px; font-size: 11.5px; color: #be123c; background: rgba(225,29,72,0.1); }
.ra-stage { flex: 1; min-height: 160px; padding: 14px 16px; border-radius: 13px; background: var(--ra-card); border: 1px solid var(--ra-border); line-height: 1.85; font-size: 14px; overflow-y: auto; }
.ra-tok { border-radius: 4px; padding: 1px 0; transition: background 0.12s ease; }
.ra-clause { cursor: pointer; }
.ra-clause:hover { background: rgba(59,91,219,0.09); text-decoration: underline rgba(59,91,219,0.45) 1.5px; text-underline-offset: 3px; }
.ra-active { background: rgba(59,91,219,0.18) !important; text-decoration: underline #3b5bdb 2px !important; text-underline-offset: 3px; }
.ra-s1 { background: rgba(225,29,72,0.20); text-decoration: underline rgba(190,18,60,0.8) 2px; text-underline-offset: 3px; }
.ra-s2 { background: rgba(234,88,12,0.20); text-decoration: underline rgba(194,65,12,0.78) 2px; text-underline-offset: 3px; }
.ra-s3 { background: rgba(202,138,4,0.23); text-decoration: underline rgba(161,98,7,0.75) 2px; text-underline-offset: 3px; }
.ra-s4 { background: rgba(13,148,136,0.22); text-decoration: underline rgba(15,118,110,0.8) 2px; text-underline-offset: 3px; }
.ra-s5 { background: rgba(5,150,105,0.31); text-decoration: underline rgba(4,120,87,0.92) 2px; text-underline-offset: 3px; }
.ra-pick { background: rgba(59,91,219,0.22); text-decoration: underline rgba(59,91,219,0.88) 2px; text-underline-offset: 3px; }
.ra-pop-card, .ra-pop-inline { padding: 11px 13px; border-radius: 12px; background: var(--ra-card); border: 1.5px solid #3b5bdb; box-shadow: 0 10px 28px rgba(15,23,42,0.12); }
.ra-pop-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
.ra-pop-snip { font-size: 12px; font-weight: 600; color: var(--ra-accent); }
.ra-x { width: 22px; height: 22px; border-radius: 6px; font-size: 16px; color: var(--ra-muted); }
.ra-poles { display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; margin-bottom: 6px; }
.ra-neg { color: #be123c; }
.ra-pos { color: #059669; }
.ra-scores { display: grid; grid-template-columns: repeat(5,1fr); gap: 6px; }
.ra-score-btn { display: flex; flex-direction: column; align-items: center; padding: 6px 4px; border-radius: 9px; border: 1.5px solid transparent; }
.ra-score-btn b { font-size: 14px; line-height: 1.1; }
.ra-score-btn span { font-size: 10.5px; }
.ra-score-btn.ra-s1 { background: #fce8e8; color: #9f1239; text-decoration: none; }
.ra-score-btn.ra-s2 { background: #fdf0e4; color: #9a3412; text-decoration: none; }
.ra-score-btn.ra-s3 { background: #faf3dc; color: #854d0e; text-decoration: none; }
.ra-score-btn.ra-s4 { background: #e4f4ee; color: #115e59; text-decoration: none; }
.ra-score-btn.ra-s5 { background: #d1efe5; color: #065f46; text-decoration: none; }
.ra-score-btn.is-selected { border-color: currentColor; box-shadow: 0 0 0 1px currentColor; }
.ra-pop-foot { margin-top: 8px; }
.ra-hint { font-size: 11px; color: var(--ra-muted); }
.ra-carve { padding: 4px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; color: #9f1239; background: #fff1f2; }
.ra-pick-add { padding: 4px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; color: #1e40af; background: #e5eefe; }
.ra-pop-inline { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ra-pop-btns { display: inline-flex; gap: 6px; align-items: center; }
.ra-foot { padding: 10px 12px; border-radius: 13px; background: var(--ra-card); border: 1px solid var(--ra-border); display: flex; flex-direction: column; gap: 8px; }
.ra-foot-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
.ra-badge { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--ra-subtle); color: var(--ra-muted); font-weight: 600; }
.ra-badge.is-live { background: rgba(5,150,105,0.14); color: #059669; }
.ra-preview { margin: 0; padding: 8px 10px; border-radius: 9px; background: var(--ra-subtle); font-size: 12px; line-height: 1.5; white-space: pre-wrap; max-height: 110px; overflow-y: auto; }
.ra-preview.is-empty { color: var(--ra-muted); }
.ra-send-row { display: flex; gap: 8px; align-items: center; }
.ra-followup { flex: 1; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--ra-border); background: var(--ra-bg); color: var(--ra-fg); font: inherit; font-size: 12.5px; outline: none; }
.ra-followup:focus { border-color: #3b5bdb; }
.ra-btn-primary { padding: 7px 14px; border-radius: 9px; background: var(--ra-obsidian); color: #ffffff; font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.ra-btn-ghost { padding: 7px 11px; border-radius: 9px; border: 1px solid var(--ra-border); color: var(--ra-fg); font-size: 12px; font-weight: 550; white-space: nowrap; }
.ra-editor-box { display: flex; flex-direction: column; gap: 8px; }
.ra-editor-box textarea { width: 100%; min-height: 180px; padding: 10px; border-radius: 9px; border: 1px solid var(--ra-border); background: var(--ra-bg); color: var(--ra-fg); font: inherit; resize: vertical; }
.ra-editor-actions { display: flex; justify-content: flex-end; gap: 8px; }
.ra-toast { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); pointer-events: none; padding: 5px 13px; border-radius: 999px; background: rgba(17,19,25,0.92); color: #f8fafc; font-size: 12px; opacity: 0; transition: opacity 0.18s ease; z-index: 999; }
.ra-empty { color: var(--ra-muted); text-align: center; padding: 28px 12px; }
`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>句读Dou · ReplyAnchor</title>
<style>${css}</style>
</head>
<body>
<div class="ra-toast" id="ra-toast"></div>
<div class="ra-wrap">
  <header class="ra-head">
    <div class="ra-brand">
      <span class="ra-logo" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
          <circle cx="12" cy="5.8" r="1.9" stroke="#F8FAFC" stroke-width="1.8"/>
          <path d="M12 7.8V18.2M8.3 10.6H15.7" stroke="#F8FAFC" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M5.6 13.4C5.6 17 8.4 18.8 12 18.8C15.6 18.8 18.4 17 18.4 13.4" stroke="#6366F1" stroke-width="2" stroke-linecap="round"/>
        </svg>
      </span>
      <span>句读Dou</span>
      <span class="ra-en">ReplyAnchor</span>
    </div>
    <div class="ra-controls">
      <div class="ra-seg">
        <button type="button" id="ra-mode-rate" class="is-active">评分批注</button>
        <button type="button" id="ra-mode-pick">直选带入</button>
      </div>
      <div class="ra-seg">
        <button type="button" id="ra-gran-clause" class="is-active">按分句</button>
        <button type="button" id="ra-gran-sentence">按整句</button>
      </div>
      <button type="button" class="ra-btn-mini" id="ra-paste-btn" title="一键读取剪贴板或按 Ctrl+V 粘贴拆解">📋 粘贴</button>
      <button type="button" class="ra-btn-clear" id="ra-clear" style="display:none">清空 (<span id="ra-count">0</span>)</button>
    </div>
  </header>

  <div class="ra-source-bar">
    <select class="ra-select" id="ra-conv-picker" aria-label="选择任意历史对话" style="flex:1.25">
      <option value="">正在加载全部对话…</option>
    </select>
    <select class="ra-select" id="ra-reply-picker" aria-label="选择该对话中的哪一条回答" style="flex:1">
      <option value="">最新回答</option>
    </select>
    <button type="button" class="ra-btn-pull" id="ra-sync-latest" title="同步当前所选对话的最新回答">↻ 同步</button>
  </div>

  <section class="ra-stage" id="ra-stage"></section>
  <div id="ra-pop-slot"></div>

  <footer class="ra-foot">
    <div class="ra-foot-top">
      <strong>下一轮偏好提示词预览</strong>
      <span class="ra-badge" id="ra-sync-badge">待筛选</span>
    </div>
    <pre class="ra-preview is-empty" id="ra-preview"></pre>
    <div class="ra-send-row">
      <input type="text" class="ra-followup" id="ra-followup" placeholder="补充你的下一轮要求（可选，直接回车或点右侧发送）..." />
      <button type="button" class="ra-btn-ghost" id="ra-copy-btn">复制</button>
      <button type="button" class="ra-btn-primary" id="ra-send-btn" disabled>✦ 按筛选自动输出下一轮</button>
    </div>
  </footer>
</div>
<script type="module">${jsCode}</script>
</body>
</html>`;

fs.writeFileSync(path.join(__dirname, "app.html"), html, "utf8");
console.log("BUILT_MCP_APP_HTML:", html.length, "bytes");
