"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  IndianRupee,
  Loader2,
  Lock,
} from "lucide-react";
import type { CampaignStatus } from "@prisma/client";
import { formatINR } from "@/lib/format";

interface RazorpayHandlerResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const PRESET_AMOUNTS = [500, 1000, 2500, 5000];

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface DonationCardProps {
  campaignId: string;
  campaignTitle: string;
  campaignStatus: CampaignStatus;
  isTestMode: boolean;
}

export function DonationCard({
  campaignId,
  campaignTitle,
  campaignStatus,
  isTestMode,
}: DonationCardProps) {
  const router = useRouter();
  const [amountInput, setAmountInput] = useState("1000");
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [infoNotice, setInfoNotice] = useState("");
  const [receipt, setReceipt] = useState<{
    amount: number;
    paymentId: string;
    orderId: string;
  } | null>(null);

  const numericAmount = Number(amountInput);
  const isActive = campaignStatus === "ACTIVE";

  async function handleDonate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setInfoNotice("");
    setReceipt(null);

    if (!Number.isInteger(numericAmount) || numericAmount < 10) {
      setError("Please enter a whole rupee amount of at least ₹10.");
      return;
    }

    if (!isAnonymous && donorName.trim().length < 2) {
      setError("Please enter your name or select Donate Anonymously.");
      return;
    }

    setProcessing(true);
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setError("Failed to load Razorpay Checkout. Check your internet connection and retry.");
        setProcessing(false);
        return;
      }

      const orderRes = await fetch("/api/donations/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId,
          amount: numericAmount,
          donorName: donorName.trim(),
          donorEmail: donorEmail.trim() || undefined,
          message: message.trim() || undefined,
          isAnonymous,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setError(orderData.error || "Unable to create payment order.");
        setProcessing(false);
        return;
      }

      const razorpayKey = orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
      if (!razorpayKey) {
        setError("Razorpay Key ID is not configured.");
        setProcessing(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: razorpayKey,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "CareFund",
        description: campaignTitle.slice(0, 120),
        order_id: orderData.orderId || orderData.order_id,
        prefill: {
          name: isAnonymous ? "Well-wisher" : donorName.trim(),
          email: donorEmail.trim() || undefined,
        },
        notes: {
          campaignId,
          donationId: orderData.donationId,
        },
        theme: {
          color: "#059669",
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            setInfoNotice("Payment checkout was closed before completion. No amount was charged.");
          },
        },
        handler: async (response: RazorpayHandlerResponse) => {
          try {
            const verifyRes = await fetch("/api/donations/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.verified) {
              setError(verifyData.error || "Payment verification failed.");
              setProcessing(false);
              return;
            }

            setReceipt({
              amount: numericAmount,
              paymentId: response.razorpay_payment_id,
              orderId: response.razorpay_order_id,
            });
            setMessage("");
            router.refresh();
          } catch {
            setError(
              "Payment completed, but verification confirmation timed out. Webhook tracking will reconcile it shortly."
            );
          } finally {
            setProcessing(false);
          }
        },
      });

      rzp.on("payment.failed", (failureResp: RazorpayFailureResponse) => {
        const desc =
          failureResp?.error?.description ||
          failureResp?.error?.reason ||
          "Payment failed inside Razorpay Checkout.";
        setError(`Payment Failed: ${desc}`);
        setProcessing(false);
      });

      rzp.open();
    } catch {
      setError("Unexpected network error starting payment. Please try again.");
      setProcessing(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">Contribute to Care</h3>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <Lock className="h-3.5 w-3.5" />
          Razorpay Secure
        </span>
      </div>

      {isTestMode && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Razorpay Test Mode Active</p>
              <p className="mt-0.5 text-amber-800">
                Use UPI ID <code className="rounded bg-amber-100 px-1 font-mono font-semibold">success@razorpay</code>{" "}
                to simulate a successful payment (or <code className="rounded bg-amber-100 px-1 font-mono">failure@razorpay</code> to test failure).
              </p>
            </div>
          </div>
        </div>
      )}

      {!isActive ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          {campaignStatus === "COMPLETED" && (
            <p className="font-medium text-emerald-800">
              This fundraiser has reached completion and is no longer accepting new donations.
            </p>
          )}
          {campaignStatus === "PAUSED" && (
            <p className="font-medium text-slate-700">
              This fundraiser is temporarily paused by the organizer or administrator.
            </p>
          )}
          {(campaignStatus === "PENDING" || campaignStatus === "REJECTED") && (
            <p className="font-medium text-amber-800">
              This fundraiser is not active for public donations.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleDonate} className="space-y-4">
          {receipt && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="space-y-1">
                  <p className="font-bold">Thank you! {formatINR(receipt.amount)} received</p>
                  <p className="text-xs text-emerald-800 font-mono">
                    Payment ID: {receipt.paymentId}
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoNotice && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              {infoNotice}
            </div>
          )}

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Select Amount (INR)
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESET_AMOUNTS.map((preset) => {
                const selected = Number(amountInput) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className={`rounded-xl border py-2 text-sm font-semibold transition-colors cursor-pointer tabular-nums ${
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {formatINR(preset)}
                  </button>
                );
              })}
            </div>

            <div className="relative mt-2.5">
              <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="number"
                min={10}
                step={1}
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Enter custom INR amount (min ₹10)"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="donorName" className="mb-1 block text-xs font-medium text-slate-700">
              Your Name {isAnonymous ? "(hidden publicly)" : "*"}
            </label>
            <input
              id="donorName"
              type="text"
              required={!isAnonymous}
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
              placeholder={isAnonymous ? "Optional — shown publicly as Well-wisher" : "Enter full name"}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="donorEmail" className="mb-1 block text-xs font-medium text-slate-700">
              Email for Receipt (Optional)
            </label>
            <input
              id="donorEmail"
              type="email"
              value={donorEmail}
              onChange={(e) => setDonorEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="donorMessage" className="mb-1 block text-xs font-medium text-slate-700">
              Encouraging Note (Optional)
            </label>
            <textarea
              id="donorMessage"
              rows={2}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Wishing a speedy recovery..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Donate Anonymously (display as &ldquo;Well-wisher&rdquo;)</span>
          </label>

          <button
            type="submit"
            disabled={processing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {processing && <Loader2 className="h-4 w-4 animate-spin" />}
            {processing
              ? "Opening Razorpay Checkout..."
              : `Pay ${Number.isFinite(numericAmount) && numericAmount >= 10 ? formatINR(numericAmount) : ""} via UPI / Card`}
          </button>
        </form>
      )}
    </div>
  );
}
