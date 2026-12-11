# FolioPress — Document Conversion & PDF Studio

FolioPress is a browser-based document conversion and interactive PDF editing studio. All file parsing, conversion, annotation, and exporting run locally in your browser—no files are uploaded to an external server.

---

## Supported Tools

### Convert to PDF
- **Word to PDF** (`.docx`, `.txt`, `.html` -> `.pdf`): Preserves headings, paragraphs, bullet/numbered lists, and formatted tables with selectable A4 or US Letter sizing and optional footer page numbers.
- **Excel to PDF** (`.xlsx`, `.xls`, `.csv` -> `.pdf`): Renders multi-sheet workbooks into paginated tables with automatic or custom portrait/landscape orientation.
- **PowerPoint to PDF** (`.pptx` -> `.pdf`): Converts presentation slides into 16:9 widescreen PDF pages while preserving slide titles and bullet structure.
- **Images to PDF** (`.jpg`, `.jpeg`, `.png`, `.webp` -> `.pdf`): Combines one or more images into an ordered PDF with A4, US Letter, or fit-to-image sizing and adjustable margins.

### Convert from PDF
- **PDF to Word** (`.pdf` -> `.docx`): Extracts text hierarchy and page breaks into an editable Word document.
- **PDF to Excel** (`.pdf` -> `.xlsx`): Detects row and column alignment on PDF pages and exports structured multi-sheet Excel workbooks with an in-app table preview.
- **PDF to PowerPoint** (`.pdf` -> `.pptx`): Converts PDF pages into crisp 16:9 PowerPoint slides with extracted text saved in speaker notes.
- **PDF to JPG / PNG** (`.pdf` -> `.png` / `.jpg`): Exports every page at 1×, 2×, or 3× resolution individually or bundled as a `.zip` archive.

### Image Conversions
- **JPG to PNG** (`.jpg`, `.jpeg` -> `.png`): Lossless single or batch image conversion with instant ZIP download.
- **PNG to JPG** (`.png` -> `.jpg`): Single or batch conversion with adjustable JPEG quality (50%–100%) and background fill color for transparent PNGs.

### PDF Editor & Page Studio
- **Edit PDF**: Interactive visual PDF canvas editor supporting:
  - **Text**: Click anywhere on a page to add text, double-click to edit inline, drag to move, and customize font family (`Helvetica`, `Times Roman`, `Courier Mono`), font size, color, bold, and italic.
  - **Draw & Highlight**: Freehand ink pen and semi-transparent highlighter with adjustable stroke width and colors.
  - **Shapes & Redact**: Draw rectangles, circles/ellipses, or solid black redaction boxes; drag to move or use the bottom-right handle to resize.
  - **Image & Signature**: Stamp PNG/JPG images or create a signature (draw freehand or type in script) and resize/reposition it on any page.
  - **Watermark & Page Numbers**: Apply custom diagonal watermarks and page numbers across all pages with live canvas preview.
  - **Page Management**: Add blank pages, delete pages, zoom (`60%`–`175%`), undo/redo edits, and export the final PDF.
- **Merge PDF**: Combine multiple PDFs, reorder or rotate pages visually, and export a unified PDF.
- **Split PDF**: Select pages visually or enter page ranges (e.g., `1-2, 4`) to extract them into a new PDF.
- **Rotate & Organize PDF**: Reorder, rotate (`90°` clockwise), duplicate, or delete individual pages.

---

## How to Use FolioPress

1. **Choose a Tool or Use Quick Auto-Detect Drop**
   - Browse the tool grid on the home page, filter by category (`Convert to PDF`, `Convert from PDF`, `Image Tools`, `PDF Editor & Studio`), or search by format.
   - Alternatively, drag and drop any supported file onto **Quick Auto-Detect Drop** on the home screen to jump straight into the matching tool.

2. **Upload Your File (or Try a Sample)**
   - Drag and drop files into the dropzone or click **Select File**.
   - Want to test a tool right away? Click **Load Sample File** inside any workspace to generate a realistic sample document in memory.

3. **Configure Settings & Process**
   - Adjust optional output settings in the right panel (such as page size, orientation, DPI resolution, or JPEG quality).
   - Click **Convert** (or **Apply & Export PDF** in the editor/organizer).

4. **Preview & Download**
   - Review inline previews (rendered PDFs, extracted spreadsheet tables, text excerpts, or image thumbnails).
   - Click **Download** for individual files or **Download All (ZIP)** for multi-file batches.

---

## Running Locally (Development)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

To build for production:

```bash
npm run build
```
