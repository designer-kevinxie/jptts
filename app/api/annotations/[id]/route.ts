import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { deleteAnnotation, updateAnnotationNote } from "@/lib/annotations";

type Ctx = { params: Promise<{ id: string }> };

/** 改笔记内容。body: { note } */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { note?: string } | null;
  if (typeof body?.note !== "string") {
    return NextResponse.json({ error: "缺少 note" }, { status: 400 });
  }
  const annotation = updateAnnotationNote(id, body.note);
  if (!annotation) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ annotation });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  deleteAnnotation(id);
  return NextResponse.json({ ok: true });
}
