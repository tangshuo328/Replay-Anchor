# ReplyAnchor (句读Dou) Preference Alignment Rule

When the user attaches context or sends a message formatted with **ReplyAnchor (句读Dou)** clause ratings (`1/5`–`5/5`) or direct-picked clauses:

1. Treat `4–5/5` rated clauses and direct-picked clauses as **locked positive anchors** — keep their intent, tone, and structure in the next output.
2. Treat `1–2/5` rated clauses as **explicit negative constraints** — correct, replace, or avoid those directions.
3. Treat unmentioned clauses as normal and acceptable unless they contradict a locked anchor.
