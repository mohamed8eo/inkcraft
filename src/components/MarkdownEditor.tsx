import React, { useRef, useState } from 'react';
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  FileText,
  FileUp,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Lock,
  Minus,
  Quote,
  Redo2,
  Scissors,
  Sparkles,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from 'lucide-react';
import { t } from '../data/i18n';
import { extractPdfToMarkdown, type PdfExtractResult } from '../engine/pdfImporter';
import { countWordsAndChars } from '../engine/prng';
import { deriveTitleFromPdfFilename } from '../engine/titleHelper';
import { checkRateLimit, formatWaitTime } from '../lib/security';
import { useStudioStore } from '../store/useStudioStore';
import { DropOverlay } from './DropOverlay';
import { StudioTooltip } from './StudioTooltip';

export const MarkdownEditor: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const active = useStudioStore((s) =>
    s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0]
  );
  const updateActiveContent = useStudioStore((s) => s.updateActiveContent);
  const updateActiveTitle = useStudioStore((s) => s.updateActiveTitle);
  const markActiveSource = useStudioStore((s) => s.markActiveSource);
  const undoContent = useStudioStore((s) => s.undoContent);
  const redoContent = useStudioStore((s) => s.redoContent);
  const canUndo = useStudioStore((s) => s.historyPast.length > 0);
  const canRedo = useStudioStore((s) => s.historyFuture.length > 0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);

  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfResult, setPdfResult] = useState<PdfExtractResult | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);

  const { words, chars } = countWordsAndChars(active.content);

  const wrapSelection = (before: string, after = '', placeholder = 'text') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const val = active.content;
    const selected = val.slice(start, end) || placeholder;
    const next = val.slice(0, start) + before + selected + after + val.slice(end);
    updateActiveContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertBlock = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const val = active.content;
    const prefix = start > 0 && val[start - 1] !== '\n' ? '\n\n' : '';
    const next = val.slice(0, start) + prefix + snippet + val.slice(el.selectionEnd);
    updateActiveContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const processPdfFile = async (file: File, fromDrop = false) => {
    setPdfError(null);
    setPdfNotice(null);

    const rate = checkRateLimit('pdf');
    if (!rate.allowed) {
      setPdfError(
        `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(rate.retryAfterSeconds, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`
      );
      return;
    }

    setPdfLoading(true);
    try {
      const result = await extractPdfToMarkdown(file);
      // When dropping onto an empty manuscript (e.g. freshly created by hand), fill it right away.
      if (fromDrop && !result.isScannedLikely && result.markdown.trim() && !active.content.trim()) {
        updateActiveContent(result.markdown);
        markActiveSource({ sourceType: 'pdf', sourceFileName: file.name });
        const pdfTitle = deriveTitleFromPdfFilename(file.name);
        if (pdfTitle) {
          updateActiveTitle(pdfTitle);
        }
        setPdfResult(null);
        setPdfFileName(null);
        setPdfNotice(`${t(uiLanguage, 'dndEditorAutoFilled')} (${file.name})`);
        return;
      }
      setPdfFileName(file.name);
      setPdfResult(result);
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
      setPdfLoading(false);
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPdfFile(file, false);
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
    await processPdfFile(file, true);
  };

  const applyPdf = (mode: 'replace' | 'append') => {
    if (!pdfResult || !pdfResult.markdown) {
      setPdfResult(null);
      return;
    }
    const wasEmpty = !active.content.trim();
    if (mode === 'replace') {
      updateActiveContent(pdfResult.markdown);
    } else {
      const sep = wasEmpty ? '' : '\n\n';
      updateActiveContent(active.content + sep + pdfResult.markdown);
    }
    markActiveSource({ sourceType: 'pdf', sourceFileName: pdfFileName ?? undefined });
    const pdfTitle = pdfFileName ? deriveTitleFromPdfFilename(pdfFileName) : '';
    if (pdfTitle && (mode === 'replace' || wasEmpty)) {
      updateActiveTitle(pdfTitle);
    }
    setPdfFileName(null);
    setPdfResult(null);
  };

  const toolBtnClass =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#1b2026] transition-colors hover:border-[#1e242b] hover:bg-[#ecd66d]/45 cursor-pointer';

  return (
    <section
      className="studio-card relative flex h-full min-h-[420px] flex-col overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <DropOverlay
        visible={isDraggingPdf}
        uiLanguage={uiLanguage}
        kicker={t(uiLanguage, 'dndEditorKicker')}
        title={t(uiLanguage, 'dndEditorTitle')}
        description={t(uiLanguage, 'dndEditorDesc')}
        icons={[
          { icon: <FileText className="h-5 w-5" />, label: '.PDF', tone: 'cobalt' },
          { icon: <FileUp className="h-5 w-5" />, label: t(uiLanguage, 'importPdf'), tone: 'gold' },
        ]}
      />
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b-2 border-[#1e242b] bg-[#f3f1ea] px-2.5 py-2">
        <StudioTooltip label={t(uiLanguage, 'toolHeading')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolHeading')}
            onClick={() => wrapSelection('## ', '', t(uiLanguage, 'toolHeading'))}
            className={toolBtnClass}
          >
            <Heading2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolBold')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolBold')}
            onClick={() => wrapSelection('**', '**', t(uiLanguage, 'toolBold'))}
            className={toolBtnClass}
          >
            <Bold className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolItalic')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolItalic')}
            onClick={() => wrapSelection('*', '*', t(uiLanguage, 'toolItalic'))}
            className={toolBtnClass}
          >
            <Italic className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolUnderline')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolUnderline')}
            onClick={() => wrapSelection('<u>', '</u>', t(uiLanguage, 'toolUnderline'))}
            className={toolBtnClass}
          >
            <Underline className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolStrike')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolStrike')}
            onClick={() => wrapSelection('~~', '~~', t(uiLanguage, 'toolStrike'))}
            className={toolBtnClass}
          >
            <Strikethrough className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolHighlight')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolHighlight')}
            onClick={() => wrapSelection('==', '==', t(uiLanguage, 'toolHighlight'))}
            className={toolBtnClass}
          >
            <Highlighter className="h-4 w-4 text-[#9a7b00]" aria-hidden="true" />
          </button>
        </StudioTooltip>

        <span className="mx-1 h-5 w-px bg-[#1e242b]/20" aria-hidden="true" />

        <StudioTooltip label={t(uiLanguage, 'toolBullet')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolBullet')}
            onClick={() => insertBlock('- First item\n- Second item')}
            className={toolBtnClass}
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolNumbered')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolNumbered')}
            onClick={() => insertBlock('1. First step\n2. Second step')}
            className={toolBtnClass}
          >
            <ListOrdered className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolChecklist')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolChecklist')}
            onClick={() => insertBlock('- [x] Done task\n- [ ] Next task')}
            className={toolBtnClass}
          >
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolQuote')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolQuote')}
            onClick={() => wrapSelection('> ', '', t(uiLanguage, 'toolQuote'))}
            className={toolBtnClass}
          >
            <Quote className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolTable')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolTable')}
            onClick={() =>
              insertBlock('| Column 1 | Column 2 |\n| --- | --- |\n| Value A | Value B |')
            }
            className={toolBtnClass}
          >
            <Table className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolCode')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolCode')}
            onClick={() => insertBlock('```\ncode block\n```')}
            className={toolBtnClass}
          >
            <Code className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolHr')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolHr')}
            onClick={() => insertBlock('---')}
            className={toolBtnClass}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolPageBreak')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolPageBreak')}
            onClick={() => insertBlock('---page---')}
            className={toolBtnClass}
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolCleanLines')} side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolCleanLines')}
            onClick={() => {
              const cleaned = active.content
                .replace(/\r\n/g, '\n')
                .replace(/\n{3,}/g, '\n\n')
                .replace(/[ \t]+$/gm, '')
                .trim();
              updateActiveContent(cleaned);
            }}
            className={toolBtnClass}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>

        <span className="mx-1 h-5 w-px bg-[#1e242b]/20" aria-hidden="true" />

        <StudioTooltip label={t(uiLanguage, 'toolUndo')} shortcut="Ctrl+Z" side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolUndo')}
            disabled={!canUndo}
            onClick={undoContent}
            className={`${toolBtnClass} disabled:opacity-35`}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>
        <StudioTooltip label={t(uiLanguage, 'toolRedo')} shortcut="Ctrl+Shift+Z" side="bottom">
          <button
            type="button"
            aria-label={t(uiLanguage, 'toolRedo')}
            disabled={!canRedo}
            onClick={redoContent}
            className={`${toolBtnClass} disabled:opacity-35`}
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </StudioTooltip>

        <div className="ms-auto flex items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={handlePdfUpload}
          />
          <button
            type="button"
            disabled={pdfLoading}
            onClick={() => fileInputRef.current?.click()}
            className="studio-btn flex items-center gap-1.5 bg-[#ecd66d] px-2.5 py-1 text-xs font-bold text-[#1b2026]"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>{pdfLoading ? t(uiLanguage, 'pdfReading') : t(uiLanguage, 'importPdf')}</span>
          </button>
        </div>
      </div>

      {/* Inline PDF extraction confirmation banner */}
      {pdfNotice && (
        <div className="border-b-2 border-[#1e242b] bg-[#e6f2ec] px-3 py-2 text-xs font-semibold text-[#1d4d37] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 truncate">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{pdfNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setPdfNotice(null)}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            {t(uiLanguage, 'close')}
          </button>
        </div>
      )}

      {pdfError && (
        <div className="border-b-2 border-[#1e242b] bg-[#fde8e8] px-3 py-2 text-xs font-medium text-[#8e222e] flex items-center justify-between gap-2">
          <span>{pdfError}</span>
          <button
            type="button"
            onClick={() => setPdfError(null)}
            className="font-bold underline cursor-pointer"
          >
            {t(uiLanguage, 'close')}
          </button>
        </div>
      )}

      {pdfResult && (
        <div className="border-b-2 border-[#1e242b] bg-[#fdf6d3] px-3 py-2.5 text-xs text-[#1b2026] space-y-2">
          {pdfResult.isScannedLikely ? (
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium leading-relaxed">{t(uiLanguage, 'pdfScannedWarning')}</p>
              <button
                type="button"
                onClick={() => setPdfResult(null)}
                className="font-bold underline shrink-0 cursor-pointer"
              >
                {t(uiLanguage, 'close')}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {t(uiLanguage, 'pdfTitle')} ({pdfResult.pageCount}{' '}
                {t(uiLanguage, pdfResult.pageCount === 1 ? 'pageLower' : 'pagesLower')})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPdf('replace')}
                  className="studio-btn bg-[#245c43] px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  {t(uiLanguage, 'pdfReplace')}
                </button>
                <button
                  type="button"
                  onClick={() => applyPdf('append')}
                  className="studio-btn bg-white px-2.5 py-1 text-[11px] font-bold text-[#1b2026]"
                >
                  {t(uiLanguage, 'pdfAppend')}
                </button>
                <button
                  type="button"
                  onClick={() => setPdfResult(null)}
                  className="px-2 py-1 text-[11px] font-semibold text-[#5c636d] hover:underline cursor-pointer"
                >
                  {t(uiLanguage, 'close')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ruled Markdown Textarea */}
      <textarea
        ref={textareaRef}
        value={active.content}
        onChange={(e) => updateActiveContent(e.target.value)}
        dir="auto"
        spellCheck={false}
        placeholder={t(uiLanguage, 'editorPlaceholder')}
        className="ruled-editor flex-1 w-full resize-none border-0 bg-transparent ps-12 pe-4 py-3 text-[14.5px] font-medium text-[#1b2026] placeholder:text-[#5c636d]/60 outline-none font-mono"
      />

      {/* Footer status bar */}
      <div className="flex items-center justify-between border-t-2 border-[#1e242b] bg-[#f3f1ea] px-3 py-1.5 text-[11px] font-medium text-[#5c636d]">
        <span>
          {words.toLocaleString()} {t(uiLanguage, 'words')} · {chars.toLocaleString()}{' '}
          {t(uiLanguage, 'chars')}
        </span>
        <span
          className="flex items-center gap-1 text-[#245c43]"
          title={t(uiLanguage, 'privacyNoteTip')}
        >
          <Lock className="h-3 w-3" aria-hidden="true" />
          <span className="hidden sm:inline">{t(uiLanguage, 'privacyNote')}</span>
        </span>
      </div>
    </section>
  );
};
