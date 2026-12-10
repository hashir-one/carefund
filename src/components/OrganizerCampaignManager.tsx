"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PauseCircle,
  PlayCircle,
  Receipt,
  XCircle,
} from "lucide-react";
import type { CampaignStatus, DonationStatus } from "@prisma/client";
import { formatDateTime, formatINR } from "@/lib/format";
import { prepareUploadFile } from "@/lib/imageCompress";
import { DonationStatusBadge } from "@/components/StatusBadge";

interface DonationRow {
  id: string;
  donorName: string;
  donorEmail: string | null;
  message: string | null;
  isAnonymous: boolean;
  amount: number;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  status: DonationStatus;
  createdAt: string;
}

interface UpdateRow {
  id: string;
  title: string;
  content: string;
  receiptImage: string | null;
  createdAt: string;
}

interface OrganizerCampaignManagerProps {
  campaignId: string;
  status: CampaignStatus;
  isVerified: boolean;
  donations: DonationRow[];
  updates: UpdateRow[];
}

export function OrganizerCampaignManager({
  campaignId,
  status,
  isVerified,
  donations,
  updates,
}: OrganizerCampaignManagerProps) {
  const router = useRouter();

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  const [updateTitle, setUpdateTitle] = useState("");
  const [updateContent, setUpdateContent] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");
  const [updateErr, setUpdateErr] = useState("");

  async function handleStatusAction(action: "PAUSE" | "RESUME" | "CLOSE") {
    if (
      action === "CLOSE" &&
      !window.confirm("Are you sure you want to close this campaign? Donations will stop permanently.")
    ) {
      return;
    }

    setActionError("");
    setActionLoading(true);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Unable to update campaign status");
        return;
      }
      router.refresh();
    } catch {
      setActionError("Network error updating campaign status");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReceiptUpload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setUpdateErr("");
    setUploadingReceipt(true);
    try {
      const prepared = await prepareUploadFile(file);
      const formData = new FormData();
      formData.append("file", prepared);
      formData.append("folder", "receipts");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Receipt upload failed");
      }
      setReceiptUrl(data.url);
    } catch (err) {
      setUpdateErr(err instanceof Error ? err.message : "Failed to upload receipt");
    } finally {
      setUploadingReceipt(false);
    }
  }

  async function handlePostUpdate(e: FormEvent) {
    e.preventDefault();
    setUpdateErr("");
    setUpdateMsg("");
    setPostingUpdate(true);

    try {
      const res = await fetch(`/api/campaigns/${campaignId}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: updateTitle,
          content: updateContent,
          receiptImage: receiptUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUpdateErr(data.error || "Failed to post update");
        return;
      }

      setUpdateTitle("");
      setUpdateContent("");
      setReceiptUrl("");
      setUpdateMsg("Campaign update posted and published to supporters.");
      router.refresh();
    } catch {
      setUpdateErr("Network error posting update");
    } finally {
      setPostingUpdate(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Status Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Campaign Controls</h2>
            <p className="text-xs text-slate-500">
              Pause incoming donations temporarily or close the campaign once treatment is settled.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {status === "ACTIVE" && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleStatusAction("PAUSE")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <PauseCircle className="h-4 w-4" />
                Pause Fundraiser
              </button>
            )}

            {status === "PAUSED" && isVerified && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleStatusAction("RESUME")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" />
                Resume Fundraiser
              </button>
            )}

            {(status === "ACTIVE" || status === "PAUSED") && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleStatusAction("CLOSE")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
              >
                <XCircle className="h-4 w-4" />
                Close Campaign
              </button>
            )}

            {status === "PENDING" && (
              <span className="text-xs font-medium text-amber-700">
                Awaiting administrator approval before public donations open.
              </span>
            )}
          </div>
        </div>

        {actionError && (
          <p className="mt-3 text-xs font-medium text-rose-600">{actionError}</p>
        )}
      </div>

      {/* Post Update & Hospital Receipt */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">Post Treatment Update / Bill</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Keep donors informed with surgery progress and uploaded hospital receipts.
          </p>

          {updateErr && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{updateErr}</span>
            </div>
          )}

          {updateMsg && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{updateMsg}</span>
            </div>
          )}

          <form onSubmit={handlePostUpdate} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="updTitle" className="mb-1 block text-xs font-medium text-slate-700">
                Update Title *
              </label>
              <input
                id="updTitle"
                type="text"
                required
                minLength={3}
                value={updateTitle}
                onChange={(e) => setUpdateTitle(e.target.value)}
                placeholder="e.g., ICU Admission & Pharmacy Bill Settled"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="updContent" className="mb-1 block text-xs font-medium text-slate-700">
                Update Details *
              </label>
              <textarea
                id="updContent"
                rows={4}
                required
                minLength={10}
                value={updateContent}
                onChange={(e) => setUpdateContent(e.target.value)}
                placeholder="Share patient recovery status and breakdown of expenses..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Hospital Receipt / Bill Image (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-emerald-400">
                  {uploadingReceipt ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  ) : (
                    <Receipt className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  <span>{receiptUrl ? "Replace Receipt" : "Upload Receipt"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="sr-only"
                    onChange={(e) => handleReceiptUpload(e.target.files)}
                  />
                </label>
                {receiptUrl && (
                  <span className="text-xs font-medium text-emerald-700">Receipt attached</span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={postingUpdate || uploadingReceipt}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {postingUpdate && <Loader2 className="h-4 w-4 animate-spin" />}
              Publish Update
            </button>
          </form>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900">
            Published Updates ({updates.length})
          </h2>
          {updates.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              No updates posted yet. Add your first medical progress update on the left.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {updates.map((u) => (
                <div
                  key={u.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{u.title}</h3>
                    <span className="text-xs text-slate-500">{formatDateTime(u.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                    {u.content}
                  </p>
                  {u.receiptImage && (
                    <a
                      href={u.receiptImage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Open Attached Receipt
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Itemized Donation Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Itemized Donations ({donations.length})
          </h2>
          <p className="text-xs text-slate-500">
            Full ledger including Razorpay payment references and webhook capture status.
          </p>
        </div>

        {donations.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No donation attempts recorded for this campaign yet.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Donation Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {donations.map((d) => (
                <div key={d.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {d.donorName}
                        {d.isAnonymous && (
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            Anonymous
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">{formatDateTime(d.createdAt)}</p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatINR(d.amount)}
                      </p>
                      <DonationStatusBadge status={d.status} />
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600 break-all">
                    {d.razorpayPaymentId || d.razorpayOrderId}
                  </div>
                  {d.message && (
                    <p className="text-[11px] text-slate-600">&ldquo;{d.message}&rdquo;</p>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Donor</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Payment / Order ID</th>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {donations.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {d.donorName}
                          {d.isAnonymous && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              Anonymous
                            </span>
                          )}
                        </p>
                        {d.donorEmail && (
                          <p className="text-[11px] text-slate-500">{d.donorEmail}</p>
                        )}
                        {d.message && (
                          <p className="mt-0.5 max-w-xs truncate text-[11px] text-slate-500">
                            &ldquo;{d.message}&rdquo;
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                        {formatINR(d.amount)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        <div>{d.razorpayPaymentId || "—"}</div>
                        <div className="text-slate-400">{d.razorpayOrderId}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatDateTime(d.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <DonationStatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
