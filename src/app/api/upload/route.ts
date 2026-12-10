import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifySameOrigin } from "@/lib/security";
import { saveUploadedFile } from "@/lib/uploads";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const rate = enforceRateLimit(request, {
    scope: "upload",
    limit: 25,
    windowMs: 15 * 60 * 1000,
    identifier: user.userId,
  });
  if (rate.blocked) return rate.blocked;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folderRaw = formData.get("folder");
    const folder = typeof folderRaw === "string" ? folderRaw : "campaigns";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const stored = await saveUploadedFile(file, folder);
    return NextResponse.json(stored, { status: 201, headers: rate.headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
