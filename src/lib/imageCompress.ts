const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const COMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
const MAX_DIMENSION = 1600;

export async function prepareUploadFile(file: File): Promise<File> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(`"${file.name}" exceeds the 5 MB PDF limit.`);
    }
    return file;
  }

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error(`"${file.name}" must be JPEG, PNG, WebP, or PDF.`);
  }

  // Keep small crisp PNG/JPEG/WebP files untouched unless oversized
  if (file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file;
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image for optimization"));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const outputMime = file.type === "image/webp" ? "image/webp" : "image/jpeg";
    const qualities = [0.86, 0.76, 0.65];

    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outputMime, quality)
      );
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        const ext = outputMime === "image/webp" ? ".webp" : ".jpg";
        const baseName = file.name.replace(/\.[^.]+$/, "");
        return new File([blob], `${baseName}${ext}`, { type: outputMime });
      }
    }

    throw new Error(`"${file.name}" is still over 5 MB after compression. Please pick a smaller image.`);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
