import type { InvoiceData, Party } from "./types";
import { formatInvoiceNumber } from "./calc";

const INVOICES_KEY = "cc_invoices_v2";
const CLIENTS_KEY = "cc_clients_v2";
const COMPANY_KEY = "cc_company_v2";

export function getSampleInvoiceData(): InvoiceData {
  return {
    id: "sample-cc-2026-27-0042",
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
        accountHolder: "CREATIVITYCODER Pvt. Ltd.",
        account: "50200012345678",
        ifsc: "HDFC0001234",
        branch: "CG Road, Navrangpura, Ahmedabad",
        upi: "creativitycoder@hdfcbank",
      },
    },
    client: {
      id: "client-acme",
      name: "Acme Ventures Pvt. Ltd.",
      companyName: "Acme Ventures Pvt. Ltd.",
      contact: "Rahul Mehta",
      address: "802, Titanium City Center, Ahmedabad, Gujarat — 380015",
      email: "accounts@acmeventures.in",
      phone: "+91 98765 43210",
      gstin: "24XYZAB5678K1Z2",
      stateCode: "24",
    },
    meta: {
      series: "CC",
      fy: "2026-27",
      seq: 42,
      issueDate: new Date().toISOString().slice(0, 10),
      dueDays: 15,
      placeOfSupply: "Gujarat (24)",
      currency: "INR",
      reference: "PO-ACME-1187",
      paidOn: null,
      status: "UNPAID",
    },
    items: [
      { desc: "SaaS Platform Development — Phase 2", sac: "998314", qty: 1, unit: "Project", rate: 185000, discount: 0 },
      { desc: "Lead Generation System", sac: "998365", qty: 1, unit: "System", rate: 65000, discount: 0 },
      { desc: "Technical SEO Audit & Implementation", sac: "998365", qty: 1, unit: "Audit", rate: 28000, discount: 0 },
      { desc: "AI Workflow Automation", sac: "998314", qty: 3, unit: "Workflow", rate: 12000, discount: 0 },
    ],
    gstRate: 18,
    overallDiscount: 0,
    otherCharges: 0,
    notes: "Payment due within 15 days. 50% advance adjusted. Source code handover on full settlement.",
    paymentTerms: "",
    payments: [],
    paymentVisibility: { showBankTransfer: true, showUpiQr: true },
  };
}

export function generateId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadInvoices(): InvoiceData[] {
  const list = safeRead<InvoiceData[]>(INVOICES_KEY, []);
  if (list.length === 0) {
    const sample = getSampleInvoiceData();
    safeWrite(INVOICES_KEY, [sample]);
    return [sample];
  }
  return list;
}

export function saveInvoices(invoices: InvoiceData[]): void {
  safeWrite(INVOICES_KEY, invoices);
}

export function nextInvoiceSequence(invoices: InvoiceData[], series: string, fy: string): number {
  const s = series.trim().toUpperCase();
  const f = fy.trim();
  const maxSeq = invoices.reduce((max, inv) => {
    if (
      (inv.meta.series || "").trim().toUpperCase() === s &&
      (inv.meta.fy || "").trim() === f
    ) {
      return Math.max(max, Number(inv.meta.seq) || 0);
    }
    return max;
  }, 0);
  return maxSeq + 1;
}

export function createBlankInvoice(existingInvoices: InvoiceData[]): InvoiceData {
  const sample = getSampleInvoiceData();
  const company = loadCompanyDefaults();
  const series = company.series || sample.meta.series;
  const fy = company.fy || sample.meta.fy;
  const seq = nextInvoiceSequence(existingInvoices, series, fy);
  return {
    ...sample,
    id: generateId("inv"),
    seller: company.seller,
    client: {
      name: "",
      companyName: "",
      contact: "",
      address: "",
      email: "",
      phone: "",
      gstin: "",
      stateCode: company.seller.stateCode || "24",
    },
    meta: {
      ...sample.meta,
      series,
      fy,
      seq,
      issueDate: new Date().toISOString().slice(0, 10),
      reference: "",
      paidOn: null,
      status: "DRAFT",
    },
    items: [{ desc: "Consulting & Development Services", sac: "998314", qty: 1, unit: "Unit", rate: 0, discount: 0 }],
    payments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function duplicateInvoiceRecord(source: InvoiceData, existingInvoices: InvoiceData[]): InvoiceData {
  const seq = nextInvoiceSequence(existingInvoices, source.meta.series, source.meta.fy);
  return {
    ...structuredClone(source),
    id: generateId("inv"),
    meta: {
      ...source.meta,
      seq,
      issueDate: new Date().toISOString().slice(0, 10),
      paidOn: null,
      status: "DRAFT",
    },
    payments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function upsertInvoiceRecord(invoices: InvoiceData[], invoice: InvoiceData): InvoiceData[] {
  const now = new Date().toISOString();
  const withId: InvoiceData = {
    ...invoice,
    id: invoice.id || generateId("inv"),
    updatedAt: now,
    createdAt: invoice.createdAt || now,
  };
  const idx = invoices.findIndex((x) => x.id === withId.id);
  const next = idx >= 0 ? invoices.map((x, i) => (i === idx ? withId : x)) : [withId, ...invoices];
  saveInvoices(next);
  return next;
}

export function deleteInvoiceRecord(invoices: InvoiceData[], id: string): InvoiceData[] {
  const next = invoices.filter((x) => x.id !== id);
  saveInvoices(next);
  return next;
}

export function hasDuplicateInvoiceNumber(
  invoices: InvoiceData[],
  candidate: InvoiceData
): boolean {
  const num = formatInvoiceNumber(candidate.meta);
  return invoices.some(
    (inv) => inv.id !== candidate.id && formatInvoiceNumber(inv.meta) === num
  );
}

// ---------- Clients ----------
export function loadClients(): Party[] {
  const list = safeRead<Party[]>(CLIENTS_KEY, []);
  if (list.length === 0) {
    const sampleClient = getSampleInvoiceData().client;
    safeWrite(CLIENTS_KEY, [sampleClient]);
    return [sampleClient];
  }
  return list;
}

export function saveClients(clients: Party[]): void {
  safeWrite(CLIENTS_KEY, clients);
}

export function upsertClientRecord(clients: Party[], client: Party): Party[] {
  const withId: Party = { ...client, id: client.id || generateId("client") };
  const idx = clients.findIndex(
    (c) => c.id === withId.id || (c.name.trim().toLowerCase() === withId.name.trim().toLowerCase() && withId.name.trim() !== "")
  );
  const next = idx >= 0 ? clients.map((c, i) => (i === idx ? { ...c, ...withId } : c)) : [withId, ...clients];
  saveClients(next);
  return next;
}

// ---------- Company Defaults ----------
export interface CompanyDefaults {
  seller: InvoiceData["seller"];
  series: string;
  fy: string;
}

export function loadCompanyDefaults(): CompanyDefaults {
  const sample = getSampleInvoiceData();
  return safeRead<CompanyDefaults>(COMPANY_KEY, {
    seller: sample.seller,
    series: sample.meta.series,
    fy: sample.meta.fy,
  });
}

export function saveCompanyDefaults(defaults: CompanyDefaults): void {
  safeWrite(COMPANY_KEY, defaults);
}
