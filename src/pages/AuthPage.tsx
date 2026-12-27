import React, { useEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { t } from '../data/i18n';
import {
  buildAppRedirectUrl,
  consumeAuthNextPath,
  getAuthCallbackError,
  isRecoveryUrl,
  mapAuthErrorKey,
  peekAuthNextPath,
  sanitizeInternalPath,
  saveAuthNextPath,
  type AuthMode,
} from '../lib/authHelpers';
import {
  checkRateLimit,
  formatWaitTime,
  isTurnstileConfigured,
  verifyTurnstileToken,
} from '../lib/security';
import { useSeoMeta } from '../lib/seo';
import { isSupabaseConfigured, mapSupabaseUser, supabase } from '../lib/supabase';
import { useStudioStore } from '../store/useStudioStore';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_SECONDS = 60;

export interface AuthPageProps {
  initialMode?: AuthMode;
  authChecked?: boolean;
  isPasswordRecovery?: boolean;
  onPasswordRecoveryComplete?: () => void;
}

interface FieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode,
  authChecked = true,
  isPasswordRecovery = false,
  onPasswordRecoveryComplete,
}) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const setUser = useStudioStore((s) => s.setUser);
  const user = useStudioStore((s) => s.user);
  const flushPersist = useStudioStore((s) => s.flushPersist);

  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  // Compute sanitized return path (strict same-origin internal path only)
  const rawNext = params.get('next');
  const nextPath = rawNext
    ? sanitizeInternalPath(rawNext, '/home')
    : peekAuthNextPath('/home');

  const urlModeParam = params.get('mode');
  const callbackError = getAuthCallbackError(location);
  const detectedRecovery = isPasswordRecovery || isRecoveryUrl(location);

  const resolveInitialMode = (): AuthMode => {
    if (initialMode) return initialMode;
    if (detectedRecovery) return 'reset';
    if (urlModeParam === 'signup') return 'signup';
    if (urlModeParam === 'forgot') return 'forgot';
    if (urlModeParam === 'reset') return 'reset';
    return 'signin';
  };

  const [mode, setMode] = useState<AuthMode>(resolveInitialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [recoverySessionMissing, setRecoverySessionMissing] = useState(false);
  const [recoveryUpdated, setRecoveryUpdated] = useState(false);

  const submitLockRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement | null>(null);

  useSeoMeta({
    title: t(uiLanguage, mode === 'reset' ? 'resetSeoTitle' : 'authSeoTitle'),
    description: t(uiLanguage, mode === 'reset' ? 'resetSeoDesc' : 'authSeoDesc'),
    canonicalPath: mode === 'reset' ? '/reset-password' : '/auth',
    robots: 'noindex, nofollow',
  });

  // Sync mode when PASSWORD_RECOVERY fires or route changes to /reset-password
  useEffect(() => {
    if (isPasswordRecovery || initialMode === 'reset') {
      setMode('reset');
      setError(null);
      setInfo(null);
      setFieldErrors({});
    }
  }, [isPasswordRecovery, initialMode]);

  // Surface callback errors (e.g. expired recovery link opened in another browser)
  useEffect(() => {
    if (!callbackError) return;
    if (mode === 'reset' || detectedRecovery || callbackError.code === 'otp_expired') {
      setMode('reset');
      setRecoverySessionMissing(true);
    } else {
      setError(t(uiLanguage, 'authErrorLinkExpired'));
    }
  }, [callbackError?.code, callbackError?.description, detectedRecovery, mode, uiLanguage]);

  // In reset mode, verify that a valid recovery session actually exists once auth finishes checking
  useEffect(() => {
    if (mode !== 'reset' || !authChecked || recoveryUpdated) return;
    if (!isSupabaseConfigured || !supabase) {
      setRecoverySessionMissing(false);
      return;
    }
    if (callbackError) {
      setRecoverySessionMissing(true);
      return;
    }
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setRecoverySessionMissing(!data.session);
    });
    return () => {
      cancelled = true;
    };
  }, [mode, authChecked, callbackError, user, recoveryUpdated]);

  // Countdown timer for email confirmation resend cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const resetCaptcha = () => {
    setCaptchaToken('');
    setCaptchaReset((n) => n + 1);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfo(null);
    setFieldErrors({});
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextMode !== 'reset') {
      setRecoverySessionMissing(false);
    }
    if (location.pathname === '/auth') {
      const updated = new URLSearchParams(params);
      if (nextMode === 'signin') {
        updated.delete('mode');
      } else if (nextMode === 'signup' || nextMode === 'forgot') {
        updated.set('mode', nextMode);
      }
      setParams(updated, { replace: true });
    }
    resetCaptcha();
  };

  const rateLimitMessage = (seconds: number) =>
    `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(seconds, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`;

  const finishAuthNavigation = async () => {
    const destination = consumeAuthNextPath(nextPath);
    await flushPersist();
    navigate(destination, { replace: true });
  };

  const finishDemoSignIn = async (provider: 'email' | 'google' | 'github' | 'demo') => {
    const cleanEmail = email.trim() || 'student@example.com';
    setUser({
      id: `demo_${Date.now()}`,
      email: cleanEmail,
      name: cleanEmail.split('@')[0] || (uiLanguage === 'ar' ? 'طالب' : 'Student'),
      provider,
    });
    await finishAuthNavigation();
  };

  const verifyTurnstileOrThrow = async () => {
    if (!isTurnstileConfigured) return;
    if (!captchaToken) {
      throw new Error(t(uiLanguage, 'turnstileRequired'));
    }
    const verification = await verifyTurnstileToken(captchaToken, 'auth');
    if (!verification.ok) {
      if (verification.error === 'rate_limited' && verification.retryAfter) {
        throw new Error(rateLimitMessage(verification.retryAfter));
      }
      throw new Error(t(uiLanguage, 'turnstileFailed'));
    }
  };

  const validateEmailField = (value: string): string | undefined => {
    const clean = value.trim();
    if (!clean) return t(uiLanguage, 'authErrorEmailRequired');
    if (!EMAIL_RE.test(clean)) return t(uiLanguage, 'authErrorEmailInvalid');
    return undefined;
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || busy) return;

    setError(null);
    setInfo(null);

    const nextFieldErrors: FieldErrors = {};
    const emailErr = validateEmailField(email);
    if (emailErr) nextFieldErrors.email = emailErr;

    if (!password) {
      nextFieldErrors.password = t(uiLanguage, 'authErrorPasswordRequired');
    } else if (mode === 'signup' && password.length < 6) {
      nextFieldErrors.password = t(uiLanguage, 'authErrorPasswordMin');
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.email) {
        emailInputRef.current?.focus();
      } else if (nextFieldErrors.password) {
        passwordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});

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
      await finishDemoSignIn('demo');
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    const tokenForRequest = captchaToken;
    const cleanEmail = email.trim();
    const emailRedirectTo = buildAppRedirectUrl('/auth', nextPath);

    try {
      await verifyTurnstileOrThrow();

      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo,
            ...(tokenForRequest ? { captchaToken: tokenForRequest } : {}),
          },
        });
        if (err) throw err;

        // If a session was immediately issued (email confirmation disabled)
        if (data.session && data.user) {
          setUser(mapSupabaseUser(data.user));
          await finishAuthNavigation();
          return;
        }

        // Confirmation required OR obfuscated existing account (never reveal status)
        setPendingEmail(cleanEmail);
        setPassword('');
        setMode('check-email');
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
          options: tokenForRequest ? { captchaToken: tokenForRequest } : undefined,
        });
        if (err) throw err;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
          await finishAuthNavigation();
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error &&
        (err.message === t(uiLanguage, 'turnstileRequired') ||
          err.message === t(uiLanguage, 'turnstileFailed') ||
          err.message.startsWith(t(uiLanguage, 'rateLimitedTitle')))
          ? err.message
          : t(uiLanguage, mapAuthErrorKey(err, mode === 'signup' ? 'signup' : 'signin'));
      setError(msg);
    } finally {
      // Always consume and reset Turnstile after each use
      resetCaptcha();
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || busy) return;

    setError(null);
    setInfo(null);

    const emailErr = validateEmailField(email);
    if (emailErr) {
      setFieldErrors({ email: emailErr });
      emailInputRef.current?.focus();
      return;
    }
    setFieldErrors({});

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
      setInfo(t(uiLanguage, 'authForgotSuccess'));
      resetCaptcha();
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    const tokenForRequest = captchaToken;
    const cleanEmail = email.trim();
    const redirectTo = buildAppRedirectUrl('/reset-password', nextPath);

    try {
      await verifyTurnstileOrThrow();
      const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
        ...(tokenForRequest ? { captchaToken: tokenForRequest } : {}),
      });
      if (err) {
        const key = mapAuthErrorKey(err, 'forgot');
        if (key === 'authErrorRateLimited' || key === 'authErrorCaptchaFailed') {
          throw err;
        }
      }
      // Always show non-enumerating success message
      setInfo(t(uiLanguage, 'authForgotSuccess'));
    } catch (err) {
      const msg =
        err instanceof Error &&
        (err.message === t(uiLanguage, 'turnstileRequired') ||
          err.message === t(uiLanguage, 'turnstileFailed') ||
          err.message.startsWith(t(uiLanguage, 'rateLimitedTitle')))
          ? err.message
          : t(uiLanguage, mapAuthErrorKey(err, 'forgot'));
      setError(msg);
    } finally {
      resetCaptcha();
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (submitLockRef.current || busy || resendCooldown > 0) return;

    setError(null);
    setInfo(null);

    const targetEmail = (pendingEmail || email).trim();
    if (!targetEmail) {
      switchMode('signup');
      return;
    }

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
      setInfo(t(uiLanguage, 'authResentSuccess'));
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      resetCaptcha();
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    const tokenForRequest = captchaToken;
    const emailRedirectTo = buildAppRedirectUrl('/auth', nextPath);

    try {
      await verifyTurnstileOrThrow();
      const { error: err } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo,
          ...(tokenForRequest ? { captchaToken: tokenForRequest } : {}),
        },
      });
      if (err) {
        const key = mapAuthErrorKey(err, 'resend');
        if (key === 'authErrorRateLimited' || key === 'authErrorCaptchaFailed') {
          throw err;
        }
      }
      setInfo(t(uiLanguage, 'authResentSuccess'));
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      const msg =
        err instanceof Error &&
        (err.message === t(uiLanguage, 'turnstileRequired') ||
          err.message === t(uiLanguage, 'turnstileFailed') ||
          err.message.startsWith(t(uiLanguage, 'rateLimitedTitle')))
          ? err.message
          : t(uiLanguage, mapAuthErrorKey(err, 'resend'));
      setError(msg);
    } finally {
      resetCaptcha();
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || busy) return;

    setError(null);
    setInfo(null);

    const nextFieldErrors: FieldErrors = {};
    if (!password) {
      nextFieldErrors.password = t(uiLanguage, 'authErrorPasswordRequired');
    } else if (password.length < 6) {
      nextFieldErrors.password = t(uiLanguage, 'authErrorPasswordMin');
    }
    if (confirmPassword !== password) {
      nextFieldErrors.confirmPassword = t(uiLanguage, 'authErrorPasswordMismatch');
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.password) {
        passwordInputRef.current?.focus();
      } else if (nextFieldErrors.confirmPassword) {
        confirmPasswordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});

    if (!isSupabaseConfigured || !supabase) {
      setRecoveryUpdated(true);
      setInfo(t(uiLanguage, 'authResetSuccess'));
      onPasswordRecoveryComplete?.();
      window.setTimeout(() => navigate(nextPath, { replace: true }), 900);
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setRecoveryUpdated(true);
      setInfo(t(uiLanguage, 'authResetSuccess'));
      setPassword('');
      setConfirmPassword('');
      onPasswordRecoveryComplete?.();
      window.setTimeout(() => {
        void finishAuthNavigation();
      }, 900);
    } catch (err) {
      const key = mapAuthErrorKey(err, 'reset');
      if (key === 'authErrorLinkExpired') {
        setRecoverySessionMissing(true);
      } else {
        setError(t(uiLanguage, key));
      }
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    if (submitLockRef.current || busy) return;
    setError(null);

    const rate = checkRateLimit('auth');
    if (!rate.allowed) {
      setError(rateLimitMessage(rate.retryAfterSeconds));
      return;
    }

    // Flush any pending draft writes to IndexedDB before leaving for OAuth
    await flushPersist();
    saveAuthNextPath(nextPath);

    if (!isSupabaseConfigured || !supabase) {
      await finishDemoSignIn(provider);
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: buildAppRedirectUrl('/auth', nextPath),
        },
      });
      if (err) throw err;
    } catch (err) {
      const providerName = provider === 'google' ? 'Google' : 'GitHub';
      setError(
        err instanceof Error
          ? err.message
          : `${t(uiLanguage, 'authOAuthFailed')} ${providerName}.`,
      );
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  // Never redirect a password-recovery session away before the new password is set
  const stayForRecovery =
    isPasswordRecovery || mode === 'reset' || detectedRecovery || recoveryUpdated;

  if (user && !stayForRecovery) {
    return <Navigate to={consumeAuthNextPath(nextPath)} replace />;
  }

  const headingText =
    mode === 'signup'
      ? t(uiLanguage, 'authSignUpTitle')
      : mode === 'forgot'
        ? t(uiLanguage, 'authForgotTitle')
        : mode === 'check-email'
          ? t(uiLanguage, 'authCheckEmailTitle')
          : mode === 'reset'
            ? t(uiLanguage, 'authResetTitle')
            : t(uiLanguage, 'authSignInTitle');

  const subtitleText =
    mode === 'signup'
      ? t(uiLanguage, 'authSignUpSubtitle')
      : mode === 'forgot'
        ? t(uiLanguage, 'authForgotSubtitle')
        : mode === 'reset'
          ? t(uiLanguage, 'authResetSubtitle')
          : mode === 'signin'
            ? t(uiLanguage, 'authSignInSubtitle')
            : '';

  const showPasswordToggle = (
    visible: boolean,
    toggle: () => void,
    inputId: string,
  ) => (
    <button
      type="button"
      onClick={toggle}
      aria-label={
        visible ? t(uiLanguage, 'authHidePassword') : t(uiLanguage, 'authShowPassword')
      }
      aria-pressed={visible}
      aria-controls={inputId}
      className="absolute inset-y-0 end-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-[#5c636d] hover:bg-[#ebe7dc] hover:text-[#1b2026] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2347a8] cursor-pointer"
    >
      {visible ? (
        <EyeOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Eye className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );

  const renderFeedback = () => (
    <>
      {error && (
        <p
          role="alert"
          aria-live="polite"
          dir="auto"
          className="rounded-lg border border-[#8e222e]/40 bg-[#fde8e8] px-3 py-2 text-xs font-medium text-[#8e222e] break-words"
        >
          {error}
        </p>
      )}
      {info && (
        <p
          role="status"
          aria-live="polite"
          dir="auto"
          className="rounded-lg border border-[#245c43]/40 bg-[#e6f4ec] px-3 py-2 text-xs font-medium text-[#245c43] break-words"
        >
          {info}
        </p>
      )}
    </>
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-6 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={nextPath}
            className="inline-flex items-center gap-1.5 rounded-lg py-1 text-sm font-bold text-[#1b2026] hover:text-[#2347a8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>
              {nextPath === '/' || nextPath === '/home'
                ? t(uiLanguage, 'backToHome')
                : t(uiLanguage, 'backToStudio')}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
            className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
            aria-label={t(uiLanguage, 'switchLang')}
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
          </button>
        </div>

        <div className="studio-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            <BrandMark className="h-12 w-12" />
            <h1 className="text-2xl font-extrabold text-[#1b2026] text-balance">
              {headingText}
            </h1>
            {subtitleText && (
              <p className="max-w-sm text-xs leading-relaxed text-[#5c636d]">
                {subtitleText}
              </p>
            )}
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-xl border border-[#1e242b]/30 bg-[#fcf5d3] px-3 py-2 text-[11px] leading-snug text-[#1b2026]">
              <strong>{t(uiLanguage, 'authPreviewModeLabel')}</strong>{' '}
              {t(uiLanguage, 'authPreviewModeBody1')}{' '}
              <code dir="ltr">VITE_SUPABASE_URL</code>{' '}
              {t(uiLanguage, 'authPreviewModeBody2')}{' '}
              <code dir="ltr">VITE_SUPABASE_ANON_KEY</code>{' '}
              {t(uiLanguage, 'authPreviewModeBody3')}
            </div>
          )}

          {/* SIGN IN & SIGN UP */}
          {(mode === 'signin' || mode === 'signup') && (
            <>
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleOAuth('google')}
                  className="studio-btn flex h-11 items-center justify-center gap-2 bg-white px-3 text-xs sm:text-sm font-bold text-[#1b2026]"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
                    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24Z" />
                    <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1Z" />
                    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9Z" />
                  </svg>
                  <span translate="no">Google</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleOAuth('github')}
                  className="studio-btn flex h-11 items-center justify-center gap-2 bg-[#1e242b] px-3 text-xs sm:text-sm font-bold text-white"
                >
                  <Github className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span translate="no">GitHub</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold uppercase text-[#5c636d]">
                <span className="h-px flex-1 bg-[#1e242b]/20" />
                <span>{t(uiLanguage, 'authOrEmail')}</span>
                <span className="h-px flex-1 bg-[#1e242b]/20" />
              </div>

              <form onSubmit={handleEmailAuth} noValidate className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-bold text-[#1b2026]"
                  >
                    {t(uiLanguage, 'authEmailLabel')}
                  </label>
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    spellCheck={false}
                    dir="ltr"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                    placeholder={t(uiLanguage, 'authEmailPlaceholder')}
                    className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2.5 text-sm text-[#1b2026] text-start placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                  />
                  {fieldErrors.email && (
                    <p
                      id="auth-email-error"
                      role="alert"
                      className="text-[11px] font-semibold text-[#8e222e]"
                    >
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-bold text-[#1b2026]"
                    >
                      {t(uiLanguage, 'authPasswordLabel')}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="rounded text-[11px] font-bold text-[#2347a8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8] cursor-pointer"
                      >
                        {t(uiLanguage, 'authForgotLink')}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        mode === 'signin' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={
                        fieldErrors.password ? 'auth-password-error' : undefined
                      }
                      placeholder={t(uiLanguage, 'authPasswordPlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-white ps-3 pe-11 py-2.5 text-sm text-[#1b2026] placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                    />
                    {showPasswordToggle(
                      showPassword,
                      () => setShowPassword((v) => !v),
                      'auth-password',
                    )}
                  </div>
                  {fieldErrors.password && (
                    <p
                      id="auth-password-error"
                      role="alert"
                      className="text-[11px] font-semibold text-[#8e222e]"
                    >
                      {fieldErrors.password}
                    </p>
                  )}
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

                {renderFeedback()}

                <button
                  type="submit"
                  disabled={busy}
                  className="studio-btn flex h-11 w-full items-center justify-center gap-2 bg-[#245c43] text-sm font-extrabold text-white hover:bg-[#1d4d37]"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {busy
                      ? mode === 'signin'
                        ? t(uiLanguage, 'authSubmittingSignIn')
                        : t(uiLanguage, 'authSubmittingSignUp')
                      : mode === 'signin'
                        ? t(uiLanguage, 'authSubmitSignIn')
                        : t(uiLanguage, 'authSubmitSignUp')}
                  </span>
                </button>

                {mode === 'signup' && (
                  <p className="text-center text-[11px] leading-relaxed text-[#5c636d]">
                    {t(uiLanguage, 'authAgreePrefix')}{' '}
                    <Link
                      to="/terms"
                      className="font-bold text-[#2347a8] hover:underline"
                    >
                      {t(uiLanguage, 'authTermsLink')}
                    </Link>{' '}
                    {t(uiLanguage, 'authAgreeAnd')}{' '}
                    <Link
                      to="/privacy"
                      className="font-bold text-[#2347a8] hover:underline"
                    >
                      {t(uiLanguage, 'authPrivacyLink')}
                    </Link>
                    .
                  </p>
                )}
              </form>

              <div className="flex items-center justify-center pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                  className="rounded font-bold text-[#2347a8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8] cursor-pointer"
                >
                  {mode === 'signin'
                    ? t(uiLanguage, 'authNeedAccount')
                    : t(uiLanguage, 'authHaveAccount')}
                </button>
              </div>
            </>
          )}

          {/* FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} noValidate className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-bold text-[#1b2026]"
                >
                  {t(uiLanguage, 'authEmailLabel')}
                </label>
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  spellCheck={false}
                  dir="ltr"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                  placeholder={t(uiLanguage, 'authEmailPlaceholder')}
                  className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2.5 text-sm text-[#1b2026] text-start placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                />
                {fieldErrors.email && (
                  <p
                    id="auth-email-error"
                    role="alert"
                    className="text-[11px] font-semibold text-[#8e222e]"
                  >
                    {fieldErrors.email}
                  </p>
                )}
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

              {renderFeedback()}

              <button
                type="submit"
                disabled={busy}
                className="studio-btn flex h-11 w-full items-center justify-center gap-2 bg-[#245c43] text-sm font-extrabold text-white hover:bg-[#1d4d37]"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {busy
                    ? t(uiLanguage, 'authForgotSubmitting')
                    : t(uiLanguage, 'authForgotSubmit')}
                </span>
              </button>

              <div className="flex items-center justify-center pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="rounded font-bold text-[#2347a8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8] cursor-pointer"
                >
                  {t(uiLanguage, 'authBackToSignIn')}
                </button>
              </div>
            </form>
          )}

          {/* CHECK YOUR EMAIL (AFTER SIGN UP) */}
          {mode === 'check-email' && (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-[#245c43]/30 bg-[#e6f4ec] p-4 text-center">
                <CheckCircle2 className="h-8 w-8 text-[#245c43]" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-[#1b2026]">
                  {t(uiLanguage, 'authCheckEmailBody')}{' '}
                  <strong dir="ltr" className="break-all">
                    {pendingEmail || email}
                  </strong>
                  , {t(uiLanguage, 'authCheckEmailBodySuffix')}
                </p>
                <p className="text-[11px] text-[#454b54]">
                  {t(uiLanguage, 'authCheckEmailSpamHint')}
                </p>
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

              {renderFeedback()}

              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={() => void handleResendConfirmation()}
                className="studio-btn flex h-11 w-full items-center justify-center gap-2 bg-white text-sm font-bold text-[#1b2026]"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="tabular-nums">
                  {busy
                    ? t(uiLanguage, 'authResending')
                    : resendCooldown > 0
                      ? `${t(uiLanguage, 'authResendCooldown')} ${resendCooldown}s`
                      : t(uiLanguage, 'authResendButton')}
                </span>
              </button>

              <div className="flex items-center justify-center pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="rounded font-bold text-[#2347a8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8] cursor-pointer"
                >
                  {t(uiLanguage, 'authBackToSignIn')}
                </button>
              </div>
            </div>
          )}

          {/* SET NEW PASSWORD (RECOVERY) */}
          {mode === 'reset' && (
            recoverySessionMissing ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="space-y-1.5 rounded-xl border border-[#8e222e]/40 bg-[#fde8e8] p-4 text-center"
                >
                  <p className="text-sm font-extrabold text-[#8e222e]">
                    {t(uiLanguage, 'authResetExpiredTitle')}
                  </p>
                  <p className="text-xs leading-relaxed text-[#1b2026]">
                    {t(uiLanguage, 'authResetExpiredBody')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="studio-btn flex h-11 w-full items-center justify-center gap-2 bg-[#245c43] text-sm font-extrabold text-white hover:bg-[#1d4d37]"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>{t(uiLanguage, 'authSendNewLink')}</span>
                </button>

                <div className="flex items-center justify-center pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="rounded font-bold text-[#2347a8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8] cursor-pointer"
                  >
                    {t(uiLanguage, 'authBackToSignIn')}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} noValidate className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-bold text-[#1b2026]"
                  >
                    {t(uiLanguage, 'authNewPasswordLabel')}
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={
                        fieldErrors.password ? 'auth-password-error' : undefined
                      }
                      placeholder={t(uiLanguage, 'authPasswordPlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-white ps-3 pe-11 py-2.5 text-sm text-[#1b2026] placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                    />
                    {showPasswordToggle(
                      showPassword,
                      () => setShowPassword((v) => !v),
                      'auth-password',
                    )}
                  </div>
                  {fieldErrors.password && (
                    <p
                      id="auth-password-error"
                      role="alert"
                      className="text-[11px] font-semibold text-[#8e222e]"
                    >
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-bold text-[#1b2026]"
                  >
                    {t(uiLanguage, 'authConfirmPasswordLabel')}
                  </label>
                  <div className="relative">
                    <input
                      ref={confirmPasswordInputRef}
                      id="auth-confirm-password"
                      name="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            confirmPassword: undefined,
                          }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={
                        fieldErrors.confirmPassword
                          ? 'auth-confirm-password-error'
                          : undefined
                      }
                      placeholder={t(uiLanguage, 'authPasswordPlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-white ps-3 pe-11 py-2.5 text-sm text-[#1b2026] placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                    />
                    {showPasswordToggle(
                      showConfirmPassword,
                      () => setShowConfirmPassword((v) => !v),
                      'auth-confirm-password',
                    )}
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p
                      id="auth-confirm-password-error"
                      role="alert"
                      className="text-[11px] font-semibold text-[#8e222e]"
                    >
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                {renderFeedback()}

                <button
                  type="submit"
                  disabled={busy || recoveryUpdated}
                  className="studio-btn flex h-11 w-full items-center justify-center gap-2 bg-[#245c43] text-sm font-extrabold text-white hover:bg-[#1d4d37]"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {busy
                      ? t(uiLanguage, 'authResetSubmitting')
                      : t(uiLanguage, 'authResetSubmit')}
                  </span>
                </button>
              </form>
            )
          )}
        </div>
      </div>
    </div>
  );
};
