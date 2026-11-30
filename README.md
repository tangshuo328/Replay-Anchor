<div align="center">

<img src="docs/assets/hero-shishuo.jpg" alt="句读Dou · ReplyAnchor — 师说" width="540" />

# ReplyAnchor · 句读Dou

**Your AI. Your Judgment.**  
*“句读之不知，惑之不解” — An open-source, human-in-the-loop preference layer for LLMs.*

[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-111319?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3B5BDB?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WXT](https://img.shields.io/badge/Built%20with-WXT-0F172A?style=flat-square)](https://wxt.dev/)
[![Platforms](https://img.shields.io/badge/LLM%20Platforms-10%20Supported-059669?style=flat-square)](#supported-platforms)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366F1?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README_ZH.md)

</div>

---

> **Every feedback brings AI closer to your intent.**  
> Instead of accepting or regenerating an entire AI answer, **ReplyAnchor (句读Dou)** lets you dissect any LLM response down to clauses or individual words, mark what you love and what misses the mark with persistent mineral color highlights, and automatically anchor your preferences into the very next turn.

## Preview

<p align="center">
  <img src="docs/assets/demo-rate.png" alt="ReplyAnchor In-Page Clause Rating & Live Composer Sync" width="76%" />
  &nbsp;&nbsp;
  <img src="docs/assets/popup.png" alt="ReplyAnchor Extension Popup" width="21%" />
</p>

## Why ReplyAnchor?

LLMs rarely produce responses that are 100% right or 100% wrong. Today's chat interfaces only offer coarse message-level thumbs up/down — forcing you to re-explain in prose which parts to keep and which parts to drop.

**ReplyAnchor** introduces a lightweight, **human-in-the-loop preference layer** directly inside the AI web interfaces you already use:

- **Full-Format Disassembly**: Works across paragraphs, headings, bullet lists, tables, code blocks, progress checklists, image cards, and even inline editable Canvas/ProseMirror cards.
- **Clause & Word-Level Precision**: Splits automatically by clauses (commas/semicolons/periods) or full sentences. Drag-select any phrase or single word to score it independently — or click **`✂`** to carve out partial text from an existing highlight.
- **1–5 Mineral Color Rating Scale**:
  - `1` Cinnabar Rose — Completely off / wrong
  - `2` Terracotta Amber — Weak / off-target
  - `3` Ochre Champagne — Neutral / acceptable
  - `4` Celadon Sage — Good / aligned
  - `5` Malachite Emerald — Spot-on / loved
  - Unrated text stays clean black-on-white and is explicitly communicated to the model as normal.
- **Persistent Zero-DOM-Mutation Highlights**: Powered by the browser-native [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API). Highlights stay colored after closing the toolbar and automatically restore from local IndexedDB after `F5` reload — without ever breaking host React/ProseMirror trees.
- **Live Next-Turn Composer Sync**: Every rating or direct pick immediately updates your chat input box in-place (with zero duplication and zero scroll jumping), preserving anything you type below it.
- **Two Effortless Modes**:
  - **Rate & Annotate (`评分批注`)**: Score clauses `1–5` with inline rationale sent to the next turn.
  - **Direct Batch Pick (`直选带入`)**: Skip scoring — click any clauses to multi-select in Prussian Sapphire and inject them with an automatic endorsement prompt.
- **DPO / RLHF Preference Dataset Export**: Export your locally collected `(prompt, chosen, rejected)` pairs as standard `.jsonl` in one click.

## Supported Platforms

ReplyAnchor ships with 10 built-in platform adapters and a universal container/composer fallback engine:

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

Want another platform? Adding a new adapter takes ~15 lines in [`src/adapters/platforms.ts`](src/adapters/platforms.ts) — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Installation

### Option A: Download Prebuilt Release (Recommended)
1. Download the latest `replyanchor-*-chrome.zip` from [GitHub Releases](../../releases) and unzip it.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Refresh (`F5`) any supported AI chat tab and click **`✦ 拆解`** under any response — or click the ReplyAnchor toolbar icon.

### Option B: Build from Source
```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd replyanchor
npm install
npm run build
```
Then load `.output/chrome-mv3` via **Load unpacked** in Chrome/Edge.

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
- **Local IndexedDB Storage**: All annotations and preference datasets live strictly inside your browser's local IndexedDB (`Dexie`) and `chrome.storage.local`.
- **Minimal Permissions**: Only requests `storage` permission.

## Roadmap

- [x] Full-DOM clause & word-level disassembly across rich cards & editable Canvas blocks
- [x] Persistent CSS Custom Highlight API mineral color annotations + IndexedDB restoration
- [x] Live in-place composer sync with zero scroll-jump & dual modes (Rate + Batch Pick)
- [x] 10 mainstream LLM web platforms supported out of the box
- [x] One-click DPO/RLHF `.jsonl` preference export
- [ ] Cross-session personal preference memory profiles
- [ ] Cross-model preference sync & exportable system-prompt distillation
- [ ] Chrome Web Store & Edge Add-ons official listing

## Contributing

Contributions, bug reports, and new platform adapters are warmly welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

## License

Released under the [MIT License](LICENSE).
