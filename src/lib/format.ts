export const CAMPAIGN_CATEGORIES = [
  "Cardiac & Surgery",
  "Cancer Care",
  "NICU & Pediatric",
  "Organ Transplant",
  "Kidney & Dialysis",
  "Accident & Trauma",
  "Neurology & ICU",
  "Other Medical",
] as const;

export interface MedicalDocItem {
  url: string;
  name: string;
  mimeType: string;
  size?: number;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getDaysLeft(deadline: Date | string): number {
  const target = typeof deadline === "string" ? new Date(deadline) : deadline;
  const diffMs = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function getProgressPercent(raised: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((raised / target) * 100));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function parseMedicalDocs(raw: unknown): MedicalDocItem[] {
  if (!Array.isArray(raw)) return [];
  const items: MedicalDocItem[] = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      items.push({
        url: entry,
        name: entry.split("/").pop() || "Medical Document",
        mimeType: entry.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png",
      });
    } else if (entry && typeof entry === "object" && "url" in entry) {
      const obj = entry as Record<string, unknown>;
      if (typeof obj.url === "string") {
        items.push({
          url: obj.url,
          name: typeof obj.name === "string" ? obj.name : "Medical Document",
          mimeType: typeof obj.mimeType === "string" ? obj.mimeType : "image/png",
          size: typeof obj.size === "number" ? obj.size : undefined,
        });
      }
    }
  }
  return items;
}

export function formatDateTime(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
