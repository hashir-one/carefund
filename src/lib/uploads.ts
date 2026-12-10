import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_MIME_EXTENSIONS;

const ALLOWED_FOLDERS = new Set(["campaigns", "proofs", "receipts"]);

export function getUploadDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "/app/uploads");
}

export function detectMagicMimeType(buffer: Buffer): AllowedMimeType | null {
  if (buffer.length < 5) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // PDF: "%PDF-"
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }

  return null;
}

export function validateUploadBuffer(
  buffer: Buffer,
  claimedMimeType: string
): { ok: true; mimeType: AllowedMimeType; ext: string } | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: "File is empty" };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "File exceeds the 5 MB maximum size limit" };
  }

  if (!(claimedMimeType in ALLOWED_MIME_EXTENSIONS)) {
    return { ok: false, error: "Unsupported file type. Allowed: JPEG, PNG, WebP, PDF" };
  }

  const detectedMime = detectMagicMimeType(buffer);
  if (!detectedMime || detectedMime !== claimedMimeType) {
    return { ok: false, error: "File content does not match a valid JPEG, PNG, WebP, or PDF" };
  }

  return {
    ok: true,
    mimeType: detectedMime,
    ext: ALLOWED_MIME_EXTENSIONS[detectedMime],
  };
}

export function resolveSafeUploadPath(segments: string[]): string | null {
  if (!segments.length) return null;
  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.includes("..") ||
      segment.includes("/") ||
      segment.includes("\\") ||
      segment.includes("\0")
    ) {
      return null;
    }
  }

  const baseDir = getUploadDir();
  const resolved = path.resolve(/*turbopackIgnore: true*/ baseDir, ...segments);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function mimeTypeFromExtension(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".pdf":
      return "application/pdf";
    default:
      return "application/octet-stream";
  }
}

export interface StoredUpload {
  url: string;
  name: string;
  mimeType: AllowedMimeType;
  size: number;
}

export async function saveUploadedFile(
  file: File,
  folder: string = "campaigns"
): Promise<StoredUpload> {
  const safeFolder = ALLOWED_FOLDERS.has(folder) ? folder : "campaigns";
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File exceeds the 5 MB maximum size limit");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const validation = validateUploadBuffer(buffer, file.type);

  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const filename = `${crypto.randomUUID()}${validation.ext}`;
  const targetDir = path.join(/*turbopackIgnore: true*/ getUploadDir(), safeFolder);
  await fs.mkdir(/*turbopackIgnore: true*/ targetDir, { recursive: true });

  const targetPath = resolveSafeUploadPath([safeFolder, filename]);
  if (!targetPath) {
    throw new Error("Invalid upload path");
  }

  await fs.writeFile(/*turbopackIgnore: true*/ targetPath, buffer);

  const sanitizedName = path.basename(file.name || filename).slice(0, 140);

  return {
    url: `/api/uploads/${safeFolder}/${filename}`,
    name: sanitizedName,
    mimeType: validation.mimeType,
    size: buffer.length,
  };
}

export async function readUploadedFile(
  segments: string[]
): Promise<{ buffer: Buffer; mimeType: string; filename: string } | null> {
  const filePath = resolveSafeUploadPath(segments);
  if (!filePath) return null;

  try {
    const stat = await fs.stat(/*turbopackIgnore: true*/ filePath);
    if (!stat.isFile()) return null;
    const buffer = await fs.readFile(/*turbopackIgnore: true*/ filePath);
    return {
      buffer,
      mimeType: mimeTypeFromExtension(filePath),
      filename: path.basename(filePath),
    };
  } catch {
    return null;
  }
}
