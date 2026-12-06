import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
import type { InvoiceData } from "../invoice/types";
import {
  amountInWords,
  calculateInvoice,
  computeDueDate,
  formatInvoiceNumber,
} from "../invoice/calc";
import { getSampleInvoiceData } from "../invoice/store";

export type { InvoiceData };
export { getSampleInvoiceData };

const LOGO_PNG = fs.readFileSync(path.join(process.cwd(), "lib/pdf/assets/cc-logo-print.png"));

const fmtNum = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
const fmtINR = (n: number, currency = "INR") => `${currency} ${fmtNum(n)}`;
const fmtDate = (d: Date | string) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
};

const ORANGE = "#FF6B00";
const INK = "#111111";
const RULE = "#E5E5E5";

export async function buildInvoicePdf(data: InvoiceData): Promise<PDFKit.PDFDocument> {
  const calc = calculateInvoice(data);
  const currency = data.meta.currency || "INR";
  const invoiceNo = formatInvoiceNumber(data.meta);
  const dueDate = computeDueDate(data.meta.issueDate, data.meta.dueDays);

  const showBank = data.paymentVisibility?.showBankTransfer !== false;
  const showUpi = data.paymentVisibility?.showUpiQr !== false;

  const upiAmount = calc.balanceDue > 0 && calc.amountPaid > 0 ? calc.balanceDue : calc.total;
  const upiUrl = `upi://pay?${new URLSearchParams({
    pa: data.seller.bank.upi || "",
    pn: data.seller.name || "",
    am: upiAmount.toFixed(2),
    cu: "INR",
    tn: `Invoice ${invoiceNo}`,
  }).toString()}`;

  const qrPngBuffer = showUpi
    ? await QRCode.toBuffer(upiUrl, { errorCorrectionLevel: "M", margin: 1, width: 248 })
    : null;

  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });

  const pageW = doc.page.width;
  const margin = 40;
  const contentW = pageW - margin * 2;
  const rightColX = margin + contentW / 2 + 10;
  const rightColW = contentW / 2 - 10;
  const leftColW = contentW / 2 - 10;
  const maxY = doc.page.height - 65;

  const hr = (yPos: number) => {
    doc.moveTo(margin, yPos).lineTo(pageW - margin, yPos).lineWidth(1).strokeColor(RULE).stroke();
  };

  const label = (text: string, x: number, yPos: number, opts: PDFKit.Mixins.TextOptions = {}) => {
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(INK)
      .text(text.toUpperCase(), x, yPos, { characterSpacing: 1.2, ...opts });
  };

  // Top Ember Bar
  doc.rect(0, 0, pageW, 5).fill(ORANGE);

  let y = margin;

  // ---------- Header ----------
  const logoW = 140;
  const logoH = logoW * (363 / 1000);
  doc.image(LOGO_PNG, margin, y, { width: logoW });
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(ORANGE)
    .text("PVT. LTD.", margin + logoW + 10, y + logoH / 2 - 5, { characterSpacing: 1 });

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(INK)
    .text(`${data.seller.address}`, margin, y + logoH + 8, { width: leftColW })
    .text(
      [data.seller.email, data.seller.phone].filter(Boolean).join(" · "),
      margin,
      doc.y,
      { width: leftColW }
    );

  const sellerTaxIds = [
    data.seller.gstin ? `GSTIN ${data.seller.gstin}` : "",
    data.seller.pan ? `PAN ${data.seller.pan}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (sellerTaxIds) {
    doc.font("Courier").fontSize(8).text(sellerTaxIds, margin, doc.y + 4, { width: leftColW });
  }

  label("Tax Invoice", rightColX, y, { width: rightColW, align: "right" });
  doc
    .font("Courier-Bold")
    .fontSize(15)
    .fillColor(ORANGE)
    .text(invoiceNo, rightColX, y + 12, { width: rightColW, align: "right" });

  const metaLines = [`Issued  ${fmtDate(data.meta.issueDate)}`, `Due     ${fmtDate(dueDate)}`];
  if (data.meta.reference) metaLines.push(`Ref     ${data.meta.reference}`);
  doc
    .font("Courier")
    .fontSize(9)
    .fillColor(INK)
    .text(metaLines.join("\n"), rightColX, y + 36, { width: rightColW, align: "right", lineGap: 2 });

  y = Math.max(doc.y, y + logoH + 56) + 14;
  hr(y);
  y += 18;

  // ---------- Billed To ----------
  const billedToTop = y;
  label("Billed To", margin, y, { width: leftColW });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(data.client.name || "—", margin, y + 12, { width: leftColW });

  const clientLines: string[] = [];
  if (data.client.companyName && data.client.companyName !== data.client.name) {
    clientLines.push(data.client.companyName);
  }
  if (data.client.contact) clientLines.push(`Attn: ${data.client.contact}`);
  if (data.client.address) clientLines.push(data.client.address);
  const contactLine = [data.client.email, data.client.phone].filter(Boolean).join(" · ");
  if (contactLine) clientLines.push(contactLine);
  if (clientLines.length > 0) {
    doc.font("Helvetica").fontSize(9).text(clientLines.join("\n"), margin, doc.y + 2, { width: leftColW, lineGap: 2 });
  }
  const clientTaxIds = [
    data.client.gstin ? `GSTIN ${data.client.gstin}` : "",
    data.client.pan ? `PAN ${data.client.pan}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (clientTaxIds) {
    doc.font("Courier").fontSize(8).text(clientTaxIds, margin, doc.y + 4, { width: leftColW });
  }

  doc
    .font("Courier")
    .fontSize(9)
    .fillColor(INK)
    .text(
      [
        `Place of Supply: ${data.meta.placeOfSupply}`,
        `Tax: ${
          data.gstRate > 0
            ? calc.intraState
              ? `CGST + SGST @ ${data.gstRate}%`
              : `IGST @ ${data.gstRate}%`
            : "No GST"
        }`,
        `Terms: NET ${data.meta.dueDays}`,
      ].join("\n"),
      rightColX,
      billedToTop,
      { width: rightColW, align: "right", lineGap: 3 }
    );

  y = Math.max(doc.y, billedToTop + 70) + 14;
  hr(y);
  y += 20;

  // ---------- Items Table ----------
  const col = {
    desc: { x: margin, w: 230 },
    sac: { x: margin + 235, w: 60 },
    qty: { x: margin + 300, w: 45 },
    rate: { x: margin + 350, w: 75 },
    amount: { x: margin + 430, w: contentW - 430 },
  };

  const drawTableHeader = () => {
    label("Description", col.desc.x, y);
    label("SAC", col.sac.x, y);
    label("Qty", col.qty.x, y, { width: col.qty.w, align: "right" });
    label("Rate", col.rate.x, y, { width: col.rate.w, align: "right" });
    label("Amount", col.amount.x, y, { width: col.amount.w, align: "right" });
    y += 16;
  };

  const nextPage = (withTableHeader = false) => {
    doc.addPage();
    doc.rect(0, 0, pageW, 5).fill(ORANGE);
    const contTop = 18;
    doc.image(LOGO_PNG, margin, contTop, { width: 95 });
    doc
      .font("Helvetica-Bold")
      .fontSize(6.5)
      .fillColor(ORANGE)
      .text("PVT. LTD.", margin + 95 + 6, contTop + 13, { characterSpacing: 0.8 });
    doc
      .font("Courier-Bold")
      .fontSize(10)
      .fillColor(ORANGE)
      .text(invoiceNo, rightColX, contTop + 2, { width: rightColW, align: "right" });
    doc
      .font("Courier")
      .fontSize(7.5)
      .fillColor(INK)
      .text(`Issued ${fmtDate(data.meta.issueDate)}  ·  Due ${fmtDate(dueDate)}`, rightColX, contTop + 15, {
        width: rightColW,
        align: "right",
      });
    y = contTop + 42;
    hr(y);
    y += 14;
    if (withTableHeader) drawTableHeader();
  };

  drawTableHeader();

  for (const it of calc.items) {
    const qtyLabel = it.unit ? `${it.qty} ${it.unit}` : String(it.qty);
    const descText =
      (it.discount ?? 0) > 0 ? `${it.desc}\n(Discount ${it.discount}% applied)` : it.desc;
    doc.font("Helvetica").fontSize(9.5);
    const fullRowH = Math.max(doc.heightOfString(descText, { width: col.desc.w }), 14);
    const pageBodyCap = maxY - (margin + 56);

    if (fullRowH + 18 <= pageBodyCap) {
      if (y + fullRowH + 18 > maxY) {
        nextPage(true);
      }
      hr(y);
      y += 10;
      const rowTop = y;
      doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(descText, col.desc.x, rowTop, { width: col.desc.w });
      doc.font("Courier").fontSize(9).text(it.sac, col.sac.x, rowTop, { width: col.sac.w });
      doc.text(qtyLabel, col.qty.x, rowTop, { width: col.qty.w, align: "right" });
      doc.text(fmtNum(it.rate), col.rate.x, rowTop, { width: col.rate.w, align: "right" });
      doc.font("Courier-Bold").text(fmtNum(it.amount), col.amount.x, rowTop, { width: col.amount.w, align: "right" });
      y = rowTop + fullRowH + 8;
    } else {
      const words = descText.split(/(\s+)/);
      let chunk = "";
      let isFirstChunk = true;
      for (let wi = 0; wi < words.length; wi++) {
        const candidate = chunk + words[wi];
        const candH = Math.max(doc.heightOfString(candidate, { width: col.desc.w }), 14);
        if (y + candH + 22 > maxY && chunk.trim().length > 0) {
          hr(y);
          y += 10;
          const rowTop = y;
          doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(chunk.trimEnd(), col.desc.x, rowTop, { width: col.desc.w });
          if (isFirstChunk) {
            doc.font("Courier").fontSize(9).text(it.sac, col.sac.x, rowTop, { width: col.sac.w });
            doc.text(qtyLabel, col.qty.x, rowTop, { width: col.qty.w, align: "right" });
            doc.text(fmtNum(it.rate), col.rate.x, rowTop, { width: col.rate.w, align: "right" });
            doc.font("Courier-Bold").text(fmtNum(it.amount), col.amount.x, rowTop, { width: col.amount.w, align: "right" });
            isFirstChunk = false;
          }
          nextPage(true);
          chunk = words[wi].trimStart();
        } else {
          chunk = candidate;
        }
      }
      if (chunk.trim().length > 0) {
        const chunkH = Math.max(doc.heightOfString(chunk, { width: col.desc.w }), 14);
        if (y + chunkH + 18 > maxY) nextPage(true);
        hr(y);
        y += 10;
        const rowTop = y;
        doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(chunk.trimEnd(), col.desc.x, rowTop, { width: col.desc.w });
        if (isFirstChunk) {
          doc.font("Courier").fontSize(9).text(it.sac, col.sac.x, rowTop, { width: col.sac.w });
          doc.text(qtyLabel, col.qty.x, rowTop, { width: col.qty.w, align: "right" });
          doc.text(fmtNum(it.rate), col.rate.x, rowTop, { width: col.rate.w, align: "right" });
          doc.font("Courier-Bold").text(fmtNum(it.amount), col.amount.x, rowTop, { width: col.amount.w, align: "right" });
        }
        y = rowTop + chunkH + 8;
      }
    }
  }

  y += 6;
  hr(y);
  y += 20;

  // ---------- Totals ----------
  doc.font("Helvetica-Oblique").fontSize(9.5);
  const wordsH = 14 + doc.heightOfString(amountInWords(calc.total, currency), { width: leftColW, lineGap: 2 });
  let notesH = 0;
  if (data.notes && data.notes.trim()) {
    const noteLines = data.notes.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    notesH = 26;
    doc.font("Helvetica").fontSize(9);
    for (const line of noteLines) {
      const clean = line.replace(/^[-•*]\s+/, "");
      notesH += doc.heightOfString(clean, { width: leftColW - 10, lineGap: 2 }) + 4;
    }
  }
  let termsH = 0;
  if (data.paymentTerms && data.paymentTerms.trim()) {
    doc.font("Helvetica").fontSize(9);
    termsH = 26 + doc.heightOfString(data.paymentTerms.trim(), { width: leftColW, lineGap: 2 });
  }

  let rightTaxRows = 2; // Taxable Value / Subtotal + Round Off
  if (calc.overallDiscount > 0) rightTaxRows++;
  if (calc.otherCharges > 0) rightTaxRows++;
  if (data.gstRate > 0) rightTaxRows += calc.intraState ? 2 : 1;
  if (calc.amountPaid > 0) rightTaxRows += 2;
  const estRightH = rightTaxRows * 16 + 10 + 34;
  const estTotalsH = Math.max(wordsH + notesH + termsH, estRightH) + 10;

  if (y + estTotalsH > maxY) {
    nextPage(false);
  }
  const totalsTop = y;

  label("Amount in Words", margin, y, { width: leftColW });
  doc
    .font("Helvetica-Oblique")
    .fontSize(9.5)
    .fillColor(INK)
    .text(amountInWords(calc.total, currency), margin, y + 12, { width: leftColW, lineGap: 2 });

  let notesBottom = doc.y;
  if (data.notes && data.notes.trim()) {
    const noteLines = data.notes.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const isList = noteLines.length > 1 || noteLines.some((l) => /^[-•*]\s+/.test(l));
    label("Notes", margin, doc.y + 14, { width: leftColW });
    if (isList) {
      let ny = doc.y + 8;
      for (const line of noteLines) {
        const clean = line.replace(/^[-•*]\s+/, "");
        doc.font("Helvetica").fontSize(9).fillColor(ORANGE).text("•", margin, ny, { width: 10 });
        doc.font("Helvetica").fontSize(9).fillColor(INK).text(clean, margin + 10, ny, { width: leftColW - 10, lineGap: 2 });
        ny = doc.y + 3;
      }
      notesBottom = ny;
    } else {
      doc.font("Helvetica").fontSize(9).text(noteLines[0], margin, doc.y + 26, { width: leftColW, lineGap: 2 });
      notesBottom = doc.y;
    }
  }
  if (data.paymentTerms && data.paymentTerms.trim()) {
    label("Payment Terms", margin, notesBottom + 12, { width: leftColW });
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(INK)
      .text(data.paymentTerms.trim(), margin, doc.y + 6, { width: leftColW, lineGap: 2 });
    notesBottom = doc.y;
  }

  const kv = (rowY: number, k: string, v: string) => {
    doc
      .font("Courier")
      .fontSize(9.5)
      .fillColor(INK)
      .text(k, rightColX, rowY, { width: rightColW * 0.55 })
      .text(v, rightColX + rightColW * 0.55, rowY, { width: rightColW * 0.45, align: "right" });
  };

  let ty = totalsTop;
  if (calc.overallDiscount > 0) {
    kv(ty, "Items Net", fmtNum(calc.grossSubtotal - calc.itemDiscountTotal));
    ty += 16;
    kv(ty, "Discount", `-${fmtNum(calc.overallDiscount)}`);
    ty += 16;
  }
  if (calc.otherCharges > 0) {
    kv(ty, "Other Charges", `+${fmtNum(calc.otherCharges)}`);
    ty += 16;
  }
  kv(ty, data.gstRate > 0 ? "Taxable Value" : "Subtotal", fmtNum(calc.subtotal));
  ty += 16;
  if (data.gstRate > 0) {
    if (calc.intraState) {
      kv(ty, `CGST @ ${data.gstRate / 2}%`, fmtNum(calc.cgst));
      ty += 16;
      kv(ty, `SGST @ ${data.gstRate / 2}%`, fmtNum(calc.sgst));
      ty += 16;
    } else {
      kv(ty, `IGST @ ${data.gstRate}%`, fmtNum(calc.igst));
      ty += 16;
    }
  }
  kv(ty, "Round Off", `${calc.roundOff >= 0 ? "+" : ""}${fmtNum(calc.roundOff)}`);
  ty += 22;

  // Total Due bar
  const barH = 34;
  doc.rect(rightColX, ty, rightColW, barH).fill(ORANGE);
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(INK)
    .text("TOTAL DUE", rightColX + 14, ty + 12, { characterSpacing: 1.2 });
  doc
    .font("Courier-Bold")
    .fontSize(15)
    .text(fmtINR(calc.total, currency), rightColX, ty + 9, { width: rightColW - 14, align: "right" });
  ty += barH;

  if (calc.amountPaid > 0) {
    ty += 12;
    kv(ty, "Amount Paid", `-${fmtNum(calc.amountPaid)}`);
    ty += 16;
    kv(ty, "Balance Due", fmtINR(calc.balanceDue, currency));
    ty += 16;
  }

  y = Math.max(notesBottom, ty) + 20;
  if (y + 165 > maxY) {
    nextPage(false);
  } else {
    hr(y);
    y += 20;
  }

  // ---------- Footer: Pay To / Scan & Pay / Signatory ----------
  const footerTop = y;
  const fColW = contentW / 3 - 14;
  const fCol = {
    pay: { x: margin, w: fColW },
    qr: { x: margin + contentW / 3, w: fColW },
    sign: { x: margin + (2 * contentW) / 3, w: contentW / 3 },
  };

  if (showBank) {
    label("Pay To", fCol.pay.x, footerTop, { width: fCol.pay.w });
    const bankLines = [
      data.seller.bank.name,
      data.seller.bank.branch,
      `A/C  ${data.seller.bank.account}`,
      `IFSC ${data.seller.bank.ifsc}`,
    ].filter(Boolean);
    doc
      .font("Courier")
      .fontSize(9)
      .fillColor(INK)
      .text(bankLines.join("\n"), fCol.pay.x, footerTop + 14, { width: fCol.pay.w, lineGap: 3 });
    if (data.seller.bank.upi) {
      doc.font("Courier-Bold").fillColor(ORANGE).text(`UPI  ${data.seller.bank.upi}`, fCol.pay.x, doc.y + 3, {
        width: fCol.pay.w,
      });
    }
  }

  if (showUpi && qrPngBuffer) {
    label("Scan & Pay", fCol.qr.x, footerTop, { width: fCol.qr.w, align: "center" });
    const qrSize = 92;
    const qrTileX = fCol.qr.x + (fCol.qr.w - qrSize) / 2;
    const qrTileY = footerTop + 14;
    doc.lineWidth(1).strokeColor(RULE).rect(qrTileX - 4, qrTileY - 4, qrSize + 8, qrSize + 8).stroke();
    doc.image(qrPngBuffer, qrTileX, qrTileY, { width: qrSize, height: qrSize });
    doc
      .font("Courier")
      .fontSize(8.5)
      .fillColor(INK)
      .text(`${fmtINR(upiAmount, currency)} · prefilled`, fCol.qr.x, qrTileY + qrSize + 10, {
        width: fCol.qr.w,
        align: "center",
      });
    doc
      .font("Courier")
      .fontSize(7.5)
      .text("GPay · PhonePe · Paytm · BHIM", fCol.qr.x, doc.y + 2, { width: fCol.qr.w, align: "center" });
  }

  label("Authorised Signatory", fCol.sign.x, footerTop, { width: fCol.sign.w, align: "right" });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(INK)
    .text(`For ${data.seller.name}`, fCol.sign.x, footerTop + 60, { width: fCol.sign.w, align: "right" });
  doc.text("Authorised Signatory", fCol.sign.x, doc.y + 20, { width: fCol.sign.w, align: "right" });

  // ---------- Stamp bottom tagline & page numbers on all pages ----------
  const website = data.seller.website ?? "";
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  const bottomBarY = doc.page.height - 50;

  for (let i = range.start; i < range.start + totalPages; i++) {
    doc.switchToPage(i);
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    hr(bottomBarY);
    if (totalPages > 1) {
      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(INK)
        .text(`${website} — We build systems, not just websites.`, margin, bottomBarY + 12, {
          width: contentW * 0.72,
          align: "left",
          characterSpacing: 1.2,
          lineBreak: false,
        });
      doc
        .font("Courier")
        .fontSize(7.5)
        .fillColor(INK)
        .text(`Page ${i - range.start + 1} of ${totalPages}`, margin, bottomBarY + 12, {
          width: contentW,
          align: "right",
          lineBreak: false,
        });
    } else {
      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(INK)
        .text(`${website} — We build systems, not just websites.`, margin, bottomBarY + 12, {
          width: contentW,
          align: "center",
          characterSpacing: 1.5,
          lineBreak: false,
        });
    }
    doc.page.margins.bottom = prevBottomMargin;
  }

  return doc;
}

export async function renderInvoicePdfBuffer(data: InvoiceData): Promise<Buffer> {
  const doc = await buildInvoicePdf(data);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
