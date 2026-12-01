#!/usr/bin/env bash
# One-click installer for ReplyAnchor (句读Dou) Antigravity MCP App Plugin (macOS / Linux)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
SRC="$REPO_ROOT/packages/mcp-app"
DST="$HOME/.gemini/config/plugins/replyanchor"

echo "Installing ReplyAnchor (句读Dou) MCP App Plugin to $DST ..."
mkdir -p "$DST"
cp -R "$SRC"/. "$DST"/

echo "Installing server runtime dependencies..."
cd "$DST/server"
npm install --omit=dev --no-audit --no-fund

echo ""
echo "Done! ReplyAnchor (句读Dou) is now installed in Antigravity."
echo "Open the side pane '+' menu or left sidebar and select '句读Dou · ReplyAnchor'."
