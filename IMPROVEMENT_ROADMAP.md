# Improvement Roadmap

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  

---

## Priority Matrix

| Priority | ID | Task | Affected File(s) | Effort | Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P0 (High)** | `SEC-01` / `SEC-02` | Harden `POST /api/invoice/pdf` with `validateInvoice()`, `seller.bank` check, `500`-item cap, and `Content-Disposition` filename sanitization | `app/api/invoice/pdf/route.ts` | ~30 min | Low |
| **P0 (High)** | `TEST-01` | Install `vitest` and add automated unit + PDF page-count + API route tests | `package.json`, `tests/` | ~2 hrs | Low |
| **P1 (Medium)** | `SCA-01` | Add `isDirty` tracking & `beforeunload` / view-switch unsaved-changes guard in CMS | `components/InvoiceCms.tsx` | ~30 min | Low |
| **P1 (Medium)** | `DATA-01` / `DATA-02` | Add JSON Backup Export/Import + fix `loadInvoices()` empty-list re-seed bug | `lib/invoice/store.ts`, `components/InvoiceCms.tsx` | ~1 hr | Low |
| **P1 (Medium)** | `FIN-01` | Expose per-item `taxRate` in CMS and handle mixed tax-rate labels in Totals | `components/InvoiceCms.tsx`, `CreativityCoderInvoiceSimple.tsx`, `lib/pdf/invoice-pdf.ts` | ~45 min | Low |
| **P2 (Low)** | `PDF-03` | Paginate individual `noteLines` in `lib/pdf/invoice-pdf.ts` if notes exceed 1 A4 page | `lib/pdf/invoice-pdf.ts` | ~20 min | Low |
| **P2 (Low)** | `PDF-02` | Refine multi-page description chunk safety factor (`0.9`) in `CreativityCoderInvoiceSimple.tsx` | `components/CreativityCoderInvoiceSimple.tsx` | ~15 min | Low |
| **P2 (Low)** | `SCA-02` | Split `InvoiceCms.tsx` into modular Dashboard & Editor tab components | `components/InvoiceCms.tsx`, `components/cms/*` | ~1.5 hrs | Low |

**Total Estimated Remediation Effort:** ~6 hours across P0–P2.
