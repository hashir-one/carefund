import Link from "next/link";
import { redirect } from "next/navigation";
import {
  PlusCircle,
  ExternalLink,
  Settings2,
  HeartHandshake,
  Users,
  Activity,
  AlertCircle,
  Pencil,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { formatINR, getProgressPercent } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { CampaignStatusBadge } from "@/components/StatusBadge";
import { CopyLinkButton } from "@/components/CopyLinkButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireAuth();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const campaigns = await prisma.campaign.findMany({
    where: { userId: user.userId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          donations: { where: { status: "CAPTURED" } },
        },
      },
    },
  });

  const totalRaised = campaigns.reduce((sum, c) => sum + c.raisedAmount, 0);
  const activeCount = campaigns.filter((c) => c.status === "ACTIVE").length;
  const totalDonors = campaigns.reduce((sum, c) => sum + c._count.donations, 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Organizer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome back, <span className="font-semibold text-slate-800">{user.name}</span>.
            Track your medical campaigns, upload hospital receipts, and monitor donations.
          </p>
        </div>

        <Link
          href="/dashboard/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <PlusCircle className="h-4 w-4" />
          New Fundraiser
        </Link>
      </div>

      {/* Quick Stats */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <HeartHandshake className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Funds Raised</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(totalRaised)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Activity className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Active Campaigns</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {activeCount}{" "}
                <span className="text-sm font-medium text-slate-500">
                  / {campaigns.length} total
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Verified Supporters</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{totalDonors}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign List */}
      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-lg font-bold text-slate-900">No fundraisers created yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Submit patient details, hospital estimates, and medical proofs to start raising funds.
          </p>
          <Link
            href="/dashboard/new"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <PlusCircle className="h-4 w-4" />
            Create Your First Fundraiser
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {campaigns.map((c) => {
            const pct = getProgressPercent(c.raisedAmount, c.targetAmount);
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                    <img
                      src={c.coverImage}
                      alt={c.title}
                      className="h-36 w-full shrink-0 rounded-xl border border-slate-200 object-cover sm:h-20 sm:w-28"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CampaignStatusBadge status={c.status} />
                        <span className="break-words text-xs text-slate-500">
                          {c.category} • {c.hospitalName}, {c.city}
                        </span>
                      </div>
                      <h2 className="break-words text-base font-bold text-slate-900 sm:text-lg">
                        {c.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                        <span>
                          <strong className="text-slate-900">{formatINR(c.raisedAmount)}</strong>{" "}
                          of {formatINR(c.targetAmount)} ({pct}%)
                        </span>
                        <span className="hidden sm:inline">•</span>
                        <span>{c._count.donations} captured donations</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                    <CopyLinkButton path={`/c/${c.slug}`} />
                    <Link
                      href={`/c/${c.slug}`}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Public Page
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/dashboard/campaigns/${c.id}?edit=1`}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <Link
                      href={`/dashboard/campaigns/${c.id}`}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Manage
                    </Link>
                  </div>
                </div>

                {c.status === "REJECTED" && c.rejectionReason && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <span className="font-semibold">Admin Rejection Note: </span>
                      {c.rejectionReason}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
