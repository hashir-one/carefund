import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import test from "node:test";
import { CampaignStatus, DonationStatus } from "@prisma/client";
import {
  createSessionToken,
  hashPassword,
  shouldUseSecureCookie,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth";
import { captureDonationInTx, failDonationInTx } from "../src/lib/payments";
import { verifyCheckoutSignature, verifyWebhookSignature } from "../src/lib/razorpay";
import {
  MAX_UPLOAD_BYTES,
  resolveSafeUploadPath,
  validateUploadBuffer,
} from "../src/lib/uploads";

test("Razorpay checkout signature verification enforces HMAC-SHA256 safely", () => {
  const secret = "test_key_secret_12345";
  const orderId = "order_TestABC123";
  const paymentId = "pay_TestXYZ987";

  const validSig = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  assert.equal(verifyCheckoutSignature(orderId, paymentId, validSig, secret), true);
  assert.equal(verifyCheckoutSignature(orderId, paymentId, validSig.toUpperCase(), secret), true);
  assert.equal(verifyCheckoutSignature(orderId, "pay_tampered", validSig, secret), false);
  assert.equal(verifyCheckoutSignature(orderId, paymentId, "short_sig", secret), false);
  assert.equal(verifyCheckoutSignature(orderId, paymentId, "z".repeat(64), secret), false);
});

test("Razorpay webhook signature verification requires exact raw body match", () => {
  const webhookSecret = "whsec_test_987654";
  const rawBody = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1","order_id":"order_1"}}}}';
  const validSig = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  assert.equal(verifyWebhookSignature(rawBody, validSig, webhookSecret), true);
  assert.equal(verifyWebhookSignature(rawBody + " ", validSig, webhookSecret), false);
  assert.equal(verifyWebhookSignature(rawBody, "invalid", webhookSecret), false);
  assert.equal(verifyWebhookSignature(rawBody, null, webhookSecret), false);
});

test("captureDonationInTx increments raisedAmount exactly once and auto-completes at goal", async () => {
  const state = {
    donation: {
      id: "don_1",
      campaignId: "camp_1",
      amount: 5000,
      razorpayOrderId: "order_1",
      razorpayPaymentId: null as string | null,
      status: DonationStatus.PENDING as DonationStatus,
    },
    campaign: {
      id: "camp_1",
      targetAmount: 10000,
      raisedAmount: 5000,
      status: CampaignStatus.ACTIVE as CampaignStatus,
    },
  };

  const mockTx = {
    donation: {
      findUnique: async ({ where }: { where: { razorpayOrderId: string } }) =>
        where.razorpayOrderId === state.donation.razorpayOrderId ? { ...state.donation } : null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status?: { not?: DonationStatus } | DonationStatus };
        data: { status: DonationStatus; razorpayPaymentId?: string };
      }) => {
        if (where.id !== state.donation.id) return { count: 0 };
        if (typeof where.status === "object" && where.status.not === state.donation.status) {
          return { count: 0 };
        }
        if (typeof where.status === "string" && where.status !== state.donation.status) {
          return { count: 0 };
        }
        state.donation.status = data.status;
        if (data.razorpayPaymentId) state.donation.razorpayPaymentId = data.razorpayPaymentId;
        return { count: 1 };
      },
    },
    campaign: {
      update: async ({
        data,
      }: {
        data: { raisedAmount?: { increment: number }; status?: CampaignStatus };
      }) => {
        if (data.raisedAmount?.increment) {
          state.campaign.raisedAmount += data.raisedAmount.increment;
        }
        if (data.status) {
          state.campaign.status = data.status;
        }
        return { ...state.campaign };
      },
    },
  };

  // First capture (e.g., from /api/donations/verify)
  const first = await captureDonationInTx(mockTx as never, {
    razorpayOrderId: "order_1",
    razorpayPaymentId: "pay_1",
  });
  assert.equal(first.status, "captured");
  assert.equal(state.campaign.raisedAmount, 10000);
  assert.equal(state.campaign.status, CampaignStatus.COMPLETED);

  // Duplicate capture (e.g., concurrent webhook order.paid / payment.captured)
  const second = await captureDonationInTx(mockTx as never, {
    razorpayOrderId: "order_1",
    razorpayPaymentId: "pay_1",
  });
  assert.equal(second.status, "already_captured");
  assert.equal(state.campaign.raisedAmount, 10000);

  // Late payment.failed must not downgrade CAPTURED donation
  const failAfterCapture = await failDonationInTx(mockTx as never, {
    razorpayOrderId: "order_1",
    razorpayPaymentId: "pay_1",
  });
  assert.equal(failAfterCapture.updated, false);
  assert.equal(state.donation.status, DonationStatus.CAPTURED);
});

test("Upload validator enforces magic bytes, 5 MB cap, and traversal safety", () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const jpgMagic = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const webpMagic = Buffer.from("RIFF1234WEBPdata", "ascii");
  const pdfMagic = Buffer.from("%PDF-1.7\n...", "ascii");
  const fakeHtml = Buffer.from("<script>alert(1)</script>", "utf8");

  assert.equal(validateUploadBuffer(pngMagic, "image/png").ok, true);
  assert.equal(validateUploadBuffer(jpgMagic, "image/jpeg").ok, true);
  assert.equal(validateUploadBuffer(webpMagic, "image/webp").ok, true);
  assert.equal(validateUploadBuffer(pdfMagic, "application/pdf").ok, true);

  // Spoofed MIME type
  assert.equal(validateUploadBuffer(fakeHtml, "image/png").ok, false);
  assert.equal(validateUploadBuffer(pngMagic, "image/jpeg").ok, false);
  assert.equal(validateUploadBuffer(fakeHtml, "text/html").ok, false);

  // Oversized (> 5 MB)
  const oversized = Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0xff);
  oversized[0] = 0xff;
  oversized[1] = 0xd8;
  oversized[2] = 0xff;
  assert.equal(validateUploadBuffer(oversized, "image/jpeg").ok, false);

  // Path traversal checks
  process.env.UPLOAD_DIR = path.resolve("/tmp/carefund-uploads-test");
  assert.equal(resolveSafeUploadPath(["..", "etc", "passwd"]), null);
  assert.equal(resolveSafeUploadPath(["campaigns", "../secret.png"]), null);
  assert.equal(resolveSafeUploadPath(["campaigns", "a\\b.png"]), null);
  assert.ok(resolveSafeUploadPath(["campaigns", "valid.png"])?.endsWith("valid.png"));
});

test("Auth helpers hash passwords, verify JWTs, and handle OpenShift HTTPS proxy headers", async () => {
  process.env.JWT_SECRET = "unit_test_secret_at_least_32_characters_long";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

  const hash = await hashPassword("CareFund#2026");
  assert.equal(await verifyPassword("CareFund#2026", hash), true);
  assert.equal(await verifyPassword("WrongPassword", hash), false);

  const token = await createSessionToken({
    userId: "usr_1",
    email: "admin@carefund.org",
    name: "Admin",
    role: "ADMIN",
  });

  const decoded = await verifySessionToken(token);
  assert.deepEqual(decoded, {
    userId: "usr_1",
    email: "admin@carefund.org",
    name: "Admin",
    role: "ADMIN",
  });
  assert.equal(await verifySessionToken(token + "tamper"), null);

  assert.equal(shouldUseSecureCookie(null), false);
  assert.equal(shouldUseSecureCookie("https"), true);
});
