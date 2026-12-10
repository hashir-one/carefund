"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  AlertCircle,
  FileText,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { CAMPAIGN_CATEGORIES, type MedicalDocItem } from "@/lib/format";

export function CreateCampaignForm() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [patientName, setPatientName] = useState("");
  const [category, setCategory] = useState<string>(CAMPAIGN_CATEGORIES[0]);
  const [hospitalName, setHospitalName] = useState("");
  const [city, setCity] = useState("");
  const [targetAmount, setTargetAmount] = useState("250000");
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    return d.toISOString().split("T")[0];
  });
  const [story, setStory] = useState("");

  const [coverImage, setCoverImage] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);

  const [medicalDocs, setMedicalDocs] = useState<MedicalDocItem[]>([]);
  const [uploadingDocs, setUploadingDocs] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function uploadSingleFile(file: File, folder: "campaigns" | "proofs"): Promise<MedicalDocItem> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Upload failed for ${file.name}`);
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
        throw new Error("Cover photo must be a JPEG, PNG, or WebP image.");
      }
      setCoverImage(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload cover photo");
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleMedicalDocsChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    setUploadingDocs(true);
    try {
      const nextDocs: MedicalDocItem[] = [];
      for (const file of Array.from(files)) {
        const uploaded = await uploadSingleFile(file, "proofs");
        nextDocs.push(uploaded);
      }
      setMedicalDocs((prev) => [...prev, ...nextDocs].slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload medical proof");
    } finally {
      setUploadingDocs(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!coverImage) {
      setError("Please upload a patient/campaign cover image.");
      return;
    }
    if (medicalDocs.length === 0) {
      setError("Please upload at least one hospital estimate or medical proof file.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit fundraiser");
        return;
      }

      router.push(`/dashboard/campaigns/${data.campaign.id}`);
      router.refresh();
    } catch {
      setError("Network error submitting fundraiser.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <h2 className="text-lg font-bold text-slate-900">1. Patient &amp; Hospital Details</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-slate-700">
              Fundraiser Title *
            </label>
            <input
              id="title"
              type="text"
              required
              minLength={10}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Urgent Pediatric Heart Surgery for 6-Year-Old Aarav"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="patientName" className="mb-1.5 block text-sm font-medium text-slate-700">
              Patient Full Name *
            </label>
            <input
              id="patientName"
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient name"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="category" className="mb-1.5 block text-sm font-medium text-slate-700">
              Medical Category *
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              {CAMPAIGN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hospitalName" className="mb-1.5 block text-sm font-medium text-slate-700">
              Treating Hospital Name *
            </label>
            <input
              id="hospitalName"
              type="text"
              required
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              placeholder="e.g., Apollo Hospitals"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="city" className="mb-1.5 block text-sm font-medium text-slate-700">
              City *
            </label>
            <input
              id="city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Bengaluru"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="targetAmount" className="mb-1.5 block text-sm font-medium text-slate-700">
              Goal Amount (INR) *
            </label>
            <input
              id="targetAmount"
              type="number"
              required
              min={1000}
              step={1}
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="deadline" className="mb-1.5 block text-sm font-medium text-slate-700">
              Target Deadline *
            </label>
            <input
              id="deadline"
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <h2 className="text-lg font-bold text-slate-900">2. Cover Photo &amp; Medical Proofs</h2>
        <p className="text-xs text-slate-500">
          Max 5 MB per file. Cover photo supports JPEG, PNG, or WebP. Medical proofs support JPEG, PNG, WebP, or PDF.
        </p>

        {/* Cover Upload */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Patient / Campaign Cover Photo *
          </label>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {coverImage && (
              <img
                src={coverImage}
                alt="Cover preview"
                className="h-28 w-44 rounded-xl border border-slate-200 object-cover"
              />
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/40">
              {uploadingCover ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              ) : (
                <ImagePlus className="h-4 w-4 text-emerald-600" />
              )}
              <span>{coverImage ? "Replace Cover Photo" : "Upload Cover Photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => handleCoverChange(e.target.files)}
              />
            </label>
          </div>
        </div>

        {/* Multi Medical Proof Upload */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Hospital Estimate / Medical Reports / Doctor Letters *
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50">
            {uploadingDocs ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <Upload className="h-4 w-4 text-emerald-600" />
            )}
            <span>Add Medical Proof Files (Multiple allowed)</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => handleMedicalDocsChange(e.target.files)}
            />
          </label>

          {medicalDocs.length > 0 && (
            <ul className="mt-3 space-y-2">
              {medicalDocs.map((doc, index) => (
                <li
                  key={`${doc.url}-${index}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate font-medium text-slate-800">{doc.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setMedicalDocs((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    aria-label="Remove document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-slate-900">3. Patient Story &amp; Treatment Plan</h2>
        <textarea
          required
          rows={7}
          minLength={30}
          value={story}
          onChange={(e) => setStory(e.target.value)}
          placeholder="Explain the diagnosis, urgency of treatment, doctor recommendations, and how funds will be used..."
          className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-relaxed focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={submitting || uploadingCover || uploadingDocs}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit for Admin Verification
        </button>
      </div>
    </form>
  );
}
