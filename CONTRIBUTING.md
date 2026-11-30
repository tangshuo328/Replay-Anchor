# Contributing to ReplyAnchor (句读Dou)

Thank you for your interest in contributing to **ReplyAnchor**! We welcome bug reports, UX improvements, documentation fixes, and adapters for new LLM platforms.

## Development Setup

```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd replyanchor
npm install
npm run dev
```

### Useful Scripts

- `npm run dev` — Start WXT development server with hot reload.
- `npm run check` — Run `wxt prepare && tsc --noEmit` to verify TypeScript types.
- `npm run build` — Build production Chrome MV3 extension into `.output/chrome-mv3`.
- `npm run zip` — Package production `.zip` ready for Chrome Web Store / GitHub Releases.

## Adding a New LLM Web Platform (15 Lines!)

All platform adapters live in a single declarative registry: `src/adapters/platforms.ts`.

1. Add a new entry to `PLATFORMS` in `src/adapters/platforms.ts`:
   ```ts
   {
     id: "my-llm",
     name: "MyLLM",
     displayName: "MyLLM",
     provider: "Provider",
     hosts: ["chat.myllm.ai"],
     primaryHost: "chat.myllm.ai",
     adapter: createAdapter({
       name: "MyLLM",
       hosts: ["chat.myllm.ai"],
       answer: '[data-role="assistant"]',
       user: '[data-role="user"]',
       turn: '[data-role="assistant"]',
       editors: ['form [contenteditable="true"]', "textarea"],
       stop: 'button[aria-label*="Stop" i]',
     }),
   }
   ```
2. Add the matching URL pattern `"https://chat.myllm.ai/*"` to `matches` in `src/entrypoints/content.tsx`.
3. Update the Supported Platforms table in `README.md` and `README_ZH.md`.
4. Run `npm run check && npm run build` and test on the live site before opening a PR!

## Pull Request Guidelines

- Keep PRs focused and well-scoped.
- Ensure `npm run check` and `npm run build` pass cleanly with zero warnings or errors.
- Avoid DOM mutations on host LLM pages — keep highlights on the CSS Custom Highlight API and UI inside Shadow DOM.
