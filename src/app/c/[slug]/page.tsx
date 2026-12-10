import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignStatus } from "@prisma/client";
import {
  ArrowLeft,
  Building2,
  Clock,
  ShieldCheck,
  Users,
  AlertTriangle,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  formatINR,
  getDaysLeft,
  getProgressPercent,
  parseMedicalDocs,
} from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { isRazorpayTestMode } from "@/lib/razorpay";
import { CampaignStatusBadge } from "@/components/StatusBadge";
import { CampaignTabs } from "@/components/CampaignTabs";
import { DonationCard } from "@/components/DonationCard";
import { ShareToolkit } from "@/components/ShareToolkit";
import { MobileStickyDonateBar } from "@/components/MobileStickyDonateBar";

export const dynamic = "force-dynamic";

function toAbsoluteUrl(pathOrUrl: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  return `${base}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await prisma.campaign.findUnique({
    where: { slug },
    select: {
      title: true,
      patientName: true,
      hospitalName: true,
      city: true,
      raisedAmount: true,
      targetAmount: true,
      coverImage: true,
      status: true,
    },
  });

  if (
    !campaign ||
    campaign.status === CampaignStatus.PENDING ||
    campaign.status === CampaignStatus.REJECTED
  ) {
    return {
      title: "Medical Fundraiser",
    };
  }

  const raisedText = formatINR(campaign.raisedAmount);
  const goalText = formatINR(campaign.targetAmount);
  const description = `${raisedText} raised of ${goalText} goal for ${campaign.patientName} at ${campaign.hospitalName}, ${campaign.city}. Donate securely via UPI on CareFund.`;
  const imageUrl = toAbsoluteUrl(campaign.coverImage);
  const canonicalUrl = toAbsoluteUrl(`/c/${slug}`);

  return {
    title: `${campaign.title} (${raisedText} / ${goalText})`,
    description,
    openGraph: {
      title: campaign.title,
      description,
      url: canonicalUrl,
      type: "website",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 675,
          alt: campaign.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: campaign.title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getSession();

  const campaign = await prisma.campaign.findUnique({
    where: { slug },
    include: {
      user: { select: { id: true, name: true } },
      updates: {
        orderBy: { createdAt: "desc" },
      },
      donations: {
        where: { status: "CAPTURED" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          donorName: true,
          isAnonymous: true,
          amount: true,
          message: true,
          createdAt: true,
        },
      },
    },
  });

  if (!campaign) {
    notFound();
  }

  const canPreviewUnpublished =
    session && (session.role === "ADMIN" || session.userId === campaign.userId);

  if (
    (campaign.status === CampaignStatus.PENDING ||
      campaign.status === CampaignStatus.REJECTED) &&
    !canPreviewUnpublished
  ) {
    notFound();
  }

  const medicalDocs = parseMedicalDocs(campaign.medicalDocs);
  const daysLeft = getDaysLeft(campaign.deadline);
  const progress = getProgressPercent(campaign.raisedAmount, campaign.targetAmount);
  const isUrgent = daysLeft <= 7 && campaign.status === CampaignStatus.ACTIVE;
  const shareUrl = toAbsoluteUrl(`/c/${campaign.slug}`);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Active Fundraisers
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {campaign.isVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified Medical Case
            </span>
          )}
          <CampaignStatusBadge status={campaign.status} />
        </div>
      </div>

      {canPreviewUnpublished &&
        (campaign.status === CampaignStatus.PENDING ||
          campaign.status === CampaignStatus.REJECTED) && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Preview Mode ({campaign.status}) — Not publicly listed
              </p>
              <p className="text-xs text-amber-800">
                Only the organizer and platform administrators can see this page until it is approved.
              </p>
            </div>
          </div>
        )}

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left Main Content */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative aspect-[16/9] bg-slate-100">
              <img
                src={campaign.coverImage}
                alt={campaign.title}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/50 to-transparent" />
              {isUrgent && (
                <div className="absolute left-3.5 top-3.5 sm:left-4 sm:top-4 inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow">
                  <Clock className="h-3.5 w-3.5" />
                  {daysLeft === 0 ? "URGENT: Final Day" : `URGENT: ${daysLeft} Days Left`}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {campaign.category}
                </span>
                <span className="text-xs text-slate-500">
                  Organized by <strong className="text-slate-700">{campaign.user.name}</strong>
                </span>
              </div>

              <h1 className="break-words text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                {campaign.title}
              </h1>

              <p className="mt-2.5 flex items-start gap-1.5 text-sm text-slate-600">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span className="min-w-0 break-words">
                  {campaign.hospitalName}, {campaign.city}
                </span>
              </p>

              {/* Progress summary bar */}
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatINR(campaign.raisedAmount)}
                    </span>
                    <span className="ml-2 text-sm text-slate-500 tabular-nums">
                      raised of {formatINR(campaign.targetAmount)} goal
                    </span>
                  </div>
                  <span className="text-sm font-bold text-emerald-700">{progress}% funded</span>
                </div>

                <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-700"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-emerald-600" />
                    {campaign.donations.length}{" "}
                    {campaign.donations.length === 1 ? "supporter" : "supporters"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      isUrgent ? "font-bold text-rose-600" : ""
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {daysLeft} days remaining
                  </span>
                </div>
              </div>
            </div>
          </div>

          <CampaignTabs
            story={campaign.story}
            patientName={campaign.patientName}
            hospitalName={campaign.hospitalName}
            city={campaign.city}
            category={campaign.category}
            medicalDocs={medicalDocs}
            updates={campaign.updates.map((u) => ({
              id: u.id,
              title: u.title,
              content: u.content,
              receiptImage: u.receiptImage,
              createdAt: u.createdAt.toISOString(),
            }))}
            donations={campaign.donations.map((d) => ({
              id: d.id,
              donorName: d.donorName,
              isAnonymous: d.isAnonymous,
              amount: d.amount,
              message: d.message,
              createdAt: d.createdAt.toISOString(),
            }))}
          />
        </div>

        {/* Right Sticky Donation & Share Sidebar */}
        <div className="min-w-0 space-y-6 lg:col-span-4">
          <div className="lg:sticky lg:top-24 space-y-6">
            <DonationCard
              campaignId={campaign.id}
              campaignSlug={campaign.slug}
              campaignTitle={campaign.title}
              campaignStatus={campaign.status}
              isTestMode={isRazorpayTestMode()}
            />

            <ShareToolkit
              slug={campaign.slug}
              title={campaign.title}
              patientName={campaign.patientName}
              hospitalName={campaign.hospitalName}
              city={campaign.city}
              coverImage={campaign.coverImage}
              raisedAmount={campaign.raisedAmount}
              targetAmount={campaign.targetAmount}
              deadline={campaign.deadline.toISOString()}
              isVerified={campaign.isVerified}
              shareUrl={shareUrl}
            />
          </div>
        </div>
      </div>

      {/* Mobile Fixed Sticky Bottom Action Bar */}
      <MobileStickyDonateBar
        raisedAmount={campaign.raisedAmount}
        progressPercent={progress}
        isActive={campaign.status === CampaignStatus.ACTIVE}
      />
    </div>
  );
}
