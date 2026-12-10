import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { captureDonationInTx, failDonationInTx } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/razorpay";

interface RazorpayWebhookPayload {
  id?: string;
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function POST(request: NextRequest) {
  // Read raw body text BEFORE any JSON parsing for exact HMAC-SHA256 verification
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const headerEventId = request.headers.get("x-razorpay-event-id");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Malformed webhook JSON" }, { status: 400 });
  }

  const eventType = typeof parsed?.event === "string" ? parsed.event : "unknown";
  const eventId =
    headerEventId?.trim() ||
    (typeof parsed?.id === "string" && parsed.id.trim()) ||
    crypto.createHash("sha256").update(rawBody).digest("hex");

  // Fast idempotency check
  const existing = await prisma.webhookEvent.findUnique({
    where: { eventId },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ ok: true, status: "already_processed" });
  }

  const paymentEntity = parsed?.payload?.payment?.entity;
  const orderEntity = parsed?.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id || "";
  const razorpayPaymentId = paymentEntity?.id || null;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.webhookEvent.create({
        data: {
          eventId,
          eventType,
        },
      });

      if (!razorpayOrderId) {
        return;
      }

      if (eventType === "order.paid" || eventType === "payment.captured") {
        await captureDonationInTx(tx, {
          razorpayOrderId,
          razorpayPaymentId,
        });
      } else if (eventType === "payment.failed") {
        await failDonationInTx(tx, {
          razorpayOrderId,
          razorpayPaymentId,
        });
      }
    });

    return NextResponse.json({ ok: true, eventId, eventType });
  } catch (error) {
    // Handle concurrent delivery hitting unique eventId constraint safely
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json({ ok: true, status: "already_processed" });
    }
    console.error("Webhook processing error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
