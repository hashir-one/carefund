import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const campaign = await prisma.campaign.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
    },
    select: {
      id: true,
      slug: true,
      raisedAmount: true,
      targetAmount: true,
      status: true,
      isVerified: true,
      _count: {
        select: {
          donations: {
            where: { status: "CAPTURED" },
          },
        },
      },
    },
  });

  if (
    !campaign ||
    campaign.status === CampaignStatus.PENDING ||
    campaign.status === CampaignStatus.REJECTED
  ) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: campaign.id,
    slug: campaign.slug,
    raisedAmount: campaign.raisedAmount,
    targetAmount: campaign.targetAmount,
    status: campaign.status,
    isVerified: campaign.isVerified,
    donorCount: campaign._count.donations,
  });
}
