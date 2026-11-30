---
name: replyanchor
description: >-
  句读Dou (ReplyAnchor) — Open the interactive clause-level highlighting, 1–5 mineral
  rating, and batch-pick reviewer panel inside the conversation or side pane so
  the user can filter, score, and anchor preferences for the next turn. Trigger
  when the user asks to dissect/review/highlight/filter a response or view saved
  preferences.
---

# 句读Dou · ReplyAnchor Workflow

Use the `replyanchor` MCP tools to give the user an interactive clause-by-clause
annotation panel where they can highlight, score (`1–5`), or batch-pick parts of
an AI response and automatically feed their judgment into the next turn.

## Available Tools

- `replyanchor_open`: Opens (or updates) the interactive **句读Dou · ReplyAnchor**
  panel with `text` (the full response to dissect), `title` (short label), and
  `prompt` (the user's original question).
- `replyanchor_get_settings`: Reads the user's preferred mode (`rate` vs `pick`),
  granularity (`clause` vs `sentence`), and recent preference summary.

## When to Invoke

1. **Explicit user request**: Whenever the user says things like "用句读Dou拆解",
   "打开句读Dou", "帮我逐句筛选/高亮", "review with ReplyAnchor", or asks to
   adjust/filter the previous answer:
   - Call `replyanchor_open` with the complete target text (keep headings,
     bullets, and paragraphs intact).
   - Keep your accompanying chat message brief (1–2 sentences) telling the user
     they can click clauses or drag words in the panel to highlight/rate and
     continue.
2. **Auto-Review Switch (`autoReview === true`)**:
   - Check `replyanchor_get_settings` at the start of a substantive drafting,
     planning, brainstorming, or multi-paragraph writing task.
   - If `autoReview` is `true`, after producing a substantial multi-paragraph
     answer, call `replyanchor_open` with that answer text so the side pane
     automatically updates for immediate clause highlighting.
   - If `autoReview` is `false` (default), do NOT open the panel unless asked.
3. **When the user submits ReplyAnchor feedback**:
   - Follow their `1–5` ratings strictly: preserve and extend `4–5` rated clauses,
     revise or remove `1–2` rated clauses, and treat unmentioned clauses as normal.
   - When the user uses Direct Batch Pick (`直选带入`), preserve and build directly
     upon all selected clauses as endorsed anchors.
