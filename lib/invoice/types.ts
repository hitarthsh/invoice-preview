export type InvoiceStatus =
  | "DRAFT"
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

export interface Bank {
  name: string;
  accountHolder?: string;
  account: string;
  ifsc: string;
  branch: string;
  upi: string;
}

export interface Party {
  id?: string;
  name: string;
  companyName?: string;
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

export interface Meta {
  series: string;
  fy: string;
  seq: number;
  issueDate: Date | string;
  dueDays: number;
  placeOfSupply: string;
  currency?: string;
  reference?: string;
  paidOn?: Date | string | null;
  status?: InvoiceStatus;
}

export interface Item {
  desc: string;
  sac: string;
  qty: number;
  unit?: string;
  rate: number;
  discount?: number; // percentage (0-100)
  taxRate?: number; // optional item-level override; falls back to invoice gstRate
}

export interface PaymentRecord {
  id: string;
  date: string;
  amount: number;
  method: string;
  reference?: string;
  note?: string;
}

export interface PaymentVisibility {
  showBankTransfer?: boolean;
  showUpiQr?: boolean;
}

export interface InvoiceData {
  id?: string;
  seller: Party & { bank: Bank };
  client: Party;
  meta: Meta;
  items: Item[];
  gstRate: number;
  overallDiscount?: number; // flat amount in currency
  otherCharges?: number; // flat amount in currency
  notes?: string;
  paymentTerms?: string;
  payments?: PaymentRecord[];
  paymentVisibility?: PaymentVisibility;
  createdAt?: string;
  updatedAt?: string;
}
