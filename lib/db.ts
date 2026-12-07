import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { env } from "./env";

export type Phrase = {
  id: string;
  text_ja: string;
  reading: string | null;
  translation: string | null;
  tags: string; // JSON string array
  tts_path: string | null;
  tts_provider: string | null;
  tts_voice: string | null;
  tts_error: string | null;
  /** 同一句话的英文版；来自 Sheet 的 en 列，可空 */
  text_en: string | null;
  /** 英文音频按需生成，没点过就是 null */
  tts_en_path: string | null;
  tts_en_voice: string | null;
  tts_en_error: string | null;
  /** 对应 Google Sheet sentences 表那一行的 id；手动录入的为 null */
  sheet_id: string | null;
  created_at: number;
};

/** 划词标注：记在句子文本上的一段高亮 + 笔记 */
export type Annotation = {
  id: string;
  phrase_id: string;
  /** 标在哪个字段上，目前只用 ja，留着以后标英文 */
  field: string;
  /** 在原文中的字符区间 [start, end)，用 JS 字符串下标 */
  start: number;
  end: number;
  /** 冗余存一份被标的原文，用来校验位置有没有失效 */
  text: string;
  /** 笔记内容，可空——只想高亮不写字也行 */
  note: string | null;
  created_at: number;
};

export type Recording = {
  id: string;
  phrase_id: string;
  path: string;
  mime: string;
  created_at: number;
};

let _db: Database.Database | null = null;

/** 给已存在的库补列；新列都可空，所以不需要数据回填 */
function migrate(d: Database.Database) {
  const cols = new Set(
    (d.prepare("PRAGMA table_info(phrases)").all() as { name: string }[]).map((c) => c.name)
  );
  const added: Record<string, string> = {
    text_en: "TEXT",
    tts_en_path: "TEXT",
    tts_en_voice: "TEXT",
    tts_en_error: "TEXT",
    sheet_id: "TEXT",
  };
  for (const [name, type] of Object.entries(added)) {
    if (!cols.has(name)) d.exec(`ALTER TABLE phrases ADD COLUMN ${name} ${type}`);
  }

  // sheet_id 是迁移加的列，索引也得在这里建（建表语句对老库不会重跑）
  d.exec("CREATE INDEX IF NOT EXISTS idx_phrases_sheet ON phrases(sheet_id)");

  // 早期版本只有一个默认语音设置，迁到按语言分开的键
  const legacy = d.prepare("SELECT value FROM settings WHERE key = 'voice_id'").get() as
    | { value: string }
    | undefined;
  if (legacy) {
    d.prepare(
      "INSERT INTO settings (key, value) VALUES ('voice_id_ja', ?) ON CONFLICT(key) DO NOTHING"
    ).run(legacy.value);
    d.prepare("DELETE FROM settings WHERE key = 'voice_id'").run();
  }
}

export function db(): Database.Database {
  if (_db) return _db;
  fs.mkdirSync(path.join(env.dataDir, "audio", "tts"), { recursive: true });
  fs.mkdirSync(path.join(env.dataDir, "audio", "rec"), { recursive: true });
  _db = new Database(path.join(env.dataDir, "app.db"));
  _db.pragma("journal_mode = WAL");
  _db.exec(`
    CREATE TABLE IF NOT EXISTS phrases (
      id TEXT PRIMARY KEY,
      text_ja TEXT NOT NULL,
      reading TEXT,
      translation TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      tts_path TEXT,
      tts_provider TEXT,
      tts_voice TEXT,
      tts_error TEXT,
      text_en TEXT,
      tts_en_path TEXT,
      tts_en_voice TEXT,
      tts_en_error TEXT,
      sheet_id TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS recordings (
      id TEXT PRIMARY KEY,
      phrase_id TEXT NOT NULL REFERENCES phrases(id) ON DELETE CASCADE,
      path TEXT NOT NULL,
      mime TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS annotations (
      id TEXT PRIMARY KEY,
      phrase_id TEXT NOT NULL REFERENCES phrases(id) ON DELETE CASCADE,
      field TEXT NOT NULL DEFAULT 'ja',
      start INTEGER NOT NULL,
      end INTEGER NOT NULL,
      text TEXT NOT NULL,
      note TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_recordings_phrase ON recordings(phrase_id);
    CREATE INDEX IF NOT EXISTS idx_annotations_phrase ON annotations(phrase_id);
  `);
  migrate(_db);
  _db.pragma("foreign_keys = ON");
  return _db;
}

export function getSetting(key: string): string | null {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  db()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(key, value);
}

/** 音频相对路径 → 绝对路径，拒绝目录穿越 */
export function audioAbsPath(relPath: string): string {
  const base = path.join(env.dataDir, "audio");
  const abs = path.resolve(base, relPath);
  if (!abs.startsWith(base + path.sep)) throw new Error("bad path");
  return abs;
}
