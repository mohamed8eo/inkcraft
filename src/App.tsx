import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { StudioContextMenu } from './components/StudioContextMenu';
import { hasAuthCallbackParams, isRecoveryUrl } from './lib/authHelpers';
import { COOKIE_CONSENT_CHANGE_EVENT, getCookieConsent } from './lib/cookieConsent';
import { LandingPage } from './pages/LandingPage';
import { useStudioStore } from './store/useStudioStore';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const StudioWorkspace = lazy(() => import('./pages/StudioWorkspace'));
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const LegalPage = lazy(() =>
  import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })),
);

const isSupabaseEnvPresent = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
);

function hasStoredSupabaseSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        return true;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="h-6 w-6 animate-spin text-[#1b2026]" />
  </div>
);

/**
 * Listens for Supabase auth state changes without pulling `@supabase/supabase-js`
 * into the landing page's initial bundle. Loads Supabase immediately on auth routes,
 * callback/recovery URLs, or when a stored Supabase session exists.
 */
function SupabaseAuthBridge({
  isPasswordRecovery,
  onRecoveryDetected,
  onAuthChecked,
}: {
  isPasswordRecovery: boolean;
  onRecoveryDetected: () => void;
  onAuthChecked: () => void;
}) {
  const navigate = useNavigate();
  const setUser = useStudioStore((s) => s.setUser);

  useEffect(() => {
    if (!isSupabaseEnvPresent) {
      onAuthChecked();
      return;
    }

    const loc = window.location;
    const needsAuthNow =
      isPasswordRecovery ||
      hasAuthCallbackParams(loc) ||
      loc.pathname === '/auth' ||
      loc.pathname === '/reset-password' ||
      loc.pathname === '/home' ||
      loc.pathname === '/profile' ||
      hasStoredSupabaseSession();

    if (!needsAuthNow) {
      onAuthChecked();
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    import('./lib/supabase')
      .then(({ supabase, mapSupabaseUser }) => {
        if (cancelled || !supabase) {
          onAuthChecked();
          return;
        }

        const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
          if (cancelled) return;
          if (event === 'PASSWORD_RECOVERY') {
            onRecoveryDetected();
            navigate('/reset-password', { replace: true });
          }
          const u = session?.user;
          if (u) {
            setUser(mapSupabaseUser(u));
          } else if (event === 'SIGNED_OUT') {
            setUser(null);
          }
          onAuthChecked();
        });
        unsubscribe = () => listener.subscription.unsubscribe();

        return supabase.auth.getSession().then(({ data }) => {
          if (cancelled) return;
          const u = data.session?.user;
          if (u) {
            setUser(mapSupabaseUser(u));
          }
          onAuthChecked();
        });
      })
      .catch(() => {
        if (!cancelled) onAuthChecked();
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [isPasswordRecovery, navigate, onAuthChecked, onRecoveryDetected, setUser]);

  return null;
}

export function App() {
  const hydrate = useStudioStore((s) => s.hydrate);
  const flushPersist = useStudioStore((s) => s.flushPersist);
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const user = useStudioStore((s) => s.user);
  const [authChecked, setAuthChecked] = useState(!isSupabaseEnvPresent);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() =>
    typeof window !== 'undefined' ? isRecoveryUrl(window.location) : false,
  );
  const [cookieChoice, setCookieChoice] = useState<'accepted' | 'denied' | null>(
    () => getCookieConsent()?.status ?? null,
  );

  useEffect(() => {
    const syncConsent = () => setCookieChoice(getCookieConsent()?.status ?? null);
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncConsent);
    return () => window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncConsent);
  }, []);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Flush any pending draft writes to IndexedDB before leaving the page (e.g. OAuth redirect)
  useEffect(() => {
    const handlePageHide = () => {
      void flushPersist();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [flushPersist]);

  useEffect(() => {
    document.documentElement.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = uiLanguage;
  }, [uiLanguage]);

  const landing = isPasswordRecovery ? (
    <Navigate to="/reset-password" replace />
  ) : user ? (
    <Navigate to="/home" replace />
  ) : (
    <LandingPage />
  );

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <SupabaseAuthBridge
          isPasswordRecovery={isPasswordRecovery}
          onRecoveryDetected={() => setIsPasswordRecovery(true)}
          onAuthChecked={() => setAuthChecked(true)}
        />
        <StudioContextMenu />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={landing} />
            <Route path="/ar" element={landing} />
            <Route path="/home" element={<HomePage authChecked={authChecked} />} />
            <Route path="/studio" element={<StudioWorkspace />} />
            <Route
              path="/auth"
              element={
                <AuthPage
                  authChecked={authChecked}
                  isPasswordRecovery={isPasswordRecovery}
                  onPasswordRecoveryComplete={() => setIsPasswordRecovery(false)}
                />
              }
            />
            <Route
              path="/reset-password"
              element={
                <AuthPage
                  initialMode="reset"
                  authChecked={authChecked}
                  isPasswordRecovery={true}
                  onPasswordRecoveryComplete={() => setIsPasswordRecovery(false)}
                />
              }
            />
            <Route path="/profile" element={<ProfilePage authChecked={authChecked} />} />
            <Route path="/privacy" element={<LegalPage kind="privacy" />} />
            <Route path="/terms" element={<LegalPage kind="terms" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <CookieConsentBanner />
        {cookieChoice === 'accepted' && <Analytics />}
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
