# CareFund — Verified Medical & Hospital Fundraising

CareFund is a Dockerized, Red Hat OpenShift-ready medical fundraising platform built with **Next.js 16** (App Router, TypeScript, Tailwind CSS, `output: 'standalone'`), **PostgreSQL 16** with **Prisma ORM**, custom JWT authentication (`bcryptjs` + `jose`), persistent volume-backed medical document uploads (`/app/uploads`), **Razorpay Test Mode** UPI/card checkout, and idempotent webhook fund tracking.

---

## 1. Quick Start (Docker Compose)

1. **Configure `.env`:**
   ```bash
   cp .env.example .env
   ```
   Set `JWT_SECRET`, `RAZORPAY_KEY_ID` (`rzp_test_...`), `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

2. **Launch PostgreSQL 16 + CareFund:**
   ```bash
   docker compose up -d --build
   ```
   On startup, the entrypoint runs Prisma migrations (`prisma migrate deploy`), runs the idempotent seed (`prisma/seed.ts`), and boots `node server.js` on port `3000`.

3. **Open the app:**
   - Homepage: `http://localhost:3000`
   - Default seeded Admin: `ADMIN_EMAIL` / `ADMIN_PASSWORD` (default `admin@carefund.org` / `Admin@123456`)
   - Sample Organizer: `priya.sharma@carefund.org` / `Organizer@123456`

---

## 2. Testing Razorpay Test Mode Locally (No Public Release Required)

1. Open the seeded campaign at `http://localhost:3000/c/aarav-pediatric-cardiac-surgery`.
2. Choose an amount (minimum `₹10`), enter your name (or select **Donate Anonymously**), and click **Pay via UPI / Card**.
3. Razorpay's Test Checkout modal opens in your browser using your `rzp_test_...` key:
   - Enter **`success@razorpay`** under UPI to simulate a successful payment (verified via `POST /api/donations/verify`).
   - Enter **`failure@razorpay`** to verify `payment.failed` handling, or close the modal to verify `modal.ondismiss`.
4. **Test signed webhooks locally without exposing your machine:**
   Copy a `razorpayOrderId` (from the Organizer Dashboard donation table or browser network log) and run:
   ```bash
   npm run test:webhook -- <razorpayOrderId> payment.captured
   ```
   Re-running the same command with `--event-id=<same_id>` or calling both `/verify` and `/webhooks/razorpay` verifies idempotency (`raisedAmount` only increments once).

---

## 3. Exposing Port 3000 for Live Razorpay Webhooks

### Option A: Cloudflare Tunnel (Quick HTTPS for Testing)
```bash
cloudflared tunnel --url http://localhost:3000
```
Copy the generated `https://*.trycloudflare.com` URL and set `NEXT_PUBLIC_APP_URL` to match.

### Option B: Nginx Reverse Proxy + TLS
Proxy `https://your-domain.com` to `http://127.0.0.1:3000` (`client_max_body_size 10M;` to accommodate 5 MB uploads plus multipart overhead) and forward `X-Forwarded-Proto $scheme`.

### Razorpay Dashboard Webhook Configuration
1. Open **Razorpay Dashboard -> Account & Settings -> Webhooks** (in **Test Mode**).
2. Add webhook URL: `https://<your-https-domain>/api/webhooks/razorpay`
3. Set **Secret** to match `RAZORPAY_WEBHOOK_SECRET` in `.env`.
4. Subscribe to events:
   - `order.paid`
   - `payment.captured`
   - `payment.failed`

---

## 4. Deploying on Red Hat OpenShift

The container image is built for OpenShift's `restricted-v2` SCC (numeric `USER 1001`, group `0` ownership with `g=u` permissions on `/app` and `/app/uploads`, direct `./node_modules/.bin/*` execution without `$HOME/.npm` cache writes, and automatic DB retry on cold start).

1. **Select or create an OpenShift project:**
   ```bash
   oc new-project carefund
   ```
2. **Build CareFund directly inside OpenShift from GitHub (using `Dockerfile`):**
   ```bash
   oc new-build https://github.com/hashir-one/carefund.git --strategy=docker --name=carefund
   ```
   *(Pass `NEXT_PUBLIC_RAZORPAY_KEY_ID` and `NEXT_PUBLIC_APP_URL` as build env args if baking them into the client bundle: `oc set env bc/carefund NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...`, then `oc start-build carefund --follow`.)*
3. **Update secrets in `openshift/carefund.yaml`** (`POSTGRES_PASSWORD`, `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`, `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ADMIN_PASSWORD`).
   - Also replace `image: carefund:latest` with `image-registry.openshift-image-registry.svc:5000/<your-project>/carefund:latest` if OpenShift ImageStream lookup requires the full registry path in `Deployment`.
4. **Apply the OpenShift manifests:**
   ```bash
   oc apply -f openshift/carefund.yaml
   ```
5. **Get your public HTTPS Route URL:**
   ```bash
   oc get route carefund -o jsonpath='https://{.spec.host}{"\n"}'
   ```
   Update `NEXT_PUBLIC_APP_URL` in `carefund-secrets` to match that `https://...` Route host (and optionally configure `https://<route-host>/api/webhooks/razorpay` in Razorpay Test Mode Webhooks).
