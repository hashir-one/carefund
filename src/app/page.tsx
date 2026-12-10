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
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Every fundraiser verified against hospital estimates
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
                Transparent Medical Fundraising When Every Hour Matters
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                CareFund connects patients facing urgent surgeries, NICU care, and critical
                hospital treatments with verified supporters through instant Razorpay UPI &amp; card
                donations and live hospital bill updates.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/dashboard/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  Start a Fundraiser
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#active-fundraisers"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Browse Medical Cases
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <HeartHandshake className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total Medical Aid Raised</p>
                      <p className="text-xl font-bold text-slate-900 tabular-nums">
                        {formatINR(totalRaised)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <FileCheck2 className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Verified Contributions</p>
                      <p className="text-xl font-bold text-slate-900 tabular-nums">
                        {totalCapturedCount} Donations
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Zap className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Real-Time UPI Tracking</p>
                      <p className="text-sm font-semibold text-slate-900">
                        Instant Webhook Fund Updates
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Fundraisers Grid */}
      <section id="active-fundraisers" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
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

        <div className="mb-8">
          <Suspense fallback={<div className="h-20 rounded-xl bg-slate-100 animate-pulse" />}>
            <CampaignFilters initialQuery={query} initialCategory={category} />
          </Suspense>
        </div>

        {campaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-semibold text-slate-900">
              No active fundraisers matched your filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search terms or selecting a different medical category.
            </p>
            <div className="mt-5 flex justify-center gap-3">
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
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
