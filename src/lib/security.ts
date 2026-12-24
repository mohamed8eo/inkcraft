/**
 * Client-side security utilities:
 * - Cloudflare Turnstile configuration & server verification
 * - Persistent sliding-window rate limiter (localStorage-backed)
 * - PDF upload validation to guard against oversized/malicious files
 */

export const TURNSTILE_SITE_KEY = (
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? ''
).trim();

export const isTurnstileConfigured = Boolean(TURNSTILE_SITE_KEY);

export type SecurityAction = 'auth' | 'export' | 'pdf';

interface RateLimitRule {
  maxRequests: number;
  windowMs: number;
}

const RATE_LIMIT_RULES: Record<SecurityAction, RateLimitRule> = {
  auth: { maxRequests: 5, windowMs: 15 * 60 * 1000 }, // 5 attempts / 15 min
  export: { maxRequests: 10, windowMs: 10 * 60 * 1000 }, // 10 exports / 10 min
  pdf: { maxRequests: 8, windowMs: 10 * 60 * 1000 }, // 8 imports / 10 min
};

const STORAGE_PREFIX = 'inkcraft_rl_v1_';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function readTimestamps(key: string): number[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  } catch {
    return [];
  }
}

function writeTimestamps(key: string, timestamps: number[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(timestamps));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

/**
 * Checks whether an action is allowed under the sliding-window rate limit.
 * If allowed, records the attempt timestamp immediately.
 */
export function checkRateLimit(action: SecurityAction): RateLimitResult {
  const rule = RATE_LIMIT_RULES[action];
  const key = `${STORAGE_PREFIX}${action}`;
  const now = Date.now();
  const active = readTimestamps(key).filter((ts) => now - ts < rule.windowMs);

  if (active.length >= rule.maxRequests) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((rule.windowMs - (now - oldest)) / 1000));
    writeTimestamps(key, active);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  active.push(now);
  writeTimestamps(key, active);
  return {
    allowed: true,
    remaining: Math.max(0, rule.maxRequests - active.length),
    retryAfterSeconds: 0,
  };
}

export function formatWaitTime(seconds: number, lang: 'en' | 'ar'): string {
  if (seconds < 60) {
    return lang === 'ar' ? `${seconds} ثانية` : `${seconds}s`;
  }
  const mins = Math.ceil(seconds / 60);
  return lang === 'ar'
    ? mins === 1
      ? 'دقيقة واحدة'
      : `${mins} دقائق`
    : `${mins}m`;
}

export interface TurnstileVerifyResult {
  ok: boolean;
  error?: string;
  retryAfter?: number;
}

/**
 * Sends the Turnstile token to /api/verify-turnstile for server-side verification
 * and IP rate limiting.
 */
export async function verifyTurnstileToken(
  token: string,
  action: SecurityAction
): Promise<TurnstileVerifyResult> {
  if (!isTurnstileConfigured) {
    return { ok: true };
  }
  if (!token) {
    return { ok: false, error: 'missing_token' };
  }

  try {
    const res = await fetch('/api/verify-turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, action }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      retryAfter?: number;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'verification_failed',
        retryAfter: typeof data.retryAfter === 'number' ? data.retryAfter : undefined,
      };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'network_error' };
  }
}

export const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_PDF_PAGES = 50;

export type PdfValidationError = 'invalid_type' | 'file_too_large' | 'too_many_pages';

export function validatePdfFile(file: File): PdfValidationError | null {
  const lowerName = file.name.toLowerCase();
  const isPdfMime = file.type === 'application/pdf' || file.type === '';
  if (!isPdfMime || !lowerName.endsWith('.pdf')) {
    return 'invalid_type';
  }
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    return 'file_too_large';
  }
  return null;
}
