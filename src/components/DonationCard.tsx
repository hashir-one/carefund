"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  IndianRupee,
  Loader2,
  Lock,
  RefreshCw,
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
const PENDING_ORDER_STORAGE_KEY = "carefund_pending_order";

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

function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(max-width: 768px)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

interface DonationCardProps {
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  campaignStatus: CampaignStatus;
  isTestMode: boolean;
}

export function DonationCard({
  campaignId,
  campaignSlug,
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
  const [allowTestUpi, setAllowTestUpi] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [infoNotice, setInfoNotice] = useState("");
  const [receipt, setReceipt] = useState<{
    amount: number;
    paymentId: string;
    orderId: string;
  } | null>(null);

  const checkOrderStatus = useCallback(
    async (orderId: string, silent = false) => {
      if (!orderId) return;
      if (!silent) setCheckingStatus(true);
      try {
        const res = await fetch("/api/donations/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId }),
        });
        const data = await res.json();
        if (!res.ok) return;

        if (data.status === "CAPTURED") {
          sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          setActiveOrderId(null);
          setProcessing(false);
          setError("");
          setInfoNotice("");
          setReceipt({
            amount: data.amount,
            paymentId: data.paymentId || orderId,
            orderId,
          });
          router.refresh();
        } else if (data.status === "FAILED") {
          sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          setActiveOrderId(null);
          setProcessing(false);
          setError(data.reason || "Payment did not complete.");
        } else if (!silent) {
          setInfoNotice(
            "Payment is still pending. If you tapped GPay/PhonePe in Test Mode, close that and enter success@razorpay under UPI ID / Number instead."
          );
        }
      } finally {
        if (!silent) setCheckingStatus(false);
      }
    },
    [router]
  );

  // Hydrate mobile redirect callback params (?payment=success|failed) or pending app-switch order
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get("payment");

    if (paymentState === "success") {
      const amount = Number(params.get("amount")) || 0;
      const paymentId = params.get("paymentId") || "";
      const orderId = params.get("orderId") || "";
      sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
      setActiveOrderId(null);
      setProcessing(false);
      setError("");
      setReceipt({ amount, paymentId, orderId });
      router.refresh();
      window.history.replaceState({}, "", `/c/${campaignSlug}`);
      return;
    }

    if (paymentState === "failed") {
      const reason = params.get("reason") || "Payment was not completed.";
      sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
      setActiveOrderId(null);
      setProcessing(false);
      setError(reason);
      window.history.replaceState({}, "", `/c/${campaignSlug}`);
      return;
    }

    try {
      const raw = sessionStorage.getItem(PENDING_ORDER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { orderId?: string; campaignId?: string };
        if (saved.orderId && saved.campaignId === campaignId) {
          setActiveOrderId(saved.orderId);
          void checkOrderStatus(saved.orderId, true);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [campaignId, campaignSlug, checkOrderStatus, router]);

  // Reconcile automatically when mobile browser returns from UPI app-switch
  useEffect(() => {
    if (!activeOrderId) return;
    const onResume = () => {
      if (document.visibilityState === "visible") {
        void checkOrderStatus(activeOrderId, true);
      }
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
    };
  }, [activeOrderId, checkOrderStatus]);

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

      const orderId = (orderData.orderId || orderData.order_id) as string;
      setActiveOrderId(orderId);
      try {
        sessionStorage.setItem(
          PENDING_ORDER_STORAGE_KEY,
          JSON.stringify({ orderId, campaignId })
        );
      } catch {
        // Ignore storage errors
      }

      const razorpayKey = orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
      if (!razorpayKey) {
        setError("Razorpay Key ID is not configured.");
        setProcessing(false);
        return;
      }

      const mobile = isMobileBrowser();
      const origin = window.location.origin;

      const options: Record<string, unknown> = {
        key: razorpayKey,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "CareFund",
        description: campaignTitle.slice(0, 120),
        order_id: orderId,
        prefill: {
          name: isAnonymous ? "Well-wisher" : donorName.trim(),
          email: donorEmail.trim() || (isTestMode ? "test.donor@carefund.org" : undefined),
          ...(isTestMode ? { contact: "9999999999" } : {}),
        },
        ...(isTestMode && !allowTestUpi
          ? {
              method: {
                upi: false,
                card: true,
                netbanking: true,
                wallet: true,
                paylater: false,
                emi: false,
              },
            }
          : {}),
        notes: {
          campaignId,
          donationId: orderData.donationId,
        },
        theme: {
          color: "#059669",
        },
        modal: {
          backdropclose: false,
          escape: true,
          ondismiss: () => {
            setProcessing(false);
            setInfoNotice(
              "Checkout closed before completion. If you already paid, tap 'Check Status' below."
            );
            void checkOrderStatus(orderId, true);
          },
        },
      };

      if (mobile) {
        // Server redirect survives mobile browser tab suspension during UPI app switches
        options.callback_url = `${origin}/api/donations/callback?slug=${encodeURIComponent(
          campaignSlug
        )}`;
        options.redirect = true;
      } else {
        options.handler = async (response: RazorpayHandlerResponse) => {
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

            sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
            setActiveOrderId(null);
            setReceipt({
              amount: numericAmount,
              paymentId: response.razorpay_payment_id,
              orderId: response.razorpay_order_id,
            });
            setMessage("");
            router.refresh();
          } catch {
            setError(
              "Payment completed, but confirmation timed out. Tap 'Check Status' to reconcile."
            );
          } finally {
            setProcessing(false);
          }
        };
      }

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (failureResp: RazorpayFailureResponse) => {
        const desc =
          failureResp?.error?.description ||
          failureResp?.error?.reason ||
          "Payment failed inside Razorpay Checkout.";
        sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
        setActiveOrderId(null);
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
    <div
      id="donate-card"
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-slate-900">Contribute to Care</h3>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700">
          <Lock className="h-3.5 w-3.5" />
          Razorpay Secure
        </span>
      </div>

      {isTestMode && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="min-w-0 flex-1 space-y-2 break-words">
              <p className="font-semibold">Razorpay Test Mode (No Real Charge)</p>
              <p className="text-amber-800 leading-relaxed">
                Uses Razorpay&apos;s simulated <strong>Netbanking / Card</strong> screen so phones
                never launch real GPay:
                <br />• <strong>Netbanking:</strong> Pick any bank &rarr; click{" "}
                <strong>Success</strong>
                <br />• <strong>Test Card:</strong>{" "}
                <code className="rounded bg-amber-100 px-1 font-mono font-semibold">
                  4111 1111 1111 1111
                </code>{" "}
                · Exp <code className="rounded bg-amber-100 px-1 font-mono">12/30</code> · CVV{" "}
                <code className="rounded bg-amber-100 px-1 font-mono">123</code>
              </p>
              <label className="flex items-center gap-2 pt-0.5 text-[11px] font-medium text-amber-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowTestUpi}
                  onChange={(e) => setAllowTestUpi(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                />
                <span>
                  Enable UPI Collect (<code className="font-mono">success@razorpay</code>) — do not
                  tap GPay icon on mobile
                </span>
              </label>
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
                  <p className="font-bold">
                    Thank you! {receipt.amount ? formatINR(receipt.amount) : "Donation"} received
                  </p>
                  {receipt.paymentId && (
                    <p className="break-all text-xs text-emerald-800 font-mono">
                      Payment ID: {receipt.paymentId}
                    </p>
                  )}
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              {infoNotice}
            </div>
          )}

          {activeOrderId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
              <span className="text-slate-600">Returned from UPI app?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={() => void checkOrderStatus(activeOrderId, false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? "animate-spin" : ""}`} />
                  Check Status
                </button>
                {processing && (
                  <button
                    type="button"
                    onClick={() => setProcessing(false)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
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
                    className={`min-h-[44px] rounded-xl border py-2 text-sm font-semibold transition-colors cursor-pointer tabular-nums ${
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800 shadow-xs"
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
                inputMode="numeric"
                min={10}
                step={1}
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Enter custom INR amount (min ₹10)"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-base font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              placeholder={
                isAnonymous ? "Optional — shown publicly as Well-wisher" : "Enter full name"
              }
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 py-2 text-base text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 py-2 text-base text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-base text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
            />
          </div>

          <label className="flex min-h-[40px] items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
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
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {processing && <Loader2 className="h-4 w-4 animate-spin" />}
            {processing
              ? "Opening Razorpay Checkout..."
              : `Pay ${
                  Number.isFinite(numericAmount) && numericAmount >= 10
                    ? formatINR(numericAmount)
                    : ""
                } via UPI / Card`}
          </button>
        </form>
      )}
    </div>
  );
}
