<div align="center">

<img src="docs/assets/hero-shishuo.jpg" alt="句读Dou · ReplyAnchor — 师说" width="540" />

# ReplyAnchor · 句读Dou

**Your AI. Your Judgment.**  
*“句读之不知，惑之不解” — An open-source, human-in-the-loop preference layer for LLMs.*

[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-111319?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![MCP Apps](https://img.shields.io/badge/MCP%20Apps-SEP--1865-3B5BDB?style=flat-square)](packages/mcp-app)
[![Platforms](https://img.shields.io/badge/LLM%20Platforms-10%20Web%20%2B%20Desktop%20MCP-059669?style=flat-square)](#supported-platforms)
[![Release](https://img.shields.io/badge/Version-v2.1.0-6366F1?style=flat-square)](../../releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F172A?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README_ZH.md)

</div>

---

> **Every feedback brings AI closer to your intent.**  
> Instead of accepting or regenerating an entire AI answer, **ReplyAnchor (句读Dou)** lets you dissect any LLM response down to clauses or individual words, mark what you love and what misses the mark with persistent mineral color highlights, and automatically anchor your preferences into the very next turn.

## Two Ways to Run ReplyAnchor

| Form Factor | Best For | Experience |
| --- | --- | --- |
| **1. Browser Extension & Desktop PWA** (`src/`) | **ChatGPT, Claude, DeepSeek, Gemini, Kimi, Doubao, Qwen, Grok, Perplexity, Yuanbao** | Zero-DOM-mutation in-place color highlights directly on AI responses + live composer sync. Install any AI site as a **Chrome/Edge Standalone Desktop App (PWA)** to get a native desktop window with full ReplyAnchor support! |
| **2. In-App MCP App + Skill Plugin** (`packages/mcp-app/`) | **Antigravity, Claude Desktop, VS Code** (SEP-1865 MCP Apps) | Native side-pane / inline reviewer inside your AI software: dual-dropdown instant switcher across **all historical conversations & turns**, `Ctrl+V` instant import, live `updateModelContext` attachment, and one-click next-turn generation. |

## Preview

<p align="center">
  <img src="docs/assets/demo-rate.png" alt="ReplyAnchor In-Page Clause Rating & Live Composer Sync" width="76%" />
  &nbsp;&nbsp;
  <img src="docs/assets/popup.png" alt="ReplyAnchor Extension Popup" width="21%" />
</p>

## Core Features

- **Full-Format Disassembly**: Works across paragraphs, headings, bullet lists, tables, code blocks, progress checklists, image cards, and even inline editable ChatGPT Canvas/ProseMirror cards.
- **Clause & Word-Level Precision**: Splits automatically by clauses (commas/semicolons/periods) or full sentences. Drag-select any phrase or single word to score it independently — or click **`✂`** to carve out partial text from an existing highlight.
- **1–5 Mineral Color Rating Scale**:
  - `1` Cinnabar Rose — Completely off / wrong
  - `2` Terracotta Amber — Weak / off-target
  - `3` Ochre Champagne — Neutral / acceptable
  - `4` Celadon Sage — Good / aligned
  - `5` Malachite Emerald — Spot-on / loved
  - Unrated text stays clean black-on-white and is explicitly communicated to the model as normal.
- **Persistent Zero-DOM-Mutation Highlights**: Powered by the browser-native [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API). Highlights stay colored after closing the toolbar and automatically restore from local IndexedDB after `F5` reload.
- **Live Next-Turn Composer Sync**: Every rating or direct pick immediately updates your chat input box in-place (with zero duplication and zero scroll jumping), preserving anything you type below it.
- **Two Effortless Modes**:
  - **Rate & Annotate (`评分批注`)**: Score clauses `1–5` with inline rationale sent to the next turn.
  - **Direct Batch Pick (`直选带入`)**: Skip scoring — click any clauses to multi-select in Prussian Sapphire and inject them with an automatic endorsement prompt.
- **DPO / RLHF Preference Dataset Export**: Export your locally collected `(prompt, chosen, rejected)` pairs as standard `.jsonl` in one click.

## Supported Platforms

| Platform | Provider | Supported Hosts |
| --- | --- | --- |
| **ChatGPT** | OpenAI | `chatgpt.com`, `chat.openai.com` |
| **Claude** | Anthropic | `claude.ai` |
| **DeepSeek** | DeepSeek | `chat.deepseek.com` |
| **Gemini** | Google | `gemini.google.com` |
| **Kimi** | Moonshot AI | `kimi.com`, `www.kimi.com`, `kimi.moonshot.cn` |
| **Doubao (豆包)** | ByteDance | `www.doubao.com`, `doubao.com` |
| **Qwen (通义千问)** | Alibaba Cloud | `chat.qwen.ai`, `tongyi.aliyun.com`, `qianwen.aliyun.com` |
| **Grok** | xAI | `grok.com` |
| **Perplexity** | Perplexity | `www.perplexity.ai`, `perplexity.ai` |
| **Yuanbao (腾讯元宝)** | Tencent | `yuanbao.tencent.com` |

---

## Installation

### 1. Browser Extension (Chrome / Edge / Brave / Arc)

**Option A — Prebuilt Release (Recommended):**
1. Download `replyanchor-*-chrome.zip` from [GitHub Releases](../../releases) and unzip it.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Refresh (`F5`) any supported AI chat tab and click **`✦ 拆解`** under any response.

**Option B — Build from Source:**
```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd Replay-Anchor
npm install
npm run build
```
Then load `.output/chrome-mv3` via **Load unpacked**.

> **Desktop App Tip (Standalone ChatGPT / Claude / DeepSeek Window):**  
> Closed desktop clients don't expose browser extension APIs. To get a clean standalone desktop app window *with* full ReplyAnchor highlights, open `chatgpt.com` (or `claude.ai`) in Edge/Chrome → **Menu → Apps → Install this site as an app**.

### 2. In-App MCP App + Skill Plugin (Antigravity / Claude Desktop / VS Code)

**Antigravity — 1-Command Install:**

- **Windows (PowerShell):**
  ```powershell
  git clone https://github.com/tangshuo328/Replay-Anchor.git
  cd Replay-Anchor
  .\scripts\install-antigravity.ps1
  ```
- **macOS / Linux:**
  ```bash
  git clone https://github.com/tangshuo328/Replay-Anchor.git
  cd Replay-Anchor
  bash ./scripts/install-antigravity.sh
  ```

Then open the **side pane `+` menu** or **left sidebar** in Antigravity and click **「句读Dou · ReplyAnchor」**!  
For Claude Desktop / VS Code manual setup, see [`packages/mcp-app/README.md`](packages/mcp-app/README.md).

## Keyboard Shortcuts

While a clause is selected in **Rate & Annotate** mode:

| Key | Action |
| --- | --- |
| `1` – `5` | Assign score `1` to `5` (press same key again to clear) |
| `←` / `→` | Move to previous / next clause |
| `Backspace` / `Delete` | Remove mark from current clause |
| `Esc` | Dismiss popover / exit disassembly mode |

## Privacy & Local-First Architecture

- **100% Local**: Zero telemetry, zero analytics, zero external servers, zero API keys required.
- **Local Data Sovereignty**: All annotations and preference datasets live strictly inside your local browser IndexedDB (`Dexie`) or local plugin data directory.

## License

Released under the [MIT License](LICENSE).
