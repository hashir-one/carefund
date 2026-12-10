import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus, Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { CAMPAIGN_CATEGORIES } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifySameOrigin } from "@/lib/security";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: {
      donations: {
        orderBy: { createdAt: "desc" },
      },
      updates: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (campaign.userId !== user.userId && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ campaign });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({ where: { id } });

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  if (campaign.userId !== user.userId && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action.toUpperCase() : "";

    if (action === "PAUSE" || action === "RESUME" || action === "CLOSE") {
      let nextStatus: CampaignStatus | null = null;
      if (action === "PAUSE") {
        if (campaign.status !== CampaignStatus.ACTIVE) {
          return NextResponse.json(
            { error: "Only active campaigns can be paused" },
            { status: 400 }
          );
        }
        nextStatus = CampaignStatus.PAUSED;
      } else if (action === "RESUME") {
        if (campaign.status !== CampaignStatus.PAUSED || !campaign.isVerified) {
          return NextResponse.json(
            { error: "Only paused verified campaigns can be resumed" },
            { status: 400 }
          );
        }
        nextStatus = CampaignStatus.ACTIVE;
      } else {
        if (
          campaign.status !== CampaignStatus.ACTIVE &&
          campaign.status !== CampaignStatus.PAUSED
        ) {
          return NextResponse.json(
            { error: "Only active or paused campaigns can be closed" },
            { status: 400 }
          );
        }
        nextStatus = CampaignStatus.COMPLETED;
      }

      const updated = await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: nextStatus },
      });

      return NextResponse.json({ campaign: updated });
    }

    if (action && action !== "UPDATE") {
      return NextResponse.json({ error: "Invalid campaign action" }, { status: 400 });
    }

    const rate = enforceRateLimit(request, {
      scope: "update_campaign",
      limit: 20,
      windowMs: 60 * 60 * 1000,
      identifier: user.userId,
    });
    if (rate.blocked) return rate.blocked;

    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const patientName = typeof body?.patientName === "string" ? body.patientName.trim() : "";
    const category = typeof body?.category === "string" ? body.category.trim() : "";
    const story = typeof body?.story === "string" ? body.story.trim() : "";
    const hospitalName = typeof body?.hospitalName === "string" ? body.hospitalName.trim() : "";
    const city = typeof body?.city === "string" ? body.city.trim() : "";
    const targetAmount = Number(body?.targetAmount);
    const deadlineStr = typeof body?.deadline === "string" ? body.deadline : "";
    const coverImage = typeof body?.coverImage === "string" ? body.coverImage.trim() : "";
    const medicalDocsRaw = Array.isArray(body?.medicalDocs) ? body.medicalDocs : [];
    const resubmit = Boolean(body?.resubmit);

    if (title.length < 10 || title.length > 160) {
      return NextResponse.json(
        { error: "Title must be between 10 and 160 characters" },
        { status: 400 }
      );
    }
    if (patientName.length < 2 || patientName.length > 100) {
      return NextResponse.json(
        { error: "Patient name must be between 2 and 100 characters" },
        { status: 400 }
      );
    }
    if (!(CAMPAIGN_CATEGORIES as readonly string[]).includes(category)) {
      return NextResponse.json({ error: "Please select a valid medical category" }, { status: 400 });
    }
    if (story.length < 30) {
      return NextResponse.json(
        { error: "Patient story must be at least 30 characters" },
        { status: 400 }
      );
    }
    if (hospitalName.length < 2 || city.length < 2) {
      return NextResponse.json(
        { error: "Hospital name and city are required" },
        { status: 400 }
      );
    }
    if (!Number.isInteger(targetAmount) || targetAmount < 1000 || targetAmount > 50_000_000) {
      return NextResponse.json(
        { error: "Goal amount must be a whole number between ₹1,000 and ₹5,00,00,000" },
        { status: 400 }
      );
    }

    const deadline = new Date(deadlineStr);
    if (Number.isNaN(deadline.getTime())) {
      return NextResponse.json({ error: "Deadline must be a valid date" }, { status: 400 });
    }

    if (!coverImage.startsWith("/api/uploads/") || coverImage.includes("..")) {
      return NextResponse.json({ error: "Valid cover image upload is required" }, { status: 400 });
    }

    const medicalDocs = medicalDocsRaw
      .filter(
        (doc: unknown): doc is { url: string; name?: string; mimeType?: string; size?: number } =>
          Boolean(
            doc &&
              typeof doc === "object" &&
              "url" in doc &&
              typeof doc.url === "string" &&
              doc.url.startsWith("/api/uploads/") &&
              !doc.url.includes("..")
          )
      )
      .slice(0, 10)
      .map((doc: { url: string; name?: string; mimeType?: string; size?: number }) => ({
        url: doc.url,
        name: typeof doc.name === "string" ? doc.name.slice(0, 140) : "Medical Proof",
        mimeType: typeof doc.mimeType === "string" ? doc.mimeType : "image/png",
        size: typeof doc.size === "number" ? doc.size : undefined,
      }));

    if (medicalDocs.length === 0) {
      return NextResponse.json(
        { error: "At least one medical proof document or photo is required" },
        { status: 400 }
      );
    }

    const updatePayload: Prisma.CampaignUpdateInput = {
      title,
      patientName,
      category,
      story,
      hospitalName,
      city,
      targetAmount,
      deadline,
      coverImage,
      medicalDocs,
    };

    if (resubmit && campaign.status === CampaignStatus.REJECTED) {
      updatePayload.status = CampaignStatus.PENDING;
      updatePayload.isVerified = false;
      updatePayload.rejectionReason = null;
    }

    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: updatePayload,
    });

    return NextResponse.json({ campaign: updated }, { headers: rate.headers });
  } catch (error) {
    console.error("Update campaign status error:", error);
    return NextResponse.json({ error: "Failed to update campaign" }, { status: 500 });
  }
}
