"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSearch,
  FileText,
  HeartHandshake,
  Loader2,
  PauseCircle,
  Pencil,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type { CampaignStatus } from "@prisma/client";
import { formatDateTime, formatINR, parseMedicalDocs } from "@/lib/format";
import { CampaignStatusBadge } from "@/components/StatusBadge";

export interface AdminCampaignItem {
  id: string;
  slug: string;
  title: string;
  patientName: string;
  category: string;
  story: string;
  hospitalName: string;
  city: string;
  targetAmount: number;
  raisedAmount: number;
  deadline: string;
  coverImage: string;
  medicalDocs: unknown;
  status: CampaignStatus;
  isVerified: boolean;
  rejectionReason: string | null;
  createdAt: string;
  organizerName: string;
  organizerEmail: string;
  donorCount: number;
}

interface AdminDashboardProps {
  campaigns: AdminCampaignItem[];
  stats: {
    totalCampaigns: number;
    pendingCount: number;
    activeCount: number;
    verifiedCount: number;
    totalRaised: number;
  };
}

const STATUS_FILTERS: Array<{ label: string; value: string }> = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Active", value: "ACTIVE" },
  { label: "Paused", value: "PAUSED" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Rejected", value: "REJECTED" },
];

export function AdminDashboard({ campaigns, stats }: AdminDashboardProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [inspecting, setInspecting] = useState<AdminCampaignItem | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const q = searchQuery.trim().toLowerCase();
  const filtered = campaigns.filter((c) => {
    if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.patientName.toLowerCase().includes(q) ||
      c.hospitalName.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.organizerName.toLowerCase().includes(q)
    );
  });

  async function moderate(
    campaignId: string,
    action: "APPROVE" | "REJECT" | "PAUSE" | "RESUME" | "COMPLETE",
    reason?: string
  ) {
    setError("");
    setBusyId(campaignId);
    try {
      const res = await fetch(`/api/admin/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          rejectionReason: reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Moderation action failed");
        return;
      }

      setInspecting(null);
      setRejectingId(null);
      setRejectionReason("");
      router.refresh();
    } catch {
      setError("Network error applying moderation action");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Review</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {stats.pendingCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Active Campaigns</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {stats.activeCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Verified Cases</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {stats.verifiedCount} / {stats.totalCampaigns}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <HeartHandshake className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">Platform Total Raised</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(stats.totalRaised)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search + Status Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, hospital, organizer..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-xs"
          />
        </div>
      </div>

      {/* Mobile Stacked Moderation Cards */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No campaigns matched this filter.
          </div>
        ) : (
          filtered.map((c) => {
            const isBusy = busyId === c.id;
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={c.coverImage}
                    alt={c.title}
                    className="h-16 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CampaignStatusBadge status={c.status} />
                      {c.isVerified && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="break-words text-sm font-bold text-slate-900 line-clamp-2">{c.title}</p>
                    <p className="break-words text-xs text-slate-500">
                      {c.hospitalName}, {c.city}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div>
                    <p className="font-medium text-slate-700">{c.organizerName}</p>
                    <p className="text-[11px] text-slate-500">{c.donorCount} donors</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-bold text-slate-900">{formatINR(c.raisedAmount)}</p>
                    <p className="text-[11px] text-slate-500">of {formatINR(c.targetAmount)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setInspecting(c)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 cursor-pointer"
                  >
                    <FileSearch className="h-3.5 w-3.5 text-emerald-600" />
                    Inspect Proofs
                  </button>

                  <Link
                    href={`/dashboard/campaigns/${c.id}?edit=1`}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 font-semibold text-emerald-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Link>

                  {c.status !== "ACTIVE" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => moderate(c.id, "APPROVE")}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => moderate(c.id, "PAUSE")}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 font-semibold text-amber-800 disabled:opacity-50 cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Pause
                    </button>
                  )}

                  {c.status !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectingId(c.id);
                        setRejectionReason(c.rejectionReason || "");
                      }}
                      className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject Campaign
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Campaigns Moderation Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-semibold">Campaign &amp; Hospital</th>
                <th className="px-4 py-3 font-semibold">Organizer</th>
                <th className="px-4 py-3 font-semibold">Progress</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    No campaigns in this status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const isBusy = busyId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={c.coverImage}
                            alt={c.title}
                            className="h-12 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                          <div>
                            <p className="font-bold text-slate-900 line-clamp-1">{c.title}</p>
                            <p className="text-slate-500">
                              {c.patientName} • {c.hospitalName}, {c.city}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Submitted {formatDateTime(c.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{c.organizerName}</p>
                        <p className="text-slate-500">{c.organizerEmail}</p>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <p className="font-bold text-slate-900">{formatINR(c.raisedAmount)}</p>
                        <p className="text-slate-500">Goal: {formatINR(c.targetAmount)}</p>
                        <p className="text-[11px] text-slate-400">{c.donorCount} donors</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          <CampaignStatusBadge status={c.status} />
                          {c.isVerified && (
                            <span className="block text-[11px] font-semibold text-emerald-700">
                              Verified
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setInspecting(c)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <FileSearch className="h-3.5 w-3.5 text-emerald-600" />
                            Inspect Proofs
                          </button>

                          <Link
                            href={`/dashboard/campaigns/${c.id}?edit=1`}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Link>

                          {c.status !== "ACTIVE" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => moderate(c.id, "APPROVE")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              )}
                              Approve &amp; Verify
                            </button>
                          )}

                          {c.status === "ACTIVE" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => moderate(c.id, "PAUSE")}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                            >
                              <PauseCircle className="h-3.5 w-3.5" />
                              Pause
                            </button>
                          )}

                          {c.status !== "REJECTED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectingId(c.id);
                                setRejectionReason(c.rejectionReason || "");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reject Reason Modal */}
      {rejectingId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setRejectingId(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900">Reject Fundraiser</h3>
            <p className="mt-1 text-xs text-slate-500">
              Provide a clear reason for the organizer (e.g., illegible hospital estimate or missing
              doctor signature).
            </p>
            <textarea
              rows={4}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter rejection reason (min 5 characters)..."
              className="mt-4 w-full rounded-xl border border-slate-200 p-3 text-base focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 sm:text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectingId || rejectionReason.trim().length < 5}
                onClick={() => moderate(rejectingId, "REJECT", rejectionReason.trim())}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Medical Proof Inspection Modal */}
      {inspecting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setInspecting(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-base font-bold text-slate-900">{inspecting.title}</h3>
                <p className="break-words text-xs text-slate-500">
                  {inspecting.patientName} • {inspecting.hospitalName}, {inspecting.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspecting(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <img
                  src={inspecting.coverImage}
                  alt={inspecting.title}
                  className="h-48 w-full min-w-0 rounded-xl border border-slate-200 object-cover"
                />
                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2 break-words">
                  <p>
                    <strong>Organizer:</strong> {inspecting.organizerName} (
                    {inspecting.organizerEmail})
                  </p>
                  <p>
                    <strong>Goal:</strong> {formatINR(inspecting.targetAmount)}
                  </p>
                  <p>
                    <strong>Deadline:</strong> {formatDateTime(inspecting.deadline)}
                  </p>
                  <p className="whitespace-pre-line text-slate-600 line-clamp-5">
                    {inspecting.story}
                  </p>
                  <Link
                    href={`/c/${inspecting.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                  >
                    Open Preview Page
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div>
                <h4 className="mb-3 text-sm font-bold text-slate-900">
                  Uploaded Medical Proofs ({parseMedicalDocs(inspecting.medicalDocs).length})
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  {parseMedicalDocs(inspecting.medicalDocs).map((doc, idx) => {
                    const isPdf =
                      doc.mimeType === "application/pdf" || doc.url.toLowerCase().endsWith(".pdf");
                    return (
                      <div
                        key={`${doc.url}-${idx}`}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        {isPdf ? (
                          <div className="p-4">
                            <div className="mb-2 flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                                <FileText className="h-4 w-4 text-emerald-600" />
                                {doc.name}
                              </span>
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-emerald-700 hover:underline"
                              >
                                Open PDF
                              </a>
                            </div>
                            <iframe
                              src={doc.url}
                              title={doc.name}
                              className="h-64 w-full rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                        ) : (
                          <div>
                            <a href={doc.url} target="_blank" rel="noopener noreferrer">
                              <img
                                src={doc.url}
                                alt={doc.name}
                                className="h-64 w-full object-contain bg-white"
                              />
                            </a>
                            <div className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2 text-xs">
                              <span className="truncate font-medium text-slate-700">{doc.name}</span>
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-emerald-700 hover:underline"
                              >
                                Full Size
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <Link
                href={`/dashboard/campaigns/${inspecting.id}?edit=1`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Details
              </Link>
              {inspecting.status !== "REJECTED" && (
                <button
                  type="button"
                  onClick={() => {
                    const id = inspecting.id;
                    const reason = inspecting.rejectionReason || "";
                    setInspecting(null);
                    setRejectingId(id);
                    setRejectionReason(reason);
                  }}
                  className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  Reject with Reason
                </button>
              )}
              {inspecting.status === "ACTIVE" && (
                <button
                  type="button"
                  onClick={() => moderate(inspecting.id, "PAUSE")}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Pause Campaign
                </button>
              )}
              {inspecting.status !== "ACTIVE" && (
                <button
                  type="button"
                  onClick={() => moderate(inspecting.id, "APPROVE")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Approve &amp; Verify
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
