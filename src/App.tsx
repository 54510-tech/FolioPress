import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FileUp,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import heroStudioBgGif from './assets/hero-studio-bg.gif';
import { TOOL_CATALOG } from './data/toolCatalog';
import { ToolCategory, ToolId } from './types/tools';
import { ToolIcon } from './components/ToolIcon';
import { ConversionWorkspace } from './components/ConversionWorkspace';
import { PdfEditorWorkspace } from './components/PdfEditorWorkspace';
import { PdfOrganizerWorkspace } from './components/PdfOrganizerWorkspace';

const CATEGORY_TABS: Array<{ id: ToolCategory; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'convert-to-pdf', label: 'Convert to PDF' },
  { id: 'convert-from-pdf', label: 'Convert from PDF' },
  { id: 'image', label: 'Image Tools' },
  { id: 'pdf-studio', label: 'PDF Editor & Studio' },
];

const FEATURED_SHORTCUTS: Array<{ id: ToolId; pair: string }> = [
  { id: 'word-to-pdf', pair: 'DOCX -> PDF' },
  { id: 'pdf-to-excel', pair: 'PDF -> XLSX' },
  { id: 'excel-to-pdf', pair: 'XLSX -> PDF' },
  { id: 'ppt-to-pdf', pair: 'PPTX -> PDF' },
  { id: 'jpg-to-png', pair: 'JPG -> PNG' },
  { id: 'edit-pdf', pair: 'Edit & Sign' },
];

export default function App() {
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ToolCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickDetectFiles, setQuickDetectFiles] = useState<File[]>([]);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const activeTool = useMemo(
    () => TOOL_CATALOG.find((t) => t.id === activeToolId) ?? null,
    [activeToolId]
  );

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOOL_CATALOG.filter((tool) => {
      const matchesCat =
        categoryFilter === 'all' || tool.category === categoryFilter;
      const matchesQuery =
        !q ||
        tool.title.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.acceptLabel.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [categoryFilter, searchQuery]);

  const openTool = (id: ToolId, preloadedFiles: File[] = []) => {
    setQuickDetectFiles(preloadedFiles);
    setActiveToolId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickFileDetect = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const first = files[0];
    const ext = first.name.split('.').pop()?.toLowerCase() ?? '';

    if (ext === 'docx' || ext === 'doc' || ext === 'txt' || ext === 'html') {
      openTool('word-to-pdf', [first]);
    } else if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
      openTool('excel-to-pdf', [first]);
    } else if (ext === 'pptx' || ext === 'ppt') {
      openTool('ppt-to-pdf', [first]);
    } else if (ext === 'jpg' || ext === 'jpeg') {
      openTool('jpg-to-png', files);
    } else if (ext === 'png') {
      openTool('png-to-jpg', files);
    } else if (ext === 'webp') {
      openTool('images-to-pdf', files);
    } else if (ext === 'pdf') {
      openTool(files.length > 1 ? 'merge-pdf' : 'edit-pdf', files);
    } else {
      openTool('edit-pdf');
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col text-[#0F172A] gif-studio-backdrop"
      style={{ backgroundImage: `url(${heroStudioBgGif})` }}
    >
      {/* Frosted studio overlay ensures crisp contrast while keeping the animated GIF visible */}
      <div className="min-h-screen flex flex-col bg-white/55 backdrop-blur-[1px]">
        {/* Top Bar Contract: 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveToolId(null);
                setCategoryFilter('all');
              }}
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              FolioPress
            </button>

            {/* Zone 2: 4 concise single-line nav links */}
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setActiveToolId(null);
                  setCategoryFilter('all');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                All Tools
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveToolId(null);
                  setCategoryFilter('convert-to-pdf');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Convert to PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveToolId(null);
                  setCategoryFilter('convert-from-pdf');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                From PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveToolId(null);
                  setCategoryFilter('image');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Images
              </button>
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => openTool('edit-pdf')}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#B91C1C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open PDF Editor
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1">
          {activeTool ? (
            /* Active Tool Workspace */
            <section className="mx-auto max-w-7xl px-6 py-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/90 bg-white/90 backdrop-blur-sm p-5 shadow-xs">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveToolId(null);
                      setQuickDetectFiles([]);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    All Tools
                  </button>
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg border ${activeTool.iconBg}`}
                    >
                      <ToolIcon toolId={activeTool.id} className="h-5 w-5" />
                    </div>
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                        {activeTool.title}
                      </h1>
                      <p className="text-sm text-slate-600">
                        {activeTool.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      'word-to-pdf',
                      'pdf-to-excel',
                      'excel-to-pdf',
                      'ppt-to-pdf',
                      'edit-pdf',
                    ] as ToolId[]
                  )
                    .filter((id) => id !== activeTool.id)
                    .slice(0, 3)
                    .map((id) => {
                      const t = TOOL_CATALOG.find((item) => item.id === id)!;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => openTool(id)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.title}
                        </button>
                      );
                    })}
                </div>
              </div>

              {activeTool.id === 'edit-pdf' ? (
                <PdfEditorWorkspace key="edit-pdf" />
              ) : activeTool.id === 'merge-pdf' ||
                activeTool.id === 'split-pdf' ||
                activeTool.id === 'organize-pdf' ? (
                <PdfOrganizerWorkspace
                  key={activeTool.id}
                  toolId={activeTool.id}
                />
              ) : (
                <ConversionWorkspace
                  key={`${activeTool.id}-${quickDetectFiles.map((f) => f.name).join(',')}`}
                  tool={activeTool}
                  initialFiles={quickDetectFiles}
                />
              )}
            </section>
          ) : (
            /* Studio Directory Home */
            <>
              {/* Hero Section with Animated GIF Backdrop */}
              <section className="relative border-b border-slate-200/80 overflow-hidden">
                <div className="mx-auto max-w-7xl px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                  <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                    <p className="text-xs font-medium text-slate-600">
                      Word · Excel · PowerPoint · Images · Interactive PDF Studio
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance] max-w-2xl">
                      Convert every office file and edit PDFs in one focused studio.
                    </h1>
                    <p className="text-base text-slate-700 leading-relaxed max-w-xl">
                      Transform Word, Excel, PowerPoint, and image files across formats or
                      annotate, sign, redact, and reorganize PDF documents directly in your
                      browser with zero server uploads.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => openTool('edit-pdf')}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Launch PDF Editor
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openTool('word-to-pdf')}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white/90 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Convert Word to PDF
                      </button>
                    </div>

                    {/* Quick Workflow Links */}
                    <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/70">
                      <span className="text-xs font-medium text-slate-500">
                        Quick start:
                      </span>
                      {FEATURED_SHORTCUTS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openTool(item.id)}
                          className="font-mono text-xs font-medium text-slate-700 hover:text-[#DC2626] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {item.pair}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Smart Auto-Detect Quick Drop Panel */}
                  <div className="lg:col-span-5 flex flex-col justify-center">
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleQuickFileDetect(e.dataTransfer.files);
                      }}
                      className="h-full rounded-xl border-2 border-dashed border-slate-300 bg-white/85 backdrop-blur-md p-8 flex flex-col items-center justify-center text-center shadow-sm transition-all hover:border-[#DC2626]/60 hover:bg-white/95"
                    >
                      <input
                        ref={quickInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => {
                          handleQuickFileDetect(e.target.files);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#DC2626]">
                        <FileUp className="h-5 w-5" />
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Quick Auto-Detect Drop
                      </h2>
                      <p className="mt-1.5 text-xs text-slate-600 max-w-xs leading-relaxed">
                        Drop any DOCX, XLSX, PPTX, PDF, JPG, or PNG file here to open the
                        matching converter or editor automatically.
                      </p>
                      <button
                        type="button"
                        onClick={() => quickInputRef.current?.click()}
                        className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Browse Any Document
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Tool Filter & Directory Grid */}
              <section className="mx-auto max-w-7xl px-6 py-10 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white/80 border border-slate-200/80 backdrop-blur-sm p-1 shadow-2xs">
                    {CATEGORY_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          categoryFilter === tab.id
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full md:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter tools (e.g. Excel, PNG, Merge)..."
                      className="w-full rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                {filteredTools.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white/90 p-12 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No matching tools found for "{searchQuery}"
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('all');
                      }}
                      className="mt-3 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredTools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => openTool(tool.id)}
                        className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/92 backdrop-blur-xs p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-lg border ${tool.iconBg}`}
                            >
                              <ToolIcon toolId={tool.id} className="h-5 w-5" />
                            </div>
                            <span className="font-mono text-[11px] font-medium text-slate-400">
                              .{tool.outputExt}
                            </span>
                          </div>

                          <h2 className="mt-4 font-display text-base font-semibold text-slate-900 group-hover:text-[#DC2626] transition-colors">
                            {tool.title}
                          </h2>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {tool.description}
                          </p>
                        </div>

                        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                          <span className="truncate">{tool.acceptLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#DC2626]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Studio Principles Strip */}
              <section className="border-t border-slate-200/80 bg-white/85 backdrop-blur-sm">
                <div className="mx-auto max-w-7xl px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 font-display">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      Private Local Processing
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Files are parsed, converted, and annotated directly inside your
                      browser memory. Nothing leaves your device.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 font-display">
                      <SlidersHorizontal className="h-4 w-4 text-blue-600" />
                      Precision PDF Editing
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Place custom typography, highlight figures, redact sensitive lines,
                      stamp signatures, and organize pages before exporting.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 font-display">
                      <Zap className="h-4 w-4 text-amber-600" />
                      Batch & Instant Previews
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Convert multiple images at once, inspect extracted Excel tables
                      before saving, and download multi-file results in one ZIP.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-slate-900 py-5 text-slate-300">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs">
            <span className="font-medium text-white">FolioPress Document & PDF Studio</span>
            <span className="text-slate-400">
              Client-side conversion · Word · Excel · PowerPoint · Images · PDF
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
