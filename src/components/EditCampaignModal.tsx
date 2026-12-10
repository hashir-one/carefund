"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CampaignStatus } from "@prisma/client";
import { CAMPAIGN_CATEGORIES, type MedicalDocItem } from "@/lib/format";
import { prepareUploadFile } from "@/lib/imageCompress";

export interface EditableCampaignData {
  id: string;
  slug: string;
  title: string;
  patientName: string;
  category: string;
  hospitalName: string;
  city: string;
  targetAmount: number;
  deadline: string;
  story: string;
  coverImage: string;
  medicalDocs: MedicalDocItem[];
  status: CampaignStatus;
}

export function EditCampaignModal({ campaign }: { campaign: EditableCampaignData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState(campaign.title);
  const [patientName, setPatientName] = useState(campaign.patientName);
  const [category, setCategory] = useState(campaign.category);
  const [hospitalName, setHospitalName] = useState(campaign.hospitalName);
  const [city, setCity] = useState(campaign.city);
  const [targetAmount, setTargetAmount] = useState(String(campaign.targetAmount));
  const [deadline, setDeadline] = useState(campaign.deadline.split("T")[0]);
  const [story, setStory] = useState(campaign.story);
  const [coverImage, setCoverImage] = useState(campaign.coverImage);
  const [medicalDocs, setMedicalDocs] = useState<MedicalDocItem[]>(campaign.medicalDocs);

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("edit") === "1") {
      setOpen(true);
    }
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [open]);

  async function uploadSingleFile(
    rawFile: File,
    folder: "campaigns" | "proofs"
  ): Promise<MedicalDocItem> {
    const prepared = await prepareUploadFile(rawFile);
    const formData = new FormData();
    formData.append("file", prepared);
    formData.append("folder", folder);
    const res = await fetch("/api/upload", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Upload failed");
    }
    return data as MedicalDocItem;
  }

  async function handleCoverChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setError("");
    setUploadingCover(true);
    try {
      const uploaded = await uploadSingleFile(file, "campaigns");
      if (uploaded.mimeType === "application/pdf") {
        throw new Error("Cover photo must be JPEG, PNG, or WebP.");
      }
      setCoverImage(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload cover photo");
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleDocsChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    setUploadingDocs(true);
    try {
      const next: MedicalDocItem[] = [];
      for (const file of Array.from(files)) {
        next.push(await uploadSingleFile(file, "proofs"));
      }
      setMedicalDocs((prev) => [...prev, ...next].slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload proof");
    } finally {
      setUploadingDocs(false);
    }
  }

  async function saveChanges(resubmit = false, e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setSavedNotice("");

    if (!coverImage) {
      setError("Cover image is required.");
      return;
    }
    if (medicalDocs.length === 0) {
      setError("At least one medical proof is required.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE",
          title,
          patientName,
          category,
          hospitalName,
          city,
          targetAmount: Number(targetAmount),
          deadline,
          story,
          coverImage,
          medicalDocs,
          resubmit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save campaign details");
        return;
      }

      setSavedNotice(
        resubmit ? "Campaign updated and resubmitted for verification." : "Campaign details saved."
      );
      router.refresh();
      setTimeout(() => {
        setOpen(false);
        setSavedNotice("");
        if (typeof window !== "undefined" && window.location.search.includes("edit=1")) {
          window.history.replaceState({}, "", `/dashboard/campaigns/${campaign.id}`);
        }
      }, 650);
    } catch {
      setError("Network error saving campaign details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit Details
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  Edit Campaign Details
                </h2>
                <p className="break-all text-xs text-slate-500">
                  Public link <span className="font-mono text-slate-700">/c/{campaign.slug}</span>{" "}
                  remains unchanged so existing shared links stay active.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close edit modal"
                className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void saveChanges(false, e)}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5"
            >
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {savedNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{savedNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Campaign Title *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  >
                    {CAMPAIGN_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Hospital Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Goal Amount (INR) *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min={1000}
                    step={1}
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Target Deadline *
                  </label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  />
                </div>
              </div>

              {/* Cover Photo Replace */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Cover Photo
                </label>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <img
                    src={coverImage}
                    alt="Cover preview"
                    className="h-24 w-40 rounded-xl border border-slate-200 object-cover"
                  />
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    {uploadingCover ? (
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-emerald-600" />
                    )}
                    <span>{uploadingCover ? "Uploading..." : "Replace Cover Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => handleCoverChange(e.target.files)}
                    />
                  </label>
                </div>
              </div>

              {/* Medical Proofs */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Medical Proof Documents ({medicalDocs.length})
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100">
                    {uploadingDocs ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Add Proofs</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="sr-only"
                      onChange={(e) => handleDocsChange(e.target.files)}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {medicalDocs.map((doc, idx) => (
                    <div
                      key={`${doc.url}-${idx}`}
                      className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                    >
                      {doc.mimeType === "application/pdf" ? (
                        <div className="flex aspect-[4/3] flex-col items-center justify-center p-2 text-center">
                          <FileText className="h-6 w-6 text-emerald-600" />
                          <span className="mt-1 line-clamp-1 text-[10px] text-slate-700">
                            {doc.name}
                          </span>
                        </div>
                      ) : (
                        <div className="aspect-[4/3] bg-slate-100">
                          <img
                            src={doc.url}
                            alt={doc.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      {medicalDocs.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMedicalDocs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove proof"
                          className="absolute right-1 top-1 rounded-full bg-white/95 p-1 text-slate-600 shadow hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Patient Story *
                </label>
                <textarea
                  rows={5}
                  required
                  minLength={30}
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base leading-relaxed focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                {campaign.status === "REJECTED" && (
                  <button
                    type="button"
                    disabled={saving || uploadingCover || uploadingDocs}
                    onClick={() => void saveChanges(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save &amp; Resubmit for Review
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving || uploadingCover || uploadingDocs}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
