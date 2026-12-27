import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookOpen,
  Check,
  Crop,
  Download,
  Eraser,
  Lock,
  PenTool,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  SunMedium,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, MM_TO_PX } from '../data/catalog';
import { t } from '../data/i18n';
import {
  canvasToGlyphEntry,
  downloadDataUrl,
  drawGlyphWord,
  extractGlyphsFromTemplateImage,
  generateTemplateSheetDataUrl,
  loadHtmlImage,
  measureGlyphWord,
  preloadGlyphSetImages,
  rotateImageDataUrl,
  SHEET_1_CHARS,
  SHEET_2_CHARS,
} from '../engine/glyphEngine';
import {
  applyLineGridAdjustments,
  cropImageDataUrlToBounds,
  detectPageGeometryFromImage,
  evalRuledLineSlope,
  evalRuledLineY,
} from '../engine/lineDetector';
import {
  clampQuadPoint,
  defaultPerspectiveQuad,
} from '../engine/quadWarp';
import { createSeededRng } from '../engine/prng';
import { useStudioStore } from '../store/useStudioStore';
import type {
  CustomMockup,
  GlyphEntry,
  GlyphSet,
  HandwritingFace,
  PaperBounds,
  PaperLineGrid,
  PerspectiveQuad,
  PhotoLightingProfile,
} from '../types/studio';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compact reusable Signature Pad that saves a monochrome alpha-mask PNG
 * locally so [[signature]] automatically adopts any Ink color.
 */
const SignaturePadCard: React.FC<{ uiLanguage: 'en' | 'ar' }> = ({ uiLanguage }) => {
  const signatureDataUrl = useStudioStore((s) => s.signatureDataUrl);
  const setSignatureDataUrl = useStudioStore((s) => s.setSignatureDataUrl);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [hasStroke, setHasStroke] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = getPt(e);
    setHasStroke(true);
    setSavedToast(false);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d')!;
    const pt = getPt(e);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHasStroke(false);
    setSavedToast(false);
  };

  const saveSignature = () => {
    const c = canvasRef.current;
    if (!c || !hasStroke) return;
    const ctx = c.getContext('2d')!;
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return;
    const pad = 10;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d')!.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
    setSignatureDataUrl(out.toDataURL('image/png'));
    setSavedToast(true);
  };

  return (
    <div className="rounded-xl border-2 border-[#1e242b] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-[#1b2026]">
            {t(uiLanguage, 'signatureTitle')}
          </div>
          <p className="text-[11px] text-[#5c636d]">
            {t(uiLanguage, 'signatureDesc')}
          </p>
        </div>
        {signatureDataUrl && (
          <div className="flex items-center gap-2 rounded-lg border border-[#1e242b]/20 bg-[#f7f5f0] px-2 py-1">
            <img
              src={signatureDataUrl}
              alt="Saved signature"
              className="h-7 max-w-[110px] object-contain"
            />
            <button
              type="button"
              onClick={() => setSignatureDataUrl(undefined)}
              className="rounded border border-[#1e242b]/25 bg-white p-0.5 text-[#a12a2a] hover:bg-red-50 cursor-pointer"
              aria-label={t(uiLanguage, 'customDeleteItem')}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      <canvas
        ref={canvasRef}
        width={520}
        height={130}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerLeave={handleUp}
        className="w-full touch-none rounded-lg border-2 border-dashed border-[#1e242b]/35 bg-[#faf9f5] cursor-crosshair"
        style={{ height: 96 }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold text-[#5c636d]">
          {savedToast ? t(uiLanguage, 'signatureSaved') : t(uiLanguage, 'signatureTagHint')}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearPad}
            className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1 text-xs font-bold text-[#1b2026]"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{t(uiLanguage, 'customClear')}</span>
          </button>
          <button
            type="button"
            disabled={!hasStroke}
            onClick={saveSignature}
            className="studio-btn flex items-center gap-1 bg-[#245c43] px-3 py-1 text-xs font-bold text-white disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{t(uiLanguage, 'signatureSave')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Interactive single-letter drawing pad used inside the Custom Font tab.
 */
const GlyphDrawPad: React.FC<{
  char: string;
  variantIndex: number;
  existing?: GlyphEntry;
  onSave: (entry: GlyphEntry) => void;
  onClear: () => void;
  onNudge: (delta: number) => void;
  onClose: () => void;
  uiLanguage: 'en' | 'ar';
}> = ({ char, variantIndex, existing, onSave, onClear, onNudge, onClose, uiLanguage }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [hasStroke, setHasStroke] = useState(Boolean(existing));

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (existing?.dataUrl) {
      loadHtmlImage(existing.dataUrl).then((img) => {
        if (!img || !canvasRef.current) return;
        const tctx = canvasRef.current.getContext('2d')!;
        tctx.clearRect(0, 0, c.width, c.height);
        const scale = Math.min((c.width * 0.65) / img.width, (c.height * 0.65) / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        tctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      });
    }
  }, [char, variantIndex, existing?.dataUrl]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPos(e);
    lastPtRef.current = pt;
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.fillStyle = '#1b2026';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    setHasStroke(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const pt = getPos(e);
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.strokeStyle = '#1b2026';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    setHasStroke(false);
  };

  const saveCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const entry = canvasToGlyphEntry(c, char);
    if (entry) {
      if (existing?.baselineNudge) entry.baselineNudge = existing.baselineNudge;
      onSave(entry);
    } else {
      onClear();
    }
    onClose();
  };

  return (
    <div className="rounded-xl border-2 border-[#1e242b] bg-white p-3.5 shadow-[4px_4px_0px_#1e242b]">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border-2 border-[#1e242b] bg-[#ecd66d] px-2 text-base font-extrabold text-[#1b2026]">
            {char}
          </span>
          <span className="text-xs font-bold text-[#5c636d]">
            {variantIndex === 1 ? 'Variant 2' : 'Primary'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-[#5c636d] hover:bg-[#ebe7dc] cursor-pointer"
          aria-label="Close draw pad"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-[240px] overflow-hidden rounded-xl border-2 border-[#1e242b] bg-[#fdfcf8]">
        {/* Baseline guide */}
        <div
          className="pointer-events-none absolute left-2 right-2 border-t-2 border-dashed border-[#2347a8]/45"
          style={{ top: '72%' }}
        />
        <canvas
          ref={canvasRef}
          width={240}
          height={240}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="block h-[220px] w-full touch-none cursor-crosshair"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={clearCanvas}
            className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{t(uiLanguage, 'customClear')}</span>
          </button>
          {existing && (
            <>
              <button
                type="button"
                onClick={() => onNudge(-0.04)}
                title={t(uiLanguage, 'customNudgeUp')}
                className="studio-btn bg-white p-1.5 text-[#1b2026]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNudge(0.04)}
                title={t(uiLanguage, 'customNudgeDown')}
                className="studio-btn bg-white p-1.5 text-[#1b2026]"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={saveCanvas}
          disabled={!hasStroke && !existing}
          className="studio-btn flex items-center gap-1 bg-[#245c43] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-45"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{t(uiLanguage, 'save')}</span>
        </button>
      </div>
    </div>
  );
};

/**
 * Live analysis preview for Custom Page (Notebook Mockup) showing:
 * - Detected paper boundary (amber dashed)
 * - Detected curved ruled lines (emerald)
 * - Writable margin box (blue dashed)
 * - Sample handwriting aligned to the curved lines with lighting-matched ink blending
 */
const MockupAnalysisPreview: React.FC<{
  photoDataUrl: string;
  isLined: boolean;
  lineGrid: PaperLineGrid | null;
  paperBounds: PaperBounds | null;
  lighting: PhotoLightingProfile | null;
  inkBlendStrength: number;
  margins: { top: number; right: number; bottom: number; left: number };
  label: string;
  uiLanguage: 'en' | 'ar';
  quad?: PerspectiveQuad | null;
  showQuadHandles?: boolean;
  onQuadChange?: (next: PerspectiveQuad) => void;
}> = ({
  photoDataUrl,
  isLined,
  lineGrid,
  paperBounds,
  lighting,
  inkBlendStrength,
  margins,
  label,
  uiLanguage,
  quad,
  showQuadHandles,
  onQuadChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragCornerRef = useRef<keyof PerspectiveQuad | null>(null);

  const handleQuadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragCornerRef.current || !wrapRef.current || !onQuadChange || !quad) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const nextPt = clampQuadPoint({
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    });
    onQuadChange({
      ...quad,
      [dragCornerRef.current]: nextPt,
    });
  };

  useEffect(() => {
    let active = true;
    loadHtmlImage(photoDataUrl).then((img) => {
      if (!active || !img || !canvasRef.current) return;
      const c = canvasRef.current;
      const ctx = c.getContext('2d')!;
      const W = c.width;
      const H = c.height;
      ctx.clearRect(0, 0, W, H);

      // Cover-fit identical to drawPaperBackground
      const imgRatio = img.width / img.height;
      const pageRatio = W / H;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (imgRatio > pageRatio) {
        sw = img.height * pageRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / pageRatio;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);

      const scaleX = W / CANONICAL_PAGE_WIDTH;
      const scaleY = H / CANONICAL_PAGE_HEIGHT;

      // 1. Detected paper clip boundary (subtle amber outline)
      if (paperBounds) {
        ctx.save();
        ctx.strokeStyle = 'rgba(217, 138, 22, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(
          paperBounds.left * W,
          paperBounds.top * H,
          (1 - paperBounds.left - paperBounds.right) * W,
          (1 - paperBounds.top - paperBounds.bottom) * H
        );
        ctx.restore();
      }

      // 2. Detected curved ruled lines
      if (isLined && lineGrid && lineGrid.lines.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(36, 92, 67, 0.65)';
        ctx.lineWidth = 1.25;
        for (const ln of lineGrid.lines) {
          ctx.beginPath();
          const steps = 12;
          for (let i = 0; i <= steps; i++) {
            const cx = (CANONICAL_PAGE_WIDTH * i) / steps;
            const cy = evalRuledLineY(lineGrid, ln, cx, false);
            if (i === 0) ctx.moveTo(cx * scaleX, cy * scaleY);
            else ctx.lineTo(cx * scaleX, cy * scaleY);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Live sample handwriting aligned directly to the curved lines with lighting-matched ink
      const leftPx = margins.left * MM_TO_PX;
      const rightPx = CANONICAL_PAGE_WIDTH - margins.right * MM_TO_PX;
      const topPx = margins.top * MM_TO_PX;
      const midX = (leftPx + rightPx) / 2;

      const darkness = lighting?.darkness ?? 0.18;
      const inkAlpha = Math.max(0.65, Math.min(0.92, 0.9 - darkness * 0.15 * inkBlendStrength));
      const blurPx = (0.28 + darkness * 0.35) * inkBlendStrength;

      const sampleLines =
        uiLanguage === 'ar'
          ? ['معاينة سطر بخط اليد', 'الخط يتابع انحناء السطور']
          : ['Sample handwritten line', 'Follows page curve & tilt'];

      if (isLined && lineGrid && lineGrid.lines.length >= 2) {
        const startIdx = Math.max(
          0,
          lineGrid.lines.findIndex((ln) => ln.yMid >= topPx + 6)
        );
        ctx.save();
        if (paperBounds) {
          ctx.beginPath();
          ctx.rect(
            paperBounds.left * W,
            paperBounds.top * H,
            (1 - paperBounds.left - paperBounds.right) * W,
            (1 - paperBounds.top - paperBounds.bottom) * H
          );
          ctx.clip();
        }
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = inkAlpha;
        ctx.filter = `blur(${blurPx.toFixed(2)}px)`;
        ctx.fillStyle = '#193b8f';
        const fontSizePx = Math.max(7, Math.min(13, lineGrid.avgSpacing * 0.68 * scaleY));
        ctx.font = `600 ${fontSizePx.toFixed(1)}px ${uiLanguage === 'ar' ? "'Amiri', serif" : "'Caveat', cursive"}`;
        ctx.direction = uiLanguage === 'ar' ? 'rtl' : 'ltr';
        ctx.textAlign = 'center';

        sampleLines.forEach((txt, idx) => {
          const ln = lineGrid.lines[Math.min(lineGrid.lines.length - 1, startIdx + idx)];
          if (!ln) return;
          const cy = evalRuledLineY(lineGrid, ln, midX, false) + lineGrid.baselineOffsetPx;
          const slope = evalRuledLineSlope(lineGrid, ln, midX, false);
          ctx.save();
          ctx.translate(midX * scaleX, cy * scaleY);
          ctx.rotate(Math.atan(slope));
          ctx.fillText(txt, 0, 0);
          ctx.restore();
        });
        ctx.filter = 'none';
        ctx.restore();
      }

      // 4. Overlay writable margin box
      const left = leftPx * scaleX;
      const top = topPx * scaleY;
      const right = rightPx * scaleX;
      const bottom = H - margins.bottom * MM_TO_PX * scaleY;
      ctx.save();
      ctx.strokeStyle = '#2347a8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(left, top, Math.max(20, right - left), Math.max(20, bottom - top));
      ctx.restore();
    });
    return () => {
      active = false;
    };
  }, [photoDataUrl, isLined, lineGrid, paperBounds, lighting, inkBlendStrength, margins, uiLanguage]);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        ref={wrapRef}
        onPointerMove={handleQuadPointerMove}
        onPointerUp={() => {
          dragCornerRef.current = null;
        }}
        onPointerLeave={() => {
          dragCornerRef.current = null;
        }}
        className="relative overflow-hidden rounded-xl border-2 border-[#1e242b] bg-white shadow-[3px_3px_0px_#1e242b] select-none"
      >
        <canvas ref={canvasRef} width={250} height={354} className="block h-[240px] w-auto sm:h-[290px]" />
        {showQuadHandles && quad && onQuadChange && (
          <>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <polygon
                points={`${quad.tl.x * 100},${quad.tl.y * 100} ${quad.tr.x * 100},${quad.tr.y * 100} ${quad.br.x * 100},${quad.br.y * 100} ${quad.bl.x * 100},${quad.bl.y * 100}`}
                fill="rgba(35, 71, 168, 0.12)"
                stroke="#2347a8"
                strokeWidth="1.4"
                strokeDasharray="3 2"
              />
            </svg>
            {(['tl', 'tr', 'br', 'bl'] as const).map((key) => {
              const pt = quad[key];
              return (
                <button
                  key={key}
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragCornerRef.current = key;
                  }}
                  aria-label={`Drag ${key.toUpperCase()} corner`}
                  className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] shadow cursor-move touch-none"
                  style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                />
              );
            })}
          </>
        )}
      </div>
      <span className="text-[11px] font-bold text-[#5c636d]">{label}</span>
    </div>
  );
};

/**
 * Live sample sentence preview rendered with the user's Glyph Set.
 */
const GlyphSamplePreview: React.FC<{ glyphSet: GlyphSet; inkColor: string }> = ({
  glyphSet,
  inkColor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    preloadGlyphSetImages(glyphSet).then(() => {
      if (active) setTick((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [glyphSet]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);

    // Subtle ruled paper lines
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(35, 71, 168, 0.2)';
    ctx.lineWidth = 1;
    for (const y of [48, 92]) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(c.width - 14, y);
      ctx.stroke();
    }

    const lines = ['The quick brown fox jumps!', 'Over 123 lazy dogs.'];
    const fontSize = 27;
    const rng = createSeededRng(1042);
    ctx.font = `400 ${fontSize}px 'Caveat', cursive`;
    ctx.fillStyle = inkColor;

    lines.forEach((lineText, idx) => {
      const words = lineText.split(' ');
      let x = 20;
      const y = idx === 0 ? 46 : 90;
      for (const word of words) {
        const w = measureGlyphWord(word, ctx, fontSize, 0.5, glyphSet);
        drawGlyphWord(ctx, word, x, y, fontSize, 0.5, inkColor, 0.94, false, glyphSet, rng, 1.4);
        x += w + fontSize * 0.34;
      }
    });
  }, [glyphSet, inkColor, tick]);

  return (
    <canvas
      ref={canvasRef}
      width={520}
      height={112}
      className="w-full rounded-xl border-2 border-[#1e242b] bg-[#fffdf8]"
    />
  );
};

export const CustomStudioModal: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const isOpen = useStudioStore((s) => s.isCustomOpen);
  const activeTab = useStudioStore((s) => s.customModalTab);
  const setCustomOpen = useStudioStore((s) => s.setCustomOpen);

  const customMockups = useStudioStore((s) => s.customMockups);
  const addCustomMockup = useStudioStore((s) => s.addCustomMockup);
  const updateCustomMockup = useStudioStore((s) => s.updateCustomMockup);
  const deleteCustomMockup = useStudioStore((s) => s.deleteCustomMockup);
  const selectCustomMockup = useStudioStore((s) => s.selectCustomMockup);

  const customFaces = useStudioStore((s) => s.customFaces);
  const addCustomFace = useStudioStore((s) => s.addCustomFace);
  const updateCustomFace = useStudioStore((s) => s.updateCustomFace);
  const deleteCustomFace = useStudioStore((s) => s.deleteCustomFace);
  const selectFace = useStudioStore((s) => s.selectFace);

  // --- Custom Page (Notebook Mockup) State ---
  const [editingMockupId, setEditingMockupId] = useState<string | null>(null);
  const [mockupName, setMockupName] = useState('');
  const [rightPhoto, setRightPhoto] = useState<string | null>(null);
  const [leftPhoto, setLeftPhoto] = useState<string | null>(null);
  const [isLined, setIsLined] = useState(true);
  const [swapSides, setSwapSides] = useState(false);
  const [rightGrid, setRightGrid] = useState<PaperLineGrid | null>(null);
  const [leftGrid, setLeftGrid] = useState<PaperLineGrid | null>(null);
  const [rightBounds, setRightBounds] = useState<PaperBounds | null>(null);
  const [leftBounds, setLeftBounds] = useState<PaperBounds | null>(null);
  const [rightQuad, setRightQuad] = useState<PerspectiveQuad | null>(null);
  const [leftQuad, setLeftQuad] = useState<PerspectiveQuad | null>(null);
  const [showQuadHandles, setShowQuadHandles] = useState(false);
  const [rightLighting, setRightLighting] = useState<PhotoLightingProfile | null>(null);
  const [leftLighting, setLeftLighting] = useState<PhotoLightingProfile | null>(null);
  const [lineOffsetPx, setLineOffsetPx] = useState(0);
  const [lineTiltDeg, setLineTiltDeg] = useState(0);
  const [inkBlendStrength, setInkBlendStrength] = useState(1.0);
  const [autoCropApplied, setAutoCropApplied] = useState(false);
  const [pageMargins, setPageMargins] = useState({ top: 26, right: 20, bottom: 24, left: 20 });
  const skipNextAutoMarginRef = useRef(false);
  const rightInputRef = useRef<HTMLInputElement | null>(null);
  const leftInputRef = useRef<HTMLInputElement | null>(null);

  // --- Custom Font (Handwriting Face) State ---
  const [editingFaceId, setEditingFaceId] = useState<string | null>(null);
  const [fontName, setFontName] = useState('');
  const [captureMode, setCaptureMode] = useState<'print' | 'draw'>('print');
  const [glyphs, setGlyphs] = useState<Record<string, GlyphEntry[]>>({});
  const [activeSheetTab, setActiveSheetTab] = useState<1 | 2>(1);
  const [selectedCell, setSelectedCell] = useState<{ char: string; variantIndex: number } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [extractStatus, setExtractStatus] = useState<string | null>(null);
  const [previewInk, setPreviewInk] = useState('#193b8f');
  const sheet1InputRef = useRef<HTMLInputElement | null>(null);
  const sheet2InputRef = useRef<HTMLInputElement | null>(null);

  const glyphSet = useMemo<GlyphSet>(
    () => ({ glyphs, fallbackFamily: "'Caveat', cursive" }),
    [glyphs]
  );

  // Auto-detect paper bounds, lighting profile, curved ruled lines, and smart margins
  useEffect(() => {
    if (!rightPhoto) {
      setRightGrid(null);
      setRightBounds(null);
      setRightLighting(null);
      return;
    }
    let alive = true;
    loadHtmlImage(rightPhoto).then((img) => {
      if (!alive || !img) return;
      const geo = detectPageGeometryFromImage(img, rightPhoto);
      setRightGrid(geo.lineGrid);
      setRightBounds(geo.paperBounds);
      setRightLighting(geo.lighting);
      if (skipNextAutoMarginRef.current) {
        skipNextAutoMarginRef.current = false;
      } else {
        setPageMargins(geo.suggestedMarginsMm);
      }
    });
    return () => {
      alive = false;
    };
  }, [rightPhoto]);

  useEffect(() => {
    if (!leftPhoto) {
      setLeftGrid(null);
      setLeftBounds(null);
      setLeftLighting(null);
      return;
    }
    let alive = true;
    loadHtmlImage(leftPhoto).then((img) => {
      if (!alive || !img) return;
      const geo = detectPageGeometryFromImage(img, leftPhoto);
      setLeftGrid(geo.lineGrid);
      setLeftBounds(geo.paperBounds);
      setLeftLighting(geo.lighting);
    });
    return () => {
      alive = false;
    };
  }, [leftPhoto]);

  const adjustedRightGrid = useMemo(
    () => applyLineGridAdjustments(rightGrid, lineOffsetPx, lineTiltDeg),
    [rightGrid, lineOffsetPx, lineTiltDeg]
  );
  const adjustedLeftGrid = useMemo(
    () => applyLineGridAdjustments(leftGrid, lineOffsetPx, lineTiltDeg),
    [leftGrid, lineOffsetPx, lineTiltDeg]
  );

  if (!isOpen) return null;

  const coreCapturedCount = SHEET_1_CHARS.filter((ch) => (glyphs[ch]?.length ?? 0) > 0).length;
  const variantCapturedCount = SHEET_2_CHARS.filter((ch) => {
    const isVariant = SHEET_2_CHARS.indexOf(ch) >= 10;
    return isVariant ? (glyphs[ch]?.length ?? 0) >= 2 : (glyphs[ch]?.length ?? 0) >= 1;
  }).length;

  const resetMockupForm = () => {
    setEditingMockupId(null);
    setMockupName('');
    setRightPhoto(null);
    setLeftPhoto(null);
    setIsLined(true);
    setSwapSides(false);
    setRightGrid(null);
    setLeftGrid(null);
    setRightBounds(null);
    setLeftBounds(null);
    setRightQuad(null);
    setLeftQuad(null);
    setShowQuadHandles(false);
    setRightLighting(null);
    setLeftLighting(null);
    setLineOffsetPx(0);
    setLineTiltDeg(0);
    setInkBlendStrength(1.0);
    setAutoCropApplied(false);
    setPageMargins({ top: 26, right: 20, bottom: 24, left: 20 });
  };

  const loadMockupForEdit = (m: CustomMockup) => {
    skipNextAutoMarginRef.current = true;
    setEditingMockupId(m.id);
    setMockupName(m.name);
    setRightPhoto(m.rightPhotoDataUrl);
    setLeftPhoto(m.leftPhotoDataUrl ?? null);
    setIsLined(m.isLined);
    setSwapSides(Boolean(m.swapSides));
    setRightBounds(m.rightPaperBounds ?? null);
    setLeftBounds(m.leftPaperBounds ?? null);
    setRightQuad(m.rightQuad ?? null);
    setLeftQuad(m.leftQuad ?? null);
    setShowQuadHandles(Boolean(m.rightQuad || m.leftQuad));
    setRightLighting(m.rightLighting ?? null);
    setLeftLighting(m.leftLighting ?? null);
    setLineOffsetPx(m.lineOffsetPx ?? 0);
    setLineTiltDeg(m.lineTiltDeg ?? 0);
    setInkBlendStrength(m.inkBlendStrength ?? 1.0);
    setAutoCropApplied(Boolean(m.autoCropToPaper));
    setPageMargins({
      top: m.margins?.top ?? 26,
      right: m.margins?.right ?? 20,
      bottom: m.margins?.bottom ?? 24,
      left: m.margins?.left ?? 20,
    });
  };

  const handleCropToPaper = async () => {
    if (!rightPhoto || !rightBounds) return;
    const croppedR = await cropImageDataUrlToBounds(rightPhoto, rightBounds);
    setRightPhoto(croppedR);
    if (leftPhoto && leftBounds) {
      const croppedL = await cropImageDataUrlToBounds(leftPhoto, leftBounds);
      setLeftPhoto(croppedL);
    }
    setLineOffsetPx(0);
    setLineTiltDeg(0);
    setAutoCropApplied(true);
  };

  const handleRedetectLines = async () => {
    if (!rightPhoto) return;
    const imgR = await loadHtmlImage(rightPhoto);
    if (imgR) {
      const geoR = detectPageGeometryFromImage(imgR, `${rightPhoto}#r${Date.now()}`);
      setRightGrid(geoR.lineGrid);
      setRightBounds(geoR.paperBounds);
      setRightLighting(geoR.lighting);
      setPageMargins(geoR.suggestedMarginsMm);
      setLineOffsetPx(0);
      setLineTiltDeg(0);
    }
    if (leftPhoto) {
      const imgL = await loadHtmlImage(leftPhoto);
      if (imgL) {
        const geoL = detectPageGeometryFromImage(imgL, `${leftPhoto}#l${Date.now()}`);
        setLeftGrid(geoL.lineGrid);
        setLeftBounds(geoL.paperBounds);
        setLeftLighting(geoL.lighting);
      }
    }
  };

  const handleSaveMockup = () => {
    if (!rightPhoto) return;
    const id = editingMockupId ?? `cm_${Date.now().toString(36)}`;
    const mockup: CustomMockup = {
      id,
      name: mockupName.trim() || `My Notebook ${customMockups.length + 1}`,
      createdAt: Date.now(),
      rightPhotoDataUrl: rightPhoto,
      leftPhotoDataUrl: leftPhoto ?? undefined,
      isLined,
      rightLineGrid: isLined ? rightGrid : null,
      leftLineGrid: isLined ? leftGrid : null,
      rightPaperBounds: rightBounds,
      leftPaperBounds: leftBounds,
      rightQuad: showQuadHandles ? rightQuad : null,
      leftQuad: showQuadHandles ? leftQuad : null,
      rightLighting,
      leftLighting,
      margins: pageMargins,
      swapSides,
      lineOffsetPx,
      lineTiltDeg,
      inkBlendStrength,
      autoCropToPaper: autoCropApplied,
    };
    if (editingMockupId) {
      updateCustomMockup(mockup);
      selectCustomMockup(mockup.id);
    } else {
      addCustomMockup(mockup);
    }
    resetMockupForm();
    setCustomOpen(false);
  };

  const handleUploadPagePhoto = async (side: 'right' | 'left', file?: File) => {
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    if (side === 'right') setRightPhoto(url);
    else setLeftPhoto(url);
  };

  const handleRotate = async (side: 'right' | 'left') => {
    const src = side === 'right' ? rightPhoto : leftPhoto;
    if (!src) return;
    const rotated = await rotateImageDataUrl(src, 90);
    if (side === 'right') setRightPhoto(rotated);
    else setLeftPhoto(rotated);
  };

  const resetFontForm = () => {
    setEditingFaceId(null);
    setFontName('');
    setGlyphs({});
    setSelectedCell(null);
    setExtractStatus(null);
  };

  const loadFaceForEdit = (face: HandwritingFace) => {
    if (!face.glyphSet) return;
    setEditingFaceId(face.id);
    setFontName(face.name);
    setGlyphs(structuredClone(face.glyphSet.glyphs));
    setSelectedCell(null);
    setExtractStatus(null);
  };

  const handleUploadTemplate = async (sheetIndex: 1 | 2, file?: File) => {
    if (!file) return;
    setIsAnalyzing(true);
    setExtractStatus(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadHtmlImage(dataUrl);
      if (!img) throw new Error('Could not decode image');
      const result = extractGlyphsFromTemplateImage(img, sheetIndex);
      setGlyphs((prev) => {
        const next = { ...prev };
        for (const [ch, entries] of Object.entries(result.glyphs)) {
          if (sheetIndex === 1) {
            const existingVar2 = next[ch]?.[1];
            next[ch] = existingVar2 ? [entries[0], existingVar2] : [entries[0]];
          } else {
            const isVariantChar = SHEET_2_CHARS.indexOf(ch) >= 10;
            if (isVariantChar && next[ch]?.[0]) {
              next[ch] = [next[ch][0], entries[0]];
            } else {
              next[ch] = [entries[0]];
            }
          }
        }
        return next;
      });
      setExtractStatus(
        `Extracted ${result.count} letters${
          result.markersFound
            ? ' (auto-aligned with corner markers).'
            : ' (corner markers not clearly visible — please review any tilted boxes).'
        }`
      );
      setActiveSheetTab(sheetIndex);
    } catch {
      setExtractStatus('Could not analyze that photo. Try brighter lighting with all 4 corner squares visible.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveGlyph = (char: string, variantIndex: number, entry: GlyphEntry) => {
    setGlyphs((prev) => {
      const arr = [...(prev[char] ?? [])];
      if (variantIndex === 1 && arr.length === 0) {
        arr.push(entry);
      } else {
        arr[variantIndex] = entry;
      }
      return { ...prev, [char]: arr };
    });
  };

  const handleClearGlyph = (char: string, variantIndex: number) => {
    setGlyphs((prev) => {
      const arr = [...(prev[char] ?? [])];
      if (variantIndex === 1) {
        arr.splice(1, 1);
      } else if (arr.length > 1) {
        arr.shift();
      } else {
        delete prev[char];
        return { ...prev };
      }
      if (arr.length === 0) {
        const next = { ...prev };
        delete next[char];
        return next;
      }
      return { ...prev, [char]: arr };
    });
  };

  const handleNudgeGlyph = (char: string, variantIndex: number, delta: number) => {
    setGlyphs((prev) => {
      const arr = [...(prev[char] ?? [])];
      const item = arr[variantIndex];
      if (!item) return prev;
      arr[variantIndex] = {
        ...item,
        baselineNudge: Math.max(-0.3, Math.min(0.3, (item.baselineNudge ?? 0) + delta)),
      };
      return { ...prev, [char]: arr };
    });
  };

  const handleSaveFace = () => {
    if (Object.keys(glyphs).length === 0) return;
    const id = editingFaceId ?? `cf_${Date.now().toString(36)}`;
    const name = fontName.trim() || `My Handwriting ${customFaces.length + 1}`;
    const face: HandwritingFace = {
      id,
      name,
      family: "'Caveat', cursive",
      script: 'latin',
      sampleText: 'The quick brown fox jumps!',
      realism: 5,
      defaultSize: 28,
      lineHeightFactor: 1.38,
      isCustom: true,
      glyphSet: {
        glyphs,
        fallbackFamily: "'Caveat', cursive",
      },
    };
    if (editingFaceId) {
      updateCustomFace(face);
      selectFace(face.id);
    } else {
      addCustomFace(face);
    }
    resetFontForm();
    setCustomOpen(false);
  };

  const customGlyphFaces = customFaces.filter((f) => Boolean(f.glyphSet));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b2026]/55 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t(uiLanguage, 'customStudioTitle')}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-[#1e242b] bg-[#f7f5f0] shadow-[6px_6px_0px_#1e242b]">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#1e242b] bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#1b2026]">
                <Sparkles className="h-5 w-5 text-[#245c43]" />
                <span>{t(uiLanguage, 'customStudioTitle')}</span>
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b]/30 bg-[#edf6f1] px-2 py-0.5 text-[10px] font-bold text-[#245c43]">
                <Lock className="h-3 w-3" />
                {t(uiLanguage, 'customPrivacyBadge')}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-[#5c636d]">
              {t(uiLanguage, 'customStudioSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCustomOpen(false)}
            className="studio-btn bg-white p-1.5 text-[#1b2026]"
            aria-label={t(uiLanguage, 'close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 border-b-2 border-[#1e242b] bg-[#ebe7dc] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setCustomOpen(true, 'page')}
            className={`studio-btn flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-bold ${
              activeTab === 'page' ? 'bg-[#ecd66d] text-[#1b2026]' : 'bg-white text-[#5c636d]'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>{t(uiLanguage, 'customTabPage')}</span>
          </button>
          <button
            type="button"
            onClick={() => setCustomOpen(true, 'font')}
            className={`studio-btn flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-bold ${
              activeTab === 'font' ? 'bg-[#ecd66d] text-[#1b2026]' : 'bg-white text-[#5c636d]'
            }`}
          >
            <PenTool className="h-4 w-4" />
            <span>{t(uiLanguage, 'customTabFont')}</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'page' ? (
            <div className="space-y-5">
              {/* Saved Custom Mockups Strip */}
              {customMockups.length > 0 && (
                <div className="rounded-xl border-2 border-[#1e242b] bg-white p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#5c636d]">
                      {t(uiLanguage, 'customSavedMockups')}
                    </span>
                    <button
                      type="button"
                      onClick={resetMockupForm}
                      className="flex items-center gap-1 text-xs font-bold text-[#245c43] hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t(uiLanguage, 'customNewMockup')}
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {customMockups.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-2.5 rounded-xl border-2 border-[#1e242b] bg-[#f7f5f0] p-2"
                      >
                        <img
                          src={m.rightPhotoDataUrl}
                          alt={m.name}
                          className="h-12 w-9 shrink-0 rounded border border-[#1e242b] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-extrabold text-[#1b2026]">{m.name}</div>
                          <div className="text-[10px] font-medium text-[#5c636d]">
                            {m.leftPhotoDataUrl ? 'Left + Right spread' : 'Single page'} ·{' '}
                            {m.isLined ? 'Lined' : 'Blank'}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                selectCustomMockup(m.id);
                                setCustomOpen(false);
                              }}
                              className="rounded border border-[#1e242b] bg-[#245c43] px-1.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                            >
                              {t(uiLanguage, 'customUseItem')}
                            </button>
                            <button
                              type="button"
                              onClick={() => loadMockupForEdit(m)}
                              className="rounded border border-[#1e242b] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#1b2026] cursor-pointer"
                            >
                              {t(uiLanguage, 'customEditItem')}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCustomMockup(m.id)}
                              className="rounded border border-[#1e242b]/30 bg-white p-0.5 text-[#a12a2a] hover:bg-red-50 cursor-pointer"
                              aria-label={t(uiLanguage, 'customDeleteItem')}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Upload & Settings Form */}
              <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
                <div className="space-y-4 rounded-xl border-2 border-[#1e242b] bg-white p-4">
                  <div>
                    <label className="mb-1 block text-xs font-extrabold text-[#1b2026]">
                      {t(uiLanguage, 'customPageName')}
                    </label>
                    <input
                      type="text"
                      value={mockupName}
                      onChange={(e) => setMockupName(e.target.value)}
                      placeholder={t(uiLanguage, 'customPageNamePlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-[#f7f5f0] px-3 py-2 text-sm font-semibold text-[#1b2026] outline-none focus:bg-white focus:ring-2 focus:ring-[#2347a8]"
                    />
                  </div>

                  <p className="text-xs font-medium text-[#5c636d]">
                    {t(uiLanguage, 'customSingleHint')}
                  </p>

                  {/* Upload Buttons */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <input
                        ref={rightInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadPagePhoto('right', e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={() => rightInputRef.current?.click()}
                        className="studio-btn flex w-full items-center justify-center gap-1.5 bg-[#edf6f1] px-3 py-2.5 text-xs font-bold text-[#1b2026]"
                      >
                        <Upload className="h-4 w-4 text-[#245c43]" />
                        <span>{t(uiLanguage, 'customRightPage')}</span>
                      </button>
                      {rightPhoto && (
                        <div className="flex items-center justify-between text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleRotate('right')}
                            className="flex items-center gap-1 font-bold text-[#2347a8] hover:underline cursor-pointer"
                          >
                            <RotateCw className="h-3 w-3" />
                            {t(uiLanguage, 'customRotate90')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightPhoto(null)}
                            className="font-bold text-[#a12a2a] hover:underline cursor-pointer"
                          >
                            {t(uiLanguage, 'customClear')}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <input
                        ref={leftInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadPagePhoto('left', e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={() => leftInputRef.current?.click()}
                        className="studio-btn flex w-full items-center justify-center gap-1.5 bg-white px-3 py-2.5 text-xs font-bold text-[#1b2026]"
                      >
                        <Upload className="h-4 w-4 text-[#5c636d]" />
                        <span>{t(uiLanguage, 'customLeftPage')}</span>
                      </button>
                      {leftPhoto && (
                        <div className="flex items-center justify-between text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleRotate('left')}
                            className="flex items-center gap-1 font-bold text-[#2347a8] hover:underline cursor-pointer"
                          >
                            <RotateCw className="h-3 w-3" />
                            {t(uiLanguage, 'customRotate90')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setLeftPhoto(null)}
                            className="font-bold text-[#a12a2a] hover:underline cursor-pointer"
                          >
                            {t(uiLanguage, 'customClear')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Lined vs Blank & Swap */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsLined(true)}
                      className={`studio-btn px-3 py-1.5 text-xs font-bold ${
                        isLined ? 'bg-[#2347a8] text-white' : 'bg-white text-[#1b2026]'
                      }`}
                    >
                      {t(uiLanguage, 'customLinedToggle')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLined(false)}
                      className={`studio-btn px-3 py-1.5 text-xs font-bold ${
                        !isLined ? 'bg-[#2347a8] text-white' : 'bg-white text-[#1b2026]'
                      }`}
                    >
                      {t(uiLanguage, 'customBlankToggle')}
                    </button>
                    {leftPhoto && rightPhoto && (
                      <button
                        type="button"
                        onClick={() => setSwapSides((s) => !s)}
                        className={`studio-btn flex items-center gap-1 px-3 py-1.5 text-xs font-bold ${
                          swapSides ? 'bg-[#ecd66d] text-[#1b2026]' : 'bg-white text-[#1b2026]'
                        }`}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        <span>{t(uiLanguage, 'customSwapSides')}</span>
                      </button>
                    )}
                  </div>

                  {/* Fine-tune Alignment & Ink Realism */}
                  {rightPhoto && (
                    <div className="space-y-2.5 border-t border-[#1e242b]/15 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#1b2026]">
                          Fine-tune alignment & ink
                        </span>
                        {rightLighting && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#1e242b]/25 bg-[#fff8dc] px-2 py-0.5 text-[10px] font-bold text-[#6f5500]">
                            <SunMedium className="h-3 w-3" />
                            {rightLighting.darkness > 0.48
                              ? 'Dim photo · ink softened'
                              : rightLighting.darkness > 0.28
                                ? 'Natural indoor lighting'
                                : 'Bright paper'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={handleCropToPaper}
                          className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1b2026]"
                        >
                          <Crop className="h-3 w-3 text-[#245c43]" />
                          <span>Crop to paper</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRedetectLines}
                          className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1b2026]"
                        >
                          <RefreshCw className="h-3 w-3 text-[#2347a8]" />
                          <span>Re-detect lines</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <label className="block text-[11px] font-bold text-[#5c636d]">
                          <div className="mb-0.5 flex justify-between">
                            <span>Baseline</span>
                            <span className="text-[#1b2026]">{lineOffsetPx > 0 ? `+${lineOffsetPx}` : lineOffsetPx} px</span>
                          </div>
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={lineOffsetPx}
                            onChange={(e) => setLineOffsetPx(Number(e.target.value))}
                            className="w-full accent-[#245c43]"
                          />
                        </label>
                        <label className="block text-[11px] font-bold text-[#5c636d]">
                          <div className="mb-0.5 flex justify-between">
                            <span>Tilt</span>
                            <span className="text-[#1b2026]">{lineTiltDeg > 0 ? `+${lineTiltDeg}` : lineTiltDeg}°</span>
                          </div>
                          <input
                            type="range"
                            min={-5}
                            max={5}
                            step={0.1}
                            value={lineTiltDeg}
                            onChange={(e) => setLineTiltDeg(Number(e.target.value))}
                            className="w-full accent-[#245c43]"
                          />
                        </label>
                        <label className="block text-[11px] font-bold text-[#5c636d]">
                          <div className="mb-0.5 flex justify-between">
                            <span>Ink blend</span>
                            <span className="text-[#1b2026]">{Math.round(inkBlendStrength * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={1.3}
                            step={0.05}
                            value={inkBlendStrength}
                            onChange={(e) => setInkBlendStrength(Number(e.target.value))}
                            className="w-full accent-[#245c43]"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Perspective 4-Corner Quad Warp */}
                  {rightPhoto && (
                    <div className="space-y-2 border-t border-[#1e242b]/15 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#1b2026]">
                          {t(uiLanguage, 'quadWarpTitle')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !showQuadHandles;
                              setShowQuadHandles(next);
                              if (next) {
                                if (!rightQuad) setRightQuad(defaultPerspectiveQuad(rightBounds));
                                if (leftPhoto && !leftQuad) setLeftQuad(defaultPerspectiveQuad(leftBounds));
                              }
                            }}
                            className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                              showQuadHandles
                                ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026]'
                                : 'border-[#1e242b]/30 bg-white text-[#5c636d]'
                            }`}
                          >
                            {showQuadHandles ? t(uiLanguage, 'quadWarpOn') : t(uiLanguage, 'quadWarpOff')}
                          </button>
                          {showQuadHandles && (
                            <button
                              type="button"
                              onClick={() => {
                                setRightQuad(defaultPerspectiveQuad(rightBounds));
                                if (leftPhoto) setLeftQuad(defaultPerspectiveQuad(leftBounds));
                              }}
                              className="rounded-lg border border-[#1e242b]/30 bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#2347a8] cursor-pointer hover:border-[#1e242b]"
                            >
                              {t(uiLanguage, 'quadWarpReset')}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[10.5px] leading-snug text-[#5c636d]">
                        {t(uiLanguage, 'quadWarpDesc')}
                      </p>
                    </div>
                  )}

                  {/* Margin Sliders */}
                  <div className="space-y-2 border-t border-[#1e242b]/15 pt-3">
                    <div className="text-xs font-extrabold text-[#1b2026]">
                      {t(uiLanguage, 'customMargins')}
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                        <label key={side} className="block text-[11px] font-bold text-[#5c636d]">
                          <div className="mb-0.5 flex justify-between capitalize">
                            <span>{side}</span>
                            <span className="text-[#1b2026]">{pageMargins[side]} mm</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={80}
                            value={pageMargins[side]}
                            onChange={(e) =>
                              setPageMargins((m) => ({ ...m, [side]: Number(e.target.value) }))
                            }
                            className="w-full accent-[#245c43]"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!rightPhoto}
                    onClick={handleSaveMockup}
                    className="studio-btn flex w-full items-center justify-center gap-2 bg-[#245c43] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1d4d37] disabled:opacity-45"
                  >
                    <Check className="h-4 w-4" />
                    <span>{t(uiLanguage, 'customSaveMockup')}</span>
                  </button>
                </div>

                {/* Live Analysis Preview */}
                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-[#1e242b] bg-[#ebe7dc]/60 p-4">
                  {rightPhoto ? (
                    <div className="space-y-3 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-4">
                        {leftPhoto && (
                          <MockupAnalysisPreview
                            photoDataUrl={swapSides ? rightPhoto : leftPhoto}
                            isLined={isLined}
                            lineGrid={swapSides ? adjustedRightGrid : adjustedLeftGrid}
                            paperBounds={swapSides ? rightBounds : leftBounds}
                            lighting={swapSides ? rightLighting : leftLighting}
                            inkBlendStrength={inkBlendStrength}
                            margins={pageMargins}
                            uiLanguage={uiLanguage}
                            quad={
                              showQuadHandles
                                ? (swapSides ? rightQuad : leftQuad) ??
                                  defaultPerspectiveQuad(swapSides ? rightBounds : leftBounds)
                                : null
                            }
                            showQuadHandles={showQuadHandles}
                            onQuadChange={swapSides ? setRightQuad : setLeftQuad}
                            label={`Left · ${
                              isLined && (swapSides ? adjustedRightGrid : adjustedLeftGrid)
                                ? `${(swapSides ? adjustedRightGrid : adjustedLeftGrid)!.lines.length} ${t(uiLanguage, 'customDetectedLines')}`
                                : t(uiLanguage, 'customBlankToggle')
                            }`}
                          />
                        )}
                        <MockupAnalysisPreview
                          photoDataUrl={swapSides && leftPhoto ? leftPhoto : rightPhoto}
                          isLined={isLined}
                          lineGrid={swapSides && leftPhoto ? adjustedLeftGrid : adjustedRightGrid}
                          paperBounds={swapSides && leftPhoto ? leftBounds : rightBounds}
                          lighting={swapSides && leftPhoto ? leftLighting : rightLighting}
                          inkBlendStrength={inkBlendStrength}
                          margins={pageMargins}
                          uiLanguage={uiLanguage}
                          quad={
                            showQuadHandles
                              ? (swapSides && leftPhoto ? leftQuad : rightQuad) ??
                                defaultPerspectiveQuad(swapSides && leftPhoto ? leftBounds : rightBounds)
                              : null
                          }
                          showQuadHandles={showQuadHandles}
                          onQuadChange={swapSides && leftPhoto ? setLeftQuad : setRightQuad}
                          label={`Right · ${
                            isLined && (swapSides && leftPhoto ? adjustedLeftGrid : adjustedRightGrid)
                              ? `${(swapSides && leftPhoto ? adjustedLeftGrid : adjustedRightGrid)!.lines.length} ${t(uiLanguage, 'customDetectedLines')}`
                              : t(uiLanguage, 'customNoLinesDetected')
                          }`}
                        />
                      </div>
                      <p className="text-[11px] font-medium text-[#5c636d]">
                        Green curves = detected rules · Blue box = writable margins · Amber frame = paper clip boundary
                      </p>
                    </div>
                  ) : (
                    <div className="max-w-xs space-y-2 py-12 text-center">
                      <BookOpen className="mx-auto h-10 w-10 text-[#5c636d]/60" />
                      <p className="text-sm font-bold text-[#1b2026]">
                        Upload a photo of your notebook page
                      </p>
                      <p className="text-xs text-[#5c636d]">
                        We will automatically detect ruled lines and align your handwriting onto them — right in your browser.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Personal Signature Stamp Pad ([[signature]]) */}
              <SignaturePadCard uiLanguage={uiLanguage} />

              {/* Saved Custom Handwriting Faces */}
              {customGlyphFaces.length > 0 && (
                <div className="rounded-xl border-2 border-[#1e242b] bg-white p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#5c636d]">
                      {t(uiLanguage, 'customSavedFaces')}
                    </span>
                    <button
                      type="button"
                      onClick={resetFontForm}
                      className="flex items-center gap-1 text-xs font-bold text-[#245c43] hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t(uiLanguage, 'customNewFont')}
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {customGlyphFaces.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#1e242b] bg-[#f7f5f0] p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-[#1b2026]">{f.name}</div>
                          <div className="text-[10px] font-medium text-[#5c636d]">
                            {Object.keys(f.glyphSet?.glyphs ?? {}).length} {t(uiLanguage, 'customGlyphProgress')}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              selectFace(f.id);
                              setCustomOpen(false);
                            }}
                            className="rounded border border-[#1e242b] bg-[#245c43] px-1.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                          >
                            {t(uiLanguage, 'customUseItem')}
                          </button>
                          <button
                            type="button"
                            onClick={() => loadFaceForEdit(f)}
                            className="rounded border border-[#1e242b] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#1b2026] cursor-pointer"
                          >
                            {t(uiLanguage, 'customEditItem')}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCustomFace(f.id)}
                            className="rounded border border-[#1e242b]/30 bg-white p-0.5 text-[#a12a2a] hover:bg-red-50 cursor-pointer"
                            aria-label={t(uiLanguage, 'customDeleteItem')}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Header Controls: Name + Capture Mode */}
              <div className="rounded-xl border-2 border-[#1e242b] bg-white p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs font-extrabold text-[#1b2026]">
                      {t(uiLanguage, 'customFontName')}
                    </label>
                    <input
                      type="text"
                      value={fontName}
                      onChange={(e) => setFontName(e.target.value)}
                      placeholder={t(uiLanguage, 'customFontNamePlaceholder')}
                      className="w-full rounded-xl border-2 border-[#1e242b] bg-[#f7f5f0] px-3 py-2 text-sm font-semibold text-[#1b2026] outline-none focus:bg-white focus:ring-2 focus:ring-[#2347a8]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCaptureMode('print')}
                      className={`studio-btn px-3 py-2 text-xs font-bold ${
                        captureMode === 'print' ? 'bg-[#2347a8] text-white' : 'bg-white text-[#1b2026]'
                      }`}
                    >
                      {t(uiLanguage, 'customModePrint')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaptureMode('draw')}
                      className={`studio-btn px-3 py-2 text-xs font-bold ${
                        captureMode === 'draw' ? 'bg-[#2347a8] text-white' : 'bg-white text-[#1b2026]'
                      }`}
                    >
                      {t(uiLanguage, 'customModeDraw')}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-[#5c636d]">
                    {t(uiLanguage, 'customLatinNote')}
                  </span>
                  <span className="rounded-full border border-[#1e242b]/25 bg-[#edf6f1] px-2.5 py-0.5 font-bold text-[#245c43]">
                    {coreCapturedCount}/{SHEET_1_CHARS.length} core · {variantCapturedCount}/{SHEET_2_CHARS.length} extras
                  </span>
                </div>

                {/* Print & Upload Actions */}
                {captureMode === 'print' && (
                  <div className="grid gap-3 border-t border-[#1e242b]/15 pt-3 sm:grid-cols-2">
                    <div className="space-y-2 rounded-xl border border-[#1e242b]/25 bg-[#f7f5f0] p-3">
                      <div className="text-xs font-extrabold text-[#1b2026]">
                        {t(uiLanguage, 'customSheet1Label')}
                      </div>
                      <p className="text-[11px] text-[#5c636d]">
                        Print Sheet 1, write A–Z, a–z, 0–9 & basic punctuation with a dark pen, then upload a flat photo.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadDataUrl(
                              generateTemplateSheetDataUrl(1),
                              'inkcraft-handwriting-sheet-1.png'
                            )
                          }
                          className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t(uiLanguage, 'customDownloadSheet1')}</span>
                        </button>
                        <input
                          ref={sheet1InputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadTemplate(1, e.target.files?.[0])}
                        />
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => sheet1InputRef.current?.click()}
                          className="studio-btn flex items-center gap-1 bg-[#245c43] px-2.5 py-1.5 text-xs font-bold text-white"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {isAnalyzing
                              ? t(uiLanguage, 'customAnalyzing')
                              : t(uiLanguage, 'customUploadSheet1')}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-[#1e242b]/25 bg-[#f7f5f0] p-3">
                      <div className="text-xs font-extrabold text-[#1b2026]">
                        {t(uiLanguage, 'customSheet2Label')}
                      </div>
                      <p className="text-[11px] text-[#5c636d]">
                        Optional: extra symbols + 2nd versions of common letters so your writing looks naturally varied.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadDataUrl(
                              generateTemplateSheetDataUrl(2),
                              'inkcraft-handwriting-sheet-2.png'
                            )
                          }
                          className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t(uiLanguage, 'customDownloadSheet2')}</span>
                        </button>
                        <input
                          ref={sheet2InputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadTemplate(2, e.target.files?.[0])}
                        />
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => sheet2InputRef.current?.click()}
                          className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{t(uiLanguage, 'customUploadSheet2')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {extractStatus && (
                  <div className="rounded-lg border border-[#245c43]/40 bg-[#edf6f1] px-3 py-2 text-xs font-semibold text-[#1b2026]">
                    {extractStatus}
                  </div>
                )}
              </div>

              {/* Glyph Review & Draw Grid */}
              <div className="grid gap-4 lg:grid-cols-[1.35fr_0.9fr]">
                <div className="rounded-xl border-2 border-[#1e242b] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#1b2026]">
                        {t(uiLanguage, 'customReviewTitle')}
                      </div>
                      <p className="text-[11px] text-[#5c636d]">
                        {t(uiLanguage, 'customReviewHint')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveSheetTab(1)}
                        className={`rounded-lg border-2 border-[#1e242b] px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          activeSheetTab === 1 ? 'bg-[#ecd66d] text-[#1b2026]' : 'bg-white text-[#5c636d]'
                        }`}
                      >
                        Sheet 1
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSheetTab(2)}
                        className={`rounded-lg border-2 border-[#1e242b] px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          activeSheetTab === 2 ? 'bg-[#ecd66d] text-[#1b2026]' : 'bg-white text-[#5c636d]'
                        }`}
                      >
                        Sheet 2
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
                    {(activeSheetTab === 1 ? SHEET_1_CHARS : SHEET_2_CHARS).map((ch, idx) => {
                      const variantIndex = activeSheetTab === 2 && idx >= 10 ? 1 : 0;
                      const entry = glyphs[ch]?.[variantIndex];
                      const isSelected =
                        selectedCell?.char === ch && selectedCell?.variantIndex === variantIndex;
                      return (
                        <button
                          key={`${activeSheetTab}-${ch}-${idx}`}
                          type="button"
                          onClick={() => setSelectedCell({ char: ch, variantIndex })}
                          className={`group relative flex h-12 flex-col items-center justify-center rounded-lg border-2 transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#2347a8] bg-[#e9efff] shadow-[2px_2px_0px_#2347a8]'
                              : entry
                                ? 'border-[#1e242b] bg-[#fffdf8] hover:border-[#245c43]'
                                : 'border-dashed border-[#1e242b]/35 bg-[#f7f5f0] hover:border-[#1e242b]'
                          }`}
                        >
                          <span className="absolute left-1 top-0.5 text-[9px] font-bold text-[#5c636d]">
                            {ch}
                            {variantIndex === 1 ? '₂' : ''}
                          </span>
                          {entry ? (
                            <img
                              src={entry.dataUrl}
                              alt={ch}
                              className="mt-2 h-6 max-w-[80%] object-contain"
                              style={{
                                transform: `translateY(${(entry.baselineNudge ?? 0) * 24}px)`,
                              }}
                            />
                          ) : (
                            <span className="mt-2 text-xs font-bold text-[#5c636d]/40">+</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Draw Pad + Live Sample Preview */}
                <div className="space-y-4">
                  {selectedCell ? (
                    <GlyphDrawPad
                      char={selectedCell.char}
                      variantIndex={selectedCell.variantIndex}
                      existing={glyphs[selectedCell.char]?.[selectedCell.variantIndex]}
                      onSave={(entry) =>
                        handleSaveGlyph(selectedCell.char, selectedCell.variantIndex, entry)
                      }
                      onClear={() =>
                        handleClearGlyph(selectedCell.char, selectedCell.variantIndex)
                      }
                      onNudge={(delta) =>
                        handleNudgeGlyph(selectedCell.char, selectedCell.variantIndex, delta)
                      }
                      onClose={() => setSelectedCell(null)}
                      uiLanguage={uiLanguage}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#1e242b]/40 bg-white/70 px-4 py-8 text-center">
                      <PenTool className="mb-2 h-6 w-6 text-[#5c636d]" />
                      <p className="text-xs font-bold text-[#1b2026]">
                        Select any letter box to draw or fine-tune it
                      </p>
                      <p className="mt-1 text-[11px] text-[#5c636d]">
                        Missing boxes fall back smoothly until you fill them in.
                      </p>
                    </div>
                  )}

                  {/* Live Sample Preview */}
                  <div className="rounded-xl border-2 border-[#1e242b] bg-white p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1b2026]">
                        {t(uiLanguage, 'customSamplePreview')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {['#193b8f', '#1b2026', '#245c43', '#9d2424'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setPreviewInk(color)}
                            className={`h-5 w-5 rounded-full border-2 cursor-pointer ${
                              previewInk === color ? 'border-[#1e242b] scale-110' : 'border-transparent'
                            }`}
                            style={{ backgroundColor: color }}
                            aria-label={`Ink ${color}`}
                          />
                        ))}
                      </div>
                    </div>
                    <GlyphSamplePreview glyphSet={glyphSet} inkColor={previewInk} />
                    <button
                      type="button"
                      disabled={Object.keys(glyphs).length === 0}
                      onClick={handleSaveFace}
                      className="studio-btn flex w-full items-center justify-center gap-2 bg-[#245c43] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1d4d37] disabled:opacity-45"
                    >
                      <Check className="h-4 w-4" />
                      <span>{t(uiLanguage, 'customSaveFace')}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
