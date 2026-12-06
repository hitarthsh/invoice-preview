# Security, API & Data Persistence Audit

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  
**Scope:** `app/api/invoice/pdf/route.ts`, `lib/invoice/store.ts`, `lib/invoice/validation.ts`.

---

## 1. Findings

### `SEC-01` — Unbounded Payload & Missing Schema Validation on `POST /api/invoice/pdf`
- **Classification:** Confirmed bug / Missing functionality
- **Severity:** High
- **Affected File:** `app/api/invoice/pdf/route.ts`
- **Location:** `export async function POST(req: Request)` (lines 18–39)
- **Problem Description:** `POST /api/invoice/pdf` only checks `if (!body?.seller || !body?.client || !body?.meta || !Array.isArray(body?.items))`. It does not validate `seller.bank` presence, `items.length` upper bound, string lengths, or run `validateInvoice(body)`. A malformed payload (e.g. `seller.bank === undefined` or `items.length === 50000`) can throw an unhandled error or cause high CPU/memory consumption.
- **Evidence:** `buildInvoicePdf` accesses `data.seller.bank.upi` and loops over `calc.items` without a route-level item cap.
- **Recommended Solution:** Enforce a sane item cap (e.g. `<= 500` items), validate required nested objects (`seller.bank`, valid `issueDate`), and return `400` with structured validation errors on invalid payloads.
- **Regression Risk:** Low — valid CMS payloads pass all checks.
- **Verification Method:** Send `POST /api/invoice/pdf` with missing `seller.bank` and with `501` items; verify `400` JSON error instead of `500` or hang.

### `SEC-02` — Unsanitized `Content-Disposition` Filename Header
- **Classification:** Potential risk
- **Severity:** Medium
- **Affected File:** `app/api/invoice/pdf/route.ts`
- **Location:** `POST` handler (`const filename = ...`)
- **Problem Description:** `body.meta.series` and `body.meta.fy` are interpolated directly into `Content-Disposition: attachment; filename="${filename}"` without stripping quotes, newlines, or path characters.
- **Evidence:** `const filename = \`${body.meta.series}-${body.meta.fy}-${String(body.meta.seq).padStart(4, "0")}.pdf\`;`
- **Recommended Solution:** Sanitize `filename` using `.replace(/[^a-zA-Z0-9._-]/g, "_")`.
- **Regression Risk:** None.
- **Verification Method:** Send `series: 'CC"\r\nX-Test: 1'` and confirm header contains only safe characters.

### `SEC-03` — Multi-User Authentication & Server-Side Persistence Scope
- **Classification:** Potential risk (Architectural note)
- **Severity:** Medium (if deployed publicly for multiple users)
- **Affected Files:** `app/cms/page.tsx`, `app/api/invoice/pdf/route.ts`, `lib/invoice/store.ts`
- **Problem Description:** The application currently has no authentication and stores all invoices/clients/bank details in browser `localStorage`. This is appropriate for a single-user local tool, but not for a multi-tenant SaaS deployment.
- **Recommended Solution:** Document as a local-first single-user tool; if multi-user deployment is planned, add auth + database storage before exposing externally.

### `DATA-01` — No JSON Backup / Export / Restore & Schema Versioning
- **Classification:** Missing functionality
- **Severity:** Medium
- **Affected File:** `lib/invoice/store.ts`
- **Location:** `INVOICES_KEY`, `CLIENTS_KEY`, `COMPANY_KEY` helpers
- **Problem Description:** Clearing browser site data permanently deletes all saved invoices, clients, and company defaults. There is no JSON backup export/import or schema version migration key.
- **Recommended Solution:** Add **Export Backup (.json)** and **Import Backup (.json)** buttons in the CMS Dashboard, and tag stored payloads with `schemaVersion: 1`.
- **Regression Risk:** Low.
- **Verification Method:** Export JSON backup, clear `localStorage`, import JSON backup, and verify all invoices & clients restore identically.

### `DATA-02` — Deleting Last Invoice Re-Seeds Sample Invoice on Reload
- **Classification:** Confirmed bug
- **Severity:** Low
- **Affected File:** `lib/invoice/store.ts`
- **Location:** `loadInvoices()` (`if (list.length === 0)`)
- **Problem Description:** `loadInvoices()` cannot distinguish between "first visit (key not yet created)" and "user deleted all invoices (`[]`)". If a user deletes all invoices, reloading `/cms` re-creates `sample-cc-2026-27-0042`.
- **Evidence:** `const list = safeRead<InvoiceData[]>(INVOICES_KEY, []); if (list.length === 0) { ... }`
- **Recommended Solution:** Check `localStorage.getItem(INVOICES_KEY) === null` for first-run seeding, rather than `list.length === 0`.
- **Regression Risk:** None.
- **Verification Method:** Delete all invoices in Dashboard, reload `/cms`, and confirm invoice list remains empty.
