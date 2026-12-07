import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const AUTH_COOKIE = "tts_jp_token";

function tokenOk(token: string | undefined | null): boolean {
  if (!token || !env.apiToken) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(env.apiToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** API 鉴权：Authorization: Bearer（捷径用）或登录 cookie（网页用） */
export async function isAuthed(req: NextRequest): Promise<boolean> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ") && tokenOk(header.slice(7).trim())) return true;
  const jar = await cookies();
  return tokenOk(jar.get(AUTH_COOKIE)?.value);
}

export async function isAuthedPage(): Promise<boolean> {
  const jar = await cookies();
  return tokenOk(jar.get(AUTH_COOKIE)?.value);
}

export function unauthorized() {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export function checkLoginToken(token: string): boolean {
  return tokenOk(token);
}
