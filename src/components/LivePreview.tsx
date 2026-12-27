import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Move,
  Shuffle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CANONICAL_PAGE_HEIGHT,
  CANONICAL_PAGE_WIDTH,
  INK_COLORS,
  MM_TO_PX,
} from '../data/catalog';
import { t } from '../data/i18n';
import { exportSinglePagePng } from '../engine/exporter';
import {
  paginateManuscript,
  renderPageToCanvas,
  type PaginatedPage,
} from '../engine/handwritingEngine';
import {
  buildSpreadPairs,
  findSpreadIndexForPage,
  formatSpreadLabel,
  renderSpreadToCanvas,
} from '../engine/spreadCompositor';
import { getMarginBoxPx, loadImageCached } from '../engine/paperRenderer';
import {
  applyLineGridAdjustments,
  detectRuledLinesFromImage,
  type CustomMockupPageGrids,
} from '../engine/lineDetector';
import type { PaperLineGrid } from '../types/studio';
import { useStudioStore } from '../store/useStudioStore';

export const LivePreview: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const active = useStudioStore((s) =>
    s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0]
  );
  const getAllFaces = useStudioStore((s) => s.getAllFaces);
  const currentPage = useStudioStore((s) => s.currentPage);
  const setCurrentPage = useStudioStore((s) => s.setCurrentPage);
  const setTotalPages = useStudioStore((s) => s.setTotalPages);
  const updateTypography = useStudioStore((s) => s.updateTypography);
  const updateMargins = useStudioStore((s) => s.updateMargins);
  const rewriteSeed = useStudioStore((s) => s.rewriteSeed);
  const isFullscreen = useStudioStore((s) => s.isFullscreenPreview);
  const setFullscreen = useStudioStore((s) => s.setFullscreenPreview);
  const user = useStudioStore((s) => s.user);
  const openAuthPrompt = useStudioStore((s) => s.openAuthPrompt);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [customLineGrid, setCustomLineGrid] = useState<PaperLineGrid | CustomMockupPageGrids | null>(null);
  const [downloadingOne, setDownloadingOne] = useState(false);
  const [flipTick, setFlipTick] = useState(0);
  const [spreadMode, setSpreadMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const renderTokenRef = useRef(0);
  const deferredContent = useDeferredValue(active.content);
  const deferredActive = useMemo(
    () => (deferredContent === active.content ? active : { ...active, content: deferredContent }),
    [active, deferredContent]
  );

  const face = useMemo(() => {
    const all = getAllFaces();
    return all.find((f) => f.id === active.typography.faceId) ?? all[0];
  }, [active.typography.faceId, getAllFaces]);

  const customMockups = useStudioStore((s) => s.customMockups);

  // Trigger re-layout once custom/Google fonts finish loading
  useEffect(() => {
    let mounted = true;
    document.fonts.ready.then(() => {
      if (mounted) setFontsVersion((v) => v + 1);
    });
    return () => {
      mounted = false;
    };
  }, [face.family, face.glyphSet]);

  // Auto-detect ruled lines (both Right and Left for Facing-Page Pairs) when using a custom notebook photo
  useEffect(() => {
    let activeEffect = true;
    if (active.paper.category === 'mockup' && active.paper.mockupKind === 'custom') {
      const saved = active.paper.customMockupId
        ? customMockups.find((m) => m.id === active.paper.customMockupId)
        : undefined;
      if (saved) {
        if (!saved.isLined) {
          setCustomLineGrid(null);
        } else {
          const offset = saved.lineOffsetPx ?? 0;
          const tilt = saved.lineTiltDeg ?? 0;
          const resolveSide = async (
            dataUrl: string,
            cached?: PaperLineGrid | null
          ): Promise<PaperLineGrid | null> => {
            if (cached) return applyLineGridAdjustments(cached, offset, tilt);
            const img = await loadImageCached(dataUrl);
            const detected = img ? detectRuledLinesFromImage(img, dataUrl) : null;
            return applyLineGridAdjustments(detected, offset, tilt);
          };

          Promise.all([
            resolveSide(saved.rightPhotoDataUrl, saved.rightLineGrid),
            saved.leftPhotoDataUrl
              ? resolveSide(saved.leftPhotoDataUrl, saved.leftLineGrid)
              : Promise.resolve(undefined),
          ]).then(([right, left]) => {
            if (!activeEffect) return;
            setCustomLineGrid(saved.leftPhotoDataUrl ? { right, left } : { right });
          });
        }
      } else if (active.paper.customPhotoDataUrl) {
        const url = active.paper.customPhotoDataUrl;
        loadImageCached(url).then((img) => {
          if (!activeEffect) return;
          setCustomLineGrid(img ? detectRuledLinesFromImage(img, url) : null);
        });
      } else {
        setCustomLineGrid(null);
      }
    } else {
      setCustomLineGrid(null);
    }
    return () => {
      activeEffect = false;
    };
  }, [
    active.paper.category,
    active.paper.mockupKind,
    active.paper.customMockupId,
    active.paper.customPhotoDataUrl,
    customMockups,
  ]);

  // Compute pagination on deferred content so typing stays smooth on long documents
  const pages: PaginatedPage[] = useMemo(() => {
    const off = document.createElement('canvas');
    const ctx = off.getContext('2d')!;
    const gridOverride =
      deferredActive.paper.category === 'mockup' && deferredActive.paper.mockupKind === 'custom'
        ? customLineGrid
        : undefined;
    return paginateManuscript(deferredActive, face, ctx, gridOverride);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deferredActive.content,
    deferredActive.direction,
    deferredActive.typography,
    deferredActive.margins,
    deferredActive.paper,
    deferredActive.realism,
    face,
    fontsVersion,
    customLineGrid,
  ]);

  useEffect(() => {
    setTotalPages(pages.length);
  }, [pages.length, setTotalPages]);

  const safeIndex = Math.max(0, Math.min(currentPage - 1, pages.length - 1));
  const activePage = pages[safeIndex];
  const spreadDirection = activePage?.direction ?? 'ltr';
  const spreads = useMemo(
    () => buildSpreadPairs(pages.length, spreadDirection),
    [pages.length, spreadDirection]
  );
  const activeSpreadIdx = useMemo(
    () => findSpreadIndexForPage(spreads, safeIndex),
    [spreads, safeIndex]
  );
  const activeSpread = spreads[activeSpreadIdx];
  const signatureDataUrl = useStudioStore((s) => s.signatureDataUrl);

  // Keyboard shortcuts: Left/Right arrow keys flip pages (RTL-aware, ignored while editing text)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        target?.getAttribute('role') === 'slider' ||
        target?.dataset.marginHandle === 'true'
      ) {
        return;
      }
      const isRtlUi = uiLanguage === 'ar';
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentPage(currentPage + (isRtlUi ? -1 : 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentPage(currentPage + (isRtlUi ? 1 : -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, setCurrentPage, uiLanguage]);

  // Touch swipe support on preview for small/mobile screens (disabled while zoomed in to allow panning)
  const touchStartX = useRef<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (active.margins.showHandles || zoom > 1) return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null || active.margins.showHandles || zoom > 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 48) {
      const isRtlUi = uiLanguage === 'ar';
      const goNext = isRtlUi ? dx > 0 : dx < 0;
      if (goNext) setCurrentPage(safeIndex + 2);
      else setCurrentPage(safeIndex);
    }
  };

  // Subtle page-flip animation pulse when page or seed changes (without unmounting canvas!)
  useEffect(() => {
    setFlipTick((n) => n + 1);
  }, [safeIndex, active.seed]);

  // Render active page (or two-page open-book spread) to Canvas 2D with cancellation guard
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activePage) return;
    const token = ++renderTokenRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Draw immediately into an offscreen buffer, then blit atomically to avoid flicker/blank frames
    const offscreen = document.createElement('canvas');
    const renderPromise =
      spreadMode && activeSpread
        ? renderSpreadToCanvas(
            offscreen,
            activeSpread,
            pages,
            active,
            face,
            pages.length,
            Math.min(dpr, 1.5)
          )
        : renderPageToCanvas(offscreen, activePage, active, face, pages.length, dpr);

    renderPromise
      .then(() => {
        if (renderTokenRef.current !== token) return;
        const target = canvasRef.current;
        if (!target) return;
        if (target.width !== offscreen.width || target.height !== offscreen.height) {
          target.width = offscreen.width;
          target.height = offscreen.height;
        }
        const tctx = target.getContext('2d');
        if (tctx) {
          tctx.clearRect(0, 0, target.width, target.height);
          tctx.drawImage(offscreen, 0, 0);
        }
      })
      .catch(() => {});
  }, [activePage, activeSpread, spreadMode, pages, active, face, fontsVersion, signatureDataUrl]);

  // Primary ink color quick dots
  const quickInks = INK_COLORS.filter((c) => c.isPrimary);

  // Draggable margin handles math (synced with active mockup safe bounds)
  const boxPx = getMarginBoxPx(active.margins, safeIndex, active.paper);
  const dragSide = useRef<'top' | 'bottom' | 'left' | 'right' | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragSide.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xCanon = ((e.clientX - rect.left) / rect.width) * CANONICAL_PAGE_WIDTH;
    const yCanon = ((e.clientY - rect.top) / rect.height) * CANONICAL_PAGE_HEIGHT;
    const clampMm = (v: number) => Math.round(Math.max(6, Math.min(65, v)));

    if (dragSide.current === 'top') {
      updateMargins({ top: clampMm(yCanon / MM_TO_PX) });
    } else if (dragSide.current === 'bottom') {
      updateMargins({ bottom: clampMm((CANONICAL_PAGE_HEIGHT - yCanon) / MM_TO_PX) });
    } else if (dragSide.current === 'left') {
      updateMargins({ left: clampMm(xCanon / MM_TO_PX) });
    } else if (dragSide.current === 'right') {
      updateMargins({ right: clampMm((CANONICAL_PAGE_WIDTH - xCanon) / MM_TO_PX) });
    }
  };

  const handleDownloadThisPage = async () => {
    if (!user) {
      openAuthPrompt(t(uiLanguage, 'authPromptExport'));
      return;
    }
    setDownloadingOne(true);
    try {
      await exportSinglePagePng(active, face, safeIndex, 2);
    } finally {
      setDownloadingOne(false);
    }
  };

  const previewShell = (
    <div
      className={`flex flex-col gap-2 min-h-0 ${
        isFullscreen ? 'fixed inset-3 z-50' : 'h-full min-h-[420px] lg:min-h-0'
      }`}
    >
      {/* Main Rounded Page Stage with Floating Pills */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="studio-card preview-stage relative flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden p-2.5 sm:p-3"
      >
        {/* Top Floating Controls Row — keeps pills clear of the full-page preview */}
        <div className="relative z-20 mb-2 flex shrink-0 flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFullscreen(!isFullscreen)}
              className="studio-btn flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1b2026]"
              aria-label={t(uiLanguage, 'fullscreen')}
              aria-pressed={isFullscreen}
              title={t(uiLanguage, 'fullscreen')}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => updateMargins({ showHandles: !active.margins.showHandles })}
              className={`studio-btn flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold ${
                active.margins.showHandles
                  ? 'bg-[#ecd66d] text-[#1b2026]'
                  : 'bg-white text-[#1b2026]'
              }`}
              aria-label={t(uiLanguage, 'showHandles')}
              aria-pressed={active.margins.showHandles}
              title={t(uiLanguage, 'showHandles')}
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t(uiLanguage, 'drawTip')}</span>
            </button>

            <button
              type="button"
              onClick={rewriteSeed}
              className="studio-btn flex h-8 w-8 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-full bg-white text-xs font-bold text-[#1b2026]"
              aria-label={t(uiLanguage, 'rewriteTip')}
              title={t(uiLanguage, 'rewriteTip')}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{t(uiLanguage, 'rewrite')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpreadMode((v) => {
                  const next = !v;
                  if (next && active.margins.showHandles) {
                    updateMargins({ showHandles: false });
                  }
                  return next;
                });
              }}
              className={`studio-btn hidden sm:flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold ${
                spreadMode
                  ? 'bg-[#2347a8] text-white'
                  : 'bg-white text-[#1b2026]'
              }`}
              aria-pressed={spreadMode}
              title={t(uiLanguage, 'spreadViewTip')}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{t(uiLanguage, 'spreadView')}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Compact Zoom Control */}
            <div className="flex items-center gap-0.5 rounded-full border-2 border-[#1e242b] bg-white px-1 py-0.5 shadow-[2px_2px_0px_#1e242b]">
              <button
                type="button"
                disabled={zoom <= 0.75}
                onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                aria-label={t(uiLanguage, 'zoomOut')}
                title={t(uiLanguage, 'zoomOut')}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#1b2026] hover:bg-[#ebe7dc] disabled:opacity-35 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title={t(uiLanguage, 'zoomReset')}
                className="min-w-[38px] rounded-full px-1 text-[10.5px] font-bold tabular-nums text-[#1b2026] hover:bg-[#ebe7dc] cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                disabled={zoom >= 2.5}
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                aria-label={t(uiLanguage, 'zoomIn')}
                title={t(uiLanguage, 'zoomIn')}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#1b2026] hover:bg-[#ebe7dc] disabled:opacity-35 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Quick Ink Pill (single-tap source of truth above preview) */}
            <div className="flex items-center gap-1.5 rounded-full border-2 border-[#1e242b] bg-white px-2 py-1 shadow-[2px_2px_0px_#1e242b]">
              {quickInks.map((c) => {
                const selected = active.typography.inkColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => updateTypography({ inkColor: c.hex })}
                    aria-label={uiLanguage === 'ar' ? c.nameAr : c.name}
                    aria-pressed={selected}
                    title={uiLanguage === 'ar' ? c.nameAr : c.name}
                    className={`h-4.5 w-4.5 rounded-full border-2 transition-transform cursor-pointer ${
                      selected
                        ? 'scale-115 border-[#1e242b] ring-2 ring-[#ecd66d]'
                        : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Size-Query Container: fits the entire page at 100%, scrolls cleanly when zoomed */}
        <div
          className={`relative flex flex-1 min-h-0 min-w-0 ${
            zoom > 1 ? 'items-start justify-center overflow-auto p-1' : 'items-center justify-center overflow-hidden'
          }`}
          style={{ containerType: 'size' }}
        >
          {/* Centered Live Canvas */}
          <motion.div
            animate={flipTick > 0 ? { opacity: [0.88, 1], scale: [0.992, 1], y: [4, 0] } : undefined}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              dragSide.current = null;
            }}
            onPointerLeave={() => {
              dragSide.current = null;
            }}
            style={{
              width: spreadMode
                ? `calc(min(100cqw, calc(100cqh * 1684 / 1188)) * ${zoom})`
                : `calc(min(100cqw, calc(100cqh * 840 / 1188)) * ${zoom})`,
              height: spreadMode
                ? `calc(min(100cqh, calc(100cqw * 1188 / 1684)) * ${zoom})`
                : `calc(min(100cqh, calc(100cqw * 1188 / 840)) * ${zoom})`,
            }}
            className="relative shrink-0 rounded-md border-2 border-[#1e242b]/80 bg-white shadow-[0_10px_24px_rgba(30,36,43,0.18)] select-none"
          >
            <canvas
              ref={canvasRef}
              className="absolute inset-0 block h-full w-full rounded-[4px]"
            />

          {/* Interactive draggable margin overlay */}
          {active.margins.showHandles && !spreadMode && (
            <div
              className="pointer-events-none absolute border-2 border-dashed border-[#2347a8]"
              style={{
                top: `${(boxPx.top / CANONICAL_PAGE_HEIGHT) * 100}%`,
                bottom: `${(boxPx.bottom / CANONICAL_PAGE_HEIGHT) * 100}%`,
                left: `${(boxPx.left / CANONICAL_PAGE_WIDTH) * 100}%`,
                right: `${(boxPx.right / CANONICAL_PAGE_WIDTH) * 100}%`,
              }}
            >
              <button
                type="button"
                data-margin-handle="true"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragSide.current = 'top';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    updateMargins({ top: Math.max(6, active.margins.top - 2) });
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    updateMargins({ top: Math.min(65, active.margins.top + 2) });
                  }
                }}
                aria-label={t(uiLanguage, 'dragTopMargin')}
                className="pointer-events-auto absolute -top-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] cursor-ns-resize"
              />
              <button
                type="button"
                data-margin-handle="true"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragSide.current = 'bottom';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    updateMargins({ bottom: Math.min(65, active.margins.bottom + 2) });
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    updateMargins({ bottom: Math.max(6, active.margins.bottom - 2) });
                  }
                }}
                aria-label={t(uiLanguage, 'dragBottomMargin')}
                className="pointer-events-auto absolute -bottom-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] cursor-ns-resize"
              />
              <button
                type="button"
                data-margin-handle="true"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragSide.current = 'left';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    updateMargins({ left: Math.max(6, active.margins.left - 2) });
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    updateMargins({ left: Math.min(65, active.margins.left + 2) });
                  }
                }}
                aria-label={t(uiLanguage, 'dragLeftMargin')}
                className="pointer-events-auto absolute top-1/2 -left-2.5 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] cursor-ew-resize"
              />
              <button
                type="button"
                data-margin-handle="true"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragSide.current = 'right';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    updateMargins({ right: Math.min(65, active.margins.right + 2) });
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    updateMargins({ right: Math.max(6, active.margins.right - 2) });
                  }
                }}
                aria-label={t(uiLanguage, 'dragRightMargin')}
                className="pointer-events-auto absolute top-1/2 -right-2.5 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] cursor-ew-resize"
              />
            </div>
          )}
        </motion.div>
        </div>
      </div>

      {/* Detached Bottom Pagination Dock Card */}
      <div className="studio-card flex shrink-0 flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={spreadMode ? activeSpreadIdx <= 0 : safeIndex <= 0}
            onClick={() => {
              if (spreadMode && activeSpreadIdx > 0) {
                setCurrentPage(spreads[activeSpreadIdx - 1].firstIndex + 1);
              } else {
                setCurrentPage(safeIndex);
              }
            }}
            className="studio-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#f3f1ea] hover:bg-[#ecd66d]"
            aria-label={t(uiLanguage, 'prevPage')}
            title={t(uiLanguage, 'prevPage')}
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>
          <span className="px-1.5 text-xs font-semibold text-[#1b2026] whitespace-nowrap">
            {spreadMode && activeSpread ? (
              <>
                {t(uiLanguage, 'pagesLabel')}{' '}
                <strong>{formatSpreadLabel(activeSpread)}</strong>{' '}
                {t(uiLanguage, 'of')} {pages.length}
              </>
            ) : (
              <>
                {t(uiLanguage, 'page')} <strong>{safeIndex + 1}</strong>{' '}
                {t(uiLanguage, 'of')} {pages.length}
              </>
            )}
          </span>
          <button
            type="button"
            disabled={
              spreadMode
                ? activeSpreadIdx >= spreads.length - 1
                : safeIndex >= pages.length - 1
            }
            onClick={() => {
              if (spreadMode && activeSpreadIdx < spreads.length - 1) {
                setCurrentPage(spreads[activeSpreadIdx + 1].firstIndex + 1);
              } else {
                setCurrentPage(safeIndex + 2);
              }
            }}
            className="studio-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#f3f1ea] hover:bg-[#ecd66d]"
            aria-label={t(uiLanguage, 'nextPage')}
            title={t(uiLanguage, 'nextPage')}
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>

        {/* Scrollable miniature page strip */}
        <div className="hidden sm:flex flex-1 items-center justify-center gap-1.5 overflow-x-auto px-1 py-0.5 min-w-0">
          {pages.map((p) => {
            const activePill = p.pageIndex === safeIndex;
            const isLeftPage = active.paper.category === 'mockup' && p.pageIndex % 2 === 1;
            return (
              <button
                key={p.pageIndex}
                type="button"
                onClick={() => setCurrentPage(p.pageIndex + 1)}
                title={`${t(uiLanguage, 'page')} ${p.pageIndex + 1}`}
                className={`relative h-9 w-7 shrink-0 rounded-[4px] border-2 transition-all cursor-pointer overflow-hidden ${
                  activePill
                    ? 'border-[#1e242b] bg-[#ecd66d] shadow-[1.5px_1.5px_0px_#1e242b] -translate-y-0.5'
                    : 'border-[#1e242b]/30 bg-[#eceae2] hover:border-[#1e242b]'
                }`}
              >
                {/* Tiny ruled lines icon indicating Right/Left facing page */}
                <span
                  className="absolute inset-x-1 top-1.5 bottom-1.5 flex flex-col justify-between opacity-50"
                  aria-hidden="true"
                >
                  <span className="h-px bg-[#1e242b]" />
                  <span className="h-px bg-[#1e242b]" />
                  <span className="h-px bg-[#1e242b]" />
                  <span className="h-px bg-[#1e242b]" />
                </span>
                <span
                  className={`absolute top-0 bottom-0 w-[2px] bg-[#1e242b]/45 ${
                    isLeftPage ? 'right-0' : 'left-0'
                  }`}
                />
                <span className="relative z-10 flex h-full w-full items-center justify-center text-[9.5px] font-extrabold text-[#1b2026]">
                  {p.pageIndex + 1}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={downloadingOne}
          onClick={handleDownloadThisPage}
          className="studio-btn flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#1b2026] shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{downloadingOne ? '…' : t(uiLanguage, 'thisPage')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {isFullscreen && (
        <div
          className="fixed inset-0 z-40 bg-[#1e242b]/45 backdrop-blur-xs"
          onClick={() => setFullscreen(false)}
        />
      )}
      {previewShell}
    </>
  );
};
