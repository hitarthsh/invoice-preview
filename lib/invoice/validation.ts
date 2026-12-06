import type { InvoiceData } from "./types";
import { formatInvoiceNumber } from "./calc";

export interface ValidationIssue {
  field: string;
  message: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateInvoice(
  data: InvoiceData,
  existingInvoiceNumbers: string[] = []
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!data.seller?.name?.trim()) {
    issues.push({ field: "seller.name", message: "Company name is required." });
  }
  if (data.seller?.email && !EMAIL_RE.test(data.seller.email.trim())) {
    issues.push({ field: "seller.email", message: "Company email is invalid." });
  }
  if (!data.client?.name?.trim()) {
    issues.push({ field: "client.name", message: "Client name is required." });
  }
  if (data.client?.email && !EMAIL_RE.test(data.client.email.trim())) {
    issues.push({ field: "client.email", message: "Client email is invalid." });
  }

  const issueDt = new Date(data.meta?.issueDate);
  if (Number.isNaN(issueDt.getTime())) {
    issues.push({ field: "meta.issueDate", message: "Issue date is invalid." });
  }
  if (Number(data.meta?.dueDays) < 0 || !Number.isFinite(Number(data.meta?.dueDays))) {
    issues.push({ field: "meta.dueDays", message: "Due days must be 0 or greater." });
  }
  if (Number(data.gstRate) < 0 || Number(data.gstRate) > 100) {
    issues.push({ field: "gstRate", message: "GST rate must be between 0 and 100." });
  }

  const invNo = formatInvoiceNumber(data.meta);
  if (existingInvoiceNumbers.includes(invNo)) {
    issues.push({
      field: "meta.seq",
      message: `Duplicate invoice number: ${invNo} already exists.`,
    });
  }

  if (!Array.isArray(data.items) || data.items.length === 0) {
    issues.push({ field: "items", message: "At least one invoice item is required." });
  } else {
    data.items.forEach((it, idx) => {
      if (!it.desc?.trim()) {
        issues.push({ field: `items.${idx}.desc`, message: `Item #${idx + 1} description is required.` });
      }
      if (!Number.isFinite(Number(it.qty)) || Number(it.qty) < 0) {
        issues.push({ field: `items.${idx}.qty`, message: `Item #${idx + 1} quantity cannot be negative.` });
      }
      if (!Number.isFinite(Number(it.rate)) || Number(it.rate) < 0) {
        issues.push({ field: `items.${idx}.rate`, message: `Item #${idx + 1} rate cannot be negative.` });
      }
    });
  }

  return issues;
}
