import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";

// Read via process.cwd() rather than __dirname — Next's bundler rewrites
// module paths for server code, so a path relative to this source file's own
// location can't be trusted post-bundle, but the Node process's working
// directory stays the project root under `next dev`/`next start`.
// Rasterized and trimmed from app/cc-logo.svg, with its white fills swapped to
// ink (#111111) since the source SVG is authored for a dark background and
// would be invisible on this template's white page.
const LOGO_PNG = fs.readFileSync(path.join(process.cwd(), "lib/pdf/assets/cc-logo-print.png"));

/* ============================================================
   CREATIVITYCODER Pvt. Ltd. — Invoice · PDFKit template
   ------------------------------------------------------------
   Server-side PDF twin of components/CreativityCoderInvoiceSimple.tsx.
   Mirrors that component's print stylesheet: white paper, near-black
   ink, hairline gray rules, and orange (#FF6B00) reserved for brand
   accents (company mark, invoice no., UPI id, Total Due bar).
   ============================================================ */

// ---------- Types (mirrors components/CreativityCoderInvoiceSimple.tsx) ----------
export interface Bank {
  name: string;
  account: string;
  ifsc: string;
  branch: string;
  upi: string;
}
export interface Party {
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
export interface Meta {
  series: string;
  fy: string;
  seq: number;
  issueDate: Date | string;
  dueDays: number;
  placeOfSupply: string;
  reference?: string;
  paidOn?: Date | string | null;
}
export interface Item {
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

// ---------- Sample data (replace with real payload) ----------
// A factory, not a static object: `issueDate: new Date()` must be computed
// fresh on each call. As a module-level constant it was evaluated exactly
// once when the module first loaded, and since the route handler imports it
// directly, every PDF download would show the same frozen "Issued" date —
// stuck at whenever the server started — instead of the actual request date.
export function getSampleInvoiceData(): InvoiceData {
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
      paidOn: null,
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
const fmtNum = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
// PDFKit's standard 14 fonts (WinAnsiEncoding) have no glyph for ₹ (U+20B9),
// so an "INR" prefix is used instead of Intl's currency symbol.
const fmtINR = (n: number) => `INR ${fmtNum(n)}`;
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

function computeTotals(data: InvoiceData) {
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
}

// ---------- Palette (matches the component's print stylesheet) ----------
const INK = "#111111";
const ORANGE = "#FF6B00";
const RULE = "#dddddd";

// ---------- Document builder ----------
export async function buildInvoicePdf(data: InvoiceData): Promise<PDFKit.PDFDocument> {
  const calc = computeTotals(data);
  const invoiceNo = `${data.meta.series}/${data.meta.fy}/${String(data.meta.seq).padStart(4, "0")}`;
  const dueDate = new Date(new Date(data.meta.issueDate).getTime() + data.meta.dueDays * 86400000);

  // UPI deep-link — same NPCI-spec payload as the on-screen QR (qrcode.react)
  const upiUrl = `upi://pay?${new URLSearchParams({
    pa: data.seller.bank.upi,
    pn: data.seller.name,
    am: calc.total.toFixed(2),
    cu: "INR",
    tn: `Invoice ${invoiceNo}`,
  }).toString()}`;
  const qrPngBuffer = await QRCode.toBuffer(upiUrl, { errorCorrectionLevel: "M", margin: 1, width: 248 });

  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });

  const pageW = doc.page.width;
  const margin = 40;
  const contentW = pageW - margin * 2;
  const rightColX = margin + contentW / 2 + 10;
  const rightColW = contentW / 2 - 10;
  const leftColW = contentW / 2 - 10;

  const hr = (y: number) => {
    doc.moveTo(margin, y).lineTo(pageW - margin, y).lineWidth(1).strokeColor(RULE).stroke();
  };

  const label = (text: string, x: number, y: number, opts: PDFKit.Mixins.TextOptions = {}) => {
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(INK)
      .text(text.toUpperCase(), x, y, { characterSpacing: 1.2, ...opts });
  };

  // Ember bar
  doc.rect(0, 0, pageW, 5).fill(ORANGE);

  let y = margin;

  // ---------- Header ----------
  const logoW = 140;
  const logoH = logoW * (363 / 1000); // source PNG is 1000x363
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
    .text(`${data.seller.email} · ${data.seller.phone ?? ""}`, margin, doc.y, { width: leftColW });

  doc
    .font("Courier")
    .fontSize(8)
    .text(`GSTIN ${data.seller.gstin} · PAN ${data.seller.pan ?? ""}`, margin, doc.y + 4, { width: leftColW });

  label("Tax Invoice", rightColX, y, { width: rightColW, align: "right" });
  doc
    .font("Courier-Bold")
    .fontSize(15)
    .fillColor(ORANGE)
    .text(invoiceNo, rightColX, y + 10, { width: rightColW, align: "right" });

  const metaLines = [`Issued  ${fmtDate(data.meta.issueDate)}`, `Due     ${fmtDate(dueDate)}`];
  if (data.meta.reference) metaLines.push(`Ref     ${data.meta.reference}`);
  doc
    .font("Courier")
    .fontSize(9)
    .fillColor(INK)
    .text(metaLines.join("\n"), rightColX, y + 30, { width: rightColW, align: "right", lineGap: 2 });

  y = Math.max(doc.y, 130) + 14;
  hr(y);
  y += 18;

  // ---------- Billed To ----------
  const billedToTop = y;
  label("Billed To", margin, y, { width: leftColW });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(data.client.name, margin, y + 12, { width: leftColW });

  const clientLines: string[] = [];
  if (data.client.contact) clientLines.push(`Attn: ${data.client.contact}`);
  clientLines.push(data.client.address);
  clientLines.push(data.client.email);
  doc.font("Helvetica").fontSize(9).text(clientLines.join("\n"), margin, doc.y + 2, { width: leftColW, lineGap: 2 });
  doc.font("Courier").fontSize(8).text(`GSTIN ${data.client.gstin}`, margin, doc.y + 4, { width: leftColW });

  doc
    .font("Courier")
    .fontSize(9)
    .fillColor(INK)
    .text(
      [
        `Place of Supply: ${data.meta.placeOfSupply}`,
        `Tax: ${calc.intraState ? `CGST + SGST @ ${data.gstRate}%` : `IGST @ ${data.gstRate}%`}`,
        `Terms: NET ${data.meta.dueDays}`,
      ].join("\n"),
      rightColX,
      billedToTop,
      { width: rightColW, align: "right", lineGap: 3 }
    );

  y = Math.max(doc.y, billedToTop + 70) + 14;
  hr(y);
  y += 20;

  // ---------- Items table ----------
  const col = {
    desc: { x: margin, w: 230 },
    sac: { x: margin + 235, w: 60 },
    qty: { x: margin + 300, w: 45 },
    rate: { x: margin + 350, w: 75 },
    amount: { x: margin + 430, w: contentW - 430 },
  };

  label("Description", col.desc.x, y);
  label("SAC", col.sac.x, y);
  label("Qty", col.qty.x, y, { width: col.qty.w, align: "right" });
  label("Rate", col.rate.x, y, { width: col.rate.w, align: "right" });
  label("Amount", col.amount.x, y, { width: col.amount.w, align: "right" });
  y += 16;

  for (const it of calc.items) {
    hr(y);
    y += 10;
    const rowTop = y;
    doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(it.desc, col.desc.x, rowTop, { width: col.desc.w });
    doc.font("Courier").fontSize(9).text(it.sac, col.sac.x, rowTop, { width: col.sac.w });
    doc.text(String(it.qty), col.qty.x, rowTop, { width: col.qty.w, align: "right" });
    doc.text(fmtNum(it.rate), col.rate.x, rowTop, { width: col.rate.w, align: "right" });
    doc.font("Courier-Bold").text(fmtNum(it.amount), col.amount.x, rowTop, { width: col.amount.w, align: "right" });

    doc.font("Helvetica").fontSize(9.5);
    const rowH = Math.max(doc.heightOfString(it.desc, { width: col.desc.w }), 14);
    y = rowTop + rowH + 8;
  }

  y += 6;
  hr(y);
  y += 20;

  // ---------- Totals ----------
  const totalsTop = y;

  label("Amount in Words", margin, y, { width: leftColW });
  doc
    .font("Helvetica-Oblique")
    .fontSize(9.5)
    .fillColor(INK)
    .text(amountInWords(calc.total), margin, y + 12, { width: leftColW, lineGap: 2 });

  let notesBottom = doc.y;
  if (data.notes) {
    label("Notes", margin, doc.y + 14, { width: leftColW });
    doc.font("Helvetica").fontSize(9).text(data.notes, margin, doc.y + 26, { width: leftColW, lineGap: 2 });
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
  kv(ty, "Taxable Value", fmtNum(calc.subtotal));
  ty += 16;
  if (calc.intraState) {
    kv(ty, `CGST @ ${data.gstRate / 2}%`, fmtNum(calc.cgst));
    ty += 16;
    kv(ty, `SGST @ ${data.gstRate / 2}%`, fmtNum(calc.sgst));
    ty += 16;
  } else {
    kv(ty, `IGST @ ${data.gstRate}%`, fmtNum(calc.igst));
    ty += 16;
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
    .text(fmtINR(calc.total), rightColX, ty + 9, { width: rightColW - 14, align: "right" });
  ty += barH;

  y = Math.max(notesBottom, ty) + 20;
  hr(y);
  y += 20;

  // ---------- Footer: Pay To / Scan & Pay / Signatory ----------
  const footerTop = y;
  const fColW = contentW / 3 - 14;
  const fCol = {
    pay: { x: margin, w: fColW },
    qr: { x: margin + contentW / 3, w: fColW },
    sign: { x: margin + (2 * contentW) / 3, w: contentW / 3 },
  };

  // Pay To
  label("Pay To", fCol.pay.x, footerTop, { width: fCol.pay.w });
  doc
    .font("Courier")
    .fontSize(9)
    .fillColor(INK)
    .text(
      [data.seller.bank.name, data.seller.bank.branch, `A/C  ${data.seller.bank.account}`, `IFSC ${data.seller.bank.ifsc}`].join(
        "\n"
      ),
      fCol.pay.x,
      footerTop + 14,
      { width: fCol.pay.w, lineGap: 3 }
    );
  doc.font("Courier-Bold").fillColor(ORANGE).text(`UPI  ${data.seller.bank.upi}`, fCol.pay.x, doc.y + 3, {
    width: fCol.pay.w,
  });

  // Scan & Pay — UPI QR tile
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
    .text(`${fmtINR(calc.total)} · prefilled`, fCol.qr.x, qrTileY + qrSize + 10, { width: fCol.qr.w, align: "center" });
  doc
    .font("Courier")
    .fontSize(7.5)
    .text("GPay · PhonePe · Paytm · BHIM", fCol.qr.x, doc.y + 2, { width: fCol.qr.w, align: "center" });

  // Signatory
  label("Authorised Signatory", fCol.sign.x, footerTop, { width: fCol.sign.w, align: "right" });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(INK)
    .text(`For ${data.seller.name}`, fCol.sign.x, footerTop + 60, { width: fCol.sign.w, align: "right" });
  doc.text("Authorised Signatory", fCol.sign.x, doc.y + 20, { width: fCol.sign.w, align: "right" });

  const footerBottom = Math.max(qrTileY + qrSize + 30, doc.y + 20);

  const website = data.seller.website ?? "";
  hr(footerBottom + 10);
  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(INK)
    .text(`${website} — We build systems, not just websites.`, margin, footerBottom + 22, {
      width: contentW,
      align: "center",
      characterSpacing: 1.5,
    });

  return doc;
}

// ---------- Buffer helper for route handlers ----------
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
