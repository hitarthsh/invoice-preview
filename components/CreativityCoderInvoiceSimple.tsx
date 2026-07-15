"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react"; // npm i qrcode.react

/* ============================================================
   CREATIVITYCODER Pvt. Ltd. — Invoice · Simple
   Next.js (App Router) · React 19 · TypeScript · Tailwind
   ------------------------------------------------------------
   Minimal, clean version. Same data model + GST logic as V2.
   • Smart status: DUE / OVERDUE / PAID (auto from dates)
   • CGST+SGST vs IGST auto-split by state code
   • Amount in words (Indian system, GST Rule 46)
   • UPI QR — scan & pay with exact amount prefilled
     (works with GPay, PhonePe, Paytm, BHIM)
   • Print-ready (flips to paper white, QR stays scannable)
   • Only dependency: qrcode.react (npm i qrcode.react)
   ============================================================ */

// ---------- Types ----------
interface Bank {
  name: string;
  account: string;
  ifsc: string;
  branch: string;
  upi: string;
}
interface Party {
  name: string;
  address: string;
  email: string;
  gstin: string;
  stateCode: string;
  phone?: string;
  contact?: string;
  website?: string;
  pan?: string;
  tagline?: string;
  bank?: Bank;
}
interface Meta {
  series: string;
  fy: string;
  seq: number;
  issueDate: Date | string;
  dueDays: number;
  placeOfSupply: string;
  reference?: string;
  paidOn?: Date | string | null;
}
interface Item {
  desc: string;
  sac: string;
  qty: number;
  rate: number;
}
export interface InvoiceData {
  seller: Party & { bank: Bank };
  client: Party;
  meta: Meta;
  items: Item[];
  gstRate: number;
  notes?: string;
}

// ---------- Sample data (replace with API payload) ----------
// A factory, not a static object: `issueDate: new Date()` must be computed
// fresh on each call. As a module-level constant it was evaluated exactly
// once when the module first loaded (server start / first import) and, since
// Next.js caches modules across requests, every visitor saw the same frozen
// "Issued" date — stuck at whenever the server started — instead of today.
// That stale date then fed dueDate and the DUE/OVERDUE status logic too.
function getSampleInvoiceData(): InvoiceData {
  return {
    seller: {
      name: "CREATIVITYCODER Pvt. Ltd.",
      tagline: "Revenue Systems Studio",
      address: "Ahmedabad, Gujarat, India — 380009",
      email: "info@creativitycoder.com",
      phone: "+91 84888 20605",
      website: "creativitycoder.com",
      gstin: "24ABCDE1234F1Z5",
      pan: "ABCDE1234F",
      stateCode: "24",
      bank: {
        name: "HDFC Bank",
        account: "50200012345678",
        ifsc: "HDFC0001234",
        branch: "CG Road, Navrangpura, Ahmedabad",
        upi: "creativitycoder@hdfcbank",
      },
    },
    client: {
      name: "Acme Ventures Pvt. Ltd.",
      contact: "Rahul Mehta",
      address: "802, Titanium City Center, Ahmedabad, Gujarat — 380015",
      email: "accounts@acmeventures.in",
      gstin: "24XYZAB5678K1Z2",
      stateCode: "24",
    },
    meta: {
      series: "CC",
      fy: "2026-27",
      seq: 42,
      issueDate: new Date(),
      dueDays: 15,
      placeOfSupply: "Gujarat (24)",
      reference: "PO-ACME-1187",
      paidOn: null, // set a Date when paid → status becomes PAID
    },
    items: [
      { desc: "SaaS Platform Development — Phase 2", sac: "998314", qty: 1, rate: 185000 },
      { desc: "Lead Generation System", sac: "998365", qty: 1, rate: 65000 },
      { desc: "Technical SEO Audit & Implementation", sac: "998365", qty: 1, rate: 28000 },
      { desc: "AI Workflow Automation", sac: "998314", qty: 3, rate: 12000 },
    ],
    gstRate: 18,
    notes: "Payment due within 15 days. 50% advance adjusted. Source code handover on full settlement.",
  };
}

// ---------- Helpers ----------
const fmtINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(n);
const fmtNum = (n: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
const fmtDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();

function amountInWords(num: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : ""));
  const three = (n: number): string => (n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + two(n % 100) : "") : two(n));
  const int = Math.floor(num);
  if (int === 0) return "Zero Rupees Only";
  let w = "";
  const crore = Math.floor(int / 1e7);
  const lakh = Math.floor((int / 1e5) % 100);
  const thousand = Math.floor((int / 1e3) % 100);
  const rest = int % 1000;
  if (crore) w += three(crore) + " Crore ";
  if (lakh) w += two(lakh) + " Lakh ";
  if (thousand) w += two(thousand) + " Thousand ";
  if (rest) w += three(rest);
  return w.trim() + " Rupees Only";
}

type Status = "PAID" | "DUE" | "OVERDUE";

// ---------- Component ----------
export default function CreativityCoderInvoiceSimple({ data = getSampleInvoiceData() }: { data?: InvoiceData }) {
  const calc = useMemo(() => {
    const items = data.items.map((it) => ({ ...it, amount: it.qty * it.rate }));
    const subtotal = items.reduce((s, it) => s + it.amount, 0);
    const intraState = data.seller.stateCode === data.client.stateCode;
    const gstAmount = (subtotal * data.gstRate) / 100;
    const total = Math.round(subtotal + gstAmount);
    return {
      items,
      subtotal,
      intraState,
      cgst: intraState ? gstAmount / 2 : 0,
      sgst: intraState ? gstAmount / 2 : 0,
      igst: intraState ? 0 : gstAmount,
      roundOff: total - (subtotal + gstAmount),
      total,
    };
  }, [data]);

  const invoiceNo = `${data.meta.series}/${data.meta.fy}/${String(data.meta.seq).padStart(4, "0")}`;
  const dueDate = useMemo(
    () => new Date(new Date(data.meta.issueDate).getTime() + data.meta.dueDays * 86400000),
    [data.meta.issueDate, data.meta.dueDays]
  );

  // Smart status: PAID if paidOn set, OVERDUE if past due date, else DUE.
  // Computed client-side only (useEffect) so server/client "now" never disagree and cause a hydration mismatch.
  const [status, setStatus] = useState<Status>(() => (data.meta.paidOn ? "PAID" : "DUE"));
  useEffect(() => {
    setStatus(data.meta.paidOn ? "PAID" : new Date() > dueDate ? "OVERDUE" : "DUE");
  }, [data.meta.paidOn, dueDate]);

  const statusStyles: Record<Status, string> = {
    PAID: "text-emerald-400 border-emerald-400/40 bg-emerald-400/5",
    DUE: "text-orange-500 border-orange-500/40 bg-orange-500/5",
    OVERDUE: "text-red-400 border-red-400/40 bg-red-400/5",
  };

  // UPI deep-link — scanning prefills payee, amount, and invoice ref
  // Format per NPCI UPI linking spec; works with GPay, PhonePe, Paytm, BHIM
  const upiUrl = useMemo(() => {
    const params = new URLSearchParams({
      pa: data.seller.bank.upi,          // payee address
      pn: data.seller.name,              // payee name
      am: calc.total.toFixed(2),         // amount (NPCI spec expects a decimal amount)
      cu: "INR",
      tn: `Invoice ${invoiceNo}`,        // transaction note
    });
    return `upi://pay?${params.toString()}`;
  }, [data.seller.bank.upi, data.seller.name, calc.total, invoiceNo]);

  return (
    <div className="cc-inv min-h-screen bg-black text-neutral-100 py-10 px-4 font-sans">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
        .cc-inv { font-family: 'Outfit', sans-serif; }
        .cc-inv .mono { font-family: 'JetBrains Mono', monospace; }
        @media print {
          .cc-inv { background: #fff !important; color: #111 !important; padding: 0 !important; }
          .cc-inv * { color: #111 !important; border-color: #ddd !important; background: transparent !important; }
          .cc-inv .paper { border: 1px solid #ddd !important; }
          .cc-inv .accent { color: #FF6B00 !important; }
          .cc-inv .total-row { background: #FF6B00 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .cc-inv .total-row * { color: #000 !important; }
          .cc-inv .no-print { display: none !important; }
          .cc-inv .qr-tile { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="max-w-3xl mx-auto">
        {/* Toolbar */}
        <div className="flex justify-between items-center mb-6 no-print">
          <span className={`mono text-[11px] tracking-widest uppercase border rounded-full px-4 py-1.5 ${statusStyles[status]}`}>
            ● {status}
          </span>
          <button
            onClick={() => window.print()}
            className="mono text-[11px] tracking-widest uppercase bg-orange-600 hover:bg-orange-500 text-black font-bold px-6 py-2.5 transition-colors"
          >
            Print / PDF
          </button>
        </div>

        {/* Paper */}
        <div className="paper border border-neutral-800 bg-neutral-950">
          {/* Ember bar */}
          <div className="h-1 w-full bg-orange-600" />

          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 p-8 border-b border-neutral-800">
            <div>
              <div className="text-lg font-bold tracking-wide">
                CREATIVITY<span className="accent text-orange-500">CODER</span>{" "}
                <span className="accent text-orange-500 text-[10px] align-middle tracking-widest">PVT. LTD.</span>
              </div>
              <div className="text-[13px] text-neutral-400 mt-3 leading-relaxed">
                {data.seller.address}
                <br />
                {data.seller.email} · {data.seller.phone}
              </div>
              <div className="mono text-[11px] text-neutral-500 mt-2">
                GSTIN {data.seller.gstin} · PAN {data.seller.pan}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase">Tax Invoice</div>
              <div className="mono accent text-orange-500 text-xl font-bold mt-1">{invoiceNo}</div>
              <div className="mono text-[12px] text-neutral-400 mt-4 space-y-1">
                <div>Issued&nbsp;&nbsp;{fmtDate(data.meta.issueDate)}</div>
                <div>Due&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{fmtDate(dueDate)}</div>
                {data.meta.reference && <div>Ref&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{data.meta.reference}</div>}
              </div>
            </div>
          </div>

          {/* Billed to */}
          <div className="grid sm:grid-cols-2 gap-6 p-8 border-b border-neutral-800">
            <div>
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-2">Billed To</div>
              <div className="font-semibold">{data.client.name}</div>
              <div className="text-[13px] text-neutral-400 mt-1 leading-relaxed">
                {data.client.contact && <>Attn: {data.client.contact}<br /></>}
                {data.client.address}
                <br />
                {data.client.email}
              </div>
              <div className="mono text-[11px] text-neutral-500 mt-2">GSTIN {data.client.gstin}</div>
            </div>
            <div className="sm:text-right mono text-[12px] text-neutral-400 space-y-1">
              <div>Place of Supply: {data.meta.placeOfSupply}</div>
              <div>
                Tax: {calc.intraState ? `CGST + SGST @ ${data.gstRate}%` : `IGST @ ${data.gstRate}%`}
              </div>
              <div>Terms: NET {data.meta.dueDays}</div>
            </div>
          </div>

          {/* Items */}
          <div className="p-8 border-b border-neutral-800">
            <table className="w-full text-left">
              <thead>
                <tr className="mono text-[10px] tracking-[0.2em] text-neutral-500 uppercase">
                  <th className="pb-3 font-medium">Description</th>
                  <th className="pb-3 font-medium">SAC</th>
                  <th className="pb-3 font-medium text-right">Qty</th>
                  <th className="pb-3 font-medium text-right">Rate</th>
                  <th className="pb-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="text-[13px]">
                {calc.items.map((it, i) => (
                  <tr key={i} className="border-t border-neutral-800/70">
                    <td className="py-3.5 pr-4">{it.desc}</td>
                    <td className="py-3.5 mono text-neutral-400">{it.sac}</td>
                    <td className="py-3.5 mono text-neutral-400 text-right">{it.qty}</td>
                    <td className="py-3.5 mono text-neutral-400 text-right">{fmtNum(it.rate)}</td>
                    <td className="py-3.5 mono text-right">{fmtNum(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="grid sm:grid-cols-2 gap-8 p-8 border-b border-neutral-800">
            <div className="order-2 sm:order-1">
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-2">
                Amount in Words
              </div>
              <div className="text-[13px] text-neutral-400 italic leading-relaxed">
                {amountInWords(calc.total)}
              </div>
              {data.notes && (
                <>
                  <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mt-6 mb-2">Notes</div>
                  <div className="text-[13px] text-neutral-400 leading-relaxed">{data.notes}</div>
                </>
              )}
            </div>
            <div className="order-1 sm:order-2">
              <div className="mono text-[13px] space-y-2.5">
                <div className="flex justify-between text-neutral-400">
                  <span>Taxable Value</span>
                  <span className="text-neutral-100">{fmtNum(calc.subtotal)}</span>
                </div>
                {calc.intraState ? (
                  <>
                    <div className="flex justify-between text-neutral-400">
                      <span>CGST @ {data.gstRate / 2}%</span>
                      <span className="text-neutral-100">{fmtNum(calc.cgst)}</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>SGST @ {data.gstRate / 2}%</span>
                      <span className="text-neutral-100">{fmtNum(calc.sgst)}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-neutral-400">
                    <span>IGST @ {data.gstRate}%</span>
                    <span className="text-neutral-100">{fmtNum(calc.igst)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-400">
                  <span>Round Off</span>
                  <span className="text-neutral-100">
                    {calc.roundOff >= 0 ? "+" : ""}
                    {fmtNum(calc.roundOff)}
                  </span>
                </div>
              </div>
              <div className="total-row flex justify-between items-center bg-orange-600 text-black px-5 py-4 mt-5">
                <span className="mono text-[11px] tracking-[0.2em] font-bold uppercase">Total Due</span>
                <span className="mono text-xl font-bold">{fmtINR(calc.total)}</span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="grid sm:grid-cols-3 gap-8 p-8">
            <div>
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-3">Pay To</div>
              <div className="mono text-[12px] text-neutral-400 leading-loose">
                {data.seller.bank.name}
                <br />
                {data.seller.bank.branch}
                <br />
                A/C&nbsp;&nbsp;{data.seller.bank.account}
                <br />
                IFSC&nbsp;{data.seller.bank.ifsc}
                <br />
                UPI&nbsp;&nbsp;<span className="accent text-orange-500">{data.seller.bank.upi}</span>
              </div>
            </div>

            {/* Scan & Pay — UPI QR */}
            <div className="flex flex-col items-start sm:items-center">
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-3">Scan &amp; Pay</div>
              <div className="qr-tile bg-white p-2.5 rounded-sm" aria-label={`UPI QR code to pay ${fmtINR(calc.total)} to ${data.seller.bank.upi}`}>
                <QRCodeSVG value={upiUrl} size={124} level="M" bgColor="#FFFFFF" fgColor="#000000" />
              </div>
              <div className="mono text-[11px] text-neutral-400 mt-3 sm:text-center leading-relaxed">
                {fmtINR(calc.total)} · prefilled
                <br />
                <span className="text-neutral-600">GPay · PhonePe · Paytm · BHIM</span>
              </div>
            </div>

            <div className="flex flex-col justify-end sm:items-end">
              <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-10">
                For CREATIVITYCODER Pvt. Ltd.
              </div>
              <div className="mono text-[12px] text-neutral-400">Authorised Signatory</div>
            </div>
          </div>

          <div className="mono text-[10px] tracking-[0.3em] text-neutral-600 uppercase text-center py-5 border-t border-neutral-800">
            {data.seller.website} — We build systems, not just websites.
          </div>
        </div>
      </div>
    </div>
  );
}
