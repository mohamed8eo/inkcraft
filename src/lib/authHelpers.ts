/**
 * Pure auth helper utilities (zero Supabase SDK dependency so they stay tiny
 * and never bloat the landing page's initial bundle).
 */

export const OAUTH_NEXT_STORAGE_KEY = 'inkcraft_auth_next_v1';
const INTERNAL_BASE_ORIGIN = 'https://inkcraft.internal';

export type AuthMode = 'signin' | 'signup' | 'forgot' | 'check-email' | 'reset';

export type AuthErrorContext = 'signin' | 'signup' | 'forgot' | 'reset' | 'resend' | 'oauth';

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const ENCODED_CONTROL_RE = /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i;
const ENCODED_BACKSLASH_RE = /%5c/i;

function isAuthOnlyPath(pathname: string): boolean {
  return pathname === '/auth' || pathname === '/reset-password';
}

/**
 * Resolves the application origin from config (`VITE_SITE_URL`) when set,
 * otherwise from the current browser window origin. Never hardcodes a domain.
 */
export function getAppOrigin(): string {
  const configured = (
    (import.meta.env.VITE_SITE_URL as string | undefined) ?? ''
  ).trim();

  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid env value and fall back to window.location.origin
    }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return '';
}

/**
 * Validates and normalizes an internal redirect path.
 * Allows relative internal paths only by resolving with `new URL()` and
 * requiring the same origin, while rejecting protocol-relative URLs,
 * backslashes, encoded slashes, tabs, newlines, and other control chars.
 */
export function sanitizeInternalPath(
  raw: string | null | undefined,
  fallback = '/home',
): string {
  if (typeof raw !== 'string' || raw.length === 0) return fallback;

  // Reject raw or percent-encoded control characters (tabs, newlines, CR, NUL, etc.)
  if (CONTROL_CHAR_RE.test(raw) || ENCODED_CONTROL_RE.test(raw)) {
    return fallback;
  }

  // Reject raw or percent-encoded backslashes anywhere in the candidate
  if (raw.includes('\\') || ENCODED_BACKSLASH_RE.test(raw)) {
    return fallback;
  }

  // Must start with a single forward slash (not "//", not scheme, not relative)
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return fallback;
  }

  // Reject encoded slash right after the leading slash (e.g. "/%2f/evil.com")
  if (/^\/%2f/i.test(raw)) {
    return fallback;
  }

  // Check single-pass decoded form for hidden "//", "\", or control chars
  try {
    const decoded = decodeURIComponent(raw);
    if (
      CONTROL_CHAR_RE.test(decoded) ||
      decoded.includes('\\') ||
      decoded.startsWith('//')
    ) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  const baseOrigin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? window.location.origin
      : INTERNAL_BASE_ORIGIN;

  try {
    const resolved = new URL(raw, baseOrigin);
    if (resolved.origin !== baseOrigin) return fallback;
    if (!resolved.pathname.startsWith('/') || resolved.pathname.startsWith('//')) {
      return fallback;
    }
    if (isAuthOnlyPath(resolved.pathname)) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Builds an absolute redirect URL on the current/configured origin with an
 * optional sanitized `next` query parameter (used for email confirmation and
 * OAuth callbacks).
 */
export function buildAppRedirectUrl(pathname: string, nextPath?: string): string {
  const origin = getAppOrigin();
  const safePathname = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const url = new URL(safePathname, origin || INTERNAL_BASE_ORIGIN);

  if (nextPath) {
    const safeNext = sanitizeInternalPath(nextPath, '/home');
    url.searchParams.set('next', safeNext);
  }

  return origin ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
}

export function saveAuthNextPath(path: string | null | undefined): void {
  const safe = sanitizeInternalPath(path, '/home');
  try {
    window.sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, safe);
  } catch {
    // Ignore storage access errors in private mode
  }
}

export function peekAuthNextPath(fallback = '/home'): string {
  try {
    const stored = window.sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY);
    return sanitizeInternalPath(stored, fallback);
  } catch {
    return fallback;
  }
}

export function consumeAuthNextPath(fallback = '/home'): string {
  try {
    const stored = window.sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY);
    window.sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
    return sanitizeInternalPath(stored, fallback);
  } catch {
    return fallback;
  }
}

export function clearAuthNextPath(): void {
  try {
    window.sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function isRecoveryUrl(loc: {
  pathname: string;
  search: string;
  hash: string;
}): boolean {
  if (loc.pathname === '/reset-password') return true;
  const searchParams = new URLSearchParams(loc.search);
  if (searchParams.get('type') === 'recovery') return true;
  const hashClean = loc.hash.startsWith('#') ? loc.hash.slice(1) : loc.hash;
  if (hashClean) {
    const hashParams = new URLSearchParams(hashClean);
    if (hashParams.get('type') === 'recovery') return true;
  }
  return false;
}

export function hasAuthCallbackParams(loc: {
  pathname: string;
  search: string;
  hash: string;
}): boolean {
  if (isRecoveryUrl(loc)) return true;
  const combined = `${loc.search}&${loc.hash}`;
  return /(?:^|[?&#])(?:code|access_token|refresh_token|error|error_code|error_description)=/.test(
    combined,
  );
}

export function getAuthCallbackError(loc: {
  search: string;
  hash: string;
}): { code: string; description: string } | null {
  const searchParams = new URLSearchParams(loc.search);
  const hashClean = loc.hash.startsWith('#') ? loc.hash.slice(1) : loc.hash;
  const hashParams = new URLSearchParams(hashClean);

  const code =
    searchParams.get('error_code') ||
    hashParams.get('error_code') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    '';
  const description =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    '';

  if (!code && !description) return null;
  return { code, description };
}

export type MappedAuthErrorKey =
  | 'authErrorInvalidCreds'
  | 'authErrorEmailNotConfirmed'
  | 'authErrorWeakPassword'
  | 'authErrorSamePassword'
  | 'authErrorRateLimited'
  | 'authErrorCaptchaFailed'
  | 'authErrorLinkExpired'
  | 'authErrorGeneric';

/**
 * Maps Supabase auth errors to localized i18n keys without revealing whether
 * an email is already registered on sign-up or password reset.
 */
export function mapAuthErrorKey(
  err: unknown,
  context: AuthErrorContext,
): MappedAuthErrorKey {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : '';
  const rawCode =
    typeof err === 'object' && err && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';

  const msg = rawMessage.toLowerCase();
  const code = rawCode.toLowerCase();

  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'authErrorRateLimited';
  }
  if (code === 'captcha_failed' || msg.includes('captcha') || msg.includes('turnstile')) {
    return 'authErrorCaptchaFailed';
  }
  if (
    code === 'otp_expired' ||
    msg.includes('expired') ||
    msg.includes('auth session missing') ||
    msg.includes('invalid or has expired')
  ) {
    return 'authErrorLinkExpired';
  }
  if (code === 'same_password' || msg.includes('should be different from the old password')) {
    return 'authErrorSamePassword';
  }
  if (code === 'weak_password' || msg.includes('password should be at least')) {
    return 'authErrorWeakPassword';
  }

  // Never reveal whether an email is already registered on signup/forgot/resend
  if (context === 'signup' || context === 'forgot' || context === 'resend') {
    return 'authErrorGeneric';
  }

  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'authErrorEmailNotConfirmed';
  }
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'authErrorInvalidCreds';
  }

  return 'authErrorGeneric';
}
