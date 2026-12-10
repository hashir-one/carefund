import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadDotEnv();

  const args = process.argv.slice(2);
  const orderId = args[0];
  const eventType = args[1] || "payment.captured";
  const customEventIdArg = args.find((a) => a.startsWith("--event-id="));

  if (!orderId) {
    console.error(
      "Usage: npm run test:webhook -- <razorpayOrderId> [payment.captured|order.paid|payment.failed] [--event-id=evt_123]"
    );
    process.exit(1);
  }

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("RAZORPAY_WEBHOOK_SECRET is missing in .env or environment");
    process.exit(1);
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const eventId = customEventIdArg
    ? customEventIdArg.split("=")[1]
    : `evt_sim_${crypto.randomBytes(6).toString("hex")}`;
  const paymentId = `pay_sim_${crypto.randomBytes(6).toString("hex")}`;

  const payload =
    eventType === "order.paid"
      ? {
          id: eventId,
          event: "order.paid",
          payload: {
            order: { entity: { id: orderId, status: "paid" } },
            payment: { entity: { id: paymentId, order_id: orderId, status: "captured" } },
          },
        }
      : {
          id: eventId,
          event: eventType,
          payload: {
            payment: {
              entity: {
                id: paymentId,
                order_id: orderId,
                status: eventType === "payment.failed" ? "failed" : "captured",
              },
            },
          },
        };

  const rawBody = JSON.stringify(payload);
  const signature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const res = await fetch(`${appUrl}/api/webhooks/razorpay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Razorpay-Signature": signature,
      "X-Razorpay-Event-Id": eventId,
    },
    body: rawBody,
  });

  const text = await res.text();
  console.log(`POST ${appUrl}/api/webhooks/razorpay -> HTTP ${res.status}`);
  console.log(`Event: ${eventType} | EventID: ${eventId} | OrderID: ${orderId}`);
  console.log("Response:", text);
}

main().catch((err) => {
  console.error("Webhook simulator error:", err);
  process.exit(1);
});
