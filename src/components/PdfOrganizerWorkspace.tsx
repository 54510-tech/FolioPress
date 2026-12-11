import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
} from 'lucide-react';
import { OrganizePageItem, ToolId } from '../types/tools';
import { formatBytes, loadPdfDocument, renderPdfPageToDataUrl } from '../engines/pdfSetup';
import { exportOrganizedPdf } from '../engines/pdfEditorExport';
import { generateSampleFileForTool } from '../engines/sampleGenerator';
import { FileDropzone } from './FileDropzone';

interface PdfOrganizerWorkspaceProps {
  toolId: Extract<ToolId, 'merge-pdf' | 'split-pdf' | 'organize-pdf'>;
}

export const PdfOrganizerWorkspace: React.FC<PdfOrganizerWorkspaceProps> = ({
  toolId,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [buffers, setBuffers] = useState<ArrayBuffer[]>([]);
  const [pages, setPages] = useState<OrganizePageItem[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedSize, setExportedSize] = useState(0);

  const isSplit = toolId === 'split-pdf';
  const isMerge = toolId === 'merge-pdf';

  const loadFilesIntoGrid = async (incoming: File[]) => {
    setErrorMsg(null);
    setExportedUrl(null);
    if (incoming.length === 0) {
      setFiles([]);
      setBuffers([]);
      setPages([]);
      return;
    }

    setLoading(true);
    try {
      const nextBuffers: ArrayBuffer[] = [];
      const nextPages: OrganizePageItem[] = [];

      for (let fIdx = 0; fIdx < incoming.length; fIdx++) {
        const file = incoming[fIdx];
        const buf = await file.arrayBuffer();
        nextBuffers.push(buf);
        const pdfDoc = await loadPdfDocument(buf);
        for (let p = 1; p <= pdfDoc.numPages; p++) {
          const thumb = await renderPdfPageToDataUrl(
            pdfDoc,
            p,
            0.45,
            'image/jpeg',
            0.85
          );
          nextPages.push({
            id: `${fIdx}-${p}-${Math.random().toString(36).slice(2, 7)}`,
            sourceFileIndex: fIdx,
            sourcePageIndex: p - 1,
            rotation: 0,
            thumbnailUrl: thumb.dataUrl,
            label: incoming.length > 1 ? `${file.name} · p.${p}` : `Page ${p}`,
            selected: !isSplit || p === 1,
          });
        }
      }

      setFiles(incoming);
      setBuffers(nextBuffers);
      setPages(nextPages);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to parse selected PDF files.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    try {
      const samples = await generateSampleFileForTool(toolId);
      await loadFilesIntoGrid(samples);
    } finally {
      setSampleLoading(false);
    }
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setPages(copy);
    setExportedUrl(null);
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p
      )
    );
    setExportedUrl(null);
  };

  const duplicatePage = (idx: number) => {
    const src = pages[idx];
    const clone: OrganizePageItem = {
      ...src,
      id: `${src.id}-copy-${Date.now()}`,
    };
    const next = [...pages];
    next.splice(idx + 1, 0, clone);
    setPages(next);
    setExportedUrl(null);
  };

  const removePage = (id: string) => {
    if (pages.length <= 1) return;
    setPages((prev) => prev.filter((p) => p.id !== id));
    setExportedUrl(null);
  };

  const toggleSelect = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p))
    );
    setExportedUrl(null);
  };

  const applyRangeSelection = (raw: string) => {
    setRangeInput(raw);
    const chosen = new Set<number>();
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [aStr, bStr] = trimmed.split('-');
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        if (!isNaN(a) && !isNaN(b)) {
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
            chosen.add(i);
          }
        }
      } else {
        const n = parseInt(trimmed, 10);
        if (!isNaN(n)) chosen.add(n);
      }
    }
    if (chosen.size > 0) {
      setPages((prev) =>
        prev.map((p, idx) => ({ ...p, selected: chosen.has(idx + 1) }))
      );
    }
  };

  const handleExport = async () => {
    const targetItems = isSplit ? pages.filter((p) => p.selected) : pages;
    if (targetItems.length === 0) {
      setErrorMsg('Select at least one page to extract.');
      return;
    }
    setExporting(true);
    setErrorMsg(null);
    try {
      const blob = await exportOrganizedPdf(buffers, targetItems);
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      setExportedUrl(URL.createObjectURL(blob));
      setExportedSize(blob.size);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate output PDF.'
      );
    } finally {
      setExporting(false);
    }
  };

  if (pages.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <FileDropzone
          accept=".pdf,application/pdf"
          acceptLabel={isMerge ? 'Multiple PDF documents' : 'PDF documents'}
          multiple={isMerge}
          files={files}
          onFilesChange={loadFilesIntoGrid}
          onLoadSample={handleLoadSample}
          sampleLoading={sampleLoading}
        />
        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            Generating page thumbnails...
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  const selectedCount = pages.filter((p) => p.selected).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
            {pages.length} {pages.length === 1 ? 'page' : 'pages'} loaded
            {isSplit ? ` · ${selectedCount} selected` : ''}
          </span>

          {isSplit && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={rangeInput}
                onChange={(e) => applyRangeSelection(e.target.value)}
                placeholder="Range e.g. 1-2, 4"
                className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-[#DC2626] focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: true })))
                }
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                All
              </button>
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: false })))
                }
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                None
              </button>
            </div>
          )}

          {isMerge && (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Plus className="h-3.5 w-3.5" />
              Add PDF
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                onChange={(e) => {
                  const added = Array.from(e.target.files ?? []);
                  if (added.length > 0) loadFilesIntoGrid([...files, ...added]);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadFilesIntoGrid([])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSplit ? (
              <>
                <Scissors className="h-3.5 w-3.5" />
                {exporting ? 'Extracting...' : `Extract ${selectedCount} Page${selectedCount === 1 ? '' : 's'}`}
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Building PDF...' : isMerge ? 'Merge & Export PDF' : 'Save Organized PDF'}
              </>
            )}
          </button>
        </div>
      </div>

      {exportedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Output PDF ready ({formatBytes(exportedSize)})
            </span>
          </div>
          <a
            href={exportedUrl}
            download={
              isMerge
                ? 'merged-document.pdf'
                : isSplit
                  ? 'extracted-pages.pdf'
                  : `organized-${files[0]?.name ?? 'document.pdf'}`
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </a>
        </div>
      )}

      {errorMsg && (
        <div className="border-b border-red-200 bg-red-50 px-5 py-3 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 p-6 bg-[#F8F9FB]">
        {pages.map((page, idx) => (
          <div
            key={page.id}
            onClick={() => isSplit && toggleSelect(page.id)}
            className={`group rounded-xl border bg-white p-3 transition-all ${
              isSplit ? 'cursor-pointer' : ''
            } ${
              isSplit && page.selected
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-slate-100 bg-slate-50 flex items-center justify-center">
              <img
                src={page.thumbnailUrl}
                alt={page.label}
                style={{ transform: `rotate(${page.rotation}deg)` }}
                className="max-h-full max-w-full object-contain transition-transform duration-200"
              />
              {isSplit && (
                <div
                  className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded border text-[11px] font-bold ${
                    page.selected
                      ? 'border-[#DC2626] bg-[#DC2626] text-white'
                      : 'border-slate-300 bg-white/90 text-transparent'
                  }`}
                >
                  ✓
                </div>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-1">
              <span className="truncate font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                #{idx + 1} · {page.label}
              </span>
              {page.rotation > 0 && (
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  {page.rotation}°
                </span>
              )}
            </div>

            {!isSplit && (
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePage(idx, -1)}
                    title="Move left"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={() => movePage(idx, 1)}
                    title="Move right"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => rotatePage(page.id)}
                    title="Rotate 90° clockwise"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicatePage(idx)}
                    title="Duplicate page"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pages.length <= 1}
                    onClick={() => removePage(page.id)}
                    title="Delete page"
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
