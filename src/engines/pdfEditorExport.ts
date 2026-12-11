import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  OrganizePageItem,
  PageNumberSettings,
  PdfAnnotation,
  WatermarkSettings,
} from '../types/tools';
import { sanitizeWinAnsi } from './pdfSetup';

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

export async function exportEditedPdf(
  sourceBuffer: ArrayBuffer,
  annotations: PdfAnnotation[],
  pageRotations: Record<number, number>,
  deletedPages: Set<number>,
  watermark: WatermarkSettings,
  pageNumbers: PageNumberSettings,
  blankPagesCount = 0
): Promise<Blob> {
  const srcDoc = await PDFDocument.load(sourceBuffer.slice(0));
  const outDoc = await PDFDocument.create();

  const totalSourcePages = srcDoc.getPageCount();
  const keptSourceIndices: number[] = [];
  for (let i = 0; i < totalSourcePages; i++) {
    if (!deletedPages.has(i)) {
      keptSourceIndices.push(i);
    }
  }

  const copiedPages = await outDoc.copyPages(srcDoc, keptSourceIndices);

  // Map original pageIndex -> new output page index
  const pageIndexMap = new Map<number, number>();
  copiedPages.forEach((p, outIdx) => {
    const origIdx = keptSourceIndices[outIdx];
    const extraRot = pageRotations[origIdx] ?? 0;
    if (extraRot !== 0) {
      const currentRot = p.getRotation().angle;
      p.setRotation(degrees((currentRot + extraRot) % 360));
    }
    outDoc.addPage(p);
    pageIndexMap.set(origIdx, outIdx);
  });

  // Append any user-added blank pages
  for (let b = 0; b < blankPagesCount; b++) {
    const origIdx = totalSourcePages + b;
    if (!deletedPages.has(origIdx)) {
      const p = outDoc.addPage([595.28, 841.89]);
      pageIndexMap.set(origIdx, outDoc.getPageCount() - 1);
      if (pageRotations[origIdx]) {
        p.setRotation(degrees(pageRotations[origIdx] % 360));
      }
    }
  }

  if (outDoc.getPageCount() === 0) {
    outDoc.addPage([595.28, 841.89]);
  }

  const fonts = {
    Helvetica: await outDoc.embedFont(StandardFonts.Helvetica),
    HelveticaBold: await outDoc.embedFont(StandardFonts.HelveticaBold),
    HelveticaOblique: await outDoc.embedFont(StandardFonts.HelveticaOblique),
    HelveticaBoldOblique: await outDoc.embedFont(StandardFonts.HelveticaBoldOblique),
    Times: await outDoc.embedFont(StandardFonts.TimesRoman),
    TimesBold: await outDoc.embedFont(StandardFonts.TimesRomanBold),
    TimesOblique: await outDoc.embedFont(StandardFonts.TimesRomanItalic),
    TimesBoldOblique: await outDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
    Courier: await outDoc.embedFont(StandardFonts.Courier),
    CourierBold: await outDoc.embedFont(StandardFonts.CourierBold),
    CourierOblique: await outDoc.embedFont(StandardFonts.CourierOblique),
    CourierBoldOblique: await outDoc.embedFont(StandardFonts.CourierBoldOblique),
  };

  const pages = outDoc.getPages();

  // Helper: map visual top-down normalized (vx, vy) on a potentially rotated page into raw unrotated PDF points
  const mapPoint = (
    page: ReturnType<typeof outDoc.getPages>[number],
    vx: number,
    vy: number
  ) => {
    const { width: pw, height: ph } = page.getSize();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    if (rot === 90) {
      return { x: vy * pw, y: vx * ph, rot };
    }
    if (rot === 180) {
      return { x: (1 - vx) * pw, y: vy * ph, rot };
    }
    if (rot === 270) {
      return { x: (1 - vy) * pw, y: (1 - vx) * ph, rot };
    }
    return { x: vx * pw, y: (1 - vy) * ph, rot: 0 };
  };

  // Draw annotations mapped to their surviving output pages
  for (const ann of annotations) {
    const outIdx = pageIndexMap.get(ann.pageIndex);
    if (outIdx === undefined) continue;
    const page = pages[outIdx];
    const { width: pw, height: ph } = page.getSize();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const visW = rot === 90 || rot === 270 ? ph : pw;
    const visH = rot === 90 || rot === 270 ? pw : ph;

    if (ann.kind === 'text') {
      const key = `${ann.fontFamily}${ann.bold ? 'Bold' : ''}${
        ann.italic ? 'Oblique' : ''
      }` as keyof typeof fonts;
      const font = fonts[key] ?? fonts.Helvetica;
      const lines = sanitizeWinAnsi(ann.text).split('\n');
      const lineGapRatio = (ann.fontSize * 1.25) / visH;
      const baselineOffsetRatio = (ann.fontSize * 0.85) / visH;

      lines.forEach((line, i) => {
        if (!line) return;
        const pt = mapPoint(
          page,
          ann.xRatio,
          ann.yRatio + baselineOffsetRatio + i * lineGapRatio
        );
        page.drawText(line, {
          x: pt.x,
          y: pt.y,
          size: ann.fontSize,
          font,
          color: hexToRgb(ann.color),
          rotate: rot ? degrees(rot) : undefined,
        });
      });
    } else if (ann.kind === 'draw' || ann.kind === 'highlight') {
      if (ann.points.length < 2) continue;
      const color = hexToRgb(ann.color);
      for (let i = 1; i < ann.points.length; i++) {
        const p1 = mapPoint(page, ann.points[i - 1].xRatio, ann.points[i - 1].yRatio);
        const p2 = mapPoint(page, ann.points[i].xRatio, ann.points[i].yRatio);
        page.drawLine({
          start: { x: p1.x, y: p1.y },
          end: { x: p2.x, y: p2.y },
          thickness: ann.strokeWidth,
          color,
          opacity: ann.opacity,
        });
      }
    } else if (ann.kind === 'rect' || ann.kind === 'redact') {
      const pTopLeft = mapPoint(page, ann.xRatio, ann.yRatio);
      const pBotRight = mapPoint(
        page,
        ann.xRatio + ann.widthRatio,
        ann.yRatio + ann.heightRatio
      );
      const minX = Math.min(pTopLeft.x, pBotRight.x);
      const minY = Math.min(pTopLeft.y, pBotRight.y);
      const boxW = Math.abs(pBotRight.x - pTopLeft.x);
      const boxH = Math.abs(pBotRight.y - pTopLeft.y);
      page.drawRectangle({
        x: minX,
        y: minY,
        width: boxW,
        height: boxH,
        color:
          ann.kind === 'redact'
            ? rgb(0.04, 0.04, 0.05)
            : ann.fillColor !== 'transparent'
              ? hexToRgb(ann.fillColor)
              : undefined,
        borderColor:
          ann.kind === 'redact' ? undefined : hexToRgb(ann.strokeColor),
        borderWidth: ann.kind === 'redact' ? 0 : ann.strokeWidth,
      });
    } else if (ann.kind === 'ellipse') {
      const pCenter = mapPoint(
        page,
        ann.xRatio + ann.widthRatio / 2,
        ann.yRatio + ann.heightRatio / 2
      );
      const pEdge = mapPoint(
        page,
        ann.xRatio + ann.widthRatio,
        ann.yRatio + ann.heightRatio
      );
      page.drawEllipse({
        x: pCenter.x,
        y: pCenter.y,
        xScale: Math.abs(pEdge.x - pCenter.x),
        yScale: Math.abs(pEdge.y - pCenter.y),
        borderColor: hexToRgb(ann.strokeColor),
        borderWidth: ann.strokeWidth,
        color:
          ann.fillColor !== 'transparent' ? hexToRgb(ann.fillColor) : undefined,
      });
    } else if (ann.kind === 'image' || ann.kind === 'signature') {
      try {
        const res = await fetch(ann.dataUrl);
        const bytes = await res.arrayBuffer();
        const isPng = ann.dataUrl.startsWith('data:image/png');
        const img = isPng
          ? await outDoc.embedPng(bytes)
          : await outDoc.embedJpg(bytes);
        const iw = ann.widthRatio * visW;
        const ih = ann.heightRatio * visH;
        const pt = mapPoint(page, ann.xRatio, ann.yRatio + ann.heightRatio);
        page.drawImage(img, {
          x: pt.x,
          y: pt.y,
          width: iw,
          height: ih,
          rotate: rot ? degrees(rot) : undefined,
        });
      } catch {
        // Ignore corrupted image data URLs cleanly
      }
    }
  }

  // Apply watermark across all output pages
  if (watermark.enabled && watermark.text.trim()) {
    const wmText = sanitizeWinAnsi(watermark.text.trim());
    const wmColor = hexToRgb(watermark.color);
    pages.forEach((page) => {
      const { width: pw, height: ph } = page.getSize();
      const textW = fonts.HelveticaBold.widthOfTextAtSize(wmText, watermark.fontSize);
      const rad = (watermark.rotation * Math.PI) / 180;
      const cx = pw / 2 - (textW / 2) * Math.cos(rad);
      const cy = ph / 2 - (textW / 2) * Math.sin(rad);
      page.drawText(wmText, {
        x: cx,
        y: cy,
        size: watermark.fontSize,
        font: fonts.HelveticaBold,
        color: wmColor,
        opacity: watermark.opacity,
        rotate: degrees(watermark.rotation),
      });
    });
  }

  // Apply page numbers across all output pages
  if (pageNumbers.enabled) {
    pages.forEach((page, idx) => {
      const { width: pw, height: ph } = page.getSize();
      const label = sanitizeWinAnsi(
        `${pageNumbers.prefix}${pageNumbers.startFrom + idx}`
      );
      const size = 10;
      const w = fonts.Helvetica.widthOfTextAtSize(label, size);
      let x = (pw - w) / 2;
      let y = 24;
      if (pageNumbers.position === 'bottom-right') {
        x = pw - w - 36;
        y = 24;
      } else if (pageNumbers.position === 'top-right') {
        x = pw - w - 36;
        y = ph - 30;
      }
      page.drawText(label, {
        x,
        y,
        size,
        font: fonts.Helvetica,
        color: rgb(0.35, 0.4, 0.48),
      });
    });
  }

  const saved = await outDoc.save();
  return new Blob([saved as BlobPart], { type: 'application/pdf' });
}

export async function exportOrganizedPdf(
  sourceBuffers: ArrayBuffer[],
  items: OrganizePageItem[]
): Promise<Blob> {
  const loadedDocs = await Promise.all(
    sourceBuffers.map((buf) => PDFDocument.load(buf.slice(0)))
  );
  const outDoc = await PDFDocument.create();

  for (const item of items) {
    const src = loadedDocs[item.sourceFileIndex];
    if (!src) continue;
    const [copied] = await outDoc.copyPages(src, [item.sourcePageIndex]);
    if (item.rotation !== 0) {
      const cur = copied.getRotation().angle;
      copied.setRotation(degrees((cur + item.rotation) % 360));
    }
    outDoc.addPage(copied);
  }

  const saved = await outDoc.save();
  return new Blob([saved as BlobPart], { type: 'application/pdf' });
}
