import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  FileText,
  FileUp,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { DropOverlay } from '../components/DropOverlay';
import { CursorDeskGlow, InteractiveCard, RevealOnScroll } from '../components/MotionPrimitives';
import { StudioSelect } from '../components/StudioSelect';
import { UserAvatar } from '../components/UserAvatar';
import { t } from '../data/i18n';
import { extractPdfToMarkdown } from '../engine/pdfImporter';
import { deriveTitleFromPdfFilename, getManuscriptExcerpt } from '../engine/titleHelper';
import { countWordsAndChars } from '../engine/prng';
import { checkRateLimit, formatWaitTime } from '../lib/security';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';
import type { HandwritingFace, Manuscript, UILanguage } from '../types/studio';

type FilterKind = 'all' | 'pdf' | 'note' | 'exported';
type SortKind = 'recent' | 'title' | 'words';
type ViewMode = 'grid' | 'list';

interface DeletedSnapshot {
  manuscript: Manuscript;
  index: number;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2347a8] focus-visible:ring-offset-1 focus-visible:ring-offset-[#f7f5f0]';

function formatRelativeTime(timestamp: number, lang: UILanguage): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return t(lang, 'homeJustNow');

  const locale = lang === 'ar' ? 'ar' : 'en-US';
  if (typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return rtf.format(-diffMin, 'minute');
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return rtf.format(-diffHr, 'hour');
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return rtf.format(-diffDay, 'day');
  } else {
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}${lang === 'ar' ? ' ' : ''}${t(lang, 'homeMinAgo')}`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}${lang === 'ar' ? ' ' : ''}${t(lang, 'homeHourAgo')}`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay}${lang === 'ar' ? ' ' : ''}${t(lang, 'homeDayAgo')}`;
  }

  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestamp));
}

function formatNumber(value: number, lang: UILanguage): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(value);
}

function getPaperPreview(
  m: Manuscript,
  isRtl: boolean
): { style: React.CSSProperties; fadeColor: string } {
  const baseColor = m.paper.paperTint || '#fbfaf6';
  const lineColor = m.paper.lineColor || 'rgba(74, 99, 130, 0.22)';
  const marginColor = m.paper.marginLineColor || 'rgba(196, 86, 86, 0.32)';

  if (m.paper.category === 'mockup') {
    const bgMap: Record<string, string> = {
      'spiral-desk': '#e6e0d2',
      'sewn-notebook': '#ede9de',
      'green-school': '#e5edde',
      'warm-parchment': '#f1e7cf',
      custom: baseColor,
    };
    const bg = bgMap[m.paper.mockupKind] ?? baseColor;
    return {
      fadeColor: bg,
      style: {
        backgroundColor: bg,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 19px, rgba(74, 99, 130, 0.16) 19px, rgba(74, 99, 130, 0.16) 20px)`,
      },
    };
  }

  switch (m.paper.flatKind) {
    case 'grid':
      return {
        fadeColor: baseColor,
        style: {
          backgroundColor: baseColor,
          backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
          backgroundSize: '18px 18px',
        },
      };
    case 'dotted':
      return {
        fadeColor: baseColor,
        style: {
          backgroundColor: baseColor,
          backgroundImage: `radial-gradient(${lineColor} 1.15px, transparent 1.15px)`,
          backgroundSize: '14px 14px',
        },
      };
    case 'blank':
      return {
        fadeColor: baseColor,
        style: { backgroundColor: baseColor },
      };
    case 'cornell':
    case 'exam':
    case 'ruled':
    case 'wide-ruled':
    case 'college-ruled':
    default: {
      const marginDir = isRtl ? 'to left' : 'to right';
      return {
        fadeColor: baseColor,
        style: {
          backgroundColor: baseColor,
          backgroundImage: `linear-gradient(${marginDir}, transparent 22px, ${marginColor} 22px, ${marginColor} 23px, transparent 23px), repeating-linear-gradient(to bottom, transparent 0px, transparent 19px, ${lineColor} 19px, ${lineColor} 20px)`,
          backgroundPosition: '0 0, 0 8px',
        },
      };
    }
  }
}

interface SheetCardProps {
  manuscript: Manuscript;
  face: HandwritingFace;
  isActive: boolean;
  canDelete: boolean;
  uiLanguage: UILanguage;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const SheetPreviewCard: React.FC<SheetCardProps> = ({
  manuscript,
  face,
  isActive,
  canDelete,
  uiLanguage,
  onOpen,
  onDuplicate,
  onDelete,
}) => {
  const isRtl = uiLanguage === 'ar';
  const { words } = countWordsAndChars(manuscript.content);
  const excerpt = getManuscriptExcerpt(manuscript.content);
  const isPdf = manuscript.sourceType === 'pdf';
  const isExported = Boolean(manuscript.lastExportedAt);
  const preview = getPaperPreview(manuscript, isRtl);
  const displayTitle = manuscript.title || t(uiLanguage, 'emptyTitle');

  return (
    <InteractiveCard tiltAmount={3.5} className="rounded-[18px]">
      <article
        className={`studio-card group flex h-full flex-col overflow-hidden ${
          isActive ? 'ring-2 ring-[#ecd66d] ring-offset-2 ring-offset-[#ebe7dc]' : ''
        }`}
      >
        {/* Primary open action wraps preview + metadata (no nested buttons) */}
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${t(uiLanguage, 'homeOpen')} ${displayTitle}`}
          className="flex flex-1 flex-col text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2347a8]"
        >
          {/* Miniature handwritten sheet preview */}
          <div
            className="relative h-40 w-full overflow-hidden border-b-2 border-[#1e242b] p-4 select-none"
            style={preview.style}
          >
            {/* Badges */}
            <div className="relative z-10 flex flex-wrap items-center gap-1 mb-2">
              {isActive && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b] bg-[#ecd66d] px-2 py-0.5 text-[10px] font-extrabold text-[#1b2026] shadow-[1px_1px_0px_#1e242b]">
                  {t(uiLanguage, 'homeBadgeActive')}
                </span>
              )}
              {isPdf && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b] bg-[#2347a8] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-[1px_1px_0px_#1e242b]">
                  <FileText className="h-2.5 w-2.5" aria-hidden="true" />
                  {t(uiLanguage, 'homeBadgePdf')}
                </span>
              )}
              {isExported && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b] bg-[#245c43] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-[1px_1px_0px_#1e242b]">
                  <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  {t(uiLanguage, 'homeBadgeExported')}
                </span>
              )}
            </div>

            <p
              dir="auto"
              className="line-clamp-5 whitespace-pre-wrap break-words text-[15px] leading-[1.48] ps-3 pe-1 opacity-90"
              style={{
                fontFamily: face.family,
                color: manuscript.typography.inkColor || '#193b8f',
              }}
            >
              {excerpt || t(uiLanguage, 'emptyPreview')}
            </p>

            {/* Soft bottom fade matched to active paper/mockup tone */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
              style={{
                background: `linear-gradient(to bottom, transparent, ${preview.fadeColor})`,
              }}
            />
          </div>

          {/* Card Metadata */}
          <div className="flex w-full flex-1 flex-col gap-1 bg-[#f7f5f0] px-4 pt-3.5 pb-2.5 min-w-0">
            <h3
              dir="auto"
              className="truncate text-[15px] font-extrabold text-[#1b2026] group-hover:text-[#2347a8] transition-colors"
            >
              {displayTitle}
            </h3>
            {isPdf && manuscript.sourceFileName && (
              <p className="truncate text-[11px] font-semibold text-[#2347a8]" dir="ltr">
                {manuscript.sourceFileName}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#5c636d] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatRelativeTime(manuscript.updatedAt, uiLanguage)}
              </span>
              <span>
                {formatNumber(words, uiLanguage)} {t(uiLanguage, 'words')}
              </span>
              <span
                dir="ltr"
                translate="no"
                className="truncate max-w-[120px]"
                style={{ fontFamily: face.family, fontSize: '13px' }}
              >
                {face.name}
              </span>
            </div>
          </div>
        </button>

        {/* Action Bar (sibling controls outside open button) */}
        <div className="flex items-center justify-between gap-2 border-t border-[#1e242b]/12 bg-[#f7f5f0] px-4 py-2">
          <button
            type="button"
            onClick={onOpen}
            className={`inline-flex items-center gap-1 rounded-lg px-1 py-1 text-xs font-extrabold text-[#245c43] hover:text-[#1d4d37] cursor-pointer ${FOCUS_RING}`}
          >
            <span>{t(uiLanguage, 'homeOpen')}</span>
            <ArrowRight
              aria-hidden="true"
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
            />
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onDuplicate}
              title={t(uiLanguage, 'duplicate')}
              aria-label={`${t(uiLanguage, 'duplicate')}: ${displayTitle}`}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#5c636d] transition-colors hover:border-[#1e242b] hover:bg-white hover:text-[#1b2026] cursor-pointer ${FOCUS_RING}`}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                title={t(uiLanguage, 'delete')}
                aria-label={`${t(uiLanguage, 'delete')}: ${displayTitle}`}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#5c636d] transition-colors hover:border-[#942934]/40 hover:bg-[#fde8e8] hover:text-[#942934] cursor-pointer ${FOCUS_RING}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </article>
    </InteractiveCard>
  );
};

export const HomePage: React.FC<{ authChecked?: boolean }> = ({ authChecked = true }) => {
  const navigate = useNavigate();
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);
  const manuscripts = useStudioStore((s) => s.manuscripts);
  const activeId = useStudioStore((s) => s.activeId);
  const selectManuscript = useStudioStore((s) => s.selectManuscript);
  const createManuscript = useStudioStore((s) => s.createManuscript);
  const duplicateManuscript = useStudioStore((s) => s.duplicateManuscript);
  const deleteManuscript = useStudioStore((s) => s.deleteManuscript);
  const restoreManuscript = useStudioStore((s) => s.restoreManuscript);
  const getAllFaces = useStudioStore((s) => s.getAllFaces);

  useSeoMeta({
    title: t(uiLanguage, 'homeSeoTitle'),
    description: t(uiLanguage, 'homeSeoDesc'),
    canonicalPath: '/home',
    robots: 'noindex, nofollow',
  });

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [sort, setSort] = useState<SortKind>('recent');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [deletedSnapshot, setDeletedSnapshot] = useState<DeletedSnapshot | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";
  const allFaces = useMemo(() => getAllFaces(), [getAllFaces]);

  const stats = useMemo(() => {
    let pdfs = 0;
    let exported = 0;
    let words = 0;
    for (const m of manuscripts) {
      if (m.sourceType === 'pdf') pdfs += 1;
      if (m.lastExportedAt) exported += 1;
      words += countWordsAndChars(m.content).words;
    }
    return { total: manuscripts.length, pdfs, exported, words };
  }, [manuscripts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = manuscripts.filter((m) => {
      if (filter === 'pdf' && m.sourceType !== 'pdf') return false;
      if (filter === 'note' && m.sourceType === 'pdf') return false;
      if (filter === 'exported' && !m.lastExportedAt) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        (m.sourceFileName?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sort === 'title') {
        return a.title.localeCompare(b.title, isAr ? 'ar' : 'en');
      }
      if (sort === 'words') {
        return countWordsAndChars(b.content).words - countWordsAndChars(a.content).words;
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [manuscripts, query, filter, sort, isAr]);

  if (!user) {
    if (!authChecked) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1b2026]" />
        </div>
      );
    }
    return <Navigate to="/" replace />;
  }

  const firstName = user.name.split(' ')[0] || user.name;

  const openInStudio = (id: string) => {
    selectManuscript(id);
    navigate('/studio');
  };

  const handleNewNote = () => {
    createManuscript();
    navigate('/studio');
  };

  const handleDeleteWithUndo = (id: string) => {
    if (manuscripts.length <= 1) return;
    const index = manuscripts.findIndex((m) => m.id === id);
    if (index === -1) return;
    const target = manuscripts[index];
    deleteManuscript(id);
    setDeletedSnapshot({ manuscript: target, index });
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setDeletedSnapshot(null);
      undoTimerRef.current = null;
    }, 6000);
  };

  const handleUndoDelete = () => {
    if (!deletedSnapshot) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    restoreManuscript(deletedSnapshot.manuscript, deletedSnapshot.index);
    setDeletedSnapshot(null);
  };

  const processPdfFile = async (file: File) => {
    setPdfError(null);
    const rate = checkRateLimit('pdf');
    if (!rate.allowed) {
      setPdfError(
        `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(rate.retryAfterSeconds, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`
      );
      return;
    }

    setPdfBusy(true);
    try {
      const result = await extractPdfToMarkdown(file);
      if (!result.markdown.trim()) {
        setPdfError(t(uiLanguage, 'homePdfEmpty'));
        return;
      }
      const cleanTitle = deriveTitleFromPdfFilename(file.name) || 'Imported PDF';
      createManuscript(cleanTitle, result.markdown, {
        sourceType: 'pdf',
        sourceFileName: file.name,
      });
      navigate('/studio');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'invalid_type') {
        setPdfError(t(uiLanguage, 'pdfInvalidType'));
      } else if (code === 'file_too_large') {
        setPdfError(t(uiLanguage, 'pdfTooLarge'));
      } else if (code === 'too_many_pages') {
        setPdfError(t(uiLanguage, 'pdfTooManyPages'));
      } else {
        setPdfError(t(uiLanguage, 'pdfReadError'));
      }
    } finally {
      setPdfBusy(false);
    }
  };

  const handleImportPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPdfFile(file);
  };

  const hasDraggedFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes('Files');

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingPdf(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingPdf(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingPdf(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processPdfFile(file);
  };

  const filterOptions: Array<{ id: FilterKind; label: string; count: number }> = [
    { id: 'all', label: t(uiLanguage, 'homeFilterAll'), count: stats.total },
    { id: 'pdf', label: t(uiLanguage, 'homeFilterPdf'), count: stats.pdfs },
    { id: 'note', label: t(uiLanguage, 'homeFilterNote'), count: stats.total - stats.pdfs },
    ...(stats.exported > 0 || filter === 'exported'
      ? [{ id: 'exported' as const, label: t(uiLanguage, 'homeFilterExported'), count: stats.exported }]
      : []),
  ];

  return (
    <div
      className="relative min-h-screen flex flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Skip link for keyboard navigation */}
      <a
        href="#library-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-xl focus:border-2 focus:border-[#1e242b] focus:bg-[#ecd66d] focus:px-4 focus:py-2 focus:text-sm focus:font-extrabold focus:text-[#1b2026] focus:shadow-[2px_2px_0px_#1e242b]"
      >
        {t(uiLanguage, 'homeSkipToFiles')}
      </a>

      <CursorDeskGlow />

      <DropOverlay
        visible={isDraggingPdf}
        uiLanguage={uiLanguage}
        fullscreen
        kicker={t(uiLanguage, 'dndHomeKicker')}
        title={t(uiLanguage, 'dndHomeTitle')}
        description={t(uiLanguage, 'dndHomeDesc')}
        icons={[
          { icon: <FileText className="h-7 w-7" />, label: '.PDF', tone: 'cobalt' },
          { icon: <FileUp className="h-7 w-7" />, label: t(uiLanguage, 'homeNewNote'), tone: 'gold' },
        ]}
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr]">
          {/* Start: Brand */}
          <Link
            to="/home"
            className={`flex items-center gap-2 shrink-0 justify-self-start rounded-lg group ${FOCUS_RING}`}
            title={t(uiLanguage, 'navHome')}
          >
            <BrandMark className="h-9 w-9 transition-transform duration-150 group-hover:-rotate-3" />
            <span className="text-lg font-extrabold tracking-tight text-[#1b2026]">
              {t(uiLanguage, 'brand')}
            </span>
          </Link>

          {/* Center: True-centered segmented navigation switcher (desktop) */}
          <nav
            aria-label={t(uiLanguage, 'navHome')}
            className="hidden md:flex items-center gap-1 rounded-xl border-2 border-[#1e242b] bg-[#ebe7dc] p-1 shadow-[2px_2px_0px_#1e242b] justify-self-center"
          >
            <Link
              to="/home"
              aria-current="page"
              className={`relative flex items-center gap-1.5 rounded-lg px-3.5 py-1 text-[13px] font-extrabold text-[#1b2026] ${FOCUS_RING}`}
            >
              <motion.span
                layoutId="home-nav-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg border border-[#1e242b] bg-[#ecd66d] shadow-[1px_1px_0px_#1e242b]"
              />
              <span className="relative z-10">{t(uiLanguage, 'navHome')}</span>
            </Link>
            <Link
              to="/studio"
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1 text-[13px] font-bold text-[#5c636d] transition-colors hover:bg-[#f7f5f0] hover:text-[#1b2026] ${FOCUS_RING}`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(uiLanguage, 'navStudio')}</span>
            </Link>
          </nav>

          {/* End: Mobile Studio link + Language + Profile + single primary New note CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 justify-self-end">
            <Link
              to="/studio"
              aria-label={t(uiLanguage, 'navStudio')}
              title={t(uiLanguage, 'navStudio')}
              className={`studio-btn flex md:hidden h-9 w-9 sm:w-auto items-center justify-center gap-1.5 bg-[#ecd66d] sm:px-3 text-xs font-bold text-[#1b2026] ${FOCUS_RING}`}
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t(uiLanguage, 'navStudio')}</span>
            </Link>

            <button
              type="button"
              onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
              aria-label={t(uiLanguage, 'switchLang')}
              title={t(uiLanguage, 'switchLang')}
              className={`studio-btn flex h-9 items-center gap-1.5 bg-white px-2.5 sm:px-3 text-xs font-bold text-[#1b2026] ${FOCUS_RING}`}
            >
              <Globe className="h-3.5 w-3.5 text-[#5c636d]" aria-hidden="true" />
              <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
            </button>

            <Link
              to="/profile"
              aria-label={`${t(uiLanguage, 'signedInAs')} ${user.name}`}
              title={`${t(uiLanguage, 'signedInAs')} ${user.email}`}
              className={`studio-btn flex h-9 items-center gap-2 bg-white px-2.5 sm:px-3 text-xs sm:text-[13px] font-bold text-[#1b2026] ${FOCUS_RING}`}
            >
              <UserAvatar
                avatarUrl={user.avatarUrl}
                name={user.name}
                className="h-5 w-5"
                iconClassName="h-3.5 w-3.5"
              />
              <span className="hidden sm:inline">{firstName}</span>
            </Link>

            <button
              type="button"
              onClick={handleNewNote}
              aria-label={t(uiLanguage, 'homeNewNote')}
              title={t(uiLanguage, 'homeNewNote')}
              className={`studio-btn flex h-9 items-center gap-1.5 bg-[#245c43] px-2.5 sm:px-3.5 text-xs sm:text-[13px] font-extrabold text-white hover:bg-[#1d4d37] ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t(uiLanguage, 'homeNewNote')}</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="library-main"
        className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-5 sm:py-6 space-y-4"
      >
        {/* Compact Parchment Header Band (keeps files above the fold) */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="studio-card bg-[#fcf8e8] px-4 py-4 sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#1b2026] leading-tight">
                  {t(uiLanguage, 'homeTitle')}
                </h1>
                <span
                  className="text-lg font-bold text-[#2347a8]"
                  style={{ fontFamily: accentFont }}
                >
                  {t(uiLanguage, 'homeGreetingKicker')}, {firstName}
                </span>
              </div>

              {/* Quiet inline summary instead of 4 heavy stat boxes */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#5c636d] tabular-nums">
                <span>
                  <strong className="font-extrabold text-[#1b2026]">
                    {formatNumber(stats.total, uiLanguage)}
                  </strong>{' '}
                  {t(uiLanguage, 'homeFilesLabel')}
                </span>
                <span>
                  <strong className="font-extrabold text-[#2347a8]">
                    {formatNumber(stats.pdfs, uiLanguage)}
                  </strong>{' '}
                  {t(uiLanguage, 'homePdfsLabel')}
                </span>
                {stats.exported > 0 && (
                  <span>
                    <strong className="font-extrabold text-[#245c43]">
                      {formatNumber(stats.exported, uiLanguage)}
                    </strong>{' '}
                    {t(uiLanguage, 'homeExportedLabel')}
                  </span>
                )}
                <span>
                  <strong className="font-extrabold text-[#1b2026]">
                    {formatNumber(stats.words, uiLanguage)}
                  </strong>{' '}
                  {t(uiLanguage, 'homeWordsLabel')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={pdfBusy}
                onClick={() => fileInputRef.current?.click()}
                className={`studio-btn flex h-10 items-center gap-2 bg-[#ecd66d] px-4 text-sm font-extrabold text-[#1b2026] hover:bg-[#e5cb55] ${FOCUS_RING}`}
              >
                {pdfBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {pdfBusy ? t(uiLanguage, 'homePdfReading') : t(uiLanguage, 'homeImportPdf')}
                </span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleImportPdf}
              />
            </div>
          </div>

          {pdfError && (
            <div
              role="alert"
              aria-live="polite"
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#942934]/40 bg-[#fde8e8] px-3.5 py-2 text-xs font-semibold text-[#942934]"
            >
              <span>{pdfError}</span>
              <button
                type="button"
                onClick={() => setPdfError(null)}
                className={`rounded p-0.5 hover:opacity-70 cursor-pointer ${FOCUS_RING}`}
                aria-label={t(uiLanguage, 'close')}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </motion.section>

        {/* Filter, Search, Sort Toolbar */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border-2 border-[#1e242b] bg-[#f7f5f0] p-1 shadow-[2px_2px_0px_#1e242b]">
            {filterOptions.map((opt) => {
              const selected = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(opt.id)}
                  className={`relative rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                    selected ? 'text-[#1b2026]' : 'text-[#5c636d] hover:text-[#1b2026]'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="home-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl border border-[#1e242b] bg-[#ecd66d] shadow-[1px_1px_0px_#1e242b]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <span>{opt.label}</span>
                    <span className="tabular-nums opacity-75">
                      {formatNumber(opt.count, uiLanguage)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Sort + View toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-0 sm:flex-initial sm:w-64 md:w-72">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[#5c636d]"
              />
              <input
                type="search"
                name="library-search"
                autoComplete="off"
                aria-label={t(uiLanguage, 'homeSearchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(uiLanguage, 'homeSearchPlaceholder')}
                className={`w-full rounded-xl border-2 border-[#1e242b] bg-white ps-9 py-2 text-xs sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2347a8] focus-visible:ring-offset-1 focus-visible:ring-offset-[#ebe7dc] ${
                  query ? 'pe-8' : 'pe-3.5'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t(uiLanguage, 'close')}
                  className={`absolute top-1/2 end-2 -translate-y-1/2 rounded p-0.5 text-[#5c636d] hover:text-[#1b2026] cursor-pointer ${FOCUS_RING}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <StudioSelect<SortKind>
              value={sort}
              onChange={setSort}
              ariaLabel={t(uiLanguage, 'homeSortRecent')}
              menuMinWidth={176}
              options={[
                { value: 'recent', label: t(uiLanguage, 'homeSortRecent') },
                { value: 'title', label: t(uiLanguage, 'homeSortTitle') },
                { value: 'words', label: t(uiLanguage, 'homeSortWords') },
              ]}
            />

            <div className="flex items-center rounded-xl border-2 border-[#1e242b] bg-white p-0.5">
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                title={t(uiLanguage, 'homeViewGrid')}
                aria-label={t(uiLanguage, 'homeViewGrid')}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${FOCUS_RING} ${
                  viewMode === 'grid'
                    ? 'bg-[#ecd66d] text-[#1b2026]'
                    : 'text-[#5c636d] hover:text-[#1b2026]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                title={t(uiLanguage, 'homeViewList')}
                aria-label={t(uiLanguage, 'homeViewList')}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${FOCUS_RING} ${
                  viewMode === 'list'
                    ? 'bg-[#ecd66d] text-[#1b2026]'
                    : 'text-[#5c636d] hover:text-[#1b2026]'
                }`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Manuscripts Grid / List / Empty State */}
        {filtered.length === 0 ? (
          <RevealOnScroll>
            <div className="studio-card flex flex-col items-center justify-center gap-3 bg-[#f7f5f0] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]">
                <Search className="h-5 w-5 text-[#1b2026]" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-extrabold text-[#1b2026]">
                {t(uiLanguage, 'homeEmptyTitle')}
              </h2>
              <p className="max-w-sm text-xs sm:text-sm text-[#5c636d]">
                {t(uiLanguage, 'homeEmptyDesc')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className={`studio-btn mt-1 bg-white px-4 py-2 text-xs font-bold text-[#1b2026] ${FOCUS_RING}`}
              >
                {t(uiLanguage, 'homeClearFilters')}
              </button>
            </div>
          </RevealOnScroll>
        ) : viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((m, i) => {
              const face = allFaces.find((f) => f.id === m.typography.faceId) ?? allFaces[0];
              return (
                <RevealOnScroll key={m.id} delay={Math.min(i * 0.03, 0.15)} y={12} className="h-full">
                  <SheetPreviewCard
                    manuscript={m}
                    face={face}
                    isActive={m.id === activeId}
                    canDelete={manuscripts.length > 1}
                    uiLanguage={uiLanguage}
                    onOpen={() => openInStudio(m.id)}
                    onDuplicate={() => duplicateManuscript(m.id)}
                    onDelete={() => handleDeleteWithUndo(m.id)}
                  />
                </RevealOnScroll>
              );
            })}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filtered.map((m, i) => {
              const face = allFaces.find((f) => f.id === m.typography.faceId) ?? allFaces[0];
              const { words } = countWordsAndChars(m.content);
              const isActive = m.id === activeId;
              const isPdf = m.sourceType === 'pdf';
              const isExported = Boolean(m.lastExportedAt);
              const displayTitle = m.title || t(uiLanguage, 'emptyTitle');
              const preview = getPaperPreview(m, isAr);

              return (
                <RevealOnScroll key={m.id} delay={Math.min(i * 0.025, 0.12)} y={8}>
                  <li
                    className={`studio-card-sm group flex items-center justify-between gap-2 sm:gap-4 p-2.5 sm:p-3 transition-[transform,box-shadow,background-color] duration-150 hover:-translate-y-0.5 ${
                      isActive ? 'bg-[#fcf8e8] ring-2 ring-[#ecd66d]' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openInStudio(m.id)}
                      aria-label={`${t(uiLanguage, 'homeOpen')} ${displayTitle}`}
                      className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-start cursor-pointer ${FOCUS_RING}`}
                    >
                      <div
                        className="hidden sm:flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#1e242b] overflow-hidden"
                        style={preview.style}
                      >
                        <span
                          className="text-lg font-bold leading-none"
                          style={{
                            fontFamily: face.family,
                            color: m.typography.inkColor || '#193b8f',
                          }}
                        >
                          {isAr ? 'أ' : 'Aa'}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3
                            dir="auto"
                            className="truncate text-sm font-extrabold text-[#1b2026] group-hover:text-[#2347a8]"
                          >
                            {displayTitle}
                          </h3>
                          {isActive && (
                            <span className="rounded-full border border-[#1e242b] bg-[#ecd66d] px-2 py-0.5 text-[10px] font-extrabold text-[#1b2026]">
                              {t(uiLanguage, 'homeBadgeActive')}
                            </span>
                          )}
                          {isPdf && (
                            <span className="rounded-full border border-[#1e242b] bg-[#2347a8] px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {t(uiLanguage, 'homeBadgePdf')}
                            </span>
                          )}
                          {isExported && (
                            <span className="rounded-full border border-[#1e242b] bg-[#245c43] px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {t(uiLanguage, 'homeBadgeExported')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-[#5c636d] tabular-nums">
                          <span>{formatRelativeTime(m.updatedAt, uiLanguage)}</span>
                          <span>
                            {formatNumber(words, uiLanguage)} {t(uiLanguage, 'words')}
                          </span>
                          <span dir="ltr" translate="no" className="hidden md:inline">
                            {face.name}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => duplicateManuscript(m.id)}
                        title={t(uiLanguage, 'duplicate')}
                        aria-label={`${t(uiLanguage, 'duplicate')}: ${displayTitle}`}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#5c636d] transition-colors hover:border-[#1e242b] hover:bg-[#f7f5f0] hover:text-[#1b2026] cursor-pointer ${FOCUS_RING}`}
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {manuscripts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWithUndo(m.id)}
                          title={t(uiLanguage, 'delete')}
                          aria-label={`${t(uiLanguage, 'delete')}: ${displayTitle}`}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#5c636d] transition-colors hover:border-[#942934]/40 hover:bg-[#fde8e8] hover:text-[#942934] cursor-pointer ${FOCUS_RING}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openInStudio(m.id)}
                        className={`studio-btn hidden sm:inline-flex items-center gap-1 bg-[#245c43] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4d37] ${FOCUS_RING}`}
                      >
                        <span>{t(uiLanguage, 'homeOpen')}</span>
                        <ArrowRight aria-hidden="true" className="h-3 w-3 rtl:rotate-180" />
                      </button>
                    </div>
                  </li>
                </RevealOnScroll>
              );
            })}
          </ul>
        )}
      </main>

      {/* Undo Delete Toast */}
      <AnimatePresence>
        {deletedSnapshot && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border-2 border-[#1e242b] bg-[#1b2026] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#f7f5f0] shadow-[3px_3px_0px_#ecd66d]"
          >
            <span className="max-w-[200px] sm:max-w-xs truncate" dir="auto">
              {t(uiLanguage, 'homeDeletedPrefix')}:{' '}
              {deletedSnapshot.manuscript.title || t(uiLanguage, 'emptyTitle')}
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1e242b] bg-[#ecd66d] px-2.5 py-1 text-xs font-extrabold text-[#1b2026] hover:bg-[#dfc242] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(uiLanguage, 'homeUndo')}</span>
            </button>
            <button
              type="button"
              onClick={() => setDeletedSnapshot(null)}
              aria-label={t(uiLanguage, 'close')}
              className="rounded p-0.5 text-[#f7f5f0]/75 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle matching footer */}
      <footer className="relative z-10 mt-8 border-t-2 border-[#1e242b] bg-[#f7f5f0] px-4 py-5">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5c636d]">
          <div className="flex items-center gap-1.5 font-semibold text-[#245c43]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t(uiLanguage, 'homeLocalNote')}</span>
          </div>
          <div className="flex items-center gap-4 font-semibold">
            <Link to="/privacy" className={`rounded hover:text-[#1b2026] ${FOCUS_RING}`}>
              {t(uiLanguage, 'footerPrivacyPolicy')}
            </Link>
            <Link to="/terms" className={`rounded hover:text-[#1b2026] ${FOCUS_RING}`}>
              {t(uiLanguage, 'footerTermsOfUse')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
