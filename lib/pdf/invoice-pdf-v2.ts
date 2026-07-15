import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";

// Read via process.cwd() rather than __dirname/import.meta.url — Next's bundler
// rewrites module paths for server code, so a path relative to the source
// file's own location can't be trusted post-bundle, but the Node process's
// working directory stays the project root under `next dev`/`next start`.
const FONT_DIR = path.join(process.cwd(), "lib/pdf/fonts");
const MONO_REGULAR = fs.readFileSync(path.join(FONT_DIR, "JetBrainsMono-Regular.ttf"));
const MONO_MEDIUM = fs.readFileSync(path.join(FONT_DIR, "JetBrainsMono-Medium.ttf"));
const MONO_BOLD = fs.readFileSync(path.join(FONT_DIR, "JetBrainsMono-Bold.ttf"));
// The CSS only ever uses Syncopate at weight 700 (`.cc-display { font-weight: 700 }`),
// so only the Bold cut is embedded — matches the wordmark, invoice number, logo
// mark, and "TOTAL DUE" label, which are the only `.cc-display` elements.
const DISPLAY_BOLD = fs.readFileSync(path.join(FONT_DIR, "Syncopate-Bold.ttf"));

/* ============================================================
   CREATIVITYCODER Pvt. Ltd. — Invoice V2 · PDFKit template
   ------------------------------------------------------------
   Server-side PDF twin of components/CreativityCoderInvoiceV2.tsx —
   the dark "glass" design (ember gradients, beveled cards, mono
   chips, watermark), not the print-white template in invoice-pdf.ts.
   Since this design is built for on-screen/digital delivery rather
   than paper, the PDF uses one custom-sized page tall enough to fit
   the whole receipt instead of paginating across A4 sheets.
   ============================================================ */

export interface V2Item {
  desc: string;
  sub: string;
  sac: string;
  qty: number;
  rate: number;
}
export interface V2PayChip {
  label: string;
  value: string;
}
export interface V2InvoiceData {
  seller: {
    name: string;
    tagline: string;
    address: string;
    email: string;
    phone: string;
    website: string;
    gstin: string;
    pan: string;
    bank: { name: string; branch: string; upi: string };
  };
  client: { name: string; contact: string; address: string; email: string; gstin: string };
  meta: { invoiceNo: string; issued: Date | string; dueDays: number; placeOfSupply: string; reference: string };
  items: V2Item[];
  gstRate: number;
  notes: string;
  payChips: V2PayChip[];
}

// A factory, not a static object: `issued: new Date()` must be computed fresh
// on each call. As a module-level constant it was evaluated exactly once when
// the module first loaded, and since the route handler imports it directly,
// every PDF download would show the same frozen "Issued" date — stuck at
// whenever the server started — instead of the actual request date.
export function getSampleV2InvoiceData(): V2InvoiceData {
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
      bank: { name: "HDFC Bank", branch: "CG Road, Navrangpura, Ahmedabad", upi: "creativitycoder@hdfcbank" },
    },
    client: {
      name: "Acme Ventures Pvt. Ltd.",
      contact: "Rahul Mehta",
      address: "802, Titanium City Center, Ahmedabad, Gujarat — 380015",
      email: "accounts@acmeventures.in",
      gstin: "24XYZAB5678K1Z2",
    },
    meta: {
      invoiceNo: "CC/2026-27/0042",
      issued: new Date(),
      dueDays: 15,
      placeOfSupply: "Gujarat (24)",
      reference: "PO-ACME-1187",
    },
    items: [
      { desc: "SaaS Platform Development — Phase 2", sub: "Multi-tenant core · Billing · RBAC", sac: "998314", qty: 1, rate: 185000 },
      { desc: "Lead Generation System", sub: "Funnel build + CRM automation", sac: "998365", qty: 1, rate: 65000 },
      { desc: "Technical SEO Audit & Implementation", sub: "creativitycoder.com stack", sac: "998365", qty: 1, rate: 28000 },
      { desc: "AI Workflow Automation", sub: "OpenAI pipeline · per workflow", sac: "998314", qty: 3, rate: 12000 },
    ],
    gstRate: 18,
    notes: "Payment due within 15 days. 50% advance adjusted. Source code handover on full settlement.",
    payChips: [
      { label: "A/C", value: "50200012345678" },
      { label: "IFSC", value: "HDFC0001234" },
      { label: "UPI", value: "creativitycoder@hdfcbank" },
    ],
  };
}

// ---------- Helpers ----------
const fmtNum = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
// PDFKit's standard 14 fonts have no ₹ (U+20B9) glyph — use an "INR" prefix instead.
const fmtINR = (n: number) => `INR ${fmtNum(n)}`;
const fmtDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();

function amountInWords(num: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : ""));
  const three = (n: number): string => (n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + two(n % 100) : "") : two(n));
  const int = Math.floor(num);
  if (!int) return "Zero Rupees Only";
  let w = "";
  const cr = Math.floor(int / 1e7);
  const lk = Math.floor((int / 1e5) % 100);
  const th = Math.floor((int / 1e3) % 100);
  const rs = int % 1000;
  if (cr) w += three(cr) + " Crore ";
  if (lk) w += two(lk) + " Lakh ";
  if (th) w += two(th) + " Thousand ";
  if (rs) w += three(rs);
  return w.trim() + " Rupees Only";
}

// ---------- Palette (mirrors the --void/--carbon/--smoke/--ember CSS vars) ----------
const VOID = "#030303";
const SMOKE = "#1C1C1C";
const EMBER = "#FF6B00";
const EMBER_LT = "#FF8A3D";
const TXT1 = "#F5F5F5";
const TXT2 = "#8A8A8A";
const TXT3 = "#4E4E4E";
const WHITE = "#FFFFFF";
const BLACK = "#000000";

// Syncopate is considerably wider per-character than Helvetica-Bold, so a fixed
// font size that fit the invoice number in Helvetica can overflow and wrap once
// Syncopate is swapped in. `doc.font(...)` must be set before calling this —
// widthOfString measures against whatever font is currently active, which is
// also why this mutates doc's font size as it searches (the caller re-sets
// the winning size explicitly afterward, so there's no lasting side effect).
function fitFontSize(doc: PDFKit.PDFDocument, text: string, maxWidth: number, startSize: number, minSize: number, characterSpacing = 0): number {
  let size = startSize;
  while (size > minSize) {
    doc.fontSize(size);
    if (doc.widthOfString(text) + characterSpacing * text.length <= maxWidth) break;
    size -= 1;
  }
  return size;
}

// Beveled "clip-path" card outline — top-right corner cut, used everywhere the
// component applies `clip-path: polygon(0 0, calc(100% - N) 0, 100% N, 100% 100%, 0 100%)`.
function cutRectPath(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number, cut: number) {
  doc
    .moveTo(x, y)
    .lineTo(x + w - cut, y)
    .lineTo(x + w, y + cut)
    .lineTo(x + w, y + h)
    .lineTo(x, y + h)
    .closePath();
}

function computeTotals(data: V2InvoiceData) {
  const subtotal = data.items.reduce((s, it) => s + it.qty * it.rate, 0);
  const gstAmount = (subtotal * data.gstRate) / 100;
  const cgst = gstAmount / 2;
  const sgst = gstAmount / 2;
  const total = Math.round(subtotal + gstAmount);
  const roundOff = total - (subtotal + gstAmount);
  return { subtotal, cgst, sgst, total, roundOff };
}

export async function buildInvoicePdfV2(data: V2InvoiceData): Promise<PDFKit.PDFDocument> {
  const calc = computeTotals(data);
  const dueDate = new Date(new Date(data.meta.issued).getTime() + data.meta.dueDays * 86400000);

  const upiUrl = `upi://pay?${new URLSearchParams({
    pa: data.seller.bank.upi,
    pn: data.seller.name,
    am: calc.total.toFixed(2),
    cu: "INR",
    tn: `Invoice ${data.meta.invoiceNo}`,
  }).toString()}`;
  const qrPngBuffer = await QRCode.toBuffer(upiUrl, { errorCorrectionLevel: "M", margin: 1, width: 232 });

  // Fixed section heights sized for this sample's content length — this is a
  // single custom-height page (no pagination), so the page size below must be
  // computed before the document is constructed.
  const margin = 28;
  const pageW = 650;
  const contentW = pageW - margin * 2;
  const padX = 32;

  const heights = {
    topbar: 5,
    header: 190,
    cards: 172,
    items: 64 + data.items.length * 54,
    totals: 258,
    footer: 232,
    strip: 50,
  };
  const paperH = Object.values(heights).reduce((a, b) => a + b, 0);
  const pageH = paperH + margin * 2;

  const doc = new PDFDocument({ size: [pageW, pageH], margin: 0, bufferPages: true });
  doc.registerFont("Mono", MONO_REGULAR);
  doc.registerFont("Mono-Medium", MONO_MEDIUM);
  doc.registerFont("Mono-Bold", MONO_BOLD);
  doc.registerFont("Display-Bold", DISPLAY_BOLD);

  // ---------- Page background ----------
  doc.rect(0, 0, pageW, pageH).fill(VOID);

  const paperX = margin;
  const paperY = margin;
  const paperW = contentW;

  // Paper card (beveled top-right corner), subtle top-to-bottom gradient like the CSS
  const paperGrad = doc.linearGradient(paperX, paperY, paperX, paperY + paperH);
  paperGrad.stop(0, "#0C0C0C").stop(1, "#080808");
  cutRectPath(doc, paperX, paperY, paperW, paperH, 18);
  doc.fillColor(paperGrad).fill();
  cutRectPath(doc, paperX, paperY, paperW, paperH, 18);
  doc.strokeColor(SMOKE).lineWidth(1).stroke();

  const label = (text: string, x: number, y: number, opts: PDFKit.Mixins.TextOptions = {}) => {
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(TXT3)
      .text(text.toUpperCase(), x, y, { characterSpacing: 1.6, ...opts });
  };

  let y = paperY;

  // ---------- Top ember gradient bar ----------
  const barGrad = doc.linearGradient(paperX, y, paperX + paperW, y);
  barGrad.stop(0, EMBER).stop(0.55, EMBER_LT).stop(1, EMBER_LT, 0);
  doc.rect(paperX, y, paperW, heights.topbar).fill(barGrad);
  y += heights.topbar;

  // ---------- Watermark: faint vertical "INVOICE" near the right edge ----------
  // Clipped to the paper's own beveled outline (mirrors the CSS version's
  // `overflow: hidden` on `.paper`), not to a thin margin gutter — a gutter
  // as narrow as padX can't fit a legible letter height and just chops the
  // word into fragments. The full word is meant to translucently overlap the
  // last sliver of the content columns, same as the source design.
  {
    const wmCx = paperX + paperW - 62;
    const wmCy = paperY + paperH / 2;
    const wmLen = Math.min(paperH * 0.55, 480);
    const wmFontSize = 54;
    doc.save();
    cutRectPath(doc, paperX, paperY, paperW, paperH, 18);
    doc.clip();
    doc.rotate(-90, { origin: [wmCx, wmCy] });
    doc
      .font("Display-Bold")
      .fontSize(wmFontSize)
      .fillColor(WHITE, 0.05)
      .text("INVOICE", wmCx - wmLen / 2, wmCy - wmFontSize / 2, {
        width: wmLen,
        align: "center",
        characterSpacing: 8,
      });
    doc.restore();
  }

  // ---------- Header ----------
  const headerTop = y;
  const headerLeftW = paperW * 0.56 - padX;
  const headerRightX = paperX + paperW * 0.56;
  const headerRightW = paperW * 0.44 - padX;

  // Logo badge
  const logoGrad = doc.linearGradient(paperX + padX, headerTop + 32, paperX + padX + 40, headerTop + 72);
  logoGrad.stop(0, EMBER_LT).stop(1, EMBER);
  doc.roundedRect(paperX + padX, headerTop + 32, 40, 40, 6).fill(logoGrad);
  doc
    .font("Display-Bold")
    .fontSize(18)
    .fillColor(BLACK)
    .text("C", paperX + padX, headerTop + 32 + 11, { width: 40, align: "center" });
  doc.save();
  doc.rect(paperX + padX + 4, headerTop + 32 + 33, 32, 2.5).fillOpacity(0.22).fill(BLACK);
  doc.restore();

  const wmX = paperX + padX + 52;
  doc.font("Display-Bold").fontSize(13).fillColor(TXT1);
  doc.text("CREATIVITY", wmX, headerTop + 38, { continued: true, characterSpacing: 1.5 });
  doc.fillColor(EMBER).text("CODER", { continued: true, characterSpacing: 1.5 });
  doc.fontSize(7.5).text("  PVT. LTD.", { characterSpacing: 1.5 });
  doc
    .font("Mono")
    .fontSize(8.5)
    .fillColor(TXT2)
    .text(data.seller.tagline.toUpperCase(), wmX, headerTop + 56, { characterSpacing: 2 });

  doc
    .font("Helvetica")
    .fontSize(9.5)
    .fillColor(TXT2)
    .text(`${data.seller.address}\n${data.seller.email} · ${data.seller.phone}`, paperX + padX, headerTop + 90, {
      width: headerLeftW,
      lineGap: 3,
    });

  const chipsY = doc.y + 14;
  const chip = (text: string, cx: number, cyTop: number) => {
    const w = doc.font("Mono").fontSize(8.5).widthOfString(text) + 20;
    doc.save();
    doc.fillColor(WHITE, 0.03).strokeColor(WHITE, 0.09).lineWidth(1).rect(cx, cyTop, w, 20).fillAndStroke();
    doc.restore();
    doc.fillColor(TXT1).font("Mono").fontSize(8.5).text(text, cx + 10, cyTop + 6);
    return w;
  };
  const chip1W = chip(`GSTIN ${data.seller.gstin}`, paperX + padX, chipsY);
  chip(`PAN ${data.seller.pan}`, paperX + padX + chip1W + 8, chipsY);

  // Header right column — aligned to the same top offset as the logo (headerTop + 32),
  // not headerTop itself, so it doesn't float above the logo/wordmark row.
  const rightColTop = headerTop + 34;
  label("Tax Invoice", headerRightX, rightColTop, { width: headerRightW, align: "right" });
  doc.font("Display-Bold");
  const invNoSize = fitFontSize(doc, data.meta.invoiceNo, headerRightW, 20, 11, 1);
  doc
    .fontSize(invNoSize)
    .fillColor(EMBER)
    .text(data.meta.invoiceNo, headerRightX, rightColTop + 12, {
      width: headerRightW,
      align: "right",
      characterSpacing: 1,
    });

  const metaY = rightColTop + 52;
  const metaColW = headerRightW / 3;
  const metaCol = (i: number, lbl: string, val: string, color: string) => {
    const cx = headerRightX + metaColW * i;
    label(lbl, cx, metaY, { width: metaColW, align: "right" });
    doc.font("Mono").fontSize(10).fillColor(color).text(val, cx, metaY + 12, { width: metaColW, align: "right" });
  };
  metaCol(0, "Issued", fmtDate(data.meta.issued), TXT1);
  metaCol(1, "Due", fmtDate(dueDate), EMBER);
  metaCol(2, "Ref", data.meta.reference, TXT1);

  y = headerTop + heights.header;
  doc.moveTo(paperX, y).lineTo(paperX + paperW, y).strokeColor(SMOKE).lineWidth(1).stroke();

  // ---------- Billed To / Place of Supply cards ----------
  const cardsTop = y + 24;
  const cardGap = 20;
  const cardLW = paperW * 0.6 - padX - cardGap / 2;
  const cardRX = paperX + padX + cardLW + cardGap;
  const cardRW = paperW - padX * 2 - cardLW - cardGap;
  const cardH = heights.cards - 24;

  doc.save();
  cutRectPath(doc, paperX + padX, cardsTop, cardLW, cardH, 12);
  doc.fillColor(WHITE, 0.028).strokeColor(WHITE, 0.07).lineWidth(1).fillAndStroke();
  doc.restore();

  label("Billed To", paperX + padX + 20, cardsTop + 18, { width: cardLW - 40 });
  doc
    .font("Helvetica-Bold")
    .fontSize(12.5)
    .fillColor(TXT1)
    .text(data.client.name, paperX + padX + 20, cardsTop + 32, { width: cardLW - 40 });
  doc
    .font("Helvetica")
    .fontSize(9.5)
    .fillColor(TXT2)
    .text(`Attn: ${data.client.contact}\n${data.client.address}\n${data.client.email}`, paperX + padX + 20, doc.y + 6, {
      width: cardLW - 40,
      lineGap: 3,
    });
  doc.font("Mono").fontSize(8.5).fillColor(TXT2).text(`GSTIN ${data.client.gstin}`, paperX + padX + 20, doc.y + 10, {
    width: cardLW - 40,
  });

  doc.save();
  cutRectPath(doc, cardRX, cardsTop, cardRW, cardH, 12);
  doc.fillColor(EMBER, 0.05).strokeColor(EMBER, 0.22).lineWidth(1).fillAndStroke();
  doc.restore();

  const rowH2 = (cardH - 36) / 3;
  const cardRowLabelVal = (i: number, lbl: string, val: string, color: string) => {
    const ry = cardsTop + 18 + i * rowH2;
    label(lbl, cardRX + 20, ry, { width: cardRW - 40 });
    doc.font("Mono").fontSize(10).fillColor(color).text(val, cardRX + 20, ry + 12, { width: cardRW - 40 });
  };
  cardRowLabelVal(0, "Place of Supply", data.meta.placeOfSupply, TXT1);
  cardRowLabelVal(1, "Tax Type", `CGST + SGST @ ${data.gstRate}%`, EMBER);
  cardRowLabelVal(2, "Terms", `NET ${data.meta.dueDays}`, TXT1);

  y = cardsTop + cardH + 24;
  doc.moveTo(paperX, y).lineTo(paperX + paperW, y).strokeColor(SMOKE).lineWidth(1).stroke();

  // ---------- Items ----------
  // Column fractions are computed against the padded inner width (rowW), not
  // the full paperW, so the amount column's right edge lands padX before the
  // paper's edge — matching the inset every other section uses — instead of
  // running flush to it (which used to put it directly under the watermark).
  const itemsTop = y + 28;
  const rowX = paperX + padX;
  const rowW = paperW - padX * 2;
  const col = {
    desc: { x: rowX, w: rowW * 0.42 },
    sac: { x: rowX + rowW * 0.44, w: rowW * 0.1 },
    qty: { x: rowX + rowW * 0.56, w: rowW * 0.08 },
    rate: { x: rowX + rowW * 0.66, w: rowW * 0.14 },
    amount: { x: rowX + rowW * 0.82, w: rowW * 0.18 },
  };
  label("Description", col.desc.x, itemsTop);
  label("SAC", col.sac.x, itemsTop);
  label("Qty", col.qty.x, itemsTop, { width: col.qty.w, align: "right" });
  label("Rate", col.rate.x, itemsTop, { width: col.rate.w, align: "right" });
  label("Amount", col.amount.x, itemsTop, { width: col.amount.w, align: "right" });

  let rowY = itemsTop + 22;
  doc.moveTo(paperX + padX, rowY - 8).lineTo(paperX + paperW - padX, rowY - 8).strokeColor(SMOKE).lineWidth(1).stroke();

  data.items.forEach((it, i) => {
    const num = String(i + 1).padStart(2, "0");
    doc.font("Mono").fontSize(9).fillColor(EMBER).text(num, col.desc.x, rowY, { continued: true, width: col.desc.w });
    doc.font("Helvetica").fontSize(10).fillColor(TXT1).text(`  ${it.desc}`, { width: col.desc.w });
    doc.font("Helvetica").fontSize(8.5).fillColor(TXT3).text(it.sub, col.desc.x + 22, doc.y + 3, { width: col.desc.w - 22 });

    doc.font("Mono").fontSize(9).fillColor(TXT2).text(it.sac, col.sac.x, rowY, { width: col.sac.w });
    doc.text(String(it.qty), col.qty.x, rowY, { width: col.qty.w, align: "right" });
    doc.text(fmtNum(it.rate), col.rate.x, rowY, { width: col.rate.w, align: "right" });
    doc
      .font("Mono-Bold")
      .fontSize(9.5)
      .fillColor(TXT1)
      .text(fmtNum(it.qty * it.rate), col.amount.x, rowY, { width: col.amount.w, align: "right" });

    const rowBottom = Math.max(doc.y, rowY + 40) + 12;
    if (i < data.items.length - 1) {
      doc.moveTo(paperX + padX, rowBottom - 6).lineTo(paperX + paperW - padX, rowBottom - 6).strokeColor(SMOKE).lineWidth(1).stroke();
    }
    rowY = rowBottom;
  });

  y = itemsTop + heights.items - 28;
  doc.moveTo(paperX, y).lineTo(paperX + paperW, y).strokeColor(SMOKE).lineWidth(1).stroke();

  // ---------- Totals ----------
  const totalsTop = y + 28;
  const tLeftW = paperW * 0.5 - padX - 20;
  const tRightX = paperX + padX + paperW * 0.5 - padX + 20;
  const tRightW = paperW - padX * 2 - (tRightX - (paperX + padX));

  label("Amount in Words", paperX + padX, totalsTop, { width: tLeftW });
  doc
    .font("Helvetica-Oblique")
    .fontSize(9.5)
    .fillColor(TXT2)
    .text(amountInWords(calc.total), paperX + padX, totalsTop + 14, { width: tLeftW, lineGap: 3 });

  label("Notes", paperX + padX, doc.y + 22, { width: tLeftW });
  doc.font("Helvetica").fontSize(9.5).fillColor(TXT2).text(data.notes, paperX + padX, doc.y + 14, { width: tLeftW, lineGap: 3 });

  const sumRow = (ry: number, k: string, v: string) => {
    doc
      .font("Mono")
      .fontSize(9.5)
      .fillColor(TXT2)
      .text(k, tRightX, ry, { width: tRightW * 0.55 });
    doc.fillColor(TXT1).text(v, tRightX + tRightW * 0.55, ry, { width: tRightW * 0.45, align: "right" });
  };
  let sy = totalsTop;
  sumRow(sy, "Taxable Value", fmtNum(calc.subtotal));
  sy += 20;
  sumRow(sy, `CGST @ ${data.gstRate / 2}%`, fmtNum(calc.cgst));
  sy += 20;
  sumRow(sy, `SGST @ ${data.gstRate / 2}%`, fmtNum(calc.sgst));
  sy += 20;
  sumRow(sy, "Round Off", `${calc.roundOff >= 0 ? "+" : ""}${fmtNum(calc.roundOff)}`);
  sy += 32;

  // Label sits on its own line above the amount (rather than beside it) so a
  // wide formatted amount can never collide with "TOTAL DUE" / "INCL. GST".
  const totalBlockH = 78;
  const totalGrad = doc.linearGradient(tRightX, sy, tRightX + tRightW, sy + totalBlockH);
  totalGrad.stop(0, EMBER_LT).stop(0.6, EMBER);
  cutRectPath(doc, tRightX, sy, tRightW, totalBlockH, 12);
  doc.fillColor(totalGrad).fill();

  doc.font("Display-Bold").fontSize(9.5).fillColor(BLACK).text("TOTAL DUE", tRightX + 18, sy + 14, { characterSpacing: 1.5 });
  doc.save();
  doc.font("Mono").fontSize(8).fillColor(BLACK).opacity(0.65).text(`INCL. GST ${data.gstRate}%`, tRightX + 18, sy + 28, {
    characterSpacing: 0.5,
  });
  doc.restore();
  doc
    .font("Mono-Bold")
    .fontSize(20)
    .fillColor(BLACK)
    .text(fmtINR(calc.total), tRightX, sy + 44, { width: tRightW - 18, align: "right" });

  y = totalsTop + heights.totals - 28;
  doc.moveTo(paperX, y).lineTo(paperX + paperW, y).strokeColor(SMOKE).lineWidth(1).stroke();

  // ---------- Footer: Pay To / Scan & Pay / Signatory ----------
  const footerTop = y + 28;
  const fColW = (paperW - padX * 2 - 40) / 3;
  const fCol = {
    pay: { x: paperX + padX, w: fColW * 1.15 },
    qr: { x: paperX + padX + fColW * 1.15 + 20, w: fColW * 0.85 },
    sign: { x: paperX + padX + fColW * 1.15 + fColW * 0.85 + 40, w: fColW },
  };

  label(`Pay To — ${data.seller.bank.name}, ${data.seller.bank.branch}`, fCol.pay.x, footerTop, { width: fCol.pay.w });
  let chipY = footerTop + 18;
  for (const pc of data.payChips) {
    doc.save();
    doc.fillColor(WHITE, 0.025).strokeColor(SMOKE).lineWidth(1).rect(fCol.pay.x, chipY, fCol.pay.w, 26).fillAndStroke();
    doc.restore();
    doc.font("Mono").fontSize(9).fillColor(TXT3).text(pc.label, fCol.pay.x + 12, chipY + 8);
    doc.fillColor(TXT1).text(pc.value, fCol.pay.x + 12, chipY + 8, { width: fCol.pay.w - 24, align: "right" });
    chipY += 34;
  }

  label("Scan & Pay", fCol.qr.x, footerTop, { width: fCol.qr.w });
  const qrSize = 84;
  cutRectPath(doc, fCol.qr.x, footerTop + 16, qrSize + 16, qrSize + 16, 8);
  doc.fillColor(WHITE).fill();
  doc.image(qrPngBuffer, fCol.qr.x + 8, footerTop + 24, { width: qrSize, height: qrSize });
  doc
    .font("Mono")
    .fontSize(8.5)
    .fillColor(TXT2)
    .text(`${fmtINR(calc.total)} · prefilled`, fCol.qr.x, footerTop + 16 + qrSize + 24, { width: fCol.qr.w + 40 });
  doc.font("Mono").fontSize(7.5).fillColor(TXT3).text("GPay · PhonePe · Paytm · BHIM", fCol.qr.x, doc.y + 2, {
    width: fCol.qr.w + 40,
  });

  // Tighter characterSpacing than the shared label() default (1.6) — at 1.6 this
  // particular line is too wide for the sign column and PDFKit's auto-wrap
  // orphans "LTD." onto its own line instead of keeping it with "PVT.".
  label(`For ${data.seller.name}`, fCol.sign.x, footerTop, { width: fCol.sign.w, align: "right", characterSpacing: 0.6 });
  doc
    .font("Mono")
    .fontSize(9.5)
    .fillColor(TXT2)
    .text("Authorised Signatory", fCol.sign.x, footerTop + 62, { width: fCol.sign.w, align: "right" });

  // ---------- Bottom strip ----------
  const stripTop = paperY + paperH - heights.strip;
  doc.moveTo(paperX, stripTop).lineTo(paperX + paperW, stripTop).strokeColor(SMOKE).lineWidth(1).stroke();
  doc
    .font("Mono")
    .fontSize(8)
    .fillColor(TXT3)
    .text(`${data.seller.website} — We build systems, not just websites.`, paperX, stripTop + 20, {
      width: paperW,
      align: "center",
      characterSpacing: 2,
    });

  return doc;
}

export async function renderInvoicePdfV2Buffer(data: V2InvoiceData): Promise<Buffer> {
  const doc = await buildInvoicePdfV2(data);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
