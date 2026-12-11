import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import { ToolId } from '../types/tools';

export async function generateSampleFileForTool(toolId: ToolId): Promise<File[]> {
  if (toolId === 'word-to-pdf') {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              children: [new TextRun('Q4 Product Operations Brief')],
            }),
            new Paragraph({
              spacing: { after: 180 },
              children: [
                new TextRun(
                  'Prepared for the executive steering review. This document summarizes key milestones, regional throughput metrics, and upcoming studio priorities.'
                ),
              ],
            }),
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              children: [new TextRun('Key Deliverables')],
            }),
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun('Finalized client-side PDF rendering pipeline across desktop browsers.')],
            }),
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun('Reduced average document conversion turnaround below 1.2 seconds.')],
            }),
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun('Launched interactive signature, redaction, and watermark tools.')],
            }),
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 200, after: 100 },
              children: [new TextRun('Regional Summary')],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: ['Region', 'Documents Processed', 'Completion Rate'].map(
                    (h) =>
                      new TableCell({
                        children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
                      })
                  ),
                }),
                new TableRow({
                  children: ['North America', '14,820', '99.4%'].map(
                    (v) => new TableCell({ children: [new Paragraph(v)] })
                  ),
                }),
                new TableRow({
                  children: ['Europe', '11,340', '99.1%'].map(
                    (v) => new TableCell({ children: [new Paragraph(v)] })
                  ),
                }),
              ],
            }),
          ],
        },
      ],
    });
    const blob = await Packer.toBlob(doc);
    return [
      new File([blob], 'sample-operations-brief.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    ];
  }

  if (toolId === 'excel-to-pdf') {
    const wb = XLSX.utils.book_new();
    const sheetData = [
      ['SKU', 'Item Description', 'Category', 'Units Sold', 'Unit Price ($)', 'Revenue ($)'],
      ['FP-101', 'Archival Cotton Folio', 'Stationery', 420, 28.5, 11970],
      ['FP-102', 'Linen Hardbound Ledger', 'Binding', 315, 34.0, 10710],
      ['FP-103', 'Brass Drafting Ruler', 'Instruments', 580, 19.0, 11020],
      ['FP-104', 'Matte Pigment Ink Set', 'Supplies', 260, 42.0, 10920],
      ['FP-105', 'Precision Corner Punch', 'Tools', 195, 24.5, 4777.5],
      ['FP-106', 'Acid-Free Vellum Pack', 'Paper', 740, 14.0, 10360],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    XLSX.utils.book_append_sheet(wb, ws, 'Q4 Sales Ledger');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    return [
      new File([out], 'sample-q4-ledger.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    ];
  }

  if (toolId === 'ppt-to-pdf') {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';

    const s1 = pptx.addSlide();
    s1.addText('2026 Studio Architecture Review', {
      x: 0.7,
      y: 0.8,
      w: 8.6,
      h: 0.8,
      fontSize: 28,
      bold: true,
    });
    s1.addText(
      '• Zero-server browser document conversion\n• Real-time interactive PDF canvas annotation\n• Unified typography & vector export',
      { x: 0.7, y: 2.0, w: 8.6, h: 2.4, fontSize: 18 }
    );

    const s2 = pptx.addSlide();
    s2.addText('Performance & Privacy Benchmarks', {
      x: 0.7,
      y: 0.8,
      w: 8.6,
      h: 0.8,
      fontSize: 28,
      bold: true,
    });
    s2.addText(
      '• 100% client-side memory processing\n• Sub-second rasterization for multi-page decks\n• Direct export to PDF, Word, Excel, and PNG',
      { x: 0.7, y: 2.0, w: 8.6, h: 2.4, fontSize: 18 }
    );

    const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
    return [
      new File([blob], 'sample-studio-deck.pptx', {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
    ];
  }

  if (toolId === 'jpg-to-png' || toolId === 'png-to-jpg' || toolId === 'images-to-pdf') {
    const isJpgSource = toolId === 'jpg-to-png';
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 600;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = isJpgSource ? '#0F172A' : '#FFFFFF';
    ctx.fillRect(0, 0, 960, 600);

    // Editorial geometric composition
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(72, 72, 180, 180);

    ctx.fillStyle = '#2563EB';
    ctx.beginPath();
    ctx.arc(720, 300, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isJpgSource ? '#F8FAFC' : '#0F172A';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('FolioPress Graphic Sample', 72, 360);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = isJpgSource ? '#94A3B8' : '#475569';
    ctx.fillText('960 x 600 px studio reference raster', 72, 410);

    const mime = isJpgSource ? 'image/jpeg' : 'image/png';
    const ext = isJpgSource ? 'jpg' : 'png';
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), mime, 0.92)
    );
    return [new File([blob], `sample-graphic.${ext}`, { type: mime })];
  }

  // Default: rich 2-page PDF sample (works for edit-pdf, pdf-to-word, pdf-to-excel, pdf-to-ppt, pdf-to-image, merge, split, organize)
  const pdfDoc = await PDFDocument.create();
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const page1 = pdfDoc.addPage([595.28, 841.89]);
  page1.drawRectangle({ x: 0, y: 790, width: 595.28, height: 52, color: rgb(0.06, 0.09, 0.16) });
  page1.drawText('FolioPress Sample Statement', {
    x: 48,
    y: 808,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page1.drawText('Quarterly Expense & Deliverable Summary', {
    x: 48,
    y: 744,
    size: 18,
    font: bold,
    color: rgb(0.08, 0.12, 0.2),
  });
  page1.drawText(
    'This multi-page sample PDF contains structured headings, a tabular ledger, and clean margins for testing.',
    { x: 48, y: 718, size: 10.5, font: regular, color: rgb(0.32, 0.38, 0.46) }
  );

  const rows = [
    ['Department', 'Quarter', 'Allocation', 'Spent', 'Variance'],
    ['Product Design', 'Q4 2026', '$42,000', '$39,450', '+$2,550'],
    ['Engineering', 'Q4 2026', '$118,000', '$114,200', '+$3,800'],
    ['Operations', 'Q4 2026', '$31,500', '$30,900', '+$600'],
    ['Publishing', 'Q4 2026', '$24,000', '$22,150', '+$1,850'],
  ];

  const colX = [48, 175, 275, 375, 470];
  let rowY = 660;
  rows.forEach((r, idx) => {
    if (idx === 0) {
      page1.drawRectangle({ x: 44, y: rowY - 6, width: 506, height: 22, color: rgb(0.93, 0.95, 0.97) });
    }
    r.forEach((cell, cIdx) => {
      page1.drawText(cell, {
        x: colX[cIdx],
        y: rowY,
        size: 10,
        font: idx === 0 ? bold : regular,
        color: rgb(0.1, 0.13, 0.2),
      });
    });
    rowY -= 26;
  });

  const page2 = pdfDoc.addPage([595.28, 841.89]);
  page2.drawText('Page 2: Sign-off & Review Notes', {
    x: 48,
    y: 770,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.12, 0.2),
  });
  page2.drawText(
    'Use the FolioPress PDF Editor to add text annotations, highlight figures, redact sensitive items, or place a signature below.',
    { x: 48, y: 738, size: 11, font: regular, color: rgb(0.25, 0.3, 0.38), maxWidth: 495 }
  );
  page2.drawRectangle({
    x: 48,
    y: 590,
    width: 260,
    height: 90,
    borderColor: rgb(0.75, 0.79, 0.85),
    borderWidth: 1,
  });
  page2.drawText('Authorized Signature Box', {
    x: 58,
    y: 662,
    size: 9,
    font: regular,
    color: rgb(0.45, 0.5, 0.58),
  });

  const bytes = await pdfDoc.save();
  const sampleFile = new File([bytes as BlobPart], 'sample-statement.pdf', {
    type: 'application/pdf',
  });

  if (toolId === 'merge-pdf') {
    const secondFile = new File([bytes as BlobPart], 'sample-appendix.pdf', {
      type: 'application/pdf',
    });
    return [sampleFile, secondFile];
  }
  return [sampleFile];
}
