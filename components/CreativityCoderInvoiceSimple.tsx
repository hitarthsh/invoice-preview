"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { InvoiceData, InvoiceStatus } from "../lib/invoice/types";
import {
  amountInWords,
  calculateInvoice,
  computeDueDate,
  formatInvoiceNumber,
  resolveInvoiceStatus,
  type CalculatedItem,
} from "../lib/invoice/calc";

export type { InvoiceData };

const fmtNum = (n: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
const fmtCurr = (n: number, currency = "INR") => `${currency} ${fmtNum(n)}`;
const fmtDate = (d: Date | string) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
};

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  DRAFT: "text-neutral-600 border-neutral-300 bg-neutral-100",
  UNPAID: "text-orange-600 border-orange-500/40 bg-orange-50",
  PARTIALLY_PAID: "text-amber-700 border-amber-500/40 bg-amber-50",
  PAID: "text-emerald-700 border-emerald-600/30 bg-emerald-50",
  OVERDUE: "text-red-700 border-red-500/40 bg-red-50",
  CANCELLED: "text-neutral-500 border-neutral-300 bg-neutral-100 line-through",
};

type PageItem = { item: CalculatedItem; desc: string; showNumbers: boolean };
type PageSlice = {
  items: PageItem[];
  showFullHeader: boolean;
  showTotals: boolean;
  showPayFooter: boolean;
  pageNum: number;
};

function arePageSlicesEqual(a: PageSlice[], b: PageSlice[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const pa = a[i];
    const pb = b[i];
    if (
      pa.pageNum !== pb.pageNum ||
      pa.showFullHeader !== pb.showFullHeader ||
      pa.showTotals !== pb.showTotals ||
      pa.showPayFooter !== pb.showPayFooter ||
      pa.items.length !== pb.items.length
    ) {
      return false;
    }
    for (let j = 0; j < pa.items.length; j++) {
      const ia = pa.items[j];
      const ib = pb.items[j];
      if (ia.item !== ib.item || ia.desc !== ib.desc || ia.showNumbers !== ib.showNumbers) {
        return false;
      }
    }
  }
  return true;
}

export default function CreativityCoderInvoiceSimple({
  data,
  showPreviewControls = true,
}: {
  data: InvoiceData;
  showPreviewControls?: boolean;
}) {
  const calc = useMemo(() => calculateInvoice(data), [data]);
  const currency = data.meta.currency || "INR";
  const invoiceNo = formatInvoiceNumber(data.meta);
  const dueDate = useMemo(
    () => computeDueDate(data.meta.issueDate, data.meta.dueDays),
    [data.meta.issueDate, data.meta.dueDays]
  );

  // Client-side status computation avoids SSR hydration mismatch on current date
  const [status, setStatus] = useState<InvoiceStatus>(() =>
    data.meta.status === "DRAFT" || data.meta.status === "CANCELLED"
      ? data.meta.status
      : data.meta.paidOn || calc.balanceDue <= 0
        ? "PAID"
        : "UNPAID"
  );
  useEffect(() => {
    setStatus(resolveInvoiceStatus(data, calc.balanceDue));
  }, [data, calc.balanceDue]);

  const showBank = data.paymentVisibility?.showBankTransfer !== false;
  const showUpi =
    data.paymentVisibility?.showUpiQr !== false && Boolean(data.seller.bank?.upi?.trim());
  const upiAmount = calc.balanceDue > 0 && calc.amountPaid > 0 ? calc.balanceDue : calc.total;

  const upiUrl = useMemo(() => {
    const params = new URLSearchParams({
      pa: data.seller.bank.upi || "",
      pn: data.seller.name || "",
      am: upiAmount.toFixed(2),
      cu: "INR",
      tn: `Invoice ${invoiceNo}`,
    });
    return `upi://pay?${params.toString()}`;
  }, [data.seller.bank.upi, data.seller.name, upiAmount, invoiceNo]);

  const [pages, setPages] = useState<PageSlice[]>(() => [
    {
      items: calc.items.map((item) => ({ item, desc: item.desc, showNumbers: true })),
      showFullHeader: true,
      showTotals: true,
      showPayFooter: true,
      pageNum: 1,
    },
  ]);

  const [zoom, setZoom] = useState<number>(1);
  const [activePage, setActivePage] = useState<number>(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  const measureRef = useRef<HTMLDivElement>(null);
  const a4Ref = useRef<HTMLDivElement>(null);
  const emberRef = useRef<HTMLDivElement>(null);
  const fullHeaderRef = useRef<HTMLDivElement>(null);
  const contHeaderRef = useRef<HTMLDivElement>(null);
  const tableHeadRef = useRef<HTMLTableSectionElement>(null);
  const totalsRef = useRef<HTMLDivElement>(null);
  const payFooterRef = useRef<HTMLDivElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);

  const recomputePages = useCallback(() => {
    const a4H = a4Ref.current?.getBoundingClientRect().height ?? 0;
    if (!a4H) return;

    const emberH = emberRef.current?.getBoundingClientRect().height ?? 5;
    const fullHeaderH = fullHeaderRef.current?.getBoundingClientRect().height ?? 0;
    const contHeaderH = contHeaderRef.current?.getBoundingClientRect().height ?? 0;
    const tableHeadH = tableHeadRef.current?.getBoundingClientRect().height ?? 32;
    const totalsH = totalsRef.current?.getBoundingClientRect().height ?? 0;
    const payFooterH = payFooterRef.current?.getBoundingClientRect().height ?? 0;
    const bottomBarH = bottomBarRef.current?.getBoundingClientRect().height ?? 56;
    const tableWrapperPad = 65;

    const safety = 8;
    const page1Cap = Math.max(120, a4H - emberH - fullHeaderH - bottomBarH - safety);
    const contCap = Math.max(120, a4H - emberH - contHeaderH - bottomBarH - safety);

    const built: PageSlice[] = [];
    let current: PageSlice = {
      items: [],
      showFullHeader: true,
      showTotals: false,
      showPayFooter: false,
      pageNum: 1,
    };
    let usedH = 0;
    let cap = page1Cap;

    const startNewPage = () => {
      built.push(current);
      current = {
        items: [],
        showFullHeader: false,
        showTotals: false,
        showPayFooter: false,
        pageNum: built.length + 1,
      };
      usedH = 0;
      cap = contCap;
    };

    const ensureTableOpenCost = () =>
      current.items.length === 0 ? tableWrapperPad + tableHeadH : 0;

    for (let i = 0; i < calc.items.length; i++) {
      const item = calc.items[i];
      const rowH = rowRefs.current[i]?.getBoundingClientRect().height ?? 44;
      const freshTableBudget = contCap - tableWrapperPad - tableHeadH;

      if (rowH <= freshTableBudget) {
        const needed = ensureTableOpenCost() + rowH;
        if (usedH + needed > cap) {
          startNewPage();
        }
        usedH += ensureTableOpenCost() + rowH;
        current.items.push({ item, desc: item.desc, showNumbers: true });
      } else {
        const words = item.desc.split(/(\s+)/);
        const avgPxPerChar = rowH / Math.max(1, item.desc.length);
        let pos = 0;
        let firstChunk = true;

        while (pos < words.length) {
          const openCost = ensureTableOpenCost();
          let availH = cap - usedH - openCost - 28;
          if (availH < 40) {
            startNewPage();
            availH = cap - ensureTableOpenCost() - 28;
          }
          const charBudget = Math.max(80, Math.floor(availH / Math.max(0.15, avgPxPerChar)));
          let chunk = "";
          while (
            pos < words.length &&
            (chunk.length + words[pos].length <= charBudget || chunk.trim().length === 0)
          ) {
            chunk += words[pos];
            pos++;
          }
          const estChunkH = Math.max(44, chunk.length * avgPxPerChar + 24);
          usedH += ensureTableOpenCost() + estChunkH;
          current.items.push({
            item,
            desc: chunk.trim(),
            showNumbers: firstChunk,
          });
          firstChunk = false;
          if (pos < words.length) {
            startNewPage();
          }
        }
      }
    }

    if (usedH + totalsH > cap && (current.items.length > 0 || current.showFullHeader)) {
      startNewPage();
    }
    current.showTotals = true;
    usedH += totalsH;

    if (usedH + payFooterH > cap) {
      startNewPage();
    }
    current.showPayFooter = true;
    built.push(current);

    setPages((prev) => (arePageSlicesEqual(prev, built) ? prev : built));
    setActivePage((prev) => Math.min(prev, built.length));
  }, [calc.items]);

  useLayoutEffect(() => {
    recomputePages();
  }, [recomputePages, data]);

  useEffect(() => {
    const el = measureRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => recomputePages());
    });
    ro.observe(el);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => recomputePages()).catch(() => {});
    }
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [recomputePages]);

  const fitWidth = () => {
    const cW = containerRef.current?.clientWidth ?? 0;
    const a4W = a4Ref.current?.getBoundingClientRect().width ?? 794;
    if (cW > 0 && a4W > 0) {
      setZoom(Math.min(1.25, Math.max(0.45, Number(((cW - 32) / a4W).toFixed(2)))));
    }
  };

  const jumpToPage = (p: number) => {
    const clamped = Math.max(1, Math.min(pages.length, p));
    setActivePage(clamped);
    pageRefs.current[clamped - 1]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderNotesBlock = () => {
    const hasNotes = Boolean(data.notes && data.notes.trim());
    const hasTerms = Boolean(data.paymentTerms && data.paymentTerms.trim());
    if (!hasNotes && !hasTerms) return null;

    const noteLines = (data.notes ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const isList = noteLines.length > 1 || noteLines.some((l) => /^[-•*]\s+/.test(l));

    return (
      <>
        {hasNotes && (
          <>
            <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mt-6 mb-2">
              Notes
            </div>
            {isList ? (
              <ul className="space-y-1.5 text-[13px] text-neutral-600 leading-relaxed">
                {noteLines.map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#FF6B00] font-bold">•</span>
                    <span>{line.replace(/^[-•*]\s+/, "")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-[13px] text-neutral-600 leading-relaxed">{noteLines[0]}</div>
            )}
          </>
        )}
        {hasTerms && (
          <>
            <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mt-5 mb-2">
              Payment Terms
            </div>
            <div className="text-[13px] text-neutral-600 leading-relaxed whitespace-pre-wrap">
              {data.paymentTerms?.trim()}
            </div>
          </>
        )}
      </>
    );
  };

  const renderFullHeader = () => (
    <>
      <div className="flex flex-col sm:flex-row justify-between gap-6 p-8 border-b border-neutral-200">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/cc-logo-print.png" alt="CREATIVITYCODER" className="w-[155px] h-auto" />
            <span className="text-[10px] font-bold tracking-[0.12em] text-[#FF6B00] uppercase">
              PVT. LTD.
            </span>
          </div>
          <div className="text-[13px] text-neutral-800 mt-3 leading-relaxed">
            {data.seller.address && (
              <>
                {data.seller.address}
                <br />
              </>
            )}
            {[data.seller.email, data.seller.phone].filter(Boolean).join(" · ")}
          </div>
          {(data.seller.gstin || data.seller.pan) && (
            <div className="mono text-[11px] text-neutral-700 mt-2">
              {[
                data.seller.gstin ? `GSTIN ${data.seller.gstin}` : "",
                data.seller.pan ? `PAN ${data.seller.pan}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
        <div className="sm:text-right">
          <div className="mono text-[10px] tracking-[0.25em] text-neutral-700 uppercase">Tax Invoice</div>
          <div className="mono accent text-[#FF6B00] text-xl font-bold mt-1">{invoiceNo}</div>
          <div className="mono text-[12px] text-neutral-800 mt-4 space-y-1">
            <div>Issued&nbsp;&nbsp;{fmtDate(data.meta.issueDate)}</div>
            <div>Due&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{fmtDate(dueDate)}</div>
            {data.meta.reference && <div>Ref&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{data.meta.reference}</div>}
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-6 p-8 border-b border-neutral-200">
        <div>
          <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-2">Billed To</div>
          <div className="font-semibold text-neutral-900">{data.client.name || "—"}</div>
          <div className="text-[13px] text-neutral-600 mt-1 leading-relaxed">
            {data.client.companyName && data.client.companyName !== data.client.name && (
              <>
                {data.client.companyName}
                <br />
              </>
            )}
            {data.client.contact && (
              <>
                Attn: {data.client.contact}
                <br />
              </>
            )}
            {data.client.address && (
              <>
                {data.client.address}
                <br />
              </>
            )}
            {[data.client.email, data.client.phone].filter(Boolean).join(" · ")}
          </div>
          {(data.client.gstin || data.client.pan) && (
            <div className="mono text-[11px] text-neutral-500 mt-2">
              {[
                data.client.gstin ? `GSTIN ${data.client.gstin}` : "",
                data.client.pan ? `PAN ${data.client.pan}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
        <div className="sm:text-right mono text-[12px] text-neutral-600 space-y-1">
          <div>Place of Supply: {data.meta.placeOfSupply || "—"}</div>
          <div>
            Tax:{" "}
            {data.gstRate > 0
              ? calc.intraState
                ? `CGST + SGST @ ${data.gstRate}%`
                : `IGST @ ${data.gstRate}%`
              : "No GST"}
          </div>
          <div>Terms: NET {data.meta.dueDays}</div>
        </div>
      </div>
    </>
  );

  const renderContHeader = () => (
    <div className="flex justify-between items-center px-8 py-4 border-b border-neutral-200">
      <div className="flex items-center gap-2">
        <img src="/cc-logo-print.png" alt="CREATIVITYCODER" className="w-[105px] h-auto" />
        <span className="text-[8px] font-bold tracking-[0.12em] text-[#FF6B00] uppercase">PVT. LTD.</span>
      </div>
      <div className="text-right">
        <div className="mono text-[12px] font-bold text-[#FF6B00]">{invoiceNo}</div>
        <div className="mono text-[10px] text-neutral-500">
          Issued {fmtDate(data.meta.issueDate)} · Due {fmtDate(dueDate)}
        </div>
      </div>
    </div>
  );

  const renderTotalsBlock = () => (
    <div className="grid sm:grid-cols-2 gap-8 p-8 border-b border-neutral-200">
      <div className="order-2 sm:order-1">
        <div className="mono text-[10px] tracking-[0.25em] text-neutral-500 uppercase mb-2">
          Amount in Words
        </div>
        <div className="text-[13px] text-neutral-600 italic leading-relaxed">
          {amountInWords(calc.total, currency)}
        </div>
        {renderNotesBlock()}
      </div>
      <div className="order-1 sm:order-2">
        <div className="mono text-[13px] space-y-2.5">
          {calc.overallDiscount > 0 && (
            <>
              <div className="flex justify-between text-neutral-600">
                <span>Items Net</span>
                <span className="text-neutral-900">
                  {fmtNum(calc.grossSubtotal - calc.itemDiscountTotal)}
                </span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Discount</span>
                <span className="text-neutral-900">-{fmtNum(calc.overallDiscount)}</span>
              </div>
            </>
          )}
          {calc.otherCharges > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Other Charges</span>
              <span className="text-neutral-900">+{fmtNum(calc.otherCharges)}</span>
            </div>
          )}
          <div className="flex justify-between text-neutral-600">
            <span>{data.gstRate > 0 ? "Taxable Value" : "Subtotal"}</span>
            <span className="text-neutral-900">{fmtNum(calc.subtotal)}</span>
          </div>
          {data.gstRate > 0 &&
            (calc.intraState ? (
              <>
                <div className="flex justify-between text-neutral-600">
                  <span>CGST @ {data.gstRate / 2}%</span>
                  <span className="text-neutral-900">{fmtNum(calc.cgst)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>SGST @ {data.gstRate / 2}%</span>
                  <span className="text-neutral-900">{fmtNum(calc.sgst)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-neutral-600">
                <span>IGST @ {data.gstRate}%</span>
                <span className="text-neutral-900">{fmtNum(calc.igst)}</span>
              </div>
            ))}
          <div className="flex justify-between text-neutral-600">
            <span>Round Off</span>
            <span className="text-neutral-900">
              {calc.roundOff >= 0 ? "+" : ""}
              {fmtNum(calc.roundOff)}
            </span>
          </div>
        </div>
        <div className="total-row flex justify-between items-center bg-[#FF6B00] text-black px-5 py-3.5 mt-5">
          <span className="mono text-[11px] tracking-[0.2em] font-bold uppercase">Total Due</span>
          <span className="mono text-xl font-bold">{fmtCurr(calc.total, currency)}</span>
        </div>
        {calc.amountPaid > 0 && (
          <div className="mono text-[12px] space-y-1.5 mt-3 pt-2 border-t border-neutral-200">
            <div className="flex justify-between text-emerald-700">
              <span>Amount Paid</span>
              <span>-{fmtNum(calc.amountPaid)}</span>
            </div>
            <div className="flex justify-between font-bold text-neutral-900">
              <span>Balance Due</span>
              <span>{fmtCurr(calc.balanceDue, currency)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderPayFooterBlock = () => (
    <div className="grid sm:grid-cols-3 gap-8 p-8">
      <div>
        {showBank && (
          <>
            <div className="mono text-[10px] tracking-[0.25em] text-neutral-700 uppercase mb-3">
              Pay To
            </div>
            <div className="mono text-[12px] text-neutral-800 leading-loose">
              {data.seller.bank.name}
              <br />
              {data.seller.bank.branch}
              <br />
              A/C&nbsp;&nbsp;{data.seller.bank.account}
              <br />
              IFSC&nbsp;{data.seller.bank.ifsc}
              <br />
              {data.seller.bank.upi && (
                <>
                  UPI&nbsp;&nbsp;<span className="accent text-[#FF6B00]">{data.seller.bank.upi}</span>
                </>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col items-start sm:items-center">
        {showUpi && (
          <>
            <div className="mono text-[10px] tracking-[0.25em] text-neutral-700 uppercase mb-3">
              Scan &amp; Pay
            </div>
            <div
              className="qr-tile border border-neutral-300 bg-white p-2 rounded-sm"
              aria-label={`UPI QR code to pay ${fmtCurr(upiAmount, currency)} to ${data.seller.bank.upi}`}
            >
              <QRCodeSVG value={upiUrl} size={124} level="M" bgColor="#FFFFFF" fgColor="#000000" />
            </div>
            <div className="mono text-[11px] text-neutral-800 mt-3 sm:text-center leading-relaxed">
              {fmtCurr(upiAmount, currency)} · prefilled
              <br />
              <span className="text-neutral-600 text-[10px]">GPay · PhonePe · Paytm · BHIM</span>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col justify-between sm:items-end">
        <div className="mono text-[10px] tracking-[0.25em] text-neutral-700 uppercase">
          Authorised Signatory
        </div>
        <div className="text-[12px] text-neutral-800 my-6">
          For {data.seller.name || "Company"}
        </div>
        <div className="text-[12px] text-neutral-800">Authorised Signatory</div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="cc-inv min-h-screen bg-neutral-100 text-neutral-900 py-8 px-4 font-sans">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
        .cc-inv { font-family: 'Outfit', sans-serif; }
        .cc-inv .mono { font-family: 'JetBrains Mono', monospace; }
        @page { size: A4; margin: 0; }
        @media print {
          .cc-inv { background: #fff !important; color: #111 !important; padding: 0 !important; }
          .cc-inv * { color: #111 !important; border-color: #ddd !important; background: transparent !important; }
          .cc-inv .zoom-wrap { transform: none !important; width: auto !important; }
          .cc-inv .paper { border: none !important; box-shadow: none !important; width: 210mm !important; min-height: 297mm !important; margin: 0 !important; break-after: page; }
          .cc-inv .paper:last-child { break-after: auto; }
          .cc-inv .accent { color: #FF6B00 !important; }
          .cc-inv .total-row { background: #FF6B00 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .cc-inv .total-row * { color: #000 !important; }
          .cc-inv .no-print { display: none !important; }
          .cc-inv .qr-tile { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* Hidden A4 DOM measurement rig (always 210mm wide) */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[210mm] pointer-events-none opacity-0 no-print"
      >
        <div ref={a4Ref} className="h-[297mm] w-full" />
        <div ref={emberRef} className="h-[5px] w-full" />
        <div ref={fullHeaderRef}>{renderFullHeader()}</div>
        <div ref={contHeaderRef}>{renderContHeader()}</div>
        <div className="p-8">
          <table className="w-full text-left table-fixed">
            <thead ref={tableHeadRef}>
              <tr className="mono text-[10px] tracking-[0.2em] uppercase">
                <th className="pb-3 font-medium w-[45%]">Description</th>
                <th className="pb-3 font-medium w-[13%]">SAC</th>
                <th className="pb-3 font-medium text-right w-[10%]">Qty</th>
                <th className="pb-3 font-medium text-right w-[16%]">Rate</th>
                <th className="pb-3 font-medium text-right w-[16%]">Amount</th>
              </tr>
            </thead>
            <tbody className="text-[13px]">
              {calc.items.map((it, i) => (
                <tr
                  key={i}
                  ref={(el) => {
                    rowRefs.current[i] = el;
                  }}
                  className="border-t border-neutral-200"
                >
                  <td className="py-3.5 pr-4 break-words whitespace-pre-wrap">
                    {it.desc}
                    {(it.discount ?? 0) > 0 && (
                      <div className="text-[11px] text-neutral-500 mt-0.5">
                        Discount {it.discount}% applied
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 mono">{it.sac}</td>
                  <td className="py-3.5 mono text-right">{it.unit ? `${it.qty} ${it.unit}` : it.qty}</td>
                  <td className="py-3.5 mono text-right">{fmtNum(it.rate)}</td>
                  <td className="py-3.5 mono text-right">{fmtNum(it.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div ref={totalsRef}>{renderTotalsBlock()}</div>
        <div ref={payFooterRef}>{renderPayFooterBlock()}</div>
        <div ref={bottomBarRef} className="mono text-[10px] py-5 border-t px-8">
          <span>{data.seller.website}.</span>
        </div>
      </div>

      <div className="max-w-[210mm] mx-auto space-y-6">
        {/* Preview Controls Toolbar */}
        {showPreviewControls && (
          <div className="flex flex-wrap justify-between items-center gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`mono text-[11px] tracking-widest uppercase border rounded-full px-3.5 py-1 ${STATUS_STYLES[status]}`}
              >
                ● {status.replace("_", " ")}
              </span>
              <span className="mono text-[11px] text-neutral-600 uppercase">
                A4 · {pages.length} {pages.length === 1 ? "Page" : "Pages"}
              </span>
              {pages.length > 1 && (
                <div className="flex items-center gap-1 rounded border border-neutral-300 bg-white px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => jumpToPage(activePage - 1)}
                    disabled={activePage <= 1}
                    className="px-1.5 py-0.5 text-xs text-neutral-700 disabled:opacity-30 cursor-pointer"
                    title="Previous page"
                  >
                    ‹
                  </button>
                  <span className="mono text-[11px] text-neutral-700 px-1">
                    {activePage}/{pages.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpToPage(activePage + 1)}
                    disabled={activePage >= pages.length}
                    className="px-1.5 py-0.5 text-xs text-neutral-700 disabled:opacity-30 cursor-pointer"
                    title="Next page"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded border border-neutral-300 bg-white px-2 py-1">
                {[0.75, 1, 1.15].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoom(z)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                      Math.abs(zoom - z) < 0.02
                        ? "bg-[#FF6B00] text-black font-bold"
                        : "text-neutral-600 hover:bg-neutral-100"
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={fitWidth}
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                >
                  Fit
                </button>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="mono text-[11px] tracking-widest uppercase bg-orange-600 hover:bg-orange-500 text-white font-bold px-5 py-2 transition-colors cursor-pointer"
              >
                Print / PDF
              </button>
            </div>
          </div>
        )}

        {/* Rendered A4 Pages */}
        <div
          className="zoom-wrap space-y-8 origin-top mx-auto"
          style={
            zoom !== 1
              ? { transform: `scale(${zoom})`, width: "210mm" }
              : undefined
          }
        >
          {pages.map((page, pIdx) => (
            <div
              key={page.pageNum}
              ref={(el) => {
                pageRefs.current[pIdx] = el;
              }}
              className="paper w-full max-w-[210mm] min-h-[297mm] mx-auto border border-neutral-200 bg-white shadow-sm flex flex-col"
            >
              {/* Ember bar */}
              <div className="h-[5px] w-full bg-[#FF6B00]" />

              {page.showFullHeader ? renderFullHeader() : renderContHeader()}

              {/* Items */}
              {page.items.length > 0 && (
                <div className="p-8 border-b border-neutral-200">
                  <table className="w-full text-left table-fixed">
                    <thead>
                      <tr className="mono text-[10px] tracking-[0.2em] text-neutral-500 uppercase">
                        <th className="pb-3 font-medium w-[45%]">Description</th>
                        <th className="pb-3 font-medium w-[13%]">SAC</th>
                        <th className="pb-3 font-medium text-right w-[10%]">Qty</th>
                        <th className="pb-3 font-medium text-right w-[16%]">Rate</th>
                        <th className="pb-3 font-medium text-right w-[16%]">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="text-[13px]">
                      {page.items.map((pi, i) => (
                        <tr key={i} className="border-t border-neutral-200 align-top">
                          <td className="py-3.5 pr-4 text-neutral-900 break-words whitespace-pre-wrap">
                            {pi.desc}
                            {pi.showNumbers && (pi.item.discount ?? 0) > 0 && (
                              <div className="text-[11px] text-neutral-500 mt-0.5">
                                Discount {pi.item.discount}% applied
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 mono text-neutral-600">{pi.showNumbers ? pi.item.sac : ""}</td>
                          <td className="py-3.5 mono text-neutral-600 text-right">
                            {pi.showNumbers
                              ? pi.item.unit
                                ? `${pi.item.qty} ${pi.item.unit}`
                                : pi.item.qty
                              : ""}
                          </td>
                          <td className="py-3.5 mono text-neutral-600 text-right">
                            {pi.showNumbers ? fmtNum(pi.item.rate) : ""}
                          </td>
                          <td className="py-3.5 mono text-neutral-900 font-medium text-right">
                            {pi.showNumbers ? fmtNum(pi.item.amount) : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {page.showTotals && renderTotalsBlock()}
              {page.showPayFooter && renderPayFooterBlock()}

              <div
                className={`mt-auto mono text-[10px] tracking-[0.2em] text-neutral-700 py-5 border-t border-neutral-200 px-8 ${
                  pages.length > 1 ? "flex justify-between items-center" : "text-center"
                }`}
              >
                <span>{data.seller.website}.</span>
                {pages.length > 1 && (
                  <span className="text-neutral-500">
                    Page {page.pageNum} of {pages.length}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
