import { NextRequest, NextResponse } from "next/server";
import { isAuthed, unauthorized } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { getProvider } from "@/lib/tts";
import { voiceSettingKey } from "@/lib/tts/azure";
import type { Lang } from "@/lib/tts/types";

export async function GET(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  try {
    const voices = await getProvider().listVoices();
    return NextResponse.json({
      voices,
      current: {
        ja: getSetting(voiceSettingKey("ja")),
        en: getSetting(voiceSettingKey("en")),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "获取语音列表失败" },
      { status: 502 }
    );
  }
}

/** 设置某语言的默认语音。body: { voiceId, lang } */
export async function POST(req: NextRequest) {
  if (!(await isAuthed(req))) return unauthorized();
  const { voiceId, lang } = (await req.json().catch(() => ({}))) as {
    voiceId?: string;
    lang?: Lang;
  };
  if (!voiceId) return NextResponse.json({ error: "voiceId 不能为空" }, { status: 400 });
  setSetting(voiceSettingKey(lang === "en" ? "en" : "ja"), voiceId);
  return NextResponse.json({ ok: true });
}
