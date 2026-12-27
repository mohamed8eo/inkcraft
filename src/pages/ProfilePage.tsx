import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Feather,
  FileCheck2,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { CursorDeskGlow, InteractiveCard } from '../components/MotionPrimitives';
import { UserAvatar } from '../components/UserAvatar';
import { t } from '../data/i18n';
import { countWordsAndChars } from '../engine/prng';
import { useSeoMeta } from '../lib/seo';
import { isSupabaseConfigured, mapSupabaseUser, supabase } from '../lib/supabase';
import { useStudioStore } from '../store/useStudioStore';
import type { HandwritingFace, Manuscript, UILanguage } from '../types/studio';

function formatRelativeTime(ts: number, lang: UILanguage): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return t(lang, 'homeJustNow');
  if (diffMin < 60) return `${diffMin}${t(lang, 'homeMinAgo')}`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}${t(lang, 'homeHourAgo')}`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}${t(lang, 'homeDayAgo')}`;
}

function getPaperSwatch(manuscript: Manuscript): string {
  if (manuscript.paper.category === 'mockup') return '#e8e0cf';
  if (manuscript.paper.paperTint) return manuscript.paper.paperTint;
  switch (manuscript.paper.flatKind) {
    case 'ruled':
    case 'cornell':
      return '#f9f6ee';
    case 'grid':
      return '#f3f6f4';
    case 'dotted':
      return '#f7f5f0';
    default:
      return '#ffffff';
  }
}

function getPasswordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  else if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  return Math.min(3, Math.max(1, score)) as 1 | 2 | 3;
}

/** Resizes an uploaded image into a compact 256×256 JPEG data URL for fast storage. */
function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas_failed'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        const dx = (size - w) / 2;
        const dy = (size - h) / 2;
        ctx.drawImage(img, dx, dy, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const ProfilePage: React.FC<{ authChecked?: boolean }> = ({ authChecked = true }) => {
  const navigate = useNavigate();
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);
  const setUser = useStudioStore((s) => s.setUser);
  const manuscripts = useStudioStore((s) => s.manuscripts);
  const customFaces = useStudioStore((s) => s.customFaces);
  const customLooks = useStudioStore((s) => s.customLooks);
  const favoriteFaceIds = useStudioStore((s) => s.favoriteFaceIds);
  const selectManuscript = useStudioStore((s) => s.selectManuscript);
  const getAllFaces = useStudioStore((s) => s.getAllFaces);

  useSeoMeta({
    title: t(uiLanguage, 'profileSeoTitle'),
    description: t(uiLanguage, 'profileSeoDesc'),
    canonicalPath: '/profile',
  });

  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Profile form state
  const [name, setName] = useState(user?.name ?? '');
  const [avatarDraft, setAvatarDraft] = useState<string | undefined>(user?.avatarUrl);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Security form state
  const [securityTab, setSecurityTab] = useState<'email' | 'password'>('email');
  const [newEmail, setNewEmail] = useState(user?.email ?? '');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setAvatarDraft(user.avatarUrl);
      setNewEmail(user.email);
    }
  }, [user]);

  const allFaces = useMemo(() => getAllFaces(), [getAllFaces]);
  const faceMap = useMemo(() => {
    const map = new Map<string, HandwritingFace>();
    for (const f of allFaces) map.set(f.id, f);
    return map;
  }, [allFaces]);

  const stats = useMemo(() => {
    let pdfs = 0;
    let exported = 0;
    let words = 0;
    for (const m of manuscripts) {
      if (m.sourceType === 'pdf') pdfs += 1;
      if (m.lastExportedAt) exported += 1;
      words += countWordsAndChars(m.content).words;
    }
    return {
      total: manuscripts.length,
      pdfs,
      exported,
      words,
      customAssets: customFaces.length + customLooks.length + favoriteFaceIds.length,
    };
  }, [manuscripts, customFaces.length, customLooks.length, favoriteFaceIds.length]);

  const recentManuscripts = useMemo(
    () => [...manuscripts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3),
    [manuscripts]
  );

  if (!user) {
    if (!authChecked) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1b2026]" />
        </div>
      );
    }
    return <Navigate to="/auth" replace />;
  }

  const providerLabel =
    user.provider === 'google'
      ? t(uiLanguage, 'profileProviderGoogle')
      : user.provider === 'github'
        ? t(uiLanguage, 'profileProviderGithub')
        : user.provider === 'demo'
          ? t(uiLanguage, 'profileProviderDemo')
          : t(uiLanguage, 'profileProviderEmail');

  const isOAuth = user.provider === 'google' || user.provider === 'github';
  const pwStrength = getPasswordStrength(newPassword);

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileMsg(null);
    if (!file.type.startsWith('image/')) {
      setProfileMsg({ kind: 'err', text: t(uiLanguage, 'profileAvatarError') });
      return;
    }
    try {
      const dataUrl = await resizeAvatarFile(file);
      setAvatarDraft(dataUrl);
    } catch {
      setProfileMsg({ kind: 'err', text: t(uiLanguage, 'profileAvatarError') });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setProfileMsg({ kind: 'err', text: t(uiLanguage, 'profileNameEmpty') });
      return;
    }
    setProfileBusy(true);
    try {
      if (isSupabaseConfigured && supabase && user.provider !== 'demo') {
        const { data, error } = await supabase.auth.updateUser({
          data: {
            full_name: trimmed,
            avatar_url: avatarDraft ?? null,
          },
        });
        if (error) throw error;
        if (data.user) {
          setUser({
            ...mapSupabaseUser(data.user),
            name: trimmed,
            avatarUrl: avatarDraft,
          });
        }
      } else {
        setUser({ ...user, name: trimmed, avatarUrl: avatarDraft });
      }
      setProfileMsg({ kind: 'ok', text: t(uiLanguage, 'profileSavedSuccess') });
    } catch (err) {
      setProfileMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : t(uiLanguage, 'profileUpdateFailed'),
      });
    } finally {
      setProfileBusy(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailMsg(null);
    const trimmed = newEmail.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === user.email.toLowerCase()) {
      setEmailMsg({ kind: 'err', text: t(uiLanguage, 'profileEmailSame') });
      return;
    }
    setEmailBusy(true);
    try {
      if (isSupabaseConfigured && supabase && user.provider !== 'demo') {
        const { error } = await supabase.auth.updateUser({ email: trimmed });
        if (error) throw error;
        setEmailMsg({ kind: 'ok', text: t(uiLanguage, 'profileEmailUpdated') });
      } else {
        setUser({ ...user, email: trimmed });
        setEmailMsg({ kind: 'ok', text: t(uiLanguage, 'profileSavedSuccess') });
      }
    } catch (err) {
      setEmailMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : t(uiLanguage, 'profileUpdateFailed'),
      });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 6) {
      setPwMsg({ kind: 'err', text: t(uiLanguage, 'profilePasswordShort') });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ kind: 'err', text: t(uiLanguage, 'profilePasswordMismatch') });
      return;
    }
    setPwBusy(true);
    try {
      if (isSupabaseConfigured && supabase && user.provider !== 'demo') {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ kind: 'ok', text: t(uiLanguage, 'profilePasswordUpdated') });
    } catch (err) {
      setPwMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : t(uiLanguage, 'profileUpdateFailed'),
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut().catch(() => {});
    setUser(null);
    navigate('/');
  };

  const openManuscript = (id: string) => {
    selectManuscript(id);
    navigate('/studio');
  };

  return (
    <div className="relative min-h-screen flex flex-col">
      <CursorDeskGlow />

      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3">
            <Link to="/home" className="flex items-center gap-2 group">
              <BrandMark className="h-9 w-9 transition-transform group-hover:-translate-y-0.5" />
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#1b2026]">
                {t(uiLanguage, 'brand')}
              </span>
            </Link>
            <span className="hidden sm:inline-block h-5 w-px bg-[#1e242b]/20" />
            <Link
              to="/home"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[#5c636d] hover:text-[#1b2026]"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{t(uiLanguage, 'backToHome')}</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
              className="studio-btn flex items-center gap-1.5 bg-white px-2.5 py-2 text-xs font-bold text-[#1b2026] min-h-[40px]"
              title={t(uiLanguage, 'switchLang')}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="studio-btn flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-[#942934] hover:bg-[#fdf1f2] min-h-[40px]"
            >
              <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{t(uiLanguage, 'signOut')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-7 sm:py-10 space-y-6">
        {/* Identity Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="studio-card bg-[#fcf8e8] p-5 sm:p-7"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="relative shrink-0">
                <div className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center overflow-hidden rounded-full border-2 border-[#1e242b] bg-white shadow-[3px_3px_0px_#1e242b]">
                  <UserAvatar
                    avatarUrl={avatarDraft}
                    name={name || user.name}
                    className="h-full w-full"
                    iconClassName="h-10 w-10 text-[#1b2026]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t(uiLanguage, 'profileAvatarUpload')}
                  title={t(uiLanguage, 'profileAvatarUpload')}
                  className="studio-btn absolute -bottom-1 -end-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#ecd66d] text-[#1b2026] hover:bg-[#dfc242]"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>

              <div className="min-w-0 space-y-1">
                <p
                  className="text-lg sm:text-xl font-bold text-[#2347a8] leading-none"
                  style={{ fontFamily: accentFont }}
                >
                  {t(uiLanguage, 'profileKicker')}
                </p>
                <h1 className="truncate text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026]">
                  {user.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="truncate text-xs sm:text-sm font-medium text-[#5c636d]" dir="ltr">
                    {user.email}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b]/30 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#1b2026]">
                    <ShieldCheck className="h-3 w-3 text-[#245c43]" />
                    <span>{providerLabel}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/home"
                className="studio-btn inline-flex items-center gap-1.5 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#1b2026] min-h-[44px]"
              >
                <BookOpen className="h-4 w-4" />
                <span>{t(uiLanguage, 'profileLibrary')}</span>
              </Link>
              <Link
                to="/studio"
                className="studio-btn inline-flex items-center gap-1.5 bg-[#245c43] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#1d4d37] min-h-[44px]"
              >
                <span>{t(uiLanguage, 'openStudio')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>

          {user.provider === 'demo' && (
            <div className="mt-4 rounded-xl border border-[#1e242b]/25 bg-[#ecd66d]/35 px-3.5 py-2 text-xs font-semibold text-[#1b2026]">
              {t(uiLanguage, 'profileDemoNotice')}
            </div>
          )}
        </motion.section>

        {/* Work Status & Activity Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="studio-card-sm bg-[#f7f5f0] p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[#5c636d]">
              <span className="text-xs font-bold">{t(uiLanguage, 'profileStatNotes')}</span>
              <FileText className="h-4 w-4 text-[#2347a8]" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#1b2026] tabular-nums">
              {stats.total}
            </div>
            <div className="text-[11px] font-medium text-[#5c636d] tabular-nums">
              {stats.pdfs} {t(uiLanguage, 'profileStatNotesSub')}
            </div>
          </div>

          <div className="studio-card-sm bg-[#f7f5f0] p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[#5c636d]">
              <span className="text-xs font-bold">{t(uiLanguage, 'profileStatWords')}</span>
              <Feather className="h-4 w-4 text-[#1b2026]" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#1b2026] tabular-nums">
              {stats.words.toLocaleString(isAr ? 'ar-EG' : 'en-US')}
            </div>
            <div className="text-[11px] font-medium text-[#5c636d]">
              {t(uiLanguage, 'profileStatWordsSub')}
            </div>
          </div>

          <div className="studio-card-sm bg-[#f7f5f0] p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[#5c636d]">
              <span className="text-xs font-bold">{t(uiLanguage, 'profileStatExported')}</span>
              <FileCheck2 className="h-4 w-4 text-[#245c43]" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#245c43] tabular-nums">
              {stats.exported}
            </div>
            <div className="text-[11px] font-medium text-[#5c636d]">
              {t(uiLanguage, 'profileStatExportedSub')}
            </div>
          </div>

          <div className="studio-card-sm bg-[#f7f5f0] p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[#5c636d]">
              <span className="text-xs font-bold">{t(uiLanguage, 'profileStatCustom')}</span>
              <Sparkles className="h-4 w-4 text-[#8c6d00]" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#1b2026] tabular-nums">
              {stats.customAssets}
            </div>
            <div className="text-[11px] font-medium text-[#5c636d]">
              {t(uiLanguage, 'profileStatCustomSub')}
            </div>
          </div>
        </section>

        {/* Settings Grid: Profile Details + Email/Password Security */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Card 1: Profile Details (Avatar + Name) */}
          <form
            onSubmit={handleSaveProfile}
            className="studio-card bg-[#f7f5f0] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#1b2026]">
                  <UserCheck className="h-5 w-5 text-[#2347a8]" />
                  <span>{t(uiLanguage, 'profileDetailsTitle')}</span>
                </h2>
                <p className="mt-1 text-xs text-[#5c636d]">
                  {t(uiLanguage, 'profileDetailsDesc')}
                </p>
              </div>
            </div>

            {/* Avatar Controls */}
            <div className="rounded-xl border-2 border-[#1e242b]/15 bg-[#e6e3da]/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#1e242b] bg-white shadow-[2px_2px_0px_#1e242b]">
                <UserAvatar
                  avatarUrl={avatarDraft}
                  name={name || user.name}
                  className="h-full w-full"
                  iconClassName="h-8 w-8 text-[#1b2026]"
                />
              </div>
              <div className="space-y-2 min-w-0">
                <div className="text-xs font-bold text-[#1b2026]">
                  {t(uiLanguage, 'profileAvatarLabel')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="studio-btn inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-xs font-bold text-[#1b2026] min-h-[38px]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{t(uiLanguage, 'profileAvatarUpload')}</span>
                  </button>
                  {avatarDraft && (
                    <button
                      type="button"
                      onClick={() => setAvatarDraft(undefined)}
                      className="studio-btn inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-xs font-bold text-[#942934] hover:bg-[#fdf1f2] min-h-[38px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t(uiLanguage, 'profileAvatarRemove')}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'profileAvatarHint')}</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarFile}
                  className="hidden"
                />
              </div>
            </div>

            {/* Display Name */}
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="text-xs font-bold text-[#1b2026]">
                {t(uiLanguage, 'profileNameLabel')}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t(uiLanguage, 'profileNamePlaceholder')}
                className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1b2026] outline-none focus:ring-2 focus:ring-[#ecd66d]"
              />
            </div>

            {profileMsg && (
              <p
                role="status"
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  profileMsg.kind === 'ok'
                    ? 'border-[#245c43]/40 bg-[#e6f4ec] text-[#245c43]'
                    : 'border-[#942934]/40 bg-[#fde8e8] text-[#942934]'
                }`}
              >
                {profileMsg.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{profileMsg.text}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={profileBusy}
              className="studio-btn flex w-full items-center justify-center gap-2 bg-[#245c43] py-2.5 text-sm font-extrabold text-white hover:bg-[#1d4d37] min-h-[44px]"
            >
              {profileBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{t(uiLanguage, 'profileSaveChanges')}</span>
            </button>
          </form>

          {/* Card 2: Security (Email & Password) */}
          <div className="studio-card bg-[#f7f5f0] p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#1b2026]">
                <KeyRound className="h-5 w-5 text-[#2347a8]" />
                <span>{t(uiLanguage, 'profileSecurityTitle')}</span>
              </h2>
              <p className="mt-1 text-xs text-[#5c636d]">
                {t(uiLanguage, 'profileSecurityDesc')}
              </p>
            </div>

            {/* Segmented Switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border-2 border-[#1e242b] bg-[#e6e3da] p-1">
              {(['email', 'password'] as const).map((tab) => {
                const active = securityTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSecurityTab(tab)}
                    className={`relative flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition-colors cursor-pointer min-h-[38px] ${
                      active ? 'text-[#1b2026]' : 'text-[#5c636d] hover:text-[#1b2026]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="profile-security-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg border-2 border-[#1e242b] bg-white shadow-[1.5px_1.5px_0px_#1e242b]"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      {tab === 'email' ? (
                        <Mail className="h-3.5 w-3.5" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {tab === 'email'
                          ? t(uiLanguage, 'profileTabEmail')
                          : t(uiLanguage, 'profileTabPassword')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {securityTab === 'email' ? (
              <form onSubmit={handleUpdateEmail} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="profile-email" className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'profileEmailLabel')}
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    required
                    dir="ltr"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={t(uiLanguage, 'profileEmailPlaceholder')}
                    className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1b2026] text-start outline-none focus:ring-2 focus:ring-[#ecd66d]"
                  />
                  <p className="text-[11px] text-[#5c636d]">
                    {t(uiLanguage, 'profileEmailHint')}
                  </p>
                </div>

                {emailMsg && (
                  <p
                    role="status"
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      emailMsg.kind === 'ok'
                        ? 'border-[#245c43]/40 bg-[#e6f4ec] text-[#245c43]'
                        : 'border-[#942934]/40 bg-[#fde8e8] text-[#942934]'
                    }`}
                  >
                    {emailMsg.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                    <span>{emailMsg.text}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={emailBusy}
                  className="studio-btn flex w-full items-center justify-center gap-2 bg-[#1e242b] py-2.5 text-sm font-extrabold text-white hover:bg-[#2c343d] min-h-[44px]"
                >
                  {emailBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>{t(uiLanguage, 'profileEmailUpdate')}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleUpdatePassword} className="space-y-4">
                {isOAuth && (
                  <p className="rounded-xl border border-[#2347a8]/25 bg-[#eef2fb] px-3 py-2 text-[11px] font-medium text-[#1b2026]">
                    {t(uiLanguage, 'profilePasswordOAuthNote')}
                  </p>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="profile-pw-new" className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'profilePasswordNew')}
                  </label>
                  <div className="relative">
                    <input
                      id="profile-pw-new"
                      type={showPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t(uiLanguage, 'profilePasswordPlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3.5 pe-10 py-2.5 text-sm font-medium text-[#1b2026] outline-none focus:ring-2 focus:ring-[#ecd66d]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 end-0 flex items-center px-3 text-[#5c636d] hover:text-[#1b2026] cursor-pointer"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {pwStrength > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3].map((level) => (
                          <span
                            key={level}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              pwStrength >= level
                                ? pwStrength === 1
                                  ? 'bg-[#942934]'
                                  : pwStrength === 2
                                    ? 'bg-[#dfc242]'
                                    : 'bg-[#245c43]'
                                : 'bg-[#1e242b]/15'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-bold text-[#5c636d]">
                        {pwStrength === 1
                          ? t(uiLanguage, 'profilePasswordStrengthWeak')
                          : pwStrength === 2
                            ? t(uiLanguage, 'profilePasswordStrengthFair')
                            : t(uiLanguage, 'profilePasswordStrengthStrong')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-pw-confirm" className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'profilePasswordConfirm')}
                  </label>
                  <input
                    id="profile-pw-confirm"
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t(uiLanguage, 'profilePasswordPlaceholder')}
                    className="w-full rounded-xl border-2 border-[#1e242b] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1b2026] outline-none focus:ring-2 focus:ring-[#ecd66d]"
                  />
                </div>

                {pwMsg && (
                  <p
                    role="status"
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      pwMsg.kind === 'ok'
                        ? 'border-[#245c43]/40 bg-[#e6f4ec] text-[#245c43]'
                        : 'border-[#942934]/40 bg-[#fde8e8] text-[#942934]'
                    }`}
                  >
                    {pwMsg.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                    <span>{pwMsg.text}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pwBusy}
                  className="studio-btn flex w-full items-center justify-center gap-2 bg-[#1e242b] py-2.5 text-sm font-extrabold text-white hover:bg-[#2c343d] min-h-[44px]"
                >
                  {pwBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>{t(uiLanguage, 'profilePasswordUpdate')}</span>
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Recent Work Status */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold text-[#1b2026]">
              {t(uiLanguage, 'profileRecentTitle')}
            </h2>
            <Link
              to="/home"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2347a8] hover:underline"
            >
              <span>{t(uiLanguage, 'profileLibrary')}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>

          {recentManuscripts.length === 0 ? (
            <div className="studio-card-sm bg-[#f7f5f0] p-6 text-center text-xs font-medium text-[#5c636d]">
              {t(uiLanguage, 'profileRecentEmpty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentManuscripts.map((m) => {
                const face = faceMap.get(m.typography.faceId);
                const wordCount = countWordsAndChars(m.content).words;
                const isRtlSample = /[\u0600-\u06FF]/.test(m.title + m.content.slice(0, 60));
                return (
                  <InteractiveCard key={m.id} tiltAmount={1.5}>
                    <div className="studio-card-sm bg-[#f7f5f0] p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#1e242b] text-base font-bold"
                          style={{
                            backgroundColor: getPaperSwatch(m),
                            color: m.typography.inkColor,
                            fontFamily: face?.family,
                          }}
                        >
                          {isRtlSample ? 'أ' : 'Aa'}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-extrabold text-[#1b2026]">
                              {m.title || t(uiLanguage, 'emptyTitle')}
                            </span>
                            {m.sourceType === 'pdf' && (
                              <span className="rounded-full border border-[#1e242b]/25 bg-[#eef2fb] px-2 py-0.5 text-[10px] font-bold text-[#2347a8]">
                                PDF
                              </span>
                            )}
                            {m.lastExportedAt ? (
                              <span className="rounded-full border border-[#1e242b]/25 bg-[#e6f4ec] px-2 py-0.5 text-[10px] font-bold text-[#245c43]">
                                {t(uiLanguage, 'homeBadgeExported')}
                              </span>
                            ) : (
                              <span className="rounded-full border border-[#1e242b]/20 bg-[#e6e3da] px-2 py-0.5 text-[10px] font-bold text-[#5c636d]">
                                {t(uiLanguage, 'profileDraftBadge')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#5c636d] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatRelativeTime(m.updatedAt, uiLanguage)}
                            </span>
                            <span>
                              {wordCount.toLocaleString(isAr ? 'ar-EG' : 'en-US')}{' '}
                              {t(uiLanguage, 'words')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openManuscript(m.id)}
                        className="studio-btn shrink-0 bg-white px-3.5 py-2 text-xs font-bold text-[#1b2026] hover:bg-[#ecd66d] min-h-[38px]"
                      >
                        {t(uiLanguage, 'homeOpen')}
                      </button>
                    </div>
                  </InteractiveCard>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
