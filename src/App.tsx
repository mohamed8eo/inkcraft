import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { StudioContextMenu } from './components/StudioContextMenu';
import { COOKIE_CONSENT_CHANGE_EVENT, getCookieConsent } from './lib/cookieConsent';
import { mapSupabaseUser, supabase } from './lib/supabase';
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

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="h-6 w-6 animate-spin text-[#1b2026]" />
  </div>
);

export function App() {
  const hydrate = useStudioStore((s) => s.hydrate);
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const user = useStudioStore((s) => s.user);
  const setUser = useStudioStore((s) => s.setUser);
  const [authChecked, setAuthChecked] = useState(!supabase);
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

  useEffect(() => {
    document.documentElement.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = uiLanguage;
  }, [uiLanguage]);

  // Keep Supabase auth session synced when configured
  useEffect(() => {
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    supabase.auth
      .getSession()
      .then(({ data }) => {
        const u = data.session?.user;
        if (u) {
          setUser(mapSupabaseUser(u));
        }
      })
      .finally(() => {
        setAuthChecked(true);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user;
      if (u) {
        setUser(mapSupabaseUser(u));
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
      }
      setAuthChecked(true);
    });
    return () => listener.subscription.unsubscribe();
  }, [setUser]);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <StudioContextMenu />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route
              path="/"
              element={user ? <Navigate to="/home" replace /> : <LandingPage />}
            />
            <Route path="/home" element={<HomePage authChecked={authChecked} />} />
            <Route path="/studio" element={<StudioWorkspace />} />
            <Route path="/auth" element={<AuthPage />} />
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
