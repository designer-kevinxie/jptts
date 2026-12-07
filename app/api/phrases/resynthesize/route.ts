import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { db, type Phrase } from "@/lib/db";
import { listPhrases, synthesizePhrase } from "@/lib/phrases";
import type { Lang } from "@/lib/tts/types";

/**
 * 用当前默认语音重新合成全部句子。换 TTS 引擎或换语音后跑一次。
 * body: { lang?: "ja" | "en", voiceId? }
 *
 * 英文只重合成"已经生成过音频"的那些——没听过的句子保持按需生成，
 * 免得一次把额度耗在你根本不会点开的英文上。
 */
export async function POST(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { lang?: Lang; voiceId?: string };
  const lang: Lang = body.lang === "en" ? "en" : "ja";

  const rows =
    lang === "en"
      ? (db()
          .prepare("SELECT id FROM phrases WHERE tts_en_path IS NOT NULL")
          .all() as Pick<Phrase, "id">[])
      : (db().prepare("SELECT id FROM phrases").all() as Pick<Phrase, "id">[]);
  const ids = rows.map((r) => r.id);
  const errCol = lang === "en" ? "tts_en_error" : "tts_error";

  let ok = 0;
  const failed: string[] = [];
  // 串行执行：避免同时打满 TTS 接口的并发限额
  for (const id of ids) {
    await synthesizePhrase(id, lang, body.voiceId);
    const row = db().prepare(`SELECT ${errCol} AS err FROM phrases WHERE id = ?`).get(id) as
      | { err: string | null }
      | undefined;
    if (row?.err) failed.push(id);
    else ok++;
  }

  return NextResponse.json({ total: ids.length, ok, failed, lang, phrases: listPhrases() });
}
