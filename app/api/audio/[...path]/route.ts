import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { audioAbsPath } from "@/lib/db";

const MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  webm: "audio/webm",
  ogg: "audio/ogg",
  wav: "audio/wav",
};

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (!(await isAuthed(req))) return unauthorized();
  const { path: parts } = await ctx.params;
  let abs: string;
  try {
    abs = audioAbsPath(parts.join("/"));
  } catch {
    return NextResponse.json({ error: "bad path" }, { status: 400 });
  }
  if (!fs.existsSync(abs)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ext = abs.split(".").pop() ?? "";
  const data = fs.readFileSync(abs);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
