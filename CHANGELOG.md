# Changelog

All notable changes to **ReplyAnchor (句读Dou)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-11-30

### Added
- **Official Brand Identity**: Rebranded as **ReplyAnchor · 句读Dou** (*An open-source, human-in-the-loop preference layer for LLMs*) with bespoke Obsidian & Indigo-Cyan Anchor PNG icons (`16`, `32`, `48`, `128`).
- **10-Platform Adapter Registry**: Full support for ChatGPT, Claude, DeepSeek, Gemini, Kimi, Doubao (豆包), Qwen (通义千问), Grok, Perplexity, and Yuanbao (腾讯元宝) managed via a sleek scrollable platform list.
- **Dual Annotation Modes**:
  - **Rate & Annotate (`评分批注`)**: 1–5 mineral color scale (Cinnabar Rose → Malachite Emerald) with inline scores appended directly to quoted feedback.
  - **Direct Batch Pick (`直选带入`)**: No-score rapid multi-select in Prussian Sapphire with automatic endorsement instruction at the end.
- **Clause & Word-Level Engine**: Fine-grained clause splitting (commas, semicolons, colons, periods, newlines), arbitrary drag-to-select custom words, and partial carve-out (`✂ 取消此部分`) via pure interval algebra.
- **Persistent CSS Custom Highlight API**: Zero-DOM-mutation highlights that persist after closing the overlay and auto-restore from IndexedDB after page reload (`F5`).
- **Live In-Place Composer Sync**: Native `ClipboardEvent("paste")` + `execCommand` + DOM fallback for ProseMirror/Quill/Textarea editors with multi-container scroll locking.
- **GitHub CI/CD & Standard Open-Source Governance**: Added GitHub Actions CI & automated Release workflows, bilingual READMEs, Issue/PR templates, `CONTRIBUTING.md`, and `SECURITY.md`.

### Changed
- Replaced the obstructive bottom-right Context Basket panel with a minimalist frosted top control capsule and direct in-place composer sync.
- Upgraded popup and in-page overlays to a Quiet-Luxury Obsidian & Porcelain Editorial palette.

### Fixed
- Fixed `querySelectorAll` document-order bug where inline editable Canvas/ProseMirror cards inside ChatGPT responses were mistakenly targeted instead of the bottom `#prompt-textarea` composer.
- Fixed scroll-jump issues on sibling `overflow-y-auto` chat thread containers.
- Fixed full-turn container resolution across rich cards, checklists, headings, image grids, and inline editable Canvas cards.
- Eliminated DOM reflow lag via `WeakMap` $O(1)$ node lookup, binary search, `requestAnimationFrame`-throttled hover, and lightweight `MutationObserver`.
