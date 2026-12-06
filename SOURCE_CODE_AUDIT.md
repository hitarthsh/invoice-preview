# Source Code Audit

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  
**Scope:** Architecture, state management, code quality, performance, and CMS UI/UX across `lib/invoice/*`, `lib/pdf/invoice-pdf.ts`, `components/*`, and `app/api/invoice/pdf/route.ts`.

---

## 1. Existing Architecture & Data Flow

- **Framework:** Next.js `16.2.10` (App Router, Turbopack), React `19.2.4`, TypeScript `5`, Tailwind CSS `^4`.
- **Routes:**
  - `/` & `/v2` → `CreativityCoderInvoiceV2` + `/api/invoice/pdf-v2` (untouched V2 design).
  - `/v1` → `CreativityCoderInvoiceSimple` + `/api/invoice/pdf`.
  - `/cms` → `InvoiceCms` (Dashboard + 6-tab Editor + live `CreativityCoderInvoiceSimple` preview).
- **Data Flow:**
  - `lib/invoice/store.ts` manages `localStorage` (`cc_invoices_v2`, `cc_clients_v2`, `cc_company_v2`).
  - `InvoiceCms` holds active `InvoiceData` state, passes it to `CreativityCoderInvoiceSimple` for live A4 preview, and posts JSON to `POST /api/invoice/pdf` for PDFKit export.
  - Both `CreativityCoderInvoiceSimple` and `lib/pdf/invoice-pdf.ts` consume `calculateInvoice()` and `amountInWords()` from `lib/invoice/calc.ts`.

---

## 2. Findings

### `SCA-01` — Unsaved Changes Protection Missing in CMS Editor
- **Classification:** Missing functionality
- **Severity:** Medium
- **Affected File:** `components/InvoiceCms.tsx`
- **Location:** Header navigation & view switcher (`view === "editor"` -> `"dashboard"` / `handleNewInvoice`)
- **Problem Description:** Editing fields in the CMS updates React state (`data`) without auto-saving or warning the user before switching to `Dashboard`, clicking `+ New Invoice`, or closing/refreshing the browser tab.
- **Evidence:** `InvoiceCms.tsx` only persists to `localStorage` inside `handleSaveInvoice()` and `handleDuplicate()`, with no `isDirty` flag or `beforeunload` listener.
- **Recommended Solution:** Track `isDirty` state when `data` diverges from the saved record, prompt before discarding in-flight edits, and register a `beforeunload` warning when `isDirty` is true.
- **Regression Risk:** Low — isolated to `InvoiceCms.tsx`.
- **Verification Method:** Edit a field in `/cms`, attempt to click `Dashboard` or `+ New Invoice` without saving, and verify confirmation prompt appears.

### `SCA-02` — Monolithic `InvoiceCms.tsx` Component (~800+ lines)
- **Classification:** Unnecessary complexity
- **Severity:** Low
- **Affected File:** `components/InvoiceCms.tsx`
- **Location:** Entire file (`InvoiceCms` default export)
- **Problem Description:** Dashboard KPIs, search/filters, invoice table, 6 editor tabs, payment recording, and PDF download logic all live in one ~800-line component.
- **Evidence:** Single `InvoiceCms` function manages 18+ `useState` hooks and all JSX views.
- **Recommended Solution:** Extract `InvoiceDashboard.tsx` and per-tab form components (`InvoiceMetaTab.tsx`, `ClientTab.tsx`, `ItemsTab.tsx`, etc.) without changing behavior.
- **Regression Risk:** Low — pure structural refactor.
- **Verification Method:** `npx tsc --noEmit` + `npm run build` + manual smoke test of Dashboard and all 6 tabs.

### `SCA-03` — `ResizeObserver` & `recomputePages` Optimization
- **Classification:** No change required (Verified clean)
- **Severity:** Low
- **Affected File:** `components/CreativityCoderInvoiceSimple.tsx`
- **Location:** `useEffect` (`ResizeObserver` + `requestAnimationFrame` cleanup)
- **Evidence:** `ResizeObserver` is properly debounced via `requestAnimationFrame` and disconnected in the `useEffect` cleanup function (`cancelAnimationFrame(rafId); ro.disconnect();`).
- **Verification Method:** Inspected `useEffect` cleanup in `CreativityCoderInvoiceSimple.tsx`.

### `SCA-04` — Build & Type Safety Check
- **Classification:** No change required (Passing)
- **Severity:** Low
- **Evidence:** `npx tsc --noEmit` exited with `0` (0 errors); `npm run build` compiled and prerendered all routes (`/`, `/_not-found`, `/api/invoice/pdf`, `/api/invoice/pdf-v2`, `/cms`, `/v1`, `/v2`) with exit code `0`.
