import { NextRequest, NextResponse } from "next/server";
import { captureDonationInTx, failDonationInTx } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { verifyCheckoutSignature } from "@/lib/razorpay";

function getAppBaseUrl(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  const proto = request.headers.get("x-forwarded-proto") || "https";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) {
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  const baseUrl = getAppBaseUrl(request);
  const fallbackSlug = request.nextUrl.searchParams.get("slug")?.trim() || "";

  try {
    const contentType = request.headers.get("content-type") || "";
    let params: Record<string, string> = {};

    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          params[key] = value;
        }
      }
    } else {
      const text = await request.text();
      const sp = new URLSearchParams(text);
      sp.forEach((value, key) => {
        params[key] = value;
      });
    }

    const razorpayOrderId = (params.razorpay_order_id || "").trim();
    const razorpayPaymentId = (params.razorpay_payment_id || "").trim();
    const razorpaySignature = (params.razorpay_signature || "").trim();
    const errorDesc = (params["error[description]"] || params["error[reason]"] || "").trim();

    let orderIdForLookup = razorpayOrderId;
    if (!orderIdForLookup && params["error[metadata]"]) {
      try {
        const meta = JSON.parse(params["error[metadata]"]) as { order_id?: string; payment_id?: string };
        if (meta.order_id) orderIdForLookup = meta.order_id;
      } catch {
        // Ignore malformed metadata JSON
      }
    }

    const donation = orderIdForLookup
      ? await prisma.donation.findUnique({
          where: { razorpayOrderId: orderIdForLookup },
          include: { campaign: { select: { slug: true } } },
        })
      : null;

    const targetSlug = donation?.campaign?.slug || fallbackSlug;
    const redirectBase = targetSlug ? `${baseUrl}/c/${targetSlug}` : `${baseUrl}/`;

    if (errorDesc || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      if (orderIdForLookup) {
        await prisma.$transaction((tx) =>
          failDonationInTx(tx, {
            razorpayOrderId: orderIdForLookup,
            razorpayPaymentId: razorpayPaymentId || null,
          })
        );
      }
      const reason = errorDesc || "Payment was not completed.";
      return NextResponse.redirect(
        `${redirectBase}?payment=failed&reason=${encodeURIComponent(reason)}#donate-card`,
        303
      );
    }

    const valid = verifyCheckoutSignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    );

    if (!valid) {
      return NextResponse.redirect(
        `${redirectBase}?payment=failed&reason=${encodeURIComponent("Invalid payment signature.")}#donate-card`,
        303
      );
    }

    await prisma.$transaction((tx) =>
      captureDonationInTx(tx, {
        razorpayOrderId,
        razorpayPaymentId,
      })
    );

    const amount = donation?.amount ?? "";
    return NextResponse.redirect(
      `${redirectBase}?payment=success&amount=${encodeURIComponent(String(amount))}&paymentId=${encodeURIComponent(razorpayPaymentId)}&orderId=${encodeURIComponent(razorpayOrderId)}#donate-card`,
      303
    );
  } catch (error) {
    console.error("Razorpay redirect callback error:", error);
    const redirectUrl = fallbackSlug
      ? `${baseUrl}/c/${fallbackSlug}?payment=failed&reason=${encodeURIComponent("Unable to process payment callback.")}#donate-card`
      : `${baseUrl}/`;
    return NextResponse.redirect(redirectUrl, 303);
  }
}
