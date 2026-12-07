import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import { annotationsByPhrase } from "./annotations";
import { audioAbsPath, db, type Annotation, type Phrase, type Recording } from "./db";
import { getProvider } from "./tts";
import type { Lang } from "./tts/types";

export type PhraseWithRecordings = Phrase & {
  recordings: Recording[];
  annotations: Annotation[];
};

/** 每种语言各自的音频字段 */
const AUDIO_COLS: Record<Lang, { text: string; path: string; voice: string; error: string }> = {
  ja: { text: "text_ja", path: "tts_path", voice: "tts_voice", error: "tts_error" },
  en: { text: "text_en", path: "tts_en_path", voice: "tts_en_voice", error: "tts_en_error" },
};

export function listPhrases(): PhraseWithRecordings[] {
  const phrases = db()
    .prepare("SELECT * FROM phrases ORDER BY created_at DESC")
    .all() as Phrase[];
  const recs = db()
    .prepare("SELECT * FROM recordings ORDER BY created_at ASC")
    .all() as Recording[];
  const byPhrase = new Map<string, Recording[]>();
  for (const r of recs) {
    const arr = byPhrase.get(r.phrase_id) ?? [];
    arr.push(r);
    byPhrase.set(r.phrase_id, arr);
  }
  const anns = annotationsByPhrase();
  return phrases.map((p) => ({
    ...p,
    recordings: byPhrase.get(p.id) ?? [],
    annotations: anns.get(p.id) ?? [],
  }));
}

export function getPhrase(id: string): Phrase | undefined {
  return db().prepare("SELECT * FROM phrases WHERE id = ?").get(id) as Phrase | undefined;
}

export async function createPhrase(input: {
  text: string;
  textEn?: string;
  translation?: string;
  reading?: string;
  tags?: string[];
  voiceId?: string;
  /** 来自 Sheet 的稳定 id，用于日后对账 */
  sheetId?: string;
}): Promise<PhraseWithRecordings> {
  const id = nanoid(12);
  const now = Date.now();
  db()
    .prepare(
      `INSERT INTO phrases (id, text_ja, text_en, reading, translation, tags, sheet_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.text.trim(),
      input.textEn?.trim() || null,
      input.reading?.trim() || null,
      input.translation?.trim() || null,
      JSON.stringify(input.tags ?? []),
      input.sheetId?.trim() || null,
      now
    );
  // 只预生成日语；英文音频等用户点了再合成，省额度也省入库时间
  await synthesizePhrase(id, "ja", input.voiceId);
  const phrase = getPhrase(id)!;
  return { ...phrase, recordings: [], annotations: [] };
}

/** 合成（或重新合成）某语言的音频并落盘；失败时把错误记在行上，不抛出 */
export async function synthesizePhrase(
  id: string,
  lang: Lang = "ja",
  voiceId?: string
): Promise<void> {
  const phrase = getPhrase(id);
  if (!phrase) throw new Error("phrase not found");
  const col = AUDIO_COLS[lang];
  const text = (phrase as unknown as Record<string, string | null>)[col.text];
  if (!text?.trim()) {
    db().prepare(`UPDATE phrases SET ${col.error} = ? WHERE id = ?`).run("没有可合成的文本", id);
    return;
  }

  const provider = getProvider();
  try {
    const result = await provider.synthesize(text, { voiceId, lang });
    const rel = path.join("tts", `${id}${lang === "en" ? "-en" : ""}.${result.ext}`);
    fs.writeFileSync(audioAbsPath(rel), result.audio);
    db()
      .prepare(
        `UPDATE phrases SET ${col.path} = ?, tts_provider = ?, ${col.voice} = ?, ${col.error} = NULL WHERE id = ?`
      )
      .run(rel, provider.name, result.voiceId, id);
  } catch (err) {
    db()
      .prepare(`UPDATE phrases SET ${col.error} = ? WHERE id = ?`)
      .run(err instanceof Error ? err.message : String(err), id);
  }
}

/**
 * 编辑元数据（标签 / 中文译文 / 英文句子）。只更新传入的字段。
 *
 * 日文原句不在这里改——改了会让已合成的语音和你录的跟读都对不上。
 */
export function updatePhraseMeta(
  id: string,
  patch: { tags?: string[]; translation?: string | null; textEn?: string | null }
): Phrase | undefined {
  const before = getPhrase(id);
  if (!before) return undefined;

  const sets: string[] = [];
  const vals: (string | null)[] = [];

  if (patch.tags !== undefined) {
    const clean = [...new Set(patch.tags.map((t) => t.trim()).filter(Boolean))];
    sets.push("tags = ?");
    vals.push(JSON.stringify(clean));
  }
  if (patch.translation !== undefined) {
    sets.push("translation = ?");
    vals.push(patch.translation?.trim() || null);
  }
  if (patch.textEn !== undefined) {
    const next = patch.textEn?.trim() || null;
    sets.push("text_en = ?");
    vals.push(next);
    // 英文改了，旧音频就不对应了：删文件、清字段，下次播放重新合成
    if (next !== before.text_en) {
      if (before.tts_en_path) {
        try {
          fs.unlinkSync(audioAbsPath(before.tts_en_path));
        } catch {
          /* 文件可能已不存在 */
        }
      }
      sets.push("tts_en_path = NULL", "tts_en_voice = NULL", "tts_en_error = NULL");
    }
  }

  if (sets.length === 0) return before;
  db().prepare(`UPDATE phrases SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
  return getPhrase(id);
}

export function deletePhrase(id: string): void {
  const phrase = getPhrase(id);
  if (!phrase) return;
  const recs = db()
    .prepare("SELECT * FROM recordings WHERE phrase_id = ?")
    .all(id) as Recording[];
  db().prepare("DELETE FROM phrases WHERE id = ?").run(id);
  for (const rel of [phrase.tts_path, phrase.tts_en_path, ...recs.map((r) => r.path)]) {
    if (!rel) continue;
    try {
      fs.unlinkSync(audioAbsPath(rel));
    } catch {
      /* 文件可能已不存在 */
    }
  }
}

export function addRecording(phraseId: string, data: Buffer, mime: string): Recording {
  const id = nanoid(12);
  const ext = mime.includes("mp4") || mime.includes("aac")
    ? "m4a"
    : mime.includes("ogg")
      ? "ogg"
      : "webm";
  const rel = path.join("rec", `${phraseId}-${id}.${ext}`);
  fs.writeFileSync(audioAbsPath(rel), data);
  const now = Date.now();
  db()
    .prepare(
      "INSERT INTO recordings (id, phrase_id, path, mime, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(id, phraseId, rel, mime, now);
  return { id, phrase_id: phraseId, path: rel, mime, created_at: now };
}

export function deleteRecording(id: string): void {
  const rec = db().prepare("SELECT * FROM recordings WHERE id = ?").get(id) as
    | Recording
    | undefined;
  if (!rec) return;
  db().prepare("DELETE FROM recordings WHERE id = ?").run(id);
  try {
    fs.unlinkSync(audioAbsPath(rec.path));
  } catch {
    /* ignore */
  }
}
