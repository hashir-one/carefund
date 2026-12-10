"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, Loader2, MessageCircle, Share2 } from "lucide-react";
import { formatINR, getDaysLeft, getProgressPercent } from "@/lib/format";

interface ShareToolkitProps {
  slug: string;
  title: string;
  patientName: string;
  hospitalName: string;
  city: string;
  coverImage: string;
  raisedAmount: number;
  targetAmount: number;
  deadline: string;
  isVerified: boolean;
  shareUrl: string;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function ShareToolkit({
  slug,
  title,
  patientName,
  hospitalName,
  city,
  coverImage,
  raisedAmount,
  targetAmount,
  deadline,
  isVerified,
  shareUrl,
}: ShareToolkitProps) {
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);

  const liveUrl =
    typeof window !== "undefined" ? `${window.location.origin}/c/${slug}` : shareUrl;

  const whatsappText = encodeURIComponent(
    `Urgent Medical Support for ${patientName}: "${title}".\n` +
      `Hospital: ${hospitalName}, ${city}\n` +
      `Raised: ${formatINR(raisedAmount)} of ${formatINR(targetAmount)}\n` +
      `Donate or share here: ${liveUrl}`
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  async function handleDownloadPoster() {
    setGenerating(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, 1080, 1920);

      // Top Header Banner
      ctx.fillStyle = "#064e3b";
      ctx.fillRect(0, 0, 1080, 210);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 54px sans-serif";
      ctx.fillText("CareFund", 72, 105);

      ctx.fillStyle = "#a7f3d0";
      ctx.font = "600 28px sans-serif";
      ctx.fillText("VERIFIED MEDICAL & HOSPITAL FUNDRAISER", 72, 155);

      if (isVerified) {
        drawRoundedRect(ctx, 730, 68, 278, 68, 34);
        ctx.fillStyle = "#10b981";
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 28px sans-serif";
        ctx.fillText("✓ VERIFIED CASE", 758, 112);
      }

      // Main Card Container
      drawRoundedRect(ctx, 56, 250, 968, 1600, 40);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#e2e8f0";
      ctx.stroke();

      // Patient Cover Image
      const imgX = 96;
      const imgY = 290;
      const imgW = 888;
      const imgH = 540;

      ctx.save();
      drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 28);
      ctx.clip();
      ctx.fillStyle = "#0f766e";
      ctx.fillRect(imgX, imgY, imgW, imgH);

      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image load failed"));
          img.src = coverImage;
        });

        const scale = Math.max(imgW / img.width, imgH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = imgX + (imgW - dw) / 2;
        const dy = imgY + (imgH - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);

        // Subtle vignette scrim at bottom of photo for clean visual grounding
        const scrim = ctx.createLinearGradient(0, imgY + imgH - 140, 0, imgY + imgH);
        scrim.addColorStop(0, "rgba(15, 23, 42, 0)");
        scrim.addColorStop(1, "rgba(15, 23, 42, 0.45)");
        ctx.fillStyle = scrim;
        ctx.fillRect(imgX, imgY + imgH - 140, imgW, 140);
      } catch {
        // Fallback gradient already drawn
      }
      ctx.restore();

      // Days Left urgent pill
      const daysLeft = getDaysLeft(deadline);
      const pillText = daysLeft <= 7 ? `URGENT • ${daysLeft} DAYS LEFT` : `${daysLeft} DAYS LEFT`;
      drawRoundedRect(ctx, 96, 868, 360, 54, 27);
      ctx.fillStyle = daysLeft <= 7 ? "#dc2626" : "#059669";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 25px sans-serif";
      ctx.fillText(pillText, 126, 904);

      // Campaign Title
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 46px sans-serif";
      const titleLines = wrapText(ctx, title, 888, 3);
      let cursorY = 988;
      for (const line of titleLines) {
        ctx.fillText(line, 96, cursorY);
        cursorY += 58;
      }

      // Patient & Hospital metadata
      ctx.fillStyle = "#475569";
      ctx.font = "600 30px sans-serif";
      ctx.fillText(`Patient: ${patientName}`, 96, cursorY + 20);
      ctx.fillText(`Hospital: ${hospitalName}, ${city}`, 96, cursorY + 66);

      // Progress section
      const progY = 1280;
      const pct = getProgressPercent(raisedAmount, targetAmount);

      ctx.fillStyle = "#059669";
      ctx.font = "bold 52px sans-serif";
      ctx.fillText(formatINR(raisedAmount), 96, progY);

      ctx.fillStyle = "#64748b";
      ctx.font = "600 30px sans-serif";
      ctx.fillText(`raised of ${formatINR(targetAmount)} goal (${pct}%)`, 96, progY + 48);

      // Progress track + fill
      drawRoundedRect(ctx, 96, progY + 78, 888, 32, 16);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();

      const fillWidth = Math.max(32, Math.round((888 * pct) / 100));
      drawRoundedRect(ctx, 96, progY + 78, fillWidth, 32, 16);
      ctx.fillStyle = "#059669";
      ctx.fill();

      // QR Code Footer Box
      drawRoundedRect(ctx, 96, 1435, 888, 360, 28);
      ctx.fillStyle = "#ecfdf5";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#a7f3d0";
      ctx.stroke();

      const qrDataUrl = await QRCode.toDataURL(liveUrl, {
        width: 280,
        margin: 1,
        color: { dark: "#064e3b", light: "#ffffff" },
      });

      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error("QR render failed"));
        qrImg.src = qrDataUrl;
      });

      drawRoundedRect(ctx, 132, 1475, 280, 280, 20);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.drawImage(qrImg, 132, 1475, 280, 280);

      ctx.fillStyle = "#064e3b";
      ctx.font = "bold 40px sans-serif";
      ctx.fillText("Scan to Donate Now", 450, 1555);

      ctx.fillStyle = "#047857";
      ctx.font = "600 28px sans-serif";
      ctx.fillText("UPI • GPay • PhonePe • Paytm • Cards", 450, 1612);

      ctx.fillStyle = "#334155";
      ctx.font = "500 24px monospace";
      const urlLines = wrapText(ctx, liveUrl, 500, 2);
      let urlY = 1675;
      for (const line of urlLines) {
        ctx.fillText(line, 450, urlY);
        urlY += 34;
      }

      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `carefund-${slug}-poster.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div
      id="share-toolkit"
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex items-center gap-2">
        <Share2 className="h-4 w-4 text-emerald-600" />
        <h3 className="text-sm font-bold text-slate-900">Share This Fundraiser</h3>
      </div>
      <p className="mb-4 text-xs text-slate-500">
        Every share brings critical medical support closer to {patientName}.
      </p>

      <div className="space-y-2.5">
        <a
          href={`https://wa.me/?text=${whatsappText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#16a34a] py-2.5 text-sm font-semibold text-white hover:bg-[#15803d]"
        >
          <MessageCircle className="h-4 w-4" />
          Share on WhatsApp
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-700">Campaign Link Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              <span>Copy Link</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadPoster}
          disabled={generating}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
        >
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {generating ? "Generating 1080×1920 Poster..." : "Download Share Poster"}
        </button>
      </div>
    </div>
  );
}
