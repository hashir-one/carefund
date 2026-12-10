"use client";

import { Heart, Share2 } from "lucide-react";
import { formatINR } from "@/lib/format";

interface MobileStickyDonateBarProps {
  raisedAmount: number;
  progressPercent: number;
  isActive: boolean;
}

export function MobileStickyDonateBar({
  raisedAmount,
  progressPercent,
  isActive,
}: MobileStickyDonateBarProps) {
  function scrollToElement(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur shadow-[0_-6px_20px_-6px_rgba(15,23,42,0.12)] lg:hidden">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-slate-900 tabular-nums">
            {formatINR(raisedAmount)}
          </p>
          <p className="text-[11px] font-medium text-emerald-700">{progressPercent}% funded</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => scrollToElement("share-toolkit")}
            aria-label="Jump to Share Toolkit"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>

          {isActive && (
            <button
              type="button"
              onClick={() => scrollToElement("donate-card")}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
            >
              <Heart className="h-3.5 w-3.5" />
              Donate Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
