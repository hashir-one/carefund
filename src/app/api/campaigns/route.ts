import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CampaignStatus, Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { CAMPAIGN_CATEGORIES, slugify } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifySameOrigin } from "@/lib/security";

function isValidUploadUrl(url: string): boolean {
  return url.startsWith("/api/uploads/") && !url.includes("..");
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const category = searchParams.get("category")?.trim() || "";
    const query = searchParams.get("q")?.trim() || "";

    const where: Prisma.CampaignWhereInput = {
      status: CampaignStatus.ACTIVE,
    };

    if (category && category !== "All") {
      where.category = category;
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: "insensitive" } },
        { hospitalName: { contains: query, mode: "insensitive" } },
        { city: { contains: query, mode: "insensitive" } },
        { patientName: { contains: query, mode: "insensitive" } },
      ];
    }

    const campaigns = await prisma.campaign.findMany({
      where,
      orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        patientName: true,
        category: true,
        hospitalName: true,
        city: true,
        targetAmount: true,
        raisedAmount: true,
        deadline: true,
        coverImage: true,
        status: true,
        isVerified: true,
        createdAt: true,
        _count: {
          select: {
            donations: {
              where: { status: "CAPTURED" },
            },
          },
        },
      },
    });

    return NextResponse.json({ campaigns });
  } catch (error) {
    console.error("List campaigns error:", error);
    return NextResponse.json({ error: "Failed to load campaigns" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = await requireAuth();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const rate = enforceRateLimit(request, {
    scope: "create_campaign",
    limit: 10,
    windowMs: 60 * 60 * 1000,
    identifier: user.userId,
  });
  if (rate.blocked) return rate.blocked;

  try {
    const body = await request.json();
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
    if (Number.isNaN(deadline.getTime()) || deadline.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Deadline must be a valid future date" },
        { status: 400 }
      );
    }

    if (!isValidUploadUrl(coverImage)) {
      return NextResponse.json({ error: "Valid cover image upload is required" }, { status: 400 });
    }

    const medicalDocs = medicalDocsRaw
      .filter(
        (doc: unknown): doc is { url: string; name?: string; mimeType?: string; size?: number } =>
          Boolean(doc && typeof doc === "object" && "url" in doc && typeof doc.url === "string" && isValidUploadUrl(doc.url))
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

    const baseSlug = slugify(title) || "medical-fundraiser";
    const existingSlug = await prisma.campaign.findUnique({ where: { slug: baseSlug } });
    const finalSlug = existingSlug
      ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
      : baseSlug;

    const campaign = await prisma.campaign.create({
      data: {
        userId: user.userId,
        slug: finalSlug,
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
        status: CampaignStatus.PENDING,
        isVerified: false,
      },
    });

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    console.error("Create campaign error:", error);
    return NextResponse.json({ error: "Failed to create campaign" }, { status: 500 });
  }
}
