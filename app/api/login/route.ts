import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, checkLoginToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  if (!token || !checkLoginToken(token)) {
    return NextResponse.json({ error: "口令不正确" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return res;
}
