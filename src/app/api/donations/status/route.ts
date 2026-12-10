import { NextRequest, NextResponse } from "next/server";
import { DonationStatus } from "@prisma/client";
import { captureDonationInTx, failDonationInTx } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { getRazorpayClient } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rate = enforceRateLimit(request, {
    scope: "donation_status",
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (rate.blocked) return rate.blocked;

  try {
    const body = await request.json();
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";

    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    const donation = await prisma.donation.findUnique({
      where: { razorpayOrderId: orderId },
      select: {
        id: true,
        amount: true,
        status: true,
        razorpayOrderId: true,
        razorpayPaymentId: true,
      },
    });

    if (!donation) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (donation.status === DonationStatus.CAPTURED) {
      return NextResponse.json({
        status: "CAPTURED",
        amount: donation.amount,
        orderId: donation.razorpayOrderId,
        paymentId: donation.razorpayPaymentId,
      });
    }

    // Reconcile directly with Razorpay Orders API when mobile app-switch suspends JS callbacks
    try {
      const razorpay = getRazorpayClient();
      const paymentsResp = (await razorpay.orders.fetchPayments(orderId)) as {
        items?: Array<{
          id: string;
          status: string;
          error_description?: string | null;
        }>;
      };

      const items = paymentsResp?.items || [];
      const captured = items.find((p) => p.status === "captured");
      if (captured) {
        await prisma.$transaction((tx) =>
          captureDonationInTx(tx, {
            razorpayOrderId: orderId,
            razorpayPaymentId: captured.id,
          })
        );
        return NextResponse.json({
          status: "CAPTURED",
          amount: donation.amount,
          orderId,
          paymentId: captured.id,
        });
      }

      const failed = items.find((p) => p.status === "failed");
      if (failed && items.every((p) => p.status === "failed")) {
        await prisma.$transaction((tx) =>
          failDonationInTx(tx, {
            razorpayOrderId: orderId,
            razorpayPaymentId: failed.id,
          })
        );
        return NextResponse.json({
          status: "FAILED",
          reason: failed.error_description || "Payment failed in UPI / Card provider.",
        });
      }
    } catch (rzpErr) {
      console.error("Razorpay status reconciliation warning:", rzpErr);
    }

    return NextResponse.json({
      status: donation.status,
      amount: donation.amount,
      orderId: donation.razorpayOrderId,
    });
  } catch (error) {
    console.error("Donation status check error:", error);
    return NextResponse.json({ error: "Failed to check donation status" }, { status: 500 });
  }
}
