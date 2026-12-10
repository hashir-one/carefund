import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink, AlertCircle } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { formatINR, getProgressPercent, parseMedicalDocs } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { CampaignStatusBadge } from "@/components/StatusBadge";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { EditCampaignModal } from "@/components/EditCampaignModal";
import { OrganizerCampaignManager } from "@/components/OrganizerCampaignManager";

export const dynamic = "force-dynamic";

export default async function OrganizerCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const { id } = await params;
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
    notFound();
  }

  if (campaign.userId !== user.userId && user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const pct = getProgressPercent(campaign.raisedAmount, campaign.targetAmount);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Organizer Dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <EditCampaignModal
            campaign={{
              id: campaign.id,
              slug: campaign.slug,
              title: campaign.title,
              patientName: campaign.patientName,
              category: campaign.category,
              hospitalName: campaign.hospitalName,
              city: campaign.city,
              targetAmount: campaign.targetAmount,
              deadline: campaign.deadline.toISOString(),
              story: campaign.story,
              coverImage: campaign.coverImage,
              medicalDocs: parseMedicalDocs(campaign.medicalDocs),
              status: campaign.status,
            }}
          />
          <CopyLinkButton path={`/c/${campaign.slug}`} />
          <Link
            href={`/c/${campaign.slug}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            View Public Page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <CampaignStatusBadge status={campaign.status} />
              <span className="break-words text-xs text-slate-500">
                {campaign.patientName} • {campaign.hospitalName}, {campaign.city}
              </span>
            </div>
            <h1 className="break-words text-xl font-extrabold text-slate-900 sm:text-2xl">
              {campaign.title}
            </h1>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
              {formatINR(campaign.raisedAmount)}
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              of {formatINR(campaign.targetAmount)} goal ({pct}%)
            </p>
          </div>
        </div>

        {campaign.status === "REJECTED" && campaign.rejectionReason && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <span className="font-semibold">Rejection Reason: </span>
              {campaign.rejectionReason}
            </div>
          </div>
        )}
      </div>

      <OrganizerCampaignManager
        campaignId={campaign.id}
        status={campaign.status}
        isVerified={campaign.isVerified}
        donations={campaign.donations.map((d) => ({
          id: d.id,
          donorName: d.donorName,
          donorEmail: d.donorEmail,
          message: d.message,
          isAnonymous: d.isAnonymous,
          amount: d.amount,
          razorpayOrderId: d.razorpayOrderId,
          razorpayPaymentId: d.razorpayPaymentId,
          status: d.status,
          createdAt: d.createdAt.toISOString(),
        }))}
        updates={campaign.updates.map((u) => ({
          id: u.id,
          title: u.title,
          content: u.content,
          receiptImage: u.receiptImage,
          createdAt: u.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
