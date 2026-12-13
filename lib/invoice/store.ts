import type { InvoiceData, Party } from "./types";
import { formatInvoiceNumber } from "./calc";

const INVOICES_KEY = "cc_invoices_v2";
const CLIENTS_KEY = "cc_clients_v2";
const COMPANY_KEY = "cc_company_v2";

function getCurrentFinancialYear(now = new Date()): string {
  const month = now.getMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endShort}`;
}

export function createEmptySeller(): InvoiceData["seller"] {
  return {
    name: "",
    tagline: "",
    address: "",
    email: "",
    phone: "",
    website: "",
    gstin: "",
    pan: "",
    stateCode: "",
    bank: {
      name: "",
      accountHolder: "",
      account: "",
      ifsc: "",
      branch: "",
      upi: "",
    },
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
  return safeRead<InvoiceData[]>(INVOICES_KEY, []);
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
  const company = loadCompanyDefaults();
  const series = company.series || "INV";
  const fy = company.fy || getCurrentFinancialYear();
  const seq = nextInvoiceSequence(existingInvoices, series, fy);
  return {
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
      stateCode: company.seller.stateCode || "",
    },
    meta: {
      series,
      fy,
      seq,
      issueDate: new Date().toISOString().slice(0, 10),
      dueDays: 15,
      placeOfSupply: "",
      currency: "INR",
      reference: "",
      paidOn: null,
      status: "DRAFT",
    },
    items: [{ desc: "", sac: "998314", qty: 1, unit: "Unit", rate: 0, discount: 0 }],
    gstRate: 18,
    overallDiscount: 0,
    otherCharges: 0,
    notes: "",
    paymentTerms: "",
    payments: [],
    paymentVisibility: { showBankTransfer: true, showUpiQr: true },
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
  return safeRead<Party[]>(CLIENTS_KEY, []);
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
  return safeRead<CompanyDefaults>(COMPANY_KEY, {
    seller: createEmptySeller(),
    series: "INV",
    fy: getCurrentFinancialYear(),
  });
}

export function saveCompanyDefaults(defaults: CompanyDefaults): void {
  safeWrite(COMPANY_KEY, defaults);
}
