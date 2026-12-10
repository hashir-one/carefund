import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus, DonationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { getPublicRazorpayKeyId, getRazorpayClient } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rate = enforceRateLimit(request, {
    scope: "donation_create_order",
    limit: 15,
    windowMs: 10 * 60 * 1000,
  });
  if (rate.blocked) return rate.blocked;

  try {
    const body = await request.json();
    const campaignId = typeof body?.campaignId === "string" ? body.campaignId.trim() : "";
    const amount = Number(body?.amount);
    const isAnonymous = Boolean(body?.isAnonymous);
    const rawName = typeof body?.donorName === "string" ? body.donorName.trim() : "";
    const donorName = isAnonymous && rawName.length === 0 ? "Well-wisher" : rawName;
    const donorEmail =
      typeof body?.donorEmail === "string" && body.donorEmail.trim()
        ? body.donorEmail.trim().toLowerCase()
        : null;
    const message =
      typeof body?.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 300)
        : null;

    if (!campaignId) {
      return NextResponse.json({ error: "Campaign ID is required" }, { status: 400 });
    }

    if (!Number.isInteger(amount) || amount < 10 || amount > 10_000_000) {
      return NextResponse.json(
        { error: "Donation amount must be a whole INR amount of at least ₹10 (1000 paise)" },
        { status: 400 }
      );
    }

    if (!isAnonymous && donorName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your name or choose Donate Anonymously" },
        { status: 400 }
      );
    }

    if (donorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, status: true, title: true },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    if (campaign.status !== CampaignStatus.ACTIVE) {
      return NextResponse.json(
        { error: "This fundraiser is not currently accepting donations" },
        { status: 400 }
      );
    }

    const donationId = `don_${crypto.randomBytes(10).toString("hex")}`;
    const amountInPaise = amount * 100;

    let razorpayOrder: { id: string; amount: number | string; currency: string };
    try {
      const razorpay = getRazorpayClient();
      razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: donationId,
        notes: {
          campaignId: campaign.id,
          donationId,
        },
      });
    } catch (rzpError: unknown) {
      const errObj = rzpError as { statusCode?: number; status?: number; error?: { description?: string } };
      const status = errObj?.statusCode ?? errObj?.status;
      if (status === 401) {
        return NextResponse.json(
          { error: "Razorpay authentication failed. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET." },
          { status: 401 }
        );
      }
      console.error("Razorpay order creation failed:", rzpError);
      return NextResponse.json(
        { error: errObj?.error?.description || "Unable to create Razorpay payment order" },
        { status: 500 }
      );
    }

    await prisma.donation.create({
      data: {
        id: donationId,
        campaignId: campaign.id,
        donorName: donorName.slice(0, 100),
        donorEmail,
        message,
        isAnonymous,
        amount,
        razorpayOrderId: razorpayOrder.id,
        status: DonationStatus.PENDING,
      },
    });

    return NextResponse.json(
      {
        orderId: razorpayOrder.id,
        order_id: razorpayOrder.id,
        amount: Number(razorpayOrder.amount),
        currency: razorpayOrder.currency,
        keyId: getPublicRazorpayKeyId(),
        donationId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create order error:", error);
    return NextResponse.json({ error: "Failed to initiate payment order" }, { status: 500 });
  }
}
