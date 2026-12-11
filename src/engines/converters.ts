import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { ConversionResult, OutputFile } from '../types/tools';
import {
  baseFileName,
  extractPdfPageText,
  loadPdfDocument,
  renderPdfPageToDataUrl,
  sanitizeWinAnsi,
} from './pdfSetup';

function makeOutputFile(
  name: string,
  blob: Blob,
  mimeType: string,
  previewUrl?: string
): OutputFile {
  return {
    name,
    blob,
    url: URL.createObjectURL(blob),
    size: blob.size,
    mimeType,
    previewUrl,
  };
}

function wrapTextLines(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, size: number) => number },
  fontSize: number
): string[] {
  const safe = sanitizeWinAnsi(text);
  const rawParagraphs = safe.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of rawParagraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function wordToPdf(
  file: File,
  options: { pageSize?: 'A4' | 'Letter'; addPageNumbers?: boolean } = {}
): Promise<ConversionResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let html = '';

  if (ext === 'doc') {
    throw new Error(
      'Legacy binary .doc format is not supported directly in-browser. Please save as .docx and try again.'
    );
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const res = await mammoth.convertToHtml({ arrayBuffer: buffer });
    html = res.value;
  } else {
    const rawText = await file.text();
    if (ext === 'html' || ext === 'htm') {
      html = rawText;
    } else {
      html = rawText
        .split(/\r?\n\r?\n/)
        .map((p) => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
        .join('');
    }
  }

  html = html.replace(/<br\s*\/?>/gi, '\n');

  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '<p>(Empty document)</p>', 'text/html');

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const pageSize: [number, number] =
    options.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];
  const marginX = 54;
  const marginTop = 58;
  const marginBottom = 56;
  const contentWidth = pageSize[0] - marginX * 2;

  let page = pdfDoc.addPage(pageSize);
  let y = pageSize[1] - marginTop;

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage(pageSize);
      y = pageSize[1] - marginTop;
    }
  };

  const drawBlock = (
    text: string,
    opts: {
      fontSize: number;
      lineHeight: number;
      bold?: boolean;
      italic?: boolean;
      indent?: number;
      spaceAfter?: number;
      color?: ReturnType<typeof rgb>;
      bullet?: string;
    }
  ) => {
    const font = opts.bold ? fontBold : opts.italic ? fontItalic : fontRegular;
    const indent = opts.indent ?? 0;
    const lines = wrapTextLines(text, contentWidth - indent, font, opts.fontSize);
    if (lines.length === 0) return;

    for (let i = 0; i < lines.length; i++) {
      ensureSpace(opts.lineHeight);
      if (i === 0 && opts.bullet) {
        page.drawText(sanitizeWinAnsi(opts.bullet), {
          x: marginX + Math.max(0, indent - 14),
          y,
          size: opts.fontSize,
          font: fontBold,
          color: opts.color ?? rgb(0.08, 0.1, 0.14),
        });
      }
      page.drawText(lines[i], {
        x: marginX + indent,
        y,
        size: opts.fontSize,
        font,
        color: opts.color ?? rgb(0.08, 0.1, 0.14),
      });
      y -= opts.lineHeight;
    }
    y -= opts.spaceAfter ?? 6;
  };

  const drawTable = (tableEl: Element) => {
    const rows = Array.from(tableEl.querySelectorAll('tr'));
    if (rows.length === 0) return;
    const colCount = Math.max(
      1,
      ...rows.map((r) => r.querySelectorAll('th, td').length)
    );
    const colWidth = contentWidth / colCount;
    const cellPad = 6;
    const fontSize = 9.5;
    const rowLineHeight = 13;

    y -= 4;
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const cells = Array.from(rows[rIdx].querySelectorAll('th, td'));
      const isHeader = rIdx === 0 && rows[rIdx].querySelector('th') !== null;

      const cellLines = cells.map((cell) =>
        wrapTextLines(
          cell.textContent ?? '',
          colWidth - cellPad * 2,
          isHeader ? fontBold : fontRegular,
          fontSize
        )
      );
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowHeight = maxLines * rowLineHeight + cellPad * 2;

      ensureSpace(rowHeight + 4);

      if (isHeader) {
        page.drawRectangle({
          x: marginX,
          y: y - rowHeight + rowLineHeight,
          width: contentWidth,
          height: rowHeight,
          color: rgb(0.11, 0.15, 0.23),
        });
      } else if (rIdx % 2 === 1) {
        page.drawRectangle({
          x: marginX,
          y: y - rowHeight + rowLineHeight,
          width: contentWidth,
          height: rowHeight,
          color: rgb(0.96, 0.97, 0.98),
        });
      }

      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const cellX = marginX + cIdx * colWidth;
        page.drawRectangle({
          x: cellX,
          y: y - rowHeight + rowLineHeight,
          width: colWidth,
          height: rowHeight,
          borderColor: rgb(0.84, 0.86, 0.9),
          borderWidth: 0.6,
        });

        const lines = cellLines[cIdx] ?? [];
        for (let lIdx = 0; lIdx < lines.length; lIdx++) {
          page.drawText(lines[lIdx], {
            x: cellX + cellPad,
            y: y - lIdx * rowLineHeight - cellPad + 4,
            size: fontSize,
            font: isHeader ? fontBold : fontRegular,
            color: isHeader ? rgb(1, 1, 1) : rgb(0.1, 0.13, 0.18),
          });
        }
      }

      y -= rowHeight;
    }
    y -= 10;
  };

  const walkChildren = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'h1') {
        y -= 6;
        drawBlock(child.textContent ?? '', {
          fontSize: 20,
          lineHeight: 26,
          bold: true,
          spaceAfter: 10,
          color: rgb(0.06, 0.09, 0.16),
        });
      } else if (tag === 'h2') {
        y -= 4;
        drawBlock(child.textContent ?? '', {
          fontSize: 15,
          lineHeight: 21,
          bold: true,
          spaceAfter: 8,
          color: rgb(0.1, 0.14, 0.22),
        });
      } else if (tag === 'h3' || tag === 'h4') {
        drawBlock(child.textContent ?? '', {
          fontSize: 12.5,
          lineHeight: 17,
          bold: true,
          spaceAfter: 6,
          color: rgb(0.18, 0.22, 0.3),
        });
      } else if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(child.children).filter(
          (el) => el.tagName.toLowerCase() === 'li'
        );
        items.forEach((li, idx) => {
          drawBlock(li.textContent ?? '', {
            fontSize: 11,
            lineHeight: 16,
            indent: 18,
            spaceAfter: 4,
            bullet: tag === 'ol' ? `${idx + 1}.` : '-',
          });
        });
        y -= 4;
      } else if (tag === 'blockquote') {
        drawBlock(child.textContent ?? '', {
          fontSize: 11,
          lineHeight: 16,
          italic: true,
          indent: 16,
          spaceAfter: 8,
          color: rgb(0.32, 0.38, 0.46),
        });
      } else if (tag === 'table') {
        drawTable(child);
      } else if (tag === 'p') {
        const hasBoldOnly =
          child.children.length === 1 &&
          child.children[0].tagName.toLowerCase() === 'strong';
        drawBlock(child.textContent ?? '', {
          fontSize: 11,
          lineHeight: 16.5,
          bold: hasBoldOnly,
          spaceAfter: 7,
        });
      } else {
        if (child.children.length > 0) {
          walkChildren(child);
        } else if (child.textContent?.trim()) {
          drawBlock(child.textContent, {
            fontSize: 11,
            lineHeight: 16.5,
            spaceAfter: 6,
          });
        }
      }
    }
  };

  walkChildren(doc.body);

  if (options.addPageNumbers !== false) {
    const pages = pdfDoc.getPages();
    pages.forEach((p, idx) => {
      const label = `Page ${idx + 1} of ${pages.length}`;
      const w = fontRegular.widthOfTextAtSize(label, 9);
      p.drawText(label, {
        x: (p.getWidth() - w) / 2,
        y: 26,
        size: 9,
        font: fontRegular,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  }

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const outName = `${baseFileName(file.name)}.pdf`;

  return {
    files: [makeOutputFile(outName, blob, 'application/pdf')],
    summary: `Converted "${file.name}" into a ${pdfDoc.getPageCount()}-page PDF document.`,
    textPreview: doc.body.textContent?.slice(0, 1200) ?? '',
  };
}

export async function pdfToWord(file: File): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const pdfDoc = await loadPdfDocument(buffer);
  const paragraphs: Paragraph[] = [];
  const previewLines: string[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const { items } = await extractPdfPageText(pdfDoc, p);

    // Group items into visual lines by Y proximity
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines: Array<{ y: number; fontSize: number; text: string }> = [];

    for (const item of sorted) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(item.y - last.y) <= Math.max(4, item.fontSize * 0.45)) {
        last.text = `${last.text} ${item.str}`.replace(/\s+/g, ' ');
        last.fontSize = Math.max(last.fontSize, item.fontSize);
      } else {
        lines.push({
          y: item.y,
          fontSize: item.fontSize,
          text: item.str.trim(),
        });
      }
    }

    const avgFontSize =
      lines.length > 0
        ? lines.reduce((acc, l) => acc + l.fontSize, 0) / lines.length
        : 11;

    for (const line of lines) {
      if (!line.text) continue;
      previewLines.push(line.text);
      const isHeading = line.fontSize > avgFontSize * 1.25 && line.text.length < 120;
      paragraphs.push(
        new Paragraph({
          heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
          spacing: { after: isHeading ? 160 : 100 },
          children: [
            new TextRun({
              text: line.text,
              bold: isHeading,
              size: isHeading ? 28 : 22,
            }),
          ],
        })
      );
    }

    if (p < pdfDoc.numPages) {
      paragraphs.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }

  if (paragraphs.length === 0) {
    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun(
            'No selectable text layer was detected in this PDF (it may contain scanned images).'
          ),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children: paragraphs }],
  });

  const blob = await Packer.toBlob(doc);
  const outName = `${baseFileName(file.name)}.docx`;

  return {
    files: [
      makeOutputFile(
        outName,
        blob,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
    ],
    summary: `Extracted ${pdfDoc.numPages} page${pdfDoc.numPages > 1 ? 's' : ''} into editable Word document "${outName}".`,
    textPreview: previewLines.slice(0, 30).join('\n'),
  };
}

export async function excelToPdf(
  file: File,
  options: { orientation?: 'auto' | 'portrait' | 'landscape' } = {}
): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let totalRows = 0;
  let previewTable: string[][] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
      sheet,
      { header: 1, defval: '' }
    );
    if (rows.length === 0) continue;

    const cleanRows = rows.map((row) =>
      row.map((cell) => sanitizeWinAnsi(String(cell ?? '')))
    );
    if (previewTable.length === 0) {
      previewTable = cleanRows.slice(0, 14);
    }
    totalRows += cleanRows.length;

    const colCount = Math.max(1, ...cleanRows.map((r) => r.length));
    const useLandscape =
      options.orientation === 'landscape' ||
      (options.orientation !== 'portrait' && colCount > 5);

    const pageSize: [number, number] = useLandscape
      ? [841.89, 595.28]
      : [595.28, 841.89];

    const marginX = 36;
    const marginTop = 52;
    const marginBottom = 42;
    const usableWidth = pageSize[0] - marginX * 2;

    // Compute proportional column widths based on max text length
    const maxLengths = Array.from({ length: colCount }, (_, cIdx) => {
      const sampleMax = cleanRows.slice(0, 50).reduce((max, r) => {
        const len = (r[cIdx] ?? '').length;
        return Math.max(max, len);
      }, 4);
      return Math.min(32, Math.max(6, sampleMax));
    });
    const totalWeight = maxLengths.reduce((a, b) => a + b, 0);
    const colWidths = maxLengths.map((w) => (w / totalWeight) * usableWidth);

    let page = pdfDoc.addPage(pageSize);
    let y = pageSize[1] - marginTop;

    const drawSheetHeader = (continued: boolean) => {
      page.drawText(
        sanitizeWinAnsi(`${sheetName}${continued ? ' (continued)' : ''}`),
        {
          x: marginX,
          y: pageSize[1] - 32,
          size: 12,
          font: fontBold,
          color: rgb(0.08, 0.12, 0.2),
        }
      );
    };

    drawSheetHeader(false);

    const fontSize = colCount > 8 ? 7.5 : 8.5;
    const rowHeight = 19;

    const drawRow = (row: string[], isHeader: boolean, isAlt: boolean) => {
      if (isHeader) {
        page.drawRectangle({
          x: marginX,
          y: y - rowHeight,
          width: usableWidth,
          height: rowHeight,
          color: rgb(0.06, 0.28, 0.22),
        });
      } else if (isAlt) {
        page.drawRectangle({
          x: marginX,
          y: y - rowHeight,
          width: usableWidth,
          height: rowHeight,
          color: rgb(0.96, 0.97, 0.98),
        });
      }

      let curX = marginX;
      for (let c = 0; c < colCount; c++) {
        const cw = colWidths[c];
        page.drawRectangle({
          x: curX,
          y: y - rowHeight,
          width: cw,
          height: rowHeight,
          borderColor: rgb(0.84, 0.87, 0.9),
          borderWidth: 0.5,
        });

        let text = row[c] ?? '';
        const font = isHeader ? fontBold : fontRegular;
        const maxTextW = cw - 8;
        while (text.length > 1 && font.widthOfTextAtSize(text, fontSize) > maxTextW) {
          text = text.slice(0, -2) + '…';
        }
        if (text === '…') text = '';
        text = sanitizeWinAnsi(text);

        page.drawText(text, {
          x: curX + 4,
          y: y - rowHeight + 6,
          size: fontSize,
          font,
          color: isHeader ? rgb(1, 1, 1) : rgb(0.12, 0.15, 0.22),
        });

        curX += cw;
      }
      y -= rowHeight;
    };

    const headerRow = cleanRows[0] ?? [];
    drawRow(headerRow, true, false);

    for (let r = 1; r < cleanRows.length; r++) {
      if (y - rowHeight < marginBottom) {
        page = pdfDoc.addPage(pageSize);
        y = pageSize[1] - marginTop;
        drawSheetHeader(true);
        drawRow(headerRow, true, false);
      }
      drawRow(cleanRows[r], false, r % 2 === 1);
    }
  }

  if (pdfDoc.getPageCount() === 0) {
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawText('Empty workbook', { x: 50, y: 760, size: 14, font: fontBold });
  }

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const label = `${file.name}  -  Page ${idx + 1} / ${pages.length}`;
    p.drawText(sanitizeWinAnsi(label), {
      x: 36,
      y: 20,
      size: 8,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const outName = `${baseFileName(file.name)}.pdf`;

  return {
    files: [makeOutputFile(outName, blob, 'application/pdf')],
    summary: `Converted ${workbook.SheetNames.length} worksheet${workbook.SheetNames.length > 1 ? 's' : ''} (${totalRows} rows) to a ${pages.length}-page PDF.`,
    tablePreview: previewTable,
  };
}

export async function pdfToExcel(file: File): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const pdfDoc = await loadPdfDocument(buffer);
  const workbook = XLSX.utils.book_new();
  let previewTable: string[][] = [];
  let totalRowsExtracted = 0;

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const { items } = await extractPdfPageText(pdfDoc, p);
    if (items.length === 0) continue;

    // 1. Cluster items into rows by Y coordinate
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const rowClusters: Array<{ y: number; cells: typeof items }> = [];

    for (const item of sorted) {
      const existing = rowClusters.find((r) => Math.abs(r.y - item.y) <= 5);
      if (existing) {
        existing.cells.push(item);
      } else {
        rowClusters.push({ y: item.y, cells: [item] });
      }
    }

    // 2. Discover column X anchors across rows
    const xCenters: number[] = [];
    for (const row of rowClusters) {
      row.cells.sort((a, b) => a.x - b.x);
      for (const cell of row.cells) {
        const match = xCenters.find((xc) => Math.abs(xc - cell.x) <= 22);
        if (match === undefined) {
          xCenters.push(cell.x);
        }
      }
    }
    xCenters.sort((a, b) => a - b);

    // Merge anchors closer than 18pt
    const mergedCols: number[] = [];
    for (const xc of xCenters) {
      const prev = mergedCols[mergedCols.length - 1];
      if (prev !== undefined && xc - prev < 18) continue;
      mergedCols.push(xc);
    }

    const matrix: string[][] = rowClusters.map((row) => {
      const rowArr = new Array(Math.max(1, mergedCols.length)).fill('');
      for (const cell of row.cells) {
        let bestIdx = 0;
        let bestDist = Infinity;
        mergedCols.forEach((colX, idx) => {
          const dist = Math.abs(cell.x - colX);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        rowArr[bestIdx] = rowArr[bestIdx]
          ? `${rowArr[bestIdx]} ${cell.str}`.trim()
          : cell.str.trim();
      }
      return rowArr;
    });

    // Trim completely empty trailing columns
    const sheet = XLSX.utils.aoa_to_sheet(matrix);
    XLSX.utils.book_append_sheet(workbook, sheet, `Page ${p}`);
    totalRowsExtracted += matrix.length;
    if (previewTable.length === 0) {
      previewTable = matrix.slice(0, 14);
    }
  }

  if (workbook.SheetNames.length === 0) {
    const emptySheet = XLSX.utils.aoa_to_sheet([
      ['No extractable text/table cells found in this PDF'],
    ]);
    XLSX.utils.book_append_sheet(workbook, emptySheet, 'Sheet1');
  }

  const xlsxBuffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([xlsxBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const outName = `${baseFileName(file.name)}.xlsx`;

  return {
    files: [
      makeOutputFile(
        outName,
        blob,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      ),
    ],
    summary: `Extracted ${totalRowsExtracted} structured rows across ${workbook.SheetNames.length} Excel worksheet${workbook.SheetNames.length > 1 ? 's' : ''}.`,
    tablePreview: previewTable,
  };
}

export async function pptToPdf(file: File): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('No slides found inside this PowerPoint (.pptx) archive.');
  }

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const slideW = 960;
  const slideH = 540;
  const parser = new DOMParser();

  for (let sIdx = 0; sIdx < slidePaths.length; sIdx++) {
    const xmlStr = await zip.files[slidePaths[sIdx]].async('string');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const shapes = Array.from(xmlDoc.getElementsByTagNameNS('*', 'sp'));

    let slideTitle = '';
    const bodyLines: string[] = [];

    for (const sp of shapes) {
      const phEl = sp.getElementsByTagNameNS('*', 'ph')[0];
      const phType = phEl?.getAttribute('type') ?? '';
      const isTitle = phType === 'title' || phType === 'ctrTitle';

      const paragraphs = Array.from(sp.getElementsByTagNameNS('*', 'p'));
      for (const pEl of paragraphs) {
        const textRuns = Array.from(pEl.getElementsByTagNameNS('*', 't'));
        const line = textRuns.map((t) => t.textContent ?? '').join('').trim();
        if (!line) continue;
        if (isTitle && !slideTitle) {
          slideTitle = line;
        } else {
          bodyLines.push(line);
        }
      }
    }

    // Fallback for slides with text inside tables or graphic frames
    if (!slideTitle && bodyLines.length === 0) {
      const allParas = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));
      for (const pEl of allParas) {
        const line = Array.from(pEl.getElementsByTagNameNS('*', 't'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim();
        if (line) bodyLines.push(line);
      }
    }

    // Fallback if presentation didn't tag placeholder types
    if (!slideTitle && bodyLines.length > 0) {
      slideTitle = bodyLines.shift() ?? `Slide ${sIdx + 1}`;
    }

    const page = pdfDoc.addPage([slideW, slideH]);

    // Clean editorial slide surface
    page.drawRectangle({
      x: 0,
      y: 0,
      width: slideW,
      height: slideH,
      color: rgb(0.99, 0.99, 1),
    });

    // Subtle top accent rule
    page.drawRectangle({
      x: 0,
      y: slideH - 8,
      width: slideW,
      height: 8,
      color: rgb(0.86, 0.15, 0.15),
    });

    // Slide header divider
    page.drawLine({
      start: { x: 56, y: slideH - 115 },
      end: { x: slideW - 56, y: slideH - 115 },
      thickness: 1,
      color: rgb(0.88, 0.9, 0.93),
    });

    // Slide title
    const titleLines = wrapTextLines(
      slideTitle || `Slide ${sIdx + 1}`,
      slideW - 112,
      fontBold,
      26
    );
    let y = slideH - 68;
    for (const tLine of titleLines.slice(0, 2)) {
      page.drawText(tLine, {
        x: 56,
        y,
        size: 26,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 32;
    }

    // Slide body points
    y = slideH - 152;
    for (const item of bodyLines) {
      if (y < 54) break;
      const wrapped = wrapTextLines(item, slideW - 140, fontRegular, 16);
      for (let i = 0; i < wrapped.length; i++) {
        if (y < 54) break;
        if (i === 0) {
          page.drawCircle({
            x: 64,
            y: y + 5,
            size: 3,
            color: rgb(0.86, 0.15, 0.15),
          });
        }
        page.drawText(wrapped[i], {
          x: 78,
          y,
          size: 16,
          font: fontRegular,
          color: rgb(0.18, 0.23, 0.31),
        });
        y -= 24;
      }
      y -= 8;
    }

    // Slide footer
    page.drawText(sanitizeWinAnsi(`${file.name}`), {
      x: 56,
      y: 26,
      size: 10,
      font: fontRegular,
      color: rgb(0.55, 0.6, 0.68),
    });
    const slideNum = `${sIdx + 1} / ${slidePaths.length}`;
    page.drawText(slideNum, {
      x: slideW - 56 - fontRegular.widthOfTextAtSize(slideNum, 10),
      y: 26,
      size: 10,
      font: fontBold,
      color: rgb(0.35, 0.4, 0.48),
    });
  }

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const outName = `${baseFileName(file.name)}.pdf`;

  return {
    files: [makeOutputFile(outName, blob, 'application/pdf')],
    summary: `Converted ${slidePaths.length} PowerPoint slide${slidePaths.length > 1 ? 's' : ''} into widescreen PDF "${outName}".`,
  };
}

export async function pdfToPpt(file: File): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const pdfDoc = await loadPdfDocument(buffer);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const { dataUrl, width, height } = await renderPdfPageToDataUrl(
      pdfDoc,
      p,
      1.8,
      'image/png'
    );
    const { items } = await extractPdfPageText(pdfDoc, p);
    const notesText = items.map((i) => i.str).join(' ').trim();

    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };

    // Fit PDF page neatly inside 10" x 5.625" widescreen slide
    const slideW = 10;
    const slideH = 5.625;
    const aspect = width / height;
    let drawW = slideW;
    let drawH = drawW / aspect;
    if (drawH > slideH) {
      drawH = slideH;
      drawW = drawH * aspect;
    }
    const x = (slideW - drawW) / 2;
    const y = (slideH - drawH) / 2;

    slide.addImage({
      data: dataUrl,
      x,
      y,
      w: drawW,
      h: drawH,
    });

    if (notesText) {
      slide.addNotes(notesText);
    }
  }

  const output = await pptx.write({ outputType: 'blob' });
  const blob =
    output instanceof Blob
      ? output
      : new Blob([output as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        });

  const outName = `${baseFileName(file.name)}.pptx`;
  return {
    files: [
      makeOutputFile(
        outName,
        blob,
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      ),
    ],
    summary: `Converted ${pdfDoc.numPages} PDF page${pdfDoc.numPages > 1 ? 's' : ''} into PowerPoint deck "${outName}".`,
  };
}

export async function convertImagesFormat(
  files: File[],
  target: 'png' | 'jpeg',
  options: { quality?: number; backgroundColor?: string } = {}
): Promise<ConversionResult> {
  const mime = target === 'png' ? 'image/png' : 'image/jpeg';
  const ext = target === 'png' ? 'png' : 'jpg';
  const quality = options.quality ?? 0.92;
  const bg = options.backgroundColor ?? '#FFFFFF';

  const outputs: OutputFile[] = [];

  for (const file of files) {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Unable to decode image "${file.name}"`));
        el.src = imgUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      if (target === 'jpeg') {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
          mime,
          quality
        );
      });
      const previewUrl = URL.createObjectURL(blob);
      outputs.push(
        makeOutputFile(`${baseFileName(file.name)}.${ext}`, blob, mime, previewUrl)
      );
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  return {
    files: outputs,
    summary: `Converted ${outputs.length} image${outputs.length > 1 ? 's' : ''} to ${ext.toUpperCase()}.`,
  };
}

export async function pdfToImages(
  file: File,
  options: { format?: 'png' | 'jpeg'; scale?: number; quality?: number } = {}
): Promise<ConversionResult> {
  const buffer = await file.arrayBuffer();
  const pdfDoc = await loadPdfDocument(buffer);
  const format = options.format ?? 'png';
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  const scale = options.scale ?? 2;
  const quality = options.quality ?? 0.92;
  const base = baseFileName(file.name);

  const outputs: OutputFile[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const { blob, dataUrl } = await renderPdfPageToDataUrl(
      pdfDoc,
      p,
      scale,
      mime,
      quality
    );
    outputs.push(
      makeOutputFile(`${base}-page-${p}.${ext}`, blob, mime, dataUrl)
    );
  }

  return {
    files: outputs,
    summary: `Rendered ${outputs.length} page${outputs.length > 1 ? 's' : ''} at ${scale}x resolution as ${ext.toUpperCase()}.`,
  };
}

export async function imagesToPdf(
  files: File[],
  options: {
    pageSize?: 'fit' | 'a4' | 'letter';
    margin?: number;
  } = {}
): Promise<ConversionResult> {
  const pdfDoc = await PDFDocument.create();
  const margin = options.margin ?? 24;
  const sizeMode = options.pageSize ?? 'a4';

  for (const file of files) {
    // Normalize every image (including WebP/PNG/JPG) via Canvas to PNG or JPEG bytes
    const imgUrl = URL.createObjectURL(file);
    let embedded;
    try {
      const isJpeg = /jpe?g$/i.test(file.name) || file.type === 'image/jpeg';
      if (isJpeg) {
        const bytes = await file.arrayBuffer();
        embedded = await pdfDoc.embedJpg(bytes);
      } else if (/png$/i.test(file.name) || file.type === 'image/png') {
        const bytes = await file.arrayBuffer();
        embedded = await pdfDoc.embedPng(bytes);
      } else {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Unable to read "${file.name}"`));
          el.src = imgUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        const pngBlob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG error'))), 'image/png')
        );
        embedded = await pdfDoc.embedPng(await pngBlob.arrayBuffer());
      }
    } finally {
      URL.revokeObjectURL(imgUrl);
    }

    const { width: imgW, height: imgH } = embedded;
    if (sizeMode === 'fit') {
      const page = pdfDoc.addPage([imgW + margin * 2, imgH + margin * 2]);
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: imgW,
        height: imgH,
      });
    } else {
      const baseDims: [number, number] =
        sizeMode === 'letter' ? [612, 792] : [595.28, 841.89];
      const landscape = imgW > imgH;
      const pageDims: [number, number] = landscape
        ? [baseDims[1], baseDims[0]]
        : baseDims;
      const page = pdfDoc.addPage(pageDims);
      const availW = pageDims[0] - margin * 2;
      const availH = pageDims[1] - margin * 2;
      const ratio = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * ratio;
      const drawH = imgH * ratio;
      page.drawImage(embedded, {
        x: (pageDims[0] - drawW) / 2,
        y: (pageDims[1] - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const outName =
    files.length === 1
      ? `${baseFileName(files[0].name)}.pdf`
      : 'combined-images.pdf';

  return {
    files: [makeOutputFile(outName, blob, 'application/pdf')],
    summary: `Combined ${files.length} image${files.length > 1 ? 's' : ''} into a ${pdfDoc.getPageCount()}-page PDF.`,
  };
}

export async function bundleOutputsAsZip(
  files: OutputFile[],
  zipName = 'foliopress-converted.zip'
): Promise<void> {
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
