import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/security";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action.toUpperCase() : "";
    const rejectionReason =
      typeof body?.rejectionReason === "string" ? body.rejectionReason.trim() : "";

    let updateData: {
      status: CampaignStatus;
      isVerified?: boolean;
      rejectionReason?: string | null;
    };

    switch (action) {
      case "APPROVE":
        updateData = {
          status: CampaignStatus.ACTIVE,
          isVerified: true,
          rejectionReason: null,
        };
        break;
      case "REJECT":
        if (rejectionReason.length < 5) {
          return NextResponse.json(
            { error: "Please provide a clear rejection reason (min 5 characters)" },
            { status: 400 }
          );
        }
        updateData = {
          status: CampaignStatus.REJECTED,
          isVerified: false,
          rejectionReason,
        };
        break;
      case "PAUSE":
        updateData = { status: CampaignStatus.PAUSED };
        break;
      case "RESUME":
        updateData = { status: CampaignStatus.ACTIVE, isVerified: true };
        break;
      case "COMPLETE":
        updateData = { status: CampaignStatus.COMPLETED };
        break;
      default:
        return NextResponse.json({ error: "Invalid admin action" }, { status: 400 });
    }

    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: updateData,
    });

    return NextResponse.json({ campaign: updated });
  } catch (error) {
    console.error("Admin campaign moderation error:", error);
    return NextResponse.json({ error: "Moderation update failed" }, { status: 500 });
  }
}
