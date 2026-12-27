import { create } from 'zustand';
import { get, set } from 'idb-keyval';
import {
  ARABIC_DEFAULT_REALISM,
  DEFAULT_MARGINS,
  DEFAULT_PAPER,
  DEFAULT_REALISM,
  DEFAULT_TYPOGRAPHY,
  FLAT_PAPER_OPTIONS,
  HANDWRITING_FACES,
  LOOK_PRESETS,
  MOCKUP_PAPER_OPTIONS,
  SAMPLE_MARKDOWN,
  SAMPLE_MARKDOWN_AR,
} from '../data/catalog';
import { deriveTitleFromContent, resolveAutoTitle } from '../engine/titleHelper';
import type {
  AuthUser,
  CustomMockup,
  HandwritingFace,
  InspectorTab,
  LookPreset,
  Manuscript,
  MarginBox,
  MobileTab,
  PaperConfig,
  RealismProfile,
  StudioState,
  TypographyConfig,
  UILanguage,
} from '../types/studio';

const STORAGE_KEY = 'inkcraft_studio_v1';

interface PersistedPayload {
  uiLanguage: UILanguage;
  manuscripts: Manuscript[];
  activeId: string;
  favoriteFaceIds: string[];
  customFaces: HandwritingFace[];
  customMockups?: CustomMockup[];
  customLooks?: LookPreset[];
  signatureDataUrl?: string;
  demoUser?: AuthUser | null;
}

function makeId(): string {
  return `ms_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultManuscript(
  title = 'Data Communication Notes',
  content = SAMPLE_MARKDOWN,
  titleLocked = true
): Manuscript {
  return {
    id: makeId(),
    title,
    titleLocked,
    content,
    direction: 'auto',
    updatedAt: Date.now(),
    seed: Math.floor(Math.random() * 1_000_000),
    typography: { ...DEFAULT_TYPOGRAPHY },
    paper: { ...DEFAULT_PAPER },
    realism: { ...DEFAULT_REALISM },
    margins: { ...DEFAULT_MARGINS },
  };
}

function createArabicSampleManuscript(): Manuscript {
  return {
    id: makeId(),
    title: 'ملخص شبكات الحاسوب',
    titleLocked: true,
    content: SAMPLE_MARKDOWN_AR,
    direction: 'auto',
    updatedAt: Date.now() - 60_000,
    seed: Math.floor(Math.random() * 1_000_000),
    typography: {
      ...DEFAULT_TYPOGRAPHY,
      faceId: 'aref-ruqaa',
      fontSize: 31,
      lineHeight: 1.55,
      inkColor: '#193b8f',
    },
    paper: { ...DEFAULT_PAPER, flatKind: 'ruled' },
    realism: { ...ARABIC_DEFAULT_REALISM },
    margins: { ...DEFAULT_MARGINS, right: 34, left: 26 },
  };
}

export interface StudioActions {
  hydrate: () => Promise<void>;
  setUiLanguage: (lang: UILanguage) => void;
  setActiveInspectorTab: (tab: InspectorTab) => void;
  setActiveMobileTab: (tab: MobileTab) => void;
  setCurrentPage: (page: number) => void;
  setTotalPages: (total: number) => void;
  setFullscreenPreview: (open: boolean) => void;
  setDocumentsOpen: (open: boolean) => void;
  setExportOpen: (open: boolean) => void;
  setCustomOpen: (open: boolean, tab?: 'page' | 'font') => void;

  // Manuscript CRUD
  selectManuscript: (id: string) => void;
  createManuscript: (
    title?: string,
    content?: string,
    meta?: { sourceType?: 'note' | 'pdf'; sourceFileName?: string }
  ) => void;
  duplicateManuscript: (id: string) => void;
  deleteManuscript: (id: string) => void;
  restoreManuscript: (manuscript: Manuscript, index?: number) => void;
  updateActiveTitle: (title: string) => void;
  updateActiveContent: (content: string) => void;
  markActiveSource: (meta: { sourceType: 'note' | 'pdf'; sourceFileName?: string }) => void;
  markActiveExported: () => void;
  rewriteSeed: () => void;

  // Style mutations on active manuscript
  updateTypography: (patch: Partial<TypographyConfig>) => void;
  selectFace: (faceId: string) => void;
  updatePaper: (patch: Partial<PaperConfig>) => void;
  updateRealism: (patch: Partial<RealismProfile>) => void;
  setRealismMasterLevel: (level: number) => void;
  updateMargins: (patch: Partial<MarginBox>) => void;
  resetMarginsToPaper: () => void;
  autoFitMargins: () => void;
  resetActiveLook: () => void;
  applyLookPreset: (lookId: string) => void;
  saveCustomLook: (name: string) => void;
  deleteCustomLook: (lookId: string) => void;

  // Undo / Redo
  undoContent: () => void;
  redoContent: () => void;

  // Auth & Member Features
  setUser: (user: AuthUser | null) => void;
  openAuthPrompt: (reason: string) => void;
  closeAuthPrompt: () => void;

  // Faces & favorites
  toggleFavoriteFace: (faceId: string) => void;
  addCustomFace: (face: HandwritingFace) => void;
  updateCustomFace: (face: HandwritingFace) => void;
  deleteCustomFace: (faceId: string) => void;

  // Custom Notebook Mockups
  addCustomMockup: (mockup: CustomMockup) => void;
  updateCustomMockup: (mockup: CustomMockup) => void;
  deleteCustomMockup: (mockupId: string) => void;
  selectCustomMockup: (mockupId: string) => void;

  // Private personal signature stamp ([[signature]])
  setSignatureDataUrl: (dataUrl: string | undefined) => void;

  // Immediately write any pending debounced changes to IndexedDB (e.g. before OAuth redirect)
  flushPersist: () => Promise<void>;

  // Helper getters
  getActiveManuscript: () => Manuscript;
  getAllFaces: () => HandwritingFace[];
}

let persistTimer: number | null = null;

async function persistNow(getState: () => StudioState & StudioActions): Promise<void> {
  if (persistTimer) {
    window.clearTimeout(persistTimer);
    persistTimer = null;
  }
  const s = getState();
  const payload: PersistedPayload = {
    uiLanguage: s.uiLanguage,
    manuscripts: s.manuscripts,
    activeId: s.activeId,
    favoriteFaceIds: s.favoriteFaceIds,
    customFaces: s.customFaces,
    customMockups: s.customMockups,
    customLooks: s.customLooks,
    signatureDataUrl: s.signatureDataUrl,
    demoUser: s.user?.provider === 'demo' ? s.user : null,
  };
  try {
    await set(STORAGE_KEY, payload);
    useStudioStore.setState({ isSaved: true });
  } catch {
    // Ignore quota errors gracefully
  }
}

function schedulePersist(getState: () => StudioState & StudioActions) {
  if (persistTimer) window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    void persistNow(getState);
  }, 350);
}

const initialEn = createDefaultManuscript();
const initialAr = createArabicSampleManuscript();

export const useStudioStore = create<StudioState & StudioActions>((setState, getState) => {
  const mutateActive = (updater: (m: Manuscript) => Manuscript, clearLook = false) => {
    setState((state) => ({
      isSaved: false,
      activeLookId: clearLook ? null : state.activeLookId,
      manuscripts: state.manuscripts.map((m) =>
        m.id === state.activeId ? { ...updater(m), updatedAt: Date.now() } : m
      ),
    }));
    schedulePersist(getState);
  };

  return {
    uiLanguage: 'en',
    manuscripts: [initialEn, initialAr],
    activeId: initialEn.id,
    favoriteFaceIds: ['caveat', 'kalam', 'reenie-beanie', 'aref-ruqaa', 'playpen-sans-arabic', 'gulzar'],
    customFaces: [],
    customMockups: [],
    customLooks: [],
    signatureDataUrl: undefined,
    activeInspectorTab: 'handwriting',
    activeMobileTab: 'write',
    currentPage: 1,
    totalPages: 1,
    isFullscreenPreview: false,
    isDocumentsOpen: false,
    isExportOpen: false,
    isCustomOpen: false,
    customModalTab: 'page',
    isSaved: true,
    activeLookId: null,
    historyPast: [],
    historyFuture: [],
    user: null,
    authPromptReason: null,

    hydrate: async () => {
      try {
        const saved = await get<PersistedPayload>(STORAGE_KEY);
        if (saved && Array.isArray(saved.manuscripts) && saved.manuscripts.length > 0) {
          // Register any persisted custom fonts
          if (saved.customFaces?.length) {
            for (const cf of saved.customFaces) {
              if (cf.dataUrl) {
                const fontFace = new FontFace(cf.name, `url(${cf.dataUrl})`);
                fontFace
                  .load()
                  .then((loaded) => document.fonts.add(loaded))
                  .catch(() => {});
              }
            }
          }
          setState({
            uiLanguage: saved.uiLanguage ?? 'en',
            manuscripts: saved.manuscripts,
            activeId: saved.manuscripts.some((m) => m.id === saved.activeId)
              ? saved.activeId
              : saved.manuscripts[0].id,
            favoriteFaceIds: saved.favoriteFaceIds ?? [],
            customFaces: saved.customFaces ?? [],
            customMockups: saved.customMockups ?? [],
            customLooks: saved.customLooks ?? [],
            signatureDataUrl: saved.signatureDataUrl,
            user: getState().user ?? saved.demoUser ?? null,
            isSaved: true,
          });
        }
      } catch {
        // Fallback to seeded manuscripts
      }
    },

    setUiLanguage: (lang) => {
      setState({ uiLanguage: lang });
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
      schedulePersist(getState);
    },

    setActiveInspectorTab: (tab) => setState({ activeInspectorTab: tab }),
    setActiveMobileTab: (tab) => setState({ activeMobileTab: tab }),
    setCurrentPage: (page) =>
      setState((s) => ({
        currentPage: Math.max(1, Math.min(page, Math.max(1, s.totalPages))),
      })),
    setTotalPages: (total) =>
      setState((s) => ({
        totalPages: Math.max(1, total),
        currentPage: Math.min(s.currentPage, Math.max(1, total)),
      })),
    setFullscreenPreview: (open) => setState({ isFullscreenPreview: open }),
    setDocumentsOpen: (open) => setState({ isDocumentsOpen: open }),
    setExportOpen: (open) => setState({ isExportOpen: open }),
    setCustomOpen: (open, tab) =>
      setState((s) => ({
        isCustomOpen: open,
        customModalTab: tab ?? s.customModalTab,
      })),

    selectManuscript: (id) => {
      setState({ activeId: id, currentPage: 1, isDocumentsOpen: false });
      schedulePersist(getState);
    },

    createManuscript: (title, content, meta) => {
      const nextContent = content ?? '';
      const hasExplicitTitle = title !== undefined && title.trim().length > 0;
      const derivedTitle = hasExplicitTitle
        ? title!.trim()
        : deriveTitleFromContent(nextContent);
      const m = createDefaultManuscript(derivedTitle, nextContent, hasExplicitTitle);
      if (meta?.sourceType) m.sourceType = meta.sourceType;
      if (meta?.sourceFileName) m.sourceFileName = meta.sourceFileName;
      setState((s) => ({
        manuscripts: [m, ...s.manuscripts],
        activeId: m.id,
        currentPage: 1,
        isDocumentsOpen: false,
        isSaved: false,
      }));
      schedulePersist(getState);
    },

    duplicateManuscript: (id) => {
      const orig = getState().manuscripts.find((m) => m.id === id);
      if (!orig) return;
      const copy: Manuscript = {
        ...orig,
        id: makeId(),
        title: orig.title ? `${orig.title} (copy)` : '',
        titleLocked: orig.title ? true : false,
        updatedAt: Date.now(),
        seed: Math.floor(Math.random() * 1_000_000),
      };
      setState((s) => ({
        manuscripts: [copy, ...s.manuscripts],
        activeId: copy.id,
        currentPage: 1,
        isSaved: false,
      }));
      schedulePersist(getState);
    },

    deleteManuscript: (id) => {
      setState((s) => {
        if (s.manuscripts.length <= 1) return s;
        const remaining = s.manuscripts.filter((m) => m.id !== id);
        return {
          manuscripts: remaining,
          activeId: s.activeId === id ? remaining[0].id : s.activeId,
          currentPage: 1,
          isSaved: false,
        };
      });
      schedulePersist(getState);
    },

    restoreManuscript: (manuscript, index) => {
      setState((s) => {
        if (s.manuscripts.some((m) => m.id === manuscript.id)) return s;
        const next = [...s.manuscripts];
        const insertAt =
          typeof index === 'number' && index >= 0 && index <= next.length ? index : 0;
        next.splice(insertAt, 0, manuscript);
        return {
          manuscripts: next,
          activeId: manuscript.id,
          currentPage: 1,
          isSaved: false,
        };
      });
      schedulePersist(getState);
    },

    updateActiveTitle: (title) =>
      mutateActive((m) => ({
        ...m,
        title,
        titleLocked: title.trim().length > 0,
      })),
    markActiveSource: (meta) =>
      mutateActive((m) => ({
        ...m,
        sourceType: meta.sourceType,
        sourceFileName: meta.sourceFileName,
      })),
    markActiveExported: () => mutateActive((m) => ({ ...m, lastExportedAt: Date.now() })),
    updateActiveContent: (content) => {
      const prev = getState().getActiveManuscript().content;
      if (prev === content) return;
      setState((s) => ({
        historyPast: [...s.historyPast.slice(-29), prev],
        historyFuture: [],
      }));
      mutateActive((m) => ({
        ...m,
        content,
        title: resolveAutoTitle(m, content),
      }));
    },
    undoContent: () => {
      const s = getState();
      if (s.historyPast.length === 0) return;
      const previous = s.historyPast[s.historyPast.length - 1];
      const current = s.getActiveManuscript().content;
      setState({
        historyPast: s.historyPast.slice(0, -1),
        historyFuture: [current, ...s.historyFuture.slice(0, 29)],
      });
      mutateActive((m) => ({
        ...m,
        content: previous,
        title: resolveAutoTitle(m, previous),
      }));
    },
    redoContent: () => {
      const s = getState();
      if (s.historyFuture.length === 0) return;
      const next = s.historyFuture[0];
      const current = s.getActiveManuscript().content;
      setState({
        historyPast: [...s.historyPast.slice(-29), current],
        historyFuture: s.historyFuture.slice(1),
      });
      mutateActive((m) => ({
        ...m,
        content: next,
        title: resolveAutoTitle(m, next),
      }));
    },
    rewriteSeed: () =>
      mutateActive((m) => ({ ...m, seed: Math.floor(Math.random() * 1_000_000) })),

    updateTypography: (patch) =>
      mutateActive(
        (m) => ({ ...m, typography: { ...m.typography, ...patch } }),
        true
      ),

    selectFace: (faceId) => {
      const face = getState().getAllFaces().find((f) => f.id === faceId);
      mutateActive(
        (m) => ({
          ...m,
          typography: {
            ...m.typography,
            faceId,
            ...(m.typography.autoSize && face
              ? { fontSize: face.defaultSize, lineHeight: face.lineHeightFactor }
              : {}),
          },
        }),
        true
      );
    },

    updatePaper: (patch) => {
      if (patch.flatKind) {
        const option = FLAT_PAPER_OPTIONS.find((p) => p.id === patch.flatKind);
        if (option) {
          mutateActive(
            (m) => ({
              ...m,
              paper: {
                ...m.paper,
                paperTint: option.tint,
                lineColor: option.lineColor,
                marginLineColor: option.marginLineColor,
                ...patch,
              },
            }),
            true
          );
          return;
        }
      }
      mutateActive((m) => ({ ...m, paper: { ...m.paper, ...patch } }), true);
    },

    updateRealism: (patch) =>
      mutateActive(
        (m) => ({ ...m, realism: { ...m.realism, ...patch } }),
        true
      ),

    setRealismMasterLevel: (level) => {
      const clamped = Math.max(0, Math.min(1, level));
      mutateActive(
        (m) => ({
          ...m,
          realism: {
            ...m.realism,
            level: clamped,
            baselineJitter: Math.min(1, clamped * 0.95),
            slantJitter: Math.min(1, clamped * 0.85),
            spacingJitter: Math.min(1, clamped * 0.78),
            opacityJitter: Math.min(1, clamped * 0.65),
            scaleJitter: Math.min(1, clamped * 0.5),
          },
        }),
        true
      );
    },

    updateMargins: (patch) =>
      mutateActive(
        (m) => {
          const next = { ...m.margins, ...patch };
          if (next.linkAll && (patch.top !== undefined || patch.right !== undefined || patch.bottom !== undefined || patch.left !== undefined)) {
            const val = patch.top ?? patch.right ?? patch.bottom ?? patch.left ?? next.top;
            next.top = val;
            next.right = val;
            next.bottom = val;
            next.left = val;
          }
          return { ...m, margins: next };
        },
        true
      ),

    resetMarginsToPaper: () =>
      mutateActive((m) => {
        if (m.paper.category === 'mockup') {
          const mock = MOCKUP_PAPER_OPTIONS.find((opt) => opt.id === m.paper.mockupKind);
          if (mock?.recommendedMargins) {
            return {
              ...m,
              margins: {
                ...m.margins,
                ...mock.recommendedMargins,
                linkAll: false,
              },
            };
          }
        }
        return {
          ...m,
          margins: {
            ...m.margins,
            top: 22,
            bottom: 18,
            left: m.paper.flatKind === 'cornell' ? 32 : 24,
            right: 16,
            linkAll: false,
          },
        };
      }),

    autoFitMargins: () =>
      mutateActive((m) => ({
        ...m,
        margins: { ...m.margins, top: 18, right: 14, bottom: 16, left: 20, linkAll: false },
      })),

    resetActiveLook: () =>
      mutateActive((m) => ({
        ...m,
        typography: { ...DEFAULT_TYPOGRAPHY },
        paper: { ...DEFAULT_PAPER },
        realism: { ...DEFAULT_REALISM },
        margins: { ...DEFAULT_MARGINS },
      }), true),

    applyLookPreset: (lookId) => {
      const look = [...LOOK_PRESETS, ...getState().customLooks].find((l) => l.id === lookId);
      if (!look) return;
      const targetFace = getState()
        .getAllFaces()
        .find((f) => f.id === (look.typography.faceId ?? getState().getActiveManuscript().typography.faceId));
      mutateActive((m) => ({
        ...m,
        typography: {
          ...m.typography,
          ...look.typography,
          ...(targetFace && (look.typography.autoSize ?? m.typography.autoSize)
            ? { fontSize: targetFace.defaultSize, lineHeight: targetFace.lineHeightFactor }
            : {}),
        },
        paper: { ...m.paper, ...look.paper },
        realism: { ...m.realism, ...look.realism },
        margins: look.margins ? { ...m.margins, ...look.margins } : m.margins,
      }));
      setState({ activeLookId: lookId, currentPage: 1 });
    },

    saveCustomLook: (name) => {
      const m = getState().getActiveManuscript();
      const id = `look_${Date.now().toString(36)}`;
      const trimmed = name.trim() || 'My Look';
      const look: LookPreset = {
        id,
        name: trimmed,
        nameAr: trimmed,
        dotColor: m.typography.inkColor,
        typography: { ...m.typography },
        paper: { ...m.paper, customPhotoDataUrl: undefined },
        realism: { ...m.realism },
        margins: { ...m.margins },
      };
      setState((s) => ({
        customLooks: [look, ...s.customLooks],
        activeLookId: id,
      }));
      schedulePersist(getState);
    },

    deleteCustomLook: (lookId) => {
      setState((s) => ({
        customLooks: s.customLooks.filter((l) => l.id !== lookId),
        activeLookId: s.activeLookId === lookId ? null : s.activeLookId,
      }));
      schedulePersist(getState);
    },

    setUser: (user) => {
      setState({ user, authPromptReason: null });
      schedulePersist(getState);
    },
    openAuthPrompt: (reason) => setState({ authPromptReason: reason }),
    closeAuthPrompt: () => setState({ authPromptReason: null }),

    toggleFavoriteFace: (faceId) => {
      setState((s) => {
        const exists = s.favoriteFaceIds.includes(faceId);
        return {
          favoriteFaceIds: exists
            ? s.favoriteFaceIds.filter((id) => id !== faceId)
            : [...s.favoriteFaceIds, faceId],
        };
      });
      schedulePersist(getState);
    },

    addCustomFace: (face) => {
      setState((s) => ({
        customFaces: [face, ...s.customFaces],
        favoriteFaceIds: s.favoriteFaceIds.includes(face.id)
          ? s.favoriteFaceIds
          : [face.id, ...s.favoriteFaceIds],
      }));
      getState().selectFace(face.id);
      schedulePersist(getState);
    },

    updateCustomFace: (face) => {
      setState((s) => ({
        customFaces: s.customFaces.map((f) => (f.id === face.id ? face : f)),
      }));
      schedulePersist(getState);
    },

    deleteCustomFace: (faceId) => {
      setState((s) => {
        const nextFaces = s.customFaces.filter((f) => f.id !== faceId);
        const nextManuscripts = s.manuscripts.map((m) =>
          m.typography.faceId === faceId
            ? { ...m, typography: { ...m.typography, faceId: 'caveat' } }
            : m
        );
        return {
          customFaces: nextFaces,
          favoriteFaceIds: s.favoriteFaceIds.filter((id) => id !== faceId),
          manuscripts: nextManuscripts,
        };
      });
      schedulePersist(getState);
    },

    addCustomMockup: (mockup) => {
      setState((s) => ({
        customMockups: [mockup, ...s.customMockups],
      }));
      getState().selectCustomMockup(mockup.id);
      schedulePersist(getState);
    },

    updateCustomMockup: (mockup) => {
      setState((s) => ({
        customMockups: s.customMockups.map((m) => (m.id === mockup.id ? mockup : m)),
      }));
      schedulePersist(getState);
    },

    deleteCustomMockup: (mockupId) => {
      setState((s) => {
        const nextMockups = s.customMockups.filter((m) => m.id !== mockupId);
        const nextManuscripts = s.manuscripts.map((m) =>
          m.paper.customMockupId === mockupId
            ? {
                ...m,
                paper: {
                  ...m.paper,
                  customMockupId: undefined,
                  customPhotoDataUrl: undefined,
                  category: 'flat' as const,
                },
              }
            : m
        );
        return {
          customMockups: nextMockups,
          manuscripts: nextManuscripts,
        };
      });
      schedulePersist(getState);
    },

    selectCustomMockup: (mockupId) => {
      const mockup = getState().customMockups.find((m) => m.id === mockupId);
      if (!mockup) return;
      mutateActive(
        (m) => ({
          ...m,
          paper: {
            ...m.paper,
            category: 'mockup',
            mockupKind: 'custom',
            customMockupId: mockup.id,
            customPhotoDataUrl: mockup.rightPhotoDataUrl,
          },
          margins: mockup.margins
            ? { ...m.margins, ...mockup.margins }
            : m.margins,
        }),
        true
      );
    },

    setSignatureDataUrl: (dataUrl) => {
      setState({ signatureDataUrl: dataUrl, isSaved: false });
      schedulePersist(getState);
    },

    flushPersist: () => persistNow(getState),

    getActiveManuscript: () => {
      const s = getState();
      return s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0];
    },

    getAllFaces: () => [...getState().customFaces, ...HANDWRITING_FACES],
  };
});
