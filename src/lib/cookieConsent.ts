export type CookieConsentStatus = 'accepted' | 'denied';

export interface CookieConsentRecord {
  status: CookieConsentStatus;
  updatedAt: string;
}

export const COOKIE_CONSENT_KEY = 'inkcraft-cookie-consent';
export const COOKIE_CONSENT_CHANGE_EVENT = 'inkcraft:cookie-consent-change';
export const OPEN_COOKIE_CONSENT_EVENT = 'inkcraft:open-cookie-consent';

export function getCookieConsent(): CookieConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentRecord>;
    if (parsed.status === 'accepted' || parsed.status === 'denied') {
      return {
        status: parsed.status,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(status: CookieConsentStatus): CookieConsentRecord {
  const record: CookieConsentRecord = {
    status,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
  } catch {
    // Storage may be unavailable in strict private browsing modes.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<CookieConsentRecord>(COOKIE_CONSENT_CHANGE_EVENT, { detail: record }));
  }
  return record;
}

export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_CONSENT_EVENT));
}
