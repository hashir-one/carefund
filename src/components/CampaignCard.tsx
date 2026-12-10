import Link from "next/link";
import { Building2, Clock, ShieldCheck, Users } from "lucide-react";
import { formatINR, getDaysLeft, getProgressPercent } from "@/lib/format";

export interface CampaignCardData {
  id: string;
  slug: string;
  title: string;
  patientName: string;
  category: string;
  hospitalName: string;
  city: string;
  targetAmount: number;
  raisedAmount: number;
  deadline: Date | string;
  coverImage: string;
  isVerified: boolean;
  donorCount: number;
}

export function CampaignCard({ campaign }: { campaign: CampaignCardData }) {
  const daysLeft = getDaysLeft(campaign.deadline);
  const progress = getProgressPercent(campaign.raisedAmount, campaign.targetAmount);
  const isUrgent = daysLeft <= 7;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <Link
        href={`/c/${campaign.slug}`}
        className="relative block aspect-[16/10] bg-slate-100 overflow-hidden"
      >
        <img
          src={campaign.coverImage}
          alt={campaign.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-transparent" />
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
          {campaign.isVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified
            </span>
          )}
          {isUrgent && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2.5 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-xs">
              <Clock className="h-3.5 w-3.5" />
              {daysLeft === 0 ? "Urgent: Ends Today" : `Urgent: ${daysLeft}d left`}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
            {campaign.category}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5" />
            {campaign.donorCount} {campaign.donorCount === 1 ? "donor" : "donors"}
          </span>
        </div>

        <Link href={`/c/${campaign.slug}`} className="block">
          <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 group-hover:text-emerald-700">
            {campaign.title}
          </h3>
        </Link>

        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {campaign.hospitalName}, {campaign.city}
          </span>
        </p>

        <div className="mt-auto pt-4 space-y-3">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-bold text-slate-900 tabular-nums">
                {formatINR(campaign.raisedAmount)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                raised of {formatINR(campaign.targetAmount)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">{progress}% funded</span>
              <span>{daysLeft} days left</span>
            </div>
          </div>

          <Link
            href={`/c/${campaign.slug}`}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Donate Now
          </Link>
        </div>
      </div>
    </article>
  );
}
