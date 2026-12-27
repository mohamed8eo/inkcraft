import { describe, expect, it } from 'vitest';
import {
  buildAppRedirectUrl,
  getAuthCallbackError,
  isRecoveryUrl,
  mapAuthErrorKey,
  sanitizeInternalPath,
} from '../authHelpers';

describe('sanitizeInternalPath', () => {
  it('allows valid internal paths with query and hash', () => {
    expect(sanitizeInternalPath('/studio')).toBe('/studio');
    expect(sanitizeInternalPath('/home')).toBe('/home');
    expect(sanitizeInternalPath('/studio?tab=paper#top')).toBe('/studio?tab=paper#top');
    expect(sanitizeInternalPath('/profile?view=settings')).toBe('/profile?view=settings');
  });

  it('rejects external URLs and protocol-relative URLs', () => {
    expect(sanitizeInternalPath('https://evil.com')).toBe('/home');
    expect(sanitizeInternalPath('http://evil.com/studio')).toBe('/home');
    expect(sanitizeInternalPath('//evil.com')).toBe('/home');
    expect(sanitizeInternalPath('//evil.com/studio')).toBe('/home');
    expect(sanitizeInternalPath('javascript:alert(1)')).toBe('/home');
  });

  it('rejects encoded slashes, backslashes, tabs, newlines, and control chars', () => {
    expect(sanitizeInternalPath('/%2f/evil.com')).toBe('/home');
    expect(sanitizeInternalPath('/%2Fevil.com')).toBe('/home');
    expect(sanitizeInternalPath('%2f%2fevil.com')).toBe('/home');
    expect(sanitizeInternalPath('/\\evil.com')).toBe('/home');
    expect(sanitizeInternalPath('\\evil.com')).toBe('/home');
    expect(sanitizeInternalPath('/%5cevil.com')).toBe('/home');
    expect(sanitizeInternalPath('/studio%5c..')).toBe('/home');
    expect(sanitizeInternalPath('/\tevil.com')).toBe('/home');
    expect(sanitizeInternalPath('/studio\nheader')).toBe('/home');
    expect(sanitizeInternalPath('/studio\r\n')).toBe('/home');
    expect(sanitizeInternalPath('/studio%09tab')).toBe('/home');
    expect(sanitizeInternalPath('/studio%0anewline')).toBe('/home');
    expect(sanitizeInternalPath('/studio%0dcr')).toBe('/home');
    expect(sanitizeInternalPath('/studio\0null')).toBe('/home');
  });

  it('rejects auth-route redirect loops and empty inputs', () => {
    expect(sanitizeInternalPath('/auth')).toBe('/home');
    expect(sanitizeInternalPath('/auth?mode=signup')).toBe('/home');
    expect(sanitizeInternalPath('/reset-password')).toBe('/home');
    expect(sanitizeInternalPath('')).toBe('/home');
    expect(sanitizeInternalPath(null)).toBe('/home');
    expect(sanitizeInternalPath(undefined, '/studio')).toBe('/studio');
  });
});

describe('buildAppRedirectUrl', () => {
  it('carries sanitized next path without hardcoding a production domain', () => {
    const url = buildAppRedirectUrl('/auth', '/studio');
    expect(url).toContain('/auth?next=%2Fstudio');
    expect(url).not.toContain('inkcraft.app');

    const unsafe = buildAppRedirectUrl('/auth', 'https://evil.com');
    expect(unsafe).toContain('/auth?next=%2Fhome');
  });
});

describe('recovery URL helpers', () => {
  it('detects recovery route and type=recovery hash/query params', () => {
    expect(isRecoveryUrl({ pathname: '/reset-password', search: '', hash: '' })).toBe(true);
    expect(
      isRecoveryUrl({ pathname: '/', search: '', hash: '#access_token=abc&type=recovery' }),
    ).toBe(true);
    expect(isRecoveryUrl({ pathname: '/auth', search: '?type=recovery', hash: '' })).toBe(true);
    expect(isRecoveryUrl({ pathname: '/studio', search: '', hash: '' })).toBe(false);
  });

  it('extracts callback errors from hash or search', () => {
    expect(
      getAuthCallbackError({
        search: '',
        hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
      }),
    ).toEqual({
      code: 'otp_expired',
      description: 'Email link is invalid or has expired',
    });
    expect(getAuthCallbackError({ search: '', hash: '' })).toBeNull();
  });
});

describe('mapAuthErrorKey', () => {
  it('never leaks existing email errors on signup or forgot password', () => {
    expect(mapAuthErrorKey(new Error('User already registered'), 'signup')).toBe(
      'authErrorGeneric',
    );
    expect(mapAuthErrorKey(new Error('Email not found'), 'forgot')).toBe('authErrorGeneric');
  });

  it('maps common sign-in and reset errors clearly', () => {
    expect(mapAuthErrorKey(new Error('Invalid login credentials'), 'signin')).toBe(
      'authErrorInvalidCreds',
    );
    expect(mapAuthErrorKey(new Error('Email not confirmed'), 'signin')).toBe(
      'authErrorEmailNotConfirmed',
    );
    expect(mapAuthErrorKey(new Error('Token has expired'), 'reset')).toBe(
      'authErrorLinkExpired',
    );
    expect(mapAuthErrorKey(new Error('Captcha verification failed'), 'signin')).toBe(
      'authErrorCaptchaFailed',
    );
  });
});
