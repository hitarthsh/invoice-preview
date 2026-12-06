# Architecture Recommendations

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  

---

## 1. Strengths to Preserve
- Clean separation of domain types (`lib/invoice/types.ts`), decimal-safe financial math (`lib/invoice/calc.ts`), validation (`lib/invoice/validation.ts`), and persistence (`lib/invoice/store.ts`).
- Single source of truth for calculations shared by both React live preview (`CreativityCoderInvoiceSimple.tsx`) and server-side PDFKit (`lib/pdf/invoice-pdf.ts`).
- Preserved V1 & V2 routes (`/`, `/v1`, `/v2`, `/cms`) with zero breaking changes.

---

## 2. Recommended Architectural Improvements

### `ARCH-01` — Split `InvoiceCms.tsx` into Focused Subcomponents
- **Classification:** Recommended improvement
- **Severity:** Low
- **Affected File:** `components/InvoiceCms.tsx`
- **Recommended Solution:** Extract `components/cms/InvoiceDashboard.tsx`, `components/cms/InvoiceEditorTabs.tsx`, and `components/cms/BackupControls.tsx` to keep each file under ~250 lines.

### `ARCH-02` — Centralize `POST /api/invoice/pdf` Validation via `validateInvoice`
- **Classification:** Recommended improvement
- **Severity:** High
- **Affected File:** `app/api/invoice/pdf/route.ts`
- **Recommended Solution:** Reuse `validateInvoice(body)` and enforce a max item limit (`500`) + filename sanitization on the server before calling `renderInvoicePdfBuffer`.

### `ARCH-03` — Optional "Exact PDF Preview" Modal in CMS
- **Classification:** Recommended improvement
- **Severity:** Low
- **Affected File:** `components/InvoiceCms.tsx`
- **Recommended Solution:** Add a "Preview Exact PDF" button that posts to `/api/invoice/pdf` and opens the resulting blob URL in an embedded `<iframe />` for pixel-exact PDFKit verification alongside the live HTML A4 preview.

### `ARCH-04` — Keep Unchanged
- `lib/invoice/calc.ts` integer-paise calculation engine.
- `components/CreativityCoderInvoiceV2.tsx` & `lib/pdf/invoice-pdf-v2.ts` (V2 template).
- `components/RouteNav.tsx` & `app/layout.tsx` route navigation.
- Visual branding (`#FF6B00` ember bar, `cc-logo-print.png`, typography, A4 proportions).
