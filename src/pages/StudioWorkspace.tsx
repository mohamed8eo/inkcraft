import React, { useEffect } from 'react';
import { Download, Eye, PenLine, SlidersHorizontal } from 'lucide-react';
import { CustomStudioModal } from '../components/CustomStudioModal';
import { InspectorPanel } from '../components/InspectorPanel';
import { LivePreview } from '../components/LivePreview';
import { MarkdownEditor } from '../components/MarkdownEditor';
import { AuthPromptModal, DocumentsDrawer, ExportModal } from '../components/Modals';
import { StudioHeader } from '../components/StudioHeader';
import { t } from '../data/i18n';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';
import type { MobileTab } from '../types/studio';

const STUDIO_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Architects+Daughter&family=Aref+Ruqaa:wght@700&family=Amiri:ital,wght@0,400;0,700;1,400&family=El+Messiri:wght@400;500;600;700&family=Gloria+Hallelujah&family=Gulzar&family=Harmattan:wght@400;500;600;700&family=Homemade+Apple&family=Indie+Flower&family=JetBrains+Mono:wght@400;500&family=Kalam:wght@300;700&family=Katibeh&family=Lateef:wght@400;500;600;700&family=Marhey:wght@400;500;600;700&family=Nothing+You+Could+Do&family=Patrick+Hand&family=Playpen+Sans+Arabic:wght@400;500;600;700&family=Rakkas&family=Reenie+Beanie&family=Scheherazade+New:wght@400;500;600;700&family=Shadows+Into+Light&family=Sue+Ellen+Francisco&display=swap';

export const StudioWorkspace: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);

  // Load full Studio handwriting font catalog lazily so "/" stays fast & self-hosted
  useEffect(() => {
    if (document.querySelector('link[data-inkcraft-studio-fonts]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = STUDIO_GOOGLE_FONTS_URL;
    link.setAttribute('data-inkcraft-studio-fonts', 'true');
    document.head.appendChild(link);
  }, []);

  useSeoMeta({
    title: t(uiLanguage, 'studioSeoTitle'),
    description: t(uiLanguage, 'studioSeoDesc'),
    canonicalPath: '/studio',
  });
  const activeMobileTab = useStudioStore((s) => s.activeMobileTab);
  const setActiveMobileTab = useStudioStore((s) => s.setActiveMobileTab);
  const setExportOpen = useStudioStore((s) => s.setExportOpen);
  const user = useStudioStore((s) => s.user);
  const openAuthPrompt = useStudioStore((s) => s.openAuthPrompt);

  const mobileTabs: Array<{ id: MobileTab; label: string; icon: React.ReactNode }> = [
    { id: 'write', label: t(uiLanguage, 'mWrite'), icon: <PenLine className="h-4 w-4" /> },
    { id: 'preview', label: t(uiLanguage, 'mPreview'), icon: <Eye className="h-4 w-4" /> },
    { id: 'style', label: t(uiLanguage, 'mStyle'), icon: <SlidersHorizontal className="h-4 w-4" /> },
    { id: 'export', label: t(uiLanguage, 'mExport'), icon: <Download className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <StudioHeader />

      {/* Desktop 3-Column Studio Workspace */}
      <main className="mx-auto hidden w-full max-w-[1800px] min-h-0 flex-1 gap-3 p-3 lg:grid lg:grid-cols-[minmax(300px,0.95fr)_minmax(420px,1.3fr)_minmax(340px,410px)] lg:grid-rows-[minmax(0,1fr)] overflow-hidden">
        <div className="min-h-0 min-w-0 h-full">
          <MarkdownEditor />
        </div>
        <div className="min-h-0 min-w-0 h-full">
          <LivePreview />
        </div>
        <div className="min-h-0 min-w-0 h-full">
          <InspectorPanel />
        </div>
      </main>

      {/* Mobile / Tablet Focused Single-Pane Studio */}
      <main className="flex flex-1 flex-col p-3 pb-20 lg:hidden">
        {activeMobileTab === 'write' && (
          <div className="h-[calc(100dvh-9.5rem)]">
            <MarkdownEditor />
          </div>
        )}
        {activeMobileTab === 'preview' && (
          <div className="h-[calc(100dvh-9.5rem)]">
            <LivePreview />
          </div>
        )}
        {activeMobileTab === 'style' && (
          <div className="h-[calc(100dvh-9.5rem)]">
            <InspectorPanel />
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t-2 border-[#1e242b] bg-[#f7f5f0] px-2 py-2 lg:hidden">
        {mobileTabs.map((tab) => {
          const selected = activeMobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'export') {
                  if (!user) {
                    openAuthPrompt(t(uiLanguage, 'authPromptExport'));
                  } else {
                    setExportOpen(true);
                  }
                } else {
                  setActiveMobileTab(tab.id);
                }
              }}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-4 py-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                tab.id === 'export'
                  ? 'border-2 border-[#1e242b] bg-[#245c43] text-white shadow-[1.5px_1.5px_0px_#1e242b]'
                  : selected
                    ? 'border-2 border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[1.5px_1.5px_0px_#1e242b]'
                    : 'text-[#5c636d]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <DocumentsDrawer />
      <CustomStudioModal />
      <ExportModal />
      <AuthPromptModal />
    </div>
  );
};

export default StudioWorkspace;
