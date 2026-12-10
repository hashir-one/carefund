import { NextRequest, NextResponse } from "next/server";
import { readUploadedFile } from "@/lib/uploads";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const file = await readUploadedFile(segments);

  if (!file) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const csp =
    file.mimeType === "application/pdf"
      ? "default-src 'self'; object-src 'self'; frame-ancestors 'self'"
      : "default-src 'none'; img-src 'self'; frame-ancestors 'self'";

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.buffer.length),
      "Content-Disposition": `inline; filename="${file.filename.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": csp,
      "Cross-Origin-Resource-Policy": "same-site",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
