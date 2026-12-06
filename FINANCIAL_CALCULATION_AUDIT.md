# Financial Calculation Audit

**Project:** `invoice-preview` (CreativityCoder Invoice Generator)  
**Audit Date:** 2026-12-06  
**Scope:** `lib/invoice/calc.ts`, `lib/invoice/types.ts`, and consumption in `components/CreativityCoderInvoiceSimple.tsx` and `lib/pdf/invoice-pdf.ts`.

---

## 1. Independent Test Execution Results

Executed `audit-calc.mjs` directly against `lib/invoice/calc.ts` (transpiled in-memory via TypeScript):

| Case | Input | Output Observed | Status |
| :--- | :--- | :--- | :--- |
| 1 | Non-GST `1 × 499` (`gstRate: 0`) | `subtotal: 499, gstTotal: 0, total: 499` | Pass |
| 2 | Intra-state (`24 === 24`) `2 × 500`, `18%` | `cgst: 90, sgst: 90, igst: 0, total: 1180` | Pass |
| 3 | Inter-state (`24 !== 27`) `2 × 500`, `18%` | `cgst: 0, sgst: 0, igst: 180, total: 1180` | Pass |
| 4 | `2 × 500`, `10%` item disc, `50` overall disc, `25` other charges, `18%` | `subtotal: 875, cgst: 78.75, sgst: 78.75, rawTotal: 1032.5, roundOff: 0.5, total: 1033` | Pass |
| 5 | Partial payment `400` on `1180` | `amountPaid: 400, balanceDue: 780` | Pass |
| 6 | `amountInWords(499)` | `"Four Hundred Ninety Nine Rupees Only"` | Pass |
| 7 | `amountInWords(499.50)` | `"Four Hundred Ninety Nine Rupees and Fifty Paise Only"` | Pass |
| 8 | `amountInWords(10000000.05)` | `"One Crore Rupees and Five Paise Only"` | Pass |
| 9 | Item `taxRate: 5` override when `gstRate: 18` | `cgst: 25, sgst: 25, total: 1050` | Pass |

---

## 2. Findings

### `FIN-01` — Tax Label Displays Invoice `gstRate` When Item-Level `taxRate` Overrides Differ
- **Classification:** Potential risk
- **Severity:** Medium
- **Affected Files:** `components/CreativityCoderInvoiceSimple.tsx`, `lib/pdf/invoice-pdf.ts`, `components/InvoiceCms.tsx`
- **Location:** Tax summary rows in `CreativityCoderInvoiceSimple.tsx` (`renderTotalsBlock`) and `lib/pdf/invoice-pdf.ts` (`kv(ty, ...)`).
- **Problem Description:** `calculateInvoice()` supports per-item `taxRate` overrides, and computes the exact `cgst`/`sgst`/`igst` in paise. However, the rendered summary row labels still print `CGST @ {data.gstRate / 2}%` using the invoice-level `gstRate`, and `InvoiceCms.tsx` does not expose `item.taxRate` in the UI.
- **Evidence:** Test Case 9 produced `cgst: 25` on `1000` (5% total), while the template label would display `CGST @ 9%` (`data.gstRate / 2`).
- **Recommended Solution:** Either display `CGST` / `SGST` / `IGST` without a single percentage when mixed item tax rates are present, or expose `item.taxRate` in `InvoiceCms.tsx` and group/label mixed rates clearly.
- **Regression Risk:** Low — display-only change when `items.some(i => i.taxRate !== undefined && i.taxRate !== data.gstRate)`.
- **Verification Method:** Unit test + PDF inspection with mixed 5% and 18% items.

### `FIN-02` — Decimal-Safe Integer Paise Arithmetic
- **Classification:** No change required (Verified accurate)
- **Severity:** Low
- **Affected File:** `lib/invoice/calc.ts`
- **Location:** `toPaise`, `fromPaise`, `calculateInvoice`
- **Evidence:** All line amounts, discounts, CGST/SGST split (`sgstP = gstTotalP - cgstP` ensuring `cgstP + sgstP === gstTotalP` even for odd paise), round-off, and balance due are computed in integer paise.
- **Verification Method:** Verified via `audit-calc.mjs` test cases 1–9.
