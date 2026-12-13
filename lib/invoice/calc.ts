import type { InvoiceData, InvoiceStatus, Item } from "./types";

/**
 * Decimal-safe paise helpers (1 INR = 100 paise).
 * All financial arithmetic is performed in integer paise to avoid IEEE-754 drift.
 */
export const toPaise = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
};

export const fromPaise = (p: number): number => Math.round(p) / 100;

export interface CalculatedItem extends Item {
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  amount: number; // taxableAmount (line amount shown in table)
  effectiveTaxRate: number;
}

export interface InvoiceCalculation {
  items: CalculatedItem[];
  grossSubtotal: number;
  itemDiscountTotal: number;
  overallDiscount: number;
  otherCharges: number;
  subtotal: number; // taxable value after discounts + other charges
  intraState: boolean;
  cgst: number;
  sgst: number;
  igst: number;
  gstTotal: number;
  rawTotal: number;
  roundOff: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export function formatInvoiceNumber(meta: Pick<InvoiceData["meta"], "series" | "fy" | "seq">): string {
  const series = (meta.series || "INV").trim().toUpperCase();
  const fy = (meta.fy || "2026-27").trim();
  const seq = String(Math.max(0, Math.floor(Number(meta.seq) || 0))).padStart(4, "0");
  return `${series}/${fy}/${seq}`;
}

export function computeDueDate(issueDate: Date | string, dueDays: number): Date {
  const base = new Date(issueDate);
  if (Number.isNaN(base.getTime())) return new Date();
  const days = Math.max(0, Math.floor(Number(dueDays) || 0));
  return new Date(base.getTime() + days * 86400000);
}

export function resolveInvoiceStatus(data: InvoiceData, balanceDue: number, now: Date = new Date()): InvoiceStatus {
  const explicit = data.meta.status;
  if (explicit === "CANCELLED" || explicit === "DRAFT") return explicit;
  if (data.meta.paidOn || balanceDue <= 0) return "PAID";
  const paid = (data.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  if (paid > 0 && balanceDue > 0) {
    const due = computeDueDate(data.meta.issueDate, data.meta.dueDays);
    return now > due ? "OVERDUE" : "PARTIALLY_PAID";
  }
  const due = computeDueDate(data.meta.issueDate, data.meta.dueDays);
  return now > due ? "OVERDUE" : "UNPAID";
}

export function calculateInvoice(data: InvoiceData): InvoiceCalculation {
  const invoiceGst = Math.max(0, Number(data.gstRate) || 0);
  const intraState =
    (data.seller.stateCode ?? "").trim() !== "" &&
    (data.seller.stateCode ?? "").trim() === (data.client.stateCode ?? "").trim();

  let grossSubtotalP = 0;
  let itemDiscountTotalP = 0;
  let weightedTaxSumP = 0;

  const items: CalculatedItem[] = (data.items ?? []).map((it) => {
    const qty = Math.max(0, Number(it.qty) || 0);
    const rateP = toPaise(Math.max(0, Number(it.rate) || 0));
    const discPct = Math.min(100, Math.max(0, Number(it.discount) || 0));
    const effTaxRate =
      invoiceGst <= 0
        ? 0
        : it.taxRate !== undefined && Number.isFinite(Number(it.taxRate))
          ? Math.max(0, Number(it.taxRate))
          : invoiceGst;

    const grossP = Math.round(qty * rateP);
    const discP = Math.round((grossP * discPct) / 100);
    const taxableP = grossP - discP;

    grossSubtotalP += grossP;
    itemDiscountTotalP += discP;

    return {
      ...it,
      qty,
      rate: fromPaise(rateP),
      discount: discPct,
      effectiveTaxRate: effTaxRate,
      grossAmount: fromPaise(grossP),
      discountAmount: fromPaise(discP),
      taxableAmount: fromPaise(taxableP),
      taxAmount: 0, // finalized after overall discount pro-rata
      amount: fromPaise(taxableP),
    };
  });

  const netItemsP = grossSubtotalP - itemDiscountTotalP;
  const overallDiscP = Math.min(netItemsP, toPaise(Math.max(0, Number(data.overallDiscount) || 0)));
  const otherChargesP = toPaise(Math.max(0, Number(data.otherCharges) || 0));
  const subtotalP = Math.max(0, netItemsP - overallDiscP + otherChargesP);

  // Compute tax in paise (pro-rating overall discount across items if item-level rates differ)
  if (invoiceGst > 0 && subtotalP > 0) {
    const discountRatio = netItemsP > 0 ? (netItemsP - overallDiscP) / netItemsP : 1;
    items.forEach((it) => {
      const itemTaxableAfterOverallP = Math.round(toPaise(it.taxableAmount) * discountRatio);
      const itemTaxP = Math.round((itemTaxableAfterOverallP * it.effectiveTaxRate) / 100);
      it.taxAmount = fromPaise(itemTaxP);
      weightedTaxSumP += itemTaxP;
    });
    if (otherChargesP > 0) {
      weightedTaxSumP += Math.round((otherChargesP * invoiceGst) / 100);
    }
  }

  const gstTotalP = weightedTaxSumP;
  const cgstP = intraState ? Math.round(gstTotalP / 2) : 0;
  const sgstP = intraState ? gstTotalP - cgstP : 0;
  const igstP = intraState ? 0 : gstTotalP;

  const rawTotalP = subtotalP + gstTotalP;
  const totalRupees = Math.round(fromPaise(rawTotalP));
  const totalP = totalRupees * 100;
  const roundOffP = totalP - rawTotalP;

  const amountPaidP = (data.payments ?? []).reduce(
    (sum, p) => sum + toPaise(Math.max(0, Number(p.amount) || 0)),
    0
  );
  const balanceDueP = Math.max(0, totalP - amountPaidP);

  return {
    items,
    grossSubtotal: fromPaise(grossSubtotalP),
    itemDiscountTotal: fromPaise(itemDiscountTotalP),
    overallDiscount: fromPaise(overallDiscP),
    otherCharges: fromPaise(otherChargesP),
    subtotal: fromPaise(subtotalP),
    intraState,
    cgst: fromPaise(cgstP),
    sgst: fromPaise(sgstP),
    igst: fromPaise(igstP),
    gstTotal: fromPaise(gstTotalP),
    rawTotal: fromPaise(rawTotalP),
    roundOff: fromPaise(roundOffP),
    total: fromPaise(totalP),
    amountPaid: fromPaise(amountPaidP),
    balanceDue: fromPaise(balanceDueP),
  };
}

/**
 * Converts a currency amount into Indian numbering system words,
 * including paise when a fractional part is present.
 */
export function amountInWords(num: number, currency: string = "INR"): string {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string =>
    n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
  const three = (n: number): string =>
    n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + two(n % 100) : "") : two(n);

  const intWords = (int: number): string => {
    if (int === 0) return "";
    let w = "";
    const crore = Math.floor(int / 1e7);
    const lakh = Math.floor((int / 1e5) % 100);
    const thousand = Math.floor((int / 1e3) % 100);
    const rest = int % 1000;
    if (crore) w += three(crore) + " Crore ";
    if (lakh) w += two(lakh) + " Lakh ";
    if (thousand) w += two(thousand) + " Thousand ";
    if (rest) w += three(rest);
    return w.trim();
  };

  const totalPaise = toPaise(Math.max(0, num));
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  const unitName = currency === "USD" ? "Dollars" : currency === "EUR" ? "Euros" : "Rupees";
  const subUnitName = currency === "USD" ? "Cents" : currency === "EUR" ? "Cents" : "Paise";

  if (rupees === 0 && paise === 0) return `Zero ${unitName} Only`;
  const rupeePart = rupees > 0 ? `${intWords(rupees)} ${unitName}` : "";
  const paisePart = paise > 0 ? `${two(paise)} ${subUnitName}` : "";
  if (rupeePart && paisePart) return `${rupeePart} and ${paisePart} Only`;
  return `${rupeePart || paisePart} Only`;
}
