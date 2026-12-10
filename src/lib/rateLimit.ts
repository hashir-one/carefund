import { NextRequest, NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
  expiresAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSeconds: number;
  retryAfterSeconds: number;
}

const MAX_BUCKETS = 10_000;
const globalBuckets = globalThis as unknown as {
  __carefundRateBuckets?: Map<string, Bucket>;
};

const buckets: Map<string, Bucket> =
  globalBuckets.__carefundRateBuckets ?? new Map<string, Bucket>();

if (!globalBuckets.__carefundRateBuckets) {
  globalBuckets.__carefundRateBuckets = buckets;
}

function pruneExpired(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.expiresAt <= now) {
      buckets.delete(key);
    }
    if (buckets.size < MAX_BUCKETS * 0.8) break;
  }
  // Evict oldest entries if still full under burst flood
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

export function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return "unknown";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  pruneExpired(now);

  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryMs = Math.max(1000, oldest + windowMs - now);
    const retryAfterSeconds = Math.ceil(retryMs / 1000);
    const resetAtSeconds = Math.ceil((oldest + windowMs) / 1000);

    buckets.set(key, { timestamps: recent, expiresAt: now + windowMs });
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtSeconds,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent, expiresAt: now + windowMs });

  const oldest = recent[0] ?? now;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - recent.length),
    resetAtSeconds: Math.ceil((oldest + windowMs) / 1000),
    retryAfterSeconds: 0,
  };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetAtSeconds),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}

export function enforceRateLimit(
  request: NextRequest,
  opts: {
    scope: string;
    limit: number;
    windowMs: number;
    identifier?: string;
  }
): { blocked: NextResponse } | { blocked: null; headers: Record<string, string> } {
  const ip = getClientIp(request);
  const key = opts.identifier ? `${opts.scope}:${ip}:${opts.identifier}` : `${opts.scope}:${ip}`;
  const result = checkRateLimit(key, opts.limit, opts.windowMs);
  const headers = rateLimitHeaders(result);

  if (!result.allowed) {
    return {
      blocked: NextResponse.json(
        {
          error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
        },
        { status: 429, headers }
      ),
    };
  }

  return { blocked: null, headers };
}

export function resetRateLimitsForTest(): void {
  buckets.clear();
}
