import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/security";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: {
      donations: {
        orderBy: { createdAt: "desc" },
      },
      updates: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (campaign.userId !== user.userId && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ campaign });
}

export async function PATCH(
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
    const action = typeof body?.action === "string" ? body.action.toUpperCase() : "";

    let nextStatus: CampaignStatus | null = null;
    if (action === "PAUSE") {
      if (campaign.status !== CampaignStatus.ACTIVE) {
        return NextResponse.json(
          { error: "Only active campaigns can be paused" },
          { status: 400 }
        );
      }
      nextStatus = CampaignStatus.PAUSED;
    } else if (action === "RESUME") {
      if (campaign.status !== CampaignStatus.PAUSED || !campaign.isVerified) {
        return NextResponse.json(
          { error: "Only paused verified campaigns can be resumed" },
          { status: 400 }
        );
      }
      nextStatus = CampaignStatus.ACTIVE;
    } else if (action === "CLOSE") {
      if (
        campaign.status !== CampaignStatus.ACTIVE &&
        campaign.status !== CampaignStatus.PAUSED
      ) {
        return NextResponse.json(
          { error: "Only active or paused campaigns can be closed" },
          { status: 400 }
        );
      }
      nextStatus = CampaignStatus.COMPLETED;
    } else {
      return NextResponse.json({ error: "Invalid campaign action" }, { status: 400 });
    }

    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: nextStatus },
    });

    return NextResponse.json({ campaign: updated });
  } catch (error) {
    console.error("Update campaign status error:", error);
    return NextResponse.json({ error: "Failed to update campaign" }, { status: 500 });
  }
}
