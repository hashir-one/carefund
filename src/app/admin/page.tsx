import { redirect } from "next/navigation";
import { CampaignStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await requireAdmin();
  if (!admin) {
    redirect("/login?next=/admin");
  }

  const [campaigns, totalCampaigns, pendingCount, activeCount, verifiedCount, aggregate] =
    await Promise.all([
      prisma.campaign.findMany({
        orderBy: [{ createdAt: "desc" }],
        include: {
          user: { select: { name: true, email: true } },
          _count: { select: { donations: { where: { status: "CAPTURED" } } } },
        },
      }),
      prisma.campaign.count(),
      prisma.campaign.count({ where: { status: CampaignStatus.PENDING } }),
      prisma.campaign.count({ where: { status: CampaignStatus.ACTIVE } }),
      prisma.campaign.count({ where: { isVerified: true } }),
      prisma.campaign.aggregate({ _sum: { raisedAmount: true } }),
    ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Admin Verification &amp; Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect submitted hospital estimates and medical proofs before approving campaigns to go
          live.
        </p>
      </div>

      <AdminDashboard
        campaigns={campaigns.map((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          patientName: c.patientName,
          category: c.category,
          story: c.story,
          hospitalName: c.hospitalName,
          city: c.city,
          targetAmount: c.targetAmount,
          raisedAmount: c.raisedAmount,
          deadline: c.deadline.toISOString(),
          coverImage: c.coverImage,
          medicalDocs: c.medicalDocs,
          status: c.status,
          isVerified: c.isVerified,
          rejectionReason: c.rejectionReason,
          createdAt: c.createdAt.toISOString(),
          organizerName: c.user.name,
          organizerEmail: c.user.email,
          donorCount: c._count.donations,
        }))}
        stats={{
          totalCampaigns,
          pendingCount,
          activeCount,
          verifiedCount,
          totalRaised: aggregate._sum.raisedAmount || 0,
        }}
      />
    </div>
  );
}
