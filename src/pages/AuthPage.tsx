import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Github, Globe, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { t } from '../data/i18n';
import { TurnstileWidget } from '../components/TurnstileWidget';
import {
  checkRateLimit,
  formatWaitTime,
  isTurnstileConfigured,
  verifyTurnstileToken,
} from '../lib/security';
import { isSupabaseConfigured, mapSupabaseUser, supabase } from '../lib/supabase';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';

export const AuthPage: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);

  useSeoMeta({
    title: t(uiLanguage, 'authSeoTitle'),
    description: t(uiLanguage, 'authSeoDesc'),
    canonicalPath: '/auth',
  });

  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get('next') || '/home';
  const postSignInPath = '/home';

  const setUser = useStudioStore((s) => s.setUser);
  const user = useStudioStore((s) => s.user);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);

  const resetCaptcha = () => {
    setCaptchaToken('');
    setCaptchaReset((n) => n + 1);
  };

  const rateLimitMessage = (seconds: number) =>
    `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(seconds, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`;

  const finishDemoSignIn = (provider: 'email' | 'google' | 'github' | 'demo') => {
    const cleanEmail = email.trim() || 'student@inkcraft.app';
    setUser({
      id: `demo_${Date.now()}`,
      email: cleanEmail,
      name: cleanEmail.split('@')[0] || (uiLanguage === 'ar' ? 'طالب' : 'Student'),
      provider,
    });
    navigate(postSignInPath);
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const rate = checkRateLimit('auth');
    if (!rate.allowed) {
      setError(rateLimitMessage(rate.retryAfterSeconds));
      return;
    }

    if (isTurnstileConfigured && !captchaToken) {
      setError(t(uiLanguage, 'turnstileRequired'));
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      finishDemoSignIn('demo');
      return;
    }
    setBusy(true);
    try {
      if (isTurnstileConfigured) {
        const verification = await verifyTurnstileToken(captchaToken, 'auth');
        if (!verification.ok) {
          if (verification.error === 'rate_limited' && verification.retryAfter) {
            throw new Error(rateLimitMessage(verification.retryAfter));
          }
          throw new Error(t(uiLanguage, 'turnstileFailed'));
        }
      }

      if (mode === 'signup') {
        const { error: err } = await supabase.auth.signUp({
          email,
          password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (err) throw err;
        setInfo(t(uiLanguage, 'authCheckEmail'));
        resetCaptcha();
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (err) throw err;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
          navigate(postSignInPath);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t(uiLanguage, 'authFailed'));
      resetCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);

    const rate = checkRateLimit('auth');
    if (!rate.allowed) {
      setError(rateLimitMessage(rate.retryAfterSeconds));
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      finishDemoSignIn('demo');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}${postSignInPath}`,
        },
      });
      if (err) throw err;
    } catch (err) {
      const providerName = provider === 'google' ? 'Google' : 'GitHub';
      setError(err instanceof Error ? err.message : `${t(uiLanguage, 'authOAuthFailed')} ${providerName}.`);
      setBusy(false);
    }
  };

  if (user) {
    return <Navigate to="/profile" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={nextPath}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b2026] hover:text-[#2347a8]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>
              {nextPath === '/' || nextPath === '/home'
                ? t(uiLanguage, 'backToHome')
                : t(uiLanguage, 'backToStudio')}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
            className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1 text-xs font-bold text-[#1b2026]"
            title={t(uiLanguage, 'switchLang')}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
          </button>
        </div>

        <div className="studio-card p-6 space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            <BrandMark className="h-12 w-12" />
            <h1 className="text-2xl font-extrabold text-[#1b2026]">
              {mode === 'signin'
                ? t(uiLanguage, 'authSignInTitle')
                : t(uiLanguage, 'authSignUpTitle')}
            </h1>
            <p className="text-xs text-[#5c636d]">{t(uiLanguage, 'authSubtitle')}</p>
          </div>

          <>
              {!isSupabaseConfigured && (
                <div className="rounded-xl border border-[#1e242b]/30 bg-[#fcf5d3] px-3 py-2 text-[11px] leading-snug text-[#1b2026]">
                  <strong>{t(uiLanguage, 'authPreviewModeLabel')}</strong>{' '}
                  {t(uiLanguage, 'authPreviewModeBody1')}{' '}
                  <code dir="ltr">VITE_SUPABASE_URL</code> {t(uiLanguage, 'authPreviewModeBody2')}{' '}
                  <code dir="ltr">VITE_SUPABASE_ANON_KEY</code>{' '}
                  {t(uiLanguage, 'authPreviewModeBody3')}
                </div>
              )}

              {/* OAuth Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleOAuth('google')}
                  className="studio-btn flex items-center justify-center gap-2 bg-white py-2.5 text-xs sm:text-sm font-bold text-[#1b2026]"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
                    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24Z" />
                    <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1Z" />
                    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9Z" />
                  </svg>
                  <span>Google</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleOAuth('github')}
                  className="studio-btn flex items-center justify-center gap-2 bg-[#1e242b] py-2.5 text-xs sm:text-sm font-bold text-white"
                >
                  <Github className="h-4 w-4 shrink-0" />
                  <span>GitHub</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold uppercase text-[#5c636d]">
                <span className="h-px flex-1 bg-[#1e242b]/20" />
                <span>{t(uiLanguage, 'authOrEmail')}</span>
                <span className="h-px flex-1 bg-[#1e242b]/20" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'authEmailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t(uiLanguage, 'authEmailPlaceholder')}
                    className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2 text-sm text-start outline-none focus:ring-2 focus:ring-[#ecd66d]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'authPasswordLabel')}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t(uiLanguage, 'authPasswordPlaceholder')}
                    className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#ecd66d]"
                  />
                </div>

                <TurnstileWidget
                  action="auth"
                  resetSignal={captchaReset}
                  onVerify={(token) => {
                    setCaptchaToken(token);
                    setError(null);
                  }}
                  onExpire={() => setCaptchaToken('')}
                  onError={() => setCaptchaToken('')}
                />

                {error && (
                  <p className="rounded-lg border border-[#8e222e]/40 bg-[#fde8e8] px-3 py-2 text-xs font-medium text-[#8e222e]">
                    {error}
                  </p>
                )}
                {info && (
                  <p className="rounded-lg border border-[#245c43]/40 bg-[#e6f4ec] px-3 py-2 text-xs font-medium text-[#245c43]">
                    {info}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="studio-btn flex w-full items-center justify-center gap-2 bg-[#245c43] py-2.5 text-sm font-extrabold text-white hover:bg-[#1d4d37]"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>
                    {mode === 'signin'
                      ? t(uiLanguage, 'authSubmitSignIn')
                      : t(uiLanguage, 'authSubmitSignUp')}
                  </span>
                </button>
              </form>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'signin' ? 'signup' : 'signin');
                    setError(null);
                    setInfo(null);
                  }}
                  className="font-bold text-[#2347a8] hover:underline cursor-pointer"
                >
                  {mode === 'signin'
                    ? t(uiLanguage, 'authNeedAccount')
                    : t(uiLanguage, 'authHaveAccount')}
                </button>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#245c43]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t(uiLanguage, 'authNoCard')}</span>
                </span>
              </div>
          </>
        </div>
      </div>
    </div>
  );
};
