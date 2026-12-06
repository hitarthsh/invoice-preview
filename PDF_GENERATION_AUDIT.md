# PDF Generation & A4 Pagination Audit

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  
**Scope:** `lib/pdf/invoice-pdf.ts` and `components/CreativityCoderInvoiceSimple.tsx`.

---

## 1. Empirical PDF Probe Results (`POST /api/invoice/pdf`)

| Item Count | Pages Generated | Output Size | Generation Time | Blank Trailing Pages |
| :--- | :--- | :--- | :--- | :--- |
| 1 item (`Yash Vyas`, GST OFF) | 1 A4 page | 56,289 bytes | ~150 ms | 0 (Fixed) |
| 1 item (standard) | 1 A4 page | 56,512 bytes | 159 ms | 0 |
| 10 items | 2 A4 pages | 105,894 bytes | 128 ms | 0 |
| 25 items | 2 A4 pages | 106,681 bytes | 156 ms | 0 |
| 45 items (with discount, charges, notes, terms) | 4 A4 pages | 206,749 bytes | ~240 ms | 0 |
| 50 items | 4 A4 pages | 205,545 bytes | 254 ms | 0 |
| 100 items | 6 A4 pages | 305,747 bytes | 358 ms | 0 |

---

## 2. Findings

### `PDF-01` — Minor Boundary Variance Between HTML Preview & PDFKit PDF
- **Classification:** Potential risk
- **Severity:** Medium
- **Affected Files:** `components/CreativityCoderInvoiceSimple.tsx`, `lib/pdf/invoice-pdf.ts`
- **Location:** `recomputePages()` in `CreativityCoderInvoiceSimple.tsx` vs `nextPage()` loop in `lib/pdf/invoice-pdf.ts`
- **Problem Description:** The web preview measures HTML DOM heights rendered with `Outfit` / `JetBrains Mono` web fonts (`p-8` = `32px`), whereas PDFKit renders with standard `Helvetica` / `Courier` (`margin: 40pt`, `rowH + 18pt`). On borderline item counts (e.g., 10–12 items), a row may fit on Page 1 in one renderer and spill to Page 2 in the other.
- **Evidence:** Both renderers use independent measurement engines (DOM `getBoundingClientRect` vs PDFKit `heightOfString`).
- **Recommended Solution:** Keep both dynamic engines, and optionally align PDFKit's row padding/font metrics or add a "Preview Exact PDF" modal (`<iframe src={pdfBlobUrl} />`) in CMS for 100% WYSIWYG verification before download.
- **Regression Risk:** Low.
- **Verification Method:** Compare page counts across 1, 8, 10, 12, 25, 50-item invoices between `/cms` preview and downloaded PDF.

### `PDF-02` — Giant Single-Item Description Chunk Estimation in Web Preview
- **Classification:** Potential risk
- **Severity:** Low
- **Affected File:** `components/CreativityCoderInvoiceSimple.tsx`
- **Location:** `recomputePages()` (`else` branch for `rowH > freshTableBudget`)
- **Problem Description:** When a single description exceeds an entire printable A4 page, the web preview splits by word boundaries using `avgPxPerChar = rowH / desc.length`. Descriptions containing many explicit `\n` newlines or wide uppercase characters may estimate slightly fewer/more lines than actual wrapped height.
- **Evidence:** `const estChunkH = Math.max(44, chunk.length * avgPxPerChar + 24);`
- **Recommended Solution:** If `desc.includes("\n")`, measure line-by-line or apply a conservative `0.9` safety factor to `charBudget` when splitting multi-page descriptions.
- **Regression Risk:** Low.
- **Verification Method:** Test a 3,000-character description with `\n` line breaks in `/cms` preview and print-to-PDF.

### `PDF-03` — Multi-Page Notes Overflow Not Split in PDFKit
- **Classification:** Potential risk
- **Severity:** Low
- **Affected File:** `lib/pdf/invoice-pdf.ts`
- **Location:** `// ---------- Totals ----------` (`if (y + estTotalsH > maxY) nextPage(false);`)
- **Problem Description:** If `Notes` + `Payment Terms` alone exceeds the height of a single A4 page (`> 710pt`), `nextPage(false)` moves the block to a fresh page, after which rendering continues past `maxY` without splitting individual note bullet points across pages.
- **Evidence:** The `for (const line of noteLines)` loop in `lib/pdf/invoice-pdf.ts` does not check `ny > maxY`.
- **Recommended Solution:** Add `if (doc.y + 18 > maxY) nextPage(false);` inside the `noteLines` loop in `lib/pdf/invoice-pdf.ts`.
- **Regression Risk:** Low.
- **Verification Method:** Generate a PDF with 35+ note bullet points and verify clean page breaks.

### `PDF-04` — Footer Bottom Margin Bug Fixed
- **Classification:** No change required (Verified fixed)
- **Severity:** Critical (Resolved)
- **Affected File:** `lib/pdf/invoice-pdf.ts`
- **Location:** `bufferedPageRange()` loop (`doc.page.margins.bottom = 0`)
- **Evidence:** Tested `yash-1page.pdf` (1 item, GST OFF) and `audit-1.pdf` — both produce **1 A4 page** with the footer tagline cleanly anchored at the bottom.
