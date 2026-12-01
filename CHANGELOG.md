# Changelog

All notable changes to **ReplyAnchor (句读Dou)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.0] - 2026-12-01

### Added
- **In-App MCP App + Skill Plugin (`packages/mcp-app`, SEP-1865)** for Antigravity, Claude Desktop, and VS Code:
  - **All-Conversations & Per-Turn Dual Switcher**: Instantly lists all local historical conversations with real sidebar titles and lets you switch to any turn/reply in milliseconds with zero LLM round-trip and zero token cost.
  - **One-Click Conversation Sync (`↻ 同步`)**: Syncs the latest reply of the currently selected conversation without jumping to another chat.
  - **Instant Clipboard & Global `Ctrl+V` Import**: Click `📋 粘贴` or press `Ctrl+V` anywhere inside the panel to dissect copied text immediately.
  - **Live Next-Turn Context & Auto-Output**: Automatically attaches highlights via `updateModelContext` and supports one-click next-turn generation via `sendMessage`.
- **One-Command Installers**: Added `scripts/install-antigravity.ps1` (Windows) and `scripts/install-antigravity.sh` (macOS/Linux) plus dedicated `packages/mcp-app/README.md`.
- **Dual-Asset GitHub Releases**: Release workflow now builds and attaches both `replyanchor-*-chrome.zip` and `replyanchor-*-mcp-app-plugin.zip`.
- **PWA Desktop App Guidance**: Documented how to install ChatGPT/Claude/DeepSeek as standalone Chrome/Edge desktop apps with full native ReplyAnchor extension support.

### Changed
- Streamlined the MCP App top header by removing the noisy Auto-Review switch and expanding the clause dissection canvas to full viewport height.
- Upgraded `resolveBrainDir` in the MCP server with cross-OS `os.homedir()` fallback.

## [2.0.0] - 2026-11-30

### Added
- Official **句读Dou · ReplyAnchor** brand identity, *Shishuo (师说)* hero cover, and bespoke Obsidian + Indigo-Cyan Anchor PNG icons (`16`, `32`, `48`, `128`).
- 10-platform browser extension adapter registry (ChatGPT, Claude, DeepSeek, Gemini, Kimi, Doubao, Qwen, Grok, Perplexity, Yuanbao) with scrollable platform selector.
- Dual annotation modes (`评分批注` 1–5 mineral scale + `直选带入` Prussian Sapphire batch pick), comma-level clause splitting, arbitrary word drag-selection, and partial carve-out (`✂`).
- Persistent zero-DOM-mutation highlights via CSS Custom Highlight API + IndexedDB reload restoration + zero-scroll-jump ProseMirror/Quill/Textarea composer sync.
