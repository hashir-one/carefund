import Link from "next/link";
import { HeartPulse, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <HeartPulse className="h-5 w-5 text-emerald-600" />
          <span className="text-sm font-semibold text-slate-900">CareFund</span>
          <span className="text-xs text-slate-500">
            Hospital &amp; Medical Fundraising Platform
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <ShieldCheck className="h-4 w-4" />
            Medical Document Verification
          </span>
          <span>Razorpay UPI &amp; Card Payments</span>
          <Link href="/dashboard/new" className="font-medium text-slate-700 hover:text-emerald-700">
            Start a Campaign
          </Link>
        </div>
      </div>
    </footer>
  );
}
