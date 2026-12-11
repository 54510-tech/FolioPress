import React, { useRef, useState } from 'react';
import { FileText, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../engines/pdfSetup';

interface FileDropzoneProps {
  accept: string;
  acceptLabel: string;
  multiple: boolean;
  files: File[];
  onFilesChange: (files: File[]) => void;
  onLoadSample?: () => void;
  sampleLoading?: boolean;
  accentColor?: string;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  accept,
  acceptLabel,
  multiple,
  files,
  onFilesChange,
  onLoadSample,
  sampleLoading = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleIncoming = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const list = Array.from(incoming);
    if (multiple) {
      onFilesChange([...files, ...list]);
    } else {
      onFilesChange([list[0]]);
    }
  };

  const removeFile = (idx: number) => {
    onFilesChange(files.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleIncoming(e.dataTransfer.files);
        }}
        className={`relative rounded-xl border-2 border-dashed transition-colors p-8 text-center ${
          dragging
            ? 'border-[#DC2626] bg-red-50/50'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            handleIncoming(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Choose files to process"
        />

        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
          <Upload className="h-5 w-5" />
        </div>

        <h3 className="font-display text-base font-semibold text-slate-900">
          {multiple ? 'Drop files here or browse' : 'Drop a file here or browse'}
        </h3>
        <p className="mt-1.5 text-sm text-slate-500">
          Supports {acceptLabel} · Processed locally in your browser
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {files.length > 0 && multiple ? (
              <>
                <Plus className="h-4 w-4" />
                Add More Files
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Select {multiple ? 'Files' : 'File'}
              </>
            )}
          </button>

          {onLoadSample && (
            <button
              type="button"
              disabled={sampleLoading}
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-slate-500" />
              {sampleLoading ? 'Generating Sample...' : 'Load Sample File'}
            </button>
          )}
        </div>
      </div>

      {files.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
            <span className="text-xs font-medium text-slate-600">
              {files.length} {files.length === 1 ? 'file' : 'files'} queued
            </span>
            <button
              type="button"
              onClick={() => onFilesChange([])}
              className="text-xs font-medium text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
            >
              Clear all
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {files.map((file, idx) => (
              <li
                key={`${file.name}-${file.size}-${idx}`}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{file.name}</p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  aria-label={`Remove ${file.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
