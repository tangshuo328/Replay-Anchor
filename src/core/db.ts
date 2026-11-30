import Dexie, { type Table } from "dexie";
import type { AnnotationRecord, Rating } from "./model";

class FeedbackDB extends Dexie {
  feedback_logs!: Table<Rating, number>;
  annotations!: Table<AnnotationRecord, string>;

  constructor() {
    super("context-anchors");
    this.version(1).stores({ feedback_logs: "++seq,prompt_id,id" });
    this.version(2).stores({
      feedback_logs: "++seq,prompt_id,id",
      annotations: "&id,answer_id,prompt_id,timestamp",
    });
  }
}

export const db = new FeedbackDB();

export function preferenceLines(
  annotations: AnnotationRecord[],
  legacyLogs: Rating[] = [],
): string[] {
  const groups = new Map<
    string,
    {
      prompt: string;
      chosen: Set<string>;
      rejected: Set<string>;
      timestamp: number;
    }
  >();

  function feed(prompt_id: string, prompt: string, segment: string, score: number, timestamp: number) {
    if (!prompt || !segment) return;
    let g = groups.get(prompt_id);
    if (!g) {
      g = { prompt, chosen: new Set(), rejected: new Set(), timestamp: 0 };
      groups.set(prompt_id, g);
    }
    if (score >= 4) {
      g.chosen.add(segment);
      g.rejected.delete(segment);
    } else if (score <= 2) {
      g.rejected.add(segment);
      g.chosen.delete(segment);
    }
    if (timestamp > g.timestamp) g.timestamp = timestamp;
  }

  for (const r of legacyLogs) {
    feed(r.prompt_id, r.prompt, r.segment, r.score, r.timestamp);
  }
  for (const a of annotations) {
    if (a.kind === "rate" && typeof a.score === "number") {
      feed(a.prompt_id, a.prompt, a.segment, a.score, a.timestamp);
    }
  }

  const lines: string[] = [];
  for (const g of groups.values()) {
    if (g.prompt && g.chosen.size && g.rejected.size) {
      lines.push(
        JSON.stringify({
          prompt: g.prompt,
          chosen: [...g.chosen],
          rejected: [...g.rejected],
          timestamp: Math.floor(g.timestamp / 1000),
        }),
      );
    }
  }
  return lines;
}
