"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { CAMPAIGN_CATEGORIES, type MedicalDocItem } from "@/lib/format";
import { prepareUploadFile } from "@/lib/imageCompress";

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

  const [optimizeNote, setOptimizeNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function uploadSingleFile(
    rawFile: File,
    folder: "campaigns" | "proofs"
  ): Promise<{ item: MedicalDocItem; optimized: boolean }> {
    const prepared = await prepareUploadFile(rawFile);
    const optimized = prepared.size !== rawFile.size;

    const formData = new FormData();
    formData.append("file", prepared);
    formData.append("folder", folder);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Upload failed for ${rawFile.name}`);
    }
    return { item: data as MedicalDocItem, optimized };
  }

  async function handleCoverChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setError("");
    setOptimizeNote("");
    setUploadingCover(true);
    try {
      const { item, optimized } = await uploadSingleFile(file, "campaigns");
      if (item.mimeType === "application/pdf") {
        throw new Error("Cover photo must be a JPEG, PNG, or WebP image.");
      }
      setCoverImage(item.url);
      if (optimized) {
        setOptimizeNote(
          `Optimized cover photo from ${(file.size / 1024 / 1024).toFixed(1)} MB to ${(item.size ? item.size / 1024 : 0).toFixed(0)} KB for fast loading.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload cover photo");
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleMedicalDocsChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    setOptimizeNote("");
    setUploadingDocs(true);
    try {
      const nextDocs: MedicalDocItem[] = [];
      let compressedCount = 0;
      for (const file of Array.from(files)) {
        const { item, optimized } = await uploadSingleFile(file, "proofs");
        nextDocs.push(item);
        if (optimized) compressedCount += 1;
      }
      setMedicalDocs((prev) => [...prev, ...nextDocs].slice(0, 10));
      if (compressedCount > 0) {
        setOptimizeNote(
          `Auto-optimized ${compressedCount} large phone ${compressedCount === 1 ? "photo" : "photos"} to fit under the 5 MB limit.`
        );
      }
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

      {optimizeNote && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{optimizeNote}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="targetAmount" className="mb-1.5 block text-sm font-medium text-slate-700">
              Goal Amount (INR) *
            </label>
            <input
              id="targetAmount"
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
            <label htmlFor="deadline" className="mb-1.5 block text-sm font-medium text-slate-700">
              Target Deadline *
            </label>
            <input
              id="deadline"
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">2. Cover Photo &amp; Medical Proofs</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Large phone camera photos are automatically optimized before upload. PDFs max 5 MB.
          </p>
        </div>

        {/* Cover Photo Preview Card */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Patient / Campaign Cover Photo *
          </label>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {coverImage ? (
              <div className="relative aspect-[16/10] w-full max-w-[260px] overflow-hidden rounded-xl border border-emerald-200 bg-slate-100 shadow-sm">
                <img
                  src={coverImage}
                  alt="Cover preview"
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                  <CheckCircle2 className="h-3 w-3" />
                  Ready
                </span>
              </div>
            ) : (
              <div className="flex aspect-[16/10] w-full max-w-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500">
                <ImagePlus className="mb-1.5 h-6 w-6 text-slate-400" />
                <span>Recommended 16:9 / 16:10 landscape photo</span>
              </div>
            )}

            <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/40">
              {uploadingCover ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              ) : (
                <ImagePlus className="h-4 w-4 text-emerald-600" />
              )}
              <span>
                {uploadingCover
                  ? "Optimizing & Uploading..."
                  : coverImage
                    ? "Replace Cover Photo"
                    : "Choose Cover Photo"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => handleCoverChange(e.target.files)}
              />
            </label>
          </div>
        </div>

        {/* Multi Medical Proof Thumbnail Grid */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Hospital Estimate / Medical Reports / Doctor Letters *
          </label>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
            {uploadingDocs ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <Upload className="h-4 w-4 text-emerald-600" />
            )}
            <span>
              {uploadingDocs ? "Uploading Medical Proofs..." : "Add Medical Proof Photos or PDFs"}
            </span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => handleMedicalDocsChange(e.target.files)}
            />
          </label>

          {medicalDocs.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {medicalDocs.map((doc, index) => {
                const isPdf = doc.mimeType === "application/pdf";
                return (
                  <div
                    key={`${doc.url}-${index}`}
                    className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {isPdf ? (
                      <div className="flex aspect-[4/3] flex-col items-center justify-center p-2 text-center">
                        <FileText className="h-7 w-7 text-emerald-600" />
                        <span className="mt-1 line-clamp-2 text-[11px] font-medium text-slate-700">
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
                    <button
                      type="button"
                      onClick={() =>
                        setMedicalDocs((prev) => prev.filter((_, i) => i !== index))
                      }
                      aria-label="Remove document"
                      className="absolute right-1.5 top-1.5 rounded-full bg-white/95 p-1.5 text-slate-600 shadow hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-slate-900">3. Patient Story &amp; Treatment Plan</h2>
        <textarea
          required
          rows={7}
          minLength={30}
          value={story}
          onChange={(e) => setStory(e.target.value)}
          placeholder="Explain the diagnosis, urgency of treatment, doctor recommendations, and how funds will be used..."
          className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-base leading-relaxed focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
        />
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={submitting || uploadingCover || uploadingDocs}
          className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit for Admin Verification
        </button>
      </div>
    </form>
  );
}
