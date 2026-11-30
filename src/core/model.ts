export type InteractionMode = "rate" | "pick";
export type Granularity = "clause" | "sentence";
export type Score = 1 | 2 | 3 | 4 | 5;
export type AnnotationKind = "rate" | "pick";

export interface ScoreInfo {
  score: Score;
  short: string;
  label: string;
}

export const SCORE_SCALE: ScoreInfo[] = [
  { score: 1, short: "错误", label: "完全不符合 / 错误" },
  { score: 2, short: "偏弱", label: "不太符合 / 偏弱" },
  { score: 3, short: "一般", label: "一般 / 尚可" },
  { score: 4, short: "认可", label: "符合 / 认可" },
  { score: 5, short: "很喜欢", label: "完全符合 / 很喜欢" },
];

export const SCORE_MAP: Record<Score, ScoreInfo> = {
  1: SCORE_SCALE[0],
  2: SCORE_SCALE[1],
  3: SCORE_SCALE[2],
  4: SCORE_SCALE[3],
  5: SCORE_SCALE[4],
};

export interface SpanAnnotation {
  id: string;
  start: number;
  end: number;
  segment: string;
  kind: AnnotationKind;
  score?: Score;
  timestamp: number;
}

export interface AnnotationRecord extends SpanAnnotation {
  prompt_id: string;
  answer_id: string;
  prompt: string;
  domain: string;
}

export interface Rating {
  id: string;
  prompt_id: string;
  prompt: string;
  segment: string;
  domain: string;
  score: number;
  timestamp: number;
  is_selected: boolean;
}

export type Action =
  | {
      type: "save-annotations";
      answer_id: string;
      prompt_id: string;
      records: AnnotationRecord[];
    }
  | { type: "load-annotations"; answer_id: string }
  | { type: "load-annotations-batch"; answer_ids: string[] }
  | { type: "clear-annotations"; answer_id: string };

export async function request<T = void>(action: Action): Promise<T> {
  const r = await chrome.runtime.sendMessage(action);
  if (!r?.ok) throw Error(r?.error ?? "扩展未响应，请刷新页面。");
  return r.value;
}

export async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
