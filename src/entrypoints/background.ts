import { db } from "../core/db";
import type { Action, AnnotationRecord } from "../core/model";

async function handle(action: Action): Promise<unknown> {
  if (action.type === "load-annotations") {
    const rows = await db.annotations
      .where("answer_id")
      .equals(action.answer_id)
      .toArray();
    return rows.sort((a, b) => a.start - b.start);
  }

  if (action.type === "load-annotations-batch") {
    if (!action.answer_ids.length) return {};
    const rows = await db.annotations
      .where("answer_id")
      .anyOf(action.answer_ids)
      .toArray();
    const map: Record<string, AnnotationRecord[]> = {};
    for (const r of rows) {
      (map[r.answer_id] ??= []).push(r);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.start - b.start);
    }
    return map;
  }

  if (action.type === "clear-annotations") {
    await db.annotations.where("answer_id").equals(action.answer_id).delete();
    return;
  }

  if (action.type === "save-annotations") {
    for (const rec of action.records) {
      if (
        rec.kind === "rate" &&
        (!Number.isInteger(rec.score) || rec.score! < 1 || rec.score! > 5)
      ) {
        throw Error("评分需要在 1 到 5 之间。");
      }
    }
    await db.transaction("rw", db.annotations, async () => {
      await db.annotations.where("answer_id").equals(action.answer_id).delete();
      if (action.records.length) {
        await db.annotations.bulkPut(action.records);
      }
    });
    return;
  }
}

export default defineBackground(() => {
  let tail = Promise.resolve();
  chrome.runtime.onMessage.addListener((action: Action, _sender, reply) => {
    tail = tail
      .then(() => handle(action))
      .then(
        (value) => reply({ ok: true, value }),
        (e) => reply({ ok: false, error: String(e) }),
      );
    return true;
  });
});
