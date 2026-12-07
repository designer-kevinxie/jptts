import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { createPhrase, listPhrases } from "@/lib/phrases";
import { translateViaSheet } from "@/lib/translate";

export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  return NextResponse.json({ phrases: listPhrases() });
}

/**
 * 新增句子并合成日语 TTS。
 *
 * 两条入口，靠 translate 标志区分：
 *
 * 1. translate: true（网页表单）——text 可以是中/英/日任意语言，先送去 Apps Script
 *    翻译成三语，再用返回的日文建卡。
 * 2. 不带 translate（iOS 捷径 / Apps Script 回推）——text 必须已经是日文，
 *    textEn、translation 由调用方给全。
 *
 * tags 允许传逗号分隔字符串，方便捷径侧拼 JSON。
 */
export async function POST(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  const body = (await req.json().catch(() => null)) as {
    text?: string;
    textEn?: string;
    translation?: string;
    reading?: string;
    tags?: string[] | string;
    voiceId?: string;
    translate?: boolean;
    sheetId?: string;
  } | null;

  const text = body?.text?.trim();
  if (!text) return NextResponse.json({ error: "text 不能为空" }, { status: 400 });
  if (text.length > 1000) {
    return NextResponse.json({ error: "句子太长（>1000字）" }, { status: 400 });
  }

  const tags = Array.isArray(body?.tags)
    ? body!.tags
    : typeof body?.tags === "string"
      ? body.tags.split(/[,、，]/).map((t) => t.trim()).filter(Boolean)
      : [];

  let textJa = text;
  let textEn = body?.textEn;
  let translation = body?.translation;

  if (body?.translate) {
    try {
      const t = await translateViaSheet(text);
      textJa = t.ja;
      textEn = t.en;
      translation = t.zh;
    } catch (err) {
      // 翻译失败就整体失败，不建半成品卡片（否则中文会被当成日文去合成）
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "翻译失败" },
        { status: 502 }
      );
    }
  }

  const phrase = await createPhrase({
    text: textJa,
    textEn,
    translation,
    reading: body?.reading,
    tags,
    voiceId: body?.voiceId,
    sheetId: body?.sheetId,
  });
  return NextResponse.json({ phrase }, { status: 201 });
}
