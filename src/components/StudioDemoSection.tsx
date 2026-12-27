import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';
import { RevealOnScroll } from './MotionPrimitives';

export interface DemoChapter {
  id: string;
  num: string;
  time: number;
  labelKey:
    | 'demoChapterDrop'
    | 'demoChapterFont'
    | 'demoChapterPaper'
    | 'demoChapterRealism'
    | 'demoChapterExport';
}

const DEFAULT_CHAPTERS: DemoChapter[] = [
  { id: 'drop', num: '01', time: 1.6, labelKey: 'demoChapterDrop' },
  { id: 'font', num: '02', time: 6.6, labelKey: 'demoChapterFont' },
  { id: 'paper', num: '03', time: 10.4, labelKey: 'demoChapterPaper' },
  { id: 'realism', num: '04', time: 20.8, labelKey: 'demoChapterRealism' },
  { id: 'export', num: '05', time: 25.9, labelKey: 'demoChapterExport' },
];

interface StudioDemoSectionProps {
  chapters?: DemoChapter[];
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const StudioDemoSection: React.FC<StudioDemoSectionProps> = ({
  chapters = DEFAULT_CHAPTERS,
}) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";

  const sectionRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Lazy-load the demo video when the section nears the viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || shouldLoadVideo) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setShouldLoadVideo(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadVideo(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoadVideo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoadVideo) return;

    const syncDuration = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(video.duration);
      }
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTimeUpdate = () => setCurrentTime(video.currentTime);
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    // Read duration immediately if metadata is already available
    if (video.readyState >= 1) {
      syncDuration();
    }

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', syncDuration);
    video.addEventListener('durationchange', syncDuration);
    document.addEventListener('fullscreenchange', onFsChange);

    // Explicitly trigger metadata fetch when src becomes active
    if (video.readyState === 0) {
      video.load();
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && hasInteracted) {
      video.play().catch(() => setIsPlaying(false));
    }

    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', syncDuration);
      video.removeEventListener('durationchange', syncDuration);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [shouldLoadVideo, hasInteracted]);

  const togglePlay = () => {
    setHasInteracted(true);
    if (!shouldLoadVideo) {
      setShouldLoadVideo(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const handleRestart = () => {
    setHasInteracted(true);
    if (!shouldLoadVideo) {
      setShouldLoadVideo(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.play().catch(() => {});
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const nextTime = Number(e.target.value);
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const jumpToChapter = (time: number) => {
    setHasInteracted(true);
    if (!shouldLoadVideo) {
      setShouldLoadVideo(true);
    }
    const video = videoRef.current;
    if (!video) return;
    const clamped = duration && duration > 0 ? Math.min(time, Math.max(0, duration - 1)) : time;
    video.currentTime = clamped;
    setCurrentTime(clamped);
    video.play().catch(() => {});
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen errors on restricted browsers
    }
  };

  const activeChapterId = (() => {
    let active = chapters[0]?.id;
    for (const ch of chapters) {
      if (currentTime + 0.3 >= ch.time) active = ch.id;
    }
    return active;
  })();

  const hasDuration = duration !== null && duration > 0;
  const progressPct = hasDuration ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <section
      ref={sectionRef}
      id="demo"
      className="relative z-10 scroll-mt-20 mx-auto w-full max-w-5xl px-4 sm:px-6 pb-12"
    >
      <RevealOnScroll className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div className="space-y-1">
          <div
            className="text-xl font-semibold text-[#2347a8]"
            style={{ fontFamily: accentFont }}
          >
            {t(uiLanguage, 'demoKicker')}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026]">
            {t(uiLanguage, 'demoTitle')}
          </h2>
          <p className="max-w-2xl text-sm text-[#5c636d]">
            {t(uiLanguage, 'demoDesc')}
          </p>
        </div>
      </RevealOnScroll>

      <RevealOnScroll delay={0.06}>
        <div
          ref={containerRef}
          className={`studio-card overflow-hidden bg-[#f7f5f0] ${
            isFullscreen ? 'flex flex-col justify-center bg-[#14181d] rounded-none border-0' : ''
          }`}
        >
          {/* Browser Chrome Header */}
          {!isFullscreen && (
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#1e242b] bg-[#ebe7da] px-3.5 py-2">
              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full border border-[#1e242b]/40 bg-[#e46c5c]" />
                <span className="h-2.5 w-2.5 rounded-full border border-[#1e242b]/40 bg-[#ecd66d]" />
                <span className="h-2.5 w-2.5 rounded-full border border-[#1e242b]/40 bg-[#3a966b]" />
              </div>

              <div
                dir="ltr"
                className="flex items-center gap-1.5 rounded-full border border-[#1e242b]/25 bg-white px-3 py-0.5 text-[11px] font-bold text-[#454b54]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#245c43]" />
                <span>inkcraft.app/studio</span>
              </div>

              <span className="rounded-full border border-[#1e242b] bg-[#ecd66d] px-2.5 py-0.5 text-[10px] font-extrabold text-[#1b2026] shrink-0">
                {t(uiLanguage, 'demoBadge')}
              </span>
            </div>
          )}

          {/* 16:9 Studio Demo Video Surface */}
          <div className="relative aspect-video w-full bg-[#ebe7dc] overflow-hidden">
            <video
              ref={videoRef}
              src={shouldLoadVideo ? '/demo/studio-demo.mp4' : undefined}
              poster="/demo/studio-demo-poster.jpg"
              muted
              loop
              playsInline
              preload={shouldLoadVideo ? 'metadata' : 'none'}
              onClick={togglePlay}
              className="block h-full w-full object-cover cursor-pointer"
            />

            {/* Subtle Center Play Indicator when paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label={t(uiLanguage, 'demoPlay')}
                className="absolute inset-0 flex items-center justify-center bg-[#14181d]/22 transition-colors hover:bg-[#14181d]/30 cursor-pointer"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[3px_3px_0px_#1e242b] transition-transform hover:scale-105">
                  <Play className="h-7 w-7 fill-current ms-1" />
                </span>
              </button>
            )}
          </div>

          {/* Playback Controls Bar */}
          <div className="flex flex-col gap-3 border-t-2 border-[#1e242b] bg-[#f7f5f0] px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? t(uiLanguage, 'demoPause') : t(uiLanguage, 'demoPlay')}
                className="studio-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ecd66d] text-[#1b2026]"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ms-0.5" />}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                aria-label={t(uiLanguage, 'demoRestart')}
                title={t(uiLanguage, 'demoRestart')}
                className="studio-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1b2026]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <div className="flex flex-1 items-center gap-2 min-w-0">
                <span
                  dir="ltr"
                  className="text-[11px] font-bold tabular-nums text-[#454b54] shrink-0"
                >
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={hasDuration ? duration : 1}
                  step={0.1}
                  value={hasDuration ? Math.min(currentTime, duration) : 0}
                  disabled={!hasDuration}
                  onChange={handleSeek}
                  aria-label={t(uiLanguage, 'demoSeek')}
                  className="studio-slider flex-1"
                  style={{ '--pct': `${progressPct}%` } as React.CSSProperties}
                />
                <span
                  dir="ltr"
                  className="text-[11px] font-bold tabular-nums text-[#5c636d] shrink-0 min-w-[2.2rem] text-end"
                >
                  {hasDuration ? formatTime(duration) : '—:—'}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={t(uiLanguage, 'fullscreen')}
                title={t(uiLanguage, 'fullscreen')}
                className="studio-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1b2026]"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Clickable Chapter Jump Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {chapters.map((ch) => {
                const isActive = (hasInteracted || currentTime > 0) && activeChapterId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => jumpToChapter(ch.time)}
                    className={`hero-pill flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      isActive
                        ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[1.5px_1.5px_0px_#1e242b]'
                        : 'border-[#1e242b]/25 bg-white text-[#454b54] hover:border-[#1e242b] hover:text-[#1b2026]'
                    }`}
                  >
                    <span dir="ltr" className="text-[10px] font-extrabold text-[#2347a8]">
                      {ch.num}
                    </span>
                    <span>{t(uiLanguage, ch.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </RevealOnScroll>
    </section>
  );
};
