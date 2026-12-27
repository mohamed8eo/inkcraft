import { describe, expect, it } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { mapSupabaseUser } from '../supabase';
import { t } from '../../data/i18n';

function makeUser(overrides: Partial<User>): User {
  return {
    id: 'user-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'test@example.com',
    app_metadata: {},
    user_metadata: { full_name: 'Test User' },
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  } as User;
}

describe('mapSupabaseUser identities', () => {
  it('maps a Google-only account to providers: ["google"]', () => {
    const u = makeUser({
      email: 'google.user@gmail.com',
      app_metadata: { provider: 'google', providers: ['google'] },
      identities: [{ provider: 'google' } as never],
    });
    const mapped = mapSupabaseUser(u);
    expect(mapped.provider).toBe('google');
    expect(mapped.providers).toEqual(['google']);
    expect(mapped.providers?.includes('email')).toBe(false);
  });

  it('maps an email/password account to providers: ["email"]', () => {
    const u = makeUser({
      email: 'email.user@example.com',
      app_metadata: { provider: 'email', providers: ['email'] },
      identities: [{ provider: 'email' } as never],
    });
    const mapped = mapSupabaseUser(u);
    expect(mapped.provider).toBe('email');
    expect(mapped.providers).toEqual(['email']);
    expect(mapped.providers?.includes('email')).toBe(true);
  });

  it('maps a linked Google + email account preserving both identities', () => {
    const u = makeUser({
      app_metadata: { provider: 'google', providers: ['google', 'email'] },
      identities: [{ provider: 'google' } as never, { provider: 'email' } as never],
    });
    const mapped = mapSupabaseUser(u);
    expect(mapped.providers).toEqual(['google', 'email']);
    expect(mapped.providers?.includes('email')).toBe(true);
  });

  it('falls back to app_metadata.providers when identities is absent', () => {
    const u = makeUser({
      app_metadata: { provider: 'github', providers: ['github'] },
      identities: undefined,
    });
    const mapped = mapSupabaseUser(u);
    expect(mapped.provider).toBe('github');
    expect(mapped.providers).toEqual(['github']);
  });
});

describe('Profile copy checks', () => {
  it('removes Supabase from profileEmailHint in EN and AR', () => {
    expect(t('en', 'profileEmailHint')).not.toMatch(/supabase/i);
    expect(t('ar', 'profileEmailHint')).not.toMatch(/supabase/i);
    expect(t('en', 'profileEmailHint')).toMatch(/confirmation link/i);
  });

  it('provides distinct singular and plural keys for PDFs in EN and AR', () => {
    expect(t('en', 'profileStatPdfZero')).toBe('No PDFs imported');
    expect(t('en', 'profileStatPdfOne')).toBe('1 PDF imported');
    expect(t('en', 'profileStatPdfMany')).toBe('{n} PDFs imported');
    expect(t('ar', 'profileStatPdfZero')).toBe('لا توجد ملفات PDF مستوردة');
    expect(t('ar', 'profileStatPdfOne')).toBe('ملف PDF واحد مستورد');
    expect(t('ar', 'profileStatPdfTwo')).toBe('ملفا PDF مستوردان');
    expect(t('ar', 'profileStatPdfFew')).toBe('{n} ملفات PDF مستوردة');
    expect(t('ar', 'profileStatPdfMany')).toBe('{n} ملف PDF مستورد');
  });
});
