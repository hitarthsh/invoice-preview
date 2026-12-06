"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CreativityCoderInvoiceSimple from "./CreativityCoderInvoiceSimple";
import type { InvoiceData, InvoiceStatus, Party, PaymentRecord } from "../lib/invoice/types";
import {
  calculateInvoice,
  computeDueDate,
  formatInvoiceNumber,
  resolveInvoiceStatus,
} from "../lib/invoice/calc";
import { validateInvoice, type ValidationIssue } from "../lib/invoice/validation";
import {
  createBlankInvoice,
  deleteInvoiceRecord,
  duplicateInvoiceRecord,
  generateId,
  getSampleInvoiceData,
  hasDuplicateInvoiceNumber,
  loadClients,
  loadInvoices,
  saveCompanyDefaults,
  upsertClientRecord,
  upsertInvoiceRecord,
} from "../lib/invoice/store";

const SAC_PRESETS: { code: string; label: string; keywords: RegExp }[] = [
  {
    code: "998365",
    label: "Advertising, SEO, Lead Gen & Digital Marketing",
    keywords: /\b(seo|sem|marketing|ads?|advert|lead|funnel|campaign|social\s*media|smo|ppc|growth|content\s*marketing)\b/i,
  },
  {
    code: "998391",
    label: "UI/UX, Graphic, Brand & Specialty Design",
    keywords: /\b(ui|ux|design|figma|logo|brand|branding|graphic|illustration|prototype|wireframe)\b/i,
  },
  {
    code: "998315",
    label: "Hosting, Cloud, Domain & IT Infrastructure",
    keywords: /\b(host|hosting|cloud|aws|gcp|azure|vercel|server|domain|ssl|devops|infra|vps)\b/i,
  },
  {
    code: "998313",
    label: "IT Consulting, Strategy & Support",
    keywords: /\b(consult|consulting|advisory|strategy|support|maintenance|retainer|sla|training)\b/i,
  },
  {
    code: "998314",
    label: "Software, SaaS, Web/App & AI Development",
    keywords: /\b(saas|software|web|app|mobile|api|backend|frontend|fullstack|ai|ml|automation|workflow|bot|crm|erp|dev|development|portal|platform|dashboard|script|plugin)\b/i,
  },
  {
    code: "998316",
    label: "IT Infrastructure & Network Management",
    keywords: /\b(network|security|cyber|firewall|database|db|migration|backup)\b/i,
  },
  {
    code: "998399",
    label: "Other Professional & Technical Services",
    keywords: /\b(video|edit|copywriting|translation|research|other|misc)\b/i,
  },
];

function suggestSac(desc: string): string {
  for (const preset of SAC_PRESETS) {
    if (preset.keywords.test(desc)) return preset.code;
  }
  return "998314";
}

function toDateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const fmtINR = (n: number, currency = "INR") =>
  `${currency} ${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n)}`;

type SectionKey = "meta" | "client" | "items" | "calc" | "seller" | "notes";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "meta", label: "1. Invoice" },
  { key: "client", label: "2. Client" },
  { key: "items", label: "3. Items" },
  { key: "calc", label: "4. Tax & Pay" },
  { key: "seller", label: "5. Company" },
  { key: "notes", label: "6. Notes" },
];

const STATUS_BADGES: Record<InvoiceStatus, string> = {
  DRAFT: "bg-neutral-100 text-neutral-700 border-neutral-300",
  UNPAID: "bg-orange-50 text-orange-700 border-orange-300",
  PARTIALLY_PAID: "bg-amber-50 text-amber-700 border-amber-300",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-300",
  OVERDUE: "bg-red-50 text-red-700 border-red-300",
  CANCELLED: "bg-neutral-100 text-neutral-500 border-neutral-300 line-through",
};

export default function InvoiceCms() {
  const [view, setView] = useState<"dashboard" | "editor">("editor");
  const [invoices, setInvoices] = useState<InvoiceData[]>(() => [getSampleInvoiceData()]);
  const [clients, setClients] = useState<Party[]>([]);
  const [data, setData] = useState<InvoiceData>(() => getSampleInvoiceData());
  const [hydrated, setHydrated] = useState(false);

  // Dashboard filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor state
  const [activeTab, setActiveTab] = useState<SectionKey>("meta");
  const [lastGstRate, setLastGstRate] = useState<number>(18);
  const [manualSacIdx, setManualSacIdx] = useState<Record<number, boolean>>({});
  const [downloading, setDownloading] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);

  // Payment entry form
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("UPI");
  const [payRef, setPayRef] = useState("");

  useEffect(() => {
    const loadedInv = loadInvoices();
    const loadedClients = loadClients();
    setInvoices(loadedInv);
    setClients(loadedClients);
    if (loadedInv[0]) setData(loadedInv[0]);
    setHydrated(true);
  }, []);

  const calc = useMemo(() => calculateInvoice(data), [data]);
  const gstEnabled = data.gstRate > 0;

  // Dashboard metrics
  const dashboardRows = useMemo(() => {
    return invoices.map((inv) => {
      const c = calculateInvoice(inv);
      const st = hydrated ? resolveInvoiceStatus(inv, c.balanceDue) : (inv.meta.status ?? "UNPAID");
      return { inv, calc: c, status: st, number: formatInvoiceNumber(inv.meta) };
    });
  }, [invoices, hydrated]);

  const metrics = useMemo(() => {
    let totalInvoiced = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;
    let overdueCount = 0;
    for (const r of dashboardRows) {
      if (r.status === "CANCELLED") continue;
      totalInvoiced += r.calc.total;
      totalPaid += r.status === "PAID" ? r.calc.total : r.calc.amountPaid;
      totalOutstanding += r.status === "PAID" ? 0 : r.calc.balanceDue;
      if (r.status === "OVERDUE") overdueCount++;
    }
    return {
      count: dashboardRows.length,
      totalInvoiced,
      totalPaid,
      totalOutstanding,
      overdueCount,
    };
  }, [dashboardRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dashboardRows.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (q) {
        const matchNum = r.number.toLowerCase().includes(q);
        const matchClient = (r.inv.client.name ?? "").toLowerCase().includes(q);
        if (!matchNum && !matchClient) return false;
      }
      const iso = toDateInputValue(r.inv.meta.issueDate);
      if (dateFrom && iso < dateFrom) return false;
      if (dateTo && iso > dateTo) return false;
      return true;
    });
  }, [dashboardRows, search, statusFilter, dateFrom, dateTo]);

  // Editor mutators
  const updateMeta = <K extends keyof InvoiceData["meta"]>(key: K, val: InvoiceData["meta"][K]) =>
    setData((prev) => ({ ...prev, meta: { ...prev.meta, [key]: val } }));

  const updateClient = <K extends keyof InvoiceData["client"]>(key: K, val: InvoiceData["client"][K]) =>
    setData((prev) => ({ ...prev, client: { ...prev.client, [key]: val } }));

  const updateSeller = <K extends keyof InvoiceData["seller"]>(key: K, val: InvoiceData["seller"][K]) =>
    setData((prev) => ({ ...prev, seller: { ...prev.seller, [key]: val } }));

  const updateBank = <K extends keyof InvoiceData["seller"]["bank"]>(
    key: K,
    val: InvoiceData["seller"]["bank"][K]
  ) =>
    setData((prev) => ({
      ...prev,
      seller: { ...prev.seller, bank: { ...prev.seller.bank, [key]: val } },
    }));

  const updateItem = (idx: number, patch: Partial<InvoiceData["items"][number]>) =>
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));

  const addItem = () =>
    setData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { desc: "New Service", sac: suggestSac("New Service"), qty: 1, unit: "Unit", rate: 10000, discount: 0 },
      ],
    }));

  const removeItem = (idx: number) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
    setManualSacIdx((prev) => {
      const next: Record<number, boolean> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const n = Number(k);
        if (n < idx) next[n] = v;
        else if (n > idx) next[n - 1] = v;
      });
      return next;
    });
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= data.items.length) return;
    setData((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, items: next };
    });
  };

  const toggleGst = () => {
    if (gstEnabled) {
      setLastGstRate(data.gstRate);
      setData((p) => ({ ...p, gstRate: 0 }));
    } else {
      setData((p) => ({ ...p, gstRate: lastGstRate > 0 ? lastGstRate : 18 }));
    }
  };

  const handleSaveInvoice = (asDraft = false) => {
    const candidate: InvoiceData = asDraft
      ? { ...data, meta: { ...data.meta, status: "DRAFT" } }
      : data;

    const existingNums = invoices
      .filter((inv) => inv.id !== candidate.id)
      .map((inv) => formatInvoiceNumber(inv.meta));
    const foundIssues = validateInvoice(candidate, existingNums);
    setIssues(foundIssues);
    if (foundIssues.length > 0 && !asDraft) {
      setBanner({ type: "err", text: foundIssues[0].message });
      return false;
    }
    if (hasDuplicateInvoiceNumber(invoices, candidate)) {
      setBanner({
        type: "err",
        text: `Duplicate invoice number ${formatInvoiceNumber(candidate.meta)} is not allowed.`,
      });
      return false;
    }
    const next = upsertInvoiceRecord(invoices, candidate);
    setInvoices(next);
    setData(candidate);
    setBanner({
      type: "ok",
      text: `${asDraft ? "Draft saved" : "Invoice saved"}: ${formatInvoiceNumber(candidate.meta)}`,
    });
    return true;
  };

  const handleNewInvoice = () => {
    const blank = createBlankInvoice(invoices);
    setData(blank);
    setManualSacIdx({});
    setIssues([]);
    setBanner(null);
    setView("editor");
  };

  const handleDuplicate = (source: InvoiceData) => {
    const dup = duplicateInvoiceRecord(source, invoices);
    const next = upsertInvoiceRecord(invoices, dup);
    setInvoices(next);
    setData(dup);
    setManualSacIdx({});
    setBanner({ type: "ok", text: `Duplicated as ${formatInvoiceNumber(dup.meta)}` });
    setView("editor");
  };

  const handleDelete = (id: string) => {
    const next = deleteInvoiceRecord(invoices, id);
    setInvoices(next);
    setConfirmDeleteId(null);
    if (data.id === id) {
      setData(next[0] ?? createBlankInvoice(next));
    }
  };

  const handleSaveClient = () => {
    if (!data.client.name.trim()) {
      setBanner({ type: "err", text: "Enter a client name before saving." });
      return;
    }
    const next = upsertClientRecord(clients, data.client);
    setClients(next);
    setBanner({ type: "ok", text: `Saved client "${data.client.name}" to directory.` });
  };

  const handleSaveCompany = () => {
    saveCompanyDefaults({
      seller: data.seller,
      series: data.meta.series,
      fy: data.meta.fy,
    });
    setBanner({ type: "ok", text: "Saved company details as defaults for new invoices." });
  };

  const addPaymentRecord = () => {
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const rec: PaymentRecord = {
      id: generateId("pay"),
      date: new Date().toISOString().slice(0, 10),
      amount: amt,
      method: payMethod,
      reference: payRef.trim() || undefined,
    };
    const nextPayments = [...(data.payments ?? []), rec];
    const nextPaidSum = nextPayments.reduce((s, p) => s + p.amount, 0);
    setData((prev) => ({
      ...prev,
      payments: nextPayments,
      meta: {
        ...prev.meta,
        paidOn: nextPaidSum >= calc.total ? new Date().toISOString().slice(0, 10) : prev.meta.paidOn,
        status: nextPaidSum >= calc.total ? "PAID" : "PARTIALLY_PAID",
      },
    }));
    setPayAmount("");
    setPayRef("");
  };

  const removePaymentRecord = (id: string) => {
    setData((prev) => ({
      ...prev,
      payments: (prev.payments ?? []).filter((p) => p.id !== id),
      meta: { ...prev.meta, paidOn: null, status: "UNPAID" },
    }));
  };

  const downloadPdf = async (target: InvoiceData = data) => {
    setDownloading(true);
    setBanner(null);
    try {
      const res = await fetch("/api/invoice/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "PDF generation failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${target.meta.series}-${target.meta.fy}-${String(target.meta.seq).padStart(4, "0")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "PDF download failed" });
    } finally {
      setDownloading(false);
    }
  };

  const inputCls =
    "w-full rounded border border-neutral-300 bg-white px-3 py-2 text-[13px] text-neutral-900 focus:border-[#FF6B00] focus:outline-none";
  const labelCls = "block text-[11px] font-medium uppercase tracking-wider text-neutral-600 mb-1";

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      {/* Top CMS Bar */}
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white px-4 py-3 no-print">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold tracking-wide text-neutral-900">
              INVOICE <span className="text-[#FF6B00]">CMS</span>
            </span>
            <div className="flex rounded border border-neutral-300 bg-neutral-50 p-0.5">
              <button
                type="button"
                onClick={() => setView("dashboard")}
                className={`rounded px-3 py-1 text-xs font-semibold cursor-pointer ${
                  view === "dashboard" ? "bg-[#FF6B00] text-black" : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Dashboard ({invoices.length})
              </button>
              <button
                type="button"
                onClick={() => setView("editor")}
                className={`rounded px-3 py-1 text-xs font-semibold cursor-pointer ${
                  view === "editor" ? "bg-[#FF6B00] text-black" : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Editor &amp; Preview
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleNewInvoice}
              className="border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-800 hover:bg-neutral-50 cursor-pointer"
            >
              + New Invoice
            </button>
            {view === "editor" && (
              <>
                <button
                  type="button"
                  onClick={toggleGst}
                  aria-pressed={gstEnabled}
                  className={`border px-3.5 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                    gstEnabled
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-neutral-300 bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                  }`}
                >
                  GST: {gstEnabled ? `ON (${data.gstRate}%)` : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveInvoice(true)}
                  className="border border-neutral-300 bg-white px-3.5 py-2 text-xs font-medium uppercase tracking-wider text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveInvoice(false)}
                  className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Save Invoice
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(data)}
                  className="border border-neutral-300 bg-white px-3.5 py-2 text-xs font-medium uppercase tracking-wider text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => downloadPdf(data)}
                  disabled={downloading}
                  className="bg-[#FF6B00] px-5 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-orange-500 disabled:opacity-60 cursor-pointer"
                >
                  {downloading ? "Generating..." : "Download PDF"}
                </button>
              </>
            )}
            <Link
              href="/v1"
              className="border border-neutral-300 bg-white px-3.5 py-2 text-xs font-medium uppercase tracking-wider text-neutral-700 hover:bg-neutral-50"
            >
              V1 View
            </Link>
          </div>
        </div>

        {banner && (
          <div
            className={`mx-auto mt-2 max-w-[1600px] rounded px-3 py-1.5 text-xs ${
              banner.type === "err" ? "bg-red-50 text-red-700 border border-red-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
            }`}
          >
            {banner.text}
          </div>
        )}
      </header>

      {/* ==================== DASHBOARD VIEW ==================== */}
      {view === "dashboard" ? (
        <div className="mx-auto max-w-[1400px] p-6 space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded border border-neutral-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Total Invoices</div>
              <div className="mt-1 font-mono text-2xl font-bold text-neutral-900">{metrics.count}</div>
            </div>
            <div className="rounded border border-neutral-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Total Invoiced</div>
              <div className="mt-1 font-mono text-xl font-bold text-neutral-900">{fmtINR(metrics.totalInvoiced)}</div>
            </div>
            <div className="rounded border border-neutral-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Paid Amount</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-700">{fmtINR(metrics.totalPaid)}</div>
            </div>
            <div className="rounded border border-neutral-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Outstanding</div>
              <div className="mt-1 font-mono text-xl font-bold text-orange-600">{fmtINR(metrics.totalOutstanding)}</div>
            </div>
            <div className="rounded border border-neutral-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Overdue</div>
              <div className="mt-1 font-mono text-2xl font-bold text-red-600">{metrics.overdueCount}</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 bg-white p-4">
            <div className="flex-1 min-w-[200px]">
              <label className={labelCls}>Search Invoice # or Client</label>
              <input
                className={inputCls}
                placeholder="e.g. CC/2026-27/0042 or Acme..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="w-44">
              <label className={labelCls}>Status</label>
              <select
                className={inputCls}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="UNPAID">Unpaid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="w-40">
              <label className={labelCls}>From Date</label>
              <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="w-40">
              <label className={labelCls}>To Date</label>
              <input type="date" className={inputCls} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </div>

          {/* Invoices Table */}
          <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 font-mono text-[11px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-neutral-500">
                      No matching invoices found.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map(({ inv, calc: c, status: st, number }) => {
                    const due = computeDueDate(inv.meta.issueDate, inv.meta.dueDays);
                    return (
                      <tr key={inv.id ?? number} className="hover:bg-neutral-50">
                        <td className="px-4 py-3 font-mono font-bold text-[#FF6B00]">{number}</td>
                        <td className="px-4 py-3 font-medium text-neutral-900">{inv.client.name || "—"}</td>
                        <td className="px-4 py-3 font-mono text-xs text-neutral-600">
                          {toDateInputValue(inv.meta.issueDate)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-neutral-600">{toDateInputValue(due)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${STATUS_BADGES[st]}`}
                          >
                            {st.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium">
                          {fmtINR(c.total, inv.meta.currency || "INR")}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-neutral-700">
                          {fmtINR(st === "PAID" ? 0 : c.balanceDue, inv.meta.currency || "INR")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setData(inv);
                                setBanner(null);
                                setView("editor");
                              }}
                              className="font-semibold text-neutral-800 hover:text-[#FF6B00] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(inv)}
                              className="text-neutral-600 hover:text-neutral-900 cursor-pointer"
                            >
                              Duplicate
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadPdf(inv)}
                              className="text-orange-600 hover:underline cursor-pointer"
                            >
                              PDF
                            </button>
                            {confirmDeleteId === inv.id ? (
                              <span className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => inv.id && handleDelete(inv.id)}
                                  className="font-bold text-red-600 hover:underline cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-neutral-500 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(inv.id ?? null)}
                                className="text-red-600 hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ==================== EDITOR & LIVE PREVIEW VIEW ==================== */
        <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[460px_1fr]">
          {/* Left Editor Panel */}
          <aside className="border-r border-neutral-200 bg-white p-5 no-print lg:h-[calc(100vh-57px)] lg:overflow-y-auto">
            {issues.length > 0 && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-1">
                {issues.map((iss, i) => (
                  <div key={i}>• {iss.message}</div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="mb-5 flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3">
              {SECTIONS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setActiveTab(s.key)}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === s.key
                      ? "bg-[#FF6B00] text-black"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* 1. Invoice Meta */}
            {activeTab === "meta" && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Series</label>
                    <input
                      className={inputCls}
                      value={data.meta.series}
                      onChange={(e) => updateMeta("series", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>FY</label>
                    <input
                      className={inputCls}
                      value={data.meta.fy}
                      onChange={(e) => updateMeta("fy", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Seq #</label>
                    <input
                      type="number"
                      className={inputCls}
                      value={data.meta.seq}
                      onChange={(e) => updateMeta("seq", Number(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Status</label>
                    <select
                      className={inputCls}
                      value={data.meta.status ?? "UNPAID"}
                      onChange={(e) => updateMeta("status", e.target.value as InvoiceStatus)}
                    >
                      <option value="DRAFT">Draft</option>
                      <option value="UNPAID">Unpaid</option>
                      <option value="PARTIALLY_PAID">Partially Paid</option>
                      <option value="PAID">Paid</option>
                      <option value="OVERDUE">Overdue</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Currency</label>
                    <select
                      className={inputCls}
                      value={data.meta.currency ?? "INR"}
                      onChange={(e) => updateMeta("currency", e.target.value)}
                    >
                      <option value="INR">INR</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Issue Date</label>
                    <input
                      type="date"
                      className={inputCls}
                      value={toDateInputValue(data.meta.issueDate)}
                      onChange={(e) => updateMeta("issueDate", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Due Days (NET)</label>
                    <input
                      type="number"
                      className={inputCls}
                      value={data.meta.dueDays}
                      onChange={(e) => updateMeta("dueDays", Number(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Place of Supply</label>
                  <input
                    className={inputCls}
                    value={data.meta.placeOfSupply}
                    onChange={(e) => updateMeta("placeOfSupply", e.target.value)}
                  />
                </div>

                <div>
                  <label className={labelCls}>Reference / PO</label>
                  <input
                    className={inputCls}
                    value={data.meta.reference ?? ""}
                    onChange={(e) => updateMeta("reference", e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* 2. Client */}
            {activeTab === "client" && (
              <div className="space-y-4">
                <div className="rounded border border-neutral-200 bg-neutral-50 p-3 space-y-2">
                  <label className={labelCls}>Load Saved Client</label>
                  <div className="flex gap-2">
                    <select
                      className={inputCls}
                      value=""
                      onChange={(e) => {
                        const found = clients.find((c) => c.id === e.target.value);
                        if (found) setData((prev) => ({ ...prev, client: { ...found } }));
                      }}
                    >
                      <option value="">Select client from directory...</option>
                      {clients.map((c) => (
                        <option key={c.id ?? c.name} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleSaveClient}
                      className="shrink-0 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                    >
                      Save Client
                    </button>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Client Name *</label>
                  <input
                    className={inputCls}
                    value={data.client.name}
                    onChange={(e) => updateClient("name", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Company Name (Optional)</label>
                    <input
                      className={inputCls}
                      value={data.client.companyName ?? ""}
                      onChange={(e) => updateClient("companyName", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Contact Person (Attn)</label>
                    <input
                      className={inputCls}
                      value={data.client.contact ?? ""}
                      onChange={(e) => updateClient("contact", e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Billing Address</label>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={data.client.address}
                    onChange={(e) => updateClient("address", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Email</label>
                    <input
                      className={inputCls}
                      value={data.client.email}
                      onChange={(e) => updateClient("email", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Phone</label>
                    <input
                      className={inputCls}
                      value={data.client.phone ?? ""}
                      onChange={(e) => updateClient("phone", e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className={labelCls}>GSTIN</label>
                    <input
                      className={inputCls}
                      value={data.client.gstin}
                      onChange={(e) => updateClient("gstin", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>PAN</label>
                    <input
                      className={inputCls}
                      value={data.client.pan ?? ""}
                      onChange={(e) => updateClient("pan", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>State Code</label>
                    <input
                      className={inputCls}
                      value={data.client.stateCode}
                      onChange={(e) => updateClient("stateCode", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 3. Line Items */}
            {activeTab === "items" && (
              <div className="space-y-4">
                <datalist id="sac-presets">
                  {SAC_PRESETS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.label}
                    </option>
                  ))}
                </datalist>
                {data.items.map((it, idx) => (
                  <div key={idx} className="rounded border border-neutral-200 bg-neutral-50 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-700">Item #{idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="text-xs text-neutral-600 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === data.items.length - 1}
                          className="text-xs text-neutral-600 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          ↓
                        </button>
                        {data.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Description</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={it.desc}
                        onChange={(e) => {
                          const desc = e.target.value;
                          updateItem(idx, manualSacIdx[idx] ? { desc } : { desc, sac: suggestSac(desc) });
                        }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-600">
                            SAC
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setManualSacIdx((p) => ({ ...p, [idx]: false }));
                              updateItem(idx, { sac: suggestSac(it.desc) });
                            }}
                            className="text-[10px] font-semibold uppercase tracking-wider text-[#FF6B00] hover:underline cursor-pointer"
                          >
                            Auto
                          </button>
                        </div>
                        <input
                          list="sac-presets"
                          className={inputCls}
                          value={it.sac}
                          onChange={(e) => {
                            setManualSacIdx((p) => ({ ...p, [idx]: true }));
                            updateItem(idx, { sac: e.target.value });
                          }}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Qty</label>
                        <input
                          type="number"
                          className={inputCls}
                          value={it.qty}
                          onChange={(e) => updateItem(idx, { qty: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Unit</label>
                        <input
                          className={inputCls}
                          placeholder="Unit"
                          value={it.unit ?? ""}
                          onChange={(e) => updateItem(idx, { unit: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className={labelCls}>Rate</label>
                        <input
                          type="number"
                          className={inputCls}
                          value={it.rate}
                          onChange={(e) => updateItem(idx, { rate: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Discount (%)</label>
                        <input
                          type="number"
                          className={inputCls}
                          value={it.discount ?? 0}
                          onChange={(e) =>
                            updateItem(idx, { discount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Line Total</label>
                        <div className="rounded border border-neutral-200 bg-white px-2.5 py-2 font-mono text-[12px] text-neutral-800 text-right">
                          {calc.items[idx]?.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 }) ?? "0.00"}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addItem}
                  className="w-full rounded border border-dashed border-neutral-400 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-700 hover:border-[#FF6B00] hover:text-[#FF6B00] cursor-pointer"
                >
                  + Add Line Item
                </button>
              </div>
            )}

            {/* 4. Tax, Discounts & Payments */}
            {activeTab === "calc" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-600">
                        GST Rate (%)
                      </label>
                      <button
                        type="button"
                        onClick={toggleGst}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                          gstEnabled ? "bg-emerald-100 text-emerald-700" : "bg-neutral-200 text-neutral-600"
                        }`}
                      >
                        {gstEnabled ? "ON" : "OFF"}
                      </button>
                    </div>
                    <input
                      type="number"
                      disabled={!gstEnabled}
                      className={`${inputCls} disabled:bg-neutral-100 disabled:text-neutral-400`}
                      value={data.gstRate}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        if (val > 0) setLastGstRate(val);
                        setData((p) => ({ ...p, gstRate: val }));
                      }}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Overall Discount</label>
                    <input
                      type="number"
                      className={inputCls}
                      value={data.overallDiscount ?? 0}
                      onChange={(e) =>
                        setData((p) => ({ ...p, overallDiscount: Math.max(0, Number(e.target.value) || 0) }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Other Charges</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={data.otherCharges ?? 0}
                    onChange={(e) =>
                      setData((p) => ({ ...p, otherCharges: Math.max(0, Number(e.target.value) || 0) }))
                    }
                  />
                </div>

                <hr className="border-neutral-200" />
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                  Payment Records (Paid: {fmtINR(calc.amountPaid, data.meta.currency || "INR")} · Balance:{" "}
                  {fmtINR(calc.balanceDue, data.meta.currency || "INR")})
                </div>

                {(data.payments ?? []).length > 0 && (
                  <div className="space-y-2">
                    {(data.payments ?? []).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold">{fmtINR(p.amount)}</span> · {p.method} · {p.date}
                          {p.reference && <span className="text-neutral-500"> ({p.reference})</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => removePaymentRecord(p.id)}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    placeholder="Amount"
                    className={inputCls}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                  <select
                    className={inputCls}
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    <option value="UPI">UPI</option>
                    <option value="NEFT/IMPS">NEFT/IMPS</option>
                    <option value="Card">Card</option>
                    <option value="Cash">Cash</option>
                  </select>
                  <input
                    placeholder="Ref / UTR"
                    className={inputCls}
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={addPaymentRecord}
                  className="w-full rounded border border-neutral-300 bg-neutral-50 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                >
                  + Record Payment
                </button>
              </div>
            )}

            {/* 5. Company & Payment Visibility */}
            {activeTab === "seller" && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveCompany}
                    className="rounded border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                  >
                    Save as Company Defaults
                  </button>
                </div>
                <div>
                  <label className={labelCls}>Company Name</label>
                  <input
                    className={inputCls}
                    value={data.seller.name}
                    onChange={(e) => updateSeller("name", e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Address</label>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={data.seller.address}
                    onChange={(e) => updateSeller("address", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Email</label>
                    <input
                      className={inputCls}
                      value={data.seller.email}
                      onChange={(e) => updateSeller("email", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Phone</label>
                    <input
                      className={inputCls}
                      value={data.seller.phone ?? ""}
                      onChange={(e) => updateSeller("phone", e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className={labelCls}>GSTIN</label>
                    <input
                      className={inputCls}
                      value={data.seller.gstin}
                      onChange={(e) => updateSeller("gstin", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>PAN</label>
                    <input
                      className={inputCls}
                      value={data.seller.pan ?? ""}
                      onChange={(e) => updateSeller("pan", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>State Code</label>
                    <input
                      className={inputCls}
                      value={data.seller.stateCode}
                      onChange={(e) => updateSeller("stateCode", e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Website</label>
                  <input
                    className={inputCls}
                    value={data.seller.website ?? ""}
                    onChange={(e) => updateSeller("website", e.target.value)}
                  />
                </div>

                <hr className="border-neutral-200 my-2" />
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-700">Bank &amp; UPI</div>

                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={data.paymentVisibility?.showBankTransfer !== false}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          paymentVisibility: { ...p.paymentVisibility, showBankTransfer: e.target.checked },
                        }))
                      }
                    />
                    Show Bank Transfer
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={data.paymentVisibility?.showUpiQr !== false}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          paymentVisibility: { ...p.paymentVisibility, showUpiQr: e.target.checked },
                        }))
                      }
                    />
                    Show UPI QR Code
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Bank Name</label>
                    <input
                      className={inputCls}
                      value={data.seller.bank.name}
                      onChange={(e) => updateBank("name", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>IFSC</label>
                    <input
                      className={inputCls}
                      value={data.seller.bank.ifsc}
                      onChange={(e) => updateBank("ifsc", e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Branch</label>
                  <input
                    className={inputCls}
                    value={data.seller.bank.branch}
                    onChange={(e) => updateBank("branch", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Account No.</label>
                    <input
                      className={inputCls}
                      value={data.seller.bank.account}
                      onChange={(e) => updateBank("account", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>UPI ID</label>
                    <input
                      className={inputCls}
                      value={data.seller.bank.upi}
                      onChange={(e) => updateBank("upi", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 6. Notes & Payment Terms */}
            {activeTab === "notes" &&
              (() => {
                const notePoints = (data.notes ?? "")
                  .split(/\r?\n/)
                  .map((l) => l.replace(/^[-•*]\s+/, ""));
                const points = notePoints.length > 0 ? notePoints : [""];
                const setPoints = (next: string[]) => setData((p) => ({ ...p, notes: next.join("\n") }));

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <label className={labelCls}>Invoice Note Points</label>
                      <span className="text-[11px] text-neutral-500">
                        {points.filter((x) => x.trim()).length} point(s)
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {points.map((pt, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="mt-2.5 text-sm font-bold text-[#FF6B00]">•</span>
                          <textarea
                            rows={2}
                            className={inputCls}
                            placeholder={`Note point #${idx + 1}...`}
                            value={pt}
                            onChange={(e) => {
                              const next = [...points];
                              next[idx] = e.target.value;
                              setPoints(next);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = points.filter((_, i) => i !== idx);
                              setPoints(next.length > 0 ? next : [""]);
                            }}
                            className="mt-2 text-xs text-red-600 hover:underline cursor-pointer"
                            title="Remove point"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPoints([...points, ""])}
                      className="w-full rounded border border-dashed border-neutral-400 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-700 hover:border-[#FF6B00] hover:text-[#FF6B00] cursor-pointer"
                    >
                      + Add Note Point
                    </button>

                    <div>
                      <label className={labelCls}>Payment Terms (Optional)</label>
                      <textarea
                        rows={3}
                        className={inputCls}
                        placeholder="e.g. All disputes subject to Ahmedabad jurisdiction..."
                        value={data.paymentTerms ?? ""}
                        onChange={(e) => setData((p) => ({ ...p, paymentTerms: e.target.value }))}
                      />
                    </div>
                  </div>
                );
              })()}
          </aside>

          {/* Right Live Preview */}
          <main className="lg:h-[calc(100vh-57px)] lg:overflow-y-auto">
            <CreativityCoderInvoiceSimple data={data} />
          </main>
        </div>
      )}
    </div>
  );
}
