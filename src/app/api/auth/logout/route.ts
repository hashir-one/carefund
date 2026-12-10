import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST(request: NextRequest) {
  await clearSessionCookie(request.headers.get("x-forwarded-proto"));
  return NextResponse.json({ ok: true });
}
