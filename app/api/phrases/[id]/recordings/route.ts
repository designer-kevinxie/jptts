import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { addRecording, getPhrase } from "@/lib/phrases";

const MAX_RECORDING_BYTES = 20 * 1024 * 1024;

/** 上传录音：multipart/form-data，字段名 audio */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed(req))) return unauthorized();
  const { id } = await ctx.params;
  if (!getPhrase(id)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少 audio 文件" }, { status: 400 });
  }
  if (file.size > MAX_RECORDING_BYTES) {
    return NextResponse.json({ error: "录音过大" }, { status: 413 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const recording = addRecording(id, buf, file.type || "audio/webm");
  return NextResponse.json({ recording }, { status: 201 });
}
