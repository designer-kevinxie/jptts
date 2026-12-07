import { nanoid } from "nanoid";
import { db, type Annotation } from "./db";

/** 按句子分组取出全部标注，供列表接口一次性带上 */
export function annotationsByPhrase(): Map<string, Annotation[]> {
  const rows = db()
    .prepare("SELECT * FROM annotations ORDER BY start ASC")
    .all() as Annotation[];
  const map = new Map<string, Annotation[]>();
  for (const a of rows) {
    const arr = map.get(a.phrase_id) ?? [];
    arr.push(a);
    map.set(a.phrase_id, arr);
  }
  return map;
}

export function createAnnotation(input: {
  phraseId: string;
  field?: string;
  start: number;
  end: number;
  text: string;
  note?: string;
}): Annotation {
  const id = nanoid(12);
  const now = Date.now();
  db()
    .prepare(
      `INSERT INTO annotations (id, phrase_id, field, start, end, text, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.phraseId,
      input.field || "ja",
      input.start,
      input.end,
      input.text,
      input.note?.trim() || null,
      now
    );
  return db().prepare("SELECT * FROM annotations WHERE id = ?").get(id) as Annotation;
}

export function updateAnnotationNote(id: string, note: string): Annotation | undefined {
  db()
    .prepare("UPDATE annotations SET note = ? WHERE id = ?")
    .run(note.trim() || null, id);
  return db().prepare("SELECT * FROM annotations WHERE id = ?").get(id) as
    | Annotation
    | undefined;
}

export function deleteAnnotation(id: string): void {
  db().prepare("DELETE FROM annotations WHERE id = ?").run(id);
}
