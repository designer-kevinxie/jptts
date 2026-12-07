import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { deletePhrasesByTag, renameTag, tagCounts } from "@/lib/tags";
import { listPhrases } from "@/lib/phrases";

export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  return NextResponse.json({ tags: tagCounts() });
}

/**
 * 重命名标签（to 为空则删除该标签）。body: { from, to }
 * 会改动所有带该标签的句子，所以直接把最新列表一起返回，前端不用再拉一次。
 */
export async function PATCH(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  const body = (await req.json().catch(() => null)) as { from?: string; to?: string } | null;
  const from = body?.from?.trim();
  const to = (body?.to ?? "").trim();
  if (!from) return NextResponse.json({ error: "缺少 from" }, { status: 400 });
  if (to === from) return NextResponse.json({ error: "新旧名称相同" }, { status: 400 });
  if (to.length > 30) return NextResponse.json({ error: "标签太长" }, { status: 400 });

  const affected = renameTag(from, to);
  return NextResponse.json({ affected, tags: tagCounts(), phrases: listPhrases() });
}

/**
 * 删除标签，并删除所有带该标签的句子（不可恢复）。body: { name }
 * 只想摘掉标签、保留句子的话用 PATCH { from, to: "" }。
 */
export async function DELETE(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  const body = (await req.json().catch(() => null)) as { name?: string } | null;
  const name = body?.name?.trim();
  if (!name) return NextResponse.json({ error: "缺少 name" }, { status: 400 });

  const deleted = deletePhrasesByTag(name);
  return NextResponse.json({ deleted, tags: tagCounts(), phrases: listPhrases() });
}
