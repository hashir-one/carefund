import { PrismaClient, CampaignStatus, DonationStatus, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

function resolveUploadDir(): string {
  return path.resolve(process.env.UPLOAD_DIR || "/app/uploads");
}

function ensureSampleAssets(): { coverUrl: string; docUrl: string; docSize: number } {
  const uploadDir = resolveUploadDir();
  const sampleDestDir = path.join(uploadDir, "samples");
  fs.mkdirSync(sampleDestDir, { recursive: true });

  const files = ["campaign-cover.jpg", "medical-estimate.jpg"];
  let docSize = 0;

  for (const filename of files) {
    const src = path.join(process.cwd(), "public", "samples", filename);
    const dest = path.join(sampleDestDir, filename);
    if (fs.existsSync(src)) {
      const srcStat = fs.statSync(src);
      const needsCopy = !fs.existsSync(dest) || fs.statSync(dest).size !== srcStat.size;
      if (needsCopy) {
        fs.copyFileSync(src, dest);
      }
      if (filename === "medical-estimate.jpg") {
        docSize = srcStat.size;
      }
    }
  }

  return {
    coverUrl: "/api/uploads/samples/campaign-cover.jpg",
    docUrl: "/api/uploads/samples/medical-estimate.jpg",
    docSize,
  };
}

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@carefund.org").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@123456";
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "CareFund Medical Admin",
      email: adminEmail,
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  if (process.env.SEED_SAMPLE_CAMPAIGN !== "true") {
    console.log("Seed complete:", {
      adminEmail,
      sampleCampaignSeeded: false,
    });
    return;
  }

  const { coverUrl, docUrl, docSize } = ensureSampleAssets();

  const organizerEmail = "priya.sharma@carefund.org";
  const organizerHash = await bcrypt.hash("Organizer@123456", 10);

  const organizer = await prisma.user.upsert({
    where: { email: organizerEmail },
    update: {},
    create: {
      name: "Priya Sharma",
      email: organizerEmail,
      passwordHash: organizerHash,
      role: Role.ORGANIZER,
    },
  });

  const deadline = new Date(Date.now() + 18 * 24 * 60 * 60 * 1000);
  const campaignSlug = "aarav-pediatric-cardiac-surgery";

  const sampleMedicalDocs = [
    {
      url: docUrl,
      name: "Hospital_Surgical_Estimate_Narayana.jpg",
      mimeType: "image/jpeg",
      size: docSize,
    },
  ];

  const existingCampaign = await prisma.campaign.findUnique({
    where: { slug: campaignSlug },
    select: { id: true, coverImage: true },
  });

  const campaign = await prisma.campaign.upsert({
    where: { slug: campaignSlug },
    update:
      existingCampaign?.coverImage === "/api/uploads/samples/campaign-cover.png"
        ? {
            coverImage: coverUrl,
            medicalDocs: sampleMedicalDocs,
          }
        : {},
    create: {
      userId: organizer.id,
      slug: campaignSlug,
      title: "Urgent Pediatric Open-Heart Surgery for 6-Year-Old Aarav",
      patientName: "Aarav Sharma",
      category: "Cardiac & Surgery",
      story: [
        "Six-year-old Aarav was recently diagnosed with a severe congenital ventricular septal defect requiring urgent corrective open-heart surgery and post-operative pediatric ICU care.",
        "His parents have exhausted all family savings on diagnostic echocardiograms, catheterization tests, and pre-surgical stabilization. The pediatric cardiology team has scheduled the procedure within the next two weeks to prevent irreversible pulmonary complications.",
        "Every rupee contributed goes directly toward the surgical package, cardiac ICU bed charges, prosthetic valve consumables, and 30 days of post-discharge medication. Official hospital estimates and itemized bills are attached in the Medical Proof and Updates tabs.",
      ].join("\n\n"),
      hospitalName: "Narayana Institute of Cardiac Sciences",
      city: "Bengaluru",
      targetAmount: 450000,
      raisedAmount: 145000,
      deadline,
      coverImage: coverUrl,
      medicalDocs: sampleMedicalDocs,
      status: CampaignStatus.ACTIVE,
      isVerified: true,
    },
  });

  await prisma.donation.upsert({
    where: { razorpayOrderId: "order_seed_carefund_001" },
    update: {},
    create: {
      campaignId: campaign.id,
      donorName: "Dr. Rohan Kulkarni",
      donorEmail: "rohan.k@example.org",
      message: "Praying for Aarav's speedy recovery. Stay strong!",
      isAnonymous: false,
      amount: 95000,
      razorpayOrderId: "order_seed_carefund_001",
      razorpayPaymentId: "pay_seed_carefund_001",
      status: DonationStatus.CAPTURED,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.donation.upsert({
    where: { razorpayOrderId: "order_seed_carefund_002" },
    update: {},
    create: {
      campaignId: campaign.id,
      donorName: "Meera Nair",
      donorEmail: null,
      message: "Wishing the little one a quick healing.",
      isAnonymous: true,
      amount: 50000,
      razorpayOrderId: "order_seed_carefund_002",
      razorpayPaymentId: "pay_seed_carefund_002",
      status: DonationStatus.CAPTURED,
      createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000),
    },
  });

  const existingUpdate = await prisma.campaignUpdate.findUnique({
    where: { id: "upd_seed_carefund_001" },
    select: { receiptImage: true },
  });

  await prisma.campaignUpdate.upsert({
    where: { id: "upd_seed_carefund_001" },
    update:
      existingUpdate?.receiptImage === "/api/uploads/samples/medical-estimate.png"
        ? { receiptImage: docUrl }
        : {},
    create: {
      id: "upd_seed_carefund_001",
      campaignId: campaign.id,
      title: "Pre-Op Cardiac Clearance Completed",
      content:
        "Aarav completed his pre-anesthesia checkup and blood work today at Narayana Institute. The surgical team confirmed readiness once the initial OT deposit is settled.",
      receiptImage: docUrl,
      createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
    },
  });

  console.log("Seed complete:", {
    adminEmail,
    organizerEmail,
    campaignSlug: campaign.slug,
  });
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
