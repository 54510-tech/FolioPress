import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bold,
  CheckCircle2,
  Download,
  Droplets,
  Eraser,
  FilePlus2,
  Hash,
  Highlighter,
  ImagePlus,
  Italic,
  MousePointer,
  PenLine,
  Redo2,
  RotateCcw,
  ShieldAlert,
  Square,
  Circle,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import {
  EditorToolMode,
  ImageAnnotation,
  PageNumberSettings,
  PathAnnotation,
  PdfAnnotation,
  ShapeAnnotation,
  TextAnnotation,
  WatermarkSettings,
} from '../types/tools';
import { formatBytes, loadPdfDocument, renderPdfPageToDataUrl } from '../engines/pdfSetup';
import { exportEditedPdf } from '../engines/pdfEditorExport';
import { generateSampleFileForTool } from '../engines/sampleGenerator';
import { FileDropzone } from './FileDropzone';
import { SignatureModal } from './SignatureModal';

interface RenderedPageMeta {
  pageNumber: number; // 1-based
  dataUrl: string;
  thumbUrl: string;
  width: number; // in PDF points (at scale 1)
  height: number;
}

const COLOR_SWATCHES = ['#0F172A', '#DC2626', '#2563EB', '#059669', '#D97706', '#FFFFFF'];
const HIGHLIGHT_SWATCHES = ['#FDE047', '#86EFAC', '#93C5FD', '#FDA4AF'];

export const PdfEditorWorkspace: React.FC = () => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceBuffer, setSourceBuffer] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<RenderedPageMeta[]>([]);
  const [blankPagesCount, setBlankPagesCount] = useState(0);
  const [deletedPages, setDeletedPages] = useState<Set<number>>(new Set());
  const [activePageIndex, setActivePageIndex] = useState(0); // 0-based original index
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [toolMode, setToolMode] = useState<EditorToolMode>('text');
  const [zoom, setZoom] = useState(1);

  // Active style controls
  const [activeColor, setActiveColor] = useState('#0F172A');
  const [highlightColor, setHighlightColor] = useState('#FDE047');
  const [fontSize, setFontSize] = useState(16);
  const [fontFamily, setFontFamily] = useState<'Helvetica' | 'Times' | 'Courier'>('Helvetica');
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(3);

  // Annotations + Undo/Redo history
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [redoStack, setRedoStack] = useState<PdfAnnotation[][]>([]);
  const [historyStack, setHistoryStack] = useState<PdfAnnotation[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  // Watermark & Page Numbers
  const [showWatermarkPanel, setShowWatermarkPanel] = useState(false);
  const [showPageNumPanel, setShowPageNumPanel] = useState(false);
  const [watermark, setWatermark] = useState<WatermarkSettings>({
    enabled: false,
    text: 'CONFIDENTIAL',
    opacity: 0.2,
    fontSize: 48,
    rotation: 35,
    color: '#DC2626',
  });
  const [pageNumbers, setPageNumbers] = useState<PageNumberSettings>({
    enabled: false,
    position: 'bottom-center',
    startFrom: 1,
    prefix: 'Page ',
  });

  // Modals & export state
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedSize, setExportedSize] = useState<number>(0);

  // Refs for canvas interaction
  const overlayRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const activeDrawRef = useRef<{
    id: string;
    mode: EditorToolMode;
    startX: number;
    startY: number;
  } | null>(null);
  const dragMoveRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const dragResizeRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const commitAnnotations = useCallback(
    (next: PdfAnnotation[], recordHistory = true) => {
      if (recordHistory) {
        setHistoryStack((h) => [...h.slice(-24), annotations]);
        setRedoStack([]);
      }
      setAnnotations(next);
      setExportedUrl(null);
    },
    [annotations]
  );

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const prev = historyStack[historyStack.length - 1];
    setRedoStack((r) => [...r, annotations]);
    setHistoryStack((h) => h.slice(0, -1));
    setAnnotations(prev);
    setSelectedId(null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistoryStack((h) => [...h, annotations]);
    setRedoStack((r) => r.slice(0, -1));
    setAnnotations(next);
    setSelectedId(null);
  };

  const openPdfFile = async (file: File) => {
    setErrorMsg(null);
    setLoadingPdf(true);
    setExportedUrl(null);
    try {
      const buf = await file.arrayBuffer();
      const pdfDoc = await loadPdfDocument(buf);
      const rendered: RenderedPageMeta[] = [];

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const vp1 = page.getViewport({ scale: 1 });
        const hiRes = await renderPdfPageToDataUrl(pdfDoc, p, 1.6, 'image/png');
        const thumb = await renderPdfPageToDataUrl(pdfDoc, p, 0.35, 'image/jpeg', 0.8);
        rendered.push({
          pageNumber: p,
          dataUrl: hiRes.dataUrl,
          thumbUrl: thumb.dataUrl,
          width: vp1.width,
          height: vp1.height,
        });
      }

      setSourceFile(file);
      setSourceBuffer(buf);
      setPages(rendered);
      setBlankPagesCount(0);
      setDeletedPages(new Set());
      setActivePageIndex(0);
      setAnnotations([]);
      setHistoryStack([]);
      setRedoStack([]);
      setSelectedId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to open this PDF file.'
      );
    } finally {
      setLoadingPdf(false);
    }
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    try {
      const [sample] = await generateSampleFileForTool('edit-pdf');
      await openPdfFile(sample);
    } finally {
      setSampleLoading(false);
    }
  };

  const addBlankPage = async () => {
    const blankCanvas = document.createElement('canvas');
    blankCanvas.width = 595;
    blankCanvas.height = 842;
    const ctx = blankCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 595, 842);
    const dataUrl = blankCanvas.toDataURL('image/png');

    const newIdx = pages.length;
    setPages((prev) => [
      ...prev,
      {
        pageNumber: prev.length + 1,
        dataUrl,
        thumbUrl: dataUrl,
        width: 595.28,
        height: 841.89,
      },
    ]);
    setBlankPagesCount((c) => c + 1);
    setActivePageIndex(newIdx);
    setExportedUrl(null);
  };

  const deletePage = (idx: number) => {
    const surviving = pages
      .map((_, i) => i)
      .filter((i) => i !== idx && !deletedPages.has(i));
    if (surviving.length === 0) return;

    const nextDeleted = new Set(deletedPages);
    nextDeleted.add(idx);
    setDeletedPages(nextDeleted);
    if (activePageIndex === idx) {
      setActivePageIndex(surviving[0]);
    }
    setExportedUrl(null);
  };

  const getRelativePoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = overlayRef.current!.getBoundingClientRect();
    return {
      xRatio: Math.min(0.98, Math.max(0.01, (e.clientX - rect.left) / rect.width)),
      yRatio: Math.min(0.98, Math.max(0.01, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.annotationEl === 'true') return;
    setEditingTextId(null);

    const { xRatio, yRatio } = getRelativePoint(e);

    if (toolMode === 'select') {
      setSelectedId(null);
      return;
    }

    if (toolMode === 'text') {
      const id = `txt-${Date.now()}`;
      const newText: TextAnnotation = {
        id,
        kind: 'text',
        pageIndex: activePageIndex,
        xRatio,
        yRatio,
        text: 'Click to edit text',
        fontSize,
        color: activeColor === '#FFFFFF' ? '#0F172A' : activeColor,
        fontFamily,
        bold,
        italic,
      };
      commitAnnotations([...annotations, newText]);
      setSelectedId(id);
      setEditingTextId(id);
      setToolMode('select');
      return;
    }

    if (toolMode === 'draw' || toolMode === 'highlight') {
      overlayRef.current?.setPointerCapture(e.pointerId);
      const id = `path-${Date.now()}`;
      const isHighlight = toolMode === 'highlight';
      const newPath: PathAnnotation = {
        id,
        kind: toolMode,
        pageIndex: activePageIndex,
        points: [{ xRatio, yRatio }],
        color: isHighlight ? highlightColor : activeColor,
        strokeWidth: isHighlight ? 16 : strokeWidth,
        opacity: isHighlight ? 0.38 : 1,
      };
      setHistoryStack((h) => [...h.slice(-24), annotations]);
      setRedoStack([]);
      setAnnotations((prev) => [...prev, newPath]);
      activeDrawRef.current = { id, mode: toolMode, startX: xRatio, startY: yRatio };
      return;
    }

    if (toolMode === 'rect' || toolMode === 'ellipse' || toolMode === 'redact') {
      overlayRef.current?.setPointerCapture(e.pointerId);
      const id = `shp-${Date.now()}`;
      const newShape: ShapeAnnotation = {
        id,
        kind: toolMode,
        pageIndex: activePageIndex,
        xRatio,
        yRatio,
        widthRatio: 0.01,
        heightRatio: 0.01,
        strokeColor: toolMode === 'redact' ? '#0F172A' : activeColor,
        fillColor: toolMode === 'redact' ? '#0A0A0C' : 'transparent',
        strokeWidth,
      };
      setHistoryStack((h) => [...h.slice(-24), annotations]);
      setRedoStack([]);
      setAnnotations((prev) => [...prev, newShape]);
      activeDrawRef.current = { id, mode: toolMode, startX: xRatio, startY: yRatio };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragResizeRef.current) {
      const { id, startX, startY, origW, origH } = dragResizeRef.current;
      const { xRatio, yRatio } = getRelativePoint(e);
      const dw = xRatio - startX;
      const dh = yRatio - startY;
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === id &&
          (a.kind === 'image' ||
            a.kind === 'signature' ||
            a.kind === 'rect' ||
            a.kind === 'ellipse' ||
            a.kind === 'redact')
            ? {
                ...a,
                widthRatio: Math.min(0.95, Math.max(0.03, origW + dw)),
                heightRatio: Math.min(0.95, Math.max(0.03, origH + dh)),
              }
            : a
        )
      );
      return;
    }

    if (dragMoveRef.current) {
      const { id, startX, startY, origX, origY } = dragMoveRef.current;
      const { xRatio, yRatio } = getRelativePoint(e);
      const dx = xRatio - startX;
      const dy = yRatio - startY;
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === id && a.kind !== 'draw' && a.kind !== 'highlight'
            ? {
                ...a,
                xRatio: Math.min(0.95, Math.max(0, origX + dx)),
                yRatio: Math.min(0.95, Math.max(0, origY + dy)),
              }
            : a
        )
      );
      return;
    }

    const active = activeDrawRef.current;
    if (!active) return;
    const { xRatio, yRatio } = getRelativePoint(e);

    if (active.mode === 'draw' || active.mode === 'highlight') {
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === active.id && (a.kind === 'draw' || a.kind === 'highlight')
            ? { ...a, points: [...a.points, { xRatio, yRatio }] }
            : a
        )
      );
    } else {
      const x = Math.min(active.startX, xRatio);
      const y = Math.min(active.startY, yRatio);
      const w = Math.max(0.02, Math.abs(xRatio - active.startX));
      const h = Math.max(0.02, Math.abs(yRatio - active.startY));
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === active.id &&
          (a.kind === 'rect' || a.kind === 'ellipse' || a.kind === 'redact')
            ? { ...a, xRatio: x, yRatio: y, widthRatio: w, heightRatio: h }
            : a
        )
      );
    }
  };

  const handleCanvasPointerUp = () => {
    if (activeDrawRef.current) {
      setSelectedId(activeDrawRef.current.id);
      activeDrawRef.current = null;
      setExportedUrl(null);
    }
    if (dragMoveRef.current) {
      dragMoveRef.current = null;
      setExportedUrl(null);
    }
    if (dragResizeRef.current) {
      dragResizeRef.current = null;
      setExportedUrl(null);
    }
  };

  const insertSignatureDataUrl = (dataUrl: string) => {
    const id = `sig-${Date.now()}`;
    const sig: ImageAnnotation = {
      id,
      kind: 'signature',
      pageIndex: activePageIndex,
      xRatio: 0.32,
      yRatio: 0.65,
      widthRatio: 0.3,
      heightRatio: 0.1,
      dataUrl,
    };
    commitAnnotations([...annotations, sig]);
    setSelectedId(id);
    setToolMode('select');
  };

  const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image file'));
        el.src = imgUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d')?.drawImage(img, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const curPage = pages[activePageIndex];
      const pageAspect = curPage ? curPage.width / curPage.height : 0.7;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const wRatio = 0.28;
      const hRatio = Math.min(0.45, (wRatio * pageAspect) / imgAspect);

      const id = `img-${Date.now()}`;
      const newImg: ImageAnnotation = {
        id,
        kind: 'image',
        pageIndex: activePageIndex,
        xRatio: 0.35,
        yRatio: 0.35,
        widthRatio: wRatio,
        heightRatio: hRatio,
        dataUrl,
      };
      commitAnnotations([...annotations, newImg]);
      setSelectedId(id);
      setToolMode('select');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commitAnnotations(annotations.filter((a) => a.id !== selectedId));
    setSelectedId(null);
    setEditingTextId(null);
  }, [annotations, commitAnnotations, selectedId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !editingTextId) {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea') {
          e.preventDefault();
          deleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteSelected, editingTextId, selectedId]);

  const handleExportPdf = async () => {
    if (!sourceBuffer || !sourceFile) return;
    setExporting(true);
    setErrorMsg(null);
    try {
      // Ensure blank pages if all original pages deleted
      const buf = sourceBuffer ?? (await (await PDFDocument.create()).save()).buffer;
      const blob = await exportEditedPdf(
        buf as ArrayBuffer,
        annotations,
        {},
        deletedPages,
        watermark,
        pageNumbers,
        blankPagesCount
      );
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      setExportedUrl(URL.createObjectURL(blob));
      setExportedSize(blob.size);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to export edited PDF.'
      );
    } finally {
      setExporting(false);
    }
  };

  const survivingPages = pages
    .map((p, origIndex) => ({ ...p, origIndex }))
    .filter((p) => !deletedPages.has(p.origIndex));

  const currentPage = pages[activePageIndex];
  const currentAnnotations = annotations.filter(
    (a) => a.pageIndex === activePageIndex
  );
  const selectedAnnotation = annotations.find((a) => a.id === selectedId) ?? null;

  if (!sourceFile || pages.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <FileDropzone
          accept=".pdf,application/pdf"
          acceptLabel="PDF documents"
          multiple={false}
          files={sourceFile ? [sourceFile] : []}
          onFilesChange={(files) => {
            if (files[0]) openPdfFile(files[0]);
          }}
          onLoadSample={handleLoadSample}
          sampleLoading={sampleLoading}
        />
        {loadingPdf && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            Rendering PDF pages for interactive editing...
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

  const displayNumber =
    survivingPages.findIndex((p) => p.origIndex === activePageIndex) + 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      {/* Studio Top Toolbar */}
      <div className="border-b border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'select', label: 'Select', icon: MousePointer },
            { id: 'text', label: 'Text', icon: Type },
            { id: 'draw', label: 'Draw', icon: PenLine },
            { id: 'highlight', label: 'Highlight', icon: Highlighter },
            { id: 'rect', label: 'Box', icon: Square },
            { id: 'ellipse', label: 'Circle', icon: Circle },
            { id: 'redact', label: 'Redact', icon: ShieldAlert },
          ].map((item) => {
            const Icon = item.icon;
            const active = toolMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setToolMode(item.id as EditorToolMode)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Image
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleInsertImageFile}
            className="sr-only"
          />

          <button
            type="button"
            onClick={() => setSignatureOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PenLine className="h-3.5 w-3.5 text-[#DC2626]" />
            Signature
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowWatermarkPanel((v) => !v);
                setShowPageNumPanel(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                watermark.enabled
                  ? 'bg-red-50 text-[#DC2626]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" />
              Watermark
            </button>
            {showWatermarkPanel && (
              <div className="absolute left-0 top-10 z-30 w-64 rounded-xl border border-slate-200 bg-white p-4 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Page Watermark
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={watermark.enabled}
                      onChange={(e) =>
                        setWatermark((w) => ({ ...w, enabled: e.target.checked }))
                      }
                    />
                    Enable
                  </label>
                </div>
                <input
                  type="text"
                  value={watermark.text}
                  onChange={(e) =>
                    setWatermark((w) => ({ ...w, text: e.target.value }))
                  }
                  placeholder="Watermark text"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-600">
                    Opacity
                    <input
                      type="range"
                      min={0.08}
                      max={0.6}
                      step={0.04}
                      value={watermark.opacity}
                      onChange={(e) =>
                        setWatermark((w) => ({
                          ...w,
                          opacity: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full"
                    />
                  </label>
                  <label className="text-xs text-slate-600">
                    Size ({watermark.fontSize}pt)
                    <input
                      type="range"
                      min={24}
                      max={80}
                      step={2}
                      value={watermark.fontSize}
                      onChange={(e) =>
                        setWatermark((w) => ({
                          ...w,
                          fontSize: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowPageNumPanel((v) => !v);
                setShowWatermarkPanel(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pageNumbers.enabled
                  ? 'bg-red-50 text-[#DC2626]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              Page #
            </button>
            {showPageNumPanel && (
              <div className="absolute left-0 top-10 z-30 w-60 rounded-xl border border-slate-200 bg-white p-4 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Page Numbers
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pageNumbers.enabled}
                      onChange={(e) =>
                        setPageNumbers((p) => ({ ...p, enabled: e.target.checked }))
                      }
                    />
                    Enable
                  </label>
                </div>
                <select
                  value={pageNumbers.position}
                  onChange={(e) =>
                    setPageNumbers((p) => ({
                      ...p,
                      position: e.target.value as PageNumberSettings['position'],
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="top-right">Top Right</option>
                </select>
                <input
                  type="text"
                  value={pageNumbers.prefix}
                  onChange={(e) =>
                    setPageNumbers((p) => ({ ...p, prefix: e.target.value }))
                  }
                  placeholder="Prefix (e.g. Page )"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Right Actions: Undo/Redo, Zoom, Export */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={historyStack.length === 0}
            onClick={handleUndo}
            title="Undo"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            title="Zoom out"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs text-slate-600 tabular-nums w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.75, +(z + 0.15).toFixed(2)))}
            title="Zoom in"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => {
              setSourceFile(null);
              setPages([]);
              setExportedUrl(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New File
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Saving...' : 'Apply & Export PDF'}
          </button>
        </div>
      </div>

      {/* Contextual Style Sub-bar */}
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Color:</span>
            {(toolMode === 'highlight' ? HIGHLIGHT_SWATCHES : COLOR_SWATCHES).map(
              (c) => {
                const current =
                  toolMode === 'highlight' ? highlightColor : activeColor;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      if (toolMode === 'highlight') {
                        setHighlightColor(c);
                      } else {
                        setActiveColor(c);
                        if (selectedAnnotation?.kind === 'text') {
                          commitAnnotations(
                            annotations.map((a) =>
                              a.id === selectedAnnotation.id
                                ? { ...a, color: c }
                                : a
                            )
                          );
                        }
                      }
                    }}
                    aria-label={`Color ${c}`}
                    className={`h-5 w-5 rounded-full border transition-transform cursor-pointer ${
                      current === c
                        ? 'border-slate-900 scale-110 ring-1 ring-slate-900'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              }
            )}
          </div>

          <div className="h-4 w-px bg-slate-200" />

          <div className="flex items-center gap-1.5">
            <select
              value={fontFamily}
              onChange={(e) => {
                const ff = e.target.value as 'Helvetica' | 'Times' | 'Courier';
                setFontFamily(ff);
                if (selectedAnnotation?.kind === 'text') {
                  commitAnnotations(
                    annotations.map((a) =>
                      a.id === selectedAnnotation.id ? { ...a, fontFamily: ff } : a
                    )
                  );
                }
              }}
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            >
              <option value="Helvetica">Helvetica</option>
              <option value="Times">Times Roman</option>
              <option value="Courier">Courier Mono</option>
            </select>

            <select
              value={fontSize}
              onChange={(e) => {
                const fs = parseInt(e.target.value, 10);
                setFontSize(fs);
                if (selectedAnnotation?.kind === 'text') {
                  commitAnnotations(
                    annotations.map((a) =>
                      a.id === selectedAnnotation.id ? { ...a, fontSize: fs } : a
                    )
                  );
                }
              }}
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono text-slate-700"
            >
              {[10, 12, 14, 16, 18, 22, 28, 36].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}pt
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const next = !bold;
                setBold(next);
                if (selectedAnnotation?.kind === 'text') {
                  commitAnnotations(
                    annotations.map((a) =>
                      a.id === selectedAnnotation.id ? { ...a, bold: next } : a
                    )
                  );
                }
              }}
              className={`rounded border p-1 cursor-pointer ${
                bold
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              aria-label="Toggle bold"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !italic;
                setItalic(next);
                if (selectedAnnotation?.kind === 'text') {
                  commitAnnotations(
                    annotations.map((a) =>
                      a.id === selectedAnnotation.id ? { ...a, italic: next } : a
                    )
                  );
                }
              }}
              className={`rounded border p-1 cursor-pointer ${
                italic
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              aria-label="Toggle italic"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200" />

          <label className="flex items-center gap-1.5 text-slate-600">
            Stroke
            <input
              type="range"
              min={1}
              max={10}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(parseInt(e.target.value, 10))}
              className="w-16"
            />
            <span className="font-mono tabular-nums w-6">{strokeWidth}px</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          {selectedId && (
            <button
              type="button"
              onClick={deleteSelected}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected
            </button>
          )}
          {currentAnnotations.length > 0 && (
            <button
              type="button"
              onClick={() =>
                commitAnnotations(
                  annotations.filter((a) => a.pageIndex !== activePageIndex)
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Eraser className="h-3.5 w-3.5" />
              Clear Page Edits
            </button>
          )}
        </div>
      </div>

      {/* Export Ready Banner */}
      {exportedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Edited PDF ready ({formatBytes(exportedSize)})
            </span>
          </div>
          <a
            href={exportedUrl}
            download={`edited-${sourceFile.name}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download Edited PDF
          </a>
        </div>
      )}

      {errorMsg && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Main Editor Split: Thumbnail Sidebar + Interactive Canvas */}
      <div className="flex h-[680px] min-h-[520px]">
        {/* Page Thumbnail Rail */}
        <aside className="w-44 shrink-0 border-r border-slate-200 bg-slate-50/80 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {survivingPages.length} {survivingPages.length === 1 ? 'Page' : 'Pages'}
            </span>
            <button
              type="button"
              onClick={addBlankPage}
              title="Add blank page"
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-3">
            {survivingPages.map((p, displayIdx) => {
              const isActive = p.origIndex === activePageIndex;
              const pageEditsCount = annotations.filter(
                (a) => a.pageIndex === p.origIndex
              ).length;
              return (
                <div
                  key={p.origIndex}
                  className={`group relative rounded-lg border p-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#DC2626] bg-white shadow-xs'
                      : 'border-slate-200 bg-white/70 hover:border-slate-300'
                  }`}
                  onClick={() => setActivePageIndex(p.origIndex)}
                >
                  <img
                    src={p.thumbUrl}
                    alt={`Page ${displayIdx + 1}`}
                    className="w-full rounded border border-slate-100 bg-white object-contain"
                  />
                  <div className="mt-1.5 flex items-center justify-between px-1">
                    <span className="font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                      {displayIdx + 1}
                      {pageEditsCount > 0 ? ` · ${pageEditsCount} edit` : ''}
                    </span>
                    {survivingPages.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePage(p.origIndex);
                        }}
                        title="Delete page"
                        className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Central Canvas Viewport */}
        <div className="flex-1 overflow-auto studio-canvas-bg p-8 flex justify-center items-start">
          {currentPage && (
            <div
              ref={overlayRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              style={{
                width: currentPage.width * zoom,
                height: currentPage.height * zoom,
              }}
              className={`relative shrink-0 bg-white shadow-md border border-slate-300 select-none overflow-hidden ${
                toolMode === 'select'
                  ? 'cursor-default'
                  : toolMode === 'text'
                    ? 'cursor-text'
                    : 'cursor-crosshair'
              }`}
            >
              {/* Rendered PDF Page Image */}
              <img
                src={currentPage.dataUrl}
                alt={`PDF page ${displayNumber}`}
                draggable={false}
                className="pointer-events-none block h-full w-full select-none"
              />

              {/* Watermark Live Preview */}
              {watermark.enabled && watermark.text.trim() && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                >
                  <span
                    className="font-bold tracking-wide whitespace-nowrap"
                    style={{
                      color: watermark.color,
                      opacity: watermark.opacity,
                      fontSize: watermark.fontSize * zoom,
                      transform: `rotate(${-watermark.rotation}deg)`,
                    }}
                  >
                    {watermark.text}
                  </span>
                </div>
              )}

              {/* Page Number Live Preview */}
              {pageNumbers.enabled && (
                <div
                  className={`pointer-events-none absolute px-6 font-sans text-slate-600 ${
                    pageNumbers.position === 'bottom-center'
                      ? 'bottom-3 inset-x-0 text-center'
                      : pageNumbers.position === 'bottom-right'
                        ? 'bottom-3 right-0 text-right'
                        : 'top-3 right-0 text-right'
                  }`}
                  style={{ fontSize: 10 * zoom }}
                >
                  {pageNumbers.prefix}
                  {pageNumbers.startFrom + displayNumber - 1}
                </div>
              )}

              {/* SVG Layer for Ink Paths & Shapes */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${currentPage.width} ${currentPage.height}`}
                preserveAspectRatio="none"
              >
                {currentAnnotations.map((ann) => {
                  if (ann.kind === 'draw' || ann.kind === 'highlight') {
                    const d = ann.points
                      .map(
                        (pt, i) =>
                          `${i === 0 ? 'M' : 'L'} ${pt.xRatio * currentPage.width} ${
                            pt.yRatio * currentPage.height
                          }`
                      )
                      .join(' ');
                    return (
                      <path
                        key={ann.id}
                        d={d}
                        fill="none"
                        stroke={ann.color}
                        strokeWidth={ann.strokeWidth}
                        strokeOpacity={ann.opacity}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  if (ann.kind === 'rect' || ann.kind === 'redact') {
                    return (
                      <rect
                        key={ann.id}
                        x={ann.xRatio * currentPage.width}
                        y={ann.yRatio * currentPage.height}
                        width={ann.widthRatio * currentPage.width}
                        height={ann.heightRatio * currentPage.height}
                        fill={
                          ann.kind === 'redact'
                            ? '#0A0A0C'
                            : ann.fillColor === 'transparent'
                              ? 'none'
                              : ann.fillColor
                        }
                        stroke={
                          ann.kind === 'redact' ? 'none' : ann.strokeColor
                        }
                        strokeWidth={ann.strokeWidth}
                      />
                    );
                  }
                  if (ann.kind === 'ellipse') {
                    const rx = (ann.widthRatio * currentPage.width) / 2;
                    const ry = (ann.heightRatio * currentPage.height) / 2;
                    return (
                      <ellipse
                        key={ann.id}
                        cx={ann.xRatio * currentPage.width + rx}
                        cy={ann.yRatio * currentPage.height + ry}
                        rx={rx}
                        ry={ry}
                        fill={ann.fillColor === 'transparent' ? 'none' : ann.fillColor}
                        stroke={ann.strokeColor}
                        strokeWidth={ann.strokeWidth}
                      />
                    );
                  }
                  return null;
                })}
              </svg>

              {/* Interactive Draggable DOM Layer for Text, Images, Signatures & Selection Hitboxes */}
              {currentAnnotations.map((ann) => {
                const isSelected = ann.id === selectedId;

                if (ann.kind === 'text') {
                  const isEditing = editingTextId === ann.id;
                  const fontCss =
                    ann.fontFamily === 'Times'
                      ? 'Georgia, "Times New Roman", serif'
                      : ann.fontFamily === 'Courier'
                        ? '"JetBrains Mono", monospace'
                        : 'Helvetica, Arial, sans-serif';
                  return (
                    <div
                      key={ann.id}
                      data-annotation-el="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(ann.id);
                        if (!isEditing) {
                          const { xRatio, yRatio } = getRelativePoint(e);
                          dragMoveRef.current = {
                            id: ann.id,
                            startX: xRatio,
                            startY: yRatio,
                            origX: ann.xRatio,
                            origY: ann.yRatio,
                          };
                        }
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingTextId(ann.id);
                      }}
                      style={{
                        left: `${ann.xRatio * 100}%`,
                        top: `${ann.yRatio * 100}%`,
                        fontSize: ann.fontSize * zoom,
                        color: ann.color,
                        fontFamily: fontCss,
                        fontWeight: ann.bold ? 700 : 400,
                        fontStyle: ann.italic ? 'italic' : 'normal',
                      }}
                      className={`absolute leading-tight cursor-move ${
                        isSelected
                          ? 'ring-1 ring-[#DC2626] bg-white/60 px-1 rounded-xs'
                          : 'hover:ring-1 hover:ring-slate-400 px-1 rounded-xs'
                      }`}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          data-annotation-el="true"
                          value={ann.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAnnotations((prev) =>
                              prev.map((item) =>
                                item.id === ann.id && item.kind === 'text'
                                  ? { ...item, text: val }
                                  : item
                              )
                            );
                            setExportedUrl(null);
                          }}
                          onBlur={() => setEditingTextId(null)}
                          rows={Math.max(1, ann.text.split('\n').length)}
                          className="min-w-[140px] bg-white/95 p-0.5 text-inherit outline-none resize border border-[#DC2626] rounded-xs"
                          style={{
                            fontSize: ann.fontSize * zoom,
                            fontFamily: fontCss,
                            fontWeight: ann.bold ? 700 : 400,
                            fontStyle: ann.italic ? 'italic' : 'normal',
                            color: ann.color,
                          }}
                        />
                      ) : (
                        <span className="whitespace-pre-wrap">{ann.text}</span>
                      )}
                    </div>
                  );
                }

                if (ann.kind === 'image' || ann.kind === 'signature') {
                  return (
                    <div
                      key={ann.id}
                      data-annotation-el="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(ann.id);
                        overlayRef.current?.setPointerCapture(e.pointerId);
                        const { xRatio, yRatio } = getRelativePoint(e);
                        dragMoveRef.current = {
                          id: ann.id,
                          startX: xRatio,
                          startY: yRatio,
                          origX: ann.xRatio,
                          origY: ann.yRatio,
                        };
                      }}
                      style={{
                        left: `${ann.xRatio * 100}%`,
                        top: `${ann.yRatio * 100}%`,
                        width: `${ann.widthRatio * 100}%`,
                        height: `${ann.heightRatio * 100}%`,
                      }}
                      className={`absolute cursor-move ${
                        isSelected
                          ? 'ring-2 ring-[#DC2626] bg-white/20'
                          : 'hover:ring-1 hover:ring-slate-400'
                      }`}
                    >
                      <img
                        src={ann.dataUrl}
                        alt={ann.kind}
                        draggable={false}
                        className="h-full w-full object-contain pointer-events-none"
                      />
                      {isSelected && (
                        <div
                          data-annotation-el="true"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            overlayRef.current?.setPointerCapture(e.pointerId);
                            const { xRatio, yRatio } = getRelativePoint(e);
                            dragResizeRef.current = {
                              id: ann.id,
                              startX: xRatio,
                              startY: yRatio,
                              origW: ann.widthRatio,
                              origH: ann.heightRatio,
                            };
                          }}
                          className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 rounded-xs border border-white bg-[#DC2626] cursor-nwse-resize shadow-xs"
                          title="Drag to resize"
                        />
                      )}
                    </div>
                  );
                }

                if (
                  ann.kind === 'rect' ||
                  ann.kind === 'ellipse' ||
                  ann.kind === 'redact'
                ) {
                  return (
                    <div
                      key={ann.id}
                      data-annotation-el="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(ann.id);
                        overlayRef.current?.setPointerCapture(e.pointerId);
                        const { xRatio, yRatio } = getRelativePoint(e);
                        dragMoveRef.current = {
                          id: ann.id,
                          startX: xRatio,
                          startY: yRatio,
                          origX: ann.xRatio,
                          origY: ann.yRatio,
                        };
                      }}
                      style={{
                        left: `${ann.xRatio * 100}%`,
                        top: `${ann.yRatio * 100}%`,
                        width: `${ann.widthRatio * 100}%`,
                        height: `${ann.heightRatio * 100}%`,
                      }}
                      className={`absolute cursor-move ${
                        isSelected ? 'ring-2 ring-[#DC2626] ring-offset-1' : ''
                      }`}
                    >
                      {isSelected && (
                        <div
                          data-annotation-el="true"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            overlayRef.current?.setPointerCapture(e.pointerId);
                            const { xRatio, yRatio } = getRelativePoint(e);
                            dragResizeRef.current = {
                              id: ann.id,
                              startX: xRatio,
                              startY: yRatio,
                              origW: ann.widthRatio,
                              origH: ann.heightRatio,
                            };
                          }}
                          className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 rounded-xs border border-white bg-[#DC2626] cursor-nwse-resize shadow-xs"
                          title="Drag to resize"
                        />
                      )}
                    </div>
                  );
                }

                return null;
              })}
            </div>
          )}
        </div>
      </div>

      <SignatureModal
        open={signatureOpen}
        onClose={() => setSignatureOpen(false)}
        onConfirm={insertSignatureDataUrl}
      />
    </div>
  );
};
