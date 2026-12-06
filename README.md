<div align="center">

# CREATIVITYCODER — Invoice Management & Dynamic A4 PDF Generator

**Decimal-safe Indian GST invoicing, live DOM-measured A4 pagination, UPI QR payments, and pixel-accurate PDFKit export.**

[![Next.js](https://img.shields.io/badge/Next.js-16.2.10-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2.4-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![PDFKit](https://img.shields.io/badge/PDFKit-A4_Engine-FF6B00?style=flat-square)](https://pdfkit.org/)

[Features](#-key-features) • [Routes & API](#-routes--api-endpoints) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [Audit Reports](#-audit--planning-docs)

</div>

---

## ✨ Key Features

- **Dynamic A4 Pagination (`210mm × 297mm`)**
  - **Live Preview:** Uses an offscreen `210mm` measurement rig (`ResizeObserver` + `useLayoutEffect`) to measure actual rendered heights, split overflowing rows across pages, and remove empty pages automatically when items are deleted.
  - **PDFKit Export:** Mirrors pagination server-side, repeating the brand header and table headings on continuation pages, word-splitting oversized descriptions without clipping, and stamping `Page X of Y` when `totalPages > 1` with zero trailing blank pages.
- **Decimal-Safe GST Calculation Engine**
  - Performs all line totals, item/overall discounts, other charges, round-off, and payment balances in integer paise (`toPaise` / `fromPaise`) to eliminate IEEE-754 floating-point drift.
  - Supports **GST On/Off**, automatic **CGST + SGST** (intra-state) vs. **IGST** (inter-state), and Indian currency **Amount in Words** (including paise).
- **Full Invoice & Client CMS (`/cms`)**
  - **Dashboard:** KPI cards (total invoiced, paid, outstanding, overdue), search by invoice `#` or client, status/date filters, duplicate, PDF export, and confirmed delete.
  - **6-Tab Editor:** Invoice metadata (`SERIES/FY/0001` with duplicate prevention), saved Client directory, Line items (reorder, auto-SAC code suggestions), Tax & Payment records, Company/Bank/UPI visibility, and bullet-point Notes & Payment Terms.
- **UPI Scan & Pay**
  - Generates NPCI-compliant `upi://pay` QR codes prefilled with the payable balance, payee UPI ID, and invoice reference.

---

## 🧭 Routes & API Endpoints

| Route | Method | Description |
| :--- | :--- | :--- |
| `/` & `/v2` | `GET` | **Invoice V2** preview (`CreativityCoderInvoiceV2`) with PDF download |
| `/v1` | `GET` | **Invoice V1** light-mode A4 preview (`CreativityCoderInvoiceSimple`) matching `CC-2026-27-0002` |
| `/cms` | `GET` | **Invoice CMS** — Dashboard, 6-tab Editor, and live A4 Preview with Zoom & Page Navigation |
| `/api/invoice/pdf` | `GET` | Generates and streams the default V1 A4 PDF (`application/pdf`) |
| `/api/invoice/pdf` | `POST` | Generates and downloads a custom A4 PDF from an `InvoiceData` JSON payload |
| `/api/invoice/pdf-v2` | `GET` | Generates and streams the V2 PDF (`application/pdf`) |

<details>
<summary>Example: Generate a custom PDF via <code>POST /api/invoice/pdf</code></summary>

```bash
curl -X POST http://localhost:3000/api/invoice/pdf \
  -H "Content-Type: application/json" \
  -o invoice.pdf \
  -d '{
    "seller": {
      "name": "CREATIVITYCODER Pvt. Ltd.",
      "address": "Ahmedabad, Gujarat, India — 380009",
      "email": "info@creativitycoder.com",
      "gstin": "24ABCDE1234F1Z5",
      "stateCode": "24",
      "bank": {
        "name": "HDFC Bank",
        "account": "50200012345678",
        "ifsc": "HDFC0001234",
        "branch": "CG Road, Navrangpura, Ahmedabad",
        "upi": "creativitycoder@hdfcbank"
      }
    },
    "client": {
      "name": "Acme Ventures Pvt. Ltd.",
      "address": "802, Titanium City Center, Ahmedabad",
      "email": "accounts@acmeventures.in",
      "gstin": "24XYZAB5678K1Z2",
      "stateCode": "24"
    },
    "meta": {
      "series": "CC",
      "fy": "2026-27",
      "seq": 42,
      "issueDate": "2026-12-06",
      "dueDays": 15,
      "placeOfSupply": "Gujarat (24)"
    },
    "items": [
      { "desc": "SaaS Platform Development", "sac": "998314", "qty": 1, "rate": 185000 }
    ],
    "gstRate": 18
  }'
```

</details>

---

## 🏗 Architecture

```mermaid
flowchart LR
  CMS["CMS Dashboard & Editor (/cms)"] -->|"Reads / Persists"| Store["localStorage Store (lib/invoice/store.ts)"]
  CMS -->|"Live InvoiceData"| Preview["A4 Live Preview (CreativityCoderInvoiceSimple)"]
  CMS -->|"POST JSON"| API["/api/invoice/pdf"]
  Preview -->|"Shared Math"| Calc["Paise-Safe Calc Engine (lib/invoice/calc.ts)"]
  API -->|"Server Render"| PDF["PDFKit A4 Engine (lib/pdf/invoice-pdf.ts)"]
  PDF -->|"Shared Math"| Calc
```

### Project Structure

```text
app/
  page.tsx                        # Home route (V2)
  v1/page.tsx                     # V1 A4 preview route
  v2/page.tsx                     # V2 preview route
  cms/page.tsx                    # CMS Dashboard & Editor route
  api/invoice/
    pdf/route.ts                  # V1 PDFKit GET & POST endpoints
    pdf-v2/route.ts               # V2 PDFKit GET endpoint
components/
  CreativityCoderInvoiceSimple.tsx # V1 A4 live preview, DOM pagination, zoom & print
  CreativityCoderInvoiceV2.tsx     # V2 invoice preview
  InvoiceCms.tsx                   # Dashboard + 6-tab Editor
  RouteNav.tsx                     # Shared print-hidden route navigation bar
lib/
  invoice/
    types.ts                      # Domain models & InvoiceStatus types
    calc.ts                       # Integer-paise math, GST split & amountInWords
    validation.ts                 # Field, email, date & duplicate invoice validation
    store.ts                      # localStorage persistence & invoice numbering
  pdf/
    invoice-pdf.ts                # V1 multi-page PDFKit generator
    invoice-pdf-v2.ts             # V2 PDFKit generator
```

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev
```

Open **http://localhost:3000** (or the next available port printed by Next.js) and use the top navigation bar to switch between **Home**, **V1 (A4)**, **V2**, and **CMS Editor**.

### Type Check & Production Build

```bash
npx tsc --noEmit
npm run build
```

---

## 📋 Audit & Planning Docs

| Document | Focus |
| :--- | :--- |
| [SOURCE_CODE_AUDIT.md](./SOURCE_CODE_AUDIT.md) | Architecture, state management, React hooks, and CMS UI/UX |
| [FINANCIAL_CALCULATION_AUDIT.md](./FINANCIAL_CALCULATION_AUDIT.md) | Paise arithmetic, GST/IGST, discounts, round-off, and words |
| [PDF_GENERATION_AUDIT.md](./PDF_GENERATION_AUDIT.md) | A4 dimensions, 1–100 item pagination probes, and footer fix |
| [SECURITY_AND_DATA_AUDIT.md](./SECURITY_AND_DATA_AUDIT.md) | API validation, header safety, and `localStorage` persistence |
| [TESTING_GAP_ANALYSIS.md](./TESTING_GAP_ANALYSIS.md) | Missing unit/API/PDF test coverage and prioritized test plan |
| [ARCHITECTURE_RECOMMENDATIONS.md](./ARCHITECTURE_RECOMMENDATIONS.md) | Modularization and server-side validation recommendations |
| [IMPROVEMENT_ROADMAP.md](./IMPROVEMENT_ROADMAP.md) | Prioritized P0–P2 remediation roadmap and effort estimates |
