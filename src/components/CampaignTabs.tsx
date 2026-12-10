"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Heart,
  ImageIcon,
  MessageSquareHeart,
  Receipt,
  Stethoscope,
  X,
  ZoomIn,
} from "lucide-react";
import { formatDateTime, formatINR, type MedicalDocItem } from "@/lib/format";

export interface PublicDonationItem {
  id: string;
  donorName: string;
  isAnonymous: boolean;
  amount: number;
  message: string | null;
  createdAt: string;
}

export interface CampaignUpdateItem {
  id: string;
  title: string;
  content: string;
  receiptImage: string | null;
  createdAt: string;
}

interface CampaignTabsProps {
  story: string;
  patientName: string;
  hospitalName: string;
  city: string;
  category: string;
  medicalDocs: MedicalDocItem[];
  updates: CampaignUpdateItem[];
  donations: PublicDonationItem[];
}

type TabKey = "story" | "proof" | "updates" | "donors";

interface LightboxItem {
  url: string;
  title: string;
  isPdf?: boolean;
}

export function CampaignTabs({
  story,
  patientName,
  hospitalName,
  city,
  category,
  medicalDocs,
  updates,
  donations,
}: CampaignTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("story");
  const [lightboxList, setLightboxList] = useState<LightboxItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const currentLightbox =
    lightboxIndex !== null && lightboxList[lightboxIndex]
      ? lightboxList[lightboxIndex]
      : null;

  const openLightbox = useCallback((items: LightboxItem[], index: number) => {
    setLightboxList(items);
    setLightboxIndex(index);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    setLightboxList([]);
  }, []);

  const stepLightbox = useCallback(
    (delta: number) => {
      if (lightboxIndex === null || lightboxList.length <= 1) return;
      setLightboxIndex((lightboxIndex + delta + lightboxList.length) % lightboxList.length);
    },
    [lightboxIndex, lightboxList.length]
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    }
    if (currentLightbox) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [currentLightbox, closeLightbox, stepLightbox]);

  const proofLightboxItems: LightboxItem[] = medicalDocs.map((doc) => ({
    url: doc.url,
    title: doc.name,
    isPdf: doc.mimeType === "application/pdf" || doc.url.toLowerCase().endsWith(".pdf"),
  }));

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "story", label: "Story" },
    { key: "proof", label: "Medical Proof", count: medicalDocs.length },
    { key: "updates", label: "Updates & Bills", count: updates.length },
    { key: "donors", label: "Donors", count: donations.length },
  ];

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex w-full items-center gap-1 overflow-x-auto border-b border-slate-200 px-2.5 pt-2 sm:px-5">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer sm:gap-2 sm:px-3.5 sm:text-sm ${
                active
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-6">
        {activeTab === "story" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Patient</p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">{patientName}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Treating Hospital</p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">
                  {hospitalName}, {city}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Medical Category</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
                  <Stethoscope className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{category}</span>
                </p>
              </div>
            </div>

            <div className="space-y-4 break-words text-sm leading-relaxed text-slate-700 sm:text-base whitespace-pre-line">
              {story}
            </div>
          </div>
        )}

        {activeTab === "proof" && (
          <div>
            {medicalDocs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No medical documents uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {medicalDocs.map((doc, idx) => {
                  const isPdf =
                    doc.mimeType === "application/pdf" ||
                    doc.url.toLowerCase().endsWith(".pdf");
                  return (
                    <div
                      key={`${doc.url}-${idx}`}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                    >
                      {isPdf ? (
                        <div className="flex flex-col items-center justify-center p-8 text-center">
                          <FileText className="h-10 w-10 text-emerald-600" />
                          <p className="mt-2 line-clamp-1 text-sm font-semibold text-slate-900">
                            {doc.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">PDF Medical Document</p>
                          <button
                            type="button"
                            onClick={() => openLightbox(proofLightboxItems, idx)}
                            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                            Inspect PDF
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openLightbox(proofLightboxItems, idx)}
                          className="group relative block w-full text-left cursor-pointer"
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                            <img
                              src={doc.url}
                              alt={doc.name}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2.5">
                            <span className="inline-flex items-center gap-1.5 truncate text-xs font-medium text-slate-700">
                              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span className="truncate">{doc.name}</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700">
                              <ZoomIn className="h-3.5 w-3.5" />
                              Zoom
                            </span>
                          </div>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "updates" && (
          <div>
            {updates.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No treatment updates or hospital bills posted yet.
              </p>
            ) : (
              <div className="space-y-5">
                {updates.map((upd) => (
                  <div
                    key={upd.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-base font-bold text-slate-900">{upd.title}</h4>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(upd.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                      {upd.content}
                    </p>
                    {upd.receiptImage && (
                      <div className="mt-3">
                        {upd.receiptImage.toLowerCase().endsWith(".pdf") ? (
                          <button
                            type="button"
                            onClick={() =>
                              openLightbox(
                                [
                                  {
                                    url: upd.receiptImage!,
                                    title: `${upd.title} — Bill / Receipt`,
                                    isPdf: true,
                                  },
                                ],
                                0
                              )
                            }
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            View Attached Receipt (PDF)
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              openLightbox(
                                [
                                  {
                                    url: upd.receiptImage!,
                                    title: `${upd.title} — Bill / Receipt`,
                                    isPdf: false,
                                  },
                                ],
                                0
                              )
                            }
                            className="group relative inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 hover:border-emerald-300 cursor-pointer"
                          >
                            <img
                              src={upd.receiptImage}
                              alt="Hospital receipt"
                              className="h-20 w-28 rounded-lg object-cover"
                            />
                            <span className="pr-2 text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                              <ZoomIn className="h-3.5 w-3.5" />
                              View Receipt
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "donors" && (
          <div>
            {donations.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Be the first supporter to donate to this verified medical case.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {donations.map((don) => {
                  const displayName = don.isAnonymous ? "Well-wisher" : don.donorName;
                  return (
                    <div key={don.id} className="flex items-start justify-between gap-3 py-3.5">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                          <Heart className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-slate-900">{displayName}</p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(don.createdAt)}
                          </p>
                          {don.message && (
                            <p className="mt-1.5 inline-flex max-w-full items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 break-words">
                              <MessageSquareHeart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span className="min-w-0 break-words">{don.message}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-emerald-700 tabular-nums">
                        {formatINR(don.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Click-to-zoom Lightbox Modal with Prev/Next Gallery Controls */}
      {currentLightbox && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-4 backdrop-blur-sm"
          onClick={closeLightbox}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                {lightboxList.length > 1 && (
                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                    {lightboxIndex + 1} / {lightboxList.length}
                  </span>
                )}
                <p className="truncate text-sm font-semibold text-slate-900">
                  {currentLightbox.title}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {lightboxList.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepLightbox(-1)}
                      aria-label="Previous proof"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepLightbox(1)}
                      aria-label="Next proof"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <a
                  href={currentLightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span className="hidden sm:inline">Open Original</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={closeLightbox}
                  aria-label="Close preview"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-3 flex items-center justify-center">
              {currentLightbox.isPdf ? (
                <iframe
                  src={currentLightbox.url}
                  title={currentLightbox.title}
                  className="h-[75vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={currentLightbox.url}
                  alt={currentLightbox.title}
                  className="max-h-[78vh] w-auto rounded-lg object-contain shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
