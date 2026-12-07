import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { deletePhrase, getPhrase, synthesizePhrase, updatePhraseMeta } from "@/lib/phrases";
import type { Lang } from "@/lib/tts/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * 编辑元数据。body: { tags?: string[] | string, translation?: string, textEn?: string }
 * 只更新传入的字段。改了 textEn 会让已生成的英文音频失效，下次播放自动重合成。
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  if (!getPhrase(id)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as {
    tags?: string[] | string;
    translation?: string;
    textEn?: string;
  } | null;
  if (!body || (body.tags === undefined && body.translation === undefined && body.textEn === undefined)) {
    return NextResponse.json({ error: "没有要更新的字段" }, { status: 400 });
  }

  const tags =
    body.tags === undefined
      ? undefined
      : Array.isArray(body.tags)
        ? body.tags
        : String(body.tags).split(/[,、，]/);

  return NextResponse.json({
    phrase: updatePhraseMeta(id, {
      tags,
      translation: body.translation,
      textEn: body.textEn,
    }),
  });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  deletePhrase(id);
  return NextResponse.json({ ok: true });
}

/**
 * 合成或重新合成音频。body: { lang?: "ja" | "en", voiceId? }
 * 英文音频第一次播放时由前端调这里按需生成。
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { lang?: Lang; voiceId?: string };
  const lang: Lang = body.lang === "en" ? "en" : "ja";

  await synthesizePhrase(id, lang, body.voiceId);
  const phrase = getPhrase(id);
  if (!phrase) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ phrase });
}
