import { NextRequest, NextResponse } from "next/server";
import { captureDonationInTx } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifyCheckoutSignature } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rate = enforceRateLimit(request, {
    scope: "donation_verify",
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (rate.blocked) return rate.blocked;

  try {
    const body = await request.json();
    const razorpayOrderId =
      typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
    const razorpayPaymentId =
      typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
    const razorpaySignature =
      typeof body?.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { error: "Missing required Razorpay verification fields" },
        { status: 400 }
      );
    }

    const valid = verifyCheckoutSignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    );

    if (!valid) {
      return NextResponse.json(
        { error: "Invalid payment signature" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction((tx) =>
      captureDonationInTx(tx, {
        razorpayOrderId,
        razorpayPaymentId,
      })
    );

    if (result.status === "not_found") {
      return NextResponse.json({ error: "Donation order not found" }, { status: 404 });
    }

    return NextResponse.json({
      verified: true,
      result,
    });
  } catch (error) {
    console.error("Verify donation error:", error);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
}
