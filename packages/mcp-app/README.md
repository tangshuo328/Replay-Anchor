# ReplyAnchor (句读Dou) — In-App MCP App & Skill Plugin

Built on the open [MCP Apps (SEP-1865)](https://github.com/modelcontextprotocol/ext-apps) standard, this package embeds the full **ReplyAnchor (句读Dou)** interactive clause-highlighting & 1–5 mineral rating studio directly inside **Antigravity**, **Claude Desktop**, **VS Code**, and any SEP-1865 compatible host.

## Features

- **Dual-Dropdown Instant History Switcher**: Browse all local conversations with real sidebar titles and jump to any historical turn/reply in milliseconds (zero LLM round-trip, zero token cost).
- **1-Click Sync (`↻ 同步`)**: Pulls the latest reply of the currently selected conversation immediately.
- **Instant Clipboard / `Ctrl+V` Import**: Press `Ctrl+V` anywhere inside the panel to dissect copied text from any app.
- **Clause & Word Precision**: Split by clauses (commas/periods) or full sentences, rate `1–5` with mineral colors, direct batch-pick in Prussian Sapphire, or drag-select individual words to rate or carve out (`✂`).
- **Live Next-Turn Context Attachment**: Automatically calls `updateModelContext` on every highlight, plus one-click **`✦ 按筛选自动输出下一轮`** (`sendMessage`) to drive the next response.

## Installation

### Antigravity (Recommended — 1 Command)

**Windows (PowerShell):**
```powershell
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd Replay-Anchor
.\scripts\install-antigravity.ps1
```

**macOS / Linux:**
```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd Replay-Anchor
bash ./scripts/install-antigravity.sh
```

Then open the **side pane `+` menu** or **left sidebar** in Antigravity and click **「句读Dou · ReplyAnchor」**!

### Claude Desktop / VS Code / Other MCP Hosts

1. Install server dependencies:
   ```bash
   cd packages/mcp-app/server
   npm install --omit=dev
   ```
2. Add the MCP server to your host's `mcp_config.json`:
   ```json
   {
     "mcpServers": {
       "replyanchor": {
         "command": "node",
         "args": ["/absolute/path/to/packages/mcp-app/server/index.mjs"]
       }
     }
   }
   ```
3. To rebuild the single-file UI after editing `server/ui-src.js` or `server/build-ui.mjs`:
   ```bash
   npm install
   npm run build:ui
   ```
