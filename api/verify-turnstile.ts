/**
 * Vercel Serverless Function: POST /api/verify-turnstile
 *
 * Verifies a Cloudflare Turnstile token server-side and enforces per-IP
 * sliding-window rate limiting to block bots and abusive requests.
 *
 * Environment variables (configure in Vercel Project Settings):
 * - TURNSTILE_SECRET_KEY: Cloudflare Turnstile secret key (never expose to client)
 * - TURNSTILE_ALLOWED_HOSTNAMES: Optional comma-separated allowed hostnames
 * - UPSTASH_REDIS_REST_URL: Optional distributed rate limit store (recommended in production)
 * - UPSTASH_REDIS_REST_TOKEN: Optional token for Upstash Redis REST API
 */

declare const process: { env: Record<string, string | undefined> };

interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string | number) => void;
  json: (payload: Record<string, unknown>) => void;
}

interface RateBucket {
  timestamps: number[];
}

const RATE_LIMIT_CONFIG: Record<string, { maxRequests: number; windowMs: number }> = {
  auth: { maxRequests: 10, windowMs: 15 * 60 * 1000 },
  export: { maxRequests: 20, windowMs: 10 * 60 * 1000 },
  pdf: { maxRequests: 15, windowMs: 10 * 60 * 1000 },
  default: { maxRequests: 25, windowMs: 10 * 60 * 1000 },
};

const MAX_TOKEN_LENGTH = 4096;
const MAX_ACTION_LENGTH = 32;
const MAX_MEMORY_KEYS = 5000;
const ALLOWED_ACTIONS = new Set(['auth', 'export', 'pdf', 'default']);

// In-memory fallback (per serverless instance). Use Upstash Redis env vars for global enforcement.
const memoryStore = new Map<string, RateBucket>();

function headerValue(headers: ReqLike['headers'], key: string): string {
  const raw = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? '';
  return raw ?? '';
}

function getClientIp(req: ReqLike): string {
  const cfIp = headerValue(req.headers, 'cf-connecting-ip').trim();
  if (cfIp) return cfIp;
  const forwarded = headerValue(req.headers, 'x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = headerValue(req.headers, 'x-real-ip').trim();
  if (realIp) return realIp;
  return req.socket?.remoteAddress || 'unknown';
}

function setSecurityHeaders(res: ResLike): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
}

function pruneMemoryStore(now: number, windowMs: number): void {
  if (memoryStore.size < MAX_MEMORY_KEYS) return;
  for (const [k, bucket] of memoryStore.entries()) {
    const active = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (active.length === 0) {
      memoryStore.delete(k);
    } else {
      bucket.timestamps = active;
    }
  }
}

async function checkRateLimit(
  ip: string,
  action: string
): Promise<{ allowed: boolean; remaining: number; resetSeconds: number }> {
  const cfg = RATE_LIMIT_CONFIG[action] ?? RATE_LIMIT_CONFIG.default;
  const now = Date.now();
  const windowSec = Math.ceil(cfg.windowMs / 1000);
  const key = `rl:${action}:${ip}`;

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const pipelineRes = await fetch(`${upstashUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, windowSec, 'NX'],
          ['TTL', key],
        ]),
      });

      if (pipelineRes.ok) {
        const results = (await pipelineRes.json()) as Array<{ result?: number }>;
        const count = Number(results?.[0]?.result ?? 1);
        const ttl = Math.max(1, Number(results?.[2]?.result ?? windowSec));
        return {
          allowed: count <= cfg.maxRequests,
          remaining: Math.max(0, cfg.maxRequests - count),
          resetSeconds: ttl,
        };
      }
    } catch {
      // Fall through to in-memory limiter if Upstash is temporarily unreachable
    }
  }

  pruneMemoryStore(now, cfg.windowMs);
  const bucket = memoryStore.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < cfg.windowMs);

  if (bucket.timestamps.length >= cfg.maxRequests) {
    const oldest = bucket.timestamps[0];
    const resetSeconds = Math.max(1, Math.ceil((cfg.windowMs - (now - oldest)) / 1000));
    memoryStore.set(key, bucket);
    return { allowed: false, remaining: 0, resetSeconds };
  }

  bucket.timestamps.push(now);
  memoryStore.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, cfg.maxRequests - bucket.timestamps.length),
    resetSeconds: windowSec,
  };
}

function isSameOriginAllowed(req: ReqLike): boolean {
  const origin = headerValue(req.headers, 'origin');
  if (!origin) return true; // Non-browser or same-origin requests may omit Origin
  const host = headerValue(req.headers, 'host');
  if (!host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  setSecurityHeaders(res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }

  if (!isSameOriginAllowed(req)) {
    res.status(403).json({ ok: false, error: 'forbidden_origin' });
    return;
  }

  const contentType = headerValue(req.headers, 'content-type').toLowerCase();
  if (!contentType.includes('application/json')) {
    res.status(415).json({ ok: false, error: 'unsupported_media_type' });
    return;
  }

  let payload: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    if (req.body.length > 8192) {
      res.status(413).json({ ok: false, error: 'payload_too_large' });
      return;
    }
    try {
      payload = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ ok: false, error: 'invalid_json' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    payload = req.body as Record<string, unknown>;
  }

  const rawAction = typeof payload.action === 'string' ? payload.action.trim().toLowerCase() : 'default';
  const action =
    rawAction.length <= MAX_ACTION_LENGTH && ALLOWED_ACTIONS.has(rawAction) ? rawAction : 'default';
  const token = typeof payload.token === 'string' ? payload.token.trim() : '';

  const ip = getClientIp(req);
  const rate = await checkRateLimit(ip, action);
  const cfg = RATE_LIMIT_CONFIG[action] ?? RATE_LIMIT_CONFIG.default;

  res.setHeader('RateLimit-Limit', cfg.maxRequests);
  res.setHeader('RateLimit-Remaining', rate.remaining);
  res.setHeader('RateLimit-Reset', rate.resetSeconds);

  if (!rate.allowed) {
    res.setHeader('Retry-After', rate.resetSeconds);
    res.status(429).json({
      ok: false,
      error: 'rate_limited',
      retryAfter: rate.resetSeconds,
    });
    return;
  }

  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (!secretKey) {
    res.status(503).json({
      ok: false,
      error: 'turnstile_not_configured',
    });
    return;
  }

  if (!token || token.length > MAX_TOKEN_LENGTH) {
    res.status(400).json({ ok: false, error: 'missing_or_invalid_token' });
    return;
  }

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secretKey);
    formData.set('response', token);
    if (ip !== 'unknown') formData.set('remoteip', ip);

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    if (!verifyRes.ok) {
      res.status(502).json({ ok: false, error: 'verification_service_error' });
      return;
    }

    const result = (await verifyRes.json()) as {
      success: boolean;
      hostname?: string;
      action?: string;
      'error-codes'?: string[];
    };

    if (!result.success) {
      res.status(403).json({
        ok: false,
        error: 'challenge_failed',
        codes: result['error-codes'] ?? [],
      });
      return;
    }

    const allowedHostsRaw = process.env.TURNSTILE_ALLOWED_HOSTNAMES;
    if (allowedHostsRaw && result.hostname) {
      const allowedHosts = allowedHostsRaw
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      if (allowedHosts.length > 0 && !allowedHosts.includes(result.hostname.toLowerCase())) {
        res.status(403).json({ ok: false, error: 'hostname_mismatch' });
        return;
      }
    }

    res.status(200).json({ ok: true, action });
  } catch {
    res.status(502).json({ ok: false, error: 'verification_failed' });
  }
}
