import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Globe,
  Link2,
  LogIn,
  Maximize2,
  Minimize2,
  NotebookPen,
  Palette,
  Shuffle,
  TextSelect,
  User,
} from 'lucide-react';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';

type ContextKind = 'preview' | 'editor' | 'studio' | 'home' | 'default';

interface MenuState {
  open: boolean;
  x: number;
  y: number;
  kind: ContextKind;
  targetEl: HTMLElement | null;
}

interface MenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  accent?: 'forest' | 'gold';
  shortcut?: string;
  onSelect: () => void;
  dividerBefore?: boolean;
}

export const StudioContextMenu: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);
  const openAuthPrompt = useStudioStore((s) => s.openAuthPrompt);
  const setExportOpen = useStudioStore((s) => s.setExportOpen);
  const setDocumentsOpen = useStudioStore((s) => s.setDocumentsOpen);
  const setActiveInspectorTab = useStudioStore((s) => s.setActiveInspectorTab);
  const setActiveMobileTab = useStudioStore((s) => s.setActiveMobileTab);
  const isFullscreen = useStudioStore((s) => s.isFullscreenPreview);
  const setFullscreen = useStudioStore((s) => s.setFullscreenPreview);
  const rewriteSeed = useStudioStore((s) => s.rewriteSeed);
  const createManuscript = useStudioStore((s) => s.createManuscript);
  const getActiveManuscript = useStudioStore((s) => s.getActiveManuscript);
  const updateActiveContent = useStudioStore((s) => s.updateActiveContent);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<MenuState>({
    open: false,
    x: 0,
    y: 0,
    kind: 'default',
    targetEl: null,
  });
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 1800);
  }, []);

  const closeMenu = useCallback(() => {
    setMenu((prev) => (prev.open ? { ...prev, open: false, targetEl: null } : prev));
  }, []);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === 'TEXTAREA' || tag === 'INPUT' || Boolean(target?.isContentEditable);
      const isCanvas = tag === 'CANVAS' || Boolean(target?.closest('.preview-stage'));
      const path = location.pathname;

      let kind: ContextKind = 'default';
      if (isEditable) {
        kind = 'editor';
      } else if (path === '/studio' && isCanvas) {
        kind = 'preview';
      } else if (path === '/studio') {
        kind = 'studio';
      } else if (path === '/home') {
        kind = 'home';
      }

      setMenu({
        open: true,
        x: e.clientX,
        y: e.clientY,
        kind,
        targetEl: target,
      });
    };

    const handleGlobalClick = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      closeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };

    const handleDismiss = () => closeMenu();

    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('mousedown', handleGlobalClick);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleDismiss);
    window.addEventListener('scroll', handleDismiss, true);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('mousedown', handleGlobalClick);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('scroll', handleDismiss, true);
    };
  }, [location.pathname, closeMenu]);

  // Clamp position inside viewport after menu renders so it never clips off-screen
  useLayoutEffect(() => {
    if (!menu.open) return;
    const pad = 10;
    const el = menuRef.current;
    const width = el?.offsetWidth ?? 232;
    const height = el?.offsetHeight ?? 280;
    const left = Math.min(Math.max(pad, menu.x), Math.max(pad, window.innerWidth - width - pad));
    const top = Math.min(Math.max(pad, menu.y), Math.max(pad, window.innerHeight - height - pad));
    setPos({ left, top });
  }, [menu.open, menu.x, menu.y]);

  const handleDownloadAction = () => {
    if (location.pathname !== '/studio') {
      navigate('/studio');
      window.setTimeout(() => {
        if (!useStudioStore.getState().user) {
          openAuthPrompt(t(uiLanguage, 'authPromptExport'));
        } else {
          setExportOpen(true);
        }
      }, 60);
      return;
    }
    if (!user) {
      openAuthPrompt(t(uiLanguage, 'authPromptExport'));
      return;
    }
    setExportOpen(true);
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(t(uiLanguage, 'ctxCopied'));
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const editableEl =
    menu.targetEl && (menu.targetEl.tagName === 'TEXTAREA' || menu.targetEl.tagName === 'INPUT')
      ? (menu.targetEl as HTMLTextAreaElement | HTMLInputElement)
      : null;

  const isStudio = location.pathname === '/studio';
  const isHome = location.pathname === '/home';

  const contextLabel =
    menu.kind === 'preview'
      ? t(uiLanguage, 'ctxPagePreview')
      : menu.kind === 'editor'
        ? t(uiLanguage, 'ctxEditor')
        : menu.kind === 'studio'
          ? t(uiLanguage, 'ctxStudio')
          : menu.kind === 'home'
            ? t(uiLanguage, 'ctxLibrary')
            : t(uiLanguage, 'brand');

  const items: MenuItem[] = [];

  // Clipboard helpers when right-clicking an input or textarea
  if (menu.kind === 'editor' && editableEl) {
    items.push(
      {
        id: 'copy-selection',
        label: t(uiLanguage, 'ctxCopySelection'),
        icon: <Copy className="h-4 w-4" />,
        shortcut: 'Ctrl+C',
        onSelect: () => {
          const start = editableEl.selectionStart ?? 0;
          const end = editableEl.selectionEnd ?? 0;
          const selected =
            end > start ? editableEl.value.slice(start, end) : editableEl.value;
          void copyText(selected);
        },
      },
      {
        id: 'paste',
        label: t(uiLanguage, 'ctxPaste'),
        icon: <ClipboardPaste className="h-4 w-4" />,
        shortcut: 'Ctrl+V',
        onSelect: async () => {
          try {
            const clip = await navigator.clipboard.readText();
            if (!clip) return;
            const start = editableEl.selectionStart ?? editableEl.value.length;
            const end = editableEl.selectionEnd ?? start;
            const next = editableEl.value.slice(0, start) + clip + editableEl.value.slice(end);
            if (isStudio && editableEl.tagName === 'TEXTAREA') {
              updateActiveContent(next);
            } else {
              const setter = Object.getOwnPropertyDescriptor(
                Object.getPrototypeOf(editableEl),
                'value'
              )?.set;
              setter?.call(editableEl, next);
              editableEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
          } catch {
            // Clipboard read may be denied by browser
          }
        },
      },
      {
        id: 'select-all',
        label: t(uiLanguage, 'ctxSelectAll'),
        icon: <TextSelect className="h-4 w-4" />,
        shortcut: 'Ctrl+A',
        onSelect: () => {
          editableEl.focus();
          editableEl.select();
        },
      }
    );
  }

  // Primary Download / Export action (always available, highlighted in forest green)
  items.push({
    id: 'download',
    label: t(uiLanguage, 'ctxDownloadPages'),
    icon: <Download className="h-4 w-4" />,
    accent: 'forest',
    dividerBefore: items.length > 0,
    onSelect: handleDownloadAction,
  });

  if (isStudio) {
    items.push(
      {
        id: 'rewrite',
        label: t(uiLanguage, 'ctxRewrite'),
        icon: <Shuffle className="h-4 w-4" />,
        accent: 'gold',
        onSelect: rewriteSeed,
      },
      {
        id: 'fullscreen',
        label: t(uiLanguage, isFullscreen ? 'ctxExitFullscreen' : 'ctxFullscreen'),
        icon: isFullscreen ? (
          <Minimize2 className="h-4 w-4" />
        ) : (
          <Maximize2 className="h-4 w-4" />
        ),
        onSelect: () => setFullscreen(!isFullscreen),
      },
      {
        id: 'copy-note',
        label: t(uiLanguage, 'ctxCopyText'),
        icon: <Copy className="h-4 w-4" />,
        onSelect: () => {
          const content = getActiveManuscript().content;
          if (content) void copyText(content);
        },
      },
      {
        id: 'new-note',
        label: t(uiLanguage, 'ctxNewNote'),
        icon: <FilePlus2 className="h-4 w-4" />,
        dividerBefore: true,
        onSelect: () => createManuscript(),
      },
      {
        id: 'manuscripts',
        label: t(uiLanguage, 'ctxMyManuscripts'),
        icon: <FolderOpen className="h-4 w-4" />,
        onSelect: () => setDocumentsOpen(true),
      },
      {
        id: 'handwriting-tab',
        label: t(uiLanguage, 'ctxHandwritingTab'),
        icon: <NotebookPen className="h-4 w-4" />,
        onSelect: () => {
          setActiveInspectorTab('handwriting');
          setActiveMobileTab('style');
        },
      },
      {
        id: 'paper-tab',
        label: t(uiLanguage, 'ctxPaperTab'),
        icon: <Palette className="h-4 w-4" />,
        onSelect: () => {
          setActiveInspectorTab('paper');
          setActiveMobileTab('style');
        },
      }
    );
  } else {
    items.push(
      {
        id: 'new-note',
        label: t(uiLanguage, 'ctxNewNote'),
        icon: <FilePlus2 className="h-4 w-4" />,
        accent: 'gold',
        onSelect: () => {
          createManuscript();
          navigate('/studio');
        },
      },
      {
        id: 'open-studio',
        label: t(uiLanguage, 'ctxOpenStudio'),
        icon: <BookOpen className="h-4 w-4" />,
        onSelect: () => navigate('/studio'),
      }
    );
  }

  // Navigation & utility section
  if (user && !isHome) {
    items.push({
      id: 'library',
      label: t(uiLanguage, 'ctxMyLibrary'),
      icon: <FolderOpen className="h-4 w-4" />,
      dividerBefore: true,
      onSelect: () => navigate('/home'),
    });
  }

  items.push(
    user
      ? {
          id: 'profile',
          label: t(uiLanguage, 'ctxProfile'),
          icon: <User className="h-4 w-4" />,
          dividerBefore: !(user && !isHome),
          onSelect: () => navigate('/profile'),
        }
      : {
          id: 'signin',
          label: t(uiLanguage, 'signIn'),
          icon: <LogIn className="h-4 w-4" />,
          dividerBefore: true,
          onSelect: () => navigate('/auth'),
        },
    {
      id: 'lang',
      label: t(uiLanguage, 'ctxSwitchLang'),
      icon: <Globe className="h-4 w-4" />,
      onSelect: () => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en'),
    },
    {
      id: 'copy-link',
      label: t(uiLanguage, 'ctxCopyLink'),
      icon: <Link2 className="h-4 w-4" />,
      onSelect: () => void copyText(window.location.href),
    }
  );

  const isAr = uiLanguage === 'ar';

  return (
    <>
      <AnimatePresence>
        {menu.open && (
          <motion.div
            ref={menuRef}
            role="menu"
            initial={{ opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
            style={{ left: pos.left, top: pos.top }}
            className="fixed z-[100] w-60 overflow-hidden rounded-2xl border-2 border-[#1e242b] bg-[#fcf8e8] p-1.5 shadow-[4px_4px_0px_#1e242b]"
          >
            {/* Header badge */}
            <div className="mb-1 flex items-center justify-between border-b border-[#1e242b]/15 px-2.5 py-1.5">
              <span
                className="font-bold text-[#2347a8]"
                style={{
                  fontFamily: isAr ? 'inherit' : "'Caveat', cursive",
                  fontSize: isAr ? 12 : 17,
                }}
              >
                {contextLabel}
              </span>
              <span className="rounded-full border border-[#1e242b]/25 bg-white px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#5c636d]">
                {t(uiLanguage, 'brand')}
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              {items.map((item) => (
                <React.Fragment key={item.id}>
                  {item.dividerBefore && (
                    <div className="my-1 h-px bg-[#1e242b]/12 mx-1.5" />
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu();
                      item.onSelect();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-bold transition-colors cursor-pointer ${
                      item.accent === 'forest'
                        ? 'bg-[#245c43] text-white border border-[#1e242b] shadow-[1.5px_1.5px_0px_#1e242b] hover:bg-[#1d4d37]'
                        : item.accent === 'gold'
                          ? 'text-[#1b2026] hover:bg-[#ecd66d]/75'
                          : 'text-[#1b2026] hover:bg-[#ece7d8]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 ${
                          item.accent === 'forest' ? 'text-white' : 'text-[#2347a8]'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <span
                        dir="ltr"
                        className="shrink-0 rounded border border-[#1e242b]/20 bg-white/80 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#5c636d]"
                      >
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Brief confirmation toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed bottom-5 left-1/2 z-[101] -translate-x-1/2 flex items-center gap-1.5 rounded-full border-2 border-[#1e242b] bg-[#245c43] px-4 py-1.5 text-xs font-bold text-white shadow-[2px_2px_0px_#1e242b]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
