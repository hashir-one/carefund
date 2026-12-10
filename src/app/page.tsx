import Link from "next/link";
import { Suspense } from "react";
import { CampaignStatus, Prisma } from "@prisma/client";
import { HeartHandshake, ShieldCheck, Zap, ArrowRight, FileCheck2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/format";
import { CampaignCard } from "@/components/CampaignCard";
import { CampaignFilters } from "@/components/CampaignFilters";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const category = typeof params.category === "string" ? params.category.trim() : "";

  const where: Prisma.CampaignWhereInput = {
    status: CampaignStatus.ACTIVE,
  };

  if (category && category !== "All") {
    where.category = category;
  }

  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { hospitalName: { contains: query, mode: "insensitive" } },
      { city: { contains: query, mode: "insensitive" } },
      { patientName: { contains: query, mode: "insensitive" } },
    ];
  }

  const [campaigns, totalAggregate, totalCapturedCount] = await Promise.all([
    prisma.campaign.findMany({
      where,
      orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        patientName: true,
        category: true,
        hospitalName: true,
        city: true,
        targetAmount: true,
        raisedAmount: true,
        deadline: true,
        coverImage: true,
        isVerified: true,
        _count: {
          select: {
            donations: {
              where: { status: "CAPTURED" },
            },
          },
        },
      },
    }),
    prisma.campaign.aggregate({
      where: { status: { in: [CampaignStatus.ACTIVE, CampaignStatus.COMPLETED] } },
      _sum: { raisedAmount: true },
      _count: true,
    }),
    prisma.donation.count({
      where: { status: "CAPTURED" },
    }),
  ]);

  const totalRaised = totalAggregate._sum.raisedAmount || 0;

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-gradient-to-br from-white via-emerald-50/40 to-slate-100">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="min-w-0 lg:col-span-6 space-y-4 sm:space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Verified against hospital estimates &amp; medical proofs
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
                Transparent Medical Fundraising When Every Hour Matters
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                CareFund connects patients facing urgent surgeries, NICU care, and critical
                hospital treatments with verified supporters through instant Razorpay UPI &amp; card
                donations and live hospital bill updates.
              </p>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href="/dashboard/new"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  Start a Fundraiser
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#active-fundraisers"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Browse Medical Cases
                </a>
              </div>

              {/* Compact Trust Stats */}
              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <HeartHandshake className="h-4 w-4 text-emerald-600" />
                    <span>Aid Raised</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                    {formatINR(totalRaised)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <FileCheck2 className="h-4 w-4 text-emerald-600" />
                    <span>Donations</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                    {totalCapturedCount} Verified
                  </p>
                </div>

                <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:col-span-1">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <Zap className="h-4 w-4 text-emerald-600" />
                    <span>Live Updates</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900">UPI &amp; Receipts</p>
                </div>
              </div>
            </div>

            {/* Hero Editorial Visual */}
            <div className="min-w-0 lg:col-span-6">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  <img
                    src="/images/hero-care.jpg"
                    alt="Doctor consulting with a patient family in a modern hospital"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent" />
                <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 text-white">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Direct Hospital Accountability
                    </p>
                    <p className="text-sm font-bold sm:text-base">
                      Every proof inspected before going live
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-3 py-1 text-xs font-semibold text-white shadow">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    100% Verified
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Fundraisers Grid */}
      <section id="active-fundraisers" className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mb-5 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Active Medical Fundraisers
            </h2>
            <p className="text-sm text-slate-600">
              Verified hospital cases currently accepting urgent support.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Showing {campaigns.length} active {campaigns.length === 1 ? "campaign" : "campaigns"}
          </span>
        </div>

        <div className="mb-7">
          <Suspense fallback={<div className="h-20 rounded-xl bg-slate-100 animate-pulse" />}>
            <CampaignFilters initialQuery={query} initialCategory={category} />
          </Suspense>
        </div>

        {campaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center sm:p-12">
            <p className="text-base font-semibold text-slate-900">
              No active fundraisers matched your filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search terms or selecting a different medical category.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                View All Active Cases
              </Link>
              <Link
                href="/dashboard/new"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Start a Fundraiser
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {campaigns.map((c) => (
              <CampaignCard
                key={c.id}
                campaign={{
                  ...c,
                  donorCount: c._count.donations,
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
