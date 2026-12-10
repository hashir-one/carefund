import crypto from "node:crypto";
import Razorpay from "razorpay";

export function isRazorpayTestMode(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  return keyId.startsWith("rzp_test_");
}

export function getPublicRazorpayKeyId(): string {
  return process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
}

export function getRazorpayClient(): Razorpay {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret) {
    throw new Error("Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured");
  }

  return new Razorpay({
    key_id,
    key_secret,
  });
}

export function timingSafeEqualHex(expectedHex: string, providedSignature: string): boolean {
  const normalized = providedSignature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");
  const actualBuf = Buffer.from(normalized, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret = process.env.RAZORPAY_KEY_SECRET
): boolean {
  if (!keySecret || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return timingSafeEqualHex(expected, signature);
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null | undefined,
  webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET
): boolean {
  if (!webhookSecret || !rawBody || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  return timingSafeEqualHex(expected, signature);
}
