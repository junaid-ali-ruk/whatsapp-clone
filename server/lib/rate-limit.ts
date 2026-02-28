type RateLimitRule = {
  limit: number;
  windowMs: number;
};

type RateLimitResult = {
  limited: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const rules = new Map<string, RateLimitRule>([
  ["POST:/api/auth/register", { limit: 5, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/auth/login", { limit: 10, windowMs: 60 * 1000 }],
  ["POST:/api/auth/forgot-password", { limit: 5, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/auth/resend-registration-code", { limit: 5, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/auth/verify-registration", { limit: 10, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/auth/verify-reset-code", { limit: 10, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/auth/reset-password", { limit: 5, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/chat/direct/start", { limit: 30, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/chat/groups", { limit: 20, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/chat/groups/*/invite", { limit: 40, windowMs: 10 * 60 * 1000 }],
  ["POST:/api/chat/conversations/*/messages", { limit: 120, windowMs: 60 * 1000 }],
]);

const buckets = new Map<string, Bucket>();
const CLEANUP_INTERVAL_REQUESTS = 200;
const BUCKET_TTL_BUFFER_MS = 60 * 1000;
let requestCount = 0;

function getClientIp(headers: Headers): string {
  const xForwardedFor = headers.get("x-forwarded-for");
  if (xForwardedFor) {
    const first = xForwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }

  const xRealIp = headers.get("x-real-ip");
  if (xRealIp) return xRealIp.trim();

  const cfConnectingIp = headers.get("cf-connecting-ip");
  if (cfConnectingIp) return cfConnectingIp.trim();

  return "unknown";
}

function cleanupBuckets(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt + BUCKET_TTL_BUFFER_MS < now) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(request: Request): RateLimitResult | null {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const ruleKey = `${method}:${url.pathname}`;
  let rule = rules.get(ruleKey);

  if (!rule) {
    for (const [key, value] of rules.entries()) {
      if (!key.includes("*")) {
        continue;
      }

      const [keyMethod, keyPath] = key.split(":");
      if (!keyMethod || !keyPath || keyMethod !== method) {
        continue;
      }

      const parts = keyPath.split("*");
      const prefix = parts[0] ?? "";
      const suffix = parts[1] ?? "";

      if (url.pathname.startsWith(prefix) && url.pathname.endsWith(suffix)) {
        rule = value;
        break;
      }
    }
  }

  if (!rule) {
    return null;
  }

  const now = Date.now();
  requestCount += 1;
  if (requestCount % CLEANUP_INTERVAL_REQUESTS === 0) {
    cleanupBuckets(now);
  }

  const ip = getClientIp(request.headers);
  const bucketKey = `${ruleKey}:${ip}`;
  const existing = buckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + rule.windowMs;
    const initialCount = 1;
    buckets.set(bucketKey, { count: initialCount, resetAt });
    return {
      limited: false,
      remaining: Math.max(0, rule.limit - initialCount),
      retryAfterSeconds: Math.ceil((resetAt - now) / 1000),
      limit: rule.limit,
    };
  }

  if (existing.count >= rule.limit) {
    return {
      limited: true,
      remaining: 0,
      retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
      limit: rule.limit,
    };
  }

  existing.count += 1;
  buckets.set(bucketKey, existing);

  return {
    limited: false,
    remaining: Math.max(0, rule.limit - existing.count),
    retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
    limit: rule.limit,
  };
}
