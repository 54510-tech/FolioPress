export type ToolCategory = 'all' | 'convert-to-pdf' | 'convert-from-pdf' | 'image' | 'pdf-studio';

export type ToolId =
  | 'edit-pdf'
  | 'word-to-pdf'
  | 'pdf-to-word'
  | 'excel-to-pdf'
  | 'pdf-to-excel'
  | 'ppt-to-pdf'
  | 'pdf-to-ppt'
  | 'jpg-to-png'
  | 'png-to-jpg'
  | 'pdf-to-image'
  | 'images-to-pdf'
  | 'merge-pdf'
  | 'split-pdf'
  | 'organize-pdf';

export interface ToolDefinition {
  id: ToolId;
  title: string;
  description: string;
  category: Exclude<ToolCategory, 'all'>;
  accept: string;
  acceptLabel: string;
  multiple: boolean;
  accentColor: string;
  iconBg: string;
  outputExt: string;
}

export interface OutputFile {
  name: string;
  blob: Blob;
  url: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
}

export interface ConversionResult {
  files: OutputFile[];
  summary: string;
  tablePreview?: string[][];
  textPreview?: string;
}

export type EditorToolMode =
  | 'select'
  | 'text'
  | 'draw'
  | 'highlight'
  | 'rect'
  | 'ellipse'
  | 'redact'
  | 'image'
  | 'signature';

export interface TextAnnotation {
  id: string;
  kind: 'text';
  pageIndex: number;
  xRatio: number; // 0..1 relative to page width
  yRatio: number; // 0..1 relative to page height (top-down)
  text: string;
  fontSize: number; // in PDF points
  color: string;
  fontFamily: 'Helvetica' | 'Times' | 'Courier';
  bold: boolean;
  italic: boolean;
}

export interface PathAnnotation {
  id: string;
  kind: 'draw' | 'highlight';
  pageIndex: number;
  points: Array<{ xRatio: number; yRatio: number }>;
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface ShapeAnnotation {
  id: string;
  kind: 'rect' | 'ellipse' | 'redact';
  pageIndex: number;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
}

export interface ImageAnnotation {
  id: string;
  kind: 'image' | 'signature';
  pageIndex: number;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  dataUrl: string; // PNG data URL
}

export type PdfAnnotation =
  | TextAnnotation
  | PathAnnotation
  | ShapeAnnotation
  | ImageAnnotation;

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  opacity: number;
  fontSize: number;
  rotation: number;
  color: string;
}

export interface PageNumberSettings {
  enabled: boolean;
  position: 'bottom-center' | 'bottom-right' | 'top-right';
  startFrom: number;
  prefix: string;
}

export interface OrganizePageItem {
  id: string;
  sourceFileIndex: number;
  sourcePageIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  thumbnailUrl: string;
  label: string;
  selected: boolean;
}
