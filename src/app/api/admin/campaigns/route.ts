import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const VALID_STATUSES = new Set<string>(Object.values(CampaignStatus));

export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const statusParam = request.nextUrl.searchParams.get("status")?.toUpperCase() || "";
  const where = VALID_STATUSES.has(statusParam)
    ? { status: statusParam as CampaignStatus }
    : {};

  const [campaigns, totalCampaigns, pendingCount, activeCount, verifiedCount, aggregate] =
    await Promise.all([
      prisma.campaign.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        include: {
          user: { select: { id: true, name: true, email: true } },
          _count: { select: { donations: { where: { status: "CAPTURED" } } } },
        },
      }),
      prisma.campaign.count(),
      prisma.campaign.count({ where: { status: CampaignStatus.PENDING } }),
      prisma.campaign.count({ where: { status: CampaignStatus.ACTIVE } }),
      prisma.campaign.count({ where: { isVerified: true } }),
      prisma.campaign.aggregate({ _sum: { raisedAmount: true } }),
    ]);

  return NextResponse.json({
    campaigns,
    stats: {
      totalCampaigns,
      pendingCount,
      activeCount,
      verifiedCount,
      totalRaised: aggregate._sum.raisedAmount || 0,
    },
  });
}
