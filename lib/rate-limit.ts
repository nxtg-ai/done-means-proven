import {
  RATE_LIMIT_MAX_GLOBAL,
  RATE_LIMIT_MAX_PER_IP,
  RATE_LIMIT_WINDOW_MS,
} from "./limits";

type Bucket = { count: number; resetAt: number };

const ipBuckets = new Map<string, Bucket>();
let globalBucket: Bucket = { count: 0, resetAt: Date.now() + RATE_LIMIT_WINDOW_MS };

function touch(bucket: Bucket, now: number): Bucket {
  if (now >= bucket.resetAt) {
    return { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  }
  return bucket;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 128);
  return "unknown";
}

export function checkRateLimit(ip: string): {
  ok: boolean;
  retryAfterSec: number;
  remaining: number;
} {
  const now = Date.now();
  globalBucket = touch(globalBucket, now);
  const current = touch(ipBuckets.get(ip) ?? { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS }, now);

  if (globalBucket.count >= RATE_LIMIT_MAX_GLOBAL) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((globalBucket.resetAt - now) / 1000)),
      remaining: 0,
    };
  }
  if (current.count >= RATE_LIMIT_MAX_PER_IP) {
    ipBuckets.set(ip, current);
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  current.count += 1;
  globalBucket.count += 1;
  ipBuckets.set(ip, current);

  if (ipBuckets.size > 5000) {
    for (const [key, bucket] of ipBuckets) {
      if (now >= bucket.resetAt) ipBuckets.delete(key);
    }
  }

  return {
    ok: true,
    retryAfterSec: 0,
    remaining: Math.max(0, RATE_LIMIT_MAX_PER_IP - current.count),
  };
}
