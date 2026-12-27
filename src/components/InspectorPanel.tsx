import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Star,
  Type,
  Upload,
} from 'lucide-react';
import {
  FLAT_PAPER_OPTIONS,
  INK_COLORS,
  LOOK_PRESETS,
  MOCKUP_PAPER_OPTIONS,
} from '../data/catalog';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';
import type { InspectorTab, ScriptFilter } from '../types/studio';
import { AdSlot } from './AdSlot';
import { DropOverlay } from './DropOverlay';
import { StudioSelect } from './StudioSelect';

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative h-6 w-11 shrink-0 rounded-full border-2 border-[#1e242b] transition-colors cursor-pointer ${
      checked ? 'bg-[#2347a8]' : 'bg-[#d8d4c8]'
    }`}
  >
    <span
      className={`absolute top-0.5 h-4 w-4 rounded-full border border-[#1e242b] bg-white transition-all ${
        checked ? 'start-[22px]' : 'start-0.5'
      }`}
    />
  </button>
);

const BLOCK_TINT_SWATCHES = ['#ecd66d', '#9ec5e8', '#9ed8b8', '#efb3b3', '#9aa2ad'];

const TintRow: React.FC<{
  label: string;
  value?: string;
  defaultLabel: string;
  customLabel: string;
  onChange: (hex: string | undefined) => void;
}> = ({ label, value, defaultLabel, customLabel, onChange }) => {
  const isDefault = !value;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-bold text-[#1b2026]">
        <span>{label}</span>
        {!isDefault && (
          <span
            className="h-3 w-3 rounded-full border border-[#1e242b]/60"
            style={{ backgroundColor: value }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={isDefault}
          onClick={() => onChange(undefined)}
          className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition-all cursor-pointer ${
            isDefault
              ? 'border-[#1e242b] bg-[#ecd66d]/40 ring-1 ring-[#1e242b] text-[#1b2026]'
              : 'border-[#1e242b]/25 bg-white text-[#5c636d] hover:border-[#1e242b]'
          }`}
        >
          <span
            className="h-3 w-3 rounded-full border border-[#1e242b]/45"
            style={{
              backgroundImage:
                'linear-gradient(135deg, transparent 42%, #942934 45%, #942934 55%, transparent 58%)',
              backgroundColor: '#ffffff',
            }}
          />
          <span>{defaultLabel}</span>
        </button>

        {BLOCK_TINT_SWATCHES.map((hex) => {
          const selected = value?.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              aria-pressed={selected}
              onClick={() => onChange(hex)}
              className={`h-5 w-5 rounded-full border transition-all cursor-pointer ${
                selected
                  ? 'border-[#1e242b] ring-2 ring-[#1e242b] ring-offset-1 ring-offset-[#f7f5f0]'
                  : 'border-[#1e242b]/30 hover:border-[#1e242b]'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}

        <label className="flex items-center gap-1 rounded-full border border-dashed border-[#1e242b]/40 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#1b2026] cursor-pointer hover:border-[#1e242b]">
          <input
            type="color"
            aria-label={`${label} ${customLabel}`}
            value={value ?? '#ecd66d'}
            onChange={(e) => onChange(e.target.value)}
            className="h-3 w-3 cursor-pointer border-0 bg-transparent p-0"
          />
          <span>{customLabel}</span>
        </label>
      </div>
    </div>
  );
};

const StudioSlider: React.FC<{
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}> = ({ value, min, max, step = 1, onChange }) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="studio-slider"
      style={{ '--pct': `${pct}%` } as React.CSSProperties}
    />
  );
};

export const InspectorPanel: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const activeTab = useStudioStore((s) => s.activeInspectorTab);
  const setActiveTab = useStudioStore((s) => s.setActiveInspectorTab);
  const active = useStudioStore((s) =>
    s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0]
  );
  const activeLookId = useStudioStore((s) => s.activeLookId);
  const applyLookPreset = useStudioStore((s) => s.applyLookPreset);
  const getAllFaces = useStudioStore((s) => s.getAllFaces);
  const favoriteFaceIds = useStudioStore((s) => s.favoriteFaceIds);
  const toggleFavoriteFace = useStudioStore((s) => s.toggleFavoriteFace);
  const addCustomFace = useStudioStore((s) => s.addCustomFace);
  const selectFace = useStudioStore((s) => s.selectFace);
  const updateTypography = useStudioStore((s) => s.updateTypography);
  const updatePaper = useStudioStore((s) => s.updatePaper);
  const updateRealism = useStudioStore((s) => s.updateRealism);
  const setRealismMasterLevel = useStudioStore((s) => s.setRealismMasterLevel);
  const updateMargins = useStudioStore((s) => s.updateMargins);
  const resetMarginsToPaper = useStudioStore((s) => s.resetMarginsToPaper);
  const autoFitMargins = useStudioStore((s) => s.autoFitMargins);
  const resetActiveLook = useStudioStore((s) => s.resetActiveLook);
  const user = useStudioStore((s) => s.user);
  const openAuthPrompt = useStudioStore((s) => s.openAuthPrompt);
  const customLooks = useStudioStore((s) => s.customLooks);
  const saveCustomLook = useStudioStore((s) => s.saveCustomLook);

  const [showAllColors, setShowAllColors] = useState(false);
  const [looksOpen, setLooksOpen] = useState(() => {
    try {
      return window.localStorage.getItem('inkcraft_looks_open') === '1';
    } catch {
      return false;
    }
  });
  const toggleLooksOpen = () => {
    setLooksOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('inkcraft_looks_open', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const hasLiveInspectorAd = Boolean(
    import.meta.env.VITE_ADSENSE_CLIENT && import.meta.env.VITE_ADSENSE_SLOT_INSPECTOR
  );
  const [faceSearch, setFaceSearch] = useState('');
  const [scriptFilter, setScriptFilter] = useState<ScriptFilter>('all');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [fineOpen, setFineOpen] = useState(false);
  const [isDraggingAsset, setIsDraggingAsset] = useState(false);
  const [dragAssetKind, setDragAssetKind] = useState<'image' | 'any'>('any');
  const [dropStatus, setDropStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);

  const allFaces = getAllFaces();
  const activeFace = allFaces.find((f) => f.id === active.typography.faceId) ?? allFaces[0];

  const filteredFaces = useMemo(() => {
    const q = faceSearch.trim().toLowerCase();
    return allFaces.filter((f) => {
      if (onlyFavs && !favoriteFaceIds.includes(f.id)) return false;
      if (scriptFilter === 'latin' && f.script === 'arabic') return false;
      if (scriptFilter === 'arabic' && f.script === 'latin') return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allFaces, faceSearch, scriptFilter, onlyFavs, favoriteFaceIds]);

  const isFontFile = (file: File) => /\.(ttf|otf|woff2?)$/i.test(file.name);
  const isImageFile = (file: File) =>
    file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);

  const processFontFile = (file: File) => {
    setDropStatus(null);
    if (!user) {
      openAuthPrompt(t(uiLanguage, 'authPromptUploadFont'));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ');
      try {
        const fontFace = new FontFace(cleanName, `url(${dataUrl})`);
        const loaded = await fontFace.load();
        document.fonts.add(loaded);
        addCustomFace({
          id: `custom_${Date.now()}`,
          name: cleanName,
          family: `'${cleanName}', cursive`,
          script: 'both',
          sampleText: 'My handwriting',
          realism: 5,
          defaultSize: 30,
          lineHeightFactor: 1.35,
          isCustom: true,
          dataUrl,
        });
        setActiveTab('handwriting');
        setDropStatus({ kind: 'ok', text: `${t(uiLanguage, 'dndFontLoaded')}: ${cleanName}` });
      } catch {
        setDropStatus({ kind: 'err', text: t(uiLanguage, 'dndFontInvalid') });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processFontFile(file);
  };

  const processPhotoFile = (file: File) => {
    setDropStatus(null);
    if (!user) {
      openAuthPrompt(t(uiLanguage, 'authPromptUploadPhoto'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updatePaper({
        category: 'mockup',
        mockupKind: 'custom',
        customPhotoDataUrl: String(reader.result),
      });
      setActiveTab('paper');
      setDropStatus({ kind: 'ok', text: `${t(uiLanguage, 'dndPageLoaded')}: ${file.name}` });
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processPhotoFile(file);
  };

  const hasDraggedFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes('Files');

  const detectDraggedAssetKind = (e: React.DragEvent): 'image' | 'any' => {
    const items = Array.from(e.dataTransfer.items);
    if (items.length > 0 && items.every((item) => item.type.startsWith('image/'))) {
      return 'image';
    }
    return 'any';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setDragAssetKind(detectDraggedAssetKind(e));
    setIsDraggingAsset(true);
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
      setIsDraggingAsset(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingAsset(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (isFontFile(file)) {
      processFontFile(file);
    } else if (isImageFile(file)) {
      processPhotoFile(file);
    } else {
      setDropStatus({ kind: 'err', text: t(uiLanguage, 'dndUnsupportedInspector') });
    }
  };

  const tabTitles: Record<InspectorTab, string> = {
    handwriting: t(uiLanguage, 'titleHandwriting'),
    size: t(uiLanguage, 'titleSize'),
    paper: t(uiLanguage, 'titlePaper'),
    realism: t(uiLanguage, 'titleRealism'),
    margins: t(uiLanguage, 'titleMargins'),
  };

  const railItems: Array<{
    id: InspectorTab;
    label: string;
    sub: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'handwriting',
      label: t(uiLanguage, 'tabHandwriting'),
      sub: activeFace.name,
      icon: <span className="text-base font-bold leading-none">أب</span>,
    },
    {
      id: 'size',
      label: t(uiLanguage, 'tabSize'),
      sub: String(Math.round(active.typography.fontSize)),
      icon: <span className="text-sm font-extrabold">Aa</span>,
    },
    {
      id: 'paper',
      label: t(uiLanguage, 'tabPaper'),
      sub: active.paper.category === 'flat' ? active.paper.flatKind : 'Notebook',
      icon: (
        <span
          className="h-5 w-4 rounded-[3px] border border-[#1e242b] block"
          style={{
            background:
              active.paper.category === 'flat'
                ? active.paper.paperTint
                : 'repeating-linear-gradient(#e6e2d6 0 4px, #b6c4d8 4px 5px)',
          }}
        />
      ),
    },
    {
      id: 'realism',
      label: t(uiLanguage, 'tabRealism'),
      sub:
        active.realism.level < 0.28
          ? t(uiLanguage, 'tidy')
          : active.realism.level > 0.62
            ? t(uiLanguage, 'loose')
            : t(uiLanguage, 'natural'),
      icon: (
        <svg viewBox="0 0 28 12" className="h-3.5 w-7 stroke-[#2347a8] fill-none" strokeWidth="2.4">
          <path d="M1 8 Q 7 1, 14 6 T 27 4" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      id: 'margins',
      label: t(uiLanguage, 'tabMargins'),
      sub: `${active.margins.top}·${active.margins.left}`,
      icon: <span className="h-5 w-4 rounded-[2px] border border-dashed border-[#2347a8] bg-white block" />,
    },
  ];

  const allLooks = [...LOOK_PRESETS, ...customLooks];
  const activeLook = allLooks.find((l) => l.id === activeLookId) ?? null;
  const activeInkObj = INK_COLORS.find(
    (c) => c.hex.toLowerCase() === active.typography.inkColor.toLowerCase()
  );
  const sizePresets = [20, 24, 28, 32, 36, 42];

  return (
    <aside
      className="studio-card relative flex h-full min-h-0 lg:min-h-[420px] overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <DropOverlay
        visible={isDraggingAsset}
        uiLanguage={uiLanguage}
        kicker={t(uiLanguage, 'dndInspectorKicker')}
        title={
          dragAssetKind === 'image'
            ? t(uiLanguage, 'dndInspectorPageTitle')
            : t(uiLanguage, 'dndInspectorTitle')
        }
        description={
          dragAssetKind === 'image'
            ? t(uiLanguage, 'dndInspectorPageDesc')
            : `${t(uiLanguage, 'dndInspectorFontDesc')} ${t(uiLanguage, 'dndInspectorOr')} ${t(uiLanguage, 'dndInspectorPageDesc')}`
        }
        icons={
          dragAssetKind === 'image'
            ? [{ icon: <ImagePlus className="h-5 w-5" />, label: 'PNG · JPG', tone: 'forest' }]
            : [
                { icon: <Type className="h-5 w-5" />, label: 'TTF · OTF', tone: 'cobalt' },
                { icon: <ImagePlus className="h-5 w-5" />, label: 'PNG · JPG', tone: 'forest' },
              ]
        }
      />
      {/* Main Tab Body */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Collapsible One-tap Looks Strip */}
        <div className="border-b-2 border-[#1e242b] bg-[#ebe7da] px-3 py-2">
          <button
            type="button"
            onClick={toggleLooksOpen}
            aria-expanded={looksOpen}
            className="flex w-full items-center justify-between gap-2 text-start cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="font-semibold text-[#2347a8] truncate"
                style={{ fontFamily: uiLanguage === 'ar' ? 'inherit' : "'Caveat', cursive", fontSize: uiLanguage === 'ar' ? 12.5 : 18, lineHeight: 1.15 }}
              >
                {t(uiLanguage, 'readyLooks')}
              </span>
              {!looksOpen && activeLook && (
                <span className="flex items-center gap-1 rounded-full border border-[#1e242b]/30 bg-[#ecd66d]/85 px-2 py-0.5 text-[10px] font-bold text-[#1b2026] shrink-0">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeLook.dotColor }}
                  />
                  <span className="max-w-[100px] truncate">
                    {uiLanguage === 'ar' ? activeLook.nameAr : activeLook.name}
                  </span>
                </span>
              )}
            </div>
            <span className="flex items-center gap-1 text-[10.5px] font-bold text-[#5c636d] shrink-0">
              <span className="hidden sm:inline">
                {looksOpen ? t(uiLanguage, 'hideLooks') : t(uiLanguage, 'showLooks')}
              </span>
              {looksOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              )}
            </span>
          </button>

          {looksOpen && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {allLooks.map((look) => {
                const selected = activeLookId === look.id;
                return (
                  <button
                    key={look.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => applyLookPreset(look.id)}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                      selected
                        ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[1.5px_1.5px_0px_#1e242b]'
                        : 'border-[#1e242b]/25 bg-[#f7f5f0] text-[#1b2026] hover:border-[#1e242b]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: look.dotColor }}
                    />
                    <span>{uiLanguage === 'ar' ? look.nameAr : look.name}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    openAuthPrompt(t(uiLanguage, 'authPromptSaveLook'));
                    return;
                  }
                  const name = window.prompt(t(uiLanguage, 'saveLookPrompt'), t(uiLanguage, 'saveLookDefault'));
                  if (name && name.trim()) saveCustomLook(name);
                }}
                className="flex items-center gap-1 rounded-full border border-dashed border-[#1e242b]/45 bg-white px-2.5 py-1 text-[11px] font-bold text-[#2347a8] hover:border-[#1e242b] cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{t(uiLanguage, 'save')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Active Panel Header */}
        <div className="flex items-center justify-between border-b border-[#1e242b]/20 bg-[#f7f5f0] px-3.5 py-2.5">
          <h2 className="text-sm font-extrabold text-[#1b2026]">{tabTitles[activeTab]}</h2>
        </div>

        {/* Inline drag-and-drop status banner */}
        {dropStatus && (
          <div
            className={`flex items-center justify-between gap-2 border-b border-[#1e242b]/20 px-3 py-2 text-[11px] font-semibold ${
              dropStatus.kind === 'ok'
                ? 'bg-[#e6f2ec] text-[#1d4d37]'
                : 'bg-[#fde8e8] text-[#8e222e]'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {dropStatus.kind === 'ok' && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{dropStatus.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setDropStatus(null)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              {t(uiLanguage, 'close')}
            </button>
          </div>
        )}

        {/* Scrollable Panel Content */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
          {/* HANDWRITING & INK */}
          {activeTab === 'handwriting' && (
            <>
              {/* Simplified ink row — primary 5 quick dots live above the preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1b2026] min-w-0">
                    <span>{t(uiLanguage, 'ink')}</span>
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-[#1e242b]"
                      style={{ backgroundColor: active.typography.inkColor }}
                    />
                    <span className="truncate text-[11px] font-semibold text-[#5c636d]">
                      {activeInkObj
                        ? uiLanguage === 'ar'
                          ? activeInkObj.nameAr
                          : activeInkObj.name
                        : active.typography.inkColor}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="flex items-center gap-1 rounded-full border border-dashed border-[#1e242b]/40 bg-white px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer hover:border-[#1e242b]">
                      <input
                        type="color"
                        aria-label={t(uiLanguage, 'custom')}
                        value={active.typography.inkColor}
                        onChange={(e) => updateTypography({ inkColor: e.target.value })}
                        className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span>{t(uiLanguage, 'custom')}</span>
                    </label>
                    <button
                      type="button"
                      aria-expanded={showAllColors}
                      onClick={() => setShowAllColors((v) => !v)}
                      className="text-[11px] font-bold text-[#2347a8] hover:underline cursor-pointer"
                    >
                      {showAllColors
                        ? t(uiLanguage, 'hideColors')
                        : t(uiLanguage, 'allColors')}
                    </button>
                  </div>
                </div>

                {showAllColors && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {INK_COLORS.map((c) => {
                      const selected =
                        active.typography.inkColor.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => updateTypography({ inkColor: c.hex })}
                          className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                            selected
                              ? 'border-[#1e242b] bg-[#ecd66d]/40 ring-1 ring-[#1e242b]'
                              : 'border-[#1e242b]/25 bg-white hover:border-[#1e242b]'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{uiLanguage === 'ar' ? c.nameAr : c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-[#1e242b]/15 pt-3 space-y-2.5">
                {/* Optional Bilingual Paired Face */}
                <div className="rounded-xl border border-[#1e242b]/20 bg-[#f7f5f0]/80 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="secondary-face-select"
                      className="text-[11px] font-bold text-[#1b2026]"
                    >
                      {t(uiLanguage, 'pairedFaceLabel')}
                    </label>
                    {active.typography.secondaryFaceId && (
                      <button
                        type="button"
                        onClick={() => updateTypography({ secondaryFaceId: undefined })}
                        className="text-[10.5px] font-bold text-[#2347a8] hover:underline cursor-pointer"
                      >
                        {t(uiLanguage, 'reset')}
                      </button>
                    )}
                  </div>
                  <StudioSelect
                    id="secondary-face-select"
                    variant="compact"
                    className="w-full"
                    align="start"
                    value={active.typography.secondaryFaceId ?? ''}
                    onChange={(nextVal) =>
                      updateTypography({ secondaryFaceId: nextVal || undefined })
                    }
                    options={[
                      { value: '', label: t(uiLanguage, 'pairedFaceNone') },
                      ...allFaces
                        .filter((f) => {
                          if (f.id === activeFace.id) return false;
                          if (activeFace.script === 'latin') return f.script !== 'latin';
                          if (activeFace.script === 'arabic') return f.script !== 'arabic';
                          return true;
                        })
                        .map((f) => ({
                          value: f.id,
                          label: f.name,
                          badge: f.script === 'arabic' ? 'AR' : f.script === 'latin' ? 'EN' : 'EN+AR',
                          fontFamily: f.family,
                        })),
                    ]}
                  />
                  <p className="text-[10.5px] leading-snug text-[#5c636d]">
                    {activeFace.glyphSet
                      ? t(uiLanguage, 'glyphArabicFallbackNote')
                      : t(uiLanguage, 'pairedFaceHint')}
                  </p>
                </div>

                {/* Search & filter row */}
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5c636d]" />
                    <input
                      type="text"
                      value={faceSearch}
                      onChange={(e) => setFaceSearch(e.target.value)}
                      aria-label={t(uiLanguage, 'searchFaces')}
                      placeholder={t(uiLanguage, 'searchFaces')}
                      className="w-full rounded-lg border border-[#1e242b]/35 bg-white py-1.5 ps-8 pe-2 text-xs focus:border-[#1e242b]"
                    />
                  </div>
                  <StudioSelect<ScriptFilter>
                    variant="compact"
                    value={scriptFilter}
                    onChange={setScriptFilter}
                    ariaLabel={t(uiLanguage, 'filterByScript')}
                    menuMinWidth={112}
                    options={[
                      { value: 'all', label: t(uiLanguage, 'allLangs') },
                      { value: 'latin', label: 'EN' },
                      { value: 'arabic', label: 'عربي' },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setOnlyFavs((v) => !v)}
                    aria-label={t(uiLanguage, 'favorites')}
                    aria-pressed={onlyFavs}
                    title={t(uiLanguage, 'favorites')}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                      onlyFavs
                        ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026]'
                        : 'border-[#1e242b]/35 bg-white text-[#5c636d]'
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${onlyFavs ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                </div>

                {/* Upload custom handwriting font */}
                <input
                  ref={fontInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  className="hidden"
                  onChange={handleFontUpload}
                />
                <div className="flex items-center justify-between text-[11px] text-[#5c636d]">
                  <span>
                    {filteredFaces.length} {t(uiLanguage, 'facesCount')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        openAuthPrompt(t(uiLanguage, 'authPromptUploadFont'));
                        return;
                      }
                      fontInputRef.current?.click();
                    }}
                    className="flex items-center gap-1 font-bold text-[#2347a8] hover:underline cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    <span>{t(uiLanguage, 'uploadFont')}</span>
                  </button>
                </div>

                {/* Subtle drag & drop font hint */}
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      openAuthPrompt(t(uiLanguage, 'authPromptUploadFont'));
                      return;
                    }
                    fontInputRef.current?.click();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#1e242b]/35 bg-[#f7f5f0]/70 px-2.5 py-2 text-[11px] font-semibold text-[#5c636d] transition-colors hover:border-[#1e242b] hover:bg-[#ecd66d]/25 hover:text-[#1b2026] cursor-pointer"
                >
                  <Type className="h-3.5 w-3.5 text-[#2347a8]" />
                  <span>{t(uiLanguage, 'dndFontDropHint')}</span>
                </button>

                {/* Font cards grid */}
                <div className="grid grid-cols-2 gap-2">
                  {filteredFaces.map((f) => {
                    const selected = active.typography.faceId === f.id;
                    const fav = favoriteFaceIds.includes(f.id);
                    return (
                      <div
                        key={f.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        onClick={() => selectFace(f.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectFace(f.id);
                          }
                        }}
                        className={`relative flex flex-col justify-between rounded-xl border-2 p-2.5 text-center transition-all cursor-pointer ${
                          selected
                            ? 'border-[#1e242b] bg-[#ece7d8] shadow-[2.5px_2.5px_0px_#1e242b]'
                            : 'border-[#1e242b]/20 bg-white hover:border-[#1e242b]/65'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteFace(f.id);
                          }}
                          aria-label={t(uiLanguage, 'favoriteFont')}
                          className="absolute top-1.5 end-1.5 text-[#5c636d] hover:text-[#b78900] cursor-pointer"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              fav ? 'fill-[#ecd66d] text-[#1e242b]' : ''
                            }`}
                          />
                        </button>
                        <div
                          className="my-1.5 px-1 truncate text-[16px] leading-snug text-[#1b2026]"
                          style={{ fontFamily: f.family }}
                          dir={f.script !== 'latin' ? 'rtl' : 'ltr'}
                          title={f.sampleText}
                        >
                          {f.sampleText}
                        </div>
                        <div>
                          <div className="truncate text-[11px] font-bold text-[#1b2026]">
                            {f.name}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <span
                                key={i}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  i < f.realism ? 'bg-[#245c43]' : 'bg-[#d0cdc2]'
                                }`}
                              />
                            ))}
                            <span className="ms-1 text-[9.5px] font-bold text-[#245c43]">
                              {f.realism}/5
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* SIZE & SPACING */}
          {activeTab === 'size' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'autoSize')}
                  </div>
                  <p className="text-[11px] leading-snug text-[#5c636d]">
                    {t(uiLanguage, 'autoSizeDesc')}
                  </p>
                </div>
                <Toggle
                  checked={active.typography.autoSize}
                  onChange={(v) => {
                    updateTypography({
                      autoSize: v,
                      ...(v
                        ? {
                            fontSize: activeFace.defaultSize,
                            lineHeight: activeFace.lineHeightFactor,
                          }
                        : {}),
                    });
                  }}
                />
              </div>

              <div className="grid grid-cols-6 gap-1">
                {sizePresets.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => updateTypography({ fontSize: sz, autoSize: false })}
                    className={`rounded-lg border py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      Math.round(active.typography.fontSize) === sz
                        ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[1.5px_1.5px_0px_#1e242b]'
                        : 'border-[#1e242b]/20 bg-white hover:border-[#1e242b]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              {/* Font size stepper + slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{t(uiLanguage, 'fontSize')}</span>
                  <div className="flex items-center rounded-lg border-2 border-[#1e242b] bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        updateTypography({
                          fontSize: Math.max(16, active.typography.fontSize - 1),
                          autoSize: false,
                        })
                      }
                      className="px-2 py-1 hover:bg-[#ebe7dc] cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-2 text-xs font-bold tabular-nums">
                      {Math.round(active.typography.fontSize)} px
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTypography({
                          fontSize: Math.min(54, active.typography.fontSize + 1),
                          autoSize: false,
                        })
                      }
                      className="px-2 py-1 hover:bg-[#ebe7dc] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <StudioSlider
                  value={active.typography.fontSize}
                  min={16}
                  max={54}
                  onChange={(v) => updateTypography({ fontSize: v, autoSize: false })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>{t(uiLanguage, 'lineHeight')}</span>
                  <span className="rounded-full border border-[#1e242b]/30 bg-white px-2 text-[11px]">
                    {active.typography.lineHeight.toFixed(2)}×
                  </span>
                </div>
                <StudioSlider
                  value={active.typography.lineHeight}
                  min={1.0}
                  max={2.4}
                  step={0.02}
                  onChange={(v) => updateTypography({ lineHeight: v })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>{t(uiLanguage, 'letterSpacing')}</span>
                  <span className="rounded-full border border-[#1e242b]/30 bg-white px-2 text-[11px]">
                    {active.typography.letterSpacing.toFixed(1)} px
                  </span>
                </div>
                <StudioSlider
                  value={active.typography.letterSpacing}
                  min={-2}
                  max={6}
                  step={0.5}
                  onChange={(v) => updateTypography({ letterSpacing: v })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>{t(uiLanguage, 'wordSpacing')}</span>
                  <span className="rounded-full border border-[#1e242b]/30 bg-white px-2 text-[11px]">
                    {Math.round(active.typography.wordSpacing)} px
                  </span>
                </div>
                <StudioSlider
                  value={active.typography.wordSpacing}
                  min={-4}
                  max={18}
                  step={1}
                  onChange={(v) => updateTypography({ wordSpacing: v })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>{t(uiLanguage, 'paragraphSpacing')}</span>
                  <span className="rounded-full border border-[#1e242b]/30 bg-white px-2 text-[11px]">
                    {Math.round(active.typography.paragraphSpacing)} px
                  </span>
                </div>
                <StudioSlider
                  value={active.typography.paragraphSpacing}
                  min={0}
                  max={36}
                  step={1}
                  onChange={(v) => updateTypography({ paragraphSpacing: v })}
                />
              </div>
            </div>
          )}

          {/* PAPER & NOTEBOOK */}
          {activeTab === 'paper' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 rounded-xl border-2 border-[#1e242b] bg-[#ebe7dc] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => updatePaper({ category: 'flat' })}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    active.paper.category === 'flat'
                      ? 'bg-[#ecd66d] text-[#1b2026] border border-[#1e242b]'
                      : 'text-[#5c636d]'
                  }`}
                >
                  {t(uiLanguage, 'flatSheet')}
                </button>
                <button
                  type="button"
                  onClick={() => updatePaper({ category: 'mockup' })}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    active.paper.category === 'mockup'
                      ? 'bg-[#ecd66d] text-[#1b2026] border border-[#1e242b]'
                      : 'text-[#5c636d]'
                  }`}
                >
                  {t(uiLanguage, 'notebookPhoto')}
                </button>
              </div>

              <p className="text-[11px] text-[#5c636d] leading-snug">
                {t(uiLanguage, 'paperHint')}
              </p>

              {active.paper.category === 'flat' ? (
                <div className="grid grid-cols-2 gap-2">
                  {FLAT_PAPER_OPTIONS.map((p) => {
                    const selected = active.paper.flatKind === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => updatePaper({ flatKind: p.id })}
                        className={`flex flex-col rounded-xl border-2 p-2 text-start transition-all cursor-pointer ${
                          selected
                            ? 'border-[#1e242b] bg-[#ece7d8] shadow-[2px_2px_0px_#1e242b]'
                            : 'border-[#1e242b]/20 bg-white hover:border-[#1e242b]'
                        }`}
                      >
                        <div
                          className="mb-1.5 h-16 w-full rounded-md border border-[#1e242b]/25"
                          style={{
                            backgroundColor: p.tint,
                            backgroundImage:
                              p.id === 'grid'
                                ? `linear-gradient(${p.lineColor} 1px, transparent 1px), linear-gradient(90deg, ${p.lineColor} 1px, transparent 1px)`
                                : p.id === 'dotted'
                                  ? `radial-gradient(${p.lineColor} 1.2px, transparent 1.2px)`
                                  : p.id === 'blank'
                                    ? 'none'
                                    : `repeating-linear-gradient(to bottom, transparent 0 11px, ${p.lineColor} 11px 12px)`,
                            backgroundSize:
                              p.id === 'grid' || p.id === 'dotted' ? '12px 12px' : undefined,
                          }}
                        />
                        <span className="text-[11px] font-bold text-[#1b2026]">
                          {uiLanguage === 'ar' ? p.nameAr : p.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {MOCKUP_PAPER_OPTIONS.map((m) => {
                      const selected = active.paper.mockupKind === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            updatePaper({ mockupKind: m.id, category: 'mockup' });
                            if (m.recommendedMargins) {
                              updateMargins(m.recommendedMargins);
                            }
                          }}
                          className={`flex flex-col rounded-xl border-2 p-1.5 text-start transition-all cursor-pointer ${
                            selected
                              ? 'border-[#1e242b] bg-[#ece7d8] shadow-[2px_2px_0px_#1e242b]'
                              : 'border-[#1e242b]/20 bg-white hover:border-[#1e242b]'
                          }`}
                        >
                          {m.imageUrl ? (
                            <div className="mb-1.5 h-24 w-full overflow-hidden rounded-md border border-[#1e242b]/25 bg-[#e6e3da]">
                              <img
                                src={m.imageUrl}
                                alt={m.name}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div
                              className="mb-1.5 flex h-24 w-full items-center justify-center rounded-md p-2"
                              style={{ backgroundColor: m.deskBg }}
                            >
                              <div
                                className="h-full w-4/5 rounded-[2px] border border-black/20"
                                style={{
                                  backgroundColor: m.tint,
                                  backgroundImage:
                                    'repeating-linear-gradient(to bottom, transparent 0 8px, rgba(92,118,154,0.35) 8px 9px)',
                                }}
                              />
                            </div>
                          )}
                          <span className="px-0.5 text-[11px] font-bold text-[#1b2026]">
                            {uiLanguage === 'ar' ? m.nameAr : m.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoUpload}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        openAuthPrompt(t(uiLanguage, 'authPromptUploadPhoto'));
                        return;
                      }
                      photoInputRef.current?.click();
                    }}
                    className="flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#1e242b]/35 bg-[#f7f5f0]/80 px-3 py-3 text-center transition-colors hover:border-[#1e242b] hover:bg-[#ecd66d]/25 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1b2026]">
                      <ImagePlus className="h-4 w-4 text-[#245c43]" />
                      <span>{t(uiLanguage, 'uploadPhoto')}</span>
                    </div>
                    <span className="text-[10.5px] font-medium text-[#5c636d]">
                      {t(uiLanguage, 'dndPageDropHint')}
                    </span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#1e242b]/15 pt-3">
                <span className="text-xs font-bold">{t(uiLanguage, 'showPageNum')}</span>
                <Toggle
                  checked={active.paper.showPageNumber}
                  onChange={(v) => updatePaper({ showPageNumber: v })}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-[#1e242b]/20 bg-[#f7f5f0]/80 p-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#1b2026]">
                    {t(uiLanguage, 'tablesAndCodeTitle')}
                  </div>
                  <p className="text-[10.5px] leading-snug text-[#5c636d]">
                    {t(uiLanguage, 'tablesAndCodeDesc')}
                  </p>
                </div>

                <TintRow
                  label={t(uiLanguage, 'tableHeaderFill')}
                  value={active.paper.tableHeaderTint}
                  defaultLabel={t(uiLanguage, 'fillDefault')}
                  customLabel={t(uiLanguage, 'fillCustom')}
                  onChange={(hex) => updatePaper({ tableHeaderTint: hex })}
                />

                <TintRow
                  label={t(uiLanguage, 'tableBodyFill')}
                  value={active.paper.tableBodyTint}
                  defaultLabel={t(uiLanguage, 'fillDefault')}
                  customLabel={t(uiLanguage, 'fillCustom')}
                  onChange={(hex) => updatePaper({ tableBodyTint: hex })}
                />

                <TintRow
                  label={t(uiLanguage, 'codeBlockFill')}
                  value={active.paper.codeBoxTint}
                  defaultLabel={t(uiLanguage, 'fillDefault')}
                  customLabel={t(uiLanguage, 'fillCustom')}
                  onChange={(hex) => updatePaper({ codeBoxTint: hex })}
                />
              </div>
            </div>
          )}

          {/* REALISM */}
          {activeTab === 'realism' && (
            <div className="space-y-4">
              <p className="text-[11px] leading-snug text-[#5c636d]">
                {t(uiLanguage, 'realismHint')}
              </p>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-bold">
                  <span>{t(uiLanguage, 'tidy')}</span>
                  <span className="text-[#245c43]">{t(uiLanguage, 'natural')}</span>
                  <span>{t(uiLanguage, 'loose')}</span>
                </div>
                <StudioSlider
                  value={active.realism.level}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => setRealismMasterLevel(v)}
                />
              </div>

              <div className="space-y-1.5 border-t border-[#1e242b]/15 pt-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{t(uiLanguage, 'fatigue')}</span>
                  <span className="text-[#245c43]">
                    {Math.round((active.realism.fatigue ?? 0) * 100)}%
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-[#5c636d]">
                  {t(uiLanguage, 'fatigueDesc')}
                </p>
                <StudioSlider
                  value={active.realism.fatigue ?? 0}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => updateRealism({ fatigue: v })}
                />
              </div>

              <div className="flex items-start justify-between gap-2 border-t border-[#1e242b]/15 pt-3">
                <div>
                  <div className="text-xs font-bold">{t(uiLanguage, 'corrections')}</div>
                  <p className="text-[11px] text-[#5c636d]">
                    {t(uiLanguage, 'correctionsDesc')}
                  </p>
                </div>
                <Toggle
                  checked={active.realism.corrections}
                  onChange={(v) => updateRealism({ corrections: v })}
                />
              </div>

              {/* Fine control accordion */}
              <div className="rounded-xl border border-[#1e242b]/25 bg-white">
                <button
                  type="button"
                  onClick={() => setFineOpen((v) => !v)}
                  className="flex w-full items-center gap-1.5 px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  {fineOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  )}
                  <span>{t(uiLanguage, 'fineControl')}</span>
                </button>
                {fineOpen && (
                  <div className="space-y-3 border-t border-[#1e242b]/15 px-3 py-2.5">
                    {(
                      [
                        ['baselineJitter', 'baselineJitter'],
                        ['slantJitter', 'slantJitter'],
                        ['spacingJitter', 'spacingJitter'],
                        ['opacityJitter', 'opacityJitter'],
                        ['scaleJitter', 'scaleJitter'],
                      ] as const
                    ).map(([field, labelKey]) => (
                      <div key={field} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span>{t(uiLanguage, labelKey)}</span>
                          <span>{Math.round(active.realism[field] * 100)}%</span>
                        </div>
                        <StudioSlider
                          value={active.realism[field]}
                          min={0}
                          max={1}
                          step={0.02}
                          onChange={(v) => updateRealism({ [field]: v })}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Page look toggles */}
              <div className="space-y-3 border-t border-[#1e242b]/15 pt-3">
                <div className="text-xs font-extrabold">{t(uiLanguage, 'pageLook')}</div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold">{t(uiLanguage, 'paperGrain')}</div>
                    <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'paperGrainDesc')}</p>
                  </div>
                  <Toggle
                    checked={active.realism.paperGrain}
                    onChange={(v) => updateRealism({ paperGrain: v })}
                  />
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold">{t(uiLanguage, 'shading')}</div>
                    <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'shadingDesc')}</p>
                  </div>
                  <Toggle
                    checked={active.realism.shading}
                    onChange={(v) => updateRealism({ shading: v })}
                  />
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold">{t(uiLanguage, 'cameraBlur')}</div>
                    <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'cameraBlurDesc')}</p>
                  </div>
                  <Toggle
                    checked={active.realism.cameraBlur}
                    onChange={(v) => updateRealism({ cameraBlur: v })}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span>{t(uiLanguage, 'intensity')}</span>
                    <span className="rounded-full border border-[#1e242b]/30 bg-white px-2 text-[11px]">
                      {Math.round(active.realism.pageEffectIntensity)}%
                    </span>
                  </div>
                  <StudioSlider
                    value={active.realism.pageEffectIntensity}
                    min={5}
                    max={100}
                    onChange={(v) => updateRealism({ pageEffectIntensity: v })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* MARGINS */}
          {activeTab === 'margins' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="font-semibold text-[#5c636d]">
                  {t(uiLanguage, 'customMargins')}
                </span>
                <div className="flex items-center gap-2 font-bold text-[#2347a8]">
                  <button
                    type="button"
                    onClick={() => updateMargins({ linkAll: !active.margins.linkAll })}
                    className={`hover:underline cursor-pointer ${
                      active.margins.linkAll ? 'text-[#245c43] underline' : ''
                    }`}
                  >
                    {t(uiLanguage, 'linkAll')}
                  </button>
                  <button
                    type="button"
                    onClick={resetMarginsToPaper}
                    className="hover:underline cursor-pointer"
                  >
                    {t(uiLanguage, 'resetPaper')}
                  </button>
                  <button
                    type="button"
                    onClick={autoFitMargins}
                    className="hover:underline cursor-pointer"
                  >
                    {t(uiLanguage, 'autoFit')}
                  </button>
                </div>
              </div>

              {/* Visual mm box editor */}
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#1e242b]/20 bg-[#e6e3da] p-4">
                <label className="flex items-center gap-1 rounded-lg border-2 border-[#1e242b] bg-white px-2 py-1 text-xs font-bold">
                  <input
                    type="number"
                    min={6}
                    max={65}
                    value={active.margins.top}
                    onChange={(e) => updateMargins({ top: Number(e.target.value) || 6 })}
                    className="w-10 text-center outline-none tabular-nums"
                  />
                  <span className="text-[10px] text-[#5c636d]">{t(uiLanguage, 'unitMm')}</span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 rounded-lg border-2 border-[#1e242b] bg-white px-2 py-1 text-xs font-bold">
                    <input
                      type="number"
                      min={6}
                      max={65}
                      value={active.margins.left}
                      onChange={(e) => updateMargins({ left: Number(e.target.value) || 6 })}
                      className="w-10 text-center outline-none tabular-nums"
                    />
                    <span className="text-[10px] text-[#5c636d]">{t(uiLanguage, 'unitMm')}</span>
                  </label>

                  <div className="flex h-28 w-20 items-center justify-center rounded border border-[#1e242b]/40 bg-white p-1.5">
                    <div
                      className="h-full w-full border border-dashed border-[#245c43]"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, transparent 0 7px, rgba(92,118,154,0.35) 7px 8px)',
                      }}
                    />
                  </div>

                  <label className="flex items-center gap-1 rounded-lg border-2 border-[#1e242b] bg-white px-2 py-1 text-xs font-bold">
                    <input
                      type="number"
                      min={6}
                      max={65}
                      value={active.margins.right}
                      onChange={(e) => updateMargins({ right: Number(e.target.value) || 6 })}
                      className="w-10 text-center outline-none tabular-nums"
                    />
                    <span className="text-[10px] text-[#5c636d]">{t(uiLanguage, 'unitMm')}</span>
                  </label>
                </div>

                <label className="flex items-center gap-1 rounded-lg border-2 border-[#1e242b] bg-white px-2 py-1 text-xs font-bold">
                  <input
                    type="number"
                    min={6}
                    max={65}
                    value={active.margins.bottom}
                    onChange={(e) => updateMargins({ bottom: Number(e.target.value) || 6 })}
                    className="w-10 text-center outline-none tabular-nums"
                  />
                  <span className="text-[10px] text-[#5c636d]">{t(uiLanguage, 'unitMm')}</span>
                </label>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">{t(uiLanguage, 'mirrorEven')}</div>
                  <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'mirrorEvenDesc')}</p>
                </div>
                <Toggle
                  checked={active.margins.mirrorEvenPages}
                  onChange={(v) => updateMargins({ mirrorEvenPages: v })}
                />
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">{t(uiLanguage, 'showHandles')}</div>
                  <p className="text-[11px] text-[#5c636d]">{t(uiLanguage, 'showHandlesDesc')}</p>
                </div>
                <Toggle
                  checked={active.margins.showHandles}
                  onChange={(v) => updateMargins({ showHandles: v })}
                />
              </div>
            </div>
          )}
        </div>

        {/* Respectful compact ad slot — rendered only when a live ad is configured */}
        {hasLiveInspectorAd && (
          <div className="border-t border-[#1e242b]/15 bg-[#f3f1ea] px-2.5 py-2">
            <AdSlot
              slotId={import.meta.env.VITE_ADSENSE_SLOT_INSPECTOR as string | undefined}
              format="compact"
            />
          </div>
        )}
      </div>

      {/* Vertical Category Rail */}
      <nav className="flex w-[76px] shrink-0 flex-col items-center justify-between border-s-2 border-[#1e242b] bg-[#ebe8df] py-2.5 px-1">
        <div className="flex w-full flex-col items-center gap-2">
          {railItems.map((item) => {
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-2 text-center transition-all cursor-pointer ${
                  selected
                    ? 'border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]'
                    : 'border-transparent hover:bg-white/60'
                }`}
              >
                <div className="mb-0.5">{item.icon}</div>
                <span className="text-[10.5px] font-extrabold leading-tight text-[#1b2026]">
                  {item.label}
                </span>
                <span className="w-full truncate text-[9px] font-medium text-[#5c636d]">
                  {item.sub}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={resetActiveLook}
          className="flex flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[10px] font-bold text-[#5c636d] hover:bg-white/70 hover:text-[#1b2026] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t(uiLanguage, 'reset')}</span>
        </button>
      </nav>
    </aside>
  );
};
