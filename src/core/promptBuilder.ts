import { SCORE_MAP, type SpanAnnotation } from "./model";

const MANAGED_BLOCK_RE =
  /以下是我(?:对你上一轮回答的逐句反馈|从你上一轮回答中选中的重点内容)[\s\S]*?(?:继续)?回答我接下来的问题：\n*/g;

function formatQuote(text: string): string {
  return text.replace(/\s*\n\s*/g, " / ").trim();
}

/**
 * Builds a crystal-clear, natural Chinese prompt block:
 * - Rate mode: attaches the score & meaning right after each quoted sentence,
 *   explaining the 1-5 scale so the AI knows exactly what to keep vs avoid.
 * - Direct batch-pick mode: lists all selected sentences and appends an explicit
 *   approval/endorsement instruction at the end.
 */
export function buildPromptBlock(items: SpanAnnotation[]): string {
  if (!items.length) return "";

  const rated = items.filter((i) => i.kind === "rate" && i.score);
  const picked = items.filter((i) => i.kind === "pick");

  // Pure direct multi-select mode (no scores): end with explicit approval
  if (picked.length && !rated.length) {
    const lines = picked.map(
      (item, idx) => `${idx + 1}. "${formatQuote(item.segment)}"`,
    );
    return [
      "以下是我从你上一轮回答中选中的重点内容：",
      ...lines,
      "以上引用的内容我都非常认可、觉得很好，请保留并基于这些认可的方向，继续回答我接下来的问题：",
    ].join("\n");
  }

  // Pure rating mode: inline score right after each quoted sentence
  if (rated.length && !picked.length) {
    const lines = rated.map((item, idx) => {
      const info = SCORE_MAP[item.score!];
      return `${idx + 1}. "${formatQuote(item.segment)}" —— 【${info.score}/5分 · ${info.label}】`;
    });
    return [
      "以下是我对你上一轮回答的逐句反馈（评分规则：1分=完全不符合/错误，2分=偏弱，3分=一般，4分=认可，5分=完全符合/很喜欢；未提及部分视为正常）：",
      ...lines,
      "请结合以上评分反馈（延续高分4–5分的方向与做法，修正或避开低分1–2分的问题），继续回答我接下来的问题：",
    ].join("\n");
  }

  // Combined (both rated and direct-picked items)
  let seq = 1;
  const lines: string[] = [];
  for (const item of items) {
    if (item.kind === "rate" && item.score) {
      const info = SCORE_MAP[item.score];
      lines.push(
        `${seq++}. "${formatQuote(item.segment)}" —— 【${info.score}/5分 · ${info.label}】`,
      );
    } else {
      lines.push(
        `${seq++}. "${formatQuote(item.segment)}" —— 【认可 · 觉得很好】`,
      );
    }
  }

  return [
    "以下是我对你上一轮回答的逐句反馈（评分规则：1分=完全不符合/错误，2分=偏弱，3分=一般，4分=认可，5分=完全符合/很喜欢；未提及部分视为正常）：",
    ...lines,
    "请结合以上反馈（延续高分与认可内容的方向，修正或避开低分1–2分的问题），继续回答我接下来的问题：",
  ].join("\n");
}

/**
 * Replaces any previous auto-synced feedback block in-place while preserving
 * whatever question the user typed below it.
 */
export function upsertManagedPrompt(
  currentEditorText: string,
  newBlock: string,
  previousBlock = "",
): string {
  let userPart = currentEditorText;
  if (previousBlock && userPart.includes(previousBlock)) {
    userPart = userPart.replace(previousBlock, "");
  }
  MANAGED_BLOCK_RE.lastIndex = 0;
  userPart = userPart.replace(MANAGED_BLOCK_RE, "").replace(/^\n+/, "");

  if (!newBlock) return userPart;
  if (!userPart.trim()) return newBlock + "\n";
  return newBlock + "\n" + userPart;
}

export function hasManagedBlock(text: string): boolean {
  MANAGED_BLOCK_RE.lastIndex = 0;
  return MANAGED_BLOCK_RE.test(text);
}
