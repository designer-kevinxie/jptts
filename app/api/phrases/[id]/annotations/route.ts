import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { createAnnotation } from "@/lib/annotations";
import { getPhrase } from "@/lib/phrases";

/**
 * 新建划词标注。
 * body: { start, end, text, note?, field? }
 *
 * start/end 是在原文里的字符下标 [start, end)。服务端会拿 text 和原文核对，
 * 位置对不上就拒绝——避免前端算错造成一堆错位的高亮。
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  const phrase = getPhrase(id);
  if (!phrase) return NextResponse.json({ error: "not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as {
    start?: number;
    end?: number;
    text?: string;
    note?: string;
    field?: string;
  } | null;

  const start = body?.start;
  const end = body?.end;
  const text = body?.text;
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start ||
    typeof text !== "string"
  ) {
    return NextResponse.json({ error: "start/end/text 不合法" }, { status: 400 });
  }

  const field = body?.field === "en" ? "en" : "ja";
  const source = field === "en" ? phrase.text_en : phrase.text_ja;
  if (!source) return NextResponse.json({ error: "该字段没有内容" }, { status: 400 });
  if (end > source.length || source.slice(start, end) !== text) {
    return NextResponse.json({ error: "标注位置和原文对不上" }, { status: 409 });
  }

  const annotation = createAnnotation({
    phraseId: id,
    field,
    start,
    end,
    text,
    note: body?.note,
  });
  return NextResponse.json({ annotation }, { status: 201 });
}
