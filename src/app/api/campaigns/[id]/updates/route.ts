import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifySameOrigin } from "@/lib/security";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const rate = enforceRateLimit(request, {
    scope: "create_update",
    limit: 20,
    windowMs: 60 * 60 * 1000,
    identifier: user.userId,
  });
  if (rate.blocked) return rate.blocked;

  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({ where: { id } });

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (campaign.userId !== user.userId && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const receiptImage =
      typeof body?.receiptImage === "string" && body.receiptImage.trim()
        ? body.receiptImage.trim()
        : null;

    if (title.length < 3 || title.length > 140) {
      return NextResponse.json(
        { error: "Update title must be between 3 and 140 characters" },
        { status: 400 }
      );
    }

    if (content.length < 10) {
      return NextResponse.json(
        { error: "Update details must be at least 10 characters" },
        { status: 400 }
      );
    }

    if (receiptImage && (!receiptImage.startsWith("/api/uploads/") || receiptImage.includes(".."))) {
      return NextResponse.json({ error: "Invalid receipt image reference" }, { status: 400 });
    }

    const update = await prisma.campaignUpdate.create({
      data: {
        campaignId: campaign.id,
        title,
        content,
        receiptImage,
      },
    });

    return NextResponse.json({ update }, { status: 201 });
  } catch (error) {
    console.error("Create campaign update error:", error);
    return NextResponse.json({ error: "Failed to post update" }, { status: 500 });
  }
}
