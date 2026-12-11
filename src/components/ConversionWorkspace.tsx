import React, { useState } from 'react';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { ConversionResult, ToolDefinition } from '../types/tools';
import {
  bundleOutputsAsZip,
  convertImagesFormat,
  excelToPdf,
  imagesToPdf,
  pdfToExcel,
  pdfToImages,
  pdfToPpt,
  pdfToWord,
  pptToPdf,
  wordToPdf,
} from '../engines/converters';
import { formatBytes } from '../engines/pdfSetup';
import { generateSampleFileForTool } from '../engines/sampleGenerator';
import { FileDropzone } from './FileDropzone';

interface ConversionWorkspaceProps {
  tool: ToolDefinition;
  initialFiles?: File[];
}

export const ConversionWorkspace: React.FC<ConversionWorkspaceProps> = ({
  tool,
  initialFiles = [],
}) => {
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [processing, setProcessing] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);

  // Tool-specific options
  const [wordPageSize, setWordPageSize] = useState<'A4' | 'Letter'>('A4');
  const [wordPageNumbers, setWordPageNumbers] = useState(true);
  const [excelOrientation, setExcelOrientation] = useState<
    'auto' | 'portrait' | 'landscape'
  >('auto');
  const [jpgQuality, setJpgQuality] = useState(92);
  const [pngBgColor, setPngBgColor] = useState('#FFFFFF');
  const [pdfImgFormat, setPdfImgFormat] = useState<'png' | 'jpeg'>('png');
  const [pdfImgScale, setPdfImgScale] = useState<1 | 2 | 3>(2);
  const [imgPdfSize, setImgPdfSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [imgPdfMargin, setImgPdfMargin] = useState(24);

  const handleFilesChange = (next: File[]) => {
    setFiles(next);
    setResult(null);
    setErrorMsg(null);
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const sampleFiles = await generateSampleFileForTool(tool.id);
      setFiles(sampleFiles);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate sample file.'
      );
    } finally {
      setSampleLoading(false);
    }
  };

  const handleConvert = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setErrorMsg(null);
    setResult(null);

    try {
      let res: ConversionResult;
      switch (tool.id) {
        case 'word-to-pdf':
          res = await wordToPdf(files[0], {
            pageSize: wordPageSize,
            addPageNumbers: wordPageNumbers,
          });
          break;
        case 'pdf-to-word':
          res = await pdfToWord(files[0]);
          break;
        case 'excel-to-pdf':
          res = await excelToPdf(files[0], { orientation: excelOrientation });
          break;
        case 'pdf-to-excel':
          res = await pdfToExcel(files[0]);
          break;
        case 'ppt-to-pdf':
          res = await pptToPdf(files[0]);
          break;
        case 'pdf-to-ppt':
          res = await pdfToPpt(files[0]);
          break;
        case 'jpg-to-png':
          res = await convertImagesFormat(files, 'png');
          break;
        case 'png-to-jpg':
          res = await convertImagesFormat(files, 'jpeg', {
            quality: jpgQuality / 100,
            backgroundColor: pngBgColor,
          });
          break;
        case 'pdf-to-image':
          res = await pdfToImages(files[0], {
            format: pdfImgFormat,
            scale: pdfImgScale,
          });
          break;
        case 'images-to-pdf':
          res = await imagesToPdf(files, {
            pageSize: imgPdfSize,
            margin: imgPdfMargin,
          });
          break;
        default:
          throw new Error('Unsupported tool selected');
      }
      setResult(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred during conversion.'
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left / Main Dropzone & Output Area */}
      <div className="lg:col-span-8 space-y-6">
        <FileDropzone
          accept={tool.accept}
          acceptLabel={tool.acceptLabel}
          multiple={tool.multiple}
          files={files}
          onFilesChange={handleFilesChange}
          onLoadSample={handleLoadSample}
          sampleLoading={sampleLoading}
        />

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
            <p className="font-medium">Conversion could not be completed</p>
            <p className="mt-1 text-red-700">{errorMsg}</p>
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-emerald-50/70 px-5 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Conversion Complete
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">{result.summary}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {result.files.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      bundleOutputsAsZip(
                        result.files,
                        `foliopress-${tool.id}.zip`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Download All (ZIP)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setResult(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Start Over
                </button>
              </div>
            </div>

            {/* Output File List */}
            <ul className="divide-y divide-slate-100">
              {result.files.map((out, idx) => (
                <li
                  key={`${out.name}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {out.previewUrl && (
                      <img
                        src={out.previewUrl}
                        alt={out.name}
                        className="h-12 w-12 rounded-md border border-slate-200 object-cover bg-slate-50 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {out.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatBytes(out.size)}
                      </p>
                    </div>
                  </div>

                  <a
                    href={out.url}
                    download={out.name}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-medium text-white hover:bg-[#B91C1C] whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </li>
              ))}
            </ul>

            {/* Structured Table Preview for Excel conversions */}
            {result.tablePreview && result.tablePreview.length > 0 && (
              <div className="border-t border-slate-200 p-5">
                <p className="mb-3 text-xs font-medium text-slate-500">
                  Spreadsheet Data Preview (first {result.tablePreview.length} rows)
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody>
                      {result.tablePreview.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={
                            rIdx === 0
                              ? 'bg-slate-900 text-white font-medium'
                              : rIdx % 2 === 1
                                ? 'bg-slate-50/70'
                                : 'bg-white'
                          }
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="border-b border-r border-slate-200/70 px-3 py-2 whitespace-nowrap max-w-[200px] truncate tabular-nums"
                            >
                              {cell || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Text Excerpt Preview for Word conversions */}
            {result.textPreview && (
              <div className="border-t border-slate-200 p-5">
                <p className="mb-2 text-xs font-medium text-slate-500">
                  Extracted Document Text Preview
                </p>
                <pre className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {result.textPreview}
                </pre>
              </div>
            )}

            {/* PDF Output Inline Preview */}
            {result.files.length === 1 &&
              result.files[0].mimeType === 'application/pdf' && (
                <div className="border-t border-slate-200 p-5">
                  <p className="mb-3 text-xs font-medium text-slate-500">
                    Document Preview
                  </p>
                  <iframe
                    title="Converted PDF preview"
                    src={result.files[0].url}
                    className="h-[460px] w-full rounded-lg border border-slate-200 bg-slate-100"
                  />
                </div>
              )}
          </div>
        )}
      </div>

      {/* Right Options & Action Column */}
      <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Conversion Settings
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Configure output formatting before running conversion.
          </p>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-4 text-sm">
          {tool.id === 'word-to-pdf' && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Page Size</span>
                <select
                  value={wordPageSize}
                  onChange={(e) =>
                    setWordPageSize(e.target.value as 'A4' | 'Letter')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="Letter">US Letter (8.5 × 11 in)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wordPageNumbers}
                  onChange={(e) => setWordPageNumbers(e.target.checked)}
                />
                Include footer page numbers
              </label>
            </>
          )}

          {tool.id === 'excel-to-pdf' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                Page Orientation
              </span>
              <select
                value={excelOrientation}
                onChange={(e) =>
                  setExcelOrientation(
                    e.target.value as 'auto' | 'portrait' | 'landscape'
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              >
                <option value="auto">Auto (Fit columns cleanly)</option>
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </label>
          )}

          {tool.id === 'png-to-jpg' && (
            <>
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">JPEG Quality</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {jpgQuality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={jpgQuality}
                  onChange={(e) => setJpgQuality(parseInt(e.target.value, 10))}
                  className="w-full"
                />
              </label>
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Transparency Fill Color
                </span>
                <div className="flex items-center gap-2">
                  {['#FFFFFF', '#0F172A', '#F1F5F9'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setPngBgColor(col)}
                      className={`h-7 w-7 rounded-md border cursor-pointer ${
                        pngBgColor === col
                          ? 'border-[#DC2626] ring-2 ring-[#DC2626]/30'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: col }}
                      aria-label={`Background ${col}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {tool.id === 'pdf-to-image' && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Output Format
                </span>
                <select
                  value={pdfImgFormat}
                  onChange={(e) =>
                    setPdfImgFormat(e.target.value as 'png' | 'jpeg')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="png">PNG (Lossless crisp text)</option>
                  <option value="jpeg">JPG (Compact file size)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Render Resolution
                </span>
                <select
                  value={pdfImgScale}
                  onChange={(e) =>
                    setPdfImgScale(parseInt(e.target.value, 10) as 1 | 2 | 3)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value={1}>1× Standard (72 DPI)</option>
                  <option value={2}>2× High Detail (144 DPI)</option>
                  <option value={3}>3× Print Crisp (216 DPI)</option>
                </select>
              </label>
            </>
          )}

          {tool.id === 'images-to-pdf' && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Page Sizing
                </span>
                <select
                  value={imgPdfSize}
                  onChange={(e) =>
                    setImgPdfSize(e.target.value as 'a4' | 'letter' | 'fit')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="a4">A4 (Auto-oriented)</option>
                  <option value="letter">US Letter (Auto-oriented)</option>
                  <option value="fit">Fit to Image Dimensions</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Page Margin
                </span>
                <select
                  value={imgPdfMargin}
                  onChange={(e) =>
                    setImgPdfMargin(parseInt(e.target.value, 10))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value={0}>No margin (Edge-to-edge)</option>
                  <option value={24}>Small margin (24 pt)</option>
                  <option value={48}>Wide margin (48 pt)</option>
                </select>
              </label>
            </>
          )}

          {(tool.id === 'pdf-to-word' ||
            tool.id === 'pdf-to-excel' ||
            tool.id === 'ppt-to-pdf' ||
            tool.id === 'pdf-to-ppt' ||
            tool.id === 'jpg-to-png') && (
            <p className="text-xs leading-relaxed text-slate-500">
              Automatic structure detection is active. Upload your file or load a
              sample to convert immediately.
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={files.length === 0 || processing}
          onClick={handleConvert}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-5 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
        >
          {processing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Converting...
            </>
          ) : (
            <>
              Convert to {tool.outputExt.toUpperCase()}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </aside>
    </div>
  );
};
